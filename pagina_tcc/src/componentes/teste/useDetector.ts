import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent as EventoFoco,
  type KeyboardEvent as EventoTecla,
  type PointerEvent as EventoPonteiro,
} from "react";
import { useReducedMotion } from "motion/react";

import { foiRecusado, formaDeSalvar } from "@/lib/baixar";
import {
  carregarRecurso,
  classificarVagas,
  criarMotor,
  deBase64,
  decodificar,
  mapaDeCalor,
  temWebGPU,
  type Deteccao,
  type ManifestoRede,
  type Motor,
  type Retangulo,
} from "@/rede";
import { contextoDeLeitura, prepararEntrada } from "@/rede/entrada";

import { ALCA, alcaDeGiro, desenharCena, naTela, type Cena, type Encaixe, type EstadoVaga } from "./desenho";
import { EditorVagas, type Selecao } from "./editor";
import type { Exemplo } from "./exemplos";
import { Agrupador, caixaDe, contem, semNanicos, type Poligono, type Ponto } from "./geometria";

// Controlador da seção "Teste você mesmo": carrega a rede, abre fotos e vídeos
// (do exemplo ou da pessoa), roda a rede quadro a quadro e desenha o resultado.
// Nas mídias da pessoa, também liga o editor de vagas ao ponteiro e ao teclado.
// O que muda a cada quadro fica em refs; o React só recebe o resumo.

export type Camada = "caixas" | "vagas" | "grade";

export interface Midia {
  tipo: "imagem" | "video";
  nome: string;
  largura: number;
  altura: number;
  imagem: HTMLImageElement | null;
  url: string;
  exemplo: Exemplo | null;
  /** imagem da câmera do aparelho (MediaStream), sem duração */
  aoVivo?: boolean;
  /** endereço da câmera IP (link http/https), quando veio de um */
  remota?: string;
}

/** Resultado de uma análise feita fora do palco (painel com várias câmeras). */
export interface AnaliseAvulsa {
  deteccoes: Deteccao[];
  estados: EstadoVaga[];
  ms: number;
}

export interface OpcoesAbertura {
  /** link de outro site: pede CORS, senão o navegador não deixa ler os pixels */
  cors?: boolean;
  remota?: string;
}

export type EstadoMotor =
  | { fase: "ocioso" }
  | { fase: "carregando"; tipo: Motor["tipo"] }
  | { fase: "pronto"; tipo: Motor["tipo"]; pediuGpu: boolean }
  | { fase: "erro"; mensagem: string };

export interface Resumo {
  carros: number;
  ms: number;
  tipo: Motor["tipo"];
  vagas: number;
  ocupadas: number;
  /** vagas que conferem com o rótulo do PKLot (só nos exemplos) */
  certas: number | null;
  /** quadro do vídeo do exemplo analisado */
  quadro: number | null;
  /** acerto somado em todos os quadros já analisados do vídeo do exemplo */
  acumulado: { certas: number; total: number; quadros: number } | null;
  /** no vídeo do exemplo: vagas ocupadas segundo a rede em cada quadro já analisado */
  serie: (number | null)[] | null;
}

export interface Foco {
  tipo: "carro" | "vaga" | "sugestao";
  i: number;
  /** posição do ponteiro no palco, para a dica */
  x: number;
  y: number;
}

/** O que o React precisa saber do editor de vagas. */
export interface Edicao {
  vagas: number;
  sugestoes: number;
  selecao: Selecao | null;
  vertice: number | null;
  desenhando: boolean;
  pontos: number;
  podeDesfazer: boolean;
}

/** O maior lado da cópia do quadro que fica na tela (e que a rede lê). */
const LADO_MAXIMO = 1920;
/** Resumo no React: no máximo ~8 vezes por segundo durante o vídeo. */
const INTERVALO_RESUMO = 120;
/** Distância (px da tela) para pegar uma alça ou fechar a vaga no primeiro canto. */
const TOLERANCIA = 10;

const urlsExemplos = new Map<string, string>();

/** URL (blob:) com os bytes originais do exemplo, carregados uma vez só. */
export async function urlDoExemplo(ex: Exemplo): Promise<string> {
  let url = urlsExemplos.get(ex.id);
  if (!url) {
    const [mime, base64] = (await carregarRecurso(ex.recurso, ex.arquivo)) as [string, string];
    url = URL.createObjectURL(new Blob([deBase64(base64) as Uint8Array<ArrayBuffer>], { type: mime }));
    urlsExemplos.set(ex.id, url);
  }
  return url;
}

/** Carrega uma imagem; com `cors`, pede acesso ao outro site (para a rede poder ler os pixels). */
export function carregarImagem(url: string, cors = false): Promise<HTMLImageElement> {
  // `load`, e não img.decode(): com a aba em segundo plano, decode() pode nunca terminar
  const img = new Image();
  if (cors) img.crossOrigin = "anonymous";
  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Esta imagem não abre neste navegador. Tente JPG, PNG ou WebP."));
    img.src = url;
  });
}

function mensagemDeErro(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export function useDetector() {
  const reduzir = useReducedMotion();
  const palcoRef = useRef<HTMLDivElement>(null);
  const telaRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [motor, setMotor] = useState<EstadoMotor>({ fase: "ocioso" });
  const [midia, setMidia] = useState<Midia | null>(null);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [analisando, setAnalisando] = useState(false);
  const [limiar, setLimiarEstado] = useState(0.3);
  const [camadas, setCamadasEstado] = useState<Camada[]>(["caixas", "vagas"]);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [tocando, setTocando] = useState(false);
  const [tempo, setTempo] = useState({ atual: 0, total: 0 });
  const [foco, setFoco] = useState<Foco | null>(null);
  const [edicao, setEdicao] = useState<Edicao>({
    vagas: 0,
    sugestoes: 0,
    selecao: null,
    vertice: null,
    desenhando: false,
    pontos: 0,
    podeDesfazer: false,
  });
  /** aviso curto para leitor de tela (e a linha de ajuda do editor) */
  const [status, setStatus] = useState("");
  const [arrastando, setArrastando] = useState(false);
  /** muda quando o palco muda de tamanho, para reposicionar o menu da seleção */
  const [, setGeometria] = useState(0);

  // estado de execução, lido pelo laço do vídeo sem esperar o React
  const s = useRef({
    motor: null as Motor | null,
    manifesto: null as ManifestoRede | null,
    pediuGpu: true,
    iniciando: false,
    midia: null as Midia | null,
    ultimo: null as { logits: Float32Array; ms: number; quadro: number | null } | null,
    exibido: null as CanvasImageSource | null,
    deteccoes: [] as Deteccao[],
    mapa: null as Float32Array | null,
    estados: [] as EstadoVaga[],
    limiar: 0.3,
    camadas: new Set<Camada>(["caixas", "vagas"]),
    revelar: 1,
    animacao: 0,
    foco: null as { tipo: "carro" | "vaga"; i: number } | null,
    /** mira do teclado, em pixels da mídia; só aparece com o foco do teclado no palco */
    mira: null as Ponto | null,
    miraVisivel: false,
    /** no modo desenho: onde o botão foi apertado e se já virou arraste */
    pressao: null as { inicio: Ponto; tela: Ponto; arrastou: boolean } | null,
    encaixe: null as Encaixe | null,
    ocupado: false,
    pendente: false,
    capturas: [] as HTMLCanvasElement[],
    proxima: 0,
    acumulado: new Map<number, number>(),
    serie: [] as (number | null)[],
    ultimoResumo: 0,
    agrupador: new Agrupador(),
    /** a rede atende um pedido por vez (palco e painel de câmeras dividem a mesma) */
    fila: Promise.resolve() as Promise<unknown>,
  }).current;

  function rodarNaFila(rede: Motor, entrada: Float32Array) {
    const pedido = s.fila.then(() => rede.rodar(entrada));
    s.fila = pedido.catch(() => undefined);
    return pedido;
  }

  // o editor avisa por aqui; a função muda a cada render, o editor não
  const avisoRef = useRef<(mensagem: string, mudouVagas: boolean) => void>(() => {});
  const editorRef = useRef<EditorVagas | null>(null);
  editorRef.current ??= new EditorVagas((m, mudou) => avisoRef.current(m, mudou));
  const editor = editorRef.current;

  const ehDaPessoa = () => !!s.midia && !s.midia.exemplo;

  // ---------------- desenho ----------------

  const desenhar = useCallback(() => {
    const tela = telaRef.current;
    if (!tela) return;
    const w = tela.clientWidth;
    const h = tela.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (tela.width !== Math.round(w * dpr) || tela.height !== Math.round(h * dpr)) {
      tela.width = Math.round(w * dpr);
      tela.height = Math.round(h * dpr);
    }
    const ctx = tela.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const m = s.midia;
    if (!m || !s.exibido) {
      ctx.clearRect(0, 0, w, h);
      s.encaixe = null;
      return;
    }
    s.encaixe = desenharCena(ctx, w, h, cenaAtual(s.revelar, s.foco, true));
    // cenaAtual só lê `s` e o editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s]);

  /** Retângulo envolvente de cada vaga: é o que entra no IoU, como em eval.py. */
  function vagasAtuais(): Retangulo[] {
    const ex = s.midia?.exemplo;
    return ex ? ex.vagas : editor.vagas.map(caixaDe);
  }

  function poligonosAtuais(): Poligono[] {
    const ex = s.midia?.exemplo;
    return ex ? ex.poligonos : editor.vagas;
  }

  function rotulosAtuais(quadro: number | null): number[] | null {
    const ex = s.midia?.exemplo;
    if (!ex) return null;
    if (ex.rotulos) return ex.rotulos;
    if (ex.quadros && quadro !== null) return [...ex.quadros[quadro].rotulos].map(Number);
    return null;
  }

  function cenaAtual(revelar: number, focoAtual: Cena["foco"], comEdicao: boolean): Cena {
    const m = s.midia!;
    const usuario = !m.exemplo;
    return {
      fonte: s.exibido,
      largura: m.largura,
      altura: m.altura,
      deteccoes: s.deteccoes,
      mapa: s.mapa,
      grade: s.manifesto?.grade ?? 26,
      vagas: poligonosAtuais(),
      estados: s.estados,
      mostrar: { caixas: s.camadas.has("caixas"), vagas: s.camadas.has("vagas"), grade: s.camadas.has("grade") },
      revelar,
      foco: focoAtual,
      edicao:
        usuario && comEdicao
          ? {
              sugestoes: editor.sugestoes,
              selecao: editor.selecao,
              vertice: editor.vertice,
              pontos: editor.pontos,
              cursor: editor.cursor,
              retangulo: editor.retangulo,
              alcas: !editor.desenhando && s.camadas.has("vagas"),
            }
          : null,
      mira: usuario && comEdicao && editor.desenhando && s.miraVisivel ? s.mira : null,
    };
  }

  const animarRevelacao = useCallback(() => {
    cancelAnimationFrame(s.animacao);
    if (reduzir) {
      s.revelar = 1;
      desenhar();
      return;
    }
    const t0 = performance.now();
    const passo = (t: number) => {
      s.revelar = Math.min(1, (t - t0) / 1500);
      desenhar();
      if (s.revelar < 1) s.animacao = requestAnimationFrame(passo);
    };
    s.revelar = 0;
    s.animacao = requestAnimationFrame(passo);
  }, [desenhar, reduzir, s]);

  // ---------------- decisão (sem rodar a rede de novo) ----------------

  const recalcular = useCallback(
    (forcarResumo: boolean) => {
      const { ultimo, manifesto, midia: m } = s;
      if (!ultimo || !manifesto || !m) return;
      s.deteccoes = decodificar(ultimo.logits, manifesto, s.limiar);
      s.mapa = mapaDeCalor(ultimo.logits, manifesto);
      const vagas = vagasAtuais();
      const rotulos = rotulosAtuais(ultimo.quadro);
      s.estados = classificarVagas(vagas, s.deteccoes, m.largura, m.altura).map((c, i) => ({
        ...c,
        certa: rotulos ? Number(c.ocupada) === rotulos[i] : null,
      }));
      const certas = rotulos ? s.estados.filter((e) => e.certa).length : null;
      const ocupadas = s.estados.filter((e) => e.ocupada).length;
      if (certas !== null && ultimo.quadro !== null) {
        s.acumulado.set(ultimo.quadro, certas);
        s.serie[ultimo.quadro] = ocupadas;
      }
      const agora = performance.now();
      if (!forcarResumo && agora - s.ultimoResumo < INTERVALO_RESUMO) return;
      s.ultimoResumo = agora;
      let acumulado: Resumo["acumulado"] = null;
      if (m.exemplo?.quadros && s.acumulado.size) {
        let soma = 0;
        for (const v of s.acumulado.values()) soma += v;
        acumulado = { certas: soma, total: s.acumulado.size * vagas.length, quadros: s.acumulado.size };
      }
      setResumo({
        carros: s.deteccoes.length,
        ms: ultimo.ms,
        tipo: s.motor?.tipo ?? "gpu",
        vagas: vagas.length,
        ocupadas,
        certas,
        quadro: ultimo.quadro,
        acumulado,
        serie: m.exemplo?.quadros ? Array.from(m.exemplo.quadros, (_, i) => s.serie[i] ?? null) : null,
      });
    },
    // vagasAtuais e rotulosAtuais só leem `s` e o editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s],
  );

  // ---------------- editor de vagas -> React ----------------

  const sincronizar = useCallback(() => {
    setEdicao({
      vagas: editor.vagas.length,
      sugestoes: editor.sugestoes.length,
      selecao: editor.selecao ? { ...editor.selecao } : null,
      vertice: editor.vertice,
      desenhando: editor.desenhando,
      pontos: editor.pontos.length,
      podeDesfazer: editor.podeDesfazer,
    });
  }, [editor]);

  avisoRef.current = (mensagem, mudouVagas) => {
    if (mudouVagas) {
      // vaga nova ou editada: garante que a camada de vagas está visível
      if (!s.camadas.has("vagas")) {
        s.camadas.add("vagas");
        setCamadasEstado([...s.camadas]);
      }
      recalcular(true);
    }
    desenhar();
    sincronizar();
    if (mensagem) setStatus(mensagem);
  };

  // ---------------- rede ----------------

  /**
   * Roda a rede na foto ou no quadro atual do vídeo (`tempoVideo` identifica o
   * quadro). Sem a rede pronta, o vídeo só é copiado para a tela.
   */
  const analisar = useCallback(
    async (tempoVideo?: number) => {
      const m = s.midia;
      const rede = s.motor;
      if (!m || s.ocupado || (!rede && m.tipo === "imagem")) return;
      s.ocupado = true;
      s.pendente = false;
      let fonte: CanvasImageSource;
      let quadro: number | null = null;
      if (m.tipo === "video") {
        const v = videoRef.current!;
        if (!v.videoWidth) {
          s.ocupado = false;
          return;
        }
        // copia o quadro: é ele que fica na tela, junto com o resultado
        const escala = Math.min(1, LADO_MAXIMO / Math.max(v.videoWidth, v.videoHeight));
        const c = (s.capturas[s.proxima] ??= document.createElement("canvas"));
        c.width = Math.round(v.videoWidth * escala);
        c.height = Math.round(v.videoHeight * escala);
        contextoDeLeitura(c).drawImage(v, 0, 0, c.width, c.height);
        s.proxima = 1 - s.proxima;
        fonte = c;
        const fps = m.exemplo?.fps;
        if (fps && m.exemplo?.quadros) {
          const t = tempoVideo ?? v.currentTime;
          quadro = Math.min(m.exemplo.quadros.length - 1, Math.max(0, Math.floor(t * fps + 1e-3)));
        }
      } else {
        fonte = m.imagem!;
      }
      if (!rede) {
        s.exibido = fonte;
        s.ocupado = false;
        desenhar();
        return;
      }
      const primeira = m.tipo === "imagem";
      if (primeira) setAnalisando(true);
      try {
        const entrada =
          fonte instanceof HTMLCanvasElement ? prepararEntrada(fonte, fonte.width, fonte.height) : prepararEntrada(fonte, m.largura, m.altura);
        const { logits, ms } = await rodarNaFila(rede, entrada);
        if (s.midia !== m) return;
        s.ultimo = { logits, ms, quadro };
        s.exibido = fonte;
        recalcular(primeira || videoRef.current?.paused === true);
        // no vídeo da pessoa, cada quadro alimenta as sugestões de vagas
        if (m.tipo === "video" && !m.exemplo) s.agrupador.adicionar(caixasDosCarros());
        if (primeira) animarRevelacao();
        else desenhar();
      } catch (e) {
        setErro(`A rede falhou: ${mensagemDeErro(e)}`);
      } finally {
        s.ocupado = false;
        if (primeira) setAnalisando(false);
        // vídeo pausado num quadro que chegou enquanto a rede trabalhava
        const v = videoRef.current;
        if (s.pendente && m.tipo === "video" && v?.paused) {
          s.pendente = false;
          void analisar(v.currentTime);
        }
      }
    },
    // caixasDosCarros só lê `s`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [animarRevelacao, desenhar, recalcular, s],
  );

  /** Caixas dos carros encontrados, em pixels da mídia. */
  function caixasDosCarros(): Retangulo[] {
    const m = s.midia!;
    return s.deteccoes.map((d) => [d.caixa[0] * m.largura, d.caixa[1] * m.altura, d.caixa[2] * m.largura, d.caixa[3] * m.altura]);
  }

  const iniciarMotor = useCallback(
    async (tipo: Motor["tipo"]) => {
      if (s.iniciando) return;
      s.iniciando = true;
      s.pediuGpu = tipo === "gpu";
      setMotor({ fase: "carregando", tipo });
      try {
        const criado = await criarMotor(tipo);
        s.motor?.destruir();
        s.motor = criado.motor;
        s.manifesto = criado.manifesto;
        setMotor({ fase: "pronto", tipo: criado.motor.tipo, pediuGpu: tipo === "gpu" });
        if (s.midia) {
          if (s.midia.tipo === "imagem") await analisar();
          else await analisar(videoRef.current?.currentTime);
        }
      } catch (e) {
        setMotor({ fase: "erro", mensagem: mensagemDeErro(e) });
      } finally {
        s.iniciando = false;
      }
    },
    [analisar, s],
  );

  // ---------------- mídia ----------------

  const trocarMidia = useCallback(
    (nova: Midia | null) => {
      const antiga = s.midia;
      if (antiga && !antiga.exemplo) URL.revokeObjectURL(antiga.url);
      cancelAnimationFrame(s.animacao);
      s.midia = nova;
      s.ultimo = null;
      s.exibido = null;
      s.deteccoes = [];
      s.mapa = null;
      s.estados = [];
      s.foco = null;
      s.mira = null;
      s.pressao = null;
      s.pendente = false;
      s.acumulado.clear();
      s.serie = [];
      s.agrupador.limpar();
      editor.reiniciar();
      sincronizar();
      setStatus("");
      setFoco(null);
      setResumo(null);
      setErro(null);
      setMidia(nova);
      desenhar();
    },
    [desenhar, editor, s, sincronizar],
  );

  /** Desliga a câmera, se estiver ligada (o vídeo volta a aceitar `src`). */
  const pararCamera = useCallback(() => {
    const v = videoRef.current;
    const fluxo = v?.srcObject as MediaStream | null | undefined;
    fluxo?.getTracks().forEach((t) => t.stop());
    if (v && v.srcObject) v.srcObject = null;
  }, []);

  const abrirImagem = useCallback(
    async (url: string, nome: string, exemplo: Exemplo | null, opcoes: OpcoesAbertura = {}) => {
      const img = await carregarImagem(url, opcoes.cors);
      const v = videoRef.current;
      pararCamera();
      if (v) {
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
      trocarMidia({ tipo: "imagem", nome, largura: img.naturalWidth, altura: img.naturalHeight, imagem: img, url, exemplo, remota: opcoes.remota });
      s.exibido = img;
      s.revelar = 0;
      desenhar();
      if (s.motor) await analisar();
    },
    [analisar, desenhar, pararCamera, s, trocarMidia],
  );

  const abrirVideo = useCallback(
    async (url: string, nome: string, exemplo: Exemplo | null, opcoes: OpcoesAbertura = {}) => {
      const v = videoRef.current!;
      v.pause();
      pararCamera();
      if (opcoes.cors) v.crossOrigin = "anonymous";
      else v.removeAttribute("crossorigin");
      await new Promise<void>((resolve, reject) => {
        const ok = () => {
          limpar();
          resolve();
        };
        const falha = () => {
          limpar();
          reject(new Error("Este vídeo não abre neste navegador. Tente MP4 (H.264) ou WebM."));
        };
        const limpar = () => {
          v.removeEventListener("loadeddata", ok);
          v.removeEventListener("error", falha);
        };
        v.addEventListener("loadeddata", ok);
        v.addEventListener("error", falha);
        v.src = url;
        v.load();
      });
      trocarMidia({ tipo: "video", nome, largura: v.videoWidth, altura: v.videoHeight, imagem: null, url, exemplo, remota: opcoes.remota });
      setTempo({ atual: 0, total: v.duration || 0 });
      await analisar(0);
      if (!reduzir) void v.play().catch(() => undefined);
    },
    [analisar, pararCamera, reduzir, trocarMidia],
  );

  /** Se a rede ainda não começou a carregar (a seção nem apareceu na tela), começa agora. */
  const garantirMotor = useCallback(() => {
    if (!s.motor && !s.iniciando) void iniciarMotor(temWebGPU() ? "gpu" : "cpu");
  }, [iniciarMotor, s]);

  /** Vagas que a pessoa marcou na mídia atual (cópia), para guardar e devolver depois. */
  const vagasDaPessoa = useCallback((): Poligono[] => editor.vagas.map((p) => p.map((q) => [...q] as Ponto)), [editor]);

  /** Põe de volta vagas guardadas (na mídia da pessoa que acabou de abrir). */
  const restaurarVagas = useCallback(
    (vagas: Poligono[]) => {
      if (!vagas.length || !ehDaPessoa()) return;
      editor.vagas = vagas.map((p) => p.map((q) => [...q] as Ponto));
      avisoRef.current(`${vagas.length} ${vagas.length === 1 ? "vaga restaurada" : "vagas restauradas"}.`, true);
    },
    // ehDaPessoa só lê `s`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, s],
  );

  /** A câmera do aparelho, analisada quadro a quadro como um vídeo. */
  const abrirCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setErro("Este navegador não dá acesso à câmera (é preciso abrir a página por https ou localhost).");
      return;
    }
    setAbrindo("camera");
    setErro(null);
    garantirMotor();
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const v = videoRef.current!;
      v.pause();
      pararCamera();
      v.removeAttribute("src");
      await new Promise<void>((resolve, reject) => {
        const ok = () => {
          v.removeEventListener("loadedmetadata", ok);
          resolve();
        };
        v.addEventListener("loadedmetadata", ok);
        v.srcObject = fluxo;
        setTimeout(() => reject(new Error("A câmera não respondeu.")), 8000);
      });
      await v.play().catch(() => undefined);
      trocarMidia({ tipo: "video", nome: "Câmera ao vivo", largura: v.videoWidth, altura: v.videoHeight, imagem: null, url: "", exemplo: null, aoVivo: true });
      setTempo({ atual: 0, total: 0 });
      await analisar(v.currentTime);
    } catch (e) {
      const nome = e instanceof DOMException ? e.name : "";
      if (nome === "NotAllowedError") setErro("O acesso à câmera foi negado. Libere a câmera nas permissões do navegador e tente de novo.");
      else if (nome === "NotFoundError") setErro("Nenhuma câmera foi encontrada neste aparelho.");
      else setErro(`Não foi possível ligar a câmera: ${mensagemDeErro(e)}`);
    } finally {
      setAbrindo(null);
    }
  }, [analisar, garantirMotor, pararCamera, trocarMidia]);

  /** Fecha a mídia atual (e desliga a câmera). */
  const fechar = useCallback(() => {
    const v = videoRef.current;
    pararCamera();
    if (v) {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
    trocarMidia(null);
  }, [pararCamera, trocarMidia]);

  const abrirArquivo = useCallback(
    async (arquivo: File, vagas?: Poligono[]) => {
      const tipo = arquivo.type;
      const ehImagem = tipo.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(arquivo.name);
      const ehVideo = tipo.startsWith("video/") || /\.(mp4|m4v|webm|mov|ogv)$/i.test(arquivo.name);
      if (!ehImagem && !ehVideo) {
        setErro("Esse arquivo não é uma imagem nem um vídeo.");
        return;
      }
      setAbrindo("arquivo");
      setErro(null);
      garantirMotor();
      const url = URL.createObjectURL(arquivo);
      try {
        if (ehImagem) await abrirImagem(url, arquivo.name, null);
        else await abrirVideo(url, arquivo.name, null);
        if (vagas?.length) restaurarVagas(vagas);
      } catch (e) {
        URL.revokeObjectURL(url);
        setErro(mensagemDeErro(e));
      } finally {
        setAbrindo(null);
      }
    },
    [abrirImagem, abrirVideo, garantirMotor, restaurarVagas],
  );

  const abrirExemplo = useCallback(
    async (ex: Exemplo) => {
      setAbrindo(ex.id);
      setErro(null);
      garantirMotor();
      try {
        const url = await urlDoExemplo(ex);
        if (ex.tipo === "imagem") await abrirImagem(url, ex.rotulo, ex);
        else await abrirVideo(url, ex.rotulo, ex);
      } catch (e) {
        setErro(mensagemDeErro(e));
      } finally {
        setAbrindo(null);
      }
    },
    [abrirImagem, abrirVideo, garantirMotor],
  );

  /**
   * Câmera IP por link. RTSP não abre no navegador (precisa de um servidor que
   * converta para HLS, WebRTC ou MJPEG); http(s) abre como foto (snapshot ou
   * MJPEG, o quadro do momento) ou como vídeo, se a câmera liberar o acesso (CORS).
   */
  const abrirUrl = useCallback(
    async (endereco: string, nome?: string, vagas?: Poligono[]) => {
      const url = endereco.trim();
      if (/^rtsps?:/i.test(url)) {
        setErro("Links RTSP não abrem direto no navegador: é preciso um servidor que converta o fluxo para HLS, WebRTC ou MJPEG.");
        return false;
      }
      if (!/^https?:\/\//i.test(url)) {
        setErro("Informe um link que comece com http://, https:// ou rtsp://.");
        return false;
      }
      setAbrindo("url");
      setErro(null);
      garantirMotor();
      try {
        const ehVideo = /\.(mp4|m4v|webm|mov|ogv|m3u8)(\?|#|$)/i.test(url);
        const opcoes = { cors: true, remota: url };
        if (ehVideo) await abrirVideo(url, nome ?? url, null, opcoes);
        else await abrirImagem(url, nome ?? url, null, opcoes);
        if (vagas?.length) restaurarVagas(vagas);
        return true;
      } catch {
        let host = url;
        try {
          host = new URL(url).host;
        } catch {
          /* fica o texto inteiro */
        }
        setErro(`Sem conexão com ${host}. A câmera precisa estar acessível nesta rede e permitir acesso pelo navegador (CORS).`);
        return false;
      } finally {
        setAbrindo(null);
      }
    },
    [abrirImagem, abrirVideo, garantirMotor, restaurarVagas],
  );

  /** Roda a rede numa imagem fora do palco e decide as vagas (retângulos em pixels da imagem). */
  const analisarAvulso = useCallback(
    async (fonte: CanvasImageSource, largura: number, altura: number, vagas: Retangulo[]): Promise<AnaliseAvulsa | null> => {
      const rede = s.motor;
      const manifesto = s.manifesto;
      if (!rede || !manifesto) return null;
      const entrada = prepararEntrada(fonte, largura, altura);
      const { logits, ms } = await rodarNaFila(rede, entrada);
      const deteccoes = decodificar(logits, manifesto, s.limiar);
      const estados = classificarVagas(vagas, deteccoes, largura, altura).map((c) => ({ ...c, certa: null }));
      return { deteccoes, estados, ms };
    },
    // rodarNaFila só lê `s`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s],
  );

  // ---------------- controles ----------------

  const setLimiar = useCallback(
    (v: number) => {
      s.limiar = v;
      s.acumulado.clear();
      s.serie = [];
      setLimiarEstado(v);
      recalcular(true);
      desenhar();
    },
    [desenhar, recalcular, s],
  );

  const setCamadas = useCallback(
    (lista: Camada[]) => {
      s.camadas = new Set(lista);
      setCamadasEstado(lista);
      desenhar();
    },
    [desenhar, s],
  );

  const alternarVideo = useCallback(() => {
    const v = videoRef.current;
    if (!v || s.midia?.tipo !== "video") return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  }, [s]);

  const buscar = useCallback((t: number) => {
    const v = videoRef.current;
    if (v && Number.isFinite(t)) v.currentTime = t;
  }, []);

  /** PNG com o resultado na resolução da mídia (até 1920 px), sem as marcas de edição. */
  const baixarImagem = useCallback(async () => {
    const m = s.midia;
    if (!m || !s.exibido) return;
    const salvar = await formaDeSalvar();
    if (!salvar) return;
    const escala = Math.min(1, LADO_MAXIMO / Math.max(m.largura, m.altura));
    const c = document.createElement("canvas");
    c.width = Math.round(m.largura * escala);
    c.height = Math.round(m.altura * escala);
    desenharCena(c.getContext("2d")!, c.width, c.height, cenaAtual(1, null, false));
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) return;
    const nome = `deteccao-${m.nome.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "_") || "imagem"}.png`;
    try {
      await salvar(nome, blob);
    } catch (e) {
      if (!foiRecusado(e)) setErro("Não foi possível salvar a imagem aqui.");
    }
    // cenaAtual só lê `s` e o editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s]);

  // ---------------- ações do editor (botões) ----------------

  const acoes = {
    desenhar(ligar: boolean) {
      if (ligar) {
        s.mira ??= s.midia ? [s.midia.largura / 2, s.midia.altura / 2] : null;
        editor.comecarDesenho();
        telaRef.current?.focus({ preventScroll: true });
      } else {
        editor.pararDesenho();
        avisoRef.current("Desenho encerrado.", false);
      }
    },
    sugerir() {
      if (!ehDaPessoa()) return;
      const m = s.midia!;
      const lugares = m.tipo === "video" && s.agrupador.quadros >= 2 ? s.agrupador.lugares() : semNanicos(caixasDosCarros());
      editor.sugerir(lugares);
    },
    aceitar: (i: number) => editor.aceitar(i),
    recusar: (i: number) => editor.recusar(i),
    aceitarTodas: () => editor.aceitarTodas(),
    recusarTodas: () => editor.recusarTodas(),
    excluir: (i: number) => editor.excluir(i),
    girar(angulo: number) {
      editor.girarSelecao(angulo);
    },
    desfazer: () => editor.desfazer(),
    apagarTudo: () => editor.apagarTudo(),
    /** Esc: cancela a vaga em andamento, sai do desenho ou tira a seleção. */
    escape() {
      if (editor.desenhando) {
        if (editor.pontos.length) editor.cancelarVagaAtual();
        else acoes.desenhar(false);
      } else if (editor.selecao) {
        editor.selecionar(null);
        sincronizar();
        desenhar();
      }
    },
  };

  /** Onde pôr o menu da seleção: canto de cima à direita do item, em px do palco. */
  function posicaoDoMenu(): { x: number; y: number; embaixo: boolean } | null {
    const sel = editor.selecao;
    const e = s.encaixe;
    const tela = telaRef.current;
    if (!sel || !e || !tela) return null;
    const p = sel.tipo === "vaga" ? editor.vagas[sel.i] : editor.sugestoes[sel.i];
    if (!p) return null;
    const [x1, y1, x2, y2] = caixaDe(p);
    const [ax, ay] = naTela(e, [x2, y1]);
    const [, by] = naTela(e, [x1, y2]);
    // acima da vaga; se não couber (ou colidir com a alça de giro), embaixo
    const embaixo = ay < 64 + (sel.tipo === "vaga" ? 30 : 0);
    return { x: Math.min(tela.clientWidth - 8, ax), y: embaixo ? by + 8 : ay - 8 - (sel.tipo === "vaga" ? 30 : 0), embaixo };
  }

  // ---------------- ponteiro ----------------

  function pontoNoPalco(ev: EventoPonteiro<HTMLCanvasElement>): Ponto {
    const r = ev.currentTarget.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  }

  function paraMidia(ev: EventoPonteiro<HTMLCanvasElement>): Ponto | null {
    const e = s.encaixe;
    const m = s.midia;
    if (!e || !m) return null;
    const [px, py] = pontoNoPalco(ev);
    const x = (px - e.x) / e.escala;
    const y = (py - e.y) / e.escala;
    return [Math.min(m.largura, Math.max(0, x)), Math.min(m.altura, Math.max(0, y))];
  }

  function dentroDaMidia(ev: EventoPonteiro<HTMLCanvasElement>) {
    const e = s.encaixe;
    if (!e) return false;
    const [x, y] = pontoNoPalco(ev);
    return x >= e.x && x <= e.x + e.w && y >= e.y && y <= e.y + e.h;
  }

  /** Alça da vaga selecionada debaixo do ponteiro: giro, canto (índice) ou nada. */
  function alcaEm(pt: Ponto): { tipo: "giro" } | { tipo: "vertice"; v: number } | null {
    const sel = editor.selecao;
    const e = s.encaixe;
    if (sel?.tipo !== "vaga" || !e || editor.desenhando || !s.camadas.has("vagas")) return null;
    const v = editor.vagas[sel.i];
    const g = naTela(e, alcaDeGiro(v, e));
    if (Math.hypot(pt[0] - g[0], pt[1] - g[1]) <= TOLERANCIA) return { tipo: "giro" };
    for (let k = 0; k < v.length; k++) {
      const q = naTela(e, v[k]);
      if (Math.abs(pt[0] - q[0]) <= ALCA / 2 + 4 && Math.abs(pt[1] - q[1]) <= ALCA / 2 + 4) return { tipo: "vertice", v: k };
    }
    return null;
  }

  function capturar(ev: EventoPonteiro<HTMLCanvasElement>) {
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId);
    } catch {
      // ponteiro que já terminou: segue sem captura
    }
  }

  function soltar(ev: EventoPonteiro<HTMLCanvasElement>) {
    if (ev.currentTarget.hasPointerCapture?.(ev.pointerId)) ev.currentTarget.releasePointerCapture(ev.pointerId);
  }

  function cursor(ev: EventoPonteiro<HTMLCanvasElement>, valor: string) {
    if (ev.currentTarget.style.cursor !== valor) ev.currentTarget.style.cursor = valor;
  }

  const ponteiro = {
    onPointerDown(ev: EventoPonteiro<HTMLCanvasElement>) {
      if (ev.button !== 0 || !ehDaPessoa()) return;
      const p = paraMidia(ev);
      if (!p) return;
      const pt = pontoNoPalco(ev);
      if (editor.desenhando) {
        if (!dentroDaMidia(ev)) return;
        ev.preventDefault();
        capturar(ev);
        s.pressao = { inicio: p, tela: pt, arrastou: false };
        s.miraVisivel = false;
        return;
      }
      const alca = alcaEm(pt);
      if (alca && editor.selecao) {
        ev.preventDefault();
        capturar(ev);
        editor.comecarArraste(alca.tipo, editor.selecao.i, alca.tipo === "vertice" ? alca.v : 0, p);
        setArrastando(true);
        return;
      }
      if (s.camadas.has("vagas")) {
        const i = editor.vagaEm(p);
        if (i >= 0) {
          ev.preventDefault();
          capturar(ev);
          editor.selecionar({ tipo: "vaga", i });
          editor.comecarArraste("vaga", i, 0, p);
          setArrastando(true);
          sincronizar();
          desenhar();
          return;
        }
      }
      const j = editor.sugestaoEm(p);
      if (j >= 0) {
        editor.selecionar({ tipo: "sugestao", i: j });
        setStatus(`Sugestão ${j + 1} de ${editor.sugestoes.length}: aceite ou recuse.`);
      } else editor.selecionar(null);
      sincronizar();
      desenhar();
    },
    onPointerMove(ev: EventoPonteiro<HTMLCanvasElement>) {
      const m = s.midia;
      if (!m) return;
      const p = paraMidia(ev);
      if (!p) return;
      if (editor.arraste) {
        cursor(ev, "grabbing");
        editor.arrastar(p, m.largura, m.altura);
        desenhar();
        return;
      }
      if (ehDaPessoa() && editor.desenhando) {
        cursor(ev, "crosshair");
        const pr = s.pressao;
        if (pr) {
          const pt = pontoNoPalco(ev);
          if (!pr.arrastou && Math.hypot(pt[0] - pr.tela[0], pt[1] - pr.tela[1]) > 6 && !editor.pontos.length) pr.arrastou = true;
          if (pr.arrastou)
            editor.retangulo = [Math.min(pr.inicio[0], p[0]), Math.min(pr.inicio[1], p[1]), Math.max(pr.inicio[0], p[0]), Math.max(pr.inicio[1], p[1])];
        }
        editor.cursor = dentroDaMidia(ev) ? p : null;
        desenhar();
        return;
      }
      if (ev.pointerType !== "mouse") return;
      const pt = pontoNoPalco(ev);
      const alca = ehDaPessoa() ? alcaEm(pt) : null;
      const achado = !alca && dentroDaMidia(ev) ? acharSobPonteiro(p) : null;
      if (ehDaPessoa()) cursor(ev, alca ? (alca.tipo === "giro" ? "grab" : "move") : achado?.tipo === "vaga" ? "grab" : achado?.tipo === "sugestao" ? "pointer" : "default");
      const novo = achado && achado.tipo !== "sugestao" ? { tipo: achado.tipo, i: achado.i } : null;
      if (novo?.tipo !== s.foco?.tipo || novo?.i !== s.foco?.i) {
        s.foco = novo;
        desenhar();
      }
      setFoco(achado ? { ...achado, x: pt[0], y: pt[1] } : null);
    },
    onPointerUp(ev: EventoPonteiro<HTMLCanvasElement>) {
      soltar(ev);
      if (editor.arraste) {
        editor.terminarArraste();
        setArrastando(false);
        sincronizar();
        desenhar();
        return;
      }
      const pr = s.pressao;
      if (!pr || !editor.desenhando) return;
      s.pressao = null;
      const p = paraMidia(ev) ?? pr.inicio;
      if (pr.arrastou) {
        editor.criarRetangulo([Math.min(pr.inicio[0], p[0]), Math.min(pr.inicio[1], p[1]), Math.max(pr.inicio[0], p[0]), Math.max(pr.inicio[1], p[1])]);
        return;
      }
      // clique: marca um canto; no primeiro canto (com 3 ou mais), fecha a vaga
      const e = s.encaixe!;
      const primeiro = editor.pontos[0];
      if (primeiro && editor.pontos.length >= 3) {
        const [ax, ay] = naTela(e, primeiro);
        const [bx, by] = naTela(e, pr.inicio);
        if (Math.hypot(ax - bx, ay - by) <= TOLERANCIA) {
          editor.fechar();
          return;
        }
      }
      editor.adicionarPonto(pr.inicio);
    },
    onPointerCancel(ev: EventoPonteiro<HTMLCanvasElement>) {
      soltar(ev);
      s.pressao = null;
      if (editor.arraste) {
        editor.terminarArraste();
        setArrastando(false);
      }
      editor.retangulo = null;
      desenhar();
    },
    onPointerLeave() {
      if (editor.desenhando && editor.cursor && !s.pressao) {
        editor.cursor = null;
        desenhar();
      }
      if (s.foco) {
        s.foco = null;
        desenhar();
      }
      setFoco(null);
    },
  };

  function acharSobPonteiro(p: Ponto): { tipo: "carro" | "vaga" | "sugestao"; i: number } | null {
    const m = s.midia!;
    const [x, y] = p;
    if (ehDaPessoa()) {
      const j = editor.sugestaoEm(p);
      if (j >= 0) return { tipo: "sugestao", i: j };
    }
    let melhor: { tipo: "carro" | "vaga"; i: number } | null = null;
    let menor = Infinity;
    if (s.camadas.has("caixas")) {
      s.deteccoes.forEach((d, i) => {
        const [x1, y1, x2, y2] = [d.caixa[0] * m.largura, d.caixa[1] * m.altura, d.caixa[2] * m.largura, d.caixa[3] * m.altura];
        const area = (x2 - x1) * (y2 - y1);
        if (x >= x1 && x <= x2 && y >= y1 && y <= y2 && area < menor) {
          menor = area;
          melhor = { tipo: "carro", i };
        }
      });
    }
    if (!melhor && s.camadas.has("vagas")) {
      poligonosAtuais().forEach((v, i) => {
        const [x1, y1, x2, y2] = caixaDe(v);
        const area = (x2 - x1) * (y2 - y1);
        if (contem(v, p) && area < menor) {
          menor = area;
          melhor = { tipo: "vaga", i };
        }
      });
    }
    return melhor;
  }

  // ---------------- teclado no palco ----------------

  const teclado = {
    onKeyDown(ev: EventoTecla<HTMLCanvasElement>) {
      const m = s.midia;
      if (!m || m.exemplo) return;
      const tecla = ev.key;
      const setas: Record<string, Ponto> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const lado = Math.max(m.largura, m.altura);
      let tratada = true;
      if (editor.desenhando) {
        const [x, y] = s.mira ?? [m.largura / 2, m.altura / 2];
        if (tecla in setas) {
          const passo = lado * (ev.shiftKey ? 0.05 : 0.01);
          s.mira = [Math.min(m.largura, Math.max(0, x + setas[tecla][0] * passo)), Math.min(m.altura, Math.max(0, y + setas[tecla][1] * passo))];
          s.miraVisivel = true;
          editor.cursor = s.mira;
          desenhar();
        } else if (tecla === "Enter" || tecla === " ") {
          s.mira = [x, y];
          s.miraVisivel = true;
          editor.adicionarPonto([x, y]);
        } else if (tecla === "Backspace") editor.removerUltimoPonto();
        else if (tecla === "Escape") acoes.escape();
        else tratada = false;
      } else {
        const sel = editor.selecao;
        const minuscula = tecla.toLowerCase();
        if ((ev.ctrlKey || ev.metaKey) && minuscula === "z") editor.desfazer();
        else if (minuscula === "d") acoes.desenhar(true);
        else if (minuscula === "n") {
          editor.proxima(ev.shiftKey ? -1 : 1);
          sincronizar();
          desenhar();
        } else if ((tecla === "Enter" || tecla === " ") && sel?.tipo === "sugestao") editor.aceitar(sel.i);
        else if ((tecla === "Delete" || tecla === "Backspace") && sel) {
          if (sel.tipo === "sugestao") editor.recusar(sel.i);
          else editor.excluir(sel.i);
        } else if (tecla in setas && sel?.tipo === "vaga") {
          const passo = lado * (ev.shiftKey ? 0.025 : 0.005);
          editor.empurrar(setas[tecla][0] * passo, setas[tecla][1] * passo, m.largura, m.altura);
        } else if (minuscula === "v" && sel?.tipo === "vaga") {
          editor.proximoVertice();
        } else if (minuscula === "r" && sel?.tipo === "vaga") {
          editor.girarSelecao(((ev.shiftKey ? -5 : 5) * Math.PI) / 180);
        } else if (tecla === "Escape" && sel) acoes.escape();
        else tratada = false;
      }
      if (tratada) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    },
    onFocus(ev: EventoFoco<HTMLCanvasElement>) {
      // a mira só aparece para quem chegou pelo teclado
      s.miraVisivel = ev.currentTarget.matches(":focus-visible");
      desenhar();
    },
    onBlur() {
      s.miraVisivel = false;
      desenhar();
    },
  };

  // ---------------- efeitos ----------------

  // Carrega a rede quando a seção se aproxima da tela.
  useEffect(() => {
    const palco = palcoRef.current;
    if (!palco) return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        obs.disconnect();
        garantirMotor();
      },
      { rootMargin: "900px 0px" },
    );
    obs.observe(palco);
    return () => obs.disconnect();
  }, [garantirMotor]);

  // Redesenha quando o palco muda de tamanho (e reposiciona o menu da seleção).
  useEffect(() => {
    const tela = telaRef.current;
    if (!tela) return;
    const obs = new ResizeObserver(() => {
      desenhar();
      setGeometria((g) => g + 1);
    });
    obs.observe(tela);
    return () => obs.disconnect();
  }, [desenhar]);

  // Laço do vídeo: a cada quadro novo, se a rede estiver livre, ela analisa esse quadro.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || midia?.tipo !== "video") return;
    let vivo = true;
    let id = 0;
    const comRVFC = "requestVideoFrameCallback" in v;
    let ultimoTempo = -1;
    const quadroNovo = (t: number) => {
      if (s.ocupado) s.pendente = true;
      else void analisar(t);
    };
    const aoQuadro = (_: number, meta: VideoFrameCallbackMetadata) => {
      if (!vivo) return;
      quadroNovo(meta.mediaTime);
      id = v.requestVideoFrameCallback(aoQuadro);
    };
    const aoPintar = () => {
      if (!vivo) return;
      if (v.currentTime !== ultimoTempo && v.readyState >= 2) {
        ultimoTempo = v.currentTime;
        quadroNovo(v.currentTime);
      }
      id = requestAnimationFrame(aoPintar);
    };
    const aoBuscar = () => quadroNovo(v.currentTime);
    const aoTempo = () => setTempo({ atual: v.currentTime, total: v.duration || 0 });
    const aoTocar = () => setTocando(true);
    const aoPausar = () => {
      setTocando(false);
      recalcular(true);
    };
    v.addEventListener("seeked", aoBuscar);
    v.addEventListener("timeupdate", aoTempo);
    v.addEventListener("play", aoTocar);
    v.addEventListener("pause", aoPausar);
    setTocando(!v.paused);
    if (comRVFC) id = v.requestVideoFrameCallback(aoQuadro);
    else id = requestAnimationFrame(aoPintar);
    return () => {
      vivo = false;
      if (comRVFC) v.cancelVideoFrameCallback(id);
      else cancelAnimationFrame(id);
      v.removeEventListener("seeked", aoBuscar);
      v.removeEventListener("timeupdate", aoTempo);
      v.removeEventListener("play", aoTocar);
      v.removeEventListener("pause", aoPausar);
    };
  }, [midia, analisar, recalcular, s]);

  // Libera a placa de vídeo e os arquivos ao sair.
  useEffect(
    () => () => {
      cancelAnimationFrame(s.animacao);
      s.motor?.destruir();
      s.motor = null;
      if (s.midia && !s.midia.exemplo) URL.revokeObjectURL(s.midia.url);
      pararCamera();
    },
    [pararCamera, s],
  );

  return {
    palcoRef,
    telaRef,
    videoRef,
    motor,
    midia,
    abrindo,
    erro,
    analisando,
    limiar,
    camadas,
    resumo,
    tocando,
    tempo,
    foco,
    edicao,
    status,
    arrastando,
    ponteiro,
    teclado,
    posicaoDoMenu,
    detalhes: {
      deteccao: (i: number) => s.deteccoes[i],
      vaga: (i: number) => s.estados[i] as EstadoVaga | undefined,
    },
    acoes,
    iniciarMotor,
    abrirArquivo,
    abrirExemplo,
    abrirCamera,
    abrirUrl,
    analisarAvulso,
    fechar,
    vagasDaPessoa,
    setLimiar,
    setCamadas,
    alternarVideo,
    buscar,
    baixarImagem,
    limparErro: () => setErro(null),
  };
}

export type Detector = ReturnType<typeof useDetector>;

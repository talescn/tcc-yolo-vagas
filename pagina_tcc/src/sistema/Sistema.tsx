import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode, type RefObject } from "react";
import {
  ArrowsInIcon,
  ArrowsOutIcon,
  CaretDoubleLeftIcon,
  CaretDoubleRightIcon,
  CircleNotchIcon,
  CpuIcon,
  DeviceMobileCameraIcon,
  DownloadSimpleIcon,
  FilmStripIcon,
  GraphicsCardIcon,
  ImagesIcon,
  LinkSimpleIcon,
  ListIcon,
  MonitorPlayIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SquaresFourIcon,
  StopIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Amostra } from "@/componentes/Amostra";
import { EXEMPLOS, NOME_CLIMA, type Exemplo } from "@/componentes/teste/exemplos";
import type { Poligono } from "@/componentes/teste/geometria";
import { useDetector, type Camada, type Detector } from "@/componentes/teste/useDetector";
import { formaDeSalvar } from "@/lib/baixar";
import { decimal, inteiro, porcento } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { temWebGPU } from "@/rede";
import { ControlesVideo, DicaFoco, FerramentasVagas, MenuSelecao, descreverPalco } from "@/telas/AoVivo";

import { carregarEstacionamento, descreverFonte, linkSemSenha, novoId, salvarEstacionamento, type Camera } from "./cameras";
import { GestaoCameras } from "./GestaoCameras";
import { miniaturaDeVideo } from "./miniatura";
import { PainelGeral } from "./PainelGeral";

// Interface do sistema como o usuário final a veria: escolhe a fonte (câmera ao
// vivo, as fotos de exemplo da câmera UFPR05 ou os próprios arquivos) e vê,
// para cada vaga, se está livre ou ocupada. A rede roda neste navegador.

interface Item {
  id: string;
  arquivo: File;
  tipo: "imagem" | "video";
  miniatura: string | null;
  /** vagas que a pessoa marcou neste arquivo, guardadas ao trocar de fonte */
  vagas: Poligono[];
}

type Fonte = "camera" | "exemplo" | "arquivo" | "link" | null;
type Vista = "monitor" | "painel" | "cameras";

let proximoId = 0;

const ehVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|m4v|webm|mov|ogv)$/i.test(f.name);
const ehMidia = (f: File) => ehVideo(f) || f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name);

const duracao = (ms: number) => (ms < 1000 ? `${inteiro(ms)} ms` : `${decimal(ms / 1000, 1)} s`);
const plural = (n: number, um: string, varios: string) => `${inteiro(n)} ${n === 1 ? um : varios}`;
const hora = (h: string) => h.replace(":", "h");

function lerPreferencia(chave: string) {
  try {
    return localStorage.getItem(`monitor-vagas:${chave}`);
  } catch {
    return null;
  }
}
function guardarPreferencia(chave: string, valor: string) {
  try {
    localStorage.setItem(`monitor-vagas:${chave}`, valor);
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}

/** Tela cheia da página inteira (botão no cabeçalho e tecla F). */
function useTelaCheia(avisar: (texto: string) => void) {
  const [cheia, setCheia] = useState(false);
  useEffect(() => {
    const mudou = () => setCheia(!!document.fullscreenElement);
    mudou();
    document.addEventListener("fullscreenchange", mudou);
    return () => document.removeEventListener("fullscreenchange", mudou);
  }, []);
  const alternar = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        if (!document.fullscreenEnabled) throw new Error("indisponível");
        await document.documentElement.requestFullscreen();
      }
    } catch {
      avisar("O navegador não deixou abrir em tela cheia aqui. Use F11 ou abra a página numa aba própria.");
    }
  }, [avisar]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.key !== "f" && e.key !== "F") || e.ctrlKey || e.metaKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest("input, textarea, select, [contenteditable], canvas")) return;
      e.preventDefault();
      void alternar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alternar]);
  return { cheia, alternar };
}

const NAVEGACAO: { vista: Vista; rotulo: string; icone: ReactNode }[] = [
  { vista: "monitor", rotulo: "Monitor", icone: <MonitorPlayIcon weight="bold" aria-hidden="true" /> },
  { vista: "painel", rotulo: "Painel geral", icone: <SquaresFourIcon weight="bold" aria-hidden="true" /> },
  { vista: "cameras", rotulo: "Câmeras", icone: <VideoCameraIcon weight="bold" aria-hidden="true" /> },
];

export function Sistema() {
  const d = useDetector();
  const { iniciarMotor, abrirExemplo, abrirArquivo, abrirCamera, abrirUrl, vagasDaPessoa, fechar, acoes, alternarVideo } = d;
  const [itens, setItens] = useState<Item[]>([]);
  const [arquivoAtivo, setArquivoAtivo] = useState<string | null>(null);
  const [cameraAtiva, setCameraAtiva] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>("monitor");
  const [recolhida, setRecolhida] = useState(() => lerPreferencia("barra-recolhida") === "1");
  const [menuAberto, setMenuAberto] = useState(false);
  const [estacionamento, setEstacionamento] = useState(carregarEstacionamento);
  const [link, setLink] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const entradaRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const { cheia, alternar: alternarTelaCheia } = useTelaCheia(setAviso);

  useEffect(() => salvarEstacionamento(estacionamento), [estacionamento]);
  useEffect(() => guardarPreferencia("barra-recolhida", recolhida ? "1" : "0"), [recolhida]);
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(id);
  }, [aviso]);

  const m = d.midia;
  const fonte: Fonte = !m ? null : m.aoVivo ? "camera" : m.exemplo ? "exemplo" : m.remota ? "link" : "arquivo";
  const ativoId = fonte === "arquivo" ? arquivoAtivo : null;
  const camera = estacionamento.cameras.find((c) => c.id === cameraAtiva) ?? null;

  // Ao abrir: carrega a rede e mostra uma foto de exemplo (a tela nunca começa vazia).
  const iniciou = useRef(false);
  useEffect(() => {
    if (iniciou.current) return;
    iniciou.current = true;
    void iniciarMotor(temWebGPU() ? "gpu" : "cpu");
    void abrirExemplo(EXEMPLOS.find((e) => e.id === "nublado") ?? EXEMPLOS[0]);
  }, [iniciarMotor, abrirExemplo]);

  // Esc: cancela a vaga em andamento, sai do desenho ou tira a seleção
  const editando = d.edicao.desenhando || !!d.edicao.selecao;
  useEffect(() => {
    if (!editando) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") acoes.escape();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [editando, acoes]);

  /** Antes de trocar de fonte, guarda as vagas marcadas no arquivo ou na câmera por link aberta. */
  const guardarVagas = useCallback(() => {
    if (ativoId) {
      const vagas = vagasDaPessoa();
      setItens((lista) => lista.map((it) => (it.id === ativoId ? { ...it, vagas } : it)));
    } else if (fonte === "link" && camera?.fonte.tipo === "link") {
      const vagas = vagasDaPessoa();
      setEstacionamento((e) => ({ ...e, cameras: e.cameras.map((c) => (c.id === camera.id ? { ...c, vagas } : c)) }));
    }
  }, [ativoId, camera, fonte, vagasDaPessoa]);

  const irPara = useCallback(
    (v: Vista) => {
      setMenuAberto(false);
      if (v === vista) return;
      guardarVagas();
      // fora do monitor, o vídeo para: a rede fica livre para o painel
      if (vista === "monitor" && d.tocando) alternarVideo();
      setVista(v);
    },
    [alternarVideo, d.tocando, guardarVagas, vista],
  );

  /** Prepara a troca de fonte: guarda as vagas, volta ao monitor e fecha a gaveta. */
  const trocarFonte = (deCamera: string | null) => {
    guardarVagas();
    setCameraAtiva(deCamera);
    setVista("monitor");
    setMenuAberto(false);
  };

  const abrirItem = useCallback(
    (it: Item, deCamera: string | null = null) => {
      setCameraAtiva(deCamera);
      setVista("monitor");
      setMenuAberto(false);
      if (it.id === ativoId) return;
      guardarVagas();
      setArquivoAtivo(it.id);
      void abrirArquivo(it.arquivo, it.vagas);
    },
    [abrirArquivo, ativoId, guardarVagas],
  );

  const adicionar = useCallback(
    (arquivos: FileList | File[] | null | undefined) => {
      const validos = Array.from(arquivos ?? []).filter(ehMidia);
      if (!validos.length) return;
      const novos: Item[] = validos.map((f) => ({
        id: `arq-${++proximoId}`,
        arquivo: f,
        tipo: ehVideo(f) ? "video" : "imagem",
        miniatura: ehVideo(f) ? null : URL.createObjectURL(f),
        vagas: [],
      }));
      setItens((lista) => [...novos, ...lista]);
      for (const it of novos) {
        if (it.tipo !== "video") continue;
        void miniaturaDeVideo(it.arquivo).then((url) => {
          if (url) setItens((lista) => lista.map((x) => (x.id === it.id ? { ...x, miniatura: url } : x)));
        });
      }
      // na gestão de câmeras, o arquivo só entra na lista (para virar câmera)
      if (vista === "cameras") return;
      abrirItem(novos[0]);
    },
    [abrirItem, vista],
  );

  const remover = (it: Item) => {
    if (it.id === ativoId) fechar();
    if (it.miniatura?.startsWith("blob:")) URL.revokeObjectURL(it.miniatura);
    setItens((lista) => lista.filter((x) => x.id !== it.id));
  };

  const escolherExemplo = (ex: Exemplo, deCamera: string | null = null) => {
    trocarFonte(deCamera);
    void abrirExemplo(ex);
  };

  const ligarCamera = (deCamera: string | null = null) => {
    trocarFonte(deCamera);
    void abrirCamera();
  };

  const conectarLink = (url: string, deCamera: Camera | null = null) => {
    if (!url.trim()) {
      setRecolhida(false);
      setTimeout(() => linkRef.current?.focus(), 50);
      return;
    }
    trocarFonte(deCamera?.id ?? null);
    void abrirUrl(url, deCamera?.nome, deCamera?.vagas);
  };

  const cadastrarLink = () => {
    const url = link.trim();
    if (!url) return linkRef.current?.focus();
    const c: Camera = {
      id: novoId(),
      nome: `Câmera ${String(estacionamento.cameras.length + 1).padStart(2, "0")}`,
      local: "",
      fonte: { tipo: "link", url },
    };
    setEstacionamento((e) => ({ ...e, cameras: [...e.cameras, c] }));
    setAviso(`${c.nome} cadastrada. Dê um nome e um local para ela em Câmeras.`);
    setLink("");
    conectarLink(url, c);
  };

  const abrirCadastrada = (c: Camera) => {
    const f = c.fonte;
    if (f.tipo === "exemplo") {
      const ex = EXEMPLOS.find((e) => e.id === f.exemplo);
      if (ex) escolherExemplo(ex, c.id);
    } else if (f.tipo === "arquivo") {
      const it = itens.find((x) => x.id === f.item);
      if (it) abrirItem(it, c.id);
      else setAviso("O arquivo desta câmera não está mais aberto. Envie de novo em Meus arquivos.");
    } else if (f.tipo === "link") conectarLink(f.url, c);
    else ligarCamera(c.id);
  };

  const escolherArquivos = () => entradaRef.current?.click();

  const barra = (gaveta: boolean) => (
    <BarraLateral
      d={d}
      vista={vista}
      irPara={irPara}
      gaveta={gaveta}
      onRecolher={() => (gaveta ? setMenuAberto(false) : setRecolhida(true))}
      fonte={fonte}
      cameras={estacionamento.cameras}
      cameraAtiva={cameraAtiva}
      onCadastrada={abrirCadastrada}
      onExemplo={(ex) => escolherExemplo(ex)}
      onLigarCamera={() => ligarCamera()}
      onDesligarCamera={fechar}
      link={link}
      setLink={setLink}
      linkRef={linkRef}
      onConectar={() => conectarLink(link)}
      onCadastrarLink={cadastrarLink}
      itens={itens}
      ativoId={ativoId}
      arquivoAtivo={arquivoAtivo}
      onItem={(it) => abrirItem(it)}
      onRemover={remover}
      onEscolherArquivos={escolherArquivos}
    />
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Cabecalho d={d} cheia={cheia} onTelaCheia={() => void alternarTelaCheia()} onMenu={() => setMenuAberto(true)} />

      <div className="flex min-h-0 flex-1">
        {/* computador: barra inteira ou recolhida numa faixa de ícones */}
        <aside
          aria-label="Menu e fontes de imagem"
          className={cn("hidden shrink-0 border-r border-linha bg-piso lg:flex lg:flex-col", recolhida ? "w-[4.5rem]" : "w-[18rem]")}
        >
          {recolhida ? (
            <Trilho
              vista={vista}
              irPara={irPara}
              fonte={fonte}
              onExpandir={() => setRecolhida(false)}
              onLigarCamera={() => ligarCamera()}
              onLink={() => conectarLink("")}
              onExemplos={() => setRecolhida(false)}
              onEscolherArquivos={escolherArquivos}
            />
          ) : (
            barra(false)
          )}
        </aside>

        {/* celular e janela estreita: gaveta por cima */}
        {menuAberto && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <button type="button" aria-label="Fechar o menu" className="absolute inset-0 bg-black/40" onClick={() => setMenuAberto(false)} />
            <aside className="absolute inset-y-0 left-0 flex w-[19rem] max-w-[88vw] flex-col bg-piso shadow-[0_0_40px_rgb(0_0_0/0.25)]">{barra(true)}</aside>
          </div>
        )}

        <div className="min-w-0 flex-1 overflow-y-auto">
          {/* o monitor fica montado (escondido) nas outras telas: a rede e o vídeo continuam ligados a ele */}
          <div className={cn("grid min-h-full gap-px bg-linha xl:grid-cols-[minmax(0,1fr)_21rem]", vista !== "monitor" && "hidden")}>
            <main className="flex min-w-0 flex-col gap-3 bg-piso px-4 py-5 lg:px-6">
              <BarraFonte d={d} fonte={fonte} camera={camera} />
              <Visor d={d} onArquivos={adicionar} escolher={escolherArquivos} />
              {m?.tipo === "video" && !m.aoVivo && <ControlesVideo d={d} />}
              {m?.aoVivo && <ControlesCamera d={d} />}
              {(fonte === "arquivo" || fonte === "camera" || fonte === "link") && <FerramentasVagas d={d} />}
            </main>
            <Painel d={d} />
          </div>
          <div className={cn(vista !== "painel" && "hidden")}>
            <PainelGeral
              d={d}
              estacionamento={estacionamento}
              arquivos={itens}
              ativo={vista === "painel"}
              onAbrir={abrirCadastrada}
              onGerenciar={() => irPara("cameras")}
            />
          </div>
          {vista === "cameras" && (
            <GestaoCameras
              estacionamento={estacionamento}
              arquivos={itens.map((i) => ({ id: i.id, nome: i.arquivo.name }))}
              onMudar={setEstacionamento}
              onAbrir={abrirCadastrada}
              onPainel={() => irPara("painel")}
              onEnviarArquivo={escolherArquivos}
            />
          )}
        </div>
      </div>

      {aviso && (
        <div role="status" className="fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
          <p className="flex max-w-xl items-start gap-3 rounded-md bg-piso-3 px-4 py-3 text-[0.9375rem] leading-snug shadow-[0_12px_40px_rgb(0_0_0/0.2)] ring-1 ring-linha">
            <span className="flex-1">{aviso}</span>
            <button type="button" onClick={() => setAviso(null)} aria-label="Fechar aviso" className="-m-1 grid size-6 shrink-0 place-items-center">
              <XIcon weight="bold" className="size-3.5" aria-hidden="true" />
            </button>
          </p>
        </div>
      )}

      <input
        ref={entradaRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          adicionar(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- cabeçalho

function Cabecalho({ d, cheia, onTelaCheia, onMenu }: { d: Detector; cheia: boolean; onTelaCheia: () => void; onMenu: () => void }) {
  const mo = d.motor;
  let texto: string;
  let cor = "bg-tinta-3";
  if (mo.fase === "pronto") {
    texto = `Rede pronta · ${mo.tipo === "gpu" ? "placa de vídeo" : "processador"}`;
    cor = "bg-livre";
  } else if (mo.fase === "erro") {
    texto = "A rede não carregou";
    cor = "bg-ocupada";
  } else texto = "Carregando a rede…";
  const carregando = mo.fase === "carregando" || mo.fase === "ocioso";
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-linha bg-piso-2 px-3 py-2.5 lg:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <Button variant="ghost" size="icon" className="-ml-1 lg:hidden" onClick={onMenu} aria-label="Abrir o menu">
          <ListIcon weight="bold" className="size-5" aria-hidden="true" />
        </Button>
        <svg viewBox="0 0 32 32" className="size-9 shrink-0" aria-hidden="true">
          <rect width="32" height="32" rx="7" style={{ fill: "var(--piso)" }} />
          <path d="M9 25V7h14v18" style={{ fill: "none", stroke: "var(--amarelo)", strokeWidth: 3.5 }} />
        </svg>
        <div className="grid min-w-0 gap-1">
          <h1 className="truncate font-display text-[1.625rem] leading-none font-black tracking-wide uppercase sm:text-[1.75rem]">Monitor de Vagas</h1>
          <p className="hidden truncate text-[0.8125rem] leading-none text-tinta-3 sm:block">
            Detecção de carros e ocupação de vagas por rede neural convolucional
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden items-center gap-2 rounded-full border border-linha bg-piso px-3 py-1.5 text-[0.875rem] font-semibold md:inline-flex">
          {carregando ? (
            <CircleNotchIcon weight="bold" className="size-3.5 animate-spin text-carro" aria-hidden="true" />
          ) : (
            <span className={cn("size-2 rounded-full", cor)} aria-hidden="true" />
          )}
          {texto}
        </span>
        <Button
          variant="outline"
          size="icon"
          className="size-10"
          onClick={onTelaCheia}
          aria-label={cheia ? "Sair da tela cheia" : "Tela cheia"}
          title={cheia ? "Sair da tela cheia (F)" : "Tela cheia (F)"}
        >
          {cheia ? <ArrowsInIcon weight="bold" aria-hidden="true" /> : <ArrowsOutIcon weight="bold" aria-hidden="true" />}
        </Button>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- barra lateral

function BarraLateral({
  d,
  vista,
  irPara,
  gaveta,
  onRecolher,
  fonte,
  cameras,
  cameraAtiva,
  onCadastrada,
  onExemplo,
  onLigarCamera,
  onDesligarCamera,
  link,
  setLink,
  linkRef,
  onConectar,
  onCadastrarLink,
  itens,
  ativoId,
  arquivoAtivo,
  onItem,
  onRemover,
  onEscolherArquivos,
}: {
  d: Detector;
  vista: Vista;
  irPara: (v: Vista) => void;
  gaveta: boolean;
  onRecolher: () => void;
  fonte: Fonte;
  cameras: Camera[];
  cameraAtiva: string | null;
  onCadastrada: (c: Camera) => void;
  onExemplo: (ex: Exemplo) => void;
  onLigarCamera: () => void;
  onDesligarCamera: () => void;
  link: string;
  setLink: (v: string) => void;
  linkRef: RefObject<HTMLInputElement | null>;
  onConectar: () => void;
  onCadastrarLink: () => void;
  itens: Item[];
  ativoId: string | null;
  arquivoAtivo: string | null;
  onItem: (it: Item) => void;
  onRemover: (it: Item) => void;
  onEscolherArquivos: () => void;
}) {
  const noMonitor = vista === "monitor";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-linha px-3 py-2.5">
        <nav aria-label="Telas" className="grid flex-1 gap-1">
          {NAVEGACAO.map((n) => (
            <button
              key={n.vista}
              type="button"
              aria-current={vista === n.vista ? "page" : undefined}
              onClick={() => irPara(n.vista)}
              className={cn(
                "flex h-10 items-center gap-3 rounded-md px-3 text-[0.9375rem] font-bold transition-colors [&_svg]:size-[1.125rem]",
                vista === n.vista ? "bg-amarelo text-sobre-amarelo" : "text-tinta-2 hover:bg-piso-3 hover:text-tinta",
              )}
            >
              {n.icone}
              {n.rotulo}
              {n.vista === "cameras" && (
                <span className={cn("ml-auto text-[0.8125rem] tabular-nums", vista === n.vista ? "text-sobre-amarelo/70" : "text-tinta-3")}>{cameras.length}</span>
              )}
            </button>
          ))}
        </nav>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 self-start"
          onClick={onRecolher}
          aria-label={gaveta ? "Fechar o menu" : "Recolher o menu"}
          title={gaveta ? "Fechar o menu" : "Recolher o menu"}
        >
          {gaveta ? <XIcon weight="bold" aria-hidden="true" /> : <CaretDoubleLeftIcon weight="bold" aria-hidden="true" />}
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-4">
        <Secao titulo="Ao vivo">
          {fonte === "camera" ? (
            <div className="grid gap-2.5 rounded-md border border-ocupada/50 bg-ocupada/10 p-3">
              <span className="inline-flex items-center gap-2 text-[0.9375rem] font-bold">
                <span className="ponto-ao-vivo size-2.5 rounded-full bg-ocupada" aria-hidden="true" />
                Câmera ligada
              </span>
              <Button size="sm" variant="outline" onClick={onDesligarCamera}>
                <StopIcon weight="fill" aria-hidden="true" />
                Desligar a câmera
              </Button>
            </div>
          ) : (
            <Button variant="outline" className="w-full justify-start" onClick={onLigarCamera} disabled={d.abrindo === "camera"}>
              {d.abrindo === "camera" ? (
                <CircleNotchIcon weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <DeviceMobileCameraIcon weight="bold" aria-hidden="true" />
              )}
              Câmera deste aparelho
            </Button>
          )}
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              onConectar();
            }}
          >
            <label htmlFor="link-ao-vivo" className="text-[0.8125rem] font-semibold text-tinta-2">
              Link da câmera ao vivo
            </label>
            <input
              id="link-ao-vivo"
              ref={linkRef}
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="rtsp://192.168.0.10:554/stream1"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              className="h-10 w-full rounded-md border border-input bg-piso px-3 font-mono text-[0.8125rem] text-tinta placeholder:text-tinta-3 focus-visible:border-amarelo focus-visible:outline-none"
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" variant="outline" className="flex-1" disabled={!link.trim() || d.abrindo === "url"}>
                {d.abrindo === "url" ? <CircleNotchIcon weight="bold" className="animate-spin" aria-hidden="true" /> : <LinkSimpleIcon weight="bold" aria-hidden="true" />}
                Conectar
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={onCadastrarLink} disabled={!link.trim()}>
                <PlusIcon weight="bold" aria-hidden="true" />
                Cadastrar
              </Button>
            </div>
          </form>
        </Secao>

        <Secao
          titulo="Câmeras cadastradas"
          acao={
            <button type="button" className="text-[0.8125rem] font-semibold text-tinta-3 hover:text-tinta" onClick={() => irPara("cameras")}>
              Gerenciar
            </button>
          }
        >
          {cameras.length === 0 ? (
            <p className="text-[0.8125rem] text-tinta-3">Nenhuma ainda.</p>
          ) : (
            <ul className="grid gap-1">
              {cameras.map((c) => {
                const ativa = noMonitor && c.id === cameraAtiva;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onCadastrada(c)}
                      aria-current={ativa || undefined}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left ring-1 transition-colors",
                        ativa ? "bg-amarelo/10 ring-amarelo" : "ring-transparent hover:bg-piso-3",
                      )}
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-sm bg-piso-3 text-tinta-2 [&_svg]:size-4">
                        {c.fonte.tipo === "link" ? (
                          <LinkSimpleIcon weight="bold" aria-hidden="true" />
                        ) : c.fonte.tipo === "aparelho" ? (
                          <DeviceMobileCameraIcon weight="bold" aria-hidden="true" />
                        ) : (
                          <VideoCameraIcon weight="bold" aria-hidden="true" />
                        )}
                      </span>
                      <span className="grid min-w-0 gap-0.5">
                        <span className="truncate text-[0.875rem] leading-tight font-semibold">{c.nome}</span>
                        <span className="truncate text-[0.75rem] leading-tight text-tinta-3">{c.local || descreverFonte(c.fonte)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Secao>

        <Secao titulo="Exemplos · câmera UFPR05">
          <div className="grid grid-cols-2 gap-2">
            {EXEMPLOS.map((ex) => (
              <CartaoExemplo key={ex.id} ex={ex} d={d} ativo={noMonitor && !cameraAtiva} onClick={() => onExemplo(ex)} />
            ))}
          </div>
          <p className="text-[0.8125rem] leading-snug text-tinta-3">Fotos reais do PKLot, de uma câmera que a rede não viu no treino.</p>
        </Secao>

        <Secao
          titulo="Meus arquivos"
          acao={
            itens.length > 0 && (
              <Button size="sm" variant="ghost" className="-my-2 -mr-2 h-8 px-2" onClick={onEscolherArquivos}>
                <PlusIcon weight="bold" aria-hidden="true" />
                Adicionar
              </Button>
            )
          }
        >
          {itens.length === 0 ? (
            <button
              type="button"
              onClick={onEscolherArquivos}
              className="grid justify-items-center gap-2 rounded-md border-2 border-dashed border-linha-forte px-3 py-4 text-center transition-colors hover:border-amarelo hover:bg-amarelo/5"
            >
              <UploadSimpleIcon weight="bold" className="size-6 text-amarelo" aria-hidden="true" />
              <span className="text-[0.9375rem] font-bold">Enviar fotos ou vídeos</span>
              <span className="text-[0.8125rem] text-tinta-3">ou arraste para a imagem</span>
            </button>
          ) : (
            <ul className="grid gap-1.5">
              {itens.map((it) => (
                <ItemArquivo
                  key={it.id}
                  it={it}
                  ativo={noMonitor && it.id === ativoId}
                  abrindo={d.abrindo === "arquivo" && it.id === arquivoAtivo}
                  onAbrir={() => onItem(it)}
                  onRemover={() => onRemover(it)}
                />
              ))}
            </ul>
          )}
        </Secao>

        <p className="mt-auto text-[0.75rem] leading-snug text-tinta-3">Tudo é processado neste aparelho: nenhuma foto ou vídeo sai dele.</p>
      </div>
    </div>
  );
}

/** A barra recolhida: só os ícones, com o nome no título. */
function Trilho({
  vista,
  irPara,
  fonte,
  onExpandir,
  onLigarCamera,
  onLink,
  onExemplos,
  onEscolherArquivos,
}: {
  vista: Vista;
  irPara: (v: Vista) => void;
  fonte: Fonte;
  onExpandir: () => void;
  onLigarCamera: () => void;
  onLink: () => void;
  onExemplos: () => void;
  onEscolherArquivos: () => void;
}) {
  const botao = "relative grid size-11 place-items-center rounded-md transition-colors [&_svg]:size-5";
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-1.5 py-2.5">
      <nav aria-label="Telas" className="grid gap-1.5">
        {NAVEGACAO.map((n) => (
          <button
            key={n.vista}
            type="button"
            title={n.rotulo}
            aria-label={n.rotulo}
            aria-current={vista === n.vista ? "page" : undefined}
            onClick={() => irPara(n.vista)}
            className={cn(botao, vista === n.vista ? "bg-amarelo text-sobre-amarelo" : "text-tinta-2 hover:bg-piso-3 hover:text-tinta")}
          >
            {n.icone}
          </button>
        ))}
      </nav>
      <span className="my-1.5 h-px w-8 bg-linha" aria-hidden="true" />
      <button type="button" title="Câmera deste aparelho" aria-label="Câmera deste aparelho" onClick={onLigarCamera} className={cn(botao, "text-tinta-2 hover:bg-piso-3 hover:text-tinta")}>
        <DeviceMobileCameraIcon weight="bold" aria-hidden="true" />
        {fonte === "camera" && <span className="ponto-ao-vivo absolute top-2 right-2 size-2 rounded-full bg-ocupada" aria-hidden="true" />}
      </button>
      <button type="button" title="Link da câmera ao vivo" aria-label="Link da câmera ao vivo" onClick={onLink} className={cn(botao, "text-tinta-2 hover:bg-piso-3 hover:text-tinta")}>
        <LinkSimpleIcon weight="bold" aria-hidden="true" />
      </button>
      <button type="button" title="Exemplos" aria-label="Exemplos" onClick={onExemplos} className={cn(botao, "text-tinta-2 hover:bg-piso-3 hover:text-tinta")}>
        <ImagesIcon weight="bold" aria-hidden="true" />
      </button>
      <button type="button" title="Enviar fotos ou vídeos" aria-label="Enviar fotos ou vídeos" onClick={onEscolherArquivos} className={cn(botao, "text-tinta-2 hover:bg-piso-3 hover:text-tinta")}>
        <UploadSimpleIcon weight="bold" aria-hidden="true" />
      </button>
      <button
        type="button"
        title="Expandir o menu"
        aria-label="Expandir o menu"
        onClick={onExpandir}
        className={cn(botao, "mt-auto text-tinta-3 hover:bg-piso-3 hover:text-tinta")}
      >
        <CaretDoubleRightIcon weight="bold" aria-hidden="true" />
      </button>
    </div>
  );
}

function Secao({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <h2 className="rotulo-secao">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- fontes

function CartaoExemplo({ ex, d, ativo: podeAtivar, onClick }: { ex: Exemplo; d: Detector; ativo: boolean; onClick: () => void }) {
  const ativo = podeAtivar && d.midia?.exemplo?.id === ex.id;
  const abrindo = d.abrindo === ex.id;
  return (
    <button
      type="button"
      aria-pressed={ativo}
      aria-label={`${ex.rotulo}, ${ex.detalhe}`}
      onClick={onClick}
      className={cn(
        "relative block aspect-[4/3] overflow-hidden rounded-md bg-piso-3 ring-2 transition-[box-shadow] duration-150",
        ativo ? "ring-amarelo" : "ring-transparent hover:ring-tinta/40",
      )}
    >
      <img src={ex.capa} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-[linear-gradient(0deg,rgb(0_0_0/0.88),transparent)] px-2 pt-5 pb-1.5 text-left text-white text-[0.8125rem] leading-none font-bold">
        {ex.tipo === "video" && <PlayIcon weight="fill" className="size-3 shrink-0" aria-hidden="true" />}
        {ex.id === "dia" ? "Dia inteiro" : ex.rotulo}
      </span>
      {abrindo && (
        <span className="absolute inset-0 grid place-items-center bg-piso/70">
          <CircleNotchIcon weight="bold" className="size-6 animate-spin text-amarelo" aria-hidden="true" />
        </span>
      )}
    </button>
  );
}

function ItemArquivo({
  it,
  ativo,
  abrindo,
  onAbrir,
  onRemover,
}: {
  it: Item;
  ativo: boolean;
  abrindo: boolean;
  onAbrir: () => void;
  onRemover: () => void;
}) {
  return (
    <li className={cn("group relative flex items-center rounded-md ring-1 transition-colors", ativo ? "bg-amarelo/10 ring-amarelo" : "ring-linha hover:bg-piso-3")}>
      <button
        type="button"
        onClick={onAbrir}
        aria-current={ativo}
        aria-label={`${it.arquivo.name}, ${it.tipo === "video" ? "vídeo" : "foto"}${it.vagas.length ? `, ${plural(it.vagas.length, "vaga marcada", "vagas marcadas")}` : ""}`}
        className="flex min-w-0 flex-1 items-center gap-2.5 p-1.5 pr-9 text-left">
        <span className="relative grid h-10 w-14 shrink-0 place-items-center overflow-hidden rounded-sm bg-piso-3">
          {it.miniatura ? (
            <img src={it.miniatura} alt="" className="size-full object-cover" />
          ) : (
            <FilmStripIcon weight="bold" className="size-5 text-tinta-3" aria-hidden="true" />
          )}
          {it.tipo === "video" && it.miniatura && <PlayIcon weight="fill" className="absolute bottom-0.5 left-0.5 size-3 drop-shadow" aria-hidden="true" />}
          {abrindo && (
            <span className="absolute inset-0 grid place-items-center bg-piso/70">
              <CircleNotchIcon weight="bold" className="size-4 animate-spin text-amarelo" aria-hidden="true" />
            </span>
          )}
        </span>
        <span className="grid min-w-0 gap-1">
          <span className="truncate text-[0.875rem] leading-tight font-semibold">{it.arquivo.name}</span>
          <span className="text-[0.75rem] leading-none text-tinta-3">
            {it.tipo === "video" ? "Vídeo" : "Foto"}
            {it.vagas.length > 0 && ` · ${plural(it.vagas.length, "vaga marcada", "vagas marcadas")}`}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onRemover}
        aria-label={`Remover ${it.arquivo.name}`}
        className="absolute right-1 grid size-7 place-items-center rounded-sm text-tinta-3 opacity-60 transition-opacity group-hover:opacity-100 hover:bg-piso hover:text-tinta focus-visible:opacity-100"
      >
        <XIcon weight="bold" className="size-3.5" aria-hidden="true" />
      </button>
    </li>
  );
}

// ---------------------------------------------------------------- imagem

function BarraFonte({ d, fonte, camera }: { d: Detector; fonte: Fonte; camera: Camera | null }) {
  const m = d.midia;
  const ex = m?.exemplo;
  const q = ex?.quadros && d.resumo?.quadro != null ? ex.quadros[d.resumo.quadro] : null;
  let titulo = "Nenhuma imagem aberta";
  let detalhe = "Escolha uma fonte à esquerda.";
  if (fonte === "camera" && m) {
    titulo = "Câmera do aparelho";
    detalhe = `${m.largura} × ${m.altura}`;
  } else if (ex) {
    titulo = `Câmera UFPR05 · ${ex.id === "dia" ? "um dia inteiro" : ex.rotulo.toLowerCase()}`;
    detalhe = q ? `${ex.detalhe.split(",")[0]}, ${hora(q.hora)}, ${NOME_CLIMA[q.clima].toLowerCase()}` : ex.detalhe;
  } else if (fonte === "link" && m) {
    titulo = "Câmera IP";
    detalhe = `${linkSemSenha(m.remota ?? "")} · ${m.largura} × ${m.altura}`;
  } else if (m) {
    titulo = m.nome;
    detalhe = `${m.tipo === "video" ? "Vídeo" : "Foto"} · ${m.largura} × ${m.altura}`;
  }
  if (camera) titulo = `${camera.nome}${camera.local ? ` · ${camera.local}` : ""}`;

  // no Artifact, salvar depende da capacidade `downloads`; sem ela, o botão some
  const [podeSalvar, setPodeSalvar] = useState(() => !window.claude);
  useEffect(() => {
    let vivo = true;
    void formaDeSalvar().then((f) => vivo && setPodeSalvar(!!f));
    return () => {
      vivo = false;
    };
  }, []);

  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="grid min-w-0 gap-1.5">
        <h2 className="flex min-w-0 items-center gap-2.5 text-xl leading-tight font-bold">
          {fonte === "link" && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-carro px-1.5 py-0.5 text-[0.75rem] font-black tracking-wider text-piso uppercase">
              Câmera IP
            </span>
          )}
          {fonte === "camera" && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-ocupada px-1.5 py-0.5 text-[0.75rem] font-black tracking-wider text-white uppercase">
              <span className="ponto-ao-vivo size-1.5 rounded-full bg-white" aria-hidden="true" />
              Ao vivo
            </span>
          )}
          <span className="truncate">{titulo}</span>
        </h2>
        <p className="truncate text-[0.875rem] leading-none text-tinta-3 tabular-nums">{detalhe}</p>
      </div>
      {d.resumo && podeSalvar && fonte !== "camera" && (
        <Button variant="outline" size="sm" onClick={() => void d.baixarImagem()}>
          <DownloadSimpleIcon weight="bold" aria-hidden="true" />
          Baixar resultado
        </Button>
      )}
    </div>
  );
}

function Visor({ d, onArquivos, escolher }: { d: Detector; onArquivos: (f: FileList) => void; escolher: () => void }) {
  const [arrastando, setArrastando] = useState(false);
  const entradas = useRef(0);
  const m = d.midia;
  const daPessoa = !!m && !m.exemplo;
  const proporcao = m ? Math.min(21 / 9, Math.max(4 / 3, m.largura / m.altura)) : 16 / 9;

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    entradas.current = 0;
    setArrastando(false);
    if (e.dataTransfer.files?.length) onArquivos(e.dataTransfer.files);
  };

  return (
    <div
      ref={d.palcoRef}
      className={cn("relative w-full overflow-hidden rounded-md bg-piso-3 ring-1 ring-linha transition-shadow", arrastando && "ring-4 ring-amarelo")}
      style={{ aspectRatio: proporcao, maxHeight: "calc(100dvh - 16rem)", minHeight: "12rem" }}
      onDragEnter={(e) => {
        e.preventDefault();
        entradas.current += 1;
        setArrastando(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        entradas.current -= 1;
        if (entradas.current <= 0) setArrastando(false);
      }}
      onDrop={soltar}
    >
      {/* o vídeo toca invisível; na tela fica o quadro que a rede analisou, já com o resultado */}
      <video ref={d.videoRef} muted playsInline loop preload="auto" aria-hidden="true" tabIndex={-1} className="pointer-events-none absolute inset-0 size-full opacity-0" />
      <canvas
        ref={d.telaRef}
        role={daPessoa ? "application" : "img"}
        aria-roledescription={daPessoa ? "editor de vagas" : undefined}
        aria-label={descreverPalco(d)}
        aria-describedby={daPessoa ? "teste-dica-vagas teste-teclas-vagas" : undefined}
        tabIndex={daPessoa ? 0 : undefined}
        className={cn("absolute inset-0 size-full", daPessoa && (d.edicao.desenhando || d.edicao.selecao) && "touch-none", d.edicao.desenhando && "cursor-crosshair")}
        {...d.ponteiro}
        {...d.teclado}
      />

      {!m && !d.abrindo && (
        <div className="absolute inset-0 grid place-items-center p-5">
          <div aria-hidden="true" className="absolute inset-5 rounded-md border-2 border-dashed border-amarelo/40" />
          <div className="relative grid max-w-md justify-items-center gap-4 text-center">
            <UploadSimpleIcon weight="bold" className="size-10 text-amarelo" aria-hidden="true" />
            <p className="font-display text-3xl leading-none font-extrabold uppercase">Arraste uma foto ou um vídeo</p>
            <p className="text-base text-tinta-2">De preferência um estacionamento visto do alto. Ou escolha uma fonte à esquerda.</p>
            <Button onClick={escolher}>Escolher arquivos</Button>
          </div>
        </div>
      )}

      {(d.abrindo || d.analisando || d.motor.fase === "carregando") && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-md bg-piso/90 px-4 py-2 text-base font-semibold ring-1 ring-linha">
            <CircleNotchIcon weight="bold" className="size-4 animate-spin text-carro" aria-hidden="true" />
            {d.abrindo === "camera" ? "Ligando a câmera…" : d.abrindo ? "Abrindo…" : d.motor.fase === "carregando" ? "Carregando a rede…" : "Procurando carros…"}
          </span>
        </div>
      )}

      {arrastando && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-amarelo/15">
          <p className="rounded-md bg-amarelo px-6 py-3 font-display text-3xl font-extrabold text-sobre-amarelo uppercase">Solte para analisar</p>
        </div>
      )}

      {d.foco && !d.arrastando && <DicaFoco d={d} />}
      {daPessoa && d.edicao.selecao && !d.arrastando && !d.edicao.desenhando && <MenuSelecao d={d} />}
    </div>
  );
}

function ControlesCamera({ d }: { d: Detector }) {
  const r = d.resumo;
  return (
    <div className="flex flex-wrap items-center gap-4 border-t border-linha pt-3">
      <Button variant="outline" size="icon" onClick={d.alternarVideo} aria-label={d.tocando ? "Congelar a imagem" : "Voltar ao vivo"}>
        {d.tocando ? <PauseIcon weight="fill" aria-hidden="true" /> : <PlayIcon weight="fill" aria-hidden="true" />}
      </Button>
      <p className="text-[0.9375rem] text-tinta-2">
        {d.tocando ? "Analisando cada quadro que chega da câmera." : "Imagem congelada: o resultado é o do último quadro."}
        {r && d.tocando && (
          <>
            {" "}
            A rede leva <strong className="font-bold text-tinta tabular-nums">{duracao(r.ms)}</strong> por quadro (até ≈ {inteiro(1000 / Math.max(r.ms, 1))} quadros/s).
          </>
        )}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- resultado

function Painel({ d }: { d: Detector }) {
  const r = d.resumo;
  const m = d.midia;
  const temVagas = !!m && ((m.exemplo?.vagas.length ?? 0) > 0 || d.edicao.vagas > 0);

  return (
    <aside aria-label="Resultado" className="grid content-start gap-6 bg-piso px-4 py-5 lg:px-5">
      {d.erro && (
        <p role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-ocupada bg-ocupada/10 p-3 text-[0.9375rem] leading-snug">
          <WarningIcon weight="fill" className="mt-0.5 size-4 shrink-0 text-ocupada" aria-hidden="true" />
          <span className="flex-1">{d.erro}</span>
          <button type="button" onClick={d.limparErro} aria-label="Fechar aviso" className="-m-1 grid size-6 place-items-center">
            <XIcon weight="bold" className="size-3.5" aria-hidden="true" />
          </button>
        </p>
      )}

      <Ocupacao d={d} />
      {r && r.vagas > 0 && <MapaVagas d={d} />}
      {r && r.certas !== null && <Conferencia d={d} />}

      <Secao titulo="Exibir">
        <ToggleGroup
          type="multiple"
          variant="outline"
          aria-label="Camadas sobre a imagem"
          value={temVagas ? d.camadas : d.camadas.filter((c) => c !== "vagas")}
          onValueChange={(v) => {
            const lista = v as Camada[];
            d.setCamadas(!temVagas && d.camadas.includes("vagas") ? [...lista, "vagas"] : lista);
          }}
        >
          <ToggleGroupItem value="caixas">Carros</ToggleGroupItem>
          <ToggleGroupItem value="vagas" disabled={!temVagas}>
            Vagas
          </ToggleGroupItem>
          <ToggleGroupItem value="grade">Grade</ToggleGroupItem>
        </ToggleGroup>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[0.875rem] text-tinta-2" aria-label="Legenda">
          <li className="inline-flex items-center gap-2">
            <Amostra tipo="carro" />
            Carro
          </li>
          <li className="inline-flex items-center gap-2">
            <Amostra tipo="livre" />
            Livre
          </li>
          <li className="inline-flex items-center gap-2">
            <Amostra tipo="ocupada" />
            Ocupada
          </li>
          {d.edicao.sugestoes > 0 && (
            <li className="inline-flex items-center gap-2">
              <Amostra tipo="sugestao" />
              Sugestão
            </li>
          )}
        </ul>
      </Secao>

      <Secao titulo="Sensibilidade">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[0.9375rem] text-tinta-2">Confiança mínima para contar um carro</span>
          <span className="numero text-3xl">{decimal(d.limiar)}</span>
        </div>
        <Slider
          rotulo="Confiança mínima para aceitar um carro"
          min={0.05}
          max={0.95}
          step={0.05}
          value={[d.limiar]}
          valorTexto={decimal(d.limiar)}
          onValueChange={([v]) => d.setLimiar(Math.round(v * 100) / 100)}
        />
        <p className="text-[0.8125rem] leading-snug text-tinta-3">
          Padrão: 0,30.{" "}
          {Math.abs(d.limiar - 0.3) > 1e-6 && (
            <button type="button" className="font-semibold text-tinta underline underline-offset-2" onClick={() => d.setLimiar(0.3)}>
              Restaurar
            </button>
          )}
        </p>
      </Secao>

      <Processamento d={d} />
    </aside>
  );
}

function Ocupacao({ d }: { d: Detector }) {
  const r = d.resumo;
  if (!r) {
    return (
      <Secao titulo="Situação">
        <p className="text-[0.9375rem] leading-snug text-tinta-2">{d.midia ? "Analisando a imagem…" : "Escolha uma fonte para ver as vagas livres."}</p>
      </Secao>
    );
  }
  const livres = r.vagas - r.ocupadas;
  const taxa = r.vagas ? r.ocupadas / r.vagas : 0;

  return (
    <Secao titulo="Situação agora">
      {r.vagas > 0 ? (
        <div aria-live={d.tocando ? "off" : "polite"} className="grid gap-4">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-linha ring-1 ring-linha">
            <div className="grid gap-2 bg-piso-2 px-4 py-3.5">
              <span className="text-[0.875rem] font-semibold text-tinta-2">Vagas livres</span>
              <span className="numero text-[4.25rem] text-livre">{livres}</span>
            </div>
            <div className="grid gap-2 bg-piso-2 px-4 py-3.5">
              <span className="text-[0.875rem] font-semibold text-tinta-2">Ocupadas</span>
              <span className="numero text-[4.25rem] text-ocupada">{r.ocupadas}</span>
            </div>
          </div>
          <div className="grid gap-1.5">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-livre/80" aria-hidden="true">
              <div className="bg-ocupada transition-[width] duration-300" style={{ width: `${taxa * 100}%` }} />
            </div>
            <p className="flex justify-between text-[0.875rem] text-tinta-2 tabular-nums">
              <span>
                <strong className="font-bold text-tinta">{porcento(taxa)}</strong> de ocupação
              </span>
              <span>{plural(r.vagas, "vaga", "vagas")}</span>
            </p>
          </div>
        </div>
      ) : (
        <p className="rounded-md border-l-4 border-amarelo bg-amarelo/10 p-3 text-[0.9375rem] leading-snug">
          Nenhuma vaga demarcada nesta imagem ainda. Desenhe as vagas ou use <strong className="font-bold">Sugerir vagas</strong>, abaixo da imagem.
        </p>
      )}
      <p className="flex items-center gap-2 text-[0.9375rem] text-tinta-2">
        <span className="numero text-2xl text-carro">{r.carros}</span>
        {r.carros === 1 ? "carro encontrado" : "carros encontrados"}
      </p>
    </Secao>
  );
}

function MapaVagas({ d }: { d: Detector }) {
  const n = d.resumo?.vagas ?? 0;
  const estados = Array.from({ length: n }, (_, i) => d.detalhes.vaga(i));
  const exemplo = !!d.midia?.exemplo;
  return (
    <Secao titulo="Mapa das vagas">
      <ol
        className={cn(
          "grid gap-1",
          n > 60 ? "max-h-56 grid-cols-[repeat(auto-fill,minmax(1.875rem,1fr))] overflow-y-auto pr-1" : "grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))]",
        )}
        aria-label="Situação de cada vaga"
      >
        {estados.map((e, i) => {
          const texto = e ? `Vaga ${i + 1}: ${e.ocupada ? "ocupada" : "livre"}` : `Vaga ${i + 1}`;
          return (
            <li
              key={i}
              title={texto}
              aria-label={texto}
              className={cn(
                "relative grid place-items-center rounded-sm font-bold tabular-nums transition-colors",
                n > 60 ? "h-7 text-[0.75rem]" : "h-8 text-[0.8125rem]",
                !e && "bg-piso-3 text-tinta-3",
                e?.ocupada && "bg-ocupada/85 text-white",
                e && !e.ocupada && "border border-dashed border-livre bg-livre/10 text-livre",
              )}
            >
              {i + 1}
              {exemplo && e?.certa === false && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-tinta ring-2 ring-piso" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
      {exemplo && (
        <p className="inline-flex items-center gap-2 text-[0.8125rem] text-tinta-3">
          <span className="size-2.5 shrink-0 rounded-full bg-tinta" aria-hidden="true" />
          diferente da anotação manual do PKLot
        </p>
      )}
    </Secao>
  );
}

function Conferencia({ d }: { d: Detector }) {
  const r = d.resumo!;
  return (
    <Secao titulo="Conferência">
      <p className="text-[0.9375rem] leading-snug">
        <strong className="font-bold text-amarelo tabular-nums">
          {inteiro(r.certas!)} de {inteiro(r.vagas)}
        </strong>{" "}
        vagas iguais à anotação manual do PKLot{r.quadro !== null ? " nesta foto" : ""}.
      </p>
      {r.acumulado && r.acumulado.quadros > 1 && (
        <p className="text-[0.9375rem] leading-snug text-tinta-2">
          No dia até agora: <strong className="font-bold text-tinta tabular-nums">{porcento(r.acumulado.certas / r.acumulado.total)}</strong> de acerto em{" "}
          {plural(r.acumulado.quadros, "foto", "fotos")}.
        </p>
      )}
    </Secao>
  );
}

function Processamento({ d }: { d: Detector }) {
  const mo = d.motor;
  const gpu = temWebGPU();
  const valor = mo.fase === "pronto" || mo.fase === "carregando" ? mo.tipo : "";
  let status: string;
  if (mo.fase === "ocioso" || mo.fase === "carregando") status = "Carregando a rede (3,7 MB)…";
  else if (mo.fase === "erro") status = `Não foi possível carregar a rede: ${mo.mensagem}`;
  else if (mo.tipo === "cpu" && mo.pediuGpu) status = "Este navegador não tem WebGPU: a rede roda no processador.";
  else if (mo.tipo === "cpu") status = "No processador, em JavaScript.";
  else status = "Na placa de vídeo, com WebGPU.";
  return (
    <Secao titulo="Processamento">
      <ToggleGroup
        type="single"
        variant="outline"
        aria-label="Onde a rede roda"
        value={valor}
        onValueChange={(v) => v && void d.iniciarMotor(v as "gpu" | "cpu")}
        disabled={mo.fase === "carregando"}
      >
        <ToggleGroupItem value="gpu" disabled={!gpu}>
          <GraphicsCardIcon weight="bold" aria-hidden="true" />
          Placa de vídeo
        </ToggleGroupItem>
        <ToggleGroupItem value="cpu">
          <CpuIcon weight="bold" aria-hidden="true" />
          Processador
        </ToggleGroupItem>
      </ToggleGroup>
      <p className="text-[0.8125rem] leading-snug text-tinta-3">
        {status}
        {d.resumo && mo.fase === "pronto" && (
          <>
            {" "}
            Último quadro em <strong className="font-bold text-tinta-2 tabular-nums">{duracao(d.resumo.ms)}</strong>.
          </>
        )}
      </p>
      {mo.fase === "erro" && (
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => void d.iniciarMotor(gpu ? "gpu" : "cpu")}>
          Tentar de novo
        </Button>
      )}
      <p className="text-[0.8125rem] leading-snug text-tinta-3">
        Rede no estilo YOLO treinada do zero pelo grupo: a imagem é reduzida para 416 × 416 e dividida numa grade de 26 × 26.
      </p>
    </Secao>
  );
}

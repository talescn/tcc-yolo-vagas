import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CheckIcon,
  CircleNotchIcon,
  CpuIcon,
  DownloadSimpleIcon,
  FolderOpenIcon,
  GraphicsCardIcon,
  MagicWandIcon,
  PauseIcon,
  PencilSimpleIcon,
  PlayIcon,
  TrashIcon,
  UploadSimpleIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";

import { useDeck, useTela } from "@/apresentacao/deck";
import { Legenda, Tela, Titulo } from "@/apresentacao/Tela";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Amostra } from "@/componentes/Amostra";
import { Placar } from "@/componentes/Placar";
import { Termo } from "@/componentes/Termo";
import { EXEMPLOS, NOME_CLIMA, type Exemplo, type QuadroDia } from "@/componentes/teste/exemplos";
import { useDetector, type Camada, type Detector } from "@/componentes/teste/useDetector";
import { formaDeSalvar } from "@/lib/baixar";
import { decimal, inteiro, porcento } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { temWebGPU } from "@/rede";

// A rede do trabalho rodando no navegador. A lógica (rede, editor de vagas,
// vídeo) está em componentes/teste e em rede/; aqui fica só a tela.

const plural = (n: number, um: string, varios: string) => `${inteiro(n)} ${n === 1 ? um : varios}`;
/** 35 -> "35 ms"; 2837 -> "2,8 s" */
const duracao = (ms: number) => (ms < 1000 ? `${inteiro(ms)} ms` : `${decimal(ms / 1000, 1)} s`);
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const horario = (q: QuadroDia) => q.hora.replace(":", "h");

const ROTULO = "text-base leading-none font-bold text-tinta-2";

export function descreverPalco(d: Detector) {
  const m = d.midia;
  if (!m) return "Área para soltar uma foto ou um vídeo. Nenhum arquivo aberto.";
  const r = d.resumo;
  if (!r) return `${m.nome}: a rede ainda está analisando.`;
  let t = `${m.nome}: ${plural(r.carros, "carro encontrado", "carros encontrados")}`;
  if (r.vagas) t += `, ${plural(r.vagas - r.ocupadas, "vaga livre", "vagas livres")} e ${plural(r.ocupadas, "ocupada", "ocupadas")}`;
  return `${t}.`;
}

export function AoVivo() {
  const d = useDetector();
  const { atual, palco } = useDeck();
  const { ativa, indice } = useTela("ao-vivo");
  const arquivoRef = useRef<HTMLInputElement>(null);
  const escolher = () => arquivoRef.current?.click();

  // Esc (com o foco em qualquer lugar): cancela a vaga em andamento, sai do desenho ou tira a seleção
  const editando = d.edicao.desenhando || !!d.edicao.selecao;
  const { acoes } = d;
  useEffect(() => {
    if (!editando) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") acoes.escape();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [editando, acoes]);

  // A rede (3,7 MB) começa a carregar duas telas antes, para chegar pronta.
  const perto = atual >= indice - 2;
  const { iniciarMotor } = d;
  const ocioso = d.motor.fase === "ocioso";
  useEffect(() => {
    if (perto && ocioso) void iniciarMotor(temWebGPU() ? "gpu" : "cpu");
  }, [perto, ocioso, iniciarMotor]);

  // Na apresentação, a tela nunca chega vazia: abre a foto de exemplo na primeira vez.
  const abriu = useRef(false);
  const { abrirExemplo } = d;
  const vazio = !d.midia && !d.abrindo;
  useEffect(() => {
    if (!ativa || !palco || abriu.current || !vazio) return;
    abriu.current = true;
    void abrirExemplo(EXEMPLOS.find((e) => e.id === "nublado") ?? EXEMPLOS[0]);
  }, [ativa, palco, vazio, abrirExemplo]);

  return (
    <Tela id="ao-vivo">
      <div className="grid gap-5 palco:h-[44.5rem] palco:grid-rows-[auto_minmax(0,1fr)] palco:gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <Titulo de="ao-vivo">Ao vivo</Titulo>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <div role="group" aria-label="Exemplos" className="flex gap-2">
              {EXEMPLOS.map((ex) => (
                <BotaoExemplo key={ex.id} ex={ex} d={d} />
              ))}
            </div>
            <div className="grid gap-1.5">
              <Button variant="outline" onClick={escolher} disabled={d.abrindo === "arquivo"}>
                <FolderOpenIcon weight="bold" aria-hidden="true" />
                Escolher arquivo
              </Button>
              <span className="text-center text-[0.8125rem] leading-none text-tinta-3 pointer-coarse:hidden">ou arraste para o quadro</span>
            </div>
          </div>
        </div>

        <div className="grid gap-6 palco:min-h-0 palco:grid-cols-[minmax(0,1fr)_21.5rem] palco:gap-8">
          <div className="grid min-w-0 gap-3 palco:flex palco:min-h-0 palco:flex-col">
            <PalcoTeste d={d} escolher={escolher} />
            {d.midia?.tipo === "video" && <ControlesVideo d={d} />}
            {d.midia && !d.midia.exemplo && <FerramentasVagas d={d} />}
            <Legenda className="shrink-0">
              A rede roda neste navegador, e a foto ou o vídeo não sai do computador. Os exemplos são da câmera <Termo>UFPR05</Termo>, que
              esta rede não viu no treino: a página usa os pesos do cenário de câmera nova, treinados só com o <Termo>PKLot</Termo>.
            </Legenda>
          </div>
          <Painel d={d} />
        </div>
      </div>
      <input
        ref={arquivoRef}
        type="file"
        accept="image/*,video/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void d.abrirArquivo(f);
          e.target.value = "";
        }}
      />
    </Tela>
  );
}

// ---------------------------------------------------------------- palco

function PalcoTeste({ d, escolher }: { d: Detector; escolher: () => void }) {
  const [arrastando, setArrastando] = useState(false);
  const entradas = useRef(0);
  const m = d.midia;
  const daPessoa = !!m && !m.exemplo;
  const proporcao = m ? Math.min(21 / 9, Math.max(4 / 3, m.largura / m.altura)) : undefined;

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    entradas.current = 0;
    setArrastando(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void d.abrirArquivo(f);
  };

  return (
    <div
      ref={d.palcoRef}
      className={cn(
        "relative aspect-[4/3] overflow-hidden bg-black ring-1 ring-white/15 transition-shadow duration-200 sm:aspect-video palco:min-h-56 palco:flex-[0_1_auto]",
        arrastando && "ring-4 ring-amarelo",
      )}
      style={proporcao ? { aspectRatio: proporcao } : undefined}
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
      <video
        ref={d.videoRef}
        muted
        playsInline
        loop
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none absolute inset-0 size-full opacity-0"
      />
      {/* nas fotos e vídeos da pessoa, o palco é também o editor de vagas (ponteiro e teclado) */}
      <canvas
        ref={d.telaRef}
        role={daPessoa ? "application" : "img"}
        aria-roledescription={daPessoa ? "editor de vagas" : undefined}
        aria-label={descreverPalco(d)}
        aria-describedby={daPessoa ? "teste-dica-vagas teste-teclas-vagas" : undefined}
        tabIndex={daPessoa ? 0 : undefined}
        className={cn(
          "absolute inset-0 size-full",
          daPessoa && (d.edicao.desenhando || d.edicao.selecao) && "touch-none",
          d.edicao.desenhando && "cursor-crosshair",
        )}
        {...d.ponteiro}
        {...d.teclado}
      />

      {!m && (
        <div className="absolute inset-0 grid place-items-center p-5">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.05)_1px,transparent_1px)] bg-[size:calc(100%/26)_calc(100%/26)]"
          />
          <div aria-hidden="true" className="absolute inset-4 border-2 border-dashed border-amarelo/40 sm:inset-6" />
          <div className="relative grid max-w-[30rem] justify-items-center gap-4 text-center">
            <UploadSimpleIcon weight="bold" className="size-10 text-amarelo" aria-hidden="true" />
            <p className="font-display text-3xl leading-none font-extrabold uppercase sm:text-[2.75rem]">
              <span className="pointer-coarse:hidden">Arraste uma foto ou um vídeo para cá</span>
              <span className="hidden pointer-coarse:inline">Escolha uma foto ou um vídeo</span>
            </p>
            <p className="hidden text-lg text-tinta-2 sm:block">De preferência um estacionamento visto do alto, como nos exemplos.</p>
            <Button onClick={escolher}>
              <FolderOpenIcon weight="bold" aria-hidden="true" />
              Escolher arquivo
            </Button>
          </div>
        </div>
      )}

      {m && <ChipsPalco d={d} />}

      {(d.abrindo || d.analisando || d.motor.fase === "carregando") && (
        <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center">
          <span className="inline-flex items-center gap-2 bg-piso/90 px-4 py-2 text-base font-semibold ring-1 ring-white/15">
            <CircleNotchIcon weight="bold" className="size-4 animate-spin text-carro" aria-hidden="true" />
            {d.abrindo ? "Abrindo…" : d.motor.fase === "carregando" ? "Carregando a rede…" : "Procurando carros…"}
          </span>
        </div>
      )}

      {arrastando && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-amarelo/15">
          <p className="bg-amarelo px-6 py-3 font-display text-3xl font-extrabold text-sobre-amarelo uppercase">Solte para analisar</p>
        </div>
      )}

      {d.foco && !d.arrastando && <DicaFoco d={d} />}
      {daPessoa && d.edicao.selecao && !d.arrastando && !d.edicao.desenhando && <MenuSelecao d={d} />}
    </div>
  );
}

/** Ações da sugestão ou vaga selecionada, logo acima dela. */
export function MenuSelecao({ d }: { d: Detector }) {
  const sel = d.edicao.selecao!;
  const pos = d.posicaoDoMenu();
  if (!pos) return null;
  const grau = Math.PI / 180;
  return (
    <div
      role="toolbar"
      aria-label={sel.tipo === "sugestao" ? `Sugestão ${sel.i + 1}` : `Vaga ${sel.i + 1}`}
      className="absolute z-20 flex items-center gap-1 bg-piso/95 p-1 whitespace-nowrap shadow-[0_12px_32px_rgb(0_0_0/0.5)] ring-1 ring-tinta/20"
      style={{ left: pos.x, top: pos.y, transform: `translate(max(-100%, calc(-1 * ${pos.x}px + 8px)), ${pos.embaixo ? "0" : "-100%"})` }}
    >
      {sel.tipo === "sugestao" ? (
        <>
          <span className="px-2 text-sm font-semibold text-tinta-2 tabular-nums">
            Sugestão {sel.i + 1} de {d.edicao.sugestoes}
          </span>
          <Button size="sm" onClick={() => d.acoes.aceitar(sel.i)}>
            <CheckIcon weight="bold" aria-hidden="true" />
            Aceitar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => d.acoes.recusar(sel.i)}>
            <XIcon weight="bold" aria-hidden="true" />
            Recusar
          </Button>
        </>
      ) : (
        <>
          <span className="px-2 text-sm font-semibold text-tinta-2 tabular-nums">Vaga {sel.i + 1}</span>
          <Button size="sm" variant="ghost" className="w-9 px-0" aria-label="Girar 5 graus para a esquerda" onClick={() => d.acoes.girar(-5 * grau)}>
            <ArrowCounterClockwiseIcon weight="bold" aria-hidden="true" />
          </Button>
          <Button size="sm" variant="ghost" className="w-9 px-0" aria-label="Girar 5 graus para a direita" onClick={() => d.acoes.girar(5 * grau)}>
            <ArrowClockwiseIcon weight="bold" aria-hidden="true" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => d.acoes.excluir(sel.i)}>
            <TrashIcon weight="bold" aria-hidden="true" />
            Excluir
          </Button>
        </>
      )}
    </div>
  );
}

function ChipsPalco({ d }: { d: Detector }) {
  const m = d.midia!;
  const ex = m.exemplo;
  const q = ex?.quadros && d.resumo?.quadro != null ? ex.quadros[d.resumo.quadro] : null;
  const texto = q
    ? `UFPR05, ${ex!.detalhe.split(",")[0]}, ${horario(q)}, ${NOME_CLIMA[q.clima].toLowerCase()}`
    : ex
      ? `UFPR05, ${ex.rotulo.toLowerCase()}, ${ex.detalhe}`
      : m.nome;
  const r = d.resumo;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
      <span className="hidden max-w-[70%] truncate bg-piso/85 px-2.5 py-1 text-[0.9375rem] font-semibold sm:block">{texto}</span>
      {r && (
        <span className="ml-auto inline-flex shrink-0 items-center gap-2 bg-piso/85 px-2.5 py-1 text-[0.9375rem] font-semibold tabular-nums">
          <span className={cn("size-2 rounded-full bg-carro", d.tocando && "animate-pulse")} />
          {r.tipo === "gpu" ? "WebGPU" : "CPU"}, {duracao(r.ms)}
        </span>
      )}
    </div>
  );
}

export function DicaFoco({ d }: { d: Detector }) {
  const f = d.foco!;
  const largura = d.palcoRef.current?.clientWidth ?? 0;
  let texto: string;
  if (f.tipo === "carro") {
    const det = d.detalhes.deteccao(f.i);
    if (!det) return null;
    texto = `Carro, confiança ${decimal(det.score)}`;
  } else if (f.tipo === "sugestao") {
    texto = `Sugestão ${f.i + 1}: clique para aceitar ou recusar`;
  } else {
    const estado = d.detalhes.vaga(f.i);
    texto = `Vaga ${f.i + 1}`;
    if (estado) {
      texto += `: ${estado.ocupada ? "ocupada" : "livre"}, IoU ${decimal(estado.iou)}`;
      if (estado.certa === false) texto += `; o PKLot diz ${estado.ocupada ? "livre" : "ocupada"}`;
    }
  }
  const aDireita = f.x > largura - 260;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute z-10 bg-piso/95 px-2.5 py-1.5 text-[0.9375rem] font-semibold whitespace-nowrap tabular-nums shadow-lg ring-1 ring-tinta/20"
      style={{ left: f.x, top: f.y, transform: `translate(${aDireita ? "calc(-100% - 14px)" : "14px"}, 14px)` }}
    >
      {texto}
    </span>
  );
}

// ---------------------------------------------------------------- vagas da pessoa

export function FerramentasVagas({ d }: { d: Detector }) {
  const e = d.edicao;
  const video = d.midia?.tipo === "video";
  let dica: string;
  if (e.desenhando)
    dica = e.pontos
      ? `Faltam ${4 - e.pontos} ${4 - e.pontos === 1 ? "canto" : "cantos"}. Com 3 cantos, clique no primeiro para fechar. Backspace desfaz o último; Esc cancela esta vaga.`
      : "Clique nos 4 cantos da vaga, um de cada vez, ou arraste para fazer um retângulo. Esc sai do desenho.";
  else if (e.sugestoes)
    dica = video
      ? "Clique numa sugestão para aceitar ou recusar só ela. As sugestões juntam os lugares onde a rede viu carro parado nos quadros já analisados."
      : "Clique numa sugestão para aceitar ou recusar só ela. Numa foto, a rede só consegue sugerir vagas onde há carro; as vazias você desenha.";
  else if (e.selecao?.tipo === "vaga") dica = "Arraste a vaga para mover, os quadradinhos para ajustar cada canto e o círculo amarelo para girar.";
  else if (e.vagas) dica = "Clique numa vaga para mover, girar ou ajustar os cantos.";
  else dica = "Desenhe as vagas ou peça sugestões: a rede propõe uma vaga em cada carro que encontrou, e você aceita ou recusa.";

  return (
    <div className="grid shrink-0 gap-2.5 border-t-2 border-tinta/25 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn(ROTULO, "mr-1")}>Vagas</span>
        <Toggle variant="outline" pressed={e.desenhando} onPressedChange={d.acoes.desenhar}>
          <PencilSimpleIcon weight="bold" aria-hidden="true" />
          Desenhar vaga
        </Toggle>
        <Button variant="outline" onClick={d.acoes.sugerir} disabled={!d.resumo}>
          <MagicWandIcon weight="bold" aria-hidden="true" />
          Sugerir vagas
        </Button>
        <Button variant="ghost" onClick={d.acoes.desfazer} disabled={!e.podeDesfazer}>
          <ArrowCounterClockwiseIcon weight="bold" aria-hidden="true" />
          Desfazer
        </Button>
        <Button variant="ghost" onClick={d.acoes.apagarTudo} disabled={!e.vagas && !e.sugestoes}>
          <TrashIcon weight="bold" aria-hidden="true" />
          Apagar todas
        </Button>
        <span className="ml-auto text-base text-tinta-2 tabular-nums">{plural(e.vagas, "vaga", "vagas")}</span>
      </div>

      {e.sugestoes > 0 && !e.desenhando && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-l-4 border-amarelo bg-amarelo/10 px-3 py-2">
          <p className="text-base leading-snug">
            <strong className="font-bold text-amarelo">{plural(e.sugestoes, "vaga sugerida", "vagas sugeridas")}</strong> a partir dos
            carros encontrados.
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={d.acoes.aceitarTodas}>
              <CheckIcon weight="bold" aria-hidden="true" />
              Aceitar todas
            </Button>
            <Button size="sm" variant="outline" onClick={d.acoes.recusarTodas}>
              <XIcon weight="bold" aria-hidden="true" />
              Recusar todas
            </Button>
          </div>
        </div>
      )}

      <p id="teste-dica-vagas" className="text-[0.9375rem] leading-snug text-tinta-3">
        {dica}
      </p>
      <p id="teste-teclas-vagas" className="sr-only">
        Pelo teclado, com o foco na foto: D começa a desenhar, as setas movem a mira e Enter marca cada canto. Fora do desenho, N passa
        de vaga em vaga, Enter aceita a sugestão, Delete exclui ou recusa, as setas movem a vaga, V escolhe um canto, R gira e Ctrl Z
        desfaz.
      </p>
      <p className="sr-only" aria-live="polite">
        {d.status}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- vídeo

export function ControlesVideo({ d }: { d: Detector }) {
  const ex = d.midia?.exemplo;
  const quadros = ex?.quadros;
  const fps = ex?.fps;
  const i = d.resumo?.quadro ?? null;
  const q = quadros && i !== null ? quadros[i] : null;
  return (
    <div className="grid shrink-0 gap-2.5 border-t-2 border-tinta/25 pt-3">
      {quadros && <GraficoDia quadros={quadros} serie={d.resumo?.serie ?? null} atual={i} />}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={d.alternarVideo} aria-label={d.tocando ? "Pausar o vídeo" : "Tocar o vídeo"}>
          {d.tocando ? <PauseIcon weight="fill" aria-hidden="true" /> : <PlayIcon weight="fill" aria-hidden="true" />}
        </Button>
        <Slider
          className="min-w-0 flex-1"
          rotulo="Posição no vídeo"
          min={0}
          max={d.tempo.total || 1}
          step={fps ? 1 / fps : 0.01}
          value={[Math.min(d.tempo.atual, d.tempo.total || 1)]}
          valorTexto={q ? `${horario(q)}, ${NOME_CLIMA[q.clima].toLowerCase()}` : `${mmss(d.tempo.atual)} de ${mmss(d.tempo.total)}`}
          onValueChange={([v]) => d.buscar(v)}
        />
        <span className="shrink-0 text-right text-base font-semibold tabular-nums">
          {q ? (
            <>
              {horario(q)} <span className="font-normal text-tinta-2">{NOME_CLIMA[q.clima].toLowerCase()}</span>
            </>
          ) : (
            `${mmss(d.tempo.atual)} / ${mmss(d.tempo.total)}`
          )}
        </span>
      </div>
    </div>
  );
}

const FAIXA_CLIMA: Record<QuadroDia["clima"], string> = {
  sol: "rgb(255 198 26 / 0.14)",
  nublado: "rgb(194 191 180 / 0.12)",
  chuva: "rgb(96 165 250 / 0.2)",
};
/** as mesmas cores, cheias, para a legenda */
const COR_CLIMA: Record<QuadroDia["clima"], string> = {
  sol: "rgb(255 198 26 / 0.75)",
  nublado: "rgb(194 191 180 / 0.7)",
  chuva: "rgb(96 165 250 / 0.85)",
};

/** O dia inteiro: vagas ocupadas segundo o PKLot (área) e segundo a rede (linha), com o clima ao fundo. */
export function GraficoDia({ quadros, serie, atual }: { quadros: QuadroDia[]; serie: (number | null)[] | null; atual: number | null }) {
  const n = quadros.length;
  const vagas = quadros[0].rotulos.length;
  const L = 600;
  const A = 56;
  const x = (i: number) => ((i + 0.5) / n) * L;
  const y = (v: number) => A - 2 - (v / vagas) * (A - 6);
  const rotulo = quadros.map((q) => [...q.rotulos].filter((c) => c === "1").length);
  const area = `M${x(0)},${A} ` + rotulo.map((v, i) => `L${x(i)},${y(v)}`).join(" ") + ` L${x(n - 1)},${A} Z`;

  // faixas de clima contínuas
  const faixas: { de: number; ate: number; clima: QuadroDia["clima"] }[] = [];
  quadros.forEach((q, i) => {
    const ultima = faixas.at(-1);
    if (ultima && ultima.clima === q.clima) ultima.ate = i;
    else faixas.push({ de: i, ate: i, clima: q.clima });
  });

  // linha da rede: trechos entre quadros analisados vizinhos
  const trechos: string[] = [];
  let atualTrecho = "";
  serie?.forEach((v, i) => {
    if (v === null) {
      if (atualTrecho) trechos.push(atualTrecho);
      atualTrecho = "";
      return;
    }
    atualTrecho += `${atualTrecho ? "L" : "M"}${x(i)},${y(v)} `;
  });
  if (atualTrecho) trechos.push(atualTrecho);
  const horas = [7, 9, 11, 13, 15, 17].map((h) => ({ h, i: quadros.findIndex((q) => Number(q.hora.slice(0, 2)) >= h) })).filter((p) => p.i >= 0);

  return (
    <figure className="grid gap-1.5">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[0.875rem] text-tinta-2">
        <span className="font-bold text-tinta">Vagas ocupadas ao longo do dia</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 bg-tinta/25" aria-hidden="true" />
            <span>
              Rótulo do <Termo>PKLot</Termo>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-4 bg-carro" aria-hidden="true" />
            Rede, nos quadros já analisados
          </span>
          {(["sol", "nublado", "chuva"] as const).map((c) => (
            <span key={c} className="inline-flex items-center gap-1.5">
              <span className="size-2.5" style={{ background: COR_CLIMA[c] }} aria-hidden="true" />
              {NOME_CLIMA[c]}
            </span>
          ))}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="none" className="h-14 w-full" aria-hidden="true">
        {faixas.map((f) => (
          <rect key={f.de} x={(f.de / n) * L} width={((f.ate - f.de + 1) / n) * L} y={0} height={A} style={{ fill: FAIXA_CLIMA[f.clima] }} />
        ))}
        <path d={area} style={{ fill: "color-mix(in srgb, var(--tinta) 20%, transparent)" }} />
        {trechos.map((t, k) => (
          <path key={k} d={t} vectorEffect="non-scaling-stroke" style={{ fill: "none", stroke: "var(--carro)", strokeWidth: 2, strokeLinejoin: "round" }} />
        ))}
        {atual !== null && (
          <line x1={x(atual)} x2={x(atual)} y1={0} y2={A} vectorEffect="non-scaling-stroke" style={{ stroke: "var(--amarelo)", strokeWidth: 2 }} />
        )}
      </svg>
      <div className="relative h-4 text-[0.75rem] text-tinta-3 tabular-nums" aria-hidden="true">
        {horas.map((p) => (
          <span key={p.h} className="absolute -translate-x-1/2" style={{ left: `${((p.i + 0.5) / n) * 100}%` }}>
            {p.h}h
          </span>
        ))}
      </div>
    </figure>
  );
}

// ---------------------------------------------------------------- exemplos e painel

function BotaoExemplo({ ex, d }: { ex: Exemplo; d: Detector }) {
  const ativo = d.midia?.exemplo?.id === ex.id;
  const abrindo = d.abrindo === ex.id;
  return (
    <button
      type="button"
      aria-pressed={ativo}
      aria-label={`Exemplo: ${ex.rotulo}, ${ex.detalhe}`}
      onClick={() => void d.abrirExemplo(ex)}
      className={cn(
        "group relative block aspect-video w-[5.25rem] overflow-hidden bg-piso-3 ring-2 transition-[box-shadow] duration-150 sm:w-28",
        ativo ? "ring-amarelo" : "ring-white/15 hover:ring-white/60",
      )}
    >
      <img src={ex.capa} alt="" width={640} height={360} loading="lazy" decoding="async" className="size-full object-cover" />
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-[linear-gradient(0deg,rgb(0_0_0/0.85),transparent)] px-1.5 pt-4 pb-1 text-left text-[0.8125rem] leading-none font-bold">
        {ex.tipo === "video" && <PlayIcon weight="fill" className="size-3 shrink-0" aria-hidden="true" />}
        {ex.id === "dia" ? "Dia inteiro" : ex.rotulo}
      </span>
      {abrindo && (
        <span className="absolute inset-0 grid place-items-center bg-black/55">
          <CircleNotchIcon weight="bold" className="size-6 animate-spin text-amarelo" aria-hidden="true" />
        </span>
      )}
    </button>
  );
}

function Resultado({ d }: { d: Detector }) {
  const r = d.resumo;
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
    <div aria-live={d.tocando ? "off" : "polite"} className="grid gap-3">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h3 className={ROTULO}>Resultado</h3>
        {r && podeSalvar && (
          <Button variant="ghost" size="sm" className="-mr-2" aria-label="Baixar imagem com o resultado" onClick={() => void d.baixarImagem()}>
            <DownloadSimpleIcon weight="bold" aria-hidden="true" />
            Baixar imagem
          </Button>
        )}
      </div>
      <Placar
        compacto
        itens={[
          { rotulo: r?.carros === 1 ? "carro" : "carros", valor: r ? r.carros : null, cor: "text-carro" },
          { rotulo: "livres", valor: r && r.vagas > 0 ? r.vagas - r.ocupadas : null, cor: "text-livre" },
          { rotulo: "ocupadas", valor: r && r.vagas > 0 ? r.ocupadas : null, cor: "text-ocupada" },
        ]}
      />
      <div className="grid min-h-[2.75rem] content-start gap-1">
        {!r && (
          <p className="text-base leading-snug text-tinta-2">
            {d.midia ? "A rede está analisando." : "Escolha um exemplo ou abra um arquivo para ver quantos carros a rede encontra."}
          </p>
        )}
        {r && r.vagas === 0 && <p className="text-base leading-snug text-tinta-2">Sem vagas demarcadas ainda: desenhe ou peça sugestões.</p>}
        {r && r.certas !== null && (
          <p className="text-base leading-snug">
            <strong className="font-bold text-amarelo tabular-nums">
              {inteiro(r.certas)} de {inteiro(r.vagas)}
            </strong>{" "}
            vagas conferem com o rótulo do <Termo>PKLot</Termo>
            {r.quadro !== null ? " neste quadro" : ""}.
          </p>
        )}
        {r?.acumulado && r.acumulado.quadros > 1 && (
          <p className="text-base leading-snug text-tinta-2">
            No vídeo até agora: <strong className="font-bold text-tinta tabular-nums">{porcento(r.acumulado.certas / r.acumulado.total)}</strong> de
            acerto em {plural(r.acumulado.quadros, "quadro", "quadros")}.
          </p>
        )}
      </div>
    </div>
  );
}

function Painel({ d }: { d: Detector }) {
  const temVagas = !!d.midia && ((d.midia.exemplo?.vagas.length ?? 0) > 0 || d.edicao.vagas > 0);

  return (
    <div className="grid content-start gap-5">
      {d.erro && (
        <p role="alert" className="flex items-start gap-2 border-l-4 border-ocupada bg-ocupada/10 p-3 text-base leading-snug">
          <WarningIcon weight="fill" className="mt-0.5 size-4 shrink-0 text-ocupada" aria-hidden="true" />
          <span className="flex-1">{d.erro}</span>
          <button type="button" onClick={d.limparErro} aria-label="Fechar aviso" className="-m-1 grid size-6 place-items-center">
            <XIcon weight="bold" className="size-3.5" aria-hidden="true" />
          </button>
        </p>
      )}

      <Resultado d={d} />

      <div className="grid gap-2.5">
        <span id="teste-mostrar" className={ROTULO}>
          Mostrar
        </span>
        <ToggleGroup
          type="multiple"
          variant="outline"
          aria-labelledby="teste-mostrar"
          value={temVagas ? d.camadas : d.camadas.filter((c) => c !== "vagas")}
          onValueChange={(v) => {
            // sem vagas na foto, o botão fica desligado mas a preferência é mantida
            const lista = v as Camada[];
            d.setCamadas(!temVagas && d.camadas.includes("vagas") ? [...lista, "vagas"] : lista);
          }}
        >
          <ToggleGroupItem value="caixas">Carros</ToggleGroupItem>
          <ToggleGroupItem value="vagas" disabled={!temVagas}>
            Vagas
          </ToggleGroupItem>
          <ToggleGroupItem value="grade">Grade 26 × 26</ToggleGroupItem>
        </ToggleGroup>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem] text-tinta-2" aria-label="Legenda">
          <li className="inline-flex items-center gap-2">
            <Amostra tipo="carro" />
            Carro
          </li>
          {temVagas && (
            <>
              <li className="inline-flex items-center gap-2">
                <Amostra tipo="ocupada" />
                Ocupada
              </li>
              <li className="inline-flex items-center gap-2">
                <Amostra tipo="livre" />
                Livre
              </li>
            </>
          )}
          {d.edicao.sugestoes > 0 && (
            <li className="inline-flex items-center gap-2">
              <Amostra tipo="sugestao" />
              Sugestão
            </li>
          )}
          {d.midia?.exemplo && (
            <li className="inline-flex items-center gap-2">
              <Amostra tipo="erro" />
              <span>
                Diferente do <Termo>PKLot</Termo>
              </span>
            </li>
          )}
        </ul>
      </div>

      <div className="grid gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className={ROTULO}>Confiança mínima</span>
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
        <p className="text-[0.875rem] leading-snug text-tinta-3">
          0,30 é o limiar fixado antes do teste.{" "}
          {Math.abs(d.limiar - 0.3) > 1e-6 && (
            <button type="button" className="font-semibold text-tinta underline underline-offset-2" onClick={() => d.setLimiar(0.3)}>
              Voltar para 0,30
            </button>
          )}
        </p>
      </div>

      <Motor d={d} />
    </div>
  );
}

function Motor({ d }: { d: Detector }) {
  const m = d.motor;
  const gpu = temWebGPU();
  const valor = m.fase === "pronto" || m.fase === "carregando" ? m.tipo : undefined;
  let status: string;
  if (m.fase === "ocioso") status = "A rede (3,7 MB) carrega quando você chega aqui.";
  else if (m.fase === "carregando") status = "Carregando a rede…";
  else if (m.fase === "erro") status = `Não foi possível carregar a rede: ${m.mensagem}`;
  else if (m.tipo === "cpu" && m.pediuGpu) status = "Sem WebGPU neste navegador: a rede roda no processador, uns 2 s por quadro.";
  else if (m.tipo === "cpu") status = "JavaScript puro, no processador: uns 2 s por quadro.";
  else status = "WebGPU, na placa de vídeo.";
  return (
    <div className="grid gap-2.5">
      <span id="teste-motor" className={ROTULO}>
        Onde a rede roda
      </span>
      <ToggleGroup
        type="single"
        variant="outline"
        aria-labelledby="teste-motor"
        value={valor ?? ""}
        onValueChange={(v) => v && void d.iniciarMotor(v as "gpu" | "cpu")}
        disabled={m.fase === "carregando"}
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
      <p className="text-[0.875rem] leading-snug text-tinta-3">
        {status}
        {d.resumo && m.fase === "pronto" && (
          <>
            {" "}
            Último quadro: <strong className="font-bold text-tinta-2 tabular-nums">{duracao(d.resumo.ms)}</strong>.
          </>
        )}
      </p>
      {m.fase === "erro" && (
        <Button variant="outline" className="justify-self-start" onClick={() => void d.iniciarMotor(gpu ? "gpu" : "cpu")}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

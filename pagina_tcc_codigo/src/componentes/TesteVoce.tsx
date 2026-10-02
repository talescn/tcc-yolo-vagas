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
  ShieldCheckIcon,
  TrashIcon,
  UploadSimpleIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Amostra } from "@/componentes/Amostra";
import { CabecalhoSecao, Conteiner } from "@/componentes/Conteiner";
import { Termo } from "@/componentes/Termo";
import { EXEMPLOS, NOME_CLIMA, type Exemplo, type QuadroDia } from "@/componentes/teste/exemplos";
import { useDetector, type Camada, type Detector } from "@/componentes/teste/useDetector";
import { formaDeSalvar } from "@/lib/baixar";
import { decimal, inteiro, porcento } from "@/lib/formato";
import { temWebGPU } from "@/rede";
import { cn } from "@/lib/utils";

const plural = (n: number, um: string, varios: string) => `${inteiro(n)} ${n === 1 ? um : varios}`;
/** 35 -> "35 ms"; 2837 -> "2,8 s" */
const duracao = (ms: number) => (ms < 1000 ? `${inteiro(ms)} ms` : `${decimal(ms / 1000, 1)} s`);
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const horario = (q: QuadroDia) => q.hora.replace(":", "h");

function descreverPalco(d: Detector) {
  const m = d.midia;
  if (!m) return "Área para soltar uma foto ou um vídeo. Nenhum arquivo aberto.";
  const r = d.resumo;
  if (!r) return `${m.nome}: a rede ainda está analisando.`;
  let t = `${m.nome}: ${plural(r.carros, "carro encontrado", "carros encontrados")}`;
  if (r.vagas) t += `, ${plural(r.vagas - r.ocupadas, "vaga livre", "vagas livres")} e ${plural(r.ocupadas, "ocupada", "ocupadas")}`;
  return `${t}.`;
}

export function TesteVoce() {
  const d = useDetector();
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

  return (
    <section
      id="teste"
      aria-labelledby="teste-titulo"
      className="relative isolate overflow-hidden border-y border-white/[0.06] bg-[#0e1113] py-20 lg:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-64 -z-10 h-[48rem] bg-[radial-gradient(55%_50%_at_38%_50%,rgb(62_230_255/0.09),transparent_72%)]"
      />
      <Conteiner className="grid gap-12 lg:gap-14">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-end lg:gap-16">
          <CabecalhoSecao id="teste-titulo" titulo="Teste você mesmo">
            <p>
              A mesma rede do trabalho roda aqui, dentro do seu navegador. Solte uma foto ou um vídeo de estacionamento visto do alto, ou
              comece por um dos exemplos: ela procura os carros quadro a quadro e decide cada vaga.
            </p>
          </CabecalhoSecao>
          <p className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[0.9375rem] leading-relaxed text-tinta-2">
            <ShieldCheckIcon weight="duotone" className="mt-0.5 size-6 shrink-0 text-livre" aria-hidden="true" />
            <span>
              <strong className="font-bold text-tinta">Nada sai do seu computador.</strong> A foto ou o vídeo é lido e analisado aqui mesmo,
              sem servidor.
            </span>
          </p>
        </div>

        <div className="grid gap-6 [grid-template-areas:'palco'_'painel'_'controles'] lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:[grid-template-areas:'palco_painel'_'controles_painel'] xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-x-8">
          <div className="grid min-w-0 gap-3 [grid-area:palco]">
            <PalcoTeste d={d} escolher={escolher} />
            {d.midia?.tipo === "video" && <ControlesVideo d={d} />}
            {d.midia && !d.midia.exemplo && <FerramentasVagas d={d} />}
          </div>
          <PainelTeste d={d} escolher={escolher} />
          <BarraControles d={d} />
        </div>

        <Limites />
      </Conteiner>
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
    </section>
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
        "relative aspect-[4/3] overflow-hidden rounded-xl bg-[#090b0d] ring-1 ring-white/10 transition-shadow duration-200 sm:aspect-video",
        arrastando && "shadow-[0_0_0_6px_rgb(247_194_27/0.18)] ring-2 ring-amarelo",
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
          "absolute inset-0 size-full rounded-xl",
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
            className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.045)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.045)_1px,transparent_1px)] bg-[size:calc(100%/26)_calc(100%/26)]"
          />
          <div aria-hidden="true" className="absolute inset-4 rounded-lg border-2 border-dashed border-amarelo/35 sm:inset-6" />
          <div className="relative grid max-w-[28rem] justify-items-center gap-3 text-center sm:gap-4">
            <span className="grid size-14 place-items-center rounded-full bg-amarelo/10 text-amarelo ring-1 ring-amarelo/30 sm:size-16">
              <UploadSimpleIcon weight="bold" className="size-7" aria-hidden="true" />
            </span>
            <p className="text-xl leading-tight font-black tracking-[-0.02em] sm:text-3xl">
              <span className="pointer-coarse:hidden">Arraste uma foto ou um vídeo para cá</span>
              <span className="hidden pointer-coarse:inline">Escolha uma foto ou um vídeo</span>
            </p>
            <p className="hidden text-[0.9375rem] text-tinta-2 sm:block">De preferência um estacionamento visto do alto, como nos exemplos.</p>
            <Button onClick={escolher} className="mt-1">
              <FolderOpenIcon weight="bold" aria-hidden="true" />
              Escolher arquivo
            </Button>
          </div>
        </div>
      )}

      {/* cantos de visor de câmera */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-2 sm:inset-4 [&>span]:size-3.5 sm:[&>span]:size-5">
        <span className="absolute top-0 left-0 rounded-tl-sm border-t-2 border-l-2 border-amarelo/80" />
        <span className="absolute top-0 right-0 rounded-tr-sm border-t-2 border-r-2 border-amarelo/80" />
        <span className="absolute bottom-0 left-0 rounded-bl-sm border-b-2 border-l-2 border-amarelo/80" />
        <span className="absolute right-0 bottom-0 rounded-br-sm border-r-2 border-b-2 border-amarelo/80" />
      </div>

      {m && <ChipsPalco d={d} />}

      {(d.abrindo || d.analisando || d.motor.fase === "carregando") && (
        <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center sm:bottom-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[rgb(9_11_13/0.8)] px-4 py-2 text-sm font-semibold backdrop-blur-md">
            <CircleNotchIcon weight="bold" className="size-4 animate-spin text-carro" aria-hidden="true" />
            {d.abrindo ? "Abrindo…" : d.motor.fase === "carregando" ? "Carregando a rede…" : "Procurando carros…"}
          </span>
        </div>
      )}

      {arrastando && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[rgb(247_194_27/0.12)] backdrop-blur-[2px]">
          <p className="rounded-full bg-amarelo px-6 py-3 text-lg font-black text-sobre-amarelo shadow-lg">Solte para analisar</p>
        </div>
      )}

      {d.foco && !d.arrastando && <DicaFoco d={d} />}
      {daPessoa && d.edicao.selecao && !d.arrastando && !d.edicao.desenhando && <MenuSelecao d={d} />}
    </div>
  );
}

/** Ações da sugestão ou vaga selecionada, logo acima dela. */
function MenuSelecao({ d }: { d: Detector }) {
  const sel = d.edicao.selecao!;
  const pos = d.posicaoDoMenu();
  if (!pos) return null;
  const grau = Math.PI / 180;
  return (
    <div
      role="toolbar"
      aria-label={sel.tipo === "sugestao" ? `Sugestão ${sel.i + 1}` : `Vaga ${sel.i + 1}`}
      className="absolute z-20 flex items-center gap-1 rounded-lg border border-white/15 bg-[rgb(9_11_13/0.92)] p-1 whitespace-nowrap shadow-[0_12px_32px_rgb(0_0_0/0.5)] backdrop-blur-md"
      style={{ left: pos.x, top: pos.y, transform: `translate(max(-100%, calc(-1 * ${pos.x}px + 8px)), ${pos.embaixo ? "0" : "-100%"})` }}
    >
      {sel.tipo === "sugestao" ? (
        <>
          <span className="px-2 text-xs font-semibold text-tinta-2 tabular-nums">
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
          <span className="px-2 text-xs font-semibold text-tinta-2 tabular-nums">Vaga {sel.i + 1}</span>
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
  const partes = q
    ? ["UFPR05", ex!.detalhe.split(",")[0], horario(q), NOME_CLIMA[q.clima]]
    : ex
      ? ["UFPR05", ex.rotulo, ex.detalhe]
      : [m.nome];
  const r = d.resumo;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-end gap-3 sm:inset-x-8 sm:top-7 sm:justify-between"
    >
      <span className="hidden max-w-[70%] truncate rounded-md bg-[rgb(9_11_13/0.72)] px-2.5 py-1 text-sm font-semibold backdrop-blur-sm sm:block">
        {partes.map((t, i) => (
          <span key={i}>
            {i > 0 && <span className="px-1.5 text-tinta-3">·</span>}
            {t}
          </span>
        ))}
      </span>
      {r && (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[rgb(9_11_13/0.72)] px-2 py-0.5 text-[0.6875rem] font-semibold tabular-nums backdrop-blur-sm sm:gap-2 sm:px-2.5 sm:py-1 sm:text-sm">
          <span className={cn("size-2 rounded-full bg-carro", d.tocando && "animate-pulse")} />
          {r.tipo === "gpu" ? "WebGPU" : "CPU"}
          <span className="text-tinta-3">·</span>
          {duracao(r.ms)}
        </span>
      )}
    </div>
  );
}

function DicaFoco({ d }: { d: Detector }) {
  const f = d.foco!;
  const largura = d.palcoRef.current?.clientWidth ?? 0;
  let texto: string;
  if (f.tipo === "carro") {
    const det = d.detalhes.deteccao(f.i);
    if (!det) return null;
    texto = `Carro · confiança ${decimal(det.score)}`;
  } else if (f.tipo === "sugestao") {
    texto = `Sugestão ${f.i + 1} · clique para aceitar ou recusar`;
  } else {
    const estado = d.detalhes.vaga(f.i);
    texto = `Vaga ${f.i + 1}`;
    if (estado) {
      texto += ` · ${estado.ocupada ? "ocupada" : "livre"} · IoU ${decimal(estado.iou)}`;
      if (estado.certa === false) texto += ` · o PKLot diz ${estado.ocupada ? "livre" : "ocupada"}`;
    }
  }
  const aDireita = f.x > largura - 260;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute z-10 rounded-md border border-white/15 bg-[rgb(9_11_13/0.88)] px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap tabular-nums shadow-lg backdrop-blur-md"
      style={{ left: f.x, top: f.y, transform: `translate(${aDireita ? "calc(-100% - 14px)" : "14px"}, 14px)` }}
    >
      {texto}
    </span>
  );
}

// ---------------------------------------------------------------- vagas da pessoa

function FerramentasVagas({ d }: { d: Detector }) {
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
  else if (e.selecao?.tipo === "vaga")
    dica = "Arraste a vaga para mover, os quadradinhos para ajustar cada canto e o círculo amarelo para girar.";
  else if (e.vagas) dica = "Clique numa vaga para mover, girar ou ajustar os cantos.";
  else dica = "Desenhe as vagas ou peça sugestões: a rede propõe uma vaga em cada carro que encontrou, e você aceita ou recusa.";

  return (
    <div className="grid gap-3 rounded-xl border border-white/10 bg-superficie/60 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-bold text-tinta-2">Vagas</span>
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
        <span className="ml-auto text-sm text-tinta-2 tabular-nums">{plural(e.vagas, "vaga", "vagas")}</span>
      </div>

      {e.sugestoes > 0 && !e.desenhando && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-amarelo/40 bg-amarelo/[0.08] px-3 py-2.5">
          <p className="text-[0.9375rem] leading-snug">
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

      <p id="teste-dica-vagas" className="text-xs leading-relaxed text-tinta-3">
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

function ControlesVideo({ d }: { d: Detector }) {
  const ex = d.midia?.exemplo;
  const quadros = ex?.quadros;
  const fps = ex?.fps;
  const i = d.resumo?.quadro ?? null;
  const q = quadros && i !== null ? quadros[i] : null;
  return (
    <div className="grid gap-3 rounded-xl border border-white/10 bg-superficie/60 p-3 sm:p-4">
      {quadros && <GraficoDia quadros={quadros} serie={d.resumo?.serie ?? null} atual={i} />}
      <div className="flex items-center gap-3 sm:gap-4">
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
        <span className="shrink-0 text-right text-sm font-semibold text-tinta-2 tabular-nums">
          {q ? (
            <>
              {horario(q)}
              <span className="px-1.5 font-normal text-tinta-3">·</span>
              <span className="font-normal">{NOME_CLIMA[q.clima]}</span>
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
  sol: "rgb(247 194 27 / 0.13)",
  nublado: "rgb(164 172 179 / 0.12)",
  chuva: "rgb(96 165 250 / 0.2)",
};
/** as mesmas cores, cheias, para a legenda */
const COR_CLIMA: Record<QuadroDia["clima"], string> = {
  sol: "rgb(247 194 27 / 0.75)",
  nublado: "rgb(164 172 179 / 0.7)",
  chuva: "rgb(96 165 250 / 0.85)",
};

/** O dia inteiro: vagas ocupadas segundo o PKLot (área) e segundo a rede (linha), com o clima ao fundo. */
function GraficoDia({ quadros, serie, atual }: { quadros: QuadroDia[]; serie: (number | null)[] | null; atual: number | null }) {
  const n = quadros.length;
  const vagas = quadros[0].rotulos.length;
  const L = 600;
  const A = 64;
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
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-tinta-2">
        <span className="font-semibold text-tinta">Vagas ocupadas ao longo do dia</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-[2px] bg-white/25" aria-hidden="true" />
            <span>
              Rótulo do <Termo>PKLot</Termo>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full bg-carro" aria-hidden="true" />
            Rede, nos quadros já analisados
          </span>
          {(["sol", "nublado", "chuva"] as const).map((c) => (
            <span key={c} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px]" style={{ background: COR_CLIMA[c] }} aria-hidden="true" />
              {NOME_CLIMA[c]}
            </span>
          ))}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="none" className="h-16 w-full" aria-hidden="true">
        {faixas.map((f) => (
          <rect key={f.de} x={(f.de / n) * L} width={((f.ate - f.de + 1) / n) * L} y={0} height={A} style={{ fill: FAIXA_CLIMA[f.clima] }} />
        ))}
        <path d={area} style={{ fill: "rgb(255 255 255 / 0.2)" }} />
        {trechos.map((t, k) => (
          <path key={k} d={t} vectorEffect="non-scaling-stroke" style={{ fill: "none", stroke: "var(--carro)", strokeWidth: 2, strokeLinejoin: "round" }} />
        ))}
        {atual !== null && (
          <line x1={x(atual)} x2={x(atual)} y1={0} y2={A} vectorEffect="non-scaling-stroke" style={{ stroke: "var(--amarelo)", strokeWidth: 2 }} />
        )}
      </svg>
      <div className="relative h-4 text-[0.6875rem] text-tinta-3 tabular-nums" aria-hidden="true">
        {horas.map((p) => (
          <span key={p.h} className="absolute -translate-x-1/2" style={{ left: `${((p.i + 0.5) / n) * 100}%` }}>
            {p.h}h
          </span>
        ))}
      </div>
    </figure>
  );
}

// ---------------------------------------------------------------- painel

function BotaoExemplo({ ex, d }: { ex: Exemplo; d: Detector }) {
  const ativo = d.midia?.exemplo?.id === ex.id;
  const abrindo = d.abrindo === ex.id;
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={() => void d.abrirExemplo(ex)}
      className={cn(
        "group grid overflow-hidden rounded-lg border bg-superficie text-left transition-[border-color,box-shadow,translate] duration-200 hover:-translate-y-px",
        ativo ? "border-amarelo shadow-[0_0_0_1px_var(--amarelo),0_10px_30px_rgb(247_194_27/0.15)]" : "border-white/10 hover:border-white/35",
      )}
    >
      <span className="relative block aspect-video overflow-hidden bg-[#2a2f33]">
        <img
          src={ex.capa}
          alt=""
          width={640}
          height={360}
          loading="lazy"
          decoding="async"
          className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
        />
        {ex.tipo === "video" && (
          <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[0.6875rem] font-bold">
            <PlayIcon weight="fill" className="size-3" aria-hidden="true" />
            Vídeo
          </span>
        )}
        {abrindo && (
          <span className="absolute inset-0 grid place-items-center bg-black/55">
            <CircleNotchIcon weight="bold" className="size-6 animate-spin text-amarelo" aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="grid gap-0.5 px-2.5 py-2">
        <span className="text-sm leading-tight font-bold">{ex.rotulo}</span>
        <span className="text-xs leading-tight text-tinta-2 tabular-nums">{ex.detalhe}</span>
      </span>
    </button>
  );
}

function Numero({ valor, rotulo, cor }: { valor: number; rotulo: string; cor: string }) {
  return (
    <p className="grid">
      <span className={cn("text-5xl leading-none font-black tracking-[-0.04em] tabular-nums", cor)}>{inteiro(valor)}</span>
      <span className="mt-1.5 text-sm font-semibold text-tinta-2">{rotulo}</span>
    </p>
  );
}

function Resultado({ d }: { d: Detector }) {
  const r = d.resumo;
  return (
    <div
      aria-live={d.tocando ? "off" : "polite"}
      className="grid gap-4 rounded-xl border border-white/10 bg-superficie p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]"
    >
      <h3 className="text-sm font-bold text-tinta-2">Resultado</h3>
      {r ? (
        <>
          <div className="flex flex-wrap items-end gap-x-7 gap-y-4">
            <Numero valor={r.carros} rotulo={r.carros === 1 ? "carro" : "carros"} cor="text-carro" />
            {r.vagas > 0 && (
              <>
                <Numero valor={r.vagas - r.ocupadas} rotulo={r.vagas - r.ocupadas === 1 ? "vaga livre" : "vagas livres"} cor="text-livre" />
                <Numero valor={r.ocupadas} rotulo={r.ocupadas === 1 ? "ocupada" : "ocupadas"} cor="text-ocupada" />
              </>
            )}
          </div>
          {r.certas !== null && (
            <p className="text-[0.9375rem] leading-snug">
              <strong className="font-black text-amarelo tabular-nums">
                {inteiro(r.certas)} de {inteiro(r.vagas)}
              </strong>{" "}
              vagas conferem com o rótulo do <Termo>PKLot</Termo>
              {r.quadro !== null ? " neste quadro" : ""}.
            </p>
          )}
          {r.acumulado && r.acumulado.quadros > 1 && (
            <p className="text-[0.9375rem] leading-snug text-tinta-2">
              No vídeo até agora: <strong className="font-bold text-tinta tabular-nums">{porcento(r.acumulado.certas / r.acumulado.total)}</strong>{" "}
              de acerto em {plural(r.acumulado.quadros, "quadro", "quadros")}.
            </p>
          )}
        </>
      ) : (
        <p className="text-[0.9375rem] leading-snug text-tinta-2">
          {d.midia ? "A rede está analisando." : "Escolha um exemplo ou abra um arquivo para ver quantos carros a rede encontra."}
        </p>
      )}
    </div>
  );
}

function PainelTeste({ d, escolher }: { d: Detector; escolher: () => void }) {
  return (
    <div className="grid content-start gap-7 [grid-area:painel]">
      <div className="grid gap-3">
        <h3 className="text-sm font-bold text-tinta-2">Exemplos</h3>
        <div className="grid grid-cols-2 gap-2.5">
          {EXEMPLOS.map((ex) => (
            <BotaoExemplo key={ex.id} ex={ex} d={d} />
          ))}
        </div>
        <p className="text-xs leading-relaxed text-tinta-3">
          Câmera <Termo>UFPR05</Termo> do <Termo>PKLot</Termo>, que a rede nunca viu no treino. O vídeo junta as 147 fotos de 16/03/2013,
          uma a cada 5 minutos.
        </p>
      </div>

      <div className="grid gap-3">
        <h3 className="text-sm font-bold text-tinta-2">Sua foto ou vídeo</h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button variant="outline" onClick={escolher} disabled={d.abrindo === "arquivo"}>
            <FolderOpenIcon weight="bold" aria-hidden="true" />
            Escolher arquivo
          </Button>
          <span className="text-sm text-tinta-2 pointer-coarse:hidden">ou arraste para o quadro</span>
        </div>
        {d.erro && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-ocupada/40 bg-ocupada/10 p-3 text-sm leading-snug">
            <WarningIcon weight="fill" className="mt-0.5 size-4 shrink-0 text-ocupada" aria-hidden="true" />
            <span className="flex-1">{d.erro}</span>
            <button type="button" onClick={d.limparErro} aria-label="Fechar aviso" className="-m-1 grid size-6 place-items-center rounded">
              <XIcon weight="bold" className="size-3.5" aria-hidden="true" />
            </button>
          </p>
        )}
      </div>

      <Resultado d={d} />

    </div>
  );
}

function BarraControles({ d }: { d: Detector }) {
  const temVagas = !!d.midia && ((d.midia.exemplo?.vagas.length ?? 0) > 0 || d.edicao.vagas > 0);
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
    <div className="grid gap-7 self-start rounded-xl border border-white/10 bg-superficie/60 p-5 [grid-area:controles] md:grid-cols-2 md:gap-x-10 lg:grid-cols-1 lg:p-6 xl:grid-cols-2">
      <div className="grid content-start gap-3">
        <span id="teste-mostrar" className="text-sm font-bold text-tinta-2">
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
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-tinta-2" aria-label="Legenda">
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
        {d.camadas.includes("grade") && (
          <p className="text-xs leading-relaxed text-tinta-3">
            Cada célula da grade acende com a confiança da rede de que há um carro ali, na foto reduzida para 416 × 416.
          </p>
        )}
      </div>

      <div className="grid gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-bold text-tinta-2">Confiança mínima</span>
          <span className="text-xl font-black tabular-nums">{decimal(d.limiar)}</span>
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
        <p className="text-xs leading-relaxed text-tinta-3">
          0,30 é o limiar fixado no trabalho antes do teste.{" "}
          {Math.abs(d.limiar - 0.3) > 1e-6 && (
            <button type="button" className="font-semibold text-tinta underline underline-offset-2" onClick={() => d.setLimiar(0.3)}>
              Voltar para 0,30
            </button>
          )}
        </p>
      </div>
      <Motor d={d} />
      {d.resumo && podeSalvar && (
        <div className="grid content-end justify-items-start">
          <Button variant="outline" onClick={() => void d.baixarImagem()}>
            <DownloadSimpleIcon weight="bold" aria-hidden="true" />
            Baixar imagem com o resultado
          </Button>
        </div>
      )}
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
    <div className="grid gap-3">
      <span id="teste-motor" className="text-sm font-bold text-tinta-2">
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
      <p className="text-xs leading-relaxed text-tinta-3">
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

// ---------------------------------------------------------------- limites

function Limites() {
  const itens = [
    {
      titulo: "Onde ela vai bem",
      texto:
        "Fotos parecidas com as do treino: estacionamento visto do alto de um prédio, de dia, com cada carro ocupando uns 20 a 60 pixels depois que a foto é reduzida para 416 × 416.",
    },
    {
      titulo: "Onde ela erra mais",
      texto:
        "Outros ângulos e alturas, fotos tiradas da rua, noite, carros muito grandes ou muito pequenos na imagem. Num estacionamento que nunca viu, a acurácia medida cai para 70,7%.",
    },
    {
      titulo: "Como as vagas são decididas",
      texto:
        "Nos exemplos, as vagas são as marcadas no PKLot. Nas suas fotos, você desenha as vagas ou aceita as sugestões da rede. Uma vaga fica ocupada quando o IoU do retângulo em volta dela com alguma caixa de carro chega a 0,30, como na avaliação do trabalho.",
    },
  ];
  return (
    <div className="grid gap-6 border-t border-white/10 pt-10 md:grid-cols-3 md:gap-10">
      {itens.map((it) => (
        <div key={it.titulo} className="grid content-start gap-2 border-l-2 border-amarelo/60 pl-5">
          <h3 className="text-lg font-extrabold">{it.titulo}</h3>
          <p className="text-[0.9375rem] leading-relaxed text-tinta-2">{it.texto}</p>
        </div>
      ))}
    </div>
  );
}

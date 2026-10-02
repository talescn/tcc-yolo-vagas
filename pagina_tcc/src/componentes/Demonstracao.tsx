import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useReducedMotion } from "motion/react";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Amostra, type TipoAmostra } from "@/componentes/Amostra";
import { Termo } from "@/componentes/Termo";
import { dados, LIMIAR, type Clima, type Quadro } from "@/dados";
import { dataHora, decimal } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type Etapa = "foto" | "carros" | "vagas" | "resultado";

const ETAPAS: { valor: Etapa; rotulo: string }[] = [
  { valor: "foto", rotulo: "Foto" },
  { valor: "carros", rotulo: "Carros" },
  { valor: "vagas", rotulo: "Vagas" },
  { valor: "resultado", rotulo: "Resultado" },
];

const CLIMAS: { valor: Clima; rotulo: string; descricao: string }[] = [
  { valor: "Sunny", rotulo: "Sol", descricao: "de sol" },
  { valor: "Cloudy", rotulo: "Nublado", descricao: "nublado" },
  { valor: "Rainy", rotulo: "Chuva", descricao: "de chuva" },
];

const LEGENDA: Record<Etapa, { tipo: TipoAmostra; texto: string }[]> = {
  foto: [],
  carros: [{ tipo: "carro", texto: "Carro encontrado pela rede" }],
  vagas: [
    { tipo: "vaga", texto: "Vaga marcada" },
    { tipo: "carro", texto: "Carro encontrado" },
  ],
  resultado: [
    { tipo: "ocupada", texto: "Ocupada" },
    { tipo: "livre", texto: "Livre" },
    { tipo: "erro", texto: "Diferente do rótulo do PKLot" },
  ],
};

// Perto do limiar, duas casas enganariam (0,2996 viraria 0,30).
const iouTexto = (v: number) => decimal(v, Math.abs(v - LIMIAR) < 0.005 ? 3 : 2);
const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

function descreverVaga(q: Quadro, i: number) {
  const v = q.vagas[i];
  let t =
    v.iou > 0
      ? `Vaga ${i + 1}: IoU de ${iouTexto(v.iou)} com a caixa de carro que mais se sobrepõe a ela. `
      : `Vaga ${i + 1}: nenhuma caixa de carro encosta nela, IoU 0. `;
  t += v.ocupada
    ? "Como é pelo menos 0,30, o sistema marca a vaga como ocupada. "
    : "Como fica abaixo de 0,30, o sistema marca a vaga como livre. ";
  t += v.ocupada === v.rotulo ? "O rótulo do PKLot confirma." : `Erro: o rótulo do PKLot diz ${v.rotulo ? "ocupada" : "livre"}.`;
  return t;
}

function resumir(q: Quadro, etapa: Etapa) {
  const n = q.vagas.length;
  if (etapa === "foto") return "Foto original, com 1280 × 720 pixels. Antes de entrar na rede, ela é reduzida para 416 × 416.";
  if (etapa === "carros")
    return `${q.dets.length} carros encontrados com confiança acima de 0,30${q.fora ? `, ${q.fora} fora das vagas` : ""}.`;
  if (etapa === "vagas") return `${n} vagas marcadas nesta câmera, cada uma comparada com a caixa de carro que mais se sobrepõe a ela.`;
  const ocupadas = q.vagas.filter((v) => v.ocupada).length;
  const certas = q.vagas.filter((v) => v.ocupada === v.rotulo).length;
  const falsoLivre = q.vagas.filter((v) => v.rotulo && !v.ocupada).length;
  const falsoOcupada = q.vagas.filter((v) => !v.rotulo && v.ocupada).length;
  const erros = [
    falsoLivre && `${falsoLivre} ${plural(falsoLivre, "vaga ocupada dada como livre", "vagas ocupadas dadas como livres")}`,
    falsoOcupada && `${falsoOcupada} ${plural(falsoOcupada, "vaga livre dada como ocupada", "vagas livres dadas como ocupadas")}`,
  ].filter(Boolean);
  return (
    `${ocupadas} ocupadas e ${n - ocupadas} livres. ${certas} de ${n} conferem com o rótulo do PKLot` +
    (erros.length ? `; ${plural(n - certas, "o erro é", "os erros são")} ${erros.join(" e ")}.` : ".")
  );
}

/** Estado da demonstração, compartilhado pelo palco (foto) e pelo painel (controles). */
export function useDemo(palcoRef: RefObject<HTMLDivElement | null>, imgRef: RefObject<HTMLImageElement | null>) {
  const reduzir = useReducedMotion();
  const [clima, setClima] = useState<Clima>("Cloudy");
  const quadro = useMemo(() => dados.quadros.find((q) => q.clima === clima)!, [clima]);
  const [etapa, setEtapa] = useState<Etapa>("resultado");
  const [fixada, setFixada] = useState(-1);
  const [sobre, setSobre] = useState(-1);
  const [animando, setAnimando] = useState(false);
  const timers = useRef<number[]>([]);
  const interagiu = useRef(false);
  const preCarregou = useRef(false);

  const inspecionavel = etapa === "vagas" || etapa === "resultado";
  const ativa = inspecionavel ? (sobre >= 0 ? sobre : fixada) : -1;

  const pararTour = () => {
    interagiu.current = true;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setAnimando(false);
  };

  // Sequência de abertura, decidida antes da primeira pintura: só roda se a foto
  // já aparece na tela e o sistema não pede menos movimento.
  useLayoutEffect(() => {
    if (reduzir || !palcoRef.current || !imgRef.current) return;
    const r = palcoRef.current.getBoundingClientRect();
    if (!(r.top < window.innerHeight * 0.85 && r.bottom > 0)) return;
    setEtapa("foto");
    let iniciou = false;
    const lista = timers.current;
    const comecar = () => {
      if (iniciou || interagiu.current) return;
      iniciou = true;
      setAnimando(true);
      const passos: [Etapa, number][] = [
        ["carros", 500],
        ["vagas", 2100],
        ["resultado", 3300],
      ];
      passos.forEach(([e, t]) => lista.push(window.setTimeout(() => setEtapa(e), t)));
      lista.push(window.setTimeout(() => setAnimando(false), 4600));
    };
    const img = imgRef.current;
    if (img.complete && img.naturalWidth) comecar();
    else {
      img.addEventListener("load", comecar, { once: true });
      lista.push(
        window.setTimeout(() => {
          if (iniciou || interagiu.current) return;
          iniciou = true;
          setEtapa("resultado");
        }, 3500),
      );
    }
    return () => {
      img.removeEventListener("load", comecar);
      lista.forEach(clearTimeout);
      lista.length = 0;
    };
    // roda uma vez, na montagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    clima,
    quadro,
    etapa,
    animando,
    fixada,
    sobre,
    ativa,
    inspecionavel,
    mudarEtapa(e: Etapa) {
      pararTour();
      setEtapa(e);
      if (e !== "vagas" && e !== "resultado") {
        setFixada(-1);
        setSobre(-1);
      }
    },
    mudarClima(c: Clima) {
      pararTour();
      setClima(c);
      setFixada(-1);
      setSobre(-1);
    },
    selecionar(i: number) {
      pararTour();
      setSobre(-1);
      setFixada(i);
    },
    limpar() {
      setFixada(-1);
    },
    setSobre,
    // As fotos dos outros climas só são baixadas quando a pessoa chega perto do controle.
    preCarregarClimas() {
      if (preCarregou.current) return;
      preCarregou.current = true;
      dados.quadros.forEach((q) => {
        const img = new Image();
        img.src = q.src;
      });
    },
  };
}

type Demo = ReturnType<typeof useDemo>;

export function Palco({
  demo,
  palcoRef,
  imgRef,
  className,
}: {
  demo: Demo;
  palcoRef: RefObject<HTMLDivElement | null>;
  imgRef: RefObject<HTMLImageElement | null>;
  className?: string;
}) {
  const { quadro, clima, etapa, animando, ativa, fixada, inspecionavel } = demo;
  const vagasRef = useRef<SVGGElement>(null);
  const nVagas = quadro.vagas.length;
  const alvoRoving = Math.max(fixada, 0);
  const descricaoClima = CLIMAS.find((c) => c.valor === clima)!.descricao;

  // posição horizontal normalizada: a varredura e o resultado andam da esquerda para a direita
  const ordem = useMemo(() => {
    const centros = quadro.vagas.map((v) => (v.b[0] + v.b[2]) / 2);
    const min = Math.min(...centros);
    const max = Math.max(...centros);
    return centros.map((c) => (c - min) / (max - min || 1));
  }, [quadro]);

  const teclado = (e: KeyboardEvent<SVGGElement>, i: number) => {
    let alvo = i;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") alvo = (i + 1) % nVagas;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") alvo = (i - 1 + nVagas) % nVagas;
    else if (e.key === "Home") alvo = 0;
    else if (e.key === "End") alvo = nVagas - 1;
    else if (e.key === "Escape") {
      demo.limpar();
      return;
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      demo.selecionar(i);
      return;
    } else return;
    e.preventDefault();
    demo.selecionar(alvo);
    (vagasRef.current?.children[alvo] as SVGGElement | undefined)?.focus();
  };

  const detAtiva = ativa >= 0 ? quadro.vagas[ativa].det : -1;

  return (
    <div
      ref={palcoRef}
      className={cn("demo-palco @container/palco relative overflow-hidden bg-[#2a2f33]", className)}
      data-etapa={etapa}
      data-anim={animando}
      data-sel={ativa >= 0}
    >
      <img
        ref={imgRef}
        src={quadro.src}
        width={1280}
        height={720}
        alt={`Estacionamento da UFPR visto do alto pela câmera UFPR05, em dia ${descricaoClima}.`}
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 size-full object-cover"
      />
      <div className="varredura" aria-hidden="true" />
      <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <g className="camada" aria-hidden="true">
          {quadro.dets.map((d, i) => (
            <rect
              key={`${clima}-${i}`}
              className="det"
              x={d[0]}
              y={d[1]}
              width={d[2] - d[0]}
              height={d[3] - d[1]}
              style={{ "--x": ((d[0] + d[2]) / 2 / 1280).toFixed(3) } as CSSProperties}
            />
          ))}
        </g>
        <g
          ref={vagasRef}
          className="camada"
          role="group"
          aria-label="Vagas da foto. Use as setas para percorrer."
          aria-hidden={inspecionavel ? undefined : true}
        >
          {quadro.vagas.map((v, i) => {
            const certo = v.ocupada === v.rotulo;
            return (
              <g
                key={`${clima}-${i}`}
                className={cn("vaga", v.ocupada ? "ocupada" : "livre", !certo && "errada", i === ativa && "sel")}
                role="button"
                tabIndex={inspecionavel && i === alvoRoving ? 0 : -1}
                aria-label={`Vaga ${i + 1}, ${v.ocupada ? "ocupada" : "livre"}, IoU ${iouTexto(v.iou)}${
                  certo ? "" : ", diferente do rótulo do PKLot"
                }`}
                aria-pressed={i === fixada}
                style={{ "--ordem": ordem[i] } as CSSProperties}
                onPointerEnter={(e) => e.pointerType === "mouse" && demo.setSobre(i)}
                onPointerLeave={(e) => e.pointerType === "mouse" && demo.setSobre(-1)}
                onClick={() => demo.selecionar(i)}
                onFocus={() => demo.selecionar(i)}
                onKeyDown={(e) => teclado(e, i)}
              >
                <rect className="vaga-area" x={v.b[0]} y={v.b[1]} width={v.b[2] - v.b[0]} height={v.b[3] - v.b[1]} />
                <text className="vaga-num" x={(v.b[0] + v.b[2]) / 2} y={(v.b[1] + v.b[3]) / 2}>
                  {i + 1}
                </text>
                {!certo && (
                  <g className="vaga-erro" transform={`translate(${v.b[2] - 8} ${v.b[1] + 8})`}>
                    <circle r="13" style={{ fill: "#fff", stroke: "rgb(0 0 0 / 0.55)", strokeWidth: 1.5 }} />
                    <path d="M-5 -5 5 5 M5 -5 -5 5" style={{ fill: "none", stroke: "#15191c", strokeWidth: 2.6, strokeLinecap: "round" }} />
                  </g>
                )}
              </g>
            );
          })}
        </g>
        {detAtiva >= 0 && (
          <g className="camada" aria-hidden="true">
            <rect
              className="det-foco"
              x={quadro.dets[detAtiva][0]}
              y={quadro.dets[detAtiva][1]}
              width={quadro.dets[detAtiva][2] - quadro.dets[detAtiva][0]}
              height={quadro.dets[detAtiva][3] - quadro.dets[detAtiva][1]}
            />
          </g>
        )}
      </svg>
    </div>
  );
}

export function Painel({ demo, className }: { demo: Demo; className?: string }) {
  const { quadro, etapa, clima, ativa, sobre, inspecionavel, fixada } = demo;
  const nVagas = quadro.vagas.length;

  const passo = (delta: number) => {
    const base = fixada < 0 ? (delta > 0 ? -1 : 0) : fixada;
    demo.selecionar((base + delta + nVagas) % nVagas);
  };

  const dica = inspecionavel
    ? "Toque numa vaga, passe o mouse sobre ela ou use as setas ao lado para ver o cálculo."
    : etapa === "carros"
      ? "Cada caixa ciano é um carro que a rede encontrou, sem saber nada sobre as vagas."
      : "";
  const leitura = ativa >= 0 ? descreverVaga(quadro, ativa) : dica;

  return (
    <div className={cn("grid gap-4", className)}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-3">
          <span id="rotulo-etapa" className="text-sm font-semibold text-tinta-2">
            Etapa
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-labelledby="rotulo-etapa"
            value={etapa}
            onValueChange={(v) => v && demo.mudarEtapa(v as Etapa)}
          >
            {ETAPAS.map((e) => (
              <ToggleGroupItem key={e.valor} value={e.valor}>
                {e.rotulo}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex items-center gap-3">
          <span id="rotulo-clima" className="text-sm font-semibold text-tinta-2">
            Clima
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-labelledby="rotulo-clima"
            value={clima}
            onValueChange={(v) => v && demo.mudarClima(v as Clima)}
            onPointerEnter={demo.preCarregarClimas}
            onFocus={demo.preCarregarClimas}
          >
            {CLIMAS.map((c) => (
              <ToggleGroupItem key={c.valor} value={c.valor}>
                {c.rotulo}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {LEGENDA[etapa].length > 0 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-tinta-2" aria-label="Legenda">
            {LEGENDA[etapa].map((l) => (
              <li key={l.tipo} className="inline-flex items-center gap-2">
                <Amostra tipo={l.tipo} />
                {l.texto}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
        <div className="grid gap-1.5">
          <p className="text-[0.9375rem] leading-snug font-semibold">{resumir(quadro, etapa)}</p>
          <p aria-live={sobre >= 0 ? "off" : "polite"} className="min-h-[2.6em] text-[0.9375rem] leading-snug text-tinta-2">
            {leitura}
          </p>
        </div>
        {inspecionavel && (
          <div className="flex gap-1.5">
            <Button variant="outline" size="icon" aria-label="Vaga anterior" onClick={() => passo(-1)}>
              <CaretLeftIcon weight="bold" aria-hidden="true" />
            </Button>
            <Button variant="outline" size="icon" aria-label="Próxima vaga" onClick={() => passo(1)}>
              <CaretRightIcon weight="bold" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>

      <p className="text-xs leading-relaxed text-tinta-3">
        Foto de teste do <Termo>PKLot</Termo>, câmera <Termo>UFPR05</Termo>, {dataHora(quadro.quando)}. A versão 2 do modelo nunca
        viu essa câmera no treino.
      </p>
    </div>
  );
}

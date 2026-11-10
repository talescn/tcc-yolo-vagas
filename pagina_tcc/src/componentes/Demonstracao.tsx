import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useReducedMotion } from "motion/react";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { dados, LIMIAR, type Clima, type Quadro } from "@/dados";
import { decimal } from "@/lib/formato";
import { cn } from "@/lib/utils";

// Uma foto de teste do UFPR05 e a saída real do modelo sobre ela (dados.json),
// mostrada em etapas: a foto, a grade da rede, os carros, as vagas e o resultado.

export type Etapa = "foto" | "grade" | "carros" | "vagas" | "resultado";

const ROTULO_ETAPA: Record<Etapa, string> = {
  foto: "Foto",
  grade: "Grade",
  carros: "Carros",
  vagas: "Vagas",
  resultado: "Resultado",
};

const CLIMAS: { valor: Clima; rotulo: string; descricao: string }[] = [
  { valor: "Sunny", rotulo: "Sol", descricao: "de sol" },
  { valor: "Cloudy", rotulo: "Nublado", descricao: "nublado" },
  { valor: "Rainy", rotulo: "Chuva", descricao: "de chuva" },
];

// A saída da rede é uma grade de 26 x 26 células sobre a foto reduzida para
// 416 x 416. Na foto original (1280 x 720), cada célula mede 1280/26 x 720/26.
const S = 26;
const CW = 1280 / S;
const CH = 720 / S;

// Perto do limiar, duas casas enganariam (0,2996 viraria 0,30).
const iouTexto = (v: number) => decimal(v, Math.abs(v - LIMIAR) < 0.005 ? 3 : 2);
const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

export function contar(q: Quadro) {
  const ocupadas = q.vagas.filter((v) => v.ocupada).length;
  return {
    carros: q.dets.length,
    vagas: q.vagas.length,
    ocupadas,
    livres: q.vagas.length - ocupadas,
    certas: q.vagas.filter((v) => v.ocupada === v.rotulo).length,
  };
}

function descreverVaga(q: Quadro, i: number) {
  const v = q.vagas[i];
  let t =
    v.iou > 0
      ? `Vaga ${i + 1}: IoU de ${iouTexto(v.iou)} com a caixa de carro que mais se sobrepõe a ela. `
      : `Vaga ${i + 1}: nenhuma caixa de carro encosta nela, IoU 0. `;
  t += v.ocupada ? "Como é pelo menos 0,30, a vaga é marcada como ocupada. " : "Como fica abaixo de 0,30, a vaga é marcada como livre. ";
  t += v.ocupada === v.rotulo ? "O rótulo do PKLot confirma." : `Erro: o rótulo do PKLot diz ${v.rotulo ? "ocupada" : "livre"}.`;
  return t;
}

function resumir(q: Quadro, etapa: Etapa) {
  const n = q.vagas.length;
  if (etapa === "foto") return "Foto original, com 1280 × 720 pixels. Antes de entrar na rede, ela é reduzida para 416 × 416.";
  if (etapa === "grade")
    return "A rede devolve uma grade de 26 × 26 células. A célula que contém o centro de um carro responde por ele: prevê a caixa e a confiança.";
  if (etapa === "carros")
    return `${q.dets.length} carros encontrados com confiança de pelo menos 0,30${q.fora ? `, ${q.fora} fora das vagas` : ""}. A rede não sabe nada sobre as vagas.`;
  if (etapa === "vagas") return `${n} vagas demarcadas nesta câmera, uma única vez. Cada uma é comparada com a caixa de carro que mais se sobrepõe a ela.`;
  const c = contar(q);
  const falsoLivre = q.vagas.filter((v) => v.rotulo && !v.ocupada).length;
  const falsoOcupada = q.vagas.filter((v) => !v.rotulo && v.ocupada).length;
  const erros = [
    falsoLivre && `${falsoLivre} ${plural(falsoLivre, "vaga ocupada dada como livre", "vagas ocupadas dadas como livres")}`,
    falsoOcupada && `${falsoOcupada} ${plural(falsoOcupada, "vaga livre dada como ocupada", "vagas livres dadas como ocupadas")}`,
  ].filter(Boolean);
  return (
    `${c.ocupadas} ocupadas e ${c.livres} livres. ${c.certas} de ${n} conferem com o rótulo do PKLot` +
    (erros.length ? `; ${plural(n - c.certas, "o erro é", "os erros são")} ${erros.join(" e ")}.` : ".")
  );
}

/**
 * Estado da foto analisada, compartilhado pelo palco (foto) e pelos controles.
 * Com `sequencia`, as etapas passam sozinhas quando a página abre.
 */
export function useDemo(
  palcoRef: RefObject<HTMLDivElement | null>,
  imgRef: RefObject<HTMLImageElement | null>,
  opcoes: { inicial?: Etapa; sequencia?: boolean } = {},
) {
  const reduzir = useReducedMotion();
  const [clima, setClima] = useState<Clima>("Cloudy");
  const quadro = useMemo(() => dados.quadros.find((q) => q.clima === clima)!, [clima]);
  const [etapa, setEtapa] = useState<Etapa>(opcoes.inicial ?? "resultado");
  const [fixada, setFixada] = useState(-1);
  const [sobre, setSobre] = useState(-1);
  const [animando, setAnimando] = useState(false);
  const timers = useRef<number[]>([]);
  const interagiu = useRef(false);
  const preCarregou = useRef(false);

  const inspecionavel = etapa === "vagas" || etapa === "resultado";
  const ativa = inspecionavel ? (sobre >= 0 ? sobre : fixada) : -1;

  const parar = () => {
    interagiu.current = true;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setAnimando(false);
  };

  const tocar = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setFixada(-1);
    setSobre(-1);
    if (reduzir) {
      setEtapa("resultado");
      return;
    }
    setEtapa("foto");
    setAnimando(true);
    const passos: [Etapa, number][] = [
      ["carros", 500],
      ["vagas", 2100],
      ["resultado", 3300],
    ];
    passos.forEach(([e, t]) => timers.current.push(window.setTimeout(() => setEtapa(e), t)));
    timers.current.push(window.setTimeout(() => setAnimando(false), 4600));
  }, [reduzir]);

  // Sequência de abertura, decidida antes da primeira pintura: só roda se a foto
  // já aparece na tela e o sistema não pede menos movimento.
  useLayoutEffect(() => {
    if (!opcoes.sequencia || reduzir || !palcoRef.current || !imgRef.current) return;
    const r = palcoRef.current.getBoundingClientRect();
    if (!(r.top < window.innerHeight * 0.85 && r.bottom > 0)) return;
    setEtapa("foto");
    let iniciou = false;
    const lista = timers.current;
    const comecar = () => {
      if (iniciou || interagiu.current) return;
      iniciou = true;
      tocar();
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
      timers.current.forEach(clearTimeout);
      timers.current = [];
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
    repetir() {
      interagiu.current = true;
      tocar();
    },
    mudarEtapa(e: Etapa) {
      parar();
      setEtapa(e);
      if (e !== "vagas" && e !== "resultado") {
        setFixada(-1);
        setSobre(-1);
      }
    },
    mudarClima(c: Clima) {
      parar();
      setClima(c);
      setFixada(-1);
      setSobre(-1);
    },
    selecionar(i: number) {
      parar();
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

export type Demo = ReturnType<typeof useDemo>;

export function Palco({
  demo,
  palcoRef,
  imgRef,
  fixo,
  prioridade,
  className,
}: {
  demo: Demo;
  palcoRef: RefObject<HTMLDivElement | null>;
  imgRef: RefObject<HTMLImageElement | null>;
  /** sem inspeção de vagas (capa): a foto é só para ver */
  fixo?: boolean;
  prioridade?: boolean;
  className?: string;
}) {
  const { quadro, clima, etapa, animando, ativa, fixada, inspecionavel } = demo;
  const vagasRef = useRef<SVGGElement>(null);
  const nVagas = quadro.vagas.length;
  const alvoRoving = Math.max(fixada, 0);
  const descricaoClima = CLIMAS.find((c) => c.valor === clima)!.descricao;
  const interativo = inspecionavel && !fixo;

  // posição horizontal normalizada: a varredura e o resultado andam da esquerda para a direita
  const ordem = useMemo(() => {
    const centros = quadro.vagas.map((v) => (v.b[0] + v.b[2]) / 2);
    const min = Math.min(...centros);
    const max = Math.max(...centros);
    return centros.map((c) => (c - min) / (max - min || 1));
  }, [quadro]);

  // células da grade que contêm o centro de um carro
  const celulas = useMemo(
    () =>
      quadro.dets.map((d) => {
        const cx = (d[0] + d[2]) / 2;
        const cy = (d[1] + d[3]) / 2;
        return { cx, cy, col: Math.floor(cx / CW), lin: Math.floor(cy / CH) };
      }),
    [quadro],
  );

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
      className={cn("demo-palco relative overflow-hidden bg-piso-3", className)}
      data-etapa={etapa}
      data-anim={animando}
      data-sel={ativa >= 0}
      data-fixo={fixo}
    >
      <img
        ref={imgRef}
        src={quadro.src}
        width={1280}
        height={720}
        alt={`Estacionamento da UFPR visto do alto pela câmera UFPR05, em dia ${descricaoClima}.`}
        fetchPriority={prioridade ? "high" : undefined}
        decoding="async"
        className="absolute inset-0 size-full object-cover"
      />
      <div className="varredura" aria-hidden="true" />
      <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <g className="grade" aria-hidden="true">
          <rect x="0" y="0" width="1280" height="720" style={{ fill: "rgb(26 27 27 / 0.38)" }} />
          <g className="grade-linhas">
            {Array.from({ length: S - 1 }, (_, k) => (
              <line key={`v${k}`} x1={(k + 1) * CW} x2={(k + 1) * CW} y1="0" y2="720" vectorEffect="non-scaling-stroke" />
            ))}
            {Array.from({ length: S - 1 }, (_, k) => (
              <line key={`h${k}`} y1={(k + 1) * CH} y2={(k + 1) * CH} x1="0" x2="1280" vectorEffect="non-scaling-stroke" />
            ))}
          </g>
          {celulas.map((c, i) => (
            <rect key={`${clima}-c${i}`} className="grade-celula" x={c.col * CW} y={c.lin * CH} width={CW} height={CH} />
          ))}
          {celulas.map((c, i) => (
            <circle key={`${clima}-p${i}`} className="grade-centro" cx={c.cx} cy={c.cy} r="4.5" />
          ))}
        </g>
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
          role={fixo ? undefined : "group"}
          aria-label={fixo ? undefined : "Vagas da foto. Use as setas para percorrer."}
          aria-hidden={interativo ? undefined : true}
        >
          {quadro.vagas.map((v, i) => {
            const certo = v.ocupada === v.rotulo;
            return (
              <g
                key={`${clima}-${i}`}
                className={cn("vaga", v.ocupada ? "ocupada" : "livre", !certo && "errada", i === ativa && "sel")}
                role={fixo ? undefined : "button"}
                tabIndex={interativo && i === alvoRoving ? 0 : -1}
                aria-label={
                  fixo
                    ? undefined
                    : `Vaga ${i + 1}, ${v.ocupada ? "ocupada" : "livre"}, IoU ${iouTexto(v.iou)}${certo ? "" : ", diferente do rótulo do PKLot"}`
                }
                aria-pressed={fixo ? undefined : i === fixada}
                style={{ "--ordem": ordem[i] } as CSSProperties}
                onPointerEnter={(e) => e.pointerType === "mouse" && demo.setSobre(i)}
                onPointerLeave={(e) => e.pointerType === "mouse" && demo.setSobre(-1)}
                onClick={() => demo.selecionar(i)}
                onFocus={() => demo.selecionar(i)}
                onKeyDown={(e) => teclado(e, i)}
              >
                <rect className="vaga-area" x={v.b[0]} y={v.b[1]} width={v.b[2] - v.b[0]} height={v.b[3] - v.b[1]} />
                {!certo && (
                  <g className="vaga-erro" transform={`translate(${v.b[2] - 8} ${v.b[1] + 8})`}>
                    <circle r="13" style={{ fill: "#fff", stroke: "rgb(0 0 0 / 0.55)", strokeWidth: 1.5 }} />
                    <path d="M-5 -5 5 5 M5 -5 -5 5" style={{ fill: "none", stroke: "#1a1b1b", strokeWidth: 2.6, strokeLinecap: "round" }} />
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

/** Controle segmentado das etapas. Com o foco nele, as setas passam de etapa em etapa. */
export function SeletorEtapa({
  demo,
  etapas,
  rotulo = "Etapa",
  className,
}: {
  demo: Demo;
  etapas: Etapa[];
  rotulo?: string;
  className?: string;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      aria-label={rotulo}
      className={className}
      value={demo.etapa}
      onValueChange={(v) => v && demo.mudarEtapa(v as Etapa)}
    >
      {etapas.map((e) => (
        <ToggleGroupItem key={e} value={e}>
          {ROTULO_ETAPA[e]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function SeletorClima({ demo }: { demo: Demo }) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      aria-label="Clima da foto"
      value={demo.clima}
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
  );
}

/** O que a etapa mostra e, com uma vaga escolhida, a conta daquela vaga. */
export function Leitura({ demo, className }: { demo: Demo; className?: string }) {
  const { quadro, etapa, ativa, sobre, inspecionavel } = demo;
  const dica = inspecionavel ? "Passe o mouse ou clique numa vaga para ver a conta." : "";
  return (
    <div className={cn("grid gap-1.5", className)}>
      <p className="text-lg leading-snug font-semibold">{resumir(quadro, etapa)}</p>
      <p aria-live={sobre >= 0 ? "off" : "polite"} className="min-h-[2.75em] text-[1.0625rem] leading-snug text-tinta-2">
        {ativa >= 0 ? descreverVaga(quadro, ativa) : dica}
      </p>
    </div>
  );
}

import { useRef, useState, type PointerEvent } from "react";

import { dados } from "@/dados";
import { decimal } from "@/lib/formato";

// Perda por época, lida do log real do treino (60 épocas). A época 1 do treino
// (133,81) passa do topo da escala e fica indicada à parte.
const { epocas, melhor } = dados.treino;
const W = 760;
const H = 330;
const M = { t: 18, r: 110, b: 40, l: 46 };
const TETO = 70;
const x = (e: number) => M.l + ((e - 1) / 59) * (W - M.l - M.r);
const y = (v: number) => M.t + (1 - Math.min(v, TETO) / TETO) * (H - M.t - M.b);
const linha = (campo: "treino" | "val") => epocas.map((p, i) => `${i ? "L" : "M"}${x(p.e).toFixed(1)} ${y(p[campo]).toFixed(1)}`).join(" ");
const melhorPonto = epocas.find((p) => p.e === melhor)!;
const ultima = epocas[epocas.length - 1];

export function CurvaTreino() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [foco, setFoco] = useState<number | null>(null);
  const ponto = foco ? epocas[foco - 1] : null;

  const mover = (e: PointerEvent<SVGSVGElement>) => {
    const ctm = svgRef.current?.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const ep = Math.round(1 + ((p.x - M.l) / (W - M.l - M.r)) * 59);
    setFoco(ep >= 1 && ep <= 60 ? ep : null);
  };

  return (
    <figure className="grid gap-4">
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby="curva-desc"
          className="block h-auto w-full touch-pan-y"
          onPointerMove={mover}
          onPointerLeave={() => setFoco(null)}
        >
          <desc id="curva-desc">
            Perda de treino e de validação ao longo de 60 épocas. A de treino cai de 133,8 para 9,5. A de validação cai até 20,36 na época
            34 e depois volta a subir, até 24,9 na época 60.
          </desc>
          {/* depois da melhor época: a validação piora enquanto o treino continua melhorando */}
          <rect x={x(melhor)} y={M.t} width={x(60) - x(melhor)} height={H - M.t - M.b} style={{ fill: "rgb(255 255 255 / 0.035)" }} />
          <text x={x(melhor) + 10} y={M.t + 18} style={{ fill: "var(--tinta-2)", fontSize: 12.5 }}>
            daqui em diante, a validação piora
          </text>

          {[0, 20, 40, 60].map((v) => (
            <g key={v}>
              <line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} style={{ stroke: "var(--linha)", strokeWidth: 1 }} />
              <text x={M.l - 10} y={y(v) + 4} textAnchor="end" style={{ fill: "var(--tinta-3)", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
                {v}
              </text>
            </g>
          ))}
          {[1, 10, 20, 30, 40, 50, 60].map((e) => (
            <text key={e} x={x(e)} y={H - 14} textAnchor="middle" style={{ fill: "var(--tinta-3)", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
              {e}
            </text>
          ))}
          <text x={(M.l + W - M.r) / 2} y={H} textAnchor="middle" style={{ fill: "var(--tinta-3)", fontSize: 12 }}>
            época
          </text>

          <path d={linha("treino")} style={{ fill: "none", stroke: "var(--tinta-2)", strokeWidth: 2, strokeLinejoin: "round" }} />
          <path d={linha("val")} style={{ fill: "none", stroke: "var(--amarelo)", strokeWidth: 2.75, strokeLinejoin: "round" }} />

          <text x={x(1) + 8} y={M.t + 12} style={{ fill: "var(--tinta-3)", fontSize: 11.5 }}>
            ↑ 133,8 na época 1
          </text>

          <line x1={x(melhor)} x2={x(melhor)} y1={M.t} y2={H - M.b} style={{ stroke: "var(--amarelo)", strokeWidth: 1.25, strokeDasharray: "4 4" }} />
          <circle cx={x(melhor)} cy={y(melhorPonto.val)} r="6" style={{ fill: "var(--amarelo)", stroke: "var(--superficie)", strokeWidth: 2 }} />
          <text x={x(melhor) - 10} y={y(melhorPonto.val) + 24} textAnchor="end" style={{ fill: "var(--tinta)", fontSize: 13, fontWeight: 700 }}>
            época {melhor}: {decimal(melhorPonto.val)}
          </text>

          <text x={x(60) + 10} y={y(ultima.val) + 4} style={{ fill: "var(--amarelo)", fontSize: 13, fontWeight: 700 }}>
            validação
          </text>
          <text x={x(60) + 10} y={y(ultima.treino) + 4} style={{ fill: "var(--tinta-2)", fontSize: 13, fontWeight: 700 }}>
            treino
          </text>

          {ponto && (
            <g aria-hidden="true">
              <line x1={x(ponto.e)} x2={x(ponto.e)} y1={M.t} y2={H - M.b} style={{ stroke: "var(--tinta-3)", strokeWidth: 1 }} />
              <circle cx={x(ponto.e)} cy={y(ponto.treino)} r="4.5" style={{ fill: "var(--tinta-2)", stroke: "var(--superficie)", strokeWidth: 2 }} />
              <circle cx={x(ponto.e)} cy={y(ponto.val)} r="4.5" style={{ fill: "var(--amarelo)", stroke: "var(--superficie)", strokeWidth: 2 }} />
            </g>
          )}
        </svg>
        {ponto && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 rounded-md border border-white/10 bg-asfalto/95 px-3 py-2 text-sm shadow-lg"
            style={{
              left: `${(x(ponto.e) / W) * 100}%`,
              translate: ponto.e > 40 ? "calc(-100% - 12px) 0" : "12px 0",
            }}
          >
            <p className="font-bold">Época {ponto.e}</p>
            <p className="text-tinta-2 tabular-nums">treino {decimal(ponto.treino)}</p>
            <p className="text-amarelo tabular-nums">validação {decimal(ponto.val)}</p>
          </div>
        )}
      </div>
      <figcaption className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-tinta-2">
        <span className="inline-flex items-center gap-2">
          <span className="h-0.5 w-6 bg-tinta-2" aria-hidden="true" />
          Perda no treino
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-[3px] w-6 bg-amarelo" aria-hidden="true" />
          Perda na validação (dias separados das câmeras de treino)
        </span>
      </figcaption>
    </figure>
  );
}

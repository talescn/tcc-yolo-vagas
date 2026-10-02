import { useMemo, useRef, type CSSProperties } from "react";
import { useInView } from "motion/react";

import { Termo } from "@/componentes/Termo";
import { dados } from "@/dados";
import { dataHora } from "@/lib/formato";

// A saída da rede é uma grade de 26 x 26 células sobre a foto reduzida para
// 416 x 416. Na foto original (1280 x 720), cada célula mede 1280/26 x 720/26.
const S = 26;
const CW = 1280 / S;
const CH = 720 / S;

// Âncoras do checkpoint v2 (k-means sobre as caixas de treino), em pixels da imagem de 416 x 416.
const ANCORAS = [
  { w: 21.5, h: 26.3, rotulo: "22 × 26" },
  { w: 56.0, h: 29.4, rotulo: "56 × 29" },
  { w: 35.2, h: 62.6, rotulo: "35 × 63" },
];

const chuva = dados.quadros.find((q) => q.clima === "Rainy")!;

export function GradeRede() {
  const ref = useRef<HTMLDivElement>(null);
  const visivel = useInView(ref, { once: true, amount: 0.45 });

  const celulas = useMemo(
    () =>
      chuva.dets.map((d) => {
        const cx = (d[0] + d[2]) / 2;
        const cy = (d[1] + d[3]) / 2;
        return { cx, cy, col: Math.floor(cx / CW), lin: Math.floor(cy / CH), caixa: d };
      }),
    [],
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
      <figure className="grid gap-3">
        <div
          ref={ref}
          data-visivel={visivel}
          className="relative aspect-video overflow-hidden rounded-xl bg-[#2a2f33] ring-1 ring-white/10"
        >
          <img
            src={chuva.src}
            width={1280}
            height={720}
            loading="lazy"
            decoding="async"
            alt="Estacionamento da UFPR em dia de chuva, com a grade de 26 por 26 células da rede sobreposta e as células que contêm carros destacadas."
            className="absolute inset-0 size-full object-cover"
          />
          <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
            <rect x="0" y="0" width="1280" height="720" style={{ fill: "rgb(19 23 26 / 0.35)" }} />
            <g style={{ stroke: "rgb(62 230 255 / 0.22)", strokeWidth: 1 }}>
              {Array.from({ length: S - 1 }, (_, k) => (
                <line key={`v${k}`} x1={(k + 1) * CW} x2={(k + 1) * CW} y1="0" y2="720" vectorEffect="non-scaling-stroke" />
              ))}
              {Array.from({ length: S - 1 }, (_, k) => (
                <line key={`h${k}`} y1={(k + 1) * CH} y2={(k + 1) * CH} x1="0" x2="1280" vectorEffect="non-scaling-stroke" />
              ))}
            </g>
            {celulas.map((c, i) => (
              <rect
                key={`c${i}`}
                className="celula-ativa"
                x={c.col * CW}
                y={c.lin * CH}
                width={CW}
                height={CH}
                style={{ "--ordem": (c.cx / 1280).toFixed(3) } as CSSProperties}
              />
            ))}
            <g style={{ filter: "drop-shadow(0 0 1.5px rgb(0 0 0 / 0.9))" }}>
              {celulas.map((c, i) => (
                <g key={`d${i}`}>
                  <rect
                    x={c.caixa[0]}
                    y={c.caixa[1]}
                    width={c.caixa[2] - c.caixa[0]}
                    height={c.caixa[3] - c.caixa[1]}
                    vectorEffect="non-scaling-stroke"
                    style={{ fill: "none", stroke: "var(--carro)", strokeWidth: 1.75 }}
                  />
                  <circle cx={c.cx} cy={c.cy} r="4.5" style={{ fill: "var(--carro)" }} />
                </g>
              ))}
            </g>
          </svg>
        </div>
        <figcaption className="text-sm text-tinta-2">
          Foto de teste do <Termo>UFPR05</Termo>, dia de chuva ({dataHora(chuva.quando)}): {chuva.dets.length} carros encontrados, cada
          um pela célula que contém o seu centro.
        </figcaption>
      </figure>

      <div className="grid gap-6">
        <h3 className="text-3xl leading-[1.05] font-black tracking-[-0.03em] lg:text-4xl">Como a rede enxerga a foto</h3>
        <p className="text-lg leading-relaxed text-tinta-2">
          A foto entra reduzida para 416 × 416 e sai como uma grade de 26 × 26 células. A célula que contém o centro de um carro é a
          responsável por ele: prevê onde fica a caixa, o tamanho em relação a uma das três âncoras e a confiança de que há mesmo um carro
          ali (Redmon; Farhadi, 2017).
        </p>
        <div className="grid gap-3 rounded-xl border border-white/10 bg-superficie p-5">
          <p className="text-sm font-bold text-amarelo">As três âncoras</p>
          <div className="flex items-end gap-6" aria-hidden="true">
            {ANCORAS.map((a) => (
              <div key={a.rotulo} className="grid justify-items-center gap-2">
                <span
                  className="block rounded-[3px] border-2 border-carro bg-carro/10"
                  style={{ width: `${a.w * 1.5}px`, height: `${a.h * 1.5}px` }}
                />
                <span className="text-xs font-semibold text-tinta-2 tabular-nums">{a.rotulo}</span>
              </div>
            ))}
          </div>
          <p className="text-sm leading-relaxed text-tinta-2">
            Formatos típicos de carro, em pixels da imagem de 416 × 416, calculados por k-means sobre as caixas de treino: carro visto de
            frente, deitado e em pé na imagem.
          </p>
        </div>
      </div>
    </div>
  );
}

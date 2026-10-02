import { useRef, type CSSProperties } from "react";
import { useInView } from "motion/react";

// Arquitetura real do tcc_yolo/model.py (versão 2): cada bloco é
// conv 3x3 + normalização em lote + Leaky ReLU; os blocos 3 a 5 intercalam
// convoluções 1x1. O desenho é proporcional: altura pelo tamanho da imagem
// (raiz quadrada) e espessura pelo número de canais (logaritmo).
const CAMADAS = [
  { nome: "Entrada", lado: 416, canais: 3, detalhe: "a foto" },
  { nome: "Bloco 1", lado: 208, canais: 16, detalhe: "1 conv + pooling" },
  { nome: "Bloco 2", lado: 104, canais: 32, detalhe: "1 conv + pooling" },
  { nome: "Bloco 3", lado: 52, canais: 64, detalhe: "3 conv + pooling" },
  { nome: "Bloco 4", lado: 26, canais: 128, detalhe: "3 conv + pooling" },
  { nome: "Bloco 5", lado: 26, canais: 256, detalhe: "3 conv" },
  { nome: "Saída", lado: 26, canais: 18, detalhe: "cabeça de detecção" },
];

const BASE = 150;
const ESPACO = 58;

const geometria = (() => {
  let x = 28;
  return CAMADAS.map((c, i) => {
    const s = 26 + 118 * Math.sqrt(c.lado / 416);
    const d = 6 + 7.5 * Math.log2(c.canais);
    // a entrada é a própria foto: plano mais aberto para ela aparecer
    const ox = c.nome === "Entrada" ? s * 0.78 : s * 0.42;
    const oy = s * 0.3;
    const y = BASE - s / 2 + oy / 2;
    const g = { ...c, i, x, y, s, d, ox, oy };
    x += d + ox + ESPACO;
    return g;
  });
})();
const LARGURA = Math.ceil(geometria[geometria.length - 1].x + geometria[geometria.length - 1].d + geometria[geometria.length - 1].ox + 28);

export function Arquitetura() {
  const ref = useRef<HTMLDivElement>(null);
  const visivel = useInView(ref, { once: true, amount: 0.5 });

  return (
    <figure className="grid gap-6 rounded-xl border border-white/10 bg-superficie p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] lg:p-10">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-end lg:gap-12">
        <h3 className="text-3xl leading-[1.05] font-black tracking-[-0.03em] lg:text-4xl">A rede, camada por camada</h3>
        <p className="text-base leading-relaxed text-tinta-2 lg:text-lg">
          13 camadas convolucionais em 5 blocos. A cada pooling a imagem encolhe pela metade e ganha canais, até virar a grade de 26 × 26
          com 18 valores por célula: 3 âncoras vezes posição, tamanho, confiança e classe.
        </p>
      </div>
      <div ref={ref} data-visivel={visivel} className="-mx-2 overflow-x-auto px-2 pb-2">
        <svg
          viewBox={`0 0 ${LARGURA} 322`}
          role="img"
          aria-labelledby="arquitetura-desc"
          className="block h-auto w-full min-w-[46rem]"
        >
          <desc id="arquitetura-desc">
            Diagrama da rede: entrada de 416 por 416 pixels com 3 canais; bloco 1, 208 por 208 com 16 canais; bloco 2, 104 por 104 com 32;
            bloco 3, 52 por 52 com 64; bloco 4, 26 por 26 com 128; bloco 5, 26 por 26 com 256; saída, 26 por 26 com 18 valores.
          </desc>
          {geometria.map((g, idx) => {
            const saida = g.nome === "Saída";
            const entrada = g.nome === "Entrada";
            const borda = saida ? "var(--carro)" : entrada ? "var(--tinta-2)" : "var(--amarelo)";
            return (
              <g key={g.nome}>
                {idx > 0 && (
                  <path
                    d={`M${g.x - ESPACO + 12} ${BASE} H${g.x - 14} m-7 -5 l7 5 l-7 5`}
                    style={{ fill: "none", stroke: "var(--tinta-3)", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }}
                  />
                )}
                <g className="bloco-rede" style={{ "--i": g.i } as CSSProperties}>
                  {/* topo */}
                  <path
                    d={`M${g.x} ${g.y} l${g.ox} ${-g.oy} h${g.d} l${-g.ox} ${g.oy} z`}
                    style={{ fill: saida ? "rgb(62 230 255 / 0.35)" : "#343c43", stroke: borda, strokeWidth: 1.25 }}
                  />
                  {/* lateral: na entrada, a própria foto em perspectiva */}
                  <path
                    d={`M${g.x + g.d} ${g.y} l${g.ox} ${-g.oy} v${g.s} l${-g.ox} ${g.oy} z`}
                    style={{ fill: saida ? "rgb(62 230 255 / 0.18)" : "#20262b", stroke: borda, strokeWidth: 1.25 }}
                  />
                  {entrada && (
                    <image
                      href="img/ufpr05_nublado.jpg"
                      x="0"
                      y="0"
                      width="1"
                      height="1"
                      preserveAspectRatio="none"
                      transform={`matrix(${g.ox} ${-g.oy} 0 ${g.s} ${g.x + g.d} ${g.y})`}
                      opacity="0.9"
                    />
                  )}
                  {/* frente */}
                  <rect
                    x={g.x}
                    y={g.y}
                    width={g.d}
                    height={g.s}
                    style={{ fill: saida ? "rgb(62 230 255 / 0.28)" : "#2a3137", stroke: borda, strokeWidth: 1.25 }}
                  />
                </g>
                <text x={g.x + (g.d + g.ox) / 2} y={BASE + 120} textAnchor="middle" style={{ fill: "var(--tinta)", fontSize: 15, fontWeight: 800 }}>
                  {g.nome}
                </text>
                <text
                  x={g.x + (g.d + g.ox) / 2}
                  y={BASE + 141}
                  textAnchor="middle"
                  style={{ fill: saida ? "var(--carro)" : "var(--amarelo)", fontSize: 13.5, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
                >
                  {g.lado}×{g.lado}×{g.canais}
                </text>
                <text x={g.x + (g.d + g.ox) / 2} y={BASE + 160} textAnchor="middle" style={{ fill: "var(--tinta-2)", fontSize: 12.5 }}>
                  {g.detalhe}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}

// Arquitetura real do tcc_yolo/model.py: cada bloco é conv 3x3 + normalização
// em lote + Leaky ReLU; os blocos 3 a 5 intercalam convoluções 1x1. O desenho é
// proporcional: altura pelo tamanho da imagem (raiz quadrada) e espessura pelo
// número de canais (logaritmo).
const CAMADAS = [
  { nome: "Entrada", lado: 416, canais: 3, detalhe: "a foto" },
  { nome: "Bloco 1", lado: 208, canais: 16, detalhe: "1 conv + pooling" },
  { nome: "Bloco 2", lado: 104, canais: 32, detalhe: "1 conv + pooling" },
  { nome: "Bloco 3", lado: 52, canais: 64, detalhe: "3 conv + pooling" },
  { nome: "Bloco 4", lado: 26, canais: 128, detalhe: "3 conv + pooling" },
  { nome: "Bloco 5", lado: 26, canais: 256, detalhe: "3 conv" },
  { nome: "Saída", lado: 26, canais: 18, detalhe: "detecção" },
];

const BASE = 112;
const ESPACO = 58;

const geometria = (() => {
  let x = 20;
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
const ultima = geometria[geometria.length - 1];
const LARGURA = Math.ceil(ultima.x + ultima.d + ultima.ox + 20);

export function BlocosRede({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${LARGURA} 292`} role="img" aria-labelledby="blocos-desc" className={className}>
      <desc id="blocos-desc">
        Diagrama da rede: entrada de 416 por 416 pixels com 3 canais; bloco 1, 208 por 208 com 16 canais; bloco 2, 104 por 104 com 32;
        bloco 3, 52 por 52 com 64; bloco 4, 26 por 26 com 128; bloco 5, 26 por 26 com 256; saída, 26 por 26 com 18 valores.
      </desc>
      {geometria.map((g, idx) => {
        const saida = g.nome === "Saída";
        const entrada = g.nome === "Entrada";
        const borda = saida ? "var(--carro)" : entrada ? "var(--tinta-2)" : "var(--tinta)";
        const meio = g.x + (g.d + g.ox) / 2;
        return (
          <g key={g.nome}>
            {idx > 0 && (
              <path
                d={`M${g.x - ESPACO + 12} ${BASE} H${g.x - 14} m-7 -5 l7 5 l-7 5`}
                style={{ fill: "none", stroke: "var(--tinta-3)", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }}
              />
            )}
            {/* topo */}
            <path
              d={`M${g.x} ${g.y} l${g.ox} ${-g.oy} h${g.d} l${-g.ox} ${g.oy} z`}
              style={{ fill: saida ? "rgb(62 230 255 / 0.35)" : "#3a3b3a", stroke: borda, strokeWidth: 1.25 }}
            />
            {/* lateral: na entrada, a própria foto em perspectiva */}
            <path
              d={`M${g.x + g.d} ${g.y} l${g.ox} ${-g.oy} v${g.s} l${-g.ox} ${g.oy} z`}
              style={{ fill: saida ? "rgb(62 230 255 / 0.18)" : "#222323", stroke: borda, strokeWidth: 1.25 }}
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
              style={{ fill: saida ? "rgb(62 230 255 / 0.28)" : "#2d2e2e", stroke: borda, strokeWidth: 1.25 }}
            />
            <text x={meio} y={BASE + 120} textAnchor="middle" style={{ fill: "var(--tinta)", fontSize: 20, fontWeight: 700 }}>
              {g.nome}
            </text>
            <text
              x={meio}
              y={BASE + 144}
              textAnchor="middle"
              style={{ fill: saida ? "var(--carro)" : "var(--amarelo)", fontSize: 18, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
            >
              {g.lado}×{g.lado}×{g.canais}
            </text>
            <text x={meio} y={BASE + 166} textAnchor="middle" style={{ fill: "var(--tinta-2)", fontSize: 16 }}>
              {g.detalhe}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

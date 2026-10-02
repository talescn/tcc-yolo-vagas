import type { Deteccao, Retangulo } from "@/rede";

import type { Poligono, Ponto } from "./geometria";

// Desenho do palco da seção "Teste você mesmo" num canvas 2D: a foto (ou o
// quadro do vídeo que a rede analisou), a grade 26 x 26 com o que a rede
// "acha" de cada célula, as vagas, as caixas de carro e, nas fotos da pessoa,
// as sugestões e as alças de edição. Mesmas cores da demonstração do topo.

const COR = {
  carro: "#3ee6ff",
  ocupada: "#ff4d3d",
  livre: "#2bd46a",
  vaga: "#ffc61a",
};

/** Lado da alça de canto e distância da alça de giro, em px da tela. */
export const ALCA = 11;
export const DISTANCIA_GIRO = 28;

export interface EstadoVaga {
  ocupada: boolean;
  iou: number;
  /** comparação com o rótulo do PKLot, quando existe */
  certa: boolean | null;
}

export interface EdicaoCena {
  sugestoes: Poligono[];
  /** item selecionado: vaga da pessoa ou sugestão */
  selecao: { tipo: "vaga" | "sugestao"; i: number } | null;
  /** canto ativo pelo teclado (null = vaga inteira) */
  vertice: number | null;
  /** vaga em construção: cantos marcados e o ponteiro */
  pontos: Ponto[];
  cursor: Ponto | null;
  retangulo: Retangulo | null;
  /** alças de canto e de giro na vaga selecionada */
  alcas: boolean;
}

export interface Cena {
  fonte: CanvasImageSource | null;
  largura: number;
  altura: number;
  deteccoes: Deteccao[];
  mapa: Float32Array | null;
  grade: number;
  /** vagas em pixels da mídia (o desenho; a decisão usa o retângulo envolvente) */
  vagas: Poligono[];
  estados: EstadoVaga[];
  mostrar: { caixas: boolean; vagas: boolean; grade: boolean };
  /** 0 a 1: a varredura que revela o resultado; 1 = tudo visível */
  revelar: number;
  foco: { tipo: "carro" | "vaga"; i: number } | null;
  edicao?: EdicaoCena | null;
  /** mira do teclado, em pixels da mídia */
  mira?: Ponto | null;
}

/** Onde a mídia fica dentro do palco (ajuste "contain"), em pixels CSS. */
export interface Encaixe {
  x: number;
  y: number;
  w: number;
  h: number;
  escala: number;
}

export function encaixar(larguraPalco: number, alturaPalco: number, largura: number, altura: number): Encaixe {
  const escala = Math.min(larguraPalco / largura, alturaPalco / altura);
  const w = largura * escala;
  const h = altura * escala;
  return { x: (larguraPalco - w) / 2, y: (alturaPalco - h) / 2, w, h, escala };
}

/** Ponto da mídia -> ponto do palco. */
export const naTela = (e: Encaixe, [x, y]: Ponto): Ponto => [e.x + x * e.escala, e.y + y * e.escala];

/** Posição da alça de giro de um polígono, em pixels da mídia. */
export function alcaDeGiro(p: Poligono, e: Encaixe): Ponto {
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys) - DISTANCIA_GIRO / e.escala];
}

const suave = (t: number) => 1 - (1 - t) ** 3;
const mola = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const limitar = (v: number) => Math.min(1, Math.max(0, v));

// Linha do tempo da revelação (revelar vai de 0 a 1): a varredura cruza a foto
// na primeira metade e cada caixa aparece quando ela passa; depois as vagas
// ganham cor, da esquerda para a direita.
const VARREDURA = 0.5;
const DURACAO = 0.2;

/** Progresso (0 a 1) de um elemento na posição horizontal `x` (0 a 1). */
function progresso(revelar: number, x: number, atraso = 0, espalhar = VARREDURA) {
  if (revelar >= 1) return 1;
  return limitar((revelar - atraso - x * espalhar) / DURACAO);
}

function caminho(ctx: CanvasRenderingContext2D, p: Poligono, e: Encaixe) {
  ctx.beginPath();
  p.forEach((q, i) => {
    const [x, y] = naTela(e, q);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.closePath();
}

function retanguloNaTela(r: Retangulo, e: Encaixe, fator = 1) {
  const [x1, y1] = naTela(e, [r[0], r[1]]);
  const [x2, y2] = naTela(e, [r[2], r[3]]);
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const w = (x2 - x1) * fator;
  const h = (y2 - y1) * fator;
  return [cx - w / 2, cy - h / 2, w, h] as const;
}

export function desenharCena(ctx: CanvasRenderingContext2D, larguraPalco: number, alturaPalco: number, cena: Cena): Encaixe {
  ctx.clearRect(0, 0, larguraPalco, alturaPalco);
  const e = encaixar(larguraPalco, alturaPalco, cena.largura, cena.altura);
  if (!cena.fonte) return e;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(cena.fonte, e.x, e.y, e.w, e.h);
  ctx.lineJoin = "round";

  // ---- grade 26 x 26: a foto escurece e cada célula acende pelo score ----
  if (cena.mostrar.grade && cena.mapa) {
    const S = cena.grade;
    const cw = e.w / S;
    const ch = e.h / S;
    ctx.fillStyle = "rgb(8 10 12 / 0.5)";
    ctx.fillRect(e.x, e.y, e.w, e.h);
    for (let gy = 0; gy < S; gy++) {
      for (let gx = 0; gx < S; gx++) {
        const v = cena.mapa[gy * S + gx];
        const t = progresso(cena.revelar, (gx + 0.5) / S);
        if (v < 0.03 || t <= 0) continue;
        ctx.fillStyle = `rgb(247 194 27 / ${(Math.min(0.85, 0.12 + v * 0.8) * t).toFixed(3)})`;
        ctx.fillRect(e.x + gx * cw + 0.5, e.y + gy * ch + 0.5, cw - 1, ch - 1);
      }
    }
    ctx.strokeStyle = "rgb(255 255 255 / 0.09)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= S; i++) {
      ctx.moveTo(Math.round(e.x + i * cw) + 0.5, e.y);
      ctx.lineTo(Math.round(e.x + i * cw) + 0.5, e.y + e.h);
      ctx.moveTo(e.x, Math.round(e.y + i * ch) + 0.5);
      ctx.lineTo(e.x + e.w, Math.round(e.y + i * ch) + 0.5);
    }
    ctx.stroke();
  }

  const ed = cena.edicao;
  const selVaga = ed?.selecao?.tipo === "vaga" ? ed.selecao.i : -1;
  const selSugestao = ed?.selecao?.tipo === "sugestao" ? ed.selecao.i : -1;

  // ---- vagas ----
  if (cena.mostrar.vagas && cena.vagas.length) {
    const temEstado = cena.estados.length === cena.vagas.length;
    cena.vagas.forEach((v, i) => {
      const cx = v.reduce((s, q) => s + q[0], 0) / v.length / cena.largura;
      const t = temEstado ? progresso(cena.revelar, cx, 0.4, 0.4) : 1;
      const est = temEstado ? cena.estados[i] : null;
      const focada = (cena.foco?.tipo === "vaga" && cena.foco.i === i) || selVaga === i;
      ctx.save();
      caminho(ctx, v, e);
      if (!est || t <= 0) {
        ctx.fillStyle = "rgb(255 198 26 / 0.1)";
        ctx.fill();
        ctx.strokeStyle = COR.vaga;
        ctx.lineWidth = 1.75;
        ctx.stroke();
      } else {
        ctx.globalAlpha = 0.35 + 0.65 * t;
        ctx.fillStyle = est.ocupada ? `rgb(255 77 61 / ${0.42 * t})` : `rgb(43 212 106 / ${0.14 * t})`;
        ctx.fill();
        ctx.strokeStyle = est.ocupada ? COR.ocupada : COR.livre;
        ctx.lineWidth = 2;
        if (!est.ocupada) ctx.setLineDash([6, 4]);
        ctx.stroke();
        if (est.certa === false && t >= 1) {
          // marca proporcional ao tamanho da foto na tela (8 px no desktop), no canto de cima à direita
          const raio = Math.max(4.5, Math.min(8, e.escala * 11));
          const canto = v.reduce((a, q) => (q[0] - q[1] > a[0] - a[1] ? q : a));
          const [mx, my] = naTela(e, canto);
          marcaErro(ctx, mx - raio * 0.6, my + raio * 0.6, raio);
        }
      }
      if (focada) {
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        caminho(ctx, v, e);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  // ---- sugestões: tracejado amarelo, ainda não são vagas ----
  if (ed?.sugestoes.length) {
    ed.sugestoes.forEach((s, i) => {
      const sel = i === selSugestao;
      ctx.save();
      caminho(ctx, s, e);
      ctx.fillStyle = sel ? "rgb(255 198 26 / 0.3)" : "rgb(255 198 26 / 0.1)";
      ctx.fill();
      ctx.strokeStyle = "rgb(0 0 0 / 0.55)";
      ctx.lineWidth = sel ? 4.5 : 3.5;
      ctx.stroke();
      ctx.setLineDash(sel ? [] : [5, 4]);
      ctx.strokeStyle = sel ? "#fff" : COR.vaga;
      ctx.lineWidth = sel ? 2.5 : 1.75;
      ctx.stroke();
      ctx.restore();
    });
  }

  // ---- caixas de carro: halo escuro por baixo e traço ciano ----
  if (cena.mostrar.caixas) {
    const fina = (cena.mostrar.vagas && cena.vagas.length > 0) || !!ed?.sugestoes.length;
    cena.deteccoes.forEach((d, i) => {
      const t = progresso(cena.revelar, (d.caixa[0] + d.caixa[2]) / 2);
      if (t <= 0) return;
      const r: Retangulo = [d.caixa[0] * cena.largura, d.caixa[1] * cena.altura, d.caixa[2] * cena.largura, d.caixa[3] * cena.altura];
      const [x, y, w, h] = retanguloNaTela(r, e, 0.6 + 0.4 * mola(t));
      const focada = cena.foco?.tipo === "carro" && cena.foco.i === i;
      ctx.save();
      ctx.globalAlpha = suave(t) * (ed?.sugestoes.length ? 0.6 : 1);
      ctx.strokeStyle = "rgb(0 0 0 / 0.55)";
      ctx.lineWidth = fina ? 3.5 : 4.5;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = `rgb(62 230 255 / ${focada ? 0.28 : 0.08})`;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = focada ? "#fff" : COR.carro;
      ctx.lineWidth = focada ? 2.5 : fina ? 1.5 : 2;
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    });
  }

  // ---- alças da vaga selecionada: cantos e giro ----
  if (ed?.alcas && selVaga >= 0 && cena.vagas[selVaga]) {
    const v = cena.vagas[selVaga];
    const giro = naTela(e, alcaDeGiro(v, e));
    const xs = v.map((q) => naTela(e, q)[0]);
    const topo = Math.min(...v.map((q) => naTela(e, q)[1]));
    ctx.save();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(giro[0], giro[1]);
    ctx.lineTo((Math.min(...xs) + Math.max(...xs)) / 2, topo);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(giro[0], giro[1], 6.5, 0, Math.PI * 2);
    ctx.fillStyle = COR.vaga;
    ctx.fill();
    ctx.strokeStyle = "#15191c";
    ctx.lineWidth = 2;
    ctx.stroke();
    v.forEach((q, k) => {
      const [x, y] = naTela(e, q);
      const ativo = ed.vertice === k;
      ctx.fillStyle = ativo ? COR.vaga : "#fff";
      ctx.strokeStyle = "#15191c";
      ctx.lineWidth = 2;
      ctx.fillRect(x - ALCA / 2, y - ALCA / 2, ALCA, ALCA);
      ctx.strokeRect(x - ALCA / 2, y - ALCA / 2, ALCA, ALCA);
    });
    ctx.restore();
  }

  // ---- vaga em construção ----
  if (ed && (ed.pontos.length || ed.retangulo)) {
    ctx.save();
    ctx.strokeStyle = COR.vaga;
    ctx.fillStyle = "rgb(255 198 26 / 0.18)";
    ctx.lineWidth = 2;
    if (ed.retangulo) {
      const [x, y, w, h] = retanguloNaTela(ed.retangulo, e);
      ctx.fillRect(x, y, w, h);
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x, y, w, h);
    } else {
      const linha = ed.cursor ? [...ed.pontos, ed.cursor] : ed.pontos;
      if (linha.length >= 3) {
        caminho(ctx, linha, e);
        ctx.fill();
      }
      ctx.beginPath();
      linha.forEach((q, i) => {
        const [x, y] = naTela(e, q);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ed.pontos.forEach((q, i) => {
        const [x, y] = naTela(e, q);
        ctx.beginPath();
        ctx.arc(x, y, i === 0 ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? COR.vaga : "#fff";
        ctx.fill();
        ctx.strokeStyle = "#15191c";
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  // ---- linha de varredura ----
  if (cena.revelar < VARREDURA + 0.08) {
    const x = e.x + e.w * (cena.revelar / VARREDURA);
    const largura = e.w * 0.18;
    const g = ctx.createLinearGradient(x - largura, 0, x, 0);
    g.addColorStop(0, "rgb(62 230 255 / 0)");
    g.addColorStop(0.75, "rgb(62 230 255 / 0.16)");
    g.addColorStop(1, "rgb(62 230 255 / 0.5)");
    ctx.save();
    ctx.beginPath();
    ctx.rect(e.x, e.y, e.w, e.h);
    ctx.clip();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = g;
    ctx.fillRect(x - largura, e.y, largura, e.h);
    ctx.restore();
  }

  // ---- mira do teclado ----
  if (cena.mira) {
    const [cx, cy] = naTela(e, cena.mira);
    const cruz = () => {
      ctx.beginPath();
      ctx.moveTo(cx - 16, cy);
      ctx.lineTo(cx - 5, cy);
      ctx.moveTo(cx + 5, cy);
      ctx.lineTo(cx + 16, cy);
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx, cy - 5);
      ctx.moveTo(cx, cy + 5);
      ctx.lineTo(cx, cy + 16);
      ctx.stroke();
    };
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgb(0 0 0 / 0.7)";
    ctx.lineWidth = 4.5;
    cruz();
    ctx.strokeStyle = COR.vaga;
    ctx.lineWidth = 2;
    cruz();
    ctx.restore();
  }
  return e;
}

function marcaErro(ctx: CanvasRenderingContext2D, x: number, y: number, raio: number) {
  const b = raio * 0.4;
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(x, y, raio, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.strokeStyle = "rgb(0 0 0 / 0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - b, y - b);
  ctx.lineTo(x + b, y + b);
  ctx.moveTo(x + b, y - b);
  ctx.lineTo(x - b, y + b);
  ctx.strokeStyle = "#15191c";
  ctx.lineWidth = Math.max(1.4, raio / 4);
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

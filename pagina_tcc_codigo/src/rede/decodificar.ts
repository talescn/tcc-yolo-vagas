import type { ManifestoRede } from "./tipos";

// Mesma conta de tcc_yolo/anchors.py (decode_predictions e nms) e de eval.py
// (IoU entre vaga e carro), para o navegador decidir igual ao PyTorch.

/** Caixa [x1, y1, x2, y2]. */
export type Retangulo = [number, number, number, number];

export interface Deteccao {
  /** em frações da imagem (0 a 1), para desenhar em qualquer tamanho */
  caixa: Retangulo;
  /** objetividade x probabilidade de "carro" */
  score: number;
}

const sigmoide = (v: number) => 1 / (1 + Math.exp(-v));

/** IoU entre duas caixas, como box_iou de anchors.py. */
export function iou(a: Retangulo, b: Retangulo) {
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = w * h;
  return inter / Math.max(areaA + areaB - inter, 1e-9);
}

/**
 * Logits 18 x 26 x 26 (canal = âncora * 6 + [tx, ty, tw, th, obj, carro]) ->
 * caixas com score acima do limiar, depois do NMS. Caixas em pixels da entrada 416.
 */
export function decodificar(logits: Float32Array, m: ManifestoRede, limiar: number, limiarNms = 0.45): Deteccao[] {
  const S = m.grade;
  const SS = S * S;
  const A = m.ancoras.length;
  const candidatas: { caixa: Retangulo; score: number }[] = [];
  for (let a = 0; a < A; a++) {
    const canal = (k: number) => (a * 6 + k) * SS;
    const [aw, ah] = m.ancoras[a];
    for (let gy = 0; gy < S; gy++) {
      for (let gx = 0; gx < S; gx++) {
        const p = gy * S + gx;
        const score = sigmoide(logits[canal(4) + p]) * sigmoide(logits[canal(5) + p]);
        if (!(score > limiar)) continue;
        const cx = (sigmoide(logits[canal(0) + p]) + gx) * m.stride;
        const cy = (sigmoide(logits[canal(1) + p]) + gy) * m.stride;
        const w = Math.exp(Math.min(logits[canal(2) + p], 6)) * aw;
        const h = Math.exp(Math.min(logits[canal(3) + p], 6)) * ah;
        candidatas.push({ caixa: [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], score });
      }
    }
  }
  // NMS guloso: mantém a de maior score e descarta as que a cobrem com IoU > 0,45.
  candidatas.sort((p, q) => q.score - p.score);
  const mantidas: Deteccao[] = [];
  const lado = m.entrada;
  let resto = candidatas;
  while (resto.length) {
    const [melhor, ...outras] = resto;
    mantidas.push({ caixa: melhor.caixa.map((v) => v / lado) as Retangulo, score: melhor.score });
    resto = outras.filter((c) => iou(melhor.caixa, c.caixa) <= limiarNms);
  }
  return mantidas;
}

/** Para cada célula da grade, o maior score entre as 3 âncoras (o "mapa de calor" da rede). */
export function mapaDeCalor(logits: Float32Array, m: ManifestoRede): Float32Array {
  const SS = m.grade * m.grade;
  const mapa = new Float32Array(SS);
  for (let a = 0; a < m.ancoras.length; a++) {
    for (let p = 0; p < SS; p++) {
      const score = sigmoide(logits[(a * 6 + 4) * SS + p]) * sigmoide(logits[(a * 6 + 5) * SS + p]);
      if (score > mapa[p]) mapa[p] = score;
    }
  }
  return mapa;
}

/**
 * Estado de cada vaga (caixas em pixels da imagem original): ocupada se o maior
 * IoU com alguma detecção for pelo menos 0,30, como em eval.py.
 */
export function classificarVagas(vagas: Retangulo[], deteccoes: Deteccao[], largura: number, altura: number, limiarIou = 0.3) {
  const carros = deteccoes.map((d) => [d.caixa[0] * largura, d.caixa[1] * altura, d.caixa[2] * largura, d.caixa[3] * altura] as Retangulo);
  return vagas.map((v) => {
    let melhor = 0;
    for (const c of carros) melhor = Math.max(melhor, iou(v, c));
    return { iou: melhor, ocupada: melhor >= limiarIou };
  });
}

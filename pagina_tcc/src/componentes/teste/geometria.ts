import { iou, type Retangulo } from "@/rede";

// Geometria das vagas desenhadas na seção "Teste você mesmo". Uma vaga é um
// polígono (normalmente os 4 cantos) em pixels da mídia; para decidir se está
// ocupada, vale o retângulo que o envolve, como em eval.py.

export type Ponto = [number, number];
export type Poligono = Ponto[];

export const caixaDe = (p: Poligono): Retangulo => {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const [x, y] of p) {
    x1 = Math.min(x1, x);
    y1 = Math.min(y1, y);
    x2 = Math.max(x2, x);
    y2 = Math.max(y2, y);
  }
  return [x1, y1, x2, y2];
};

export const deRetangulo = ([x1, y1, x2, y2]: Retangulo): Poligono => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];

export const centro = (p: Poligono): Ponto => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

/** Área pela fórmula do laço (a mesma da fundamentação). */
export const area = (p: Poligono) =>
  Math.abs(p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0)) / 2;

/** Ponto dentro do polígono (raio horizontal). */
export function contem(p: Poligono, [x, y]: Ponto) {
  let dentro = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

export const mover = (p: Poligono, dx: number, dy: number): Poligono => p.map(([x, y]) => [x + dx, y + dy]);

export function girar(p: Poligono, angulo: number, em: Ponto = centro(p)): Poligono {
  const c = Math.cos(angulo);
  const s = Math.sin(angulo);
  return p.map(([x, y]) => {
    const dx = x - em[0];
    const dy = y - em[1];
    return [em[0] + dx * c - dy * s, em[1] + dx * s + dy * c];
  });
}

/** Mantém o polígono dentro da mídia. */
export const limitar = (p: Poligono, largura: number, altura: number): Poligono =>
  p.map(([x, y]) => [Math.min(largura, Math.max(0, x)), Math.min(altura, Math.max(0, y))]);

/** Ordem de leitura: de cima para baixo e da esquerda para a direita, em faixas. */
export function ordenar<T>(itens: T[], caixa: (t: T) => Retangulo): T[] {
  const alturas = itens.map((t) => caixa(t)[3] - caixa(t)[1]);
  const faixa = Math.max(1, alturas.sort((a, b) => a - b)[Math.floor(alturas.length / 2)] ?? 1);
  return [...itens].sort((a, b) => {
    const ca = caixa(a);
    const cb = caixa(b);
    const fa = Math.floor((ca[1] + ca[3]) / 2 / faixa);
    const fb = Math.floor((cb[1] + cb[3]) / 2 / faixa);
    return fa - fb || ca[0] - cb[0];
  });
}

const areaCaixa = (c: Retangulo) => Math.max(0, c[2] - c[0]) * Math.max(0, c[3] - c[1]);

/** Duas caixas disputam o mesmo lugar: IoU de 0,3 ou uma quase toda dentro da outra. */
export function sobrepoe(a: Retangulo, b: Retangulo) {
  if (iou(a, b) >= 0.3) return true;
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return (w * h) / Math.max(1e-9, Math.min(areaCaixa(a), areaCaixa(b))) >= 0.6;
}

/** Tira caixas com menos de 1/5 da área mediana: numa foto de estacionamento, não são vagas. */
export function semNanicos(caixas: Retangulo[]): Retangulo[] {
  if (caixas.length < 4) return caixas;
  const areas = caixas.map(areaCaixa).sort((a, b) => a - b);
  const mediana = areas[Math.floor(areas.length / 2)];
  return caixas.filter((c) => areaCaixa(c) >= mediana * 0.2);
}

/**
 * Junta as caixas de carro de vários quadros de um vídeo: onde a rede vê um carro
 * parado no mesmo lugar, provavelmente há uma vaga. Carros passando aparecem em
 * poucos quadros e ficam de fora.
 */
export class Agrupador {
  private grupos: { caixa: Retangulo; n: number }[] = [];
  quadros = 0;

  adicionar(caixas: Retangulo[]) {
    this.quadros++;
    for (const c of caixas) {
      let melhor = -1;
      let maior = 0.5;
      this.grupos.forEach((g, i) => {
        const v = iou(g.caixa, c);
        if (v >= maior) {
          maior = v;
          melhor = i;
        }
      });
      if (melhor < 0) this.grupos.push({ caixa: [...c] as Retangulo, n: 1 });
      else {
        const g = this.grupos[melhor];
        g.caixa = g.caixa.map((v, k) => (v * g.n + c[k]) / (g.n + 1)) as Retangulo;
        g.n++;
      }
    }
  }

  /**
   * Lugares vistos em pelo menos 8% dos quadros (e em 2 ou mais). Dos que se
   * sobrepõem, fica o visto mais vezes; caixas muito menores que o tamanho
   * típico (restos de detecções soltas) saem.
   */
  lugares(): Retangulo[] {
    const minimo = Math.max(2, Math.round(this.quadros * 0.08));
    const fortes = this.grupos.filter((g) => g.n >= minimo).sort((a, b) => b.n - a.n);
    const ficam: Retangulo[] = [];
    for (const g of fortes) if (!ficam.some((c) => sobrepoe(c, g.caixa))) ficam.push(g.caixa);
    return semNanicos(ficam);
  }

  limpar() {
    this.grupos = [];
    this.quadros = 0;
  }
}

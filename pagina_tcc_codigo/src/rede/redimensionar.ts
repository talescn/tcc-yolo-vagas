// Redução da foto para a entrada da rede, igual à do PIL (Image.resize com o
// filtro bicúbico padrão, a = -0,5), que é a usada em eval.py. Reproduz o
// algoritmo do Pillow (libImaging/Resample.c): filtro esticado pelo fator de
// redução (antialiasing), coeficientes em ponto fixo de 22 bits e uma passada
// horizontal seguida de uma vertical, com arredondamento para 8 bits entre elas.
// Sem DOM: roda também no Node, nos testes contra o PIL.

const BITS = 22;
const MEIO = 1 << (BITS - 1);

function bicubico(x: number) {
  const a = -0.5;
  if (x < 0) x = -x;
  if (x < 1) return ((a + 2) * x - (a + 3)) * x * x + 1;
  if (x < 2) return (((x - 5) * x + 8) * x - 4) * a;
  return 0;
}

interface Coeficientes {
  /** taps por saída */
  n: number;
  inicio: Int32Array;
  quantos: Int32Array;
  /** coeficientes em ponto fixo, n por saída */
  k: Int32Array;
}

const cache = new Map<string, Coeficientes>();

function coeficientes(entrada: number, saida: number): Coeficientes {
  const chave = `${entrada}>${saida}`;
  const pronto = cache.get(chave);
  if (pronto) return pronto;
  const escala = entrada / saida;
  const escalaFiltro = Math.max(1, escala);
  const suporte = 2 * escalaFiltro;
  const n = Math.ceil(suporte) * 2 + 1;
  const inicio = new Int32Array(saida);
  const quantos = new Int32Array(saida);
  const k = new Int32Array(saida * n);
  const pesos = new Float64Array(n);
  for (let xx = 0; xx < saida; xx++) {
    const centro = (xx + 0.5) * escala;
    // (int)(v + 0.5) do C: trunca em direção a zero
    const xmin = Math.max(0, Math.trunc(centro - suporte + 0.5));
    const xmax = Math.min(entrada, Math.trunc(centro + suporte + 0.5)) - xmin;
    let soma = 0;
    for (let x = 0; x < xmax; x++) {
      pesos[x] = bicubico((x + xmin - centro + 0.5) / escalaFiltro);
      soma += pesos[x];
    }
    for (let x = 0; x < xmax; x++) {
      const w = soma !== 0 ? pesos[x] / soma : pesos[x];
      k[xx * n + x] = w < 0 ? Math.trunc(-0.5 + w * (1 << BITS)) : Math.trunc(0.5 + w * (1 << BITS));
    }
    inicio[xx] = xmin;
    quantos[xx] = xmax;
  }
  const c = { n, inicio, quantos, k };
  cache.set(chave, c);
  return c;
}

const corta8 = (v: number) => {
  const r = v >> BITS;
  return r < 0 ? 0 : r > 255 ? 255 : r;
};

/**
 * RGBA (como vem de getImageData) de W x H -> entrada da rede: 3 x lado x lado,
 * em float de 0 a 1, ordem [canal][linha][coluna].
 */
export function redimensionarComoPIL(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number, lado = 416): Float32Array {
  const ch = coeficientes(W, lado);
  const cv = coeficientes(H, lado);
  // passada horizontal: H x lado, RGB em 8 bits
  const meio = new Uint8Array(H * lado * 3);
  for (let y = 0; y < H; y++) {
    const linha = y * W * 4;
    for (let xx = 0; xx < lado; xx++) {
      const x0 = ch.inicio[xx];
      const nk = ch.quantos[xx];
      const base = xx * ch.n;
      let r = MEIO;
      let g = MEIO;
      let b = MEIO;
      for (let t = 0; t < nk; t++) {
        const p = linha + (x0 + t) * 4;
        const w = ch.k[base + t];
        r += rgba[p] * w;
        g += rgba[p + 1] * w;
        b += rgba[p + 2] * w;
      }
      const o = (y * lado + xx) * 3;
      meio[o] = corta8(r);
      meio[o + 1] = corta8(g);
      meio[o + 2] = corta8(b);
    }
  }
  // passada vertical, direto para float em [canal][linha][coluna]
  const n = lado * lado;
  const saida = new Float32Array(3 * n);
  for (let yy = 0; yy < lado; yy++) {
    const y0 = cv.inicio[yy];
    const nk = cv.quantos[yy];
    const base = yy * cv.n;
    for (let x = 0; x < lado; x++) {
      let r = MEIO;
      let g = MEIO;
      let b = MEIO;
      for (let t = 0; t < nk; t++) {
        const p = ((y0 + t) * lado + x) * 3;
        const w = cv.k[base + t];
        r += meio[p] * w;
        g += meio[p + 1] * w;
        b += meio[p + 2] * w;
      }
      const i = yy * lado + x;
      saida[i] = corta8(r) / 255;
      saida[n + i] = corta8(g) / 255;
      saida[2 * n + i] = corta8(b) / 255;
    }
  }
  return saida;
}

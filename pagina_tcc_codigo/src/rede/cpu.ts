import type { Rede } from "./tipos";

// A rede inteira em JavaScript puro, para quando o navegador não tem WebGPU.
// Roda num Web Worker (trabalhador-cpu.ts) e também no Node, nos testes que
// comparam a saída com a do PyTorch.
//
// Cada canal fica guardado com uma moldura de zeros de 1 pixel: plano de
// (H + 2) x (W + 2). Assim, cada toque do filtro 3 x 3 vira um deslocamento fixo
// no vetor e a convolução inteira de um canal é um único laço, sem testar borda.

interface Tensor {
  dados: Float32Array;
  C: number;
  H: number;
  W: number;
}

const passo = (t: { W: number }) => t.W + 2;
const plano = (t: { H: number; W: number }) => (t.H + 2) * (t.W + 2);

/** Zera a moldura (colunas 0 e W + 1) que o laço contínuo sujou. */
function limparMoldura(t: Tensor) {
  const P = passo(t);
  for (let c = 0; c < t.C; c++) {
    const base = c * plano(t);
    for (let lin = 1; lin <= t.H; lin++) {
      t.dados[base + lin * P] = 0;
      t.dados[base + lin * P + P - 1] = 0;
    }
  }
}

function convolucao(x: Tensor, w: Float32Array, b: Float32Array, O: number, K: number, leaky: boolean): Tensor {
  const { C, H, W } = x;
  const P = passo(x);
  const N = plano(x);
  const y: Tensor = { dados: new Float32Array(O * N), C: O, H, W };
  const ent = x.dados;
  const sai = y.dados;
  // posições internas, em ordem: da linha 1, coluna 1 até a linha H, coluna W
  const ini = P + 1;
  const fim = H * P + W + 1;
  for (let o = 0; o < O; o++) {
    const base = o * N;
    sai.fill(b[o], base + ini, base + fim);
    if (K === 3) {
      for (let c = 0; c < C; c++) {
        const k = (o * C + c) * 9;
        const w0 = w[k], w1 = w[k + 1], w2 = w[k + 2], w3 = w[k + 3], w4 = w[k + 4];
        const w5 = w[k + 5], w6 = w[k + 6], w7 = w[k + 7], w8 = w[k + 8];
        const d = c * N - base;
        for (let q = base + ini; q < base + fim; q++) {
          const j = q + d;
          sai[q] +=
            w0 * ent[j - P - 1] + w1 * ent[j - P] + w2 * ent[j - P + 1] +
            w3 * ent[j - 1] + w4 * ent[j] + w5 * ent[j + 1] +
            w6 * ent[j + P - 1] + w7 * ent[j + P] + w8 * ent[j + P + 1];
        }
      }
    } else {
      // 1 x 1: quatro canais de entrada por passada
      let c = 0;
      for (; c + 4 <= C; c += 4) {
        const k = o * C + c;
        const w0 = w[k], w1 = w[k + 1], w2 = w[k + 2], w3 = w[k + 3];
        const d0 = c * N - base, d1 = d0 + N, d2 = d1 + N, d3 = d2 + N;
        for (let q = base + ini; q < base + fim; q++) {
          sai[q] += w0 * ent[q + d0] + w1 * ent[q + d1] + w2 * ent[q + d2] + w3 * ent[q + d3];
        }
      }
      for (; c < C; c++) {
        const w0 = w[o * C + c];
        const d0 = c * N - base;
        for (let q = base + ini; q < base + fim; q++) sai[q] += w0 * ent[q + d0];
      }
    }
    if (leaky) {
      for (let q = base + ini; q < base + fim; q++) if (sai[q] < 0) sai[q] *= 0.1;
    }
  }
  limparMoldura(y);
  return y;
}

function maxPool(x: Tensor): Tensor {
  const y: Tensor = { dados: new Float32Array(0), C: x.C, H: x.H >> 1, W: x.W >> 1 };
  y.dados = new Float32Array(y.C * plano(y));
  const P = passo(x);
  const Q = passo(y);
  for (let c = 0; c < x.C; c++) {
    const bx = c * plano(x);
    const by = c * plano(y);
    for (let lin = 0; lin < y.H; lin++) {
      const a = bx + (2 * lin + 1) * P + 1;
      const b = a + P;
      const s = by + (lin + 1) * Q + 1;
      for (let col = 0; col < y.W; col++) {
        const i = 2 * col;
        y.dados[s + col] = Math.max(x.dados[a + i], x.dados[a + i + 1], x.dados[b + i], x.dados[b + i + 1]);
      }
    }
  }
  return y;
}

/** entrada: 3 x 416 x 416 em [0, 1]. Devolve os logits 18 x 26 x 26 (sem moldura). */
export function rodarCpu(rede: Rede, entrada: Float32Array): Float32Array {
  const lado = rede.manifesto.entrada;
  let x: Tensor = { dados: new Float32Array(3 * (lado + 2) * (lado + 2)), C: 3, H: lado, W: lado };
  for (let c = 0; c < 3; c++) {
    for (let lin = 0; lin < lado; lin++) {
      x.dados.set(entrada.subarray((c * lado + lin) * lado, (c * lado + lin + 1) * lado), c * plano(x) + (lin + 1) * passo(x) + 1);
    }
  }
  rede.manifesto.camadas.forEach((c, i) => {
    x = convolucao(x, rede.pesos[i].w, rede.pesos[i].b, c.sai, c.k, c.leaky);
    if (c.pool) x = maxPool(x);
  });
  // tira a moldura
  const saida = new Float32Array(x.C * x.H * x.W);
  for (let c = 0; c < x.C; c++) {
    for (let lin = 0; lin < x.H; lin++) {
      const de = c * plano(x) + (lin + 1) * passo(x) + 1;
      saida.set(x.dados.subarray(de, de + x.W), (c * x.H + lin) * x.W);
    }
  }
  return saida;
}

// Confere o motor em JavaScript da página contra o PyTorch, nas 3 fotos de exemplo:
//   python pagina_tcc_codigo/scripts/exportar_rede.py --vetores <pasta>
//   node --experimental-strip-types pagina_tcc_codigo/scripts/testar_rede.ts <pasta>
// Espera: redução para 416 x 416 idêntica à do PIL e as mesmas decisões de vaga.
// (O motor WebGPU se confere no navegador contra este, com os mesmos vetores.)
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { rodarCpu } from "../src/rede/cpu.ts";
import { classificarVagas, decodificar, iou, type Retangulo } from "../src/rede/decodificar.ts";
import { montarRede } from "../src/rede/pesos.ts";
import { redimensionarComoPIL } from "../src/rede/redimensionar.ts";
import type { ManifestoRede, Rede } from "../src/rede/tipos.ts";

const pasta = process.argv[2];
if (!pasta) throw new Error("uso: testar_rede.ts <pasta dos vetores>");

let rede: Rede | undefined;
(globalThis as { __tccRecurso?: unknown }).__tccRecurso = (_: string, manifesto: ManifestoRede, b64: string) => {
  rede = montarRede(manifesto, b64);
};
new Function(readFileSync(new URL("../public/modelo/rede.js", import.meta.url), "utf8"))();
if (!rede) throw new Error("public/modelo/rede.js não registrou a rede");

const ler = (nome: string) => readFileSync(join(pasta, nome));
const f32 = (nome: string) => {
  const b = ler(nome);
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
};

let falhas = 0;
for (const ex of ["sol", "nublado", "chuva"]) {
  const esperado = JSON.parse(ler(`deteccoes_${ex}.json`).toString());
  const { W, H } = esperado;

  // 1. redução para 416 x 416
  const rgb = ler(`rgb_${ex}.bin`);
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) rgba.set([rgb[3 * i], rgb[3 * i + 1], rgb[3 * i + 2], 255], 4 * i);
  const entrada = redimensionarComoPIL(rgba, W, H);
  const pil = ler(`pil416_${ex}.bin`);
  const n = 416 * 416;
  let difPixels = 0;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) if (Math.round(entrada[c * n + i] * 255) !== pil[3 * i + c]) difPixels++;

  // 2. rede e decisões de vaga
  const t0 = performance.now();
  const logits = rodarCpu(rede, entrada);
  const ms = performance.now() - t0;
  const ref = f32(`saida_${ex}.bin`);
  let difLogit = 0;
  for (let i = 0; i < ref.length; i++) difLogit = Math.max(difLogit, Math.abs(logits[i] - ref[i]));
  const dets = decodificar(logits, rede.manifesto, 0.3);
  const caixas = dets.map((d) => [d.caixa[0] * W, d.caixa[1] * H, d.caixa[2] * W, d.caixa[3] * H] as Retangulo);
  const pior = Math.min(...esperado.caixas.map((c: Retangulo) => Math.max(0, ...caixas.map((d) => iou(c, d)))));
  const decisoes = classificarVagas(esperado.vagas, dets, W, H).map((v) => Number(v.ocupada));
  const iguais = decisoes.filter((d, i) => d === esperado.decisoes[i]).length;

  const ok = difPixels === 0 && dets.length === esperado.caixas.length && iguais === decisoes.length;
  if (!ok) falhas++;
  console.log(
    `${ok ? "ok  " : "FALHA"} ${ex}: pixels diferentes do PIL ${difPixels} | carros ${dets.length} x ${esperado.caixas.length}` +
      ` | pior IoU de par ${pior.toFixed(3)} | máx |dif| logits ${difLogit.toExponential(1)}` +
      ` | decisões iguais ${iguais}/${decisoes.length} | ${ms.toFixed(0)} ms`,
  );
}
process.exit(falhas ? 1 : 0);

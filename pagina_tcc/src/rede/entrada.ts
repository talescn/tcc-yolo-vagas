import { redimensionarComoPIL } from "./redimensionar";

// A foto (ou o quadro do vídeo) vira a entrada da rede como no eval.py:
// redimensionada para 416 x 416 sem manter a proporção, pelo mesmo bicúbico do
// PIL, em RGB de 0 a 1 e ordem [canal][linha][coluna].

/** Fotos maiores que isso são antes reduzidas pelo navegador, só para não pesar. */
const LADO_MAXIMO = 2600;

let tela: HTMLCanvasElement | null = null;

/** Contexto 2D para ler pixels com frequência (fica na memória, sem ida e volta à placa de vídeo). */
export function contextoDeLeitura(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D indisponível");
  return ctx;
}

/**
 * `fonte` com `largura` x `altura` pixels. Um canvas criado com
 * contextoDeLeitura() é lido direto; o resto é desenhado num canvas antes.
 */
export function prepararEntrada(fonte: CanvasImageSource, largura: number, altura: number, lado = 416): Float32Array {
  const escala = Math.min(1, LADO_MAXIMO / Math.max(largura, altura));
  const w = Math.max(1, Math.round(largura * escala));
  const h = Math.max(1, Math.round(altura * escala));
  let ctx: CanvasRenderingContext2D;
  if (fonte instanceof HTMLCanvasElement && fonte.width === w && fonte.height === h) {
    ctx = contextoDeLeitura(fonte);
  } else {
    tela ??= document.createElement("canvas");
    if (tela.width !== w || tela.height !== h) {
      tela.width = w;
      tela.height = h;
    }
    ctx = contextoDeLeitura(tela);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(fonte, 0, 0, w, h);
  }
  return redimensionarComoPIL(ctx.getImageData(0, 0, w, h).data, w, h, lado);
}

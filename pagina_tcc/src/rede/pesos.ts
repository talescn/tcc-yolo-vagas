import type { ManifestoRede, PesosCamada, Rede } from "./tipos";

// Converte o conteúdo de public/modelo/rede.js (manifesto + float16 em base64)
// nos filtros em float32 de cada camada. Sem DOM: roda também no Node.

export function deBase64(texto: string): Uint8Array {
  const nativo = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array }).fromBase64;
  if (nativo) return nativo(texto);
  const binario = atob(texto);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

/** float16 (IEEE 754, little-endian) -> float32. */
function meiaParaSimples(meias: Uint16Array): Float32Array {
  const saida = new Float32Array(meias.length);
  const bits = new Uint32Array(saida.buffer);
  for (let i = 0; i < meias.length; i++) {
    const h = meias[i];
    const sinal = (h & 0x8000) << 16;
    const exp = (h >> 10) & 0x1f;
    const mant = h & 0x3ff;
    if (exp === 0) {
      // zero ou subnormal: mant * 2^-24
      saida[i] = (sinal ? -1 : 1) * mant * 2 ** -24;
    } else if (exp === 31) {
      bits[i] = sinal | 0x7f800000 | (mant << 13);
    } else {
      bits[i] = sinal | ((exp + 112) << 23) | (mant << 13);
    }
  }
  return saida;
}

export function montarRede(manifesto: ManifestoRede, base64: string): Rede {
  const bytes = deBase64(base64);
  const valores = meiaParaSimples(new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2));
  if (valores.length !== manifesto.valores) throw new Error("Pesos da rede incompletos");
  const pesos: PesosCamada[] = [];
  let pos = 0;
  for (const c of manifesto.camadas) {
    const nW = c.sai * c.ent * c.k * c.k;
    pesos.push({ w: valores.subarray(pos, pos + nW), b: valores.subarray(pos + nW, pos + nW + c.sai) });
    pos += nW + c.sai;
  }
  return { manifesto, pesos };
}

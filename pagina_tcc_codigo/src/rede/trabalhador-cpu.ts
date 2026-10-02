import { rodarCpu } from "./cpu";
import { montarRede } from "./pesos";
import type { ManifestoRede, Rede } from "./tipos";

// Web Worker do motor em JavaScript: a rede leva uns 2 s por foto no
// processador, e aqui ela não trava a página enquanto isso.

type Pedido = { tipo: "pesos"; manifesto: ManifestoRede; base64: string } | { tipo: "rodar"; id: number; entrada: Float32Array };

let rede: Rede | null = null;

self.onmessage = (e: MessageEvent<Pedido>) => {
  const m = e.data;
  if (m.tipo === "pesos") {
    rede = montarRede(m.manifesto, m.base64);
    self.postMessage({ tipo: "pronto" });
    return;
  }
  if (!rede) return;
  const t0 = performance.now();
  const logits = rodarCpu(rede, m.entrada);
  self.postMessage({ tipo: "resultado", id: m.id, logits, ms: performance.now() - t0 }, { transfer: [logits.buffer] });
};

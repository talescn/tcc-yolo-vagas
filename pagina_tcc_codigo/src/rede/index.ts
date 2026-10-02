import { rodarCpu } from "./cpu";
import { montarRede } from "./pesos";
export { deBase64 } from "./pesos";
import TrabalhadorCpu from "./trabalhador-cpu?worker&inline";
import type { Inferencia, ManifestoRede, Motor } from "./tipos";
import { criarMotorWebGPU } from "./webgpu";

export type { Deteccao, Retangulo } from "./decodificar";
export { classificarVagas, decodificar, iou, mapaDeCalor } from "./decodificar";
export type { ManifestoRede, Motor } from "./tipos";

declare global {
  interface Window {
    __tccRecurso?: (nome: string, ...dados: unknown[]) => void;
  }
}

const esperando = new Map<string, (dados: unknown[]) => void>();
const carregando = new Map<string, Promise<unknown[]>>();

/**
 * Carrega um arquivo de public/ que se registra chamando __tccRecurso(nome, ...).
 * É um <script src>, e não fetch, porque assim funciona também com a página
 * aberta direto do disco (file://), onde o fetch de arquivos locais é bloqueado.
 */
export function carregarRecurso(nome: string, caminho: string): Promise<unknown[]> {
  const pronto = carregando.get(nome);
  if (pronto) return pronto;
  window.__tccRecurso ??= (n, ...dados) => {
    esperando.get(n)?.(dados);
    esperando.delete(n);
  };
  const promessa = new Promise<unknown[]>((resolve, reject) => {
    esperando.set(nome, resolve);
    const s = document.createElement("script");
    s.src = caminho;
    const falhar = () => {
      s.remove();
      if (!esperando.has(nome)) return;
      esperando.delete(nome);
      carregando.delete(nome);
      reject(new Error(`Não foi possível carregar ${caminho}`));
    };
    s.onload = falhar; // se o arquivo carregou, já chamou __tccRecurso; senão, é erro
    s.onerror = falhar;
    document.head.append(s);
  });
  carregando.set(nome, promessa);
  return promessa;
}

export async function carregarPesos() {
  const [manifesto, base64] = (await carregarRecurso("rede", "modelo/rede.js")) as [ManifestoRede, string];
  return { manifesto, base64 };
}

export const temWebGPU = () => typeof navigator !== "undefined" && "gpu" in navigator;

function criarMotorCpu(manifesto: ManifestoRede, base64: string): Promise<Motor> {
  const trabalhador = new TrabalhadorCpu();
  const pendentes = new Map<number, { resolve: (r: Inferencia) => void; reject: (e: Error) => void }>();
  let id = 0;
  const motor: Motor = {
    tipo: "cpu",
    rodar(entrada) {
      const n = ++id;
      return new Promise((resolve, reject) => {
        pendentes.set(n, { resolve, reject });
        trabalhador.postMessage({ tipo: "rodar", id: n, entrada }, [entrada.buffer]);
      });
    },
    destruir() {
      trabalhador.terminate();
      for (const p of pendentes.values()) p.reject(new Error("Motor encerrado"));
      pendentes.clear();
    },
  };
  return new Promise((resolve, reject) => {
    trabalhador.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.tipo === "pronto") resolve(motor);
      if (m.tipo === "resultado") {
        pendentes.get(m.id)?.resolve({ logits: m.logits, ms: m.ms });
        pendentes.delete(m.id);
      }
    };
    trabalhador.onerror = (e) => {
      const erro = new Error(e.message || "Falha no motor da CPU");
      reject(erro);
      for (const p of pendentes.values()) p.reject(erro);
      pendentes.clear();
    };
    trabalhador.postMessage({ tipo: "pesos", manifesto, base64 });
  });
}

/**
 * Sem Web Worker (política de segurança que bloqueia workers de blob/data): a
 * mesma conta roda na própria página, travando a tela durante cada quadro.
 */
function criarMotorCpuNaPagina(manifesto: ManifestoRede, base64: string): Motor {
  const rede = montarRede(manifesto, base64);
  return {
    tipo: "cpu",
    async rodar(entrada) {
      await new Promise((ok) => setTimeout(ok, 0)); // deixa a tela mostrar o "Procurando carros…" antes
      const t0 = performance.now();
      const logits = rodarCpu(rede, entrada);
      return { logits, ms: performance.now() - t0 };
    },
    destruir() {},
  };
}

/** Placa de vídeo (WebGPU) quando dá; senão, o processador. */
export async function criarMotor(preferencia: Motor["tipo"] = "gpu"): Promise<{ motor: Motor; manifesto: ManifestoRede }> {
  const { manifesto, base64 } = await carregarPesos();
  if (preferencia === "gpu" && temWebGPU()) {
    try {
      return { motor: await criarMotorWebGPU(montarRede(manifesto, base64)), manifesto };
    } catch {
      // sem adaptador ou sem memória: cai para o processador
    }
  }
  try {
    return { motor: await criarMotorCpu(manifesto, base64), manifesto };
  } catch {
    return { motor: criarMotorCpuNaPagina(manifesto, base64), manifesto };
  }
}

import type { Poligono } from "@/componentes/teste/geometria";

// Cadastro das câmeras de um estacionamento. Fica no navegador de quem usa
// (localStorage); se o navegador não deixar guardar, vale só enquanto a página
// estiver aberta. Arquivos enviados não podem ser guardados: câmeras que usam
// um arquivo somem ao recarregar a página.

export type FonteCamera =
  | { tipo: "link"; url: string }
  | { tipo: "exemplo"; exemplo: string }
  | { tipo: "arquivo"; item: string }
  | { tipo: "aparelho" };

export interface Camera {
  id: string;
  nome: string;
  /** onde fica: setor, bloco, andar */
  local: string;
  fonte: FonteCamera;
  /** vagas marcadas na imagem de um link (nos arquivos, ficam no próprio arquivo) */
  vagas?: Poligono[];
}

export interface Estacionamento {
  nome: string;
  cameras: Camera[];
}

const CHAVE = "monitor-vagas:estacionamento:v1";

export const ESTACIONAMENTO_INICIAL: Estacionamento = {
  nome: "Estacionamento UFPR (demonstração)",
  cameras: [
    { id: "cam-1", nome: "Câmera 01", local: "Pátio · manhã de sol", fonte: { tipo: "exemplo", exemplo: "sol" } },
    { id: "cam-2", nome: "Câmera 02", local: "Pátio · tempo nublado", fonte: { tipo: "exemplo", exemplo: "nublado" } },
    { id: "cam-3", nome: "Câmera 03", local: "Pátio · chuva", fonte: { tipo: "exemplo", exemplo: "chuva" } },
    { id: "cam-4", nome: "Câmera 04", local: "Portaria", fonte: { tipo: "link", url: "rtsp://192.168.0.20:554/stream1" } },
  ],
};

export function carregarEstacionamento(): Estacionamento {
  try {
    const texto = localStorage.getItem(CHAVE);
    if (!texto) return ESTACIONAMENTO_INICIAL;
    const e = JSON.parse(texto) as Estacionamento;
    if (typeof e?.nome !== "string" || !Array.isArray(e.cameras)) return ESTACIONAMENTO_INICIAL;
    return { nome: e.nome, cameras: e.cameras.filter((c) => c?.fonte && c.fonte.tipo !== "arquivo") };
  } catch {
    return ESTACIONAMENTO_INICIAL;
  }
}

export function salvarEstacionamento(e: Estacionamento) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ nome: e.nome, cameras: e.cameras.filter((c) => c.fonte.tipo !== "arquivo") }));
  } catch {
    /* sem armazenamento: o cadastro vale só nesta visita */
  }
}

let contador = 0;
export const novoId = () => `cam-${Date.now().toString(36)}-${++contador}`;

/** "rtsp://usuario:senha@host:554/x" -> "rtsp://host:554/x" (não mostra a senha na tela). */
export function linkSemSenha(url: string) {
  return url.replace(/\/\/[^/@]*@/, "//");
}

const NOME_EXEMPLO: Record<string, string> = { sol: "sol", nublado: "nublado", chuva: "chuva", dia: "dia inteiro" };

export function descreverFonte(f: FonteCamera, nomeDoArquivo?: (id: string) => string | undefined): string {
  switch (f.tipo) {
    case "link":
      return linkSemSenha(f.url);
    case "exemplo":
      return `Exemplo UFPR05 (${NOME_EXEMPLO[f.exemplo] ?? f.exemplo})`;
    case "arquivo":
      return `Arquivo: ${nomeDoArquivo?.(f.item) ?? "não está mais aberto"}`;
    case "aparelho":
      return "Câmera deste aparelho";
  }
}

export const NOME_TIPO: Record<FonteCamera["tipo"], string> = {
  link: "Link (câmera IP)",
  exemplo: "Exemplo UFPR05",
  arquivo: "Arquivo enviado",
  aparelho: "Câmera deste aparelho",
};

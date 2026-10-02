// Salvar um arquivo gerado pela página. Dentro do Artifact do claude.ai, pela
// capacidade `downloads` (quem vê confirma o nome e o tamanho); fora dele
// (arquivo local ou servidor comum), por um link de download.

interface Downloads {
  save(pedido: { filename: string; data: Blob }): Promise<{ status: "saved" | "delivered" }>;
}

declare global {
  interface Window {
    /** só existe dentro do visualizador de Artifacts do claude.ai */
    claude?: { use(nome: "downloads"): Promise<Downloads | null> };
  }
}

export type Salvar = (nome: string, dados: Blob) => Promise<void>;

function baixarComLink(nome: string, dados: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(dados);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return Promise.resolve();
}

let forma: Promise<Salvar | null> | null = null;

/** Como salvar nesta visualização; `null` quando não dá (o botão deve sumir). */
export function formaDeSalvar(): Promise<Salvar | null> {
  forma ??= (async () => {
    const claude = window.claude;
    if (!claude?.use) return baixarComLink;
    const downloads = await claude.use("downloads").catch(() => null);
    if (!downloads) return null;
    return async (nome: string, dados: Blob) => {
      await downloads.save({ filename: nome, data: dados });
    };
  })();
  return forma;
}

/** Recusa da pessoa não é erro: só os outros códigos merecem aviso. */
export function foiRecusado(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "declined";
}

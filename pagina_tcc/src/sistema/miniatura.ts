// Miniatura (JPEG em data URL) de um vídeo escolhido pela pessoa, para a lista
// "Meus arquivos". Se o navegador não conseguir abrir o vídeo, devolve null.

function esperar(v: HTMLVideoElement, evento: string, ms: number) {
  return new Promise<void>((resolve, reject) => {
    const ok = () => {
      clearTimeout(id);
      v.removeEventListener(evento, ok);
      resolve();
    };
    const id = setTimeout(() => {
      v.removeEventListener(evento, ok);
      reject(new Error("tempo esgotado"));
    }, ms);
    v.addEventListener(evento, ok);
  });
}

/** Um quadro do vídeo (perto de 1 s ou de 1/3 da duração), num canvas. `lado` limita o maior lado. */
export async function quadroDeVideo(arquivo: File, lado = Infinity): Promise<HTMLCanvasElement | null> {
  const url = URL.createObjectURL(arquivo);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  try {
    const carregou = esperar(v, "loadeddata", 8000);
    v.src = url;
    await carregou;
    const buscou = esperar(v, "seeked", 8000);
    v.currentTime = Math.min(1, (v.duration || 0) / 3);
    await buscou;
    const escala = Math.min(1, lado / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * escala);
    c.height = Math.round(v.videoHeight * escala);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    return c;
  } catch {
    return null;
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}

export async function miniaturaDeVideo(arquivo: File, lado = 320): Promise<string | null> {
  const c = await quadroDeVideo(arquivo, lado);
  return c ? c.toDataURL("image/jpeg", 0.75) : null;
}

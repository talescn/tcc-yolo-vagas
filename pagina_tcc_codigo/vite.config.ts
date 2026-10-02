import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const raiz = path.dirname(fileURLToPath(import.meta.url));

// O build gera um único index.html (JS, CSS e fonte embutidos) em ../pagina_tcc,
// que abre direto no navegador, sem servidor. As fotos vêm de public/img e são
// copiadas para ../pagina_tcc/img.
// Não troque emptyOutDir para true: a pasta de saída fica fora deste projeto.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: { "@": path.resolve(raiz, "src") },
  },
  build: {
    outDir: path.resolve(raiz, "../pagina_tcc"),
    emptyOutDir: false,
  },
});

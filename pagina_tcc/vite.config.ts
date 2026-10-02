import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const raiz = path.dirname(fileURLToPath(import.meta.url));

// O build gera um único index.html (JS, CSS e fonte embutidos) em ./site,
// que abre direto no navegador, sem servidor. As fotos vêm de public/img e são
// copiadas para ./site/img.
// A pasta site/ é versionada (abre sem Node); o build só sobrescreve os arquivos dela.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: { "@": path.resolve(raiz, "src") },
  },
  build: {
    outDir: path.resolve(raiz, "site"),
    emptyOutDir: false,
  },
});

import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const raiz = path.dirname(fileURLToPath(import.meta.url));

// Segundo site: só a interface do sistema, como o usuário final a veria.
// Usa a mesma rede, os mesmos exemplos e os mesmos componentes da página da
// apresentação (src/), mas tem a própria entrada (sistema/index.html) e o
// próprio build: um único index.html em ./sistema_site, mais a cópia de public/.
export default defineConfig({
  root: path.resolve(raiz, "sistema"),
  base: "./",
  publicDir: path.resolve(raiz, "public"),
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: { "@": path.resolve(raiz, "src") },
  },
  server: { fs: { allow: [raiz] } },
  build: {
    outDir: path.resolve(raiz, "sistema_site"),
    emptyOutDir: false,
  },
});

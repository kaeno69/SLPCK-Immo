import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // Chemins relatifs : fonctionne sur GitHub Pages quel que soit le nom du dépôt
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@laeti/core": r("../../packages/core/src/index.ts"),
      "@laeti/ui/styles.css": r("../../packages/ui/src/styles.css"),
      "@laeti/ui": r("../../packages/ui/src/index.ts"),
    },
  },
  define: {
    "import.meta.env.VITE_APP_VERSION": JSON.stringify(new Date().toISOString().slice(0, 16).replace("T", " ")),
  },
});

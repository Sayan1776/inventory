import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const dbPort = process.env.ANIVAULT_DB_PORT || "3001";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "./src"),
    },
  },
  server: {
    port: Number(process.env.PORT || 5173),
    watch: {
      ignored: ["**/db.json*", "**/db.seed.json", "**/server/**"],
    },
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${dbPort}`,
        changeOrigin: true,
      },
    },
  },
});

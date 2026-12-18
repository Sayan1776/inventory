import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const dbPort = process.env.ANIVAULT_DB_PORT || "3001";

function stripBrowserProxyHeaders(proxyReq: { removeHeader: (name: string) => void; setHeader: (name: string, value: string) => void }) {
  proxyReq.removeHeader("origin");
  proxyReq.removeHeader("referer");
  proxyReq.removeHeader("cookie");
  proxyReq.removeHeader("via");
  proxyReq.removeHeader("x-forwarded-for");
  proxyReq.removeHeader("x-forwarded-host");
  proxyReq.removeHeader("x-forwarded-proto");
  proxyReq.removeHeader("sec-fetch-dest");
  proxyReq.removeHeader("sec-fetch-mode");
  proxyReq.removeHeader("sec-fetch-site");
  proxyReq.setHeader("user-agent", "AniVault/2.0 (desktop-local)");
}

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
      "/mangadex-api": {
        target: "https://api.mangadex.org",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/mangadex-api/, ""),
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => {
            stripBrowserProxyHeaders(proxyReq);
            proxyReq.setHeader("accept", "application/json");
          });
        },
      },
      "/mangadex-covers": {
        target: "https://uploads.mangadex.org",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/mangadex-covers/, "/covers"),
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => {
            stripBrowserProxyHeaders(proxyReq);
          });
        },
      },
    },
  },
});

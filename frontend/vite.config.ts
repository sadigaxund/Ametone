import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const backend = "http://127.0.0.1:8000";
const proxied = [
  "/config", "/search", "/yt-search", "/cache-status", "/progress", "/stream",
  "/save", "/upload", "/download-file", "/silence-info", "/library",
  "/playlists", "/facets", "/suggestions", "/cache", "/cache-plan",
  "/preview-cache", "/sw.js", "/info",
];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    proxy: Object.fromEntries(
      proxied.map((p) => [p, { target: backend, changeOrigin: false }]),
    ),
  },
});

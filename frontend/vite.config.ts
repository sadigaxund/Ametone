import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// AMETONE_BACKEND_URL points the dev proxy at another backend (default the usual :8000).
const backend = process.env.AMETONE_BACKEND_URL || "http://127.0.0.1:8000";
const proxied = [
  "/config", "/search", "/yt-search", "/cache-status", "/progress", "/preview",
  "/save", "/upload", "/download-file", "/silence-info", "/library",
  "/playlists", "/facets", "/suggestions", "/cache", "/cache-plan",
  "/stats", "/playback", "/settings", "/remote", "/fx-presets",
  "/sw.js", "/info", // "/preview" also covers /preview-cache (prefix match)
  "/auth", "/shares", "/share/", "/plugins", "/source-search", "/pins",
  // Every backend route must be listed: a missing one gets the app's index.html instead of JSON.
];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    proxy: Object.fromEntries(
      proxied.map((p) => [p, { target: backend, changeOrigin: false }]),
    ),
  },
});

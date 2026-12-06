import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

// Ametone's one version (pyproject.toml), baked in for builds without a server to ask (the phone's own library).
// AMETONE_VERSION overrides; a build without the repo beside it (it may not have pyproject.toml) says "dev".
const readVersion = () => {
  try {
    return /^version\s*=\s*"([^"]+)"/m.exec(readFileSync(new URL("../pyproject.toml", import.meta.url), "utf8"))?.[1];
  } catch {
    return undefined;
  }
};
const version = process.env.AMETONE_VERSION || readVersion() || "dev";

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
  define: { __AMETONE_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    proxy: Object.fromEntries(
      proxied.map((p) => [p, { target: backend, changeOrigin: false }]),
    ),
  },
});

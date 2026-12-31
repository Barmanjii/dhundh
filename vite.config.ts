import { defineConfig } from "vite";

// Relative paths, so the built page works from any folder on any host.
export default defineConfig({
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
});

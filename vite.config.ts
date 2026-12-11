import { defineConfig } from "vite";

// Relative base so the build works at any GitHub Pages path (or a future app wrapper).
export default defineConfig({
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? "dev"),
  },
  build: { target: "es2022", sourcemap: true },
});

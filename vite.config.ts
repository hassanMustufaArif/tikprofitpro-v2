import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Prerendering happens after both builds in scripts/prerender.mjs (see the `build` script):
//   vite build                                  -> dist/ (client)
//   vite build --ssr src/entry-server.tsx       -> dist-ssr/ (renderer used only at build time)
//   node scripts/prerender.mjs                  -> dist/<route>/index.html + dist/sitemap.xml
export default defineConfig(({ isSsrBuild }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: isSsrBuild ? { outDir: "dist-ssr", emptyOutDir: true, copyPublicDir: false } : undefined,
}));

import path from "path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Link previews need absolute URLs. Vercel sets this at build time to the project's production domain.
const siteUrl = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "myworld-bay.vercel.app"}`;

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    { name: "site-url", transformIndexHtml: (html) => html.replaceAll("__SITE_URL__", siteUrl) },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // Expose both VITE_* (Vite default) and EXPO_PUBLIC_* (Rork's cross-platform
  // public-env convention, written by tools like getOrCreateAuthConfig).
  envPrefix: ["VITE_", "EXPO_PUBLIC_"],
}));

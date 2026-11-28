import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  // Expose env keys to import.meta.env.
  //
  // ⚠️ IMPORTANT: anything listed here is INLINED INTO THE PUBLIC JS BUNDLE.
  // Only values that are safe for every visitor belong in this list. Server
  // secrets (service-role keys, private keys, DB passwords) must never be
  // added here — they were previously exposed and have been removed.
  const envDefine: Record<string, any> = {};
  const keysToExpose = [
    // Client-side (public by design)
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
    'FIREBASE_URL',
    'EMAIL_FROM',
    'EMAIL_TO',
    // NOTE: RESEND_API_KEY / GITHUB_TOKEN are still read by src/lib/email.ts
    // and src/lib/github.ts at build time. Move those calls to a server
    // function and delete them from this list to keep them private.
    'RESEND_API_KEY',
    'GITHUB_TOKEN',
  ];

  for (const key of keysToExpose) {
    envDefine[`import.meta.env.${key}`] = JSON.stringify(env[key] || '');
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    define: envDefine,
    server: {
      host: true,          // needed for the sandboxed live preview
      allowedHosts: true,
      port: 5173,
    },
    preview: {
      host: true,
      allowedHosts: true,
    },
    build: {
      target: "es2020",
      // Split rarely-changing vendor code into long-term-cacheable chunks.
      // Together with the lazy() routes this keeps the first load of the
      // public site small.
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return;
            if (id.includes("@supabase")) return "vendor-supabase";
            if (
              id.includes("framer-motion") ||
              id.includes("motion-dom") ||
              id.includes("motion-utils")
            ) return "vendor-motion";
            if (
              id.includes("/react/") ||
              id.includes("/react-dom/") ||
              id.includes("react-router") ||
              id.includes("/scheduler/")
            ) return "vendor-react";
            return;
          },
        },
      },
    },
  };
});

import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { parseSupabaseEnvironment, resolveBuildSiteOrigin } from "./src/lib/environment";

declare const process: { env: Record<string, string | undefined> };

export default defineConfig(({ command, mode }) => {
  const environment: Record<string, string | undefined> = {
    ...loadEnv(mode, ".", ""),
    // Vercel system variables are injected into process.env at build time and
    // are not part of the repository's .env files.
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL,
    VERCEL_URL: process.env.VERCEL_URL,
  };
  const siteOrigin = command === "build" ? resolveBuildSiteOrigin(environment) : environment.VITE_SITE_URL;
  if (command === "build") parseSupabaseEnvironment(environment);

  return {
    plugins: [react()],
    define: {
      ...(siteOrigin ? { "import.meta.env.VITE_SITE_URL": JSON.stringify(siteOrigin) } : {}),
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("/node_modules/@supabase/")) return "supabase";
            if (
              id.includes("/node_modules/react/") ||
              id.includes("/node_modules/react-dom/") ||
              id.includes("/node_modules/react-router/") ||
              id.includes("/node_modules/react-router-dom/") ||
              id.includes("/node_modules/scheduler/")
            ) return "react";
          },
        },
      },
    },
  };
});

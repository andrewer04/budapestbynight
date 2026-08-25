import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { DataError } from "./errors";
import { isDemoMode, readSupabaseEnvironment } from "./env";

function createBrowserClient(): SupabaseClient<Database> | null {
  if (isDemoMode) return null;

  const environment = readSupabaseEnvironment();
  return createClient<Database>(environment.url, environment.anonKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
      flowType: "pkce",
    },
    global: {
      headers: { "X-Client-Info": "budapest-by-night-web/1.0" },
    },
  });
}

/** Null only in intentional development/demo mode. */
export const supabase = createBrowserClient();

export function requireSupabase(): SupabaseClient<Database> {
  if (!supabase) {
    throw new DataError({
      code: "configuration",
      message: "Supabase was requested while the portal is running in demo mode.",
      retryable: false,
    });
  }
  return supabase;
}

export { isDemoMode } from "./env";

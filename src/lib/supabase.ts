import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { DataError } from "./errors";
import { isDemoMode, readSiteOrigin, readSupabaseEnvironment } from "./env";

function createBrowserClient(): { client: SupabaseClient<Database> | null; error: DataError | null } {
  if (isDemoMode) return { client: null, error: null };
  try {
    const environment = readSupabaseEnvironment();
    readSiteOrigin();
    return { client: createClient<Database>(environment.url, environment.anonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
        flowType: "pkce",
      },
      global: {
        headers: { "X-Client-Info": "budapest-by-night-web/1.0" },
      },
    }), error: null };
  } catch (cause) {
    return {
      client: null,
      error: cause instanceof DataError ? cause : new DataError({
        code: "configuration",
        message: "The browser configuration is invalid.",
        retryable: false,
        cause,
      }),
    };
  }
}

/** Null only in intentional development/demo mode. */
const bootstrap = createBrowserClient();
export const supabase = bootstrap.client;
export const supabaseConfigurationError = bootstrap.error;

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

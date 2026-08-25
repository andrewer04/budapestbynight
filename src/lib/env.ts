import { DataError } from "./errors";

export interface SupabaseEnvironment {
  url: string;
  anonKey: string;
}

function configurationError(message: string, cause?: unknown): DataError {
  return new DataError({
    code: "configuration",
    message,
    retryable: false,
    cause,
  });
}

function parseBoolean(value: unknown): boolean | null {
  if (typeof value !== "string") return null;
  if (value.toLocaleLowerCase() === "true") return true;
  if (value.toLocaleLowerCase() === "false") return false;
  return null;
}

function hasSupabaseEnvironment(environment: ImportMetaEnv): boolean {
  return Boolean(environment.VITE_SUPABASE_URL?.trim() && environment.VITE_SUPABASE_ANON_KEY?.trim());
}

/**
 * Explicit demo mode wins. Development falls back to demo data when credentials are
 * absent; a production build never silently weakens into demo mode.
 */
export function resolveDemoMode(environment: ImportMetaEnv = import.meta.env): boolean {
  if (environment.PROD) return false;
  const explicit = parseBoolean(environment.VITE_DEMO_MODE);
  if (explicit !== null) return explicit;
  return environment.DEV && !hasSupabaseEnvironment(environment);
}

export function readSupabaseEnvironment(environment: ImportMetaEnv = import.meta.env): SupabaseEnvironment {
  const url = environment.VITE_SUPABASE_URL?.trim();
  const anonKey = environment.VITE_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw configurationError("VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required outside demo mode.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch (cause) {
    throw configurationError("VITE_SUPABASE_URL must be a valid URL.", cause);
  }

  const isLocal = parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1";
  if (parsedUrl.protocol !== "https:" && !(isLocal && parsedUrl.protocol === "http:")) {
    throw configurationError("VITE_SUPABASE_URL must use HTTPS (HTTP is allowed only for local development).");
  }

  if (isPrivilegedKey(anonKey)) {
    throw configurationError("A service-role key must never be used in the browser.");
  }

  return { url: parsedUrl.toString().replace(/\/$/, ""), anonKey };
}

/**
 * Returns the single configured browser origin used by Supabase magic links.
 * Paths, credentials, queries, and fragments are rejected so deployment
 * configuration cannot redirect authentication to an adjacent URL.
 */
export function readSiteOrigin(environment: ImportMetaEnv = import.meta.env): string {
  const value = environment.VITE_SITE_URL?.trim();
  if (!value) throw configurationError("VITE_SITE_URL is required outside demo mode.");

  let url: URL;
  try {
    url = new URL(value);
  } catch (cause) {
    throw configurationError("VITE_SITE_URL must be a valid origin.", cause);
  }

  const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
  if (url.protocol !== "https:" && !(isLocal && url.protocol === "http:")) {
    throw configurationError("VITE_SITE_URL must use HTTPS (HTTP is allowed only for localhost).");
  }
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw configurationError("VITE_SITE_URL must contain only an origin, without credentials, a path, query, or fragment.");
  }

  return url.origin;
}

export const isDemoMode = resolveDemoMode();

function isPrivilegedKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  const payload = key.split(".")[1];
  if (!payload) return key.toLocaleLowerCase().includes("service_role");
  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const decoded = JSON.parse(atob(normalized)) as { role?: unknown };
    return decoded.role === "service_role" || decoded.role === "supabase_admin";
  } catch {
    return key.toLocaleLowerCase().includes("service_role");
  }
}

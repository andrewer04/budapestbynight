export interface EnvironmentInput {
  DEV?: boolean;
  PROD?: boolean;
  VITE_DEMO_MODE?: string;
  VITE_SITE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VERCEL_BRANCH_URL?: string;
  VERCEL_ENV?: string;
  VERCEL_URL?: string;
}

export interface SupabaseEnvironment {
  url: string;
  anonKey: string;
}

export class EnvironmentConfigurationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "EnvironmentConfigurationError";
  }
}

function parseBoolean(value: unknown): boolean | null {
  if (typeof value !== "string") return null;
  if (value.toLocaleLowerCase() === "true") return true;
  if (value.toLocaleLowerCase() === "false") return false;
  return null;
}

function hasSupabaseEnvironment(environment: EnvironmentInput): boolean {
  return Boolean(environment.VITE_SUPABASE_URL?.trim() && environment.VITE_SUPABASE_ANON_KEY?.trim());
}

export function resolveDemoMode(environment: EnvironmentInput): boolean {
  if (environment.PROD) return false;
  const explicit = parseBoolean(environment.VITE_DEMO_MODE);
  if (explicit !== null) return explicit;
  return Boolean(environment.DEV && !hasSupabaseEnvironment(environment));
}

export function parseSupabaseEnvironment(environment: EnvironmentInput): SupabaseEnvironment {
  const url = environment.VITE_SUPABASE_URL?.trim();
  const anonKey = environment.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new EnvironmentConfigurationError("VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required outside demo mode.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch (cause) {
    throw new EnvironmentConfigurationError("VITE_SUPABASE_URL must be a valid URL.", { cause });
  }
  const isLocal = isLocalHostname(parsedUrl.hostname);
  if (parsedUrl.protocol !== "https:" && !(isLocal && parsedUrl.protocol === "http:")) {
    throw new EnvironmentConfigurationError("VITE_SUPABASE_URL must use HTTPS (HTTP is allowed only for local development).");
  }
  if (isPrivilegedKey(anonKey)) {
    throw new EnvironmentConfigurationError("A privileged Supabase key must never be used in the browser.");
  }
  if (!isPublicKey(anonKey)) {
    throw new EnvironmentConfigurationError("VITE_SUPABASE_ANON_KEY must be a publishable key or a legacy anon JWT.");
  }
  return { url: parsedUrl.toString().replace(/\/$/, ""), anonKey };
}

export function parseSiteOrigin(value: string | undefined): string {
  const candidate = value?.trim();
  if (!candidate) throw new EnvironmentConfigurationError("VITE_SITE_URL is required outside demo mode.");
  let url: URL;
  try {
    url = new URL(candidate);
  } catch (cause) {
    throw new EnvironmentConfigurationError("VITE_SITE_URL must be a valid origin.", { cause });
  }
  const isLocal = isLocalHostname(url.hostname);
  if (url.protocol !== "https:" && !(isLocal && url.protocol === "http:")) {
    throw new EnvironmentConfigurationError("VITE_SITE_URL must use HTTPS (HTTP is allowed only for localhost).");
  }
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new EnvironmentConfigurationError("VITE_SITE_URL must contain only an origin, without credentials, a path, query, or fragment.");
  }
  return url.origin;
}

export function resolveBuildSiteOrigin(environment: EnvironmentInput): string {
  if (environment.VERCEL_ENV === "preview") {
    const host = environment.VERCEL_BRANCH_URL?.trim() || environment.VERCEL_URL?.trim();
    if (!host) throw new EnvironmentConfigurationError("Vercel Preview builds require VERCEL_BRANCH_URL or VERCEL_URL.");
    return parseSiteOrigin(host.startsWith("http://") || host.startsWith("https://") ? host : `https://${host}`);
  }
  const origin = parseSiteOrigin(environment.VITE_SITE_URL);
  if (environment.VERCEL_ENV === "production" && !origin.startsWith("https://")) {
    throw new EnvironmentConfigurationError("Vercel Production requires an explicit HTTPS VITE_SITE_URL.");
  }
  return origin;
}

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLocaleLowerCase().replace(/^\[|\]$/g, "");
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "::1";
}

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

function isPublicKey(key: string): boolean {
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)) return true;
  const parts = key.split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return false;
  try {
    const decode = (part: string) => JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=")));
    const header = decode(parts[0]);
    const payload = decode(parts[1]);
    return header?.alg === "HS256" && payload?.role === "anon" && typeof payload.exp === "number" && Number.isFinite(payload.exp);
  } catch {
    return false;
  }
}

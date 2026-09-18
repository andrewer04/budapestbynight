/** Deployment-origin helpers shared by Edge Functions and executable in Node tests. */
export function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  return normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    /^127(?:\.\d{1,3}){3}$/.test(normalized) ||
    normalized === "0.0.0.0" ||
    normalized === "::1" ||
    normalized.startsWith("::ffff:127.");
}

export function isLocalSupabaseBackend(supabaseUrl: string): boolean {
  try {
    const backendUrl = new URL(supabaseUrl);
    const hostname = backendUrl.hostname.toLowerCase();
    return isLoopbackHostname(hostname) ||
      (backendUrl.protocol === "http:" &&
        (hostname === "kong" || hostname === "host.docker.internal" ||
          hostname.startsWith("supabase_kong_")));
  } catch {
    return false;
  }
}

/**
 * Returns a usable redirect URL. Non-local deployments require an explicit,
 * credential-free HTTPS URL whose host is not loopback/unspecified.
 */
export function validatedInviteRedirect(
  value: string,
  isLocalBackend: boolean,
): URL | null {
  if (!value) return null;

  try {
    const redirect = new URL(value);
    if (redirect.username || redirect.password) return null;
    if (isLocalBackend) {
      return ["http:", "https:"].includes(redirect.protocol) ? redirect : null;
    }
    return redirect.protocol === "https:" &&
        !isLoopbackHostname(redirect.hostname)
      ? redirect
      : null;
  } catch {
    return null;
  }
}

export interface BrowserOriginPolicy {
  readonly allowedOrigins: ReadonlySet<string>;
  isAllowed(origin: string | null): boolean;
  corsOrigin(origin: string | null): string | null;
}

export interface BrowserOriginPolicyOptions {
  supabaseUrl: string;
  siteUrl?: string;
  allowedOrigins?: string;
  previewHostnamePattern?: string;
}

/** Builds one fail-closed browser-origin policy for all privileged Edge Functions.
 * Preview patterns must include both a project prefix and account suffix, for
 * example `budapest-by-night-*-team.vercel.app`. */
export function createBrowserOriginPolicy(options: BrowserOriginPolicyOptions): BrowserOriginPolicy {
  const local = isLocalSupabaseBackend(options.supabaseUrl);
  const exactOrigins = new Set<string>();
  const addExact = (candidate: string) => {
    const origin = validatedBrowserOrigin(candidate, local);
    if (origin) exactOrigins.add(origin);
  };
  if (options.siteUrl) addExact(options.siteUrl);
  for (const candidate of (options.allowedOrigins ?? "").split(",")) {
    if (candidate.trim()) addExact(candidate.trim());
  }
  if (local) {
    exactOrigins.add("http://localhost:5173");
    exactOrigins.add("http://127.0.0.1:5173");
  }

  const previewPattern = compilePreviewHostnamePattern(options.previewHostnamePattern ?? "");
  const matches = (origin: string | null): boolean => {
    if (origin === null) return true;
    if (exactOrigins.has(origin)) return true;
    if (!previewPattern) return false;
    try {
      const url = new URL(origin);
      return url.origin === origin && url.protocol === "https:" && previewPattern.test(url.hostname);
    } catch {
      return false;
    }
  };

  return {
    allowedOrigins: exactOrigins,
    isAllowed: matches,
    corsOrigin: (origin) => origin !== null && matches(origin) ? origin : null,
  };
}

export function callbackUrlForRequest(
  requestOrigin: string | null,
  policy: BrowserOriginPolicy,
  fallback: URL | null,
): string | null {
  if (requestOrigin !== null && policy.isAllowed(requestOrigin)) {
    return `${requestOrigin}/auth/callback`;
  }
  return requestOrigin === null ? fallback?.href ?? null : null;
}

function validatedBrowserOrigin(value: string, local: boolean): string | null {
  try {
    const url = new URL(value);
    if (url.origin !== value.replace(/\/$/, "") || url.username || url.password) return null;
    if (local && ["http:", "https:"].includes(url.protocol)) return url.origin;
    return url.protocol === "https:" && !isLoopbackHostname(url.hostname) ? url.origin : null;
  } catch {
    return null;
  }
}

function compilePreviewHostnamePattern(value: string): RegExp | null {
  const pattern = value.trim().toLowerCase();
  if (!/^[a-z0-9-]{3,}\*[a-z0-9-]+\.vercel\.app$/.test(pattern)) return null;
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace("*", "[a-z0-9-]+");
  return new RegExp(`^${escaped}$`);
}

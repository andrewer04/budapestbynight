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

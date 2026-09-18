import { DataError } from "./errors";
import {
  EnvironmentConfigurationError,
  parseSiteOrigin,
  parseSupabaseEnvironment,
  resolveDemoMode as resolveDemoModeValue,
  type EnvironmentInput,
  type SupabaseEnvironment,
} from "./environment";

export type { SupabaseEnvironment } from "./environment";

function configurationError(message: string, cause?: unknown): DataError {
  return new DataError({
    code: "configuration",
    message,
    retryable: false,
    cause,
  });
}

/**
 * Explicit demo mode wins. Development falls back to demo data when credentials are
 * absent; a production build never silently weakens into demo mode.
 */
export function resolveDemoMode(environment: ImportMetaEnv = import.meta.env): boolean {
  return resolveDemoModeValue(environment as EnvironmentInput);
}

export function readSupabaseEnvironment(environment: ImportMetaEnv = import.meta.env): SupabaseEnvironment {
  try {
    return parseSupabaseEnvironment(environment as EnvironmentInput);
  } catch (cause) {
    const message = cause instanceof EnvironmentConfigurationError ? cause.message : "Supabase configuration is invalid.";
    throw configurationError(message, cause);
  }
}

/**
 * Returns the single configured browser origin used by Supabase magic links.
 * Paths, credentials, queries, and fragments are rejected so deployment
 * configuration cannot redirect authentication to an adjacent URL.
 */
export function readSiteOrigin(environment: ImportMetaEnv = import.meta.env): string {
  try {
    return parseSiteOrigin(environment.VITE_SITE_URL);
  } catch (cause) {
    const message = cause instanceof EnvironmentConfigurationError ? cause.message : "VITE_SITE_URL is invalid.";
    throw configurationError(message, cause);
  }
}

export const isDemoMode = resolveDemoMode();

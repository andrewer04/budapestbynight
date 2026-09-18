import { describe, expect, it } from "vitest";
import {
  EnvironmentConfigurationError,
  parseSiteOrigin,
  parseSupabaseEnvironment,
  resolveBuildSiteOrigin,
  resolveDemoMode,
} from "./environment";

describe("environment parsing", () => {
  it("accepts public Supabase configuration without exposing the key in failures", () => {
    expect(parseSupabaseEnvironment({
      VITE_SUPABASE_URL: "https://project.supabase.co/",
      VITE_SUPABASE_ANON_KEY: "sb_publishable_abcdefghijklmnopqrstuvwxyz",
    })).toEqual({ url: "https://project.supabase.co", anonKey: "sb_publishable_abcdefghijklmnopqrstuvwxyz" });
  });

  it.each([
    {},
    { VITE_SUPABASE_URL: "not a url", VITE_SUPABASE_ANON_KEY: "public" },
    { VITE_SUPABASE_URL: "http://project.supabase.co", VITE_SUPABASE_ANON_KEY: "public" },
  ])("rejects missing, malformed, or insecure Supabase configuration", (environment) => {
    expect(() => parseSupabaseEnvironment(environment)).toThrow(EnvironmentConfigurationError);
  });

  it.each([
    "sb_secret_example",
    `header.${btoa(JSON.stringify({ role: "service_role" }))}.signature`,
    `header.${btoa(JSON.stringify({ role: "supabase_admin" }))}.signature`,
  ])("rejects a privileged browser key without including it in the message", (key) => {
    let message = "";
    try {
      parseSupabaseEnvironment({ VITE_SUPABASE_URL: "https://project.supabase.co", VITE_SUPABASE_ANON_KEY: key });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("privileged");
    expect(message).not.toContain(key);
  });

  it("allows HTTP only for local origins", () => {
    expect(parseSiteOrigin("http://localhost:5173")).toBe("http://localhost:5173");
    expect(() => parseSiteOrigin("http://preview.example.com")).toThrow(EnvironmentConfigurationError);
  });

  it("uses the branch URL for Vercel previews and falls back to the deployment URL", () => {
    expect(resolveBuildSiteOrigin({
      VERCEL_ENV: "preview",
      VERCEL_BRANCH_URL: "feature-project-account.vercel.app",
      VERCEL_URL: "fallback.vercel.app",
    })).toBe("https://feature-project-account.vercel.app");
    expect(resolveBuildSiteOrigin({ VERCEL_ENV: "preview", VERCEL_URL: "fallback.vercel.app" }))
      .toBe("https://fallback.vercel.app");
  });

  it("requires an explicit HTTPS production origin", () => {
    expect(resolveBuildSiteOrigin({ VITE_SITE_URL: "https://chronicle.example" })).toBe("https://chronicle.example");
    expect(() => resolveBuildSiteOrigin({})).toThrow(EnvironmentConfigurationError);
    expect(() => resolveBuildSiteOrigin({ VITE_SITE_URL: "http://chronicle.example" })).toThrow(EnvironmentConfigurationError);
    expect(() => resolveBuildSiteOrigin({ VERCEL_ENV: "production", VITE_SITE_URL: "http://localhost:5173" })).toThrow(EnvironmentConfigurationError);
  });

  it("never enables demo mode in production", () => {
    expect(resolveDemoMode({ PROD: true, VITE_DEMO_MODE: "true" })).toBe(false);
    expect(resolveDemoMode({ DEV: true })).toBe(true);
  });
});


it.each(["not-a-key", "sb_publishable_", "sb_publishable_short", "sb_publishable_invalid characters here", "a.b.c", "e30.eyJyb2xlIjoiYW5vbiJ9.c2ln"])("rejects malformed public credentials: %s", (key) => {
  expect(() => parseSupabaseEnvironment({ VITE_SUPABASE_URL: "https://project.supabase.co", VITE_SUPABASE_ANON_KEY: key })).toThrow(EnvironmentConfigurationError);
});

it("accepts a structurally valid legacy anon JWT and rejects other roles", () => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_");
  const key = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ role: "anon", exp: 2000000000 })}.c2lnbmF0dXJl`;
  expect(parseSupabaseEnvironment({ VITE_SUPABASE_URL: "http://127.0.0.1:54321", VITE_SUPABASE_ANON_KEY: key }).anonKey).toBe(key);
  const invalid = `${encode({ alg: "HS256" })}.${encode({ role: "authenticated", exp: 2000000000 })}.c2lnbmF0dXJl`;
  expect(() => parseSupabaseEnvironment({ VITE_SUPABASE_URL: "https://project.supabase.co", VITE_SUPABASE_ANON_KEY: invalid })).toThrow(EnvironmentConfigurationError);
});

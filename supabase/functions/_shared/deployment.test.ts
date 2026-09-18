import assert from "node:assert/strict";
import test from "node:test";

import {
  isLocalSupabaseBackend,
  isLoopbackHostname,
  callbackUrlForRequest,
  createBrowserOriginPolicy,
  validatedInviteRedirect,
} from "./deployment.ts";

test("loopback detection covers hostname and IP representations", () => {
  for (const hostname of [
    "localhost",
    "app.localhost.",
    "127.0.0.2",
    "[::1]",
    "::ffff:127.0.0.1",
    "0.0.0.0",
  ]) {
    assert.equal(isLoopbackHostname(hostname), true, hostname);
  }
  assert.equal(isLoopbackHostname("portal.example.com"), false);
});

test("local Supabase detection includes CLI container hostnames only over HTTP", () => {
  for (const url of [
    "http://127.0.0.1:54321",
    "http://kong:8000",
    "http://host.docker.internal:54321",
    "http://supabase_kong_project:8000",
  ]) {
    assert.equal(isLocalSupabaseBackend(url), true, url);
  }
  assert.equal(isLocalSupabaseBackend("https://project.supabase.co"), false);
  assert.equal(isLocalSupabaseBackend("https://kong"), false);
});

test("production invitation redirects fail closed", () => {
  for (const value of [
    "",
    "not a URL",
    "http://portal.example.com/auth/callback",
    "https://localhost/auth/callback",
    "https://127.0.0.8/auth/callback",
    "https://user:password@portal.example.com/auth/callback",
  ]) {
    assert.equal(validatedInviteRedirect(value, false), null, value);
  }

  assert.equal(
    validatedInviteRedirect("https://portal.example.com/auth/callback", false)?.href,
    "https://portal.example.com/auth/callback",
  );
});

test("local invitation redirects permit HTTP callback development", () => {
  assert.equal(
    validatedInviteRedirect("http://localhost:5173/auth/callback", true)?.href,
    "http://localhost:5173/auth/callback",
  );
  assert.equal(validatedInviteRedirect("file:///tmp/callback", true), null);
});

test("preview origins are limited to the configured project and account pattern", () => {
  const policy = createBrowserOriginPolicy({
    supabaseUrl: "https://preview.supabase.co",
    siteUrl: "https://portal.example.com",
    previewHostnamePattern: "budapest-by-night-*-baran.vercel.app",
  });
  assert.equal(policy.isAllowed("https://budapest-by-night-git-fix-baran.vercel.app"), true);
  assert.equal(policy.isAllowed("https://different-git-fix-baran.vercel.app"), false);
  assert.equal(policy.isAllowed("https://budapest-by-night-git-fix-attacker.vercel.app"), false);
  assert.equal(policy.isAllowed("http://budapest-by-night-git-fix-baran.vercel.app"), false);
});

test("invitation callbacks use an allowed browser origin and reject unrelated origins", () => {
  const fallback = new URL("https://portal.example.com/auth/callback");
  const policy = createBrowserOriginPolicy({
    supabaseUrl: "https://preview.supabase.co",
    siteUrl: "https://portal.example.com",
    previewHostnamePattern: "budapest-by-night-*-baran.vercel.app",
  });
  assert.equal(
    callbackUrlForRequest("https://budapest-by-night-pr-12-baran.vercel.app", policy, fallback),
    "https://budapest-by-night-pr-12-baran.vercel.app/auth/callback",
  );
  assert.equal(callbackUrlForRequest("https://attacker.example", policy, fallback), null);
  assert.equal(callbackUrlForRequest(null, policy, fallback), fallback.href);
});

import { describe, expect, it } from "vitest";
import { readSiteOrigin } from "./env";

function environment(siteUrl?: string): ImportMetaEnv {
  return {
    BASE_URL: "/",
    MODE: "test",
    DEV: true,
    PROD: false,
    SSR: false,
    VITE_SITE_URL: siteUrl,
  };
}

describe("readSiteOrigin", () => {
  it.each([
    ["https://chronicle.example", "https://chronicle.example"],
    ["https://chronicle.example/", "https://chronicle.example"],
    ["http://localhost:5173", "http://localhost:5173"],
    ["http://127.0.0.1:4173/", "http://127.0.0.1:4173"],
  ])("accepts the exact site origin %s", (value, expected) => {
    expect(readSiteOrigin(environment(value))).toBe(expected);
  });

  it.each([
    "http://chronicle.example",
    "https://chronicle.example/auth/callback",
    "https://chronicle.example?next=elsewhere",
    "https://chronicle.example#fragment",
    "https://user:secret@chronicle.example",
  ])("rejects a non-origin or insecure deployment URL: %s", (value) => {
    expect(() => readSiteOrigin(environment(value))).toThrow(expect.objectContaining({ code: "configuration" }));
  });

  it("requires an explicitly configured site origin", () => {
    expect(() => readSiteOrigin(environment())).toThrow(expect.objectContaining({ code: "configuration" }));
  });
});

import { describe, expect, it } from "vitest";
import { toFunctionDataError } from "./errors";

describe("Edge Function error messages", () => {
  it.each([
    ["last_administrator", 409, "The final active administrator cannot be removed. Add another administrator first."],
    ["character_unavailable", 409, "The selected character is no longer available. Choose another character."],
    ["invitation_not_found", 404, "This invitation is no longer pending. Refresh the invitations list."],
  ])("explains %s using its response code", async (code, status, message) => {
    const response = new Response(JSON.stringify({ code, error: "Internal details" }), { status });
    const error = await toFunctionDataError({ context: response }, undefined);
    expect(error.message).toBe(message);
    expect(error.status).toBe(status);
    expect(response.bodyUsed).toBe(false);
  });

  it("does not expose unknown server diagnostics", async () => {
    const response = new Response(JSON.stringify({ code: "unknown", error: "Private SQL details" }), { status: 500 });
    expect((await toFunctionDataError({}, response)).message).toBe("Something went wrong. Try again.");
  });

  it("retains rate-limit guidance even when the function reports invite_failed", async () => {
    const response = new Response(JSON.stringify({ code: "invite_failed" }), { status: 429 });
    expect((await toFunctionDataError({}, response)).code).toBe("rate_limited");
  });

  it("handles non-JSON responses", async () => {
    expect((await toFunctionDataError({}, new Response("Unavailable", { status: 403 }))).code).toBe("permission_denied");
  });
});

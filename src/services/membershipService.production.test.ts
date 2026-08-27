import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ requireSupabase: vi.fn() }));

vi.mock("../lib/supabase", () => ({
  isDemoMode: false,
  requireSupabase: supabaseMock.requireSupabase,
}));

import { membershipService } from "./membershipService";

const CHRONICLE_ID = "11111111-1111-4111-8111-111111111111";

describe("membershipService function error mapping", () => {
  beforeEach(() => supabaseMock.requireSupabase.mockReset());

  it.each([
    [403, "permission_denied", false],
    [409, "conflict", false],
    [429, "rate_limited", true],
  ] as const)("preserves HTTP %s as %s", async (status, code, retryable) => {
    const invoke = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "Edge Function returned a non-2xx status code" },
      response: { status },
    });
    supabaseMock.requireSupabase.mockReturnValue({ functions: { invoke } });

    await expect(membershipService.invite(CHRONICLE_ID, "player@example.test", "player", "22222222-2222-4222-8222-222222222222"))
      .rejects.toMatchObject({ code, status, retryable });
  });
});

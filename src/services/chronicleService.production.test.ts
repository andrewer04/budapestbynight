import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Tables } from "../lib/database.types";

const supabaseMock = vi.hoisted(() => ({ requireSupabase: vi.fn() }));

vi.mock("../lib/supabase", () => ({
  isDemoMode: false,
  requireSupabase: supabaseMock.requireSupabase,
}));

import { chronicleService } from "./chronicleService";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ADMIN_ID = "22222222-2222-4222-8222-222222222222";
const USER_CHRONICLE_ID = "33333333-3333-4333-8333-333333333333";
const OTHER_CHRONICLE_ID = "44444444-4444-4444-8444-444444444444";
const NOW = "2026-08-25T12:00:00.000Z";

function membershipRow(overrides: Partial<Tables<"memberships">>): Tables<"memberships"> {
  return {
    id: crypto.randomUUID(),
    chronicle_id: USER_CHRONICLE_ID,
    user_id: USER_ID,
    role: "player",
    status: "active",
    primary_character_id: "55555555-5555-4555-8555-555555555555",
    invited_by: null,
    joined_at: NOW,
    revoked_at: null,
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

function chronicleRow(id: string, name: string): Tables<"chronicles"> {
  return {
    id,
    slug: name.toLocaleLowerCase().replaceAll(" ", "-"),
    name,
    summary_markdown: "Summary",
    current_situation_markdown: "",
    major_events: [],
    important_factions_markdown: "",
    unresolved_threads_markdown: "",
    next_session_at: null,
    next_session_title: null,
    next_session_note: null,
    next_session_location: null,
    created_by: USER_ID,
    created_at: NOW,
    updated_at: NOW,
  };
}

describe("chronicleService production membership selection", () => {
  beforeEach(() => supabaseMock.requireSupabase.mockReset());

  it("queries and returns only the authenticated user's active memberships", async () => {
    const otherAdmin = membershipRow({
      chronicle_id: OTHER_CHRONICLE_ID,
      user_id: OTHER_ADMIN_ID,
      role: "administrator",
    });
    const currentUser = membershipRow({});
    const membershipQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn().mockResolvedValue({ data: [otherAdmin, currentUser], error: null }),
    };
    membershipQuery.select.mockReturnValue(membershipQuery);
    membershipQuery.eq.mockReturnValue(membershipQuery);

    const chronicleQuery = {
      select: vi.fn(),
      in: vi.fn().mockResolvedValue({
        data: [
          chronicleRow(OTHER_CHRONICLE_ID, "Admin chronicle"),
          chronicleRow(USER_CHRONICLE_ID, "Player chronicle"),
        ],
        error: null,
      }),
    };
    chronicleQuery.select.mockReturnValue(chronicleQuery);

    const from = vi.fn((table: string) => table === "memberships" ? membershipQuery : chronicleQuery);
    supabaseMock.requireSupabase.mockReturnValue({ from });

    const accesses = await chronicleService.listForCurrentUser(USER_ID);

    expect(membershipQuery.eq.mock.calls).toEqual([
      ["status", "active"],
      ["user_id", USER_ID],
    ]);
    expect(chronicleQuery.in).toHaveBeenCalledWith("id", [USER_CHRONICLE_ID]);
    expect(accesses).toHaveLength(1);
    expect(accesses[0]).toMatchObject({
      chronicle: { id: USER_CHRONICLE_ID },
      membership: { profileId: USER_ID, role: "player", status: "active" },
    });
  });
});

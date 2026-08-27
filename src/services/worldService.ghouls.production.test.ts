import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ requireSupabase: vi.fn() }));

vi.mock("../lib/supabase", () => ({
  isDemoMode: false,
  requireSupabase: supabaseMock.requireSupabase,
}));

import type { Tables } from "../lib/database.types";
import { worldService } from "./worldService";

const CHRONICLE_ID = "11111111-1111-4111-8111-111111111111";
const GHOUL_ID = "22222222-2222-4222-8222-222222222222";
const PRIMARY_ID = "33333333-3333-4333-8333-333333333333";

function ghoulRow(overrides: Partial<Tables<"characters">> = {}): Tables<"characters"> {
  return {
    id: GHOUL_ID,
    chronicle_id: CHRONICLE_ID,
    subject_id: "44444444-4444-4444-8444-444444444444",
    player_profile_id: "55555555-5555-4555-8555-555555555555",
    character_kind: "ghoul",
    ghoul_master_character_id: PRIMARY_ID,
    character_name: "Bence",
    clan: "Retainer",
    description_markdown: "Trusted driver",
    background_markdown: "",
    known_connections_markdown: "",
    visibility: "shared",
    owner_id: null,
    created_by: "55555555-5555-4555-8555-555555555555",
    reveal_at: null,
    created_at: "2026-08-27T08:00:00.000Z",
    updated_at: "2026-08-27T08:00:00.000Z",
    revision: 1,
    archived_at: null,
    ...overrides,
  };
}

describe("worldService ghoul RPCs", () => {
  beforeEach(() => supabaseMock.requireSupabase.mockReset());

  it("creates a ghoul through the caller-derived RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: ghoulRow(), error: null });
    supabaseMock.requireSupabase.mockReturnValue({ rpc });

    const record = await worldService.createGhoul({
      chronicleId: CHRONICLE_ID,
      createdBy: "ignored-by-rpc",
      characterName: " Bence ",
      clan: " Retainer ",
      description: "Trusted driver",
    });

    expect(rpc).toHaveBeenCalledWith("create_my_ghoul", expect.objectContaining({
      p_chronicle_id: CHRONICLE_ID,
      p_character_name: "Bence",
      p_clan: "Retainer",
    }));
    expect(record).toMatchObject({ id: GHOUL_ID, characterKind: "ghoul", ghoulMasterCharacterId: PRIMARY_ID });
  });

  it("claims and releases through ownership-safe RPCs", async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: ghoulRow(), error: null })
      .mockResolvedValueOnce({ data: ghoulRow({ player_profile_id: null, ghoul_master_character_id: null, revision: 2 }), error: null });
    supabaseMock.requireSupabase.mockReturnValue({ rpc });

    await worldService.claimGhoul(CHRONICLE_ID, GHOUL_ID);
    const released = await worldService.releaseGhoul(CHRONICLE_ID, GHOUL_ID);

    expect(rpc).toHaveBeenNthCalledWith(1, "claim_my_ghoul", { p_chronicle_id: CHRONICLE_ID, p_ghoul_id: GHOUL_ID });
    expect(rpc).toHaveBeenNthCalledWith(2, "release_my_ghoul", { p_chronicle_id: CHRONICLE_ID, p_ghoul_id: GHOUL_ID });
    expect(released).toMatchObject({ profileId: null, ghoulMasterCharacterId: null, revision: 2 });
  });
});


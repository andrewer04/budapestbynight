import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Tables } from "../lib/database.types";
import { DataError, StaleWriteError } from "../lib/errors";

const supabaseMock = vi.hoisted(() => ({ requireSupabase: vi.fn() }));

vi.mock("../lib/supabase", () => ({
  isDemoMode: false,
  requireSupabase: supabaseMock.requireSupabase,
}));

import { noteService } from "./noteService";
import { questService } from "./questService";
import { sessionService } from "./sessionService";
import { worldService } from "./worldService";

const CHRONICLE_ID = "11111111-1111-4111-8111-111111111111";
const CREATOR_ID = "22222222-2222-4222-8222-222222222222";
const ENTITY_ID = "33333333-3333-4333-8333-333333333333";
const SUBJECT_ID = "44444444-4444-4444-8444-444444444444";
const QUEST_ID = "55555555-5555-4555-8555-555555555555";
const NPC_ID = "66666666-6666-4666-8666-666666666666";
const LOCATION_ID = "77777777-7777-4777-8777-777777777777";
const SESSION_ID = "88888888-8888-4888-8888-888888888888";
const UPDATED_AT = "2026-08-25T12:00:00.000Z";

function contentRow(id = ENTITY_ID) {
  return {
    id,
    chronicle_id: CHRONICLE_ID,
    visibility: "shared" as const,
    owner_id: null,
    created_by: CREATOR_ID,
    reveal_at: null,
    created_at: "2026-08-24T12:00:00.000Z",
    updated_at: UPDATED_AT,
    revision: 2,
    archived_at: null,
  };
}

function sessionRow(): Tables<"sessions"> {
  return {
    ...contentRow(),
    session_number: 19,
    title: "Atomic night",
    session_date: "2026-08-25",
    summary_markdown: "One transaction.",
    plot_markdown: "The complete account.",
    major_events: ["Saved together"],
    shared_search_vector: null,
  };
}

function questRow(): Tables<"quests"> {
  return {
    ...contentRow(),
    title: "Atomic quest",
    description_markdown: "No torn link sets.",
    status: "ongoing",
    priority: "high",
    owner_subject_id: null,
    owner_label: "Coterie",
    due_at: null,
    completed_at: null,
    outcome_markdown: null,
    shared_search_vector: null,
  };
}

function noteRow(): Tables<"private_notes"> {
  return {
    ...contentRow(),
    visibility: "private",
    owner_id: CREATOR_ID,
    title: "Private atomic note",
    body_markdown: "All links move together.",
    tags: ["atomic"],
    pinned: false,
    private_search_vector: null,
  };
}

function npcRow(): Tables<"npcs"> {
  return {
    ...contentRow(),
    subject_id: SUBJECT_ID,
    name: "Atomic witness",
    alias: null,
    faction: null,
    relationship: null,
    status: "active",
    description_markdown: "Always consistent.",
    first_appearance_session_id: null,
    shared_search_vector: null,
  };
}

function locationRow(): Tables<"locations"> {
  return {
    ...contentRow(),
    name: "Atomic haven",
    district: "District I",
    status: "Known",
    description_markdown: "One authoritative writer.",
    importance_markdown: "No inverse mutations.",
    map_reference: null,
    shared_search_vector: null,
  };
}

type RpcResult = { data: unknown; error: unknown };

function installClient(rpcResult: RpcResult, linkRows: Record<string, unknown[]> = {}) {
  const rpc = vi.fn().mockResolvedValue(rpcResult);
  const queries: Array<{
    table: string;
    select: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  }> = [];
  const from = vi.fn((table: string) => {
    const result = { data: linkRows[table] ?? [], error: null };
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      in: vi.fn(),
      delete: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      then: (
        resolve: (value: typeof result) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => Promise.resolve(result).then(resolve, reject),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.in.mockReturnValue(query);
    query.delete.mockReturnValue(query);
    query.insert.mockReturnValue(query);
    query.update.mockReturnValue(query);
    queries.push({ table, ...query });
    return query;
  });
  supabaseMock.requireSupabase.mockReturnValue({ rpc, from });
  return { rpc, from, queries };
}

function expectNoTableMutations(queries: ReturnType<typeof installClient>["queries"]) {
  for (const query of queries) {
    expect(query.delete, `${query.table} delete`).not.toHaveBeenCalled();
    expect(query.insert, `${query.table} insert`).not.toHaveBeenCalled();
    expect(query.update, `${query.table} update`).not.toHaveBeenCalled();
  }
}

describe("atomic aggregate production writers", () => {
  beforeEach(() => supabaseMock.requireSupabase.mockReset());

  it("creates a session row and all canonical links through one RPC", async () => {
    const { rpc, from } = installClient({ data: sessionRow(), error: null });

    const record = await sessionService.create({
      chronicleId: CHRONICLE_ID,
      createdBy: CREATOR_ID,
      number: 19,
      title: "  Atomic night  ",
      date: "2026-08-25",
      summary: "  One transaction.  ",
      plot: "  The complete account.  ",
      majorEvents: ["Saved together", "Saved together"],
      questIds: [QUEST_ID, QUEST_ID],
      npcIds: [NPC_ID],
      locationIds: [LOCATION_ID],
    });

    expect(rpc).toHaveBeenCalledWith("save_chronicle_aggregate", {
      p_entity_type: "session",
      p_row: {
        chronicle_id: CHRONICLE_ID,
        created_by: CREATOR_ID,
        session_number: 19,
        title: "Atomic night",
        session_date: "2026-08-25",
        summary_markdown: "One transaction.",
        plot_markdown: "The complete account.",
        major_events: ["Saved together"],
        visibility: "shared",
        owner_id: null,
        reveal_at: null,
      },
      p_links: { quest_ids: [QUEST_ID], npc_ids: [NPC_ID], location_ids: [LOCATION_ID] },
      p_expected_revision: null,
      p_expected_updated_at: null,
    });
    expect(from).not.toHaveBeenCalled();
    expect(record).toMatchObject({ plot: "The complete account.", questIds: [QUEST_ID], npcIds: [NPC_ID], locationIds: [LOCATION_ID] });
  });

  it("updates a partial session row with both CAS stamps and reads current links without mutating tables", async () => {
    const { rpc, queries } = installClient(
      { data: sessionRow(), error: null },
      {
        session_quests: [{ session_id: ENTITY_ID, quest_id: QUEST_ID }],
        session_npcs: [{ session_id: ENTITY_ID, npc_id: NPC_ID }],
        session_locations: [{ session_id: ENTITY_ID, location_id: LOCATION_ID }],
      },
    );

    const record = await sessionService.update(
      ENTITY_ID,
      { title: "  Atomic night  ", questIds: [QUEST_ID, QUEST_ID] },
      { revision: 1, updatedAt: "2026-08-25T11:59:00.000Z" },
    );

    expect(rpc).toHaveBeenCalledWith("save_chronicle_aggregate", {
      p_entity_type: "session",
      p_row: { id: ENTITY_ID, title: "Atomic night" },
      p_links: { quest_ids: [QUEST_ID] },
      p_expected_revision: 1,
      p_expected_updated_at: "2026-08-25T11:59:00.000Z",
    });
    expectNoTableMutations(queries);
    expect(record).toMatchObject({ questIds: [QUEST_ID], npcIds: [NPC_ID], locationIds: [LOCATION_ID] });
  });

  it("never lets the quest side write session_quests", async () => {
    const { rpc, from } = installClient({ data: questRow(), error: null });
    const legacyInput = {
      chronicleId: CHRONICLE_ID,
      createdBy: CREATOR_ID,
      title: "Atomic quest",
      description: "No torn link sets.",
      status: "ongoing" as const,
      priority: "high" as const,
      npcIds: [NPC_ID],
      locationIds: [LOCATION_ID],
      sessionIds: [SESSION_ID],
    } as unknown as Parameters<typeof questService.create>[0];

    const record = await questService.create(legacyInput);
    const call = rpc.mock.calls[0]![1];

    expect(call.p_entity_type).toBe("quest");
    expect(call.p_links).toEqual({ npc_ids: [NPC_ID], location_ids: [LOCATION_ID] });
    expect(call.p_links).not.toHaveProperty("session_ids");
    expect(from).not.toHaveBeenCalled();
    expect(record.sessionIds).toEqual([]);
  });

  it("groups private-note relationships into the atomic create call", async () => {
    const { rpc, from } = installClient({ data: noteRow(), error: null });

    const record = await noteService.create({
      chronicleId: CHRONICLE_ID,
      ownerId: CREATOR_ID,
      title: "Private atomic note",
      body: "All links move together.",
      tags: ["atomic"],
      links: [
        { type: "session", id: SESSION_ID },
        { type: "quest", id: QUEST_ID },
        { type: "npc", id: NPC_ID },
        { type: "location", id: LOCATION_ID },
        { type: "location", id: LOCATION_ID },
      ],
    });

    expect(rpc.mock.calls[0]![1]).toMatchObject({
      p_entity_type: "private_note",
      p_links: {
        session_ids: [SESSION_ID],
        quest_ids: [QUEST_ID],
        npc_ids: [NPC_ID],
        location_ids: [LOCATION_ID],
      },
      p_expected_revision: null,
      p_expected_updated_at: null,
    });
    expect(from).not.toHaveBeenCalled();
    expect(record.links).toHaveLength(4);
  });

  it("updates an NPC and its canonical location set through the RPC", async () => {
    const { rpc, queries } = installClient(
      { data: npcRow(), error: null },
      { npc_locations: [{ npc_id: ENTITY_ID, location_id: LOCATION_ID }] },
    );

    const record = await worldService.updateNpc(
      ENTITY_ID,
      { name: "Atomic witness", locationIds: [LOCATION_ID, LOCATION_ID] },
      { revision: 1, updatedAt: "2026-08-25T11:59:00.000Z" },
    );

    expect(rpc).toHaveBeenCalledWith("save_chronicle_aggregate", {
      p_entity_type: "npc",
      p_row: { id: ENTITY_ID, name: "Atomic witness" },
      p_links: { location_ids: [LOCATION_ID] },
      p_expected_revision: 1,
      p_expected_updated_at: "2026-08-25T11:59:00.000Z",
    });
    expectNoTableMutations(queries);
    expect(record.locationIds).toEqual([LOCATION_ID]);
  });

  it("never lets the location side write npc_locations", async () => {
    const { rpc, from } = installClient({ data: locationRow(), error: null });
    const legacyInput = {
      chronicleId: CHRONICLE_ID,
      createdBy: CREATOR_ID,
      name: "Atomic haven",
      npcIds: [NPC_ID],
    } as unknown as Parameters<typeof worldService.createLocation>[0];

    const record = await worldService.createLocation(legacyInput);
    const call = rpc.mock.calls[0]![1];

    expect(call.p_entity_type).toBe("location");
    expect(call.p_links).toEqual({});
    expect(call.p_links).not.toHaveProperty("npc_ids");
    expect(from).not.toHaveBeenCalled();
    expect(record.npcIds).toEqual([]);
  });

  it.each([
    { data: null, error: { code: "40001", message: "stale session aggregate" } },
    { data: null, error: { code: "P0002", message: "session not found or not writable" } },
    { data: null, error: null },
  ])("maps an atomic update conflict or missing row to StaleWriteError", async (rpcResult) => {
    const { from } = installClient(rpcResult);

    await expect(sessionService.update(
      ENTITY_ID,
      { title: "Stale title" },
      { revision: 1, updatedAt: "2026-08-25T11:59:00.000Z" },
    )).rejects.toBeInstanceOf(StaleWriteError);
    expect(from).not.toHaveBeenCalled();
  });

  it("maps other RPC failures to a safe DataError", async () => {
    installClient({ data: null, error: { code: "42501", message: "internal RLS details" } });

    let thrown: unknown;
    try {
      await sessionService.create({
        chronicleId: CHRONICLE_ID,
        createdBy: CREATOR_ID,
        number: 19,
        title: "Atomic night",
        date: "2026-08-25",
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DataError);
    expect(thrown).toMatchObject({ code: "permission_denied", userMessage: "You do not have permission to do that." });
    expect((thrown as Error).message).not.toContain("internal RLS details");
  });
});

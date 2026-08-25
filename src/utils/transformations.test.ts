import { describe, expect, it } from "vitest";
import {
  camelizeKeysDeep,
  groupBy,
  indexById,
  partitionPlayerVisibleRecords,
  resolveRelatedRecords,
  snakeCaseKeysDeep,
  sortByUpdatedAtDesc,
} from "./transformations";

describe("data transformations", () => {
  it("deeply converts database keys to camelCase without mutating the row", () => {
    const row = {
      chronicle_id: "chronicle-1",
      reveal_at: null,
      related_npcs: [{ npc_id: "agnes", display_label: "Ágnes Farkas" }],
    };

    const result = camelizeKeysDeep(row);

    expect(result).toEqual({
      chronicleId: "chronicle-1",
      revealAt: null,
      relatedNpcs: [{ npcId: "agnes", displayLabel: "Ágnes Farkas" }],
    });
    expect(row).toHaveProperty("chronicle_id");
  });

  it("deeply converts UI mutation payloads to snake_case", () => {
    expect(
      snakeCaseKeysDeep({
        chronicleId: "chronicle-1",
        updatedAt: "2026-08-24T12:00:00Z",
        relatedNpcs: [{ npcId: "agnes" }],
      }),
    ).toEqual({
      chronicle_id: "chronicle-1",
      updated_at: "2026-08-24T12:00:00Z",
      related_npcs: [{ npc_id: "agnes" }],
    });
  });

  it("preserves non-JSON value objects such as Date", () => {
    const date = new Date("2026-08-24T12:00:00Z");
    const result = camelizeKeysDeep({ updated_at: date });

    expect(result.updatedAt).toBe(date);
  });

  it("indexes and resolves relationships in requested order", () => {
    const records = [
      { id: "agnes", name: "Ágnes" },
      { id: "miklos", name: "Miklós" },
    ];

    expect(indexById(records).get("agnes")?.name).toBe("Ágnes");
    expect(resolveRelatedRecords(["miklos", "missing", "agnes"], records)).toEqual([
      records[1],
      records[0],
    ]);
  });

  it("groups records without changing their order", () => {
    const quests = [
      { id: "one", status: "ongoing" },
      { id: "two", status: "completed" },
      { id: "three", status: "ongoing" },
    ];

    const grouped = groupBy(quests, (quest) => quest.status);
    expect(grouped.get("ongoing")?.map((quest) => quest.id)).toEqual(["one", "three"]);
  });

  it("sorts a copy by updatedAt and leaves invalid timestamps last", () => {
    const records = [
      { id: "old", updatedAt: "2026-08-20T12:00:00Z" },
      { id: "invalid", updatedAt: "yesterday-ish" },
      { id: "new", updatedAt: "2026-08-24T12:00:00Z" },
      { id: "none", updatedAt: null },
    ];

    expect(sortByUpdatedAtDesc(records).map((record) => record.id)).toEqual([
      "new",
      "old",
      "invalid",
      "none",
    ]);
    expect(records[0].id).toBe("old");
  });

  it("never places another player's private row in either player partition", () => {
    const records = [
      { id: "shared", visibility: "shared" as const },
      { id: "mine", visibility: "private" as const, ownerId: "player-a" },
      { id: "theirs", visibility: "private" as const, ownerId: "player-b" },
    ];

    expect(partitionPlayerVisibleRecords(records, "player-a")).toEqual({
      shared: [records[0]],
      private: [records[1]],
    });
  });
});

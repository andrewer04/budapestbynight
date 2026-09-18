import { beforeEach, expect, it } from "vitest";
import { queryClient, queryKeys } from "./queryClient";
import { cacheWorldRecord } from "./worldCache";
import { getDemoState, resetDemoState } from "../services/demoStore";

beforeEach(() => { resetDemoState(); queryClient.clear(); });
it("updates list and detail revisions without touching another access scope", () => {
  const npc = getDemoState().npcs[0]!;
  const scope = queryKeys.root("user", npc.chronicleId, "access-v1");
  const list = [...scope, "world", { collections: "npcs", archived: "exclude" }];
  const detail = [...scope, "npc-detail", { id: npc.id }];
  const other = queryKeys.resource("other-user", npc.chronicleId, "access-v1", "npc-detail", { id: npc.id });
  queryClient.setQueryData(list, { npcs: [npc] });
  queryClient.setQueryData(detail, npc);
  queryClient.setQueryData(other, npc);
  const next = { ...npc, name: "Saved", revision: npc.revision + 1 };
  cacheWorldRecord(scope, "npcs", next);
  expect(queryClient.getQueryData(detail)).toEqual(next);
  expect(queryClient.getQueryData(list)).toEqual({ npcs: [next] });
  expect(queryClient.getQueryData(other)).toEqual(npc);
  queryClient.clear();
  cacheWorldRecord(scope, "npcs", next);
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
});

it("removes archived records from active lists but retains the direct detail", () => {
  const npc = getDemoState().npcs[0]!;
  const scope = queryKeys.root("user", npc.chronicleId, "access-v1");
  const list = [...scope, "world", { collections: "npcs", archived: "exclude" }];
  const detail = [...scope, "npc-detail", { id: npc.id }];
  queryClient.setQueryData(list, { npcs: [npc] });
  queryClient.setQueryData(detail, npc);
  const next = { ...npc, archivedAt: new Date().toISOString(), revision: npc.revision + 1 };
  cacheWorldRecord(scope, "npcs", next);
  expect(queryClient.getQueryData(list)).toEqual({ npcs: [] });
  expect(queryClient.getQueryData(detail)).toEqual(next);
});

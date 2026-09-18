import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ requireSupabase: vi.fn() }));
vi.mock("../lib/supabase", () => ({ isDemoMode: false, requireSupabase: mock.requireSupabase }));
import { worldService } from "./worldService";
import { inventoryService } from "./inventoryService";
import { boonService } from "./boonService";

function request() {
  const builder = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
    not: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(),
    then: (resolve: (result: { data: unknown[]; error: null }) => unknown) => Promise.resolve(resolve({ data: [], error: null })),
  };
  mock.requireSupabase.mockReturnValue({ from: vi.fn(() => builder) });
  return builder;
}
beforeEach(() => vi.clearAllMocks());

it.each([
  ["npcs", ["name", "alias", "faction", "relationship"]],
  ["locations", ["name", "district", "description_markdown"]],
  ["rules", ["title", "category", "rule_markdown"]],
] as const)("searches every displayed field in %s before taking a page", async (collection, fields) => {
  const query = request();
  await worldService.list("chronicle", { collections: [collection], query: "needle", limit: 25, offset: 25 });
  expect(query.or).toHaveBeenCalledWith(fields.map((field) => `${field}.ilike."%needle%"`).join(","));
  expect(query.range).toHaveBeenCalledWith(25, 50);
});

it("quotes filter grammar and escapes wildcard characters in search input", async () => {
  const query = request();
  await worldService.list("chronicle", { collections: ["npcs"], query: 'x%,name.eq.secret_("y")', limit: 25 });
  const filter = query.or.mock.calls[0]![0] as string;
  expect(filter).toContain('name.ilike."');
  expect(filter).toContain('\\\\%');
  expect(filter).toContain('\\\\_');
  expect(filter).toContain('\\"y\\"');
});

it("filters shared inventory by visibility and holder on the server", async () => {
  const query = request();
  await inventoryService.listPage("chronicle", { scope: "shared", searchFields: "shared", query: "keeper", limit: 25 });
  expect(query.eq).toHaveBeenCalledWith("visibility", "shared");
  expect(query.or).toHaveBeenCalledWith('name.ilike."%keeper%",description_markdown.ilike."%keeper%",holder.ilike."%keeper%"');
  expect(query.range).toHaveBeenCalledWith(0, 25);
});

it.each(["debtor", "creditor"] as const)("filters the %s boon view before pagination", async (party) => {
  const query = request();
  await boonService.listPage("chronicle", { party, subjectId: "subject", limit: 25 });
  expect(query.eq).toHaveBeenCalledWith(`${party}_subject_id`, "subject");
  expect(query.or).not.toHaveBeenCalled();
  expect(query.range).toHaveBeenCalledWith(0, 25);
});

it("preserves the name fallback when a member has no primary character", async () => {
  const query = request();
  await boonService.listPage("chronicle", { party: "debtor", partyLabel: "Réka Varga", limit: 25 });
  expect(query.eq).toHaveBeenCalledWith("debtor_label", "Réka Varga");
});

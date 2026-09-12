import type { ContentVisibility } from "../lib/database.types";
import type { PageOptions, SearchResult } from "../lib/models";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { requireText } from "../lib/validation";
import { DEMO_USER_ID, getDemoState } from "./demoStore";
import { paginate, unwrap } from "./serviceUtils";

export type SearchScope = "shared" | "private";

export const searchService = {
  async shared(chronicleId: string, query: string, options: PageOptions = {}): Promise<SearchResult[]> {
    const normalized = normalizeQuery(query);
    if (isDemoMode) return demoSharedSearch(chronicleId, normalized, options);
    return runSearch("search_shared_content", "shared", chronicleId, normalized, options);
  },

  async private(chronicleId: string, query: string, options: PageOptions = {}): Promise<SearchResult[]> {
    const normalized = normalizeQuery(query);
    if (isDemoMode) return demoPrivateSearch(chronicleId, normalized, options);
    return runSearch("search_private_content", "private", chronicleId, normalized, options);
  },
};

async function runSearch(
  rpc: "search_shared_content" | "search_private_content",
  scope: SearchScope,
  chronicleId: string,
  query: string,
  options: PageOptions,
): Promise<SearchResult[]> {
  const result = await requireSupabase().rpc(rpc, {
    p_chronicle_id: chronicleId,
    p_query: query,
    p_limit: Math.min(Math.max(options.limit ?? 25, 1), 100),
    p_offset: Math.max(options.offset ?? 0, 0),
  });
  return unwrap(result, `Could not search ${scope} content.`).map((row) => ({
    entityType: row.entity_type,
    entityId: row.entity_id,
    title: row.title,
    excerpt: row.excerpt,
    rank: row.rank,
    updatedAt: row.updated_at,
    scope,
  }));
}

function demoSharedSearch(chronicleId: string, query: string, options: PageOptions): SearchResult[] {
  const current = getDemoState();
  const candidates = [
    ...current.sessions.map((record) => hit("session", record.id, record.title, `${record.summary} ${record.plot} ${record.majorEvents.join(" ")}`, record.updatedAt, record.chronicleId, record.visibility, record.archivedAt, record.ownerId)),
    ...current.quests.map((record) => hit("quest", record.id, record.title, `${record.description} ${record.outcome ?? ""}`, record.updatedAt, record.chronicleId, record.visibility, record.archivedAt, record.ownerId)),
    ...current.npcs.map((record) => hit("npc", record.id, record.name, `${record.alias} ${record.faction} ${record.description}`, record.updatedAt, record.chronicleId, record.visibility, record.archivedAt, record.ownerId)),
    ...current.locations.map((record) => hit("location", record.id, record.name, `${record.district} ${record.description} ${record.importance}`, record.updatedAt, record.chronicleId, record.visibility, record.archivedAt, record.ownerId)),
    ...current.rules.map((record) => hit("homebrew_rule", record.id, record.title, `${record.category} ${record.body}`, record.updatedAt, record.chronicleId, record.visibility, record.archivedAt, record.ownerId)),
    ...current.inventory.map((record) => hit("inventory_item", record.id, record.name, `${record.description} ${record.category} ${record.notes}`, record.updatedAt, record.chronicleId, record.visibility, record.archivedAt, record.ownerId)),
  ];
  return paginate(
    candidates
      .filter((candidate) => candidate.chronicleId === chronicleId && candidate.visibility === "shared" && !candidate.archivedAt)
      .flatMap((candidate) => score(candidate, query, "shared")),
    options.limit ?? 25,
    options.offset,
  );
}

function demoPrivateSearch(chronicleId: string, query: string, options: PageOptions): SearchResult[] {
  const current = getDemoState();
  const candidates = [
    ...current.notes.map((record) => hit("private_note", record.id, record.title, `${record.body} ${record.tags.join(" ")}`, record.updatedAt, record.chronicleId, record.visibility, record.archivedAt, record.ownerId)),
    ...current.inventory.map((record) => hit("inventory_item", record.id, record.name, `${record.description} ${record.category} ${record.notes}`, record.updatedAt, record.chronicleId, record.visibility, record.archivedAt, record.ownerId)),
  ];
  return paginate(
    candidates
      .filter((candidate) => candidate.chronicleId === chronicleId && candidate.visibility === "private" && candidate.ownerId === DEMO_USER_ID && !candidate.archivedAt)
      .flatMap((candidate) => score(candidate, query, "private")),
    options.limit ?? 25,
    options.offset,
  );
}

function hit(
  entityType: string,
  entityId: string,
  title: string,
  text: string,
  updatedAt: string,
  chronicleId = getDemoState().chronicle.id,
  visibility: ContentVisibility = "shared",
  archivedAt: string | null = null,
  ownerId: string | null = null,
) {
  return { entityType, entityId, title, text, updatedAt, chronicleId, visibility, archivedAt, ownerId };
}

function score(candidate: ReturnType<typeof hit>, query: string, scope: SearchScope): SearchResult[] {
  const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const title = candidate.title.toLocaleLowerCase();
  const text = candidate.text.toLocaleLowerCase();
  if (!terms.every((term) => title.includes(term) || text.includes(term))) return [];
  const rank = terms.reduce((total, term) => total + (title.includes(term) ? 2 : 1), 0);
  return [{
    entityType: candidate.entityType,
    entityId: candidate.entityId,
    title: candidate.title,
    excerpt: candidate.text.slice(0, 280),
    rank,
    updatedAt: candidate.updatedAt,
    scope,
  }];
}

function normalizeQuery(query: string): string {
  return requireText(query, "Search", 200);
}

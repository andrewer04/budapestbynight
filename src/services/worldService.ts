import type { ContentVisibility, Json, Tables, TablesInsert, TablesUpdate } from "../lib/database.types";
import type {
  ArchiveFilter,
  CharacterRecord,
  HomebrewRuleRecord,
  LocationRecord,
  NpcRecord,
  PageOptions,
  SubjectRecord,
  VersionStamp,
  WishlistRecord,
} from "../lib/models";
import { DataError, StaleWriteError, permissionDenied, toDataError, validationError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { optionalText, requireText } from "../lib/validation";
import { getDemoState, newDemoId, updateDemoState, type DemoState } from "./demoStore";
import { textContainsFilter, mapContentMetadata, matchesVersion, nextVersion, requireAggregateRow, requireUpdatedRow, uniqueIds, unwrap } from "./serviceUtils";

export interface WorldData {
  subjects: SubjectRecord[];
  characters: CharacterRecord[];
  npcs: NpcRecord[];
  locations: LocationRecord[];
  wishlist: WishlistRecord[];
  rules: HomebrewRuleRecord[];
  hasMore?: boolean;
}

export type WorldCollection = "subjects" | "characters" | "npcs" | "locations" | "wishlist" | "rules";

export interface WorldListOptions extends PageOptions, ArchiveFilter {
  collections?: readonly WorldCollection[];
  query?: string;
}

interface BaseWorldInput {
  chronicleId: string;
  createdBy: string;
  visibility?: ContentVisibility;
  ownerId?: string | null;
  revealAt?: string | null;
}

export interface NpcInput extends BaseWorldInput {
  subjectId?: string;
  name: string;
  alias?: string;
  faction?: string;
  relationship?: string;
  status?: NpcRecord["status"];
  description?: string;
  firstAppearanceSessionId?: string | null;
  locationIds?: readonly string[];
}

export type NpcPatch = Partial<Omit<NpcInput, "chronicleId" | "createdBy" | "subjectId">>;

export interface LocationInput extends BaseWorldInput {
  name: string;
  district?: string;
  status?: string;
  description?: string;
  importance?: string;
  mapReference?: string | null;
}

export type LocationPatch = Partial<Omit<LocationInput, "chronicleId" | "createdBy">>;

export interface RuleInput extends BaseWorldInput {
  title: string;
  category?: string;
  body: string;
  rationale?: string;
  version?: string | null;
  revisionDate?: string;
  sourceUrl?: string | null;
}

export type RulePatch = Partial<Omit<RuleInput, "chronicleId" | "createdBy">>;

export interface CharacterInput extends BaseWorldInput {
  subjectId?: string;
  characterName: string;
  clan?: string | null;
  description?: string;
  background?: string;
  knownConnections?: string;
}

export type CharacterPatch = Partial<Omit<CharacterInput, "chronicleId" | "createdBy" | "subjectId">>;

export type GhoulInput = Omit<CharacterInput, "subjectId" | "visibility" | "ownerId" | "revealAt">;

export interface WishlistInput extends BaseWorldInput {
  name: string;
  description?: string;
  category?: string;
  priority?: WishlistRecord["priority"];
  requestedBySubjectId?: string | null;
  requestedBy?: string;
  status?: WishlistRecord["status"];
  estimatedCost?: string | null;
  lead?: string | null;
  relatedQuestId?: string | null;
  relatedLocationId?: string | null;
}

export type WishlistPatch = Partial<Omit<WishlistInput, "chronicleId" | "createdBy">>;

export const worldService = {
  async list(chronicleId: string, includeArchivedOrOptions: boolean | WorldListOptions = false): Promise<WorldData> {
    const options: WorldListOptions = typeof includeArchivedOrOptions === "boolean"
      ? { archived: includeArchivedOrOptions ? "include" : "exclude" }
      : includeArchivedOrOptions;
    const selected = new Set<WorldCollection>(options.collections ?? ["subjects", "characters", "npcs", "locations", "wishlist", "rules"]);
    const needsSubjects = selected.has("subjects") || selected.has("characters");
    const pageSize = options.limit === undefined ? null : Math.min(Math.max(1, options.limit), 100);
    const offset = Math.max(0, options.offset ?? 0);
    const queryText = options.query?.trim().toLocaleLowerCase() ?? "";
    const likeQuery = options.query?.trim().replaceAll("%", "\\%").replaceAll("_", "\\_");
    const page = <T,>(records: T[]): T[] => pageSize === null ? records : records.slice(offset, offset + pageSize + 1);
    const finish = <T,>(records: T[]): T[] => pageSize === null ? records : records.slice(0, pageSize);
    if (isDemoMode) {
      const current = getDemoState();
      const archive = <T extends { archivedAt?: string | null }>(rows: T[]) => options.archived === "include" ? rows
        : rows.filter((row) => options.archived === "only" ? Boolean(row.archivedAt) : !row.archivedAt);
      const matches = (values: Array<string | null | undefined>) => !queryText || values.some((value) => value?.toLocaleLowerCase().includes(queryText));
      const characters = selected.has("characters") ? page(archive(current.characters).filter((row) => matches([row.name, row.clan, row.description]))) : [];
      const npcs = selected.has("npcs") ? page(archive(current.npcs).filter((row) => matches([row.name, row.alias, row.faction, row.relationship]))) : [];
      const locations = selected.has("locations") ? page(archive(current.locations).filter((row) => matches([row.name, row.district, row.description]))) : [];
      const wishlist = selected.has("wishlist") ? page(archive(current.wishlist).filter((row) => matches([row.name, row.category]))) : [];
      const rules = selected.has("rules") ? page(archive(current.rules).filter((row) => matches([row.title, row.category, row.body]))) : [];
      const hasMore = pageSize !== null && [characters, npcs, locations, wishlist, rules].some((records) => records.length > pageSize);
      return {
        subjects: needsSubjects ? current.subjects : [],
        characters: finish(characters),
        npcs: finish(npcs),
        locations: finish(locations),
        wishlist: finish(wishlist),
        rules: finish(rules),
        hasMore,
      };
    }

    const client = requireSupabase();
    const applyPage = <T extends { range(from: number, to: number): T }>(request: T): T => pageSize === null ? request : request.range(offset, offset + pageSize);
    const applyArchive = <T extends { is(column: string, value: null): T; not(column: string, operator: string, value: null): T }>(request: T): T =>
      options.archived === "include" ? request : options.archived === "only" ? request.not("archived_at", "is", null) : request.is("archived_at", null);
    const loadSubjects = async () => {
      if (!needsSubjects) return [];
      let request = client.from("subjects").select("*").eq("chronicle_id", chronicleId).order("display_name").order("id");
      if (options.signal) request = request.abortSignal(options.signal);
      return unwrap(await request, "Could not load subjects.");
    };
    const loadCharacters = async () => {
      if (!selected.has("characters")) return [];
      let request = applyPage(applyArchive(client.from("characters").select("*").eq("chronicle_id", chronicleId))).order("character_name").order("id");
      if (likeQuery) request = request.or(textContainsFilter(["character_name", "clan", "description_markdown"], options.query!));
      if (options.signal) request = request.abortSignal(options.signal);
      return unwrap(await request, "Could not load characters.");
    };
    const loadNpcs = async () => {
      if (!selected.has("npcs")) return [];
      let request = applyPage(applyArchive(client.from("npcs").select("*").eq("chronicle_id", chronicleId))).order("name").order("id");
      if (likeQuery) request = request.or(textContainsFilter(["name", "alias", "faction", "relationship"], options.query!));
      if (options.signal) request = request.abortSignal(options.signal);
      return unwrap(await request, "Could not load NPCs.");
    };
    const loadLocations = async () => {
      if (!selected.has("locations")) return [];
      let request = applyPage(applyArchive(client.from("locations").select("*").eq("chronicle_id", chronicleId))).order("name").order("id");
      if (likeQuery) request = request.or(textContainsFilter(["name", "district", "description_markdown"], options.query!));
      if (options.signal) request = request.abortSignal(options.signal);
      return unwrap(await request, "Could not load locations.");
    };
    const loadWishlist = async () => {
      if (!selected.has("wishlist")) return [];
      let request = applyPage(applyArchive(client.from("wishlist_entries").select("*").eq("chronicle_id", chronicleId))).order("created_at", { ascending: false }).order("id");
      if (likeQuery) request = request.or(textContainsFilter(["name", "category"], options.query!));
      if (options.signal) request = request.abortSignal(options.signal);
      return unwrap(await request, "Could not load wishlist entries.");
    };
    const loadRules = async () => {
      if (!selected.has("rules")) return [];
      let request = applyPage(applyArchive(client.from("homebrew_rules").select("*").eq("chronicle_id", chronicleId))).order("title").order("id");
      if (likeQuery) request = request.or(textContainsFilter(["title", "category", "rule_markdown"], options.query!));
      if (options.signal) request = request.abortSignal(options.signal);
      return unwrap(await request, "Could not load homebrew rules.");
    };
    const [subjectRows, characterRows, npcRows, locationRows, wishlistRows, ruleRows] = await Promise.all([
      loadSubjects(), loadCharacters(), loadNpcs(), loadLocations(), loadWishlist(), loadRules(),
    ]);
    const subjects = subjectRows.map(mapSubject);
    const [npcs, locations] = await attachWorldLinks(npcRows, locationRows, chronicleId);
    const hasMore = pageSize !== null && [characterRows, npcRows, locationRows, wishlistRows, ruleRows].some((records) => records.length > pageSize);
    return {
      subjects,
      characters: finish(characterRows).map((row) => mapCharacter(row, subjects)),
      npcs: finish(npcs),
      locations: finish(locations),
      wishlist: finish(wishlistRows).map(mapWishlist),
      rules: finish(ruleRows).map(mapRule),
      hasMore,
    };
  },

  async getRule(chronicleId: string, id: string, signal?: AbortSignal): Promise<HomebrewRuleRecord | null> {
    if (isDemoMode) return getDemoState().rules.find((record) => record.chronicleId === chronicleId && record.id === id) ?? null;
    let request = requireSupabase().from("homebrew_rules").select("*").eq("chronicle_id", chronicleId).eq("id", id);
    if (signal) request = request.abortSignal(signal);
    const row = unwrap(await request.maybeSingle(), "Could not load the rule.");
    return row ? mapRule(row) : null;
  },

  async getCharacter(chronicleId: string, characterId: string, signal?: AbortSignal): Promise<CharacterRecord | null> {
    if (isDemoMode) {
      return getDemoState().characters.find((record) => record.chronicleId === chronicleId && record.id === characterId) ?? null;
    }
    let query = requireSupabase()
      .from("characters")
      .select("*")
      .eq("chronicle_id", chronicleId)
      .eq("id", characterId);
    if (signal) query = query.abortSignal(signal);
    const result = await query.maybeSingle();
    if (result.error) throw toDataError(result.error, "Could not load the primary character.");
    return result.data ? mapCharacter(result.data, []) : null;
  },

  async getNpc(chronicleId: string, npcId: string, signal?: AbortSignal): Promise<NpcRecord | null> {
    if (isDemoMode) return getDemoState().npcs.find((record) => record.chronicleId === chronicleId && record.id === npcId) ?? null;
    let query = requireSupabase().from("npcs").select("*").eq("chronicle_id", chronicleId).eq("id", npcId);
    if (signal) query = query.abortSignal(signal);
    const result = await query.maybeSingle();
    if (result.error) throw toDataError(result.error, "Could not load the NPC.");
    if (!result.data) return null;
    return (await attachWorldLinks([result.data], [], chronicleId))[0][0] ?? null;
  },

  async getLocation(chronicleId: string, locationId: string, signal?: AbortSignal): Promise<LocationRecord | null> {
    if (isDemoMode) return getDemoState().locations.find((record) => record.chronicleId === chronicleId && record.id === locationId) ?? null;
    let query = requireSupabase().from("locations").select("*").eq("chronicle_id", chronicleId).eq("id", locationId);
    if (signal) query = query.abortSignal(signal);
    const result = await query.maybeSingle();
    if (result.error) throw toDataError(result.error, "Could not load the location.");
    if (!result.data) return null;
    return (await attachWorldLinks([], [result.data], chronicleId))[1][0] ?? null;
  },

  async getNpcsByIds(chronicleId: string, npcIds: readonly string[], signal?: AbortSignal): Promise<NpcRecord[]> {
    const ids = [...new Set(npcIds)].filter(Boolean);
    if (!ids.length) return [];
    if (isDemoMode) return getDemoState().npcs.filter((record) => record.chronicleId === chronicleId && ids.includes(record.id));
    let query = requireSupabase().from("npcs").select("*").eq("chronicle_id", chronicleId).in("id", ids).order("name").order("id");
    if (signal) query = query.abortSignal(signal);
    return (await attachWorldLinks(unwrap(await query, "Could not load related NPCs."), [], chronicleId))[0];
  },

  async getLocationsByIds(chronicleId: string, locationIds: readonly string[], signal?: AbortSignal): Promise<LocationRecord[]> {
    const ids = [...new Set(locationIds)].filter(Boolean);
    if (!ids.length) return [];
    if (isDemoMode) return getDemoState().locations.filter((record) => record.chronicleId === chronicleId && ids.includes(record.id));
    let query = requireSupabase().from("locations").select("*").eq("chronicle_id", chronicleId).in("id", ids).order("name").order("id");
    if (signal) query = query.abortSignal(signal);
    return (await attachWorldLinks([], unwrap(await query, "Could not load related locations."), chronicleId))[1];
  },

  async createNpc(input: NpcInput): Promise<NpcRecord> {
    const values = normalizeNpcInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const subjectId = values.subject_id ?? newDemoId("subject");
      const record: NpcRecord = {
        id: newDemoId("npc"), chronicleId: input.chronicleId, createdBy: input.createdBy,
        createdAt: now, updatedAt: now, revision: 1, archivedAt: null,
        visibility: values.visibility ?? "shared", ownerId: values.owner_id ?? null, revealAt: values.reveal_at ?? null,
        subjectId, name: values.name, alias: values.alias ?? "", faction: values.faction ?? "",
        relationship: values.relationship ?? "", status: values.status ?? "unknown",
        description: values.description_markdown ?? "", firstAppearanceSessionId: values.first_appearance_session_id ?? null,
        imagePath: null, sessionIds: [], questIds: [], locationIds: uniqueIds(input.locationIds ?? []),
      };
      updateDemoState("world", (state) => reconcileNpcRelationships({
        ...state,
        npcs: [record, ...state.npcs],
        subjects: [{ id: subjectId, chronicleId: input.chronicleId, kind: "npc", name: record.name, historicalLabel: record.name, createdBy: input.createdBy, createdAt: now, updatedAt: now }, ...state.subjects],
      }, record));
      return record;
    }
    const locationIds = uniqueIds(input.locationIds ?? []);
    const row = requireAggregateRow<Tables<"npcs">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "npc",
        p_row: values as unknown as Json,
        p_links: { location_ids: locationIds },
        p_expected_revision: null,
        p_expected_updated_at: null,
      }),
      "NPC",
      undefined,
      "Could not create the NPC.",
    );
    return mapNpc(row, [], [], locationIds);
  },

  async updateNpc(npcId: string, patch: NpcPatch, expected: VersionStamp): Promise<NpcRecord> {
    if (isDemoMode) return updateDemoNpc(npcId, patch, expected);
    const row = requireAggregateRow<Tables<"npcs">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "npc",
        p_row: { id: npcId, ...normalizeNpcPatch(patch) } as unknown as Json,
        p_links: patch.locationIds === undefined ? {} : { location_ids: uniqueIds(patch.locationIds) },
        p_expected_revision: expected.revision,
        p_expected_updated_at: expected.updatedAt,
      }),
      "NPC",
      npcId,
      "Could not update the NPC.",
    );
    const [npcs] = await attachWorldLinks([row], [], row.chronicle_id);
    return npcs[0] as NpcRecord;
  },

  async archiveNpc(id: string, expected: VersionStamp): Promise<NpcRecord> { return setNpcArchived(id, expected, new Date().toISOString()); },
  async restoreNpc(id: string, expected: VersionStamp): Promise<NpcRecord> { return setNpcArchived(id, expected, null); },

  async createLocation(input: LocationInput): Promise<LocationRecord> {
    const values = normalizeLocationInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const record: LocationRecord = {
        id: newDemoId("location"), chronicleId: input.chronicleId, createdBy: input.createdBy,
        createdAt: now, updatedAt: now, revision: 1, archivedAt: null,
        visibility: values.visibility ?? "shared", ownerId: values.owner_id ?? null, revealAt: values.reveal_at ?? null,
        name: values.name, district: values.district ?? "", status: values.status ?? "",
        description: values.description_markdown ?? "", importance: values.importance_markdown ?? "", imagePath: null,
        npcIds: [], sessionIds: [], questIds: [],
      };
      updateDemoState("world", (state) => ({ ...state, locations: [record, ...state.locations] }));
      return record;
    }
    const row = requireAggregateRow<Tables<"locations">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "location",
        p_row: values as unknown as Json,
        p_links: {},
        p_expected_revision: null,
        p_expected_updated_at: null,
      }),
      "location",
      undefined,
      "Could not create the location.",
    );
    return mapLocation(row, [], [], []);
  },

  async updateLocation(locationId: string, patch: LocationPatch, expected: VersionStamp): Promise<LocationRecord> {
    if (isDemoMode) return updateDemoLocation(locationId, patch, expected);
    const row = requireAggregateRow<Tables<"locations">>(
      await requireSupabase().rpc("save_chronicle_aggregate", {
        p_entity_type: "location",
        p_row: { id: locationId, ...normalizeLocationPatch(patch) } as unknown as Json,
        p_links: {},
        p_expected_revision: expected.revision,
        p_expected_updated_at: expected.updatedAt,
      }),
      "location",
      locationId,
      "Could not update the location.",
    );
    const [, locations] = await attachWorldLinks([], [row], row.chronicle_id);
    return locations[0] as LocationRecord;
  },

  async archiveLocation(id: string, expected: VersionStamp): Promise<LocationRecord> { return setLocationArchived(id, expected, new Date().toISOString()); },
  async restoreLocation(id: string, expected: VersionStamp): Promise<LocationRecord> { return setLocationArchived(id, expected, null); },

  async createRule(input: RuleInput): Promise<HomebrewRuleRecord> {
    const values = normalizeRuleInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const record: HomebrewRuleRecord = {
        id: newDemoId("rule"), chronicleId: input.chronicleId, createdBy: input.createdBy,
        createdAt: now, updatedAt: now, revision: 1, archivedAt: null,
        visibility: values.visibility ?? "shared", ownerId: values.owner_id ?? null, revealAt: values.reveal_at ?? null,
        title: values.title, category: values.category ?? "", body: values.rule_markdown,
        rationale: values.rationale_markdown ?? "", version: values.version_label ?? null,
        revisionDate: values.revision_date ?? now.slice(0, 10), sourceUrl: values.official_rule_url ?? null,
      };
      updateDemoState("rules", (state) => ({ ...state, rules: [record, ...state.rules] }));
      return record;
    }
    const row = unwrap(await requireSupabase().from("homebrew_rules").insert(values).select("*").single(), "Could not create the rule.");
    return mapRule(row);
  },

  async updateRule(ruleId: string, patch: RulePatch, expected: VersionStamp): Promise<HomebrewRuleRecord> {
    if (isDemoMode) return updateDemoRule(ruleId, patch, expected);
    const client = requireSupabase();
    let query = client.from("homebrew_rules").update(normalizeRulePatch(patch)).eq("id", ruleId).eq("revision", expected.revision);
    if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
    return mapRule(requireUpdatedRow(await query.select("*").maybeSingle(), "homebrew rule", ruleId));
  },

  async archiveRule(id: string, expected: VersionStamp): Promise<HomebrewRuleRecord> { return setRuleArchived(id, expected, new Date().toISOString()); },
  async restoreRule(id: string, expected: VersionStamp): Promise<HomebrewRuleRecord> { return setRuleArchived(id, expected, null); },

  async createCharacter(input: CharacterInput): Promise<CharacterRecord> {
    const values = normalizeCharacterInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const subjectId = values.subject_id ?? newDemoId("subject");
      const record = mapDemoCharacter(newDemoId("character"), subjectId, values, now);
      updateDemoState("world", (state) => ({
        ...state,
        characters: [record, ...state.characters],
        subjects: [{ id: subjectId, chronicleId: input.chronicleId, kind: "character", name: record.name, historicalLabel: record.name, createdBy: input.createdBy, createdAt: now, updatedAt: now }, ...state.subjects],
      }));
      return record;
    }
    const row = unwrap(await requireSupabase().from("characters").insert(values).select("*").single(), "Could not create the character.");
    return mapCharacter(row, []);
  },

  async createGhoul(input: GhoulInput): Promise<CharacterRecord> {
    const characterName = requireText(input.characterName, "Character name", 120);
    const clan = optionalText(input.clan, 120);
    if (isDemoMode) {
      const primary = requireDemoGhoulPrimary(input.chronicleId);
      const now = new Date().toISOString();
      const subjectId = newDemoId("subject");
      const values = normalizeCharacterInput({ ...input, characterName, clan, subjectId, visibility: "shared" });
      values.player_profile_id = getDemoState().membership.profileId;
      values.character_kind = "ghoul";
      values.ghoul_master_character_id = primary.id;
      const record = mapDemoCharacter(newDemoId("character"), subjectId, values, now);
      updateDemoState("world", (state) => ({
        ...state,
        characters: [record, ...state.characters],
        subjects: [{ id: subjectId, chronicleId: input.chronicleId, kind: "character", name: record.name, historicalLabel: record.name, createdBy: input.createdBy, createdAt: now, updatedAt: now }, ...state.subjects],
      }));
      return record;
    }
    const row = unwrap(await requireSupabase().rpc("create_my_ghoul", {
      p_chronicle_id: input.chronicleId,
      p_character_name: characterName,
      p_clan: clan,
      p_description_markdown: input.description?.trim() ?? "",
      p_background_markdown: input.background?.trim() ?? "",
      p_known_connections_markdown: input.knownConnections?.trim() ?? "",
    }), "Could not create the ghoul.");
    return mapCharacter(row, []);
  },

  async claimGhoul(chronicleId: string, ghoulId: string): Promise<CharacterRecord> {
    if (isDemoMode) {
      const primary = requireDemoGhoulPrimary(chronicleId);
      const current = getDemoState();
      const ghoul = current.characters.find((character) => character.id === ghoulId && character.chronicleId === chronicleId);
      if (!ghoul) throw new DataError({ code: "not_found", message: "Ghoul not found.", status: 404 });
      if (ghoul.characterKind !== "ghoul" || ghoul.visibility !== "shared" || ghoul.archivedAt) throw validationError("Only an active shared ghoul may be claimed.");
      if (ghoul.profileId || ghoul.ghoulMasterCharacterId) throw new DataError({ code: "conflict", message: "Ghoul is already assigned.", status: 409 });
      const next = nextVersion({ ...ghoul, profileId: current.membership.profileId, ghoulMasterCharacterId: primary.id });
      updateDemoState("world", (state) => ({ ...state, characters: state.characters.map((character) => character.id === ghoulId ? next : character) }));
      return next;
    }
    const row = unwrap(await requireSupabase().rpc("claim_my_ghoul", { p_chronicle_id: chronicleId, p_ghoul_id: ghoulId }), "Could not claim the ghoul.");
    return mapCharacter(row, []);
  },

  async releaseGhoul(chronicleId: string, ghoulId: string): Promise<CharacterRecord> {
    if (isDemoMode) {
      const primary = requireDemoGhoulPrimary(chronicleId);
      const current = getDemoState();
      const ghoul = current.characters.find((character) => character.id === ghoulId && character.chronicleId === chronicleId);
      if (!ghoul) throw new DataError({ code: "not_found", message: "Ghoul not found.", status: 404 });
      if (ghoul.characterKind !== "ghoul" || ghoul.profileId !== current.membership.profileId || ghoul.ghoulMasterCharacterId !== primary.id) throw permissionDenied("Only the owning player may release this ghoul.");
      const next = nextVersion({ ...ghoul, profileId: null, ghoulMasterCharacterId: null });
      updateDemoState("world", (state) => ({ ...state, characters: state.characters.map((character) => character.id === ghoulId ? next : character) }));
      return next;
    }
    const row = unwrap(await requireSupabase().rpc("release_my_ghoul", { p_chronicle_id: chronicleId, p_ghoul_id: ghoulId }), "Could not release the ghoul.");
    return mapCharacter(row, []);
  },

  async updateCharacter(characterId: string, patch: CharacterPatch, expected: VersionStamp): Promise<CharacterRecord> {
    if (isDemoMode) return updateDemoCharacter(characterId, patch, expected);
    const client = requireSupabase();
    let query = client.from("characters").update(normalizeCharacterPatch(patch)).eq("id", characterId).eq("revision", expected.revision);
    if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
    return mapCharacter(requireUpdatedRow(await query.select("*").maybeSingle(), "character", characterId), []);
  },

  async archiveCharacter(id: string, expected: VersionStamp): Promise<CharacterRecord> { return setCharacterArchived(id, expected, new Date().toISOString()); },
  async restoreCharacter(id: string, expected: VersionStamp): Promise<CharacterRecord> { return setCharacterArchived(id, expected, null); },

  async createWishlist(input: WishlistInput): Promise<WishlistRecord> {
    const values = normalizeWishlistInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const record = mapDemoWishlist(newDemoId("wishlist"), values, now);
      updateDemoState("wishlist", (state) => ({ ...state, wishlist: [record, ...state.wishlist] }));
      return record;
    }
    return mapWishlist(unwrap(await requireSupabase().from("wishlist_entries").insert(values).select("*").single(), "Could not create the wishlist entry."));
  },

  async updateWishlist(id: string, patch: WishlistPatch, expected: VersionStamp): Promise<WishlistRecord> {
    if (isDemoMode) return updateDemoWishlist(id, patch, expected);
    const client = requireSupabase();
    let query = client.from("wishlist_entries").update(normalizeWishlistPatch(patch)).eq("id", id).eq("revision", expected.revision);
    if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
    return mapWishlist(requireUpdatedRow(await query.select("*").maybeSingle(), "wishlist entry", id));
  },

  async archiveWishlist(id: string, expected: VersionStamp): Promise<WishlistRecord> { return setWishlistArchived(id, expected, new Date().toISOString()); },
  async restoreWishlist(id: string, expected: VersionStamp): Promise<WishlistRecord> { return setWishlistArchived(id, expected, null); },
};

function normalizeNpcInput(input: NpcInput): TablesInsert<"npcs"> {
  return {
    chronicle_id: input.chronicleId, created_by: input.createdBy, subject_id: input.subjectId ?? crypto.randomUUID(),
    name: requireText(input.name, "Name", 120), alias: optionalText(input.alias, 160), faction: optionalText(input.faction, 160),
    relationship: optionalText(input.relationship, 300), status: input.status ?? "unknown",
    description_markdown: input.description?.trim() ?? "", first_appearance_session_id: input.firstAppearanceSessionId ?? null,
    visibility: input.visibility ?? "shared", owner_id: input.ownerId ?? null, reveal_at: input.revealAt ?? null,
  };
}

function normalizeNpcPatch(patch: NpcPatch): TablesUpdate<"npcs"> {
  const values: TablesUpdate<"npcs"> = {};
  if (patch.name !== undefined) values.name = requireText(patch.name, "Name", 120);
  if (patch.alias !== undefined) values.alias = optionalText(patch.alias, 160);
  if (patch.faction !== undefined) values.faction = optionalText(patch.faction, 160);
  if (patch.relationship !== undefined) values.relationship = optionalText(patch.relationship, 300);
  if (patch.status !== undefined) values.status = patch.status;
  if (patch.description !== undefined) values.description_markdown = patch.description.trim();
  if (patch.firstAppearanceSessionId !== undefined) values.first_appearance_session_id = patch.firstAppearanceSessionId;
  assignVisibility(values, patch);
  return values;
}

function normalizeLocationInput(input: LocationInput): TablesInsert<"locations"> {
  return {
    chronicle_id: input.chronicleId, created_by: input.createdBy, name: requireText(input.name, "Name", 160),
    district: optionalText(input.district, 160), status: optionalText(input.status, 160), description_markdown: input.description?.trim() ?? "",
    importance_markdown: input.importance?.trim() ?? "", map_reference: optionalText(input.mapReference, 500),
    visibility: input.visibility ?? "shared", owner_id: input.ownerId ?? null, reveal_at: input.revealAt ?? null,
  };
}

function normalizeLocationPatch(patch: LocationPatch): TablesUpdate<"locations"> {
  const values: TablesUpdate<"locations"> = {};
  if (patch.name !== undefined) values.name = requireText(patch.name, "Name", 160);
  if (patch.district !== undefined) values.district = optionalText(patch.district, 160);
  if (patch.status !== undefined) values.status = optionalText(patch.status, 160);
  if (patch.description !== undefined) values.description_markdown = patch.description.trim();
  if (patch.importance !== undefined) values.importance_markdown = patch.importance.trim();
  if (patch.mapReference !== undefined) values.map_reference = optionalText(patch.mapReference, 500);
  assignVisibility(values, patch);
  return values;
}

function normalizeRuleInput(input: RuleInput): TablesInsert<"homebrew_rules"> {
  return {
    chronicle_id: input.chronicleId, created_by: input.createdBy, title: requireText(input.title, "Title", 200),
    category: optionalText(input.category, 120), rule_markdown: requireText(input.body, "Rule text"), rationale_markdown: input.rationale?.trim() ?? "",
    version_label: optionalText(input.version, 40), revision_date: input.revisionDate ?? new Date().toISOString().slice(0, 10),
    official_rule_url: optionalText(input.sourceUrl, 500), visibility: input.visibility ?? "shared", owner_id: input.ownerId ?? null, reveal_at: input.revealAt ?? null,
  };
}

function normalizeRulePatch(patch: RulePatch): TablesUpdate<"homebrew_rules"> {
  const values: TablesUpdate<"homebrew_rules"> = {};
  if (patch.title !== undefined) values.title = requireText(patch.title, "Title", 200);
  if (patch.category !== undefined) values.category = optionalText(patch.category, 120);
  if (patch.body !== undefined) values.rule_markdown = requireText(patch.body, "Rule text");
  if (patch.rationale !== undefined) values.rationale_markdown = patch.rationale.trim();
  if (patch.version !== undefined) values.version_label = optionalText(patch.version, 40);
  if (patch.revisionDate !== undefined) values.revision_date = patch.revisionDate;
  if (patch.sourceUrl !== undefined) values.official_rule_url = optionalText(patch.sourceUrl, 500);
  assignVisibility(values, patch);
  return values;
}

function normalizeCharacterInput(input: CharacterInput): TablesInsert<"characters"> {
  return {
    chronicle_id: input.chronicleId,
    created_by: input.createdBy,
    subject_id: input.subjectId ?? crypto.randomUUID(),
    character_name: requireText(input.characterName, "Character name", 120),
    clan: optionalText(input.clan, 120),
    description_markdown: input.description?.trim() ?? "",
    background_markdown: input.background?.trim() ?? "",
    known_connections_markdown: input.knownConnections?.trim() ?? "",
    visibility: input.visibility ?? "shared",
    owner_id: input.ownerId ?? null,
    reveal_at: input.revealAt ?? null,
  };
}

function normalizeCharacterPatch(patch: CharacterPatch): TablesUpdate<"characters"> {
  const values: TablesUpdate<"characters"> = {};
  if (patch.characterName !== undefined) values.character_name = requireText(patch.characterName, "Character name", 120);
  if (patch.clan !== undefined) values.clan = optionalText(patch.clan, 120);
  if (patch.description !== undefined) values.description_markdown = patch.description.trim();
  if (patch.background !== undefined) values.background_markdown = patch.background.trim();
  if (patch.knownConnections !== undefined) values.known_connections_markdown = patch.knownConnections.trim();
  assignVisibility(values, patch);
  return values;
}

function normalizeWishlistInput(input: WishlistInput): TablesInsert<"wishlist_entries"> {
  return {
    chronicle_id: input.chronicleId,
    created_by: input.createdBy,
    name: requireText(input.name, "Name", 160),
    description_markdown: input.description?.trim() ?? "",
    category: optionalText(input.category, 120),
    priority: input.priority ?? "normal",
    requested_by_subject_id: input.requestedBySubjectId ?? null,
    requested_by_label: input.requestedBy?.trim() || "Coterie",
    status: input.status ?? "wanted",
    estimated_cost: optionalText(input.estimatedCost, 200),
    acquisition_lead: optionalText(input.lead, 500),
    related_quest_id: input.relatedQuestId ?? null,
    related_location_id: input.relatedLocationId ?? null,
    visibility: input.visibility ?? "shared",
    owner_id: input.ownerId ?? null,
    reveal_at: input.revealAt ?? null,
  };
}

function normalizeWishlistPatch(patch: WishlistPatch): TablesUpdate<"wishlist_entries"> {
  const values: TablesUpdate<"wishlist_entries"> = {};
  if (patch.name !== undefined) values.name = requireText(patch.name, "Name", 160);
  if (patch.description !== undefined) values.description_markdown = patch.description.trim();
  if (patch.category !== undefined) values.category = optionalText(patch.category, 120);
  if (patch.priority !== undefined) values.priority = patch.priority;
  if (patch.requestedBySubjectId !== undefined) values.requested_by_subject_id = patch.requestedBySubjectId;
  if (patch.requestedBy !== undefined) values.requested_by_label = patch.requestedBy.trim() || "Coterie";
  if (patch.status !== undefined) values.status = patch.status;
  if (patch.estimatedCost !== undefined) values.estimated_cost = optionalText(patch.estimatedCost, 200);
  if (patch.lead !== undefined) values.acquisition_lead = optionalText(patch.lead, 500);
  if (patch.relatedQuestId !== undefined) values.related_quest_id = patch.relatedQuestId;
  if (patch.relatedLocationId !== undefined) values.related_location_id = patch.relatedLocationId;
  assignVisibility(values, patch);
  return values;
}

function assignVisibility(values: TablesUpdate<"npcs"> | TablesUpdate<"locations"> | TablesUpdate<"homebrew_rules"> | TablesUpdate<"characters"> | TablesUpdate<"wishlist_entries">, patch: { visibility?: ContentVisibility; ownerId?: string | null; revealAt?: string | null }): void {
  if (patch.visibility !== undefined) values.visibility = patch.visibility;
  if (patch.ownerId !== undefined) values.owner_id = patch.ownerId;
  if (patch.revealAt !== undefined) values.reveal_at = patch.revealAt;
}

function mapSubject(row: Tables<"subjects">): SubjectRecord {
  return { id: row.id, chronicleId: row.chronicle_id, kind: row.kind === "player_character" ? "character" : "npc", name: row.display_name, historicalLabel: row.display_name, createdBy: row.created_by, createdAt: row.created_at, updatedAt: row.updated_at };
}

function mapCharacter(row: Tables<"characters">, subjects: SubjectRecord[]): CharacterRecord {
  return {
    ...mapContentMetadata(row), subjectId: row.subject_id, profileId: row.player_profile_id,
    characterKind: row.character_kind, ghoulMasterCharacterId: row.ghoul_master_character_id,
    name: subjects.find((subject) => subject.id === row.subject_id)?.name ?? row.character_name,
    clan: row.clan ?? "", concept: row.clan ?? "", description: row.description_markdown,
    background: row.background_markdown, knownConnections: row.known_connections_markdown,
    imagePath: null, npcIds: [], locationIds: [], questIds: [], sessionIds: [],
  };
}

function mapNpc(row: Tables<"npcs">, sessionIds: readonly string[], questIds: readonly string[], locationIds: readonly string[]): NpcRecord {
  return { ...mapContentMetadata(row), subjectId: row.subject_id, name: row.name, alias: row.alias ?? "", faction: row.faction ?? "", relationship: row.relationship ?? "", status: row.status, description: row.description_markdown, firstAppearanceSessionId: row.first_appearance_session_id, imagePath: null, sessionIds: uniqueIds(sessionIds), questIds: uniqueIds(questIds), locationIds: uniqueIds(locationIds) };
}

function mapLocation(row: Tables<"locations">, sessionIds: readonly string[], questIds: readonly string[], npcIds: readonly string[]): LocationRecord {
  return { ...mapContentMetadata(row), name: row.name, district: row.district ?? "", status: row.status ?? "", description: row.description_markdown, importance: row.importance_markdown, imagePath: null, sessionIds: uniqueIds(sessionIds), questIds: uniqueIds(questIds), npcIds: uniqueIds(npcIds) };
}

function mapWishlist(row: Tables<"wishlist_entries">): WishlistRecord {
  return { ...mapContentMetadata(row), name: row.name, description: row.description_markdown, category: row.category ?? "", priority: row.priority, requestedBy: row.requested_by_label, status: row.status, lead: row.acquisition_lead ?? "", requestedBySubjectId: row.requested_by_subject_id, estimatedCost: row.estimated_cost, relatedQuestId: row.related_quest_id, relatedLocationId: row.related_location_id };
}

function mapRule(row: Tables<"homebrew_rules">): HomebrewRuleRecord {
  return { ...mapContentMetadata(row), title: row.title, body: row.rule_markdown, category: row.category ?? "", rationale: row.rationale_markdown, version: row.version_label, revisionDate: row.revision_date, sourceUrl: row.official_rule_url };
}

async function attachWorldLinks(npcRows: Tables<"npcs">[], locationRows: Tables<"locations">[], chronicleId: string): Promise<[NpcRecord[], LocationRecord[]]> {
  const client = requireSupabase();
  const npcIds = npcRows.map((row) => row.id);
  const locationIds = locationRows.map((row) => row.id);
  const [sessionNpcsResult, questNpcsResult, npcLocationsResult, sessionLocationsResult, questLocationsResult] = await Promise.all([
    npcIds.length ? client.from("session_npcs").select("session_id,npc_id").eq("chronicle_id", chronicleId).in("npc_id", npcIds) : Promise.resolve({ data: [], error: null }),
    npcIds.length ? client.from("quest_npcs").select("quest_id,npc_id").eq("chronicle_id", chronicleId).in("npc_id", npcIds) : Promise.resolve({ data: [], error: null }),
    npcIds.length || locationIds.length ? client.from("npc_locations").select("npc_id,location_id").eq("chronicle_id", chronicleId) : Promise.resolve({ data: [], error: null }),
    locationIds.length ? client.from("session_locations").select("session_id,location_id").eq("chronicle_id", chronicleId).in("location_id", locationIds) : Promise.resolve({ data: [], error: null }),
    locationIds.length ? client.from("quest_locations").select("quest_id,location_id").eq("chronicle_id", chronicleId).in("location_id", locationIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const sessionNpcs = unwrap(sessionNpcsResult, "Could not load NPC session links.");
  const questNpcs = unwrap(questNpcsResult, "Could not load NPC quest links.");
  const npcLocations = unwrap(npcLocationsResult, "Could not load NPC location links.");
  const sessionLocations = unwrap(sessionLocationsResult, "Could not load location session links.");
  const questLocations = unwrap(questLocationsResult, "Could not load location quest links.");
  return [
    npcRows.map((row) => mapNpc(row, sessionNpcs.filter((link) => link.npc_id === row.id).map((link) => link.session_id), questNpcs.filter((link) => link.npc_id === row.id).map((link) => link.quest_id), npcLocations.filter((link) => link.npc_id === row.id).map((link) => link.location_id))),
    locationRows.map((row) => mapLocation(row, sessionLocations.filter((link) => link.location_id === row.id).map((link) => link.session_id), questLocations.filter((link) => link.location_id === row.id).map((link) => link.quest_id), npcLocations.filter((link) => link.location_id === row.id).map((link) => link.npc_id))),
  ];
}

function updateDemoNpc(id: string, patch: NpcPatch, expected: VersionStamp): NpcRecord {
  const record = getDemoState().npcs.find((item) => item.id === id);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("NPC", id);
  const values = normalizeNpcPatch(patch);
  const next = nextVersion({ ...record, name: values.name ?? record.name, alias: values.alias ?? record.alias, faction: values.faction ?? record.faction, relationship: values.relationship ?? record.relationship, status: values.status ?? record.status, description: values.description_markdown ?? record.description, firstAppearanceSessionId: values.first_appearance_session_id === undefined ? record.firstAppearanceSessionId : values.first_appearance_session_id, locationIds: patch.locationIds === undefined ? record.locationIds : uniqueIds(patch.locationIds), visibility: values.visibility ?? record.visibility, ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id, revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at });
  updateDemoState("world", (state) => reconcileNpcRelationships({
    ...state,
    npcs: state.npcs.map((item) => item.id === id ? next : item),
  }, next));
  return next;
}

function reconcileNpcRelationships(state: DemoState, npc: NpcRecord): DemoState {
  const locationIds = new Set(npc.locationIds);
  return {
    ...state,
    locations: state.locations.map((location) => {
      const npcIds = setInverseId(location.npcIds, npc.id, locationIds.has(location.id));
      return npcIds === location.npcIds ? location : { ...location, npcIds };
    }),
  };
}

function setInverseId(ids: string[], ownerId: string, include: boolean): string[] {
  const normalized = uniqueIds(ids);
  const includesOwner = normalized.includes(ownerId);
  if (include && includesOwner) return normalized.length === ids.length ? ids : normalized;
  if (include) return [...normalized, ownerId];
  if (!includesOwner) return normalized.length === ids.length ? ids : normalized;
  return normalized.filter((id) => id !== ownerId);
}

function updateDemoLocation(id: string, patch: LocationPatch, expected: VersionStamp): LocationRecord {
  const record = getDemoState().locations.find((item) => item.id === id);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("location", id);
  const values = normalizeLocationPatch(patch);
  const next = nextVersion({ ...record, name: values.name ?? record.name, district: values.district ?? record.district, status: values.status ?? record.status, description: values.description_markdown ?? record.description, importance: values.importance_markdown ?? record.importance, visibility: values.visibility ?? record.visibility, ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id, revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at });
  updateDemoState("world", (state) => ({ ...state, locations: state.locations.map((item) => item.id === id ? next : item) }));
  return next;
}

function updateDemoRule(id: string, patch: RulePatch, expected: VersionStamp): HomebrewRuleRecord {
  const record = getDemoState().rules.find((item) => item.id === id);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("homebrew rule", id);
  const values = normalizeRulePatch(patch);
  const next = nextVersion({ ...record, title: values.title ?? record.title, category: values.category ?? record.category, body: values.rule_markdown ?? record.body, rationale: values.rationale_markdown ?? record.rationale, version: values.version_label === undefined ? record.version : values.version_label, revisionDate: values.revision_date ?? record.revisionDate, sourceUrl: values.official_rule_url === undefined ? record.sourceUrl : values.official_rule_url, visibility: values.visibility ?? record.visibility, ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id, revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at });
  updateDemoState("rules", (state) => ({ ...state, rules: state.rules.map((item) => item.id === id ? next : item) }));
  return next;
}

function mapDemoCharacter(id: string, subjectId: string, values: TablesInsert<"characters">, now: string): CharacterRecord {
  return {
    id, subjectId, chronicleId: values.chronicle_id, profileId: values.player_profile_id ?? null,
    characterKind: values.character_kind ?? "player_character", ghoulMasterCharacterId: values.ghoul_master_character_id ?? null,
    name: values.character_name, clan: values.clan ?? "", concept: values.clan ?? "",
    description: values.description_markdown ?? "", background: values.background_markdown ?? "", knownConnections: values.known_connections_markdown ?? "",
    imagePath: null, npcIds: [], locationIds: [], questIds: [], sessionIds: [], createdBy: values.created_by ?? null,
    createdAt: now, updatedAt: now, revision: 1, archivedAt: null, visibility: values.visibility ?? "shared", ownerId: values.owner_id ?? null, revealAt: values.reveal_at ?? null,
  };
}

function requireDemoGhoulPrimary(chronicleId: string): CharacterRecord {
  const current = getDemoState();
  if (current.chronicle.id !== chronicleId || current.membership.chronicleId !== chronicleId || current.membership.status !== "active" || current.membership.role !== "player") {
    throw permissionDenied("Active Player membership is required to manage ghouls.");
  }
  const primary = current.characters.find((character) => character.id === current.membership.primaryCharacterId);
  if (!primary || primary.characterKind !== "player_character" || primary.profileId !== current.membership.profileId || primary.visibility !== "shared" || primary.archivedAt) {
    throw validationError("An active shared primary character is required to manage ghouls.");
  }
  return primary;
}

function updateDemoCharacter(id: string, patch: CharacterPatch, expected: VersionStamp): CharacterRecord {
  const record = getDemoState().characters.find((item) => item.id === id);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("character", id);
  const values = normalizeCharacterPatch(patch);
  const next = nextVersion({
    ...record,
    name: values.character_name ?? record.name,
    clan: values.clan ?? record.clan,
    concept: values.clan ?? record.concept,
    description: values.description_markdown ?? record.description,
    background: values.background_markdown ?? record.background,
    knownConnections: values.known_connections_markdown ?? record.knownConnections,
    visibility: values.visibility ?? record.visibility,
    ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id,
    revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at,
  });
  updateDemoState("world", (state) => ({ ...state, characters: state.characters.map((item) => item.id === id ? next : item) }));
  return next;
}

function mapDemoWishlist(id: string, values: TablesInsert<"wishlist_entries">, now: string): WishlistRecord {
  return {
    id, chronicleId: values.chronicle_id, createdBy: values.created_by ?? null, createdAt: now, updatedAt: now,
    revision: 1, archivedAt: null, visibility: values.visibility ?? "shared", ownerId: values.owner_id ?? null, revealAt: values.reveal_at ?? null,
    name: values.name, description: values.description_markdown ?? "", category: values.category ?? "", priority: values.priority ?? "normal",
    requestedBySubjectId: values.requested_by_subject_id ?? null, requestedBy: values.requested_by_label ?? "Coterie", status: values.status ?? "wanted",
    estimatedCost: values.estimated_cost ?? null, lead: values.acquisition_lead ?? "", relatedQuestId: values.related_quest_id ?? null, relatedLocationId: values.related_location_id ?? null,
  };
}

function updateDemoWishlist(id: string, patch: WishlistPatch, expected: VersionStamp): WishlistRecord {
  const record = getDemoState().wishlist.find((item) => item.id === id);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("wishlist entry", id);
  const values = normalizeWishlistPatch(patch);
  const next = nextVersion({
    ...record,
    name: values.name ?? record.name,
    description: values.description_markdown ?? record.description,
    category: values.category ?? record.category,
    priority: values.priority ?? record.priority,
    requestedBySubjectId: values.requested_by_subject_id === undefined ? record.requestedBySubjectId : values.requested_by_subject_id,
    requestedBy: values.requested_by_label ?? record.requestedBy,
    status: values.status ?? record.status,
    estimatedCost: values.estimated_cost === undefined ? record.estimatedCost : values.estimated_cost,
    lead: values.acquisition_lead ?? record.lead,
    relatedQuestId: values.related_quest_id === undefined ? record.relatedQuestId : values.related_quest_id,
    relatedLocationId: values.related_location_id === undefined ? record.relatedLocationId : values.related_location_id,
    visibility: values.visibility ?? record.visibility,
    ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id,
    revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at,
  });
  updateDemoState("wishlist", (state) => ({ ...state, wishlist: state.wishlist.map((item) => item.id === id ? next : item) }));
  return next;
}

async function setNpcArchived(id: string, expected: VersionStamp, archivedAt: string | null): Promise<NpcRecord> {
  if (isDemoMode) { const record = updateDemoNpc(id, {}, expected); const next = { ...record, archivedAt }; updateDemoState("world", (state) => ({ ...state, npcs: state.npcs.map((item) => item.id === id ? next : item) })); return next; }
  const client = requireSupabase(); let query = client.from("npcs").update({ archived_at: archivedAt }).eq("id", id).eq("revision", expected.revision); if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt); const row = requireUpdatedRow(await query.select("*").maybeSingle(), "NPC", id); return (await attachWorldLinks([row], [], row.chronicle_id))[0][0] as NpcRecord;
}
async function setLocationArchived(id: string, expected: VersionStamp, archivedAt: string | null): Promise<LocationRecord> {
  if (isDemoMode) { const record = updateDemoLocation(id, {}, expected); const next = { ...record, archivedAt }; updateDemoState("world", (state) => ({ ...state, locations: state.locations.map((item) => item.id === id ? next : item) })); return next; }
  const client = requireSupabase(); let query = client.from("locations").update({ archived_at: archivedAt }).eq("id", id).eq("revision", expected.revision); if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt); const row = requireUpdatedRow(await query.select("*").maybeSingle(), "location", id); return (await attachWorldLinks([], [row], row.chronicle_id))[1][0] as LocationRecord;
}
async function setRuleArchived(id: string, expected: VersionStamp, archivedAt: string | null): Promise<HomebrewRuleRecord> {
  if (isDemoMode) { const record = updateDemoRule(id, {}, expected); const next = { ...record, archivedAt }; updateDemoState("rules", (state) => ({ ...state, rules: state.rules.map((item) => item.id === id ? next : item) })); return next; }
  const client = requireSupabase(); let query = client.from("homebrew_rules").update({ archived_at: archivedAt }).eq("id", id).eq("revision", expected.revision); if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt); return mapRule(requireUpdatedRow(await query.select("*").maybeSingle(), "homebrew rule", id));
}
async function setCharacterArchived(id: string, expected: VersionStamp, archivedAt: string | null): Promise<CharacterRecord> {
  if (isDemoMode) { const record = updateDemoCharacter(id, {}, expected); const next = { ...record, archivedAt }; updateDemoState("world", (state) => ({ ...state, characters: state.characters.map((item) => item.id === id ? next : item) })); return next; }
  const client = requireSupabase(); let query = client.from("characters").update({ archived_at: archivedAt }).eq("id", id).eq("revision", expected.revision); if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt); return mapCharacter(requireUpdatedRow(await query.select("*").maybeSingle(), "character", id), []);
}
async function setWishlistArchived(id: string, expected: VersionStamp, archivedAt: string | null): Promise<WishlistRecord> {
  if (isDemoMode) { const record = updateDemoWishlist(id, {}, expected); const next = { ...record, archivedAt }; updateDemoState("wishlist", (state) => ({ ...state, wishlist: state.wishlist.map((item) => item.id === id ? next : item) })); return next; }
  const client = requireSupabase(); let query = client.from("wishlist_entries").update({ archived_at: archivedAt }).eq("id", id).eq("revision", expected.revision); if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt); return mapWishlist(requireUpdatedRow(await query.select("*").maybeSingle(), "wishlist entry", id));
}

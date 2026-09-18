import { useCallback, useMemo } from "react";
import type { SharedSearchHit } from "../components/SearchPanel";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { MembershipRole } from "../lib/database.types";
import { StaleWriteError, type DataError } from "../lib/errors";
import type {
  AttachmentRecord,
  ContentMetadata as DataMetadata,
  LocationRecord,
  Membership,
  NpcRecord,
  NoteLink,
  QuestRecord,
  SessionRecord,
  VersionStamp,
} from "../lib/models";
import type { Invitation } from "../services/membershipService";
import { inventoryService } from "../services/inventoryService";
import { noteService } from "../services/noteService";
import { sessionService } from "../services/sessionService";
import { questService } from "../services/questService";
import { worldService, type WorldCollection } from "../services/worldService";
import type {
  Attachment,
  Boon,
  Character,
  ChronicleInfo,
  ChronicleState,
  HomebrewRule,
  InventoryItem,
  Location,
  Note,
  Npc,
  Quest,
  Session,
  Visibility,
  WishlistItem,
} from "../types";
import { useActivity } from "./useActivity";
import { useAsyncResource } from "./useAsyncResource";
import { useBoons } from "./useBoons";
import { useInventory } from "./useInventory";
import { useMemberships } from "./useMemberships";
import { useNotes } from "./useNotes";
import { useQuests } from "./useQuests";
import { usePrivateSearch, useSharedSearch } from "./useSearch";
import { useSessions } from "./useSessions";
import { useUploads } from "./useUploads";
import { useWorld } from "./useWorld";

export interface PortalSessionActions {
  save(session: Session): Promise<void>;
  archive(session: Session): Promise<void>;
  restore(session: Session): Promise<void>;
  saveChronicle(chronicle: ChronicleInfo): Promise<void>;
  uploadAttachment(session: Session, file: File): Promise<void>;
  openAttachment(attachment: Attachment): Promise<string>;
}

export interface PortalQuestActions {
  save(quest: Quest): Promise<void>;
  archive(quest: Quest): Promise<void>;
  restore(quest: Quest): Promise<void>;
}

export interface PortalCoterieActions {
  saveInventory(item: InventoryItem): Promise<void>;
  archiveInventory(item: InventoryItem): Promise<void>;
  restoreInventory(item: InventoryItem): Promise<void>;
  saveBoon(boon: Boon): Promise<void>;
  archiveBoon(boon: Boon): Promise<void>;
  restoreBoon(boon: Boon): Promise<void>;
  saveCharacter(character: Character): Promise<void>;
  createGhoul(character: Character): Promise<void>;
  claimGhoul(character: Character): Promise<void>;
  releaseGhoul(character: Character): Promise<void>;
  archiveCharacter(character: Character): Promise<void>;
  restoreCharacter(character: Character): Promise<void>;
  saveWishlist(item: WishlistItem): Promise<void>;
  archiveWishlist(item: WishlistItem): Promise<void>;
  restoreWishlist(item: WishlistItem): Promise<void>;
}

export interface PortalMySpaceActions {
  saveNote(note: Note): Promise<void>;
  toggleNotePin(note: Note): Promise<void>;
  archiveNote(note: Note): Promise<void>;
  restoreNote(note: Note): Promise<void>;
  saveInventory(item: InventoryItem): Promise<void>;
  archiveInventory(item: InventoryItem): Promise<void>;
  restoreInventory(item: InventoryItem): Promise<void>;
  searchPrivate(query: string): Promise<Array<{ entityType: "note" | "inventory"; entityId: string }>>;
}

export interface PortalWorldActions {
  saveNpc(npc: Npc): Promise<void>;
  archiveNpc(npc: Npc): Promise<void>;
  restoreNpc(npc: Npc): Promise<void>;
  saveLocation(location: Location): Promise<void>;
  archiveLocation(location: Location): Promise<void>;
  restoreLocation(location: Location): Promise<void>;
  saveRule(rule: HomebrewRule): Promise<void>;
  archiveRule(rule: HomebrewRule): Promise<void>;
  restoreRule(rule: HomebrewRule): Promise<void>;
}

export type PortalResource = "activity" | "boons" | "inventory" | "memberships" | "notes" | "quests" | "sessions" | "uploads" | "world";

const EMPTY_CHRONICLE: ChronicleInfo = {
  id: "",
  name: "",
  slug: "",
  storySummary: "",
  nextSessionTitle: "",
  nextSessionAt: "",
  nextSessionLocation: "",
  nextSessionSummary: "",
};

function metadata(record: DataMetadata) {
  return {
    chronicleId: record.chronicleId,
    visibility: record.visibility as Visibility,
    ownerId: record.ownerId ?? undefined,
    createdBy: record.createdBy ?? undefined,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    archivedAt: record.archivedAt,
    revealAt: record.revealAt,
    revision: record.revision,
  };
}

function viewVersion(record: { revision?: number; updatedAt?: string }, cached: VersionStamp): VersionStamp {
  return {
    revision: record.revision ?? cached.revision,
    updatedAt: record.updatedAt ?? cached.updatedAt,
  };
}

function required<T extends VersionStamp & { id: string }>(records: readonly T[], id: string, label: string): T {
  const record = records.find((item) => item.id === id);
  if (!record) throw new Error(`${label} is no longer available. Refresh and try again.`);
  return record;
}

function existingForSave<T extends VersionStamp & { id: string }>(
  records: readonly T[],
  editorRecord: { id: string; revision?: number; updatedAt?: string },
  label: string,
): T | null {
  const record = records.find((item) => item.id === editorRecord.id);
  if (record) return record;
  if (editorRecord.revision !== undefined || editorRecord.updatedAt !== undefined) {
    throw new StaleWriteError(label, editorRecord.id);
  }
  return null;
}

function dateOnly(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${parsed.getFullYear()}-${month}-${day}`;
}

function attachmentParent(type: string): Attachment["parentType"] | null {
  if (type === "chronicle") return "chronicle";
  if (type === "inventory_item") return "inventory";
  if (type === "private_note") return "note";
  if (type === "homebrew_rule") return "rule";
  return type === "session" || type === "quest" || type === "character" || type === "npc" || type === "location" ? type : null;
}

export function usePortalState(resources?: ReadonlySet<PortalResource>, pathname = "/", routeSearch = "", currentSubjectId?: string) {
  const auth = useAuth();
  const chronicle = useChronicleContext();
  const enabled = (resource: PortalResource) => !resources || resources.has(resource);
  const routeParams = useMemo(() => new URLSearchParams(routeSearch), [routeSearch]);
  const page = Math.max(0, Math.floor(Number(routeParams.get("page") ?? "1") || 1) - 1);
  const pageSize = 25;
  const offset = page * pageSize;
  const archived = routeParams.get("archived") === "1" ? "only" as const : "exclude" as const;
  const questOwner = routeParams.get("owner");
  const sessionList = useSessions({ archived, limit: pageSize, offset }, enabled("sessions"));
  const isQuestBoard = pathname === "/quests";
  const questPage = (status: "upcoming" | "ongoing" | "completed") => Math.max(0, Math.floor(Number(routeParams.get(`${status}Page`) ?? "1") || 1) - 1);
  const questFilters = { archived, limit: pageSize, owner: questOwner || undefined, query: routeParams.get("q") ?? undefined };
  const questResource = useQuests({ ...questFilters, offset }, enabled("quests") && !isQuestBoard);
  const upcomingQuests = useQuests({ ...questFilters, status: "upcoming", offset: questPage("upcoming") * pageSize }, enabled("quests") && isQuestBoard);
  const ongoingQuests = useQuests({ ...questFilters, status: "ongoing", offset: questPage("ongoing") * pageSize }, enabled("quests") && isQuestBoard);
  const completedQuests = useQuests({ ...questFilters, status: "completed", offset: questPage("completed") * pageSize }, enabled("quests") && isQuestBoard);
  const questColumnResources = [upcomingQuests, ongoingQuests, completedQuests] as const;
  const questList = isQuestBoard ? {
    ...questResource,
    data: questColumnResources.flatMap((resource) => resource.quests),
    quests: questColumnResources.flatMap((resource) => resource.quests),
    loading: questColumnResources.some((resource) => resource.loading),
    refreshing: questColumnResources.some((resource) => resource.refreshing),
    error: questColumnResources.find((resource) => resource.error)?.error ?? null,
    hasMore: questColumnResources.some((resource) => resource.hasMore),
    retry: async () => { await Promise.all(questColumnResources.map((resource) => resource.retry())); },
  } : questResource;
  const noteList = useNotes({ archived: routeParams.get("filter") === "archived" ? "only" : "exclude", limit: pageSize, offset, ownerId: auth.user?.id, query: routeParams.get("q") ?? undefined, pinned: routeParams.get("filter") === "pinned" ? true : undefined }, enabled("notes"));
  const inventoryList = useInventory({ archived, limit: pageSize, offset, scope: pathname.startsWith("/my-space") ? "private" : "shared", ownerId: pathname.startsWith("/my-space") ? auth.user?.id : undefined, query: routeParams.get("q") ?? undefined, searchFields: pathname.startsWith("/my-space") ? "private" : "shared" }, enabled("inventory"));
  const boonView = routeParams.get("view");
  const boons = useBoons({ archived, limit: pageSize, offset, subjectId: boonView === "owed-by-me" || boonView === "owed-to-me" ? currentSubjectId : undefined, partyLabel: auth.profile?.displayName, party: boonView === "owed-by-me" ? "debtor" : boonView === "owed-to-me" ? "creditor" : undefined }, enabled("boons"));
  const worldCollections = useMemo<readonly WorldCollection[] | undefined>(() => {
    if (!resources) return undefined;
    if (pathname === "/") return ["wishlist", "npcs", "locations"];
    if (pathname.startsWith("/chronicle")) return ["npcs", "locations"];
    if (pathname.startsWith("/world/characters/")) return ["subjects", "characters"];
    if (pathname.startsWith("/coterie")) {
      const tab = routeParams.get("tab") ?? "inventory";
      if (tab === "boons") return ["subjects"];
      if (tab === "wishlist") return ["wishlist"];
      return [];
    }
    if (pathname.startsWith("/world/npcs/")) return ["locations"];
    if (pathname.startsWith("/world/locations/")) return ["npcs"];
    if (pathname.startsWith("/world")) {
      const tab = routeParams.get("tab") ?? "npcs";
      return tab === "characters" ? ["subjects", "characters"] : tab === "locations" ? ["locations"] : tab === "rules" ? ["rules"] : ["npcs"];
    }
    if (pathname.startsWith("/admin/members")) return ["subjects", "characters"];
    return undefined;
  }, [pathname, resources, routeParams]);
  const worldList = useWorld({ archived, collections: worldCollections, limit: pageSize, offset, query: routeParams.get("q") ?? undefined }, enabled("world"));
  const uploads = useUploads(undefined, true, enabled("uploads"));
  const activity = useActivity(50, enabled("activity"));
  const membershipResource = useMemberships(enabled("memberships"));
  const sharedSearch = useSharedSearch();
  const privateSearch = usePrivateSearch();
  const sessionDetailId = pathname.match(/^\/chronicle\/sessions\/([^/]+)$/)?.[1];
  const characterDetailId = pathname.match(/^\/world\/characters\/([^/]+)$/)?.[1];
  const npcDetailId = pathname.match(/^\/world\/npcs\/([^/]+)$/)?.[1];
  const locationDetailId = pathname.match(/^\/world\/locations\/([^/]+)$/)?.[1];
  const chronicleId = chronicle.activeChronicle?.id;
  const sessionDetail = useAsyncResource(
    (signal) => sessionDetailId ? sessionService.get(sessionDetailId, signal) : Promise.resolve(null),
    null,
    [sessionDetailId, chronicleId],
    "sessions",
    { enabled: Boolean(sessionDetailId && chronicleId), resourceKey: "session-detail", parameters: { id: sessionDetailId } },
  );
  const characterDetail = useAsyncResource(
    (signal) => characterDetailId && chronicleId ? worldService.getCharacter(chronicleId, characterDetailId, signal) : Promise.resolve(null),
    null,
    [characterDetailId, chronicleId],
    "world",
    { enabled: Boolean(characterDetailId && chronicleId), resourceKey: "character-detail", parameters: { id: characterDetailId } },
  );
  const npcDetail = useAsyncResource(
    (signal) => npcDetailId && chronicleId ? worldService.getNpc(chronicleId, npcDetailId, signal) : Promise.resolve(null),
    null,
    [npcDetailId, chronicleId],
    "world",
    { enabled: Boolean(npcDetailId && chronicleId), resourceKey: "npc-detail", parameters: { id: npcDetailId } },
  );
  const locationDetail = useAsyncResource(
    (signal) => locationDetailId && chronicleId ? worldService.getLocation(chronicleId, locationDetailId, signal) : Promise.resolve(null),
    null,
    [locationDetailId, chronicleId],
    "world",
    { enabled: Boolean(locationDetailId && chronicleId), resourceKey: "location-detail", parameters: { id: locationDetailId } },
  );
  const relatedNpcIds = useMemo(() => [...new Set([
    ...(characterDetail.data?.npcIds ?? []),
    ...(sessionDetail.data?.npcIds ?? []),
    ...(locationDetail.data?.npcIds ?? []),
  ])], [characterDetail.data, locationDetail.data, sessionDetail.data]);
  const relatedLocationIds = useMemo(() => [...new Set([
    ...(characterDetail.data?.locationIds ?? []),
    ...(sessionDetail.data?.locationIds ?? []),
    ...(npcDetail.data?.locationIds ?? []),
  ])], [characterDetail.data, npcDetail.data, sessionDetail.data]);
  const relatedQuestIds = useMemo(() => [...new Set([
    ...(characterDetail.data?.questIds ?? []),
    ...(sessionDetail.data?.questIds ?? []),
    ...(npcDetail.data?.questIds ?? []),
    ...(locationDetail.data?.questIds ?? []),
  ])], [characterDetail.data, locationDetail.data, npcDetail.data, sessionDetail.data]);
  const relatedSessionIds = useMemo(() => [...new Set([
    ...(characterDetail.data?.sessionIds ?? []),
    ...(npcDetail.data?.sessionIds ?? []),
    ...(locationDetail.data?.sessionIds ?? []),
  ])], [characterDetail.data, locationDetail.data, npcDetail.data]);
  const relatedNpcs = useAsyncResource<NpcRecord[]>(
    (signal) => chronicleId ? worldService.getNpcsByIds(chronicleId, relatedNpcIds, signal) : Promise.resolve([]),
    [],
    [chronicleId, relatedNpcIds.join(",")],
    "world",
    { enabled: Boolean(chronicleId && relatedNpcIds.length), resourceKey: "related-npcs", parameters: { ids: relatedNpcIds } },
  );
  const relatedLocations = useAsyncResource<LocationRecord[]>(
    (signal) => chronicleId ? worldService.getLocationsByIds(chronicleId, relatedLocationIds, signal) : Promise.resolve([]),
    [],
    [chronicleId, relatedLocationIds.join(",")],
    "world",
    { enabled: Boolean(chronicleId && relatedLocationIds.length), resourceKey: "related-locations", parameters: { ids: relatedLocationIds } },
  );
  const relatedQuests = useAsyncResource<QuestRecord[]>(
    (signal) => chronicleId ? questService.getMany(chronicleId, relatedQuestIds, signal) : Promise.resolve([]),
    [],
    [chronicleId, relatedQuestIds.join(",")],
    "quests",
    { enabled: Boolean(chronicleId && relatedQuestIds.length), resourceKey: "related-quests", parameters: { ids: relatedQuestIds } },
  );
  const relatedSessions = useAsyncResource<SessionRecord[]>(
    (signal) => chronicleId ? sessionService.getMany(chronicleId, relatedSessionIds, signal) : Promise.resolve([]),
    [],
    [chronicleId, relatedSessionIds.join(",")],
    "sessions",
    { enabled: Boolean(chronicleId && relatedSessionIds.length), resourceKey: "related-sessions", parameters: { ids: relatedSessionIds } },
  );

  const noteDetailId = pathname === "/my-space" ? routeParams.get("note") : null;
  const noteDetail = useAsyncResource(
    (signal) => chronicleId && noteDetailId ? noteService.get(chronicleId, noteDetailId, signal) : Promise.resolve(null),
    null, [chronicleId, noteDetailId], "notes",
    { enabled: Boolean(chronicleId && noteDetailId), resourceKey: "note-detail", parameters: { id: noteDetailId } },
  );
  const selectedRecordId = routeParams.get("record");
  const selectedQuest = useAsyncResource(
    async (signal) => chronicleId && selectedRecordId ? (await questService.getMany(chronicleId, [selectedRecordId], signal))[0] ?? null : null,
    null, [chronicleId, selectedRecordId], "quests",
    { enabled: Boolean(chronicleId && selectedRecordId && pathname === "/quests"), resourceKey: "quest-detail", parameters: { id: selectedRecordId } },
  );
  const selectedInventory = useAsyncResource(
    (signal) => chronicleId && selectedRecordId ? inventoryService.get(chronicleId, selectedRecordId, signal) : Promise.resolve(null),
    null, [chronicleId, selectedRecordId], "inventory",
    { enabled: Boolean(chronicleId && selectedRecordId && pathname === "/coterie"), resourceKey: "inventory-detail", parameters: { id: selectedRecordId } },
  );
  const selectedRule = useAsyncResource(
    (signal) => chronicleId && selectedRecordId ? worldService.getRule(chronicleId, selectedRecordId, signal) : Promise.resolve(null),
    null, [chronicleId, selectedRecordId], "world",
    { enabled: Boolean(chronicleId && selectedRecordId && pathname === "/world"), resourceKey: "rule-detail", parameters: { id: selectedRecordId } },
  );
  const inventory = { ...inventoryList, inventory: useMemo(() => mergeRecords(inventoryList.inventory, pathname === "/coterie" ? [selectedInventory.data] : []), [inventoryList.inventory, pathname, selectedInventory.data]) };
  // Keep detail records outside paginated caches, including during refresh.
  const sessions = { ...sessionList, sessions: useMemo(() => mergeRecords(sessionList.sessions, sessionDetailId ? [sessionDetail.data] : [], relatedSessions.data), [sessionList.sessions, sessionDetailId, sessionDetail.data, relatedSessions.data]) };
  const quests = { ...questList, quests: useMemo(() => mergeRecords(questList.quests, relatedQuests.data, pathname === "/quests" ? [selectedQuest.data] : []), [questList.quests, relatedQuests.data, pathname, selectedQuest.data]) };
  const notes = { ...noteList, notes: useMemo(() => mergeRecords(noteList.notes, noteDetailId ? [noteDetail.data] : []), [noteList.notes, noteDetailId, noteDetail.data]) };
  const world = { ...worldList,
    rules: useMemo(() => mergeRecords(worldList.rules, pathname === "/world" ? [selectedRule.data] : []), [worldList.rules, pathname, selectedRule.data]),
    characters: useMemo(() => mergeRecords(worldList.characters, characterDetailId ? [characterDetail.data] : []), [worldList.characters, characterDetailId, characterDetail.data]),
    npcs: useMemo(() => mergeRecords(worldList.npcs, npcDetailId ? [npcDetail.data] : [], relatedNpcs.data), [worldList.npcs, npcDetailId, npcDetail.data, relatedNpcs.data]),
    locations: useMemo(() => mergeRecords(worldList.locations, locationDetailId ? [locationDetail.data] : [], relatedLocations.data), [worldList.locations, locationDetailId, locationDetail.data, relatedLocations.data]),
  };

  const state = useMemo<ChronicleState>(() => {
    const active = chronicle.activeChronicle;
    const memberNames = new Map(membershipResource.members.map((member) => [member.profileId, member.profile?.displayName ?? "Chronicle member"]));
    if (auth.profile) memberNames.set(auth.profile.id, auth.profile.displayName);
    const sessionLabels = new Map(sessions.sessions.map((record) => [record.id, `Session ${record.number} — ${record.title}`]));
    const questLabels = new Map(quests.quests.map((record) => [record.id, record.title]));
    const npcLabels = new Map(world.npcs.map((record) => [record.id, record.name]));
    const locationLabels = new Map(world.locations.map((record) => [record.id, record.name]));
    const labelFor = (type: string, id: string) => type === "session" ? sessionLabels.get(id) : type === "quest" ? questLabels.get(id) : type === "npc" ? npcLabels.get(id) : locationLabels.get(id);

    return {
      chronicle: active ? {
        id: active.id,
        name: active.name,
        slug: active.slug ?? "",
        storySummary: active.storySummary ?? active.description,
        nextSessionTitle: active.nextSessionTitle ?? "",
        nextSessionAt: active.nextSessionAt ?? "",
        nextSessionLocation: active.nextSessionLocation ?? "",
        nextSessionSummary: active.nextSessionSummary ?? "",
        updatedAt: active.updatedAt,
      } : EMPTY_CHRONICLE,
      sessions: sessions.sessions.map((record) => ({
        ...metadata(record), id: record.id, number: record.number, title: record.title, date: record.date,
        summary: record.summary, plot: record.plot, majorEvents: record.majorEvents, questIds: record.questIds, npcIds: record.npcIds,
        locationIds: record.locationIds, author: memberNames.get(record.createdBy ?? "") ?? "Chronicle member", updated: record.updatedAt,
      })),
      quests: quests.quests.map((record) => ({
        ...metadata(record), id: record.id, title: record.title, description: record.description, priority: record.priority,
        status: record.status, owner: record.owner, location: record.location || locationLabels.get(record.locationIds[0] ?? "") || "",
        npcIds: record.npcIds, sessionIds: record.sessionIds, due: record.due ?? undefined, outcome: record.outcome ?? undefined,
      })),
      notes: notes.notes.map((record) => ({
        ...metadata(record), id: record.id, title: record.title, body: record.body, tags: record.tags, pinned: record.pinned,
        archived: Boolean(record.archivedAt), visibility: "private" as const, ownerId: record.ownerId ?? auth.user?.id ?? "",
        updated: record.updatedAt, links: record.links.map((link) => ({ ...link, label: labelFor(link.type, link.id) ?? link.id })),
      })),
      inventory: inventory.inventory.map((record) => ({
        ...metadata(record), id: record.id, name: record.name, description: record.description, quantity: record.quantity,
        category: record.category, holder: record.holder, acquisition: record.acquisition,
        visibility: record.visibility as InventoryItem["visibility"], relatedSession: record.relatedSessionId ?? undefined,
        notes: record.notes || undefined,
      })),
      boons: boons.boons.map((record) => ({
        ...metadata(record), id: record.id, debtor: record.debtor, creditor: record.creditor,
        debtorSubjectId: record.debtorSubjectId, creditorSubjectId: record.creditorSubjectId,
        severity: ({ trivial: "Trivial", minor: "Minor", major: "Major", life: "Life" } as const)[record.severity],
        status: ({ owed: "Owed", called_in: "Called in", fulfilled: "Fulfilled", disputed: "Disputed" } as const)[record.status],
        reason: record.reason, date: record.date, relatedSession: record.relatedSessionId ?? undefined, notes: record.notes || undefined,
      })),
      characters: world.characters.map((record) => ({
        ...metadata(record), id: record.id, subjectId: record.subjectId, profileId: record.profileId ?? undefined,
        characterKind: record.characterKind, ghoulMasterCharacterId: record.ghoulMasterCharacterId ?? undefined,
        characterName: record.name, playerDisplayName: record.profileId ? memberNames.get(record.profileId) : undefined,
        archetype: record.concept || record.clan, description: record.description, background: record.background || undefined,
        knownConnections: record.knownConnections || undefined,
        portraitUrl: record.imagePath ?? undefined, npcIds: record.npcIds, locationIds: record.locationIds,
        questIds: record.questIds, sessionIds: record.sessionIds,
      })),
      npcs: world.npcs.map((record) => ({
        ...metadata(record), id: record.id, subjectId: record.subjectId, name: record.name, alias: record.alias, faction: record.faction,
        relationship: record.relationship, status: ({ active: "Active", missing: "Missing", dead: "Dead", unknown: "Unknown" } as const)[record.status],
        description: record.description, firstAppearance: sessionLabels.get(record.firstAppearanceSessionId ?? record.sessionIds[0] ?? "") ?? "",
        locationIds: record.locationIds, sessionIds: record.sessionIds, questIds: record.questIds, image: record.imagePath ?? undefined,
      })),
      locations: world.locations.map((record) => ({
        ...metadata(record), id: record.id, name: record.name, district: record.district, status: record.status,
        description: record.description, importance: record.importance, npcIds: record.npcIds, sessionIds: record.sessionIds,
        questIds: record.questIds, image: record.imagePath ?? undefined,
      })),
      wishlist: world.wishlist.map((record) => ({
        ...metadata(record), id: record.id, name: record.name, description: record.description || undefined, category: record.category,
        priority: record.priority, requestedBy: record.requestedBy,
        status: ({ wanted: "Wanted", researching: "Researching", acquired: "Acquired", unavailable: "Unavailable" } as const)[record.status],
        lead: record.lead, relatedQuestId: record.relatedQuestId ?? undefined, relatedLocationId: record.relatedLocationId ?? undefined,
      })),
      rules: world.rules.map((record) => ({
        ...metadata(record), id: record.id, title: record.title, category: record.category, text: record.body,
        rationale: record.rationale || undefined, version: record.version ?? undefined, updated: record.revisionDate,
        sourceUrl: record.sourceUrl ?? undefined,
      })),
      attachments: uploads.attachments.flatMap((record) => {
        const parentType = attachmentParent(record.entityType);
        return parentType ? [{
          ...metadata(record), id: record.id, bucket: record.bucket, storagePath: record.storagePath, fileName: record.filename,
          mimeType: record.mimeType, sizeBytes: record.sizeBytes, parentType, parentId: record.entityId,
        }] : [];
      }),
      activityEvents: activity.activity.map((record) => ({
        id: record.id, chronicleId: record.chronicleId, actorId: record.actorId ?? "",
        action: record.action === "created" || record.action === "archived" || record.action === "restored" ? record.action : "updated",
        entityType: record.entityType, entityId: record.entityId, summary: record.entityTitle, createdAt: record.createdAt,
      })),
    };
  }, [activity.activity, auth.profile, auth.user?.id, boons.boons, chronicle.activeChronicle, inventory.inventory, membershipResource.members, notes.notes, quests.quests, sessions.sessions, uploads.attachments, world.characters, world.locations, world.npcs, world.rules, world.wishlist]);

  const saveInventory = useCallback(async (item: InventoryItem) => {
    const existing = existingForSave(inventory.inventory, item, "inventory item");
    const values = { name: item.name, description: item.description, quantity: item.quantity, category: item.category, holder: item.holder, acquisition: item.acquisition, notes: item.notes ?? "", relatedSessionId: item.relatedSession ?? null, visibility: item.visibility, ownerId: item.visibility === "private" ? item.ownerId ?? auth.user?.id ?? null : null, revealAt: item.revealAt ?? null };
    if (existing) await inventory.update(existing.id, values, viewVersion(item, existing)); else await inventory.create(values);
  }, [auth.user?.id, inventory.create, inventory.inventory, inventory.update]);

  const archiveInventory = useCallback(async (item: InventoryItem) => { const record = required(inventory.inventory, item.id, "Inventory item"); await inventory.archive(record.id, viewVersion(item, record)); }, [inventory.archive, inventory.inventory]);
  const restoreInventory = useCallback(async (item: InventoryItem) => { const record = required(inventory.inventory, item.id, "Inventory item"); await inventory.restore(record.id, viewVersion(item, record)); }, [inventory.inventory, inventory.restore]);

  const sessionActions = useMemo<PortalSessionActions>(() => ({
    save: async (session) => {
      const existing = existingForSave(sessions.sessions, session, "session");
      const values = { number: session.number, title: session.title, date: dateOnly(session.date), summary: session.summary, plot: session.plot, majorEvents: session.majorEvents, questIds: session.questIds, npcIds: session.npcIds, locationIds: session.locationIds, visibility: session.visibility ?? "shared", ownerId: session.visibility === "private" ? session.ownerId ?? auth.user?.id ?? null : null, revealAt: session.revealAt ?? null };
      if (existing) await sessions.update(existing.id, values, viewVersion(session, existing)); else await sessions.create(values);
    },
    archive: async (session) => { const record = required(sessions.sessions, session.id, "Session"); await sessions.archive(record.id, viewVersion(session, record)); },
    restore: async (session) => { const record = required(sessions.sessions, session.id, "Session"); await sessions.restore(record.id, viewVersion(session, record)); },
    saveChronicle: async (value) => { await chronicle.updateChronicle({ name: value.name, summary: value.storySummary, nextSessionTitle: value.nextSessionTitle || null, nextSessionAt: value.nextSessionAt || null, nextSessionLocation: value.nextSessionLocation || null, nextSessionNote: value.nextSessionSummary || null }, value.updatedAt); },
    uploadAttachment: async (session, file) => { await uploads.upload({ file, kind: "handout", parent: { type: "session", id: session.id }, visibility: session.visibility ?? "shared", ownerId: session.visibility === "private" ? session.ownerId ?? auth.user?.id ?? null : null, revealAt: session.revealAt ?? null }); },
    openAttachment: async (attachment) => {
      if (attachment.signedUrl) return attachment.signedUrl;
      const record = required(uploads.attachments, attachment.id, "Attachment") as AttachmentRecord;
      return uploads.createSignedUrl(record);
    },
  }), [auth.user?.id, chronicle.updateChronicle, sessions.archive, sessions.create, sessions.restore, sessions.sessions, sessions.update, uploads.attachments, uploads.createSignedUrl, uploads.upload]);

  const questActions = useMemo<PortalQuestActions>(() => ({
    save: async (quest) => {
      const existing = existingForSave(quests.quests, quest, "quest");
      const matchedLocation = world.locations.find((location) => location.id === quest.location || location.name === quest.location);
      const values = { title: quest.title, description: quest.description, priority: quest.priority, status: quest.status, owner: quest.owner, location: quest.location, due: quest.due ?? null, outcome: quest.outcome ?? null, npcIds: quest.npcIds, locationIds: matchedLocation ? [matchedLocation.id] : [], visibility: quest.visibility ?? "shared", ownerId: quest.visibility === "private" ? quest.ownerId ?? auth.user?.id ?? null : null, revealAt: quest.revealAt ?? null };
      if (existing) await quests.update(existing.id, values, viewVersion(quest, existing)); else await quests.create(values);
    },
    archive: async (quest) => { const record = required(quests.quests, quest.id, "Quest"); await quests.archive(record.id, viewVersion(quest, record)); },
    restore: async (quest) => { const record = required(quests.quests, quest.id, "Quest"); await quests.restore(record.id, viewVersion(quest, record)); },
  }), [auth.user?.id, quests.archive, quests.create, quests.quests, quests.restore, quests.update, world.locations]);

  const coterieActions = useMemo<PortalCoterieActions>(() => ({
    saveInventory, archiveInventory, restoreInventory,
    saveBoon: async (boon) => {
      const existing = existingForSave(boons.boons, boon, "boon");
      const debtorSubjectId = boon.debtorSubjectId ?? world.subjects.find((subject) => subject.name === boon.debtor)?.id;
      const creditorSubjectId = boon.creditorSubjectId ?? world.subjects.find((subject) => subject.name === boon.creditor)?.id;
      if (!debtorSubjectId || !creditorSubjectId) throw new Error("Choose a valid debtor and creditor.");
      const values = { debtorSubjectId, creditorSubjectId, debtor: boon.debtor, creditor: boon.creditor, severity: boon.severity.toLocaleLowerCase() as "trivial" | "minor" | "major" | "life", status: boon.status.toLocaleLowerCase().replace(" ", "_") as "owed" | "called_in" | "fulfilled" | "disputed", reason: boon.reason, date: dateOnly(boon.date), relatedSessionId: boon.relatedSession ?? null, notes: boon.notes ?? "", visibility: boon.visibility ?? "shared", ownerId: boon.visibility === "private" ? boon.ownerId ?? auth.user?.id ?? null : null, revealAt: boon.revealAt ?? null };
      if (existing) await boons.update(existing.id, values, viewVersion(boon, existing)); else await boons.create(values);
    },
    archiveBoon: async (boon) => { const record = required(boons.boons, boon.id, "Boon"); await boons.archive(record.id, viewVersion(boon, record)); },
    restoreBoon: async (boon) => { const record = required(boons.boons, boon.id, "Boon"); await boons.restore(record.id, viewVersion(boon, record)); },
    saveCharacter: async (character) => {
      const existing = existingForSave(world.characters, character, "character");
      const values = { characterName: character.characterName, clan: character.archetype || null, description: character.description, background: character.background ?? "", knownConnections: character.knownConnections ?? existing?.knownConnections ?? "", visibility: character.visibility ?? "shared", ownerId: character.visibility === "private" ? character.ownerId ?? auth.user?.id ?? null : null, revealAt: character.revealAt ?? null };
      if (existing) await world.updateCharacter(existing.id, values, viewVersion(character, existing)); else await world.createCharacter(values);
    },
    createGhoul: async (ghoul) => {
      await world.createGhoul({ characterName: ghoul.characterName, clan: ghoul.archetype || null, description: ghoul.description, background: ghoul.background ?? "", knownConnections: "" });
    },
    claimGhoul: async (ghoul) => { await world.claimGhoul(ghoul.id); },
    releaseGhoul: async (ghoul) => { await world.releaseGhoul(ghoul.id); },
    archiveCharacter: async (character) => { const record = required(world.characters, character.id, "Character"); await world.archiveCharacter(record.id, viewVersion(character, record)); },
    restoreCharacter: async (character) => { const record = required(world.characters, character.id, "Character"); await world.restoreCharacter(record.id, viewVersion(character, record)); },
    saveWishlist: async (item) => {
      const existing = existingForSave(world.wishlist, item, "wishlist entry");
      const values = { name: item.name, description: item.description ?? "", category: item.category, priority: item.priority, requestedBySubjectId: existing?.requestedBySubjectId ?? null, requestedBy: item.requestedBy, status: item.status.toLocaleLowerCase() as "wanted" | "researching" | "acquired" | "unavailable", estimatedCost: existing?.estimatedCost ?? null, lead: item.lead, relatedQuestId: item.relatedQuestId ?? null, relatedLocationId: item.relatedLocationId ?? null, visibility: item.visibility ?? "shared", ownerId: item.visibility === "private" ? item.ownerId ?? auth.user?.id ?? null : null, revealAt: item.revealAt ?? null };
      if (existing) await world.updateWishlist(existing.id, values, viewVersion(item, existing)); else await world.createWishlist(values);
    },
    archiveWishlist: async (item) => { const record = required(world.wishlist, item.id, "Wishlist entry"); await world.archiveWishlist(record.id, viewVersion(item, record)); },
    restoreWishlist: async (item) => { const record = required(world.wishlist, item.id, "Wishlist entry"); await world.restoreWishlist(record.id, viewVersion(item, record)); },
  }), [archiveInventory, auth.profile, auth.user?.id, boons.archive, boons.boons, boons.create, boons.restore, boons.update, restoreInventory, saveInventory, world.archiveCharacter, world.archiveWishlist, world.characters, world.claimGhoul, world.createCharacter, world.createGhoul, world.createWishlist, world.releaseGhoul, world.restoreCharacter, world.restoreWishlist, world.subjects, world.updateCharacter, world.updateWishlist, world.wishlist]);

  const mySpaceActions = useMemo<PortalMySpaceActions>(() => ({
    saveNote: async (note) => {
      const existing = existingForSave(notes.notes, note, "note");
      const links: NoteLink[] = note.links.flatMap((link): NoteLink[] => link.type === "session" || link.type === "quest" || link.type === "npc" || link.type === "location" ? [{ type: link.type, id: link.id }] : []);
      const values = { title: note.title, body: note.body, tags: note.tags, pinned: note.pinned, links };
      if (existing) await notes.update(existing.id, values, viewVersion(note, existing)); else await notes.create(values);
    },
    toggleNotePin: async (note) => { const record = required(notes.notes, note.id, "Note"); await notes.setPinned(record.id, !record.pinned, viewVersion(note, record)); },
    archiveNote: async (note) => { const record = required(notes.notes, note.id, "Note"); await notes.archive(record.id, viewVersion(note, record)); },
    restoreNote: async (note) => { const record = required(notes.notes, note.id, "Note"); await notes.restore(record.id, viewVersion(note, record)); },
    saveInventory, archiveInventory, restoreInventory,
    searchPrivate: async (query) => {
      const results: Array<{ entityType: "note" | "inventory"; entityId: string }> = [];
      for (const hit of await privateSearch.search(query)) {
        if (hit.entityType === "private_note") results.push({ entityType: "note", entityId: hit.entityId });
        if (hit.entityType === "inventory_item") results.push({ entityType: "inventory", entityId: hit.entityId });
      }
      return results;
    },
  }), [archiveInventory, notes.archive, notes.create, notes.notes, notes.restore, notes.setPinned, notes.update, privateSearch.search, restoreInventory, saveInventory]);

  const worldActions = useMemo<PortalWorldActions>(() => ({
    saveNpc: async (npc) => {
      const existing = existingForSave(world.npcs, npc, "NPC");
      const appearance = sessions.sessions.find((session) => session.id === npc.firstAppearance || `Session ${session.number} — ${session.title}` === npc.firstAppearance);
      const values = { name: npc.name, alias: npc.alias, faction: npc.faction, relationship: npc.relationship, status: npc.status.toLocaleLowerCase() as "active" | "missing" | "dead" | "unknown", description: npc.description, firstAppearanceSessionId: appearance?.id ?? existing?.firstAppearanceSessionId ?? null, locationIds: npc.locationIds, visibility: npc.visibility ?? "shared", ownerId: npc.visibility === "private" ? npc.ownerId ?? auth.user?.id ?? null : null, revealAt: npc.revealAt ?? null };
      if (existing) await world.updateNpc(existing.id, values, viewVersion(npc, existing)); else await world.createNpc(values);
    },
    archiveNpc: async (npc) => { const record = required(world.npcs, npc.id, "NPC"); await world.archiveNpc(record.id, viewVersion(npc, record)); },
    restoreNpc: async (npc) => { const record = required(world.npcs, npc.id, "NPC"); await world.restoreNpc(record.id, viewVersion(npc, record)); },
    saveLocation: async (location) => {
      const existing = existingForSave(world.locations, location, "location");
      const values = { name: location.name, district: location.district, status: location.status, description: location.description, importance: location.importance, visibility: location.visibility ?? "shared", ownerId: location.visibility === "private" ? location.ownerId ?? auth.user?.id ?? null : null, revealAt: location.revealAt ?? null };
      if (existing) await world.updateLocation(existing.id, values, viewVersion(location, existing)); else await world.createLocation(values);
    },
    archiveLocation: async (location) => { const record = required(world.locations, location.id, "Location"); await world.archiveLocation(record.id, viewVersion(location, record)); },
    restoreLocation: async (location) => { const record = required(world.locations, location.id, "Location"); await world.restoreLocation(record.id, viewVersion(location, record)); },
    saveRule: async (rule) => {
      const existing = existingForSave(world.rules, rule, "homebrew rule");
      const values = { title: rule.title, category: rule.category, body: rule.text, rationale: rule.rationale ?? "", version: rule.version ?? null, revisionDate: dateOnly(rule.updated), sourceUrl: rule.sourceUrl ?? null, visibility: rule.visibility ?? "shared", ownerId: rule.visibility === "private" ? rule.ownerId ?? auth.user?.id ?? null : null, revealAt: rule.revealAt ?? null };
      if (existing) await world.updateRule(existing.id, values, viewVersion(rule, existing)); else await world.createRule(values);
    },
    archiveRule: async (rule) => { const record = required(world.rules, rule.id, "Rule"); await world.archiveRule(record.id, viewVersion(rule, record)); },
    restoreRule: async (rule) => { const record = required(world.rules, rule.id, "Rule"); await world.restoreRule(record.id, viewVersion(rule, record)); },
  }), [auth.user?.id, sessions.sessions, world.archiveLocation, world.archiveNpc, world.archiveRule, world.createLocation, world.createNpc, world.createRule, world.locations, world.npcs, world.restoreLocation, world.restoreNpc, world.restoreRule, world.rules, world.updateLocation, world.updateNpc, world.updateRule]);

  const searchShared = useCallback(async (query: string): Promise<SharedSearchHit[]> => (await sharedSearch.search(query)).flatMap((hit) => {
    const entityType = hit.entityType === "homebrew_rule" ? "rule" : hit.entityType === "inventory_item" ? "inventory" : hit.entityType;
    return entityType === "session" || entityType === "quest" || entityType === "npc" || entityType === "location" || entityType === "rule" || entityType === "inventory"
      ? [{ entityType, entityId: hit.entityId, title: hit.title, excerpt: hit.excerpt, rank: hit.rank, scope: "shared" as const }]
      : [];
  }), [sharedSearch.search]);

  const memberships = useMemo(() => ({
    members: membershipResource.members,
    invitations: membershipResource.invitations,
    loading: membershipResource.loading,
    error: membershipResource.error?.message ?? null,
    retry: membershipResource.retry,
    invite: async (email: string, role: MembershipRole, characterId: string | null = null) => { await membershipResource.invite(email, role, characterId); },
    resend: async (invitation: Invitation) => { await membershipResource.resend(invitation.email, invitation.role); },
    revoke: async (membership: Membership) => { await membershipResource.revoke(membership.profileId); },
    setRole: async (membership: Membership, role: MembershipRole, characterId: string | null = null) => {
      await membershipResource.setRole(membership.profileId, role, characterId);
      if (membership.profileId === auth.profile?.id) await chronicle.retry();
    },
  }), [auth.profile?.id, chronicle.retry, membershipResource.error, membershipResource.invitations, membershipResource.invite, membershipResource.loading, membershipResource.members, membershipResource.resend, membershipResource.retry, membershipResource.revoke, membershipResource.setRole]);

  const retry = useCallback(async (recheckAccess = true) => {
    const retries = [
      ["sessions", sessions.retry], ["quests", quests.retry], ["notes", notes.retry], ["inventory", inventory.retry],
      ["boons", boons.retry], ["world", world.retry], ["uploads", uploads.retry], ["activity", activity.retry],
      ["memberships", membershipResource.retry],
    ] as const;
    await Promise.all([
      ...(recheckAccess ? [chronicle.retry()] : []),
      ...retries.filter(([resource]) => enabled(resource)).map(([, retryResource]) => retryResource()),
      ...(noteDetailId ? [noteDetail.retry()] : []),
      ...(selectedRecordId ? [pathname === "/quests" ? selectedQuest.retry() : pathname === "/coterie" ? selectedInventory.retry() : selectedRule.retry()] : []),
      ...(sessionDetailId ? [sessionDetail.retry()] : []),
      ...(characterDetailId ? [characterDetail.retry()] : []),
      ...(npcDetailId ? [npcDetail.retry()] : []),
      ...(locationDetailId ? [locationDetail.retry()] : []),
      ...(relatedNpcIds.length ? [relatedNpcs.retry()] : []),
      ...(relatedLocationIds.length ? [relatedLocations.retry()] : []),
      ...(relatedQuestIds.length ? [relatedQuests.retry()] : []),
      ...(relatedSessionIds.length ? [relatedSessions.retry()] : []),
    ]);
  }, [pathname, selectedRecordId, selectedQuest.retry, selectedInventory.retry, selectedRule.retry, activity.retry, boons.retry, characterDetail.retry, characterDetailId, chronicle.retry, inventory.retry, locationDetail.retry, locationDetailId, membershipResource.retry, noteDetail.retry, noteDetailId, notes.retry, npcDetail.retry, npcDetailId, quests.retry, relatedLocationIds.length, relatedLocations.retry, relatedNpcIds.length, relatedNpcs.retry, relatedQuestIds.length, relatedQuests.retry, relatedSessionIds.length, relatedSessions.retry, resources, sessionDetail.retry, sessionDetailId, sessions.retry, uploads.retry, world.retry]);

  const resourceStates = { sessions, quests, notes, inventory, boons, world, uploads, activity, memberships: membershipResource };
  const firstResourceError = (Object.entries(resourceStates) as Array<[PortalResource, { error: DataError | null }]>)
    .find(([resource, state]) => enabled(resource) && state.error)?.[1].error;
  const firstDetailError = selectedQuest.error ?? selectedInventory.error ?? selectedRule.error ?? noteDetail.error ?? sessionDetail.error ?? characterDetail.error ?? npcDetail.error ?? locationDetail.error ??
    relatedNpcs.error ?? relatedLocations.error ?? relatedQuests.error ?? relatedSessions.error;
  const firstError = auth.error ?? chronicle.error ?? firstDetailError ?? firstResourceError;
  const loading = auth.status === "loading" || chronicle.status === "loading" ||
    selectedQuest.loading || selectedInventory.loading || selectedRule.loading ||
    noteDetail.loading || sessionDetail.loading || characterDetail.loading || npcDetail.loading || locationDetail.loading ||
    relatedNpcs.loading || relatedLocations.loading || relatedQuests.loading || relatedSessions.loading ||
    (Object.entries(resourceStates) as Array<[PortalResource, { loading: boolean }]>).some(([resource, state]) => enabled(resource) && state.loading);

  return {
    state,
    loading,
    error: firstError?.message ?? null,
    retry,
    sessionActions,
    questActions,
    coterieActions,
    mySpaceActions,
    worldActions,
    memberships,
    searchShared,
    queryStates: {
      sessions: { loading: sessions.loading, error: sessions.error?.message ?? null, retry: sessions.retry },
      quests: { loading: quests.loading, error: quests.error?.message ?? null, retry: quests.retry },
      notes: { loading: notes.loading, error: notes.error?.message ?? null, retry: notes.retry },
      inventory: { loading: inventory.loading, error: inventory.error?.message ?? null, retry: inventory.retry },
      boons: { loading: boons.loading, error: boons.error?.message ?? null, retry: boons.retry },
      world: { loading: world.loading, error: world.error?.message ?? null, retry: world.retry },
      activity: { loading: activity.loading, error: activity.error?.message ?? null, retry: activity.retry },
    },
    page: {
      index: page,
      hasMore: pathname.startsWith("/chronicle") ? sessions.hasMore
        : pathname.startsWith("/quests") ? false
          : pathname.startsWith("/coterie") ? (routeParams.get("tab") === "boons" ? boons.hasMore
            : (routeParams.get("tab") ?? "inventory") === "inventory" ? inventory.hasMore
              : world.hasMore)
            : pathname.startsWith("/my-space") ? (routeParams.get("tab") === "inventory" ? inventory.hasMore : notes.hasMore)
              : pathname.startsWith("/world") || pathname.startsWith("/admin") || pathname.startsWith("/coterie") ? world.hasMore
                : false,
    },
    questPages: {
      upcoming: { index: questPage("upcoming"), hasMore: upcomingQuests.hasMore },
      ongoing: { index: questPage("ongoing"), hasMore: ongoingQuests.hasMore },
      completed: { index: questPage("completed"), hasMore: completedQuests.hasMore },
    },
  };
}

export type PortalStateResult = ReturnType<typeof usePortalState>;

function mergeRecords<T extends { id: string; revision: number }>(...groups: Array<readonly (T | null)[]>): T[] {
  const records = new Map<string, T>();
  for (const group of groups) for (const record of group) {
    if (record && (!records.has(record.id) || records.get(record.id)!.revision <= record.revision)) records.set(record.id, record);
  }
  return [...records.values()];
}

import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import type { VersionStamp } from "../lib/models";
import {
  worldService,
  type CharacterInput,
  type CharacterPatch,
  type GhoulInput,
  type LocationInput,
  type LocationPatch,
  type NpcInput,
  type NpcPatch,
  type RuleInput,
  type RulePatch,
  type WishlistInput,
  type WishlistPatch,
  type WorldData,
  type WorldListOptions,
} from "../services/worldService";
import { cacheWorldRecord } from "../lib/worldCache";
import { queryKeys } from "../lib/queryClient";
import { useAsyncResource } from "./useAsyncResource";

const EMPTY_WORLD: WorldData = { subjects: [], characters: [], npcs: [], locations: [], wishlist: [], rules: [] };

export function useWorld(options: boolean | WorldListOptions = false, enabled = true) {
  const { activeChronicle, membership } = useChronicleContext(); const { user } = useAuth();
  const normalized: WorldListOptions = typeof options === "boolean" ? { archived: options ? "include" : "exclude" } : options;
  const { archived = "exclude", collections, limit, offset, query } = normalized;
  const collectionKey = collections?.join(",") ?? "all";
  const load = useCallback((signal?: AbortSignal) => activeChronicle
    ? worldService.list(activeChronicle.id, { archived, collections, limit, offset, query, signal })
    : Promise.resolve(EMPTY_WORLD), [activeChronicle?.id, archived, collectionKey, limit, offset, query]);
  const resource = useAsyncResource<WorldData>(load, EMPTY_WORLD, [load], "world", {
    enabled,
    resourceKey: "world",
    parameters: { archived, collections: collectionKey, limit, offset, query },
  });
  const identity = useCallback(<T extends object>(input: T) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); return { ...input, chronicleId: activeChronicle.id, createdBy: user.id }; }, [activeChronicle?.id, user?.id]);
  const accessVersion = membership ? `${membership.id}:${membership.role}:${membership.status}:${membership.updatedAt}` : "none";
  const refresh = resource.invalidateRelated;
  const commit = useCallback((collection: Parameters<typeof cacheWorldRecord>[1], record: Parameters<typeof cacheWorldRecord>[2]) => {
    cacheWorldRecord(queryKeys.root(user?.id ?? "anonymous", activeChronicle?.id ?? "none", accessVersion), collection, record);
    refresh();
  }, [user?.id, activeChronicle?.id, accessVersion, refresh]);

  const createNpc = useCallback(async (input: Omit<NpcInput, "chronicleId" | "createdBy">) => { const record = await worldService.createNpc(identity(input)); commit("npcs", record); return record; }, [identity, commit]);
  const updateNpc = useCallback(async (id: string, patch: NpcPatch, expected: VersionStamp) => { const record = await worldService.updateNpc(id, patch, expected); commit("npcs", record); return record; }, [commit]);
  const archiveNpc = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveNpc(id, expected); commit("npcs", record); return record; }, [commit]);
  const restoreNpc = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreNpc(id, expected); commit("npcs", record); return record; }, [commit]);
  const createLocation = useCallback(async (input: Omit<LocationInput, "chronicleId" | "createdBy">) => { const record = await worldService.createLocation(identity(input)); commit("locations", record); return record; }, [identity, commit]);
  const updateLocation = useCallback(async (id: string, patch: LocationPatch, expected: VersionStamp) => { const record = await worldService.updateLocation(id, patch, expected); commit("locations", record); return record; }, [commit]);
  const archiveLocation = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveLocation(id, expected); commit("locations", record); return record; }, [commit]);
  const restoreLocation = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreLocation(id, expected); commit("locations", record); return record; }, [commit]);
  const createRule = useCallback(async (input: Omit<RuleInput, "chronicleId" | "createdBy">) => { const record = await worldService.createRule(identity(input)); commit("rules", record); return record; }, [identity, commit]);
  const updateRule = useCallback(async (id: string, patch: RulePatch, expected: VersionStamp) => { const record = await worldService.updateRule(id, patch, expected); commit("rules", record); return record; }, [commit]);
  const archiveRule = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveRule(id, expected); commit("rules", record); return record; }, [commit]);
  const restoreRule = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreRule(id, expected); commit("rules", record); return record; }, [commit]);
  const createCharacter = useCallback(async (input: Omit<CharacterInput, "chronicleId" | "createdBy">) => { const record = await worldService.createCharacter(identity(input)); commit("characters", record); return record; }, [identity, commit]);
  const createGhoul = useCallback(async (input: Omit<GhoulInput, "chronicleId" | "createdBy">) => { const record = await worldService.createGhoul(identity(input)); commit("characters", record); return record; }, [identity, commit]);
  const claimGhoul = useCallback(async (ghoulId: string) => { if (!activeChronicle) throw new Error("Choose a chronicle first."); const record = await worldService.claimGhoul(activeChronicle.id, ghoulId); commit("characters", record); return record; }, [activeChronicle?.id, commit]);
  const releaseGhoul = useCallback(async (ghoulId: string) => { if (!activeChronicle) throw new Error("Choose a chronicle first."); const record = await worldService.releaseGhoul(activeChronicle.id, ghoulId); commit("characters", record); return record; }, [activeChronicle?.id, commit]);
  const updateCharacter = useCallback(async (id: string, patch: CharacterPatch, expected: VersionStamp) => { const record = await worldService.updateCharacter(id, patch, expected); commit("characters", record); return record; }, [commit]);
  const archiveCharacter = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveCharacter(id, expected); commit("characters", record); return record; }, [commit]);
  const restoreCharacter = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreCharacter(id, expected); commit("characters", record); return record; }, [commit]);
  const createWishlist = useCallback(async (input: Omit<WishlistInput, "chronicleId" | "createdBy">) => { const record = await worldService.createWishlist(identity(input)); commit("wishlist", record); return record; }, [identity, commit]);
  const updateWishlist = useCallback(async (id: string, patch: WishlistPatch, expected: VersionStamp) => { const record = await worldService.updateWishlist(id, patch, expected); commit("wishlist", record); return record; }, [commit]);
  const archiveWishlist = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveWishlist(id, expected); commit("wishlist", record); return record; }, [commit]);
  const restoreWishlist = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreWishlist(id, expected); commit("wishlist", record); return record; }, [commit]);

  return { ...resource, world: resource.data, ...resource.data, hasMore: Boolean(resource.data.hasMore), createNpc, updateNpc, archiveNpc, restoreNpc, createLocation, updateLocation, archiveLocation, restoreLocation, createRule, updateRule, archiveRule, restoreRule, createCharacter, createGhoul, claimGhoul, releaseGhoul, updateCharacter, archiveCharacter, restoreCharacter, createWishlist, updateWishlist, archiveWishlist, restoreWishlist };
}

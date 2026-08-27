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
} from "../services/worldService";
import { useAsyncResource } from "./useAsyncResource";

const EMPTY_WORLD: WorldData = { subjects: [], characters: [], npcs: [], locations: [], wishlist: [], rules: [] };

export function useWorld(includeArchived = false) {
  const { activeChronicle } = useChronicleContext(); const { user } = useAuth();
  const load = useCallback(() => activeChronicle ? worldService.list(activeChronicle.id, includeArchived) : Promise.resolve(EMPTY_WORLD), [activeChronicle?.id, includeArchived]);
  const resource = useAsyncResource<WorldData>(load, EMPTY_WORLD, [load], "world");
  const identity = useCallback(<T extends object>(input: T) => { if (!activeChronicle || !user) throw new Error("Sign in and choose a chronicle first."); return { ...input, chronicleId: activeChronicle.id, createdBy: user.id }; }, [activeChronicle?.id, user?.id]);
  const refresh = resource.retry;

  const createNpc = useCallback(async (input: Omit<NpcInput, "chronicleId" | "createdBy">) => { const record = await worldService.createNpc(identity(input)); await refresh(); return record; }, [identity, refresh]);
  const updateNpc = useCallback(async (id: string, patch: NpcPatch, expected: VersionStamp) => { const record = await worldService.updateNpc(id, patch, expected); await refresh(); return record; }, [refresh]);
  const archiveNpc = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveNpc(id, expected); await refresh(); return record; }, [refresh]);
  const restoreNpc = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreNpc(id, expected); await refresh(); return record; }, [refresh]);
  const createLocation = useCallback(async (input: Omit<LocationInput, "chronicleId" | "createdBy">) => { const record = await worldService.createLocation(identity(input)); await refresh(); return record; }, [identity, refresh]);
  const updateLocation = useCallback(async (id: string, patch: LocationPatch, expected: VersionStamp) => { const record = await worldService.updateLocation(id, patch, expected); await refresh(); return record; }, [refresh]);
  const archiveLocation = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveLocation(id, expected); await refresh(); return record; }, [refresh]);
  const restoreLocation = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreLocation(id, expected); await refresh(); return record; }, [refresh]);
  const createRule = useCallback(async (input: Omit<RuleInput, "chronicleId" | "createdBy">) => { const record = await worldService.createRule(identity(input)); await refresh(); return record; }, [identity, refresh]);
  const updateRule = useCallback(async (id: string, patch: RulePatch, expected: VersionStamp) => { const record = await worldService.updateRule(id, patch, expected); await refresh(); return record; }, [refresh]);
  const archiveRule = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveRule(id, expected); await refresh(); return record; }, [refresh]);
  const restoreRule = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreRule(id, expected); await refresh(); return record; }, [refresh]);
  const createCharacter = useCallback(async (input: Omit<CharacterInput, "chronicleId" | "createdBy">) => { const record = await worldService.createCharacter(identity(input)); await refresh(); return record; }, [identity, refresh]);
  const createGhoul = useCallback(async (input: Omit<GhoulInput, "chronicleId" | "createdBy">) => { const record = await worldService.createGhoul(identity(input)); await refresh(); return record; }, [identity, refresh]);
  const claimGhoul = useCallback(async (ghoulId: string) => { if (!activeChronicle) throw new Error("Choose a chronicle first."); const record = await worldService.claimGhoul(activeChronicle.id, ghoulId); await refresh(); return record; }, [activeChronicle?.id, refresh]);
  const releaseGhoul = useCallback(async (ghoulId: string) => { if (!activeChronicle) throw new Error("Choose a chronicle first."); const record = await worldService.releaseGhoul(activeChronicle.id, ghoulId); await refresh(); return record; }, [activeChronicle?.id, refresh]);
  const updateCharacter = useCallback(async (id: string, patch: CharacterPatch, expected: VersionStamp) => { const record = await worldService.updateCharacter(id, patch, expected); await refresh(); return record; }, [refresh]);
  const archiveCharacter = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveCharacter(id, expected); await refresh(); return record; }, [refresh]);
  const restoreCharacter = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreCharacter(id, expected); await refresh(); return record; }, [refresh]);
  const createWishlist = useCallback(async (input: Omit<WishlistInput, "chronicleId" | "createdBy">) => { const record = await worldService.createWishlist(identity(input)); await refresh(); return record; }, [identity, refresh]);
  const updateWishlist = useCallback(async (id: string, patch: WishlistPatch, expected: VersionStamp) => { const record = await worldService.updateWishlist(id, patch, expected); await refresh(); return record; }, [refresh]);
  const archiveWishlist = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.archiveWishlist(id, expected); await refresh(); return record; }, [refresh]);
  const restoreWishlist = useCallback(async (id: string, expected: VersionStamp) => { const record = await worldService.restoreWishlist(id, expected); await refresh(); return record; }, [refresh]);

  return { ...resource, world: resource.data, ...resource.data, createNpc, updateNpc, archiveNpc, restoreNpc, createLocation, updateLocation, archiveLocation, restoreLocation, createRule, updateRule, archiveRule, restoreRule, createCharacter, createGhoul, claimGhoul, releaseGhoul, updateCharacter, archiveCharacter, restoreCharacter, createWishlist, updateWishlist, archiveWishlist, restoreWishlist };
}

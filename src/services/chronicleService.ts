import type { Tables, TablesUpdate } from "../lib/database.types";
import type { Chronicle, Membership } from "../lib/models";
import { StaleWriteError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { getDemoState, updateDemoState } from "./demoStore";
import { mapProfile } from "./authService";
import { unwrap } from "./serviceUtils";

export interface ChronicleAccess {
  chronicle: Chronicle;
  membership: Membership;
}

export const chronicleService = {
  async listForCurrentUser(userId: string): Promise<ChronicleAccess[]> {
    if (isDemoMode) {
      const current = getDemoState();
      return current.signedIn &&
        current.membership.profileId === userId &&
        current.membership.status === "active"
        ? [{ chronicle: current.chronicle, membership: current.membership }]
        : [];
    }

    const client = requireSupabase();
    const membershipResult = await client
      .from("memberships")
      .select("*")
      .eq("status", "active")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    const memberships = unwrap(membershipResult, "Could not load chronicle memberships.")
      .filter((membership) => membership.user_id === userId && membership.status === "active");
    if (memberships.length === 0) return [];

    const chronicleResult = await client
      .from("chronicles")
      .select("*")
      .in("id", memberships.map((membership) => membership.chronicle_id));
    const chronicles = unwrap(chronicleResult, "Could not load chronicles.");
    const byId = new Map(chronicles.map((chronicle) => [chronicle.id, mapChronicle(chronicle)]));

    return memberships.flatMap((membership) => {
      const chronicle = byId.get(membership.chronicle_id);
      return chronicle ? [{ chronicle, membership: mapMembership(membership, chronicle) }] : [];
    });
  },

  async get(chronicleId: string): Promise<Chronicle> {
    if (isDemoMode) {
      const current = getDemoState();
      if (current.chronicle.id !== chronicleId) throw new Error("Chronicle not found.");
      return current.chronicle;
    }
    const result = await requireSupabase().from("chronicles").select("*").eq("id", chronicleId).single();
    return mapChronicle(unwrap(result, "Could not load the chronicle."));
  },

  async update(chronicleId: string, patch: ChroniclePatch, expectedUpdatedAt: string): Promise<Chronicle> {
    if (isDemoMode) {
      const current = getDemoState();
      if (current.chronicle.id !== chronicleId || current.chronicle.updatedAt !== expectedUpdatedAt) {
        throw new StaleWriteError("chronicle", chronicleId);
      }
      const next: Chronicle = {
        ...current.chronicle,
        name: patch.name?.trim() || current.chronicle.name,
        description: patch.summary === undefined ? current.chronicle.description : patch.summary.trim(),
        storySummary: patch.summary === undefined ? current.chronicle.storySummary : patch.summary.trim(),
        nextSessionTitle: patch.nextSessionTitle === undefined ? current.chronicle.nextSessionTitle : patch.nextSessionTitle ?? undefined,
        nextSessionAt: patch.nextSessionAt === undefined ? current.chronicle.nextSessionAt : patch.nextSessionAt ?? undefined,
        nextSessionLocation: patch.nextSessionLocation === undefined ? current.chronicle.nextSessionLocation : patch.nextSessionLocation ?? undefined,
        nextSessionSummary: patch.nextSessionNote === undefined ? current.chronicle.nextSessionSummary : patch.nextSessionNote ?? undefined,
        updatedAt: new Date().toISOString(),
      };
      updateDemoState("chronicles", (state) => ({ ...state, chronicle: next, membership: { ...state.membership, chronicle: next } }));
      return next;
    }
    const values: TablesUpdate<"chronicles"> = {};
    if (patch.name !== undefined) values.name = patch.name.trim();
    if (patch.summary !== undefined) values.summary_markdown = patch.summary.trim();
    if (patch.nextSessionTitle !== undefined) values.next_session_title = patch.nextSessionTitle?.trim() || null;
    if (patch.nextSessionAt !== undefined) values.next_session_at = patch.nextSessionAt;
    if (patch.nextSessionLocation !== undefined) values.next_session_location = patch.nextSessionLocation?.trim() || null;
    if (patch.nextSessionNote !== undefined) values.next_session_note = patch.nextSessionNote?.trim() || null;
    const result = await requireSupabase().from("chronicles").update(values).eq("id", chronicleId).eq("updated_at", expectedUpdatedAt).select("*").maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new StaleWriteError("chronicle", chronicleId);
    return mapChronicle(result.data);
  },
};

export interface ChroniclePatch {
  name?: string;
  summary?: string;
  nextSessionTitle?: string | null;
  nextSessionAt?: string | null;
  nextSessionLocation?: string | null;
  nextSessionNote?: string | null;
}

export function mapChronicle(row: Tables<"chronicles">): Chronicle {
  return {
    id: row.id,
    name: row.name,
    description: row.summary_markdown,
    slug: row.slug,
    storySummary: row.summary_markdown,
    nextSessionAt: row.next_session_at ?? undefined,
    nextSessionTitle: row.next_session_title ?? undefined,
    nextSessionLocation: row.next_session_location ?? undefined,
    nextSessionSummary: row.next_session_note ?? undefined,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapMembership(row: Tables<"memberships">, chronicle?: Chronicle): Membership {
  return {
    id: row.id,
    chronicleId: row.chronicle_id,
    profileId: row.user_id,
    role: row.role,
    status: row.status,
    primaryCharacterId: row.primary_character_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    chronicle,
  };
}

export async function loadMembershipProfiles(memberships: Membership[]): Promise<Membership[]> {
  if (memberships.length === 0 || isDemoMode) return memberships;
  const result = await requireSupabase()
    .from("profiles")
    .select("*")
    .in("id", memberships.map((membership) => membership.profileId));
  const profiles = unwrap(result, "Could not load member profiles.");
  const byId = new Map(profiles.map((profile) => [profile.id, mapProfile(profile)]));
  return memberships.map((membership) => ({ ...membership, profile: byId.get(membership.profileId) }));
}

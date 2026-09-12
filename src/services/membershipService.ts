import type { MembershipRole } from "../lib/database.types";
import type { Membership } from "../lib/models";
import { DataError, permissionDenied, toDataError, toFunctionDataError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { requireText } from "../lib/validation";
import { getDemoState, newDemoId, updateDemoState } from "./demoStore";
import { loadMembershipProfiles, mapMembership } from "./chronicleService";
import { unwrap } from "./serviceUtils";

export interface Invitation {
  id: string;
  chronicleId: string;
  email: string;
  role: MembershipRole;
  characterId: string | null;
  status: "pending" | "accepted" | "revoked";
  lastSentAt: string;
  createdAt: string;
}

type InvitationCommand =
  | { action: "invite"; chronicleId: string; email: string; role: MembershipRole; characterId: string | null }
  | { action: "resend"; chronicleId: string; email: string; role: MembershipRole; characterId: string | null }
  | { action: "revoke"; chronicleId: string; userId: string; role?: never }
  | { action: "set_role"; chronicleId: string; userId: string; role: MembershipRole; characterId: string | null };

export const membershipService = {
  async list(chronicleId: string): Promise<Membership[]> {
    if (isDemoMode) {
      const current = getDemoState();
      return current.chronicle.id === chronicleId && current.signedIn && current.membership.status === "active"
        ? [current.membership]
        : [];
    }
    const result = await requireSupabase()
      .from("memberships")
      .select("*")
      .eq("chronicle_id", chronicleId)
      .order("created_at", { ascending: true });
    const memberships = unwrap(result, "Could not load chronicle members.").map((row) => mapMembership(row));
    return loadMembershipProfiles(memberships);
  },

  async listInvitations(chronicleId: string): Promise<Invitation[]> {
    if (isDemoMode) {
      requireDemoAdministrator(chronicleId);
      return getDemoState().invitations.filter((invitation) => invitation.chronicleId === chronicleId);
    }
    const result = await requireSupabase()
      .from("chronicle_invitations")
      .select("*")
      .eq("chronicle_id", chronicleId)
      .order("created_at", { ascending: false });
    return unwrap(result, "Could not load invitations.").map((row) => ({
      id: row.id,
      chronicleId: row.chronicle_id,
      email: row.email,
      role: row.role,
      characterId: row.character_id,
      status: row.status,
      lastSentAt: row.last_sent_at,
      createdAt: row.created_at,
    }));
  },

  async invite(chronicleId: string, email: string, role: MembershipRole = "player", characterId: string | null = null): Promise<Invitation> {
    const normalizedEmail = normalizeEmail(email);
    requireRoleCharacter(role, characterId);
    if (isDemoMode) {
      requireDemoAdministrator(chronicleId);
      return saveDemoInvitation(chronicleId, normalizedEmail, role, characterId, false);
    }
    return invokeInvitationCommand({ action: "invite", chronicleId, email: normalizedEmail, role, characterId });
  },

  async resend(chronicleId: string, email: string, role: MembershipRole = "player"): Promise<Invitation> {
    const normalizedEmail = normalizeEmail(email);
    if (isDemoMode) {
      requireDemoAdministrator(chronicleId);
      return saveDemoInvitation(chronicleId, normalizedEmail, role, null, true);
    }
    return invokeInvitationCommand({ action: "resend", chronicleId, email: normalizedEmail, role, characterId: null });
  },

  async revoke(chronicleId: string, userId: string): Promise<void> {
    if (isDemoMode) {
      const current = requireDemoAdministrator(chronicleId);
      if (current.membership.profileId !== userId) throw permissionDenied();
      requireRemainingDemoAdministrator(current.membership, "revoked");
      updateDemoState("chronicles", (value) => ({
        ...value,
        membership: { ...value.membership, status: "revoked", primaryCharacterId: null, updatedAt: new Date().toISOString() },
        characters: value.characters.map((character) => character.profileId === userId ? { ...character, profileId: null, ghoulMasterCharacterId: null } : character),
      }));
      return;
    }
    await invokeInvitationCommand({ action: "revoke", chronicleId, userId });
  },

  async setRole(chronicleId: string, userId: string, role: MembershipRole, characterId: string | null = null): Promise<void> {
    if (isDemoMode) {
      const current = requireDemoAdministrator(chronicleId);
      if (current.membership.profileId !== userId) throw permissionDenied();
      requireRemainingDemoAdministrator(current.membership, "active", role);
      if (current.membership.role !== "player" && role === "player") requireRoleCharacter(role, characterId);
      updateDemoState("chronicles", (value) => ({
        ...value,
        membership: { ...value.membership, role, primaryCharacterId: role === "player" ? characterId ?? value.membership.primaryCharacterId : null, updatedAt: new Date().toISOString() },
        characters: value.characters.map((character) => role !== "player" && character.profileId === userId
          ? { ...character, profileId: null, ghoulMasterCharacterId: null }
          : character.id === characterId ? { ...character, profileId: userId } : character),
      }));
      return;
    }
    await invokeInvitationCommand({ action: "set_role", chronicleId, userId, role, characterId });
  },
};

async function invokeInvitationCommand(command: InvitationCommand): Promise<Invitation> {
  const { data, error, response } = await requireSupabase().functions.invoke<Invitation>("manage-invitations", { body: command });
  if (error) throw await toFunctionDataError(error, response, "Could not manage the invitation.");
  if (!data) throw toDataError(new Error("The invitation service returned no data."));
  return data;
}

function normalizeEmail(value: string): string {
  const email = requireText(value, "Email", 254).toLocaleLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw toDataError({ code: "23514", message: "Enter a valid email address." });
  return email;
}

function requireRoleCharacter(role: MembershipRole, characterId: string | null): void {
  if ((role === "player" && !characterId) || (role !== "player" && characterId)) {
    throw toDataError({ code: "23514", message: "Player invitations require a character; staff invitations cannot select one." });
  }
}

function requireDemoAdministrator(chronicleId: string) {
  const current = getDemoState();
  if (
    !current.signedIn ||
    current.membership.chronicleId !== chronicleId ||
    current.membership.status !== "active" ||
    current.membership.role !== "administrator"
  ) {
    throw permissionDenied("Only chronicle administrators can manage membership.");
  }
  return current;
}

function requireRemainingDemoAdministrator(
  membership: Membership,
  nextStatus: Membership["status"],
  nextRole: MembershipRole = membership.role,
): void {
  if (
    membership.status === "active" &&
    membership.role === "administrator" &&
    (nextStatus !== "active" || nextRole !== "administrator")
  ) {
    throw new DataError({
      code: "conflict",
      message: "The final active administrator cannot be removed.",
      userMessage: "The final active administrator cannot be removed.",
      status: 409,
      retryable: false,
    });
  }
}

function saveDemoInvitation(chronicleId: string, email: string, role: MembershipRole, characterId: string | null, resend: boolean): Invitation {
  const current = getDemoState();
  const existing = current.invitations.find((invitation) => invitation.chronicleId === chronicleId && invitation.email === email && invitation.status === "pending");
  if (resend && !existing) throw new Error("The invitation is no longer pending. Refresh and try again.");
  if (!resend && role === "player") {
    const character = current.characters.find((candidate) => candidate.id === characterId && candidate.chronicleId === chronicleId);
    const reserved = current.invitations.some((invitation) => invitation.chronicleId === chronicleId && invitation.characterId === characterId && invitation.status === "pending");
    if (!character || character.characterKind !== "player_character" || character.visibility !== "shared" || character.archivedAt || character.profileId || reserved) {
      throw new DataError({ code: "conflict", message: "The selected character is no longer available.", userMessage: "The selected character is no longer available.", status: 409 });
    }
  }
  const now = new Date().toISOString();
  const invitation: Invitation = existing
    ? { ...existing, lastSentAt: now }
    : { id: newDemoId("invite"), chronicleId, email, role, characterId, status: "pending", lastSentAt: now, createdAt: now };

  updateDemoState("chronicles", (state) => ({
    ...state,
    invitations: existing
      ? state.invitations.map((item) => item.id === invitation.id ? invitation : item)
      : [invitation, ...state.invitations],
  }));
  return invitation;
}

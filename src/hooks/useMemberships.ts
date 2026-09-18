import { useCallback } from "react";
import { useChronicleContext } from "../context/ChronicleContext";
import type { MembershipRole } from "../lib/database.types";
import { membershipService, type Invitation } from "../services/membershipService";
import type { Membership } from "../lib/models";
import { useAsyncResource } from "./useAsyncResource";

interface MembershipData { members: Membership[]; invitations: Invitation[] }
const EMPTY: MembershipData = { members: [], invitations: [] };

export function useMemberships(enabled = true) {
  const { activeChronicle, permissions } = useChronicleContext();
  const canManageMembership = permissions.canManageMembership;
  const load = useCallback(async (): Promise<MembershipData> => {
    if (!activeChronicle) return EMPTY;
    const [members, invitations] = await Promise.all([
      membershipService.list(activeChronicle.id),
      canManageMembership ? membershipService.listInvitations(activeChronicle.id) : Promise.resolve([]),
    ]);
    return { members, invitations };
  }, [activeChronicle?.id, canManageMembership]);
  const resource = useAsyncResource<MembershipData>(load, EMPTY, [load], "chronicles", {
    enabled,
    resourceKey: "memberships",
  });
  const requireChronicle = useCallback(() => { if (!activeChronicle) throw new Error("Choose a chronicle first."); return activeChronicle.id; }, [activeChronicle?.id]);
  const invite = useCallback(async (email: string, role: MembershipRole = "player", characterId: string | null = null) => { const value = await membershipService.invite(requireChronicle(), email, role, characterId); await resource.retry(); return value; }, [requireChronicle, resource.retry]);
  const resend = useCallback(async (email: string, role: MembershipRole = "player") => { const value = await membershipService.resend(requireChronicle(), email, role); await resource.retry(); return value; }, [requireChronicle, resource.retry]);
  const revoke = useCallback(async (userId: string) => { await membershipService.revoke(requireChronicle(), userId); await resource.retry(); }, [requireChronicle, resource.retry]);
  const setRole = useCallback(async (userId: string, role: MembershipRole, characterId: string | null = null) => { await membershipService.setRole(requireChronicle(), userId, role, characterId); await resource.retry(); }, [requireChronicle, resource.retry]);
  return { ...resource, members: resource.data.members, invitations: resource.data.invitations, invite, resend, revoke, setRole };
}

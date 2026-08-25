export type ChronicleRole = "player" | "storyteller" | "administrator";
export type ContentVisibility = "shared" | "private" | "storyteller_only" | "scheduled_reveal";
export type MembershipStatus = "invited" | "active" | "revoked";

export interface PermissionSet {
  canReadChronicle: boolean;
  canReadShared: boolean;
  canReadOwnPrivate: boolean;
  canReadAllPrivate: boolean;
  canEditShared: boolean;
  canManageMembership: boolean;
  canReadStorytellerContent: boolean;
  canScheduleReveal: boolean;
}

export const NO_PERMISSIONS: Readonly<PermissionSet> = Object.freeze({
  canReadChronicle: false,
  canReadShared: false,
  canReadOwnPrivate: false,
  canReadAllPrivate: false,
  canEditShared: false,
  canManageMembership: false,
  canReadStorytellerContent: false,
  canScheduleReveal: false,
});

export function permissionsFor(role: ChronicleRole | null, status: MembershipStatus | null): PermissionSet {
  if (!role || status !== "active") return { ...NO_PERMISSIONS };

  const isStoryteller = role === "storyteller";
  return {
    canReadChronicle: true,
    canReadShared: true,
    canReadOwnPrivate: true,
    canReadAllPrivate: isStoryteller,
    canEditShared: true,
    canManageMembership: role === "administrator",
    canReadStorytellerContent: isStoryteller,
    canScheduleReveal: isStoryteller,
  };
}

export function canReadVisibility(
  visibility: ContentVisibility,
  options: {
    role: ChronicleRole;
    isOwner: boolean;
    revealAt?: string | null;
    now?: Date;
  },
): boolean {
  if (visibility === "shared") return true;
  if (visibility === "private") return options.isOwner || options.role === "storyteller";
  if (visibility === "storyteller_only") return options.role === "storyteller";
  if (options.role === "storyteller") return true;
  if (!options.revealAt) return false;
  return new Date(options.revealAt).getTime() <= (options.now ?? new Date()).getTime();
}

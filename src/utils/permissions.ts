export type PortalRole = "player" | "storyteller" | "administrator";
export type ContentVisibility =
  | "shared"
  | "private"
  | "storyteller_only"
  | "scheduled_reveal";

export interface PermissionContext {
  userId: string | null;
  role: PortalRole | null;
  isMember: boolean;
}

export interface AccessControlledRecord {
  visibility: ContentVisibility;
  ownerId?: string | null;
  revealAt?: string | null;
}

function hasAuthenticatedMembership(context: PermissionContext): boolean {
  return Boolean(context.userId && context.role && context.isMember);
}

function isStoryteller(context: PermissionContext): boolean {
  return hasAuthenticatedMembership(context) && context.role === "storyteller";
}

function isOwner(context: PermissionContext, record: AccessControlledRecord): boolean {
  return Boolean(context.userId && record.ownerId && context.userId === record.ownerId);
}

export function hasScheduledRevealOccurred(
  record: Pick<AccessControlledRecord, "revealAt">,
  now: Date = new Date(),
): boolean {
  if (!record.revealAt || Number.isNaN(now.getTime())) return false;
  const revealTime = Date.parse(record.revealAt);
  return Number.isFinite(revealTime) && revealTime <= now.getTime();
}

export function canReadRecord(
  context: PermissionContext,
  record: AccessControlledRecord,
  now: Date = new Date(),
): boolean {
  if (!hasAuthenticatedMembership(context)) return false;

  switch (record.visibility) {
    case "shared":
      return true;
    case "private":
      return isOwner(context, record) || isStoryteller(context);
    case "storyteller_only":
      return isStoryteller(context);
    case "scheduled_reveal":
      return isStoryteller(context) || hasScheduledRevealOccurred(record, now);
  }
}

export function canEditRecord(
  context: PermissionContext,
  record: AccessControlledRecord,
  now: Date = new Date(),
): boolean {
  if (!hasAuthenticatedMembership(context)) return false;

  switch (record.visibility) {
    case "shared":
      return true;
    case "private":
      // Storytellers may read another player's private data but cannot rewrite it.
      return isOwner(context, record);
    case "storyteller_only":
      return isStoryteller(context);
    case "scheduled_reveal":
      return isStoryteller(context) || hasScheduledRevealOccurred(record, now);
  }
}

export function canCreateWithVisibility(
  context: PermissionContext,
  visibility: ContentVisibility,
): boolean {
  if (!hasAuthenticatedMembership(context)) return false;
  if (visibility === "shared") return true;
  if (visibility === "private") return Boolean(context.userId);
  return isStoryteller(context);
}

export function canManageMembership(context: PermissionContext): boolean {
  return hasAuthenticatedMembership(context) && context.role === "administrator";
}

export function shouldEmitActivityEvent(
  record: Pick<AccessControlledRecord, "visibility">,
): boolean {
  return record.visibility === "shared";
}

export interface PortalPermissions {
  canCreateSharedContent: boolean;
  canCreatePrivateContent: boolean;
  canAccessStorytellerContent: boolean;
  canManageMembership: boolean;
}

export function getPortalPermissions(context: PermissionContext): PortalPermissions {
  return {
    canCreateSharedContent: canCreateWithVisibility(context, "shared"),
    canCreatePrivateContent: canCreateWithVisibility(context, "private"),
    canAccessStorytellerContent: isStoryteller(context),
    canManageMembership: canManageMembership(context),
  };
}

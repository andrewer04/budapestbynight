import { describe, expect, it } from "vitest";
import {
  canEditRecord,
  canManageMembership,
  canReadRecord,
  getPortalPermissions,
  hasScheduledRevealOccurred,
  shouldEmitActivityEvent,
  type PermissionContext,
} from "./permissions";

const player: PermissionContext = { userId: "player-a", role: "player", isMember: true };
const otherPlayer: PermissionContext = { userId: "player-b", role: "player", isMember: true };
const storyteller: PermissionContext = {
  userId: "storyteller",
  role: "storyteller",
  isMember: true,
};
const administrator: PermissionContext = {
  userId: "admin",
  role: "administrator",
  isMember: true,
};

describe("record permissions", () => {
  it("requires authenticated chronicle membership", () => {
    expect(canReadRecord({ ...player, isMember: false }, { visibility: "shared" })).toBe(false);
    expect(canReadRecord({ ...player, userId: null }, { visibility: "shared" })).toBe(false);
    expect(canReadRecord(player, { visibility: "shared" })).toBe(true);
  });

  it("keeps private records owner-scoped while allowing storyteller reads", () => {
    const privateRecord = { visibility: "private" as const, ownerId: "player-a" };

    expect(canReadRecord(player, privateRecord)).toBe(true);
    expect(canEditRecord(player, privateRecord)).toBe(true);
    expect(canReadRecord(otherPlayer, privateRecord)).toBe(false);
    expect(canReadRecord(storyteller, privateRecord)).toBe(true);
    expect(canEditRecord(storyteller, privateRecord)).toBe(false);
    expect(canReadRecord(administrator, privateRecord)).toBe(false);
  });

  it("limits storyteller-only records to storytellers", () => {
    const record = { visibility: "storyteller_only" as const };

    expect(canReadRecord(player, record)).toBe(false);
    expect(canReadRecord(administrator, record)).toBe(false);
    expect(canReadRecord(storyteller, record)).toBe(true);
    expect(canEditRecord(storyteller, record)).toBe(true);
  });

  it("reveals scheduled records to members at the reveal time", () => {
    const record = {
      visibility: "scheduled_reveal" as const,
      revealAt: "2026-08-25T20:00:00.000Z",
    };

    expect(canReadRecord(player, record, new Date("2026-08-25T19:59:59.999Z"))).toBe(false);
    expect(canEditRecord(player, record, new Date("2026-08-25T19:59:59.999Z"))).toBe(false);
    expect(canReadRecord(storyteller, record, new Date("2026-08-25T19:59:59.999Z"))).toBe(true);
    expect(canReadRecord(player, record, new Date("2026-08-25T20:00:00.000Z"))).toBe(true);
    expect(canEditRecord(player, record, new Date("2026-08-25T20:00:00.000Z"))).toBe(true);
  });

  it("treats a missing or invalid reveal time as unrevealed", () => {
    expect(hasScheduledRevealOccurred({ revealAt: null })).toBe(false);
    expect(hasScheduledRevealOccurred({ revealAt: "not-a-date" })).toBe(false);
  });

  it("reserves membership management for administrators", () => {
    expect(canManageMembership(administrator)).toBe(true);
    expect(canManageMembership(player)).toBe(false);
    expect(canManageMembership(storyteller)).toBe(false);
    expect(canManageMembership({ ...administrator, isMember: false })).toBe(false);
  });

  it("exposes derived permissions for routing and actions", () => {
    expect(getPortalPermissions(administrator)).toEqual({
      canCreateSharedContent: true,
      canCreatePrivateContent: true,
      canAccessStorytellerContent: false,
      canManageMembership: true,
    });
  });

  it("emits activity only for explicitly shared records", () => {
    expect(shouldEmitActivityEvent({ visibility: "shared" })).toBe(true);
    expect(shouldEmitActivityEvent({ visibility: "private" })).toBe(false);
    expect(shouldEmitActivityEvent({ visibility: "scheduled_reveal" })).toBe(false);
  });
});

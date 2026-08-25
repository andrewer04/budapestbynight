import { beforeEach, describe, expect, it } from "vitest";
import { chronicleService } from "./chronicleService";
import { membershipService } from "./membershipService";
import {
  DEMO_CHRONICLE_ID,
  DEMO_USER_ID,
  getDemoState,
  resetDemoState,
  updateDemoState,
} from "./demoStore";

describe("demo membership parity", () => {
  beforeEach(() => resetDemoState());

  it("lists chronicle access only for the matching active member", async () => {
    await expect(chronicleService.listForCurrentUser(DEMO_USER_ID)).resolves.toHaveLength(1);
    await expect(chronicleService.listForCurrentUser("another-user")).resolves.toEqual([]);

    updateDemoState("chronicles", (state) => ({
      ...state,
      membership: { ...state.membership, status: "revoked" },
    }));

    await expect(chronicleService.listForCurrentUser(DEMO_USER_ID)).resolves.toEqual([]);
    await expect(membershipService.list(DEMO_CHRONICLE_ID)).resolves.toEqual([]);
  });

  it.each([
    ["revoke", () => membershipService.revoke(DEMO_CHRONICLE_ID, DEMO_USER_ID)],
    ["demote", () => membershipService.setRole(DEMO_CHRONICLE_ID, DEMO_USER_ID, "storyteller")],
  ])("does not %s the final active administrator", async (_action, mutate) => {
    await expect(mutate()).rejects.toMatchObject({
      name: "DataError",
      code: "conflict",
      userMessage: "The final active administrator cannot be removed.",
      retryable: false,
    });
    expect(getDemoState().membership).toMatchObject({
      profileId: DEMO_USER_ID,
      role: "administrator",
      status: "active",
    });
  });

  it("allows a no-op administrator role update", async () => {
    await expect(membershipService.setRole(DEMO_CHRONICLE_ID, DEMO_USER_ID, "administrator")).resolves.toBeUndefined();
    expect(getDemoState().membership).toMatchObject({ role: "administrator", status: "active" });
  });
});

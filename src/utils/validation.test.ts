import { describe, expect, it } from "vitest";
import {
  getFieldIssue,
  validateBoon,
  validateInventoryItem,
  validateInviteEmail,
  validateOnboarding,
  validatePrivateNote,
  validateQuest,
} from "./validation";

describe("validation utilities", () => {
  it("normalizes valid onboarding fields", () => {
    expect(
      validateOnboarding({ displayName: "  Réka   Varga ", characterName: " Ilona Székely " }),
    ).toEqual({
      ok: true,
      value: { displayName: "Réka Varga", characterName: "Ilona Székely" },
      issues: [],
    });
  });

  it("reports field-specific required errors", () => {
    const result = validateOnboarding({ displayName: " ", characterName: null });

    expect(result.ok).toBe(false);
    expect(getFieldIssue(result, "displayName")?.code).toBe("required");
    expect(getFieldIssue(result, "characterName")?.code).toBe("required");
  });

  it("normalizes note markdown and removes duplicate or blank tags", () => {
    const result = validatePrivateNote({
      title: "  A clue ",
      body: " first line\r\nsecond line ",
      tags: [" Clue ", "clue", "", "Ágnes"],
    });

    expect(result).toEqual({
      ok: true,
      value: {
        title: "A clue",
        body: "first line\nsecond line",
        tags: ["Clue", "Ágnes"],
      },
      issues: [],
    });
  });

  it("limits player quest forms to shared and private visibility", () => {
    const result = validateQuest({
      title: "Find Miklós",
      description: "Search the drains.",
      owner: "Coterie",
      status: "ongoing",
      priority: "urgent",
      visibility: "storyteller_only",
    });

    expect(result.ok).toBe(false);
    expect(getFieldIssue(result, "visibility")?.code).toBe("invalid");
  });

  it("accepts zero inventory and rejects fractional or negative quantities", () => {
    const base = {
      name: "Blood packs",
      category: "Consumable",
      holder: "Cold storage",
      visibility: "shared",
    };

    expect(validateInventoryItem({ ...base, quantity: "0" }).ok).toBe(true);
    expect(getFieldIssue(validateInventoryItem({ ...base, quantity: 1.5 }), "quantity")?.code).toBe(
      "invalid",
    );
    expect(getFieldIssue(validateInventoryItem({ ...base, quantity: -1 }), "quantity")?.code).toBe(
      "invalid",
    );
  });

  it("checks boon references and severity", () => {
    const result = validateBoon({
      debtorId: "",
      creditorId: "agnes-farkas",
      severity: "Enormous",
      reason: "A promise",
    });

    expect(getFieldIssue(result, "debtorId")?.code).toBe("required");
    expect(getFieldIssue(result, "severity")?.code).toBe("invalid");
  });

  it("normalizes valid invite email and rejects malformed input", () => {
    expect(validateInviteEmail("  Player@Example.COM ")).toEqual({
      ok: true,
      value: "player@example.com",
      issues: [],
    });
    expect(validateInviteEmail("not-an-email").ok).toBe(false);
  });
});

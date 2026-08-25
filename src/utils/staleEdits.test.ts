import { describe, expect, it } from "vitest";
import {
  STALE_EDIT_CODE,
  STALE_EDIT_MESSAGE,
  StaleEditError,
  assertUpdatedAtIsCurrent,
  assertUpdatedAtMutationApplied,
  checkUpdatedAtPrecondition,
  createUpdatedAtPrecondition,
  didUpdatedAtPreconditionFail,
  isStaleEditError,
  isUpdatedAtStale,
} from "./staleEdits";

const openedAt = "2026-08-24T10:00:00.123456+00:00";
const changedAt = "2026-08-24T10:01:00.123456+00:00";

describe("updatedAt preconditions", () => {
  it("creates the exact database precondition", () => {
    expect(createUpdatedAtPrecondition(openedAt)).toEqual({
      column: "updated_at",
      value: openedAt,
    });
  });

  it("compares exact version tokens", () => {
    expect(checkUpdatedAtPrecondition(openedAt, openedAt)).toEqual({
      status: "current",
      expectedUpdatedAt: openedAt,
      actualUpdatedAt: openedAt,
    });
    expect(isUpdatedAtStale(openedAt, changedAt)).toBe(true);
  });

  it("does not collapse differently encoded tokens before a database equality check", () => {
    expect(isUpdatedAtStale("2026-08-24T10:00:00Z", "2026-08-24T12:00:00+02:00")).toBe(true);
  });

  it("rejects invalid or padded timestamp preconditions", () => {
    expect(() => createUpdatedAtPrecondition("yesterday")).toThrow(TypeError);
    expect(() => createUpdatedAtPrecondition(` ${openedAt}`)).toThrow(TypeError);
  });

  it("recognizes a zero-row guarded mutation as a failed precondition", () => {
    expect(didUpdatedAtPreconditionFail(0)).toBe(true);
    expect(didUpdatedAtPreconditionFail(1)).toBe(false);
    expect(didUpdatedAtPreconditionFail(null)).toBe(false);
    expect(() => didUpdatedAtPreconditionFail(-1)).toThrow(TypeError);
  });

  it("throws a reload-oriented error for a stale record", () => {
    expect(() => assertUpdatedAtIsCurrent(openedAt, changedAt)).toThrow(StaleEditError);

    try {
      assertUpdatedAtIsCurrent(openedAt, changedAt);
    } catch (error) {
      expect(isStaleEditError(error)).toBe(true);
      expect(error).toMatchObject({
        code: STALE_EDIT_CODE,
        message: STALE_EDIT_MESSAGE,
        expectedUpdatedAt: openedAt,
        actualUpdatedAt: changedAt,
      });
    }
  });

  it("throws the same error when an updatedAt-guarded mutation affects no rows", () => {
    expect(() => assertUpdatedAtMutationApplied(openedAt, 0)).toThrow(STALE_EDIT_MESSAGE);
    expect(() => assertUpdatedAtMutationApplied(openedAt, 1)).not.toThrow();
  });

  it("recognizes serialized stale errors by their stable code", () => {
    expect(isStaleEditError({ code: STALE_EDIT_CODE })).toBe(true);
    expect(isStaleEditError({ code: "SOMETHING_ELSE" })).toBe(false);
  });
});

export const STALE_EDIT_CODE = "STALE_EDIT" as const;
export const STALE_EDIT_MESSAGE =
  "This record changed after you opened it. Reload the latest version before saving again.";

export interface UpdatedAtPrecondition {
  column: "updated_at";
  value: string;
}

export interface UpdatedAtComparison {
  status: "current" | "stale";
  expectedUpdatedAt: string;
  actualUpdatedAt: string;
}

function requireTimestamp(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() !== value || !value) {
    throw new TypeError(`${label} must be a non-empty ISO date-time string.`);
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new TypeError(`${label} must be a valid ISO date-time string.`);
  }
  return value;
}

/** Builds the exact `.eq(column, value)` condition for a guarded Supabase update. */
export function createUpdatedAtPrecondition(updatedAt: unknown): UpdatedAtPrecondition {
  return { column: "updated_at", value: requireTimestamp(updatedAt, "updatedAt") };
}

/**
 * Compares exact version tokens, matching the database `updated_at = expected` precondition.
 */
export function checkUpdatedAtPrecondition(
  expectedUpdatedAt: unknown,
  actualUpdatedAt: unknown,
): UpdatedAtComparison {
  const expected = requireTimestamp(expectedUpdatedAt, "expectedUpdatedAt");
  const actual = requireTimestamp(actualUpdatedAt, "actualUpdatedAt");
  return {
    status: expected === actual ? "current" : "stale",
    expectedUpdatedAt: expected,
    actualUpdatedAt: actual,
  };
}

export function isUpdatedAtStale(expectedUpdatedAt: unknown, actualUpdatedAt: unknown): boolean {
  return checkUpdatedAtPrecondition(expectedUpdatedAt, actualUpdatedAt).status === "stale";
}

export function didUpdatedAtPreconditionFail(affectedRowCount: number | null): boolean {
  if (affectedRowCount === null) return false;
  if (!Number.isSafeInteger(affectedRowCount) || affectedRowCount < 0) {
    throw new TypeError("affectedRowCount must be a non-negative integer or null.");
  }
  return affectedRowCount === 0;
}

export class StaleEditError extends Error {
  readonly code = STALE_EDIT_CODE;
  readonly expectedUpdatedAt: string;
  readonly actualUpdatedAt?: string;

  constructor(expectedUpdatedAt: string, actualUpdatedAt?: string) {
    super(STALE_EDIT_MESSAGE);
    this.name = "StaleEditError";
    this.expectedUpdatedAt = expectedUpdatedAt;
    this.actualUpdatedAt = actualUpdatedAt;
  }
}

export function assertUpdatedAtIsCurrent(
  expectedUpdatedAt: unknown,
  actualUpdatedAt: unknown,
): void {
  const comparison = checkUpdatedAtPrecondition(expectedUpdatedAt, actualUpdatedAt);
  if (comparison.status === "stale") {
    throw new StaleEditError(comparison.expectedUpdatedAt, comparison.actualUpdatedAt);
  }
}

export function assertUpdatedAtMutationApplied(
  expectedUpdatedAt: unknown,
  affectedRowCount: number | null,
): void {
  const expected = requireTimestamp(expectedUpdatedAt, "expectedUpdatedAt");
  if (didUpdatedAtPreconditionFail(affectedRowCount)) throw new StaleEditError(expected);
}

export function isStaleEditError(error: unknown): error is StaleEditError {
  return (
    error instanceof StaleEditError ||
    (typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code === STALE_EDIT_CODE)
  );
}

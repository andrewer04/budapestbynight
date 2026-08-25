export interface ValidationIssue {
  field: string;
  code: string;
  message: string;
}

export type ValidationResult<T> =
  | { ok: true; value: T; issues: [] }
  | { ok: false; issues: ValidationIssue[] };

export const FIELD_LIMITS = {
  name: 120,
  title: 200,
  shortText: 500,
  markdown: 50_000,
  tag: 40,
  tags: 10,
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function issue(field: string, code: string, message: string): ValidationIssue {
  return { field, code, message };
}

function normalizeLine(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeMarkdown(value: string): string {
  return value.replace(/\r\n?/g, "\n").trim();
}

function requiredText(
  issues: ValidationIssue[],
  field: string,
  label: string,
  value: unknown,
  maximumLength: number,
  normalize: (text: string) => string = normalizeLine,
): string {
  const normalized = typeof value === "string" ? normalize(value) : "";
  if (!normalized) {
    issues.push(issue(field, "required", `${label} is required.`));
  } else if (normalized.length > maximumLength) {
    issues.push(
      issue(
        field,
        "too_long",
        `${label} must be ${maximumLength.toLocaleString()} characters or fewer.`,
      ),
    );
  }
  return normalized;
}

function optionalText(
  issues: ValidationIssue[],
  field: string,
  label: string,
  value: unknown,
  maximumLength: number,
  normalize: (text: string) => string = normalizeLine,
): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = normalize(value);
  if (!normalized) return undefined;
  if (normalized.length > maximumLength) {
    issues.push(
      issue(
        field,
        "too_long",
        `${label} must be ${maximumLength.toLocaleString()} characters or fewer.`,
      ),
    );
  }
  return normalized;
}

function finish<T>(issues: ValidationIssue[], value: T): ValidationResult<T> {
  return issues.length === 0 ? { ok: true, value, issues: [] } : { ok: false, issues };
}

export function getFieldIssue(
  result: ValidationResult<unknown>,
  field: string,
): ValidationIssue | undefined {
  return result.ok ? undefined : result.issues.find((candidate) => candidate.field === field);
}

export interface OnboardingInput {
  displayName: unknown;
  characterName: unknown;
}

export interface ValidOnboardingInput {
  displayName: string;
  characterName: string;
}

export function validateOnboarding(input: OnboardingInput): ValidationResult<ValidOnboardingInput> {
  const issues: ValidationIssue[] = [];
  const value = {
    displayName: requiredText(
      issues,
      "displayName",
      "Display name",
      input.displayName,
      FIELD_LIMITS.name,
    ),
    characterName: requiredText(
      issues,
      "characterName",
      "Character name",
      input.characterName,
      FIELD_LIMITS.name,
    ),
  };
  return finish(issues, value);
}

export interface PrivateNoteInput {
  title?: unknown;
  body: unknown;
  tags?: unknown;
}

export interface ValidPrivateNoteInput {
  title?: string;
  body: string;
  tags: string[];
}

export function validatePrivateNote(input: PrivateNoteInput): ValidationResult<ValidPrivateNoteInput> {
  const issues: ValidationIssue[] = [];
  const title = optionalText(issues, "title", "Title", input.title, FIELD_LIMITS.title);
  const body = requiredText(
    issues,
    "body",
    "Note",
    input.body,
    FIELD_LIMITS.markdown,
    normalizeMarkdown,
  );

  let tags: string[] = [];
  if (input.tags !== undefined && !Array.isArray(input.tags)) {
    issues.push(issue("tags", "invalid", "Tags must be a list."));
  } else if (Array.isArray(input.tags)) {
    const seen = new Set<string>();
    for (const rawTag of input.tags) {
      const tag = typeof rawTag === "string" ? normalizeLine(rawTag) : "";
      if (!tag) continue;
      if (tag.length > FIELD_LIMITS.tag) {
        issues.push(
          issue(
            "tags",
            "tag_too_long",
            `Each tag must be ${FIELD_LIMITS.tag} characters or fewer.`,
          ),
        );
        continue;
      }
      const key = tag.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        tags.push(tag);
      }
    }
    if (tags.length > FIELD_LIMITS.tags) {
      issues.push(
        issue("tags", "too_many", `Use no more than ${FIELD_LIMITS.tags} tags.`),
      );
      tags = tags.slice(0, FIELD_LIMITS.tags);
    }
  }

  return finish(issues, { title, body, tags });
}

export type PlayerVisibility = "shared" | "private";
export type QuestStatusInput = "upcoming" | "ongoing" | "completed";
export type PriorityInput = "urgent" | "high" | "normal" | "low";

export interface QuestInput {
  title: unknown;
  description: unknown;
  status: unknown;
  priority: unknown;
  owner: unknown;
  visibility?: unknown;
}

export interface ValidQuestInput {
  title: string;
  description: string;
  status: QuestStatusInput;
  priority: PriorityInput;
  owner: string;
  visibility: PlayerVisibility;
}

const QUEST_STATUSES = new Set<QuestStatusInput>(["upcoming", "ongoing", "completed"]);
const PRIORITIES = new Set<PriorityInput>(["urgent", "high", "normal", "low"]);

export function validateQuest(input: QuestInput): ValidationResult<ValidQuestInput> {
  const issues: ValidationIssue[] = [];
  const title = requiredText(issues, "title", "Title", input.title, FIELD_LIMITS.title);
  const description = requiredText(
    issues,
    "description",
    "Description",
    input.description,
    FIELD_LIMITS.markdown,
    normalizeMarkdown,
  );
  const owner = requiredText(issues, "owner", "Owner", input.owner, FIELD_LIMITS.name);
  const status = input.status as QuestStatusInput;
  const priority = input.priority as PriorityInput;
  const visibility = (input.visibility ?? "shared") as PlayerVisibility;

  if (!QUEST_STATUSES.has(status)) {
    issues.push(issue("status", "invalid", "Choose a valid quest status."));
  }
  if (!PRIORITIES.has(priority)) {
    issues.push(issue("priority", "invalid", "Choose a valid priority."));
  }
  if (visibility !== "shared" && visibility !== "private") {
    issues.push(
      issue("visibility", "invalid", "Player forms support shared or private visibility."),
    );
  }

  return finish(issues, { title, description, owner, status, priority, visibility });
}

export interface InventoryInput {
  name: unknown;
  description?: unknown;
  quantity: unknown;
  category: unknown;
  holder: unknown;
  acquisition?: unknown;
  visibility: unknown;
}

export interface ValidInventoryInput {
  name: string;
  description?: string;
  quantity: number;
  category: string;
  holder: string;
  acquisition?: string;
  visibility: PlayerVisibility;
}

function parseQuantity(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return undefined;
}

export function validateInventoryItem(
  input: InventoryInput,
): ValidationResult<ValidInventoryInput> {
  const issues: ValidationIssue[] = [];
  const name = requiredText(issues, "name", "Name", input.name, FIELD_LIMITS.title);
  const description = optionalText(
    issues,
    "description",
    "Description",
    input.description,
    FIELD_LIMITS.markdown,
    normalizeMarkdown,
  );
  const category = requiredText(
    issues,
    "category",
    "Category",
    input.category,
    FIELD_LIMITS.name,
  );
  const holder = requiredText(issues, "holder", "Holder", input.holder, FIELD_LIMITS.name);
  const acquisition = optionalText(
    issues,
    "acquisition",
    "Acquisition source",
    input.acquisition,
    FIELD_LIMITS.shortText,
  );
  const quantity = parseQuantity(input.quantity);
  const visibility = input.visibility as PlayerVisibility;

  if (quantity === undefined || !Number.isSafeInteger(quantity) || quantity < 0) {
    issues.push(
      issue("quantity", "invalid", "Quantity must be a non-negative whole number."),
    );
  }
  if (visibility !== "shared" && visibility !== "private") {
    issues.push(issue("visibility", "invalid", "Choose shared or private visibility."));
  }

  return finish(issues, {
    name,
    description,
    quantity: quantity ?? 0,
    category,
    holder,
    acquisition,
    visibility,
  });
}

export interface BoonInput {
  debtorId: unknown;
  creditorId: unknown;
  severity: unknown;
  reason: unknown;
}

export type BoonSeverityInput = "Trivial" | "Minor" | "Major" | "Life";

export interface ValidBoonInput {
  debtorId: string;
  creditorId: string;
  severity: BoonSeverityInput;
  reason: string;
}

const BOON_SEVERITIES = new Set<BoonSeverityInput>(["Trivial", "Minor", "Major", "Life"]);

export function validateBoon(input: BoonInput): ValidationResult<ValidBoonInput> {
  const issues: ValidationIssue[] = [];
  const debtorId = requiredText(issues, "debtorId", "Debtor", input.debtorId, FIELD_LIMITS.name);
  const creditorId = requiredText(
    issues,
    "creditorId",
    "Creditor",
    input.creditorId,
    FIELD_LIMITS.name,
  );
  const reason = requiredText(
    issues,
    "reason",
    "Reason",
    input.reason,
    FIELD_LIMITS.markdown,
    normalizeMarkdown,
  );
  const severity = input.severity as BoonSeverityInput;
  if (!BOON_SEVERITIES.has(severity)) {
    issues.push(issue("severity", "invalid", "Choose a valid boon severity."));
  }

  return finish(issues, { debtorId, creditorId, severity, reason });
}

export function validateInviteEmail(value: unknown): ValidationResult<string> {
  const issues: ValidationIssue[] = [];
  const email = requiredText(issues, "email", "Email", value, 320).toLowerCase();
  if (email && !EMAIL_PATTERN.test(email)) {
    issues.push(issue("email", "invalid", "Enter a valid email address."));
  }
  return finish(issues, email);
}

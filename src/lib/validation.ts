import { validationError } from "./errors";
import { localeTag } from "./i18n";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type AllowedUploadType = (typeof ALLOWED_UPLOAD_TYPES)[number];

const ALLOWED_UPLOAD_TYPE_SET = new Set<string>(ALLOWED_UPLOAD_TYPES);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function requireText(value: string, label: string, maximumLength = 10_000): string {
  const normalized = value.trim();
  if (!normalized) throw validationError(`${label} is required.`);
  if (normalized.length > maximumLength) {
    throw validationError(`${label} must be ${maximumLength.toLocaleString(localeTag)} characters or fewer.`);
  }
  return normalized;
}

export function optionalText(value: string | null | undefined, maximumLength = 10_000): string | null {
  const normalized = value?.trim() ?? "";
  if (!normalized) return null;
  if (normalized.length > maximumLength) {
    throw validationError(`This value must be ${maximumLength.toLocaleString(localeTag)} characters or fewer.`);
  }
  return normalized;
}

export function requireUuid(value: string, label = "Identifier"): string {
  if (!UUID_PATTERN.test(value)) throw validationError(`${label} is not valid.`);
  return value;
}

export function normalizeTags(tags: readonly string[], maximumTags = 20): string[] {
  const unique = new Map<string, string>();
  for (const tag of tags) {
    const normalized = tag.trim();
    if (!normalized) continue;
    if (normalized.length > 40) throw validationError("Tags must be 40 characters or fewer.");
    unique.set(normalized.toLocaleLowerCase(), normalized);
  }
  if (unique.size > maximumTags) throw validationError(`Use no more than ${maximumTags} tags.`);
  return [...unique.values()];
}

export function validateUpload(file: Pick<File, "name" | "size" | "type">): AllowedUploadType {
  if (file.size <= 0) throw validationError("Choose a non-empty file.");
  if (file.size > MAX_UPLOAD_BYTES) throw validationError("Files must be 10 MB or smaller.");
  if (!ALLOWED_UPLOAD_TYPE_SET.has(file.type)) {
    throw validationError("Only JPEG, PNG, WebP, and PDF files are allowed.");
  }
  return file.type as AllowedUploadType;
}

export function safeStorageFilename(filename: string): string {
  const dot = filename.lastIndexOf(".");
  const extension = dot >= 0 ? filename.slice(dot).toLocaleLowerCase() : "";
  const base = (dot >= 0 ? filename.slice(0, dot) : filename)
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "file"}${extension}`;
}

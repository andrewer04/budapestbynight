export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type UploadKind = "jpeg" | "png" | "webp" | "pdf";

export interface UploadCandidate {
  readonly name: string;
  readonly size: number;
  readonly type: string;
  readonly bytes?: Uint8Array;
  slice?: (start?: number, end?: number) => { arrayBuffer: () => Promise<ArrayBuffer> };
  arrayBuffer?: () => Promise<ArrayBuffer>;
}

export interface UploadValidationIssue {
  code:
    | "invalid_name"
    | "empty_file"
    | "too_large"
    | "dangerous_extension"
    | "unsupported_extension"
    | "unsupported_type"
    | "type_mismatch"
    | "unreadable_content"
    | "unrecognized_content"
    | "signature_mismatch";
  message: string;
}

export interface ValidatedUpload {
  name: string;
  size: number;
  kind: UploadKind;
  extension: string;
  mimeType: string;
}

export type UploadValidationResult =
  | { ok: true; value: ValidatedUpload; issues: [] }
  | { ok: false; issues: UploadValidationIssue[] };

interface AllowedType {
  kind: UploadKind;
  mimeType: string;
  extensions: readonly string[];
}

const ALLOWED_TYPES: readonly AllowedType[] = [
  { kind: "jpeg", mimeType: "image/jpeg", extensions: ["jpg", "jpeg"] },
  { kind: "png", mimeType: "image/png", extensions: ["png"] },
  { kind: "webp", mimeType: "image/webp", extensions: ["webp"] },
  { kind: "pdf", mimeType: "application/pdf", extensions: ["pdf"] },
];

const BLOCKED_EXTENSIONS = new Set([
  "app",
  "bat",
  "cmd",
  "com",
  "cpl",
  "dll",
  "exe",
  "html",
  "htm",
  "jar",
  "js",
  "jse",
  "msi",
  "msp",
  "php",
  "ps1",
  "scr",
  "sh",
  "svg",
  "vbs",
  "wsf",
]);

function normalizedMime(type: string): string {
  return type.split(";", 1)[0].trim().toLowerCase();
}

function extensionOf(name: string): string {
  const lastDot = name.lastIndexOf(".");
  return lastDot > 0 && lastDot < name.length - 1
    ? name.slice(lastDot + 1).toLowerCase()
    : "";
}

function allowedTypeForExtension(extension: string): AllowedType | undefined {
  return ALLOWED_TYPES.find((allowed) => allowed.extensions.includes(extension));
}

function allowedTypeForMime(mimeType: string): AllowedType | undefined {
  return ALLOWED_TYPES.find((allowed) => allowed.mimeType === mimeType);
}

function uploadIssue(
  code: UploadValidationIssue["code"],
  message: string,
): UploadValidationIssue {
  return { code, message };
}

export function validateUploadMetadata(file: UploadCandidate): UploadValidationIssue[] {
  const issues: UploadValidationIssue[] = [];
  const name = file.name.trim();
  const extension = extensionOf(name);
  const mimeType = normalizedMime(file.type);

  if (!name || /[\u0000-\u001f\u007f/\\]/.test(name) || name === "." || name === "..") {
    issues.push(uploadIssue("invalid_name", "Choose a file with a valid name."));
  }
  if (!Number.isSafeInteger(file.size) || file.size <= 0) {
    issues.push(uploadIssue("empty_file", "The selected file is empty."));
  } else if (file.size > MAX_UPLOAD_BYTES) {
    issues.push(uploadIssue("too_large", "Files must be 10 MB or smaller."));
  }

  const extensionSegments = name
    .toLowerCase()
    .split(".")
    .slice(1, -1);
  if (extensionSegments.some((segment) => BLOCKED_EXTENSIONS.has(segment))) {
    issues.push(
      uploadIssue("dangerous_extension", "Executable or active-content files are not allowed."),
    );
  }

  const extensionType = allowedTypeForExtension(extension);
  if (!extensionType) {
    issues.push(
      uploadIssue("unsupported_extension", "Use a JPEG, PNG, WebP, or PDF file."),
    );
  }

  // Empty and generic MIME values are resolved from the verified file signature below.
  const mimeTypeIsGeneric = mimeType === "" || mimeType === "application/octet-stream";
  const mimeAllowedType = mimeTypeIsGeneric ? undefined : allowedTypeForMime(mimeType);
  if (!mimeTypeIsGeneric && !mimeAllowedType) {
    issues.push(uploadIssue("unsupported_type", "The file type is not supported."));
  } else if (extensionType && mimeAllowedType && extensionType.kind !== mimeAllowedType.kind) {
    issues.push(uploadIssue("type_mismatch", "The filename and reported file type do not match."));
  }

  return issues;
}

function startsWith(bytes: Uint8Array, expected: readonly number[]): boolean {
  return expected.every((byte, index) => bytes[index] === byte);
}

export function identifyUploadKind(bytes: Uint8Array): UploadKind | null {
  if (bytes.length >= 3 && startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (
    bytes.length >= 8 &&
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return "png";
  }
  if (
    bytes.length >= 12 &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes.slice(8), [0x57, 0x45, 0x42, 0x50])
  ) {
    return "webp";
  }
  if (bytes.length >= 5 && startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf";
  return null;
}

async function readSignature(file: UploadCandidate): Promise<Uint8Array | null> {
  if (file.bytes) return file.bytes.slice(0, 16);
  try {
    if (file.slice) {
      return new Uint8Array(await file.slice(0, 16).arrayBuffer());
    }
    if (file.arrayBuffer) {
      return new Uint8Array(await file.arrayBuffer()).slice(0, 16);
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Performs client-side extension, MIME, size, and magic-byte validation.
 * The server/storage layer must repeat these checks because browser input is untrusted.
 */
export async function validateUpload(file: UploadCandidate): Promise<UploadValidationResult> {
  const issues = validateUploadMetadata(file);
  if (issues.length > 0) return { ok: false, issues };

  const signature = await readSignature(file);
  if (!signature) {
    return {
      ok: false,
      issues: [uploadIssue("unreadable_content", "The file could not be inspected.")],
    };
  }

  const kind = identifyUploadKind(signature);
  if (!kind) {
    return {
      ok: false,
      issues: [uploadIssue("unrecognized_content", "The file content is not a supported format.")],
    };
  }

  const extension = extensionOf(file.name.trim());
  const expectedType = allowedTypeForExtension(extension);
  if (!expectedType || expectedType.kind !== kind) {
    return {
      ok: false,
      issues: [
        uploadIssue("signature_mismatch", "The file content does not match its filename."),
      ],
    };
  }

  return {
    ok: true,
    value: {
      name: file.name.trim(),
      size: file.size,
      kind,
      extension,
      mimeType: expectedType.mimeType,
    },
    issues: [],
  };
}

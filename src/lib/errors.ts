export type DataErrorCode =
  | "configuration"
  | "authentication_required"
  | "validation"
  | "permission_denied"
  | "not_found"
  | "conflict"
  | "upload"
  | "rate_limited"
  | "network"
  | "unknown";

export interface DataErrorOptions {
  code: DataErrorCode;
  message: string;
  userMessage?: string;
  status?: number;
  retryable?: boolean;
  details?: unknown;
  cause?: unknown;
}

/** A safe, typed error boundary between Supabase and the UI. */
export class DataError extends Error {
  readonly code: DataErrorCode;
  readonly userMessage: string;
  readonly technicalMessage: string;
  readonly status?: number;
  readonly retryable: boolean;
  readonly details?: unknown;

  constructor(options: DataErrorOptions) {
    const userMessage = options.userMessage ?? defaultUserMessage(options.code);
    super(userMessage, { cause: options.cause });
    this.name = "DataError";
    this.code = options.code;
    this.userMessage = userMessage;
    this.technicalMessage = options.message;
    this.status = options.status;
    this.retryable = options.retryable ?? isRetryableCode(options.code);
    this.details = options.details;
  }
}

export class StaleWriteError extends DataError {
  readonly entity: string;
  readonly entityId: string;

  constructor(entity: string, entityId: string, cause?: unknown) {
    super({
      code: "conflict",
      message: `The ${entity} ${entityId} changed before this update was saved.`,
      userMessage: "Someone else changed this record. Reload it before trying again.",
      status: 409,
      retryable: false,
      cause,
    });
    this.name = "StaleWriteError";
    this.entity = entity;
    this.entityId = entityId;
  }
}

interface ErrorLike {
  message?: unknown;
  code?: unknown;
  status?: unknown;
  details?: unknown;
  hint?: unknown;
  name?: unknown;
}

const PERMISSION_CODES = new Set(["42501", "PGRST301"]);
const CONFLICT_CODES = new Set(["23505", "40001", "40P01"]);
const VALIDATION_CODES = new Set(["22000", "22001", "22P02", "23502", "23503", "23514"]);

export function toDataError(error: unknown, fallbackMessage = "The request failed."): DataError {
  if (error instanceof DataError) return error;

  const value = asErrorLike(error);
  const message = typeof value.message === "string" ? value.message : fallbackMessage;
  const code = typeof value.code === "string" ? value.code : undefined;
  const status = typeof value.status === "number" ? value.status : undefined;
  const normalizedMessage = message.toLocaleLowerCase();

  if (status === 401 || normalizedMessage.includes("jwt") || normalizedMessage.includes("not authenticated")) {
    return new DataError({
      code: "authentication_required",
      message,
      status: status ?? 401,
      cause: error,
    });
  }

  if (status === 403 || (code && PERMISSION_CODES.has(code))) {
    return new DataError({ code: "permission_denied", message, status: status ?? 403, cause: error });
  }

  if (status === 404 || code === "PGRST116") {
    return new DataError({ code: "not_found", message, status: status ?? 404, cause: error });
  }

  if (status === 409 || (code && CONFLICT_CODES.has(code))) {
    return new DataError({ code: "conflict", message, status: status ?? 409, cause: error });
  }

  if (status === 422 || (code && VALIDATION_CODES.has(code))) {
    return new DataError({ code: "validation", message, status: status ?? 422, cause: error });
  }

  if (status === 429 || normalizedMessage.includes("rate limit")) {
    return new DataError({ code: "rate_limited", message, status: status ?? 429, cause: error });
  }

  if (
    normalizedMessage.includes("failed to fetch") ||
    normalizedMessage.includes("network") ||
    normalizedMessage.includes("load failed")
  ) {
    return new DataError({ code: "network", message, status, cause: error });
  }

  return new DataError({
    code: "unknown",
    message,
    status,
    details: value.details,
    cause: error,
  });
}

const FUNCTION_USER_MESSAGES: Record<string, string> = {
  last_administrator: "The final active administrator cannot be removed. Add another administrator first.",
  self_revoke: "Administrators cannot revoke their own membership. Ask another administrator.",
  character_unavailable: "The selected character is no longer available. Choose another character.",
  invalid_character: "Player memberships require an available character. Staff memberships cannot select one.",
  invalid_email: "Enter a valid email address.",
  invalid_invitation: "Check the invitation's email, role, and character and try again.",
  invitation_not_found: "This invitation is no longer pending. Refresh the invitations list.",
  membership_not_found: "This membership no longer exists. Refresh the members list.",
  invite_failed: "The invitation email could not be sent. Check the recipient and try again.",
};

/** Reads known public error codes without exposing arbitrary server diagnostics. */
export async function toFunctionDataError(
  error: unknown,
  response: { status?: number } | null | undefined,
  fallbackMessage = "The request failed.",
): Promise<DataError> {
  const value = asErrorLike(error);
  const context = typeof error === "object" && error !== null && "context" in error
    ? (error as { context?: unknown }).context
    : undefined;
  const contextStatus = typeof context === "object" && context !== null && "status" in context && typeof context.status === "number"
    ? context.status
    : undefined;
  const status = typeof response?.status === "number" ? response.status : contextStatus;
  const bodySource = response instanceof Response ? response : context instanceof Response ? context : null;
  if (bodySource && status !== 429) {
    try {
      const body: unknown = await bodySource.clone().json();
      const bodyCode = asErrorLike(body).code;
      const userMessage = typeof bodyCode === "string" && Object.hasOwn(FUNCTION_USER_MESSAGES, bodyCode)
        ? FUNCTION_USER_MESSAGES[bodyCode] : undefined;
      if (userMessage) {
        const mapped = toDataError({ status, message: userMessage });
        return new DataError({ code: mapped.code, status, message: userMessage, userMessage, retryable: false, cause: error });
      }
    } catch {
      // Non-JSON or already-consumed responses retain the HTTP-status fallback.
    }
  }
  if (status === undefined) return toDataError(error, fallbackMessage);
  return toDataError({
    message: typeof value.message === "string" ? value.message : fallbackMessage,
    code: value.code,
    status,
    details: value.details,
  }, fallbackMessage);
}

export function permissionDenied(message = "You do not have permission to do that."): DataError {
  return new DataError({
    code: "permission_denied",
    message,
    userMessage: message,
    status: 403,
    retryable: false,
  });
}

export function validationError(message: string, details?: unknown): DataError {
  return new DataError({
    code: "validation",
    message,
    userMessage: message,
    status: 422,
    retryable: false,
    details,
  });
}

function asErrorLike(error: unknown): ErrorLike {
  return typeof error === "object" && error !== null ? (error as ErrorLike) : {};
}

function isRetryableCode(code: DataErrorCode): boolean {
  return code === "network" || code === "rate_limited" || code === "unknown";
}

function defaultUserMessage(code: DataErrorCode): string {
  switch (code) {
    case "configuration":
      return "The portal is not configured correctly. Contact an administrator.";
    case "authentication_required":
      return "Sign in to continue.";
    case "validation":
      return "Check the highlighted information and try again.";
    case "permission_denied":
      return "You do not have permission to do that.";
    case "not_found":
      return "That record could not be found.";
    case "conflict":
      return "This record changed elsewhere. Reload it before trying again.";
    case "upload":
      return "The file could not be uploaded.";
    case "rate_limited":
      return "Too many requests were made. Wait a moment and try again.";
    case "network":
      return "The portal could not reach the server. Check your connection and try again.";
    default:
      return "Something went wrong. Try again.";
  }
}

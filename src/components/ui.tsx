import { Children, cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type PropsWithChildren, type ReactElement, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { AlertCircle, AlertTriangle, LoaderCircle, LockKeyhole, RefreshCw, ShieldX, X } from "lucide-react";
import { UNSAFE_DataRouterContext, useBlocker } from "react-router-dom";
import { useEditorGuard } from "./EditorGuard";
import type { Priority, Visibility } from "../types";
import { t } from "../lib/i18n";

export function Section({ title, icon, action, children, className = "" }: PropsWithChildren<{ title: string; icon?: ReactNode; action?: ReactNode; className?: string }>) {
  return (
    <section className={`section ${className}`}>
      <header className="section__header">
        <h2>{icon}<span>{title}</span></h2>
        {action ? <div className="section__action">{action}</div> : null}
      </header>
      <div className="section__body">{children}</div>
    </section>
  );
}

export function PriorityMark({ priority }: { priority: Priority }) {
  return (
    <span className={`priority priority--${priority}`} aria-label={`${t(priority)} ${t("priority")}`}>
      <AlertTriangle aria-hidden="true" />
      <span>{t(priority)}</span>
    </span>
  );
}

const enumStatusLabels = new Set<Parameters<typeof t>[0]>([
  "Active", "Missing", "Dead", "Unknown", "Owed", "Called in", "Fulfilled", "Disputed",
  "Wanted", "Researching", "Acquired", "Unavailable", "active", "pending", "accepted", "revoked", "expired",
  "player", "storyteller", "administrator",
]);

export function Status({ children, tone = "neutral" }: PropsWithChildren<{ tone?: "neutral" | "gold" | "red" | "green" | "amber" }>) {
  const label = typeof children === "string" && enumStatusLabels.has(children as Parameters<typeof t>[0])
    ? t(children as Parameters<typeof t>[0])
    : children;
  return <span className={`status status--${tone}`}>{label}</span>;
}

export function PrivacyBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`privacy-badge${compact ? " privacy-badge--compact" : ""}`}>
      <LockKeyhole aria-hidden="true" />
      {compact ? t("Private") : t("Private — only you can see this")}
    </span>
  );
}

const visibilityLabels: Record<Visibility, Parameters<typeof t>[0]> = {
  shared: "Shared — chronicle members",
  private: "Private — only you can see this",
  storyteller_only: "Storyteller only",
  scheduled_reveal: "Scheduled reveal",
};

export function VisibilityBadge({ visibility, compact = false }: { visibility: Visibility; compact?: boolean }) {
  if (visibility === "private") return <PrivacyBadge compact={compact} />;
  return (
    <span className={`visibility-badge visibility-badge--${visibility}${compact ? " visibility-badge--compact" : ""}`}>
      <LockKeyhole aria-hidden="true" />
      {t(visibilityLabels[visibility])}
    </span>
  );
}

const DialogDismissContext = createContext<{ original: () => void; replacement: () => void } | null>(null);

export function Button({ variant = "primary", className = "", onClick, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const dialogDismiss = useContext(DialogDismissContext);
  const resolvedOnClick = dialogDismiss && onClick === dialogDismiss.original ? dialogDismiss.replacement : onClick;
  return <button className={`button button--${variant} ${className}`} onClick={resolvedOnClick} {...props} />;
}

export function Dialog({ title, description, children, onClose, wide = false, busy = false, guardUnsavedChanges }: PropsWithChildren<{
  title: string;
  description?: string;
  onClose: () => void;
  wide?: boolean;
  busy?: boolean;
  guardUnsavedChanges?: boolean;
}>) {
  const editorGuard = useEditorGuard();
  const dialogRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const titleId = useId();
  const descriptionId = useId();
  const automaticallyGuard = isValidElement(children) && children.type === "form";
  const shouldGuard = guardUnsavedChanges ?? automaticallyGuard;
  const initialFormStateRef = useRef<string | null>(null);
  const navigationProceedRef = useRef<(() => void) | null>(null);
  const navigationResetRef = useRef<(() => void) | null>(null);
  const requestCloseRef = useRef<() => void>(() => undefined);
  const [dirty, setDirty] = useState(false);
  const [discardIntent, setDiscardIntent] = useState<"close" | "navigate" | null>(null);
  const dataRouterContext = useContext(UNSAFE_DataRouterContext);

  const readFormState = useCallback(() => serializeFormState(dialogRef.current), []);
  const refreshDirtyState = useCallback(() => {
    if (!shouldGuard) return;
    const next = readFormState();
    if (initialFormStateRef.current === null) initialFormStateRef.current = next;
    setDirty(next !== initialFormStateRef.current);
  }, [readFormState, shouldGuard]);

  const requestClose = useCallback(() => {
    if (busy) return;
    if (shouldGuard && dirty) {
      dialogRef.current?.scrollTo?.({ top: 0 });
      setDiscardIntent("close");
    }
    else onClose();
  }, [busy, dirty, onClose, shouldGuard]);
  requestCloseRef.current = requestClose;
  const handleNavigationBlocked = useCallback((proceed: () => void, reset: () => void) => {
    if (busy) {
      reset();
      return;
    }
    navigationProceedRef.current = proceed;
    navigationResetRef.current = reset;
    dialogRef.current?.scrollTo?.({ top: 0 });
    setDiscardIntent("navigate");
  }, [busy]);

  useEffect(() => {
    if (!shouldGuard) return;
    return editorGuard.register((proceed) => {
      if (busy) return;
      if (dirty) handleNavigationBlocked(proceed, () => undefined);
      else proceed();
    });
  }, [editorGuard, shouldGuard, busy, dirty, handleNavigationBlocked]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTarget = dialogRef.current?.querySelector<HTMLElement>("[data-dialog-initial-focus]")
      ?? dialogRef.current?.querySelector<HTMLElement>("input:not([type='hidden']), select, textarea")
      ?? dialogRef.current?.querySelector<HTMLElement>("button:not(.icon-button), [href], [tabindex]:not([tabindex='-1'])")
      ?? dialogRef.current?.querySelector<HTMLElement>("button");
    focusTarget?.focus();

    queueMicrotask(() => {
      initialFormStateRef.current = readFormState();
      setDirty(false);
    });

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestCloseRef.current();
    };
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
      returnFocusRef.current?.focus();
    };
  }, [readFormState]);

  useEffect(() => {
    if (!shouldGuard || (!dirty && !busy)) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [busy, dirty, shouldGuard]);

  const trapFocus = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab") return;
    const focusRoot = discardIntent ? dialogRef.current?.querySelector<HTMLElement>(".dialog__discard") : dialogRef.current;
    const focusable = Array.from(focusRoot?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex='-1'])") ?? []);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const keepEditing = () => {
    navigationResetRef.current?.();
    navigationProceedRef.current = null;
    navigationResetRef.current = null;
    setDiscardIntent(null);
  };
  const discard = () => {
    const intent = discardIntent;
    // Commit the disabled blocker before onClose changes the URL.
    flushSync(() => {
      setDirty(false);
      setDiscardIntent(null);
    });
    if (intent === "navigate") navigationProceedRef.current?.();
    else onClose();
  };

  return createPortal(
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && requestClose()}>
      {shouldGuard && dataRouterContext ? <DialogNavigationGuard when={dirty || busy} onBlocked={handleNavigationBlocked} /> : null}
      <section ref={dialogRef} className={`dialog${wide ? " dialog--wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} aria-busy={busy || undefined} onKeyDown={trapFocus} onInputCapture={() => queueMicrotask(refreshDirtyState)} onChangeCapture={() => queueMicrotask(refreshDirtyState)}>
        <header className="dialog__header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <button className="icon-button" onClick={requestClose} aria-label={t("Close dialog")} disabled={busy}><X /></button>
        </header>
        <div className="dialog__body"><DialogDismissContext.Provider value={{ original: onClose, replacement: requestClose }}>{children}</DialogDismissContext.Provider></div>
        {discardIntent ? <div className="dialog__discard" role="alertdialog" aria-modal="true" aria-label={t("Discard unsaved changes?")}>
          <strong>{t("Discard unsaved changes?")}</strong>
          <p>{t("Your changes have not been saved.")}</p>
          <div className="form-actions">
            <Button type="button" variant="secondary" onClick={keepEditing} autoFocus>{t("Keep editing")}</Button>
            <Button type="button" variant="danger" onClick={discard}>{t("Discard changes")}</Button>
          </div>
        </div> : null}
      </section>
    </div>,
    document.body,
  );
}

function DialogNavigationGuard({ when, onBlocked }: { when: boolean; onBlocked: (proceed: () => void, reset: () => void) => void }) {
  const blocker = useBlocker(when);
  useEffect(() => {
    if (blocker.state === "blocked") onBlocked(blocker.proceed, blocker.reset);
  }, [blocker.state, onBlocked]);
  return null;
}

function serializeFormState(root: HTMLElement | null): string {
  if (!root) return "";
  return JSON.stringify(Array.from(root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:not([data-draft-ignore]), select:not([data-draft-ignore]), textarea:not([data-draft-ignore])")).map((control) => {
    if (control instanceof HTMLInputElement && control.type === "file") {
      return [control.name, Array.from(control.files ?? []).map((file) => [file.name, file.size, file.type, file.lastModified])];
    }
    if (control instanceof HTMLInputElement && (control.type === "checkbox" || control.type === "radio")) {
      return [control.name, control.value, control.checked];
    }
    if (control instanceof HTMLSelectElement && control.multiple) {
      return [control.name, Array.from(control.selectedOptions).map((option) => option.value)];
    }
    return [control.name, control.value];
  }));
}

export function Field({ label, children, hint }: PropsWithChildren<{ label: string; hint?: string }>) {
  const generatedControlId = useId();
  const hintId = useId();
  const child = Children.only(children);
  if (!isValidElement(child)) return null;
  const element = child as ReactElement<{ id?: string; "aria-describedby"?: string }>;
  const controlId = element.props.id ?? generatedControlId;
  const describedBy = [element.props["aria-describedby"], hint ? hintId : undefined].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={controlId}>{label}</label>
      {cloneElement(element, { id: controlId, "aria-describedby": describedBy })}
      {hint ? <small id={hintId}>{hint}</small> : null}
    </div>
  );
}

export function PageHeading({ title, intro, actions }: { title: string; intro: string; actions?: ReactNode }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{intro}</p>
      </div>
      {actions ? <div className="page-heading__actions">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return <div className="empty-state"><h3>{title}</h3><p>{body}</p>{action}</div>;
}

export function LoadingState({ label = t("Loading chronicle…") }: { label?: string }) {
  return <div className="app-state app-state--loading" role="status"><LoaderCircle aria-hidden="true" /><strong>{label}</strong><span>{t("Your permissions and chronicle records are being checked.")}</span></div>;
}

export function ErrorState({ title = t("The archive could not be opened"), message, onRetry, onSignOut }: { title?: string; message: string; onRetry?: () => void; onSignOut?: () => void }) {
  return <div className="app-state app-state--error" role="alert"><AlertCircle aria-hidden="true" /><strong>{title}</strong><span>{message}</span><div className="app-state__actions">{onRetry ? <Button variant="secondary" onClick={onRetry}><RefreshCw />{t("Try again")}</Button> : null}{onSignOut ? <Button variant="ghost" onClick={onSignOut}>{t("Sign out")}</Button> : null}</div></div>;
}

export function PermissionDenied({ message = t("Your chronicle role does not allow this action.") }: { message?: string }) {
  return <div className="app-state app-state--denied" role="alert"><ShieldX aria-hidden="true" /><strong>{t("Permission denied")}</strong><span>{message}</span></div>;
}

export function InlineNotice({ tone = "info", children }: PropsWithChildren<{ tone?: "info" | "success" | "warning" | "danger" }>) {
  return <div className={`inline-notice inline-notice--${tone}`} role={tone === "danger" ? "alert" : "status"}>{children}</div>;
}

export function ConfirmDialog({ title, description, confirmLabel, onClose, onConfirm, pending = false, danger = false }: {
  title: string;
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  pending?: boolean;
  danger?: boolean;
}) {
  const [internalPending, setInternalPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPending = pending || internalPending;
  const confirm = async () => {
    if (isPending) return;
    setInternalPending(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The operation could not be completed. Try again."));
    } finally {
      setInternalPending(false);
    }
  };
  return (
    <Dialog title={title} description={description} onClose={onClose} busy={isPending}>
      <div className="confirm-dialog">
        <AlertTriangle aria-hidden="true" />
        {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
        <div className="form-actions">
          <Button variant="secondary" type="button" onClick={onClose} disabled={isPending}>{t("Cancel")}</Button>
          <Button variant={danger ? "danger" : "primary"} type="button" onClick={() => void confirm()} disabled={isPending}>
            {isPending ? <LoaderCircle className="spin" aria-hidden="true" /> : null}{isPending ? t("Working…") : confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

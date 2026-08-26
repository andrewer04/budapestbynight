import { Children, cloneElement, isValidElement, useEffect, useId, useRef, type ButtonHTMLAttributes, type PropsWithChildren, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, AlertTriangle, LoaderCircle, LockKeyhole, RefreshCw, ShieldX, X } from "lucide-react";
import type { Priority, Visibility } from "../types";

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
    <span className={`priority priority--${priority}`} aria-label={`${priority} priority`}>
      <AlertTriangle aria-hidden="true" />
      <span>{priority}</span>
    </span>
  );
}

export function Status({ children, tone = "neutral" }: PropsWithChildren<{ tone?: "neutral" | "gold" | "red" | "green" | "amber" }>) {
  return <span className={`status status--${tone}`}>{children}</span>;
}

export function PrivacyBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`privacy-badge${compact ? " privacy-badge--compact" : ""}`}>
      <LockKeyhole aria-hidden="true" />
      {compact ? "Private" : "Private — only you can see this"}
    </span>
  );
}

const visibilityLabels: Record<Visibility, string> = {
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
      {visibilityLabels[visibility]}
    </span>
  );
}

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  return <button className={`button button--${variant} ${className}`} {...props} />;
}

export function Dialog({ title, description, children, onClose, wide = false }: PropsWithChildren<{ title: string; description?: string; onClose: () => void; wide?: boolean }>) {
  const dialogRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTarget = dialogRef.current?.querySelector<HTMLElement>("[data-dialog-initial-focus]")
      ?? dialogRef.current?.querySelector<HTMLElement>("input:not([type='hidden']), select, textarea")
      ?? dialogRef.current?.querySelector<HTMLElement>("button:not(.icon-button), [href], [tabindex]:not([tabindex='-1'])")
      ?? dialogRef.current?.querySelector<HTMLElement>("button");
    focusTarget?.focus();

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
      returnFocusRef.current?.focus();
    };
  }, [onClose]);

  const trapFocus = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex='-1'])") ?? []);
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

  return createPortal(
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={dialogRef} className={`dialog${wide ? " dialog--wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} onKeyDown={trapFocus}>
        <header className="dialog__header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X /></button>
        </header>
        <div className="dialog__body">{children}</div>
      </section>
    </div>,
    document.body,
  );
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

export function LoadingState({ label = "Loading chronicle…" }: { label?: string }) {
  return <div className="app-state app-state--loading" role="status"><LoaderCircle aria-hidden="true" /><strong>{label}</strong><span>Your permissions and chronicle records are being checked.</span></div>;
}

export function ErrorState({ title = "The archive could not be opened", message, onRetry, onSignOut }: { title?: string; message: string; onRetry?: () => void; onSignOut?: () => void }) {
  return <div className="app-state app-state--error" role="alert"><AlertCircle aria-hidden="true" /><strong>{title}</strong><span>{message}</span><div className="app-state__actions">{onRetry ? <Button variant="secondary" onClick={onRetry}><RefreshCw />Try again</Button> : null}{onSignOut ? <Button variant="ghost" onClick={onSignOut}>Sign out</Button> : null}</div></div>;
}

export function PermissionDenied({ message = "Your chronicle role does not allow this action." }: { message?: string }) {
  return <div className="app-state app-state--denied" role="alert"><ShieldX aria-hidden="true" /><strong>Permission denied</strong><span>{message}</span></div>;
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
  return (
    <Dialog title={title} description={description} onClose={onClose}>
      <div className="confirm-dialog">
        <AlertTriangle aria-hidden="true" />
        <div className="form-actions">
          <Button variant="secondary" type="button" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button variant={danger ? "danger" : "primary"} type="button" onClick={onConfirm} disabled={pending}>
            {pending ? <LoaderCircle className="spin" /> : null}{pending ? "Working…" : confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

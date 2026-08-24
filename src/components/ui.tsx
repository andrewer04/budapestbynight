import { useEffect, type ButtonHTMLAttributes, type PropsWithChildren, type ReactNode } from "react";
import { AlertTriangle, LockKeyhole, X } from "lucide-react";
import type { Priority } from "../types";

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

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  return <button className={`button button--${variant} ${className}`} {...props} />;
}

export function Dialog({ title, description, children, onClose, wide = false }: PropsWithChildren<{ title: string; description?: string; onClose: () => void; wide?: boolean }>) {
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`dialog${wide ? " dialog--wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <header className="dialog__header">
          <div>
            <h2 id="dialog-title">{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X /></button>
        </header>
        <div className="dialog__body">{children}</div>
      </section>
    </div>
  );
}

export function Field({ label, children, hint }: PropsWithChildren<{ label: string; hint?: string }>) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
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

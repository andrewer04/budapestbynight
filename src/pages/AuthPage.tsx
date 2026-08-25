import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Mail, MoonStar, ShieldCheck } from "lucide-react";
import { Button, InlineNotice } from "../components/ui";

export function AuthPage({ onRequestLink, error }: { onRequestLink: (email: string) => Promise<void>; error?: string | null }) {
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setPending(true);
    setLocalError(null);
    try {
      await onRequestLink(email);
      setSentTo(email);
    } catch (requestError) {
      setLocalError(requestError instanceof Error ? requestError.message : "The sign-in link could not be sent.");
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-card__mark" aria-hidden="true"><MoonStar /></div>
        <span className="auth-card__eyebrow">Invite-only player portal</span>
        <h1 id="auth-title">Budapest by Night</h1>
        <p>Enter the email address invited to the chronicle. We will send a secure, single-use sign-in link.</p>

        {sentTo ? (
          <div className="auth-success" role="status">
            <CheckCircle2 aria-hidden="true" />
            <h2>Check your inbox</h2>
            <p>A magic link is on its way to <strong>{sentTo}</strong>. You may close this tab after opening it.</p>
            <Button variant="secondary" onClick={() => setSentTo("")}>Use another email</Button>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <label className="field">
              <span>Email address</span>
              <span className="auth-input"><Mail aria-hidden="true" /><input name="email" type="email" autoComplete="email" required autoFocus placeholder="you@example.com" /></span>
            </label>
            {localError || error ? <InlineNotice tone="danger">{localError ?? error}</InlineNotice> : null}
            <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Email me a sign-in link"}<ArrowRight /></Button>
          </form>
        )}

        <div className="auth-card__security"><ShieldCheck aria-hidden="true" /><span>Access is enforced by chronicle membership and database row-level security.</span></div>
      </section>
    </main>
  );
}

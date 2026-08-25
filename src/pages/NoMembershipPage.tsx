import { LogOut, MailQuestion, MoonStar } from "lucide-react";
import { Button } from "../components/ui";

export function NoMembershipPage({ email, onSignOut }: { email?: string; onSignOut: () => Promise<void> | void }) {
  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="membership-title">
        <div className="auth-card__mark" aria-hidden="true"><MoonStar /></div>
        <MailQuestion className="auth-card__state-icon" aria-hidden="true" />
        <h1 id="membership-title">Your invitation is not active</h1>
        <p>{email ? <><strong>{email}</strong> is signed in, but </> : null}no active chronicle membership was found. Ask an administrator to invite this address or restore your membership.</p>
        <Button variant="secondary" onClick={onSignOut}><LogOut />Sign out</Button>
      </section>
    </main>
  );
}

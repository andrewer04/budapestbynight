import { useState, type FormEvent } from "react";
import { ArrowRight, CircleUserRound, ImagePlus, MoonStar } from "lucide-react";
import { Button, InlineNotice } from "../components/ui";

export interface OnboardingValues {
  displayName: string;
  characterName: string;
  avatarFile?: File;
}

export function OnboardingPage({ email, onComplete }: { email?: string; onComplete: (values: OnboardingValues) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avatarName, setAvatarName] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const avatar = data.get("avatar");
    setPending(true);
    setError(null);
    try {
      await onComplete({
        displayName: String(data.get("displayName") ?? "").trim(),
        characterName: String(data.get("characterName") ?? "").trim(),
        avatarFile: avatar instanceof File && avatar.size ? avatar : undefined,
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Your profile could not be saved.");
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-card auth-card--wide" aria-labelledby="onboarding-title">
        <div className="auth-card__mark" aria-hidden="true"><MoonStar /></div>
        <span className="auth-card__eyebrow">One final detail</span>
        <h1 id="onboarding-title">Create your chronicle profile</h1>
        <p>{email ? <>Signed in as <strong>{email}</strong>. </> : null}These names are visible to members of your chronicle.</p>
        <form className="auth-form" onSubmit={submit}>
          <label className="field"><span>Display name</span><span className="auth-input"><CircleUserRound aria-hidden="true" /><input name="displayName" minLength={2} maxLength={80} required autoFocus autoComplete="name" placeholder="Réka Varga" /></span></label>
          <label className="field"><span>Character name</span><span className="auth-input"><MoonStar aria-hidden="true" /><input name="characterName" minLength={2} maxLength={100} required placeholder="Ilona Székely" /></span></label>
          <label className="avatar-picker"><ImagePlus aria-hidden="true" /><span><strong>{avatarName ?? "Optional avatar"}</strong><small>JPEG, PNG, or WebP up to 10 MB</small></span><input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setAvatarName(event.target.files?.[0]?.name ?? null)} /></label>
          {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
          <Button type="submit" disabled={pending}>{pending ? "Saving profile…" : "Enter the chronicle"}<ArrowRight /></Button>
        </form>
      </section>
    </main>
  );
}

import { useState, type FormEvent } from "react";
import { ArrowRight, CircleUserRound, ImagePlus, MoonStar } from "lucide-react";
import { Button, InlineNotice } from "../components/ui";
import { t } from "../lib/i18n";

export interface OnboardingValues {
  displayName: string;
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
        avatarFile: avatar instanceof File && avatar.size ? avatar : undefined,
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t("Your profile could not be saved."));
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-card auth-card--wide" aria-labelledby="onboarding-title">
        <div className="auth-card__mark" aria-hidden="true"><MoonStar /></div>
        <span className="auth-card__eyebrow">{t("One final detail")}</span>
        <h1 id="onboarding-title">{t("Create your chronicle profile")}</h1>
        <p>{email ? <>{t("Signed in as")} <strong>{email}</strong>. </> : null}{t("Your display name is visible to members of your chronicle.")}</p>
        <form className="auth-form" onSubmit={submit}>
          <label className="field"><span>{t("Display name")}</span><span className="auth-input"><CircleUserRound aria-hidden="true" /><input name="displayName" minLength={2} maxLength={80} required autoFocus autoComplete="name" placeholder="Réka Varga" /></span></label>
          <label className="avatar-picker"><ImagePlus aria-hidden="true" /><span><strong>{avatarName ?? t("Optional avatar")}</strong><small>{t("JPEG, PNG, or WebP up to 10 MB")}</small></span><input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setAvatarName(event.target.files?.[0]?.name ?? null)} /></label>
          {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
          <Button type="submit" disabled={pending}>{pending ? t("Saving profile…") : t("Enter the chronicle")}<ArrowRight /></Button>
        </form>
      </section>
    </main>
  );
}

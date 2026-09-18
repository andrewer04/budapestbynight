import { useState, type FormEvent, type ReactNode } from "react";
import { Button, Dialog, InlineNotice } from "./ui";
import { t } from "../lib/i18n";

export function RecordForm({ title, onClose, onSubmit, children }: { title: string; onClose: () => void; onSubmit: (data: FormData) => Promise<void>; children: ReactNode }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); setError(null); try { await onSubmit(new FormData(event.currentTarget)); } catch (submitError) { setError(submitError instanceof Error ? submitError.message : t("The record could not be saved.")); } finally { setPending(false); } };
  return <Dialog title={title} description={t("Changes are checked against the latest saved version before they are written.")} onClose={onClose} wide busy={pending}><form className="form-stack" onSubmit={submit}>{children}{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button variant="secondary" type="button" onClick={onClose} disabled={pending}>{t("Cancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save record")}</Button></div></form></Dialog>;
}

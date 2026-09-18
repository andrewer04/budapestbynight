import { Archive, ArrowLeft, BookMarked, CalendarDays, ChevronRight, Clock3, Compass, Download, MapPin, Pencil, Plus, RotateCcw, Upload, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { Attachment, ChronicleInfo, ChronicleState, Session, Visibility } from "../types";
import { SafeMarkdown } from "../utils/SafeMarkdown";
import { Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, InlineNotice, PageHeading, Section, Status, VisibilityBadge } from "../components/ui";
import { RelationshipPicker } from "../components/RelationshipPicker";
import { localeTag, t } from "../lib/i18n";

interface SessionActions {
  save: (session: Session) => Promise<void>;
  archive: (session: Session) => Promise<void>;
  restore: (session: Session) => Promise<void>;
  saveChronicle: (chronicle: ChronicleInfo) => Promise<void>;
  uploadAttachment: (session: Session, file: File) => Promise<void>;
  openAttachment: (attachment: Attachment) => Promise<string>;
}

export function ChroniclePage({ state, actions, canEdit = true }: { state: ChronicleState; actions: SessionActions; canEdit?: boolean }) {
  const { sessionId } = useParams();
  if (sessionId) return <SessionDetail state={state} sessionId={sessionId} actions={actions} canEdit={canEdit} />;
  return <SessionArchive state={state} actions={actions} canEdit={canEdit} />;
}

function SessionArchive({ state, actions, canEdit }: { state: ChronicleState; actions: SessionActions; canEdit: boolean }) {
  const [params, setParams] = useSearchParams();
  const showArchived = params.get("archived") === "1";
  const tab = params.get("tab") === "story" ? "story" : "sessions";
  const setTab = (value: "sessions" | "story") => {
    const next = new URLSearchParams(params);
    if (value === "story") next.set("tab", "story"); else next.delete("tab");
    next.delete("page");
    setParams(next);
  };
  const toggleArchived = () => {
    const next = new URLSearchParams(params);
    if (showArchived) next.delete("archived"); else next.set("archived", "1");
    next.delete("page");
    setParams(next);
  };
  const [editing, setEditing] = useState<Session | "new" | null>(null);
  const [editingStory, setEditingStory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessions = state.sessions.filter((session) => showArchived ? Boolean(session.archivedAt) : !session.archivedAt);

  return (
    <div className="page">
      <PageHeading title={t("Chronicle")} intro={t("The record we agree happened—and the questions that still keep us awake.")} actions={canEdit ? <Button onClick={() => setEditing("new")}><Plus />{t("Add session")}</Button> : undefined} />
      {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
      <div className="subnav" aria-label={t("Chronicle sections")}>
        <button className={`subnav__item${tab === "sessions" ? " subnav__item--active" : ""}`} onClick={() => setTab("sessions")}>{t("Sessions")}</button>
        <button className={`subnav__item${tab === "story" ? " subnav__item--active" : ""}`} onClick={() => setTab("story")}>{t("Story so far")}</button>
      </div>
      {tab === "sessions" ? <>
        <div className="board-toolbar"><Button variant={showArchived ? "secondary" : "ghost"} onClick={toggleArchived}><Archive />{showArchived ? t("Active sessions") : t("Archived sessions")}</Button></div>
        <Section title={showArchived ? t("Archived sessions") : t("Sessions")} icon={<BookMarked />}>
          <div className="session-list">
            {sessions.map((session) => (
              <div className={`session-row-wrap${session.archivedAt ? " archived-record" : ""}`} key={session.id}>
                <Link className="session-row" to={`/chronicle/sessions/${session.id}`}>
                  <span className="session-number">{String(session.number).padStart(2, "0")}</span>
                  <span className="session-row__copy">
                    <small><CalendarDays />{session.date}</small>
                    <strong>{session.title}</strong>
                    <span>{session.summary}</span>
                    <span className="tag-row">{session.npcIds.map((id) => <em key={id}>{state.npcs.find((npc) => npc.id === id)?.name}</em>)}</span>
                  </span>
                  <ChevronRight />
                </Link>
                {canEdit ? <div className="record-actions session-row-actions">{session.archivedAt ? <button className="record-action" onClick={async () => { try { await actions.restore(session); } catch (restoreError) { setError(restoreError instanceof Error ? restoreError.message : t("The session could not be restored.")); } }}><RotateCcw />{t("Restore")}</button> : <button className="record-action" onClick={() => setEditing(session)}><Pencil />{t("Edit")}</button>}</div> : null}
              </div>
            ))}
            {!sessions.length ? <EmptyState title={showArchived ? t("No archived sessions") : t("No session entries yet")} body={showArchived ? t("Archived recaps will remain available here.") : t("Add the first recap to begin the shared record.")} action={!showArchived && canEdit ? <Button onClick={() => setEditing("new")}><Plus />{t("Add session")}</Button> : undefined} /> : null}
          </div>
        </Section>
      </> : <div id="story-so-far">
        <Section title={t("Story so far")} action={canEdit ? <button className="record-action" onClick={() => setEditingStory(true)}><Pencil />{t("Edit")}</button> : null}>
          <div className="story-summary">
            <h3>{t("A city holding its breath")}</h3>
            <SafeMarkdown source={state.chronicle.storySummary} />
            <h4>{t("Unresolved threads")}</h4>
            <ul><li>{t("Who altered the Scarlet Ledger?")}</li><li>{t("Where is Miklós Varjú?")}</li><li>{t("What did the bound wight demand?")}</li></ul>
            <small>{t("Last updated")} {state.chronicle.updatedAt ? new Date(state.chronicle.updatedAt).toLocaleDateString(localeTag) : "recently"}</small>
          </div>
        </Section>
      </div>}
      {editing ? <SessionEditor session={editing === "new" ? undefined : editing} state={state} onClose={() => setEditing(null)} onSave={async (session) => { await actions.save(session); setEditing(null); }} /> : null}
      {editingStory ? <StoryEditor chronicle={state.chronicle} onClose={() => setEditingStory(false)} onSave={async (chronicle) => { await actions.saveChronicle(chronicle); setEditingStory(false); }} /> : null}
    </div>
  );
}

function SessionDetail({ state, sessionId, actions, canEdit }: { state: ChronicleState; sessionId: string; actions: SessionActions; canEdit: boolean }) {
  const navigate = useNavigate();
  const session = state.sessions.find((item) => item.id === sessionId);
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!session) return <div className="page"><ErrorState title={t("Session not found")} message={t("This entry may have been archived, removed from your chronicle, or never existed.")} onRetry={() => navigate("/chronicle")} /></div>;
  const linkedNpcs = state.npcs.filter((npc) => session.npcIds.includes(npc.id));
  const linkedLocations = state.locations.filter((location) => session.locationIds.includes(location.id));
  const linkedQuests = state.quests.filter((quest) => session.questIds.includes(quest.id));
  const attachments = state.attachments.filter((attachment) => attachment.parentType === "session" && attachment.parentId === session.id);

  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      await actions.uploadAttachment(session, file);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : t("The handout could not be uploaded."));
    } finally {
      setUploading(false);
    }
  };

  const openHandout = async (attachment: Attachment) => {
    setError(null);
    try {
      await openAttachmentInNewTab(() => actions.openAttachment(attachment));
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : t("The handout could not be opened."));
    }
  };

  return (
    <div className="page page--detail">
      <Link className="back-link" to="/chronicle"><ArrowLeft />{t("Back to sessions")}</Link>
      {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
      <header className={`detail-hero detail-hero--session${session.archivedAt ? " archived-record" : ""}`}>
        <div>
          <span className="detail-index">{t("Session {number}", { number: session.number })}</span>
          <h1>{session.title}</h1>
          <div className="detail-meta"><span><CalendarDays />{session.date}</span><span><UserRound />{t("Recap by")} {session.author}</span><span><Clock3 />{t("Updated")} {session.updated}</span></div>
        </div>
        <div className="detail-hero__actions"><Status tone="gold">{session.archivedAt ? t("Archived record") : t("Chronicle record")}</Status><VisibilityBadge visibility={session.visibility ?? "shared"} compact />{canEdit ? <div className="record-actions">{session.archivedAt ? <button className="record-action" onClick={() => actions.restore(session)}><RotateCcw />{t("Restore")}</button> : <><button className="record-action" onClick={() => setEditing(true)}><Pencil />{t("Edit")}</button><button className="record-action record-action--danger" onClick={() => setConfirmArchive(true)}><Archive />{t("Archive")}</button></>}</div> : null}</div>
      </header>
      <div className="detail-layout">
        <article className="detail-article">
          <h2>{t("What happened")}</h2>
          <SafeMarkdown className="lead" source={session.summary} />
          <h2>{t("Full plot")}</h2>
          {session.plot ? <SafeMarkdown source={session.plot} /> : <p className="muted-copy">{t("No full plot has been recorded yet.")}</p>}
          <h2>{t("Major events")}</h2>
          <ol className="event-list">{session.majorEvents.map((event, index) => <li key={`${event}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><p>{event}</p></li>)}</ol>
          <h2>{t("Handouts")}</h2>
          <div className="attachment-list">
            {attachments.map((attachment) => <button className="handout-block" key={attachment.id} onClick={() => void openHandout(attachment)}><BookMarked /><div><strong>{attachment.fileName}</strong><span>{attachment.mimeType} · {(attachment.sizeBytes / 1024).toFixed(0)} KB</span></div><Download /></button>)}
            {!attachments.length ? <p className="muted-copy">{t("No authorized handouts have been attached to this entry.")}</p> : null}
          </div>
          {canEdit && !session.archivedAt ? <label className="upload-control"><Upload /><span>{uploading ? t("Uploading…") : t("Attach an image or PDF")}</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploading} onChange={(event) => upload(event.target.files?.[0])} /></label> : null}
        </article>
        <aside className="detail-aside">
          <Section title={t("People")} icon={<UserRound />}><div className="reference-list">{linkedNpcs.map((npc) => <Link key={npc.id} to={`/world/npcs/${npc.id}`}><span><strong>{npc.name}</strong><small>{npc.alias}</small></span><ChevronRight /></Link>)}</div></Section>
          <Section title={t("Places")} icon={<MapPin />}><div className="reference-list">{linkedLocations.map((location) => <Link key={location.id} to={`/world/locations/${location.id}`}><span><strong>{location.name}</strong><small>{location.district}</small></span><ChevronRight /></Link>)}</div></Section>
          <Section title={t("Quests")} icon={<Compass />}><div className="reference-list">{linkedQuests.map((quest) => <Link key={quest.id} to="/quests"><span><strong>{quest.title}</strong><small>{quest.status}</small></span><ChevronRight /></Link>)}</div></Section>
        </aside>
      </div>
      {editing ? <SessionEditor session={session} state={state} onClose={() => setEditing(false)} onSave={async (next) => { await actions.save(next); setEditing(false); }} /> : null}
      {confirmArchive ? <ConfirmDialog title={t("Archive this session?")} description={t("The recap and its connections remain historical and can be restored later.")} confirmLabel={t("Archive session")} danger onClose={() => setConfirmArchive(false)} onConfirm={async () => { await actions.archive(session); navigate("/chronicle"); }} /> : null}
    </div>
  );
}

export async function openAttachmentInNewTab(resolveUrl: () => Promise<string>): Promise<void> {
  const target = window.open("about:blank", "_blank");
  if (!target) throw new Error("Your browser blocked the handout window. Allow pop-ups and try again.");
  target.opener = null;
  try {
    target.location.replace(await resolveUrl());
  } catch (error) {
    target.close();
    throw error;
  }
}

function SessionEditor({ session, state, onClose, onSave }: { session?: Session; state: ChronicleState; onClose: () => void; onSave: (session: Session) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await onSave({
        id: session?.id ?? crypto.randomUUID(),
        number: Number(data.get("number")),
        title: String(data.get("title") ?? "").trim(),
        date: String(data.get("date") ?? "").trim(),
        summary: String(data.get("summary") ?? "").trim(),
        plot: String(data.get("plot") ?? "").trim(),
        majorEvents: String(data.get("majorEvents") ?? "").split("\n").map((value) => value.trim()).filter(Boolean),
        author: String(data.get("author") ?? "").trim(),
        updated: "Just now",
        visibility: String(data.get("visibility")) as Visibility,
        npcIds: data.getAll("npcIds").map(String),
        locationIds: data.getAll("locationIds").map(String),
        questIds: data.getAll("questIds").map(String),
        chronicleId: session?.chronicleId,
        createdBy: session?.createdBy,
        createdAt: session?.createdAt,
        updatedAt: session?.updatedAt,
        archivedAt: session?.archivedAt ?? null,
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t("The session could not be saved."));
    } finally {
      setPending(false);
    }
  };
  return (
    <Dialog title={session ? t("Edit session") : t("Add session")} description={t("Recaps use Markdown. Raw HTML is ignored and links are sanitized.")} onClose={onClose} wide busy={pending}>
      <form className="form-stack" onSubmit={submit}>
        <div className="form-grid"><Field label={t("Session number")}><input name="number" type="number" min="1" required defaultValue={session?.number ?? Math.max(0, ...state.sessions.map((item) => item.number)) + 1} autoFocus /></Field><Field label={t("Date")}><input name="date" required maxLength={100} defaultValue={session?.date} placeholder={t("29 August 2026")} /></Field></div>
        <Field label={t("Title")}><input name="title" required minLength={2} maxLength={160} defaultValue={session?.title} /></Field>
        <Field label={t("Summary")}><textarea name="summary" required rows={6} maxLength={20_000} defaultValue={session?.summary} /></Field>
        <Field label={t("Full plot")} hint={t("A complete account of the session; Markdown is supported")}><textarea name="plot" rows={12} maxLength={100_000} defaultValue={session?.plot} /></Field>
        <Field label={t("Major events")} hint={t("One event per line")}><textarea name="majorEvents" rows={6} maxLength={20_000} defaultValue={session?.majorEvents.join("\n")} /></Field>
        <div className="form-grid"><Field label={t("Recap author")}><input name="author" required maxLength={100} defaultValue={session?.author ?? "Réka Varga"} /></Field><Field label={t("Visibility")}><select name="visibility" defaultValue={session?.visibility ?? "shared"}><option value="shared">{t("Shared")}</option><option value="private">{t("Private")}</option></select></Field></div>
        <RelationshipPicker title={t("People")} name="npcIds" options={state.npcs.map((npc) => ({ id: npc.id, label: npc.name }))} selected={session?.npcIds ?? []} />
        <RelationshipPicker title={t("Places")} name="locationIds" options={state.locations.map((location) => ({ id: location.id, label: location.name }))} selected={session?.locationIds ?? []} />
        <RelationshipPicker title={t("Quests")} name="questIds" options={state.quests.map((quest) => ({ id: quest.id, label: quest.title }))} selected={session?.questIds ?? []} />
        {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
        <div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>{t("Cancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save session")}</Button></div>
      </form>
    </Dialog>
  );
}


function StoryEditor({ chronicle, onClose, onSave }: { chronicle: ChronicleInfo; onClose: () => void; onSave: (chronicle: ChronicleInfo) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const nextSessionAt = String(data.get("nextSessionAt") ?? "").trim();
      await onSave({ ...chronicle, storySummary: String(data.get("summary") ?? "").trim(), nextSessionTitle: String(data.get("nextSessionTitle") ?? "").trim(), nextSessionAt: new Date(nextSessionAt).toISOString(), nextSessionLocation: String(data.get("nextSessionLocation") ?? "").trim(), nextSessionSummary: String(data.get("nextSessionSummary") ?? "").trim(), updatedAt: chronicle.updatedAt });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t("The summary could not be saved."));
    } finally {
      setPending(false);
    }
  };
  return <Dialog title={t("Edit chronicle overview")} description={t("Update the shared story summary and the next-session information shown on every player's dashboard.")} onClose={onClose} wide busy={pending}><form className="form-stack" onSubmit={submit}><Field label={t("Chronicle summary")}><textarea name="summary" rows={10} required maxLength={30_000} defaultValue={chronicle.storySummary} autoFocus /></Field><Field label={t("Next session title")}><input name="nextSessionTitle" required maxLength={160} defaultValue={chronicle.nextSessionTitle} /></Field><div className="form-grid"><Field label={t("Next session date and time")}><input name="nextSessionAt" type="datetime-local" required defaultValue={toDateTimeLocal(chronicle.nextSessionAt)} /></Field><Field label={t("Next session location")}><input name="nextSessionLocation" required maxLength={200} defaultValue={chronicle.nextSessionLocation} /></Field></div><Field label={t("Next session preparation note")}><textarea name="nextSessionSummary" required rows={4} maxLength={5_000} defaultValue={chronicle.nextSessionSummary} /></Field>{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>{t("Cancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save overview")}</Button></div></form></Dialog>;
}

function toDateTimeLocal(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

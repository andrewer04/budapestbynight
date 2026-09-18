import { Archive, CalendarClock, ChevronRight, CircleCheckBig, Filter, MapPin, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import type { ChronicleState, Quest, QuestStatus, Visibility } from "../types";
import { Button, ConfirmDialog, Dialog, EmptyState, Field, InlineNotice, PageHeading, PriorityMark, VisibilityBadge } from "../components/ui";
import { t } from "../lib/i18n";
import type { MessageKey } from "../lib/i18n";

const columns: { status: QuestStatus; title: MessageKey; description: MessageKey }[] = [
  { status: "upcoming", title: "Upcoming", description: "On the horizon" },
  { status: "ongoing", title: "Ongoing", description: "Demands attention" },
  { status: "completed", title: "Completed", description: "Preserved for the record" },
];

interface QuestActions {
  save: (quest: Quest) => Promise<void>;
  archive: (quest: Quest) => Promise<void>;
  restore: (quest: Quest) => Promise<void>;
}

type QuestColumnPages = Record<QuestStatus, { index: number; hasMore: boolean }>;

export function QuestsPage({ state, actions, columnPages, canEdit = true }: { state: ChronicleState; actions: QuestActions; columnPages?: QuestColumnPages; canEdit?: boolean }) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const owner = params.get("owner") ?? "";
  const showArchived = params.get("archived") === "1";
  const updateFilter = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.delete("record");
    next.delete("page");
    next.delete("upcomingPage");
    next.delete("ongoingPage");
    next.delete("completedPage");
    setParams(next, { replace: true });
  };
  const moveColumnPage = (status: QuestStatus, index: number) => {
    const next = new URLSearchParams(params);
    const key = `${status}Page`;
    if (index <= 0) next.delete(key); else next.set(key, String(index + 1));
    setParams(next);
  };
  const [editing, setEditing] = useState<Quest | "new" | null>(null);
  const [archiving, setArchiving] = useState<Quest | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const deferredQuery = query.toLocaleLowerCase();
  const owners = useMemo(() => Array.from(new Set(state.quests.map((quest) => quest.owner))).sort(), [state.quests]);
  const selectedId = params.get("record");
  const filtered = useMemo(() => state.quests.filter((quest) => {
    if (selectedId) return quest.id === selectedId;
    const matchesQuery = `${quest.title} ${quest.description} ${quest.location}`.toLocaleLowerCase().includes(deferredQuery);
    const matchesOwner = !owner || quest.owner === owner;
    const matchesArchive = showArchived ? Boolean(quest.archivedAt) : !quest.archivedAt;
    return matchesQuery && matchesOwner && matchesArchive;
  }), [selectedId, deferredQuery, owner, showArchived, state.quests]);

  const restore = async (quest: Quest) => {
    setMutationError(null);
    try {
      await actions.restore(quest);
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : t("The quest could not be restored."));
    }
  };

  return (
    <div className="page page--quests">
      <PageHeading title={t("Quests")} intro={t("Promises, leads, and unfinished business across the city.")} actions={canEdit ? <Button onClick={() => setEditing("new")}><Plus />{t("Add quest")}</Button> : undefined} />
      {params.has("record") ? <Button variant="secondary" onClick={() => { const next = new URLSearchParams(params); next.delete("record"); setParams(next); }}>{t("Show all records")}</Button> : null}
      {!canEdit ? <InlineNotice tone="warning">{t("You can read this quest board, but your current membership cannot change shared records.")}</InlineNotice> : null}
      {mutationError ? <InlineNotice tone="danger">{mutationError}</InlineNotice> : null}
      <div className="board-toolbar">
        <label className="inline-search"><Search aria-hidden="true" /><input value={query} onChange={(event) => updateFilter("q", event.target.value || null)} placeholder={t("Search quests")} aria-label={t("Search quests")} /></label>
        <label className="select-field"><Filter aria-hidden="true" /><select value={owner} onChange={(event) => updateFilter("owner", event.target.value || null)} aria-label={t("Filter by owner")}><option value="">{t("All owners")}</option>{owners.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
        <Button variant={showArchived ? "secondary" : "ghost"} onClick={() => updateFilter("archived", showArchived ? null : "1")}><Archive />{showArchived ? t("Active quests") : t("Archived quests")}</Button>
      </div>
      <div className="quest-board">
        {columns.map((column) => {
          const quests = filtered.filter((quest) => quest.status === column.status);
          return (
            <section className="quest-column" key={column.status}>
              <header><div><h2>{t(column.title)}</h2><p>{t(column.description)}</p></div><span>{quests.length}</span></header>
              <div className="quest-column__body">
                {quests.map((quest) => (
                  <article className={`quest-card${quest.archivedAt ? " archived-record" : ""}`} key={quest.id}>
                    <div className="quest-card__top"><PriorityMark priority={quest.priority} /><span>{quest.owner}</span></div>
                    <h3>{quest.title}</h3>
                    <p>{quest.description}</p>
                    <VisibilityBadge visibility={quest.visibility ?? "shared"} compact />
                    <div className="quest-card__meta"><span><MapPin aria-hidden="true" />{quest.location}</span>{quest.due ? <span><CalendarClock aria-hidden="true" />{quest.due}</span> : null}</div>
                    {quest.outcome ? <div className="quest-outcome"><CircleCheckBig aria-hidden="true" />{quest.outcome}</div> : null}
                    {canEdit ? <div className="record-actions">{quest.archivedAt ? <button className="record-action" onClick={() => restore(quest)}><RotateCcw />{t("Restore")}</button> : <><button className="record-action" onClick={() => setEditing(quest)}><Pencil />{t("Edit details")}</button><button className="record-action record-action--danger" onClick={() => setArchiving(quest)}><Archive />{t("Archive")}</button></>}</div> : <span className="quest-card__open">{t("View details")} <ChevronRight /></span>}
                  </article>
                ))}
                {!quests.length ? <EmptyState title={t("Nothing here")} body={showArchived ? t("No archived quests match this view.") : t("No active quests match this view.")} /> : null}
              </div>
              {columnPages && (columnPages[column.status].index > 0 || columnPages[column.status].hasMore) ? <nav className="column-pagination" aria-label={`${column.title} pagination`}>
                <Button variant="secondary" disabled={columnPages[column.status].index === 0} onClick={() => moveColumnPage(column.status, columnPages[column.status].index - 1)}>{t("Previous")}</Button>
                <span>{t("Page {page}", { page: columnPages[column.status].index + 1 })}</span>
                <Button variant="secondary" disabled={!columnPages[column.status].hasMore} onClick={() => moveColumnPage(column.status, columnPages[column.status].index + 1)}>{t("Next")}</Button>
              </nav> : null}
            </section>
          );
        })}
      </div>
      {editing ? <QuestEditor quest={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSave={async (quest) => { await actions.save(quest); setEditing(null); }} /> : null}
      {archiving ? <ConfirmDialog title={t("Archive this quest?")} description={t("It will leave the active board but remain searchable in the archived view.")} confirmLabel={t("Archive quest")} danger onClose={() => setArchiving(null)} onConfirm={() => actions.archive(archiving)} /> : null}
    </div>
  );
}

function QuestEditor({ quest, onClose, onSave }: { quest?: Quest; onClose: () => void; onSave: (quest: Quest) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await onSave({
        id: quest?.id ?? crypto.randomUUID(),
        title: String(data.get("title") ?? "").trim(),
        description: String(data.get("description") ?? "").trim(),
        priority: String(data.get("priority")) as Quest["priority"],
        status: String(data.get("status")) as QuestStatus,
        owner: String(data.get("owner") ?? "").trim(),
        location: String(data.get("location") ?? "").trim(),
        due: String(data.get("due") ?? "").trim() || undefined,
        outcome: String(data.get("outcome") ?? "").trim() || undefined,
        visibility: String(data.get("visibility")) as Visibility,
        ownerId: quest?.ownerId,
        npcIds: quest?.npcIds ?? [],
        sessionIds: quest?.sessionIds ?? [],
        chronicleId: quest?.chronicleId,
        createdBy: quest?.createdBy,
        createdAt: quest?.createdAt,
        updatedAt: quest?.updatedAt,
        archivedAt: quest?.archivedAt ?? null,
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t("The quest could not be saved."));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog title={quest ? t("Edit quest") : t("Add quest")} description={t("Shared quests are visible to every chronicle member. Private quests remain owner-scoped.")} onClose={onClose} wide busy={pending}>
      <form className="form-stack" onSubmit={submit}>
        <Field label={t("Title")}><input name="title" required minLength={2} maxLength={160} defaultValue={quest?.title} autoFocus /></Field>
        <Field label={t("Description")} hint={t("Markdown is supported; raw HTML is ignored.")}><textarea name="description" required rows={5} maxLength={10_000} defaultValue={quest?.description} /></Field>
        <div className="form-grid"><Field label={t("Status")}><select name="status" defaultValue={quest?.status ?? "upcoming"}><option value="upcoming">{t("Upcoming")}</option><option value="ongoing">{t("Ongoing")}</option><option value="completed">{t("Completed")}</option></select></Field><Field label={t("Priority")}><select name="priority" defaultValue={quest?.priority ?? "normal"}><option value="low">{t("Low")}</option><option value="normal">{t("Normal")}</option><option value="high">{t("High")}</option><option value="urgent">{t("Urgent")}</option></select></Field></div>
        <div className="form-grid"><Field label={t("Owner")}><input name="owner" required maxLength={100} defaultValue={quest?.owner ?? "Coterie"} /></Field><Field label={t("Location")}><input name="location" required maxLength={160} defaultValue={quest?.location} /></Field></div>
        <div className="form-grid"><Field label={t("Due")}><input name="due" maxLength={160} defaultValue={quest?.due} placeholder={t("Before the next court")} /></Field><Field label={t("Visibility")}><select name="visibility" defaultValue={quest?.visibility ?? "shared"}><option value="shared">{t("Shared")}</option><option value="private">{t("Private")}</option></select></Field></div>
        <Field label={t("Outcome")} hint={t("Optional; most useful when marking a quest completed.")}><textarea name="outcome" rows={3} maxLength={5_000} defaultValue={quest?.outcome} /></Field>
        {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
        <div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>{t("Cancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save quest")}</Button></div>
      </form>
    </Dialog>
  );
}

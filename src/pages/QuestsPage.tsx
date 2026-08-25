import { Archive, CalendarClock, ChevronRight, CircleCheckBig, Filter, MapPin, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState, type FormEvent } from "react";
import type { ChronicleState, Quest, QuestStatus, Visibility } from "../types";
import { Button, ConfirmDialog, Dialog, EmptyState, Field, InlineNotice, PageHeading, PriorityMark, VisibilityBadge } from "../components/ui";

const columns: { status: QuestStatus; title: string; description: string }[] = [
  { status: "upcoming", title: "Upcoming", description: "On the horizon" },
  { status: "ongoing", title: "Ongoing", description: "Demands attention" },
  { status: "completed", title: "Completed", description: "Preserved for the record" },
];

interface QuestActions {
  save: (quest: Quest) => Promise<void>;
  archive: (quest: Quest) => Promise<void>;
  restore: (quest: Quest) => Promise<void>;
}

export function QuestsPage({ state, actions, canEdit = true }: { state: ChronicleState; actions: QuestActions; canEdit?: boolean }) {
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("All owners");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Quest | "new" | null>(null);
  const [archiving, setArchiving] = useState<Quest | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query.toLocaleLowerCase());
  const owners = useMemo(() => Array.from(new Set(state.quests.map((quest) => quest.owner))).sort(), [state.quests]);
  const filtered = useMemo(() => state.quests.filter((quest) => {
    const matchesQuery = `${quest.title} ${quest.description} ${quest.location}`.toLocaleLowerCase().includes(deferredQuery);
    const matchesOwner = owner === "All owners" || quest.owner === owner;
    const matchesArchive = showArchived ? Boolean(quest.archivedAt) : !quest.archivedAt;
    return matchesQuery && matchesOwner && matchesArchive;
  }), [deferredQuery, owner, showArchived, state.quests]);

  const restore = async (quest: Quest) => {
    setMutationError(null);
    try {
      await actions.restore(quest);
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : "The quest could not be restored.");
    }
  };

  return (
    <div className="page page--quests">
      <PageHeading title="Quests" intro="Promises, leads, and unfinished business across the city." actions={canEdit ? <Button onClick={() => setEditing("new")}><Plus />Add quest</Button> : undefined} />
      {!canEdit ? <InlineNotice tone="warning">You can read this quest board, but your current membership cannot change shared records.</InlineNotice> : null}
      {mutationError ? <InlineNotice tone="danger">{mutationError}</InlineNotice> : null}
      <div className="board-toolbar">
        <label className="inline-search"><Search aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search quests" aria-label="Search quests" /></label>
        <label className="select-field"><Filter aria-hidden="true" /><select value={owner} onChange={(event) => setOwner(event.target.value)} aria-label="Filter by owner"><option>All owners</option>{owners.map((name) => <option key={name}>{name}</option>)}</select></label>
        <Button variant={showArchived ? "secondary" : "ghost"} onClick={() => setShowArchived((value) => !value)}><Archive />{showArchived ? "Active quests" : "Archived quests"}</Button>
      </div>
      <div className="quest-board">
        {columns.map((column) => {
          const quests = filtered.filter((quest) => quest.status === column.status);
          return (
            <section className="quest-column" key={column.status}>
              <header><div><h2>{column.title}</h2><p>{column.description}</p></div><span>{quests.length}</span></header>
              <div className="quest-column__body">
                {quests.map((quest) => (
                  <article className={`quest-card${quest.archivedAt ? " archived-record" : ""}`} key={quest.id}>
                    <div className="quest-card__top"><PriorityMark priority={quest.priority} /><span>{quest.owner}</span></div>
                    <h3>{quest.title}</h3>
                    <p>{quest.description}</p>
                    <VisibilityBadge visibility={quest.visibility ?? "shared"} compact />
                    <div className="quest-card__meta"><span><MapPin aria-hidden="true" />{quest.location}</span>{quest.due ? <span><CalendarClock aria-hidden="true" />{quest.due}</span> : null}</div>
                    {quest.outcome ? <div className="quest-outcome"><CircleCheckBig aria-hidden="true" />{quest.outcome}</div> : null}
                    {canEdit ? <div className="record-actions">{quest.archivedAt ? <button className="record-action" onClick={() => restore(quest)}><RotateCcw />Restore</button> : <><button className="record-action" onClick={() => setEditing(quest)}><Pencil />Edit details</button><button className="record-action record-action--danger" onClick={() => setArchiving(quest)}><Archive />Archive</button></>}</div> : <span className="quest-card__open">View details <ChevronRight /></span>}
                  </article>
                ))}
                {!quests.length ? <EmptyState title="Nothing here" body={showArchived ? "No archived quests match this view." : "No active quests match this view."} /> : null}
              </div>
            </section>
          );
        })}
      </div>
      {editing ? <QuestEditor quest={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSave={async (quest) => { await actions.save(quest); setEditing(null); }} /> : null}
      {archiving ? <ConfirmDialog title="Archive this quest?" description="It will leave the active board but remain searchable in the archived view." confirmLabel="Archive quest" danger onClose={() => setArchiving(null)} onConfirm={async () => { await actions.archive(archiving); setArchiving(null); }} /> : null}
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
      setError(saveError instanceof Error ? saveError.message : "The quest could not be saved.");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog title={quest ? "Edit quest" : "Add quest"} description="Shared quests are visible to every chronicle member. Private quests remain owner-scoped." onClose={onClose} wide>
      <form className="form-stack" onSubmit={submit}>
        <Field label="Title"><input name="title" required minLength={2} maxLength={160} defaultValue={quest?.title} autoFocus /></Field>
        <Field label="Description" hint="Markdown is supported; raw HTML is ignored."><textarea name="description" required rows={5} maxLength={10_000} defaultValue={quest?.description} /></Field>
        <div className="form-grid"><Field label="Status"><select name="status" defaultValue={quest?.status ?? "upcoming"}><option value="upcoming">Upcoming</option><option value="ongoing">Ongoing</option><option value="completed">Completed</option></select></Field><Field label="Priority"><select name="priority" defaultValue={quest?.priority ?? "normal"}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></Field></div>
        <div className="form-grid"><Field label="Owner"><input name="owner" required maxLength={100} defaultValue={quest?.owner ?? "Coterie"} /></Field><Field label="Location"><input name="location" required maxLength={160} defaultValue={quest?.location} /></Field></div>
        <div className="form-grid"><Field label="Due"><input name="due" maxLength={160} defaultValue={quest?.due} placeholder="Before the next court" /></Field><Field label="Visibility"><select name="visibility" defaultValue={quest?.visibility ?? "shared"}><option value="shared">Shared</option><option value="private">Private</option></select></Field></div>
        <Field label="Outcome" hint="Optional; most useful when marking a quest completed."><textarea name="outcome" rows={3} maxLength={5_000} defaultValue={quest?.outcome} /></Field>
        {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
        <div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save quest"}</Button></div>
      </form>
    </Dialog>
  );
}

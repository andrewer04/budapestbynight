import { useEffect, useState, type FormEvent } from "react";
import { Archive, ChevronRight, FileText, LockKeyhole, PackageOpen, Pencil, Pin, PinOff, Plus, RotateCcw, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import type { ChronicleState, InventoryItem, Note } from "../types";
import { SafeMarkdown } from "../utils/SafeMarkdown";
import { Button, ConfirmDialog, Dialog, EmptyState, Field, InlineNotice, PageHeading, PrivacyBadge } from "../components/ui";
import { t } from "../lib/i18n";

export interface PrivateSearchHit { entityType: "note" | "inventory"; entityId: string }
export interface MySpaceActions {
  saveNote: (note: Note) => Promise<void>;
  toggleNotePin: (note: Note) => Promise<void>;
  archiveNote: (note: Note) => Promise<void>;
  restoreNote: (note: Note) => Promise<void>;
  saveInventory: (item: InventoryItem) => Promise<void>;
  archiveInventory: (item: InventoryItem) => Promise<void>;
  restoreInventory: (item: InventoryItem) => Promise<void>;
  searchPrivate: (query: string) => Promise<PrivateSearchHit[]>;
}

type NoteFilter = "all" | "pinned" | "archived";

export function MySpacePage({ state, actions, currentProfileId }: { state: ChronicleState; actions: MySpaceActions; currentProfileId: string }) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const setQuery = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set("q", value); else next.delete("q");
    next.delete("page");
    setParams(next, { replace: true });
  };

  const searching = false;

  const filter = (params.get("filter") as NoteFilter | null) ?? "all";
  const setFilter = (nextFilter: NoteFilter) => {
    const next = new URLSearchParams(params);
    if (nextFilter === "all") next.delete("filter"); else next.set("filter", nextFilter);
    next.delete("page");
    setParams(next);
  };
  const [inventoryEditor, setInventoryEditor] = useState<InventoryItem | "new" | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{ type: "note"; record: Note } | { type: "inventory"; record: InventoryItem } | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const tab = params.get("tab") ?? "notes";
  const editingId = params.get("note");
  const isNew = params.get("new") === "note";
  const editingNote = state.notes.find((note) => note.id === editingId);

  const ownedNotes = state.notes.filter((note) => note.ownerId === currentProfileId);
  const visibleNotes = ownedNotes.filter((note) => {

    if (filter === "archived") return note.archived || Boolean(note.archivedAt);
    if (note.archived || note.archivedAt) return false;
    return filter !== "pinned" || note.pinned;
  });

  const closeEditor = () => {
    const next = new URLSearchParams(params);
    next.delete("note"); next.delete("new");
    setParams(next);
  };
  const openNote = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("note", id); next.delete("new");
    setParams(next);
  };
  const setTab = (next: string) => { setQuery(""); setParams(next === "inventory" ? { tab: "inventory" } : {}); };
  const run = async (operation: () => Promise<void>) => { setMutationError(null); try { await operation(); } catch (error) { setMutationError(error instanceof Error ? error.message : t("The private record could not be changed.")); } };

  return (
    <div className="page page--private">
      <PageHeading title={t("My Space")} intro={t("Your private inventory and notes. Nothing here appears in shared search or activity.")} actions={<Button onClick={() => tab === "notes" ? setParams({ new: "note" }) : setInventoryEditor("new")}><Plus />{tab === "notes" ? t("New note") : t("Add private item")}</Button>} />
      <div className="privacy-banner"><LockKeyhole /><div><strong>{t("Private — only you can edit this")}</strong><span>{t("Your private records are owner-scoped. Storytellers may read them under the chronicle policy; other players and administrators cannot.")}</span></div></div>
      {mutationError ? <InlineNotice tone="danger">{mutationError}</InlineNotice> : null}
      <div className="subnav" aria-label={t("My Space sections")}><button className={`subnav__item${tab === "notes" ? " subnav__item--active" : ""}`} onClick={() => setTab("notes")}>{t("Private notes")}</button><button className={`subnav__item${tab === "inventory" ? " subnav__item--active" : ""}`} onClick={() => setTab("inventory")}>{t("Private inventory")}</button></div>
      {tab === "notes" ? (
        <div className="notes-layout">
          <aside className="notes-sidebar">
            <label className="inline-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search only my notes")} aria-label={t("Search private notes")} />{searching ? <span className="searching-label">{t("Searching…")}</span> : null}</label>
            <nav aria-label={t("Note filters")}><button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}><FileText />{t("All notes")} <b>{ownedNotes.filter((note) => !note.archived && !note.archivedAt).length}</b></button><button className={filter === "pinned" ? "active" : ""} onClick={() => setFilter("pinned")}><Pin />{t("Pinned")} <b>{ownedNotes.filter((note) => note.pinned && !note.archived && !note.archivedAt).length}</b></button></nav>
          </aside>
          <section className="notes-list" aria-label={t("Private notes")}>
            <div className="board-toolbar"><Button variant={filter === "archived" ? "secondary" : "ghost"} onClick={() => setFilter(filter === "archived" ? "all" : "archived")}><Archive />{filter === "archived" ? t("Active notes") : t("Archived notes")}</Button></div>
            {visibleNotes.map((note) => (
              <article className={`note-card${note.archived || note.archivedAt ? " archived-record" : ""}`} key={note.id}>
                <button className="note-card__main" onClick={() => openNote(note.id)}>
                  <div><span className="note-icon"><FileText /></span><span><strong>{note.title}</strong><small>{t("Updated")} {note.updated}</small></span></div>
                  <p>{note.body}</p><div className="tag-row">{note.tags.map((tag) => <em key={tag}>{tag}</em>)}</div><PrivacyBadge compact /><ChevronRight />
                </button>
                <div className="note-card__actions">{note.archived || note.archivedAt ? <button onClick={() => run(() => actions.restoreNote(note))}><RotateCcw />{t("Restore")}</button> : <><button onClick={() => run(() => actions.toggleNotePin(note))}>{note.pinned ? <PinOff /> : <Pin />}{note.pinned ? t("Unpin") : t("Pin")}</button><button onClick={() => setArchiveTarget({ type: "note", record: note })}><Archive />{t("Archive")}</button></>}</div>
              </article>
            ))}
            {!visibleNotes.length ? <EmptyState title={t("No private notes in this view")} body={query ? t("Try a different private search term.") : t("Write a note that stays out of shared search and activity.")} action={!query && filter !== "archived" ? <Button onClick={() => setParams({ new: "note" })}><Plus />{t("New note")}</Button> : undefined} /> : null}
          </section>
        </div>
      ) : <PrivateInventory state={state} ownerId={currentProfileId} hitIds={null} query={query} setQuery={setQuery} searching={searching} onEdit={setInventoryEditor} onArchive={(record) => setArchiveTarget({ type: "inventory", record })} onRestore={(record) => run(() => actions.restoreInventory(record))} />}
      {isNew || editingNote ? <NoteEditor note={editingNote} ownerId={currentProfileId} onClose={closeEditor} onSave={actions.saveNote} /> : null}
      {inventoryEditor ? <PrivateInventoryEditor item={inventoryEditor === "new" ? undefined : inventoryEditor} ownerId={currentProfileId} onClose={() => setInventoryEditor(null)} onSave={async (item) => { await actions.saveInventory(item); setInventoryEditor(null); }} /> : null}
      {archiveTarget ? <ConfirmDialog title={archiveTarget.type === "note" ? t("Archive this private note?") : t("Archive this private item?")} description={t("It will remain private and can be restored from the archived view.")} confirmLabel={t("Archive privately")} danger onClose={() => setArchiveTarget(null)} onConfirm={async () => { if (archiveTarget.type === "note") await actions.archiveNote(archiveTarget.record); else await actions.archiveInventory(archiveTarget.record); }} /> : null}
    </div>
  );
}

function NoteEditor({ note, ownerId, onClose, onSave }: { note?: Note; ownerId: string; onClose: () => void; onSave: (note: Note) => Promise<void> }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (saved) onClose(); }, [saved, onClose]);
  const [body, setBody] = useState(note?.body ?? "");
  const [preview, setPreview] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); setPending(true); setError(null); try { await onSave({ ...note, id: note?.id ?? crypto.randomUUID(), title: String(data.get("title")) || t("Untitled note"), body, tags: String(data.get("tags")).split(",").map((tag) => tag.trim()).filter(Boolean), pinned: note?.pinned ?? false, archived: false, visibility: "private", ownerId, updated: "Just now", links: note?.links ?? [], archivedAt: note?.archivedAt ?? null }); setSaved(true); } catch (saveError) { setError(saveError instanceof Error ? saveError.message : t("The note could not be saved.")); } finally { setPending(false); } };
  return <Dialog title={note ? t("Edit private note") : t("New private note")} description={t("This note is excluded from shared search, feeds, counts, and activity summaries.")} onClose={onClose} wide busy={pending} guardUnsavedChanges={!saved}><form className="note-editor" onSubmit={submit}><input type="hidden" name="body" value={body} /><div className="note-editor__privacy"><PrivacyBadge /><Button type="button" variant="ghost" onClick={() => setPreview((value) => !value)}>{preview ? t("Edit Markdown") : t("Preview")}</Button></div><Field label={t("Title")}><input name="title" defaultValue={note?.title} autoFocus placeholder={t("Untitled note")} maxLength={160} /></Field>{preview ? <SafeMarkdown className="markdown-preview" source={body} /> : <Field label={t("Note")} hint={t("Markdown is supported; raw HTML is displayed as text.")}><textarea data-draft-ignore value={body} onChange={(event) => setBody(event.target.value)} required rows={12} maxLength={30_000} placeholder={t("Write what only you should remember…")} /></Field>}<Field label={t("Tags")} hint={t("Separate tags with commas")}><input name="tags" defaultValue={note?.tags.join(", ")} placeholder={t("clue, Ágnes, follow up")} maxLength={500} /></Field>{note?.links.length ? <div className="linked-records"><span>{t("Linked records")}</span>{note.links.map((link) => <em key={link.id}>{link.type}: {link.label}</em>)}</div> : null}{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button variant="secondary" type="button" onClick={onClose} disabled={pending}>{t("Cancel")}</Button><Button type="submit" disabled={pending}><LockKeyhole />{pending ? t("Saving…") : t("Save privately")}</Button></div></form></Dialog>;
}

function PrivateInventory({ state, ownerId, hitIds, query, setQuery, searching, onEdit, onArchive, onRestore }: { state: ChronicleState; ownerId: string; hitIds: Set<string> | null; query: string; setQuery: (value: string) => void; searching: boolean; onEdit: (item: InventoryItem) => void; onArchive: (item: InventoryItem) => void; onRestore: (item: InventoryItem) => void }) {
  const [params, setParams] = useSearchParams();
  const showArchived = params.get("archived") === "1";
  const toggleShowArchived = () => {
    const next = new URLSearchParams(params);
    if (showArchived) next.delete("archived"); else next.set("archived", "1");
    next.delete("page");
    setParams(next);
  };
  const items = state.inventory.filter((item) => item.visibility === "private" && item.ownerId === ownerId && Boolean(item.archivedAt) === showArchived && (!hitIds || hitIds.has(item.id)));
  return <><div className="board-toolbar"><label className="inline-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search only my private items")} aria-label={t("Search private inventory")} />{searching ? <span className="searching-label">{t("Searching…")}</span> : null}</label><Button variant={showArchived ? "secondary" : "ghost"} onClick={toggleShowArchived}><Archive />{showArchived ? t("Active items") : t("Archived items")}</Button></div><div className="private-inventory">{items.map((item) => <article className={item.archivedAt ? "archived-record" : ""} key={item.id}><PackageOpen /><div><PrivacyBadge /><h2>{item.name}</h2><p>{item.description}</p><span>{item.category} · {item.holder}</span><div className="record-actions">{item.archivedAt ? <button className="record-action" onClick={() => onRestore(item)}><RotateCcw />{t("Restore")}</button> : <><button className="record-action" onClick={() => onEdit(item)}><Pencil />{t("Edit")}</button><button className="record-action record-action--danger" onClick={() => onArchive(item)}><Archive />{t("Archive")}</button></>}</div></div><strong>×{item.quantity}</strong></article>)}<button className="empty-add" onClick={() => onEdit({ id: "", name: "", description: "", quantity: 1, category: "Evidence", holder: "", acquisition: "", visibility: "private", ownerId })}><Plus /><span><strong>{t("Add a private item")}</strong><small>{t("Only you and Storytellers can read it.")}</small></span></button></div>{!items.length && showArchived ? <EmptyState title={t("No archived private items")} body={t("Archived inventory will remain owner-scoped here.")} /> : null}</>;
}

function PrivateInventoryEditor({ item, ownerId, onClose, onSave }: { item?: InventoryItem; ownerId: string; onClose: () => void; onSave: (item: InventoryItem) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); setPending(true); setError(null); try { await onSave({ ...item, id: item?.id || crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), description: String(data.get("description") ?? "").trim(), quantity: Number(data.get("quantity")), category: String(data.get("category") ?? "").trim(), holder: String(data.get("holder") ?? "").trim(), acquisition: String(data.get("acquisition") ?? "").trim(), visibility: "private", ownerId, archivedAt: item?.archivedAt ?? null }); } catch (saveError) { setError(saveError instanceof Error ? saveError.message : t("The item could not be saved.")); } finally { setPending(false); } };
  return <Dialog title={item?.id ? t("Edit private item") : t("Add private item")} description={t("This item is owner-scoped and never enters shared search or activity.")} onClose={onClose} busy={pending}><form className="form-stack" onSubmit={submit}><PrivacyBadge /><Field label={t("Name")}><input name="name" required maxLength={160} defaultValue={item?.name} autoFocus /></Field><div className="form-grid"><Field label={t("Quantity")}><input name="quantity" type="number" min="1" max="9999" required defaultValue={item?.quantity ?? 1} /></Field><Field label={t("Category")}><input name="category" required maxLength={80} defaultValue={item?.category ?? "Evidence"} /></Field></div><Field label={t("Location")}><input name="holder" required maxLength={160} defaultValue={item?.holder} /></Field><Field label={t("Acquisition source")}><input name="acquisition" required maxLength={160} defaultValue={item?.acquisition ?? "Private record"} /></Field><Field label={t("Description")}><textarea name="description" required rows={4} maxLength={10_000} defaultValue={item?.description} /></Field>{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>{t("Cancel")}</Button><Button type="submit" disabled={pending}><LockKeyhole />{pending ? t("Saving…") : t("Save privately")}</Button></div></form></Dialog>;
}

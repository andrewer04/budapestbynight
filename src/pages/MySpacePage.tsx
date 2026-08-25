import { useDeferredValue, useEffect, useMemo, useState, type FormEvent } from "react";
import { Archive, ChevronRight, FileText, LockKeyhole, PackageOpen, Pencil, Pin, PinOff, Plus, RotateCcw, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import type { ChronicleState, InventoryItem, Note } from "../types";
import { SafeMarkdown } from "../utils/SafeMarkdown";
import { Button, ConfirmDialog, Dialog, EmptyState, Field, InlineNotice, PageHeading, PrivacyBadge } from "../components/ui";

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
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim());
  const [privateHits, setPrivateHits] = useState<PrivateSearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [inventoryEditor, setInventoryEditor] = useState<InventoryItem | "new" | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{ type: "note"; record: Note } | { type: "inventory"; record: InventoryItem } | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const tab = params.get("tab") ?? "notes";
  const editingId = params.get("note");
  const isNew = params.get("new") === "note";
  const editingNote = state.notes.find((note) => note.id === editingId);

  useEffect(() => {
    if (!deferredQuery) { setPrivateHits(null); setSearchError(null); return; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const hits = await actions.searchPrivate(deferredQuery);
        if (active) setPrivateHits(hits);
      } catch (error) {
        if (active) setSearchError(error instanceof Error ? error.message : "Private search could not be completed.");
      } finally {
        if (active) setSearching(false);
      }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [actions, deferredQuery]);

  const noteHitIds = useMemo(() => new Set(privateHits?.filter((hit) => hit.entityType === "note").map((hit) => hit.entityId)), [privateHits]);
  const inventoryHitIds = useMemo(() => new Set(privateHits?.filter((hit) => hit.entityType === "inventory").map((hit) => hit.entityId)), [privateHits]);
  const ownedNotes = state.notes.filter((note) => note.ownerId === currentProfileId);
  const visibleNotes = ownedNotes.filter((note) => {
    if (privateHits && !noteHitIds.has(note.id)) return false;
    if (filter === "archived") return note.archived || Boolean(note.archivedAt);
    if (note.archived || note.archivedAt) return false;
    return filter !== "pinned" || note.pinned;
  });

  const closeEditor = () => setParams(tab === "inventory" ? { tab: "inventory" } : {});
  const setTab = (next: string) => { setQuery(""); setPrivateHits(null); setParams(next === "inventory" ? { tab: "inventory" } : {}); };
  const run = async (operation: () => Promise<void>) => { setMutationError(null); try { await operation(); } catch (error) { setMutationError(error instanceof Error ? error.message : "The private record could not be changed."); } };

  return (
    <div className="page page--private">
      <PageHeading title="My Space" intro="Your private inventory and notes. Nothing here appears in shared search or activity." actions={<Button onClick={() => tab === "notes" ? setParams({ new: "note" }) : setInventoryEditor("new")}><Plus />{tab === "notes" ? "New note" : "Add private item"}</Button>} />
      <div className="privacy-banner"><LockKeyhole /><div><strong>Private — only you can edit this</strong><span>Your private records are owner-scoped. Storytellers may read them under the chronicle policy; other players and administrators cannot.</span></div></div>
      {mutationError ? <InlineNotice tone="danger">{mutationError}</InlineNotice> : null}
      {searchError ? <InlineNotice tone="danger">{searchError}</InlineNotice> : null}
      <div className="subnav" aria-label="My Space sections"><button className={`subnav__item${tab === "notes" ? " subnav__item--active" : ""}`} onClick={() => setTab("notes")}>Private notes</button><button className={`subnav__item${tab === "inventory" ? " subnav__item--active" : ""}`} onClick={() => setTab("inventory")}>Private inventory</button></div>
      {tab === "notes" ? (
        <div className="notes-layout">
          <aside className="notes-sidebar">
            <label className="inline-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search only my notes" aria-label="Search private notes" />{searching ? <span className="searching-label">Searching…</span> : null}</label>
            <nav aria-label="Note filters"><button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}><FileText />All notes <b>{ownedNotes.filter((note) => !note.archived && !note.archivedAt).length}</b></button><button className={filter === "pinned" ? "active" : ""} onClick={() => setFilter("pinned")}><Pin />Pinned <b>{ownedNotes.filter((note) => note.pinned && !note.archived && !note.archivedAt).length}</b></button><button className={filter === "archived" ? "active" : ""} onClick={() => setFilter("archived")}><Archive />Archived <b>{ownedNotes.filter((note) => note.archived || note.archivedAt).length}</b></button></nav>
          </aside>
          <section className="notes-list" aria-label="Private notes">
            {visibleNotes.map((note) => (
              <article className={`note-card${note.archived || note.archivedAt ? " archived-record" : ""}`} key={note.id}>
                <button className="note-card__main" onClick={() => setParams({ note: note.id })}>
                  <div><span className="note-icon"><FileText /></span><span><strong>{note.title}</strong><small>Updated {note.updated}</small></span></div>
                  <p>{note.body}</p><div className="tag-row">{note.tags.map((tag) => <em key={tag}>{tag}</em>)}</div><PrivacyBadge compact /><ChevronRight />
                </button>
                <div className="note-card__actions">{note.archived || note.archivedAt ? <button onClick={() => run(() => actions.restoreNote(note))}><RotateCcw />Restore</button> : <><button onClick={() => run(() => actions.toggleNotePin(note))}>{note.pinned ? <PinOff /> : <Pin />}{note.pinned ? "Unpin" : "Pin"}</button><button onClick={() => setArchiveTarget({ type: "note", record: note })}><Archive />Archive</button></>}</div>
              </article>
            ))}
            {!visibleNotes.length ? <EmptyState title="No private notes in this view" body={query ? "Try a different private search term." : "Write a note that stays out of shared search and activity."} action={!query && filter !== "archived" ? <Button onClick={() => setParams({ new: "note" })}><Plus />New note</Button> : undefined} /> : null}
          </section>
        </div>
      ) : <PrivateInventory state={state} ownerId={currentProfileId} hitIds={privateHits ? inventoryHitIds : null} query={query} setQuery={setQuery} searching={searching} onEdit={setInventoryEditor} onArchive={(record) => setArchiveTarget({ type: "inventory", record })} onRestore={(record) => run(() => actions.restoreInventory(record))} />}
      {isNew || editingNote ? <NoteEditor note={editingNote} ownerId={currentProfileId} onClose={closeEditor} onSave={async (note) => { await actions.saveNote(note); closeEditor(); }} /> : null}
      {inventoryEditor ? <PrivateInventoryEditor item={inventoryEditor === "new" ? undefined : inventoryEditor} ownerId={currentProfileId} onClose={() => setInventoryEditor(null)} onSave={async (item) => { await actions.saveInventory(item); setInventoryEditor(null); }} /> : null}
      {archiveTarget ? <ConfirmDialog title={`Archive this private ${archiveTarget.type === "note" ? "note" : "item"}?`} description="It will remain private and can be restored from the archived view." confirmLabel="Archive privately" danger onClose={() => setArchiveTarget(null)} onConfirm={async () => { if (archiveTarget.type === "note") await actions.archiveNote(archiveTarget.record); else await actions.archiveInventory(archiveTarget.record); setArchiveTarget(null); }} /> : null}
    </div>
  );
}

function NoteEditor({ note, ownerId, onClose, onSave }: { note?: Note; ownerId: string; onClose: () => void; onSave: (note: Note) => Promise<void> }) {
  const [body, setBody] = useState(note?.body ?? "");
  const [preview, setPreview] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); setPending(true); setError(null); try { await onSave({ ...note, id: note?.id ?? crypto.randomUUID(), title: String(data.get("title")) || "Untitled note", body, tags: String(data.get("tags")).split(",").map((tag) => tag.trim()).filter(Boolean), pinned: note?.pinned ?? false, archived: false, visibility: "private", ownerId, updated: "Just now", links: note?.links ?? [], archivedAt: note?.archivedAt ?? null }); } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "The note could not be saved."); } finally { setPending(false); } };
  return <Dialog title={note ? "Edit private note" : "New private note"} description="This note is excluded from shared search, feeds, counts, and activity summaries." onClose={onClose} wide><form className="note-editor" onSubmit={submit}><div className="note-editor__privacy"><PrivacyBadge /><Button type="button" variant="ghost" onClick={() => setPreview((value) => !value)}>{preview ? "Edit Markdown" : "Preview"}</Button></div><Field label="Title"><input name="title" defaultValue={note?.title} autoFocus placeholder="Untitled note" maxLength={160} /></Field>{preview ? <SafeMarkdown className="markdown-preview" source={body} /> : <Field label="Note" hint="Markdown is supported; raw HTML is displayed as text."><textarea name="body" value={body} onChange={(event) => setBody(event.target.value)} required rows={12} maxLength={30_000} placeholder="Write what only you should remember…" /></Field>}<Field label="Tags" hint="Separate tags with commas"><input name="tags" defaultValue={note?.tags.join(", ")} placeholder="clue, Ágnes, follow up" maxLength={500} /></Field>{note?.links.length ? <div className="linked-records"><span>Linked records</span>{note.links.map((link) => <em key={link.id}>{link.type}: {link.label}</em>)}</div> : null}{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button variant="secondary" type="button" onClick={onClose} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending}><LockKeyhole />{pending ? "Saving…" : "Save privately"}</Button></div></form></Dialog>;
}

function PrivateInventory({ state, ownerId, hitIds, query, setQuery, searching, onEdit, onArchive, onRestore }: { state: ChronicleState; ownerId: string; hitIds: Set<string> | null; query: string; setQuery: (value: string) => void; searching: boolean; onEdit: (item: InventoryItem) => void; onArchive: (item: InventoryItem) => void; onRestore: (item: InventoryItem) => void }) {
  const [showArchived, setShowArchived] = useState(false);
  const items = state.inventory.filter((item) => item.visibility === "private" && item.ownerId === ownerId && Boolean(item.archivedAt) === showArchived && (!hitIds || hitIds.has(item.id)));
  return <><div className="board-toolbar"><label className="inline-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search only my private items" aria-label="Search private inventory" />{searching ? <span className="searching-label">Searching…</span> : null}</label><Button variant={showArchived ? "secondary" : "ghost"} onClick={() => setShowArchived((value) => !value)}><Archive />{showArchived ? "Active items" : "Archived items"}</Button></div><div className="private-inventory">{items.map((item) => <article className={item.archivedAt ? "archived-record" : ""} key={item.id}><PackageOpen /><div><PrivacyBadge /><h2>{item.name}</h2><p>{item.description}</p><span>{item.category} · {item.holder}</span><div className="record-actions">{item.archivedAt ? <button className="record-action" onClick={() => onRestore(item)}><RotateCcw />Restore</button> : <><button className="record-action" onClick={() => onEdit(item)}><Pencil />Edit</button><button className="record-action record-action--danger" onClick={() => onArchive(item)}><Archive />Archive</button></>}</div></div><strong>×{item.quantity}</strong></article>)}<button className="empty-add" onClick={() => onEdit({ id: "", name: "", description: "", quantity: 1, category: "Evidence", holder: "", acquisition: "", visibility: "private", ownerId })}><Plus /><span><strong>Add a private item</strong><small>Only you and Storytellers can read it.</small></span></button></div>{!items.length && showArchived ? <EmptyState title="No archived private items" body="Archived inventory will remain owner-scoped here." /> : null}</>;
}

function PrivateInventoryEditor({ item, ownerId, onClose, onSave }: { item?: InventoryItem; ownerId: string; onClose: () => void; onSave: (item: InventoryItem) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); setPending(true); setError(null); try { await onSave({ ...item, id: item?.id || crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), description: String(data.get("description") ?? "").trim(), quantity: Number(data.get("quantity")), category: String(data.get("category") ?? "").trim(), holder: String(data.get("holder") ?? "").trim(), acquisition: String(data.get("acquisition") ?? "").trim(), visibility: "private", ownerId, archivedAt: item?.archivedAt ?? null }); } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "The item could not be saved."); } finally { setPending(false); } };
  return <Dialog title={item?.id ? "Edit private item" : "Add private item"} description="This item is owner-scoped and never enters shared search or activity." onClose={onClose}><form className="form-stack" onSubmit={submit}><PrivacyBadge /><Field label="Name"><input name="name" required maxLength={160} defaultValue={item?.name} autoFocus /></Field><div className="form-grid"><Field label="Quantity"><input name="quantity" type="number" min="1" max="9999" required defaultValue={item?.quantity ?? 1} /></Field><Field label="Category"><input name="category" required maxLength={80} defaultValue={item?.category ?? "Evidence"} /></Field></div><Field label="Location"><input name="holder" required maxLength={160} defaultValue={item?.holder} /></Field><Field label="Acquisition source"><input name="acquisition" required maxLength={160} defaultValue={item?.acquisition ?? "Private record"} /></Field><Field label="Description"><textarea name="description" required rows={4} maxLength={10_000} defaultValue={item?.description} /></Field>{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending}><LockKeyhole />{pending ? "Saving…" : "Save privately"}</Button></div></form></Dialog>;
}

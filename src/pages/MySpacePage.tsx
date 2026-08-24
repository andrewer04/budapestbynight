import { useDeferredValue, useMemo, useState, type FormEvent } from "react";
import { Archive, ChevronRight, FileText, LockKeyhole, PackageOpen, Pin, PinOff, Plus, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { CURRENT_PLAYER } from "../data";
import type { ChronicleState, Note } from "../types";
import { Button, Dialog, Field, PageHeading, PrivacyBadge } from "../components/ui";

export function MySpacePage({ state, saveNote, toggleNotePin, archiveNote }: {
  state: ChronicleState;
  saveNote: (note: Note) => void;
  toggleNotePin: (id: string) => void;
  archiveNote: (id: string) => void;
}) {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.toLocaleLowerCase());
  const tab = params.get("tab") ?? "notes";
  const editingId = params.get("note");
  const isNew = params.get("new") === "note";
  const editingNote = state.notes.find((note) => note.id === editingId);
  const visibleNotes = useMemo(() => state.notes.filter((note) => !note.archived && `${note.title} ${note.body} ${note.tags.join(" ")}`.toLocaleLowerCase().includes(deferredQuery)), [deferredQuery, state.notes]);

  const closeEditor = () => setParams(tab === "inventory" ? { tab: "inventory" } : {});
  const setTab = (next: string) => setParams(next === "inventory" ? { tab: "inventory" } : {});

  return (
    <div className="page page--private">
      <PageHeading title="My Space" intro="Your private inventory and notes. Nothing here appears in shared search or activity." actions={tab === "notes" ? <Button onClick={() => setParams({ new: "note" })}><Plus />New note</Button> : undefined} />
      <div className="privacy-banner"><LockKeyhole /><div><strong>Private — only you can see this</strong><span>Storyteller access can be added later; this prototype is player-only.</span></div></div>
      <div className="subnav" role="tablist" aria-label="My Space sections"><button className={`subnav__item${tab === "notes" ? " subnav__item--active" : ""}`} onClick={() => setTab("notes")}>Private notes</button><button className={`subnav__item${tab === "inventory" ? " subnav__item--active" : ""}`} onClick={() => setTab("inventory")}>Private inventory</button></div>
      {tab === "notes" ? (
        <div className="notes-layout">
          <aside className="notes-sidebar">
            <label className="inline-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search private notes" aria-label="Search private notes" /></label>
            <nav aria-label="Note filters"><button className="active"><FileText />All notes <b>{visibleNotes.length}</b></button><button><Pin />Pinned <b>{visibleNotes.filter((note) => note.pinned).length}</b></button><button><Archive />Archived <b>{state.notes.filter((note) => note.archived).length}</b></button></nav>
          </aside>
          <section className="notes-list" aria-label="Private notes">
            {visibleNotes.map((note) => (
              <article className="note-card" key={note.id}>
                <button className="note-card__main" onClick={() => setParams({ note: note.id })}>
                  <div><span className="note-icon"><FileText /></span><span><strong>{note.title}</strong><small>Updated {note.updated}</small></span></div>
                  <p>{note.body}</p>
                  <div className="tag-row">{note.tags.map((tag) => <em key={tag}>{tag}</em>)}</div>
                  <PrivacyBadge compact />
                  <ChevronRight />
                </button>
                <div className="note-card__actions"><button onClick={() => toggleNotePin(note.id)}>{note.pinned ? <PinOff /> : <Pin />}{note.pinned ? "Unpin" : "Pin"}</button><button onClick={() => archiveNote(note.id)}><Archive />Archive</button></div>
              </article>
            ))}
          </section>
        </div>
      ) : <PrivateInventory state={state} />}
      {isNew || editingNote ? <NoteEditor note={editingNote} onClose={closeEditor} onSave={(note) => { saveNote(note); closeEditor(); }} /> : null}
    </div>
  );
}

function NoteEditor({ note, onClose, onSave }: { note?: Note; onClose: () => void; onSave: (note: Note) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({
      id: note?.id ?? crypto.randomUUID(),
      title: String(data.get("title")) || "Untitled note",
      body: String(data.get("body")),
      tags: String(data.get("tags")).split(",").map((tag) => tag.trim()).filter(Boolean),
      pinned: note?.pinned ?? false,
      archived: false,
      visibility: "private",
      ownerId: CURRENT_PLAYER.id,
      updated: "Just now",
      links: note?.links ?? [],
    });
  };
  return (
    <Dialog title={note ? "Edit private note" : "New private note"} description="This note is excluded from shared search, feeds, and activity summaries." onClose={onClose} wide>
      <form className="note-editor" onSubmit={submit}>
        <div className="note-editor__privacy"><PrivacyBadge /></div>
        <Field label="Title"><input name="title" defaultValue={note?.title} autoFocus placeholder="Untitled note" /></Field>
        <Field label="Note"><textarea name="body" defaultValue={note?.body} required rows={12} placeholder="Write what only you should remember…" /></Field>
        <Field label="Tags" hint="Separate tags with commas"><input name="tags" defaultValue={note?.tags.join(", ")} placeholder="clue, Ágnes, follow up" /></Field>
        {note?.links.length ? <div className="linked-records"><span>Linked records</span>{note.links.map((link) => <em key={link.id}>{link.type}: {link.label}</em>)}</div> : null}
        <div className="form-actions"><Button variant="secondary" type="button" onClick={onClose}>Cancel</Button><Button type="submit"><LockKeyhole />Save privately</Button></div>
      </form>
    </Dialog>
  );
}

function PrivateInventory({ state }: { state: ChronicleState }) {
  const items = state.inventory.filter((item) => item.visibility === "private" && item.ownerId === CURRENT_PLAYER.id);
  return <div className="private-inventory">{items.map((item) => <article key={item.id}><PackageOpen /><div><PrivacyBadge /><h2>{item.name}</h2><p>{item.description}</p><span>{item.category} · {item.holder}</span></div><strong>×{item.quantity}</strong></article>)}<button className="empty-add"><Plus /><span><strong>Add a private item</strong><small>Only you will be able to see it.</small></span></button></div>;
}

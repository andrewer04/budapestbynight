import { useDeferredValue, useMemo, useState } from "react";
import { Archive, Check, ChevronRight, HandCoins, PackageOpen, Pencil, Plus, RotateCcw, Search, Shield, Sparkles } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import type { Boon, ChronicleState, InventoryItem, WishlistItem } from "../types";
import { Button, ConfirmDialog, EmptyState, Field, InlineNotice, PageHeading, PriorityMark, Status } from "../components/ui";
import { localeTag, t } from "../lib/i18n";
import { RecordForm } from "../components/RecordForm";
import type { CharacterActions } from "./Characters";

type CoterieTab = "inventory" | "boons" | "wishlist";
type ArchiveTarget = { kind: "inventory"; record: InventoryItem } | { kind: "boon"; record: Boon } | { kind: "wishlist"; record: WishlistItem };

export interface CoterieActions extends CharacterActions {
  saveInventory: (item: InventoryItem) => Promise<void>;
  archiveInventory: (item: InventoryItem) => Promise<void>;
  restoreInventory: (item: InventoryItem) => Promise<void>;
  saveBoon: (boon: Boon) => Promise<void>;
  archiveBoon: (boon: Boon) => Promise<void>;
  restoreBoon: (boon: Boon) => Promise<void>;
  saveWishlist: (item: WishlistItem) => Promise<void>;
  archiveWishlist: (item: WishlistItem) => Promise<void>;
  restoreWishlist: (item: WishlistItem) => Promise<void>;
}

type CoteriePageProps = { state: ChronicleState; actions: CoterieActions; currentPlayerName?: string; currentSubjectId?: string; canEdit?: boolean };

export function CoteriePage(props: CoteriePageProps) {
  return <CoterieDirectory {...props} />;
}

function CoterieDirectory({ state, actions, currentPlayerName = "Réka Varga", currentSubjectId, canEdit = true }: CoteriePageProps) {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as CoterieTab | null) ?? "inventory";
  const view = params.get("view") ?? "all";
  const showArchived = params.get("archived") === "1";
  const [editor, setEditor] = useState<{ kind: CoterieTab; record?: InventoryItem | Boon | WishlistItem } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const setTab = (nextTab: CoterieTab) => setParams({ tab: nextTab });
  const setView = (nextView: string) => setParams({ tab: "boons", view: nextView });
  const toggleArchived = () => {
    const next = new URLSearchParams(params);
    if (showArchived) next.delete("archived"); else next.set("archived", "1");
    next.delete("page");
    setParams(next);
  };

  const restore = async (target: ArchiveTarget) => {
    setError(null);
    try {
      if (target.kind === "inventory") await actions.restoreInventory(target.record);
      if (target.kind === "boon") await actions.restoreBoon(target.record);
      if (target.kind === "wishlist") await actions.restoreWishlist(target.record);
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : t("The record could not be restored."));
    }
  };

  const archive = async (target: ArchiveTarget) => {
    if (target.kind === "inventory") await actions.archiveInventory(target.record);
    if (target.kind === "boon") await actions.archiveBoon(target.record);
    if (target.kind === "wishlist") await actions.archiveWishlist(target.record);
  };

  const labels: Record<CoterieTab, string> = { inventory: t("item"), boons: t("boon"), wishlist: t("wish") };

  return (
    <div className="page">
      <PageHeading title={t("Coterie")} intro={t("What we share, what we owe, and what we are building together.")} actions={canEdit ? <Button onClick={() => setEditor({ kind: tab })}><Plus />{t("Add")} {labels[tab]}</Button> : undefined} />
      {params.has("record") ? <Button variant="secondary" onClick={() => { const next = new URLSearchParams(params); next.delete("record"); setParams(next); }}>{t("Show all records")}</Button> : null}
      {!canEdit ? <InlineNotice tone="warning">{t("Your role currently has read-only access to shared coterie records.")}</InlineNotice> : null}
      {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
      <div className="subnav" aria-label={t("Coterie sections")}>
        <button className={`subnav__item${tab === "inventory" ? " subnav__item--active" : ""}`} onClick={() => setTab("inventory")}>{t("Shared inventory")}</button>
        <button className={`subnav__item${tab === "boons" ? " subnav__item--active" : ""}`} onClick={() => setTab("boons")}>{t("Boons")}</button>
        <button className={`subnav__item${tab === "wishlist" ? " subnav__item--active" : ""}`} onClick={() => setTab("wishlist")}>{t("Wishlist")}</button>
      </div>

      <div className="board-toolbar"><Button variant={showArchived ? "secondary" : "ghost"} onClick={toggleArchived}><Archive />{showArchived ? t("Active records") : t("Archived")}</Button></div>
      {tab === "inventory" ? <InventoryView state={state} archived={showArchived} canEdit={canEdit} onEdit={(record) => setEditor({ kind: "inventory", record })} onArchive={(record) => setArchiveTarget({ kind: "inventory", record })} onRestore={(record) => restore({ kind: "inventory", record })} /> : null}
      {tab === "boons" ? <BoonsView state={state} archived={showArchived} view={view} setView={setView} currentPlayerName={currentPlayerName} currentSubjectId={currentSubjectId} canEdit={canEdit} onEdit={(record) => setEditor({ kind: "boons", record })} onArchive={(record) => setArchiveTarget({ kind: "boon", record })} onRestore={(record) => restore({ kind: "boon", record })} onFulfill={(record) => actions.saveBoon({ ...record, status: "Fulfilled" })} /> : null}
      {tab === "wishlist" ? <WishlistView state={state} archived={showArchived} canEdit={canEdit} onEdit={(record) => setEditor({ kind: "wishlist", record })} onArchive={(record) => setArchiveTarget({ kind: "wishlist", record })} onRestore={(record) => restore({ kind: "wishlist", record })} /> : null}

      {editor?.kind === "inventory" ? <InventoryEditor item={editor.record as InventoryItem | undefined} onClose={() => setEditor(null)} onSave={async (item) => { await actions.saveInventory(item); setEditor(null); }} /> : null}
      {editor?.kind === "boons" ? <BoonEditor boon={editor.record as Boon | undefined} state={state} onClose={() => setEditor(null)} onSave={async (boon) => { await actions.saveBoon(boon); setEditor(null); }} /> : null}
      {editor?.kind === "wishlist" ? <WishlistEditor item={editor.record as WishlistItem | undefined} onClose={() => setEditor(null)} onSave={async (item) => { await actions.saveWishlist(item); setEditor(null); }} /> : null}
      {archiveTarget ? <ConfirmDialog title={`${t("Archive this")} ${t(archiveTarget.kind)}?`} description={t("It will leave the active view but remain available for historical search and restoration.")} confirmLabel={t("Archive record")} danger onClose={() => setArchiveTarget(null)} onConfirm={() => archive(archiveTarget)} /> : null}
    </div>
  );
}

function InventoryView({ state, archived, canEdit, onEdit, onArchive, onRestore }: { state: ChronicleState; archived: boolean; canEdit: boolean; onEdit: (item: InventoryItem) => void; onArchive: (item: InventoryItem) => void; onRestore: (item: InventoryItem) => void }) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const setQuery = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set("q", value); else next.delete("q");
    next.delete("page"); next.delete("record");
    setParams(next, { replace: true });
  };
  const selectedId = params.get("record");
  const items = state.inventory.filter((item) => item.visibility === "shared" && (selectedId ? item.id === selectedId : Boolean(item.archivedAt) === archived));
  return <div className="table-panel"><div className="table-toolbar"><label className="inline-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search shared inventory")} aria-label={t("Search shared inventory")} /></label><span>{items.length} {archived ? t("archived") : t("Shared")} {t("items")}</span></div><div className="inventory-table" role="table"><div className="inventory-row inventory-row--head" role="row"><span>{t("Item")}</span><span>{t("Category")}</span><span>{t("Holder or location")}</span><span>{t("Qty.")}</span><span /></div>{items.map((item) => <div className={`inventory-row${item.archivedAt ? " archived-record" : ""}`} role="row" key={item.id}><span><PackageOpen /><span><strong>{item.name}</strong><small>{item.description}</small></span></span><span>{item.category}</span><span>{item.holder}</span><strong>{item.quantity}</strong>{canEdit ? <span className="row-actions">{item.archivedAt ? <button className="record-action" onClick={() => onRestore(item)} title={t("Restore")}><RotateCcw /></button> : <><button className="record-action" onClick={() => onEdit(item)} title={t("Edit")}><Pencil /></button><button className="record-action record-action--danger" onClick={() => onArchive(item)} title={t("Archive")}><Archive /></button></>}</span> : <ChevronRight />}</div>)}</div>{!items.length ? <EmptyState title={t("No inventory records")} body={archived ? t("Archived shared items will appear here.") : t("Add equipment or evidence controlled by the coterie.")} /> : null}</div>;
}

function BoonsView({ state, archived, view, setView, currentPlayerName, currentSubjectId, canEdit, onEdit, onArchive, onRestore, onFulfill }: { state: ChronicleState; archived: boolean; view: string; setView: (view: string) => void; currentPlayerName: string; currentSubjectId?: string; canEdit: boolean; onEdit: (boon: Boon) => void; onArchive: (boon: Boon) => void; onRestore: (boon: Boon) => void; onFulfill: (boon: Boon) => Promise<void> }) {
  const isCurrentDebtor = (boon: Boon) => boon.debtorSubjectId && currentSubjectId ? boon.debtorSubjectId === currentSubjectId : boon.debtor === currentPlayerName;
  const isCurrentCreditor = (boon: Boon) => boon.creditorSubjectId && currentSubjectId ? boon.creditorSubjectId === currentSubjectId : boon.creditor === currentPlayerName;
  const boons = state.boons.filter((boon) => Boolean(boon.archivedAt) === archived && (view === "owed-by-me" ? isCurrentDebtor(boon) : view === "owed-to-me" ? isCurrentCreditor(boon) : true));
  const active = state.boons.filter((boon) => !boon.archivedAt);
  return <div className="ledger-layout"><aside className="ledger-views"><span>{t("Views")}</span><button className={view === "all" ? "active" : ""} onClick={() => setView("all")}>{t("All coterie boons")} <b>{active.length}</b></button><button className={view === "owed-by-me" ? "active" : ""} onClick={() => setView("owed-by-me")}>{t("Owed by me")} <b>{active.filter((b) => isCurrentDebtor(b) && b.status !== "Fulfilled").length}</b></button><button className={view === "owed-to-me" ? "active" : ""} onClick={() => setView("owed-to-me")}>{t("Owed to me")} <b>{active.filter((b) => isCurrentCreditor(b) && b.status !== "Fulfilled").length}</b></button></aside><section className="ledger"><header><div><HandCoins /><span><h2>{t("Boon ledger")}</h2><p>{t("Nothing is erased; fulfilled debts become history.")}</p></span></div><span>{boons.length} {t("records")}</span></header>{boons.map((boon) => <article className={`boon-row${boon.status === "Fulfilled" ? " boon-row--resolved" : ""}${boon.archivedAt ? " archived-record" : ""}`} key={boon.id}><div className="boon-parties"><span><small>{t("Debtor")}</small><strong>{boon.debtor}</strong></span><ChevronRight /><span><small>{t("Creditor")}</small><strong>{boon.creditor}</strong></span></div><div className="boon-reason"><strong>{t(boon.severity)} {t("boon")}</strong><p>{boon.reason}</p><small>{boon.date}</small></div><Status tone={boon.status === "Fulfilled" ? "green" : boon.status === "Disputed" ? "red" : "gold"}>{boon.status}</Status>{canEdit ? <span className="row-actions">{boon.archivedAt ? <button className="record-action" onClick={() => onRestore(boon)} title={t("Restore")}><RotateCcw /></button> : <><button className="record-action" onClick={() => onEdit(boon)} title={t("Edit")}><Pencil /></button>{boon.status !== "Fulfilled" ? <button className="record-action" onClick={() => onFulfill(boon)} title={t("Mark fulfilled")}><Check /></button> : null}<button className="record-action record-action--danger" onClick={() => onArchive(boon)} title={t("Archive")}><Archive /></button></>}</span> : null}</article>)}{!boons.length ? <EmptyState title={t("No boon records")} body={t("Favors and debts will remain here as a permanent ledger.")} /> : null}</section></div>;
}

function WishlistView({ state, archived, canEdit, onEdit, onArchive, onRestore }: { state: ChronicleState; archived: boolean; canEdit: boolean; onEdit: (item: WishlistItem) => void; onArchive: (item: WishlistItem) => void; onRestore: (item: WishlistItem) => void }) {
  const items = state.wishlist.filter((item) => Boolean(item.archivedAt) === archived);
  return <div className="wishlist-list">{items.map((item) => <article className={item.archivedAt ? "archived-record" : ""} key={item.id}><Sparkles /><div><h2>{item.name}</h2><p>{item.category} · {t("Requested by")} {item.requestedBy}</p></div><PriorityMark priority={item.priority} /><Status tone={item.status === "Researching" ? "amber" : "neutral"}>{item.status}</Status>{canEdit ? <span className="row-actions">{item.archivedAt ? <button className="record-action" onClick={() => onRestore(item)}><RotateCcw /></button> : <><button className="record-action" onClick={() => onEdit(item)}><Pencil /></button><button className="record-action record-action--danger" onClick={() => onArchive(item)}><Archive /></button></>}</span> : <span>{item.lead}</span>}</article>)}{!items.length ? <EmptyState title={t("No wishlist records")} body={t("Shared goals, resources, and acquisition leads belong here.")} /> : null}</div>;
}

function InventoryEditor({ item, onClose, onSave }: { item?: InventoryItem; onClose: () => void; onSave: (item: InventoryItem) => Promise<void> }) {
  return <RecordForm title={item ? t("Edit shared item") : t("Add a shared item")} onClose={onClose} onSubmit={async (data) => onSave({ ...item, id: item?.id ?? crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), description: String(data.get("description") ?? "").trim(), quantity: Number(data.get("quantity")), category: String(data.get("category")), holder: String(data.get("holder") ?? "").trim(), acquisition: String(data.get("acquisition") ?? "").trim(), visibility: "shared", archivedAt: item?.archivedAt ?? null })}><Field label={t("Item name")}><input name="name" required minLength={2} maxLength={160} defaultValue={item?.name} autoFocus /></Field><div className="form-grid"><Field label={t("Quantity")}><input name="quantity" required type="number" min="1" max="9999" defaultValue={item?.quantity ?? 1} /></Field><Field label={t("Category")}><input name="category" required maxLength={80} defaultValue={item?.category ?? "Tool"} /></Field></div><Field label={t("Current holder or location")}><input name="holder" required maxLength={160} defaultValue={item?.holder} /></Field><Field label={t("Acquisition source")}><input name="acquisition" required maxLength={160} defaultValue={item?.acquisition ?? "Added by a chronicle member"} /></Field><Field label={t("Description")}><textarea name="description" rows={4} required maxLength={10_000} defaultValue={item?.description} /></Field><div className="visibility-notice"><Shield />{t("Shared — all chronicle members can see this item")}</div></RecordForm>;
}

function BoonEditor({ boon, state, onClose, onSave }: { boon?: Boon; state: ChronicleState; onClose: () => void; onSave: (boon: Boon) => Promise<void> }) {
  const subjects = useMemo(() => {
    const byId = new Map([
      ...state.characters.map((item) => [item.subjectId ?? item.id, { id: item.subjectId ?? item.id, name: item.characterName }] as const),
      ...state.npcs.map((item) => [item.subjectId ?? item.id, { id: item.subjectId ?? item.id, name: item.name }] as const),
    ]);
    for (const item of state.boons) {
      if (item.debtorSubjectId && !byId.has(item.debtorSubjectId)) byId.set(item.debtorSubjectId, { id: item.debtorSubjectId, name: item.debtor });
      if (item.creditorSubjectId && !byId.has(item.creditorSubjectId)) byId.set(item.creditorSubjectId, { id: item.creditorSubjectId, name: item.creditor });
    }
    return [...byId.values()];
  }, [state.boons, state.characters, state.npcs]);
  return <RecordForm title={boon ? t("Edit boon") : t("Record a boon")} onClose={onClose} onSubmit={async (data) => { const debtor = subjects.find((item) => item.id === data.get("debtor")); const creditor = subjects.find((item) => item.id === data.get("creditor")); if (debtor?.id === creditor?.id) throw new Error(t("Debtor and creditor must be different subjects.")); await onSave({ ...boon, id: boon?.id ?? crypto.randomUUID(), debtor: debtor?.name ?? boon?.debtor ?? t("Unknown debtor"), creditor: creditor?.name ?? boon?.creditor ?? t("Unknown creditor"), debtorSubjectId: debtor?.id ?? boon?.debtorSubjectId, creditorSubjectId: creditor?.id ?? boon?.creditorSubjectId, severity: String(data.get("severity")) as Boon["severity"], status: String(data.get("status")) as Boon["status"], reason: String(data.get("reason") ?? "").trim(), date: String(data.get("date") ?? "").trim(), relatedSession: String(data.get("session")) || undefined, visibility: "shared", archivedAt: boon?.archivedAt ?? null }); }}><div className="form-grid"><Field label={t("Debtor")}><select name="debtor" required defaultValue={boon?.debtorSubjectId ?? subjects.find((item) => item.name === boon?.debtor)?.id}>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></Field><Field label={t("Creditor")}><select name="creditor" required defaultValue={boon?.creditorSubjectId ?? subjects.find((item) => item.name === boon?.creditor)?.id}>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></Field></div><div className="form-grid"><Field label={t("Severity")}><select name="severity" defaultValue={boon?.severity ?? "Minor"}><option value="Trivial">{t("Trivial")}</option><option value="Minor">{t("Minor")}</option><option value="Major">{t("Major")}</option><option value="Life">{t("Life")}</option></select></Field><Field label={t("Status")}><select name="status" defaultValue={boon?.status ?? "Owed"}><option value="Owed">{t("Owed")}</option><option value="Called in">{t("Called in")}</option><option value="Fulfilled">{t("Fulfilled")}</option><option value="Disputed">{t("Disputed")}</option></select></Field></div><Field label={t("Reason")}><textarea name="reason" required rows={4} maxLength={10_000} defaultValue={boon?.reason} /></Field><div className="form-grid"><Field label={t("Date")}><input name="date" required maxLength={100} defaultValue={boon?.date ?? new Date().toLocaleDateString(localeTag)} /></Field><Field label={t("Related session")}><select name="session" defaultValue={boon?.relatedSession ?? ""}><option value="">{t("None")}</option>{state.sessions.map((session) => <option key={session.id} value={session.id}>{t("Session {number}", { number: session.number })} — {session.title}</option>)}</select></Field></div></RecordForm>;
}

function WishlistEditor({ item, onClose, onSave }: { item?: WishlistItem; onClose: () => void; onSave: (item: WishlistItem) => Promise<void> }) {
  return <RecordForm title={item ? t("Edit wishlist entry") : t("Add wishlist entry")} onClose={onClose} onSubmit={async (data) => onSave({ ...item, id: item?.id ?? crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), description: String(data.get("description") ?? "").trim(), category: String(data.get("category") ?? "").trim(), priority: String(data.get("priority")) as WishlistItem["priority"], requestedBy: String(data.get("requestedBy") ?? "").trim(), status: String(data.get("status")) as WishlistItem["status"], lead: String(data.get("lead") ?? "").trim(), visibility: "shared", archivedAt: item?.archivedAt ?? null })}><Field label={t("Name")}><input name="name" required maxLength={160} defaultValue={item?.name} autoFocus /></Field><Field label={t("Description")}><textarea name="description" rows={4} maxLength={10_000} defaultValue={item?.description} /></Field><div className="form-grid"><Field label={t("Category")}><input name="category" required maxLength={80} defaultValue={item?.category} /></Field><Field label={t("Requested by")}><input name="requestedBy" required maxLength={100} defaultValue={item?.requestedBy ?? "Coterie"} /></Field></div><div className="form-grid"><Field label={t("Priority")}><select name="priority" defaultValue={item?.priority ?? "normal"}><option value="low">{t("Low")}</option><option value="normal">{t("Normal")}</option><option value="high">{t("High")}</option><option value="urgent">{t("Urgent")}</option></select></Field><Field label={t("Status")}><select name="status" defaultValue={item?.status ?? "Wanted"}><option value="Wanted">{t("Wanted")}</option><option value="Researching">{t("Researching")}</option><option value="Acquired">{t("Acquired")}</option><option value="Unavailable">{t("Unavailable")}</option></select></Field></div><Field label={t("Acquisition lead")}><input name="lead" maxLength={200} defaultValue={item?.lead} /></Field></RecordForm>;
}

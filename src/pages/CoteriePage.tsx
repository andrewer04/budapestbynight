import { useState, type FormEvent } from "react";
import { Archive, Check, ChevronRight, HandCoins, PackageOpen, Plus, Search, Shield, Sparkles, UserRound } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import type { Boon, ChronicleState, InventoryItem } from "../types";
import { Button, Dialog, Field, PageHeading, PriorityMark, Status } from "../components/ui";

type CoterieTab = "inventory" | "characters" | "boons" | "wishlist";

export function CoteriePage({ state, addBoon, fulfillBoon, addInventoryItem }: {
  state: ChronicleState;
  addBoon: (boon: Boon) => void;
  fulfillBoon: (id: string) => void;
  addInventoryItem: (item: InventoryItem) => void;
}) {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as CoterieTab | null) ?? "inventory";
  const view = params.get("view") ?? "all";
  const [dialog, setDialog] = useState<"boon" | "inventory" | null>(null);

  const setTab = (nextTab: CoterieTab) => setParams({ tab: nextTab });
  const setView = (nextView: string) => setParams({ tab: "boons", view: nextView });

  const submitBoon = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    addBoon({
      id: crypto.randomUUID(),
      debtor: String(data.get("debtor")),
      creditor: String(data.get("creditor")),
      severity: String(data.get("severity")) as Boon["severity"],
      reason: String(data.get("reason")),
      status: "Owed",
      date: "29 August 2026",
      relatedSession: "session-18",
    });
    setDialog(null);
  };

  const submitInventory = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    addInventoryItem({
      id: crypto.randomUUID(),
      name: String(data.get("name")),
      description: String(data.get("description")),
      quantity: Number(data.get("quantity")),
      category: String(data.get("category")),
      holder: String(data.get("holder")),
      acquisition: "Added by Réka",
      visibility: "shared",
    });
    setDialog(null);
  };

  return (
    <div className="page">
      <PageHeading title="Coterie" intro="What we share, what we owe, and what we are building together." actions={
        tab === "boons" ? <Button onClick={() => setDialog("boon")}><Plus />Record boon</Button> : tab === "inventory" ? <Button onClick={() => setDialog("inventory")}><Plus />Add shared item</Button> : undefined
      } />
      <div className="subnav" role="tablist" aria-label="Coterie sections">
        <button className={`subnav__item${tab === "inventory" ? " subnav__item--active" : ""}`} onClick={() => setTab("inventory")}>Shared inventory</button>
        <button className={`subnav__item${tab === "characters" ? " subnav__item--active" : ""}`} onClick={() => setTab("characters")}>Characters</button>
        <button className={`subnav__item${tab === "boons" ? " subnav__item--active" : ""}`} onClick={() => setTab("boons")}>Boons</button>
        <button className={`subnav__item${tab === "wishlist" ? " subnav__item--active" : ""}`} onClick={() => setTab("wishlist")}>Wishlist</button>
      </div>

      {tab === "inventory" ? <InventoryView state={state} /> : null}
      {tab === "characters" ? <CharactersView /> : null}
      {tab === "boons" ? <BoonsView state={state} view={view} setView={setView} fulfillBoon={fulfillBoon} /> : null}
      {tab === "wishlist" ? <WishlistView state={state} /> : null}

      {dialog === "boon" ? (
        <Dialog title="Record a boon" description="Boons remain in the historical ledger after fulfillment." onClose={() => setDialog(null)}>
          <form className="form-stack" onSubmit={submitBoon}>
            <div className="form-grid"><Field label="Debtor"><select name="debtor" defaultValue="Réka Varga"><option>Réka Varga</option><option>Ágnes Farkas</option><option>Márton Fekete</option><option>Viktor Molnár</option></select></Field><Field label="Creditor"><select name="creditor" defaultValue="Ágnes Farkas"><option>Ágnes Farkas</option><option>Réka Varga</option><option>Prince Báthory</option><option>Miklós Varjú</option></select></Field></div>
            <Field label="Severity"><select name="severity" defaultValue="Minor"><option>Trivial</option><option>Minor</option><option>Major</option><option>Life</option></select></Field>
            <Field label="Reason"><textarea name="reason" required rows={4} placeholder="What was promised, and why?" /></Field>
            <div className="form-actions"><Button variant="secondary" type="button" onClick={() => setDialog(null)}>Cancel</Button><Button type="submit"><HandCoins />Record boon</Button></div>
          </form>
        </Dialog>
      ) : null}
      {dialog === "inventory" ? (
        <Dialog title="Add a shared item" description="This item will be visible to the entire coterie." onClose={() => setDialog(null)}>
          <form className="form-stack" onSubmit={submitInventory}>
            <Field label="Item name"><input name="name" required autoFocus placeholder="e.g. Brass service key" /></Field>
            <div className="form-grid"><Field label="Quantity"><input name="quantity" required type="number" min="1" defaultValue="1" /></Field><Field label="Category"><select name="category"><option>Evidence</option><option>Tool</option><option>Consumable</option><option>Artifact</option></select></Field></div>
            <Field label="Current holder or location"><input name="holder" required placeholder="Coterie haven" /></Field>
            <Field label="Description"><textarea name="description" rows={3} required placeholder="What should the coterie remember about it?" /></Field>
            <div className="visibility-notice"><Shield />Shared — all players can see this item</div>
            <div className="form-actions"><Button variant="secondary" type="button" onClick={() => setDialog(null)}>Cancel</Button><Button type="submit"><PackageOpen />Add item</Button></div>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}

function InventoryView({ state }: { state: ChronicleState }) {
  const items = state.inventory.filter((item) => item.visibility === "shared");
  return (
    <div className="table-panel">
      <div className="table-toolbar"><label className="inline-search"><Search /><input placeholder="Search shared inventory" /></label><span>{items.length} shared items</span></div>
      <div className="inventory-table" role="table">
        <div className="inventory-row inventory-row--head" role="row"><span>Item</span><span>Category</span><span>Holder or location</span><span>Qty.</span><span /></div>
        {items.map((item) => <div className="inventory-row" role="row" key={item.id}><span><PackageOpen /><span><strong>{item.name}</strong><small>{item.description}</small></span></span><span>{item.category}</span><span>{item.holder}</span><strong>{item.quantity}</strong><button aria-label={`Open ${item.name}`}><ChevronRight /></button></div>)}
      </div>
    </div>
  );
}

function CharactersView() {
  return (
    <div className="character-grid">
      <article className="character-card"><div className="character-monogram">IS</div><div><span>Played by Réka</span><h2>Ilona Székely</h2><p>Ventrue · Reluctant courtier</p><small>Polite enough to be underestimated; patient enough to make that expensive.</small></div></article>
      <article className="character-card"><div className="character-monogram">MF</div><div><span>Played by Áron</span><h2>Márton Fekete</h2><p>Tremere · Disgraced researcher</p><small>Catalogues every impossibility, particularly the ones the chantry denies.</small></div></article>
      <article className="character-card"><div className="character-monogram">EN</div><div><span>Played by Júlia</span><h2>Eszter Nagy</h2><p>Brujah · Night courier</p><small>Knows the fastest route across Budapest and who controls every shortcut.</small></div></article>
    </div>
  );
}

function BoonsView({ state, view, setView, fulfillBoon }: { state: ChronicleState; view: string; setView: (view: string) => void; fulfillBoon: (id: string) => void }) {
  const boons = state.boons.filter((boon) => {
    if (view === "owed-by-me") return boon.debtor === "Réka Varga";
    if (view === "owed-to-me") return boon.creditor === "Réka Varga";
    return true;
  });
  return (
    <div className="ledger-layout">
      <aside className="ledger-views"><span>Views</span><button className={view === "all" ? "active" : ""} onClick={() => setView("all")}>All coterie boons <b>{state.boons.length}</b></button><button className={view === "owed-by-me" ? "active" : ""} onClick={() => setView("owed-by-me")}>Owed by me <b>{state.boons.filter((b) => b.debtor === "Réka Varga" && b.status !== "Fulfilled").length}</b></button><button className={view === "owed-to-me" ? "active" : ""} onClick={() => setView("owed-to-me")}>Owed to me <b>{state.boons.filter((b) => b.creditor === "Réka Varga" && b.status !== "Fulfilled").length}</b></button></aside>
      <section className="ledger">
        <header><div><HandCoins /><span><h2>Boon ledger</h2><p>Nothing is erased; fulfilled debts become history.</p></span></div><span>{boons.length} records</span></header>
        {boons.map((boon) => <article className={`boon-row${boon.status === "Fulfilled" ? " boon-row--resolved" : ""}`} key={boon.id}><div className="boon-parties"><span><small>Debtor</small><strong>{boon.debtor}</strong></span><ChevronRight /><span><small>Creditor</small><strong>{boon.creditor}</strong></span></div><div className="boon-reason"><strong>{boon.severity} boon</strong><p>{boon.reason}</p><small>{boon.date}</small></div><Status tone={boon.status === "Fulfilled" ? "green" : boon.status === "Disputed" ? "red" : "gold"}>{boon.status}</Status>{boon.status !== "Fulfilled" ? <button className="icon-button" onClick={() => fulfillBoon(boon.id)} title="Mark fulfilled" aria-label={`Mark boon from ${boon.debtor} fulfilled`}><Check /></button> : <Archive />}</article>)}
      </section>
    </div>
  );
}

function WishlistView({ state }: { state: ChronicleState }) {
  return <div className="wishlist-list">{state.wishlist.map((item) => <article key={item.id}><Sparkles /><div><h2>{item.name}</h2><p>{item.category} · Requested by {item.requestedBy}</p></div><PriorityMark priority={item.priority} /><Status tone={item.status === "Researching" ? "amber" : "neutral"}>{item.status}</Status><span>{item.lead}</span></article>)}</div>;
}

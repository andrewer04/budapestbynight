import { Archive, ArrowLeft, BookOpenText, Building2, CalendarDays, ChevronRight, Compass, MapPin, Pencil, Plus, RotateCcw, ScrollText, Search, Shield, UserRound } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { ChronicleState, HomebrewRule, Location, Npc, Visibility } from "../types";
import { SafeMarkdown } from "../utils/SafeMarkdown";
import { Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, InlineNotice, PageHeading, Section, Status, VisibilityBadge } from "../components/ui";
import { localeTag, t } from "../lib/i18n";
import { RelationshipPicker } from "../components/RelationshipPicker";
import { CharacterDetail, CharactersDirectory, type CharacterActions, type CharacterPageProps } from "./Characters";

type WorldTab = "npcs" | "characters" | "locations" | "rules";
type WorldPageProps = Omit<CharacterPageProps, "actions"> & { actions: WorldActions; characterActions: CharacterActions };
type WorldRecord = { kind: "npc"; record: Npc } | { kind: "location"; record: Location } | { kind: "rule"; record: HomebrewRule };

export interface WorldActions {
  saveNpc: (npc: Npc) => Promise<void>;
  archiveNpc: (npc: Npc) => Promise<void>;
  restoreNpc: (npc: Npc) => Promise<void>;
  saveLocation: (location: Location) => Promise<void>;
  archiveLocation: (location: Location) => Promise<void>;
  restoreLocation: (location: Location) => Promise<void>;
  saveRule: (rule: HomebrewRule) => Promise<void>;
  archiveRule: (rule: HomebrewRule) => Promise<void>;
  restoreRule: (rule: HomebrewRule) => Promise<void>;
}

export function WorldPage({ state, actions, characterActions, canEdit = true, ...characterContext }: WorldPageProps) {
  const { npcId, locationId, characterId } = useParams();
  if (characterId) return <CharacterDetail state={state} actions={characterActions} characterId={characterId} canEdit={canEdit} {...characterContext} />;
  if (npcId) return <NpcDetail state={state} npcId={npcId} actions={actions} canEdit={canEdit} />;
  if (locationId) return <LocationDetail state={state} locationId={locationId} actions={actions} canEdit={canEdit} />;
  return <WorldDirectory state={state} actions={actions} characterActions={characterActions} canEdit={canEdit} {...characterContext} />;
}

function WorldTabs({ tab, setTab }: { tab: WorldTab; setTab: (tab: WorldTab) => void }) {
  return <div className="subnav" aria-label={t("World sections")}>{(["npcs", "characters", "locations", "rules"] as const).map((value) => <button key={value} className={`subnav__item${tab === value ? " subnav__item--active" : ""}`} onClick={() => setTab(value)}>{({ npcs: t("NPC diary"), characters: t("Characters"), locations: t("Locations"), rules: t("Homebrew rules") })[value]}</button>)}</div>;
}

function WorldDirectory({ state, actions, characterActions, canEdit = true, ...characterContext }: WorldPageProps) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const showArchived = params.get("archived") === "1";
  const [editor, setEditor] = useState<{ tab: Exclude<WorldTab, "characters">; record?: Npc | Location | HomebrewRule } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<WorldRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestedTab = params.get("tab");
  const tab: WorldTab = requestedTab === "characters" || requestedTab === "locations" || requestedTab === "rules" ? requestedTab : "npcs";
  const setTab = (next: WorldTab) => setParams(next === "npcs" ? {} : { tab: next });
  const updateFilter = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.delete("record");
    next.delete("page");
    setParams(next, { replace: true });
  };
  const normalized = query.toLocaleLowerCase();
  const addLabels = { npcs: t("Add NPC"), locations: t("Add location"), rules: t("Add homebrew rule") };
  const filterLabels = { npcs: t("Filter NPC records"), locations: t("Filter location records"), rules: t("Filter rule records") };
  const run = async (operation: () => Promise<void>) => { setError(null); try { await operation(); } catch (operationError) { setError(operationError instanceof Error ? operationError.message : t("The world record could not be changed.")); } };
  const restore = (target: WorldRecord) => run(() => target.kind === "npc" ? actions.restoreNpc(target.record) : target.kind === "location" ? actions.restoreLocation(target.record) : actions.restoreRule(target.record));
  const archive = async (target: WorldRecord) => { if (target.kind === "npc") await actions.archiveNpc(target.record); else if (target.kind === "location") await actions.archiveLocation(target.record); else await actions.archiveRule(target.record); };

  const npcs = state.npcs.filter((npc) => Boolean(npc.archivedAt) === showArchived && `${npc.name} ${npc.alias} ${npc.faction} ${npc.relationship}`.toLocaleLowerCase().includes(normalized));
  const locations = state.locations.filter((location) => Boolean(location.archivedAt) === showArchived && `${location.name} ${location.district} ${location.description}`.toLocaleLowerCase().includes(normalized));
  const rules = state.rules.filter((rule) => params.get("record") ? rule.id === params.get("record") : Boolean(rule.archivedAt) === showArchived && `${rule.title} ${rule.category} ${rule.text}`.toLocaleLowerCase().includes(normalized));

  const archiveControl = <Button variant={showArchived ? "secondary" : "ghost"} onClick={() => updateFilter("archived", showArchived ? null : "1")}><Archive />{showArchived ? t("Active records") : t("Archived")}</Button>;
  if (tab === "characters") return <div className="page"><CharactersDirectory state={state} actions={characterActions} canEdit={canEdit} {...characterContext} archived={showArchived} renderHeader={(onAdd) => <>
    <PageHeading title={t("World")} intro={t("People, places, and rules that shape the city after dark.")} actions={canEdit ? <Button onClick={onAdd}><Plus />{t("Add character")}</Button> : undefined} />
    <WorldTabs tab={tab} setTab={setTab} />
    <div className="board-toolbar">{archiveControl}</div>
  </>} /></div>;

  return (
    <div className="page">
      <PageHeading title={t("World")} intro={t("People, places, and rules that shape the city after dark.")} actions={canEdit ? <Button onClick={() => setEditor({ tab })}><Plus />{addLabels[tab]}</Button> : undefined} />
      {params.has("record") ? <Button variant="secondary" onClick={() => { const next = new URLSearchParams(params); next.delete("record"); setParams(next); }}>{t("Show all records")}</Button> : null}
      {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
      <WorldTabs tab={tab} setTab={setTab} />
      <div className="board-toolbar">{archiveControl}<label className="directory-search"><Search /><input value={query} onChange={(event) => updateFilter("q", event.target.value || null)} placeholder={filterLabels[tab]} aria-label={filterLabels[tab]} /></label></div>
      {tab === "npcs" ? <div className="npc-grid">{npcs.map((npc) => <article className={`npc-card npc-card--managed${npc.archivedAt ? " archived-record" : ""}`} key={npc.id}><Link to={`/world/npcs/${npc.id}`}>{npc.image ? <img src={npc.image} alt={t("Portrait of {name}", { name: npc.name })} /> : <div className="npc-card__placeholder"><UserRound /></div>}<div className="npc-card__content"><div><Status tone={npc.status === "Missing" ? "amber" : npc.status === "Dead" ? "red" : "green"}>{npc.status}</Status><span>{npc.faction}</span></div><h2>{npc.name}</h2><p>{npc.alias}</p><small>{npc.relationship}</small><span className="npc-card__link">{t("Open dossier")} <ChevronRight /></span></div></Link>{canEdit ? <ManagedActions archived={Boolean(npc.archivedAt)} onEdit={() => setEditor({ tab: "npcs", record: npc })} onArchive={() => setArchiveTarget({ kind: "npc", record: npc })} onRestore={() => restore({ kind: "npc", record: npc })} /> : null}</article>)}{!npcs.length ? <EmptyState title={t("No NPC records")} body={t("Known people and their connections will appear here.")} /> : null}</div> : null}
      {tab === "locations" ? <div className="location-list">{locations.map((location) => <article className={location.archivedAt ? "archived-record" : ""} key={location.id}><Link to={`/world/locations/${location.id}`}><span className="location-list__mark"><Building2 /></span><span><small>{location.district}</small><strong>{location.name}</strong><p>{location.description}</p></span><Status tone={location.status === "Compromised" ? "red" : "gold"}>{location.status}</Status><ChevronRight /></Link>{canEdit ? <ManagedActions archived={Boolean(location.archivedAt)} onEdit={() => setEditor({ tab: "locations", record: location })} onArchive={() => setArchiveTarget({ kind: "location", record: location })} onRestore={() => restore({ kind: "location", record: location })} /> : null}</article>)}{!locations.length ? <EmptyState title={t("No location records")} body={t("Important places and their connections will appear here.")} /> : null}</div> : null}
      {tab === "rules" ? <div className="rules-list">{rules.map((rule) => <article className={rule.archivedAt ? "archived-record" : ""} key={rule.id}><div><ScrollText /><span><small>{rule.category}</small><h2>{rule.title}</h2></span></div><SafeMarkdown className="rule-markdown" source={rule.text} /><span><CalendarDays />{t("Last updated")} {rule.updated}{rule.version ? ` · v${rule.version}` : ""}</span><VisibilityBadge visibility={rule.visibility ?? "shared"} compact />{canEdit ? <ManagedActions archived={Boolean(rule.archivedAt)} onEdit={() => setEditor({ tab: "rules", record: rule })} onArchive={() => setArchiveTarget({ kind: "rule", record: rule })} onRestore={() => restore({ kind: "rule", record: rule })} /> : null}</article>)}{!rules.length ? <EmptyState title={t("No homebrew rules")} body={t("Rules, rationale, and revision details will appear here.")} /> : null}</div> : null}
      {editor?.tab === "npcs" ? <NpcEditor npc={editor.record as Npc | undefined} state={state} onClose={() => setEditor(null)} onSave={async (npc) => { await actions.saveNpc(npc); setEditor(null); }} /> : null}
      {editor?.tab === "locations" ? <LocationEditor location={editor.record as Location | undefined} onClose={() => setEditor(null)} onSave={async (location) => { await actions.saveLocation(location); setEditor(null); }} /> : null}
      {editor?.tab === "rules" ? <RuleEditor rule={editor.record as HomebrewRule | undefined} onClose={() => setEditor(null)} onSave={async (rule) => { await actions.saveRule(rule); setEditor(null); }} /> : null}
      {archiveTarget ? <ConfirmDialog title={archiveTarget.kind === "npc" ? t("Archive this NPC?") : archiveTarget.kind === "location" ? t("Archive this location?") : t("Archive this rule?")} description={t("Connections stay intact and the record can be restored from the archived view.")} confirmLabel={t("Archive record")} danger onClose={() => setArchiveTarget(null)} onConfirm={() => archive(archiveTarget)} /> : null}
    </div>
  );
}

function ManagedActions({ archived, onEdit, onArchive, onRestore }: { archived: boolean; onEdit: () => void; onArchive: () => void; onRestore: () => void }) {
  return <div className="record-actions managed-actions">{archived ? <button className="record-action" onClick={onRestore}><RotateCcw />{t("Restore")}</button> : <><button className="record-action" onClick={onEdit}><Pencil />{t("Edit")}</button><button className="record-action record-action--danger" onClick={onArchive}><Archive />{t("Archive")}</button></>}</div>;
}

function NpcDetail({ state, npcId, actions, canEdit }: { state: ChronicleState; npcId: string; actions: WorldActions; canEdit: boolean }) {
  const navigate = useNavigate();
  const npc = state.npcs.find((item) => item.id === npcId);
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  if (!npc) return <div className="page"><ErrorState title={t("NPC not found")} message={t("This dossier is not visible in your current chronicle.")} onRetry={() => navigate("/world")} /></div>;
  const locations = state.locations.filter((item) => npc.locationIds.includes(item.id));
  const sessions = state.sessions.filter((item) => npc.sessionIds.includes(item.id));
  const quests = state.quests.filter((item) => npc.questIds.includes(item.id));
  const boons = state.boons.filter((item) => item.creditor === npc.name || item.debtor === npc.name);
  return <div className="page page--detail"><Link className="back-link" to="/world"><ArrowLeft />{t("Back to NPC diary")}</Link><div className={`npc-detail${npc.archivedAt ? " archived-record" : ""}`}><div className="npc-detail__portrait">{npc.image ? <img src={npc.image} alt={t("Portrait of {name}", { name: npc.name })} /> : <UserRound />}</div><div className="npc-detail__main"><header><div><span>{npc.alias}</span><h1>{npc.name}</h1><p>{npc.relationship}</p></div><div className="detail-hero__actions"><Status tone={npc.status === "Missing" ? "amber" : npc.status === "Dead" ? "red" : "green"}>{npc.status}</Status>{canEdit ? <ManagedActions archived={Boolean(npc.archivedAt)} onEdit={() => setEditing(true)} onArchive={() => setConfirmArchive(true)} onRestore={() => actions.restoreNpc(npc)} /> : null}</div></header><div className="npc-facts"><div><small>{t("Faction")}</small><strong>{npc.faction}</strong></div><div><small>{t("First appearance")}</small><strong>{npc.firstAppearance}</strong></div></div><section className="prose-section"><h2>{t("What we know")}</h2><SafeMarkdown source={npc.description} /></section><section className="connections"><h2>{t("Known connections")}</h2><div>{locations.map((location) => <Link to={`/world/locations/${location.id}`} key={location.id}><MapPin /><span><small>{location.district}</small><strong>{location.name}</strong></span><ChevronRight /></Link>)}</div></section></div><aside className="npc-detail__aside"><Section title={t("Connected records")} icon={<Shield />}><div className="record-counts"><Link to="/chronicle"><strong>{sessions.length}</strong><span>{t("Sessions")}</span></Link><Link to="/quests"><strong>{quests.length}</strong><span>{t("Quests")}</span></Link><Link to="/coterie?tab=boons"><strong>{boons.length}</strong><span>{t("Boons")}</span></Link></div></Section><Section title={t("Recent appearances")} icon={<BookOpenText />}><div className="reference-list">{sessions.map((session) => <Link key={session.id} to={`/chronicle/sessions/${session.id}`}><span><strong>{t("Session {number}", { number: session.number })}</strong><small>{session.title}</small></span><ChevronRight /></Link>)}</div></Section></aside></div>{editing ? <NpcEditor npc={npc} state={state} onClose={() => setEditing(false)} onSave={async (record) => { await actions.saveNpc(record); setEditing(false); }} /> : null}{confirmArchive ? <ConfirmDialog title={t("Archive this NPC?")} description={t("The dossier will leave active directories while all historical labels and relationships remain intact.")} confirmLabel={t("Archive NPC")} danger onClose={() => setConfirmArchive(false)} onConfirm={async () => { await actions.archiveNpc(npc); navigate("/world"); }} /> : null}</div>;
}

function LocationDetail({ state, locationId, actions, canEdit }: { state: ChronicleState; locationId: string; actions: WorldActions; canEdit: boolean }) {
  const navigate = useNavigate();
  const location = state.locations.find((item) => item.id === locationId);
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  if (!location) return <div className="page"><ErrorState title={t("Location not found")} message={t("This place is not visible in your current chronicle.")} onRetry={() => navigate("/world?tab=locations")} /></div>;
  const npcs = state.npcs.filter((item) => location.npcIds.includes(item.id));
  const sessions = state.sessions.filter((item) => location.sessionIds.includes(item.id));
  const quests = state.quests.filter((item) => location.questIds.includes(item.id));
  return <div className="page page--detail"><Link className="back-link" to="/world?tab=locations"><ArrowLeft />{t("Back to locations")}</Link><header className={`location-hero${location.archivedAt ? " archived-record" : ""}`}><div className="location-hero__map" aria-hidden="true" /><div><span><MapPin />{location.district}</span><h1>{location.name}</h1><p>{location.importance}</p><Status tone={location.status === "Compromised" ? "red" : "gold"}>{location.status}</Status>{canEdit ? <ManagedActions archived={Boolean(location.archivedAt)} onEdit={() => setEditing(true)} onArchive={() => setConfirmArchive(true)} onRestore={() => actions.restoreLocation(location)} /> : null}</div></header><div className="detail-layout"><article className="detail-article"><h2>{t("About this place")}</h2><SafeMarkdown className="lead" source={location.description} /></article><aside className="detail-aside"><Section title={t("People")} icon={<UserRound />}><div className="reference-list">{npcs.map((npc) => <Link key={npc.id} to={`/world/npcs/${npc.id}`}><span><strong>{npc.name}</strong><small>{npc.relationship}</small></span><ChevronRight /></Link>)}</div></Section><Section title={t("Connected records")} icon={<Compass />}><div className="reference-list">{quests.map((quest) => <Link key={quest.id} to="/quests"><span><strong>{quest.title}</strong><small>{quest.status}</small></span><ChevronRight /></Link>)}{sessions.map((session) => <Link key={session.id} to={`/chronicle/sessions/${session.id}`}><span><strong>{t("Session {number}", { number: session.number })}</strong><small>{session.title}</small></span><ChevronRight /></Link>)}</div></Section></aside></div>{editing ? <LocationEditor location={location} onClose={() => setEditing(false)} onSave={async (record) => { await actions.saveLocation(record); setEditing(false); }} /> : null}{confirmArchive ? <ConfirmDialog title={t("Archive this location?")} description={t("Connected sessions, quests, and NPCs remain historically linked.")} confirmLabel={t("Archive location")} danger onClose={() => setConfirmArchive(false)} onConfirm={async () => { await actions.archiveLocation(location); navigate("/world?tab=locations"); }} /> : null}</div>;
}

function NpcEditor({ npc, state, onClose, onSave }: { npc?: Npc; state: ChronicleState; onClose: () => void; onSave: (npc: Npc) => Promise<void> }) {
  return <WorldForm title={npc ? t("Edit NPC") : t("Add NPC")} onClose={onClose} onSave={async (data) => onSave({ ...npc, id: npc?.id ?? crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), alias: String(data.get("alias") ?? "").trim(), faction: String(data.get("faction") ?? "").trim(), relationship: String(data.get("relationship") ?? "").trim(), status: String(data.get("status")) as Npc["status"], description: String(data.get("description") ?? "").trim(), firstAppearance: String(data.get("firstAppearance") ?? "").trim(), visibility: String(data.get("visibility")) as Visibility, image: npc?.image, locationIds: data.getAll("locationIds").map(String), sessionIds: npc?.sessionIds ?? [], questIds: npc?.questIds ?? [], archivedAt: npc?.archivedAt ?? null })}><div className="form-grid"><Field label={t("Name")}><input name="name" required maxLength={160} defaultValue={npc?.name} autoFocus /></Field><Field label={t("Alias or title")}><input name="alias" maxLength={160} defaultValue={npc?.alias} /></Field></div><div className="form-grid"><Field label={t("Faction")}><input name="faction" required maxLength={120} defaultValue={npc?.faction} /></Field><Field label={t("Status")}><select name="status" defaultValue={npc?.status ?? "Active"}><option value="Active">{t("Active")}</option><option value="Missing">{t("Missing")}</option><option value="Dead">{t("Dead")}</option><option value="Unknown">{t("Unknown")}</option></select></Field></div><Field label={t("Relationship")}><input name="relationship" required maxLength={200} defaultValue={npc?.relationship} /></Field><Field label={t("What we know")}><textarea name="description" required rows={7} maxLength={20_000} defaultValue={npc?.description} /></Field><div className="form-grid"><Field label={t("First appearance")}><input name="firstAppearance" maxLength={160} defaultValue={npc?.firstAppearance} /></Field><Field label={t("Visibility")}><select name="visibility" defaultValue={npc?.visibility ?? "shared"}><option value="shared">{t("Shared")}</option><option value="private">{t("Private")}</option></select></Field></div><RelationshipPicker title={t("Known locations")} name="locationIds" options={state.locations.map((item) => ({ id: item.id, label: item.name }))} selected={npc?.locationIds ?? []} /></WorldForm>;
}

function LocationEditor({ location, onClose, onSave }: { location?: Location; onClose: () => void; onSave: (location: Location) => Promise<void> }) {
  return <WorldForm title={location ? t("Edit location") : t("Add location")} onClose={onClose} onSave={async (data) => onSave({ ...location, id: location?.id ?? crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), district: String(data.get("district") ?? "").trim(), status: String(data.get("status") ?? "").trim(), description: String(data.get("description") ?? "").trim(), importance: String(data.get("importance") ?? "").trim(), visibility: String(data.get("visibility")) as Visibility, image: location?.image, npcIds: location?.npcIds ?? [], sessionIds: location?.sessionIds ?? [], questIds: location?.questIds ?? [], archivedAt: location?.archivedAt ?? null })}><div className="form-grid"><Field label={t("Name")}><input name="name" required maxLength={160} defaultValue={location?.name} autoFocus /></Field><Field label={t("District or area")}><input name="district" required maxLength={160} defaultValue={location?.district} /></Field></div><div className="form-grid"><Field label={t("Current status")}><input name="status" required maxLength={100} defaultValue={location?.status ?? "Known"} /></Field><Field label={t("Visibility")}><select name="visibility" defaultValue={location?.visibility ?? "shared"}><option value="shared">{t("Shared")}</option><option value="private">{t("Private")}</option></select></Field></div><Field label={t("Description")}><textarea name="description" required rows={7} maxLength={20_000} defaultValue={location?.description} /></Field><Field label={t("Why it matters")}><textarea name="importance" required rows={3} maxLength={5_000} defaultValue={location?.importance} /></Field><p className="muted-copy">{t("Manage people-place connections from the NPC dossier so concurrent edits have one authoritative source.")}</p></WorldForm>;
}

function RuleEditor({ rule, onClose, onSave }: { rule?: HomebrewRule; onClose: () => void; onSave: (rule: HomebrewRule) => Promise<void> }) {
  return <WorldForm title={rule ? t("Edit homebrew rule") : t("Add homebrew rule")} onClose={onClose} onSave={async (data) => onSave({ ...rule, id: rule?.id ?? crypto.randomUUID(), title: String(data.get("title") ?? "").trim(), category: String(data.get("category") ?? "").trim(), text: String(data.get("text") ?? "").trim(), rationale: String(data.get("rationale") ?? "").trim(), version: String(data.get("version") ?? "").trim(), updated: new Date().toLocaleDateString(localeTag), sourceUrl: String(data.get("sourceUrl") ?? "").trim() || undefined, visibility: String(data.get("visibility")) as Visibility, archivedAt: rule?.archivedAt ?? null })}><div className="form-grid"><Field label={t("Title")}><input name="title" required maxLength={160} defaultValue={rule?.title} autoFocus /></Field><Field label={t("Category")}><input name="category" required maxLength={100} defaultValue={rule?.category} /></Field></div><Field label={t("Rule text")} hint={t("Markdown is supported; raw HTML is escaped.")}><textarea name="text" required rows={9} maxLength={20_000} defaultValue={rule?.text} /></Field><Field label={t("Rationale or example")}><textarea name="rationale" rows={4} maxLength={10_000} defaultValue={rule?.rationale} /></Field><div className="form-grid"><Field label={t("Version")}><input name="version" maxLength={30} defaultValue={rule?.version ?? "1.0"} /></Field><Field label={t("Visibility")}><select name="visibility" defaultValue={rule?.visibility ?? "shared"}><option value="shared">{t("Shared")}</option><option value="private">{t("Private")}</option></select></Field></div><Field label={t("Official source URL")}><input name="sourceUrl" type="url" maxLength={500} defaultValue={rule?.sourceUrl} /></Field></WorldForm>;
}

function WorldForm({ title, onClose, onSave, children }: { title: string; onClose: () => void; onSave: (data: FormData) => Promise<void>; children: ReactNode }) {
  const [pending, setPending] = useState(false); const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); setError(null); try { await onSave(new FormData(event.currentTarget)); } catch (saveError) { setError(saveError instanceof Error ? saveError.message : t("The record could not be saved.")); } finally { setPending(false); } };
  return <Dialog title={title} description={t("Connections use real indexed relationships and the last saved version is checked before update.")} onClose={onClose} wide busy={pending}><form className="form-stack" onSubmit={submit}>{children}{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>{t("Cancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save record")}</Button></div></form></Dialog>;
}

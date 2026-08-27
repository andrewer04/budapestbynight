import { useDeferredValue, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Archive, ArrowLeft, BookOpenText, Check, ChevronRight, HandCoins, MapPin, PackageOpen, Pencil, Plus, RotateCcw, Search, Shield, Sparkles, UserMinus, UserPlus, UserRound, UsersRound } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { MembershipRole } from "../lib/database.types";
import type { Boon, Character, ChronicleState, InventoryItem, WishlistItem } from "../types";
import { SafeMarkdown } from "../utils/SafeMarkdown";
import { Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, InlineNotice, PageHeading, PriorityMark, Section, Status, VisibilityBadge } from "../components/ui";

type CoterieTab = "inventory" | "characters" | "boons" | "wishlist";
type ArchiveTarget = { kind: "inventory"; record: InventoryItem } | { kind: "boon"; record: Boon } | { kind: "character"; record: Character } | { kind: "wishlist"; record: WishlistItem };

export interface CoterieActions {
  saveInventory: (item: InventoryItem) => Promise<void>;
  archiveInventory: (item: InventoryItem) => Promise<void>;
  restoreInventory: (item: InventoryItem) => Promise<void>;
  saveBoon: (boon: Boon) => Promise<void>;
  archiveBoon: (boon: Boon) => Promise<void>;
  restoreBoon: (boon: Boon) => Promise<void>;
  saveCharacter: (character: Character) => Promise<void>;
  createGhoul: (character: Character) => Promise<void>;
  claimGhoul: (character: Character) => Promise<void>;
  releaseGhoul: (character: Character) => Promise<void>;
  archiveCharacter: (character: Character) => Promise<void>;
  restoreCharacter: (character: Character) => Promise<void>;
  saveWishlist: (item: WishlistItem) => Promise<void>;
  archiveWishlist: (item: WishlistItem) => Promise<void>;
  restoreWishlist: (item: WishlistItem) => Promise<void>;
}

type CoteriePageProps = { state: ChronicleState; actions: CoterieActions; currentPlayerName?: string; currentSubjectId?: string; currentProfileId?: string; currentRole?: MembershipRole; primaryCharacterId?: string; canEdit?: boolean };

export function CoteriePage(props: CoteriePageProps) {
  const { characterId } = useParams();
  return characterId ? <CharacterDetail {...props} characterId={characterId} canEdit={props.canEdit ?? true} /> : <CoterieDirectory {...props} />;
}

function CoterieDirectory({ state, actions, currentPlayerName = "Réka Varga", currentSubjectId, currentProfileId, currentRole, primaryCharacterId, canEdit = true }: CoteriePageProps) {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as CoterieTab | null) ?? "inventory";
  const view = params.get("view") ?? "all";
  const [showArchived, setShowArchived] = useState(false);
  const [editor, setEditor] = useState<{ kind: CoterieTab | "ghoul"; record?: InventoryItem | Boon | Character | WishlistItem } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<Character | null>(null);
  const [pendingGhoulId, setPendingGhoulId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const setTab = (nextTab: CoterieTab) => { setShowArchived(false); setParams({ tab: nextTab }); };
  const setView = (nextView: string) => setParams({ tab: "boons", view: nextView });

  const restore = async (target: ArchiveTarget) => {
    setError(null);
    try {
      if (target.kind === "inventory") await actions.restoreInventory(target.record);
      if (target.kind === "boon") await actions.restoreBoon(target.record);
      if (target.kind === "character") await actions.restoreCharacter(target.record);
      if (target.kind === "wishlist") await actions.restoreWishlist(target.record);
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : "The record could not be restored.");
    }
  };

  const archive = async (target: ArchiveTarget) => {
    if (target.kind === "inventory") await actions.archiveInventory(target.record);
    if (target.kind === "boon") await actions.archiveBoon(target.record);
    if (target.kind === "character") await actions.archiveCharacter(target.record);
    if (target.kind === "wishlist") await actions.archiveWishlist(target.record);
    setArchiveTarget(null);
  };

  const runGhoulAction = async (id: string, operation: () => Promise<void>) => {
    setError(null);
    setPendingGhoulId(id);
    try { await operation(); } catch (operationError) { setError(operationError instanceof Error ? operationError.message : "The ghoul could not be updated."); } finally { setPendingGhoulId(null); }
  };

  const labels: Record<CoterieTab, string> = { inventory: "item", characters: "character", boons: "boon", wishlist: "wish" };

  return (
    <div className="page">
      <PageHeading title="Coterie" intro="What we share, what we owe, and what we are building together." actions={canEdit ? <Button onClick={() => setEditor({ kind: tab })}><Plus />Add {labels[tab]}</Button> : undefined} />
      {!canEdit ? <InlineNotice tone="warning">Your role currently has read-only access to shared coterie records.</InlineNotice> : null}
      {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
      <div className="subnav" aria-label="Coterie sections">
        <button className={`subnav__item${tab === "inventory" ? " subnav__item--active" : ""}`} onClick={() => setTab("inventory")}>Shared inventory</button>
        <button className={`subnav__item${tab === "characters" ? " subnav__item--active" : ""}`} onClick={() => setTab("characters")}>Characters</button>
        <button className={`subnav__item${tab === "boons" ? " subnav__item--active" : ""}`} onClick={() => setTab("boons")}>Boons</button>
        <button className={`subnav__item${tab === "wishlist" ? " subnav__item--active" : ""}`} onClick={() => setTab("wishlist")}>Wishlist</button>
        <button className={`subnav__item${showArchived ? " subnav__item--active" : ""}`} onClick={() => setShowArchived((value) => !value)}>{showArchived ? "Active records" : "Archived"}</button>
      </div>

      {tab === "inventory" ? <InventoryView state={state} archived={showArchived} canEdit={canEdit} onEdit={(record) => setEditor({ kind: "inventory", record })} onArchive={(record) => setArchiveTarget({ kind: "inventory", record })} onRestore={(record) => restore({ kind: "inventory", record })} /> : null}
      {tab === "characters" ? <CharactersView state={state} archived={showArchived} canEdit={canEdit} currentProfileId={currentProfileId} currentRole={currentRole} primaryCharacterId={primaryCharacterId} pendingGhoulId={pendingGhoulId} onAddGhoul={() => setEditor({ kind: "ghoul" })} onClaim={(record) => runGhoulAction(record.id, () => actions.claimGhoul(record))} onRelease={setReleaseTarget} onEdit={(record) => setEditor({ kind: "characters", record })} onArchive={(record) => setArchiveTarget({ kind: "character", record })} onRestore={(record) => restore({ kind: "character", record })} /> : null}
      {tab === "boons" ? <BoonsView state={state} archived={showArchived} view={view} setView={setView} currentPlayerName={currentPlayerName} currentSubjectId={currentSubjectId} canEdit={canEdit} onEdit={(record) => setEditor({ kind: "boons", record })} onArchive={(record) => setArchiveTarget({ kind: "boon", record })} onRestore={(record) => restore({ kind: "boon", record })} onFulfill={(record) => actions.saveBoon({ ...record, status: "Fulfilled" })} /> : null}
      {tab === "wishlist" ? <WishlistView state={state} archived={showArchived} canEdit={canEdit} onEdit={(record) => setEditor({ kind: "wishlist", record })} onArchive={(record) => setArchiveTarget({ kind: "wishlist", record })} onRestore={(record) => restore({ kind: "wishlist", record })} /> : null}

      {editor?.kind === "inventory" ? <InventoryEditor item={editor.record as InventoryItem | undefined} onClose={() => setEditor(null)} onSave={async (item) => { await actions.saveInventory(item); setEditor(null); }} /> : null}
      {editor?.kind === "boons" ? <BoonEditor boon={editor.record as Boon | undefined} state={state} onClose={() => setEditor(null)} onSave={async (boon) => { await actions.saveBoon(boon); setEditor(null); }} /> : null}
      {editor?.kind === "characters" ? <CharacterEditor character={editor.record as Character | undefined} onClose={() => setEditor(null)} onSave={async (character) => { await actions.saveCharacter(character); setEditor(null); }} /> : null}
      {editor?.kind === "ghoul" ? <CharacterEditor ghoul onClose={() => setEditor(null)} onSave={async (character) => { await actions.createGhoul(character); setEditor(null); }} /> : null}
      {editor?.kind === "wishlist" ? <WishlistEditor item={editor.record as WishlistItem | undefined} onClose={() => setEditor(null)} onSave={async (item) => { await actions.saveWishlist(item); setEditor(null); }} /> : null}
      {archiveTarget ? <ConfirmDialog title={`Archive this ${archiveTarget.kind}?`} description="It will leave the active view but remain available for historical search and restoration." confirmLabel="Archive record" danger onClose={() => setArchiveTarget(null)} onConfirm={() => archive(archiveTarget)} /> : null}
      {releaseTarget ? <ConfirmDialog title="Release this ghoul?" description={`${releaseTarget.characterName} will keep their profile and history, but will become unassigned and claimable by another player.`} confirmLabel="Release ghoul" danger onClose={() => setReleaseTarget(null)} onConfirm={async () => { const target = releaseTarget; setReleaseTarget(null); await runGhoulAction(target.id, () => actions.releaseGhoul(target)); }} /> : null}
    </div>
  );
}

function InventoryView({ state, archived, canEdit, onEdit, onArchive, onRestore }: { state: ChronicleState; archived: boolean; canEdit: boolean; onEdit: (item: InventoryItem) => void; onArchive: (item: InventoryItem) => void; onRestore: (item: InventoryItem) => void }) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.toLocaleLowerCase());
  const items = state.inventory.filter((item) => item.visibility === "shared" && Boolean(item.archivedAt) === archived && `${item.name} ${item.description} ${item.holder}`.toLocaleLowerCase().includes(deferredQuery));
  return <div className="table-panel"><div className="table-toolbar"><label className="inline-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search shared inventory" aria-label="Search shared inventory" /></label><span>{items.length} {archived ? "archived" : "shared"} items</span></div><div className="inventory-table" role="table"><div className="inventory-row inventory-row--head" role="row"><span>Item</span><span>Category</span><span>Holder or location</span><span>Qty.</span><span /></div>{items.map((item) => <div className={`inventory-row${item.archivedAt ? " archived-record" : ""}`} role="row" key={item.id}><span><PackageOpen /><span><strong>{item.name}</strong><small>{item.description}</small></span></span><span>{item.category}</span><span>{item.holder}</span><strong>{item.quantity}</strong>{canEdit ? <span className="row-actions">{item.archivedAt ? <button className="record-action" onClick={() => onRestore(item)} title="Restore"><RotateCcw /></button> : <><button className="record-action" onClick={() => onEdit(item)} title="Edit"><Pencil /></button><button className="record-action record-action--danger" onClick={() => onArchive(item)} title="Archive"><Archive /></button></>}</span> : <ChevronRight />}</div>)}</div>{!items.length ? <EmptyState title="No inventory records" body={archived ? "Archived shared items will appear here." : "Add equipment or evidence controlled by the coterie."} /> : null}</div>;
}

function CharactersView({ state, archived, canEdit, currentProfileId, currentRole, primaryCharacterId, pendingGhoulId, onAddGhoul, onClaim, onRelease, onEdit, onArchive, onRestore }: { state: ChronicleState; archived: boolean; canEdit: boolean; currentProfileId?: string; currentRole?: MembershipRole; primaryCharacterId?: string; pendingGhoulId: string | null; onAddGhoul: () => void; onClaim: (item: Character) => void; onRelease: (item: Character) => void; onEdit: (item: Character) => void; onArchive: (item: Character) => void; onRestore: (item: Character) => void }) {
  const characterNames = new Map(state.characters.map((character) => [character.id, character.characterName]));
  const regularCharacters = state.characters.filter((item) => (item.characterKind ?? "player_character") === "player_character" && Boolean(item.archivedAt) === archived);
  const ghouls = state.characters.filter((item) => item.characterKind === "ghoul" && Boolean(item.archivedAt) === archived);
  const isPlayer = currentRole === "player" && Boolean(currentProfileId && primaryCharacterId);
  const isStaff = currentRole === "storyteller" || currentRole === "administrator";

  return <div className="character-directory">
    <section aria-labelledby="player-characters-title">
      <div className="section-heading"><div><h2 id="player-characters-title">Player characters</h2><p>Invitation-assigned identities and the public coterie directory.</p></div></div>
      <div className="character-grid">{regularCharacters.map((character) => <CharacterCard key={character.id} character={character} canEdit={canEdit} onEdit={onEdit} onArchive={onArchive} onRestore={onRestore} />)}{!regularCharacters.length ? <EmptyState title="No characters in this view" body="Player character profiles and their known connections live here." /> : null}</div>
    </section>
    <section className="ghoul-section" aria-labelledby="ghouls-title">
      <div className="section-heading"><div><h2 id="ghouls-title"><UsersRound />Ghouls</h2><p>Retainers played by a member while their invitation character remains primary.</p></div>{isPlayer && !archived ? <Button variant="secondary" onClick={onAddGhoul}><Plus />Add ghoul</Button> : null}</div>
      <div className="character-grid character-grid--ghouls">{ghouls.map((ghoul) => {
        const isOwner = Boolean(currentProfileId && ghoul.profileId === currentProfileId);
        const mayEdit = isOwner || isStaff;
        const mayClaim = isPlayer && !ghoul.profileId && !ghoul.ghoulMasterCharacterId && !ghoul.archivedAt;
        const masterName = ghoul.ghoulMasterCharacterId ? characterNames.get(ghoul.ghoulMasterCharacterId) : undefined;
        return <article className={`character-card character-card--ghoul${ghoul.archivedAt ? " archived-record" : ""}`} key={ghoul.id}>
          <Link className="character-card__link" to={`/coterie/characters/${ghoul.id}`} aria-label={`View profile for ${ghoul.characterName}`}>
            <div className="character-monogram"><UsersRound /></div>
            <div><span>{ghoul.playerDisplayName ? `Played by ${ghoul.playerDisplayName}` : "Unassigned ghoul"}</span><h2>{ghoul.characterName}</h2><p>{masterName ? `Ghoul of ${masterName}` : "No master assigned"}</p><small>{ghoul.description}</small><span className="character-card__open">View profile <ChevronRight /></span></div>
          </Link>
          <div className="record-actions">
            {mayClaim ? <button className="record-action" disabled={pendingGhoulId === ghoul.id} onClick={() => onClaim(ghoul)}><UserPlus />{pendingGhoulId === ghoul.id ? "Claiming…" : "Claim ghoul"}</button> : null}
            {ghoul.archivedAt && mayEdit ? <button className="record-action" onClick={() => onRestore(ghoul)}><RotateCcw />Restore</button> : null}
            {!ghoul.archivedAt && mayEdit ? <><button className="record-action" onClick={() => onEdit(ghoul)}><Pencil />Edit</button><button className="record-action record-action--danger" onClick={() => onArchive(ghoul)}><Archive />Archive</button></> : null}
            {!ghoul.archivedAt && isOwner ? <button className="record-action record-action--danger" disabled={pendingGhoulId === ghoul.id} onClick={() => onRelease(ghoul)}><UserMinus />Release</button> : null}
          </div>
        </article>;
      })}{!ghouls.length ? <EmptyState title={archived ? "No archived ghouls" : "No ghouls yet"} body={archived ? "Archived ghoul profiles will appear here." : "Players can create a ghoul or claim an unassigned one."} /> : null}</div>
    </section>
  </div>;
}

function CharacterCard({ character, canEdit, onEdit, onArchive, onRestore }: { character: Character; canEdit: boolean; onEdit: (item: Character) => void; onArchive: (item: Character) => void; onRestore: (item: Character) => void }) {
  return <article className={`character-card${character.archivedAt ? " archived-record" : ""}`}><Link className="character-card__link" to={`/coterie/characters/${character.id}`} aria-label={`View profile for ${character.characterName}`}><div className="character-monogram">{characterInitials(character.characterName)}</div><div><span>{character.playerDisplayName ? `Played by ${character.playerDisplayName}` : "Unassigned"}</span><h2>{character.characterName}</h2><p>{character.archetype}</p><small>{character.description}</small><span className="character-card__open">View profile <ChevronRight /></span></div></Link>{canEdit ? <div className="record-actions">{character.archivedAt ? <button className="record-action" onClick={() => onRestore(character)}><RotateCcw />Restore</button> : <><button className="record-action" onClick={() => onEdit(character)}><Pencil />Edit</button><button className="record-action record-action--danger" onClick={() => onArchive(character)}><Archive />Archive</button></>}</div> : null}</article>;
}

function characterInitials(name: string): string {
  return name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2);
}

function CharacterDetail({ characterId, state, actions, currentProfileId, currentRole, primaryCharacterId, canEdit }: CoteriePageProps & { characterId: string; canEdit: boolean }) {
  const navigate = useNavigate();
  const character = state.characters.find((item) => item.id === characterId);
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [characterId]);

  if (!character) return <div className="page"><ErrorState title="Character not found" message="This profile is not visible in your current chronicle." onRetry={() => navigate("/coterie?tab=characters")} /></div>;

  const isGhoul = character.characterKind === "ghoul";
  const isOwner = Boolean(isGhoul && currentProfileId && character.profileId === currentProfileId);
  const isStaff = currentRole === "storyteller" || currentRole === "administrator";
  const hasPrimaryCharacter = currentRole === "player" && Boolean(currentProfileId && primaryCharacterId);
  const mayEdit = isGhoul ? isOwner || isStaff : canEdit;
  const mayClaim = isGhoul && hasPrimaryCharacter && !character.profileId && !character.ghoulMasterCharacterId && !character.archivedAt;
  const mayRelease = isGhoul && isOwner && !character.archivedAt;
  const master = character.ghoulMasterCharacterId ? state.characters.find((item) => item.id === character.ghoulMasterCharacterId) : undefined;
  const linkedNpcs = state.npcs.filter((item) => character.npcIds.includes(item.id));
  const linkedLocations = state.locations.filter((item) => character.locationIds.includes(item.id));
  const linkedQuests = state.quests.filter((item) => character.questIds.includes(item.id));
  const linkedSessions = state.sessions.filter((item) => character.sessionIds.includes(item.id));
  const subjectId = character.subjectId ?? character.id;
  const linkedBoons = state.boons.filter((item) => item.debtorSubjectId === subjectId || item.creditorSubjectId === subjectId);

  const run = async (operation: () => Promise<void>): Promise<boolean> => {
    setError(null);
    setPending(true);
    try {
      await operation();
      return true;
    } catch (operationError) {
      setError(operationError instanceof Error ? operationError.message : "The character could not be updated.");
      return false;
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="page page--detail">
      <Link className="back-link" to="/coterie?tab=characters"><ArrowLeft />Back to characters</Link>
      {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
      <div className={`character-detail${character.archivedAt ? " archived-record" : ""}`}>
        <div className="character-detail__portrait">
          {character.portraitUrl ? <img src={character.portraitUrl} alt={`Portrait of ${character.characterName}`} /> : <div className="character-detail__monogram" aria-label={`${character.characterName} portrait placeholder`}>{isGhoul ? <UsersRound /> : characterInitials(character.characterName)}</div>}
        </div>
        <div className="character-detail__main">
          <header>
            <div><span>{isGhoul ? "Ghoul profile" : "Player character"}</span><h1>{character.characterName}</h1><p>{character.archetype || "No clan or archetype recorded"}</p></div>
            <div className="detail-hero__actions">
              <Status tone={character.archivedAt ? "neutral" : "gold"}>{character.archivedAt ? "Archived profile" : isGhoul ? "Ghoul" : "Coterie member"}</Status>
              <VisibilityBadge visibility={character.visibility ?? "shared"} compact />
            </div>
          </header>
          <div className="character-detail__facts">
            <div><small>Player</small><strong>{character.playerDisplayName ?? "Unassigned"}</strong></div>
            {isGhoul ? <div><small>Master</small><strong>{master?.characterName ?? "No master assigned"}</strong></div> : null}
          </div>
          <section className="prose-section"><h2>Profile</h2>{character.description ? <SafeMarkdown source={character.description} /> : <p className="muted-copy">No short description has been recorded.</p>}</section>
          <section className="prose-section"><h2>Background</h2>{character.background ? <SafeMarkdown source={character.background} /> : <p className="muted-copy">No background story has been recorded.</p>}</section>
          <section className="prose-section"><h2>Known connections</h2>{character.knownConnections ? <SafeMarkdown source={character.knownConnections} /> : <p className="muted-copy">No known connections have been recorded.</p>}</section>
        </div>
        <aside className="character-detail__aside">
          <Section title="Profile actions" icon={isGhoul ? <UsersRound /> : <UserRound />}>
            <div className="character-detail__actions">
              {mayClaim ? <button className="record-action" disabled={pending} onClick={() => void run(() => actions.claimGhoul(character))}><UserPlus />{pending ? "Claiming…" : "Claim ghoul"}</button> : null}
              {character.archivedAt && mayEdit ? <button className="record-action" disabled={pending} onClick={() => void run(() => actions.restoreCharacter(character))}><RotateCcw />Restore</button> : null}
              {!character.archivedAt && mayEdit ? <><button className="record-action" disabled={pending} onClick={() => setEditing(true)}><Pencil />Edit</button><button className="record-action record-action--danger" disabled={pending} onClick={() => setConfirmArchive(true)}><Archive />Archive</button></> : null}
              {mayRelease ? <button className="record-action record-action--danger" disabled={pending} onClick={() => setConfirmRelease(true)}><UserMinus />Release</button> : null}
              {!mayClaim && !mayEdit && !mayRelease ? <p className="muted-copy">This profile is available in read-only mode.</p> : null}
            </div>
          </Section>
          <Section title="People" icon={<UserRound />}><div className="reference-list">{linkedNpcs.map((npc) => <Link key={npc.id} to={`/world/npcs/${npc.id}`}><span><strong>{npc.name}</strong><small>{npc.alias || npc.relationship}</small></span><ChevronRight /></Link>)}{!linkedNpcs.length ? <p className="reference-list__empty">No linked people.</p> : null}</div></Section>
          <Section title="Places" icon={<MapPin />}><div className="reference-list">{linkedLocations.map((location) => <Link key={location.id} to={`/world/locations/${location.id}`}><span><strong>{location.name}</strong><small>{location.district}</small></span><ChevronRight /></Link>)}{!linkedLocations.length ? <p className="reference-list__empty">No linked places.</p> : null}</div></Section>
          <Section title="Chronicle records" icon={<BookOpenText />}><div className="reference-list">{linkedSessions.map((session) => <Link key={session.id} to={`/chronicle/sessions/${session.id}`}><span><strong>Session {session.number}</strong><small>{session.title}</small></span><ChevronRight /></Link>)}{linkedQuests.map((quest) => <Link key={quest.id} to="/quests"><span><strong>{quest.title}</strong><small>{quest.status} quest</small></span><ChevronRight /></Link>)}{!linkedSessions.length && !linkedQuests.length ? <p className="reference-list__empty">No linked sessions or quests.</p> : null}</div></Section>
          <Section title="Boons" icon={<HandCoins />}><div className="reference-list">{linkedBoons.map((boon) => <Link key={boon.id} to="/coterie?tab=boons"><span><strong>{boon.severity} boon</strong><small>{boon.reason}</small></span><ChevronRight /></Link>)}{!linkedBoons.length ? <p className="reference-list__empty">No subject-linked boons.</p> : null}</div></Section>
        </aside>
      </div>
      {editing ? <CharacterEditor character={character} onClose={() => setEditing(false)} onSave={async (record) => { await actions.saveCharacter(record); setEditing(false); }} /> : null}
      {confirmArchive ? <ConfirmDialog title={`Archive this ${isGhoul ? "ghoul" : "character"}?`} description="The profile will leave the active directory while its history remains available." confirmLabel="Archive profile" danger pending={pending} onClose={() => setConfirmArchive(false)} onConfirm={async () => { if (await run(() => actions.archiveCharacter(character))) navigate("/coterie?tab=characters"); }} /> : null}
      {confirmRelease ? <ConfirmDialog title="Release this ghoul?" description={`${character.characterName} will keep their profile and history, but will become unassigned and claimable by another player.`} confirmLabel="Release ghoul" danger pending={pending} onClose={() => setConfirmRelease(false)} onConfirm={async () => { if (await run(() => actions.releaseGhoul(character))) setConfirmRelease(false); }} /> : null}
    </div>
  );
}

function BoonsView({ state, archived, view, setView, currentPlayerName, currentSubjectId, canEdit, onEdit, onArchive, onRestore, onFulfill }: { state: ChronicleState; archived: boolean; view: string; setView: (view: string) => void; currentPlayerName: string; currentSubjectId?: string; canEdit: boolean; onEdit: (boon: Boon) => void; onArchive: (boon: Boon) => void; onRestore: (boon: Boon) => void; onFulfill: (boon: Boon) => Promise<void> }) {
  const isCurrentDebtor = (boon: Boon) => boon.debtorSubjectId && currentSubjectId ? boon.debtorSubjectId === currentSubjectId : boon.debtor === currentPlayerName;
  const isCurrentCreditor = (boon: Boon) => boon.creditorSubjectId && currentSubjectId ? boon.creditorSubjectId === currentSubjectId : boon.creditor === currentPlayerName;
  const boons = state.boons.filter((boon) => Boolean(boon.archivedAt) === archived && (view === "owed-by-me" ? isCurrentDebtor(boon) : view === "owed-to-me" ? isCurrentCreditor(boon) : true));
  const active = state.boons.filter((boon) => !boon.archivedAt);
  return <div className="ledger-layout"><aside className="ledger-views"><span>Views</span><button className={view === "all" ? "active" : ""} onClick={() => setView("all")}>All coterie boons <b>{active.length}</b></button><button className={view === "owed-by-me" ? "active" : ""} onClick={() => setView("owed-by-me")}>Owed by me <b>{active.filter((b) => isCurrentDebtor(b) && b.status !== "Fulfilled").length}</b></button><button className={view === "owed-to-me" ? "active" : ""} onClick={() => setView("owed-to-me")}>Owed to me <b>{active.filter((b) => isCurrentCreditor(b) && b.status !== "Fulfilled").length}</b></button></aside><section className="ledger"><header><div><HandCoins /><span><h2>Boon ledger</h2><p>Nothing is erased; fulfilled debts become history.</p></span></div><span>{boons.length} records</span></header>{boons.map((boon) => <article className={`boon-row${boon.status === "Fulfilled" ? " boon-row--resolved" : ""}${boon.archivedAt ? " archived-record" : ""}`} key={boon.id}><div className="boon-parties"><span><small>Debtor</small><strong>{boon.debtor}</strong></span><ChevronRight /><span><small>Creditor</small><strong>{boon.creditor}</strong></span></div><div className="boon-reason"><strong>{boon.severity} boon</strong><p>{boon.reason}</p><small>{boon.date}</small></div><Status tone={boon.status === "Fulfilled" ? "green" : boon.status === "Disputed" ? "red" : "gold"}>{boon.status}</Status>{canEdit ? <span className="row-actions">{boon.archivedAt ? <button className="record-action" onClick={() => onRestore(boon)} title="Restore"><RotateCcw /></button> : <><button className="record-action" onClick={() => onEdit(boon)} title="Edit"><Pencil /></button>{boon.status !== "Fulfilled" ? <button className="record-action" onClick={() => onFulfill(boon)} title="Mark fulfilled"><Check /></button> : null}<button className="record-action record-action--danger" onClick={() => onArchive(boon)} title="Archive"><Archive /></button></>}</span> : null}</article>)}{!boons.length ? <EmptyState title="No boon records" body="Favors and debts will remain here as a permanent ledger." /> : null}</section></div>;
}

function WishlistView({ state, archived, canEdit, onEdit, onArchive, onRestore }: { state: ChronicleState; archived: boolean; canEdit: boolean; onEdit: (item: WishlistItem) => void; onArchive: (item: WishlistItem) => void; onRestore: (item: WishlistItem) => void }) {
  const items = state.wishlist.filter((item) => Boolean(item.archivedAt) === archived);
  return <div className="wishlist-list">{items.map((item) => <article className={item.archivedAt ? "archived-record" : ""} key={item.id}><Sparkles /><div><h2>{item.name}</h2><p>{item.category} · Requested by {item.requestedBy}</p></div><PriorityMark priority={item.priority} /><Status tone={item.status === "Researching" ? "amber" : "neutral"}>{item.status}</Status>{canEdit ? <span className="row-actions">{item.archivedAt ? <button className="record-action" onClick={() => onRestore(item)}><RotateCcw /></button> : <><button className="record-action" onClick={() => onEdit(item)}><Pencil /></button><button className="record-action record-action--danger" onClick={() => onArchive(item)}><Archive /></button></>}</span> : <span>{item.lead}</span>}</article>)}{!items.length ? <EmptyState title="No wishlist records" body="Shared goals, resources, and acquisition leads belong here." /> : null}</div>;
}

function InventoryEditor({ item, onClose, onSave }: { item?: InventoryItem; onClose: () => void; onSave: (item: InventoryItem) => Promise<void> }) {
  return <RecordForm title={item ? "Edit shared item" : "Add a shared item"} onClose={onClose} onSubmit={async (data) => onSave({ ...item, id: item?.id ?? crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), description: String(data.get("description") ?? "").trim(), quantity: Number(data.get("quantity")), category: String(data.get("category")), holder: String(data.get("holder") ?? "").trim(), acquisition: String(data.get("acquisition") ?? "").trim(), visibility: "shared", archivedAt: item?.archivedAt ?? null })}><Field label="Item name"><input name="name" required minLength={2} maxLength={160} defaultValue={item?.name} autoFocus /></Field><div className="form-grid"><Field label="Quantity"><input name="quantity" required type="number" min="1" max="9999" defaultValue={item?.quantity ?? 1} /></Field><Field label="Category"><input name="category" required maxLength={80} defaultValue={item?.category ?? "Tool"} /></Field></div><Field label="Current holder or location"><input name="holder" required maxLength={160} defaultValue={item?.holder} /></Field><Field label="Acquisition source"><input name="acquisition" required maxLength={160} defaultValue={item?.acquisition ?? "Added by a chronicle member"} /></Field><Field label="Description"><textarea name="description" rows={4} required maxLength={10_000} defaultValue={item?.description} /></Field><div className="visibility-notice"><Shield />Shared — all chronicle members can see this item</div></RecordForm>;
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
  return <RecordForm title={boon ? "Edit boon" : "Record a boon"} onClose={onClose} onSubmit={async (data) => { const debtor = subjects.find((item) => item.id === data.get("debtor")); const creditor = subjects.find((item) => item.id === data.get("creditor")); if (debtor?.id === creditor?.id) throw new Error("Debtor and creditor must be different subjects."); await onSave({ ...boon, id: boon?.id ?? crypto.randomUUID(), debtor: debtor?.name ?? boon?.debtor ?? "Unknown debtor", creditor: creditor?.name ?? boon?.creditor ?? "Unknown creditor", debtorSubjectId: debtor?.id ?? boon?.debtorSubjectId, creditorSubjectId: creditor?.id ?? boon?.creditorSubjectId, severity: String(data.get("severity")) as Boon["severity"], status: String(data.get("status")) as Boon["status"], reason: String(data.get("reason") ?? "").trim(), date: String(data.get("date") ?? "").trim(), relatedSession: String(data.get("session")) || undefined, visibility: "shared", archivedAt: boon?.archivedAt ?? null }); }}><div className="form-grid"><Field label="Debtor"><select name="debtor" required defaultValue={boon?.debtorSubjectId ?? subjects.find((item) => item.name === boon?.debtor)?.id}>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></Field><Field label="Creditor"><select name="creditor" required defaultValue={boon?.creditorSubjectId ?? subjects.find((item) => item.name === boon?.creditor)?.id}>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></Field></div><div className="form-grid"><Field label="Severity"><select name="severity" defaultValue={boon?.severity ?? "Minor"}><option>Trivial</option><option>Minor</option><option>Major</option><option>Life</option></select></Field><Field label="Status"><select name="status" defaultValue={boon?.status ?? "Owed"}><option>Owed</option><option>Called in</option><option>Fulfilled</option><option>Disputed</option></select></Field></div><Field label="Reason"><textarea name="reason" required rows={4} maxLength={10_000} defaultValue={boon?.reason} /></Field><div className="form-grid"><Field label="Date"><input name="date" required maxLength={100} defaultValue={boon?.date ?? new Date().toLocaleDateString()} /></Field><Field label="Related session"><select name="session" defaultValue={boon?.relatedSession ?? ""}><option value="">None</option>{state.sessions.map((session) => <option key={session.id} value={session.id}>Session {session.number} — {session.title}</option>)}</select></Field></div></RecordForm>;
}

function CharacterEditor({ character, ghoul = false, onClose, onSave }: { character?: Character; ghoul?: boolean; onClose: () => void; onSave: (character: Character) => Promise<void> }) {
  const isGhoul = ghoul || character?.characterKind === "ghoul";
  return <RecordForm title={character ? `Edit ${isGhoul ? "ghoul" : "character"}` : `Add ${isGhoul ? "ghoul" : "character"}`} onClose={onClose} onSubmit={async (data) => onSave({ ...character, id: character?.id ?? crypto.randomUUID(), characterKind: isGhoul ? "ghoul" : "player_character", characterName: String(data.get("characterName") ?? "").trim(), archetype: String(data.get("archetype") ?? "").trim(), description: String(data.get("description") ?? "").trim(), background: String(data.get("background") ?? "").trim(), knownConnections: String(data.get("knownConnections") ?? "").trim(), visibility: "shared", npcIds: character?.npcIds ?? [], locationIds: character?.locationIds ?? [], questIds: character?.questIds ?? [], sessionIds: character?.sessionIds ?? [], archivedAt: character?.archivedAt ?? null })}><Field label="Character name"><input name="characterName" required maxLength={120} defaultValue={character?.characterName} autoFocus /></Field><Field label="Clan or archetype"><input name="archetype" required maxLength={160} defaultValue={character?.archetype} /></Field><Field label="Short description"><textarea name="description" required rows={4} maxLength={5_000} defaultValue={character?.description} /></Field><Field label="Background"><textarea name="background" rows={6} maxLength={20_000} defaultValue={character?.background} /></Field><Field label="Known connections"><textarea name="knownConnections" rows={5} maxLength={20_000} defaultValue={character?.knownConnections} /></Field></RecordForm>;
}

function WishlistEditor({ item, onClose, onSave }: { item?: WishlistItem; onClose: () => void; onSave: (item: WishlistItem) => Promise<void> }) {
  return <RecordForm title={item ? "Edit wishlist entry" : "Add wishlist entry"} onClose={onClose} onSubmit={async (data) => onSave({ ...item, id: item?.id ?? crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), description: String(data.get("description") ?? "").trim(), category: String(data.get("category") ?? "").trim(), priority: String(data.get("priority")) as WishlistItem["priority"], requestedBy: String(data.get("requestedBy") ?? "").trim(), status: String(data.get("status")) as WishlistItem["status"], lead: String(data.get("lead") ?? "").trim(), visibility: "shared", archivedAt: item?.archivedAt ?? null })}><Field label="Name"><input name="name" required maxLength={160} defaultValue={item?.name} autoFocus /></Field><Field label="Description"><textarea name="description" rows={4} maxLength={10_000} defaultValue={item?.description} /></Field><div className="form-grid"><Field label="Category"><input name="category" required maxLength={80} defaultValue={item?.category} /></Field><Field label="Requested by"><input name="requestedBy" required maxLength={100} defaultValue={item?.requestedBy ?? "Coterie"} /></Field></div><div className="form-grid"><Field label="Priority"><select name="priority" defaultValue={item?.priority ?? "normal"}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></Field><Field label="Status"><select name="status" defaultValue={item?.status ?? "Wanted"}><option>Wanted</option><option>Researching</option><option>Acquired</option><option>Unavailable</option></select></Field></div><Field label="Acquisition lead"><input name="lead" maxLength={200} defaultValue={item?.lead} /></Field></RecordForm>;
}

function RecordForm({ title, onClose, onSubmit, children }: { title: string; onClose: () => void; onSubmit: (data: FormData) => Promise<void>; children: ReactNode }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); setError(null); try { await onSubmit(new FormData(event.currentTarget)); } catch (submitError) { setError(submitError instanceof Error ? submitError.message : "The record could not be saved."); } finally { setPending(false); } };
  return <Dialog title={title} description="Changes are checked against the latest saved version before they are written." onClose={onClose} wide><form className="form-stack" onSubmit={submit}>{children}{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button variant="secondary" type="button" onClick={onClose} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save record"}</Button></div></form></Dialog>;
}

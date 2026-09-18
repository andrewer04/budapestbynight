import { useDeferredValue, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Archive, ArrowLeft, BookOpenText, Check, ChevronRight, HandCoins, MapPin, PackageOpen, Pencil, Plus, RotateCcw, Search, Shield, Sparkles, UserMinus, UserPlus, UserRound, UsersRound } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { MembershipRole } from "../lib/database.types";
import type { Boon, Character, ChronicleState, InventoryItem, WishlistItem } from "../types";
import { SafeMarkdown } from "../utils/SafeMarkdown";
import { Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, InlineNotice, PageHeading, PriorityMark, Section, Status, VisibilityBadge } from "../components/ui";
import { localeTag, t } from "../lib/i18n";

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
  const showArchived = params.get("archived") === "1";
  const [editor, setEditor] = useState<{ kind: CoterieTab | "ghoul"; record?: InventoryItem | Boon | Character | WishlistItem } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<Character | null>(null);
  const [pendingGhoulId, setPendingGhoulId] = useState<string | null>(null);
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
      if (target.kind === "character") await actions.restoreCharacter(target.record);
      if (target.kind === "wishlist") await actions.restoreWishlist(target.record);
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : t("The record could not be restored."));
    }
  };

  const archive = async (target: ArchiveTarget) => {
    if (target.kind === "inventory") await actions.archiveInventory(target.record);
    if (target.kind === "boon") await actions.archiveBoon(target.record);
    if (target.kind === "character") await actions.archiveCharacter(target.record);
    if (target.kind === "wishlist") await actions.archiveWishlist(target.record);
  };

  const runGhoulAction = async (id: string, operation: () => Promise<void>) => {
    setError(null);
    setPendingGhoulId(id);
    try { await operation(); } catch (operationError) { setError(operationError instanceof Error ? operationError.message : t("The ghoul could not be updated.")); } finally { setPendingGhoulId(null); }
  };

  const labels: Record<CoterieTab, string> = { inventory: t("item"), characters: t("character"), boons: t("boon"), wishlist: t("wish") };

  return (
    <div className="page">
      <PageHeading title={t("Coterie")} intro={t("What we share, what we owe, and what we are building together.")} actions={canEdit ? <Button onClick={() => setEditor({ kind: tab })}><Plus />{t("Add")} {labels[tab]}</Button> : undefined} />
      {params.has("record") ? <Button variant="secondary" onClick={() => { const next = new URLSearchParams(params); next.delete("record"); setParams(next); }}>{t("Show all records")}</Button> : null}
      {!canEdit ? <InlineNotice tone="warning">{t("Your role currently has read-only access to shared coterie records.")}</InlineNotice> : null}
      {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
      <div className="subnav" aria-label={t("Coterie sections")}>
        <button className={`subnav__item${tab === "inventory" ? " subnav__item--active" : ""}`} onClick={() => setTab("inventory")}>{t("Shared inventory")}</button>
        <button className={`subnav__item${tab === "characters" ? " subnav__item--active" : ""}`} onClick={() => setTab("characters")}>{t("Characters")}</button>
        <button className={`subnav__item${tab === "boons" ? " subnav__item--active" : ""}`} onClick={() => setTab("boons")}>{t("Boons")}</button>
        <button className={`subnav__item${tab === "wishlist" ? " subnav__item--active" : ""}`} onClick={() => setTab("wishlist")}>{t("Wishlist")}</button>
        <button className={`subnav__item${showArchived ? " subnav__item--active" : ""}`} onClick={toggleArchived}>{showArchived ? t("Active records") : t("Archived")}</button>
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
      {archiveTarget ? <ConfirmDialog title={`${t("Archive this")} ${t(archiveTarget.kind)}?`} description={t("It will leave the active view but remain available for historical search and restoration.")} confirmLabel={t("Archive record")} danger onClose={() => setArchiveTarget(null)} onConfirm={() => archive(archiveTarget)} /> : null}
      {releaseTarget ? <ConfirmDialog title={t("Release this ghoul?")} description={`${releaseTarget.characterName} — ${t("This ghoul will become unassigned and claimable by another player.")}`} confirmLabel={t("Release ghoul")} danger onClose={() => setReleaseTarget(null)} onConfirm={() => actions.releaseGhoul(releaseTarget)} /> : null}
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

function CharactersView({ state, archived, canEdit, currentProfileId, currentRole, primaryCharacterId, pendingGhoulId, onAddGhoul, onClaim, onRelease, onEdit, onArchive, onRestore }: { state: ChronicleState; archived: boolean; canEdit: boolean; currentProfileId?: string; currentRole?: MembershipRole; primaryCharacterId?: string; pendingGhoulId: string | null; onAddGhoul: () => void; onClaim: (item: Character) => void; onRelease: (item: Character) => void; onEdit: (item: Character) => void; onArchive: (item: Character) => void; onRestore: (item: Character) => void }) {
  const characterNames = new Map(state.characters.map((character) => [character.id, character.characterName]));
  const regularCharacters = state.characters.filter((item) => (item.characterKind ?? "player_character") === "player_character" && Boolean(item.archivedAt) === archived);
  const ghouls = state.characters.filter((item) => item.characterKind === "ghoul" && Boolean(item.archivedAt) === archived);
  const isPlayer = currentRole === "player" && Boolean(currentProfileId && primaryCharacterId);
  const isStaff = currentRole === "storyteller" || currentRole === "administrator";

  return <div className="character-directory">
    <section aria-labelledby="player-characters-title">
      <div className="section-heading"><div><h2 id="player-characters-title">{t("Player characters")}</h2><p>{t("Invitation-assigned identities and the public coterie directory.")}</p></div></div>
      <div className="character-grid">{regularCharacters.map((character) => <CharacterCard key={character.id} character={character} canEdit={canEdit} onEdit={onEdit} onArchive={onArchive} onRestore={onRestore} />)}{!regularCharacters.length ? <EmptyState title={t("No characters in this view")} body={t("Player character profiles and their known connections live here.")} /> : null}</div>
    </section>
    <section className="ghoul-section" aria-labelledby="ghouls-title">
      <div className="section-heading"><div><h2 id="ghouls-title"><UsersRound />{t("Ghouls")}</h2><p>{t("Retainers played by a member while their invitation character remains primary.")}</p></div>{isPlayer && !archived ? <Button variant="secondary" onClick={onAddGhoul}><Plus />{t("Add ghoul")}</Button> : null}</div>
      <div className="character-grid character-grid--ghouls">{ghouls.map((ghoul) => {
        const isOwner = Boolean(currentProfileId && ghoul.profileId === currentProfileId);
        const mayEdit = isOwner || isStaff;
        const mayClaim = isPlayer && !ghoul.profileId && !ghoul.ghoulMasterCharacterId && !ghoul.archivedAt;
        const masterName = ghoul.ghoulMasterCharacterId ? characterNames.get(ghoul.ghoulMasterCharacterId) : undefined;
        return <article className={`character-card character-card--ghoul${ghoul.archivedAt ? " archived-record" : ""}`} key={ghoul.id}>
          <Link className="character-card__link" to={`/coterie/characters/${ghoul.id}`} aria-label={`${t("View profile for")} ${ghoul.characterName}`}>
            <div className="character-monogram"><UsersRound /></div>
            <div><span>{ghoul.playerDisplayName ? <>{t("Played by")} {ghoul.playerDisplayName}</> : t("Unassigned ghoul")}</span><h2>{ghoul.characterName}</h2><p>{masterName ? <>{t("Ghoul of")} {masterName}</> : t("No master assigned")}</p><small>{ghoul.description}</small><span className="character-card__open">{t("View profile")} <ChevronRight /></span></div>
          </Link>
          <div className="record-actions">
            {mayClaim ? <button className="record-action" disabled={pendingGhoulId === ghoul.id} onClick={() => onClaim(ghoul)}><UserPlus />{pendingGhoulId === ghoul.id ? t("Claiming…") : t("Claim ghoul")}</button> : null}
            {ghoul.archivedAt && mayEdit ? <button className="record-action" onClick={() => onRestore(ghoul)}><RotateCcw />{t("Restore")}</button> : null}
            {!ghoul.archivedAt && mayEdit ? <><button className="record-action" onClick={() => onEdit(ghoul)}><Pencil />{t("Edit")}</button><button className="record-action record-action--danger" onClick={() => onArchive(ghoul)}><Archive />{t("Archive")}</button></> : null}
            {!ghoul.archivedAt && isOwner ? <button className="record-action record-action--danger" disabled={pendingGhoulId === ghoul.id} onClick={() => onRelease(ghoul)}><UserMinus />{t("Release")}</button> : null}
          </div>
        </article>;
      })}{!ghouls.length ? <EmptyState title={archived ? t("No archived ghouls") : t("No ghouls yet")} body={archived ? t("Archived ghoul profiles will appear here.") : t("Players can create a ghoul or claim an unassigned one.")} /> : null}</div>
    </section>
  </div>;
}

function CharacterCard({ character, canEdit, onEdit, onArchive, onRestore }: { character: Character; canEdit: boolean; onEdit: (item: Character) => void; onArchive: (item: Character) => void; onRestore: (item: Character) => void }) {
  return <article className={`character-card${character.archivedAt ? " archived-record" : ""}`}><Link className="character-card__link" to={`/coterie/characters/${character.id}`} aria-label={`${t("View profile for")} ${character.characterName}`}><div className="character-monogram">{characterInitials(character.characterName)}</div><div><span>{character.playerDisplayName ? <>{t("Played by")} {character.playerDisplayName}</> : t("Unassigned")}</span><h2>{character.characterName}</h2><p>{character.archetype}</p><small>{character.description}</small><span className="character-card__open">{t("View profile")} <ChevronRight /></span></div></Link>{canEdit ? <div className="record-actions">{character.archivedAt ? <button className="record-action" onClick={() => onRestore(character)}><RotateCcw />{t("Restore")}</button> : <><button className="record-action" onClick={() => onEdit(character)}><Pencil />{t("Edit")}</button><button className="record-action record-action--danger" onClick={() => onArchive(character)}><Archive />{t("Archive")}</button></>}</div> : null}</article>;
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

  if (!character) return <div className="page"><ErrorState title={t("Character not found")} message={t("This profile is not visible in your current chronicle.")} onRetry={() => navigate("/coterie?tab=characters")} /></div>;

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
      setError(operationError instanceof Error ? operationError.message : t("The character could not be updated."));
      return false;
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="page page--detail">
      <Link className="back-link" to="/coterie?tab=characters"><ArrowLeft />{t("Back to characters")}</Link>
      {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
      <div className={`character-detail${character.archivedAt ? " archived-record" : ""}`}>
        <div className="character-detail__portrait">
          {character.portraitUrl ? <img src={character.portraitUrl} alt={`${t("Portrait of")} ${character.characterName}`} /> : <div className="character-detail__monogram" aria-label={`${character.characterName} ${t("portrait placeholder")}`}>{isGhoul ? <UsersRound /> : characterInitials(character.characterName)}</div>}
        </div>
        <div className="character-detail__main">
          <header>
            <div><span>{isGhoul ? t("Ghoul profile") : t("Player character")}</span><h1>{character.characterName}</h1><p>{character.archetype || t("No clan or archetype recorded")}</p></div>
            <div className="detail-hero__actions">
              <Status tone={character.archivedAt ? "neutral" : "gold"}>{character.archivedAt ? t("Archived profile") : isGhoul ? t("Ghoul") : t("Coterie member")}</Status>
              <VisibilityBadge visibility={character.visibility ?? "shared"} compact />
            </div>
          </header>
          <div className="character-detail__facts">
            <div><small>{t("Player")}</small><strong>{character.playerDisplayName ?? t("Unassigned")}</strong></div>
            {isGhoul ? <div><small>{t("Master")}</small><strong>{master?.characterName ?? t("No master assigned")}</strong></div> : null}
          </div>
          <section className="prose-section"><h2>{t("Profile")}</h2>{character.description ? <SafeMarkdown source={character.description} /> : <p className="muted-copy">{t("No short description has been recorded.")}</p>}</section>
          <section className="prose-section"><h2>{t("Background")}</h2>{character.background ? <SafeMarkdown source={character.background} /> : <p className="muted-copy">{t("No background story has been recorded.")}</p>}</section>
          <section className="prose-section"><h2>{t("Known connections")}</h2>{character.knownConnections ? <SafeMarkdown source={character.knownConnections} /> : <p className="muted-copy">{t("No known connections have been recorded.")}</p>}</section>
        </div>
        <aside className="character-detail__aside">
          <Section title={t("Profile actions")} icon={isGhoul ? <UsersRound /> : <UserRound />}>
            <div className="character-detail__actions">
              {mayClaim ? <button className="record-action" disabled={pending} onClick={() => void run(() => actions.claimGhoul(character))}><UserPlus />{pending ? t("Claiming…") : t("Claim ghoul")}</button> : null}
              {character.archivedAt && mayEdit ? <button className="record-action" disabled={pending} onClick={() => void run(() => actions.restoreCharacter(character))}><RotateCcw />{t("Restore")}</button> : null}
              {!character.archivedAt && mayEdit ? <><button className="record-action" disabled={pending} onClick={() => setEditing(true)}><Pencil />{t("Edit")}</button><button className="record-action record-action--danger" disabled={pending} onClick={() => setConfirmArchive(true)}><Archive />{t("Archive")}</button></> : null}
              {mayRelease ? <button className="record-action record-action--danger" disabled={pending} onClick={() => setConfirmRelease(true)}><UserMinus />{t("Release")}</button> : null}
              {!mayClaim && !mayEdit && !mayRelease ? <p className="muted-copy">{t("This profile is available in read-only mode.")}</p> : null}
            </div>
          </Section>
          <Section title={t("People")} icon={<UserRound />}><div className="reference-list">{linkedNpcs.map((npc) => <Link key={npc.id} to={`/world/npcs/${npc.id}`}><span><strong>{npc.name}</strong><small>{npc.alias || npc.relationship}</small></span><ChevronRight /></Link>)}{!linkedNpcs.length ? <p className="reference-list__empty">{t("No linked people.")}</p> : null}</div></Section>
          <Section title={t("Places")} icon={<MapPin />}><div className="reference-list">{linkedLocations.map((location) => <Link key={location.id} to={`/world/locations/${location.id}`}><span><strong>{location.name}</strong><small>{location.district}</small></span><ChevronRight /></Link>)}{!linkedLocations.length ? <p className="reference-list__empty">{t("No linked places.")}</p> : null}</div></Section>
          <Section title={t("Chronicle records")} icon={<BookOpenText />}><div className="reference-list">{linkedSessions.map((session) => <Link key={session.id} to={`/chronicle/sessions/${session.id}`}><span><strong>{t("Session")} {session.number}</strong><small>{session.title}</small></span><ChevronRight /></Link>)}{linkedQuests.map((quest) => <Link key={quest.id} to="/quests"><span><strong>{quest.title}</strong><small>{t(quest.status)} {"quest"}</small></span><ChevronRight /></Link>)}{!linkedSessions.length && !linkedQuests.length ? <p className="reference-list__empty">{t("No linked sessions or quests.")}</p> : null}</div></Section>
          <Section title={t("Boons")} icon={<HandCoins />}><div className="reference-list">{linkedBoons.map((boon) => <Link key={boon.id} to="/coterie?tab=boons"><span><strong>{t(boon.severity)} {t("boon")}</strong><small>{boon.reason}</small></span><ChevronRight /></Link>)}{!linkedBoons.length ? <p className="reference-list__empty">{t("No subject-linked boons.")}</p> : null}</div></Section>
        </aside>
      </div>
      {editing ? <CharacterEditor character={character} onClose={() => setEditing(false)} onSave={async (record) => { await actions.saveCharacter(record); setEditing(false); }} /> : null}
      {confirmArchive ? <ConfirmDialog title={isGhoul ? t("Archive this ghoul?") : t("Archive this character?")} description={t("The profile will leave the active directory while its history remains available.")} confirmLabel={t("Archive profile")} danger onClose={() => setConfirmArchive(false)} onConfirm={async () => { await actions.archiveCharacter(character); navigate("/coterie?tab=characters"); }} /> : null}
      {confirmRelease ? <ConfirmDialog title={t("Release this ghoul?")} description={t("{name} will keep their profile and history, but will become unassigned and claimable by another player.", { name: character.characterName })} confirmLabel={t("Release ghoul")} danger onClose={() => setConfirmRelease(false)} onConfirm={() => actions.releaseGhoul(character)} /> : null}
    </div>
  );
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

function CharacterEditor({ character, ghoul = false, onClose, onSave }: { character?: Character; ghoul?: boolean; onClose: () => void; onSave: (character: Character) => Promise<void> }) {
  const isGhoul = ghoul || character?.characterKind === "ghoul";
  return <RecordForm title={character ? (isGhoul ? t("Edit ghoul") : t("Edit character")) : (isGhoul ? t("Add ghoul") : t("Add character"))} onClose={onClose} onSubmit={async (data) => onSave({ ...character, id: character?.id ?? crypto.randomUUID(), characterKind: isGhoul ? "ghoul" : "player_character", characterName: String(data.get("characterName") ?? "").trim(), archetype: String(data.get("archetype") ?? "").trim(), description: String(data.get("description") ?? "").trim(), background: String(data.get("background") ?? "").trim(), knownConnections: String(data.get("knownConnections") ?? "").trim(), visibility: "shared", npcIds: character?.npcIds ?? [], locationIds: character?.locationIds ?? [], questIds: character?.questIds ?? [], sessionIds: character?.sessionIds ?? [], archivedAt: character?.archivedAt ?? null })}><Field label={t("Character name")}><input name="characterName" required maxLength={120} defaultValue={character?.characterName} autoFocus /></Field><Field label={t("Clan or archetype")}><input name="archetype" required maxLength={160} defaultValue={character?.archetype} /></Field><Field label={t("Short description")}><textarea name="description" required rows={4} maxLength={5_000} defaultValue={character?.description} /></Field><Field label={t("Background")}><textarea name="background" rows={6} maxLength={20_000} defaultValue={character?.background} /></Field><Field label={t("Known connections")}><textarea name="knownConnections" rows={5} maxLength={20_000} defaultValue={character?.knownConnections} /></Field></RecordForm>;
}

function WishlistEditor({ item, onClose, onSave }: { item?: WishlistItem; onClose: () => void; onSave: (item: WishlistItem) => Promise<void> }) {
  return <RecordForm title={item ? t("Edit wishlist entry") : t("Add wishlist entry")} onClose={onClose} onSubmit={async (data) => onSave({ ...item, id: item?.id ?? crypto.randomUUID(), name: String(data.get("name") ?? "").trim(), description: String(data.get("description") ?? "").trim(), category: String(data.get("category") ?? "").trim(), priority: String(data.get("priority")) as WishlistItem["priority"], requestedBy: String(data.get("requestedBy") ?? "").trim(), status: String(data.get("status")) as WishlistItem["status"], lead: String(data.get("lead") ?? "").trim(), visibility: "shared", archivedAt: item?.archivedAt ?? null })}><Field label={t("Name")}><input name="name" required maxLength={160} defaultValue={item?.name} autoFocus /></Field><Field label={t("Description")}><textarea name="description" rows={4} maxLength={10_000} defaultValue={item?.description} /></Field><div className="form-grid"><Field label={t("Category")}><input name="category" required maxLength={80} defaultValue={item?.category} /></Field><Field label={t("Requested by")}><input name="requestedBy" required maxLength={100} defaultValue={item?.requestedBy ?? "Coterie"} /></Field></div><div className="form-grid"><Field label={t("Priority")}><select name="priority" defaultValue={item?.priority ?? "normal"}><option value="low">{t("Low")}</option><option value="normal">{t("Normal")}</option><option value="high">{t("High")}</option><option value="urgent">{t("Urgent")}</option></select></Field><Field label={t("Status")}><select name="status" defaultValue={item?.status ?? "Wanted"}><option value="Wanted">{t("Wanted")}</option><option value="Researching">{t("Researching")}</option><option value="Acquired">{t("Acquired")}</option><option value="Unavailable">{t("Unavailable")}</option></select></Field></div><Field label={t("Acquisition lead")}><input name="lead" maxLength={200} defaultValue={item?.lead} /></Field></RecordForm>;
}

function RecordForm({ title, onClose, onSubmit, children }: { title: string; onClose: () => void; onSubmit: (data: FormData) => Promise<void>; children: ReactNode }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); setError(null); try { await onSubmit(new FormData(event.currentTarget)); } catch (submitError) { setError(submitError instanceof Error ? submitError.message : t("The record could not be saved.")); } finally { setPending(false); } };
  return <Dialog title={title} description={t("Changes are checked against the latest saved version before they are written.")} onClose={onClose} wide busy={pending}><form className="form-stack" onSubmit={submit}>{children}{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button variant="secondary" type="button" onClick={onClose} disabled={pending}>{t("Cancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save record")}</Button></div></form></Dialog>;
}

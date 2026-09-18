import { useEffect, useState, type ReactNode } from "react";
import { Archive, ArrowLeft, BookOpenText, ChevronRight, HandCoins, MapPin, Pencil, Plus, RotateCcw, UserMinus, UserPlus, UserRound, UsersRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { MembershipRole } from "../lib/database.types";
import type { Character, ChronicleState } from "../types";
import { SafeMarkdown } from "../utils/SafeMarkdown";
import { Button, ConfirmDialog, EmptyState, ErrorState, Field, InlineNotice, Section, Status, VisibilityBadge } from "../components/ui";
import { RecordForm } from "../components/RecordForm";
import { t } from "../lib/i18n";

export interface CharacterActions {
  saveCharacter: (character: Character) => Promise<void>;
  createGhoul: (character: Character) => Promise<void>;
  claimGhoul: (character: Character) => Promise<void>;
  releaseGhoul: (character: Character) => Promise<void>;
  archiveCharacter: (character: Character) => Promise<void>;
  restoreCharacter: (character: Character) => Promise<void>;
}

export type CharacterPageProps = { state: ChronicleState; actions: CharacterActions; currentProfileId?: string; currentRole?: MembershipRole; primaryCharacterId?: string; canEdit?: boolean };

export function CharactersDirectory({ state, actions, currentProfileId, currentRole, primaryCharacterId, canEdit = true, archived, renderHeader }: CharacterPageProps & { archived: boolean; renderHeader: (onAdd: () => void) => ReactNode }) {
  const [editor, setEditor] = useState<Character | "new" | "ghoul" | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Character | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<Character | null>(null);
  const [pendingGhoulId, setPendingGhoulId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (record: Character, operation: () => Promise<void>) => {
    setError(null);
    setPendingGhoulId(record.id);
    try { await operation(); } catch (error) { setError(error instanceof Error ? error.message : t("The character could not be updated.")); } finally { setPendingGhoulId(null); }
  };
  return <>
    {renderHeader(() => setEditor("new"))}
    {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
    <CharactersView state={state} archived={archived} canEdit={canEdit} currentProfileId={currentProfileId} currentRole={currentRole} primaryCharacterId={primaryCharacterId} pendingGhoulId={pendingGhoulId} onAddGhoul={() => setEditor("ghoul")} onClaim={(record) => void run(record, () => actions.claimGhoul(record))} onRelease={setReleaseTarget} onEdit={setEditor} onArchive={setArchiveTarget} onRestore={(record) => void run(record, () => actions.restoreCharacter(record))} />
    {editor ? <CharacterEditor character={typeof editor === "string" ? undefined : editor} ghoul={editor === "ghoul"} onClose={() => setEditor(null)} onSave={async (record) => { if (editor === "ghoul") await actions.createGhoul(record); else await actions.saveCharacter(record); setEditor(null); }} /> : null}
    {archiveTarget ? <ConfirmDialog title={t("Archive this character?")} description={t("It will leave the active view but remain available for historical search and restoration.")} confirmLabel={t("Archive record")} danger onClose={() => setArchiveTarget(null)} onConfirm={() => actions.archiveCharacter(archiveTarget)} /> : null}
    {releaseTarget ? <ConfirmDialog title={t("Release this ghoul?")} description={releaseTarget.characterName + " — " + t("This ghoul will become unassigned and claimable by another player.")} confirmLabel={t("Release ghoul")} danger onClose={() => setReleaseTarget(null)} onConfirm={() => actions.releaseGhoul(releaseTarget)} /> : null}
  </>;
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
          <Link className="character-card__link" to={`/world/characters/${ghoul.id}`} aria-label={`${t("View profile for")} ${ghoul.characterName}`}>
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
  return <article className={`character-card${character.archivedAt ? " archived-record" : ""}`}><Link className="character-card__link" to={`/world/characters/${character.id}`} aria-label={`${t("View profile for")} ${character.characterName}`}><div className="character-monogram">{characterInitials(character.characterName)}</div><div><span>{character.playerDisplayName ? <>{t("Played by")} {character.playerDisplayName}</> : t("Unassigned")}</span><h2>{character.characterName}</h2><p>{character.archetype}</p><small>{character.description}</small><span className="character-card__open">{t("View profile")} <ChevronRight /></span></div></Link>{canEdit ? <div className="record-actions">{character.archivedAt ? <button className="record-action" onClick={() => onRestore(character)}><RotateCcw />{t("Restore")}</button> : <><button className="record-action" onClick={() => onEdit(character)}><Pencil />{t("Edit")}</button><button className="record-action record-action--danger" onClick={() => onArchive(character)}><Archive />{t("Archive")}</button></>}</div> : null}</article>;
}

function characterInitials(name: string): string {
  return name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2);
}

export function CharacterDetail({ characterId, state, actions, currentProfileId, currentRole, primaryCharacterId, canEdit }: CharacterPageProps & { characterId: string; canEdit: boolean }) {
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

  if (!character) return <div className="page"><ErrorState title={t("Character not found")} message={t("This profile is not visible in your current chronicle.")} onRetry={() => navigate("/world?tab=characters")} /></div>;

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
      <Link className="back-link" to="/world?tab=characters"><ArrowLeft />{t("Back to characters")}</Link>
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
      {confirmArchive ? <ConfirmDialog title={isGhoul ? t("Archive this ghoul?") : t("Archive this character?")} description={t("The profile will leave the active directory while its history remains available.")} confirmLabel={t("Archive profile")} danger onClose={() => setConfirmArchive(false)} onConfirm={async () => { await actions.archiveCharacter(character); navigate("/world?tab=characters"); }} /> : null}
      {confirmRelease ? <ConfirmDialog title={t("Release this ghoul?")} description={t("{name} will keep their profile and history, but will become unassigned and claimable by another player.", { name: character.characterName })} confirmLabel={t("Release ghoul")} danger onClose={() => setConfirmRelease(false)} onConfirm={() => actions.releaseGhoul(character)} /> : null}
    </div>
  );
}

function CharacterEditor({ character, ghoul = false, onClose, onSave }: { character?: Character; ghoul?: boolean; onClose: () => void; onSave: (character: Character) => Promise<void> }) {
  const isGhoul = ghoul || character?.characterKind === "ghoul";
  return <RecordForm title={character ? (isGhoul ? t("Edit ghoul") : t("Edit character")) : (isGhoul ? t("Add ghoul") : t("Add character"))} onClose={onClose} onSubmit={async (data) => onSave({ ...character, id: character?.id ?? crypto.randomUUID(), characterKind: isGhoul ? "ghoul" : "player_character", characterName: String(data.get("characterName") ?? "").trim(), archetype: String(data.get("archetype") ?? "").trim(), description: String(data.get("description") ?? "").trim(), background: String(data.get("background") ?? "").trim(), knownConnections: String(data.get("knownConnections") ?? "").trim(), visibility: "shared", npcIds: character?.npcIds ?? [], locationIds: character?.locationIds ?? [], questIds: character?.questIds ?? [], sessionIds: character?.sessionIds ?? [], archivedAt: character?.archivedAt ?? null })}><Field label={t("Character name")}><input name="characterName" required maxLength={120} defaultValue={character?.characterName} autoFocus /></Field><Field label={t("Clan or archetype")}><input name="archetype" required maxLength={160} defaultValue={character?.archetype} /></Field><Field label={t("Short description")}><textarea name="description" required rows={4} maxLength={5_000} defaultValue={character?.description} /></Field><Field label={t("Background")}><textarea name="background" rows={6} maxLength={20_000} defaultValue={character?.background} /></Field><Field label={t("Known connections")}><textarea name="knownConnections" rows={5} maxLength={20_000} defaultValue={character?.knownConnections} /></Field></RecordForm>;
}


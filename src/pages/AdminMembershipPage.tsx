import { useState, type FormEvent } from "react";
import { Mail, RefreshCw, ShieldCheck, UserMinus, UserPlus, UsersRound } from "lucide-react";
import type { MembershipRole } from "../lib/database.types";
import type { Membership } from "../lib/models";
import type { Character } from "../types";
import type { Invitation } from "../services/membershipService";
import { Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, InlineNotice, PageHeading, Status } from "../components/ui";

export interface MembershipAdminActions {
  invite: (email: string, role: MembershipRole, characterId: string | null) => Promise<void>;
  resend: (invitation: Invitation) => Promise<void>;
  revoke: (membership: Membership) => Promise<void>;
  setRole: (membership: Membership, role: MembershipRole, characterId?: string | null) => Promise<void>;
  retry: () => void;
}

export function AdminMembershipPage({ memberships, invitations, characters, actions, loading, error, currentProfileId }: {
  memberships: Membership[];
  invitations: Invitation[];
  characters: Character[];
  actions: MembershipAdminActions;
  loading: boolean;
  error?: string | null;
  currentProfileId: string;
}) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<Membership | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [playerRoleTarget, setPlayerRoleTarget] = useState<Membership | null>(null);
  const currentMemberships = memberships.filter((membership) => membership.status !== "revoked");
  const reservedCharacterIds = new Set(invitations.filter((invitation) => invitation.status === "pending").map((invitation) => invitation.characterId).filter(Boolean));
  const availableCharacters = characters.filter((character) => (character.characterKind ?? "player_character") === "player_character" && character.visibility === "shared" && !character.archivedAt && !character.profileId && !reservedCharacterIds.has(character.id));
  const characterNames = new Map(characters.map((character) => [character.id, character.characterName]));

  const run = async (id: string, operation: () => Promise<void>) => {
    setPendingId(id);
    setMutationError(null);
    try { await operation(); } catch (operationError) { setMutationError(operationError instanceof Error ? operationError.message : "The membership action could not be completed."); } finally { setPendingId(null); }
  };

  if (error && !memberships.length && !loading) return <div className="page"><ErrorState title="Memberships could not be loaded" message={error} onRetry={actions.retry} /></div>;

  return (
    <div className="page page--admin">
      <PageHeading title="Chronicle members" intro="Invite players and manage access. Storyteller authorization exists, while Storyteller screens remain deferred." actions={<Button onClick={() => setInviteOpen(true)}><UserPlus />Invite member</Button>} />
      <InlineNotice tone="warning">Administrator access manages membership only. It does not grant Storyteller access to another player's private records.</InlineNotice>
      {mutationError || error ? <InlineNotice tone="danger">{mutationError ?? error}</InlineNotice> : null}
      <div className="admin-grid">
        <section className="admin-panel" aria-labelledby="active-members-title">
          <header><div><UsersRound /><span><h2 id="active-members-title">Active membership</h2><p>{loading ? "Refreshing…" : `${currentMemberships.length} members`}</p></span></div><Button variant="ghost" onClick={actions.retry}><RefreshCw />Refresh</Button></header>
          <div className="member-list">
            {currentMemberships.map((membership) => {
              const isSelf = membership.profileId === currentProfileId;
              return <article key={membership.id}><span className="member-avatar">{initials(membership.profile?.displayName ?? "Member")}</span><div><strong>{membership.profile?.displayName ?? "Pending profile"}</strong><span>{membership.primaryCharacterId ? characterNames.get(membership.primaryCharacterId) ?? "Unavailable character" : "No primary character"}</span><small>{membership.status}</small></div><label className="compact-select"><span className="sr-only">Role for {membership.profile?.displayName}</span><select value={membership.role} disabled={pendingId === membership.id || membership.status === "revoked"} onChange={(event) => { const role = event.target.value as MembershipRole; if (role === "player" && membership.role !== "player") setPlayerRoleTarget(membership); else void run(membership.id, () => actions.setRole(membership, role)); }}><option value="player">Player</option><option value="storyteller">Storyteller</option><option value="administrator">Administrator</option></select></label><Status tone={membership.status === "active" ? "green" : "amber"}>{membership.role}</Status><button className="record-action record-action--danger" disabled={isSelf || pendingId === membership.id} title={isSelf ? "Another administrator must revoke your membership" : "Revoke membership"} onClick={() => setRevokeTarget(membership)}><UserMinus />Revoke</button></article>;
            })}
            {!currentMemberships.length && !loading ? <EmptyState title="No members found" body="Invite a member or verify the administrator bootstrap." /> : null}
          </div>
        </section>
        <section className="admin-panel" aria-labelledby="pending-invites-title">
          <header><div><Mail /><span><h2 id="pending-invites-title">Invitations</h2><p>{invitations.filter((invitation) => invitation.status === "pending").length} pending</p></span></div></header>
          <div className="invitation-list">{invitations.map((invitation) => <article key={invitation.id}><div><strong>{invitation.email}</strong><span>{invitation.role}{invitation.characterId ? ` · ${characterNames.get(invitation.characterId) ?? "Unavailable character"}` : ""} · {invitation.status}</span><small>Last sent {new Date(invitation.lastSentAt).toLocaleString()}</small></div><Status tone={invitation.status === "accepted" ? "green" : invitation.status === "revoked" ? "red" : "amber"}>{invitation.status}</Status>{invitation.status === "pending" ? <Button variant="secondary" disabled={pendingId === invitation.id} onClick={() => run(invitation.id, () => actions.resend(invitation))}><RefreshCw />Resend</Button> : null}</article>)}{!invitations.length ? <EmptyState title="No invitations" body="New and resent magic-link invitations will be listed here." /> : null}</div>
        </section>
      </div>
      {inviteOpen ? <InviteDialog characters={availableCharacters} onClose={() => setInviteOpen(false)} onInvite={async (email, role, characterId) => { await actions.invite(email, role, characterId); setInviteOpen(false); }} /> : null}
      {playerRoleTarget ? <CharacterSelectionDialog title="Choose the player's primary character" characters={availableCharacters} onClose={() => setPlayerRoleTarget(null)} onConfirm={async (characterId) => { await run(playerRoleTarget.id, () => actions.setRole(playerRoleTarget, "player", characterId)); setPlayerRoleTarget(null); }} /> : null}
      {revokeTarget ? <ConfirmDialog title="Revoke this membership?" description={`${revokeTarget.profile?.displayName ?? "This member"} will immediately lose access to the chronicle. Historical records they created remain intact.`} confirmLabel="Revoke access" danger onClose={() => setRevokeTarget(null)} onConfirm={async () => { await actions.revoke(revokeTarget); setRevokeTarget(null); }} /> : null}
    </div>
  );
}

function InviteDialog({ characters, onClose, onInvite }: { characters: Character[]; onClose: () => void; onInvite: (email: string, role: MembershipRole, characterId: string | null) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<MembershipRole>("player");
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); const characterId = role === "player" ? String(data.get("characterId") ?? "") : null; setPending(true); setError(null); try { await onInvite(String(data.get("email") ?? "").trim(), role, characterId); } catch (inviteError) { setError(inviteError instanceof Error ? inviteError.message : "The invitation could not be sent."); } finally { setPending(false); } };
  return <Dialog title="Invite a chronicle member" description="The protected Edge Function verifies your administrator membership before sending the magic link." onClose={onClose}><form className="form-stack" onSubmit={submit}><Field label="Email address"><input name="email" type="email" required autoFocus autoComplete="email" maxLength={254} /></Field><Field label="Role"><select name="role" value={role} onChange={(event) => setRole(event.target.value as MembershipRole)}><option value="player">Player</option><option value="storyteller">Storyteller</option><option value="administrator">Administrator</option></select></Field>{role === "player" ? <Field label="Character"><select name="characterId" required defaultValue=""><option value="" disabled>Choose a character</option>{characters.map((character) => <option key={character.id} value={character.id}>{character.characterName}</option>)}</select></Field> : null}{role === "player" && !characters.length ? <InlineNotice tone="warning">Create or release a character before inviting another player.</InlineNotice> : null}<div className="visibility-notice"><ShieldCheck />Roles are enforced by RLS, not by hidden navigation.</div>{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending || (role === "player" && !characters.length)}><Mail />{pending ? "Sending…" : "Send invitation"}</Button></div></form></Dialog>;
}

function CharacterSelectionDialog({ title, characters, onClose, onConfirm }: { title: string; characters: Character[]; onClose: () => void; onConfirm: (characterId: string) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const characterId = String(new FormData(event.currentTarget).get("characterId") ?? ""); setPending(true); setError(null); try { await onConfirm(characterId); } catch (cause) { setError(cause instanceof Error ? cause.message : "The role could not be changed."); setPending(false); } };
  return <Dialog title={title} description="The selected character becomes this membership's primary character." onClose={onClose}><form className="form-stack" onSubmit={submit}><Field label="Character"><select name="characterId" required defaultValue=""><option value="" disabled>Choose a character</option>{characters.map((character) => <option key={character.id} value={character.id}>{character.characterName}</option>)}</select></Field>{!characters.length ? <InlineNotice tone="warning">No unassigned characters are available.</InlineNotice> : null}{error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}<div className="form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending || !characters.length}>{pending ? "Saving…" : "Change role"}</Button></div></form></Dialog>;
}

function initials(value: string) { return value.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toLocaleUpperCase(); }

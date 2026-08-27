# Supabase backend

This directory is the replayable backend for the invite-only Budapest by Night portal. It contains the schema, least-privilege grants, RLS policies, private Storage controls, seed chronicle, policy tests, and the `manage-invitations`, `upload-attachment`, and `sign-attachment-url` Edge Functions.

## Local replay and tests

Prerequisites: Supabase CLI and a running Docker-compatible engine.

```sh
supabase start
supabase db reset
supabase test db
```

`db reset` applies all versioned migrations to an empty database and then runs `seed.sql`. The seed includes shared chronicle content only; it never creates credentials, memberships, private notes, or private inventory.

Generate frontend database types after any schema change:

```sh
supabase gen types typescript --local --schema public > src/lib/database.types.ts
```

## First administrator

Create the first user through Supabase Auth (Dashboard or Admin API), then bootstrap exactly one membership with a service-role/SQL-admin operation:

```sql
insert into public.memberships (chronicle_id, user_id, role, status, joined_at)
values (
  '10000000-0000-4000-8000-000000000001',
  '<auth-user-uuid>',
  'administrator',
  'active',
  now()
)
on conflict (chronicle_id, user_id) do update
set role = 'administrator', status = 'active', revoked_at = null;
```

All later invitation and membership changes go through the protected Edge Function. `administrator` and `storyteller` are deliberately orthogonal roles: membership administrators do not automatically gain access to private or Storyteller-only story content.

## Invitation function

Deploy `manage-invitations` with JWT verification enabled. Supabase provides its URL and server key automatically; configure these additional secrets:

- `INVITE_REDIRECT_URL`: fixed callback URL used in invitation emails. Non-local
  deployments fail closed unless this is an explicit non-loopback HTTPS URL.
- `ALLOWED_ORIGINS`: comma-separated production/preview origins allowed by browser CORS.

The service-role/secret key is read only by the Edge Function and must never be copied into Vite variables or browser code.

Authenticated chronicle administrators call the function with JSON:

```json
{ "action": "invite", "chronicleId": "<uuid>", "email": "player@example.com", "role": "player", "characterId": "<uuid>" }
```

Supported actions are `invite`, `resend`, `revoke`, and `set_role`. Player invitations require an active, shared, unassigned character; staff invitations do not accept one. The selected character is reserved by the pending invitation, becomes the membership's primary character, and is linked to the invited profile by the same locked transaction. New invitations remain `pending` and do not count as usable membership until Auth records the first successful sign-in. The invitation preparation RPC locks the Auth user and reconciles membership plus invitation audit in one transaction, so a magic-link sign-in immediately before or after preparation cannot leave split state. Pending role changes update both records atomically and resends cannot restore a stale role or character. Revoking a Player, or changing them to staff, releases all of their chronicle characters. Revoking membership is chronicle-scoped and does not delete a shared Auth identity. Role changes and revocations use one database transaction with a per-chronicle lock, so concurrent requests cannot remove the final accepted administrator.

The Edge Function reserves the invitation in Postgres before asking Auth to send email. Auth-user triggers bind that reservation by normalized email and activate it on the first successful sign-in, so a delivered link cannot outlive the corresponding membership write. Hosted Auth must use the same token-hash templates documented in `docs/deployment.md`; local development loads them from `supabase/templates/`.

## Player-owned ghouls

`characters.character_kind` distinguishes invitation-eligible player
characters from ghouls. An assigned ghoul stores both the Player profile and
that membership's primary character; an unassigned ghoul stores neither.
Authenticated Players self-manage these links through `create_my_ghoul`,
`claim_my_ghoul`, and `release_my_ghoul`. The RPCs derive identity from
`auth.uid()`, lock chronicle, membership, and character rows in a consistent
order, and are the only browser-accessible ownership mutation path. Ghoul
profile edits are limited by RLS to the owning Player, Storytellers, and
administrators. Invitations, role changes, and revocation continue to treat
the membership primary character as canonical and release ghoul links when a
Player loses that role.

## Upload contract

The private buckets are `chronicle-portraits`, `chronicle-location-images`, and `chronicle-handouts`. Images accept JPEG, PNG, and WebP; handouts also accept PDF. Both table and bucket constraints cap files at 10 MiB.

Generate the attachment UUID in the client, then create metadata first using exactly `<chronicle_id>/<attachment_id>/<safe-filename>` as `storage_path`; `upload_status` defaults to `pending` and clients cannot promote it. An optional content-parent association is immutable and must be writable at metadata creation. Attachment metadata and activity continuously recheck that parent's current visibility, so later private/Storyteller/scheduled changes cannot leave stale access. Pending/rejected metadata is visible only to its active uploader and cannot enter shared feeds. Send multipart form data (`attachmentId`, `file`) to the authenticated `upload-attachment` function. Direct browser Storage selects, inserts, updates, deletes, and signing are all denied by RLS. The function verifies metadata ownership, exact name/size/MIME, image/PDF container signatures and endings, rejects active PDF constructs and trailing polyglot data, scans the file, writes with the service role, and binds the Storage owner to the immutable uploader. That database transaction marks the row `ready`, which makes it visible under its content and parent rules and emits its first shared activity event. Permanent validation failures mark it `rejected` and archived.

To retrieve a file, invoke authenticated `sign-attachment-url` with JSON
`{ "attachmentId": "<uuid>" }`. The function queries the metadata through the
caller's RLS, requires a ready non-archived attachment, and only then signs with
the service role. Its response is
`{ "signedUrl": "...", "expiresIn": 300, "expiresAt": "..." }`. The five-minute
lifetime is hardcoded server-side; the request has no lifetime parameter. This
means a browser cannot mint a long-lived URL that outlasts later revocation or
visibility changes. Archive metadata to prevent creation of any new URLs.

Production must configure `UPLOAD_SCAN_URL` to a mature malware-scanning/CDR service and may configure `UPLOAD_SCAN_TOKEN` for its bearer credential. The scanner contract is `POST` of the raw file with `Content-Type` and `X-Upload-Filename`, returning JSON `{ "clean": true }` only when the original bytes pass the format-specific safety policy. It must decode image formats and scan their chunks, and deeply parse and reject active PDF content. Non-local deployments fail closed when no scanner is configured or it is unavailable. Local Supabase permits structural checks without an external scanner solely for development; those checks do not replace malware scanning.

## Optimistic concurrency

Every mutable content row has `updated_at` and monotonically increasing `revision`. Sessions, quests, private notes, NPCs, and locations use one transaction for the parent and all edited relationship sets:

```ts
supabase.rpc("save_chronicle_aggregate", {
  p_entity_type: "session",
  p_row: { id, title }, // omitted fields are preserved on update
  p_links: {}, // omitted relationship keys are preserved on update
  p_expected_revision: revision,
  p_expected_updated_at: updatedAt,
});
```

Create calls omit both expectations; update calls require both and raise SQLSTATE
`40001` on stale state. Relationship ownership is canonical: session owns
`session_quests`, and NPC owns `npc_locations`. Quest input therefore rejects
`session_ids`, and location input rejects `npc_ids`. Any endpoint/RLS failure
rolls back the parent mutation and all link replacements together.

## Backup restore check

Production must use a Supabase tier with daily backups. Before launch and after material schema changes:

1. Create/download a database backup or run `supabase db dump --linked --file backup.sql` from an approved operator machine.
2. Restore into an isolated staging project, never over production.
3. Apply any migrations newer than the backup.
4. Run `supabase test db` against the restored schema and verify counts for chronicles, memberships, sessions, private notes, attachments, and storage objects.
5. Sign in as a player and Storyteller to verify shared/private/scheduled access and one authorization-checked signed URL.
6. Record the backup timestamp, restore duration, row-count checks, policy-test result, and operator in the release checklist.

Do not treat a successful SQL import alone as a restore test: Auth identities and Storage objects must also be covered by the project backup/export procedure.

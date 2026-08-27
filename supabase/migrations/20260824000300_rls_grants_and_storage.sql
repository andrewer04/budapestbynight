-- Budapest by Night: least-privilege grants, complete tenant RLS, relationship
-- policies, and private Storage bucket authorization.

alter table public.profiles enable row level security;
alter table public.chronicles enable row level security;
alter table public.memberships enable row level security;
alter table public.chronicle_invitations enable row level security;
alter table public.subjects enable row level security;
alter table public.sessions enable row level security;
alter table public.quests enable row level security;
alter table public.characters enable row level security;
alter table public.npcs enable row level security;
alter table public.locations enable row level security;
alter table public.inventory_items enable row level security;
alter table public.boons enable row level security;
alter table public.wishlist_entries enable row level security;
alter table public.private_notes enable row level security;
alter table public.homebrew_rules enable row level security;
alter table public.attachments enable row level security;
alter table public.activity_events enable row level security;
alter table public.session_quests enable row level security;
alter table public.session_npcs enable row level security;
alter table public.session_locations enable row level security;
alter table public.quest_npcs enable row level security;
alter table public.quest_locations enable row level security;
alter table public.npc_locations enable row level security;
alter table public.note_sessions enable row level security;
alter table public.note_quests enable row level security;
alter table public.note_npcs enable row level security;
alter table public.note_locations enable row level security;

-- Profiles are visible only to the user or to active co-members.
create policy profiles_select_co_members
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (select public.shares_active_chronicle(id))
);

create policy profiles_insert_self
on public.profiles for insert to authenticated
with check (id = (select auth.uid()));

create policy profiles_update_self
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy chronicles_select_members
on public.chronicles for select to authenticated
using ((select public.is_chronicle_member(id)));

create policy chronicles_update_members
on public.chronicles for update to authenticated
using ((select public.is_chronicle_member(id)))
with check ((select public.is_chronicle_member(id)));

-- Active membership directory entries are visible to members. Administrators
-- additionally see revoked entries for their membership-management screen.
create policy memberships_select_directory
on public.memberships for select to authenticated
using (
  (status = 'active' and (select public.is_chronicle_member(chronicle_id)))
  or (select public.is_chronicle_admin(chronicle_id))
);

create policy invitations_select_admins
on public.chronicle_invitations for select to authenticated
using ((select public.is_chronicle_admin(chronicle_id)));

create policy subjects_select_visible_content
on public.subjects for select to authenticated
using ((select public.can_read_entity('subject', id)));

-- Uniform content-table rules. Shared and revealed scheduled rows are writable
-- by active members; private rows by their owner; unrevealed/secret rows by Storytellers.
create policy sessions_select_visible
on public.sessions for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy sessions_insert_writable
on public.sessions for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy sessions_update_writable
on public.sessions for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)));

create policy quests_select_visible
on public.quests for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy quests_insert_writable
on public.quests for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy quests_update_writable
on public.quests for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)));

create policy characters_select_visible
on public.characters for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy characters_insert_writable
on public.characters for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy characters_update_writable
on public.characters for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)));

create policy npcs_select_visible
on public.npcs for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy npcs_insert_writable
on public.npcs for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy npcs_update_writable
on public.npcs for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)));

create policy locations_select_visible
on public.locations for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy locations_insert_writable
on public.locations for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy locations_update_writable
on public.locations for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)));

create policy inventory_select_visible
on public.inventory_items for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy inventory_insert_writable
on public.inventory_items for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy inventory_update_writable
on public.inventory_items for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)));

create policy boons_select_visible
on public.boons for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy boons_insert_writable
on public.boons for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
  and (select public.can_read_entity('subject', debtor_subject_id))
  and (select public.can_read_entity('subject', creditor_subject_id))
);
create policy boons_update_writable
on public.boons for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check (
  (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
  and (select public.can_read_entity('subject', debtor_subject_id))
  and (select public.can_read_entity('subject', creditor_subject_id))
);

create policy wishlist_select_visible
on public.wishlist_entries for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy wishlist_insert_writable
on public.wishlist_entries for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy wishlist_update_writable
on public.wishlist_entries for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)));

create policy private_notes_select_visible
on public.private_notes for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy private_notes_insert_owner
on public.private_notes for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy private_notes_update_owner
on public.private_notes for update to authenticated
using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);

create policy homebrew_select_visible
on public.homebrew_rules for select to authenticated
using ((select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)));
create policy homebrew_insert_writable
on public.homebrew_rules for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);
create policy homebrew_update_writable
on public.homebrew_rules for update to authenticated
using ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)))
with check ((select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)));

create policy attachments_select_visible
on public.attachments for select to authenticated
using (
  (
    upload_status = 'ready'
    and (select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at))
    and (select public.can_read_attachment_parent(
      character_id, npc_id, location_id, session_id, quest_id,
      inventory_item_id, private_note_id, homebrew_rule_id
    ))
  )
  or (
    upload_status in ('pending', 'rejected')
    and uploader_id = (select auth.uid())
    and (select public.is_chronicle_member(chronicle_id))
    and (select public.can_read_attachment_parent(
      character_id, npc_id, location_id, session_id, quest_id,
      inventory_item_id, private_note_id, homebrew_rule_id
    ))
  )
);
create policy attachments_insert_writable
on public.attachments for insert to authenticated
with check (
  upload_status = 'pending'
  and
  created_by = (select auth.uid())
  and uploader_id = (select auth.uid())
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
  and (select public.can_write_attachment_parent(
    character_id, npc_id, location_id, session_id, quest_id,
    inventory_item_id, private_note_id, homebrew_rule_id
  ))
);
create policy attachments_update_writable
on public.attachments for update to authenticated
using (
  (
    upload_status = 'ready'
    and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
    and (select public.can_write_attachment_parent(
      character_id, npc_id, location_id, session_id, quest_id,
      inventory_item_id, private_note_id, homebrew_rule_id
    ))
  )
  or (
    upload_status in ('pending', 'rejected')
    and uploader_id = (select auth.uid())
    and (select public.is_chronicle_member(chronicle_id))
    and (select public.can_write_attachment_parent(
      character_id, npc_id, location_id, session_id, quest_id,
      inventory_item_id, private_note_id, homebrew_rule_id
    ))
  )
)
with check (
  (
    upload_status = 'ready'
    and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
    and (select public.can_write_attachment_parent(
      character_id, npc_id, location_id, session_id, quest_id,
      inventory_item_id, private_note_id, homebrew_rule_id
    ))
  )
  or (
    upload_status in ('pending', 'rejected')
    and uploader_id = (select auth.uid())
    and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
    and (select public.can_write_attachment_parent(
      character_id, npc_id, location_id, session_id, quest_id,
      inventory_item_id, private_note_id, homebrew_rule_id
    ))
  )
);

create policy activity_select_members
on public.activity_events for select to authenticated
using (
  source_visibility = 'shared'
  and (select public.is_chronicle_member(chronicle_id))
  and (select public.is_entity_currently_shared(entity_type, entity_id))
);

-- Shared graph links require write access to both endpoints. Rows are removed
-- only from relationship tables; historical content records remain archived.
create policy session_quests_select
on public.session_quests for select to authenticated
using (
  (select public.can_read_entity('session', session_id))
  and (select public.can_read_entity('quest', quest_id))
);
create policy session_quests_insert
on public.session_quests for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('session', session_id))
  and (select public.can_write_entity('quest', quest_id))
);
create policy session_quests_delete
on public.session_quests for delete to authenticated
using (
  (select public.can_write_entity('session', session_id))
  and (select public.can_write_entity('quest', quest_id))
);

create policy session_npcs_select
on public.session_npcs for select to authenticated
using (
  (select public.can_read_entity('session', session_id))
  and (select public.can_read_entity('npc', npc_id))
);
create policy session_npcs_insert
on public.session_npcs for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('session', session_id))
  and (select public.can_write_entity('npc', npc_id))
);
create policy session_npcs_delete
on public.session_npcs for delete to authenticated
using (
  (select public.can_write_entity('session', session_id))
  and (select public.can_write_entity('npc', npc_id))
);

create policy session_locations_select
on public.session_locations for select to authenticated
using (
  (select public.can_read_entity('session', session_id))
  and (select public.can_read_entity('location', location_id))
);
create policy session_locations_insert
on public.session_locations for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('session', session_id))
  and (select public.can_write_entity('location', location_id))
);
create policy session_locations_delete
on public.session_locations for delete to authenticated
using (
  (select public.can_write_entity('session', session_id))
  and (select public.can_write_entity('location', location_id))
);

create policy quest_npcs_select
on public.quest_npcs for select to authenticated
using (
  (select public.can_read_entity('quest', quest_id))
  and (select public.can_read_entity('npc', npc_id))
);
create policy quest_npcs_insert
on public.quest_npcs for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('quest', quest_id))
  and (select public.can_write_entity('npc', npc_id))
);
create policy quest_npcs_delete
on public.quest_npcs for delete to authenticated
using (
  (select public.can_write_entity('quest', quest_id))
  and (select public.can_write_entity('npc', npc_id))
);

create policy quest_locations_select
on public.quest_locations for select to authenticated
using (
  (select public.can_read_entity('quest', quest_id))
  and (select public.can_read_entity('location', location_id))
);
create policy quest_locations_insert
on public.quest_locations for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('quest', quest_id))
  and (select public.can_write_entity('location', location_id))
);
create policy quest_locations_delete
on public.quest_locations for delete to authenticated
using (
  (select public.can_write_entity('quest', quest_id))
  and (select public.can_write_entity('location', location_id))
);

create policy npc_locations_select
on public.npc_locations for select to authenticated
using (
  (select public.can_read_entity('npc', npc_id))
  and (select public.can_read_entity('location', location_id))
);
create policy npc_locations_insert
on public.npc_locations for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('npc', npc_id))
  and (select public.can_write_entity('location', location_id))
);
create policy npc_locations_delete
on public.npc_locations for delete to authenticated
using (
  (select public.can_write_entity('npc', npc_id))
  and (select public.can_write_entity('location', location_id))
);

-- A private-note link is writable only by the note owner, and may point only at
-- content the owner is currently authorized to read.
create policy note_sessions_select
on public.note_sessions for select to authenticated
using (
  (select public.can_read_entity('private_note', note_id))
  and (select public.can_read_entity('session', session_id))
);
create policy note_sessions_insert
on public.note_sessions for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('private_note', note_id))
  and (select public.can_read_entity('session', session_id))
);
create policy note_sessions_delete
on public.note_sessions for delete to authenticated
using ((select public.can_write_entity('private_note', note_id)));

create policy note_quests_select
on public.note_quests for select to authenticated
using (
  (select public.can_read_entity('private_note', note_id))
  and (select public.can_read_entity('quest', quest_id))
);
create policy note_quests_insert
on public.note_quests for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('private_note', note_id))
  and (select public.can_read_entity('quest', quest_id))
);
create policy note_quests_delete
on public.note_quests for delete to authenticated
using ((select public.can_write_entity('private_note', note_id)));

create policy note_npcs_select
on public.note_npcs for select to authenticated
using (
  (select public.can_read_entity('private_note', note_id))
  and (select public.can_read_entity('npc', npc_id))
);
create policy note_npcs_insert
on public.note_npcs for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('private_note', note_id))
  and (select public.can_read_entity('npc', npc_id))
);
create policy note_npcs_delete
on public.note_npcs for delete to authenticated
using ((select public.can_write_entity('private_note', note_id)));

create policy note_locations_select
on public.note_locations for select to authenticated
using (
  (select public.can_read_entity('private_note', note_id))
  and (select public.can_read_entity('location', location_id))
);
create policy note_locations_insert
on public.note_locations for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (select public.can_write_entity('private_note', note_id))
  and (select public.can_read_entity('location', location_id))
);
create policy note_locations_delete
on public.note_locations for delete to authenticated
using ((select public.can_write_entity('private_note', note_id)));

-- Revoke broad defaults before granting only the operations used by the portal.
revoke create on schema public from public, anon, authenticated;
revoke usage on schema public from anon;
revoke all on all tables in schema public from anon, authenticated, service_role;
revoke all on all sequences in schema public from anon, authenticated, service_role;
revoke all on all functions in schema public from public, anon, authenticated, service_role;

grant usage on schema public to authenticated;
grant usage on schema public to service_role;

grant usage on type
  public.app_role,
  public.membership_status,
  public.invitation_status,
  public.content_visibility,
  public.quest_priority,
  public.quest_status,
  public.subject_kind,
  public.npc_status,
  public.boon_severity,
  public.boon_status,
  public.wishlist_status,
  public.attachment_kind,
  public.attachment_upload_status,
  public.activity_action
to authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select on public.chronicles to authenticated;
grant update (
  name,
  summary_markdown,
  current_situation_markdown,
  major_events,
  important_factions_markdown,
  unresolved_threads_markdown,
  next_session_at,
  next_session_title,
  next_session_note,
  next_session_location
) on public.chronicles to authenticated;
grant select on public.memberships, public.chronicle_invitations, public.subjects to authenticated;
grant select, insert, update on
  public.sessions,
  public.quests,
  public.npcs,
  public.locations,
  public.inventory_items,
  public.boons,
  public.wishlist_entries,
  public.private_notes,
  public.homebrew_rules
to authenticated;
grant select on public.characters to authenticated;
grant insert (
  id,
  chronicle_id,
  subject_id,
  character_name,
  clan,
  description_markdown,
  background_markdown,
  known_connections_markdown,
  visibility,
  owner_id,
  created_by,
  reveal_at,
  archived_at
) on public.characters to authenticated;
grant update (
  character_name,
  clan,
  description_markdown,
  background_markdown,
  known_connections_markdown,
  visibility,
  owner_id,
  reveal_at,
  archived_at
) on public.characters to authenticated;
grant select, insert on public.attachments to authenticated;
grant update (
  kind,
  alt_text,
  visibility,
  owner_id,
  reveal_at,
  archived_at
) on public.attachments to authenticated;
grant select on public.activity_events to authenticated;
grant select, insert, delete on
  public.session_quests,
  public.session_npcs,
  public.session_locations,
  public.quest_npcs,
  public.quest_locations,
  public.npc_locations,
  public.note_sessions,
  public.note_quests,
  public.note_npcs,
  public.note_locations
to authenticated;

-- Direct service-table grants mirror the Edge code exactly: read the caller's
-- membership and pending invitation. All membership/invitation mutations stay
-- behind locked SECURITY DEFINER RPCs, so a future Edge bug cannot bypass the
-- last-admin invariants.
grant select on public.memberships, public.chronicle_invitations to service_role;

grant execute on function public.is_chronicle_member(uuid) to authenticated;
grant execute on function public.has_chronicle_role(uuid, public.app_role[]) to authenticated;
grant execute on function public.is_chronicle_admin(uuid) to authenticated;
grant execute on function public.is_chronicle_storyteller(uuid) to authenticated;
grant execute on function public.can_read_content(uuid, public.content_visibility, uuid, timestamptz) to authenticated;
grant execute on function public.can_write_content(uuid, public.content_visibility, uuid, timestamptz) to authenticated;
grant execute on function public.shares_active_chronicle(uuid) to authenticated;
grant execute on function public.can_read_entity(text, uuid) to authenticated;
grant execute on function public.can_write_entity(text, uuid) to authenticated;
grant execute on function public.can_read_attachment_parent(uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.can_write_attachment_parent(uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.is_entity_currently_shared(text, uuid) to authenticated;
grant execute on function public.save_chronicle_aggregate(text, jsonb, jsonb, bigint, timestamptz) to authenticated;
grant execute on function public.search_shared_content(uuid, text, integer, integer) to authenticated;
grant execute on function public.search_private_content(uuid, text, integer, integer) to authenticated;
grant execute on function public.text_array_to_search_text(text[]) to authenticated;
grant execute on function public.manage_chronicle_membership(uuid, uuid, uuid, text, public.app_role, uuid) to service_role;
grant execute on function public.reserve_chronicle_invitation(uuid, uuid, text, public.app_role, uuid) to service_role;
grant execute on function public.prepare_chronicle_invitation(uuid, uuid, uuid, text, public.app_role, uuid) to service_role;
grant execute on function public.bind_validated_storage_object(uuid, uuid) to service_role;
grant execute on function public.reject_attachment_upload(uuid, uuid) to service_role;

alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated, service_role;

-- All three buckets are private. Bucket constraints provide a second line of
-- defense for file size and MIME type in addition to attachments table checks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'chronicle-portraits',
    'chronicle-portraits',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'chronicle-location-images',
    'chronicle-location-images',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'chronicle-handouts',
    'chronicle-handouts',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Browser roles deliberately receive no Storage object policy at all. Uploads
-- go through upload-attachment. Downloads go through sign-attachment-url,
-- which first queries attachment metadata through caller RLS and then uses the
-- service role to issue a hardcoded five-minute URL. This keeps expiry under
-- server control instead of accepting a browser-selected signing lifetime.

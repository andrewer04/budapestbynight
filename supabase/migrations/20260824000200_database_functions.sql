-- Budapest by Night: audit/synchronization triggers, authorization predicates,
-- isolated search RPCs, and privacy-safe activity emission.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.created_at is distinct from old.created_at then
    raise exception using errcode = '22023', message = 'created_at is immutable';
  end if;

  new.updated_at := statement_timestamp();
  return new;
end;
$$;

create or replace function public.normalize_profile_insert_audit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.created_at := statement_timestamp();
    new.updated_at := statement_timestamp();
  end if;
  return new;
end;
$$;

create or replace function public.set_chronicle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.created_at is distinct from old.created_at
     or new.created_by is distinct from old.created_by then
    raise exception using errcode = '22023', message = 'chronicle creator and created_at are immutable';
  end if;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

create trigger a0_profiles_normalize_insert_audit
before insert on public.profiles
for each row execute function public.normalize_profile_insert_audit();

create or replace function public.set_content_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.chronicle_id is distinct from old.chronicle_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception using
      errcode = '22023',
      message = 'id, chronicle_id, created_by, and created_at are immutable';
  end if;

  new.updated_at := statement_timestamp();
  new.revision := old.revision + 1;
  return new;
end;
$$;

create or replace function public.normalize_content_insert_audit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.created_at := statement_timestamp();
    new.updated_at := statement_timestamp();
    new.revision := 1;
    new.archived_at := null;
  end if;
  return new;
end;
$$;

create trigger a0_subjects_normalize_insert_audit before insert on public.subjects
for each row execute function public.normalize_content_insert_audit();
create trigger a0_sessions_normalize_insert_audit before insert on public.sessions
for each row execute function public.normalize_content_insert_audit();
create trigger a0_quests_normalize_insert_audit before insert on public.quests
for each row execute function public.normalize_content_insert_audit();
create trigger a0_characters_normalize_insert_audit before insert on public.characters
for each row execute function public.normalize_content_insert_audit();
create trigger a0_npcs_normalize_insert_audit before insert on public.npcs
for each row execute function public.normalize_content_insert_audit();
create trigger a0_locations_normalize_insert_audit before insert on public.locations
for each row execute function public.normalize_content_insert_audit();
create trigger a0_inventory_normalize_insert_audit before insert on public.inventory_items
for each row execute function public.normalize_content_insert_audit();
create trigger a0_boons_normalize_insert_audit before insert on public.boons
for each row execute function public.normalize_content_insert_audit();
create trigger a0_wishlist_normalize_insert_audit before insert on public.wishlist_entries
for each row execute function public.normalize_content_insert_audit();
create trigger a0_private_notes_normalize_insert_audit before insert on public.private_notes
for each row execute function public.normalize_content_insert_audit();
create trigger a0_homebrew_normalize_insert_audit before insert on public.homebrew_rules
for each row execute function public.normalize_content_insert_audit();
create trigger a0_attachments_normalize_insert_audit before insert on public.attachments
for each row execute function public.normalize_content_insert_audit();

create or replace function public.normalize_link_insert_audit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.created_at := statement_timestamp();
  end if;
  return new;
end;
$$;

create trigger a0_session_quests_normalize_insert_audit before insert on public.session_quests
for each row execute function public.normalize_link_insert_audit();
create trigger a0_session_npcs_normalize_insert_audit before insert on public.session_npcs
for each row execute function public.normalize_link_insert_audit();
create trigger a0_session_locations_normalize_insert_audit before insert on public.session_locations
for each row execute function public.normalize_link_insert_audit();
create trigger a0_quest_npcs_normalize_insert_audit before insert on public.quest_npcs
for each row execute function public.normalize_link_insert_audit();
create trigger a0_quest_locations_normalize_insert_audit before insert on public.quest_locations
for each row execute function public.normalize_link_insert_audit();
create trigger a0_npc_locations_normalize_insert_audit before insert on public.npc_locations
for each row execute function public.normalize_link_insert_audit();
create trigger a0_note_sessions_normalize_insert_audit before insert on public.note_sessions
for each row execute function public.normalize_link_insert_audit();
create trigger a0_note_quests_normalize_insert_audit before insert on public.note_quests
for each row execute function public.normalize_link_insert_audit();
create trigger a0_note_npcs_normalize_insert_audit before insert on public.note_npcs
for each row execute function public.normalize_link_insert_audit();
create trigger a0_note_locations_normalize_insert_audit before insert on public.note_locations
for each row execute function public.normalize_link_insert_audit();

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger chronicles_set_updated_at
before update on public.chronicles
for each row execute function public.set_chronicle_updated_at();

create trigger memberships_set_updated_at
before update on public.memberships
for each row execute function public.set_updated_at();

create trigger invitations_set_updated_at
before update on public.chronicle_invitations
for each row execute function public.set_updated_at();

create trigger subjects_set_content_updated_at
before update on public.subjects
for each row execute function public.set_content_updated_at();

create or replace function public.validate_character_profile_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Any non-null association, including invitation provisioning, must resolve
  -- to an invited or active member in the same tenant. Unchanged associations are not
  -- revalidated on ordinary edits so revocation does not freeze the character.
  if new.player_profile_id is not null
     and (
       tg_op = 'INSERT'
       or new.player_profile_id is distinct from old.player_profile_id
       or new.chronicle_id is distinct from old.chronicle_id
     )
     and not exists (
       select 1
       from public.memberships membership
       where membership.chronicle_id = new.chronicle_id
         and membership.user_id = new.player_profile_id
         and membership.status in ('invited', 'active')
     ) then
    raise exception using
      errcode = '23514',
      message = 'character player profile must be an invited or active member of the same chronicle';
  end if;

  return new;
end;
$$;

create trigger a0_characters_validate_profile_membership
before insert or update of chronicle_id, player_profile_id on public.characters
for each row execute function public.validate_character_profile_membership();

create or replace function public.validate_membership_primary_character()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships%rowtype;
begin
  select membership.* into v_membership
  from public.memberships membership
  where membership.id = new.id;

  if not found then
    return null;
  end if;

  if v_membership.role = 'player' and v_membership.status in ('invited', 'active') then
    if v_membership.primary_character_id is null then
      raise exception using errcode = '23514', message = 'player memberships require a primary character';
    end if;
    if not exists (
      select 1 from public.characters character
      where character.id = v_membership.primary_character_id
        and character.chronicle_id = v_membership.chronicle_id
        and character.player_profile_id = v_membership.user_id
    ) then
      raise exception using errcode = '23514', message = 'primary character must belong to the player membership';
    end if;
  elsif v_membership.primary_character_id is not null then
    raise exception using errcode = '23514', message = 'staff and revoked memberships cannot have a primary character';
  end if;

  return null;
end;
$$;

create constraint trigger memberships_validate_primary_character
after insert or update of chronicle_id, user_id, role, status, primary_character_id on public.memberships
deferrable initially deferred
for each row execute function public.validate_membership_primary_character();

create trigger sessions_set_content_updated_at
before update on public.sessions
for each row execute function public.set_content_updated_at();

create trigger quests_set_content_updated_at
before update on public.quests
for each row execute function public.set_content_updated_at();

create trigger characters_set_content_updated_at
before update on public.characters
for each row execute function public.set_content_updated_at();

create trigger npcs_set_content_updated_at
before update on public.npcs
for each row execute function public.set_content_updated_at();

create trigger locations_set_content_updated_at
before update on public.locations
for each row execute function public.set_content_updated_at();

create trigger inventory_set_content_updated_at
before update on public.inventory_items
for each row execute function public.set_content_updated_at();

create trigger boons_set_content_updated_at
before update on public.boons
for each row execute function public.set_content_updated_at();

create trigger wishlist_set_content_updated_at
before update on public.wishlist_entries
for each row execute function public.set_content_updated_at();

create trigger private_notes_set_content_updated_at
before update on public.private_notes
for each row execute function public.set_content_updated_at();

create trigger homebrew_set_content_updated_at
before update on public.homebrew_rules
for each row execute function public.set_content_updated_at();

create trigger attachments_set_content_updated_at
before update on public.attachments
for each row execute function public.set_content_updated_at();

create or replace function public.protect_attachment_object_binding()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.upload_status is distinct from old.upload_status
     and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception using
      errcode = '42501',
      message = 'attachment upload status is service-managed';
  end if;

  if new.bucket_id is distinct from old.bucket_id
     or new.storage_path is distinct from old.storage_path
     or new.uploader_id is distinct from old.uploader_id
     or new.file_name is distinct from old.file_name
     or new.mime_type is distinct from old.mime_type
     or new.size_bytes is distinct from old.size_bytes
     or new.character_id is distinct from old.character_id
     or new.npc_id is distinct from old.npc_id
     or new.location_id is distinct from old.location_id
     or new.session_id is distinct from old.session_id
     or new.quest_id is distinct from old.quest_id
     or new.inventory_item_id is distinct from old.inventory_item_id
     or new.private_note_id is distinct from old.private_note_id
     or new.homebrew_rule_id is distinct from old.homebrew_rule_id then
    raise exception using
      errcode = '22023',
      message = 'attachment object binding and parent association are immutable';
  end if;

  return new;
end;
$$;

create trigger a_attachments_protect_object_binding
before update on public.attachments
for each row execute function public.protect_attachment_object_binding();

create or replace function public.bind_validated_storage_object(
  p_attachment_id uuid,
  p_uploader_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attachment public.attachments%rowtype;
begin
  select attachment.* into v_attachment
  from public.attachments attachment
  where attachment.id = p_attachment_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'attachment not found';
  end if;

  if v_attachment.uploader_id <> p_uploader_id
     or v_attachment.archived_at is not null
     or v_attachment.upload_status = 'rejected' then
    raise exception using errcode = '42501', message = 'attachment is not uploadable by this user';
  end if;

  if not exists (
    select 1
    from public.memberships membership
    where membership.chronicle_id = v_attachment.chronicle_id
      and membership.user_id = p_uploader_id
      and membership.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'uploader is no longer an active chronicle member';
  end if;

  update storage.objects object
  set owner_id = p_uploader_id::text
  where object.bucket_id = v_attachment.bucket_id
    and object.name = v_attachment.storage_path;

  if not found then
    raise exception using errcode = 'P0002', message = 'storage object not found';
  end if;

  update public.attachments attachment
  set upload_status = 'ready'
  where attachment.id = v_attachment.id
    and attachment.upload_status = 'pending';
end;
$$;

create or replace function public.reject_attachment_upload(
  p_attachment_id uuid,
  p_uploader_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.attachments attachment
  set upload_status = 'rejected',
      archived_at = coalesce(attachment.archived_at, statement_timestamp())
  where attachment.id = p_attachment_id
    and attachment.uploader_id = p_uploader_id
    and attachment.upload_status = 'pending';

  if not found then
    raise exception using errcode = 'P0002', message = 'pending attachment not found';
  end if;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
begin
  v_display_name := nullif(btrim(new.raw_user_meta_data ->> 'display_name'), '');

  insert into public.profiles (id, display_name, onboarding_completed)
  values (
    new.id,
    left(coalesce(v_display_name, nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New player'), 100),
    v_display_name is not null
  )
  on conflict (id) do nothing;

  insert into public.memberships (
    chronicle_id, user_id, role, status, primary_character_id, invited_by, joined_at, revoked_at
  )
  select invitation.chronicle_id,
         new.id,
         invitation.role,
         'invited'::public.membership_status,
         invitation.character_id,
         invitation.invited_by,
         null,
         null
  from public.chronicle_invitations invitation
  where invitation.status = 'pending'
    and invitation.invited_user_id is null
    and new.email is not null
    and lower(invitation.email) = lower(new.email)
  on conflict on constraint memberships_chronicle_id_user_id_key do update
  set role = case
        when memberships.status = 'active' then memberships.role
        else excluded.role
      end,
      status = case
        when memberships.status = 'active' then memberships.status
        else 'invited'::public.membership_status
      end,
      primary_character_id = case
        when memberships.status = 'active' then memberships.primary_character_id
        else excluded.primary_character_id
      end,
      invited_by = excluded.invited_by,
      joined_at = case
        when memberships.status = 'active' then memberships.joined_at
        else null
      end,
      revoked_at = null;

  update public.chronicle_invitations invitation
  set invited_user_id = new.id
  where invitation.status = 'pending'
    and invitation.invited_user_id is null
    and new.email is not null
    and lower(invitation.email) = lower(new.email);

  update public.characters character
  set player_profile_id = new.id
  from public.chronicle_invitations invitation
  where invitation.status = 'pending'
    and invitation.invited_user_id = new.id
    and invitation.role = 'player'
    and invitation.character_id = character.id
    and invitation.chronicle_id = character.chronicle_id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_bbn on auth.users;
create trigger on_auth_user_created_bbn
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.handle_auth_user_first_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.last_sign_in_at is null and new.last_sign_in_at is not null then
    insert into public.memberships (
      chronicle_id, user_id, role, status, primary_character_id, invited_by, joined_at, revoked_at
    )
    select invitation.chronicle_id,
           new.id,
           invitation.role,
           'active'::public.membership_status,
           invitation.character_id,
           invitation.invited_by,
           new.last_sign_in_at,
           null
    from public.chronicle_invitations invitation
    where invitation.status = 'pending'
      and (invitation.invited_user_id is null or invitation.invited_user_id = new.id)
      and new.email is not null
      and lower(invitation.email) = lower(new.email)
    on conflict on constraint memberships_chronicle_id_user_id_key do update
    set role = case
          when memberships.status = 'active' then memberships.role
          else excluded.role
        end,
        status = 'active',
        primary_character_id = excluded.primary_character_id,
        invited_by = excluded.invited_by,
        joined_at = coalesce(memberships.joined_at, excluded.joined_at),
        revoked_at = null;

    update public.chronicle_invitations invitation
    set status = 'accepted',
        invited_user_id = new.id,
        accepted_at = new.last_sign_in_at
    where invitation.status = 'pending'
      and (invitation.invited_user_id is null or invitation.invited_user_id = new.id)
      and new.email is not null
      and lower(invitation.email) = lower(new.email);

    update public.characters character
    set player_profile_id = new.id
    from public.chronicle_invitations invitation
    where invitation.status = 'accepted'
      and invitation.invited_user_id = new.id
      and invitation.role = 'player'
      and invitation.character_id = character.id
      and invitation.chronicle_id = character.chronicle_id;

    update public.memberships
    set status = 'active',
        joined_at = coalesce(joined_at, new.last_sign_in_at),
        revoked_at = null
    where user_id = new.id
      and status in ('invited', 'active');
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_first_sign_in_bbn on auth.users;
create trigger on_auth_user_first_sign_in_bbn
after update of last_sign_in_at on auth.users
for each row execute function public.handle_auth_user_first_sign_in();

create or replace function public.sync_character_subject()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject public.subjects%rowtype;
begin
  select * into v_subject
  from public.subjects
  where id = new.subject_id;

  if not found then
    insert into public.subjects (
      id, chronicle_id, kind, display_name, created_by, archived_at
    ) values (
      new.subject_id, new.chronicle_id, 'player_character', new.character_name,
      new.created_by, new.archived_at
    );
  elsif v_subject.chronicle_id <> new.chronicle_id or v_subject.kind <> 'player_character' then
    raise exception using errcode = '23514', message = 'character subject belongs to a different chronicle or subject kind';
  elsif tg_op = 'INSERT' then
    update public.subjects
    set display_name = new.character_name,
        archived_at = new.archived_at
    where id = new.subject_id;
  end if;

  if tg_op = 'UPDATE' then
    if new.subject_id is distinct from old.subject_id then
      raise exception using errcode = '22023', message = 'subject_id is immutable';
    end if;

    if new.character_name is distinct from old.character_name
       or new.archived_at is distinct from old.archived_at then
      update public.subjects
      set display_name = new.character_name,
          archived_at = new.archived_at
      where id = new.subject_id;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.sync_npc_subject()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject public.subjects%rowtype;
begin
  select * into v_subject
  from public.subjects
  where id = new.subject_id;

  if not found then
    insert into public.subjects (
      id, chronicle_id, kind, display_name, created_by, archived_at
    ) values (
      new.subject_id, new.chronicle_id, 'npc', new.name,
      new.created_by, new.archived_at
    );
  elsif v_subject.chronicle_id <> new.chronicle_id or v_subject.kind <> 'npc' then
    raise exception using errcode = '23514', message = 'npc subject belongs to a different chronicle or subject kind';
  elsif tg_op = 'INSERT' then
    update public.subjects
    set display_name = new.name,
        archived_at = new.archived_at
    where id = new.subject_id;
  end if;

  if tg_op = 'UPDATE' then
    if new.subject_id is distinct from old.subject_id then
      raise exception using errcode = '22023', message = 'subject_id is immutable';
    end if;

    if new.name is distinct from old.name
       or new.archived_at is distinct from old.archived_at then
      update public.subjects
      set display_name = new.name,
          archived_at = new.archived_at
      where id = new.subject_id;
    end if;
  end if;

  return new;
end;
$$;

-- The synchronization triggers run before the generic revision triggers because
-- PostgreSQL orders same-event triggers lexicographically by name.
create trigger a_characters_sync_subject
before insert or update on public.characters
for each row execute function public.sync_character_subject();

create trigger a_npcs_sync_subject
before insert or update on public.npcs
for each row execute function public.sync_npc_subject();

create or replace function public.snapshot_boon_subject_labels()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_debtor public.subjects%rowtype;
  v_creditor public.subjects%rowtype;
begin
  if tg_op = 'UPDATE'
     and new.debtor_subject_id = old.debtor_subject_id
     and new.creditor_subject_id = old.creditor_subject_id then
    new.debtor_label := old.debtor_label;
    new.creditor_label := old.creditor_label;
    return new;
  end if;

  select * into strict v_debtor from public.subjects where id = new.debtor_subject_id;
  select * into strict v_creditor from public.subjects where id = new.creditor_subject_id;

  if v_debtor.chronicle_id <> new.chronicle_id or v_creditor.chronicle_id <> new.chronicle_id then
    raise exception using errcode = '23514', message = 'boon subjects must belong to the boon chronicle';
  end if;

  if auth.uid() is not null
     and (
       not public.can_read_entity('subject', new.debtor_subject_id)
       or not public.can_read_entity('subject', new.creditor_subject_id)
     ) then
    raise exception using errcode = '42501', message = 'boon subjects are not visible to the caller';
  end if;

  new.debtor_label := v_debtor.display_name;
  new.creditor_label := v_creditor.display_name;
  return new;
end;
$$;

create trigger a_boons_snapshot_labels
before insert or update on public.boons
for each row execute function public.snapshot_boon_subject_labels();

-- Membership checks are SECURITY DEFINER so policy evaluation never recursively
-- invokes the memberships table's own RLS policy. The fixed empty search_path
-- prevents object-shadowing attacks.
create or replace function public.is_chronicle_member(p_chronicle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.chronicle_id = p_chronicle_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function public.has_chronicle_role(
  p_chronicle_id uuid,
  p_roles public.app_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.chronicle_id = p_chronicle_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any(p_roles)
  );
$$;

create or replace function public.is_chronicle_admin(p_chronicle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_chronicle_role(p_chronicle_id, array['administrator']::public.app_role[]);
$$;

create or replace function public.is_chronicle_storyteller(p_chronicle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_chronicle_role(p_chronicle_id, array['storyteller']::public.app_role[]);
$$;

-- Persist an administrator-approved invitation before Auth sends any email.
-- Existing Auth identities are reconciled immediately; new identities claim
-- the reservation through the Auth-user triggers above.
create or replace function public.reserve_chronicle_invitation(
  p_chronicle_id uuid,
  p_actor_id uuid,
  p_email text,
  p_role public.app_role,
  p_character_id uuid default null
)
returns table (
  id uuid,
  chronicle_id uuid,
  email text,
  role public.app_role,
  character_id uuid,
  status public.invitation_status,
  last_sent_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation public.chronicle_invitations%rowtype;
  v_auth_user_id uuid;
  v_last_sign_in_at timestamptz;
  v_membership public.memberships%rowtype;
  v_membership_found boolean;
  v_effective_role public.app_role;
  v_effective_character_id uuid;
  v_is_accepted boolean;
begin
  if p_email is null
     or char_length(p_email) not between 3 and 320
     or position('@' in p_email) <= 1 then
    raise exception using errcode = '22023', message = 'valid invitation email is required';
  end if;

  if (p_role = 'player' and p_character_id is null)
     or (p_role <> 'player' and p_character_id is not null) then
    raise exception using errcode = '22023', message = 'player invitations require one character and staff invitations cannot reserve one';
  end if;

  perform 1
  from public.chronicles chronicle
  where chronicle.id = p_chronicle_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'chronicle not found';
  end if;

  if not exists (
    select 1
    from public.memberships actor
    where actor.chronicle_id = p_chronicle_id
      and actor.user_id = p_actor_id
      and actor.role = 'administrator'
      and actor.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'active administrator access is required';
  end if;

  if p_character_id is not null then
    perform 1
    from public.characters character
    where character.id = p_character_id
      and character.chronicle_id = p_chronicle_id
      and character.visibility = 'shared'
      and character.archived_at is null
      and (
        character.player_profile_id is null
        or exists (
          select 1 from public.chronicle_invitations pending
          where pending.chronicle_id = p_chronicle_id
            and pending.character_id = character.id
            and pending.status = 'pending'
            and lower(pending.email) = lower(p_email)
            and pending.invited_user_id = character.player_profile_id
        )
      )
    for update;

    if not found then
      raise exception using errcode = '23514', message = 'selected character is not available';
    end if;
  end if;

  select invitation.* into v_invitation
  from public.chronicle_invitations invitation
  where invitation.chronicle_id = p_chronicle_id
    and lower(invitation.email) = lower(p_email)
    and invitation.status = 'pending'
  for update;

  if found then
    update public.chronicle_invitations invitation
    set email = lower(p_email),
        role = v_invitation.role,
        character_id = v_invitation.character_id,
        invited_by = p_actor_id,
        last_sent_at = statement_timestamp()
    where invitation.id = v_invitation.id
    returning invitation.* into v_invitation;
  else
    insert into public.chronicle_invitations (
      chronicle_id, email, role, character_id, status, invited_by, last_sent_at
    ) values (
      p_chronicle_id, lower(p_email), p_role, p_character_id, 'pending', p_actor_id,
      statement_timestamp()
    )
    returning public.chronicle_invitations.* into v_invitation;
  end if;

  select auth_user.id, auth_user.last_sign_in_at
  into v_auth_user_id, v_last_sign_in_at
  from auth.users auth_user
  where lower(auth_user.email) = lower(p_email)
  for update;

  if found then
    select membership.* into v_membership
    from public.memberships membership
    where membership.chronicle_id = p_chronicle_id
      and membership.user_id = v_auth_user_id
    for update;
    v_membership_found := found;

    v_effective_role := case
      when v_membership_found and v_membership.status in ('active', 'invited') then v_membership.role
      else v_invitation.role
    end;
    v_effective_character_id := case
      when v_effective_role = 'player' and v_membership_found
        and v_membership.status in ('active', 'invited') then v_membership.primary_character_id
      when v_effective_role = 'player' then v_invitation.character_id
      else null
    end;
    v_is_accepted := (v_membership_found and v_membership.status = 'active')
      or v_last_sign_in_at is not null;

    insert into public.memberships (
      chronicle_id, user_id, role, status, primary_character_id, invited_by, joined_at, revoked_at
    ) values (
      p_chronicle_id,
      v_auth_user_id,
      v_effective_role,
      case when v_is_accepted then 'active'::public.membership_status
        else 'invited'::public.membership_status end,
      v_effective_character_id,
      p_actor_id,
      case when v_is_accepted then
        coalesce(v_membership.joined_at, v_last_sign_in_at, statement_timestamp()) else null end,
      null
    )
    on conflict on constraint memberships_chronicle_id_user_id_key do update
    set role = excluded.role,
        status = excluded.status,
        primary_character_id = excluded.primary_character_id,
        invited_by = excluded.invited_by,
        joined_at = excluded.joined_at,
        revoked_at = null;

    update public.chronicle_invitations invitation
    set role = v_effective_role,
        character_id = v_effective_character_id,
        status = case when v_is_accepted then 'accepted'::public.invitation_status
          else 'pending'::public.invitation_status end,
        invited_user_id = v_auth_user_id,
        accepted_at = case when v_is_accepted then
          coalesce(v_last_sign_in_at, statement_timestamp()) else null end,
        revoked_at = null
    where invitation.id = v_invitation.id
    returning invitation.* into v_invitation;

    if v_effective_character_id is not null then
      update public.characters character
      set player_profile_id = v_auth_user_id
      where character.id = v_effective_character_id
        and character.chronicle_id = p_chronicle_id;
    end if;
  end if;

  return query
  select v_invitation.id,
         v_invitation.chronicle_id,
         v_invitation.email,
         v_invitation.role,
         v_invitation.character_id,
         v_invitation.status,
         v_invitation.last_sent_at,
         v_invitation.created_at;
end;
$$;

create or replace function public.prepare_chronicle_invitation(
  p_chronicle_id uuid,
  p_actor_id uuid,
  p_invited_user_id uuid,
  p_email text,
  p_role public.app_role,
  p_character_id uuid default null
)
returns table (
  id uuid,
  chronicle_id uuid,
  email text,
  role public.app_role,
  character_id uuid,
  status public.invitation_status,
  last_sent_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last_sign_in_at timestamptz;
  v_membership public.memberships%rowtype;
  v_invitation_id uuid;
  v_effective_role public.app_role;
  v_effective_character_id uuid;
  v_is_accepted boolean;
  v_joined_at timestamptz;
  v_membership_found boolean;
begin
  if p_email is null
     or char_length(p_email) not between 3 and 320
     or position('@' in p_email) <= 1 then
    raise exception using errcode = '22023', message = 'valid invitation email is required';
  end if;

  if (p_role = 'player' and p_character_id is null)
     or (p_role <> 'player' and p_character_id is not null) then
    raise exception using errcode = '22023', message = 'player invitations require one character and staff invitations cannot reserve one';
  end if;

  -- Uses the same tenant lock as role/revocation changes. The auth-user lock
  -- closes the invite-email/first-sign-in race: a sign-in before this lock is
  -- observed here; a sign-in after commit sees both rows in its trigger.
  perform 1
  from public.chronicles chronicle
  where chronicle.id = p_chronicle_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'chronicle not found';
  end if;

  if not exists (
    select 1
    from public.memberships actor
    where actor.chronicle_id = p_chronicle_id
      and actor.user_id = p_actor_id
      and actor.role = 'administrator'
      and actor.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'active administrator access is required';
  end if;

  if p_character_id is not null then
    perform 1
    from public.characters character
    where character.id = p_character_id
      and character.chronicle_id = p_chronicle_id
      and character.visibility = 'shared'
      and character.archived_at is null
      and (character.player_profile_id is null or character.player_profile_id = p_invited_user_id)
      and not exists (
        select 1 from public.chronicle_invitations conflicting
        where conflicting.chronicle_id = p_chronicle_id
          and conflicting.character_id = character.id
          and conflicting.status = 'pending'
          and lower(conflicting.email) <> lower(p_email)
      )
    for update;

    if not found then
      raise exception using errcode = '23514', message = 'selected character is not available';
    end if;
  end if;

  select auth_user.last_sign_in_at into v_last_sign_in_at
  from auth.users auth_user
  where auth_user.id = p_invited_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'invited auth user not found';
  end if;

  select membership.* into v_membership
  from public.memberships membership
  where membership.chronicle_id = p_chronicle_id
    and membership.user_id = p_invited_user_id
  for update;

  v_membership_found := found;

  v_effective_role := case
    -- Existing active/invited membership state is authoritative. In
    -- particular, a resend carrying stale client data must not restore an old
    -- pending role after an administrator changed it atomically below.
    when v_membership_found and v_membership.status in ('active', 'invited') then v_membership.role
    else p_role
  end;
  v_effective_character_id := case
    when v_effective_role = 'player' and v_membership_found
      and v_membership.status in ('active', 'invited') then v_membership.primary_character_id
    when v_effective_role = 'player' then p_character_id
    else null
  end;
  v_is_accepted := (v_membership_found and v_membership.status = 'active')
    or v_last_sign_in_at is not null;
  v_joined_at := case when v_is_accepted then
    coalesce(v_membership.joined_at, v_last_sign_in_at, statement_timestamp())
    else null
  end;

  insert into public.memberships (
    chronicle_id, user_id, role, status, primary_character_id, invited_by, joined_at, revoked_at
  ) values (
    p_chronicle_id,
    p_invited_user_id,
    v_effective_role,
    case when v_is_accepted then 'active'::public.membership_status
      else 'invited'::public.membership_status end,
    v_effective_character_id,
    p_actor_id,
    v_joined_at,
    null
  )
  on conflict on constraint memberships_chronicle_id_user_id_key do update
  set role = excluded.role,
      status = excluded.status,
      primary_character_id = excluded.primary_character_id,
      invited_by = excluded.invited_by,
      joined_at = excluded.joined_at,
      revoked_at = null;

  select invitation.id into v_invitation_id
  from public.chronicle_invitations invitation
  where invitation.chronicle_id = p_chronicle_id
    and lower(invitation.email) = lower(p_email)
    and invitation.status = 'pending'
  for update;

  if found then
    update public.chronicle_invitations invitation
    set email = lower(p_email),
        role = v_effective_role,
        character_id = v_effective_character_id,
        status = case when v_is_accepted then 'accepted'::public.invitation_status
          else 'pending'::public.invitation_status end,
        invited_by = p_actor_id,
        invited_user_id = p_invited_user_id,
        last_sent_at = statement_timestamp(),
        accepted_at = case when v_is_accepted then
          coalesce(v_last_sign_in_at, v_joined_at, statement_timestamp()) else null end,
        revoked_at = null
    where invitation.id = v_invitation_id;
  else
    insert into public.chronicle_invitations (
      chronicle_id, email, role, character_id, status, invited_by, invited_user_id,
      last_sent_at, accepted_at
    ) values (
      p_chronicle_id,
      lower(p_email),
      v_effective_role,
      v_effective_character_id,
      case when v_is_accepted then 'accepted'::public.invitation_status
        else 'pending'::public.invitation_status end,
      p_actor_id,
      p_invited_user_id,
      statement_timestamp(),
      case when v_is_accepted then
        coalesce(v_last_sign_in_at, v_joined_at, statement_timestamp()) else null end
    )
    returning public.chronicle_invitations.id into v_invitation_id;
  end if;

  if v_effective_character_id is not null then
    update public.characters character
    set player_profile_id = p_invited_user_id
    where character.id = v_effective_character_id
      and character.chronicle_id = p_chronicle_id;
  end if;

  return query
  select invitation.id,
         invitation.chronicle_id,
         invitation.email,
         invitation.role,
         invitation.character_id,
         invitation.status,
         invitation.last_sent_at,
         invitation.created_at
  from public.chronicle_invitations invitation
  where invitation.id = v_invitation_id;
end;
$$;

create or replace function public.manage_chronicle_membership(
  p_chronicle_id uuid,
  p_actor_id uuid,
  p_target_user_id uuid,
  p_action text,
  p_role public.app_role default null,
  p_character_id uuid default null
)
returns table (
  id uuid,
  chronicle_id uuid,
  user_id uuid,
  role public.app_role,
  status public.membership_status,
  primary_character_id uuid,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.memberships%rowtype;
  v_active_admins integer;
begin
  -- A row lock on the tenant serializes all administrator removals/demotions,
  -- closing the count-then-update race across concurrent Edge invocations.
  perform 1
  from public.chronicles c
  where c.id = p_chronicle_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'chronicle not found';
  end if;

  if not exists (
    select 1
    from public.memberships actor
    where actor.chronicle_id = p_chronicle_id
      and actor.user_id = p_actor_id
      and actor.role = 'administrator'
      and actor.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'active administrator access is required';
  end if;

  select target.* into v_target
  from public.memberships target
  where target.chronicle_id = p_chronicle_id
    and target.user_id = p_target_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'membership not found';
  end if;

  if p_action not in ('revoke', 'set_role') then
    raise exception using errcode = '22023', message = 'unsupported membership action';
  end if;

  if p_action = 'set_role' and p_role is null then
    raise exception using errcode = '22023', message = 'role is required';
  end if;

  if p_action = 'set_role' and v_target.status <> 'revoked' then
    if p_role = 'player' and v_target.role <> 'player' and p_character_id is null then
      raise exception using errcode = '22023', message = 'changing to player requires a character';
    end if;
    if p_role <> 'player' and p_character_id is not null then
      raise exception using errcode = '22023', message = 'staff roles cannot have a primary character';
    end if;
  end if;

  if p_action = 'set_role' and p_role = 'player' and v_target.role <> 'player' and v_target.status <> 'revoked' then
    perform 1
    from public.characters character
    where character.id = p_character_id
      and character.chronicle_id = p_chronicle_id
      and character.visibility = 'shared'
      and character.archived_at is null
      and character.player_profile_id is null
      and not exists (
        select 1 from public.chronicle_invitations pending
        where pending.chronicle_id = p_chronicle_id
          and pending.character_id = character.id
          and pending.status = 'pending'
      )
    for update;

    if not found then
      raise exception using errcode = '23514', message = 'selected character is not available';
    end if;
  end if;

  if p_action = 'revoke' and p_actor_id = p_target_user_id then
    raise exception using errcode = '23514', message = 'administrators cannot revoke their own membership';
  end if;

  if v_target.status = 'active'
     and v_target.role = 'administrator'
     and (p_action = 'revoke' or p_role <> 'administrator') then
    select count(*)::integer into v_active_admins
    from public.memberships admin_membership
    where admin_membership.chronicle_id = p_chronicle_id
      and admin_membership.role = 'administrator'
      and admin_membership.status = 'active';

    if v_active_admins <= 1 then
      raise exception using errcode = '23514', message = 'the final active administrator cannot be removed';
    end if;
  end if;

  if p_action = 'revoke' then
    update public.memberships membership
    set status = 'revoked',
        primary_character_id = null,
        revoked_at = statement_timestamp()
    where membership.id = v_target.id;

    update public.chronicle_invitations invitation
    set status = 'revoked',
        revoked_at = statement_timestamp()
    where invitation.chronicle_id = p_chronicle_id
      and invitation.invited_user_id = p_target_user_id
      and invitation.status = 'pending';

    update public.characters character
    set player_profile_id = null
    where character.chronicle_id = p_chronicle_id
      and character.player_profile_id = p_target_user_id;
  else
    update public.memberships membership
    set role = p_role,
        primary_character_id = case
          when membership.status = 'revoked' then null
          when p_role = 'player' and v_target.role = 'player' then membership.primary_character_id
          when p_role = 'player' then p_character_id
          else null
        end
    where membership.id = v_target.id;

    -- Keep the pending invitation audit/email source in the same transaction
    -- as the membership role. The resend flow reads this row when choosing the
    -- Auth invitation metadata.
    update public.chronicle_invitations invitation
    set role = p_role,
        character_id = case
          when p_role = 'player' and v_target.role = 'player' then invitation.character_id
          when p_role = 'player' then p_character_id
          else null
        end
    where invitation.chronicle_id = p_chronicle_id
      and invitation.invited_user_id = p_target_user_id
      and invitation.status = 'pending';

    if p_role = 'player' and v_target.role <> 'player' and v_target.status <> 'revoked' then
      update public.characters character
      set player_profile_id = p_target_user_id
      where character.id = p_character_id
        and character.chronicle_id = p_chronicle_id;
    elsif p_role <> 'player' then
      update public.characters character
      set player_profile_id = null
      where character.chronicle_id = p_chronicle_id
        and character.player_profile_id = p_target_user_id;
    end if;
  end if;

  return query
  select membership.id,
         membership.chronicle_id,
         membership.user_id,
         membership.role,
         membership.status,
         membership.primary_character_id,
         membership.updated_at
  from public.memberships membership
  where membership.id = v_target.id;
end;
$$;

create or replace function public.can_read_content(
  p_chronicle_id uuid,
  p_visibility public.content_visibility,
  p_owner_id uuid,
  p_reveal_at timestamptz
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_chronicle_member(p_chronicle_id)
    and case p_visibility
      when 'shared' then true
      when 'private' then
        p_owner_id = (select auth.uid())
        or public.is_chronicle_storyteller(p_chronicle_id)
      when 'storyteller_only' then
        public.is_chronicle_storyteller(p_chronicle_id)
      when 'scheduled_reveal' then
        public.is_chronicle_storyteller(p_chronicle_id)
        or p_reveal_at <= statement_timestamp()
      else false
    end;
$$;

create or replace function public.can_write_content(
  p_chronicle_id uuid,
  p_visibility public.content_visibility,
  p_owner_id uuid,
  p_reveal_at timestamptz
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_chronicle_member(p_chronicle_id)
    and case p_visibility
      when 'shared' then true
      when 'private' then p_owner_id = (select auth.uid())
      when 'storyteller_only' then public.is_chronicle_storyteller(p_chronicle_id)
      when 'scheduled_reveal' then
        public.is_chronicle_storyteller(p_chronicle_id)
        or p_reveal_at <= statement_timestamp()
      else false
    end;
$$;

create or replace function public.shares_active_chronicle(p_other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships mine
    join public.memberships theirs using (chronicle_id)
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = p_other_user_id
      and theirs.status = 'active'
  );
$$;

create or replace function public.can_read_entity(p_entity_type text, p_entity_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_allowed boolean := false;
begin
  case p_entity_type
    when 'session' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.sessions where id = p_entity_id;
    when 'quest' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.quests where id = p_entity_id;
    when 'character' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.characters where id = p_entity_id;
    when 'npc' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.npcs where id = p_entity_id;
    when 'location' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.locations where id = p_entity_id;
    when 'inventory_item' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.inventory_items where id = p_entity_id;
    when 'boon' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.boons where id = p_entity_id;
    when 'wishlist_entry' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.wishlist_entries where id = p_entity_id;
    when 'private_note' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.private_notes where id = p_entity_id;
    when 'homebrew_rule' then
      select public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.homebrew_rules where id = p_entity_id;
    when 'attachment' then
      select upload_status = 'ready'
        and public.can_read_content(chronicle_id, visibility, owner_id, reveal_at)
        and case
          when character_id is not null then public.can_read_entity('character', character_id)
          when npc_id is not null then public.can_read_entity('npc', npc_id)
          when location_id is not null then public.can_read_entity('location', location_id)
          when session_id is not null then public.can_read_entity('session', session_id)
          when quest_id is not null then public.can_read_entity('quest', quest_id)
          when inventory_item_id is not null then public.can_read_entity('inventory_item', inventory_item_id)
          when private_note_id is not null then public.can_read_entity('private_note', private_note_id)
          when homebrew_rule_id is not null then public.can_read_entity('homebrew_rule', homebrew_rule_id)
          else true
        end
      into v_allowed from public.attachments where id = p_entity_id;
    when 'subject' then
      select exists (
        select 1 from public.characters c
        where c.subject_id = p_entity_id
          and public.can_read_content(c.chronicle_id, c.visibility, c.owner_id, c.reveal_at)
        union all
        select 1 from public.npcs n
        where n.subject_id = p_entity_id
          and public.can_read_content(n.chronicle_id, n.visibility, n.owner_id, n.reveal_at)
      ) into v_allowed;
    else
      v_allowed := false;
  end case;

  return coalesce(v_allowed, false);
end;
$$;

create or replace function public.can_write_entity(p_entity_type text, p_entity_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_allowed boolean := false;
begin
  case p_entity_type
    when 'session' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.sessions where id = p_entity_id;
    when 'quest' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.quests where id = p_entity_id;
    when 'character' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.characters where id = p_entity_id;
    when 'npc' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.npcs where id = p_entity_id;
    when 'location' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.locations where id = p_entity_id;
    when 'inventory_item' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.inventory_items where id = p_entity_id;
    when 'boon' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.boons where id = p_entity_id;
    when 'wishlist_entry' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.wishlist_entries where id = p_entity_id;
    when 'private_note' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.private_notes where id = p_entity_id;
    when 'homebrew_rule' then
      select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
      into v_allowed from public.homebrew_rules where id = p_entity_id;
    when 'attachment' then
      select upload_status = 'ready'
        and public.can_write_content(chronicle_id, visibility, owner_id, reveal_at)
        and case
          when character_id is not null then public.can_write_entity('character', character_id)
          when npc_id is not null then public.can_write_entity('npc', npc_id)
          when location_id is not null then public.can_write_entity('location', location_id)
          when session_id is not null then public.can_write_entity('session', session_id)
          when quest_id is not null then public.can_write_entity('quest', quest_id)
          when inventory_item_id is not null then public.can_write_entity('inventory_item', inventory_item_id)
          when private_note_id is not null then public.can_write_entity('private_note', private_note_id)
          when homebrew_rule_id is not null then public.can_write_entity('homebrew_rule', homebrew_rule_id)
          else true
        end
      into v_allowed from public.attachments where id = p_entity_id;
    else
      v_allowed := false;
  end case;

  return coalesce(v_allowed, false);
end;
$$;

create or replace function public.is_entity_currently_shared(
  p_entity_type text,
  p_entity_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shared boolean := false;
begin
  case p_entity_type
    when 'session' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.sessions where id = p_entity_id;
    when 'quest' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.quests where id = p_entity_id;
    when 'character' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.characters where id = p_entity_id;
    when 'npc' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.npcs where id = p_entity_id;
    when 'location' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.locations where id = p_entity_id;
    when 'inventory_item' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.inventory_items where id = p_entity_id;
    when 'boon' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.boons where id = p_entity_id;
    when 'wishlist_entry' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.wishlist_entries where id = p_entity_id;
    when 'homebrew_rule' then
      select visibility = 'shared' and public.is_chronicle_member(chronicle_id)
      into v_shared from public.homebrew_rules where id = p_entity_id;
    when 'attachment' then
      select upload_status = 'ready'
        and visibility = 'shared'
        and public.is_chronicle_member(chronicle_id)
        and case
          when character_id is not null then public.is_entity_currently_shared('character', character_id)
          when npc_id is not null then public.is_entity_currently_shared('npc', npc_id)
          when location_id is not null then public.is_entity_currently_shared('location', location_id)
          when session_id is not null then public.is_entity_currently_shared('session', session_id)
          when quest_id is not null then public.is_entity_currently_shared('quest', quest_id)
          when inventory_item_id is not null then public.is_entity_currently_shared('inventory_item', inventory_item_id)
          when homebrew_rule_id is not null then public.is_entity_currently_shared('homebrew_rule', homebrew_rule_id)
          -- Private notes are never shared; a parentless attachment is eligible.
          when private_note_id is not null then false
          else true
        end
      into v_shared from public.attachments where id = p_entity_id;
    else
      v_shared := false;
  end case;

  return coalesce(v_shared, false);
end;
$$;

create or replace function public.can_read_attachment_parent(
  p_character_id uuid,
  p_npc_id uuid,
  p_location_id uuid,
  p_session_id uuid,
  p_quest_id uuid,
  p_inventory_item_id uuid,
  p_private_note_id uuid,
  p_homebrew_rule_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_character_id is not null then public.can_read_entity('character', p_character_id)
    when p_npc_id is not null then public.can_read_entity('npc', p_npc_id)
    when p_location_id is not null then public.can_read_entity('location', p_location_id)
    when p_session_id is not null then public.can_read_entity('session', p_session_id)
    when p_quest_id is not null then public.can_read_entity('quest', p_quest_id)
    when p_inventory_item_id is not null then public.can_read_entity('inventory_item', p_inventory_item_id)
    when p_private_note_id is not null then public.can_read_entity('private_note', p_private_note_id)
    when p_homebrew_rule_id is not null then public.can_read_entity('homebrew_rule', p_homebrew_rule_id)
    else true
  end;
$$;

create or replace function public.can_write_attachment_parent(
  p_character_id uuid,
  p_npc_id uuid,
  p_location_id uuid,
  p_session_id uuid,
  p_quest_id uuid,
  p_inventory_item_id uuid,
  p_private_note_id uuid,
  p_homebrew_rule_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_character_id is not null then public.can_write_entity('character', p_character_id)
    when p_npc_id is not null then public.can_write_entity('npc', p_npc_id)
    when p_location_id is not null then public.can_write_entity('location', p_location_id)
    when p_session_id is not null then public.can_write_entity('session', p_session_id)
    when p_quest_id is not null then public.can_write_entity('quest', p_quest_id)
    when p_inventory_item_id is not null then public.can_write_entity('inventory_item', p_inventory_item_id)
    when p_private_note_id is not null then public.can_write_entity('private_note', p_private_note_id)
    when p_homebrew_rule_id is not null then public.can_write_entity('homebrew_rule', p_homebrew_rule_id)
    else true
  end;
$$;

-- Atomic create/edit boundary for every parent that owns relationship sets.
-- Both row patches and relationship patches use JSON key-presence semantics:
-- omitted keys remain unchanged on update, while create defaults omitted link
-- sets to empty. Sessions canonically own session_quests and NPCs canonically
-- own npc_locations, avoiding cross-parent stale snapshots of those relations.
-- RLS remains authoritative because this is SECURITY INVOKER. A tenant
-- advisory lock serializes mutations that touch a chronicle's relationship
-- tables.
create or replace function public.save_chronicle_aggregate(
  p_entity_type text,
  p_row jsonb,
  p_links jsonb default '{}'::jsonb,
  p_expected_revision bigint default null,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_is_update boolean;
  v_id uuid;
  v_chronicle_id uuid;
  v_session public.sessions%rowtype;
  v_quest public.quests%rowtype;
  v_note public.private_notes%rowtype;
  v_npc public.npcs%rowtype;
  v_location public.locations%rowtype;
begin
  if p_entity_type not in ('session', 'quest', 'private_note', 'npc', 'location') then
    raise exception using errcode = '22023', message = 'unsupported aggregate entity type';
  end if;
  if jsonb_typeof(p_row) <> 'object' or jsonb_typeof(coalesce(p_links, '{}'::jsonb)) <> 'object' then
    raise exception using errcode = '22023', message = 'aggregate row and links must be JSON objects';
  end if;
  if (p_expected_revision is null) <> (p_expected_updated_at is null) then
    raise exception using errcode = '22023', message = 'revision and updated_at expectations must be supplied together';
  end if;

  v_is_update := p_expected_revision is not null;
  v_id := case
    when nullif(p_row ->> 'id', '') is not null then (p_row ->> 'id')::uuid
    when v_is_update then null
    else gen_random_uuid()
  end;
  if v_id is null then
    raise exception using errcode = '22023', message = 'aggregate update requires row.id';
  end if;
  v_chronicle_id := nullif(p_row ->> 'chronicle_id', '')::uuid;
  if v_chronicle_id is null and v_is_update then
    case p_entity_type
      when 'session' then select chronicle_id into v_chronicle_id from public.sessions where id = v_id;
      when 'quest' then select chronicle_id into v_chronicle_id from public.quests where id = v_id;
      when 'private_note' then select chronicle_id into v_chronicle_id from public.private_notes where id = v_id;
      when 'npc' then select chronicle_id into v_chronicle_id from public.npcs where id = v_id;
      when 'location' then select chronicle_id into v_chronicle_id from public.locations where id = v_id;
    end case;
  end if;
  if v_chronicle_id is null then
    raise exception using errcode = '22023', message = 'aggregate row requires chronicle_id';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_chronicle_id::text, 424242)
  );

  if p_entity_type = 'session' then
    if v_is_update then
      select session.* into v_session
      from public.sessions session
      where session.id = v_id
      for update;
      if not found then
        raise exception using errcode = 'P0002', message = 'session not found or not writable';
      end if;
      if v_session.chronicle_id <> v_chronicle_id then
        raise exception using errcode = '22023', message = 'chronicle_id is immutable';
      end if;
      if v_session.revision <> p_expected_revision
         or v_session.updated_at is distinct from p_expected_updated_at then
        raise exception using errcode = '40001', message = 'stale session aggregate';
      end if;

      update public.sessions session
      set session_number = case when p_row ? 'session_number' then (p_row ->> 'session_number')::integer else v_session.session_number end,
          title = case when p_row ? 'title' then p_row ->> 'title' else v_session.title end,
          session_date = case when p_row ? 'session_date' then (p_row ->> 'session_date')::date else v_session.session_date end,
          summary_markdown = case when p_row ? 'summary_markdown' then coalesce(p_row ->> 'summary_markdown', '') else v_session.summary_markdown end,
          plot_markdown = case when p_row ? 'plot_markdown' then coalesce(p_row ->> 'plot_markdown', '') else v_session.plot_markdown end,
          major_events = case when p_row ? 'major_events' then array(
            select jsonb_array_elements_text(coalesce(p_row -> 'major_events', '[]'::jsonb))
          ) else v_session.major_events end,
          visibility = case when p_row ? 'visibility' then (p_row ->> 'visibility')::public.content_visibility else v_session.visibility end,
          owner_id = case when p_row ? 'owner_id' then nullif(p_row ->> 'owner_id', '')::uuid else v_session.owner_id end,
          reveal_at = case when p_row ? 'reveal_at' then nullif(p_row ->> 'reveal_at', '')::timestamptz else v_session.reveal_at end,
          archived_at = case when p_row ? 'archived_at' then nullif(p_row ->> 'archived_at', '')::timestamptz else v_session.archived_at end
      where session.id = v_id
      returning session.* into v_session;
    else
      insert into public.sessions (
        id, chronicle_id, session_number, title, session_date,
        summary_markdown, plot_markdown, major_events, visibility, owner_id, reveal_at
      ) values (
        v_id,
        v_chronicle_id,
        (p_row ->> 'session_number')::integer,
        p_row ->> 'title',
        (p_row ->> 'session_date')::date,
        coalesce(p_row ->> 'summary_markdown', ''),
        coalesce(p_row ->> 'plot_markdown', ''),
        array(select jsonb_array_elements_text(coalesce(p_row -> 'major_events', '[]'::jsonb))),
        coalesce((p_row ->> 'visibility')::public.content_visibility, 'shared'),
        nullif(p_row ->> 'owner_id', '')::uuid,
        nullif(p_row ->> 'reveal_at', '')::timestamptz
      ) returning * into v_session;
    end if;

    if not v_is_update or p_links ? 'quest_ids' then
      delete from public.session_quests link where link.session_id = v_id;
      insert into public.session_quests (chronicle_id, session_id, quest_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'quest_ids', '[]'::jsonb)) as value) ids;
    end if;
    if not v_is_update or p_links ? 'npc_ids' then
      delete from public.session_npcs link where link.session_id = v_id;
      insert into public.session_npcs (chronicle_id, session_id, npc_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'npc_ids', '[]'::jsonb)) as value) ids;
    end if;
    if not v_is_update or p_links ? 'location_ids' then
      delete from public.session_locations link where link.session_id = v_id;
      insert into public.session_locations (chronicle_id, session_id, location_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'location_ids', '[]'::jsonb)) as value) ids;
    end if;

    return to_jsonb(v_session);
  end if;

  if p_entity_type = 'quest' then
    if p_links ? 'session_ids' then
      raise exception using
        errcode = '22023',
        message = 'session_quests is owned by the session aggregate';
    end if;

    if v_is_update then
      select quest.* into v_quest
      from public.quests quest
      where quest.id = v_id
      for update;
      if not found then
        raise exception using errcode = 'P0002', message = 'quest not found or not writable';
      end if;
      if v_quest.chronicle_id <> v_chronicle_id then
        raise exception using errcode = '22023', message = 'chronicle_id is immutable';
      end if;
      if v_quest.revision <> p_expected_revision
         or v_quest.updated_at is distinct from p_expected_updated_at then
        raise exception using errcode = '40001', message = 'stale quest aggregate';
      end if;

      update public.quests quest
      set title = case when p_row ? 'title' then p_row ->> 'title' else v_quest.title end,
          description_markdown = case when p_row ? 'description_markdown' then coalesce(p_row ->> 'description_markdown', '') else v_quest.description_markdown end,
          status = case when p_row ? 'status' then (p_row ->> 'status')::public.quest_status else v_quest.status end,
          priority = case when p_row ? 'priority' then (p_row ->> 'priority')::public.quest_priority else v_quest.priority end,
          owner_subject_id = case when p_row ? 'owner_subject_id' then nullif(p_row ->> 'owner_subject_id', '')::uuid else v_quest.owner_subject_id end,
          owner_label = case when p_row ? 'owner_label' then coalesce(nullif(p_row ->> 'owner_label', ''), 'Coterie') else v_quest.owner_label end,
          due_at = case when p_row ? 'due_at' then nullif(p_row ->> 'due_at', '')::timestamptz else v_quest.due_at end,
          completed_at = case when p_row ? 'completed_at' then nullif(p_row ->> 'completed_at', '')::timestamptz else v_quest.completed_at end,
          outcome_markdown = case when p_row ? 'outcome_markdown' then nullif(p_row ->> 'outcome_markdown', '') else v_quest.outcome_markdown end,
          visibility = case when p_row ? 'visibility' then (p_row ->> 'visibility')::public.content_visibility else v_quest.visibility end,
          owner_id = case when p_row ? 'owner_id' then nullif(p_row ->> 'owner_id', '')::uuid else v_quest.owner_id end,
          reveal_at = case when p_row ? 'reveal_at' then nullif(p_row ->> 'reveal_at', '')::timestamptz else v_quest.reveal_at end,
          archived_at = case when p_row ? 'archived_at' then nullif(p_row ->> 'archived_at', '')::timestamptz else v_quest.archived_at end
      where quest.id = v_id
      returning quest.* into v_quest;
    else
      insert into public.quests (
        id, chronicle_id, title, description_markdown, status, priority,
        owner_subject_id, owner_label, due_at, completed_at, outcome_markdown,
        visibility, owner_id, reveal_at
      ) values (
        v_id,
        v_chronicle_id,
        p_row ->> 'title',
        coalesce(p_row ->> 'description_markdown', ''),
        coalesce((p_row ->> 'status')::public.quest_status, 'upcoming'),
        coalesce((p_row ->> 'priority')::public.quest_priority, 'normal'),
        nullif(p_row ->> 'owner_subject_id', '')::uuid,
        coalesce(nullif(p_row ->> 'owner_label', ''), 'Coterie'),
        nullif(p_row ->> 'due_at', '')::timestamptz,
        nullif(p_row ->> 'completed_at', '')::timestamptz,
        nullif(p_row ->> 'outcome_markdown', ''),
        coalesce((p_row ->> 'visibility')::public.content_visibility, 'shared'),
        nullif(p_row ->> 'owner_id', '')::uuid,
        nullif(p_row ->> 'reveal_at', '')::timestamptz
      ) returning * into v_quest;
    end if;

    if not v_is_update or p_links ? 'npc_ids' then
      delete from public.quest_npcs link where link.quest_id = v_id;
      insert into public.quest_npcs (chronicle_id, quest_id, npc_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'npc_ids', '[]'::jsonb)) as value) ids;
    end if;
    if not v_is_update or p_links ? 'location_ids' then
      delete from public.quest_locations link where link.quest_id = v_id;
      insert into public.quest_locations (chronicle_id, quest_id, location_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'location_ids', '[]'::jsonb)) as value) ids;
    end if;

    return to_jsonb(v_quest);
  end if;

  if p_entity_type = 'private_note' then
    if v_is_update then
      select note.* into v_note
      from public.private_notes note
      where note.id = v_id
      for update;
      if not found then
        raise exception using errcode = 'P0002', message = 'private note not found or not writable';
      end if;
      if v_note.chronicle_id <> v_chronicle_id then
        raise exception using errcode = '22023', message = 'chronicle_id is immutable';
      end if;
      if v_note.revision <> p_expected_revision
         or v_note.updated_at is distinct from p_expected_updated_at then
        raise exception using errcode = '40001', message = 'stale private-note aggregate';
      end if;

      update public.private_notes note
      set title = case when p_row ? 'title' then p_row ->> 'title' else v_note.title end,
          body_markdown = case when p_row ? 'body_markdown' then coalesce(p_row ->> 'body_markdown', '') else v_note.body_markdown end,
          tags = case when p_row ? 'tags' then array(
            select jsonb_array_elements_text(coalesce(p_row -> 'tags', '[]'::jsonb))
          ) else v_note.tags end,
          pinned = case when p_row ? 'pinned' then coalesce((p_row ->> 'pinned')::boolean, false) else v_note.pinned end,
          owner_id = case when p_row ? 'owner_id' then nullif(p_row ->> 'owner_id', '')::uuid else v_note.owner_id end,
          archived_at = case when p_row ? 'archived_at' then nullif(p_row ->> 'archived_at', '')::timestamptz else v_note.archived_at end
      where note.id = v_id
      returning note.* into v_note;
    else
      insert into public.private_notes (
        id, chronicle_id, title, body_markdown, tags, pinned, owner_id
      ) values (
        v_id,
        v_chronicle_id,
        coalesce(nullif(p_row ->> 'title', ''), 'Untitled note'),
        coalesce(p_row ->> 'body_markdown', ''),
        array(select jsonb_array_elements_text(coalesce(p_row -> 'tags', '[]'::jsonb))),
        coalesce((p_row ->> 'pinned')::boolean, false),
        coalesce(nullif(p_row ->> 'owner_id', '')::uuid, auth.uid())
      ) returning * into v_note;
    end if;

    if not v_is_update or p_links ? 'session_ids' then
      delete from public.note_sessions link where link.note_id = v_id;
      insert into public.note_sessions (chronicle_id, note_id, session_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'session_ids', '[]'::jsonb)) as value) ids;
    end if;
    if not v_is_update or p_links ? 'quest_ids' then
      delete from public.note_quests link where link.note_id = v_id;
      insert into public.note_quests (chronicle_id, note_id, quest_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'quest_ids', '[]'::jsonb)) as value) ids;
    end if;
    if not v_is_update or p_links ? 'npc_ids' then
      delete from public.note_npcs link where link.note_id = v_id;
      insert into public.note_npcs (chronicle_id, note_id, npc_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'npc_ids', '[]'::jsonb)) as value) ids;
    end if;
    if not v_is_update or p_links ? 'location_ids' then
      delete from public.note_locations link where link.note_id = v_id;
      insert into public.note_locations (chronicle_id, note_id, location_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'location_ids', '[]'::jsonb)) as value) ids;
    end if;

    return to_jsonb(v_note);
  end if;

  if p_entity_type = 'npc' then
    if v_is_update then
      select npc.* into v_npc
      from public.npcs npc
      where npc.id = v_id
      for update;
      if not found then
        raise exception using errcode = 'P0002', message = 'NPC not found or not writable';
      end if;
      if v_npc.chronicle_id <> v_chronicle_id then
        raise exception using errcode = '22023', message = 'chronicle_id is immutable';
      end if;
      if v_npc.revision <> p_expected_revision
         or v_npc.updated_at is distinct from p_expected_updated_at then
        raise exception using errcode = '40001', message = 'stale NPC aggregate';
      end if;

      update public.npcs npc
      set name = case when p_row ? 'name' then p_row ->> 'name' else v_npc.name end,
          alias = case when p_row ? 'alias' then nullif(p_row ->> 'alias', '') else v_npc.alias end,
          faction = case when p_row ? 'faction' then nullif(p_row ->> 'faction', '') else v_npc.faction end,
          relationship = case when p_row ? 'relationship' then nullif(p_row ->> 'relationship', '') else v_npc.relationship end,
          status = case when p_row ? 'status' then (p_row ->> 'status')::public.npc_status else v_npc.status end,
          description_markdown = case when p_row ? 'description_markdown' then coalesce(p_row ->> 'description_markdown', '') else v_npc.description_markdown end,
          first_appearance_session_id = case when p_row ? 'first_appearance_session_id' then nullif(p_row ->> 'first_appearance_session_id', '')::uuid else v_npc.first_appearance_session_id end,
          visibility = case when p_row ? 'visibility' then (p_row ->> 'visibility')::public.content_visibility else v_npc.visibility end,
          owner_id = case when p_row ? 'owner_id' then nullif(p_row ->> 'owner_id', '')::uuid else v_npc.owner_id end,
          reveal_at = case when p_row ? 'reveal_at' then nullif(p_row ->> 'reveal_at', '')::timestamptz else v_npc.reveal_at end,
          archived_at = case when p_row ? 'archived_at' then nullif(p_row ->> 'archived_at', '')::timestamptz else v_npc.archived_at end
      where npc.id = v_id
      returning npc.* into v_npc;
    else
      insert into public.npcs (
        id, chronicle_id, subject_id, name, alias, faction, relationship,
        status, description_markdown, first_appearance_session_id,
        visibility, owner_id, reveal_at
      ) values (
        v_id,
        v_chronicle_id,
        coalesce(nullif(p_row ->> 'subject_id', '')::uuid, gen_random_uuid()),
        p_row ->> 'name',
        nullif(p_row ->> 'alias', ''),
        nullif(p_row ->> 'faction', ''),
        nullif(p_row ->> 'relationship', ''),
        coalesce((p_row ->> 'status')::public.npc_status, 'unknown'),
        coalesce(p_row ->> 'description_markdown', ''),
        nullif(p_row ->> 'first_appearance_session_id', '')::uuid,
        coalesce((p_row ->> 'visibility')::public.content_visibility, 'shared'),
        nullif(p_row ->> 'owner_id', '')::uuid,
        nullif(p_row ->> 'reveal_at', '')::timestamptz
      ) returning * into v_npc;
    end if;

    if not v_is_update or p_links ? 'location_ids' then
      delete from public.npc_locations link where link.npc_id = v_id;
      insert into public.npc_locations (chronicle_id, npc_id, location_id, created_by)
      select v_chronicle_id, v_id, value::uuid, auth.uid()
      from (select distinct jsonb_array_elements_text(coalesce(p_links -> 'location_ids', '[]'::jsonb)) as value) ids;
    end if;

    return to_jsonb(v_npc);
  end if;

  if p_links ? 'npc_ids' then
    raise exception using
      errcode = '22023',
      message = 'npc_locations is owned by the NPC aggregate';
  end if;

  if v_is_update then
    select location.* into v_location
    from public.locations location
    where location.id = v_id
    for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'location not found or not writable';
    end if;
    if v_location.chronicle_id <> v_chronicle_id then
      raise exception using errcode = '22023', message = 'chronicle_id is immutable';
    end if;
    if v_location.revision <> p_expected_revision
       or v_location.updated_at is distinct from p_expected_updated_at then
      raise exception using errcode = '40001', message = 'stale location aggregate';
    end if;

    update public.locations location
    set name = case when p_row ? 'name' then p_row ->> 'name' else v_location.name end,
        district = case when p_row ? 'district' then nullif(p_row ->> 'district', '') else v_location.district end,
        status = case when p_row ? 'status' then nullif(p_row ->> 'status', '') else v_location.status end,
        description_markdown = case when p_row ? 'description_markdown' then coalesce(p_row ->> 'description_markdown', '') else v_location.description_markdown end,
        importance_markdown = case when p_row ? 'importance_markdown' then coalesce(p_row ->> 'importance_markdown', '') else v_location.importance_markdown end,
        map_reference = case when p_row ? 'map_reference' then nullif(p_row ->> 'map_reference', '') else v_location.map_reference end,
        visibility = case when p_row ? 'visibility' then (p_row ->> 'visibility')::public.content_visibility else v_location.visibility end,
        owner_id = case when p_row ? 'owner_id' then nullif(p_row ->> 'owner_id', '')::uuid else v_location.owner_id end,
        reveal_at = case when p_row ? 'reveal_at' then nullif(p_row ->> 'reveal_at', '')::timestamptz else v_location.reveal_at end,
        archived_at = case when p_row ? 'archived_at' then nullif(p_row ->> 'archived_at', '')::timestamptz else v_location.archived_at end
    where location.id = v_id
    returning location.* into v_location;
  else
    insert into public.locations (
      id, chronicle_id, name, district, status, description_markdown,
      importance_markdown, map_reference, visibility, owner_id, reveal_at
    ) values (
      v_id,
      v_chronicle_id,
      p_row ->> 'name',
      nullif(p_row ->> 'district', ''),
      nullif(p_row ->> 'status', ''),
      coalesce(p_row ->> 'description_markdown', ''),
      coalesce(p_row ->> 'importance_markdown', ''),
      nullif(p_row ->> 'map_reference', ''),
      coalesce((p_row ->> 'visibility')::public.content_visibility, 'shared'),
      nullif(p_row ->> 'owner_id', '')::uuid,
      nullif(p_row ->> 'reveal_at', '')::timestamptz
    ) returning * into v_location;
  end if;

  return to_jsonb(v_location);
end;
$$;

create or replace function public.search_shared_content(
  p_chronicle_id uuid,
  p_query text,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  entity_type text,
  entity_id uuid,
  title text,
  excerpt text,
  rank real,
  updated_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  with search_query as (
    select websearch_to_tsquery('simple'::regconfig, left(btrim(p_query), 200)) as query
    where char_length(btrim(p_query)) between 1 and 200
  ), matches (entity_type, entity_id, title, excerpt, rank, updated_at) as (
    select 'session'::text, s.id, s.title, left(s.summary_markdown, 280),
      ts_rank(s.shared_search_vector, q.query), s.updated_at
    from public.sessions s cross join search_query q
    where s.chronicle_id = p_chronicle_id
      and s.archived_at is null
      and s.visibility in ('shared', 'scheduled_reveal')
      and s.shared_search_vector @@ q.query
    union all
    select 'quest', x.id, x.title, left(x.description_markdown, 280),
      ts_rank(x.shared_search_vector, q.query), x.updated_at
    from public.quests x cross join search_query q
    where x.chronicle_id = p_chronicle_id
      and x.archived_at is null
      and x.visibility in ('shared', 'scheduled_reveal')
      and x.shared_search_vector @@ q.query
    union all
    select 'npc', n.id, n.name, left(n.description_markdown, 280),
      ts_rank(n.shared_search_vector, q.query), n.updated_at
    from public.npcs n cross join search_query q
    where n.chronicle_id = p_chronicle_id
      and n.archived_at is null
      and n.visibility in ('shared', 'scheduled_reveal')
      and n.shared_search_vector @@ q.query
    union all
    select 'location', l.id, l.name, left(l.description_markdown, 280),
      ts_rank(l.shared_search_vector, q.query), l.updated_at
    from public.locations l cross join search_query q
    where l.chronicle_id = p_chronicle_id
      and l.archived_at is null
      and l.visibility in ('shared', 'scheduled_reveal')
      and l.shared_search_vector @@ q.query
    union all
    select 'homebrew_rule', h.id, h.title, left(h.rule_markdown, 280),
      ts_rank(h.shared_search_vector, q.query), h.updated_at
    from public.homebrew_rules h cross join search_query q
    where h.chronicle_id = p_chronicle_id
      and h.archived_at is null
      and h.visibility in ('shared', 'scheduled_reveal')
      and h.shared_search_vector @@ q.query
    union all
    select 'inventory_item', i.id, i.name, left(i.description_markdown, 280),
      ts_rank(i.shared_search_vector, q.query), i.updated_at
    from public.inventory_items i cross join search_query q
    where i.chronicle_id = p_chronicle_id
      and i.archived_at is null
      and i.visibility in ('shared', 'scheduled_reveal')
      and i.shared_search_vector @@ q.query
  )
  select m.*
  from matches m
  order by m.rank desc, m.updated_at desc, m.entity_type, m.entity_id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.search_private_content(
  p_chronicle_id uuid,
  p_query text,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  entity_type text,
  entity_id uuid,
  title text,
  excerpt text,
  rank real,
  updated_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  with search_query as (
    select websearch_to_tsquery('simple'::regconfig, left(btrim(p_query), 200)) as query
    where char_length(btrim(p_query)) between 1 and 200
  ), matches (entity_type, entity_id, title, excerpt, rank, updated_at) as (
    select 'private_note'::text, n.id, n.title, left(n.body_markdown, 280),
      ts_rank(n.private_search_vector, q.query), n.updated_at
    from public.private_notes n cross join search_query q
    where n.chronicle_id = p_chronicle_id
      and n.owner_id = (select auth.uid())
      and n.archived_at is null
      and n.private_search_vector @@ q.query
    union all
    select 'inventory_item', i.id, i.name, left(i.description_markdown, 280),
      ts_rank(i.private_search_vector, q.query), i.updated_at
    from public.inventory_items i cross join search_query q
    where i.chronicle_id = p_chronicle_id
      and i.owner_id = (select auth.uid())
      and i.visibility = 'private'
      and i.archived_at is null
      and i.private_search_vector @@ q.query
  )
  select m.*
  from matches m
  order by m.rank desc, m.updated_at desc, m.entity_type, m.entity_id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.emit_shared_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_old jsonb;
  v_visibility public.content_visibility;
  v_action public.activity_action;
  v_actor uuid := auth.uid();
  v_title text;
  v_upload_status public.attachment_upload_status;
  v_old_upload_status public.attachment_upload_status;
begin
  if tg_op = 'DELETE' then
    return old;
  end if;

  v_row := to_jsonb(new);
  v_old := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  v_visibility := (v_row ->> 'visibility')::public.content_visibility;

  if tg_argv[0] = 'attachment' then
    v_upload_status := (v_row ->> 'upload_status')::public.attachment_upload_status;
    v_old_upload_status := case
      when tg_op = 'UPDATE' then (v_old ->> 'upload_status')::public.attachment_upload_status
      else null
    end;

    -- Pending/rejected metadata is visible only to its uploader and is never a
    -- shared-feed entity. A service transition to ready emits the first event.
    if v_upload_status <> 'ready' then
      if v_old_upload_status = 'ready' then
        delete from public.activity_events
        where chronicle_id = (v_row ->> 'chronicle_id')::uuid
          and entity_type = 'attachment'
          and entity_id = (v_row ->> 'id')::uuid;
      end if;
      return new;
    end if;

    if v_old_upload_status is distinct from 'ready' then
      v_actor := (v_row ->> 'uploader_id')::uuid;
    end if;
  end if;

  -- If formerly shared content becomes private/secret/scheduled, retire every
  -- historical feed entry before returning. Private state can never linger in
  -- a shared feed, even after a visibility transition by a service operation.
  if tg_op = 'UPDATE'
     and (v_old ->> 'visibility') = 'shared'
     and v_visibility <> 'shared' then
    delete from public.activity_events
    where chronicle_id = (v_row ->> 'chronicle_id')::uuid
      and entity_type = tg_argv[0]
      and entity_id = (v_row ->> 'id')::uuid;
    return new;
  end if;

  -- No service/seed event and no non-shared event can enter the shared feed.
  if v_actor is null or v_visibility <> 'shared' then
    return new;
  end if;

  if tg_op = 'INSERT'
     or (tg_argv[0] = 'attachment' and v_old_upload_status is distinct from 'ready') then
    v_action := 'created';
  elsif (v_old ->> 'archived_at') is null and (v_row ->> 'archived_at') is not null then
    v_action := 'archived';
  elsif (v_old ->> 'archived_at') is not null and (v_row ->> 'archived_at') is null then
    v_action := 'restored';
  else
    v_action := 'updated';
  end if;

  v_title := left(coalesce(
    nullif(v_row ->> 'title', ''),
    nullif(v_row ->> 'name', ''),
    nullif(v_row ->> 'character_name', ''),
    'Untitled'
  ), 200);

  insert into public.activity_events (
    chronicle_id, actor_id, entity_type, entity_id, action, title, source_visibility
  ) values (
    (v_row ->> 'chronicle_id')::uuid,
    v_actor,
    tg_argv[0],
    (v_row ->> 'id')::uuid,
    v_action,
    v_title,
    'shared'
  );

  return new;
end;
$$;

create trigger sessions_emit_shared_activity
after insert or update on public.sessions
for each row execute function public.emit_shared_activity('session');

create trigger quests_emit_shared_activity
after insert or update on public.quests
for each row execute function public.emit_shared_activity('quest');

create trigger characters_emit_shared_activity
after insert or update on public.characters
for each row execute function public.emit_shared_activity('character');

create trigger npcs_emit_shared_activity
after insert or update on public.npcs
for each row execute function public.emit_shared_activity('npc');

create trigger locations_emit_shared_activity
after insert or update on public.locations
for each row execute function public.emit_shared_activity('location');

create trigger inventory_emit_shared_activity
after insert or update on public.inventory_items
for each row execute function public.emit_shared_activity('inventory_item');

create trigger boons_emit_shared_activity
after insert or update on public.boons
for each row execute function public.emit_shared_activity('boon');

create trigger wishlist_emit_shared_activity
after insert or update on public.wishlist_entries
for each row execute function public.emit_shared_activity('wishlist_entry');

create trigger homebrew_emit_shared_activity
after insert or update on public.homebrew_rules
for each row execute function public.emit_shared_activity('homebrew_rule');

create trigger attachments_emit_shared_activity
after insert or update on public.attachments
for each row execute function public.emit_shared_activity('attachment');

comment on function public.search_shared_content(uuid, text, integer, integer) is
  'RLS-filtered search over shared/scheduled sessions, quests, NPCs, locations, rules, and inventory. Private vectors are physically excluded.';

comment on function public.search_private_content(uuid, text, integer, integer) is
  'Owner-only search over private notes and private inventory. Storyteller read access does not broaden this search.';

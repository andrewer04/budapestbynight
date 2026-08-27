-- Player-owned ghouls retain the invitation character as the canonical
-- membership identity while allowing players to manage additional retainers.

create type public.character_kind as enum ('player_character', 'ghoul');

alter table public.characters
  add column character_kind public.character_kind not null default 'player_character',
  add column ghoul_master_character_id uuid;

alter table public.characters
  add constraint characters_ghoul_master_fk
  foreign key (chronicle_id, ghoul_master_character_id)
  references public.characters (chronicle_id, id)
  on delete restrict
  deferrable initially deferred,
  add constraint characters_ghoul_shape_check check (
    (character_kind = 'player_character' and ghoul_master_character_id is null)
    or character_kind = 'ghoul'
  );

create index characters_ghoul_master_idx
  on public.characters (chronicle_id, ghoul_master_character_id)
  where ghoul_master_character_id is not null;

create or replace function public.validate_character_ghoul_ownership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.character_kind = 'player_character' then
    if new.ghoul_master_character_id is not null then
      raise exception using
        errcode = '23514',
        message = 'regular player characters cannot have a ghoul master';
    end if;
    return new;
  end if;

  -- Trusted membership revocation and staff conversion already clear the
  -- authoritative player link. Normalize the dependent master link in the
  -- same row update so those existing atomic workflows remain valid.
  if new.player_profile_id is null
     and old.player_profile_id is not null
     and new.player_profile_id is distinct from old.player_profile_id then
    new.ghoul_master_character_id := null;
  end if;

  if (new.player_profile_id is null) <> (new.ghoul_master_character_id is null) then
    raise exception using
      errcode = '23514',
      message = 'an assigned ghoul requires both a player and a primary character';
  end if;

  if new.player_profile_id is not null
     and (
       tg_op = 'INSERT'
       or new.chronicle_id is distinct from old.chronicle_id
       or new.character_kind is distinct from old.character_kind
       or new.player_profile_id is distinct from old.player_profile_id
       or new.ghoul_master_character_id is distinct from old.ghoul_master_character_id
     )
     and not exists (
       select 1
       from public.memberships membership
       join public.characters primary_character
         on primary_character.chronicle_id = membership.chronicle_id
        and primary_character.id = membership.primary_character_id
       where membership.chronicle_id = new.chronicle_id
         and membership.user_id = new.player_profile_id
         and membership.role = 'player'
         and membership.status = 'active'
         and membership.primary_character_id = new.ghoul_master_character_id
         and primary_character.character_kind = 'player_character'
         and primary_character.player_profile_id = new.player_profile_id
     ) then
    raise exception using
      errcode = '23514',
      message = 'a ghoul must belong to an active player and that player''s primary character';
  end if;

  return new;
end;
$$;

create trigger a1_characters_validate_ghoul_ownership
before insert or update of chronicle_id, character_kind, player_profile_id, ghoul_master_character_id
on public.characters
for each row execute function public.validate_character_ghoul_ownership();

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
        and character.character_kind = 'player_character'
        and character.player_profile_id = v_membership.user_id
    ) then
      raise exception using errcode = '23514', message = 'primary character must be a regular character belonging to the player membership';
    end if;
  elsif v_membership.primary_character_id is not null then
    raise exception using errcode = '23514', message = 'staff and revoked memberships cannot have a primary character';
  end if;

  return null;
end;
$$;

create or replace function public.validate_invitation_character_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'player'
     and new.character_id is not null
     and not exists (
       select 1
       from public.characters character
       where character.chronicle_id = new.chronicle_id
         and character.id = new.character_id
         and character.character_kind = 'player_character'
     ) then
    raise exception using
      errcode = '23514',
      message = 'player invitations require a regular player character';
  end if;
  return new;
end;
$$;

create trigger a0_invitations_validate_character_kind
before insert or update of chronicle_id, role, character_id
on public.chronicle_invitations
for each row execute function public.validate_invitation_character_kind();

create or replace function public.is_chronicle_character_staff(p_chronicle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships membership
    where membership.chronicle_id = p_chronicle_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'active'
      and membership.role in ('storyteller', 'administrator')
  );
$$;

create or replace function public.can_write_character(
  p_chronicle_id uuid,
  p_visibility public.content_visibility,
  p_owner_id uuid,
  p_reveal_at timestamptz,
  p_character_kind public.character_kind,
  p_player_profile_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_write_content(p_chronicle_id, p_visibility, p_owner_id, p_reveal_at)
    and (
      p_character_kind = 'player_character'
      or p_player_profile_id = (select auth.uid())
      or public.is_chronicle_character_staff(p_chronicle_id)
    );
$$;

drop policy characters_insert_writable on public.characters;
create policy characters_insert_writable
on public.characters for insert to authenticated
with check (
  created_by = (select auth.uid())
  and character_kind = 'player_character'
  and (select public.can_write_content(chronicle_id, visibility, owner_id, reveal_at))
);

drop policy characters_update_writable on public.characters;
create policy characters_update_writable
on public.characters for update to authenticated
using ((select public.can_write_character(
  chronicle_id,
  visibility,
  owner_id,
  reveal_at,
  character_kind,
  player_profile_id
)))
with check ((select public.can_write_character(
  chronicle_id,
  visibility,
  owner_id,
  reveal_at,
  character_kind,
  player_profile_id
)));

create or replace function public.create_my_ghoul(
  p_chronicle_id uuid,
  p_character_name text,
  p_clan text default null,
  p_description_markdown text default '',
  p_background_markdown text default '',
  p_known_connections_markdown text default ''
)
returns public.characters
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_membership public.memberships%rowtype;
  v_ghoul public.characters%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'authentication is required';
  end if;

  perform 1 from public.chronicles chronicle
  where chronicle.id = p_chronicle_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'chronicle not found';
  end if;

  select membership.* into v_membership
  from public.memberships membership
  where membership.chronicle_id = p_chronicle_id
    and membership.user_id = v_user_id
    and membership.role = 'player'
    and membership.status = 'active'
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'active player membership is required';
  end if;

  perform 1
  from public.characters primary_character
  where primary_character.chronicle_id = p_chronicle_id
    and primary_character.id = v_membership.primary_character_id
    and primary_character.character_kind = 'player_character'
    and primary_character.player_profile_id = v_user_id
    and primary_character.visibility = 'shared'
    and primary_character.archived_at is null
  for update;

  if not found then
    raise exception using errcode = '23514', message = 'an active shared primary character is required';
  end if;

  insert into public.characters (
    chronicle_id,
    player_profile_id,
    character_kind,
    ghoul_master_character_id,
    character_name,
    clan,
    description_markdown,
    background_markdown,
    known_connections_markdown,
    visibility,
    created_by
  ) values (
    p_chronicle_id,
    v_user_id,
    'ghoul',
    v_membership.primary_character_id,
    trim(p_character_name),
    nullif(trim(p_clan), ''),
    coalesce(p_description_markdown, ''),
    coalesce(p_background_markdown, ''),
    coalesce(p_known_connections_markdown, ''),
    'shared',
    v_user_id
  )
  returning * into v_ghoul;

  return v_ghoul;
end;
$$;

create or replace function public.claim_my_ghoul(
  p_chronicle_id uuid,
  p_ghoul_id uuid
)
returns public.characters
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_membership public.memberships%rowtype;
  v_ghoul public.characters%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'authentication is required';
  end if;

  perform 1 from public.chronicles chronicle
  where chronicle.id = p_chronicle_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'chronicle not found';
  end if;

  select membership.* into v_membership
  from public.memberships membership
  where membership.chronicle_id = p_chronicle_id
    and membership.user_id = v_user_id
    and membership.role = 'player'
    and membership.status = 'active'
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'active player membership is required';
  end if;

  perform 1
  from public.characters primary_character
  where primary_character.chronicle_id = p_chronicle_id
    and primary_character.id = v_membership.primary_character_id
    and primary_character.character_kind = 'player_character'
    and primary_character.player_profile_id = v_user_id
    and primary_character.visibility = 'shared'
    and primary_character.archived_at is null
  for update;

  if not found then
    raise exception using errcode = '23514', message = 'an active shared primary character is required';
  end if;

  select character.* into v_ghoul
  from public.characters character
  where character.chronicle_id = p_chronicle_id
    and character.id = p_ghoul_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'ghoul not found';
  end if;
  if v_ghoul.character_kind <> 'ghoul'
     or v_ghoul.visibility <> 'shared'
     or v_ghoul.archived_at is not null then
    raise exception using errcode = '23514', message = 'only an active shared ghoul may be claimed';
  end if;
  if v_ghoul.player_profile_id is not null or v_ghoul.ghoul_master_character_id is not null then
    raise exception using errcode = '23505', message = 'ghoul is already assigned';
  end if;

  update public.characters character
  set player_profile_id = v_user_id,
      ghoul_master_character_id = v_membership.primary_character_id
  where character.id = v_ghoul.id
  returning * into v_ghoul;

  return v_ghoul;
end;
$$;

create or replace function public.release_my_ghoul(
  p_chronicle_id uuid,
  p_ghoul_id uuid
)
returns public.characters
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_membership public.memberships%rowtype;
  v_ghoul public.characters%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'authentication is required';
  end if;

  perform 1 from public.chronicles chronicle
  where chronicle.id = p_chronicle_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'chronicle not found';
  end if;

  select membership.* into v_membership
  from public.memberships membership
  where membership.chronicle_id = p_chronicle_id
    and membership.user_id = v_user_id
    and membership.role = 'player'
    and membership.status = 'active'
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'active player membership is required';
  end if;

  select character.* into v_ghoul
  from public.characters character
  where character.chronicle_id = p_chronicle_id
    and character.id = p_ghoul_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'ghoul not found';
  end if;
  if v_ghoul.character_kind <> 'ghoul'
     or v_ghoul.player_profile_id is distinct from v_user_id
     or v_ghoul.ghoul_master_character_id is distinct from v_membership.primary_character_id then
    raise exception using errcode = '42501', message = 'only the owning player may release this ghoul';
  end if;

  update public.characters character
  set player_profile_id = null,
      ghoul_master_character_id = null
  where character.id = v_ghoul.id
  returning * into v_ghoul;

  return v_ghoul;
end;
$$;

revoke all on function public.create_my_ghoul(uuid, text, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.claim_my_ghoul(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.release_my_ghoul(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.is_chronicle_character_staff(uuid) from public, anon, authenticated, service_role;
revoke all on function public.can_write_character(uuid, public.content_visibility, uuid, timestamptz, public.character_kind, uuid) from public, anon, authenticated, service_role;

grant usage on type public.character_kind to authenticated;
grant execute on function public.create_my_ghoul(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.claim_my_ghoul(uuid, uuid) to authenticated;
grant execute on function public.release_my_ghoul(uuid, uuid) to authenticated;
grant execute on function public.is_chronicle_character_staff(uuid) to authenticated;
grant execute on function public.can_write_character(uuid, public.content_visibility, uuid, timestamptz, public.character_kind, uuid) to authenticated;

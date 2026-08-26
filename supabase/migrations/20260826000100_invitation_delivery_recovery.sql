-- Persist an administrator-approved invitation before Auth sends any email.
-- This closes the failure window where inviteUserByEmail succeeds but the
-- later membership write fails, leaving a usable Auth identity without portal
-- access.

create or replace function public.reserve_chronicle_invitation(
  p_chronicle_id uuid,
  p_actor_id uuid,
  p_email text,
  p_role public.app_role
)
returns table (
  id uuid,
  chronicle_id uuid,
  email text,
  role public.app_role,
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
begin
  if p_email is null
     or char_length(p_email) not between 3 and 320
     or position('@' in p_email) <= 1 then
    raise exception using errcode = '22023', message = 'valid invitation email is required';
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

  select invitation.* into v_invitation
  from public.chronicle_invitations invitation
  where invitation.chronicle_id = p_chronicle_id
    and lower(invitation.email) = lower(p_email)
    and invitation.status = 'pending'
  for update;

  if found then
    update public.chronicle_invitations invitation
    set email = lower(p_email),
        -- The stored role is authoritative for resends. Role changes use the
        -- locked membership-management RPC and update both rows together.
        role = v_invitation.role,
        invited_by = p_actor_id,
        last_sent_at = statement_timestamp()
    where invitation.id = v_invitation.id
    returning invitation.* into v_invitation;
  else
    insert into public.chronicle_invitations (
      chronicle_id, email, role, status, invited_by, last_sent_at
    ) values (
      p_chronicle_id, lower(p_email), p_role, 'pending', p_actor_id,
      statement_timestamp()
    )
    returning public.chronicle_invitations.* into v_invitation;
  end if;

  return query
  select v_invitation.id,
         v_invitation.chronicle_id,
         v_invitation.email,
         v_invitation.role,
         v_invitation.status,
         v_invitation.last_sent_at,
         v_invitation.created_at;
end;
$$;

-- A newly created Auth identity claims any durable invitation for its email.
-- It remains invited until the first successful sign-in.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
  v_character_name text;
begin
  v_display_name := nullif(btrim(new.raw_user_meta_data ->> 'display_name'), '');
  v_character_name := nullif(btrim(new.raw_user_meta_data ->> 'character_name'), '');

  insert into public.profiles (id, display_name, character_name, onboarding_completed)
  values (
    new.id,
    left(coalesce(v_display_name, nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New player'), 100),
    left(v_character_name, 100),
    v_display_name is not null and v_character_name is not null
  )
  on conflict (id) do nothing;

  insert into public.memberships (
    chronicle_id, user_id, role, status, invited_by, joined_at, revoked_at
  )
  select invitation.chronicle_id,
         new.id,
         invitation.role,
         'invited'::public.membership_status,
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

  return new;
end;
$$;

-- The first successful sign-in also claims an unbound reservation. This is
-- needed when the Auth identity existed before the chronicle invitation.
create or replace function public.handle_auth_user_first_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.last_sign_in_at is null and new.last_sign_in_at is not null then
    insert into public.memberships (
      chronicle_id, user_id, role, status, invited_by, joined_at, revoked_at
    )
    select invitation.chronicle_id,
           new.id,
           invitation.role,
           'active'::public.membership_status,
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

    -- Retain compatibility with invitations prepared by earlier deployments.
    update public.chronicle_invitations
    set status = 'accepted',
        accepted_at = new.last_sign_in_at
    where invited_user_id = new.id
      and status = 'pending';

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

revoke all on function public.reserve_chronicle_invitation(uuid, uuid, text, public.app_role)
from public, anon, authenticated;
grant execute on function public.reserve_chronicle_invitation(uuid, uuid, text, public.app_role)
to service_role;

-- Invitation preparation is now entirely behind SECURITY DEFINER functions.
revoke insert on public.profiles from service_role;

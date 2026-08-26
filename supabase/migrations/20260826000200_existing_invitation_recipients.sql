-- Reconcile invitations for Auth identities that already existed (and may
-- already have signed in) before an administrator granted chronicle access.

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
  v_auth_user_id uuid;
  v_last_sign_in_at timestamptz;
  v_membership public.memberships%rowtype;
  v_membership_found boolean;
  v_effective_role public.app_role;
  v_is_accepted boolean;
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

  select auth_user.id, auth_user.last_sign_in_at
  into v_auth_user_id, v_last_sign_in_at
  from auth.users auth_user
  where lower(auth_user.email) = lower(p_email)
  for update;

  if found then
    insert into public.profiles (id, display_name, character_name, onboarding_completed)
    select auth_user.id,
           left(coalesce(nullif(split_part(coalesce(auth_user.email, ''), '@', 1), ''), 'New player'), 100),
           null,
           false
    from auth.users auth_user
    where auth_user.id = v_auth_user_id
    on conflict on constraint profiles_pkey do nothing;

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
    v_is_accepted := (v_membership_found and v_membership.status = 'active')
      or v_last_sign_in_at is not null;

    insert into public.memberships (
      chronicle_id, user_id, role, status, invited_by, joined_at, revoked_at
    ) values (
      p_chronicle_id,
      v_auth_user_id,
      v_effective_role,
      case when v_is_accepted then 'active'::public.membership_status
        else 'invited'::public.membership_status end,
      p_actor_id,
      case when v_is_accepted then
        coalesce(v_membership.joined_at, v_last_sign_in_at, statement_timestamp()) else null end,
      null
    )
    on conflict on constraint memberships_chronicle_id_user_id_key do update
    set role = excluded.role,
        status = excluded.status,
        invited_by = excluded.invited_by,
        joined_at = excluded.joined_at,
        revoked_at = null;

    update public.chronicle_invitations invitation
    set role = v_effective_role,
        status = case when v_is_accepted then 'accepted'::public.invitation_status
          else 'pending'::public.invitation_status end,
        invited_user_id = v_auth_user_id,
        accepted_at = case when v_is_accepted then
          coalesce(v_last_sign_in_at, statement_timestamp()) else null end,
        revoked_at = null
    where invitation.id = v_invitation.id
    returning invitation.* into v_invitation;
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

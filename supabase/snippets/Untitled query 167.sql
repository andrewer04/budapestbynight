begin;

insert into public.memberships (chronicle_id, user_id, role, status, joined_at)
values (
  '10000000-0000-4000-8000-000000000001',
  '61cdb3d7-c5f5-4359-9a62-323392caf140',
  'administrator',
  'active',
  now()
)
on conflict (chronicle_id, user_id) do update
set role = 'administrator', status = 'active', revoked_at = null;

update public.characters
set player_profile_id = '61cdb3d7-c5f5-4359-9a62-323392caf140'
where id = '30000000-0000-4000-8000-000000000001'
  and player_profile_id is null;

commit;

begin;

set local search_path = public, extensions;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('e0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ghoul-a@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Ghoul Player A"}', now(), now()),
  ('e0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ghoul-b@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Ghoul Player B"}', now(), now()),
  ('e0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ghoul-admin@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Ghoul Admin"}', now(), now()),
  ('e0000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ghoul-story@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Ghoul Storyteller"}', now(), now());

insert into public.chronicles (id, slug, name, created_by) values
  ('e1000000-0000-4000-8000-000000000001', 'ghoul-chronicle-a', 'Ghoul Chronicle A', 'e0000000-0000-4000-8000-000000000003'),
  ('e1000000-0000-4000-8000-000000000002', 'ghoul-chronicle-b', 'Ghoul Chronicle B', 'e0000000-0000-4000-8000-000000000003');

insert into public.memberships (chronicle_id, user_id, role, status, joined_at) values
  ('e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'player', 'active', now()),
  ('e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'player', 'active', now()),
  ('e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000003', 'administrator', 'active', now()),
  ('e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000004', 'storyteller', 'active', now());

insert into public.characters (id, chronicle_id, player_profile_id, character_name) values
  ('e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Primary A'),
  ('e2000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'Primary B'),
  ('e2000000-0000-4000-8000-000000000010', 'e1000000-0000-4000-8000-000000000001', null, 'Unassigned Ghoul');

update public.characters
set character_kind = 'ghoul'
where id = 'e2000000-0000-4000-8000-000000000010';

update public.memberships
set primary_character_id = case user_id
  when 'e0000000-0000-4000-8000-000000000001' then 'e2000000-0000-4000-8000-000000000001'::uuid
  when 'e0000000-0000-4000-8000-000000000002' then 'e2000000-0000-4000-8000-000000000002'::uuid
end
where user_id in ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002');

set constraints memberships_validate_primary_character immediate;

select plan(27);

select ok(pg_catalog.has_function_privilege('authenticated', 'public.create_my_ghoul(uuid,text,text,text,text,text)', 'execute'), 'authenticated players may call ghoul creation');
select ok(pg_catalog.has_function_privilege('authenticated', 'public.claim_my_ghoul(uuid,uuid)', 'execute'), 'authenticated players may call ghoul claiming');
select ok(pg_catalog.has_function_privilege('authenticated', 'public.release_my_ghoul(uuid,uuid)', 'execute'), 'authenticated players may call ghoul release');
select ok(
  not pg_catalog.has_column_privilege('authenticated', 'public.characters', 'player_profile_id', 'update')
  and not pg_catalog.has_column_privilege('authenticated', 'public.characters', 'ghoul_master_character_id', 'update'),
  'browser grants do not expose authoritative ghoul ownership columns'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);

select lives_ok(
  $$ select (public.create_my_ghoul('e1000000-0000-4000-8000-000000000001', 'Created Ghoul', 'Retainer', 'Driver', '', '')).id $$,
  'active Player creates an owned ghoul'
);
select ok(
  exists (
    select 1 from public.characters character
    where character.character_name = 'Created Ghoul'
      and character.character_kind = 'ghoul'
      and character.player_profile_id = 'e0000000-0000-4000-8000-000000000001'
      and character.ghoul_master_character_id = 'e2000000-0000-4000-8000-000000000001'
  ),
  'created ghoul is linked to the caller and invitation primary character'
);
select lives_ok(
  $$ select (public.claim_my_ghoul('e1000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000010')).id $$,
  'Player claims an unassigned ghoul'
);
select ok(
  exists (
    select 1 from public.characters
    where id = 'e2000000-0000-4000-8000-000000000010'
      and player_profile_id = 'e0000000-0000-4000-8000-000000000001'
      and ghoul_master_character_id = 'e2000000-0000-4000-8000-000000000001'
  ),
  'claim writes both ownership links atomically'
);

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000002', true);
select throws_ok(
  $$ select public.claim_my_ghoul('e1000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000010') $$,
  '23505', null, 'a second player cannot win an already completed claim'
);

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);
select lives_ok(
  $$ select (public.release_my_ghoul('e1000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000010')).id $$,
  'owning Player releases a ghoul'
);
select ok(
  exists (
    select 1 from public.characters
    where id = 'e2000000-0000-4000-8000-000000000010'
      and player_profile_id is null
      and ghoul_master_character_id is null
      and archived_at is null
  ),
  'release preserves the profile as an active unassigned ghoul'
);
select throws_ok(
  $$ select public.claim_my_ghoul('e1000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000002') $$,
  '23514', null, 'regular player characters cannot be claimed as ghouls'
);

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000004', true);
select throws_ok(
  $$ select public.create_my_ghoul('e1000000-0000-4000-8000-000000000001', 'Staff Ghoul', null, '', '', '') $$,
  '42501', null, 'staff cannot create a self-owned ghoul'
);

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);
select throws_ok(
  $$ select public.claim_my_ghoul('e1000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000010') $$,
  '42501', null, 'claiming requires an active Player membership in the requested chronicle'
);

reset role;
select set_config('request.jwt.claims', '{}', true);
select set_config('request.jwt.claim.sub', '', true);
select throws_ok(
  $$ update public.characters
     set player_profile_id = 'e0000000-0000-4000-8000-000000000001', ghoul_master_character_id = 'e2000000-0000-4000-8000-000000000002'
     where id = 'e2000000-0000-4000-8000-000000000010' $$,
  '23514', null, 'database invariant rejects a ghoul linked to another player''s primary character'
);
select throws_ok(
  $$ insert into public.chronicle_invitations (chronicle_id, email, role, character_id, invited_by)
     values ('e1000000-0000-4000-8000-000000000001', 'ghoul-invite@example.invalid', 'player', 'e2000000-0000-4000-8000-000000000010', 'e0000000-0000-4000-8000-000000000003') $$,
  '23514', null, 'ghouls cannot back Player invitations'
);
select throws_ok(
  $$ update public.memberships
     set primary_character_id = 'e2000000-0000-4000-8000-000000000010'
     where chronicle_id = 'e1000000-0000-4000-8000-000000000001'
       and user_id = 'e0000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'ghouls cannot become membership primary characters'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);
select lives_ok(
  $$ update public.characters set description_markdown = 'Owner edit' where character_name = 'Created Ghoul' $$,
  'owning player may edit their ghoul profile'
);

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000002', true);
update public.characters set description_markdown = 'Unauthorized edit' where character_name = 'Created Ghoul';
select is((select description_markdown from public.characters where character_name = 'Created Ghoul'), 'Owner edit', 'unrelated player cannot edit another player''s ghoul');

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000004', true);
select lives_ok($$ update public.characters set description_markdown = 'Storyteller edit' where character_name = 'Created Ghoul' $$, 'Storyteller may edit any ghoul profile');

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000003', true);
select lives_ok($$ update public.characters set description_markdown = 'Administrator edit' where character_name = 'Created Ghoul' $$, 'administrator may edit any ghoul profile');

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000002', true);
select throws_ok(
  $$ update public.characters set player_profile_id = 'e0000000-0000-4000-8000-000000000002' where id = 'e2000000-0000-4000-8000-000000000010' $$,
  '42501', null, 'browser cannot bypass RPC ownership management'
);
select lives_ok(
  $$ update public.characters set description_markdown = 'Collaborative edit' where id = 'e2000000-0000-4000-8000-000000000001' $$,
  'regular shared character profiles retain collaborative editing'
);
select is((select description_markdown from public.characters where id = 'e2000000-0000-4000-8000-000000000001'), 'Collaborative edit', 'regular character edit is persisted');

select lives_ok(
  $$ select public.claim_my_ghoul('e1000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000010') $$,
  'second player may claim the released ghoul'
);

reset role;
select set_config('request.jwt.claims', '{}', true);
select set_config('request.jwt.claim.sub', '', true);
select lives_ok(
  $$ select * from public.manage_chronicle_membership(
    'e1000000-0000-4000-8000-000000000001',
    'e0000000-0000-4000-8000-000000000003',
    'e0000000-0000-4000-8000-000000000002',
    'set_role',
    'storyteller',
    null
  ) $$,
  'converting a Player to staff succeeds with owned ghouls'
);
select ok(
  exists (
    select 1 from public.characters
    where id = 'e2000000-0000-4000-8000-000000000010'
      and player_profile_id is null
      and ghoul_master_character_id is null
  ),
  'staff conversion releases owned ghouls and their master links atomically'
);

select * from finish();
rollback;

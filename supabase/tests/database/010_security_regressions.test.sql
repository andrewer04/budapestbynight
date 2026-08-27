begin;

set local search_path = public, extensions;

-- Dedicated identities keep this suite independent from the broader RLS test.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('a0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'security-a@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Security A"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'security-b@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Security B"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'security-outsider@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Security Outsider"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'security-admin@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Security Admin"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'security-storyteller@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Security Storyteller"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'security-invited-admin@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Invited Admin"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'security-second-admin@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Second Admin"}', now(), now()),
  ('a0000000-0000-4000-8000-000000000008', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'security-accept@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Accepting User"}', now(), now());

insert into public.chronicles (id, slug, name) values
  ('a1000000-0000-4000-8000-000000000001', 'security-chronicle-a', 'Security Chronicle A'),
  ('a1000000-0000-4000-8000-000000000002', 'security-chronicle-b', 'Security Chronicle B');

insert into public.memberships (chronicle_id, user_id, role, status, joined_at) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'player', 'active', now()),
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'player', 'active', now()),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'player', 'active', now()),
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'administrator', 'active', now()),
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000005', 'storyteller', 'active', now()),
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000006', 'administrator', 'invited', null),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000008', 'player', 'invited', null);

insert into public.characters (id, chronicle_id, character_name) values
  ('a2500000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Administrator demotion character'),
  ('a2500000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002', 'Accepting character');

insert into public.chronicle_invitations (
  id, chronicle_id, email, role, character_id, status, invited_by, invited_user_id
) values
  ('a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'security-invited-admin@example.invalid', 'administrator', null, 'pending', 'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000006'),
  ('a2000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002', 'security-accept@example.invalid', 'player', 'a2500000-0000-4000-8000-000000000002', 'pending', 'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000008');

-- Simulate the magic-link acceptance transition.
update auth.users
set last_sign_in_at = now()
where id = 'a0000000-0000-4000-8000-000000000008';

insert into public.sessions (
  id, chronicle_id, session_number, title, session_date, summary_markdown,
  visibility, owner_id, reveal_at, created_by
) values
  ('a3000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 1, 'Security shared session', '2026-08-01', 'shared', 'shared', null, null, 'a0000000-0000-4000-8000-000000000001'),
  ('a3000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 2, 'Security future reveal', '2026-08-02', 'future', 'scheduled_reveal', null, now() + interval '1 day', 'a0000000-0000-4000-8000-000000000005'),
  ('a3000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', 3, 'Security past reveal', '2026-08-03', 'past', 'scheduled_reveal', null, now() - interval '1 day', 'a0000000-0000-4000-8000-000000000005'),
  ('a3000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000001', 4, 'Security secret session', '2026-08-04', 'secret', 'storyteller_only', null, null, 'a0000000-0000-4000-8000-000000000005'),
  ('a3000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000002', 1, 'Other tenant session', '2026-08-01', 'other', 'shared', null, null, 'a0000000-0000-4000-8000-000000000003');

insert into public.npcs (
  id, subject_id, chronicle_id, name, visibility, created_by
) values
  ('a4000000-0000-4000-8000-000000000001', 'a4100000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Visible debtor', 'shared', 'a0000000-0000-4000-8000-000000000001'),
  ('a4000000-0000-4000-8000-000000000002', 'a4100000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'Visible creditor', 'shared', 'a0000000-0000-4000-8000-000000000001'),
  ('a4000000-0000-4000-8000-000000000003', 'a4100000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', 'Hidden subject label', 'storyteller_only', 'a0000000-0000-4000-8000-000000000005');

select plan(76);

select is((select count(*)::integer from pg_catalog.pg_policies where schemaname = 'public'), 72, 'all 72 public-table policies are installed');
select is((select count(*)::integer from pg_catalog.pg_policies where schemaname = 'storage' and policyname like 'bbn_storage_%'), 0, 'Storage exposes no direct browser policy');
select is((select count(*)::integer from pg_catalog.pg_policies where schemaname = 'public' and roles::text = '{authenticated}'), 72, 'every public application policy targets only authenticated');
select ok(not exists (select 1 from pg_catalog.pg_policies where 'anon' = any(roles)), 'no application policy targets anon');

select ok(not exists (select 1 from pg_catalog.pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT' and policyname like 'bbn_storage_%'), 'authenticated has no direct Storage INSERT policy');
select ok(not exists (select 1 from pg_catalog.pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'UPDATE' and policyname like 'bbn_storage_%'), 'authenticated has no direct Storage UPDATE policy');
select ok(not exists (select 1 from pg_catalog.pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'DELETE' and policyname like 'bbn_storage_%'), 'authenticated has no direct Storage DELETE policy');
select ok(not pg_catalog.has_function_privilege('authenticated', 'public.manage_chronicle_membership(uuid,uuid,uuid,text,public.app_role,uuid)', 'execute'), 'atomic membership mutation is not browser executable');
select ok(not pg_catalog.has_function_privilege('authenticated', 'public.bind_validated_storage_object(uuid,uuid)', 'execute'), 'Storage owner binding is not browser executable');
select ok(pg_catalog.has_function_privilege('service_role', 'public.manage_chronicle_membership(uuid,uuid,uuid,text,public.app_role,uuid)', 'execute'), 'service role may execute atomic membership mutation');
select ok(pg_catalog.has_function_privilege('service_role', 'public.bind_validated_storage_object(uuid,uuid)', 'execute'), 'service role may bind a validated Storage object');
select ok(position('FOR UPDATE' in upper(pg_catalog.pg_get_functiondef('public.manage_chronicle_membership(uuid,uuid,uuid,text,public.app_role,uuid)'::regprocedure))) > 0, 'membership mutation takes a transaction-scoped row lock');

select throws_ok(
  $$ insert into public.memberships (chronicle_id, user_id, role, status) values ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000007', 'administrator', 'active') $$,
  '23514', null, 'active membership cannot exist without an accepted/joined timestamp'
);
select is((select status::text from public.memberships where user_id = 'a0000000-0000-4000-8000-000000000008'), 'active', 'first sign-in activates invited membership');
select ok((select joined_at is not null from public.memberships where user_id = 'a0000000-0000-4000-8000-000000000008'), 'first sign-in records joined_at');
select is((select status::text from public.chronicle_invitations where id = 'a2000000-0000-4000-8000-000000000002'), 'accepted', 'first sign-in accepts the invitation audit row');
select is((select status::text from public.memberships where user_id = 'a0000000-0000-4000-8000-000000000006'), 'invited', 'unaccepted administrator invitation remains invited');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000006', true);
select is(public.is_chronicle_member('a1000000-0000-4000-8000-000000000001'), false, 'invited administrator is not an active chronicle member');

select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select is((select count(*)::integer from public.chronicle_invitations), 0, 'ordinary member cannot read invitation audit rows');

select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000004', true);
select results_eq(
  $$ select email from public.chronicle_invitations where id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ values ('security-invited-admin@example.invalid'::text) $$,
  'administrator reads an actual pending invitation row'
);

select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select results_eq(
  $$ update public.chronicles set summary_markdown = 'Player-authored shared Chronicle update' where id = 'a1000000-0000-4000-8000-000000000001' returning id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'active member can edit shared Chronicle story fields'
);
select throws_ok(
  $$ update public.chronicles set slug = 'cross-tenant-oracle-probe' where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'browser cannot mutate globally unique Chronicle slug'
);
select ok(
  pg_catalog.has_column_privilege('authenticated', 'public.chronicles', 'summary_markdown', 'update')
  and not pg_catalog.has_column_privilege('authenticated', 'public.chronicles', 'slug', 'update')
  and not pg_catalog.has_column_privilege('authenticated', 'public.chronicles', 'id', 'update')
  and not pg_catalog.has_column_privilege('authenticated', 'public.chronicles', 'created_by', 'update')
  and not pg_catalog.has_column_privilege('authenticated', 'public.chronicles', 'created_at', 'update')
  and not pg_catalog.has_column_privilege('authenticated', 'public.chronicles', 'updated_at', 'update'),
  'Chronicle UPDATE grant contains story fields but excludes identity, slug, and audit fields'
);
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000003', true);
select results_eq(
  $$ update public.chronicles set name = 'Cross-tenant overwrite' where id = 'a1000000-0000-4000-8000-000000000001' returning id $$,
  $$ select null::uuid where false $$,
  'member of another Chronicle cannot edit this Chronicle'
);

select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000004', true);
select results_eq(
  $$ update public.chronicles set name = 'Admin-updated Chronicle A' where id = 'a1000000-0000-4000-8000-000000000001' returning id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'administrator can update their chronicle'
);

select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select results_eq(
  $$ update public.sessions set title = 'Too early' where id = 'a3000000-0000-4000-8000-000000000002' returning id $$,
  $$ select null::uuid where false $$,
  'member cannot update scheduled content before reveal'
);
select results_eq(
  $$ update public.sessions set title = 'Member edited revealed content' where id = 'a3000000-0000-4000-8000-000000000003' returning id $$,
  $$ values ('a3000000-0000-4000-8000-000000000003'::uuid) $$,
  'member can update scheduled content after reveal'
);
select lives_ok(
  $$ insert into public.sessions (chronicle_id, session_number, title, session_date) values ('a1000000-0000-4000-8000-000000000001', 4, 'Shared number does not probe secret', '2026-08-05') $$,
  'shared session numbering does not disclose a hidden row through uniqueness conflicts'
);
select throws_ok(
  $$ insert into public.characters (chronicle_id, subject_id, player_profile_id, character_name) values ('a1000000-0000-4000-8000-000000000001', 'a4200000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'Invalid character') $$,
  '42501', null, 'browser cannot bind a character to any profile'
);
select throws_ok(
  $$ insert into public.characters (chronicle_id, subject_id, player_profile_id, character_name) values ('a1000000-0000-4000-8000-000000000001', 'a4200000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Valid character') $$,
  '42501', null, 'browser cannot self-bind a character'
);
select is((select count(*)::integer from public.subjects where id = 'a4100000-0000-4000-8000-000000000003'), 0, 'member cannot read a Storyteller-only subject');
select throws_ok(
  $$ insert into public.boons (chronicle_id, debtor_subject_id, creditor_subject_id, debtor_label, creditor_label, severity, reason_markdown) values ('a1000000-0000-4000-8000-000000000001', 'a4100000-0000-4000-8000-000000000003', 'a4100000-0000-4000-8000-000000000001', 'guessed secret', 'visible', 'minor', 'attempted disclosure') $$,
  '42501', null, 'shared boon cannot reference a hidden subject'
);
select is((select count(*)::integer from public.boons where reason_markdown = 'attempted disclosure'), 0, 'rejected boon cannot persist a hidden snapshot label');
select lives_ok(
  $$ insert into public.boons (id, chronicle_id, debtor_subject_id, creditor_subject_id, debtor_label, creditor_label, severity, reason_markdown) values ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'a4100000-0000-4000-8000-000000000001', 'a4100000-0000-4000-8000-000000000002', 'wrong', 'wrong', 'minor', 'visible endpoints') $$,
  'shared boon accepts two readable subject endpoints'
);
select results_eq(
  $$ select debtor_label, creditor_label from public.boons where id = 'a5000000-0000-4000-8000-000000000001' $$,
  $$ values ('Visible debtor'::text, 'Visible creditor'::text) $$,
  'boon labels are authoritative subject snapshots'
);

select throws_ok(
  $$ insert into public.session_npcs (chronicle_id, session_id, npc_id) values ('a1000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'relationship INSERT rejects an unreadable endpoint'
);
reset role;
insert into public.session_npcs (chronicle_id, session_id, npc_id, created_by)
values ('a1000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000004', 'a4000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000005');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select is((select count(*)::integer from public.session_npcs where npc_id = 'a4000000-0000-4000-8000-000000000003'), 0, 'relationship SELECT hides a row with unreadable endpoints');
select lives_ok(
  $$ insert into public.session_npcs (chronicle_id, session_id, npc_id, created_by, created_at) values ('a1000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', '2000-01-01') $$,
  'relationship INSERT accepts two writable shared endpoints'
);
select ok(
  (select created_by = 'a0000000-0000-4000-8000-000000000001'::uuid
          and created_at > '2026-01-01'::timestamptz
   from public.session_npcs
   where session_id = 'a3000000-0000-4000-8000-000000000001'
     and npc_id = 'a4000000-0000-4000-8000-000000000001'),
  'relationship audit actor and timestamp are database-owned'
);

select throws_ok(
  $$ insert into public.attachments (id, chronicle_id, kind, bucket_id, storage_path, file_name, mime_type, size_bytes) values ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'handout', 'chronicle-handouts', 'a1000000-0000-4000-8000-000000000001/a6000000-0000-4000-8000-000000000001/payload.exe', 'safe.png', 'image/png', 12) $$,
  '23514', null, 'attachment path must exactly bind chronicle, attachment id, and filename'
);
select lives_ok(
  $$ insert into public.attachments (id, chronicle_id, kind, bucket_id, storage_path, file_name, mime_type, size_bytes) values ('a6000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'handout', 'chronicle-handouts', 'a1000000-0000-4000-8000-000000000001/a6000000-0000-4000-8000-000000000002/safe.png', 'safe.png', 'image/png', 12) $$,
  'valid exact-path attachment metadata is accepted'
);
select is((select upload_status::text from public.attachments where id = 'a6000000-0000-4000-8000-000000000002'), 'pending', 'new attachment metadata remains pending until validated bytes are bound');
reset role;
select is((select count(*)::integer from public.activity_events where entity_type = 'attachment' and entity_id = 'a6000000-0000-4000-8000-000000000002'), 0, 'pending attachment metadata never emits shared activity');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000002', true);
select is((select count(*)::integer from public.attachments where id = 'a6000000-0000-4000-8000-000000000002'), 0, 'peer cannot read another uploader pending metadata');
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select throws_ok(
  $$ update public.attachments set upload_status = 'ready' where id = 'a6000000-0000-4000-8000-000000000002' $$,
  '42501', null, 'browser cannot forge a ready attachment status'
);
select throws_ok(
  $$ update public.attachments set visibility = 'storyteller_only' where id = 'a6000000-0000-4000-8000-000000000002' $$,
  '42501', null, 'pending metadata cannot be promoted into Storyteller-only visibility by a player'
);
select throws_ok(
  $$ update public.attachments set visibility = 'private', owner_id = 'a0000000-0000-4000-8000-000000000002' where id = 'a6000000-0000-4000-8000-000000000002' $$,
  '42501', null, 'pending metadata cannot be reassigned as another player private content'
);
select throws_ok($$ update public.attachments set file_name = 'payload.exe' where id = 'a6000000-0000-4000-8000-000000000002' $$, '42501', null, 'validated attachment filename is not browser-mutable');
select throws_ok($$ update public.attachments set storage_path = 'a1000000-0000-4000-8000-000000000001/a6000000-0000-4000-8000-000000000002/other.png' where id = 'a6000000-0000-4000-8000-000000000002' $$, '42501', null, 'attachment Storage path is not browser-mutable');
select throws_ok($$ update public.attachments set uploader_id = 'a0000000-0000-4000-8000-000000000002' where id = 'a6000000-0000-4000-8000-000000000002' $$, '42501', null, 'attachment uploader binding is not browser-mutable');
select throws_ok($$ update public.attachments set mime_type = 'image/jpeg' where id = 'a6000000-0000-4000-8000-000000000002' $$, '42501', null, 'attachment MIME binding is not browser-mutable');
select throws_ok($$ update public.attachments set size_bytes = 13 where id = 'a6000000-0000-4000-8000-000000000002' $$, '42501', null, 'attachment size binding is not browser-mutable');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('chronicle-handouts', 'a1000000-0000-4000-8000-000000000001/a6000000-0000-4000-8000-000000000002/safe.png', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'browser cannot bypass validation with a direct Storage insert'
);

reset role;
insert into storage.objects (bucket_id, name, owner_id, metadata)
values (
  'chronicle-handouts',
  'a1000000-0000-4000-8000-000000000001/a6000000-0000-4000-8000-000000000002/safe.png',
  'a0000000-0000-4000-8000-000000000002',
  '{"mimetype":"image/png","size":12}'::jsonb
);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select is((select count(*)::integer from storage.objects where name like '%/safe.png'), 0, 'Storage read rejects metadata/object owner mismatch');
reset role;
set local role service_role;
select lives_ok(
  $$ select public.bind_validated_storage_object('a6000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001') $$,
  'service-only bind marks validated metadata ready and binds object owner'
);
reset role;
select is((select upload_status::text from public.attachments where id = 'a6000000-0000-4000-8000-000000000002'), 'ready', 'successful owner binding promotes metadata to ready');
select is((select count(*)::integer from public.activity_events where entity_type = 'attachment' and entity_id = 'a6000000-0000-4000-8000-000000000002'), 1, 'pending-to-ready transition emits the attachment created activity');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select is((select count(*)::integer from storage.objects where name like '%/safe.png'), 0, 'browser cannot read/sign Storage directly even after owner binding');

select results_eq(
  $$ insert into public.sessions (id, chronicle_id, session_number, title, session_date) values ('a3000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000001', 6, 'Visibility drift activity', '2026-08-06') returning id $$,
  $$ values ('a3000000-0000-4000-8000-000000000006'::uuid) $$,
  'shared insert creates an entity for activity regression testing'
);
select is((select count(*)::integer from public.activity_events where entity_id = 'a3000000-0000-4000-8000-000000000006'), 1, 'shared insert emits activity');
select lives_ok(
  $$ update public.sessions set visibility = 'private', owner_id = 'a0000000-0000-4000-8000-000000000001' where id = 'a3000000-0000-4000-8000-000000000006' $$,
  'shared content may become owner-private'
);
reset role;
select is((select count(*)::integer from public.activity_events where entity_id = 'a3000000-0000-4000-8000-000000000006'), 0, 'shared-to-private transition purges historical activity');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000002', true);
select is((select count(*)::integer from public.activity_events where entity_id = 'a3000000-0000-4000-8000-000000000006'), 0, 'peer feed cannot read activity for a currently private entity');

reset role;
set local role service_role;
select throws_ok(
  $$ select * from public.manage_chronicle_membership('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000004', 'set_role', 'player', 'a2500000-0000-4000-8000-000000000001') $$,
  '23514', null, 'invited administrator does not let the final accepted administrator demote themself'
);
reset role;
select lives_ok(
  $$ insert into public.memberships (chronicle_id, user_id, role, status, joined_at) values ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000007', 'administrator', 'active', now()) $$,
  'a second accepted administrator can be added'
);
set local role service_role;
select lives_ok(
  $$ select * from public.manage_chronicle_membership('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000004', 'set_role', 'player', 'a2500000-0000-4000-8000-000000000001') $$,
  'atomic mutation permits a demotion when another accepted administrator remains'
);
reset role;
select is((select role::text from public.memberships where chronicle_id = 'a1000000-0000-4000-8000-000000000001' and user_id = 'a0000000-0000-4000-8000-000000000004'), 'player', 'atomic membership mutation persisted the safe demotion');
set local role service_role;
select throws_ok(
  $$ select * from public.manage_chronicle_membership('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000007', 'revoke', null) $$,
  '23514', null, 'administrator cannot revoke their own membership'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000003', true);
select is((select count(*)::integer from public.profiles where id = 'a0000000-0000-4000-8000-000000000001'), 0, 'different-chronicle member cannot read another tenant profile');
select results_eq(
  $$ select title from public.sessions order by title $$,
  $$ values ('Other tenant session'::text) $$,
  'different-chronicle member reads only their tenant content'
);

reset role;
select ok(
  (select pg_catalog.pg_get_expr(policy.polqual, policy.polrelid) like '%is_entity_currently_shared%'
   from pg_catalog.pg_policy policy
   join pg_catalog.pg_class relation on relation.oid = policy.polrelid
   join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
   where namespace.nspname = 'public' and relation.relname = 'activity_events' and policy.polname = 'activity_select_members'),
  'activity SELECT policy rechecks current entity visibility'
);
select is(
  (select count(*)::integer
   from pg_catalog.pg_policy policy
   join pg_catalog.pg_class relation on relation.oid = policy.polrelid
   join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
   where namespace.nspname = 'public' and relation.relname = 'boons'
     and policy.polname in ('boons_insert_writable', 'boons_update_writable')
     and pg_catalog.pg_get_expr(policy.polwithcheck, policy.polrelid) like '%can_read_entity%'),
  2,
  'both boon write policies require readable subject endpoints'
);
select ok(
  not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname like 'bbn_storage_%'
  ),
  'Storage signing lifetime cannot be bypassed through any browser object policy'
);
select is(
  (select count(*)::integer from pg_catalog.pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd in ('INSERT', 'UPDATE', 'DELETE') and policyname like 'bbn_storage_%'),
  0,
  'no browser Storage write policy exists'
);

update public.memberships
set status = 'revoked', revoked_at = now()
where chronicle_id = 'a1000000-0000-4000-8000-000000000001'
  and user_id = 'a0000000-0000-4000-8000-000000000001';
set local role service_role;
select throws_ok(
  $$ select public.bind_validated_storage_object('a6000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'owner binding rechecks active membership at commit time'
);

reset role;
select is(
  (select count(*)::integer from public.memberships where chronicle_id = 'a1000000-0000-4000-8000-000000000001' and role = 'administrator' and status = 'active'),
  1,
  'administrator safeguards leave one accepted active administrator'
);

select * from finish();
rollback;

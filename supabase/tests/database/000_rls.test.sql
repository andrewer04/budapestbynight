begin;

set local search_path = public, extensions;
select plan(35);

-- Stable identities for anonymous/member/administrator/Storyteller coverage.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('f0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner-a@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Owner A"}', now(), now()),
  ('f0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'member-b@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Member B"}', now(), now()),
  ('f0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'outsider@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Outsider"}', now(), now()),
  ('f0000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Administrator"}', now(), now()),
  ('f0000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'storyteller@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Storyteller"}', now(), now());

insert into public.chronicles (id, slug, name) values
  ('e0000000-0000-4000-8000-000000000001', 'rls-chronicle-a', 'RLS Chronicle A'),
  ('e0000000-0000-4000-8000-000000000002', 'rls-chronicle-b', 'RLS Chronicle B');

insert into public.characters (id, chronicle_id, character_name) values
  ('e7000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Owner A character'),
  ('e7000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'Member B character'),
  ('e7000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000002', 'Outsider character');

insert into public.memberships (chronicle_id, user_id, role, status, primary_character_id, joined_at) values
  ('e0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'player', 'active', 'e7000000-0000-4000-8000-000000000001', now()),
  ('e0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002', 'player', 'active', 'e7000000-0000-4000-8000-000000000002', now()),
  ('e0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000003', 'player', 'active', 'e7000000-0000-4000-8000-000000000003', now()),
  ('e0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000004', 'administrator', 'active', null, now()),
  ('e0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000005', 'storyteller', 'active', null, now());

insert into public.sessions (
  id, chronicle_id, session_number, title, session_date, summary_markdown,
  visibility, owner_id, reveal_at
) values
  ('e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 1, 'Shared cipher clue', '2026-01-01', 'A shared searchable cipher.', 'shared', null, null),
  ('e1000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 2, 'Owner secret', '2026-01-02', 'violet-owner-secret', 'private', 'f0000000-0000-4000-8000-000000000001', null),
  ('e1000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 3, 'Storyteller secret', '2026-01-03', 'A hidden scene.', 'storyteller_only', null, null),
  ('e1000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 4, 'Future reveal', '2026-01-04', 'future-reveal-token', 'scheduled_reveal', null, now() + interval '1 day'),
  ('e1000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000001', 5, 'Past reveal', '2026-01-05', 'past-reveal-token', 'scheduled_reveal', null, now() - interval '1 day'),
  ('e1000000-0000-4000-8000-000000000006', 'e0000000-0000-4000-8000-000000000002', 1, 'Other chronicle', '2026-01-01', 'Tenant B only.', 'shared', null, null);

insert into public.inventory_items (
  id, chronicle_id, name, description_markdown, visibility, owner_id
) values
  ('e2000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Shared compass', 'points toward cipher clues', 'shared', null),
  ('e2000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'Private rubbing', 'violet-owner-secret cipher', 'private', 'f0000000-0000-4000-8000-000000000001');

insert into public.private_notes (
  id, chronicle_id, title, body_markdown, owner_id
) values (
  'e3000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000001',
  'Private violet note',
  'violet-owner-secret',
  'f0000000-0000-4000-8000-000000000001'
);

insert into public.locations (
  id, chronicle_id, name, visibility
) values
  ('e4000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Visible location', 'shared'),
  ('e4000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'Other location', 'shared');

insert into public.quests (
  id, chronicle_id, title, status, priority, completed_at
) values
  ('e5000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Visible quest', 'ongoing', 'normal', null),
  ('e5000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'Other quest', 'ongoing', 'normal', null);

select is(
  (
    select count(*)::integer
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = any(array[
        'profiles', 'chronicles', 'memberships', 'chronicle_invitations', 'subjects',
        'sessions', 'quests', 'characters', 'npcs', 'locations', 'inventory_items',
        'boons', 'wishlist_entries', 'private_notes', 'homebrew_rules', 'attachments',
        'activity_events', 'session_quests', 'session_npcs', 'session_locations',
        'quest_npcs', 'quest_locations', 'npc_locations', 'note_sessions',
        'note_quests', 'note_npcs', 'note_locations'
      ])
      and c.relrowsecurity
  ),
  27,
  'every exposed application table has RLS enabled'
);

select ok(
  not pg_catalog.has_table_privilege('anon', 'public.sessions', 'select'),
  'anonymous has no session table privilege'
);

select ok(
  not pg_catalog.has_table_privilege('authenticated', 'public.memberships', 'update'),
  'membership writes are reserved for the protected Edge Function/service role'
);

select is(
  (
    select count(*)::integer from storage.buckets
    where id in ('chronicle-portraits', 'chronicle-location-images', 'chronicle-handouts')
      and public is false
      and file_size_limit = 10485760
  ),
  3,
  'all media buckets are private and capped at 10 MiB'
);

select is(
  (
    select count(*)::integer from pg_catalog.pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname like 'bbn_storage_%'
  ),
  0,
  'storage objects expose no direct browser policy; signing is server-controlled'
);

-- User A (private owner and member of Chronicle A).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000001', true);

select results_eq(
  $$ select name from public.chronicles order by name $$,
  $$ values ('RLS Chronicle A'::text) $$,
  'a member reads only their chronicle'
);

select results_eq(
  $$ select session_number from public.sessions order by session_number $$,
  $$ values (1), (2), (5) $$,
  'owner sees shared, own private, and revealed scheduled sessions'
);

select results_eq(
  $$ select entity_type, title from public.search_shared_content('e0000000-0000-4000-8000-000000000001', 'cipher') order by entity_type, title $$,
  $$ values ('inventory_item'::text, 'Shared compass'::text), ('session'::text, 'Shared cipher clue'::text) $$,
  'shared search finds shared rows without private inventory'
);

select results_eq(
  $$ select entity_type, title from public.search_private_content('e0000000-0000-4000-8000-000000000001', 'violet-owner-secret') order by entity_type, title $$,
  $$ values ('inventory_item'::text, 'Private rubbing'::text), ('private_note'::text, 'Private violet note'::text) $$,
  'private search returns only the owner private note and inventory'
);

select is(
  (select shared_search_vector is null from public.inventory_items where id = 'e2000000-0000-4000-8000-000000000002'),
  true,
  'private inventory never receives a shared search document'
);

select results_eq(
  $$ insert into public.sessions (chronicle_id, session_number, title, session_date) values ('e0000000-0000-4000-8000-000000000001', 10, 'Member-created shared', '2026-02-01') returning session_number $$,
  $$ values (10) $$,
  'members can create shared content'
);

select is(
  (select count(*)::integer from public.activity_events where entity_type = 'session' and title = 'Member-created shared'),
  1,
  'a shared insert emits one activity event'
);

select lives_ok(
  $$ insert into public.private_notes (chronicle_id, title, body_markdown) values ('e0000000-0000-4000-8000-000000000001', 'No feed note', 'violet-owner-secret') $$,
  'an owner can create a private note'
);

select lives_ok(
  $$ insert into public.inventory_items (chronicle_id, name, description_markdown, visibility, owner_id) values ('e0000000-0000-4000-8000-000000000001', 'No feed private item', 'secret', 'private', 'f0000000-0000-4000-8000-000000000001') $$,
  'an owner can create private inventory'
);

select is(
  (select count(*)::integer from public.activity_events),
  1,
  'private notes and private inventory never emit shared activity'
);

select results_eq(
  $$ update public.sessions set title = 'Member-updated shared' where session_number = 10 returning revision $$,
  $$ values (2::bigint) $$,
  'an update increments the optimistic-concurrency revision'
);

select results_eq(
  $$ update public.sessions set archived_at = now() where session_number = 10 returning revision $$,
  $$ values (3::bigint) $$,
  'a shared session can be archived rather than deleted'
);

select results_eq(
  $$ select action::text from public.activity_events where entity_type = 'session' and entity_id = (select id from public.sessions where session_number = 10) order by id $$,
  $$ values ('created'::text), ('updated'::text), ('archived'::text) $$,
  'activity records create, update, and archive transitions'
);

select results_eq(
  $$ update public.sessions set title = 'stale overwrite' where session_number = 10 and updated_at = '2000-01-01'::timestamptz returning id $$,
  $$ select null::uuid where false $$,
  'an updated_at precondition rejects a stale write'
);

-- User B is a peer in the same chronicle, but not the private owner.
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000002', true);

select results_eq(
  $$ select session_number from public.sessions where session_number between 1 and 5 order by session_number $$,
  $$ values (1), (5) $$,
  'a peer cannot read another player private or unrevealed content'
);

select results_eq(
  $$ update public.sessions set title = 'peer overwrite' where id = 'e1000000-0000-4000-8000-000000000002' returning id $$,
  $$ select null::uuid where false $$,
  'a peer cannot update another owner private session'
);

select results_eq(
  $$ select entity_id from public.search_private_content('e0000000-0000-4000-8000-000000000001', 'violet-owner-secret') $$,
  $$ select null::uuid where false $$,
  'a peer private search cannot discover owner content'
);

select results_eq(
  $$ select entity_id from public.search_shared_content('e0000000-0000-4000-8000-000000000001', 'future-reveal-token') $$,
  $$ select null::uuid where false $$,
  'unrevealed scheduled content stays out of member shared results'
);

-- Administrator privilege is intentionally orthogonal to Storyteller secrets.
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000004', true);

select results_eq(
  $$ select session_number from public.sessions where session_number between 1 and 5 order by session_number $$,
  $$ values (1), (5) $$,
  'administrator does not implicitly receive Storyteller/private visibility'
);

select results_eq(
  $$ select email from public.chronicle_invitations where false $$,
  $$ select null::text where false $$,
  'administrator can query the invitation management table'
);

-- Storyteller can read all visibility levels, but cannot write another owner's private data.
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000005', true);

select results_eq(
  $$ select session_number from public.sessions where session_number between 1 and 5 order by session_number $$,
  $$ values (1), (2), (3), (4), (5) $$,
  'Storyteller reads private, Storyteller-only, and scheduled content'
);

select results_eq(
  $$ update public.sessions set title = 'storyteller private overwrite' where id = 'e1000000-0000-4000-8000-000000000002' returning id $$,
  $$ select null::uuid where false $$,
  'Storyteller read access does not allow overwriting owner private content'
);

select results_eq(
  $$ select entity_id from public.search_private_content('e0000000-0000-4000-8000-000000000001', 'violet-owner-secret') $$,
  $$ select null::uuid where false $$,
  'Storyteller visibility does not broaden owner-scoped private search'
);

select results_eq(
  $$ select entity_type, title from public.search_shared_content('e0000000-0000-4000-8000-000000000001', 'future-reveal-token') $$,
  $$ values ('session'::text, 'Future reveal'::text) $$,
  'Storyteller can search an unrevealed scheduled row through shared search'
);

-- Outsider belongs only to Chronicle B.
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000003', true);

select results_eq(
  $$ select title from public.sessions order by title $$,
  $$ values ('Other chronicle'::text) $$,
  'a different-chronicle member cannot read Chronicle A rows'
);

select throws_ok(
  $$ insert into public.sessions (chronicle_id, session_number, title, session_date) values ('e0000000-0000-4000-8000-000000000001', 99, 'Cross-tenant write', '2026-02-02') $$,
  '42501',
  null,
  'a different-chronicle member cannot create Chronicle A content'
);

select results_eq(
  $$ select entity_id from public.search_shared_content('e0000000-0000-4000-8000-000000000001', 'cipher') $$,
  $$ select null::uuid where false $$,
  'shared search cannot be used across tenant boundaries'
);

-- Return as User A for relationship and archive assertions.
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000001', true);

select lives_ok(
  $$ insert into public.session_quests (chronicle_id, session_id, quest_id) values ('e0000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 'e5000000-0000-4000-8000-000000000001') $$,
  'a member can link two writable shared records'
);

reset role;

select throws_ok(
  $$ insert into public.session_quests (chronicle_id, session_id, quest_id) values ('e0000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 'e5000000-0000-4000-8000-000000000002') $$,
  '23503',
  null,
  'composite foreign keys reject cross-chronicle relationships'
);

select is(
  (
    select count(*)::integer
    from information_schema.columns
    where table_schema = 'public'
      and table_name = any(array['sessions', 'quests', 'boons', 'private_notes', 'inventory_items'])
      and column_name = 'archived_at'
  ),
  5,
  'all required historical record types support archive/restore'
);

select * from finish();
rollback;

begin;

set local search_path = public, extensions;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('c0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'aggregate-a@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Aggregate A"}', now(), now()),
  ('c0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'aggregate-b@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Aggregate B"}', now(), now()),
  ('c0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'aggregate-outsider@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Aggregate Outsider"}', now(), now());

insert into public.chronicles (id, slug, name) values
  ('c1000000-0000-4000-8000-000000000001', 'aggregate-chronicle-a', 'Aggregate Chronicle A'),
  ('c1000000-0000-4000-8000-000000000002', 'aggregate-chronicle-b', 'Aggregate Chronicle B');

insert into public.memberships (chronicle_id, user_id, role, status, joined_at) values
  ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'player', 'active', now()),
  ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'player', 'active', now()),
  ('c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000003', 'player', 'active', now());

-- Cross-tenant endpoint used to prove that a failed relationship replacement
-- rolls back its already-executed parent mutation.
insert into public.quests (id, chronicle_id, title, created_by)
values ('c3000000-0000-4000-8000-000000000099', 'c1000000-0000-4000-8000-000000000002', 'Other tenant quest', 'c0000000-0000-4000-8000-000000000003');

select plan(50);

select ok(
  pg_catalog.has_function_privilege('authenticated', 'public.save_chronicle_aggregate(text,jsonb,jsonb,bigint,timestamptz)', 'execute'),
  'authenticated may execute the aggregate transaction boundary'
);
select ok(
  not pg_catalog.has_function_privilege('anon', 'public.save_chronicle_aggregate(text,jsonb,jsonb,bigint,timestamptz)', 'execute'),
  'anonymous cannot execute aggregate saves'
);
select ok(
  not (select prosrc is null or prosecdef from pg_catalog.pg_proc where oid = 'public.save_chronicle_aggregate(text,jsonb,jsonb,bigint,timestamptz)'::regprocedure),
  'aggregate save is SECURITY INVOKER'
);
select ok(
  position('PG_ADVISORY_XACT_LOCK' in upper(pg_catalog.pg_get_functiondef('public.save_chronicle_aggregate(text,jsonb,jsonb,bigint,timestamptz)'::regprocedure))) > 0,
  'aggregate save serializes relationship mutations per chronicle'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000001', true);

select throws_ok(
  $test$ select public.save_chronicle_aggregate(
    'session',
    '{"id":"c2000000-0000-4000-8000-000000000099","chronicle_id":"c1000000-0000-4000-8000-000000000001","session_number":99,"title":"Must roll back","session_date":"2026-08-01"}'::jsonb,
    '{"quest_ids":["c3000000-0000-4000-8000-000000000099"]}'::jsonb
  ) $test$,
  '42501', null, 'invalid link makes aggregate CREATE fail'
);
select is(
  (select count(*)::integer from public.sessions where id = 'c2000000-0000-4000-8000-000000000099'),
  0,
  'failed relationship insert leaves no partial parent'
);

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'quest',
    '{"id":"c3000000-0000-4000-8000-000000000001","chronicle_id":"c1000000-0000-4000-8000-000000000001","title":"Aggregate Quest","description_markdown":"Keep this description","priority":"high"}'::jsonb,
    '{}'::jsonb
  ) $test$,
  'quest aggregate CREATE succeeds'
);
select is((select revision from public.quests where id = 'c3000000-0000-4000-8000-000000000001'), 1::bigint, 'quest create returns a revision-one row');

select throws_ok(
  $test$ select public.save_chronicle_aggregate(
    'quest',
    '{"id":"c3000000-0000-4000-8000-000000000098","chronicle_id":"c1000000-0000-4000-8000-000000000001","title":"Wrong owner"}'::jsonb,
    '{"session_ids":["c2000000-0000-4000-8000-000000000001"]}'::jsonb
  ) $test$,
  '22023', null, 'quest rejects session-owned session_quests snapshots'
);
select is((select count(*)::integer from public.quests where id = 'c3000000-0000-4000-8000-000000000098'), 0, 'canonical-key rejection rolls back quest create');

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'location',
    '{"id":"c5000000-0000-4000-8000-000000000001","chronicle_id":"c1000000-0000-4000-8000-000000000001","name":"Aggregate Location","district":"V","description_markdown":"Keep this place"}'::jsonb,
    '{}'::jsonb
  ) $test$,
  'location aggregate CREATE succeeds'
);
select is((select name from public.locations where id = 'c5000000-0000-4000-8000-000000000001'), 'Aggregate Location', 'location parent is complete');

select throws_ok(
  $test$ select public.save_chronicle_aggregate(
    'location',
    '{"id":"c5000000-0000-4000-8000-000000000098","chronicle_id":"c1000000-0000-4000-8000-000000000001","name":"Wrong owner"}'::jsonb,
    '{"npc_ids":[]}'::jsonb
  ) $test$,
  '22023', null, 'location rejects NPC-owned npc_locations snapshots'
);
select is((select count(*)::integer from public.locations where id = 'c5000000-0000-4000-8000-000000000098'), 0, 'canonical-key rejection rolls back location create');

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'npc',
    '{"id":"c4000000-0000-4000-8000-000000000001","chronicle_id":"c1000000-0000-4000-8000-000000000001","name":"Aggregate NPC","alias":"Keep this alias","status":"active"}'::jsonb,
    '{"location_ids":["c5000000-0000-4000-8000-000000000001"]}'::jsonb
  ) $test$,
  'NPC aggregate CREATE succeeds with its canonical location set'
);
select is((select count(*)::integer from public.npc_locations where npc_id = 'c4000000-0000-4000-8000-000000000001'), 1, 'NPC create commits its location link');
select is((select count(*)::integer from public.subjects where id = (select subject_id from public.npcs where id = 'c4000000-0000-4000-8000-000000000001')), 1, 'NPC aggregate also creates its subject identity');

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'quest',
    jsonb_build_object('id', 'c3000000-0000-4000-8000-000000000001', 'title', 'Quest partial edit'),
    jsonb_build_object('npc_ids', jsonb_build_array('c4000000-0000-4000-8000-000000000001'), 'location_ids', jsonb_build_array('c5000000-0000-4000-8000-000000000001')),
    (select revision from public.quests where id = 'c3000000-0000-4000-8000-000000000001'),
    (select updated_at from public.quests where id = 'c3000000-0000-4000-8000-000000000001')
  ) $test$,
  'quest partial UPDATE and owned links commit atomically'
);
select is((select description_markdown from public.quests where id = 'c3000000-0000-4000-8000-000000000001'), 'Keep this description', 'absent quest fields are preserved');
select is((select count(*)::integer from public.quest_npcs where quest_id = 'c3000000-0000-4000-8000-000000000001'), 1, 'quest NPC links commit');
select is((select count(*)::integer from public.quest_locations where quest_id = 'c3000000-0000-4000-8000-000000000001'), 1, 'quest location links commit');

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'session',
    '{"id":"c2000000-0000-4000-8000-000000000001","chronicle_id":"c1000000-0000-4000-8000-000000000001","session_number":1,"title":"Aggregate Session","session_date":"2026-08-20","summary_markdown":"Keep this summary","plot_markdown":"Keep this complete plot","major_events":["Keep this event"]}'::jsonb,
    '{"quest_ids":["c3000000-0000-4000-8000-000000000001"],"npc_ids":["c4000000-0000-4000-8000-000000000001"],"location_ids":["c5000000-0000-4000-8000-000000000001"]}'::jsonb
  ) $test$,
  'session aggregate CREATE succeeds with all canonical link sets'
);
select is(
  (select (select count(*) from public.session_quests where session_id = 'c2000000-0000-4000-8000-000000000001')
        + (select count(*) from public.session_npcs where session_id = 'c2000000-0000-4000-8000-000000000001')
        + (select count(*) from public.session_locations where session_id = 'c2000000-0000-4000-8000-000000000001'))::integer,
  3,
  'session create commits all three relationship sets'
);
select is((select created_by from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), 'c0000000-0000-4000-8000-000000000001'::uuid, 'aggregate create binds audit actor to auth.uid()');

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'session',
    '{"id":"c2000000-0000-4000-8000-000000000001","title":"Session partial edit"}'::jsonb,
    '{}'::jsonb,
    (select revision from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'),
    (select updated_at from public.sessions where id = 'c2000000-0000-4000-8000-000000000001')
  ) $test$,
  'session partial UPDATE succeeds with both CAS stamps'
);
select is((select title from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), 'Session partial edit', 'present session field changes');
select is((select summary_markdown from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), 'Keep this summary', 'absent session fields are preserved');
select is((select plot_markdown from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), 'Keep this complete plot', 'absent session plot is preserved');
select ok((select shared_search_vector @@ websearch_to_tsquery('simple'::regconfig, 'complete plot') from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), 'session plot participates in shared search');
select is((select major_events from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), array['Keep this event']::text[], 'absent session array is preserved');
select is((select count(*)::integer from public.session_quests where session_id = 'c2000000-0000-4000-8000-000000000001'), 1, 'absent session link group is preserved');
select is((select revision from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), 2::bigint, 'successful session edit advances revision exactly once');

select throws_ok(
  $test$ select public.save_chronicle_aggregate(
    'session',
    '{"id":"c2000000-0000-4000-8000-000000000001","title":"Stale overwrite"}'::jsonb,
    '{}'::jsonb,
    1,
    (select updated_at from public.sessions where id = 'c2000000-0000-4000-8000-000000000001')
  ) $test$,
  '40001', null, 'stale revision is rejected'
);

select throws_ok(
  $test$ select public.save_chronicle_aggregate(
    'session',
    '{"id":"c2000000-0000-4000-8000-000000000001","title":"Must atomically roll back"}'::jsonb,
    '{"quest_ids":["c3000000-0000-4000-8000-000000000099"]}'::jsonb,
    (select revision from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'),
    (select updated_at from public.sessions where id = 'c2000000-0000-4000-8000-000000000001')
  ) $test$,
  '42501', null, 'invalid link makes aggregate UPDATE fail'
);
select is((select title from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), 'Session partial edit', 'failed link replacement rolls back parent fields');
select is((select revision from public.sessions where id = 'c2000000-0000-4000-8000-000000000001'), 2::bigint, 'failed link replacement rolls back parent revision');
select results_eq(
  $$ select quest_id from public.session_quests where session_id = 'c2000000-0000-4000-8000-000000000001' $$,
  $$ values ('c3000000-0000-4000-8000-000000000001'::uuid) $$,
  'failed link replacement preserves the prior relationship set'
);

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'quest',
    '{"id":"c3000000-0000-4000-8000-000000000001","priority":"urgent"}'::jsonb,
    '{}'::jsonb,
    (select revision from public.quests where id = 'c3000000-0000-4000-8000-000000000001'),
    (select updated_at from public.quests where id = 'c3000000-0000-4000-8000-000000000001')
  ) $test$,
  'quest edit does not own session_quests'
);
select results_eq(
  $$ select quest_id from public.session_quests where session_id = 'c2000000-0000-4000-8000-000000000001' $$,
  $$ values ('c3000000-0000-4000-8000-000000000001'::uuid) $$,
  'session-owned link survives an independent quest save'
);

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'location',
    '{"id":"c5000000-0000-4000-8000-000000000001","district":"VI"}'::jsonb,
    '{}'::jsonb,
    (select revision from public.locations where id = 'c5000000-0000-4000-8000-000000000001'),
    (select updated_at from public.locations where id = 'c5000000-0000-4000-8000-000000000001')
  ) $test$,
  'location edit does not own npc_locations'
);
select results_eq(
  $$ select location_id from public.npc_locations where npc_id = 'c4000000-0000-4000-8000-000000000001' $$,
  $$ values ('c5000000-0000-4000-8000-000000000001'::uuid) $$,
  'NPC-owned link survives an independent location save'
);
select is((select description_markdown from public.locations where id = 'c5000000-0000-4000-8000-000000000001'), 'Keep this place', 'location partial edit preserves absent content');

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'private_note',
    '{"id":"c6000000-0000-4000-8000-000000000001","chronicle_id":"c1000000-0000-4000-8000-000000000001","title":"Aggregate Note","body_markdown":"Keep this body","tags":["secret"]}'::jsonb,
    '{"session_ids":["c2000000-0000-4000-8000-000000000001"],"quest_ids":["c3000000-0000-4000-8000-000000000001"],"npc_ids":["c4000000-0000-4000-8000-000000000001"],"location_ids":["c5000000-0000-4000-8000-000000000001"]}'::jsonb
  ) $test$,
  'private-note aggregate CREATE succeeds with all owner-scoped links'
);
select is(
  (select (select count(*) from public.note_sessions where note_id = 'c6000000-0000-4000-8000-000000000001')
        + (select count(*) from public.note_quests where note_id = 'c6000000-0000-4000-8000-000000000001')
        + (select count(*) from public.note_npcs where note_id = 'c6000000-0000-4000-8000-000000000001')
        + (select count(*) from public.note_locations where note_id = 'c6000000-0000-4000-8000-000000000001'))::integer,
  4,
  'private-note create commits every link group'
);
select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'private_note',
    '{"id":"c6000000-0000-4000-8000-000000000001","pinned":true}'::jsonb,
    '{}'::jsonb,
    (select revision from public.private_notes where id = 'c6000000-0000-4000-8000-000000000001'),
    (select updated_at from public.private_notes where id = 'c6000000-0000-4000-8000-000000000001')
  ) $test$,
  'private-note partial UPDATE succeeds'
);
select results_eq(
  $$ select pinned, body_markdown from public.private_notes where id = 'c6000000-0000-4000-8000-000000000001' $$,
  $$ values (true, 'Keep this body'::text) $$,
  'private-note partial edit preserves absent fields'
);
select is((select count(*)::integer from public.note_sessions where note_id = 'c6000000-0000-4000-8000-000000000001'), 1, 'private-note absent link groups are preserved');

select lives_ok(
  $test$ select public.save_chronicle_aggregate(
    'npc',
    '{"id":"c4000000-0000-4000-8000-000000000001","name":"NPC partial edit"}'::jsonb,
    '{}'::jsonb,
    (select revision from public.npcs where id = 'c4000000-0000-4000-8000-000000000001'),
    (select updated_at from public.npcs where id = 'c4000000-0000-4000-8000-000000000001')
  ) $test$,
  'NPC partial UPDATE succeeds'
);
select results_eq(
  $$ select name, alias from public.npcs where id = 'c4000000-0000-4000-8000-000000000001' $$,
  $$ values ('NPC partial edit'::text, 'Keep this alias'::text) $$,
  'NPC partial edit preserves absent fields'
);
select is((select count(*)::integer from public.npc_locations where npc_id = 'c4000000-0000-4000-8000-000000000001'), 1, 'NPC absent location_ids preserves the canonical set');

select * from finish();
rollback;

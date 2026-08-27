begin;

set local search_path = public, extensions;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  last_sign_in_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('d0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'invariant-admin@example.invalid', '', now(), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Invariant Admin"}', now(), now()),
  ('d0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'invariant-later@example.invalid', '', now(), null, '{"provider":"email","providers":["email"]}', '{"display_name":"Later Sign-in"}', now(), now()),
  ('d0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'invariant-already@example.invalid', '', now(), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Already Signed-in"}', now(), now()),
  ('d0000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'invariant-peer@example.invalid', '', now(), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Invariant Peer"}', now(), now()),
  ('d0000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'invariant-outsider@example.invalid', '', now(), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Invariant Outsider"}', now(), now());

insert into public.chronicles (id, slug, name, created_by) values
  ('d1000000-0000-4000-8000-000000000001', 'invariant-chronicle-a', 'Invariant Chronicle A', 'd0000000-0000-4000-8000-000000000001'),
  ('d1000000-0000-4000-8000-000000000002', 'invariant-chronicle-b', 'Invariant Chronicle B', 'd0000000-0000-4000-8000-000000000005');

insert into public.memberships (chronicle_id, user_id, role, status, joined_at) values
  ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'administrator', 'active', now()),
  ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000004', 'player', 'active', now()),
  ('d1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000005', 'administrator', 'active', now());

insert into public.characters (id, chronicle_id, character_name, player_profile_id) values
  ('d2200000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001', 'Later sign-in character', null),
  ('d2200000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000001', 'Already signed-in character', null),
  ('d2200000-0000-4000-8000-000000000004', 'd1000000-0000-4000-8000-000000000001', 'Peer character', 'd0000000-0000-4000-8000-000000000004'),
  ('d2200000-0000-4000-8000-000000000006', 'd1000000-0000-4000-8000-000000000001', 'Delivery recovery character', null),
  ('d2200000-0000-4000-8000-000000000007', 'd1000000-0000-4000-8000-000000000001', 'Existing recipient character', null);

update public.memberships
set primary_character_id = 'd2200000-0000-4000-8000-000000000004'
where chronicle_id = 'd1000000-0000-4000-8000-000000000001'
  and user_id = 'd0000000-0000-4000-8000-000000000004';

insert into public.private_notes (
  id, chronicle_id, title, owner_id, created_by
) values (
  'd2500000-0000-4000-8000-000000000001',
  'd1000000-0000-4000-8000-000000000001',
  'Peer private parent',
  'd0000000-0000-4000-8000-000000000004',
  'd0000000-0000-4000-8000-000000000004'
);

insert into public.sessions (
  id, chronicle_id, session_number, title, session_date, created_by
) values (
  'd3000000-0000-4000-8000-000000000002',
  'd1000000-0000-4000-8000-000000000001',
  2,
  'Attachment parent session',
  '2026-08-22',
  'd0000000-0000-4000-8000-000000000002'
);

select plan(85);

select ok(
  not pg_catalog.has_function_privilege('authenticated', 'public.reserve_chronicle_invitation(uuid,uuid,text,public.app_role,uuid)', 'execute'),
  'browser cannot reserve invitations'
);
select ok(
  pg_catalog.has_function_privilege('service_role', 'public.reserve_chronicle_invitation(uuid,uuid,text,public.app_role,uuid)', 'execute'),
  'service role can reserve invitations before email delivery'
);

select ok(
  not pg_catalog.has_function_privilege('authenticated', 'public.prepare_chronicle_invitation(uuid,uuid,uuid,text,public.app_role,uuid)', 'execute'),
  'browser cannot execute invitation preparation'
);
select ok(
  pg_catalog.has_function_privilege('service_role', 'public.prepare_chronicle_invitation(uuid,uuid,uuid,text,public.app_role,uuid)', 'execute'),
  'service role can execute invitation preparation'
);
select ok(
  position('AUTH.USERS' in upper(pg_catalog.pg_get_functiondef('public.prepare_chronicle_invitation(uuid,uuid,uuid,text,public.app_role,uuid)'::regprocedure))) > 0
  and position('FOR UPDATE' in upper(pg_catalog.pg_get_functiondef('public.prepare_chronicle_invitation(uuid,uuid,uuid,text,public.app_role,uuid)'::regprocedure))) > 0,
  'invitation preparation locks and reconciles the Auth user in its transaction'
);
select ok(
  pg_catalog.has_table_privilege('service_role', 'public.memberships', 'select')
  and not pg_catalog.has_table_privilege('service_role', 'public.memberships', 'insert')
  and not pg_catalog.has_table_privilege('service_role', 'public.memberships', 'update'),
  'service role reads memberships but cannot bypass mutation RPCs'
);
select ok(
  pg_catalog.has_table_privilege('service_role', 'public.chronicle_invitations', 'select')
  and not pg_catalog.has_table_privilege('service_role', 'public.chronicle_invitations', 'insert')
  and not pg_catalog.has_table_privilege('service_role', 'public.chronicle_invitations', 'update'),
  'service role reads invitations but cannot write around reconciliation RPCs'
);
select ok(
  not pg_catalog.has_table_privilege('service_role', 'public.profiles', 'insert')
  and not pg_catalog.has_table_privilege('service_role', 'public.profiles', 'update'),
  'service role cannot mutate profiles directly during invitation preparation'
);

set local role service_role;
select lives_ok(
  $$ select * from public.prepare_chronicle_invitation(
    'd1000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000002',
    'invariant-later@example.invalid',
    'administrator'
  ) $$,
  'preparation creates pending rows when the recipient has not signed in'
);
reset role;
select is((select status::text from public.memberships where chronicle_id = 'd1000000-0000-4000-8000-000000000001' and user_id = 'd0000000-0000-4000-8000-000000000002'), 'invited', 'not-yet-signed-in recipient remains invited');
select is((select status::text from public.chronicle_invitations where invited_user_id = 'd0000000-0000-4000-8000-000000000002'), 'pending', 'not-yet-signed-in invitation audit remains pending');
select ok((select joined_at is null from public.memberships where chronicle_id = 'd1000000-0000-4000-8000-000000000001' and user_id = 'd0000000-0000-4000-8000-000000000002'), 'invited membership has no acceptance timestamp');

set local role service_role;
select lives_ok(
  $$ select * from public.manage_chronicle_membership(
    'd1000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000002',
    'set_role',
    'player',
    'd2200000-0000-4000-8000-000000000002'
  ) $$,
  'pending membership role changes use the atomic membership boundary'
);
reset role;
select is((select role::text from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000002'), 'player', 'pending membership stores the downgraded role');
select is((select role::text from public.chronicle_invitations where invited_user_id = 'd0000000-0000-4000-8000-000000000002'), 'player', 'pending invitation role is synchronized atomically');
set local role service_role;
select lives_ok(
  $$ select * from public.prepare_chronicle_invitation(
    'd1000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000002',
    'invariant-later@example.invalid',
    'administrator'
  ) $$,
  'resend preparation tolerates stale requested role data'
);
reset role;
select is((select role::text from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000002'), 'player', 'resend cannot restore the prior pending role');

set local role service_role;
select lives_ok(
  $$ select * from public.prepare_chronicle_invitation(
    'd1000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000003',
    'invariant-already@example.invalid',
    'player',
    'd2200000-0000-4000-8000-000000000003'
  ) $$,
  'preparation reconciles a recipient who signed in before application rows existed'
);
reset role;
select is((select status::text from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000003'), 'active', 'pre-signed recipient is active immediately');
select is((select status::text from public.chronicle_invitations where invited_user_id = 'd0000000-0000-4000-8000-000000000003'), 'accepted', 'pre-signed invitation audit is accepted immediately');
select ok((select joined_at is not null from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000003'), 'pre-signed recipient gets joined_at atomically');

set local role service_role;
select lives_ok(
  $$ select * from public.prepare_chronicle_invitation(
    'd1000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000004',
    'invariant-peer@example.invalid',
    'administrator'
  ) $$,
  'reinviting an existing active member is reconciled safely'
);
reset role;
select is((select role::text from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000004' and chronicle_id = 'd1000000-0000-4000-8000-000000000001'), 'player', 'invite path cannot mutate an existing active membership role');
select is((select role::text from public.chronicle_invitations where invited_user_id = 'd0000000-0000-4000-8000-000000000004' order by created_at desc limit 1), 'player', 'invitation audit records the preserved effective role');

set local role service_role;
select throws_ok(
  $$ select * from public.prepare_chronicle_invitation(
    'd1000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000005',
    'd0000000-0000-4000-8000-000000000002',
    'invariant-later@example.invalid',
    'player',
    'd2200000-0000-4000-8000-000000000006'
  ) $$,
  '42501', null, 'invitation preparation revalidates the active administrator actor'
);
reset role;

select lives_ok(
  $$ update auth.users set last_sign_in_at = now() where id = 'd0000000-0000-4000-8000-000000000002' $$,
  'a sign-in after invitation preparation activates through the Auth trigger'
);
select is((select status::text from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000002'), 'active', 'post-preparation sign-in activates membership');
select is((select status::text from public.chronicle_invitations where invited_user_id = 'd0000000-0000-4000-8000-000000000002'), 'accepted', 'post-preparation sign-in accepts invitation audit');

set local role service_role;
select lives_ok(
  $$ select * from public.reserve_chronicle_invitation(
    'd1000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000001',
    'delivery-recovery@example.invalid',
    'player',
    'd2200000-0000-4000-8000-000000000006'
  ) $$,
  'invitation is reserved before the Auth identity or email exists'
);
reset role;
select is(
  (select status::text from public.chronicle_invitations where email = 'delivery-recovery@example.invalid'),
  'pending',
  'reserved invitation is durable and pending'
);
select ok(
  (select invited_user_id is null from public.chronicle_invitations where email = 'delivery-recovery@example.invalid'),
  'reserved invitation is initially unbound'
);
select lives_ok(
  $$ insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    'd0000000-0000-4000-8000-000000000006',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'delivery-recovery@example.invalid',
    '',
    now(),
    '{"provider":"email","providers":["email"]}',
    '{}',
    now(),
    now()
  ) $$,
  'Auth-user creation binds the pre-send reservation'
);
select is(
  (select status::text from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000006'),
  'invited',
  'new Auth identity receives an invited membership before sign-in'
);
select is(
  (select invited_user_id::text from public.chronicle_invitations where email = 'delivery-recovery@example.invalid'),
  'd0000000-0000-4000-8000-000000000006',
  'new Auth identity is bound to the reservation'
);
select lives_ok(
  $$ update auth.users
     set last_sign_in_at = now()
     where id = 'd0000000-0000-4000-8000-000000000006' $$,
  'first sign-in activates a pre-send reservation'
);
select is(
  (select status::text from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000006'),
  'active',
  'reserved membership is active after sign-in'
);
select is(
  (select status::text from public.chronicle_invitations where email = 'delivery-recovery@example.invalid'),
  'accepted',
  'reserved invitation is accepted after sign-in'
);

select lives_ok(
  $$ insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    last_sign_in_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    'd0000000-0000-4000-8000-000000000007',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'existing-recipient@example.invalid',
    '',
    now(),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{}',
    now(),
    now()
  ) $$,
  'an already signed-in Auth identity can exist without chronicle access'
);
set local role service_role;
select lives_ok(
  $$ select * from public.reserve_chronicle_invitation(
    'd1000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000001',
    'existing-recipient@example.invalid',
    'player',
    'd2200000-0000-4000-8000-000000000007'
  ) $$,
  'reserving an existing signed-in identity restores access immediately'
);
reset role;
select is(
  (select status::text from public.memberships where user_id = 'd0000000-0000-4000-8000-000000000007'),
  'active',
  'existing signed-in recipient receives an active membership'
);
select is(
  (select status::text from public.chronicle_invitations where email = 'existing-recipient@example.invalid'),
  'accepted',
  'existing signed-in recipient invitation is accepted'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);

select throws_ok(
  $$ insert into public.characters (
    id, chronicle_id, subject_id, player_profile_id, character_name
  ) values (
    'd2000000-0000-4000-8000-000000000099',
    'd1000000-0000-4000-8000-000000000001',
    'd2100000-0000-4000-8000-000000000099',
    'd0000000-0000-4000-8000-000000000004',
    'Identity Squat'
  ) $$,
  '42501', null, 'browser cannot bind a new character to a co-member profile'
);
select lives_ok(
  $$ insert into public.characters (
    id, chronicle_id, subject_id, character_name
  ) values (
    'd2000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001',
    'd2100000-0000-4000-8000-000000000001',
    'Claimable Character'
  ) $$,
  'member may create an unbound character'
);
select throws_ok(
  $$ update public.characters
     set player_profile_id = 'd0000000-0000-4000-8000-000000000002'
     where id = 'd2000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'browser cannot self-claim an unbound character'
);
select is((select player_profile_id from public.characters where id = 'd2000000-0000-4000-8000-000000000001'), null::uuid, 'failed self-claim leaves character unassigned');
select throws_ok(
  $$ update public.characters set player_profile_id = null where id = 'd2000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'browser cannot clear an existing character binding'
);
select throws_ok(
  $$ update public.characters set player_profile_id = 'd0000000-0000-4000-8000-000000000004' where id = 'd2000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'browser cannot reassign an existing character binding'
);
select lives_ok(
  $$ update public.characters set character_name = 'Ordinary Edit Still Works' where id = 'd2000000-0000-4000-8000-000000000001' $$,
  'unchanged association does not block ordinary character edits'
);

reset role;
select set_config('request.jwt.claims', '{}', true);
select set_config('request.jwt.claim.sub', '', true);
select lives_ok(
  $$ insert into public.characters (
    id, chronicle_id, subject_id, player_profile_id, character_name
  ) values (
    'd2000000-0000-4000-8000-000000000002',
    'd1000000-0000-4000-8000-000000000001',
    'd2100000-0000-4000-8000-000000000002',
    'd0000000-0000-4000-8000-000000000004',
    'Trusted Provisioning'
  ) $$,
  'trusted database session may provision another active member'
);
select is((select count(*)::integer from public.characters where player_profile_id = 'd0000000-0000-4000-8000-000000000004'), 2, 'trusted provisioning may add another authoritative character association');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select lives_ok(
  $$ insert into public.sessions (
    id, chronicle_id, session_number, title, session_date, created_by,
    created_at, updated_at, revision, archived_at
  ) values (
    'd3000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001',
    1,
    'Audit normalization',
    '2026-08-21',
    'd0000000-0000-4000-8000-000000000004',
    '2000-01-01',
    '2001-01-01',
    99,
    now()
  ) $$,
  'content insert accepts but normalizes forged audit metadata'
);
select is((select created_by from public.sessions where id = 'd3000000-0000-4000-8000-000000000001'), 'd0000000-0000-4000-8000-000000000002'::uuid, 'content creator is forced to auth.uid()');
select is((select revision from public.sessions where id = 'd3000000-0000-4000-8000-000000000001'), 1::bigint, 'content revision is forced to one');
select ok((select archived_at is null from public.sessions where id = 'd3000000-0000-4000-8000-000000000001'), 'content cannot be born archived through spoofed metadata');
select ok(
  (select created_at = updated_at and created_at > '2026-01-01'::timestamptz from public.sessions where id = 'd3000000-0000-4000-8000-000000000001'),
  'content timestamps are database-owned at insert'
);
select throws_ok(
  $$ update public.sessions set created_at = '2000-01-01' where id = 'd3000000-0000-4000-8000-000000000001' $$,
  '22023', null, 'content created_at is immutable'
);
select throws_ok(
  $$ update public.sessions set created_by = 'd0000000-0000-4000-8000-000000000004' where id = 'd3000000-0000-4000-8000-000000000001' $$,
  '22023', null, 'content creator is immutable'
);
select throws_ok(
  $$ update public.profiles set created_at = '2000-01-01' where id = 'd0000000-0000-4000-8000-000000000002' $$,
  '22023', null, 'profile created_at is immutable'
);

select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000001', true);
select throws_ok(
  $$ update public.chronicles set created_by = 'd0000000-0000-4000-8000-000000000004' where id = 'd1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'chronicle creator is excluded from browser UPDATE grants'
);

select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select throws_ok(
  $$ insert into public.attachments (
    id, chronicle_id, kind, bucket_id, storage_path, file_name,
    mime_type, size_bytes, private_note_id
  ) values (
    'd6000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001',
    'handout',
    'chronicle-handouts',
    'd1000000-0000-4000-8000-000000000001/d6000000-0000-4000-8000-000000000001/spoof.png',
    'spoof.png',
    'image/png',
    12,
    'd2500000-0000-4000-8000-000000000001'
  ) $$,
  '42501', null, 'attachment INSERT cannot target another player private parent'
);
select lives_ok(
  $$ insert into public.attachments (
    id, chronicle_id, kind, bucket_id, storage_path, file_name,
    mime_type, size_bytes, session_id
  ) values (
    'd6000000-0000-4000-8000-000000000002',
    'd1000000-0000-4000-8000-000000000001',
    'handout',
    'chronicle-handouts',
    'd1000000-0000-4000-8000-000000000001/d6000000-0000-4000-8000-000000000002/parent.png',
    'parent.png',
    'image/png',
    12,
    'd3000000-0000-4000-8000-000000000002'
  ) $$,
  'attachment INSERT accepts a writable shared parent'
);
select is((select upload_status::text from public.attachments where id = 'd6000000-0000-4000-8000-000000000002'), 'pending', 'valid parent-bound metadata begins pending');
select throws_ok(
  $$ update public.attachments
     set private_note_id = 'd2500000-0000-4000-8000-000000000001', session_id = null
     where id = 'd6000000-0000-4000-8000-000000000002' $$,
  '42501', null, 'browser has no privilege to relink attachment parents'
);

reset role;
select set_config('request.jwt.claims', '{}', true);
select set_config('request.jwt.claim.sub', '', true);
select throws_ok(
  $$ update public.attachments
     set private_note_id = 'd2500000-0000-4000-8000-000000000001', session_id = null
     where id = 'd6000000-0000-4000-8000-000000000002' $$,
  '22023', null, 'attachment parent association is immutable even for trusted direct updates'
);
insert into storage.objects (bucket_id, name, owner_id, metadata)
values (
  'chronicle-handouts',
  'd1000000-0000-4000-8000-000000000001/d6000000-0000-4000-8000-000000000002/parent.png',
  'd0000000-0000-4000-8000-000000000004',
  '{"mimetype":"image/png","size":12}'::jsonb
);
set local role service_role;
select lives_ok(
  $$ select public.bind_validated_storage_object(
    'd6000000-0000-4000-8000-000000000002',
    'd0000000-0000-4000-8000-000000000002'
  ) $$,
  'service bind promotes valid parent-bound attachment and fixes object owner'
);
reset role;
select is((select upload_status::text from public.attachments where id = 'd6000000-0000-4000-8000-000000000002'), 'ready', 'validated parent-bound attachment becomes ready');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select is((select count(*)::integer from public.attachments where id = 'd6000000-0000-4000-8000-000000000002'), 1, 'uploader reads attachment while parent is shared');
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000004', true);
select is((select count(*)::integer from public.attachments where id = 'd6000000-0000-4000-8000-000000000002'), 1, 'peer reads ready attachment while parent is shared');
select is((select count(*)::integer from storage.objects where name like '%/parent.png'), 0, 'peer cannot bypass server-controlled signing while parent is shared');

select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select lives_ok(
  $$ update public.sessions
     set visibility = 'private', owner_id = 'd0000000-0000-4000-8000-000000000002'
     where id = 'd3000000-0000-4000-8000-000000000002' $$,
  'shared parent may become uploader-private'
);
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000004', true);
select is((select count(*)::integer from public.attachments where id = 'd6000000-0000-4000-8000-000000000002'), 0, 'peer attachment metadata follows parent private drift');
select is((select count(*)::integer from storage.objects where name like '%/parent.png'), 0, 'peer Storage access follows parent private drift');
select is((select count(*)::integer from public.activity_events where entity_type = 'attachment' and entity_id = 'd6000000-0000-4000-8000-000000000002'), 0, 'attachment activity follows current parent sharing state');
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select is((select count(*)::integer from public.attachments where id = 'd6000000-0000-4000-8000-000000000002'), 1, 'private-parent owner still reads attachment metadata');
select is((select count(*)::integer from storage.objects where name like '%/parent.png'), 0, 'private-parent owner must also use server-controlled signing');

reset role;
select set_config('request.jwt.claims', '{}', true);
select set_config('request.jwt.claim.sub', '', true);
update public.sessions
set visibility = 'scheduled_reveal', owner_id = null, reveal_at = now() + interval '1 day'
where id = 'd3000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select is((select count(*)::integer from public.attachments where id = 'd6000000-0000-4000-8000-000000000002'), 0, 'attachment metadata follows an unrevealed scheduled parent');
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000004', true);
select is((select count(*)::integer from storage.objects where name like '%/parent.png'), 0, 'Storage bytes follow an unrevealed scheduled parent');

reset role;
select set_config('request.jwt.claims', '{}', true);
select set_config('request.jwt.claim.sub', '', true);
update public.sessions
set reveal_at = now() - interval '1 day'
where id = 'd3000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000004', true);
select is((select count(*)::integer from public.attachments where id = 'd6000000-0000-4000-8000-000000000002'), 1, 'attachment metadata follows a revealed scheduled parent');
select is((select count(*)::integer from storage.objects where name like '%/parent.png'), 0, 'revealed parent still does not expose direct browser Storage access');

select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select lives_ok(
  $$ insert into public.attachments (
    id, chronicle_id, kind, bucket_id, storage_path, file_name, mime_type, size_bytes
  ) values (
    'd6000000-0000-4000-8000-000000000003',
    'd1000000-0000-4000-8000-000000000001',
    'handout',
    'chronicle-handouts',
    'd1000000-0000-4000-8000-000000000001/d6000000-0000-4000-8000-000000000003/pending.png',
    'pending.png',
    'image/png',
    12
  ) $$,
  'active uploader may create parentless pending metadata'
);
reset role;
select set_config('request.jwt.claims', '{}', true);
select set_config('request.jwt.claim.sub', '', true);
update public.memberships
set status = 'revoked', revoked_at = now()
where chronicle_id = 'd1000000-0000-4000-8000-000000000001'
  and user_id = 'd0000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select is((select count(*)::integer from public.attachments where id = 'd6000000-0000-4000-8000-000000000003'), 0, 'revoked uploader cannot retain pending metadata visibility');

reset role;
select ok(
  (select pg_catalog.pg_get_expr(policy.polqual, policy.polrelid) like '%can_read_attachment_parent%'
   from pg_catalog.pg_policy policy
   join pg_catalog.pg_class relation on relation.oid = policy.polrelid
   join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
   where namespace.nspname = 'public' and relation.relname = 'attachments' and policy.polname = 'attachments_select_visible'),
  'attachment SELECT policy dynamically checks its parent'
);
select ok(
  (select pg_catalog.pg_get_expr(policy.polwithcheck, policy.polrelid) like '%can_write_attachment_parent%'
   from pg_catalog.pg_policy policy
   join pg_catalog.pg_class relation on relation.oid = policy.polrelid
   join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
   where namespace.nspname = 'public' and relation.relname = 'attachments' and policy.polname = 'attachments_insert_writable'),
  'attachment INSERT policy requires a writable parent'
);
select ok(
  not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname like 'bbn_storage_%'
  ),
  'all Storage authorization is mediated by the fixed-TTL signing function'
);
select ok(
  not pg_catalog.has_column_privilege('authenticated', 'public.attachments', 'session_id', 'update')
  and not pg_catalog.has_column_privilege('authenticated', 'public.attachments', 'private_note_id', 'update'),
  'browser grants do not permit attachment parent relinking'
);

select * from finish();
rollback;

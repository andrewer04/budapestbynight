begin;

set local search_path = public, extensions;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{}', true);

-- Four active same-chronicle identities let every policy predicate be checked
-- for member A, member B, administrator, and Storyteller. Anonymous is the
-- fifth matrix identity. Multiple proposed rows with matching created_by/owner
-- values make INSERT/UPDATE WITH CHECK predicates meaningful for every user.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('b0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'matrix-a@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Matrix A"}', now(), now()),
  ('b0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'matrix-b@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Matrix B"}', now(), now()),
  ('b0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'matrix-admin@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Matrix Admin"}', now(), now()),
  ('b0000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'matrix-storyteller@example.invalid', '', now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Matrix Storyteller"}', now(), now());

insert into public.chronicles (id, slug, name)
values ('b1000000-0000-4000-8000-000000000001', 'policy-matrix', 'Policy Matrix Chronicle');

insert into public.memberships (chronicle_id, user_id, role, status, joined_at) values
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'player', 'active', now()),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'player', 'active', now()),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000003', 'administrator', 'active', now()),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000004', 'storyteller', 'active', now());

insert into public.characters (id, chronicle_id, character_name)
values ('b2500000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'Reserved matrix character');

insert into public.chronicle_invitations (
  id, chronicle_id, email, role, character_id, status, invited_by, invited_user_id
) values (
  'b2000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'matrix-pending@example.invalid',
  'player',
  'b2500000-0000-4000-8000-000000000001',
  'pending',
  'b0000000-0000-4000-8000-000000000003',
  null
);

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.sessions (
  id, chronicle_id, session_number, title, session_date, created_by
)
select ('b3000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       100 + g,
       'Matrix session ' || g,
       date '2026-08-01' + g,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.quests (id, chronicle_id, title, status, priority, created_by)
select ('b3100000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       'Matrix quest ' || g,
       'ongoing',
       'normal',
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.characters (
  id, chronicle_id, subject_id, player_profile_id, character_name, created_by
)
select ('b3200000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       ('b4100000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       user_id,
       'Matrix character ' || g,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.npcs (id, chronicle_id, subject_id, name, created_by)
select ('b3300000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       ('b4200000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'Matrix NPC ' || g,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.locations (id, chronicle_id, name, created_by)
select ('b3400000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       'Matrix location ' || g,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.inventory_items (id, chronicle_id, name, created_by)
select ('b3500000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       'Matrix inventory ' || g,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.boons (
  id, chronicle_id, debtor_subject_id, creditor_subject_id,
  debtor_label, creditor_label, severity, reason_markdown, created_by
)
select ('b3600000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       ('b4100000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b4200000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'snapshot debtor',
       'snapshot creditor',
       'minor',
       'Matrix boon ' || g,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.wishlist_entries (
  id, chronicle_id, name, requested_by_subject_id, created_by
)
select ('b3700000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       'Matrix wishlist ' || g,
       ('b4100000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.private_notes (id, chronicle_id, title, body_markdown, owner_id, created_by)
select ('b3800000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       'Matrix note ' || g,
       'private matrix body',
       user_id,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id
  from generate_series(1, 4) g
)
insert into public.homebrew_rules (id, chronicle_id, title, rule_markdown, created_by)
select ('b3900000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       'b1000000-0000-4000-8000-000000000001',
       'Matrix rule ' || g,
       'Matrix rule body',
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id,
         ('b7400000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as attachment_id
  from generate_series(1, 4) g
)
insert into public.attachments (
  id, chronicle_id, kind, bucket_id, storage_path, file_name,
  mime_type, size_bytes, uploader_id, created_by
)
select attachment_id,
       'b1000000-0000-4000-8000-000000000001',
       'handout',
       'chronicle-handouts',
       'b1000000-0000-4000-8000-000000000001/' || attachment_id::text || '/matrix-pending-' || g || '.png',
       'matrix-pending-' || g || '.png',
       'image/png',
       12,
       user_id,
       user_id
from identities;

with identities as (
  select g,
         ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as user_id,
         ('b7500000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid as attachment_id
  from generate_series(1, 4) g
)
insert into public.attachments (
  id, chronicle_id, kind, bucket_id, storage_path, file_name,
  mime_type, size_bytes, uploader_id, created_by
)
select attachment_id,
       'b1000000-0000-4000-8000-000000000001',
       'handout',
       'chronicle-handouts',
       'b1000000-0000-4000-8000-000000000001/' || attachment_id::text || '/matrix-ready-' || g || '.png',
       'matrix-ready-' || g || '.png',
       'image/png',
       12,
       user_id,
       user_id
from identities;

insert into storage.objects (bucket_id, name, owner_id, metadata)
select attachment.bucket_id,
       attachment.storage_path,
       attachment.uploader_id::text,
       '{"mimetype":"image/png","size":12}'::jsonb
from public.attachments attachment
where attachment.id::text like 'b7500000-%';

update public.attachments
set upload_status = 'ready'
where id::text like 'b7500000-%';

-- One per identity ensures created_by and private-note owner predicates have a
-- matching proposed/target row for all relationship policies.
insert into public.session_quests (chronicle_id, session_id, quest_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3100000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.session_npcs (chronicle_id, session_id, npc_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3300000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.session_locations (chronicle_id, session_id, location_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3400000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.quest_npcs (chronicle_id, quest_id, npc_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3100000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3300000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.quest_locations (chronicle_id, quest_id, location_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3100000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3400000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.npc_locations (chronicle_id, npc_id, location_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3300000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3400000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.note_sessions (chronicle_id, note_id, session_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3800000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.note_quests (chronicle_id, note_id, quest_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3800000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3100000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.note_npcs (chronicle_id, note_id, npc_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3800000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3300000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

insert into public.note_locations (chronicle_id, note_id, location_id, created_by)
select 'b1000000-0000-4000-8000-000000000001',
       ('b3800000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b3400000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
       ('b0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
from generate_series(1, 4) g;

create temporary table policy_matrix_identities (
  identity_name text primary key,
  subject_id uuid
) on commit drop;

insert into policy_matrix_identities values
  ('anonymous', null),
  ('member_a', 'b0000000-0000-4000-8000-000000000001'),
  ('member_b', 'b0000000-0000-4000-8000-000000000002'),
  ('administrator', 'b0000000-0000-4000-8000-000000000003'),
  ('storyteller', 'b0000000-0000-4000-8000-000000000004');

create or replace function pg_temp.evaluate_policy_predicate(
  p_subject_id uuid,
  p_schema_name text,
  p_table_name text,
  p_using_expression text,
  p_check_expression text,
  p_row_filter text
)
returns boolean
language plpgsql
volatile
security definer
-- pg_get_expr renders policy-local object references without qualification;
-- mirror the policy creation context while the target relation itself remains
-- identifier-quoted in the dynamic statement below.
set search_path = public, storage
as $$
declare
  v_expression text;
  v_result boolean;
begin
  perform pg_catalog.set_config(
    'request.jwt.claim.sub',
    coalesce(p_subject_id::text, ''),
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claims',
    case when p_subject_id is null then '{}'
      else pg_catalog.format('{"sub":"%s","role":"authenticated"}', p_subject_id)
    end,
    true
  );

  v_expression := pg_catalog.format(
    '(%s) and (%s)',
    coalesce(p_using_expression, 'true'),
    coalesce(p_check_expression, 'true')
  );

  execute pg_catalog.format(
    'select coalesce(bool_or(%s), false) from %I.%I where %s',
    v_expression,
    p_schema_name,
    p_table_name,
    p_row_filter
  ) into v_result;

  return coalesce(v_result, false);
end;
$$;

-- One assertion per installed policy per required identity: 72 policies x 5.
select plan((select count(*)::integer * 5 from pg_catalog.pg_policy policy
  join pg_catalog.pg_class relation on relation.oid = policy.polrelid
  join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
  where namespace.nspname in ('public', 'storage')
    and (namespace.nspname <> 'storage' or policy.polname like 'bbn_storage_%')));

with policies as (
  select namespace.nspname as schema_name,
         relation.relname as table_name,
         policy.polname as policy_name,
         policy.polcmd,
         pg_catalog.pg_get_expr(policy.polqual, policy.polrelid) as using_expression,
         pg_catalog.pg_get_expr(policy.polwithcheck, policy.polrelid) as check_expression,
         case
           when namespace.nspname = 'storage' then
             $$name like 'b1000000-0000-4000-8000-000000000001/%'$$
           when relation.relname = 'profiles' then
             $$id::text like 'b0000000-%'$$
           when relation.relname = 'chronicles' then
             $$id = 'b1000000-0000-4000-8000-000000000001'::uuid$$
           else
             $$chronicle_id = 'b1000000-0000-4000-8000-000000000001'::uuid$$
         end as row_filter
  from pg_catalog.pg_policy policy
  join pg_catalog.pg_class relation on relation.oid = policy.polrelid
  join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
  where namespace.nspname in ('public', 'storage')
    and (namespace.nspname <> 'storage' or policy.polname like 'bbn_storage_%')
), evaluated as materialized (
  select policy.*,
         identity.identity_name,
         pg_temp.evaluate_policy_predicate(
           identity.subject_id,
           policy.schema_name,
           policy.table_name,
           policy.using_expression,
           policy.check_expression,
           policy.row_filter
         ) as actual
  from policies policy
  cross join policy_matrix_identities identity
)
select ok(
  actual = case
    when identity_name = 'anonymous' then false
    when policy_name = 'invitations_select_admins' then
      identity_name = 'administrator'
    else true
  end,
  pg_catalog.format(
    '%s policy %I.%I/%I under %s',
    case polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
      when 'w' then 'UPDATE' when 'd' then 'DELETE' else polcmd::text end,
    schema_name,
    table_name,
    policy_name,
    identity_name
  )
)
from evaluated
order by schema_name, table_name, policy_name, identity_name;

select * from finish();
rollback;

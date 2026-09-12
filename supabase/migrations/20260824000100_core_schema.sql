-- Budapest by Night: foundational types, tenant data model, constraints, and indexes.
-- This migration intentionally contains no permissive RLS policies. Access is added
-- only after all authorization helpers exist in the following migrations.

create extension if not exists pgcrypto with schema extensions;

-- PostgreSQL marks generic array_to_string(anyarray, ...) stable because some
-- element output functions can be locale-sensitive. text output is immutable,
-- so this narrowly typed wrapper is safe in stored generated columns.
create or replace function public.text_array_to_search_text(p_values text[])
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select pg_catalog.array_to_string(p_values, ' ');
$$;

create type public.app_role as enum ('player', 'storyteller', 'administrator');
create type public.membership_status as enum ('invited', 'active', 'revoked');
create type public.invitation_status as enum ('pending', 'accepted', 'revoked');
create type public.content_visibility as enum ('shared', 'private', 'storyteller_only', 'scheduled_reveal');
create type public.quest_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.quest_status as enum ('upcoming', 'ongoing', 'completed');
create type public.subject_kind as enum ('player_character', 'npc');
create type public.npc_status as enum ('active', 'missing', 'dead', 'unknown');
create type public.boon_severity as enum ('trivial', 'minor', 'major', 'life');
create type public.boon_status as enum ('owed', 'called_in', 'fulfilled', 'disputed');
create type public.wishlist_status as enum ('wanted', 'researching', 'acquired', 'unavailable');
create type public.attachment_kind as enum ('portrait', 'location_image', 'handout');
create type public.attachment_upload_status as enum ('pending', 'ready', 'rejected');
create type public.activity_action as enum ('created', 'updated', 'archived', 'restored');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 100),
  avatar_path text,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.chronicles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 120),
  summary_markdown text not null default '',
  current_situation_markdown text not null default '',
  major_events text[] not null default '{}',
  important_factions_markdown text not null default '',
  unresolved_threads_markdown text not null default '',
  next_session_at timestamptz,
  next_session_title text check (next_session_title is null or char_length(next_session_title) between 1 and 160),
  next_session_note text,
  next_session_location text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null default 'player',
  status public.membership_status not null default 'invited',
  primary_character_id uuid,
  invited_by uuid references public.profiles (id) on delete set null,
  joined_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chronicle_id, user_id),
  check (
    (status = 'invited' and joined_at is null and revoked_at is null)
    or (status = 'active' and joined_at is not null and revoked_at is null)
    or (status = 'revoked' and revoked_at is not null)
  )
);

create table public.chronicle_invitations (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320 and position('@' in email) > 1),
  role public.app_role not null default 'player',
  character_id uuid,
  status public.invitation_status not null default 'pending',
  invited_by uuid not null references public.profiles (id) on delete restrict,
  invited_user_id uuid references public.profiles (id) on delete set null,
  last_sent_at timestamptz not null default now(),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'pending' and accepted_at is null and revoked_at is null)
    or (status = 'accepted' and accepted_at is not null and revoked_at is null)
    or (status = 'revoked' and revoked_at is not null)
  ),
  check (
    (role = 'player' and character_id is not null)
    or (role <> 'player' and character_id is null)
  )
);

create unique index chronicle_invitations_pending_email_idx
  on public.chronicle_invitations (chronicle_id, lower(email))
  where status = 'pending';

create unique index chronicle_invitations_pending_character_idx
  on public.chronicle_invitations (chronicle_id, character_id)
  where status = 'pending' and character_id is not null;

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  kind public.subject_kind not null,
  display_name text not null check (char_length(display_name) between 1 and 120),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  unique (chronicle_id, id)
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  session_number integer not null check (session_number > 0),
  title text not null check (char_length(title) between 1 and 200),
  session_date date not null,
  summary_markdown text not null default '',
  plot_markdown text not null default '',
  major_events text[] not null default '{}',
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  shared_search_vector tsvector generated always as (
    case when visibility in ('shared', 'scheduled_reveal') then
      setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(summary_markdown, '')), 'B') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(plot_markdown, '')), 'C') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(public.text_array_to_search_text(major_events), '')), 'C')
    else null end
  ) stored,
  unique (chronicle_id, id),
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

-- Only rows already visible to all members participate in numbering
-- uniqueness. A shared insert must not reveal a secret/future session number
-- through a unique-constraint error.
create unique index sessions_chronicle_shared_number_idx
  on public.sessions (chronicle_id, session_number)
  where visibility = 'shared';

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description_markdown text not null default '',
  status public.quest_status not null default 'upcoming',
  priority public.quest_priority not null default 'normal',
  owner_subject_id uuid,
  owner_label text not null default 'Coterie' check (char_length(owner_label) between 1 and 120),
  due_at timestamptz,
  completed_at timestamptz,
  outcome_markdown text,
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  shared_search_vector tsvector generated always as (
    case when visibility in ('shared', 'scheduled_reveal') then
      setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(description_markdown, '')), 'B') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(outcome_markdown, '')), 'C')
    else null end
  ) stored,
  unique (chronicle_id, id),
  foreign key (chronicle_id, owner_subject_id) references public.subjects (chronicle_id, id) on delete restrict,
  check (
    (status = 'completed' and completed_at is not null)
    or (status <> 'completed' and completed_at is null)
  ),
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  subject_id uuid not null default gen_random_uuid(),
  player_profile_id uuid references public.profiles (id) on delete set null,
  character_name text not null check (char_length(character_name) between 1 and 120),
  clan text,
  description_markdown text not null default '',
  background_markdown text not null default '',
  known_connections_markdown text not null default '',
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  unique (subject_id),
  unique (chronicle_id, id),
  foreign key (chronicle_id, subject_id) references public.subjects (chronicle_id, id) on delete restrict deferrable initially deferred,
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

alter table public.memberships
  add constraint memberships_primary_character_fk
  foreign key (chronicle_id, primary_character_id)
  references public.characters (chronicle_id, id) on delete restrict;

alter table public.chronicle_invitations
  add constraint chronicle_invitations_character_fk
  foreign key (chronicle_id, character_id)
  references public.characters (chronicle_id, id) on delete restrict;

create unique index memberships_primary_character_idx
  on public.memberships (chronicle_id, primary_character_id)
  where primary_character_id is not null and status in ('invited', 'active');

create table public.npcs (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  subject_id uuid not null default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  alias text,
  faction text,
  relationship text,
  status public.npc_status not null default 'unknown',
  description_markdown text not null default '',
  first_appearance_session_id uuid,
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  shared_search_vector tsvector generated always as (
    case when visibility in ('shared', 'scheduled_reveal') then
      setweight(to_tsvector('simple'::regconfig, coalesce(name, '')), 'A') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(alias, '')), 'A') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(faction, '')), 'B') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(description_markdown, '')), 'C')
    else null end
  ) stored,
  unique (subject_id),
  unique (chronicle_id, id),
  foreign key (chronicle_id, subject_id) references public.subjects (chronicle_id, id) on delete restrict deferrable initially deferred,
  foreign key (chronicle_id, first_appearance_session_id) references public.sessions (chronicle_id, id) on delete restrict,
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  district text,
  status text,
  description_markdown text not null default '',
  importance_markdown text not null default '',
  map_reference text,
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  shared_search_vector tsvector generated always as (
    case when visibility in ('shared', 'scheduled_reveal') then
      setweight(to_tsvector('simple'::regconfig, coalesce(name, '')), 'A') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(district, '')), 'B') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(description_markdown, '')), 'C') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(importance_markdown, '')), 'C')
    else null end
  ) stored,
  unique (chronicle_id, id),
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  description_markdown text not null default '',
  quantity integer not null default 1 check (quantity >= 0),
  category text,
  holder text,
  acquisition_source text,
  notes_markdown text not null default '',
  related_session_id uuid,
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  shared_search_vector tsvector generated always as (
    case when visibility in ('shared', 'scheduled_reveal') then
      setweight(to_tsvector('simple'::regconfig, coalesce(name, '')), 'A') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(description_markdown, '')), 'B') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(category, '')), 'C') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(notes_markdown, '')), 'C')
    else null end
  ) stored,
  private_search_vector tsvector generated always as (
    case when visibility = 'private' then
      setweight(to_tsvector('simple'::regconfig, coalesce(name, '')), 'A') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(description_markdown, '')), 'B') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(category, '')), 'C') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(notes_markdown, '')), 'C')
    else null end
  ) stored,
  unique (chronicle_id, id),
  foreign key (chronicle_id, related_session_id) references public.sessions (chronicle_id, id) on delete restrict,
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

create table public.boons (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  debtor_subject_id uuid not null,
  creditor_subject_id uuid not null,
  debtor_label text not null,
  creditor_label text not null,
  severity public.boon_severity not null,
  reason_markdown text not null,
  status public.boon_status not null default 'owed',
  boon_date date not null default current_date,
  related_session_id uuid,
  notes_markdown text not null default '',
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  unique (chronicle_id, id),
  foreign key (chronicle_id, debtor_subject_id) references public.subjects (chronicle_id, id) on delete restrict,
  foreign key (chronicle_id, creditor_subject_id) references public.subjects (chronicle_id, id) on delete restrict,
  foreign key (chronicle_id, related_session_id) references public.sessions (chronicle_id, id) on delete restrict,
  check (debtor_subject_id <> creditor_subject_id),
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

create table public.wishlist_entries (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  description_markdown text not null default '',
  category text,
  priority public.quest_priority not null default 'normal',
  requested_by_subject_id uuid,
  requested_by_label text not null default 'Coterie',
  status public.wishlist_status not null default 'wanted',
  estimated_cost text,
  acquisition_lead text,
  related_quest_id uuid,
  related_location_id uuid,
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  unique (chronicle_id, id),
  foreign key (chronicle_id, requested_by_subject_id) references public.subjects (chronicle_id, id) on delete restrict,
  foreign key (chronicle_id, related_quest_id) references public.quests (chronicle_id, id) on delete restrict,
  foreign key (chronicle_id, related_location_id) references public.locations (chronicle_id, id) on delete restrict,
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

create table public.private_notes (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  title text not null default 'Untitled note' check (char_length(title) between 1 and 200),
  body_markdown text not null default '',
  tags text[] not null default '{}',
  pinned boolean not null default false,
  visibility public.content_visibility not null default 'private' check (visibility = 'private'),
  owner_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz check (reveal_at is null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  private_search_vector tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(body_markdown, '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(public.text_array_to_search_text(tags), '')), 'C')
  ) stored,
  unique (chronicle_id, id)
);

create table public.homebrew_rules (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  category text,
  rule_markdown text not null,
  rationale_markdown text not null default '',
  version_label text,
  revision_date date not null default current_date,
  official_rule_url text check (official_rule_url is null or official_rule_url ~ '^https?://'),
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  shared_search_vector tsvector generated always as (
    case when visibility in ('shared', 'scheduled_reveal') then
      setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(category, '')), 'B') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(rule_markdown, '')), 'B') ||
      setweight(to_tsvector('simple'::regconfig, coalesce(rationale_markdown, '')), 'C')
    else null end
  ) stored,
  unique (chronicle_id, id),
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  kind public.attachment_kind not null,
  bucket_id text not null check (bucket_id in ('chronicle-portraits', 'chronicle-location-images', 'chronicle-handouts')),
  storage_path text not null,
  file_name text not null check (
    char_length(file_name) between 1 and 255
    and file_name not in ('.', '..')
    and file_name !~ '[[:cntrl:]]'
    and position('/' in file_name) = 0
    and position(E'\\' in file_name) = 0
  ),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  alt_text text,
  character_id uuid,
  npc_id uuid,
  location_id uuid,
  session_id uuid,
  quest_id uuid,
  inventory_item_id uuid,
  private_note_id uuid,
  homebrew_rule_id uuid,
  visibility public.content_visibility not null default 'shared',
  owner_id uuid references public.profiles (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  uploader_id uuid not null references public.profiles (id) on delete restrict default auth.uid(),
  upload_status public.attachment_upload_status not null default 'pending',
  reveal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision > 0),
  archived_at timestamptz,
  unique (bucket_id, storage_path),
  unique (chronicle_id, id),
  foreign key (chronicle_id, character_id) references public.characters (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, npc_id) references public.npcs (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, location_id) references public.locations (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, session_id) references public.sessions (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, quest_id) references public.quests (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, inventory_item_id) references public.inventory_items (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, private_note_id) references public.private_notes (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, homebrew_rule_id) references public.homebrew_rules (chronicle_id, id) on delete cascade,
  check (
    storage_path = chronicle_id::text || '/' || id::text || '/' || file_name
    and storage_path !~ '[[:cntrl:]]'
    and position(E'\\' in storage_path) = 0
  ),
  check (num_nonnulls(character_id, npc_id, location_id, session_id, quest_id, inventory_item_id, private_note_id, homebrew_rule_id) <= 1),
  check (
    (bucket_id = 'chronicle-portraits' and kind = 'portrait' and mime_type in ('image/jpeg', 'image/png', 'image/webp'))
    or (bucket_id = 'chronicle-location-images' and kind = 'location_image' and mime_type in ('image/jpeg', 'image/png', 'image/webp'))
    or (bucket_id = 'chronicle-handouts' and kind = 'handout')
  ),
  check (
    (visibility = 'private' and owner_id is not null and reveal_at is null)
    or (visibility = 'scheduled_reveal' and owner_id is null and reveal_at is not null)
    or (visibility in ('shared', 'storyteller_only') and owner_id is null and reveal_at is null)
  )
);

create table public.activity_events (
  id bigint generated always as identity primary key,
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  entity_type text not null check (entity_type in ('session', 'quest', 'character', 'npc', 'location', 'inventory_item', 'boon', 'wishlist_entry', 'homebrew_rule', 'attachment')),
  entity_id uuid not null,
  action public.activity_action not null,
  title text not null,
  source_visibility public.content_visibility not null default 'shared' check (source_visibility = 'shared'),
  occurred_at timestamptz not null default now()
);

-- Explicit, tenant-safe relationship tables for the browsable graph.
create table public.session_quests (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  session_id uuid not null,
  quest_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (session_id, quest_id),
  foreign key (chronicle_id, session_id) references public.sessions (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, quest_id) references public.quests (chronicle_id, id) on delete cascade
);

create table public.session_npcs (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  session_id uuid not null,
  npc_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (session_id, npc_id),
  foreign key (chronicle_id, session_id) references public.sessions (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, npc_id) references public.npcs (chronicle_id, id) on delete cascade
);

create table public.session_locations (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  session_id uuid not null,
  location_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (session_id, location_id),
  foreign key (chronicle_id, session_id) references public.sessions (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, location_id) references public.locations (chronicle_id, id) on delete cascade
);

create table public.quest_npcs (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  quest_id uuid not null,
  npc_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (quest_id, npc_id),
  foreign key (chronicle_id, quest_id) references public.quests (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, npc_id) references public.npcs (chronicle_id, id) on delete cascade
);

create table public.quest_locations (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  quest_id uuid not null,
  location_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (quest_id, location_id),
  foreign key (chronicle_id, quest_id) references public.quests (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, location_id) references public.locations (chronicle_id, id) on delete cascade
);

create table public.npc_locations (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  npc_id uuid not null,
  location_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (npc_id, location_id),
  foreign key (chronicle_id, npc_id) references public.npcs (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, location_id) references public.locations (chronicle_id, id) on delete cascade
);

-- Private note links remain in owner-scoped tables and are never read by shared search/activity.
create table public.note_sessions (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  note_id uuid not null,
  session_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (note_id, session_id),
  foreign key (chronicle_id, note_id) references public.private_notes (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, session_id) references public.sessions (chronicle_id, id) on delete cascade
);

create table public.note_quests (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  note_id uuid not null,
  quest_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (note_id, quest_id),
  foreign key (chronicle_id, note_id) references public.private_notes (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, quest_id) references public.quests (chronicle_id, id) on delete cascade
);

create table public.note_npcs (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  note_id uuid not null,
  npc_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (note_id, npc_id),
  foreign key (chronicle_id, note_id) references public.private_notes (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, npc_id) references public.npcs (chronicle_id, id) on delete cascade
);

create table public.note_locations (
  chronicle_id uuid not null references public.chronicles (id) on delete cascade,
  note_id uuid not null,
  location_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (note_id, location_id),
  foreign key (chronicle_id, note_id) references public.private_notes (chronicle_id, id) on delete cascade,
  foreign key (chronicle_id, location_id) references public.locations (chronicle_id, id) on delete cascade
);

-- Foreign-key, tenant/filter, archive, and full-text indexes.
create index chronicles_created_by_idx on public.chronicles (created_by) where created_by is not null;
create index memberships_user_active_idx on public.memberships (user_id, chronicle_id) where status = 'active';
create index memberships_user_idx on public.memberships (user_id);
create index memberships_chronicle_status_idx on public.memberships (chronicle_id, status, role);
create index memberships_invited_by_idx on public.memberships (invited_by) where invited_by is not null;
create index invitations_chronicle_status_idx on public.chronicle_invitations (chronicle_id, status, created_at desc);
create index invitations_invited_by_idx on public.chronicle_invitations (invited_by);
create index invitations_invited_user_idx on public.chronicle_invitations (invited_user_id) where invited_user_id is not null;

create index subjects_chronicle_active_idx on public.subjects (chronicle_id, kind, display_name) where archived_at is null;
create index subjects_created_by_idx on public.subjects (created_by) where created_by is not null;

create index sessions_chronicle_active_idx on public.sessions (chronicle_id, session_date desc, session_number desc) where archived_at is null;
create index sessions_owner_private_idx on public.sessions (owner_id, chronicle_id, updated_at desc) where visibility = 'private';
create index sessions_created_by_idx on public.sessions (created_by) where created_by is not null;
create index sessions_shared_search_idx on public.sessions using gin (shared_search_vector) where shared_search_vector is not null;

create index quests_chronicle_board_idx on public.quests (chronicle_id, status, priority, updated_at desc) where archived_at is null;
create index quests_owner_subject_idx on public.quests (owner_subject_id) where owner_subject_id is not null;
create index quests_owner_private_idx on public.quests (owner_id, chronicle_id, updated_at desc) where visibility = 'private';
create index quests_created_by_idx on public.quests (created_by) where created_by is not null;
create index quests_shared_search_idx on public.quests using gin (shared_search_vector) where shared_search_vector is not null;

create index characters_chronicle_active_idx on public.characters (chronicle_id, character_name) where archived_at is null;
create index characters_player_profile_idx on public.characters (player_profile_id) where player_profile_id is not null;
create index characters_owner_private_idx on public.characters (owner_id, chronicle_id) where visibility = 'private';
create index characters_created_by_idx on public.characters (created_by) where created_by is not null;

create index npcs_chronicle_filter_idx on public.npcs (chronicle_id, status, faction) where archived_at is null;
create index npcs_first_session_idx on public.npcs (first_appearance_session_id) where first_appearance_session_id is not null;
create index npcs_owner_private_idx on public.npcs (owner_id, chronicle_id) where visibility = 'private';
create index npcs_created_by_idx on public.npcs (created_by) where created_by is not null;
create index npcs_shared_search_idx on public.npcs using gin (shared_search_vector) where shared_search_vector is not null;

create index locations_chronicle_active_idx on public.locations (chronicle_id, district, name) where archived_at is null;
create index locations_owner_private_idx on public.locations (owner_id, chronicle_id) where visibility = 'private';
create index locations_created_by_idx on public.locations (created_by) where created_by is not null;
create index locations_shared_search_idx on public.locations using gin (shared_search_vector) where shared_search_vector is not null;

create index inventory_chronicle_shared_idx on public.inventory_items (chronicle_id, category, updated_at desc) where visibility = 'shared' and archived_at is null;
create index inventory_owner_private_idx on public.inventory_items (owner_id, chronicle_id, updated_at desc) where visibility = 'private' and archived_at is null;
create index inventory_related_session_idx on public.inventory_items (related_session_id) where related_session_id is not null;
create index inventory_created_by_idx on public.inventory_items (created_by) where created_by is not null;
create index inventory_shared_search_idx on public.inventory_items using gin (shared_search_vector) where shared_search_vector is not null;
create index inventory_private_search_idx on public.inventory_items using gin (private_search_vector) where private_search_vector is not null;

create index boons_chronicle_status_idx on public.boons (chronicle_id, status, boon_date desc) where archived_at is null;
create index boons_debtor_idx on public.boons (debtor_subject_id, status) where archived_at is null;
create index boons_creditor_idx on public.boons (creditor_subject_id, status) where archived_at is null;
create index boons_related_session_idx on public.boons (related_session_id) where related_session_id is not null;
create index boons_owner_private_idx on public.boons (owner_id, chronicle_id) where visibility = 'private';
create index boons_created_by_idx on public.boons (created_by) where created_by is not null;

create index wishlist_chronicle_status_idx on public.wishlist_entries (chronicle_id, status, priority) where archived_at is null;
create index wishlist_requested_by_idx on public.wishlist_entries (requested_by_subject_id) where requested_by_subject_id is not null;
create index wishlist_related_quest_idx on public.wishlist_entries (related_quest_id) where related_quest_id is not null;
create index wishlist_related_location_idx on public.wishlist_entries (related_location_id) where related_location_id is not null;
create index wishlist_owner_private_idx on public.wishlist_entries (owner_id, chronicle_id) where visibility = 'private';
create index wishlist_created_by_idx on public.wishlist_entries (created_by) where created_by is not null;

create index private_notes_owner_active_idx on public.private_notes (owner_id, chronicle_id, pinned desc, updated_at desc) where archived_at is null;
create index private_notes_created_by_idx on public.private_notes (created_by) where created_by is not null;
create index private_notes_search_idx on public.private_notes using gin (private_search_vector);

create index homebrew_chronicle_category_idx on public.homebrew_rules (chronicle_id, category, revision_date desc) where archived_at is null;
create index homebrew_owner_private_idx on public.homebrew_rules (owner_id, chronicle_id) where visibility = 'private';
create index homebrew_created_by_idx on public.homebrew_rules (created_by) where created_by is not null;
create index homebrew_shared_search_idx on public.homebrew_rules using gin (shared_search_vector) where shared_search_vector is not null;

create index attachments_chronicle_entity_idx on public.attachments (chronicle_id, kind, updated_at desc) where archived_at is null;
create index attachments_owner_private_idx on public.attachments (owner_id, chronicle_id) where visibility = 'private';
create index attachments_created_by_idx on public.attachments (created_by) where created_by is not null;
create index attachments_uploader_idx on public.attachments (uploader_id);
create index attachments_character_idx on public.attachments (character_id) where character_id is not null;
create index attachments_npc_idx on public.attachments (npc_id) where npc_id is not null;
create index attachments_location_idx on public.attachments (location_id) where location_id is not null;
create index attachments_session_idx on public.attachments (session_id) where session_id is not null;
create index attachments_quest_idx on public.attachments (quest_id) where quest_id is not null;
create index attachments_inventory_idx on public.attachments (inventory_item_id) where inventory_item_id is not null;
create index attachments_note_idx on public.attachments (private_note_id) where private_note_id is not null;
create index attachments_rule_idx on public.attachments (homebrew_rule_id) where homebrew_rule_id is not null;

create index activity_chronicle_feed_idx on public.activity_events (chronicle_id, occurred_at desc, id desc);
create index activity_actor_idx on public.activity_events (actor_id, occurred_at desc) where actor_id is not null;
create index activity_entity_idx on public.activity_events (entity_type, entity_id, occurred_at desc);

create index session_quests_chronicle_session_idx on public.session_quests (chronicle_id, session_id);
create index session_quests_chronicle_quest_idx on public.session_quests (chronicle_id, quest_id);
create index session_npcs_chronicle_session_idx on public.session_npcs (chronicle_id, session_id);
create index session_npcs_chronicle_npc_idx on public.session_npcs (chronicle_id, npc_id);
create index session_locations_chronicle_session_idx on public.session_locations (chronicle_id, session_id);
create index session_locations_chronicle_location_idx on public.session_locations (chronicle_id, location_id);
create index quest_npcs_chronicle_quest_idx on public.quest_npcs (chronicle_id, quest_id);
create index quest_npcs_chronicle_npc_idx on public.quest_npcs (chronicle_id, npc_id);
create index quest_locations_chronicle_quest_idx on public.quest_locations (chronicle_id, quest_id);
create index quest_locations_chronicle_location_idx on public.quest_locations (chronicle_id, location_id);
create index npc_locations_chronicle_npc_idx on public.npc_locations (chronicle_id, npc_id);
create index npc_locations_chronicle_location_idx on public.npc_locations (chronicle_id, location_id);
create index note_sessions_chronicle_note_idx on public.note_sessions (chronicle_id, note_id);
create index note_sessions_chronicle_session_idx on public.note_sessions (chronicle_id, session_id);
create index note_quests_chronicle_note_idx on public.note_quests (chronicle_id, note_id);
create index note_quests_chronicle_quest_idx on public.note_quests (chronicle_id, quest_id);
create index note_npcs_chronicle_note_idx on public.note_npcs (chronicle_id, note_id);
create index note_npcs_chronicle_npc_idx on public.note_npcs (chronicle_id, npc_id);
create index note_locations_chronicle_note_idx on public.note_locations (chronicle_id, note_id);
create index note_locations_chronicle_location_idx on public.note_locations (chronicle_id, location_id);
create index session_quests_created_by_idx on public.session_quests (created_by) where created_by is not null;
create index session_npcs_created_by_idx on public.session_npcs (created_by) where created_by is not null;
create index session_locations_created_by_idx on public.session_locations (created_by) where created_by is not null;
create index quest_npcs_created_by_idx on public.quest_npcs (created_by) where created_by is not null;
create index quest_locations_created_by_idx on public.quest_locations (created_by) where created_by is not null;
create index npc_locations_created_by_idx on public.npc_locations (created_by) where created_by is not null;
create index note_sessions_created_by_idx on public.note_sessions (created_by) where created_by is not null;
create index note_quests_created_by_idx on public.note_quests (created_by) where created_by is not null;
create index note_npcs_created_by_idx on public.note_npcs (created_by) where created_by is not null;
create index note_locations_created_by_idx on public.note_locations (created_by) where created_by is not null;

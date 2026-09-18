# Budapest by Night

An invite-only player portal for a Vampire: The Masquerade chronicle. The React/Vite client uses Supabase Auth, Postgres, Row Level Security, Edge Functions, and private Storage. `gui_specification.md` remains the product and visual reference; `plan.md` records the production architecture and acceptance criteria.

## Prerequisites

- Node.js 20.19+ or 22.12+
- Docker Desktop (for the local Supabase stack)
- Supabase CLI (`npm install` installs the project-pinned CLI)

## Run the complete local stack

```powershell
npm install
npm run db:start
Copy-Item .env.example .env.local
npm run db:reset
npm run dev
```

Copy the local API URL and anon key printed by `supabase start` into `.env.local`, then open `http://127.0.0.1:5173/`. The reset command replays every migration and loads the development seed chronicle.

### Start with an empty portal

To create the schema without loading the development chronicle, run:

```powershell
npm run db:reset -- --no-seed
```

This clears the local database and reapplies every migration, but skips `supabase/seed.sql`. Set `VITE_DEMO_MODE=false` in `.env.local` as well; demo mode shows separate in-memory data even when the database is empty.

To exercise the UI without Docker or credentials, set `VITE_DEMO_MODE=true` in `.env.local`. Demo data lives only in memory, never in `localStorage`, and resets on reload. Production builds must set `VITE_DEMO_MODE=false` and provide both Supabase variables.

## Environment variables

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | Public Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Public anon key; RLS remains the authorization boundary |
| `VITE_SITE_URL` | Exact local/production callback origin; Vercel Preview derives this from its branch/deployment URL |
| `VITE_DEMO_MODE` | Local-only in-memory adapter; must be `false` in production |
| `VITE_DEFAULT_LOCALE` | UI locale for the deployment; defaults to `hu` and is not user-selectable |

The browser must never receive the service-role key. The invite Edge Function reads `SUPABASE_SERVICE_ROLE_KEY` only from Supabase function secrets. Every Vercel Preview must use a separate preview Supabase project; see the deployment guide for the scoped preview redirect and Edge Function origin settings.

## Verification

```powershell
npm run test
npm run build
npm run test:db
```

`npm run test:db` requires the local Supabase stack. It exercises RLS as anonymous users, unrelated members, members of the active chronicle, administrators, and Storytellers.

## Administrator bootstrap

Set up the initial administrator only from a trusted local or server environment. The browser uses a low-privilege publishable key and cannot grant itself administrator access.

For a local stack, run these commands from the repository root:

```powershell
npm run db:start
npm run db:reset
npx supabase status --output env
```

The last command prints the local API URL, Studio URL, and credentials. Treat its secret/service-role value as sensitive and never put it in `.env.local` or browser code. The Supabase CLI has no Auth-user creation subcommand; create the initial user in local Studio instead:

1. Open the `STUDIO_URL` printed by `npx supabase status --output env` (normally `http://127.0.0.1:54323`).
2. Go to **Authentication → Users → Add user → Create new user**. Enter the administrator's email and a temporary development password, then create the user.
3. In **SQL Editor**, run the following query and copy the returned `id` for that email:

   ```sql
   select id, email
   from auth.users
   where email = 'admin@example.test';
   ```

4. Replace `<auth-user-uuid>` below with that `id`, then run the whole block in **SQL Editor**. Creating the Auth user automatically creates its `public.profiles` row; this block grants the initial active administrator membership and associates the first seeded character (Barna Áron) with that user.

   ```sql
   begin;

   insert into public.memberships (chronicle_id, user_id, role, status, joined_at)
   values (
     '10000000-0000-4000-8000-000000000001',
     '<auth-user-uuid>',
     'administrator',
     'active',
     now()
   )
   on conflict (chronicle_id, user_id) do update
   set role = 'administrator', status = 'active', revoked_at = null;

   update public.characters
   set player_profile_id = '<auth-user-uuid>'
   where id = '20000000-0000-4000-8000-000000000001'
     and (player_profile_id is null or player_profile_id = '<auth-user-uuid>')
   returning id, character_name, player_profile_id;

   commit;
   ```

   The update must return Barna Áron and the administrator's ID. If it returns no row, the character is missing or already assigned: choose another unbound seed character. Omit the update if no character should be assigned. Staff memberships have no primary character, so the Admin grid still shows “No primary character”; the character's player association is separate. Browser clients cannot assign another member's identity.

5. Start the client with `npm run dev`, sign in with a magic link, and use **Admin → Members** for later invitations and role changes.
6. Before a non-local deployment, deploy the `manage-invitations` Edge Function and configure its exact redirect origin.

Use `http://127.0.0.1:5173` consistently for local browsing, `VITE_SITE_URL`, and email callbacks. The local invitation function defaults to this origin too. If overriding it, set the function's `INVITE_REDIRECT_URL` to the same origin plus `/auth/callback`. `localhost` and `127.0.0.1` have separate browser sessions.

Administrator actions never run with a browser service-role key. The invitation Edge Function validates the caller's JWT and active administrator membership before using privileged Auth APIs. File bytes use the separate validated upload function; production requires a fail-closed malware-scanning/CDR service and denies direct browser Storage access. Downloads use an authorization-checked Edge Function that alone issues fixed five-minute signed URLs.

## Production operations

- [Deployment guide](docs/deployment.md)
- [Security checklist](docs/security-checklist.md)
- [Backup restore runbook](docs/backup-restore.md)

Production must use a Supabase plan with daily backups. Complete and record a restore drill before launch.

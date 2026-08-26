# Deployment guide

## Supabase

1. Create separate preview and production projects.
2. Link each environment with `supabase link --project-ref <ref>` and apply migrations with `supabase db push`.
3. Deploy all protected functions: `supabase functions deploy manage-invitations`, `supabase functions deploy upload-attachment`, and `supabase functions deploy sign-attachment-url`.
4. Set `INVITE_REDIRECT_URL`, `SITE_URL`, and the comma-separated `ALLOWED_ORIGINS` function secrets. Production must also set `UPLOAD_SCAN_URL` and, when required, `UPLOAD_SCAN_TOKEN`; uploads fail closed without the scanner. Supabase injects its own project URL and server credentials—never put the service-role key or scanner token in a Vite variable.
5. In Auth URL configuration, set the production site URL and explicit preview redirect URLs. Avoid wildcard production redirects. In **Auth → Email Templates**, configure both links for the PKCE callback contract:
   - Invite user: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=invite`
   - Magic link: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`
   Keep `{{ .RedirectTo }}` so the server-controlled `/auth/callback` URL is honored; linking only to `{{ .SiteURL }}` skips verification and loops back to the login form.
6. Confirm all three private Storage buckets (`chronicle-portraits`, `chronicle-location-images`, and `chronicle-handouts`) exist with the configured MIME and 10 MB limits. Browser Storage object policies must remain absent: only the validated upload function writes objects, and the authorization-checked signer issues fixed five-minute read URLs.
7. Bootstrap exactly one administrator membership through a trusted SQL/service environment.

## Vercel

1. Import the repository and keep the Vite defaults (`npm run build`, `dist`).
2. Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`, and `VITE_DEMO_MODE=false` independently for Preview and Production.
3. Deploy Preview first. Run the magic-link, membership, privacy, upload, archive/restore, and stale-edit scenarios against the preview Supabase project.
4. Promote only the exact verified commit. `vercel.json` supplies SPA rewrites and baseline security headers.

## Release gate

- `npm run verify` succeeds.
- Migrations replay from an empty local database.
- Database policy tests pass.
- Browser console has no relevant warnings or errors at 390 px and 1440 px.
- A user in chronicle A cannot read chronicle B, private notes, private inventory, files, search counts, or activity.
- Pending/rejected attachment metadata is uploader-only and never enters shared reads, Storage authorization, or activity; only scanner-validated `ready` uploads do.
- The backup restore drill in `docs/backup-restore.md` is dated and signed off.

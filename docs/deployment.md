# Deployment guide

## Supabase

1. Create separate preview and production projects.
2. Link each environment with `supabase link --project-ref <ref>` and apply migrations with `supabase db push`.
3. Deploy all protected functions: `supabase functions deploy manage-invitations`, `supabase functions deploy upload-attachment`, and `supabase functions deploy sign-attachment-url`.
4. Set `INVITE_REDIRECT_URL`, `SITE_URL`, and the comma-separated `ALLOWED_ORIGINS` function secrets. Apply the same origin settings to invitation, upload, and attachment-signing functions. Production must also set `UPLOAD_SCAN_URL` and, when required, `UPLOAD_SCAN_TOKEN`; uploads fail closed without the scanner. Supabase injects its own project URL and server credentials—never put the service-role key or scanner token in a Vite variable.
5. Configure origins separately in each Supabase project:
   - Production: use the exact production origin in `SITE_URL` and `ALLOWED_ORIGINS`, and the exact `<production-origin>/auth/callback` URL in `INVITE_REDIRECT_URL`. Leave `VERCEL_PREVIEW_HOST_PATTERN` unset.
   - Preview: use a stable preview fallback for `SITE_URL`/`INVITE_REDIRECT_URL`, list any stable preview origin in `ALLOWED_ORIGINS`, and set `VERCEL_PREVIEW_HOST_PATTERN` to the project-and-account-scoped hostname pattern, such as `budapest-by-night-*-baran.vercel.app`. The value is a hostname without a scheme or path. Unrelated Vercel projects and accounts remain rejected.
   Browser invitation requests use the validated request origin plus `/auth/callback`; non-browser requests without an Origin header use `INVITE_REDIRECT_URL`. A request cannot supply its own redirect URL.
6. In Auth URL configuration, use exact production allowlisting in the production project. In the preview project, add `https://budapest-by-night-*-baran.vercel.app/auth/callback`, replacing both identifiers with the real Vercel project and account slugs. Keep the callback path exact and do not add that wildcard to production. In **Auth → Email Templates**, configure both links for the PKCE callback contract:
   - Invite user: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=invite`
   - Magic link: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`
   Keep `{{ .RedirectTo }}` so the server-controlled `/auth/callback` URL is honored; linking only to `{{ .SiteURL }}` skips verification and loops back to the login form.
7. Confirm all three private Storage buckets (`chronicle-portraits`, `chronicle-location-images`, and `chronicle-handouts`) exist with the configured MIME and 10 MB limits. Browser Storage object policies must remain absent: only the validated upload function writes objects, and the authorization-checked signer issues fixed five-minute read URLs.
8. Bootstrap exactly one administrator membership through a trusted SQL/service environment.

## Vercel

1. Import the repository and keep the Vite defaults (`npm run build`, `dist`).
2. Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEMO_MODE=false`, and `VITE_DEFAULT_LOCALE` independently for Preview and Production. Preview must point to the separate preview Supabase project. Production must set an explicit HTTPS `VITE_SITE_URL`; Preview derives its HTTPS callback origin from Vercel's `VERCEL_BRANCH_URL`, falling back to `VERCEL_URL`.
3. Keep Vercel system environment variables available during the build so every PR gets its own derived callback origin. The build fails before bundling if the public Supabase URL/key or deployment origin is missing, malformed, insecure, or contains a privileged key.
4. Deploy Preview first. On an authenticated PR preview, verify deep-link reloads, magic links, invitations, uploads, signed downloads, archive/restore, and stale-edit handling against the preview Supabase project.
5. Promote only the exact verified commit. `vercel.json` supplies SPA rewrites and baseline security headers.

## Release gate

- `npm run verify` succeeds.
- Migrations replay from an empty local database.
- Database policy tests pass.
- Browser console has no relevant warnings or errors at 390 px and 1440 px.
- A user in chronicle A cannot read chronicle B, private notes, private inventory, files, search counts, or activity.
- Pending/rejected attachment metadata is uploader-only and never enters shared reads, Storage authorization, or activity; only scanner-validated `ready` uploads do.
- The backup restore drill in `docs/backup-restore.md` is dated and signed off.

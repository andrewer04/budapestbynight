# Production security checklist

This release uses the applicable OWASP ASVS authentication, session, access-control, validation, and file-upload controls as its launch checklist.

## Authentication and sessions

- [ ] Magic links redirect only to allowlisted HTTPS origins.
- [ ] Supabase JWT/session expiry and refresh behavior are tested.
- [ ] Signing out clears the local Supabase session.
- [ ] No access token, service-role key, or personal data is logged.
- [ ] Disabled users and revoked memberships lose access without a client redeploy.

## Access control

- [ ] RLS is enabled and forced where appropriate on every exposed table.
- [ ] `anon` and `authenticated` grants are least-privilege; no browser role can delete historical records.
- [ ] Shared, private, Storyteller-only, and scheduled-reveal policies pass negative tests.
- [ ] Invitation and role changes verify administrator membership server-side.
- [ ] Private records never enter shared search vectors, activity events, aggregates, or feeds.
- [ ] The protected signer issues fixed five-minute Storage URLs only after current attachment/parent authorization; browser roles cannot sign objects directly.
- [ ] Pending/rejected upload metadata is uploader-only; only service-validated `ready` attachments enter shared reads, activity, and Storage authorization.

## Input and output validation

- [ ] Client validation is repeated by database constraints or the Edge Function.
- [ ] Markdown raw HTML is disabled; rendered links allow only safe protocols.
- [ ] Optimistic writes include the last known `updated_at` and surface conflicts.
- [ ] Error messages do not reveal other chronicles, emails, paths, or internal SQL details.

## Uploads

- [ ] Only JPEG, PNG, WebP, and PDF are accepted by client, bucket, and server metadata checks.
- [ ] Files larger than 10 MB are rejected.
- [ ] Executable, polyglot, and unrecognized content is rejected; filenames are never executed or trusted as paths.
- [ ] Production upload scanning/CDR is configured and fails closed when unavailable; direct browser Storage writes remain denied.
- [ ] Downloads use `Content-Disposition` and `X-Content-Type-Options: nosniff` where applicable.

## Operational controls

- [ ] Preview and production use separate Supabase projects and credentials.
- [ ] Daily backups are enabled and retention is known.
- [ ] A restore drill has succeeded using `docs/backup-restore.md`.
- [ ] Dependency, Supabase, and Vercel security advisories are monitored.

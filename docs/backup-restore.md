# Backup restore runbook

Run this drill against a disposable Supabase project, never directly against production.

1. Record the source project, backup timestamp, application commit, migration version, operator, and start time.
2. Create a fresh target project with no application traffic.
3. Restore the selected managed backup using the Supabase Dashboard. If testing a logical export, restore with the Supabase-supported `pg_restore` workflow.
4. Reapply any later versioned migrations only when the restored schema version requires them.
5. Configure Auth redirect URLs and function secrets for the disposable target; never copy production service keys into local files.
6. Verify row counts for profiles, chronicles, memberships, every content table, relationship tables, attachments, and shared activity.
7. Run the RLS policy suite and the invite, magic-link, private-search, signed-upload, archive/restore, and cross-chronicle negative scenarios.
8. Sample attachments from each visibility class and confirm unauthorized signed-URL requests fail.
9. Record the finish time, recovery duration, data-loss window, discrepancies, and follow-up owner.
10. Delete the disposable project only after the written result is retained in the team's operations record.

Launch acceptance requires a successful drill dated within the release window and confirmation that the achieved recovery point matches the configured backup tier.

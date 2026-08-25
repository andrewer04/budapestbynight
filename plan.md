# Budapest by Night — Production Portal Plan

## Summary

Convert the React/Vite prototype into an invite-only player portal using Supabase for Postgres, authentication, storage, and server-enforced permissions, with Vercel hosting. The first release serves players; Storyteller roles and visibility rules exist in the backend but Storyteller screens and scheduled-reveal controls remain deferred.

Preserve `gui_specification.md` as the product and visual reference.

## Architecture and Security

- Keep the existing React/Vite interface and introduce a typed data-access layer using the Supabase JavaScript client.
- Replace `localStorage` and seeded runtime state with Supabase queries and mutations; retain seed data for development and initial chronicle migration.
- Use email magic-link authentication. Bootstrap the first administrator through Supabase, then provide an administrator-only membership and invitation screen.
- Store chronicle membership separately from user profiles. Every player may create and edit shared content; only administrators manage invitations and membership.
- Support `shared`, `private`, `storyteller_only`, and `scheduled_reveal` visibility values in the schema. Initial player forms expose only shared and private.
- Enable RLS and least-privilege grants on every exposed table:
  - Shared rows: readable and writable by chronicle members.
  - Private rows: readable and writable by their owner; readable by Storytellers.
  - Storyteller-only rows: accessible only to Storytellers.
  - Scheduled rows: accessible to Storytellers until `reveal_at`, then chronicle members.
- Never expose the Supabase service-role key to the browser. Use a protected Supabase Edge Function for invitations.
- Store schema changes, grants, RLS policies, indexes, seed data, and policy tests as versioned migrations.

## Data and Public Interfaces

- Add core tables for profiles, chronicles, memberships, sessions, quests, characters, NPCs, locations, inventory, boons, wishlist entries, private notes, homebrew rules, attachments, and shared activity events.
- Give content records `chronicle_id`, visibility, owner where applicable, creator, timestamps, archive timestamp, and optional reveal timestamp.
- Model player characters and NPCs through a shared subject identity so boon debtors and creditors use real foreign keys while retaining historical display labels.
- Use explicit indexed relationship tables for session, quest, NPC, and location connections.
- Archive sessions, quests, boons, notes, and inventory records instead of hard-deleting them.
- Generate database TypeScript types and replace the monolithic chronicle hook with feature services/hooks for authentication, sessions, quests, notes, inventory, boons, world records, membership, uploads, and search.
- Add an authenticated chronicle context exposing the current profile, membership, role, permissions, and active chronicle.
- Store recaps, rules, descriptions, and notes as Markdown. Disable raw HTML and sanitize rendered links and output.

## Functional Implementation

- Complete create, edit, archive, restore, validation, loading, error, retry, and permission-denied states for every content type.
- Add onboarding after the first magic-link sign-in for display name, character name, and optional avatar.
- Preserve the current navigation, responsive layouts, design tokens, cross-linked records, and privacy indicators.
- Add administrator membership management with invite, resend invite, revoke membership, and administrator designation actions.
- Implement two isolated search paths:
  - Shared Postgres full-text search over sessions, quests, NPCs, locations, rules, and shared inventory.
  - Owner-scoped private search for notes and private inventory.
- Use generated `tsvector` columns and GIN indexes. Private content must never enter shared search documents, counts, feeds, or results.
- Store portraits, location images, and handouts in private Supabase Storage buckets. Permit JPEG, PNG, WebP, and PDF files up to 10 MB; reject executable and unrecognized types.
- Serve files through authorization-checked signed URLs and apply the same chronicle, owner, and visibility rules to storage objects.
- Record activity only for shared-content changes. Never emit private-note or private-inventory activity.
- Handle stale or concurrent edits with an `updated_at` precondition and prompt the user to reload before overwriting newer content.

## Delivery Sequence

1. Add Supabase configuration, environment validation, migrations, generated types, and local development setup.
2. Implement authentication, onboarding, chronicle membership, invitations, and role-aware application routing.
3. Create schema, indexes, RLS policies, policy tests, and seed migration.
4. Add the frontend data-access layer and replace local state feature by feature.
5. Complete shared content CRUD: chronicle, quests, NPCs, locations, characters, inventory, boons, wishlist, and rules.
6. Complete private notes and private inventory with owner-only access.
7. Add full-text search, uploads, signed media access, activity metadata, and archive/restore behavior.
8. Add administrator membership management.
9. Run accessibility, privacy, integration, and browser QA.
10. Deploy preview and production environments to Vercel, apply production migrations, seed the chronicle, configure the first administrator, and verify backup restoration.

## Test Plan and Acceptance Criteria

- Use unit tests for validation, Markdown sanitization, permission helpers, and data transformations.
- Use component tests for loading, empty, error, privacy, edit, archive, and permission-denied states.
- Use database tests for every RLS policy with anonymous, member A, member B, administrator, and Storyteller identities.
- Use end-to-end tests for:
  - Invite and magic-link sign-in.
  - Find the clue from the latest session.
  - Record and fulfill a boon involving an NPC.
  - Add and edit a shared inventory item.
  - Create a private note and prove another player cannot query or search it.
  - Navigate from an NPC to a connected location.
  - Review next-session priorities.
  - Upload and retrieve an authorized handout.
  - Archive and restore historical content.
- Verify keyboard operation, focus management, WCAG AA contrast, screen-reader labels, and mobile layouts at 390 px and desktop layouts at 1440 px.
- Require a clean production build, no relevant browser console errors, successful migration replay on an empty database, passing RLS tests, and a documented backup restore check before launch.
- Use OWASP ASVS authentication, session, access-control, input-validation, and upload requirements as the production security checklist.

## Assumptions and Deferred Work

- The schema supports multiple chronicles, but the first deployment contains one chronicle and no chronicle-creation UI.
- All players may edit shared records; administrators alone manage membership.
- Storyteller authorization is implemented now, but Storyteller dashboards, secrets management, and scheduled-reveal editing are deferred.
- Chat, advanced notifications, full character sheets, dashboard customization, and session-preparation tools remain out of scope.
- Vercel hosts the frontend; Supabase hosts Auth, Postgres, Edge Functions, and private storage.
- Production must use a Supabase tier with daily backups; point-in-time recovery is optional for the first release.

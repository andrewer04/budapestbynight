# Frontend reliability and Vercel readiness

## Summary

Resolve all six review findings while preserving the current visual design, React/Vite stack, Supabase authorization, and deployment-level Hungarian/English language selection.

Use **TanStack Query** for frontend data management and support **authenticated previews for every PR**, backed by a separate preview Supabase project.

## Implementation changes

### 1. Replace DOM-based localization

- Replace the translation observer with typed English/Hungarian message dictionaries and a render-time `t(key, parameters)` helper.
- Translate interface copy, accessible labels, validation messages, and enum display labels explicitly. Never translate stored names, Markdown, search excerpts, or other user-authored content.
- Give every select option an explicit, language-independent value. Preserve existing database enums and normalize values through typed mappings.
- Keep Hungarian as the default and English as the deployment override. Use the configured locale for date and number formatting.
- Remove the observer only after all current interface translations have moved into React.

### 2. Introduce route-based queries and background refresh

- Add a pinned TanStack Query v5 dependency. Retain the existing service layer, domain types, mutation RPCs, and stale-write checks.
- Replace the global collection-loading dependency with feature queries mounted by the active route or tab. Keep authentication and membership verification as application-wide gates.
- Use memory-only caching: 30-second freshness, five-minute inactive retention, background refresh on reconnect/window focus, and one automatic retry for transient reads. Never automatically retry mutations or permission/conflict errors. These are explicit overrides of [TanStack Query defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults).
- Include user, chronicle, membership access version, resource, and query parameters in cache keys. Cancel requests and discard the cache when identity or access changes; pass cancellation signals through supported Supabase reads.
- Update cached records from successful mutations and invalidate affected lists, relationships, search results, and dashboard summaries. Background refresh must retain the page, modal, and draft. A refresh failure must not turn an already successful save into a failed save.

| Surface | Loading behavior |
|---|---|
| Application shell | Profile, membership, primary character, and avatar only |
| Dashboard | Independent, bounded widget queries; server counts for boon totals |
| Chronicle | Paginated sessions; direct session lookup and related records for details |
| Quests | Independently paginated status columns with server-side filters |
| Coterie, World, My Space | Fetch only the active tab; load editor reference choices on demand |
| Search, administration | Fetch when opened; membership administration remains role-gated |

- Use 25-row pages with deterministic ordering and an ID tie-breaker. Fetch one extra row to establish whether another page exists.
- Apply search, owner, status, and archive filters before pagination. Store filters and page position in URL parameters; reset pagination when filters change.
- Fetch detail records directly by ID and related labels by referenced IDs. Search results and editor selections must work even when their records are outside the loaded page.
- Give each route/widget its own loading, empty, error, and retry presentation. Never interpret an unloaded collection as an empty result.

### 3. Make confirmations and editors reliable

- Give `ConfirmDialog` ownership of its async confirmation lifecycle: prevent duplicate submissions, announce progress, catch errors, remain open after failure, and close only after success.
- Apply this behavior to archive, revoke, release, and comparable confirmation flows. Retain actionable stale-write errors without automatically overwriting newer data.
- Add a shared editor guard that compares the current draft with its opening snapshot, including controlled Markdown and file inputs. Returning to the original values clears the dirty flag.
- Route Escape, backdrop clicks, close/cancel buttons, in-app navigation, and intentional sign-out through the same discard decision. Show **Keep editing** and **Discard changes**, with Keep editing focused initially.
- Block dismissal during saving. Register `beforeunload` only while dirty or saving; use the browser’s native warning for refresh/tab close.
- Use React Router’s data router and `useBlocker` for navigation protection while preserving existing URLs and lazy pages. Display discard confirmation within the active dialog so focus traps do not compete.
- Session expiration or revoked access must still clear protected data immediately.

### 4. Validate configuration and support every PR preview

- Extract environment parsing into a pure module usable by both build tooling and browser startup.
- Fail production builds for missing/invalid Supabase URL, public key, or site origin, and reject privileged keys without printing their contents.
- Remove throwing Supabase initialization from module evaluation. Validate bootstrap configuration before mounting auth providers and render a safe configuration-error screen if initialization fails.
- Production requires an explicit HTTPS `VITE_SITE_URL`. Vercel Preview builds derive their callback origin from `VERCEL_BRANCH_URL`, falling back to `VERCEL_URL`; both require an added HTTPS scheme. Local development retains explicit localhost configuration. [Vercel environment documentation](https://vercel.com/docs/environment-variables/system-environment-variables)
- Configure preview Supabase Auth redirects for this project’s preview hostnames and the exact callback path. Production retains exact origin allowlisting. Preserve the existing token-hash email-template contract. [Supabase redirect documentation](https://supabase.com/docs/guides/auth/redirect-urls)
- Centralize Edge Function origin validation. Enable a project-and-account-scoped preview hostname pattern only in the preview backend, alongside existing explicit origins.
- For browser invitation requests, derive the callback from the validated request origin. Requests without an origin retain the configured server fallback. Never accept an arbitrary client-supplied redirect.
- Apply the same origin policy to invitation, upload, and attachment-signing functions. Preserve authentication, role checks, and existing CSP restrictions.
- Update deployment instructions with the required frontend variables, backend settings, and preview hostname configuration.

### 5. Optimize the background assets

- Preserve the artwork and produce mobile and desktop WebP/AVIF variants, capped at approximately 768 and 1920 pixels wide.
- Target at most **150 KB mobile** and **400 KB desktop** per selected background, adjusting encoding quality after visual comparison.
- Replace PNG references throughout authentication, dashboard, and detail backgrounds using responsive CSS and format selection with WebP fallback.
- Keep source PNGs outside the publicly deployed asset directory. Ensure each viewport downloads only its selected background variant.

## Interfaces and compatibility

- Introduce typed translation keys and interpolation parameters.
- Extend collection services with filters, pagination, and cancellation; return `PageResult<T> = { items: T[]; hasMore: boolean }`. Add direct record/relationship lookups and dedicated count queries where necessary.
- Replace whole-portal page props with feature-specific query results and mutation actions. Keep existing write payloads, visibility rules, and version preconditions.
- Add shared dialog dismissal/dirty-state contracts and async confirmation handling.
- No database schema changes or migrations are planned. Query changes use existing tables, RLS, and RPCs; demo adapters must follow the same frontend contracts.

## Verification and delivery

Implement in this order: localization, shared dialog behavior, configuration/previews, query refactor, asset optimization.

- **Localization:** exercise real forms in both languages; verify canonical submitted values and unchanged user content.
- **Queries:** verify route-specific requests, pagination beyond the first page, correct counts, uncached detail links, targeted invalidation, and independent widget failures.
- **Access isolation:** verify logout/account/chronicle/role changes clear cached data and late responses cannot restore it.
- **Mutations:** test slow requests, repeated clicks, rejected requests, conflicts, successful saves followed by failed refreshes, and draft preservation.
- **Editors:** test every dismissal path, browser Back, refresh warnings, changed-then-restored fields, focus restoration, and pending-save behavior.
- **Configuration:** test missing, malformed, privileged, local, production, and preview settings; reject unrelated preview origins and verify invitation callback selection.
- Run `npm run verify`, database authorization tests against the local stack, and relevant Edge Function checks.
- Validate desktop and mobile rendering at 1440 px and 390 px, including keyboard operation, console errors, and actual image transfer sizes.
- On an authenticated PR preview, verify deep-link reloads, magic links, invitations, uploads, signed downloads, and archive/restore. Release the verified commit to production only after these checks pass.

Actual Vercel project/account identifiers and Supabase credentials are deployment configuration inputs. Provisioning infrastructure and publishing production are separate execution steps from preparing these code changes.

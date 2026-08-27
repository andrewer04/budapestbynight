# Repository Guidelines

The project is in development, every data in the database is disposable, therefore no migration scripts are needed at this point.

## Project Structure & Module Organization

- `src/` contains the React/TypeScript client. Keep route-level views in `src/pages/`, reusable UI in `src/components/`, state providers in `src/context/`, and feature data access in `src/services/` and `src/hooks/`.
- Shared domain types and infrastructure live in `src/lib/`; pure helpers live in `src/utils/`.
- Place component and utility tests beside their subject as `*.test.ts` or `*.test.tsx`. Test setup is in `src/test/setup.ts`.
- `public/assets/` holds static images. `supabase/migrations/`, `supabase/functions/`, and `supabase/tests/database/` hold database changes, Edge Functions, and SQL/RLS tests.
- Consult `gui_specification.md` for product/UI intent and `plan.md` for architecture and acceptance criteria.

## Build, Test, and Development Commands

```powershell
npm install          # install pinned dependencies
npm run dev          # start Vite at http://127.0.0.1:5173
npm run typecheck    # type-check TypeScript project references
npm run test         # run Vitest unit/component tests once
npm run build        # type-check and create the production bundle
npm run verify       # run tests followed by a production build
```

For database work, start Docker-backed Supabase with `npm run db:start`, replay migrations and seed data using `npm run db:reset`, then run `npm run test:db`. The latter requires the local stack.

## Coding Style & Naming Conventions

Use TypeScript and the existing code's two-space indentation, semicolons, and double quotes. Name React components and pages in PascalCase (`ChroniclePage.tsx`); name hooks `useFeature.ts`; use camelCase for functions, variables, and service modules (`membershipService.ts`). Keep components focused, put reusable behavior in hooks/services, and preserve the established path aliases/import ordering where present. No standalone lint script is configured; run `npm run typecheck` before submitting.

## Testing Guidelines

Tests use Vitest, React Testing Library, and jsdom. Add or update a neighboring `*.test.ts(x)` file for behavior changes, including loading, error, and permission-sensitive states where applicable. Use descriptive names such as `"shows an error when the invitation is invalid"`. Validate Supabase authorization, migrations, or RPC changes with `npm run test:db`.

## Commit & Pull Request Guidelines

The available Git history begins with an initial prototype commit, so no established commit convention exists. Use short, imperative subjects, optionally scoped: `feat(auth): add magic-link callback` or `fix(rls): restrict attachment access`. Keep each commit cohesive. PRs should state the user-facing and security impact, link the related issue/plan item, list verification commands run, and include screenshots for visible UI changes. Do not commit `.env.local`, service-role keys, or other secrets.

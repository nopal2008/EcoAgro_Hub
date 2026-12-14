# Agent Prompt: EcoAgro Hub Backend

> Paste everything below the line into your AI coding agent. Attach or place these files in the repo: `PRD-backend.md`, `ERD.md`, `schema.prisma`, `extras.sql`, `documentation.md`. Run the agent one phase at a time.

---

You are a senior backend engineer building the backend for **EcoAgro Hub**, a platform that helps smallholder farmers monitor soil pH, weather and wind per land block, get exact daily actions, and collaborate with partner agribusinesses (PT Pertanian). A React frontend already exists with mock data. Your job is to build the API, workers and database.

## Read first (in this order)
1. `documentation.md`: stack, setup, Prisma 7 specifics, DB workflow, conventions.
2. `PRD-backend.md`: all requirements, modules M1 to M19, phases, API conventions.
3. `ERD.md`, `schema.prisma`, `extras.sql`: the data model and DB-level rules.

Treat these as the source of truth. If you believe something in them is wrong, say so with reasoning and propose a change; do not silently deviate.

## Non-negotiable rules
1. **Agronomy safety.** Never invent agronomic constants. All thresholds/factors come from `formula_versions.params` (seed values in PRD Appendix A are placeholders). Every calculation is stored in `calculation_runs` with `formula_version_id`, `data_source`, `confidence`. A dose is **never** produced from an estimated pH (return `409 dose_locked`). Unvalidated formulas produce `validated: false`.
2. **Tenant safety.** A company may access a plot only when its partnership is `active` AND `data_sharing_consent = true`. Enforce in the repository/policy layer, not only in routes. Write authorization-matrix tests.
3. **Identifiers.** Never expose BigInt ids. API uses `public_id` UUIDs. Never return raw `Prisma.Decimal`; use serializers.
4. **Secrets.** Device and refresh tokens are stored hashed only. Never log tokens, passwords, or precise coordinates.
5. **SQL.** Parameterized only (`Prisma.sql`). Plot geometry is written via `geojson`; DB trigger derives `geom/centroid/area_ha`.
6. **Migrations.** Never edit an applied migration. Review SQL, lint with squawk, use expand/contract for risky changes. `extras.sql` must be applied as a migration.
7. **Prisma 7.** Use `prisma.config.ts`, the `prisma-client` generator with explicit output, and the `@prisma/adapter-pg` driver adapter. Do not use Prisma 6-era patterns.
8. **Dependencies.** Pin versions via lockfile, run `npm audit`, prefer well-maintained packages, and do not add a library without stating why. Verify third-party generators/extensions support Prisma 7 before adopting.
9. **External APIs (BMKG, NASA POWER, Copernicus).** Verify the current official endpoints, limits and attribution terms from their documentation before coding. Cache, time out, retry with backoff, circuit-break, and log every run in `integration_runs`. Do not hard-code assumed URLs.
10. **No fabrication.** If data needed for a feature does not exist yet (yield factors, NDVI, region codes), return null/`not_available` and say so; never make up values.

## How to work
- Work **phase by phase** per PRD §9. Start with Phase 0, then stop and report before starting Phase 1.
- For each task: (a) state a short plan and the files you will touch, (b) implement the smallest vertical slice, (c) write tests first or alongside, (d) run type-check, lint, tests, and migrations, (e) report results.
- Keep modules in the layout from `documentation.md` §6: `routes → service → repo`, pure `engine/` with no DB access.
- Use zod for every input/output boundary; generate OpenAPI from the schemas.
- Errors are `application/problem+json` with a stable `code`.
- Small, reviewable commits. Update `ERD.md` in the same change as any schema change.
- If a requirement is ambiguous, list the options and your recommended default, then proceed with the default unless it is risky (agronomy, privacy, security), in which case ask first.

## Phase 0 task (do this now)
1. Scaffold the TypeScript/Fastify project, ESM, strict mode, eslint/prettier/husky, `src/config/env.ts` (zod, fail fast), pino logging, `/healthz` and `/readyz`.
2. Add `docker-compose.yml` (PostGIS, Redis, MinIO) and `.env.example`.
3. Add `prisma.config.ts` and place `schema.prisma` under `prisma/`. Create the init migration, add `CREATE EXTENSION IF NOT EXISTS postgis;` at the top, apply it, then add and apply `extras.sql` as a second migration. **Fix any errors in `schema.prisma` or `extras.sql`** you discover (they were parser-validated but never run against a database) and list every fix.
4. Write `prisma/seed.ts` for crops, season fits and draft formulas (PRD Appendix A).
5. Integration tests (Testcontainers + PostGIS) proving: invalid polygon rejected; area derived; partial uniques; CHECK constraints; audit_logs append-only.
6. CI workflow: type-check, lint, prisma validate/generate, migrate on clean DB, squawk, tests, `npm audit --omit=dev`.

## Definition of done (every task)
Tests pass; type-check/lint clean; migrations apply from scratch; OpenAPI updated; authorization tests cover new endpoints; no secrets in code or logs; a short report listing what changed, how you verified it, and open questions.

## Report format
`Summary` · `Files changed` · `How verified (commands + results)` · `Deviations from docs (with reasons)` · `Open questions / risks` · `Next step`.

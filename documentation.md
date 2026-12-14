# EcoAgro Hub Backend: Developer Documentation

This is the working guide for building and running the backend. Read it together with `PRD-backend.md` (what to build), `ERD.md` + `schema.prisma` + `extras.sql` (data model).

> **Verification status.** `schema.prisma` was parsed and validated with Prisma's schema parser (29 models, 32 enums). It has **not** been migrated against a real database, and `extras.sql` has **not** been executed. Your first task is `prisma migrate dev` plus applying `extras.sql` on a clean PostGIS database, then fixing anything that fails.

## 1. Stack

| Concern | Choice | Notes |
|---|---|---|
| Runtime / language | Node.js 22 LTS, TypeScript (ESM) | |
| HTTP | Fastify | plugins: `@fastify/cors`, `@fastify/helmet`, `@fastify/rate-limit`, `@fastify/swagger`, `@fastify/swagger-ui` |
| Validation / OpenAPI | `zod` + `fastify-type-provider-zod` | one schema = validation + types + docs |
| Database | PostgreSQL 16+ with PostGIS; TimescaleDB optional | |
| ORM / migrations | **Prisma 7** (`prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`) | see §3 for v7 specifics |
| Queue / cache | `bullmq` + `ioredis` | jobs, rate limits, external-API cache |
| Auth | `argon2`, `jose` (JWT) | |
| Storage | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | S3, R2 or MinIO |
| Geo | `@turf/area`, `@turf/boolean-valid`, `@turf/bbox` (+ PostGIS) | validate in app, authoritative area in DB |
| Resilience | `p-retry`, `opossum` (circuit breaker) | external APIs |
| Logging | `pino` (built into Fastify), `pino-pretty` (dev) | |
| Testing | `vitest`, `testcontainers` + `@testcontainers/postgresql` | PostGIS image in tests |
| Quality | `eslint`, `typescript-eslint`, `prettier`, `husky`, `lint-staged` | |

### 1.1 Libraries that keep the database clean

| Tool | What it enforces |
|---|---|
| **Prisma schema + migrations** | One declarative source of truth; every change is a reviewed SQL migration |
| `@map` / `@@map` | Code stays camelCase, database stays snake_case (already applied in `schema.prisma`) |
| `prisma validate`, `prisma format --check` | Schema correctness and consistent formatting in CI |
| `squawk-cli` | Lints migration SQL for unsafe operations (blocking locks, unsafe type changes, missing concurrent index) |
| Prisma **Client extensions** (built in) | Soft-delete filtering and audit hooks in one place (§5) |
| `zod` | Rejects bad data at the API boundary before it reaches the DB |
| `extras.sql` constraints | Partial uniques, CHECKs, triggers: bad data cannot be inserted even by a buggy service |
| `@faker-js/faker` + `prisma/seed.ts` | Reproducible local data; reference data (crops, formulas) seeded from PRD Appendix A |
| ERD generator (optional) | `prisma-markdown` or similar keeps `ERD.md` in sync. **Verify Prisma 7 compatibility before adopting;** many community generators lag behind major versions |
| `prisma-extension-timescaledb` (optional) | Declares hypertable/compression in the Prisma workflow; third-party and Prisma-7-only, so evaluate maturity first. The plain SQL in `extras.sql` §6 works without it |

## 2. Prerequisites and setup

1. Node 22+, Docker, Git.
2. `docker-compose.yml` (adjust images to the extensions you need; verify the image contains PostGIS, and TimescaleDB if you enable it):

```yaml
services:
  db:
    image: postgis/postgis:16-3.4        # or a timescaledb-ha image that bundles PostGIS
    environment: { POSTGRES_USER: eco, POSTGRES_PASSWORD: eco, POSTGRES_DB: eco }
    ports: ["5432:5432"]
    volumes: [dbdata:/var/lib/postgresql/data]
  redis:
    image: redis:7
    ports: ["6379:6379"]
  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment: { MINIO_ROOT_USER: eco, MINIO_ROOT_PASSWORD: ecosecret }
    ports: ["9000:9000", "9001:9001"]
volumes: { dbdata: {} }
```

3. `.env` (never commit):

```
DATABASE_URL=postgresql://eco:eco@localhost:5432/eco?schema=public
SHADOW_DATABASE_URL=postgresql://eco:eco@localhost:5432/eco_shadow?schema=public
REDIS_URL=redis://localhost:6379
JWT_ACCESS_SECRET=change-me-32+chars
JWT_ISSUER=ecoagro-hub
DEVICE_TOKEN_PEPPER=change-me-32+chars
CORS_ORIGIN=http://localhost:5173
S3_ENDPOINT=http://localhost:9000
S3_BUCKET=ecoagro
S3_ACCESS_KEY=eco
S3_SECRET_KEY=ecosecret
BMKG_BASE_URL=            # verify current official endpoint
NASA_POWER_BASE_URL=      # verify current official endpoint
```

4. Install: `npm i fastify @fastify/cors @fastify/helmet @fastify/rate-limit @fastify/swagger @fastify/swagger-ui fastify-type-provider-zod zod jose argon2 bullmq ioredis pg @prisma/client@7 @prisma/adapter-pg@7 @aws-sdk/client-s3 @aws-sdk/s3-request-presigner @turf/area @turf/boolean-valid @turf/bbox p-retry opossum dotenv` and dev: `npm i -D typescript tsx prisma@7 vitest testcontainers @testcontainers/postgresql @faker-js/faker eslint typescript-eslint prettier husky lint-staged squawk-cli pino-pretty @types/node @types/pg`. Pin versions via the lockfile and run `npm audit`; keep Next/React-style advisories in mind for every dependency.

## 3. Prisma 7 specifics (they differ from older tutorials)

- Connection settings live in **`prisma.config.ts`** at the repo root, not in `schema.prisma`.
- `generator` uses `provider = "prisma-client"` and **requires `output`** (already `../src/generated/prisma`). Add that folder to `.gitignore` and run `npx prisma generate` after every schema change.
- **A driver adapter is required** at runtime (`@prisma/adapter-pg`).
- Prisma 8 is at release-candidate stage; stay on 7 for stability.

`prisma.config.ts`:

```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: env("DATABASE_URL"), shadowDatabaseUrl: env("SHADOW_DATABASE_URL") },
});
```

`src/db/prisma.ts`:

```ts
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter }); // then .$extends(softDelete) in §5
```

## 4. Database workflow

**First time**
1. `npx prisma migrate dev --create-only --name init`.
2. Open the generated SQL and add `CREATE EXTENSION IF NOT EXISTS postgis;` as the very first line (and `timescaledb` if used). Apply with `npx prisma migrate dev`.
3. `npx prisma migrate dev --create-only --name db_extras`, paste `extras.sql`, apply. Fix any statement that fails (names follow `schema.prisma`).
4. `npx prisma db seed` (crops, season fits, draft formulas from PRD Appendix A).

**Every change after that**
1. Edit `schema.prisma` → `npx prisma migrate dev --create-only --name <verb_noun>`.
2. Read the SQL. Lint it: `npx squawk prisma/migrations/<dir>/migration.sql`.
3. Apply, run tests, commit schema + migration + updated `ERD.md` together.

**Rules**
- Never edit an applied migration; add a new one.
- Zero-downtime changes use **expand/contract**: add nullable column → backfill → switch code → enforce NOT NULL/drop old in a later release.
- Production uses `prisma migrate deploy` only.
- Spatial queries use `prisma.$queryRaw(Prisma.sql\`...\`)` with parameters, never string concatenation.
- Prisma cannot read/write the `geom`/`centroid` columns (`Unsupported`): write `geojson` and read geometry-derived data through raw SQL or the derived `area_ha`.

### 4.1 Naming conventions
Tables: plural snake_case (`crop_cycles`). Columns: snake_case, FK = `<entity>_id`, booleans `is_`/`has_`, timestamps `timestamptz` named `*_at`, dates `*_date`. Enums: snake_case type, lowercase snake values. Every table has a `BigInt` `id`; externally exposed entities also have `public_id` UUID. Soft delete: `deleted_at` only on `companies`, `users`, `farms`, `plots`.

## 5. Cross-cutting code patterns

Soft-delete extension (extend for `findFirst`, `count`, and handle `findUnique` in repositories):

```ts
import { Prisma } from "../generated/prisma/client";
const SOFT = new Set(["Company", "User", "Farm", "Plot"]);
export const softDelete = Prisma.defineExtension({
  name: "soft-delete",
  query: { $allModels: {
    async findMany({ model, args, query }) {
      if (SOFT.has(model)) args.where = { deletedAt: null, ...args.where };
      return query(args);
    },
  } },
});
```

Serialization: **never return BigInt or raw `Prisma.Decimal`**. Serializers map `publicId` → `id` and Decimal → number. Do not patch `BigInt.prototype.toJSON` globally.

Tenant policy: every repository takes an `actor` and builds its `where` from it. For company actors the filter is `partnership: { status: "active", dataSharingConsent: true, companyId: actor.companyId }`.

Errors: throw typed `AppError(code, status, detail)`; one error handler renders `application/problem+json`.

## 6. Module layout

```
backend/
├─ prisma/ (schema.prisma, migrations/, seed.ts)   prisma.config.ts
├─ sql/extras.sql      docker-compose.yml      .env.example
├─ src/
│  ├─ app.ts  server.ts  worker.ts
│  ├─ config/env.ts           # zod-validated env, fail fast
│  ├─ db/ (prisma.ts, extensions/, raw/)
│  ├─ engine/                 # PURE functions: dolomite, spraywindow, cropmatch, ...
│  ├─ modules/<name>/ { routes.ts, schemas.ts, service.ts, repo.ts, policy.ts, serializer.ts, *.test.ts }
│  ├─ jobs/                   # BullMQ processors
│  └─ lib/ (errors, crypto, geo, pagination)
└─ test/ (integration, authz matrix)
```

Dependency direction: `routes → service → repo`; `service → engine`; `engine` never imports DB code.

## 7. Testing and CI

- **Engine unit tests:** boundaries `wind = 15`, `rain = 60`, `ph = target`, `ph > target`, `area = 0`, negative/NaN inputs.
- **Integration:** Testcontainers PostGIS; apply real migrations + `extras.sql`; test triggers (invalid polygon rejected, area derived), partial uniques, CHECKs.
- **Authorization matrix:** for each role × resource × action assert allow/deny, including "company without consent cannot read plot".
- **Ingest:** duplicate batch idempotency, out-of-range values, future timestamps, revoked token.
- **CI pipeline:** `tsc --noEmit` → eslint → prettier check → `prisma validate` → `prisma generate` → migrations on a clean DB → squawk → drift check (`prisma migrate diff` from migrations to schema with `--exit-code`; confirm exact flags on your CLI version) → vitest → `npm audit --omit=dev`.

## 8. Troubleshooting

| Symptom | Likely cause |
|---|---|
| `type "geometry" does not exist` | PostGIS extension missing from the init migration |
| Shadow DB errors | Shadow DB lacks `postgis`/`timescaledb`; create it with the same image |
| `Do not know how to serialize a BigInt` | A raw model leaked into a response; use serializers |
| `create` fails on `plots` | Writing `geom` directly; write `geojson` only |
| Import errors from `@prisma/client` | Prisma 7 imports come from the generated `output` path |
| Prisma client timeouts after upgrade | Configure pool/connection timeouts on the `pg` adapter |

## 9. Glossary

**Blok/Plot:** a unit of land with a polygon. **PT Pertanian:** partner agribusiness. **Dolomit:** liming material raising soil pH. **Spray window:** safe time slot for spraying (wind ≤ 15 km/h, rain probability ≤ 60%). **Mode API / IoT:** data from BMKG/NASA vs. field sensors. **Fallback:** automatic switch to API data when sensors are silent > 15 min. **Hysteresis:** different open/close thresholds so alerts do not flap.

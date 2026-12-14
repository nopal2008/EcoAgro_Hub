# EcoAgro Hub: Backend PRD

**Version:** 1.0 (draft for implementation) · **Date:** 2026-12-11 · **Owner:** Backend
**Companion files:** `ERD.md`, `schema.prisma`, `extras.sql`, `documentation.md`, `AGENT-PROMPT.md`
**Source material:** original PRD/ERD/Figma blueprint, dashboard design `CLT-01`, the React frontend (mock data), and `dokumen.md` (critical review).

---

## 1. Purpose and scope

EcoAgro Hub helps smallholder farmers monitor block-level land conditions (soil pH, weather, wind), receive exact daily actions, and collaborate with partner agribusinesses (PT Pertanian). The **frontend (React/Vite) already exists with mock data**; this PRD defines the backend that replaces the mocks.

**In scope:** REST API, authentication/RBAC, multi-tenant data access, GIS (plots), IoT ingestion, external data integration (BMKG, NASA POWER, optional Copernicus), the decision engine, alerts, tasks, notifications, consultations/chat, field visits, crop cycles/calendar, logistics, history/export, admin, audit.

**Out of scope (v1):** native mobile apps, payments, ML/forecast models, IoT firmware, WhatsApp template approval process, multi-language API messages beyond Indonesian/English.

## 2. Goals and success metrics

| Goal | Metric / target |
|---|---|
| Fast dashboard | p95 `GET /v1/plots/:id/decision-summary` < 2 s with warm cache |
| Reliable ingest | p95 `POST /v1/iot/readings` < 300 ms; no duplicate rows on retries |
| Safe agronomy | 100% of dose outputs carry `formula_version_id`, `data_source`, `confidence`; dose never issued from estimated pH |
| Tenant safety | 0 cross-tenant leaks; automated authorization-matrix tests in CI |
| Fallback correctness | Device silent > 15 min → API fallback within 2 minutes, banner flag in responses |
| Data hygiene | All migrations reviewed, linted, reversible by expand/contract; schema drift = CI failure |

## 3. Roles and permissions

| Capability | client (farmer) | agronomist | company_admin | super_admin |
|---|---|---|---|---|
| Own farms/plots CRUD | Yes | No | No | Yes |
| Read partner-linked plots | n/a | Yes (active partnership + consent) | Yes (same rule) | Yes |
| Register/rotate IoT devices | Own plots | No | Partner plots (P1) | Yes |
| Submit manual pH | Own plots | Partner plots | Partner plots | Yes |
| Create/validate dose tasks | Complete only | Create + validate | Create | Yes |
| Validate formula versions | No | Yes | No | Yes |
| Consultations | Own | Assigned/company queue | Company queue | Read |
| Assign field visits | Request | Assign/complete | Assign | Yes |
| Logistics / harvest forecast | No | Read | Yes | Yes |
| Verify companies, reference data, integrations | No | No | No | Yes |

**Hard rule:** company-side access to a plot requires `partnerships.status = 'active'` **and** `data_sharing_consent = true`. Revoking consent takes effect on the next request.

## 4. Architecture

- **Style:** modular monolith, TypeScript (Node 22), Fastify; one deployable API plus one worker process.
- **Data:** PostgreSQL 16+ with PostGIS; TimescaleDB optional for `sensor_readings`; Redis for cache, rate limits, queues (BullMQ); S3-compatible storage for uploads.
- **Modules (folders):** `auth`, `partnerships`, `plots`, `reference`, `iot`, `measurements`, `integrations`, `conditions` (dual-mode resolver), `engine`, `alerts`, `tasks`, `notifications`, `consultations`, `visits`, `cycles`, `logistics`, `history`, `company`, `admin`, `audit`.
- **Request flow:** route → zod validation → auth guard → policy (tenant/role) → service → repository (Prisma / raw SQL) → serializer (public IDs, camelCase).
- **Ingest flow:** device token auth → zod validation → quality checks → bulk insert `ON CONFLICT DO NOTHING` → update `last_seen_at` → enqueue `alerts-evaluate` and `decision-refresh` jobs.
- **Dual-mode resolver (core service):** `resolveConditions(plot, now)` returns the *effective* values with provenance. Rules:
  1. Requested mode `iot` and at least one device seen within 15 min → use IoT values.
  2. Else fall back to API values and return `fallbackReason: "device_offline" | "no_device"`.
  3. Soil pH precedence: IoT reading (quality `ok`, ≤ 24 h) → manual measurement (≤ 14 d) → regional estimate. Each value returns `{ value, source, confidence, measuredAt }`.
  4. If soil pH source is `estimate`, dosing is **locked** (`doseLocked: true`).

## 5. Functional requirements

Priority: **P0** = must for first usable release, **P1** = next, **P2** = later. All paths are prefixed `/v1`. Identifiers in paths are `public_id` UUIDs.

### M1. Authentication and accounts (P0)
| ID | Requirement | Pri |
|---|---|---|
| BE-AUTH-01 | `POST /auth/register` (farmer self-signup). Company staff are invited, not self-registered | P0 |
| BE-AUTH-02 | `POST /auth/login` returns a short-lived access JWT (15 min) and a rotating refresh token | P0 |
| BE-AUTH-03 | `POST /auth/refresh`, `POST /auth/logout`; refresh tokens stored hashed in `refresh_tokens`, rotated per `family_id`, reuse of a revoked token revokes the whole family | P0 |
| BE-AUTH-04 | `GET/PATCH /me` (profile, phone, notification preferences) | P0 |
| BE-AUTH-05 | `POST /companies/:id/staff` (company_admin invites agronomist/staff) | P1 |
| BE-AUTH-06 | Password reset via emailed one-time token | P1 |
| BE-AUTH-07 | RBAC guard plus a central policy layer; every repository query is tenant-scoped | P0 |

Rules: argon2id hashing; email lowercased and unique (case-insensitive); login rate limit 5/min per IP+email; generic error text for wrong email/password; role/company consistency enforced by DB CHECK.

### M2. Partnerships and consent (P0)
| ID | Requirement | Pri |
|---|---|---|
| BE-PART-01 | `GET /companies?verified=true` lists verified partners (with coverage region) | P0 |
| BE-PART-02 | `POST /partnerships` (farmer requests a company); `PATCH /partnerships/:id` (company accepts/rejects, farmer ends) | P0 |
| BE-PART-03 | `PUT /partnerships/:id/consent { granted }` sets consent timestamps; audit-logged | P0 |
| BE-PART-04 | `POST /plots/:id/partnership` links a plot to an active partnership | P0 |

Rules: one pending/active partnership per farmer-company pair (partial unique index). Company visibility = active partnership AND consent.

### M3. Farms and plots, GIS (P0)
| ID | Requirement | Pri |
|---|---|---|
| BE-PLOT-01 | `POST/GET/PATCH/DELETE /farms` | P0 |
| BE-PLOT-02 | `POST /farms/:id/plots` with `name`, `geometry` (GeoJSON Polygon), `soilType`, optional `targetPh` | P0 |
| BE-PLOT-03 | `GET /plots`, `GET /plots/:id`, `GET /plots?bbox=` (GeoJSON FeatureCollection with risk status) | P0 |
| BE-PLOT-04 | `PATCH /plots/:id/mode { mode: "api" \| "iot" }` | P0 |
| BE-PLOT-05 | Resolve `bmkg_adm4_code` from the polygon centroid (needs an administrative-region reference dataset) | P1 |

Validation: Polygon only, closed ring, ≥ 3 distinct vertices, valid (no self-intersection), inside Indonesia bounding box, area ≤ configurable max (default 500 ha), coordinates in WGS84. Area is computed by the DB trigger on the geography type; the client-supplied area is ignored. Geometry changes are audit-logged. Soft delete only.

### M4. Reference data and formulas (P0)
| ID | Requirement | Pri |
|---|---|---|
| BE-REF-01 | `GET /crops` (pH range, temp range, growth duration, season fits) | P0 |
| BE-REF-02 | Admin CRUD for crops | P1 |
| BE-REF-03 | `POST /admin/formulas` creates a **draft** version; `POST /admin/formulas/:id/validate` (agronomist/super_admin) marks it `validated` with `validated_by/at` | P0 |
| BE-REF-04 | Engine always resolves the latest `validated` version per `code`; falls back to latest `draft` only with `outputs.validated = false` | P0 |

### M5. IoT devices and ingestion (P0 ingestion, P1 management UI)
| ID | Requirement | Pri |
|---|---|---|
| BE-IOT-01 | `POST /plots/:id/devices` registers a device and returns the token **once** (`prefix.secret`); only SHA-256 hash is stored | P0 |
| BE-IOT-02 | `POST /devices/:id/rotate-token`, `DELETE /devices/:id` (sets `revoked_at`) | P1 |
| BE-IOT-03 | `POST /iot/readings` with `Authorization: Bearer <device token>`; accepts 1 to 100 readings; validates ranges; **idempotent** on `(device_id, recorded_at)`; rejects `recorded_at` > now+5 min or < now-7 d; returns `202 { accepted, duplicates, rejected[] }` | P0 |
| BE-IOT-04 | Quality pipeline sets `quality`: out of range → `invalid` (not stored for engine use); pH jump > 1.0 within 10 min → `suspect`; identical value for > 6 h → `suspect`; calibration older than 90 days lowers confidence | P0 |
| BE-IOT-05 | Per-device rate limit (default 120 req/min); `last_seen_at` and `status` updated on every accepted batch | P0 |
| BE-IOT-06 | Offline sweep job every minute: `last_seen_at` < now-15 min → `status = offline`, open `device_offline` alert, resolver falls back | P0 |
| BE-IOT-07 | `POST /devices/:id/calibrations` records calibration (offset/slope, next due) | P1 |
| BE-IOT-08 | `GET /devices/:id/readings?from&to&bucket=raw\|hour\|day` | P1 |
| BE-IOT-09 | Optional MQTT adapter feeding the same ingest pipeline (separate worker) | P2 |

### M6. Manual measurements (P0)
`POST /plots/:id/measurements { method, soilPh, measuredAt, labReference? }` and `GET` list. Manual pH (≤ 14 days) unlocks dosing when no IoT reading exists. Methods: `test_kit`, `lab`, `handheld_meter`; `lab` carries higher confidence.

### M7. External data integration (P0 BMKG, P1 NASA, P2 Copernicus)
| ID | Requirement | Pri |
|---|---|---|
| BE-EXT-01 | Fetch BMKG forecast per distinct `bmkg_adm4_code` (not per plot), every 30 min; store `weather_snapshots`; upsert on `(plot_id, source, valid_at)` | P0 |
| BE-EXT-02 | NASA POWER (radiation, temperature) daily/6-hourly per plot centroid | P1 |
| BE-EXT-03 | Copernicus NDVI weekly | P2 |
| BE-EXT-04 | Redis cache 15 to 30 min, stale-while-revalidate, timeout + retry with backoff + circuit breaker; every run logged in `integration_runs` | P0 |
| BE-EXT-05 | `GET /plots/:id/weather` (current + 48 h forecast), `GET /plots/:id/weather/history` | P0 |

Every response that includes external data returns `source` and `fetchedAt`. Verify each provider's endpoint, rate limits and attribution terms before implementing; do not hard-code assumptions.

### M8. Decision engine (P0 core, P1/P2 as marked)
Each calculation is persisted in `calculation_runs` (inputs, outputs, `formula_version_id`, `data_source`, `confidence`). Endpoint: `POST /plots/:id/calculations/:kind` and `GET /plots/:id/decision-summary` (aggregates dashboard cards).

| Kind | Logic (parameters live in `formula_versions.params`) | Pri |
|---|---|---|
| `dolomite` | `perHa = round10(max(0, targetPh - ph) * factor[soilType])`; `total = perHa * areaHa`. Returns **409 `dose_locked`** if pH source is `estimate`. Warns if an active crop cycle is already in `planting`/`maintenance` (lime reacts slowly). Flags `needs_review` if `perHa` exceeds a configured cap. Always `draft` until a validated formula exists | P0 |
| `spray_window` | Slots every 3 h for 48 h; safe if wind ≤ 15 km/h and rain probability ≤ 60%. Returns slots plus the best upcoming window | P0 |
| `crop_match` | `score = 0.7 * phFit + 0.3 * seasonFit`, where `phFit = 100 - 40 * distanceOutsideRange`; capped when pH is estimated (default cap 85) | P0 |
| `water_balance` | Rain + moisture vs. ET0 (from NASA data) → irrigate/drain advice | P1 |
| `harvest_projection` | `planting_date + growth_duration_days`; yield estimate needs validated yield factors | P1 |
| `pest_risk` | Humidity/temperature/wind windows; needs agronomist-defined rules | P2 |

All numeric constants are **placeholders until validated by an agronomist** (see Appendix A). The API must expose `validated: boolean` on every dose.

### M9. Alerts (P0)
| ID | Requirement | Pri |
|---|---|---|
| BE-ALRT-01 | Rule evaluator runs after each ingest batch, each weather refresh, and every 5 minutes | P0 |
| BE-ALRT-02 | Rules with hysteresis: `ph_drop` opens when pH < 5.5 for 3 consecutive good readings (≥ 30 min) and resolves at ≥ 5.7; `high_wind` > 15 km/h for 2 consecutive readings; `heavy_rain` probability > 80%; `device_offline`; `drought`; `pest_risk` (P2) | P0 |
| BE-ALRT-03 | Dedup key `type:plotId`; one open alert per key (partial unique index) | P0 |
| BE-ALRT-04 | `plots.risk_status` = `critical` if any critical/high open alert, `warning` if any medium, else `optimal` | P0 |
| BE-ALRT-05 | `GET /alerts?state&plotId`, `POST /alerts/:id/acknowledge`, `POST /alerts/:id/resolve` (manual types) | P0 |

### M10. Action tasks (P0)
System tasks are generated from calculation runs, deduplicated by `(plot, category, day)`. Agronomists can add or override tasks. Endpoints: `GET /plots/:id/tasks?date`, `POST /tasks` (agronomist), `PATCH /tasks/:id/status` (farmer), `POST /tasks/:id/validate` (agronomist; sets `validated_by/at`). Dose tasks show as draft until validated. `dose_kg_per_ha` and `dose_total_kg` are always set together (DB CHECK).

### M11. Notifications (P1)
Outbox pattern: services insert `notifications` (`queued`); the worker dispatches by channel (in-app via SSE, web push, WhatsApp, SMS) with retries and exponential backoff (`attempts`). `GET /notifications`, `PATCH /notifications/:id/read`, `GET/PUT /me/notification-preferences`, `GET /stream` (SSE). Respect per-channel opt-in and quiet hours.

### M12. Consultations and chat (P0)
| ID | Requirement | Pri |
|---|---|---|
| BE-CONS-01 | `POST /consultations { plotId, subject }`; agronomist auto-assigned from the plot's partnership | P0 |
| BE-CONS-02 | `POST /consultations/:id/messages { body?, attachmentId?, attachSensorSnapshot? }`. When `attachSensorSnapshot` is true, **the server** builds the snapshot via the resolver (never trust a client snapshot) | P0 |
| BE-CONS-03 | `GET /consultations/:id/messages?cursor` with read receipts; realtime via SSE | P0 |
| BE-CONS-04 | `POST /consultations/:id/resolve` | P0 |
| BE-CONS-05 | Uploads: `POST /uploads/presign` → client PUTs to storage → `POST /uploads/:id/confirm` (server verifies size/MIME/checksum). Images only (jpeg/png/webp), ≤ 8 MB | P0 |

### M13. Field visits (P0)
`POST /visits { plotId, proposedAt, purpose, consultationId? }` (farmer); company side `PATCH /visits/:id` to assign officer, schedule, complete with notes. Officer double-booking check (±2 h). Status flow: `requested → scheduled → completed | cancelled` (DB CHECK requires `scheduled_at` for scheduled/completed).

### M14. Crop cycles and calendar (P1)
`POST /plots/:id/cycles { cropId, plantingDate }` computes `estimated_harvest_date` from the crop's growth duration and generates `cycle_phase_plans`. Only one active cycle per plot (partial unique index). `PATCH /cycles/:id/phase` advances phase. `GET /plots/:id/calendar` returns phases, rainfall outlook, and logistics jobs.

### M15. Logistics and off-taker (P1/P2)
Company endpoints: `GET /company/harvest-forecast` (per farmer: estimated tonnage, NDVI score, lime/fertilizer needs), `POST/PATCH /company/logistics-jobs`. Yield and NDVI fields remain null until validated inputs exist; never fabricate.

### M16. History and export (P1)
`GET /plots/:id/history?metric=temp|wind|ph&from&to&compare=api` returns aligned series. Soil pH is **not** compared with API data (APIs do not measure it). Bucketing uses the hourly continuous aggregate when Timescale is enabled. `GET /plots/:id/export.csv` streams CSV; PDF is P2. Alert log: `GET /alerts`.

### M17. Company portal (P1)
`GET /company/dashboard` (KPIs), `GET /company/plots` (GeoJSON with risk status, consent-filtered), `GET /company/incidents`, `GET /company/consultations?status` (queue), assignment endpoints. All filtered by active partnership + consent.

### M18. Admin and operations (P1)
Company verification, reference-data CRUD, cross-plot device registry, integration health (`integration_runs`), user management, formula validation.

### M19. Audit and privacy (P0 minimum)
`audit_logs` (append-only trigger) for: login events, consent changes, geometry edits, formula validation, task validation, exports, admin actions. P1: `POST /me/data-export`, `DELETE /me` (soft delete + anonymization after retention). Treat plot location and identity as personal data (Indonesia's PDP Law, UU 27/2022; confirm obligations with counsel).

## 6. API conventions

- JSON, camelCase, ISO-8601 UTC timestamps, public UUIDs only (never expose BigInt ids).
- Errors: `application/problem+json` (RFC 9457) with stable `code` (e.g. `dose_locked`, `consent_required`, `validation_failed`); `detail` in Indonesian by default.
- Cursor pagination (`?cursor&limit`, limit ≤ 100). `Idempotency-Key` header on POSTs that create tasks, visits, messages.
- OpenAPI generated from zod schemas, served at `/docs`. Health: `/healthz`, `/readyz`.
- CORS limited to the frontend origin; Helmet; global and per-route rate limits.

## 7. Background jobs

| Job | Schedule / trigger | Purpose |
|---|---|---|
| `device-offline-sweep` | every 1 min | mark devices offline, open alerts, trigger fallback |
| `alerts-evaluate` | after ingest/weather + every 5 min | evaluate rules with hysteresis |
| `weather-bmkg` | every 30 min per distinct adm4 code | forecast snapshots |
| `weather-nasa` | every 6 h | radiation/temperature |
| `ndvi-copernicus` | weekly (P2) | vegetation index |
| `decision-refresh` | after ingest (debounced) + hourly | refresh engine outputs and tasks |
| `notifications-dispatch` | on enqueue | send with retry/backoff |
| `retention-cleanup` | daily | expire tokens, old snapshots, queued junk |

## 8. Non-functional requirements

- **Security:** argon2id; JWT with rotation; device tokens hashed; parameterized SQL only (`Prisma.sql`); secrets in env/secret manager; TLS; dependency audit in CI (see the React2Shell lesson in `dokumen.md`: pin patched versions, run `npm audit`).
- **Reliability:** PITR backups, zero-downtime migrations (expand/contract), graceful shutdown, idempotent jobs.
- **Observability:** structured JSON logs with request IDs, metrics endpoint, job and integration dashboards.
- **Retention (proposed):** raw readings 24 months (compressed after 30 days), weather snapshots 12 months, notifications 6 months, audit logs 5 years. Confirm with legal/PDP review.
- **Testing:** unit tests for the engine (boundaries: wind = 15, rain = 60, pH = target, area 0); integration tests on a real PostGIS container; authorization-matrix tests per role × resource; OpenAPI contract tests.

## 9. Delivery phases

| Phase | Scope | Exit criteria |
|---|---|---|
| 0 | Scaffold, config, CI, DB up, auth skeleton | CI green; migration applies on empty DB |
| 1 | M1, M3, M4, M6, M7 (BMKG), M8 (`spray_window`, `crop_match`, `dolomite`), `decision-summary` | Frontend dashboard runs on real data in API mode with manual pH |
| 2 | M2, M9, M10, M12, M13 | Farmer-agronomist loop works end to end |
| 3 | M5, resolver fallback, M16 | Sensor data flows; fallback tested automatically |
| 4 | M11, M14, M15, M17, M18 | Company portal functional |
| 5 | P2 items, hardening, load test | SLOs met; security review done |

## 10. Risks and open questions

1. **Dose formula validity:** placeholder factor (125 kg/ha per pH unit) must be replaced by agronomist-validated, soil-specific parameters (buffer capacity, Al saturation, lime quality). Who validates and signs off?
2. **Sensor reliability:** low-cost pH probes drift; plan for calibration and manual ground truth.
3. **Business model and conflict of interest:** who pays; does the partner sell lime/fertilizer? (affects transparency requirements).
4. **External API terms:** BMKG/NASA/Copernicus limits and attribution to be verified.
5. **Administrative-region lookup** for BMKG codes needs a reference dataset.
6. **Hosting and data residency;** WhatsApp provider choice and cost.
7. **Pilot region and crops** to calibrate season fits and growth durations.

## Appendix A. Seed/reference data (draft, from the frontend)

| Crop | pH range | Growth days | Season fit (dry / transition / wet) |
|---|---|---|---|
| Jagung (maize) | 5.5-6.8 | 100 | 60 / 85 / 100 |
| Kedelai (soybean) | 5.8-6.8 | 85 | 70 / 90 / 90 |
| Kacang Tanah (peanut) | 5.5-6.5 | 95 | 70 / 85 / 85 |

Formula `dolomite_dose` v1 (**draft**): `{ "factorKgHaPerPh": { "loam": 125, "sandy": 100, "peat": 150, "clay": 150 }, "roundTo": 10, "capKgHa": 4000 }`. Formula `spray_window` v1 (**draft**): `{ "windMaxKmh": 15, "rainProbMaxPct": 60, "slotHours": 3, "horizonHours": 48 }`. Formula `alerts` v1 (**draft**): `{ "phLow": 5.5, "phRecover": 5.7, "consecutive": 3, "windMaxKmh": 15, "heavyRainProbPct": 80 }`. Only `loam: 125` comes from the design; the other soil factors are invented placeholders and must be replaced.

## Appendix B. Frontend page to API map

| Frontend route | Main endpoints |
|---|---|
| `/login`, `/onboarding` | `/auth/*`, `/farms`, `/farms/:id/plots`, `/companies`, `/partnerships` |
| `/` (dashboard) | `/plots/:id/decision-summary`, `/plots/:id/tasks`, `/plots/:id/weather`, `/visits` |
| `/peta` | `/plots?bbox=`, `/alerts`, `/plots/:id` |
| `/rekomendasi` | `/plots/:id/calculations/dolomite`, `/calculations/spray_window`, `/measurements` |
| `/kolaborasi` | `/consultations`, `/consultations/:id/messages`, `/uploads/*`, `/stream` |
| `/kalender` | `/plots/:id/calendar`, `/plots/:id/cycles` |
| `/riwayat` | `/plots/:id/history`, `/plots/:id/export.csv`, `/alerts` |
| `/pengaturan` | `/plots/:id/devices`, `/devices/:id/rotate-token`, `/plots/:id/mode` |
| `/mitra`, `/mitra/antrean`, `/mitra/panen` | `/company/dashboard`, `/company/plots`, `/company/consultations`, `/company/harvest-forecast`, `/visits`, `/tasks` |

# Filmia — Vercel playbook (Fase 4 / JOR-213)

Docs + safe config only. **No deploy prod** from this playbook. **No product feature flags.**
Never put real secrets, connection strings, passwords, or live URLs in the repo — use placeholders.

Parent epic: [JOR-209](https://linear.app/jorg3l3on/issue/JOR-209) (canónico F4). This lote: [JOR-213](https://linear.app/jorg3l3on/issue/JOR-213).

## Current policy (production only)

| Concern | State today |
| --- | --- |
| Git auto-deploys (GitHub → Vercel) | **On for `main` only** — other branches stay disabled |
| Preview deployments | **Skipped** — `ignoreCommand` exits `0` unless `VERCEL_ENV` is production |
| Production deploy | **Ships from `main`** — merging into `main` builds and publishes |
| Migrations | **Applied by the production build itself** (FIL-49): `npm run build` runs `scripts/migrate-on-deploy.ts` before `next build`; it migrates only when `VERCEL_ENV=production` |

Jorge preference while the sandbox workflow is the integration lane: **prod-only deploys when publishing**, and **no preview noise** on PRs/feature branches. Preview stays optional and documented below for a later turn-on — this lote does **not** enable it.

Canonical config file: [`vercel.json`](../vercel.json) at repo root.

## 1. Environment variables checklist (names only)

Set these in **Vercel → Project → Settings → Environment Variables**. Values stay in the dashboard (or a secrets manager) — never commit them.

| Name | Scope (when publishing) | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Production (and Preview **if** enabled later) | Neon **pooled** URL (`…-pooler…`). Runtime only. Placeholder: `postgresql://USER:PASSWORD@HOST-pooler.REGION.aws.neon.tech/neondb?sslmode=require` |
| `DATABASE_URL_UNPOOLED` | Production (recommended) | Neon **direct** URL the production build uses for `drizzle-kit migrate` (FIL-49). If it is missing the build falls back to `DATABASE_URL`; if both are missing the production build fails with a message naming the variable. Placeholder: `postgresql://USER:PASSWORD@HOST.REGION.aws.neon.tech/neondb?sslmode=require` |
| `AUTH_SECRET` | Production (and Preview if enabled) | JWT signing secret. Generate: `openssl rand -base64 32`. Empty placeholder in `.env.example`. |
| `AUTH_URL` | Optional | Public app origin. Local: `http://localhost:3000`. On Vercel often inferred; set if callbacks need a fixed origin. |
| `TMDB_API_KEY` | Production (and Preview if enabled) | Posters / search. Free tier key. |
| `OMDB_API_KEY` | Production (and Preview if enabled) | IMDb ratings via OMDb. Free tier key. |
| `GOOGLE_CLIENT_ID` | Production (and Preview if enabled) | Optional. Google OAuth web client id; enables «Continuar con Google». Register `https://<domain>/api/auth/google/callback` as an authorized redirect URI. |
| `GOOGLE_CLIENT_SECRET` | Production (and Preview if enabled) | Optional. Secret of the same OAuth client. Free (no Google billing for Sign in with Google). |

Compatibility alias (app may accept): `NEXTAUTH_SECRET` → treated like `AUTH_SECRET` where documented in README. Prefer setting `AUTH_SECRET`.

Source of truth for **names** in-repo: [`.env.example`](../.env.example). Copy to `.env` locally; never commit `.env`.

Paste hygiene for `DATABASE_URL`: URL only (`postgresql://…`), no wrapping quotes or newlines. Runtime sanitizes quotes/BOM in `src/lib/database-url.ts`; a bad URL surfaces as infra error, not “wrong password”.

## 2. Migrations run in the production build (FIL-49)

`package.json` → `"build": "tsx scripts/migrate-on-deploy.ts && next build"`. Nobody migrates Neon by hand before a release.

| Build | What `scripts/migrate-on-deploy.ts` does |
| --- | --- |
| Vercel **production** (`VERCEL_ENV=production`, i.e. a merge into `main`) | Runs `drizzle-kit migrate` with `DATABASE_URL_UNPOOLED` (falls back to `DATABASE_URL`), then `next build` |
| Vercel preview / development, GitHub Actions, local `npm run build` | Prints «Sin migrar» and goes straight to `next build` |
| Production, migration fails | Exits 1: `next build` never starts, the deploy fails, Vercel keeps the previous deployment live |
| Production, no database URL | Exits 1 with a Spanish message naming the variable (never its value) |

Rules that keep this safe:

- Migrations stay **additive** (Filmia's rule); a destructive step is split so the code that stops using a column ships first.
- `drizzle-kit migrate` only applies journal entries newer than the ledger (`drizzle.__drizzle_migrations`), in one transaction, so a redeploy is a no-op and a failure rolls back.
- Test every migration on the local Postgres only (`npm run db:migrate` with a local `DATABASE_URL`). No agent connects to Neon.
- Keep the journal under `drizzle/` as the source of truth; never re-apply historical Prisma SQL.

```bash
# Local Postgres only — the same step the production build runs
VERCEL_ENV=production DATABASE_URL_UNPOOLED="postgresql://USER@localhost:5432/filmia_local" npx tsx scripts/migrate-on-deploy.ts
npm run db:migrate   # plain migrate, any local database
```

GitHub Actions [`ci.yml`](../.github/workflows/ci.yml) runs lint / typecheck / test / verify (+ optional build with placeholder env). It never sets `VERCEL_ENV`, so it never migrates.

## 3. Preview opcional (enable / disable without shipping prod)

### What “blocked preview” means today

`vercel.json` currently:

1. `"github.enabled": false` — Vercel does not auto-deploy from GitHub events.
2. `"git.deploymentEnabled"` — `"*": false` and `"sandbox": false` — no branch (including `sandbox`) auto-deploys.
3. `"ignoreCommand": "exit 0"` — if a build is still queued somehow, the ignore command **skips** it (`exit 0` = ignore; `exit 1` = proceed). Historical Hobby/GitHub-check friction: a hard BLOCKED deploy failed PR checks; skip/ignore keeps checks green while deploys stay off.

Together this is the **paused** posture: sandbox stays the integration branch in Git; Vercel does not publish preview or prod from it.

### Turn preview **on** later (still without prod)

Only when Jorge explicitly wants PR previews. Suggested steps (do **not** run as part of this lote):

1. In Vercel dashboard, ensure Preview env vars exist (same **names** as Production; Preview may use a Neon branch DB — still never commit secrets).
2. Soften `vercel.json`:
   - Remove or set `"github.enabled": true` **only** if Git integration should drive deploys again.
   - Narrow `git.deploymentEnabled` so feature branches can deploy while production stays gated, **or** drop the blanket `"*": false`.
   - Replace ignore with the historical **prod-only skip of non-production** inverted as needed — classic Filmia solo-prod pattern was:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "ignoreCommand": "if [ \"$VERCEL_ENV\" = \"production\" ]; then exit 1; else exit 0; fi"
}
```

   That pattern **builds production** and **skips preview**. To allow preview and still gate prod, invert the condition (skip when `production`, build when preview) **and** keep Production Git deploy protected in the Vercel project settings (Production Branch + manual promote). Prefer dashboard “Ignored Build Step” + Production Branch over surprising `ignoreCommand` flips.

3. Do **not** flip Production Branch auto-deploy or merge-to-prod as part of enabling preview.

### Keep / restore **prod-only** (Jorge preference when publishing)

When ready to publish Filmia again but still avoid preview spam:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "ignoreCommand": "if [ \"$VERCEL_ENV\" = \"production\" ]; then exit 1; else exit 0; fi"
}
```

- `VERCEL_ENV=production` → `exit 1` → **do not ignore** → build runs.
- Any other env (preview/development) → `exit 0` → skip.

Pair with Vercel Production Branch = the branch you intentionally ship (historically discussed as `main` or `sandbox` — decide explicitly before flipping Git on). Until then, keep the current all-off `vercel.json`.

### Turn everything **off** again

Restore the blocked file checked into this repo (Git off + `ignoreCommand: exit 0`), or set Ignored Build Step to `exit 0` in the dashboard.

## 4. Build / install notes (Node, not Workers)

- Runtime target: **Next.js on Node** (Vercel). Cloudflare Workers / OpenNext path was reverted; do not reintroduce it here.
- Install: default `npm install` / `npm ci`. No migrate in install.
- Build: `npm run build` → `scripts/migrate-on-deploy.ts` (migrates only in production) → `next build`.
- Images: `next.config.ts` → `images.remotePatterns` for TMDB hosts (see file comments + this playbook link).

## 5. Out of scope (this lote)

- Enabling Vercel preview in the dashboard
- Rotating or pasting real secrets
- Deploy / promote to production
- Product feature flags
- Changing Neon project topology

## Quick checklist before any future publish

1. Env names present in Vercel (Production) — values from secrets store, not git.
2. New migrations are additive and passed `npm run db:migrate` on the local Postgres; the production build applies them to Neon.
3. `vercel.json` policy matches intent (all-off / prod-only / preview-on).
4. CI green on the PR into `sandbox`; no prod deploy from the PR itself.

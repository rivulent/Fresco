# Rivulent fork of Fresco

`rivulent/Fresco` is Rivulent's fork of upstream Fresco (`complexdatacollective/Fresco`, published by
Codaco, the Network Canvas maintainers). Upstream releases are brought in by **merging** an upstream
release into `main`, never by rebasing.

This file is the carry-forward record. Everything here must still hold after every upstream merge.
Read it before starting an upgrade, and check each item again before the merge PR is opened.

Every fork-specific change in the code is marked with a `RIVULENT-FORK:` comment. After resolving a
merge, run `git grep -n "RIVULENT-FORK"` and confirm that each marker survived and still guards what it
says it guards.

## Non-negotiable: no data is ever sent to Codaco

**Rivulent's Fresco must never send any data to Codaco.** This covers usage analytics, error reports,
session data and anything else. It is not a deployment setting, and nobody may turn it back on.

Upstream sends usage events and error reports by default. They go to Codaco's PostHog project through
`https://ph-relay.networkcanvas.com`, which forwards to PostHog's US cloud. The relay host and the
project key are hard-coded in `@codaco/shared-consts`. Upstream's only off switches are the
`DISABLE_ANALYTICS` environment variable and the Settings → Privacy toggle, and both default to sending.
The fork therefore does not rely on either.

### How the fork enforces it

The fork judges the destination itself. `lib/rivulent/codacoAnalytics.ts` decides whether a PostHog
key and host belong to Codaco: the Codaco project key, the Codaco relay, or any `networkcanvas.com`
host. A host it cannot parse counts as Codaco. Every layer below consults it:

| Layer | Where | Effect |
|---|---|---|
| Analytics decision (cached) | `getDisableAnalytics()` in `queries/appSettings.ts` | Returns `true` while the destination is Codaco, so the browser loader and the dashboard never start analytics. |
| Analytics decision (uncached) | `isAnalyticsDisabledUncached()` in `lib/posthog-server.ts` | The same, for the crash handlers and `instrumentation.ts`. |
| Server client | `getPostHogServer()` in `lib/posthog-server.ts` | Throws instead of building a `posthog-node` client for Codaco, whatever path asks for one. |
| Browser client | `getClient()` in `lib/posthog-client.ts` | Throws before `posthog-js` is loaded or initialised, so the browser never contacts the relay. |
| Interview runtime | `InterviewClient.tsx` passes `disableAnalytics` (always `true`) to `<Shell>` | `@codaco/interview` can build its own client. It is always told not to. |
| Image | `ENV DISABLE_ANALYTICS=true` in the Dockerfile's runner stage | A backstop. It also locks the Settings → Privacy switch read-only. |
| Compose files | `DISABLE_ANALYTICS: 'true'` in each `docker-compose.*.yml` | A backstop for deployments built from these files. |

Tests that fail if any of this regresses:

- `lib/rivulent/__tests__/noCodacoAnalytics.test.ts` runs against the **real** shipped configuration,
  with nothing mocked in `~/fresco.config` or `@codaco/shared-consts`. With the stored setting saying
  analytics are on, it checks:
  - both decisions say disabled
  - neither client can be built
  - server capture builds nothing
  - `posthog-js` is never initialised
- `app/(interview)/interview/[interviewId]/__tests__/InterviewClient.noCodacoAnalytics.test.tsx` checks
  that the interview runtime is always given `disableAnalytics`.

Upstream's own analytics tests mock `~/fresco.config` with non-Codaco hosts, so they keep passing
unchanged. That keeps the guard out of their way at merge time.

### On every upstream merge

1. **Re-apply any layer the merge reworked.** Upstream changes `lib/posthog-*.ts`,
   `queries/appSettings.ts` and the interview route often. Put the guard back where the code moved;
   don't drop it.
2. **Look for new ways out.** Search upstream's diff for anything that could send data off the box:

   ```bash
   git diff <old-base> <new-upstream> -- . ':!*.md' ':!src/locales' | grep -n -i -E "posthog|ph-relay|networkcanvas\.com|fetch\(|sendBeacon|captureEvent|captureException"
   ```

   A new client, a new SDK, a new relay, or a new outbound `fetch` to a Codaco host must go through the
   guard, or be removed.
3. **Check new `@codaco/*` package versions** for their own reporting, the way `@codaco/interview` has its
   own. Pass `disableAnalytics` or the equivalent, unconditionally.
4. **Keep the build from uploading to Codaco.** Upstream's publish workflow uploads source maps to
   Codaco's PostHog when `POSTHOG_PERSONAL_API_KEY` and `POSTHOG_PROJECT_ID` are set. Never add those
   secrets to the fork's repository, and keep the fork's own `.github/workflows/docker-publish.yml`.
   Upstream's `__tests__/sourceMapUpload.test.ts` asserts the publisher passes both secrets. The fork
   inverts that one test so it fails if they come back. Re-invert it whenever a merge restores
   upstream's version.
5. **Run the guard tests.** Both must pass:

   ```bash
   SKIP_ENV_VALIDATION=true pnpm vitest run --project units noCodacoAnalytics
   ```

6. **Do a manual check before release.** Open the dashboard and an interview with the browser's dev
   tools open, and confirm that no request goes to `ph-relay.networkcanvas.com` or any `posthog.com`
   host.

### Outbound requests that are not to Codaco

These are allowed, and were reviewed for this rule (Fresco 4.2.0 and 4.3.3):

- **Settings → Version update check.** It fetches
  `api.github.com/repos/complexdatacollective/fresco/releases/latest`. This goes to GitHub, not Codaco,
  and carries no data.
- **Documentation and community links.** These open `documentation.networkcanvas.com` and
  `community.networkcanvas.com` only when someone clicks them.
- **Mapbox.** Used only for protocols that include a geospatial stage.

## Other fork customizations to carry forward

Each must work after a merge. The fork's commits since its last upstream base show the details
(`git log --no-merges <upstream-base>..main`).

- **SSO login from the Network**
  - `app/auth/callback/route.ts`
  - the callback only redirects within Fresco: `redirect` is honoured only when it is a same-origin
    path (a single leading `/`, not `//` or `/\`), otherwise it goes to `/dashboard`. The JWT claims
    are parsed with `zod/mini`, never cast.
  - multi-user login
  - the `SSO Login` activity event
  - `SSO_*` settings in `.env.example`
- **Piped data**
  - `pipedData` on the interview, injected by `mapInterviewPayload.ts`
  - exposed as ego attributes by `applyPipedEgoAttributes.ts` for skip logic
  - piped text substitution in the vendored `@codaco/interview`
- **Interview expiry**
  - `expiresAt` on the interview
  - the expired redirect in the interview page and the sync route
  - `InterviewExpired.tsx` and the `expired` page
- **Exports**
  - `<name>_initial` columns for initial sociogram placement
  - an edge list for every edge type, even when it's empty
  - both live in the vendored `@codaco/network-exporters`
- **Dashboard**
  - the Identifier column in the Protocols table
  - the Refresh button in the Interviews table
- **Session length:** 30 minutes.
- **Docker image**
  - `FROM node:24-alpine` pin
  - publish to `ghcr.io/rivulent/fresco` from the fork's own workflow
- **Vendored packages**
  - patched `@codaco/interview` and `@codaco/network-exporters` tarballs in `vendor/`, built from
    `rivulent/network-canvas-monorepo` (branch `rivulent/fresco-<version>`, cut from the upstream
    release's tag, never upstream `main`) and wired in through `pnpm-workspace.yaml` overrides
  - they keep upstream's version numbers so every range still matches, and are told apart by file
    name only (`…-rivulent.tgz`). Upstream's same-version tarballs are deleted
  - the `Dockerfile` copies the `-rivulent` interview tarball by name, and the root
    `bundle-manifest.json` (which nothing reads today) names the `-rivulent` files
- **Startup network repair:** `scripts/repair-interview-networks.ts` runs first in
  `scripts/setup-database.ts`'s data-migration transaction. It replaces `null` networks with an empty
  one, renames a legacy ego `_attributes` to `attributes`, and gives each `"empty"` ego id its own id.
  Data repairs run at startup, never as Prisma migrations, because `prisma migrate deploy` only runs
  when the schema differs.
- **No data to Codaco:** see above.

## Deployment

- **Netlify.** The Netlify project `networks-fresco` is connected to `rivulent/Fresco` and builds
  `main` for production with `build:platform`. That runs `scripts/setup-database.ts`, so schema
  migrations and the startup data repairs run against the production database **at Netlify build
  time**, before `next build`. Merging to `main` is deploying.
- **Analytics backstop.** Set `DISABLE_ANALYTICS=true` in Netlify's environment. It is the backstop
  that the Dockerfile's `ENV` provides for images, and the guard above holds without it.
- **Previews never get the production database.** `DATABASE_URL` and `DATABASE_URL_UNPOOLED` must be
  scoped to the Production context only. Upstream's `build:preview` (`scripts/build-preview.ts`)
  migrates only a preview's own database, but a preview given production's would still serve the
  branch's code against live data on a public URL.
- **Docker hosts** pull `ghcr.io/rivulent/fresco`, and run the same `setup-database.ts` at startup
  through `migrate-and-start.sh`. A server already on bundled MinIO keeps its current compose file;
  upstream's Garage-based `docker-compose.prod.yml` needs a manual data move.

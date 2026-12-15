# Merge upstream Fresco v4.3.3 into the Rivulent fork

> Version: 4 | Created: 2026-12-04 | Status: revised

Ticket: DEV-23948. ClickUp was not reachable while this plan was written, so its contents come from the
evaluation done in conversation, not from the ticket text. Read the ticket before Phase 1 and raise any
scope or deadline it adds.

## Goal

The Rivulent fork (`rivulent/Fresco`) runs upstream Fresco v4.3.3 with every Rivulent customization
intact and working. `RIVULENT_FORK.md` is the full list:

- SSO via the Network
- piped text and piped ego attributes
- interview expiry
- initial sociogram layout columns
- empty edge lists in exports
- the Identifier column and the Refresh button
- the 30-minute session
- **no data ever sent to Codaco**

Done means all of the following:

- The merge is on a PR into `rivulent/main`, and the Network fix PR is merged and deployed first.
- A production `next build` of the branch succeeds. Fresco runs only on Netlify; nobody uses Docker.
- Typecheck, the unit suite and the catalog guards pass with zero failures.
- Every fork string is translated into all nine shipped locales.
- Every stored interview opens on 4.3.3. That includes:
  - Network-created interviews
  - interviews whose stored `network` is JSON `null`
  - ego IDs that the 4.2.0 fallback set to `"empty"`
- Nothing in the image can report to Codaco.

## Constraints

- **No data is ever sent to Codaco.** This is non-negotiable and is recorded in `RIVULENT_FORK.md`.
  The guard ships ahead of this work in PR #3 (`dev-23948-block-codaco-analytics`, `a05cfaba3`), and
  this branch is cut from it. When resolving the merge:
  - keep every `RIVULENT-FORK:` marker
  - re-apply any marker upstream's rework moved
  - review upstream's diff for new outbound paths, following `RIVULENT_FORK.md`
  - make sure the `noCodacoAnalytics` tests pass
  - never let a PostHog credential reach a build (see "Codaco egress" below)
- **Upstream source of truth for the packages is tag `fresco@4.3.3` (`6a56e5721`, upstream branch
  `hotfix/fresco-4.3.3`), never upstream `main`.** 4.3.3 was a hotfix: its image installs six vendored
  `@codaco/*` tarballs built from that commit. Our rebuilt `interview` and `network-exporters` must come
  from the same commit, built the same way, so they match the other four upstream tarballs we keep.
- **Build the monorepo on Node `v24.18.0`** (its `.nvmrc`), via `nvm use`. Local default Node is 22.
- **Merge, never rebase, the Fresco fork.** `rivulent/main` keeps its history, as when v4.2.0 came in.
  The merge is one commit holding every conflict resolution. Follow-up work goes in separate commits.
- **Monorepo patches go on a new branch** `rivulent/fresco-4.3.3`, cut from `6a56e5721` in
  `/Users/ericping/Development/Rivulent/network-canvas-monorepo`. Its existing `main`, based on 4.2.0,
  is left untouched.
- **Rebuilt packages keep their upstream version numbers** (`11.0.0`, `4.0.0`), so every caret range and
  peer range still matches. They are told apart by **file name** only:
  `codaco-interview-11.0.0-rivulent.tgz` and `codaco-network-exporters-4.0.0-rivulent.tgz`. Upstream's
  same-version tarballs are deleted so nothing can resolve to them.
- **Docker is retired (version 4).** The user confirmed nobody runs the Docker image; Fresco runs
  only on Netlify. The `Dockerfile`, the `docker-compose.*.yml` files,
  `.github/workflows/docker-publish.yml` and `__tests__/sourceMapUpload.test.ts` go back to upstream's
  exact versions, so they never conflict again. The publish workflow is disabled in GitHub. Phase 2's
  Dockerfile and compose resolutions, done before this decision, are undone in Phase 5.
- **Never run migrations, `prisma migrate`, the startup repair, or the container's
  `migrate-and-start.sh` against any database.** The repair is written, tested with mocks and
  committed. It runs only when a deployment starts. Treat every database connection as production.
- **Data repairs run at startup, never as Prisma migrations.** `scripts/setup-database.ts` runs
  `prisma migrate deploy` only when `prisma migrate diff` finds a schema difference, so a data-only
  migration would be skipped forever. Repairs follow upstream's `migrate-interview-categoricals.ts`
  pattern and run inside the startup data-migration transaction.
- **Merging to `rivulent/main` is deploying.** `rivulent/Fresco` is connected to the Netlify project
  `networks-fresco`: PR #3 got a deploy preview from it. A push to `main` therefore triggers a
  production Netlify build. That build runs `pnpm build:platform`, which runs
  `scripts/setup-database.ts`, and with it the startup repair, against the production database
  **during the build**. Nothing pulls the GHCR image.
- **The Network fix ships first and on its own.** It is compatible with the running 4.2.0: 4.2.0 reads
  `attributes` and today falls back to an empty network because of `_attributes`. Shipping it now also
  stops new `"empty"` ego IDs being created.
- **No deploy preview may run migrations or the repair against production.** The fork's current
  `netlify.toml` builds previews with `build:platform`, so a preview migrates whatever `DATABASE_URL`
  its context has. The merge brings upstream's `build:preview`, which migrates only a preview's own Neon
  branch. Until then the user confirms in Netlify that `DATABASE_URL` and `DATABASE_URL_UNPOOLED` are
  scoped to the Production context only. That check comes before any PR for this branch is opened.
- **Fail loudly on unreadable stored data, as upstream does:** an unparseable `pipedData` refuses to
  open the interview. It never falls back to "no piped data", because skip logic driven by piped ego
  values would silently take the wrong branch.
- Fresco conventions (project CLAUDE.md):
  - `zod/mini` in `app/` and `lib/`
  - no `as` assertions, no `any`
  - `~/` imports
  - `type`, not `interface`
  - read the environment only through `~/env.js`
- Network conventions (global CLAUDE.md):
  - `herd php`
  - tests via `herd php artisan test` only
  - bug fixes by TDD
  - `pint --dirty`
- Commit messages are a single line, `DEV-23948 …`, with no attribution. Cherry-picks in the monorepo
  keep their original messages (`-x`).
- Every push and PR is confirmed with the user before it happens. All Fresco pushes go to the
  `rivulent` remote. `origin` is upstream's repository and is never pushed to.

## Findings this plan is based on (verified 2026-12-09)

- **Conflicts.** `git merge-tree` of the guard commit against `v4.3.3` (`bd0d22c63`) conflicts in
  **15** files. These are the 13 from the evaluation, plus `docker-compose.prod.yml` and
  `i18n/__tests__/interview-host-locale.test.tsx`, which the guard touched.
  - The guard's markers in `lib/posthog-*.ts`, `queries/appSettings.ts`, `Dockerfile`, `CLAUDE.md` and
    the other two compose files auto-merge intact.
  - `.github/workflows/docker-publish.yml` auto-merges **with upstream's PostHog `secrets:` block added**,
    which must be removed (see "Codaco egress").
- **Upstream has no `vendor/bundle-manifest.json`.** The version 1 step that edited it is gone.
- **Production counts.** Read-only, run through Network's `fresco` connection: Neon `neondb`, pooler
  `ep-rapid-field-ahi8w6bp-pooler.c-3.us-east-1.aws.neon.tech`.

  | Count | Result |
  |---|---|
  | Interviews | 24 (started 2026-04-16 to 2026-12-08) |
  | With `pipedData` or `expiresAt` (Network-created) | 0 |
  | Ego still keyed `_attributes` | 0 |
  | Ego `_uid` = `"empty"` | 0 |
  | `pipedData` not a flat object of scalars | 0 |
  | **`network` is JSON `null`** | **2**: `cmueqagqk000009l7bbt7k4ax`, `cmseyc98f000009jure5d3lt3`. Both started, not finished, not exported. |

  So Network has not created any interviews in this database yet. The ego repair is preventive here,
  and corrective on any deployment where it has. Under 4.3.3 the two null-network rows would refuse to
  open, answer 409 on sync and stop exports. Under 4.2.0 participants already see them as empty.
  Re-run the counts before deploying (Phase 6).
- **Network's ego `_uid` is a cuid** (`generateCuid()`), so unopened Network rows keep a unique ID. Only
  rows opened on 4.2.0 after their network failed to parse got the fallback `"empty"`.
- **No Network-created interviews exist in this database yet.** Network always writes `pipedData` as a
  JSON object, and no row has one.
- **Null networks can't recur after the upgrade.** Both of Fresco's creation paths
  (`createInitialNetwork()`, synthetic generation) write a real network, and 4.3.3's sync route
  validates every write with `NcNetworkSchema`. How the two existing rows got there is unknown.
- **Network's direct writes stay compatible.** Upstream changed neither `schema.prisma` nor the
  migrations between 4.2.0 and 4.3.3. Network writes `Interview` (including `syncRevision`) and
  `Participant` columns directly, and reads `finishTime` / `currentStep`; all are unchanged.
- **Netlify.**
  - **This deployment's build:** Netlify production builds run `build:platform`, which runs
    `setup-database.ts`.
  - **Today's previews:** the fork's previews also run it, so PR #3's preview likely already ran it
    against the context's `DATABASE_URL`. That was harmless: there's no schema difference, and the data
    migrations are idempotent and identical to production's code. But previews are live sites, on
    whatever database they're given.
  - **After the merge:** upstream's `netlify.toml`, `scripts/build-preview.ts` and
    `scripts/netlify-should-build.sh` come in unchanged, so previews stop migrating. Upstream's
    `TURBO_TASKS_AVAILABLE_PARALLELISM=2`, which stops Netlify builds running out of memory, comes too.
  - **Node and pnpm:** the `.nvmrc` and `packageManager` pins are identical in both versions.
- **SSO callback (pre-existing, fork code).** `app/auth/callback/route.ts` redirects to the `redirect`
  query parameter unchecked. `new URL(redirectTo, request.url)` with an absolute URL is an open redirect
  straight after sign-in. It also uses an `as` assertion on the JWT payload. Network never sends
  `redirect`, so restricting it to same-origin paths costs nothing.
- **Two-factor.** Upstream's `REQUIRE_TWO_FACTOR` applies only to password accounts. SSO-created users
  have no password, so the SSO flow is unaffected.

## Architecture

### Repositories touched

| Repo | Path | Branch | Change |
|---|---|---|---|
| network-canvas-monorepo | `/Users/ericping/Development/Rivulent/network-canvas-monorepo` | `rivulent/fresco-4.3.3` (from `6a56e5721`) | the 4 Rivulent package commits, cherry-picked, plus a piped-text test |
| Fresco | `/Users/ericping/Development/Rivulent/Fresco` | `dev-23948-merge-upstream-fresco-4-3-3` (from `dev-23948-block-codaco-analytics`) | tarballs, merge, repair, fixes, i18n |
| Network | `/Users/ericping/Development/Rivulent/network` | `dev-23948-fix-fresco-ego-attributes` | initial-network ego key fix |

### Monorepo cherry-picks (in this order)

1. `4661fb1c9` Update fresco to 4.x: piped text in `ContentItem`, `Prompt`, `ProtocolField`,
   `Information`, `utils/pipedText.ts`. Upstream never touched these files, so it applies cleanly.
2. `1057f1b9b` Record each sociogram node's initial placement. Expected conflicts:
   - `interfaces/Sociogram/Sociogram.tsx`: keep upstream's
     `labelNode = useNodeLabeller(useCachedOutcomes())` line **and** the fork's `useBeforeNext` block.
     Keep `getCodebookForNodeType` only if something still reads it.
   - `store/modules/session.ts` imports: union of upstream's Anonymisation imports
     (`rememberEncryptedWrite`, `isAttributeEncrypted`, `generateSecureAttributes`,
     `PassphraseRequiredError`) and the fork's `getInitialLayoutVariableKey`.

   The `recordInitialLayout` reducer itself does not overlap upstream's encryption rewrite.
3. `33fdd86b2` Stop exporting `substitutePipedText`.
4. `d7297d2d2` Export an edge list for every edge type: `network-exporters` `edgeList.ts`,
   `partitionByType.ts`. Upstream never touched these files.

Then one new commit, `DEV-23948 test piped text substitution`:

- **`packages/interview/src/utils/__tests__/pipedText.test.ts`.** Read `pipedText.ts` first, and cover
  each rule it implements:
  - a known key is substituted
  - each value type it accepts (string, number, boolean, null) renders correctly
  - an unknown key behaves as the implementation intends
  - text with no tokens is unchanged
- **One store test** showing `network.pipedData` survives upstream's rewritten `session.ts` reducers.
  Add a node, update the ego, then assert `pipedData` is still equal.

### Package build: control first, then patched

A plain `pnpm --filter … build` doesn't build workspace dependencies first, and Node 22 isn't the pinned
24.18.0. So:

1. **Control build.** On a detached checkout of `6a56e5721`, under Node 24.18.0:
   - `pnpm install --frozen-lockfile`
   - `pnpm turbo run build --filter=@codaco/interview... --filter=@codaco/network-exporters...`, which
     builds dependencies first
   - `pnpm pack` in each package directory
2. **Compare with upstream's tarballs.** Extract the control tarballs and upstream's
   (`git -C <Fresco> show v4.3.3:vendor/codaco-interview-11.0.0.tgz`, likewise for
   `network-exporters`) into separate scratchpad directories. They must match on:
   - the file list
   - every `package.json` field
   - the `dist` contents, apart from source maps and embedded build stamps

   If anything else differs, stop and report. The build recipe is wrong, and patching on top of it
   would hide that.
3. **Patched build.** Only then, on `rivulent/fresco-4.3.3`: the same turbo build and `pnpm pack`.

### Fresco merge: per-file resolution (15 conflicts)

Merge tag `v4.3.3` (= `origin/main` `bd0d22c63`). Enable `git rerere` first, so a merge redone after
an interrupted session reuses every resolution.

**Packaging**

- `package.json`: take upstream (version `4.3.3`, all dependency bumps) and re-add `"jose": "^6.0.0"`.
- `pnpm-workspace.yaml`: take upstream's six vendored overrides. Repoint `@codaco/interview@>=11.0.0-0`
  and `@codaco/network-exporters@>=4.0.0-0` at the `-rivulent` tarballs, with a one-line
  `# RIVULENT-FORK: …` comment on each. Drop the fork's old 9.1.0 and 3.0.0 lines.
- `vendor/`:
  - delete `codaco-interview-9.1.0.tgz`, `codaco-network-exporters-3.0.0.tgz`, and upstream's
    `codaco-interview-11.0.0.tgz` and `codaco-network-exporters-4.0.0.tgz` (single-file `git rm` each)
  - keep upstream's other four tarballs and `vendor/vitest-config/`
- `pnpm-lock.yaml`: start from upstream's, then `pnpm install` (not frozen) to re-resolve. Never
  hand-merge.
- `Dockerfile`: take upstream's whole file, then make four changes:
  - restore the `node:24-alpine` pin and its comment
  - in the runner stage, replace `cp /tmp/vendor/codaco-interview-11.0.0.tgz …` with the `-rivulent`
    file name
  - keep the fork's `/tmp/vendor` in the final `rm -rf` list
  - keep the guard's `ENV DISABLE_ANALYTICS=true` block in the runner stage

  The fork's `case "$IV" in file:*` block is dropped: upstream now copies vendored tarballs directly.
- `.env.example`: upstream text, plus the fork's SSO block, plus the guard's `DISABLE_ANALYTICS` note.
- `docker-compose.prod.yml`: take upstream's (Garage) file and re-add the guard's
  `DISABLE_ANALYTICS: 'true'` block.
- **All three compose files:** point `image:` at `ghcr.io/rivulent/fresco:latest`, each with a
  `RIVULENT-FORK:` comment. Today they pull upstream's image, which has none of the fork's code.

**Codaco egress**

- **`.github/workflows/docker-publish.yml`** auto-merges with upstream's
  `secrets: posthog_personal_api_key / posthog_project_id` block. Delete that block and its comment, so
  no PostHog credential can ever reach a fork build. Keep the fork's `${{ github.repository_owner }}`
  tags.
- **Dockerfile.** Its BuildKit secret mounts then always arrive empty, so the build emits and uploads
  no source maps. Leave those lines as upstream wrote them, to keep future merges small.

**Reading stored data.** Upstream removed the Prisma result extensions and parses explicitly at read
time.

- `lib/db/index.ts`: take upstream entirely; the extension block and `safeParseField` are gone.
- **New** `lib/db/storedPipedData.ts` follows upstream's `lib/db/storedInterviewSession.ts`.
  - It imports from `zod/mini`.
  - It exports `PipedDataSchema` (a record of string → string | number | boolean | null) and
    `type PipedData`.
  - It exports `parseStoredPipedData(value: unknown)`, which returns the zod `safeParse` result. A
    database `null` is a success carrying `null`, and there is no fallback.
- `schemas/interviews.ts`: delete `PipedDataSchema`, `PipedData` and the `zod` import. Their only reader
  was `lib/db/index.ts`. `mapInterviewPayload.ts` and `applyPipedEgoAttributes.ts` import the type from
  `~/lib/db/storedPipedData` instead.
- `mapInterviewPayload.ts`: take upstream's `MappedInterview` result shape and widen `unreadable` to
  `'session' | 'protocol' | 'pipedData'`.
  - After the session parse, parse `pipedData` and return `{ success: false, unreadable: 'pipedData' }`
    on failure.
  - Apply `applyPipedEgoAttributes` to `stored.data.network`, then inject `pipedData` into the network
    exactly as the fork does today.
- `page.tsx`:
  - Keep upstream's body.
  - Insert the fork's expired redirect after the `finishTime` redirect and **before**
    `mapInterviewPayload`, so a closed interview shows the closed page even when its data is unreadable.
  - Map `unreadable === 'pipedData'` to report context `interview.load.pipedDataUnreadable`, with title
    `unopenableTitle` and message `protocolUnreadable` (generic "could not be loaded" copy, so no new
    string).
  - **Guard:** don't compute `disableAnalytics`, and don't pass it to `InterviewClient`. Drop
    upstream's `getDisableAnalytics` import if nothing else uses it.
- `lib/export/ProtocolRepository.ts`: `codebook: withInitialLayoutVariables(codebook.data)` on top of
  upstream's parsed codebook.

**Sync route** (`sync/route.ts`)

- Add `expiresAt: true` to upstream's `select`.
- Add an `expiredResponse(syncRevision)` helper next to `frozenResponse`. It returns
  `{ success, applied: false, frozen: true, expired: true, syncRevision }`, the shape the fork's client
  handler already reads.
- Order of checks: not found → expired → frozen → unreadable.
- Close the in-flight race the way upstream closes it for freezing:
  - Add an `expiresAt` predicate to the `updateMany` `where` (`null` or later than now).
  - In the no-match branch, re-read `expiresAt` and answer `expiredResponse` when the window closed
    during the write.
- `sync/__tests__/route.test.ts`: keep every upstream test. Port the fork's two expiry tests onto
  upstream's `installInterviewRow` helper, and add one for "expires while the write is in flight".

**Client and dashboard**

- `InterviewClient.tsx`:
  - Keep upstream's imports, `finished` state and the `participantLanguage` / `onLocaleChange` block.
  - Add the fork's `InterviewExpired` import, `expired` state and `handleExpired` above `onSync`, which
    depends on it.
  - The `onFinish` 410 branch calls `handleExpired`.
  - `handleExpired` reads `participantLanguageRef.current` and routes to
    `/interview/expired?language=…` the same way upstream's `onFinish` routes to `/interview/finished`.
  - Render `<InterviewExpired language={participantLanguage} />`.
  - **Guard:** no `disableAnalytics` prop. `<Shell disableAnalytics>` keeps its `RIVULENT-FORK:`
    comment.
- `i18n/__tests__/interview-host-locale.test.tsx`: take upstream's, and remove the `disableAnalytics`
  prop it passes to `InterviewClient`.
- `InterviewsTable.tsx`: the import conflict is formatting only. Union `ColumnDef`, `Row`,
  `RowSelectionState`, `RefreshCw` and `useRouter`.

**Auto-merged but must be re-read**

- `app/api/interviews/[interviewId]/finish/route.ts` (fork's 410 expiry check)
- `actions/interviews.ts` (`refreshInterviews`)
- `ProtocolsTable/Columns.tsx` (fork's Identifier column under `@tanstack/react-table` v9)
- `__tests__/mapInterviewPayload.test.ts` (fork cases must assert on the new `success` result)
- `createInterviewSyncHandler.ts` and its test (`onExpired`)
- `lib/posthog-client.ts`, `lib/posthog-server.ts`, `queries/appSettings.ts`, `CLAUDE.md` (guard
  markers still in place and still guarding)

### Startup network repair (replaces version 1's Prisma migration)

**New `scripts/repair-interview-networks.ts`** exports `repairInterviewNetworks(tx)`. It follows
`scripts/migrate-interview-categoricals.ts`:

- It scans in batches of 200 by `id`, reads the raw `network` JSON and never validates through
  `NcNetworkSchema` first.
- It writes only the rows it changed, and logs one summary line:
  `Network repair: scanned N, fixed null networks X, renamed ego attributes Y, regenerated ego ids Z,
  skipped S.`

Each row gets these rules, in order. Each is idempotent:

1. **`network` is JSON `null`.** Replace it with
   `{ ego: { _uid: randomUUID(), attributes: {} }, nodes: [], edges: [] }`. That's the empty network
   4.2.0 already showed these participants. Nothing was saved, so nothing is lost.
2. **`network` is not an object, or its `ego` is not an object.** Log `Skipping interview <id>` and
   leave the row alone. Don't invent data.
3. **The ego has `_attributes` and no `attributes`** (written by today's Network). Move the value to
   `attributes` when it is a JSON object, otherwise use `{}`. Then delete `_attributes`.
4. **The ego `_uid` is exactly `"empty"`** (the 4.2.0 fallback). Set it to `randomUUID()`. The user
   chose this so exports can be joined. Ego IDs in exports taken before the upgrade won't match.

**Wiring and the follow-up check:**

- **`scripts/setup-database.ts`.** Call `repairInterviewNetworks(tx)` **first** inside the existing
  `prisma.$transaction`, before `migrateProtocolsToCompatibleVersion` and `migrateInterviewCategoricals`.
  The categorical migration skips any network that fails `NcNetworkSchema`, so unrepaired rows would
  also miss it. Mark the call `RIVULENT-FORK:`. A failure rolls back every data migration together, as
  upstream intends.
- **The two production rows.** After the repair, they open as empty interviews. Ask the user whether
  anyone still uses those participant links; if not, deleting them is the researcher's call, not this
  plan's.

### Network fix

- **Cause.** `FrescoInterviewService::buildInitialNetwork()` writes the ego as
  `{ _uid, _attributes: [] }`. `NcNetworkSchema` requires `ego.attributes` to be a record.
- **Fix.** Write `'attributes' => (object) []`. It must be an object, not `[]`: `json_encode([])`
  produces an array, which the schema also rejects.

### Fork bugs surfaced by the baseline (fixed here)

- `lib/db/resetDatabase.ts` doesn't clear the fork's `UsedNonce` table. The existing
  `resetDatabase.test.ts` already fails on this, so the failing test exists before the fix.
- `actions/users.ts` `getUsers()`: knip reports it unused and nothing reads it, so it is deleted.
- `app/auth/callback/route.ts`: honour `redirect` only when it is a same-origin path. It must start with
  a single `/` and not `//` or `/\`; otherwise use `/dashboard`. Replace the `as` cast on the JWT
  payload with a `zod/mini` parse of `{ sub, name?, nonce }`. TDD: a new
  `app/auth/callback/__tests__/route.test.ts` covers:
  - an absolute URL in `redirect` falls back to `/dashboard`
  - a protocol-relative `//host` falls back too
  - a plain path is kept
  - a payload missing `sub` or `nonce` is refused

### Carry-forward record

- `RIVULENT_FORK.md` gains two things:
  - **a deployment section:** Netlify `networks-fresco` builds `main` with `build:platform`, so data
    repairs and migrations run at Netlify build time. Set `DISABLE_ANALYTICS=true` in Netlify's
    environment as the backstop the Dockerfile `ENV` provides for images. Never give previews the
    production `DATABASE_URL`.
  - **an "SSO callback only redirects within Fresco" item** under the customizations.

### Localization (all nine shipped locales: en-GB override, es, de, fr, it, nl, pt-BR, zh-Hans, zh-Hant)

- **Participant page.** `InterviewExpired` follows `InterviewCompleted` exactly:
  - it takes a `language` prop and resolves it with `completionLocale`
  - it renders inside its own `AppI18nProvider` when the language differs from the host's
  - the page is an async `searchParams` reader wrapped in `Suspense`, like `finished/page.tsx`

  Ids: `fresco.participantPages.interviewExpired.title` and
  `fresco.participantPages.interviewExpired.message`.
- **Dashboard** (ids follow each file's existing scheme):
  - `fresco.InterviewsTable.InterviewsTable.refresh` and `.refreshing`
  - `fresco.ProtocolsTable.Columns.identifier`, rendered via `intl.formatMessage`, like `name`
  - `ActivityFeed/messages.ts`: add an `SSOLogin` event-type message and an `'SSO Login'` entry in
    `eventMessages`
  - `ActivityFeed/utils.ts`: give `'SSO Login'` the same badge colour as `'User Login'`
- **Existing:** `fresco.activity.detail.ssoLogin` is already declared but missing from `en.json`. That
  is the baseline catalog failure.
- **Workflow:**
  - `pnpm i18n:extract` regenerates `src/locales/en.json`.
  - Add a translation for each new id to every `src/locales/<tag>.json`. `en-GB` gets an entry only
    where British English differs.
  - `pnpm i18n:stamp` records the English each translation was made from.
  - The guard is `src/locales/__tests__/catalogs.test.ts`. Its `checkFullLocale` requires every locale
    to be complete, so this is what makes full translations mandatory.
  - The translations are written without a native-speaker review; the PR says so.

### Lint (Fresco's oxlint config only runs inside the monorepo)

- **Why an overlay.** Fresco's `.oxlintrc.json` extends monorepo paths, so it can't run in the fork.
- **Set up.** In the monorepo, on a throwaway branch `rivulent/fresco-4.3.3-lint` cut from
  `rivulent/fresco-4.3.3`, copy every Fresco file the fork adds or changes over `apps/fresco/`. List
  them with `git diff --name-only v4.3.3 HEAD` in Fresco, excluding `vendor/`, `pnpm-lock.yaml` and
  `src/locales/`. Commit there.
- **Run.** `pnpm exec oxlint -c apps/fresco/.oxlintrc.json apps/fresco` from the monorepo root.
- **After.** Fix findings in Fresco, not on the throwaway branch. Switch back and
  `git branch -D rivulent/fresco-4.3.3-lint`. No files are deleted by hand.

## Checklist

### Phase 1: Ship the Network fix, then rebuild the patched packages

- [x] **Get the ticket text.** (User confirmed the ticket is already covered by this plan.) Read DEV-23948 in ClickUp and reconcile any scope or deadline with this
  plan. If ClickUp is still unreachable, ask the user to paste it.
- [x] **Network fix (ships now, independently).** (Commit `5963c7a`, pushed to Bitbucket
  `rivulent/network`; the user opens the PR there.) In `/Users/ericping/Development/Rivulent/network`,
  create branch `dev-23948-fix-fresco-ego-attributes` from `main`. TDD:
  - add a test to `tests/Unit/Services/Fresco/FrescoInterviewServiceTest.php` asserting the inserted
    `network` ego has `attributes` encoded as a JSON object (`{}`) and no `_attributes`
  - run `herd php artisan test --filter=FrescoInterviewServiceTest` and confirm it fails on the key
  - fix `buildInitialNetwork()` and correct the class docblock's description of Fresco's network
    handling
  - re-run the test, then `herd php artisan test` in full and `herd php vendor/bin/pint --dirty`
  - commit: `DEV-23948 write fresco ego attributes under the schema key`
  - with the user's confirmation, push and open its PR, noting that it is compatible with the running
    Fresco 4.2.0 and should deploy now
- [x] **Check PR #3.** (2026-12-09: open, no reviews or requested changes.) Confirm the guard PR (https://github.com/rivulent/Fresco/pull/3) is merged, or
  still open with no requested changes. Either way this branch already carries it.
- [x] **Control build.** (2026-12-09: the tag's `.nvmrc` is `v24.21.0`, not 24.18.0, so built on
  24.21.0 with pnpm 11.20.0. File lists, `dist` and source maps are byte-identical to upstream's
  tarballs; the only difference is the key order in interview's `devDependencies`, with the same
  entries.) In `/Users/ericping/Development/Rivulent/network-canvas-monorepo`:
  - `nvm use` (`v24.18.0`)
  - `git switch --detach 6a56e5721`
  - `pnpm install --frozen-lockfile`
  - turbo-build and pack `@codaco/interview` and `@codaco/network-exporters` as in Architecture
  - compare against upstream's tarballs (from `git show v4.3.3:vendor/…` in Fresco), extracted into the
    scratchpad

  Stop and report on any difference beyond source maps and build stamps.
- [x] **Cherry-picks.** (`803046333c`, `4d1b280e32`, `a7d081fad2`, `403fa68cab`; `getCodebookForNodeType`
  dropped, since nothing reads it.) `git switch -c rivulent/fresco-4.3.3`, then `git cherry-pick -x` `4661fb1c9`,
  `1057f1b9b`, `33fdd86b2`, `d7297d2d2` in that order. Resolve `Sociogram.tsx` and the `session.ts`
  imports as in Architecture.
- [x] **Package tests.** (18 upstream tests failed because `useSubstitutePipedText` needed a Redux
  provider with a session. Fixed in `b3dceabc94`: it reads the store from context and substitutes
  nothing without one. interview 2225 passed, network-exporters 114 passed, both typecheck clean.) Run `typecheck` and `test` for `@codaco/interview` and
  `@codaco/network-exporters` (`pnpm --filter`). This includes the fork's `initialLayout`,
  `recordInitialLayout`, `edgeList` and `partitionByType` tests. Fix any fallout from upstream's
  `session.ts` rewrite as an extra commit.
- [x] **Piped-text tests.** (13 hook tests, including no provider, no session and live updates, plus
  one real-store test through `addNode` and `updateEgo`; all green.) Write the piped-text and `pipedData`-survives-reducers tests from
  Architecture, run them, and commit: `DEV-23948 test piped text substitution`.
- [x] **Patched build.** (Built from `rivulent/fresco-4.3.3` with the piped-text test commit on top.) Turbo-build and pack both packages.
  - Confirm each tarball's `package.json` says `11.0.0` / `4.0.0` with no `workspace:` specifiers.
  - Grep the packed `dist` for `withInitialLayoutVariables` and the piped-text substitution.
  - Copy them into Fresco as `vendor/codaco-interview-11.0.0-rivulent.tgz` and
    `vendor/codaco-network-exporters-4.0.0-rivulent.tgz`.
- [x] **Commit the tarballs.** In Fresco, on `dev-23948-merge-upstream-fresco-4-3-3`, commit only the two
  new tarballs: `DEV-23948 add rivulent builds of interview 11.0.0 and network-exporters 4.0.0`.

### Phase 2: Merge upstream v4.3.3 (one merge commit; nothing is committed until the last step)

- [x] **Start the merge.** (PR #3 still open, so no `rivulent/main` merge. The 15 conflicts match
  Findings exactly.)
  - If PR #3 has merged, first `git merge rivulent/main` into this branch; there is no content change.
  - Run `git config rerere.enabled true` and `git fetch origin --tags`.
  - Run `git merge --no-ff --no-commit v4.3.3`.
  - Confirm the conflict set is the 15 files in Findings; stop and report if it differs.
- [x] **Packaging and egress.** Resolve as in Architecture:
  - `package.json`, `pnpm-workspace.yaml`, `.env.example`
  - `Dockerfile`, including the guard's `ENV`
  - `docker-compose.prod.yml` (Garage plus the guard), and the `image:` repoint in all three compose
    files
  - the `vendor/` deletions
  - remove the PostHog `secrets:` block from `docker-publish.yml`
- [x] **Stored-data reading.** Resolve as in Architecture:
  - `lib/db/index.ts` (take upstream)
  - create `lib/db/storedPipedData.ts`
  - strip `PipedDataSchema` from `schemas/interviews.ts` and repoint the `PipedData` type imports
  - `mapInterviewPayload.ts` with the `'pipedData'` unreadable variant
  - `page.tsx`: expired redirect placement, `pipedData` error mapping, no `disableAnalytics`
  - `lib/export/ProtocolRepository.ts`
- [x] **Sync route.** Resolve `sync/route.ts`:
  - `expiresAt` in the select
  - an `expiredResponse` helper
  - check order not-found → expired → frozen → unreadable
  - `expiresAt` predicate in `updateMany`
  - expired detection in the no-match branch
- [x] **Sync route tests.** (The row stand-in now applies the `expiresAt` predicate, so the expiry
  tests exercise the real `where` clause.) Resolve `sync/__tests__/route.test.ts`:
  - keep all upstream tests
  - port the fork's expiry tests to `installInterviewRow`
  - add the in-flight-expiry test
- [x] **Client files.** (`<InterviewExpired />` renders without a `language` prop until Phase 4 adds
  it; `handleExpired` already routes with `?language=`. The fork's `ColumnDef` import was dropped,
  because upstream switched to `DataTableColumnDef`.) Resolve:
  - `InterviewClient.tsx`: expired state plus upstream's participant-language state; `handleExpired`
    routes with `?language=`; keep the guard
  - `interview-host-locale.test.tsx`: drop the prop
  - `InterviewsTable.tsx`: imports
- [x] **Re-read the auto-merged files.** (Every guard layer still returns or throws before a client is
  built. SSO, 30-minute session, expiry, Identifier and Refresh all intact.) Go through each one in
  Architecture's list:
  - update `__tests__/mapInterviewPayload.test.ts` to the `success` result shape
  - add cases for `pipedData` refusing to open, and for a `null` column opening without piped data
  - run `git grep -n "RIVULENT-FORK"` and confirm every marker listed in `RIVULENT_FORK.md` is present
- [x] **Lockfile and commit.** (Resolves only to the `-rivulent` tarballs. Re-resolving their subtrees
  moved some transitive patch versions, a few downward, all within range. Scoped vitest: 115/116; the
  one failure is the known `UsedNonce` baseline, which Phase 3 fixes. One upstream sync test pinned
  the exact `updateMany` `where`, so it gained the `expiresAt` predicate. Upstream's root
  `bundle-manifest.json`, which nothing reads, now names the `-rivulent` tarballs; record it in
  `RIVULENT_FORK.md` in Phase 3.)
  - Run `pnpm install` to regenerate `pnpm-lock.yaml`.
  - Confirm the lockfile resolves `@codaco/interview` and `@codaco/network-exporters` only to the
    `-rivulent` tarballs, with no 9.1.0, 3.0.0, or upstream 11.0.0/4.0.0 entries.
  - Run `vitest` on `app/(interview)`, `app/api/interviews`, `lib/export`, `lib/db`, `lib/rivulent`.
  - `git commit` the merge: `DEV-23948 merge upstream fresco v4.3.3`.

### Phase 3: Network repair and fork bug fixes

- [x] **Startup network repair, by TDD.** (Writes the stored JSON with only the ego changed, never
  the schema-parsed output, because `NcNetworkSchema` strips unknown keys. 21 tests, all green.)
  - **Tests first.** Write `scripts/__tests__/repair-interview-networks.test.ts`, modelled on
    `migrate-interview-categoricals.test.ts` with a mocked transaction client. It covers:
    - a null network becomes a parseable empty network with a fresh ego ID
    - `_attributes` moves to `attributes`, and only an object value is carried
    - `_uid: "empty"` gets a fresh ID
    - a row needing nothing is not written
    - a second run changes nothing
    - an unrecognizable row is skipped and logged
    - every repaired network passes `NcNetworkSchema`
    - the summary line's counts are right
  - **Watch it fail.** Run it and confirm it fails because the module is missing.
  - **Implement.** Write `scripts/repair-interview-networks.ts` as in Architecture, wire it first into
    `scripts/setup-database.ts`, and re-run until green. **Never run the script or `setup-database.ts`
    against a database.**
  - **Commit:** `DEV-23948 repair interview networks at startup`.
- [x] **SSO callback redirect and payload, by TDD.** (jose resolves to its Web API build under jsdom,
  so the tests mock `jwtVerify` and cover the route's handling of the verified payload. `/\host` is
  refused too.) Write the callback tests from Architecture → Fork
  bugs, confirm the absolute-URL case fails, then fix the route. Commit:
  `DEV-23948 keep sso redirects within fresco`.
- [x] **Carry-forward record.** (Also records the `-rivulent` tarball naming, the
  `bundle-manifest.json` repoint, and the startup repair.) Update `RIVULENT_FORK.md` as in Architecture → Carry-forward record.
  Commit: `DEV-23948 record netlify deployment in fork notes`.
- [x] **Reset fix and dead code.** (The dashboard's `getUsers` is the one in `queries/users.ts`, and
  it stays.) In Fresco:
  - confirm the existing `resetDatabase.test.ts` failure first
  - add `prisma.usedNonce.deleteMany()` to `lib/db/resetDatabase.ts` and the matching mock in
    `lib/db/__tests__/resetDatabase.test.ts`
  - delete the reader-less `getUsers()` from `actions/users.ts`
  - commit: `DEV-23948 clear used nonces on reset and drop unused getUsers`

### Phase 4: Localization

- [x] **Participant page.** (`InterviewClient` now renders it in `Suspense` with the participant's
  language, as it does `InterviewCompleted`.) Localize `InterviewExpired.tsx` and `app/(interview)/interview/expired/page.tsx`
  following `InterviewCompleted` and `finished/page.tsx`: a `language` prop, `completionLocale`, a nested
  `AppI18nProvider`, and a `searchParams` reader in `Suspense`.
- [x] **Dashboard strings.** (`fresco.activity.detail.ssoLogin` was already declared in
  `i18n/activityDetails.ts`; only its catalog entries are missing.) Localize:
  - the Refresh / Refreshing labels in `InterviewsTable.tsx`
  - the Identifier header in `ProtocolsTable/Columns.tsx`
  - the `'SSO Login'` event-type message and `eventMessages` entry in `ActivityFeed/messages.ts`
  - the badge colour in `ActivityFeed/utils.ts`
- [x] **Translations.** (7 ids, `detail.ssoLogin` included, into each of the 8 non-English
  locales; en-GB needed none. Stamp: 7 newly recorded per locale. Catalog and i18n tests 104/104.)
  - Run `pnpm i18n:extract`.
  - Add translations for every new id, plus `fresco.activity.detail.ssoLogin`, to `es`, `de`, `fr`,
    `it`, `nl`, `pt-BR`, `zh-Hans` and `zh-Hant`.
  - Add `en-GB` entries only where the spelling differs. Keep ICU arguments (`{username}`) intact.
  - Run `pnpm i18n:stamp` and read its report.
  - Run the `src/locales` and `i18n/__tests__` tests.
  - Commit: `DEV-23948 translate fork strings into every shipped locale`.

### Phase 5: Verification

- [x] **Fresco checks.** (Typecheck errors in three fork files after the merge: the stored codebook is now raw JSON, so `applyPipedEgoAttributes` types it from `@codaco/protocol-validation`, plus two test fixes. The only unit failure was upstream's publisher-secrets assertion, now inverted for the fork.)
  - Run `pnpm typecheck`; resolve every error. Delete a stale `tsconfig.tsbuildinfo` before trusting a
    confusing result.
  - Run the full units project; it must pass with zero failures, including both baseline failures.
- [x] **Lint overlay.** (No errors. The monorepo pre-commit hook reformatted 8 fork files, brought back here. The only fork-owned warning was the non-exhaustive switch in `applyPipedEgoAttributes`; the other 10 warnings in fork-touched files are on upstream lines.) Run it as in Architecture → Lint, and fix every finding in Fresco. Commit any
  fixes: `DEV-23948 fix lint findings in fork code`.
- [x] **knip.** (Fork finding fixed: `PipedDataSchema` no longer exported. Left for the PR: six `vendor/vitest-config` files, `CreateInterviewErrorType`, and six config hints from upstream's unchanged `knip.config.ts`.) Run `pnpm knip` and resolve every finding the fork owns. Leave findings that are
  upstream's own (`vendor/vitest-config` files, `CreateInterviewErrorType`) and list them in the PR.
- [x] **Codaco egress review** (2026-12-09: the upstream diff adds no new host or raw `fetch`, only the local Garage container. New captures go through the guarded `posthog-server` and `posthog-client`. The publisher passes no PostHog secrets. Of the `@codaco/*` packages only `interview` reports, and it gets `disableAnalytics`; `shared-consts` only exports the key and host. The guard tests pass, 17 of 17.) (the `RIVULENT_FORK.md` checklist):
  - grep the `v4.2.0..v4.3.3` upstream diff for outbound paths
  - confirm `docker-publish.yml` carries no PostHog secrets
  - run `SKIP_ENV_VALIDATION=true pnpm vitest run --project units noCodacoAnalytics`
- [x] **Retire Docker (version 4: nobody runs it).** (The six files are byte-identical to `v4.3.3` and carry no markers. Typecheck is clean; units 884/884.)
  - **Restore upstream's files.** Run
    `git checkout v4.3.3 -- Dockerfile docker-compose.prod.yml docker-compose.external-s3.yml docker-compose.uploadthing.yml .github/workflows/docker-publish.yml __tests__/sourceMapUpload.test.ts`.
    Confirm `git diff --stat v4.3.3 HEAD -- <those six>` is empty, and
    `git grep -n "RIVULENT-FORK" -- Dockerfile 'docker-compose.*' .github` finds nothing.
  - **Leave the packages alone.** The `-rivulent` tarballs and the `pnpm-workspace.yaml` overrides stay:
    Netlify installs through them. Upstream's Dockerfile naming upstream's tarball no longer matters.
  - **Update `RIVULENT_FORK.md`:**
    - In the guard table, replace the Image and Compose rows with one **Netlify environment** row:
      `DISABLE_ANALYTICS=true` in the `networks-fresco` Production environment, a backstop that also
      locks the Settings → Privacy switch read-only.
    - Rewrite merge-checklist item 4: builds upload source maps whenever `POSTHOG_PERSONAL_API_KEY` and
      `POSTHOG_PROJECT_ID` are set, so never set them on the Netlify site or as GitHub secrets on
      the fork.
    - Remove the "Docker image" customization and the "`Dockerfile` copies the `-rivulent` tarball"
      bullet.
    - In Deployment, drop the "Docker hosts" bullet and the Dockerfile reference in the analytics
      backstop. Add a "Docker is retired" bullet: the Docker files are kept byte-identical to
      upstream, so resolve any conflict in them by taking upstream's; the publish workflow is disabled
      in GitHub; if it is ever re-enabled, first make sure no PostHog secret exists.
  - **Check.** Run `pnpm typecheck` and the full units project, including upstream's restored
    `sourceMapUpload` test and `noCodacoAnalytics`.
  - **Commit:** `DEV-23948 retire docker artifacts in favour of netlify`.
- [x] **Disable the image publish workflow.** (2026-12-09: `disabled_manually`.) This is outward-facing, so confirm with the user first.
  Run `gh workflow disable docker-publish.yml --repo rivulent/Fresco`. It should happen before PR #3 or
  this PR merges; otherwise each merge spends a 20-minute build publishing an image nobody uses.
- [x] **Production build check.** (The first run stopped on Next.js 16.4.2's security advisories after
  compiling. Next was pinned to `~16.4.6`, fixed in 16.4.5; the build then passed, and so did typecheck
  and units 884/884.) Netlify previews won't build once the database variables are scoped
  to Production (`netlify-should-build.sh` skips them), so the build is checked locally. Ask the user
  before running `SKIP_ENV_VALIDATION=true pnpm build:branch-preview` (`prisma generate` and
  `next build`, with no database), because the global rules forbid build commands without approval.
  Run it only with their go-ahead, or have them run it and paste the result. It must finish without
  errors.
- [x] **Preview safety gate.** (2026-12-15: both variables have values in all five deploy contexts.
  The user waived the gate because the site is pre-launch and its data is test data. This branch's own
  `build:preview` never migrates a database a preview doesn't own. Scoping the variables before launch
  is recorded in `RIVULENT_FORK.md` → Deployment.) Before anything for this branch is pushed, the user
  confirms in Netlify (`networks-fresco` → Environment variables) that `DATABASE_URL` and
  `DATABASE_URL_UNPOOLED` are scoped to Production only. If they aren't, stop: this PR's preview would
  serve 4.3.3 against production data on a public URL.
- [ ] **Pushes and PRs.** Each needs the user's confirmation:
  - push monorepo branch `rivulent/fresco-4.3.3` to its `origin` (`rivulent/network-canvas-monorepo`)
  - push the Fresco branch to `rivulent` and open a PR into `rivulent/main` with
    `--repo rivulent/Fresco`

  The PR description states that the Network fix must already be deployed, and links the runbook below.
  Do not merge it; the runbook does.

### Phase 6: Release runbook (the user runs these; the agent prepares and checks)

- [ ] **Before.**
  - Confirm the Network fix PR is merged and deployed. Confirm the newest Network-created Fresco
    interview has `attributes` and no `_attributes` (a key-presence count, read-only).
  - Confirm Netlify `networks-fresco` deploys production from `rivulent/main`.
  - Set `DISABLE_ANALYTICS=true` in Netlify's Production environment.
  - Take a Neon branch or snapshot of `neondb` as the rollback point.
  - Re-run the read-only counts (agent, with the user's go-ahead) and record them here.
- [ ] **Deploy Fresco.** Merge the Fresco PR. Netlify's production build runs `setup-database.ts`
  before `next build`. In the **Netlify deploy log**, check for:
  - the `Network repair:` summary line
  - the `Categorical migration:` line
  - any `Skipping interview` warning, which needs investigating

  If `next build` then fails, the site keeps serving 4.2.0 on repaired data, which 4.2.0 reads.
- [ ] **After.**
  - Re-run the counts. Ego `_attributes`, `_uid = "empty"` and null networks must all be 0.
  - Open one existing interview and one Network-created interview.
  - Run a CSV export.
  - Sign in through SSO from Network.
  - In browser dev tools, confirm no request goes to `ph-relay.networkcanvas.com` or `*.posthog.com`.
- [ ] **Rollback, if needed.** Use Netlify "Publish deploy" on the last 4.2.0 production deploy.
  Repaired rows are still readable by 4.2.0, and the schema didn't change. Restore the Neon branch only if data is wrong, never
  routinely.

### Phase 7: Punch List

> Manual testing feedback and fine-tuning. Items added during QA review.

## Test Strategy

**Automated: monorepo (package-scoped)**

- `@codaco/interview`:
  - the fork's `initialLayout` and `recordInitialLayout` unit tests
  - the new `pipedText` tests and the `pipedData`-survives-reducers test
  - upstream's whole `units` project; the rewritten `session.ts` reducer is the risk
- `@codaco/network-exporters`: `edgeList` and `partitionByType` (an edge type with no edges still
  produces a file).
- Control-build comparison against upstream's tarballs (Phase 1).

**Automated: Fresco (units project)**

- `repairInterviewNetworks`, covering:
  - a null network
  - `_attributes`
  - the `"empty"` ego ID
  - no-op rows
  - idempotence
  - skipped rows
  - schema validity
  - the summary counts
- `mapInterviewPayload`:
  - piped values are injected into `network.pipedData`
  - piped ego attributes match codebook variables
  - a `null` column opens with no piped data
  - an unparseable `pipedData` returns `{ success: false, unreadable: 'pipedData' }`
  - upstream's session and protocol unreadable cases still pass
- `sync/route`:
  - an expired window declines with `expired: true` whether or not freezing is on
  - a future `expiresAt` accepts writes
  - expiry during an in-flight write is declined, not applied
  - all upstream race, revision, freeze and unreadable tests pass unchanged
- `finish/route`: 410 once expired; upstream tests still pass.
- `createInterviewSyncHandler`: an `expired` response calls `onExpired`.
- Exports: `initialLayoutExport` and `emptyEdgeListExport` run against the rebuilt network-exporters.
- `resetDatabase`: every Prisma model, `UsedNonce` included, is cleared.
- `noCodacoAnalytics` (both files): nothing can report to Codaco.
- `auth/callback`: absolute and protocol-relative `redirect` values fall back to `/dashboard`, a path
  is kept, and a payload without `sub` or `nonce` is refused.
- Catalog guards: freshness against extraction, completeness for every locale, and source stamps.

**Automated: Network**

- `FrescoInterviewServiceTest`: the inserted ego JSON has `attributes: {}` and no `_attributes`. The
  existing piped-data and expiry tests are unchanged.

**Manual QA (the user, against a local `pnpm dev` instance with its own throwaway Postgres, not run by the agent)**

1. A fresh setup-wizard deployment on the new image starts, and its log shows the `Network repair:`
   line.
2. Before starting the stack, seed its database with three rows:
   - a legacy `_attributes` ego
   - an ego with `_uid: "empty"`
   - a `null` network

   After startup, all three open, and the two ego IDs are unique.
3. Piped text substitutes in a prompt, a form label and an information screen. A piped ego attribute
   drives skip logic.
4. An expired interview shows the closed page; a participant mid-interview is moved to it on their next
   change. Both appear in the chosen participant language.
5. A sociogram export carries the `_initial` columns. An edge type with no edges still exports a file.
6. SSO sign-in works, and its activity row and badge render translated.
7. Refresh and Identifier render in a non-English locale.
8. With dev tools open across the dashboard and an interview, nothing goes to
   `ph-relay.networkcanvas.com` or `*.posthog.com`, and Settings → Privacy shows analytics disabled and
   read-only.

## Risks

| Risk | Likelihood | Impact | Mitigation in this plan |
|---|---|---|---|
| Rebuilt packages differ from upstream's build | ~30% before the control build; ~5% after | Medium | Control build and diff on Node 24.18.0 before patching |
| Merge goes live before Network is fixed | Low now | Medium (new Network rows refuse to open until the next build repairs them) | Network fix ships first, on its own, in Phase 1 |
| A deploy preview migrates or serves production data | Unknown until checked; the fork's previews run `build:platform` | High | Preview safety gate before any push; upstream's `build:preview` arrives with the merge |
| Open redirect after SSO sign-in (pre-existing) | Low exploitability | Medium | Same-origin redirect fix by TDD in Phase 3 |
| Residual bug in the hand-resolved sync and data-reading code | ~15% | High (participant data path) | Upstream's tests kept plus fork tests; manual QA 2 and 4 |
| Typecheck fallout from the majors (fresco-ui 8, interview 11, tanstack v9) | ~50% some, under an hour | Low | Phase 5 |
| Lint violations in fork code | ~40% | Low | Lint overlay |
| Piped text regresses silently | ~10% | High | New package tests and manual QA 3 |
| A new upstream outbound path to Codaco | Low | Critical by policy | Guard at the client constructors, egress review, guard tests |
| Translation quality | Low | Low | Flagged in the PR for review |
| Rolling back to 4.2.0 | Low | Low | Repaired rows readable by 4.2.0, no schema change, Neon snapshot |

Effort: about 2–2.5 working days, plus the user's release window.

## Revision Log

| Version | Date | Summary |
|---------|------|---------|
| 1 | 2026-12-04 | Initial blueprint |
| 4 | 2026-12-09 | The user confirmed nobody uses Docker. The changes: <ul><li>The Docker build check is replaced by a "Retire Docker" step: the Docker files and the source-map test go back to upstream's exact versions, and the Docker items leave `RIVULENT_FORK.md`.</li><li>A step to disable the GHCR publish workflow is added.</li><li>A local production `next build` replaces the image build as the build check.</li><li>The MinIO, Docker-host and image-rollback items are removed.</li></ul> |
| 3 | 2026-12-09 | Second fresh review. The changes: <ul><li>Deployment is Netlify (`networks-fresco`), which runs the repair at build time. The runbook, rollback and analytics backstop are rewritten for it.</li><li>A preview-safety gate is added, because the fork's previews run `build:platform`.</li><li>The Network fix moves to Phase 1 as an independent, 4.2.0-compatible release.</li><li>An SSO callback open-redirect fix and a `RIVULENT_FORK.md` Netlify section are added.</li><li>Network's direct DB writes are verified compatible (no upstream schema changes); 2FA is verified not to affect SSO.</li><li>Null networks are verified unable to recur.</li></ul> |
| 2 | 2026-12-09 | Fresh review. The changes: <ul><li>The data-only Prisma migration (which the migrate-diff gate would never run) is replaced by a startup repair that also fixes null networks and regenerates `"empty"` ego IDs.</li><li>The no-data-to-Codaco guard is added, landed first in PR #3, with its own merge resolutions.</li><li>15 verified conflicts, plus the compose and PostHog-secrets resolutions.</li><li>The `bundle-manifest.json` step is dropped.</li><li>A control build on Node 24.18.0, piped-text tests, a lint overlay and `git rerere` are added.</li><li>Production counts are recorded.</li><li>Auto-pull deploy order, a release runbook and a risk register are added.</li></ul> |

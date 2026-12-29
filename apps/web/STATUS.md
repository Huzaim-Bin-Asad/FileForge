# FileForge status

The working product is the Next.js app in `apps/web`. This file is the phase record the code comments call "the Phase 4 report." Deployment steps live in [DEPLOYMENT.md](./DEPLOYMENT.md).

**Current phase: Phase 4 is built, and its leftovers are still open.** There is no Phase 5 in the repo. The next real product gap after those leftovers is billing.

The repo only numbers Phase 3 and Phase 4. Everything before that shipped without a phase label.

## Where the work sits

| Phase | What it is | State |
| --- | --- | --- |
| Unlabeled foundation | In-app converter, accounts, history, collections, dashboard, API keys | Shipped in `apps/web` |
| Phase 3 | Private Vercel Blob for conversion files, with a Postgres `bytea` fallback when Blob is unset | Shipped |
| Phase 4 | `POST /api/v1/convert` is asynchronous via Vercel Queues | Shipped in code; two recovery jobs are not scheduled; billing is still missing |

## Phase 3 — Blob storage

Conversion input and output are stored in a private Vercel Blob store when `BLOB_READ_WRITE_TOKEN` is set (`lib/blobStorage.ts`). Pathnames are persisted, never public URLs. Downloads go through the authenticated route.

Without the token (typical local dev), new conversions fall back to the legacy Postgres `bytea` column. A missing token logs one warning.

`findOrphanedBlobs` / `cleanupOrphanedBlobs` in `lib/conversionStorage.ts` can find Blob objects no row references. Nothing calls them on a schedule. `cleanupOrphanedBlobs` defaults to a dry run; deletion requires `dryRun: false`.

## Phase 4 — asynchronous API conversions

`POST /api/v1/convert` validates the API key, stores the upload in Blob, inserts a `jobs` row, publishes to the `conversion-jobs` topic, and returns. It does not convert inline.

`app/api/queues/process-conversion/route.ts` is a private Vercel Queues consumer (`queue/v2beta` in `vercel.json`). It calls `processJob` in `lib/jobProcessor.ts`, which claims the row, converts, stores the result, records usage, and deletes the job-input Blob.

The signed-in web converter, `POST /api/convert`, is still synchronous on purpose. Its ceiling is 60 seconds (`vercel.json`). Moving that route onto the queue was explicitly left alone.

### Contract details already in code

- Async jobs have no `bytea` fallback. If Blob is not configured, `POST /api/v1/convert` returns **503**.
- Upload cap is 4 MB (`lib/uploadLimits.ts`), under Vercel's 4.5 MB request-body limit.
- The consumer's `maxDuration` is **300 seconds**, the Hobby ceiling. There is no measured per-converter timing table in the repo. Every pair runs in-process (pdf-lib, mammoth, exceljs, pptxgenjs, jszip, and the EPUB handlers). A file that cannot finish inside 300 seconds needs a higher plan limit, a smaller file, or both. The synchronous web route still dies at 60 seconds.
- A failed attempt is retryable until `MAX_DELIVERY_ATTEMPTS` (8). The queue retries with exponential backoff, capped at 300 seconds. The final attempt marks the job failed.
- Queue publish idempotency is the job id. A later reclaim uses a distinct key (`jobId:reason`) so Vercel Queues does not drop it as a duplicate of the original message.
- Usage rows are idempotent on `(job_id, type)`.

### Recovery that exists and is not scheduled

`vercel.json` has a queue trigger and no cron.

| Helper | File | What it does | What's missing |
| --- | --- | --- | --- |
| `reclaimStaleJobs` | `lib/jobProcessor.ts` | Re-enqueues jobs stuck `processing` past `STALE_PROCESSING_MS` (10 minutes) | No cron calls it. Ordinary queue redelivery already covers crashes and timeouts. This is only for a message that stops being delivered at all. |
| `cleanupOrphanedBlobs` | `lib/conversionStorage.ts` | Deletes Blob objects no `conversions` or `jobs` row references | No cron calls it. Default is a dry run. |

Scheduling either one is a product decision (how often, dry run vs delete, Hobby cron limits). The functions are safe to call more than once: the processor's atomic claim ignores a reclaim that is not actually stuck, and the sweep skips objects newer than an hour.

## Incomplete work

These are open. They are not bugs in the Phase 4 path itself.

1. **Stale-job reclaim is not on a schedule.** `reclaimStaleJobs` is unused outside its own file.
2. **Orphan Blob sweep is not on a schedule.** `cleanupOrphanedBlobs` is unused outside its own file.
3. **No billing processor.** Profile → Usage & Billing shows a Pro plan at $20/mo. `UpgradeButton` only toasts "Billing isn't live yet." Usage is metered (`lib/usage.ts`); the "billing period" is the calendar month.
4. **No webhooks.** Job status is poll-only (`GET /api/v1/jobs/:id`). The site no longer advertises them.
5. **No caller-supplied idempotency key on `POST /api/v1/convert`.** Idempotency today is internal (queue message key, usage-event unique index), not an `Idempotency-Key` header. The site no longer advertises one.
6. **Email and rate limits degrade quietly when unset.** Without SMTP, mail is logged (and thrown only in production — see `lib/email.ts`). Without Upstash, `checkRateLimit` skips the limit. Guesses at 2FA codes, settings passwords and emailed codes are also limited per account in Postgres (`lib/auth/attempts.ts`), which is always on; the first login step (email and password) is not. Both are called out in DEPLOYMENT.md.

## Dashboard crash fixed with this file

`/dashboard` (any signed-in app page) was dying in `<Toaster />`:

- `getServerSnapshot` in `lib/toast.ts` returned a new `[]` on every call. `useSyncExternalStore` treats that as a changed store and re-renders forever.
- `Toaster` also calls `setState` during render when the snapshot identity changes, which turned the warning into "Too many re-renders."

The empty list is now one cached array, the same pattern as `lib/convert/attemptsStore.ts`.

The root layout's raw `<script>` for the saved theme was also in the React tree, so the client logged "Encountered a script tag while rendering React component" and would not run it on client renders. That boot script is now `next/script` with `strategy="beforeInteractive"`, which Next injects into the initial HTML before hydration.

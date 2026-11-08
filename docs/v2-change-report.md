# v2 source change report

Source changes implement the site-key fixes API and `@rankmerabbit/next@2.0.0`.
No builds, installs, tests, formatters, commits, pushes or publications were run.
Only read-only inspection and file patches were used. Tracked-file `git diff
--check` completed without whitespace errors; it is not a compiler or test run.

## Dofollo-npm — 27 files

| Files | Change |
| --- | --- |
| `package.json` | New package name/version, htmlparser2 runtime dependency, Vitest development dependency, Pages subpath/build entry and test script; no scripts executed |
| `tsconfig.json` | DOM iterable types for shared URL normalization |
| `src/client.ts` | New API host/header/env fallbacks; bare/enveloped payloads; tagged fetch cache; normalized page filtering; no read confirmations; process-wide confirmation dedupe/batching; one heartbeat per process/site/key |
| `src/normalise.ts` | Shared page identity, safe destinations, next/image unwrapping, exact image match before filename fallback |
| `src/utils.ts` | htmlparser2 DOM edits for H1, alt, internal/broken/external links; context selection, inline range preservation, excluded elements, applied-only callbacks and debug reasons |
| `src/rankmerabbit.tsx` | Factory API, full metadata merge, page-scoped JSON-LD/layout helper, server image wrapper, cached redirects and Pages data helper |
| `src/revalidate.ts` | Raw-body HMAC/timestamp verification and tagged/path revalidation route |
| `src/pages.tsx` | Synchronous Pages Router metadata renderer |
| `src/middleware.ts` | Cached-map redirects only, no fetching/confirmation; deprecated wrappers retained |
| `src/types.ts` | External-link and optional metadata buckets; compatibility types/deprecation guidance |
| `src/index.ts` | New factory, revalidation and Pages exports alongside all original exports |
| `src/components/DofolloFixes.tsx` | Deprecated wrapper over page-scoped HTML application |
| `src/components/DofolloHead.tsx` | Deprecated title/metadata wrappers; full merge when supported and emitted-only confirmations |
| `src/components/DofolloSchema.tsx` | Missing page path fails open; escaped JSON-LD and emitted-record confirmations |
| `tests/connector.test.ts` | Normalization, metadata, H1/alt/link/broken/external HTML, next/image, inline anchors, schema scoping, batching/dedupe, heartbeat, signature and revalidation specifications |
| `tests/middleware.test.ts` | Cached redirect and no-network middleware specifications |
| `compat/dofollo-nextjs/package.json` | Separately publishable deprecated alias manifest depending on v2 |
| `compat/dofollo-nextjs/index.cjs` | CommonJS re-export |
| `compat/dofollo-nextjs/index.mjs` | ESM re-export |
| `compat/dofollo-nextjs/index.d.ts` | Type re-export |
| `compat/dofollo-nextjs/middleware.cjs` | CommonJS middleware re-export |
| `compat/dofollo-nextjs/middleware.mjs` | ESM middleware re-export |
| `compat/dofollo-nextjs/middleware.d.ts` | Middleware type re-export |
| `compat/dofollo-nextjs/README.md` | Alias release/deprecation instructions |
| `README.md` | New API, App Router, env/auth, webhooks, middleware matcher and migration examples |
| `docs/nextjs-integration.md` | Dynamic layouts, Payload Lexical, images, Pages Router, signing and release details |
| `docs/v2-change-report.md` | This report |

## Dofollosaas — 23 files

| Files | Change |
| --- | --- |
| `internal/api/middleware.go` | `SiteKeyAuth`, legacy/canonical headers and all site-key fields, key-scoped lookup, preserved legacy plugin telemetry; unrelated plugin middleware retained |
| `internal/api/site_key_auth_test.go` | Key/header/route/site-ID matrix, precedence and WordPress polling contract |
| `internal/api/connector_client_handlers_test.go` | WordPress confirmation and actual Shopify/Wix/Webflow internal-callback handler auth contracts |
| `internal/api/connector_notifications.go` | Wake projection observer after successful site writes; no platform routing or lifecycle transition |
| `internal/api/connector_notifications_test.go` | Successful write signals, canonical identity and failed/read request exclusion |
| `internal/routes/routes.go` | All fixes routes protected; heartbeat/webhook routes use site-key auth; mutation wakeups mounted; unrelated developer auth retained |
| `internal/services/site_service.go` | Credential-scoped lookup accepts Mongo ID/site ID/domain and disambiguates shared domains |
| `internal/services/fix_url_normalization.go` | Shared read-side public URL identity for path filtering and webhook snapshots |
| `internal/services/public_fixes_service.go` | Confirmation IDs, indexed child IDs, applied-schema retention, corrected external-link BSON projections |
| `internal/services/public_bulk_fix_service.go` | External-link renderer confirmation/source marker without changing published lifecycle state |
| `internal/handlers/public_fixes_handler.go` | Normalized optional path filtering and stable ETag/304 handling, injectable read contract |
| `internal/handlers/connector_fixes_handler_test.go` | Handler path filter and conditional response specifications |
| `internal/handlers/public_developer_handler.go` | Existing webhook registration accepts signing secret; new bounded heartbeat payload stored |
| `internal/handlers/sites.go` | Connector package/version/framework and heartbeat metadata in site detail responses |
| `internal/models/site.go` | Hidden public webhook signing secret plus connector metadata fields |
| `internal/services/connector_webhooks.go` | Immediate wakeups plus two-second reconciliation, durable snapshots/leases/backoff/logs, HMAC signatures, DNS-pinned public-IP delivery |
| `internal/services/connector_webhooks_test.go` | Signing, changed/reverted paths and URL identity specifications |
| `cmd/server/main.go` | Start connector worker with other background workers |
| `docs/nextjs-connector.md` | Auth/client audit, notification/signature contract, storage, heartbeat/console behavior and limitations |
| `docs/backend-architecture.md` | Connector architecture/navigation |
| `docs/platform-publishing.md` | Connector notification boundary and preserved platform callbacks |
| `AGENTS.md` | Replace obsolete unauthenticated-fixes guidance |
| `.codex/skills/rankmerabbit-backend/SKILL.md` | Maintained connector navigation/contract reference |

## Findings and unresolved work

- **Verification:** All added tests remain unexecuted, and neither language has been compiled/type-checked. This follows the explicit execution restriction.
- **Release artifacts:** `package-lock.json` and checked-in `dist/` still describe v1. Regenerate and validate them in a separately authorized release workflow before publishing. No npm registry deprecation/publication was attempted; the alias's manifest field alone does not deprecate an existing registry package.
- **WordPress:** Source was not present locally; public SVN access failed and source searches returned no results. The legacy backend header/key contract is preserved and covered by source tests, but the exact current production WordPress caller header has not been independently verified. The Shopify app/bridge and Wix/Webflow bridge were inspected locally; their separate callback authentication is unchanged.
- **Metadata models:** Schema already existed in the aggregate service. Description/canonical/OG fields exist on crawled pages/issues, but dedicated published fix models were not found. The client can merge optional future buckets; the API does not fabricate fixes from crawl data.
- **Notification delivery:** Modern successful site mutations wake delivery immediately. Async/legacy writers, full wakeup queues and restarts converge through a two-second scan. This is an at-least-once projection observer, not a transactional event outbox, and API/HTTP latency or backoff can delay delivery. Workers must be enabled, and a public webhook secret must be registered.
- **Console:** No console files changed. The existing Next.js/custom-site console branch uses recent `api_last_used_at` for “Connected via API”; heartbeat updates that field and exposes connector details. The site must have the appropriate platform selected. As requested, the package emits one heartbeat per process, so a process that remains alive beyond the console's seven-day recency window needs an application lifecycle/restart or a separately chosen recurring heartbeat policy to keep that badge fresh indefinitely.
- **Middleware:** Redirect maps are intentionally supplied/cached outside middleware and must be refreshed through the hosting application's deployment/edge configuration workflow. The server process cache is not shared with middleware isolates.
- **Confirmation delivery:** Batches are fire-and-forget at ten seconds or fifty IDs. Process termination/serverless suspension can interrupt a pending batch; no rendering path waits for confirmation.

No production fixes, settings, webhooks, keys or publishing integrations were changed by these local patches.

# AI Usage feature setup

1. Deploy the updated site and Cloudflare Pages Functions.
2. In Cloudflare D1, open the database bound as `SUGGESTIONS_DB` and execute `cloudflare/d1_ai_reports.sql` once. The existing Suggestions database and email configuration are reused.
3. Protect `/admin/ai-reports/` and `/admin/ai-reports/api` using the same Cloudflare Access rules as `/admin/suggestions/` and its API. **Do this before deploying** to prevent public access to reports.
4. In local Preview Mode (`tools/preview.sh`), use the `Set AI` button on Decompilations & Recompilations cards. It saves to `data/games.json` through the local helper on port 7331. Commit/deploy that updated JSON as usual.
5. AI report submissions are review-only and do not automatically change game classifications. Visit `/admin/ai-reports/` to inspect them.
6. The public AI Usage filter remembers the visitor's selection. Unclassified projects display `Unknown`.

For standalone use, replace the bundled `data/games.json` with your latest version if it changes after this package was created.

## Submission policy (2026-12-03)

- The previous public submission limit was five reports per IP address in a rolling hour. There is no longer an hourly, daily, or lifetime quota across different projects.
- A short rolling burst throttle (five successful submissions per connection in ten seconds) remains solely to slow automated flood attempts. A throttled request can be retried in ten seconds.
- One report per canonical project URL and hashed connecting IP is accepted, regardless of classification, evidence, or review status. Equivalent URL forms and duplicate catalogue entries sharing a project URL do not bypass this check. GitHub release pages match their repository root and GitHub query strings are ignored; meaningful query strings on other sites are retained.
- The server checks the submitted title and URL against the same-build public search index (`/search-index.js`), then stores the catalogue's original title and URL so the existing moderator matching continues to work. Keep generation of that index in the build.
- Duplicate and burst checks are part of one SQLite conditional insert, preventing races. The original IP hash namespace, honeypot, input validation and review-before-classification are preserved. No database migration or report deletion is needed; existing report history participates in duplicate checks.
- Anonymous IP-based deduplication is not account-level identity: shared IPs may share a duplicate restriction, and changing IPs can bypass it. Existing Cloudflare protections and moderator review remain essential. Manually deleting a record removes its deduplication history.
- The admin list's existing 500-record display/query limit is unrelated to submission eligibility; marking reports reviewed continues to make room in the New list. This change does not alter moderation, notifications, or any other reporting system.
- Verify changes with `node --test tests/ai-report-submissions.test.mjs` (Node 24 recommended). Tests use only disposable in-memory SQLite and mocked same-build assets; never run test submissions against production or a preview bound to production D1.

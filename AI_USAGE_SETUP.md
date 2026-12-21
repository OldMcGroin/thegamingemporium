# AI Usage feature setup

1. Deploy the updated site and Cloudflare Pages Functions.
2. In Cloudflare D1, open the database bound as `SUGGESTIONS_DB` and execute `cloudflare/d1_ai_reports.sql` once. The existing Suggestions database and email configuration are reused.
3. Protect `/admin/ai-reports/` and `/admin/ai-reports/api` using the same Cloudflare Access rules as `/admin/suggestions/` and its API. **Do this before deploying** to prevent public access to reports.
4. In local Preview Mode (`tools/preview.sh`), use the `Set AI` button on Decompilations & Recompilations cards. It saves to `data/games.json` through the local helper on port 7331. Commit/deploy that updated JSON as usual.
5. Visit `/admin/ai-reports/` to inspect new and reviewed reports. Follow the automatic approval rollout steps below for production.
6. The public AI Usage filter remembers the visitor's selection. Unclassified projects display `Unknown`.

For standalone use, replace the bundled `data/games.json` with your latest version if it changes after this package was created.

## Submission policy (2026-12-03)

- The previous public submission limit was five reports per IP address in a rolling hour. There is no longer an hourly, daily, or lifetime quota across different projects.
- A short rolling burst throttle (five successful submissions per connection in ten seconds) remains solely to slow automated flood attempts. A throttled request can be retried in ten seconds.
- One report per canonical project URL and hashed connecting IP is accepted, regardless of classification, evidence, or review status. Equivalent URL forms and duplicate catalogue entries sharing a project URL do not bypass this check. GitHub release pages match their repository root and GitHub query strings are ignored; meaningful query strings on other sites are retained.
- The server checks the submitted title and URL against the same-build public search index (`/search-index.js`), then stores the catalogue's original title and URL so the existing moderator matching continues to work. Keep generation of that index in the build.
- Duplicate and burst checks are part of one SQLite conditional insert, preventing races. The original IP hash namespace, honeypot, and input validation are preserved. Existing report history participates in duplicate checks. Automatic approval uses a separate migration.
- Anonymous IP-based deduplication is not account-level identity: shared IPs may share a duplicate restriction, and changing IPs can bypass it. Existing Cloudflare protections continue to apply. Manually deleting a record removes its deduplication history.
- The admin list's existing 500-record display/query limit is unrelated to submission eligibility; marking reports reviewed makes room in the New list.
- Verify changes with `node --test tests/ai-report-submissions.test.mjs` (Node 24 recommended). Tests use only disposable in-memory SQLite and mocked same-build assets; never run test submissions against production or a preview bound to production D1.

## Automatic approval rollout

1. Before merging, run `cloudflare/d1_ai_report_approval.sql` once against the production D1 database bound as `SUGGESTIONS_DB`. The table records approval attempts and temporary leases. It leaves existing report records intact.
2. In Cloudflare Access, create an application for the exact path `thegamingemporium.com/admin/ai-reports/backlog`. Give it a Service Auth policy restricted to a dedicated AI report backlog service token. Keep the existing administrator Access application and policies for the reports page, API and manual apply route.
3. Set `AI_REPORT_BACKLOG_ACCESS_AUD` to that application's audience in Production Pages. Keep the existing `ACCESS_TEAM_DOMAIN` and `GITHUB_TOKEN` in Production. Save the dedicated token's ID and secret in GitHub Actions as `AI_REPORT_BACKLOG_ACCESS_CLIENT_ID` and `AI_REPORT_BACKLOG_ACCESS_CLIENT_SECRET`.
4. After the approved merge, verify that the Cloudflare Pages deployment succeeds. The existing production build marker enables automatic approval on the public site. The backlog workflow runs after a successful Cloudflare check on main, on a schedule, or through **Run workflow**. It applies older reports in report ID order, using the same server-side approval as new submissions.
5. Check the workflow's reviewed and failed counts and use the admin page to inspect failures. For a changed classification, verify the GitHub catalogue commit, its Cloudflare deployment and the rendered badge on the affected game page. Verify using a real pending report and read-only public checks. Use disposable storage for synthetic submissions.

Every accepted submission still uses the original response and notification. The automatic task starts in the background. The same catalogue update is used by **Apply Classification**, with a current GitHub blob SHA to protect other catalogue edits. Successful changes trigger the existing Git-based production build. A report that matches the saved classification is marked Reviewed without a redundant commit. If two people submit different classifications for the same game, the last successfully applied classification is the one published.

An automatic failure is logged and stays in **New** for manual action. Automatic processing does not repeatedly apply a failed or manually triaged report. If the task ends before it claims a report, the backlog job can pick it up. Manual changes through Game Manager continue to use the current catalogue. New valid reports can still change a classification that was manually corrected.

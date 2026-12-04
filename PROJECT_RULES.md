# The Gaming Emporium — source preservation rules

## Canonical baseline
The latest user-supplied source archive (16 October 2026) is the baseline for future modifications. Do not rebuild from an older assistant-generated ZIP or patch. Always request or inspect the newest source before modifying files.

## Non-regression requirements
- Preserve game data, categories, weights, hidden flags, collections, and generated page identifiers. Never replace `data/games.json` with an older copy.
- Preserve ratings API, client JavaScript, shared slug mapping, eligibility list, existing database votes, ability to change ratings, and the three-vote display threshold. Titles with punctuation and Unicode must remain supported.
- Preserve collections cards, full-image styling, long-title safeguards, and collections generator.
- Preserve AI usage reporting and moderation, search results and hidden-game exclusion, suggestions, and popularity features.
- Preserve `.github/workflows/link-health.yml`, `scripts/check_links.py`, link health administration, daily confirmation email behavior, and the intended 04:00 Europe/Dublin schedule. Note that GitHub scheduled workflows can run late; schedule configuration does not guarantee execution.
- Preserve Cloudflare Pages Functions and bindings. Never remove a function to solve a frontend issue.
- Preserve the user's working deployment workflow and unrelated templates/styles.

## Procedure for every future build
1. Begin from the latest source tree / latest Git commit, not an old archive.
2. Make a narrowly scoped change; do not replace unrelated files.
3. Run `python3 tools/check_source_preservation.py` to identify missing or altered baseline-critical files. Review changed hashes rather than blindly reverting them; intentional improvements will change hashes.
4. Inspect `git status --short` and `git diff --stat` and review changes to protected files.
5. Run the normal build and feature-specific tests; confirm workflows and generated assets are present.
6. Commit changes to GitHub. Update the preservation manifest intentionally after verifying an approved change.

The baseline hash manifest is an audit aid, not an immutable lock. A changed hash means REVIEW, not necessarily failure. This cannot prevent a future assistant from using the wrong archive unless the latest source is supplied or available.

## Favourites transfer (18 October 2026)
- Preserve `assets/js/favourites.js` localStorage key `tge_favourites_v1`, existing heart toggles, and modal.
- Preserve Export/Import JSON backup and copy/paste `TGEF1.` transfer code in `layouts/_default/baseof.html`, with styles in `assets/css/main.css`.
- Import must merge and deduplicate known game IDs, never erase existing favourites; no accounts or backend.
- Test both transfer paths on desktop/mobile after each relevant change.

## Favourites reliability (18 October 2026)
- Keep cache-busting on the generated `/js/tge-feature-data.js` script in `layouts/_default/baseof.html`; outdated feature data can cause heart buttons to silently ignore newer entries.
- In `assets/js/favourites.js`, preserve the fallback that registers a game from the clicked card when missing from feature data.
- Never discard existing localStorage favourite IDs just because a currently loaded feature-data list does not contain them; preserve IDs across stale caches and temporary catalogue changes.
- Test a newly added game, an older game, both desktop and mobile, plus export/import after builds.

## Favourites modal layout (18 October 2026)
- Keep the Favourites games list visible on desktop: do not allow flex shrinking to collapse it when transfer controls are present.
- The panel may scroll vertically; the games list has its own capped scroll area. Preserve mobile viewport containment and wrapping.

## AI usage reports — no cumulative quota (3 December 2026)
- Preserve unlimited reporting across different catalogue projects; never restore the former five-per-hour quota or add daily/lifetime per-reporter quotas.
- Keep the short burst guard, server-side catalogue validation, original hashed-IP namespace, existing input/honeypot checks and atomic per-project deduplication (including reviewed historical records).
- Preserve original stored project title/URL for moderation and keep `/search-index.js` generated from current game data. Do not alter ratings, reviews, playability or suggestions to implement AI reporting changes.
- Never run submission tests on production D1 or a preview sharing production bindings. Run `node --test tests/ai-report-submissions.test.mjs` with Node 24 before approving related builds. Keep Cloudflare security settings and authentication unchanged.

## Game suggestions — catalogue duplicate prevention (4 December 2026)
- Preserve URL-based duplicate checks in the form preflight and both submission endpoints. Match across the complete server-side catalogue (all categories and collection members), not game titles.
- Keep meaningful URL identifiers (including VitaDB hash routes and GitHub monorepo subpaths) distinct; normalise tracking parameters, trailing slashes and GitHub repository/release aliases.
- Never return hidden or draft page titles or links from the public duplicate checker. Keep the normal admin inbox filtered dynamically and retain already-listed suggestions in its separate archive without deleting or changing database records.
- Run `node --test tests/suggestion-duplicates.test.mjs` with Node 24. Use disposable SQLite only; never submit test suggestions to production or a preview using production D1.

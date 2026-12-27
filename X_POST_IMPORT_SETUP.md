# Game Manager — Import from X

The importer is an isolated addition to the Manager's existing bulk-import UI and authenticated publisher. No catalogue or live deployment changes are included in this branch.

## Use
1. Open the protected Game Manager and choose **Import from X**.
2. Paste a status URL from @TheEmporium83. **Fetch post** requests one official X Post Lookup; it reads long-post text, expands shortened URLs and lists attached photos. It does not post to X.
3. Alternatively expand **Paste post text instead** and paste the full text. This runs the same extraction locally and needs no X credentials or credits.
4. Review the extracted title, category, original system, genre, project URL and native playable release platforms. Select an authorized photo (or upload one) if desired. Artwork uses the existing IndexedDB storage and is centre-cropped to 600 × 600 WebP at quality .92.
5. **Import as Draft** saves one ordinary local draft. **Import & Publish** saves it and calls the existing authenticated publisher, after explicit confirmation. Direct import publishing is disabled on preview hostnames and requires the existing main-branch publishing gates on production. Review & Publish remains unchanged.

Metadata extraction is deterministic, tailored to the user's gaming write-up format, and is not an independent analysis of linked project files. Required fields must be reviewed. Planned, source-only, compatibility-only and explicitly experimental releases are not automatically selected. No automatic edits to existing records; duplicate project URLs (including GitHub release/root aliases) and already-imported X status IDs are blocked. Existing normal Manager publishing and its explicit duplicate override remain unchanged.

## Configure URL-only fetching (optional)
- Use the official X Developer Console (https://console.x.com/) to create a read-only app and get a bearer token. X API access is pay-per-use; review the pricing, credits and spending limits before enabling paid access. No paid third-party scraping service is used.
- In Cloudflare Pages, add an encrypted secret named `X_IMPORT_BEARER_TOKEN` in the relevant preview or production environment. Never paste the value into chat, in GitHub files, browser-side scripts, or logs. Redeploy after setting the secret. No changes to the existing GitHub token or Access configuration are required.
- The endpoint reuses the publisher's existing Cloudflare Access JWT verification and administrator allowlist. It requires a same-origin JSON POST, validates the post URL and actual author, uses the official X API, and returns only the needed text and media URLs. The authenticated image proxy is restricted to the X image CDN and never forwards credentials.
- No X token is required for pasted-text imports. Without the secret, Fetch Post displays an actionable message and opens the paste fallback.

## Verification and rollout
- Run `node --test tests/x-import.test.mjs tests/game-manager-publish.test.mjs` with Node 24.
- For a local fully mocked browser flow with no production requests, use `python3 tests/x-import-browser.py` with Python Playwright and its installed Chromium (or set `CHROMIUM_PATH`).
- Verify the preview with a disposable browser-local draft: no test catalogue entries, no calls to the real publisher and no live test records. Do not use the normal Review & Publish action to test a preview sharing production bindings.
- Confirm a successful real X lookup after securely configuring X credentials, review the extracted fields, then approve merging the PR separately.

# Game Manager — free Import from X

The text importer uses the Manager's existing draft storage and authenticated publisher. The unused Bulk Import Games interface has been removed; the original loader path is retained for compatibility. No catalogue or live deployment changes are included in this branch.

## Use
1. Open the protected Game Manager and choose **Import from X**.
2. Copy your full X gaming write-up into the text box. The original X status URL is optional for attribution and detecting a repeated post.
3. Select **Extract fields**. The importer parses the text in the browser. It never uses the X API, and needs no credentials, subscriptions or credits.
4. Review the extracted title, category, original system, genre, project URL and native playable release platforms. Names follow the existing catalogue conventions (PC Port, Linux Port, Recompilation, for Android, in Browser, VR, Mod, etc.); an unrelated entry with the same title gets the next available numeric suffix. If the project type is ambiguous, select the correct category yourself. In Decompilations & Recompilations, the importer reads existing published collections and preselects a unique full-game match (collection name or known member title). For a matching entry name in the selected collection, the importer advances the highest existing numeric suffix (e.g. Halo 2 Recompilation, Halo 2 Recompilation 2 → Halo 2 Recompilation 3), including hidden entries and unsaved local drafts. It preserves game sequel numbers and uses separate sequences for distinct project types. The title is rechecked just before saving; deliberate title edits are preserved unless they conflict with an existing title. You can select a different existing collection or leave the entry standalone. No collections are created, renamed or altered. Partial franchise matches, multiple matches and hidden collections are not automatically assigned. The project URL prefers a complete GitHub source page, then a complete GitHub releases page, then an explicitly labelled official project website. Standalone copied domain/path links are accepted with an HTTPS prefix. A truncated link or X shortener is never guessed; use a complete fallback or paste the full link. If the shortened GitHub prefix uniquely matches a repository already in the fresh published catalogue, suggest its stored complete GitHub source address before the official-site fallback. A possible-duplicate warning remains and a distinct complete GitHub link is required before saving a different project. Multiple or unknown matches never invent a source URL. Upload authorized artwork if desired. Artwork uses existing IndexedDB storage and is centre-cropped to 600 × 600 WebP at quality .92.
5. Review the first full entry form. For multiple categories, use the sticky **Previous / Next** buttons or swipe right for the next category and left for the previous one. Only one category's form is displayed at a time; each has its own title, platform, genre, collection, project/video links, release checkboxes, write-up, Recent Additions option and artwork upload with image preview. Edits and selected files remain in their corresponding cards when navigating. Leave artwork empty for the usual placeholder. Open the collapsed **Choose categories** panel to add/remove categories or review the full planned title/collection/duplicate list. The original pasted write-up collapses after extraction to make more room for the review.
6. **Import as Draft** saves a single ordinary draft; **Import all selected as drafts** saves the entire reviewed set together in browser-local storage, with unique identifiers and independent artwork files and paths (if provided on each card). Existing category listings are skipped. Multiple selected categories always use drafts; open **Review & Publish** to publish each separately. For a single selected category, **Import & Publish** still calls the existing authenticated publisher after explicit confirmation. Live publishing is disabled on preview hostnames and requires the existing main-branch publishing gates on production.

Metadata extraction is deterministic, tailored to the user's gaming write-up format, and is not an independent analysis of linked project files. Required fields must be reviewed. Planned, source-only, compatibility-only and explicitly experimental releases are not automatically selected. No automatic edits to existing records; duplicate project URLs (including GitHub release/root aliases) are blocked within the same category, as are repeated X posts in that category. Across different categories, the same canonical project and X post are permitted; using a previously imported X post for a different project remains blocked. The separate authenticated publishing endpoint enforces the same rules against fresh GitHub data. Existing normal Manager publishing and its explicit duplicate override remain unchanged. Collection assignments from the importer are validated against the latest catalogue before saving and the exact Git commit before publication.

## Recommended write-up format

Immediately after the developer/introduction paragraph and before the features, add a short explicitly labelled section:

```text
🎮 GAME DETAILS:

🔹 Project type: Static recompilation
🔹 Category: Decompilations & Recompilations
🔹 Additional categories: Android Ports
🔹 Original platform: Windows
🔹 Genre: Beat 'em Up
```

Include `🔹 Additional categories: …` only when the project independently qualifies for other existing categories; separate multiple names with semicolons. Omit the line if there are no other verified categories. Confirmed native Android ports, browser builds, Meta Quest builds and ports to consoles other than the original system can also be suggested from the real release-platform list. Do not classify a project as a mod merely for supporting mods, as Open Source merely because its decompilation is licensed, or in a platform category merely for planned/compatibility-only support. Every existing category is manually selectable. The Bulk Slash native PC/Android port, for example, can prepare **Bulk Slash PC Port** in Decompilations & Recompilations and **Bulk Slash for Android** in Android Ports from one write-up and the same complete repository URL.

Include `🔹 Secondary genre: …` only if verified. The headline identifies the original game; the project type helps name the entry. Category, original platform and genres use the Manager's current dropdown options. Explicit recognised labels take precedence over prose; unknown/conflicting labels are left for review. Existing unstructured write-ups continue to work, including common spellings of beat 'em up and shoot 'em up. Keep the existing native release list (one platform per bullet) and complete labelled source, release and official website URLs. Planned or compatibility-only platforms belong outside the playable release list. Collections and sequence numbers are still resolved by the Manager.

## No configuration required
No additional API keys, paid services, billing or Cloudflare bindings. The importer uses the existing catalogue validation, image storage, authenticated GitHub publishing endpoint and deployment workflow. The X link, if supplied, is only stored as reference text; it is not fetched.

## Verification and rollout
- Run `node --test tests/x-import.test.mjs tests/game-manager-publish.test.mjs` with Node 24.
- For a local fully mocked browser flow with no production requests, use `python3 tests/x-import-browser.py` with Python Playwright and its installed Chromium (or set `CHROMIUM_PATH`).
- Verify the preview with a disposable browser-local draft: no test catalogue entries, no calls to the real publisher and no live test records. Do not use the normal Review & Publish action to test a preview sharing production bindings.
- Review the extracted fields, then approve merging the PR separately.

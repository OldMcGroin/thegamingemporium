const FILE = 'data/games.json';
const REPO_API = 'https://api.github.com/repos/OldMcGroin/thegamingemporium';
const PRODUCTION_HOSTS = new Set(['thegamingemporium.com', 'www.thegamingemporium.com']);
const BATCH_SIZE = 3;
const MAX_ATTEMPTS = 3;

export const isReportClassification = value => ['none', 'light', 'heavy'].includes(value);

export async function isProductionApproval(request, env) {
  // Preview bindings can point at production. Also require the same-build
  // production marker emitted by the existing build script.
  const url = new URL(request.url);
  if (!PRODUCTION_HOSTS.has(url.hostname) || url.protocol !== 'https:') return false;
  const response = await env.ASSETS.fetch(new Request(new URL('/tge-indexnow-deployment.json', url)));
  if (!response.ok) return false;
  const marker = await response.json().catch(() => null);
  return marker?.branch === 'main' && /^[a-f0-9]{40}$/.test(marker.commit);
}

function normalizedLink(value) {
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    return (url.origin + url.pathname.replace(/\/+$/, '') + url.search).toLowerCase();
  } catch {
    return '';
  }
}

async function github(env, path, signal, options = {}) {
  const response = await fetch(`${REPO_API}/${path}`, {
    ...options,
    signal,
    redirect: 'error',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'thegamingemporium-ai-reports',
      ...(options.headers || {})
    }
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(Error(`GitHub returned HTTP ${response.status}`), { status: response.status });
  if (!result) throw Error('GitHub response unavailable');
  return result;
}

async function readGames(env, signal) {
  const file = await github(env, `contents/${FILE}?ref=main`, signal);
  if (!/^[a-f0-9]{40}$/i.test(file.sha)) throw Error('GitHub did not return a valid catalogue SHA');
  // The Contents API omits base64 content for catalogues over 1 MB.
  const blob = file.encoding === 'base64' && file.content
    ? file
    : await github(env, `git/blobs/${file.sha}`, signal);
  if (blob.encoding !== 'base64' || !blob.content) throw Error('GitHub blob content unavailable');
  const bytes = Uint8Array.fromBase64
    ? Uint8Array.fromBase64(blob.content)
    : Uint8Array.from(atob(blob.content), char => char.charCodeAt(0));
  const games = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(games)) throw Error('Unexpected games.json format');
  return { games, sha: file.sha };
}

function encodeGames(games) {
  const bytes = new TextEncoder().encode(JSON.stringify(games, null, 2) + '\n');
  if (bytes.toBase64) return bytes.toBase64();
  // Avoid spreading a multi-megabyte catalogue into a single function call.
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)));
  }
  return btoa(chunks.join(''));
}

const failure = (status, message) => ({ ok: false, status, message });

async function saveClassification(env, report, automatic) {
  const signal = AbortSignal.timeout(24000);
  const title = report.game_title.trim().toLowerCase();
  const link = normalizedLink(report.game_link);
  let gameId;
  let rejectedSha;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { games, sha } = await readGames(env, signal);
    const matches = games.filter(game => String(game.title || '').trim().toLowerCase() === title &&
      normalizedLink(game.link) === link && (!automatic || !game.hidden));
    if (!link || matches.length !== 1) {
      return failure(409, `Could not identify exactly one game (found ${matches.length}). No changes made.`);
    }
    const id = matches[0].id;
    if (!Number.isSafeInteger(id) || id < 1 || games.some(other => other !== matches[0] && other.id === id) ||
        (gameId !== undefined && id !== gameId)) {
      return failure(409, 'Could not verify the game ID. No changes made.');
    }
    gameId = id;
    const game = matches[0];
    if (game.ai_usage === report.classification) return { ok: true, game: game.title };
    // A GitHub 422 can also be a validation or rate failure. Only retry a
    // write after observing a different catalogue version.
    if (rejectedSha === sha) throw Error('GitHub rejected the catalogue update');
    game.ai_usage = report.classification;
    try {
      await github(env, `contents/${FILE}`, signal, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Apply AI usage classification: ${game.title} (${report.classification})`,
          content: encodeGames(games), sha, branch: 'main'
        })
      });
      return { ok: true, game: game.title };
    } catch (error) {
      if (![409, 422].includes(error.status) || attempt === MAX_ATTEMPTS - 1) throw error;
      // Use the blob SHA as a compare-and-swap against all catalogue writers.
      if (error.status === 422) rejectedSha = sha;
    }
  }
}

async function acquireReport(db, id, token, automatic) {
  const result = await db.prepare(`
    INSERT INTO ai_report_approval (report_id, lease_token, lease_until)
    SELECT id, ?2, unixepoch() + 90
    FROM ai_reports WHERE id=?1 AND status='new'
    ON CONFLICT(report_id) DO UPDATE SET
      lease_token=excluded.lease_token,
      lease_until=excluded.lease_until
    WHERE ?3=0 AND ai_report_approval.lease_until<=unixepoch()
  `).bind(id, token, automatic ? 1 : 0).run();
  return result.meta?.changes === 1;
}

export const reportIsUnlocked = `NOT EXISTS (
  SELECT 1 FROM ai_report_approval
  WHERE report_id=ai_reports.id AND lease_until>unixepoch()
)`;

export async function applyReport(env, id, { automatic = false } = {}) {
  const db = env.SUGGESTIONS_DB;
  const token = crypto.randomUUID();
  let acquired = false;
  try {
    if (!env.GITHUB_TOKEN || !db) return failure(503, 'GitHub token or reports database not configured.');
    acquired = await acquireReport(db, id, token, automatic);
    if (!acquired && automatic) return { ok: false, skipped: true };
    const report = await db.prepare(
      'SELECT id, game_title, game_link, classification, status FROM ai_reports WHERE id=?1'
    ).bind(id).first();
    if (!report) return failure(404, 'Report no longer exists.');
    if (report.status !== 'new') return failure(409, 'Only new reports can be applied.');
    if (!acquired) return failure(409, 'This report is already being applied.');
    if (!isReportClassification(report.classification)) return failure(400, 'Invalid classification.');
    const saved = await saveClassification(env, report, automatic);
    if (!saved.ok) return saved;
    const result = { ...saved, status: 200, classification: report.classification };
    try {
      const updated = await db.prepare(`
        UPDATE ai_reports SET status='reviewed' WHERE id=?1 AND status='new'
          AND EXISTS (SELECT 1 FROM ai_report_approval WHERE report_id=?1 AND lease_token=?2)
      `).bind(id, token).run();
      if (updated.meta?.changes !== 1) throw Error('Review status was not updated');
    } catch {
      return { ...result, warning: 'GitHub updated, but report could not be marked reviewed. Please mark it manually.' };
    }
    return { ...result, message: 'GitHub updated. Cloudflare deployment may take a few minutes.' };
  } catch (error) {
    console.error('Apply AI classification failed', { reportId: id, error });
    return failure(502, 'Could not update GitHub. Check repository permissions and deployment logs.');
  } finally {
    if (acquired) {
      try {
        await db.prepare(`
          UPDATE ai_report_approval SET lease_token=NULL, lease_until=0 WHERE report_id=?1 AND lease_token=?2
        `).bind(id, token).run();
      } catch (error) {
        console.error('Could not release AI report approval lease', { reportId: id, error });
      }
    }
  }
}

export async function approveAutomatically(env, id) {
  const result = await applyReport(env, id, { automatic: true });
  if (!result.skipped && (!result.ok || result.warning)) {
    console.error('Automatic AI report approval failed', { reportId: id, message: result.warning || result.message });
  }
  return result;
}

export async function approvePendingReports(env) {
  const pending = await env.SUGGESTIONS_DB.prepare(`
    SELECT id FROM ai_reports WHERE status='new' AND NOT EXISTS (
      SELECT 1 FROM ai_report_approval WHERE report_id=ai_reports.id
    ) ORDER BY id LIMIT ${BATCH_SIZE}
  `).all();
  let reviewed = 0;
  let failed = 0;
  for (const { id } of pending.results) {
    const result = await approveAutomatically(env, id);
    if (result.ok && !result.warning) reviewed++;
    else if (!result.skipped) failed++;
  }
  return { reviewed, failed, more: pending.results.length === BATCH_SIZE };
}

import { reportIsUnlocked } from '../../_shared/ai-report-approval.js';

export async function onRequestGet({ request, env }) {
  if (!env.SUGGESTIONS_DB) return reply({ ok: false, message: "Database not configured." }, 500);
  try {
    const url = new URL(request.url);
    const requested = url.searchParams.get("status");
    const status = ["new", "reviewed", "all"].includes(requested) ? requested : "new";
    const sql = status === "all"
      ? "SELECT id, game_title, game_link, classification, evidence_url, details, status, submitted_at FROM ai_reports ORDER BY datetime(submitted_at) DESC LIMIT 500"
      : "SELECT id, game_title, game_link, classification, evidence_url, details, status, submitted_at FROM ai_reports WHERE status=?1 ORDER BY datetime(submitted_at) DESC LIMIT 500";
    const result = status === "all"
      ? await env.SUGGESTIONS_DB.prepare(sql).all()
      : await env.SUGGESTIONS_DB.prepare(sql).bind(status).all();
    return reply({ ok: true, ai_reports: result.results || [] }, 200);
  } catch {
    return reply({ ok: false, message: "Could not load ai_reports." }, 500);
  }
}

export async function onRequestPatch({ request, env }) {
  if (!env.SUGGESTIONS_DB) return reply({ ok: false, message: "Database not configured." }, 500);
  try {
    const body = await request.json().catch(() => ({}));
    const id = Number(body.id);
    const status = String(body.status || "");
    if (!Number.isInteger(id) || id < 1 || !["new", "reviewed"].includes(status)) {
      return reply({ ok: false, message: "Invalid request." }, 400);
    }
    const db = env.SUGGESTIONS_DB;
    // Keep reports the administrator has explicitly triaged out of the automatic queue.
    const [, result] = await db.batch([
      db.prepare(`
        INSERT INTO ai_report_approval (report_id, lease_until)
        SELECT id, 0 FROM ai_reports WHERE id=?1 AND ${reportIsUnlocked}
        ON CONFLICT(report_id) DO NOTHING
      `).bind(id),
      db.prepare(`UPDATE ai_reports SET status=?1 WHERE id=?2 AND ${reportIsUnlocked}`).bind(status, id)
    ]);
    if (result.meta?.changes === 0) return reply({ ok: false, message: "Report no longer exists or is being applied." }, 409);
    return reply({ ok: true }, 200);
  } catch {
    return reply({ ok: false, message: "Could not update the report." }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  if (!env.SUGGESTIONS_DB) return reply({ ok: false, message: "Database not configured." }, 500);
  try {
    const url = new URL(request.url);
    const id = Number(url.searchParams.get("id"));
    if (!Number.isInteger(id) || id < 1) return reply({ ok: false, message: "Invalid report." }, 400);
    const result = await env.SUGGESTIONS_DB.prepare(
      `DELETE FROM ai_reports WHERE id=?1 AND ${reportIsUnlocked}`
    ).bind(id).run();
    if (result.meta?.changes === 0) return reply({ ok: false, message: "Report no longer exists or is being applied." }, 409);
    return reply({ ok: true }, 200);
  } catch {
    return reply({ ok: false, message: "Could not delete the report." }, 500);
  }
}

function reply(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

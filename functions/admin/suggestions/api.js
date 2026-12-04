import { listedProject } from "../../_shared/suggestion-catalogue.js";

export async function onRequestGet({ request, env }) {
  if (!env.SUGGESTIONS_DB) return reply({ ok: false, message: "Database not configured." }, 500);
  try {
    const url = new URL(request.url);
    const requested = url.searchParams.get("status");
    const status = ["new", "reviewed", "all", "listed"].includes(requested) ? requested : "new";
    const allStatuses = status === "all" || status === "listed";
    const columns = "SELECT id, game_title, game_link, category, status, submitted_at FROM suggestions";
    const sql = columns + (allStatuses ? "" : " WHERE status=?1") +
      " ORDER BY datetime(submitted_at) DESC, id DESC LIMIT 500 OFFSET " + (allStatuses ? "?1" : "?2");
    // Filter before applying the inbox's 500-result display ceiling. A large
    // batch of already-listed suggestions must not crowd out valid suggestions.
    const suggestions = [];
    for (let offset = 0; suggestions.length < 500; offset += 500) {
      const statement = env.SUGGESTIONS_DB.prepare(sql);
      const result = await (allStatuses ? statement.bind(offset) : statement.bind(status, offset)).all();
      const rows = result.results || [];
      for (const row of rows) {
        if (Boolean(listedProject(row.game_link)) === (status === "listed")) {
          suggestions.push(row);
          if (suggestions.length === 500) break;
        }
      }
      if (rows.length < 500) break;
    }
    // Read-only filtering: records reappear automatically if the catalogue
    // entry is removed, and remain accessible via the separate archive.
    return reply({ ok: true, suggestions }, 200);
  } catch {
    return reply({ ok: false, message: "Could not load suggestions." }, 500);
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
    await env.SUGGESTIONS_DB.prepare("UPDATE suggestions SET status=?1 WHERE id=?2").bind(status, id).run();
    return reply({ ok: true }, 200);
  } catch {
    return reply({ ok: false, message: "Could not update the suggestion." }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  if (!env.SUGGESTIONS_DB) return reply({ ok: false, message: "Database not configured." }, 500);
  try {
    const url = new URL(request.url);
    const id = Number(url.searchParams.get("id"));
    if (!Number.isInteger(id) || id < 1) return reply({ ok: false, message: "Invalid suggestion." }, 400);
    await env.SUGGESTIONS_DB.prepare("DELETE FROM suggestions WHERE id=?1").bind(id).run();
    return reply({ ok: true }, 200);
  } catch {
    return reply({ ok: false, message: "Could not delete the suggestion." }, 500);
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

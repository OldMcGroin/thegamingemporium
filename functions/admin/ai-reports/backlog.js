import { authorized } from '../../_shared/ai-report-access.js';
import { approvePendingReports, isProductionApproval } from '../../_shared/ai-report-approval.js';

export async function onRequestPost({ request, env }) {
  // Use the Access audience for this exact route, separate from the admin UI.
  const aud = env.AI_REPORT_BACKLOG_ACCESS_AUD;
  if (!aud || aud === env.ACCESS_AUD || !await authorized(request, env, aud)) {
    return Response.json({ ok: false }, { status: 403 });
  }
  try {
    if (!await isProductionApproval(request, env)) return Response.json({ ok: false }, { status: 403 });
    if (!env.GITHUB_TOKEN || !env.SUGGESTIONS_DB) {
      return Response.json({ ok: false }, { status: 503 });
    }
    return Response.json({ ok: true, ...await approvePendingReports(env) }, {
      headers: { 'Cache-Control': 'no-store' }
    });
  } catch (error) {
    console.error('Automatic AI report backlog failed', error);
    return Response.json({ ok: false }, { status: 502 });
  }
}

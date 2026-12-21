// Verify Cloudflare Access before applying an AI Usage Report manually.
import { authorized } from '../../_shared/ai-report-access.js';
import { applyReport } from '../../_shared/ai-report-approval.js';

const respond = (data, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
export async function onRequestPost({request, env}) {
  if (!(await authorized(request, env))) return respond({ok:false,message:'Administrator authentication required or Access configuration missing.'},403);
  if (!env.GITHUB_TOKEN || !env.SUGGESTIONS_DB) return respond({ok:false,message:'GitHub token or reports database not configured.'},503);
  let id;
  try { id = Number((await request.json()).id); } catch { return respond({ok:false,message:'Invalid JSON.'},400); }
  if (!Number.isSafeInteger(id) || id < 1) return respond({ok:false,message:'Invalid report ID.'},400);
  const { status, ...body } = await applyReport(env, id);
  return respond(body, status);
}

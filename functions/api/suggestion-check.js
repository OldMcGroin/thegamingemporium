import { projectKey, listedProject, duplicateMessage, suggestionReply } from '../_shared/suggestion-catalogue.js';

export async function onRequestPost({ request }) {
  const body = await request.json().catch(() => null);
  const link = typeof body?.game_link === 'string' ? body.game_link.trim() : '';
  if (link.length > 500 || !projectKey(link)) {
    return suggestionReply({ ok: false, message: 'Please enter a valid http or https link.' }, 400);
  }
  const match = listedProject(link);
  return match ? suggestionReply(duplicateMessage(match), 409) : suggestionReply({ ok: true });
}

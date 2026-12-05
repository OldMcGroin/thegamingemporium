// Keep page addresses separate from legacy title-based ratings, images and favourites.
// This must match tools/generate_game_pages.py.
export function titlePageSlug(title) {
  return String(title || '').normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
export function gamePageSlug(game) {
  return String(game.page_slug || game.slug || '').trim() || titlePageSlug(game.title);
}
export function allocateGamePageSlug(record, records, previous) {
  // Reserve every other record, even hidden/draft entries. Never let a new
  // record steal a previously assigned page address.
  const used = new Set(records.filter(g=>g.id!==record.id && String(g.category||'').trim().toLowerCase()!=='abandonware').map(gamePageSlug));
  const base = previous ? gamePageSlug(previous) : titlePageSlug(record.title);
  const stem = base || 'game';
  if (base && !used.has(base)) return base;
  let candidate = stem+'-'+record.id, attempt=2;
  while (used.has(candidate)) candidate=stem+'-'+record.id+'-'+attempt++;
  return candidate;
}

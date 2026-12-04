// Server-only catalogue, bundled with Pages Functions from the same commit as
// the website. Never expose the raw catalogue (including hidden entries).
// Cloudflare Pages' managed Wrangler 3 compiler bundles JSON imports directly.
// Import attributes (the 'with' syntax) are unsupported by that compiler.
import games from '../../data/games.json';
import hiddenOverrides from '../../data/hidden_overrides.json';

const TRACKING = new Set([
  'fbclid', 'gclid', 'dclid', 'msclkid', 'twclid', 'igshid', 'mc_cid',
  'mc_eid', 'ref', 'ref_src', 'spref', 'share_id'
]);

export function projectKey(value) {
  try {
    const url = new URL(String(value).trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    const host = url.host.replace(/^www\./i, '');
    // Unreserved escapes are equivalent; preserve encoded separators, case on
    // non-GitHub paths, and meaningful query parameters and hash-router paths.
    let path = url.pathname.replace(/%([0-9a-f]{2})/gi, (match, hex) => {
      const ch = String.fromCharCode(parseInt(hex, 16));
      return /[A-Za-z0-9._~-]/.test(ch) ? ch : match.toUpperCase();
    }).replace(/\/+$/, '');
    const github = host === 'github.com';
    if (github) {
      const repo = path.match(/^\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/releases(?:\/.*)?)?$/i);
      if (repo) return host + '/' + repo[1].toLowerCase() + '/' + repo[2].toLowerCase();
      // A monorepo can contain multiple independent projects. Do not collapse
      // arbitrary tree/blob/wiki/pull paths into their repository root.
      path = path.replace(/^\/([^/]+)\/([^/]+)/, (_, owner, name) => '/' + owner.toLowerCase() + '/' + name.toLowerCase());
    }
    for (const name of [...url.searchParams.keys()]) {
      const lower = name.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING.has(lower) ||
          (['youtu.be', 'youtube.com', 'm.youtube.com'].includes(host) && ['si', 'feature', 'ab_channel'].includes(lower)) ||
          (github && lower === 'tab')) url.searchParams.delete(name);
    }
    url.searchParams.sort();
    const query = url.searchParams.toString();
    // VitaDB and other single-page applications encode project IDs in fragments.
    const hash = /^#(?:\/|!)/.test(url.hash) || /^#gid=/.test(url.hash) ? url.hash.replace(/\/+$/, '') : '';
    return host + path + (query ? '?' + query : '') + hash;
  } catch { return ''; }
}

// Mirrors tools/generate_game_pages.py (not Hugo's urlize or search index slug).
function slugFor(game) {
  return String(game.slug || '').trim() || String(game.title || '').normalize('NFKD')
    .replace(/\p{M}/gu, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function makeCatalogueIndex(records, overrides = {}) {
  const index = new Map();
  const pageOwners = new Map();
  for (const game of records) {
    const slug = slugFor(game);
    if (slug && game.title && game.link && game.category !== 'abandonware') pageOwners.set(slug, game);
  }
  for (const game of records) {
    const key = projectKey(game.link);
    if (!key) continue;
    const visible = !game.hidden && !game.draft && !overrides[String(game.id)];
    const slug = slugFor(game);
    let page = null;
    if (visible && slug && pageOwners.get(slug) === game && /^[a-zA-Z0-9_-]+$/.test(slug)) {
      page = { title: String(game.title), url: '/game/' + slug + '/', kind: 'game' };
    } else if (visible && game.category === 'abandonware') {
      // The existing generator intentionally does not generate abandonware detail pages.
      page = { title: String(game.title), url: '/categories/abandonware/', kind: 'category' };
    }
    // If several categories list the URL, prefer a public detail page over a
    // public category fallback or a hidden match. Never return hidden metadata.
    const previous = index.get(key);
    if (!previous || (!previous.page && page) || (previous.page?.kind === 'category' && page?.kind === 'game')) {
      index.set(key, { page });
    }
  }
  return index;
}
const catalogue = makeCatalogueIndex(games, hiddenOverrides);

export function listedProject(link) {
  return catalogue.get(projectKey(link)) || null;
}

export function duplicateMessage(match) {
  return {
    ok: false,
    code: 'project_already_listed',
    message: 'Thanks for the suggestion! That project is already in our catalogue.',
    ...(match.page ? { existing: match.page } : {})
  };
}

export function suggestionReply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

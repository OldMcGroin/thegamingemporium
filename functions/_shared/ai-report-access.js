const bytes = str => Uint8Array.from(atob(str.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
const decode = str => JSON.parse(new TextDecoder().decode(bytes(str)));

export async function authorized(request, env, audience = env.ACCESS_AUD) {
  const domain = String(env.ACCESS_TEAM_DOMAIN || '').trim().replace(/^https?:\/\//,'').replace(/\/$/,'');
  const aud = String(audience || '').trim();
  if (!domain || !aud || !/^[a-z0-9.-]+\.cloudflareaccess\.com$/i.test(domain)) return false;
  const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!jwt) return false;
  const parts = jwt.split('.');
  if (parts.length !== 3) return false;
  let header, payload;
  try { header = decode(parts[0]); payload = decode(parts[1]); } catch { return false; }
  const now = Math.floor(Date.now()/1000);
  if (header.alg !== 'RS256' || !header.kid || payload.iss !== `https://${domain}` ||
      !(Array.isArray(payload.aud) ? payload.aud.includes(aud) : payload.aud === aud) ||
      !Number.isFinite(payload.exp) || payload.exp <= now || !Number.isFinite(payload.iat) || payload.iat > now + 60) return false;
  try {
    const response = await fetch(`https://${domain}/cdn-cgi/access/certs`);
    if (!response.ok) return false;
    const jwks = await response.json();
    const jwk = jwks.keys?.find(k => k.kid === header.kid && k.kty === 'RSA');
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, {name:'RSASSA-PKCS1-v1_5', hash:'SHA-256'}, false, ['verify']);
    return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(parts[2]), new TextEncoder().encode(parts[0]+'.'+parts[1]));
  } catch { return false; }
}

// Dependency-free integration tests against real, disposable SQLite (Node >=22.13).
// No production endpoints, credentials, databases, or notifications are used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { onRequestPost } from '../functions/submit-ai-report.js';
import { applyReport, approveAutomatically, approvePendingReports } from '../functions/_shared/ai-report-approval.js';
import { onRequestPost as apply } from '../functions/admin/ai-reports/apply.js';
import { onRequestPost as backlog } from '../functions/admin/ai-reports/backlog.js';
import { onRequestGet, onRequestPatch, onRequestDelete } from '../functions/admin/ai-reports/api.js';

const catalogue = Array.from({ length: 30 }, (_, i) => ({
  title: 'Project ' + i, url: 'https://github.com/example/project-' + i
}));
catalogue.push(
  { title: 'Alias for Project 0', url: 'https://github.com/Example/Project-0/?ref=example' },
  { title: 'Project 0', url: 'https://github.com/another/project-0' },
  { title: 'Forum project A', url: 'https://example.test/forum?id=1' },
  { title: 'Forum project B', url: 'https://example.test/forum?id=2' },
  { title: 'Release of Project 0', url: 'https://github.com/example/project-0/releases/tag/v1' }
);
function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../cloudflare/d1_ai_reports.sql', import.meta.url), 'utf8'));
  // D1-compatible adapter using real SQLite statements, not a simulated query result.
  db.exec('PRAGMA foreign_keys=ON');
  db.exec(readFileSync(new URL('../cloudflare/d1_ai_report_approval.sql', import.meta.url), 'utf8'));
  const scheduled = [];
  const env = {
    ASSETS: { fetch: async req => {
      if (new URL(req.url).pathname === '/tge-indexnow-deployment.json') {
        return Response.json({ branch: 'main', commit: 'a'.repeat(40) });
      }
      assert.equal(new URL(req.url).pathname, '/search-index.js');
      return new Response('window.__GAME_INDEX__ = ' + JSON.stringify(catalogue) + ';');
    }},
    SUGGESTIONS_DB: {
      prepare(sql) {
        function bind(...args) {
          const stmt = db.prepare(sql);
          const params = Object.fromEntries(args.map((v, i) => [String(i + 1), v]));
          const call = method => args.length ? stmt[method](params) : stmt[method]();
          return {
            execute() {
              const { changes, lastInsertRowid } = call('run');
              return { meta: { changes, last_row_id: Number(lastInsertRowid) } };
            },
            async run() { return this.execute(); },
            async first() { return call('get'); },
            async all() { return { results: call('all') }; }
          };
        }
        return { bind, all: () => bind().all() };
      },
      async batch(statements) {
        db.exec('BEGIN');
        try {
          const results = statements.map(statement => statement.execute());
          db.exec('COMMIT');
          return results;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
    }
  };
  const count = () => db.prepare('SELECT COUNT(*) n FROM ai_reports').get().n;
  const age = () => db.exec("UPDATE ai_reports SET submitted_at=datetime('now','-11 seconds')");
  const submit = async (i, override={}, ip='192.0.2.1', host='preview.example.test') => {
    const game = catalogue[i];
    const headers = {'Content-Type':'application/json'};
    if (ip) headers['CF-Connecting-IP'] = ip;
    const request = new Request(`https://${host}/submit-ai-report`, {
      method:'POST',headers,body:JSON.stringify({game_title:game.title,game_link:game.url,classification:'light',...override})
    });
    return onRequestPost({request,env,waitUntil:promise => scheduled.push(promise)});
  };
  return {db,env,count,age,submit,finish: () => Promise.all(scheduled.splice(0))};
}
test('30 distinct projects within the former one-hour window, without a cumulative quota', async () => {
  const f=fixture();
  // Age accepted submissions by only 11 seconds, remaining inside the old 1-hour window.
  for(let i=0;i<30;i++){assert.equal((await f.submit(i)).status,201);f.age();}
  assert.equal(f.count(),30);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM ai_reports WHERE submitted_at>=datetime('now','-1 hour')").get().n,30);
});
test('burst guard is short-lived; sixth immediate distinct report is retryable', async () => {
  const f=fixture();
  for(let i=0;i<5;i++) assert.equal((await f.submit(i)).status,201);
  const blocked=await f.submit(5);
  assert.equal(blocked.status,429);assert.equal(blocked.headers.get('Retry-After'),'10');
  f.age(); assert.equal((await f.submit(5)).status,201);assert.equal(f.count(),6);
});
test('same project, URL aliases, classification changes and reviewed records cannot inflate counts',async()=>{
  const f=fixture();
  assert.equal((await f.submit(0)).status,201);
  f.db.exec("UPDATE ai_reports SET status='reviewed', submitted_at=datetime('now','-10 days')");
  assert.equal((await f.submit(0,{classification:'heavy',details:'new details'})).status,409);
  assert.equal((await f.submit(0,{game_link:'http://www.github.com/EXAMPLE/project-0/?ref=foo#readme'})).status,409);
  assert.equal((await f.submit(30)).status,409);
  assert.equal((await f.submit(34)).status,409);
  assert.equal(f.count(),1);
  assert.equal((await f.submit(31)).status,201); // different project sharing the same name
  assert.equal((await f.submit(32)).status,201);
  assert.equal((await f.submit(33)).status,201); // query identifies a distinct project
  assert.equal((await f.submit(0,{},'192.0.2.2')).status,201); // independent reporter
  assert.equal(f.count(),5);
});
test('concurrent duplicates and concurrent bursts are atomic', async()=>{
  const f=fixture();
  const duplicates=await Promise.all(Array.from({length:15},()=>f.submit(0)));
  assert.equal(duplicates.filter(r=>r.status===201).length,1);
  assert.equal(duplicates.filter(r=>r.status===409).length,14);
  const burst=await Promise.all(Array.from({length:10},(_,i)=>f.submit(i+1)));
  assert.equal(burst.filter(r=>r.status===201).length,4);
  assert.equal(burst.filter(r=>r.status===429).length,6);
  assert.equal(f.count(),5);
});
test('existing records remain unchanged and count against duplicates',async()=>{
  const f=fixture();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('192.0.2.1:tge-ai-reports-v1'));
  const hash=Buffer.from(digest).toString('hex');
  f.db.prepare("INSERT INTO ai_reports(game_title,game_link,classification,evidence_url,details,ip_hash,status,submitted_at) VALUES (?,?,?,?,?,?,?,?)").run('Old title','http://WWW.GITHUB.COM/Example/Project-0/releases/tag/v1/?ref=old#readme','none','','legacy details',hash,'reviewed','2025-01-01 00:00:00');
  const old=f.db.prepare('SELECT * FROM ai_reports').get();
  assert.equal((await f.submit(0)).status,409);
  assert.deepEqual(f.db.prepare('SELECT * FROM ai_reports').get(),old);
  assert.equal((await f.submit(1)).status,201);
});
test('honeypot, malformed and unlisted projects, invalid evidence, unavailable catalogue and missing IP',async()=>{
  const f=fixture();
  assert.equal((await f.submit(0,{website:'bot'})).status,200);
  for(const body of [{classification:'fake'},{game_title:'Invented'},{game_link:'https://bogus.example/'},{evidence_url:'javascript:alert(1)'},{details:'a'.repeat(2001)}]) assert.equal((await f.submit(0,body)).status,400);
  assert.equal((await f.submit(0,{},null)).status,403);
  f.env.ASSETS.fetch=async()=>new Response('Unavailable',{status:503});
  assert.equal((await f.submit(0)).status,503);
  assert.equal(f.count(),0);
});

test('normal build generates a current catalogue, including recent projects', async()=>{
  const dir=mkdtempSync(join(tmpdir(),'tge-ai-report-test-'));
  try {
    for(const path of ['tools','data'])mkdirSync(join(dir,path));
    for(const path of ['tools/generate_search_index.py','data/games.json'])
      copyFileSync(new URL('../'+path,import.meta.url),join(dir,path));
    execFileSync('python3',[join(dir,'tools/generate_search_index.py')],{env:{...process.env,INCLUDE_HIDDEN:'0'}});
    const raw=readFileSync(join(dir,'static/search-index.js'),'utf8');
    const all=JSON.parse(raw.slice('window.__GAME_INDEX__ = '.length,-1));
    const keys=new Set(all.map(g=>JSON.stringify([g.title,g.url])));
    const visible=JSON.parse(readFileSync(join(dir,'data/games.json'),'utf8')).filter(g=>!g.hidden&&g.title&&g.link);
    for(const game of visible)assert.ok(keys.has(JSON.stringify([game.title.trim(),game.link.trim()])),game.title);
    const f=fixture();
    f.env.ASSETS.fetch=async()=>new Response(raw);
    const projects=visible.filter(g=>g.category==='decompilations-recompilations'&&g.title.length<=120&&g.link.length<=500&&/^https?:/.test(g.link)).slice(0,12);
    for(const game of projects){
      assert.equal((await f.submit(0,{game_title:game.title,game_link:game.link})).status,201,game.title);
      f.age();
    }
    assert.equal(f.count(),12);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

const LIVE_HOST = 'thegamingemporium.com';
const GAME_API = 'https://api.github.com/repos/OldMcGroin/thegamingemporium/';

function catalogueGitHub(t, f, input, { onPut, access } = {}) {
  const blob = games => Buffer.from(JSON.stringify(games, null, 2) + '\n');
  const hash = bytes => createHash('sha1').update(bytes).digest('hex');
  let games = structuredClone(input);
  let current = blob(games);
  const versions = new Map();
  const commits = [];
  let conflicts = 0;
  f.env.GITHUB_TOKEN = 'test-token';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (access && url === 'https://test.cloudflareaccess.com/cdn-cgi/access/certs') {
      return Response.json({ keys: [access] });
    }
    assert.ok(url.startsWith(GAME_API), 'Unexpected network request');
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    const path = url.slice(GAME_API.length);
    if (path === 'contents/data/games.json?ref=main') {
      const sha = hash(current);
      versions.set(sha, current);
      return Response.json({ sha, encoding: 'none' });
    }
    if (path.startsWith('git/blobs/')) {
      const bytes = versions.get(path.slice('git/blobs/'.length));
      return Response.json({ content: bytes.toString('base64').match(/.{1,76}/g).join('\n'), encoding: 'base64' });
    }
    assert.equal(path, 'contents/data/games.json');
    assert.equal(options.method, 'PUT');
    const put = JSON.parse(options.body);
    assert.equal(put.branch, 'main');
    const blocked = await onPut?.(put);
    if (blocked) return Response.json({}, { status: blocked });
    if (put.sha !== hash(current)) {
      conflicts++;
      return Response.json({}, { status: 409 });
    }
    const before = current;
    current = Buffer.from(put.content, 'base64');
    games = JSON.parse(current.toString());
    commits.push({ before: before.toString(), after: current.toString(), message: put.message });
    return Response.json({ content: { sha: hash(current) } });
  });
  return { games: () => games, commits, conflicts: () => conflicts };
}

const gameRecord = (index, extra) => ({
  id: index + 100, title: catalogue[index].title, link: catalogue[index].url, ...extra
});
const insertHistorical = (f, index, classification = 'light', status = 'new') => Number(f.db.prepare(`
  INSERT INTO ai_reports (game_title, game_link, classification, evidence_url, details, ip_hash, status, submitted_at)
  VALUES (?, ?, ?, 'https://example.test/evidence', 'Original evidence details', 'legacy', ?, '2026-12-01 09:00:00')
`).run(catalogue[index].title, catalogue[index].url, classification, status).lastInsertRowid);
const report = (f, id) => f.db.prepare('SELECT * FROM ai_reports WHERE id=?').get(id);
const adminRequest = (route, method, jwt, body) => new Request(`https://${LIVE_HOST}/admin/ai-reports/${route}`, {
  method,
  headers: jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {},
  body: body && JSON.stringify(body)
});

function accessCredentials() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-access' };
  return {
    jwk,
    jwt(aud) {
      const now = Math.floor(Date.now() / 1000);
      const base64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
      const claims = {
        iss: 'https://test.cloudflareaccess.com', aud: [aud], iat: now, exp: now + 60
      };
      const unsigned = base64({ alg: 'RS256', kid: jwk.kid }) + '.' + base64(claims);
      return unsigned + '.' + sign('sha256', Buffer.from(unsigned), privateKey).toString('base64url');
    }
  };
}

test('live submission queues approval with the existing response, preserves evidence, and reviews after GitHub saves', async t => {
  const f = fixture();
  const initial = [
    gameRecord(0, { ai_usage: 'unknown', info: 'Pokémon 🕹️', series: ['Example'] }),
    gameRecord(1, { hidden: true, description: 'é'.repeat(600000), genre: 'Adventure' })
  ];
  const github = catalogueGitHub(t, f, initial, {
    onPut: () => assert.equal(report(f, 1).status, 'new')
  });
  const response = await f.submit(0, {
    evidence_url: 'https://example.test/evidence',
    details: 'Player supplied evidence',
    classification: 'heavy',
    game_id: 101
  }, '192.0.2.1', LIVE_HOST);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  const accepted = report(f, 1);
  assert.equal(accepted.status, 'new');
  await f.finish();
  assert.deepEqual({ ...report(f, 1) }, { ...accepted, status: 'reviewed' });
  assert.equal(accepted.evidence_url, 'https://example.test/evidence');
  assert.equal(accepted.details, 'Player supplied evidence');
  assert.deepEqual(github.games(), [{ ...initial[0], ai_usage: 'heavy' }, initial[1]]);
  assert.equal(github.commits.length, 1);
  assert.equal((await f.submit(0, {}, '192.0.2.1', LIVE_HOST)).status, 409);
});

test('preview and builds without the production marker never run automatic approval', async t => {
  const f = fixture();
  const github = catalogueGitHub(t, f, [gameRecord(0), gameRecord(1)]);
  const fetchAsset = f.env.ASSETS.fetch;
  f.env.ASSETS.fetch = req => new URL(req.url).pathname === '/tge-indexnow-deployment.json'
    ? Response.json({ branch: 'test/automatic-ai-report-approval', commit: 'a'.repeat(40) })
    : fetchAsset(req);
  assert.equal((await f.submit(0)).status, 201);
  assert.equal((await f.submit(1, {}, '192.0.2.1', LIVE_HOST)).status, 201);
  await f.finish();
  assert.equal(github.commits.length, 0);
  assert.equal(report(f, 1).status, 'new');
  assert.equal(report(f, 2).status, 'new');
});

test('concurrent approvals use a single claim per report and preserve other commits on GitHub conflict', async t => {
  const f = fixture();
  const first = insertHistorical(f, 0, 'heavy');
  const second = insertHistorical(f, 1, 'light');
  let arrivals = 0;
  const waitForTwoWrites = Promise.withResolvers();
  const github = catalogueGitHub(t, f, [gameRecord(0), gameRecord(1)], {
    async onPut() {
      if (++arrivals === 2) waitForTwoWrites.resolve();
      await waitForTwoWrites.promise;
    }
  });
  const results = await Promise.all([
    approveAutomatically(f.env, first),
    approveAutomatically(f.env, first),
    approveAutomatically(f.env, second)
  ]);
  assert.equal(results.filter(r => r.ok).length, 2);
  assert.equal(results.filter(r => r.skipped).length, 1);
  assert.equal(github.conflicts(), 1);
  assert.equal(github.commits.length, 2);
  assert.deepEqual(github.games().map(game => game.ai_usage), ['heavy', 'light']);
  assert.deepEqual([report(f, first).status, report(f, second).status], ['reviewed', 'reviewed']);
});

test('simultaneous conflicting reports for the same game are both applied without stale writes', async t => {
  const f = fixture();
  const github = catalogueGitHub(t, f, [gameRecord(0)]);
  const submitted = await Promise.all([
    f.submit(0, { classification: 'heavy' }, '192.0.2.1', LIVE_HOST),
    f.submit(0, { classification: 'none' }, '192.0.2.2', LIVE_HOST)
  ]);
  assert.deepEqual(submitted.map(response => response.status), [201, 201]);
  await f.finish();
  assert.deepEqual([report(f, 1).status, report(f, 2).status], ['reviewed', 'reviewed']);
  assert.deepEqual(new Set(github.commits.map(commit => JSON.parse(commit.after)[0].ai_usage)), new Set(['heavy', 'none']));
});

test('failed automatic attempts stay New and remain manually applicable through authenticated Apply Classification', async t => {
  const f = fixture();
  const access = accessCredentials();
  f.env.ACCESS_TEAM_DOMAIN = 'test.cloudflareaccess.com';
  f.env.ACCESS_AUD = 'administrator';
  f.env.AI_REPORT_BACKLOG_ACCESS_AUD = 'backlog-job';
  const id = insertHistorical(f, 0);
  const before = report(f, id);
  const logs = t.mock.method(console, 'error', () => {});
  let blocked = true;
  const github = catalogueGitHub(t, f, [gameRecord(0)], { onPut: () => blocked ? 500 : 0, access: access.jwk });
  assert.equal((await approveAutomatically(f.env, id)).ok, false);
  assert.deepEqual(report(f, id), before);
  assert.ok(logs.mock.calls.some(call => call.arguments[0] === 'Automatic AI report approval failed'));
  const adminJwt = access.jwt('administrator');
  const serviceJwt = access.jwt('backlog-job');
  assert.equal((await backlog({ request: adminRequest('backlog', 'POST', adminJwt), env: f.env })).status, 403);
  assert.equal((await apply({ request: adminRequest('apply', 'POST', serviceJwt, { id }), env: f.env })).status, 403);
  blocked = false;
  const skipped = await backlog({ request: adminRequest('backlog', 'POST', serviceJwt), env: f.env });
  assert.deepEqual(await skipped.json(), { ok: true, reviewed: 0, failed: 0, more: false });
  assert.equal(github.commits.length, 0);
  const manual = await apply({ request: adminRequest('apply', 'POST', adminJwt, { id }), env: f.env });
  assert.equal(manual.status, 200);
  assert.equal(report(f, id).status, 'reviewed');
  assert.equal(github.commits.length, 1);
});

test('authenticated backlog processes historical New rows in batches, preserving Reviewed and manually reopened rows', async t => {
  const f = fixture();
  const access = accessCredentials();
  f.env.ACCESS_TEAM_DOMAIN = 'test.cloudflareaccess.com';
  f.env.ACCESS_AUD = 'administrator';
  f.env.AI_REPORT_BACKLOG_ACCESS_AUD = 'backlog-job';
  const before = [insertHistorical(f, 0, 'none'), insertHistorical(f, 1, 'light'),
    insertHistorical(f, 2, 'heavy'), insertHistorical(f, 3, 'light')].map(id => report(f, id));
  const historical = report(f, insertHistorical(f, 0, 'light', 'reviewed'));
  const reopened = insertHistorical(f, 0, 'heavy', 'reviewed');
  const github = catalogueGitHub(t, f, [gameRecord(0), gameRecord(1, { ai_usage: 'light' }),
    gameRecord(2), gameRecord(3)], { access: access.jwk });
  assert.equal((await onRequestPatch({
    request: adminRequest('api', 'PATCH', null, { id: reopened, status: 'new' }), env: f.env
  })).status, 200);
  assert.equal((await backlog({ request: adminRequest('backlog', 'POST'), env: f.env })).status, 403);
  const invoke = async () => (await backlog({
    request: adminRequest('backlog', 'POST', access.jwt('backlog-job')), env: f.env
  })).json();
  assert.deepEqual(await invoke(), { ok: true, reviewed: 3, failed: 0, more: true });
  assert.deepEqual(await invoke(), { ok: true, reviewed: 1, failed: 0, more: false });
  assert.deepEqual(await invoke(), { ok: true, reviewed: 0, failed: 0, more: false });
  for (const row of before) assert.deepEqual({ ...report(f, row.id) }, { ...row, status: 'reviewed' });
  assert.deepEqual(report(f, historical.id), historical);
  assert.equal(report(f, reopened).status, 'new');
  assert.equal(github.commits.length, 3);
  const newReports = await onRequestGet({ request: adminRequest('api?status=new', 'GET'), env: f.env });
  assert.deepEqual((await newReports.json()).ai_reports.map(row => row.id), [reopened]);
  assert.equal((await onRequestDelete({
    request: adminRequest('api?id=' + reopened, 'DELETE'), env: f.env
  })).status, 200);
  assert.equal(report(f, reopened), undefined);
});

test('invalid classifications, ambiguous IDs and hidden or removed games stay New without a GitHub commit', async t => {
  const f = fixture();
  t.mock.method(console, 'error', () => {});
  const ids = [
    insertHistorical(f, 0, 'invalid'), insertHistorical(f, 1),
    insertHistorical(f, 2), insertHistorical(f, 3), insertHistorical(f, 4)
  ];
  const github = catalogueGitHub(t, f, [
    gameRecord(0), gameRecord(1, { id: -1 }), gameRecord(2, { hidden: true }),
    gameRecord(4), gameRecord(5, { id: 104 })
  ]);
  assert.deepEqual(await approvePendingReports(f.env), { reviewed: 0, failed: 3, more: true });
  assert.deepEqual(await approvePendingReports(f.env), { reviewed: 0, failed: 2, more: false });
  assert.ok(ids.every(id => report(f, id).status === 'new'));
  assert.equal(github.commits.length, 0);
});

test('if the Reviewed update fails after committing, the saved classification can be recovered without a second commit', async t => {
  const f = fixture();
  const id = insertHistorical(f, 0);
  const github = catalogueGitHub(t, f, [gameRecord(0)]);
  const prepare = f.env.SUGGESTIONS_DB.prepare;
  t.mock.method(console, 'error', () => {});
  f.env.SUGGESTIONS_DB.prepare = sql => {
    if (sql.includes("UPDATE ai_reports SET status='reviewed'")) throw Error('D1 unavailable');
    return prepare(sql);
  };
  const failedReview = await approveAutomatically(f.env, id);
  assert.ok(failedReview.warning);
  assert.equal(report(f, id).status, 'new');
  assert.equal(github.commits.length, 1);
  f.env.SUGGESTIONS_DB.prepare = prepare;
  assert.ok((await applyReport(f.env, id)).ok);
  assert.equal(report(f, id).status, 'reviewed');
  assert.equal(github.commits.length, 1);
});

// Dependency-free integration tests against real, disposable SQLite (Node >=22.13).
// No production endpoints, credentials, databases, or notifications are used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onRequestPost } from '../functions/submit-ai-report.js';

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
  const env = {
    ASSETS: { fetch: async req => {
      assert.equal(new URL(req.url).pathname, '/search-index.js');
      return new Response('window.__GAME_INDEX__ = ' + JSON.stringify(catalogue) + ';');
    }},
    SUGGESTIONS_DB: { prepare(sql) {
      return { bind(...args) {
        const stmt = db.prepare(sql);
        // SQLite's numbered parameters are named to Node's API.
        const params = Object.fromEntries(args.map((v,i) => [String(i+1),v]));
        return { run: async () => ({meta: {changes: Number(stmt.run(params).changes)}}),
          first: async () => stmt.get(params) };
      }};
    }}
  };
  const count = () => db.prepare('SELECT COUNT(*) n FROM ai_reports').get().n;
  const age = () => db.exec("UPDATE ai_reports SET submitted_at=datetime('now','-11 seconds')");
  const submit = async (i, override={}, ip='192.0.2.1') => {
    const game = catalogue[i];
    const headers = {'Content-Type':'application/json'};
    if (ip) headers['CF-Connecting-IP'] = ip;
    const request = new Request('https://preview.example.test/submit-ai-report', {
      method:'POST',headers,body:JSON.stringify({game_title:game.title,game_link:game.url,classification:'light',...override})
    });
    return onRequestPost({request,env,waitUntil:()=>assert.fail('Unexpected notification')});
  };
  return {db,env,count,age,submit};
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

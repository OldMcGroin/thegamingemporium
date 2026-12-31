// Disposable SQLite + real Pages handlers, with no production DB or email.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { registerHooks } from 'node:module';
import games from '../data/games.json' with { type: 'json' };
import overrides from '../data/hidden_overrides.json' with { type: 'json' };
// Node requires JSON import attributes, unlike the managed Pages bundler.
// Inject them only for the two catalogue imports in the real worker helper.
const catalogueModule = new URL('../functions/_shared/suggestion-catalogue.js', import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context);
    if (context.parentURL === catalogueModule &&
        ['../../data/games.json', '../../data/hidden_overrides.json'].includes(specifier)) {
      return { ...result, importAttributes: { type: 'json' } };
    }
    return result;
  }
});
const { projectKey, makeCatalogueIndex, listedProject } = await import('../functions/_shared/suggestion-catalogue.js');
const { onRequestPost: submit } = await import('../functions/submit-suggestion.js');
const { onRequestPost: legacy } = await import('../functions/api/suggestions.js');
const { onRequestPost: check } = await import('../functions/api/suggestion-check.js');
const { onRequestGet: inbox, onRequestPatch: patch } = await import('../functions/admin/suggestions/api.js');

const visible = games.find(g => g.category === 'decompilations-recompilations' && g.collection &&
  !g.hidden && !overrides[g.id] && /^https:\/\/github\.com\/[^/]+\/[^/?#]+\/?$/.test(g.link) && listedProject(g.link)?.page?.kind === 'game');
const hidden = games.find(g => g.hidden && listedProject(g.link) && !listedProject(g.link).page);
const abandonware = games.find(g => g.category === 'abandonware' && listedProject(g.link)?.page?.kind === 'category');
assert.ok(visible && hidden && abandonware);

function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../cloudflare/d1_schema_suggestions.sql', import.meta.url), 'utf8'));
  const env = { SUGGESTIONS_DB: { prepare(sql) {
    return { bind(...args) {
      const params = Object.fromEntries(args.map((v, i) => [String(i+1), v]));
      const stmt = db.prepare(sql);
      return { first: async () => stmt.get(params), all: async () => ({results:stmt.all(params)}),
        run: async () => ({meta:{changes:Number(stmt.run(params).changes)}}) };
    } };
  } }};
  const ctx = (path, body, method = 'POST', ip = '192.0.2.1') => ({
    env,
    request: new Request('https://example.test' + path, {method,
      headers:{'Content-Type':'application/json','CF-Connecting-IP':ip},
      ...(body === undefined ? {} : {body:JSON.stringify(body)})}),
    waitUntil: () => assert.fail('Unexpected email notification')
  });
  const payload = (link, extra = {}) => ({game_title:'Different title',game_link:link,category:'mods',...extra});
  const post = (handler, link, extra={}) => handler(ctx('/submit-suggestion',payload(link,extra)));
  const rows = () => db.prepare('SELECT * FROM suggestions ORDER BY id').all();
  const seed = (link, status='new') => db.prepare("INSERT INTO suggestions(game_title,game_link,category,status,ip_hash) VALUES('Old suggestion',?,'mods',?,'old')").run(link,status);
  return {db, env, ctx, post, rows, seed};
}

test('canonicalisation: GitHub case, release download, .git, tracking and harmless anchors', () => {
  const key = projectKey('https://github.com/Owner/Repo');
  for (const url of [
    'http://www.github.com/OWNER/REPO/?utm_source=x#readme',
    'https://github.com/owner/repo/releases/latest',
    'https://github.com/owner/repo/releases/tag/v2',
    'https://github.com/owner/repo/releases/download/v2/game.zip',
    'https://github.com/owner/repo.git', 'https://github.com/owner/repo?tab=readme-ov-file'
  ]) assert.equal(projectKey(url),key,url);
  assert.equal(projectKey('https://example.test/Project/?utm_medium=social&ref=reddit&id=3&lang=en'),
    projectKey('http://www.example.test/Project?lang=en&id=3#details'));
});
test('distinct forks, repositories, meaningful queries, case, monorepo projects and hash routes remain distinct', () => {
  for (const [a,b] of [
    ['https://github.com/owner/repo','https://github.com/fork/repo'],
    ['https://github.com/owner/repo','https://github.com/owner/repo2'],
    ['https://github.com/owner/repo/tree/main/a','https://github.com/owner/repo/tree/main/b'],
    ['https://example.test/game?id=1','https://example.test/game?id=2'],
    ['https://example.test/Game','https://example.test/game'],
    ['https://www.rinnegatamante.eu/vitadb/#/info/1384','https://www.rinnegatamante.eu/vitadb/#/info/1381'],
    ['https://example.test/a%2Fb','https://example.test/a/b']
  ]) assert.notEqual(projectKey(a),projectKey(b));
  assert.equal(projectKey('javascript:alert(1)'),'');
  assert.equal(projectKey('https://user:pass@example.test/'),'');
});
test('index prefers a visible detail page, respects hidden overrides, drafts and slug ownership', () => {
  const records = [
    {id:1,title:'Hidden',link:'https://example.test/a',hidden:true},
    {id:2,title:'Visible & Game',link:'https://example.test/a?utm_source=x',category:'mods'},
    {id:3,title:'Override',link:'https://example.test/b'},
    {id:4,title:'Draft',link:'https://example.test/c',draft:true},
    {id:5,title:'Old title',link:'https://example.test/d',slug:'stable-id'},
    {id:6,title:'Same',link:'https://example.test/e'},
    {id:7,title:'Same',link:'https://example.test/f',hidden:true}
  ];
  const idx = makeCatalogueIndex(records,{'3':true});
  assert.deepEqual(idx.get('example.test/a').page,{title:'Visible & Game',url:'/game/visible-game/',kind:'game'});
  for(const key of ['b','c','e','f']) assert.equal(idx.get('example.test/'+key).page,null);
  assert.equal(idx.get('example.test/d').page.url,'/game/stable-id/');
});
test('preflight and BOTH write endpoints reject a listed collection URL regardless of title/category', async () => {
  const f=fixture();
  const alias=visible.link.replace(/\/$/,'')+'/releases/tag/v99?utm_source=test';
  for (const handler of [check,submit,legacy]) {
    const res=await f.post(handler,alias);
    assert.equal(res.status,409);
    assert.equal(res.headers.get('Cache-Control'),'no-store');
    const body=await res.json();
    assert.equal(body.code,'project_already_listed');
    assert.deepEqual(body.existing,listedProject(visible.link).page);
  }
  assert.equal(f.rows().length,0);
});
test('hidden links return generic message, with no page/title; abandonware has category fallback', async () => {
  const f=fixture();
  for (const handler of [check,submit,legacy]) {
    const res=await f.post(handler,hidden.link);
    assert.equal(res.status,409);
    const data=await res.json();
    assert.equal('existing' in data,false);
    assert.equal(JSON.stringify(data).includes(hidden.title),false);
  }
  const r=await f.post(check,abandonware.link);
  assert.equal((await r.json()).existing.url,'/categories/abandonware/');
  assert.equal(f.rows().length,0);
});
test('new project with same title is accepted; existing seven-day duplicate, rate cap and honeypot remain', async () => {
  const f=fixture();
  const link='https://example.test/novel-project';
  assert.equal((await f.post(check,link)).status,200);
  assert.equal((await f.post(submit,link,{game_title:visible.title})).status,201);
  assert.equal((await f.post(submit,link,{game_title:visible.title})).status,409);
  assert.equal((await f.post(submit,'https://example.test/honeypot',{website:'bot'})).status,200);
  assert.equal((await f.post(submit,'https://example.test/bad-category',{category:'bad'})).status,400);
  assert.equal((await f.post(check,'file:///tmp/a')).status,400);
  for(let i=0;i<4;i++) assert.equal((await f.post(submit,'https://example.test/new-'+i)).status,201);
  assert.equal((await f.post(submit,'https://example.test/too-many')).status,429);
  assert.equal(f.rows().length,5);
});
test('inbox excludes listed records before 500 limit, preserves rows and exposes separate archive', async () => {
  const f=fixture();
  f.seed('https://example.test/new-project');
  f.seed('https://example.test/reviewed-project','reviewed');
  f.seed(hidden.link,'reviewed');
  for(let i=0;i<510;i++) f.seed(visible.link);
  const before=f.rows();
  for(const [status,expected] of [['new',1],['reviewed',1],['all',2],['listed',500]]) {
    const r=await inbox(f.ctx('/admin/suggestions/api?status='+status,undefined,'GET'));
    assert.equal(r.status,200);
    const {suggestions}=await r.json();
    assert.equal(suggestions.length,expected);
    for(const row of suggestions) assert.equal(Boolean(listedProject(row.game_link)),status==='listed');
  }
  assert.deepEqual(f.rows(),before);
  assert.equal((await patch(f.ctx('/admin/suggestions/api',{id:1,status:'reviewed'},'PATCH'))).status,200);
  assert.equal(f.rows()[0].status,'reviewed');
});
test('all valid catalogue URLs are recognised, including entries outside decomp/recomp', () => {
  for(const game of games) if(projectKey(game.link)) assert.ok(listedProject(game.link),game.title);
});

function frontend(responses) {
  const formData={game_title:'Title',game_link:visible.link,category:'mods',website:''};
  const calls=[], children=[];
  let submitEvent, resets=0;
  const message={className:'',classList:{add(){}},appendChild(node){children.push(node);},
    set textContent(value){this.value=value;children.length=0;},get textContent(){return this.value;}};
  const button={disabled:false,textContent:'Submit Suggestion'};
  const form={querySelector(selector){return selector.includes('message')?message:selector.includes('button')?button:{focus(){}};},
    addEventListener(event,fn){if(event==='submit')submitEvent=fn;},reset(){resets++;}};
  const modal={querySelectorAll(){return [];},hidden:true};
  const document={querySelector(selector){return selector.includes('modal')?modal:form;},querySelectorAll(){return [];},
    addEventListener(){},createElement(){return {};},createTextNode(text){return {text};}};
  vm.runInNewContext(readFileSync(new URL('../assets/js/suggestions.js',import.meta.url),'utf8'),{
    document,FormData:class{entries(){return Object.entries(formData);}},setTimeout(){},
    fetch:async(url,options)=>{calls.push({url,options});return responses.shift();}
  });
  return {run:()=>submitEvent({preventDefault(){}}),calls,children,message,button,resets:()=>resets};
}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status});
test('frontend blocks duplicate, renders safe clickable link and retains fields',async()=>{
  const body={code:'project_already_listed',message:'Already listed',existing:listedProject(visible.link).page};
  const f=frontend([json(body,409)]);
  await f.run();
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].url,'/api/suggestion-check');
  assert.equal(f.children[1].href,body.existing.url);
  assert.equal(f.resets(),0);
  assert.equal(f.button.disabled,false);
});
test('frontend handles duplicate from actual submit after a successful preflight; blocks unsafe link',async()=>{
  const f=frontend([json({ok:true}),json({code:'project_already_listed',message:'Already listed',existing:{url:'//evil.test/',title:'bad'}},409)]);
  await f.run();
  assert.equal(f.calls[1].url,'/submit-suggestion');
  assert.equal(f.children.length,0);
  assert.equal(f.resets(),0);
});
test('frontend submits a novel project normally; failed check does not report success',async()=>{
  const ok=frontend([json({ok:true}),json({ok:true},201)]); await ok.run();
  assert.equal(ok.resets(),1);
  const failed=frontend([json({},503)]);await failed.run();
  assert.equal(failed.calls.length,1);
  assert.equal(failed.resets(),0);
});

test('stale suggestion form category is saved under the active category', async()=>{
 const f=fixture();
 const r=await f.post(submit,'https://example.test/legacy-port-category',{category:'console-to-pc-port'});
 assert.equal(r.status,201);
 assert.equal(f.rows()[0].category,'decompilations-recompilations');
});

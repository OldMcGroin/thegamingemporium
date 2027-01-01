// Local mocks only: no production requests, credentials, writes or drafts.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
import {onRequestGet,onRequestPost} from '../functions/admin/game-manager/publish.js';

const source=readFileSync(new URL('../static/admin/game-manager/review-publish.js',import.meta.url),'utf8');
const game=(id,extra={})=>({id,title:'Local fixture '+id,category:'decompilations-recompilations',link:'https://example.test/'+id,release_platforms:[],hidden:false,...extra});
const published=g=>({...g,date_added:'2026-12-03'});
const fixtures=Array.from({length:9},(_,i)=>game(100+i));
const clone=x=>JSON.parse(JSON.stringify(x));
function browser({baseline=[],drafts=fixtures,remote=fixtures.map(published),fail=false}={}){
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.style={};this.listeners={};}
  append(...children){this.children.push(...children)}
  replaceChildren(){this.children=[]}
  addEventListener(name,fn){this.listeners[name]=fn}
  insertAdjacentElement(_,el){this.children.push(el)}
  scrollIntoView(){}
 }
 const toolbar=new Element('toolbar');
 let storage=JSON.stringify({games:clone(drafts),collections:[],extra:'preserve'});
 const baselineCopy=clone(baseline),games=clone(baseline);
 for(const d of clone(drafts)){const i=games.findIndex(g=>g.id===d.id);if(i<0)games.push(d);else games[i]={...games[i],...d};}
 const requests=[];
 const fetch=async(url,options)=>{requests.push([url,options]);if(url.includes('gameIds=')){
  if(fail)return new Response(JSON.stringify({ok:false,message:'offline'}),{status:502});
  const ids=new URL('https://example.test'+url).searchParams.get('gameIds').split(',').map(Number);
  return Response.json({ok:true,branch:'main',records:remote.filter(g=>ids.includes(g.id))});
 }return Response.json({ok:true,branch:'main',enabled:true});};
 const context={console,document:{createElement:t=>new Element(t),querySelector:()=>toolbar,getElementById:()=>null},window:{},localStorage:{getItem:()=>storage,setItem:(_,v)=>storage=v},baseline:baselineCopy,games,collections:[],baselineCollections:[],fetch,alert(){},confirm:()=>false};
 vm.runInNewContext(source,context);
 const nodes=(el)=>[el,...el.children.flatMap(nodes)];
 return {review:()=>toolbar.children[0].listeners.click(),text:()=>nodes(toolbar).map(x=>x.textContent||'').join('\n'),buttons:()=>nodes(toolbar).filter(x=>x.tagName==='button'),storage:()=>JSON.parse(storage),requests};
}
test('nine committed games on stale deployment: count zero, no publish buttons, preserve all draft records',async()=>{
 const b=browser();await b.review();assert.match(b.text(),/0 local changes found/);assert.match(b.text(),/9 game drafts already committed.*9 awaiting/);
 assert.equal(b.storage().games.length,9);assert.equal(b.buttons().filter(x=>x.textContent==='Publish this game').length,0);
 assert.equal(b.requests.every(([,o])=>!o.method||o.method==='GET'),true);
});
test('fresh deployment clears only exact matches, preserves other browser data and unpublished drafts',async()=>{
 const other=game(200);const b=browser({baseline:fixtures.map(published),drafts:[...fixtures,other]});
 await b.review();assert.match(b.text(),/1 local changes found/);assert.deepEqual(b.storage().games,[other]);assert.equal(b.storage().extra,'preserve');
 assert.equal(b.buttons().find(x=>x.textContent==='Publish this game').disabled,false);
});
test('same identifier with different title, URL or fields is never treated as published',async()=>{
 const b=browser({drafts:[game(100,{title:'Different'}),game(101,{link:'https://example.test/other'}),game(102,{hidden:true})]});
 await b.review();assert.match(b.text(),/3 local changes found/);assert.equal(b.storage().games.length,3);
 assert.equal(b.buttons().filter(x=>x.textContent==='Publish this game').every(x=>x.disabled),true);
});
test('failed verification preserves drafts and disables retry',async()=>{
 const b=browser({fail:true});await b.review();assert.match(b.text(),/9 local changes found/);assert.equal(b.storage().games.length,9);
 assert.match(b.text(),/Could not reconcile/);assert.equal(b.buttons().filter(x=>x.textContent==='Publish this game').every(x=>x.disabled),true);
});
test('existing published record can still be edited, but stale conflicting edit cannot',async()=>{
 const base=published(game(100)),draft={...base,title:'New title'};
 for(const outdated of [false,true]){
  const b=browser({baseline:[base],drafts:[draft],remote:[outdated?{...base,hidden:true}:base]});
  await b.review();assert.equal(b.buttons().find(x=>x.textContent==='Publish this game').disabled,outdated);
  assert.equal(b.storage().games.length,1);
 }
});
test('blank or omitted artwork in a stale X draft is not treated as removal in Review & Publish',async()=>{
 const base=published(game(100,{source_import:'x-text',image:'/Images/Games/manager-100-0123456789abcdef.webp'}));
 for(const image of ['',undefined]){
  const draft={...base,collection:'example',image};
  const b=browser({baseline:[base],drafts:[draft],remote:[base]});
  await b.review();
  assert.match(b.text(),/1 local changes found/);
  assert.match(b.text(),/collection/);
  assert.doesNotMatch(b.text(),/manager-100-0123456789abcdef/);
  assert.equal(b.buttons().find(x=>x.textContent==='Publish this game').disabled,false);
 }
});
test('authentication rejects missing credentials before any GitHub lookup',async()=>{
 const env={ACCESS_TEAM_DOMAIN:'example.cloudflareaccess.com',ACCESS_AUD:'test',GAME_MANAGER_ADMIN_EMAIL:'admin@example.test',GAME_MANAGER_GITHUB_BRANCH:'main',GAME_MANAGER_PUBLISH_ENABLED:'true',GAME_MANAGER_PRODUCTION_APPROVED:'true'};
 const request=new Request('https://example.test/admin/game-manager/publish?gameIds=100');
 assert.equal((await onRequestGet({request,env})).status,403);
 assert.equal((await onRequestPost({request:new Request(request.url,{method:'POST'}),env})).status,403);
});
test('authenticated reconciliation requests only selected data, verifies gates and errors, never writes',async()=>{
 const {privateKey,publicKey}=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',publicKey);jwk.kid='fixture';
 const env={ACCESS_TEAM_DOMAIN:'example.cloudflareaccess.com',ACCESS_AUD:'test',GAME_MANAGER_ADMIN_EMAIL:'admin@example.test',GAME_MANAGER_GITHUB_BRANCH:'main',GAME_MANAGER_PUBLISH_ENABLED:'true',GAME_MANAGER_PRODUCTION_APPROVED:'true',GITHUB_TOKEN:'fixture'};
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000);
 const jwtBase=enc({alg:'RS256',kid:jwk.kid})+'.'+enc({iss:'https://'+env.ACCESS_TEAM_DOMAIN,aud:env.ACCESS_AUD,email:env.GAME_MANAGER_ADMIN_EMAIL,iat:now,exp:now+300});
 const token=jwtBase+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,new TextEncoder().encode(jwtBase))).toString('base64url');
 const get=(ids,e=env)=>onRequestGet({request:new Request('https://example.test/admin/game-manager/publish?gameIds='+ids,{headers:{'Cf-Access-Jwt-Assertion':token}}),env:e});
 const originalFetch=globalThis.fetch;let records=fixtures.map(published),failure=false,reads=0;
 globalThis.fetch=async(url,options={})=>{
  assert.equal(options.method??'GET','GET');
  if(url.includes('/cdn-cgi/access/certs'))return Response.json({keys:[jwk]});
  if(url.includes('/contents/static/Images/Series/')){
   assert.ok(url.endsWith('?ref=main'));
   return url.includes('/army-of-two.webp?')?Response.json({sha:'b'.repeat(40)}):Response.json({}, {status:404});
  }
  reads++;assert.ok(url.includes('/contents/data/games.json?ref=main'));
  if(failure)return new Response('{}',{status:502});
  return Response.json({sha:'a'.repeat(40),encoding:'base64',content:Buffer.from(JSON.stringify(records)).toString('base64')});
 };
 try{
  const r=await get('100,108');assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.deepEqual((await r.json()).records,[records[0],records[8]]);
  assert.equal((await get('100,100')).status,400);assert.equal((await get('0')).status,400);
  assert.equal((await get('100',{...env,GAME_MANAGER_PRODUCTION_APPROVED:'false'})).status,403);
  assert.equal(reads,1);
  const seriesStatus=slug=>onRequestGet({request:new Request('https://example.test/admin/game-manager/publish?seriesSlug='+slug,{headers:{'Cf-Access-Jwt-Assertion':token}}),env});
  assert.deepEqual(await (await seriesStatus('army-of-two')).json(),{ok:true,branch:'main',sha:'b'.repeat(40),exists:true});
  assert.deepEqual(await (await seriesStatus('astro-bot')).json(),{ok:true,branch:'main',sha:null,exists:false});
  assert.equal(reads,1);
  records=[records[0],records[0]];assert.equal((await get('100')).status,409);
  failure=true;assert.equal((await get('100')).status,502);
 }finally{globalThis.fetch=originalFetch;}
});
test('authenticated POST commits nine distinct games, and retrying the same ID never creates another commit',async()=>{
 const {privateKey,publicKey}=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',publicKey);jwk.kid='local';
 const env={ACCESS_TEAM_DOMAIN:'example.cloudflareaccess.com',ACCESS_AUD:'fixture',GAME_MANAGER_ADMIN_EMAIL:'admin@example.test',GAME_MANAGER_GITHUB_BRANCH:'main',GAME_MANAGER_PUBLISH_ENABLED:'true',GAME_MANAGER_PRODUCTION_APPROVED:'true',GITHUB_TOKEN:'fixture'};
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000);
 const base=enc({alg:'RS256',kid:jwk.kid})+'.'+enc({iss:'https://'+env.ACCESS_TEAM_DOMAIN,aud:env.ACCESS_AUD,email:env.GAME_MANAGER_ADMIN_EMAIL,iat:now,exp:now+300});
 const token=base+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,new TextEncoder().encode(base))).toString('base64url');
 const originalFetch=globalThis.fetch;
 const sha='a'.repeat(40);let records=[],staged=[],commits=0,patches=0,treeEntries=[],seriesArtworkReads=[];
 globalThis.fetch=async(url,options={})=>{
  const method=options.method??'GET';
  if(url.includes('/cdn-cgi/access/certs'))return Response.json({keys:[jwk]});
  if(url.includes('/contents/data/games.json?ref='))return Response.json({sha,encoding:'base64',content:Buffer.from(JSON.stringify(records)).toString('base64')});
  if(url.includes('/contents/data/collections.json?ref=')){
   assert.equal(new URL(url).searchParams.get('ref'),sha); // exact commit, not mutable main
   return Response.json({sha,encoding:'base64',content:Buffer.from(JSON.stringify([{name:'Existing game',slug:'existing-game',enabled:true}])).toString('base64')});
  }

  if(url.includes('/git/ref/heads/main'))return Response.json({object:{sha}});
  if(url.includes('/git/commits/')&&method==='GET')return Response.json({tree:{sha}});
  if(url.includes('/contents/static/Images/Games/manager-'))return new Response('{}',{status:404});
  if(url.includes('/contents/static/Images/Series/')){
   assert.equal(new URL(url).searchParams.get('ref'),sha);
   seriesArtworkReads.push(new URL(url).pathname.split('/').at(-1));
   if(url.includes('/existing-logo.png?'))return Response.json({sha});
   if(url.includes('/unknown-logo.webp?'))return new Response('{}',{status:503});
   return new Response('{}',{status:404});
  }
  if(url.endsWith('/git/blobs')&&method==='POST'){
   const body=JSON.parse(options.body);
   if(body.encoding==='utf-8')staged=JSON.parse(body.content);
   else assert.equal(body.encoding,'base64');
   return Response.json({sha});
  }
  if(url.endsWith('/git/trees')&&method==='POST'){treeEntries=JSON.parse(options.body).tree;return Response.json({sha});}
  if(url.endsWith('/git/commits')&&method==='POST'){commits++;return Response.json({sha});}
  if(url.endsWith('/git/refs/heads/main')&&method==='PATCH'){assert.equal(JSON.parse(options.body).force,false);patches++;records=staged;return Response.json({object:{sha}});}
  assert.fail('Unexpected mocked request '+url);
 };
 const submit=record=>onRequestPost({request:new Request('https://example.test/admin/game-manager/publish',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':token},body:JSON.stringify({type:'game',action:'create',record})}),env});
 try{
  for(const g of fixtures){const r=await submit(g);assert.equal(r.status,200);const result=await r.json();assert.equal(result.record.id,g.id);assert.match(result.record.date_added,/^\d{4}-\d{2}-\d{2}$/);assert.equal(result.commit,sha);}
  assert.equal(records.length,9);assert.equal(commits,9);assert.equal(patches,9);
  const retry=await submit(fixtures[8]);assert.equal(retry.status,409);assert.equal((await retry.json()).code,'IDENTIFIER_CONFLICT');assert.equal(records.length,9);assert.equal(commits,9);assert.equal(patches,9);
  const conflicting=await submit({...fixtures[8],title:'Conflicting record'});assert.equal(conflicting.status,409);assert.equal(records[8].title,fixtures[8].title);assert.equal(patches,9);
  const collision=game(999,{title:fixtures[0].title});
  const created=await submit(collision);assert.equal(created.status,200);
  assert.equal((await created.json()).record.page_slug,'local-fixture-100-999');
  assert.equal(records[0].page_slug,'local-fixture-100');
  const previous=records.at(-1);
  const renamed=await onRequestPost({request:new Request('https://example.test/admin/game-manager/publish',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':token},body:JSON.stringify({type:'game',action:'update',before:previous,record:{...previous,title:'Renamed project',page_slug:'attempt-to-steal'}})}),env});
  assert.equal(renamed.status,200);assert.equal((await renamed.json()).record.page_slug,previous.page_slug);
  // Imported posts use the exact same atomic publisher, but block all aliases
  // and repeated source posts independently of the normal duplicate override.
  const source='https://x.com/TheEmporium83/status/123456789';
  const imported=game(1001,{link:'https://github.com/example/project',source_x_post:source});
  const importedResponse=await submit(imported);
  assert.equal(importedResponse.status,200);
  assert.equal((await importedResponse.json()).record.source_x_post,source);
  const oldPatches=patches;
  for(const record of [
    game(1002,{link:'https://github.com/example/project/releases/tag/v1',source_x_post:'https://x.com/TheEmporium83/status/123456790'}),
    game(1003,{link:'https://github.com/example/other',source_x_post:source})
  ]){
   const response=await onRequestPost({request:new Request('https://example.test/admin/game-manager/publish',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':token},body:JSON.stringify({type:'game',action:'create',record,allowDuplicateUrl:true})}),env});
   assert.equal(response.status,409);assert.equal((await response.json()).code,'X_IMPORT_DUPLICATE');
  }
  assert.equal(patches,oldPatches);
  // No X link is needed for free pasted-text imports; the new marker still
  // enforces project/release-alias duplicates server-side.
  const textOnly=game(1004,{link:'https://github.com/example/free-text',source_import:'x-text',source_x_post:'',series:'Halo'});
  const textResponse=await submit(textOnly);assert.equal(textResponse.status,200);
  const textPublished=(await textResponse.json()).record;
  assert.equal(textPublished.source_import,'x-text');
  assert.equal(textPublished.series,'Halo');
  assert.equal(records.at(-1).series,'Halo');
  const textDuplicate=await submit(game(1005,{link:'https://github.com/example/free-text/releases/latest',source_import:'x-text',source_x_post:''}));
  assert.equal(textDuplicate.status,409);
  assert.equal((await textDuplicate.json()).code,'X_IMPORT_DUPLICATE');
  assert.equal(patches,oldPatches+1);
  const colliding=game(1006,{title:textOnly.title,link:'https://github.com/example/distinct-project',source_import:'x-text'});
  const conflict=await submit(colliding);
  assert.equal(conflict.status,409);
  const conflictResult=await conflict.json();
  assert.equal(conflictResult.code,'X_IMPORT_TITLE_CONFLICT');
  assert.equal(conflictResult.suggestedTitle,textOnly.title+' 2');
  assert.equal(patches,oldPatches+1);
  const renamedImport=await submit({...colliding,title:conflictResult.suggestedTitle});
  assert.equal(renamedImport.status,200);
  assert.equal(patches,oldPatches+2);
  const collectionImport=game(1007,{source_import:'x-text',collection:'existing-game'});
  const collectionResponse=await submit(collectionImport);
  assert.equal(collectionResponse.status,200);
  assert.equal((await collectionResponse.json()).record.collection,'existing-game');
  assert.equal(records.at(-1).collection,'existing-game');
  assert.equal(patches,oldPatches+3);
  const missingCollection=await submit(game(1008,{source_import:'x-text',collection:'deleted-collection'}));
  assert.equal(missingCollection.status,409);
  assert.equal((await missingCollection.json()).code,'X_IMPORT_COLLECTION_MISSING');
  const unrelatedCategory=await submit(game(1009,{source_import:'x-text',category:'mods',collection:'existing-game'}));
  assert.equal(unrelatedCategory.status,400);
  assert.equal((await unrelatedCategory.json()).code,'X_IMPORT_COLLECTION_INVALID');
  assert.equal(patches,oldPatches+3);
  const baseTitle='Halo 2 Recompilation',collection='existing-game';
  for(const [id,title] of [[1010,baseTitle],[1011,baseTitle+' 2'],[1012,baseTitle+' 4']]){
   const r=await submit(game(id,{title,collection,source_import:'x-text'}));
   assert.equal(r.status,200);
  }
  for(const [id,title] of [[1013,baseTitle],[1014,baseTitle+' 4']]){
   const conflict=await submit(game(id,{title,collection,source_import:'x-text'}));
   assert.equal(conflict.status,409);
   const body=await conflict.json();
   assert.equal(body.code,'X_IMPORT_TITLE_CONFLICT');
   assert.equal(body.suggestedTitle,baseTitle+' 5');
  }
  assert.equal(patches,oldPatches+6);
  // Cross-category imports may reuse both the exact project URL and the
  // source post. Same-category aliases and unrelated projects still fail.
  const second=game(1015,{category:'android-ports',link:imported.link,source_import:'x-text',source_x_post:source,series:'Metal Slug'});
  const secondResponse=await submit(second);assert.equal(secondResponse.status,200);
  assert.equal((await secondResponse.json()).record.series,'Metal Slug');
  assert.equal(records.at(-1).category,'android-ports');
  assert.equal(records.at(-1).series,'Metal Slug');
  const sameCategory=await submit(game(1016,{category:'android-ports',link:imported.link+'/releases/latest',source_import:'x-text'}));
  assert.equal(sameCategory.status,409);assert.equal((await sameCategory.json()).code,'X_IMPORT_DUPLICATE');
  const unrelatedPost=await submit(game(1017,{category:'mods',link:'https://github.com/example/unrelated',source_import:'x-text',source_x_post:source}));
  assert.equal(unrelatedPost.status,409);assert.equal((await unrelatedPost.json()).code,'X_IMPORT_DUPLICATE');
  const third=game(1018,{category:'browser-based',link:imported.link+'/releases/tag/v1',source_import:'x-text',source_x_post:source});
  assert.equal((await submit(third)).status,200);
  const textAcross=game(1019,{category:'mods',link:textOnly.link,source_import:'x-text'});
  assert.equal((await submit(textAcross)).status,200);
  const normal=await submit(game(1020,{category:'open-source',link:imported.link}));
  assert.equal(normal.status,409);assert.equal((await normal.json()).code,'DUPLICATE_PROJECT_URL');
  assert.equal(patches,oldPatches+9);
  // Import with real WebP-header bytes; then change the collection, without
  // sending the original browser-local image bytes again.
  const path='/Images/Games/manager-1030-0123456789abcdef.webp';
  const picture={mime:'image/webp',base64:Buffer.from('RIFF1234WEBPVP8 '+ '0'.repeat(40)).toString('base64')};
  const request=body=>onRequestPost({request:new Request('https://example.test/admin/game-manager/publish',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':token},body:JSON.stringify(body)}),env});
  const create=await request({type:'game',action:'create',record:game(1030,{source_import:'x-text',image:path}),imageUpload:picture});
  assert.equal(create.status,200);
  assert.ok(treeEntries.some(x=>x.path==='static'+path));
  let saved=(await create.json()).record;
  for(const image of [path,'',undefined]){
   const edit=await request({type:'game',action:'update',before:saved,record:{...saved,image,collection:'existing-game',hidden:!saved.hidden}});
   assert.equal(edit.status,200);
   saved=(await edit.json()).record;
   assert.equal(saved.image,path);
   assert.equal(saved.collection,'existing-game');
   assert.equal(treeEntries.length,1); // only catalogue; no image upload
  }
  const replacement='/Images/Games/manager-1030-fedcba9876543210.webp';
  const priorPatches=patches;
  const unsafe=await request({type:'game',action:'update',before:saved,record:{...saved,image:replacement}});
  assert.equal(unsafe.status,409);
  assert.equal((await unsafe.json()).code,'GAME_ARTWORK_UPLOAD_REQUIRED');
  assert.equal(patches,priorPatches);
  const replace=await request({type:'game',action:'update',before:saved,record:{...saved,image:replacement},imageUpload:picture});
  assert.equal(replace.status,200);
  assert.equal((await replace.json()).record.image,replacement);
  assert.ok(treeEntries.some(x=>x.path==='static'+replacement));
  // Public series eligibility mirrors the generated index: first visible
  // entry does not qualify; hidden records don't count; two categories do.
  const beforeArtworkReads=seriesArtworkReads.length;
  const fateFirst=await submit(game(1040,{series:'Fate',source_import:'x-text'}));
  assert.equal(fateFirst.status,200);assert.equal((await fateFirst.json()).seriesArtworkReminder,undefined);
  const hiddenFate=await submit(game(1041,{series:'Fate',hidden:true}));
  assert.equal(hiddenFate.status,200);assert.equal((await hiddenFate.json()).seriesArtworkReminder,undefined);
  assert.equal(seriesArtworkReads.length,beforeArtworkReads);
  const fateSecond=await submit(game(1042,{category:'console-ports',series:'Fate',source_import:'x-text',link:'https://example.test/1040'}));
  assert.equal(fateSecond.status,200);const fateResult=await fateSecond.json();
  assert.equal(fateResult.record.series,'Fate');
  assert.equal(fateResult.seriesArtworkReminder.status,'missing');assert.equal(fateResult.seriesArtworkReminder.count,2);
  assert.match(fateResult.seriesArtworkReminder.message,/Series artwork needed: Fate/);
  assert.deepEqual(seriesArtworkReads.slice(beforeArtworkReads).sort(),['fate.jpg','fate.png','fate.webp']);
  assert.equal(treeEntries.length,1); // no logo created or replaced
  const fateThird=await submit(game(1043,{series:'Fate'}));assert.equal(fateThird.status,200);assert.equal((await fateThird.json()).seriesArtworkReminder,undefined);
  for(const [id,name,wanted] of [[1050,'Existing Logo',undefined],[1060,'Unknown Logo','unknown'],[1070,'LEGO',undefined],[1080,"The Cats & Dog’s", 'missing']]){
   const first=await submit(game(id,{series:name}));
   assert.equal(first.status,200);assert.equal((await first.json()).seriesArtworkReminder,undefined);
   const second=await submit(game(id+1,{series:name}));
   assert.equal(second.status,200);const result=await second.json();
   assert.equal(result.seriesArtworkReminder?.status,wanted);
   if(id===1080)assert.equal(result.seriesArtworkReminder.slug,'cats-and-dogs');
  }
  // Existing game reassignment via normal Review & Publish also qualifies.
  const old=records.find(g=>g.id===1043);
  assert.equal((await submit(game(1090,{series:'New Series'}))).status,200);
  const move=await request({type:'game',action:'update',before:old,record:{...old,series:'New Series'}});
  assert.equal(move.status,200);assert.equal((await move.json()).seriesArtworkReminder.status,'missing');







 }finally{globalThis.fetch=originalFetch;}
});

test('server-assigned page slug reconciles without losing draft while deployment is stale',async()=>{
 const draft=game(501),remote={...published(draft),page_slug:'local-fixture-501'};
 const stale=browser({drafts:[draft],remote:[remote]});await stale.review();
 assert.match(stale.text(),/0 local changes found/);
 assert.equal(stale.storage().games.length,1);
 const deployed=browser({baseline:[remote],drafts:[draft],remote:[remote]});await deployed.review();
 assert.match(deployed.text(),/0 local changes found/);
 assert.equal(deployed.storage().games.length,0);
});


test('published artwork preview loads the saved path even if IndexedDB has been cleared or stalls',async()=>{
 const html=readFileSync(new URL('../static/admin/game-manager/index.html',import.meta.url),'utf8');
 const start=html.indexOf('async function showExistingGameArtwork(g){');
 const end=html.indexOf('\nfunction nextUniqueGameId()',start);
 assert.ok(start>=0&&end>start);
 const path='/Images/Games/manager-100-0123456789abcdef.webp';
 const g=game(100,{source_import:'x-text',image:path});
 let pendingReads=0;
 const target={replaceChildren(img){this.img=img;img.parentNode=this}};
 const context={
  editing:100,baseline:[g],$:()=>target,slug:s=>s.toLowerCase(),document:{createElement:()=>({})},
  window:{tgeGetImageUpload:()=>{pendingReads++;return new Promise(()=>{})}},
  Date,setTimeout,clearTimeout,console
 };
 vm.createContext(context);
 vm.runInContext(html.slice(start,end),context);
 await context.showExistingGameArtwork(g);
 assert.equal(pendingReads,0);
 assert.equal(target.img.src,path);
 target.img.onerror();
 assert.match(target.img.src,/\?artworkRetry=\d+$/);
 target.img.onerror();
 assert.equal(target.img.src,'https://raw.githubusercontent.com/OldMcGroin/thegamingemporium/main/static'+path);
 target.img.onerror();
 assert.match(target.textContent,/saved artwork is retained/);
 assert.equal(g.image,path);
});

test('local artwork preview still loads draft bytes, and late image failures never overwrite a replacement selection',async()=>{
 const html=readFileSync(new URL('../static/admin/game-manager/index.html',import.meta.url),'utf8');
 const start=html.indexOf('async function showExistingGameArtwork(g){');
 const end=html.indexOf('\nfunction nextUniqueGameId()',start);
 const g=game(101,{image:'/Images/Games/manager-101-0123456789abcdef.webp'});
 const target={replaceChildren(img){this.img=img;img.parentNode=this}};
 const context={editing:101,baseline:[],$:()=>target,slug:s=>s.toLowerCase(),document:{createElement:()=>({})},window:{tgeGetImageUpload:async()=>({base64:'fixture'})},Date,setTimeout,clearTimeout,console};
 vm.createContext(context);
 vm.runInContext(html.slice(start,end),context);
 await context.showExistingGameArtwork(g);
 assert.equal(target.img.src,'data:image/webp;base64,fixture');
 const old=target.img;
 old.parentNode=null;
 target.textContent='Replacement artwork';
 old.onerror();
 assert.equal(target.textContent,'Replacement artwork');
});

test('public game artwork retries the exact uploaded path on transient failures before the placeholder',()=>{
 const source=readFileSync(new URL('../assets/js/game-artwork-retry.js',import.meta.url),'utf8');
 const tasks=[],window={};
 vm.runInNewContext(source,{window,Date,setTimeout:(run,delay)=>tasks.push({run,delay})});
 const original='/Images/Games/manager-5640-b5b7d247f0fe5012.webp';
 const img={src:original,dataset:{},naturalWidth:0,isConnected:true,getAttribute(){return this.src}};
 assert.equal(window.tgeRetryGameArtwork(img),true);
 assert.equal(img.src,original);
 assert.equal(tasks[0].delay,250);
 tasks.shift().run();
 assert.match(img.src,/^\/Images\/Games\/manager-5640-b5b7d247f0fe5012\.webp\?tgeArtworkRetry=\d+-1$/);
 assert.equal(window.tgeRetryGameArtwork(img),true);
 assert.equal(tasks[0].delay,1800);
 tasks.shift().run();
 assert.match(img.src,/\?tgeArtworkRetry=\d+-2$/);
 assert.equal(window.tgeRetryGameArtwork(img),false);
 assert.equal(tasks.length,0);
 // Legacy slug or genuinely missing artwork does not repeatedly retry.
 for(const path of ['/Images/Games/shadow-tower-recompilation.webp','/Images/placeholder.jpg','https://other.example/manager-5640-b5b7d247f0fe5012.webp']){
  const legacy={...img,src:path,dataset:{}};
  assert.equal(window.tgeRetryGameArtwork(legacy),false);
 }
});

test('public retries never overwrite a recovered image or an image that changed while waiting',()=>{
 const src=readFileSync(new URL('../assets/js/game-artwork-retry.js',import.meta.url),'utf8');
 const tasks=[],window={};
 vm.runInNewContext(src,{window,Date,setTimeout:(run)=>tasks.push(run)});
 const path='/Images/Games/manager-5640-b5b7d247f0fe5012.webp';
 for(const change of [img=>{img.naturalWidth=1079},img=>{img.src='/Images/Games/manager-5640-61bc379e34152da2.webp'},img=>{img.isConnected=false}]){
  const img={src:path,dataset:{},naturalWidth:0,isConnected:true,getAttribute(){return this.src}};
  assert.equal(window.tgeRetryGameArtwork(img),true);
  change(img);const expected=img.src;
  tasks.shift()();
  assert.equal(img.src,expected);
 }
 const layout=readFileSync(new URL('../layouts/_default/baseof.html',import.meta.url),'utf8');
 assert.ok(layout.indexOf('game-artwork-retry.js')<layout.indexOf('</head>'));
 for(const path of ['../layouts/partials/game-card.html','../layouts/game/single.html']){
  const layout=readFileSync(new URL(path,import.meta.url),'utf8');
  assert.match(layout,/onerror="[^\n]*tgeRetryGameArtwork\(this\)[^\n]*placeholder\.jpg/);
 }
});

// Regression coverage for Series artwork review and publishing.
{
const source=readFileSync(new URL('../static/admin/game-manager/review-publish.js',import.meta.url),'utf8');
const artwork=(suffix)=>'data:image/webp;base64,'+Buffer.from('RIFF0000WEBP'+suffix).toString('base64');
const hash=image=>{
 const bytes=Buffer.from(image.split(',')[1],'base64');
 return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
};
const army={name:'Army of Two',image:artwork('army'),sourceImage:artwork('original'),framing:{zoom:100,x:50,y:50}};
const astro={name:'Astro Bot',image:artwork('astro')};
const newer={...army,image:artwork('new')};
const clone=x=>JSON.parse(JSON.stringify(x));
function browser({drafts={'army of two':army,'astro bot':astro},remote={},verifyFailure=false,branch='main',postFailure=false,onPost,onVerify,storageFailure=false}={}){
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.style={};this.listeners={};}
  append(...children){this.children.push(...children)}
  replaceChildren(){this.children=[]}
  addEventListener(name,fn){this.listeners[name]=fn}
  insertAdjacentElement(_,el){this.children.push(el)}
  scrollIntoView(){}
 }
 const toolbar=new Element('toolbar'),memory=clone(drafts);
 const storage=new Map([['tge_series_drafts_v1',JSON.stringify(drafts)],['tge_manager_stage1_drafts','{"games":[],"collections":[],"extra":"preserve"}']]);
 const games=Object.values(drafts).map((d,i)=>({id:i+1,title:d.name,link:'https://example.test/'+i,series:d.name}));
 const requests=[],alerts=[];
 let seriesRenders=0;
 const setStored=(k,v)=>{const latest=JSON.parse(storage.get('tge_series_drafts_v1'));latest[k]=v;storage.set('tge_series_drafts_v1',JSON.stringify(latest))};
 const fetch=async(url,options={})=>{
  requests.push([url,options]);
  if(options.method==='POST'){
   const body=JSON.parse(options.body);
   if(postFailure)return Response.json({ok:false,message:'publish failed'},{status:502});
   remote[body.record.slug]=hash('data:image/webp;base64,'+body.imageUpload.base64);
   if(onPost)onPost({memory,setStored});
   return Response.json({ok:true,type:'series',id:body.record.slug});
  }
  if(url.includes('seriesSlug=')){
   const slug=new URL('https://example.test'+url).searchParams.get('seriesSlug');
   if(onVerify)onVerify({slug,memory,setStored});
   if(verifyFailure)return Response.json({ok:false,message:'offline'},{status:502});
   const sha=remote[slug]??null;
   return Response.json({ok:true,branch,sha,exists:sha!==null});
  }
  return Response.json({ok:true,branch:'main',enabled:true});
 };
 const context={console:{warn(){},error(){}},document:{createElement:t=>new Element(t),querySelector:()=>toolbar,getElementById:()=>null},window:{tgeSeriesDrafts:memory,confirm:()=>true},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{if(storageFailure&&k==='tge_series_drafts_v1')throw Error('storage unavailable');storage.set(k,v)}},
  baseline:clone(games),games,collections:[],baselineCollections:[],fetch,alert:x=>alerts.push(x),confirm:()=>true,
  atob,TextEncoder,Uint8Array,crypto:webcrypto,tgeSeriesKey:n=>String(n||'').trim().toLowerCase(),tgeRenderSeries:()=>seriesRenders++};
 vm.runInNewContext(source,context);
 const nodes=el=>[el,...el.children.flatMap(nodes)];
 return {review:()=>toolbar.children[0].listeners.click(),text:()=>nodes(toolbar).map(x=>x.textContent||'').join('\n'),
  publishButtons:()=>nodes(toolbar).filter(x=>x.tagName==='button'&&x.textContent==='Publish this series'),
  stored:()=>JSON.parse(storage.get('tge_series_drafts_v1')),gameStorage:()=>JSON.parse(storage.get('tge_manager_stage1_drafts')),
  renders:()=>seriesRenders,requests,alerts,memory};
}
test('already-committed artwork disappears, while different and unrelated drafts survive',async()=>{
 const b=browser({remote:{'army-of-two':hash(army.image),'astro-bot':hash(newer.image)}});
 await b.review();
 assert.match(b.text(),/1 local changes found/);
 assert.match(b.text(),/1 already-published Series artwork draft cleared/);
 assert.deepEqual(b.stored(),{'astro bot':astro});
 assert.deepEqual(b.memory,{'astro bot':astro});
 assert.equal(b.renders(),1);
 assert.equal(b.publishButtons().length,1);
 assert.equal(b.publishButtons()[0].disabled,false);
 assert.equal(b.gameStorage().extra,'preserve');
 assert.ok(b.requests.every(([,options])=>options.method!=='POST'));
});
test('successful upload clears exact draft immediately, without a deployment or republish',async()=>{
 const b=browser({drafts:{'army of two':army}});
 await b.review();await b.publishButtons()[0].listeners.click();
 assert.deepEqual(b.stored(),{});assert.deepEqual(b.memory,{});
 assert.match(b.text(),/0 local changes found/);
 assert.equal(b.publishButtons().length,0);
 assert.equal(b.requests.filter(([,o])=>o.method==='POST').length,1);
 const reopened=browser({drafts:b.stored()});await reopened.review();
 assert.equal(reopened.publishButtons().length,0);
});
test('failed publish retains the draft and allows retry after reopening review',async()=>{
 const b=browser({drafts:{'army of two':army},postFailure:true});
 await b.review();await b.publishButtons()[0].listeners.click();
 assert.deepEqual(b.stored(),{'army of two':army});
 assert.match(b.alerts.at(-1),/Publishing failed/);
 await b.review();assert.equal(b.publishButtons()[0].disabled,false);
});
test('missing file enables publishing; failed verification or unexpected branch does not',async()=>{
 for(const args of [{},{verifyFailure:true},{branch:'game-manager-publishing-test'}]){
  const b=browser({...args,drafts:{'army of two':army}});
  await b.review();
  assert.deepEqual(b.stored(),{'army of two':army});
  assert.equal(Boolean(b.publishButtons()[0].disabled),Boolean(args.verifyFailure||args.branch));
 }
});
test('a newer revision saved while the original is publishing stays available in the same session',async()=>{
 const b=browser({drafts:{'army of two':army},onPost:({memory,setStored})=>{memory['army of two']=newer;setStored('army of two',newer)}});
 await b.review();await b.publishButtons()[0].listeners.click();
 assert.deepEqual(b.stored(),{'army of two':newer});
 assert.equal(b.publishButtons().length,1);assert.equal(b.publishButtons()[0].disabled,false);
});
test('a newer revision saved in another tab is not erased during reconciliation',async()=>{
 const b=browser({drafts:{'army of two':army},remote:{'army-of-two':hash(army.image)},onVerify:({setStored})=>setStored('army of two',newer)});
 await b.review();
 assert.deepEqual(b.stored(),{'army of two':newer});
 assert.equal(b.publishButtons().length,0);
 assert.match(b.text(),/already published; local cleanup deferred/);
});
test('cleanup preserves newly saved unrelated storage entries',async()=>{
 const b=browser({drafts:{'army of two':army},remote:{'army-of-two':hash(army.image)},onVerify:({setStored})=>setStored('astro bot',astro)});
 await b.review();
 assert.deepEqual(b.stored(),{'astro bot':astro});
});
test('storage cleanup failure does not expose a republish button or remove the in-memory draft',async()=>{
 const b=browser({drafts:{'army of two':army},remote:{'army-of-two':hash(army.image)},storageFailure:true});
 await b.review();
 assert.deepEqual(b.stored(),{'army of two':army});
 assert.deepEqual(b.memory,{'army of two':army});
 assert.equal(b.publishButtons().length,0);
 assert.match(b.text(),/local cleanup deferred/);
});
}

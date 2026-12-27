import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePost,postId,canonicalProject,findDuplicate} from '../static/admin/game-manager/x-import-core.js';
import {extractPost,makeHandler} from '../functions/admin/game-manager/x-import.js';
const url='https://x.com/TheEmporium83/status/2137235403518136813?s=19';
const sample=`🏁 FLATOUT — FlatOut SDL v0.2.2 brings the classic destruction racer to modern platforms with uncapped frame rates, enhanced graphics, ultrawide support and restored four-player split-screen multiplayer!

Developed by Torisutan, this native port of Bugbear Entertainment's 2004 destruction racing classic is based on the decompiled PC version, utilising SDL3, OpenGL and Vulkan.

🔥 FEATURES:
✅ UNCAPPED FRAME RATES — Smooth interpolated rendering.

💿 Requires your own original PC copy of FlatOut with patch v1.1.

💻 Available natively for:
🔹 Windows 10/11 x64.
🔹 Linux x64 and ARM64 (AppImage).
🔹 macOS 11 or newer (experimental).

🚧 Currently in active development, with Wii and PSP ports planned for the future.
⚠️ macOS racing gameplay remains untested.

📦 FREE DOWNLOAD v0.2.2:
🔗 https://github.com/Torisutan/flatout-pc-sdl/releases/tag/v0.2.2
💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/Torisutan/flatout-pc-sdl
🚀 RECOMPLAUNCHER:
🔗 https://recomplauncher.com
🌐 Discover more PC ports:
🔗 https://thegamingemporium.com
#GamePreservation`;
test('actual FlatOut post format: extract title, category, platform, genre, playable releases, and canonical GitHub root',()=>{
 const p=parsePost(sample,url);
 assert.equal(p.title,'FlatOut PC Port');
 assert.equal(p.category,'decompilations-recompilations');
 assert.equal(p.platform,'Windows');
 assert.equal(p.genre1,'racing');
 assert.equal(p.link,'https://github.com/Torisutan/flatout-pc-sdl');
 assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','linux']);
 assert.deepEqual(p.uncertain,['macOS']);
 assert.equal(p.projectLinks.length,1);
 assert.ok(p.notes.includes('macOS racing gameplay remains untested'));
 assert.ok(!p.notes.includes('Discover more'));
});
test('post links accept only own exact status URLs and preserve string IDs',()=>{
 assert.equal(postId(url),'2137235403518136813');
 for(const bad of ['https://x.com.evil.test/TheEmporium83/status/123','https://x.com/other/status/123','http://x.com/TheEmporium83/status/123','https://x.com/TheEmporium83/status/123/photo/1','https://x.com:123/TheEmporium83/status/123'])
  assert.equal(postId(bad),'');
});
test('duplicate detection includes repository/release aliases and same X post, not independent subprojects',()=>{
 const p=parsePost(sample,url);
 assert.ok(findDuplicate([{id:1,link:'https://github.com/torisutan/FlatOut-PC-SDL/releases/latest'}],p));
 assert.ok(findDuplicate([{id:1,link:'https://example.test/other',source_x_post:url}],p));
 assert.equal(findDuplicate([{id:1,link:'https://github.com/torisutan/flatout-pc-sdl/tree/main/another-project'}],p),null);
 assert.equal(canonicalProject('https://github.com/a/b/releases/download/v1/test.zip'),'https://github.com/a/b');
});
test('unknown or multiple project URLs require review instead of inventing details',()=>{
 const p=parsePost('🎮 UNKNOWN — A game\nhttps://github.com/a/b\nhttps://github.com/c/d',url);
 assert.equal(p.category,'');assert.equal(p.link,'');assert.equal(p.genre1,'');assert.equal(p.platform,'');
});
const id=postId(url);
const payload={data:{id,author_id:'1',text:'short',note_post:{text:'Long post https://t.co/abc',entities:{urls:[{url:'https://t.co/abc',expanded_url:'https://github.com/a/b'}]}},attachments:{media_keys:['p1','p2','p3']}},includes:{users:[{id:'1',username:'TheEmporium83'}],media:[{media_key:'p1',type:'photo',url:'https://pbs.twimg.com/media/example.jpg'},{media_key:'p2',type:'video',url:'https://pbs.twimg.com/media/video.jpg'},{media_key:'p3',type:'photo',url:'https://evil.test/image.jpg'}]}};
test('long text, expanded URLs, owned author and photos only',()=>{
 assert.deepEqual(extractPost(payload,id),{ok:true,source:'https://x.com/TheEmporium83/status/'+id,text:'Long post https://github.com/a/b',photos:['https://pbs.twimg.com/media/example.jpg']});
 assert.throws(()=>extractPost({...payload,includes:{users:[{id:'1',username:'impostor'}]}},id),/not from/);
});
const request=(body,origin='https://preview.example.test')=>new Request('https://preview.example.test/admin/game-manager/x-import',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
test('auth, origin and token checks fail closed without contacting X',async()=>{
 let contacts=0;const upstream=async()=>{contacts++;throw Error('unexpected network')};
 const deny=makeHandler({authenticate:async()=>({ok:false}),requestUpstream:upstream});
 assert.equal((await deny({request:request({url}),env:{}})).status,403);
 const allow=makeHandler({authenticate:async()=>({ok:true}),requestUpstream:upstream});
 assert.equal((await allow({request:request({url},'https://evil.test'),env:{}})).status,403);
 assert.equal((await allow({request:request({url}),env:{}})).status,503);
 assert.equal((await allow({request:request({imageUrl:'https://evil.test/image.png'}),env:{}})).status,400);
 assert.equal(contacts,0);
});
test('authenticated lookup uses official X endpoint with server-only token; returns safe structured data',async()=>{
 let calls=0;
 const handler=makeHandler({authenticate:async()=>({ok:true}),requestUpstream:async (href,options)=>{
  calls++;const u=new URL(href);
  assert.equal(u.origin,'https://api.x.com');assert.equal(u.pathname,'/2/tweets/'+id);
  assert.ok(u.searchParams.get('post.fields').includes('note_post'));
  assert.equal(options.headers.Authorization,'Bearer mock-token');assert.equal(options.redirect,'error');
  return Response.json(payload);
 }});
 const response=await handler({request:request({url}),env:{X_IMPORT_BEARER_TOKEN:'mock-token'}});
 assert.equal(response.status,200);const text=await response.text();assert.ok(!text.includes('mock-token'));assert.equal(calls,1);
});
test('photo proxy uses only allowlisted CDN and does not send bearer credential',async()=>{
 const handler=makeHandler({authenticate:async()=>({ok:true}),requestUpstream:async(href,options)=>{
  assert.equal(href,'https://pbs.twimg.com/media/example.jpg');assert.equal(options.headers,undefined);
  assert.equal(options.redirect,'error');return new Response(new Uint8Array([255,216,255]),{headers:{'Content-Type':'image/jpeg'}});
 }});
 assert.equal((await handler({request:request({imageUrl:'https://pbs.twimg.com/media/example.jpg'}),env:{X_IMPORT_BEARER_TOKEN:'mock-token'}})).status,200);
});

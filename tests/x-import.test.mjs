import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parsePost,postId,canonicalProject,importProjectURL,findDuplicate,findTruncatedProjectMatches,suggestKnownGithubSource,uniqueGameTitle,matchCollection,nextCollectionGameTitle} from '../static/admin/game-manager/x-import-core.js';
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
test('text only: no X status link or API connection required',()=>{
 const p=parsePost(sample);
 assert.equal(p.title,'FlatOut PC Port');
 assert.equal(p.link,'https://github.com/Torisutan/flatout-pc-sdl');
 assert.equal(p.source_import,'x-text');
 assert.equal(p.source_x_post,'');
 assert.ok(p.release_platforms.every(r=>r.evidence_url===''));
 assert.ok(findDuplicate([{id:1,link:'https://github.com/torisutan/flatout-pc-sdl/releases/latest'}],p));
 assert.throws(()=>parsePost(sample,'https://x.com/other/status/123'),/post link/);
});
test('shortened or truncated project links are not guesses',()=>{
 const p=parsePost('🏁 FLATOUT — FlatOut SDL native port\nDeveloped from the decompiled PC version.\nhttps://t.co/abc\nhttps://github.com/Torisutan/flatout…');
 assert.equal(p.link,'');
 assert.equal(p.projectLinks.length,0);
});

test('catalogue naming and category examples follow the explicit project type',()=>{
 const scenarios=[
 ['BREATH OF FIRE 3','Android port v1.0 brings controller support','Developed as a dedicated Android port of the PlayStation RPG.',['Android'],'Breath of Fire 3 for Android','android-ports'],
 ['MAFIA 2','Browser port v1.0 brings new controls','Developed as a browser port of the 2010 PC action game.',['Browser'],'Mafia 2 in Browser','browser-based'],
 ['DIABLO','VR port v1.2 adds motion controls','Developed as a virtual reality port of the 1996 PC RPG.',['Meta Quest'],'Diablo VR','vr-ports'],
 ['GRAND THEFT AUTO 6','Mod v1.0 introduces co-op','Developed as a mod for the PC action game.',['Windows'],'Grand Theft Auto 6 Mod','mods'],
 ['THE LEGEND OF ZELDA: OCARINA OF TIME','Recompilation v1.2 adds mod support','Developed for Windows, Linux and Android via static recompilation.',['Windows','Linux','Android'],'The Legend of Zelda: Ocarina of Time Recompilation','decompilations-recompilations'],
 ['CRAFTED','Recompilation v1.0 adds Android support','Developed using static recompilation of the Xbox 360 game.',['Windows','Android'],'Crafted Recompilation','decompilations-recompilations'],
 ['FULL AUTO','Native port v1.0 adds multiplayer','Developed from the decompiled Xbox 360 racing game.',['Linux'],'Full Auto Linux Port','decompilations-recompilations'],
 ['FREEKSTYLE','Nintendo Switch port v1.0 adds controls','Developed as a port to Nintendo Switch of the PS2 racing game.',['Nintendo Switch'],'Freekstyle Nintendo Switch Port','console-ports'],
 ['LOST PROJECT','Decompilation','Developed as a decompilation project; not yet playable.',[],'Lost Project Decompilation','in-the-works'],
 ['OPEN RACER','Open-source game v1.0 brings new tracks','Developed as an open-source arcade racing game.',['Windows'],'Open Racer','open-source'],
 ['FAN ADVENTURE','Fan game v1.0 released','Developed as a fan game featuring action and adventure.',['Windows'],'Fan Adventure','fan-games'],
 ['HISSATSU!','English translation patch v1.0','Developed as an English translation patch for the Sega Saturn game.',[],'Hissatsu! - Sega Saturn','english-translation-patches']
 ];
 for(const [name,detail,intro,systems,title,category] of scenarios){
  const post='🎮 '+name+' — '+detail+'\n\n'+intro+'\n\n💻 Available natively for:\n'+systems.map(s=>'🔹 '+s).join('\n')+'\n\nhttps://github.com/test/project';
  const p=parsePost(post);
  assert.equal(p.title,title,name);
  assert.equal(p.category,category,name);
 }
});
test('distinct projects with the same title receive the next numbered name',()=>{
 const records=[{title:'FlatOut PC Port'},{title:' FLATOUT  PC PORT 2 '}];
 assert.equal(uniqueGameTitle('FlatOut PC Port',records),'FlatOut PC Port 3');
 assert.equal(uniqueGameTitle('FlatOut Linux Port',records),'FlatOut Linux Port');
 assert.equal(uniqueGameTitle('',records),'');
});

test('collection matching uses the original game identity, not imported title suffixes or a franchise',()=>{
 const category='decompilations-recompilations';
 const collections=[
  {slug:'gran-turismo-2',name:'Gran Turismo 2',enabled:true},
  {slug:'gran-turismo-3',name:'Gran Turismo 3',enabled:true},
  {slug:'goldeneye',name:'Goldeneye',enabled:true},
  {slug:'burnout-3-takedown',name:'Burnout 3: Takedown',enabled:true},
  {slug:'hidden-game',name:'Hidden Game',enabled:false}
 ];
 const games=[
  {title:'GoldenEye 007 PC Port 2',category,collection:'goldeneye'},
  {title:'Hidden Game PC Port',category,collection:'hidden-game'},
  {title:'Gran Turismo 3 Recompilation',category,collection:'gran-turismo-3'},
  {title:'Unrelated Game PC Port',category,collection:'goldeneye',hidden:true}
 ];
 for(const [name,selected] of [
  ['GRAN TURISMO 2','gran-turismo-2'],['GRAN TURISMO 3','gran-turismo-3'],
  ['GOLDENEYE 007','goldeneye'],['BURNOUT 3 TAKEDOWN','burnout-3-takedown'],
  ['GRAN TURISMO',''],['GRAN TURISMO 4',''],['GRAN TURISMO 3 A-SPEC',''],
  ['HIDDEN GAME',''],['UNRELATED GAME','']
 ])assert.equal(matchCollection(name,category,collections,games).selected,selected,name);
 const p=parsePost('🏎️ GRAN TURISMO 2 — Recompilation v1.0 adds new controls\nDeveloped via static recompilation.');
 assert.equal(p.originalTitle,'GRAN TURISMO 2');
 assert.equal(matchCollection(p.originalTitle,p.category,collections,games).selected,'gran-turismo-2');
 assert.deepEqual(matchCollection('GRAN TURISMO 2','mods',collections,games),{selected:'',matches:[]});
 assert.deepEqual(matchCollection('Goldeneye 007',category,collections,[...games,{title:'GoldenEye 007 Recompilation',category,collection:'gran-turismo-2'}]),{selected:'',matches:['goldeneye','gran-turismo-2']});
});
test('collection matching handles apostrophes, accented titles and numbered game identities',()=>{
 const category='decompilations-recompilations';
 const collections=[{name:"The Legend of Zelda: Majora’s Mask",slug:'majora'},{name:'Pokémon Stadium 2',slug:'stadium-2'},{name:'Pokémon Stadium',slug:'stadium'}];
 assert.equal(matchCollection("THE LEGEND OF ZELDA: MAJORA'S MASK",category,collections,[]).selected,'majora');
 assert.equal(matchCollection('POKEMON STADIUM 2',category,collections,[]).selected,'stadium-2');
 assert.equal(matchCollection('POKEMON STADIUM',category,collections,[]).selected,'stadium');
});

test('collection numbering advances the existing full title sequence',()=>{
 const collection='halo-2';
 const records=[
  {title:'Halo 2 Recompilation',collection},
  {title:'Halo 2 Recompilation 2',collection},
  {title:'Halo 2 PC Port 7',collection},
  {title:'Halo 3 Recompilation 9',collection:'halo-3'}
 ];
 assert.equal(nextCollectionGameTitle('Halo 2 Recompilation',records,collection),'Halo 2 Recompilation 3');
 assert.equal(nextCollectionGameTitle('Halo 2 PC Port',records,collection),'Halo 2 PC Port 8');
 assert.equal(nextCollectionGameTitle('Halo 2 Linux Port',records,collection),'Halo 2 Linux Port');
 assert.equal(nextCollectionGameTitle('Halo 2 Recompilation',[...records,{title:'Halo 2 Recompilation 4',collection,hidden:true}],collection),'Halo 2 Recompilation 5');
 assert.equal(nextCollectionGameTitle('Halo 2 Recompilation',[{title:'Halo 2 Recompilation 4',collection}],collection),'Halo 2 Recompilation 5');
 assert.equal(nextCollectionGameTitle('Halo 2 Recompilation',[...records,{title:'HALO 2 RECOMPILATION 3',collection:'other'}],collection),'Halo 2 Recompilation 4');
 assert.equal(nextCollectionGameTitle('Halo 2 Recompilation',[...records,{title:'Halo 2 Recompilation 4',collection}],''),'Halo 2 Recompilation 3');
 assert.equal(uniqueGameTitle('Halo 2 Recompilation 2',records,collection),'Halo 2 Recompilation 3');
 assert.equal(uniqueGameTitle('Halo 2 Recompilation',[...records,{title:'Halo 2 Recompilation 4',collection}],collection),'Halo 2 Recompilation 5');
 assert.equal(uniqueGameTitle('Halo 2',[{title:'Halo 2'}]),'Halo 2 2');
 const parsed=parsePost('🎮 HALO 2 — Recompilation v1.0 adds fixes\nDeveloped via static recompilation of the Xbox game.');
 assert.equal(parsed.title,'Halo 2 Recompilation');
 assert.equal(nextCollectionGameTitle(parsed.title,records,collection),'Halo 2 Recompilation 3');
});

test('the legacy batch-import interface is removed while the X importer loader remains',()=>{
 const loader=readFileSync(new URL('../static/admin/game-manager/bulk-import.js',import.meta.url),'utf8');
 assert.doesNotMatch(loader,/Bulk Import Games|tgeBulkJson|tgeBulkStage/);
 assert.match(loader,/mountXImporter/);
 assert.match(loader,/latestPublished,latestCollections/);
 assert.match(loader,/tgeSaveBulkImageDraft\(file,record.id,\{square:true\}\)/);
 assert.match(loader,/localStorage.setItem\(key,/);
});

const vf4=`🥋 VIRTUA FIGHTER 4 — Virtua Fighter 4 Recomp v1.0.1 brings all five arcade versions to modern PCs with rollback netcode, enhanced resolutions, 120 FPS motion interpolation and restored VF.NET-style progression!

Developed by mr-finster, Virtua Fighter 4 Recomp brings SEGA's 2001–2004 NAOMI 2 arcade fighting games natively to Windows, Linux, Steam Deck and macOS through SH-4 dynamic recompilation.

💿 Requires your own original NAOMI 2 arcade ROM sets, associated CHD files and BIOS.

💻 Available natively for:
🔹 Windows 10/11 x64.
🔹 Linux x64 and ARM64.
🔹 Steam Deck / SteamOS.
🔹 macOS 11+ (Intel and Apple Silicon).

📦 FREE DOWNLOAD v1.0.1:
🔗 github.com/mr-finster/vf4…

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 github.com/mr-finster/vf4…

🌍 OFFICIAL PROJECT WEBSITE:
🔗 vf4-recomp.pages.dev

🌐 Discover more PC ports, recompilations and fan projects:
🔗 thegamingemporium.com`;
test('actual Virtua Fighter 4 copied-X example selects the complete official site and correct fighting genre',()=>{
 const p=parsePost(vf4);
 assert.equal(p.link,'https://vf4-recomp.pages.dev/');
 assert.equal(p.linkKind,'official project website');
 assert.equal(p.genre1,'fighting');
 assert.equal(p.genre2,'');
 assert.equal(p.platform,'Arcade');
 assert.equal(p.category,'decompilations-recompilations');
 assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','linux','macos']);
 assert.deepEqual(p.truncatedGithubPrefixes,['github.com/mr-finster/vf4']);
 assert.equal(p.truncatedLinks,true);
 assert.deepEqual(p.projectLinks,['https://vf4-recomp.pages.dev/']);
 const existing={id:5290,title:'Virtua Fighter 4 PC Port 2',link:'https://github.com/mr-finster/vf4-recomp'};
 assert.deepEqual(findTruncatedProjectMatches([existing,{id:5,link:'https://github.com/someone/vf4-recomp'}],p),[existing]);
});
test('prefer complete source page, otherwise release page, otherwise official website',()=>{
 const fullSource=vf4.replace('🔗 github.com/mr-finster/vf4…\n\n🌍','🔗 github.com/mr-finster/vf4-recomp\n\n🌍');
 assert.equal(parsePost(fullSource).link,'https://github.com/mr-finster/vf4-recomp');
 const fullRelease=vf4.replace('🔗 github.com/mr-finster/vf4…','🔗 github.com/mr-finster/vf4-recomp/releases/tag/v1.0.1');
 assert.equal(parsePost(fullRelease).link,'https://github.com/mr-finster/vf4-recomp/releases/tag/v1.0.1');
 assert.equal(parsePost(fullRelease).linkKind,'GitHub releases page');
 assert.equal(importProjectURL('github.com/mr-finster/vf4-recomp/releases/'),'https://github.com/mr-finster/vf4-recomp/releases/');
 assert.equal(importProjectURL('https://github.com/mr-finster/vf4-recomp/releases/download/v1.0.1/test.zip'),'https://github.com/mr-finster/vf4-recomp/releases/tag/v1.0.1');
 assert.equal(importProjectURL('github.com/mr-finster/vf4-recomp.git'),'https://github.com/mr-finster/vf4-recomp');
 assert.equal(importProjectURL('github.com/mr-finster/vf4...'),'');
 assert.equal(importProjectURL('github.com/mr-finster/vf4…'),'');
 assert.equal(importProjectURL('http://invalid user.com'),'');
 assert.equal(importProjectURL('https://example.com@evil.test'),'');
 const p=parsePost(fullRelease);
 assert.ok(findDuplicate([{id:5290,link:'https://github.com/mr-finster/vf4-recomp'}],p));
});
test('source heading outranks unrelated source links, same-rank multiple candidates are not guessed',()=>{
 const p=parsePost('🎮 TEST — Native PC port\nOther project: https://github.com/a/b\n💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:\n🔗 github.com/main/project\n🌍 OFFICIAL PROJECT WEBSITE:\n🔗 project.pages.dev');
 assert.equal(p.link,'https://github.com/main/project');
 assert.equal(parsePost('🎮 TEST — Port\n💻 SOURCE CODE:\n🔗 github.com/a/b\n🔗 github.com/c/d\n🌍 OFFICIAL PROJECT WEBSITE:\n🔗 project.pages.dev').link,'');
 assert.equal(parsePost('🎮 TEST — Port\n🔗 github.com/a/b...\n🔗 t.co/short\n🔗 thegamingemporium.com').link,'');
 assert.equal(parsePost('🎮 SHOOTER — Recompilation\nDeveloped as a classic FPS game with 120 FPS rendering.').genre1,'first-person-shooter');
 assert.equal(parsePost('🎮 RACER — Native port with 60FPS rendering\nDeveloped as a racing game.').genre1,'racing');
});
test('prefer a unique known catalogue GitHub source over the official-site fallback, but never guess a new repo',()=>{
 const p=parsePost(vf4);
 const record={id:5290,title:'Virtua Fighter 4 PC Port 2',link:'https://github.com/mr-finster/vf4-recomp'};
 const recovered=suggestKnownGithubSource(p,[record]);
 assert.equal(recovered.link,record.link);
 assert.equal(recovered.knownSourceSuggested,true);
 assert.equal(recovered.linkKind,'known GitHub source page');
 assert.deepEqual(recovered.projectLinks,[record.link,'https://vf4-recomp.pages.dev/']);
 assert.ok(findDuplicate([record],recovered));
 const another={id:5291,link:'https://github.com/mr-finster/vf4-other'};
 assert.equal(suggestKnownGithubSource(p,[]).link,'https://vf4-recomp.pages.dev/');
 assert.equal(suggestKnownGithubSource(p,[record,another]).link,'https://vf4-recomp.pages.dev/');
 assert.equal(suggestKnownGithubSource(p,[record,{id:5292,link:record.link+'/releases/latest'}]).link,record.link);
 assert.equal(suggestKnownGithubSource(p,[{id:5293,link:record.link+'/tree/main/project'}]).link,'https://vf4-recomp.pages.dev/');
 const distinctFull=parsePost(vf4.replace('🔗 github.com/mr-finster/vf4…','🔗 github.com/mr-finster/vf4-new'));
 assert.equal(suggestKnownGithubSource(distinctFull,[record]).link,'https://github.com/mr-finster/vf4-new');
 const distinctRelease=parsePost(vf4.replace('🔗 github.com/mr-finster/vf4…','🔗 github.com/mr-finster/vf4-new/releases/tag/v2.0'));
 assert.equal(suggestKnownGithubSource(distinctRelease,[record]).link,'https://github.com/mr-finster/vf4-new/releases/tag/v2.0');
 const multiplePrefixes={...p,truncatedGithubPrefixes:[...p.truncatedGithubPrefixes,'github.com/another/project']};
 assert.equal(suggestKnownGithubSource(multiplePrefixes,[record]).link,p.link);
});

const rbo=`⚔️ RAGNAROK BATTLE OFFLINE — RBO-Rebuilt is a native 64-bit recompilation featuring 4K resolution support, modern graphics APIs, experimental widescreen and online co-op!

Developed by D4rkFl4sh, this unofficial project modernises French-Bread's 2004 PC beat 'em up through static recompilation and a new runtime written in Rust.

🔥 FEATURES:
✅ IMPROVED PERFORMANCE — Independent 120 Hz gameplay simulation.

💻 Available natively for:
🔹 Windows x64.

Linux and ARM64 support are planned for the future.

🤖 AI DISCLOSURE — Developed with assistance from OpenAI Codex.

📦 FREE DOWNLOAD:
🔗 https://github.com/D4rkFl4sh/RBO-Rebuilt/releases

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/D4rkFl4sh/RBO-Rebuilt

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com`;

test('Ragnarok original write-up detects beat em up spellings and excludes planned Linux',()=>{
 for(const spelling of ["beat 'em up","beat ’em up","beat-em-up","beat em up","beat-'em-up","beat 'em ups"]){
  const p=parsePost(rbo.replace("beat 'em up",spelling));
  assert.equal(p.title,'Ragnarok Battle Offline Recompilation');
  assert.equal(p.genre1,'beat-em-up',spelling);
  assert.equal(p.platform,'Windows');
  assert.equal(p.category,'decompilations-recompilations');
  assert.equal(p.link,'https://github.com/D4rkFl4sh/RBO-Rebuilt');
  assert.deepEqual(p.release_platforms.map(r=>r.id),['windows']);
 }
 for(const spelling of ["shoot 'em up","shoot ’em up","shoot-em-up","shoot em ups"])
  assert.equal(parsePost(rbo.replace("beat 'em up",spelling)).genre1,'shoot-em-up');
});

test('explicit Game Details fields override incidental prose; secondary genre is optional',()=>{
 const details=`🎮 GAME DETAILS:

🔹 Project type: Static recompilation.
🔹 Category: Decompilations & Recompilations.
🔹 Original platform: Windows.
🔹 Genre: Beat 'em Up.

`;
 const p=parsePost(rbo.replace('🔥 FEATURES:',details+'🔥 FEATURES:').replace("2004 PC beat 'em up","2004 arcade action racing game"));
 assert.equal(p.genre1,'beat-em-up'); assert.equal(p.genre2,'');
 assert.equal(p.platform,'Windows'); assert.equal(p.category,'decompilations-recompilations');
 assert.equal(p.title,'Ragnarok Battle Offline Recompilation');
 assert.equal(p.link,'https://github.com/D4rkFl4sh/RBO-Rebuilt');
 assert.deepEqual(p.detailWarnings,[]);
 const q=parsePost(rbo.replace('🔥 FEATURES:',details+'🔹 Secondary genre: RPG.\n\n🔥 FEATURES:'));
 assert.equal(q.genre2,'rpg');
});

test('explicit metadata is validated against current manager options, including uncommon genres and platforms',()=>{
 const current={
  category:[{label:'Fan Games & Homebrew',value:'fan-games'},'abandonware'],
  genre:[{label:'Visual Novel',value:'visual-novel'},{label:'Beat Em Up',value:'beat-em-up'}],
  platform:['Amiga','Windows']
 };
 const post='🎮 EXAMPLE — A game\nDeveloped as a Windows action game.\n🎮 GAME DETAILS:\n🔹 Category: Fan Games & Homebrew\n🔹 Original platform: Amiga\n🔹 Genre: Visual Novel\n🔹 Secondary genre: None\n🔥 FEATURES:\n✅ Genre: Racing';
 const p=parsePost(post,'',current);
 assert.equal(p.category,'fan-games');assert.equal(p.platform,'Amiga');
 assert.equal(p.genre1,'visual-novel');assert.equal(p.genre2,'');
 assert.deepEqual(p.detailWarnings,[]);
 const bad=parsePost(post.replace('Visual Novel','Imaginary Genre').replace('Amiga','Unknown Console').replace('Fan Games & Homebrew','Unknown category'),'',current);
 assert.equal(bad.genre1,'');assert.equal(bad.platform,'');assert.equal(bad.category,'');
 assert.deepEqual(bad.detailWarnings,['original platform','category','genre']);
 const duplicate=parsePost(post.replace('🔹 Genre: Visual Novel','🔹 Genre: Visual Novel\n🔹 Genre: Beat Em Up'),'',current);
 assert.equal(duplicate.genre1,'');
 assert.ok(duplicate.detailWarnings.includes('genre'));
});

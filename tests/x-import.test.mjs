import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parsePost,postId,canonicalProject,importProjectURL,projectKey,isSourceRepositoryURL,findDuplicate,findTruncatedProjectMatches,suggestKnownGithubSource,uniqueGameTitle,matchCollection,findRelatedProjects,nextCollectionGameTitle,planCategoryEntries,planReviewedEntries,categoryUsesPlatforms,publishPreparedEntries,releaseId,seriesNameKey,importSeriesChoices,searchImportSeries,suggestImportSeries,suggestImportGenre,franchiseGenreDefaults} from '../static/admin/game-manager/x-import-core.js';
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
test('console-port titles name all confirmed native consoles, whether primary or additional',()=>{
 const make=(platforms,category='Decompilations & Recompilations')=>[
  '🏁 DAYTONA USA — Native port of the decompiled racing game',
  'Developed as a native port of Daytona USA, the original arcade racing game.',
  '🎮 GAME DETAILS:',
  '🔹 Project type: Native port of a decompilation',
  '🔹 Category: '+category,
  '🔹 Original platform: Arcade',
  '🔹 Genre: Racing',
  '💻 Available natively for:',
  ...platforms.map(s=>'🔹 '+s),
  '🚧 PlayStation 5 is planned for the future.',
  '💻 SOURCE CODE:',
  '🔗 https://github.com/test/daytona-fixture'
 ].join('\n');
 const p=parsePost(make(['Windows','PS Vita','Xbox 360','Android']));
 assert.equal(p.title,'Daytona USA PC Port');
 assert.ok(p.additionalCategories.includes('console-ports'));
 assert.equal(p.categoryTitles['console-ports'],'Daytona USA PS Vita and Xbox 360 Port');
 assert.equal(p.categoryTitles['android-ports'],'Daytona USA for Android');
 assert.equal(parsePost(make(['PS Vita','Xbox 360'],'Console Ports')).title,'Daytona USA PS Vita and Xbox 360 Port');
 assert.equal(parsePost(make(['PS Vita','Xbox 360','PS Vita'])).categoryTitles['console-ports'],'Daytona USA PS Vita and Xbox 360 Port');
 assert.equal(parsePost(make(['Nintendo Switch','PS Vita','Xbox 360'])).categoryTitles['console-ports'],'Daytona USA Nintendo Switch, PS Vita and Xbox 360 Port');
 assert.equal(parsePost(make(['PS Vita','Xbox 360 (planned)','PSP (experimental)','PlayStation 4 (source-only)','PlayStation 3 (unsupported)'])).categoryTitles['console-ports'],'Daytona USA PS Vita Port');
 assert.equal(parsePost(make(['Windows','Android'],'Console Ports')).title,'Daytona USA Console Port');
 // The review planner keeps the ordinary distinct-project numbering rule.
 const base={...p,title:p.categoryTitles['console-ports'],category:'console-ports',collection:''};
 const plan=planReviewedEntries([{record:base,baseTitle:base.title,automaticTitle:true}],
  [{id:1,title:base.title,category:'console-ports',link:'https://example.test/other-port'}]);
 assert.equal(plan.entries[0].title,'Daytona USA PS Vita and Xbox 360 Port 2');
});
test('reader-facing Daytona write-up supplies project type, source platform, genre, additional consoles and URL without Game Details',()=>{
 const post=`🏁 DAYTONA USA — Static recompilation brings the arcade racer to modern systems with 60 FPS and enhanced graphics!

Developed by MDashK, this unofficial static recompilation of Daytona USA is based on the 1996 Windows 95 adaptation of SEGA’s classic racing game, using the pcrecomp toolchain.

🔥 FEATURES:
✅ ENHANCED GRAPHICS — Mod support and improved visual effects.

💻 Available natively for:
🔹 Windows
🔹 PS Vita
🔹 Xbox 360

🚧 Nintendo Switch is planned for the future.
💻 SOURCE CODE:
🔗 https://github.com/test/daytona-fixture`;
 const p=parsePost(post);
 assert.equal(p.title,'Daytona USA Recompilation');
 assert.equal(p.platform,'Windows');
 assert.equal(p.genre1,'racing');
 assert.equal(p.genre2,'');
 assert.equal(p.category,'decompilations-recompilations');
 assert.deepEqual(p.additionalCategories,['console-ports']);
 assert.equal(p.categoryTitles['console-ports'],'Daytona USA PS Vita and Xbox 360 Port');
 assert.equal(p.link,'https://github.com/test/daytona-fixture');
 assert.deepEqual(p.detailWarnings,[]);
});
test('natural source clauses distinguish source editions from older games and newer targets',()=>{
 const post=(intro)=>'⚔️ LENNETH — Static recompilation brings native PC gameplay and 60 FPS.\n'+intro+'\n💻 Available natively for:\n🔹 Windows\n🔹 Linux';
 const intro='Developed by a contributor, this unofficial static recompilation of the classic 1999 PlayStation RPG is based on the 2018 Android release of the role-playing game, bringing it to Windows and Linux.';
 const p=parsePost(post(intro));
 assert.equal(p.platform,'Android');assert.equal(p.genre1,'rpg');assert.equal(p.genre2,'');
 assert.equal(parsePost(post("Developed by a contributor through static recompilation of Square Enix’s 2018 Android release of the classic PlayStation RPG.")).platform,'Android');
 assert.equal(parsePost(post('Developed as a port to Nintendo Switch of a racing game originally released for PlayStation 2 in 2002.')).platform,'PlayStation 2');
 const conflicted=parsePost(post('Developed as a static recompilation based on the Android release and derived from the Windows version of a racing game.'));
 assert.equal(conflicted.platform,'');assert.ok(conflicted.detailWarnings.includes('conflicting original platform descriptions'));
 const old=parsePost(post(intro)+'\n🎮 GAME DETAILS:\n🔹 Original platform: PlayStation\n🔹 Genre: Fighting');
 assert.equal(old.platform,'PlayStation');assert.equal(old.genre1,'fighting');
});
test('natural genre phrases keep a deliberate secondary genre and use actual Manager options',()=>{
 const options={platform:['Amiga','Windows'],genre:[{label:'Visual Novel',value:'visual-novel'},'adventure','racing','action','beat-em-up','rpg']};
 const make=(intro)=>'🎮 EXAMPLE — Recompilation v1.0 adds action features and 120 FPS.\n'+intro+'\n💻 Available natively for:\n🔹 Windows';
 const p=parsePost(make('Developed as a static recompilation based on the Amiga version of a visual novel title with adventure elements.'),'',options);
 assert.equal(p.platform,'Amiga');assert.equal(p.genre1,'visual-novel');assert.equal(p.genre2,'adventure');
 const r=parsePost(make("Developed as a static recompilation based on the Windows release of a beat 'em up with RPG elements."),'',options);
 assert.equal(r.genre1,'beat-em-up');assert.equal(r.genre2,'rpg');
 const n=parsePost(make('Developed as a native port based on the Windows release of a racing game with action-heavy combat features.'),'',options);
 assert.equal(n.genre1,'racing');assert.equal(n.genre2,'');
 const ambiguous=parsePost(make('Developed as a project based on the Windows release, described as a racing game and an action title.'),'',options);
 assert.equal(ambiguous.genre1,'');assert.ok(ambiguous.detailWarnings.includes('conflicting genre descriptions'));
 assert.equal(parsePost('🎮 EXAMPLE — Abandonware release\nA preserved older racing game.').category,'abandonware');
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
 assert.match(loader,/tgeSaveBulkImageDraft\(file,record.id\)/);
 assert.doesNotMatch(loader,/square:\s*true/);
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


test('Valkyrie Profile: Lenneth selects the Android source edition rather than the earlier PlayStation game',()=>{
 const post=`⚔️ VALKYRIE PROFILE: LENNETH — Recompilation v0.1.1 brings native PC gameplay, 60 FPS, restored PlayStation audio and a new community translation add-on supporting four additional languages!

Developed by jeffboiardee, this unofficial project brings tri-Ace's classic 1999 PlayStation RPG to modern computers through static recompilation of Square Enix's 2018 Android release into C and C++.

🎮 GAME DETAILS:

🔹 Project type: Static Recompilation
🔹 Category: Decompilations & Recompilations
🔹 Original platform: Android (2018 release)
🔹 Genre: RPG

🔥 FEATURES:

✅ NATIVE RECOMPILATION — Runs the original game's recompiled ARM64 code natively without an Android emulator.
💿 Requires your own Android copy of Valkyrie Profile: Lenneth. Original game assets are not included.

💻 Available natively for:

🔹 Windows (x64)
🔹 macOS (Apple Silicon, local compilation)

Additional downloadable builds with limited testing:

🔹 Windows (ARM64)
🔹 Linux (x64 and ARM64)

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:

🔗 https://github.com/jeffboiardee/Lenneth-Recomp

📦 FREE DOWNLOAD v0.1.1:

🔗 https://github.com/jeffboiardee/Lenneth-Recomp/releases/tag/v0.1.1

🌍 TRANSLATION ADD-ON v1.0.1:

🔗 https://github.com/WookieLordOCG/Lenneth-Recomp-Translations

🔗 https://github.com/WookieLordOCG/Lenneth-Recomp-Translations/releases/tag/v1.0.1
`;
 const current={platform:[{value:'Android',label:'Android'},'PlayStation','Windows','iOS','PlayStation 2']};
 for(const options of [{},current]){
  for(const annotation of ['Android','Android (2018 release)','Android (2018)','Android (2018 mobile edition).']){
   const p=parsePost(post.replace('Android (2018 release)',annotation),'',options);
   assert.equal(p.platform,'Android');
   assert.equal(p.category,'decompilations-recompilations');
   assert.equal(p.title,'Valkyrie Profile: Lenneth Recompilation');
   assert.equal(p.genre1,'rpg');
   assert.equal(p.link,'https://github.com/jeffboiardee/Lenneth-Recomp');
   assert.deepEqual(p.detailWarnings,[]);
   assert.ok(!p.release_platforms.some(r=>r.id==='android'));
   assert.ok(!p.additionalCategories.includes('android-ports'));
  }
  for(const annotation of ['Android (PlayStation release)','Android / PlayStation (2018 release)','Unknown Console (2018 release)','Android (not confirmed)']){
   const p=parsePost(post.replace('Android (2018 release)',annotation),'',options);
   assert.equal(p.platform,'');assert.ok(p.detailWarnings.includes('original platform'));
  }
 }
 const unavailable=parsePost(post,'',{platform:['PlayStation','Windows']});
 assert.equal(unavailable.platform,'');assert.ok(unavailable.detailWarnings.includes('original platform'));
 assert.equal(parsePost(post.replace('Android (2018 release)','PS2 (2000 release)'),' ',current).platform,'PlayStation 2');
 assert.equal(parsePost(post.replace('Android (2018 release)','iOS (2018 release)'),' ',current).platform,'iOS');
 const exact=parsePost(post,'',{platform:['Android (2018 release)','Android']});
 assert.equal(exact.platform,'Android (2018 release)');
});


const bulkSlash=`🚁 BULK SLASH — Native port of the decompiled Saturn game.
Developed by wootbeer, this native port of the 1997 Sega Saturn action game supports Windows, Linux and Android.

🎮 GAME DETAILS:

🔹 Project type: Decompilation and native port
🔹 Category: Decompilations & Recompilations
🔹 Additional categories: Android Ports
🔹 Original platform: Sega Saturn
🔹 Genre: Action

💻 Available natively for:
🔹 Windows
🔹 Linux
🔹 Android

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/wootbeer/bulkslashdecomp

📦 FREE DOWNLOAD:
🔗 https://github.com/wootbeer/bulkslashdecomp/releases
`;
test('Bulk Slash prepares two categories with separate titles and same source, and skips existing categories',()=>{
 const parsed=parsePost(bulkSlash,url);
 const category='decompilations-recompilations',android='android-ports';
 assert.equal(parsed.category,category);
 assert.deepEqual(parsed.additionalCategories,[android]);
 assert.equal(parsed.title,'Bulk Slash PC Port');
 assert.equal(parsed.categoryTitles[android],'Bulk Slash for Android');
 const base={...parsed,collection:'bulk-slash'};
 const all=[category,...parsed.additionalCategories];
 const plan=planCategoryEntries(base,parsed,all,[],[{name:'Bulk Slash',slug:'bulk-slash'}]);
 assert.deepEqual(plan.entries.map(r=>[r.category,r.title,r.collection]),[
  [category,'Bulk Slash PC Port','bulk-slash'],[android,'Bulk Slash for Android','']
 ]);
 assert.ok(plan.entries.every(r=>r.link==='https://github.com/wootbeer/bulkslashdecomp'&&r.source_x_post===parsed.source_x_post));
 assert.deepEqual(plan.skipped,[]);
 const existing={...plan.entries[0],id:5};
 const next=planCategoryEntries(base,parsed,all,[existing],[{name:'Bulk Slash',slug:'bulk-slash'}]);
 assert.deepEqual(next.entries.map(r=>r.category),[android]);
 assert.deepEqual(next.skipped,[{category,record:existing}]);
 const duplicate=planCategoryEntries(base,parsed,[...all,android],plan.entries,[]);
 assert.equal(duplicate.entries.length,0);assert.equal(duplicate.skipped.length,2);
});
test('all manager categories can be additional explicit categories, distinct and validated',()=>{
 const post=bulkSlash.replace('Additional categories: Android Ports','Additional categories: Mods; Fan Games & Homebrew; Open Source; Texture Packs; ROM Hacks; Utilities; English Translation Patches; Guides; Android Ports; Android Ports; Imaginary');
 const parsed=parsePost(post);
 assert.deepEqual(parsed.additionalCategories,['mods','fan-games','open-source','texture-packs','rom-hacks','utility','english-translation-patches','guides','android-ports']);
 assert.ok(parsed.detailWarnings.includes('additional categories: Imaginary'));
 const explicit=parsePost(bulkSlash.replace('Additional categories: Android Ports','Additional categories: Preserved Games; Abandonware; Console to PC Port; Console Ports; VR; Browser-Based; In the Works').replace('🔹 Android','🔹 Android\n🔹 Nintendo Switch\n🔹 Browser'));
 assert.deepEqual(explicit.additionalCategories,['preserved-games','abandonware','console-ports','vr-ports','browser-based','in-the-works','android-ports']);
});
test('verified native platform categories are proposed but planned/untested/compatibility release mentions are not',()=>{
 const old=bulkSlash.replace('🔹 Additional categories: Android Ports\n','');
 assert.deepEqual(parsePost(old).additionalCategories,['android-ports']);
 for(const caveat of ['planned','untested','experimental','unsupported','Wine','source-only']){
  assert.deepEqual(parsePost(old.replace('🔹 Android','🔹 Android ('+caveat+')')).additionalCategories,[]);
 }
 const additional=old.replace('🔹 Android','🔹 Android\n🔹 Browser\n🔹 Nintendo Switch');
 assert.deepEqual(parsePost(additional).additionalCategories,['android-ports','browser-based','console-ports']);
 assert.equal(parsePost(additional).categoryTitles['console-ports'],'Bulk Slash Nintendo Switch Port');
 assert.deepEqual(parsePost(bulkSlash.replace('🔹 Android','🔹 Android (planned)')).additionalCategories,[]);
 assert.ok(parsePost(bulkSlash.replace('🔹 Android','🔹 Android (planned)')).detailWarnings.includes('verify playable release for Android Ports'));
 assert.deepEqual(parsePost(bulkSlash.replace('Additional categories: Android Ports','Additional categories: None')).additionalCategories,[]);
 const incidental=old.replace('🔹 Android','').replace('Native port of the decompiled Saturn game','Native port with mod support and open-source code');
 assert.deepEqual(parsePost(incidental).additionalCategories,[]);
});
test('same-category aliases remain blocked; same project in another category is allowed; reused post with unrelated project is blocked',()=>{
 const parsed=parsePost(bulkSlash,url);
 const record={id:1,category:'decompilations-recompilations',link:parsed.link+'/releases/latest',source_x_post:parsed.source_x_post};
 assert.equal(findDuplicate([record],parsed),record);
 assert.equal(findDuplicate([record],{...parsed,category:'android-ports'}),null);
 assert.equal(findDuplicate([record],{category:'android-ports',link:'https://github.com/example/distinct',source_x_post:parsed.source_x_post}),record);
 assert.equal(findDuplicate([{...record,category:''}],{...parsed,category:'android-ports'})?.id,1);
});


async function draftBridge({failImageOn=0,concurrent=false}={}){
 const records=[{id:1,title:'Existing unrelated draft',link:'https://example.test/old'}];
 const games=structuredClone(records),initial=JSON.stringify({games:records,collections:[],extra:'preserve'});
 let storage=initial,stageCalls=0,bridge;
 const cleared=[],uploads=[];
 const loader=readFileSync(new URL('../static/admin/game-manager/bulk-import.js',import.meta.url),'utf8')
  .replace(/import\('\/admin\/game-manager\/x-import-ui\.js\?v='\+encodeURIComponent\(xImportVersion\)\)/,'Promise.resolve({mountXImporter: capture})');
 const ctx={
  URL,location:{href:'https://preview.example.test'},document:{currentScript:{src:'https://preview.example.test/bulk-import.js?v=1'}},
  console,baseline:[],games,collections:[],localStorage:{getItem:()=>storage,setItem:(_,v)=>{storage=v;},removeItem:()=>{storage=null;}},
  capture:value=>{bridge=value;},refreshOptions(){},render(){},tgeReleaseRegistry:()=>[],tgeSeriesChoices:()=>['Halo','Sonic the Hedgehog'],
  window:{async tgeSaveBulkImageDraft(file,id,options){assert.equal(options,undefined);uploads.push({name:file.name,id});stageCalls++;if(stageCalls===failImageOn)throw Error('Image failed');if(concurrent)storage=JSON.stringify({games:records,collections:[],extra:'other tab'});return '/images/'+id+'.webp';},
   async tgeClearPendingImage(path){cleared.push(path);}}
 };
 vm.runInNewContext(loader,ctx);
 await Promise.resolve();
 assert.ok(bridge);
 return {bridge,games,getStorage:()=>JSON.parse(storage),cleared,uploads};
}
test('multi-category staging saves all drafts with distinct image paths, preserving other drafts',async()=>{
 const b=await draftBridge();
 const records=[{id:2,title:'Example PC Port',category:'decompilations-recompilations',link:'https://example.test/project',collection:'example',source_import:'x-text'},
  {id:3,title:'Example for Android',category:'android-ports',link:'https://example.test/project',collection:'',source_import:'x-text'}];
 await b.bridge.stageMany(records,[{name:'pc.png'},{name:'android.png'}]);
 assert.deepEqual(b.uploads,[{name:'pc.png',id:2},{name:'android.png',id:3}]);
 assert.deepEqual(b.getStorage().games.map(r=>r.id),[1,2,3]);
 assert.equal(b.getStorage().extra,'preserve');
 assert.deepEqual(records.map(r=>r.image),['/images/2.webp','/images/3.webp']);
 assert.deepEqual(b.games.map(r=>r.id),[2,3,1]);
 assert.deepEqual(b.cleared,[]);
});
test('multi-category staging rolls back failed artwork and never overwrites another tab',async()=>{
 for(const scenario of [{failImageOn:2},{concurrent:true}]){
  const b=await draftBridge(scenario);
  const records=[{id:2,category:'decompilations-recompilations',link:'https://example.test/project'}, {id:3,category:'android-ports',link:'https://example.test/project'}];
  await assert.rejects(b.bridge.stageMany(records,[{name:'pc.png'},{name:'android.png'}]));
  assert.deepEqual(b.getStorage().games.map(r=>r.id),[1]);
  assert.deepEqual(b.games.map(r=>r.id),[1]);
  assert.equal(b.getStorage().extra,scenario.concurrent?'other tab':'preserve');
  assert.ok(b.cleared.includes('/images/2.webp'));
 }
});


test('per-category artwork is optional and correctly aligned even when a card has no file',async()=>{
 const b=await draftBridge();
 const records=[{id:2,category:'decompilations-recompilations',link:'https://example.test/project',image:''},{id:3,category:'android-ports',link:'https://example.test/project',image:''},{id:4,category:'mods',link:'https://example.test/project',image:''}];
 await b.bridge.stageMany(records,[null,{name:'android.png'},null]);
 assert.deepEqual(b.uploads,[{name:'android.png',id:3}]);
 assert.deepEqual(b.getStorage().games.slice(1).map(r=>r.image),['','/images/3.webp','']);
 const bad=await draftBridge();
 await assert.rejects(bad.bridge.stageMany(records.map((r,i)=>({...r,id:i+10,image:''})),[{name:'mismatched.png'}]),/Artwork selection/);
 assert.equal(bad.uploads.length,0);
 assert.equal(bad.getStorage().games.length,1);
});

test('reviewed categories preserve independent edits and only decompilation records retain platform metadata',()=>{
 const parsed=parsePost(bulkSlash,url),pc={title:'Bulk Slash PC Port',category:'decompilations-recompilations',collection:'bulk-slash',link:parsed.link,source_x_post:parsed.source_x_post,platform:'Sega Saturn',genre1:'action',notes:'PC notes',release_platforms:[{id:'windows'}]};
 const android={...pc,title:'Bulk Slash Android Edition',category:'android-ports',collection:'should-clear',notes:'Android notes',release_platforms:[{id:'android'}]};
 const review=[{record:pc,baseTitle:pc.title,automaticTitle:true},{record:android,baseTitle:'Bulk Slash for Android',automaticTitle:false}];
 const existing=[{id:9,title:'Bulk Slash PC Port',category:pc.category,collection:'bulk-slash',link:'https://example.test/different'}];
 const plan=planReviewedEntries(review,existing);
 assert.deepEqual(plan.entries.map(r=>[r.title,r.collection,r.notes,r.platform,r.release_platforms[0]?.id||'']),[
  ['Bulk Slash PC Port 2','bulk-slash','PC notes','Sega Saturn','windows'],['Bulk Slash Android Edition','','Android notes','','']
 ]);
 assert.equal(pc.title,'Bulk Slash PC Port');assert.equal(android.collection,'should-clear');
 const skip=planReviewedEntries(review,[{...pc,id:12}]);
 assert.equal(skip.entries.length,1);assert.equal(skip.entries[0].category,'android-ports');assert.equal(skip.skipped[0].record.id,12);
 assert.throws(()=>planReviewedEntries([...review,{...review[0]}],[]),/only once/);
 assert.throws(()=>planReviewedEntries([review[0],{...review[1],record:{...android,link:'https://example.test/unrelated'}}],[]),/different projects/);
});


test('platform metadata is exclusive to Decompilations & Recompilations',()=>{
 const decomp='decompilations-recompilations';
 assert.equal(categoryUsesPlatforms(decomp),true);
 for(const category of ['android-ports','mods','fan-games','open-source','console-ports','browser-based','guides','in-the-works','vr-ports','rom-hacks','preserved-games']){
  assert.equal(categoryUsesPlatforms(category),false);
  const record={category,title:'Example',link:'https://example.test/project',platform:'Windows',release_platforms:[{id:'linux'}],collection:'example'};
  const plan=planReviewedEntries([{record,automaticTitle:false}],[]);
  assert.equal(plan.entries[0].platform,'');
  assert.deepEqual(plan.entries[0].release_platforms,[]);
  assert.equal(plan.entries[0].collection,'');
  assert.equal(record.platform,'Windows');
 }
});
const publishRecords=()=>['decompilations-recompilations','android-ports','mods'].map((category,i)=>({
 id:i+1,title:'Example '+(i+1),category,link:'https://example.test/project',source_x_post:'',source_import:'x-text',collection:'',image:i===1?'':'/images/'+(i+1)+'.webp'
}));
test('multi-entry publication sends each staged record and artwork sequentially',async()=>{
 const records=publishRecords(),calls=[],cleared=[],progress=[];
 const result=await publishPreparedEntries(records,{
  readImage:async path=>({base64:path}),
  clearImage:async path=>cleared.push(path),
  onProgress:(i,n,r)=>progress.push([i,n,r.id]),
  send:async req=>{calls.push(req);return {id:req.record.id,record:{...req.record,date_added:'2026-12-28'}};}
 });
 assert.equal(result.failed,null);assert.deepEqual(result.confirmed,records);
 assert.deepEqual(calls.map(r=>[r.record.id,r.imageUpload?.base64||'',r.action]),[[1,'/images/1.webp','create'],[2,'','create'],[3,'/images/3.webp','create']]);
 assert.deepEqual(cleared,['/images/1.webp','/images/3.webp']);
 assert.deepEqual(progress,[[1,3,1],[2,3,2],[3,3,3]]);
});
test('failed or uncertain publication stops without retrying or clearing unfinished artwork',async()=>{
 for(const failure of ['network','ambiguous','artwork']){
  const records=publishRecords(),calls=[],cleared=[];
  records[1].image='/images/2.webp';
  const result=await publishPreparedEntries(records,{
   readImage:async path=>failure==='artwork'&&path===records[1].image?null:{base64:path},
   clearImage:async path=>cleared.push(path),
   send:async req=>{
    calls.push(req.record.id);
    if(req.record.id===2){
     if(failure==='network')throw Error('Network failed');
     if(failure==='ambiguous')return {id:2,record:{...req.record,title:'Unexpected title'}};
    }
    return {id:req.record.id,record:{...req.record}};
   }
  });
  assert.deepEqual(result.confirmed,[records[0]]);
  assert.equal(result.failed.record.id,2);
  assert.deepEqual(calls,failure==='artwork'?[1]:[1,2]);
  assert.deepEqual(cleared,['/images/1.webp']);
 }
});


// Exercise the same conversion helper that normal uploads and the importer
// both use. Capture canvas geometry: the four destination coordinates keep
// the whole original instead of specifying a square source rectangle.
test('import artwork is saved proportionally for landscape, portrait and small images, without cropping or enlargement',async()=>{
 const code=readFileSync(new URL('../static/admin/game-manager/image-drafts.js',import.meta.url),'utf8');
 for(const [width,height,expectedWidth,expectedHeight] of [[1536,1073,1400,978],[400,700,400,700],[1080,1920,788,1400],[600,600,600,600]]){
  const file={type:'image/jpeg',size:1000};
  const source={complete:true,naturalWidth:width,naturalHeight:height};
  const drawCalls=[],exports=[],stored=new Map();
  const canvas={width:0,height:0,getContext:()=>({drawImage:(...args)=>drawCalls.push(args)}),toBlob(cb,type,quality){
   exports.push({width:canvas.width,height:canvas.height,type,quality});
   cb({type,size:100});
  }};
  const db={close(){},transaction(){
   const tx={objectStore:()=>({put(value,key){stored.set(key,value);queueMicrotask(()=>tx.oncomplete());}})};
   return tx;
  }};
  const window={saveGame(){},saveCollection(){}};
  const document={getElementById:id=>id==='f_image'?{files:[file]}:null,querySelector:selector=>selector==='#imagePreview img'?source:null,createElement:tag=>{assert.equal(tag,'canvas');return canvas;}};
  const indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
  class FileReader{readAsDataURL(){this.result='data:image/webp;base64,fixture';queueMicrotask(()=>this.onload());}}
  const crypto={getRandomValues:a=>a.fill(7)};
  vm.runInNewContext(code,{window,document,indexedDB,FileReader,crypto});
  const path=await window.tgeSaveBulkImageDraft(file,123);
  assert.match(path,/\/Images\/Games\/manager-123-[a-f0-9]{16}\.webp$/);
  assert.equal(stored.get(path),'fixture');
  assert.deepEqual(drawCalls,[[source,0,0,expectedWidth,expectedHeight]]);
  assert.deepEqual(exports,[{width:expectedWidth,height:expectedHeight,type:'image/webp',quality:0.82}]);
 }
});


test('collection suggestions find distinct same-game projects before a collection exists',()=>{
 const category='decompilations-recompilations';
 const entry={category,title:'Marvel Vs. Capcom 2 Recompilation',link:'https://github.com/test/mvc2-recomp',collection:''};
 const published=[
  {id:4752,title:'Marvel Vs. Capcom 2 PC Port',category,link:'https://github.com/gibletto/mvc2-naomi-dc'},
  {id:2954,title:'Marvel vs. Capcom: Clash of Super Heroes Recompilation',category,link:'https://example.test/mvc1'},
  {id:1,title:'Marvel Vs. Capcom 3 Recompilation',category,link:'https://example.test/mvc3'},
  {id:2,title:'Marvel Vs. Capcom 2 PC Port 2',category,link:'https://example.test/mvc2-second',hidden:true,collection:'mvc2'},
  {id:3,title:'Marvel Vs. Capcom 2 Recompilation',category:'android-ports',link:'https://example.test/mvc2-android'},
  {id:4,title:'Marvel Vs. Capcom 2 Recompilation 2',category,link:'https://github.com/test/mvc2-recomp/releases/tag/v1'},
  {id:5,title:'Marvel Vs. Capcom 2: Special Edition Recompilation',category,link:'https://example.test/mvc2-special'}
 ];
 const drafts=[
  {...published[0],title:'Old local copy'},
  {id:6,title:'Marvel vs Capcom 2 Decompilation 3',category,link:'https://example.test/mvc2-third'},
  {id:7,title:'Marvel vs Capcom 2 Recompiled',category,link:'https://example.test/mvc2-edit'}
 ];
 const snapshot=JSON.stringify({published,drafts,entry});
 const related=findRelatedProjects('MARVEL VS. CAPCOM 2',entry,published,drafts);
 const ids=related.map(x=>x.record.id).sort((a,b)=>a-b);
 assert.deepEqual(ids,[2,6,7,4752]);
 // A fresh catalogue lookup before saving can reveal a newly added project.
 const newer=[...published,{id:8,title:'Marvel Vs. Capcom 2 Linux Port',category,link:'https://example.test/mvc2-linux'}];
 assert.deepEqual(findRelatedProjects('MARVEL VS. CAPCOM 2',entry,newer,drafts).map(x=>x.record.id).sort((a,b)=>a-b),[2,6,7,8,4752]);
 assert.equal(related.find(x=>x.record.id===4752).record.title,'Marvel Vs. Capcom 2 PC Port');
 assert.equal(related.find(x=>x.record.id===4752).localDraft,false);
 assert.equal(related.find(x=>x.record.id===6).localDraft,true);
 assert.equal(related.find(x=>x.record.id===2).record.hidden,true);
 assert.deepEqual(findRelatedProjects('MARVEL VS. CAPCOM 2',{...entry,collection:'mvc2'},published,drafts).map(x=>x.record.id).sort((a,b)=>a-b),[6,7,4752]);
 assert.deepEqual(findRelatedProjects('MARVEL VS. CAPCOM 2',{...entry,category:'mods'},published,drafts),[]);
 assert.deepEqual(findRelatedProjects('MARVEL VS. CAPCOM',entry,published,drafts),[]);
 assert.deepEqual(findRelatedProjects('MARVEL VS. CAPCOM 2',{...entry,id:6},published,drafts).map(x=>x.record.id).sort((a,b)=>a-b),[2,7,4752]);
 assert.equal(JSON.stringify({published,drafts,entry}),snapshot);
});
test('collection suggestions preserve title words and sequel numbers and exclude repeated X posts',()=>{
 const category='decompilations-recompilations',source_x_post=url;
 const entry={category,link:'https://example.test/new',source_x_post};
 const records=[
  {id:1,title:'Halo 2 Recompilation 7',category,link:'https://example.test/halo2-old'},
  {id:2,title:'Halo 2 PC Port',category,link:'https://example.test/halo2-same-post',source_x_post},
  {id:3,title:'Halo PC Port 2',category,link:'https://example.test/halo'},
  {id:4,title:'Halo 3 PC Port',category,link:'https://example.test/halo3'}
 ];
 assert.deepEqual(findRelatedProjects('Halo 2',entry,records).map(x=>x.record.id),[1]);
});

const expendable=`💥 EXPENDABLE: MILLENNIUM SOLDIER — Invaluable v0.9 is out now, featuring ultrawide support, high frame rates, enhanced OpenGL graphics and modern twin-stick controls!

Developed by PaulloDEC, this unofficial decompilation-based PC port modernises Rage Software's 1999 top-down run-and-gun shooter, combining reconstructed C code with a new OpenGL renderer and SDL3.

🔥 FEATURES:
✅ HIGH FRAME RATE SUPPORT — Frame interpolation delivers smooth motion at 60, 120, 144 FPS and beyond without altering the original gameplay speed.
✅ TWIN-STICK CONTROLS — Independently control movement and aiming, with remappable keyboard, mouse and controller inputs.

💿 Requires your own modern Steam or GOG copy of Expendable. No original game data is included.

💻 Available natively for:
🔹 Windows (x86)

Steam Deck and Linux are supported through Proton, with Steam Deck compatibility thoroughly tested by the developer.

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/PaulloDEC/Invaluable

📦 FREE DOWNLOAD v0.9:
🔗 https://github.com/PaulloDEC/Invaluable/releases/tag/v0.9

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com`;

test('Expendable natural introduction identifies Top Down Shooter, not control schemes or FPS',()=>{
 const choices={genre:[{value:'top-down-shooter',label:'Top Down Shooter'},'shoot-em-up','first-person-shooter','twin-stick-shooter','action','rpg']};
 for(const options of [{},choices]){
  for(const term of ['top-down run-and-gun shooter','top-down shooter','top down shooter','topdown shooter','top-down run & gun shooter','top-down twin-stick shooter','top–down run–and–gun shooter','top-down shooters']){
   const p=parsePost(expendable.replace('top-down run-and-gun shooter',term),'',options);
   assert.equal(p.genre1,'top-down-shooter',term);
   assert.equal(p.genre2,'',term);
   assert.equal(p.title,'Expendable: Millennium Soldier PC Port');
   assert.equal(p.category,'decompilations-recompilations');
   assert.equal(p.platform,'Windows');
   assert.equal(p.link,'https://github.com/PaulloDEC/Invaluable');
   assert.deepEqual(p.release_platforms.map(r=>r.id),['windows']);
   assert.deepEqual(p.detailWarnings,[]);
  }
 }
 const explicit=parsePost(expendable.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Genre: Action\n🔥 FEATURES:'),'',choices);
 assert.equal(explicit.genre1,'action');
 const alias=parsePost(expendable.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Genre: Top-down run-and-gun shooter\n🔥 FEATURES:'),'',choices);
 assert.equal(alias.genre1,'top-down-shooter');
 const secondary=parsePost(expendable.replace('top-down run-and-gun shooter','top-down shooter with RPG elements'),'',choices);
 assert.equal(secondary.genre1,'top-down-shooter');assert.equal(secondary.genre2,'rpg');
 for(const term of ['side-scrolling run-and-gun shooter','shooter','game with twin-stick controls','game with top-down shooter controls','game with an overhead camera']){
  assert.notEqual(parsePost(expendable.replace('top-down run-and-gun shooter',term),'',choices).genre1,'top-down-shooter',term);
 }
 assert.equal(parsePost(expendable,'',{genre:['racing','shoot-em-up']}).genre1,'');
});

test('Top Down Shooter is registered in both Manager genre selectors before any catalogue entry uses it',()=>{
 const html=readFileSync(new URL('../static/admin/game-manager/index.html',import.meta.url),'utf8');
 const start=html.indexOf('function tgeGenreKey('),end=html.indexOf('// End genre popularity helpers.',start);
 assert.ok(start>=0&&end>start);
 const context=vm.createContext({});
 vm.runInContext(html.slice(start,end),context);
 const groups=vm.runInContext("tgeGenreGroups([{genre1:'racing',genre2:'action'}])",context);
 const genre=groups.other.find(g=>g.key==='top-down-shooter');
 assert.equal(genre.label,'Top Down Shooter');assert.equal(genre.value,'top-down-shooter');assert.equal(genre.count,0);
 assert.equal(groups.popular.find(g=>g.key==='racing').count,1);
 const withGame=vm.runInContext("tgeGenreGroups([{genre1:'top-down-shooter',genre2:'top-down-shooter'}])",context);
 assert.equal(withGame.popular.filter(g=>g.key==='top-down-shooter').length,1);
 assert.equal(withGame.popular.find(g=>g.key==='top-down-shooter').count,2);
});

const legoRacers2=`🏁 LEGO RACERS 2 — PC Port v0.1.0-beta.3 is out now, featuring native Linux support, widescreen graphics, uncapped frame rates and cross-platform multiplayer!

Developed by Torisutan, this unofficial decompilation-based port of Attention to Detail's 2001 arcade racing game uses SDL3 to modernise the original Windows version, with Vulkan and OpenGL rendering.

💻 Available natively for:

🔹 Windows (32-bit and 64-bit)
🔹 Linux (x64 and ARM64)

🔥 FEATURES:
✅ UNCAPPED FRAME RATES — Play above the original 30 FPS limit without altering gameplay speed.

💿 Requires your own copy of LEGO Racers 2 for PC. Original game files are not included.

🔗 Project:
https://github.com/Torisutan/racers2-pc-sdl

🔗 Download:
https://github.com/Torisutan/racers2-pc-sdl/releases/tag/v0.1.0-beta.3

🔗 Original decompilation project:
https://github.com/Torisutan/racers2-pc-decomp

🌐 Discover more PC ports, recompilations and fan projects:

🔗 https://thegamingemporium.com`;

test('LEGO Racers 2 selects the labelled SDL port, not the upstream decompilation or its duplicate',()=>{
 const options={genre:[{value:'arcade-racing',label:'Arcade Racing'},'racing'],platform:['Windows','Arcade','Linux']};
 const p=parsePost(legoRacers2,'',options);
 const port='https://github.com/Torisutan/racers2-pc-sdl',upstream='https://github.com/Torisutan/racers2-pc-decomp';
 assert.equal(p.link,port);
 assert.equal(p.linkKind,'GitHub source page');
 assert.deepEqual(p.projectLinks,[port]);
 assert.equal(p.ambiguousLinks,false);
 assert.equal(p.category,'decompilations-recompilations');
 assert.equal(p.title,'Lego Racers 2 PC Port');
 assert.equal(p.platform,'Windows');
 assert.equal(p.genre1,'arcade-racing');
 assert.equal(p.genre2,'');
 assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','linux']);
 assert.equal(findDuplicate([{id:1,category:p.category,link:upstream}],p),null);
 assert.ok(findDuplicate([{id:2,category:p.category,link:port+'/releases/latest'}],p));
 // Heading formats are interchangeable, even with scheme-less copied X URLs.
 for(const heading of ['Project','Main project','Primary project URL','Official project link','GitHub','Source code']){
  const another=parsePost(legoRacers2.replace('Project:\n'+port,heading+': github.com/Torisutan/racers2-pc-sdl'));
  assert.equal(another.link,port,heading);
  assert.equal(another.ambiguousLinks,false);
 }
 // Download page or labelled official site remains the fallback if the
 // primary source link is unavailable; never choose the upstream repo.
 const noSource=legoRacers2.replace(port+'\n\n🔗 Download:', 'github.com/Torisutan/racers2-pc-s…\n\n🔗 Download:');
 assert.equal(parsePost(noSource).link,port+'/releases/tag/v0.1.0-beta.3');
 const noGithub=noSource.replace(port+'/releases/tag/v0.1.0-beta.3','https://racers2.example.test/download').replace('🌐 Discover more','🌍 Official project website:\nhttps://racers2.example.test\n\n🌐 Discover more');
 assert.equal(parsePost(noGithub).link,'https://racers2.example.test/');
 const truncatedUpstream=parsePost(legoRacers2.replace(upstream,'github.com/Torisutan/racers2-pc-d…'));
 assert.equal(truncatedUpstream.link,port);assert.deepEqual(truncatedUpstream.truncatedGithubPrefixes,[]);
 const reordered=legoRacers2.replace('🔗 Original decompilation project:\n'+upstream,'').replace('🔗 Project:', '🔗 Original decompilation project:\n'+upstream+'\n\n🔗 Project:');
 assert.equal(parsePost(reordered).link,port);
 assert.equal(parsePost('🎮 TEST — Native PC port\n🔗 Project:\nhttps://github.com/test/one\nhttps://github.com/test/two').link,'');
 assert.equal(parsePost('🎮 TEST — Native PC port\n🔗 Original decompilation project:\n'+upstream).link,'');
 // Inline prose must not inherit the preceding Project heading.
 const incidental=parsePost('🎮 TEST — Native PC port\n🔗 Project: '+port+'\nThanks to another developer at https://github.com/example/other');
 assert.equal(incidental.link,port);
});

test('named original version being modernised wins over an arcade genre adjective',()=>{
 for(const term of ['modernise','modernize','modernised','modernized','modernising','modernizing']){
  const p=parsePost(legoRacers2.replace('modernise',term));
  assert.equal(p.platform,'Windows',term);
 }
 const conflict=parsePost(legoRacers2.replace('with Vulkan','and derived from the Android release, with Vulkan'));
 assert.equal(conflict.platform,'');
 assert.ok(conflict.detailWarnings.includes('conflicting original platform descriptions'));
 const override=parsePost(legoRacers2.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Original platform: PlayStation\n🔥 FEATURES:'));
 assert.equal(override.platform,'PlayStation');
});

const gunRun=`💥 METAL SLUG 1–6, X & XX — GunRun v1.0.1 is out now, bringing the legendary run-and-gun series to modern PCs with true widescreen, 60 FPS, HDR and extensive gameplay improvements!

Developed by deaconblue5, this unofficial static recompilation collection brings together nine playable titles and variants from the Neo Geo, Atomiswave and Xbox 360, all running natively through a unified launcher.

💻 Available natively for:
🔹 Windows
🔹 Linux (Steam Deck supported)

🔥 FEATURES:
✅ NINE PLAYABLE GAMES — Metal Slug 1, 2, 2 Turbo, X, 3, 4, 5, 6 and XX in one launcher.
✅ 60 FPS SUPPORT — Optional frame interpolation delivers smoother motion while preserving original gameplay speed.
🚧 macOS, Android, ARM Linux and online multiplayer with rollback netcode are planned.
⚠️ 60 FPS support remains experimental.

🔗 GitHub:
https://github.com/deaconblue5/GunRun

🔗 Download:
https://github.com/deaconblue5/GunRun/releases/tag/v1.0.1

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com`;

test('Metal Slug GunRun selects the Run & Gun genre from a natural headline or introduction',()=>{
 const options={genre:[{value:'run-and-gun',label:'Run & Gun'},'top-down-shooter','shoot-em-up','first-person-shooter','action','rpg']};
 for(const choices of [{},options]){
  for(const term of ['run-and-gun series','run & gun series','run-and-gun shooter','run and gun action shooting game',"run ’n’ gun games",'side-scrolling run-and-gun shooter']){
   const p=parsePost(gunRun.replace('run-and-gun series',term),'',choices);
   assert.equal(p.genre1,'run-and-gun',term);assert.equal(p.genre2,'',term);
   assert.equal(p.title,'Metal Slug 1–6, X & XX Recompilation');
   assert.equal(p.category,'decompilations-recompilations');
   assert.equal(p.link,'https://github.com/deaconblue5/GunRun');
   assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','linux']);
  }
 }
 const intro=gunRun.replace('run-and-gun series','series').replace('collection brings together','collection of SNK’s run-and-gun shooters brings together');
 assert.equal(parsePost(intro,'',options).genre1,'run-and-gun');
 const labelled=gunRun.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Genre: Run & Gun\n🔥 FEATURES:');
 assert.equal(parsePost(labelled,'',options).genre1,'run-and-gun');
 const secondary=intro.replace('run-and-gun shooters','run & gun game with RPG elements');
 assert.equal(parsePost(secondary,'',options).genre2,'rpg');
 const explicit=gunRun.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Genre: Action\n🔥 FEATURES:');
 assert.equal(parsePost(explicit,'',options).genre1,'action');
 const topDown=parsePost(expendable,'',options);
 assert.equal(topDown.genre1,'top-down-shooter');assert.equal(topDown.genre2,'');
 for(const term of ['run-and-gun controls','run-and-gun gameplay','run-and-gun-inspired features']){
  assert.notEqual(parsePost(gunRun.replace('run-and-gun series',term),'',options).genre1,'run-and-gun');
 }
 assert.equal(parsePost(gunRun,'',{genre:['racing','shoot-em-up']}).genre1,'');
});

test('Run & Gun is permanently registered and uses the canonical key without inflating genre popularity',()=>{
 const html=readFileSync(new URL('../static/admin/game-manager/index.html',import.meta.url),'utf8');
 const start=html.indexOf('function tgeGenreKey('),end=html.indexOf('// End genre popularity helpers.',start);
 const context=vm.createContext({});
 vm.runInContext(html.slice(start,end),context);
 const groups=vm.runInContext("tgeGenreGroups([{genre1:'racing'}])",context);
 const genre=groups.other.find(g=>g.key==='run-and-gun');
 assert.equal(genre.label,'Run & Gun');assert.equal(genre.value,'run-and-gun');assert.equal(genre.count,0);
 const used=vm.runInContext("tgeGenreGroups([{genre1:'run-and-gun',genre2:'Run & Gun'}])",context);
 assert.equal(used.popular.filter(g=>g.key==='run-and-gun').length,1);
 assert.equal(used.popular.find(g=>g.key==='run-and-gun').count,2);
});

const infinityPlus1=`⚔️ PHANTASY STAR PORTABLE 2 INFINITY — InfinityPlus1 (∞+1) is out now, featuring native PC gameplay, 60 FPS, restored online multiplayer and dedicated server hosting!

Developed by rolandhazoto, this unofficial static recompilation of Alfa System and SEGA's 2011 PSP action RPG builds a native PC executable from your own game files, alongside a clean-room multiplayer client and server.

🔥 FEATURES:
✅ ENHANCED GRAPHICS — High resolutions, 60 FPS, Direct3D 11, OpenGL, FXAA, extended draw distances and HD texture pack support.
✅ RESTORED ONLINE MULTIPLAYER — Join online lobbies, form parties, complete missions together and communicate through chat and Simple Mail.

💿 Requires your own Phantasy Star Portable 2 Infinity PSP disc image (NPJH-50332) and the English translation patch, unless already patched. Original game files are not included.

💻 Available natively for:
🔹 Windows 10/11 (64-bit)

🚧 Experimental native Linux and Steam Deck builds are available but have not yet been tested on physical Linux hardware.

⭐ Support the developer with a GitLab star!

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://gitlab.com/rolandhazoto/Plus1

📦 FREE DOWNLOAD:
🔗 https://sourceforge.net/projects/plus1/files/latest/download

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com`;

test('Phantasy Star Portable 2 Infinity prefers its GitLab source over the SourceForge direct download',()=>{
 const source='https://gitlab.com/rolandhazoto/Plus1',files='https://sourceforge.net/projects/plus1/files/';
 const p=parsePost(infinityPlus1);
 assert.equal(p.link,source);
 assert.equal(p.linkKind,'GitLab source page');
 assert.equal(p.ambiguousLinks,false);
 assert.deepEqual(p.projectLinks,[source,files]);
 assert.equal(p.title,'Phantasy Star Portable 2 Infinity Recompilation');
 assert.equal(p.platform,'PSP');
 assert.equal(p.genre1,'rpg');assert.equal(p.genre2,'action');
 assert.equal(p.category,'decompilations-recompilations');
 assert.deepEqual(p.release_platforms.map(r=>r.id),['windows']);
 assert.equal(parsePost(infinityPlus1.replace(source,'gitlab.com/rolandhazoto/Plus1')).link,source);
 assert.equal(parsePost(infinityPlus1.replace('💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:\n🔗 '+source,'🔗 GitLab: gitlab.com/rolandhazoto/Plus1')).link,source);
 const noSource=infinityPlus1.replace(source,'gitlab.com/rolandhazoto/Plu…');
 assert.equal(parsePost(noSource).link,files);
 assert.equal(parsePost(noSource).linkKind,'SourceForge files page');
 assert.ok(findDuplicate([{id:1,category:p.category,link:'https://gitlab.com/ROLANDHAZOTO/plus1/-/releases/v1'}],p));
 assert.ok(findDuplicate([{id:2,category:p.category,link:'https://sourceforge.net/projects/plus1/'}],p));
 assert.equal(findDuplicate([{id:3,category:p.category,link:'https://gitlab.com/rolandhazoto/Plus1/-/tree/main/another-project'}],p),null);
 assert.equal(findDuplicate([{id:4,category:p.category,link:'https://gitlab.com/rolandhazoto/other'}],p),null);
});

test('hosted source repositories, release pages and direct downloads have provider-independent priorities',()=>{
 const make=(body)=>'🎮 TEST — Native PC port\n'+body;
 const cases=[
  ['GitLab','https://gitlab.com/group/subgroup/Project','https://gitlab.com/group/subgroup/Project/-/releases/v1','https://gitlab.com/group/subgroup/Project/-/releases/v1/downloads/game.zip'],
  ['Codeberg','https://codeberg.org/owner/Project','https://codeberg.org/owner/Project/releases/tag/v1','https://codeberg.org/owner/Project/releases/download/v1/game.zip'],
  ['Bitbucket','https://bitbucket.org/owner/project','https://bitbucket.org/owner/project/downloads/','https://bitbucket.org/owner/project/downloads/game.zip']
 ];
 for(const [name,source,releases,asset] of cases){
  const pair=make('🔗 '+name+':\n'+source+'\n📦 DOWNLOAD:\n'+asset+'\n🌍 OFFICIAL WEBSITE:\nhttps://project.example.test');
  const p=parsePost(pair);
  assert.equal(p.link,source,name);assert.equal(p.linkKind,name+' source page');
  assert.equal(importProjectURL(asset),releases,name);
  assert.equal(canonicalProject(releases),source,name);
  assert.equal(projectKey(releases),projectKey(source),name);
  assert.equal(isSourceRepositoryURL(source),true,name);
  assert.equal(isSourceRepositoryURL(releases),true,name);
  const fallback=parsePost(pair.replace(source,'https://t.co/short'));
  assert.equal(fallback.link,releases,name);
  assert.equal(parsePost(make(source+'\n'+asset)).link,source,name);
 }
 assert.equal(parsePost(make('🔗 SourceHut: git.sr.ht/~owner/project\n📦 Download: https://downloads.example.test/game.zip')).link,'https://git.sr.ht/~owner/project');
 assert.equal(parsePost(make('💻 SOURCE CODE:\nhttps://forge.example.test/owner/project\n📦 DOWNLOAD:\nhttps://downloads.example.test/game.zip')).link,'https://forge.example.test/owner/project');
 assert.equal(parsePost(make('📦 RELEASES:\nhttps://forge.example.test/project/releases\n🌍 OFFICIAL WEBSITE:\nhttps://project.example.test')).link,'https://forge.example.test/project/releases');
 assert.equal(parsePost(make('📦 DOWNLOAD:\nhttps://downloads.example.test/game.zip\n🌍 OFFICIAL WEBSITE:\nhttps://project.example.test')).link,'https://project.example.test/');
 assert.equal(parsePost(make('📦 DOWNLOAD: https://downloads.example.test/game.zip\nThanks to https://unrelated.example.test')).link,'https://downloads.example.test/game.zip');
 assert.equal(importProjectURL('https://sourceforge.net/projects/plus1/files/v1/game.zip/download'),'https://sourceforge.net/projects/plus1/files/v1/');
 assert.equal(parsePost(make('https://sourceforge.net/projects/plus1/\nhttps://sourceforge.net/projects/plus1/files/latest/download')).link,'https://sourceforge.net/projects/plus1/');
 assert.equal(isSourceRepositoryURL('https://sourceforge.net/projects/plus1/files/'),false);
});

test('non-GitHub source detection never guesses between equally ranked repositories or navigation links',()=>{
 const make=(body)=>'🎮 TEST — Native PC port\n'+body;
 assert.equal(parsePost(make('💻 SOURCE CODE:\nhttps://gitlab.com/owner/one\nhttps://codeberg.org/owner/two')).ambiguousLinks,true);
 assert.equal(parsePost(make('💻 SOURCE CODE:\nhttps://gitlab.com/owner/one\nhttps://codeberg.org/owner/two')).link,'');
 assert.equal(parsePost(make('https://gitlab.com/users/sign_in\nhttps://gitlab.com/group/sub/project/-/issues/10\nhttps://codeberg.org/owner/project/issues/1')).link,'');
 assert.equal(parsePost(make('🔗 GitLab: https://gitlab.com/owner/project\n🔗 Original decompilation project: https://codeberg.org/owner/base')).link,'https://gitlab.com/owner/project');
 assert.equal(isSourceRepositoryURL('https://gitlab.com/owner/project/-/issues'),false);
 const p=parsePost(make('💻 SOURCE CODE:\nhttps://gitlab.com/owner/project\nhttps://github.com/owner/pr…'));
 const known={id:1,link:'https://github.com/owner/project'};
 assert.equal(suggestKnownGithubSource(p,[known]).link,p.link);
});

test('StarCraft 64 N64-to-PS2 preview is a Console To Console port, not a second decompilation listing',()=>{
 const post=`🚀 STARCRAFT 64 — PlayStation 2 Recompilation v0.4.0 brings Blizzard's legendary strategy game to Sony's console with native rendering, DualShock 2 controls and custom graphics settings!

Developed by Santolege, this unofficial static recompilation of Blizzard Entertainment and Mass Media's 2000 Nintendo 64 real-time strategy game builds upon n0madic's StarCraft64-recomp and N64Recomp.

🔥 FEATURES:
✅ NATIVE PS2 EXECUTION — Recompiled game code targeting the PlayStation 2 Emotion Engine processor.
✅ NATIVE GRAPHICS — Rendering through the PS2 Graphics Synthesizer.
🎮 Target platform: PlayStation 2.
💿 Requires your own original North American StarCraft 64 ROM in big-endian Z64 format. An offline BPS patch installer generates the PS2 disc image.
⚠️ Currently a Stage 4 preview tested in PCSX2. Physical PS2 compatibility, complete campaigns and multiplayer remain unverified.
💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/Santolege/StarCraft64PS2
📦 FREE DOWNLOAD v0.4.0:
🔗 https://github.com/Santolege/StarCraft64PS2/releases/tag/v0.4.0
🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com
#StarCraft #StarCraft64 #Nintendo64 #N64 #PS2 #RTS #StaticRecompilation #ConsolePort`;
 const p=parsePost(post);
 assert.equal(p.title,'StarCraft 64 PlayStation 2 Port');
 assert.equal(p.category,'console-ports');
 assert.equal(p.platform,'Nintendo 64');
 assert.equal(p.genre1,'real-time-strategy');
 assert.equal(p.link,'https://github.com/Santolege/StarCraft64PS2');
 assert.deepEqual(p.additionalCategories,[]);
 assert.deepEqual(p.release_platforms,[]);
 const plan=planCategoryEntries({...p,collection:'starcraft-64'},p,[p.category,...p.additionalCategories],[],[]);
 assert.equal(plan.entries.length,1);
 assert.equal(plan.entries[0].category,'console-ports');
 assert.equal(plan.entries[0].platform,'');
 assert.equal(plan.entries[0].collection,'');
 assert.deepEqual(plan.entries[0].release_platforms,[]);
});

test('direct cross-console targets generalise across console families, aliases and explicit category labels',()=>{
 const examples=[
  ['PS2','N64','PlayStation 2','Nintendo 64'],
  ['PS Vita','PlayStation Portable','PS Vita','PSP'],
  ['Sega Genesis','SNES','Sega Megadrive','SNES'],
  ['Nintendo Switch 2','Nintendo Switch','Nintendo Switch 2','Nintendo Switch'],
  ['Xbox One','Xbox 360','Xbox One','Xbox 360'],
  ['Wii U','GameCube','Wii U','GameCube'],
  ['PS2','PS1','PlayStation 2','PlayStation'],
  ['Sega Saturn','Neo Geo','Sega Saturn','Neo Geo'],
  ['PC Engine','NES','PC Engine','NES'],
 ];
 for(const [target,source,label,original] of examples){
  const post=`🎮 EXAMPLE — Native port v1.0\nDeveloped as a port from ${source} to ${target}.\n🎮 Target platform: ${target}.\nhttps://github.com/test/example`;
  const p=parsePost(post);
  assert.equal(p.platform,original,source+' to '+target);
  assert.equal(p.category,'console-ports',source+' to '+target);
  assert.equal(p.title,'Example '+label+' Port');
  assert.deepEqual(p.additionalCategories,[]);
 }
 const multi=parsePost('🎮 EXAMPLE — PS Vita and Xbox 360 Port v1.0\nDeveloped as a port of the PSP racing game.\nhttps://github.com/test/example');
 assert.equal(multi.title,'Example PS Vita and Xbox 360 Port');
 const explicit=parsePost('🎮 EXAMPLE — PS2 Recompilation\nDeveloped as a static recompilation of the N64 racing game.\n🎮 GAME DETAILS:\n🔹 Category: Decompilations & Recompilations\n🔹 Additional categories: Decompilations & Recompilations\n🔹 Original platform: Nintendo 64\n🔹 Genre: Racing');
 assert.equal(explicit.category,'console-ports');
 assert.deepEqual(explicit.additionalCategories,[]);
 assert.equal(parsePost('🎮 EXAMPLE — PS2 Port\n🎮 GAME DETAILS:\n🔹 Category: Console To Console Ports\n🔹 Original platform: Nintendo 64').category,'console-ports');
});

test('same-console recompilations, future targets, unrelated reference consoles and genuine multi-platform projects retain their categories',()=>{
 const make=(detail,intro,extra='')=>parsePost(`🎮 EXAMPLE — ${detail}\n${intro}\n${extra}\nhttps://github.com/test/example`);
 const same=make('PS2 Recompilation','Developed as a static recompilation of the original PlayStation 2 racing game.','🎮 Target platform: PS2.');
 assert.notEqual(same.category,'console-ports');
 assert.deepEqual(same.additionalCategories,[]);
 const pc=make('PC Recompilation','Developed as a static recompilation of the N64 racing game.','💻 Available natively for:\n🔹 Windows\n🔹 Linux\n🚧 PS2 port planned for the future.');
 assert.equal(pc.category,'decompilations-recompilations');
 assert.deepEqual(pc.additionalCategories,[]);
 const future=make('Static Recompilation','Developed as a static recompilation of the N64 racing game with plans to bring it to PS2.','🎮 Target platform: PS2 (planned).');
 assert.notEqual(future.category,'console-ports');
 const reference=make('Recompilation','Developed as a static recompilation of the N64 racing game with PS2 controller support.');
 assert.notEqual(reference.category,'console-ports');
 const both=make('Recompilation','Developed as a static recompilation of the N64 racing game.','💻 Available natively for:\n🔹 Windows\n🔹 PlayStation 2\n🔹 PSP (planned)');
 assert.equal(both.category,'decompilations-recompilations');
 assert.deepEqual(both.additionalCategories,['console-ports']);
 assert.equal(both.categoryTitles['console-ports'],'Example PlayStation 2 Port');
 const mod=make('Mod','Developed as a mod of the N64 racing game.','🎮 Target platform: PS2.');
 assert.equal(mod.category,'mods');
});

test('visible category checklist can deselect the primary or any extra without losing card data; only checked cards are reviewed and staged',async()=>{
 const source=readFileSync(new URL('../static/admin/game-manager/x-import-ui.js',import.meta.url),'utf8');
 // Exercise the real UI selection, review and navigation functions without
 // requiring Chromium. The mocked browser test additionally clicks the
 // actual controls and checks the published/draft records and artwork.
 const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 function element(){
  return {children:[],textContent:'',checked:false,hidden:false,
   append(...children){this.children.push(...children);},
   replaceChildren(...children){this.children=children;},
   querySelectorAll(){return this.children.flatMap(c=>c.children||[]).filter(c=>c.type==='checkbox');},
   focus(){}};
 }
 const ids=new Map(),$=id=>{if(!ids.has(id))ids.set(id,element());return ids.get(id);};
 const make=(tag,text='')=>({...element(),textContent:text});
 const decomp='decompilations-recompilations',android='android-ports',mods='mods';
 $('f_category').options=[{value:decomp},{value:android},{value:mods}];
 const card=(category,notes,file)=>({category,notes,file,el:element(),titleEdited:false,invalid:false});
 const primary=card(decomp,'PC notes','pc.png'),extra=card(android,'Android notes','android.png');
 const extras=new Map([[android,extra]]),additionalSelected=new Set([android]);
 $('tgeXIncludePrimary').checked=true;
 const context={$,make,document:{createTextNode:text=>({textContent:text})},categoryLabel:v=>v,categoryOf:c=>c.category,
  primary,active:primary,extras,additionalSelected,allCards:()=>[primary,...extras.values()],
  createCard:c=>card(c,'',''),updateButtons(){const any=$('tgeXIncludePrimary').checked||additionalSelected.size>0;$('tgeXDraft').disabled=!any;},
  refreshPlan(){},baseTitle:c=>c.category,readCard:c=>{if(c.invalid)throw Error('Unfilled excluded card');return {category:c.category,title:c.category,link:'https://example.test/port',notes:c.notes,source_import:'x-text',source_x_post:''};}};
 vm.createContext(context);
 vm.runInContext(
  extract(' function selectedCards(){',' function updateButtons(){')+
  extract(' function ensureExtras(){',' function navigate(delta)')+
  extract(' function reviewedCards(',' function planSignature(')+
  '\nthis.selectedCards=selectedCards;this.renderCategoryChoices=renderCategoryChoices;this.renderNavigation=renderNavigation;this.reviewedCards=reviewedCards;',context);
 const selectCategory=(category,value)=>{
  const check=$('tgeXPreparedCategories').querySelectorAll('input').find(c=>c.value===category);
  assert.ok(check);check.checked=value;check.onchange();
 };
 const selectPrimary=value=>{$('tgeXIncludePrimary').checked=value;context.renderNavigation();};
 context.renderCategoryChoices();context.renderNavigation();
 assert.equal($('tgeXPrimaryLabel').textContent,decomp);
 assert.equal($('tgeXSelectionCount').textContent,'Entries to import (2 selected)');
 selectPrimary(false);primary.invalid=true;
 assert.equal(primary.el.hidden,true);
 assert.equal(extra.el.hidden,false);
 assert.equal(context.reviewedCards().length,1);
 assert.equal(context.reviewedCards()[0].record.category,android);
 assert.equal($('tgeXSelectionCount').textContent,'Entries to import (1 selected)');
 selectCategory(android,false);
 assert.equal($('tgeXDraft').disabled,true);
 assert.equal(context.selectedCards().length,0);
 assert.match($('tgeXSelectionHint').textContent,/No categories selected/);
 selectPrimary(true);
 assert.equal(primary.notes,'PC notes');assert.equal(primary.file,'pc.png');
 selectCategory(android,true);
 selectPrimary(false);
 assert.equal(extra.notes,'Android notes');assert.equal(extra.file,'android.png');
 const reviewed=context.reviewedCards(),plan=planReviewedEntries(reviewed,[]);
 assert.equal(plan.entries.length,1);assert.equal(plan.entries[0].category,android);
 const b=await draftBridge();
 const records=plan.entries.map((r,i)=>({...r,id:i+2}));
 await b.bridge.stageMany(records,reviewed.map(r=>({name:r.card.file})));
 assert.deepEqual(b.uploads,[{name:'android.png',id:2}]);
 assert.equal(b.getStorage().games.filter(g=>g.category===decomp).length,0);
 assert.equal(b.getStorage().games.find(g=>g.id===2).category,android);
 const writes=[];
 const published=await publishPreparedEntries(records,{
  readImage:async path=>({base64:path}),
  send:async req=>{writes.push(req);return {id:req.record.id,record:{...req.record,date_added:'2026-12-29'}};}
 });
 assert.equal(published.failed,null);
 assert.equal(writes.length,1);assert.equal(writes[0].record.category,android);
 assert.equal(writes[0].imageUpload.base64,'/images/2.webp');
 // Add a new category and uncheck/recheck it without touching other cards.
 const check=$('tgeXAdditionalCategories').querySelectorAll('input').find(c=>c.value===mods);
 assert.ok(check);check.checked=true;check.onchange();
 assert.equal(context.selectedCards().length,2);
 selectCategory(mods,false);assert.equal(context.selectedCards().length,1);
});

test('series choices reuse canonical Manager names and include fresh catalogue and local draft series',async()=>{
 const b=await draftBridge();
 assert.deepEqual(Array.from(b.bridge.seriesChoices()),['Halo','Sonic the Hedgehog']);
 const choices=importSeriesChoices(['Halo','Sonic the Hedgehog','Metal Slug'],[
  {series:'HALO'},{series:'New Series'},{series:'Sonic  the Hedgehog'},{series:'Halo Wars'},{series:'The Halo Universe'},
  {series:''},{series:null},{series:42}],[{series:'Draft Series'},{series:'NEW SERIES'}]);
 assert.equal(choices.length,7);
 assert.deepEqual(searchImportSeries(choices,'  hAlO  '),['Halo','Halo Wars','The Halo Universe']);
 assert.deepEqual(searchImportSeries(choices,'sonic   the'),['Sonic the Hedgehog']);
 assert.deepEqual(searchImportSeries(choices,'fresh missing series'),[]);
 assert.ok(choices.includes('New Series')&&choices.includes('Draft Series'));
 assert.equal(seriesNameKey('  Metal   Slug '),'metal slug');
});

test('each X import card has an independent optional series picker and saves only explicitly selected names',async()=>{
 const source=readFileSync(new URL('../static/admin/game-manager/x-import-ui.js',import.meta.url),'utf8');
 const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 function element(value=''){
  return {value,hidden:true,textContent:'',children:[],listeners:{},
   addEventListener(type,fn){this.listeners[type]=fn;},replaceChildren(...args){this.children=args;},append(...args){this.children.push(...args);},
   querySelectorAll(){return [];}};
 }
 const make=(tag,label='')=>({...element(),tag,textContent:label});
 const card=(category)=>{
  const fields={Title:element('Test '+category),Project:element('https://example.test/series-port'),Category:element(category),
   Platform:element('Windows'),Genre:element('action'),Genre2:element(),Video:element(),Collection:element(),
   Notes:element('Test notes'),Recent:{checked:true},Platforms:element(),Series:element(),SeriesSearch:element(),SeriesHint:element(),SeriesMatches:element()};
  fields.Genre.options=fields.Genre2.options=['action','rpg','creature-collector'].map(value=>({value,textContent:value}));
  fields.GenreHint=element();
  return {fields};
 };
 const pc=card('decompilations-recompilations'),android=card('android-ports');
 const text={value:'Test post'},url={value:''};
 const ctx={field:(c,n)=>c.fields[n],bridge:{seriesChoices:()=>['Halo','Metal Slug','Halo Wars']},
  verifiedGames:[{series:'Fresh Series'}],verifiedDrafts:[{series:'Draft Series'}],
  seriesNameKey,importSeriesChoices,searchImportSeries,franchiseGenreDefaults,make,refreshPlan(){},categoryLabel:v=>v,categoryUsesPlatforms,projectKey,importProjectURL,releaseId,
  $:id=>id==='tgeXText'?text:url,parsed:{source_x_post:''},loadedText:'Test post',loadedUrl:''};
 vm.createContext(ctx);
 vm.runInContext(extract(' function availableSeries(){',' function relatedTo(card){')+
  extract(' function readCard(card){',' function reviewedCards(')+
  '\nthis.initSeriesPicker=initSeriesPicker;this.readCard=readCard;',ctx);
 ctx.initSeriesPicker(pc);ctx.initSeriesPicker(android);
 const search=(c,text)=>{c.fields.SeriesSearch.value=text;c.fields.SeriesSearch.listeners.input();};
 const choose=(c,name)=>{const button=c.fields.SeriesMatches.children.find(x=>x.textContent===name);assert.ok(button);button.listeners.click();};
 assert.equal(ctx.readCard(pc).series,'');
 // Simulate the automatic suggestion calculated from the fresh catalogue
 // during extraction; both category cards start with the same suggestion.
 ctx.parsed.seriesSuggestion={selected:'Halo',matches:['Halo'],reason:'existing game'};
 ctx.initSeriesPicker(pc);ctx.initSeriesPicker(android);
 assert.equal(ctx.readCard(pc).series,'Halo');
 assert.equal(ctx.readCard(android).series,'Halo');
 assert.equal(pc.seriesAuto,true);assert.equal(android.seriesAuto,true);
 assert.match(pc.fields.SeriesHint.textContent,/automatically selected: Halo/);
 pc.fields.SeriesSearch.listeners.focus();choose(pc,'— No series —');
 assert.equal(ctx.readCard(pc).series,'');assert.equal(pc.seriesAuto,false);
 assert.equal(ctx.readCard(android).series,'Halo');
 search(pc,'halo');choose(pc,'Halo');assert.equal(pc.seriesAuto,false);
 search(android,'fresh');choose(android,'Fresh Series');
 assert.equal(android.seriesAuto,false);
 assert.equal(ctx.readCard(pc).series,'Halo');
 assert.equal(ctx.readCard(android).series,'Fresh Series');
 search(android,'not found');
 assert.equal(android.fields.Series.value,'');
 assert.throws(()=>ctx.readCard(android),e=>e.fieldName==='SeriesSearch'&&/Use new series/.test(e.message));
 // The reported publish failure: typed search text previously could not
 // create Fate. Explicit creation now works even with an existing partial match.
 ctx.verifiedGames.push({series:'Threads of Fate'});
 search(android,'Fate');choose(android,'Use new series: Fate');
 assert.equal(ctx.readCard(android).series,'Fate');
 search(pc,'fate');choose(pc,'Fate');
 assert.equal(ctx.readCard(pc).series,'Fate');
 assert.equal(pc.fields.SeriesMatches.children.some(x=>x.textContent==='Use new series: fate'),false);
 const franchiseCard=card('android-ports');ctx.initSeriesPicker(franchiseCard);
 search(franchiseCard,'Pokémon');choose(franchiseCard,'Use new series: Pokémon');
 assert.equal(ctx.readCard(franchiseCard).genre1,'rpg');assert.equal(ctx.readCard(franchiseCard).genre2,'creature-collector');
 assert.equal(ctx.readCard(pc).genre1,'action');assert.equal(ctx.readCard(android).genre1,'action');
 const newSeriesRecords=planReviewedEntries([pc,android].map(c=>({record:ctx.readCard(c),automaticTitle:false})),[]).entries.map((r,i)=>({...r,id:i+2}));
 const newSeriesBridge=await draftBridge();
 await newSeriesBridge.bridge.stageMany(newSeriesRecords,[null,null]);
 assert.deepEqual(newSeriesBridge.getStorage().games.filter(g=>g.id>1).map(g=>g.series),['Fate','Fate']);
 const reminder={name:'Fate',status:'missing',message:'Series artwork needed: Fate'};
 const newSeriesPublished=await publishPreparedEntries(newSeriesRecords,{send:async req=>({id:req.record.id,record:{...req.record},...(req.record.id===3?{seriesArtworkReminder:reminder}:{})})});
 assert.equal(newSeriesPublished.failed,null);assert.deepEqual(newSeriesPublished.seriesArtworkReminders,[reminder]);
 search(pc,'halo');choose(pc,'Halo');
 search(android,'not found');
 choose(android,'— No series —');
 assert.equal(ctx.readCard(android).series,'');
 search(android,'metal');choose(android,'Metal Slug');
 assert.equal(ctx.readCard(pc).series,'Halo');
 assert.equal(ctx.readCard(android).series,'Metal Slug');
 const records=planReviewedEntries([pc,android].map(c=>({record:ctx.readCard(c),automaticTitle:false})),[]).entries.map((r,i)=>({...r,id:i+2}));
 const b=await draftBridge();
 await b.bridge.stageMany(records,[null,null]);
 assert.deepEqual(b.getStorage().games.filter(g=>g.id>1).map(g=>g.series),['Halo','Metal Slug']);
 const writes=[];
 const published=await publishPreparedEntries(records,{send:async req=>{writes.push(req.record);return {id:req.record.id,record:{...req.record}};}});
 assert.equal(published.failed,null);assert.deepEqual(writes.map(r=>r.series),['Halo','Metal Slug']);
 const mismatched=await publishPreparedEntries(records,{send:async req=>({id:req.record.id,record:{...req.record,series:''}})});
 assert.equal(mismatched.confirmed.length,0);assert.match(mismatched.failed.message,/Publication could not be verified/);
});

test('Final Fantasy XIII-2 console port detects the existing RPG genre from JRPG prose without a new genre',()=>{
 const post=`⚔️ FINAL FANTASY XIII-2 — Nintendo Switch 2 Recompilation v1.0 is out now, with early testing achieving 60 FPS at 1080p in docked mode!

Developed by wesleyxdz, this unofficial console-to-console port of Square Enix's 2011 Xbox 360 JRPG combines recomp-nx's FNXF XIII-2 static recompilation with RAMIEL's Gungnir Switch 2 compatibility layer.

🔥 FEATURES:
✅ NATIVE SWITCH 2 EXECUTION — Xbox 360 game code statically recompiled to native ARM64 code.
✅ 60 FPS SUPPORT — Developer testing achieved 60 FPS during the opening gameplay sequence in docked mode.
💿 Requires your own Xbox 360 game copy, Title Update 6 and a homebrew-enabled Nintendo Switch 2.

💻 Available natively for:
🔹 Nintendo Switch 2 (build from source)

🚧 Experimental first release. Only the opening sections have been tested. Full-game compatibility, DLC and handheld gameplay remain unverified.

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/wesleyxdz/ffxiii-2-switch2
📦 FREE SOURCE & BUILD KIT v1.0:
🔗 https://github.com/wesleyxdz/ffxiii-2-switch2/releases/tag/v1.0
🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com
#FinalFantasy #FFXIII2 #SquareEnix #Xbox360 #NintendoSwitch2 #Switch2 #JRPG`;
 const choices={genre:[{value:'rpg',label:'RPG'},'first-person-shooter','action','strategy','MMORPG']};
 for(const options of [{},choices]){
  const p=parsePost(post,'',options);
  assert.equal(p.title,'Final Fantasy XIII-2 Nintendo Switch 2 Port');
  assert.equal(p.category,'console-ports');
  assert.equal(p.platform,'Xbox 360');
  assert.equal(p.genre1,'rpg');
  assert.equal(p.genre2,'');
  assert.equal(p.link,'https://github.com/wesleyxdz/ffxiii-2-switch2');
  assert.deepEqual(p.additionalCategories,[]);
  assert.deepEqual(p.release_platforms,[]);
 }
});

test('common RPG subtypes map to RPG in natural descriptions and explicit genre fields, without duplicate secondary genres',()=>{
 const options={genre:[{value:'rpg',label:'RPG'},'action','strategy','MMORPG']};
 const make=(intro,details='')=>parsePost('🎮 EXAMPLE — Native PC Port\nDeveloped as a port of '+intro+'.\n'+details+'\nhttps://github.com/example/project','',options);
 for(const genre of ['JRPG','JRPGs','J-RPG','Japanese RPG','Japanese-style role-playing game','CRPG','WRPG','ARPG','role-playing game','RPG']){
  const natural=make('the 2004 PC '+genre);
  assert.equal(natural.genre1,'rpg',genre);
  assert.equal(natural.genre2,'',genre);
  const explicit=make('the 2004 PC game','🎮 GAME DETAILS:\n🔹 Genre: '+genre+'\n🔹 Secondary genre: RPG');
  assert.equal(explicit.genre1,'rpg',genre);
  assert.equal(explicit.genre2,'',genre);
  assert.deepEqual(explicit.detailWarnings,[],genre);
 }
 const secondary=make('a JRPG with action elements');
 assert.equal(secondary.genre1,'rpg');assert.equal(secondary.genre2,'action');
 const separate=make('an MMORPG game');
 assert.equal(separate.genre1,'MMORPG');assert.notEqual(separate.genre1,'rpg');
 const legacy=parsePost('🎮 EXAMPLE — Native PC Port\nDeveloped as a port of the PC game.\n🎮 GAME DETAILS:\n🔹 Genre: JRPG','',{genre:[{value:'rpg',label:'RPG'},{value:'jrpg',label:'JRPG'}]});
 assert.equal(legacy.genre1,'rpg');
});

test('Metal Slug 2 MS2EX source-level reconstruction selects Decompilations & Recompilations and native PC title',()=>{
 const post=`💥 METAL SLUG 2 — MS2EX v0.2.0 is out now, bringing the arcade classic natively to PC with widescreen support, up to 240Hz, online co-op and optional slowdown removal!

Developed by Andreas711, this unofficial source-level reconstruction of SNK's 1998 Neo Geo arcade run & gun game translates the original 68000 game code and Z80 sound driver into portable C++20, without CPU emulation.

🔥 FEATURES:
✅ AUTHENTIC GAMEPLAY — All six missions and the ending are playable, with 103,938 frames verified against MAME without discrepancies.
✅ MODDING SUPPORT — Customise gameplay values, graphics, colours, sounds and rules, with five example mods included.

⚠️ Online multiplayer has not yet been tested between separate households. Linux and macOS builds remain untested.

💿 Requires your own Metal Slug 2 arcade ROM set (NGM-2410, mslug2.zip). Original game files are not included.

💻 Available natively for:
🔹 Windows 10/11 (64-bit)

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/Andreas711/MS2EX
📦 FREE DOWNLOAD v0.2.0:
🔗 https://github.com/Andreas711/MS2EX/releases/tag/v0.2.0
🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com
#MetalSlug2 #MetalSlug #SNK #NeoGeo #Decompilation #ReverseEngineering #GamePreservation #RetroGaming #RunAndGun #PCGaming`;
 const choices={category:['decompilations-recompilations','mods','android-ports','console-ports'],genre:[{value:'run-and-gun',label:'Run & Gun'},'action','shoot-em-up'],platform:['Neo Geo','Arcade','Windows']};
 for(const options of [{},choices]){
  const p=parsePost(post,'',options);
  assert.equal(p.title,'Metal Slug 2 PC Port');
  assert.equal(p.category,'decompilations-recompilations');
  assert.equal(p.platform,'Neo Geo');
  assert.equal(p.genre1,'run-and-gun');
  assert.equal(p.genre2,'');
  assert.equal(p.link,'https://github.com/Andreas711/MS2EX');
  assert.deepEqual(p.release_platforms.map(r=>r.id),['windows']);
  assert.deepEqual(p.additionalCategories,[]);
 }
});

test('direct reconstruction of original source and machine code qualifies; incidental assets, wrappers and mods do not',()=>{
 const make=(intro,head='Native rebuild',systems=['Windows'])=>parsePost('🎮 EXAMPLE — '+head+'\nDeveloped '+intro+'\n💻 Available natively for:\n'+systems.map(s=>'🔹 '+s).join('\n')+'\nhttps://github.com/example/project');
 for(const intro of [
  'as a source-level reconstruction of the SNES racing game.',
  'as a source code reconstruction of the Sega Saturn game.',
  'by reconstructing the original game code of the N64 racing game.',
  'as a project that translates the original 68000 game code into portable C++20.',
  'by manually translating the original assembly code into C.',
  'by converting the original machine code into native Rust.',
 ]){
  const p=make(intro);
  assert.equal(p.category,'decompilations-recompilations',intro);
  assert.equal(p.title,'Example PC Port',intro);
 }
 const multi=make('as a source-level reconstruction of an N64 game.','Native rebuild',['Windows','Android']);
 assert.equal(multi.category,'decompilations-recompilations');
 assert.deepEqual(multi.additionalCategories,['android-ports']);
 const cross=make('as a source-level reconstruction of the N64 game.','PlayStation 2 Port',['PlayStation 2']);
 assert.equal(cross.category,'console-ports');
 assert.equal(cross.title,'Example PlayStation 2 Port');
 assert.deepEqual(cross.additionalCategories,[]);
 const preview=make('as a source-level reconstruction of the N64 game.','PlayStation 2 source-level reconstruction',[]);
 assert.equal(preview.category,'console-ports');assert.equal(preview.title,'Example PlayStation 2 Port');assert.deepEqual(preview.release_platforms,[]);
 assert.equal(make('as a source-level reconstruction of the N64 game.','Native rebuild',[]).category,'decompilations-recompilations');
 const unfinished=parsePost('🎮 EXAMPLE — Source-level reconstruction\nDeveloped as a source-level reconstruction of the N64 game.\n🚧 Not yet playable.');
 assert.equal(unfinished.category,'in-the-works');
 assert.equal(make('as an open-source engine recreation of the original game.').category,'open-source');
 assert.equal(make('as an emulation wrapper for the original game, without source-level reconstruction.').category,'decompilations-recompilations');
 assert.equal(make('as a texture pack with reconstruction of the original graphics.').category,'texture-packs');
 assert.equal(make('as a mod for a source-level reconstruction of the original game.','Mod v1.0').category,'mods');
 assert.equal(make('as a mod for a source-level reconstruction of the original game.').category,'mods');
 assert.equal(make('as a fan translation that translates original dialogue into English.').category,'english-translation-patches');
 assert.notEqual(make('as a project that reconstructs menus and music.').category,'decompilations-recompilations');
});

const goldenAxeRdaPost=`🪓 GOLDEN AXE: THE REVENGE OF DEATH ADDER — Golden Axe RDA Recomp v1.0.1 brings SEGA's legendary arcade beat 'em up to Windows with 4K resolution, ultrawide support and spectacular graphical enhancements!

Developed by tworth801, this unofficial project recreates the surrounding graphics, audio and input systems of the 1992 SEGA System 32 arcade classic, with an optional static recompiler that translates the original game program into C++.

🔥 FEATURES:

✅ TRUE WIDESCREEN — Supports 16:9, 16:10 and 21:9 aspect ratios without stretching the original artwork.

✅ ENHANCED GRAPHICS — Up to 4K resolution with xBR, ScaleFX, AMD FSR 1.0, Anime4K and SMAA.

✅ SMOOTH MOTION — Frame interpolation supporting 120 FPS and higher display refresh rates.

✅ ADVANCED VISUAL EFFECTS — Dynamic lighting, shadows, HDR bloom, depth of field, god rays and experimental ray-traced lighting.

✅ LOCAL MULTIPLAYER — Supports up to four simultaneous players with modern controller support.

✅ CUSTOMISABLE SETTINGS — Adjustable difficulty, lives, free play, graphics effects and independent audio controls.

🔥 ADDITIONAL FEATURES:

🔹 Instant switching between enhanced and original visuals.
🔹 Experimental GPU particles and smoke effects.
🔹 RecompLauncher integration with automated setup and backups.

🔥 NEW IN v1.0.1:

🔹 Refined GPU particle effects, restricting sparks and ash to fire, magic and combat impacts.

💿 Requires your own original arcade ROM set (World, Rev B). No original game files are included.

💻 Available for:

🔹 Windows

🛠️ The public download uses a built-in processor core. A separate native static recompilation can be built from source using your own ROM.

📜 Released under the BSD 3-Clause licence, with processor and arcade hardware implementations based on MAME.

⭐ Support the developer with a GitHub star!

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/tworth801/GoldenAxeRDARecomp

📦 FREE DOWNLOAD:
🔗 https://github.com/tworth801/GoldenAxeRDARecomp/releases/latest

🚀 RECOMPLAUNCHER:
🔗 https://recomplauncher.com

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com

#GoldenAxe #RevengeOfDeathAdder #SEGA #Arcade #Recompilation #RetroGaming #PCGaming #GamingEmporium`;

test('Golden Axe RDA Recomp gets the recompilation category without mislabelling the processor-core download',()=>{
 const p=parsePost(goldenAxeRdaPost);
 assert.equal(p.title,'Golden Axe: The Revenge of Death Adder Recompilation');
 assert.equal(p.category,'decompilations-recompilations');
 assert.deepEqual(p.additionalCategories,[]);
 assert.equal(p.platform,'Arcade');
 assert.equal(p.genre1,'beat-em-up');
 assert.equal(p.link,'https://github.com/tworth801/GoldenAxeRDARecomp');
 assert.equal(p.mixedSourceRecompilation,true);
 assert.deepEqual(p.release_platforms,[]);
 assert.deepEqual(p.uncertain,['Windows']);
 assert.ok(p.detailWarnings.some(w=>w.includes('processor core')));
 const plan=planCategoryEntries(p,p,[p.category],[],[]);
 assert.deepEqual(plan.entries.map(r=>[r.category,r.title,r.platform,r.release_platforms]),[
  ['decompilations-recompilations',p.title,'Arcade',[]]
 ]);
 // The description itself supplies reconstruction evidence even if the
 // abbreviated label is omitted.
 const noLabel=parsePost(goldenAxeRdaPost.replace('Golden Axe RDA Recomp v1.0.1','Golden Axe RDA v1.0.1'));
 assert.equal(noLabel.category,'decompilations-recompilations');
 assert.deepEqual(noLabel.release_platforms,[]);
});

test('standalone abbreviated Recomp and Decomp labels classify game projects, not dependencies or related tools',()=>{
 const make=(head,intro='Developed as a project based on the N64 game.',rows=['Windows'],heading='Available natively for:')=>parsePost('🎮 EXAMPLE — '+head+'\n'+intro+'\n💻 '+heading+'\n'+rows.map(s=>'🔹 '+s).join('\n')+'\nhttps://github.com/example/project');
 for(const [head,title] of [
  ['Example Recomp v1.0 brings improved controls','Example Recompilation'],
  ['Example Decomp v1.0 adds improved controls','Example Decompilation'],
  ['Example Recomp project introduces support','Example Recompilation'],
  ['Example Recomp supports improved controls','Example Recompilation']
 ]){
  const p=make(head);
  assert.equal(p.category,'decompilations-recompilations',head);
  assert.equal(p.title,title,head);
 }
 const androidOnly=make('Example Recomp v1.0','Developed as a project based on the N64 game.',['Android']);
 assert.equal(androidOnly.category,'android-ports');
 assert.equal(androidOnly.title,'Example for Android');
 assert.deepEqual(androidOnly.additionalCategories,[]);
 const multi=make('Example Recomp v1.0','Developed as a project based on the N64 game.',['Windows','Android']);
 assert.equal(multi.category,'decompilations-recompilations');
 assert.deepEqual(multi.additionalCategories,['android-ports']);
 for(const [head,intro,category] of [
  ['Mod for Example Recomp v1.0','Developed as a modification of the original game.','mods'],
  ['Example Recomp v1.0','Developed as a standalone utility for game developers.','utility'],
  ['Example Recomp v1.0','Developed as a fan game inspired by the N64 game.','fan-games'],
  ['Example Recomp v1.0','Developed as an open-source engine reimplementation of the N64 game.','open-source'],
  ['RecompLauncher v1.0','Developed as a launcher for multiple projects.','utility'],
  ['Example Recomp support','Developed as a utility for managing game files.','utility'],
  ['Example is not a Recomp v1.0','Developed as an open-source engine recreation.','open-source']
 ])assert.equal(make(head,intro).category,category,head);
 // A category label alone is insufficient to confirm native downloadable
 // builds under a generic platform availability heading.
 const generic=make('Example Recomp v1.0','Developed as a project based on the N64 game.',['Windows'],'Available for:');
 assert.equal(generic.category,'decompilations-recompilations');
 assert.deepEqual(generic.release_platforms,[]);
});

test('mixed processor-core and native source-build projects retain separately stated native release evidence',()=>{
 const exact=parsePost(goldenAxeRdaPost);
 assert.deepEqual(exact.release_platforms,[]);
 const nativeList=parsePost(goldenAxeRdaPost.replace('Available for:','Available natively for:'));
 assert.deepEqual(nativeList.release_platforms,[]);
 assert.deepEqual(nativeList.uncertain,['Windows']);
 const standalone=parsePost(goldenAxeRdaPost.replace('📜 Released','💻 Windows — Native build available for download.\n\n📜 Released'));
 assert.deepEqual(standalone.release_platforms.map(r=>r.label),['Windows']);
 const noCore=parsePost(goldenAxeRdaPost.replace('The public download uses a built-in processor core.','The public download uses the native compiled game program.'));
 assert.equal(noCore.mixedSourceRecompilation,false);
 assert.deepEqual(noCore.release_platforms.map(r=>r.label),['Windows']);
 const negatedCore=parsePost(goldenAxeRdaPost.replace('uses a built-in processor core','runs without a built-in processor core'));
 assert.equal(negatedCore.mixedSourceRecompilation,false);
 assert.deepEqual(negatedCore.release_platforms.map(r=>r.label),['Windows']);
});

test('Ghost of Yōtei emulator-based PC port recognises Windows as host, not native recompilation',()=>{
 const post=`⚔️ GHOST OF YŌTEI — Unofficial PC Port v0.5.1 is now available, featuring NVIDIA DLSS, hardware ray tracing and frame generation!

Developed by alielmorsy, this experimental PC port of Sucker Punch Productions' 2025 PlayStation 5 open-world action-adventure game utilises a customised version of the KytyPS5 emulator rather than native recompilation.

🔥 FEATURES:
✅ NVIDIA DLSS — Replaces the game's original FSR 3 upscaling with DLSS on compatible RTX graphics cards.
✅ DEDICATED LAUNCHER — Integrated configuration, game management and automatic update detection.

⚠️ Very early in development. Performance limitations, graphical issues and crashes remain.

💿 Requires your own PS5 game files (PPSA26344, version 01.512.000 or 02.002.000). Game files are not included.

💻 Available for:
🔹 Windows (64-bit)

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/alielmorsy/yotei-port

📦 FREE DOWNLOAD v0.5.1:
🔗 https://github.com/alielmorsy/yotei-port/releases/tag/v0.5.1

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com
#GhostOfYotei #PS5 #Emulation #PCPort #GamePreservation`;
 for(const heading of ['Available for:','Available natively for:','Available on:']){
  const p=parsePost(post.replace('Available for:',heading),'');
  assert.equal(p.title,'Ghost of Yōtei PC Port');
  assert.equal(p.category,'decompilations-recompilations');
  assert.equal(p.platform,'PlayStation 5');
  assert.equal(p.link,'https://github.com/alielmorsy/yotei-port');
  assert.equal(p.emulatorBased,true);
  assert.deepEqual(p.hostPlatforms,['Windows']);
  assert.deepEqual(p.release_platforms,[]);
  assert.deepEqual(p.additionalCategories,[]);
  assert.equal(categoryUsesPlatforms(p.category),true);
 }
});

test('generic availability headings distinguish native releases from uncertain, planned and compatibility-only builds',()=>{
 const make=(intro,head='PC Port',rows=['Windows','Linux (AppImage)','macOS (experimental)','Android (planned)','PS Vita (build from source)','Nintendo Switch (unsupported)'],heading='Available for:')=>parsePost('🎮 EXAMPLE — '+head+'\nDeveloped '+intro+'\n💻 '+heading+'\n'+rows.map(s=>'🔹 '+s).join('\n')+'\nhttps://github.com/example/game','');
 for(const intro of [
  'as a static recompilation of the N64 platforming game.',
  'as a native port of the N64 game.',
  'as a source-level reconstruction of the N64 game.',
  'as a native PC port of the N64 game that uses the original emulator for testing.',
  'as a static recompilation of the N64 game that runs natively without an emulator.',
 ]){
  const p=make(intro);
  assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Linux'],intro);
  assert.deepEqual(p.uncertain,['macOS'],intro);
  assert.deepEqual(p.hostPlatforms,[],intro);
  assert.equal(p.emulatorBased,false,intro);
  assert.deepEqual(p.additionalCategories,[],intro);
 }
 const uncertain=make('as a PC port of the N64 game.','PC Port',['Windows','Linux (Proton)','Android (planned)','macOS (source-only)']);
 assert.deepEqual(uncertain.release_platforms,[]);
 assert.deepEqual(uncertain.uncertain,['Windows']);
 assert.deepEqual(uncertain.hostPlatforms,[]);
 const fallback=make('as an emulation wrapper rather than static recompilation of the PS3 game.','Emulation wrapper',['Windows','Linux (experimental)','macOS (planned)']);
 assert.equal(fallback.category,'decompilations-recompilations');
 assert.equal(fallback.title,'Example Port');
 assert.deepEqual(fallback.hostPlatforms,['Windows']);
 assert.deepEqual(fallback.release_platforms,[]);
 const negated=make('as a PC port of the PS3 game, not a native recompilation.','PC Port',['Windows']);
 assert.equal(negated.category,'decompilations-recompilations');
 assert.deepEqual(negated.release_platforms,[]);
 assert.deepEqual(negated.uncertain,['Windows']);
 const native=make('as a static recompilation of the N64 game tested through an emulator during development.','Recompilation',['Windows','Linux (Proton)','Android (emulator)']);
 assert.deepEqual(native.release_platforms.map(r=>r.label),['Windows']);
 assert.equal(native.title,'Example Recompilation');
 assert.equal(native.category,'decompilations-recompilations');
 const explicit=make('as a static recompilation of the N64 game.','Recompilation',['Windows'],'Available on:');
 assert.deepEqual(explicit.release_platforms.map(r=>r.label),['Windows']);
});

const panzerDragoon=`🐉 PANZER DRAGOON ORTA — ReplicantDragoon Recompilation v1.1.4 brings the original Xbox classic to modern hardware with 60 FPS gameplay, ultrawide support and custom 4K textures!

Developed by DanimanX, this unofficial static recompilation of Smilebit and SEGA's 2002 Xbox rail shooter is powered by xboxrecomp and the ProjectTenshin runtime.

🔥 FEATURES:

✅ NATIVE RECOMPILATION — Over 17,500 original game functions translated into portable C code.
✅ 60 FPS GAMEPLAY — Developer demonstrations showcase playable Episode 1 combat running at a locked 60 FPS.
✅ ENHANCED RESOLUTION — Up to 8× internal resolution scaling, widescreen and ultrawide support.
✅ HD TEXTURE SUPPORT — Custom 1080p, 2K and 4K texture packs with up to 16× anisotropic filtering.
✅ MODERN RENDERING — Vulkan, Metal and Direct3D 11 support with persistent shader caching.
✅ NATIVE AUDIO — 3D positional audio, HRTF, stereo reverb and native sound decoding.

⚠️ Still in development. Complete game playability has not yet been confirmed.

💿 Requires your own original Xbox USA game files. Original game content is not included.

💻 Available natively for:
🔹 Windows
🔹 macOS (Apple Silicon)
🔹 Linux (x86-64 & ARM64)
🔹 Android (ARM64, local compilation required)

🧪 Nintendo Switch homebrew builds are also available, but full gameplay has not been verified.

⭐ Support the developer with a GitHub star!

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/DanimanX/ReplicantDragoon

📦 FREE DOWNLOAD v1.1.4:
🔗 https://github.com/DanimanX/ReplicantDragoon/releases/tag/v1.1.4

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com

#PanzerDragoonOrta #SEGA #Xbox #StaticRecompilation #ReverseEngineering #GamePreservation #SteamDeck #Android #RailShooter #RetroGaming`;

test('Panzer Dragoon Orta extracts the existing Rail Shooter genre for both import categories',()=>{
 const choices={genre:[{value:'rail-shooter',label:'Rail Shooter'},'shoot-em-up','first-person-shooter','third-person-shooter','rpg','action']};
 for(const options of [{},choices]){
  const p=parsePost(panzerDragoon,'',options);
  assert.equal(p.title,'Panzer Dragoon Orta Recompilation');
  assert.equal(p.category,'decompilations-recompilations');
  assert.equal(p.platform,'Xbox');
  assert.equal(p.genre1,'rail-shooter');
  assert.equal(p.genre2,'');
  assert.equal(p.link,'https://github.com/DanimanX/ReplicantDragoon');
  assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','linux','macos','android']);
  assert.deepEqual(p.additionalCategories,['android-ports']);
  const plan=planCategoryEntries({...p,collection:''},p,[p.category,...p.additionalCategories],[],[]);
  assert.deepEqual(plan.entries.map(e=>[e.category,e.title,e.genre1,e.genre2]),[
   ['decompilations-recompilations','Panzer Dragoon Orta Recompilation','rail-shooter',''],
   ['android-ports','Panzer Dragoon Orta for Android','rail-shooter','']
  ]);
 }
});

test('Rail Shooter recognises spelling variants, explicit genre fields, and genuine secondary genres without guessing from features',()=>{
 const options={genre:[{value:'rail-shooter',label:'Rail Shooter'},'shoot-em-up','first-person-shooter','rpg','action']};
 for(const choices of [{},options]){
  for(const name of ['rail shooter','rail-shooter','rail–shooter','rail shooters','on-rails shooter','on rails shooter','on-rail shooter','railshooter','rail shooting game','on-rails shooting game']){
   const p=parsePost(panzerDragoon.replace('rail shooter',name),'',choices);
   assert.equal(p.genre1,'rail-shooter',name);
   assert.equal(p.genre2,'',name);
  }
  for(const name of ['Rail Shooter','On-Rails Shooter','Rail Shooting Game']){
   const p=parsePost(panzerDragoon.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Genre: '+name+'\n🔥 FEATURES:'),'',choices);
   assert.equal(p.genre1,'rail-shooter',name);
  }
  const secondary=parsePost(panzerDragoon.replace('rail shooter','rail shooter with RPG elements'),'',choices);
  assert.equal(secondary.genre1,'rail-shooter');assert.equal(secondary.genre2,'rpg');
  const explicit=parsePost(panzerDragoon.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Genre: Action\n🔥 FEATURES:'),'',choices);
  assert.equal(explicit.genre1,'action');
  for(const name of ['game with rail shooter controls','game with on-rails shooter mechanics','game with an on-rails camera','game with rail-shooter-inspired features','game with rail shooter gameplay','game, not a rail shooter','game, not a rail shooter game','unspecified game']){
   assert.notEqual(parsePost(panzerDragoon.replace('rail shooter',name),'',choices).genre1,'rail-shooter',name);
  }
 }
 assert.equal(parsePost(panzerDragoon,'',{genre:['racing','shoot-em-up']}).genre1,'');
});

const killzoneOWL=`🦉 KILLZONE SHADOW FALL — OWL PC Port v1.4.0 brings native Linux support, a dedicated Steam Deck profile, reduced stuttering and major performance improvements!

Developed by Buser and based on Lesca's native PC port of Guerrilla Games' 2013 PlayStation 4 first-person shooter, OWL enhances the original game with modern graphics technologies and extensive PC-specific improvements, utilising the shadPS4 graphics core with Vulkan rendering.

🔥 FEATURES:

✅ TRUE 4K & HDR — Full-resolution rendering, HDR10, ultrawide support and configurable graphics presets.
✅ AI-UPSCALED TEXTURES — Generate enhanced texture packs locally using Real-ESRGAN and your original game files.
✅ MODERN UPSCALING — NVIDIA DLSS, AMD FSR, Intel XeSS and frame generation on compatible hardware.
✅ ENHANCED PERFORMANCE — Improved CPU optimisations, frame pacing, NVIDIA Reflex and AMD Anti-Lag 2.
✅ MODERNISED CONTROLS — Keyboard and mouse support, configurable controls, gyro aiming and DualSense adaptive triggers.
✅ ADDITIONAL FEATURES — Photo mode, adjustable FOV, trophies, 7.1 surround sound and experimental multiplayer.

🔥 NEW IN v1.4.0:

🔹 Experimental native Linux support and a dedicated Steam Deck profile targeting 30 FPS.
🔹 Expanded shader precompilation with over 12,000 shader variants, significantly reducing stuttering.
🔹 Reduced memory consumption, faster shader loading and improved stability across 346 commits.

💻 Available natively for:

🔹 Windows
🔹 Linux (Experimental)

🎮 Steam Deck LCD has been tested at 720p targeting 30 FPS. Steam Deck OLED remains untested.

⚠️ Your own legally obtained PS4 game files are required.

🤖 AI Usage: Extensive AI-assisted development using Anthropic's Claude Code for programming, fixes and documentation. AI texture upscaling is also available.

⭐ Support the developers by starring the GitHub repository!

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/buser2/killzone-shadowfall-owl

📦 FREE DOWNLOAD v1.4.0:
🔗 https://github.com/buser2/killzone-shadowfall-owl/releases/tag/v1.4.0

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com

#Killzone #KillzoneShadowFall #PCPort #PS4 #PCGaming #SteamDeck #LinuxGaming #GamePreservation`;
const deckTest='🎮 Steam Deck LCD has been tested at 720p targeting 30 FPS. Steam Deck OLED remains untested.';

test('Killzone Shadow Fall OWL selects experimental native Linux with reported Steam Deck LCD testing',()=>{
 const p=parsePost(killzoneOWL,'');
 assert.equal(p.title,'Killzone Shadow Fall PC Port');
 assert.equal(p.platform,'PlayStation 4');
 assert.equal(p.genre1,'first-person-shooter');
 assert.equal(p.link,'https://github.com/buser2/killzone-shadowfall-owl');
 assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','linux']);
 assert.deepEqual(p.testedExperimental,['Linux']);
 assert.deepEqual(p.uncertain,[]);
 assert.deepEqual(p.additionalCategories,[]);
 assert.ok(p.notes.includes('Linux (Experimental)'));
 assert.ok(p.notes.includes('Steam Deck OLED remains untested'));
});

test('experimental native targets require positive platform-specific gameplay evidence; planned, untested and compatibility-only builds stay unchecked',()=>{
 const make=(evidence,platformRow='Linux (Experimental)',heading='Available natively for:')=>parsePost(killzoneOWL.replace(deckTest,evidence).replace('Linux (Experimental)',platformRow).replace('Available natively for:',heading),'');
 for(const evidence of [
  'Linux has been successfully tested.',
  'Linux is confirmed playable.',
  'Gameplay tested on Linux at 1080p.',
  'Steam Deck LCD has been tested at 720p targeting 30 FPS. Steam Deck OLED remains untested.',
  'Steam Deck gameplay tested at 720p.',
  'The SteamOS build is playable.',
 ]){
  const p=make(evidence);
  assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Linux'],evidence);
  assert.deepEqual(p.testedExperimental,['Linux'],evidence);
  assert.deepEqual(p.uncertain,[],evidence);
 }
 for(const evidence of [
  '',
  'Steam Deck profile targeting 30 FPS.',
  'Steam Deck LCD remains untested.',
  'Steam Deck LCD has not been tested at 720p.',
  "Steam Deck LCD hasn't been tested at 720p.",
  'Steam Deck gameplay testing is planned.',
  'Linux is not playable.',
  'Linux testing is pending. Windows is confirmed playable.',
  'Windows tested at 1080p. Linux experimental.',
  'Linux and Windows are supported, but only Windows has been tested at 1080p.',
  'Steam Deck LCD has been tested at 720p through Proton.',
  'Steam Deck LCD has been tested at 720p. Proton is required.',
  'Steam Deck LCD has been tested at 720p. Linux is untested.',
  'Linux gameplay tested in an emulator at 720p.',
  'Linux was tested at 720p but fails to launch the game.',
 ]){
  const p=make(evidence);
  assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows'],evidence);
  assert.deepEqual(p.testedExperimental,[],evidence);
  assert.deepEqual(p.uncertain,['Linux'],evidence);
 }
 for(const row of ['Linux (planned)','Linux (not yet tested)','Linux (untested)','Linux (unverified)','Linux (Proton)','Linux (source-only)','Linux (build from source)']){
  assert.deepEqual(make(deckTest,row).release_platforms.map(r=>r.label),['Windows'],row);
 }
 // No unlisted platforms, no extrapolated Deck compatibility, no false
 // positives from an unrelated build or the original platform.
 const unlisted=parsePost(killzoneOWL.replace('🔹 Linux (Experimental)',''),'');
 assert.deepEqual(unlisted.release_platforms.map(r=>r.label),['Windows']);
 assert.deepEqual(unlisted.testedExperimental,[]);
 assert.deepEqual(make(deckTest,'Linux (Experimental)','Available for:').release_platforms.map(r=>r.label),['Windows']);
 assert.deepEqual(make('macOS has been successfully tested.','macOS (Experimental)').testedExperimental,['macOS']);
 const emulator=killzoneOWL.replace("utilising the shadPS4 graphics core with Vulkan rendering","utilising a customised PS4 emulator rather than native recompilation");
 assert.deepEqual(parsePost(emulator,'').release_platforms,[]);
 assert.deepEqual(parsePost(infinityPlus1,'').release_platforms.map(r=>r.label),['Windows']);
});

const pikminKoppile=`🌱 PIKMIN 3 DELUXE — Koppile Recompilation v0.1.2 brings the Nintendo Switch adventure natively to PC with enhanced graphics, high refresh rates, local multiplayer and mod support!

Developed by Dvrkie13, this unofficial static recompilation of Nintendo's 2020 real-time strategy game translates the original ARM code into C, utilising a custom engine and Vulkan renderer inspired by Peiikai's LAS Recomp and ReTri projects.

🔥 FEATURES:

✅ NATIVE RECOMPILATION — Play directly on Windows without requiring a traditional Nintendo Switch emulator.
✅ HIGH REFRESH RATES — Optional motion interpolation supporting 60, 120 and 144 FPS while preserving the original gameplay timing.
✅ ENHANCED GRAPHICS — Native display resolutions, adjustable render scaling, FXAA, 16× anisotropic filtering and AMD FSR 1 upscaling.
✅ LOCAL MULTIPLAYER — Two-player split-screen support across Story, Mission and Bingo Battle modes.
✅ MODERNISED CONTROLS — Keyboard and mouse aiming, SDL3 controller support and configurable inputs.
✅ MOD SUPPORT — Custom texture packs, modifications, console save compatibility and an integrated setup launcher.

🔥 ADDITIONAL IMPROVEMENTS:
🔹 Recomp Achievements integration through RecompLauncher.
🔹 Built-in performance overlay and video recording.
🔹 Windowed, borderless and fullscreen display modes.

💻 Available natively for:
🔹 Windows

⚠️ An early playable release with some remaining bugs. Your own legally obtained Nintendo Switch game files, update 1.1.3 and console keys are required.

🤖 AI Usage: AI-assisted development using Anthropic's Claude Opus, confirmed through GitHub commit history.

⭐ Support the developer by starring the GitHub repository!

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/Dvrkie13/Koppile

📦 FREE DOWNLOAD v0.1.2:
🔗 https://github.com/Dvrkie13/Koppile/releases/tag/v0.1.2

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com

#Pikmin #Pikmin3Deluxe #Recompilation #StaticRecompilation #PCGaming #NintendoSwitch #GamePreservation`;
test('Pikmin 3 Deluxe Koppile detects Nintendo Switch from both the directional headline and inline game file requirement',()=>{
 const choices={platform:['Windows','Wii U','Nintendo Switch','Nintendo Switch 2']};
 for(const options of [{},choices]){
  for(const post of [
   pikminKoppile,
   pikminKoppile.replace('the Nintendo Switch adventure natively to PC','the adventure natively to PC'),
   pikminKoppile.replace('Your own legally obtained Nintendo Switch game files, update 1.1.3 and console keys are required.',''),
  ]){
   const p=parsePost(post,'',options);
   assert.equal(p.title,'Pikmin 3 Deluxe Recompilation');
   assert.equal(p.platform,'Nintendo Switch');
   assert.equal(p.category,'decompilations-recompilations');
   assert.equal(p.genre1,'real-time-strategy');
   assert.equal(p.link,'https://github.com/Dvrkie13/Koppile');
   assert.deepEqual(p.release_platforms.map(r=>r.id),['windows']);
   assert.deepEqual(p.additionalCategories,[]);
   assert.deepEqual(p.detailWarnings,[]);
  }
 }
});

test('directional headlines and source file requirements identify the source, not a destination, controller or compatibility feature',()=>{
 const make=(head,extra='',opts={})=>parsePost('🎮 EXAMPLE — '+head+'\nDeveloped as a static recompilation of the original racing game.\n'+extra+'\nhttps://github.com/test/example','',opts);
 for(const [phrase,platform] of [
  ['Your own legally obtained Nintendo Switch 2 game files are required.','Nintendo Switch 2'],
  ['Requires your own original PS2 ROM.','PlayStation 2'],
  ['Requires your own Xbox USA game files.','Xbox'],
  ['Your own Android copy of the game is required.','Android'],
  ['Requires your own copy of this game for PC.','Windows'],
  ['Requires your own original PC Engine disc image.','PC Engine'],
  ['Requires your own Nintendo Switch game files and Windows 11.','Nintendo Switch'],
 ]){
  assert.equal(make('Static recompilation',phrase).platform,platform,phrase);
 }
 for(const [head,platform] of [
  ['Static recompilation brings the Nintendo Switch 2 classic to PC','Nintendo Switch 2'],
  ['Recompilation brings the Xbox 360 game to modern computers','Xbox 360'],
  ['Native port from N64 to PlayStation 2','Nintendo 64'],
  ['Recompilation brings the PS4 shooter to Windows with enhanced graphics','PlayStation 4'],
  ['Static recompilation brings the Android RPG to Linux','Android'],
 ]){
  assert.equal(make(head).platform,platform,head);
 }
 for(const [head,extra] of [
  ['Nintendo Switch Port','🎮 Target platform: Nintendo Switch.'],
  ['Recompilation brings Nintendo Switch controller support to PC',''],
  ['Native recompilation','Requires a Nintendo Switch Pro controller and your own game files.'],
  ['Native recompilation','Play directly on Windows without requiring a Nintendo Switch emulator.'],
  ['Native recompilation','Does not require Nintendo Switch game files.'],
  ['Native recompilation','💻 Available natively for:\n🔹 Nintendo Switch'],
  ['Native recompilation','🔗 https://github.com/example/nintendo-switch'],
  ['Native recompilation','#NintendoSwitch'],
 ]){
  assert.equal(make(head,extra).platform,'',head+' '+extra);
 }
 const conflict=make('Brings the Nintendo Switch game to PC','Your own legally obtained Wii U game files are required.');
 assert.equal(conflict.platform,'');assert.ok(conflict.detailWarnings.includes('conflicting original platform descriptions'));
 const ambiguous=make('Static recompilation','Requires your own original PS2 or GameCube game files.');
 assert.equal(ambiguous.platform,'');assert.ok(ambiguous.detailWarnings.includes('conflicting original platform descriptions'));
 const explicit=make('Brings the Nintendo Switch game to PC','🎮 GAME DETAILS:\n🔹 Original platform: Wii U');
 assert.equal(explicit.platform,'Wii U');
 const introPriority=parsePost('🎮 EXAMPLE — Recompilation brings the Nintendo Switch game to PC.\nDeveloped as a recompilation based on the Wii U release.\nRequires your own Nintendo Switch game files.','');
 assert.equal(introPriority.platform,'Wii U');
 assert.equal(make('Brings the PS4 shooter to PC','',{platform:['Windows']}).platform,'');
});

test('automatic series uses exact existing game assignments, specific family names and consistent catalogue aliases',()=>{
 const published=[
  {id:1,title:'Panzer Dragoon Orta PC Port',series:'Panzer Dragoon'},
  {id:2,title:'Pikmin 2 Decompilation',series:'Pikmin'},
  {id:3,title:'Pikmin 4 PC Port',series:'Pikmin'},
  {id:4,title:'Killzone Shadow Fall PC Port 2',series:'Killzone'},
  {id:5,title:'Mario Kart 64 Recompilation',series:'Super Mario'},
  {id:6,title:'Mario Kart Wii Deluxe',series:'Super Mario'},
  {id:7,title:'Sonic Adventure Recompilation',series:'Sonic The Hedgehog'},
  {id:8,title:'Sonic Heroes PC Port',series:'Sonic the Hedgehog'},
  {id:9,title:'Marvel vs. Capcom: Clash of Super Heroes Recompilation',series:'Marvel vs. Capcom'},
  {id:10,title:'Marvel vs Capcom Infinite Mod',series:'Marvel'},
  {id:11,title:'Halo 2 Recompilation 3',series:'Halo'},
  {id:12,title:'Halo Wars PC Port',series:'Halo Wars'},
  {id:13,title:'Metal Slug XX Recompilation',series:'Metal Slug'},
  {id:14,title:'Metal Slug X Recompilation',series:'Metal Slug'},
  {id:15,title:'Phantasy Star Portable 2 Infinity Recompilation for Android',series:'Phantasy Star'},
  {id:16,title:"Marvel's Spider-Man 2 PC Port",series:'Spiderman'},
  {id:17,title:'Final Fantasy 7 Recompilation',series:'Final Fantasy'},
  {id:18,title:'Final Fantasy X PC Port',series:'Final Fantasy'},
  {id:19,title:'Project A PC Port',series:'Unknown Series',hidden:true},
 ];
 const choices=importSeriesChoices(['Sonic the Hedgehog'],published);
 const expected=[
  ['Panzer Dragoon Orta','Panzer Dragoon','existing game'],
  ['Pikmin 3 Deluxe','Pikmin','existing series family'],
  ['Killzone Shadow Fall','Killzone','existing game'],
  ['Mario Kart 8 Deluxe','Super Mario','catalogue family'],
  ['Sonic Adventure 3','Sonic the Hedgehog','catalogue family'],
  ['Marvel Vs. Capcom 2','Marvel vs. Capcom','existing series family'],
  ['Halo 2','Halo','existing game'],
  ['Halo Wars 2','Halo Wars','existing series family'],
  ['Metal Slug 2','Metal Slug','existing series family'],
  ['Phantasy Star Portable 2 Infinity','Phantasy Star','existing game'],
  ["Marvel's Spider-Man 2",'Spiderman','existing game'],
  ['Final Fantasy XIII-2','Final Fantasy','existing series family'],
 ];
 for(const [title,series,reason] of expected){
  assert.deepEqual(suggestImportSeries(title,choices,published),{selected:series,matches:[series],reason},title);
 }
 assert.equal(suggestImportSeries('Halloween',choices,published).selected,'');
 assert.equal(suggestImportSeries('Unknown Test',choices,published).selected,'');
 assert.equal(suggestImportSeries('Project A',choices,published).selected,'');
 assert.equal(suggestImportSeries('Halo 2 Recompilation 4',choices,published).selected,'Halo');
 // Local edits to a known record supply the effective current assignment.
 const drafts=[{id:1,series:'Panzer Dragoon Orta Series'}],updatedChoices=importSeriesChoices(choices,published,drafts);
 assert.equal(suggestImportSeries('Panzer Dragoon Orta',updatedChoices,published,drafts).selected,'Panzer Dragoon Orta Series');
 const differentGame=[...published,{id:20,title:'Halo 3 PC Port',series:'Halo'}];
 assert.equal(suggestImportSeries('Halo 3',choices,differentGame).selected,'Halo');
 // Do not infer series from the URL, notes, keywords or unrelated references.
 const other={title:'New Adventure',series:'Halo',notes:'Inspired by Halo',link:'https://example.test/halo'};
 assert.equal(suggestImportSeries('Other Adventure',choices,[...published,other]).selected,'');
});

test('automatic series leaves conflicting exact or family matches and weak prefixes unassigned',()=>{
 const games=[
  {title:'Alien Trilogy',series:'Alien'},
  {title:'Alien Arena',series:'Alien Arena'},
  {title:'Alien Legacy',series:'Alien Legacy'},
  {title:'Ghost Recon PC Port',series:'Ghost Recon'},
  {title:'Ghost in the Shell PC Port',series:'Ghost in the Shell'},
  {title:'Blood 2 PC Port',series:'Blood'},
  {title:'Mystery Game Recompilation',series:'Family A'},
  {title:'Mystery Game for Android',series:'Family B'},
  {title:'One Word Adventure PC Port',series:'One Word'},
 ];
 const choices=importSeriesChoices([],games);
 assert.deepEqual(suggestImportSeries('Mystery Game',choices,games),{selected:'',matches:['Family A','Family B'],reason:'ambiguous'});
 assert.equal(suggestImportSeries('Alien Soldier',choices,games).selected,'');
 assert.equal(suggestImportSeries('Ghost of Yōtei',choices,games).selected,'');
 assert.equal(suggestImportSeries('Blood Dragon',choices,games).selected,'');
 assert.equal(suggestImportSeries('Not Alien Trilogy',choices,games).selected,'');
 assert.equal(suggestImportSeries('One Word Adventure',choices,games).selected,'One Word');
 // Do not create a new canonical series from a game title or an unrecognised value.
 assert.equal(suggestImportSeries('Brand New Series',choices,games).selected,'');
 assert.equal(suggestImportSeries('Mystery Game',[],games).selected,'');
 const hidden=[...games,{title:'Mystery Game PC Port',series:'Other',hidden:true}];
 assert.deepEqual(suggestImportSeries('Mystery Game',importSeriesChoices([],hidden),hidden).matches,['Family A','Family B']);
});

const ffprReimp=`⚔️ FINAL FANTASY VI PIXEL REMASTER — FFPR-ReIMPed v0.9.1 rebuilds the classic RPG for PC, Android and low-powered Linux handhelds!

Developed by typing-cat, this unofficial engine reimplementation of Square Enix's 2022 Pixel Remaster is written in Rust, targeting 60 FPS on modest ARM-powered devices. The developer reports that the entire Final Fantasy VI campaign is playable from beginning to end.

🔥 FEATURES:

✅ REBUILT ENGINE — Custom Rust engine designed for low-powered hardware, including H700-based handhelds with just 1GB of RAM.
✅ ENHANCED DISPLAY OPTIONS — Supports 4:3, 3:2 and 16:9 aspect ratios alongside fullscreen and windowed modes.
✅ SECONDARY DISPLAY — Optional additional screen for maps, party statistics, menus and enemy information.
✅ TOUCHSCREEN CONTROLS — Customisable Android controls with portrait and landscape layouts.
✅ CONTROLLER SUPPORT — Keyboard and gamepad compatibility alongside adjustable walking speeds and optional enemy encounters.
✅ SAVE SYSTEM — Autosaves, quick saves and ten individual save slots.

🔥 NEW IN v0.9.1:
🔹 Improved visual accuracy across all 91 weapons and several magic effects.
🔹 Expanded enemy information on the secondary display.
🔹 Corrected several musical and cinematic presentation issues.

💻 Native builds available for:
🔹 Windows
🔹 Linux (x86-64)
🔹 Linux (ARM64)
🔹 Android

⚠️ Windows, Android and ARM64 builds have not yet been tested by the developer.

🚧 Final Fantasy I–V are also in development within the shared engine, but the public release currently contains support for Final Fantasy VI only.
💿 Requires your own Steam copy of Final Fantasy VI Pixel Remaster.
🤖 AI DISCLOSURE — Generated using Claude Code, as confirmed by the developer.
⭐ Support the developer with a GitHub star!

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/typing-cat/FFPR-ReIMPed/
📦 FREE DOWNLOAD v0.9.1:
🔗 https://github.com/typing-cat/FFPR-ReIMPed/releases/tag/v0.9.1
🌐 Discover more ports, recompilations and fan projects:
🔗 https://thegamingemporium.com
#FinalFantasyVI #FinalFantasy #PixelRemaster #AndroidGaming #LinuxGaming #RetroGaming #GamePreservation #TheGamingEmporium`;

test('FFPR-ReIMPed prepares Open Source and Android Ports without treating untested builds as confirmed playable releases',()=>{
 const p=parsePost(ffprReimp);
 assert.equal(p.category,'open-source');
 assert.deepEqual(p.additionalCategories,['android-ports']);
 assert.equal(p.title,'Final Fantasy VI Pixel Remaster');
 assert.equal(p.categoryTitles['android-ports'],'Final Fantasy VI Pixel Remaster for Android');
 assert.equal(p.genre1,'rpg');
 assert.equal(p.link,'https://github.com/typing-cat/FFPR-ReIMPed');
 assert.equal(p.platform,''); // A Steam copy alone does not identify an original OS.
 assert.deepEqual(p.release_platforms.map(r=>r.label),['Linux']);
 assert.deepEqual(p.uncertain,['Windows','Android']);
 assert.deepEqual(p.availableUntested,['Windows','Android']);
 assert.ok(p.notes.includes('Windows, Android and ARM64 builds have not yet been tested by the developer.'));
 const plan=planCategoryEntries(p,p,[p.category,...p.additionalCategories],[],[]);
 assert.deepEqual(plan.entries.map(r=>[r.category,r.title,r.platform,r.release_platforms,r.link]),[
  ['open-source','Final Fantasy VI Pixel Remaster','',[],p.link],
  ['android-ports','Final Fantasy VI Pixel Remaster for Android','',[],p.link],
 ]);
 assert.deepEqual(plan.skipped,[]);
});

test('native build headings and engine reimplementations support Android with or without a known original platform',()=>{
 for(const heading of ['Native builds available for:','Native releases available on:','Available native builds for:','Available natively for:']){
  const p=parsePost(ffprReimp.replace('Native builds available for:',heading));
  assert.deepEqual(p.additionalCategories,['android-ports'],heading);
  assert.ok(p.availableUntested.includes('Android'));
 }
 const tested=ffprReimp.replace('⚠️ Windows, Android and ARM64 builds have not yet been tested by the developer.','🎮 Android gameplay has been successfully tested.');
 for(const heading of ['Native builds available for:','Available for:']){
  const p=parsePost(tested.replace('Native builds available for:',heading));
  assert.deepEqual(p.additionalCategories,['android-ports']);
  assert.ok(p.release_platforms.some(r=>r.label==='Android'));
  assert.ok(!p.availableUntested.includes('Android'));
 }
 const originalAndroid=tested.replace("your own Steam copy","your own Android copy");
 assert.equal(parsePost(originalAndroid).platform,'Android');
 assert.deepEqual(parsePost(originalAndroid).additionalCategories,[]);
 const licenceOnly=tested.replace('unofficial engine reimplementation','open-source adaptation');
 assert.deepEqual(parsePost(licenceOnly).additionalCategories,[]);
});

const burroughsPost=`⚔️ SHIN MEGAMI TENSEI IV — Burroughs brings Atlus' acclaimed RPG to PC and Android through a completely recreated game engine, featuring enhanced graphics, higher frame rates and modern controls!

Developed by Delfioh, this unofficial open-source engine reimplementation of the 2013 Nintendo 3DS RPG is built using C# and Godot. Rather than recompiling or emulating the original executable, it recreates the game's internal logic while interpreting its original scripts and assets.

🔥 FEATURES:

✅ ENHANCED PERFORMANCE — Supports 30 FPS, 60 FPS and display refresh rate options without altering the original gameplay timing.

✅ IMPROVED GRAPHICS — Animation interpolation, improved texture filtering, dynamic resolution scaling and up to 4x MSAA.

✅ WIDESCREEN SUPPORT — Expanded field of view with a redesigned single-screen interface.

✅ RECREATED COMBAT — Press Turn battles, demon negotiation, fusion, skill inheritance and enemy AI.

✅ STORY PROGRESSION — Automated testing has reached all four endings and completed all 114 side quests.

✅ MODERN CONTROLS — Keyboard, controller and touchscreen support, including right-stick camera movement.

🔥 ADDITIONAL FEATURES:

🔹 Quick saves and automatic saving.
🔹 New Game+ support.
🔹 NativeAOT Android compilation.

🚧 DEVELOPMENT STATUS — Approximately 97% of the original game's features have been implemented, according to the developer. Extensive human playtesting is still required.

⚠️ StreetPass, Digital Devil Service and DLC are not currently supported.

💿 Requires your own decrypted USA copy of Shin Megami Tensei IV. No original game assets are included.

💻 Native platforms supported through source builds:

🔹 Windows
🔹 Linux
🔹 Android

🛠️ Building from source is currently required. Android requires version 11 or later and a 64-bit device.

🤖 AI DISCLOSURE — The developer confirms that Claude assisted extensively with coding, testing and documentation.

📜 Released under the MIT licence.

⭐ Support the developer with a GitHub star!

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/Delfioh/Burroughs

🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com

#ShinMegamiTenseiIV #SMTIV #Burroughs #Godot #Nintendo3DS #PCGaming #AndroidGaming #OpenSource #GamingEmporium`;

test('Burroughs source-build native platform list prepares Open Source and Android Ports without inventing releases',()=>{
 const p=parsePost(burroughsPost);
 assert.equal(p.title,'Shin Megami Tensei IV');
 assert.equal(p.category,'open-source');
 assert.deepEqual(p.additionalCategories,['android-ports']);
 assert.equal(p.categoryTitles['android-ports'],'Shin Megami Tensei IV for Android');
 assert.equal(p.platform,'Nintendo 3DS');
 assert.equal(p.link,'https://github.com/Delfioh/Burroughs');
 assert.equal(p.emulatorBased,false);
 assert.deepEqual(p.sourceBuildTargets,['Windows','Linux','Android']);
 assert.deepEqual(p.release_platforms,[]);
 assert.deepEqual(p.uncertain,['Windows','Linux','Android']);
 const plan=planCategoryEntries(p,p,[p.category,...p.additionalCategories],[],[]);
 assert.deepEqual(plan.entries.map(r=>[r.category,r.title,r.platform,r.release_platforms]),[
  ['open-source','Shin Megami Tensei IV','',[]],
  ['android-ports','Shin Megami Tensei IV for Android','',[]]
 ]);
});

test('native platform headings recognise supported platforms, source-build qualifiers and alternative list markers',()=>{
 const heading='Native platforms supported through source builds:';
 const noGlobalNote=burroughsPost.replace('🛠️ Building from source is currently required. Android requires version 11 or later and a 64-bit device.','');
 for(const variant of [
  heading,'Native platforms supported via source builds:','Supported native platforms (source builds):',
  'Native platforms (build from source):','Native source builds available for:',
  'Platforms supported natively through source builds:','Supported platforms via source compilation:'
 ]){
  const p=parsePost(noGlobalNote.replace(heading,variant));
  assert.deepEqual(p.additionalCategories,['android-ports'],variant);
  assert.deepEqual(p.sourceBuildTargets,['Windows','Linux','Android'],variant);
  assert.deepEqual(p.release_platforms,[],variant);
 }
 for(const variant of [
  'Native platforms:','Native platforms supported:','Supported native platforms:',
  'Native release platforms:','Platforms supported natively:','Native platform support:','Supported platforms:'
 ]){
  const p=parsePost(noGlobalNote.replace(heading,variant));
  assert.deepEqual(p.additionalCategories,['android-ports'],variant);
  assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Linux','Android'],variant);
  assert.deepEqual(p.sourceBuildTargets,[],variant);
  // A separate global build requirement should not turn into a download.
  const source=parsePost(burroughsPost.replace(heading,variant));
  assert.deepEqual(source.additionalCategories,['android-ports'],variant);
  assert.deepEqual(source.sourceBuildTargets,['Windows','Linux','Android'],variant);
  assert.deepEqual(source.release_platforms,[],variant);
 }
 for(const marker of ['🔸 ','• ','* ','- ','▪️ ','']){
  const p=parsePost(noGlobalNote.replace(/🔹 (Windows|Linux|Android)(?=\n)/g,marker+'$1'));
  assert.deepEqual(p.sourceBuildTargets,['Windows','Linux','Android'],marker);
  assert.deepEqual(p.additionalCategories,['android-ports'],marker);
 }
 const annotated=parsePost(noGlobalNote.replace('🔹 Android\n\n','🔹 Android (build from source)\n\n'));
 assert.deepEqual(annotated.sourceBuildTargets,['Windows','Linux','Android']);
});

test('source-build support and downloadable release sections are independent',()=>{
 const p=parsePost(burroughsPost.replace('💻 Native platforms supported through source builds:\n\n🔹 Windows\n🔹 Linux\n🔹 Android',
  '💻 Native builds available for:\n🔹 Windows\n🔹 Linux\n\n💻 Native platforms supported through source builds:\n🔹 Android')
  .replace('🛠️ Building from source is currently required. Android requires version 11 or later and a 64-bit device.',''));
 assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Linux']);
 assert.deepEqual(p.sourceBuildTargets,['Android']);
 assert.deepEqual(p.additionalCategories,['android-ports']);
 const explicitDownload=parsePost(burroughsPost.replace('🤖 AI DISCLOSURE','📱 Android — Native APK available for download.\n\n🤖 AI DISCLOSURE'));
 assert.deepEqual(explicitDownload.release_platforms.map(r=>r.label),['Android']);
 assert.deepEqual(explicitDownload.sourceBuildTargets,['Windows','Linux']);
});

test('source-build platform support does not promote planned, unsupported or incidental Android mentions',()=>{
 for(const heading of ['Planned native platforms:','Future native platforms supported through source builds:','Platforms not yet supported:','Native platforms planned:','Controller support:']){
  const p=parsePost(burroughsPost.replace('Native platforms supported through source builds:',heading));
  assert.deepEqual(p.additionalCategories,[],heading);
  assert.ok(!p.sourceBuildTargets.includes('Android'),heading);
 }
 for(const row of ['Android (planned)','Android (unsupported)','Android (source-only)','Android (not available)','Android (untested)','Android (experimental)','Android (emulator)','Android (Proton)','Android (not playable)']){
  const p=parsePost(burroughsPost.replace('🔹 Android\n','🔹 '+row+'\n'));
  assert.deepEqual(p.additionalCategories,[],row);
  assert.ok(!p.sourceBuildTargets.includes('Android'),row);
 }
 for(const caveat of ['Android support is planned.','Android is not yet supported.','Android builds are unplayable.','Android builds work through an emulator.','Android builds remain untested.']){
  const p=parsePost(burroughsPost.replace('🤖 AI DISCLOSURE','⚠️ '+caveat+'\n🤖 AI DISCLOSURE'));
  assert.deepEqual(p.additionalCategories,[],caveat);
  assert.ok(!p.sourceBuildTargets.includes('Android'),caveat);
 }
 const unfamiliar=parsePost(burroughsPost.replace('Native platforms supported through source builds:', 'Native platforms with a special build process:'));
 assert.ok(unfamiliar.detailWarnings.some(w=>w.includes('unrecognised platform-list heading')));
 assert.deepEqual(unfamiliar.additionalCategories,[]);
 const incidental=parsePost(burroughsPost.replace('🔹 Android\n',''));
 assert.deepEqual(incidental.additionalCategories,[]);
 const original=parsePost(burroughsPost.replace('2013 Nintendo 3DS RPG','2018 Android RPG'));
 assert.deepEqual(original.additionalCategories,[]);
 const explicitOriginal=parsePost(burroughsPost.replace('2013 Nintendo 3DS RPG','2018 Android RPG').replace('your own decrypted USA copy','your own Android copy'));
 assert.equal(explicitOriginal.platform,'Android');
 assert.deepEqual(explicitOriginal.additionalCategories,[]);
 const wrapper=parsePost(burroughsPost.replace(/this unofficial open-source engine reimplementation[^\n]+/,'this emulator-based port of the 2013 Nintendo 3DS RPG runs through an emulator.'));
 assert.equal(wrapper.emulatorBased,true);
 assert.deepEqual(wrapper.sourceBuildTargets,[]);
 assert.deepEqual(wrapper.additionalCategories,[]);
});

test('developer-untested availability does not override planned, source-only, incompatible or unavailable Android releases',()=>{
 for(const row of ['Android (planned)','Android (source-only)','Android (unsupported)','Android (untested)','Android (experimental)','Android (emulator)','Android (Proton)','Android (not available)']){
  const p=parsePost(ffprReimp.replace('🔹 Android','🔹 '+row));
  assert.deepEqual(p.additionalCategories,[],row);
  assert.ok(!p.release_platforms.some(r=>r.label==='Android'),row);
 }
 for(const caveat of ['Android builds are planned.','Android builds are source-only.','Android builds are incompatible and unplayable.','Android builds have not yet been released.','Android builds work through an emulator.','Android builds remain untested.']){
  const p=parsePost(ffprReimp.replace('⚠️ Windows, Android and ARM64 builds have not yet been tested by the developer.','⚠️ '+caveat));
  assert.deepEqual(p.additionalCategories,[],caveat);
  assert.ok(!p.release_platforms.some(r=>r.label==='Android'),caveat);
 }
 const conflict=parsePost(ffprReimp.replace('🚧 Final Fantasy','⚠️ Android builds are not yet playable.\n🚧 Final Fantasy'));
 assert.deepEqual(conflict.additionalCategories,[]);
 assert.ok(!conflict.availableUntested.includes('Android'));
});

const projectChaldea=`⚔️ FATE/GRAND ORDER ARCADE — Project Chaldea v0.1.0 brings the Japanese arcade game natively to PC, Steam Deck and experimentally to PS5!

Developed by Dimi-Sama, this unofficial static recompilation of the 2018 arcade action RPG translates the original executable into C, utilising a custom Rust-based runtime and Vulkan renderer.

🔥 FEATURES:

✅ ENHANCED GRAPHICS — Up to 4K resolution, adjustable shadows, anti-aliasing, bloom and depth of field.
✅ HIGH FRAME RATES — Supports up to 180 FPS, with frame rates above 60 FPS considered experimental.
✅ MODERN UPSCALING — NVIDIA DLSS and multiple AMD FSR versions, including FSR 4.1 on compatible systems.
✅ OFFLINE GAMEPLAY — Local summons, quests and battles without connecting to the original arcade network.
✅ MODERNISED CONTROLS — Keyboard, mouse and gamepad support, including navigation of touchscreen menus.
✅ ENGLISH TRANSLATION — Integrated support for scooby's community-developed translation pack.

🔥 ADDITIONAL FEATURES:
🔹 Up to 32 individual Master profiles with separate saves and backups.
🔹 Automated recompilation through a dedicated launcher.
🔹 Experimental native PS5 homebrew support.

💻 Available natively for:
🔹 Windows
🔹 Linux — Including Steam Deck
🔹 PlayStation 5 — Experimental

🚧 Development is temporarily paused while the developer focuses on another recompilation project. Online multiplayer is not supported or planned.
💿 Requires your own copy of Fate/Grand Order Arcade, version 11.51.
📜 Open-source code released under the GPL-3.0 Licence.
🤖 AI DISCLOSURE — Repository commits confirm AI coding assistance from Claude.
⭐ Support the developer with a GitHub star!

💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/Dimi-Sama/Project-Chaldea
📦 FREE DOWNLOAD v0.1.0:
🔗 https://github.com/Dimi-Sama/Project-Chaldea/releases/tag/v0.1.0
🌐 Discover more PC ports, recompilations and fan projects:
🔗 https://thegamingemporium.com
#FateGrandOrder #FGOArcade #ProjectChaldea #Recompilation #PCGaming #SteamDeck #PS5 #GamePreservation #TheGamingEmporium`;

test('Project Chaldea preselects Windows, Linux and experimental PlayStation 5 while preparing both category cards for review',()=>{
 const p=parsePost(projectChaldea);
 assert.equal(p.title,'Fate/Grand Order Arcade Recompilation');
 assert.equal(p.category,'decompilations-recompilations');
 assert.equal(p.platform,'Arcade');
 assert.equal(p.genre1,'rpg');
 assert.equal(p.genre2,'action');
 assert.equal(p.link,'https://github.com/Dimi-Sama/Project-Chaldea');
 assert.deepEqual(p.additionalCategories,['console-ports']);
 assert.equal(p.categoryTitles['console-ports'],'Fate/Grand Order Arcade PlayStation 5 Port');
 assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Linux','PlayStation 5']);
 assert.deepEqual(p.uncertain,[]);
 assert.deepEqual(p.testedExperimental,[]);
 assert.deepEqual(p.experimentalConsoleBuilds,['PlayStation 5']);
 assert.deepEqual(p.reviewConsoleTargets,['PlayStation 5']);
 const plan=planCategoryEntries(p,p,[p.category,...p.additionalCategories],[],[]);
 assert.deepEqual(plan.entries.map(r=>[r.category,r.title,r.platform,r.release_platforms.map(x=>x.label),r.link]),[
  ['decompilations-recompilations',p.title,'Arcade',['Windows','Linux','PlayStation 5'],p.link],
  ['console-ports','Fate/Grand Order Arcade PlayStation 5 Port','',[],p.link],
 ]);
 assert.deepEqual(plan.skipped,[]);
});

test('experimental console listings require native availability and corroborating current support, across console families',()=>{
 // The two positive statements are independently sufficient; neither
 // requires an X API, link fetch or an assertion of verified gameplay.
 for(const text of [
  projectChaldea.replace('🔹 Experimental native PS5 homebrew support.',''),
  projectChaldea.replace(' and experimentally to PS5',''),
  projectChaldea.replace(' and experimentally to PS5','').replace('🔹 Experimental native PS5 homebrew support.','').replace('PlayStation 5 — Experimental','PlayStation 5 (experimental downloadable build)'),
  projectChaldea.replace(' and experimentally to PS5','').replace('🔹 Experimental native PS5 homebrew support.','🔹 PS5 homebrew build is now available.'),
 ]){
  const p=parsePost(text);
  assert.deepEqual(p.reviewConsoleTargets,['PlayStation 5']);
  assert.deepEqual(p.experimentalConsoleBuilds,['PlayStation 5']);
  assert.ok(p.release_platforms.some(r=>r.id==='playstation-5'));
  assert.deepEqual(p.testedExperimental,[]);
 }
 for(const [alias,label] of [['Switch 2','Nintendo Switch 2'],['PS Vita','PS Vita'],['Xbox 360','Xbox 360'],['Wii U','Wii U']]){
  const p=parsePost(projectChaldea.replaceAll('PS5',alias).replaceAll('PlayStation 5',label));
  assert.deepEqual(p.additionalCategories,['console-ports'],label);
  assert.deepEqual(p.reviewConsoleTargets,[label],label);
  assert.ok(p.categoryTitles['console-ports'].endsWith(label+' Port'),label);
  assert.ok(p.release_platforms.some(r=>r.label===label),label);
  assert.deepEqual(p.experimentalConsoleBuilds,[label],label);
 }
 const multi=parsePost(projectChaldea.replace('🔹 PlayStation 5 — Experimental','🔹 PS Vita\n🔹 PlayStation 5 — Experimental'));
 assert.deepEqual(multi.additionalCategories,['console-ports']);
 assert.equal(multi.categoryTitles['console-ports'],'Fate/Grand Order Arcade PS Vita and PlayStation 5 Port');
 assert.ok(multi.release_platforms.some(r=>r.label==='PS Vita'));
 assert.ok(multi.release_platforms.some(r=>r.label==='PlayStation 5'));
 assert.deepEqual(multi.experimentalConsoleBuilds,['PlayStation 5']);
 assert.deepEqual(multi.reviewConsoleTargets,['PlayStation 5']);
 const tested=parsePost(projectChaldea.replace('🚧 Development','🎮 PlayStation 5 gameplay has been successfully tested.\n🚧 Development'));
 assert.deepEqual(tested.testedExperimental,['PlayStation 5']);
 assert.deepEqual(tested.experimentalConsoleBuilds,[]);
 assert.ok(tested.release_platforms.some(r=>r.label==='PlayStation 5'));
 assert.deepEqual(tested.reviewConsoleTargets,[]);
});

test('experimental console category candidates exclude source consoles, planned, unavailable, compatibility and source-only targets',()=>{
 const bare=projectChaldea.replace(' and experimentally to PS5','').replace('🔹 Experimental native PS5 homebrew support.','');
 for(const post of [
  bare,
  bare.replace('🔹 Automated recompilation through a dedicated launcher.','🔹 Native PS5 controller support.'),
  projectChaldea.replace('🔹 PlayStation 5 — Experimental',''),
  projectChaldea.replace('2018 arcade action RPG','2018 PS5 action RPG').replace('Japanese arcade game','Japanese game'),
  projectChaldea.replace('Available natively for:','Target systems:'),
  ...['planned','experimental source-only','experimental build from source','experimental (unsupported)','experimental (emulation)','experimental (not playable)','experimental (not yet available)'].map(status=>projectChaldea.replace('PlayStation 5 — Experimental','PlayStation 5 — '+status)),
  ...['PS5 is planned for the future.','PS5 builds are source-only.','PS5 is not yet playable.','PS5 builds run through an emulator.','PS5 builds have not yet been released.','PS5 is no longer available.','PS5 builds remain untested.','PS5 is unverified.','PS5 builds have not been tested by the developer.'].map(warning=>projectChaldea.replace('🚧 Development','⚠️ '+warning+'\n🚧 Development')),
 ]){
  const p=parsePost(post);
  assert.deepEqual(p.additionalCategories,[],post);
  assert.deepEqual(p.reviewConsoleTargets,[],post);
  assert.deepEqual(p.experimentalConsoleBuilds,[],post);
  assert.ok(!p.release_platforms.some(r=>r.label==='PlayStation 5'),post);
 }
 const none=parsePost(projectChaldea.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Additional categories: None\n🔥 FEATURES:'));
 assert.deepEqual(none.additionalCategories,[]);
 // Same as the Android policy: an expressly available bare console build
 // with only a developer-testing caveat is a reviewable category candidate.
 const untested=parsePost(projectChaldea.replace('PlayStation 5 — Experimental','PlayStation 5').replace('🚧 Development','⚠️ PlayStation 5 builds have not yet been tested by the developer.\n🚧 Development'));
 assert.deepEqual(untested.additionalCategories,['console-ports']);
 assert.deepEqual(untested.reviewConsoleTargets,['PlayStation 5']);
 assert.ok(!untested.release_platforms.some(r=>r.label==='PlayStation 5'));
 const contradicted=parsePost(projectChaldea.replace('PlayStation 5 — Experimental','PlayStation 5').replace('🚧 Development','⚠️ PlayStation 5 builds have not yet been tested by the developer.\n⚠️ PS5 is planned for the future.\n🚧 Development'));
 assert.deepEqual(contradicted.additionalCategories,[]);
});

test('Project Chaldea: unresolved Fate search focuses the exact field and retains both artwork files, then publishes both cards',async()=>{
 const source=readFileSync(new URL('../static/admin/game-manager/x-import-ui.js',import.meta.url),'utf8');
 const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 function element(value='',id=''){
  return {value,id,hidden:true,textContent:'',children:[],listeners:{},attrs:{},files:[],
   addEventListener(type,fn){this.listeners[type]=fn;},replaceChildren(...args){this.children=args;},append(...args){this.children.push(...args);},
   querySelectorAll(){return [];},getAttribute(k){return this.attrs[k]??null;},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},
   insertAdjacentElement(_,notice){this.notice=notice;},remove(){this.removed=true;},focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;}};
 }
 const parsed=parsePost(projectChaldea);
 const cards=['decompilations-recompilations','console-ports'].map((category,i)=>{
  const fields={Title:element(i?'Fate/Grand Order Arcade PlayStation 5 Port':'Fate/Grand Order Arcade Recompilation'),Category:element(category),
   Project:element(parsed.link),Platform:element('Arcade'),Genre:element('rpg'),Genre2:element('action'),Video:element(),Collection:element(),
   Notes:element(projectChaldea),Recent:{checked:true},Platforms:element(),Series:element(),SeriesSearch:element('','series-'+i),SeriesHint:element(),SeriesMatches:element(),Artwork:element()};
  // Mirror the checkbox state created by createCard, including the
  // experimentally available PS5 release. Only the recompilation card
  // should retain these values when staged/published.
  fields.Platforms.querySelectorAll=selector=>selector==='input:checked'?parsed.release_platforms.map(r=>({value:r.label})):[];
  fields.Genre.options=fields.Genre2.options=['action','rpg','creature-collector'].map(value=>({value,textContent:value}));
  fields.GenreHint=element();
  fields.Artwork.files=[{name:'fixture-'+i+'.png'}];return {fields,titleEdited:true};
 });
 const [pc,consolePort]=cards,staged=[],writes=[],statuses=[];
 const elements={tgeXText:element(projectChaldea),tgeXUrl:element(),tgeXFields:element()};
 const ctx={field:(c,n)=>c.fields[n],bridge:{seriesChoices:()=>['Threads of Fate'],localRecords:()=>[],localDraftRecords:()=>[],latestPublished:async()=>[],latestCollections:async()=>[],stageMany:async(records,files)=>staged.push({records,files})},
  verifiedGames:[],verifiedDrafts:[],verifiedRecords:[],verifiedCollections:[],parsed,loadedText:projectChaldea,loadedUrl:'',busy:false,active:consolePort,
  $:id=>elements[id],make:(tag,label)=>({...element(),textContent:label}),seriesNameKey,importSeriesChoices,searchImportSeries,suggestImportSeries,franchiseGenreDefaults,
  categoryLabel:v=>v,categoryUsesPlatforms,projectKey,importProjectURL,releaseId,planReviewedEntries,findTruncatedProjectMatches,isSourceRepositoryURL,findDuplicate,publishPreparedEntries,
  refreshPlan(){},selectedCards:()=>cards,allCards:()=>cards,baseTitle:c=>c.fields.Title.value,renderNavigation(){},revealActionStatus(){},
  setBusy(b){ctx.busy=b;},saveStatus:(message,error)=>statuses.push({message,error}),publishingStatus:async()=>({enabled:true}),relatedSignature:()=>'',collectionReminder:()=>'',confirm:()=>true,publisher:'/fixture',window:{},
  post:async(_,req)=>{writes.push(req.record);return {id:req.record.id,record:{...req.record},...(writes.length===2?{seriesArtworkReminder:{message:'Series artwork needed: Fate'}}:{})};}};
 vm.createContext(ctx);
 vm.runInContext(extract(' function clearCardValidation(card){',' const allCards=')+
  extract(' function availableSeries(){',' function relatedTo(card){')+
  extract(' function readCard(card){',' function refreshPlan(){')+
  extract(' async function save(publish){',' open.onclick=')+
  '\nthis.save=save;this.initSeriesPicker=initSeriesPicker;',ctx);
 ctx.initSeriesPicker(pc);ctx.initSeriesPicker(consolePort);
 pc.fields.SeriesSearch.value='Fate';pc.fields.SeriesSearch.listeners.input();
 await ctx.save(true);
 assert.equal(staged.length,0);assert.equal(writes.length,0);
 assert.equal(ctx.active,pc);assert.equal(pc.fields.SeriesSearch.attrs['aria-invalid'],'true');
 assert.equal(pc.fields.SeriesSearch.focused,true);assert.equal(pc.fields.SeriesSearch.notice.scrolled,true);
 assert.match(pc.fields.SeriesSearch.notice.textContent,/Use new series/);
 assert.equal(ctx.busy,false);assert.equal(pc.fields.Artwork.files[0].name,'fixture-0.png');
 pc.fields.SeriesMatches.children.find(x=>x.textContent==='Use new series: Fate').listeners.click();
 assert.equal(pc.fields.SeriesSearch.attrs['aria-invalid'],undefined);
 consolePort.fields.SeriesSearch.value='Fate';consolePort.fields.SeriesSearch.listeners.input();
 consolePort.fields.SeriesMatches.children.find(x=>x.textContent==='Fate').listeners.click();
 await ctx.save(true);
 assert.equal(staged.length,1);assert.deepEqual(staged[0].files.map(f=>f.name),['fixture-0.png','fixture-1.png']);
 assert.deepEqual(writes.map(r=>[r.category,r.series]),[['decompilations-recompilations','Fate'],['console-ports','Fate']]);
 assert.deepEqual(writes.map(r=>Array.from(r.release_platforms,p=>p.id)),[['windows','linux','playstation-5'],[]]);
 assert.match(statuses.at(-1).message,/Published to GitHub: 2 entries/);assert.match(statuses.at(-1).message,/Series artwork needed: Fate/);
});

const bioshockAndroid=`🌊 BIOSHOCK TRILOGY — BioShock ∞ v0.4 brings all three BioShock games natively to Android through a single application!

Developed by loneskiii, this unofficial Android recompilation project utilises nx2android and nxnative technology to adapt the Nintendo Switch releases for ARM64 Android devices, with shaders translated to Vulkan.

🎮 INCLUDED GAMES:

🔹 BioShock Remastered
🔹 BioShock 2 Remastered
🔹 BioShock Infinite: The Complete Edition

🔥 FEATURES:

✅ NATIVE ANDROID EXECUTION — Builds playable versions directly on your device without requiring a traditional Nintendo Switch emulator.

✅ FRAME GENERATION — Built-in 2x, 3x and 4x frame generation, alongside optional Lossless Scaling integration.

✅ CUSTOM GRAPHICS — Adjustable resolution, dynamic resolution scaling, super resolution, field of view and individual graphical effects.

✅ FLEXIBLE FRAME RATES — 30, 40, 60 FPS and uncapped frame rate options.

✅ MODERN CONTROLS — Customisable touchscreen controls, physical controller support and vibration.

✅ WIDESCREEN SUPPORT — Multiple aspect ratios up to 21:9, with automatic screen adjustment.

🔥 ADDITIONAL FEATURES:

🔹 Integrated Turnip graphics driver for compatible Snapdragon devices.

🔹 Performance monitoring and individual game settings.

🔹 Internal storage and SD card installation options.

💻 Available natively for:

🔹 Android

⚠️ Early release requiring Android 12 or newer and your own Nintendo Switch game files. All three games have been tested on the Retroid Pocket 6, but other devices and complete playthroughs remain untested.

🤖 AI USAGE — The developer explicitly confirms AI-assisted development using Claude.

💻 SOURCE CODE:
https://github.com/loneskiii/bioshock-infinity

📥 DOWNLOAD v0.4:
https://github.com/loneskiii/bioshock-infinity/releases/tag/v0.4

🌐 Discover more Android ports at The Gaming Emporium:
https://www.thegamingemporium.com/

#BioShock #BioShock2 #BioShockInfinite #AndroidGaming #AndroidPorts #Recompilation #TheGamingEmporium`;

test('BioShock Trilogy Android-only recompilation prepares just Android Ports, not a duplicate recompilation entry',()=>{
 const p=parsePost(bioshockAndroid);
 assert.equal(p.category,'android-ports');
 assert.equal(p.title,'Bioshock Trilogy for Android');
 assert.equal(p.platform,'Nintendo Switch');
 assert.equal(p.link,'https://github.com/loneskiii/bioshock-infinity');
 assert.deepEqual(p.additionalCategories,[]);
 assert.deepEqual(p.release_platforms.map(r=>r.label),['Android']);
 assert.deepEqual(p.uncertain,[]);
 assert.equal(p.emulatorBased,false);
 const plan=planCategoryEntries(p,p,[p.category,...p.additionalCategories],[],[]);
 assert.deepEqual(plan.entries.map(r=>[r.category,r.title,r.platform,r.release_platforms]),[['android-ports',p.title,'',[]]]);
 assert.deepEqual(plan.skipped,[]);
 // Even an explicitly labelled recompilation is a technology, not a
 // second site listing when Android is its sole destination.
 const explicit=bioshockAndroid.replace('🎮 INCLUDED GAMES:','🎮 GAME DETAILS:\n🔹 Category: Decompilations & Recompilations\n🔹 Additional categories: Decompilations & Recompilations; Android Ports\n🔹 Original platform: Nintendo Switch\n🔹 Genre: First-Person Shooter\n\n🎮 INCLUDED GAMES:');
 const labelled=parsePost(explicit);
 assert.equal(labelled.category,'android-ports');assert.deepEqual(labelled.additionalCategories,[]);
 assert.equal(labelled.genre1,'first-person-shooter');
});

test('Android-exclusive rule uses current native releases rather than future plans, source versions or incidental mentions',()=>{
 const make=(rows,post=bioshockAndroid)=>parsePost(post.replace('🔹 Android\n\n⚠️',rows.map(r=>'🔹 '+r).join('\n')+'\n\n⚠️'));
 for(const row of ['Windows (planned)','Linux (Proton)','macOS (source-only)','PS Vita (unsupported)','PlayStation 5 (coming soon)']){
  const p=make(['Android',row]);
  assert.equal(p.category,'android-ports',row);assert.deepEqual(p.additionalCategories,[],row);
 }
 for(const system of ['Windows','Linux','macOS','PS Vita','Browser']){
  const p=make(['Android',system]);
  assert.equal(p.category,'decompilations-recompilations',system);
  assert.ok(p.additionalCategories.includes('android-ports'),system);
  assert.ok(p.release_platforms.some(r=>r.label===system),system);
 }
 const uncertain=make(['Android','Windows'],bioshockAndroid.replace('🤖 AI USAGE','⚠️ Windows builds have not yet been tested by the developer.\n🤖 AI USAGE'));
 assert.equal(uncertain.category,'decompilations-recompilations');
 assert.deepEqual(uncertain.additionalCategories,['android-ports']);
 const future=make(['Android'],bioshockAndroid.replace('🤖 AI USAGE','🚧 Windows support is planned.\n🤖 AI USAGE'));
 assert.equal(future.category,'android-ports');
 const fromPC=make(['Android'],bioshockAndroid.replaceAll('Nintendo Switch','Windows'));
 assert.equal(fromPC.platform,'Windows');assert.equal(fromPC.category,'android-ports');
 const originalAndroid=make(['Android'],bioshockAndroid.replaceAll('Nintendo Switch releases','Android releases').replaceAll('Nintendo Switch game files','Android game files').replace('🎮 INCLUDED GAMES:','🎮 GAME DETAILS:\n🔹 Original platform: Android\n\n🎮 INCLUDED GAMES:'));
 assert.equal(originalAndroid.platform,'Android');assert.equal(originalAndroid.category,'decompilations-recompilations');
 const engine=parsePost(bioshockAndroid.replace('Android recompilation project','open-source engine reimplementation'));
 assert.equal(engine.category,'open-source');assert.deepEqual(engine.additionalCategories,['android-ports']);
 for(const row of ['Android (planned)','Android (source-only)','Android (unsupported)','Android (untested)','Android (emulator)']){
  const p=make([row]);assert.notEqual(p.category,'android-ports',row);assert.ok(!p.additionalCategories.includes('android-ports'),row);
 }
});

const hadesAndroid=`🔥 HADES — PlutoAndroid v0.1.1 brings Supergiant Games' acclaimed roguelite action RPG natively to Android with custom touchscreen controls, ultrawide support and up to 120 FPS options!

Developed by MatiasGBT, this unofficial Android port of the 2020 Nintendo Switch release utilises ARM64 static recompilation and Vulkan rendering, converting the original game directly on your phone without requiring a PC or emulator.

🔥 FEATURES:

✅ NATIVE ANDROID EXECUTION — Automated on-device recompilation with background processing and resumable installation.

✅ TOUCHSCREEN CONTROLS — Customisable button positioning, sizing, opacity and directional attack aiming.

✅ ENHANCED GRAPHICS — Up to 2400×1080 resolution, native ultrawide support and selectable 30, 60, 90 and 120 FPS modes.

✅ CONTROLLER SUPPORT — Compatible with Bluetooth Xbox, DualShock, DualSense and generic controllers.

✅ CUSTOMISABLE HUD — Adjustable interface elements, including health, objectives and boons.

✅ OFFLINE EXPERIENCE — No advertisements, accounts, analytics or required internet connection.

🔥 NEW IN v0.1.1:

🔹 Save files accessible through Android's file manager.

🔹 RecompLauncher cloud save integration, currently untested.

💻 Available natively for:

🔹 Android

⚠️ Early release, tested at 60 FPS on a Motorola Edge 40. Requires Android 10 or later, Vulkan 1.1 and your own extracted Nintendo Switch game files, version 1.0.38233. A complete playthrough remains unverified.

🤖 AI USAGE: Development commits identify Anthropic's Claude as a contributing coding assistant.

💻 SOURCE CODE:
https://github.com/MatiasGBT/PlutoAndroid

📥 DOWNLOAD v0.1.1:
https://github.com/MatiasGBT/PlutoAndroid/releases/tag/v0.1.1

🌐 Discover more Android ports at The Gaming Emporium:
https://www.thegamingemporium.com/

#Hades #PlutoAndroid #SupergiantGames #AndroidPorts #AndroidGaming #Recompilation #Roguelite #TheGamingEmporium`;

test('Hades PlutoAndroid imports only Android Ports despite coordinated negated requirements',()=>{
 const p=parsePost(hadesAndroid);
 assert.equal(p.category,'android-ports');
 assert.equal(p.title,'Hades for Android');
 assert.equal(p.link,'https://github.com/MatiasGBT/PlutoAndroid');
 assert.equal(p.platform,'Nintendo Switch');
 assert.deepEqual(p.additionalCategories,[]);
 assert.deepEqual(p.release_platforms.map(r=>r.label),['Android']);
 assert.deepEqual(p.uncertain,[]);
 assert.equal(p.emulatorBased,false);
 const plan=planCategoryEntries(p,p,[p.category,...p.additionalCategories],[],[]);
 assert.deepEqual(plan.entries.map(r=>[r.category,r.title,r.platform,r.release_platforms]),[['android-ports','Hades for Android','',[]]]);
 const multi=parsePost(hadesAndroid.replace('🔹 Android\n\n⚠️','🔹 Android\n🔹 Windows\n\n⚠️'));
 assert.equal(multi.category,'decompilations-recompilations');
 assert.deepEqual(multi.additionalCategories,['android-ports']);
});

test('Android native build status distinguishes negated emulation requirements from real dependencies',()=>{
 const make=claim=>parsePost(bioshockAndroid.replace('✅ NATIVE ANDROID EXECUTION — Builds playable versions directly on your device without requiring a traditional Nintendo Switch emulator.',claim));
 for(const claim of [
  '✅ NATIVE ANDROID EXECUTION — Builds playable versions directly on your device without requiring a traditional Nintendo Switch emulator.',
  'Android builds run natively without using an emulator.',
  'Android builds run natively without requiring a PC or emulator.',
  'Android builds run natively without Wine, Proton or an emulator.',
  'Android builds run natively without a computer or an emulator.',
  'Android builds run natively; no emulator is required.',
  'Android builds run natively without Wine; Proton is not required.',
  'Android builds run natively with no need for a compatibility layer.',
  'Android builds run directly; an emulator is not required.'
 ]){
  const p=make(claim);assert.equal(p.category,'android-ports',claim);assert.deepEqual(p.uncertain,[],claim);
 }
 for(const claim of [
  'Android builds require a Nintendo Switch emulator.',
  'Android builds require a PC or emulator.',
  'Android builds run without a PC but require an emulator.',
  'Android builds use Proton.',
  'Android builds run without Wine but rely on Proton.',
  'Android builds run without requiring a Nintendo Switch emulator but require a compatibility layer.',
  'Android builds — untested.',
  'Android builds are not yet playable.'
 ]){
  const p=make(claim);assert.notEqual(p.category,'android-ports',claim);assert.deepEqual(p.release_platforms,[],claim);
 }
});

test('retired Console to PC category in historical write-ups maps to the active category',()=>{
 const post='🎮 EXAMPLE — PC Port\nDeveloped as an emulation wrapper of the original PlayStation game.\n🎮 GAME DETAILS:\n🔹 Category: Console To PC Ports\n🔹 Project type: PC port\n💻 Available for:\n🔹 Windows\nhttps://github.com/example/game';
 const parsed=parsePost(post,'',{category:['decompilations-recompilations','console-ports','console-to-pc-port']});
 assert.equal(parsed.category,'decompilations-recompilations');
 assert.deepEqual(parsed.additionalCategories,[]);
 assert.equal(parsed.emulatorBased,true);
 assert.deepEqual(parsed.release_platforms,[]);
 assert.ok(!Object.hasOwn(parsed.categoryTitles,'console-to-pc-port'));
});

const bioshockGenreFixtures=[
 {id:1,title:'Bioshock - Native HDR Mod',series:'Bioshock',genre1:'first-person-shooter',genre2:''},
 {id:2,title:'Bioshock - The War In Rapture',series:'Bioshock',genre1:'first-person-shooter',genre2:'action'},
 {id:3,title:'BioShock Remastered VR',series:'BioShock',genre1:'first-person-shooter',genre2:'action'},
 {id:4,title:'Bioshock Together - Co-op Mod',series:'Bioshock',genre1:'first-person-shooter'}
];
test('BioShock missing genre uses consistent published catalogue metadata across the matching series collection',()=>{
 const parsed=parsePost(bioshockAndroid);
 assert.equal(parsed.genre1,'');
 assert.equal(parsed.genre2,'');
 assert.deepEqual(suggestImportGenre(parsed,bioshockGenreFixtures),{genre1:'first-person-shooter',reason:'matching series collection'});
 assert.equal(parsed.category,'android-ports');
 assert.equal(suggestImportGenre(parsed,bioshockGenreFixtures,['rpg']).genre1,'');
});
test('genre fallback respects explicit genre text and conflicts instead of guessing',()=>{
 const parsed=parsePost(bioshockAndroid);
 assert.equal(suggestImportGenre({...parsed,genre1:'rpg'},bioshockGenreFixtures).genre1,'');
 assert.equal(suggestImportGenre({...parsed,detailWarnings:['genre']},bioshockGenreFixtures).genre1,'');
 assert.equal(suggestImportGenre({...parsed,detailWarnings:['conflicting genre descriptions']},bioshockGenreFixtures).genre1,'');
 const conflicting=[...bioshockGenreFixtures,{title:'BioShock Puzzle',series:'BioShock',genre1:'puzzle'}];
 assert.equal(suggestImportGenre(parsed,conflicting).genre1,'');
 assert.equal(suggestImportGenre(parsed,[...bioshockGenreFixtures,{...conflicting.at(-1),hidden:true}]).genre1,'first-person-shooter');
 assert.equal(suggestImportGenre(parsed,bioshockGenreFixtures.slice(0,1)).genre1,'');
 assert.equal(suggestImportGenre({...parsed,originalTitle:'BioShock Racing'},bioshockGenreFixtures).genre1,'');
 assert.equal(suggestImportGenre({...parsed,originalTitle:'Not BioShock Trilogy'},bioshockGenreFixtures).genre1,'');
 assert.equal(suggestImportGenre(parsed,[]).genre1,'');
});
test('genre fallback uses exact game identity across categories, retaining sequel numbers and avoiding ambiguous records',()=>{
 const entry={originalTitle:'Mystery Game 2',genre1:'',genre2:'',detailWarnings:[]};
 const games=[
  {title:'Mystery Game PC Port',genre1:'racing'},
  {title:'Mystery Game 2 Recompilation 3',genre1:'rpg'},
  {title:'Mystery Game 2 for Android',genre1:'rpg',genre2:'action'}
 ];
 assert.deepEqual(suggestImportGenre(entry,games),{genre1:'rpg',reason:'matching game'});
 assert.equal(suggestImportGenre(entry,[games[0]]).genre1,'');
 assert.equal(suggestImportGenre(entry,[...games,{title:'Mystery Game 2 Linux Port',genre1:'racing'}]).genre1,'');
 assert.equal(suggestImportGenre(entry,[{title:'Mystery Game 2 VR',genre1:'jrpg'}],['rpg']).genre1,'rpg');
});


const gunHazardRewrite=`🤖 FRONT MISSION: GUN HAZARD — Gun Hazard Reloaded v0.1 Alpha brings the classic Super Famicom mech-based action RPG natively to PC with modern controls and multilingual support!

Developed by Adil (adilsabry68), this unofficial native rewrite of the 1996 Super Famicom title utilises C++ and the Godot Engine to recreate the original gameplay.

🔥 FEATURES:

✅ NATIVE PC ENGINE — Rebuilt using Godot and C++, without requiring console emulation.

✅ CLASSIC & MODERN CONTROLS — Four control configurations, including traditional and twin-stick aiming.

✅ MULTILINGUAL SUPPORT — Japanese, English and French language options.

✅ RPG PROGRESSION — Experience points, character levels, equipment mastery and persistent progression.

✅ SAVE SYSTEM — Four save slots with support for loading and replaying the opening mission.

✅ INTEGRATED LAUNCHER — Original ROM verification, configurable controls and audio settings.

💻 Available natively for:

🔹 Windows

⚠️ This is an early playable location-test demo covering the opening Bergen port mission. Additional levels, shops and the hangar remain under development. Requires your own Japanese Super Famicom ROM.

🤖 AI USAGE — Development, reverse engineering, testing and documentation are assisted by Claude and Codex. The developer confirms that no in-game artwork, music or dialogue is AI-generated.

💻 SOURCE CODE:
https://github.com/adilsabry68/gun-hazard-reloaded

📥 DOWNLOAD v0.1 Alpha:
https://github.com/adilsabry68/gun-hazard-reloaded/releases/tag/prerelase

🌐 Discover more gaming preservation projects at The Gaming Emporium:
https://www.thegamingemporium.com/

#FrontMission #GunHazard #GunHazardReloaded #SNES #SuperFamicom #PCGaming #GamePreservation #TheGamingEmporium`;

test('Gun Hazard Reloaded native rewrite selects Decompilations & Recompilations, SNES and native Windows',()=>{
 const choices={category:['decompilations-recompilations','android-ports','console-ports','open-source','mods','fan-games','in-the-works'],platform:['SNES','Nintendo Switch','Windows'],genre:['rpg','action']};
 for(const options of [{},choices]){
  const p=parsePost(gunHazardRewrite,'',options);
  assert.equal(p.category,'decompilations-recompilations');
  assert.equal(p.title,'Front Mission: Gun Hazard PC Port');
  assert.equal(p.platform,'SNES');
  assert.equal(p.genre1,'rpg');
  assert.equal(p.link,'https://github.com/adilsabry68/gun-hazard-reloaded');
  assert.deepEqual(p.release_platforms.map(r=>r.id),['windows']);
  assert.deepEqual(p.additionalCategories,[]);
  assert.equal(p.emulatorBased,false);
 }
});
test('native game rewrite follows existing destination and development rules',()=>{
 const make=(intro,systems=['Windows'],other='')=>parsePost('🎮 EXAMPLE — Project v1.0\nDeveloped '+intro+'\n💻 Available natively for:\n'+systems.map(s=>'🔹 '+s).join('\n')+'\n'+other+'\nhttps://github.com/example/project');
 const multi=make('as a native rewrite of the original N64 game.',['Windows','Android']);
 assert.equal(multi.category,'decompilations-recompilations');
 assert.deepEqual(multi.additionalCategories,['android-ports']);
 const android=make('as a native rewrite of the original SNES game.',['Android']);
 assert.equal(android.category,'android-ports');
 assert.deepEqual(android.additionalCategories,[]);
 const consolePort=make('as a native rewrite of the original N64 game.',['PlayStation 2']);
 assert.equal(consolePort.category,'console-ports');
 assert.equal(consolePort.title,'Example PlayStation 2 Port');
 assert.equal(make('as a native rewrite of the original Super Famicom game.',[],'🚧 Not yet playable.').category,'in-the-works');
 const generic=make('as an unofficial native rewrite of the Super Famicom title.').notes.replace('Available natively for:','Available for:');
 assert.equal(parsePost(generic).release_platforms[0].id,'windows');
 const labelled=gunHazardRewrite.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Original platform: Super Famicom\n\n🔥 FEATURES:');
 assert.equal(parsePost(labelled).platform,'SNES');
});
test('game rewrite evidence must describe the game itself, not tools, dependencies, emulation or a hypothetical rewrite',()=>{
 const make=intro=>parsePost('🎮 EXAMPLE — Project v1.0\nDeveloped '+intro+'\n💻 Available natively for:\n🔹 Windows');
 for(const intro of [
   'as a native rewrite of the original game launcher.',
   'as a native rewrite of the original game launcher for the SNES title.',
   'as a native rewrite of the launcher for the original SNES game.',
   "as a native rewrite of the original game's launcher.",
   'as a native rewrite of the original game engine.',
   'as a native rewrite of the original game assets.',
   'as a native rewrite of the original game music.',
   'as a planned native rewrite of the original SNES game.'
 ])assert.notEqual(make(intro).category,'decompilations-recompilations',intro);
 // The site now groups emulator-based PC ports into the same category, but
 // a claimed rewrite must never turn emulator hosts into native releases.
 for(const intro of [
   'as an emulation wrapper rather than a native rewrite of the SNES title.',
   'as a native rewrite of the SNES title that uses an emulator.'
 ]){
  const wrapper=make(intro);
  assert.equal(wrapper.category,'decompilations-recompilations');
  assert.equal(wrapper.emulatorBased,true);
  assert.deepEqual(wrapper.release_platforms,[]);
  assert.deepEqual(wrapper.hostPlatforms,['Windows']);
 }
 assert.equal(make('as a mod for a native rewrite of the original SNES game.').category,'mods');
 assert.equal(make('as a fan game based on a native rewrite of the original SNES game.').category,'fan-games');
 assert.equal(make('as an open-source engine reimplementation of the SNES game.').category,'open-source');
});

const overcookedPost=`🍳 OVERCOOKED! ALL YOU CAN EAT — Overcooked Recomp v1.2.0 brings cross-platform cooperative cooking chaos to Windows, Linux and Android!

Developed by Pedro Cavalcanti (PedroCavalcanti-coder), this unofficial port of the cooperative cooking party game targets the Nintendo Switch release, utilising dynamic recompilation through Dynarmic on PC and direct ARM64 execution on Android, with Vulkan rendering.

🔥 FEATURES:

✅ FOUR-PLAYER MULTIPLAYER — Local cooperative gameplay, LAN multiplayer and experimental internet connectivity.

✅ CROSS-PLATFORM PLAY — PC and Android players can join the same multiplayer session.

✅ ENHANCED GRAPHICS — Adjustable rendering resolution, frame rate limits and VSync.

✅ TOUCHSCREEN CONTROLS — Customisable on-screen buttons with adjustable positions and sizes.

✅ MULTILINGUAL SUPPORT — All 11 original game languages supported.

✅ CUSTOM LEVEL CREATION — Browser-based level editor included with the source code.

🔥 NEW IN v1.2.0:

🔹 PC-to-Android multiplayer and internet-based invitations.

🔹 Improved mobile performance and reduced memory consumption.

🔹 Automatic shader compilation directly on Android devices.

💻 Available platforms:

🔹 Windows
🔹 Linux
🔹 Android

⚠️ Early release. Linux has only been tested through WSL, while Android testing has been conducted on a Samsung Galaxy A54. Requires your own extracted Nintendo Switch game files, version 1.0.10.

🤖 AI USAGE — AI-assisted development confirmed through GitHub commit records crediting Claude.

💻 SOURCE CODE:
https://github.com/PedroCavalcanti-coder/Overcooked_Recomp

📥 DOWNLOAD v1.2.0:
https://github.com/PedroCavalcanti-coder/Overcooked_Recomp/releases/tag/v1.2.0

🌐 Discover more recompilations and Android ports at The Gaming Emporium:
https://www.thegamingemporium.com/

#Overcooked #OvercookedAllYouCanEat #Recompilation #AndroidGaming #PCGaming #CoOpGaming #TheGamingEmporium`;

const odinSpherePost=`⚔️ ODIN SPHERE LEIFTHRASIR — Psypher v0.9.1 brings Vanillaware's acclaimed action RPG natively to PC, Mac and Android with enhanced visuals, ultrawide support and unlocked frame rates!

Developed by Roman215, this unofficial native remaster of the 2016 action RPG rebuilds the PlayStation 3 and PlayStation 4 versions using Unreal Engine 5, alongside a lightweight SDL/Vulkan implementation for additional platforms.

🔥 FEATURES:

✅ COMPLETE GAME — Includes both Refined and Classic modes, covering all five character stories and their endings.

✅ ENHANCED GRAPHICS — High-resolution artwork, ultrawide support and high-refresh-rate rendering without altering gameplay speed.

✅ EXPANDED SAVE SYSTEM — Up to 100 save slots per mode, quick saves, autosaves and PS3/PS4 save importing.

✅ CUSTOMISABLE GAMEPLAY — Adjustable experience, money, item drops, health bonuses and inventory capacity.

✅ MODERN CONTROLS — Fully remappable controller, keyboard and mouse inputs, alongside Android touchscreen controls.

✅ ACHIEVEMENTS — Original trophies, 48 additional Classic Mode trophies and RetroAchievements integration.

🔥 ADDITIONAL FEATURES:

🔹 Custom artwork, audio, voice and text mods.

🔹 Optional fixes for original game bugs.

🔹 Multilingual support based on your game files.

🔥 NEW IN v0.9.1:

🔹 Fixed Classic Mode inventory softlocks.

🔹 Corrected interface and tutorial issues.

🔹 Improved RecompLauncher integration.

💻 Available natively for:

🔹 Windows
🔹 Linux
🔹 macOS
🔹 Android

⚠️ Both game modes are implemented, although playtesting remains limited. Native Linux and macOS builds are available but remain largely untested on physical hardware.

Requires your own supported PlayStation 3 or PlayStation 4 game files.

💻 SOURCE CODE:
https://github.com/Roman215/Psypher

📥 DOWNLOAD v0.9.1:
https://github.com/Roman215/Psypher/releases/tag/v0.9.1

🌐 Discover more native ports and fan remasters at The Gaming Emporium:
https://www.thegamingemporium.com/

#OdinSphere #OdinSphereLeifthrasir #Psypher #Vanillaware #PS3 #PS4 #PCGaming #AndroidGaming #ActionRPG #TheGamingEmporium`;

const liveImportOptions={category:['decompilations-recompilations','android-ports','console-ports','open-source','mods','fan-games','utility','in-the-works','browser-based'],platform:['Nintendo Switch','PlayStation 3','PlayStation 4','Android','Windows','SNES','Nintendo 64'],genre:[{value:'party-game',label:'Party Game'},{value:'rpg',label:'RPG'},'action','cooking-simulator','puzzle','racing']};
test('Overcooked supplied write-up detects Party Game, available platforms, and both category entries',()=>{
 for(const options of [{},liveImportOptions]){
  const p=parsePost(overcookedPost,'',options);
  assert.equal(p.title,'Overcooked! All You Can Eat PC Port');
  assert.equal(p.category,'decompilations-recompilations');
  assert.deepEqual(p.additionalCategories,['android-ports']);
  assert.equal(p.categoryTitles['android-ports'],'Overcooked! All You Can Eat for Android');
  assert.equal(p.genre1,'party-game');
  assert.equal(p.genre2,'');
  assert.equal(p.platform,'Nintendo Switch');
  assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','android']);
  assert.deepEqual(p.uncertain,['Linux']);
  assert.equal(p.link,'https://github.com/PedroCavalcanti-coder/Overcooked_Recomp');
 }
});
test('Party Game uses the existing singular or legacy genre option, and not incidental party-game modes',()=>{
 const make=(desc,genre)=>parsePost('🎮 EXAMPLE — Native PC Port\nDeveloped as a native port of '+desc+'.\n💻 Available platforms:\n🔹 Windows','',{genre});
 assert.equal(make('the original SNES party game',['party-game','rpg']).genre1,'party-game');
 assert.equal(make('the original SNES party game',['party-games','rpg']).genre1,'party-games');
 assert.equal(make('the original SNES party game',['rpg']).genre1,'');
 assert.equal(make('the SNES racing game with party-game modes',['party-game','racing']).genre1,'racing');
 assert.equal(make('the original SNES game, not a party game',['party-game','rpg']).genre1,'');
 const explicit=overcookedPost.replace('🔥 FEATURES:','🎮 GAME DETAILS:\n🔹 Genre: Party Games\n\n🔥 FEATURES:');
 assert.equal(parsePost(explicit,'',liveImportOptions).genre1,'party-game');
});
test('generic available platforms list still requires affirmative native evidence; WSL-only testing is Linux-specific',()=>{
 for(const heading of ['Available platforms:','Currently available platforms:','Available release platforms:']){
  const p=parsePost(overcookedPost.replace('Available platforms:',heading));
  assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Android']);
 }
 for(const warning of ['Linux has only been tested through WSL','Linux has been tested only on WSL2','Linux builds have been tested through WSL only','Linux testing has been limited to Windows Subsystem for Linux']){
  const p=parsePost(overcookedPost.replace('Linux has only been tested through WSL',warning));
  assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Android'],warning);
  assert.deepEqual(p.uncertain,['Linux'],warning);
 }
 const native=parsePost(overcookedPost.replace('Linux has only been tested through WSL','Linux has been tested on physical hardware; WSL was used for development'));
 assert.deepEqual(native.release_platforms.map(r=>r.label),['Windows','Linux','Android']);
 const row=parsePost(overcookedPost.replace('🔹 Linux','🔹 Linux (Windows Subsystem for Linux only)').replace('🔹 Windows\n','').replace('Linux has only been tested through WSL, ',''));
 assert.deepEqual(row.release_platforms.map(r=>r.label),['Android']);
 assert.deepEqual(row.uncertain,['Linux']);
 const plain=parsePost('🎮 EXAMPLE — PC Port\nDeveloped as a PC port of the SNES game.\n💻 Available platforms:\n🔹 Windows\n🔹 Linux (Proton)');
 assert.equal(plain.category,'decompilations-recompilations');
 assert.deepEqual(plain.release_platforms,[]);
 assert.deepEqual(plain.uncertain,['Windows']);
});
test('Odin Sphere supplied native remaster prepares PC and Android entries despite multiple possible original systems',()=>{
 for(const options of [{},liveImportOptions]){
  const p=parsePost(odinSpherePost,'',options);
  assert.equal(p.category,'decompilations-recompilations');
  assert.deepEqual(p.additionalCategories,['android-ports']);
  assert.equal(p.title,'Odin Sphere Leifthrasir PC Port');
  assert.equal(p.categoryTitles['android-ports'],'Odin Sphere Leifthrasir for Android');
  assert.equal(p.platform,'');
  assert.ok(p.detailWarnings.includes('conflicting original platform descriptions'));
  assert.equal(p.genre1,'rpg');
  assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','android']);
  assert.deepEqual(p.uncertain,['Linux','macOS']);
  assert.equal(p.link,'https://github.com/Roman215/Psypher');
  assert.ok(!Object.hasOwn(p.categoryTitles,'console-to-pc-port'));
 }
});
test('native adaptations and old PC-port signals map to active category without overriding other project types',()=>{
 const make=(intro,head='Project v1.0 brings the original game natively to PC and Android',rows=['Windows','Android'],requirements='Requires your own N64 ROM.')=>parsePost('🎮 EXAMPLE — '+head+'\nDeveloped '+intro+'\n💻 Available natively for:\n'+rows.map(s=>'🔹 '+s).join('\n')+'\n'+requirements,'',liveImportOptions);
 for(const intro of [
  'as a native remaster of the original N64 game.',
  'as a native rebuild of the original N64 game.',
  'as an unofficial project recreating the original N64 game.',
  'as a native PC port of the N64 game.',
  'as a native remaster of the original game.'
 ]){
  const p=make(intro);
  assert.equal(p.category,'decompilations-recompilations',intro);
  assert.deepEqual(p.additionalCategories,['android-ports'],intro);
 }
 const mobile=make('as a native remaster of the original N64 game.','Native remaster',['Android']);
 assert.equal(mobile.category,'android-ports');assert.deepEqual(mobile.additionalCategories,[]);
 const unknown=make('as a static recompilation of the original game.','Static Recompilation',['Windows','Android'],'');
 assert.equal(unknown.platform,'');assert.deepEqual(unknown.additionalCategories,['android-ports']);
 const legacy=make('as a PC port of the N64 game.','PC Port',['Windows']);
 assert.equal(legacy.category,'decompilations-recompilations');
 const explicit=make('as a native remaster of the N64 game.','Project v1.0',['Windows','Android'],'Requires your own N64 ROM.\n🎮 GAME DETAILS:\n🔹 Category: Console To PC Port');
 assert.equal(explicit.category,'decompilations-recompilations');assert.deepEqual(explicit.additionalCategories,['android-ports']);
 for(const [intro,expected] of [
  ['as a mod for a native remaster of the N64 game.','mods'],
  ['as an open-source engine reimplementation of the N64 game.','open-source'],
  ['as a fan game inspired by the N64 game.','fan-games'],
  ['as a launcher for a native remaster of the N64 game.','utility']
 ])assert.equal(make(intro).category,expected,intro);
 for(const row of ['Android (planned)','Android (unsupported)','Android (source-only)','Android (Proton)','Android (untested)','Android (emulator)']){
  assert.deepEqual(make('as a native remaster of the N64 game.','Native remaster',['Windows',row]).additionalCategories,[],row);
 }
 const androidOriginal=make('as a native remaster of the original Android game.','Native remaster',['Windows','Android'],'Requires your own Android game files.');
 assert.equal(androidOriginal.platform,'Android');assert.deepEqual(androidOriginal.additionalCategories,[]);
 const ambiguous=make('as a native remaster of the original game.','Native remaster',['Windows','Android'],'Requires your own N64 or Android game files.');
 assert.equal(ambiguous.platform,'');assert.deepEqual(ambiguous.additionalCategories,[]);
 const conflict=make('as a native remaster of the original game.','Native remaster',['Windows','Android'],'Requires your own PlayStation 3 or PlayStation 4 game files.\n🎮 GAME DETAILS:\n🔹 Additional categories: None');
 assert.deepEqual(conflict.additionalCategories,[]);
});

const reprimedPost=`🚀 METROID PRIME REMASTERED — Reprimed v1.0.0, formerly PrimeRecomp, introduces decompiled game code, major performance improvements and enhanced native PC and Android support!

Developed by gminustwo, with research from the PrimeDecomp project, this unofficial native port of the 2023 Nintendo Switch first-person Metroidvania combines decompilation and recompilation techniques to deliver improved performance across modern platforms.

🔥 FEATURES:

✅ ENHANCED GRAPHICS — Up to 8K resolution, ultrawide support, HDR, improved model detail and AMD FSR upscaling.

✅ HIGH FRAME RATES — Supports up to 240 FPS or automatically matches your display's refresh rate.

✅ MODERNISED CONTROLS — Native mouse aiming, fully remappable inputs, gyro aiming and Wii Remote and GameCube controller support.

✅ STEREOSCOPIC 3D — Adjustable side-by-side 3D rendering for compatible displays and headsets.

✅ EXPANDED MODDING — Texture packs, downloadable gameplay modifications and custom suit colours.

✅ QUALITY OF LIFE — Save-anywhere functionality, skippable cutscenes, adjustable scanning speed and 62 RetroAchievements.

🔥 NEW IN v1.0.0:

🔹 Transition to decompiled C++ game code, significantly reducing CPU processing requirements on compatible PCs and Steam Deck.

🔹 Twelve additional costumes sourced from your own copies of other Metroid Prime games.

🔹 Redesigned widescreen menus, integrated mod downloads and standalone Android installation.

💻 Available natively for:

🔹 Windows
🔹 Linux (x86-64 & ARM64, including Steam Deck)
🔹 macOS (Apple Silicon)

📱 Android — Experimental native release available, tested on a Samsung Galaxy S23+ at approximately 58–60 FPS in tested areas. Requires an external controller.

⚠️ Full VR support remains in development. Requires your own Metroid Prime Remastered Nintendo Switch game files, version 1.0.0.

🤖 AI USAGE: Development commits identify Anthropic's Claude as a contributing coding assistant.

💻 SOURCE CODE:
https://github.com/gminustwo/reprimed

📥 DOWNLOAD v1.0.0:
https://github.com/gminustwo/reprimed/releases/tag/v1.0.0

🌐 Discover more decompilations and native ports at The Gaming Emporium:
https://www.thegamingemporium.com/

#MetroidPrime #MetroidPrimeRemastered #Reprimed #PrimeRecomp #Decompilation #SteamDeck #AndroidGaming #PCGaming #TheGamingEmporium`;
const reprimedAndroidStatus='📱 Android — Experimental native release available, tested on a Samsung Galaxy S23+ at approximately 58–60 FPS in tested areas. Requires an external controller.';
test('Reprimed supplied post includes separately formatted tested Android release and both category entries',()=>{
 for(const options of [{},liveImportOptions]){
  const p=parsePost(reprimedPost,'',options);
  assert.equal(p.category,'decompilations-recompilations');
  assert.deepEqual(p.additionalCategories,['android-ports']);
  assert.equal(p.categoryTitles['android-ports'],'Metroid Prime Remastered for Android');
  assert.equal(p.platform,'Nintendo Switch');
  assert.deepEqual(p.release_platforms.map(r=>r.id),['windows','linux','macos','android']);
  assert.deepEqual(p.testedExperimental,['Android']);
  assert.deepEqual(p.uncertain,[]);
  assert.equal(p.link,'https://github.com/gminustwo/reprimed');
 }
});
test('explicit standalone release status works with different prefixes and separators and beyond the main list',()=>{
 for(const status of [
  reprimedAndroidStatus.replace('📱 ',''),
  reprimedAndroidStatus.replace('📱 ','🧪 '),
  reprimedAndroidStatus.replace(' — ',': '),
  reprimedAndroidStatus.replace(' — ',' – '),
  'Android — Native APK available for download.'
 ]){
  const p=parsePost(reprimedPost.replace(reprimedAndroidStatus,'').replace('🤖 AI USAGE:',status+'\n\n🤖 AI USAGE:'));
  assert.deepEqual(p.additionalCategories,['android-ports'],status);
  assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Linux','macOS','Android'],status);
 }
 const scoped=parsePost(reprimedPost.replace(reprimedAndroidStatus,'Android — Native APK available for download. Requires Nintendo Switch game files.'));
 assert.deepEqual(scoped.release_platforms.map(r=>r.label),['Windows','Linux','macOS','Android']);
});
test('standalone experimental platform claims still require playable testing and do not infer Android from features',()=>{
 for(const status of [
  '',
  '📱 Android — Experimental native release available.',
  '📱 Android — Experimental native release available, not tested on physical hardware.',
  '📱 Android — Native release planned for the future.',
  '📱 Android — No native release available.',
  '📱 Android — Native release no longer available.',
  '📱 Android — Native APK available soon.',
  '📱 Android — Native APK available, untested.',
  '📱 Android — Native build available (source-only).',
  '📱 Android — Experimental native release available through emulation.',
  '📱 Android — Experimental native release available, tested on PC at 60 FPS.',
  '📱 Android — Native build available, but not available for download.',
  '📱 Android touchscreen controls — available in the PC release.'
 ]){
  const p=parsePost(reprimedPost.replace(reprimedAndroidStatus,status));
  assert.deepEqual(p.additionalCategories,[],status);
  assert.deepEqual(p.release_platforms.map(r=>r.label),['Windows','Linux','macOS'],status);
 }
});

test('Pokémon and Digimon franchise convention selects both existing genre options, even for spin-offs',()=>{
 const expected={genre1:'rpg',genre2:'creature-collector',reason:'franchise rule'};
 const options=[{value:'rpg',label:'RPG'},{value:'creature-collector',label:'Creature Collector'},'pinball','puzzle','action'];
 for(const title of ['Pokémon Legends: Arceus Recompilation','POKEMON SNAP','Digimon World','Pocket Monsters Green','PokéRogue for Android','PokeMMO','PokePark Wii']){
  assert.deepEqual(suggestImportGenre({originalTitle:title,genre1:'pinball',genre2:'action'},[],options),expected,title);
 }
 assert.deepEqual(franchiseGenreDefaults({series:'Pokémon'},options),expected);
 assert.deepEqual(franchiseGenreDefaults({series:'Digimon'},options),expected);
 assert.deepEqual(suggestImportGenre({title:'Mystery Adventure PC Port',genre1:'puzzle'},[{title:'Mystery Adventure Recompilation',series:'Digimon',genre1:'action'}],options),expected);
 assert.deepEqual(suggestImportGenre({title:'Unknown title',series:'Pokemon',genre1:'action'},[],options),expected);
 assert.equal(franchiseGenreDefaults({series:'Pokemon'},['rpg']),null);
});
test('franchise genre defaults do not apply to incidental mentions, unrelated series or other monster games',()=>{
 for(const entry of [
  {title:'Red Dead Redemption 2 - Blurbs Pokemon RPG',series:'Red Dead Redemption'},
  {title:'Pokemon-themed example',series:'Other Franchise'},
  {title:'Pokémon-inspired game'},
  {title:'Digimon-like game'},
  {title:'Poker Night'},
  {title:'Digital Devil Saga'},
  {title:'Example',notes:'Inspired by Pokémon'},
  {title:'Palworld'}
 ])assert.equal(franchiseGenreDefaults(entry),null,entry.title);
 const result=suggestImportGenre({title:'Pokemon crossover',genre1:'action'},[{title:'Pokemon crossover',series:'Different franchise'}]);
 assert.deepEqual(result,{genre1:'',reason:''});
});

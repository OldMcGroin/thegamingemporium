// Pure parser and duplicate checks for the Game Manager's X importer.
export function postId(value) {
  try {
    const u = new URL(String(value).trim());
    if (u.protocol !== 'https:' || u.username || u.password || u.port ||
        !['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'].includes(u.hostname)) return '';
    return u.pathname.match(/^\/TheEmporium83\/status\/([0-9]{1,19})\/?$/i)?.[1] || '';
  } catch { return ''; }
}
export const sourceURL = id => 'https://x.com/TheEmporium83/status/' + id;
// Recognise public repository paths without assuming that arbitrary URLs are
// code repositories. GitLab supports nested group namespaces; preserve
// distinct source-tree paths rather than collapsing independent subprojects.
const repositoryNames={'gitlab.com':'GitLab','codeberg.org':'Codeberg','bitbucket.org':'Bitbucket','git.sr.ht':'SourceHut'};
function otherRepository(u){
  const host=u.hostname.replace(/^www\./i,''),name=repositoryNames[host];
  if(!Object.hasOwn(repositoryNames,host))return null;
  const parts=u.pathname.split('/').filter(Boolean);
  if(parts.length<2||['explore','groups','users','dashboard','help','search','account','projects','repositories','api','-'].includes(parts[0].toLowerCase()))return null;
  let rootParts=parts.slice(0,2),action='',tail=[];
  if(host==='gitlab.com'){
    const dash=parts.indexOf('-');
    const oldAction=parts.length>2&&['blob','tree','releases','issues','merge_requests','commit','commits','archive'].includes(parts[2]);
    const split=dash>=2?dash:oldAction?2:parts.length;
    rootParts=parts.slice(0,split);
    if(split<parts.length){
      const offset=parts[split]==='-'?split+1:split;
      action=parts[offset]||'';tail=parts.slice(offset+1);
      if(!action)return null;
    }
  }else if(parts.length>2){action=parts[2];tail=parts.slice(3);}
  if(host==='git.sr.ht'&&!rootParts[0].startsWith('~'))return null;
  rootParts[rootParts.length-1]=rootParts.at(-1).replace(/\.git$/i,'');
  if(rootParts.some(part=>!/^~?[a-z0-9_.-]+$/i.test(part)||part==='.'||part==='..'))return null;
  const root='/'+rootParts.join('/');
  if(!action)return {name,root,type:'source',canonicalRoot:true};
  if(action==='releases'||(host==='bitbucket.org'&&action==='downloads'))return {name,root,type:'release',canonicalRoot:true,tail};
  if(['tree','blob','src','raw'].includes(action))return {name,root,type:'source',canonicalRoot:false};
  return null; // issue trackers, commits, account pages and other navigation
}
function sourceForgeProject(u){
  if(u.hostname.replace(/^www\./i,'')!=='sourceforge.net')return null;
  const match=u.pathname.match(/^\/projects\/([a-z0-9_.-]+)(?:\/(files)(?:\/.*)?)?\/?$/i);
  return match?{root:'/projects/'+match[1],type:match[2]?'release':'source'}:null;
}
export function projectKey(value) {
  try {
    const u = new URL(String(value).trim());
    if (!['https:','http:'].includes(u.protocol) || u.username || u.password) return '';
    const host = u.host.replace(/^www\./i,'');
    let path = u.pathname.replace(/\/+$/,'');
    if (host === 'github.com') {
      const match = path.match(/^\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/releases(?:\/.*)?)?$/i);
      if (match) return host + '/' + match[1].toLowerCase() + '/' + match[2].toLowerCase();
      path = path.replace(/^\/([^/]+)\/([^/]+)/, (_,o,r)=>'/' + o.toLowerCase() + '/' + r.toLowerCase());
    }
    const repository=otherRepository(u),sourceForge=sourceForgeProject(u);
    if(repository?.canonicalRoot)return host+repository.root.toLowerCase();
    if(repository)path=repository.root.toLowerCase()+path.slice(repository.root.length);
    if(sourceForge)return host+sourceForge.root.toLowerCase();
    for (const name of [...u.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|dclid|msclkid|twclid|igshid|mc_cid|mc_eid|ref|ref_src|spref|share_id)$/i.test(name)
        || (host==='github.com'&&name==='tab')) u.searchParams.delete(name);
    }
    u.searchParams.sort();
    return host + path + (u.searchParams.size?'?'+u.searchParams.toString():'') +
      (/^#(?:\/|!|gid=)/.test(u.hash)?u.hash.replace(/\/+$/,''):'');
  } catch { return ''; }
}
// A copied X link may have no scheme, but a truncated display string is
// never a usable URL. Check the ellipsis BEFORE trimming punctuation.
export function importProjectURL(value){
  let raw=String(value||'').trim();
  if(!raw||/\.\.\.|…/u.test(raw)||/\s/.test(raw))return '';
  raw=raw.replace(/[),.;]+$/,'');
  if(!/^https?:\/\//i.test(raw)){
    if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}(?:[/?#][^\s]*)?$/i.test(raw))return '';
    raw='https://'+raw;
  }
  try{
    const u=new URL(raw);
    if(!projectKey(u.href)||!u.hostname.includes('.'))return '';
    // A GitHub release asset is a download, not a release page. Derive the
    // release tag page only from a complete, explicit asset URL.
    if(u.hostname.replace(/^www\./i,'')==='github.com'){
      const root=u.pathname.match(/^\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);
      if(root)return 'https://github.com/'+root[1]+'/'+root[2];
      const asset=u.pathname.match(/^\/([^/]+)\/([^/]+)\/releases\/download\/([^/]+)\/.+$/i);
      if(asset)return 'https://github.com/'+asset[1]+'/'+asset[2]+'/releases/tag/'+asset[3];
    }
    const repository=otherRepository(u),sourceForge=sourceForgeProject(u);
    if(repository?.type==='source'&&repository.canonicalRoot)return 'https://'+u.hostname.replace(/^www\./i,'')+repository.root;
    if(repository?.name==='GitLab'&&repository.type==='release'&&repository.tail?.[1]==='downloads'&&repository.tail.length>2)
      return 'https://gitlab.com'+repository.root+'/-/releases/'+repository.tail[0];
    if(repository?.name==='Codeberg'&&repository.type==='release'&&repository.tail?.[0]==='download'&&repository.tail.length>2)
      return 'https://codeberg.org'+repository.root+'/releases/tag/'+repository.tail[1];
    if(repository?.name==='Bitbucket'&&repository.type==='release'&&repository.tail?.length)
      return 'https://bitbucket.org'+repository.root+'/downloads/';
    // SourceForge's latest/download and individual file download routes are
    // direct transfers. Keep the corresponding browsable files listing.
    if(sourceForge?.type==='release'&&/\/download\/?$/i.test(u.pathname)){
      const remainder=u.pathname.slice(sourceForge.root.length).replace(/\/download\/?$/i,'');
      const parent=remainder.replace(/\/[^/]+$/,'');
      return 'https://sourceforge.net'+sourceForge.root+(parent||'/files')+'/';
    }
    return u.href;
  }catch{return '';}
}
export function canonicalProject(value) {
  try {
    const u = new URL(importProjectURL(value));
    if (u.hostname.replace(/^www\./,'') === 'github.com') {
      const m = u.pathname.match(/^\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/releases(?:\/.*)?)?\/?$/i);
      if(m) return 'https://github.com/'+m[1]+'/'+m[2];
    }
    const repository=otherRepository(u),sourceForge=sourceForgeProject(u);
    if(repository?.canonicalRoot)return 'https://'+u.hostname.replace(/^www\./i,'')+repository.root;
    if(sourceForge)return 'https://sourceforge.net'+sourceForge.root;
    return u.href;
  } catch { return ''; }
}
const excludedHosts=new Set(['x.com','twitter.com','mobile.twitter.com','t.co','thegamingemporium.com','recomplauncher.com','youtube.com','youtu.be','m.youtube.com','reddit.com','discord.gg','discord.com']);
function linkSection(line){
  const h=line.replace(/^[^\p{L}\p{N}]+/u,'');
  // Attribution, dependencies and upstream repositories are not alternate
  // URLs for the project being featured. Check these explicit labels first.
  if(/^(?:(?:original|upstream|base|underlying|related|other|separate)\s+(?:(?:decompilation|recompilation|engine|source|port|game)\s+)?(?:project|repository|repo|source code|website|links?|url)|(?:translation|language|texture|mod)\s+add[- ]on(?:\s+v?[\d.]+)?|dependencies|dependency)\s*:/i.test(h))return 'related';
  if(/^(?:(?:main|primary|official)\s+)?project(?:\s+(?:url|link|repository|page))?\s*:/i.test(h))return 'project';
  if(/^(?:source code|source repository|(?:github|gitlab|codeberg|bitbucket|sourcehut) (?:source|repository|project)|project source|repository)\b/i.test(h)||
     /^(?:github|gitlab|codeberg|bitbucket|sourcehut)\s*:/i.test(h))return 'source';
  if(/^sourceforge\s*:/i.test(h))return 'project';
  if(/^(?:free download|download)\b/i.test(h))return 'download';
  if(/^(?:latest |official )?releases?\b/i.test(h))return 'release';
  if(/^(?:official (?:project )?(?:website|site|page)|project website|website)\b/i.test(h))return 'website';
  return '';
}
function projectRank(link,section){
  const u=new URL(link),host=u.hostname.replace(/^www\./i,'');
  if(section==='related'||excludedHosts.has(host))return null;
  if(host==='github.com'){
    const parts=u.pathname.split('/').filter(Boolean);
    if(parts.length<2||['topics','orgs','users','sponsors','search','marketplace','settings','collections'].includes(parts[0].toLowerCase()))return null;
    if(parts[2]?.toLowerCase()==='releases')return {rank:2,kind:'GitHub releases page'};
    if(parts.length===2||['tree','blob'].includes(parts[2]?.toLowerCase()))return {rank:['source','project'].includes(section)?0:1,kind:'GitHub source page'};
    // Do not mistake issues, pull requests, or other GitHub navigation for a project.
    return null;
  }
  if(Object.hasOwn(repositoryNames,host)){
    const info=otherRepository(u);
    if(!info)return null;
    return info.type==='release'?{rank:2,kind:info.name+' releases page'}:
      {rank:['source','project'].includes(section)?0:1,kind:info.name+' source page'};
  }
  if(host==='sourceforge.net'){
    const info=sourceForgeProject(u);
    if(info)return info.type==='release'?{rank:2,kind:'SourceForge files page'}:{rank:['source','project'].includes(section)?0:1,kind:'SourceForge project page'};
  }
  // The write-up may point to a self-hosted or unfamiliar source forge.
  // An explicit source heading still outranks download and generic links.
  if(section==='source')return {rank:0,kind:'source code page'};
  if(section==='website')return {rank:3,kind:'official project website'};
  if(section==='project')return {rank:3,kind:'labelled project link'};
  if(section==='release')return {rank:2,kind:'labelled releases page'};
  if(section==='download')return {rank:4,kind:'download link'};
  return {rank:5,kind:'project link'};
}
export function isSourceRepositoryURL(value){
  try{
    const u=new URL(importProjectURL(value)),host=u.hostname.replace(/^www\./i,'');
    return host==='github.com'?Boolean(projectRank(u.href,'')):Boolean(otherRepository(u));
  }catch{return false;}
}
export function extractPostLinks(lines){
  const candidates=[],allUrls=[],prefixes=new Set();
  let section='',truncated=false;
  for(const line of lines){
    const heading=linkSection(line);
    if(heading)section=heading;
    const tokens=line.match(/https?:\/\/[^\s<>]+/gi)||[];
    // X copies links as naked domain/path strings. Accept standalone URL
    // lines or the value of a recognised heading, not domain-like prose.
    const inline=heading&&line.includes(':')?line.slice(line.indexOf(':')+1):line;
    const bare=inline.trim().replace(/^🔗\s*/u,'').replace(/^[-•]\s*/u,'').trim();
    // An unlabelled sentence containing a URL should not inherit the
    // previous section's priority (or its related-project exclusion).
    if(!heading&&tokens.length&&!/^https?:\/\//i.test(bare))section='';
    if(!tokens.length&&/^(?:[a-z0-9-]+\.)+[a-z]{2,63}(?:[/?#][^\s]*)?(?:…|\.\.\.)?$/i.test(bare))tokens.push(bare);
    if(!tokens.length){
      if(!heading&&bare&&bare!=='🔗')section='';
      continue;
    }
    for(const token of tokens){
      if(/\.\.\.|…/u.test(token)){
        if(section==='related')continue;
        truncated=true;
        const m=token.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-z0-9-]+)\/([a-z0-9_.-]+?)(?:…|\.\.\.)$/i);
        if(m&&m[2].length>=3)prefixes.add(('github.com/'+m[1]+'/'+m[2]).toLowerCase());
        continue;
      }
      const link=importProjectURL(token);
      if(!link)continue;
      allUrls.push(link);
      const ranked=projectRank(link,section);
      if(ranked)candidates.push({link,...ranked});
    }
  }
  const byKey=new Map();
  for(const c of candidates){
    const key=projectKey(c.link),prev=byKey.get(key);
    if(!prev||c.rank<prev.rank)byKey.set(key,c);
  }
  const ordered=[...byKey.values()].sort((a,b)=>a.rank-b.rank);
  const preferred=ordered.filter(c=>c.rank===ordered[0]?.rank);
  return {link:preferred.length===1?preferred[0].link:'',linkKind:preferred.length===1?preferred[0].kind:'',
    projectLinks:ordered.map(c=>c.link),ambiguousLinks:preferred.length>1,truncatedLinks:truncated,
    truncatedGithubPrefixes:[...prefixes],
    video_link:allUrls.find(x=>/^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(x))||''};
}
// An incomplete prefix is only a possible match, never a reconstructed URL.
export function findTruncatedProjectMatches(records,entry){
  const prefixes=entry.truncatedGithubPrefixes||[];
  const byId=new Map();
  for(const g of records){
    const key=projectKey(g?.link);
    if(key&&prefixes.some(p=>key.startsWith(p)))byId.set(g.id,g);
  }
  return [...byId.values()];
}
// A shortened repository name can sometimes be matched to a full source
// address in the published catalogue. It is a suggestion, not proof of
// identity, and must never override a complete pasted source repository.
export function suggestKnownGithubSource(entry,records){
  const prefixes=entry.truncatedGithubPrefixes||[];
  if(!prefixes.length||entry.ambiguousLinks||
     entry.linkKind==='source code page'||(entry.projectLinks||[]).some(isSourceRepositoryURL))return entry;
  const matches=findTruncatedProjectMatches(records,entry);
  const known=new Map();
  for(const record of matches){
    const link=canonicalProject(record.link),key=projectKey(link);
    if(!/^github\.com\/[^/]+\/[^/?#]+$/i.test(key))return entry;
    known.set(key,link);
  }
  if(known.size!==1)return entry;
  const [[key,link]]=[...known.entries()];
  if(!prefixes.every(prefix=>key.startsWith(prefix)))return entry;
  return {...entry,link,linkKind:'known GitHub source page',knownSourceSuggested:true,
    projectLinks:[link,...(entry.projectLinks||[]).filter(other=>projectKey(other)!==key)]};
}
export function findDuplicate(records, entry) {
  const keys = new Set([entry.link, ...(entry.projectLinks||[])].map(projectKey).filter(Boolean));
  const id = postId(entry.source_x_post);
  return records.find(g => {
    if(!g)return false;
    const sameProject=keys.has(projectKey(g.link));
    const samePost=Boolean(id&&postId(g.source_x_post)===id);
    const sameCategory=!entry.category||!g.category||entry.category===g.category;
    // The same project/post may be listed once in each appropriate category.
    // Unknown categories remain conservative; a reused post for a different
    // project is still blocked even when its category differs.
    return (sameCategory&&(sameProject||samePost))||(samePost&&!sameProject);
  }) || null;
}
// Prefer the actual project type, not a feature or supported target mentioned later.
const CATEGORY = [
 ['english-translation-patches', /\b(?:english translation|translation patch|fan translation)\b/i],
 ['android-ports', /\b(?:android port|port(?:ed)? (?:to|for) android|for android)\b/i],
 ['vr-ports', /\b(?:VR port|virtual reality port|VR conversion|port to VR)\b/i],
 ['browser-based', /\b(?:browser-based|browser port|web port|in (?:your |the )?browser|WebAssembly port)\b/i],
 ['rom-hacks', /\bROM hack\b/i],
 ['texture-packs', /\b(?:texture pack|texture replacement pack)\b/i],
 ['mods', /\b(?:mod|modification)\b(?!\s+(?:support|compatibility|loading|loader|tools?|manager))/i],
 ['fan-games', /\b(?:fan[ -]?game|fangame|homebrew|demake|fan remake)\b/i],
 ['guides', /\b(?:installation guide|setup guide|tutorial|walkthrough)\b/i],
 ['utility', /\b(?:utility|toolkit|launcher|conversion tool|editor)\b/i],
 ['preserved-games', /\b(?:preserved game|preserved prototype|lost prototype|game preservation project|revived online game)\b/i],
 ['abandonware', /\babandonware\b/i],
 ['decompilations-recompilations', /\b(?:decompil(?:ed|ation)|recompil(?:ed|ation)|static recompilation|reverse engineer(?:ed|ing))\b/i],
 ['console-ports', /\b(?:console port|port (?:to|for) (?:Nintendo Switch(?: 2)?|PS Vita|PlayStation [1-5]|PS[1-5]|PSP|Nintendo 64|N64|Wii(?: U)?|GameCube|Nintendo 3DS|Xbox(?: 360)?)|(?:Nintendo Switch(?: 2)?|PS Vita|PlayStation [1-5]|PS[1-5]|PSP|Nintendo 64|N64|Wii(?: U)?|GameCube|Nintendo 3DS|Xbox(?: 360)?) port)\b/i],
 ['console-to-pc-port', /\b(?:PC port|native port|(?:emulation|emulator)[ -]based(?: PC)? (?:port|wrapper)|emulation port|emulation wrapper|emulator wrapper|compatibility wrapper|Windows port|Linux port)\b/i],
 ['open-source', /\b(?:open.source|reimplementation|engine recreation|open engine)\b/i],
];
const decompType=/\b(?:decompil(?:ed|ation)|recompil(?:ed|ation)|static recompilation|reverse engineer(?:ed|ing))\b/i;
// "Recomp" and "Decomp" are conventional short project-type labels.
// Match them as standalone labels before the version/feature summary, not
// inside repo names, RecompLauncher, or an incidental mention elsewhere.
const shortDecompType=/\b(recomp|decomp)(?:\s+project)?\s*$/i;
const projectTypePrefix=detail=>String(detail||'').split(/\b(?:v?\d+\.\d+(?:\.\d+)*|version\s+\d|brings|adds|introduces|delivers|improves|released|features|now supports|supports|offers)\b/i)[0].trim();

// A rejected project type (e.g. "rather than native recompilation") is
// not affirmative evidence of that technology.
function affirmativeMatch(text,re){
  const pattern=new RegExp(re.source,re.flags.replace(/g/g,'')+'g');
  return [...text.matchAll(pattern)].find(m=>!(/\b(?:not|no|without|rather than|instead of|as opposed to)\s+(?:(?:an?|the|any|actual|unofficial|manual|native|static|dynamic|true|full|source.level|use|using)\s+)*$/i.test(text.slice(Math.max(0,m.index-90),m.index))))||null;
}
const ENGINE_REIMPLEMENTATION=/\b(?:engine reimplementation|reimplementation of|engine recreation|open[ -]source engine|clean[ -]room reimplementation)\b/i;
const NATIVE_PORT=/\b(?:native\s+(?:(?:PC|Windows|Linux|macOS|Android|game)\s+)*(?:port|rebuild|remaster|recreation|implementation|execution|gameplay)|natively\s+(?:to|on|for)|runs?\s+natively)\b/i;
const EMULATION_WRAPPER=/\b(?:(?:emulator|emulation)[ -]based(?:\s+(?:PC|console))?\s+(?:port|wrapper)|(?:emulator|emulation)\s+(?:port|wrapper)|compatibility wrapper)\b/i;
function usesEmulator(text){
  if(affirmativeMatch(text,EMULATION_WRAPPER))return true;
  // Only runtime descriptions, not emulator testing or comparison.
  const runtime=/\b(?:uses?|utili[sz](?:es?|ed|ing)|powered by|built around|based on|runs? (?:in|through|via|on)|running (?:in|through|via|on)|wraps?)\b[^.!?\n]{0,100}?\b(?:emulator|emulation)\b/i;
  const match=affirmativeMatch(text,runtime);
  return Boolean(match&&!/\b(?:without|rather than|instead of|not|no)\b/i.test(match[0])&&
    !/^\s*(?:for (?:testing|verification|comparison|reference)|as (?:a )?reference|to (?:test|verify|compare))\b/i.test(text.slice(match.index+match[0].length)));
}
// Source reconstruction is another route to a native game implementation.
// The catalogue also groups explicit native rewrites of the original game
// itself here. Neither a rewritten tool/asset, clean-room engine, visual
// remaster, emulation wrapper nor mod support establishes a game rewrite.
const SOURCE_RECONSTRUCTION=/\b(?:(?:source[\s\u2010-\u2015-]+(?:level|code)|(?:original\s+)?(?:machine|assembly|game)\s+code)\s+reconstruct(?:ion|ed|ing)|reconstruct(?:s|ed|ing|ion\s+of)\s+(?:the\s+)?(?:original\s+)?(?:game\s+)?(?:source|machine|assembly|game)\s+code)\b/i;
const ORIGINAL_CODE_TRANSLATION=/\b(?:translat(?:e[sd]?|ing|ion(?:\s+of)?)|convert(?:s|ed|ing))\s+(?:the\s+)?(?:original\s+)?(?:[\w.-]+\s+){0,4}(?:machine\s+code|assembly(?:\s+code)?|(?:game|binary)\s+(?:code|program))\b[^.!?\n]{0,100}?\b(?:into|to)\s+(?:(?:portable|native|modern)\s+)*(?:C\+\+(?:\d{2})?|C(?:\d{2})?|C#|Rust|Zig|Java(?:Script)?)(?![\w+])/i;
const NATIVE_GAME_REWRITE=/\bnative\s+(?:(?:PC|Windows|Linux|macOS|Android|console)\s+)?rewrite\s+of\s+([^,;.!?\n]{1,120}?\b(?:game|title|classic)\b)/i;
const REWRITE_COMPONENT=/\b(?:engine|launcher|installer|editor|tool(?:kit)?|renderer|graphics|assets?|textures?|sound|music|dialogue|menus?|files?|controls?|interface|emulator|wrapper|mod(?:s|ification)?|website|documentation)\b/i;
function nativeGameRewriteEvidence(text){
  if(usesEmulator(text))return null;
  const match=affirmativeMatch(text,NATIVE_GAME_REWRITE);
  if(!match||REWRITE_COMPONENT.test(match[1]))return null;
  const tail=text.slice(match.index+match[0].length);
  // Inspect the first game noun; don't backtrack to a later mention of a
  // game to reclassify a launcher, game engine or other separate component.
  if(/^['’]s\b/i.test(tail)||/^\s+/.test(tail)&&REWRITE_COMPONENT.test(tail.trim().split(/\s+/)[0]))return null;
  return match;
}
function reconstructionEvidence(text){
  const rewrite=nativeGameRewriteEvidence(text);
  const matches=[SOURCE_RECONSTRUCTION.exec(text),ORIGINAL_CODE_TRANSLATION.exec(text),rewrite].filter(Boolean).sort((a,b)=>a.index-b.index);
  return matches.find(m=>!(/\b(?:not|no|without|rather than|instead of|planned|future)\s+(?:(?:an?|the|any|actual|unofficial|manual|native)\s+)*$/i.test(text.slice(Math.max(0,m.index-70),m.index))))||null;
}


function inferCategory(original,detail,intro,raw,release,hostPlatforms=[],knownSource=false){
  // Headlines put the project type before the version and the feature summary.
  const typeHeadline=projectTypePrefix(detail);
  const head=original+' '+typeHeadline;
  const fromHead=CATEGORY.find(([,r])=>affirmativeMatch(head,r))?.[0]||'';
  const fromIntro=CATEGORY.find(([,r])=>affirmativeMatch(intro,r))?.[0]||'';
  const developmentNotPlayable=/\b(?:not (?:yet )?playable|no playable (?:builds?|releases?)|no (?:public )?(?:builds?|releases?|downloads?) (?:yet|available)|source.only|not (?:yet )?released|unreleased decompilation|unreleased recompilation)\b/i.test(intro+' '+raw.split(/\r?\n/).filter(x=>/^🚧/u.test(x.trim())).join(' '));
  if(developmentNotPlayable&&!release.length)return 'in-the-works';
  // A standalone type explicitly named in the headline outranks incidental
  // features in an introduction (e.g. mod support in a recompilation).
  if(affirmativeMatch(typeHeadline,decompType)&&!(/\b(?:android port|browser port|VR port)\b/i.test(typeHeadline)))return 'decompilations-recompilations';
  if(fromHead && !['console-to-pc-port','console-ports','open-source','decompilations-recompilations'].includes(fromHead))return fromHead;
  // A short type label in the actual project headline counts as category
  // evidence, not a feature. Preserve a separately identified tool, mod,
  // fan game or engine reimplementation when the abbreviation is only a
  // dependency/brand name.
  const shortType=affirmativeMatch(typeHeadline,shortDecompType);
  const otherIntroType=fromIntro&&!['console-to-pc-port','console-ports','open-source','decompilations-recompilations','android-ports'].includes(fromIntro);
  if(shortType&&!otherIntroType&&!affirmativeMatch(intro,ENGINE_REIMPLEMENTATION))return 'decompilations-recompilations';
  if(affirmativeMatch(head+' '+intro,decompType))return 'decompilations-recompilations';
  const reconstructionHead=reconstructionEvidence(typeHeadline),reconstructionIntro=reconstructionEvidence(intro);
  if(reconstructionHead||reconstructionIntro){
    // If the introduction describes a mod/translation/etc. FOR a
    // reconstruction, keep the actual project's category rather than its
    // dependency. A reconstruction with mod tools is still a reconstruction.
    const before=reconstructionIntro?intro.slice(0,reconstructionIntro.index):'';
    const otherType=CATEGORY.find(([category,r])=>!['decompilations-recompilations','console-to-pc-port','console-ports','open-source','android-ports','browser-based','vr-ports'].includes(category)&&r.test(before))?.[0];
    if(!reconstructionHead&&otherType)return otherType;
    return 'decompilations-recompilations';
  }
  if(fromHead==='console-ports'||fromIntro==='console-ports')return 'console-ports';
  // Explicit native ports/remasters may omit a literal "PC port" label.
  // A known original edition and current native target(s) establish an
  // adaptation even where the old Console to PC category matcher missed it.
  // Do not override a more specific recognised project type.
  const adaptationDescription=detail+' '+intro,adaptationClaim=affirmativeMatch(adaptationDescription,NATIVE_PORT);
  const pendingAdaptation=adaptationClaim&&/\b(?:planned|future|proposed|aims? to|plans? to|hopes? to|will)\s+(?:(?:be|build|create|make|develop|an?|the|unofficial)\s+)*$/i.test(adaptationDescription.slice(0,adaptationClaim.index));
  const nativeAdaptation=!fromHead&&!fromIntro&&knownSource&&release.length>0&&Boolean(adaptationClaim&&!pendingAdaptation);
  if(fromHead==='console-to-pc-port'||fromIntro==='console-to-pc-port'||nativeAdaptation||hostPlatforms.some(p=>['Windows','Linux','macOS'].includes(p))){
    if(release.length===1&&release[0].label==='Android')return 'android-ports';
    if(release.length===1&&release[0].label==='Browser')return 'browser-based';
    if(release.length===1&&release[0].label==='Meta Quest')return 'vr-ports';
    if(release.some(p=>consoleLabels.has(p.label))&&!release.some(p=>['Windows','Linux','macOS'].includes(p.label)))return 'console-ports';
    return 'console-to-pc-port';
  }
  return fromHead||fromIntro;
}
// Match full game identities only. Normalise punctuation and accents without
// ignoring sequel numbers, subtitles, or words. Never use a franchise/series
// name or a partial title as evidence of a match.
function collectionKey(value){
  return String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('en')
    .replace(/[’'ʼ]/g,'').replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function memberGameTitle(value){
  // Remove only recognised project-type suffixes, including a numeric
  // duplicate name after the type. A sequel number in the game stays intact.
  return String(value||'').trim().replace(/\s+(?:(?:PC|Linux|Windows|macOS|Nintendo Switch(?: 2)?|PS Vita|PSP)\s+)?(?:Port|Recompilation|Decompilation|Recompiled)(?:\s+\d+)?$/i,'');
}
export function matchCollection(originalTitle,category,collections,games){
  if(category!=='decompilations-recompilations')return {selected:'',matches:[]};
  const key=collectionKey(originalTitle);
  if(!key)return {selected:'',matches:[]};
  const active=new Map(collections.filter(c=>c?.slug&&c.enabled!==false).map(c=>[c.slug,c]));
  const matches=new Set([...active.values()].filter(c=>collectionKey(c.name)===key||collectionKey(c.slug)===key).map(c=>c.slug));
  for(const g of games){
    if(g?.category!=='decompilations-recompilations'||g.hidden||!active.has(g.collection))continue;
    if(collectionKey(memberGameTitle(g.title))===key)matches.add(g.collection);
  }
  const slugs=[...matches].sort();
  return {selected:slugs.length===1?slugs[0]:'',matches:slugs};
}
// Suggest grouping separately from automatic collection selection. A project
// can have a different type suffix and still represent the very same game.
// The original headline is the game identity; never discard sequel numbers
// or subtitles simply to manufacture a match.
export function findRelatedProjects(originalTitle,entry,published,drafts=[]){
  if(entry?.category!=='decompilations-recompilations')return [];
  const key=collectionKey(originalTitle);
  if(!key)return [];
  const seen=new Set(),related=[];
  for(const [records,localDraft] of [[published,false],[drafts,true]]){
    for(const record of records){
      const id=Number(record?.id);
      if(!Number.isSafeInteger(id)||id<1||seen.has(id))continue;
      // The fresh published entry wins over a stale local copy of that ID.
      seen.add(id);
      if(record.category!==entry.category||id===Number(entry.id))continue;
      if(collectionKey(record.title)!==key&&collectionKey(memberGameTitle(record.title))!==key)continue;
      if((entry.collection&&entry.collection===record.collection)||findDuplicate([record],entry))continue;
      related.push({record,localDraft});
    }
  }
  return related.sort((a,b)=>a.record.title.localeCompare(b.record.title,'en',{numeric:true,sensitivity:'base'})||Number(a.record.id)-Number(b.record.id));
}
export function normalizedTitle(value){
  return String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
}
function numberedTitle(base,n){
  const suffix=' '+n;
  return base.slice(0,250-suffix.length).trimEnd()+suffix;
}
function sequenceMax(base,records){
  const key=normalizedTitle(base);
  let max=0;
  for(const g of records){
    const value=normalizedTitle(g?.title);
    if(value===key){max=Math.max(max,1);continue;}
    if(!value.startsWith(key+' '))continue;
    const tail=value.slice(key.length+1);
    if(!/^[1-9]\d*$/.test(tail))continue;
    const n=Number(tail);
    if(Number.isSafeInteger(n)&&n>=1)max=Math.max(max,n);
  }
  return max;
}
function allocateNumber(base,records,start){
  const used=new Set(records.map(g=>normalizedTitle(g?.title)).filter(Boolean));
  for(let n=start;Number.isSafeInteger(n)&&n<start+100000;n++){
    const candidate=numberedTitle(base,n);
    if(!used.has(normalizedTitle(candidate)))return candidate;
  }
  throw Error('Could not allocate a unique game title.');
}
export function uniqueGameTitle(proposed,records,collection=''){
  const title=String(proposed||'').trim();
  if(!title)return '';
  const used=new Set(records.map(g=>normalizedTitle(g?.title)).filter(Boolean));
  if(!used.has(normalizedTitle(title)))return title;
  // A stale numbered project should advance to 4, not become "3 2".
  // Only strip a number after a known project type, never a game sequel.
  const numbered=title.match(/^(.*\b(?:Recompilation|Decompilation|Recompiled|Port|Mod|Texture Pack|for Android|in Browser|VR))\s+([1-9]\d*)$/i);
  if(numbered&&Number(numbered[2])>=2){
    const max=sequenceMax(numbered[1],records);
    return allocateNumber(numbered[1],records,Math.max(2,max+1));
  }
  const max=collection?sequenceMax(title,records.filter(g=>g?.collection===collection)):0;
  return allocateNumber(title,records,Math.max(2,max+1));
}
export function nextCollectionGameTitle(proposed,records,collection){
  const base=String(proposed||'').trim();
  if(!base)return '';
  if(!collection)return uniqueGameTitle(base,records);
  // Continue the members' established numbering, even when a previous
  // entry has been removed. Keep different project types and sequels separate.
  // Reserve titles across the whole catalogue and outstanding local drafts.
  const members=records.filter(g=>g?.collection===collection);
  const max=sequenceMax(base,members);
  return max?allocateNumber(base,records,max+1):uniqueGameTitle(base,records);
}
const ORIGINAL = [
 ['Nintendo Switch 2',/\b(?:Nintendo )?Switch 2\b/i],['Nintendo Switch',/\b(?:Nintendo Switch|Switch)\b/i],
 ['PlayStation 5',/\b(?:PlayStation 5|PS5)\b/i],['PlayStation 4',/\b(?:PlayStation 4|PS4)\b/i],
 ['PlayStation 3',/\b(?:PlayStation 3|PS3)\b/i],['PlayStation 2',/\b(?:PlayStation 2|PS2)\b/i],
 ['PlayStation',/\b(?:PlayStation(?: 1)?|PS1|PSX)\b/i],
 ['Xbox 360',/\bXbox 360\b/i],['Xbox One',/\bXbox One\b/i],['Xbox',/\bXbox\b/i],
 ['Nintendo 3DS',/\b(?:Nintendo 3DS|3DS)\b/i],['Nintendo DS',/\b(?:Nintendo DS|NDS)\b/i],
 ['Nintendo 64',/\b(?:Nintendo 64|N64)\b/i],['GameCube',/\b(?:GameCube|Game Cube)\b/i],
 ['Wii U',/\bWii U\b/i],['Wii',/\b(?:Nintendo )?Wii\b/i],
 ['Game Boy Advance',/\b(?:Game Boy Advance|GBA)\b/i],['Game Boy Color',/\bGame Boy Colou?r\b/i],
 ['Game Boy',/\bGame Boy\b/i],['SNES',/\b(?:SNES|Super Nintendo|Super[ -]?Famicom|SFC)\b/i],['NES',/\b(?:NES|Nintendo Entertainment System)\b/i],
 ['PS Vita',/\b(?:PS Vita|PlayStation Vita)\b/i],['PSP',/\b(?:PSP|PlayStation Portable)\b/i],
 ['Sega Dreamcast',/\bDreamcast\b/i],['Sega Saturn',/\bSaturn\b/i],
 ['Sega Megadrive',/\b(?:Mega Drive|Megadrive|Sega Genesis)\b/i],
 ['Arcade',/\barcade\b/i],['DOS',/\b(?:MS-DOS|DOS)\b/i],['Windows',/\b(?:Windows|PC)\b/i]
];
// Canonical console identity is separate from the selected Manager platform
// value. Prefer full names over overlapping prefixes (PlayStation 2 is not
// PlayStation 1; Wii U is not Wii; Xbox 360 is not Xbox).
const consoles=[
 ...ORIGINAL.filter(([name])=>!['Arcade','DOS','Windows'].includes(name))
   .map(([name,re])=>[name==='PlayStation'?'PlayStation 1':name,re]),
 ['Xbox Series X|S',/\bXbox Series(?: X(?:\s*[|/]\s*S)?| S)?\b/i],
 ['Sega 32X',/\b(?:Sega )?32X\b/i],['Sega Mega CD',/\b(?:Sega CD|Mega[ -]?CD)\b/i],
 ['Sega Master System',/\b(?:Sega )?Master System\b/i],['Game Gear',/\b(?:Sega )?Game Gear\b/i],
 ['Neo Geo Pocket Colour',/\bNeo[ -]?Geo Pocket Colou?r\b/i],['Neo Geo',/\bNeo[ -]?Geo\b/i],
 ['Nintendo DSi',/\b(?:Nintendo )?DSi\b/i],['Virtual Boy',/\bVirtual Boy\b/i],
 ['PC Engine',/\b(?:PC Engine|TurboGrafx[ -]?16)\b/i],['WonderSwan Color',/\bWonderSwan Colou?r\b/i],
 ['Amiga CD32',/\bAmiga CD32\b/i],['Panasonic 3DO M2',/\b(?:Panasonic )?3DO M2\b/i],
 ['Philips CD-i',/\b(?:Philips )?CD[ -]?i\b/i],['Atari 2600',/\bAtari 2600\b/i],
 ['Atari 5200',/\bAtari 5200\b/i],['Atari 7800',/\bAtari 7800\b/i],
 ['Atari Jaguar',/\b(?:Atari )?Jaguar\b/i],['Atari Lynx',/\bAtari Lynx\b/i],
 ['N-Gage',/\b(?:Nokia )?N[ -]?Gage\b/i]
];
const consoleLabels=new Set(consoles.map(([name])=>name));
function consoleMentions(text){
  const found=consoles.flatMap(([label,re])=>[...String(text||'').matchAll(new RegExp(re.source,'gi'))]
    .map(m=>({label,index:m.index,length:m[0].length})))
    .sort((a,b)=>a.index-b.index||b.length-a.length);
  const picked=[];
  for(const match of found)if(!picked.some(x=>match.index<x.index+x.length&&x.index<match.index+match.length))picked.push(match);
  return picked;
}
function consoleIdentity(value){
  const key=collectionKey(value);
  if(['playstation','playstation 1','ps1','psx'].includes(key))return 'PlayStation 1';
  if(key==='nintendo wii')return 'Wii';
  if(key==='playstation portable')return 'PSP';
  return consoleMentions(value)[0]?.label||'';
}
function consoleSource(intro,available){
  // Source-side clauses, never the later ROM installer or destination:
  // "from N64 to PS2", "recompilation of ... 2000 Nintendo 64 strategy
  // game", "port to Switch of the PS2 game".
  const clauses=[...intro.matchAll(/\b(?:from|of|based on)\s+([^,;.!?\n]{1,140}?)(?=\s+(?:to|onto|for|with|using|via|targeting|builds? upon|brings?|bringing|running|runs?|but|which)\b|[,;.!?\n]|$)/gi)];
  const labels=[...new Set(clauses.flatMap(m=>consoleMentions(m[1]).map(x=>x.label)))];
  if(labels.length!==1)return null;
  const label=labels[0]==='PlayStation 1'?'PlayStation':labels[0];
  return resolveDetail(label,'platform',available)||resolveDetail(labels[0],'platform',available)||null;
}
const futureTarget=/\b(?:plan(?:s|ned|ning)?|aim(?:s|ing)?|hope(?:s|d)?|coming soon|future|eventual(?:ly)?|not (?:yet )?(?:available|supported)|unsupported|proton|wine|source.only|build from source)\b/i;
function namedConsoleTargets(detail,intro,lines,source){
  // Explicit destination declarations are evidence of project TYPE, not
  // proof of working hardware. Do not scan feature lists or future plans.
  const values=[];
  function add(text){
    if(futureTarget.test(text))return;
    for(const {label} of consoleMentions(text))if(label!==source&&!values.includes(label))values.push(label);
  }
  for(const line of lines){
    const m=line.match(/^[^\p{L}\p{N}]*(?:target (?:platforms?|consoles?)|destination (?:platforms?|consoles?))\s*:\s*(.+)$/iu);
    if(m)add(m[1]);
  }
  const head=detail.split(/\b(?:v?\d+\.\d+(?:\.\d+)*|version\s+\d|brings|adds|introduces|delivers|improves|released|features|now supports)\b/i)[0];
  // A console immediately preceding the project type is a target, not a
  // console merely named inside "recompilation of [original console]".
  if(!futureTarget.test(head)){
    const mentions=consoleMentions(head);
    for(let i=0;i<mentions.length;i++){
      const m=mentions[i];
      if(!/^\s+(?:(?:native|static|dynamic|unofficial)\s+)*(?:port|recompil(?:ation|ed)|decompil(?:ation|ed)|source[\s\u2010-\u2015-]+(?:level|code)\s+reconstruction)\b/i.test(head.slice(m.index+m.length)))continue;
      let first=i;
      while(first>0&&/^\s*(?:,\s*(?:and\s+)?|and\s+|&\s*|\/\s*)$/i.test(head.slice(mentions[first-1].index+mentions[first-1].length,mentions[first].index)))first--;
      add(head.slice(mentions[first].index,m.index+m.length));
    }
  }
  for(const text of [head,intro]){
    // A named destination immediately following a directional porting
    // expression. Stop before source clauses and unrelated descriptions.
    for(const m of text.matchAll(/\b(?:port(?:s|ed|ing)?|recompil(?:ation|ed|es|ing)|rebuild(?:s|ing)?|bring(?:s|ing)?|target(?:s|ing)?|from)\b[^,;.!?\n]{0,100}?\b(?:to|onto|for|targeting)\s+([^,;.!?\n]{1,85}?)(?=\s+(?:of|from|with|using|via|through|based on|builds? upon|brings?)\b|[,;.!?\n]|$)/gi))if(!futureTarget.test(m[0]))add(m[1]);
  }
  return values;
}
// Top-down is a camera/genre classification, not a control scheme. Require
// an explicit shooter descriptor; run-and-gun and twin-stick alone can refer
// to other genres or merely a project's new controls.
const TOP_DOWN_SHOOTER=/\btop[\s\u2010-\u2015-]*down[\s\u2010-\u2015-]+(?:(?:run[\s\u2010-\u2015-]+(?:and|&|n)[\s\u2010-\u2015-]+gun|twin[\s\u2010-\u2015-]+stick|arcade|action)[\s\u2010-\u2015-]+)*shooters?\b(?![\s-]+(?:controls?|elements?|mechanics|style|inspired|features?|modes?|camera|perspective)\b)/i;
// Run-and-gun is a distinct genre; merely advertising run-and-gun
// gameplay or controls is not sufficient. A clearly top-down description
// remains Top Down Shooter rather than injecting a second genre.
const RUN_AND_GUN=/\brun[\s\u2010-\u2015-]+(?:and|&|['’]?n['’]?)[\s\u2010-\u2015-]+gun[\s\u2010-\u2015-]+(?:action[\s-]+(?:shooting[\s-]+games?|shooters?|games?)|shooters?|games?|series|franchise|classics?|titles?|platformers?)\b(?![\s-]+(?:controls?|elements?|mechanics|style|inspired|features?|modes?)\b)/i;
// Rail Shooter already exists in the catalogue. Recognise its standalone
// name and on-rails variants, but not a feature or control scheme.
const RAIL_SHOOTER=/\b(?:(?:on[\s\u2010-\u2015-]+)?rails?[\s\u2010-\u2015-]+|rail|onrails[\s\u2010-\u2015-]*)shoot(?:ers?|ing[\s\u2010-\u2015-]+games?)\b(?![\s\u2010-\u2015-]+(?:controls?|elements?|mechanics|style|inspired|features?|modes?|camera|perspective|gameplay)\b)/i;
// JRPG and other established RPG abbreviations are subtypes of the
// existing RPG genre, not additional genres. A word boundary before RPG
// alone would miss the compact forms (e.g. "2011 Xbox 360 JRPG").
const RPG_GENRE=/\b(?:[JCWA][\s\u2010-\u2015-]?RPGs?|RPGs?|role[\s\u2010-\u2015-]+playing)\b/i;
const RPG_ALIASES=Object.fromEntries([
 'rpgs','role playing','role playing game','role playing games',
 'jrpg','jrpgs','j rpg','j rpgs','japanese rpg','japanese rpgs','japanese style rpg','japanese style rpgs',
 'japanese role playing','japanese role playing game','japanese role playing games',
 'japanese style role playing','japanese style role playing game','japanese style role playing games',
 'crpg','crpgs','c rpg','c rpgs','computer rpg','computer role playing game',
 'wrpg','wrpgs','w rpg','w rpgs','western rpg','western role playing game',
 'arpg','arpgs','a rpg','a rpgs'
].map(name=>[name,'rpg']));
// The catalogue's Party Game label already includes the noun "game".
const PARTY_GAME=/\bparty[\s\u2010-\u2015-]+games?\b(?![\s\u2010-\u2015-]+(?:controls?|elements?|mechanics|style|inspired|features?|modes?|minigames?|support)\b)/i;
const GENRES=[
 ['top-down-shooter',TOP_DOWN_SHOOTER],['run-and-gun',RUN_AND_GUN],['rail-shooter',RAIL_SHOOTER],
 ['first-person-shooter',/\b(?:first.person shooter|FPS)\b/i],['third-person-shooter',/\bthird.person shooter\b/i],
 ['racing',/\b(?:racing|racer)\b/i],['survival-horror',/\bsurvival horror\b/i],['metroidvania',/\bmetroidvania\b/i],
 ['beat-em-up',/\bbeat[\s'’‘ʼ-]*em[\s-]+ups?\b/i],['shoot-em-up',/\bshoot[\s'’‘ʼ-]*em[\s-]+ups?\b/i],['platformer',/\bplatform(?:er|ing)\b/i],
 ['rpg',RPG_GENRE],['fighting',/\bfighting games?\b/i],['party-game',PARTY_GAME],['sports',/\bsports\b/i],
 ['real-time-strategy',/\b(?:real.time strategy|RTS)\b/i],['strategy',/\bstrategy\b/i],['puzzle',/\bpuzzle\b/i],
 ['sandbox',/\bsandbox\b/i],['rhythm-based',/\brhythm\b/i],['adventure',/\badventure\b/i],['action',/\baction\b/i]
];
// The optional write-up section uses explicit labels, not incidental words in
// feature descriptions. Validate against the Manager's current select options.
const detailAliases={
  category:{'decompilations and recompilations':'decompilations recompilations',
    'fan games and homebrew':'fan games','vr':'vr ports','utilities':'utility',
    'console to pc port':'decompilations recompilations','console to pc ports':'decompilations recompilations','console to console':'console ports','console to console port':'console ports','console to console ports':'console ports','console port':'console ports'},
  platform:{'pc':'windows','playstation 1':'playstation','ps1':'playstation',
    'psx':'playstation','ps2':'playstation 2','ps3':'playstation 3',
    'ps4':'playstation 4','ps5':'playstation 5','n64':'nintendo 64',
    'super famicom':'snes','super nintendo':'snes','super nintendo entertainment system':'snes','sfc':'snes',
    'game boy colour':'game boy color','nintendo wii':'wii','dreamcast':'sega dreamcast','playstation portable':'psp','sega genesis':'sega megadrive','mega drive':'sega megadrive'},
  genre:{...RPG_ALIASES,'beatemup':'beat em up',
    'beat em ups':'beat em up','shoot em ups':'shoot em up','fps':'first person shooter',
    'sport':'sports','tower defense':'tower defence',
    'rail shooters':'rail shooter','railshooter':'rail shooter','railshooters':'rail shooter',
    'on rails shooter':'rail shooter','on rails shooters':'rail shooter','on rail shooter':'rail shooter','on rail shooters':'rail shooter',
    'onrails shooter':'rail shooter','onrails shooters':'rail shooter',
    'rail shooting game':'rail shooter','rail shooting games':'rail shooter','on rails shooting game':'rail shooter','on rails shooting games':'rail shooter',
    'topdown shooter':'top down shooter','top down shooters':'top down shooter',
    'topdown shooters':'top down shooter','top down run and gun shooter':'top down shooter',
    'topdown run and gun shooter':'top down shooter','top down run n gun shooter':'top down shooter',
    'top down twin stick shooter':'top down shooter','topdown twin stick shooter':'top down shooter',
    'run n gun':'run and gun','runandgun':'run and gun','run and gun shooter':'run and gun',
    'run and gun shooters':'run and gun','run n gun shooter':'run and gun','run and gun series':'run and gun',
    'run and gun action shooter':'run and gun','run and gun action shooting game':'run and gun',
    'side scrolling run and gun':'run and gun','side scrolling run and gun shooter':'run and gun'}
};
const detailDefaults={
  category:[...CATEGORY.map(([value])=>value).filter(value=>value!=='console-to-pc-port'),'in-the-works'],
  platform:[...new Set([...ORIGINAL.map(([value])=>value),...consoles.filter(([value])=>value!=='PlayStation 1').map(([value])=>value),'Android','iOS'])],
  genre:GENRES.map(([value])=>value)
};
function readGameDetails(lines){
  const start=lines.findIndex(line=>/^(?:🎮\s*)?GAME DETAILS\s*:\s*$/iu.test(line));
  const fields={};
  if(start<0)return fields;
  for(const line of lines.slice(start+1)){
    if(!/^🔹\s*|^[-•]\s+/u.test(line))break;
    const match=line.match(/^(?:🔹\s*|[-•]\s+)(Project type|Category|Additional categories|Original platform|Genre|Secondary genre)\s*:\s*(.*?)\s*$/iu);
    if(!match)break;
    const key=match[1].toLowerCase(),value=match[2];
    if(Object.hasOwn(fields,key)&&collectionKey(fields[key])!==collectionKey(value))fields[key]='';
    else fields[key]=value;
  }
  return fields;
}
function resolveDetail(raw,kind,available){
  const key=collectionKey(raw);
  if(!key)return '';
  if(kind==='category'&&['console to pc port','console to pc ports'].includes(key))return resolveDetail('decompilations-recompilations',kind,available);
  const choices=(available??detailDefaults[kind]).map(value=>typeof value==='string'?{value,label:value}:value);
  const match=key=>{
    const exact=choices.find(o=>collectionKey(o.value)===key||collectionKey(o.label)===key);
    if(exact)return exact.value;
    const alias=detailAliases[kind][key];
    return alias?choices.find(o=>collectionKey(o.value)===alias||collectionKey(o.label)===alias)?.value||'':'';
  };
  if(kind==='genre'&&['party game','party games'].includes(key)){
    return choices.find(o=>collectionKey(o.value)==='party game')?.value||match('party game')||match('party games');
  }
  if(kind==='genre'&&Object.hasOwn(RPG_ALIASES,key)){
    const rpg=match('rpg');
    if(rpg)return rpg;
  }
  const exact=match(key);
  if(exact)return exact;
  // A dated source edition is still the explicitly named original platform.
  // Strip only an unambiguous trailing year/release qualifier, never an
  // alternate platform or an arbitrary parenthetical description.
  if(kind==='platform'){
    const base=String(raw).trim().replace(/\s*\((?:19|20)\d{2}(?:\s+(?:(?:original|mobile|digital)\s+)?(?:release|edition|version|port|remaster))?\)\s*[.!]?\s*$/i,'');
    const baseKey=collectionKey(base);
    if(baseKey&&baseKey!==key)return match(baseKey);
  }
  return '';
}
// Reader-facing prose can state the same metadata without a database-style
// block. Recognise explicit source-edition clauses before the legacy
// heuristic, so target platforms or the game's first release cannot override
// the particular source version being recompiled or ported.
function naturalSourcePlatform(intro,available){
  function platformValue(raw){
    let value=String(raw).trim()
      .replace(/^(?:(?:the|an?|original)\s+)+/i,'')
      .replace(/^.{1,55}['’]s\s+(?=(?:19|20)\d{2}\s)/u,'')
      .replace(/^(?:19|20)\d{2}\s+/,'')
      .replace(/\s+in\s+(?:19|20)\d{2}$/i,'');
    if(/^windows\s+(?:95|98|2000|ME|NT|XP|Vista|7|8(?:\.1)?|10|11)$/i.test(value))value='Windows';
    return resolveDetail(value,'platform',available);
  }
  const matchSources=pattern=>[...intro.matchAll(pattern)].map(m=>platformValue(m[1])).filter(Boolean);
  // A strong source clause must not be swallowed by an earlier generic
  // "recompilation of [game name]" phrase in the same sentence.
  const strong=matchSources(/\b(?:based on|derived from|built from|developed from|recompiles|rebuilds|ports|moderni[sz](?:e[sd]?|ing))\s+([^,;!?\n]{1,85}?)\s+(?:version|release|edition|adaptation|build)\b/giu);
  const sources=strong.length?strong:matchSources(/\b(?:recompilation of|decompilation of|port of)\s+([^,;!?\n]{1,85}?)\s+(?:version|release|edition|adaptation|build)\b/giu);
  // A named source edition is more specific than the original game's first
  // launch (e.g. Android Lenneth rather than the earlier PlayStation game).
  if(sources.length){const distinct=[...new Set(sources)];return distinct.length===1?distinct[0]:'';}
  const original=[...intro.matchAll(/\b(?:originally|first)\s+(?:released|launched|published|developed)\s+(?:for|on)\s+([^,;.!?\n]{1,55})(?=[,;.!?\n]|$)/giu)]
    .map(m=>platformValue(m[1])).filter(Boolean);
  if(original.length){const distinct=[...new Set(original)];return distinct.length===1?distinct[0]:'';}
  return null; // No explicit natural-language source claim: use legacy inference.
}
// Original-game file requirements and directional headlines can identify a
// source edition even when the introduction does not name its platform.
// Match platforms as complete identities, not arbitrary title/feature words.
function sourcePlatformMentions(text){
  const nonConsole=[...ORIGINAL.filter(([label])=>['Arcade','DOS','Windows'].includes(label)),
    ['Android',/\bAndroid\b/i],['iOS',/\biOS\b/i],['Linux',/\bLinux\b/i],['macOS',/\b(?:macOS|Mac OS)\b/i]];
  const matches=[...consoleMentions(text),...nonConsole.flatMap(([label,re])=>[...text.matchAll(new RegExp(re.source,'gi'))].map(m=>({label,index:m.index,length:m[0].length})))]
    .sort((a,b)=>a.index-b.index||b.length-a.length);
  const picked=[];
  for(const match of matches){
    // Avoid the ordinary verb "switch"; keep the full console name and
    // conventional title-case abbreviation.
    if(match.label==='Nintendo Switch'&&text.slice(match.index,match.index+match.length)==='switch')continue;
    if(!picked.some(x=>match.index<x.index+x.length&&x.index<match.index+match.length))picked.push(match);
  }
  return picked;
}
function sourceCandidatesFromHeadlineAndFiles(detail,lines){
  const labels=new Set();
  // Only the source side of a directional statement is relevant. A console
  // immediately preceding "Port"/"Recompilation" may instead be the target.
  for(const m of detail.matchAll(/\b(?:brings?|bringing|ports?|porting|rebuilds?|rebuilding|from)\s+([^,;.!?\n]{1,140}?)(?=\s+(?:natively\s+)?(?:to|onto)\s+)/gi)){
    // "brings the Nintendo Switch adventure to PC", not "brings Switch
    // controller support to PC". Explicit "from [platform]" also qualifies.
    if(!/^from\b/i.test(m[0])&&!/\bfrom\b/i.test(m[1])&&!/\b(?:game|title|classic|adventure|racer|shooter|RPG|JRPG|strategy|platformer|version|edition|release|adaptation|original)\b/i.test(m[1]))continue;
    for(const platform of sourcePlatformMentions(m[1]))labels.add(platform.label);
  }
  // Platforms must be attached to a requirement for original game material,
  // not host hardware, an optional controller or an emulator. This also
  // accepts inline warning prose ending "... game files are required."
  const material='(?:(?:game|retail|disc|cartridge)\\s+){0,2}(?:files?|data|assets?|ROMs?(?:\\s+sets?)?|ISOs?(?:\\s+images?)?|cop(?:y|ies)|discs?(?:\\s+images?)?|dumps?|cartridges?)';
  const after=new RegExp('^\\s+(?:(?:original|supported|retail|North American|US|USA|European|PAL|NTSC|Japanese|JP|digital|physical)\\s+){0,4}'+material+'\\b','i');
  const before=new RegExp('\\b'+material+'\\b[^,;.!?]{0,100}\\b(?:for|from|on)\\s*$','i');
  const requirementVerb=/\b(?:require(?:s|d)?|needs?|must\s+(?:provide|own|supply)|you\s+need)\b/i;
  for(const clause of lines.filter(line=>!/^#|https?:\/\//i.test(line)).flatMap(line=>line.split(/[.!?;](?:\s+|$)/))){
    if(!affirmativeMatch(clause,requirementVerb))continue;
    const mentions=sourcePlatformMentions(clause);
    const relevant=new Set();
    for(let i=0;i<mentions.length;i++){
      const m=mentions[i];
      if(after.test(clause.slice(m.index+m.length))||before.test(clause.slice(0,m.index)))relevant.add(i);
    }
    // "PS2 or GameCube game files" describes two possible sources, not
    // a unique answer. Preserve ambiguity instead of selecting the last.
    for(let i=mentions.length-1;i>0;i--)if(relevant.has(i)&&/^\s*(?:,\s*(?:and|or)?|and|or|\/|&)\s*$/i.test(clause.slice(mentions[i-1].index+mentions[i-1].length,mentions[i].index)))relevant.add(i-1);
    for(const i of relevant)labels.add(mentions[i].label);
  }
  return [...labels];
}
function sourceFromHeadlineAndFiles(labels,available){
  if(!labels.length)return null;
  if(labels.length!==1)return '';
  const [label]=labels;
  return resolveDetail(label==='PlayStation 1'?'PlayStation':label,'platform',available)||resolveDetail(label,'platform',available)||'';
}
// Prefer the genre of the original game in the introduction, not a feature
// in the headline. A secondary genre requires an explicit "with … elements"
// phrase. Use the actual Manager options, including uncommon genre names.
function naturalGameGenres(intro,available){
  const choices=(available??detailDefaults.genre).map(o=>typeof o==='string'?{value:o,label:o}:o);
  const known=[...new Set([...choices.flatMap(o=>[collectionKey(o.value),collectionKey(o.label)]),...Object.keys(detailAliases.genre)])]
    .filter(k=>k&&resolveDetail(k,'genre',available)).sort((a,b)=>b.length-a.length);
  if(!known.length)return null;
  const pattern=known.map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  const context=collectionKey(intro.replace(/\b\d+(?:[.,]\d+)?\s*FPS\b/gi,''));
  const re=new RegExp('(?:^| )('+pattern+')(?: (?:game|title|classic)(?: with ('+pattern+') elements)?| with ('+pattern+') elements)(?= |$)','gu');
  const pairs=[...context.matchAll(re)].filter(m=>{const genre=resolveDetail(m[1],'genre',available);return (genre!=='rail-shooter'||affirmativeMatch(intro,RAIL_SHOOTER))&&(!['party game','party games'].includes(collectionKey(genre))||affirmativeMatch(intro,PARTY_GAME));}).map(m=>[resolveDetail(m[1],'genre',available),(m[2]||m[3])?resolveDetail(m[2]||m[3],'genre',available):'']);
  // The genre noun can stand on its own (e.g. "1999 top-down run-and-gun
  // shooter, combining ...") without a redundant "game" or "classic".
  if(!pairs.length){
    const distinctive=TOP_DOWN_SHOOTER.test(intro)?'top-down-shooter':RUN_AND_GUN.test(intro)?'run-and-gun':affirmativeMatch(intro,RAIL_SHOOTER)?'rail-shooter':affirmativeMatch(intro,PARTY_GAME)?'party-game':'';
    const value=resolveDetail(distinctive,'genre',available);
    if(value)pairs.push([value,'']);
  }
  if(!pairs.length)return null;
  const primary=[...new Set(pairs.map(p=>p[0]).filter(Boolean))];
  const secondary=[...new Set(pairs.map(p=>p[1]).filter(Boolean))];
  return {genre1:primary.length===1?primary[0]:'',genre2:primary.length===1&&secondary.length===1&&secondary[0]!==primary[0]?secondary[0]:'',conflicting:primary.length>1||secondary.length>1};
}
export const RELEASE = [
 ['Windows',/\bWindows\b(?!\s+Subsystem\s+for\s+Linux)/i],['Linux',/\bLinux\b/i],['macOS',/\b(?:macOS|Mac OS)\b/i],['Android',/\bAndroid\b/i],
 ['iOS',/\biOS\b/i],['Nintendo Switch 2',/\b(?:Nintendo )?Switch 2\b/i],['Nintendo Switch',/\b(?:Nintendo )?Switch(?! 2)\b/i],
 ['PS Vita',/\b(?:PS Vita|PlayStation Vita)\b/i],['PSP',/\b(?:PSP|PlayStation Portable)\b/i],['PlayStation 4',/\b(?:PlayStation 4|PS4)\b/i],
 ['PlayStation 5',/\b(?:PlayStation 5|PS5)\b/i],['PlayStation 3',/\b(?:PlayStation 3|PS3)\b/i],['PlayStation 1',/\b(?:PlayStation 1|PS1|PSX)\b/i],
 ['Xbox 360',/\bXbox 360\b/i],['Xbox Series X|S',/\bXbox Series\b/i],['Xbox',/\bXbox(?! 360| Series| One)\b/i],
 ['Nintendo 64',/\b(?:Nintendo 64|N64)\b/i],['Nintendo 3DS',/\b(?:Nintendo 3DS|3DS)\b/i],['Wii U',/\bWii U\b/i],
 ['Browser',/\b(?:Browser|Web browser)\b/i],['Meta Quest',/\b(?:Meta Quest|Quest [23])\b/i],
 ['Wii',/\bWii(?! U)\b/i],['GameCube',/\bGameCube\b/i],['Nintendo DS',/\bNintendo DS\b/i],
 ...consoles.filter(([label])=>!['Nintendo Switch 2','Nintendo Switch','PS Vita','PSP','PlayStation 4','PlayStation 5','PlayStation 3','PlayStation 1','Xbox 360','Xbox Series X|S','Xbox','Nintendo 64','Nintendo 3DS','Wii U','Wii','GameCube','Nintendo DS'].includes(label))
];
// Recognise the meaning of an availability heading, not one exact X-post
// template. A source-build qualifier identifies supported build targets,
// not necessarily downloadable or verified playable releases.
function platformListHeading(line){
  const match=line.match(/^[^\p{L}\p{N}]*(.+?)\s*:\s*$/u);
  if(!match)return null;
  let heading=match[1].trim().replace(/\s+/g,' ').toLowerCase();
  const sourceSuffix=/\s*(?:(?:through|via|using|from|by|with)\s+(?:source builds?|source compilation|building from source)|\((?:source builds?|build(?:ing)? from source(?: required)?|source compilation(?: required)?)\))$/i;
  let sourceBuild=sourceSuffix.test(heading);
  heading=heading.replace(sourceSuffix,'').trim();
  if(/\bsource builds?\b/i.test(heading)){
    sourceBuild=true;
    heading=heading.replace(/\bsource builds?\b/i,'builds');
  }
  const native=/^(?:currently )?(?:(?:available natively|native (?:builds?|releases?) (?:currently )?available|available native (?:builds?|releases?)) (?:for|on)|(?:(?:currently )?(?:supported|available|playable) )?native (?:release )?platforms?(?: (?:currently )?(?:supported|available))?|platforms? (?:currently )?(?:supported|available) natively|(?:supported|available) platforms? natively|native platform (?:support|availability)|native (?:builds?|releases?)(?: (?:for|on))?)$/i.test(heading);
  const generic=/^(?:currently )?(?:available (?:for|on|(?:release )?platforms?)|supported (?:release )?platforms?|platforms? (?:currently )?(?:supported|available))$/i.test(heading);
  return native||generic?{native,sourceBuild}:null;
}
function platformListRow(line){
  // The original list markers remain supported. Accept common alternative
  // bullets and bare platform labels too, but don't scan unrelated prose.
  if(/^(?:🔹|🔸|▪️?|▫️?|●|◦|[-•*+]\s)/u.test(line))return true;
  return RELEASE.some(([label,re])=>new RegExp('^(?:'+re.source+')(?:\\s*\\([^)]*\\))?\\s*\\.?$','i').test(line));
}
// A separately formatted platform status is not necessarily a bullet in
// the main availability list (e.g. "📱 Android — Experimental native release
// available, tested ..."). Require a platform label and explicit current
// release/build availability, rather than scanning feature or requirements
// prose for incidental platform mentions. Keep the claim scoped to its label.
function standaloneReleaseStatus(line){
  const match=line.replace(/^[^\p{L}\p{N}]+/u,'').match(/^(.{1,40}?)(?:\s+[—–-]\s+|:\s+)(.+)$/u);
  if(!match)return null;
  const [,name,status]=match;
  const consoleName=consoleMentions(name).find(m=>m.index===0&&m.length===name.length)?.label;
  const label=consoleName||RELEASE.find(([,re])=>new RegExp('^(?:'+re.source+')$','i').test(name))?.[0];
  if(!label||!RELEASE.some(([value])=>value===label))return null;
  const available=/^(?:(?:experimental|current|new|early|playable|standalone|homebrew)\s+)*(?:(?:native\s+)?(?:releases?|builds?|ports?|installers?|APKs?|kits?)\s+(?:(?:is|are|now|currently|has been|have been)\s+)*(?:available|downloadable|published|released)\b|(?:available\s+natively|(?:available|downloadable|published|released)\s+(?:(?:an?|the|now|currently|experimental|native|homebrew)\s+)*(?:releases?|builds?|ports?|installers?|APKs?|kits?))\b)/i;
  return available.test(status)&&!futureTarget.test(status)&&!/\b(?:no longer\s+(?:available|supported)|available\s+(?:soon|later|in the future)|unreleased|cancelled|canceled|no\s+(?:native\s+)?(?:release|build|port|APK)|not\s+(?:yet\s+)?available)\b/i.test(status)?label:null;
}
// Experimental is a maturity warning, not necessarily a lack of a release.
// Select a listed target with positive gameplay evidence, or an explicitly
// available native experimental console build as a reviewable suggestion.
const RELEASE_NOT_CONFIRMED=/\b(?:untested|unverified|unplayable|never\s+(?:been\s+)?(?:tested|verified|confirmed|played)|(?:hasn['’]t|haven['’]t|wasn['’]t|weren['’]t)\s+(?:yet\s+|been\s+)*(?:tested|verified|confirmed|playable)|not\s+(?:yet\s+|been\s+|successfully\s+)*(?:tested|verified|confirmed|playable|working|run|released)|not\s+yet\s+been\s+tested|no\s+(?:playable|working|gameplay)|(?:cannot|can['’]t|never)\s+(?:reach|start|enter)\s+(?:the\s+)?gameplay|testing\s+(?:is\s+)?(?:planned|pending|required)|planned|coming soon|unsupported|source[ -]only|build from source|fails?\s+to\s+(?:run|boot|launch|load|play)|failed\s+(?:to\s+(?:run|boot|launch|load|play)|testing|tests?)|crashes?\s+(?:before|at|on)\s+(?:the\s+)?(?:boot|launch|startup|title screen)|(?:only|just)\s+(?:boots?|launches?|reaches?\s+(?:the\s+)?(?:menus?|title screen)))\b/i;
const RELEASE_COMPATIBILITY=/\b(?:Proton|Wine|emulat(?:or|ion)|compatibility[ -](?:only|layer))\b/i;
const PLAYABLE_RELEASE_EVIDENCE=/\b(?:playable|successfully\s+tested|(?:fully|thoroughly|extensively)\s+tested|(?:confirmed|verified|demonstrated)\s+to\s+(?:run|work|play)|(?:runs?|works?)\s+(?:well|smoothly|natively|at\s+\d)|(?:gameplay|in[ -]game)\b[^.!?;]{0,80}?\btested|tested\b[^.!?;]{0,100}?\b(?:gameplay|in[ -]game|\d{3,4}p|\d+(?:\.\d+)?\s*FPS))\b/i;
// Compatibility caveats describe actual dependencies, not native releases
// explicitly stating they run without an emulator, Proton or Wine. Check
// each mention so an unrelated negation never hides a real dependency.
function releaseUsesCompatibility(text){
  return [...text.matchAll(new RegExp(RELEASE_COMPATIBILITY.source,'gi'))].some(match=>{
    const before=text.slice(0,match.index),after=text.slice(match.index+match[0].length);
    // Negation applies to coordinated requirements too: "without requiring
    // a PC or emulator", "without Wine, Proton or an emulator". Strip only
    // directly coordinated dependency nouns; don't cross a positive clause
    // such as "without Wine but relies on Proton".
    const scopedBefore=before.replace(/(?:\b(?:(?:a|an|the)\s+)?(?:PCs?|computers?|emulators?|emulation|Proton|Wine|compatibility[ -]layers?)\s*(?:,\s*(?:(?:and|or|nor)\s+)?|\s+(?:and|or|nor)\s+))+(?:(?:a|an|the)\s+)?$/i,'');
    const negated=/\b(?:without\s+(?:(?:requiring|needing|using|relying\s+on|the\s+need\s+for)\s+)?|(?:does\s+not|do\s+not|doesn['’]t|don['’]t)\s+(?:require|need|use)\s+|no\s+(?:need\s+for\s+)?)((?:(?:a|an|the|traditional|conventional|external|separate|additional|original|Nintendo|Switch|PlayStation|PS[1-5]|Xbox|360|Windows|Linux|PC)\s+)*)$/i.test(scopedBefore)
      ||/^\s+(?:(?:is|are)\s+)?(?:not\s+(?:required|needed|used|necessary)|unnecessary)\b/i.test(after);
    return !negated;
  });
}
const WSL_MENTION=/\b(?:WSL(?:\s*2)?|Windows Subsystem for Linux)\b/i;
const WSL_LIMITED_TEST=/\b(?:(?:only|exclusively)\s+(?:been\s+)?(?:tested|verified|run|played)|(?:tested|verified|run|played)\s+(?:only|exclusively))\s+(?:through|via|on|in|under|using|with)\s+(?:WSL(?:\s*2)?|Windows Subsystem for Linux)\b|\b(?:tested|verified|run|played)\s+(?:through|via|on|in|under|using|with)\s+(?:WSL(?:\s*2)?|Windows Subsystem for Linux)\s+only\b|\btesting\s+(?:has\s+been\s+|is\s+|was\s+)?limited\s+to\s+(?:WSL(?:\s*2)?|Windows Subsystem for Linux)\b/i;
function releaseBuildCaveats(lines){
  const developerUntested=/^(?:(?:not|never)\s+(?:yet\s+|been\s+)*(?:tested|verified)|untested|unverified)\s+by\s+(?:the\s+)?developers?\s*$/i;
  return lines.filter(line=>!/^#|https?:\/\//i.test(line))
    .flatMap(line=>line.split(/[.!?;](?:\s+|$)|,\s*(?:while|whereas|but)\s+(?=(?:native\s+)?(?:Linux|Windows|Android|macOS|iOS|PS[1-5]|PlayStation|Xbox|Nintendo|Steam Deck)\b)/i))
    .map(clause=>clause.replace(/^[^\p{L}\p{N}]+/u,'').trim())
    .flatMap(clause=>{
      if(/^(?:native\s+)?Linux\b/i.test(clause)&&WSL_LIMITED_TEST.test(clause))
        return [{subject:'Linux',developerUntested:false}];
      const match=clause.match(/^(.{1,110}?)\s+(?:native\s+)?(?:builds?|releases?|versions?|ports?)\s+(?:(?:have|has|had|is|are|was|were|remain|remains|will be)\s+)?(.+)$/i);
      if(!match||!RELEASE_NOT_CONFIRMED.test(match[2])&&!releaseUsesCompatibility(match[2]))return [];
      return [{subject:match[1],developerUntested:developerUntested.test(match[2].trim())}];
    });
}
// A native console build listed as experimental can be suggested for review
// when the text also identifies current support or downloadable availability.
// Bare experimental targets and explicitly untested or incompatible builds
// remain unchecked; the administrator still confirms actual playability.
function consoleReleaseClaims(label,lines){
  return lines.filter(line=>!/^#|https?:\/\//i.test(line))
    .flatMap(line=>line.split(/[.!?;](?:\s+|$)/)).map(line=>line.trim()).filter(Boolean)
    .filter(clause=>consoleMentions(clause).some(m=>m.label===label));
}
function consoleReleaseContradiction(clause,allowDeveloperUntested=false){
  return futureTarget.test(clause)||RELEASE_COMPATIBILITY.test(clause)||
    /\b(?:no longer\s+(?:available|supported)|cancelled|canceled|unreleased)\b/i.test(clause)||
    (RELEASE_NOT_CONFIRMED.test(clause)&&!(allowDeveloperUntested&&releaseBuildCaveats([clause]).some(w=>w.developerUntested)))||
    /\b(?:no|not|never|without|rather than|instead of)\s+(?:\w+\s+){0,6}(?:support|builds?|ports?|releases?|kits?)\b/i.test(clause);
}
function availableExperimentalConsole(label,row,lines,nativeList){
  if(!nativeList||!consoleLabels.has(label)||consoleReleaseContradiction(row))return false;
  const clauses=consoleReleaseClaims(label,lines);
  // Clear platform-specific negative evidence overrides availability claims.
  if(clauses.some(clause=>consoleReleaseContradiction(clause)))return false;
  return [row,...clauses].some(clause=>consoleMentions(clause).some(m=>{
    if(m.label!==label)return false;
    const before=clause.slice(0,m.index),after=clause.slice(m.index+m.length);
    // "Experimental native PS5 homebrew support" or "brings ... experimentally
    // to PS5" corroborates an explicitly listed experimental native release.
    // "PS5 controller support", stray console names and version numbers do not.
    return (/\b(?:experimental|native)\s+(?:(?:experimental|native|homebrew)\s+)*$/i.test(before)&&
      /^\s+(?:homebrew\s+)?(?:support|builds?|ports?|releases?|kits?)\b/i.test(after))||
      (/\b(?:brings?|bringing|ports?|ported|rebuilds?|runs?|available)\b/i.test(before)&&
       /\b(?:experimentally|natively|available)\s+(?:to|on|for)\s*$/i.test(before))||
      /^\s+(?:(?:experimental|native|homebrew)\s+)*(?:(?:ports?|builds?|releases?|kits?)\s+)?(?:(?:is|are|has been|have been)\s+)?(?:now\s+)?(?:available|downloadable|published|released)\b/i.test(after)||
      (/\b(?:downloadable|available\s+for\s+download|published\s+(?:build|release|kit)|released\s+(?:build|kit))\b/i.test(clause)&&
       consoleMentions(clause).every(other=>other.label===label));
  }));
}
function testedExperimentalRelease(label,re,row,lines,nativeList){
  if(RELEASE_NOT_CONFIRMED.test(row)||RELEASE_COMPATIBILITY.test(row))return false;
  const clauses=lines.filter(line=>!/^#|https?:\/\//i.test(line))
    .flatMap(line=>line.split(/[.!?;](?:\s+|$)/)).map(line=>line.trim()).filter(Boolean);
  const mentions=(name,pattern,clause)=>consoleLabels.has(name)?consoleMentions(clause).some(m=>m.label===name):pattern.test(clause);
  const direct=clause=>mentions(label,re,clause);
  // A contradictory direct platform claim takes precedence over a related
  // hardware test. A different Steam Deck model remaining untested is fine.
  if(clauses.some(clause=>direct(clause)&&RELEASE_NOT_CONFIRMED.test(clause)))return false;
  const deck=/\b(?:Steam Deck|SteamOS)\b/i;
  // A Deck test can support Linux only if Linux is explicitly listed as
  // native. Never use a Proton/Wine or emulator compatibility test.
  const deckEvidence=label==='Linux'&&nativeList&&!clauses.some(clause=>RELEASE_COMPATIBILITY.test(clause)&&(deck.test(clause)||direct(clause)||/\b(?:Proton|Wine)\b/i.test(clause)));
  return clauses.some(clause=>{
    if(!(direct(clause)||(deckEvidence&&deck.test(clause)))||RELEASE_NOT_CONFIRMED.test(clause)||RELEASE_COMPATIBILITY.test(clause)||!PLAYABLE_RELEASE_EVIDENCE.test(clause))return false;
    // Do not attribute a test of another platform to an experimental one.
    // Generic PC test descriptions are desktop evidence, not proof of a
    // working native mobile/console build.
    if(!['Windows','Linux','macOS'].includes(label)&&/\b(?:tested|verified|played|run|runs|running)\b[^.!?;]{0,40}\b(?:on|via|through|using|under)\s+(?:(?:a|the|desktop)\s+)*PCs?\b/i.test(clause))return false;
    return !RELEASE.some(([other,pattern])=>other!==label&&mentions(other,pattern,clause));
  });
}
export const releaseId = label => label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const titleCase = text => text.replace(/\p{L}[\p{L}\p{M}'’]*/gu, (w,index) => {
  if(/^(PC|HD|VR|DX|RPG|SD|SDL|NES|SNES|DS|GTA|FIFA|UEFA|WWF|WWE|PSP|PS|II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV|XX)$/i.test(w))return w.toUpperCase();
  if(index>0&&!/[:—–]\s*$/.test(text.slice(0,index))&&/^(?:a|an|the|of|and|in|on|for|to|with)$/i.test(w))return w.toLowerCase();
  if(w!==w.toUpperCase()&&w!==w.toLowerCase())return w; // already mixed-case
  return w[0].toUpperCase()+w.slice(1).toLowerCase();
});
function recoverTitle(original,context){
  const escaped=original.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const matches=context.match(new RegExp('(?<![\\p{L}\\p{N}])'+escaped+'(?![\\p{L}\\p{N}])','giu'))||[];
  return matches.find(t=>t!==t.toUpperCase()&&t!==t.toLowerCase()&&/^[\p{Lu}\d]/u.test(t))||titleCase(original);
}
function formatTitle(original,detail,intro,category,platform,release,projectType,consoleDestinations=[],titleContext=''){
  if(!original)return '';
  const title=recoverTitle(original,detail+' '+intro+(category==='console-ports'?' '+titleContext:''));
  const primary=projectType||detail.split(/\b(?:v?\d+\.\d+|brings|adds|introduces|delivers|released)\b/i)[0];
  const shortType=affirmativeMatch(projectTypePrefix(primary),shortDecompType)?.[1]?.toLowerCase();
  // A brand name ending in Recomp does not trump an explicit port
  // description (e.g. the dynamic Overcooked Recomp PC port).
  const shortTypeNamesGame=!affirmativeMatch(intro,/\b(?:port of|PC port|Windows port|Linux port|emulation wrapper|emulator wrapper)\b/i);
  const systems=new Set(release.map(p=>p.label));
  const consoles=[...new Set([...release.filter(p=>consoleLabels.has(p.label)).map(p=>p.label),...consoleDestinations])].filter(label=>label!==consoleIdentity(platform));
  let suffix='';
  if(category==='android-ports')suffix='for Android';
  else if(category==='browser-based')suffix='in Browser';
  else if(category==='vr-ports')suffix='VR';
  else if(category==='mods')suffix='Mod';
  else if(category==='texture-packs')suffix='Texture Pack';
  else if(category==='english-translation-patches')suffix=platform?' - '+platform:'English Translation Patch';
  else if(category==='decompilations-recompilations'||category==='in-the-works'||category==='console-to-pc-port'||category==='console-ports'){
    if(category==='console-ports'){
      // Name confirmed/available console releases or the explicitly targeted console.
      // Planned secondary ports and incidental platform mentions are excluded.
      const names=consoles.length>1?consoles.slice(0,-1).join(', ')+' and '+consoles[consoles.length-1]:consoles[0];
      suffix=names?names+' Port':'Console Port';
    }
    else if((shortType==='recomp'&&shortTypeNamesGame)||affirmativeMatch(primary,/\brecompil(?:ation|ed)\b/i)||(!/\bport\b/i.test(primary)&&affirmativeMatch(intro,/\bstatic recompilation\b/i)))suffix='Recompilation';
    else if(((shortType==='decomp'&&shortTypeNamesGame)||affirmativeMatch(primary,/\bdecompilation\b/i))&&!(/\bport\b/i.test(primary)))suffix='Decompilation';
    else if(category==='in-the-works'&&affirmativeMatch(intro,/\bdecompil(?:ation|ed)\b/i)&&!release.length)suffix='Decompilation';
    else if(systems.has('Windows')||/\bPC port\b/i.test(primary))suffix='PC Port';
    else if(systems.has('Linux'))suffix='Linux Port';
    else if(category==='decompilations-recompilations'||category==='console-to-pc-port'||category==='console-ports')suffix='Port';
  }
  if(!suffix||normalizedTitle(title).endsWith(normalizedTitle(suffix)))return title;
  return title+(suffix.startsWith(' - ')?suffix:' '+suffix);
}
export function parsePost(text, url, catalogueOptions={}) {
  const id = postId(url);
  if (String(url||'').trim() && !id) throw Error('If supplied, use a post link from @TheEmporium83.');
  const source=id?sourceURL(id):'';
  const raw = String(text||'').trim();
  if (!raw || raw.length>24000) throw Error('Paste a complete post (maximum 24,000 characters).');
  const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const headline=lines[0].replace(/^[^\p{L}\p{N}]+/u,'');
  const parts=headline.split(/\s+[—–]\s+/);
  const original=parts[0], detail=parts.slice(1).join(' — ');
  const intro=lines.slice(1).find(x=>/^(?:Developed|Created|Built|Originally|A native)/i.test(x))||lines[1]||'';
  // Keep the original file requirement for title casing; source platform
  // detection below also recognises natural requirement statements anywhere.
  const requirement=lines.find(x=>/^(?:💿|Requires)/u.test(x))||'';
  const fields=readGameDetails(lines),detailWarnings=[];
  const explicit=(field,kind,fallback)=>{
    if(!Object.hasOwn(fields,field))return fallback;
    const matched=resolveDetail(fields[field],kind,catalogueOptions[kind]);
    if(!matched&&!(field==='secondary genre'&&/^(?:none|not applicable|n\/a)$/i.test(fields[field].trim())))detailWarnings.push(field);
    return matched;
  };
  const naturalPlatform=naturalSourcePlatform(intro,catalogueOptions.platform);
  const sourceConsole=consoleSource(intro,catalogueOptions.platform);
  const sourceCandidates=sourceCandidatesFromHeadlineAndFiles(detail,lines);
  const sourcePlatform=naturalPlatform??sourceConsole??sourceFromHeadlineAndFiles(sourceCandidates,catalogueOptions.platform);
  if(!Object.hasOwn(fields,'original platform')&&sourcePlatform==='')detailWarnings.push('conflicting original platform descriptions');
  const platform=explicit('original platform','platform',sourcePlatform??(ORIGINAL.find(([,r])=>r.test(intro))?.[0]||''));
  const originalConsole=consoleIdentity(platform);
  // Frame-rate claims such as 120 FPS are not first-person shooter genres.
  const genreContext=(intro+' '+detail).replace(/\b\d+(?:[.,]\d+)?\s*FPS\b/gi,'');
  const genres=GENRES.filter(([g,r])=>r.test(genreContext)&&
    (!['top-down-shooter','run-and-gun','rail-shooter','party-game'].includes(g)||resolveDetail(g,'genre',catalogueOptions.genre))&&
    (g!=='rail-shooter'||affirmativeMatch(genreContext,RAIL_SHOOTER))&&
    (g!=='party-game'||affirmativeMatch(genreContext,PARTY_GAME))&&
    (g!=='run-and-gun'||!TOP_DOWN_SHOOTER.test(genreContext))).map(([g])=>g==='party-game'?resolveDetail(g,'genre',catalogueOptions.genre):g);
  const sections=new Map(lines.map((line,i)=>[i,platformListHeading(line)]).filter(([,heading])=>heading));
  const hasNativeList=[...sections.values()].some(heading=>heading.native);
  for(let i=0;i<lines.length-1;i++){
    const heading=lines[i].replace(/^[^\p{L}\p{N}]+/u,'');
    if(sections.has(i)||!/:$/.test(heading)||!(/\b(?:platforms?|native (?:builds?|releases?))\b/i.test(heading))||
       /\b(?:planned|future|upcoming|unsupported|not|unavailable|experimental|compatibility|original|source platform|target platforms?)\b/i.test(heading))continue;
    const next=lines[i+1].replace(/^[^\p{L}\p{N}]+/u,'');
    if(platformListRow(lines[i+1])&&RELEASE.some(([,re])=>new RegExp('^(?:'+re.source+')','i').test(next)))
      detailWarnings.push('unrecognised platform-list heading: '+heading.replace(/:$/,''));
  }
  const projectDescription=[fields['project type'],detail,intro].filter(Boolean).join(' ');
  const emulatorBased=usesEmulator(projectDescription);
  const engineImplementation=Boolean(affirmativeMatch(projectDescription,ENGINE_REIMPLEMENTATION));
  const releaseDescription=lines.filter(line=>!/^#|https?:\/\//i.test(line)).join('\n');
  // A project may offer both a processor-core public build and a separate
  // static recompilation requiring compilation. Its category is determined
  // by the game project; a generic public platform list does not prove a
  // downloadable native recompilation for that platform.
  const publicCoreClaim=/\b(?:public|prebuilt|downloadable|distributed|released)\s+(?:download|build|release|version|binary)s?\b[^.!?\n]{0,50}\b(?:uses?|utili[sz](?:es?|ing)|runs? (?:through|via)|is based on)\b[^.!?\n]{0,50}\b(?:processor|CPU|emulation) core\b/i.exec(releaseDescription);
  const mixedSourceRecompilation=Boolean(publicCoreClaim&&!/\b(?:without|no longer|not|doesn['’]t)\b/i.test(publicCoreClaim[0]))&&
    /\b(?:native\s+)?(?:static\s+|dynamic\s+)?recompilation(?:\s+(?:build|version))?\s+(?:can|must|needs to|has to)\s+be\s+(?:built|compiled)\s+from\s+source\b/i.test(releaseDescription);
  if(mixedSourceRecompilation)detailWarnings.push('public build uses a processor core; separate native recompilation requires building from source');
  const nativeEvidence=!emulatorBased&&(hasNativeList||engineImplementation||Boolean(affirmativeMatch(projectDescription,decompType)||reconstructionEvidence(projectDescription)||affirmativeMatch(projectDescription,NATIVE_PORT)));
  const sourceBuildRequired=lines.some(line=>/^[^\p{L}\p{N}]*(?:(?:building|compiling) from source|a source build|source builds?|source compilation) (?:(?:is|are) )?(?:currently )?(?:required|necessary)\b/i.test(line));
  const releaseRows=new Map(),explicitNativeDownloadRows=new Set();
  const standaloneStatuses=new Map(lines.slice(1).map(line=>[line,standaloneReleaseStatus(line)]).filter(([,label])=>label));
  for(const [index,heading] of sections)for(let i=index+1;i<lines.length;i++){
    if(sections.has(i)||(!platformListRow(lines[i])&&!standaloneStatuses.has(lines[i])))break;
    const sourceBuild=heading.sourceBuild||sourceBuildRequired;
    // The same listed row can occur in two sections. Prefer explicit
    // release evidence over source-build support, without double counting.
    releaseRows.set(lines[i],(releaseRows.get(lines[i])??true)&&sourceBuild);
  }
  // Accept explicit platform-specific release statements beyond the list.
  // Such a statement is distinct evidence from the source build heading.
  for(const row of standaloneStatuses.keys()){
    releaseRows.set(row,false);
    if(/\bnativ(?:e|ely)\b/i.test(row)&&/\b(?:downloadable|for download|APK\s+available|published|released)\b/i.test(row))explicitNativeDownloadRows.add(row);
  }
  const releaseLines=[...releaseRows.keys()];
  const uncertain=[],hostPlatforms=[],testedExperimental=[],availableUntested=[],experimentalConsoleBuilds=[],sourceBuildTargets=[];
  const caveats=releaseBuildCaveats(lines.filter(line=>!releaseLines.includes(line)));
  const release_platforms=[];
  const releaseConsoles=new Map(releaseLines.map(row=>[row,new Set(consoleMentions(row).map(m=>m.label))]));
  for(const [label,re] of RELEASE){
    const rows=releaseLines.filter(s=>standaloneStatuses.has(s)?standaloneStatuses.get(s)===label:consoleLabels.has(label)?releaseConsoles.get(s).has(label):re.test(s));
    const row=(mixedSourceRecompilation&&rows.find(s=>explicitNativeDownloadRows.has(s)))||rows.find(s=>!releaseRows.get(s))||rows[0];
    if(!row)continue;
    const sourceBuild=releaseRows.get(row);
    // A build-from-source annotation is expected in an explicitly supported
    // source-build section. A bare source-only row remains insufficient.
    const status=sourceBuild?row.replace(/\bbuild(?:ing)? from source(?: required)?\b/gi,''):row;
    if(/\b(?:planned|coming soon|unsupported|not available|proton|wine|source.only|build from source)\b/i.test(status))continue;
    const experimental=/\bexperimental\b/i.test(status);
    const wslReview=label==='Linux'&&WSL_MENTION.test(status);
    const needsReview=RELEASE_NOT_CONFIRMED.test(status)||experimental||wslReview;
    if(emulatorBased){
      if(!needsReview)hostPlatforms.push(label);
      continue;
    }
    if(/\b(?:emulator|emulation|compatibility.only)\b/i.test(row))continue;
    const warnings=caveats.filter(({subject})=>consoleLabels.has(label)?consoleMentions(subject).some(m=>m.label===label):re.test(subject));
    if(mixedSourceRecompilation&&!sourceBuild&&!explicitNativeDownloadRows.has(row)){
      uncertain.push(label);
      continue;
    }
    if(sourceBuild){
      // A clearly supported native build-from-source target can justify
      // an Android category card for review. Do not claim it is a
      // downloadable/playable release or override negative build status.
      uncertain.push(label);
      const directNegative=lines.some(line=>{
        const clause=line.replace(/^[^\p{L}\p{N}]+/u,'');
        const prefix=new RegExp('^(?:'+re.source+')\\b(?:\\s+(?:native\\s+)?(?:support|builds?|ports?|releases?|versions?))?\\s+(?:(?:is|are|remains?|will be)\\s+)?','i').exec(clause);
        if(!prefix)return false;
        const rest=clause.slice(prefix[0].length);
        return /^(?:planned|coming soon|unsupported|not (?:yet )?(?:supported|available|playable)|unavailable|unplayable|requires? (?:an? )?emulator|works? (?:through|via) (?:an? )?emulator)\b/i.test(rest);
      });
      if(nativeEvidence&&!needsReview&&!directNegative&&warnings.every(w=>w.developerUntested))
        sourceBuildTargets.push(label);
      continue;
    }
    if(warnings.length){
      uncertain.push(label);
      // A clearly listed native build may be downloadable even when its
      // developer has not tested it. That is a category candidate, not
      // a confirmed playable native release. Contradictions take priority.
      if(hasNativeList&&!needsReview&&!RELEASE_COMPATIBILITY.test(row)&&warnings.every(w=>w.developerUntested))
        availableUntested.push(label);
      continue;
    }
    // The same evidence already used to prepare a console category card
    // also merits ticking the corresponding native release for review.
    // Never infer a release from the original/source console, bare mention,
    // a controller, a planned build, or an explicitly untested build.
    const consoleExperimental=experimental&&consoleLabels.has(label);
    const contradictoryConsole=consoleExperimental&&consoleReleaseClaims(label,lines).some(clause=>consoleReleaseContradiction(clause));
    const tested=experimental&&!contradictoryConsole&&testedExperimentalRelease(label,re,row,lines,hasNativeList);
    const availableConsole=consoleExperimental&&!tested&&!contradictoryConsole&&label!==originalConsole&&
      availableExperimentalConsole(label,row,lines.filter(line=>!releaseLines.includes(line)),hasNativeList);
    if(!nativeEvidence||wslReview||RELEASE_NOT_CONFIRMED.test(row)||(experimental&&!tested&&!availableConsole)) {
      uncertain.push(label);
      continue;
    }
    if(tested)testedExperimental.push(label);
    else if(availableConsole)experimentalConsoleBuilds.push(label);
    release_platforms.push({id:releaseId(label),label,classification:label==='Browser'?'hosted':'downloadable',verification:'manual',evidence_url:source});
  }
  const knownSource=Boolean(platform||sourceCandidates.length||sourcePlatform==='');
  let category=explicit('category','category',inferCategory(original,fields['project type']||detail,intro,raw,release_platforms,hostPlatforms,knownSource));
  // The retired slug is only an internal inference signal; never publish it.
  if(category==='console-to-pc-port')category='decompilations-recompilations';
  const categoryChoices=(catalogueOptions.category??detailDefaults.category).filter(o=>(typeof o==='string'?o:o.value)!=='console-to-pc-port');
  const additionalCategories=[];
  const targets=new Set(release_platforms.map(r=>r.label));
  const implementationProject=category==='open-source'&&engineImplementation;
  // Explicitly developer-untested builds may merit category entries,
  // but remain unchecked as release platforms.
  const androidAvailable=targets.has('Android')||availableUntested.includes('Android')||sourceBuildTargets.includes('Android');
  const typedPort=['decompilations-recompilations','console-ports','in-the-works'].includes(category);
  const portProject=/\b(?:port(?:s|ed|ing)?|recompil(?:ation|ed)|decompil(?:ation|ed))\b/i.test(projectDescription)
    ||(typedPort&&Boolean(affirmativeMatch(projectTypePrefix(fields['project type']||detail),shortDecompType)||reconstructionEvidence(projectDescription)||nativeEvidence&&affirmativeMatch(projectDescription,NATIVE_PORT)));
  const originalKey=collectionKey(platform);
  // A single-valued original-platform field may need review when the
  // project supports multiple source versions. Independent target choices
  // still work. Do not infer an Android port if Android may be a source.
  const androidSource=originalKey==='android'||(!platform&&(
    sourceCandidates.includes('Android')||/\bAndroid\b/i.test(fields['original platform']||'')||
    /\b(?:originally (?:released|launched|published) (?:on|for)|the original|(?:recompilation|port|rewrite|remaster|reimplementation) of|based on|from)\s+(?:(?:the|an?|original|\d{4})\s+)*Android(?:\s+(?:game|release|version|edition|copy|build|port|ROM|RPG|JRPG)\b|\s*[,.;]|$)/i.test(intro)));

  const sameOriginal=label=>collectionKey(label)===originalKey||Boolean(originalConsole&&originalConsole===label);
  const playableConsoleTargets=release_platforms.filter(r=>consoleLabels.has(r.label)&&!sameOriginal(r.label)).map(r=>r.label);
  const reviewConsoleTargets=[...new Set([...experimentalConsoleBuilds,...availableUntested])].filter(label=>consoleLabels.has(label)&&!sameOriginal(label)&&
    !consoleReleaseClaims(label,lines).some(clause=>consoleReleaseContradiction(clause,availableUntested.includes(label))));
  const consoleCategoryTargets=[...new Set([...playableConsoleTargets,...reviewConsoleTargets])];
  const consoleTarget=Boolean(platform&&consoleCategoryTargets.length);
  const namedTargets=namedConsoleTargets(detail,intro,lines,originalConsole);
  const destinationConsoles=[...new Set([...consoleCategoryTargets,...namedTargets])];
  // A console destination is a platform classification, not a technology.
  // A console-only cross-console port belongs in Console To Console Ports
  // even when static recompilation is how it was built. A multi-platform
  // project retains separate Decompilation and console entries for review.
  const consoleCategory=resolveDetail('console-ports','category',categoryChoices);
  const nonConsoleRelease=release_platforms.some(r=>!consoleLabels.has(r.label))||hostPlatforms.some(label=>!consoleLabels.has(label))||sourceBuildTargets.some(label=>!consoleLabels.has(label));
  const desktopHeadline=/\b(?:PC|Windows|Linux|macOS)\s+(?:(?:native|static)\s+)*(?:port|recompilation|source[\s\u2010-\u2015-]+(?:level|code)\s+reconstruction)\b/i.test(detail)
    ||/\b(?:to|for|onto|targeting)\s+(?:modern\s+)?(?:PCs?\b(?! Engine)|Windows\b|Linux\b|macOS\b)/i.test(detail+' '+intro);
  const otherDeclaredTarget=lines.some(line=>/^[^\p{L}\p{N}]*(?:target (?:platforms?|consoles?)|destination (?:platforms?|consoles?))\s*:/iu.test(line)&&/\b(?:Windows|PC(?! Engine)|Linux|macOS|Android|iOS|Browser|Meta Quest)\b/i.test(line));
  const consoleOnly=portProject&&originalConsole&&destinationConsoles.length&&!nonConsoleRelease&&!desktopHeadline&&!otherDeclaredTarget;
  const portClassification=['decompilations-recompilations','console-to-pc-port','console-ports','in-the-works'].includes(category)||(!category&&!Object.hasOwn(fields,'category'));
  if(consoleCategory&&consoleOnly&&portClassification)category=consoleCategory;
  // Android-only native ports belong in Android Ports regardless of whether
  // recompilation or decompilation is the method. Use actual current release
  // evidence, not the original system, historical PC versions or future plans.
  // Distinct available desktop/console/other builds preserve multi-category
  // imports; engine reimplementations, mods and fan games keep their own type.
  const androidCategory=resolveDetail('android-ports','category',categoryChoices);
  const androidOnly=portProject&&nativeEvidence&&androidAvailable&&!androidSource&&
    [...targets,...availableUntested,...sourceBuildTargets,...hostPlatforms].every(label=>label==='Android');
  if(androidCategory&&androidOnly&&portClassification)category=androidCategory;
  const titleConsoleTargets=category===consoleCategory?destinationConsoles:consoleCategoryTargets;
  const addCategory=value=>{
    if(value&&value!==category&&!additionalCategories.includes(value))additionalCategories.push(value);
  };
  const noExtras=/^(?:none|not applicable|n\/a)\.?$/i.test(String(fields['additional categories']||'').trim());
  if(Object.hasOwn(fields,'additional categories')&&!noExtras){
    const list=fields['additional categories'].split(/[;,]/).map(s=>s.trim()).filter(Boolean);
    if(!list.length)detailWarnings.push('additional categories');
    for(const label of list){
      const matched=resolveDetail(label,'category',categoryChoices);
      if(!matched){detailWarnings.push('additional categories: '+label);continue;}
      // Do not automatically tick a contradictory platform classification.
      // Users can still select any category after checking the project.
      if(((consoleOnly&&category===consoleCategory)||(androidOnly&&category===androidCategory))&&matched==='decompilations-recompilations')continue;
      if((matched==='android-ports'&&(!androidAvailable||androidSource))||
         (matched==='browser-based'&&!targets.has('Browser'))||
         (matched==='console-ports'&&!consoleTarget)){
        if(matched!==category)detailWarnings.push('verify playable release for '+label);
        continue;
      }
      addCategory(matched);
    }
  }
  // Verified native targets and clearly available reviewable builds merit
  // separate platform listings, not compatibility claims or future plans.
  // Non-platform categories must be explicitly classified or hand-selected;
  // an open-source licence/mod support alone does not make a new category.
  if(!noExtras){
    if((portProject&&(platform||typedPort&&nativeEvidence)||implementationProject)&&!androidSource&&androidAvailable)
      addCategory(resolveDetail('android-ports','category',categoryChoices));
    if((platform||implementationProject)&&originalKey!=='browser'&&targets.has('Browser'))
      addCategory(resolveDetail('browser-based','category',categoryChoices));
    if((platform||implementationProject)&&originalKey!=='meta quest'&&targets.has('Meta Quest'))
      addCategory(resolveDetail('vr-ports','category',categoryChoices));
    if((portProject||implementationProject)&&consoleTarget)addCategory(resolveDetail('console-ports','category',categoryChoices));
  }
  const naturalGenres=naturalGameGenres(intro,catalogueOptions.genre);
  if(!Object.hasOwn(fields,'genre')&&naturalGenres?.conflicting)detailWarnings.push('conflicting genre descriptions');
  const genre1=explicit('genre','genre',naturalGenres?naturalGenres.genre1:genres[0]||'');
  const second=explicit('secondary genre','genre',Object.hasOwn(fields,'genre')?'':naturalGenres?naturalGenres.genre2: ['run-and-gun','top-down-shooter','rail-shooter','party-game','party-games'].includes(genre1)?'':genres[1]||'');
  const genre2=second===genre1?'':second;
  const title=parts.length>1?formatTitle(original,detail,intro,category,platform,release_platforms,fields['project type'],titleConsoleTargets,requirement):'';
  const categoryTitles=Object.fromEntries(categoryChoices.map(o=>typeof o==='string'?o:o.value).filter(Boolean).map(c=>[c,parts.length>1?formatTitle(original,detail,intro,c,platform,release_platforms,fields['project type'],titleConsoleTargets,requirement):'']));
  const links=extractPostLinks(lines);
  return {title,originalTitle:parts.length>1?original:'',category,additionalCategories,categoryTitles,platform,genre1,genre2,detailWarnings,...links,release_platforms,uncertain,testedExperimental,experimentalConsoleBuilds,availableUntested,sourceBuildTargets,reviewConsoleTargets,hostPlatforms,emulatorBased,mixedSourceRecompilation,
    notes:raw.split(/\n(?:🌐|#)/u)[0].trim().slice(0,12000),source_x_post:source,source_import:'x-text'};
}

// Platform metadata belongs exclusively to Decompilations & Recompilations.
// Series are names, not collections or slugs. Reuse the Manager's canonical
// choices, filling any gaps with the fresh catalogue and outstanding drafts.
export const seriesNameKey=name=>String(name||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
export function importSeriesChoices(managerNames=[],published=[],drafts=[]){
  const names=new Map();
  for(const name of [...managerNames,...published.map(g=>g.series),...drafts.map(g=>g.series)]){
    if(typeof name!=='string')continue;
    const value=name.trim(),key=seriesNameKey(value);
    if(key&&!names.has(key))names.set(key,value);
  }
  return [...names.values()].sort((a,b)=>a.localeCompare(b,'en',{numeric:true,sensitivity:'base'}));
}
export function searchImportSeries(choices,query){
  const wanted=seriesNameKey(query);
  const rank=name=>{const key=seriesNameKey(name);return key===wanted?0:key.startsWith(wanted)?1:2;};
  return choices.filter(name=>seriesNameKey(name).includes(wanted)).sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'en',{numeric:true,sensitivity:'base'}));
}

// Auto-series inference uses existing catalogue facts only. Normalize
// punctuation and known import suffixes, retaining game numbers/subtitles.
const seriesLabelKey=name=>collectionKey(String(name||'').replace(/[\u200B-\u200D\uFEFF]/g,'')).replace(/^the /,'');
function seriesGameKey(title){
  const value=String(title||'').trim().replace(/[\u200B-\u200D\uFEFF]/g,'');
  const suffix=/\s+(?:(?:PC|Windows|Linux|macOS|Android|iOS|Console|Nintendo Switch(?: 2)?|PS Vita|PSP|PlayStation [1-5]|Xbox(?: 360| One| Series X\|S)?|Nintendo 64|GameCube|Wii(?: U)?|Sega Saturn|Sega Dreamcast)\s+)?(?:Port|Recompilation|Decompilation|Recompiled|for Android|in Browser|VR|Mod|Texture Pack)(?:\s+\d+)?$/i;
  let base=value;
  while(suffix.test(base))base=base.replace(suffix,'');
  return seriesLabelKey(base);
}
const beginsSeries=(title,prefix)=>title===prefix||title.startsWith(prefix+' ');
const meaningfulSeriesWords=key=>key.split(' ').filter(word=>!['the','of','and','for','a','an','in','on','to','vs','versus'].includes(word)&&!/^\d+$/.test(word)&&!/^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv)$/.test(word));
export function suggestImportSeries(originalTitle,choices,published=[],drafts=[]){
  const title=seriesGameKey(originalTitle);
  const none={selected:'',matches:[],reason:''};
  if(!title)return none;
  const canonical=new Map(choices.filter(name=>typeof name==='string'&&name.trim()).map(name=>[seriesNameKey(name),name]));
  const labels=[...canonical.values()].map(name=>({name,key:seriesLabelKey(name)})).filter(item=>item.key);
  const records=new Map(),unkeyed=[];
  for(const record of [...published,...drafts]){
    if(!record)continue;
    const id=Number(record.id);
    if(Number.isSafeInteger(id)&&id>0)records.set(id,{...records.get(id),...record});
    else unkeyed.push(record);
  }
  const members=[...records.values(),...unkeyed].filter(g=>!g.hidden&&typeof g.title==='string'&&typeof g.series==='string')
    .map(g=>({title:seriesGameKey(g.title),series:canonical.get(seriesNameKey(g.series))})).filter(g=>g.title&&g.series);
  const result=(names,reason)=>{const matches=[...new Set(names)].sort((a,b)=>a.localeCompare(b,'en',{sensitivity:'base'}));return {selected:matches.length===1?matches[0]:'',matches,reason:matches.length===1?reason:'ambiguous'};};
  // A known game with a deliberate catalogue assignment is more reliable
  // than the spelling of a franchise name (e.g. Mario Kart -> Super Mario).
  const exact=members.filter(g=>g.title===title).map(g=>g.series);
  if(exact.length)return result(exact,'existing game');
  const exactName=labels.filter(item=>item.key===title).map(item=>item.name);
  if(exactName.length)return result(exactName,'series name');
  const words=title.split(' ');
  // Longest whole-word family first. A specific subseries wins over a
  // broader franchise, but conflicting catalogue assignments are not voted
  // away. Do not select solely on a substring or an incidental post mention.
  for(let n=words.length-1;n>=1;n--){
    const prefix=words.slice(0,n).join(' ');
    const named=labels.filter(item=>item.key===prefix).map(item=>item.name);
    const support=members.filter(g=>beginsSeries(g.title,prefix));
    if(!support.length)continue;
    const names=[...new Set(support.map(g=>g.series))];
    const distinctGames=new Set(support.map(g=>g.title)).size;
    const meaningful=meaningfulSeriesWords(prefix);
    const numbered=/^(?:\d+[a-z]?|i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi|xvii|xviii|xix|xx)(?: |$)/i.test(words.slice(n).join(' '));
    // A named family needs corroboration. A single record is sufficient
    // for a multiword series or clearly numbered sequel; single generic
    // words otherwise need at least two distinct catalogue members.
    if(named.length&&(meaningful.length>=2||numbered||distinctGames>=2)){
      const candidates=[...new Set([...named,...names])];
      // A deliberately named subseries, with at least one assigned game,
      // beats its broader parent series (e.g. Marvel vs. Capcom vs Marvel).
      // Do not resolve disagreement between unrelated series this way.
      if(named.length===1&&names.includes(named[0])&&candidates.every(name=>name===named[0]||
         (seriesLabelKey(name)!==prefix&&beginsSeries(prefix,seriesLabelKey(name)))))return result(named,'existing series family');
      return result(candidates,'existing series family');
    }
    // Learn aliases only from repeated, consistent catalogue assignments.
    // Two meaningful words (Mario Kart) or a distinctive leading word
    // contained in its existing series name (Sonic) can qualify.
    const distinctive=meaningful.length>=2||(meaningful.length===1&&prefix===meaningful[0]&&prefix.length>=4&&names.length===1&&seriesLabelKey(names[0]).split(' ').includes(prefix));
    if(distinctGames>=2&&distinctive)return result(names,'catalogue family');
  }
  return none;
}

// Administrator's explicit franchise taxonomy: Pokémon and Digimon use
// these two genres even for spin-offs. A deliberate different series wins
// over title text; incidental mentions of these franchises never qualify.
export function franchiseGenreDefaults(entry,available){
  const series=seriesLabelKey(entry.series);
  const title=seriesGameKey(entry.originalTitle||entry.title);
  const family=series?['pokemon','digimon'].includes(series):
    /^(?:pokemon|digimon|pocket monsters|pokerogue|pokemmo|pokepark)(?: |$)/.test(title)&&
    !/^(?:pokemon|digimon) (?:inspired|like|style|clone)\b/.test(title);
  if(!family)return null;
  const genre1=resolveDetail('rpg','genre',available);
  const genre2=resolveDetail('creature-collector','genre',available??[...detailDefaults.genre,'creature-collector']);
  if(!genre1||!genre2||genre1===genre2)return null;
  return {genre1,genre2,reason:'franchise rule'};
}

// Fall back to already published metadata only when the post provides no
// primary genre. Exact game names outrank franchise-wide evidence; never
// guess from a single series member for an unrelated sequel or spin-off.
export function suggestImportGenre(entry,published=[],available){
  const none={genre1:'',reason:''};
  const title=seriesGameKey(entry.originalTitle||entry.title);
  if(!title)return none;
  const games=published.filter(g=>g&&!g.hidden&&typeof g.title==='string');
  const exactSeries=[...new Set(games.filter(g=>seriesGameKey(g.title)===title&&g.series).map(g=>seriesLabelKey(g.series)))];
  const franchise=franchiseGenreDefaults({...entry,series:entry.series||(exactSeries.length===1?exactSeries[0]:'')},available);
  if(franchise&&(!exactSeries.length||exactSeries.length===1||entry.series))return franchise;
  if(entry.genre1||entry.detailWarnings?.some(w=>/genre/i.test(w)))return none;
  const agreed=(records,reason,min=1)=>{
    const classified=records.filter(g=>String(g.genre1||'').trim());
    if(new Set(classified.map(g=>seriesGameKey(g.title))).size<min)return none;
    const genres=new Set(classified.map(g=>resolveDetail(g.genre1,'genre',available)));
    if(genres.size!==1||genres.has(''))return none;
    return {genre1:[...genres][0],reason};
  };
  const exact=games.filter(g=>seriesGameKey(g.title)===title);
  if(exact.some(g=>g.genre1))return agreed(exact,'matching game');
  // A named trilogy/collection can use a consistent primary genre from
  // multiple catalogue titles in that exact series. Do not copy optional
  // second genres, infer from a loose title prefix, or break disagreements.
  const family=title.replace(/ (?:trilogy|collection|anthology|compilation)$/,'');
  if(family===title||!family)return none;
  const members=games.filter(g=>seriesLabelKey(g.series)===family&&beginsSeries(seriesGameKey(g.title),family));
  return agreed(members,'matching series collection',2);
}

export const categoryUsesPlatforms=category=>category==='decompilations-recompilations';
function categoryMetadata(record){
  return categoryUsesPlatforms(record.category)?record:{...record,collection:'',platform:'',release_platforms:[]};
}

// Prepare independent category records, without changing any existing records.
// The supplied primary title/collection may have been edited in the dialog;
// additional titles follow catalogue naming and collection numbering rules.
export function planCategoryEntries(base,parsed,categories,records,collections){
  const entries=[],skipped=[],seen=new Set();
  for(const category of categories){
    if(!category||seen.has(category))continue;
    seen.add(category);
    const primary=category===base.category;
    const candidate=categoryMetadata({...base,category,collection:categoryUsesPlatforms(category)?
      (primary?base.collection:matchCollection(parsed.originalTitle,category,collections,records).selected):''});
    const duplicate=findDuplicate(records,candidate);
    if(duplicate){skipped.push({category,record:duplicate});continue;}
    const used=[...records,...entries];
    candidate.title=primary?uniqueGameTitle(base.title,used,candidate.collection):
      nextCollectionGameTitle(parsed.categoryTitles?.[category]||base.title,used,candidate.collection);
    entries.push(candidate);
  }
  return {entries,skipped};
}

// A reviewed category page has its own field values and auto-title setting.
// Recalculate against the freshest catalogue, without sharing edits between
// cards or attaching an artwork File to a persisted record.
export function planReviewedEntries(reviewed,records){
  const entries=[],skipped=[],seen=new Set();
  for(const {record,baseTitle,automaticTitle} of reviewed){
    const category=record.category;
    if(!category||seen.has(category))throw Error('Choose each category only once.');
    seen.add(category);
    const candidate=categoryMetadata({...record,collection:categoryUsesPlatforms(category)?record.collection:''});
    const duplicate=findDuplicate(records,candidate);
    if(duplicate){skipped.push({category,record:duplicate});continue;}
    if(findDuplicate(entries,candidate))throw Error('These category entries refer to different projects using the same X post.');
    const used=[...records,...entries];
    candidate.title=automaticTitle?nextCollectionGameTitle(baseTitle||record.title,used,candidate.collection):
      uniqueGameTitle(record.title,used,candidate.collection);
    entries.push(candidate);
  }
  return {entries,skipped};
}

// Publish staged records in sequence, stopping on any failure or uncertain
// response. Never automatically retry a write; the review screen reconciles
// the local drafts against the authoritative catalogue.
export async function publishPreparedEntries(records,{send,readImage,clearImage=async()=>{},onProgress=()=>{}}){
  const confirmed=[],seriesArtworkReminders=[];
  for(const [index,record] of records.entries()){
    try{
      onProgress(index+1,records.length,record);
      const req={type:'game',action:'create',record};
      if(record.image){
        req.imageUpload=await readImage(record.image);
        if(!req.imageUpload)throw Error('Artwork could not be verified.');
      }
      const result=await send(req),published=result?.record;
      if(result?.id!==record.id||published?.id!==record.id||published.title!==record.title||
         published.link!==record.link||published.source_import!=='x-text'||
         published.source_x_post!==record.source_x_post||published.category!==record.category||
         String(published.collection||'')!==String(record.collection||'')||
         String(published.series||'')!==String(record.series||'')||
         String(published.image||'')!==String(record.image||''))throw Error('Publication could not be verified.');
      confirmed.push(record);
      if(result.seriesArtworkReminder?.message)seriesArtworkReminders.push(result.seriesArtworkReminder);
      if(record.image)try{await clearImage(record.image)}catch{}
    }catch(error){return {confirmed,seriesArtworkReminders,failed:{record,message:error?.message||String(error)}};}
  }
  return {confirmed,seriesArtworkReminders,failed:null};
}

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
    for (const name of [...u.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|dclid|msclkid|twclid|igshid|mc_cid|mc_eid|ref|ref_src|spref|share_id)$/i.test(name)
        || (host==='github.com'&&name==='tab')) u.searchParams.delete(name);
    }
    u.searchParams.sort();
    return host + path + (u.searchParams.size?'?'+u.searchParams.toString():'') +
      (/^#(?:\/|!|gid=)/.test(u.hash)?u.hash.replace(/\/+$/,''):'');
  } catch { return ''; }
}
export function canonicalProject(value) {
  try {
    const u = new URL(value);
    if (/\.\.\.|…/u.test(String(value)) || !projectKey(value)) return '';
    if (u.hostname.replace(/^www\./,'') === 'github.com') {
      const m = u.pathname.match(/^\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/releases(?:\/.*)?)?\/?$/i);
      if(m) return 'https://github.com/'+m[1]+'/'+m[2];
    }
    return u.href;
  } catch { return ''; }
}
export function findDuplicate(records, entry) {
  const keys = new Set([entry.link, ...(entry.projectLinks||[])].map(projectKey).filter(Boolean));
  const id = postId(entry.source_x_post);
  return records.find(g => g && (keys.has(projectKey(g.link)) || (id && postId(g.source_x_post)===id))) || null;
}
const matches = (s,re) => re.test(s);
const CATEGORY = [
 ['english-translation-patches', /\b(?:english translation|translation patch)\b/i],
 ['android-ports', /\b(?:android port|port to android)\b/i],
 ['vr-ports', /\bVR port\b/i],
 ['browser-based', /\b(?:browser-based|browser port|web port)\b/i],
 ['decompilations-recompilations', /\b(?:decompil(?:ed|ation)|recompil(?:ed|ation)|static recompilation|reverse engineer(?:ed|ing))\b/i],
 ['rom-hacks', /\bROM hack\b/i], ['fan-games', /\b(?:fan game|fangame|homebrew|demake)\b/i],
 ['mods', /\b(?:mod|modification)\b/i], ['console-to-pc-port', /\b(?:PC port|native port)\b/i],
 ['console-ports', /\bconsole port\b/i], ['open-source', /\bopen.source\b/i],
 ['utility', /\b(?:utility|toolkit|launcher)\b/i], ['guides', /\bguide\b/i],
 ['preserved-games', /\bpreserv(?:ed|ation)\b/i]
];
const ORIGINAL = [
 ['Nintendo Switch 2',/\bNintendo Switch 2\b/i],['Nintendo Switch',/\b(?:Nintendo Switch|Switch)\b/i],
 ['PlayStation 5',/\b(?:PlayStation 5|PS5)\b/i],['PlayStation 4',/\b(?:PlayStation 4|PS4)\b/i],
 ['PlayStation 3',/\b(?:PlayStation 3|PS3)\b/i],['PlayStation 2',/\b(?:PlayStation 2|PS2)\b/i],
 ['PlayStation',/\b(?:PlayStation(?: 1)?|PS1|PSX)\b/i],
 ['Xbox 360',/\bXbox 360\b/i],['Xbox One',/\bXbox One\b/i],['Xbox',/\bXbox\b/i],
 ['Nintendo 3DS',/\b(?:Nintendo 3DS|3DS)\b/i],['Nintendo DS',/\b(?:Nintendo DS|NDS)\b/i],
 ['Nintendo 64',/\b(?:Nintendo 64|N64)\b/i],['GameCube',/\b(?:GameCube|Game Cube)\b/i],
 ['Wii U',/\bWii U\b/i],['Wii',/\b(?:Nintendo )?Wii\b/i],
 ['Game Boy Advance',/\b(?:Game Boy Advance|GBA)\b/i],['Game Boy Color',/\bGame Boy Colou?r\b/i],
 ['Game Boy',/\bGame Boy\b/i],['SNES',/\b(?:SNES|Super Nintendo)\b/i],['NES',/\b(?:NES|Nintendo Entertainment System)\b/i],
 ['PS Vita',/\b(?:PS Vita|PlayStation Vita)\b/i],['PSP',/\bPSP\b/i],
 ['Sega Dreamcast',/\bDreamcast\b/i],['Sega Saturn',/\bSaturn\b/i],
 ['Sega Megadrive',/\b(?:Mega Drive|Megadrive|Sega Genesis)\b/i],
 ['Arcade',/\barcade\b/i],['DOS',/\b(?:MS-DOS|DOS)\b/i],['Windows',/\b(?:Windows|PC)\b/i]
];
const GENRES=[
 ['first-person-shooter',/\b(?:first.person shooter|FPS)\b/i],['third-person-shooter',/\bthird.person shooter\b/i],
 ['racing',/\b(?:racing|racer)\b/i],['survival-horror',/\bsurvival horror\b/i],['metroidvania',/\bmetroidvania\b/i],
 ['beat-em-up',/\bbeat.em.up\b/i],['shoot-em-up',/\bshoot.em.up\b/i],['platformer',/\bplatform(?:er|ing)\b/i],
 ['rpg',/\b(?:RPG|role.playing)\b/i],['fighting',/\bfighting game\b/i],['sports',/\bsports\b/i],
 ['real-time-strategy',/\b(?:real.time strategy|RTS)\b/i],['strategy',/\bstrategy\b/i],['puzzle',/\bpuzzle\b/i],
 ['sandbox',/\bsandbox\b/i],['rhythm-based',/\brhythm\b/i],['adventure',/\badventure\b/i],['action',/\baction\b/i]
];
export const RELEASE = [
 ['Windows',/\bWindows\b/i],['Linux',/\bLinux\b/i],['macOS',/\b(?:macOS|Mac OS)\b/i],['Android',/\bAndroid\b/i],
 ['iOS',/\biOS\b/i],['Nintendo Switch 2',/\b(?:Nintendo )?Switch 2\b/i],['Nintendo Switch',/\b(?:Nintendo )?Switch(?! 2)\b/i],
 ['PS Vita',/\b(?:PS Vita|PlayStation Vita)\b/i],['PSP',/\bPSP\b/i],['PlayStation 4',/\b(?:PlayStation 4|PS4)\b/i],
 ['PlayStation 5',/\b(?:PlayStation 5|PS5)\b/i],['PlayStation 3',/\b(?:PlayStation 3|PS3)\b/i],['PlayStation 1',/\b(?:PlayStation 1|PS1|PSX)\b/i],
 ['Xbox 360',/\bXbox 360\b/i],['Xbox Series X|S',/\bXbox Series\b/i],['Xbox',/\bXbox(?! 360| Series| One)\b/i],
 ['Nintendo 64',/\b(?:Nintendo 64|N64)\b/i],['Nintendo 3DS',/\b(?:Nintendo 3DS|3DS)\b/i],['Wii U',/\bWii U\b/i],
 ['Browser',/\b(?:Browser|Web browser)\b/i],['Meta Quest',/\b(?:Meta Quest|Quest [23])\b/i],
 ['Wii',/\bWii(?! U)\b/i],['GameCube',/\bGameCube\b/i],['Nintendo DS',/\bNintendo DS\b/i]
];
export const releaseId = label => label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const titleCase = text => text.replace(/\p{L}[\p{L}\p{M}'’]*/gu, w => /^(PC|HD|VR|DX|RPG|SD|III|II|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV)$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase()+w.slice(1).toLowerCase());
export function parsePost(text, url) {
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
  const context=detail+' '+intro;
  const category=CATEGORY.find(([,r])=>matches(context,r))?.[0]||'';
  let title=parts.length>1?titleCase(original):'';
  // Recover mixed-case names (e.g. FlatOut) explicitly present in the write-up.
  if(title && !original.includes(' ')){
    const words=context.match(/[\p{L}\p{N}]+/gu)||[];
    const proper=words.find(w=>w.toLowerCase()===original.toLowerCase()&&w!==w.toUpperCase());
    if(proper)title=proper;
  }
  const suffix=/\brecompil(?:ation|ed)\b/i.test(detail)?'Recompilation':
    /\b(?:port|native)\b/i.test(context)?(/\bPC\b/i.test(context)?'PC Port':'Port'):
    /\bdecompilation\b/i.test(detail)?'Decompilation':'';
  if(title&&suffix&&!title.toLowerCase().endsWith(suffix.toLowerCase()))title+=' '+suffix;
  // Only derive original system from the introduction or explicit original copy requirement.
  const requirement=lines.find(x=>/^(?:💿|Requires)/u.test(x))||'';
  const systemContext=intro+' '+requirement;
  const platform=ORIGINAL.find(([,r])=>r.test(systemContext))?.[0]||'';
  const genres=GENRES.filter(([,r])=>r.test(intro+' '+detail)).map(([g])=>g);
  const releaseIndex=lines.findIndex(x=>/available natively for\s*:/i.test(x));
  const releaseLines=[];
  if(releaseIndex>=0)for(let i=releaseIndex+1;i<lines.length;i++){
    if(!/^🔹|^[-•]\s/u.test(lines[i]))break;
    releaseLines.push(lines[i]);
  }
  const uncertain=[];
  const release_platforms=[];
  for(const [label,re] of RELEASE){
    const row=releaseLines.find(s=>re.test(s));
    if(!row||/\b(?:planned|coming soon|unsupported|not available|proton|wine|source.only|build from source)\b/i.test(row))continue;
    if(/\b(?:experimental|untested|unverified)\b/i.test(row)) {uncertain.push(label);continue;}
    release_platforms.push({id:releaseId(label),label,classification:label==='Browser'?'hosted':'downloadable',verification:'manual',evidence_url:source});
  }
  const urls=[...new Set((raw.match(/https?:\/\/[^\s<>]+/g)||[]).map(x=>x.replace(/[),.;]+$/,'')))];
  const projects=urls.filter(x=>{try{
    const h=new URL(x).hostname.replace(/^www\./,'');
    return projectKey(x)&&!['x.com','twitter.com','t.co','thegamingemporium.com','recomplauncher.com','youtube.com','youtu.be','m.youtube.com','reddit.com','discord.gg','discord.com'].includes(h);
  }catch{return false;}});
  const projectLinks=[...new Map(projects.map(x=>[projectKey(x),canonicalProject(x)])).values()].filter(Boolean);
  const github=projectLinks.filter(x=>new URL(x).hostname==='github.com');
  // If more than one plausible project destination exists, require explicit selection.
  const link=github.length===1?github[0]:projectLinks.length===1?projectLinks[0]:'';
  const video_link=urls.find(x=>/^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(x))||'';
  return {title,category,platform,genre1:genres[0]||'',genre2:genres[1]||'',link,projectLinks,release_platforms,uncertain,video_link,
    notes:raw.split(/\n(?:🌐|#)/u)[0].trim().slice(0,12000),source_x_post:source,source_import:'x-text'};
}

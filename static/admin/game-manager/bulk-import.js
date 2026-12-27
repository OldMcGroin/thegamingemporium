/* TGE reusable bulk importer. Browser-local drafts only; never publishes. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const key='tge_manager_stage1_drafts';
const norm=value=>{try{const u=new URL(value);return u.hostname.toLowerCase().replace(/^www\./,'')+u.pathname.replace(/\/+$/,'').toLowerCase()}catch{return String(value||'').trim().toLowerCase()}};
// Read the latest published baseline from GitHub main, never from the potentially stale preview.
// Always read the authoritative published data; the static Manager's embedded baseline
// can lag behind data/games.json by hundreds of records.
const remoteURL='https://raw.githubusercontent.com/OldMcGroin/thegamingemporium/main/data/games.json';
async function latestPublished(){
 const response=await fetch(remoteURL+'?t='+Date.now(),{cache:'no-store'});
 if(!response.ok)throw Error('GitHub catalogue check failed (HTTP '+response.status+'). Import blocked.');
 const records=await response.json();
 if(!Array.isArray(records)||records.length<1000||
    records.some(g=>!g||!Number.isSafeInteger(g.id)||g.id<1||typeof g.link!=='string'))
   throw Error('Latest catalogue is invalid. Import blocked.');
 const ids=new Set(records.map(g=>g.id));
 if(ids.size!==records.length)throw Error('Published catalogue has duplicate IDs. Import blocked.');
 return records;
}
// The collection catalogue can change independently of the embedded preview.
async function latestCollections(){
 const response=await fetch('https://raw.githubusercontent.com/OldMcGroin/thegamingemporium/main/data/collections.json?t='+Date.now(),{cache:'no-store'});
 if(!response.ok)throw Error('Collection lookup failed (HTTP '+response.status+'). Retry extraction.');
 const records=await response.json();
 if(!Array.isArray(records)||records.some(c=>!c||typeof c.name!=='string'||!c.name.trim()||typeof c.slug!=='string'||!c.slug.trim())||
    new Set(records.map(c=>c.slug)).size!==records.length)throw Error('Latest collection list is invalid. Retry extraction.');
 return records;
}
const bar=document.querySelector('main.wrap .tabs');
if(!bar)return;
const button=document.createElement('button');button.type='button';button.textContent='📥 Bulk Import Games';button.style.margin='10px 8px 10px 0';
bar.insertAdjacentElement('afterend',button);
const dlg=document.createElement('dialog');dlg.style.cssText='width:min(92vw,800px);max-height:85vh;overflow:auto;background:#162235;color:#fff;border:1px solid #64748b;border-radius:12px;padding:20px';
dlg.innerHTML=`<h2>Bulk Import Games</h2><p>Import a JSON batch, optionally attach artwork, and review before saving local drafts. Nothing is published.</p><p><label>Batch JSON <input id="tgeBulkJson" type="file" accept=".json,application/json"></label></p><p><label>Add artwork files (optional) <input id="tgeBulkImages" type="file" accept="image/png,image/jpeg,image/webp" multiple></label></p><p style="font-size:13px"><span id="tgeBulkArtworkCount">0 artwork files selected</span> <button id="tgeBulkClearImages" type="button">Clear artwork</button><br><small>You can choose artwork several times; each selection adds to the previous ones.</small></p><p style="font-size:13px">For automatic artwork matching, use an <code>image</code> filename in each JSON entry, or a filename containing the game title.</p><p><label style="display:flex;align-items:center;gap:8px"><input id="tgeBulkShowRecent" type="checkbox" style="width:auto"> Show imported games in Recent Additions</label><small>Off by default. Imported games will still appear in categories, search, and other applicable sections.</small></p><div id="tgeBulkStatus" role="status" style="white-space:pre-wrap;margin:12px 0"></div><div id="tgeBulkList" style="max-height:38vh;overflow:auto"></div><p><button id="tgeBulkStage" type="button" disabled>Save selected as local drafts</button> <button id="tgeBulkClose" type="button">Close</button></p>`;
document.body.append(dlg);
const status=$('tgeBulkStatus'),list=$('tgeBulkList'),stage=$('tgeBulkStage');let candidates=[],verifiedCatalogue=null;
// Input[type=file] replaces earlier selections; retain File objects across chooser visits.
const artwork=new Map();
function updateArtworkCount(){const files=[...artwork.values()];$('tgeBulkArtworkCount').textContent=files.length+' artwork file'+(files.length===1?'':'s')+' selected'+(files.length?' ('+files.map(f=>f.name).join(', ')+')':'');}
const filekey=s=>String(s||'').toLowerCase().replace(/\.[^.]+$/,'').replace(/[^a-z0-9]/g,'');
function allRecords(){return [...baseline,...games]}
function chooseImage(e,files){
 const desired=String(e.image||'').split('/').pop();
 const exact=files.find(f=>desired&&f.name.toLowerCase()===desired.toLowerCase())||files.find(f=>filekey(f.name)===filekey(e.title));
 if(exact)return exact;
 // Accept numbered artwork filenames such as 02-darius-gaiden-option-1.webp.
 const core=filekey(String(e.title||'').replace(/\s+(recompilation|recompiled|pc port|port)$/i,''));
 if(core.length<6)return null;
 const matches=files.filter(f=>filekey(f.name).includes(core));
 return matches.length===1?matches[0]:null;
}
async function validate(){
 stage.disabled=true;candidates=[];verifiedCatalogue=null;list.replaceChildren();
 const f=$('tgeBulkJson').files[0];if(!f){status.textContent='Select a batch JSON file to begin.';return}
 status.textContent='Checking latest published games on GitHub…';
 try{
  const latest=await latestPublished();
  const raw=await f.text();
  const payload=JSON.parse(raw);
  const entries=Array.isArray(payload.entries)?payload.entries:(payload.format==='tge-manager-drafts-v1'?payload.drafts?.games:null);
  if(!Array.isArray(entries)||!entries.length)throw Error('Expected an entries array or a TGE draft export with games');
  if(entries.length>250)throw Error('Maximum 250 entries per batch');
  verifiedCatalogue=latest;
  const files=[...artwork.values()],known=new Set([...latest,...allRecords()].map(g=>norm(g.link))),seen=new Set();
  for(const e of entries){
   const link=String(e?.link||'').trim(),url=norm(link),title=String(e?.title||'').trim();
   const duplicate=known.has(url)||seen.has(url);seen.add(url);
   const valid=Boolean(title&&e.category&&e.platform&&e.genre1&&/^https?:\/\//i.test(link)&&!duplicate);
   const file=chooseImage(e,files);candidates.push({e,file,valid});
   const row=document.createElement('div');row.style.cssText='padding:8px 0;border-bottom:1px solid #475569';
   const check=document.createElement('input');check.type='checkbox';check.checked=valid;check.disabled=!valid;check.dataset.index=String(candidates.length-1);
   const label=document.createTextNode(' '+(title||'(untitled)')+' — '+(duplicate?'DUPLICATE':valid?'ready':'INVALID FIELDS')+(file?' — artwork attached':' — no artwork'));
   row.append(check,label);list.append(row);
  }
  status.textContent=`Verified ${latest.length} published games from GitHub main. ${entries.length} entries; ${candidates.filter(c=>c.valid).length} eligible. Existing games and drafts will not be overwritten.`;
  stage.disabled=!candidates.some(c=>c.valid);
 }catch(e){verifiedCatalogue=null;stage.disabled=true;status.textContent='Validation failed: '+e.message}
}
button.onclick=()=>{dlg.showModal();validate()};$('tgeBulkClose').onclick=()=>dlg.close();$('tgeBulkJson').onchange=validate;
$('tgeBulkImages').onchange=()=>{
 for(const file of $('tgeBulkImages').files)artwork.set(file.name.toLowerCase(),file);
 $('tgeBulkImages').value=''; // Allow the same filename to be reselected later.
 updateArtworkCount();validate();
};
$('tgeBulkClearImages').onclick=()=>{artwork.clear();updateArtworkCount();validate()};
stage.onclick=async()=>{
 const selected=[...list.querySelectorAll('input:checked')].map(x=>candidates[Number(x.dataset.index)]);
 if(!verifiedCatalogue){status.textContent='Latest published catalogue not verified. Import blocked.';return}
 if(!selected.length)return;
 if(selected.some(x=>x.file)&&typeof window.tgeSaveBulkImageDraft!=='function'){status.textContent='Image draft storage unavailable. Reload and retry.';return}
 if(!confirm(`Save ${selected.length} NEW games as local drafts? Existing drafts will be preserved. Nothing will be published.`))return;
 stage.disabled=true;
 const added=[],images=[];
 let prior;
 try{
  // Recheck immediately before saving; never allocate IDs using a stale preview.
  const latest=await latestPublished();
  prior=localStorage.getItem(key);
  const parsed=JSON.parse(prior||'{}');if(parsed.games&&!Array.isArray(parsed.games))throw Error('Existing drafts have unexpected structure');
  // The embedded Game Manager baseline is older than the live catalogue.
  // Do not treat its unchanged records as conflicting *drafts*. Reserve every
  // existing ID below, so new records cannot overwrite either catalogue.
  // Conflicting older drafts must be addressed at publication time separately.
  const existing=[...latest,...allRecords()],used=new Set(existing.map(g=>Number(g.id)).filter(Number.isSafeInteger)),links=new Set(existing.map(g=>norm(g.link)));
  let next=Math.max(0,...used)+1;
  for(const {e,file} of selected){
   if(links.has(norm(e.link)))throw Error('Duplicate found: '+e.title);
   while(used.has(next))next++;
   const id=next++;used.add(id);links.add(norm(e.link));
   const record={id,title:String(e.title).trim(),category:e.category,link:String(e.link).trim(),platform:e.platform,genre1:e.genre1,genre2:e.genre2||'',series:e.series||'',collection:e.collection||'',video_link:e.video_link||'',notes:e.notes||'',date_added:new Date().toISOString().slice(0,10),ai_usage:e.ai_usage||'',weight:'',hidden:false,show_in_recent:$('tgeBulkShowRecent').checked,image:''};
   if(file){record.image=await window.tgeSaveBulkImageDraft(file,id);images.push(record.image)}
   games.unshift(record);added.push(record);
  }
  if(!persistDrafts())throw Error('Could not persist the imported drafts.');
  const saved=JSON.parse(localStorage.getItem(key)||'{}');
  if(added.some(g=>!(saved.games||[]).some(x=>Number(x.id)===g.id&&x.link===g.link&&x.image===g.image)))throw Error('Saved drafts could not be verified');
  refreshOptions();render();
  status.textContent=`Saved ${added.length} local game drafts. Open Review & Publish to inspect them. Nothing published. Reload the page to confirm persistence.`;
 }catch(e){
  for(const g of added){const i=games.indexOf(g);if(i>=0)games.splice(i,1)}
  try{if(prior===null)localStorage.removeItem(key);else if(prior!==undefined)localStorage.setItem(key,prior)}catch{}
  for(const path of images){try{await window.tgeClearPendingImage?.(path)}catch{}}
  refreshOptions();render();status.textContent='Import failed; attempted rollback: '+e.message;
 }
};

// X importer is isolated from the existing bulk import UI; shared catalogue,
// local drafts and artwork storage remain authoritative.
const xImportVersion=new URL(document.currentScript?.src||location.href).searchParams.get('v')||'1';
import('/admin/game-manager/x-import-ui.js?v='+encodeURIComponent(xImportVersion)).then(({mountXImporter})=>mountXImporter({
 latestPublished,latestCollections,
 localRecords:()=>[...baseline,...games,...(JSON.parse(localStorage.getItem(key)||'{}').games||[])],
 async stage(record,file){
  const prior=localStorage.getItem(key);let inserted=false;
  try{
   const stored=JSON.parse(prior||'{}');
   if((stored.games&&!Array.isArray(stored.games))||(stored.collections&&!Array.isArray(stored.collections)))throw Error('Existing drafts have unexpected structure.');
   // Do not discard other tabs' unsaved/newer drafts. If they differ, reload.
   if((stored.games||[]).some(d=>!games.some(g=>Number(g.id)===Number(d.id)&&Object.keys(d).every(k=>JSON.stringify(g[k])===JSON.stringify(d[k])))))
    throw Error('Stored drafts differ from this open Manager. Reload before importing.');
   if((stored.collections||[]).some(d=>!collections.some(c=>c.slug===d.slug&&Object.keys(d).every(k=>JSON.stringify(c[k])===JSON.stringify(d[k])))))
    throw Error('Stored collection drafts differ from this open Manager. Reload before importing.');
   if(file){
    if(typeof window.tgeSaveBulkImageDraft!=='function')throw Error('Artwork storage unavailable.');
    record.image=await window.tgeSaveBulkImageDraft(file,record.id,{square:true});
   }
   if(localStorage.getItem(key)!==prior)throw Error('Drafts changed in another tab. Reload before importing.');
   // Append only this record to the exact existing draft payload. Preserve all
   // unrelated drafts, collection changes, and extra storage keys verbatim.
   games.unshift(record);inserted=true;
   localStorage.setItem(key,JSON.stringify({...stored,games:[...(stored.games||[]),record],collections:stored.collections||[]}));
   const saved=JSON.parse(localStorage.getItem(key)||'{}');
   if(!(saved.games||[]).some(g=>g.id===record.id&&g.link===record.link&&g.source_x_post===record.source_x_post&&g.source_import===record.source_import&&g.image===record.image&&g.collection===record.collection))
    throw Error('Could not verify local draft.');
  }catch(e){
   if(inserted){const index=games.indexOf(record);if(index>=0)games.splice(index,1);
    try{if(prior===null)localStorage.removeItem(key);else localStorage.setItem(key,prior)}catch{}
   }
   if(record.image)try{await window.tgeClearPendingImage?.(record.image)}catch{}
   throw e;
  }
  try{refreshOptions();render();}catch(e){console.warn('X draft saved; Manager refresh failed',e)}
 },
 releaseRegistry:()=>tgeReleaseRegistry()
})).catch(e=>console.warn('X importer unavailable',e));
})();

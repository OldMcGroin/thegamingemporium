/* TGE X importer loader: shared catalogue, browser-local drafts and artwork storage. */
(()=>{'use strict';
const key='tge_manager_stage1_drafts';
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
// Keep the existing script path as the cache-versioned X importer loader.
// The former batch-import button and UI have been removed.
const xImportVersion=new URL(document.currentScript?.src||location.href).searchParams.get('v')||'1';
import('/admin/game-manager/x-import-ui.js?v='+encodeURIComponent(xImportVersion)).then(({mountXImporter})=>mountXImporter({
 latestPublished,latestCollections,
 localRecords:()=>[...baseline,...games,...(JSON.parse(localStorage.getItem(key)||'{}').games||[])],
 localDraftRecords:()=>JSON.parse(localStorage.getItem(key)||'{}').games||[],
 seriesChoices:()=>tgeSeriesChoices(),
 async stageMany(records,artwork){
  const prior=localStorage.getItem(key);let inserted=false,written=null;
  try{
   if(!Array.isArray(records)||!records.length||new Set(records.map(r=>r.id)).size!==records.length||
      records.some(r=>games.some(g=>Number(g.id)===r.id)))throw Error('Draft identifiers changed. Re-extract the post.');
   const stored=JSON.parse(prior||'{}');
   if((stored.games&&!Array.isArray(stored.games))||(stored.collections&&!Array.isArray(stored.collections)))throw Error('Existing drafts have unexpected structure.');
   // Do not discard other tabs' unsaved/newer drafts. If they differ, reload.
   if((stored.games||[]).some(d=>!games.some(g=>Number(g.id)===Number(d.id)&&Object.keys(d).every(k=>JSON.stringify(g[k])===JSON.stringify(d[k])))))
    throw Error('Stored drafts differ from this open Manager. Reload before importing.');
   if((stored.collections||[]).some(d=>!collections.some(c=>c.slug===d.slug&&Object.keys(d).every(k=>JSON.stringify(c[k])===JSON.stringify(d[k])))))
    throw Error('Stored collection drafts differ from this open Manager. Reload before importing.');
   // The reviewed cards supply artwork in the same order as the records.
   // Preserve the old single-file calling convention for compatibility.
   const files=Array.isArray(artwork)?artwork:records.map(()=>artwork||null);
   if(files.length!==records.length)throw Error('Artwork selection no longer matches the category drafts.');
   for(const [index,record] of records.entries()){
    const file=files[index];
    if(!file)continue;
    if(typeof window.tgeSaveBulkImageDraft!=='function')throw Error('Artwork storage unavailable.');
    // Match ordinary Manager uploads: never destructively square-crop the artwork.
    record.image=await window.tgeSaveBulkImageDraft(file,record.id);
   }
   if(localStorage.getItem(key)!==prior)throw Error('Drafts changed in another tab. Reload before importing.');
   // Commit all prepared category drafts in one local-storage write. Preserve
   // unrelated drafts, collection changes and extra storage keys verbatim.
   games.unshift(...records);inserted=true;
   const payload=JSON.stringify({...stored,games:[...(stored.games||[]),...records],collections:stored.collections||[]});
   localStorage.setItem(key,payload);written=payload;
   const saved=JSON.parse(localStorage.getItem(key)||'{}');
   if(!records.every(record=>(saved.games||[]).some(g=>g.id===record.id&&g.link===record.link&&g.category===record.category&&g.source_x_post===record.source_x_post&&g.source_import===record.source_import&&g.image===record.image&&g.collection===record.collection&&String(g.series||'')===String(record.series||''))))
    throw Error('Could not verify all local drafts.');
  }catch(e){
   if(inserted){
    for(const record of records){const index=games.indexOf(record);if(index>=0)games.splice(index,1);}
    // Restore only our own exact write; never clobber newer work in another tab.
    if(written!==null&&localStorage.getItem(key)===written)try{if(prior===null)localStorage.removeItem(key);else localStorage.setItem(key,prior)}catch{}
   }
   for(const record of records)if(record.image)try{await window.tgeClearPendingImage?.(record.image)}catch{}
   throw e;
  }
  try{refreshOptions();render();}catch(e){console.warn('X drafts saved; Manager refresh failed',e)}
 },
 releaseRegistry:()=>tgeReleaseRegistry()
})).catch(e=>console.warn('X importer unavailable',e));
})();

const version=new URL(import.meta.url).searchParams.get('v')||'1';
const {parsePost,postId,projectKey,importProjectURL,findDuplicate,findTruncatedProjectMatches,suggestKnownGithubSource,releaseId,uniqueGameTitle,matchCollection,nextCollectionGameTitle}=await import('./x-import-core.js?v='+encodeURIComponent(version));
const $=id=>document.getElementById(id);
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el};
const publisher='/admin/game-manager/publish';
const sameOrigin={credentials:'same-origin',cache:'no-store'};
const production=()=>['thegamingemporium.com','www.thegamingemporium.com'].includes(location.hostname);
async function requestJSON(url,options={}){
 const response=await fetch(url,{...sameOrigin,...options});
 let result;try{result=await response.json()}catch{throw Error('Server response unavailable. Try an authenticated deployment.');}
 if(!response.ok||!result.ok)throw Error(result.message||'Request failed (HTTP '+response.status+').');
 return result;
}
const post=(url,body)=>requestJSON(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function options(id,sourceId,selected){
 const target=$(id);target.replaceChildren(new Option('— Select —',''));
 for(const item of $(sourceId).options){
  if(item.value&&!Array.from(target.options).some(o=>o.value===item.value))target.append(new Option(item.textContent,item.value));
 }
 target.value=selected||'';
}
async function publishAllowed(){
 if(!production())return false;
 try{const p=await requestJSON(publisher);return p.enabled===true&&p.branch==='main'}catch{return false;}
}
export function mountXImporter(bridge){
 const bar=document.querySelector('main.wrap .tabs');
 if(!bar||$('tgeXImportOpen'))return;
 const open=make('button','🔗 Import from X');open.id='tgeXImportOpen';open.type='button';open.style.margin='10px 8px 10px 0';bar.insertAdjacentElement('afterend',open);
 const dlg=make('dialog');dlg.style.cssText='width:min(96vw,680px);max-height:90vh;overflow:auto;background:#142239;color:#fff;border:1px solid #415574;border-radius:12px;padding:18px';
 dlg.innerHTML=`<h2>Import from X</h2>
 <p class="muted">Paste your gaming write-up to auto-fill the game details. No X API, subscription or credits are required.</p>
 <div class="field"><label for="tgeXText">Full post text *</label><textarea id="tgeXText" rows="7" style="width:100%;font:inherit" placeholder="Paste your gaming write-up here…"></textarea></div>
 <div class="field"><label for="tgeXUrl">X post URL (optional)</label><input id="tgeXUrl" type="url" placeholder="https://x.com/TheEmporium83/status/…"></div>
 <button type="button" class="primary" id="tgeXParse">Extract fields</button>
 <p id="tgeXStatus" role="status" aria-live="polite" style="white-space:pre-wrap;overflow-wrap:anywhere"></p>
 <section id="tgeXFields" hidden>
 <div class="formgrid">
 <div class="field"><label for="tgeXTitle">Game title *</label><input id="tgeXTitle" maxlength="250"></div>
 <div class="field"><label for="tgeXCategory">Category *</label><select id="tgeXCategory"></select></div>
 <div id="tgeXCollectionField" style="grid-column:1/-1;display:none">
  <div class="field"><label for="tgeXCollection">Collection (optional)</label><select id="tgeXCollection"><option value="">No collection</option></select></div>
  <p id="tgeXCollectionHint" class="muted" role="status"></p>
 </div>
 <div class="field" style="grid-column:1/-1"><label for="tgeXProject">Project URL *</label><input id="tgeXProject" type="url" list="tgeXLinks"><datalist id="tgeXLinks"></datalist><p class="muted" id="tgeXLinkHint"></p></div>
 <div class="field"><label for="tgeXPlatform">Original platform *</label><select id="tgeXPlatform"></select></div>
 <div class="field"><label for="tgeXGenre">Genre *</label><select id="tgeXGenre"></select></div>
 <div class="field"><label for="tgeXGenre2">Second genre</label><select id="tgeXGenre2"></select></div>
 <div class="field"><label for="tgeXVideo">Video link</label><input id="tgeXVideo" type="url"></div>
 </div>
 <fieldset><legend>Playable native release platforms</legend><p class="muted">Confirm actual playable releases. Planned, experimental, source-only and compatibility-only builds are not automatically selected.</p><div id="tgeXPlatforms" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:5px;max-height:180px;overflow:auto"></div></fieldset>
 <p id="tgeXCaveat" class="muted"></p>
 <div class="field"><label for="tgeXNotes">Write-up / notes</label><textarea id="tgeXNotes" rows="4" maxlength="12000" style="width:100%;font:inherit"></textarea></div>
 <fieldset><legend>Artwork (optional)</legend><div class="field"><label for="tgeXArtwork">Upload your own image</label><input id="tgeXArtwork" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></div><p class="muted">Selected image is centre-cropped to 600 × 600 WebP; otherwise the usual placeholder is used.</p></fieldset>
 <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input id="tgeXRecent" type="checkbox" checked style="width:auto"> Show in Recent Additions</label>
 <div class="actions"><button id="tgeXDraft" type="button">Import as Draft</button><button id="tgeXPublish" type="button" class="primary" disabled>Import &amp; Publish</button></div>
 </section><button id="tgeXClose" type="button">Close</button>`;
 document.body.append(dlg);
 let parsed=null,busy=false,canPublish=false,loadedText='',loadedUrl='',verifiedGames=[],verifiedCollections=[],verifiedRecords=[],titleEdited=false,existingProject=false;
 const status=msg=>$('tgeXStatus').textContent=msg;
 function setBusy(value){
  busy=value;
  for(const id of ['tgeXParse','tgeXDraft','tgeXClose','tgeXUrl','tgeXText','tgeXTitle','tgeXCategory','tgeXCollection'])$(id).disabled=value;
  $('tgeXPublish').disabled=value||!canPublish;
 }
 function reset(){
  parsed=null;loadedText='';loadedUrl='';canPublish=false;verifiedGames=[];verifiedCollections=[];verifiedRecords=[];titleEdited=false;existingProject=false;$('tgeXFields').hidden=true;$('tgeXArtwork').value='';$('tgeXPublish').disabled=true;
 }
 function showCollections(){
  const select=$('tgeXCollection'),hint=$('tgeXCollectionHint'),category=$('tgeXCategory').value;
  const enabled=category==='decompilations-recompilations';
  $('tgeXCollectionField').style.display=enabled?'':'none';
  select.replaceChildren(new Option('No collection',''));
  hint.textContent='';
  if(!enabled)return;
  const choices=[...verifiedCollections].sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'}));
  for(const c of choices)select.append(new Option(c.name+(c.enabled===false?' (hidden)':''),c.slug));
  const result=matchCollection(parsed?.originalTitle,category,choices,verifiedGames);
  select.value=result.selected;
  if(result.selected){
   const c=choices.find(c=>c.slug===result.selected);
   hint.textContent='Existing collection automatically selected: '+c.name+'. You can change or remove it.';
  }else if(result.matches.length){
   hint.textContent='More than one collection matches: '+result.matches.map(slug=>choices.find(c=>c.slug===slug).name).join(', ')+'. Select the correct one.';
  }else hint.textContent='No matching collection found. Select an existing collection if appropriate, or leave this game standalone.';
 }
 function suggestTitle(){
  if(!parsed||titleEdited||existingProject)return;
  $('tgeXTitle').value=nextCollectionGameTitle(parsed.title,verifiedRecords,$('tgeXCollection').value);
 }
 function show(entry){
  parsed=entry;loadedText=$('tgeXText').value;loadedUrl=$('tgeXUrl').value;
  $('tgeXTitle').value=entry.title;
  options('tgeXCategory','f_category',entry.category);
  showCollections();
  suggestTitle();
  options('tgeXPlatform','f_platform',entry.platform);
  options('tgeXGenre','f_genre1',entry.genre1);
  options('tgeXGenre2','f_genre2',entry.genre2);
  $('tgeXProject').value=entry.link;$('tgeXVideo').value=entry.video_link;$('tgeXNotes').value=entry.notes;
  $('tgeXLinks').replaceChildren(...entry.projectLinks.map(link=>new Option(link,link)));
  $('tgeXLinkHint').textContent=entry.knownSourceSuggested
    ?'Suggested the full GitHub source address already stored in the catalogue. The copied URL was shortened. Check whether this is the same project.'
    :entry.ambiguousLinks
    ?'Multiple equally suitable links found. Select the intended project URL.'
    :entry.link
     ?'Selected '+entry.linkKind+(entry.truncatedLinks?'; shortened links were ignored.':'.')
     :'No complete project URL found. Paste the full GitHub, release or official website link.';
  const selected=new Set(entry.release_platforms.map(p=>p.id));
  const box=$('tgeXPlatforms');box.replaceChildren();
  const names=[...new Set([...bridge.releaseRegistry(),...entry.release_platforms.map(p=>p.label),...entry.uncertain])];
  for(const name of names){
   const label=make('label'),check=make('input');check.type='checkbox';check.style.width='auto';check.value=name;check.checked=selected.has(releaseId(name));label.append(check,document.createTextNode(' '+name));box.append(label);
  }
  $('tgeXCaveat').textContent=entry.uncertain.length?'Requires manual verification: '+entry.uncertain.join(', ')+'. Check only if you have confirmed a playable release.':'Check that the listed release platforms are correct.';
  $('tgeXFields').hidden=false;
 }
 async function load(){
  if(busy)return;
  reset();setBusy(true);
  try{
   const url=$('tgeXUrl').value;
   if(url.trim()&&!postId(url))throw Error('If supplied, use a valid X post link from @TheEmporium83.');
   status('Extracting fields…');
   const choices=id=>[...$(id).options].filter(o=>o.value).map(o=>({value:o.value,label:o.textContent}));
   const entry=parsePost($('tgeXText').value,url,{
    category:choices('f_category'),platform:choices('f_platform'),genre:choices('f_genre1')
   });
   const [latest,collections]=await Promise.all([bridge.latestPublished(),bridge.latestCollections()]);
   verifiedGames=latest;verifiedCollections=collections;
   verifiedRecords=[...latest,...bridge.localRecords()];
   const duplicate=findDuplicate(verifiedRecords,entry);
   const possible=findTruncatedProjectMatches(verifiedRecords,entry);
   existingProject=Boolean(duplicate||possible.length);
   // Only the fresh published catalogue may provide a source suggestion.
   const suggestion=suggestKnownGithubSource(entry,latest);
   show(suggestion);
   canPublish=await publishAllowed();
   status(duplicate?'Already listed: '+duplicate.title+' (ID '+duplicate.id+'). This importer will not overwrite it.':
      possible.length?'Possible duplicate: a shortened GitHub link matches '+possible.map(g=>g.title+' (ID '+g.id+')').slice(0,5).join(', ')+(suggestion.knownSourceSuggested?'. Its full GitHub source address has been filled in from the catalogue. If this is a different project, paste its distinct complete GitHub URL before saving.':'. Paste the complete GitHub project URL to confirm it is a distinct project before saving.'):
      'Fields extracted. Review the project link, category, platform, genre, playable releases and artwork before saving.'+
      (entry.detailWarnings.length?' Unrecognised Game Details fields: '+entry.detailWarnings.join(', ')+'. Select the correct values manually.':'')+
      (canPublish?'':' Live publishing is unavailable on this hostname or server configuration; drafts are safe.'));
  }catch(e){status(e.message);}
  finally{setBusy(false);}
 }
 function readEntry(){
  if(!parsed||$('tgeXUrl').value!==loadedUrl||$('tgeXText').value!==loadedText)throw Error('Extract the current post text first.');
  const title=$('tgeXTitle').value.trim(),link=importProjectURL($('tgeXProject').value.trim());
  const category=$('tgeXCategory').value,platform=$('tgeXPlatform').value,genre1=$('tgeXGenre').value;
  const video_link=$('tgeXVideo').value.trim();
  if(!title||title.length>250||!category||!platform||!genre1||!projectKey(link))throw Error('Review all required fields and enter a valid project URL.');
  if(video_link&&!projectKey(video_link))throw Error('Invalid video link.');
  const release_platforms=[...$('tgeXPlatforms').querySelectorAll('input:checked')].map(c=>({id:releaseId(c.value),label:c.value,classification:c.value==='Browser'?'hosted':'downloadable',verification:'manual',evidence_url:parsed.source_x_post||''}));
  return {title,category,platform,genre1,genre2:$('tgeXGenre2').value,link,video_link,release_platforms,notes:$('tgeXNotes').value.trim(),
   source_x_post:parsed.source_x_post,source_import:'x-text',series:'',collection:category==='decompilations-recompilations'?$('tgeXCollection').value:'',ai_usage:'',weight:'',hidden:false,show_in_recent:$('tgeXRecent').checked,image:'',date_added:''};
 }
 async function save(publish){
  if(busy)return;
  let staged=false,record;
  setBusy(true);
  try{
   record=readEntry();
   if(publish&&!(await publishAllowed()))throw Error('Live publishing is disabled or this is a preview. Import as draft instead.');
   status('Checking current catalogue and local drafts…');
   const file=$('tgeXArtwork').files[0]||null;
   const latest=await bridge.latestPublished(),all=[...latest,...bridge.localRecords()];
   if(record.collection){
    const fresh=await bridge.latestCollections();
    if(!fresh.some(c=>c.slug===record.collection))throw Error('The selected collection no longer exists. Extract fields again and review.');
   }
   const duplicate=findDuplicate(all,record);
   if(duplicate)throw Error('Already listed: '+duplicate.title+' (ID '+duplicate.id+'). No entry created or overwritten.');
   // A website alias must not silently bypass a known repository duplicate.
   // If the source text only shows a truncated GitHub prefix, do not guess
   // which repository it points to: require a complete distinct GitHub link.
   const possible=findTruncatedProjectMatches(all,parsed);
   const sourceDuplicate=parsed.link&&projectKey(parsed.link).startsWith('github.com/')
     ?findDuplicate(all,{link:parsed.link}):null;
   if(!projectKey(record.link).startsWith('github.com/')&&(possible.length||sourceDuplicate))
    throw Error('Possible duplicate of '+(sourceDuplicate?.title||possible[0].title)+'. Paste the full GitHub link to confirm a distinct project; no entry was created.');
   verifiedRecords=all;
   const unique=titleEdited||existingProject
    ?uniqueGameTitle(record.title,all,record.collection)
    :nextCollectionGameTitle(parsed.title,all,record.collection);
   if(unique!==record.title){
    $('tgeXTitle').value=unique;
    status('The catalogue or local drafts have changed. Suggested next title: '+unique+'. Review it and press Import again.');
    return;
   }
   if(publish&&!confirm('Publish '+record.title+' to the LIVE Gaming Emporium? This creates one new game and triggers deployment.')){status('Publication cancelled.');return;}
   record.id=Math.max(0,...all.map(g=>Number(g.id)).filter(Number.isSafeInteger))+1;
   await bridge.stage(record,file);staged=true;
   if(!publish){status('Saved one local draft. Review & Publish will list it; nothing was published.');$('tgeXFields').hidden=true;return;}
   const req={type:'game',action:'create',record};
   if(record.image){
    req.imageUpload=await window.tgeGetImageUpload?.(record.image);
    if(!req.imageUpload)throw Error('Artwork could not be verified.');
   }
   status('Publishing this game through the existing authenticated publisher…');
   const result=await post(publisher,req);
   if(result.id!==record.id||result.record?.source_import!=='x-text'||result.record?.source_x_post!==record.source_x_post||String(result.record?.collection||'')!==record.collection)throw Error('Publication could not be verified. Check Review & Publish before retrying.');
   status('Published to GitHub: '+record.title+'. The website deployment may take a few minutes. Do not republish.');
   if(record.image)try{await window.tgeClearPendingImage?.(record.image)}catch{}
   $('tgeXFields').hidden=true;
  }catch(e){status((staged?'Draft saved. Publication not confirmed; check Review & Publish before retrying. ':'')+e.message);}
  finally{setBusy(false);}
 }
 open.onclick=()=>{reset();status('');$('tgeXUrl').value='';$('tgeXText').value='';canPublish=false;dlg.showModal();};
 $('tgeXClose').onclick=()=>dlg.close();
 dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 for(const id of ['tgeXUrl','tgeXText'])$(id).addEventListener('input',()=>{reset();status('');});
 $('tgeXTitle').addEventListener('input',()=>{titleEdited=true;});
 $('tgeXCategory').addEventListener('change',()=>{if(parsed){showCollections();suggestTitle();}});
 $('tgeXCollection').addEventListener('change',()=>{
  const selected=verifiedCollections.find(c=>c.slug===$('tgeXCollection').value);
  $('tgeXCollectionHint').textContent=selected?'Selected: '+selected.name+(selected.enabled===false?' (currently hidden).':'.'):'This game will appear as a standalone entry.';
  suggestTitle();
 });
 $('tgeXParse').onclick=()=>load();
 $('tgeXDraft').onclick=()=>save(false);$('tgeXPublish').onclick=()=>save(true);
}

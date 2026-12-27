import {parsePost,postId,projectKey,canonicalProject,findDuplicate,releaseId} from './x-import-core.js';
const $=id=>document.getElementById(id);
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el};
const api='/admin/game-manager/x-import';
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
 <p class="muted">Import one of your @TheEmporium83 gaming posts. Review extracted details before saving or publishing.</p>
 <div class="field"><label for="tgeXUrl">X post URL</label><input id="tgeXUrl" type="url" placeholder="https://x.com/TheEmporium83/status/…"></div>
 <button type="button" class="primary" id="tgeXFetch">Fetch post</button>
 <details id="tgeXPasteBox"><summary>Paste post text instead (no X API credits)</summary><div class="field"><label for="tgeXText">Full post text</label><textarea id="tgeXText" rows="5" style="width:100%;font:inherit"></textarea></div><button id="tgeXParse" type="button">Extract fields</button></details>
 <p id="tgeXStatus" role="status" aria-live="polite" style="white-space:pre-wrap;overflow-wrap:anywhere"></p>
 <section id="tgeXFields" hidden>
 <div class="formgrid">
 <div class="field"><label for="tgeXTitle">Game title *</label><input id="tgeXTitle" maxlength="250"></div>
 <div class="field"><label for="tgeXCategory">Category *</label><select id="tgeXCategory"></select></div>
 <div class="field" style="grid-column:1/-1"><label for="tgeXProject">Project URL *</label><input id="tgeXProject" type="url" list="tgeXLinks"><datalist id="tgeXLinks"></datalist></div>
 <div class="field"><label for="tgeXPlatform">Original platform *</label><select id="tgeXPlatform"></select></div>
 <div class="field"><label for="tgeXGenre">Genre *</label><select id="tgeXGenre"></select></div>
 <div class="field"><label for="tgeXGenre2">Second genre</label><select id="tgeXGenre2"></select></div>
 <div class="field"><label for="tgeXVideo">Video link</label><input id="tgeXVideo" type="url"></div>
 </div>
 <fieldset><legend>Playable native release platforms</legend><p class="muted">Confirm actual playable releases. Planned, experimental, source-only and compatibility-only builds are not automatically selected.</p><div id="tgeXPlatforms" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:5px;max-height:180px;overflow:auto"></div></fieldset>
 <p id="tgeXCaveat" class="muted"></p>
 <div class="field"><label for="tgeXNotes">Write-up / notes</label><textarea id="tgeXNotes" rows="4" maxlength="12000" style="width:100%;font:inherit"></textarea></div>
 <fieldset><legend>Artwork (optional)</legend><div id="tgeXPhotos"></div><div class="field"><label for="tgeXArtwork">Or upload your own image</label><input id="tgeXArtwork" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></div><p class="muted">Selected image is centre-cropped to 600 × 600 WebP; otherwise the usual placeholder is used.</p></fieldset>
 <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input id="tgeXRecent" type="checkbox" checked style="width:auto"> Show in Recent Additions</label>
 <div class="actions"><button id="tgeXDraft" type="button">Import as Draft</button><button id="tgeXPublish" type="button" class="primary" disabled>Import &amp; Publish</button></div>
 </section><button id="tgeXClose" type="button">Close</button>`;
 document.body.append(dlg);
 let parsed=null, photos=[], busy=false, canPublish=false, loadedId='';
 const status=msg=>$('tgeXStatus').textContent=msg;
 function setBusy(value){
  busy=value;
  for(const id of ['tgeXFetch','tgeXParse','tgeXDraft','tgeXClose','tgeXUrl','tgeXText'])$(id).disabled=value;
  $('tgeXPublish').disabled=value||!canPublish;
 }
 function reset(){
  parsed=null;photos=[];loadedId='';$('tgeXFields').hidden=true;$('tgeXPhotos').replaceChildren();$('tgeXArtwork').value='';$('tgeXPublish').disabled=true;
 }
 function show(entry,images){
  parsed=entry;loadedId=postId(entry.source_x_post);photos=images;
  $('tgeXTitle').value=entry.title;
  options('tgeXCategory','f_category',entry.category);
  options('tgeXPlatform','f_platform',entry.platform);
  options('tgeXGenre','f_genre1',entry.genre1);
  options('tgeXGenre2','f_genre2',entry.genre2);
  $('tgeXProject').value=entry.link;$('tgeXVideo').value=entry.video_link;$('tgeXNotes').value=entry.notes;
  $('tgeXLinks').replaceChildren(...entry.projectLinks.map(link=>new Option(link,link)));
  const selected=new Set(entry.release_platforms.map(p=>p.id));
  const box=$('tgeXPlatforms');box.replaceChildren();
  const names=[...new Set([...bridge.releaseRegistry(),...entry.release_platforms.map(p=>p.label),...entry.uncertain])];
  for(const name of names){
   const label=make('label'),check=make('input');check.type='checkbox';check.style.width='auto';check.value=name;check.checked=selected.has(releaseId(name));label.append(check,document.createTextNode(' '+name));box.append(label);
  }
  $('tgeXCaveat').textContent=entry.uncertain.length?'Requires manual verification: '+entry.uncertain.join(', ')+'. Check only if you have confirmed a playable release.':'Check that the listed release platforms are correct.';
  const imageBox=$('tgeXPhotos');imageBox.replaceChildren();
  const none=make('label');const no=make('input');no.type='radio';no.name='tgeXPhoto';no.value='';no.style.width='auto';no.checked=true;none.append(no,document.createTextNode(' No X photo'));imageBox.append(none);
  for(const [i,url] of photos.entries()){
   const label=make('label'),radio=make('input');radio.type='radio';radio.name='tgeXPhoto';radio.value=String(i);radio.style.width='auto';
   const image=make('img');image.src=url;image.alt='Photo '+(i+1);image.loading='lazy';image.referrerPolicy='no-referrer';image.style.cssText='width:82px;height:82px;object-fit:cover;vertical-align:middle;border-radius:6px;margin:6px';
   label.append(radio,image);imageBox.append(label);
  }
  $('tgeXFields').hidden=false;
 }
 async function load(usePaste){
  if(busy)return;
  reset();setBusy(true);
  try{
   const url=$('tgeXUrl').value;
   if(!postId(url))throw Error('Paste a valid X post link from @TheEmporium83.');
   status(usePaste?'Extracting fields…':'Fetching the full X post…');
   let result=usePaste?{text:$('tgeXText').value,photos:[]} : await post(api,{url});
   const entry=parsePost(result.text,url);show(entry,result.photos||[]);
   const latest=await bridge.latestPublished();
   const duplicate=findDuplicate([...latest,...bridge.localRecords()],entry);
   canPublish=await publishAllowed();
   status(duplicate?'Already listed: '+duplicate.title+' (ID '+duplicate.id+'). This importer will not overwrite it.':
      'Fields extracted. Review the project link, category, platform, genre, playable releases and artwork before saving.'+
      (canPublish?'':' Live publishing is unavailable on this hostname or server configuration; drafts are safe.'));
  }catch(e){status(e.message);$('tgeXPasteBox').open=true;}
  finally{setBusy(false);}
 }
 function readEntry(){
  if(!parsed||postId($('tgeXUrl').value)!==loadedId)throw Error('Fetch or extract the current post first.');
  const title=$('tgeXTitle').value.trim(),link=canonicalProject($('tgeXProject').value.trim());
  const category=$('tgeXCategory').value,platform=$('tgeXPlatform').value,genre1=$('tgeXGenre').value;
  const video_link=$('tgeXVideo').value.trim();
  if(!title||title.length>250||!category||!platform||!genre1||!projectKey(link))throw Error('Review all required fields and enter a valid project URL.');
  if(video_link&&!projectKey(video_link))throw Error('Invalid video link.');
  const release_platforms=[...$('tgeXPlatforms').querySelectorAll('input:checked')].map(c=>({id:releaseId(c.value),label:c.value,classification:c.value==='Browser'?'hosted':'downloadable',verification:'manual',evidence_url:parsed.source_x_post}));
  return {title,category,platform,genre1,genre2:$('tgeXGenre2').value,link,video_link,release_platforms,notes:$('tgeXNotes').value.trim(),
   source_x_post:parsed.source_x_post,series:'',collection:'',ai_usage:'',weight:'',hidden:false,show_in_recent:$('tgeXRecent').checked,image:'',date_added:''};
 }
 async function artwork(){
  const local=$('tgeXArtwork').files[0];if(local)return local;
  const value=dlg.querySelector('input[name=tgeXPhoto]:checked')?.value;
  if(value===undefined||value==='')return null;
  const imageUrl=photos[Number(value)];
  if(!imageUrl)throw Error('Select valid artwork.');
  const r=await fetch(api,{...sameOrigin,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({imageUrl})});
  if(!r.ok)throw Error('Could not retrieve X photo. Select no photo or upload an image manually.');
  const blob=await r.blob();return new File([blob],'x-artwork',{type:blob.type});
 }
 async function save(publish){
  if(busy)return;
  let staged=false,record;
  setBusy(true);
  try{
   record=readEntry();
   if(publish&&!(await publishAllowed()))throw Error('Live publishing is disabled or this is a preview. Import as draft instead.');
   if(publish&&!confirm('Publish '+record.title+' to the LIVE Gaming Emporium? This creates one new game and triggers deployment.'))return;
   status('Checking current catalogue and local drafts…');
   const file=await artwork();
   const latest=await bridge.latestPublished(),all=[...latest,...bridge.localRecords()];
   const duplicate=findDuplicate(all,record);
   if(duplicate)throw Error('Already listed: '+duplicate.title+' (ID '+duplicate.id+'). No entry created or overwritten.');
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
   if(result.id!==record.id||result.record?.source_x_post!==record.source_x_post)throw Error('Publication could not be verified. Check Review & Publish before retrying.');
   status('Published to GitHub: '+record.title+'. The website deployment may take a few minutes. Do not republish.');
   if(record.image)try{await window.tgeClearPendingImage?.(record.image)}catch{}
   $('tgeXFields').hidden=true;
  }catch(e){status((staged?'Draft saved. Publication not confirmed; check Review & Publish before retrying. ':'')+e.message);}
  finally{setBusy(false);}
 }
 open.onclick=()=>{reset();status('');$('tgeXUrl').value='';$('tgeXText').value='';$('tgeXPasteBox').open=false;canPublish=false;dlg.showModal();};
 $('tgeXClose').onclick=()=>dlg.close();
 dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 $('tgeXUrl').addEventListener('input',()=>{reset();status('');});
 $('tgeXFetch').onclick=()=>load(false);$('tgeXParse').onclick=()=>load(true);
 $('tgeXDraft').onclick=()=>save(false);$('tgeXPublish').onclick=()=>save(true);
}

const version=new URL(import.meta.url).searchParams.get('v')||'1';
const {parsePost,postId,projectKey,importProjectURL,isSourceRepositoryURL,findDuplicate,findTruncatedProjectMatches,suggestKnownGithubSource,releaseId,matchCollection,findRelatedProjects,nextCollectionGameTitle,planReviewedEntries,categoryUsesPlatforms,publishPreparedEntries,seriesNameKey,importSeriesChoices,searchImportSeries,suggestImportSeries,suggestImportGenre,franchiseGenreDefaults}=await import('./x-import-core.js?v='+encodeURIComponent(version));
const $=id=>document.getElementById(id);
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el};
const publisher='/admin/game-manager/publish';
const sameOrigin={credentials:'same-origin',cache:'no-store'};
const production=()=>['thegamingemporium.com','www.thegamingemporium.com'].includes(location.hostname);
async function requestJSON(url,options={}){
 const response=await fetch(url,{...sameOrigin,...options});
 let result;try{result=await response.json()}catch{throw Error('The server did not return a valid response. Check your Manager sign-in and retry.');}
 if(!response.ok||!result.ok)throw Error(result.message||'Request failed (HTTP '+response.status+').');
 return result;
}
const post=(url,body)=>requestJSON(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function options(target,sourceId,selected){
 target.replaceChildren(new Option('— Select —',''));
 for(const item of $(sourceId).options){
  if(item.value&&!Array.from(target.options).some(o=>o.value===item.value))target.append(new Option(item.textContent,item.value));
 }
 target.value=selected||'';
}
async function publishingStatus(){
 if(!production())return {enabled:false,reason:'Live publishing is available only in the live Manager at thegamingemporium.com. Save drafts here instead.'};
 try{
  const p=await requestJSON(publisher);
  return p.enabled===true&&p.branch==='main'?{enabled:true,reason:''}:{enabled:false,reason:'Live publishing is not enabled for the approved production branch. You can save drafts instead.'};
 }catch{return {enabled:false,reason:'Unable to verify live publishing. Check your Manager sign-in and try again, or save drafts.'};}
}
const categoryNames={'decompilations-recompilations':'Decompilations & Recompilations','android-ports':'Android Ports','vr-ports':'VR Ports','fan-games':'Fan Games & Homebrew','console-ports':'Console To Console Ports'};
const categoryLabel=value=>{
 const label=[...$('f_category').options].find(o=>o.value===value)?.textContent;
 return categoryNames[value]||(label&&label!==value?label:String(value||'').replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()));
};
export function mountXImporter(bridge){
 const bar=document.querySelector('main.wrap .tabs');
 if(!bar||$('tgeXImportOpen'))return;
 const open=make('button','🔗 Import from X');open.id='tgeXImportOpen';open.type='button';open.style.margin='10px 8px 10px 0';bar.insertAdjacentElement('afterend',open);
 const dlg=make('dialog');dlg.id='tgeXDialog';
 dlg.style.cssText='width:min(calc(100vw - 20px),680px);max-width:680px;box-sizing:border-box;max-height:92vh;max-height:92dvh;overflow-y:auto;overflow-x:hidden;background:#142239;color:#fff;border:1px solid #415574;border-radius:12px;padding:18px';
 dlg.innerHTML=`<style>
 #tgeXDialog [hidden]{display:none!important}
 #tgeXDialog *,#tgeXDialog *:before,#tgeXDialog *:after{box-sizing:border-box}
 #tgeXDialog .x-review-card{min-width:0}
 #tgeXDialog .x-review-card .formgrid{gap:12px}
 #tgeXDialog .x-review-card .field{margin:8px 0}
 #tgeXDialog .x-review-card input:not([type=checkbox]),#tgeXDialog .x-review-card textarea,#tgeXDialog .x-review-card select{min-width:0;width:100%;font-size:16px}
 #tgeXDialog .x-review-card fieldset{margin:16px 0;padding:14px;min-width:0}
 #tgeXDialog .x-release-grid,#tgeXAdditionalCategories{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}
 #tgeXDialog .x-release-grid label,#tgeXAdditionalCategories label{display:flex;align-items:flex-start;gap:8px;padding:5px 0;overflow-wrap:anywhere;line-height:1.35}
 #tgeXDialog input[type=checkbox]{width:auto;flex:none;margin-top:3px}
 #tgeXDialog summary{cursor:pointer;padding:12px 0;font-weight:600;line-height:1.5}
 #tgeXDialog #tgeXNav{position:sticky;top:0;z-index:3;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;background:#142239;padding:10px 0;border-bottom:1px solid #415574;touch-action:pan-y pinch-zoom}
 #tgeXDialog #tgeXNav button{min-height:44px;padding:8px 12px}
 #tgeXDialog #tgeXNavStatus{text-align:center;overflow-wrap:anywhere;line-height:1.35;font-size:14px}
 #tgeXDialog #tgeXCards{touch-action:pan-y pinch-zoom}
 #tgeXDialog .x-art-preview{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:12px 0}
 #tgeXDialog .x-art-preview img{width:96px;height:96px;border-radius:8px;object-fit:contain;background:#0d1728;border:1px solid #415574}
 #tgeXDialog .x-art-preview span{overflow-wrap:anywhere;flex:1;min-width:100px}
 #tgeXDialog .x-form-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}
 #tgeXDialog .x-form-actions button,#tgeXClose{min-height:44px}
 #tgeXDialog .x-category-chooser{border-bottom:1px solid #415574;margin:8px 0 16px}
 #tgeXDialog .x-selection{border:1px solid #415574;border-radius:8px;margin:12px 0;padding:12px;min-width:0}
 #tgeXDialog .x-selection legend{font-weight:600;padding:0 6px}
 #tgeXDialog .x-selection label{display:flex;align-items:flex-start;gap:10px;padding:8px 0;line-height:1.4;overflow-wrap:anywhere;cursor:pointer}
 #tgeXDialog .x-selection p{margin:8px 0 0}
 #tgeXDialog .x-card-status{overflow-wrap:anywhere}
 #tgeXDialog .x-validation-error{border:1px solid #ff9a9a;border-radius:8px;padding:10px;background:#401f2a;color:#ffe4e4;overflow-wrap:anywhere;margin:6px 0;line-height:1.45}
 #tgeXDialog [aria-invalid="true"]{border:2px solid #ff9a9a;outline:1px solid #ff9a9a}
 #tgeXDialog #tgeXActionStatus[role="alert"]{border:1px solid #ff9a9a;border-radius:8px;background:#401f2a;color:#ffe4e4;padding:12px}

 #tgeXDialog .x-series-matches{display:grid;gap:4px;max-height:220px;overflow:auto;overscroll-behavior:contain;border:1px solid #415574;border-radius:8px;padding:5px;margin:6px 0}
 #tgeXDialog .x-series-matches button{min-height:42px;width:100%;text-align:left;overflow-wrap:anywhere;white-space:normal}
 #tgeXDialog .x-series-matches p{margin:6px}
 #tgeXDialog .x-collection-suggestion{margin:12px 0;padding:12px;border:1px solid #d5a44c;border-radius:8px;background:#3b2c16;color:#ffe5ae;overflow-wrap:anywhere;line-height:1.45}
 #tgeXDialog .x-collection-suggestion p{margin:6px 0}
 #tgeXDialog .x-collection-suggestion ul{margin:8px 0;padding-left:22px}
 #tgeXDialog .x-collection-suggestion li+li{margin-top:5px}
 @media(max-width:600px){
  #tgeXDialog{padding:14px}
  #tgeXDialog .x-review-card .formgrid{grid-template-columns:minmax(0,1fr);gap:8px}
  #tgeXDialog .x-review-card .field{margin:7px 0}
  #tgeXDialog .x-review-card fieldset{padding:12px}
  #tgeXDialog .x-release-grid,#tgeXAdditionalCategories{grid-template-columns:repeat(auto-fit,minmax(125px,1fr))}
  #tgeXDialog #tgeXNav{gap:6px}
  #tgeXDialog #tgeXNav button{padding:8px}
  #tgeXDialog .x-form-actions button{flex:1 1 155px}
 }
 </style>
 <h2>Import from X</h2>
 <details id="tgeXSource" open>
 <summary>Gaming write-up</summary>
 <p class="muted">Paste your gaming write-up to auto-fill the game details. No X API, subscription or credits are required.</p>
 <div class="field"><label for="tgeXText">Full post text *</label><textarea id="tgeXText" rows="7" style="width:100%;font:inherit" placeholder="Paste your gaming write-up here…"></textarea></div>
 <div class="field"><label for="tgeXUrl">X post URL (optional)</label><input id="tgeXUrl" type="url" placeholder="https://x.com/TheEmporium83/status/…"></div>
 <button type="button" class="primary" id="tgeXParse">Extract fields</button>
 </details>
 <p id="tgeXStatus" role="status" aria-live="polite" style="white-space:pre-wrap;overflow-wrap:anywhere"></p>
 <section id="tgeXFields" hidden>
 <div id="tgeXNav" hidden>
  <button id="tgeXPrev" type="button" aria-label="Previous category">‹ Previous</button>
  <strong id="tgeXNavStatus" aria-live="polite"></strong>
  <button id="tgeXNext" type="button" aria-label="Next category">Next ›</button>
 </div>
 <fieldset class="x-selection">
 <legend id="tgeXSelectionCount">Entries to import</legend>
 <label><input id="tgeXIncludePrimary" type="checkbox" checked><span id="tgeXPrimaryLabel"></span></label>
 <div id="tgeXPreparedCategories"></div>
 <p id="tgeXSelectionHint" class="muted" aria-live="polite">Only checked categories will be saved or published.</p>
 </fieldset>
 <details class="x-category-chooser" id="tgeXCategoryChooser">
 <summary id="tgeXCategorySummary">Add more categories / review plan</summary>
 <div id="tgeXAdditionalCategories"></div>
 <div id="tgeXCategoryPlan" aria-live="polite"></div>
 </details>
 <div id="tgeXCards"></div>
 <div class="x-form-actions"><button id="tgeXDraft" type="button">Import as Draft</button><button id="tgeXPublish" type="button" class="primary" disabled>Import &amp; Publish</button></div>
 <p id="tgeXPublishHint" class="muted" style="overflow-wrap:anywhere"></p>
 </section><p id="tgeXActionStatus" role="status" aria-live="polite" style="white-space:pre-wrap;overflow-wrap:anywhere" hidden></p><button id="tgeXClose" type="button" style="margin-top:14px">Close</button>`;
 document.body.append(dlg);
 const customOriginalPlatforms=new Set();
 let parsed=null,busy=false,publishState={enabled:false,reason:''},loadedText='',loadedUrl='',verifiedGames=[],verifiedCollections=[],verifiedDrafts=[],verifiedRecords=[],additionalSelected=new Set(),primary=null,active=null,extras=new Map(),sequence=0;
 const status=msg=>$('tgeXStatus').textContent=msg;
 function saveStatus(msg,error=false){
  status(msg);
  const notice=$('tgeXActionStatus');notice.textContent=msg;notice.hidden=!msg;
  notice.setAttribute('role',error?'alert':'status');
  notice.setAttribute('aria-live',error?'assertive':'polite');
 }
 function revealActionStatus(){
  const notice=$('tgeXActionStatus');
  if(!notice.hidden)notice.scrollIntoView({block:'center',behavior:'auto'});
 }
 const field=(card,name)=>card.el.querySelector('[data-x-field="'+name+'"]');
 const categoryOf=card=>field(card,'Category').value;
 function clearCardValidation(card){
  const error=card.validationError;if(!error)return;
  error.control.removeAttribute('aria-invalid');
  if(error.description===null)error.control.removeAttribute('aria-describedby');
  else error.control.setAttribute('aria-describedby',error.description);
  error.notice.remove();card.validationError=null;
 }
 function revealCardValidation(error){
  const card=error.reviewCard,control=card&&error.fieldName&&field(card,error.fieldName);
  if(!control){revealActionStatus();return;}
  // Controls are enabled again before focusing. Reveal the exact field and
  // its explanation, not the top of the selected category on a small screen.
  active=card;renderNavigation();clearCardValidation(card);
  const notice=make('p',error.message);notice.id=control.id+'-error';notice.className='x-validation-error';notice.setAttribute('role','alert');
  const description=control.getAttribute('aria-describedby');
  control.insertAdjacentElement('afterend',notice);
  control.setAttribute('aria-describedby',[description,notice.id].filter(Boolean).join(' '));
  control.setAttribute('aria-invalid','true');card.validationError={control,notice,description,name:error.fieldName};
  control.focus({preventScroll:true});
  notice.scrollIntoView({block:'center',behavior:'auto'});
 }
 const allCards=()=>[...(primary?[primary]:[]),...extras.values()];
 function selectedCards(){
  if(!primary)return [];
  return [...($('tgeXIncludePrimary').checked?[primary]:[]),...[...extras].filter(([category])=>category!==categoryOf(primary)&&additionalSelected.has(category)).map(([,card])=>card)];
 }
 function updateButtons(){
  const cards=selectedCards(),index=cards.indexOf(active);
  $('tgeXPrev').disabled=busy||index<=0;
  $('tgeXNext').disabled=busy||index<0||index>=cards.length-1;
  // A fresh server-side authorisation check is mandatory before every write.
  // On the live host, allow a retry if the initial status request failed.
  $('tgeXPublish').disabled=busy||!production()||!cards.length;
  $('tgeXPublish').textContent=cards.length>1?'Import & Publish all selected':'Import & Publish';
  $('tgeXPublishHint').textContent=publishState.reason||(cards.length>1?'Publish all selected new entries after one confirmation.':'');
  $('tgeXDraft').disabled=busy||!cards.length;
  $('tgeXDraft').textContent=cards.length>1?'Import all selected as drafts':'Import as Draft';
 }
 function setBusy(value){
  busy=value;
  for(const el of dlg.querySelectorAll('input,select,textarea,button'))el.disabled=value||el.hasAttribute('data-x-fixed');
  updateButtons();
 }
 function releasePreview(card){
  if(card.previewURL){URL.revokeObjectURL(card.previewURL);card.previewURL='';}
 }
 function reset(){
  for(const card of allCards())releasePreview(card);
  parsed=null;loadedText='';loadedUrl='';publishState={enabled:false,reason:''};verifiedGames=[];verifiedCollections=[];verifiedDrafts=[];verifiedRecords=[];additionalSelected=new Set();primary=null;active=null;extras=new Map();sequence=0;
  $('tgeXActionStatus').textContent='';$('tgeXActionStatus').hidden=true;$('tgeXActionStatus').setAttribute('role','status');$('tgeXActionStatus').setAttribute('aria-live','polite');
  $('tgeXIncludePrimary').checked=true;$('tgeXPrimaryLabel').textContent='';$('tgeXPreparedCategories').replaceChildren();$('tgeXAdditionalCategories').replaceChildren();$('tgeXCategoryPlan').replaceChildren();$('tgeXCards').replaceChildren();$('tgeXFields').hidden=true;$('tgeXCategoryChooser').open=false;$('tgeXSource').open=true;updateButtons();
 }
 function baseTitle(card){return parsed?.categoryTitles?.[categoryOf(card)]||parsed?.title||'';}
 function collectionOptions(card){
  const select=field(card,'Collection'),hint=field(card,'CollectionHint'),category=categoryOf(card);
  const enabled=category==='decompilations-recompilations';
  field(card,'CollectionField').style.display=enabled?'':'none';
  select.replaceChildren(new Option('No collection',''));hint.textContent='';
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
 function availableSeries(){
  return importSeriesChoices([...(bridge.seriesChoices?.()||[]),...(parsed?.newSeriesNames||[])],verifiedGames,verifiedDrafts);
 }
 function assignSeries(card,name,automatic=false,refresh=true){
  if(card.validationError?.name==='SeriesSearch')clearCardValidation(card);
  card.seriesAuto=Boolean(name&&automatic);
  field(card,'Series').value=name;
  field(card,'SeriesSearch').value=name;
  field(card,'SeriesHint').textContent=name?(automatic?'Existing series automatically selected: '+name+'. You can change or remove it.':'Selected: '+name):'No series selected.';
  field(card,'SeriesMatches').hidden=true;
  if(refresh){
   // Choosing either franchise explicitly applies the requested genre pair.
   const genre=franchiseGenreDefaults({series:name},[...field(card,'Genre').options].filter(o=>o.value).map(o=>({value:o.value,label:o.textContent})));
   if(genre&&[...field(card,'Genre2').options].some(o=>o.value===genre.genre2)){
    field(card,'Genre').value=genre.genre1;field(card,'Genre2').value=genre.genre2;
    field(card,'GenreHint').hidden=false;
    field(card,'GenreHint').textContent='Selected RPG and Creature Collector using the franchise rule. Review or change if needed.';
   }
   refreshPlan();
  }
 }
 function applySeriesSuggestion(card,suggestion){
  assignSeries(card,suggestion?.selected||'',true,false);
  if(!suggestion?.selected&&suggestion?.matches?.length)field(card,'SeriesHint').textContent='Multiple possible series: '+suggestion.matches.slice(0,6).join(', ')+'. Select the correct series, or leave unassigned.';
 }
 function showSeriesMatches(card){
  const input=field(card,'SeriesSearch'),box=field(card,'SeriesMatches');
  const matches=searchImportSeries(availableSeries(),input.value);
  box.replaceChildren();
  const add=(name,label=name,select=()=>assignSeries(card,name))=>{
   const button=make('button',label);button.type='button';
   button.addEventListener('pointerdown',e=>e.preventDefault());
   button.addEventListener('click',select);
   box.append(button);
  };
  add('','— No series —');
  const requested=input.value.trim().replace(/\s+/g,' ');
  const exact=matches.some(name=>seriesNameKey(name)===seriesNameKey(requested));
  if(requested&&requested.length<=250&&!exact)add(requested,'Use new series: '+requested,()=>{
   // A new name is an explicit choice, never inferred from unconfirmed
   // search text. It becomes a catalogue series only when a game is saved.
   parsed.newSeriesNames=importSeriesChoices([...(parsed.newSeriesNames||[]),requested]);
   assignSeries(card,requested);
  });
  for(const name of matches.slice(0,30))add(name);
  if(!matches.length)box.append(make('p','No existing match. Choose the new series name above or No series.'));
  else if(matches.length>30)box.append(make('p','Showing the first 30 of '+matches.length+' matches. Type to narrow the list.'));
  box.hidden=false;
 }
 function initSeriesPicker(card){
  const input=field(card,'SeriesSearch'),box=field(card,'SeriesMatches');
  applySeriesSuggestion(card,parsed?.seriesSuggestion);
  input.addEventListener('focus',()=>showSeriesMatches(card));
  input.addEventListener('input',()=>{
   // Searching never assigns a series or retains a previous hidden value.
   card.seriesAuto=false;field(card,'Series').value='';
   field(card,'SeriesHint').textContent=input.value.trim()?'Choose an existing series, use a new series name, or leave unassigned.':'No series selected.';
   showSeriesMatches(card);refreshPlan();
  });
  input.addEventListener('keydown',e=>{
   if(e.key==='Escape'){box.hidden=true;return;}
   if(e.key!=='Enter')return;
   e.preventDefault();
   const matches=searchImportSeries(availableSeries(),input.value);
   const exact=matches.find(name=>seriesNameKey(name)===seriesNameKey(input.value));
   if(!input.value.trim())assignSeries(card,'');
   else if(exact||matches.length===1)assignSeries(card,exact||matches[0]);
   else showSeriesMatches(card);
  });
 }
 function relatedTo(card){
  if(!parsed||categoryOf(card)!=='decompilations-recompilations')return [];
  const entry={category:categoryOf(card),link:importProjectURL(field(card,'Project').value),source_x_post:parsed.source_x_post,collection:field(card,'Collection').value};
  // Keep the normal duplicate warning authoritative when this project is
  // already listed, rather than suggesting a second listing for it.
  const related=findRelatedProjects(parsed.originalTitle,entry,verifiedGames,verifiedDrafts);
  return related.length&&findDuplicate(verifiedRecords,entry)?[]:related;
 }
 function showCollectionSuggestion(card){
  const box=field(card,'CollectionSuggestion'),related=relatedTo(card);
  box.replaceChildren();box.hidden=!related.length;
  if(!related.length)return;
  const selected=field(card,'Collection').value;
  box.append(make('strong',selected?'Related projects outside this collection':'Collection suggestion'));
  box.append(make('p',related.length+' other '+(related.length===1?'project':'projects')+' with a matching game title '+(related.length===1?'was':'were')+' found:'));
  const list=make('ul');
  for(const {record,localDraft} of related){
   const current=verifiedCollections.find(c=>c.slug===record.collection);
   const detail=(localDraft?' · Local draft':'')+(record.hidden?' · Hidden':'')+(record.collection?' · Collection: '+(current?.name||record.collection):' · No collection');
   list.append(make('li',record.title+' (ID '+record.id+')'+detail));
  }
  box.append(list);
  const hasCollection=related.some(({record})=>record.collection)||matchCollection(parsed.originalTitle,categoryOf(card),verifiedCollections,verifiedGames).matches.length;
  box.append(make('p',selected?'After saving, you can assign the related projects to this collection in the Games tab.':
   hasCollection?'Choose an existing collection above if appropriate. You can group any remaining projects from the Games tab.':
    'After saving, use Collections → + New Collection to create and publish a collection for this game, then assign these projects and the new entry to it.'));
 }
 function relatedSignature(reviewed){
  return JSON.stringify(reviewed.map(({card})=>[categoryOf(card),relatedTo(card).map(({record,localDraft})=>[record.id,record.title,record.collection||'',Boolean(record.hidden),localDraft])]));
 }
 function collectionReminder(reviewed,records){
  const card=reviewed.find(r=>r.record.category==='decompilations-recompilations'&&records.some(g=>g.category===r.record.category))?.card;
  if(!card||!relatedTo(card).length)return '';
  return ' Collection suggestion: '+relatedTo(card).map(({record})=>record.title).join(', ')+'. Review the related projects in the Games and Collections tabs.';
 }
 function suggestTitle(card){
  if(card.titleEdited)return;
  const duplicate=findDuplicate(verifiedRecords,{...parsed,category:categoryOf(card)});
  field(card,'Title').value=duplicate?baseTitle(card):nextCollectionGameTitle(baseTitle(card),verifiedRecords,field(card,'Collection').value);
 }
 function updateArt(card){
  releasePreview(card);
  const file=field(card,'Artwork').files[0]||null,box=field(card,'ArtPreview');
  box.hidden=!file;
  if(!file){field(card,'ArtImage').removeAttribute('src');field(card,'ArtName').textContent='';return;}
  card.previewURL=URL.createObjectURL(file);
  field(card,'ArtImage').src=card.previewURL;field(card,'ArtName').textContent=file.name;
 }
 function platformVisibility(card){
  const show=categoryUsesPlatforms(categoryOf(card));
  for(const name of ['PlatformField','ReleaseField','Caveat'])field(card,name).hidden=!show;
  const hint=field(card,'BuildHint');
  const androidSourceBuild=categoryOf(card)==='android-ports'&&parsed.sourceBuildTargets?.includes('Android');
  const androidReview=categoryOf(card)==='android-ports'&&parsed.availableUntested.includes('Android');
  const consoleReview=categoryOf(card)==='console-ports'&&parsed.reviewConsoleTargets?.length;
  hint.hidden=!androidSourceBuild&&!androidReview&&!consoleReview;
  hint.textContent=androidSourceBuild?'Android is explicitly supported through source builds. Building from source and checking playability are required; a ready-to-download native release is not confirmed.':androidReview?'Android is listed as an available native build, but the developer has not tested or verified it. Check the release before publishing.':
   consoleReview?'Experimental or unverified native console builds: '+parsed.reviewConsoleTargets.join(', ')+'. Listed as available; playability is not confirmed. Check the releases before publishing.':'';
 }
 function createCard(category,isPrimary){
  const suffix=isPrimary?'':'_'+(++sequence),id=name=>'tgeX'+name+suffix;
  const card={el:make('section'),titleEdited:false,previewURL:'',lastCategory:category};
  card.el.className='x-review-card';card.el.hidden=true;
  const node=(name)=>'id="'+id(name)+'" data-x-field="'+name+'"';
  card.el.innerHTML=`<p ${node('CardStatus')} class="muted x-card-status" hidden></p>
  <div class="formgrid">
  <div class="field"><label for="${id('Title')}">Game title *</label><input ${node('Title')} maxlength="250"></div>
  <div class="field"><label for="${id('Category')}">Category *</label><select ${node('Category')} ${isPrimary?'':'data-x-fixed disabled'}></select></div>
  <p ${node('HostHint')} class="muted" style="grid-column:1/-1" hidden></p>
  <p ${node('BuildHint')} class="muted" style="grid-column:1/-1" role="status" hidden></p>
  <div ${node('CollectionField')} style="grid-column:1/-1;display:none">
   <div class="field"><label for="${id('Collection')}">Collection (optional)</label><select ${node('Collection')}><option value="">No collection</option></select></div>
   <p ${node('CollectionHint')} class="muted"></p>
   <div ${node('CollectionSuggestion')} class="x-collection-suggestion" role="status" aria-live="polite" hidden></div>
  </div>
  <div class="field" style="grid-column:1/-1"><label for="${id('Project')}">Project URL *</label><input ${node('Project')} type="url" list="${id('Links')}"><datalist ${node('Links')}></datalist><p class="muted" ${node('LinkHint')}></p></div>
  <div class="field" ${node('PlatformField')}><label for="${id('Platform')}">Original platform *</label><button ${node('NewPlatform')} type="button" style="margin-bottom:6px">+ New</button><select ${node('Platform')}></select></div>
  <div class="field"><label for="${id('Genre')}">Genre *</label><select ${node('Genre')}></select><p ${node('GenreHint')} class="muted" aria-live="polite" hidden></p></div>
  <div class="field"><label for="${id('Genre2')}">Second genre</label><select ${node('Genre2')}></select></div>
  <div class="field" style="grid-column:1/-1"><label for="${id('SeriesSearch')}">Series (optional)</label><input ${node('SeriesSearch')} type="search" maxlength="250" autocomplete="off" placeholder="Search series (e.g. Halo)">
   <input ${node('Series')} type="hidden"><div ${node('SeriesMatches')} class="x-series-matches" hidden></div><p ${node('SeriesHint')} class="muted" aria-live="polite">No series selected.</p>
  </div>
  <div class="field"><label for="${id('Video')}">Video link</label><input ${node('Video')} type="url"></div>
  </div>
  <fieldset ${node('ReleaseField')}><legend>Playable native release platforms</legend><p class="muted">Confirm actual playable releases. Planned, untested, source-only and compatibility-only builds are not automatically selected. Experimental native console builds with current availability are also suggested for review.</p><div ${node('Platforms')} class="x-release-grid"></div></fieldset>
  <p ${node('Caveat')} class="muted"></p>
  <div class="field"><label for="${id('Notes')}">Write-up / notes</label><textarea ${node('Notes')} rows="4" maxlength="12000"></textarea></div>
  <fieldset><legend>Artwork (optional)</legend><div class="field"><label for="${id('Artwork')}">Upload artwork for this entry</label><input ${node('Artwork')} type="file" accept="image/jpeg,image/png,image/webp,image/avif"></div>
  <div ${node('ArtPreview')} class="x-art-preview" hidden><img ${node('ArtImage')} alt="Selected artwork preview"><span ${node('ArtName')}></span><button ${node('ClearArt')} type="button">Remove</button></div>
  <p class="muted">Artwork is resized proportionally and converted to WebP, like a normal Manager upload. The original framing is preserved in the saved image. Live cards may crop to fit their frame. Leave empty for the usual placeholder.</p></fieldset>
  <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input ${node('Recent')} type="checkbox" checked> Show in Recent Additions</label>`;
  $('tgeXCards').append(card.el);
  for(const type of ['input','change'])card.el.addEventListener(type,event=>{
   if(card.validationError?.control===event.target)clearCardValidation(card);
  });
  options(field(card,'Category'),'f_category',category);
  options(field(card,'Platform'),'f_platform',parsed.platform);
  const platformSelect=field(card,'Platform');
  for(const name of customOriginalPlatforms)
   if(![...platformSelect.options].some(o=>o.value.toLocaleLowerCase('en')===name.toLocaleLowerCase('en')))platformSelect.add(new Option(name,name));
  field(card,'NewPlatform').addEventListener('click',()=>{
   const value=prompt('New platform name:')?.trim();if(!value)return;
   if(value.length>250){alert('Platform name must be 250 characters or fewer.');return;}
   const key=value.toLocaleLowerCase('en');
   const existing=[...platformSelect.options].find(o=>o.value.toLocaleLowerCase('en')===key);
   const name=existing?.value||value;
   customOriginalPlatforms.add(name);
   // Make the new choice available to every category card without changing
   // any of their current selections. Future cards also receive the option.
   for(const other of allCards()){
    const select=field(other,'Platform');
    if(![...select.options].some(o=>o.value.toLocaleLowerCase('en')===key))select.add(new Option(name,name));
   }
   if(!existing&&![...platformSelect.options].some(o=>o.value===name))platformSelect.add(new Option(name,name));
   platformSelect.value=name;
   platformSelect.dispatchEvent(new Event('input',{bubbles:true}));
  });
  options(field(card,'Genre'),'f_genre1',parsed.genre1);
  const genreHint=field(card,'GenreHint');
  if(parsed.genreSuggestion?.reason&&field(card,'Genre').value){
   genreHint.hidden=false;
   genreHint.textContent=parsed.genreSuggestion.reason==='franchise rule'?'Selected RPG and Creature Collector using the franchise rule. Review or change if needed.':'Selected from existing catalogue entries ('+parsed.genreSuggestion.reason+'). Review or change if needed.';
  }
  field(card,'Genre').addEventListener('change',()=>{genreHint.hidden=true;});

  options(field(card,'Genre2'),'f_genre2',parsed.genre2);
  field(card,'Genre2').addEventListener('change',()=>{genreHint.hidden=true;});
  field(card,'Project').value=parsed.link;field(card,'Video').value=parsed.video_link;field(card,'Notes').value=parsed.notes;
  field(card,'Links').replaceChildren(...parsed.projectLinks.map(link=>new Option(link,link)));
  field(card,'LinkHint').textContent=parsed.knownSourceSuggested
   ?'Suggested the full GitHub source address already stored in the catalogue. The copied URL was shortened. Check whether this is the same project.'
   :parsed.ambiguousLinks?'Multiple equally suitable links found. Select the intended project URL.':
    parsed.link?'Selected '+parsed.linkKind+(parsed.truncatedLinks?'; shortened links were ignored.':'.'):
    'No complete project URL found. Paste the full source repository, release or official website link.';
  const hostHint=field(card,'HostHint');
  hostHint.hidden=!parsed.emulatorBased;
  hostHint.textContent=parsed.hostPlatforms.length?'Detected emulator host platform: '+parsed.hostPlatforms.join(', ')+'. This is not a native game release.':'Emulator-based project; no native game releases were detected.';
  const selected=new Set(parsed.release_platforms.map(p=>p.id));
  const names=[...new Set([...bridge.releaseRegistry(),...parsed.release_platforms.map(p=>p.label),...parsed.uncertain])];
  for(const name of names){
   const label=make('label'),check=make('input');check.type='checkbox';check.value=name;check.checked=selected.has(releaseId(name));label.append(check,document.createTextNode(' '+name));field(card,'Platforms').append(label);
  }
  field(card,'Caveat').textContent=[
   parsed.mixedSourceRecompilation?'The public download uses a processor core; the separate native recompilation is built from source. Verify native playable releases before selecting any platforms.':'',
   parsed.testedExperimental.length?'Experimental release with reported gameplay testing: '+parsed.testedExperimental.join(', ')+'. Selected for review; development limitations still apply.':'',
   parsed.experimentalConsoleBuilds?.length?'Experimental native console release selected for review: '+parsed.experimentalConsoleBuilds.join(', ')+'. Availability is reported, but gameplay is not independently confirmed. Untick if the project does not have a playable release.':'',
   parsed.uncertain.length?'Requires manual verification: '+parsed.uncertain.join(', ')+'. Check only if you have confirmed a playable release.':'Check that the listed release platforms are correct.'
  ].filter(Boolean).join(' ');
  collectionOptions(card);platformVisibility(card);suggestTitle(card);initSeriesPicker(card);
  field(card,'Title').addEventListener('input',()=>{card.titleEdited=true;refreshPlan();});
  field(card,'Category').addEventListener('change',()=>{
   // A selected additional card already owns its own fields/artwork. Do not
   // overwrite it when changing the primary dropdown.
   const next=categoryOf(card);
   if(isPrimary&&extras.has(next)){
    field(card,'Category').value=card.lastCategory;
    status('This category already has its own entry. Tick it in Entries to import and review that card instead.');
    return;
   }
   card.lastCategory=next;collectionOptions(card);platformVisibility(card);suggestTitle(card);renderCategoryChoices();renderNavigation();refreshPlan();
  });
  field(card,'Collection').addEventListener('change',()=>{
   const selectedCollection=verifiedCollections.find(c=>c.slug===field(card,'Collection').value);
   field(card,'CollectionHint').textContent=selectedCollection?'Selected: '+selectedCollection.name+(selectedCollection.enabled===false?' (currently hidden).':'.'):'This game will appear as a standalone entry.';
   suggestTitle(card);refreshPlan();
  });
  for(const name of ['Project','Platform','Genre','Genre2','Video','Notes','Recent','Platforms'])field(card,name).addEventListener('input',refreshPlan);
  field(card,'Artwork').addEventListener('change',()=>updateArt(card));
  field(card,'ClearArt').onclick=()=>{field(card,'Artwork').value='';updateArt(card);};
  return card;
 }
 function ensureExtras(){
  for(const category of additionalSelected)if(category!==categoryOf(primary)&&!extras.has(category))extras.set(category,createCard(category,false));
 }
 function renderCategoryChoices(){
  if(!primary)return;
  const base=categoryOf(primary),box=$('tgeXAdditionalCategories'),prepared=$('tgeXPreparedCategories');
  additionalSelected.delete(base);box.replaceChildren();prepared.replaceChildren();
  $('tgeXPrimaryLabel').textContent=base?categoryLabel(base):'Unclassified entry (choose a category below)';
  // Keep the included/excluded controls visible even when the category
  // chooser is collapsed. Unchecking a category only changes selection;
  // its filled-in card and original file input remain untouched.
  for(const [category] of extras){
   if(category===base)continue;
   const label=make('label'),check=make('input');check.type='checkbox';check.value=category;check.checked=additionalSelected.has(category);
   check.onchange=()=>{
    if(check.checked)additionalSelected.add(category);else additionalSelected.delete(category);
    renderNavigation();refreshPlan();
   };
   label.append(check,document.createTextNode(' '+categoryLabel(category)));prepared.append(label);
  }
  for(const item of $('f_category').options){
   if(!item.value||item.value===base||extras.has(item.value))continue;
   const label=make('label'),check=make('input');check.type='checkbox';check.value=item.value;
   check.onchange=()=>{
    if(!check.checked)return;
    additionalSelected.add(check.value);
    ensureExtras();renderCategoryChoices();renderNavigation();refreshPlan();
    [...prepared.querySelectorAll('input')].find(input=>input.value===check.value)?.focus({preventScroll:true});
   };
   label.append(check,document.createTextNode(' '+categoryLabel(item.value)));box.append(label);
  }
  if(!box.children.length)box.append(make('p','All available categories are already listed above.'));
 }
 function renderNavigation(scroll=false){
  const cards=selectedCards();
  if(!cards.includes(active))active=cards[0]||null;
  for(const card of allCards())card.el.hidden=card!==active;
  $('tgeXSelectionCount').textContent='Entries to import ('+cards.length+' selected)';
  $('tgeXSelectionHint').textContent=cards.length?'Only checked categories will be saved or published. Untick any you do not need.':'No categories selected. Tick at least one to continue.';
  $('tgeXNav').hidden=cards.length<2;
  $('tgeXNavStatus').textContent=active?(cards.indexOf(active)+1)+' of '+cards.length+' · '+categoryLabel(categoryOf(active)):'';
  updateButtons();
  if(scroll){
   const section=$('tgeXFields'),rect=section.getBoundingClientRect(),outer=dlg.getBoundingClientRect();
   dlg.scrollTo({top:Math.max(0,dlg.scrollTop+rect.top-outer.top-8),behavior:'auto'});
  }
 }
 function navigate(delta){
  if(busy)return;
  const cards=selectedCards(),next=cards[cards.indexOf(active)+delta];
  if(next){active=next;renderNavigation(true);}
 }
 function readCard(card){
  if(!parsed||$('tgeXUrl').value!==loadedUrl||$('tgeXText').value!==loadedText)throw Error('Extract the current post text first.');
  const val=name=>field(card,name).value.trim();
  const title=val('Title'),link=importProjectURL(val('Project')),category=val('Category'),platform=categoryUsesPlatforms(category)?val('Platform'):'',genre1=val('Genre'),video_link=val('Video');
  const invalid=(name,message)=>{const e=Error(message+(category?' ('+categoryLabel(category)+')':'')+'.');e.fieldName=name;throw e;};
  if(!title)invalid('Title','Enter a game title');
  if(title.length>250)invalid('Title','Game title must be 250 characters or fewer');
  if(!category)invalid('Category','Select a category');
  if(!projectKey(link)||link.length>2048)invalid('Project','Enter a valid complete project URL');
  if(categoryUsesPlatforms(category)&&!platform)invalid('Platform','Select the original platform');
  if(!genre1)invalid('Genre','Select the primary genre');
  if(video_link&&(!projectKey(video_link)||video_link.length>2048))invalid('Video','Enter a valid video URL or leave it blank');
  const series=val('Series');
  if(val('SeriesSearch')&&!series)invalid('SeriesSearch','Select a matching series, choose Use new series, or clear the series search');
  if(series.length>250)invalid('SeriesSearch','Series name must be 250 characters or fewer');
  const release_platforms=categoryUsesPlatforms(category)?[...field(card,'Platforms').querySelectorAll('input:checked')].map(c=>({id:releaseId(c.value),label:c.value,classification:c.value==='Browser'?'hosted':'downloadable',verification:'manual',evidence_url:parsed.source_x_post||''})):[];
  return {title,category,platform,genre1,genre2:val('Genre2'),link,video_link,release_platforms,notes:val('Notes'),source_x_post:parsed.source_x_post,source_import:'x-text',series,collection:category==='decompilations-recompilations'?val('Collection'):'',ai_usage:'',weight:'',hidden:false,show_in_recent:field(card,'Recent').checked,image:'',date_added:''};
 }
 function reviewedCards(focusInvalid=false){
  return selectedCards().map(card=>{
   try{return {record:readCard(card),baseTitle:baseTitle(card),automaticTitle:!card.titleEdited,card};}
   catch(e){if(focusInvalid){e.reviewCard=card;active=card;renderNavigation();}throw e;}
  });
 }
 function planSignature(plan){
  return JSON.stringify({entries:plan.entries.map(r=>[r.category,r.title,r.collection,r.series]),skipped:plan.skipped.map(s=>[s.category,s.record.id])});
 }
 function refreshPlan(){
  const box=$('tgeXCategoryPlan');box.replaceChildren();if(!parsed)return;
  updateButtons();
  for(const card of allCards()){field(card,'CardStatus').hidden=true;field(card,'CardStatus').textContent='';showCollectionSuggestion(card);}
  try{
   const reviewed=reviewedCards(),plan=planReviewedEntries(reviewed,verifiedRecords);
   if(plan.entries.length){
    box.append(make('p',plan.entries.length+' new '+(plan.entries.length===1?'entry':'entries')+' to prepare:'));
    const list=make('ul');
    for(const record of plan.entries){
     const card=reviewed.find(r=>r.record.category===record.category).card;
     const collection=verifiedCollections.find(c=>c.slug===record.collection);
     if(!card.titleEdited)field(card,'Title').value=record.title;
     else if(field(card,'Title').value!==record.title){field(card,'CardStatus').hidden=false;field(card,'CardStatus').textContent='Title already in use. This draft will be named '+record.title+'.';}
     list.append(make('li',categoryLabel(record.category)+': '+record.title+(collection?' — Collection: '+collection.name:'')+(record.series?' — Series: '+record.series:'')));
    }
    box.append(list);
   }
   for(const skip of plan.skipped){
    const card=reviewed.find(r=>r.record.category===skip.category).card;
    const message='Already listed — skip '+categoryLabel(skip.category)+': '+skip.record.title+' (ID '+skip.record.id+').';
    field(card,'CardStatus').hidden=false;field(card,'CardStatus').textContent=message;box.append(make('p',message));
   }
   if(!plan.entries.length&&!plan.skipped.length)box.append(make('p','Select at least one category.'));
   if(selectedCards().length>1)box.append(make('p','Each category has its own form and optional artwork. Swipe right for the next category, left for the previous one, or use Previous/Next. Save all selected as drafts or publish the reviewed new entries together on the live Manager.'));
  }catch(e){box.append(make('p',e.message||'Complete the required fields to preview entries.'));}
 }
 function show(entry){
  parsed={...entry,seriesSuggestion:suggestImportSeries(entry.originalTitle||entry.title,availableSeries(),verifiedGames,verifiedDrafts)};loadedText=$('tgeXText').value;loadedUrl=$('tgeXUrl').value;
  additionalSelected=new Set(entry.additionalCategories||[]);$('tgeXIncludePrimary').checked=true;
  primary=createCard(entry.category,true);ensureExtras();active=primary;
  renderCategoryChoices();$('tgeXFields').hidden=false;$('tgeXSource').open=false;renderNavigation();refreshPlan();
 }
 async function load(){
  if(busy)return;
  reset();setBusy(true);
  try{
   const url=$('tgeXUrl').value;
   if(url.trim()&&!postId(url))throw Error('If supplied, use a valid X post link from @TheEmporium83.');
   status('Extracting fields…');
   const choices=id=>[...$(id).options].filter(o=>o.value).map(o=>({value:o.value,label:o.textContent}));
   const entry=parsePost($('tgeXText').value,url,{category:choices('f_category'),platform:choices('f_platform'),genre:choices('f_genre1')});
   const [latest,collections]=await Promise.all([bridge.latestPublished(),bridge.latestCollections()]);
   verifiedGames=latest;verifiedCollections=collections;verifiedDrafts=bridge.localDraftRecords();verifiedRecords=[...latest,...bridge.localRecords()];
   const duplicate=findDuplicate(verifiedRecords,entry),possible=findTruncatedProjectMatches(verifiedRecords,entry);
   const suggestion=suggestKnownGithubSource(entry,latest);
   const seriesSuggestion=suggestImportSeries(entry.originalTitle||entry.title,importSeriesChoices(bridge.seriesChoices?.()||[],latest,verifiedDrafts),latest,verifiedDrafts);
   const genreSuggestion=suggestImportGenre({...entry,series:seriesSuggestion.selected},latest,choices('f_genre1'));
   show({...suggestion,genre1:genreSuggestion.genre1||entry.genre1,genre2:genreSuggestion.genre2??entry.genre2,genreSuggestion});setBusy(true);publishState=await publishingStatus();
   status(duplicate?'Already listed: '+duplicate.title+' (ID '+duplicate.id+'). That category will be skipped. Other selected categories can still be prepared.':
    possible.length?'Possible duplicate: a shortened GitHub link matches '+possible.map(g=>g.title+' (ID '+g.id+')').slice(0,5).join(', ')+(suggestion.knownSourceSuggested?'. Its full GitHub source address has been filled in from the catalogue. If this is a different project, paste its distinct complete GitHub URL before saving.':'. Paste the complete GitHub project URL to confirm it is a distinct project before saving.'):
    'Fields extracted. Review each category’s game details and artwork.'+
    (entry.detailWarnings.length?' Details requiring review: '+entry.detailWarnings.join(', ')+'. Select the correct values manually.':'')+
    (publishState.enabled?'':' '+publishState.reason));
  }catch(e){status(e.message);}
  finally{setBusy(false);refreshPlan();}
 }
 async function save(publish){
  if(busy)return;
  let staged=false,records=[],reviewError=null;
  for(const card of allCards())clearCardValidation(card);
  setBusy(true);saveStatus('Checking selected entries…');
  try{
   const reviewed=reviewedCards(true);
   if(!reviewed.length)throw Error('Select at least one category to prepare.');
   if(publish){
    publishState=await publishingStatus();
    if(!publishState.enabled)throw Error(publishState.reason);
   }
   const previousPlan=planReviewedEntries(reviewed,verifiedRecords),previousRelated=relatedSignature(reviewed);
   saveStatus('Checking current catalogue and local drafts…');
   const [latest,freshCollections]=await Promise.all([bridge.latestPublished(),bridge.latestCollections()]);
   const all=[...latest,...bridge.localRecords()],freshDrafts=bridge.localDraftRecords();
   const freshSeries=suggestImportSeries(parsed.originalTitle||parsed.title,importSeriesChoices(bridge.seriesChoices?.()||[],latest,freshDrafts),latest,freshDrafts);
   // Never silently change reviewed metadata after extraction. Recheck
   // automatic assignments against the fresh catalogue; manual selections
   // and deliberate clears remain untouched.
   const changedSeries=reviewed.filter(({card,record})=>card.seriesAuto&&record.series!==freshSeries.selected);
   if(changedSeries.length){
    verifiedGames=latest;verifiedRecords=all;verifiedCollections=freshCollections;verifiedDrafts=freshDrafts;
    parsed.seriesSuggestion=freshSeries;
    for(const {card} of changedSeries)applySeriesSuggestion(card,freshSeries);
    active=changedSeries[0].card;renderNavigation(true);refreshPlan();
    saveStatus('Existing series assignments have changed. Review the updated series and press Import again.');return;
   }
   const freshPlan=planReviewedEntries(reviewed,all);
   // Apply the original truncated/alternate website guard to every new card.
   const possible=findTruncatedProjectMatches(all,parsed);
   const sourceDuplicate=parsed.link&&isSourceRepositoryURL(parsed.link)?findDuplicate(all,{link:parsed.link}):null;
   for(const record of freshPlan.entries){
    if(record.collection&&!freshCollections.some(c=>c.slug===record.collection)){
     active=reviewed.find(r=>r.record.category===record.category).card;
     verifiedCollections=freshCollections;verifiedGames=latest;verifiedDrafts=freshDrafts;verifiedRecords=all;
     collectionOptions(active);suggestTitle(active);renderNavigation();refreshPlan();
     const e=Error('The selected collection no longer exists. Review the updated collection choice and press Import again.');e.reviewCard=active;e.fieldName='Collection';throw e;
    }
    if(!isSourceRepositoryURL(record.link)&&(possible.length||sourceDuplicate)){
     active=reviewed.find(r=>r.record.category===record.category).card;renderNavigation();
     const e=Error('Possible duplicate of '+(sourceDuplicate?.title||possible[0].title)+'. Paste the full source repository link; no entry was created.');e.reviewCard=active;e.fieldName='Project';throw e;
    }
   }
   verifiedGames=latest;verifiedRecords=all;verifiedCollections=freshCollections;verifiedDrafts=freshDrafts;
   if(planSignature(freshPlan)!==planSignature(previousPlan)||previousRelated!==relatedSignature(reviewed)){
    refreshPlan();saveStatus('The catalogue or local drafts have changed. Review the updated category plan and press Import again.');return;
   }
   records=freshPlan.entries;
   if(!records.length){
    const duplicate=freshPlan.skipped[0]?.record;
    throw Error(duplicate?'Already listed: '+duplicate.title+' (ID '+duplicate.id+'). No entry created or overwritten.':'No entries selected.');
   }
   if(records.some(r=>!r.title||r.title.length>250))throw Error('Review all generated game titles.');
   const reminder=collectionReminder(reviewed,records);
   if(publish&&!confirm('Publish '+records.length+' new '+(records.length===1?'entry':'entries')+' to the LIVE Gaming Emporium?\n\n'+records.map(r=>'• '+r.title+' — '+categoryLabel(r.category)+(r.series?' — Series: '+r.series:'')).join('\n')+'\n\nThis triggers deployment. Entries are saved as drafts first; if a publication fails, the remaining drafts are preserved.')){saveStatus('Publication cancelled.');return;}
   let nextId=Math.max(0,...all.map(g=>Number(g.id)).filter(Number.isSafeInteger));
   for(const record of records)record.id=++nextId;
   const files=records.map(record=>field(reviewed.find(r=>r.record.category===record.category).card,'Artwork').files[0]||null);
   saveStatus('Saving '+records.length+' local '+(records.length===1?'draft':'drafts')+' and artwork…');
   await bridge.stageMany(records,files);staged=true;
   if(!publish){
    const count=records.length===1?'one local draft':records.length+' local drafts';
    const skipped=freshPlan.skipped.length?' Skipped '+freshPlan.skipped.length+' existing '+(freshPlan.skipped.length===1?'listing.':'listings.'):'';
    saveStatus('Saved '+count+'. Review & Publish will list '+(records.length===1?'it':'them')+'; nothing was published.'+skipped+reminder);
    $('tgeXFields').hidden=true;return;
   }
   const result=await publishPreparedEntries(records,{
    send:req=>post(publisher,req),
    readImage:path=>window.tgeGetImageUpload?.(path),
    clearImage:path=>window.tgeClearPendingImage?.(path),
    onProgress:(index,total,record)=>saveStatus('Publishing '+index+' of '+total+': '+record.title+'…')
   });
   const artworkReminder=result.seriesArtworkReminders?.map(r=>r.message).join('\n')||'';
   const artworkNotice=artworkReminder?'\n\n'+artworkReminder:'';
   if(result.failed){
    saveStatus(result.confirmed.length+' of '+records.length+' confirmed published. Stopped at '+result.failed.record.title+': '+result.failed.message+' The entries were saved as local drafts. Check Review & Publish before retrying; remaining entries are preserved.'+artworkNotice,true);
   }else{
    saveStatus('Published to GitHub: '+(records.length===1?records[0].title:records.length+' entries')+'. The website deployment may take a few minutes. Do not republish.'+reminder+artworkNotice);
   }
   $('tgeXFields').hidden=true;
  }catch(e){
   reviewError=e;saveStatus((staged?'Drafts saved. Publication not confirmed; check Review & Publish before retrying. ':'')+e.message,true);
   if(staged)$('tgeXFields').hidden=true;
  }
  finally{
   setBusy(false);
   if(reviewError?.reviewCard&&reviewError.fieldName&&!staged)revealCardValidation(reviewError);
   else revealActionStatus();
  }
 }
 open.onclick=()=>{reset();status('');$('tgeXUrl').value='';$('tgeXText').value='';dlg.showModal();};
 $('tgeXClose').onclick=()=>dlg.close();
 dlg.addEventListener('pointerdown',e=>{
  for(const card of allCards()){
   const input=field(card,'SeriesSearch'),box=field(card,'SeriesMatches');
   if(!input.contains(e.target)&&!box.contains(e.target))box.hidden=true;
  }
 });
 dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 dlg.addEventListener('close',()=>{if(!dlg.open)reset();});
 for(const id of ['tgeXUrl','tgeXText'])$(id).addEventListener('input',()=>{reset();status('');});
 $('tgeXIncludePrimary').addEventListener('change',()=>{renderNavigation();refreshPlan();});
 $('tgeXPrev').onclick=()=>navigate(-1);$('tgeXNext').onclick=()=>navigate(1);
 // Keep standard vertical scrolling and input interactions intact. A clear
 // horizontal touch gesture on the card or header switches to its neighbour.
 let touch=null;
 const start=e=>{
  touch=null;
  if(busy||selectedCards().length<2||e.touches.length!==1||e.target.closest('input,textarea,select,button,a,[contenteditable]'))return;
  touch={x:e.touches[0].clientX,y:e.touches[0].clientY};
 };
 const end=e=>{
  if(!touch)return;
  const start=touch;touch=null;
  if(!e.changedTouches.length)return;
  const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;
  if(Math.abs(dx)>=65&&Math.abs(dx)>Math.abs(dy)*1.5)navigate(dx>0?1:-1);
 };
 for(const el of [$('tgeXCards'),$('tgeXNav')]){
  el.addEventListener('touchstart',start,{passive:true});el.addEventListener('touchend',end,{passive:true});
  el.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
 }
 $('tgeXParse').onclick=()=>load();
 $('tgeXDraft').onclick=()=>save(false);$('tgeXPublish').onclick=()=>save(true);
}

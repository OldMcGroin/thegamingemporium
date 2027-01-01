/* The Gaming Emporium — draft review, stage 3 (read-only until verified). */
(() => {
  'use strict';
  const $id = id => document.getElementById(id);
  const el = (tag, text, cls) => { const n=document.createElement(tag); if(text!==undefined)n.textContent=String(text); if(cls)n.className=cls; return n; };
  const norm = v => v===undefined ? null : v;
  // Ignore only defaults introduced by the editor when a baseline field was absent.
  // Do not collapse meaningful changes (e.g. true -> false or a real value -> '').
  const defaultForMissing = {ai_usage:'', collection:'', platform:'', weight:'', hidden:false};
  const eqField = (key, before, after, original, current) => {
    if (JSON.stringify(before) === JSON.stringify(after)) return true;
    if (original && !Object.prototype.hasOwnProperty.call(original,key)
        && Object.prototype.hasOwnProperty.call(defaultForMissing,key)
        && after === defaultForMissing[key]) return true;
    return false;
  };
  // Older drafts may predate the published artwork. A blank image is
  // not a removal request; only a newly selected file can replace it.
  const keepArtwork = (original,current) => original?.image && !current?.image
    ? {...current,image:original.image}:current;
  const changedFields = (a,b) => fields(a,b).filter(k => !eqField(k,a?.[k],b?.[k],a,b));
  const eq = (a,b) => changedFields(a,b).length === 0;
  const fields = (a,b) => [...new Set([...Object.keys(a||{}),...Object.keys(b||{})])].sort();
  const panel=el('section',undefined,'tge-review-panel');
  panel.id='tgeReviewPanel';panel.hidden=true;
  panel.style.cssText='border:1px solid #415574;background:#142239;padding:16px;border-radius:12px;margin:12px 0;';
  const heading=el('h2','Review local changes');panel.append(heading);
  const note=el('p','Review your changes before publishing. Publishing requires server-side authorisation and is restricted to the configured GitHub branch.','muted');panel.append(note);
  const content=el('div');panel.append(content);
  const close=el('button','Close review');close.type='button';close.addEventListener('click',()=>{panel.hidden=true});panel.append(close);
  const toolbar=document.querySelector('main.wrap .tabs + .toolbar');
  if(!toolbar){console.error('TGE review: draft toolbar not found');return;}
  const button=el('button','🔎 Review & Publish');button.type='button';
  toolbar.append(button);toolbar.insertAdjacentElement('afterend',panel);
  const report=[];
   const seriesSlug=n=>String(n||'').trim().toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').replace(/^the-/,'');
   const dataURLUpload=data=>{const m=/^data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})$/.exec(data||'');return m?{mime:'image/webp',base64:m[1]}:null;};
  function renderValue(value){if(value===undefined)return '(not set)';if(typeof value==='object')return JSON.stringify(value);return String(value)}
  function row(type,key,original,current,artworkPending=false){
    const box=el('article');box.style.cssText='padding:12px;margin:10px 0;border:1px solid #314765;border-radius:9px;overflow-wrap:anywhere';
    box.append(el('h3',`${type}: ${current.title||current.name||key}`));
    box.append(el('p',`Identifier: ${key} · ${type==='Series'?'Existing Series — artwork update':original?'Update existing':'New record'}`,'muted'));
    const changed=type==='Series'?[]:changedFields(original,current);
    if(artworkPending)box.append(el('p',type==='Series'?'Series artwork: WebP ready to publish.':'Collection artwork: new image ready to publish.'));
    for(const k of changed){
      const line=el('div');line.style.cssText='margin:7px 0;padding:6px 0;border-top:1px solid #314765';
      const label=el('strong',k);line.append(label);
      const before=el('div','Before: '+renderValue(original?.[k]),'muted');
      const after=el('div','After: '+renderValue(current?.[k]));
      line.append(before,after);box.append(line);
    }
    return box;
  }
  function preparePublishRequest(change){
    const type=change.type==='Game'?'game':change.type==='Series'?'series':'collection';
    const action=type==='series'?'update':change.original?'update':'create';
    const record=type==='series'?{name:change.current.name,slug:change.current.slug}:change.original?{...change.original}:{...change.current};

    if(change.original){
      for(const key of changedFields(change.original,change.current)){
        if(Object.prototype.hasOwnProperty.call(change.current,key)){
          record[key]=change.current[key];
        }else{
          // Preserve existing fields omitted by the editor.
        }
      }
    }

    return {
      type,
      action,
      record,
      ...(type==='series'?{expectedImageSha:change.expectedImageSha}:change.original?{before:change.original}:{})
    };
  }

  // A read-only status check controls whether publish actions are available.
  // Never infer server permission from the presence of a button.
  let publishEnabled=false;
  let publishBranch='';
  let statusChecked=false;
  let statusMessage='Checking publishing permissions…';
  const publishedThisSession=new Set();
  const gameReceipts=new Map();
  // Compare the complete record rather than the ID/title alone. Only a missing
  // draft publication date may be filled from the server-assigned Irish date.
  const canonicalRecord=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)
    ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  function matchesPublished(draft,published){
    if(!draft||!published||Number(draft.id)!==published.id)return false;
    const adjusted={...draft,id:Number(draft.id)};
    if(!adjusted.date_added&&published.date_added)adjusted.date_added=published.date_added;
    // New addresses are assigned only by the authenticated server; old drafts
    // may omit that field. All editable fields must still match exactly.
    if(!Object.prototype.hasOwnProperty.call(adjusted,'page_slug')&&published.page_slug)adjusted.page_slug=published.page_slug;
    return canonicalRecord(adjusted)===canonicalRecord(published);
  }
  async function fetchCommittedGames(ids){
    const records=new Map();
    for(let i=0;i<ids.length;i+=100){
      const r=await fetch('/admin/game-manager/publish?gameIds='+ids.slice(i,i+100).join(','),{credentials:'same-origin',cache:'no-store'});
      const result=await r.json();
      if(!r.ok||!result.ok||result.branch!==publishBranch||!Array.isArray(result.records))
        throw Error(result.message||'GitHub record verification unavailable');
      for(const record of result.records)records.set(record.id,record);
    }
    return records;
  }
  // Only clear a stored game after BOTH the fresh GitHub record and the
  // embedded deployment contain the same complete data. Never discard an
  // unpublished edit, unrelated draft or collection. Re-read storage first.
  function clearDeployedGameDrafts(confirmed,originals,reviewGames){
    const raw=JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')||'{}');
    if(!Array.isArray(raw.games))return;
    const remaining=raw.games.filter(d=>{
      const id=Number(d?.id),published=confirmed.get(id),original=originals.get(id);
      const current=reviewGames.find(g=>Number(g.id)===id);
      return !(matchesPublished(d,published)&&canonicalRecord(original)===canonicalRecord(published)&&matchesPublished(current,published));
    });
    if(remaining.length!==raw.games.length)localStorage.setItem('tge_manager_stage1_drafts',JSON.stringify({...raw,games:remaining}));
  }

  // GitHub's file SHA is the SHA-1 of the Git blob header plus the exact
  // uploaded bytes, not of the data URL or a resized live-site image.
  async function seriesImageSha(image){
    const upload=dataURLUpload(image);
    if(!upload)throw Error('Invalid WebP artwork draft');
    const bytes=Uint8Array.from(atob(upload.base64),c=>c.charCodeAt(0));
    const header=new TextEncoder().encode('blob '+bytes.length+'\0');
    const blob=new Uint8Array(header.length+bytes.length);
    blob.set(header);blob.set(bytes,header.length);
    const digest=await crypto.subtle.digest('SHA-1',blob);
    return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  }
  // Remove only the exact saved revision that was verified or uploaded.
  // Read storage again in case the same series was edited during a request
  // or another tab saved unrelated drafts. Never overwrite those changes.
  function clearPublishedSeriesDraft(key,snapshot){
    const memory=window.tgeSeriesDrafts||{};
    const stored=JSON.parse(localStorage.getItem('tge_series_drafts_v1')||'{}');
    if(!stored||typeof stored!=='object'||Array.isArray(stored))throw Error('Invalid Series draft storage');
    if(canonicalRecord(memory[key])!==snapshot)throw Error('Series draft changed; refresh review');
    if(Object.prototype.hasOwnProperty.call(stored,key)){
      if(canonicalRecord(stored[key])!==snapshot)throw Error('Series draft changed in another tab; reload before reviewing');
      delete stored[key];
      localStorage.setItem('tge_series_drafts_v1',JSON.stringify(stored));
    }
    delete memory[key];
    try{if(typeof tgeRenderSeries==='function')tgeRenderSeries()}catch(e){console.warn('Series list refresh failed',e)}
  }

  function publishKey(change){return change.type+":"+String(change.key);}

  function confirmPublish(change){
    const request=preparePublishRequest(change);
    const name=change.current.title||change.current.name||String(change.key);
    return window.confirm(
      'Publish '+request.type+' to '+publishBranch+'?'+
      String.fromCharCode(10,10)+
      name+
      String.fromCharCode(10,10)+
      'Action: '+request.action+
      String.fromCharCode(10)+
      'This will update GitHub only after publishing is explicitly enabled.'
    );
  }

  async function submitPublish(change,button){
    if(change.verificationBlocked){alert('Verify this change against GitHub before publishing.');return;}
    if(!statusChecked||!publishEnabled){alert('Publishing is disabled or has not been verified. Refresh Review & Publish.');return;}
    if(publishedThisSession.has(publishKey(change))){alert('Already published during this session.');return;}
    if(!confirmPublish(change))return;
    const request=preparePublishRequest(change);
    if(change.type==='Series'){request.imageUpload=dataURLUpload(change.current.image);if(!request.imageUpload){alert('Save a WebP artwork draft before publishing.');return;}}
     // Existing game artwork needs no upload when editing only its metadata.
    // Fresh artwork uses a newly generated image filename, so it still uploads.
    const samePublishedGameImage=change.type==='Game' && change.original && request.record.image===change.original.image;
    if(request.record.image&&!samePublishedGameImage&&window.tgeGetImageUpload){
      try{const upload=await window.tgeGetImageUpload(request.record.image);if(upload)request.imageUpload=upload;
      else if(request.record.image!==change.original?.image)throw Error('Image bytes are missing from this browser. Re-select the image and save the draft.');
      }catch(e){alert('Artwork not ready: '+e.message);return;}
    }
    button.disabled=true;
    button.textContent='Publishing...';
    try{
      const send=()=>fetch('/admin/game-manager/publish',{
        method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(request)
      });
      let response=await send();
      let result=await response.json();
      if(response.status===409&&result.code==='DUPLICATE_PROJECT_URL'){
        const matches=Array.isArray(result.matches)?result.matches:[];
        const details=matches.map(g=>'• '+g.title+' (ID '+g.id+')').join('\n');
        if(!window.confirm('⚠️ Duplicate project URL found on GitHub!\n\n'+
          details+'\n\nThis would create another listing with the same project URL.\n\nPublish Anyway to '+publishBranch+'?')){
          button.textContent='Publish this '+change.type.toLowerCase();button.disabled=false;return;
        }
        request.allowDuplicateUrl=true;
        // The server checks current GitHub data again before updating the branch.
        response=await send();result=await response.json();
      }
      if(!response.ok||!result.ok)throw new Error(result.message||'Publishing failed');
      if(change.type==='Game'&&result.record&&matchesPublished(request.record,result.record)){
        gameReceipts.set(Number(change.key),result.record);
      }else if(change.type==='Series'){
        // A successful POST has committed the exact artwork bytes. Do not
        // wait for Pages to deploy or mark the whole series as published:
        // the administrator may already have saved a newer revision.
        try{clearPublishedSeriesDraft(change.draftKey,change.draftSnapshot)}catch(e){console.warn('Series artwork published; local cleanup deferred',e)}
      }else publishedThisSession.add(publishKey(change));
      if(request.imageUpload&&window.tgeClearPendingImage){try{await window.tgeClearPendingImage(request.record.image)}catch(e){console.warn('Published artwork draft cleanup failed',e)}}
      button.textContent='Published to '+publishBranch;
      alert('Published to '+publishBranch+'. The live deployment may take a few minutes.'+(result.seriesArtworkReminder?.message?'\n\n'+result.seriesArtworkReminder.message:''));
      try{await review()}catch(e){console.warn('Published successfully; review refresh failed',e)}
    }catch(error){
      button.textContent='Publish failed - retry';
      button.disabled=false;
      alert('Publishing failed: '+error.message);
    }
  }

  async function getPublishStatus(){
    publishEnabled=false;
    statusChecked=false;
    statusMessage='Checking publishing permissions…';
    try{
      const response=await fetch('/admin/game-manager/publish',{
        method:'GET',credentials:'same-origin',cache:'no-store'
      });
      const result=await response.json();
      if(!response.ok||!result.ok)throw new Error(result.message||'Status unavailable');
      publishBranch=['game-manager-publishing-test','game-manager-safe-test-20261021','main'].includes(result.branch)?result.branch:'';
      publishEnabled=result.enabled===true && Boolean(publishBranch);
      statusMessage=publishEnabled
        ? 'Publishing is enabled for '+publishBranch+'.'
        : 'Publishing is disabled on the server. Your drafts are safe.';
      statusChecked=true;
    }catch(error){
      statusMessage=(error instanceof SyntaxError && /JSON|Unexpected token/i.test(error.message)) ? 'Publishing unavailable: this local Hugo server does not provide the Cloudflare publishing API. Use the authenticated Cloudflare environment to verify publishing; your draft remains local.' : 'Publishing unavailable: '+error.message;
    }
  }
  // Discard operations affect browser-local drafts only, never GitHub.
  // Persist through the same function as the editor to avoid resurrecting drafts.
  function saveDiscardState(){
    if(typeof persistDrafts!=='function')throw Error('Draft storage is unavailable.');
    persistDrafts();
    if(typeof refreshOptions==='function')refreshOptions();
    if(typeof renderCollections==='function')renderCollections();
    if(typeof render==='function')render();
  }
  function restoreGame(id){
    const i=games.findIndex(g=>Number(g.id)===Number(id));
    const base=baseline.find(g=>Number(g.id)===Number(id));
    if(i>=0)games.splice(i,1);
    if(base)games.push({...base});
  }
  function restoreCollection(slug){
    const i=collections.findIndex(c=>c.slug===slug);
    const base=baselineCollections.find(c=>c.slug===slug);
    if(i>=0)collections.splice(i,1);
    if(base)collections.push({...base});
  }
  function clearSeriesDraft(key){
    const drafts=window.tgeSeriesDrafts||{};
    for(const [k,v] of Object.entries(drafts)){
      if(seriesSlug(v?.name)===key)delete drafts[k];
    }
    localStorage.setItem('tge_series_drafts_v1',JSON.stringify(drafts));
    if(typeof tgeRenderSeries==='function')tgeRenderSeries();
  }
  async function discardOne(change){
    const name=change.current.title||change.current.name||String(change.key);
    if(publishedThisSession.has(publishKey(change))){alert('This item was already published in this session. Refresh after deployment.');return;}
    if(change.type==='Collection' && !change.original && games.some(g=>g.collection===change.key)){
      alert('This new collection is assigned to games. Discard or reassign those game drafts first.');return;
    }
    if(!confirm('Discard unpublished local changes for '+name+'?\n\nThis will not change GitHub or the live website.'))return;
    try{
      if(change.type==='Game')restoreGame(change.key);
      else if(change.type==='Collection')restoreCollection(change.key);
      else clearSeriesDraft(change.key);
      saveDiscardState();
      await review();
    }catch(e){alert('Could not discard draft: '+e.message);}
  }
  async function discardAll(changes){
    if(!changes.length)return;
    if(changes.some(x=>publishedThisSession.has(publishKey(x)))){
      alert('Some items have already been published in this session. Refresh after deployment before discarding the remaining drafts.');return;
    }
    const message='Discard ALL '+changes.length+' unpublished local changes?\n\n'+
      'This includes game edits, new games, collection drafts and series artwork drafts.\n'+
      'GitHub and the live website will not be changed.\n\nThis cannot be undone.';
    if(!confirm(message))return;
    try{
      // Rebuild in-memory state from the embedded baseline. Keep existing arrays
      // so the rest of the editor continues to reference the same objects.
      games.splice(0,games.length,...baseline.map(g=>({...g})));
      collections.splice(0,collections.length,...baselineCollections.map(c=>({...c})));
      localStorage.removeItem('tge_manager_stage1_drafts');
      const series=window.tgeSeriesDrafts||{};
      for(const k of Object.keys(series))delete series[k];
      localStorage.removeItem('tge_series_drafts_v1');
      saveDiscardState();
      if(typeof tgeRenderSeries==='function')tgeRenderSeries();
      await review();
    }catch(e){alert('Could not discard all drafts: '+e.message);}
  }
  async function review(){
    await getPublishStatus();
    content.replaceChildren();report.length=0;
    // Use numeric IDs, not title/link, to identify existing games.
    const originals=new Map(baseline.map(g=>[Number(g.id),g]));
    const originalCollections=new Map(baselineCollections.map(c=>[c.slug,c]));
    // Review both live editor state and persisted drafts. A successful local save
    // must not disappear simply because a later UI refresh lost its in-memory copy.
    const reviewGames=games.map(g=>keepArtwork(originals.get(Number(g.id)),g));
    let savedDrafts=[];
    try {
      const raw=JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')||'{}');
      savedDrafts=Array.isArray(raw.games)?raw.games:[];
    } catch(error) {
      report.push({error:'Saved game drafts could not be read: '+error.message});
    }
    for(const storedDraft of savedDrafts){
      const draft=keepArtwork(originals.get(Number(storedDraft?.id)),storedDraft);
      if(!draft || !Number.isSafeInteger(Number(draft.id)) || !draft.title || !draft.link){
        report.push({error:'A saved game draft is invalid and needs attention.'});continue;
      }
      const id=Number(draft.id);
      const original=originals.get(id);
      if(original && (original.title!==draft.title || original.link!==draft.link)){
        report.push({error:'Saved draft ID '+id+' conflicts with the embedded game identity: '+draft.title});continue;
      }
      const index=reviewGames.findIndex(g=>Number(g.id)===id);
      if(index<0)reviewGames.push(draft);
      else if(original && eq(original,reviewGames[index]) && !eq(original,draft))reviewGames[index]=draft;
    }
    // Reconcile even after reloading an older deployment or losing the POST
    // response. An identical GitHub record is already committed, never a retry.
    const ids=[...new Set([...savedDrafts,...reviewGames.filter(g=>!eq(originals.get(Number(g.id)),g))]
      .map(g=>Number(g?.id)).filter(id=>Number.isSafeInteger(id)&&id>0))];
    let confirmed=new Map(gameReceipts),verified=false;
    if(publishEnabled&&ids.length){
      try{
        confirmed=await fetchCommittedGames(ids);verified=true;
        clearDeployedGameDrafts(confirmed,originals,reviewGames);
      }catch(error){
        report.push({error:'Could not reconcile with GitHub: '+error.message+'. Your drafts remain safe; retry verification before publishing.'});
      }
    }
    let committedCount=0,awaitingDeployment=0;
    const seen=new Set();
    for(const g of reviewGames){
      const id=Number(g.id);
      if(!Number.isSafeInteger(id)||id<=0||seen.has(id)){
        report.push({error:`Invalid or duplicate game ID: ${g.id} (${g.title||'untitled'})`});continue;
      }
      seen.add(id);
      const original=originals.get(id);
      const published=confirmed.get(id);
      if(matchesPublished(g,published)){
        if(!original||!eq(original,g)||savedDrafts.some(d=>Number(d?.id)===id)){
          committedCount++;
          if(!original||canonicalRecord(original)!==canonicalRecord(published))awaitingDeployment++;
        }
        continue;
      }
      if(!original||!eq(original,g))report.push({type:'Game',key:id,original,current:g,
        verificationBlocked:!verified||(original?!matchesPublished(original,published):Boolean(published))});
    }
    const slugs=new Set();
    for(const c of collections){
      if(!c.slug||slugs.has(c.slug)){report.push({error:`Invalid or duplicate collection slug: ${c.slug||'(blank)'}`});continue;}
      slugs.add(c.slug);
      const original=originalCollections.get(c.slug);
      const artworkPending=Boolean(c.image&&window.tgeHasPendingImage&&await window.tgeHasPendingImage(c.image));
      if(!original||!eq(original,c)||artworkPending)report.push({type:'Collection',key:c.slug,original,current:c,artworkPending});
    }
    let clearedSeriesCount=0;
    for(const [key,draft] of Object.entries(window.tgeSeriesDrafts||{})){
      if(!draft?.image)continue;
      const name=String(draft.name||'').trim(),slug=seriesSlug(name);
      if(!name||!slug||!games.some(g=>tgeSeriesKey(g.series)===key)){report.push({error:'Series draft '+name+' has no matching game series; artwork cannot publish.'});continue;}
      const item={type:'Series',key:slug,current:{name,slug,image:draft.image},artworkPending:true,expectedImageSha:null,draftKey:key,draftSnapshot:canonicalRecord(draft)};
      if(publishEnabled){
        try{
          const r=await fetch('/admin/game-manager/publish?seriesSlug='+encodeURIComponent(slug),{credentials:'same-origin',cache:'no-store'});
          const result=await r.json();
          if(!r.ok||!result.ok||result.branch!==publishBranch||
             !((result.exists===true&&typeof result.sha==='string'&&/^[a-f0-9]{40}$/i.test(result.sha))||(result.exists===false&&result.sha===null)))
            throw Error(result.message||'Artwork status unavailable');
          item.expectedImageSha=result.sha;
          if(result.exists&&await seriesImageSha(item.current.image)===result.sha.toLowerCase()){
            try{clearPublishedSeriesDraft(key,item.draftSnapshot);clearedSeriesCount++}
            catch(e){report.push({error:'Series artwork '+name+' is already published; local cleanup deferred: '+e.message});}
            continue;
          }
        }catch(e){report.push({error:'Cannot verify Series artwork '+name+': '+e.message+'. Your draft remains safe; refresh review.'});item.verificationBlocked=true;}
      }
      report.push(item);
    }
    const errors=report.filter(x=>x.error),changes=report.filter(x=>!x.error);
    content.append(el('p',`${changes.length} local changes found (${changes.filter(x=>x.type==='Game').length} games, ${changes.filter(x=>x.type==='Collection').length} collections, ${changes.filter(x=>x.type==='Series').length} series artwork drafts).`));
    if(committedCount)content.append(el('p',committedCount+' game drafts already committed to GitHub; '+awaitingDeployment+' awaiting the live deployment. Do not republish.','muted'));
    if(clearedSeriesCount)content.append(el('p',clearedSeriesCount+' already-published Series artwork draft'+(clearedSeriesCount===1?'':'s')+' cleared.','muted'));
    if(errors.length){const warning=el('p',errors.map(x=>x.error).join('\n'));warning.style.cssText='color:#ffcb8a;white-space:pre-wrap';content.append(warning)}
    if(!changes.length&&!errors.length&&!committedCount)content.append(el('p','No differences from the embedded baseline were found.','muted'));
    if(changes.length){
      const discardAllButton=el('button','🗑 Discard All Local Changes');
      discardAllButton.type='button';
      discardAllButton.disabled=awaitingDeployment>0;
      if(awaitingDeployment)discardAllButton.title='Wait for committed games to deploy before discarding all local changes.';
      discardAllButton.style.cssText='margin:12px 0;background:#742b2b;border:1px solid #bb6565;color:white';
      discardAllButton.addEventListener('click',()=>discardAll(changes));
      content.append(discardAllButton);
    }
    for(const x of changes){
      const item=row(x.type,x.key,x.original,x.current,x.artworkPending);
      const publish=el('button',publishedThisSession.has(publishKey(x))?'Published to '+publishBranch:'Publish this '+x.type.toLowerCase());
      publish.type='button';
      publish.disabled=!publishEnabled||publishedThisSession.has(publishKey(x))||Boolean(x.verificationBlocked);
      if(x.verificationBlocked)item.append(el('p',x.type==='Series'?'Artwork verification is unavailable. Keep the draft and refresh review before retrying.':'GitHub verification is unavailable or this ID is already occupied. Keep the draft and refresh review before retrying.','muted'));
      publish.title=publishEnabled?'Publishes to '+publishBranch:'Server-side publishing is disabled or unavailable';
      publish.style.marginTop='10px';
      publish.addEventListener('click',()=>submitPublish(x,publish));
      item.append(publish);
      const discard=el('button','🗑 Discard Changes');
      discard.type='button';
      discard.disabled=publishedThisSession.has(publishKey(x));
      discard.style.cssText='margin:10px 0 0 10px;background:#742b2b;border:1px solid #bb6565;color:white';
      discard.addEventListener('click',()=>discardOne(x));
      item.append(discard);
      content.append(item);
    }
    const status=el('p',statusMessage,'muted');status.style.marginTop='12px';content.append(status);
    panel.hidden=false;panel.scrollIntoView({behavior:'smooth',block:'start'});
  }
  // Collections are displayed in sorted order without reordering the backing
  // array: the editor and draft machinery still use the original indices.
  const collectionList=$id('collectionList');
  const collectionToolbar=$id('collections')?.querySelector('.toolbar');
  if(collectionList&&collectionToolbar){
    const search=el('input');search.id='collectionSearch';search.type='search';
    search.placeholder='Search collections…';search.setAttribute('aria-label','Search collections');
    collectionToolbar.prepend(search);
    const count=el('div',undefined,'stats');count.setAttribute('role','status');
    collectionList.before(count);
    let deleting=false;
    const storageKey='tge_manager_stage1_drafts';
    const getDrafts=()=>{
      const raw=JSON.parse(localStorage.getItem(storageKey)||'{}');
      if(!raw||typeof raw!=='object'||Array.isArray(raw)||
          (raw.games&&!Array.isArray(raw.games))||(raw.collections&&!Array.isArray(raw.collections)))
        throw Error('Invalid local drafts. Export and review them before deleting.');
      return raw;
    };
    window.renderCollections=function(){
      const query=search.value.trim().toLocaleLowerCase('en');
      const items=collections.map((c,index)=>({c,index}))
        .filter(({c})=>[c.name,c.slug].some(v=>String(v||'').toLocaleLowerCase('en').includes(query)))
        .sort((a,b)=>String(a.c.name||a.c.slug).localeCompare(String(b.c.name||b.c.slug),'en',{numeric:true,sensitivity:'base'})||
          String(a.c.slug).localeCompare(String(b.c.slug),'en'));
      count.textContent=items.length+' matching collections · '+collections.length+' total';
      collectionList.replaceChildren();
      for(const {c,index} of items){
        const card=el('div',undefined,'collection');
        const members=games.filter(g=>g.collection===c.slug);
        card.append(el('b',c.name||c.slug),el('div',c.slug+' · '+members.length+' games · '+(c.enabled!==false?'Visible':'Hidden'),'meta'));
        const actions=el('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
        const edit=el('button','Edit');edit.type='button';edit.disabled=deleting;
        edit.onclick=()=>openCollection(index);
        const remove=el('button','Delete Collection');remove.type='button';remove.disabled=deleting;
        remove.style.cssText='background:#732525;border-color:#b94b4b';
        remove.onclick=()=>deleteCollection(c.slug);
        actions.append(edit,remove);card.append(actions);collectionList.append(card);
      }
      if(!items.length)collectionList.append(el('p','No matching collections.','muted'));
    };
    search.addEventListener('input',()=>renderCollections());
    async function deleteCollection(slug){
      if(deleting)return;
      const c=collections.find(v=>v.slug===slug);
      if(!c)return;
      const original=baselineCollections.find(v=>v.slug===slug);
      const originalMembers=baseline.filter(g=>g.collection===slug);
      const affectedIds=new Set(originalMembers.map(g=>Number(g.id)));
      const assigned=games.filter(g=>g.collection===slug);
      const related=g=>g.collection===slug||affectedIds.has(Number(g.id));
      let stored, snapshot;
      try{
        stored=getDrafts();
        snapshot=canonicalRecord(stored);
        if(publishedThisSession.has('Collection:'+slug))
          throw Error('This collection was published in this session. Wait for deployment and reload before deleting.');
        if(original){
          const originals=new Map(originalMembers.map(g=>[Number(g.id),g]));
          if((stored.games||[]).some(related)||games.some(g=>related(g)&&!eq(originals.get(Number(g.id)),g)))
            throw Error('Affected games have local drafts. Publish or discard those edits and reload before deleting.');
        }else if((stored.games||[]).some(g=>related(g)&&!games.some(v=>Number(v.id)===Number(g.id)&&canonicalRecord(v)===canonicalRecord(g)))){
          throw Error('Affected drafts changed in another tab. Reload before deleting.');
        }
      }catch(error){alert('Collection not deleted: '+error.message);return;}
      if(!confirm((original?'Permanently delete published collection "':'Delete local collection draft "')+c.name+'"?\n\n'+assigned.length+
        ' game(s) will be unassigned. No game, rating or review will be deleted.\n\n'+
        (original?'This publishes the deletion directly to GitHub.':'Only local drafts will be changed.')))return;
      deleting=true;renderCollections();
      let committed=false;
      try{
        if(original){
          await getPublishStatus();
          if(!publishEnabled)throw Error(statusMessage);
          if(canonicalRecord(getDrafts())!==snapshot)throw Error('Local drafts changed while verifying. Reload and retry.');
          const response=await fetch('/admin/game-manager/publish',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({type:'collection',action:'delete',before:original,expectedGameIds:originalMembers.map(g=>g.id)})});
          const result=await response.json();
          if(!response.ok||!result.ok)throw Error(result.message||'Deletion failed.');
          committed=true;
        }
        // Re-read storage after the request so unrelated drafts made in another
        // tab survive. Do not silently overwrite a new edit to affected records.
        const current=getDrafts();
        if(original&&((current.games||[]).some(related)||
           canonicalRecord((current.collections||[]).filter(v=>v.slug===slug))!==canonicalRecord((stored.collections||[]).filter(v=>v.slug===slug))))
          throw Error('GitHub deletion succeeded, but affected drafts changed in another tab. Export those drafts and reload after deployment.');
        const next={...current,collections:(current.collections||[]).filter(v=>v.slug!==slug),
          games:(current.games||[]).map(g=>g.collection===slug?{...g,collection:''}:g)};
        localStorage.setItem(storageKey,JSON.stringify(next));
        // Update the baseline too, so Review & Publish and later saves do not
        // propose republishing the just-unassigned games as unrelated changes.
        if(original){
          baselineCollections.splice(baselineCollections.indexOf(original),1);
          for(const g of originalMembers)g.collection='';
        }
        for(const g of assigned)g.collection='';
        collections.splice(collections.findIndex(v=>v.slug===slug),1);
        if(c.image&&window.tgeClearPendingImage)try{await window.tgeClearPendingImage(c.image)}catch(e){console.warn('Collection artwork draft cleanup failed',e)}
        refreshOptions();render();
        panel.hidden=true;
        alert(original?'Collection deleted on GitHub. All games preserved. Wait for deployment before reloading the Manager.':'Local collection draft deleted. All games preserved.');
      }catch(error){
        alert(committed?'Collection deleted on GitHub, but local cleanup could not finish: '+error.message:'Collection not deleted: '+error.message);
      }finally{deleting=false;renderCollections();}
    }
    renderCollections();
  }
  button.addEventListener('click',review);
})();

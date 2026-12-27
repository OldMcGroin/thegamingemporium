// Authenticated, read-only X post lookup. No credentials or raw API errors reach the browser.
import {identity} from './publish.js';
import {postId,sourceURL} from '../../../static/admin/game-manager/x-import-core.js';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(message,status)=>json({ok:false,message},status);
const allowedPhoto=value=>{
  try{
    const u=new URL(String(value));
    return u.protocol==='https:'&&u.hostname==='pbs.twimg.com'&&!u.username&&!u.password&&!u.port&&
      /^\/media\/[A-Za-z0-9_-]+(?:\.(?:jpg|jpeg|png|webp))?$/i.test(u.pathname);
  }catch{return false;}
};
export function extractPost(payload,id){
  const p=payload?.data;
  if(!p||p.id!==id||p.withheld||!p.author_id)throw Error('Post unavailable.');
  const author=payload.includes?.users?.find(u=>u.id===p.author_id);
  if(String(author?.username||p.username||'').toLowerCase()!=='theemporium83')
    throw Error('This post is not from @TheEmporium83.');
  const long=p.note_post||p.note_tweet;
  let text=String(long?.text||p.text||'');
  if(!text||text.length>24000)throw Error('Post text unavailable or too long.');
  // X shortens links to t.co. Expand only entities that belong to this post.
  for(const item of [...(p.entities?.urls||[]),...(long?.entities?.urls||[])]){
    if(typeof item.url==='string'&&/^https:\/\/t\.co\/[a-zA-Z0-9]+$/.test(item.url)&&
       typeof item.expanded_url==='string'&&/^https?:\/\//i.test(item.expanded_url))
      text=text.split(item.url).join(item.expanded_url);
  }
  const keys=new Set(p.attachments?.media_keys||[]);
  const photos=(payload.includes?.media||[]).filter(m=>keys.has(m.media_key)&&m.type==='photo'&&allowedPhoto(m.url))
    .slice(0,4).map(m=>m.url);
  return {ok:true,source:sourceURL(id),text,photos};
}
export function makeHandler({authenticate=identity,requestUpstream=fetch}={}){
 return async function({request,env}){
  if(!(await authenticate(request,env)).ok)return fail('Administrator authentication required.',403);
  if(request.headers.get('Origin')!==new URL(request.url).origin)return fail('Same-origin requests only.',403);
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return fail('JSON required.',415);
  if(Number(request.headers.get('Content-Length')||0)>4096)return fail('Request too large.',413);
  let body;try{const raw=await request.text();if(raw.length>4096)return fail('Request too large.',413);body=JSON.parse(raw)}catch{return fail('Invalid request.',400);}
  if(body?.imageUrl){
   // Strict fixed CDN allowlist; never forward credentials and never follow redirects.
   if(!allowedPhoto(body.imageUrl))return fail('Unsupported X image.',400);
   try{
    const r=await requestUpstream(body.imageUrl,{redirect:'error',signal:AbortSignal.timeout(15000)});
    const type=(r.headers.get('Content-Type')||'').split(';')[0];
    const max=8*1024*1024;
    if(!r.ok||!['image/jpeg','image/png','image/webp'].includes(type)||Number(r.headers.get('Content-Length')||0)>max||!r.body)
      return fail('Artwork unavailable or too large. Upload an image manually.',502);
    const reader=r.body.getReader(), chunks=[];let total=0;
    for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();return fail('Artwork too large.',413);}chunks.push(value);}
    return new Response(new Blob(chunks,{type}),{headers:{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   }catch{return fail('Could not retrieve artwork. Upload an image manually.',502);}
  }
  const id=postId(body?.url);
  if(!id)return fail('Use a post link from @TheEmporium83.',400);
  if(!env.X_IMPORT_BEARER_TOKEN)return fail('X API is not configured. Paste the full post text to import without API credits.',503);
  // Current official X API Post Lookup fields. No scraping or third-party proxies.
  const endpoint=new URL('https://api.x.com/2/tweets/'+id);
  endpoint.searchParams.set('post.fields','attachments,entities,note_post,withheld');
  endpoint.searchParams.set('expansions','author_id,attachments.media_keys');
  endpoint.searchParams.set('user.fields','username');
  endpoint.searchParams.set('media.fields','url,type');
  try{
   const r=await requestUpstream(endpoint.href,{headers:{Authorization:'Bearer '+env.X_IMPORT_BEARER_TOKEN,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
   if(!r.ok)return fail('X API lookup failed (HTTP '+r.status+'). Check API access/credits or paste the full post text.',502);
   const result=extractPost(await r.json(),id);
   return json(result);
  }catch(e){return fail(['Post unavailable.','This post is not from @TheEmporium83.','Post text unavailable or too long.'].includes(e.message)?e.message:'X lookup failed. Paste the full post text instead.',502);}
 };
}
export const onRequestPost=makeHandler();

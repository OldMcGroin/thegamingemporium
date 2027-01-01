import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const source=fs.readFileSync(new URL('../static/admin/game-manager/review-publish.js',import.meta.url),'utf8');

class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.style={};this.events={};this.textContent='';this.value='';}
  append(...nodes){this.children.push(...nodes);}
  prepend(...nodes){this.children.unshift(...nodes);}
  before(node){this.beforeNode=node;}
  insertAdjacentElement(_where,node){this.adjacent=node;}
  replaceChildren(...nodes){this.children=nodes;}
  addEventListener(name,fn){this.events[name]=fn;}
  setAttribute(name,value){this[name]=value;}
  querySelector(name){return this.selectors?.[name];}
}
function fixture(){
  const toolbar=new Element('div'),collectionToolbar=new Element('div'),collectionList=new Element('div'),section=new Element('section');
  section.selectors={'.toolbar':collectionToolbar};
  const baselineCollections=[{name:'Zelda',slug:'zelda',enabled:true},{name:'Animal Crossing',slug:'animal-crossing',enabled:true},{name:'Gran Turismo 2',slug:'gran-turismo-2'},{name:'Gran Turismo 10',slug:'gran-turismo-10'}];
  const baseline=[{id:1,title:'Zelda port',collection:'zelda',link:'https://example.test/1'},{id:2,title:'Animal Crossing port',collection:'animal-crossing'}];
  let storage=JSON.stringify({games:[{id:3,title:'Unrelated draft'}],collections:[]});
  const writes=[],alerts=[],edits=[];
  const ctx=vm.createContext({
    document:{createElement:tag=>new Element(tag),getElementById:id=>({collections:section,collectionList}[id]),querySelector:()=>toolbar},
    baselineCollections,baseline,collections:[...baselineCollections],games:[...baseline,{id:3,title:'Unrelated draft'}],
    localStorage:{getItem:()=>storage,setItem:(_key,v)=>{storage=v;}},
    alert:msg=>alerts.push(msg),confirm:()=>true,
    render:()=>{},refreshOptions:()=>{},openCollection:i=>edits.push(i),
    fetch:async(_url,options)=>{
      if(options.method==='POST'){
        const request=JSON.parse(options.body);writes.push(request);
        return {ok:true,json:async()=>({ok:true,unassigned:request.expectedGameIds.length})};
      }
      return {ok:true,json:async()=>({ok:true,enabled:true,branch:'main'})};
    },console
  });
  ctx.window=ctx;
  vm.runInContext(source,ctx);
  const search=collectionToolbar.children[0];
  const filter=value=>{search.value=value;search.events.input();};
  const remove=()=>collectionList.children[0].children[2].children[1].onclick();
  return {ctx,search,collectionList,filter,remove,writes,alerts,edits,stored:()=>JSON.parse(storage)};
}
test('collections sort naturally, filter by name/slug, and edit original index',()=>{
  const f=fixture();
  assert.deepEqual(f.collectionList.children.map(c=>c.children[0].textContent),['Animal Crossing','Gran Turismo 2','Gran Turismo 10','Zelda']);
  f.filter('ANIMAL-CROSSING');
  assert.equal(f.collectionList.children.length,1);
  f.collectionList.children[0].children[2].children[0].onclick();
  assert.deepEqual(f.edits,[1]);
  f.filter('nonexistent');
  assert.equal(f.collectionList.children[0].textContent,'No matching collections.');
});
test('published deletion is confirmed, preserves games and unrelated drafts, updates baseline',async()=>{
  const f=fixture();f.filter('zelda');
  f.ctx.confirm=()=>false;await f.remove();assert.equal(f.writes.length,0);
  f.ctx.confirm=()=>true;await f.remove();
  assert.deepEqual(f.writes,[{type:'collection',action:'delete',before:{name:'Zelda',slug:'zelda',enabled:true},expectedGameIds:[1]}]);
  assert.equal(f.ctx.games.find(g=>g.id===1).collection,'');
  assert.equal(f.ctx.baseline.find(g=>g.id===1).collection,'');
  assert.equal(f.ctx.collections.some(c=>c.slug==='zelda'),false);
  assert.equal(f.ctx.baselineCollections.some(c=>c.slug==='zelda'),false);
  assert.deepEqual(f.stored().games,[{id:3,title:'Unrelated draft'}]);
});
test('published deletion blocks changed member; local-only deletion preserves member draft',async()=>{
  const f=fixture();f.filter('zelda');
  f.ctx.games[0]={...f.ctx.games[0],title:'Unpublished edit'};
  await f.remove();assert.equal(f.writes.length,0);assert.match(f.alerts.at(-1),/local drafts/);
  f.ctx.collections.push({name:'New Local Collection',slug:'new-local-collection'});
  const g={id:4,title:'New Local Game',collection:'new-local-collection'};
  f.ctx.games.push(g);
  f.ctx.localStorage.setItem('tge_manager_stage1_drafts',JSON.stringify({games:[g],collections:[f.ctx.collections.at(-1)]}));
  f.filter('new local');await f.remove();
  assert.equal(f.writes.length,0);assert.equal(g.collection,'');
  assert.deepEqual(f.stored(),{games:[{id:4,title:'New Local Game',collection:''}],collections:[]});
});

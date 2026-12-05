import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const source = read('assets/js/main.js');
function element(){
  return { children:[], events:{}, hidden:true, style:{}, classList:{add(){},remove(){},toggle(){}},
    appendChild(x){this.children.push(x)}, setAttribute(){}, addEventListener(n,fn){this.events[n]=fn},
    getBoundingClientRect(){return {bottom:20,right:350}}, offsetWidth:340,
    set innerHTML(v){this.children=[];this.html=v}, get innerHTML(){return this.html},
    querySelector(){return null},querySelectorAll(){return []},focus(){} };
}
const entries = {
 'pok%C3%A9mon-iv-pc':{title:'Pokémon IV: PC',url:'/game/pokemon-iv-pc/'},
 'mixed':{title:'NieR: Réplicant — 日本語  HD VR GBA NES SNES PS2 PSP GTA FPS II III VI',url:'/game/mixed-42/'}
};
const rows=[...Object.keys(entries).map((id,i)=>({id,count:99-i})),{id:'unmapped%20slug',count:1}];
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const event={preventDefault(){},stopPropagation(){}};
function context(document){
  return vm.createContext({document, window:{TGE_POPULARITY_GAMES:entries, __GAMES_BY_SLUG__:{mixed:{title:'Wrong',url:'#'}},innerWidth:360,addEventListener(){},location:{hostname:'catalogue.test'}},
    fetch:async()=>({ok:true,json:async()=>({ok:true,top:rows})}),setInterval(){return 1},clearInterval(){},Date,Math,console});
}
function titles(list){return list.children.map(li=>[li.children[1].textContent,li.children[1].href]);}
const expected=Object.values(entries).map(g=>[g.title,g.url]);
test('Most Popular: both modes preserve exact text, canonical links and ordering; no invented titles',async()=>{
  const btn=element(),pop=element(),list=element(),tab=element();
  tab.getAttribute=()=> 'all';
  const doc={querySelectorAll:s=>s==='[data-popular-toggle]'?[btn]:[tab],getElementById:id=>({popularPopover:pop,popularList:list}[id]||null),createElement:element,addEventListener(){}};
  vm.runInContext(source.slice(source.indexOf('  function initMostPopularNav'),source.indexOf("  document.addEventListener('DOMContentLoaded'"))+'\ninitMostPopularNav();',context(doc));
  btn.events.click(event); await settle();
  assert.deepEqual(titles(list),[['🔥 '+expected[0][0],expected[0][1]],expected[1]]);
  tab.events.click(event); await settle(); assert.deepEqual(titles(list),expected);
});
test('Popular Picks: catalogue metadata overrides title-cased card text and external href',async()=>{
  const root=element(),list=element(),tab=element(),all=element();
  tab.getAttribute=()=> 'trending';all.getAttribute=()=> 'all';
  root.querySelector=s=>s==='[data-category-popular-list]'?list:null;root.querySelectorAll=()=>[tab,all];
  const cards=Object.keys(entries).map(id=>({getAttribute:()=>id,href:'/wrong',querySelector:()=>({textContent:'Wrong Case'})}));
  const doc={querySelector:()=>root,querySelectorAll:()=>cards,createElement:element};
  vm.runInContext(source.slice(source.indexOf('  function initCategoryPopular'),source.indexOf('  function initMostPopularNav'))+'\ninitCategoryPopular();',context(doc));
  tab.events.click();await settle();assert.deepEqual(titles(list),[['🔥 '+expected[0][0],expected[0][1]],expected[1]]);
  all.events.click();await settle();assert.deepEqual(titles(list),expected);
});
for(const name of ['rising','hidden-gems']){
 test(name+' uses catalogue titles and links, never raw IDs',async()=>{
   const modal=element(),list=element(),btn=element();
   modal.querySelector=s=>s.includes('-list')?list:null;
   const doc={querySelector:()=>modal,querySelectorAll:()=>[btn],createElement:element,addEventListener(){},body:element()};
   vm.runInContext(read('assets/js/'+name+'.js'),context(doc));
   btn.events.click();await settle();
   const output=list.children.map(a=>[a.children[1].children[0].textContent,a.href]);
   assert.deepEqual(output.sort(),expected.slice().sort());
 });
}

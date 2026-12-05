import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {allocateGamePageSlug, gamePageSlug, titlePageSlug} from '../functions/_shared/game-page-slug.js';
const game=(id,title,extra={})=>({id,title,link:'https://example.test/'+id,category:'mods',...extra});
test('new collision cannot take existing visible or hidden project URL',()=>{
 const existing=[game(1,'Café & Game'),game(2,'Cafe Game 3',{hidden:true})];
 assert.equal(titlePageSlug('Café & Game'),'cafe-game');
 assert.equal(allocateGamePageSlug(game(3,'Cafe Game'),existing),'cafe-game-3-2');
 assert.equal(allocateGamePageSlug(game(10,'New'),existing),'new');
});
test('renames preserve existing public URL and managed suffix',()=>{
 const a=game(1,'Original'),b=game(2,'Original',{page_slug:'original-2'});
 assert.equal(allocateGamePageSlug({...a,title:'Changed'},[a,b],a),'original');
 assert.equal(allocateGamePageSlug({...b,title:'Changed',page_slug:'original'},[a,b],b),'original-2');
});
test('all current game-detail routes are unique, even hidden records',()=>{
 const records=JSON.parse(readFileSync(new URL('../data/games.json',import.meta.url),'utf8'));
 const routes=records.filter(g=>g.title&&g.link&&g.category!=='abandonware').map(gamePageSlug);
 assert.equal(routes.length,new Set(routes).size);
 assert.equal(gamePageSlug(records.find(g=>g.id===2752)),'yu-gi-oh-forbidden-memories-recompilation');
 assert.equal(gamePageSlug(records.find(g=>g.id===3211)),'yu-gi-oh-forbidden-memories-recompilation-3211');
 assert.equal(gamePageSlug(records.find(g=>g.id===2085)),'ninja-gaiden-2-recompilation');
});

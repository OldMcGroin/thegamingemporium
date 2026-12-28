import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const html = readFileSync(new URL('../static/admin/game-manager/index.html', import.meta.url), 'utf8');
const helpers = html.match(/\/\/ Genre popularity uses[\s\S]*?\/\/ End genre popularity helpers\./)[0];
const refresh = html.match(/function refreshOptions\(\)\{[\s\S]*?(?=function render\()/)[0];
const addOption = html.match(/function addOption\(type\)\{[\s\S]*?(?=function previewImage\()/)[0];

// Minimal native select/optgroup API model; no browser storage or server calls.
class Element {
 constructor(tag) { this.tagName = tag; this.children = []; this.selectedIndex = -1; }
 append(...nodes) { this.children.push(...nodes); }
 replaceChildren(...nodes) { this.children = nodes; this.selectedIndex = 0; }
 get options() { return this.children.flatMap(c => c.tagName === 'optgroup' ? c.children : [c]); }
 get value() { return this.options[this.selectedIndex]?.value ?? ''; }
 set value(value) { this.selectedIndex = this.options.findIndex(o => o.value === value); }
 add(option) { this.append(option); }
}
class Option {
 constructor(text, value) { this.text = text; this.value = value; }
}
function setup(games) {
 const selects = Object.fromEntries(['f_genre1', 'f_genre2', 'f_platform', 'category', 'f_category', 'f_collection'].map(id => [id, new Element('select')]));
 const sandbox = {
  games, collections: [], $: id => selects[id], Option,
  document: { createElement: tag => new Element(tag) },
  opts: () => {}, categories: () => [], tgeRefreshSearchFields: () => {},
  prompt: () => sandbox.answer
 };
 const context = createContext(sandbox);
 runInContext(helpers + '\n' + refresh + '\n' + addOption, context);
 return { context, selects, run: code => runInContext(code, context), sandbox };
}
const plain = value => JSON.parse(JSON.stringify(value));
const ranks = groups => plain(groups.popular.map(({ key, count }) => [key, count]));
const groupsIn = select => select.children.slice(1).map(g => [g.label, g.children.map(o => o.text)]);

test('counts both fields, hidden games, collection members and equivalent spellings without modifying records', () => {
 const games = [
  { genre1: 'Action', genre2: 'Platformer', hidden: true },
  { genre1: 'action', genre2: 'plarformer', collection: 'example' },
  { genre1: 'first person shooter', genre2: 'First-Person Shooter' },
  { genre1: 'FPS', genre2: 'RPG' },
  { genre1: 'role-playing game', genre2: '' },
  { genre1: 'None', genre2: ' ' }
 ];
 const before = JSON.stringify(games);
 const { run } = setup(games);
 assert.deepEqual(ranks(run('tgeGenreGroups(games)')), [['first-person-shooter', 3], ['action', 2], ['platformer', 2], ['rpg', 2]]);
 assert.equal(JSON.stringify(games), before);
});

test('groups have exactly eight ranked genres, remaining genres alphabetical, and None first on both selects', () => {
 const games = Array.from({ length: 10 }, (_, i) => Array.from({ length: 10-i }, () => ({ genre1: 'genre '+i }))).flat();
 const { run, selects } = setup(games);
 run('refreshOptions()');
 for(const select of [selects.f_genre1, selects.f_genre2]) {
  assert.equal(select.options[0].value, '');
  assert.deepEqual(groupsIn(select), [
   ['Most Used Genres', Array.from({ length: 8 }, (_, i) => 'Genre '+i)],
   ['All Other Genres', ['Genre 8', 'Genre 9', 'Run & Gun', 'Top Down Shooter']]
  ]);
  assert.equal(new Set(select.options.map(o => o.value)).size, 13);
  assert.equal(select.options.find(o => o.value === 'run-and-gun')?.text, 'Run & Gun');
  assert.equal(select.options.find(o => o.value === 'top-down-shooter')?.text, 'Top Down Shooter');
 }
});

test('legacy selections retain exact raw values during editing and refresh, with one option per normalized genre', () => {
 const { run, selects } = setup([{genre1:'platformer',genre2:'first-person-shooter'},{genre1:'Platformer',genre2:'first person shooter'}]);
 run("tgeRefreshGenreOptions('Platformer', 'first person shooter')");
 run('refreshOptions()');
 assert.equal(selects.f_genre1.value,'Platformer');
 assert.equal(selects.f_genre2.value,'first person shooter');
 assert.equal(selects.f_genre1.options.filter(o=>o.text==='Platformer').length,1);
 assert.equal(selects.f_genre2.options.filter(o=>o.text==='First-Person Shooter').length,1);
 run("tgeRefreshGenreOptions('', '')");
 assert.equal(selects.f_genre1.value,'');
 assert.equal(selects.f_genre1.options.find(o=>o.text==='Platformer').value,'platformer');
});

test('New genre is available in both dropdowns, preserves Genre 2 and joins the ranking only after assignment', () => {
 const { run, selects, sandbox } = setup([{genre1:'action',genre2:'rpg'}]);
 run("tgeRefreshGenreOptions('action','rpg')");
 sandbox.answer = 'Custom Genre';
 run("addOption('genre')");
 assert.equal(selects.f_genre1.value,'Custom Genre');
 assert.equal(selects.f_genre2.value,'rpg');
 assert.ok(selects.f_genre2.children.find(g=>g.label==='All Other Genres').children.some(o=>o.value==='Custom Genre'));
 sandbox.answer = 'ACTION';
 run("addOption('genre')");
 assert.equal(selects.f_genre1.value,'action');
 run("games.push({genre1:'Custom Genre',genre2:'Custom Genre'});refreshOptions()");
 assert.equal(selects.f_genre1.children[1].children[0].value,'Custom Genre');
 run("games.pop();refreshOptions()");
 assert.ok(!selects.f_genre1.options.some(o=>o.value==='Custom Genre'));
});

test('ties use alphabetical order and rankings update after catalogue edits and deletions', () => {
 const { run } = setup([{genre1:'racing'},{genre1:'action'}]);
 assert.deepEqual(ranks(run('tgeGenreGroups(games)')), [['action',1],['racing',1]]);
 run("games[0].genre2='racing'");
 assert.deepEqual(ranks(run('tgeGenreGroups(games)')), [['racing',2],['action',1]]);
 run('games.shift()');
 assert.deepEqual(ranks(run('tgeGenreGroups(games)')), [['action',1]]);
});

test('both actual editor paths rebuild genre options with the record’s exact values before assigning fields', () => {
 assert.match(html,/function openGame\(id\)\{[^\n]*?tgeRefreshGenreOptions\(g\.genre1\?\?'',g\.genre2\?\?''\);/);
 assert.match(html,/const g=games\[i\];tgeRefreshGenreOptions\(g\.genre1\?\?'',g\.genre2\?\?''\);for\(const k/);
 assert.match(html,/g\[k\]=\$\('f_'\+k\)\.value/);
});

test('real catalogue ranking accounts for every assigned field, with no duplicate groups', () => {
 const games = JSON.parse(readFileSync(new URL('../data/games.json', import.meta.url), 'utf8'));
 const { run } = setup(games);
 const result = run('tgeGenreGroups(games)');
 const entries = [...result.popular,...result.other];
 assert.equal(result.popular.length,8);
 assert.equal(new Set(entries.map(g=>g.key)).size,entries.length);
 assert.equal(entries.reduce((n,g)=>n+g.count,0),run("games.flatMap(g=>[g.genre1,g.genre2]).filter(v=>typeof v==='string'&&tgeGenreKey(v)).length"));
 assert.ok(result.popular.every((g,i)=>i===0||result.popular[i-1].count>=g.count));
 console.log('Current top eight:', ranks(result));
});

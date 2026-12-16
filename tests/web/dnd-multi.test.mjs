import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as X from '../../web/js/dnd-multi.js';

const sp = (cls, lvl, n) => Array.from({ length: n }, (_, i) => ({ id: `${cls}${lvl}${i}`, lvl, cls }));
const need = (L, cls) => Object.fromEntries(L.filter((x) => !cls || x.cls === cls).map((x) => [x.k, x.n]));
/** Como o Vorian: paladino 11 que virou bruxo 1 e só tinha um truque. */
const vorian = () => ({ built: true, ed: '2024', style: 'two-weapon', masteries: ['longsword', 'pistol'], profs: { skills: {} },
  classes: [{ cls: 'paladin', lvl: 11, sub: 'oath-of-vengeance' }, { cls: 'warlock', lvl: 1, sub: '' }],
  spells: [...sp('paladin', 1, 10), { id: 'eldritch-blast', lvl: 0, cls: 'warlock' }, { id: 'message', lvl: 0, always: true }] });
const M = { cha: 5, wis: 0, int: 1 };

test('multiclasse pede as escolhas da classe nova', () => {
  const L = X.classNeeds(vorian(), M);
  assert.deepEqual(need(L, 'warlock'), { cantrip: 1, spell: 2, invocation: 1 });
  assert.equal(L.find((x) => x.k === 'spell').maxLv, 1, 'círculo pelo nível de bruxo, não pelo de paladino');
  assert.equal(L.filter((x) => x.cls === 'paladin').length, 0);
});
test('escolha feita some da lista', () => {
  const d = vorian();
  d.spells.push(...sp('warlock', 0, 1), ...sp('warlock', 1, 2));
  d.custom = [{ n: 'Pact of the Blade', t: '', k: 'invocation' }];
  assert.deepEqual(X.classNeeds(d, M), []);
  assert.deepEqual(X.classNeeds({ ...vorian(), built: false }, M), [], 'ficha em branco não cobra nada');
});
test('perícia de multiclasse só em bardo, patrulheiro e ladino, e só uma vez', () => {
  const d = { built: true, ed: '2024', style: 'x', masteries: ['a', 'b', 'c', 'd', 'e'], profs: { skills: {} }, classes: [{ cls: 'fighter', lvl: 1 }, { cls: 'rogue', lvl: 1 }] };
  assert.deepEqual(need(X.classNeeds(d, M)), { skill: 1, expertise: 2 });
  d.classes[1].mcSkill = ['stealth']; d.profs.skills = { stealth: 2, acrobatics: 2 };
  assert.deepEqual(X.classNeeds(d, M), []);
  const first = { ...d, classes: [{ cls: 'rogue', lvl: 1 }] };
  assert.ok(!need(X.classNeeds(first, M)).skill, 'classe inicial escolhe no assistente');
});
test('maestria, estilo, metamagia e subclasse', () => {
  const d = { built: true, ed: '2024', masteries: [], profs: {}, classes: [{ cls: 'sorcerer', lvl: 3 }, { cls: 'fighter', lvl: 1 }], spells: [...sp('sorcerer', 0, 4), ...sp('sorcerer', 1, 6)] };
  assert.deepEqual(need(X.classNeeds(d, M)), { sub: 1, metamagic: 2, mastery: 3, style: 1 });
  d.style = 'defense'; d.classes.push({ cls: 'ranger', lvl: 2, mcSkill: ['stealth'] });
  assert.ok(X.classNeeds(d, M).some((x) => x.k === 'style' && x.cls === 'ranger'), 'segundo estilo na segunda classe');
  assert.ok(X.hasStyle({ style: 'defense', styles: ['archery'] }, 'archery'));
});
test('Cavaleiro Arcano usa a tabela de um terço', () => {
  const n = X.spellNeeds('fighter', 7, '2024', 2, 'eldritch-knight');
  assert.deepEqual(n, { nCan: 2, nSp: 5, maxLv: 2 });
  assert.deepEqual(X.spellNeeds('fighter', 7, '2024', 2, 'champion'), { nCan: 0, nSp: 0, maxLv: 0 });
});
test('proficiências: primeira classe inteira, as outras só o que a multiclasse dá', () => {
  const p = (...c) => X.classProfs(c.map((cls) => ({ cls, lvl: 1 })), '2024');
  assert.deepEqual(p('wizard', 'fighter').armor.sort(), ['light', 'medium', 'shield'], 'guerreiro de multiclasse não dá armadura pesada');
  assert.deepEqual(p('fighter', 'wizard').armor.includes('heavy'), true);
  assert.deepEqual(p('wizard', 'rogue').weapons, ['simple']);
  assert.deepEqual(p('wizard', 'warlock').armor, ['light']);
});
test('pré-requisito vale para todas as classes; guerreiro aceita FOR ou DES', () => {
  const ab = { str: 10, dex: 17, con: 13, int: 13, wis: 11, cha: 20 };
  assert.deepEqual(X.multiMissing([{ cls: 'paladin' }], 'warlock', ab, '2024'), [{ cls: 'paladin', ab: ['str'] }]);
  assert.deepEqual(X.multiMissing([{ cls: 'fighter' }], 'warlock', ab, '2024'), []);
  assert.deepEqual(X.multiMissing([{ cls: 'fighter' }], 'monk', ab, '2024'), [{ cls: 'monk', ab: ['wis'] }]);
});
test('invocações: nível, pré-requisito de outra invocação e as do nível 1', () => {
  const all = JSON.parse(fs.readFileSync(new URL('../../web/dnd/srd.json', import.meta.url), 'utf8')).invocations;
  const names = (lvl, have = []) => X.invocationsFor(all, lvl, have).map((x) => x.n);
  assert.deepEqual(names(1), ['Armor of Shadows', 'Eldritch Mind', 'Pact of the Blade', 'Pact of the Chain', 'Pact of the Tome']);
  assert.ok(!names(5).includes('Thirsting Blade'));
  assert.ok(names(5, ['Pact of the Blade']).includes('Thirsting Blade'));
  assert.ok(!names(5, ['Pact of the Blade']).includes('Pact of the Blade'));
  assert.ok(!all.find((x) => x.n === 'Agonizing Blast').t.includes('Armor of Shadows'), 'o texto de uma não engole a seguinte');
});
test('magia posta à mão, sem classe, conta; grátis e à vontade não', () => {
  const d = { built: true, ed: '2024', profs: {}, classes: [{ cls: 'cleric', lvl: 1 }], spells: [...sp(undefined, 0, 3), ...sp(undefined, 1, 4)] };
  assert.deepEqual(X.classNeeds(d, M), []);
  d.spells[3].will = true; d.spells[4].free = { max: 1 };
  assert.deepEqual(need(X.classNeeds(d, M)), { spell: 2 });
});
test('Golpe Divino oferece os espaços comuns e o de Pacto', () => {
  const D = { ed: '2024', slots: [4, 3, 3], pact: { n: 1, lv: 1 } };
  assert.deepEqual(X.smiteSlots(D, { slotsUsed: { 1: 4 }, pactUsed: 0 }), [{ v: '2', lv: 2, left: 3, d: 3 }, { v: '3', lv: 3, left: 3, d: 4 }, { v: 'p', lv: 1, left: 1, d: 2, pact: true }]);
  assert.ok(!X.smiteSlots(D, { pactUsed: 1 }).some((x) => x.pact), 'Pacto gasto não aparece');
  assert.deepEqual(X.smiteSlots({ ed: '2014', slots: [0, 0, 0, 0, 1], pact: null }, {}).map((x) => x.d), [5], '2014 para em 5d8');
  assert.deepEqual(X.smiteSlots({ ed: '2024', slots: [0, 0, 0, 0, 1], pact: null }, {}).map((x) => x.d), [6]);
});

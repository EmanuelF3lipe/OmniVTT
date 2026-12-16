import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nameIndex, subSpells, syncSubSpells, classLvlFor } from '../../web/js/dnd-subspells.js';

const srd = JSON.parse(fs.readFileSync(new URL('../../web/dnd/srd.json', import.meta.url), 'utf8'));
const ix = nameIndex(srd.spells);
const sub = (cls, id) => { const s = srd.classes[cls].subs.find((x) => x.id === id); return subSpells({ ...s, cls, ed: '2024' }, ix); };
const get = (id) => srd.spells.find((s) => s.id === id);
const dev = sub('paladin', 'oath-of-devotion');
const of = (c) => (c.sub === 'oath-of-devotion' ? dev : c.sub === 'circle-of-the-land' ? sub('druid', 'circle-of-the-land') : null);
const pal = (lvl, spells = [], x = {}) => ({ classes: [{ cls: 'paladin', lvl, sub: 'oath-of-devotion', subName: 'Oath of Devotion' }], spells, ...x });

test('lê a lista do texto e deduz o nível pelo círculo', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((c) => classLvlFor('paladin', c)), [1, 5, 9, 13, 17]);
  assert.equal(dev.list.length, 10);
  assert.deepEqual(dev.list.map((x) => x.lvl), [3, 3, 5, 5, 9, 9, 13, 13, 17, 17]);
  assert.equal(sub('cleric', 'life-domain').list.filter((x) => x.lvl === 3).length, 4);
});
test('Círculo da Terra: uma lista por terreno', () => {
  const l = sub('druid', 'circle-of-the-land');
  assert.deepEqual(Object.keys(l.lands), ['arid', 'polar', 'temperate', 'tropical']);
  assert.equal(l.list.length, 0);
});
test('lista pronta (spells/lands) vale mais que o texto; bruxo de 2014 só amplia a lista dele', () => {
  assert.deepEqual(subSpells({ cls: 'cleric', ed: '2014', feats: [{ lvl: 1, t: '' }], spells: ['bless', 'aid'] }, ix).list, [{ id: 'bless', lvl: 1 }, { id: 'aid', lvl: 3 }]);
  assert.deepEqual(subSpells({ cls: 'druid', ed: '2024', feats: [{ lvl: 14, t: '' }], spells: ['fog-cloud'] }, ix).list, [{ id: 'fog-cloud', lvl: 3 }], 'característica perdida na importação não atrasa a lista');
  assert.equal(subSpells({ cls: 'warlock', ed: '2014', feats: [], spells: ['bless'] }, ix).list.length, 0);
});
test('entram conforme o nível, sempre preparadas e da classe certa', () => {
  const r = syncSubSpells(pal(5), of, get);
  assert.equal(r.spells.length, 4);
  assert.ok(r.spells.every((s) => s.always && s.cls === 'paladin' && s.src === 'Oath of Devotion'));
  assert.equal(syncSubSpells(pal(5, r.spells, { subGot: r.subGot }), of, get), null, 'nada a mudar na segunda vez');
  assert.equal(syncSubSpells(pal(9, r.spells, { subGot: r.subGot }), of, get).spells.length, 6);
  assert.equal(syncSubSpells(pal(2), of, get), null);
});
test('escolhida antes vira sempre preparada; removida à mão não volta; outra origem fica como está', () => {
  const id = dev.list[0].id;
  const r = syncSubSpells(pal(3, [{ id, name: 'x', lvl: 1, cls: 'paladin', prep: true }]), of, get);
  assert.equal(r.spells.length, 2); assert.ok(r.spells[0].always);
  assert.equal(syncSubSpells(pal(3, r.spells.slice(1), { subGot: r.subGot }), of, get), null);
  const feat = { id, lvl: 1, always: true, src: 'Magic Initiate', free: 1 };
  assert.deepEqual(syncSubSpells(pal(3, [feat]), of, get).spells[0], feat);
});
test('trocar de subclasse ou de terreno tira as antigas', () => {
  const r = syncSubSpells(pal(3), of, get);
  const d = { classes: [{ cls: 'druid', lvl: 3, sub: 'circle-of-the-land', subName: 'L', land: 'arid' }], spells: r.spells, subGot: r.subGot };
  const a = syncSubSpells(d, of, get);
  assert.equal(a.spells.length, 3);
  const p = syncSubSpells({ classes: [{ ...d.classes[0], land: 'polar' }], ...a }, of, get);
  assert.ok(p.spells.some((s) => s.id === 'fog-cloud') && !p.spells.some((s) => s.id === 'blur'));
});

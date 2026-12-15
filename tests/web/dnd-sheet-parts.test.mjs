// Testes de web/js/dnd-sheet-parts.js. Rodar: node --test "tests/web/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSheetMode, setSheetMode, xpProgress, classLine, toggleFav, resolveFavs, suggestFavs, itemIconKey } from '../../web/js/dnd-sheet-parts.js';

const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
const XP = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
const PT = { fighter: 'Guerreiro', wizard: 'Mago' };

test('modo da ficha: escuro por padrão, guarda a escolha, ignora lixo', () => {
  const s = mem();
  assert.equal(getSheetMode(s), 'dark');
  setSheetMode('light', s); assert.equal(getSheetMode(s), 'light');
  s.setItem('lvtt.dnd.sheetMode', 'roxo'); assert.equal(getSheetMode(s), 'dark');
});
test('xpProgress: meio do nível, nível 20 e XP vazio', () => {
  assert.deepEqual(xpProgress(28500, 7, XP), { pct: 50, next: 34000 });
  assert.deepEqual(xpProgress(400000, 20, XP), { pct: 100, next: null });
  assert.deepEqual(xpProgress(NaN, 1, XP), { pct: 0, next: 300 });
});
test('classLine: uma classe com subclasse, multiclasse, nenhuma', () => {
  assert.equal(classLine([{ cls: 'fighter', lvl: 7, subName: 'Cavaleiro Arcano' }], (c) => PT[c] || c), 'Guerreiro 7 · Cavaleiro Arcano');
  assert.equal(classLine([{ cls: 'fighter', lvl: 5, subName: 'Campeão' }, { cls: 'wizard', lvl: 2 }], (c) => PT[c] || c), 'Guerreiro 5 / Mago 2');
  assert.equal(classLine([{ cls: '', lvl: 1 }], (c) => PT[c] || c), 'sem classe');
  assert.equal(classLine(undefined, (c) => c), 'sem classe');
});
test('toggleFav: põe, tira, recusa o 9º', () => {
  assert.deepEqual(toggleFav([], 'atk:a'), { list: ['atk:a'], full: false });
  assert.deepEqual(toggleFav(['atk:a', 'res:r'], 'atk:a'), { list: ['res:r'], full: false });
  const eight = Array.from({ length: 8 }, (_, i) => `res:${i}`);
  assert.deepEqual(toggleFav(eight, 'atk:x'), { list: eight, full: true });
});
test('resolveFavs: mantém a ordem e descarta o que sumiu', () => {
  const pools = { atk: new Map([['axe', { id: 'axe' }]]), act: new Map(), res: new Map([['f_surge', { id: 'f_surge' }]]), sp: new Map(), it: new Map() };
  assert.deepEqual(resolveFavs(['res:f_surge', 'atk:gone', 'atk:axe', 'lixo'], pools).map((f) => f.key), ['res:f_surge', 'atk:axe']);
});
test('suggestFavs: primeiro ataque de arma e recursos com poucos usos', () => {
  const atks = [{ id: 'breath', save: { dc: 13 } }, { id: 'axe', kind: 'melee' }, { id: 'jav', kind: 'ranged' }];
  assert.deepEqual(suggestFavs(atks, [{ id: 'f_wind', max: 3 }, { id: 'lay', max: 30 }]), ['atk:axe', 'res:f_wind']);
});
test('itemIconKey por tipo', () => {
  assert.equal(itemIconKey({ type: 'armor' }), 'armor');
  assert.equal(itemIconKey({ type: 'weapon', base: 'longbow', range: true }), 'bow');
  assert.equal(itemIconKey({ type: 'weapon', base: 'longsword' }), 'sword');
  assert.equal(itemIconKey({ heal: '2d4+2' }), 'potion');
  assert.equal(itemIconKey({ type: 'tool' }), 'tool');
  assert.equal(itemIconKey({ magic: true }), 'ring');
  assert.equal(itemIconKey({}), 'bag');
});

test('toggleFav: favoritos que sumiram não contam no limite', () => {
  const live = (k) => k !== 'it:velho';
  const r = toggleFav(['atk:a', 'it:velho'], 'res:b', 2, live);
  assert.equal(r.full, false);
  assert.deepEqual(r.list, ['atk:a', 'it:velho', 'res:b']);
  assert.equal(toggleFav(['atk:a', 'res:b'], 'sp:c', 2, live).full, true);
});

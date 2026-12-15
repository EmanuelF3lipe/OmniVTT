// Testes de web/js/dnd-effects.js. Rodar: node --test "tests/web/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../web/js/dnd-effects.js';

const ctx = (o = {}) => ({ ed: '2024', slot: 1, lvl: 5, mod: 3, ab: 'int', by: 'mago', ...o });
const sp = (id, o = {}) => ({ id, name: id, ed: '2024', lvl: 1, dur: '1 minute', ...o });
const on = (...es) => ({ efx: Object.fromEntries(es.map((e) => [e.k, e])) });

test('Mage Armor: base 13 + DES sem armadura; com armadura não muda', () => {
  const M = E.sumMods(on(E.spellEffect(sp('mage-armor', { dur: '8 hours' }), ctx()).e));
  assert.equal(E.acWith(12, M, { dex: 2, armor: false, shield: 0 }), 15);
  assert.equal(E.acWith(12, M, { dex: 2, armor: false, shield: 2 }), 17);
  assert.equal(E.acWith(16, M, { dex: 2, armor: true, shield: 0 }), 16);
  assert.equal(E.acWith(18, M, { dex: 2, armor: false, shield: 0 }), 18, 'CA manual maior vence');
});
test('bônus somam com a base e o mínimo vale por último', () => {
  const e = (k, o) => E.spellEffect(sp(k, o), ctx()).e;
  assert.equal(E.acWith(12, E.sumMods(on(e('mage-armor'), e('shield'), e('haste'))), { dex: 2, armor: false, shield: 0 }), 22);
  assert.equal(E.acWith(12, E.sumMods(on(e('barkskin'))), { dex: 2 }), 17);
  assert.equal(E.acWith(12, E.sumMods(on(E.spellEffect(sp('barkskin', { ed: '2014' }), ctx()).e)), { dex: 2 }), 16);
  assert.equal(E.acWith(19, E.sumMods(on(e('barkskin'))), { dex: 2 }), 19);
});
test('efeito apagado (null) não conta', () => {
  assert.equal(E.sumMods({ efx: { shield: null } }).ac, 0);
  assert.deepEqual(E.effectsOf({}), []);
});
test('deslocamento: soma e depois multiplica', () => {
  const M = E.sumMods(on(E.spellEffect(sp('haste'), ctx()).e, E.spellEffect(sp('longstrider'), ctx()).e));
  assert.equal(E.speedWith(30, M), 80);
});
test('Bladesong: CA +INT (mínimo 1), +10 ft, Acrobacia, concentração; recusa armadura e escudo', () => {
  const f = (o) => E.featureEffect('bladesong', { ed: '2014', m: { int: 4 }, clsLvl: () => 14, ...o });
  const M = E.sumMods(on(f().e));
  assert.equal(M.ac, 4); assert.equal(M.speed, 10); assert.equal(M.conc, 4);
  assert.ok(E.advNames(M, 'adv', 'skill:acrobatics').length);
  assert.equal(M.w[0].flat, 4, '14º nível de 2014: +INT no dano corpo a corpo');
  assert.equal(E.featureEffect('bladesong', { ed: '2014', m: { int: 0 }, clsLvl: () => 2 }).e.m.ac, 1);
  assert.equal(E.featureEffect('bladesong', { ed: '2024', m: { int: 4 }, clsLvl: () => 3 }).e.m.w[0].ab, 'int');
  assert.ok(f({ shield: {} }).no); assert.ok(f({ armor: { armor: 'medium' } }).no);
  assert.ok(!f({ armor: { armor: 'light' } }).no, '2014 permite armadura leve');
  assert.ok(E.featureEffect('bladesong', { ed: '2024', m: { int: 4 }, clsLvl: () => 3, armor: { armor: 'light' } }).no);
});
test('Bênção e Perdição: dado no ataque e na salvaguarda', () => {
  const M = E.sumMods(on(E.spellEffect(sp('bless'), ctx()).e));
  assert.equal(E.diceFor(M.atk), '+1d4'); assert.equal(E.saveDice(M, 'wis'), '+1d4');
  const s = E.spellEffect(sp('bane'), ctx());
  assert.equal(s.on, 'fail'); assert.equal(E.diceFor(E.sumMods(on(s.e)).atk), '-1d4');
});
test('magia que não deixa efeito devolve null', () => { assert.equal(E.spellEffect(sp('fireball'), ctx()), null); });
test('espaço maior melhora a Arma Mágica e a Ajuda', () => {
  const mw = (ed, slot) => E.spellEffect(sp('magic-weapon', { ed }), ctx({ ed, slot })).e.m.w[0].atk;
  assert.deepEqual([mw('2024', 2), mw('2024', 3), mw('2024', 6), mw('2014', 3), mw('2014', 4)], [1, 2, 3, 1, 2]);
  assert.equal(E.spellEffect(sp('aid'), ctx({ slot: 3 })).e.m.hpMax, 10);
});
test('modificador de arma vale só para a arma e o tipo certos', () => {
  const M = { w: [{ wid: 'a', atk: 1 }, { on: 'melee', flat: 2 }, { base: ['club'], ab: 'wis' }] };
  assert.deepEqual(E.weaponMods(M, { id: 'a', base: 'longsword', melee: true }).map((x) => x.atk || x.flat), [1, 2]);
  assert.equal(E.weaponMods(M, { id: 'b', base: 'longbow', melee: false }).length, 0);
  assert.equal(E.weaponMods(M, { id: null, melee: true, unarmed: true }).length, 0);
});
test('Booming Blade: dano extra e de movimento por nível', () => {
  const b = (lvl) => E.weaponCantrip(sp('booming-blade', { ed: '2014', lvl: 0 }), ctx({ lvl }));
  assert.equal(b(1).extra, null); assert.deepEqual(b(1).hit.m.move, { d: '1d8', t: 'thunder' });
  assert.deepEqual(b(5).extra, { d: '1d8', t: 'thunder' }); assert.equal(b(5).hit.m.move.d, '2d8');
  assert.equal(b(11).extra.d, '2d8'); assert.equal(b(17).hit.m.move.d, '4d8');
});
test('Green-Flame Blade e True Strike', () => {
  assert.equal(E.weaponCantrip(sp('green-flame-blade', { ed: '2014' }), ctx({ lvl: 1 })).leap.d, '3');
  assert.equal(E.weaponCantrip(sp('green-flame-blade', { ed: '2014' }), ctx({ lvl: 5 })).leap.d, '1d8+3');
  const t = E.weaponCantrip(sp('true-strike'), ctx({ lvl: 5 }));
  assert.equal(t.ab, 'int'); assert.equal(t.extra.d, '1d6');
  assert.equal(E.weaponCantrip(sp('true-strike', { ed: '2014' }), ctx()), null);
});
test('duração lida do texto', () => {
  assert.deepEqual(['1 round', 'Up to 1 minute', '10 minutes', '1 hour', '8 hours', 'Until dispelled', ''].map(E.durRounds), [1, 10, 100, 600, 4800, 0, 0]);
});

const cb = (cur, round, ids = ['a', 'b', 'c']) => ({ cur, round, ids });
test('efeito de 1 rodada feito no próprio turno acaba no início do próximo', () => {
  const e = { k: 'x', rounds: 1, by: 'A', ...E.startTimer(1, 'b', cb('b', 2)) };
  assert.deepEqual(E.tick([e], cb('c', 2), () => 'b').drop, []);
  assert.deepEqual(E.tick([e], cb('a', 3), () => 'b').drop, []);
  assert.deepEqual(E.tick([e], cb('b', 3), () => 'b').drop, ['x']);
});
test('Escudo usado como reação antes do próprio turno acaba nesse turno', () => {
  const e = { k: 'x', rounds: 1, ...E.startTimer(1, 'c', cb('a', 2)) };
  assert.deepEqual(E.tick([e], cb('c', 2), () => 'c').drop, ['x']);
});
test('1 minuto conta 10 turnos e voltar o turno não conta de novo', () => {
  let e = { k: 'x', rounds: 10, ...E.startTimer(10, 'a', cb('a', 1)) };
  const r = E.tick([e], cb('a', 2), () => 'a');
  assert.deepEqual(r.set, { x: { left: 9, last: 2, ent: 'a' } });
  e = { ...e, ...r.set.x };
  assert.deepEqual(E.tick([e], cb('a', 2), () => 'a').set, {});
  assert.deepEqual(E.tick([e], cb('a', 1), () => 'a').set, {});
});
test('efeito ligado fora do combate entra na contagem quando ele começa', () => {
  const r = E.tick([{ k: 'x', rounds: 10, by: 'A' }], cb('a', 1), () => 'b');
  assert.deepEqual(r.set.x, { left: 10, last: 1, ent: 'b' });
  assert.deepEqual(E.tick([{ k: 'h', rounds: 4800, by: 'A' }], cb('a', 1), () => 'b').set, {}, 'horas não contam');
});

test('fim por concentração perdida, trocada ou refeita', () => {
  const e = { k: 'bless', n: 'Bless', by: 'A', conc: 'Bless', cid: '1' };
  const st = (conc, concId) => E.staleEffects([e], { casters: (id) => (id === 'A' ? { conc, concId } : null) });
  assert.deepEqual(st('Bless', '1'), []);
  assert.deepEqual(st('', ''), ['bless']); assert.deepEqual(st('Haste', '2'), ['bless']);
  assert.deepEqual(st('Bless', '2'), ['bless'], 'conjurada de novo em outro alvo');
  assert.deepEqual(E.staleEffects([e], { casters: () => null }), ['bless'], 'conjurador apagado');
  assert.deepEqual(E.staleEffects([e], { casters: () => ({ conc: 'Bless', concId: '1', hp: { cur: 0 } }) }), ['bless'], 'conjurador com 0 PV');
});
test('Fúria acaba com 0 PV ou incapacitado; Bladesong com escudo', () => {
  const rage = E.featureEffect('rage', { ed: '2024', m: {}, rage: 2, clsLvl: () => 1 }).e;
  const base = { casters: () => ({}), down: false, armor: null, shield: null };
  assert.deepEqual(E.staleEffects([rage], base), []);
  assert.deepEqual(E.staleEffects([rage], { ...base, down: true }), ['rage']);
  const song = E.featureEffect('bladesong', { ed: '2014', m: { int: 3 }, clsLvl: () => 2 }).e;
  assert.deepEqual(E.staleEffects([song], { ...base, shield: {} }), ['bladesong']);
});
test('descanso curto tira o que dura até 1 hora; fim do combate, até 1 minuto', () => {
  const L = [{ k: 'a', rounds: 10 }, { k: 'b', rounds: 600 }, { k: 'c', rounds: 4800 }, { k: 'd', rounds: 0 }];
  assert.deepEqual(E.endedBy(L, 'short'), ['a', 'b']); assert.deepEqual(E.endedBy(L, 'combat'), ['a']);
  assert.deepEqual(E.endedBy(L, 'long'), ['a', 'b', 'c', 'd']);
});
test('acerto: natural 20 acerta, 1 erra, sem CA não decide', () => {
  assert.equal(E.isHit({ ac: 30, crit: 20 }, { nat: 20, total: 22 }), true);
  assert.equal(E.isHit({ ac: 5, crit: 20 }, { nat: 1, total: 12 }), false);
  assert.equal(E.isHit({ ac: 15, crit: 20 }, { nat: 9, total: 15 }), true);
  assert.equal(E.isHit({ crit: 20 }, { nat: 9, total: 15 }), false);
});
test('resumo em português', () => {
  assert.equal(E.describe(E.spellEffect(sp('shield'), ctx()).e), 'CA +5');
  assert.match(E.describe(E.spellEffect(sp('mage-armor'), ctx()).e), /CA 13 \+ DES/);
  assert.match(E.describe(E.weaponCantrip(sp('booming-blade'), ctx({ lvl: 5 })).hit), /2d8 de trovão se mover/i);
});

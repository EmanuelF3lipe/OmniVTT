// D&D 5e (2014 e 2024) — núcleo: valores derivados da ficha, rolagens, ataque contra a CA, dano por
// tipo (resistência/imunidade/vulnerabilidade), salvaguardas por alvo, concentração, testes contra a
// morte, conjuração de magias (cartão no chat, círculo, escalonamento), HUD de ações do token e combate.
// A ficha em si fica em dnd-sheet.js.
import { S, on, send, isGM, canControl, viewScene, viewSceneId } from './net.js';
import { $, esc, toast, randomId } from './util.js';
import * as R from './dnd-rules.js';
import { DD, ensureData, edition, get, spellByName } from './dnd-data.js';
import { V } from './iso.js';
import { I, SCHOOL_ICON } from './dnd-icons.js';
import * as E from './dnd-effects.js';
import { classProfs, hasStyle, hasPick, smiteSlots } from './dnd-multi.js';
import { castEffect, pickTargets, pickWeapon, bindWeapon, pickChoice, efxChips, removeEffects, dropCondEffects, initEfx } from './dnd-efx.js';
import { subclassRes, hitRiders, riderButtons, runRider, turnKey } from './dnd-riders.js';

export const isDND = () => S.world?.system === 'dnd';
export const DND_KINDS = ['dchar', 'dmon'];
export const isDNDActor = (a) => DND_KINDS.includes(a?.kind);
const { AB, mod, sg } = R;

// ================================================================ padrões
export function dndDefaults(kind) {
  const ed = edition();
  if (kind === 'dmon') return { ed, accent: '#b3392f', mon: { name: 'Novo Monstro', size: 'medium', type: 'Humanoid', align: '', ac: 12, hp: 11, hd: '2d8+2', speed: { walk: 30 }, str: 10, dex: 12, con: 12, int: 10, wis: 10, cha: 10, cr: '1/4', xp: 50, pb: 2, pp: 10, actions: [{ n: 'Clava', t: 'Melee Attack Roll: +2, reach 5 ft. Hit: 2 (1d4) Bludgeoning damage.', m: { atk: { kind: 'melee', bonus: 2, reach: 5 }, dmg: [{ d: '1d4', t: 'bludgeoning' }] } }] }, hp: { cur: 11, max: 11, temp: 0 }, legUsed: 0, used: {}, spent: {} };
  return {
    ed, accent: '#c9a227', realname: '', species: null, sub: null, background: null, classes: [], abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    hp: { cur: 1, max: 1, temp: 0 }, hpBonus: 0, death: { s: 0, f: 0 }, profs: { skills: {}, saves: [], armor: [], weapons: [], tools: [], langs: ['Common'] },
    items: [], money: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, spells: [], slotsUsed: {}, pactUsed: 0, resUsed: {}, hdUsed: {}, freeUsed: {}, feats: [], custom: [], customRes: [],
    exhaustion: 0, insp: false, xp: 0, align: '', notes: '', bio: {}, ac: { mode: 'auto', manual: 10, bonus: 0 }, speed: 30, speedBonus: 0, initBonus: 0, conc: '',
    res: [], imm: [], vuln: [], senses: { dv: 0 }, size: 'medium', style: '', masteries: [], atkCustom: [], built: false,
  };
}

// ================================================================ derivados
const hasFeat = (d, id) => (d.feats || []).some((f) => f.id === id || f.id?.startsWith(id + '-'));
export const clsLvl = (d, cls) => (d.classes || []).filter((c) => c.cls === cls).reduce((s, c) => s + (+c.lvl || 0), 0);
/** Dados de Energia Psiônica: Guerreiro Psíquico (Psi Warrior) e Lâmina da Alma (Soulknife), a partir do 3º nível. */
function psiDice(d, ed, pb) {
  const lv = hasSub(d, 'fighter', /psi/i) ? clsLvl(d, 'fighter') : hasSub(d, 'rogue', /soul/i) ? clsLvl(d, 'rogue') : 0;
  if (lv < 3) return null;
  const die = lv >= 17 ? 12 : lv >= 11 ? 10 : lv >= 5 ? 8 : 6;
  const n = ed === '2014' ? 2 * pb : lv >= 17 ? 12 : lv >= 13 ? 10 : lv >= 9 ? 8 : lv >= 5 ? 6 : 4;
  return { die, n };
}
const hasSub = (d, cls, re) => (d.classes || []).some((c) => c.cls === cls && re.test(c.sub || ''));

export function derive(a) {
  if (a.kind === 'dmon') return deriveMon(a);
  const d = a.data || {}, ed = d.ed || edition();
  const M = E.sumMods(d); // efeitos ativos (Mage Armor, Bladesong, Bênção…)
  const cls = (d.classes || []).filter((c) => c.cls && +c.lvl > 0);
  const lvl = Math.max(1, cls.reduce((s, c) => s + (+c.lvl || 0), 0));
  // valores manuais da ficha (data.ovr): vazio = calculado; preenchido = vale o que o jogador digitou
  const O = d.ovr || {};
  const has = (v) => v !== undefined && v !== null && v !== '' && !Number.isNaN(+v);
  const pb = has(O.pb) ? +O.pb : R.profBonus(lvl);
  const ab = {}, m = {};
  for (const k of AB) { ab[k] = +d.abil?.[k] || 10; for (const it of d.items || []) if (it.equipped && it.setAbil?.[k] && (!it.attune || it.attuned)) ab[k] = Math.max(ab[k], +it.setAbil[k]); m[k] = mod(ab[k]); }
  const c1 = cls[0] && R.classDef(cls[0].cls, ed);
  const exh = +d.exhaustion || 0;
  const exPen = ed === '2024' ? -2 * exh : 0;
  // salvaguardas (classe inicial + extras + Resiliente)
  const saveProf = new Set([...(c1?.saves || []), ...(d.profs?.saves || [])]);
  for (const f of d.feats || []) if (f.id === 'resilient' && f.ab) saveProf.add(f.ab);
  const saves = {};
  const itemSave = (d.items || []).filter((i) => i.equipped && (!i.attune || i.attuned)).reduce((s, i) => s + (+i.saveBonus || 0), 0);
  const auraPal = clsLvl(d, 'paladin') >= 6 ? Math.max(1, m.cha) : 0;
  for (const k of AB) saves[k] = { b: m[k] + (saveProf.has(k) ? pb : 0) + itemSave + auraPal + (+d.saveBonus?.[k] || 0) + exPen + E.saveFlat(M, k), prof: saveProf.has(k) };
  for (const k of AB) if (has(O.save?.[k])) { saves[k].auto = saves[k].b; saves[k].b = +O.save[k] + E.saveFlat(M, k); }
  // perícias
  const jack = clsLvl(d, 'bard') >= 2;
  const reliable = clsLvl(d, 'rogue') >= 11;
  const skills = {};
  for (const [k, [, abk]] of Object.entries(R.SKILLS)) {
    const p = +d.profs?.skills?.[k] || 0;
    const b = m[abk] + (p >= 2 ? pb * 2 : p >= 1 ? pb : jack ? Math.floor(pb / 2) : 0) + (+d.skillBonus?.[k] || 0) + exPen + (M.skill[k] || 0);
    skills[k] = { b, p, ab: abk };
    if (has(O.skill?.[k])) { skills[k].auto = b; skills[k].b = +O.skill[k] + (M.skill[k] || 0); }
  }
  const obs = hasFeat(d, 'observant') && ed === '2014' ? 5 : 0;
  const pp = has(O.pp) ? +O.pp : 10 + skills.perception.b + obs;
  // iniciativa
  let init = m.dex + (+d.initBonus || 0) + exPen;
  if (hasFeat(d, 'alert')) init += ed === '2014' ? 5 : pb;
  if (jack) init += ed === '2024' ? 0 : Math.floor(pb / 2);
  // armadura
  const eq = (d.items || []).filter((i) => i.equipped);
  const armor = eq.find((i) => i.type === 'armor' && i.armor !== 'shield');
  const shield = eq.find((i) => i.type === 'armor' && i.armor === 'shield');
  let ac;
  if (d.ac?.mode === 'manual') ac = +d.ac.manual || 10;
  else {
    const cands = [10 + m.dex];
    if (armor) {
      const base = R.ARMORS.find((x) => x.id === armor.base) || {};
      const dexCap = armor.dexCap ?? base.dex ?? 99;
      const mam = hasFeat(d, 'medium-armor-master') && (armor.armor || base.type) === 'medium' ? 1 : 0;
      cands.length = 0;
      cands.push((+armor.ac || base.ac || 10) + Math.min(m.dex, dexCap + mam) + (+armor.bonus || 0));
    } else {
      if (clsLvl(d, 'barbarian')) cands.push(10 + m.dex + m.con);
      if (clsLvl(d, 'monk') && !shield) cands.push(10 + m.dex + m.wis);
      if (hasSub(d, 'sorcerer', /draconic/)) cands.push((ed === '2024' ? 10 : 13) + m.dex + (ed === '2024' ? m.cha : 0));
      if (d.mageArmor) cands.push(13 + m.dex);
    }
    ac = Math.max(...cands) + (shield ? 2 + (+shield.bonus || 0) : 0);
    if (hasStyle(d, 'defense') && armor) ac += 1;
    ac += eq.filter((i) => i.acBonus && (!i.attune || i.attuned)).reduce((s, i) => s + (+i.acBonus || 0), 0);
    ac += +d.ac?.bonus || 0;
  }
  // PV
  let hpMax = 0, first = true;
  for (const c of cls) {
    const def = R.classDef(c.cls, ed);
    const hd = +c.hd || def?.hd || 8;
    for (let i = 0; i < +c.lvl; i++) {
      const rolled = c.hp?.[i];
      hpMax += first ? hd : rolled ? +rolled : Math.floor(hd / 2) + 1;
      first = false;
    }
  }
  if (!cls.length) hpMax = 8;
  let hpLvl = m.con;
  if (hasFeat(d, 'tough')) hpLvl += 2;
  if (d.species?.hpLvl || (d.species?.id === 'dwarf' && ed === '2024') || d.sub?.id === 'hill-dwarf') hpLvl += 1;
  if (hasSub(d, 'sorcerer', /draconic/)) hpMax += clsLvl(d, 'sorcerer');
  hpMax = Math.max(1, hpMax + hpLvl * lvl + (+d.hpBonus || 0));
  if (ed === '2014' && exh >= 4) hpMax = Math.floor(hpMax / 2);
  const hpAuto = hpMax;
  if (has(O.hpMax)) hpMax = Math.max(1, +O.hpMax);
  // deslocamento
  let speed = (+d.speed || 30) + (+d.speedBonus || 0);
  const heavy = armor && ((armor.armor || R.ARMORS.find((x) => x.id === armor.base)?.type) === 'heavy');
  if (clsLvl(d, 'barbarian') >= 5 && !heavy) speed += 10;
  if (clsLvl(d, 'monk') >= 2 && !armor && !shield) speed += R.classDef('monk', ed).cols.move(clsLvl(d, 'monk'));
  if (hasFeat(d, 'mobile') || hasFeat(d, 'speedy')) speed += 10;
  if (ed === '2024') speed = Math.max(0, speed - 5 * exh);
  else if (exh >= 5) speed = 0; else if (exh >= 2) speed = Math.floor(speed / 2);
  // conjuração
  const casting = cls.map((c) => {
    const def = R.classDef(c.cls, ed);
    const third = R.THIRD_SUBS.includes(c.sub);
    const abk = third ? 'int' : def?.castAb;
    if (!abk) return null;
    return { cls: c.cls, ab: abk, dc: 8 + pb + m[abk] + (+d.spellDcBonus || 0), atk: pb + m[abk] + (+d.spellAtkBonus || 0) + exPen, lvl: +c.lvl };
  }).filter(Boolean);
  // ficha manual: atributo de conjuração escolhido à mão (classes que o programa não conhece)
  if (!casting.length && AB.includes(O.castAb)) casting.push({ cls: '', ab: O.castAb, dc: 8 + pb + m[O.castAb] + (+d.spellDcBonus || 0), atk: pb + m[O.castAb] + (+d.spellAtkBonus || 0) + exPen, lvl, manual: true });
  for (const c of casting) { c.dcAuto = c.dc; c.atkAuto = c.atk; if (has(O.dc)) c.dc = +O.dc; if (has(O.atk)) c.atk = +O.atk; if (c.cls === 'sorcerer' || c.manual) c.dc += M.dc; }
  const slots = R.slotsFor(cls.filter((c) => R.classDef(c.cls, ed)?.caster !== 'pact').map((c) => ({ cls: c.cls, lvl: +c.lvl, sub: c.sub })), ed);
  const slotsAuto = [...slots];
  for (let lv = 1; lv <= 9; lv++) if (has(O.slots?.[lv])) { while (slots.length < lv) slots.push(0); slots[lv - 1] = Math.max(0, +O.slots[lv]); }
  while (slots.length && !slots[slots.length - 1]) slots.pop();
  const wl = clsLvl(d, 'warlock');
  const pact = wl ? R.pactSlots(wl) : null;
  // recursos
  const res = [];
  for (const c of cls) for (const r of R.resourcesFor(c.cls, +c.lvl, ed, m)) if (!res.some((x) => x.id === r.id)) res.push(r);
  if (hasFeat(d, 'lucky')) res.push({ id: 'lucky', n: 'Sortudo', max: ed === '2014' ? 3 : pb, reset: 'long' });
  if (d.species?.id === 'dragonborn') res.push({ id: 'breath', n: 'Sopro', max: ed === '2024' ? pb : 1, reset: ed === '2024' ? 'long' : 'short' });
  if (d.species?.id === 'orc' && ed === '2024') res.push({ id: 'adrenaline', n: 'Fúria Adrenalínica', max: pb, reset: 'short' });
  if ((d.species?.id === 'orc' && ed === '2024') || d.species?.id === 'half-orc') res.push({ id: 'relentless', n: 'Resistência Implacável', max: 1, reset: 'long' });
  if (d.species?.id === 'goliath' && ed === '2024') res.push({ id: 'giant', n: 'Ancestralidade Gigante', max: pb, reset: 'long' });
  if (hasFeat(d, 'inspiring-leader') && ed === '2014') res.push({ id: 'leader', n: 'Líder Inspirador', max: 1, reset: 'short' });
  const psi = psiDice(d, ed, pb);
  if (psi) res.push({ id: 'psi', n: `Dados de Energia Psiônica (d${psi.die})`, max: psi.n, reset: 'long', shortPlus1: true });
  // recursos de subclasse (Dados de Superioridade, Disparo Arcano, Poder de Gigante, Proteção Arcana…)
  const sr = subclassRes(d, ed, pb, m);
  for (const r of sr.res) if (!res.some((x) => x.id === r.id)) res.push(r);
  for (const r of d.customRes || []) res.push({ id: 'c_' + r.id, n: r.n, max: +r.max || 0, reset: r.reset || 'long', custom: true });
  // características ativáveis lidas do texto (Flurry of Blows, Darkflight…): as de usos limitados viram recurso
  const feats = featureDefs(d, ed, pb, m);
  // características cujo contador já é um recurso de subclasse (não cria um segundo contador)
  const POOL = { giantsmight: 'giantsmight', dreadfulstrike: 'dreadful', arcanejolt: 'jolt', arcaneshot: 'arcaneshot' };
  for (const f of feats) if (POOL[f.key] && res.some((x) => x.id === POOL[f.key])) { f.max = 0; f.poolId = POOL[f.key]; }
  for (const f of feats) if (f.max && !res.some((x) => x.id === 'f_' + f.key)) res.push({ id: 'f_' + f.key, n: f.n, max: f.max, reset: f.reset });
  for (const r of res) r.used = Math.min(r.max, +d.resUsed?.[r.id] || 0);
  // dados de vida
  const hd = {};
  for (const c of cls) { const s = +c.hd || R.classDef(c.cls, ed)?.hd || 8; hd[s] = (hd[s] || 0) + (+c.lvl || 0); }
  const crit = hasSub(d, 'fighter', /champion/) ? (clsLvl(d, 'fighter') >= 15 ? 18 : clsLvl(d, 'fighter') >= 3 ? 19 : 20) : 20;
  // efeitos ativos: valem por cima do automático e também dos valores manuais
  const acx = { dex: m.dex, armor: !!armor, shield: shield ? 2 + (+shield.bonus || 0) : 0 };
  ac = E.acWith(ac, M, acx);
  speed = E.speedWith(speed, M);
  hpMax += M.hpMax;
  // automáticos guardados para a ficha mostrar no modo de edição
  const auto = { pb: R.profBonus(lvl), ac, init, speed, hpMax: hpAuto, pp: 10 + (skills.perception.auto ?? skills.perception.b) + obs, slots: slotsAuto };
  if (has(O.ac)) ac = E.acWith(+O.ac, M, acx);
  if (has(O.init)) init = +O.init;
  if (has(O.speed)) speed = E.speedWith(+O.speed, M);
  const D = { M, ed, lvl, pb, auto, ab, m, saves, skills, pp, init, ac, hpMax, speed, casting, slots, pact, res, hd, crit, exh, exPen, armor, shield, heavy, reliable, jack, cls, feats,
    psiDie: psi?.die || 0, psiStrike: !!psi && hasSub(d, 'fighter', /psi/i), ...sr.info,
    carry: ab.str * 15 * (d.size === 'large' ? 2 : 1), sneak: clsLvl(d, 'rogue') ? Math.ceil(clsLvl(d, 'rogue') / 2) : 0,
    rage: clsLvl(d, 'barbarian') ? R.classDef('barbarian', ed).cols.rageDmg(clsLvl(d, 'barbarian')) : 0,
    martial: clsLvl(d, 'monk') ? R.classDef('monk', ed).cols.martialDie(clsLvl(d, 'monk')) : 0,
    inspDie: clsLvl(d, 'bard') ? R.classDef('bard', ed).cols.inspDie(clsLvl(d, 'bard')) : 0,
    extraAttacks: Math.max(hasPick(d, 'Thirsting Blade') ? 1 : 0, ...cls.map((c) => (R.classDef(c.cls, ed)?.extraAttack || []).filter((l) => +c.lvl >= l).length)),
    smite: ed === '2014' && clsLvl(d, 'paladin') >= 2,
    res2: [...(d.res || [])], imm: [...(d.imm || [])], vuln: [...(d.vuln || [])] };
  if (d.species?.res) D.res2.push(...d.species.res);
  D.res2.push(...M.res);
  D.imm.push(...M.imm);
  D.resNM = M.resNM;
  if (isRaging(a)) D.res2.push('bludgeoning', 'piercing', 'slashing');
  D.attacks = attacksFor(a, D);
  return D;
}
/** Em Fúria: pelo efeito da ficha (vale em qualquer cena) ou pela condição posta à mão no token. */
export const isRaging = (a) => !!a?.data?.efx?.rage || tokensOf(a).some((t) => t.conds?.includes('raging'));

function deriveMon(a) {
  const d = a.data || {}, mo = d.mon || {};
  const ab = {}, m = {};
  for (const k of AB) { ab[k] = +mo[k] || 10; m[k] = mod(ab[k]); }
  const pb = +mo.pb || 2;
  const saves = {}, skills = {};
  for (const k of AB) saves[k] = { b: mo.saves?.[k] ?? m[k], prof: mo.saves?.[k] != null };
  for (const [k, [, abk]] of Object.entries(R.SKILLS)) skills[k] = { b: mo.skills?.[k] ?? m[abk], p: mo.skills?.[k] != null ? 1 : 0, ab: abk };
  const M = E.sumMods(d);
  for (const k of AB) saves[k].b += E.saveFlat(M, k);
  for (const k of Object.keys(M.skill)) if (skills[k]) skills[k].b += M.skill[k];
  const D = { M, ed: d.ed || edition(), mon: true, lvl: 0, pb, ab, m, saves, skills, pp: +mo.pp || 10 + m.wis, init: mo.init ?? m.dex, ac: E.acWith(+mo.ac || 10, M, { dex: m.dex }), hpMax: +d.hp?.max || +mo.hp || 1,
    speed: E.speedWith(+mo.speed?.walk || 0, M), crit: 20, res2: [...splitList(mo.res), ...M.res], imm: [...splitList(mo.imm), ...M.imm], vuln: splitList(mo.vuln), resNM: [...splitList(mo.res, true), ...M.resNM], immNM: splitList(mo.imm, true), cimm: mo.cimm || [], slots: [], res: [], casting: [] };
  D.attacks = monAttacks(a, D);
  return D;
}
// "bludgeoning, piercing, and slashing from nonmagical attacks": esses tipos só valem contra ataque não mágico (nm = true devolve só eles;
// sem nm, os condicionais ficam de fora). "from magical attacks" (o contrário) é raro e fica como está no texto.
const NONMAG = /nonmagic|not magical|is nonmagical|aren't (?:silvered|adamantine|iron)|not made with/;
const splitList = (s, nm = false) => String(s || '').toLowerCase().split(';').filter((seg) => NONMAG.test(seg) === nm).join(',').split(/[,]|\band\b/).map((x) => x.trim()).flatMap((x) => R.DMG[x] ? [x] : Object.keys(R.DMG).filter((k) => new RegExp(`\\b${k}\\b`).test(x)));

// ================================================================ ataques
/** Soma o dano dos efeitos às partes de um ataque (parte sem tipo = tipo do ataque; a negativa entra na primeira parte). */
function addFxDmg(parts, mods) {
  for (const x of mods) {
    if (!x.dmg || !parts.length) continue;
    if (/^-/.test(x.dmg.d)) parts[0] = { ...parts[0], d: parts[0].d + x.dmg.d };
    else parts.push({ d: x.dmg.d, t: x.dmg.t || parts[0].t });
  }
  return parts;
}
/** Arma do Pacto: data.pactWeapon, se ainda estiver equipada; senão a primeira arma corpo a corpo equipada. */
export const meleeWeapon = (i) => i.type === 'weapon' && i.equipped && !String(R.WEAPONS.find((w) => w.id === i.base)?.cat || i.cat || '').endsWith('ranged');
function pactWeapon(d, D) {
  if (!D.pact || !hasPick(d, 'Pact of the Blade')) return null;
  const L = (d.items || []).filter(meleeWeapon);
  return (L.find((i) => i.id === d.pactWeapon) || L[0])?.id || null;
}
/** Ataques do personagem: armas equipadas, ataque desarmado e ataques personalizados. over.ab força o atributo (True Strike). */
export function attacksFor(a, D, over = null) {
  const d = a.data, ed = D.ed;
  const out = [];
  const wprof = new Set([...(d.profs?.weapons || []).map((x) => x.toLowerCase())]);
  for (const w of classProfs(D.cls, ed).weapons) wprof.add(w);
  // Pacto da Lâmina: a arma escolhida (ou a primeira corpo a corpo equipada) pode usar Carisma
  const pactW = pactWeapon(d, D);
  const monk = clsLvl(d, 'monk');
  const raging = isRaging(a);
  for (const it of (d.items || []).filter((i) => i.type === 'weapon' && i.equipped)) {
    const base = R.WEAPONS.find((w) => w.id === it.base) || { cat: it.cat || 'simple-melee', d: it.dmg || '1d4', t: it.dt || 'bludgeoning', props: it.props || [], name: it.name };
    const o14 = ed === '2014' ? R.WEAPONS_2014[base.name] : null;
    const props = it.props || o14?.props || base.props;
    const finesse = props.includes('finesse');
    const ranged = base.cat.endsWith('ranged');
    // armas de monge: corpo a corpo simples (e espada curta / marciais leves em 2024), sem Duas Mãos nem Pesada
    const monkW = monk && !ranged && (base.cat.startsWith('simple') || (ed === '2024' && props.includes('light')) || base.id === 'shortsword') && !props.includes('two-handed') && !props.includes('heavy');
    let abk = ranged ? 'dex' : 'str';
    if ((finesse || monkW) && D.m.dex > D.m.str) abk = 'dex';
    const wm = E.weaponMods(D.M, { id: it.id, base: base.id, melee: !ranged });
    for (const x of wm) if (x.ab && D.m[x.ab] > D.m[abk]) abk = x.ab;
    const isPact = pactW === it.id;
    if (isPact && D.m.cha > D.m[abk]) abk = 'cha';
    if (over?.ab) abk = over.ab;
    const wSum = (k) => wm.reduce((s, x) => s + (+x[k] || 0), 0);
    const cat = base.cat.split('-')[0];
    const prof = isPact || wprof.has(cat) || wprof.has(String(base.name).toLowerCase()) || wprof.has(base.id) || (cat === 'martial' && wprof.has('martial-light') && props.includes('light')) || (cat === 'martial' && wprof.has('martial-finesse-light') && (props.includes('finesse') || props.includes('light')));
    const mb = +it.bonus || 0;
    let bonus = D.m[abk] + (prof ? D.pb : 0) + mb + (+it.atkBonus || 0) + (D.exPen || 0) + wSum('atk');
    if (hasStyle(d, 'archery') && ranged) bonus += 2;
    let dice = it.dmg || o14?.d || base.d;
    if (monkW && D.martial && /^1?d(\d+)$/.test(dice) && +dice.split('d')[1] < D.martial) dice = '1d' + D.martial;
    const die = wm.find((x) => x.die)?.die;
    if (die) dice = /^d/.test(die) ? '1' + die : die;
    let flat = D.m[abk] + mb + (+it.dmgBonus || 0) + wSum('flat');
    if (raging && abk === 'str' && !ranged) flat += D.rage;
    // Duelo: só com a arma numa mão (a empunhadura versátil a duas mãos fica sem o +2)
    const flat2 = flat;
    if (hasStyle(d, 'dueling') && !ranged && !props.includes('two-handed')) flat += 2;
    const parts = [{ d: dice + (flat ? sg(flat) : ''), t: it.dt || base.t }];
    if (it.extraDmg) parts.push({ d: it.extraDmg, t: it.extraType || 'fire' });
    addFxDmg(parts, wm);
    const vers = die ? null : props.find((p) => p.startsWith('versatile:'));
    const range = base.range ? `${base.range[0]}/${base.range[1]} ft` : props.includes('reach') ? '10 ft' : '5 ft';
    out.push({ id: 'w:' + it.id, n: it.name, kind: ranged ? 'ranged' : 'melee', bonus, dmg: parts, crit: D.crit, range, props, mastery: ed === '2024' && (d.masteries || []).includes(base.id) ? base.mastery : '', prof, abk, wb: base.id || '',
      vers: vers ? [{ d: vers.split(':')[1] + (flat2 ? sg(flat2) : ''), t: it.dt || base.t }, ...parts.slice(1)] : null, thrown: props.includes('thrown'), item: it.id, src: 'arma', magic: !!(mb || wm.some((x) => x.magic) || it.magic || (it.rarity && it.rarity !== 'common') || it.extraDmg) });
  }
  // ataque desarmado
  const ud = monk ? `1d${D.martial}` : '1';
  const uab = monk && D.m.dex > D.m.str ? 'dex' : 'str';
  const uf = D.m[uab] + (raging && uab === 'str' ? D.rage : 0);
  out.push({ id: 'unarmed', n: 'Ataque Desarmado', kind: 'melee', bonus: D.m[uab] + D.pb + (D.exPen || 0), dmg: addFxDmg([{ d: ud === '1' ? String(Math.max(1, 1 + uf)) : ud + (uf ? sg(uf) : ''), t: 'bludgeoning' }], E.weaponMods(D.M, { unarmed: true, melee: true })), crit: D.crit, range: '5 ft', props: [], abk: uab, src: 'base' });
  for (const c of d.atkCustom || []) out.push({ id: 'c:' + c.id, n: c.n, kind: c.kind || 'melee', bonus: +c.bonus || 0, dmg: [{ d: c.d || '1d6', t: c.t || 'slashing' }], crit: D.crit, range: c.range || '', props: [], save: c.save ? { ab: c.save, dc: +c.dc || 10, half: !!c.half } : null, src: 'custom', note: c.note || '' });
  return out;
}
/** Ações do monstro com rolagem (ataque, salvaguarda ou dano). */
function monAttacks(a, D) {
  const mo = a.data.mon || {};
  const out = [];
  const SECS = { actions: 'Ação', bonus: 'Ação Bônus', reactions: 'Reação', legendary: 'Lendária', traits: 'Traço' };
  for (const sec of Object.keys(SECS)) (mo[sec] || []).forEach((x, i) => {
    const mc = x.m || {};
    if (!mc.atk && !mc.save && !mc.dmg && !x.area) return;
    out.push({ id: `${sec}:${i}`, n: x.n.replace(/\s*\((Recharge|\d+\/Day)[^)]*\)/i, ''), full: x.n, kind: mc.atk?.kind || 'save', bonus: mc.atk?.bonus ?? null, dmg: addFxDmg((mc.dmg || []).filter((p) => !p.cond), mc.atk ? E.weaponMods(D.M, { unarmed: true, melee: true }) : []),
      cond: (mc.dmg || []).filter((p) => p.cond), save: mc.save || null, area: x.area || null, crit: 20, recharge: mc.recharge || 0, perDay: mc.perDay || 0, sec, i, range: mc.atk?.reach ? `${mc.atk.reach} ft` : mc.atk?.range ? `${mc.atk.range[0]}/${mc.atk.range[1]} ft` : '', text: x.t, secName: SECS[sec] });
  });
  return out;
}

// ================================================================ tokens e alvos
export const tokensOf = (a) => { const sc = viewScene(); return sc ? Object.values(sc.tokens).filter((t) => t.actor === a?.id) : []; };
export function tokenOf(a) {
  const sc = viewScene();
  if (!sc || !a) return null;
  const sel = sc.tokens[V.sel || ''];
  if (sel?.actor === a.id) return sel;
  return Object.values(sc.tokens).find((t) => t.actor === a.id) || null;
}
const condsOf = (a) => { const t = tokenOf(a); return new Set([...(t?.conds || [])]); };
/** Alvo atual do usuário (o token mirado com T / clique direito). */
export function myTarget() {
  const t = S.targets[S.me?.id];
  if (!t) return null;
  const tk = S.world.scenes[t.scene]?.tokens[t.token];
  return tk ? { scene: t.scene, token: tk.id, t: tk, a: S.world.actors[tk.actor], name: S.world.actors[tk.actor]?.name || tk.name } : null;
}
const tgRef = (x) => ({ scene: x.scene, token: x.token, name: x.name });
function distFt(t1, t2) {
  if (!t1 || !t2) return 0;
  const gap = (a, as, b, bs) => Math.max(0, Math.max(a, b) - Math.min(a + as, b + bs));
  const s1 = Math.max(1, t1.size || 1), s2 = Math.max(1, t2.size || 1);
  return Math.max(gap(t1.x, s1, t2.x, s2), gap(t1.y, s1, t2.y, s2)) * 5 + 5;
}

/** Vantagem/desvantagem automática: condições do atacante/alvo, exaustão (2014) e teclas (Shift = vantagem, Ctrl = desvantagem). */
export function advFlags(a, kind, ev, o = {}) {
  let adv = 0, dis = 0;
  const why = [];
  if (ev?.shiftKey || o.adv) { adv++; why.push('vantagem pedida'); }
  if (ev?.ctrlKey || ev?.metaKey || o.dis) { dis++; why.push('desvantagem pedida'); }
  const c = condsOf(a);
  const ed = a.data?.ed || edition();
  const exh = +a.data?.exhaustion || 0;
  const C = R.CONDITIONS;
  const M = E.sumMods(a.data);
  const fxAdv = (...keys) => { for (const n of E.advNames(M, 'adv', ...keys)) { adv++; why.push(n); } for (const n of E.advNames(M, 'dis', ...keys)) { dis++; why.push(n); } };
  if (kind === 'atk') {
    fxAdv('atk', o.weapon && 'watk', o.weapon && o.ab === 'str' && !o.ranged && 'stratk', o.spell && 'spell');
    for (const k of c) if (C[k]?.atkDis) { dis++; why.push(C[k].n); }
    for (const k of c) if (C[k]?.atkAdv) { adv++; why.push(C[k].n); }
    if (ed === '2014' && exh >= 3) { dis++; why.push('Exaustão 3'); }
    const tg = o.target;
    if (tg?.t) {
      const tc = new Set(tg.t.conds || []);
      for (const x of E.sumMods(tg.a?.data).def) {
        if (x.types && !new RegExp(x.types, 'i').test(a.data?.mon?.type || '')) continue;
        if (x.by && x.by !== a.id) continue;
        if (x.k === 'adv') adv++; else dis++;
        why.push(`alvo: ${x.n}`);
      }
      for (const k of tc) {
        if (k === 'prone') { const near = distFt(tokenOf(a), tg.t) <= 5; if (near && o.melee !== false) { adv++; why.push('alvo Caído (perto)'); } else { dis++; why.push('alvo Caído (longe)'); } continue; }
        if (C[k]?.defAdv) { adv++; why.push(`alvo ${C[k].n}`); }
        if (C[k]?.defDis) { dis++; why.push(`alvo ${C[k].n}`); }
      }
      if (o.ranged && distFt(tokenOf(a), tg.t) <= 5 && !o.noCloseDis) { dis++; why.push('à distância com inimigo adjacente'); }
      if (o.long) { dis++; why.push('longo alcance'); }
    }
  }
  if (kind === 'check' || kind === 'skill') {
    for (const k of c) if (C[k]?.chkDis) { dis++; why.push(C[k].n); }
    if (ed === '2014' && exh >= 1) { dis++; why.push('Exaustão'); }
    if (o.ab === 'str' && isRaging(a)) { adv++; why.push('Fúria'); }
    fxAdv('chk', `chk:${o.ab}`, o.skill && `skill:${o.skill}`);
    if (o.skill === 'stealth' && a.kind === 'dchar' && (a.data.items || []).some((i) => i.equipped && i.type === 'armor' && (i.stealth || R.ARMORS.find((x) => x.id === i.base)?.stealth))) { dis++; why.push('armadura barulhenta'); }
  }
  if (kind === 'save') {
    if (ed === '2014' && exh >= 3) { dis++; why.push('Exaustão 3'); }
    if (o.ab === 'dex' && c.has('restrained')) { dis++; why.push('Contido'); }
    if (o.ab === 'dex' && c.has('dodging')) { adv++; why.push('Esquivando'); }
    if (o.ab === 'str' && isRaging(a)) { adv++; why.push('Fúria'); }
    fxAdv('save', o.ab && `save:${o.ab}`, o.death && 'death');
    if (o.ab === 'con' && o.conc && hasPick(a.data, 'Eldritch Mind')) { adv++; why.push('Eldritch Mind'); }
    if (o.ab === 'con' && o.conc && a.kind === 'dchar' && hasFeat(a.data, 'war-caster')) { adv++; why.push('Conjurador de Guerra'); }
  }
  if (kind === 'init') {
    fxAdv('chk', 'chk:dex');
    if (c.has('incapacitated') && ed === '2024') { dis++; why.push('Incapacitado'); }
    if (a.kind === 'dchar' && clsLvl(a.data, 'barbarian') >= 7) { adv++; why.push('Instinto Selvagem'); }
    if (ed === '2014' && exh >= 1) { dis++; why.push('Exaustão'); }
  }
  const lucky = a.kind === 'dchar' && (a.data.species?.id === 'halfling' || a.data.sub?.id === 'lightfoot' || a.data.sub?.id === 'stout');
  const flags = [];
  if (adv && !dis) flags.push(a.kind === 'dchar' && hasFeat(a.data, 'elven-accuracy') && kind === 'atk' ? 'adv3' : 'adv');
  else if (dis && !adv) flags.push('dis');
  else flags.push('d20');
  if (lucky) flags.push('lucky');
  if (o.reliable) flags.push('rel');
  return { mode: flags.join(','), why, state: adv && !dis ? 'adv' : dis && !adv ? 'dis' : 'normal' };
}

// ================================================================ rolagens
const imgOf = (a) => a?.img || '';
function roll(a, label, expr, mode, meta) {
  send('roll', { actor: a?.name || '', img: imgOf(a), label, expr, mode: mode || '', meta: { ...meta, dnd: { ...(meta?.dnd || {}), actor: a?.id } } });
}
/** d20 + bônus + dados dos efeitos (Bênção, Orientação…). */
const expr20 = (b, dice = '') => `1d20${b ? sg(b) : ''}${dice}`;

export function rollCheck(a, ab, ev, o = {}) {
  const D = derive(a);
  const f = advFlags(a, 'check', ev, { ab });
  roll(a, `Teste de ${R.ABN[ab]}`, expr20(D.m[ab] + (a.kind === 'dchar' && D.jack && D.ed === '2014' ? Math.floor(D.pb / 2) : 0) + (a.kind === 'dchar' ? D.exPen || 0 : 0), E.diceFor(D.M.chk)), f.mode, { dnd: { k: 'check', ab, dc: o.dc, why: f.why } });
}
export function rollSkill(a, sk, ev, o = {}) {
  const D = derive(a);
  const s = D.skills[sk];
  const f = advFlags(a, 'skill', ev, { ab: s.ab, skill: sk, reliable: D.reliable && s.p > 0 });
  roll(a, `${R.SKILLS[sk][0]} (${R.ABS[s.ab]})`, expr20(s.b, E.diceFor(D.M.chk)), f.mode, { dnd: { k: 'check', sk, dc: o.dc, why: f.why } });
}
export function rollSave(a, ab, ev, o = {}) {
  const D = derive(a);
  const c = condsOf(a);
  const auto = ['str', 'dex'].includes(ab) && [...c].some((k) => R.CONDITIONS[k]?.autoFailStrDex);
  const f = advFlags(a, 'save', ev, { ab, conc: o.conc });
  const meta = { dnd: { k: 'save', ab, dc: o.dc, for: o.for, tok: o.tok, conc: o.conc, why: f.why, autoFail: auto } };
  roll(a, `${o.conc ? 'Concentração — ' : ''}Salvaguarda de ${R.ABN[ab]}${o.dc ? ` (CD ${o.dc})` : ''}`, expr20(D.saves[ab].b + (o.conc ? D.M.conc : 0), E.saveDice(D.M, ab)), f.mode, meta);
}
export function rollInit(a, ev, cid) {
  const D = derive(a);
  const f = advFlags(a, 'init', ev);
  roll(a, 'Iniciativa', expr20(D.init), f.mode, { dnd: { k: 'init', why: f.why }, init: { cid } });
}
export function rollDeath(a) {
  const f = advFlags(a, 'save', null, { death: true });
  const D = derive(a);
  const pen = D.exPen || 0;
  roll(a, 'Teste contra a Morte', expr20(pen, E.saveDice(D.M, '')), f.mode, { dnd: { k: 'death', why: f.why } });
}

/** Ataque: rola contra a CA do alvo mirado (ou sem alvo). O cartão guarda o dano para o botão "Dano". */
export function rollAttack(a, atk, ev, o = {}) {
  const tg = o.target !== undefined ? o.target : myTarget();
  const me = tokenOf(a);
  let long = false;
  if (tg?.t && me && atk.kind === 'ranged' && /\//.test(atk.range || '')) { const [n, l] = atk.range.split('/').map((x) => parseInt(x, 10)); const dist = distFt(me, tg.t); if (dist > n && dist <= l) long = true; }
  const f = advFlags(a, 'atk', ev, { target: tg, ranged: atk.kind === 'ranged', long, melee: atk.kind !== 'ranged', weapon: atk.src === 'arma' || (a.kind === 'dmon' && !atk.spell), ab: atk.abk, spell: !!atk.spell });
  const tD = tg?.a && isDNDActor(tg.a) ? derive(tg.a) : null;
  const D0 = a.kind === 'dchar' ? derive(a) : null;
  const graze = atk.mastery === 'Graze' && D0 ? Math.max(0, D0.m[atk.abk || 'str']) : 0;
  const weapon = atk.src === 'arma';
  const sneak = D0?.sneak && weapon && (atk.props?.includes('finesse') || atk.kind === 'ranged') ? D0.sneak : 0;
  const smite = D0?.smite && weapon && atk.kind === 'melee';
  // golpes ao acertar desta classe/subclasse (Golpe Divino, Manobras, Golpe Psíquico, Golpe Atordoante…)
  const ctx = { weapon, kind: atk.kind, unarmed: atk.id === 'unarmed', spell: !!atk.spell, gtype: atk.dmg?.[0]?.t || '', raging: isRaging(a), sneak: !!sneak };
  const riders = D0 ? hitRiders(a, D0, ctx).map((x) => ({ id: x.id, n: x.n, sub: x.sub || '', once: x.once })) : [];
  const meta = { dnd: { k: 'atk', atk: atk.id, n: atk.n, crit: atk.crit || 20, to: tg?.token, scene: tg?.scene, tname: tg?.name, ac: tD?.ac, why: f.why, mastery: atk.mastery || '', vers: !!o.vers, graze, gtype: atk.dmg?.[0]?.t,
    dmg: atk.dmg || [], versDmg: atk.vers || null, spell: atk.spell || null, magic: !!(atk.magic || atk.spell), sneak, smite: riders.length ? false : smite, riders, ctx, from: me?.id || null, wb: atk.wb || '', kind: atk.kind, thrown: !!atk.thrown, onhit: atk.onHit || undefined, leap: atk.leap || undefined } };
  const dice = E.diceFor(E.sumMods(a.data).atk) + E.diceFor(tD?.M.defAtk);
  roll(a, `${atk.n} — ataque${tg ? ` contra ${tg.name}` : ''}`, expr20(atk.bonus, dice), f.mode, meta);
}
/** Dano: cada parte com o seu tipo; o crítico dobra os dados. */
export function rollDamage(a, atk, o = {}) {
  const parts = (o.vers && atk.vers) || atk.dmg || [];
  if (!parts.length) return toast('Esta ação não tem dano para rolar', 'err');
  const extra = [...(o.extra || [])];
  const all = [...parts, ...extra];
  const P = all.map((p) => ({ t: p.t, ...diceCount(p.d) }));
  const expr = all.map((p) => p.d).join('+').replace(/\+-/g, '-');
  const crit = !!o.crit;
  const tg = o.targets || (o.to ? [{ scene: o.scene, token: o.to, name: o.tname }] : (myTarget() ? [tgRef(myTarget())] : []));
  const heal = !!(o.heal || atk.heal);
  const lbl = heal ? (atk.temp || o.spell?.temp ? 'PV temporários' : 'cura') : `dano${crit ? ' (CRÍTICO)' : ''}`;
  roll(a, `${atk.n} — ${lbl}`, expr, crit ? 'dcrit' : '', { dnd: { k: 'dmg', n: atk.n, parts: P, crit, targets: tg, save: o.save || atk.save || null, heal, atk: atk.id, spell: o.spell || atk.spell || null, magic: !!(o.spell || atk.spell || atk.magic || o.magic), from: tokenOf(a)?.id || null, area: o.area || null, psiFor: o.psiFor || undefined, onfail: atk.onFail || undefined, ...(o.tag || {}) } });
}
function diceCount(expr) {
  let nd = 0, flat = 0;
  for (const m of String(expr).replace(/\s+/g, '').matchAll(/([+-]?)(\d*)d(\d+)|([+-]?\d+)/g)) {
    if (m[3]) nd += +(m[2] || 1);
    else if (m[4]) flat += +m[4];
  }
  return { nd, flat };
}
/** Separa o total de uma rolagem de dano por tipo, usando a ordem dos dados. */
export function splitDamage(m) {
  const P = m.meta?.dnd?.parts || [];
  const dice = (m.roll?.dice || []).filter((x) => !x.drop);
  const mult = m.meta?.dnd?.crit ? 2 : 1;
  let k = 0;
  return P.map((p) => {
    let v = p.flat;
    for (let i = 0; i < p.nd * mult; i++) v += (dice[k++]?.v || 0) * (dice[k - 1]?.neg ? -1 : 1);
    return { t: p.t, v: Math.max(0, v) };
  });
}

// ================================================================ dano e cura
const say = (a, text, meta) => send('chat', { actor: a?.name || '', img: imgOf(a), text, meta });
function setA(a, path, value) { send('actor.set', { id: a.id, path, value }); }
/** Aplica dano por partes [{t, v}] a um ator, com res/imunidade/vulnerabilidade, PV temporários, morte. */
export function applyDamage(a, parts, o = {}) {
  if (!a || !isDNDActor(a)) return;
  const D = derive(a);
  const c = condsOf(a);
  let total = 0;
  const notes = [];
  for (const p of parts) {
    let v = Math.max(0, Math.floor(+p.v || 0));
    if (o.mult === 0.5) v = Math.floor(v / 2);
    if (o.mult === 2) v *= 2;
    const t = p.t;
    if (t && D.imm.includes(t)) { notes.push(`imune a ${R.DMG[t] || t}`); continue; }
    if (t && !o.magic && D.immNM?.includes(t)) { notes.push(`imune a ${R.DMG[t] || t} não mágico`); continue; }
    if (t && !o.magic && D.resNM?.includes(t) && !D.res2.includes(t)) { v = Math.floor(v / 2); notes.push(`resiste a ${R.DMG[t] || t} não mágico`); }
    else if (t && (D.res2.includes(t) || c.has('petrified'))) { v = Math.floor(v / 2); notes.push(`resiste a ${R.DMG[t] || t}`); }
    if (t && D.vuln.includes(t)) { v *= 2; notes.push(`vulnerável a ${R.DMG[t] || t}`); }
    total += v;
  }
  const d = a.data;
  let temp = +d.hp?.temp || 0, cur = +d.hp?.cur || 0;
  const absorbed = Math.min(temp, total);
  temp -= absorbed;
  const rest = total - absorbed;
  const was = cur;
  cur = Math.max(0, cur - rest);
  setA(a, 'data.hp', { ...d.hp, cur, temp, max: D.hpMax });
  let txt = `${a.name} sofre ${total} de dano${parts.length === 1 && parts[0].t ? ` (${R.DMG[parts[0].t] || parts[0].t})` : ''}${absorbed ? ` (${absorbed} nos PV temporários)` : ''}${notes.length ? ` — ${notes.join(', ')}` : ''}. PV ${cur}/${D.hpMax}.`;
  const tk = tokenOf(a);
  const conds = new Set(tk?.conds || []);
  if (a.kind === 'dchar') {
    if (was === 0 && rest > 0 && !c.has('dead')) {
      const fails = Math.min(3, (+d.death?.f || 0) + (o.crit ? 2 : 1));
      if (rest >= D.hpMax) { txt += ' Dano massivo: MORTE INSTANTÂNEA.'; conds.add('dead'); }
      else { setA(a, 'data.death', { s: +d.death?.s || 0, f: fails }); txt += ` Falha no teste contra a morte (${fails}/3)${fails >= 3 ? ' — MORREU.' : '.'}`; if (fails >= 3) conds.add('dead'); }
    } else if (cur === 0 && was > 0) {
      if (rest - was >= D.hpMax) { txt += ' Dano massivo: MORTE INSTANTÂNEA.'; conds.add('dead'); }
      else {
        const relentless = D.res.find((r) => r.id === 'relentless' && r.used < r.max);
        if (relentless && !o.noRelentless) { cur = 1; setA(a, 'data.hp', { ...d.hp, cur: 1, temp, max: D.hpMax }); setA(a, 'data.resUsed', { ...(d.resUsed || {}), relentless: (relentless.used || 0) + 1 }); txt += ' Resistência Implacável: fica com 1 PV.'; }
        else { txt += ' Cai a 0 PV: INCONSCIENTE e fazendo testes contra a morte.'; conds.add('unconscious'); conds.add('prone'); }
      }
    }
  } else if (cur === 0 && was > 0) { txt += ' Derrotado.'; conds.add('dead'); }
  if (D.hpMax && cur > 0 && cur <= D.hpMax / 2) conds.add('bloodied'); else conds.delete('bloodied');
  if (tk && [...conds].join() !== (tk.conds || []).join()) send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: [...conds] } });
  say(a, txt, { dnd: { applied: o.card || null, tok: o.tok || null } });
  // concentração
  if (total > 0 && d.conc && !conds.has('dead')) {
    const dc = Math.min(D.ed === '2024' ? 30 : 99, Math.max(10, Math.floor(total / 2)));
    if (cur === 0) { setA(a, 'data.conc', ''); say(a, `${a.name} perde a Concentração em ${d.conc}.`); dropConc(a); }
    else send('chat', { actor: a.name, img: imgOf(a), text: `${a.name} precisa manter a Concentração em ${d.conc}: salvaguarda de Constituição CD ${dc}.`, meta: { dnd: { concCheck: { actor: a.id, dc } } } });
  }
}
export function applyHeal(a, v, o = {}) {
  if (!a || !isDNDActor(a)) return;
  const D = derive(a);
  const d = a.data;
  if (o.temp) {
    const temp = Math.max(+d.hp?.temp || 0, v);
    setA(a, 'data.hp', { ...d.hp, temp, max: D.hpMax });
    return say(a, `${a.name} recebe ${v} PV temporários (fica com ${temp}).`, { dnd: { applied: o.card || null, tok: o.tok || null } });
  }
  // morto não se cura (precisa de Revivificar etc.); o Mestre pode tirar a condição à mão se foi engano
  if (tokenOf(a)?.conds?.includes('dead')) return say(a, `${a.name} está morto: a cura não tem efeito (é preciso uma magia como Revivificar).`, { dnd: { applied: o.card || null, tok: o.tok || null } });
  const was = +d.hp?.cur || 0;
  const cur = Math.min(D.hpMax, was + Math.max(0, v));
  setA(a, 'data.hp', { ...d.hp, cur, max: D.hpMax });
  if (was === 0 && cur > 0 && a.kind === 'dchar') setA(a, 'data.death', { s: 0, f: 0 });
  // condições do token numa atualização só (levantar de 0 PV tira Inconsciente; Sangrando segue a metade dos PV)
  const tk = tokenOf(a);
  if (tk) {
    const conds = new Set(tk.conds || []);
    if (was === 0 && cur > 0 && a.kind === 'dchar') { conds.delete('unconscious'); conds.delete('dead'); }
    if (cur > 0 && cur <= D.hpMax / 2) conds.add('bloodied'); else conds.delete('bloodied');
    if ([...conds].join() !== (tk.conds || []).join()) send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: [...conds] } });
  }
  say(a, `${a.name} recupera ${cur - was} PV. PV ${cur}/${D.hpMax}.`, { dnd: { applied: o.card || null, tok: o.tok || null } });
}
function dropConc(a) {
  const tk = tokenOf(a);
  if (tk?.conds?.includes('concentrating')) send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: tk.conds.filter((x) => x !== 'concentrating') } });
  if (a.data?.mark) setA(a, 'data.mark', null);
}
export function setConc(a, name, id = randomId(6)) {
  if (a.data.conc && a.data.conc !== name) { say(a, `${a.name} encerra a Concentração em ${a.data.conc}.`); if (a.data.mark) setA(a, 'data.mark', null); }
  setA(a, 'data.conc', name);
  setA(a, 'data.concId', id); // refazer a mesma magia em outro alvo encerra o efeito no anterior
  const tk = tokenOf(a);
  if (tk && !tk.conds?.includes('concentrating')) send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: [...(tk.conds || []), 'concentrating'] } });
}
export function endConc(a) {
  if (!a.data.conc) return;
  say(a, `${a.name} encerra a Concentração em ${a.data.conc}.`);
  setA(a, 'data.conc', '');
  dropConc(a);
}

// ================================================================ texto e magias
/** Texto de regras: parágrafos e negrito nos títulos ("Nome. texto"). */
const FT_LABEL = /^(Skill Proficiencies|Tool Proficienc(?:y|ies)|Languages|Equipment|Feature|Prerequisites?|Ability Scores|Feat|Armor Training|Weapon Proficiencies|Saving Throw Proficiencies|Hit Point Die|Hit Points at Level 1|Primary Ability|Casting Time|Range|Components|Duration|Repeatable|Using a Higher-Level Spell Slot|At Higher Levels|Cantrip Upgrade|Creature Type|Size|Speed)\s*:\s*/i;
const ftTitle = (s) => s.toLowerCase().replace(/(^|[\s\-(])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Of|The|And|In|On|A|An|To|With|From|For|Or)\b/g, (w, x, i) => (i ? w.toLowerCase() : w));
/**
 * Texto das regras no estilo do 5etools: parágrafos (linha em branco; nos textos antigos do OCR, ponto final + maiúscula),
 * nome da entrada em negrito itálico ("Nome." no começo), listas com marcador, títulos em caixa alta e "Rótulo:" em negrito.
 */
export function fmtText(t) {
  const s = String(t || '').replace(/\r/g, '').replace(/-\n(?=[a-z])/g, '');
  const paras = (s.includes('\n\n') ? s.split(/\n{2,}|\n(?=[•●▪◦‣])/) : s.split(/(?<=[.:!?”"])\n(?=[A-Z•(“"])|\n(?=[•●▪◦‣])/)).map((p) => p.replace(/\n/g, ' ').trim()).filter(Boolean);
  let html = '', list = [];
  const flush = () => { if (list.length) { html += `<ul class="ent-ul">${list.map((x) => `<li>${x}</li>`).join('')}</ul>`; list = []; } };
  for (const p of paras) {
    if (/^[•●▪◦‣]/.test(p)) { list.push(entry(p.replace(/^[•●▪◦‣]\s*/, ''))); continue; }
    flush();
    if (p.length <= 48 && /[A-Z]{3}/.test(p) && !/[a-z]{2}/.test(p)) { html += `<h6 class="ent-h">${esc(ftTitle(p))}</h6>`; continue; }
    html += `<p>${entry(p)}</p>`;
  }
  flush();
  return html;
}
function entry(p) {
  const lm = p.match(FT_LABEL);
  if (lm) return `<b>${esc(lm[0].trim())}</b> ${esc(p.slice(lm[0].length))}`;
  // "Nome da Entrada. texto" → nome em negrito itálico (como no 5etools)
  const m = p.match(/^([A-Z][A-Za-z'’\-]*(?: (?:[A-Z][A-Za-z'’\-]*|of|the|and|to|in|from|with|a|an|or|\([^)]{1,25}\))){0,6}[.:])\s(?=\S)/);
  return m ? `<b class="ent-n">${esc(m[1])}</b> ${esc(p.slice(m[0].length))}` : esc(p);
}
// ------------------------------------------------------------ espécies (raças): texto dos livros arrumado
const TYPE_PT = { Humanoid: 'Humanoide', Construct: 'Constructo', Fey: 'Fada', Undead: 'Morto-vivo', Monstrosity: 'Monstruosidade', Plant: 'Planta', Elemental: 'Elemental', Dragon: 'Dragão', Celestial: 'Celestial', Fiend: 'Corruptor', Aberration: 'Aberração', Beast: 'Fera', Ooze: 'Limo' };
const SIZE_PT = { Tiny: 'Miúdo', Small: 'Pequeno', Medium: 'Médio', Large: 'Grande', 'Small or Medium': 'Pequeno ou Médio' };
const m1 = (ft) => (Math.round(+ft * 0.3048 * 10) / 10).toLocaleString('pt-BR');
/** "Medium (4–7 feet tall)" → "Médio (1,2–2,1 m de altura)". */
export function ptSize(size, text) {
  const base = SIZE_PT[size] || size || 'Médio';
  const h = String(text || '').match(/\(([^)]*?)(\d+(?:\.\d+)?)\s*(?:[–-]\s*(\d+(?:\.\d+)?))?\s*feet tall\)/i);
  if (!h) return base;
  const pre = /about/i.test(h[1]) ? 'cerca de ' : /over/i.test(h[1]) ? 'mais de ' : /under/i.test(h[1]) ? 'menos de ' : '';
  return `${base} (${pre}${m1(h[2])}${h[3] ? `–${m1(h[3])}` : ''} m de altura)`;
}
const TRAIT_PT = { Renown: 'Renome' };
/** Texto completo de um traço com os subitens (para fichas e cartões de texto corrido). */
export const traitFull = (t) => [t.t, ...(t.sub || []).map((x) => `• ${x.n}. ${x.t}`)].join('\n');
/** HTML de um traço: texto e os subitens numa lista ("Na forma bestial: • Increased Speed …"). */
export function traitHTML(t) {
  return `${fmtText(t.t)}${t.sub?.length ? `<ul class="dsub">${t.sub.map((x) => `<li><b>${esc(x.n)}.</b> ${esc(x.t)}</li>`).join('')}</ul>` : ''}`;
}
export const traitName = (n) => TRAIT_PT[n] || n;
/** Etiquetas de uma espécie: tipo, tamanho, deslocamento, visão no escuro, resistências. */
export function speciesChips(sp, speed) {
  const all = (sp.traits || []).flatMap((t) => [t, ...(t.sub || [])]);
  const txt = all.map((t) => `${t.n}. ${t.t}`).join(' ');
  const dv = (txt.match(/Darkvision[^.]*?(\d+) feet/i) || [])[1];
  const res = [...new Set([...txt.matchAll(/Resistance to (\w+)(?: damage)?(?: and (\w+) damage)?/gi)].flatMap((m) => [m[1], m[2]]).filter((x) => x && DTYPE_PT[x.toLowerCase()]).map((x) => DTYPE_PT[x.toLowerCase()]))];
  const ft = speed || sp.speed || 30;
  const chip = (k, v) => `<span class="dchip"><small>${k}</small>${v}</span>`;
  const m = (f) => `${(f / 5 * 1.5).toLocaleString('pt-BR')} m`; // 1 quadrado = 5 pés = 1,5 m, como nos livros em português
  return [chip('TIPO', esc(TYPE_PT[sp.type] || sp.type || 'Humanoide')), chip('TAMANHO', esc(ptSize(sp.size, sp.sizeText))), chip('DESLOCAMENTO', `${ft} ft · ${m(ft)}`),
    dv ? chip('VISÃO NO ESCURO', `${dv} ft · ${m(+dv)}`) : '', res.length ? chip('RESISTÊNCIA', esc(res.join(', '))) : ''].join('');
}
const DTYPE_PT = { acid: 'ácido', cold: 'frio', fire: 'fogo', force: 'energia', lightning: 'elétrico', necrotic: 'necrótico', poison: 'veneno', psychic: 'psíquico', radiant: 'radiante', thunder: 'trovejante', bludgeoning: 'concussão', piercing: 'perfurante', slashing: 'cortante' };
const LV = (l) => (l ? `${l}º círculo` : 'Truque');
export const compTxt = (sp) => [sp.comp?.v && 'V', sp.comp?.s && 'S', sp.comp?.m && `M (${sp.comp.m})`].filter(Boolean).join(', ');
// tempo, alcance e duração vêm dos livros em inglês: a parte fixa ganha tradução
const PT_DUR = [[/\bInstantaneous\b/gi, 'Instantânea'], [/\bUntil dispelled or triggered\b/gi, 'Até ser dissipada ou ativada'], [/\bUntil dispelled\b/gi, 'Até ser dissipada'], [/\bup to\b/gi, 'até'], [/\bminutes\b/gi, 'minutos'], [/\bminute\b/gi, 'minuto'], [/\bhours\b/gi, 'horas'], [/\bhour\b/gi, 'hora'], [/\bdays\b/gi, 'dias'], [/\bday\b/gi, 'dia'], [/\brounds\b/gi, 'rodadas'], [/\bround\b/gi, 'rodada'], [/\bSpecial\b/g, 'Especial'], [/\bPermanent\b/g, 'Permanente']];
export const ptDur = (s) => PT_DUR.reduce((t, [re, v]) => t.replace(re, v), String(s || ''));
export const ptRange = (s) => String(s || '').replace(/^Self\b/i, 'Pessoal').replace(/^Touch\b/i, 'Toque').replace(/^Sight\b/i, 'Visão').replace(/^Unlimited\b/i, 'Ilimitado').replace(/\bfeet\b/gi, 'pés').replace(/\bfoot\b/gi, 'pé').replace(/\bmiles\b/gi, 'milhas').replace(/\bmile\b/gi, 'milha').replace(/\bradius\b/gi, 'raio').replace(/\bsphere\b/gi, 'esfera').replace(/\bcube\b/gi, 'cubo').replace(/\bline\b/gi, 'linha').replace(/\bemanation\b/gi, 'emanação');
export const ptTime = (s) => { const t = String(s || ''); const i = t.indexOf(','); const head = (i > 0 ? t.slice(0, i) : t).trim(); const rest = i > 0 ? t.slice(i) : ''; return head.replace(/^1 bonus action$/i, '1 ação bônus').replace(/^Bonus Action$/i, 'Ação Bônus').replace(/^1 reaction$/i, '1 reação').replace(/^Reaction$/i, 'Reação').replace(/^1 action$/i, '1 ação').replace(/^Action$/i, 'Ação').replace(/\bminutes\b/i, 'minutos').replace(/\bminute\b/i, 'minuto').replace(/\bhours\b/i, 'horas').replace(/\bhour\b/i, 'hora') + rest; };
/** Descrição completa de uma magia num diálogo. */
export async function showSpell(sp) {
  const { cask } = await import('./cpr-ui.js');
  return cask(`<div class="spfull sch-${esc(sp.school || '')}"><div class="sph"><span class="sci">${SCHOOL_ICON[sp.school] || '✦'}</span><div><h3>${esc(sp.name)}</h3><small>${LV(sp.lvl)} · ${esc(R.SCHOOL_PT[sp.school] || sp.school || '')}${sp.ritual ? ' (ritual)' : ''} · <em>${esc(sp.src || '')}${sp.page ? ` p.${sp.page}` : ''} ${esc(sp.ed || '')}</em></small></div></div>
    <div class="spgrid"><div><small>TEMPO</small><b>${esc(ptTime(sp.time) || '—')}</b></div><div><small>ALCANCE</small><b>${esc(ptRange(sp.range) || '—')}</b></div><div><small>COMPONENTES</small><b>${esc(compTxt(sp) || '—')}</b></div><div><small>DURAÇÃO</small><b>${sp.conc ? 'Concentração, ' : ''}${esc(ptDur(sp.dur) || '—')}</b></div></div>
    ${spellTags(sp)}
    <div class="ftext">${fmtText(sp.text)}${sp.higher ? `<p><b>${sp.lvl ? 'Em círculos superiores.' : 'Melhoria de truque.'}</b> ${esc(sp.higher)}</p>` : ''}</div>
    <p class="hint">Classes: ${esc((sp.cls || []).join(', ') || '—')}</p></div><div class="row"><span class="grow"></span><button data-x="1">Fechar</button></div>`, 'wide');
}
/** Etiquetas mecânicas da magia (ataque, salvaguarda, dano, área). */
export function spellTags(sp) {
  const t = [];
  if (sp.atk) t.push(`<span class="tg atk">${sp.atk === 'melee' ? 'ataque corpo a corpo' : 'ataque à distância'}</span>`);
  if (sp.auto) t.push('<span class="tg">acerto automático</span>');
  if (sp.save) t.push(`<span class="tg sv">salvaguarda de ${R.ABS[sp.save]}${sp.half ? ' (metade)' : ''}</span>`);
  for (const p of sp.dmg || []) t.push(`<span class="tg dm" style="--dc:${R.DMG_COLOR[p.t] || '#ccc'}">${esc(p.d)}${p.mod ? '+mod' : ''} ${esc(R.DMG[p.t] || p.t)}</span>`);
  if (sp.heal) t.push(`<span class="tg hl">cura ${esc(sp.heal.d)}${sp.heal.mod ? '+mod' : ''}</span>`);
  if (sp.temp) t.push(`<span class="tg hl">${esc(sp.temp)} PV temp.</span>`);
  if (sp.area) t.push(`<span class="tg ar">${sp.area.size} ft ${esc(AREA_PT[sp.area.shape] || sp.area.shape)}</span>`);
  if (sp.conc) t.push('<span class="tg cc">concentração</span>');
  if (sp.ritual) t.push('<span class="tg">ritual</span>');
  if (sp.up) t.push(`<span class="tg">+${esc(sp.up)}${sp.upEvery === 2 ? ' a cada 2 círculos' : ' por círculo'}</span>`);
  return t.length ? `<div class="sptags">${t.join('')}</div>` : '';
}
export const AREA_PT = { sphere: 'esfera', cube: 'cubo', cone: 'cone', line: 'linha', cylinder: 'cilindro', emanation: 'emanação', radius: 'raio' };

// --- conjuração
const bump = (d, n) => (n ? String(d).replace(/^(\d*)d(\d+)/, (m, c, f) => `${(+c || 1) + n}d${f}`) : String(d));
const addFlat = (d, n) => {
  if (!n) return String(d);
  const s = String(d);
  if (!/d/.test(s)) return String((+s || 0) + n);
  const m = s.match(/^(.*?)([+-]\d+)$/);
  return m ? `${m[1]}${(+m[2] + n) ? sg(+m[2] + n) : ''}` : `${s}${sg(n)}`;
};
const dieOf = (d) => (String(d).match(/d(\d+)/) || [])[1];
const nOf = (d) => +(String(d || '').match(/^(\d*)d/)?.[1] || 1);
const multDice = (d, k) => String(d).replace(/^(\d*)d(\d+)([+-]\d+)?$/, (m, c, f, fl) => `${(+c || 1) * k}d${f}${fl ? sg(+fl * k) : ''}`);

/** Atributo, CD e ataque usados por uma magia (classe da magia, atributo do talento ou do monstro). */
export function castInfo(a, D, sp, e) {
  if (a.kind === 'dmon') { const ms = monSpellcasting(a); return { ab: ms.ab, dc: ms.dc || 10, atk: ms.atk }; }
  const d = a.data;
  const mk = (ab) => ({ ab, dc: 8 + D.pb + D.m[ab] + (+d.spellDcBonus || 0), atk: D.pb + D.m[ab] + (+d.spellAtkBonus || 0) + (D.exPen || 0) });
  if (e?.ab) return mk(e.ab);
  const c = (e?.cls && D.casting.find((x) => x.cls === e.cls)) || D.casting.find((x) => (sp.cls || []).some((k) => k.toLowerCase() === x.cls)) || D.casting[0];
  if (c) return { ab: c.ab, dc: c.dc, atk: c.atk };
  return mk(['int', 'wis', 'cha'].sort((x, y) => D.m[y] - D.m[x])[0]);
}
/** Ataque/dano/cura de uma magia para o ator, já no círculo usado e com a melhoria de truque pelo nível. */
export function spellAtk(a, sp, slot = sp.lvl, e = null, o = {}) {
  const D = derive(a);
  const c = castInfo(a, D, sp, e);
  const lvl = sp.lvl || 0;
  const s0 = +slot || lvl;
  const above = Math.max(0, s0 - lvl);
  const clvl = a.kind === 'dmon' ? Math.max(1, Math.round(R.crNum(a.data.mon?.cr) || 1)) : D.lvl;
  const tier = clvl >= 17 ? 3 : clvl >= 11 ? 2 : clvl >= 5 ? 1 : 0;
  const steps = sp.upEvery ? Math.floor(above / sp.upEvery) : above;
  let dmg = ((o.alt && sp.alt?.dmg) || sp.dmg || []).map((p) => ({ ...p }));
  if (o.type) dmg = dmg.map((p, i) => (i === 0 ? { ...p, t: o.type } : p));
  if (lvl === 0 && sp.scale && tier) dmg = dmg.map((p) => ({ ...p, d: bump(p.d, tier * nOf(sp.scale)) }));
  if (lvl > 0 && sp.up && steps && dmg.length) {
    const k = Math.max(0, dmg.findIndex((p) => dieOf(p.d) === dieOf(sp.up)));
    dmg[k] = { ...dmg[k], d: bump(dmg[k].d, steps * nOf(sp.up)) };
  }
  dmg = dmg.map((p) => ({ d: p.mod ? addFlat(p.d, D.m[c.ab]) : p.d, t: p.t }));
  // Agonizing Blast: CAR no dano da Rajada Mística
  if (sp.id === 'eldritch-blast' && dmg.length && hasPick(a.data, 'Agonizing Blast')) dmg[0].d = addFlat(dmg[0].d, D.m.cha);
  let heal = null;
  if (sp.heal) {
    heal = String(sp.heal.d);
    if (sp.up && steps && /d/.test(heal)) heal = bump(heal, steps * nOf(sp.up));
    if (sp.upFlat && above) heal = addFlat(heal, sp.upFlat * above);
    if (sp.heal.mod) heal = addFlat(heal, D.m[c.ab]);
  }
  let temp = null;
  if (sp.temp) { temp = String(sp.temp); if (sp.tempUp && above) temp = addFlat(temp, sp.tempUp * above); }
  const count = sp.beams ? 1 + tier : sp.count ? sp.count + (sp.countUp || 0) * above : 1;
  if (sp.auto && count > 1) dmg = dmg.map((p) => ({ ...p, d: multDice(p.d, count) }));
  return { id: 'sp:' + sp.id, n: sp.name, kind: sp.atk || (sp.save ? 'save' : 'spell'), bonus: sp.atk ? c.atk : null, ab: c.ab, dc: c.dc,
    dmg: heal ? [{ d: heal, t: 'healing' }] : temp ? [{ d: temp, t: 'temp' }] : dmg, heal: !!(heal || temp), temp: !!temp, crit: 20,
    save: sp.save ? { ab: sp.save, dc: c.dc, half: !!sp.half } : null, area: sp.area || null, count, auto: !!sp.auto, rider: sp.rider || null,
    spell: { id: sp.id, ed: sp.ed, slot: s0, temp: !!temp }, range: sp.range || '' };
}
/** Resumo curto do efeito de uma magia (ex.: "+7 · 2d10 fogo", "CD 15 SAB", "cura 2d8+3"). */
export function spellSummary(a, sp, e, slot) {
  try {
    const x = spellAtk(a, sp, slot || sp.lvl, e);
    const dm = x.dmg.map((p) => `${p.d} ${p.t === 'healing' ? 'cura' : p.t === 'temp' ? 'PV temp.' : R.DMG[p.t] || p.t}`).join(' + ');
    const hit = x.bonus != null ? `${sg(x.bonus)}${x.count > 1 ? ` ×${x.count}` : ''}` : x.save ? `CD ${x.dc} ${R.ABS[x.save.ab]}` : x.auto ? `auto${x.count > 1 ? ` ×${x.count}` : ''}` : '';
    return { hit, dm };
  } catch { return { hit: '', dm: '' }; }
}
/** Alvos para uma magia: o mirado; cura sem alvo cai no próprio conjurador. */
function spellTargets(a, atk) {
  const t = myTarget();
  const me = tokenOf(a);
  // magia "Pessoal" com PV temporários (Armor of Agathys) nunca vai para o inimigo mirado
  if (atk.heal && me && /^self/i.test(atk.range || '')) return [{ scene: viewSceneId(), token: me.id, name: a.name }];
  if (t) return [tgRef(t)];
  return atk.heal && me ? [{ scene: viewSceneId(), token: me.id, name: a.name }] : [];
}
/** Conjura uma magia da ficha (e = entrada de data.spells, ou {id, ed} para monstros). */
export async function castSpell(a, e, ev, o = {}) {
  await ensureData();
  const { cask } = await import('./cpr-ui.js');
  const D = derive(a);
  const d = a.data;
  const sp = (e.id && get('spells', e.id, e.ed || D.ed)) || e;
  const lvl = sp.lvl || 0;
  let slot = o.slot || e.castLvl || lvl, how = '';
  if (lvl > 0 && a.kind === 'dchar' && !o.slot) {
    const free = e.free ? { max: e.free === 'pb' ? D.pb : +e.free || 1, used: +d.freeUsed?.[e.id] || 0 } : null;
    const opts = [];
    if (e.will) opts.push({ v: 'will', n: 'À vontade', sub: e.src || '', slot: e.castLvl || lvl });
    if (free) opts.push({ v: 'free', n: 'Sem espaço', sub: `${e.src || 'talento'} · ${free.max - free.used}/${free.max}`, slot: e.castLvl || lvl, off: free.used >= free.max });
    if (!e.only) {
      D.slots.forEach((n, k) => { const lv = k + 1; if (lv < lvl) return; const left = n - (+d.slotsUsed?.[lv] || 0); opts.push({ v: String(lv), n: `${lv}º círculo`, sub: `${left}/${n} espaços`, slot: lv, off: left <= 0, up: lv > lvl }); });
      if (D.pact && D.pact.lv >= lvl) { const left = D.pact.n - (+d.pactUsed || 0); opts.push({ v: 'p', n: `Pacto ${D.pact.lv}º`, sub: `${left}/${D.pact.n} espaços`, slot: D.pact.lv, off: left <= 0, pact: true }); }
    }
    if (sp.ritual) opts.push({ v: 'r', n: 'Ritual', sub: '+10 minutos, sem espaço', slot: lvl });
    opts.push({ v: 'x', n: 'Sem gastar', sub: 'pergaminho, item ou efeito', slot: lvl, dim: true });
    const first = opts.find((x) => !x.off && x.v !== 'x') || opts[opts.length - 1];
    const prev = (x) => { try { const s = spellSummary(a, sp, e); const z = spellAtk(a, sp, x.slot, e); return z.dmg.map((p) => p.d).join(' + ') || s.hit; } catch { return ''; } };
    const ans = await cask(`<div class="castdlg-h sch-${esc(sp.school || '')}"><span class="sci">${SCHOOL_ICON[sp.school] || '✦'}</span><div><h3>${esc(sp.name)}</h3><small>${LV(lvl)} · ${esc(ptTime(sp.time))} · ${esc(ptRange(sp.range))}${sp.conc ? ' · Concentração' : ''}</small></div></div>
      ${!opts.some((x) => !x.off && !x.dim) ? '<p class="bad">Sem espaços de magia disponíveis para este círculo.</p>' : ''}
      <div class="slotpick">${opts.map((x) => `<button data-v="${x.v}" class="${x === first ? 'primary' : ''} ${x.dim ? 'dim' : ''} ${x.pact ? 'pact' : ''}" ${x.off ? 'disabled' : ''}><b>${esc(x.n)}</b><small>${esc(x.sub)}</small>${x.up ? `<em>${esc(prev(x))}</em>` : ''}</button>`).join('')}</div>
      <div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
    if (!ans) return;
    const pick = opts.find((x) => x.v === ans.v);
    if (!pick) return;
    slot = pick.slot;
    if (ans.v === 'free') { setA(a, `data.freeUsed.${e.id}`, (+d.freeUsed?.[e.id] || 0) + 1); how = 'sem gastar espaço'; }
    else if (ans.v === 'p') { setA(a, 'data.pactUsed', (+d.pactUsed || 0) + 1); how = `espaço de Pacto, ${slot}º círculo`; }
    else if (ans.v === 'r') how = 'como ritual';
    else if (ans.v === 'will') how = 'à vontade';
    else if (ans.v === 'x') how = 'sem gastar espaço';
    else { setA(a, `data.slotsUsed.${slot}`, (+d.slotsUsed?.[slot] || 0) + 1); how = `espaço de ${slot}º círculo`; }
  }
  const ci = castInfo(a, D, sp, e);
  const cx = { ed: D.ed, slot, lvl: D.lvl || Math.round(R.crNum(d.mon?.cr) || 1), mod: D.m[ci.ab], ab: ci.ab, by: a.id };
  const card = (atk) => send('chat', { actor: a.name, img: imgOf(a), text: `${a.name} conjura ${sp.name}${lvl && slot > lvl ? ` no ${slot}º círculo` : ''}${how ? ` (${how})` : ''}.`, meta: { dnd: { spellCard: { id: sp.id, ed: sp.ed, slot, dc: atk.save ? atk.dc : null, atk: atk.bonus, ab: atk.save?.ab || null, by: a.id, from: tokenOf(a)?.id || null, to: myTarget()?.token || null } } } });
  // Booming Blade, Green-Flame Blade e True Strike (2024) são um ataque com a arma
  const wc = a.kind === 'dchar' && E.weaponCantrip(sp, cx);
  if (wc) return weaponCast(a, D, sp, wc, card, ev);
  // efeito que a magia deixa (dnd-effects.js)
  let fx = E.spellEffect(sp, cx);
  if (fx?.pick) { const choice = await pickChoice(sp.name, fx.pick); if (!choice) return; fx = E.spellEffect(sp, { ...cx, choice }); }
  const buff = fx && ['self', 'one', 'many'].includes(fx.on) ? fx : null;
  // tipo de dano à escolha / versão alternativa
  let type = null, alt = false;
  if (!buff && sp.choose?.length && sp.dmg?.length) {
    const r = await cask(`<h3>${esc(sp.name)} — tipo de dano</h3><div class="qgrid">${sp.choose.map((t) => `<button data-v="${t}" class="dtype" style="--dc:${R.DMG_COLOR[t] || '#ccc'}">${esc(R.DMG[t] || t)}</button>`).join('')}</div><div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`);
    if (!r) return;
    type = r.v;
  }
  if (sp.alt) {
    const r = await cask(`<h3>${esc(sp.name)}</h3><p>O alvo está sem algum dos seus Pontos de Vida?</p><div class="row"><button data-v="n" class="primary">Não — ${esc(sp.dmg?.[0]?.d || '')}</button><button data-v="s">Sim — ${esc(sp.alt.dmg[0].d)}</button><span class="grow"></span><button data-x="1">Cancelar</button></div>`);
    if (!r) return;
    alt = r.v === 's';
  }
  if (sp.conc) { const cid = randomId(6); setConc(a, sp.name, cid); if (fx) fx.e.cid = cid; }
  const atk = spellAtk(a, sp, slot, e, { type, alt });
  if (fx?.on === 'hit') atk.onHit = fx.e;
  if (fx?.on === 'fail') { atk.onFail = fx.e; if (lvl) atk.dmg = []; }
  card(atk);
  if (buff) {
    const to = buff.on === 'self' ? [a] : await pickTargets(a, sp.name, buff.on === 'many');
    const eff = to && (buff.weapon ? await bindWeapon(buff.e, to[0]) : buff.e);
    if (eff) { if (sp.id === 'shield') shieldSaves(a); castEffect(a, eff, to); }
    if (!atk.heal) return;
  }
  const tgt = myTarget();
  if (atk.rider && tgt && a.kind === 'dchar') setA(a, 'data.mark', { n: sp.name, token: tgt.token, scene: tgt.scene, d: atk.rider.d, t: atk.rider.t });
  if (sp.atk) { for (let i = 0; i < atk.count; i++) rollAttack(a, { ...atk, n: atk.count > 1 ? `${atk.n} ${i + 1}/${atk.count}` : atk.n }, ev); return; }
  if (sp.area) return import('./dnd-sheet.js').then((s) => s.placeArea(a, atk, ev));
  const tgs = spellTargets(a, atk);
  if (atk.dmg.length) return rollDamage(a, atk, { targets: tgs, save: atk.save, heal: atk.heal, spell: atk.spell });
  if (atk.save) return saveCard(a, atk, tgs);
  if (sp.roll) return roll(a, `${sp.name} — ${sp.roll.n}`, bump(sp.roll.d, Math.max(0, slot - lvl) * nOf(sp.roll.up)), '', { dnd: { k: 'misc' } });
}
/** Truque feito com um ataque de arma: escolhe a arma, soma o dano do nível e leva o efeito que fica no alvo. */
async function weaponCast(a, D, sp, wc, card, ev) {
  const isMelee = (i) => !String(R.WEAPONS.find((w) => w.id === i.base)?.cat || i.cat || '').endsWith('ranged');
  const w = await pickWeapon(a, sp.name, wc.melee ? isMelee : null);
  const base = w && attacksFor(a, D, wc.ab ? { ab: wc.ab } : null).find((x) => x.item === w.id);
  if (!base) return;
  if (wc.hit && !myTarget()) toast('Sem alvo mirado (T): o efeito no alvo não será aplicado', 'err');
  card({ bonus: base.bonus });
  const plus = (L) => L && [...L.map((p, i) => (!i && wc.radiant ? { ...p, t: 'radiant' } : p)), ...(wc.extra ? [wc.extra] : [])];
  rollAttack(a, { ...base, n: `${sp.name} (${base.n})`, dmg: plus(base.dmg), vers: plus(base.vers), magic: true, onHit: wc.hit, leap: wc.leap }, ev);
}
/** Shield: avisa quando o +5 faz errar o ataque que acabou de acertar. */
function shieldSaves(a) {
  const mine = new Set(tokensOf(a).map((t) => t.id));
  const m = S.world.chat.slice(-8).reverse().find((x) => x.roll && x.meta?.dnd?.k === 'atk' && mine.has(x.meta.dnd.to));
  const k = m?.meta.dnd;
  if (!k || a.data.efx?.shield || (m.roll.nat || 0) >= (k.crit || 20) || !E.isHit(k, m.roll)) return;
  if (m.roll.total < k.ac + 5) say(a, `Com o Shield, o ataque ${k.n} (${m.roll.total}) contra ${a.name} passa a ERRAR: não aplique o dano dele.`);
}
/** Cartão de salvaguarda sem dano (Imobilizar Pessoa, Comando…): cada alvo rola e o resultado aparece no cartão. */
function saveCard(a, atk, tgs) {
  send('chat', { actor: a.name, img: imgOf(a), text: `${atk.n}: salvaguarda de ${R.ABN[atk.save.ab]} CD ${atk.save.dc}.`, meta: { dnd: { k: 'savecard', n: atk.n, save: atk.save, targets: tgs, actor: a.id, spell: atk.spell || null, from: tokenOf(a)?.id || null, onfail: atk.onFail || undefined } } });
}

/** Magias de um monstro (traço/ação Spellcasting): CD, ataque e as listas "At will", "1/day each"… */
export function monSpellcasting(a) {
  const mo = a.data?.mon || {};
  const ed = a.data?.ed || edition();
  let dc = 0, atk = null, ab = 'cha';
  const list = [];
  const HEAD = '(At will|\\d+\\/Day(?: each)?|Cantrips \\(at will\\)|\\d+(?:st|nd|rd|th) level \\(\\d+ slots?\\))';
  for (const sec of ['traits', 'actions', 'bonus', 'reactions', 'legendary']) for (const x of mo[sec] || []) {
    const t = String(x.t || '').replace(/\s+/g, ' ');
    // ações que conjuram uma magia só ("Misty Step (3/Day). The mage casts Misty Step, using…")
    const one = !/spellcasting/i.test(x.n) && t.match(/\bcasts (?:the )?([A-Z][A-Za-z'’ -]{2,40}?)(?= spell\b|,| using| \(| at |\.)/);
    if (one) {
      const s = spellByName(one[1], ed);
      const freq = (String(x.n).match(/\((\d+\/Day|Recharge[^)]*)\)/i) || [])[1] || { bonus: 'Ação Bônus', reactions: 'Reação', legendary: 'Lendária' }[sec] || 'Ação';
      if (s && !list.some((y) => y.sp.id === s.id)) list.push({ sp: s, freq, slot: s.lvl });
      continue;
    }
    if (!/spellcasting/i.test(x.n) && !/casts? (?:one of )?the following spells/i.test(t)) continue;
    const mdc = t.match(/spell save DC (\d+)/i); if (mdc && !dc) dc = +mdc[1];
    const ma = t.match(/([+-]\d+) to hit with spell attacks/i); if (ma && atk == null) atk = +ma[1];
    const mab = t.match(/using (Intelligence|Wisdom|Charisma)/i) || t.match(/spellcasting ability is (Intelligence|Wisdom|Charisma)/i);
    if (mab) ab = { intelligence: 'int', wisdom: 'wis', charisma: 'cha' }[mab[1].toLowerCase()];
    const re = new RegExp(`${HEAD}\\s*:\\s*(.+?)(?=\\s${HEAD}\\s*:|$)`, 'gi');
    if (!t.match(re)) {
      // sem lista ("Hellfire Spellcasting: casts Fireball (level 5 version) twice… replace one with Hold Monster or Wall of Fire")
      const freq = (String(x.n).match(/\((\d+\/Day|Recharge[^)]*)\)/i) || [])[1] || { bonus: 'Ação Bônus', reactions: 'Reação', legendary: 'Lendária' }[sec] || 'Ação';
      for (const m of t.matchAll(/[A-Z][a-z'’]+(?: (?:[A-Z][a-z'’]+|of|and|the|from|to|with))*(?: \(level (\d) version\))?/g)) {
        const words = m[0].replace(/ \(level.*$/, '').split(' ');
        // a frase pode começar com outra palavra ("The pit fiend casts…"): tenta os finais mais longos primeiro
        for (let i = 0; i < words.length; i++) {
          const s = spellByName(words.slice(i).join(' '), ed);
          if (s && words.length - i > 0 && !list.some((y) => y.sp.id === s.id)) { list.push({ sp: s, freq, slot: +m[1] || s.lvl }); break; }
        }
      }
    }
    for (const g of t.matchAll(re)) {
      // vírgula separa as magias; "and" só quando o pedaço inteiro não é uma magia ("Detect Evil and Good" é uma só)
      const clean = (x) => x.replace(/\([^)]*\)?/g, '').replace(/[*.]/g, '').trim();
      for (const piece of g[2].split(/[,;](?![^(]*\))/)) for (const raw of spellByName(clean(piece), ed) ? [piece] : piece.split(/\band\b(?![^(]*\))/)) {
        const up = +(raw.match(/level (\d) version/i)?.[1] || 0);
        const nm = clean(raw);
        const s = nm && nm.length > 2 ? spellByName(nm, ed) : null;
        if (s && !list.some((y) => y.sp.id === s.id)) list.push({ sp: s, freq: g[1].replace(/ each/i, ''), slot: up || s.lvl });
      }
    }
  }
  return { dc, atk: atk ?? (dc ? dc - 8 : 0), ab, list };
}

/** Lista de magias do personagem com dados completos: { e, i, sp, lvl, prep, free }. */
export function spellRows(a, D = derive(a)) {
  const d = a.data;
  return (d.spells || []).map((e, i) => {
    const sp = get('spells', e.id, e.ed || D.ed) || e;
    const lvl = sp.lvl ?? e.lvl ?? 0;
    const prep = lvl === 0 || !!e.always || !!e.prep || !!e.free || !!e.will;
    const free = e.free ? { max: e.free === 'pb' ? D.pb : +e.free || 1, used: +d.freeUsed?.[e.id] || 0 } : null;
    return { e, i, sp, lvl, prep, free, locked: !!(e.minLvl && D.lvl < e.minLvl) };
  });
}

// ------------------------------------------------- características ativáveis lidas do texto das regras
// Todo traço de classe, subclasse e espécie que se USA (ação, ação bônus, reação ou com usos limitados) vira um
// botão no HUD e na ficha, com custo (Foco/Ki, Feitiçaria, Canalizar Divindade), usos (bônus de proficiência,
// uma vez por descanso) e efeitos simples (PV temporários, golpes desarmados). Os que o programa já trata com
// regra própria (Fúria, Retomar o Fôlego…) ficam de fora para não duplicar.
const SKIP_FEAT = new Set(['rage', 'secondwind', 'actionsurge', 'indomitable', 'layonhands', 'bardicinspiration', 'channeldivinity', 'divinesense', 'wildshape', 'fontofmagic', 'innatesorcery',
  'magicalcunning', 'arcanerecovery', 'favoredenemy', 'flashofgenius', 'breathweapon', 'giantancestry', 'adrenalinerush', 'lucky', 'inspiringleader', 'sneakattack', 'relentlessendurance',
  'monksfocus', 'ki', 'spellcasting', 'pactmagic', 'abilityscoreimprovement', 'epicboon', 'weaponmastery', 'fightingstyle', 'extraattack', 'unarmoreddefense', 'expertise', 'renown',
  'darkvision', 'bonusunarmedstrike', 'martialartsdie', 'dexterousattacks', 'stonesendurance', 'cloudsjaunt', 'firesburn', 'frostschill', 'hillstumble', 'stormsthunder']);
// opções da Ancestralidade Gigante do golias (já viram "Ancestralidade Gigante")
const SKIP_PREFIX = ['cloudsjaunt', 'firesburn', 'frostschill', 'hillstumble', 'stonesendurance', 'stormsthunder'];
// características cujas opções entram como botões, com o custo do recurso do pai
const SUB_OK = { channeldivinity: { res: 'channel', n: 1, alt: false }, monksfocus: null, ki: null, psionicpower: null };
const fkey = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3 };
/** Lê um texto de característica: tipo de ativação, custo, usos e efeitos. Devolve null se for passiva. */
function parseFeat(n, t, pb, m) {
  const s = String(t || '').replace(/\s+/g, ' ');
  const act = /\b(?:as a|take a|use a|using a|use your) Bonus Action\b/i.test(s) ? 'bonus'
    : /\b(?:take a|as a|use a|use your) Reaction\b/i.test(s) ? 'reaction'
    : /\b(?:as an? (?:Magic )?action|take the Magic action|use (?:an|your) action|as an Action)\b/i.test(s) ? 'action' : '';
  const cm = s.match(/\bexpend (\d+|one|a|two) (Focus Points?|Ki Points?|ki points?|Sorcery Points?|uses? of (?:your |this class's )?Channel Divinity|uses? of (?:your |this class's )?Bardic Inspiration|Psionic Energy Di\w*)/i);
  // custo opcional: "Alternatively…" ou condicional depois de outra forma de ativar (Deflect Attacks); sem outra ativação, é obrigatório
  const cost = cm ? { res: /psionic/i.test(cm[2]) ? 'psi' : /focus|ki/i.test(cm[2]) ? 'ki' : /sorcery/i.test(cm[2]) ? 'sorcery' : /channel/i.test(cm[2]) ? 'channel' : 'inspiration', n: NUM[cm[1].toLowerCase()] || +cm[1] || 1, alt: /\bAlternatively\b/i.test(s) || (!!act && !/^[^.]*\bexpend\b/i.test(s)) } : null;
  let max = 0;
  if (/number of times equal to your Proficiency Bonus/i.test(s)) max = pb;
  else if (/number of times equal to your (\w+) modifier/i.test(s)) max = Math.max(1, m[(s.match(/number of times equal to your (\w+) modifier/i)[1] || '').slice(0, 3).toLowerCase()] || 1);
  else if (/\bOnce you use this (?:trait|feature|benefit|ability)|\bOnce you take this (?:action|Bonus Action|Magic action)|\bOnce you do so, you can'?t (?:do so|use (?:it|this))/i.test(s)) max = 1;
  else if (/\btwice\b[^.]*\b(?:Long|Short) Rest|\buse this feature twice\b/i.test(s)) max = 2;
  if (!act && !max && !cost) return null;
  // magias e ataques comuns já aparecem nas outras abas
  if (!cost && /\b(?:cast|cantrip|spell slot)\b/i.test(s) && !/\b(?:shape-?shift|transform)/i.test(s)) return null;
  if (!cost && /\bmake (?:an?|one) (?:Unarmed Strike|attack)\b/i.test(s) && s.length < 160) return null;
  const tm = s.match(/Temporary Hit Points equal to (?:(\d+) times )?your (Proficiency Bonus|\w+ level|level)/i);
  const temp = tm ? (/Proficiency/i.test(tm[2]) ? pb : 0) * (+tm[1] || 1) || null : null;
  const strikes = (s.match(/\bmake (two|three|an|one) Unarmed Strikes?\b/i) || [])[1];
  // "o número rolado mais o seu modificador de X" (Campo Protetor, Golpe Psíquico)
  const rollAb = ((s.match(/number rolled plus your (\w+) modifier/i) || [])[1] || '').slice(0, 3).toLowerCase();
  const dm = s.match(/dealing (\w+) damage to the target equal to the number rolled|deals? (\w+) damage equal to the number rolled/i);
  return { act: act || 'free', cost, max, reset: /Short or Long Rest|Short Rest/i.test(s) ? 'short' : 'long', temp, strikes: strikes ? NUM[strikes.toLowerCase()] : 0, rollAb, dmgT: dm ? (dm[1] || dm[2]).toLowerCase() : '' };
}
/** Começo de uma sub-entrada "Nome. texto". Frase comum ("You can use this feature twice. …") não é nome. */
const SUB_SEP = /\n(?=(?!(?:You|If|When|While|Once|This|It)\b)[A-Z][\w'’ -]{2,40}\. )/;
/** Sub-entradas "Nome. texto" de um texto de classe (ex.: Flurry of Blows dentro de Monk's Focus). */
function subEntries(t) {
  return String(t || '').split(SUB_SEP).slice(1).map((p) => { const m = p.match(/^([A-Z][\w'’ -]{2,40})\. ([^]*)$/); return m ? { n: m[1].trim(), t: m[2].replace(/\n/g, ' ').trim() } : null; }).filter(Boolean);
}
const featCache = new Map();
/** Características ativáveis do personagem (classe até o nível, subclasse e espécie). */
export function featureDefs(d, ed, pb, m) {
  if (!DD.ready) return [];
  const key = JSON.stringify([ed, pb, m, (d.classes || []).map((c) => [c.cls, c.lvl, c.sub]), d.species?.id, d.species?.ed, d.spOpt]);
  if (featCache.has(key)) return featCache.get(key);
  const src = [];
  for (const c of (d.classes || []).filter((x) => x.cls && +x.lvl > 0)) {
    const txt = DD.classText[ed]?.[c.cls] || DD.classText[ed === '2014' ? '2024' : '2014']?.[c.cls] || [];
    for (const f of txt.filter((f) => f.lvl <= +c.lvl)) src.push({ n: f.n, t: f.t, from: R.CLASS_PT[c.cls] });
    const sub = c.sub ? DD.subclasses.find((s) => s.cls === c.cls && s.id === c.sub) : null;
    for (const f of (sub?.feats || []).filter((f) => f.lvl <= +c.lvl)) src.push({ n: f.n, t: f.t, from: sub.name });
  }
  const sp = d.species?.id ? get('species', d.species.id, d.species.ed || ed) || get('species', d.species.id, ed) : null;
  for (const t of sp?.traits || []) src.push({ n: t.n, t: t.t + (t.sub || []).map((x) => `\n${x.n}. ${x.t}`).join(''), from: sp.name, species: true });
  const out = [];
  for (const f of src) {
    // texto de classe com sub-entradas próprias: cada uma é uma característica (a principal só se ativar algo).
    // Opções de algo que o programa já trata (Fonte de Magia, Inspiração de Bardo) ficam de fora; as de Canalizar
    // Divindade e do Foco do monge entram (com o custo do recurso do pai).
    const pk = fkey(f.n);
    const parts = f.species || (SKIP_FEAT.has(pk) && !(pk in SUB_OK)) ? [] : subEntries(f.t);
    const main = parts.length ? f.t.split(SUB_SEP)[0] : f.t;
    for (const x of [{ n: f.n, t: main }, ...parts]) {
      const isSub = x.n !== f.n;
      const k0 = fkey(x.n);
      if ((!isSub && SKIP_FEAT.has(k0)) || SKIP_PREFIX.some((p) => k0.startsWith(p))) continue;
      if (isSub && SKIP_FEAT.has(k0)) continue;
      const p = parseFeat(x.n, x.t, pb, m);
      if (!p) continue;
      if (isSub && SUB_OK[pk] && !p.cost) p.cost = { ...SUB_OK[pk] };
      // sub-entrada que o texto principal não apresenta como característica própria: "Pai: Sub"
      const n = isSub && !(pk in SUB_OK) && !new RegExp(`\\b${x.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(main) ? `${f.n}: ${x.n}` : x.n;
      const key = fkey(n);
      if (out.some((o) => o.key === key)) continue;
      out.push({ key, n, t: isSub ? x.t : f.t, from: f.from, ...p });
    }
  }
  featCache.set(key, out);
  return out;
}
const FIC = { bonus: 'bolt', reaction: 'shield', action: 'star', free: 'sparkle' };

/** Ações de classe/espécie que a ficha e o HUD oferecem como botões. */
export function classActions(a, D) {
  const out = [];
  const r = (id) => D.res.find((x) => x.id === id);
  const add = (id, n, ic, act, res, sub = '') => { const x = res ? r(res) : null; if (res && !x) return; out.push({ id, n, ic, act, res: x, sub }); };
  add('rage', `Fúria (+${D.rage} dano)`, 'flame', 'bonus', 'rage');
  if (clsLvl(a.data, 'barbarian') >= 2) add('reckless', 'Ataque Imprudente', 'sword', 'free', null, 'vantagem nos seus ataques com FOR e nos ataques contra você');
  if (D.pact && hasPick(a.data, 'Pact of the Blade')) add('pactweapon', 'Arma do Pacto', 'sword', 'bonus', null, 'escolhe a arma que usa Carisma');
  add('secondwind', 'Retomar o Fôlego', 'heart', 'bonus', 'secondwind', `1d10+${clsLvl(a.data, 'fighter')}`);
  add('surge', 'Surto de Ação', 'bolt', 'free', 'surge', 'uma ação a mais');
  add('indomitable', 'Indomável', 'shield', 'free', 'indomitable', 'rerrolar salvaguarda');
  add('layonhands', 'Cura pelas Mãos', 'hand', D.ed === '2024' ? 'bonus' : 'action', 'layonhands');
  add('inspire', `Inspiração de Bardo (d${D.inspDie})`, 'star', 'bonus', 'inspiration');
  add('channel', 'Canalizar Divindade', 'sparkle', 'action', 'channel');
  add('divinesense', 'Sentido Divino', 'eye', 'action', 'divinesense');
  add('wildshape', 'Forma Selvagem', 'aura', D.ed === '2024' ? 'bonus' : 'action', 'wildshape');
  add('ki', D.ed === '2024' ? 'Gastar Foco' : 'Gastar Ki', 'aura', 'free', 'ki');
  add('sorcery', 'Fonte de Magia', 'sparkle', 'free', 'sorcery', 'pontos ↔ espaços');
  add('innate', 'Feitiçaria Inata', 'sparkle', 'bonus', 'innate');
  add('magicalcunning', 'Astúcia Mágica', 'book', 'free', 'magicalcunning', 'recupera espaços de Pacto');
  add('arcanerecovery', 'Recuperação Arcana', 'book', 'free', 'arcanerecovery', 'recupera espaços no descanso curto');
  add('favored', 'Inimigo Favorito', 'target', 'bonus', 'favored', 'Marca do Caçador grátis');
  add('genius', 'Lampejo de Genialidade', 'brain', 'reaction', 'genius');
  add('breath', 'Sopro de Dragão', 'flame', 'action', 'breath');
  add('giant', 'Ancestralidade Gigante', 'crown', 'free', 'giant');
  add('adrenaline', 'Fúria Adrenalínica', 'bolt', 'bonus', 'adrenaline');
  add('lucky', 'Sortudo', 'star', 'free', 'lucky');
  add('leader', 'Líder Inspirador', 'crown', 'action', 'leader');
  add('luck', 'Golpe de Sorte', 'star', 'free', 'luck');
  if (D.sneak) add('sneak', `Ataque Furtivo (${D.sneak}d6)`, 'sword', 'free', null, 'uma vez por turno');
  for (const x of D.res.filter((y) => y.custom)) out.push({ id: 'useres:' + x.id, n: x.n, ic: 'star', act: 'free', res: x });
  for (const f of D.feats || []) {
    const cr = f.cost ? r(f.cost.res) : null;
    const sub = [f.cost ? `${f.cost.alt ? 'opcional: ' : ''}${f.cost.n} ${{ ki: D.ed === '2024' ? 'Foco' : 'Ki', sorcery: 'Feitiçaria', channel: 'Canalizar', inspiration: 'Inspiração', psi: `Dado Psiônico d${D.psiDie}` }[f.cost.res]}${cr ? ` (${cr.max - cr.used})` : ''}` : '', f.temp ? `+${f.temp} PV temp.` : '', f.from].filter(Boolean).join(' · ');
    out.push({ id: 'feat:' + f.key, n: f.n, ic: FIC[f.act], act: f.act, res: f.max ? r('f_' + f.key) : f.poolId ? r(f.poolId) : null, sub, feat: f, noCost: f.cost && !f.cost.alt && cr && cr.max - cr.used < f.cost.n });
  }
  return out;
}

// ================================================================ chat
const canApplyTo = (a) => isGM() || (a && a.owner === S.me?.id);
const tokActor = (sc, tok) => { const t = S.world.scenes[sc]?.tokens[tok]; return t ? S.world.actors[t.actor] : null; };
/** Resultados posteriores ligados a um cartão (salvaguardas feitas, dano já aplicado). */
function laterFor(id) {
  const saves = {}, applied = new Set(), extra = [];
  for (const x of S.world.chat) {
    const k = x.meta?.dnd;
    if (!k) continue;
    if (k.addTarget?.for === id && !extra.some((t) => t.token === k.addTarget.token)) extra.push({ scene: k.addTarget.scene, token: k.addTarget.token });
    if (k.k === 'save' && k.for === id && x.roll) saves[k.tok] = saveOk(x);
    if (k.applied === id) applied.add(k.tok || '*');
  }
  return { saves, applied, extra };
}
export const saveOk = (x) => { const k = x.meta.dnd; if (k.autoFail) return false; return x.roll.total >= (+k.dc || 0); };
/** Lista de alvos de um cartão (com salvaguarda, aplicar dano/cura). */
function targetRows(m, k, L, withApply) {
  return [...(k.targets || []), ...L.extra.filter((x) => !(k.targets || []).some((t) => t.token === x.token))].map((t) => {
    const a = tokActor(t.scene, t.token);
    const name = a?.name || t.name || 'alvo';
    const sv = k.save ? L.saves[t.token] : undefined;
    const done = L.applied.has(t.token);
    const ctl = canApplyTo(a);
    const saveCell = k.save ? (sv === undefined ? (ctl ? `<button data-dsave="${m.id}" data-tok="${t.token}" data-sc="${t.scene}">${I.d20} ${R.ABS[k.save.ab]} CD ${k.save.dc}</button>` : '<i>aguardando salvaguarda</i>') : `<b class="${sv ? 'ok' : 'bad'}">${sv ? 'SUCESSO' : 'FALHA'}</b>`) : '';
    if (!withApply) return `<div class="dtg"><span>${esc(name)}</span>${saveCell}</div>`;
    const mult = k.save && sv ? (k.save.half ? 0.5 : 0) : 1;
    const apply = ctl ? (k.heal ? `<button data-dapply="${m.id}" data-tok="${t.token}" data-sc="${t.scene}" data-heal="1" ${done ? 'disabled' : ''}>${done ? 'Aplicado' : k.spell?.temp ? 'Dar PV temp.' : 'Curar'}</button>` : `<button data-dapply="${m.id}" data-tok="${t.token}" data-sc="${t.scene}" data-mult="${mult}" ${done || (k.save && sv === undefined) ? 'disabled' : ''}>${done ? 'Aplicado' : mult === 1 ? 'Aplicar' : mult === 0.5 ? 'Aplicar ½' : 'Sem dano'}</button>${done ? '' : `<button data-dapply="${m.id}" data-tok="${t.token}" data-sc="${t.scene}" data-mult="2" title="Vulnerável / dobro">×2</button>`}`) : '';
    return `<div class="dtg"><span>${esc(name)}</span>${saveCell}${apply}</div>`;
  }).join('');
}
function spellCardHTML(sc) {
  const sp = DD.ready ? get('spells', sc.id, sc.ed) : null;
  if (!sp) return '';
  return `<div class="spcard sch-${esc(sp.school || '')}"><div class="sph"><span class="sci">${SCHOOL_ICON[sp.school] || '✦'}</span><div><b>${esc(sp.name)}</b><small>${LV(sp.lvl)}${sc.slot > sp.lvl ? ` (no ${sc.slot}º)` : ''} · ${esc(R.SCHOOL_PT[sp.school] || sp.school || '')}</small></div></div>
    <div class="spline"><span title="Tempo de conjuração">${I.hourglass}${esc(ptTime(sp.time) || '—')}</span><span title="Alcance">${I.target}${esc(ptRange(sp.range) || '—')}</span><span title="Duração">${I.moon}${sp.conc ? 'Conc., ' : ''}${esc(ptDur(sp.dur) || '—')}</span></div>
    ${sc.dc ? `<div class="spsave">${I.shield} Salvaguarda de ${esc(R.ABN[sc.ab] || '')} · <b>CD ${sc.dc}</b></div>` : ''}
    <details><summary>Descrição</summary><div class="ftext">${fmtText(sp.text)}${sp.higher ? `<p><b>${sp.lvl ? 'Em círculos superiores.' : 'Melhoria de truque.'}</b> ${esc(sp.higher)}</p>` : ''}</div></details></div>`;
}

/** Cartão de uma característica usada (o texto vem da ficha de cada cliente, não da mensagem). */
function featCardHTML(fc) {
  const a = S.world.actors[fc.actor];
  const f = a && isDNDActor(a) && DD.ready ? (derive(a).feats || []).find((x) => x.key === fc.key) : null;
  const act = f ? (f.act === 'free' ? 'Sem ação' : R.ACT_PT[f.act]) : '';
  return `<div class="spcard featc"><div class="sph"><span class="sci">${I[FIC[f?.act]] || I.star}</span><div><b>${esc(fc.n)}</b><small>${esc([act, f?.from].filter(Boolean).join(' · '))}</small></div></div>
    ${fc.temp ? `<div class="spsave">${I.heart} Ganha <b>${fc.temp}</b> PV temporários</div>` : ''}
    ${f ? `<details><summary>Descrição</summary><div class="ftext">${fmtText(f.t)}</div></details>` : ''}</div>`;
}

export function dndMsgExtra(m) {
  const k = m.meta?.dnd;
  if (!k) return '';
  const r = m.roll;
  const why = k.why?.length ? `<div class="notes dw">${k.why.map((w) => `<span>${esc(w)}</span>`).join('')}</div>` : '';
  if (m.kind !== 'roll') {
    if (k.concCheck) { const a = S.world.actors[k.concCheck.actor]; return a && canApplyTo(a) ? `<div class="tbl"><button data-dconc="${a.id}" data-dc="${k.concCheck.dc}">${I.aura} Rolar Concentração (CON CD ${k.concCheck.dc})</button></div>` : ''; }
    if (k.spellCard) return spellCardHTML(k.spellCard);
    if (k.featCard) return featCardHTML(k.featCard);
    if (k.k === 'savecard' && k.save) {
      const L = laterFor(m.id);
      return `<div class="tbl dmgcard"><small>Salvaguarda de ${R.ABN[k.save.ab]} CD ${k.save.dc}</small>${targetRows(m, k, L, false) || '<small>Sem alvo: mire um token (T) e use “+ alvo selecionado”.</small>'}
        ${isGM() || m.user === S.me?.id ? `<div class="row"><button data-daddtg="${m.id}">+ alvo selecionado</button>${isGM() ? `<button data-dsaveall="${m.id}">${I.d20} Salvaguardas dos monstros</button>` : ''}</div>` : ''}</div>`;
    }
    return '';
  }
  const nat = r.nat || 0;
  if (k.k === 'atk') {
    const crit = nat >= (k.crit || 20), fumble = nat === 1;
    const hit = crit || (!fumble && k.ac != null && r.total >= k.ac);
    const res = k.to ? (k.ac == null ? '' : crit ? 'ACERTO CRÍTICO' : fumble ? 'ERRO CRÍTICO' : hit ? 'ACERTOU' : 'ERROU') : crit ? 'CRÍTICO!' : fumble ? '1 NATURAL' : '';
    const own = m.user === S.me?.id || isGM();
    const canDmg = own && (hit || k.ac == null) && (k.dmg?.length || !('dmg' in k));
    return `${res ? `<div class="tbl ${hit ? 'crit' : 'miss'}"><b>${res}${k.tname ? ` — ${esc(k.tname)}` : ''}</b>${isGM() && k.ac != null ? `CA ${k.ac}` : ''}</div>` : ''}${why}
      ${own && !hit && k.graze && k.to ? `<div class="tbl dact"><button data-dgraze="${m.id}" title="Maestria Raspão: no erro, causa dano igual ao modificador de atributo">Raspão: ${k.graze} de dano</button></div>` : ''}
      ${canDmg ? `<div class="tbl dact"><button data-ddmg="${m.id}" class="primary">${I.d20} Dano${crit ? ' (crítico)' : ''}${k.dmg?.length ? ` <small>${esc(k.dmg.map((p) => p.d).join('+'))}</small>` : ''}</button>${k.sneak ? `<button data-ddmg="${m.id}" data-sneak="1" title="Ataque Furtivo: uma vez por turno, com vantagem ou um aliado adjacente ao alvo">+ Furtivo ${k.sneak}d6</button>` : ''}${k.smite && (hit || k.ac == null) ? `<button data-dsmite="${m.id}" title="Golpe Divino: gaste um espaço de magia para dano radiante extra">${I.sparkle} Golpe Divino</button>` : ''}${k.psi && (hit || k.ac == null) ? (S.world.chat.some((x) => x.meta?.dnd?.psiFor === m.id) ? `<small class="ok">Golpe Psíquico usado</small>` : `<button data-dpsi="${m.id}" title="Golpe Psíquico (uma vez por turno): gaste um Dado de Energia Psiônica para causar dano de energia extra = dado + INT">${I.aura} Golpe Psíquico <small>${esc(k.psi)}</small></button>`) : ''}${k.riders?.length && (hit || k.ac == null) ? riderButtons(m, k) : ''}${k.leap && k.leap.d !== '0' ? `<button data-dleap="${m.id}" title="Mire a segunda criatura (T), a até 5 ft do alvo, e clique">${I.flame} 2º alvo <small>${esc(k.leap.d)}</small></button>` : ''}${k.mastery ? `<small title="${esc(R.MASTERY[k.mastery] || '')}">Maestria: ${esc(k.mastery)}</small>` : ''}</div>` : ''}`;
  }
  if (k.k === 'dmg') {
    const parts = splitDamage(m);
    const L = laterFor(m.id);
    const pr = parts.map((p) => `<span class="dpart" style="--dc:${R.DMG_COLOR[p.t] || '#ccc'}">${p.v} ${esc(p.t === 'temp' ? 'PV temporários' : R.DMG[p.t] || p.t || '')}</span>`).join(' + ');
    const tgs = targetRows(m, k, L, true);
    return `<div class="tbl dmgcard"><div>${pr}</div>${k.save ? `<small>Salvaguarda de ${R.ABN[k.save.ab]} CD ${k.save.dc}${k.save.half ? ' — metade no sucesso' : ''}</small>` : ''}
      ${tgs || '<small>Sem alvo: mire um token (T) ou use uma área.</small>'}
      ${isGM() || m.user === S.me?.id ? `<div class="row"><button data-daddtg="${m.id}" title="Adicionar o token selecionado como alvo deste cartão">+ alvo selecionado</button>${k.save && isGM() ? `<button data-dsaveall="${m.id}" title="Rolar a salvaguarda de todos os alvos que o Mestre controla">${I.d20} Salvaguardas dos monstros</button>` : ''}</div>` : ''}</div>`;
  }
  if (k.k === 'save' || k.k === 'check') {
    if (k.autoFail) return `<div class="tbl miss"><b>FALHA AUTOMÁTICA</b>paralisado, atordoado, petrificado ou inconsciente</div>${why}`;
    const dc = +k.dc;
    const ok = dc ? r.total >= dc : null;
    return `${dc ? `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'SUCESSO' : 'FALHA'}</b>CD ${dc}</div>` : nat === 20 ? '<div class="tbl crit"><b>20 NATURAL</b></div>' : nat === 1 ? '<div class="tbl miss"><b>1 NATURAL</b></div>' : ''}${why}`;
  }
  if (k.k === 'death') {
    const t = r.total;
    return `<div class="tbl ${nat === 20 || (nat !== 1 && t >= 10) ? 'crit' : 'miss'}"><b>${nat === 20 ? '20 NATURAL — recupera 1 PV!' : nat === 1 ? '1 NATURAL — duas falhas' : t >= 10 ? 'SUCESSO' : 'FALHA'}</b></div>${why}`;
  }
  if (k.k === 'init') return why;
  if (k.k === 'recharge') return `<div class="tbl ${r.total >= k.need ? 'crit' : 'miss'}"><b>${r.total >= k.need ? 'RECARREGOU' : 'NÃO RECARREGOU'}</b>${esc(k.n)} (${k.need}–6)</div>`;
  return why;
}

export function dndChatClick(e) {
  const b = e.target.closest('button');
  if (!b) return false;
  const ds = b.dataset;
  const msg = (id) => S.world.chat.find((x) => x.id === id);
  if (ds.ddmg) {
    const m = msg(ds.ddmg), k = m?.meta?.dnd;
    const a = S.world.actors[k?.actor];
    if (!a) return true;
    // o cartão guarda o dano do momento do ataque; cartões antigos recalculam pela ficha
    const atk = k.dmg?.length ? { id: k.atk, n: k.n, dmg: k.dmg, vers: k.versDmg, spell: k.spell, magic: k.magic } : derive(a).attacks.find((x) => x.id === k.atk) || spellAttackFromMsg(a, k);
    if (!atk || !atk.dmg?.length) return toast('Este ataque não tem dano para rolar', 'err'), true;
    const tgt = k.to && S.world.scenes[k.scene]?.tokens[k.to];
    const auto5 = tgt && (tgt.conds || []).some((c) => R.CONDITIONS[c]?.crit5) && distFt(tokenOf(a), tgt) <= 5;
    const crit = (m.roll.nat || 0) >= (k.crit || 20) || !!auto5;
    const extra = [];
    if (ds.sneak && k.sneak) extra.push({ d: `${k.sneak}d6`, t: atk.dmg[0].t });
    const mk = a.data?.mark;
    if (mk && a.data.conc === mk.n && k.to && mk.token === k.to && k.spell?.id !== 'hex' && k.spell?.id !== 'hunter-s-mark') extra.push({ d: mk.d, t: mk.t === 'weapon' ? atk.dmg[0].t : mk.t });
    rollDamage(a, atk, { crit, to: k.to, scene: k.scene, tname: k.tname, vers: k.vers, extra, spell: k.spell });
    return true;
  }
  if (ds.dleap) {
    const k = msg(ds.dleap)?.meta?.dnd, a = S.world.actors[k?.actor], tg = myTarget();
    if (!tg || tg.token === k?.to) return toast('Mire a segunda criatura primeiro (T)', 'err'), true;
    if (a) rollDamage(a, { n: 'Green-Flame Blade (2º alvo)', dmg: [k.leap], magic: true }, { targets: [tgRef(tg)] });
    return true;
  }
  if (ds.dsmite) { smite(msg(ds.dsmite)); return true; }
  if (ds.dpsi) { b.disabled = true; psiStrike(msg(ds.dpsi)); return true; }
  if (ds.drider) { b.disabled = true; if (ds.rid === 'smite') smite(msg(ds.drider)); else runRider(msg(ds.drider), ds.rid); return true; }
  if (ds.dgraze) {
    const m = msg(ds.dgraze), k = m?.meta?.dnd;
    const a = k && tokActor(k.scene, k.to);
    if (a && canApplyTo(a)) applyDamage(a, [{ v: k.graze, t: k.gtype }], { card: m.id, tok: k.to });
    else toast('Peça ao Mestre para aplicar o Raspão', 'err');
    b.disabled = true;
    return true;
  }
  if (ds.dsave) {
    const m = msg(ds.dsave), k = m?.meta?.dnd;
    const a = tokActor(ds.sc, ds.tok);
    if (a && k?.save) rollSave(a, k.save.ab, e, { dc: k.save.dc, for: m.id, tok: ds.tok });
    return true;
  }
  if (ds.dsaveall) {
    const m = msg(ds.dsaveall), k = m?.meta?.dnd;
    const L = laterFor(m.id);
    const all = [...(k?.targets || []), ...L.extra];
    for (const t of all) { const a = tokActor(t.scene, t.token); if (a && L.saves[t.token] === undefined && (a.kind === 'dmon' || !a.owner)) rollSave(a, k.save.ab, null, { dc: k.save.dc, for: m.id, tok: t.token }); }
    return true;
  }
  if (ds.dapply) {
    const m = msg(ds.dapply), k = m?.meta?.dnd;
    const a = tokActor(ds.sc, ds.tok);
    if (!a) return toast('O alvo não está mais no mapa', 'err'), true;
    const parts = splitDamage(m);
    if (ds.heal) applyHeal(a, parts.reduce((s, p) => s + p.v, 0), { card: m.id, tok: ds.tok, temp: k.spell?.temp });
    else applyDamage(a, parts, { mult: +ds.mult, crit: k.crit, card: m.id, tok: ds.tok, magic: !!k.magic });
    b.disabled = true;
    return true;
  }
  if (ds.daddtg) {
    const m = msg(ds.daddtg);
    const sc = viewScene();
    const t = sc?.tokens[V.sel || ''];
    if (!t) return toast('Selecione um token no mapa primeiro', 'err'), true;
    // um cartão novo com o alvo extra (as mensagens do chat não mudam depois de enviadas)
    const k = m.meta.dnd;
    send('chat', { text: `Alvo adicionado a ${k.n}: ${S.world.actors[t.actor]?.name || t.name}`, meta: { dnd: { addTarget: { for: m.id, scene: sc.id, token: t.id } } } });
    return true;
  }
  if (ds.dconc) {
    const a = S.world.actors[ds.dconc];
    if (a) rollSave(a, 'con', e, { dc: +ds.dc, conc: true });
    return true;
  }
  return false;
}
function spellAttackFromMsg(a, k) {
  if (!k.spell) return null;
  const sp = get('spells', k.spell.id, k.spell.ed || a.data.ed);
  return sp ? spellAtk(a, sp, k.spell.slot) : null;
}
/** Golpe Divino (paladino 2014): gasta um espaço e rola 2d8 radiante + 1d8 por círculo acima do 1º (2014: máx. 5d8), +1d8 contra morto-vivo/corruptor. */
async function smite(m) {
  const k = m?.meta?.dnd;
  const a = S.world.actors[k?.actor];
  if (!a || !(isGM() || canControl(a))) return;
  const { cask } = await import('./cpr-ui.js');
  const D = derive(a), d = a.data;
  const opts = smiteSlots(D, d); // inclui o espaço de Pacto do bruxo multiclasse
  if (!opts.length) return toast('Sem espaços de magia para o Golpe Divino', 'err');
  const tA = k.to && tokActor(k.scene, k.to);
  const fiend = tA?.kind === 'dmon' && /undead|fiend|morto|corruptor/i.test(tA.data?.mon?.type || '');
  const r = await cask(`<h3>${I.sparkle} GOLPE DIVINO</h3><p class="hint">2d8 radiante no 1º círculo, +1d8 por círculo acima${D.ed === '2014' ? ' (máximo 5d8)' : ''}${fiend ? ' · +1d8: o alvo é morto-vivo ou corruptor' : ''}.</p><div class="slotpick">${opts.map((x, i) => `<button data-v="${x.v}" class="${i ? '' : 'primary'} ${x.pact ? 'pact' : ''}"><b>${x.pact ? `Pacto ${x.lv}º` : `${x.lv}º círculo`}</b><small>${x.left} restantes · ${x.d + (fiend ? 1 : 0)}d8</small></button>`).join('')}</div><div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
  const pick = r && opts.find((x) => x.v === r.v);
  if (!pick) return;
  if (pick.pact) setA(a, 'data.pactUsed', (+d.pactUsed || 0) + 1);
  else setA(a, `data.slotsUsed.${pick.lv}`, (+d.slotsUsed?.[pick.lv] || 0) + 1);
  const crit = (m.roll.nat || 0) >= (k.crit || 20);
  rollDamage(a, { n: 'Golpe Divino', dmg: [{ d: `${pick.d + (fiend ? 1 : 0)}d8`, t: 'radiant' }] }, { crit, to: k.to, scene: k.scene, tname: k.tname, tag: { rider: 'smite', riderFor: m.id, turn: turnKey() } });
}

/** Golpe Psíquico (Guerreiro Psíquico): gasta um Dado de Energia Psiônica e rola dado + INT de dano de energia no alvo do ataque. */
function psiStrike(m) {
  const k = m?.meta?.dnd;
  const a = S.world.actors[k?.actor];
  if (!a || !(isGM() || canControl(a))) return;
  if (S.world.chat.some((x) => x.meta?.dnd?.psiFor === m.id)) return toast('Golpe Psíquico já usado neste ataque', 'err');
  const D = derive(a);
  const r = D.res.find((x) => x.id === 'psi');
  if (!r || r.used >= r.max) return toast('Sem Dados de Energia Psiônica (recupera 1 no descanso curto, todos no longo)', 'err');
  setA(a, 'data.resUsed.psi', r.used + 1);
  const crit = (m.roll.nat || 0) >= (k.crit || 20);
  rollDamage(a, { n: 'Golpe Psíquico', dmg: [{ d: `1d${D.psiDie}${D.m.int ? sg(D.m.int) : ''}`, t: 'force' }] }, { crit, to: k.to, scene: k.scene, tname: k.tname, psiFor: m.id });
  const me = tokenOf(a);
  if (me) send('fx', { scene: k.scene || viewSceneId(), from: me.id, to: k.to || me.id, kind: 'dnd:psi' });
}

/** Golpe Psíquico a partir do HUD/ficha: no ataque mais recente deste personagem que acertou e ainda não usou. */
export function psiStrikeLast(a) { return riderLast(a, 'psi', 'Golpe Psíquico'); }
/** Golpe ao acertar a partir do HUD/ficha: aplica no ataque mais recente deste personagem que acertou. */
export function riderLast(a, rid, name) {
  const m = S.world.chat.slice(-15).reverse().find((x) => x.meta?.dnd?.k === 'atk' && x.meta.dnd.actor === a.id && (x.meta.dnd.riders?.some((r) => r.id === rid) || (rid === 'psi' && x.meta.dnd.psi)) && x.roll);
  if (!m) return toast(`Ataque primeiro: ${name} vem depois de acertar`, 'err');
  const k = m.meta.dnd, nat = m.roll.nat || 0;
  if (!(nat >= (k.crit || 20) || (nat !== 1 && (k.ac == null || m.roll.total >= k.ac)))) return toast('O último ataque errou', 'err');
  if (rid === 'smite') smite(m);
  else if (k.riders) runRider(m, rid);
  else psiStrike(m);
}

/** Registra resultados que chegam pelo chat (iniciativa, testes contra a morte, recarga, concentração). */
function onChat(m) {
  const k = m.meta?.dnd;
  if (!isDND() || !k) return;
  // atualiza os cartões já desenhados (salvaguarda feita / dano aplicado / alvo extra)
  if ((k.k === 'save' && k.for) || k.applied || k.addTarget) setTimeout(() => refreshCard(k.for || k.applied || k.addTarget?.for), 0);
  if (!m.roll || m.user !== S.me?.id) return;
  const a = S.world.actors[k.actor];
  if (k.k === 'death' && a) {
    const d = a.data, t = m.roll.total, nat = m.roll.nat || t;
    let s = +d.death?.s || 0, f = +d.death?.f || 0;
    if (nat === 20) { applyHeal(a, 1); return; }
    if (nat === 1) f += 2; else if (t >= 10) s++; else f++;
    setA(a, 'data.death', { s: Math.min(3, s), f: Math.min(3, f) });
    if (s >= 3) { say(a, `${a.name} está estável (3 sucessos).`); setA(a, 'data.death', { s: 0, f: 0, stable: true }); }
    if (f >= 3) { say(a, `${a.name} morreu.`); const tk = tokenOf(a); if (tk) send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: [...new Set([...(tk.conds || []), 'dead'])] } }); }
  }
  if (k.k === 'save' && k.conc && a) {
    if (!saveOk(m)) { say(a, `${a.name} perde a Concentração em ${a.data.conc || 'magia'}.`); setA(a, 'data.conc', ''); dropConc(a); }
    else say(a, `${a.name} mantém a Concentração.`);
  }
  if (k.k === 'recharge' && a && m.roll.total >= k.need) setA(a, `data.spent.${k.key}`, false);
}
function refreshCard(id) {
  const m = S.world.chat.find((x) => x.id === id);
  if (!m) return;
  const el = $(`#chatlog [data-msg="${id}"] .dndx`);
  if (el) { try { el.innerHTML = dndMsgExtra(m); } catch (e) { console.error('Cartão ilegível', m, e); } }
}

// ================================================================ HUD de ações do token
// Barra no rodapé com o retrato, PV, CA e categorias (Ataques, Magias, Recursos, Testes…). Cada categoria
// abre uma lista acima da barra; clicar numa linha rola/usa. O modo (normal/vantagem/desvantagem) vale para tudo.
const HUD = { cat: null, mode: '', all: false };
const fakeEv = (ev) => ({ shiftKey: HUD.mode === 'adv' || !!ev?.shiftKey, ctrlKey: HUD.mode === 'dis' || !!ev?.ctrlKey });
const ACT_IC = { action: 'A', bonus: 'B', reaction: 'R', free: '', long: '⧗' };
const hpCls = (cur, max) => (cur <= 0 ? 'down' : cur <= max / 4 ? 'crit' : cur <= max / 2 ? 'hurt' : 'ok');

export function dndHudHTML(t, a) {
  const ctl = isGM() || canControl(a);
  const D = a && isDNDActor(a) ? derive(a) : null;
  const d = a?.data;
  const show = !!D && (isGM() || !!a.owner);
  const cats = [];
  if (D && ctl) {
    cats.push(['atk', a.kind === 'dmon' ? 'Ações' : 'Ataques', 'sword']);
    if (a.kind === 'dchar' ? (d.spells || []).length : monSpellcasting(a).list.length) cats.push(['spell', 'Magias', 'sparkle']);
    if (a.kind === 'dchar' && classActions(a, D).length) cats.push(['feat', 'Recursos', 'star']);
    cats.push(['chk', 'Testes', 'd20'], ['save', 'Salvaguardas', 'shield']);
    if (a.kind === 'dchar' && usableItems(a).length) cats.push(['item', 'Itens', 'bag']);
  }
  cats.push(['cond', 'Condições', 'aura']);
  if (D && ctl) cats.push(['turn', 'Turno', 'hourglass']);
  cats.push(['more', 'Mais', 'dots']);
  if (HUD.cat && !cats.some(([k]) => k === HUD.cat)) HUD.cat = null;
  const cur = +d?.hp?.cur || 0, max = D?.hpMax || +d?.hp?.max || 1, tmp = +d?.hp?.temp || 0;
  const art = a?.img || t.img || '';
  const sub = !a ? '' : a.kind === 'dmon' ? `ND ${esc(d.mon?.cr || '?')} · ${esc(R.SIZE_PT[d.mon?.size] || '')} ${esc(d.mon?.type || '')}` : `Nível ${D?.lvl || 1} · ${esc((d.classes || []).map((c) => R.CLASS_PT[c.cls] || c.cls).join(' / ') || 'sem classe')}`;
  const conds = (t.conds || []).filter((c) => R.CONDITIONS[c]);
  return `<div class="dhud">
    <div class="dhud-top">
      <div class="dhud-por" style="${art ? `background-image:url('${esc(art)}')` : ''};border-color:${esc(t.color || '#c9a227')}">${art ? '' : esc((a?.name || t.name || '?').slice(0, 1))}</div>
      <div class="dhud-name"><b>${esc(a?.name || t.name)}</b><small>${sub}</small>${conds.length ? `<div class="dhud-conds">${conds.map((c) => `<i title="${esc(R.CONDITIONS[c].n)}">${R.CONDITIONS[c].i}</i>`).join('')}</div>` : ''}</div>
      ${show ? `<div class="dhud-hp ${hpCls(cur, max)}"><div class="hpbar"><i class="fill" style="width:${Math.max(0, Math.min(100, (cur / max) * 100))}%"></i>${tmp ? `<i class="tmp" style="width:${Math.min(100, (tmp / max) * 100)}%"></i>` : ''}<span>${cur}<small>/${max}</small>${tmp ? `<em>+${tmp}</em>` : ''}</span></div>
          ${ctl ? `<div class="hpq-row"><button data-dhp="-1" title="Dano (valor do campo, ou 1)">−</button><input type="number" class="hpq" placeholder="±" title="Digite e Enter: negativo = dano, positivo = cura"><button data-dhp="1" title="Cura (valor do campo, ou 1)">+</button></div>` : ''}</div>
        <div class="dhud-vit"><span title="Classe de Armadura">${I.shield}<b>${D.ac}</b></span><span title="Deslocamento">${I.boot}<b>${D.speed}</b></span><span title="Iniciativa">${I.bolt}<b>${sg(D.init)}</b></span></div>
        ${d.conc ? `<button class="dhud-conc" data-hconcend="1" title="Concentrando — clique para encerrar">${I.aura}<span>${esc(d.conc)}</span>${I.x}</button>` : ''}` : ''}
    </div>
    ${show && E.effectsOf(d).length ? `<div class="efxrow">${efxChips(a, ctl)}</div>` : ''}
    <div class="dhud-cats">${cats.map(([k, n, ic]) => `<button data-hcat="${k}" class="${HUD.cat === k ? 'on' : ''}">${I[ic]}<span>${n}</span></button>`).join('')}</div>
    ${HUD.cat ? `<div class="dhud-pop" data-cat="${HUD.cat}">${hudPop(HUD.cat, t, a, D, ctl)}</div>` : ''}
  </div>`;
}
const modeBar = () => `<div class="hmode"><span>Rolar com</span>${[['', 'Normal'], ['adv', 'Vantagem'], ['dis', 'Desvantagem']].map(([k, n]) => `<button data-hmode="${k}" class="${HUD.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
const hrow = (attrs, ic, name, sub, right, extra = '') => `<div class="hrow"><button class="hmain" ${attrs}>${ic ? `<span class="hic">${ic}</span>` : ''}<span class="htx"><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span>${right ? `<span class="hrt">${right}</span>` : ''}</button>${extra}</div>`;
function usableItems(a) { return (a.data.items || []).map((it, i) => ({ it, i })).filter(({ it }) => it.heal || it.consumable || it.charges != null); }

function hudPop(cat, t, a, D, ctl) {
  const d = a?.data;
  if (cat === 'atk' && D) {
    if (a.kind === 'dmon') {
      const mo = d.mon || {};
      const by = Object.fromEntries(D.attacks.map((x) => [`${x.sec}:${x.i}`, x]));
      const SEC = [['actions', 'Ações'], ['bonus', 'Ações Bônus'], ['reactions', 'Reações'], ['legendary', 'Ações Lendárias']];
      return modeBar() + SEC.filter(([k]) => (mo[k] || []).length).map(([k, n]) => `<h6>${n}${k === 'legendary' && mo.legUses ? ` <span class="hpips">${Array.from({ length: mo.legUses }, (_, i) => `<i class="${i < (+d.legUsed || 0) ? 'used' : ''}"></i>`).join('')}</span>` : ''}</h6>${mo[k].map((x, i) => {
        const at = by[`${k}:${i}`];
        const spent = at?.recharge && d.spent?.[`${k}_${i}`];
        const right = at ? `${at.bonus != null && at.kind !== 'save' ? `<em>${sg(at.bonus)}</em>` : ''}${at.save ? `<em>${R.ABS[at.save.ab]} ${at.save.dc}</em>` : ''}${at.dmg.length ? `<small>${esc(at.dmg.map((p) => p.d).join('+'))}</small>` : ''}` : '';
        return hrow(at ? `data-hatk="${esc(at.id)}" ${spent ? 'disabled' : ''}` : `data-hmtxt="${k}:${i}"`, at ? (at.bonus != null ? I.sword : I.sparkle) : I.scroll, esc(x.n), at?.recharge ? (spent ? `gasta — recarga ${at.recharge}–6` : `recarga ${at.recharge}–6`) : '', right, at?.dmg.length ? `<button class="hside" data-hdmg="${esc(at.id)}" title="Só o dano">${I.d20}</button>` : '');
      }).join('')}`).join('') || '<p class="hint">Sem ações.</p>';
    }
    const kindIc = (x) => (x.id === 'unarmed' ? I.fist : x.kind === 'ranged' ? I.bow : I.sword);
    const spellAtks = spellRows(a, D).filter((r) => !r.locked && r.lvl === 0 && (r.sp.atk || r.sp.save || r.sp.dmg?.length));
    return modeBar() + `<h6>Armas</h6>${D.attacks.map((x) => hrow(`data-hatk="${esc(x.id)}"`, kindIc(x), esc(x.n), `${esc(x.range || '')}${x.mastery ? ` · ${esc(x.mastery)}` : ''}${x.prof === false ? ' · sem proficiência' : ''}`, `${x.save ? `<em>${R.ABS[x.save.ab]} ${x.save.dc}</em>` : `<em>${sg(x.bonus)}</em>`}<small>${esc(x.dmg.map((p) => p.d).join('+'))}</small>`, `<button class="hside" data-hdmg="${esc(x.id)}" title="Só o dano">${I.d20}</button>`)).join('')}
      ${spellAtks.length ? `<h6>Truques de ataque</h6>${spellAtks.map((r) => { const s = spellSummary(a, r.sp, r.e); return hrow(`data-hcast="${r.i}"`, I.sparkle, esc(r.sp.name), esc(R.ACT_PT[r.sp.act] || ''), `<em>${esc(s.hit)}</em><small>${esc(s.dm)}</small>`); }).join('')}` : ''}
      <p class="hint">Mire o alvo (T ou clique direito) antes: o resultado compara com a CA. Shift = vantagem, Ctrl = desvantagem.</p>`;
  }
  if (cat === 'spell' && D) {
    if (a.kind === 'dmon') {
      const ms = monSpellcasting(a);
      const by = {};
      for (const x of ms.list) (by[x.freq] ||= []).push(x);
      return modeBar() + `<div class="hcast">CD <b>${ms.dc || '—'}</b> · ataque <b>${sg(ms.atk)}</b> · ${R.ABN[ms.ab] || ''}</div>` + Object.entries(by).map(([f, xs]) => `<h6>${esc(f)}</h6>${xs.map((x) => { const s = spellSummary(a, x.sp, null, x.slot); return hrow(`data-hmcast="${esc(x.sp.id + '|' + x.sp.ed + '|' + x.slot)}" data-tip-spell="${esc(x.sp.id + '|' + x.sp.ed)}"`, `<i class="sdot sch-${esc(x.sp.school)}"></i>`, esc(x.sp.name), `${LV(x.sp.lvl)}${x.slot > x.sp.lvl ? ` (no ${x.slot}º)` : ''}${x.sp.conc ? ' · C' : ''}`, `<em>${esc(s.hit)}</em><small>${esc(s.dm)}</small>`, `<button class="hside" data-hspinfo="${esc(x.sp.id + '|' + x.sp.ed)}" title="Descrição">${I.info}</button>`); }).join('')}`).join('');
    }
    const rows = spellRows(a, D).filter((r) => !r.locked && (HUD.all || r.prep));
    const by = {};
    for (const r of rows) (by[r.lvl] ||= []).push(r);
    const slotPips = (lv) => { const n = D.slots[lv - 1] || 0; const u = +d.slotsUsed?.[lv] || 0; return n ? `<span class="hpips" title="${n - u}/${n} espaços">${Array.from({ length: n }, (_, k) => `<i class="${k < u ? 'used' : ''}"></i>`).join('')}</span>` : ''; };
    const pact = D.pact ? `<span class="hpips pact" title="Pacto ${D.pact.lv}º">${Array.from({ length: D.pact.n }, (_, k) => `<i class="${k < (+d.pactUsed || 0) ? 'used' : ''}"></i>`).join('')}</span>` : '';
    const cast = D.casting.map((c) => `${R.CLASS_PT[c.cls] || c.cls || "Conjuração"}: CD <b>${c.dc}</b> · ataque <b>${sg(c.atk)}</b>`).join(' · ');
    return modeBar() + `<div class="hcast">${cast || 'Magias de talento/espécie'}${D.pact ? ` · Pacto ${pact}` : ''}<button data-hall="1" class="hall ${HUD.all ? 'on' : ''}">${HUD.all ? 'mostrando todas' : 'só preparadas'}</button></div>`
      + (Object.entries(by).sort((x, y) => x[0] - y[0]).map(([lv, rs]) => `<h6>${+lv ? `${lv}º círculo` : 'Truques'} ${+lv ? slotPips(+lv) : ''}</h6>${rs.sort((x, y) => x.sp.name.localeCompare(y.sp.name)).map((r) => {
        const s = spellSummary(a, r.sp, r.e);
        const tags = [R.ACT_PT[r.sp.act] || '', r.sp.conc ? 'C' : '', r.sp.ritual ? 'R' : '', r.free ? `grátis ${r.free.max - r.free.used}/${r.free.max}` : '', !r.prep ? 'não preparada' : ''].filter(Boolean).join(' · ');
        return hrow(`data-hcast="${r.i}" data-tip-spell="${esc(r.sp.id + '|' + (r.sp.ed || ''))}"`, `<i class="sdot sch-${esc(r.sp.school || '')}"></i>`, esc(r.sp.name), esc(tags), `<em>${esc(s.hit)}</em><small>${esc(s.dm)}</small>`, `<button class="hside" data-hspinfo="${esc(r.sp.id + '|' + (r.sp.ed || ''))}" title="Descrição">${I.info}</button>`);
      }).join('')}`).join('') || '<p class="hint">Nenhuma magia preparada. Marque as preparadas na ficha (aba Magias).</p>');
  }
  if (cat === 'feat' && D) {
    // agrupadas pelo tipo de ação, como na ficha
    const L = classActions(a, D);
    const row = (x) => hrow(`data-hfeat="${esc(x.id)}" ${(x.res && x.res.used >= x.res.max && x.id !== 'sorcery') || x.noCost ? 'disabled' : ''}`, I[x.ic] || I.star, esc(x.n), esc(x.sub || ''), x.res ? `<span class="hpips">${x.res.max <= 12 ? Array.from({ length: x.res.max }, (_, k) => `<i class="${k < x.res.used ? 'used' : ''}"></i>`).join('') : ''}</span><small>${x.res.max - x.res.used}/${x.res.max}</small>` : '');
    return [['action', 'Ação'], ['bonus', 'Ação Bônus'], ['reaction', 'Reação'], ['free', 'Sem ação / especial']].map(([k, h]) => { const g = L.filter((x) => (x.act in { action: 1, bonus: 1, reaction: 1 } ? x.act : 'free') === k); return g.length ? `<h6>${h}</h6>${g.map(row).join('')}` : ''; }).join('')
      + '<p class="hint">Recursos voltam nos descansos (aba Turno ou botões da ficha).</p>';
  }
  if (cat === 'chk' && D) {
    const sk = Object.entries(R.SKILLS).sort((x, y) => x[1][0].localeCompare(y[1][0], 'pt'));
    return modeBar() + `<h6>Atributos</h6><div class="hgrid">${AB.map((k) => `<button data-hchk="${k}"><span>${R.ABN[k]}</span><b>${sg(D.m[k] + (a.kind === 'dchar' && D.jack ? Math.floor(D.pb / 2) : 0))}</b></button>`).join('')}</div>
      <h6>Perícias</h6><div class="hgrid sk">${sk.map(([k, [n, ab]]) => `<button data-hskill="${k}" class="p${D.skills[k].p}"><span>${esc(n)} <small>${R.ABS[ab]}</small></span><b>${sg(D.skills[k].b)}</b></button>`).join('')}</div>
      <div class="hgrid"><button data-dinit="1"><span>${I.bolt} Iniciativa</span><b>${sg(D.init)}</b></button></div>`;
  }
  if (cat === 'save' && D) {
    return modeBar() + `<div class="hgrid">${AB.map((k) => `<button data-hsave="${k}" class="${D.saves[k].prof ? 'p1' : ''}"><span>${R.ABN[k]}</span><b>${sg(D.saves[k].b)}</b></button>`).join('')}</div>
      ${a.kind === 'dchar' && +d.hp?.cur === 0 ? `<h6>Testes contra a morte</h6><div class="hdeath">Sucessos ${[0, 1, 2].map((i) => `<i class="s ${(d.death?.s || 0) > i ? 'on' : ''}"></i>`).join('')} · Falhas ${[0, 1, 2].map((i) => `<i class="f ${(d.death?.f || 0) > i ? 'on' : ''}"></i>`).join('')}<button data-ddeath="1" class="primary">${I.skull} Rolar</button></div>` : ''}
      ${d.conc ? `<h6>Concentração</h6><div class="hgrid"><button data-hconc="1"><span>${I.aura} Manter ${esc(d.conc)}</span><b>${sg(D.saves.con.b)}</b></button></div>` : ''}`;
  }
  if (cat === 'item' && a?.kind === 'dchar') {
    return usableItems(a).map(({ it, i }) => hrow(`data-hitem="${i}"`, it.heal ? I.potion : I.bag, esc(it.name), [it.heal ? `cura ${esc(it.heal)}` : '', it.charges != null ? `cargas ${it.charges}${it.maxCharges ? `/${it.maxCharges}` : ''}` : ''].filter(Boolean).join(' · '), `<small>×${+it.qty || 1}</small>`)).join('') || '<p class="hint">Sem itens usáveis.</p>';
  }
  if (cat === 'cond') {
    const C = Object.entries(R.CONDITIONS).filter(([k]) => k !== 'bloodied');
    return `<div class="hconds2">${C.map(([k, x]) => `<button data-dcond="${k}" class="${t.conds?.includes(k) ? 'on' : ''}" title="${esc(x.d)}" ${ctl ? '' : 'disabled'}><i>${x.i}</i><span>${esc(x.n)}</span></button>`).join('')}</div>
      ${a?.kind === 'dchar' && ctl ? `<h6>Exaustão</h6><div class="hexh">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<button data-hexh="${n}" class="${(+d.exhaustion || 0) === n ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}`;
  }
  if (cat === 'turn' && D) {
    const cb = S.world.combat;
    const inCb = cb.active && cb.list.some((c) => c.token === t.id);
    const ent = cb.active && cb.list.find((c) => c.token === t.id);
    const onTurn = !!ent && cb.cur === ent.id;
    return `${onTurn ? `<div class="hgrid"><button data-hendturn="1" class="hend"><span>${I.check} Encerrar o turno</span><b>rodada ${cb.round || 1}</b></button></div>` : ''}<h6>Ações deste turno</h6><div class="hturn">${[['a', 'Ação'], ['b', 'Ação Bônus'], ['r', 'Reação']].map(([c, n]) => `<button data-dturn="${c}" class="${t.acts?.includes(c) ? 'used' : ''}">${n}<small>${t.acts?.includes(c) ? 'usada' : 'disponível'}</small></button>`).join('')}</div>
      <div class="hgrid"><button data-dinit="1"><span>${I.bolt} Rolar iniciativa</span><b>${sg(D.init)}</b></button>${inCb ? '' : isGM() ? '<button data-cmd="combat"><span>+ Entrar no combate</span><b></b></button>' : ''}</div>
      ${a.kind === 'dchar' ? `<h6>Descanso</h6><div class="hgrid"><button data-hrest="short"><span>${I.campfire} Descanso curto</span><b></b></button><button data-hrest="long"><span>${I.moon} Descanso longo</span><b></b></button></div>` : `<h6>Monstro</h6><div class="hgrid"><button data-hrest="mon"><span>${I.moon} Restaurar (PV, recargas, lendárias)</span><b></b></button></div>`}`;
  }
  if (cat === 'more') {
    return `<div class="hgrid">${a ? `<button data-cmd="sheet"><span>${I.scroll} Abrir ficha</span><b></b></button>` : ''}<button data-cmd="target" class="${V.target === t.id ? 'on' : ''}"><span>${I.target} ${V.target === t.id ? 'Mirado (tirar)' : 'Mirar neste token'}</span><b></b></button>
      ${isGM() ? `<button data-cmd="hide"><span>${I.eye} ${t.hidden ? 'Revelar aos jogadores' : 'Ocultar dos jogadores'}</span><b></b></button><button data-cmd="combat"><span>${I.sword} + Combate</span><b></b></button>` : ''}
      ${ctl ? `<button data-cmd="del" class="danger"><span>${I.x} Remover do mapa</span><b></b></button>` : ''}</div>
      ${isGM() ? `<div class="row hmore"><label class="fld"><span>TAMANHO</span><select data-cmd="size">${[[0.5, 'Miúdo'], [1, 'Pequeno/Médio'], [2, 'Grande'], [3, 'Enorme'], [4, 'Imenso']].map(([s, n]) => `<option value="${s}" ${+t.size === s ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="fld"><span>COR</span><input type="color" data-cmd="color" value="${/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#c9a227'}"></label></div>` : ''}`;
  }
  return '';
}
function redrawHud(t, a) {
  const el = document.getElementById('hud');
  if (el && t) el.innerHTML = dndHudHTML(t, a);
}
export function dndHudClick(e, t, a) {
  const b = e.target.closest('button');
  if (!b) return false;
  const ds = b.dataset;
  const sid = viewSceneId();
  if (ds.hcat) { HUD.cat = HUD.cat === ds.hcat ? null : ds.hcat; redrawHud(t, a); return true; }
  if (ds.hmode != null) { HUD.mode = ds.hmode; redrawHud(t, a); return true; }
  if (ds.hall) { HUD.all = !HUD.all; redrawHud(t, a); return true; }
  if (ds.dcond) {
    if (!(isGM() || canControl(a))) return true;
    const has = t.conds?.includes(ds.dcond);
    // imunidade a condição do monstro (Shift força, para efeitos que ignoram a imunidade)
    if (!has && !e.shiftKey && a?.kind === 'dmon' && (a.data?.mon?.cimm || []).includes(ds.dcond)) return toast(`${a.name} é imune a ${R.CONDITIONS[ds.dcond]?.n || ds.dcond} (Shift + clique aplica mesmo assim)`, 'err'), true;
    send('token.update', { scene: sid, id: t.id, patch: { conds: has ? t.conds.filter((x) => x !== ds.dcond) : [...(t.conds || []), ds.dcond] } });
    if (ds.dcond === 'concentrating' && has && a?.data?.conc) setA(a, 'data.conc', '');
    if (has) dropCondEffects(a, ds.dcond);
    return true;
  }
  if (!a) return false;
  const ev = fakeEv(e);
  if (ds.dhp) {
    const inp = b.parentElement.querySelector('.hpq');
    const v = Math.abs(parseInt(inp?.value, 10) || 1);
    if (+ds.dhp < 0) applyDamage(a, [{ v }]); else applyHeal(a, v);
    if (inp) inp.value = '';
    return true;
  }
  if (ds.efxdel) { removeEffects(a, [ds.efxdel], 'acabou'); return true; }
  if (ds.hconcend) { endConc(a); return true; }
  if (ds.dturn) { const acts = new Set(t.acts || []); acts.has(ds.dturn) ? acts.delete(ds.dturn) : acts.add(ds.dturn); send('token.update', { scene: sid, id: t.id, patch: { acts: [...acts] } }); return true; }
  if (ds.dinit) { const cb = S.world.combat; const c = cb.active && cb.list.find((x) => x.token === t.id); rollInit(a, ev, c?.id); return true; }
  if (ds.hendturn) { send('combat.turn', { from: S.world.combat.cur }); return true; }
  if (ds.ddeath) { rollDeath(a); return true; }
  if (ds.hchk) { rollCheck(a, ds.hchk, ev); return true; }
  if (ds.hskill) { rollSkill(a, ds.hskill, ev); return true; }
  if (ds.hsave) { rollSave(a, ds.hsave, ev); return true; }
  if (ds.hconc) { rollSave(a, 'con', ev, { dc: 10, conc: true }); return true; }
  if (ds.hexh != null) { setA(a, 'data.exhaustion', +ds.hexh); return true; }
  if (ds.hatk) { const atk = derive(a).attacks.find((x) => x.id === ds.hatk); if (atk) useAttack(a, atk, ev); return true; }
  if (ds.hdmg) { const atk = derive(a).attacks.find((x) => x.id === ds.hdmg); if (atk) rollDamage(a, atk, {}); return true; }
  if (ds.hmtxt) { const [sec, i] = ds.hmtxt.split(':'); const x = a.data.mon?.[sec]?.[+i]; if (x) send('chat', { actor: a.name, img: imgOf(a), text: `${x.n}. ${String(x.t || '').slice(0, 1500)}` }); return true; }
  if (ds.hcast != null) { const e2 = a.data.spells?.[+ds.hcast]; if (e2) castSpell(a, e2, ev); return true; }
  if (ds.hmcast) { const [id, ed2, slot] = ds.hmcast.split('|'); castSpell(a, { id, ed: ed2 }, ev, { slot: +slot || undefined }); return true; }
  if (ds.hspinfo) { const [id, ed2] = ds.hspinfo.split('|'); const sp = get('spells', id, ed2 || undefined); if (sp) showSpell(sp); return true; }
  if (ds.hfeat) { import('./dnd-sheet.js').then((s) => s.doClassAction(a, ds.hfeat, ev)); return true; }
  if (ds.hitem != null) { import('./dnd-sheet.js').then((s) => s.useItem(a, +ds.hitem)); return true; }
  if (ds.hrest) { import('./dnd-sheet.js').then((s) => s.doRest(a, ds.hrest)); return true; }
  return false;
}
export function dndHudKey(e, t, a) {
  if (e.key === 'Escape' && HUD.cat && !e.target.matches?.('input, textarea')) { HUD.cat = null; redrawHud(t, a); return true; }
  if (!e.target.classList?.contains('hpq') || e.key !== 'Enter') return false;
  const v = parseInt(e.target.value, 10);
  if (!v) return true;
  if (v < 0) applyDamage(a, [{ v: -v }]); else applyHeal(a, v);
  e.target.value = '';
  return true;
}
/** Usa uma ação: ataque (rola contra a CA), salvaguarda/área (rola o dano e abre o cartão) ou só descreve. */
export function useAttack(a, atk, ev, o = {}) {
  if (a.kind === 'dmon' && (atk.recharge || atk.perDay)) {
    const key = `${atk.sec}_${atk.i}`;
    if (atk.recharge && a.data.spent?.[key]) return toast(`${atk.n} ainda não recarregou (role ${atk.recharge}–6 no início do turno)`, 'err');
    if (atk.perDay) { const used = +a.data.used?.[key] || 0; if (used >= atk.perDay) return toast(`${atk.n}: usos do dia esgotados`, 'err'); setA(a, `data.used.${key}`, used + 1); }
    if (atk.recharge) setA(a, `data.spent.${key}`, true);
  }
  if (atk.bonus != null && atk.kind !== 'save') return rollAttack(a, atk, ev, o);
  if (atk.area && !o.noArea) return import('./dnd-sheet.js').then((s) => s.placeArea(a, atk, ev));
  const tg = o.targets || (myTarget() ? [tgRef(myTarget())] : []);
  if (atk.dmg?.length) return rollDamage(a, atk, { targets: tg, save: atk.save, heal: atk.heal, spell: atk.spell });
  if (atk.save) return saveCard(a, atk, tg);
  return send('chat', { actor: a.name, img: imgOf(a), text: `${atk.n}${atk.text ? ': ' + atk.text.slice(0, 600) : ''}` });
}

// ================================================================ dicas flutuantes (magias)
function initTips() {
  let tip = null, timer = 0, cur = null;
  const hide = () => { clearTimeout(timer); cur = null; tip?.classList.remove('show'); };
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest?.('[data-tip-spell]');
    if (el === cur) return;
    hide();
    if (!el || !DD.ready) return;
    cur = el;
    timer = setTimeout(() => {
      const [id, ed] = el.dataset.tipSpell.split('|');
      const sp = get('spells', id, ed || undefined);
      if (!sp) return;
      tip ||= Object.assign(document.createElement('div'), { id: 'dtip' });
      if (!tip.isConnected) document.body.append(tip);
      const txt = String(sp.text || '').replace(/\s+/g, ' ');
      tip.innerHTML = `<div class="spcard sch-${esc(sp.school || '')}"><div class="sph"><span class="sci">${SCHOOL_ICON[sp.school] || '✦'}</span><div><b>${esc(sp.name)}</b><small>${LV(sp.lvl)} · ${esc(R.SCHOOL_PT[sp.school] || '')}</small></div></div>
        <div class="spline"><span>${I.hourglass}${esc(ptTime(sp.time))}</span><span>${I.target}${esc(ptRange(sp.range))}</span><span>${I.moon}${sp.conc ? 'Conc., ' : ''}${esc(ptDur(sp.dur))}</span></div>${spellTags(sp)}<p>${esc(txt.slice(0, 420))}${txt.length > 420 ? '…' : ''}</p></div>`;
      const r = el.getBoundingClientRect();
      tip.classList.add('show');
      const w = tip.offsetWidth, h = tip.offsetHeight;
      let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8;
      if (y < 8) y = r.bottom + 8;
      x = Math.max(8, Math.min(innerWidth - w - 8, x));
      tip.style.left = `${x}px`;
      tip.style.top = `${Math.min(innerHeight - h - 8, y)}px`;
    }, 380);
  });
  document.addEventListener('mousedown', hide, true);
  document.addEventListener('wheel', hide, { passive: true, capture: true });
}

// ================================================================ combate
// Ordem: iniciativa (maior primeiro), empate pela DES, depois pela ordem de entrada — a mesma do servidor.
// A vez fica em combat.cur (id da entrada) e é passada pelo servidor (combat.turn): o Mestre avança, volta ou
// escolhe quem age; o jogador encerra o próprio turno. A iniciativa é gravada por quem rolou (combat.init).
export function dndOrder(cb = S.world.combat) {
  return (cb.list || []).map((c) => { const t = S.world.scenes[c.scene]?.tokens[c.token]; return { c, t, a: t && S.world.actors[t.actor] }; })
    .filter((r) => r.t)
    .sort((x, y) => (y.c.init ?? -99) - (x.c.init ?? -99) || (y.c.dex ?? 0) - (x.c.dex ?? 0) || String(x.c.id).localeCompare(String(y.c.id)));
}
/** Posição de quem está na vez (-1: ainda não começou, ou a vez é de um combatente oculto para este jogador). */
const curIndex = (rows, cb) => (cb.cur ? rows.findIndex((r) => r.c.id === cb.cur) : -1);
const isDead = (r) => !!r.t?.conds?.includes('dead');
/** Próximo na ordem (pula os mortos). */
function nextIndex(rows, i) {
  for (let k = 1; k <= rows.length; k++) { const j = (i + k + rows.length) % rows.length; if (!isDead(rows[j])) return j; }
  return -1;
}
const mineRow = (r) => !!r.a && r.a.owner === S.me?.id;
const combName = (r) => r.a?.name || r.t?.name || '?';
/** Retrato pequeno do combatente (imagem do ator/token ou a inicial na cor do token). */
const combPor = (r, cls = 'dcb-por') => { const img = r.a?.img || r.t?.img || ''; return `<i class="${cls}" style="${img ? `background-image:url('${esc(img)}');` : ''}border-color:${esc(r.t?.color || '#c9a227')}">${img ? '' : esc(combName(r).slice(0, 1).toUpperCase())}</i>`; };
/** Estado de saúde visível a todos (os números só para o Mestre e o dono). */
function healthWord(r, D) {
  if (isDead(r)) return 'morto';
  const cur = +r.a?.data?.hp?.cur || 0, max = D?.hpMax || +r.a?.data?.hp?.max || 0;
  if (!max) return '';
  if (cur <= 0) return 'caído';
  if (cur <= max / 4) return 'quase morto';
  if (cur <= max / 2) return 'sangrando';
  if (cur < max) return 'ferido';
  return 'ileso';
}

export function dndCombatHTML() {
  const cb = S.world.combat;
  const rows = dndOrder(cb);
  const ci = curIndex(rows, cb);
  const cur = ci >= 0 ? rows[ci] : null;
  const started = !!cb.cur;
  const ni = started && rows.length ? nextIndex(rows, ci) : -1;
  const noInit = rows.filter((r) => r.c.init == null);
  const myNoInit = noInit.filter(mineRow);
  const myTurn = !!cur && !isGM() && canControl(cur.a);
  const gm = isGM();
  const status = !cb.active ? '<small>COMBATE</small><b>nenhum</b>'
    : cur ? `<small>VEZ DE</small><b>${esc(combName(cur))}</b>`
    : started ? '<small>VEZ DE</small><b>um combatente oculto</b>'
    : `<small>${noInit.length ? 'FALTAM INICIATIVAS' : 'TUDO PRONTO'}</small><b>${noInit.length ? `${noInit.length} sem iniciativa` : 'clique em Começar'}</b>`;
  const gmBtns = gm ? (cb.active ? `<div class="dcb-btns">
      <button data-dn="rollnpc" title="Rola a iniciativa dos monstros e NPCs que ainda não têm">${I.bolt}<span>Monstros</span></button>
      <button data-dn="rollall" title="Rola a iniciativa de todos que ainda não têm (inclusive os personagens)">${I.d20}<span>Todos</span></button>
      <button data-dn="prev" ${started ? '' : 'disabled'} title="Volta para o turno anterior">◀</button>
      <button data-dn="next" class="primary dcb-go" title="${started ? 'Passa para o próximo na ordem' : 'Começa pelo primeiro na ordem de iniciativa'}">${started ? 'Próximo turno ▶' : '▶ Começar'}</button>
      <button data-cmd="all" title="Coloca no combate todos os tokens da cena">${I.plus}<span>Cena</span></button>
      <button data-cmd="end" class="danger" title="Encerra o combate e limpa a ordem">${I.x}<span>Encerrar</span></button></div>`
    : `<div class="dcb-btns"><button data-cmd="all" class="primary">${I.sword}<span>Iniciar combate com todos da cena</span></button></div>`) : '';
  const pBtns = !gm && cb.active ? `<div class="dcb-btns">${myNoInit.length ? `<button data-dn="mine" class="primary">${I.d20}<span>Rolar minha iniciativa</span></button>` : ''}${myTurn ? `<button data-dn="endturn" class="primary dcb-go">${I.check}<span>Encerrar meu turno</span></button>` : ''}</div>` : '';
  const list = cb.active ? rows.map((r, i) => {
    const { c, t, a } = r;
    const ctl = gm || canControl(a);
    const D = a && isDNDActor(a) ? derive(a) : null;
    const show = !!D && (gm || !!a.owner);
    const acts = t.acts || [];
    const hpCur = +a?.data?.hp?.cur || 0, hpMax = D?.hpMax || 1;
    const leg = a?.kind === 'dmon' && a.data.mon?.legUses ? `<em class="leg" title="Ações lendárias restantes">${'◆'.repeat(Math.max(0, a.data.mon.legUses - (+a.data.legUsed || 0)))}${'◇'.repeat(Math.min(a.data.mon.legUses, +a.data.legUsed || 0))}</em>` : '';
    const conds = (t.conds || []).filter((x) => R.CONDITIONS[x] && x !== 'bloodied').map((x) => `<i title="${esc(R.CONDITIONS[x].n)}">${R.CONDITIONS[x].i}</i>`).join('');
    const word = healthWord(r, D);
    return `<div class="dcb-row ${i === ci ? 'cur' : ''} ${i === ni && i !== ci ? 'next' : ''} ${c.acted ? 'acted' : ''} ${isDead(r) ? 'dead' : ''} ${a?.kind === 'dmon' ? 'foe' : 'pc'} ${t.hidden ? 'hid' : ''}" data-token="${t.id}">
      <div class="dcb-ini">${gm ? `<input type="number" data-ini="${c.id}" value="${c.init ?? ''}" placeholder="—" title="Iniciativa (o Mestre pode editar)">` : `<b>${c.init ?? '—'}</b>`}
        ${ctl && D ? `<button class="dcb-roll" data-dini="${c.id}" title="Rolar iniciativa (${sg(D.init)})">${I.d20}</button>` : ''}</div>
      ${combPor(r)}
      <div class="dcb-main"><div class="dcb-name"><b>${esc(combName(r))}</b>${i === ci ? '<em class="tag-cur">NA VEZ</em>' : i === ni ? '<em class="tag-next">PRÓXIMO</em>' : ''}${t.hidden ? '<em class="tag-hid" title="Oculto para os jogadores">oculto</em>' : ''}${leg}</div>
        ${show ? `<div class="dcb-hp ${hpCur <= 0 ? 'down' : hpCur <= hpMax / 4 ? 'crit' : hpCur <= hpMax / 2 ? 'hurt' : 'ok'}"><i style="width:${Math.max(0, Math.min(100, (hpCur / hpMax) * 100))}%"></i><span>${hpCur}/${hpMax}${+a.data.hp?.temp ? ` +${+a.data.hp.temp}` : ''}</span></div>` : word ? `<small class="dcb-word w-${word.replace(/\s/g, '')}">${word}</small>` : ''}
        <div class="dcb-sub">${show ? `<span title="Classe de Armadura">${I.shield}${D.ac}</span>` : ''}${conds ? `<span class="dcb-conds">${conds}</span>` : ''}</div></div>
      <div class="dcb-acts" title="Ação, Ação Bônus e Reação deste turno">${[['a', 'A', 'Ação'], ['b', 'B', 'Ação Bônus'], ['r', 'R', 'Reação']].map(([k, n, tt]) => `<b class="${acts.includes(k) ? 'u' : ''} ${ctl ? '' : 'ro'}" data-dact="${k}" title="${tt}${acts.includes(k) ? ' (usada)' : ''}">${n}</b>`).join('')}</div>
      ${gm ? `<div class="dcb-gm"><button class="dcb-set" data-dset="${c.id}" title="Dar a vez a este combatente" ${i === ci ? 'disabled' : ''}>▶</button><button class="x" data-rm="${c.id}" title="Tirar do combate">${I.x}</button></div>` : ''}
    </div>`;
  }).join('') : '';
  return `<div class="dcb">
    <div class="dcb-head"><div class="dcb-round"><small>RODADA</small><b>${cb.active ? cb.round || 1 : '—'}</b></div>${cur ? combPor(cur, 'dcb-por big') : ''}<div class="dcb-now">${status}</div></div>
    ${gmBtns}${pBtns}
    ${cb.active ? `<div class="dcb-list">${list || '<p class="empty">Ninguém no combate.</p>'}</div>` : `<div class="dcb-empty">${I.sword}<p>Sem combate.</p><p class="hint">${gm ? 'Selecione tokens e use “+ Combate” no HUD, ou o botão acima para colocar todos da cena.' : 'O Mestre inicia o combate.'}</p></div>`}
    ${cb.active ? `<p class="hint">${gm ? 'Role as iniciativas (os jogadores podem rolar as deles), clique em Começar e depois em Próximo turno. O ▶ de cada linha dá a vez direto. ' : ''}Quem está na vez pode encerrar o próprio turno. No início de cada turno a reação volta, os monstros rolam a recarga e as ações lendárias se renovam. Clique numa linha para centralizar o mapa no token.</p>` : ''}</div>`;
}

/** Rola a iniciativa das entradas que ainda não têm (filtro opcional). */
function rollMissing(filter) {
  for (const r of dndOrder()) if (r.c.init == null && r.a && isDNDActor(r.a) && filter(r)) rollInit(r.a, null, r.c.id);
}
export function dndCombatClick(e) {
  const b = e.target.closest('button, [data-dact]');
  if (!b) return false;
  const ds = b.dataset;
  const cb = S.world.combat;
  const actorOf = (c) => S.world.actors[S.world.scenes[c.scene]?.tokens[c.token]?.actor];
  if (ds.dact) {
    const row = b.closest('[data-token]');
    const c = cb.list.find((x) => x.token === row?.dataset.token);
    const t = c && S.world.scenes[c.scene]?.tokens[c.token];
    const a = t && S.world.actors[t.actor];
    if (!t || !(isGM() || canControl(a))) return true;
    const acts = new Set(t.acts || []);
    acts.has(ds.dact) ? acts.delete(ds.dact) : acts.add(ds.dact);
    send('token.update', { scene: c.scene, id: t.id, patch: { acts: [...acts] } });
    return true;
  }
  if (ds.dini) { const c = cb.list.find((x) => x.id === ds.dini); const a = c && actorOf(c); if (a) rollInit(a, e, c.id); return true; }
  if (ds.dn === 'rollnpc') { rollMissing((r) => r.a.kind === 'dmon' || !r.a.owner); return true; }
  if (ds.dn === 'rollall') { rollMissing(() => true); return true; }
  if (ds.dn === 'mine') { rollMissing(mineRow); return true; }
  if (ds.dn === 'next') {
    const rows = dndOrder(cb);
    if (!rows.length) return toast('Ninguém no combate', 'err'), true;
    if (!cb.cur && rows.some((r) => r.c.init == null) && !confirm(`${rows.filter((r) => r.c.init == null).map(combName).join(', ')} ainda sem iniciativa. Começar mesmo assim?`)) return true;
    send('combat.turn', { dir: 1, from: cb.cur || '' });
    return true;
  }
  if (ds.dn === 'prev') { send('combat.turn', { dir: -1, from: cb.cur || '' }); return true; }
  if (ds.dn === 'endturn') { send('combat.turn', { from: cb.cur }); return true; }
  if (ds.dset) { send('combat.turn', { cur: ds.dset, round: cb.round || 1 }); return true; }
  return false;
}
export function dndCombatChange(e) {
  const id = e.target.dataset.ini;
  if (!id || !isGM()) return;
  send('combat.init', { id, init: e.target.value === '' ? null : +e.target.value });
}

/** Barra de turnos por cima do mapa: todos veem a ordem e de quem é a vez. */
export function dndTurnBarHTML() {
  const cb = S.world?.combat;
  if (!cb?.active) return '';
  const rows = dndOrder(cb);
  if (!rows.length) return '';
  const ci = curIndex(rows, cb);
  const cur = ci >= 0 ? rows[ci] : null;
  const myTurn = !!cur && canControl(cur.a) && !isGM();
  return `<span class="tb-round" title="Rodada">R<b>${cb.round || 1}</b></span>
    <div class="tb-chips">${rows.map((r, i) => `<button class="tb-chip ${i === ci ? 'cur' : ''} ${r.c.acted ? 'acted' : ''} ${isDead(r) ? 'dead' : ''} ${r.a?.kind === 'dmon' ? 'foe' : 'pc'}" data-tbtok="${r.t.id}" title="${esc(combName(r))} — iniciativa ${r.c.init ?? '—'}${i === ci ? ' (na vez)' : ''}">${combPor(r, 'tb-por')}<small>${r.c.init ?? '—'}</small></button>`).join('')}</div>
    ${cur ? `<span class="tb-now"><small>VEZ DE</small><b>${esc(combName(cur))}</b></span>` : cb.cur ? '<span class="tb-now"><small>VEZ DE</small><b>oculto</b></span>' : '<span class="tb-now"><small>INICIATIVA</small><b>aguardando</b></span>'}
    ${myTurn ? `<button class="tb-end" data-tbend="1">${I.check} Encerrar turno</button>` : ''}${isGM() ? `<button class="tb-next" data-tbnext="1" title="${cb.cur ? 'Próximo turno' : 'Começar'}">${cb.cur ? '▶' : '▶ Começar'}</button>` : ''}`;
}
export function dndTurnBarClick(e) {
  const b = e.target.closest('button');
  if (!b) return false;
  const cb = S.world.combat;
  if (b.dataset.tbnext) { send('combat.turn', { dir: 1, from: cb.cur || '' }); return true; }
  if (b.dataset.tbend) { send('combat.turn', { from: cb.cur }); return true; }
  return false;
}

/** Início de cada turno (visto pela mudança de combat.cur): a reação volta, monstros rolam a recarga e renovam as
 *  ações lendárias, quem está com 0 PV é lembrado do teste contra a morte e o dono do combatente é avisado. */
let lastTurn = null;
function onCombatTurn() {
  const cb = S.world?.combat;
  const key = cb?.active && cb.cur ? `${cb.cur}:${cb.round}` : '';
  if (key === lastTurn) return;
  const first = lastTurn === null;
  lastTurn = key;
  if (first || !key || !isDND()) return;
  const c = cb.list.find((x) => x.id === cb.cur);
  const tk = c && S.world.scenes[c.scene]?.tokens[c.token];
  const a = tk && S.world.actors[tk.actor];
  if (!tk) return;
  if (a && a.owner === S.me?.id && !isGM()) toast(`É a sua vez: ${a.name}!`);
  if (!isGM()) return;
  if (tk.acts?.length) send('token.update', { scene: c.scene, id: c.token, patch: { acts: [] } });
  if (a?.kind === 'dmon') {
    if (+a.data.legUsed) setA(a, 'data.legUsed', 0);
    for (const atk of derive(a).attacks.filter((x) => x.recharge)) {
      const k2 = `${atk.sec}_${atk.i}`;
      if (a.data.spent?.[k2]) roll(a, `Recarga: ${atk.n}`, '1d6', '', { dnd: { k: 'recharge', need: atk.recharge, key: k2, n: atk.n } });
    }
  }
  if (a?.kind === 'dchar' && +a.data.hp?.cur === 0 && !tk.conds?.includes('dead') && !a.data.death?.stable) {
    send('chat', { actor: a.name, img: imgOf(a), text: `${a.name} está com 0 PV: faça o teste contra a morte (HUD do token → Salvaguardas, ou na ficha).` });
  }
}

// ================================================================ início
export async function initDND() {
  const apply = () => {
    document.body.classList.toggle('sys-dnd', isDND());
    if (isDND()) {
      document.title = `D&D 5e (${edition()}) // Omni VTT`;
      // com os dados carregados, os cartões de magia do chat ganham a descrição
      if (!DD.ready) ensureData().then(() => { for (const el of document.querySelectorAll('#chatlog [data-msg]')) refreshCard(el.dataset.msg); });
    }
  };
  on('reset', apply);
  on('ops', apply);
  on('chat', onChat);
  // quem rolou a iniciativa grava no combate (o servidor confere se é o Mestre ou o dono; o desempate usa a DES)
  on('chat', (m) => {
    const ini = m.meta?.init;
    if (!isDND() || !ini?.cid || !m.roll || m.user !== S.me?.id) return;
    if (!S.world.combat.list.some((x) => x.id === ini.cid)) return;
    const a = S.world.actors[m.meta?.dnd?.actor];
    send('combat.init', { id: ini.cid, init: m.roll.total, dex: a && isDNDActor(a) ? derive(a).ab.dex : undefined });
  });
  // mudança de vez: efeitos de início de turno e aviso ao dono
  on('combat', onCombatTurn);
  on('reset', () => { lastTurn = null; onCombatTurn(); });
  initTips();
  const { initDndSheet } = await import('./dnd-sheet.js');
  const { initDndComp } = await import('./dnd-comp.js');
  initDndSheet();
  initEfx();
  initDndComp();
}

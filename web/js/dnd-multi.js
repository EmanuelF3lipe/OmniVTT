// D&D 5e — regras de multiclasse e das escolhas de classe (módulo puro, testado em tests/web/dnd-multi.test.mjs).
// classNeeds compara o que cada classe dá no nível atual com o que a ficha já tem: o que falta vira "escolha pendente".
import { classDef, slotsFor, pactSlots, THIRD_SUBS } from './dnd-rules.js';

/** O que uma classe dá quando NÃO é a primeira (armas/armaduras por edição; skill = perícias à escolha; tools). */
const LMS = ['light', 'medium', 'shield'];
const MULTI = {
  barbarian: { armor: ['shield'], w14: ['simple', 'martial'], w24: ['martial'] },
  bard: { armor: ['light'], skill: 1, tools: ['Musical Instrument'] },
  cleric: { armor: LMS }, druid: { armor: LMS, a24: ['light', 'shield'] },
  fighter: { armor: LMS, w14: ['simple', 'martial'], w24: ['martial'] },
  monk: { armor: [], w14: ['simple', 'shortsword'] },
  paladin: { armor: LMS, w14: ['simple', 'martial'], w24: ['martial'] },
  ranger: { armor: LMS, w14: ['simple', 'martial'], w24: ['martial'], skill: 1 },
  rogue: { armor: ['light'], skill: 1, tools: ["Thieves' Tools"] },
  sorcerer: { armor: [] }, wizard: { armor: [] },
  warlock: { armor: ['light'], w14: ['simple'] },
  artificer: { armor: LMS, tools: ["Thieves' Tools", "Tinker's Tools"] },
};
export const multiTools = (cls) => MULTI[cls]?.tools || [];
/** Proficiências vindas das classes: a primeira dá tudo; as outras, só o que a multiclasse dá. */
export function classProfs(classes, ed) {
  const armor = new Set(), weapons = new Set();
  classes.forEach((c, i) => {
    const def = classDef(c.cls, ed), m = MULTI[c.cls];
    if (!def) return;
    for (const x of i ? (ed === '2024' && m?.a24) || m?.armor || [] : def.armor || []) armor.add(x);
    for (const x of i ? m?.[ed === '2014' ? 'w14' : 'w24'] || [] : def.weapons || []) weapons.add(x);
  });
  return { armor: [...armor], weapons: [...weapons] };
}
/** Atributos abaixo de 13 que a multiclasse pede, em qualquer das classes: [{cls, ab}]. Guerreiro: FOR ou DES. */
export function multiMissing(classes, nc, ab, ed) {
  return [...classes.map((c) => c.cls), nc].map((cls) => {
    const prim = classDef(cls, ed)?.prim || [];
    const low = prim.filter((k) => ab[k] < 13);
    return { cls, ab: cls === 'fighter' && low.length < prim.length ? [] : low };
  }).filter((x) => x.ab.length);
}

const step = (t, l) => { let v = 0; for (const [from, n] of t) if (l >= from) v = n; return v; };
const THIRD = [[3, 3], [4, 4], [7, 5], [8, 6], [10, 7], [11, 8], [13, 9], [14, 10], [16, 11], [19, 12], [20, 13]];
/** Truques, magias (conhecidas/preparadas) e círculo máximo de UMA classe no seu próprio nível. */
export function spellNeeds(cls, lvl, ed, mod, sub = '') {
  const c = classDef(cls, ed);
  const none = { nCan: 0, nSp: 0, maxLv: 0 };
  if (THIRD_SUBS.includes(sub)) return lvl < 3 ? none : { nCan: lvl >= 10 ? 3 : 2, nSp: step(THIRD, lvl), maxLv: slotsFor([{ cls, lvl, sub }], ed).length };
  if (!c?.caster) return none;
  const maxLv = c.caster === 'pact' ? pactSlots(lvl).lv : slotsFor([{ cls, lvl, sub }], ed).length;
  let nSp = 0;
  if (c.prepTable) nSp = c.prepTable(lvl);
  else if (c.known) nSp = c.known(lvl);
  else if (c.book) nSp = 6 + 2 * (lvl - 1);
  else if (c.prepared === 'level') nSp = Math.max(1, mod + lvl);
  else if (c.prepared === 'half') nSp = lvl >= 2 ? Math.max(1, mod + Math.floor(lvl / 2)) : 0;
  else if (c.prepared === 'halfUp') nSp = Math.max(1, mod + Math.floor(lvl / 2));
  return { nCan: c.cantrips ? c.cantrips(lvl) : 0, nSp: maxLv ? nSp : 0, maxLv };
}

export const STYLES = [['archery', 'Arquearia (+2 à distância)'], ['defense', 'Defesa (+1 CA com armadura)'], ['dueling', 'Duelo (+2 dano, uma mão)'], ['great-weapon', 'Armas Grandes'], ['protection', 'Proteção'], ['two-weapon', 'Duas Armas']];
const stylesOf = (d) => [...new Set([d.style, ...(d.styles || [])].filter(Boolean))];
/** Estilo de luta: o principal (data.style) ou os das outras classes (data.styles). */
export const hasStyle = (d, k) => d.style === k || (d.styles || []).includes(k);

const same = (a, b) => String(a || '').toLowerCase().trim() === String(b || '').toLowerCase().trim();
/** Invocação/metamagia anotada nas características personalizadas (pelo nome, mesmo digitada à mão). */
export const hasPick = (d, n) => (d.custom || []).some((x) => same(x.n, n));
const sumTo = (t, lvl) => Object.entries(t || {}).filter(([l]) => +l <= lvl).reduce((s, [, n]) => s + n, 0);

/** Escolhas de classe que faltam na ficha: [{k, cls, n, maxLv?}]. m = modificadores de atributo. */
export function classNeeds(d, m) {
  if (!d?.built || d.manual) return [];
  const ed = d.ed === '2014' ? '2014' : '2024', out = [];
  const cls = (d.classes || []).filter((c) => +c.lvl > 0 && classDef(c.cls, ed));
  const add = (k, c, n, x = {}) => { if (n > 0) out.push({ k, cls: c, n, ...x }); };
  const have = (k) => (d.custom || []).filter((x) => x.k === k).length;
  // contadores somados entre as classes: o que já foi escolhido cobre primeiro as primeiras
  let exp = Object.values(d.profs?.skills || {}).filter((v) => +v >= 2).length, mast = (d.masteries || []).length, sty = stylesOf(d).length;
  const take = (want, left) => [Math.max(0, want - left), Math.max(0, left - want)];
  cls.forEach((c, i) => {
    const def = classDef(c.cls, ed), lvl = +c.lvl;
    let n;
    if (lvl >= def.subLvl && !c.sub) add('sub', c.cls, 1);
    if (i) add('skill', c.cls, (MULTI[c.cls]?.skill || 0) - (c.mcSkill?.length || 0));
    [n, exp] = take(sumTo(def.expertise, lvl), exp); add('expertise', c.cls, n);
    if (ed === '2024' && def.mastery) { [n, mast] = take(def.mastery(lvl), mast); add('mastery', c.cls, n); }
    if (def.style && lvl >= def.style) { [n, sty] = take(1, sty); add('style', c.cls, n); }
    const s = spellNeeds(c.cls, lvl, ed, m[THIRD_SUBS.includes(c.sub) ? 'int' : def.castAb] || 0, c.sub);
    const mine = (d.spells || []).filter((x) => (!x.cls || x.cls === c.cls) && !x.always && !x.free && !x.will);
    add('cantrip', c.cls, s.nCan - mine.filter((x) => !x.lvl).length, { maxLv: 0 });
    add('spell', c.cls, s.nSp - mine.filter((x) => x.lvl).length, { maxLv: s.maxLv });
    if (def.invocations) add('invocation', c.cls, def.invocations(lvl) - have('invocation'));
    add('metamagic', c.cls, sumTo(def.metamagic, lvl) - have('metamagic'));
  });
  return out;
}
export const NEED_PT = { sub: ['subclasse', 'subclasses'], skill: ['perícia', 'perícias'], expertise: ['especialização', 'especializações'], mastery: ['maestria em arma', 'maestrias em armas'], style: ['estilo de luta', 'estilos de luta'], cantrip: ['truque', 'truques'], spell: ['magia', 'magias'], invocation: ['invocação', 'invocações'], metamagic: ['metamagia', 'metamagias'] };
export const needText = (x) => `${x.n} ${NEED_PT[x.k][x.n > 1 ? 1 : 0]}`;
/** Assinatura das pendências: "Ignorar" esconde o aviso até que algo mude. */
export const needSig = (L) => L.map((x) => `${x.cls}:${x.k}:${x.n}`).join(',');

/** Invocações que um bruxo do nível dado pode pegar. have = nomes das que já tem. */
export function invocationsFor(all, lvl, have = []) {
  const has = (n) => have.some((x) => same(x, n));
  return all.filter((x) => {
    const pre = x.t.match(/^Prerequisite: (.*)$/m)?.[1] || '';
    if (+(pre.match(/Level (\d+)\+/)?.[1] || 1) > lvl) return false;
    const inv = pre.match(/([A-Z][\w' ]+?) Invocation/)?.[1];
    if (inv && !has(inv)) return false;
    return !has(x.n) || /^Repeatable/m.test(x.t);
  });
}
/** Magias que a invocação deixa conjurar à vontade, sem gastar espaço. */
export const INVO_SPELL = { 'Armor of Shadows': 'mage-armor', 'Fiendish Vigor': 'false-life', 'Mask of Many Faces': 'disguise-self', 'Misty Visions': 'silent-image', 'Otherworldly Leap': 'jump', 'Ascendant Step': 'levitate', 'Master of Myriad Forms': 'alter-self', 'Visions of Distant Realms': 'arcane-eye', 'Whispers of the Grave': 'speak-with-dead', 'One with Shadows': 'invisibility', 'Pact of the Chain': 'find-familiar' };

/** Espaços que o Golpe Divino pode gastar: os comuns e o de Pacto. d = dados d8 (2014: no máximo 5). */
export function smiteSlots(D, d) {
  const dice = (lv) => (D.ed === '2014' ? Math.min(5, lv + 1) : lv + 1);
  const out = D.slots.map((n, i) => ({ v: String(i + 1), lv: i + 1, left: n - (+d.slotsUsed?.[i + 1] || 0), d: dice(i + 1) }));
  if (D.pact) out.push({ v: 'p', lv: D.pact.lv, left: D.pact.n - (+d.pactUsed || 0), d: dice(D.pact.lv), pact: true });
  return out.filter((x) => x.left > 0);
}

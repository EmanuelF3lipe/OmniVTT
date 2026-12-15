// D&D 5e — catálogo dos efeitos ativos e as contas que eles mudam. Módulo puro (sem DOM nem rede), testado em
// tests/web/dnd-effects.test.mjs. Quem grava, pede ao Mestre, expira e reage é o dnd-efx.js.
//
// Um efeito vive em actor.data.efx[<k>] = { k, n, by, conc, cid, rounds, left, last, ent, at, cond, ko, guard, once, m }
//   k/n: chave e nome · by: id do ator que causou · conc/cid: magia de concentração que o mantém e a conjuração dela
//   rounds: duração em rodadas (0 = até encerrar) · left/last/ent: contagem em combate · cond: condição posta no token
//   ko: acaba com 0 PV ou incapacitado · guard: equipamento proibido · once: gasto na primeira rolagem desse tipo
//   m: o que muda — ver sumMods
import { DMG, ABS, SKILLS, CONDITIONS } from './dnd-rules.js';

const ALL_DMG = Object.keys(DMG).filter((t) => t !== 'healing');
const BPS = ['bludgeoning', 'piercing', 'slashing'];
const sgn = (n) => (n >= 0 ? `+${n}` : String(n));
const tierOf = (lvl) => (lvl >= 17 ? 3 : lvl >= 11 ? 2 : lvl >= 5 ? 1 : 0);

// ---------------------------------------------------------------- leitura
export const effectsOf = (d) => Object.values(d?.efx || {}).filter((e) => e && e.k && e.m);

/** Soma de tudo o que está ativo na ficha. */
export function sumMods(d) {
  const M = { ac: 0, base: 0, min: 0, speed: 0, mul: 1, hpMax: 0, conc: 0, dc: 0, atk: [], chk: [], save: {}, skill: {}, w: [], res: [], resNM: [], imm: [], adv: [], dis: [], def: [], defAtk: [] };
  for (const e of effectsOf(d)) {
    const m = e.m;
    for (const k of ['ac', 'speed', 'hpMax', 'conc', 'dc']) M[k] += +m[k] || 0;
    for (const k of ['base', 'min']) M[k] = Math.max(M[k], +m[k] || 0);
    if (m.mul) M.mul *= m.mul;
    for (const k of ['atk', 'chk', 'defAtk']) if (m[k]) M[k].push(m[k]);
    for (const [k, v] of Object.entries(m.save || {})) (M.save[k] ||= []).push(v);
    for (const [k, v] of Object.entries(m.skill || {})) M.skill[k] = (M.skill[k] || 0) + v;
    for (const k of ['w', 'res', 'resNM', 'imm']) if (m[k]) M[k].push(...m[k]);
    for (const k of ['adv', 'dis']) for (const x of m[k] || []) M[k].push({ x, n: e.n });
    if (m.def) M.def.push({ ...m.def, n: e.n });
  }
  return M;
}
/** CA com os efeitos. c: { dex, armor (tem armadura), shield (bônus do escudo) }. */
export function acWith(ac, M, c) {
  let v = ac;
  if (M.base && !c.armor) v = Math.max(v, M.base + (c.dex || 0) + (c.shield || 0));
  return Math.max(v + M.ac, M.min);
}
export const speedWith = (speed, M) => Math.max(0, Math.floor((speed + M.speed) * M.mul));
/** Dados a somar numa rolagem ("+1d4", "-1d4"). Só os textos; os números já entram no bônus. */
export const diceFor = (L) => (L || []).filter((x) => typeof x === 'string').join('');
const numsFor = (L) => (L || []).filter((x) => typeof x === 'number').reduce((s, x) => s + x, 0);
export const saveDice = (M, ab) => diceFor([...(M.save.all || []), ...(M.save[ab] || [])]);
export const saveFlat = (M, ab) => numsFor([...(M.save.all || []), ...(M.save[ab] || [])]);
/** Nomes dos efeitos que dão vantagem/desvantagem (kind: 'adv' | 'dis') em algum dos itens pedidos. */
export const advNames = (M, kind, ...keys) => M[kind].filter((a) => keys.includes(a.x)).map((a) => a.n);
/** Modificadores que valem para uma arma. w: { id, base, melee, unarmed }. */
export const weaponMods = (M, w) => M.w.filter((x) => (w.unarmed ? !!x.un : true) && (!x.wid || x.wid === w.id) && (!x.base || x.base.includes(w.base)) && (x.on !== 'melee' || w.melee));
/** O ataque do cartão acertou? (k = meta do cartão, r = rolagem). Sem CA conhecida, não decide. */
export const isHit = (k, r) => !!r && ((r.nat || 0) >= (k.crit || 20) || ((r.nat || 0) !== 1 && k.ac != null && r.total >= k.ac));

// ---------------------------------------------------------------- duração
/** Duração em rodadas a partir do texto da magia (0 = sem prazo contável). */
export function durRounds(t) {
  const m = String(t || '').match(/(\d+)\s*(round|minute|hour|day)/i);
  return m ? +m[1] * { round: 1, minute: 10, hour: 600, day: 14400 }[m[2].toLowerCase()] : 0;
}
/** Contagem iniciada em combate: cb = { cur, round, ids (na ordem) }; ent = entrada cujo início de turno conta. */
export function startTimer(rounds, ent, cb) {
  if (!rounds || rounds > 100 || !cb?.cur || !cb.ids?.length) return {};
  const e = cb.ids.includes(ent) ? ent : cb.cur;
  return { left: rounds, ent: e, last: cb.ids.indexOf(e) > cb.ids.indexOf(cb.cur) ? cb.round - 1 : cb.round };
}
/** Início do turno de cb.cur: { drop: [chaves], set: { chave: { left, last, ent } } }. entOf(by) = entrada do conjurador. */
export function tick(list, cb, entOf) {
  const out = { drop: [], set: {} };
  for (const e of list) {
    if (!e.rounds || e.rounds > 100) continue;
    if (!e.ent || !cb.ids.includes(e.ent)) { out.set[e.k] = { left: e.left || e.rounds, last: cb.round, ent: entOf(e.by) || cb.cur }; continue; }
    if (e.ent !== cb.cur || cb.round <= e.last) continue;
    if (e.left <= 1) out.drop.push(e.k); else out.set[e.k] = { left: e.left - 1, last: cb.round, ent: e.ent };
  }
  return out;
}
/** Efeitos que perderam o que os mantinha. c: { casters: (id) => data | null, down, armor, shield }. */
export function staleEffects(list, c) {
  return list.filter((e) => {
    if (e.conc) {
      const by = c.casters(e.by);
      if (!by || by.hp?.cur === 0 || by.conc !== e.conc || (e.cid && by.concId && by.concId !== e.cid)) return true;
    }
    if (e.ko && c.down) return true;
    return !!(e.guard && badGear(e.guard, c));
  }).map((e) => e.k);
}
/** guard: 'light' = só armadura leve, sem escudo · 'none' = nenhuma armadura nem escudo. */
const badGear = (g, c) => !!c.shield || (!!c.armor && (g === 'none' || c.armor.armor !== 'light'));
/** Chaves que acabam com um descanso ('short' | 'long') ou com o fim do combate. */
export const endedBy = (list, what) => list.filter((e) => what === 'long' || (e.rounds > 0 && e.rounds <= (what === 'short' ? 600 : 10))).map((e) => e.k);

// ---------------------------------------------------------------- magias
const pickDmg = (label, list) => ({ label, opts: list.map((t) => ({ v: t, n: DMG[t] })) });
const ELEM = ['acid', 'cold', 'fire', 'lightning', 'thunder'];
const pickAb = { label: 'Atributo', opts: ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((k) => ({ v: k, n: ABS[k] })) };
/** on: quem recebe — self (conjurador), one (uma criatura), many (várias), hit (alvo do ataque que acertar), fail (quem falhar na salvaguarda). */
const SPELLS = {
  'mage-armor': () => ({ on: 'one', m: { base: 13 } }),
  shield: () => ({ on: 'self', m: { ac: 5 } }),
  'shield-of-faith': () => ({ on: 'one', m: { ac: 2 } }),
  haste: () => ({ on: 'one', m: { ac: 2, mul: 2, adv: ['save:dex'] } }),
  barkskin: (c) => ({ on: 'one', m: { min: c.ed === '2014' ? 16 : 17 } }),
  'warding-bond': () => ({ on: 'one', m: { ac: 1, save: { all: 1 }, res: ALL_DMG } }),
  bless: () => ({ on: 'many', m: { atk: '+1d4', save: { all: '+1d4' } } }),
  aid: (c) => ({ on: 'many', m: { hpMax: 5 * Math.max(1, c.slot - 1) } }),
  heroism: (c) => ({ on: 'many', m: { turnTemp: Math.max(1, c.mod) } }),
  'beacon-of-hope': () => ({ on: 'many', m: { adv: ['save:wis', 'death'] } }),
  'pass-without-trace': () => ({ on: 'many', m: { skill: { stealth: 10 } } }),
  'crusader-s-mantle': () => ({ on: 'many', m: { w: [{ dmg: { d: '1d4', t: 'radiant' } }] } }),
  blur: () => ({ on: 'self', m: { def: { k: 'dis' } } }),
  'blade-ward': (c) => ({ on: 'self', m: c.ed === '2014' ? { res: BPS } : { defAtk: '-1d4' } }),
  stoneskin: (c) => ({ on: 'one', m: c.ed === '2014' ? { resNM: BPS } : { res: BPS } }),
  'protection-from-energy': (c) => ({ on: 'one', pick: pickDmg('Tipo de dano', ELEM), m: { res: [c.choice || 'fire'] } }),
  'protection-from-poison': () => ({ on: 'one', m: { res: ['poison'] } }),
  'protection-from-evil-and-good': () => ({ on: 'one', m: { def: { k: 'dis', types: 'aberration|celestial|elemental|fey|fiend|undead' } } }),
  'absorb-elements': (c) => ({ on: 'self', pick: pickDmg('Tipo de dano', ELEM), m: { res: [c.choice || 'fire'] } }),
  longstrider: () => ({ on: 'one', m: { speed: 10 } }),
  resistance: (c) => (c.ed === '2014' ? { on: 'one', once: 'save', m: { save: { all: '+1d4' } } } : null),
  guidance: (c) => ({ on: 'one', once: c.ed === '2014' ? 'chk' : undefined, m: { chk: '+1d4' } }),
  'enhance-ability': (c) => ({ on: 'one', pick: pickAb, m: { adv: [`chk:${c.choice || 'str'}`] } }),
  foresight: () => ({ on: 'one', m: { adv: ['atk', 'chk', 'save'], def: { k: 'dis' } } }),
  invisibility: () => ({ on: 'one', cond: 'invisible', m: {} }),
  'greater-invisibility': () => ({ on: 'one', cond: 'invisible', m: {} }),
  'true-strike': (c) => (c.ed === '2014' ? { on: 'self', once: 'atk', rounds: 2, m: { adv: ['atk'] } } : null),
  'divine-favor': () => ({ on: 'self', m: { w: [{ dmg: { d: '1d4', t: 'radiant' } }] } }),
  'spirit-shroud': (c) => ({ on: 'self', pick: pickDmg('Tipo de dano', ['radiant', 'necrotic', 'cold']), m: { w: [{ un: true, dmg: { d: `${1 + Math.floor(Math.max(0, c.slot - 3) / 2)}d8`, t: c.choice || 'radiant' } }] } }),
  'tenser-s-transformation': () => ({ on: 'self', m: { adv: ['watk'], w: [{ dmg: { d: '2d12', t: 'force' } }] } }),
  'magic-weapon': (c) => { const n = c.ed === '2014' ? (c.slot >= 6 ? 3 : c.slot >= 4 ? 2 : 1) : c.slot >= 6 ? 3 : c.slot >= 3 ? 2 : 1; return { on: 'one', weapon: true, m: { w: [{ atk: n, flat: n, magic: true }] } }; },
  'elemental-weapon': (c) => { const n = c.slot >= 7 ? 3 : c.slot >= 5 ? 2 : 1; return { on: 'one', weapon: true, pick: pickDmg('Tipo de dano', ELEM), m: { w: [{ atk: n, magic: true, dmg: { d: `${n}d4`, t: c.choice || 'fire' } }] } }; },
  'holy-weapon': () => ({ on: 'one', weapon: true, m: { w: [{ magic: true, dmg: { d: '2d8', t: 'radiant' } }] } }),
  shillelagh: (c) => ({ on: 'self', m: { w: [{ base: ['club', 'quarterstaff'], on: 'melee', ab: c.ab, magic: true, die: c.ed === '2014' ? 'd8' : ['d8', 'd10', 'd12', '2d6'][tierOf(c.lvl)] }] } }),
  'enlarge-reduce': (c) => {
    const red = c.choice === 'reduce';
    return { on: red ? 'fail' : 'one', sub: red ? 'Reduzir' : 'Aumentar', pick: { label: 'Efeito', opts: [{ v: 'enlarge', n: 'Aumentar' }, { v: 'reduce', n: 'Reduzir' }] }, m: { [red ? 'dis' : 'adv']: ['chk:str', 'save:str'], w: [{ un: true, dmg: { d: red ? '-1d4' : '1d4', t: '' } }] } };
  },
  'armor-of-agathys': (c) => ({ on: 'self', m: { thorns: { d: String(5 * Math.max(1, c.slot)), t: 'cold', temp: true } } }),
  'fire-shield': (c) => { const cold = c.choice === 'cold'; return { on: 'self', pick: { label: 'Escudo', opts: [{ v: 'warm', n: 'Quente (resiste a frio)' }, { v: 'cold', n: 'Gélido (resiste a fogo)' }] }, m: { res: [cold ? 'fire' : 'cold'], thorns: { d: '2d8', t: cold ? 'cold' : 'fire' } } }; },
  // no alvo do ataque que acertar
  'ray-of-frost': () => ({ on: 'hit', rounds: 1, m: { speed: -10 } }),
  'guiding-bolt': () => ({ on: 'hit', rounds: 1, once: 'def', m: { def: { k: 'adv' } } }),
  // em quem falhar na salvaguarda
  bane: () => ({ on: 'fail', m: { atk: '-1d4', save: { all: '-1d4' } } }),
  slow: () => ({ on: 'fail', m: { ac: -2, mul: 0.5, save: { dex: -2 } } }),
  'faerie-fire': () => ({ on: 'fail', m: { def: { k: 'adv' } } }),
  'hold-person': () => ({ on: 'fail', cond: 'paralyzed', m: {} }),
  'hold-monster': () => ({ on: 'fail', cond: 'paralyzed', m: {} }),
  'vicious-mockery': () => ({ on: 'fail', rounds: 1, once: 'atk', m: { dis: ['atk'] } }),
  'mind-sliver': () => ({ on: 'fail', rounds: 1, once: 'save', m: { save: { all: '-1d4' } } }),
};
/** Outros nomes com que o importador dos livros grava a mesma magia. */
const ALIAS = { 'crusaderis-mantle': 'crusader-s-mantle' };

/** Efeito que uma magia deixa. c: { ed, slot, lvl (do conjurador), mod, ab, by, choice }. null = só texto. */
export function spellEffect(sp, c) {
  const k = ALIAS[sp?.id] || sp?.id;
  const f = Object.hasOwn(SPELLS, k) ? SPELLS[k] : null;
  const x = f && f({ ...c, ed: sp.ed || c.ed });
  if (!x) return null;
  const e = { k, n: sp.name + (x.sub ? ` (${x.sub})` : ''), by: c.by || '', rounds: x.rounds || durRounds(sp.dur), m: x.m };
  if (x.cond) e.cond = x.cond;
  if (x.once) e.once = x.once;
  if (sp.conc) e.conc = sp.name;
  return { e, on: x.on, pick: x.pick || null, weapon: !!x.weapon };
}

/** Truques feitos com um ataque de arma: dano a mais, atributo, efeito no alvo e salto para outro alvo. */
export function weaponCantrip(sp, c) {
  const t = tierOf(c.lvl);
  if (sp.id === 'booming-blade') return { melee: true, extra: t ? { d: `${t}d8`, t: 'thunder' } : null, hit: { k: sp.id, n: sp.name, by: c.by || '', rounds: 1, m: { move: { d: `${t + 1}d8`, t: 'thunder' } } } };
  if (sp.id === 'green-flame-blade') return { melee: true, extra: t ? { d: `${t}d8`, t: 'fire' } : null, leap: { d: t ? `${t}d8${c.mod ? sgn(c.mod) : ''}` : String(Math.max(0, c.mod)), t: 'fire' } };
  if (sp.id === 'true-strike' && sp.ed !== '2014') return { ab: c.ab, radiant: true, extra: t ? { d: `${t}d6`, t: 'radiant' } : null };
  return null;
}

// ---------------------------------------------------------------- características de classe
/** Efeito de uma característica ativada. D: derivados ({ ed, m, rage, armor, shield }) + clsLvl(classe).
 *  { e, on } ou { no: motivo } quando os requisitos não batem; null = só texto. */
export function featureEffect(key, D) {
  const m = D.m || {}, up = (k) => Math.max(1, +m[k] || 0);
  if (key === 'rage') return { on: 'self', e: { k: 'rage', n: 'Fúria', rounds: D.ed === '2014' ? 10 : 100, ko: true, cond: 'raging', m: { note: `+${D.rage || 2} no dano com FOR; resistência a concussão, perfurante e cortante; vantagem em testes e salvaguardas de FOR` } } };
  if (key === 'reckless') return { on: 'self', e: { k: 'reckless', n: 'Ataque Imprudente', rounds: 1, ko: true, m: { adv: ['stratk'], def: { k: 'adv' } } } };
  if (key === 'innate') return { on: 'self', e: { k: 'innate', n: 'Feitiçaria Inata', rounds: 10, m: { dc: 1, adv: ['spell'] } } };
  if (key === 'bladesong') {
    const guard = D.ed === '2014' ? 'light' : 'none';
    if (badGear(guard, D)) return { no: guard === 'light' ? 'Bladesong não funciona com escudo nem com armadura média ou pesada' : 'Bladesong não funciona com armadura nem com escudo' };
    const w = D.ed === '2024' ? [{ ab: 'int' }] : D.clsLvl('wizard') >= 14 ? [{ on: 'melee', flat: up('int') }] : [];
    return { on: 'self', e: { k: 'bladesong', n: 'Bladesong', rounds: 10, ko: true, guard, m: { ac: up('int'), speed: 10, conc: up('int'), adv: ['skill:acrobatics'], ...(w.length ? { w } : {}) } } };
  }
  if (key === 'giantsmight') return { on: 'self', e: { k: key, n: 'Poder de Gigante', rounds: 10, m: { adv: ['chk:str', 'save:str'] } } };
  if (key === 'sacredweapon') return { on: 'self', weapon: true, e: { k: key, n: 'Arma Sagrada', rounds: D.ed === '2014' ? 10 : 100, m: { w: [{ atk: up('cha'), magic: true }] } } };
  if (key === 'vowofenmity') return { on: 'target', e: { k: key, n: 'Voto de Inimizade', rounds: 10, m: { def: { k: 'adv', by: true } } } };
  if (key === 'psychicveil') return { on: 'self', e: { k: key, n: 'Véu Psíquico', rounds: 600, cond: 'invisible', m: {} } };
  return null;
}

// ---------------------------------------------------------------- texto
const ADV_PT = { atk: 'ataques', watk: 'ataques com arma', stratk: 'ataques corpo a corpo com FOR', spell: 'ataques de magia', chk: 'testes', save: 'salvaguardas', death: 'testes contra a morte' };
const advPt = (x) => { const [k, v] = x.split(':'); return k === 'skill' ? SKILLS[v]?.[0] || v : `${ADV_PT[k] || k}${v ? ` de ${ABS[v]}` : ''}`; };
const num = (v) => (typeof v === 'number' ? sgn(v) : v);
/** Resumo curto do que o efeito muda. */
export function describe(e) {
  const m = e.m || {}, out = [];
  if (m.note) out.push(m.note);
  if (m.base) out.push(`CA ${m.base} + DES sem armadura`);
  if (m.min) out.push(`CA mínima ${m.min}`);
  if (m.ac) out.push(`CA ${sgn(m.ac)}`);
  if (m.speed) out.push(`deslocamento ${sgn(m.speed)} ft`);
  if (m.mul) out.push(m.mul > 1 ? 'deslocamento dobrado' : 'deslocamento pela metade');
  if (m.hpMax) out.push(`PV máximos ${sgn(m.hpMax)}`);
  if (m.turnTemp) out.push(`${m.turnTemp} PV temporários no início do turno`);
  if (m.atk) out.push(`ataques ${m.atk}`);
  if (m.chk) out.push(`testes ${m.chk}`);
  for (const [k, v] of Object.entries(m.save || {})) out.push(`salvaguardas${k === 'all' ? '' : ` de ${ABS[k]}`} ${num(v)}`);
  for (const [k, v] of Object.entries(m.skill || {})) out.push(`${SKILLS[k]?.[0] || k} ${sgn(v)}`);
  if (m.conc) out.push(`Concentração ${sgn(m.conc)}`);
  if (m.dc) out.push(`CD de magia ${sgn(m.dc)}`);
  for (const w of m.w || []) {
    const at = w.wn ? ` (${w.wn})` : '';
    if (w.atk) out.push(`ataque ${sgn(w.atk)}${at}`);
    if (w.flat) out.push(`dano ${sgn(w.flat)}${at}`);
    if (w.dmg) out.push(`dano ${/^-/.test(w.dmg.d) ? '' : '+'}${w.dmg.d}${w.dmg.t ? ` de ${DMG[w.dmg.t]}` : ''}${at}`);
    if (w.ab) out.push(`armas usam ${ABS[w.ab]}`);
  }
  if (m.res) out.push(m.res.length > 6 ? 'resistência a todo dano' : `resistência a ${m.res.map((t) => DMG[t]).join(', ')}`);
  if (m.resNM) out.push(`resistência a ${m.resNM.map((t) => DMG[t]).join(', ')} não mágicos`);
  if (m.adv) out.push(`vantagem em ${m.adv.map(advPt).join(', ')}`);
  if (m.dis) out.push(`desvantagem em ${m.dis.map(advPt).join(', ')}`);
  if (m.def) out.push(`ataques contra ele com ${m.def.k === 'adv' ? 'vantagem' : 'desvantagem'}${m.def.types ? ' (aberração, celestial, elemental, fada, corruptor, morto-vivo)' : m.def.by ? ' (só de quem fez o voto)' : ''}`);
  if (m.defAtk) out.push(`ataques contra ele ${m.defAtk}`);
  if (m.move) out.push(`sofre ${m.move.d} de ${DMG[m.move.t]} se mover`);
  if (m.thorns) out.push(`quem acertar corpo a corpo sofre ${m.thorns.d} de ${DMG[m.thorns.t]}`);
  if (e.cond && !m.note) out.push(CONDITIONS[e.cond]?.n || e.cond);
  if (e.once) out.push('vale para a próxima rolagem');
  return out.join(' · ');
}

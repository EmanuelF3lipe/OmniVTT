// Dragon Age RPG (sistema AGE) — núcleo: valores derivados da ficha, testes de 3d6 com o Dado do Dragão, números
// duplos e pontos de façanha (PF) com a escolha das façanhas no próprio cartão do chat, ataques contra a Defesa,
// dano menos a Armadura (penetrante ignora), feitiços com mana e poder de feitiço, testes de resistência, iniciativa,
// combate em ordem de iniciativa, HUD do token e barra de turnos. A ficha fica em da-sheet.js.
import { S, on, send, isGM, canControl, viewScene, viewSceneId } from './net.js';
import { $, esc, toast } from './util.js';
import { DAD, ensureDA, C, isDA, AB, ABN, ABS, sg, norm, slug, RACES, raceKey, CLASSES, GROUPS, groupKey, RANGES, CONDITIONS, DEF_CONDS, SCHOOLS, spellDamage, spellHeal, spellArea, spellTest } from './da-data.js';
import { V, setTool } from './iso.js';
import { I } from './dnd-icons.js';

export { isDA };
export const DA_KINDS = ['achar', 'aadv'];
export const isDAActor = (a) => DA_KINDS.includes(a?.kind);
const imgOf = (a) => a?.img || '';
const setA = (a, path, value) => send('actor.set', { id: a.id, path, value });
const say = (a, text, meta) => send('chat', { actor: a?.name || '', img: imgOf(a), text, meta });
const num = (x) => (Number.isFinite(+x) ? +x : 0);
const exprMod = (n) => (n > 0 ? `+${n}` : n < 0 ? `${n}` : '');

// ================================================================ padrões
export function daDefaults(kind) {
  if (kind === 'aadv') {
    return { accent: '#8a1c1c', size: 1, adv: { name: 'Novo Adversário', kind: '', abil: Object.fromEntries(AB.map((k) => [k, 1])), focus: [], speed: 10, health: 20, def: 11, ar: 3, attacks: [{ n: 'Espada longa', atk: 3, dmg: '2d6+2' }], feats: [], threat: 'menor', text: '' }, hp: { cur: 20, max: 20 }, mp: { cur: 0, max: 0 } };
  }
  return {
    accent: '#b8322a', built: false, race: 'humano', bg: '', bgName: '', cls: '', lvl: 1, xp: 0, abil: Object.fromEntries(AB.map((k) => [k, 0])), adv: {}, focus: [], groups: [], talents: [], spec: [], spells: [],
    hp: { cur: 1, max: 1 }, mp: { cur: 0, max: 0 }, armor: '', shield: '', weapons: [], gear: 'Mochila, roupas de viajante e um odre.', money: { po: 0, pp: 0, pc: 0 },
    langs: '', goal: '', ties: '', notes: '', bio: '', defBonus: 0, speedBonus: 0, arBonus: 0, initBonus: 0, size: 1,
  };
}

// ================================================================ derivados
const TALENT_RANK = { novato: 1, experiente: 2, mestre: 3 };
/** Graduação de um talento/especialização (0 = não tem). */
export const talentRank = (d, id) => Math.max(0, ...[...(d.talents || []), ...(d.spec || [])].filter((t) => t.id === id).map((t) => TALENT_RANK[t.deg] || 1));
/** Bônus de foco: +2 (ou +3 com o foco dobrado a partir do nível 11). */
export function focusBonus(list, ab, f) {
  const n = norm(f);
  const x = (list || []).find((y) => y.ab === ab && norm(y.f) === n);
  return x ? (x.lvl >= 2 ? 3 : 2) : 0;
}
const ARMOR_TIER = (id) => (/placa/.test(id) ? 3 : 1);
/** Valores do adversário a partir dos dados do livro: poder de feitiço, mana e feitiços nas características. */
function advMagic(adv) {
  const ft = (n) => (adv.feats || []).find((f) => norm(f.n).startsWith(n))?.t || '';
  const pp = ft('poder de feitico');
  const base = +(pp.match(/(\d+)/) || [])[1] || 0;
  const per = {};
  for (const m of pp.matchAll(/(\d+)\s+para\s+([A-Za-zÀ-ú]+)/g)) per[slug(m[2])] = +m[1];
  const mana = +(ft('mana').match(/(\d+)/) || [])[1] || 0;
  const names = ft('feiticos').replace(/\.$/, '').split(/,|\se\s/).map((x) => x.trim()).filter(Boolean);
  const spells = names.map((n) => C().spells.find((s) => norm(s.name) === norm(n))?.id).filter(Boolean);
  return { sp: base, spBy: per, mana, spells };
}
export function derive(a) {
  const d = a.data || {};
  const tk = tokenOf(a);
  const conds = new Set(tk?.conds || []);
  const condDef = [...conds].reduce((s, k) => s + (DEF_CONDS[k] || 0), 0);
  if (a.kind === 'aadv') {
    const adv = d.adv || {};
    const ab = Object.fromEntries(AB.map((k) => [k, num(adv.abil?.[k])]));
    const mg = advMagic(adv);
    const attacks = (adv.attacks || []).map((x, i) => {
      const rng = /arco|besta|lan[çc]a arcana|arremess|cuspe|rajada|pedra arremessada|azagaia/i.test(x.n);
      const m = String(x.dmg || '').replace(/\s/g, '').match(/^(\d*d\d+)([+-]\d+)?$/);
      return { id: `a${i}`, n: x.n, bonus: num(x.atk), dice: m ? m[1] : x.dmg || '1d6', mod: m ? num(m[2]) : 0, pen: !!x.pen, kind: rng ? 'ranged' : 'melee', range: rng ? (/lan[çc]a arcana/i.test(x.n) ? 16 : 30) : 0, trained: true, arcane: /lan[çc]a arcana/i.test(x.n) };
    });
    return {
      kind: 'aadv', ab, focus: adv.focus || [], def: num(adv.def) + condDef, defBase: num(adv.def), ar: num(adv.ar), speed: num(adv.speed), hpMax: num(d.hp?.max) || num(adv.health) || 1, mpMax: num(d.mp?.max) || mg.mana,
      init: ab.des + focusBonus(adv.focus, 'des', 'Iniciativa'), attacks, spellpower: (s) => mg.spBy[s] || mg.sp || 10 + ab.mag, spells: mg.spells, lvl: 0, conds,
    };
  }
  const ab = Object.fromEntries(AB.map((k) => [k, num(d.abil?.[k])]));
  const armor = C().armor.find((x) => x.id === d.armor && !x.shield) || null;
  const shield = C().armor.find((x) => x.id === d.shield && x.shield) || null;
  const armRank = talentRank(d, 'treinamento-com-armaduras');
  // Armadura do Ladino: armaduras de couro não penalizam o ladino
  const rogueLeather = d.cls === 'ladino' && /^couro/.test(armor?.id || '');
  const trained = !armor || rogueLeather || (armRank >= 1 && ARMOR_TIER(armor.id) === 1) || armRank >= 2;
  const pen = armor && !rogueLeather ? num(armor.pen) : 0;
  const desEff = ab.des - (trained ? 0 : pen);
  const shieldMax = talentRank(d, 'estilo-de-arma-e-escudo') >= 1 ? 99 : 1;
  const def = 10 + desEff + (shield ? Math.min(shieldMax, num(shield.def)) : 0) + num(d.defBonus) + condDef;
  const race = raceKey(d.race);
  const speed = Math.max(0, RACES[race].speed + desEff - (trained ? pen : 0) + num(d.speedBonus));
  const F = d.focus || [];
  const fb = (k, f) => focusBonus(F, k, f);
  const groups = new Set(d.groups || []);
  const attacks = [];
  (d.weapons || []).forEach((w, i) => {
    const g = groupKey(w.group) || 'briga';
    const G = GROUPS[g];
    const tr = groups.has(g);
    const r = RANGES[slug(w.name)] || RANGES[w.base] || null;
    const mm = String(w.dmg || '1d6').replace(/\s/g, '').replace(/–/g, '-').match(/^(\d*d\d+)([+-]\d+)?$/);
    attacks.push({
      id: `w${i}`, n: w.name || 'Arma', group: g, gname: G.n, ab: G.ab, trained: tr, bonus: ab[G.ab] + fb(G.ab, G.n) - (tr ? 0 : 2) + num(w.atkBonus), dice: mm ? mm[1] : '1d6', mod: (mm ? num(mm[2]) : 0) + ab[G.dmgAb || 'for'] + num(w.dmgBonus),
      kind: r ? 'ranged' : 'melee', range: r ? (tr ? r[0] : Math.floor(r[0] / 2)) : 0, longRange: r ? (tr ? r[1] : Math.floor(r[1] / 2)) : 0, reload: r?.[2] || '', half: !tr, str: w.str,
    });
  });
  if (!attacks.some((x) => x.group === 'briga' && /punho/i.test(x.n))) attacks.push({ id: 'punho', n: 'Punho', group: 'briga', gname: 'Briga', ab: 'des', trained: groups.has('briga'), bonus: ab.des + fb('des', 'Briga') - (groups.has('briga') ? 0 : 2), dice: '1d3', mod: ab.for, kind: 'melee', range: 0, half: !groups.has('briga') });
  if (d.cls === 'mago') attacks.unshift({ id: 'lanca', n: 'Lança Arcana', group: 'cajados', gname: 'Magia (Lança Arcana)', ab: 'mag', trained: true, bonus: ab.mag + fb('mag', 'Lança Arcana'), dice: '1d6', mod: ab.mag, kind: 'ranged', range: 16, longRange: 16, arcane: true });
  const lvl = Math.max(1, num(d.lvl) || 1);
  return {
    kind: 'achar', ab, desEff, focus: F, def, defBase: def - condDef, ar: (armor ? num(armor.ar) : 0) + num(d.arBonus), arPenHalf: armRank >= 3, speed, armor, shield, trained, pen, hpMax: num(d.hp?.max) || 1, mpMax: num(d.mp?.max),
    init: desEff + fb('des', 'Iniciativa') + num(d.initBonus), attacks, lvl, race, conds,
    spellpower: (s) => 10 + ab.mag + (s ? fb('mag', SCHOOLS[s]?.n || s) : Math.max(0, ...['criacao', 'entropia', 'espirito', 'primal', 'sangue'].map((x) => fb('mag', SCHOOLS[x].n)))),
    spells: d.spells || [],
  };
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
export function myTarget() {
  const t = S.targets[S.me?.id];
  if (!t) return null;
  const tk = S.world.scenes[t.scene]?.tokens[t.token];
  return tk ? { scene: t.scene, token: tk.id, t: tk, a: S.world.actors[tk.actor], name: S.world.actors[tk.actor]?.name || tk.name } : null;
}
/** Distância em metros entre dois tokens (cada quadrado vale 2 m). */
export function distM(t1, t2) {
  if (!t1 || !t2) return 0;
  const gap = (a, as, b, bs) => Math.max(0, Math.max(a, b) - Math.min(a + as, b + bs));
  const s1 = Math.max(1, t1.size || 1), s2 = Math.max(1, t2.size || 1);
  return Math.max(gap(t1.x, s1, t2.x, s2), gap(t1.y, s1, t2.y, s2)) * 2 + 2;
}
const tokCond = (sc, tok, k, on1) => {
  const t = S.world.scenes[sc]?.tokens[tok];
  if (!t) return;
  const has = (t.conds || []).includes(k);
  if (has === on1) return;
  send('token.update', { scene: sc, id: tok, patch: { conds: on1 ? [...(t.conds || []), k] : (t.conds || []).filter((x) => x !== k) } });
};

// ================================================================ rolagens (3d6: dois normais + o Dado do Dragão)
/** Teste do AGE. O servidor mantém a ordem dos dados: o terceiro d6 é o Dado do Dragão. */
function ageRoll(a, label, mod, meta) {
  send('roll', { actor: a?.name || '', img: imgOf(a), label, expr: `2d6+1d6${exprMod(mod)}`, meta: { da: { age: true, ...meta, actor: a?.id } } });
}
/** Dados de uma rolagem AGE: [d1, d2, dragão], duplo e pontos de façanha. */
export function ageDice(m) {
  const d = (m.roll?.dice || []).filter((x) => x.s === 6 && !x.drop).slice(0, 3).map((x) => x.v);
  const dragon = d[2] || 0;
  const doubles = d.length === 3 && (d[0] === d[1] || d[0] === d[2] || d[1] === d[2]);
  return { d, dragon, doubles, sp: doubles ? dragon : 0 };
}
/** Teste de habilidade (com foco opcional). o: { f: foco, tn, label, why } */
export function rollTest(a, ab, f, o = {}) {
  const D = derive(a);
  const fb = f ? focusBonus(D.focus, ab, f) : 0;
  const guard = D.conds?.has('guarda2') ? -2 : D.conds?.has('guarda1') ? -1 : 0;
  const mod = D.ab[ab] + fb + guard + num(o.bonus);
  ageRoll(a, o.label || `${ABN[ab]}${f ? ` (${f})` : ''}${o.tn ? ` — NA ${o.tn}` : ''}`, mod, { k: 'test', ab, f: f || '', tn: o.tn || 0, opp: o.opp || null, resist: o.resist || null, sp0: o.noSP ? 0 : 1, kind: o.kind || '' });
}
export function rollInit(a, cid) {
  const D = derive(a);
  ageRoll(a, 'Iniciativa — Destreza (Iniciativa)', D.init, { k: 'init', noSP: true }, cid);
  void cid;
}
function rollInitFor(a, cid) {
  const D = derive(a);
  send('roll', { actor: a.name, img: imgOf(a), label: 'Iniciativa — Destreza (Iniciativa)', expr: `2d6+1d6${exprMod(D.init)}`, meta: { da: { age: true, k: 'init', actor: a.id }, init: { cid } } });
}
/** Ataque contra a Defesa do alvo mirado. o: { charge, allout, aim } */
export function rollAttack(a, atk, o = {}) {
  const tg = o.target !== undefined ? o.target : myTarget();
  const me = tokenOf(a);
  const D = derive(a);
  const tD = tg?.a && isDAActor(tg.a) ? derive(tg.a) : null;
  let bonus = atk.bonus;
  const why = [];
  if (o.charge) { bonus += 1; why.push('Carga +1'); }
  if (D.conds.has('mirando')) { bonus += 1; why.push('Mirar +1'); if (me) tokCond(viewSceneId(), me.id, 'mirando', false); }
  if (D.conds.has('insultado')) { bonus -= 1; why.push('Insultado −1'); }
  if (D.conds.has('guarda1')) { bonus -= 1; why.push('Guarda −1'); }
  if (D.conds.has('guarda2')) { bonus -= 2; why.push('Guarda −2'); }
  if (tg?.t?.conds?.includes('derrubado') && atk.kind === 'melee') { bonus += 1; why.push('alvo derrubado +1'); }
  if (atk.kind === 'ranged' && tg?.t && me) {
    const dist = distM(me, tg.t);
    if (atk.longRange && dist > atk.range && dist <= atk.longRange) { bonus -= 2; why.push('alcance longo −2'); }
    else if (atk.longRange && dist > atk.longRange) why.push('fora de alcance');
  }
  if (!atk.trained) why.push('sem treino no grupo: −2 e metade do dano');
  if (o.allout && me) tokCond(viewSceneId(), me.id, 'ataquetotal', true);
  ageRoll(a, `${atk.n} — ataque${tg ? ` contra ${tg.name}` : ''}${o.charge ? ' (carga)' : o.allout ? ' (ataque total)' : ''}`, bonus, {
    k: 'atk', atk: atk.id, n: atk.n, to: tg?.token, scene: tg?.scene, tname: tg?.name, def: tD?.def, from: me?.id || null, why,
    dice: atk.dice, mod: atk.mod + (o.allout ? 1 : 0), half: !!atk.half, pen: !!atk.pen, kind: atk.kind, arcane: !!atk.arcane, group: atk.group,
  });
}
/** Dano: dados da arma + Força (ou Percepção nos arcos); façanhas somam dados. */
export function rollDamage(a, o) {
  const extra = (o.extra || []).filter(Boolean);
  const expr = [o.dice || '1d6', ...extra].join('+') + exprMod(o.mod || 0);
  send('roll', { actor: a?.name || '', img: imgOf(a), label: `${o.n} — dano${o.pen ? ' penetrante' : ''}${o.half ? ' (metade: sem treino)' : ''}`, expr, meta: { da: { k: 'dmg', actor: a?.id, n: o.n, to: o.to, scene: o.scene, tname: o.tname, pen: !!o.pen, half: !!o.half, arHalf: !!o.arHalf, from: o.from || null, for: o.for || null, spell: o.spell || null, heal: !!o.heal } } });
}

// ================================================================ feitiços
export const spellById = (id) => C().spells.find((s) => s.id === id);
export function castSpell(a, id) {
  const sp = spellById(id);
  if (!sp) return toast('Feitiço não encontrado nos livros desta mesa', 'err');
  const D = derive(a);
  const cur = num(a.data.mp?.cur);
  if (sp.mp > cur) return toast(`Mana insuficiente: ${sp.name} custa ${sp.mp} PM (você tem ${cur})`, 'err');
  if (sp.mp) setA(a, 'data.mp.cur', cur - sp.mp);
  const fb = focusBonus(D.focus, 'mag', SCHOOLS[sp.school]?.n || '');
  const tg = myTarget();
  const me = tokenOf(a);
  const pen = D.conds.has('insultado') ? -1 : 0;
  ageRoll(a, `${sp.name} — feitiço (NA ${sp.tn})`, D.ab.mag + fb + pen, {
    k: 'spell', spell: sp.id, n: sp.name, tn: sp.tn, school: sp.school, mp: sp.mp, sp: D.spellpower(sp.school), to: tg?.token, scene: tg?.scene, tname: tg?.name, from: me?.id || null,
  });
}

// ================================================================ dano e cura
export function applyDamage(a, v, o = {}) {
  if (!a || !isDAActor(a)) return;
  const D = derive(a);
  const ar = o.pen ? (D.arPenHalf ? Math.floor(D.ar / 2) : 0) : o.arHalf ? Math.floor(D.ar / 2) : D.ar;
  const raw = Math.max(0, Math.floor(v));
  const dmg = o.raw ? raw : Math.max(0, raw - ar);
  const cur = num(a.data.hp?.cur);
  const now = Math.max(0, cur - dmg);
  setA(a, 'data.hp.cur', now);
  const tk = tokenOf(a);
  if (now === 0 && cur > 0 && tk) {
    const sid = viewSceneId();
    if (a.kind === 'achar') {
      tokCond(sid, tk.id, 'moribundo', true);
      say(a, `${a.name} cai com Saúde 0 e está MORIBUNDO: morre em ${2 + D.ab.con} rodadas (2 + Constituição) sem cura.`);
    } else {
      tokCond(sid, tk.id, 'morto', true);
    }
  }
  return dmg;
}
export function applyHeal(a, v) {
  if (!a || !isDAActor(a)) return;
  const D = derive(a);
  const cur = num(a.data.hp?.cur);
  const now = Math.min(D.hpMax, cur + Math.max(0, Math.floor(v)));
  setA(a, 'data.hp.cur', now);
  const tk = tokenOf(a);
  if (now > 0 && tk?.conds?.some((c) => c === 'moribundo' || c === 'morto' || c === 'inconsciente')) send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: tk.conds.filter((c) => !['moribundo', 'morto', 'inconsciente'].includes(c)) } });
}

// ================================================================ cartões do chat
const STUNT_FX = {
  'golpe-poderoso': { dice: '1d6' }, 'golpe-letal': { dice: '2d6' }, 'penetrar-armadura': { arHalf: true },
  'feitico-poderoso': { dice: '1d6' }, 'feitico-pujante': { spBonus: 1 },
};
/** Façanhas já escolhidas para uma mensagem (outra mensagem do chat aponta para ela). */
export const stuntsOf = (id) => S.world.chat.filter((x) => x.meta?.da?.k === 'stunts' && x.meta.da.for === id).flatMap((x) => x.meta.da.list || []);
const applied = (id) => S.world.chat.some((x) => x.meta?.da?.k === 'applied' && x.meta.da.for === id);
const resistOf = (id) => S.world.chat.filter((x) => x.meta?.da?.k === 'test' && x.meta.da.resist?.for === id);
const stuntTable = (k) => {
  const st = C().stunts || {};
  if (k === 'atk') return [['Façanhas de combate', st.combate || []]];
  if (k === 'spell') return [['Façanhas de magia', st.magia || []], ['Avançadas', st.magia_avancada || []], ['Criação', st.magia_criacao || []], ['Entropia', st.magia_entropia || []], ['Espírito', st.magia_espirito || []], ['Primal', st.magia_primal || []]];
  return [['Exploração', st.exploracao || []], ['Interpretação', st.interpretacao || []]];
};
const costMin = (c) => +(String(c).match(/\d+/) || [0])[0];
const owns = (k) => { const a = S.world.actors[k.actor]; return isGM() || (a && a.owner === S.me?.id); };

const isAgeExpr = (m) => /^2d6\+1d6/.test(m.roll?.expr || '');
export function daMsgExtra(m) {
  const k0 = m.meta?.da;
  // rolagem rápida "3d6" do chat (2d6+1d6): mostra o Dado do Dragão e o duplo
  const k = k0 || (isAgeExpr(m) ? { age: true, k: 'test' } : null);
  if (!k) return '';
  if (k.k === 'stunts') return `<div class="dax-st">${(k.list || []).map((s) => `<span>${esc(s.n)} <b>${esc(String(s.c))}</b></span>`).join('')}</div>`;
  if (!m.roll) return '';
  const R = ageDice(m);
  const total = m.roll.total;
  let out = '';
  const sp = R.sp && k.k !== 'init' && k.k !== 'dmg' ? R.sp : 0;
  const success = k.k === 'atk' ? (k.def != null ? total >= k.def : null) : k.k === 'spell' ? total >= k.tn : k.tn ? total >= k.tn : k.resist ? total >= k.resist.sp : null;
  if (k.age) out += `<div class="dax-dd"><i class="ddie">${R.dragon}</i><span>Dado do Dragão</span>${R.doubles ? `<b class="dax-dbl">DUPLO${sp && success !== false ? ` · ${sp} PF` : ''}</b>` : ''}</div>`;
  if (k.why?.length) out += `<div class="notes">${k.why.map((w) => `<span>${esc(w)}</span>`).join('')}</div>`;
  if (k.k === 'atk') {
    const hit = success;
    out += `<div class="tbl ${hit === true ? 'crit' : hit === false ? 'miss' : ''}"><b>${hit === true ? 'ACERTOU' : hit === false ? 'ERROU' : 'ATAQUE'}${k.tname ? ` — ${esc(k.tname)}` : ''}</b>${k.def != null && (isGM() || owns(k)) ? `contra Defesa ${k.def}` : k.def == null ? 'sem alvo: compare com a Defesa' : ''}</div>`;
    if (hit !== false && owns(k)) {
      const ch = stuntsOf(m.id);
      const extra = ch.map((s) => STUNT_FX[s.id]?.dice).filter(Boolean);
      out += `<div class="dax-btns"><button data-dadmg="${m.id}" class="primary">${I.sword} Rolar dano <small>${esc([k.dice, ...extra].join('+'))}${k.mod ? sg(k.mod) : ''}</small></button></div>`;
    }
    if (hit !== false && sp) out += stuntPicker(m, k, sp);
  } else if (k.k === 'spell') {
    const sc = SCHOOLS[k.school];
    const ok = success;
    const sp0 = spellById(k.spell);
    out += `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'FEITIÇO LANÇADO' : 'O FEITIÇO SE DESVANECE'}</b>NA ${k.tn} · ${k.mp} PM gastos · poder de feitiço ${k.sp + stuntsOf(m.id).reduce((s, x) => s + (x.id === 'feitico-pujante' ? num(x.v) || 1 : 0), 0)}</div>`;
    if (sp0) out += `<details class="dax-spell" style="--sc:${sc?.c || '#c9a227'}"><summary><i>${sc?.i || '✦'}</i>${esc(sc?.n || '')} · ${esc(sp0.type)} · ${esc(sp0.time)}${sp0.test && sp0.test !== 'nenhum' ? ` · resiste: ${esc(sp0.test)}` : ''}</summary><p>${esc(sp0.text)}</p></details>`;
    if (ok && sp0 && owns(k)) {
      const dm = spellDamage(sp0), hl = spellHeal(sp0), ar = spellArea(sp0), ts = spellTest(sp0);
      const btn = [];
      if (dm) btn.push(`<button data-daspdmg="${m.id}" class="primary">${I.flame} Dano <small>${esc(dm.d)}${dm.plus ? ` + ${dm.plus === 'mag' ? 'Magia' : dm.plus === 'von' ? 'Vontade' : dm.plus}` : ''}${dm.pen ? ' pen.' : ''}</small></button>`);
      if (hl) btn.push(`<button data-daspheal="${m.id}" class="primary">${I.heart} Cura <small>${esc(hl.d)}${hl.plus ? ` + ${hl.plus === 'mag' ? 'Magia' : 'Vontade'}` : ''}</small></button>`);
      if (ar) btn.push(`<button data-daarea="${m.id}">${I.target} Área: ${ar.geo === 'circle' ? 'raio' : 'cone'} ${ar.len} m</button>`);
      if (btn.length) out += `<div class="dax-btns">${btn.join('')}</div>`;
      void ts;
    }
    if (ok && sp0 && spellTest(sp0) && k.to) {
      const rs = resistOf(m.id);
      out += rs.length ? rs.map((r) => `<div class="tbl ${r.roll.total >= r.meta.da.resist.sp ? 'miss' : 'crit'}"><b>${esc(r.actor || '')} ${r.roll.total >= r.meta.da.resist.sp ? 'RESISTIU' : 'NÃO RESISTIU'}</b>${r.roll.total} contra ${r.meta.da.resist.sp}</div>`).join('')
        : `<div class="dax-btns"><button data-daresist="${m.id}">${I.shield} ${esc(k.tname || 'Alvo')}: teste de ${esc(spellTest(sp0).f)} contra ${k.sp}</button></div>`;
    }
    if (ok && sp) out += stuntPicker(m, k, sp);
  } else if (k.k === 'dmg') {
    const total2 = k.half ? Math.floor(total / 2) : total;
    const tg = k.to && S.world.scenes[k.scene]?.tokens[k.to];
    const ta = tg && S.world.actors[tg.actor];
    const TD = ta && isDAActor(ta) ? derive(ta) : null;
    if (k.heal) {
      out += `<div class="tbl crit"><b>CURA ${total2}</b>${ta ? esc(ta.name) : ''}</div>`;
      if (ta && (isGM() || canControl(ta)) && !applied(m.id)) out += `<div class="dax-btns"><button data-daheal="${m.id}" class="primary">${I.heart} Curar ${total2}</button></div>`;
    } else {
      const ar = TD ? (k.pen ? (TD.arPenHalf ? Math.floor(TD.ar / 2) : 0) : k.arHalf ? Math.floor(TD.ar / 2) : TD.ar) : null;
      const fin = ar == null ? total2 : Math.max(0, total2 - ar);
      out += `<div class="tbl dmgto"><b>${k.half ? `METADE: ${total2}` : `DANO ${total2}`}${k.pen ? ' · PENETRANTE' : ''}${ta ? ` — ${esc(ta.name)}` : ''}</b>${TD && (isGM() || canControl(ta)) ? `Armadura ${ar}${k.arHalf ? ' (metade)' : ''} → <b>${fin}</b> de dano` : ''}</div>`;
      if (ta && (isGM() || canControl(ta))) out += applied(m.id) ? '<div class="hint">Dano aplicado.</div>' : `<div class="dax-btns"><button data-daapply="${m.id}" class="primary">${I.skull} Aplicar ${fin}</button>${fin !== total2 ? `<button data-daapply="${m.id}" data-raw="1" title="Sem descontar a armadura">Aplicar ${total2} (ignorar armadura)</button>` : ''}</div>`;
    }
  } else if (k.k === 'test') {
    if (k.tn) out += `<div class="tbl ${success ? 'crit' : 'miss'}"><b>${success ? 'SUCESSO' : 'FALHA'}</b>NA ${k.tn}</div>`;
    if (k.resist) out += `<div class="tbl ${success ? 'crit' : 'miss'}"><b>${success ? 'RESISTIU' : 'NÃO RESISTIU'}</b>contra o poder de feitiço ${k.resist.sp}</div>`;
    if (sp && success !== false && !k.resist) out += stuntPicker(m, k, sp);
  } else if (k.k === 'init') {
    out += '<div class="hint">Iniciativa: números duplos não geram façanhas.</div>';
  }
  return out;
}
/** Escolha das façanhas no cartão: o jogador marca até gastar os PF e confirma. */
function stuntPicker(m, k, sp) {
  const chosen = stuntsOf(m.id);
  if (chosen.length) return `<div class="dax-st"><small>Façanhas (${chosen.reduce((s, x) => s + num(x.c), 0)}/${sp} PF):</small>${chosen.map((s) => `<span>${esc(s.n)} <b>${esc(String(s.c))}</b></span>`).join('')}</div>`;
  if (!owns(k)) return `<div class="dax-st"><small>${sp} ${sp === 1 ? "ponto" : "pontos"} de façanha para gastar…</small></div>`;
  return `<details class="dax-pick" data-pick="${m.id}" data-sp="${sp}"><summary>${I.star} Gastar ${sp} ${sp === 1 ? "ponto" : "pontos"} de façanha</summary>
    ${stuntTable(k.k).filter(([, L]) => L.length).map(([h, L]) => `<h6>${esc(h)}</h6>${L.map((s) => `<label class="dax-sti" title="${esc(s.t)}"><input type="checkbox" data-stid="${slug(s.n)}" data-c="${costMin(s.cost)}" data-n="${esc(s.n)}"${/\+|a \d/.test(String(s.cost)) ? ' data-var="1"' : ''}><b>${costMin(s.cost)}${/\+|a/.test(String(s.cost)) ? '+' : ''}</b><span>${esc(s.n)}</span><small>${esc(s.t)}</small></label>`).join('')}`).join('')}
    <div class="dax-btns"><span class="dax-left">${sp} PF</span><button data-dastunt="${m.id}" class="primary">Usar façanhas</button></div></details>`;
}

export function daChatClick(e) {
  const pick = e.target.closest('.dax-pick');
  if (pick && e.target.matches('input[type=checkbox]')) {
    const sp = +pick.dataset.sp;
    const used = [...pick.querySelectorAll('input:checked')].reduce((s, x) => s + +x.dataset.c, 0);
    if (used > sp) { e.target.checked = false; toast(`Só ${sp} PF`, 'err'); }
    const left = pick.querySelector('.dax-left');
    if (left) left.textContent = `${sp - [...pick.querySelectorAll('input:checked')].reduce((s, x) => s + +x.dataset.c, 0)} PF restantes`;
    return true;
  }
  const b = e.target.closest('button');
  if (!b) return false;
  const ds = b.dataset;
  const id = ds.dadmg || ds.daspdmg || ds.daspheal || ds.daarea || ds.daresist || ds.daapply || ds.daheal || ds.dastunt;
  if (!id) return false;
  const m = S.world.chat.find((x) => x.id === id);
  const k = m?.meta?.da;
  if (!k) return true;
  const a = S.world.actors[k.actor];
  const ch = stuntsOf(id);
  if (ds.dastunt) {
    const pk = b.closest('.dax-pick');
    const sp = +pk.dataset.sp;
    let list = [...pk.querySelectorAll('input:checked')].map((x) => ({ id: x.dataset.stid, n: x.dataset.n, c: +x.dataset.c }));
    // custo variável (Escaramuça 1+, Feitiço Pujante 1 a 3): sobra de PF vai para a primeira façanha variável
    const used = list.reduce((s, x) => s + x.c, 0);
    const vr = [...pk.querySelectorAll('input:checked[data-var]')][0];
    if (vr && used < sp) { const x = list.find((y) => y.id === vr.dataset.stid); const add = x.id === 'feitico-pujante' ? Math.min(3 - x.c, sp - used) : sp - used; x.c += add; x.v = x.c; }
    if (!list.length) return toast('Marque ao menos uma façanha', 'err'), true;
    send('chat', { actor: a?.name || '', img: imgOf(a), text: `usa façanhas: ${list.map((x) => `${x.n} (${x.c} PF)`).join(', ')}.`, meta: { da: { k: 'stunts', for: id, list, actor: k.actor } } });
    stuntEffects(a, k, list, m);
    return true;
  }
  if (ds.dadmg && a) {
    const extra = ch.map((s) => STUNT_FX[s.id]?.dice).filter(Boolean);
    rollDamage(a, { n: k.n, dice: k.dice, mod: k.mod, extra, to: k.to, scene: k.scene, tname: k.tname, pen: k.pen, half: k.half, arHalf: ch.some((s) => s.id === 'penetrar-armadura'), from: k.from, for: id });
    return true;
  }
  if ((ds.daspdmg || ds.daspheal) && a) {
    const sp = spellById(k.spell);
    const D = derive(a);
    const x = ds.daspdmg ? spellDamage(sp) : spellHeal(sp);
    if (!x) return true;
    const plus = x.plus === 'mag' ? D.ab.mag : x.plus === 'von' ? D.ab.von : num(x.plus);
    const extra = ds.daspdmg ? ch.map((s) => STUNT_FX[s.id]?.dice).filter(Boolean) : [];
    rollDamage(a, { n: sp.name, dice: x.d, mod: plus, extra, to: k.to, scene: k.scene, tname: k.tname, pen: !!x.pen, heal: !!ds.daspheal, from: k.from, for: id, spell: sp.id });
    return true;
  }
  if (ds.daarea) {
    const ar = spellArea(spellById(k.spell));
    if (ar) { V.tpl.geo = ar.geo; V.tpl.lancer = false; V.tpl.len = ar.len; setTool('template'); toast(`Clique no mapa para colocar a área (${ar.geo === 'circle' ? 'raio' : 'cone'} de ${ar.len} m)`); }
    return true;
  }
  if (ds.daresist) {
    const tk = S.world.scenes[k.scene]?.tokens[k.to];
    const ta = tk && S.world.actors[tk.actor];
    if (!ta || !isDAActor(ta)) return toast('O alvo não está no mapa', 'err'), true;
    if (!(isGM() || canControl(ta))) return toast('Quem rola é o Mestre ou o dono do alvo', 'err'), true;
    const ts = spellTest(spellById(k.spell));
    const pj = ch.reduce((s, x) => s + (x.id === 'feitico-pujante' ? num(x.v) || num(x.c) : 0), 0);
    rollTest(ta, ts.ab, ts.f, { label: `Resistir a ${k.n} — ${ABN[ts.ab]} (${ts.f}) contra ${k.sp + pj}`, resist: { for: id, sp: k.sp + pj }, noSP: true });
    return true;
  }
  if (ds.daapply || ds.daheal) {
    const tk = S.world.scenes[k.scene]?.tokens[k.to];
    const ta = tk && S.world.actors[tk.actor];
    if (!ta) return toast('O alvo não está mais no mapa', 'err'), true;
    const total = k.half ? Math.floor(m.roll.total / 2) : m.roll.total;
    if (ds.daheal) { applyHeal(ta, total); send('chat', { actor: ta.name, img: imgOf(ta), text: `recupera ${total} de Saúde.`, meta: { da: { k: 'applied', for: id } } }); return true; }
    const dmg = applyDamage(ta, total, { pen: k.pen, arHalf: k.arHalf, raw: !!ds.raw });
    send('chat', { actor: ta.name, img: imgOf(ta), text: `sofre ${dmg} de dano.`, meta: { da: { k: 'applied', for: id } } });
    return true;
  }
  return true;
}
/** Efeitos automáticos das façanhas: Derrubar, Postura Defensiva, Escudo de Mana, Tomar a Iniciativa, Habilidoso. */
function stuntEffects(a, k, list) {
  const ids = new Set(list.map((x) => x.id));
  const sid = k.scene || viewSceneId();
  // efeitos no alvo (Derrubar) ficam com o Mestre: o jogador não pode mexer no token do inimigo (onChat)
  if (isGM() && ids.has('derrubar') && k.to) tokCond(sid, k.to, 'derrubado', true);
  if ((ids.has('postura-defensiva') || ids.has('escudo-de-mana')) && k.from) tokCond(viewSceneId(), k.from, 'postura', true);
  if (ids.has('feitico-habilidoso') && a) setA(a, 'data.mp.cur', Math.min(num(a.data.mp?.max), num(a.data.mp?.cur) + 1));
  if (ids.has('tomar-a-iniciativa') && a) {
    const cb = S.world.combat;
    const me = cb.active && cb.list.find((c) => S.world.scenes[c.scene]?.tokens[c.token]?.actor === a.id);
    if (me) send('combat.init', { id: me.id, init: Math.max(...cb.list.map((c) => num(c.init))) + 1 });
  }
}

// ================================================================ HUD do token
const HUD = { cat: null };
const hpCls = (cur, max) => (cur <= 0 ? 'down' : cur <= max / 4 ? 'crit' : cur <= max / 2 ? 'hurt' : 'ok');
const hrow = (attrs, ic, name, sub, right, extra = '') => `<div class="hrow"><button class="hmain" ${attrs}>${ic ? `<span class="hic">${ic}</span>` : ''}<span class="htx"><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span>${right ? `<span class="hrt">${right}</span>` : ''}</button>${extra}</div>`;
const allTalents = (d) => [...(d.talents || []).map((t) => ({ ...t, x: C().talents.find((y) => y.id === t.id) })), ...(d.spec || []).map((t) => ({ ...t, x: C().specializations.find((y) => y.id === t.id), spec: true }))].filter((t) => t.x);
const DEG = { novato: 'Novato', experiente: 'Experiente', mestre: 'Mestre' };
export function daHudHTML(t, a) {
  const ctl = isGM() || canControl(a);
  const D = a && isDAActor(a) ? derive(a) : null;
  const d = a?.data;
  const show = !!D && (isGM() || !!a.owner);
  const cats = [];
  if (D && ctl) {
    cats.push(['atk', 'Ataques', 'sword']);
    if (D.spells.length) cats.push(['spell', 'Feitiços', 'sparkle']);
    cats.push(['chk', 'Testes', 'dice']);
    if (a.kind === 'achar' && allTalents(d).length) cats.push(['tal', 'Talentos', 'star']);
    if (a.kind === 'aadv' && (d.adv?.feats || []).length) cats.push(['tal', 'Habilidades', 'star']);
  }
  cats.push(['cond', 'Condições', 'aura']);
  if (D && ctl) cats.push(['turn', 'Turno', 'hourglass']);
  cats.push(['more', 'Mais', 'dots']);
  if (HUD.cat && !cats.some(([k]) => k === HUD.cat)) HUD.cat = null;
  const cur = num(d?.hp?.cur), max = D?.hpMax || 1;
  const mpc = num(d?.mp?.cur), mpm = D?.mpMax || 0;
  const art = a?.img || t.img || '';
  const cls = CLASSES[d?.cls];
  const sub = !a ? '' : a.kind === 'aadv' ? `${esc(d.adv?.kind || 'Adversário')}${d.adv?.threat ? ` · ameaça ${esc(d.adv.threat)}` : ''}` : `Nível ${D?.lvl || 1} · ${esc(cls?.n || 'sem classe')}${d.bgName ? ` · ${esc(d.bgName)}` : ''}`;
  const conds = (t.conds || []).filter((c) => CONDITIONS[c]);
  return `<div class="dhud dahud">
    <div class="dhud-top">
      <div class="dhud-por" style="${art ? `background-image:url('${esc(art)}')` : ''};border-color:${esc(t.color || '#b8322a')}">${art ? '' : esc((a?.name || t.name || '?').slice(0, 1))}</div>
      <div class="dhud-name"><b>${esc(a?.name || t.name)}</b><small>${sub}</small>${conds.length ? `<div class="dhud-conds">${conds.map((c) => `<i title="${esc(CONDITIONS[c].n)}">${CONDITIONS[c].i}</i>`).join('')}</div>` : ''}</div>
      ${show ? `<div class="dhud-hp ${hpCls(cur, max)}"><div class="hpbar"><i class="fill" style="width:${Math.max(0, Math.min(100, (cur / max) * 100))}%"></i><span>${cur}<small>/${max}</small></span></div>
          ${mpm ? `<div class="hpbar mp"><i class="fill" style="width:${Math.max(0, Math.min(100, (mpc / mpm) * 100))}%"></i><span>${mpc}<small>/${mpm} PM</small></span></div>` : ''}
          ${ctl ? `<div class="hpq-row"><button data-ahp="-1" title="Dano (valor do campo, ou 1). Shift: ignora a armadura">−</button><input type="number" class="hpq" placeholder="±" title="Digite e Enter: negativo = dano direto, positivo = cura"><button data-ahp="1" title="Cura (valor do campo, ou 1)">+</button></div>` : ''}</div>
        <div class="dhud-vit"><span title="Defesa">${I.shield}<b>${D.def}</b></span><span title="Armadura">${I.armor}<b>${D.ar}</b></span><span title="Velocidade (m)">${I.boot}<b>${D.speed}</b></span></div>` : ''}
    </div>
    <div class="dhud-cats">${cats.map(([k, n, ic]) => `<button data-acat="${k}" class="${HUD.cat === k ? 'on' : ''}">${I[ic]}<span>${n}</span></button>`).join('')}</div>
    ${HUD.cat ? `<div class="dhud-pop" data-cat="${HUD.cat}">${hudPop(HUD.cat, t, a, D, ctl)}</div>` : ''}
  </div>`;
}
const ACTIONS = [
  ['allout', 'Ataque total', 'Principal: corpo-a-corpo com +1 de dano; −1 em Defesa até o seu próximo turno.'],
  ['charge', 'Carga', 'Principal: move até metade da Velocidade e ataca com +1.'],
  ['defend', 'Defesa', 'Principal: +2 em Defesa até o início do seu próximo turno.'],
  ['run', 'Corrida', 'Principal: move até o dobro da Velocidade.'],
  ['heal', 'Curar', 'Principal: ASTÚCIA (CURA) NA 11 num aliado adjacente: recupera Dado do Dragão + Astúcia.'],
  ['aim', 'Mirar', 'Menor: +1 no próximo ataque.'],
  ['guard1', 'Erguer a guarda +1', 'Menor: +1 em Defesa e −1 nos testes até o fim da rodada.'],
  ['guard2', 'Erguer a guarda +2', 'Menor: +2 em Defesa e −2 nos testes até o fim da rodada.'],
];
function hudPop(cat, t, a, D, ctl) {
  const d = a?.data;
  if (cat === 'atk' && D) {
    const kindIc = (x) => (x.arcane ? I.wand : x.kind === 'ranged' ? I.bow : x.group === 'briga' ? I.fist : I.sword);
    return `<h6>Armas</h6>${D.attacks.map((x) => hrow(`data-aatk="${esc(x.id)}"`, kindIc(x), esc(x.n), `${esc(x.gname || '')}${x.range ? ` · ${x.range}${x.longRange && x.longRange !== x.range ? `/${x.longRange}` : ''} m` : ''}${x.trained === false ? ' · sem treino' : ''}${x.reload ? ` · recarga ${x.reload}` : ''}`, `<em>${sg(x.bonus)}</em><small>${esc(x.dice)}${x.mod ? sg(x.mod) : ''}${x.pen ? ' pen.' : ''}</small>`, `<button class="hside" data-acharge="${esc(x.id)}" title="Carga: move até metade da Velocidade e ataca com +1">${I.boot}</button>`)).join('')}
      <p class="hint">Mire o alvo (T ou clique direito) antes: o resultado compara com a Defesa. Números duplos num acerto dão pontos de façanha (o valor do Dado do Dragão).</p>`;
  }
  if (cat === 'spell' && D) {
    const L = D.spells.map(spellById).filter(Boolean).sort((x, y) => x.school.localeCompare(y.school) || x.name.localeCompare(y.name));
    const mp = num(d.mp?.cur);
    return `<div class="hcast">Poder de feitiço <b>${D.spellpower('')}</b> · Mana <b>${mp}/${D.mpMax}</b></div>` + Object.keys(SCHOOLS).filter((s) => L.some((x) => x.school === s)).map((s) => `<h6 style="color:${SCHOOLS[s].c}">${SCHOOLS[s].i} ${SCHOOLS[s].n}</h6>${L.filter((x) => x.school === s).map((x) => hrow(`data-acast="${esc(x.id)}" ${x.mp > mp ? 'disabled' : ''}`, `<i class="sdot" style="background:${SCHOOLS[s].c}"></i>`, esc(x.name), `${esc(x.type)} · ${esc(x.time)} · NA ${x.tn}`, `<em>${x.mp} PM</em>`, `<button class="hside" data-aspinfo="${esc(x.id)}" title="Descrição">${I.info}</button>`)).join('')}`).join('');
  }
  if (cat === 'chk' && D) {
    const fs = D.focus.slice().sort((x, y) => AB.indexOf(x.ab) - AB.indexOf(y.ab) || x.f.localeCompare(y.f));
    return `<h6>Habilidades</h6><div class="hgrid">${AB.map((k) => `<button data-achk="${k}"><span>${ABN[k]}</span><b>${sg(D.ab[k])}</b></button>`).join('')}</div>
      ${fs.length ? `<h6>Focos</h6><div class="hgrid sk">${fs.map((f) => `<button data-achk="${f.ab}" data-af="${esc(f.f)}" class="p1"><span>${esc(f.f)} <small>${ABS[f.ab]}</small></span><b>${sg(D.ab[f.ab] + (f.lvl >= 2 ? 3 : 2))}</b></button>`).join('')}</div>` : ''}
      <div class="hgrid"><button data-ainit="1"><span>${I.bolt} Iniciativa</span><b>${sg(D.init)}</b></button></div>
      <p class="hint">Teste: 3d6 + habilidade (+2 com o foco). O dado vermelho é o Dado do Dragão.</p>`;
  }
  if (cat === 'tal' && a) {
    if (a.kind === 'aadv') return (d.adv?.feats || []).map((f, i) => hrow(`data-afeat="${i}"`, I.star, esc(f.n), esc(String(f.t).slice(0, 90)), '')).join('');
    return allTalents(d).map((x, i) => hrow(`data-atal="${i}"`, x.spec ? I.crown : I.star, esc(x.x.name), `${DEG[x.deg] || 'Novato'}${x.spec ? ' · especialização' : ''}`, '')).join('') + '<p class="hint">Clique para mostrar o texto do talento no chat.</p>';
  }
  if (cat === 'cond') {
    return `<div class="hconds2">${Object.entries(CONDITIONS).map(([k, x]) => `<button data-acond="${k}" class="${t.conds?.includes(k) ? 'on' : ''}" title="${esc(x.d)}" ${ctl ? '' : 'disabled'}><i>${x.i}</i><span>${esc(x.n)}</span></button>`).join('')}</div>`;
  }
  if (cat === 'turn' && D) {
    const cb = S.world.combat;
    const ent = cb.active && cb.list.find((c) => c.token === t.id);
    const onTurn = !!ent && cb.cur === ent.id;
    return `${onTurn ? `<div class="hgrid"><button data-aendturn="1" class="hend"><span>${I.check} Encerrar o turno</span><b>rodada ${cb.round || 1}</b></button></div>` : ''}
      <h6>Ações deste turno <small>uma principal e uma menor, ou duas menores</small></h6><div class="hturn">${[['P', 'Principal'], ['m1', 'Menor'], ['m2', 'Menor (2ª)']].map(([c, n]) => `<button data-aturn="${c}" class="${t.acts?.includes(c) ? 'used' : ''}">${n}<small>${t.acts?.includes(c) ? 'usada' : 'disponível'}</small></button>`).join('')}</div>
      <h6>Ações de combate</h6>${ACTIONS.map(([k, n, x]) => hrow(`data-aact="${k}"`, I.bolt, n, x, '')).join('')}
      <div class="hgrid"><button data-ainit="1"><span>${I.bolt} Rolar iniciativa</span><b>${sg(D.init)}</b></button>${ent ? '' : isGM() ? '<button data-cmd="combat"><span>+ Entrar no combate</span><b></b></button>' : ''}</div>
      ${a.kind === 'achar' ? `<h6>Descanso</h6><div class="hgrid"><button data-arest="1"><span>${I.campfire} Descansar (Saúde e mana)</span><b></b></button></div>` : ''}`;
  }
  if (cat === 'more') {
    return `<div class="hgrid">${a ? `<button data-cmd="sheet"><span>${I.scroll} Abrir ficha</span><b></b></button>` : ''}<button data-cmd="target" class="${V.target === t.id ? 'on' : ''}"><span>${I.target} ${V.target === t.id ? 'Mirado (tirar)' : 'Mirar neste token'}</span><b></b></button>
      ${isGM() ? `<button data-cmd="hide"><span>${I.eye} ${t.hidden ? 'Revelar aos jogadores' : 'Ocultar dos jogadores'}</span><b></b></button><button data-cmd="combat"><span>${I.sword} + Combate</span><b></b></button>` : ''}
      ${ctl ? `<button data-cmd="del" class="danger"><span>${I.x} Remover do mapa</span><b></b></button>` : ''}</div>
      ${isGM() ? `<div class="row hmore"><label class="fld"><span>TAMANHO</span><select data-cmd="size">${[[1, 'Normal'], [2, 'Grande (2×2)'], [3, 'Enorme (3×3)'], [4, 'Colossal (4×4)']].map(([s, n]) => `<option value="${s}" ${+t.size === s ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="fld"><span>COR</span><input type="color" data-cmd="color" value="${/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#b8322a'}"></label></div>` : ''}`;
  }
  return '';
}
function redrawHud(t, a) {
  const el = document.getElementById('hud');
  if (el && t) el.innerHTML = daHudHTML(t, a);
}
export function showSpell(id) {
  const sp = spellById(id);
  if (!sp) return;
  import('./da-comp.js').then((c) => c.spellDialog(sp));
}
export function daHudClick(e, t, a) {
  const b = e.target.closest('button');
  if (!b) return false;
  const ds = b.dataset;
  const sid = viewSceneId();
  if (ds.acat) { HUD.cat = HUD.cat === ds.acat ? null : ds.acat; redrawHud(t, a); return true; }
  if (ds.acond) {
    if (!(isGM() || canControl(a))) return true;
    tokCond(sid, t.id, ds.acond, !t.conds?.includes(ds.acond));
    return true;
  }
  if (!a) return false;
  if (ds.ahp) {
    const inp = b.parentElement.querySelector('.hpq');
    const v = Math.abs(parseInt(inp?.value, 10) || 1);
    if (+ds.ahp < 0) applyDamage(a, v, { raw: true }); else applyHeal(a, v);
    if (inp) inp.value = '';
    return true;
  }
  const D = derive(a);
  if (ds.aatk || ds.acharge) { const atk = D.attacks.find((x) => x.id === (ds.aatk || ds.acharge)); if (atk) rollAttack(a, atk, { charge: !!ds.acharge }); return true; }
  if (ds.acast) { castSpell(a, ds.acast); return true; }
  if (ds.aspinfo) { showSpell(ds.aspinfo); return true; }
  if (ds.achk) { rollTest(a, ds.achk, ds.af || ''); return true; }
  if (ds.ainit) { const cb = S.world.combat; const c = cb.active && cb.list.find((x) => x.token === t.id); if (c) rollInitFor(a, c.id); else rollInit(a); return true; }
  if (ds.atal != null) { const x = allTalents(a.data)[+ds.atal]; if (x) say(a, `${x.x.name} (${DEG[x.deg] || 'Novato'}): ${[x.x.novato && `Novato — ${x.x.novato}`, (x.deg === 'experiente' || x.deg === 'mestre') && x.x.experiente && `Experiente — ${x.x.experiente}`, x.deg === 'mestre' && x.x.mestre && `Mestre — ${x.x.mestre}`].filter(Boolean).join(' ')}`); return true; }
  if (ds.afeat != null) { const f = a.data.adv?.feats?.[+ds.afeat]; if (f) say(a, `${f.n}: ${f.t}`); return true; }
  if (ds.aturn) { const acts = new Set(t.acts || []); acts.has(ds.aturn) ? acts.delete(ds.aturn) : acts.add(ds.aturn); send('token.update', { scene: sid, id: t.id, patch: { acts: [...acts] } }); return true; }
  if (ds.aendturn) { send('combat.turn', { from: S.world.combat.cur }); return true; }
  if (ds.arest) { setA(a, 'data.hp.cur', D.hpMax); if (D.mpMax) setA(a, 'data.mp.cur', D.mpMax); say(a, `${a.name} descansa e recupera Saúde${D.mpMax ? ' e mana' : ''}.`); return true; }
  if (ds.aact) { doAction(a, t, ds.aact, D); return true; }
  return false;
}
function doAction(a, t, k, D) {
  const sid = viewSceneId();
  const mark = (c) => { const acts = new Set(t.acts || []); acts.add(c); send('token.update', { scene: sid, id: t.id, patch: { acts: [...acts] } }); };
  const N = Object.fromEntries(ACTIONS.map((x) => [x[0], x[1]]));
  if (k === 'allout' || k === 'charge') {
    const atk = D.attacks.find((x) => x.kind === 'melee') || D.attacks[0];
    if (!atk) return toast('Sem arma corpo-a-corpo', 'err');
    mark('P');
    return rollAttack(a, atk, { allout: k === 'allout', charge: k === 'charge' });
  }
  if (k === 'defend') { tokCond(sid, t.id, 'defesa', true); mark('P'); return say(a, `${a.name} usa Defesa: +2 em Defesa até o início do próximo turno.`); }
  if (k === 'run') { mark('P'); return say(a, `${a.name} corre: até ${D.speed * 2} metros.`); }
  if (k === 'heal') { mark('P'); return rollTest(a, 'ast', 'Cura', { tn: 11, label: 'Curar — Astúcia (Cura) NA 11 (sucesso: aliado recupera Dado do Dragão + Astúcia)' }); }
  if (k === 'aim') { tokCond(sid, t.id, 'mirando', true); mark(t.acts?.includes('m1') ? 'm2' : 'm1'); return; }
  if (k === 'guard1' || k === 'guard2') { tokCond(sid, t.id, k === 'guard1' ? 'guarda1' : 'guarda2', true); tokCond(sid, t.id, k === 'guard1' ? 'guarda2' : 'guarda1', false); mark(t.acts?.includes('m1') ? 'm2' : 'm1'); return say(a, `${a.name}: ${N[k]}.`); }
}
export function daHudKey(e, t, a) {
  if (e.key === 'Escape' && HUD.cat && !e.target.matches?.('input, textarea')) { HUD.cat = null; redrawHud(t, a); return true; }
  if (!e.target.classList?.contains('hpq') || e.key !== 'Enter') return false;
  const v = parseInt(e.target.value, 10);
  if (!v) return true;
  if (v < 0) applyDamage(a, -v, { raw: true }); else applyHeal(a, v);
  e.target.value = '';
  return true;
}

// ================================================================ combate (ordem de iniciativa)
export function daOrder(cb = S.world.combat) {
  return (cb.list || []).map((c) => { const t = S.world.scenes[c.scene]?.tokens[c.token]; return { c, t, a: t && S.world.actors[t.actor] }; })
    .filter((r) => r.t)
    .sort((x, y) => (y.c.init ?? -99) - (x.c.init ?? -99) || (y.c.dex ?? 0) - (x.c.dex ?? 0) || String(x.c.id).localeCompare(String(y.c.id)));
}
const curIndex = (rows, cb) => (cb.cur ? rows.findIndex((r) => r.c.id === cb.cur) : -1);
const isDead = (r) => !!r.t?.conds?.includes('morto');
function nextIndex(rows, i) {
  for (let k = 1; k <= rows.length; k++) { const j = (i + k + rows.length) % rows.length; if (!isDead(rows[j])) return j; }
  return -1;
}
const mineRow = (r) => !!r.a && r.a.owner === S.me?.id;
const combName = (r) => r.a?.name || r.t?.name || '?';
const combPor = (r, cls = 'dcb-por') => { const img = r.a?.img || r.t?.img || ''; return `<i class="${cls}" style="${img ? `background-image:url('${esc(img)}');` : ''}border-color:${esc(r.t?.color || '#b8322a')}">${img ? '' : esc(combName(r).slice(0, 1).toUpperCase())}</i>`; };
function healthWord(r, D) {
  if (isDead(r)) return 'morto';
  const cur = num(r.a?.data?.hp?.cur), max = D?.hpMax || 0;
  if (!max) return '';
  if (cur <= 0) return 'caído';
  if (cur <= max / 4) return 'quase morto';
  if (cur <= max / 2) return 'sangrando';
  if (cur < max) return 'ferido';
  return 'ileso';
}
export function daCombatHTML() {
  const cb = S.world.combat;
  const rows = daOrder(cb);
  const ci = curIndex(rows, cb);
  const cur = ci >= 0 ? rows[ci] : null;
  const started = !!cb.cur;
  const ni = started && rows.length ? nextIndex(rows, ci) : -1;
  const noInit = rows.filter((r) => r.c.init == null);
  const gm = isGM();
  const myTurn = !!cur && !gm && canControl(cur.a);
  const status = !cb.active ? '<small>COMBATE</small><b>nenhum</b>' : cur ? `<small>VEZ DE</small><b>${esc(combName(cur))}</b>` : started ? '<small>VEZ DE</small><b>um combatente oculto</b>'
    : `<small>${noInit.length ? 'FALTAM INICIATIVAS' : 'TUDO PRONTO'}</small><b>${noInit.length ? `${noInit.length} sem iniciativa` : 'clique em Começar'}</b>`;
  const gmBtns = gm ? (cb.active ? `<div class="dcb-btns">
      <button data-an="rollnpc" title="Rola a iniciativa dos adversários que ainda não têm">${I.bolt}<span>Adversários</span></button>
      <button data-an="rollall" title="Rola a iniciativa de todos que ainda não têm">${I.dice}<span>Todos</span></button>
      <button data-an="prev" ${started ? '' : 'disabled'} title="Turno anterior">◀</button>
      <button data-an="next" class="primary dcb-go">${started ? 'Próximo turno ▶' : '▶ Começar'}</button>
      <button data-cmd="all" title="Coloca no combate todos os tokens da cena">${I.plus}<span>Cena</span></button>
      <button data-cmd="end" class="danger" title="Encerra o combate">${I.x}<span>Encerrar</span></button></div>`
    : `<div class="dcb-btns"><button data-cmd="all" class="primary">${I.sword}<span>Iniciar combate com todos da cena</span></button></div>`) : '';
  const pBtns = !gm && cb.active ? `<div class="dcb-btns">${rows.some((r) => r.c.init == null && mineRow(r)) ? `<button data-an="mine" class="primary">${I.dice}<span>Rolar minha iniciativa</span></button>` : ''}${myTurn ? `<button data-an="endturn" class="primary dcb-go">${I.check}<span>Encerrar meu turno</span></button>` : ''}</div>` : '';
  const list = cb.active ? rows.map((r, i) => {
    const { c, t, a } = r;
    const ctl = gm || canControl(a);
    const D = a && isDAActor(a) ? derive(a) : null;
    const show = !!D && (gm || !!a.owner);
    const acts = t.acts || [];
    const hpCur = num(a?.data?.hp?.cur), hpMax = D?.hpMax || 1;
    const conds = (t.conds || []).filter((x) => CONDITIONS[x]).map((x) => `<i title="${esc(CONDITIONS[x].n)}">${CONDITIONS[x].i}</i>`).join('');
    const word = healthWord(r, D);
    return `<div class="dcb-row ${i === ci ? 'cur' : ''} ${i === ni && i !== ci ? 'next' : ''} ${isDead(r) ? 'dead' : ''} ${a?.kind === 'aadv' ? 'foe' : 'pc'} ${t.hidden ? 'hid' : ''}" data-token="${t.id}">
      <div class="dcb-ini">${gm ? `<input type="number" data-aini="${c.id}" value="${c.init ?? ''}" placeholder="—" title="Iniciativa (o Mestre pode editar)">` : `<b>${c.init ?? '—'}</b>`}
        ${ctl && D ? `<button class="dcb-roll" data-arollini="${c.id}" title="Rolar iniciativa (${sg(D.init)})">${I.dice}</button>` : ''}</div>
      ${combPor(r)}
      <div class="dcb-main"><div class="dcb-name"><b>${esc(combName(r))}</b>${i === ci ? '<em class="tag-cur">NA VEZ</em>' : i === ni ? '<em class="tag-next">PRÓXIMO</em>' : ''}${t.hidden ? '<em class="tag-hid">oculto</em>' : ''}</div>
        ${show ? `<div class="dcb-hp ${hpCur <= 0 ? 'down' : hpCur <= hpMax / 4 ? 'crit' : hpCur <= hpMax / 2 ? 'hurt' : 'ok'}"><i style="width:${Math.max(0, Math.min(100, (hpCur / hpMax) * 100))}%"></i><span>${hpCur}/${hpMax}${D.mpMax ? ` · ${num(a.data.mp?.cur)} PM` : ''}</span></div>` : word ? `<small class="dcb-word w-${word.replace(/\s/g, '')}">${word}</small>` : ''}
        <div class="dcb-sub">${show ? `<span title="Defesa">${I.shield}${D.def}</span><span title="Armadura">${I.armor}${D.ar}</span>` : ''}${conds ? `<span class="dcb-conds">${conds}</span>` : ''}</div></div>
      <div class="dcb-acts" title="Ação principal e ações menores">${[['P', 'P', 'Principal'], ['m1', 'm', 'Menor'], ['m2', 'm', 'Menor (2ª)']].map(([k, n, tt]) => `<b class="${acts.includes(k) ? 'u' : ''} ${ctl ? '' : 'ro'}" data-aact2="${k}" title="${tt}${acts.includes(k) ? ' (usada)' : ''}">${n}</b>`).join('')}</div>
      ${gm ? `<div class="dcb-gm"><button class="dcb-set" data-aset="${c.id}" title="Dar a vez" ${i === ci ? 'disabled' : ''}>▶</button><button class="x" data-rm="${c.id}" title="Tirar do combate">${I.x}</button></div>` : ''}
    </div>`;
  }).join('') : '';
  return `<div class="dcb dacb">
    <div class="dcb-head"><div class="dcb-round"><small>RODADA</small><b>${cb.active ? cb.round || 1 : '—'}</b></div>${cur ? combPor(cur, 'dcb-por big') : ''}<div class="dcb-now">${status}</div></div>
    ${gmBtns}${pBtns}
    ${cb.active ? `<div class="dcb-list">${list || '<p class="empty">Ninguém no combate.</p>'}</div>` : `<div class="dcb-empty">${I.sword}<p>Sem combate.</p><p class="hint">${gm ? 'Selecione tokens e use “+ Combate” no HUD, ou o botão acima para colocar todos da cena.' : 'O Mestre inicia o combate.'}</p></div>`}
    ${cb.active ? `<p class="hint">Iniciativa: teste de DESTREZA (INICIATIVA). No seu turno: uma ação principal e uma menor, ou duas menores. Defesa, Postura Defensiva e Ataque total acabam no início do seu próximo turno.</p>` : ''}</div>`;
}
function rollMissing(filter) {
  for (const r of daOrder()) if (r.c.init == null && r.a && isDAActor(r.a) && filter(r)) rollInitFor(r.a, r.c.id);
}
export function daCombatClick(e) {
  const b = e.target.closest('button, [data-aact2]');
  if (!b) return false;
  const ds = b.dataset;
  const cb = S.world.combat;
  const actorOf = (c) => S.world.actors[S.world.scenes[c.scene]?.tokens[c.token]?.actor];
  if (ds.aact2) {
    const row = b.closest('[data-token]');
    const c = cb.list.find((x) => x.token === row?.dataset.token);
    const t = c && S.world.scenes[c.scene]?.tokens[c.token];
    const a = t && S.world.actors[t.actor];
    if (!t || !(isGM() || canControl(a))) return true;
    const acts = new Set(t.acts || []);
    acts.has(ds.aact2) ? acts.delete(ds.aact2) : acts.add(ds.aact2);
    send('token.update', { scene: c.scene, id: t.id, patch: { acts: [...acts] } });
    return true;
  }
  if (ds.arollini) { const c = cb.list.find((x) => x.id === ds.arollini); const a = c && actorOf(c); if (a) rollInitFor(a, c.id); return true; }
  if (ds.an === 'rollnpc') { rollMissing((r) => r.a.kind === 'aadv' || !r.a.owner); return true; }
  if (ds.an === 'rollall') { rollMissing(() => true); return true; }
  if (ds.an === 'mine') { rollMissing(mineRow); return true; }
  if (ds.an === 'next') {
    const rows = daOrder(cb);
    if (!rows.length) return toast('Ninguém no combate', 'err'), true;
    if (!cb.cur && rows.some((r) => r.c.init == null) && !confirm(`${rows.filter((r) => r.c.init == null).map(combName).join(', ')} ainda sem iniciativa. Começar mesmo assim?`)) return true;
    send('combat.turn', { dir: 1, from: cb.cur || '' });
    return true;
  }
  if (ds.an === 'prev') { send('combat.turn', { dir: -1, from: cb.cur || '' }); return true; }
  if (ds.an === 'endturn') { send('combat.turn', { from: cb.cur }); return true; }
  if (ds.aset) { send('combat.turn', { cur: ds.aset, round: cb.round || 1 }); return true; }
  return false;
}
export function daCombatChange(e) {
  const id = e.target.dataset.aini;
  if (!id || !isGM()) return;
  send('combat.init', { id, init: e.target.value === '' ? null : +e.target.value });
}
export function daTurnBarHTML() {
  const cb = S.world?.combat;
  if (!cb?.active) return '';
  const rows = daOrder(cb);
  if (!rows.length) return '';
  const ci = curIndex(rows, cb);
  const cur = ci >= 0 ? rows[ci] : null;
  const myTurn = !!cur && canControl(cur.a) && !isGM();
  return `<span class="tb-round" title="Rodada">R<b>${cb.round || 1}</b></span>
    <div class="tb-chips">${rows.map((r, i) => `<button class="tb-chip ${i === ci ? 'cur' : ''} ${isDead(r) ? 'dead' : ''} ${r.a?.kind === 'aadv' ? 'foe' : 'pc'}" data-tbtok="${r.t.id}" title="${esc(combName(r))} — iniciativa ${r.c.init ?? '—'}">${combPor(r, 'tb-por')}<small>${r.c.init ?? '—'}</small></button>`).join('')}</div>
    ${cur ? `<span class="tb-now"><small>VEZ DE</small><b>${esc(combName(cur))}</b></span>` : cb.cur ? '<span class="tb-now"><small>VEZ DE</small><b>oculto</b></span>' : '<span class="tb-now"><small>INICIATIVA</small><b>aguardando</b></span>'}
    ${myTurn ? `<button class="tb-end" data-tbend="1">${I.check} Encerrar turno</button>` : ''}${isGM() ? `<button class="tb-next" data-tbnext="1">${cb.cur ? '▶' : '▶ Começar'}</button>` : ''}`;
}
export function daTurnBarClick(e) {
  const b = e.target.closest('button');
  if (!b) return false;
  const cb = S.world.combat;
  if (b.dataset.tbnext) { send('combat.turn', { dir: 1, from: cb.cur || '' }); return true; }
  if (b.dataset.tbend) { send('combat.turn', { from: cb.cur }); return true; }
  return false;
}
/** Início de cada turno: as ações voltam e acabam os efeitos "até o início do seu próximo turno"; o fim do turno
 *  anterior tira Insultado e Desafiado de quem acabou de agir. Moribundos contam as rodadas. */
let lastTurn = null, lastCur = null;
const TURN_END = ['defesa', 'postura', 'ataquetotal', 'guarda1', 'guarda2'];
function onCombatTurn() {
  const cb = S.world?.combat;
  const key = cb?.active && cb.cur ? `${cb.cur}:${cb.round}` : '';
  if (key === lastTurn) return;
  const first = lastTurn === null;
  const prev = lastCur;
  lastTurn = key;
  lastCur = cb?.cur || null;
  if (first || !key || !isDA()) return;
  const c = cb.list.find((x) => x.id === cb.cur);
  const tk = c && S.world.scenes[c.scene]?.tokens[c.token];
  const a = tk && S.world.actors[tk.actor];
  if (!tk) return;
  if (a && a.owner === S.me?.id && !isGM()) toast(`É a sua vez: ${a.name}!`);
  if (!isGM()) return;
  const keep = (tk.conds || []).filter((x) => !TURN_END.includes(x));
  if (tk.acts?.length || keep.length !== (tk.conds || []).length) send('token.update', { scene: c.scene, id: c.token, patch: { acts: [], conds: keep } });
  const pc = prev && cb.list.find((x) => x.id === prev);
  const pt = pc && S.world.scenes[pc.scene]?.tokens[pc.token];
  if (pt?.conds?.some((x) => x === 'insultado' || x === 'ameacado')) send('token.update', { scene: pc.scene, id: pc.token, patch: { conds: pt.conds.filter((x) => x !== 'insultado' && x !== 'ameacado') } });
  if (a?.kind === 'achar' && tk.conds?.includes('moribundo') && !tk.conds.includes('morto')) {
    const D = derive(a);
    const left = num(a.data.dying ?? 2 + D.ab.con) - 1;
    setA(a, 'data.dying', left);
    say(a, left > 0 ? `${a.name} está moribundo: ${left} rodada(s) até morrer sem cura.` : `${a.name} sucumbe aos ferimentos.`);
    if (left <= 0) tokCond(c.scene, tk.id, 'morto', true);
  }
}

// ================================================================ início
function onChat(m) {
  const k = m.meta?.da;
  if (!isDA() || !k) return;
  // cartões já desenhados mudam quando chegam as façanhas, a resistência ou o "aplicado"
  const ref = k.k === 'stunts' || k.k === 'applied' ? k.for : k.resist?.for;
  if (ref) setTimeout(() => refreshCard(ref), 0);
  // façanha de um jogador com efeito no alvo: o Mestre aplica
  if (k.k === 'stunts' && isGM() && m.user !== S.me?.id && (k.list || []).some((x) => x.id === 'derrubar')) {
    const orig = S.world.chat.find((x) => x.id === k.for)?.meta?.da;
    if (orig?.to) tokCond(orig.scene || viewSceneId(), orig.to, 'derrubado', true);
  }
  // iniciativa: quem rolou grava no combate
  const ini = m.meta?.init;
  if (ini?.cid && m.roll && m.user === S.me?.id && S.world.combat.list.some((x) => x.id === ini.cid)) {
    const a = S.world.actors[k.actor];
    send('combat.init', { id: ini.cid, init: m.roll.total, dex: a && isDAActor(a) ? derive(a).ab.des : undefined });
  }
  // Curar (ação): sucesso mostra o quanto o aliado recupera
  if (k.k === 'test' && k.f === 'Cura' && k.tn === 11 && m.roll && m.user === S.me?.id && m.roll.total >= 11) {
    const a = S.world.actors[k.actor];
    const R = ageDice(m);
    if (a) say(a, `Curar: o aliado recupera ${R.dragon + derive(a).ab.ast} de Saúde (Dado do Dragão ${R.dragon} + Astúcia ${derive(a).ab.ast}).`);
  }
}
export function refreshCard(id) {
  const m = S.world.chat.find((x) => x.id === id);
  if (!m) return;
  const el = $(`#chatlog [data-msg="${id}"] .dndx`);
  if (el) { try { el.innerHTML = daMsgExtra(m); } catch (e) { console.error('Cartão ilegível', m, e); } }
}
/** Mensagem do chat com o Dado do Dragão marcado (o terceiro d6). */
export function daWrap(m, html) {
  const age = m.meta?.da?.age || isAgeExpr(m);
  let out = html.replace(/^<div class="msg( roll)?"/, `<div data-msg="${m.id}" class="msg$1${age ? ' age' : ''}"`);
  if (age) { let n = 0; out = out.replace(/<i class="die d6([^"]*)"/g, (s, rest) => (++n === 3 ? `<i class="die d6 dragon${rest}"` : s)); }
  return out.replace(/<\/div>$/, `<div class="dndx">${daMsgExtra(m)}</div></div>`);
}
export async function initDA() {
  const apply = () => {
    document.body.classList.toggle('sys-da', isDA());
    if (isDA()) {
      document.title = 'Dragon Age RPG // Omni VTT';
      if (!DAD.ready) ensureDA().then(() => { for (const el of document.querySelectorAll('#chatlog [data-msg]')) refreshCard(el.dataset.msg); });
    }
  };
  on('reset', apply);
  on('chat', onChat);
  on('combat', onCombatTurn);
  on('reset', () => { lastTurn = null; lastCur = null; onCombatTurn(); });
  const { initDaSheet } = await import('./da-sheet.js');
  const { initDaComp } = await import('./da-comp.js');
  const { initDaFx } = await import('./da-fx.js');
  initDaSheet();
  initDaComp();
  initDaFx();
}

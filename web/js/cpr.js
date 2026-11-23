// CYBERPUNK RED — fichas (edgerunner e NPC), testes STAT + Habilidade + 1d10 com crítico, combate
// completo (alcance, esquiva, corpo a corpo, automático, supressivo, mirado, explosivos, agarrar),
// dano com SP e ablação, lesões críticas, Death Save, iniciativa, HUD e chat.
// A Rede (netrunning) fica em cpr-net.js e o compêndio em cpr-comp.js.
import { S, on, emit, send, isGM, canControl, viewScene, viewSceneId } from './net.js';
import { dollSVG, ZONES, ZONE_SIDE } from './cpr-doll.js';
import { $, esc, clamp, getPath, toast } from './util.js';
import { V } from './iso.js';
import {
  STATS, STAT_NAME, SKILLS, SKILL, SKILL_CATS, BASIC_SKILLS, ROLES, ROLE, SOLO_PARTS, soloFx, DVS, rangeDV, WEAPONS, brawlDice,
  ARMOR, WOUNDS, CRIT_BODY, CRIT_HEAD, CPR_CONDS, M_PER_CELL, NET_ACTIONS, MEDTECH_SKILLS, TECH_SKILLS, VEHICLE_SKILLS, ipSkill, ipRole,
} from './cpr-data.js';
import { CYBERWARE, CYBER_WEAPONS, CYBER_CATS, GEAR, DRUGS, PHARMA, QUALITY, ATTACHMENTS, MAGAZINES, CALIBERS, CAL_NAME, AMMO, EXOTIC, ARMORS, REPUTATION } from './cpr-catalog.js';
import { roleHTML, roleAct, roleMsgExtra, roleChatClick } from './cpr-roles.js';
import { vehSheetHTML, vehAct, vehWeapons, vehSheetChange, drivenBy, driverOf, occupants, rideOf, initVeh } from './cpr-veh.js';
import { cprFx, cprFxAll } from './cpr-fx.js';
import { genMsgExtra, genChatClick, tarotOn, tarotDraw, salvage } from './cpr-gen.js';

const CYB = Object.fromEntries(CYBERWARE.map((c) => [c.id, c]));
const GEARBY = Object.fromEntries(GEAR.map((g) => [g.id, g]));
const ATT = Object.fromEntries(ATTACHMENTS.map((x) => [x.id, x]));
export const AMMOBY = Object.fromEntries(AMMO.map((x) => [x.id, x]));
const EXO = Object.fromEntries(EXOTIC.map((x) => [x.id, x]));

export const isCPR = () => S.world?.system === 'cyberpunk';
export const CPR_KINDS = ['edge', 'cnpc'];
export const isCPRActor = (a) => CPR_KINDS.includes(a?.kind) || a?.kind === 'cveh';
export const isCPRPerson = (a) => CPR_KINDS.includes(a?.kind);
/** Capacidade de slots por categoria de cyberware e uso atual. */
export function cyberSlots(a) {
  const cyb = (a.data.cyber || []).filter((c) => c.installed !== false);
  const out = {};
  for (const [cat, [n, per, found]] of Object.entries(CYBER_CATS)) {
    const bases = found ? cyb.filter((c) => CYB[c.id]?.cat === cat && CYB[c.id]?.foundation).length : 1;
    const cap = cat === 'borg' ? 99 : found ? bases * per : per;
    const used = cyb.filter((c) => CYB[c.id]?.cat === cat && !CYB[c.id]?.foundation && !CYB[c.id]?.chip && !CYB[c.id]?.limb).reduce((s2, c) => s2 + (CYB[c.id]?.slots ?? 1) * (CYB[c.id]?.paired ? 2 : 1), 0);
    out[cat] = { n, cap, used, bases };
  }
  return out;
}
export { CPR_CONDS };

// ================================================================ modelos
const skills0 = () => Object.fromEntries(SKILLS.map(([k]) => [k, BASIC_SKILLS.includes(k) ? 2 : 0]));
export function cprDefaults(kind) {
  const npc = kind === 'cnpc';
  return {
    accent: npc ? '#ff2a3a' : '#19f0ff', role: npc ? '' : 'solo', rank: npc ? 0 : 4, realname: '', tier: 'capanga',
    stats: { int: 6, ref: 6, dex: 6, tech: 6, cool: 6, will: 6, luck: 6, move: 6, body: 6, emp: 6 },
    skills: skills0(), hp: { cur: 40, max: 40 }, humanity: { cur: 60, max: 60 }, luck: 6, deathPen: 0, stable: false, dead: false,
    armor: { head: { name: 'Kevlar', sp: 7, cur: 7, pen: 0 }, body: { name: 'Kevlar', sp: 7, cur: 7, pen: 0 } },
    crits: [], weapons: [], cyber: [], gear: [], ammo: [], drugs: [], vehicles: [], eb: npc ? 0 : 500, rep: 0, ip: 0, cyberarm: false,
    solo: { desvio: 0, recuperacao: 0, iniciativa: 0, precisao: 0, fraqueza: 0, ameaca: 0 },
    roleData: { tech: { field: 0, upgrade: 0, fab: 0, inv: 0 }, medtech: { surgery: 0, pharma: [], cryo: 0, doses: {} }, exec: { team: [] }, nomad: { pool: [] }, fixer: {}, media: {}, lawman: {}, rockerboy: {} },
    subSP: { head: 0, body: 0 }, sandevistan: false, lifestyle: '', housing: '',
    net: { iface: 0, deck: { name: 'Cyberdeck', slots: 7 }, programs: [], hardware: [] },
    notes: '', lifepath: '',
  };
}
/** Arma da ficha a partir do catálogo (base, exótica ou de cyberware). */
export function weaponFrom(w, quality = 'padrao') {
  const base = w.base ? WEAPONS.find((x) => x.id === w.base) : null;
  const o = { ...(base || {}), ...w, id: w.id || base?.id, ammo: w.mag ?? base?.mag ?? 0, quality: w.quality || quality, attach: [], ammoType: 'basica', jammed: false };
  if (base && !w.dmg) o.dmg = base.dmg;
  if (w.base) { o.exotic = w.id; o.range = base?.range; o.kind = base?.kind || (w.base === 'briga' ? 'melee' : 'ranged'); o.skill = w.skill || base?.skill || 'briga'; o.rof = w.rof ?? base?.rof ?? 1; o.fx = base?.fx || 'shot'; }
  o.cal = CALIBERS[w.base || w.id] || null;
  delete o.base; delete o.note;
  return o;
}
/** Calibre da arma (armas antigas da ficha não guardavam). */
export const calOf = (w) => w?.cal || CALIBERS[w?.exotic ? EXO[w.exotic]?.base : w?.id] || null;
export const armorFrom = (x) => ({ name: x.name, sp: x.sp, cur: x.sp, pen: x.pen, id: x.id });

// ===================================================== valores derivados
/** Bônus de habilidade: equipamento e cyberware (o mesmo item não acumula), drogas, papel. */
function skillBonuses(a, cyb) {
  const d = a.data || {}, out = {};
  const add = (k, v) => { out[k] = (out[k] || 0) + v; };
  const best = {}; // por item: o maior bônus não acumula consigo mesmo
  for (const g of d.gear || []) for (const [k, v] of Object.entries(GEARBY[g.id]?.bonus || {})) best[`${g.id}:${k}`] = [k, v];
  for (const c of cyb) for (const [k, v] of Object.entries(CYB[c.id]?.bonus || {})) best[`${c.id}:${k}`] = [k, v];
  // Medscanner/Techscanner de equipamento e de braço não acumulam entre si
  const merged = {};
  for (const [key, [k, v]] of Object.entries(best)) { const fam = key.replace(/^arm_/, '').split(':')[0].replace('arm_', ''); const id = `${fam.includes('scanner') ? 'scanner' + fam : fam}:${k}`; merged[id] = Math.max(merged[id] || 0, v); }
  for (const [id, v] of Object.entries(merged)) add(id.split(':')[1], v);
  const ids = new Set(cyb.map((c) => c.id));
  if (ids.has('chemskin') && ids.has('techhair')) add('cuidados_pessoais', 2);
  if (cyb.filter((c) => c.id === 'light_tattoo').length >= 3) add('estilo', 2);
  if (ids.has('superchrome')) add('estilo', 2);
  for (const dr of d.drugs || []) {
    const def = DRUGS.find((x) => x.id === dr.id);
    if (dr.active) for (const [k, v] of Object.entries(def?.fx?.skills || {})) add(k, v);
    if (dr.addicted && !dr.active) for (const [k, v] of Object.entries(def?.addict?.skills || {})) add(k, v);
  }
  if (d.role === 'solo') add('percepcao', soloFx(d.solo).threat);
  if (d.role === 'tech') for (const k of TECH_SKILLS) add(k, +d.roleData?.tech?.field || 0);
  if (d.role === 'nomad') for (const k of VEHICLE_SKILLS) add(k, +d.rank || 0);
  if (d.role === 'medtech') add('cirurgia', 2 * (+d.roleData?.medtech?.surgery || 0));
  return out;
}
export function derived(a) {
  const d = a?.data || {}, st = d.stats || {};
  const cyb = (d.cyber || []).filter((c) => c.installed !== false);
  const ids = new Set(cyb.map((c) => c.id));
  const drugOn = (id) => (d.drugs || []).some((x) => x.id === id && x.active);
  const drugAdd = (id) => (d.drugs || []).some((x) => x.id === id && x.addicted && !x.active);
  // STATs com cyberware e drogas
  let body = +st.body || 0;
  // Músculo Enxertado: +2 BODY, sem passar de 10
  for (const c of cyb) if (CYB[c.id]?.body) body = body >= (CYB[c.id].bodyCap || 10) ? body : Math.min(body + CYB[c.id].body, CYB[c.id].bodyCap || 10);
  for (const c of cyb) if (CYB[c.id]?.bodySet) body = Math.max(body, CYB[c.id].bodySet);
  // drogas genéricas (catálogo e suplementos): fx no efeito, addict no vício
  const dfx = (k) => (d.drugs || []).reduce((s2, x) => { const def = DRUGS.find((z) => z.id === x.id); return s2 + (x.active ? +def?.fx?.[k] || 0 : 0) + (x.addicted && !x.active ? +def?.addict?.[k] || 0 : 0); }, 0);
  const mod = { body, int: (+st.int || 0) + (drugOn('boost') ? 2 : 0) - (drugAdd('boost') ? 2 : 0), ref: (+st.ref || 0) + (drugOn('synthcoke') ? 1 : 0) - (drugAdd('synthcoke') || drugAdd('black_lace') ? 2 : 0), cool: (+st.cool || 0) + dfx('cool'), will: (+st.will || 0) + dfx('will') };
  const S0 = (k) => (k in mod ? mod[k] : +st[k] || 0);
  const pen = Math.max(+d.armor?.head?.pen || 0, +d.armor?.body?.pen || 0);
  // NPCs do livro trazem o HP fixo; o resto segue 10 + 5 × (BODY + WILL) / 2
  const hpMax = d.hpFixed && +d.hp?.max ? +d.hp.max : 10 + 5 * Math.ceil((S0('body') + S0('will')) / 2);
  const hp = +d.hp?.cur || 0;
  const sw = Math.ceil(hpMax / 2);
  const wound = d.dead ? 'morto' : hp < 1 ? 'mortal' : hp < sw ? 'grave' : hp < hpMax ? 'leve' : 'ileso';
  const fx = (d.crits || []).filter((c) => !c.fixed).reduce((o, c) => { for (const [k, v] of Object.entries(c.fx || {})) o[k] = typeof v === 'number' ? (o[k] || 0) + v : v; return o; }, {});
  // Humanidade: cada implante com perda > 0 reduz o máximo em 2 (Borgware em 4)
  const humMax = 10 * (+st.emp || 0) - cyb.reduce((s, c) => s + ((+c.hl || CYB[c.id]?.hl || 0) > 0 ? (CYB[c.id]?.borg ? 4 : 2) : 0), 0);
  const hum = d.humanity?.cur != null && d.humanity.cur !== '' ? +d.humanity.cur : humMax;
  const empNow = Math.max(0, Math.floor(Math.max(0, hum) / 10));
  const ref = Math.max(0, S0('ref') - pen), dex = Math.max(0, S0('dex') - pen);
  let move = Math.max(0, S0('move') - pen + (fx.move || 0));
  if (wound === 'mortal') move = Math.max(1, move - 6);
  if (fx.move) move = Math.max(1, move);
  const ignoreSW = ids.has('pain_editor') || drugOn('black_lace') || drugOn('stim') || (d.drugs || []).some((x) => x.active && DRUGS.find((z) => z.id === x.id)?.fx?.ignoreSW);
  const rolePen = wound === 'grave' && ignoreSW ? 0 : { grave: -2, mortal: -4 }[wound] || 0;
  const iface = d.role === 'netrunner' ? +d.rank || 0 : +d.net?.iface || 0;
  const solo = d.role === 'solo' ? soloFx(d.solo) : soloFx({});
  const speed = (ids.has('kerenzikov') ? 2 : 0) + (ids.has('sandevistan') && d.sandevistan ? 3 : 0);
  // SP de cyberware (Trama Dérmica, Armadura Subdérmica): conta o maior SP de cada local
  const cyberSP = Math.max(0, ...cyb.map((c) => CYB[c.id]?.sp || 0));
  const spOf = (loc) => Math.max(+d.armor?.[loc]?.cur || 0, cyberSP ? Math.min(cyberSP, +(d.subSP?.[loc] ?? cyberSP)) : 0);
  const bonus = skillBonuses(a, cyb);
  const chips = Object.fromEntries(cyb.filter((c) => c.id === 'skill_chip' && c.skill).map((c) => [c.skill, 3]));
  const plugs = ids.has('interface_plugs') || ids.has('subdermal_grip');
  return {
    hpMax, sw, wound, woundPen: rolePen, pen, fx, ref, dex, move, emp: empNow, humMax, hum, ignoreSW, cyberSP, spOf, plugs, ids,
    stat: (k) => (k === 'ref' ? ref : k === 'dex' ? dex : k === 'move' ? move : k === 'emp' ? empNow : S0(k)),
    /** Nível efetivo da habilidade (Chip de Habilidade vale 3 se for maior). */
    lvl: (k) => Math.max(+d.skills?.[k] || 0, chips[k] || 0),
    bonus: (k) => bonus[k] || 0,
    /** Base de habilidade: STAT + nível + bônus. */
    base: (k) => (k ? S0x(k) : 0),
    ds: S0('body'), dsPen: (+d.deathPen || 0) + (fx.ds || 0),
    init: ref + solo.init + speed + dfx('init'),
    solo, iface, netActions: NET_ACTIONS(iface), canDodgeRanged: (ref >= 8 || [...ids].some((i) => CYB[i]?.dodge)) && !fx.noDodge,
    cyberarm: d.cyberarm || ids.has('cyberarm'),
  };
  function S0x(k) { const s = SKILL[k]; return (s ? (s.s === 'ref' ? ref : s.s === 'dex' ? dex : s.s === 'emp' ? empNow : S0(s.s)) : 0) + Math.max(+d.skills?.[k] || 0, chips[k] || 0) + (bonus[k] || 0); }
}
export const woundName = (k) => WOUNDS.find((w) => w[0] === k)?.[1] || k;

// ----------------------------------------------------------------- envios
export const set = (a, path, value) => send('actor.set', { id: a.id, path, value });
export const say = (a, text) => send('chat', { text, actor: a?.name || '', img: a?.img || '' });
export const roll = (a, o) => send('roll', { actor: a?.name || '', img: a?.img || '', ...o });
export function myToken(a) {
  const sc = viewScene();
  if (!sc) return null;
  const sel = sc.tokens[V.sel];
  return sel?.actor === a.id ? sel : Object.values(sc.tokens).find((t) => t.actor === a.id) || null;
}
const tokActor = (sc, id) => S.world.actors[sc?.tokens[id]?.actor];
export const distM = (t1, t2) => (t1 && t2 ? Math.max(Math.abs(t1.x - t2.x), Math.abs(t1.y - t2.y)) * M_PER_CELL : null);
export function tokConds(a, add = [], rem = [], scene = viewScene()) {
  if (!scene) return;
  for (const t of Object.values(scene.tokens)) {
    if (t.actor !== a.id) continue;
    const cs = new Set(t.conds || []);
    add.forEach((c) => cs.add(c)); rem.forEach((c) => cs.delete(c));
    const next = [...cs];
    if (next.length !== (t.conds || []).length || next.some((c) => !(t.conds || []).includes(c))) send('token.update', { scene: scene.id, id: t.id, patch: { conds: next } });
  }
}
export const tokensOf = (a) => Object.values(viewScene()?.tokens || {}).filter((t) => t.actor === a.id);

// ====================================================== diálogo de teste
/** Total efetivo da rolagem: o Solo com Recuperação de Falhas ignora a Falha Crítica nos ataques. */
export const tot = (m) => {
  const r = m.roll;
  if (m.meta?.cpr?.noFumble && r.crit === 'falha') { const x = r.dice.find((d) => d.extra); return r.total + (x ? x.v : 0); }
  return r.total;
};
/**
 * Teste: STAT + Habilidade + 1d10 (+ bônus de equipamento/cyberware, modificadores, Sorte) contra DV ou oponente.
 * o: { stat, skill, label, dv, vs: 'dv'|'opp'|'none', kind, meta, mods: [{label, v, on}], after }
 */
export function cprCheck(a, o = {}) {
  const d = a.data || {}, D = derived(a);
  const m = $('#modal');
  let stat = o.stat || SKILL[o.skill]?.s || 'ref', skill = o.skill ?? '';
  const auto = [...(o.mods || [])];
  if (D.woundPen) auto.push({ label: `${woundName(D.wound)} (${D.woundPen})`, v: D.woundPen, on: true });
  if (D.fx.all) auto.push({ label: 'Lesão crítica: penalidade em todas as ações', v: D.fx.all, on: true });
  const tk = myToken(a);
  if (tk?.conds?.includes('AGR')) auto.push({ label: 'Em agarramento (−2)', v: -2, on: true });
  if (d.fatigue) auto.push({ label: 'Fatigado / sem dormir (−2)', v: -2, on: true });
  auto.push({ label: 'Tempo extra (4× mais tempo, +1)', v: 1, on: false });
  auto.push({ label: 'Habilidade complementar (+1)', v: 1, on: false });
  auto.push({ label: 'Escuridão, fumaça ou sem ferramentas (−2)', v: -2, on: false });
  const luckMax = +d.luck || 0;
  const rowM = (x, i) => `<label class="modrow ${x.v < 0 ? 'neg' : ''}"><input type="checkbox" data-m="${i}" ${x.on ? 'checked' : ''}><span><b>${esc(x.label)}</b></span><em>${x.v > 0 ? '+' : ''}${x.v}</em></label>`;
  m.innerHTML = `<div class="dlg rolldlg cprdlg"><h3>${esc(o.label || 'Teste')}</h3>${o.sub ? `<p class="hint">${o.sub}</p>` : ''}
    <div class="row"><label class="fld"><span>STAT</span><select id="cs">${STATS.map(([k, n]) => `<option value="${k}" ${k === stat ? 'selected' : ''}>${n} (${D.stat(k)})</option>`).join('')}</select></label>
      <label class="fld"><span>HABILIDADE</span><select id="ck"><option value="">— só o STAT —</option>${SKILL_CATS.map((c) => `<optgroup label="${c}">${SKILLS.filter((s) => s[4] === c).map(([k, n]) => `<option value="${k}" ${k === skill ? 'selected' : ''}>${n} (${D.lvl(k)}${D.bonus(k) ? ` +${D.bonus(k)}` : ''})</option>`).join('')}</optgroup>`).join('')}</select></label></div>
    ${o.vs === 'dv' ? `<div class="row"><label class="fld"><span>DV</span><select id="cdv">${DVS.map(([v, n]) => `<option value="${v}" ${+o.dv === v ? 'selected' : ''}>${v} — ${n}</option>`).join('')}${o.dv && !DVS.some(([v]) => v === +o.dv) ? `<option value="${o.dv}" selected>${o.dv}</option>` : ''}</select></label></div>` : ''}
    <h4>MODIFICADORES</h4><div class="mods">${auto.map(rowM).join('')}</div>
    <div class="row"><label class="fld"><span>OUTRO MODIFICADOR</span><input type="number" id="cmod" value="0"></label>
      <label class="fld"><span>GASTAR SORTE (${luckMax} restantes)</span><input type="number" id="cluck" value="0" min="0" max="${luckMax}"></label></div>
    <p class="formula" id="cform"></p>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-ok="1">Rolar 1d10</button></div></div>`;
  m.classList.add('show');
  const calc = () => {
    stat = $('#cs', m).value; skill = $('#ck', m).value;
    const sv = D.stat(stat), kv = skill ? D.lvl(skill) : 0, bv = skill ? D.bonus(skill) : 0;
    const used = auto.filter((x, i) => $(`[data-m="${i}"]`, m).checked);
    const mod = used.reduce((s, x) => s + x.v, 0) + (+$('#cmod', m).value || 0);
    const luck = clamp(+$('#cluck', m).value || 0, 0, luckMax);
    const base = sv + kv + bv + mod + luck;
    return { sv, kv, bv, mod, luck, base, used, expr: `1d10${base >= 0 ? '+' : ''}${base}` };
  };
  const show = () => {
    const c = calc();
    const dv = o.vs === 'dv' ? +$('#cdv', m).value : o.dv;
    $('#cform', m).innerHTML = `${STAT_NAME[stat]} ${c.sv} + ${skill ? SKILL[skill].n + ' ' + c.kv : 'sem habilidade'}${c.bv ? ` + equipamento ${c.bv}` : ''}${c.mod ? ` ${c.mod > 0 ? '+' : '−'} ${Math.abs(c.mod)}` : ''}${c.luck ? ` + Sorte ${c.luck}` : ''} + 1d10 = <b>${c.base} + 1d10</b>${dv ? ` contra <b>DV ${dv}</b>` : o.vs === 'opp' ? ' contra o oponente' : ''}
      <small>10 natural: rola outro d10 e soma. 1 natural: rola outro d10 e subtrai.</small>`;
  };
  show();
  const close = () => { m.classList.remove('show'); m.onchange = m.oninput = m.onclick = m.onkeydown = null; };
  const go = () => {
    const c = calc();
    const dv = o.vs === 'dv' ? +$('#cdv', m).value : o.dv ?? null;
    const notes = c.used.map((x) => `${x.label}`).concat(c.luck ? [`Sorte gasta: ${c.luck}`] : []).concat(c.bv ? [`Bônus de equipamento/cyberware +${c.bv}`] : []);
    if (c.luck) set(a, 'data.luck', luckMax - c.luck);
    roll(a, { label: o.label || `${skill ? SKILL[skill].n : STAT_NAME[stat]}`, expr: c.expr, mode: 'cpr', meta: { ...(o.meta || {}), cpr: { k: o.kind || 'check', dv, actor: a.id, stat, skill, base: c.base, ...(o.meta?.cpr || {}) }, notes } });
    close();
    if (o.after) o.after(c);
  };
  m.onchange = show; m.oninput = show;
  m.onclick = (e) => { const b = e.target.closest('button'); if (e.target === m || b?.dataset.x) close(); else if (b?.dataset.ok) go(); };
  m.onkeydown = (e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && e.target.tagName !== 'SELECT') go(); };
}

// ================================================================ ataques
const MODES = {
  single: 'Tiro único', auto: 'Disparo Automático', supp: 'Disparo Supressivo', shell: 'Cápsula expansiva (espingarda)',
  head: 'Disparo Concentrado: cabeça (−8)', leg: 'Disparo Concentrado: perna (−8)', item: 'Disparo Concentrado: item segurado (−8)', weak: 'Ponto fraco do veículo (−8)',
  melee: 'Ataque corpo a corpo', brawl: 'Briga (soco)', grab: 'Agarrar / tomar objeto', choke: 'Estrangular (agarrado)', throwp: 'Derrubar (agarrado)', thrown: 'Arremessar',
};
const exoFx = (w) => ({ ...(w?.exotic ? EXO[w.exotic]?.fx || {} : {}), ...(w?.exo || {}) });
/** Modos de ataque disponíveis para uma arma. */
export function weaponModes(w, vsVehicle = false) {
  if (!w) return ['brawl', 'grab', 'choke', 'throwp'];
  const x = exoFx(w);
  if (x.autoOnly) return ['auto'];
  if (w.kind === 'melee') return ['melee', ...(x.noAim ? [] : ['head', 'leg', 'item']), ...(vsVehicle ? ['weak'] : []), ...(w._src === 'cyber' || w._src === 'veh' ? [] : ['thrown'])];
  const out = ['single'];
  if (w.auto && !x.noAuto) out.push('auto');
  if (w.supp) out.push('supp');
  if (w.shell || w.id === 'espingarda' || w.cal === 'balote') out.push('shell');
  if (!w.explosive && !x.noAim) out.push('head', 'leg', 'item');
  if (vsVehicle && !w.explosive) out.push('weak');
  return [...new Set(out)];
}
/** Ajusta capacidade e munição de uma arma recém-criada aos carregadores instalados. */
export function fitMag(wp) { const t = MAGAZINES[wp.id]; if (!t || wp.exotic) return wp; const att = wp.attach || []; const cap = att.includes('tambor') ? t[2] : att.includes('estendido') ? t[1] : null; if (cap) { wp.mag = cap; wp.ammo = cap; } return wp; }
/** Capacidade do carregador com acessórios. */
export const magCap = (w) => {
  const t = MAGAZINES[w.exotic ? '' : w.id];
  if (!t) return +w.mag || 0;
  return (w.attach || []).includes('tambor') ? t[2] : (w.attach || []).includes('estendido') ? t[1] : t[0];
};

/** Abre o ataque: escolhe o modo, calcula o DV pela distância e rola. */
export function cprAttack(a, wi, mode0) {
  const d = a.data, D = derived(a);
  const wl = allWeapons(a);
  const w = wi == null || wi < 0 ? null : wl[wi];
  const sc = viewScene();
  const me = myToken(a), tgt = sc?.tokens[V.target];
  const ta = tgt && S.world.actors[tgt.actor];
  const isVeh = ta?.kind === 'cveh';
  const TD = ta && isCPRPerson(ta) ? derived(ta) : null;
  const dist = distM(me, tgt);
  const modes = weaponModes(w, isVeh);
  let mode = modes.includes(mode0) ? mode0 : modes[0];
  if (w?.jammed) return toast(`${w.name} está ENCRAVADA: use "Desencravar" (uma Ação)`, 'err');
  if (exoFx(w).body11 && D.stat('body') < 11) toast('Esta arma exige BODY 11 ou mais (ou estar montada).', 'err');
  if (!tgt && mode !== 'supp') toast('Dica: mire um token (clique direito ou T) para o VTT calcular o DV e aplicar o dano.');
  const m = $('#modal');
  const melee = (md) => ['melee', 'brawl', 'grab', 'choke', 'throwp'].includes(md) || (w?.kind === 'melee' && ['head', 'leg', 'item', 'weak'].includes(md));
  const skillOf = (md) => (md === 'auto' || md === 'supp' ? 'disparo_auto' : ['brawl', 'grab', 'choke', 'throwp'].includes(md) ? (d.skills?.artes_marciais > d.skills?.briga && md === 'brawl' ? 'artes_marciais' : 'briga') : md === 'thrown' ? 'atletismo' : w?.skill || 'briga');
  const quality = w ? QUALITY[w.quality] || QUALITY.padrao : null;
  const att = (id) => (w?.attach || []).includes(id);
  const extras = (isMelee, md) => {
    const out = [];
    if (quality?.atk) out.push(['Arma de excelente qualidade', 1]);
    if (!isMelee && att('smartlink') && D.plugs) out.push(['Link de Arma Inteligente', 1]);
    if (!isMelee && att('smartlink') && !D.plugs) out.push(['Link Inteligente sem Plugs/Pegada (não conta)', 0]);
    if (!isMelee && dist >= 51 && ['single', 'head', 'leg', 'item'].includes(md) && (att('luneta') || D.ids.has('teleoptics'))) out.push(['Luneta / TeleÓptica (51 m+)', 1]);
    if (['head', 'leg', 'item'].includes(md) && D.ids.has('targeting_scope')) out.push(['Luneta de Mira (cyberolho)', 1]);
    if (d.role === 'solo' && D.solo.precision) out.push(['Ataque de Precisão', D.solo.precision]);
    const afx = !isMelee && w?.ammoType ? AMMOBY[w.ammoType]?.fx || {} : {};
    if (afx.precise && (att('smartlink') || (d.role === 'solo' && (+d.rank || 0) >= 1)) && ['single', 'head', 'leg', 'item'].includes(md)) out.push(['Munição de alta precisão', md === 'single' ? 1 : 2]);
    if (afx.explosiveAmmo) out.push(['Munição explosiva', -2]);
    for (const id of w?.attach || []) if (ATT[id]?.atk && id !== 'smartlink') out.push([ATT[id].name, ATT[id].atk]);
    return out;
  };
  const draw = () => {
    const isMelee = melee(mode);
    const skill = skillOf(mode);
    const stat = isMelee || mode === 'thrown' || w?.thrown ? 'dex' : 'ref';
    let dv = null, why = '';
    if (!isMelee && mode !== 'supp' && dist != null) {
      const table = mode === 'thrown' ? 'granadas' : w?.range;
      dv = mode === 'shell' ? 13 : rangeDV(table, dist, mode === 'auto');
      why = dv == null ? `Fora de alcance (${dist} m)` : `${dist} m → DV ${dv}${mode === 'auto' ? ' (tabela automática)' : ''}`;
      if (w?.maxRange && dist > w.maxRange) { dv = null; why = `Além de ${w.maxRange} m`; }
    }
    if (mode === 'weak' && isMelee) { dv = 13; why = 'Ponto fraco de veículo em movimento: DV 13'; }
    const ammoNeed = mode === 'auto' || mode === 'supp' ? exoFx(w).autoAmmo || 10 : w?.kind === 'ranged' && !w.thrown && w.mag ? 1 : 0;
    const bad = ammoNeed && (+w.ammo || 0) < ammoNeed ? `Munição insuficiente (${w.ammo}/${magCap(w)}); precisa de ${ammoNeed}.` : '';
    const ex = extras(isMelee, mode);
    m.innerHTML = `<div class="dlg rolldlg cprdlg"><h3>${esc(w?.name || 'Desarmado')} // ATAQUE</h3>
      ${tgt ? `<p class="hint">🎯 <b>${esc(ta?.name || tgt.name)}</b>${dist != null ? ` · ${dist} m` : ''}${TD ? ` · REF ${TD.ref}${TD.canDodgeRanged ? ' (pode esquivar de tiros)' : ''}` : ''}${isVeh ? ' · veículo (não esquiva)' : ''}</p>` : ''}
      <div class="cprmodes">${modes.map((k) => `<button data-mode="${k}" class="${k === mode ? 'on' : ''}">${MODES[k]}${k === 'auto' || k === 'supp' ? ` (${exoFx(w).autoAmmo || 10} balas)` : ''}</button>`).join('')}</div>
      <div class="cprinfo">${isMelee && mode !== 'weak' ? `<b>Oposto:</b> DEX + ${SKILL[skill].n} contra DEX + Evasão do alvo${isVeh ? ' (veículo parado: acerto automático)' : ''}.` : mode === 'supp' ? '<b>Supressivo:</b> todos a até 25 m, fora de cobertura e à vista, resistem com WILL + Concentração contra o seu total.' : `<b>Contra:</b> ${why || 'DV pela distância (mire um token)'}${TD?.canDodgeRanged && !isVeh ? ' · o alvo pode escolher esquivar (DEX + Evasão).' : ''}`}
        ${mode === 'choke' || mode === 'throwp' ? '<br>Sem rolagem: causa dano igual ao seu BODY direto no HP do alvo agarrado.' : ''}
        ${w && w.kind === 'ranged' && w.ammoType && w.ammoType !== 'basica' ? `<br>Munição carregada: <b>${esc(AMMOBY[w.ammoType]?.name || w.ammoType)}</b>` : ''}
        ${bad ? `<br><span class="warnc">⚠ ${bad}</span>` : ''}</div>
      <div class="row"><label class="fld"><span>DV MANUAL (opcional)</span><input type="number" id="adv" value="${dv ?? ''}" placeholder="—"></label>
        <label class="fld"><span>OUTRO MODIFICADOR</span><input type="number" id="amod" value="0"></label>
        <label class="fld"><span>SORTE (${+d.luck || 0})</span><input type="number" id="aluck" value="0" min="0" max="${+d.luck || 0}"></label></div>
      <div class="mods">${[
        D.woundPen ? `<div class="modrow neg">${woundName(D.wound)}: ${D.woundPen}</div>` : '',
        D.fx.all ? `<div class="modrow neg">Lesão crítica: ${D.fx.all}</div>` : '',
        !isMelee && D.fx.ranged ? `<div class="modrow neg">Lesão no olho: ${D.fx.ranged} à distância</div>` : '',
        isMelee && D.fx.melee ? `<div class="modrow neg">Lesão muscular: ${D.fx.melee} corpo a corpo</div>` : '',
        ['head', 'leg', 'item', 'weak'].includes(mode) ? '<div class="modrow neg">Disparo Concentrado: −8</div>' : '',
        ...ex.map(([n, v]) => `<div class="modrow">${esc(n)}: +${v}</div>`),
        D.solo.noFumble && d.role === 'solo' ? '<div class="modrow">Recuperação de Falhas: ignora a Falha Crítica</div>' : '',
        quality?.jam ? '<div class="modrow neg">Má qualidade: encrava numa Falha Crítica</div>' : '',
      ].join('')}</div>
      <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-ok="1" ${bad ? 'disabled' : ''}>${mode === 'choke' || mode === 'throwp' ? 'Aplicar' : 'Atacar'}</button></div></div>`;
  };
  draw();
  m.classList.add('show');
  const close = () => { m.classList.remove('show'); m.onclick = m.onkeydown = null; };
  m.onclick = (e) => {
    const b = e.target.closest('button');
    if (e.target === m || b?.dataset.x) return close();
    if (b?.dataset.mode) { mode = b.dataset.mode; return draw(); }
    if (!b?.dataset.ok) return;
    const isMelee = melee(mode);
    if (mode === 'choke' || mode === 'throwp') {
      close();
      if (!ta) return toast('Mire o alvo agarrado', 'err');
      const body = D.stat('body');
      directDamage(ta, body, mode === 'choke' ? 'estrangulado' : 'derrubado no chão');
      if (mode === 'throwp') { tokConds(ta, ['CAI'], ['AGR']); tokConds(a, [], ['AGR']); }
      cprFxAll('fist', { from: me?.id, to: tgt?.id });
      return;
    }
    const skill = skillOf(mode);
    const stat = isMelee || mode === 'thrown' || w?.thrown ? 'dex' : 'ref';
    let mod = (+$('#amod', m).value || 0) + D.woundPen + (D.fx.all || 0) + (!isMelee ? D.fx.ranged || 0 : D.fx.melee || 0);
    if (['head', 'leg', 'item', 'weak'].includes(mode)) mod -= 8;
    mod += extras(isMelee, mode).reduce((s, [, v]) => s + v, 0);
    if (myToken(a)?.conds?.includes('AGR') && mode !== 'grab') mod -= 2;
    const luck = clamp(+$('#aluck', m).value || 0, 0, +d.luck || 0);
    if (luck) set(a, 'data.luck', (+d.luck || 0) - luck);
    const base = D.stat(stat) + D.lvl(skill) + D.bonus(skill) + mod + luck;
    const dvIn = $('#adv', m).value;
    const dv = (isMelee && mode !== 'weak') || mode === 'supp' ? null : dvIn === '' ? null : +dvIn;
    // munição (armas da ficha; as de cyberware/veículo usam a própria contagem)
    const real = w && w._src === 'sheet' ? w._i : null;
    if (real != null && w.kind === 'ranged' && !w.thrown && w.mag) set(a, `data.weapons.${real}.ammo`, Math.max(0, (+w.ammo || 0) - (mode === 'auto' || mode === 'supp' ? exoFx(w).autoAmmo || 10 : 1)));
    if (real != null && w.thrown) set(a, `data.weapons.${real}.ammo`, Math.max(0, (+w.ammo || 0) - 1));
    const atk = {
      k: isMelee && mode !== 'weak' ? (isVeh ? 'atk' : 'melee') : mode === 'supp' ? 'supp' : 'atk', mode, w: wi ?? -1, wname: w?.name || 'Desarmado', dv: isVeh && isMelee && mode !== 'weak' ? 0 : dv,
      scene: sc?.id, from: me?.id || null, to: tgt?.id || null, target: ta?.name || tgt?.name || '', actor: a.id, stat, skill, base,
      canDodge: !!TD?.canDodgeRanged && !isVeh, fx: w?.fx || 'fist', noFumble: d.role === 'solo' && D.solo.noFumble, jam: !!quality?.jam, wsrc: w?._src, wi: w?._i,
    };
    const notes = [`${STAT_NAME[stat]} ${D.stat(stat)} + ${SKILL[skill].n} ${D.lvl(skill)}${D.bonus(skill) ? ` + ${D.bonus(skill)}` : ''}${mod ? ` ${mod > 0 ? '+' : '−'} ${Math.abs(mod)}` : ''}${luck ? ` + Sorte ${luck}` : ''}`];
    roll(a, { label: `${w?.thrown && mode === 'single' ? 'Arremesso' : MODES[mode]}${w ? ` — ${w.name}` : ''}`, expr: `1d10${base >= 0 ? '+' : ''}${base}`, mode: 'cpr', meta: { cpr: atk, notes } });
    close();
  };
  m.onkeydown = (e) => { if (e.key === 'Escape') close(); };
}

/** Todas as armas disponíveis: as da ficha, as de cyberware instalado e a montada do veículo que dirige. */
export function allWeapons(a) {
  const d = a.data || {};
  const out = (d.weapons || []).map((w, i) => ({ ...w, _src: 'sheet', _i: i }));
  const seen = {};
  for (const c of (d.cyber || []).filter((x) => x.installed !== false)) {
    const key = CYB[c.id]?.weapon;
    if ((key === 'popup_melee' || key === 'popup_ranged') && c.wtype) { const base = weaponFrom(WEAPONS.find((x) => x.id === c.wtype) || WEAPONS[0]); out.push({ ...base, name: c.name, _src: 'cyber', _i: c.id }); continue; }
    if (!key || !CYBER_WEAPONS[key]) continue;
    seen[key] = (seen[key] || 0) + 1;
    out.push({ ...CYBER_WEAPONS[key], ammo: CYBER_WEAPONS[key].mag || 0, quality: CYBER_WEAPONS[key].quality || 'padrao', attach: [], _src: 'cyber', _i: c.id, name: CYBER_WEAPONS[key].name + (seen[key] > 1 ? ` ${seen[key]}` : '') });
  }
  for (const v of drivenBy(a)) for (const w of vehWeapons(v)) out.push({ ...w, _src: 'veh', _i: v.id });
  return out;
}

/** Defesa contra um ataque: DEX + Evasão + 1d10 (ou DEX + Briga num agarrão). */
export function cprDefend(defender, atkMsg) {
  const k = atkMsg.meta.cpr;
  const D = derived(defender);
  const skill = k.mode === 'grab' ? 'briga' : 'evasao';
  const base = D.dex + D.lvl(skill) + D.bonus(skill) + D.woundPen + (D.fx.all || 0);
  roll(defender, { label: `${k.mode === 'grab' ? 'Resistir ao agarrão' : 'Esquiva'} contra ${S.world.actors[k.actor]?.name || 'ataque'}`, expr: `1d10${base >= 0 ? '+' : ''}${base}`, mode: 'cpr', meta: { cpr: { k: 'def', vs: atkMsg.id, actor: defender.id } } });
}

/** Resistir a Disparo Supressivo: WILL + Concentração + 1d10. */
export function cprResistSupp(a, atkMsg) {
  const D = derived(a);
  const base = D.stat('will') + D.lvl('concentracao') + D.bonus('concentracao') + D.woundPen;
  roll(a, { label: 'Resistir à supressão (WILL + Concentração)', expr: `1d10${base >= 0 ? '+' : ''}${base}`, mode: 'cpr', meta: { cpr: { k: 'suppres', vs: atkMsg.id, actor: a.id } } });
}

/** Munição especial que troca o dano por um teste de resistência. */
const SAVE_AMMO = ['biotoxina', 'emp', 'flashbang', 'veneno', 'dormir', 'fumaca', 'lacrimogeneo'];
/** Rola o dano de um ataque que acertou (ou pede a resistência, se a munição não causa dano). */
export function cprDamage(atkMsg, margin = 0, exc = false) {
  const k = atkMsg.meta.cpr;
  const a = S.world.actors[k.actor];
  if (!a) return;
  const d = a.data, D = derived(a);
  const w = k.w >= 0 ? allWeapons(a)[k.w] : null;
  const x = exoFx(w);
  const ammo = w?.kind === 'ranged' ? w.ammoType || 'basica' : 'basica';
  const save = SAVE_AMMO.includes(ammo) || x.emp || x.save;
  if (save) {
    const def = AMMOBY[ammo];
    return send('chat', { actor: a.name, img: a.img || '', text: `${w?.name}: ${def?.name || 'efeito especial'} — ${def?.d || EXO[w.exotic]?.d}`, meta: { csave: { scene: k.scene, to: k.to, area: !!w?.explosive, ammo, exo: w?.exotic || '', attacker: a.id } } });
  }
  let expr = w ? (w.dmg === '0' ? '0' : w.dmg) : brawlDice(D.stat('body'), D.cyberarm);
  if (w && /½FOR|metade/i.test(expr)) expr = expr.replace(/\+?½FOR|\+?metade de FOR/gi, `+${Math.floor(D.stat('body') / 2)}`);
  let mult = 1, auto = 0;
  if (k.mode === 'auto') { expr = '2d6'; auto = Math.max(1, Math.min(margin, x.autoMax || w?.auto || 3)); }
  if (k.mode === 'shell') expr = '3d6';
  if (AMMOBY[ammo]?.fx?.junk && k.mode !== 'auto') expr = expr.replace(/^(\d+)d6/, (m0, n) => `${Math.max(1, +n - 1)}d6`);
  if (k.mode !== 'auto' && w) { const plus = (w.attach || []).filter((id) => ATT[id]?.dmg).length; if (plus) expr = expr.replace(/^(\d+)d6/, (m0, n) => `${Math.min(w.id === 'rifle_sniper' ? 6 : 5, +n + plus)}d6`); }
  if (k.mode === 'head') mult = derivedTarget(k)?.fx?.headX3 ? 3 : 2;
  if (k.mode === 'weak') mult = 2;
  let bonus = 0;
  // Ponto Fraco do Solo: primeiro ataque bem-sucedido da rodada
  const round = S.world.combat?.active ? S.world.combat.round : -1;
  if (d.role === 'solo' && D.solo.weak && d.soloWeakRound !== round) { bonus += D.solo.weak; set(a, 'data.soloWeakRound', round); }
  roll(a, {
    label: `Dano — ${k.wname}${auto ? ` (× ${auto})` : ''}${k.mode === 'head' ? ' (cabeça)' : ''}${k.mode === 'weak' ? ' (ponto fraco)' : ''}${ammo !== 'basica' ? ` [${AMMOBY[ammo]?.name}]` : ''}`,
    expr: bonus ? `${expr}+${bonus}` : expr,
    meta: { cdmg: { scene: k.scene, from: k.from, to: k.to, target: k.target, loc: k.mode === 'head' ? 'head' : 'body', mult, auto, half: k.mode === 'melee' || (w?.kind === 'melee' && k.mode !== 'thrown') || (w?.kind === 'melee' && ['head', 'leg', 'item'].includes(k.mode)), explosive: !!w?.explosive, leg: k.mode === 'leg', item: k.mode === 'item', shell: k.mode === 'shell', attacker: a.id, ammo, fx: { ...x, ...(AMMOBY[ammo]?.fx || {}) } } },
  });
}
function derivedTarget(k) { const t = S.world.scenes[k.scene]?.tokens[k.to]; const ta = t && S.world.actors[t.actor]; return ta && isCPRPerson(ta) ? derived(ta) : null; }

/** Aplica o dano de uma rolagem num alvo: SP do local, ablação, multiplicadores, Lesão Crítica, munição. */
export function cprApplyDamage(target, msg, tokenId) {
  if (target.kind === 'cveh') return vehicleDamage(target, msg);
  const k = msg.meta.cdmg, d = target.data, D = derived(target), fx = k.fx || {};
  let raw = msg.roll.total;
  if (k.auto) raw = msg.roll.total * k.auto;
  const loc = k.loc === 'head' ? 'head' : 'body';
  const spArmor = +d.armor?.[loc]?.cur || 0;
  const spCyber = D.cyberSP ? +(d.subSP?.[loc] ?? D.cyberSP) : 0;
  const sp0 = Math.max(spArmor, spCyber);
  let sp = k.half ? Math.ceil(sp0 / 2) : sp0;
  if (fx.ignoreSP11 && sp0 < 11) sp = 0;
  let through = Math.max(0, raw - sp);
  const sixes = msg.roll.dice.filter((x) => x.s === 6 && (x.v === 6 || (fx.explosiveAmmo && x.v === 5)) && !x.drop).length;
  // Tarô de Night City (opcional): 3+ seis contra um único alvo trocam a Lesão Crítica por uma carta
  const tarot = tarotOn() && sixes >= 3 && !k.explosive && !k.shell && !k.ram && !fx.noCrit && !fx.rubber && !fx.stun && !!k.attacker;
  const critHit = sixes >= 2 && !fx.noCrit && !fx.rubber && !fx.stun && !tarot;
  const wasMortal = (+d.hp?.cur || 0) < 1;
  let hpLoss = through * (k.mult || 1);
  // Deflexão de Dano do Solo: só o primeiro dano da rodada
  const round = S.world.combat?.active ? S.world.combat.round : -1;
  if (d.role === 'solo' && D.solo.deflect && hpLoss > 0 && d.soloDeflRound !== round) { hpLoss = Math.max(0, hpLoss - D.solo.deflect); set(target, 'data.soloDeflRound', round); }
  const lines = [`${raw} de dano${k.auto ? ` (${msg.roll.total} × ${k.auto})` : ''} contra SP ${sp}${k.half ? ` (metade de ${sp0})` : ''}${fx.ignoreSP11 && sp0 < 11 ? ' (ignora SP abaixo de 11)' : ''} no ${loc === 'head' ? 'rosto/cabeça' : 'corpo'}`];
  if (through > 0) {
    const ab = fx.noAblate || fx.rubber ? 0 : fx.ablate || 1;
    if (ab) {
      if (spArmor) set(target, `data.armor.${loc}.cur`, Math.max(0, spArmor - (fx.ablate4 ? 4 : ab)));
      if (spCyber) set(target, `data.subSP.${loc}`, Math.max(0, spCyber - ab)); // todas as fontes de SP do local desgastam juntas
    }
    lines.push(`passam ${through}${k.mult > 1 ? ` × ${k.mult}` : ''} → −${hpLoss} HP${ab ? `; SP ${sp0}→${Math.max(0, sp0 - ab)}` : ''}`);
    if (fx.fire || fx.fire4) { tokConds(target, ['FOG']); set(target, 'data.burn', fx.fire4 ? 4 : 2); lines.push(`pega FOGO (${fx.fire4 ? 4 : 2} no fim de cada turno)`); }
  } else lines.push('a armadura segurou tudo');
  if (fx.acid) { set(target, `data.armor.${loc}.cur`, Math.max(0, spArmor - 1)); lines.push('ácido: −1 SP'); }
  let hp = (+d.hp?.cur || 0) - hpLoss;
  if (critHit) { hp -= 5; lines.push('DOIS 6: LESÃO CRÍTICA (+5 direto no HP)'); }
  if (k.ram && !fx.rubber) { hp -= 5; lines.push('BATIDA: Traumatismo Cervical (+5 direto no HP)'); }
  if (wasMortal && hpLoss > 0 && !k.ram) { set(target, 'data.deathPen', (+d.deathPen || 0) + 1); lines.push('mortalmente ferido: Death Save +1'); }
  if ((fx.rubber || fx.stun) && (+d.hp?.cur || 0) > 1 && hp < 1) { hp = 1; lines.push(fx.stun ? 'fica INCONSCIENTE com 1 HP' : 'fica com 1 HP (borracha)'); if (fx.stun) tokConds(target, ['INC', 'CAI']); }
  set(target, 'data.hp.cur', hp);
  say(target, lines.join(' · ') + `. HP ${hp}/${D.hpMax}.`);
  if (through > 0 && k.leg) critFromAim(target, 8, 'body');
  if (through > 0 && k.item) say(target, 'larga o item que segurava (Disparo Concentrado no item).');
  if (tarot) tarotDraw(target);
  else if (k.ram) critFromAim(target, 8, 'head');
  else if ((critHit || (wasMortal && hpLoss > 0)) && !fx.rubber && !fx.stun) rollCrit(target, loc, !!fx.expansive);
  afterHp(target, hp, wasMortal, tokenId);
}
// ------------------------------------------------ munições sem dano: teste de resistência
const saveDef = (c) => {
  const f = { ...(AMMOBY[c.ammo]?.fx || {}), ...(c.exo ? EXO[c.exo]?.fx || {} : {}) };
  const name = c.exo && EXO[c.exo]?.fx && (EXO[c.exo].fx.emp || EXO[c.exo].fx.save) ? EXO[c.exo].name : AMMOBY[c.ammo]?.name || 'efeito';
  if (f.emp) return { ...f, name, dv: f.emp, skill: 'cybertec', stat: 'tech' };
  return { ...f, name, dv: f.save || 0, skill: 'resistir_tortura', stat: 'will' };
};
/** Quem está sujeito: o alvo, ou todos a até 2 quadrados (área de 5 × 5) do alvo, num explosivo. */
function saveTargets(c) {
  const sc = S.world.scenes[c.scene];
  const t0 = sc?.tokens[c.to];
  if (!t0) return [];
  const toks = c.area ? Object.values(sc.tokens).filter((t) => Math.max(Math.abs(t.x - t0.x), Math.abs(t.y - t0.y)) <= 2) : [t0];
  return toks.map((t) => S.world.actors[t.actor]).filter((a) => a && isCPRPerson(a) && !a.data.dead);
}
function saveHTML(m) {
  const c = m.meta.csave, f = saveDef(c);
  if (f.smoke) return '<div class="tbl"><b>FUMAÇA</b>Área de 10 × 10 m por 1 minuto: −4 para agir dentro dela; bloqueia a visão.</div>';
  const who = saveTargets(c).filter((a) => !(f.tear && derived(a).ids.has('cybereye')));
  return `<div class="tbl"><b>${esc(f.name).toUpperCase()} — RESISTIR DV ${f.dv}</b>${f.emp ? 'Cybertecnologia (TECH)' : 'WILL + Resistir Tortura/Drogas'} contra DV ${f.dv}.${who.filter((a) => canAct(a.id)).map((a) => `<br><button data-cpr="csave" data-m="${m.id}" data-a="${a.id}">${esc(a.name)}: resistir</button>`).join('')}</div>`;
}
function resistSave(a, c, m) {
  const f = saveDef(c), D = derived(a);
  const base = D.stat(f.stat) + D.lvl(f.skill) + D.bonus(f.skill) + D.woundPen;
  roll(a, { label: `Resistir: ${f.name}`, expr: `1d10${base >= 0 ? '+' : ''}${base}`, mode: 'cpr', meta: { cpr: { k: 'save', dv: f.dv, actor: a.id, ammo: c.ammo, exo: c.exo, vs: m.id } } });
}
function saveFail(k) {
  const f = saveDef(k);
  if (f.direct) return `Sofre ${f.direct} direto no HP.`;
  if (f.emp) return '2 peças de cyberware ou eletrônicos param de funcionar por 1 minuto.';
  if (f.flash) return 'Olho e Ouvido Danificados por 1 minuto (sem dano bônus).';
  if (f.tear) return 'Olho Danificado por 1 minuto (sem dano bônus).';
  if (f.ear) return 'Ouvido Danificado (sem dano bônus).';
  if (f.sleep) return 'Cai inconsciente por 1 minuto ou até sofrer dano.';
  return '';
}
function applySaveFail(a, k) {
  if (!a) return;
  const f = saveDef(k);
  const temp = (loc, n) => { const c = (loc === 'head' ? CRIT_HEAD : CRIT_BODY)[n]; addCrit(a, loc, n, { ...c, n: c.n + ' (1 minuto)', tr: 'passa em 1 minuto (10 rodadas)' }); };
  if (f.direct) roll(a, { label: `${f.name}: dano direto`, expr: f.direct, meta: { cdirect: { actor: a.id, why: f.name } } });
  if (f.flash) { temp('head', 4); temp('head', 10); }
  if (f.tear) temp('head', 4);
  if (f.ear) temp('head', 10);
  if (f.sleep) { tokConds(a, ['INC', 'CAI']); say(a, 'apaga: inconsciente por 1 minuto ou até sofrer dano.'); }
  if (f.emp) say(a, '2 peças de cyberware/eletrônicos param por 1 minuto (o Mestre escolhe).');
}

/** Dano direto no HP (estrangular, derrubar, fogo, dano cerebral). */
export function directDamage(target, n, why) {
  if (target.kind === 'cveh') return set(target, 'data.sdp.cur', Math.max(0, (+target.data.sdp?.cur || 0) - n));
  const D = derived(target);
  const was = +target.data.hp?.cur || 0;
  const hp = was - Math.max(0, n);
  set(target, 'data.hp.cur', hp);
  say(target, `sofre ${n} de dano direto (${why}). HP ${hp}/${D.hpMax}.`);
  afterHp(target, hp, was < 1);
}
function afterHp(a, hp, wasMortal) {
  const D = derived(a);
  if (hp < 1 && !wasMortal) {
    tokConds(a, ['MOR']);
    if (a.kind === 'cnpc' && a.data.tier === 'capanga') { set(a, 'data.dead', true); tokConds(a, ['INC']); say(a, 'cai: MORTALMENTE FERIDO (capanga fora de combate).'); return; }
    set(a, 'data.stable', false);
    say(a, `está MORTALMENTE FERIDO: −4 em todas as ações, −6 MOVE, Death Save no início de cada turno (precisa tirar abaixo de ${D.ds}).`);
  }
  if (hp >= 1 && wasMortal) tokConds(a, [], ['MOR']);
}
/** Dano num veículo: SP do veículo, PDE, ponto fraco ×2. */
function vehicleDamage(v, msg) {
  const k = msg.meta.cdmg, d = v.data;
  const raw = k.auto ? msg.roll.total * k.auto : msg.roll.total;
  const sp = k.fx?.ignoreSP11 && (+d.sp || 0) < 11 ? 0 : +d.sp || 0;
  const through = Math.max(0, raw - sp) * (k.mult || 1);
  const sdp = Math.max(0, (+d.sdp?.cur || 0) - through);
  set(v, 'data.sdp.cur', sdp);
  send('chat', { actor: v.name, img: v.img || '', text: `${raw} de dano contra SP ${sp}${k.mult > 1 ? ' (ponto fraco ×2)' : ''}: −${through} PDE. PDE ${sdp}/${d.sdp?.max}.${sdp <= 0 ? ' VEÍCULO DESTRUÍDO: não anda nem serve de cobertura.' : sdp <= (d.sdp?.max || 1) / 2 ? ' Abaixo da metade.' : ''}` });
  if (sdp <= 0) for (const t of tokensOf(v)) cprFxAll('grenade', { to: t.id });
}
/** Batida de veículo: Traumatismo Cervical (Lesão Crítica da cabeça nº 8) e os 5 de dano bônus. */
export function crashInjury(a, why) {
  if (!isCPRPerson(a) || a.data?.dead) return;
  critFromAim(a, 8, 'head');
  directDamage(a, 5, `${why}: Traumatismo Cervical`);
}
function critFromAim(target, n, loc) {
  const T = loc === 'head' ? CRIT_HEAD : CRIT_BODY;
  addCrit(target, loc, n, T[n]);
}
function addCrit(target, loc, n, c) {
  const list = [...(target.data.crits || []), { loc, roll: n, n: c.n, d: c.d, fx: c.fx, qf: c.qf, tr: c.tr, fixed: false }];
  set(target, 'data.crits', list);
  say(target, `LESÃO CRÍTICA — ${c.n}: ${c.d} (Reparo rápido: ${c.qf}; tratamento: ${c.tr})`);
  for (const t of tokensOf(target)) cprFxAll('crit', { to: t.id, text: c.n.toUpperCase() });
}
/** Rola 2d6 na tabela de lesão crítica; quem rolou aplica ao ver o resultado. */
export function rollCrit(target, loc, expansive = false) {
  roll(target, { label: `Lesão Crítica (${loc === 'head' ? 'cabeça' : 'corpo'})`, expr: '2d6', meta: { ccrit: { actor: target.id, loc, expansive } } });
}

// ========================================================== Death Save
export function deathSave(a) {
  const D = derived(a);
  roll(a, { label: `Death Save (abaixo de ${D.ds}, penalidade +${D.dsPen})`, expr: `1d10+${D.dsPen}`, meta: { cds: { actor: a.id, body: D.ds, pen: D.dsPen } } });
}

// ========================================================== iniciativa
export function cprInit(a, cid) {
  const D = derived(a);
  const c = cid || S.world.combat.list.find((x) => S.world.scenes[x.scene]?.tokens[x.token]?.actor === a.id)?.id || '';
  roll(a, { label: 'Iniciativa (REF + 1d10)', expr: `1d10+${D.init}`, meta: { init: { cid: c } } });
}

// ======================================================================= FICHA
const g = (a, p, dflt = '') => getPath(a, p) ?? dflt;
const txt = (a, p, ph = '', cls = '') => `<input type="text" data-path="${p}" value="${esc(g(a, p))}" placeholder="${esc(ph)}" class="${cls}">`;
const num = (a, p, cls = '') => `<input type="number" data-path="${p}" value="${esc(g(a, p, 0))}" class="${cls}">`;
const area = (a, p, ph = '', rows = 2) => `<textarea data-path="${p}" rows="${rows}" placeholder="${esc(ph)}">${esc(g(a, p))}</textarea>`;
const chk = (a, p, label) => `<label class="chk"><input type="checkbox" data-path="${p}" ${g(a, p, false) ? 'checked' : ''}><span>${label}</span></label>`;
const fld = (label, inner, cls = '') => `<label class="fld ${cls}"><span>${label}</span>${inner}</label>`;
const del = (p, i) => `<button class="x" data-act="cdel" data-path="${p}" data-i="${i}" title="Remover">✕</button>`;
const tabs = (w, defs) => `<nav class="stabs">${defs.map(([k, n]) => `<button data-act="tab" data-tab="${k}" class="${w.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;

// --------------------------------------------------------- cabeçalho, coluna lateral e estado (visual "interface")
const TIERS = [['capanga', 'Capanga (cai em 0 HP)'], ['tenente', 'Tenente'], ['chefe', 'Chefe (Death Save)']];
/** Barra segmentada (HP, Humanidade): n gomos, acesos conforme cur/max. */
const segBar = (cur, max, n = 20) => { const k = Math.round(clamp(cur / Math.max(1, max), 0, 1) * n); return `<span class="segs">${Array.from({ length: n }, (_, i) => `<i class="${i < k ? 'on' : ''}"></i>`).join('')}</span>`; };
function head(a, D) {
  const d = a.data, npc = a.kind === 'cnpc';
  const users = Object.values(S.world.users);
  const owner = isGM() ? fld('DONO', `<select data-path="owner" data-nullable="1"><option value="">— Mestre —</option>${users.filter((u) => u.role !== 'gm').map((u) => `<option value="${u.id}" ${a.owner === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`) : '';
  const hp = +d.hp?.cur || 0, luckMax = +d.stats?.luck || 0, luck = +d.luck || 0;
  const kicker = npc ? (TIERS.find((x) => x[0] === d.tier)?.[1] || 'NPC').split(' (')[0] : ROLE[d.role]?.n || 'Edgerunner';
  return `<div class="cxh">
    <div class="cxh-por" data-act="img" title="Clique para trocar a imagem" style="${a.img ? `background-image:url('${esc(a.img)}')` : ''}">${a.img ? '' : '<span>SEM<br>IMAGEM</span>'}<i class="scan"></i><em>${npc ? 'NPC' : 'EDGERUNNER'}</em></div>
    <div class="cxh-id">
      <small class="cxh-kick">// NIGHT CITY · ${esc(kicker.toUpperCase())}${npc ? '' : ` ${+d.rank || 0}`} · ID ${esc(a.id.slice(0, 6).toUpperCase())}</small>
      <input type="text" class="cxh-name" data-path="name" value="${esc(a.name)}" placeholder="HANDLE">
      <div class="cxh-meta">${npc
        ? `${fld('TIPO', `<select data-path="data.tier">${TIERS.map(([k, n]) => `<option value="${k}" ${d.tier === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${fld('PAPEL / FUNÇÃO', txt(a, 'data.realname', 'boostergang, segurança…'))}`
        : `${fld('PAPEL', `<select data-path="data.role">${ROLES.map(([k, n]) => `<option value="${k}" ${d.role === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${fld(`${esc(ROLE[d.role]?.a || 'HABILIDADE DE PAPEL')} (RANK)`, num(a, 'data.rank', 'n'), 'nogrow')}${fld('NOME REAL', txt(a, 'data.realname'))}`}</div>
      <div class="cxh-tools">${owner}${fld('COR', `<input type="color" data-path="data.accent" value="${esc(g(a, 'data.accent', '#19f0ff'))}">`, 'nogrow')}${a.img ? '<button data-act="noimg">remover imagem</button>' : ''}<button data-act="companion" title="Importar uma ficha do app Cyberpunk RED Companion (código de exportação ou arquivo JSON)">⇩ Companion</button></div>
    </div>
    <div class="cxh-vit">
      <div class="cxv-hp ${D.wound}"><div class="cxv-l"><span>HP</span><em>${esc(woundName(D.wound).toUpperCase())}</em></div><b>${num(a, 'data.hp.cur')}<i>/ ${D.hpMax}</i></b>${segBar(hp, D.hpMax, 24)}<small>FERIDO GRAVEMENTE ABAIXO DE ${D.sw}${D.woundPen ? ` · ${D.woundPen} EM TUDO` : ''}</small></div>
      <div class="cxv-row">
        <div class="cxv-sp" title="SP da cabeça (atual / máximo da armadura)"><span>SP CABEÇA</span><b>${D.spOf('head')}<i>/${+d.armor?.head?.sp || 0}</i></b></div>
        <div class="cxv-sp" title="SP do corpo (atual / máximo da armadura)"><span>SP CORPO</span><b>${D.spOf('body')}<i>/${+d.armor?.body?.sp || 0}</i></b></div>
        ${npc ? '' : `<div class="cxv-hum ${D.hum < 20 ? 'low' : ''}" title="Humanidade (detalhes na aba CYBERWARE)"><span>HUMANIDADE</span><b>${D.hum}<i>/${D.humMax}</i></b>${segBar(Math.max(0, D.hum), Math.max(1, D.humMax), 12)}</div>`}
      </div>
      ${npc ? '' : `<div class="cxv-luck" title="Pontos de Sorte da sessão"><span>SORTE</span><span class="pips">${Array.from({ length: Math.max(luckMax, luck) }, (_, i) => `<i class="${i < luck ? 'on' : ''}"></i>`).join('')}</span><b>${luck}/${luckMax}</b><button data-act="luckreset" title="Início da sessão: a Sorte volta ao máximo">↺</button></div>`}
    </div>
  </div>`;
}

/** Coluna lateral: os 10 STATs em blocos grandes, leituras derivadas e as ações rápidas. */
function sideCol(a, D) {
  const d = a.data;
  const tot = STATS.reduce((s, [k]) => s + (+d.stats?.[k] || 0), 0);
  return `<aside class="cxs">
    <h4>ATRIBUTOS <small title="Pacote Completo: 62 pontos, de 2 a 8">${tot} pts</small></h4>
    <div class="cxstats">${STATS.map(([k, n, full]) => {
      const eff = D.stat(k), base = +d.stats?.[k] || 0;
      return `<div class="cxstat ${eff !== base ? 'mod' : ''}" title="${esc(full)}${eff !== base ? ` — efetivo ${eff}` : ''} · clique no nome para testar">${num(a, 'data.stats.' + k, 'n')}<button data-act="stat" data-k="${k}">${n}</button>${eff !== base ? `<em>${eff}</em>` : ''}</div>`;
    }).join('')}</div>
    <h4>LEITURAS</h4>
    <div class="cxread">
      <div><span>INICIATIVA</span><b>REF ${D.init}</b></div>
      <div><span>MOVE</span><b>${D.move}<i> · ${D.move * M_PER_CELL} m</i></b></div>
      <div><span>DEATH SAVE</span><b>${D.ds}${D.dsPen ? `<i> +${D.dsPen}</i>` : ''}</b></div>
      <div><span>SORTE</span><b>${num(a, 'data.luck', 'n')}<i>/ ${+d.stats?.luck || 0}</i></b></div>
      ${D.pen ? `<div class="bad"><span>ARMADURA</span><b>−${D.pen}<i> REF DEX MOVE</i></b></div>` : ''}
      ${D.iface ? `<div><span>INTERFACE</span><b>${D.iface}<i> · ${D.netActions} ações NET</i></b></div>` : ''}
      ${a.kind === 'edge' ? `<div><span>EUROBUCKS</span><b>${(+d.eb || 0).toLocaleString('pt-BR')}<i> eb</i></b></div><div><span>REP · PM</span><b>${+d.rep || 0}<i> · ${+d.ip || 0} PM</i></b></div>` : ''}
    </div>
    <div class="cxs-acts"><button data-act="init" class="primary">⚡ Iniciativa</button>${D.wound === 'mortal' && !d.dead ? '<button data-act="ds" class="danger">☠ Death Save</button>' : ''}<button data-act="stabilize">✚ Estabilizar alguém</button></div>
  </aside>`;
}

/** Estado (aba Combate): dano e cura rápidos, descanso e lesões críticas. */
function statusBlock(a, D) {
  const d = a.data;
  const ride = rideOf(a);
  return `<section class="cxpanel"><h3>ESTADO <small>${esc(woundName(D.wound))}${d.dead ? ' · MORTO' : ''}</small></h3>
    ${ride ? `<div class="vride"><span>🚘 a bordo de <b>${esc(ride.v.name)}</b> · ${ride.s === 'd' ? (ride.v.data.type === 'air' ? 'piloto' : 'motorista') : 'passageiro'}</span><button data-act="vehopen" data-v="${ride.v.id}">Abrir veículo</button></div>` : ''}
    <div class="row dmg cxdmg"><input type="number" class="n" id="cdmg-${a.id}" placeholder="0" min="0"><button data-act="hurtbody">Dano no corpo (−SP)</button><button data-act="hurthead">Na cabeça</button><button data-act="hurtdirect">Direto no HP</button><button data-act="healn" class="okb">Curar</button></div>
    <div class="row wrap"><button data-act="rest" title="Um dia de descanso após estabilizado: recupera BODY em HP">Descanso (+${D.stat('body')} HP)</button><button data-act="addcrit" data-loc="body">+ Lesão no corpo (2d6)</button><button data-act="addcrit" data-loc="head">+ Lesão na cabeça (2d6)</button></div>
    ${(d.crits || []).length ? `<h4 class="cprh4">LESÕES CRÍTICAS</h4>${d.crits.map((c, i) => `<div class="card crit"><div class="row"><b class="grow">${esc(c.n)}</b><small>${c.loc === 'head' ? 'cabeça' : 'corpo'}</small>${del('data.crits', i)}</div><p class="tdesc">${esc(c.d)}</p><small class="hint">Reparo rápido: ${esc(c.qf)} · Tratamento: ${esc(c.tr)}</small></div>`).join('')}` : ''}
  </section>`;
}

function skillsBlock(a, D) {
  const d = a.data, edge = a.kind === 'edge';
  return `<section><h3>HABILIDADES <small>clique no nome para testar · (x2) custa o dobro${edge ? ` · <b>${+d.ip || 0} PM</b> disponíveis` : ''}</small></h3>
    <input type="text" class="cprfilter" placeholder="Filtrar habilidades…" data-skillfilter="1">
    <div class="cprskills">${SKILL_CATS.map((c) => `<div class="cprcat"><h4>${c.toUpperCase()}</h4>${SKILLS.filter((s) => s[4] === c).map(([k, n, st, x2]) => {
      const lv = D.lvl(k), bn = D.bonus(k), raw = +d.skills?.[k] || 0;
      const cost = ipSkill(x2, raw + 1);
      return `<div class="cprskill ${lv ? '' : 'zero'}" data-sk="${esc(n.toLowerCase())}"><button data-act="skill" data-k="${k}">${n}${x2 ? ' <sup>x2</sup>' : ''}</button><small>${STAT_NAME[st]}</small>${num(a, 'data.skills.' + k, 'n')}${edge && raw < 10 ? `<button class="ip" data-act="ipskill" data-k="${k}" title="Subir para ${raw + 1} gastando ${cost} PM">+</button>` : ''}<em title="${lv !== raw ? 'Chip de Habilidade' : ''}${bn ? ` · +${bn} de equipamento/cyberware/papel` : ''}">${D.base(k)}${bn ? '<i>*</i>' : ''}</em></div>`;
    }).join('')}</div>`).join('')}</div>
    <p class="hint">* inclui bônus de equipamento, cyberware, drogas ou Habilidade de Papel. PM: habilidade custa 20 × novo nível (×2 o dobro); Habilidade de Papel, 60 × novo rank.</p></section>`;
}

const qualTag = (w) => (w.quality === 'excelente' ? '<em class="q ex">EXCELENTE +1</em>' : w.quality === 'ma' ? '<em class="q ma">MÁ QUALIDADE</em>' : '');
function weaponsBlock(a) {
  const d = a.data, D = derived(a);
  const cyberW = allWeapons(a).filter((w) => w._src === 'cyber');
  const inv = d.ammo || [];
  return `<section><h3>ARMAS<button data-act="shop" data-sec="armas">◈ catálogo</button><button data-act="cadd" data-path="data.weapons">+ manual</button></h3>
    <div class="row wrap"><button data-act="atk" data-i="-1">👊 Briga / Agarrar (${brawlDice(D.stat('body'), D.cyberarm)})</button>${chk(a, 'data.cyberarm', 'Tem Cyberbraço')}</div>
    ${(d.weapons || []).map((w, i) => {
      const p = `data.weapons.${i}`;
      const cap = magCap(w);
      const exo = w.exotic ? EXO[w.exotic] : null;
      const atts = (w.attach || []).map((id) => ATT[id]?.name || id);
      return `<div class="card cprwep ${w.jammed ? 'jam' : ''}"><div class="row">${txt(a, p + '.name', 'Arma', 'grow strong')}${qualTag(w)}${exo ? '<em class="q exo">EXÓTICA</em>' : ''}<select data-path="${p}.quality"><option value="ma" ${w.quality === 'ma' ? 'selected' : ''}>Má</option><option value="padrao" ${!w.quality || w.quality === 'padrao' ? 'selected' : ''}>Padrão</option><option value="excelente" ${w.quality === 'excelente' ? 'selected' : ''}>Excelente</option></select>${del('data.weapons', i)}</div>
        <div class="row">${fld('DANO', txt(a, p + '.dmg', '3d6'))}${fld('TIPO', `<select data-path="${p}.kind"><option value="ranged" ${w.kind === 'ranged' ? 'selected' : ''}>À distância</option><option value="melee" ${w.kind === 'melee' ? 'selected' : ''}>Corpo a corpo</option></select>`)}
          ${w.kind === 'ranged' ? `${fld('TABELA', `<select data-path="${p}.range">${['pistola', 'smg', 'espingarda', 'rifle', 'sniper', 'arco', 'granadas', 'misseis'].map((k) => `<option ${w.range === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`)}
          ${fld('MUNIÇÃO', `<div class="row tight">${num(a, p + '.ammo', 'n')}<i>/</i>${num(a, p + '.mag', 'n')}</div>`)}` : ''}
          ${fld('HABILIDADE', `<select data-path="${p}.skill">${SKILLS.filter((s) => ['Luta', 'Armas à Distância'].includes(s[4]) || s[0] === 'atletismo').map(([k, n]) => `<option value="${k}" ${w.skill === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${fld('CDT', num(a, p + '.rof', 'n'), 'nogrow')}</div>
        ${w.kind === 'ranged' && calOf(w) ? `<p class="hint">Calibre: <b>${CAL_NAME[calOf(w)] || calOf(w)}</b> · carregada: <b>${esc(AMMOBY[w.ammoType || 'basica']?.name || 'Básica')}</b>${cap && cap !== +w.mag ? ` · carregador ${cap}` : ''}${atts.length ? ` · acessórios: ${esc(atts.join(', '))}` : ''}</p>` : atts.length ? `<p class="hint">Acessórios: ${esc(atts.join(', '))}</p>` : ''}
        ${exo ? `<p class="hint">${esc(exo.d)}</p>` : ''}${w.note ? `<p class="hint">${esc(w.note)}${w.src ? ` <em class="srcb">${esc(w.src)}</em>` : ''}</p>` : ''}
        <div class="row wrap">${w.jammed ? `<button data-act="unjam" data-i="${i}" class="danger" title="Uma Ação">⚠ Desencravar</button>` : weaponModes(w).map((md) => `<button data-act="atk" data-i="${i}" data-mode="${md}" class="${md === 'single' || md === 'melee' ? 'primary' : ''}">${MODES[md]}</button>`).join('')}
          ${w.kind === 'ranged' && (w.mag || w.thrown) ? `<button data-act="reload" data-i="${i}" title="Recarregar é uma Ação${exoFx(w).reload2 ? ' (esta arma: 2 Ações)' : ''}">⟳ Recarregar</button>` : ''}</div>
        ${w.auto || w.supp || w.explosive || w.shell ? `<p class="hint">${[w.auto ? `Automático ×${exoFx(w).autoMax || w.auto}` : '', w.supp ? 'Supressivo' : '', w.shell ? 'Cápsula expansiva' : '', w.explosive ? 'Explosivo (área 5 × 5 quadrados)' : ''].filter(Boolean).join(' · ')}</p>` : ''}</div>`;
    }).join('') || '<p class="empty">— sem armas na ficha —</p>'}
    ${cyberW.length ? `<h4 class="cprh4">ARMAS DE CYBERWARE</h4>${cyberW.map((w) => { const gi = allWeapons(a).indexOf(allWeapons(a).find((x) => x._src === 'cyber' && x.name === w.name)); return `<div class="card cprwep cyb"><div class="row"><b class="grow">${esc(w.name)}</b><small>${w.dmg} · CDT ${w.rof}</small>${weaponModes(w).slice(0, 3).map((md) => `<button data-act="atk" data-i="${gi}" data-mode="${md}">${MODES[md]}</button>`).join('')}</div></div>`; }).join('')}` : ''}
    <h4 class="cprh4">MUNIÇÃO NO INVENTÁRIO<button data-act="shop" data-sec="municao">◈ comprar</button></h4>
    ${inv.length ? `<div class="ammoinv">${inv.map((x, i) => `<div class="ammo"><b>${esc(AMMOBY[x.id]?.name || x.id)}</b><small>${CAL_NAME[x.cal] || x.cal}</small>${num(a, `data.ammo.${i}.n`, 'n')}${del('data.ammo', i)}</div>`).join('')}</div>` : '<p class="empty">— sem munição sobrando —</p>'}</section>`;
}

function armorBlock(a, D) {
  const d = a.data;
  const row = (loc, title) => {
    const p = `data.armor.${loc}`;
    return `<div class="card"><div class="row"><b class="grow">${title}</b>${fld('TROCAR', `<select data-act="armorpick" data-loc="${loc}"><option value="">— escolher —</option>${ARMORS.map((x) => `<option value="${x.id}">${x.name} (SP ${x.sp}${x.pen ? `, −${x.pen}` : ''})</option>`).join('')}<option value="none">Nenhuma</option></select>`)}</div>
      <div class="row">${fld('NOME', txt(a, p + '.name'))}${fld('SP MÁX.', num(a, p + '.sp', 'n'), 'nogrow')}${fld('SP ATUAL', num(a, p + '.cur', 'n'), 'nogrow')}${fld('PENALIDADE', num(a, p + '.pen', 'n'), 'nogrow')}<button data-act="repair" data-loc="${loc}" title="Reparar: SP volta ao máximo (Tecnologia de Armas ou trocar a armadura)">Reparar</button></div>
      ${D.cyberSP ? `<div class="row">${fld(`SP DE CYBERWARE (máx. ${D.cyberSP})`, num(a, `data.subSP.${loc}`, 'n'), 'nogrow')}<span class="hint grow">Trama Dérmica / Armadura Subdérmica: usa o maior SP e desgasta junto; recupera 1 por dia.</span></div>` : ''}</div>`;
  };
  return `<section><h3>ARMADURA <small>o SP cai 1 sempre que um ataque passa (ablação)</small><button data-act="shop" data-sec="armaduras">◈ catálogo</button></h3>${row('head', 'CABEÇA')}${row('body', 'CORPO')}${D.pen ? `<p class="hint warnc">Penalidade de armadura −${D.pen} em REF, DEX e MOVE (já aplicada).</p>` : ''}</section>`;
}

// ------------------------------------------------------------- cyberware: a cadeira do ripperdoc
/** Lado de cada implante de braço/perna (índice em data.cyber → 'R'|'L'): o que foi salvo, ou o que a ordem sugere
 *  (1º membro cibernético = direito, 2º = esquerdo; opcionais vão para o lado que tem membro). */
export function cyberSides(list) {
  const out = new Map();
  for (const cat of ['arm', 'leg']) {
    const items = list.map((c, i) => [c, i]).filter(([c]) => CYB[c.id]?.cat === cat);
    const found = items.filter(([c]) => CYB[c.id]?.foundation);
    let next = 0;
    for (const [c, i] of found) out.set(i, c.side || (next++ % 2 === 0 ? 'R' : 'L'));
    const has = (s) => found.some(([c, i]) => c.installed !== false && out.get(i) === s);
    for (const [c, i] of items) if (!out.has(i)) out.set(i, c.side || (has('R') || !has('L') ? 'R' : 'L'));
  }
  return out;
}
/** Zona do corpo de um implante. */
function cyberZone(c, i, sides) {
  const cat = CYB[c.id]?.cat;
  if (!cat) return 'custom';
  if (cat === 'arm' || cat === 'leg') return cat + (sides.get(i) || 'R');
  return cat;
}
const slotBoxes = (used, cap) => (cap > 20 ? `<span class="czn">${used}</span>` : `<span class="czbox">${Array.from({ length: Math.max(cap, used) }, (_, k) => `<i class="${k < used ? (k >= cap ? 'over' : 'on') : ''}"></i>`).join('')}</span><span class="czn">${used}/${cap}</span>`);
function cyberBlock(a, D, w) {
  const d = a.data;
  const list = d.cyber || [];
  const sides = cyberSides(list);
  const slots = cyberSlots(a);
  const by = {};
  list.forEach((c, i) => { (by[cyberZone(c, i, sides)] ||= []).push([c, i]); });
  const inst = (z) => (by[z] || []).filter(([c]) => c.installed !== false);
  // slots por zona; braços e pernas contam por lado (cada membro cibernético dá os seus slots)
  const zslots = (z, cat) => {
    if (cat !== 'arm' && cat !== 'leg') { const s = slots[cat]; return s ? { used: s.used, cap: s.cap } : { used: 0, cap: 0 }; }
    const per = CYBER_CATS[cat][1];
    const items = inst(z);
    const cap = items.filter(([c]) => CYB[c.id]?.foundation).length * per;
    // pareado (um em cada perna/braço) ocupa os seus slots em cada lado, não o dobro num lado só
    const used = items.filter(([c]) => !CYB[c.id]?.foundation && !CYB[c.id]?.chip && !CYB[c.id]?.limb).reduce((s2, [c]) => s2 + (CYB[c.id]?.slots ?? 1), 0);
    return { used, cap };
  };
  const row = ([c, i], cat) => {
    const def = CYB[c.id];
    const desc = c.desc || def?.d || '';
    return `<div class="cyi ${c.installed === false ? 'off' : ''} ${def?.foundation ? 'base' : ''}" title="${esc(desc)}"><b>${esc(c.name || def?.name || 'Implante')}</b><small>${def?.foundation ? 'BASE · ' : ''}${def?.paired ? 'PAR · ' : ''}HL ${+c.hl || 0}${c.installed === false ? ' · REMOVIDO' : ''}</small>
      <span class="cyb-b">${cat === 'arm' || cat === 'leg' ? `<button data-act="cybside" data-i="${i}" title="Passar para o outro lado">⇄</button>` : ''}<button data-act="hl" data-i="${i}" title="Rolar a perda de Humanidade deste implante">🎲</button>${c.installed === false ? `<button data-act="cybon" data-i="${i}" title="Reinstalar">⏻</button>` : `<button data-act="cyboff" data-i="${i}" title="Remover (fica guardado; a Humanidade perdida não volta)">⏏</button>`}${del('data.cyber', i)}</span></div>`;
  };
  const panel = ([z, n, name, cat]) => {
    const items = by[z] || [];
    const s = zslots(z, cat);
    const meat = (cat === 'arm' || cat === 'leg') && !s.cap;
    const side = ZONE_SIDE[z] || '';
    return `<div class="cz ${inst(z).length ? 'on' : ''} ${w.cz === z ? 'sel' : ''} ${s.used > s.cap && s.cap ? 'over' : ''}" data-z="${z}">
      <header data-act="cybzone" data-z="${z}"><i>${n}</i><b>${name}</b>${meat ? '<span class="czn">ORGÂNICO</span>' : slotBoxes(s.used, s.cap)}</header>
      <div class="czl">${items.map((x) => row(x, cat)).join('') || `<p class="cze">${meat ? '— carne e osso —' : cat === 'neural' || cat === 'eye' || cat === 'audio' ? '— sem a base instalada —' : '— slot livre —'}</p>`}</div>
      <button class="czadd" data-act="shop" data-sec="cyberware" data-cyb="${cat}" data-side="${side}" title="Abrir o catálogo de ${esc(CYBER_CATS[cat][0])}${side ? ` para o lado ${side === 'R' ? 'direito' : 'esquerdo'}` : ''}">+ instalar</button>
    </div>`;
  };
  const st = Object.fromEntries(ZONES.map(([z]) => [z, { on: inst(z).length > 0 }]));
  const left = ['neural', 'audio', 'fashion', 'armR', 'legR'], right = ['eye', 'external', 'internal', 'armL', 'legL'];
  const Z = (k) => ZONES.find((x) => x[0] === k);
  const hum = D.hum, humP = clamp((Math.max(0, hum) / Math.max(1, 10 * (+d.stats?.emp || 0))) * 100, 0, 100);
  const borg = by.borg || [], custom = by.custom || [];
  const selZ = w.cz && ZONES.find((x) => x[0] === w.cz);
  const detail = selZ ? `<div class="cyb-detail"><h4><i>${selZ[1]}</i> ${selZ[2]}<button data-act="cybzone" data-z="${selZ[0]}" title="Fechar">✕</button></h4>${(by[selZ[0]] || []).map(([c]) => `<div class="cyd"><b>${esc(c.name || CYB[c.id]?.name || 'Implante')}</b><p>${esc(c.desc || CYB[c.id]?.d || '')}</p><small>${CYB[c.id] ? `Instalação: ${esc(CYB[c.id].install)} · ${CYB[c.id].cost}eb · HL ${esc(String(CYB[c.id].hlDice || CYB[c.id].hl || 0))}` : ''}</small></div>`).join('') || '<p class="cze">Nada instalado aqui. Use “+ instalar” no painel da zona.</p>'}</div>` : '<p class="hint cyb-tip">Clique numa parte do corpo (ou no número) para ver os detalhes dos implantes dela.</p>';
  return `<section class="cybdoc">
    <div class="cyb-top">
      <div class="cyb-hum ${hum < 20 ? 'danger' : ''}" style="--p:${humP}%"><span>HUMANIDADE</span><b>${num(a, 'data.humanity.cur', 'n')}<i>/ ${D.humMax}</i></b><em>EMP ${D.emp}${D.emp < (+d.stats?.emp || 0) ? ` (base ${d.stats.emp})` : ''}</em><div class="cyb-humbar"></div></div>
      <div class="cyb-tools"><button data-act="shop" data-sec="cyberware" data-cyb="all" class="primary">◈ Catálogo e instalação</button><button data-act="cadd" data-path="data.cyber">+ manual</button></div>
    </div>
    ${hum < 0 ? '<p class="badc cyb-psy">⚠ CYBERPSICOSE — o personagem passa ao controle do Mestre.</p>' : ''}
    <div class="cyb-stage">
      <div class="cyb-col">${left.map((k) => panel(Z(k))).join('')}</div>
      <div class="cyb-fig">${dollSVG(st, w.cz || '')}</div>
      <div class="cyb-col">${right.map((k) => panel(Z(k))).join('')}</div>
    </div>
    <div class="cyb-bot">
      <div class="cz wide ${borg.some(([c]) => c.installed !== false) ? 'on' : ''}"><header><i>11</i><b>BORGWARE</b><span class="czn">${borg.length}</span></header><div class="czl">${borg.map((x) => row(x, 'borg')).join('') || '<p class="cze">— nenhum —</p>'}</div><button class="czadd" data-act="shop" data-sec="cyberware" data-cyb="borg">+ instalar</button></div>
      ${custom.length ? `<div class="cz wide on"><header><i>··</i><b>OUTROS (manuais)</b></header>${custom.map(([c, i]) => `<div class="card"><div class="row">${txt(a, `data.cyber.${i}.name`, 'Implante', 'grow strong')}${fld('HL', num(a, `data.cyber.${i}.hl`, 'n'), 'nogrow')}${fld('DADOS', txt(a, `data.cyber.${i}.hlDice`, '2d6'), 'nogrow')}<button data-act="hl" data-i="${i}">🎲 HL</button>${del('data.cyber', i)}</div>${area(a, `data.cyber.${i}.desc`, 'Efeito', 1)}</div>`).join('')}</div>` : ''}
    </div>
    ${detail}
    <h4 class="cprh4">TERAPIA</h4>
    <div class="row wrap"><button data-act="therapy" data-t="std" title="Psiquiatra: DV 15; recupera 2d6 de Humanidade (500eb)">Terapia padrão (2d6, 500eb)</button><button data-act="therapy" data-t="ext" title="DV 17; recupera 4d6 (1000eb)">Terapia extrema (4d6, 1000eb)</button><button data-act="therapy" data-t="add" title="DV 15; cura um vício (1000eb)">Terapia de vício (1000eb)</button></div>
    <p class="hint">A EMP cai 1 a cada 10 de Humanidade perdida. O máximo cai 2 por implante com perda (4 por Borgware); terapia não passa desse máximo. Cada Cyberbraço dá 4 slots e cada Cyberperna 3, no lado em que está.</p></section>`;
}

function netBlock(a, D) {
  const d = a.data;
  const used = (d.net?.programs || []).reduce((s, p) => s + (p.ice ? 2 : 1), 0) + (d.net?.hardware || []).reduce((s, h) => s + (+h.slots || 1), 0);
  return `<section><h3>NETRUNNING <small>Interface ${D.iface} · ${D.netActions} Ações NET por turno</small><button data-act="shop" data-sec="net">◈ catálogo</button><button data-act="netopen">⌬ Abrir a Rede</button></h3>
    ${d.role === 'netrunner' ? '' : `<div class="row">${fld('INTERFACE (sem o papel de Netrunner)', num(a, 'data.net.iface'), 'nogrow')}</div>`}
    <div class="row">${fld('CYBERDECK', txt(a, 'data.net.deck.name'))}${fld('SLOTS', num(a, 'data.net.deck.slots', 'n'), 'nogrow')}<span class="hint ${used > (+d.net?.deck?.slots || 7) ? 'badc' : ''}">usados: ${used}</span></div>
    ${(d.net?.hardware || []).length ? `<h4 class="cprh4">HARDWARE</h4>${d.net.hardware.map((h, i) => `<div class="card"><div class="row"><b class="grow">${esc(h.name)}</b><small>${h.slots} slot(s)</small>${del('data.net.hardware', i)}</div><p class="tdesc">${esc(h.d || '')}</p></div>`).join('')}` : ''}
    <h4 class="cprh4">PROGRAMAS</h4>
    ${(d.net?.programs || []).map((p, i) => `<div class="card prog ${p.destroyed ? 'dead' : ''} ${p.active ? 'on' : ''}"><div class="row"><b class="grow">${esc(p.name)}</b><small>${esc(p.cls)} · ATK ${p.atk} · DEF ${p.def}${p.rez?.max ? ` · REZ ${p.rez.cur}/${p.rez.max}` : ''}</small>${p.destroyed ? `<em class="badc">DESTRUÍDO</em><button data-act="progfix" data-i="${i}" title="Reinstalar do Backup / recomprar">Restaurar</button>` : `<button data-act="progtoggle" data-i="${i}">${p.active ? 'Desativar' : 'Ativar'}</button>`}${del('data.net.programs', i)}</div><p class="tdesc">${esc(p.d || '')}</p></div>`).join('') || '<p class="empty">— deck vazio —</p>'}</section>`;
}

function soloBlock(a) {
  const d = a.data;
  const sum = SOLO_PARTS.reduce((s, [k]) => s + (+d.solo?.[k] || 0), 0);
  const fx = soloFx(d.solo);
  return `<section><h3>CONSCIÊNCIA DE COMBATE <small class="${sum > (+d.rank || 0) ? 'badc' : ''}">${sum}/${+d.rank || 0} pontos distribuídos</small></h3>
    <div class="cprgrid">${SOLO_PARTS.map(([k, n, x]) => `<label class="cprcell" title="${esc(x)}"><span>${n}</span>${num(a, 'data.solo.' + k, 'n')}</label>`).join('')}</div>
    <p class="hint">Efeito atual: deflexão −${fx.deflect} · ${fx.noFumble ? 'ignora Falha Crítica' : 'sem recuperação (4 pontos)'} · iniciativa +${fx.init} · precisão +${fx.precision} · ponto fraco +${fx.weak} · Percepção +${fx.threat}. Redistribuir custa uma Ação. Tudo é aplicado automaticamente.</p></section>`;
}

function equipBlock(a, D) {
  const d = a.data;
  const drugs = d.drugs || [];
  const month = (+d.rent || 0) + (+d.lifestyleCost || 0);
  return `<section><h3>EUROBUCKS E PROGRESSO</h3>
    <div class="row">${fld('EUROBUCKS', num(a, 'data.eb'))}${fld('REPUTAÇÃO', num(a, 'data.rep', 'n'), 'nogrow')}${fld('PONTOS DE MELHORIA', num(a, 'data.ip', 'n'), 'nogrow')}<button data-act="shop">◈ Abrir o catálogo</button></div>
    <p class="hint">${esc(REPUTATION[clamp(+d.rep || 0, 0, 10)])}</p>
    <div class="row wrap"><button data-act="facedown" title="COOL + Reputação + 1d10 contra o oponente">😠 Encarada (Facedown)</button><button data-act="salvage" title="Downtime de uma semana: Tecnologia Básica para achar peças (Salvaging Night City)">🔧 Garimpo</button>${a.kind === 'edge' && d.role ? `<button data-act="iprole" title="Subir o rank da Habilidade de Papel (60 × novo rank)">+ Rank de ${esc(ROLE[d.role]?.a || '')} (${ipRole((+d.rank || 0) + 1)} PM)</button>` : ''}</div></section>
  <section><h3>MORADIA E ESTILO DE VIDA<button data-act="shop" data-sec="moradia">◈ opções</button></h3>
    <div class="row">${fld('MORADIA', txt(a, 'data.housing', 'Na rua'))}${fld('ALUGUEL/MÊS', num(a, 'data.rent', 'n'), 'nogrow')}${fld('ESTILO DE VIDA', txt(a, 'data.lifestyle', 'Kibble'))}${fld('CUSTO/MÊS', num(a, 'data.lifestyleCost', 'n'), 'nogrow')}</div>
    <div class="row"><button data-act="paymonth" ${month ? '' : 'disabled'}>Pagar o mês (${month}eb)</button>${chk(a, 'data.fatigue', 'Fatigado / mal dormido (−2)')}</div></section>
  <section><h3>EQUIPAMENTO<button data-act="shop" data-sec="equip">◈ catálogo</button><button data-act="cadd" data-path="data.gear">+ manual</button></h3>
    ${(d.gear || []).map((x, i) => `<div class="row gearrow">${txt(a, `data.gear.${i}.name`, 'Item', 'grow')}${GEARBY[x.id]?.bonus ? `<em class="okc" title="Bônus aplicado">${Object.entries(GEARBY[x.id].bonus).map(([k, v]) => `${SKILL[k]?.n} +${v}`).join(', ')}</em>` : ''}${txt(a, `data.gear.${i}.desc`, 'Notas', 'grow')}${del('data.gear', i)}</div>`).join('') || '<p class="empty">—</p>'}</section>
  <section><h3>DROGAS<button data-act="shop" data-sec="drogas">◈ catálogo</button></h3>
    ${drugs.map((x, i) => { const def = DRUGS.find((z) => z.id === x.id); return `<div class="card drug ${x.active ? 'on' : ''} ${x.addicted ? 'addict' : ''}"><div class="row"><b class="grow">${esc(def?.name || x.id)}</b><small>${+x.doses || 0} dose(s) · ${esc(def?.dur || '')}</small>
      ${x.active ? `<button data-act="drugend" data-i="${i}">Fim do efeito (DV ${def?.dv})</button>` : `<button data-act="drugtake" data-i="${i}" ${+x.doses > 0 ? '' : 'disabled'}>Tomar</button>`}${x.addicted ? '<em class="badc">VICIADO</em>' : ''}${del('data.drugs', i)}</div><p class="tdesc">${esc(x.active ? def?.d : x.addicted ? def?.sec : def?.d)}</p></div>`; }).join('') || '<p class="empty">—</p>'}</section>`;
}

function lifeBlock(a) {
  const d = a.data;
  return `<section><h3>CAMINHO DE VIDA</h3>${area(a, 'data.lifepath', 'Origem cultural, personalidade, roupas, família, crise de infância, amigos, inimigos, romance trágico, objetivo de vida…', 6)}</section>
    <section><h3>CONTATOS<button data-act="cadd" data-path="data.contacts">+ contato</button></h3>
      ${(d.contacts || []).map((c, i) => `<div class="row">${txt(a, `data.contacts.${i}.name`, 'Nome', 'grow')}<select data-path="data.contacts.${i}.rel">${['Amigo', 'Inimigo', 'Romance', 'Contato', 'Família'].map((r) => `<option ${c.rel === r ? 'selected' : ''}>${r}</option>`).join('')}</select>${txt(a, `data.contacts.${i}.desc`, 'Notas', 'grow')}${del('data.contacts', i)}</div>`).join('') || '<p class="empty">—</p>'}</section>
    <section><h3>NOTAS</h3>${area(a, 'data.notes', 'Notas', 5)}</section>`;
}

export function cprSheetHTML(a, w) {
  if (a.kind === 'cveh') return vehSheetHTML(a, w);
  const D = derived(a);
  const defs = a.kind === 'cnpc'
    ? [['armas', 'COMBATE'], ['hab', 'HABILIDADES'], ['cyber', 'CYBERWARE'], ['equip', 'EQUIP.'], ['net', 'NET']]
    : [['armas', 'COMBATE'], ['hab', 'HABILIDADES'], ['cyber', 'CYBERWARE'], ['equip', 'EQUIP.'], ['papel', 'PAPEL'], ['net', 'NET'], ['vida', 'VIDA']];
  if (!defs.some(([k]) => k === w.tab)) w.tab = 'armas';
  let body = '';
  if (w.tab === 'armas') body = statusBlock(a, D) + weaponsBlock(a) + armorBlock(a, D);
  else if (w.tab === 'hab') body = skillsBlock(a, D);
  else if (w.tab === 'cyber') body = cyberBlock(a, D, w);
  else if (w.tab === 'equip') body = equipBlock(a, D);
  else if (w.tab === 'papel') body = (a.data.role === 'solo' ? soloBlock(a) : '') + roleHTML(a, D);
  else if (w.tab === 'net') body = netBlock(a, D);
  else body = lifeBlock(a);
  return `<div class="cxsheet ${D.wound}">${head(a, D)}<div class="cxbody">${sideCol(a, D)}<div class="cxmain">${tabs(w, defs)}<div class="tabbody ${w.tab === 'cyber' ? 'cybtab' : ''}">${body}</div></div></div></div>`;
}

export const cprSheetTitle = (a) => a.kind === 'cveh' ? `VEÍCULO // ${a.name}` : `${a.kind === 'cnpc' ? 'NPC' : ROLE[a.data?.role]?.n?.toUpperCase() || 'EDGERUNNER'} // ${a.name}`;

/** Após editar um campo: HP máximo segue BODY e WILL; Humanidade máxima segue EMP. */
export function cprOnChange(a, path) {
  if (/^data\.stats\.(body|will)$/.test(path)) {
    const D = derived(a), oldMax = +a.data.hp?.max || 0, cur = +a.data.hp?.cur || 0;
    set(a, 'data.hp.max', D.hpMax);
    if (cur > D.hpMax || cur === oldMax) set(a, 'data.hp.cur', D.hpMax); // estava com a vida cheia: acompanha
  }
  if (path === 'data.stats.emp') set(a, 'data.humanity', { cur: 10 * (+a.data.stats.emp || 0), max: 10 * (+a.data.stats.emp || 0) });
  if (path === 'data.stats.luck') set(a, 'data.luck', +a.data.stats.luck || 0);
}

// -------------------------------------------------------------- ações
const NEW = {
  'data.weapons': () => weaponFrom(WEAPONS[1]),
  'data.cyber': () => ({ name: '', hl: 0, hlDice: '2d6', desc: '', installed: true }),
  'data.gear': () => ({ name: '', desc: '' }),
  'data.contacts': () => ({ name: '', rel: 'Amigo', desc: '' }),
};
const THERAPY = { std: ['Terapia padrão', 15, '2d6', 500], ext: ['Terapia extrema', 17, '4d6', 1000], add: ['Terapia de vício', 15, null, 1000] };
export async function cprAct(w, a, b) {
  if (a.kind === 'cveh') return vehAct(w, a, b);
  const d = a.data, ds = b.dataset, i = +ds.i;
  const arr = (p) => [...(getPath(a, p) || [])];
  switch (ds.act) {
    case 'cadd': return set(a, ds.path, [...arr(ds.path), NEW[ds.path]()]);
    case 'cdel': { const x = arr(ds.path); x.splice(i, 1); return set(a, ds.path, x); }
    case 'shop': case 'ccomp': {
      const { openShop } = await import('./cpr-shop.js');
      return openShop(ds.sec || (ds.kind === 'programs' ? 'net' : ds.kind === 'weapons' ? 'armas' : ''), a.id, { cyb: ds.cyb, side: ds.side });
    }
    // cadeira do ripperdoc: seleciona a zona do corpo; troca o lado de um implante de braço/perna
    case 'cybzone': w.cz = w.cz === ds.z ? '' : ds.z; return emit('actor', a.id, 'ui');
    case 'cybside': { const cur = cyberSides(d.cyber || []).get(i) || 'R'; return set(a, `data.cyber.${i}.side`, cur === 'R' ? 'L' : 'R'); }
    case 'companion': { const { importDialog } = await import('./cpr-import.js'); return importDialog(a); }
    case 'vehopen': { const { openSheet } = await import('./sheets.js'); return openSheet(ds.v); }
    case 'netopen': { const n = await import('./cpr-net.js'); return n.openArchWindow?.(); }
    case 'stat': return cprCheck(a, { stat: ds.k, skill: '', vs: 'dv', dv: 13, label: `Teste de ${STAT_NAME[ds.k]}` });
    case 'skill': return cprCheck(a, { skill: ds.k, vs: 'dv', dv: 13, label: SKILL[ds.k].n });
    case 'ipskill': {
      const s = SKILL[ds.k], lv = +d.skills?.[ds.k] || 0, cost = ipSkill(s.x2, lv + 1);
      if ((+d.ip || 0) < cost) return toast(`Precisa de ${cost} PM (tem ${+d.ip || 0})`, 'err');
      set(a, 'data.ip', (+d.ip || 0) - cost); set(a, `data.skills.${ds.k}`, lv + 1);
      return say(a, `treina ${s.n} até ${lv + 1} (−${cost} PM).`);
    }
    case 'iprole': {
      const r = +d.rank || 0, cost = ipRole(r + 1);
      if (r >= 10) return toast('Rank máximo', 'err');
      if ((+d.ip || 0) < cost) return toast(`Precisa de ${cost} PM (tem ${+d.ip || 0})`, 'err');
      set(a, 'data.ip', (+d.ip || 0) - cost); set(a, 'data.rank', r + 1);
      return say(a, `sobe ${ROLE[d.role]?.a} para o rank ${r + 1} (−${cost} PM).`);
    }
    case 'atk': return cprAttack(a, i, ds.mode);
    case 'unjam': set(a, `data.weapons.${i}.jammed`, false); return say(a, `desencrava ${d.weapons[i].name} (uma Ação).`);
    case 'reload': return reloadFlow(a, i);
    case 'armorpick': return;
    case 'repair': return set(a, `data.armor.${ds.loc}.cur`, +d.armor?.[ds.loc]?.sp || 0);
    case 'hurtbody': case 'hurthead': case 'hurtdirect': {
      const n = +$(`#cdmg-${a.id}`, w.el).value || 0;
      if (n <= 0) return;
      if (ds.act === 'hurtdirect') return directDamage(a, n, 'ajuste');
      return cprApplyDamage(a, { roll: { total: n, dice: [] }, meta: { cdmg: { loc: ds.act === 'hurthead' ? 'head' : 'body', mult: 1 } } });
    }
    case 'healn': { const n = +$(`#cdmg-${a.id}`, w.el).value || 0; if (n > 0) heal(a, n, 'ajuste'); return; }
    case 'rest': {
      if (+d.hp?.cur < 1 && !d.stable) return toast('Precisa estar estabilizado', 'err');
      if (D0(a).cyberSP) set(a, 'data.subSP', { head: Math.min(D0(a).cyberSP, (+d.subSP?.head || 0) + 1), body: Math.min(D0(a).cyberSP, (+d.subSP?.body || 0) + 1) });
      return heal(a, derived(a).stat('body'), 'um dia de descanso');
    }
    case 'luckreset': return set(a, 'data.luck', +d.stats?.luck || 0);
    case 'init': return cprInit(a);
    case 'ds': return deathSave(a);
    case 'stabilize': return stabilizeFlow(a);
    case 'addcrit': return rollCrit(a, ds.loc);
    case 'hl': {
      const c = d.cyber[i];
      const dice = CYB[c.id]?.hlDice || c.hlDice || '2d6';
      if (!dice) return toast('Este implante não custa Humanidade');
      return roll(a, { label: `Perda de Humanidade: ${c.name || 'implante'}`, expr: dice.replace('/2', ''), meta: { chl: { actor: a.id, idx: i, half: dice.endsWith('/2') } } });
    }
    case 'cyboff': set(a, `data.cyber.${i}.installed`, false); return say(a, `remove ${d.cyber[i].name} (a Humanidade perdida não volta).`);
    case 'cybon': set(a, `data.cyber.${i}.installed`, true); return say(a, `reinstala ${d.cyber[i].name}.`);
    case 'therapy': {
      const [n, dv, dice, cost] = THERAPY[ds.t];
      if ((+d.eb || 0) < cost && !isGM()) return toast(`Custa ${cost}eb`, 'err');
      set(a, 'data.eb', Math.max(0, (+d.eb || 0) - cost));
      if (ds.t === 'add') {
        const addicted = (d.drugs || []).map((x, j) => [x, j]).filter(([x]) => x.addicted);
        if (!addicted.length) return toast('Nenhum vício para tratar', 'err');
        say(a, `faz ${n} (${cost}eb): o terapeuta testa contra DV ${dv}.`);
        return roll(a, { label: `${n}: o terapeuta testa (DV ${dv})`, expr: '1d10', mode: 'cpr', meta: { ctherapy: { actor: a.id, t: ds.t, dv }, notes: ['Some a habilidade do terapeuta (Medtech: Tecnologia Médica; psiquiatra NPC: base 14) ao resultado'] } });
      }
      say(a, `faz ${n} (${cost}eb, um mês). O terapeuta precisa superar DV ${dv}.`);
      return roll(a, { label: `${n}: recuperação de Humanidade`, expr: dice, meta: { ctherapy: { actor: a.id, t: ds.t, dv } } });
    }
    case 'facedown': {
      const D = derived(a);
      const base = D.stat('cool') + (+d.rep || 0);
      return roll(a, { label: 'Encarada (COOL + Reputação)', expr: `1d10+${base}`, mode: 'cpr', meta: { cpr: { k: 'facedown', actor: a.id }, notes: [`COOL ${D.stat('cool')} + Reputação ${+d.rep || 0}. O oponente faz o mesmo; quem perder recua ou sofre −2 contra o vencedor. Empate: nada acontece.`] } });
    }
    case 'salvage': return salvage(a);
    case 'paymonth': {
      const n = (+d.rent || 0) + (+d.lifestyleCost || 0);
      if ((+d.eb || 0) < n) return toast(`Faltam ${n - (+d.eb || 0)}eb: sem pagar, vai morar na rua`, 'err');
      set(a, 'data.eb', (+d.eb || 0) - n);
      return say(a, `paga o mês: ${d.housing || 'moradia'} + ${d.lifestyle || 'estilo de vida'} (${n}eb).`);
    }
    case 'drugtake': {
      const x = d.drugs[i], def = DRUGS.find((z) => z.id === x.id);
      set(a, `data.drugs.${i}`, { ...x, doses: (+x.doses || 0) - 1, active: true });
      say(a, `toma ${def.name}: ${def.d}`);
      if (x.id === 'black_lace') roll(a, { label: 'Black Lace: perda de Humanidade', expr: '2d6', meta: { chl: { actor: a.id, drug: i } } });
      return;
    }
    case 'drugend': {
      const x = d.drugs[i], def = DRUGS.find((z) => z.id === x.id), D = derived(a);
      set(a, `data.drugs.${i}.active`, false);
      const base = D.stat('will') + D.lvl('resistir_tortura') + D.bonus('resistir_tortura');
      return roll(a, { label: `${def.name}: resistir ao efeito secundário`, expr: `1d10+${base}`, mode: 'cpr', meta: { cpr: { k: 'check', dv: def.dv, actor: a.id }, cdrug: { actor: a.id, i, dv: def.dv } } });
    }
    case 'progtoggle': {
      const p = d.net.programs[i];
      set(a, `data.net.programs.${i}.active`, !p.active);
      return say(a, `${p.active ? 'desativa' : 'ativa'} o programa ${p.name} (Ação NET).`);
    }
    case 'progfix': {
      const p = d.net.programs[i];
      set(a, `data.net.programs.${i}`, { ...p, destroyed: false, active: false, rez: { cur: p.rez?.max || 0, max: p.rez?.max || 0 } });
      return say(a, `restaura ${p.name}${(d.net?.hardware || []).some((h) => h.id === 'backup') ? ' do Backup Drive (Ação Carnal)' : ''}.`);
    }
  }
  return roleAct(w, a, b);
}
const D0 = (a) => derived(a);
/** Recarregar: escolhe a munição do inventário pelo calibre da arma. */
async function reloadFlow(a, i) {
  const d = a.data, wp = d.weapons[i];
  const cap = magCap(wp) || +wp.mag || 0;
  const cal = calOf(wp);
  const inv = (d.ammo || []).map((x, j) => [x, j]).filter(([x]) => cal && (x.cal === cal || (cal === 'balote' && x.cal === 'cartucho')) && +x.n > 0);
  const two = exoFx(wp).reload2 ? ' (2 Ações)' : ' (uma Ação)';
  if (!inv.length) {
    set(a, `data.weapons.${i}.ammo`, cap);
    return say(a, `recarrega ${wp.name}${two}${cal ? ' — sem munição no inventário: o Mestre decide se havia' : ''}.`);
  }
  const m = $('#modal');
  m.innerHTML = `<div class="dlg cprdlg"><h3>RECARREGAR // ${esc(wp.name)}</h3><p class="hint">Carregador: ${wp.ammo}/${cap}. Trocar o tipo descarta o que estava na arma de volta ao inventário.</p>
    <div class="plist">${inv.map(([x, j]) => `<button class="pitem" data-j="${j}"><b>${esc(AMMOBY[x.id]?.name || x.id)}</b><small>${CAL_NAME[x.cal]} · ${x.n} no inventário</small><span>${esc(AMMOBY[x.id]?.d || '')}</span></button>`).join('')}</div>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button></div></div>`;
  m.classList.add('show');
  const j = await new Promise((res) => { m.onclick = (e) => { const bt = e.target.closest('button'); if (e.target === m || bt?.dataset.x) res(null); else if (bt?.dataset.j) res(+bt.dataset.j); }; });
  m.classList.remove('show'); m.onclick = null;
  if (j == null) return;
  const ammo = [...d.ammo].map((x) => ({ ...x }));
  const pick = ammo[j];
  let loaded = +wp.ammo || 0;
  if ((wp.ammoType || 'basica') !== pick.id && loaded) { // devolve as balas antigas
    const k = ammo.findIndex((x) => x.id === (wp.ammoType || 'basica') && x.cal === pick.cal);
    if (k >= 0) ammo[k].n = +ammo[k].n + loaded; else ammo.push({ id: wp.ammoType || 'basica', cal: pick.cal, n: loaded });
    loaded = 0;
  }
  const take = Math.min(cap - loaded, +pick.n);
  pick.n = +pick.n - take;
  set(a, 'data.ammo', ammo.filter((x) => +x.n > 0));
  set(a, `data.weapons.${i}`, { ...wp, ammo: loaded + take, ammoType: pick.id });
  say(a, `recarrega ${wp.name} com ${AMMOBY[pick.id]?.name} (${loaded + take}/${cap})${two}.`);
}

export function cprSheetChange(a, el) {
  if (a.kind === 'cveh') return vehSheetChange(a, el);
  if (el.dataset.act === 'armorpick' && el.value) {
    const x = el.value === 'none' ? { name: 'Nenhuma', sp: 0, pen: 0, id: '' } : ARMORS.find((z) => z.id === el.value);
    if (x.both) { set(a, 'data.armor.head', armorFrom(x)); set(a, 'data.armor.body', armorFrom(x)); }
    else set(a, `data.armor.${el.dataset.loc}`, armorFrom(x));
    return true;
  }
  return false;
}
export function heal(a, n, why) {
  const D = derived(a);
  const cur = +a.data.hp?.cur || 0;
  const hp = Math.min(D.hpMax, cur + n);
  set(a, 'data.hp.cur', hp);
  if (cur < 1 && hp >= 1) { tokConds(a, [], ['MOR']); set(a, 'data.deathPen', 0); }
  for (const t of tokensOf(a)) cprFxAll('heal', { to: t.id });
  say(a, `recupera ${hp - cur} HP (${why}). HP ${hp}/${D.hpMax}.`);
}

/** Estabilizar: Primeiros Socorros ou Paramédico contra o DV do estado de ferimento do paciente. */
async function stabilizeFlow(a) {
  const list = Object.values(S.world.actors).filter((x) => isCPRPerson(x) && !x.data?.dead && (+x.data?.hp?.cur || 0) < derived(x).hpMax);
  const m = $('#modal');
  m.innerHTML = `<div class="dlg"><h3>ESTABILIZAR QUEM?</h3><div class="plist">${list.map((x) => { const D = derived(x); return `<button class="pitem" data-id="${x.id}"><b>${esc(x.name)}</b><small>HP ${x.data.hp.cur}/${D.hpMax} · ${woundName(D.wound)} · DV ${D.wound === 'mortal' ? 15 : D.wound === 'grave' ? 13 : 10}</small></button>`; }).join('') || '<p class="empty">Ninguém ferido.</p>'}</div><div class="row end"><button class="ghost" data-x="1">Cancelar</button></div></div>`;
  m.classList.add('show');
  const id = await new Promise((res) => { m.onclick = (e) => { const b = e.target.closest('button'); if (e.target === m || b?.dataset.x) res(null); else if (b?.dataset.id) res(b.dataset.id); }; });
  m.classList.remove('show'); m.onclick = null;
  if (!id) return;
  const p = S.world.actors[id], D = derived(p);
  const dv = D.wound === 'mortal' ? 15 : D.wound === 'grave' ? 13 : 10;
  const skill = (+a.data.skills?.paramedico || 0) >= (+a.data.skills?.primeiros_socorros || 0) ? 'paramedico' : 'primeiros_socorros';
  cprCheck(a, { skill, stat: 'tech', vs: 'dv', dv, label: `Estabilizar ${p.name}`, sub: `${woundName(D.wound)}: DV ${dv}. Uma Ação.`, meta: { cpr: { k: 'stab', patient: id } } });
}

// ================================================================= HUD
// ================================================================== HUD do token
// Barra no rodapé com retrato, HP em gomos, SP/REF/MOVE e categorias (Armas, Testes, Cyberware, Ações, Condições,
// Turno, Mais). Cada categoria abre uma lista acima da barra, como no D&D.
const CH = { cat: null, q: '' };
const IC = {
  wep: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.5"/></svg>',
  skl: '<svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 7v10M7.5 9.5l9 5M16.5 9.5l-9 5"/></svg>',
  cyb: '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10"/><path d="M10 2v5M14 2v5M10 17v5M14 17v5M2 10h5M2 14h5M17 10h5M17 14h5"/></svg>',
  act: '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  cond: '<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
  turn: '<svg viewBox="0 0 24 24"><path d="M6 2h12M6 22h12M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
};
function vehHudHTML(t, a) {
  const vd = a.data || {}, vctl = isGM() || canControl(a), dr = driverOf(a), np = Object.keys(occupants(a)).length;
  return `<div class="hname" style="border-color:${esc(t.color)}">${esc(a.name)} <small>VEÍCULO</small></div>
    <div class="hbars cprbars"><div class="hb hp"><span>PDE</span>${vctl ? '<button data-cvadj="-1">−</button>' : ''}<b>${+vd.sdp?.cur || 0}/${+vd.sdp?.max || 0}</b>${vctl ? '<button data-cvadj="1">+</button>' : ''}</div>
    <span class="hstat">SP ${+vd.sp || 0} · MOVE ${+vd.move || 0} · ${dr ? 'motorista: ' + esc(dr.name) : 'sem motorista'}${np > 1 ? ` · +${np - 1} a bordo` : ''}${vd.running ? ' · LIGADO' : ''}</span></div>
    <div class="hbtns"><button data-cmd="sheet">Ficha</button><button data-cmd="target" class="${V.target === t.id ? 'on' : ''}">🎯 Alvo</button>
    ${isGM() ? `<input type="color" data-cmd="color" value="${/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#ffb000'}"><button data-cmd="hide">${t.hidden ? 'Revelar' : 'Ocultar'}</button>` : ''}${vctl ? '<button data-cmd="del" class="danger">Remover</button>' : ''}</div>`;
}
export function cprHudHTML(t, a) {
  if (a?.kind === 'cveh') return vehHudHTML(t, a);
  const ctl = isGM() || canControl(a);
  const d = a?.data, D = a ? derived(a) : null;
  const show = !!d && (isGM() || !!a.owner);
  const cats = [];
  if (a && ctl) { cats.push(['wep', 'Armas'], ['skl', 'Testes']); if ((d.cyber || []).some((c) => c.installed !== false)) cats.push(['cyb', 'Cyberware']); cats.push(['act', 'Ações']); }
  cats.push(['cond', 'Condições']);
  if (a && ctl) cats.push(['turn', 'Turno']);
  cats.push(['more', 'Mais']);
  if (CH.cat && !cats.some(([k]) => k === CH.cat)) CH.cat = null;
  const art = a?.img || t.img || '';
  const sub = !a ? '' : a.kind === 'cnpc' ? `NPC · ${esc((TIERS.find((x) => x[0] === d.tier)?.[1] || 'Capanga').split(' (')[0])}` : `${esc(ROLE[d.role]?.n || 'Edgerunner')} ${+d.rank || 0}`;
  const conds = (t.conds || []).filter((c) => CPR_CONDS.some((x) => x[0] === c));
  const hp = +d?.hp?.cur || 0;
  return `<div class="chud" style="--tc:${esc(/^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#19f0ff')}">
    <div class="chud-top">
      <div class="chud-por" style="${art ? `background-image:url('${esc(art)}')` : ''}">${art ? '' : esc((a?.name || t.name || '?').slice(0, 1).toUpperCase())}<i></i></div>
      <div class="chud-name"><b>${esc(a?.name || t.name)}</b><small>${sub}</small>${conds.length ? `<div class="chud-conds">${conds.map((c) => `<i title="${esc(CPR_CONDS.find((x) => x[0] === c)[1])}">${c}</i>`).join('')}</div>` : ''}</div>
      ${show ? `<div class="chud-hp ${D.wound}"><div class="chud-bar">${segBar(hp, D.hpMax, 20)}<span>${hp}<small>/${D.hpMax}</small></span></div>
        <div class="chud-hpr"><em>${esc(woundName(D.wound).toUpperCase())}</em>${ctl ? '<button data-cpadj="-1" title="−1 HP">−</button><input type="number" class="hpq" data-cphpq="1" placeholder="±" title="Digite e Enter: negativo = dano direto no HP, positivo = cura"><button data-cpadj="1" title="+1 HP">+</button>' : ''}</div></div>
        <div class="chud-vit"><span title="SP da cabeça / do corpo">SP <b>${D.spOf('head')}/${D.spOf('body')}</b></span><span title="Reflexos (iniciativa)">REF <b>${D.ref}</b></span><span title="Movimento">MOVE <b>${D.move}</b></span>${a.kind === 'edge' ? `<span title="Sorte">SORTE <b>${+d.luck || 0}</b></span><span title="Humanidade">HUM <b>${D.hum}</b></span>` : ''}</div>` : ''}
    </div>
    <div class="chud-cats">${cats.map(([k, n]) => `<button data-chcat="${k}" class="${CH.cat === k ? 'on' : ''}">${IC[k]}<span>${n}</span></button>`).join('')}</div>
    ${CH.cat ? `<div class="chud-pop" data-cat="${CH.cat}">${chudPop(CH.cat, t, a, D, ctl)}</div>` : ''}
  </div>`;
}
const crow = (attrs, name, sub, right = '', extra = '') => `<div class="crow"><button class="cmain" ${attrs}><span class="ctx"><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span>${right ? `<span class="cr">${right}</span>` : ''}</button>${extra}</div>`;
function chudPop(cat, t, a, D, ctl) {
  const d = a?.data;
  if (cat === 'wep' && a) {
    const all = allWeapons(a);
    const rows = (d.weapons || []).map((w, i) => {
      const modes = w.jammed ? [] : weaponModes(w);
      return `<div class="crow wep ${w.jammed ? 'jam' : ''}"><div class="cwtop"><b>${esc(w.name || 'Arma')}</b><small>${esc(w.dmg || '')}${w.kind === 'ranged' && w.mag ? ` · ${+w.ammo || 0}/${+w.mag} balas` : ''} · CDT ${+w.rof || 1}${w.quality === 'excelente' ? ' · EXCELENTE' : w.quality === 'ma' ? ' · MÁ' : ''}</small></div>
        <div class="cwbtn">${w.jammed ? `<button data-cpunjam="${i}" class="danger">⚠ Desencravar</button>` : modes.map((md) => `<button data-cpatk="${i}" data-cpmode="${md}" class="${md === 'single' || md === 'melee' ? 'primary' : ''}">${MODES[md]}</button>`).join('')}${w.kind === 'ranged' && (w.mag || w.thrown) ? `<button data-cpreload="${i}" title="Recarregar (uma Ação)">⟳</button>` : ''}</div></div>`;
    }).join('');
    const cyb = all.map((w, gi) => [w, gi]).filter(([w]) => w._src === 'cyber').map(([w, gi]) => `<div class="crow wep cyb"><div class="cwtop"><b>${esc(w.name)}</b><small>CYBERWARE · ${esc(w.dmg)} · CDT ${w.rof}</small></div><div class="cwbtn">${weaponModes(w).slice(0, 3).map((md) => `<button data-cpatk="${gi}" data-cpmode="${md}">${MODES[md]}</button>`).join('')}</div></div>`).join('');
    return `${rows || '<p class="cempty">Sem armas na ficha.</p>'}${cyb}${crow('data-cpatk="-1"', '👊 Briga / Agarrar', `${brawlDice(D.stat('body'), D.cyberarm)} de dano`)}<p class="chint">Mire o alvo com T (ou clique direito) antes de atacar.</p>`;
  }
  if (cat === 'skl' && a) {
    const q = CH.q.toLowerCase();
    const sk = SKILLS.map(([k, n]) => ({ k, n, b: D.base(k), lv: D.lvl(k) })).filter((s) => !q || s.n.toLowerCase().includes(q)).sort((x, y) => (y.lv > 0) - (x.lv > 0) || y.b - x.b);
    return `<div class="cstats">${STATS.map(([k, n, full]) => `<button data-cpstat="${k}" title="${esc(full)}"><b>${D.stat(k)}</b><span>${n}</span></button>`).join('')}</div>
      <input type="search" class="chud-q" placeholder="Filtrar habilidades…" value="${esc(CH.q)}">
      <div class="cskl">${sk.slice(0, q ? 60 : 24).map((s) => `<button data-cpskill="${s.k}" class="${s.lv ? '' : 'zero'}"><span>${esc(s.n)}</span><b>+${s.b}</b></button>`).join('')}</div>
      <p class="chint">STAT + habilidade + 1d10 contra o DV. ${q ? '' : 'Mostrando as melhores; filtre para ver todas.'}</p>`;
  }
  if (cat === 'cyb' && a) {
    const list = (d.cyber || []).map((c, i) => [c, i]).filter(([c]) => c.installed !== false);
    const sides = cyberSides(d.cyber || []);
    const zoneName = (c, i) => { const z = cyberZone(c, i, sides); return ZONES.find((x) => x[0] === z)?.[2] || (z === 'borg' ? 'BORGWARE' : 'OUTROS'); };
    const sandy = D.ids.has('sandevistan');
    return `${sandy ? `<div class="crow"><button class="cmain ${d.sandevistan ? 'on' : ''}" data-cpsandy="1"><span class="ctx"><b>⚡ Sandevistan ${d.sandevistan ? 'ATIVO' : 'desligado'}</b><small>+3 na iniciativa enquanto ativo (1 minuto, depois 1 hora para recarregar)</small></span></button></div>` : ''}
      ${list.map(([c, i]) => crow(`data-cpcyb="${i}"`, esc(c.name || CYB[c.id]?.name || 'Implante'), `${esc(zoneName(c, i))} · HL ${+c.hl || 0}`, '', '')).join('')}
      <p class="chint">Clique para mostrar o efeito no chat. A cadeira do ripperdoc fica na ficha, aba CYBERWARE.</p>`;
  }
  if (cat === 'act' && a) {
    return [
      crow('data-cpinit="1"', '⚡ Iniciativa', `REF ${D.init} + 1d10`),
      crow('data-cptest="1"', '🎲 Teste livre', 'escolha STAT, habilidade e DV'),
      D.wound === 'mortal' && !d.dead ? crow('data-cpds="1"', '☠ Death Save', `rolar abaixo de ${D.ds}${D.dsPen ? ` (−${D.dsPen})` : ''}`) : '',
      crow('data-cpstab="1"', '✚ Estabilizar alguém', 'Primeiros Socorros / Medicina'),
      crow('data-cpface="1"', '😠 Encarada', `COOL + Reputação (${D.stat('cool') + (+d.rep || 0)})`),
      a.kind === 'edge' ? crow('data-cpluck="1"', '↺ Recuperar a Sorte', `volta a ${+d.stats?.luck || 0} (início de sessão)`) : '',
    ].join('');
  }
  if (cat === 'cond') return `<div class="ccond">${CPR_CONDS.map(([c, n, x]) => `<button data-cond="${c}" title="${esc(x)}" class="${t.conds?.includes(c) ? 'on' : ''}" ${ctl ? '' : 'disabled'}><b>${c}</b><span>${esc(n)}</span></button>`).join('')}</div>`;
  if (cat === 'turn' && a) return `<div class="cturn">${[['mv', 'MOVIMENTO', `até ${D.move} quadrados (${D.move * M_PER_CELL} m)`], ['ac', 'AÇÃO', 'atacar, recarregar, usar habilidade, Ações NET…']].map(([c, n, tip]) => `<button data-actn="${c}" class="${t.acts?.includes(c) ? 'on' : ''}" title="${esc(tip)}"><b>${n}</b><small>${t.acts?.includes(c) ? 'USADA' : 'disponível'}</small></button>`).join('')}<button data-actn="reset" class="ghost" title="Novo turno">↺ Novo turno</button></div>`;
  return `<div class="cmore">${a ? '<button data-cmd="sheet">▤ Ficha</button>' : ''}<button data-cmd="target" class="${V.target === t.id ? 'on' : ''}" title="Mirar neste token (T ou clique direito)">🎯 ${V.target === t.id ? 'Mirado' : 'Mirar'}</button>
    ${isGM() ? `<label class="ccolor" title="Cor do token"><input type="color" data-cmd="color" value="${/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#19f0ff'}"></label><button data-cmd="hide">${t.hidden ? '👁 Revelar' : '🕶 Ocultar'}</button><button data-cmd="combat">+ Combate</button>` : ''}
    ${ctl ? '<button data-cmd="del" class="danger">✕ Remover</button>' : ''}</div>`;
}
function redrawHud(t, a) { const el = document.getElementById('hud'); if (el && t) el.innerHTML = cprHudHTML(t, a); }
export function cprHudClick(e, t, a) {
  const b = e.target.closest('button');
  if (!b || !a) return false;
  const d = b.dataset;
  if (d.chcat) { CH.cat = CH.cat === d.chcat ? null : d.chcat; redrawHud(t, a); return true; }
  if (d.cpadj) { set(a, 'data.hp.cur', (+a.data.hp?.cur || 0) + +d.cpadj); return true; }
  if (d.cvadj) { set(a, 'data.sdp.cur', Math.max(0, (+a.data.sdp?.cur || 0) + +d.cvadj)); return true; }
  if (d.cpatk !== undefined) { cprAttack(a, +d.cpatk, d.cpmode); return true; }
  if (d.cpunjam !== undefined) { set(a, `data.weapons.${d.cpunjam}.jammed`, false); say(a, `desencrava ${a.data.weapons[+d.cpunjam]?.name || 'a arma'} (uma Ação).`); return true; }
  if (d.cpreload !== undefined) { cprAct({ el: document }, a, { dataset: { act: 'reload', i: d.cpreload } }); return true; }
  if (d.cpstat) { cprAct({ el: document }, a, { dataset: { act: 'stat', k: d.cpstat } }); return true; }
  if (d.cpskill) { cprAct({ el: document }, a, { dataset: { act: 'skill', k: d.cpskill } }); return true; }
  if (d.cptest) { cprCheck(a, { vs: 'dv', dv: 13, label: 'Teste' }); return true; }
  if (d.cpinit) { cprInit(a); return true; }
  if (d.cpds) { deathSave(a); return true; }
  if (d.cpstab) { cprAct({ el: document }, a, { dataset: { act: 'stabilize' } }); return true; }
  if (d.cpface) { cprAct({ el: document }, a, { dataset: { act: 'facedown' } }); return true; }
  if (d.cpluck) { set(a, 'data.luck', +a.data.stats?.luck || 0); return true; }
  if (d.cpsandy) { const on2 = !a.data.sandevistan; set(a, 'data.sandevistan', on2); say(a, on2 ? 'ativa o Sandevistan: +3 na iniciativa por 1 minuto.' : 'desliga o Sandevistan.'); return true; }
  if (d.cpcyb !== undefined) { const c = a.data.cyber?.[+d.cpcyb]; if (c) say(a, `${c.name || CYB[c.id]?.name}: ${c.desc || CYB[c.id]?.d || ''}`); return true; }
  return false;
}
/** Enter no campo de HP do HUD: negativo = dano direto, positivo = cura. */
export function cprHudKey(e, t, a) {
  if (e.key !== 'Enter' || !e.target.dataset?.cphpq || !a) return false;
  const v = parseInt(e.target.value, 10);
  if (v < 0) directDamage(a, -v, 'ajuste no HUD'); else if (v > 0) heal(a, v, 'ajuste no HUD');
  e.target.value = '';
  return true;
}
/** Filtro de habilidades do HUD (redesenha só a lista, sem perder o foco). */
document.addEventListener('input', (e) => {
  if (!e.target.classList?.contains('chud-q')) return;
  CH.q = e.target.value;
  const sc = viewScene(), t = sc?.tokens[V.sel], a = t && S.world.actors[t.actor];
  if (!a) return;
  const pop = document.querySelector('#hud .chud-pop');
  if (!pop) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = chudPop('skl', t, a, derived(a), true);
  pop.querySelector('.cskl').replaceWith(tmp.querySelector('.cskl'));
});

// ================================================================= CHAT
const canAct = (actorId) => { const x = S.world.actors[actorId]; return isGM() || (x && canControl(x)); };
const findMsg = (id) => S.world.chat.find((x) => x.id === id);
/** Texto do resultado de um teste/ataque do Cyberpunk. '' se a mensagem não é do sistema. */
export function cprMsgExtra(m) {
  const r = m.roll, k = m.meta?.cpr;
  let h = '';
  if (r?.crit === 'sucesso') h += '<div class="tbl cpr-crit"><b>SUCESSO CRÍTICO</b>10 natural: rolou outro d10 e somou.</div>';
  if (r?.crit === 'falha' && k?.noFumble) h += '<div class="tbl crit"><b>RECUPERAÇÃO DE FALHAS</b>O Solo ignora a Falha Crítica: o d10 extra não é subtraído (total ' + tot(m) + ').</div>';
  else if (r?.crit === 'falha') h += '<div class="tbl cpr-fumble"><b>FALHA CRÍTICA</b>1 natural: rolou outro d10 e subtraiu.' + (k?.jam ? '<br>Arma de má qualidade: ENCRAVOU (use Desencravar, uma Ação).' : '') + '</div>';
  if (k) {
    const ta = S.world.actors[S.world.scenes[k.scene]?.tokens[k.to]?.actor];
    if (k.k === 'check' || k.k === 'stab') {
      if (k.dv != null) {
        const ok = tot(m) > k.dv;
        h += `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'SUCESSO' : 'FALHA'}</b>contra DV ${k.dv} (precisa superar).</div>`;
        if (ok && k.k === 'stab' && canAct(k.patient)) h += `<div class="tbl"><button data-cpr="stab" data-m="${m.id}">Estabilizar ${esc(S.world.actors[k.patient]?.name || '')}</button></div>`;
      }
    } else if (k.k === 'atk') {
      const hit = k.dv != null ? tot(m) > k.dv : null;
      h += `<div class="tbl ${hit === true ? 'crit' : hit === false ? 'miss' : ''}"><b>${hit == null ? 'SEM DV' : hit ? 'ACERTA' : 'ERRA'}${k.target ? ' — ' + esc(k.target) : ''}</b>${k.dv != null ? `contra DV ${k.dv} pela distância (precisa superar).` : 'Informe o DV ou peça ao alvo para esquivar.'}</div>`;
      const btns = [];
      if (hit !== false || k.dv == null) if (canAct(k.actor)) btns.push(`<button data-cpr="dmg" data-m="${m.id}">Rolar dano</button>`);
      if (k.canDodge && ta && canAct(ta.id)) btns.push(`<button data-cpr="dodge" data-m="${m.id}">${esc(ta.name)}: esquivar (DEX + Evasão)</button>`);
      const aw = S.world.actors[k.actor];
      const wp = aw && k.w >= 0 ? allWeapons(aw)[k.w] : null;
      if (hit === false && k.mode === 'single' && wp?.ammoType === 'inteligente' && k.dv - tot(m) < 4 && canAct(k.actor) && !k.second) btns.push(`<button data-cpr="smart" data-m="${m.id}">Munição inteligente: segunda chance (1d10 + 10)</button>`);
      if (btns.length) h += `<div class="tbl">${btns.join('')}</div>`;
    } else if (k.k === 'melee') {
      h += `<div class="tbl"><b>CORPO A CORPO — ${esc(k.target || 'alvo')}</b>Aguardando a defesa (DEX + ${k.mode === 'grab' ? 'Briga' : 'Evasão'}).${ta && canAct(ta.id) ? `<br><button data-cpr="dodge" data-m="${m.id}">${esc(ta.name)}: defender</button>` : ''}</div>`;
    } else if (k.k === 'def') {
      const am = findMsg(k.vs);
      if (am) {
        const ak = am.meta.cpr, at = tot(am), win = at > r.total; // empate: defensor vence
        h += `<div class="tbl ${win ? 'crit' : 'miss'}"><b>${win ? (ak.mode === 'grab' ? 'AGARRADO' : 'O ATAQUE ACERTA') : ak.mode === 'grab' ? 'ESCAPOU' : 'DEFENDEU'}</b>Ataque ${at} × defesa ${r.total} (empate: defensor vence).</div>`;
        if (win && ak.mode !== 'grab' && canAct(ak.actor)) h += `<div class="tbl"><button data-cpr="dmg" data-m="${am.id}" data-margin="${at - r.total}">Rolar dano</button></div>`;
      }
    } else if (k.k === 'supp') {
      const sc = S.world.scenes[k.scene];
      const me = sc?.tokens[k.from];
      const near = sc ? Object.values(sc.tokens).filter((t) => t.id !== k.from && !t.hidden && !(t.conds || []).some((c) => ['COB', 'INC'].includes(c)) && !S.world.actors[t.actor]?.data?.dead && distM(me, t) != null && distM(me, t) <= 25 && isCPRPerson(S.world.actors[t.actor])) : [];
      h += `<div class="tbl"><b>DISPARO SUPRESSIVO — total ${tot(m)}</b>Quem estiver a até 25 m, fora de cobertura e à vista, resiste com WILL + Concentração (precisa superar ${tot(m)}).${near.filter((t) => canAct(t.actor)).map((t) => `<br><button data-cpr="supp" data-m="${m.id}" data-a="${t.actor}">${esc(S.world.actors[t.actor].name)}: resistir</button>`).join('')}</div>`;
    } else if (k.k === 'suppres') {
      const am = findMsg(k.vs);
      if (am) { const ok = r.total > tot(am); h += `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'RESISTIU' : 'SUPRIMIDO'}</b>${ok ? 'Pode agir normalmente.' : 'Usa a próxima Ação de Movimento para buscar cobertura (e a Ação, se não bastar).'}</div>`; }
    }
  }
  if (m.meta?.csave) h += saveHTML(m);
  if (k?.k === 'save') {
    const ok = r.total > k.dv;
    h += `<div class="tbl ${ok ? 'crit' : 'cpr-fumble'}"><b>${ok ? 'RESISTIU' : 'FALHOU'}</b>contra DV ${k.dv}. ${ok ? '' : esc(saveFail(k))}</div>`;
  }
  if (m.meta?.cdmg) {
    const k2 = m.meta.cdmg;
    const sixes = r.dice.filter((x) => x.s === 6 && x.v === 6).length;
    const tot = k2.auto ? r.total * k2.auto : r.total;
    h += `<div class="tbl dmgto"><b>${tot} DE DANO${k2.auto ? ` (${r.total} × ${k2.auto})` : ''}${k2.target ? ' — ' + esc(k2.target) : ''}</b>${k2.loc === 'head' ? `Cabeça: o que passar do SP × ${k2.mult}. ` : ''}${k2.half ? 'Arma branca: metade do SP. ' : ''}${k2.explosive ? 'Explosivo: área de 5 × 5 quadrados. ' : ''}${sixes >= 2 ? '<span class="badc">Dois 6: LESÃO CRÍTICA (+5).</span>' : ''}
      ${isGM() || (k2.to && canAct(S.world.actors[S.world.scenes[k2.scene]?.tokens[k2.to]?.actor]?.id)) ? `<br><button data-cpr="apply" data-m="${m.id}">Aplicar no alvo</button>${k2.explosive || k2.shell ? `<button data-cpr="applyarea" data-m="${m.id}">Aplicar em todos na área</button>` : ''}${isGM() ? `<button data-cpr="applysel" data-m="${m.id}" title="Aplica no token selecionado no mapa">No selecionado</button>` : ''}` : ''}</div>`;
  }
  if (m.meta?.ccrit) {
    const c = (m.meta.ccrit.loc === 'head' ? CRIT_HEAD : CRIT_BODY)[r.total];
    if (c) h += `<div class="tbl cpr-fumble"><b>${esc(c.n)}</b>${esc(c.d)}</div>`;
  }
  if (m.meta?.cds) {
    const nat = r.dice[0]?.v, ok = nat !== 10 && r.total < m.meta.cds.body;
    h += `<div class="tbl ${ok ? 'crit' : 'cpr-fumble'}"><b>${ok ? 'SOBREVIVE' : 'FALHOU — MORTE'}</b>${nat === 10 ? '10 natural sempre falha. ' : ''}Precisa ficar abaixo de ${m.meta.cds.body}.</div>`;
  }
  if (m.meta?.init) h += `<div class="tbl"><b>INICIATIVA ${r.total}</b></div>`;
  h += roleMsgExtra(m);
  h += genMsgExtra(m);
  if (m.meta?.chl) h += `<div class="tbl"><b>−${r.total} HUMANIDADE</b></div>`;
  return h;
}

export function cprChatClick(e) {
  if (roleChatClick(e)) return true;
  if (genChatClick(e)) return true;
  const b = e.target.closest('[data-cpr]');
  if (!b) return false;
  const m = findMsg(b.dataset.m);
  if (!m) return true;
  const kind = b.dataset.cpr;
  const done = () => b.parentElement.querySelectorAll('button').forEach((x) => (x.disabled = true));
  const k = m.meta?.cpr;
  if (kind === 'dmg') {
    const margin = +b.dataset.margin || (k.dv != null ? m.roll.total - k.dv : 1);
    cprDamage(m, margin, true);
    done();
  } else if (kind === 'dodge') {
    const ta = S.world.actors[S.world.scenes[k.scene]?.tokens[k.to]?.actor];
    if (ta) cprDefend(ta, m);
    done();
  } else if (kind === 'smart') {
    const a = S.world.actors[k.actor];
    if (a) roll(a, { label: 'Munição inteligente: segunda chance', expr: '1d10+10', mode: 'cpr', meta: { cpr: { ...k, second: true, base: 10 }, notes: ['A bala faz a curva: 1d10 + 10 contra o mesmo DV'] } });
    done();
  } else if (kind === 'csave') {
    const a = S.world.actors[b.dataset.a], c = m.meta.csave;
    if (a) resistSave(a, c, m);
    b.disabled = true;
  } else if (kind === 'supp') {
    const a = S.world.actors[b.dataset.a];
    if (a) cprResistSupp(a, m);
    b.disabled = true;
  } else if (kind === 'stab') {
    const p = S.world.actors[k.patient];
    if (p) {
      if (+p.data.hp.cur < 1) { set(p, 'data.hp.cur', 1); set(p, 'data.deathPen', 0); tokConds(p, ['INC'], ['MOR']); say(p, 'é estabilizado: volta a 1 HP, inconsciente por 1 minuto.'); }
      else say(p, 'é estabilizado: começa a cura natural.');
      set(p, 'data.stable', true);
      for (const t of tokensOf(p)) cprFxAll('heal', { to: t.id });
    }
    done();
  } else if (kind === 'apply' || kind === 'applysel' || kind === 'applyarea') {
    const k2 = m.meta.cdmg, sc = S.world.scenes[k2.scene] || viewScene();
    let toks = [];
    if (kind === 'applysel') toks = [viewScene()?.tokens[V.sel]].filter(Boolean);
    else if (kind === 'apply') toks = [sc?.tokens[k2.to]].filter(Boolean);
    else {
      const c = sc?.tokens[k2.to];
      toks = c ? Object.values(sc.tokens).filter((t) => Math.max(Math.abs(t.x - c.x), Math.abs(t.y - c.y)) <= (k2.shell ? 3 : 2) && !(k2.shell && t.id === k2.from)) : [];
    }
    if (!toks.length) return toast('Nenhum alvo no mapa', 'err'), true;
    for (const t of toks) { const ta = S.world.actors[t.actor]; if (ta && isCPRActor(ta)) cprApplyDamage(ta, m, t.id); }
    done();
  }
  return true;
}

/** Efeitos que o próprio remetente aplica quando a rolagem volta do servidor. */
function onChat(m) {
  const mine = m.user === S.me?.id;
  const sc = viewScene();
  // animações para todos
  const k = m.meta?.cpr;
  if (k && sc && k.scene === sc.id && k.to) {
    if (k.k === 'atk') cprFx(k.mode === 'auto' ? 'auto' : k.fx || 'shot', { from: k.from, to: k.to, hit: k.dv == null ? true : m.roll.total > k.dv, crit: m.roll.crit === 'sucesso', wname: k.wname });
    if (k.k === 'supp') cprFx('suppress', { from: k.from, to: k.to, hit: true });
  }
  if (k?.k === 'supp' && sc && k.scene === sc.id && !k.to && k.from) cprFx('suppress', { from: k.from, to: k.from, hit: false });
  if (k?.k === 'def') {
    const am = findMsg(k.vs), ak = am?.meta?.cpr;
    if (ak && sc && ak.scene === sc.id) {
      const win = am.roll.total > m.roll.total;
      if (ak.k === 'melee') cprFx(ak.mode === 'brawl' || ak.mode === 'grab' ? 'fist' : ak.fx || 'blade', { from: ak.from, to: ak.to, hit: win, wname: ak.wname });
      else if (!win) cprFx('dodge', { to: ak.to });
      if (win && ak.mode === 'grab' && mine) { const da = S.world.actors[k.actor], aa = S.world.actors[ak.actor]; if (da) tokConds(da, ['AGR']); if (aa) tokConds(aa, ['AGR']); }
    }
  }
  if (!mine) return;
  if (k?.k === 'suppres') {
    const am = findMsg(k.vs), a = S.world.actors[k.actor];
    if (am && a && m.roll.total <= tot(am)) tokConds(a, ['SUP']);
  }
  if ((k?.k === 'atk' || k?.k === 'melee' || k?.k === 'supp') && k.jam && m.roll.crit === 'falha' && !k.noFumble && k.wsrc === 'sheet') {
    const a = S.world.actors[k.actor];
    if (a) { set(a, `data.weapons.${k.wi}.jammed`, true); say(a, `${k.wname} ENCRAVOU (má qualidade).`); }
  }
  if (k?.k === 'save' && m.roll.total <= k.dv) applySaveFail(S.world.actors[k.actor], k);
  if (m.meta?.ccrit) {
    const a = S.world.actors[m.meta.ccrit.actor];
    const T = m.meta.ccrit.loc === 'head' ? CRIT_HEAD : CRIT_BODY;
    const has = a && (a.data.crits || []).some((c) => !c.fixed && c.loc === m.meta.ccrit.loc && +c.roll === m.roll.total);
    if (has && (m.meta.ccrit.tries || 0) < 6) { roll(a, { label: `Lesão Crítica (${m.meta.ccrit.loc === 'head' ? 'cabeça' : 'corpo'}) — já tem ${T[m.roll.total]?.n}, rola de novo`, expr: '2d6', meta: { ccrit: { ...m.meta.ccrit, tries: (m.meta.ccrit.tries || 0) + 1 } } }); return; }
    if (a && T[m.roll.total]) {
      if (m.meta.ccrit.expansive && T[m.roll.total].n === 'Objeto Estranho Alojado') { addCrit(a, m.meta.ccrit.loc, m.roll.total, T[m.roll.total]); rollCrit(a, m.meta.ccrit.loc, true); }
      else addCrit(a, m.meta.ccrit.loc, m.roll.total, T[m.roll.total]);
    }
  }
  if (m.meta?.cds) {
    const a = S.world.actors[m.meta.cds.actor];
    if (!a) return;
    const nat = m.roll.dice[0]?.v, ok = nat !== 10 && m.roll.total < m.meta.cds.body;
    if (ok) set(a, 'data.deathPen', (+a.data.deathPen || 0) + 1);
    else { set(a, 'data.dead', true); tokConds(a, ['INC']); for (const t of tokensOf(a)) cprFxAll('flatline', { to: t.id }); say(a, 'FLATLINE. Morreu.'); }
  }
  if (m.meta?.cdirect) { const a = S.world.actors[m.meta.cdirect.actor]; if (a) directDamage(a, m.roll.total, m.meta.cdirect.why); }
  if (m.meta?.chl) {
    const a = S.world.actors[m.meta.chl.actor], c = m.meta.chl;
    const loss = c.half ? Math.ceil(m.roll.total / 2) : m.roll.total;
    if (a && c.idx != null && a.data.cyber?.[c.idx]) set(a, `data.cyber.${c.idx}.hl`, loss);
    if (a && c.drug != null) set(a, `data.drugs.${c.drug}.hlLoss`, loss);
    if (a) { const hum = Math.max(-99, (+a.data.humanity?.cur || 0) - loss); set(a, 'data.humanity.cur', hum); if (hum < 0) say(a, 'Humanidade abaixo de zero: CYBERPSICOSE.'); }
  }
  if (m.meta?.ctherapy) {
    const c = m.meta.ctherapy, a = S.world.actors[c.actor];
    if (a && c.t === 'add') {
      if (m.roll.total > c.dv) { set(a, 'data.drugs', (a.data.drugs || []).map((x) => ({ ...x, addicted: false }))); say(a, 'vence o vício.'); }
    } else if (a) {
      const D = derived(a), hum = Math.min(D.humMax, (+a.data.humanity?.cur || 0) + m.roll.total);
      set(a, 'data.humanity.cur', hum); say(a, `recupera Humanidade na terapia: ${hum}/${D.humMax} (se o terapeuta passou no DV ${c.dv}).`);
    }
  }
  if (m.meta?.cdrug) {
    const c = m.meta.cdrug, a = S.world.actors[c.actor], x = a?.data.drugs?.[c.i];
    if (x) {
      if (m.roll.total > c.dv) { if (x.id === 'black_lace' && x.hlLoss) { set(a, 'data.humanity.cur', (+a.data.humanity?.cur || 0) + x.hlLoss); say(a, `escapa do efeito secundário e recupera ${x.hlLoss} de Humanidade.`); } }
      else { set(a, `data.drugs.${c.i}.addicted`, true); say(a, `fica VICIADO em ${DRUGS.find((z) => z.id === x.id)?.name}: ${DRUGS.find((z) => z.id === x.id)?.sec}`); }
    }
  }
  if (m.meta?.cpharma && m.roll.total > 13) {
    const c = m.meta.cpharma, a = S.world.actors[c.actor];
    if (a) { const doses = { ...(a.data.roleData?.medtech?.doses || {}) }; doses[c.id] = (+doses[c.id] || 0) + c.n; set(a, 'data.roleData.medtech.doses', doses); say(a, `sintetiza ${c.n} dose(s) de ${PHARMA.find((p) => p.id === c.id)?.name}.`); }
  } // o Mestre registra no confronto (abaixo)
}

// ============================================================ combate
export function cprCombatHTML() {
  const cb = S.world.combat;
  const rows = cb.list.map((c) => {
    if (c.ice) return { c, ice: c.ice };
    const t = S.world.scenes[c.scene]?.tokens[c.token];
    return { c, t, a: t && S.world.actors[t.actor] };
  }).filter((r) => r.t || r.ice).sort((x, y) => (y.c.init ?? -99) - (x.c.init ?? -99));
  const cur = rows[cb.turn ?? 0];
  const curName = cur ? cur.ice ? cur.ice.name : cur.a?.name || cur.t.name : '';
  return `<div class="cbhead"><div class="round">${cb.active ? `RODADA <b>${cb.round}</b>${cur ? ` · vez de <b>${esc(curName)}</b>` : ''}` : 'SEM COMBATE'}</div>
    ${isGM() ? `<div class="row wrap"><button data-cp="rollall" ${cb.active ? '' : 'disabled'}>⚡ Rolar iniciativas</button><button data-cp="next" ${cb.active ? '' : 'disabled'} class="primary">Próximo turno ▸</button><button data-cmd="all">+ Todos da cena</button><button data-cmd="end" class="danger" ${cb.active ? '' : 'disabled'}>Encerrar</button></div>` : ''}</div>
    ${cb.active ? rows.map(({ c, t, a, ice }, i) => {
      if (ice) return `<div class="cbt cpr ice ${i === (cb.turn ?? 0) ? 'turn' : ''}"><i style="background:#ff3df0"></i>${isGM() ? `<input type="number" class="ini" data-ini="${c.id}" value="${c.init ?? ''}">` : `<b class="ini">${c.init ?? '—'}</b>`}<span>◆ ${esc(ice.name)}<small>Black ICE · ${esc(ice.runnerName || '')}</small></span>${isGM() ? `<button data-iceturn="${c.id}" title="O Black ICE ataca o alvo">Atacar</button><button class="x" data-rm="${c.id}">✕</button>` : ''}</div>`;
      const ctl = isGM() || canControl(a);
      const D = a && isCPRPerson(a) ? derived(a) : null;
      const acts = t.acts || [];
      return `<div class="cbt cpr ${i === (cb.turn ?? 0) ? 'turn' : ''} ${c.acted ? 'acted' : ''} ${D?.wound || ''}" data-token="${t.id}"><i style="background:${esc(t.color)}"></i>
        ${isGM() ? `<input type="number" class="ini" data-ini="${c.id}" value="${c.init ?? ''}" placeholder="—">` : `<b class="ini">${c.init ?? '—'}</b>`}
        <span>${esc(a?.name || t.name)}${D && (isGM() || a.owner) ? `<small>HP ${a.data.hp?.cur}/${D.hpMax} · ${woundName(D.wound)}</small>` : ''}</span>
        <em class="acts"><b class="${acts.includes('mv') ? 'u' : ''}" title="Movimento">➜</b><b class="${acts.includes('ac') ? 'u' : ''}" title="Ação">◆</b></em>
        ${a && ctl ? `<button data-cpini="${c.id}" title="Rolar iniciativa (REF ${D?.init} + 1d10)">⚡</button>` : ''}${isGM() ? `<button class="x" data-rm="${c.id}">✕</button>` : ''}</div>`;
    }).join('') || '<p class="empty">—</p>' : '<p class="hint">O Mestre adiciona tokens ao combate (selecione e “+ Combate”, ou “+ Todos da cena”).</p>'}
    <p class="hint">Iniciativa: REF + 1d10, maior primeiro. Cada turno: 1 Ação de Movimento + 1 Ação. Mortalmente feridos fazem Death Save no início do turno (automático no “Próximo turno”).</p>`;
}
export function cprCombatClick(e) {
  const b = e.target.closest('button');
  if (!b) return false;
  const cb = structuredClone(S.world.combat);
  const actorOf = (c) => S.world.actors[S.world.scenes[c.scene]?.tokens[c.token]?.actor];
  if (b.dataset.cpini) { const c = cb.list.find((x) => x.id === b.dataset.cpini); const a = c && actorOf(c); if (a) cprInit(a, c.id); return true; }
  if (b.dataset.iceturn) { import('./cpr-net.js').then((n) => n.iceTurn(b.dataset.iceturn)); return true; }
  if (b.dataset.cp === 'rollall') {
    cb.turn = 0;
    S.world.combat = cb;
    send('combat.set', { combat: cb });
    for (const c of cb.list) { const a = !c.ice && actorOf(c); if (a && isCPRPerson(a)) cprInit(a, c.id); }
    return true;
  }
  if (b.dataset.cp === 'next') {
    const rows = cb.list.filter((c) => c.ice || S.world.scenes[c.scene]?.tokens[c.token]).sort((x, y) => (y.init ?? -99) - (x.init ?? -99));
    // fim do turno de quem estava: fogo, costelas/objeto ao se mover
    const prev = rows[cb.turn ?? 0];
    const pa = prev && !prev.ice && actorOf(prev);
    const ptk = prev && !prev.ice && S.world.scenes[prev.scene]?.tokens[prev.token];
    if (pa && ptk?.conds?.includes('FOG')) directDamage(pa, +pa.data.burn || 2, 'em chamas');
    if (ptk?.conds?.includes('SUP')) send('token.update', { scene: prev.scene, id: prev.token, patch: { conds: ptk.conds.filter((c) => c !== 'SUP') } }); // já buscou cobertura
    if (prev) prev.acted = true;
    let turn = (cb.turn ?? 0) + 1;
    if (turn >= rows.length) { turn = 0; cb.round++; cb.list.forEach((c) => (c.acted = false)); }
    cb.turn = turn;
    const nx = rows[turn];
    if (nx && !nx.ice) {
      const tk = S.world.scenes[nx.scene]?.tokens[nx.token];
      if (tk?.acts?.length) send('token.update', { scene: nx.scene, id: nx.token, patch: { acts: [] } });
      const na = actorOf(nx);
      if (na && isCPRPerson(na) && +na.data.hp?.cur < 1 && !na.data.dead && !na.data.stable && !(na.kind === 'cnpc' && na.data.tier !== 'chefe')) deathSave(na);
      if (na) import('./cpr-net.js').then((n) => n.turnStart(na));
    }
    send('combat.set', { combat: cb });
    return true;
  }
  return false;
}
export function cprCombatChange(e) {
  const id = e.target.dataset.ini;
  if (!id || !isGM()) return;
  const cb = structuredClone(S.world.combat);
  const c = cb.list.find((x) => x.id === id);
  if (c) { c.init = e.target.value === '' ? null : +e.target.value; send('combat.set', { combat: cb }); }
}

// ============================================================= início
export async function initCPR() {
  const apply = () => {
    document.body.classList.toggle('sys-cpr', isCPR());
    if (isCPR()) document.title = 'Cyberpunk RED // Omni VTT';
  };
  on('reset', apply);
  on('chat', onChat);
  // quem rolou a iniciativa grava no combate (o servidor confere se é o Mestre ou o dono do token)
  on('chat', (m) => {
    const ini = m.meta?.init;
    if (!isCPR() || !ini?.cid || !m.roll || m.user !== S.me?.id) return;
    if (S.world.combat.list.some((x) => x.id === ini.cid)) send('combat.init', { id: ini.cid, init: m.roll.total });
  });
  const { initCprNet } = await import('./cpr-net.js');
  const { initCprComp } = await import('./cpr-comp.js');
  initCprNet();
  initCprComp();
  initVeh();
}

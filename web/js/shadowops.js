// SHADOW OPS — sistema de espionagem e infiltração (Guia de Playtest 0.1.0.1).
// Ficha de agente e de figurante, teste d12 + atributo + perícia com vantagem/desvantagem e margem,
// confronto (Defesa, RD, Crítico), Tensão e Ruptura, estado da operação (Alerta, Rastreio, Distância,
// recursos da célula), compêndio e leitor do PDF do playtest.
import { S, on, emit, send, isGM, canControl, viewScene, viewSceneId, createActor } from './net.js';
import { $, $$, esc, clamp, getPath, toast, topZ } from './util.js';
import { V, setTarget } from './iso.js';
import { openSheet } from './sheets.js';
import {
  ATTRS, ATTR_NAME, SKILLS, SKILL, DFS, RISKS, outcome, SO_CONDS, WEAPONS, ITEMS, TECHNIQUES, TECH, FREQ,
  PREGENS, QUICKREF, CHAPTERS, PDF_GUIDE, PDF_SHEET, M_PER_CELL, soMoveCells,
} from './so-data.js';

export const isSO = () => S.world?.system === 'shadowops';
export const SO_KINDS = ['agent', 'fig'];
export const isSOActor = (a) => SO_KINDS.includes(a?.kind);
export { SO_CONDS };

// ------------------------------------------------------------------ modelos
const zeroSkills = () => Object.fromEntries(SKILLS.map(([k]) => [k, 0]));
export function soDefaults(kind) {
  if (kind === 'fig')
    return {
      accent: '#e0483a', tier: 'comum', role: '', hp: { cur: 10, max: 10 }, def: 13, rd: 0, res: 12, vig: 12, init: 2,
      attrs: { for: 2, des: 2, vig: 2, int: 2, per: 2, car: 2 }, skills: zeroSkills(), weapons: [], items: [], notes: '',
    };
  return {
    accent: '#ff7a45', realname: '', origin: '', cell: '',
    attrs: { for: 1, des: 1, vig: 1, int: 1, per: 1, car: 1 }, skills: zeroSkills(),
    hp: { cur: 12, max: 12 }, tension: 0, crit: 0, stable: false, lesao: false, ruptura: false, marks: [],
    weapons: [], items: [], techs: [], freeTech: false, xp: 0, lastTreat: '',
    cover: { profissao: '', motivo: '', referencia: '', ponto: '', nivel: 2, integ: 3, obs: '' },
    bonds: { principio: '', pessoa: '', agenda: '', contato1: '', contato2: '' },
    notes: '',
  };
}

export const weaponFrom = (w) => ({ name: w.name, dmg: w.dmg, range: w.range, kind: w.kind, esp: w.esp, ammo: { cur: w.ammo, max: w.ammo }, auto: !!w.auto, area: w.area || 0, notes: w.note || '' });
export const itemFrom = (it, charges) => ({ name: it.name, esp: it.esp, rd: it.rd || 0, heavy: !!it.heavy, worn: true, desc: it.desc, charges: it.charges ? { cur: charges ?? it.charges, max: it.charges } : null });

export function pregenData(p) {
  const d = soDefaults('agent');
  Object.assign(d.attrs, p.attrs);
  Object.assign(d.skills, p.skills);
  d.hp = { cur: 10 + 2 * p.attrs.vig, max: 10 + 2 * p.attrs.vig };
  d.techs = p.techs.map((c) => techEntry(TECH[c]));
  d.weapons = p.weapons.map((id) => weaponFrom(WEAPONS.find((w) => w.id === id)));
  d.items = p.items.map((x) => (typeof x === 'string' ? itemFrom(ITEMS.find((i) => i.id === x)) : itemFrom(ITEMS.find((i) => i.id === x.id), x.charges)));
  d.cover = { ...d.cover, profissao: p.cover.profissao, referencia: p.cover.referencia, ponto: p.cover.ponto };
  d.bonds.agenda = p.agenda;
  d.origin = p.role;
  return d;
}
const techEntry = (t) => ({ code: t.code, name: t.name, freq: t.freq, desc: t.desc, used: false });

// ------------------------------------------------------------ valores derivados
export function derived(a) {
  const d = a?.data || {};
  const A = (k) => +d.attrs?.[k] || 0;
  const items = d.items || [], weps = d.weapons || [];
  const worn = items.filter((i) => i.worn !== false);
  const fig = a?.kind === 'fig';
  const load = [...items, ...weps].reduce((s, x) => s + (+x.esp || 0), 0);
  const cap = 6 + A('for');
  return {
    fig,
    hpMax: fig ? +d.hp?.max || 1 : 10 + 2 * A('vig'),
    def: fig ? +d.def || 13 : 13,
    rd: Math.max(fig ? +d.rd || 0 : 0, ...worn.map((i) => +i.rd || 0)),
    init: fig ? +d.init || 0 : A('per'),
    res: fig ? +d.res || 10 : 10 + Math.max(A('for'), A('vig')),
    vig: fig ? +d.vig || 10 : 10 + A('per') + (+d.skills?.observacao || 0),
    cap, load, over: load > cap, absMax: cap + 4,
    heavy: worn.some((i) => i.heavy),
    attrSum: ATTRS.reduce((s, [k]) => s + A(k), 0),
    skillSum: SKILLS.reduce((s, [k]) => s + (+d.skills?.[k] || 0), 0),
  };
}
const tensionState = (t) => (t >= 6 ? ['RUPTURA', 'bad'] : t >= 3 ? ['ABALADO — desvantagem no 1º teste desesperado de cada cena', 'warn'] : ['OPERACIONAL', 'ok']);

/** Defesa efetiva do alvo: base + melhor cobertura marcada no token. */
function coverOf(tok) {
  const cs = tok?.conds || [];
  return cs.includes('CBF') ? 4 : cs.includes('CBP') ? 2 : 0;
}

/** Token deste ator na cena vista (o selecionado, se for dele). */
function myToken(a) {
  const sc = viewScene();
  if (!sc) return null;
  const sel = sc.tokens[V.sel];
  return sel?.actor === a.id ? sel : Object.values(sc.tokens).find((t) => t.actor === a.id) || null;
}
const cellDist = (t1, t2) => (t1 && t2 ? Math.max(Math.abs(t1.x - t2.x), Math.abs(t1.y - t2.y)) * M_PER_CELL : null);

// ----------------------------------------------------------------- envios
const set = (a, path, value) => send('actor.set', { id: a.id, path, value });
const say = (a, text) => send('chat', { text, actor: a.name, img: a.img || '' });
const roll = (a, o) => send('roll', { actor: a?.name || '', img: a?.img || '', ...o });
const setOps = (ops) => send('ops.set', { ops });

/** Troca condições nos tokens deste ator na cena vista. */
function tokConds(a, add = [], rem = []) {
  const sc = viewScene();
  if (!sc) return;
  for (const t of Object.values(sc.tokens)) {
    if (t.actor !== a.id) continue;
    const cs = new Set(t.conds || []);
    add.forEach((c) => cs.add(c));
    rem.forEach((c) => cs.delete(c));
    if (cs.size !== (t.conds || []).length || add.some((c) => !(t.conds || []).includes(c))) send('token.update', { scene: sc.id, id: t.id, patch: { conds: [...cs] } });
  }
}

// ======================================================== diálogo de teste
/**
 * Teste de tarefa: 1d12 + atributo + perícia ± circunstância (no máximo ±1d6 depois de cancelar
 * vantagens e desvantagens), contra DF, Defesa, Resistência ou Vigilância.
 * o: { attr, skill, label, df, vs: 'df'|'def'|'res'|'vig'|'opp', weapon (índice), risk, after, patient }
 */
export function soTest(a, o = {}) {
  const d = a.data || {};
  const D = derived(a);
  const m = $('#modal');
  const wp = o.weapon != null ? d.weapons?.[o.weapon] : null;
  const melee = wp ? wp.kind === 'corpo' : o.skill === 'combate';
  const sc = viewScene();
  const me = myToken(a);
  const tgt = o.vs && o.vs !== 'df' && o.vs !== 'opp' ? sc?.tokens[V.target] : null;
  const ta = tgt && S.world.actors[tgt.actor];
  const TD = ta && isSOActor(ta) ? derived(ta) : null;
  const mc = me?.conds || [], tc = tgt?.conds || [];
  const dist = cellDist(me, tgt);

  // ---- fontes de vantagem e desvantagem sugeridas pela situação
  const adv = [], dis = [], warn = [];
  const A = (label, on = true, extra = {}) => adv.push({ label, on, ...extra });
  const Dz = (label, on = true, extra = {}) => dis.push({ label, on, ...extra });
  if (o.vs === 'def' && wp) {
    if (!melee && mc.includes('MIR')) A('Mirou (consome Mirar)', true, { aim: true });
    if (tc.includes('DES')) A('Surpresa: o alvo não percebe a ameaça (ele não pode reagir)');
    if (melee && tc.includes('CAI')) A('Alvo caído: ataque próximo');
    if (!melee && tc.includes('CAI')) Dz('Alvo caído e tiro acima de 10 m', dist != null && dist > 10);
    if (melee) A('Flanquear: dois aliados ameaçam de lados diferentes', false);
    if (mc.includes('COR')) Dz('Você correu neste turno');
    if (mc.includes('PRE')) Dz('Preso: ataque que exige movimento amplo', false);
    if (!melee && wp.range > 0 && dist != null) {
      if (dist > wp.range * 2) warn.push(`Alvo a ${dist} m: além do dobro do alcance (${wp.range} m) — disparo ineficaz.`);
      else if (dist > wp.range) Dz(`Acima do alcance normal (${dist} m de ${wp.range} m)`);
    }
    if (!melee && wp.ammo?.max > 0 && (+wp.ammo.cur || 0) <= 0) warn.push('Sem munição pronta: recarregue (uma ação).');
    if (!tgt) warn.push('Nenhum alvo mirado: clique direito num token (ou tecla T) para comparar com a Defesa dele.');
    Dz('Plataforma móvel (atirar de veículo em movimento)', false);
  }
  if (mc.includes('SUP') && (o.vs === 'def' || o.skill === 'furtividade' || o.skill === 'atletismo')) Dz('Suprimido: exposto à supressão');
  if (!D.fig) {
    if (D.over && ['furtividade', 'atletismo'].includes(o.skill)) Dz('Sobrecarregado');
    if (D.heavy && o.skill === 'furtividade') Dz('Colete pesado');
    if (d.lesao && o.skill === 'atletismo') Dz('Lesão: Atletismo extenuante', false);
    if (+d.tension >= 3 && +d.tension < 6) Dz('Tensão 3–5: primeiro teste desesperado da cena', false, { desp: true });
  }
  A('Ajuda de aliado (perícia 1+ e contribuição possível)', false);
  A('Gastar 1 PP de Preparação (com acordo da mesa)', false, { pp: true });

  let attr = o.attr || SKILL[o.skill]?.a || 'des';
  let skill = o.skill ?? '';
  let vs = o.vs || 'df';
  let df = o.df || 12;
  let risk = o.risk || (vs === 'df' ? 'arriscado' : '');
  let xadv = 0, xdis = 0;

  const defTarget = () => {
    if (!tgt) return null;
    if (vs === 'def') return (TD ? TD.def : 13) + coverOf(tgt);
    if (vs === 'res') return TD ? TD.res : null;
    if (vs === 'vig') return TD ? TD.vig : null;
    return null;
  };
  const row = (x, i, k) => `<label class="modrow ${k === 'dis' ? 'neg' : ''}"><input type="checkbox" data-${k}="${i}" ${x.on ? 'checked' : ''}><span><b>${esc(x.label)}</b></span></label>`;
  m.innerHTML = `<div class="dlg rolldlg sodlg"><h3>${esc(o.label || 'Teste')}</h3>
    ${tgt ? `<p class="hint">🎯 Alvo: <b>${esc(ta?.name || tgt.name)}</b>${dist != null ? ` · ${dist} m` : ''}</p>` : ''}
    <div class="row"><label class="fld"><span>ATRIBUTO</span><select id="sa">${ATTRS.map(([k, n]) => `<option value="${k}" ${k === attr ? 'selected' : ''}>${n} (${+d.attrs?.[k] || 0})</option>`).join('')}</select></label>
      <label class="fld"><span>PERÍCIA</span><select id="ss"><option value="">— nenhuma —</option>${SKILLS.map(([k, n]) => `<option value="${k}" ${k === skill ? 'selected' : ''}>${n} (${+d.skills?.[k] || 0})</option>`).join('')}</select></label>
      <label class="fld" style="flex:0 0 70px"><span>MOD.</span><input type="number" id="sm" value="${+o.mod || 0}"></label></div>
    <div class="row"><label class="fld"><span>CONTRA</span><select id="sv">
      <option value="df" ${vs === 'df' ? 'selected' : ''}>Dificuldade (DF)</option>
      <option value="def" ${vs === 'def' ? 'selected' : ''}>Defesa do alvo</option>
      <option value="res" ${vs === 'res' ? 'selected' : ''}>Resistência do alvo</option>
      <option value="vig" ${vs === 'vig' ? 'selected' : ''}>Vigilância do alvo</option>
      <option value="opp" ${vs === 'opp' ? 'selected' : ''}>Oposição direta (ambos rolam)</option></select></label>
      <label class="fld" id="dfbox"><span>DF</span><select id="sdf">${DFS.map(([v, n]) => `<option value="${v}" ${+df === v ? 'selected' : ''}>${v} — ${n}</option>`).join('')}<option value="x">outra…</option></select></label>
      <label class="fld" id="tdbox" style="flex:0 0 96px"><span>VALOR ALVO</span><input type="number" id="std" value="${defTarget() ?? 13}"></label></div>
    <div class="row" id="riskrow"><label class="fld"><span>RISCO</span><select id="sr"><option value="">— não declarado —</option>${RISKS.map(([k, n, x]) => `<option value="${k}" ${risk === k ? 'selected' : ''}>${n}: ${x}</option>`).join('')}</select></label></div>
    <div class="row" id="defrow"><label class="chk"><input type="checkbox" id="sreac"><span>Alvo reage (+2)</span></label><label class="chk"><input type="checkbox" id="sdir"><span>Tiro dirigido (+4)</span></label>
      <label class="chk" title="Aparar, Evasiva, Cobertura Cruzada: só o maior incremento de técnica conta"><span>Técnica +</span><select id="stec"><option>0</option><option>2</option></select></label></div>
    <div class="cols2"><div><h4>VANTAGEM</h4><div class="mods">${adv.map((x, i) => row(x, i, 'adv')).join('')}</div><div class="row"><span class="hint grow">Outras fontes</span><button data-x2="adv" data-d="-1">−</button><b id="xadv">0</b><button data-x2="adv" data-d="1">+</button></div></div>
      <div><h4>DESVANTAGEM</h4><div class="mods">${dis.map((x, i) => row(x, i, 'dis')).join('')}</div><div class="row"><span class="hint grow">Outras fontes</span><button data-x2="dis" data-d="-1">−</button><b id="xdis">0</b><button data-x2="dis" data-d="1">+</button></div></div></div>
    ${warn.map((w) => `<div class="modrow warn">⚠ ${esc(w)}</div>`).join('')}
    <p class="formula" id="sform"></p>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-ok="1">Rolar</button></div></div>`;
  m.classList.add('show');

  const nAdv = () => adv.filter((x, i) => $(`[data-adv="${i}"]`, m).checked).length + xadv;
  const nDis = () => dis.filter((x, i) => $(`[data-dis="${i}"]`, m).checked).length + xdis;
  const target = () => {
    if (vs === 'df') return $('#sdf', m).value === 'x' ? +$('#std', m).value || 12 : +$('#sdf', m).value;
    if (vs === 'opp') return null;
    let v = +$('#std', m).value || 0;
    if (vs === 'def') v += ($('#sreac', m).checked ? 2 : 0) + ($('#sdir', m).checked ? 4 : 0) + (+$('#stec', m).value || 0);
    return v;
  };
  const build = () => {
    attr = $('#sa', m).value; skill = $('#ss', m).value; vs = $('#sv', m).value;
    const av = +d.attrs?.[attr] || 0, sv = skill ? +d.skills?.[skill] || 0 : 0, md = +$('#sm', m).value || 0;
    const net = nAdv() - nDis();
    const circ = net > 0 ? '+1d6' : net < 0 ? '-1d6' : '';
    const expr = `1d12+${av}+${sv}${md ? (md > 0 ? '+' : '') + md : ''}${circ}`;
    return { av, sv, md, net, expr };
  };
  const show = () => {
    vs = $('#sv', m).value;
    $('#dfbox', m).style.display = vs === 'df' ? '' : 'none';
    $('#tdbox', m).style.display = vs === 'opp' || (vs === 'df' && $('#sdf', m).value !== 'x') ? 'none' : '';
    $('#defrow', m).style.display = vs === 'def' ? '' : 'none';
    $('#riskrow', m).style.display = vs === 'df' ? '' : 'none';
    $('#xadv', m).textContent = xadv; $('#xdis', m).textContent = xdis;
    const b = build(), t = target();
    $('#sform', m).innerHTML = `d12 + ${ATTR_NAME[attr]} ${b.av} + ${skill ? SKILL[skill].n + ' ' + b.sv : 'sem perícia'}${b.md ? ` ${b.md > 0 ? '+' : '−'} ${Math.abs(b.md)}` : ''}
      ${b.net > 0 ? ' <em class="pos">+1d6 vantagem</em>' : b.net < 0 ? ' <em class="neg">−1d6 desvantagem</em>' : ''}${t != null ? ` <b>contra ${t}</b>` : ''}
      <small>${nAdv()} fonte(s) de vantagem e ${nDis()} de desvantagem: ${b.net === 0 ? 'cancelam, só o d12' : 'sobra ' + (b.net > 0 ? 'vantagem' : 'desvantagem') + ' (máximo um d6)'}.</small>`;
  };
  const vsChanged = () => { $('#std', m).value = defTarget() ?? (vs === 'def' ? 13 : vs === 'res' || vs === 'vig' ? 12 : $('#std', m).value); };
  show();
  const close = () => { m.classList.remove('show'); m.onchange = m.onclick = m.onkeydown = null; };
  const go = () => {
    const b = build(), t = target();
    risk = $('#sr', m).value;
    const usedA = adv.filter((x, i) => $(`[data-adv="${i}"]`, m).checked), usedD = dis.filter((x, i) => $(`[data-dis="${i}"]`, m).checked);
    const notes = [...usedA.map((x) => '▲ ' + x.label), ...usedD.map((x) => '▼ ' + x.label), ...(xadv ? [`▲ +${xadv} outra(s)`] : []), ...(xdis ? [`▼ +${xdis} outra(s)`] : [])];
    if (vs === 'def' && $('#sreac', m).checked) notes.push('Alvo reagiu (+2)');
    if (vs === 'def' && $('#sdir', m).checked) notes.push('Tiro dirigido (+4 à Defesa): desarme ou movimento 3 m');
    const so = { vs, target: t, risk: vs === 'df' ? risk : '', after: o.after || '', patient: o.patient || '', skill, attr, weapon: wp ? wp.name : '' };
    const meta = { so, notes };
    if (tgt) {
      so.tname = ta?.name || tgt.name;
      if (vs === 'def') meta.atk = { scene: sc.id, from: me?.id || null, to: tgt.id, def: t, target: so.tname, fx: melee ? 'melee' : /escopeta|precis|fuzil/i.test(wp?.name || '') ? 'kinetic' : 'kinetic', so: true };
    }
    roll(a, { label: o.label || `Teste: ${ATTR_NAME[attr]}${skill ? ' + ' + SKILL[skill].n : ''}`, expr: b.expr, meta });
    // consumo: munição do disparo, Mirar
    if (wp && !melee && wp.ammo?.max > 0 && vs === 'def') set(a, `data.weapons.${o.weapon}.ammo.cur`, Math.max(0, (+wp.ammo.cur || 0) - 1));
    if (usedA.some((x) => x.aim)) tokConds(a, [], ['MIR']);
    if (usedA.some((x) => x.pp) && isGM()) spendPP();
    close();
  };
  m.onchange = (e) => { if (e.target.id === 'sv') vsChanged(); show(); };
  m.oninput = show;
  m.onclick = (e) => {
    const b = e.target.closest('button');
    if (e.target === m || b?.dataset.x) return close();
    if (b?.dataset.ok) return go();
    if (b?.dataset.x2) {
      if (b.dataset.x2 === 'adv') xadv = clamp(xadv + +b.dataset.d, 0, 9); else xdis = clamp(xdis + +b.dataset.d, 0, 9);
      show();
    }
  };
  m.onkeydown = (e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && e.target.tagName !== 'SELECT') go(); };
}

function spendPP() {
  const ops = structuredClone(S.world.ops || {});
  ops.cell ||= {};
  ops.cell.pp = Math.max(0, (+ops.cell.pp || 0) - 1);
  setOps(ops);
}

// ===================================================== dano, cura, Crítico
/** Dano no agente/figurante: tira a RD; acerto causa pelo menos 1 PV (área: mínimo 0). */
export function soDamage(a, raw, area = false) {
  const d = a.data, D = derived(a);
  const dmg = Math.max(area ? 0 : 1, (+raw || 0) - D.rd);
  const cur = +d.hp?.cur || 0;
  if (cur > 0) {
    const hp = Math.max(0, cur - dmg);
    set(a, 'data.hp.cur', hp);
    if (hp === 0) {
      if (D.fig) { say(a, `sofre ${dmg} de dano (RD ${D.rd}) e cai: FORA DE COMBATE.`); tokConds(a, ['INC']); return; }
      set(a, 'data.crit', 0); set(a, 'data.stable', false);
      tokConds(a, ['INC', 'CAI']);
      say(a, `sofre ${dmg} de dano (RD ${D.rd}) e chega a 0 PV: INCONSCIENTE, Crítico vazio. Marque 1 ao fim de cada turno próprio enquanto instável. Sobreviver à incapacitação: +2 Tensão.`);
    } else say(a, `sofre ${dmg} de dano (RD ${D.rd}). PV ${hp}/${D.hpMax}.`);
  } else if (dmg > 0 && !D.fig) {
    critTick(a, `novo dano em 0 PV (${dmg})`);
  }
}
function critTick(a, why) {
  const c = Math.min(3, (+a.data.crit || 0) + 1);
  set(a, 'data.crit', c); set(a, 'data.stable', false);
  say(a, c >= 3 ? `CRÍTICO COMPLETO (${why}): morte ou consequência definitiva combinada na abertura.` : `marca Crítico ${c}/3 (${why}).`);
}
function heal(a, n, why) {
  const D = derived(a);
  const cur = +a.data.hp?.cur || 0;
  const hp = Math.min(D.hpMax, cur + Math.max(0, n));
  set(a, 'data.hp.cur', hp);
  if (cur === 0 && hp > 0) {
    set(a, 'data.crit', 0); set(a, 'data.stable', false);
    if (!D.fig) set(a, 'data.lesao', true);
    tokConds(a, D.fig ? [] : ['LES'], ['INC']);
  }
  say(a, `recupera ${hp - cur} PV (${why}). PV ${hp}/${D.hpMax}.${cur === 0 && hp > 0 && !D.fig ? ' Sobreviveu a 0 PV: fica com LESÃO.' : ''}`);
}
function addTension(a, n, why) {
  const was = +a.data.tension || 0;
  const t = clamp(was + n, 0, 6);
  set(a, 'data.tension', t);
  if (t >= 6 && was < 6) {
    set(a, 'data.ruptura', true);
    tokConds(a, ['RUP']);
    say(a, `chega a Tensão 6 (${why}): RUPTURA! Gaste a primeira ação do próximo turno em que puder agir para buscar proteção, recompor-se ou pedir ajuda.`);
  } else if (n) say(a, `${n > 0 ? 'recebe' : 'reduz'} ${Math.abs(t - was)} de Tensão (${why}). Tensão ${t}/6.`);
}

// ================================================================== ficha
const g = (a, p, dflt = '') => getPath(a, p) ?? dflt;
const txt = (a, p, ph = '', cls = '') => `<input type="text" data-path="${p}" value="${esc(g(a, p))}" placeholder="${esc(ph)}" class="${cls}">`;
const num = (a, p, cls = '') => `<input type="number" data-path="${p}" value="${esc(g(a, p, 0))}" class="${cls}">`;
const area = (a, p, ph = '', rows = 2) => `<textarea data-path="${p}" rows="${rows}" placeholder="${esc(ph)}">${esc(g(a, p))}</textarea>`;
const chk = (a, p, label) => `<label class="chk"><input type="checkbox" data-path="${p}" ${g(a, p, false) ? 'checked' : ''}><span>${label}</span></label>`;
const fld = (label, inner, cls = '') => `<label class="fld ${cls}"><span>${label}</span>${inner}</label>`;
const ro = (label, v, tip = '') => `<div class="stat ro" title="${esc(tip)}"><span>${label}</span><b>${v}</b></div>`;
const del = (p, i) => `<button class="x" data-act="sdel" data-path="${p}" data-i="${i}" title="Remover">✕</button>`;
const tabs = (w, defs) => `<nav class="stabs">${defs.map(([k, n]) => `<button data-act="tab" data-tab="${k}" class="${w.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
function boxes(a, path, n, cur, cls = '') {
  let h = '';
  for (let i = 1; i <= n; i++) h += `<button data-act="spip" data-path="${path}" data-v="${i}" class="${i <= cur ? 'on' : ''}"></button>`;
  return `<div class="sobox ${cls}">${h}</div>`;
}

function head(a, sub) {
  const users = Object.values(S.world.users);
  const owner = isGM()
    ? fld('DONO', `<select data-path="owner" data-nullable="1"><option value="">— Mestre —</option>${users.filter((u) => u.role !== 'gm').map((u) => `<option value="${u.id}" ${a.owner === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`)
    : '';
  return `<div class="head">
    <div class="portrait" data-act="img" title="Clique para trocar a imagem" style="${a.img ? `background-image:url('${esc(a.img)}')` : ''}">${a.img ? '' : '<span>IMAGEM</span>'}</div>
    <div class="hmain"><input type="text" class="title" data-path="name" value="${esc(a.name)}" placeholder="CODINOME">
      <div class="grid2">${sub}</div>
      <div class="row">${owner}${fld('COR', `<input type="color" data-path="data.accent" value="${esc(g(a, 'data.accent', '#ff7a45'))}">`)}${a.img ? '<button data-act="noimg">remover imagem</button>' : ''}</div></div></div>`;
}

function attrBlock(a, D) {
  return `<section><h3>ATRIBUTOS <small>clique para testar · ${D.fig ? '' : `<b class="${D.attrSum === 18 ? 'okc' : 'warnc'}">${D.attrSum}/18 pontos</b>`}</small></h3>
    <div class="soattrs">${ATTRS.map(([k, n, sub]) => `<div class="soattr"><button data-act="attr" data-k="${k}">${n}</button>${num(a, 'data.attrs.' + k)}<small>${sub}</small></div>`).join('')}</div></section>`;
}
function skillsBlock(a, D) {
  const d = a.data;
  const col = (grp, title) => `<div><h4>${title}</h4>${SKILLS.filter((s) => s[4] === grp).map(([k, n, at, desc]) => {
    const lv = +d.skills?.[k] || 0;
    return `<div class="soskill ${lv ? '' : 'zero'}" title="${esc(desc)}"><button data-act="skill" data-k="${k}">${n}</button><small>${ATTR_NAME[at]}</small>${num(a, 'data.skills.' + k, 'n')}<em>+${(+d.attrs?.[at] || 0) + lv}</em></div>`;
  }).join('')}</div>`;
  return `<section><h3>PERÍCIAS <small>${D.fig ? '' : `<b class="${D.skillSum === 12 ? 'okc' : 'warnc'}">${D.skillSum}/12 níveis na criação</b> · `}nível 0 a 3 na criação (máx. 4)</small></h3>
    <div class="cols2">${col('campo', 'CAMPO')}${col('intel', 'INTELIGÊNCIA E RELAÇÃO')}</div></section>`;
}

function weaponsBlock(a) {
  const d = a.data;
  return `<section><h3>ARMAS<button data-act="sadd" data-path="data.weapons">+ arma</button><button class="cmp" data-act="scomp" data-kind="weapons">📖 compêndio</button></h3>
    ${(d.weapons || []).map((w, i) => {
      const p = `data.weapons.${i}`;
      return `<div class="card sowep"><div class="row">${txt(a, p + '.name', 'Arma', 'grow strong')}${del('data.weapons', i)}</div>
        <div class="row">${fld('DANO', txt(a, p + '.dmg', '1d6+2'))}${fld('ALCANCE (m)', num(a, p + '.range'))}${fld('ESP.', num(a, p + '.esp', 'n'))}
          ${w.ammo?.max ? fld('MUNIÇÃO', `<div class="row tight">${num(a, p + '.ammo.cur', 'n')}<i>/</i>${num(a, p + '.ammo.max', 'n')}</div>`) : fld('MUNIÇÃO', `<button data-act="ammo" data-i="${i}" title="Arma com munição">—</button>`)}</div>
        <div class="row wrap"><button data-act="atk" data-i="${i}" class="primary">⚔ Atacar</button><button data-act="dmg" data-i="${i}">Dano ${esc(w.dmg || '')}</button><button data-act="dmg" data-i="${i}" data-exc="1" title="Margem 4+: +2 de dano">Dano +2</button>
          ${w.ammo?.max ? `<button data-act="reload" data-i="${i}" title="Usar item / recarregar: uma ação. Gasta um carregador de reserva.">Recarregar</button>` : ''}
          ${w.auto ? `<button data-act="suppress" data-i="${i}" title="Supressão: uma ação, cinco munições, área 6×6 m">Suprimir</button>` : ''}
          ${w.area ? '<button data-act="throw" data-i="' + i + '" title="Arremesso DES + Atletismo DF 12">Arremessar</button>' : ''}</div>
        ${w.notes ? `<p class="hint">${esc(w.notes)}</p>` : ''}</div>`;
    }).join('') || '<p class="empty">— sem armas —</p>'}</section>`;
}
function itemsBlock(a) {
  const d = a.data;
  return `<section><h3>EQUIPAMENTO<button data-act="sadd" data-path="data.items">+ item</button><button class="cmp" data-act="scomp" data-kind="items">📖 compêndio</button></h3>
    ${(d.items || []).map((it, i) => {
      const p = `data.items.${i}`;
      return `<div class="card"><div class="row">${txt(a, p + '.name', 'Item', 'grow strong')}${fld('ESP.', num(a, p + '.esp', 'n'), 'nogrow')}${fld('RD', num(a, p + '.rd', 'n'), 'nogrow')}
        ${it.charges ? fld('CARGAS', `<div class="row tight">${num(a, p + '.charges.cur', 'n')}<i>/</i>${num(a, p + '.charges.max', 'n')}</div>`, 'nogrow') : `<button data-act="charges" data-i="${i}" title="Dar cargas a este item">+cargas</button>`}${del('data.items', i)}</div>
        <div class="row">${chk(a, p + '.worn', 'Vestido / pronto')}${chk(a, p + '.heavy', 'Pesado')}${it.charges ? `<button data-act="usech" data-i="${i}">Usar carga</button>` : ''}</div>
        ${area(a, p + '.desc', 'Efeito', 1)}</div>`;
    }).join('') || '<p class="empty">— sem itens —</p>'}</section>`;
}

function techBlock(a, D) {
  const d = a.data;
  const n = (d.techs || []).length;
  return `<section><h3>TÉCNICAS <small>${n}/6</small><button class="cmp" data-act="scomp" data-kind="techs">📖 aprender</button><button data-act="sadd" data-path="data.techs">+ livre</button></h3>
    ${(d.techs || []).map((t, i) => {
      const p = `data.techs.${i}`;
      const def = TECH[t.code];
      return `<div class="card sotech ${t.used ? 'used' : ''}"><div class="row"><code>${esc(t.code || '—')}</code>${txt(a, p + '.name', 'Técnica', 'grow strong')}<span class="freq">${esc(FREQ[t.freq] || t.freq || '')}</span>
        ${t.freq && t.freq !== 'livre' ? `<label class="chk" title="Marque quando usar; limpa no fim da rodada/cena/operação"><input type="checkbox" data-path="${p}.used" ${t.used ? 'checked' : ''}><span>usada</span></label>` : ''}${del('data.techs', i)}</div>
        <p class="tdesc">${esc(t.desc || def?.desc || '')}</p></div>`;
    }).join('') || '<p class="empty">— nenhuma —</p>'}
    ${D.fig ? '' : `<div class="row">${chk(a, 'data.freeTech', 'Básica gratuita guardada')}<span class="grow"></span><button data-act="reset" data-f="rodada" title="Libera técnicas 1/rodada">↺ rodada</button><button data-act="reset" data-f="cena">↺ cena</button><button data-act="reset" data-f="operacao">↺ operação</button></div>`}</section>`;
}
function xpBlock(a) {
  const d = a.data;
  return `<section><h3>EVOLUÇÃO <small>2 XP por sessão com avanço relevante (+1 por agenda/princípio, máx. 3)</small></h3>
    <div class="row">${fld('XP DISPONÍVEL', num(a, 'data.xp'), 'nogrow')}<span class="grow"></span></div>
    <div class="row">${fld('ATRIBUTO +1 (5 × novo nível, máx. 5)', `<select id="xpa">${ATTRS.map(([k, n]) => { const v = +d.attrs?.[k] || 0; return `<option value="${k}" ${v >= 5 ? 'disabled' : ''}>${n} ${v} → ${v + 1} · ${5 * (v + 1)} XP</option>`; }).join('')}</select>`)}<button data-act="buy" data-t="attr">Comprar</button></div>
    <div class="row">${fld('PERÍCIA +1 (3 × novo nível, máx. 4)', `<select id="xps">${SKILLS.map(([k, n]) => { const v = +d.skills?.[k] || 0; return `<option value="${k}" ${v >= 4 ? 'disabled' : ''}>${n} ${v} → ${v + 1} · ${3 * (v + 1)} XP</option>`; }).join('')}</select>`)}<button data-act="buy" data-t="skill">Comprar</button></div>
    <p class="hint">Aprender técnica: 4 XP (ou grátis com a básica guardada) · Retreinar: 2 XP. Seis técnicas no total. Perícia 3: uma básica; perícia 4: duas básicas ou uma básica e sua avançada. Treinar usa uma ação individual no ciclo e conclui até duas melhorias.</p></section>`;
}

function agentHTML(a, w) {
  const d = a.data, D = derived(a);
  const t = +d.tension || 0, [tst, tcls] = tensionState(t);
  const sub = `${fld('NOME DO AGENTE', txt(a, 'data.realname'))}${fld('ORIGEM', txt(a, 'data.origin', 'forças especiais, inteligência civil…'))}${fld('CÉLULA', txt(a, 'data.cell'))}`;
  let body = '';
  if (w.tab === 'ficha') {
    body = `<section><div class="stats">
        <div class="meter" style="--p:${clamp(((+d.hp?.cur || 0) / D.hpMax) * 100, 0, 100)}%;--c:#5fd67a"><span>PV</span><div>${num(a, 'data.hp.cur')}<i>/</i><b>${D.hpMax}</b></div><b></b></div>
        ${ro('DEFESA', D.def, 'Base 13 + cobertura + reação + maior técnica')}${ro('RD', D.rd, 'Maior RD do equipamento vestido')}${ro('INICIATIVA', 'd12+' + D.init)}
        ${ro('RESISTÊNCIA', D.res, '10 + maior entre FOR e VIG')}${ro('VIGILÂNCIA', D.vig, '10 + PER + Observação')}
        ${ro('CARGA', `<span class="${D.over ? 'warnc' : ''}">${D.load}/${D.cap}</span>`, `Capacidade 6 + FOR. Acima: Sobrecarregado. Limite absoluto ${D.absMax}.`)}</div>
      <div class="row dmg"><input type="number" class="n" id="sdmg-${a.id}" placeholder="0" min="0"><button data-act="hurt">Aplicar dano (−RD)</button><button data-act="hurt" data-area="1" title="Dano de área: mínimo 0 após RD">Área</button><button data-act="healn">Curar</button>
        <button data-act="init" title="Iniciativa 1d12 + PER">🎲 Iniciativa</button></div></section>
      <section><h3>TENSÃO <small class="${tcls}c">${tst}</small></h3><div class="row">${boxes(a, 'data.tension', 6, t, 'tension')}
        <button data-act="tens" data-d="1">+1</button><button data-act="tens" data-d="2">+2</button><button data-act="tens" data-d="-1">−1</button>
        ${d.ruptura ? '<button data-act="rupture" class="primary" title="Reduz a 3 e registra uma Marca">Resolver Ruptura</button>' : ''}</div>
        <div class="row wrap"><button data-act="support">Apoiar aliado (CAR + Liderança)</button><button data-act="pause" title="Pausa segura de 10 min: −1, uma vez por operação">Pausa segura −1</button><button data-act="recover" title="Ação individual no ciclo: −2 Tensão">Recuperar-se −2</button></div></section>
      <section><h3>CRÍTICO <small>${+d.hp?.cur > 0 ? 'só em 0 PV' : d.stable ? 'ESTÁVEL — o relógio não avança' : 'INSTÁVEL — marque 1 ao fim de cada turno próprio'}</small></h3>
        <div class="row">${boxes(a, 'data.crit', 3, +d.crit || 0, 'crit')}${chk(a, 'data.stable', 'Estável')}${chk(a, 'data.lesao', 'Lesão')}${chk(a, 'data.ruptura', 'Ruptura')}
          ${+d.hp?.cur <= 0 && !d.stable ? '<button data-act="crittick">Fim do turno: +1</button>' : ''}</div>
        <div class="row wrap"><button data-act="stab">Estabilizar (INT + Medicina)</button><button data-act="treat">Tratar (Medicina 1+, 15 min)</button><button data-act="night" title="Uma noite segura cura VIG PV (mínimo 1 em 0 estável)">Noite segura +${+d.attrs?.vig || 0} PV</button>
          ${fld('ÚLTIMO TRATAMENTO', txt(a, 'data.lastTreat', 'data/hora'))}</div></section>
      ${attrBlock(a, D)}${skillsBlock(a, D)}`;
  } else if (w.tab === 'equip') {
    body = `<section><div class="stats">${ro('CARGA', `<span class="${D.over ? 'warnc' : ''}">${D.load}/${D.cap}</span>`)}${ro('LIMITE ABSOLUTO', D.absMax)}${ro('RD', D.rd)}
      ${D.over ? '<p class="hint warnc">SOBRECARREGADO: movimento 3 m, corrida 6 m, desvantagem em Furtividade e Atletismo.</p>' : ''}</div>
      <p class="hint">Pacote emprestado: rádio, roupa, identidade e documentos (não pesam), pistola com três carregadores ou fuzil com dois, colete leve e um kit profissional ligado a uma perícia treinada.</p>
      <div class="row"><button data-act="kit" data-k="pistola">Pacote: pistola</button><button data-act="kit" data-k="fuzil">Pacote: fuzil</button></div></section>
      ${weaponsBlock(a)}${itemsBlock(a)}`;
  } else if (w.tab === 'tec') {
    body = techBlock(a, D) + xpBlock(a);
  } else {
    const mk = (d.marks || []);
    body = `<section><h3>COBERTURA <small>começa consolidada (nível 2), Integridade 3</small></h3>
      <div class="grid2">${fld('PROFISSÃO', txt(a, 'data.cover.profissao'))}${fld('MOTIVO DE PRESENÇA', txt(a, 'data.cover.motivo'))}${fld('REFERÊNCIA VERIFICÁVEL', txt(a, 'data.cover.referencia'))}${fld('PONTO FRACO', txt(a, 'data.cover.ponto'))}</div>
      <div class="row">${fld('NÍVEL', num(a, 'data.cover.nivel'), 'nogrow')}<div class="fld nogrow"><span>INTEGRIDADE</span>${boxes(a, 'data.cover.integ', 3, +d.cover?.integ || 0, 'integ')}</div>${fld('OBSERVAÇÃO', txt(a, 'data.cover.obs'))}</div>
      <div class="row wrap"><button data-act="sustain">Sustentar cobertura (CAR + Enganação)</button><button data-act="integ" data-d="-1">Inconsistência −1</button><button data-act="integ" data-d="-2">Prova material −2</button><button data-act="integ" data-d="-3">Exposição −3</button></div></section>
      <section><h3>VÍNCULOS E AGENDA</h3><div class="grid2">${fld('PRINCÍPIO', txt(a, 'data.bonds.principio'))}${fld('PESSOA IMPORTANTE', txt(a, 'data.bonds.pessoa'))}</div>
        ${fld('AGENDA PESSOAL', txt(a, 'data.bonds.agenda'))}<div class="grid2">${fld('CONTATO 1: NOME E FUNÇÃO', txt(a, 'data.bonds.contato1'))}${fld('CONTATO 2: NOME E FUNÇÃO', txt(a, 'data.bonds.contato2'))}</div></section>
      <section><h3>MARCAS <small>máx. 1 nova por operação e 2 ativas</small><button data-act="sadd" data-path="data.marks">+ marca</button></h3>
        ${mk.map((x, i) => `<div class="card"><div class="row">${txt(a, `data.marks.${i}.desc`, 'Descrição', 'grow')}${del('data.marks', i)}</div><div class="grid2">${fld('GATILHO', txt(a, `data.marks.${i}.gatilho`))}${fld('VÍNCULO QUE AJUDA', txt(a, `data.marks.${i}.vinculo`))}</div></div>`).join('') || '<p class="empty">— nenhuma —</p>'}</section>
      <section><h3>NOTAS</h3>${area(a, 'data.notes', '', 6)}</section>`;
  }
  return `${head(a, sub)}${tabs(w, [['ficha', 'FICHA'], ['equip', 'EQUIPAMENTO'], ['tec', 'TÉCNICAS E XP'], ['cob', 'COBERTURA E VÍNCULOS']])}<div class="tabbody">${body}</div>`;
}

function figHTML(a, w) {
  const d = a.data, D = derived(a);
  const sub = `${fld('NÍVEL', `<select data-path="data.tier">${[['comum', 'Figurante comum'], ['resistente', 'Resistente'], ['antagonista', 'Antagonista']].map(([k, n]) => `<option value="${k}" ${d.tier === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${fld('FUNÇÃO', txt(a, 'data.role', 'vigia, segurança, especialista…'))}`;
  let body = '';
  if (w.tab !== 'notas') {
    body = `<section><div class="stats">
        <div class="meter" style="--p:${clamp(((+d.hp?.cur || 0) / (+d.hp?.max || 1)) * 100, 0, 100)}%;--c:#5fd67a"><span>PV</span><div>${num(a, 'data.hp.cur')}<i>/</i>${num(a, 'data.hp.max')}</div><b></b></div>
        <label class="stat"><span>DEFESA</span>${num(a, 'data.def')}</label><label class="stat"><span>RD</span>${num(a, 'data.rd')}</label>
        <label class="stat"><span>RESISTÊNCIA</span>${num(a, 'data.res')}</label><label class="stat"><span>VIGILÂNCIA</span>${num(a, 'data.vig')}</label><label class="stat"><span>INICIATIVA</span>${num(a, 'data.init')}</label></div>
      <p class="hint">Vigilância de referência: 10 distraída · 12 comum · 14 atenta · 16 excepcional. Neutralização discreta só afeta resistente/antagonista Preso ou com metade dos PV ou menos.</p>
      <div class="row dmg"><input type="number" class="n" id="sdmg-${a.id}" placeholder="0" min="0"><button data-act="hurt">Aplicar dano (−RD)</button><button data-act="hurt" data-area="1">Área</button><button data-act="healn">Curar</button><button data-act="init">🎲 Iniciativa</button></div></section>
      ${attrBlock(a, D)}${skillsBlock(a, D)}${weaponsBlock(a)}${itemsBlock(a)}`;
  } else body = `<section><h3>NOTAS / COMPORTAMENTO</h3>${area(a, 'data.notes', 'Motivação, limites, o que sabe, como reage ao Alerta…', 10)}</section>`;
  return `${head(a, sub)}${tabs(w, [['ficha', 'FICHA'], ['notas', 'NOTAS']])}<div class="tabbody">${body}</div>`;
}

export function soSheetHTML(a, w) {
  if (!['ficha', 'equip', 'tec', 'cob', 'notas'].includes(w.tab)) w.tab = 'ficha';
  return a.kind === 'fig' ? figHTML(a, w) : agentHTML(a, w);
}
export const soSheetTitle = (a) => `${a.kind === 'fig' ? 'FIGURANTE' : 'AGENTE'} // ${a.name}`;

/** Depois de editar um campo: mantém PV máximo do agente ligado ao VIG. */
export function soOnChange(a, path) {
  if (a.kind === 'agent' && path === 'data.attrs.vig') {
    const max = derived(a).hpMax;
    set(a, 'data.hp.max', max);
    if ((+a.data.hp?.cur || 0) > max) set(a, 'data.hp.cur', max);
  }
}

// ------------------------------------------------------------- ações da ficha
const NEW = {
  'data.weapons': () => ({ name: '', dmg: '1d6+2', range: 20, kind: 'disparo', esp: 1, ammo: { cur: 12, max: 12 }, auto: false, area: 0, notes: '' }),
  'data.items': () => ({ name: '', esp: 1, rd: 0, heavy: false, worn: true, desc: '', charges: null }),
  'data.techs': () => ({ code: '', name: '', freq: 'livre', desc: '', used: false }),
  'data.marks': () => ({ desc: '', gatilho: '', vinculo: '' }),
};
/** Expressão de dano: troca "½FOR" pela metade de FOR (para baixo). */
export function dmgExpr(a, wp, exc) {
  const half = Math.floor((+a.data.attrs?.for || 0) / 2);
  let e = String(wp.dmg || '').replace(/\s/g, '').replace(/½FOR|metadedeFOR|1\/2FOR/gi, String(half));
  e = e.replace(/\+-/g, '-').replace(/-\+/g, '-');
  if (exc) e += '+2';
  return e;
}

export async function soAct(w, a, b) {
  const d = a.data, ds = b.dataset, i = +ds.i;
  const arr = (p) => [...(getPath(a, p) || [])];
  switch (ds.act) {
    case 'sadd': return set(a, ds.path, [...arr(ds.path), NEW[ds.path]()]);
    case 'sdel': { const x = arr(ds.path); x.splice(i, 1); return set(a, ds.path, x); }
    case 'spip': { const v = +ds.v; const cur = +getPath(a, ds.path) || 0; const nv = cur === v ? v - 1 : v; if (ds.path === 'data.tension') return addTension(a, nv - cur, 'marcada na ficha'); return set(a, ds.path, nv); }
    case 'scomp': {
      const it = await soPick(ds.kind, a);
      if (!it) return;
      if (ds.kind === 'weapons') return set(a, 'data.weapons', [...arr('data.weapons'), weaponFrom(it)]);
      if (ds.kind === 'items') return set(a, 'data.items', [...arr('data.items'), itemFrom(it)]);
      if (ds.kind === 'techs') {
        if ((d.techs || []).length >= 6) return toast('Seis técnicas no total', 'err');
        const miss = techMissing(a, it);
        if (miss.length && !confirm(`Requisitos não cumpridos: ${miss.join(', ')}.\nAdicionar mesmo assim?`)) return;
        if ((d.techs || []).some((t) => t.code === it.code)) return toast('Já conhece esta técnica', 'err');
        if (a.kind === 'agent') {
          if (d.freeTech) { set(a, 'data.freeTech', false); toast('Usou a básica gratuita guardada'); }
          else if ((d.techs || []).length >= 1) {
            if ((+d.xp || 0) < 4) { if (!confirm('Aprender técnica custa 4 XP e o agente não tem XP suficiente. Adicionar mesmo assim (criação/ajuste)?')) return; }
            else if (confirm('Pagar 4 XP para aprender esta técnica?')) set(a, 'data.xp', (+d.xp || 0) - 4);
          }
        }
        return set(a, 'data.techs', [...arr('data.techs'), techEntry(it)]);
      }
      return;
    }
    case 'attr': return soTest(a, { attr: ds.k, skill: '', label: `Teste de ${ATTR_NAME[ds.k]}` });
    case 'skill': return soTest(a, { skill: ds.k, label: `Teste: ${SKILL[ds.k].n}`, vs: ds.k === 'furtividade' ? 'vig' : 'df' });
    case 'atk': {
      const wp = d.weapons[i];
      const melee = wp.kind === 'corpo';
      return soTest(a, { weapon: i, skill: melee ? 'combate' : 'pontaria', attr: melee ? 'for' : 'des', vs: 'def', label: `Ataque: ${wp.name || 'arma'}` });
    }
    case 'throw': return soTest(a, { weapon: null, skill: 'atletismo', attr: 'des', vs: 'df', df: 12, label: `Arremesso: ${d.weapons[i].name}` });
    case 'dmg': {
      const wp = d.weapons[i];
      const expr = dmgExpr(a, wp, !!ds.exc);
      if (!/\d/.test(expr)) return toast('Preencha o dano da arma (ex.: 1d6+2)', 'err');
      const sc = viewScene(), to = sc?.tokens[V.target], ta = to && S.world.actors[to.actor];
      return roll(a, { label: `Dano: ${wp.name || 'arma'}${ds.exc ? ' (excepcional +2)' : ''}`, expr, meta: ta ? { dmg: { scene: sc.id, to: to.id, target: ta.name, so: true, area: !!wp.area } } : { sodmg: { area: !!wp.area } } });
    }
    case 'reload': {
      const wp = d.weapons[i];
      const ri = (d.items || []).findIndex((it) => /carregador/i.test(it.name) && (+it.charges?.cur || 0) > 0);
      if (ri < 0 && !confirm('Nenhum carregador de reserva com carga na ficha. Recarregar mesmo assim?')) return;
      if (ri >= 0) set(a, `data.items.${ri}.charges.cur`, d.items[ri].charges.cur - 1);
      set(a, `data.weapons.${i}.ammo.cur`, +wp.ammo.max || 0);
      return say(a, `recarrega ${wp.name} (uma ação).`);
    }
    case 'suppress': {
      const wp = d.weapons[i];
      if ((+wp.ammo?.cur || 0) < 5) return toast('Supressão exige cinco munições prontas', 'err');
      set(a, `data.weapons.${i}.ammo.cur`, wp.ammo.cur - 5);
      return say(a, `SUPRIME uma área de até 6 × 6 m com ${wp.name} (5 munições): expostos têm desvantagem ao atacar ou testar travessia até o início do próximo turno de ${a.name}. Marque SUP nos tokens expostos.`);
    }
    case 'ammo': return set(a, `data.weapons.${i}.ammo`, { cur: 12, max: 12 });
    case 'charges': return set(a, `data.items.${i}.charges`, { cur: 1, max: 1 });
    case 'usech': {
      const it = d.items[i];
      if ((+it.charges?.cur || 0) <= 0) return toast('Sem cargas', 'err');
      set(a, `data.items.${i}.charges.cur`, it.charges.cur - 1);
      return say(a, `usa ${it.name} (${it.charges.cur - 1}/${it.charges.max} cargas restantes).`);
    }
    case 'kit': {
      const D = derived(a);
      const pkg = ds.k === 'fuzil'
        ? { weapons: [weaponFrom(WEAPONS.find((x) => x.id === 'fuzil'))], items: [itemFrom(ITEMS.find((x) => x.id === 'colete-leve')), itemFrom(ITEMS.find((x) => x.id === 'carregadores'), 2)] }
        : { weapons: [weaponFrom(WEAPONS.find((x) => x.id === 'pistola'))], items: [itemFrom(ITEMS.find((x) => x.id === 'colete-leve')), itemFrom(ITEMS.find((x) => x.id === 'carregadores'), 3)] };
      set(a, 'data.weapons', [...arr('data.weapons'), ...pkg.weapons]);
      set(a, 'data.items', [...arr('data.items'), ...pkg.items]);
      void D;
      return toast('Pacote adicionado. Escolha também um kit profissional no compêndio.');
    }
    case 'hurt': {
      const n = +$(`#sdmg-${a.id}`, w.el).value || 0;
      if (n > 0) soDamage(a, n, !!ds.area);
      return;
    }
    case 'healn': {
      const n = +$(`#sdmg-${a.id}`, w.el).value || 0;
      if (n > 0) heal(a, n, 'ajuste manual');
      return;
    }
    case 'init': return rollInit(a);
    case 'tens': return addTension(a, +ds.d, +ds.d > 0 ? 'acontecimento' : 'recuperação');
    case 'pause': return addTension(a, -1, 'pausa segura de 10 min');
    case 'recover': return addTension(a, -2, 'Recuperar-se no ciclo');
    case 'rupture': {
      const desc = prompt('Ruptura resolvida: a Tensão vai a 3. Descreva a Marca que fica (deixe vazio para não registrar):', '');
      set(a, 'data.tension', Math.min(3, +d.tension || 0)); set(a, 'data.ruptura', false);
      tokConds(a, [], ['RUP']);
      if (desc && (d.marks || []).length < 2) set(a, 'data.marks', [...arr('data.marks'), { desc, gatilho: '', vinculo: '' }]);
      else if (desc) toast('Já há 2 Marcas ativas', 'err');
      return say(a, 'se recompõe da RUPTURA: Tensão volta a 3.');
    }
    case 'crittick': return critTick(a, 'fim do turno, instável');
    case 'support': return soTest(a, { skill: 'lideranca', attr: 'car', df: 12, vs: 'df', risk: 'controlado', label: 'Apoiar: reduzir Tensão de um aliado', after: 'support', patient: await askPatient('Apoiar qual aliado? (ele precisa ouvir e aceitar)', (x) => x.kind === 'agent' && x.id !== a.id && +x.data?.tension > 0) });
    case 'stab': {
      const p = await askPatient('Estabilizar quem? (vivo, em 0 PV, instável)', (x) => isSOActor(x) && +x.data?.hp?.cur <= 0);
      if (!p) return;
      const ki = (d.items || []).findIndex((it) => /kit m[ée]dico/i.test(it.name) && (+it.charges?.cur || 0) > 0);
      const kit = ki >= 0;
      if (kit) set(a, `data.items.${ki}.charges.cur`, d.items[ki].charges.cur - 1);
      return soTest(a, { skill: 'medicina', attr: 'int', vs: 'df', df: kit ? 12 : 15, risk: 'arriscado', label: `Estabilizar ${S.world.actors[p]?.name} ${kit ? '(kit, 1 ação, 1 carga)' : '(sem kit, 2 ações, DF 15)'}`, after: 'stab', patient: p });
    }
    case 'treat': {
      if ((+d.skills?.medicina || 0) < 1) return toast('Tratar exige Medicina 1+', 'err');
      const p = await askPatient('Tratar quem? (fora de ameaça; uma tentativa por paciente a cada 24 h)', (x) => isSOActor(x) && +x.data?.hp?.cur < derived(x).hpMax);
      if (!p) return;
      const ki = (d.items || []).findIndex((it) => /kit m[ée]dico/i.test(it.name) && (+it.charges?.cur || 0) > 0);
      if (ki < 0) return toast('Tratar exige 1 carga de kit médico', 'err');
      set(a, `data.items.${ki}.charges.cur`, d.items[ki].charges.cur - 1);
      const pa = S.world.actors[p];
      if (pa && canControl(pa)) set(pa, 'data.lastTreat', new Date().toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
      return soTest(a, { skill: 'medicina', attr: 'int', vs: 'df', df: 12, risk: 'controlado', label: `Tratar ${pa?.name} (15 min, 1 carga)`, after: 'treat', patient: p });
    }
    case 'night': {
      const cur = +d.hp?.cur || 0;
      if (cur <= 0 && !d.stable) return toast('Em 0 PV é preciso estar estável', 'err');
      return heal(a, Math.max(1, +d.attrs?.vig || 0), 'uma noite segura');
    }
    case 'sustain': return soTest(a, { skill: 'enganacao', attr: 'car', vs: 'df', df: 12, risk: 'arriscado', label: 'Sustentar a cobertura sob suspeita' });
    case 'integ': {
      const v = Math.max(0, (+d.cover?.integ || 0) + +ds.d);
      set(a, 'data.cover.integ', v);
      return say(a, v === 0 ? 'tem a cobertura QUEIMADA para quem recebeu a prova: mude o acesso, corrija a evidência ou assuma outra identidade.' : `perde Integridade da cobertura (${v}/3).`);
    }
    case 'reset': {
      const fs = ds.f === 'operacao' ? ['rodada', 'cena', 'operacao'] : ds.f === 'cena' ? ['rodada', 'cena'] : ['rodada'];
      return set(a, 'data.techs', (d.techs || []).map((t) => (fs.includes(t.freq) ? { ...t, used: false } : t)));
    }
    case 'buy': {
      if (ds.t === 'attr') {
        const k = $('#xpa', w.el).value, v = (+d.attrs?.[k] || 0) + 1, cost = 5 * v;
        if (v > 5) return;
        if ((+d.xp || 0) < cost) return toast(`Precisa de ${cost} XP`, 'err');
        set(a, 'data.xp', d.xp - cost); set(a, `data.attrs.${k}`, v);
        if (k === 'vig') set(a, 'data.hp.max', 10 + 2 * v);
        return say(a, `treina: ${ATTR_NAME[k]} ${v} (−${cost} XP).`);
      }
      const k = $('#xps', w.el).value, v = (+d.skills?.[k] || 0) + 1, cost = 3 * v;
      if (v > 4) return;
      if ((+d.xp || 0) < cost) return toast(`Precisa de ${cost} XP`, 'err');
      set(a, 'data.xp', d.xp - cost); set(a, `data.skills.${k}`, v);
      return say(a, `treina: ${SKILL[k].n} ${v} (−${cost} XP).`);
    }
  }
}

function techMissing(a, t) {
  const d = a.data, miss = [];
  for (const [k, lv] of Object.entries(t.req)) if ((+d.skills?.[k] || 0) < lv) miss.push(`${SKILL[k].n} ${lv}`);
  for (const c of t.pre) if (!(d.techs || []).some((x) => x.code === c)) miss.push(`${c} ${TECH[c].name}`);
  return miss;
}

function askPatient(title, filter) {
  const list = Object.values(S.world.actors).filter((x) => !x.data?._proto || true).filter(filter);
  const m = $('#modal');
  m.innerHTML = `<div class="dlg"><h3>${esc(title)}</h3><div class="plist">${list.map((x) => `<button class="pitem" data-id="${x.id}"><b>${esc(x.name)}</b><small>PV ${x.data?.hp?.cur ?? '-'}/${derived(x).hpMax} · Tensão ${x.data?.tension ?? 0}</small></button>`).join('') || '<p class="empty">Ninguém se encaixa.</p>'}</div>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button></div></div>`;
  m.classList.add('show');
  return new Promise((res) => {
    const done = (v) => { m.classList.remove('show'); m.onclick = m.onkeydown = null; res(v); };
    m.onclick = (e) => { const b = e.target.closest('button'); if (e.target === m || b?.dataset.x) done(null); else if (b?.dataset.id) done(b.dataset.id); };
    m.onkeydown = (e) => { if (e.key === 'Escape') done(null); };
  });
}

// ================================================================ compêndio
const PICK = {
  weapons: { title: 'ARMAS', items: () => WEAPONS, meta: (x) => `Dano ${x.dmg} · ${x.range ? `alcance ${x.range} m` : 'corpo a corpo'} · ${x.ammo ? `carga ${x.ammo}` : '—'} · ${x.esp} esp. · ${x.f}F`, body: (x) => x.note || '' },
  items: { title: 'EQUIPAMENTO', items: () => ITEMS, meta: (x) => `${x.esp} esp. · ${x.f}F${x.rd ? ` · RD ${x.rd}` : ''}${x.charges ? ` · ${x.charges} carga(s)` : ''}`, body: (x) => x.desc },
  techs: { title: 'TÉCNICAS', items: () => TECHNIQUES, meta: (x) => `${x.code} · ${SKILL[x.skill].n} ${x.req[x.skill]}${x.adv ? ' · AVANÇADA' : ''} · ${FREQ[x.freq]}${x.pre.length ? ' · exige ' + x.pre.join(', ') : ''}`, body: (x) => x.desc },
};
export function soPick(kind, a) {
  const K = PICK[kind];
  const all = K.items();
  const m = $('#modal');
  m.innerHTML = `<div class="dlg picker"><h3>COMPÊNDIO // ${K.title}</h3><input type="text" id="pq" placeholder="Buscar…"><div class="plist"></div>
    <div class="row end"><span class="hint grow">Shadow Ops — Guia de Playtest 0.1.0.1</span><button class="ghost" data-x="1">Fechar</button></div></div>`;
  m.classList.add('show');
  const draw = () => {
    const q = $('#pq', m).value.trim().toLowerCase();
    $('.plist', m).innerHTML = all.map((x, i) => [x, i]).filter(([x]) => !q || `${x.name} ${K.meta(x)} ${K.body(x)}`.toLowerCase().includes(q)).map(([x, i]) => {
      const miss = kind === 'techs' && a ? techMissing(a, x) : [];
      return `<button class="pitem ${miss.length ? 'miss' : ''}" data-i="${i}"><b>${esc(x.name)}</b><small>${esc(K.meta(x))}${miss.length ? ` · <em>falta: ${esc(miss.join(', '))}</em>` : ''}</small><span>${esc(K.body(x))}</span></button>`;
    }).join('') || '<p class="empty">Nada encontrado.</p>';
  };
  draw();
  $('#pq', m).oninput = draw;
  $('#pq', m).focus();
  return new Promise((res) => {
    const done = (v) => { m.classList.remove('show'); m.onclick = m.onkeydown = null; res(v); };
    m.onclick = (e) => { const b = e.target.closest('button'); if (e.target === m || b?.dataset.x) done(null); else if (b?.dataset.i) done(all[+b.dataset.i]); };
    m.onkeydown = (e) => { if (e.key === 'Escape') done(null); };
  });
}

// ============================================================== leitor de PDF
let pdfWin = null;
/** Abre o PDF numa janela flutuante, redimensionável, na página pedida. */
export function openPdf(page = 1, url = PDF_GUIDE, title = 'SHADOW OPS // GUIA DE PLAYTEST') {
  const src = `${url}#page=${page}&view=FitH`;
  if (pdfWin && document.body.contains(pdfWin)) {
    const fr = $('iframe', pdfWin);
    $('.ttl', pdfWin).textContent = title;
    fr.src = 'about:blank';
    setTimeout(() => (fr.src = src), 30);
    pdfWin.style.zIndex = topZ();
    return;
  }
  const el = document.createElement('div');
  el.className = 'win pdfwin';
  el.innerHTML = `<header><span class="ttl">${esc(title)}</span><button data-pg="-1" title="Página anterior">‹</button><button data-pg="1" title="Próxima página">›</button><a href="${url}" target="_blank" title="Abrir em outra janela">⧉</a><button class="x" data-x="1">✕</button></header><iframe src="${src}" title="PDF"></iframe>`;
  el.style.left = Math.max(10, innerWidth - 340 - 700) + 'px';
  el.style.top = '50px';
  el.style.zIndex = topZ();
  el.dataset.page = page;
  $('#windows').append(el);
  pdfWin = el;
  el.addEventListener('pointerdown', () => (el.style.zIndex = topZ()));
  const hd = $('header', el);
  hd.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,a')) return;
    const r = el.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top;
    hd.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    const mv = (ev) => { el.style.left = clamp(ev.clientX - ox, -r.width + 80, innerWidth - 60) + 'px'; el.style.top = clamp(ev.clientY - oy, 0, innerHeight - 40) + 'px'; };
    const up = () => { el.classList.remove('dragging'); hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); };
    hd.addEventListener('pointermove', mv);
    hd.addEventListener('pointerup', up);
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.x) { el.remove(); pdfWin = null; return; }
    if (b.dataset.pg) {
      const p = clamp((+el.dataset.page || 1) + +b.dataset.pg, 1, url === PDF_GUIDE ? 19 : url === PDF_SHEET ? 1 : 999);
      el.dataset.page = p;
      openPdf(p, url, title);
    }
  });
}

function initCompendium() {
  const el = $('#tab-comp');
  let q = '';
  const open = new Set(['livro']);
  const sec = (k, title, inner) => `<div class="cpsec ${open.has(k) || q ? 'open' : ''}"><h4 data-sec="${k}">${title}</h4><div class="cpbody">${inner}</div></div>`;
  const match = (...s) => !q || s.join(' ').toLowerCase().includes(q);
  const draw = () => {
    if (!isSO()) return;
    const techs = TECHNIQUES.filter((t) => match(t.code, t.name, t.desc, SKILL[t.skill].n));
    el.innerHTML = `<input type="text" id="cpq" placeholder="Buscar no compêndio…" value="${esc(q)}">
      ${sec('livro', '📖 GUIA DE PLAYTEST (PDF)', `<div class="row wrap"><button class="primary" data-pdf="1">Abrir o guia</button><button data-sheetpdf="1">Ficha preenchível (PDF)</button></div>
        <div class="chapters">${CHAPTERS.filter(([, n]) => match(n)).map(([p, n]) => `<button data-pdf="${p}"><small>p. ${String(p).padStart(2, '0')}</small>${esc(n)}</button>`).join('')}</div>`)}
      ${sec('ref', 'REFERÊNCIA DE MESA', QUICKREF.filter((r) => match(r[0], r[1])).map(([k, v, p]) => `<div class="qref"><b>${esc(k)}</b><span>${esc(v)}</span><button data-pdf="${p}" title="Abrir a página no PDF">p.${p}</button></div>`).join(''))}
      ${sec('agentes', 'AGENTES PRONTOS', PREGENS.filter((p) => match(p.name, p.role)).map((p, i) => `<div class="cpitem"><b>${esc(p.name)}</b><small>${esc(p.role)} · ${ATTRS.map(([k, n]) => `${n} ${p.attrs[k]}`).join(' · ')}</small>
        <span>${Object.entries(p.skills).map(([k, v]) => `${SKILL[k].n} ${v}`).join('; ')}. Técnica: ${p.techs.map((c) => TECH[c].name).join(', ')}. Agenda: ${esc(p.agenda)}</span><button data-pregen="${i}">Criar ficha</button></div>`).join(''))}
      ${sec('armas', 'ARMAS', WEAPONS.filter((x) => match(x.name, x.dmg)).map((x) => `<div class="cpitem"><b>${esc(x.name)}</b><small>${esc(PICK.weapons.meta(x))}</small>${x.note ? `<span>${esc(x.note)}</span>` : ''}</div>`).join(''))}
      ${sec('itens', 'EQUIPAMENTO', ITEMS.filter((x) => match(x.name, x.desc)).map((x) => `<div class="cpitem"><b>${esc(x.name)}</b><small>${esc(PICK.items.meta(x))}</small><span>${esc(x.desc)}</span></div>`).join(''))}
      ${sec('tec', `TÉCNICAS (${techs.length})`, techs.map((x) => `<div class="cpitem"><b><code>${x.code}</code> ${esc(x.name)}</b><small>${esc(PICK.techs.meta(x))}</small><span>${esc(x.desc)}</span></div>`).join(''))}
      ${sec('conds', 'CONDIÇÕES NO TOKEN', SO_CONDS.filter((c) => match(c[1], c[2])).map(([c, n, x]) => `<div class="cpitem"><b><code>${c}</code> ${esc(n)}</b><span>${esc(x)}</span></div>`).join(''))}`;
  };
  el.oninput = (e) => {
    if (e.target.id !== 'cpq') return;
    q = e.target.value.trim().toLowerCase();
    draw();
    const i = $('#cpq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  };
  el.onclick = async (e) => {
    const h = e.target.closest('[data-sec]');
    if (h) { open.has(h.dataset.sec) ? open.delete(h.dataset.sec) : open.add(h.dataset.sec); return draw(); }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pdf) return openPdf(+b.dataset.pdf);
    if (b.dataset.sheetpdf) return openPdf(1, PDF_SHEET, 'SHADOW OPS // FICHA DE AGENTE');
    if (b.dataset.pregen) {
      const p = PREGENS[+b.dataset.pregen];
      const id = await createActor({ kind: 'agent', name: p.name, data: pregenData(p) });
      openSheet(id);
    }
  };
  for (const ev of ['reset']) on(ev, draw);
  on('compOpen', (k) => { open.add(k); draw(); });
}

// ============================================================ operação
const ALERT = [[0, 'ROTINA', 'Procedimentos normais e janelas previsíveis.'], [2, 'SUSPEITA', 'Conferências, perguntas e verificação.'], [4, 'BUSCA', 'Rotas fecham, equipes se movem e preparam apoio.'], [6, 'LOCKDOWN', 'Saídas controladas; reforços no prazo anunciado.']];
const alertState = (v) => [...ALERT].reverse().find(([n]) => v >= n);
const OPS0 = () => ({ alerts: [{ id: 'a1', name: 'Segurança local', v: 0 }], traces: [], chase: { active: false, v: 3, fug: '', per: '' }, cell: { name: '', f: 8, i: 2, divida: 0, calor: 0, pp: 0, ppmax: 3, relacao: 1, base: '', ativos: '' }, notes: '' });
const ops = () => ({ ...OPS0(), ...(S.world.ops || {}) });

function track(n, v, cls, data) {
  let h = '';
  for (let i = 1; i <= n; i++) h += `<button ${data}="${i}" class="${i <= v ? 'on' : ''}" ${isGM() ? '' : 'disabled'}></button>`;
  return `<div class="sotrack ${cls}">${h}</div>`;
}
function initOps() {
  const el = $('#tab-ops');
  const draw = () => {
    if (!isSO()) return;
    const o = ops(), gm = isGM(), c = o.cell || {};
    const stepper = (path, v, min, max, label) => `<div class="opstat"><span>${label}</span>${gm ? `<button data-step="${path}" data-d="-1" data-min="${min}" data-max="${max}">−</button>` : ''}<b>${v}</b>${gm ? `<button data-step="${path}" data-d="1" data-min="${min}" data-max="${max}">+</button>` : ''}</div>`;
    el.innerHTML = `<h4>ALERTA <small>cada rede local de segurança, 0 a 6</small>${gm ? '<button data-add="alerts">+ rede</button>' : ''}</h4>
      ${(o.alerts || []).map((x, i) => { const st = alertState(+x.v || 0); return `<div class="opcard alert a${st[0]}"><div class="row">${gm ? `<input type="text" data-name="alerts.${i}" value="${esc(x.name)}" class="grow">` : `<b class="grow">${esc(x.name)}</b>`}${gm ? `<button class="x" data-rm="alerts.${i}">✕</button>` : ''}</div>
        ${track(6, +x.v || 0, 'alert', `data-set="alerts.${i}.v" data-v`)}<div class="ast"><b>${st[1]}</b><small>${st[2]}</small></div>
        ${gm ? `<div class="row wrap"><button data-inc="alerts.${i}.v" data-d="1" data-max="6">+1 ruído / arriscado</button><button data-inc="alerts.${i}.v" data-d="2" data-max="6">+2 corpo, disparos / desesperado</button><button data-inc="alerts.${i}.v" data-d="-1" data-max="6">−1 contramedida</button></div>` : ''}</div>`; }).join('') || '<p class="empty">—</p>'}
      <p class="hint">Aplique só o maior avanço do mesmo fato. Identificação inequívoca comunicada à rede leva a 6. Contramedida real: 10 min ou mais e teste pertinente reduz 1.</p>
      <h4>RASTREIO DIGITAL <small>segurança ativa, 0 a 4</small>${gm ? '<button data-add="traces">+ sistema</button>' : ''}</h4>
      ${(o.traces || []).map((x, i) => `<div class="opcard"><div class="row">${gm ? `<input type="text" data-name="traces.${i}" value="${esc(x.name)}" class="grow">` : `<b class="grow">${esc(x.name)}</b>`}${gm ? `<button class="x" data-rm="traces.${i}">✕</button>` : ''}</div>
        ${track(4, +x.v || 0, 'trace', `data-set="traces.${i}.v" data-v`)}${+x.v >= 4 ? '<div class="ast"><b>DETECTADO</b><small>A defesa corta o acesso e responde.</small></div>' : '<small class="hint">+1 por custo que deixe vestígio · +2 por falha que gere rastreio.</small>'}</div>`).join('') || '<p class="empty">— nenhuma intrusão em andamento —</p>'}
      <h4>PERSEGUIÇÃO <small>Disputa de Distância</small>${gm ? `<button data-chase="1">${o.chase?.active ? 'Encerrar' : 'Iniciar'}</button>` : ''}</h4>
      ${o.chase?.active ? `<div class="opcard"><div class="row">${gm ? `<input type="text" data-name="chase.fug" value="${esc(o.chase.fug || '')}" placeholder="Fugitivo" class="grow"><input type="text" data-name="chase.per" value="${esc(o.chase.per || '')}" placeholder="Perseguidor" class="grow">` : `<b class="grow">${esc(o.chase.fug || 'Fugitivo')}</b><b>${esc(o.chase.per || 'Perseguidor')}</b>`}</div>
        <div class="chase">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<button data-set="chase.v" data-v="${n}" class="${+o.chase.v === n ? 'on' : ''} ${n === 0 ? 'end0' : n === 6 ? 'end6' : ''}" ${gm ? '' : 'disabled'}>${n}</button>`).join('')}</div>
        <div class="row"><small class="grow">0 ALCANÇA</small><small>INÍCIO 3</small><small class="grow" style="text-align:right">6 ESCAPA</small></div>
        ${+o.chase.v <= 0 ? '<div class="ast"><b>ALCANÇADO</b></div>' : +o.chase.v >= 6 ? '<div class="ast"><b>ROMPEU CONTATO</b></div>' : ''}
        <p class="hint">Um líder por lado faz o teste de avanço (DES + Pilotagem ou Atletismo). Fugitivo vence: +1; perseguidor: −1; margem 4+: move 2. Empate mantém.</p></div>` : ''}
      <h4>CÉLULA</h4><div class="opcard">${gm ? `<input type="text" data-name="cell.name" value="${esc(c.name || '')}" placeholder="Nome da célula">` : `<b>${esc(c.name || 'Célula')}</b>`}
        <div class="opgrid">${stepper('cell.f', +c.f || 0, 0, 99, 'FUNDOS (F)')}${stepper('cell.i', +c.i || 0, 0, 6, 'INFLUÊNCIA (I)')}${stepper('cell.divida', +c.divida || 0, 0, 6, 'DÍVIDA')}${stepper('cell.calor', +c.calor || 0, 0, 6, 'CALOR')}${stepper('cell.pp', +c.pp || 0, 0, +c.ppmax || 3, `PREPARAÇÃO (PP) / ${+c.ppmax || 3}`)}${stepper('cell.relacao', +c.relacao || 0, -2, 2, 'RELAÇÃO COM O PATRONO')}</div>
        ${gm ? `<label class="fld"><span>BASE E MÓDULOS</span><input type="text" data-name="cell.base" value="${esc(c.base || '')}" placeholder="Fixa: Segurança 1, Enfermaria 1, Comunicações 1"></label>
          <label class="fld"><span>ATIVOS (máx. 4)</span><textarea data-name="cell.ativos" rows="2" placeholder="Nome · nível · vínculo · função · limite">${esc(c.ativos || '')}</textarea></label>
          <div class="row wrap"><button data-cmd="newop" title="Descarta PP que sobrou e libera técnicas 1/operação de todos os agentes">Nova operação</button><button data-cmd="newscene" title="Libera técnicas 1/cena e 1/rodada">Nova cena</button></div>`
        : `<p class="hint">${esc(c.base || '')}</p><p class="hint" style="white-space:pre-wrap">${esc(c.ativos || '')}</p>`}
        <p class="hint">Recursos iniciais: 8F · 2I · Dívida 0 · Calor 0 · Relação +1. PP: 1 dá uma fonte de vantagem; 2 revelam item plausível ou acionam Plano B. Sobras são descartadas no fim da operação.</p></div>
      <h4>NOTAS DA OPERAÇÃO</h4>${gm ? `<textarea data-name="notes" rows="4" placeholder="Objetivo verificável, limite, o que a célula já sabe…">${esc(o.notes || '')}</textarea>` : `<div class="jread">${esc(o.notes || '—')}</div>`}`;
  };
  const upd = (fn) => { const o = structuredClone(ops()); fn(o); setOps(o); };
  const setp = (o, path, v) => { const ps = path.split('.'); let x = o; for (let i = 0; i < ps.length - 1; i++) x = x[ps[i]] ||= {}; x[ps.at(-1)] = v; };
  const getp = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
  el.onclick = (e) => {
    if (!isGM()) return;
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.add) return upd((o) => { (o[d.add] ||= []).push({ id: Math.random().toString(36).slice(2, 8), name: d.add === 'alerts' ? 'Nova rede' : 'Sistema', v: 0 }); });
    if (d.rm) return upd((o) => { const [k, i] = d.rm.split('.'); o[k].splice(+i, 1); });
    if (d.set) return upd((o) => { const cur = +getp(o, d.set) || 0; const v = +d.v; setp(o, d.set, d.set === 'chase.v' ? v : cur === v ? v - 1 : v); });
    if (d.inc) return upd((o) => setp(o, d.inc, clamp((+getp(o, d.inc) || 0) + +d.d, 0, +d.max)));
    if (d.step) return upd((o) => setp(o, d.step, clamp((+getp(o, d.step) || 0) + +d.d, +d.min, +d.max)));
    if (d.chase) return upd((o) => { o.chase = o.chase?.active ? { ...o.chase, active: false } : { active: true, v: 3, fug: '', per: '' }; });
    if (d.cmd === 'newop') {
      if (!confirm('Nova operação: zera a Preparação (PP), o Rastreio e o Alerta, e libera técnicas 1/operação de todos os agentes?')) return;
      upd((o) => { o.cell.pp = 0; o.traces = []; (o.alerts || []).forEach((x) => (x.v = 0)); o.chase = { active: false, v: 3 }; });
      return resetAll(['rodada', 'cena', 'operacao']);
    }
    if (d.cmd === 'newscene') return resetAll(['rodada', 'cena']);
  };
  el.onchange = (e) => {
    const n = e.target.dataset.name;
    if (n && isGM()) upd((o) => setp(o, n, e.target.value));
  };
  for (const ev of ['ops', 'reset']) on(ev, () => { if (!el.contains(document.activeElement) || document.activeElement.tagName === 'BUTTON') draw(); });
}
function resetAll(fs) {
  for (const a of Object.values(S.world.actors)) {
    if (a.kind !== 'agent' || !(a.data?.techs || []).some((t) => t.used && fs.includes(t.freq))) continue;
    set(a, 'data.techs', a.data.techs.map((t) => (fs.includes(t.freq) ? { ...t, used: false } : t)));
  }
  toast('Técnicas liberadas');
}

// ============================================================ iniciativa
export function rollInit(a, cid) {
  const D = derived(a);
  const c = cid || S.world.combat.list.find((x) => S.world.scenes[x.scene]?.tokens[x.token]?.actor === a.id)?.id || '';
  roll(a, { label: 'Iniciativa', expr: `1d12+${D.init}`, meta: { init: { cid: c, mod: D.init } } });
}

/** Painel de combate do Shadow Ops: iniciativa d12 + PER, ordem, turno atual, 2 ações e 1 reação. */
export function soCombatHTML() {
  const cb = S.world.combat;
  const rows = cb.list.map((c) => {
    const t = S.world.scenes[c.scene]?.tokens[c.token];
    const a = t && S.world.actors[t.actor];
    return { c, t, a };
  }).filter((r) => r.t).sort((x, y) => (y.c.init ?? -99) - (x.c.init ?? -99) || (derived(y.a).init - derived(x.a).init));
  const cur = rows[cb.turn ?? 0];
  return `<div class="cbhead"><div class="round">${cb.active ? `RODADA <b>${cb.round}</b>${cur ? ` · vez de <b>${esc(cur.a?.name || cur.t.name)}</b>` : ''}` : 'SEM CONFRONTO'}</div>
    ${isGM() ? `<div class="row wrap"><button data-so="rollall" ${cb.active ? '' : 'disabled'}>🎲 Rolar iniciativas</button><button data-so="next" ${cb.active ? '' : 'disabled'} class="primary">Próximo turno ▸</button><button data-cmd="all">+ Todos da cena</button><button data-cmd="end" class="danger" ${cb.active ? '' : 'disabled'}>Encerrar</button></div>` : ''}</div>
    ${cb.active ? rows.map(({ c, t, a }, i) => {
      const ctl = isGM() || canControl(a);
      const D = a ? derived(a) : null;
      const acts = t.acts || [];
      return `<div class="cbt so ${i === (cb.turn ?? 0) ? 'turn' : ''} ${c.acted ? 'acted' : ''}" data-token="${t.id}"><i style="background:${esc(t.color)}"></i>
        ${isGM() ? `<input type="number" class="ini" data-ini="${c.id}" value="${c.init ?? ''}" placeholder="—">` : `<b class="ini">${c.init ?? '—'}</b>`}
        <span>${esc(a?.name || t.name)}${a && (isGM() || a.owner) ? `<small>PV ${a.data?.hp?.cur ?? '-'}/${D.hpMax}${a.kind === 'agent' ? ` · T ${a.data?.tension || 0}` : ''}</small>` : ''}</span>
        <em class="acts">${['a1', 'a2'].map((k) => `<b class="${acts.includes(k) ? 'u' : ''}">◆</b>`).join('')}<b class="r ${acts.includes('re') ? 'u' : ''}" title="Reação">R</b></em>
        ${a && ctl ? `<button data-soini="${c.id}" title="Rolar iniciativa (d12 + ${D.init})">🎲</button>` : ''}${isGM() ? `<button class="x" data-rm="${c.id}">✕</button>` : ''}</div>`;
    }).join('') || '<p class="empty">—</p>' : '<p class="hint">O Mestre adiciona tokens ao confronto (selecione um token e “+ Combate”, ou “+ Todos da cena”).</p>'}
    <p class="hint">Agentes: 1d12 + PER; figurantes usam a iniciativa impressa. Maior total primeiro. Cada um tem duas ações por turno e uma reação por rodada. Não há ataque de oportunidade automático.</p>`;
}
export function soCombatClick(e) {
  const b = e.target.closest('button');
  if (!b) return false;
  const cb = structuredClone(S.world.combat);
  const rowsSorted = () => cb.list.filter((c) => S.world.scenes[c.scene]?.tokens[c.token]).sort((x, y) => (y.init ?? -99) - (x.init ?? -99));
  if (b.dataset.soini) {
    const c = cb.list.find((x) => x.id === b.dataset.soini);
    const a = S.world.actors[S.world.scenes[c.scene]?.tokens[c.token]?.actor];
    if (a) rollInit(a, c.id);
    return true;
  }
  if (b.dataset.so === 'rollall') {
    const toRoll = [];
    for (const c of cb.list) {
      const a = S.world.actors[S.world.scenes[c.scene]?.tokens[c.token]?.actor];
      if (!a) continue;
      if (a.kind === 'fig') c.init = derived(a).init; // iniciativa impressa
      else toRoll.push([a, c.id]);
    }
    cb.turn = 0;
    // grava antes de rolar: as iniciativas que chegarem partem deste estado
    S.world.combat = cb;
    send('combat.set', { combat: cb });
    for (const [a, id] of toRoll) rollInit(a, id);
    return true;
  }
  if (b.dataset.so === 'next') {
    const rows = rowsSorted();
    const cur = rows[cb.turn ?? 0];
    if (cur) cur.acted = true;
    let turn = (cb.turn ?? 0) + 1;
    if (turn >= rows.length) {
      turn = 0; cb.round++;
      cb.list.forEach((c) => {
        c.acted = false;
        const tk = S.world.scenes[c.scene]?.tokens[c.token];
        if (tk?.acts?.length || tk?.conds?.some((x) => x === 'COR' || x === 'SUP')) send('token.update', { scene: c.scene, id: c.token, patch: { acts: [], conds: (tk.conds || []).filter((x) => x !== 'COR') } });
      });
    }
    cb.turn = turn;
    // novo turno: libera as duas ações de quem vai agir; reação volta no início da rodada
    const nx = rows[turn];
    const tk = nx && S.world.scenes[nx.scene]?.tokens[nx.token];
    if (tk) send('token.update', { scene: nx.scene, id: nx.token, patch: { acts: (tk.acts || []).filter((x) => x === 're' && turn !== 0) } });
    const na = tk && S.world.actors[tk.actor];
    if (na && na.kind === 'agent' && +na.data?.hp?.cur <= 0 && !na.data?.stable) toast(`${na.name} está em 0 PV e instável: ao fim do turno dele, marque 1 de Crítico.`);
    send('combat.set', { combat: cb });
    return true;
  }
  return false;
}
export function soCombatChange(e) {
  const id = e.target.dataset.ini;
  if (!id || !isGM()) return;
  const cb = structuredClone(S.world.combat);
  const c = cb.list.find((x) => x.id === id);
  if (c) { c.init = e.target.value === '' ? null : +e.target.value; send('combat.set', { combat: cb }); }
}

// ================================================================== HUD
const SO_ACTS = [['a1', 'AÇÃO', 'Primeira ação do turno'], ['a2', 'AÇÃO', 'Segunda ação do turno'], ['re', 'REAÇÃO', 'Reação: +2 de Defesa contra um ataque percebido (uma por rodada)']];
export function soHudHTML(t, a) {
  const ctl = isGM() || canControl(a);
  const d = a?.data;
  const D = a ? derived(a) : null;
  const showStats = d && (isGM() || a.owner);
  const mv = a ? soMoveCells(a, t) : 4;
  return `<div class="hname" style="border-color:${esc(t.color)}">${esc(a?.name || t.name)}${a ? ` <small>${a.kind === 'fig' ? 'FIGURANTE' : 'AGENTE'}</small>` : ''}</div>
    ${showStats ? `<div class="hbars"><div class="hb hp"><span>PV</span>${ctl ? '<button data-soadj="-1">−</button>' : ''}<b>${d.hp?.cur ?? 0}/${D.hpMax}</b>${ctl ? '<button data-soadj="1">+</button>' : ''}</div>
      ${a.kind === 'agent' ? `<div class="hb tens"><span>TENSÃO</span>${ctl ? '<button data-sotens="-1">−</button>' : ''}<b>${d.tension || 0}/6</b>${ctl ? '<button data-sotens="1">+</button>' : ''}</div>${+d.hp?.cur <= 0 ? `<span class="hstat warnc">CRÍTICO ${d.crit || 0}/3${d.stable ? ' · estável' : ''}</span>` : ''}` : ''}
      <span class="hstat">DEF ${D.def + coverOf(t)} · RD ${D.rd} · RES ${D.res} · VIG ${D.vig} · MOV ${mv * M_PER_CELL} m</span></div>` : ''}
    <div class="hconds">${SO_CONDS.map(([c, n, x]) => `<button data-cond="${c}" title="${esc(n + ': ' + x)}" class="${t.conds?.includes(c) ? 'on' : ''}" ${ctl ? '' : 'disabled'}>${c}</button>`).join('')}</div>
    ${a ? `<div class="hacts">${SO_ACTS.map(([c, n, tip]) => `<button data-actn="${c}" title="${tip}" class="${t.acts?.includes(c) ? 'on' : ''}" ${ctl ? '' : 'disabled'}>${n}</button>`).join('')}${ctl ? '<button data-actn="reset" class="ghost" title="Novo turno: libera as ações">↺</button>' : ''}</div>` : ''}
    ${ctl && a && (d.weapons || []).length ? `<div class="hweps">${d.weapons.map((w, i) => `<span class="hwep"><button data-soatk="${i}">⚔ ${esc(w.name || 'arma')}${w.ammo?.max ? ` <small>${w.ammo.cur}/${w.ammo.max}</small>` : ''}</button><button data-sodmg="${i}" title="Rolar dano (Shift: +2 excepcional)">${esc(w.dmg || 'dano')}</button></span>`).join('')}</div>` : ''}
    <div class="hbtns">${a ? '<button data-cmd="sheet">Ficha</button>' : ''}
      ${ctl && a ? '<button data-sotest="1" title="Teste de perícia">🎲 Teste</button><button data-soaim="1" title="Mirar: uma ação; vantagem no próximo disparo">Mirar</button>' : ''}
      <button data-cmd="target" class="${V.target === t.id ? 'on' : ''}" title="Mirar neste token (tecla T ou clique direito). Ataques comparam com a Defesa dele.">🎯 ${V.target === t.id ? 'Alvo' : 'Alvo'}</button>
      ${isGM() ? `<select data-cmd="size" title="Tamanho">${[0.5, 1, 2, 3].map((s) => `<option value="${s}" ${+t.size === s ? 'selected' : ''}>${s === 0.5 ? '½' : s} quadrado</option>`).join('')}</select>
        <input type="color" data-cmd="color" value="${/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#4aa3ff'}" title="Cor do token">
        <button data-cmd="hide">${t.hidden ? 'Revelar' : 'Ocultar'}</button><button data-cmd="combat">+ Combate</button>` : ''}
      ${ctl ? '<button data-cmd="del" class="danger">Remover</button>' : ''}</div>`;
}
/** Cliques próprios do HUD do Shadow Ops. Devolve true se tratou. */
export function soHudClick(e, t, a) {
  const b = e.target.closest('button');
  if (!b || !a) return false;
  const d = b.dataset;
  if (d.soadj) { set(a, 'data.hp.cur', clamp((+a.data.hp?.cur || 0) + +d.soadj, 0, derived(a).hpMax)); return true; }
  if (d.sotens) { addTension(a, +d.sotens, 'ajuste'); return true; }
  if (d.soatk !== undefined) { soAct({ el: document }, a, { dataset: { act: 'atk', i: d.soatk } }); return true; }
  if (d.sodmg !== undefined) { soAct({ el: document }, a, { dataset: { act: 'dmg', i: d.sodmg, ...(e.shiftKey ? { exc: '1' } : {}) } }); return true; }
  if (d.sotest) { soTest(a, { skill: '', label: 'Teste' }); return true; }
  if (d.soaim) {
    const cs = new Set(t.conds || []);
    cs.add('MIR');
    const as = new Set(t.acts || []);
    as.add(as.has('a1') ? 'a2' : 'a1');
    send('token.update', { scene: viewSceneId(), id: t.id, patch: { conds: [...cs], acts: [...as] } });
    say(a, 'MIRA: uma fonte de vantagem no próximo disparo até o fim do turno seguinte.');
    return true;
  }
  return false;
}

// ============================================================ chat
/** Bloco extra das mensagens de rolagem do Shadow Ops. '' se não for do sistema. */
export function soMsgExtra(m) {
  const r = m.roll, so = m.meta?.so;
  let h = '';
  if (so) {
    if (so.vs === 'opp' || so.target == null) h = `<div class="tbl"><b>OPOSIÇÃO DIRETA — total ${r.total}</b>Ambos rolam: vence o maior total. Empate favorece quem defende; diferença de 4+ dá benefício.</div>`;
    else if (so.vs === 'def') {
      const mg = r.total - so.target;
      h = `<div class="tbl ${mg >= 0 ? 'crit' : 'miss'}"><b>${mg >= 4 ? 'ACERTO EXCEPCIONAL' : mg >= 0 ? 'ACERTOU' : 'ERROU'}${so.tname ? ' — ' + esc(so.tname) : ''}</b>${isGM() ? `Defesa ${so.target} · margem ${mg >= 0 ? '+' : ''}${mg}. ` : ''}${mg >= 4 ? 'Escolha +2 de dano ou posição favorável concreta.' : mg >= 0 ? 'Role o dano.' : ''}</div>`;
    } else {
      const mg = r.total - so.target, oc = outcome(mg);
      const vsName = { df: 'DF', res: 'Resistência', vig: 'Vigilância' }[so.vs] || 'DF';
      h = `<div class="tbl so-${oc.k}"><b>${oc.n}</b>${vsName} ${so.target}${so.tname ? ` (${esc(so.tname)})` : ''} · margem ${mg >= 0 ? '+' : ''}${mg}. ${oc.d}${so.risk ? ` <em>Risco ${esc(so.risk)}.</em>` : ''}</div>`;
      const mine = m.user === S.me.id || isGM();
      const pa = S.world.actors[so.patient];
      if (mine && pa && so.after === 'stab' && oc.k !== 'fal') h += `<div class="tbl"><button data-soapply="stab" data-m="${m.id}">${oc.k === 'cus' ? 'Aceitar o custo e e' : 'E'}stabilizar ${esc(pa.name)}</button></div>`;
      if (mine && pa && so.after === 'treat' && oc.k !== 'fal') h += `<div class="tbl"><button data-soapply="treat" data-m="${m.id}">Rolar cura de ${esc(pa.name)} (${oc.k === 'exc' ? '1d6 + Medicina + 2' : oc.k === 'ple' ? '1d6 + Medicina' : '1d6, custo aceito'})</button></div>`;
      if (mine && pa && so.after === 'support' && oc.k !== 'fal') h += `<div class="tbl"><button data-soapply="support" data-m="${m.id}">Reduzir Tensão de ${esc(pa.name)}${oc.k === 'cus' ? ' (com custo: você recebe 1 Tensão)' : ''}</button></div>`;
    }
  } else if (m.meta?.dmg?.so) {
    const k = m.meta.dmg;
    h = `<div class="tbl dmgto"><b>ALVO — ${esc(k.target)}</b>${isGM() ? `<button data-soapply="dmg" data-m="${m.id}">Aplicar ${r.total} − RD</button>${k.area ? '' : `<button data-soapply="dmg" data-area="1" data-m="${m.id}" title="Área: mínimo 0 depois da RD">Área</button>`}` : ''}</div>`;
  } else if (m.meta?.heal) {
    const pa = S.world.actors[m.meta.heal.actor];
    h = pa ? `<div class="tbl crit"><b>CURA — ${esc(pa.name)}</b>${isGM() || canControl(pa) ? `<button data-soapply="heal" data-m="${m.id}">Aplicar +${r.total} PV</button>` : ''}</div>` : '';
  } else if (m.meta?.init) h = `<div class="tbl"><b>INICIATIVA ${r.total}</b></div>`;
  return h;
}

/** Botões das mensagens do Shadow Ops. */
export function soChatClick(e) {
  const b = e.target.closest('[data-soapply]');
  if (!b) return false;
  const m = S.world.chat.find((x) => x.id === b.dataset.m);
  if (!m) return true;
  const so = m.meta?.so, k = b.dataset.soapply;
  const done = () => b.parentElement.querySelectorAll('button').forEach((x) => (x.disabled = true));
  if (k === 'dmg') {
    const tk = S.world.scenes[m.meta.dmg.scene]?.tokens[m.meta.dmg.to];
    const a = tk && S.world.actors[tk.actor];
    if (!a) return toast('O alvo não está mais no mapa', 'err'), true;
    soDamage(a, m.roll.total, !!b.dataset.area || !!m.meta.dmg.area);
    done();
    return true;
  }
  if (k === 'heal') {
    const pa = S.world.actors[m.meta.heal.actor];
    if (pa) heal(pa, m.roll.total, 'tratamento');
    done();
    return true;
  }
  const pa = S.world.actors[so?.patient];
  if (!pa) return true;
  const healer = Object.values(S.world.actors).find((x) => x.name === m.actor && isSOActor(x));
  const oc = outcome(m.roll.total - so.target);
  if (k === 'stab') {
    if (!canControl(pa) && !isGM()) return toast('Peça ao dono da ficha ou ao Mestre', 'err'), true;
    set(pa, 'data.stable', true);
    say(pa, 'está ESTÁVEL: o Crítico deixa de avançar (não cura nem apaga segmentos).');
  } else if (k === 'treat') {
    const med = +healer?.data?.skills?.medicina || 0;
    const expr = oc.k === 'exc' ? `1d6+${med}+2` : oc.k === 'ple' ? `1d6+${med}` : '1d6';
    roll(healer || { name: m.actor }, { label: `Cura: tratamento de ${pa.name}`, expr, meta: { heal: { actor: pa.id } } });
  } else if (k === 'support') {
    if (!canControl(pa) && !isGM()) return toast('Peça ao dono da ficha ou ao Mestre', 'err'), true;
    const voz = (healer?.data?.techs || []).some((t) => t.code === 'LID-01');
    addTension(pa, voz ? -2 : -1, `apoio de ${m.actor}${voz ? ' (Voz de Apoio)' : ''}`);
    if (oc.k === 'cus' && healer && canControl(healer)) addTension(healer, 1, 'custo do apoio');
  }
  done();
  return true;
}

// ============================================================== inicialização
export function initShadowOps() {
  initCompendium();
  initOps();
  const apply = () => {
    document.body.classList.toggle('sys-so', isSO());
    if (S.world?.system !== 'cyberpunk') document.title = isSO() ? 'Shadow Ops // Omni VTT' : 'Omni VTT';
  };
  on('reset', apply);
  // quem rolou a iniciativa grava no confronto (o servidor confere se é o Mestre ou o dono do token)
  on('chat', (m) => {
    const ini = m.meta?.init;
    if (!isSO() || !ini?.cid || !m.roll || m.user !== S.me?.id) return;
    if (S.world.combat.list.some((x) => x.id === ini.cid)) send('combat.init', { id: ini.cid, init: m.roll.total });
  });
  on('ops', () => emit('draw'));
}

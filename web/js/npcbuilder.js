// Criador de mechs inimigos: classe + tier + templates + características opcionais (dados dos LCPs de NPC).
import { S, send } from './net.js';
import { $, esc, clamp, toast } from './util.js';
import { defaults } from './sheets.js';
import { getComp } from './compendium.js';

const ROLES = { striker: 'Striker', artillery: 'Artillery', controller: 'Controller', defender: 'Defender', support: 'Support', biological: 'Biológico' };

/** Resolve textos escalados por tier, como "{3/4/6}". */
export const tierText = (s, tier) => String(s ?? '').replace(/\{([^{}]+)\}/g, (m, g) => { const p = g.split('/'); return p.length > 1 ? (p[tier - 1] ?? p[p.length - 1]).trim() : m; });
const pickT = (v, tier) => (Array.isArray(v) ? v[tier - 1] ?? v[v.length - 1] : v);
const numT = (v, tier) => {
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return +pickT(v, tier) || 0;
  const p = String(v).split('/');
  return parseInt(String(p[tier - 1] ?? p[0]).replace('+', ''), 10) || 0;
};
const tagStr = (f, tier) => f.tags.map(([n, v]) => n.replace('{VAL}', tierText(v, tier)).trim()).join(', ');

/** Monta os dados da ficha de um NPC. */
export function buildNpc(c, cls, tier, tplIds, optIds) {
  const F = c.npc.features;
  const tpls = c.npc.templates.filter((t) => tplIds.includes(t.id));
  const ids = [...new Set([...cls.base, ...tpls.flatMap((t) => t.base), ...optIds])];
  const feats = ids.map((id) => F[id]).filter(Boolean);
  const st = cls.stats;
  const g = (k, d = 0) => (st[k] === undefined ? d : +pickT(st[k], tier) || 0);
  const size = [].concat(pickT(st.size, tier) ?? 1)[0] || 1;
  const s = {
    hp: g('hp', 10), armor: g('armor'), evasion: g('evade', 8), edef: g('edef', 8), heat: g('heatcap', 6), speed: g('speed', 4),
    sensors: g('sensor', 10), save: g('save', 10), structure: g('structure', 1) || 1, stress: g('stress', 1) || 1, activations: g('activations', 1) || 1, size,
  };
  const keyMap = { evade: 'evasion', sizes: null };
  for (const f of feats) for (const [k, v] of Object.entries(f.override || {})) { const kk = k in keyMap ? keyMap[k] : k; if (kk && kk in s) s[kk] = numT(v, tier); }
  for (const f of feats) for (const [k, v] of Object.entries(f.bonus || {})) { const kk = k in keyMap ? keyMap[k] : k; if (kk && kk in s) s[kk] += numT(v, tier); }

  const d = defaults('npc');
  const body = (f) => [f.trigger && 'Gatilho: ' + tierText(f.trigger, tier), tierText(f.effect, tier), f.onHit && 'Ao acertar: ' + tierText(f.onHit, tier)].filter(Boolean).join('\n');
  Object.assign(d, {
    frame: cls.name, manufacturer: tpls.map((t) => t.name).join(' / '), tier, size: s.size, role: cls.role,
    hase: { hull: g('hull'), agi: g('agility'), sys: g('systems'), eng: g('engineering') }, grit: tier, tech: g('systems'),
    structure: { cur: s.structure, max: s.structure }, stress: { cur: s.stress, max: s.stress },
    hp: { cur: s.hp, max: s.hp }, heat: { cur: 0, max: s.heat }, armor: s.armor, evasion: s.evasion, edef: s.edef,
    speed: s.speed, sensors: s.sensors, save: s.save, activations: s.activations,
    weapons: feats.filter((f) => f.type === 'Weapon').map((f) => ({
      name: f.name, mount: 'Integrado', type: f.wtype, range: tierText(f.range, tier),
      damage: f.dmg.map((x) => `${pickT(x.damage, tier)} ${x.type}`).join(' + '), tags: tagStr(f, tier), notes: body(f),
      loaded: true, destroyed: false, atk: +pickT(f.atk, tier) || 0, acc: +pickT(f.acc, tier) || 0,
    })),
    systems: feats.filter((f) => ['System', 'Tech', 'Reaction'].includes(f.type)).map((f) => ({
      name: f.name, sp: 0,
      tags: [...new Set([f.type === 'Tech' ? `${f.techType || ''} Tech`.trim() : f.type === 'Reaction' ? 'Reaction' : '', ...tagStr(f, tier).split(', ')].filter(Boolean))].join(', '),
      desc: body(f), destroyed: false, used: false,
    })),
    traits: feats.filter((f) => f.type === 'Trait').map((f) => ({ name: f.name, desc: body(f) })),
    notes: cls.tactics ? 'TÁTICA: ' + cls.tactics : '',
  });
  return d;
}

export async function openNpcBuilder() {
  const c = await getComp();
  if (!c.npc?.classes?.length) return toast('O compêndio não tem dados de NPC', 'err');
  const F = c.npc.features;
  const st = { cls: c.npc.classes[0], tier: 1, tpls: [], opts: [], name: '', qty: 1, q: '', role: '', rank: '' };
  const m = $('#modal');
  m.innerHTML = `<div class="dlg builder"><h3>CRIADOR DE INIMIGOS</h3><div class="bcols">
    <div class="bleft"><input type="text" id="bq" placeholder="Buscar classe…"><div class="broles"></div><div class="bclasses"></div></div>
    <div class="bright"></div></div>
    <div class="row end"><span class="hint grow">Marque como ◆ importante ou ★ boss para dar falas próprias (na ficha: “Editar falas”).</span><button class="ghost" data-x="1">Fechar</button><button class="primary" data-create="1">Criar inimigo</button></div></div>`;
  m.classList.add('show');

  const fRow = (id, locked) => {
    const f = F[id];
    if (!f) return '';
    return `<label class="bfeat ${locked ? 'locked' : ''}" title="${esc(tierText(f.effect || f.onHit, st.tier))}"><input type="checkbox" data-opt="${id}" ${locked || st.opts.includes(id) ? 'checked' : ''} ${locked ? 'disabled' : ''}>
      <b>${esc(f.name)}</b><small>${esc(f.type)}${f.type === 'Weapon' ? ` · ${esc(f.dmg.map((x) => `${pickT(x.damage, st.tier)} ${x.type}`).join(' + '))} · ${esc(f.range)}` : ''}</small></label>`;
  };
  const drawLeft = () => {
    $('.broles', m).innerHTML = ['', ...Object.keys(ROLES)].map((r) => `<button data-role="${r}" class="${st.role === r ? 'on' : ''}">${r ? ROLES[r] : 'Todas'}</button>`).join('');
    const q = st.q.toLowerCase();
    $('.bclasses', m).innerHTML = c.npc.classes.filter((x) => (!st.role || x.role === st.role) && (!q || x.name.toLowerCase().includes(q)))
      .map((x) => `<button class="bcls ${x === st.cls ? 'on' : ''}" data-cls="${x.id}"><b>${esc(x.name)}</b><small>${esc(ROLES[x.role] || x.role)} · ${esc(x.pack)}</small></button>`).join('') || '<p class="empty">Nada encontrado.</p>';
  };
  const drawRight = () => {
    const d = buildNpc(c, st.cls, st.tier, st.tpls, st.opts);
    const tpls = c.npc.templates.filter((t) => st.tpls.includes(t.id));
    $('.bright', m).innerHTML = `
      <div class="row"><label class="fld grow"><span>NOME</span><input type="text" id="bname" value="${esc(st.name)}" placeholder="${esc(st.cls.name)}"></label>
        <label class="fld" style="flex:none"><span>TIER</span><div class="btier">${[1, 2, 3].map((t) => `<button data-tier="${t}" class="${st.tier === t ? 'on' : ''}">T${t}</button>`).join('')}</div></label>
        <label class="fld" style="flex:none;width:70px"><span>QUANT.</span><input type="number" id="bqty" min="1" max="12" value="${st.qty}"></label>
        <label class="fld" style="flex:none"><span>TIPO</span><select id="brank">${[['', 'Comum'], ['important', '◆ NPC importante'], ['boss', '★ Boss']].map(([k, n]) => `<option value="${k}" ${st.rank === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="bstats">${[['HP', d.hp.max], ['ARMOR', d.armor], ['EVASION', d.evasion], ['E-DEF', d.edef], ['HEAT', d.heat.max], ['SPEED', d.speed], ['SENSORS', d.sensors], ['SAVE', d.save], ['SIZE', d.size === 0.5 ? '½' : d.size],
        ['STRUCT', d.structure.max], ['STRESS', d.stress.max], ['ATIV.', d.activations], ['HULL', d.hase.hull], ['AGI', d.hase.agi], ['SYS', d.hase.sys], ['ENG', d.hase.eng]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
      ${st.cls.tactics ? `<p class="hint btac">${esc(st.cls.tactics)}</p>` : ''}
      <h4>TEMPLATES</h4><div class="btpls">${c.npc.templates.map((t) => `<button data-tpl="${t.id}" class="${st.tpls.includes(t.id) ? 'on' : ''}" title="${esc(t.desc)}">${esc(t.name)}</button>`).join('')}</div>
      <h4>CARACTERÍSTICAS BASE — ${esc(st.cls.name)}</h4><div class="bfeats">${st.cls.base.map((id) => fRow(id, true)).join('')}</div>
      <h4>OPCIONAIS DA CLASSE</h4><div class="bfeats">${st.cls.optional.map((id) => fRow(id, false)).join('') || '<p class="empty">—</p>'}</div>
      ${tpls.map((t) => `<h4>TEMPLATE — ${esc(t.name)}</h4><div class="bfeats">${t.base.map((id) => fRow(id, true)).join('')}${t.optional.map((id) => fRow(id, false)).join('')}</div>`).join('')}`;
  };
  const close = () => { m.classList.remove('show'); m.onclick = m.onkeydown = m.oninput = m.onchange = null; };
  drawLeft(); drawRight();

  m.oninput = (e) => {
    if (e.target.id === 'bq') { st.q = e.target.value; drawLeft(); }
    else if (e.target.id === 'bname') st.name = e.target.value;
    else if (e.target.id === 'bqty') st.qty = clamp(+e.target.value || 1, 1, 12);
  };
  m.onchange = (e) => {
    if (e.target.id === 'brank') { st.rank = e.target.value; return; }
    const id = e.target.dataset?.opt;
    if (!id) return;
    st.opts = e.target.checked ? [...st.opts, id] : st.opts.filter((x) => x !== id);
    const top = $('.bright', m).scrollTop;
    drawRight();
    $('.bright', m).scrollTop = top;
  };
  m.onclick = (e) => {
    const b = e.target.closest('button');
    if (e.target === m || b?.dataset.x) return close();
    if (!b) return;
    const d = b.dataset;
    if (d.role !== undefined) { st.role = d.role; return drawLeft(); }
    if (d.cls) { st.cls = c.npc.classes.find((x) => x.id === d.cls); st.opts = st.opts.filter((id) => c.npc.templates.some((t) => st.tpls.includes(t.id) && t.optional.includes(id))); drawLeft(); return drawRight(); }
    const top = $('.bright', m).scrollTop;
    if (d.tier) st.tier = +d.tier;
    else if (d.tpl) {
      st.tpls = st.tpls.includes(d.tpl) ? st.tpls.filter((x) => x !== d.tpl) : [...st.tpls, d.tpl];
      const ok = new Set([...st.cls.optional, ...c.npc.templates.filter((t) => st.tpls.includes(t.id)).flatMap((t) => t.optional)]);
      st.opts = st.opts.filter((id) => ok.has(id));
    } else if (d.create) {
      const data = buildNpc(c, st.cls, st.tier, st.tpls, st.opts);
      data.rank = st.rank;
      data.lines = [];
      const base = st.name.trim() || `${st.cls.name[0]}${st.cls.name.slice(1).toLowerCase()}${data.manufacturer ? ' ' + data.manufacturer.toLowerCase() : ''} T${st.tier}`;
      S.quiet = st.qty > 1 ? st.qty : 0;
      for (let i = 1; i <= st.qty; i++) send('actor.create', { kind: 'npc', name: st.qty > 1 ? `${base} ${i}` : base, data: structuredClone(data) });
      toast(`${st.qty} inimigo(s) criado(s): ${base}`);
      return close();
    } else return;
    drawRight();
    $('.bright', m).scrollTop = top;
  };
  m.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  $('#bq', m).focus();
}

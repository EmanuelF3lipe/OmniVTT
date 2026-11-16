// Compêndio (dados do @massif/lancer-data embutidos no exe) e importação de pilotos do COMP/CON.
import { S, on, send } from './net.js';
import { $, esc, toast } from './util.js';
import { defaults } from './sheets.js';

let comp = null;
export async function getComp() {
  if (!comp) comp = await (await fetch('/data/compendium.json')).json();
  return comp;
}

const pk = (x) => (x.pack && x.pack !== 'Core' ? ` · 📕 ${x.pack}` : '');
const KINDS = {
  frames: { title: 'FRAMES', list: (c) => c.frames, meta: (x) => `${x.source} · LL${x.ll} · ${x.role} · Size ${x.stats.size} · HP ${x.stats.hp} · ${x.mounts.join('/')}${pk(x)}`, body: (x) => x.traits.map((t) => t.name).join(' · ') },
  weapons: { title: 'ARMAS DE MECH', list: (c) => c.weapons, meta: (x) => `${x.source} · LL${x.ll} · ${x.mount} ${x.type} · ${x.range} · ${x.damage}${x.sp ? ` · ${x.sp} SP` : ''}${pk(x)}`, body: (x) => [x.tags, x.notes].filter(Boolean).join(' — ') },
  systems: { title: 'SISTEMAS E MODS', list: (c) => c.systems, meta: (x) => `${x.source} · LL${x.ll} · ${x.type} · ${x.sp} SP${x.tags ? ' · ' + x.tags : ''}${pk(x)}`, body: (x) => x.desc },
  talents: { title: 'TALENTOS', list: (c) => c.talents, meta: (x) => x.terse + pk(x), body: (x) => x.ranks.map((r) => r.name).join(' · ') },
  bonuses: { title: 'CORE BONUSES', list: (c) => c.bonuses, meta: (x) => x.source, body: (x) => x.desc },
  skills: { title: 'GATILHOS (SKILL TRIGGERS)', list: (c) => c.skills, meta: () => '', body: (x) => x.desc },
  gear: { title: 'EQUIPAMENTO DE PILOTO', list: (c) => c.gear, meta: (x) => [x.type, x.range, x.damage, x.tags].filter(Boolean).join(' · '), body: (x) => x.desc },
};

/** Abre o seletor do compêndio; resolve com o item escolhido (ou null). */
export async function pick(kind) {
  const c = await getComp();
  const K = KINDS[kind];
  const items = K.list(c);
  const m = $('#modal');
  m.innerHTML = `<div class="dlg picker"><h3>COMPÊNDIO // ${K.title}</h3>
    <input type="text" id="pq" placeholder="Buscar por nome, fabricante, tipo…">
    <div class="plist"></div>
    <div class="row end"><span class="hint grow">Dados: lancer-data v${esc(c.version)} + ${Math.max(0, (c.packs?.length || 1) - 1)} LCPs</span><button class="ghost" data-x="1">Fechar</button></div></div>`;
  m.classList.add('show');
  const listEl = $('.plist', m);
  const draw = () => {
    const q = $('#pq', m).value.trim().toLowerCase();
    const rows = items.filter((x) => !q || `${x.name} ${K.meta(x)}`.toLowerCase().includes(q));
    listEl.innerHTML = rows.map((x) => `<button class="pitem" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><small>${esc(K.meta(x))}</small><span>${esc((K.body(x) || '').slice(0, 220))}</span></button>`).join('') || '<p class="empty">Nada encontrado.</p>';
  };
  draw();
  $('#pq', m).oninput = draw;
  $('#pq', m).focus();
  return new Promise((res) => {
    const done = (v) => {
      m.classList.remove('show');
      m.onclick = m.onkeydown = null;
      res(v);
    };
    m.onclick = (e) => {
      const b = e.target.closest('button');
      if (e.target === m || b?.dataset.x) done(null);
      else if (b?.dataset.id) done(items.find((x) => x.id === b.dataset.id));
    };
    m.onkeydown = (e) => { if (e.key === 'Escape') done(null); };
  });
}

// ----------------------------------------------- conversões para a ficha
export const toWeapon = (w) => ({ name: w.name, mount: w.mount, type: `${w.mount} ${w.type}`, range: w.range, damage: w.damage, tags: w.tags, notes: w.notes, loaded: true, destroyed: false });
export const toSystem = (s) => ({ name: s.name, sp: s.sp, tags: s.tags, desc: s.desc, destroyed: false });
export const toTalent = (t, rank = 1) => ({ cid: t.id, name: t.name, rank, desc: t.ranks.map((r, i) => `${'I'.repeat(i + 1)} — ${r.name}: ${r.desc}`).join('\n\n') });

/** Estatísticas do frame + bônus de HASE e Grit do piloto (regras de construção de mech). */
export function frameData(frame, pilot) {
  const st = frame.stats;
  const h = pilot?.data?.hase || { hull: 0, agi: 0, sys: 0, eng: 0 };
  const grit = pilot ? Math.ceil((+pilot.data.ll || 0) / 2) : 0;
  const hp = st.hp + 2 * h.hull + grit;
  const rep = st.repcap + Math.floor(h.hull / 2);
  return {
    frame: frame.name, manufacturer: frame.source, size: st.size, mounts: frame.mounts.join(' · '),
    hase: { ...h }, grit,
    structure: { cur: st.structure, max: st.structure }, stress: { cur: st.stress, max: st.stress },
    hp: { cur: hp, max: hp }, heat: { cur: 0, max: st.heatcap + h.eng }, repairs: { cur: rep, max: rep },
    armor: st.armor, evasion: st.evasion + h.agi, edef: st.edef + h.sys, speed: st.speed + Math.floor(h.agi / 2),
    sensors: st.sensor_range, tech: st.tech_attack + h.sys, save: st.save + grit, sp: st.sp + Math.floor(h.sys / 2) + grit,
    traits: frame.traits.map((t) => ({ name: t.name, desc: t.desc })), core: { name: frame.core.name, desc: frame.core.desc },
  };
}

// --------------------------------------------------- importação COMP/CON
const pendingCreated = [];
on('actorCreated', (id) => pendingCreated.shift()?.(id));
const created = () => new Promise((res) => pendingCreated.push(res));
const byId = (list, id) => list.find((x) => x.id === id);

export async function importCompcon(json) {
  const c = await getComp();
  const p = json?.callsign !== undefined || json?.mechs ? json : json?.pilot;
  if (!p || typeof p !== 'object' || !('name' in p)) return toast('Este arquivo não parece um piloto exportado do COMP/CON', 'err');
  const missing = new Set();
  const find = (list, id, fallback) => {
    const x = byId(list, id);
    if (!x && id) missing.add(id);
    return x || (fallback ? { name: String(fallback) } : null);
  };

  // ---- piloto
  const ll = +p.level || 0;
  const grit = Math.ceil(ll / 2);
  const ms = Array.isArray(p.mechSkills) ? p.mechSkills : [0, 0, 0, 0];
  const d = defaults('pilot');
  Object.assign(d, {
    callsign: p.callsign || '', player: p.player_name || '', ll,
    background: c.backgrounds[p.background] || (typeof p.background === 'string' ? p.background : p.background?.name || ''),
    hase: { hull: +ms[0] || 0, agi: +ms[1] || 0, sys: +ms[2] || 0, eng: +ms[3] || 0 },
    notes: [p.history, p.notes, p.quirks?.length ? 'Quirks: ' + [].concat(p.quirks).join('; ') : ''].filter(Boolean).join('\n\n').replace(/<[^>]+>/g, ''),
    skills: (p.skills || []).map((s) => ({ name: find(c.skills, s.id, s.custom_desc || s.id)?.name || '', bonus: (+s.rank || 1) * 2 })),
    talents: (p.talents || []).map((t) => { const x = byId(c.talents, t.id); if (!x) missing.add(t.id); return x ? toTalent(x, +t.rank || 1) : { name: t.id, rank: +t.rank || 1, desc: '' }; }),
    licenses: (p.licenses || []).map((l) => ({ name: byId(c.frames, l.id)?.name || l.id, rank: +l.rank || 1 })),
    bonuses: (p.core_bonuses || []).map((id) => { const x = find(c.bonuses, id, id); return { name: x.name, desc: x.desc || '' }; }),
  });
  const lo = p.loadout || {};
  const armor = [].concat(lo.armor || []).filter(Boolean).map((a) => find(c.gear, a.id, a.id)).filter(Boolean);
  const ab = armor[0]?.bonuses || {};
  d.parmor = armor.map((a) => `${a.name}${a.desc ? ': ' + a.desc : ''}`).join('\n');
  const hp = 6 + grit + (ab.pilot_hp || 0);
  d.hp = { cur: p.current_hp > 0 ? Math.min(+p.current_hp, hp) : hp, max: hp };
  d.armor = ab.pilot_armor || 0; d.evasion = ab.pilot_evasion ?? 10; d.edef = ab.pilot_edef ?? 10; d.speed = ab.pilot_speed ?? 4;
  d.pweapons = [].concat(lo.weapons || [], lo.extendedWeapons || []).filter(Boolean).map((w) => find(c.gear, w.id, w.id)).filter(Boolean).map((w) => ({ name: w.name, range: w.range || '', damage: w.damage || '', tags: w.tags || '' }));
  d.gear = [].concat(lo.gear || [], lo.extendedGear || []).filter(Boolean).map((g) => find(c.gear, g.id, g.id)).filter(Boolean).map((g) => ({ name: g.name, desc: g.desc || '' }));

  const wait = created();
  send('actor.create', { kind: 'pilot', name: p.name || p.callsign || 'Piloto', data: d });
  const pilotId = await wait;
  const pilot = S.world.actors[pilotId];

  // ---- mechs
  let n = 0;
  for (const m of p.mechs || []) {
    const frame = byId(c.frames, m.frame);
    const md = defaults('mech');
    if (frame) Object.assign(md, frameData(frame, pilot));
    else { missing.add(m.frame); md.frame = m.frame || ''; md.hase = { ...d.hase }; md.grit = grit; md.save = 10 + grit; }
    md.pilot = pilotId;
    const L = (m.loadouts || [])[m.active_loadout_index || 0] || (m.loadouts || [])[0] || {};
    const weapons = [];
    const addW = (w, mountName) => {
      if (!w?.id) return;
      const x = byId(c.weapons, w.id);
      if (!x) { missing.add(w.id); weapons.push({ ...toWeapon({ name: w.id, mount: mountName || 'Main', type: '', range: '', damage: '', tags: '', notes: '' }) }); return; }
      const o = toWeapon(x);
      if (mountName) o.mount = mountName;
      o.loaded = w.loaded !== false; o.destroyed = !!w.destroyed;
      const mod = w.mod?.id && byId(c.systems, w.mod.id);
      if (mod) o.notes = [o.notes, `MOD — ${mod.name}: ${mod.desc}`].filter(Boolean).join('\n');
      weapons.push(o);
    };
    const mountName = (t) => ({ AuxAux: 'Aux/Aux', MainAux: 'Main/Aux', Integrated: 'Integrado' }[t] || t);
    for (const mt of [].concat(L.mounts || [], L.improved_armament?.slots ? [L.improved_armament] : [], L.integratedWeapon?.slots ? [L.integratedWeapon] : [], L.superheavy_mounting?.slots ? [L.superheavy_mounting] : []))
      for (const sl of [].concat(mt.slots || [], mt.extra || [])) addW(sl?.weapon, mountName(mt.mount_type));
    for (const mt of L.integratedMounts || []) addW(mt.weapon, 'Integrado');
    for (const wid of frame?.core.integrated || []) if (!weapons.some((w) => w.name === byId(c.weapons, wid)?.name)) addW({ id: wid }, 'Integrado');
    md.weapons = weapons;
    md.systems = [].concat(L.systems || [], L.integratedSystems || []).filter((s) => s?.id).map((s) => {
      const x = byId(c.systems, s.id);
      if (!x) { missing.add(s.id); return { name: s.id, sp: 0, tags: '', desc: '', destroyed: !!s.destroyed }; }
      return { ...toSystem(x), destroyed: !!s.destroyed };
    });
    const cur = (k, v, max) => { if (Number.isFinite(+v) && v !== null && v !== undefined) md[k].cur = Math.max(0, Math.min(+v, max ?? md[k].max)); };
    cur('structure', m.current_structure); cur('stress', m.current_stress); cur('hp', m.current_hp); cur('repairs', m.current_repairs);
    if (Number.isFinite(+m.current_heat)) md.heat.cur = Math.max(0, +m.current_heat);
    md.overcharge = Math.max(0, Math.min(3, +m.current_overcharge || 0));
    md.corePower = m.current_core_energy === undefined ? true : +m.current_core_energy > 0;
    md.coreBonus = d.bonuses.map((b) => b.name).join(', ');
    md.notes = (m.notes || '').replace(/<[^>]+>/g, '');
    const w2 = created();
    send('actor.create', { kind: 'mech', name: m.name || frame?.name || 'Mech', data: md });
    await w2;
    n++;
  }
  toast(`Importado: ${p.callsign || p.name} + ${n} mech(s)${missing.size ? ` — ${missing.size} item(ns) fora do compêndio básico ficaram só com o ID` : ''}`);
  if (missing.size) console.warn('COMP/CON: itens não encontrados no compêndio:', [...missing]);
}

// CYBERPUNK RED — veículos (p. 189-192 e upgrades do Nômade, p. 162-163).
// Ator 'cveh': PDE (Pontos de Dano Estrutural), SP, MOVE, assentos, motorista, upgrades e armas montadas.
import { S, send, isGM, canControl } from './net.js';
import { $, esc, toast, clamp } from './util.js';
import { derived, set, say, roll, cprCheck, cprAttack, weaponFrom, tokensOf } from './cpr.js';
import { SKILL, WEAPONS } from './cpr-data.js';
import { VEHICLES, MANEUVERS, VEHICLE_RULES, VEHICLE_UPGRADES, EXOTIC } from './cpr-catalog.js';
import { cprFxAll } from './cpr-fx.js';

const TYPE = { land: 'Terrestre', sea: 'Marítimo', air: 'Aéreo' };
/** Cria um veículo (ator) a partir do catálogo, ligado a um personagem. */
export function createVehicle(x, owner, family = false) {
  send('actor.create', {
    kind: 'cveh', name: x.name, owner: owner?.owner || null,
    data: {
      vid: x.id, type: x.type, sdp: { cur: x.sdp, max: x.sdp }, sp: 0, seats: x.seats, move: x.move, mph: x.mph, skill: x.skill,
      owner: owner?.id || '', driver: '', running: false, upgrades: [], glass: 0, nos: 0, family, accent: '#ffb000', notes: x.note || '',
      moto: !!x.moto, car: !!x.car, jetski: !!x.jetski, gyro: !!x.gyro,
    },
  });
  toast(`${x.name} criado na aba Atores`);
}
const UPG = Object.fromEntries(VEHICLE_UPGRADES.map(([id, n, rank, where, text, o = {}]) => [id, { id, n, rank, where, text, ...o }]));
/** O upgrade cabe neste veículo? */
function fits(v, u) {
  const d = v.data, small = d.moto || d.jetski || d.gyro;
  switch (u.where) {
    case 'nomoto': return !small;
    case 'landsea': return d.type !== 'air';
    case 'land': return d.type === 'land';
    case 'landcar': return d.type !== 'air' && !d.moto && !d.jetski;
    case 'moto': return !!d.moto;
    case 'car': return !!d.car;
    case 'living': return !d.moto && !d.jetski && !d.gyro;
  }
  return true;
}
/** Armas montadas do veículo (upgrades com arma). */
export function vehWeapons(v) {
  return (v.data.upgrades || []).map((id) => UPG[id]).filter((u) => u?.weapon).map((u) => {
    const base = WEAPONS.find((w) => w.id === u.weapon) || EXOTIC.find((w) => w.id === u.weapon);
    const w = weaponFrom(base || WEAPONS[0]);
    w.name = `${u.n} (${v.name})`;
    if (u.weapon === 'rifle_assalto') w.mag = w.ammo = 30;
    if (u.weapon === 'lanca_misseis') w.mag = w.ammo = 3;
    return w;
  });
}
/** Novo veículo pela aba Atores: escolhe o modelo. */
export async function newVehicleDialog() {
  const { cask } = await import('./cpr-ui.js');
  const people = Object.values(S.world.actors).filter((x) => (x.kind === 'edge' || x.kind === 'cnpc') && (isGM() || canControl(x)));
  const ans = await cask(`<h3>NOVO VEÍCULO</h3><div class="row"><label class="fld"><span>MODELO</span><select name="v">${VEHICLES.map((x) => `<option value="${x.id}">${esc(x.name)} (PDE ${x.sdp}, MOVE ${x.move})</option>`).join('')}</select></label></div>
    <div class="row"><label class="fld"><span>DONO</span><select name="o"><option value="">—</option>${people.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label></div>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-v="ok">Criar</button></div>`);
  if (ans) createVehicle(VEHICLES.find((x) => x.id === ans.v), S.world.actors[ans.o] || null);
}
const driverOf = (v) => S.world.actors[v.data.driver];

export function vehSheetHTML(a, w) {
  const d = a.data, dr = driverOf(a);
  const people = Object.values(S.world.actors).filter((x) => x.kind === 'edge' || x.kind === 'cnpc');
  const p = clamp(((+d.sdp?.cur || 0) / Math.max(1, +d.sdp?.max || 1)) * 100, 0, 100);
  const skill = d.skill || 'dirigir';
  const D = dr ? derived(dr) : null;
  const ctl = D ? D.stat('ref') + D.base(skill) - D.stat('ref') : 0;
  const basic = D ? D.stat('ref') + D.lvl(skill) + D.bonus(skill) : 0;
  const owner = S.world.actors[d.owner];
  const nomadRank = owner?.data?.role === 'nomad' ? +owner.data.rank || 0 : 0;
  const ups = d.upgrades || [];
  const mounted = vehWeapons(a);
  return `<div class="head cprhead"><div class="portrait" data-act="img" style="${a.img ? `background-image:url('${esc(a.img)}')` : ''}">${a.img ? '' : '<span>IMAGEM</span>'}</div>
    <div class="hmain"><input type="text" class="title" data-path="name" value="${esc(a.name)}">
      <p class="hint">${TYPE[d.type] || ''} · ${esc(d.mph || '')} · ${SKILL[skill]?.n}${owner ? ` · de ${esc(owner.name)}` : ''}${d.family ? ' · Família Nômade' : ''}</p>
      <div class="cprvitals"><div class="cprhp ${d.sdp?.cur <= 0 ? 'morto' : p < 50 ? 'grave' : ''}" style="--p:${p}%"><span>PDE</span><b><input type="number" data-path="data.sdp.cur" value="${+d.sdp?.cur || 0}"><i>/ ${+d.sdp?.max || 0}</i></b><em>${d.sdp?.cur <= 0 ? 'DESTRUÍDO' : d.running ? 'LIGADO' : 'DESLIGADO'}</em></div>
        <div class="cprsp"><span>SP</span><b><input type="number" class="n" data-path="data.sp" value="${+d.sp || 0}"></b></div>
        <div class="cprsp"><span>MOVE</span><b><input type="number" class="n" data-path="data.move" value="${+d.move || 0}"><i>${(+d.move || 0) * 2} m</i></b></div>
        <div class="cprsp"><span>ASSENTOS</span><b>${esc(String(d.seats))}</b></div></div></div></div>
  <div class="tabbody">
    <section><h3>MOTORISTA</h3>
      <div class="row"><label class="fld"><span>QUEM DIRIGE</span><select data-path="data.driver"><option value="">— ninguém —</option>${people.map((x) => `<option value="${x.id}" ${x.id === d.driver ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        ${dr ? `<div class="fld nogrow"><span>REF + ${SKILL[skill]?.n}</span><b class="big">${basic}</b></div>` : ''}</div>
      ${dr ? `<p class="hint">${basic > 9 ? 'Condução básica sem gastar Ação (REF + habilidade acima de 9).' : 'REF + habilidade 9 ou menos: toda rodada gasta a Ação num teste DV 10 ou perde o controle.'} ${derived(dr).plugs ? 'Plugs de Interface: mãos livres.' : 'Sem Plugs de Interface: uma mão fica no volante.'}</p>` : ''}
      <div class="row wrap"><button data-act="vstart" class="primary" ${dr ? '' : 'disabled'}>${d.running ? '■ Desligar' : '▶ Ligar (uma Ação)'}</button><button data-act="vbasic" ${dr ? '' : 'disabled'}>Condução básica (DV 10)</button>${d.nos ? `<button data-act="vnos">NOS (${d.nos})</button>` : ''}</div>
      <h4 class="cprh4">MANOBRAS</h4><div class="row wrap">${MANEUVERS.filter(([n]) => d.type === 'air' || !/aéreo/.test(n)).map(([n, dv]) => `<button data-act="vman" data-n="${esc(n)}" data-dv="${dv}" ${dr ? '' : 'disabled'}>${esc(n)} (DV ${dv})</button>`).join('')}</div>
      <div class="row wrap"><button data-act="vram" class="danger" ${dr ? '' : 'disabled'} title="Mire o token atingido">💥 Bater / atropelar (6d6)</button><button data-act="vlose">Perdeu o controle</button></div></section>
    ${mounted.length ? `<section><h3>ARMAS MONTADAS <small>o motorista dispara com a Ação</small></h3>${mounted.map((x, i) => `<div class="card"><div class="row"><b class="grow">${esc(x.name)}</b><small>${x.dmg}${x.mag ? ` · ${x.mag} tiros` : ''}</small><button data-act="vfire" data-i="${i}" ${dr ? '' : 'disabled'}>Disparar</button></div></div>`).join('')}</section>` : ''}
    <section><h3>UPGRADES ${nomadRank ? `<small>Moto do dono: rank ${nomadRank}</small>` : ''}</h3>
      ${ups.map((id, i) => `<div class="row"><b class="grow">${esc(UPG[id]?.n || id)}</b><small>${esc(UPG[id]?.text || '')}</small><button class="x" data-act="vupdel" data-i="${i}">✕</button></div>`).join('') || '<p class="empty">—</p>'}
      <div class="row"><select data-vup>${VEHICLE_UPGRADES.filter(([id]) => fits(a, UPG[id])).map(([id, n, rk]) => `<option value="${id}" ${nomadRank && rk > nomadRank ? 'disabled' : ''}>${esc(n)} (rank ${rk})</option>`).join('')}</select><button data-act="vupadd">+ Instalar upgrade</button></div>
      ${d.glass ? `<p class="hint">Vidro blindado: ${d.glass} HP (cobertura).</p>` : ''}</section>
    <section><h3>DANO E REPAROS</h3><div class="row"><input type="number" class="n" id="vdmg-${a.id}" placeholder="0"><button data-act="vhurt">Dano (−SP)</button><button data-act="vweak">No ponto fraco (×2)</button><button data-act="vfix">Reparar</button></div>
      <p class="hint">Reparo: Tecnologia de Veículos (Terrestres/Marítimos/Aeronaves). Sem PDE o veículo está destruído: não anda nem serve de cobertura.</p></section>
    <section><h3>REGRAS</h3><ul class="rules">${VEHICLE_RULES.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></section>
    <section><h3>NOTAS</h3><textarea data-path="data.notes" rows="3">${esc(d.notes || '')}</textarea></section></div>`;
}

export async function vehAct(w, v, b) {
  const d = v.data, ds = b.dataset, dr = driverOf(v);
  const skill = d.skill || 'dirigir';
  switch (ds.act) {
    case 'vstart': {
      const on = !d.running;
      set(v, 'data.running', on);
      say(v, on ? `${dr?.name || 'O motorista'} liga o veículo: vai para o topo da iniciativa e usa o MOVE ${d.move} do veículo.` : 'o veículo é desligado.');
      if (on && S.world.combat?.active && isGM()) {
        const cb = structuredClone(S.world.combat);
        const top = Math.max(0, ...cb.list.map((c) => +c.init || 0));
        const c = cb.list.find((x) => S.world.scenes[x.scene]?.tokens[x.token]?.actor === dr?.id);
        if (c) { c.init = top + 1; send('combat.set', { combat: cb }); }
      }
      for (const t of tokensOf(v)) cprFxAll('dodge', { to: t.id });
      return;
    }
    case 'vbasic': {
      const D = derived(dr);
      if (D.stat('ref') + D.lvl(skill) + D.bonus(skill) > 9) return say(dr, `dirige ${v.name} sem esforço (condução básica automática).`);
      return cprCheck(dr, { stat: 'ref', skill, vs: 'dv', dv: 10, label: `Condução básica: ${v.name}`, sub: 'Falhar: perde o controle do veículo.' });
    }
    case 'vman': return cprCheck(dr, { stat: 'ref', skill, vs: 'dv', dv: +ds.dv, label: `${ds.n}: ${v.name}`, sub: 'Falhar: perde o controle; o Mestre decide o movimento e, se bater, conta como batida.' });
    case 'vlose': return say(v, 'PERDE O CONTROLE: o Mestre decide o movimento deste turno; se bater em algo, é uma batida (6d6 e Lesão Crítica para todos).');
    case 'vnos': set(v, 'data.nos', Math.max(0, (+d.nos || 0) - 1)); return say(v, 'usa NOS: o motorista troca a Ação por mais uma Ação de Movimento.');
    case 'vram': {
      const { V } = await import('./iso.js');
      const sc = (await import('./net.js')).viewScene();
      const tgt = sc?.tokens[V.target];
      const ta = tgt && S.world.actors[tgt.actor];
      const ramUp = (d.upgrades || []).includes('implemento');
      say(v, `BATE${ta ? ` em ${ta.name}` : ''}! O veículo e o alvo sofrem 6d6; todos os envolvidos sofrem Lesão Crítica.${ta && ta.kind !== 'cveh' ? ' A pé, o alvo pode esquivar com DEX + Evasão DV 13.' : ''}${ramUp ? ' Implemento de Combate: este veículo não sofre dano e seus ocupantes não sofrem Lesão.' : ''}`);
      const me = tokensOf(v)[0];
      roll(dr, { label: `Batida — ${v.name}`, expr: `6d6${ramUp && d.nosOn ? '+2d6' : ''}`, meta: { cdmg: { scene: sc?.id, from: me?.id, to: tgt?.id, target: ta?.name || '', loc: 'body', mult: 1, attacker: dr.id, ram: true, fx: {} } } });
      if (!ramUp) roll(dr, { label: `Batida — dano no próprio ${v.name}`, expr: '6d6', meta: { cdmg: { scene: sc?.id, to: me?.id, target: v.name, loc: 'body', mult: 1, ram: true, fx: {} } } });
      return;
    }
    case 'vfire': {
      const ws = vehWeapons(v), wp = ws[+ds.i];
      const { allWeapons } = await import('./cpr.js');
      const idx = allWeapons(dr).findIndex((x) => x._src === 'veh' && x.name === wp.name);
      return cprAttack(dr, idx);
    }
    case 'vupadd': {
      const id = w.el.querySelector('[data-vup]').value, u = UPG[id];
      if (u.req && !(d.upgrades || []).includes(u.req)) return toast(`Exige ${UPG[u.req].n}`, 'err');
      set(v, 'data.upgrades', [...(d.upgrades || []), id]);
      if (u.sp) set(v, 'data.sp', u.sp);
      if (u.sdp) set(v, 'data.sdp', { cur: (+d.sdp?.cur || 0) + u.sdp, max: (+d.sdp?.max || 0) + u.sdp });
      if (u.seats && typeof d.seats === 'number') set(v, 'data.seats', d.seats + u.seats);
      if (u.nos) set(v, 'data.nos', (+d.nos || 0) + 1);
      if (id === 'vidro_blindado') set(v, 'data.glass', d.glass ? 30 : 15);
      return say(v, `recebe o upgrade ${u.n}.`);
    }
    case 'vupdel': { const x = [...(d.upgrades || [])]; x.splice(+ds.i, 1); return set(v, 'data.upgrades', x); }
    case 'vhurt': case 'vweak': {
      const n = +$(`#vdmg-${v.id}`, w.el).value || 0;
      if (n <= 0) return;
      const through = Math.max(0, n - (+d.sp || 0)) * (ds.act === 'vweak' ? 2 : 1);
      set(v, 'data.sdp.cur', Math.max(0, (+d.sdp?.cur || 0) - through));
      return say(v, `sofre ${n} contra SP ${+d.sp || 0}: −${through} PDE.`);
    }
    case 'vfix': set(v, 'data.sdp.cur', +d.sdp?.max || 0); return say(v, 'é reparado (PDE no máximo).');
  }
}

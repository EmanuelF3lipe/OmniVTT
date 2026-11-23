// CYBERPUNK RED — veículos (p. 189-192 e upgrades do Nômade, p. 162-165).
// Ator 'cveh': PDE (Pontos de Dano Estrutural), SP, MOVE, assentos, upgrades e armas montadas.
// Quem está sentado onde fica no próprio personagem: data.ride = { v: id do veículo, s: assento } — assim cada
// jogador senta o seu personagem sem precisar de permissão no veículo. O assento 'd' é o do motorista/piloto.
// A ficha tem duas abas: CABINE (vista superior com assentos e as 6 zonas de upgrade, como a cadeira do ripperdoc)
// e PILOTAGEM (condução, manobras, batida, armas montadas, dano e reparos).
import { S, send, isGM, canControl, on, viewScene, emit } from './net.js';
import { $, esc, toast, clamp } from './util.js';
import { derived, set, say, roll, cprCheck, cprAttack, weaponFrom, tokensOf, isCPRPerson, crashInjury } from './cpr.js';
import { SKILL, WEAPONS } from './cpr-data.js';
import { VEHICLES, MANEUVERS, VEHICLE_RULES, VEHICLE_UPGRADES, EXOTIC } from './cpr-catalog.js';
import { cprFxAll } from './cpr-fx.js';
import { VZONES, UPG_ZONE, vehSVG, seatIds, seatCount, gunSeat, vehShape } from './cpr-vcab.js';

const TYPE = { land: 'Terrestre', sea: 'Marítimo', air: 'Aéreo' };
/** Tamanho do token no mapa por formato (quadrados de 2 m). */
const SIZE = { moto: 1, jetski: 1, car: 2, boat: 2, gyro: 2, heli: 3, av: 3, zep: 4 };
/** Cria um veículo (ator) a partir do catálogo, ligado a um personagem. */
export function createVehicle(x, owner, family = false) {
  const data = {
    vid: x.id, type: x.type, sdp: { cur: x.sdp, max: x.sdp }, sp: x.sp || 0, seats: x.seats, move: x.move, mph: x.mph, skill: x.skill,
    owner: owner?.id || '', driver: '', running: false, upgrades: [], glass: 0, nos: 0, family, accent: '#ffb000', notes: x.note || '',
    moto: !!x.moto, car: !!x.car, jetski: !!x.jetski, gyro: !!x.gyro,
  };
  data.size = SIZE[vehShape(data)] || 1;
  send('actor.create', { kind: 'cveh', name: x.name, owner: owner?.owner || null, data });
  toast(`${x.name} criado na aba Atores`);
}
const UPG = Object.fromEntries(VEHICLE_UPGRADES.map(([id, n, rank, where, text, o = {}]) => [id, { id, n, rank, where, text, ...o }]));
/** Quantas vezes cada upgrade pode ser instalado (p. 163: "salvo indicação, uma vez por veículo"). */
const MULTI = { vidro_blindado: 2, nos: 9, lanca_chamas: 9, metralhadora: 9, assentos: 9, contrabando: 9, foguetes: 9, arma_branca: 9, tira_pregos: 9 };
/** Preço: Muito Caro (1.000eb) para os de rank 1; Luxuoso (5.000eb) para os outros (p. 163). */
const upgCost = (u) => (u.rank <= 1 ? 1000 : 5000);
const LIVING = ['av4', 'aerozep', 'cabin_cruiser', 'iate'];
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
    case 'living': return !!d.car || LIVING.includes(d.vid); // Aerozep, AV-4, Lancha com Cabine, Groundcars e Iate
  }
  return true;
}
const countOf = (v, id) => (v.data.upgrades || []).filter((x) => x === id).length;
/** Por que não dá para instalar (ou '' se dá). */
function whyNot(v, u, nomadRank) {
  const d = v.data, n = countOf(v, u.id);
  if (!fits(v, u)) return 'não cabe neste veículo';
  let max = MULTI[u.id] || 1;
  if (u.id === 'arma_pesada' && (['cabin_cruiser', 'iate', 'aerozep'].includes(d.vid) || (d.car && (d.upgrades || []).includes('alojamento')))) max = 9;
  if (n >= max) return max === 1 ? 'já instalado' : `no máximo ${max}`;
  if (u.req && !(d.upgrades || []).includes(u.req)) return `exige ${UPG[u.req].n}`;
  if (u.id === 'alojamento' && ['compacto', 'alto_desempenho'].includes(d.vid) && !(d.upgrades || []).includes('chassis_pesado')) return 'exige Chassis Pesado neste carro';
  if (nomadRank && u.rank > nomadRank) return `rank ${u.rank} de Moto`;
  return '';
}

// ----------------------------------------------------------------- assentos
/** Quem está em cada assento: { assento: ator }. O motorista antigo (data.driver) vale se ninguém ocupou o assento. */
export function occupants(v) {
  const out = {};
  if (!v) return out;
  const ids = new Set(seatIds(v.data));
  for (const a of Object.values(S.world.actors)) {
    const r = a.data?.ride;
    if (r?.v === v.id && ids.has(r.s) && !out[r.s] && isCPRPerson(a)) out[r.s] = a;
  }
  const old = S.world.actors[v.data.driver];
  if (!out.d && old && (!old.data?.ride || old.data.ride.v === v.id)) out.d = old;
  return out;
}
export const driverOf = (v) => occupants(v).d || null;
/** Veículos que este personagem dirige agora. */
export const drivenBy = (a) => Object.values(S.world.actors).filter((v) => v.kind === 'cveh' && driverOf(v)?.id === a.id);
/** Veículo e assento de um personagem. */
export function rideOf(a) {
  const r = a?.data?.ride, v = r && S.world.actors[r.v];
  if (v?.kind === 'cveh') return { v, s: r.s };
  const legacy = Object.values(S.world.actors).find((x) => x.kind === 'cveh' && x.data?.driver === a?.id);
  return legacy ? { v: legacy, s: 'd' } : null;
}
const seatName = (v, s) => (s === 'd' ? (v.data.type === 'air' ? 'piloto' : 'motorista') : s === gunSeat(v.data) ? 'artilheiro' : `passageiro ${s.slice(1)}`);
const canWriteVeh = (v) => isGM() || canControl(v);

/** Senta um personagem (null = esvazia o assento). */
function sit(v, s, a) {
  const occ = occupants(v);
  const prev = occ[s];
  if (prev && prev.id !== a?.id) leave(prev, true);
  if (!a) { if (s === 'd' && canWriteVeh(v)) set(v, 'data.driver', ''); return; }
  const was = rideOf(a);
  if (was && was.v.id !== v.id && was.s === 'd' && canWriteVeh(was.v)) set(was.v, 'data.driver', '');
  set(a, 'data.ride', { v: v.id, s });
  if (s === 'd' && canWriteVeh(v)) set(v, 'data.driver', a.id);
  else if (v.data.driver === a.id && canWriteVeh(v)) set(v, 'data.driver', '');
  board(a, v);
  say(a, `${was?.v.id === v.id ? 'troca de lugar e vai para' : 'entra em'} ${v.name}${was?.v.id === v.id ? ` (${seatName(v, s)})` : ` como ${seatName(v, s)}`}.${was?.v.id === v.id ? '' : ' Entrar num veículo é uma Ação.'}`);
}
/** Sai do veículo (só movimento). */
function leave(a, quiet = false) {
  const r = rideOf(a);
  if (!r) return;
  set(a, 'data.ride', null);
  if (r.s === 'd' && r.v.data.driver === a.id && canWriteVeh(r.v)) set(r.v, 'data.driver', '');
  // desce ao lado do veículo
  const sc = viewScene(), vt = sc && Object.values(sc.tokens).find((t) => t.actor === r.v.id);
  for (const t of tokensOf(a)) {
    const patch = { conds: (t.conds || []).filter((c) => c !== 'VEI') };
    if (vt) { const fp = Math.max(1, Math.ceil(vt.size || 1)); patch.x = clamp(vt.x + fp, 0, sc.w - 1); patch.y = vt.y; }
    send('token.update', { scene: sc.id, id: t.id, patch });
  }
  if (!quiet) say(a, `sai de ${r.v.name} (só movimento).`);
}
/** Põe o token do ocupante dentro do token do veículo. */
function board(a, v) {
  const sc = viewScene(), vt = sc && Object.values(sc.tokens).find((t) => t.actor === v.id);
  for (const t of tokensOf(a)) {
    const patch = { conds: [...new Set([...(t.conds || []), 'VEI'])] };
    if (vt) { patch.x = vt.x; patch.y = vt.y; }
    send('token.update', { scene: sc.id, id: t.id, patch });
  }
}
/** Quando o token do veículo anda, os ocupantes vão junto (cada cliente move os tokens que controla). */
const lastPos = new Map(), sent = new Map();
function followVehicles() {
  const sc = viewScene();
  if (!sc || S.world.system !== 'cyberpunk') return;
  for (const vt of Object.values(sc.tokens)) {
    const v = S.world.actors[vt.actor];
    if (v?.kind !== 'cveh') continue;
    const key = `${vt.x},${vt.y}`, before = lastPos.get(vt.id);
    lastPos.set(vt.id, key);
    if (before == null || before === key) continue;
    for (const a of Object.values(occupants(v))) {
      if (!(isGM() || canControl(a))) continue;
      for (const t of Object.values(sc.tokens).filter((x) => x.actor === a.id)) {
        if (`${t.x},${t.y}` === key || sent.get(t.id) === key) continue;
        sent.set(t.id, key);
        send('token.update', { scene: sc.id, id: t.id, patch: { x: vt.x, y: vt.y, ...((t.conds || []).includes('VEI') ? {} : { conds: [...(t.conds || []), 'VEI'] }) } });
      }
    }
  }
}

/** Armas montadas do veículo (upgrades com arma). */
export function vehWeapons(v) {
  const seen = {};
  return (v.data.upgrades || []).map((id) => UPG[id]).filter((u) => u?.weapon).map((u) => {
    const base = WEAPONS.find((w) => w.id === u.weapon) || EXOTIC.find((w) => w.id === u.weapon);
    const w = weaponFrom(base || WEAPONS[0]);
    seen[u.id] = (seen[u.id] || 0) + 1;
    w.name = `${u.n}${seen[u.id] > 1 ? ` ${seen[u.id]}` : ''} (${v.name})`;
    if (u.weapon === 'rifle_assalto') w.mag = w.ammo = 30;
    if (u.weapon === 'lanca_misseis') w.mag = w.ammo = 3;
    return w;
  });
}
/** Novo veículo pela aba Atores: escolhe o modelo. */
export async function newVehicleDialog() {
  const { cask } = await import('./cpr-ui.js');
  const people = Object.values(S.world.actors).filter((x) => (x.kind === 'edge' || x.kind === 'cnpc') && (isGM() || canControl(x)));
  const ans = await cask(`<h3>NOVO VEÍCULO</h3><div class="row"><label class="fld"><span>MODELO</span><select name="v">${VEHICLES.map((x) => `<option value="${x.id}">${esc(x.name)} (PDE ${x.sdp}, MOVE ${x.move}, ${typeof x.seats === 'number' ? `${x.seats} assento(s)` : esc(x.seats)})</option>`).join('')}</select></label></div>
    <div class="row"><label class="fld"><span>DONO</span><select name="o"><option value="">—</option>${people.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label></div>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-v="ok">Criar</button></div>`);
  if (ans) createVehicle(VEHICLES.find((x) => x.id === ans.v), S.world.actors[ans.o] || null);
}

// ====================================================================== FICHA
export function vehSheetHTML(a, w) {
  const d = a.data;
  const p = clamp(((+d.sdp?.cur || 0) / Math.max(1, +d.sdp?.max || 1)) * 100, 0, 100);
  const skill = d.skill || 'dirigir';
  const owner = S.world.actors[d.owner];
  const occ = occupants(a);
  const n = seatCount(d), taken = Object.keys(occ).length;
  if (!['cab', 'drive'].includes(w.vtab)) w.vtab = 'cab';
  const head = `<div class="head cprhead vhead"><div class="portrait" data-act="img" style="${a.img ? `background-image:url('${esc(a.img)}')` : ''}">${a.img ? '' : '<span>IMAGEM</span>'}</div>
    <div class="hmain"><input type="text" class="title" data-path="name" value="${esc(a.name)}">
      <p class="hint">${TYPE[d.type] || ''} · ${esc(d.mph || '')} · ${SKILL[skill]?.n}${owner ? ` · de ${esc(owner.name)}` : ''}${d.family ? ' · Família Nômade' : ''}</p>
      <div class="cprvitals"><div class="cprhp ${d.sdp?.cur <= 0 ? 'morto' : p < 50 ? 'grave' : ''}" style="--p:${p}%"><span>PDE</span><b><input type="number" data-path="data.sdp.cur" value="${+d.sdp?.cur || 0}"><i>/ ${+d.sdp?.max || 0}</i></b><em>${d.sdp?.cur <= 0 ? 'DESTRUÍDO' : d.running ? 'LIGADO' : 'DESLIGADO'}</em></div>
        <div class="cprsp"><span>SP</span><b><input type="number" class="n" data-path="data.sp" value="${+d.sp || 0}"></b></div>
        <div class="cprsp"><span>MOVE</span><b><input type="number" class="n" data-path="data.move" value="${+d.move || 0}"><i>${(+d.move || 0) * 2} m</i></b></div>
        <div class="cprsp"><span>ASSENTOS</span><b>${taken}<i>/ ${n}</i></b></div>${d.glass ? `<div class="cprsp"><span>VIDRO</span><b>${d.glass}<i>HP</i></b></div>` : ''}</div></div></div>`;
  const tabs = `<nav class="vtabs">${[['cab', '◧ CABINE E OFICINA'], ['drive', '◉ PILOTAGEM']].map(([k, nm]) => `<button data-act="vtab" data-t="${k}" class="${w.vtab === k ? 'on' : ''}">${nm}</button>`).join('')}</nav>`;
  return `<div class="vsheet">${head}${tabs}<div class="tabbody">${w.vtab === 'cab' ? cabinHTML(a, w, occ) : driveHTML(a, occ)}</div></div>`;
}

/** Aba CABINE: vista superior com assentos e upgrades em volta. */
function cabinHTML(a, w, occ) {
  const d = a.data;
  const owner = S.world.actors[d.owner];
  const nomadRank = owner?.data?.role === 'nomad' ? +owner.data.rank || 0 : 0;
  const by = {};
  (d.upgrades || []).forEach((id, i) => (by[UPG_ZONE[id] || 'cabine'] ||= []).push([id, i]));
  const zoneOn = Object.fromEntries(VZONES.map(([z]) => [z, !!by[z]?.length]));
  const occView = Object.fromEntries(Object.entries(occ).map(([s, x]) => [s, { name: x.name, mine: canControl(x) && !isGM() }]));
  const panel = ([z, num, name]) => {
    const items = by[z] || [];
    const avail = VEHICLE_UPGRADES.filter(([id]) => UPG_ZONE[id] === z && fits(a, UPG[id]));
    return `<div class="cz vzp ${items.length ? 'on' : ''} ${w.vz === z ? 'sel' : ''}" data-z="${z}">
      <header data-act="vzone" data-z="${z}"><i>${num}</i><b>${name}</b><span class="czn">${items.length || ''}</span></header>
      <div class="czl">${items.map(([id, i]) => `<div class="cyi" title="${esc(UPG[id]?.text || '')}"><b>${esc(UPG[id]?.n || id)}</b><small>rank ${UPG[id]?.rank ?? '?'} · ${upgCost(UPG[id] || { rank: 1 }).toLocaleString('pt-BR')}eb</small><span class="cyb-b"><button class="x" data-act="vupdel" data-i="${i}" title="Remover (desfaz o efeito)">✕</button></span></div>`).join('') || `<p class="cze">${avail.length ? '— de fábrica —' : '— nada para esta zona —'}</p>`}</div>
      ${avail.length && canWriteVeh(a) ? `<select class="czsel" data-vupz="${z}"><option value="">+ instalar…</option>${avail.map(([id]) => { const u = UPG[id], why = whyNot(a, u, nomadRank); return `<option value="${id}" ${why ? 'disabled' : ''}>${esc(u.n)} (rank ${u.rank})${why ? ` — ${why}` : ''}</option>`; }).join('')}</select>` : ''}
    </div>`;
  };
  const left = VZONES.slice(0, 3), right = VZONES.slice(3);
  const selZ = w.vz && VZONES.find((x) => x[0] === w.vz);
  const detail = selZ ? `<div class="cyb-detail"><h4><i>${selZ[1]}</i> ${selZ[2]}<button data-act="vzone" data-z="${selZ[0]}" title="Fechar">✕</button></h4>
    ${VEHICLE_UPGRADES.filter(([id]) => UPG_ZONE[id] === selZ[0]).map(([id]) => { const u = UPG[id], k = countOf(a, id); return `<div class="cyd ${k ? '' : 'off'} ${fits(a, u) ? '' : 'na'}"><b>${esc(u.n)}${k > 1 ? ` ×${k}` : ''}${k ? ' <span class="okc">· instalado</span>' : ''}${fits(a, u) ? '' : ' <span class="hint">· não cabe neste veículo</span>'}</b><p>${esc(u.text)}</p><small>Rank ${u.rank} de Moto · ${upgCost(u).toLocaleString('pt-BR')}eb${MULTI[u.id] ? ' · pode repetir' : ''}</small></div>`; }).join('')}</div>`
    : '<p class="hint cyb-tip">Clique num assento para sentar alguém (ou trocar de lugar) e numa parte do veículo (ou no número) para ver os upgrades dela.</p>';
  const seatsList = seatIds(d).map((s) => {
    const x = occ[s];
    const mine = x && (isGM() || canControl(x));
    return `<div class="vocc ${x ? 'on' : ''} ${s === 'd' ? 'drv' : ''}"><i>${s === 'd' ? (d.type === 'air' ? '✈' : '◉') : s === gunSeat(d) ? '⌖' : s.slice(1)}</i><span><small>${seatName(a, s).toUpperCase()}</small><b>${x ? esc(x.name) : '— vazio —'}</b></span>
      ${x && mine ? `<button data-act="vout" data-a="${x.id}" title="Sair do veículo (só movimento)">⏏ Sair</button>` : ''}<button data-act="vseat" data-seat="${s}">${x ? '⇄' : '+ Sentar'}</button></div>`;
  }).join('');
  return `<section class="cybdoc vdoc">
    <div class="cyb-stage vstage">
      <div class="cyb-col">${left.map(panel).join('')}</div>
      <div class="cyb-fig">${vehSVG(d, occView, { zones: zoneOn, sel: w.vz || '' })}</div>
      <div class="cyb-col">${right.map(panel).join('')}</div>
    </div>
    <div class="vseats"><h4 class="cprh4">OCUPANTES <small>${Object.keys(occ).length}/${seatCount(d)} · entrar é uma Ação; sair é só movimento</small></h4><div class="vocl">${seatsList}</div></div>
    ${detail}
    <p class="hint">Upgrades do Nômade (p. 162–165): só uma vez por veículo, salvo os marcados “pode repetir”. Rank 1 custa Muito Caro (1.000eb); os outros, Luxuoso (5.000eb). ${S.world.actors[d.owner]?.data?.role === 'nomad' ? 'O dono é Nômade: os de rank acima do dele ficam bloqueados.' : ''}</p>
  </section>`;
}

/** Aba PILOTAGEM. */
function driveHTML(a, occ) {
  const d = a.data, dr = occ.d;
  const skill = d.skill || 'dirigir';
  const D = dr ? derived(dr) : null;
  const basic = D ? D.stat('ref') + D.lvl(skill) + D.bonus(skill) : 0;
  const mounted = vehWeapons(a);
  const ctl = dr && (isGM() || canControl(dr));
  const passengers = Object.entries(occ).filter(([s]) => s !== 'd');
  return `<section><h3>${d.type === 'air' ? 'PILOTO' : 'MOTORISTA'}</h3>
      ${dr ? `<div class="vdrv"><b>${esc(dr.name)}</b><span>REF ${D.stat('ref')} + ${SKILL[skill]?.n} ${D.lvl(skill)}${D.bonus(skill) ? ` + ${D.bonus(skill)}` : ''} = <b class="big">${basic}</b></span></div>
        <p class="hint">${basic > 9 ? 'Condução básica sem gastar a Ação (REF + habilidade acima de 9): funciona como a Ação de Movimento.' : 'REF + habilidade 9 ou menos: toda rodada gasta a Ação num teste DV 10 ou perde o controle.'} ${D.plugs ? 'Plugs de Interface: mãos livres.' : 'Sem Plugs de Interface: uma mão fica no volante — tirá-la faz perder o controle no começo do próximo turno.'}</p>`
        : '<p class="empty">Ninguém no assento do motorista. Sente alguém na aba CABINE.</p>'}
      <div class="row wrap"><button data-act="vstart" class="primary" ${ctl ? '' : 'disabled'}>${d.running ? '■ Desligar (uma Ação)' : '▶ Ligar (uma Ação)'}</button><button data-act="vbasic" ${ctl ? '' : 'disabled'}>Condução básica (DV 10)</button>${d.nos ? `<button data-act="vnos" ${ctl ? '' : 'disabled'}>NOS (${d.nos} hoje)</button>` : ''}</div>
      <h4 class="cprh4">MANOBRAS <small>gastam a Ação e a Ação de Movimento; falhar = perde o controle</small></h4><div class="row wrap">${MANEUVERS.filter(([nm]) => d.type === 'air' || !/aéreo/.test(nm)).map(([nm, dv]) => `<button data-act="vman" data-n="${esc(nm)}" data-dv="${dv}" ${ctl ? '' : 'disabled'}>${esc(nm)} (DV ${dv})</button>`).join('')}</div>
      <div class="row wrap"><button data-act="vram" class="danger" ${ctl ? '' : 'disabled'} title="Mire o token atingido (pedestre, cobertura ou veículo)">💥 Bater / atropelar (6d6)</button>${(d.upgrades || []).includes('tira_pregos') ? `<button data-act="vspike" ${ctl ? '' : 'disabled'}>Soltar tira de pregos</button>` : ''}<button data-act="vlose">Perdeu o controle</button></div></section>
    ${mounted.length ? `<section><h3>ARMAS MONTADAS <small>o motorista dispara com a Ação · não recarregam em movimento</small></h3>${mounted.map((x, i) => `<div class="card"><div class="row"><b class="grow">${esc(x.name)}</b><small>${x.dmg}${x.mag ? ` · ${x.mag} tiros` : ''}</small><button data-act="vfire" data-i="${i}" ${ctl ? '' : 'disabled'}>Disparar</button></div></div>`).join('')}</section>` : ''}
    ${passengers.length ? `<section><h3>PASSAGEIROS</h3><p class="hint">Atacam normalmente com as próprias armas (inclusive pela janela). Podem esquivar do que miraria neles, como a pé; o vidro não dá cobertura${d.glass ? ` — aqui dá: Vidro Blindado ${d.glass} HP` : ''}.${gunSeat(d) && occ[gunSeat(d)] ? ` ${esc(occ[gunSeat(d)].name)} opera a Arma Pesada Montada (arma de duas mãos; recarrega em movimento).` : ''}</p>
      <div class="row wrap">${passengers.map(([s, x]) => `<span class="vpass">${esc(x.name)} <small>${seatName(a, s)}</small></span>`).join('')}</div></section>` : ''}
    <section><h3>DANO E REPAROS</h3><div class="row"><input type="number" class="n" id="vdmg-${a.id}" placeholder="0"><button data-act="vhurt">Dano (−SP)</button><button data-act="vweak">No ponto fraco (×2)</button><button data-act="vfix">Reparar</button></div>
      <p class="hint">Ponto fraco: Disparo Concentrado (−8); o que passa do SP vale ×2. Reparo com Tecnologia de Veículos (Terrestres/Marítimos/Aeronaves). Sem PDE o veículo está destruído: não anda nem serve de cobertura.</p></section>
    <section><h3>REGRAS</h3><ul class="rules">${VEHICLE_RULES.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></section>
    <section><h3>NOTAS</h3><textarea data-path="data.notes" rows="3">${esc(d.notes || '')}</textarea></section>`;
}

/** Escolher quem senta num assento. */
async function seatDialog(v, s) {
  const { cask } = await import('./cpr-ui.js');
  const occ = occupants(v), cur = occ[s];
  const people = Object.values(S.world.actors).filter((x) => isCPRPerson(x) && !x.data?.dead && (isGM() || canControl(x)));
  if (cur && !(isGM() || canControl(cur))) return toast(`${cur.name} está neste lugar`, 'err');
  if (!people.length) return toast('Nenhum personagem seu para sentar', 'err');
  const ans = await cask(`<h3>${esc(seatName(v, s).toUpperCase())} — ${esc(v.name)}</h3>
    <div class="plist">${people.map((x) => { const r = rideOf(x); return `<button class="pitem ${cur?.id === x.id ? 'on' : ''}" data-v="${x.id}"><b>${esc(x.name)}</b><small>${r ? (r.v.id === v.id ? `já está aqui: ${seatName(v, r.s)}` : `em ${esc(r.v.name)}`) : 'a pé'}${s === 'd' && x.data ? ` · REF + ${SKILL[v.data.skill || 'dirigir']?.n} ${derived(x).stat('ref') + derived(x).lvl(v.data.skill || 'dirigir')}` : ''}</small></button>`; }).join('')}</div>
    <div class="row end">${cur ? '<button class="danger" data-v="__out">Esvaziar o assento</button>' : ''}<button class="ghost" data-x="1">Cancelar</button></div>`);
  if (!ans) return;
  if (ans.v === '__out') return leave(cur);
  const a = S.world.actors[ans.v];
  if (a && cur?.id !== a.id) sit(v, s, a);
}

export async function vehAct(w, v, b) {
  const d = v.data, ds = b.dataset, dr = driverOf(v);
  const skill = d.skill || 'dirigir';
  switch (ds.act) {
    case 'vtab': w.vtab = ds.t; return emit('actor', v.id, 'ui');
    case 'vzone': w.vz = w.vz === ds.z ? '' : ds.z; return emit('actor', v.id, 'ui');
    case 'vseat': return seatDialog(v, ds.seat);
    case 'vout': { const a = S.world.actors[ds.a]; if (a) leave(a); return; }
    case 'vstart': {
      const on2 = !d.running;
      set(v, 'data.running', on2);
      say(v, on2 ? `${dr?.name || 'O motorista'} liga o veículo: vai para o topo da iniciativa, usa o MOVE ${d.move} do veículo e não usa mais Ações de Movimento.` : 'o veículo é desligado.');
      if (on2 && S.world.combat?.active && isGM()) {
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
    case 'vman': return cprCheck(dr, { stat: 'ref', skill, vs: 'dv', dv: +ds.dv, label: `${ds.n}: ${v.name}`, sub: 'Gasta a Ação e a Ação de Movimento. Falhar: perde o controle; o Mestre decide o movimento e, se bater, conta como batida.' });
    case 'vlose': return say(v, 'PERDE O CONTROLE: o Mestre decide o movimento deste turno; se bater em algo, é uma batida (6d6 e Traumatismo Cervical para todos).');
    case 'vnos': set(v, 'data.nos', Math.max(0, (+d.nos || 0) - 1)); set(v, 'data.nosRound', S.world.combat?.active ? S.world.combat.round : -1); return say(v, 'usa NOS: o motorista troca a Ação por mais uma Ação de Movimento.');
    case 'vspike': return say(v, 'solta a TIRA DE PREGOS: todo veículo com pneus que passar testa Dirigir DV 17 ou sofre 4d6 no ponto fraco (o que passar do SP × 2).');
    case 'vram': return ram(v, dr);
    case 'vfire': {
      const ws = vehWeapons(v), wp = ws[+ds.i];
      const { allWeapons } = await import('./cpr.js');
      const idx = allWeapons(dr).findIndex((x) => x._src === 'veh' && x.name === wp.name);
      return cprAttack(dr, idx);
    }
    case 'vupdel': return uninstall(v, +ds.i);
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
/** Seleção de upgrade na zona (select). */
export function vehSheetChange(v, el) {
  if (!el.dataset.vupz || !el.value) return false;
  install(v, el.value);
  return true;
}
function install(v, id) {
  const d = v.data, u = UPG[id];
  if (!u || !canWriteVeh(v)) return;
  const owner = S.world.actors[d.owner];
  const why = whyNot(v, u, owner?.data?.role === 'nomad' ? +owner.data.rank || 0 : 0);
  if (why) return toast(`${u.n}: ${why}`, 'err');
  set(v, 'data.upgrades', [...(d.upgrades || []), id]);
  if (u.sp) { set(v, 'data.spBase', +d.sp || 0); set(v, 'data.sp', Math.max(+d.sp || 0, u.sp)); }
  if (u.sdp) set(v, 'data.sdp', { cur: (+d.sdp?.cur || 0) + u.sdp, max: (+d.sdp?.max || 0) + u.sdp });
  if (u.seats && typeof d.seats === 'number') set(v, 'data.seats', d.seats + u.seats);
  if (u.nos) set(v, 'data.nos', (+d.nos || 0) + 1);
  if (id === 'vidro_blindado') set(v, 'data.glass', d.glass ? 30 : 15);
  say(v, `recebe o upgrade ${u.n}.`);
}
function uninstall(v, i) {
  const d = v.data, list = [...(d.upgrades || [])], id = list[i], u = UPG[id];
  if (!canWriteVeh(v)) return;
  list.splice(i, 1);
  const deps = list.filter((x) => UPG[x]?.req === id);
  if (deps.length && !list.includes(id) && !confirm(`${deps.map((x) => UPG[x].n).join(', ')} exige ${u?.n}. Remover mesmo assim?`)) return;
  set(v, 'data.upgrades', list);
  if (!u) return;
  if (u.sp && !list.includes(id)) set(v, 'data.sp', +d.spBase || 0);
  if (u.sdp) set(v, 'data.sdp', { cur: Math.max(0, (+d.sdp?.cur || 0) - u.sdp), max: Math.max(1, (+d.sdp?.max || 0) - u.sdp) });
  if (u.seats && typeof d.seats === 'number') {
    const n = Math.max(1, d.seats - u.seats);
    set(v, 'data.seats', n);
    // quem estava nos assentos que sumiram desce
    const keep = new Set(seatIds({ ...d, seats: n }));
    for (const [s, a] of Object.entries(occupants(v))) if (!keep.has(s) && (isGM() || canControl(a))) leave(a);
  }
  if (u.nos) set(v, 'data.nos', Math.max(0, (+d.nos || 0) - 1));
  if (id === 'vidro_blindado') set(v, 'data.glass', list.includes('vidro_blindado') ? 15 : 0);
  say(v, `tem o upgrade ${u.n} removido.`);
}

/** Batida (p. 192): o veículo e o alvo sofrem 6d6; todo mundo envolvido sofre Traumatismo Cervical. */
async function ram(v, dr) {
  const d = v.data;
  const { V } = await import('./iso.js');
  const sc = viewScene();
  const tgt = sc?.tokens[V.target];
  const ta = tgt && S.world.actors[tgt.actor];
  const plow = (d.upgrades || []).includes('implemento');
  const round = S.world.combat?.active ? S.world.combat.round : -1;
  const nos = plow && d.nosRound === round && round >= 0;
  say(v, `BATE${ta ? ` em ${ta.name}` : ''}! O veículo e o alvo sofrem 6d6${nos ? ' (+2d6 do NOS com Implemento)' : ''}; todos os envolvidos sofrem Traumatismo Cervical.${ta && ta.kind !== 'cveh' ? ' A pé, o alvo pode esquivar com DEX + Evasão DV 13 (e, se conseguir, pode ficar em cima do veículo).' : ''}${plow ? ' Implemento de Combate (batida de frente): este veículo não sofre dano e seus ocupantes não se ferem.' : ''} Se o alvo (cobertura/veículo) não chegar a 0, o veículo para.`);
  const me = tokensOf(v)[0];
  roll(dr, { label: `Batida — ${v.name}`, expr: `6d6${nos ? '+2d6' : ''}`, meta: { cdmg: { scene: sc?.id, from: me?.id, to: tgt?.id, target: ta?.name || '', loc: 'body', mult: 1, attacker: dr.id, ram: true, fx: {} } } });
  if (!plow) roll(dr, { label: `Batida — dano no próprio ${v.name}`, expr: '6d6', meta: { cdmg: { scene: sc?.id, to: me?.id, target: v.name, loc: 'body', mult: 1, ram: true, fx: {} } } });
  // ocupantes: os deste veículo (sem Implemento) e os do veículo atingido
  const hurt = [...(plow ? [] : Object.values(occupants(v))), ...(ta?.kind === 'cveh' ? Object.values(occupants(ta)) : [])];
  if (hurt.length) send('chat', { actor: v.name, img: v.img || '', text: `Traumatismo Cervical (+5 direto no HP) para: ${hurt.map((x) => x.name).join(', ')}.`, meta: { vcrash: hurt.map((x) => x.id) } });
}
/** O Mestre aplica a lesão da batida em quem estava dentro (ele pode escrever em todas as fichas). */
function onChat(m) {
  if (!m.meta?.vcrash || !isGM() || Date.now() - (m.ts || 0) > 15000) return;
  for (const id of m.meta.vcrash) { const a = S.world.actors[id]; if (a) crashInjury(a, 'batida'); }
}

export function initVeh() {
  on('tokens', followVehicles);
  on('reset', () => { lastPos.clear(); sent.clear(); });
  on('chat', onChat);
}
export { fits, UPG };

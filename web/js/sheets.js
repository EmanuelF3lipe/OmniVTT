// Fichas de Piloto, Mech e NPC — janelas flutuantes, editáveis e sincronizadas.
// Os campos seguem a ficha oficial do LANCER (piloto + mech), com automações de regra.
import { S, on, send, isGM, canControl, canViewActor } from './net.js';
import { $, $$, esc, clamp, getPath, setPath, uploadImage, pickFile, toast, topZ } from './util.js';
import { pick, toWeapon, toSystem, toTalent, frameData, getComp } from './compendium.js';
import { V } from './iso.js';
import { openVoice } from './voice.js';
import { viewScene } from './net.js';
import { isSOActor, soSheetHTML, soSheetTitle, soAct, soOnChange } from './shadowops.js';
import { isCPRActor, cprSheetHTML, cprSheetTitle, cprAct, cprOnChange, cprSheetChange } from './cpr.js';
import { isDNDActor } from './dnd.js';
import { dndSheetHTML, dndSheetTitle, dndAct, dndOnChange, dndSheetChange } from './dnd-sheet.js';

const wins = new Map();


// ------------------------------------------------------------ modelos
const hase = () => ({ hull: 0, agi: 0, sys: 0, eng: 0 });
export function defaults(kind) {
  if (kind === 'pilot')
    return {
      accent: '#4aa3ff', callsign: '', background: '', player: '', ll: 0, hase: hase(),
      hp: { cur: 6, max: 6 }, armor: 0, evasion: 10, edef: 10, speed: 4,
      skills: [{ name: '', bonus: 2 }], talents: [], licenses: [], bonuses: [],
      parmor: '', pweapons: [], gear: [], counters: [], notes: '',
    };
  const npc = kind === 'npc';
  return {
    accent: npc ? '#e0483a' : '#4aa3ff', frame: '', manufacturer: '', size: 1, pilot: null, tier: 1,
    hase: hase(), grit: 0,
    structure: { cur: npc ? 1 : 4, max: npc ? 1 : 4 }, stress: { cur: npc ? 1 : 4, max: npc ? 1 : 4 },
    hp: { cur: 10, max: 10 }, heat: { cur: 0, max: 6 }, repairs: { cur: 4, max: 4 },
    armor: 0, overshield: 0, burn: 0, evasion: 8, edef: 8, speed: 4, sensors: 10, tech: 0, save: 10, sp: 5,
    overcharge: 0, corePower: true,
    weapons: [], systems: [], traits: [], core: { name: '', desc: '' }, coreBonus: '', counters: [], notes: '',
  };
}

const TPL = {
  skills: { name: '', bonus: 2 },
  talents: { name: '', rank: 1, desc: '' },
  licenses: { name: '', rank: 1 },
  bonuses: { name: '', desc: '' },
  pweapons: { name: '', range: '', damage: '', tags: '' },
  gear: { name: '', desc: '' },
  counters: { name: '', cur: 0, max: 0 },
  weapons: { name: '', mount: 'Main', type: '', range: '', damage: '', tags: '', notes: '', loaded: true, destroyed: false },
  systems: { name: '', sp: 1, tags: '', desc: '', destroyed: false },
  traits: { name: '', desc: '' },
};
const MOUNTS = ['Main', 'Heavy', 'Aux', 'Aux/Aux', 'Main/Aux', 'Flex', 'Superheavy', 'Integrado'];
const OC = ['1', '1d3', '1d6', '1d6+4'];
const HASE = [['hull', 'HULL'], ['agi', 'AGILITY'], ['sys', 'SYSTEMS'], ['eng', 'ENGINEERING']];

// --------------------------------------------------- blocos de formulário
const g = (a, p, d = '') => getPath(a, p) ?? d;
const txt = (a, p, ph = '', cls = '') => `<input type="text" data-path="${p}" value="${esc(g(a, p))}" placeholder="${esc(ph)}" class="${cls}">`;
const num = (a, p, cls = '') => `<input type="number" data-path="${p}" value="${esc(g(a, p, 0))}" class="${cls}">`;
const area = (a, p, ph = '', rows = 2) => `<textarea data-path="${p}" rows="${rows}" placeholder="${esc(ph)}">${esc(g(a, p))}</textarea>`;
const chk = (a, p, label) => `<label class="chk"><input type="checkbox" data-path="${p}" ${g(a, p, false) ? 'checked' : ''}><span>${label}</span></label>`;
const stat = (a, p, label) => `<label class="stat"><span>${label}</span>${num(a, p)}</label>`;
const sel = (a, p, opts) => `<select data-path="${p}">${opts.map((o) => `<option ${g(a, p) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
const del = (p, i) => `<button class="x" data-act="del" data-path="${p}" data-i="${i}" title="Remover">✕</button>`;

function meter(a, p, label, color) {
  const c = +g(a, p + '.cur', 0), m = +g(a, p + '.max', 1) || 1;
  return `<div class="meter" style="--p:${clamp((c / m) * 100, 0, 100)}%;--c:${color}"><span>${label}</span>
    <div>${num(a, p + '.cur')}<i>/</i>${num(a, p + '.max')}</div><b></b></div>`;
}
function pips(a, p, label, color) {
  const c = +g(a, p + '.cur', 0), m = clamp(+g(a, p + '.max', 4), 0, 12);
  let h = '';
  for (let i = 1; i <= m; i++) h += `<button data-act="pip" data-path="${p}.cur" data-v="${i}" class="${i <= c ? 'on' : ''}"></button>`;
  return `<div class="pips" style="--c:${color}"><span>${label}</span><div class="pp">${h}</div><label class="mx">máx ${num(a, p + '.max')}</label></div>`;
}
function list(a, path, title, row, addLabel = '+ adicionar', comp = '') {
  const arr = g(a, path, []) || [];
  const key = path.split('.').pop();
  return `<section><h3>${title}<button data-act="add" data-path="${path}" data-tpl="${key}">${addLabel}</button>${comp ? `<button class="cmp" data-act="comp" data-kind="${comp}" data-path="${path}">📖 compêndio</button>` : ''}</h3>
    ${arr.map((it, i) => row(`${path}.${i}`, i, it)).join('') || '<p class="empty">— vazio —</p>'}</section>`;
}
const counters = (a) =>
  list(a, 'data.counters', 'CONTADORES PERSONALIZADOS', (p, i) =>
    `<div class="row">${txt(a, p + '.name', 'Nome (ex.: munição, cargas)', 'grow')}${num(a, p + '.cur', 'n')}<i>/</i>${num(a, p + '.max', 'n')}${del('data.counters', i)}</div>`);

function head(a, sub) {
  const users = Object.values(S.world.users);
  const owner = isGM()
    ? `<label class="fld"><span>DONO</span><select data-path="owner" data-nullable="1"><option value="">— Mestre —</option>${users
        .filter((u) => u.role !== 'gm')
        .map((u) => `<option value="${u.id}" ${a.owner === u.id ? 'selected' : ''}>${esc(u.name)}</option>`)
        .join('')}</select></label>`
    : '';
  return `<div class="head">
    <div class="portrait" data-act="img" title="Clique para trocar a imagem" style="${a.img ? `background-image:url('${esc(a.img)}')` : ''}">${a.img ? '' : '<span>IMAGEM</span>'}</div>
    <div class="hmain">
      <input type="text" class="title" data-path="name" value="${esc(a.name)}" placeholder="NOME">
      <div class="grid2">${sub}</div>
      <div class="row">${owner}<label class="fld"><span>COR</span><input type="color" data-path="data.accent" value="${esc(g(a, 'data.accent', '#4aa3ff'))}"></label>
      ${a.img ? '<button data-act="noimg">remover imagem</button>' : ''}</div>
    </div></div>`;
}
const fld = (label, inner) => `<label class="fld"><span>${label}</span>${inner}</label>`;
const tabs = (w, defs) =>
  `<nav class="stabs">${defs.map(([k, n]) => `<button data-act="tab" data-tab="${k}" class="${w.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;

function haseBlock(a, hints) {
  return `<section><h3>HASE <small>clique para rolar d20 + atributo</small></h3><div class="hase">${HASE.map(
    ([k, n]) => `<div class="hs"><button data-act="hase" data-k="${k}" data-n="${n}">${n}</button>${num(a, 'data.hase.' + k)}${hints ? `<small>${hints[k]}</small>` : ''}</div>`,
  ).join('')}</div></section>`;
}

// -------------------------------------------------------------- piloto
function pilotHTML(a, w) {
  const d = a.data;
  const grit = Math.ceil((+d.ll || 0) / 2);
  const mechs = Object.values(S.world.actors).filter((m) => m.kind === 'mech' && m.data?.pilot === a.id);
  let body = '';
  if (w.tab === 'perfil') {
    body = `
    <section><div class="stats">
      ${meter(a, 'data.hp', 'HP', '#5fd67a')}
      ${stat(a, 'data.armor', 'ARMOR')}${stat(a, 'data.evasion', 'EVASION')}${stat(a, 'data.edef', 'E-DEF')}${stat(a, 'data.speed', 'SPEED')}
      <div class="stat ro"><span>GRIT</span><b>+${grit}</b></div>
    </div>
    <div class="row dmg"><input type="number" class="n" id="dmg-${a.id}" placeholder="0" min="0"><button data-act="dmg">Aplicar dano</button>
      <label class="chk"><input type="checkbox" id="ap-${a.id}"><span>AP</span></label>
      <label class="chk"><input type="checkbox" id="res-${a.id}"><span>Resistência</span></label></div></section>
    ${haseBlock(a)}
    ${list(a, 'data.skills', 'GATILHOS (SKILL TRIGGERS)', (p, i) =>
      `<div class="row">${txt(a, p + '.name', 'Gatilho', 'grow')}<span class="plus">+</span>${num(a, p + '.bonus', 'n')}<button data-act="skill" data-i="${i}">Rolar</button>${del('data.skills', i)}</div>`, '+ adicionar', 'skills')}
    ${list(a, 'data.talents', 'TALENTOS', (p, i, it) =>
      `<div class="card"><div class="row">${txt(a, p + '.name', 'Talento', 'grow')}<div class="rank">${[1, 2, 3]
        .map((r) => `<button data-act="rank" data-path="${p}.rank" data-v="${r}" class="${r <= (+it.rank || 0) ? 'on' : ''}">${'I'.repeat(r)}</button>`)
        .join('')}</div>${del('data.talents', i)}</div>${area(a, p + '.desc', 'Efeitos dos ranks', 4)}</div>`, '+ adicionar', 'talents')}
    ${list(a, 'data.licenses', 'LICENÇAS', (p, i) =>
      `<div class="row">${txt(a, p + '.name', 'Fabricante / Frame', 'grow')}<span class="plus">RANK</span>${num(a, p + '.rank', 'n')}${del('data.licenses', i)}</div>`)}
    ${list(a, 'data.bonuses', 'BÔNUS DE NÚCLEO (CORE BONUSES)', (p, i) =>
      `<div class="card"><div class="row">${txt(a, p + '.name', 'Bônus', 'grow')}${del('data.bonuses', i)}</div>${area(a, p + '.desc', 'Efeito')}</div>`, '+ adicionar', 'bonuses')}`;
  } else if (w.tab === 'equip') {
    body = `
    <section><h3>ARMADURA</h3>${area(a, 'data.parmor', 'Armadura de piloto e efeitos')}</section>
    ${list(a, 'data.pweapons', 'ARMAS DE PILOTO', (p, i) =>
      `<div class="card"><div class="row">${txt(a, p + '.name', 'Arma', 'grow')}${del('data.pweapons', i)}</div>
       <div class="grid3">${fld('ALCANCE', txt(a, p + '.range', 'ex.: 5'))}${fld('DANO', txt(a, p + '.damage', 'ex.: 1d6'))}${fld('TAGS', txt(a, p + '.tags'))}</div>
       <div class="row"><button data-act="pattack" data-i="${i}">Atacar</button><button data-act="pdamage" data-i="${i}">Dano</button><button data-act="pdamage" data-i="${i}" data-crit="1">Crítico</button></div></div>`)}
    ${list(a, 'data.gear', 'EQUIPAMENTO', (p, i) =>
      `<div class="card"><div class="row">${txt(a, p + '.name', 'Item', 'grow')}${del('data.gear', i)}</div>${area(a, p + '.desc', 'Descrição')}</div>`, '+ adicionar', 'gear')}
    ${counters(a)}
    <section><h3>MECHS DESTE PILOTO</h3>${mechs.map((m) => `<button data-act="open" data-id="${m.id}">${esc(m.name)}</button>`).join(' ') || '<p class="empty">Vincule um mech a este piloto pela ficha do mech.</p>'}</section>`;
  } else {
    body = `<section><h3>HISTÓRIA &amp; ANOTAÇÕES</h3>${area(a, 'data.notes', 'Histórico, aparência, contatos, objetivos…', 18)}</section>`;
  }
  return `${head(a, `${fld('CALLSIGN', txt(a, 'data.callsign'))}${fld('BACKGROUND', txt(a, 'data.background'))}${fld('JOGADOR', txt(a, 'data.player'))}${fld('LICENSE LEVEL', num(a, 'data.ll'))}`)}
    ${tabs(w, [['perfil', 'PERFIL'], ['equip', 'EQUIPAMENTO'], ['notas', 'NOTAS']])}<div class="tabbody">${body}</div>`;
}

// ---------------------------------------------------------- mech / npc
function mechHTML(a, w) {
  const d = a.data;
  const npc = a.kind === 'npc';
  const pilots = Object.values(S.world.actors).filter((p) => p.kind === 'pilot');
  const hs = d.hase || hase();
  const hints = {
    hull: `+${hs.hull * 2} HP · +${Math.floor(hs.hull / 2)} reparo`,
    agi: `+${hs.agi} evasão · +${Math.floor(hs.agi / 2)} vel.`,
    sys: `+${hs.sys} e-def/tech · +${Math.floor(hs.sys / 2)} SP`,
    eng: `+${hs.eng} calor · +${Math.floor(hs.eng / 2)} usos`,
  };
  const heat = +d.heat?.cur || 0, cap = +d.heat?.max || 1;
  const dz = heat >= Math.ceil(cap / 2) && heat > 0;
  const oc = clamp(+d.overcharge || 0, 0, 3);
  const spUsed = (d.systems || []).reduce((s, x) => s + (+x.sp || 0), 0);
  let body = '';
  if (w.tab === 'status') {
    body = `
    <section><div class="vitals">
      <div class="vcol">${pips(a, 'data.structure', 'STRUCTURE', '#e8edf2')}${meter(a, 'data.hp', 'HP', '#5fd67a')}</div>
      <div class="vcol">${pips(a, 'data.stress', 'STRESS', '#ff9a3c')}${meter(a, 'data.heat', 'HEAT', '#ff9a3c')}</div>
    </div>
    ${dz ? '<div class="alert">DANGER ZONE — calor em metade ou mais da capacidade</div>' : ''}
    <div class="row dmg">
      <input type="number" class="n" id="dmg-${a.id}" placeholder="0" min="0"><button data-act="dmg">Aplicar dano</button>
      <label class="chk"><input type="checkbox" id="ap-${a.id}"><span>AP</span></label>
      <label class="chk"><input type="checkbox" id="res-${a.id}"><span>Resistência</span></label>
      <span class="sep"></span>
      <input type="number" class="n" id="heat-${a.id}" placeholder="0" min="0"><button data-act="heat">Aplicar calor</button>
    </div>
    <div class="stats">
      ${stat(a, 'data.armor', 'ARMOR')}${stat(a, 'data.overshield', 'OVERSHIELD')}${stat(a, 'data.burn', 'BURN')}
      ${stat(a, 'data.evasion', 'EVASION')}${stat(a, 'data.edef', 'E-DEF')}${stat(a, 'data.speed', 'SPEED')}
      ${stat(a, 'data.sensors', 'SENSORS')}${stat(a, 'data.save', 'SAVE TGT')}${stat(a, 'data.grit', npc ? 'ATK BONUS' : 'ATK (GRIT)')}${stat(a, 'data.tech', 'TECH ATK')}
      ${npc ? stat(a, 'data.activations', 'ATIVAÇÕES') : meter(a, 'data.repairs', 'REPAIR CAP', '#7fd3ff')}
    </div></section>
    ${haseBlock(a, npc ? null : hints)}
    <section><h3>AÇÕES</h3><div class="acts">
      <button data-act="tech">Ataque Tech</button>
      <button data-act="structure">Checagem de Estrutura</button>
      <button data-act="overheat">Checagem de Superaquecimento</button>
      ${npc ? '' : `<button data-act="oc" title="Ação rápida extra ao custo de calor">Overcharge <b>${OC[oc]}</b> calor</button><button data-act="ocreset" class="ghost">zerar overcharge</button>`}
      <button data-act="cool" title="Estabilizar: zera o calor (e encerra Exposed)">Estabilizar: resfriar</button>
      ${npc ? '' : '<button data-act="patch" title="Estabilizar: gasta 1 reparo e restaura todo o HP">Estabilizar: reparar</button>'}
      <button data-act="burncheck" title="Fim do turno: teste de ENGINEERING; falhou, sofre o dano de Burn">Teste de Burn</button>
      <button data-act="fullrepair" class="ghost">Reparo completo</button>
    </div>
    ${npc ? '' : `<div class="row">${chk(a, 'data.corePower', 'CORE POWER disponível')}</div>`}</section>
    ${list(a, 'data.traits', npc ? 'CARACTERÍSTICAS' : 'TRAÇOS DO FRAME', (p, i) =>
      `<div class="card"><div class="row">${txt(a, p + '.name', 'Traço', 'grow')}${del('data.traits', i)}</div>${area(a, p + '.desc', 'Efeito')}</div>`)}
    ${npc ? '' : `<section><h3>CORE SYSTEM</h3>${txt(a, 'data.core.name', 'Nome do sistema de núcleo')}${area(a, 'data.core.desc', 'Passivo / ativo', 3)}
      <h3 class="mt">CORE BONUS</h3>${area(a, 'data.coreBonus', 'Bônus de núcleo aplicados a este mech')}</section>`}`;
  } else if (w.tab === 'armas') {
    body = (d.mounts ? `<div class="alert info">MOUNTS DO FRAME: ${esc(d.mounts)}</div>` : '') + list(a, 'data.weapons', npc ? 'ARMAS' : 'MOUNTS &amp; ARMAS', (p, i, it) =>
      `<div class="card ${it.destroyed ? 'dead' : ''}">
        <div class="row">${txt(a, p + '.name', 'Nome da arma', 'grow strong')}${sel(a, p + '.mount', MOUNTS)}${del('data.weapons', i)}</div>
        <div class="grid4">${fld('TIPO', txt(a, p + '.type', 'ex.: Main Rifle'))}${fld('ALCANCE', txt(a, p + '.range', 'ex.: 10'))}${fld('DANO', txt(a, p + '.damage', 'ex.: 1d6+2'))}${fld('TAGS', txt(a, p + '.tags', 'ex.: AP, Reliable 2'))}</div>
        ${npc ? `<div class="row">${fld('BÔNUS DE ATAQUE', num(a, p + '.atk'))}${fld('PRECISÃO BASE', num(a, p + '.acc'))}<span class="grow"></span></div>` : ''}
        ${area(a, p + '.notes', 'Efeitos')}
        <div class="row"><button data-act="attack" data-i="${i}">Atacar</button><button data-act="damage" data-i="${i}">Dano</button><button data-act="damage" data-i="${i}" data-crit="1">Crítico</button>
          <span class="grow"></span>${chk(a, p + '.loaded', 'Carregada')}${chk(a, p + '.destroyed', 'Destruída')}</div>
      </div>`, '+ arma', 'weapons');
  } else if (w.tab === 'sist') {
    body = `<section><div class="stats">${stat(a, 'data.sp', 'SP TOTAL')}<div class="stat ro ${spUsed > (+d.sp || 0) ? 'bad' : ''}"><span>SP USADO</span><b>${spUsed}</b></div></div></section>
    ${list(a, 'data.systems', 'SISTEMAS', (p, i, it) =>
      `<div class="card ${it.destroyed || it.used ? 'dead' : ''}">
        <div class="row">${txt(a, p + '.name', 'Nome do sistema', 'grow strong')}<span class="plus">SP</span>${num(a, p + '.sp', 'n')}${del('data.systems', i)}</div>
        ${fld('TAGS', txt(a, p + '.tags', 'ex.: Limited 2, Quick Tech'))}
        ${area(a, p + '.desc', 'Efeitos')}
        <div class="row">${/Recharge\s*\d/i.test(it.tags || '') ? `${chk(a, p + '.used', 'Usado — aguardando recarga')}<button data-act="recharge" data-i="${i}">Rolar recarga</button>` : ''}<span class="grow"></span>${chk(a, p + '.destroyed', 'Destruído')}</div>
      </div>`, '+ sistema', 'systems')}
    ${counters(a)}`;
  } else {
    body = `<section><h3>ANOTAÇÕES</h3>${area(a, 'data.notes', npc ? 'Táticas, comportamento, saque…' : 'Aparência, histórico de combate, modificações…', 18)}</section>`;
  }
  const sub = npc
    ? `${fld('CLASSE', txt(a, 'data.frame', 'ex.: Assault'))}${fld('TEMPLATE', txt(a, 'data.manufacturer', 'ex.: Veteran'))}${fld('TIER', num(a, 'data.tier'))}${fld('SIZE', `<select data-path="data.size" data-num="1">${[0.5, 1, 2, 3, 4].map((s) => `<option value="${s}" ${+d.size === s ? 'selected' : ''}>${s === 0.5 ? '1/2' : s}</option>`).join('')}</select>`)}${fld('TIPO', `<select data-path="data.rank">${[['', 'Comum'], ['important', '◆ NPC importante'], ['boss', '★ Boss']].map(([k, n]) => `<option value="${k}" ${(d.rank || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${d.rank ? fld('FALAS', '<button data-act="voice">🎙 Editar falas…</button>') : ''}`
    : `${fld('FRAME', `<div class="row tight">${txt(a, 'data.frame', 'ex.: Everest')}<button data-act="frame" title="Escolher frame do compêndio: preenche atributos, traços e core system">📖</button></div>`)}${fld('FABRICANTE', txt(a, 'data.manufacturer', 'ex.: GMS'))}
       ${fld('SIZE', `<select data-path="data.size" data-num="1">${[0.5, 1, 2, 3, 4].map((s) => `<option value="${s}" ${+d.size === s ? 'selected' : ''}>${s === 0.5 ? '1/2' : s}</option>`).join('')}</select>`)}
       ${fld('PILOTO', `<div class="row tight"><select data-path="data.pilot" data-nullable="1"><option value="">— nenhum —</option>${pilots
         .map((p) => `<option value="${p.id}" ${d.pilot === p.id ? 'selected' : ''}>${esc(p.name)}</option>`)
         .join('')}</select><button data-act="sync" title="Copia HASE e Grit do piloto">sincronizar</button></div>`)}`;
  return `${head(a, sub)}${tabs(w, [['status', 'STATUS'], ['armas', 'ARMAS'], ['sist', 'SISTEMAS'], ['notas', 'NOTAS']])}<div class="tabbody">${body}</div>`;
}

// ------------------------------------------------------------ rolagens
const set = (a, path, value) => send('actor.set', { id: a.id, path, value });
const say = (a, text) => send('chat', { text, actor: a.name });
const roll = (a, o) => send('roll', { actor: a.name, img: a.img || '', ...o });

/** Dados do ataque contra o token mirado (clique direito num token): quem atira, quem recebe e a defesa. */
/** Escolhe a animação pelo tipo da arma (como o Lancer Weapon FX faz por arma). */
function fxKind(wp, tech) {
  if (tech) return 'tech';
  const n = `${wp?.name || ''} ${wp?.type || ''} ${wp?.tags || ''}`.toLowerCase();
  const dmg = (wp?.damage || '').toLowerCase(), rng = (wp?.range || '').toLowerCase();
  if (/nexus|swarm|drone|hive/.test(n)) return 'swarm';
  if (/flame|pyro|napalm|incinerat|thermal|plasma torch/.test(n) || (/burn/.test(dmg) && /cone|line/.test(rng))) return 'flame';
  if (/melee|blade|sword|axe|knife|hammer|fist|claw|chain|spear|pick|maul|whip|saw|torch|shield/.test(n) || (/threat/.test(rng) && !/range|line|cone|blast/.test(rng))) return 'melee';
  if (/launcher|missile|rocket|seeking|torpedo/.test(n)) return 'missile';
  if (/cannon|howitzer|mortar|artillery|bombard|siege/.test(n) || /blast/.test(rng) || /explosive/.test(dmg)) return 'cannon';
  if (/energy/.test(dmg) || /laser|beam|plasma|lance|rail|arc|annihilat/.test(n)) return 'laser';
  return 'kinetic';
}
function atkMeta(a, tech, wp) {
  const sc = viewScene();
  const to = sc?.tokens[V.target];
  if (!to) return undefined;
  const tokens = Object.values(sc.tokens);
  const from = (sc.tokens[V.sel]?.actor === a.id && sc.tokens[V.sel]) || tokens.find((t) => t.actor === a.id);
  const ta = S.world.actors[to.actor];
  const def = +(tech ? ta?.data?.edef : ta?.data?.evasion);
  if (!Number.isFinite(def)) return undefined;
  return { atk: { scene: sc.id, from: from?.id || null, to: to.id, def, tech: !!tech, target: ta.name, fx: fxKind(wp, tech) } };
}
function dmgMeta(tags) {
  const sc = viewScene();
  const to = sc?.tokens[V.target];
  const ta = to && S.world.actors[to.actor];
  return ta ? { dmg: { scene: sc.id, to: to.id, target: ta.name, ap: /\bAP\b/.test(tags || '') } } : undefined;
}

/** Diálogo de rolagem com Precisão / Dificuldade. */
const WCATS = ['melee', 'ranged', 'cqb', 'rifle', 'launcher', 'cannon', 'nexus', 'auxiliary', 'main', 'heavy', 'superheavy', 'drone', 'grenade', 'mine', 'loading', 'ordnance', 'smart', 'seeking', 'overkill', 'thrown'];

/**
 * O que pode mudar este ataque: situação (condições do atacante e do alvo, tags da arma) e os
 * talentos e core bonuses do piloto que citam este tipo de arma. Cada item vira uma linha no diálogo.
 */
async function rollMods(a, wp, tech) {
  const mods = [];
  const sc = viewScene();
  const tks = sc ? Object.values(sc.tokens) : [];
  const me = (sc?.tokens[V.sel]?.actor === a.id && sc.tokens[V.sel]) || tks.find((t) => t.actor === a.id);
  const tgt = sc?.tokens[V.target];
  const mc = me?.conds || [], tc = tgt?.conds || [];
  const wtxt = `${wp?.name || ''} ${wp?.type || ''} ${wp?.mount || ''} ${wp?.tags || ''} ${wp?.range || ''}`.toLowerCase();
  const melee = !tech && (/melee/.test(wtxt) || (/threat/.test(wtxt) && !/range \d/.test(wtxt)));

  // ---- situação
  if (/\binaccurate\b/.test(wtxt)) mods.push({ label: 'Arma INACCURATE', acc: -1, on: true });
  else if (/\baccurate\b/.test(wtxt)) mods.push({ label: 'Arma ACCURATE', acc: 1, on: true });
  if (mc.includes('IMP')) mods.push({ label: 'Você está IMPAIRED', acc: -1, on: true });
  if (mc.includes('ENG') && !melee && !tech) mods.push({ label: 'Você está ENGAGED e a arma é à distância', acc: -1, on: true });
  if (mc.includes('JAM')) mods.push({ label: tech ? 'Você está JAMMED: não pode usar ações tech' : 'Você está JAMMED: só pode Improvised Attack, Grapple e Ram', warn: true });
  if (mc.includes('STN') || mc.includes('SHD')) mods.push({ label: 'Você está STUNNED / SHUT DOWN: não pode agir', warn: true });
  if (tgt) {
    if (tc.includes('LCK')) mods.push({ label: 'Consumir o LOCK ON do alvo', acc: 1, on: true, lck: true });
    if (tc.includes('PRN')) mods.push({ label: 'Alvo PRONE', acc: 1, on: true });
    if (tc.includes('INV')) mods.push({ label: 'Alvo INVISIBLE: antes de rolar, 1d6 — com 1–3 o ataque erra', warn: true });
    if (tc.includes('HID')) mods.push({ label: 'Alvo HIDDEN: não pode ser alvo até ser encontrado', warn: true });
    if (tc.includes('EXP')) mods.push({ label: 'Alvo EXPOSED: dano Kinetic, Explosive e Energy em dobro', info: true });
    if (tc.includes('SHR')) mods.push({ label: 'Alvo SHREDDED: ignore a Armor e as Resistências dele', info: true });
  }

  // ---- talentos e core bonuses do piloto
  const pilot = a.kind === 'pilot' ? a : a.kind === 'mech' ? S.world.actors[a.data?.pilot] : null;
  if (pilot) {
    const relevant = (low) => {
      if (!/attack|hit|crit|damage|accuracy|difficulty/.test(low)) return false;
      if (tech) return /tech|invade|lock on|system/.test(low);
      const named = WCATS.filter((k) => new RegExp('\\b' + k + 's?\\b').test(low)); // aceita plural: "Rifles", "Launchers"
      if (!named.length) return !/\btech attack|quick tech|full tech|invade\b/.test(low) || /weapon|melee|ranged/.test(low);
      return named.some((k) => (k === 'melee' ? melee : k === 'ranged' ? !melee : k === 'auxiliary' ? /\baux/.test(wtxt) : new RegExp('\\b' + k + '\\b').test(wtxt)));
    };
    const push = (label, txt) => {
      const low = txt.toLowerCase();
      if (!relevant(low)) return;
      const ac = low.match(/\+(\d)\s*accuracy/);
      const bd = txt.match(/\+?\s*(\d*d\d+|\d+)\s+bonus damage/i);
      mods.push({ label, text: txt, acc: ac ? +ac[1] : 0, on: false, talent: true, bonus: bd?.[1] });
    };
    const c = await getComp();
    for (const t of pilot.data?.talents || []) {
      const ct = c.talents.find((x) => x.id === t.cid) || c.talents.find((x) => x.name.toLowerCase() === String(t.name || '').trim().toLowerCase());
      if (ct) ct.ranks.slice(0, clamp(+t.rank || 1, 1, 3)).forEach((r, i) => push(`${ct.name} ${'I'.repeat(i + 1)} — ${r.name}`, r.desc));
      else if (t.desc) push(`${t.name} (rank ${t.rank || 1})`, t.desc);
    }
    for (const b of pilot.data?.bonuses || []) if (b.desc) push(`Core Bonus — ${b.name}`, b.desc);
  }
  return mods;
}

/** Diálogo de rolagem com Precisão / Dificuldade e, nos ataques, a situação e os talentos aplicáveis. */
export function askRoll(a, label, expr, meta, acc0 = 0, mods = []) {
  const m = $('#modal');
  let acc = clamp(+acc0 || 0, -6, 6);
  const row = (x, i) =>
    x.warn || x.info
      ? `<div class="modrow ${x.warn ? 'warn' : 'info'}">${x.warn ? '⚠' : 'ℹ'} ${esc(x.label)}</div>`
      : `<label class="modrow ${x.talent ? 'tal' : ''}" title="${esc(x.text || '')}"><input type="checkbox" data-mod="${i}" ${x.on ? 'checked' : ''}><span><b>${esc(x.label)}</b>${x.acc ? ` <em>${x.acc > 0 ? '+' : '−'}${Math.abs(x.acc)} ${x.acc > 0 ? 'Precisão' : 'Dificuldade'}</em>` : ''}${x.bonus ? ` <em>+${esc(x.bonus)} de dano bônus</em>` : ''}${x.text ? `<small>${esc(x.text.slice(0, 230))}${x.text.length > 230 ? '…' : ''}</small>` : ''}</span></label>`;
  const sit = mods.map((x, i) => (x.talent ? '' : row(x, i))).join('');
  const tal = mods.map((x, i) => (x.talent ? row(x, i) : '')).join('');
  m.innerHTML = `<div class="dlg ${mods.length ? 'rolldlg' : ''}"><h3>${esc(label)}</h3>${meta?.atk ? `<p class="hint">🎯 Alvo: <b>${esc(meta.atk.target)}</b></p>` : ''}
    <label class="fld"><span>FÓRMULA</span><input type="text" id="rx" value="${esc(expr)}"></label>
    <div class="accrow"><span>DIFICULDADE</span><button data-d="-1">−</button><b id="accv"></b><button data-d="1">+</button><span>PRECISÃO</span></div>
    ${sit ? `<h4>SITUAÇÃO</h4><div class="mods">${sit}</div>` : ''}
    ${tal ? `<h4>TALENTOS QUE PODEM SE APLICAR <small>marque os que valem neste ataque</small></h4><div class="mods">${tal}</div>` : ''}
    ${mods.length ? '<p class="hint" id="accsum"></p>' : ''}
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-ok="1">Rolar</button></div></div>`;
  m.classList.add('show');
  const used = () => mods.filter((x, i) => $(`[data-mod="${i}"]`, m)?.checked);
  const total = () => clamp(acc + used().reduce((n, x) => n + (x.acc || 0), 0), -6, 6);
  const show = () => {
    $('#accv', m).textContent = (acc > 0 ? '+' : '') + acc;
    const t = total();
    if (mods.length) $('#accsum', m).textContent = `Total nesta rolagem: ${t === 0 ? 'sem Precisão nem Dificuldade' : `${Math.abs(t)} de ${t > 0 ? 'Precisão' : 'Dificuldade'}`}`;
  };
  show();
  const close = () => { m.classList.remove('show'); m.onchange = null; };
  const go = () => {
    const u = used();
    const notes = [
      ...u.map((x) => x.label + (x.acc ? ` (${x.acc > 0 ? '+' : '−'}${Math.abs(x.acc)} ${x.acc > 0 ? 'Precisão' : 'Dificuldade'})` : '') + (x.bonus ? ` (+${x.bonus} dano bônus)` : '')),
      ...mods.filter((x) => x.warn || x.info).map((x) => x.label),
    ];
    roll(a, { label, expr: $('#rx', m).value, acc: total(), meta: notes.length ? { ...(meta || {}), notes } : meta });
    if (u.some((x) => x.lck) && meta?.atk) send('lockon', { scene: meta.atk.scene, to: meta.atk.to, on: false });
    close();
  };
  m.onchange = show;
  m.onclick = (e) => {
    const b = e.target.closest('button');
    if (e.target === m || b?.dataset.x) close();
    else if (b?.dataset.ok) go();
    else if (b?.dataset.d) { acc = clamp(acc + +b.dataset.d, -6, 6); show(); }
  };
  m.onkeydown = (e) => {
    if (e.key === 'Enter') go();
    if (e.key === 'Escape') close();
  };
  $('#rx', m).focus();
}

/** Executa uma ação da ficha sem abri-la (usado pela barra do token). */
export function quickAct(a, name, i, crit) {
  return act({ el: document, tab: '' }, a, { dataset: { act: name, i: String(i), ...(crit ? { crit: '1' } : {}) } });
}

function tableRoll(a, table, remaining, max) {
  const n = Math.max(1, max - remaining);
  roll(a, {
    label: table === 'structure' ? 'Checagem de Estrutura' : 'Checagem de Superaquecimento',
    expr: `${n}d6`, mode: 'low', meta: { table, remaining },
  });
}

export function applyDamage(a, raw, ap, resist) {
  const d = a.data;
  let dmg = Math.max(0, raw);
  if (!ap) dmg = Math.max(0, dmg - (+d.armor || 0));
  if (resist) dmg = Math.ceil(dmg / 2);
  let os = +d.overshield || 0;
  const absorbed = Math.min(os, dmg);
  dmg -= absorbed;
  if (absorbed) set(a, 'data.overshield', os - absorbed);
  const max = +d.hp.max || 1;
  let hp = (+d.hp.cur || 0) - dmg;
  let txtOut = `sofre ${dmg} de dano${absorbed ? ` (${absorbed} absorvido pelo Overshield)` : ''}.`;
  if (d.structure) {
    let st = +d.structure.cur || 0;
    const stMax = +d.structure.max || 1;
    const checks = [];
    while (hp <= 0 && st > 0) {
      st--;
      if (st === 0) { hp = 0; break; }
      checks.push(st);
      hp += max;
    }
    if (st !== (+d.structure.cur || 0)) {
      set(a, 'data.structure.cur', st);
      txtOut += st === 0 ? ' ESTRUTURA ZERADA — DESTRUÍDO.' : ` Perde ${(+d.structure.cur || 0) - st} de Estrutura!`;
    }
    set(a, 'data.hp.cur', Math.max(0, hp));
    say(a, txtOut);
    for (const rem of checks) tableRoll(a, 'structure', rem, stMax);
  } else {
    hp = Math.max(0, hp);
    set(a, 'data.hp.cur', hp);
    say(a, txtOut + (hp === 0 ? ' HP ZERADO — Down and Out.' : ''));
  }
}

function applyHeat(a, n) {
  const d = a.data;
  const cap = +d.heat.max || 1;
  let heat = (+d.heat.cur || 0) + Math.max(0, n);
  let st = +d.stress?.cur || 0;
  const stMax = +d.stress?.max || 1;
  const checks = [];
  while (heat > cap && st > 0) {
    st--;
    heat -= cap;
    if (st === 0) { heat = cap; break; }
    checks.push(st);
  }
  let txtOut = `recebe ${n} de calor.`;
  if (st !== (+d.stress?.cur || 0)) {
    set(a, 'data.stress.cur', st);
    txtOut += st === 0 ? ' ESTRESSE ZERADO — fusão do reator!' : ` Superaquece: perde ${(+d.stress.cur || 0) - st} de Estresse!`;
  }
  set(a, 'data.heat.cur', Math.min(heat, cap));
  say(a, txtOut);
  for (const rem of checks) tableRoll(a, 'overheat', rem, stMax);
}

// --------------------------------------------------------------- ações
async function act(w, a, b, ev) {
  const d = a.data, ds = b.dataset, i = +ds.i;
  const arrAt = (p) => [...(getPath(a, p) || [])];
  if (isSOActor(a) && !['close', 'tab', 'open', 'img', 'noimg'].includes(ds.act)) return soAct(w, a, b);
  if (isCPRActor(a) && !['close', 'tab', 'open', 'img', 'noimg'].includes(ds.act)) return cprAct(w, a, b);
  if (isDNDActor(a) && !['close', 'tab', 'open', 'img', 'noimg'].includes(ds.act)) return dndAct(w, a, b, ev);
  switch (ds.act) {
    case 'close': return closeSheet(a.id);
    case 'tab': w.tab = ds.tab; return renderSheet(w);
    case 'open': return openSheet(ds.id);
    case 'add': return set(a, ds.path, [...arrAt(ds.path), structuredClone(TPL[ds.tpl])]);
    case 'comp': {
      const it = await pick(ds.kind);
      if (!it) return;
      const push = (p, v) => set(a, p, [...arrAt(p), v]);
      if (ds.kind === 'weapons') return push(ds.path, toWeapon(it));
      if (ds.kind === 'systems') return push(ds.path, toSystem(it));
      if (ds.kind === 'talents') return push(ds.path, toTalent(it));
      if (ds.kind === 'bonuses') return push(ds.path, { name: it.name, desc: it.desc });
      if (ds.kind === 'skills') return push(ds.path, { name: it.name, bonus: 2 });
      if (ds.kind === 'gear') {
        if (it.type === 'Weapon') return push('data.pweapons', { name: it.name, range: it.range, damage: it.damage, tags: it.tags });
        if (it.type === 'Armor') {
          const b = it.bonuses || {};
          const hp = 6 + Math.ceil((+d.ll || 0) / 2) + (b.pilot_hp || 0);
          return set(a, 'data', { ...d, parmor: `${it.name}: ${it.desc}`, hp: { cur: hp, max: hp }, armor: b.pilot_armor || 0, evasion: b.pilot_evasion ?? 10, edef: b.pilot_edef ?? 10, speed: b.pilot_speed ?? 4 });
        }
        return push('data.gear', { name: it.name, desc: it.desc });
      }
      return;
    }
    case 'frame': {
      const it = await pick('frames');
      if (!it) return;
      const p = S.world.actors[d.pilot];
      if (!confirm(`Aplicar o frame ${it.name}? Isso substitui atributos, traços e core system deste mech${p ? ` (com os bônus de HASE e Grit de ${p.name})` : ' (sem piloto vinculado: sem bônus de HASE/Grit)'}.`)) return;
      set(a, 'data', { ...d, ...frameData(it, p), ...(p ? {} : { hase: d.hase, grit: d.grit }) });
      if (/^Novo Mech$/i.test(a.name)) set(a, 'name', it.name);
      return;
    }
    case 'del': { const arr = arrAt(ds.path); arr.splice(i, 1); return set(a, ds.path, arr); }
    case 'pip': case 'rank': { const v = +ds.v; return set(a, ds.path, getPath(a, ds.path) === v ? v - 1 : v); }
    case 'img': { const url = await uploadImage(await pickFile('image/png,image/jpeg,image/webp,image/gif')); if (url) set(a, 'img', url); return; }
    case 'noimg': return set(a, 'img', null);
    case 'hase': return askRoll(a, `Teste de ${ds.n}`, `1d20+${+d.hase?.[ds.k] || 0}`);
    case 'skill': return askRoll(a, `Gatilho: ${d.skills[i].name || '—'}`, `1d20+${+d.skills[i].bonus || 0}`);
    case 'attack': {
      const wp = d.weapons[i];
      const bonus = a.kind === 'npc' && wp.atk !== undefined ? +wp.atk || 0 : +d.grit || 0;
      return askRoll(a, `Ataque: ${wp.name || 'arma'}`, `1d20+${bonus}`, atkMeta(a, false, wp), a.kind === 'npc' ? wp.acc : 0, await rollMods(a, wp, false));
    }
    case 'voice': return openVoice(a.id);
    case 'recharge': {
      const sy = d.systems[i];
      const need = +(sy.tags || '').match(/Recharge\s*(\d)/i)?.[1] || 6;
      return roll(a, { label: `Recarga: ${sy.name} (${need}+)`, expr: '1d6', meta: { recharge: { actor: a.id, i, need } } });
    }
    case 'pattack': return askRoll(a, `Ataque: ${d.pweapons[i].name || 'arma'}`, `1d20+${Math.ceil((+d.ll || 0) / 2)}`, atkMeta(a, false, d.pweapons[i]), 0, await rollMods(a, d.pweapons[i], false));
    case 'damage': case 'pdamage': {
      const wp = (ds.act === 'damage' ? d.weapons : d.pweapons)[i];
      const expr = ((wp.damage || '').replace(/[+]?\s*\d*d?\d+\s*(Burn|Heat)\b/gi, '').match(/[+-]?\s*(\d*d\d+|\d+)/gi) || []).map((t) => t.replace(/\s/g, '')).map((t, k) => (k && !/^[+-]/.test(t) ? '+' + t : t)).join('');
      if (!expr) return toast('Preencha o dano da arma (ex.: 1d6+2)', 'err');
      return roll(a, { label: `${ds.crit ? 'Dano CRÍTICO' : 'Dano'}: ${wp.name || 'arma'}${wp.tags ? ` [${wp.tags}]` : ''}`, expr, mode: ds.crit ? 'crit' : '', meta: dmgMeta(wp.tags) });
    }
    case 'tech': return askRoll(a, 'Ataque Tech', `1d20+${+d.tech || 0}`, atkMeta(a, true), 0, await rollMods(a, null, true));
    case 'structure': return tableRoll(a, 'structure', +d.structure.cur || 0, +d.structure.max || 4);
    case 'overheat': return tableRoll(a, 'overheat', +d.stress.cur || 0, +d.stress.max || 4);
    case 'oc': {
      const oc = clamp(+d.overcharge || 0, 0, 3);
      roll(a, { label: 'Overcharge — calor recebido', expr: OC[oc] });
      return set(a, 'data.overcharge', Math.min(3, oc + 1));
    }
    case 'ocreset': return set(a, 'data.overcharge', 0);
    case 'cool': set(a, 'data.heat.cur', 0); return say(a, 'estabiliza: zera o calor (Exposed encerrado).');
    case 'patch':
      if ((+d.repairs?.cur || 0) < 1) return toast('Sem reparos restantes', 'err');
      set(a, 'data.repairs.cur', d.repairs.cur - 1);
      set(a, 'data.hp.cur', +d.hp.max || 0);
      return say(a, 'estabiliza: gasta 1 reparo e restaura todo o HP.');
    case 'burncheck': return askRoll(a, `Teste de Burn (ENG) — falha: ${+d.burn || 0} de dano`, `1d20+${+d.hase?.eng || 0}`);
    case 'fullrepair':
      if (!confirm('Reparo completo: restaurar HP, Estrutura, Estresse, calor, reparos, armas e sistemas?')) return;
      set(a, 'data.hp.cur', +d.hp.max || 0); set(a, 'data.heat.cur', 0);
      set(a, 'data.structure.cur', +d.structure.max || 4); set(a, 'data.stress.cur', +d.stress.max || 4);
      if (d.repairs) set(a, 'data.repairs.cur', +d.repairs.max || 0);
      set(a, 'data.overcharge', 0); set(a, 'data.corePower', true); set(a, 'data.overshield', 0); set(a, 'data.burn', 0);
      set(a, 'data.weapons', (d.weapons || []).map((x) => ({ ...x, loaded: true, destroyed: false })));
      set(a, 'data.systems', (d.systems || []).map((x) => ({ ...x, destroyed: false })));
      return say(a, 'passa por um REPARO COMPLETO.');
    case 'sync': {
      const p = S.world.actors[d.pilot];
      if (!p) return toast('Escolha um piloto primeiro', 'err');
      const grit = Math.ceil((+p.data.ll || 0) / 2);
      set(a, 'data.hase', { ...p.data.hase });
      set(a, 'data.grit', grit);
      set(a, 'data.save', 10 + grit);
      return toast(`HASE e Grit de ${p.name} copiados`);
    }
    case 'dmg': {
      const n = +$(`#dmg-${a.id}`, w.el).value || 0;
      if (n > 0) applyDamage(a, n, $(`#ap-${a.id}`, w.el).checked, $(`#res-${a.id}`, w.el).checked);
      return;
    }
    case 'heat': {
      const n = +$(`#heat-${a.id}`, w.el).value || 0;
      if (n > 0) applyHeat(a, n);
      return;
    }
  }
  void ev;
}

// -------------------------------------------------------------- janelas
function renderSheet(w) {
  const a = S.world.actors[w.id];
  if (!a) return closeSheet(w.id);
  const body = $('.body', w.el);
  const scroll = $('.tabbody', body)?.scrollTop || 0;
  const act0 = document.activeElement;
  const focus = w.el.contains(act0) && act0.dataset?.path ? { path: act0.dataset.path, value: act0.value, s: act0.selectionStart } : null;

  $('.ttl', w.el).textContent = isDNDActor(a) ? dndSheetTitle(a) : isCPRActor(a) ? cprSheetTitle(a) : isSOActor(a) ? soSheetTitle(a) : `${a.kind === 'pilot' ? 'PILOTO' : a.kind === 'npc' ? 'NPC' : 'MECH'} // ${a.name}`;
  w.el.style.setProperty('--accent', /^#[0-9a-f]{6}$/i.test(a.data?.accent || '') ? a.data.accent : '#4aa3ff');
  w.el.classList.toggle('so', isSOActor(a));
  w.el.classList.toggle('cpr', isCPRActor(a));
  w.el.classList.toggle('dnd', isDNDActor(a));
  body.innerHTML = isDNDActor(a) ? dndSheetHTML(a, w) : isCPRActor(a) ? cprSheetHTML(a, w) : isSOActor(a) ? soSheetHTML(a, w) : a.kind === 'pilot' ? pilotHTML(a, w) : mechHTML(a, w);
  if (!canControl(a)) {
    w.el.classList.add('readonly');
    for (const el of $$('input,textarea,select,button', body)) if (el.dataset.act !== 'tab' && el.dataset.act !== 'open') el.disabled = true;
  }
  const tb = $('.tabbody', body);
  if (tb) tb.scrollTop = scroll;
  if (focus) {
    const el = $(`[data-path="${CSS.escape(focus.path)}"]`, body);
    if (el && !el.disabled) {
      if (el.type !== 'checkbox' && el.tagName !== 'SELECT') el.value = focus.value;
      el.focus();
      try { if (focus.s != null) el.setSelectionRange(focus.s, focus.s); } catch {}
    }
  }
}

/** Redesenha a ficha aberta de um ator (usado quando dados carregam depois). */
export function refreshSheet(id) {
  const w = wins.get(id);
  if (w) renderSheet(w);
}

export function closeSheet(id) {
  const w = wins.get(id);
  if (w) {
    w.el.remove();
    wins.delete(id);
  }
}

export function openSheet(id) {
  const a = S.world.actors[id];
  if (!a) return;
  if (!canViewActor(a)) return toast('Esta ficha não foi atribuída a você', 'err');
  let w = wins.get(id);
  if (w) {
    w.el.style.zIndex = topZ();
    return;
  }
  const el = document.createElement('div');
  el.className = 'win sheet';
  el.innerHTML = `<header><span class="ttl"></span><button data-act="close" class="x">✕</button></header><div class="body"></div>`;
  const n = wins.size;
  el.style.left = 70 + (n % 6) * 34 + 'px';
  el.style.top = 56 + (n % 6) * 26 + 'px';
  el.style.zIndex = topZ();
  $('#windows').append(el);
  w = { el, id, tab: isSOActor(a) || isCPRActor(a) || isDNDActor(a) ? (a.kind === 'dmon' ? 'bloco' : 'ficha') : a.kind === 'pilot' ? 'perfil' : 'status' };
  el.dataset.actor = id;
  wins.set(id, w);

  // arrastar pela barra de título
  const hd = $('header', el);
  hd.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = el.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top;
    hd.setPointerCapture(e.pointerId);
    const mv = (m) => {
      el.style.left = clamp(m.clientX - ox, -r.width + 80, innerWidth - 60) + 'px';
      el.style.top = clamp(m.clientY - oy, 0, innerHeight - 40) + 'px';
    };
    const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); };
    hd.addEventListener('pointermove', mv);
    hd.addEventListener('pointerup', up);
  });
  el.addEventListener('pointerdown', () => (el.style.zIndex = topZ()));
  el.addEventListener('change', (e) => {
    const t = e.target;
    const path = t.dataset?.path;
    const actor = S.world.actors[id];
    if (actor && isCPRActor(actor) && cprSheetChange(actor, t)) return;
    if (actor && isDNDActor(actor) && dndSheetChange(actor, t)) return;
    if (!path || !actor) return;
    let v;
    if (t.type === 'checkbox') v = t.checked;
    else if (t.type === 'number' || t.dataset.num) v = Number(t.value) || 0;
    else if (t.dataset.nullable && t.value === '') v = null;
    else v = t.value;
    send('actor.set', { id, path, value: v });
    if (isSOActor(actor)) { setPath(actor, path, v); soOnChange(actor, path); }
    if (isCPRActor(actor)) { setPath(actor, path, v); cprOnChange(actor, path); }
    if (isDNDActor(actor)) { setPath(actor, path, v); dndOnChange(actor, path); }
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    const actor = S.world.actors[id];
    if (b && b.tagName === 'SELECT') return; // seletores agem no change
    if (b && actor && !b.disabled) act(w, actor, b, e);
  });
  // filtro de habilidades (Cyberpunk RED)
  el.addEventListener('input', (e) => {
    if (!e.target.dataset?.skillfilter) return;
    const q = e.target.value.trim().toLowerCase();
    for (const r of el.querySelectorAll('[data-sk]')) r.style.display = !q || r.dataset.sk.includes(q) ? '' : 'none';
  });
  renderSheet(w);
}

export function initSheets() {
  on('actor', (id) => {
    const w = wins.get(id);
    if (w) renderSheet(w);
    // fichas de piloto listam seus mechs; mechs listam pilotos
    for (const o of wins.values()) if (o.id !== id && S.world.actors[o.id]?.kind !== S.world.actors[id]?.kind) renderSheet(o);
  });
  on('actorDeleted', closeSheet);
  // recarga bem-sucedida libera o sistema
  on('chat', (m) => {
    const r = m.meta?.recharge;
    if (r && m.user === S.me.id && m.roll.total >= r.need && S.world.actors[r.actor]?.data?.systems?.[r.i]) send('actor.set', { id: r.actor, path: `data.systems.${r.i}.used`, value: false });
  });
  on('openSheet', openSheet);
  on('actorCreated', openSheet);
  on('users', () => { if (isGM()) for (const w of wins.values()) renderSheet(w); });
  on('reset', () => { for (const w of [...wins.values()]) renderSheet(w); });
}

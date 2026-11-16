// CYBERPUNK RED — compêndio (consulta rápida, catálogo para a ficha) e o livro em PDF.
// O PDF do livro não vai dentro do programa: o anfitrião carrega o arquivo uma vez e ele fica
// em data/assets, servido para todos na mesa.
import { S, on } from './net.js';
import { $, esc, toast, pickFile } from './util.js';
import { openPdf } from './shadowops.js';
import { isCPR, cprDefaults, weaponFrom, armorFrom, fitMag } from './cpr.js';
import { NPCS, SKILL_EN } from './cpr-npcs.js';
import { CYBERWARE, EXOTIC, ARMORS, EXT_WEAPONS } from './cpr-catalog.js';
import { DGD_NPCS } from './cpr-npcs-dgd.js';
import { parseCyberEN } from './cpr-import.js';
import { send, isGM } from './net.js';
import { cwin } from './cpr-ui.js';
import { loadLibrary, libHTML, uploadLibrary, removeLibrary, openLibrary, library, rollWeather, SEASON_NAMES, TAROT, tarotToggle, tarotNewSession } from './cpr-gen.js';
import {
  BOOK_URL, PAGE_OFF, QUICKREF, CHAPTERS, ROLES, SKILLS, STAT_NAME, WEAPONS, ARMOR, COVER, CRIT_BODY, CRIT_HEAD, PROGRAMS, ICE, DEMONS,
  INTERFACE_ABILITIES, ARCH_DIFF, CPR_CONDS, DVS, RANGE_DV, BANDS, AUTO_DV, DECKS,
} from './cpr-data.js';

let hasBook = null;
async function checkBook() {
  try { hasBook = (await fetch(BOOK_URL, { method: 'HEAD' })).ok; } catch { hasBook = false; }
  return hasBook;
}
const isHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export function openBook(bookPage = 1) {
  if (!hasBook) return toast('O livro ainda não foi carregado (aba REGRAS → Carregar o livro)', 'err');
  openPdf(bookPage + PAGE_OFF, BOOK_URL, 'CYBERPUNK RED // LIVRO BÁSICO');
}
async function uploadBook() {
  const f = await pickFile('application/pdf,.pdf');
  if (!f) return;
  toast('Enviando o livro… (pode levar alguns segundos)');
  const r = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/pdf', 'x-system': 'cyberpunk' }, body: f });
  if (!r.ok) return toast(await r.text(), 'err');
  await checkBook();
  toast('Livro carregado. Todos na mesa podem abrir.');
  draw();
}

// ------------------------------------------------------------ catálogo
const RT = { pistola: 'Pistola', smg: 'SMG', espingarda: 'Espingarda', rifle: 'Rifle de Assalto', sniper: 'Rifle Sniper', arco: 'Arco/Besta', granadas: 'Lança-granadas', misseis: 'Lança-mísseis' };
const wMeta = (x) => `${x.dmg} · ${x.kind === 'melee' ? 'corpo a corpo' : `tabela ${RT[x.range]}`} · CDT ${x.rof}${x.mag ? ` · ${x.mag} balas` : ''}${x.auto ? ` · automático ×${x.auto}` : ''}${x.supp ? ' · supressivo' : ''}${x.explosive ? ' · explosivo' : ''} · ${x.hands} mão(s)${x.conceal ? ' · ocultável' : ''} · ${x.cost}eb`;
const PICK = {
  weapons: { title: 'ARMAS', items: () => WEAPONS, meta: wMeta, body: (x) => x.note || '' },
  programs: { title: 'PROGRAMAS E BLACK ICE', items: () => [...PROGRAMS, ...ICE], meta: (x) => (x.per ? `Black ICE · PER ${x.per} SPD ${x.spd} ATK ${x.atk} DEF ${x.def} REZ ${x.rez} · 2 slots` : `${x.cls} · ATK ${x.atk} DEF ${x.def}${x.rez ? ` REZ ${x.rez}` : ''}`) + ` · ${x.cost}eb`, body: (x) => x.d },
};
export function cprPick(kind) {
  const K = PICK[kind], all = K.items();
  const m = $('#modal');
  m.innerHTML = `<div class="dlg picker"><h3>CATÁLOGO // ${K.title}</h3><input type="text" id="pq" placeholder="Buscar…"><div class="plist"></div><div class="row end"><span class="hint grow">Cyberpunk RED — livro básico</span><button class="ghost" data-x="1">Fechar</button></div></div>`;
  m.classList.add('show');
  const list = () => {
    const q = $('#pq', m).value.trim().toLowerCase();
    $('.plist', m).innerHTML = all.map((x, i) => [x, i]).filter(([x]) => !q || `${x.name} ${K.meta(x)} ${K.body(x)}`.toLowerCase().includes(q)).map(([x, i]) => `<button class="pitem" data-i="${i}"><b>${esc(x.name)}</b><small>${esc(K.meta(x))}</small><span>${esc(K.body(x))}</span></button>`).join('') || '<p class="empty">Nada encontrado.</p>';
  };
  list();
  $('#pq', m).oninput = list; $('#pq', m).focus();
  return new Promise((res) => {
    const done = (v) => { m.classList.remove('show'); m.onclick = m.onkeydown = null; res(v); };
    m.onclick = (e) => { const b = e.target.closest('button'); if (e.target === m || b?.dataset.x) done(null); else if (b?.dataset.i) done(all[+b.dataset.i]); };
    m.onkeydown = (e) => { if (e.key === 'Escape') done(null); };
  });
}

// ------------------------------------------------------------ aba REGRAS
let q = '';
const open = new Set(['livro', 'ref']);
const match = (...s) => !q || s.join(' ').toLowerCase().includes(q);
const sec = (k, title, inner) => (inner ? `<div class="cpsec ${open.has(k) || q ? 'open' : ''}"><h4 data-sec="${k}">${title}</h4><div class="cpbody">${inner}</div></div>` : '');
const pg = (p) => `<button class="pgb" data-book="${p}" title="Abrir no livro">p.${p}</button>`;
const critRows = (T) => Object.entries(T).filter(([, c]) => match(c.n, c.d)).map(([n, c]) => `<div class="cpitem"><b><code>${n}</code> ${esc(c.n)}</b><span>${esc(c.d)}</span><small>Reparo rápido: ${esc(c.qf)} · Tratamento: ${esc(c.tr)}</small></div>`).join('');

function draw() {
  const el = $('#tab-ccomp');
  if (!el || !isCPR()) return;
  const book = hasBook
    ? `<div class="row wrap"><button class="primary" data-book="1">📖 Abrir o livro</button>${isHost() ? '<button data-up="1" class="ghost">Trocar o PDF</button>' : ''}</div><div class="chapters">${CHAPTERS.filter(([, n]) => match(n)).map(([p, n]) => `<button data-book="${p}"><small>p. ${String(p).padStart(3, '0')}</small>${esc(n)}</button>`).join('')}</div>`
    : `<p class="hint">O livro em PDF ainda não foi carregado nesta instalação.</p>${isHost() ? '<button class="primary" data-up="1">Carregar o livro (PDF)</button><p class="hint">O arquivo fica na pasta de dados do anfitrião (não vai dentro do programa) e todos na mesa conseguem abrir.</p>' : '<p class="hint">Peça ao anfitrião para carregar o PDF.</p>'}`;
  const rangeTable = `<table class="cprtab"><tr><th></th>${BANDS.map(([, n]) => `<th>${n.replace(' m', '')}</th>`).join('')}</tr>${Object.entries(RANGE_DV).map(([k, v]) => `<tr><th>${RT[k]}</th>${v.map((x) => `<td>${x ?? '—'}</td>`).join('')}</tr>`).join('')}${Object.entries(AUTO_DV).map(([k, v]) => `<tr class="auto"><th>${RT[k]} auto</th>${v.map((x) => `<td>${x ?? '—'}</td>`).join('')}</tr>`).join('')}</table>`;
  el.innerHTML = `<input type="text" id="cpq" placeholder="Buscar no compêndio…" value="${esc(q)}">
    ${sec('livro', '📖 LIVRO BÁSICO (PDF)', book)}
    ${sec('lib', `📚 BIBLIOTECA DE SUPLEMENTOS (${library().length})`, match('biblioteca suplemento aventura pdf ' + library().map((x) => x.title).join(' ')) ? libHTML(q) : '')}
    ${sec('gen', '🎲 GERADORES E REGRAS OPCIONAIS', match('clima tempo weather tarô tarot garimpo salvage chuva') ? genHTML() : '')}
    ${sec('ref', 'REFERÊNCIA DE MESA', QUICKREF.filter((r) => match(r[0], r[1])).map(([k, v, p]) => `<div class="qref"><b>${esc(k)}</b><span>${esc(v)}</span>${pg(p - PAGE_OFF)}</div>`).join(''))}
    ${sec('dv', 'DIFICULDADE (DV)', match('dv dificuldade') ? `<div class="dvs">${DVS.map(([v, n]) => `<div><b>${v}</b><small>${n}</small></div>`).join('')}</div>` : '')}
    ${sec('alcance', 'TABELA DE ALCANCE', match('alcance distância range dv tabela automatico') ? rangeTable : '')}
    ${sec('papeis', 'PAPÉIS', ROLES.filter((r) => match(r[1], r[2], r[3])).map(([, n, a, d]) => `<div class="cpitem"><b>${n}</b><small>${a}</small><span>${esc(d)}</span></div>`).join(''))}
    ${sec('hab', `HABILIDADES (${SKILLS.length})`, SKILLS.filter((s) => match(s[1], s[4])).map(([, n, st, x2, c]) => `<div class="skrow"><b>${n}${x2 ? ' <sup>x2</sup>' : ''}</b><small>${STAT_NAME[st]} · ${c}</small></div>`).join(''))}
    ${sec('armas', 'ARMAS', WEAPONS.filter((x) => match(x.name, x.note || '')).map((x) => `<div class="cpitem"><b>${esc(x.name)}</b><small>${esc(wMeta(x))}</small>${x.note ? `<span>${esc(x.note)}</span>` : ''}</div>`).join(''))}
    ${sec('arm', 'ARMADURAS E COBERTURA', ARMOR.filter((x) => match(x.name, 'armadura')).map((x) => `<div class="skrow"><b>${x.name}</b><small>SP ${x.sp}${x.pen ? ` · −${x.pen} REF/DEX/MOVE` : ''} · ${x.cost}eb</small></div>`).join('') + (match('cobertura') ? `<p class="hint">Cobertura (HP grossa / fina): ${COVER.map(([n, a, b]) => `${n} ${a}/${b || '—'}`).join(' · ')}</p>` : ''))}
    ${sec('critc', 'LESÕES CRÍTICAS — CORPO (2d6)', critRows(CRIT_BODY))}
    ${sec('crith', 'LESÕES CRÍTICAS — CABEÇA (2d6)', critRows(CRIT_HEAD))}
    ${sec('conds', 'CONDIÇÕES NO TOKEN', CPR_CONDS.filter((c) => match(c[1], c[2])).map(([c, n, x]) => `<div class="cpitem"><b><code>${c}</code> ${esc(n)}</b><span>${esc(x)}</span></div>`).join(''))}
    ${sec('iface', 'HABILIDADES DE INTERFACE', INTERFACE_ABILITIES.filter((x) => match(x[1], x[2])).map(([, n, d]) => `<div class="cpitem"><b>${n}</b><span>${esc(d)}</span></div>`).join(''))}
    ${sec('progs', 'PROGRAMAS', PROGRAMS.filter((x) => match(x.name, x.d, x.cls)).map((x) => `<div class="cpitem"><b>${esc(x.name)}</b><small>${PICK.programs.meta(x)}</small><span>${esc(x.d)}</span></div>`).join(''))}
    ${sec('ice', 'BLACK ICE', ICE.filter((x) => match(x.name, x.d)).map((x) => `<div class="cpitem"><b>${esc(x.name)}</b><small>${PICK.programs.meta(x)}</small><span>${esc(x.d)}</span><em>${esc(x.icon)}</em></div>`).join(''))}
    ${sec('demons', 'DEMÔNIOS', DEMONS.filter((x) => match(x.name, 'demonio demônio')).map((x) => `<div class="skrow"><b>${x.name}</b><small>REZ ${x.rez} · Interface ${x.iface} · ${x.actions} Ações NET · Valor de Combate ${x.combat}</small></div>`).join(''))}
    ${sec('arch', 'ARQUITETURA NET', match('arquitetura senha arquivo deck cyberdeck') ? `<div class="dvs">${Object.values(ARCH_DIFF).map(([n, dv]) => `<div><b>DV ${dv}</b><small>${n}</small></div>`).join('')}</div><p class="hint">Cyberdecks: ${DECKS.map(([n, s, c]) => `${n} (${s} slots, ${c}eb)`).join(' · ')}. A aba NET gera arquiteturas com as tabelas do livro.</p>` : '')}
    ${sec('cat', '◈ CATÁLOGO NATIVO (LISTA MESTRA)', match('catalogo catálogo cyberware implante humanidade equipamento loja municao munição droga veiculo veículo moda moradia servico') ? `<p class="hint">Tudo do livro, com preços, regras e botões para equipar a ficha.</p><div class="catbtns">${CATS.map(([k, n]) => `<button data-shop="${k}">${n}</button>`).join('')}</div>` : '')}
    ${sec('npcs', '☠ NPCS PRONTOS DO LIVRO', match('npc capanga inimigo guarda boostergang netrunner cyberpsicopata') ? `<p class="hint">Capangas, tenentes e chefes do capítulo Executando Cyberpunk, com armas, armadura, cyberware e programas.</p><button class="primary" data-npcs="1">Abrir os NPCs prontos</button>` : '')}`;
}

export function initCprComp() {
  const el = $('#tab-ccomp');
  if (!el) return;
  el.oninput = (e) => {
    if (e.target.id !== 'cpq') return;
    q = e.target.value.trim().toLowerCase();
    draw();
    const i = $('#cpq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  };
  el.onclick = (e) => {
    const lb = e.target.closest('[data-lib]');
    if (lb && !e.target.closest('[data-libdel]')) { const it = library().find((x) => x.file === lb.dataset.lib); if (it) openLibrary(it); return; }
    const h = e.target.closest('[data-sec]');
    if (h) { open.has(h.dataset.sec) ? open.delete(h.dataset.sec) : open.add(h.dataset.sec); return draw(); }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.book) return openBook(+b.dataset.book);
    if (b.dataset.up) return uploadBook();
    if (b.dataset.shop) return import('./cpr-shop.js').then((m) => m.openShop(b.dataset.shop));
    if (b.dataset.npcs) return openNpcs();
    if (b.dataset.libup) return uploadLibrary(draw);
    if (b.dataset.libdel) return removeLibrary(b.dataset.libdel, draw);
    if (b.dataset.wx != null) return rollWeather(+b.dataset.wx);
    if (b.dataset.tarot === 'on' || b.dataset.tarot === 'off') return tarotToggle(b.dataset.tarot === 'on');
    if (b.dataset.tarot === 'session') return tarotNewSession();
    if (b.dataset.tarotlist) { open.add('tarotlist'); return draw(); }
  };
  on('reset', async () => { if (isCPR()) { await checkBook(); await loadLibrary(); draw(); } });
  on('ops', () => { if (isCPR() && !el.contains(document.activeElement)) draw(); });
  void S; void cprDefaults;
}

const CATS = [['armas', 'Armas'], ['exoticas', 'Exóticas'], ['acessorios', 'Acessórios'], ['municao', 'Munição'], ['armaduras', 'Armaduras'], ['cyberware', 'Cyberware'], ['equip', 'Equipamento'], ['moda', 'Moda'], ['drogas', 'Drogas'], ['pharma', 'Farmacêuticos'], ['net', 'Netrunning'], ['veiculos', 'Veículos'], ['servicos', 'Serviços'], ['moradia', 'Moradia']];

// ------------------------------------------------------------ NPCs prontos
const CYB = Object.fromEntries(CYBERWARE.map((c) => [c.id, c]));
const TIER = { capanga: 'Capanga', tenente: 'Tenente', chefe: 'Chefe' };
/** Converte um NPC do livro (habilidades como BASE = STAT + nível) em dados de ficha. */
export function npcData(def) {
  const d = cprDefaults('cnpc');
  d.stats = { ...def.stats };
  d.tier = def.tier;
  d.realname = def.name;
  for (const k of Object.keys(d.skills)) d.skills[k] = 0;
  for (const [en, base] of Object.entries(def.skills || {})) {
    const k = SKILL_EN[en];
    if (!k) continue;
    const st = SKILLS.find((x) => x[0] === k)?.[2] || 'int';
    d.skills[k] = Math.max(0, base - (+d.stats[st] || 0));
  }
  d.hp = { cur: def.hp, max: def.hp }; d.hpFixed = true;
  d.humanity = { cur: 10 * (d.stats.emp || 0), max: 10 * (d.stats.emp || 0) };
  if (def.role) { d.role = def.role; d.rank = def.rank || 4; }
  if (def.armor && typeof def.armor === 'object') {
    const mk = ([name, sp, pen]) => ({ name, sp: +sp || 0, cur: +sp || 0, pen: +pen || 0 });
    d.armor = { head: mk(def.armor.head), body: mk(def.armor.body) };
  } else {
    const A = def.armor ? ARMORS.find((x) => x.id === def.armor) : null;
    d.armor = A ? { head: armorFrom(A), body: armorFrom(A) } : { head: { name: 'Nenhuma', sp: 0, cur: 0, pen: 0 }, body: { name: 'Nenhuma', sp: 0, cur: 0, pen: 0 } };
  }
  d.cyber = [];
  for (const raw of def.cyber || []) {
    if (CYB[raw]) { d.cyber.push({ id: raw, name: CYB[raw].name, hl: CYB[raw].hl || 0, installed: true, desc: CYB[raw].d || '' }); continue; }
    for (const p of parseCyberEN(raw)) {
      const x = CYB[p.id];
      d.cyber.push(x ? { id: p.id, name: x.name + (p.wtype ? ` (${p.label})` : ''), hl: x.hl || 0, installed: true, desc: x.d || '', ...(p.wtype ? { wtype: p.wtype } : {}) } : { name: p.label, hl: 0, installed: true, desc: 'Cyberware do livro (sem regra automática).' });
    }
  }
  d.weapons = [];
  for (const [w, q, att] of def.weapons || []) {
    if (typeof w === 'string' && w.startsWith('x_')) {
      const x = EXT_WEAPONS.find((y) => y.id === w), b = x && WEAPONS.find((y) => y.id === x.base);
      if (!b) continue;
      const wp = Object.assign(weaponFrom(b, q || x.quality), { name: x.name, brand: x.id, attach: [...new Set([...(x.att || []), ...(att || [])])], note: x.d });
      for (const k of ['dmg', 'rof', 'skill', 'hands']) if (x[k] != null) wp[k] = x[k];
      if (x.mag != null) { wp.mag = x.mag; wp.ammo = x.mag; } else fitMag(wp);
      if (x.exo) wp.exo = x.exo;
      if (x.shell) wp.shell = true;
      d.weapons.push(wp);
    } else if (typeof w === 'string') { const base = WEAPONS.find((x) => x.id === w); if (base) { const wp = Object.assign(weaponFrom(base, q || 'padrao'), q === 'ma' ? { name: base.name + ' (má qualidade)' } : q === 'excelente' ? { name: base.name + ' (excelente)' } : {}); wp.attach = [...(att || [])]; fitMag(wp); d.weapons.push(wp); } }
    else if (w.exotic) d.weapons.push(weaponFrom(EXOTIC.find((x) => x.id === w.exotic)));
    else if (w.base) { const c = d.cyber.find((x) => x.id === 'popup_ranged' && !x.wtype); if (c) { c.wtype = w.base; c.name = w.name; } else d.weapons.push({ ...weaponFrom(WEAPONS.find((x) => x.id === w.base)), name: w.name }); }
  }
  if (def.subdermal) d.subSP = { head: def.subdermal, body: def.subdermal };
  else { const sp = Math.max(0, ...d.cyber.map((c) => CYB[c.id]?.sp || 0)); if (sp) d.subSP = { head: sp, body: sp }; }
  if (def.interface) { d.net.iface = def.interface; d.net.deck = { name: 'Cyberdeck', slots: 7 }; }
  d.net.programs = (def.programs || []).map((id) => { const p = PROGRAMS.find((x) => x.id === id); return p ? { id: p.id, name: p.name, cls: p.cls, atk: p.atk, def: p.def, rez: { cur: p.rez, max: p.rez }, active: false, d: p.d } : null; }).filter(Boolean);
  d.gear = Array.isArray(def.gear) ? def.gear.map((g) => ({ name: g, desc: '' })) : def.gear ? [{ name: 'Equipamento', desc: def.gear }] : [];
  if (def.rep) d.rep = def.rep;
  if (def.fac) d.realname = `${def.name} (${def.fac})`;
  d.notes = [def.en ? `Original: ${def.en}` : '', def.notes || ''].filter(Boolean).join(' · ');
  return d;
}
const ALL_NPCS = () => [...NPCS.map((x) => ({ ...x, book: 'Livro básico', fac: x.fac || '' })), ...DGD_NPCS.map((x) => ({ ...x, book: 'Danger Gal Dossier' }))];
const nf = { q: '', book: '', fac: '', tier: '' };
export function openNpcs() {
  const w = cwin('cpr-npcs', 'NPCS PRONTOS', 'cprnpcs');
  const all = ALL_NPCS();
  const facs = [...new Set(all.map((x) => x.fac).filter(Boolean))].sort();
  const roleTxt = (x) => (x.role ? `${x.role} ${x.rank}` : x.roleTxt || '');
  const card = (x) => {
    const i = all.indexOf(x);
    const st = Object.entries(x.stats).filter(([k]) => k !== 'luck').map(([k, v]) => `${STAT_NAME[k]} ${v}`).join(' · ');
    const top = Object.entries(x.skills || {}).sort((p, q) => q[1] - p[1]).slice(0, 6).map(([en, v]) => `${SKILLS.find((s) => s[0] === SKILL_EN[en])?.[1] || en} ${v}`).join(', ');
    const arm = typeof x.armor === 'object' && x.armor ? `${x.armor.head[0]} ${x.armor.head[1]} / ${x.armor.body[0]} ${x.armor.body[1]}` : ARMORS.find((a2) => a2.id === x.armor)?.name || (x.subdermal ? `Subdérmica SP ${x.subdermal}` : 'nenhuma');
    const cy = (x.cyber || []).map((c2) => CYB[c2]?.name || c2).join(', ');
    return `<div class="npccard ${x.hardened ? 'hard' : ''}"><div class="row"><b class="grow">${esc(x.name)}</b><small>${x.hardened ? 'Endurecido · ' : ''}${TIER[x.tier]}${roleTxt(x) ? ` · ${esc(roleTxt(x))}` : ''}</small></div>
      <small class="srcb">${esc(x.book)}${x.fac ? ` · ${esc(x.fac)}` : ''}</small>
      <span class="stl">${st}</span><small>HP ${x.hp} · Armadura (cabeça/corpo) ${esc(arm)}</small>
      <small>Bases: ${esc(top)}</small>${cy ? `<small>Cyberware: ${esc(cy.slice(0, 220))}</small>` : ''}${x.gear ? `<small>${esc(Array.isArray(x.gear) ? x.gear.join(', ').slice(0, 200) : x.gear)}</small>` : ''}
      ${isGM() ? `<div class="row end"><input type="number" class="n" value="1" min="1" max="12" data-qty="${i}" title="Quantos"><button class="primary" data-mk="${i}">Criar NPC</button></div>` : ''}</div>`;
  };
  const draw = () => {
    const q = nf.q.toLowerCase();
    const list = all.filter((x) => (!nf.book || x.book === nf.book) && (!nf.fac || x.fac === nf.fac) && (!nf.tier || x.tier === nf.tier) && (!q || `${x.name} ${x.fac} ${roleTxt(x)}`.toLowerCase().includes(q)));
    w.body.querySelector('.npcgrid').innerHTML = list.map(card).join('') || '<p class="empty">Nenhum NPC com esses filtros.</p>';
    w.body.querySelector('.npccount').textContent = `${list.length} de ${all.length}`;
  };
  w.body.innerHTML = `<div style="padding:10px;overflow:auto;height:100%"><div class="row wrap"><input type="text" class="grow" data-nq placeholder="Buscar por nome, facção ou papel…" value="${esc(nf.q)}">
      <select data-nb><option value="">Todos os livros</option><option ${nf.book === 'Livro básico' ? 'selected' : ''}>Livro básico</option><option ${nf.book === 'Danger Gal Dossier' ? 'selected' : ''}>Danger Gal Dossier</option></select>
      <select data-nfac><option value="">Todas as facções</option>${facs.map((f) => `<option ${nf.fac === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>
      <select data-nt><option value="">Todos os níveis</option>${Object.entries(TIER).map(([k, n]) => `<option value="${k}" ${nf.tier === k ? 'selected' : ''}>${n}</option>`).join('')}</select><small class="npccount hint"></small></div>
    <p class="hint">Capangas caem em 0 HP; tenentes e chefes fazem Death Save. "Endurecido" é para grupos otimizados para combate. As habilidades do livro são BASES (STAT + nível): a ficha guarda o nível certo.</p><div class="npcgrid"></div></div>`;
  draw();
  w.body.oninput = (e) => { if (e.target.dataset.nq != null) { nf.q = e.target.value; draw(); } };
  w.body.onchange = (e) => { const t = e.target; if (t.dataset.nb != null) nf.book = t.value; else if (t.dataset.nfac != null) nf.fac = t.value; else if (t.dataset.nt != null) nf.tier = t.value; else return; draw(); };
  w.body.onclick = (e) => {
    const b2 = e.target.closest('[data-mk]');
    if (!b2) return;
    const i = +b2.dataset.mk, x = all[i];
    const n = Math.max(1, Math.min(12, +w.body.querySelector(`[data-qty="${i}"]`).value || 1));
    for (let k = 0; k < n; k++) send('actor.create', { kind: 'cnpc', name: n > 1 ? `${x.name} ${k + 1}` : x.name, data: npcData(x) });
    toast(`${n} × ${x.name} criado(s) na aba Atores`);
  };
}

/** Clima, Tarô e Garimpo. */
function genHTML() {
  const wx = S.world.ops?.weather, t = S.world.ops?.tarot || {};
  const gm = isGM();
  return `<h5>CLIMA DE NIGHT CITY <small>Night City Weather</small></h5>
    ${wx?.txt ? `<p class="wx">${wx.txt}</p>` : '<p class="hint">Sem clima definido.</p>'}
    <div class="row wrap">${SEASON_NAMES.map((n, i) => `<button data-wx="${i}">${n}</button>`).join('')}</div>
    <h5>TARÔ DE NIGHT CITY <small>Night City Tarot · regra opcional</small></h5>
    <p class="hint">Três ou mais 6 no dano de um ataque a um único alvo (sem área): em vez da Lesão Crítica, sai uma carta dos 22 Arcanos Maiores. Uma carta por sessão; o baralho só é embaralhado depois de todas saírem.</p>
    <p>${t.on ? '<b class="okc">LIGADO</b>' : '<b class="muted">DESLIGADO</b>'}${t.on ? ` · ${t.used ? 'a carta desta sessão já saiu' : 'carta disponível nesta sessão'}${t.last != null ? ` · última: ${TAROT[t.last][1]}` : ''}` : ''}</p>
    ${gm ? `<div class="row wrap"><button data-tarot="${t.on ? 'off' : 'on'}">${t.on ? 'Desligar' : 'Ligar'} o Tarô</button>${t.on ? '<button data-tarot="session">Nova sessão (libera a carta)</button>' : ''}<button data-tarotlist="1">Ver as cartas</button></div>` : ''}
    ${open.has('tarotlist') ? TAROT.map(([n, nm, e]) => `<div class="cpitem"><b>(${n}) ${nm}</b><span>${esc(e)}</span></div>`).join('') : ''}
    <h5>GARIMPO <small>Salvaging Night City</small></h5>
    <p class="hint">Downtime de uma semana: na ficha, aba EQUIP., botão Garimpo. Tecnologia Básica contra o DV do valor; 1 natural traz um perigo.</p>`;
}

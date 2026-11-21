// Dragon Age RPG — compêndio (aba lateral): feitiços, talentos, especializações, históricos, classes, focos,
// façanhas, armas, armaduras e adversários, com busca; o Mestre cria a ficha de um adversário com um clique.
// O leitor abre os sete livros do anfitrião (Livro Básico, Crônicas de Thedas, aventuras, referências, errata e os
// livros de lore em inglês) página a página, com busca no texto inteiro.
import { on, isGM, createActor } from './net.js';
import { $, esc, toast, topZ } from './util.js';
import { DAD, ensureDA, ensureBooks, C, AB, ABN, ABS, sg, norm, CLASSES, SCHOOLS, isDA } from './da-data.js';
import { I } from './dnd-icons.js';
import { cask } from './cpr-ui.js';

const CATS = [['spells', 'Feitiços'], ['talents', 'Talentos'], ['specs', 'Especializações'], ['bgs', 'Históricos'], ['classes', 'Classes'], ['focus', 'Focos'], ['stunts', 'Façanhas'], ['gear', 'Armas e armaduras'], ['adv', 'Adversários'], ['books', 'Livros']];
const ST = { cat: 'spells', q: '', open: null, school: '', cls: '' };
const DEG = [['novato', 'Novato'], ['experiente', 'Experiente'], ['mestre', 'Mestre']];
const paras = (t) => String(t || '').split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('');

export function spellBody(s) {
  const sc = SCHOOLS[s.school] || {};
  return `<div class="dac-spell" style="--sc:${sc.c || '#c9a227'}"><div class="dac-sph"><i>${sc.i || '✦'}</i><div><b>${esc(s.name)}</b><small>${esc(sc.n || '')} · ${esc(s.type)}</small></div></div>
    <div class="dac-tags"><span>Custo <b>${esc(s.cost)}</b></span><span>Tempo <b>${esc(s.time)}</b></span><span>NA <b>${s.tn}</b></span>${s.test && s.test !== 'nenhum' ? `<span>Teste <b>${esc(s.test)}</b></span>` : ''}${s.req ? `<span>Requisito <b>${esc(s.req)}</b></span>` : ''}</div>
    ${paras(s.text)}<p class="hint">Livro Básico, p. ${s.page}</p></div>`;
}
export async function spellDialog(s) {
  await cask(`${spellBody(s)}<div class="row"><button data-x="1">Fechar</button></div>`, 'dadlg');
}
function talentBody(t) {
  return `${t.lore ? paras(t.lore) : ''}<p class="dac-req"><b>Classes:</b> ${t.classes.map((c) => CLASSES[c]?.n || c).join(', ') || '—'}${t.req ? ` · <b>Requisito:</b> ${esc(t.req)}` : ''}</p>${t.text ? `<p><i>${esc(t.text)}</i></p>` : ''}
    ${DEG.map(([k, n]) => (t[k] ? `<p class="dac-deg"><b>${n}:</b> ${esc(t[k])}</p>` : '')).join('')}<p class="hint">Livro Básico, p. ${t.page}</p>`;
}
function bgBody(b) {
  const tb = Array.isArray(b.table) ? [['', b.table]] : [['Elfo', b.table.elfo], ['Humano', b.table.humano]];
  const rows = ['2', '3–4', '5', '6', '7–8', '9', '10–11', '12'];
  return `${paras(b.text)}<h5>Jogando com ${esc(b.name)}</h5><ul>${b.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    ${tb.map(([h, L]) => `<table class="dac-tb"><tr><th>2d6</th><th>Benefício${h ? ` (${h})` : ''}</th></tr>${(L || []).map((x, i) => `<tr><td>${rows[i] || ''}</td><td>${esc(x)}</td></tr>`).join('')}</table>`).join('')}<p class="hint">Livro Básico, p. ${b.page}</p>`;
}
function classBody(c) {
  return `${paras(c.text)}<p><b>Primárias:</b> ${c.prim.map((k) => ABN[k]).join(', ')} · <b>Secundárias:</b> ${c.sec.map((k) => ABN[k]).join(', ')} · <b>Saúde inicial:</b> ${c.health} + CON + 1d6</p><p><b>Grupos de armas:</b> ${esc(c.groups)}</p>
    <table class="dac-tb"><tr><th>Nível</th><th>Poderes</th></tr>${Object.entries(c.levels).map(([lv, L]) => `<tr><td>${lv}</td><td>${L.map((p) => `<b>${esc(p.n)}:</b> ${esc(p.t)}`).join('<br>')}</td></tr>`).join('')}</table>`;
}
export function advBody(a) {
  return `<div class="dac-adv"><div class="dac-advh"><b>${esc(a.name)}</b><small>${esc(a.kind || '')}${a.threat ? ` · ameaça ${esc(a.threat)}` : ''}</small></div>
    <div class="dac-abs">${AB.map((k) => `<span><small>${ABS[k]}</small><b>${sg(a.abil?.[k] ?? 0)}</b></span>`).join('')}</div>
    ${a.focus?.length ? `<p class="dac-foc">Focos: ${a.focus.map((f) => `${ABN[f.ab]} (${esc(f.f)})`).join(', ')}</p>` : ''}
    <div class="dac-vit"><span>Velocidade <b>${a.speed}</b></span><span>Saúde <b>${a.health}</b></span><span>Defesa <b>${a.def}</b></span><span>Armadura <b>${a.ar}</b></span></div>
    <table class="dac-tb"><tr><th>Arma</th><th>Ataque</th><th>Dano</th></tr>${(a.attacks || []).map((x) => `<tr><td>${esc(x.n)}</td><td>${sg(x.atk)}</td><td>${esc(x.dmg)}${x.pen ? ' (P)' : ''}</td></tr>`).join('')}</table>
    ${(a.feats || []).map((f) => `<p><b>${esc(f.n)}:</b> ${esc(f.t)}</p>`).join('')}${a.text ? paras(a.text) : ''}<p class="hint">Livro Básico, p. ${a.page}</p>
    ${isGM() ? `<div class="row"><button data-advmake="${esc(a.id)}" class="primary">${I.plus} Criar ficha deste adversário</button></div>` : ''}</div>`;
}
const BIG = { dragao: 3, 'alto-dragao': 4, arquidemonio: 4, ogro: 2, bronto: 2, cetus: 3, 'silvicola-selvagem': 2, varterral: 3, 'golem-de-pedra': 2, 'golem-de-aco': 2, 'mae-de-ninhada': 3, 'a-mae': 3, wyvern: 2, draco: 2, 'grande-urso': 2, 'urso-negro': 2, 'aranha-gigante': 2, bereskarn: 2, 'leao-grande': 2, 'demonio-do-orgulho': 2, 'espectro-da-rocha-ancestral': 2, 'cavalo-de-montaria': 2, 'cavalo-de-tracao': 2, mula: 2 };
export async function makeAdversary(id) {
  await ensureDA();
  const a = C().adversaries.find((x) => x.id === id);
  if (!a) return;
  const mana = +((a.feats || []).find((f) => /^Mana/.test(f.n))?.t.match(/\d+/) || [0])[0];
  const adv = structuredClone(a);
  await createActor({ kind: 'aadv', name: a.name, data: { accent: '#8a1c1c', size: BIG[a.id] || 1, adv, hp: { cur: a.health, max: a.health }, mp: { cur: mana, max: mana } } });
  toast(`${a.name} criado: arraste a ficha para o mapa (cada token ganha a sua cópia)`);
}

// ------------------------------------------------------------------ aba
export function initDaComp() {
  const el = $('#tab-acomp');
  if (!el) return;
  const draw = async () => {
    if (!isDA()) return;
    if (!DAD.ready) { el.innerHTML = '<p class="hint">Carregando o conteúdo…</p>'; await ensureDA(); }
    if (DAD.err) { el.innerHTML = `<p class="hint">${esc(DAD.err)}</p>`; return; }
    const keep = el.querySelector('.dclist')?.scrollTop || 0;
    const q = norm(ST.q);
    const hit = (...xs) => !q || xs.some((x) => norm(x).includes(q));
    const row = (key, title, sub, body, style = '') => `<div class="dcrow ${ST.open === key ? 'open' : ''}" ${style}><button data-open="${esc(key)}"><b>${esc(title)}</b><small>${sub}</small></button>${ST.open === key ? `<div class="dcbody">${body()}</div>` : ''}</div>`;
    let filters = '', rows = '';
    const c = C();
    if (ST.cat === 'spells') {
      filters = `<div class="row wrap"><select data-f="school"><option value="">Todas as escolas</option>${Object.entries(SCHOOLS).map(([k, x]) => `<option value="${k}" ${ST.school === k ? 'selected' : ''}>${x.n}</option>`).join('')}</select></div>`;
      rows = c.spells.filter((s) => (!ST.school || s.school === ST.school) && hit(s.name, s.text)).sort((a, b) => a.name.localeCompare(b.name)).map((s) => row(`s:${s.id}`, s.name, `<i class="sdot" style="background:${SCHOOLS[s.school]?.c}"></i>${SCHOOLS[s.school]?.n} · ${esc(s.type)} · ${s.mp} PM · NA ${s.tn}`, () => spellBody(s))).join('');
    } else if (ST.cat === 'talents' || ST.cat === 'specs') {
      const L = ST.cat === 'talents' ? c.talents : c.specializations;
      filters = `<div class="row wrap"><select data-f="cls"><option value="">Todas as classes</option>${Object.entries(CLASSES).map(([k, x]) => `<option value="${k}" ${ST.cls === k ? 'selected' : ''}>${x.n}</option>`).join('')}</select></div>`;
      rows = L.filter((t) => (!ST.cls || t.classes.includes(ST.cls)) && hit(t.name, t.novato, t.experiente, t.mestre)).sort((a, b) => a.name.localeCompare(b.name)).map((t) => row(`t:${t.id}`, t.name, `${t.classes.map((x) => CLASSES[x]?.n || x).join(', ')}${t.req ? ` · ${esc(t.req)}` : ''}`, () => talentBody(t))).join('');
    } else if (ST.cat === 'bgs') {
      rows = c.backgrounds.filter((b) => hit(b.name, b.text)).map((b) => row(`b:${b.id}`, b.name, `${esc(b.race)} · ${b.classes.map((x) => CLASSES[x]?.n || x).join(', ')}`, () => bgBody(b))).join('');
    } else if (ST.cat === 'classes') {
      rows = Object.values(c.classes).map((x) => row(`c:${x.id}`, x.name, `Saúde ${x.health} · ${x.prim.map((k) => ABS[k]).join(' ')}`, () => classBody(x))).join('');
    } else if (ST.cat === 'focus') {
      rows = AB.map((k) => `<h4>${ABN[k]}</h4>${(c.focuses[k] || []).filter((f) => hit(f.n, f.t)).map((f) => `<div class="dcrow"><div class="dcline"><b>${esc(f.n)}</b><small>${esc(f.t)}</small></div></div>`).join('')}`).join('');
    } else if (ST.cat === 'stunts') {
      const T = [['combate', 'Combate'], ['magia', 'Magia'], ['magia_avancada', 'Magia avançada'], ['magia_criacao', 'Magia de Criação avançada'], ['magia_entropia', 'Magia de Entropia avançada'], ['magia_espirito', 'Magia de Espírito avançada'], ['magia_primal', 'Magia Primal avançada'], ['exploracao', 'Exploração'], ['interpretacao', 'Interpretação']];
      rows = `<p class="hint">Números duplos num teste bem-sucedido geram pontos de façanha iguais ao Dado do Dragão.</p>` + T.map(([k, n]) => `<h4>${n}</h4><table class="dac-tb st"><tr><th>PF</th><th>Façanha</th></tr>${(c.stunts[k] || []).filter((s) => hit(s.n, s.t)).map((s) => `<tr><td>${esc(String(s.cost))}</td><td><b>${esc(s.n)}:</b> ${esc(s.t)}</td></tr>`).join('')}</table>`).join('');
    } else if (ST.cat === 'gear') {
      rows = `<h4>Armas</h4><table class="dac-tb"><tr><th>Arma</th><th>Grupo</th><th>Dano</th><th>FOR</th><th>Custo</th></tr>${c.weapons.filter((w) => hit(w.name, w.group)).map((w) => `<tr><td>${esc(w.name)}</td><td>${esc(w.group)}</td><td>${esc(w.dmg)}</td><td>${w.str ?? '—'}</td><td>${esc(w.cost || '')}</td></tr>`).join('')}</table>
        <h4>Armaduras e escudos</h4><table class="dac-tb"><tr><th>Item</th><th>Valor</th><th>Pen.</th><th>Custo</th></tr>${c.armor.filter((a) => hit(a.name)).map((a) => `<tr><td>${esc(a.name)}</td><td>${a.shield ? `+${a.def} Def.` : a.ar}</td><td>${a.shield ? '—' : `−${a.pen}`}</td><td>${esc(a.cost || '')}</td></tr>`).join('')}</table>`;
    } else if (ST.cat === 'adv') {
      rows = c.adversaries.filter((a) => hit(a.name, a.kind, a.text)).map((a) => row(`a:${a.id}`, a.name, `${esc(a.kind || 'adversário')} · Saúde ${a.health} · Def ${a.def} · Arm ${a.ar}${a.threat ? ` · ${esc(a.threat)}` : ''}`, () => advBody(a))).join('');
    } else if (ST.cat === 'books') {
      rows = `<p class="hint">Os livros ficam só neste computador. O leitor abre numa janela; a busca procura em todos.</p><div class="dac-books">${[['dragon-age-rpg-livro-basico', 'Livro Básico', 'Regras, Thedas, magia, adversários'], ['cronicas-de-thedas', 'Crônicas de Thedas', 'Aventuras'], ['sobre-o-luar-do-lobisomem', 'Sobre o Luar do Lobisomem', 'Aventura'], ['referencias-de-jogo', 'Referências de Jogo', 'Escudo do Mestre'], ['errata', 'Errata', 'Correções oficiais'], ['the-world-of-thedas-vol-1', 'The World of Thedas — Vol. 1', 'Lore (inglês)'], ['faces-of-thedas', 'Faces of Thedas', 'Personagens (inglês)']].map(([id, n, x]) => `<button data-book="${id}"><i>${I.book}</i><b>${esc(n)}</b><small>${esc(x)}</small></button>`).join('')}</div>`;
    }
    el.innerHTML = `<div class="dctop"><input type="search" id="dacq" placeholder="Buscar…" value="${esc(ST.q)}"></div>
      <div class="dccats">${CATS.map(([k, n]) => `<button data-cat="${k}" class="${ST.cat === k ? 'on' : ''}">${n}</button>`).join('')}</div>${filters}<div class="dclist">${rows || '<p class="empty">Nada encontrado.</p>'}</div>`;
    const l = el.querySelector('.dclist');
    if (l) l.scrollTop = keep;
  };
  el.oninput = (e) => { if (e.target.id === 'dacq') { ST.q = e.target.value; clearTimeout(el._t); el._t = setTimeout(() => { draw().then(() => { const i = $('#dacq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 220); } };
  el.onchange = (e) => { const f = e.target.dataset.f; if (f) { ST[f] = e.target.value; draw(); } };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.cat) { ST.cat = b.dataset.cat; ST.open = null; return draw(); }
    if (b.dataset.open) { ST.open = ST.open === b.dataset.open ? null : b.dataset.open; return draw(); }
    if (b.dataset.advmake) return makeAdversary(b.dataset.advmake);
    if (b.dataset.book) return openReader(b.dataset.book);
  };
  on('reset', draw);
  on('daCompCat', (c) => { ST.cat = c; ST.open = null; draw(); });
  draw();
}

// ------------------------------------------------------------------ leitor de livros
const RD = { book: null, page: 0, q: '', hits: [] };
export async function openReader(id, page = 0) {
  let w = $('#dareader');
  if (!w) {
    w = document.createElement('div');
    w.id = 'dareader';
    w.className = 'win dareader';
    w.style.zIndex = topZ();
    $('#windows').append(w);
    w.addEventListener('pointerdown', () => (w.style.zIndex = topZ()));
    w.onclick = readerClick;
    w.onkeydown = (e) => { if (e.target.id === 'drq' && e.key === 'Enter') { RD.q = e.target.value; search(); } if (e.target.id === 'drp' && e.key === 'Enter') { RD.page = Math.max(0, (+e.target.value || 1) - 1); drawReader(); } };
    // arrastar pela barra de título
    w.addEventListener('pointerdown', (e) => {
      const hd = e.target.closest('header');
      if (!hd || e.target.closest('button,input')) return;
      const r = w.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
      const mv = (m) => { w.style.left = `${Math.max(-r.width + 80, m.clientX - ox)}px`; w.style.top = `${Math.max(0, m.clientY - oy)}px`; };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
  }
  w.innerHTML = '<header><span class="ttl">LIVROS</span><button class="x" data-rclose="1">✕</button></header><div class="body"><p class="hint">Carregando os livros…</p></div>';
  const books = await ensureBooks();
  if (!books.length) { w.querySelector('.body').innerHTML = '<p class="hint">Os livros não estão neste computador (data/dragonage/books.json).</p>'; return; }
  RD.book = books.find((b) => b.id === id) || books[0];
  RD.page = page;
  drawReader();
}
function search() {
  const q = norm(RD.q);
  RD.hits = [];
  if (q.length < 3) return drawReader();
  for (const b of DAD.books || []) b.pages.forEach((p, i) => { const n = norm(p); const k = n.indexOf(q); if (k >= 0 && RD.hits.length < 200) RD.hits.push({ b: b.id, i, s: p.slice(Math.max(0, k - 60), k + 100) }); });
  drawReader();
}
function drawReader() {
  const w = $('#dareader');
  if (!w || !RD.book) return;
  const b = RD.book;
  const n = b.pages.length;
  RD.page = Math.max(0, Math.min(n - 1, RD.page));
  const txt = b.pages[RD.page] || '';
  const q = norm(RD.q);
  const mark = (p) => { const e = esc(p); if (q.length < 3) return e; const i = norm(p).indexOf(q); return i < 0 ? e : esc(p.slice(0, i)) + `<mark>${esc(p.slice(i, i + RD.q.length))}</mark>` + esc(p.slice(i + RD.q.length)); };
  w.querySelector('.ttl').textContent = `LIVROS // ${b.name}`;
  w.querySelector('.body').innerHTML = `<div class="dar-top"><select data-rbook="1">${(DAD.books || []).map((x) => `<option value="${x.id}" ${x.id === b.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <button data-rp="-1" ${RD.page ? '' : 'disabled'}>‹</button><input id="drp" type="number" min="1" max="${n}" value="${RD.page + 1}"><small>/ ${n}</small><button data-rp="1" ${RD.page < n - 1 ? '' : 'disabled'}>›</button>
      <input id="drq" type="search" placeholder="Buscar em todos os livros (Enter)" value="${esc(RD.q)}"></div>
    <div class="dar-main">${RD.hits.length ? `<div class="dar-hits">${RD.hits.map((h) => `<button data-rhit="${h.b}|${h.i}"><b>${esc((DAD.books.find((x) => x.id === h.b) || {}).name || '')} · p. ${h.i + 1}</b><small>…${esc(h.s)}…</small></button>`).join('')}</div>` : ''}
      <article class="dar-page">${txt.split(/\n{2,}/).map((p) => (p.length < 60 && !/[.:,;]$/.test(p) && /^[A-ZÁ-Ú]/.test(p) ? `<h4>${mark(p)}</h4>` : `<p>${mark(p)}</p>`)).join('') || '<p class="hint">Página sem texto (imagem).</p>'}</article></div>`;
  w.querySelector('.dar-page').scrollTop = 0;
  w.querySelector('[data-rbook]').onchange = (e) => { RD.book = DAD.books.find((x) => x.id === e.target.value); RD.page = 0; drawReader(); };
}
function readerClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.rclose) { $('#dareader')?.remove(); return; }
  if (b.dataset.rp) { RD.page += +b.dataset.rp; drawReader(); return; }
  if (b.dataset.rhit) { const [bid, i] = b.dataset.rhit.split('|'); RD.book = DAD.books.find((x) => x.id === bid); RD.page = +i; drawReader(); }
}

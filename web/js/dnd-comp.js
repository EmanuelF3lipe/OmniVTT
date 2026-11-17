// D&D 5e — compêndio (aba), bestiário com montador de encontros e seletores de magia/item/talento.
import { S, on, send, isGM, createActor, viewScene } from './net.js';
import { $, esc, toast, randomId } from './util.js';
import * as R from './dnd-rules.js';
import { DD, ensureData, edition, forEd } from './dnd-data.js';
import { cwin, cwinClose } from './cpr-ui.js';
import { fmtText, showSpell } from './dnd-sheet.js';
import { ptTime, ptRange, ptDur, spellTags, compTxt, speciesChips, traitHTML, traitName } from './dnd.js';

const { sg } = R;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const crOpts = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))];

// ================================================================ fichas a partir do catálogo
/** Cria a ficha de um monstro do bestiário. hpMode: 'avg' | 'roll'. */
export async function createMonster(mo, o = {}) {
  const data = { ed: mo.ed || edition(), accent: '#b3392f', mon: structuredClone(mo), hp: { cur: +mo.hp || 1, max: +mo.hp || 1, temp: 0 }, legUsed: 0, used: {}, spent: {} };
  const id = await createActor({ kind: 'dmon', name: o.name || mo.name, img: o.img || '', data });
  if (o.roll && mo.hd) send('roll', { actor: mo.name, label: 'Pontos de Vida', expr: mo.hd, meta: { dnd: { k: 'mhp', actor: id } } });
  return id;
}

// ================================================================ aba do compêndio
const CATS = [['spells', 'Magias'], ['monsters', 'Monstros'], ['items', 'Itens mágicos'], ['gear', 'Equipamento'], ['feats', 'Talentos'], ['species', 'Espécies'], ['backgrounds', 'Antecedentes'], ['classes', 'Classes'], ['conditions', 'Condições'], ['rules', 'Regras']];
export function initDndComp() {
  const el = $('#tab-dcomp');
  if (!el) return;
  const st = { cat: 'spells', q: '', ed: 'mesa', open: null, lvl: '', cls: '', school: '', cr0: '', cr1: '', type: '', rar: '', src: '' };
  const draw = async () => {
    if (S.world?.system !== 'dnd') return;
    if (!DD.ready) { el.innerHTML = '<p class="hint">Carregando o conteúdo…</p>'; await ensureData(); }
    const ed = edition();
    const keep = el.querySelector('.dclist')?.scrollTop || 0;
    const head = `<div class="dctop"><input type="search" id="dcq" placeholder="Buscar…" value="${esc(st.q)}">
      <select id="dced" title="Edição"><option value="mesa" ${st.ed === 'mesa' ? 'selected' : ''}>Edição da mesa (${ed}) + legado</option><option value="2024" ${st.ed === '2024' ? 'selected' : ''}>Só 2024</option><option value="2014" ${st.ed === '2014' ? 'selected' : ''}>Só 2014</option><option value="all" ${st.ed === 'all' ? 'selected' : ''}>Todas</option></select></div>
      <div class="dccats">${CATS.map(([k, n]) => `<button data-cat="${k}" class="${st.cat === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    const pick = (list) => (st.ed === 'mesa' ? forEd(list, ed) : st.ed === 'all' ? list : list.filter((x) => x.ed === st.ed));
    const q = norm(st.q);
    const srcSel = (list) => { const srcs = [...new Set(list.map((x) => x.src))].sort(); return srcs.length > 1 ? `<select data-f="src"><option value="">Todos os livros</option>${srcs.map((s) => `<option ${st.src === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''; };
    let filters = '', rows = '';
    const row = (key, title, sub, body) => `<div class="dcrow ${st.open === key ? 'open' : ''}"><button data-open="${esc(key)}"><b>${esc(title)}</b><small>${sub}</small></button>${st.open === key ? `<div class="dcbody">${body()}</div>` : ''}</div>`;
    if (st.cat === 'spells') {
      let L = pick(DD.spells);
      filters = `<div class="row wrap"><select data-f="lvl"><option value="">Todos os círculos</option>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}" ${st.lvl === String(n) ? 'selected' : ''}>${n ? n + 'º círculo' : 'Truques'}</option>`).join('')}</select>
        <select data-f="cls"><option value="">Todas as classes</option>${Object.keys(R.CLASS_PT).map((c) => `<option value="${c}" ${st.cls === c ? 'selected' : ''}>${R.CLASS_PT[c]}</option>`).join('')}</select>
        <select data-f="school"><option value="">Todas as escolas</option>${Object.entries(R.SCHOOL_PT).map(([k, n]) => `<option value="${k}" ${st.school === k ? 'selected' : ''}>${n}</option>`).join('')}</select>${srcSel(L)}</div>`;
      L = L.filter((s) => (!q || norm(s.name).includes(q)) && (st.lvl === '' || s.lvl === +st.lvl) && (!st.cls || (s.cls || []).some((c) => c.toLowerCase() === st.cls)) && (!st.school || s.school === st.school) && (!st.src || s.src === st.src)).sort((a, b) => a.lvl - b.lvl || a.name.localeCompare(b.name));
      rows = L.slice(0, 400).map((s) => row(`s:${s.id}:${s.ed}`, s.name, `${s.lvl ? s.lvl + 'º' : 'truque'} · ${R.SCHOOL_PT[s.school] || s.school}${s.conc ? ' · C' : ''}${s.ritual ? ' · R' : ''} · ${esc(s.src)} ${s.ed}`, () => spellBody(s))).join('') + more(L.length);
    } else if (st.cat === 'monsters') {
      let L = pick(DD.monsters);
      const types = [...new Set(L.map((m) => (m.type || '').split(' (')[0]))].filter(Boolean).sort();
      filters = `<div class="row wrap"><select data-f="cr0"><option value="">ND mín.</option>${crOpts.map((c) => `<option ${st.cr0 === c ? 'selected' : ''}>${c}</option>`).join('')}</select><select data-f="cr1"><option value="">ND máx.</option>${crOpts.map((c) => `<option ${st.cr1 === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
        <select data-f="type"><option value="">Todos os tipos</option>${types.map((t) => `<option ${st.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${srcSel(L)}${isGM() ? '<button data-bestiary="1" class="primary">🐉 Abrir bestiário</button>' : ''}</div>`;
      L = L.filter((m) => (!q || norm(m.name).includes(q)) && (!st.cr0 || R.crNum(m.cr) >= R.crNum(st.cr0)) && (!st.cr1 || R.crNum(m.cr) <= R.crNum(st.cr1)) && (!st.type || (m.type || '').startsWith(st.type)) && (!st.src || m.src === st.src)).sort((a, b) => R.crNum(a.cr) - R.crNum(b.cr) || a.name.localeCompare(b.name));
      rows = L.slice(0, 400).map((m) => row(`m:${m.id}:${m.ed}:${m.src}`, m.name, `ND ${m.cr} · ${esc(m.type || '')} · CA ${m.ac} · PV ${m.hp} · ${esc(m.src)}`, () => monBody(m))).join('') + more(L.length);
    } else if (st.cat === 'items') {
      let L = pick(DD.items);
      filters = `<div class="row wrap"><select data-f="rar"><option value="">Todas as raridades</option>${Object.entries(R.RARITY_PT).map(([k, n]) => `<option value="${k}" ${st.rar === k ? 'selected' : ''}>${n}</option>`).join('')}</select><select data-f="type"><option value="">Todos os tipos</option>${['armor', 'weapon', 'wondrous item', 'potion', 'ring', 'rod', 'scroll', 'staff', 'wand'].map((t) => `<option ${st.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select>${srcSel(L)}</div>`;
      L = L.filter((i) => (!q || norm(i.name).includes(q)) && (!st.rar || i.rarity === st.rar) && (!st.type || i.cat === st.type) && (!st.src || i.src === st.src)).sort((a, b) => a.name.localeCompare(b.name));
      rows = L.slice(0, 400).map((i) => row(`i:${i.id}:${i.ed}`, i.name, `${R.RARITY_PT[i.rarity] || i.rarity} · ${esc(i.cat)}${i.attune ? ' · sintonia' : ''} · ${esc(i.src)}`, () => `${fmtText(i.text)}<p class="hint">${esc(i.src)}${i.page ? ` p.${i.page}` : ''}</p>`)).join('') + more(L.length);
    } else if (st.cat === 'gear') {
      const L = [...R.WEAPONS.map((w) => ({ ...w, k: 'Arma' })), ...R.ARMORS.map((a) => ({ ...a, k: 'Armadura' })), ...R.GEAR.map((g) => ({ ...g, k: 'Equipamento' })), ...R.TOOLS.map((t) => ({ ...t, k: 'Ferramenta' }))].filter((x) => !q || norm(x.name).includes(q));
      rows = L.map((x) => `<div class="dcrow"><div class="dcline"><b>${esc(x.name)}</b><small>${x.k}${x.d ? ` · ${x.d} ${R.DMG[x.t] || ''} · ${x.props.map((p) => R.PROP_PT[p.split(':')[0]] || p).join(', ')}${x.mastery ? ` · maestria ${x.mastery}` : ''}` : ''}${x.ac ? ` · CA ${x.type === 'shield' ? '+2' : x.ac}${x.dex === 99 ? ' + DES' : x.dex ? ' + DES (máx. 2)' : ''}` : ''} · ${x.cost >= 1 ? x.cost + ' po' : Math.round(x.cost * 100) + ' pc'} · ${x.wt} lb</small></div></div>`).join('');
    } else if (st.cat === 'feats') {
      const L = pick(DD.feats).filter((f) => !q || norm(f.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name));
      rows = L.map((f) => row(`f:${f.id}:${f.ed}`, f.name, `${esc(f.cat || '')}${f.pre ? ' · ' + esc(f.pre) : ''} · ${esc(f.src)} ${f.ed}`, () => fmtText(f.text))).join('');
    } else if (st.cat === 'species') {
      const L = pick(DD.species).filter((f) => !q || norm(f.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name));
      rows = L.map((s) => row(`p:${s.id}:${s.ed}`, s.name, `${esc(s.size || '')} · ${s.speed || 30} ft · ${esc(s.src)} ${s.ed}`, () => `<div class="dchips">${speciesChips(s)}</div>${s.desc ? `<details class="bdesc"><summary>Descrição</summary>${fmtText(s.desc)}</details>` : ''}${(s.traits || []).map((t) => `<div class="btrait"><b>${esc(traitName(t.n))}</b>${traitHTML(t)}</div>`).join('') || fmtText(s.text)}`)).join('');
    } else if (st.cat === 'backgrounds') {
      const L = pick(DD.backgrounds).filter((f) => !q || norm(f.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name));
      rows = L.map((b) => row(`b:${b.id}:${b.ed}`, b.name, `${(b.skills || []).map((k) => R.SKILLS[k]?.[0] || k).join(', ')} · ${esc(b.src)} ${b.ed}`, () => `${b.abil ? `<p><b>Atributos:</b> ${b.abil.map((k) => R.ABN[k]).join(', ')}</p>` : ''}${b.feat ? `<p><b>Talento:</b> ${esc(b.feat)}</p>` : ''}${b.tool ? `<p><b>Ferramenta:</b> ${esc(b.tool)}</p>` : ''}${b.equip ? `<p><b>Equipamento:</b> ${esc(b.equip)}</p>` : ''}${fmtText(b.text || '')}`)).join('');
    } else if (st.cat === 'classes') {
      const eds = st.ed === 'mesa' ? [ed] : st.ed === 'all' ? ['2024', '2014'] : [st.ed];
      rows = eds.flatMap((e) => Object.keys(R.CLASS_PT).map((c) => {
        const def = R.classDef(c, e);
        const txt = DD.classText[e]?.[c] || [];
        const subs = DD.subclasses.filter((s) => s.cls === c && (st.ed === 'mesa' || st.ed === 'all' || s.ed === e));
        if (q && !norm(R.CLASS_PT[c] + ' ' + R.CLASS_EN[c] + ' ' + subs.map((s) => s.name).join(' ')).includes(q)) return '';
        return row(`c:${c}:${e}`, `${R.CLASS_PT[c]} (${R.CLASS_EN[c]})`, `d${def.hd} · ${def.saves.map((k) => R.ABS[k]).join(', ')}${def.caster ? ` · conjurador ${def.caster}` : ''} · ${subs.length} subclasses · ${e}`, () => `
          <p><b>Proficiências:</b> armaduras ${def.armor.join(', ') || 'nenhuma'}; armas ${def.weapons.join(', ')}; perícias: escolha ${def.skills[0]} entre ${def.skills[1].map((k) => R.SKILLS[k][0]).join(', ')}.</p>
          ${(txt.length ? txt : Object.entries(def.feat || {}).flatMap(([l, fs]) => fs.map((n) => ({ lvl: +l, n, t: '' })))).map((f) => `<details><summary>Nível ${f.lvl}: ${esc(f.n)}</summary>${fmtText(f.t || 'Descrição no livro.')}</details>`).join('')}
          <h5>SUBCLASSES</h5>${subs.map((s) => `<details><summary>${esc(s.name)} <small>${esc(s.src)} ${s.ed}</small></summary>${s.desc ? `<p class="hint">${esc(s.desc)}</p>` : ''}${s.feats.map((f) => `<p><b>Nível ${f.lvl}: ${esc(f.n)}.</b></p>${fmtText(f.t)}`).join('')}</details>`).join('') || '<p class="empty">—</p>'}`);
      })).join('');
    } else if (st.cat === 'conditions') {
      rows = Object.entries(R.CONDITIONS).filter(([, c]) => !q || norm(c.n).includes(q)).map(([k, c]) => {
        const g = DD.glossary.find((x) => x.tag === 'Condition' && norm(x.n) === k);
        return row(`k:${k}`, `${c.i} ${c.n}`, k, () => (g ? fmtText(g.t) : `<p>${esc(c.d)}</p>`));
      }).join('');
    } else if (st.cat === 'rules') {
      const L = DD.glossary.filter((x) => !q || norm(x.n + ' ' + x.t).includes(q));
      rows = L.map((x, i) => row(`r:${i}`, x.n, `${esc(x.tag || 'regra')} · ${esc(x.src || 'SRD 5.2.1')}`, () => fmtText(x.t))).join('');
    }
    el.innerHTML = `${head}${filters}<div class="dclist">${rows || '<p class="empty">Nada encontrado.</p>'}</div>
      <p class="hint lic">${esc(DD.license || '')} Conteúdo marcado com outros livros foi extraído dos livros do anfitrião e fica só nesta mesa.</p>`;
    const lst = el.querySelector('.dclist');
    if (lst) lst.scrollTop = keep;
  };
  const more = (n) => (n > 400 ? `<p class="hint">Mostrando 400 de ${n}. Refine a busca.</p>` : '');
  el.oninput = (e) => { if (e.target.id === 'dcq') { st.q = e.target.value; clearTimeout(st.t); st.t = setTimeout(draw, 180); } };
  el.onchange = (e) => {
    if (e.target.id === 'dced') { st.ed = e.target.value; return draw(); }
    if (e.target.dataset.f) { st[e.target.dataset.f] = e.target.value; return draw(); }
  };
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.cat) { st.cat = b.dataset.cat; st.open = null; st.src = ''; st.type = ''; return draw(); }
    if (b.dataset.open) { st.open = st.open === b.dataset.open ? null : b.dataset.open; return draw(); }
    if (b.dataset.bestiary) return openBestiary();
    if (b.dataset.mkmon) {
      const mo = DD.monsters.find((m) => `${m.id}:${m.ed}:${m.src}` === b.dataset.mkmon);
      if (mo) { await createMonster(mo); toast(`${mo.name} adicionado aos Monstros e NPCs`); }
    }
  };
  on('reset', () => { if (S.world?.system === 'dnd') draw(); });
  on('ops', () => { if (S.world?.system === 'dnd' && !el.contains(document.activeElement)) draw(); });
}
function spellBody(s) {
  return `<p><b>Tempo:</b> ${esc(ptTime(s.time))}${s.ritual ? ' (ritual)' : ''} · <b>Alcance:</b> ${esc(ptRange(s.range))} · <b>Componentes:</b> ${esc(compTxt(s))} · <b>Duração:</b> ${s.conc ? 'Concentração, ' : ''}${esc(ptDur(s.dur))}</p>${spellTags(s)}${fmtText(s.text)}${s.higher ? `<p><b>${s.lvl ? 'Em círculos superiores.' : 'Melhoria de truque.'}</b> ${esc(s.higher)}</p>` : ''}<p class="hint">${esc((s.cls || []).join(', '))} · ${esc(s.src)}${s.page ? ` p.${s.page}` : ''}</p>`;
}
function monBody(m) {
  const ab = R.AB.map((k) => `<span><b>${R.ABS[k]}</b> ${m[k]} (${sg(R.mod(m[k]))})</span>`).join('');
  const sec = (k, t) => (m[k]?.length ? `<h5>${t}</h5>${m[k].map((x) => `<p><b>${esc(x.n)}.</b> ${esc(x.t)}</p>`).join('')}` : '');
  return `<p class="hint">${esc(R.SIZE_PT[m.size] || m.size)} ${esc(m.type)}, ${esc(m.align || '')}</p><p><b>CA</b> ${m.ac} · <b>PV</b> ${m.hp} (${esc(m.hd || '')}) · <b>Desl.</b> ${Object.entries(m.speed || {}).filter(([k]) => k !== 'hover').map(([k, v]) => `${k === 'walk' ? '' : k + ' '}${v} ft`).join(', ')}</p>
    <div class="mabs sm">${ab}</div>${m.saves ? `<p><b>Salvaguardas</b> ${Object.entries(m.saves).map(([k, v]) => `${R.ABS[k]} ${sg(v)}`).join(', ')}</p>` : ''}${m.skills ? `<p><b>Perícias</b> ${Object.entries(m.skills).map(([k, v]) => `${R.SKILLS[k]?.[0] || k} ${sg(v)}`).join(', ')}</p>` : ''}
    ${m.res ? `<p><b>Resistências</b> ${esc(m.res)}</p>` : ''}${m.imm ? `<p><b>Imunidades</b> ${esc(m.imm)}</p>` : ''}<p><b>Sentidos</b> ${esc(m.senses || '—')}; PP ${m.pp} · <b>Idiomas</b> ${esc(m.langs || '—')} · <b>ND</b> ${m.cr} (${(+m.xp || 0).toLocaleString('pt-BR')} XP)</p>
    ${sec('traits', 'TRAÇOS')}${sec('actions', 'AÇÕES')}${sec('bonus', 'AÇÕES BÔNUS')}${sec('reactions', 'REAÇÕES')}${sec('legendary', 'AÇÕES LENDÁRIAS')}
    ${isGM() ? `<div class="row"><button data-mkmon="${esc(`${m.id}:${m.ed}:${m.src}`)}" class="primary">+ Criar ficha</button></div>` : ''}<p class="hint">${esc(m.src)}${m.page ? ` p.${m.page}` : ''}</p>`;
}

// ================================================================ bestiário + encontros
export async function openBestiary() {
  await ensureData();
  const w = cwin('dbest', 'BESTIÁRIO // MONSTROS PRONTOS', 'dbestw');
  const st = w.st ||= { q: '', cr0: '', cr1: '', type: '', size: '', src: '', ed: 'mesa', enc: [], party: [4, 1], roll: false, open: null };
  const draw = () => {
    const ed = edition();
    let L = st.ed === 'mesa' ? forEd(DD.monsters, ed) : st.ed === 'all' ? DD.monsters : DD.monsters.filter((m) => m.ed === st.ed);
    const types = [...new Set(L.map((m) => (m.type || '').split(' (')[0]))].filter(Boolean).sort();
    const srcs = [...new Set(L.map((m) => m.src))].sort();
    const q = norm(st.q);
    L = L.filter((m) => (!q || norm(m.name).includes(q)) && (!st.cr0 || R.crNum(m.cr) >= R.crNum(st.cr0)) && (!st.cr1 || R.crNum(m.cr) <= R.crNum(st.cr1)) && (!st.type || (m.type || '').startsWith(st.type)) && (!st.size || m.size === st.size) && (!st.src || m.src === st.src))
      .sort((a, b) => R.crNum(a.cr) - R.crNum(b.cr) || a.name.localeCompare(b.name));
    const key = (m) => `${m.id}:${m.ed}:${m.src}`;
    const cards = L.slice(0, 300).map((m) => `<div class="mcard ${st.open === key(m) ? 'open' : ''}"><div class="mch" data-mopen="${esc(key(m))}"><b>${esc(m.name)}</b><em>ND ${m.cr}</em></div>
      <small>${esc(R.SIZE_PT[m.size] || m.size)} ${esc(m.type)} · CA ${m.ac} · PV ${m.hp} · ${esc(m.src)}${m.ed === '2014' ? ' (2014)' : ''}</small>
      <div class="row"><button data-madd="${esc(key(m))}" title="Adicionar ao encontro">+ Encontro</button><button data-mmk="${esc(key(m))}" class="primary">Criar ficha</button></div>
      ${st.open === key(m) ? `<div class="mcb">${monBody(m)}</div>` : ''}</div>`).join('');
    // encontro
    const enc = st.enc.map((e) => ({ ...e, m: DD.monsters.find((m) => key(m) === e.k) })).filter((e) => e.m);
    const n = enc.reduce((s, e) => s + e.n, 0);
    const xp = enc.reduce((s, e) => s + (R.CR_XP[e.m.cr] || +e.m.xp || 0) * e.n, 0);
    const [pc, lvl] = st.party;
    let diff = '';
    if (n) {
      if (ed === '2024') {
        const b = R.XP_BUDGET_2024[Math.min(20, Math.max(1, lvl)) - 1].map((x) => x * pc);
        diff = `XP total <b>${xp.toLocaleString('pt-BR')}</b> — orçamento do grupo: Baixa ${b[0]}, Moderada ${b[1]}, Alta ${b[2]} → <b>${xp <= b[0] ? 'BAIXA' : xp <= b[1] ? 'MODERADA' : xp <= b[2] ? 'ALTA' : 'ACIMA DE ALTA'}</b>`;
      } else {
        const t = R.XP_THRESH_2014[Math.min(20, Math.max(1, lvl)) - 1].map((x) => x * pc);
        const adj = Math.round(xp * R.encounterMult2014(n));
        diff = `XP ${xp.toLocaleString('pt-BR')} × ${R.encounterMult2014(n)} = <b>${adj.toLocaleString('pt-BR')}</b> ajustado — Fácil ${t[0]}, Média ${t[1]}, Difícil ${t[2]}, Mortal ${t[3]} → <b>${adj < t[1] ? 'FÁCIL' : adj < t[2] ? 'MÉDIA' : adj < t[3] ? 'DIFÍCIL' : 'MORTAL'}</b>`;
      }
    }
    w.body.innerHTML = `<div class="dbest">
      <div class="dbleft"><div class="row wrap"><input type="search" data-bq="1" placeholder="Buscar monstro…" value="${esc(st.q)}" class="grow">
        <select data-bf="ed"><option value="mesa" ${st.ed === 'mesa' ? 'selected' : ''}>Edição da mesa + legado</option><option value="2024" ${st.ed === '2024' ? 'selected' : ''}>2024</option><option value="2014" ${st.ed === '2014' ? 'selected' : ''}>2014</option><option value="all" ${st.ed === 'all' ? 'selected' : ''}>Todas</option></select></div>
        <div class="row wrap"><select data-bf="cr0"><option value="">ND mín.</option>${crOpts.map((c) => `<option ${st.cr0 === c ? 'selected' : ''}>${c}</option>`).join('')}</select><select data-bf="cr1"><option value="">ND máx.</option>${crOpts.map((c) => `<option ${st.cr1 === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
        <select data-bf="type"><option value="">Tipo</option>${types.map((t) => `<option ${st.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><select data-bf="size"><option value="">Tamanho</option>${Object.entries(R.SIZE_PT).map(([k, v]) => `<option value="${k}" ${st.size === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <select data-bf="src"><option value="">Todos os livros</option>${srcs.map((s) => `<option ${st.src === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" data-bf="roll" ${st.roll ? 'checked' : ''}><span>Rolar PV</span></label></div>
        <p class="hint">${L.length} monstros${L.length > 300 ? ' (mostrando 300 — refine a busca)' : ''}. “Criar ficha” coloca o monstro em MONSTROS E NPCs; arraste para o mapa (cada token ganha a sua cópia).</p>
        <div class="mgrid">${cards || '<p class="empty">Nada encontrado.</p>'}</div></div>
      <div class="dbright"><h4>ENCONTRO</h4>
        <div class="row">${['Jogadores', 'Nível médio'].map((l, i) => `<label class="fld"><span>${l.toUpperCase()}</span><input type="number" data-party="${i}" min="1" max="${i ? 20 : 10}" value="${st.party[i]}"></label>`).join('')}</div>
        ${enc.map((e, i) => `<div class="encrow"><b>${esc(e.m.name)}</b><small>ND ${e.m.cr}</small><input type="number" data-encn="${i}" min="1" max="30" value="${e.n}"><button class="x" data-encrm="${i}">✕</button></div>`).join('') || '<p class="empty">Adicione monstros com “+ Encontro”.</p>'}
        <p class="encdiff">${diff}</p>
        ${n ? '<div class="row"><button data-encmk="1" class="primary">Criar todas as fichas</button><button data-encclr="1">Limpar</button></div>' : ''}
        <p class="hint">${ed === '2024' ? 'Dificuldade pelo orçamento de XP do Guia do Mestre 2024 (soma simples de XP).' : 'Dificuldade pelos limiares do Guia do Mestre 2014, com o multiplicador pelo número de monstros.'}</p></div></div>`;
  };
  w.body.oninput = (e) => { if (e.target.dataset.bq) { st.q = e.target.value; clearTimeout(st.t); st.t = setTimeout(() => { draw(); const i = w.body.querySelector('[data-bq]'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }, 200); } };
  w.body.onchange = (e) => {
    const t = e.target;
    if (t.dataset.bf) { st[t.dataset.bf] = t.type === 'checkbox' ? t.checked : t.value; return draw(); }
    if (t.dataset.party) { st.party[+t.dataset.party] = Math.max(1, +t.value || 1); return draw(); }
    if (t.dataset.encn) { st.enc[+t.dataset.encn].n = Math.max(1, +t.value || 1); return draw(); }
  };
  w.body.onclick = async (e) => {
    const b = e.target.closest('button, [data-mopen]');
    if (!b) return;
    const find = (k) => DD.monsters.find((m) => `${m.id}:${m.ed}:${m.src}` === k);
    if (b.dataset.mopen) { st.open = st.open === b.dataset.mopen ? null : b.dataset.mopen; return draw(); }
    if (b.dataset.madd) { const ex = st.enc.find((x) => x.k === b.dataset.madd); if (ex) ex.n++; else st.enc.push({ k: b.dataset.madd, n: 1 }); return draw(); }
    if (b.dataset.encrm) { st.enc.splice(+b.dataset.encrm, 1); return draw(); }
    if (b.dataset.encclr) { st.enc = []; return draw(); }
    if (b.dataset.mmk || b.dataset.mkmon) { const m = find(b.dataset.mmk || b.dataset.mkmon); if (m) { await createMonster(m, { roll: st.roll }); toast(`${m.name}: ficha criada em MONSTROS E NPCs`); } return; }
    if (b.dataset.encmk) {
      for (const x of st.enc) { const m = find(x.k); if (!m) continue; for (let i = 0; i < x.n; i++) await createMonster(m, { name: x.n > 1 ? `${m.name} ${i + 1}` : m.name, roll: st.roll }); }
      toast('Fichas do encontro criadas em MONSTROS E NPCs');
    }
  };
  draw();
}

// ================================================================ seletores (diálogo grande)
function pickerWin(title, render, onPick) {
  cwinClose('dpick');
  return new Promise((res) => {
    let done = false;
    const fin = (v) => { if (!done) { done = true; res(v); } };
    const w = cwin('dpick', title, 'dpick', () => fin(null));
    const st = { q: '' };
    const draw = () => { w.body.innerHTML = render(st); };
    w.body.oninput = (e) => { if (e.target.dataset.pq != null) { st.q = e.target.value; clearTimeout(st.t); st.t = setTimeout(() => { draw(); const i = w.body.querySelector('[data-pq]'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }, 150); } };
    w.body.onchange = (e) => { if (e.target.dataset.pf) { st[e.target.dataset.pf] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; draw(); } };
    w.body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.pinfo) { onPick(b.dataset.pinfo, true, st); return; }
      if (b.dataset.pick) { const v = onPick(b.dataset.pick, false, st); if (v) { fin(v); w.close(); } }
    };
    draw();
  });
}
/** Escolhe uma magia (das listas das classes indicadas, ou todas). */
export async function pickSpell(o = {}) {
  await ensureData();
  const ed = edition();
  const all = forEd(DD.spells, ed);
  return pickerWin('ADICIONAR MAGIA', (st) => {
    st.mine ??= !!o.classes?.length;
    st.lvl ??= '';
    const q = norm(st.q);
    const L = all.filter((s) => (!q || norm(s.name).includes(q)) && (!st.mine || !o.classes?.length || (s.cls || []).some((c) => o.classes.includes(c.toLowerCase()))) && (st.lvl === '' || s.lvl === +st.lvl) && s.lvl <= (o.maxLvl ?? 9)).sort((a, b) => a.lvl - b.lvl || a.name.localeCompare(b.name));
    return `<div class="row wrap"><input data-pq="1" placeholder="Buscar magia…" value="${esc(st.q)}" class="grow"><select data-pf="lvl"><option value="">Todos os círculos</option>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}" ${st.lvl === String(n) ? 'selected' : ''}>${n ? n + 'º' : 'Truques'}</option>`).join('')}</select>
      ${o.classes?.length ? `<label class="chk"><input type="checkbox" data-pf="mine" ${st.mine ? 'checked' : ''}><span>Só das listas de ${o.classes.map((c) => R.CLASS_PT[c]).join('/')}</span></label>` : ''}</div>
      <div class="plist">${L.slice(0, 300).map((s) => `<div class="prow"><b>${esc(s.name)}</b><small>${s.lvl ? s.lvl + 'º' : 'truque'} · ${R.SCHOOL_PT[s.school] || s.school}${s.conc ? ' · C' : ''} · ${esc((s.cls || []).join(', '))} · ${esc(s.src)} ${s.ed}</small><button data-pinfo="${esc(s.id + '|' + s.ed)}">ver</button><button data-pick="${esc(s.id + '|' + s.ed)}" class="primary">Adicionar</button></div>`).join('') || '<p class="empty">Nada encontrado.</p>'}</div>`;
  }, (k, info) => {
    const [id, e] = k.split('|');
    const s = DD.spells.find((x) => x.id === id && x.ed === e);
    if (info) { showSpell(s); return null; }
    return s;
  });
}
export async function pickFeat() {
  await ensureData();
  const all = forEd(DD.feats, edition());
  return pickerWin('ADICIONAR TALENTO', (st) => {
    const q = norm(st.q);
    const L = all.filter((f) => !q || norm(f.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    return `<input data-pq="1" placeholder="Buscar talento…" value="${esc(st.q)}"><div class="plist">${L.map((f) => `<div class="prow"><b>${esc(f.name)}</b><small>${esc(f.cat || '')}${f.pre ? ' · ' + esc(f.pre) : ''} · ${esc(f.src)} ${f.ed}</small><button data-pinfo="${esc(f.id + '|' + f.ed)}">ver</button><button data-pick="${esc(f.id + '|' + f.ed)}" class="primary">Adicionar</button></div>`).join('')}</div>`;
  }, (k, info) => {
    const [id, e] = k.split('|');
    const f = DD.feats.find((x) => x.id === id && x.ed === e);
    if (info) { import('./cpr-ui.js').then(({ cask }) => cask(`<h3>${esc(f.name)}</h3><div class="ftext">${fmtText(f.text)}</div><div class="row"><button data-x="1">Fechar</button></div>`, 'wide')); return null; }
    return f;
  });
}
const POTION = { 'potion of healing': '2d4+2', 'potion of healing (greater)': '4d4+4', 'potion of greater healing': '4d4+4', 'potion of healing (superior)': '8d4+8', 'potion of superior healing': '8d4+8', 'potion of healing (supreme)': '10d4+20', 'potion of supreme healing': '10d4+20' };
/** Escolhe um item para o inventário e devolve o objeto pronto. */
export async function pickItem(kind) {
  await ensureData();
  const mk = (o) => ({ id: randomId(6), qty: 1, ...o });
  if (kind === 'weapon') return pickerWin('ADICIONAR ARMA', (st) => {
    const q = norm(st.q);
    return `<input data-pq="1" placeholder="Buscar arma…" value="${esc(st.q)}"><div class="plist">${R.WEAPONS.filter((w) => !q || norm(w.name).includes(q)).map((w) => `<div class="prow"><b>${esc(w.name)}</b><small>${w.cat} · ${w.d} ${R.DMG[w.t]} · ${w.props.map((p) => R.PROP_PT[p.split(':')[0]] || p).join(', ')}${w.mastery ? ' · ' + w.mastery : ''}</small><button data-pick="${w.id}" class="primary">Adicionar</button></div>`).join('')}</div>`;
  }, (id) => { const w = R.WEAPONS.find((x) => x.id === id); return mk({ name: w.name, type: 'weapon', base: w.id, wt: w.wt, cost: w.cost, equipped: true }); });
  if (kind === 'armor') return pickerWin('ADICIONAR ARMADURA', () => `<div class="plist">${R.ARMORS.map((a) => `<div class="prow"><b>${esc(a.name)}</b><small>${a.type} · CA ${a.type === 'shield' ? '+2' : a.ac}${a.dex === 99 ? ' + DES' : a.dex ? ' + DES (máx. 2)' : ''}${a.str ? ` · FOR ${a.str}` : ''}${a.stealth ? ' · desv. Furtividade' : ''}</small><button data-pick="${a.id}" class="primary">Adicionar</button></div>`).join('')}</div>`,
    (id) => { const a = R.ARMORS.find((x) => x.id === id); return mk({ name: a.name, type: 'armor', base: a.id, armor: a.type, ac: a.ac, dexCap: a.dex, stealth: !!a.stealth, wt: a.wt, cost: a.cost }); });
  if (kind === 'gear') return pickerWin('ADICIONAR EQUIPAMENTO', (st) => {
    const q = norm(st.q);
    return `<input data-pq="1" placeholder="Buscar…" value="${esc(st.q)}"><div class="plist">${[...R.GEAR, ...R.TOOLS].filter((g) => !q || norm(g.name).includes(q)).map((g) => `<div class="prow"><b>${esc(g.name)}</b><small>${g.cost >= 1 ? g.cost + ' po' : Math.round(g.cost * 100) + ' pc'} · ${g.wt} lb${g.tool ? ' · ferramenta' : ''}</small><button data-pick="${g.id}" class="primary">Adicionar</button></div>`).join('')}</div>`;
  }, (id) => { const g = [...R.GEAR, ...R.TOOLS].find((x) => x.id === id); return mk({ name: g.name, type: g.tool ? 'tool' : 'gear', wt: g.wt, cost: g.cost, heal: g.heal, consumable: !!g.heal || /potion|antitoxin|acid|alchemist|holy water|oil|ration/i.test(g.name), qty: g.qty ? 1 : 1 }); });
  if (kind === 'magic') {
    const all = forEd(DD.items, edition());
    const it = await pickerWin('ADICIONAR ITEM MÁGICO', (st) => {
      const q = norm(st.q);
      const L = all.filter((i) => !q || norm(i.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name));
      return `<input data-pq="1" placeholder="Buscar item mágico…" value="${esc(st.q)}"><div class="plist">${L.slice(0, 300).map((i) => `<div class="prow"><b>${esc(i.name)}</b><small>${R.RARITY_PT[i.rarity] || i.rarity} · ${esc(i.cat)}${i.attune ? ' · sintonia' : ''} · ${esc(i.src)}</small><button data-pinfo="${esc(i.id + '|' + i.ed)}">ver</button><button data-pick="${esc(i.id + '|' + i.ed)}" class="primary">Adicionar</button></div>`).join('')}</div>`;
    }, (k, info) => {
      const [id, e] = k.split('|');
      const i = DD.items.find((x) => x.id === id && x.ed === e);
      if (info) { import('./cpr-ui.js').then(({ cask }) => cask(`<h3>${esc(i.name)}</h3><div class="ftext">${fmtText(i.text)}</div><div class="row"><button data-x="1">Fechar</button></div>`, 'wide')); return null; }
      return i;
    });
    if (!it) return null;
    const base = { name: it.name, magic: it.id, rarity: it.rarity, attune: !!it.attune, wt: 0 };
    const bonus = +(it.name.match(/\+(\d)/)?.[1] || 0);
    if (it.cat === 'weapon') {
      const { cask } = await import('./cpr-ui.js');
      const r = await cask(`<h3>${esc(it.name)}</h3><p>Qual é a arma?</p><label class="fld"><span>ARMA</span><select name="b">${R.WEAPONS.map((w) => `<option value="${w.id}">${w.name}</option>`).join('')}</select></label>${/\+1, \+2, or \+3|\+1, \+2, ou \+3/.test(it.name) ? `<label class="fld"><span>BÔNUS</span><select name="bo"><option>1</option><option>2</option><option>3</option></select></label>` : ''}<div class="row"><button data-v="ok" class="primary">Adicionar</button><button data-x="1">Cancelar</button></div>`);
      if (!r) return null;
      const w = R.WEAPONS.find((x) => x.id === r.b);
      const bo = +r.bo || bonus;
      return mk({ ...base, name: bo && /\+1, \+2/.test(it.name) ? `${w.name} +${bo}` : `${it.name} (${w.name})`, type: 'weapon', base: w.id, bonus: bo, wt: w.wt, equipped: true });
    }
    if (it.cat === 'armor') {
      const { cask } = await import('./cpr-ui.js');
      const r = await cask(`<h3>${esc(it.name)}</h3><p>Qual é a armadura?</p><label class="fld"><span>ARMADURA</span><select name="b">${R.ARMORS.map((a) => `<option value="${a.id}" ${/shield/i.test(it.name) && a.id === 'shield' ? 'selected' : ''}>${a.name}</option>`).join('')}</select></label>${/\+1, \+2, or \+3/.test(it.name) ? `<label class="fld"><span>BÔNUS</span><select name="bo"><option>1</option><option>2</option><option>3</option></select></label>` : ''}<div class="row"><button data-v="ok" class="primary">Adicionar</button><button data-x="1">Cancelar</button></div>`);
      if (!r) return null;
      const a = R.ARMORS.find((x) => x.id === r.b);
      const bo = +r.bo || bonus;
      return mk({ ...base, name: bo && /\+1, \+2/.test(it.name) ? `${a.name} +${bo}` : `${it.name} (${a.name})`, type: 'armor', base: a.id, armor: a.type, ac: a.ac, dexCap: a.dex, stealth: !!a.stealth && !/mithral/i.test(it.name), bonus: bo, wt: a.wt });
    }
    const heal = POTION[it.name.toLowerCase()];
    const acBonus = /^(ring|cloak) of protection$/i.test(it.name) ? 1 : 0;
    const charges = (it.text.match(/has (\d+) charges/i) || [])[1];
    const setAbil = /gauntlets of ogre power/i.test(it.name) ? { str: 19 } : /headband of intellect/i.test(it.name) ? { int: 19 } : /amulet of health/i.test(it.name) ? { con: 19 } : null;
    return mk({ ...base, type: it.cat === 'potion' || it.cat === 'scroll' ? 'consumable' : 'magic', consumable: it.cat === 'potion' || it.cat === 'scroll', heal, acBonus, saveBonus: acBonus, charges: charges ? +charges : undefined, maxCharges: charges ? +charges : undefined, setAbil, equipped: !!(acBonus || setAbil) });
  }
  return null;
}

// D&D 5e — janelas das escolhas de classe (magias, invocações, perícias, maestrias…), usadas ao subir de nível,
// na multiclasse e pelo aviso "Escolhas pendentes" da ficha. O que falta é calculado em dnd-multi.js.
import { send } from './net.js';
import { $, esc, toast } from './util.js';
import * as R from './dnd-rules.js';
import * as X from './dnd-multi.js';
import { DD, ensureData, spellsFor, subclassesFor, forEd, get, subSpellSync } from './dnd-data.js';
import { derive, fmtText } from './dnd.js';
import { cask } from './cpr-ui.js';
import { ptItem } from './dnd-pt.js';

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const CLS = (c) => R.CLASS_PT[c] || c;

/** Lista com caixas de marcar (até n), busca e descrição. groups = [[título, [{id, n, sub, t}]]]. null = deixou para depois. */
async function pickMany(title, n, groups, hint = '') {
  const total = groups.reduce((s, [, L]) => s + L.length, 0);
  const p = cask(`<h3>${esc(title)} — escolha ${n}</h3>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}
    ${total > 12 ? '<input class="chq" placeholder="Buscar…">' : ''}
    <div class="chlist">${groups.filter(([, L]) => L.length).map(([g, L]) => `${g ? `<h5>${esc(g)}</h5>` : ''}${L.map((x) => `<div class="chrow" data-s="${esc(norm(x.n))}"><label class="chk"><input type="checkbox" name="${esc(x.id)}"><span>${esc(x.n)}${x.sub ? ` <small>${esc(x.sub)}</small>` : ''}</span></label>${x.t ? `<details><summary>ver</summary>${fmtText(x.t)}</details>` : ''}</div>`).join('')}`).join('') || '<p class="hint">Nada disponível.</p>'}</div>
    <div class="row"><button data-v="ok" class="primary">Escolher <span class="chn">0/${n}</span></button><span class="grow"></span><button data-x="1">Depois</button></div>`, 'wide');
  const dlg = $('#modal .dlg');
  const marked = () => dlg.querySelectorAll('.chlist input:checked').length;
  dlg.onchange = (e) => {
    if (!e.target.closest('.chlist')) return;
    if (marked() > n) { e.target.checked = false; toast(`No máximo ${n}`, 'err'); }
    dlg.querySelector('.chn').textContent = `${marked()}/${n}`;
  };
  dlg.oninput = (e) => { if (e.target.matches('.chq')) for (const r of dlg.querySelectorAll('.chrow')) r.style.display = r.dataset.s.includes(norm(e.target.value)) ? '' : 'none'; };
  const r = await p;
  if (!r) return null;
  const ids = Object.entries(r).filter(([, v]) => v === true).map(([k]) => k);
  return ids.length ? ids : null;
}
const spellOpt = (s) => ({ id: s.id, n: s.name, sub: [R.SCHOOL_PT[s.school], s.conc && 'concentração', s.ritual && 'ritual', s.ed === '2014' && '2014'].filter(Boolean).join(' · '), t: s.text });

/** Janela da subclasse. Devolve a subclasse escolhida ou null. */
export async function pickSub(cls, ed, planned = '') {
  const subs = subclassesFor(cls, ed);
  const r = await cask(`<h3>${esc(CLS(cls).toUpperCase())}: ${esc(R.SUBCLASS_PT[cls])} — escolha</h3>
    <div class="bsubpick">${subs.map((s) => `<label class="bsubopt"><input type="radio" name="s" value="${esc(s.id)}" ${planned === s.id ? 'checked' : ''}><b>${esc(s.name)}</b> <small>${esc(s.src)}${s.ed !== ed ? ` (${s.ed})` : ''}</small>
      <details><summary>ver características</summary>${s.desc ? `<p class="hint">${esc(s.desc)}</p>` : ''}${[...s.feats].sort((x, y) => x.lvl - y.lvl).map((f) => `<p><b>Nível ${f.lvl}: ${esc(f.n)}.</b></p>${fmtText(f.t)}`).join('')}</details></label>`).join('')}</div>
    <div class="row"><button data-v="ok" class="primary">Escolher</button><span class="grow"></span><button data-x="1">Depois</button></div>`, 'wide');
  return (r?.s && subs.find((x) => x.id === r.s)) || null;
}

/** Pergunta tudo o que falta e devolve { d: dados novos, notes: [texto para o chat] }. Não grava nada. */
export async function askNeeds(a, d0) {
  await ensureData();
  const d = structuredClone(d0), ed = d.ed || '2024', notes = [], asked = new Set();
  d.spells ||= []; d.custom ||= []; d.profs ||= {}; d.profs.skills ||= {}; d.masteries ||= [];
  for (;;) {
    Object.assign(d, subSpellSync(d)); // magias da subclasse entram antes de escolher as outras
    const x = X.classNeeds(d, derive({ ...a, data: d }).m).find((q) => !asked.has(q.cls + q.k));
    if (!x) return { d, notes };
    asked.add(x.cls + x.k);
    const c = d.classes.find((q) => q.cls === x.cls), def = R.classDef(x.cls, ed), tt = `${CLS(x.cls)} ${c.lvl}`;
    const note = (L) => notes.push(`${X.NEED_PT[x.k][L.length > 1 ? 1 : 0]}: ${L.join(', ')}`);
    if (x.k === 'sub') {
      const s = await pickSub(x.cls, ed, c.plannedSub);
      if (s) { c.sub = s.id; c.subName = s.name; note([s.name]); }
    } else if (x.k === 'cantrip' || x.k === 'spell') {
      // Cavaleiro Arcano e Trapaceiro Arcano usam a lista do mago
      const lists = R.THIRD_SUBS.includes(c.sub) ? ['wizard'] : x.cls === 'bard' && ed === '2024' && c.lvl >= 10 && x.k === 'spell' ? ['bard', 'cleric', 'druid', 'wizard'] : [x.cls];
      const all = new Map(lists.flatMap((l) => spellsFor(l, ed)).map((s) => [s.id, s]));
      const L = [...all.values()].filter((s) => (x.k === 'cantrip' ? s.lvl === 0 : s.lvl > 0 && s.lvl <= x.maxLv) && !d.spells.some((o) => o.id === s.id));
      const by = [...new Set(L.map((s) => s.lvl))].sort((p, q) => p - q).map((l) => [l ? `${l}º círculo` : '', L.filter((s) => s.lvl === l).map(spellOpt)]);
      const ids = await pickMany(`${tt}: ${X.NEED_PT[x.k][1]}`, x.n, by, x.k === 'spell' ? `Até o ${x.maxLv}º círculo (conta só o nível de ${CLS(x.cls)}).` : '');
      if (ids) { const P = ids.map((id) => L.find((s) => s.id === id)); d.spells.push(...P.map((s) => ({ id: s.id, name: s.name, lvl: s.lvl, prep: !s.lvl || !def.book || ed === '2024', src: s.src, ed: s.ed, cls: x.cls }))); note(P.map((s) => s.name)); }
    } else if (x.k === 'invocation' || x.k === 'metamagic') {
      const L = x.k === 'metamagic' ? DD.metamagic.filter((q) => !X.hasPick(d, q.n)) : X.invocationsFor(DD.invocations, c.lvl, d.custom.map((q) => q.n));
      const ids = await pickMany(`${tt}: ${X.NEED_PT[x.k][1]}`, x.n, [['', L.map((q) => ({ id: q.n, n: q.n, t: q.t }))]], ed === '2014' ? 'Lista das regras de 2024: confira os pré-requisitos no livro de 2014.' : '');
      for (const n of ids || []) { d.custom.push({ n, t: L.find((q) => q.n === n).t, k: x.k }); if (x.k === 'invocation') await invoSpells(d, n, ed); }
      if (ids) note(ids);
    } else if (x.k === 'skill') {
      const ids = await pickMany(`${tt}: perícia da multiclasse`, x.n, [['', def.skills[1].filter((k) => !d.profs.skills[k]).map((k) => ({ id: k, n: R.SKILLS[k][0] }))]]);
      if (ids) { c.mcSkill = [...(c.mcSkill || []), ...ids]; for (const k of ids) d.profs.skills[k] = 1; note(ids.map((k) => R.SKILLS[k][0])); }
    } else if (x.k === 'expertise') {
      const ids = await pickMany(`${tt}: especialização`, x.n, [['', Object.keys(R.SKILLS).filter((k) => +d.profs.skills[k] === 1).map((k) => ({ id: k, n: R.SKILLS[k][0] }))]], 'Dobra a proficiência numa perícia que você já tem.');
      if (ids) { for (const k of ids) d.profs.skills[k] = 2; note(ids.map((k) => R.SKILLS[k][0])); }
    } else if (x.k === 'mastery') {
      const light = (w) => w.props.includes('finesse') || w.props.includes('light');
      const L = R.WEAPONS.filter((w) => w.mastery && !d.masteries.includes(w.id) && (def.weapons.includes('martial') || def.weapons.includes(w.cat.split('-')[0]) || (x.cls === 'rogue' && light(w))));
      const ids = await pickMany(`${tt}: maestria em armas`, x.n, [['', L.map((w) => ({ id: w.id, n: ptItem(w.name), sub: R.MASTERY[w.mastery] || w.mastery }))]]);
      if (ids) { d.masteries.push(...ids); note(ids.map((k) => ptItem(R.WEAPONS.find((w) => w.id === k).name))); }
    } else if (x.k === 'style') {
      const ids = await pickMany(`${tt}: estilo de luta`, x.n, [['', X.STYLES.filter(([k]) => !X.hasStyle(d, k)).map(([id, n]) => ({ id, n }))]]);
      if (ids) { if (d.style) d.styles = [...(d.styles || []), ...ids]; else d.style = ids[0]; note(ids.map((k) => X.STYLES.find(([q]) => q === k)[1])); }
    }
  }
}
/** Magias que vêm com uma invocação (Armor of Shadows, Pacto do Tomo…). */
async function invoSpells(d, n, ed) {
  const push = (s, x = {}) => { if (s && !d.spells.some((o) => o.id === s.id)) d.spells.push({ id: s.id, name: s.name, lvl: s.lvl, ed: s.ed, src: n, ab: 'cha', always: true, ...x }); };
  if (X.INVO_SPELL[n]) push(get('spells', X.INVO_SPELL[n], ed), { will: true });
  if (n !== 'Pact of the Tome') return;
  const all = forEd(DD.spells, ed).filter((s) => !d.spells.some((o) => o.id === s.id)).sort((p, q) => p.name.localeCompare(q.name));
  for (const [tt, k, L] of [['truques de qualquer classe', 3, all.filter((s) => s.lvl === 0)], ['rituais de 1º círculo', 2, all.filter((s) => s.lvl === 1 && s.ritual)]]) {
    for (const id of await pickMany(`Pact of the Tome: ${tt}`, k, [['', L.map(spellOpt)]]) || []) push(L.find((s) => s.id === id));
  }
}

/** Aviso da ficha: lista o que falta, com "Escolher agora" e "Ignorar". */
export async function openNeeds(a) {
  const L = X.classNeeds(a.data, derive(a).m);
  if (!L.length) return;
  const r = await cask(`<h3>ESCOLHAS PENDENTES — ${esc(a.name)}</h3><ul>${L.map((x) => `<li><b>${esc(CLS(x.cls))}</b>: ${esc(X.needText(x))}</li>`).join('')}</ul>
    <p class="hint">"Ignorar" esconde o aviso até a ficha mudar de novo.</p>
    <div class="row"><button data-v="ok" class="primary">Escolher agora</button><button data-v="skip">Ignorar</button><span class="grow"></span><button data-x="1">Fechar</button></div>`);
  if (r?.v === 'skip') return send('actor.set', { id: a.id, path: 'data.skipNeeds', value: X.needSig(L) });
  if (r?.v !== 'ok') return;
  const { d, notes } = await askNeeds(a, a.data);
  if (!notes.length) return;
  // grava só o que as escolhas mudam: PV ou recursos alterados enquanto a janela estava aberta ficam como estão
  for (const k of ['classes', 'spells', 'subGot', 'custom', 'masteries', 'style', 'styles']) if (d[k] !== undefined && JSON.stringify(d[k]) !== JSON.stringify(a.data[k])) send('actor.set', { id: a.id, path: `data.${k}`, value: d[k] });
  send('actor.set', { id: a.id, path: 'data.profs.skills', value: d.profs.skills });
  send('chat', { actor: a.name, img: a.img || '', text: `${a.name} completou as escolhas da classe. ${notes.join('; ')}.` });
}

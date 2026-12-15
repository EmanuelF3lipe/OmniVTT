// D&D 5e — assistente de criação e de subida de nível (no estilo do Plutonium): cada passo mostra
// as opções dos livros da mesa e aplica tudo na ficha (proficiências, PV, CA, magias, equipamento,
// talentos com as suas escolhas e magias de espécie/talento).
import { S, send, isGM, createActor } from './net.js';
import { esc, toast, randomId } from './util.js';
import * as R from './dnd-rules.js';
import { DD, ensureData, edition, forEd, get, spellsFor, subclassesFor, featByName, featPickCands, featSpellEntries, featAb, pickN, speciesSpellEntries, CLASS_AB } from './dnd-data.js';
import { cwin, cask } from './cpr-ui.js';
import { fmtText, showSpell, featChoices } from './dnd-sheet.js';
import { derive, dndDefaults, speciesChips, traitHTML, traitName } from './dnd.js';
import { I } from './dnd-icons.js';
import { ptItem, ptEquip, ptCat } from './dnd-pt.js';

const { AB, sg } = R;
const fld = (l, h) => `<label class="fld"><span>${l}</span>${h}</label>`;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const STEPS = [['base', 'Início'], ['species', 'Espécie'], ['class', 'Classe'], ['bg', 'Antecedente'], ['abil', 'Atributos'], ['skills', 'Perícias e idiomas'], ['feats', 'Talentos'], ['spells', 'Magias'], ['equip', 'Equipamento'], ['review', 'Revisão']];

// opções conhecidas de linhagem/ancestralidade (2024) e sub-raças
const LINEAGE = {
  dragonborn: ['black', 'blue', 'brass', 'bronze', 'copper', 'gold', 'green', 'red', 'silver', 'white'],
  elf: ['Drow', 'High Elf', 'Wood Elf'], gnome: ['Forest Gnome', 'Rock Gnome'], goliath: ['Cloud Giant', 'Fire Giant', 'Frost Giant', 'Hill Giant', 'Stone Giant', 'Storm Giant'],
  tiefling: ['Abyssal', 'Chthonic', 'Infernal'],
};

export async function openBuilder(actorId) {
  await ensureData();
  const a = actorId ? S.world.actors[actorId] : null;
  if (a && a.data?.built) return levelUp(a);
  const ed = a?.data?.ed || edition();
  const w = cwin('dbuild', a ? `CRIADOR // ${a.name}` : 'CRIADOR DE PERSONAGEM', 'dbuild');
  const B = (w.B = w.B && w.B.forId === (actorId || null) ? w.B : {
    forId: actorId || null, step: 'base', ed, name: a?.name && !/^Novo/.test(a.name) ? a.name : '', lvl: 1, hpMode: 'avg', accent: '#c9a227',
    species: null, spOpt: '', size: '', spAb: '', spPick: [], cls: null, sub: '', clsSkills: [], expertise: [], style: '', masteries: [], equip: 'A',
    bg: null, bgPlus: {}, bgMode: '2-1', bgSkillsSwap: [], method: 'array', base: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, rolls: [],
    extraSkills: [], langs: [], tools: [], feats: [], asi: {}, fch: {}, fopen: {}, cantrips: [], spells: [], race14Plus: {}, align: '', bio: {},
  });
  B.fch ||= {};
  B.fopen ||= {};
  const draw = () => {
    const sec = w.body.querySelector('.dbuilder section');
    const top = sec?.scrollTop || 0;
    w.body.innerHTML = `<div class="dbuilder"><nav>${STEPS.map(([k, n], i) => `<button data-step="${k}" class="${B.step === k ? 'on' : ''} ${stepOk(B, k) ? 'ok' : ''}">${i + 1}. ${n}</button>`).join('')}</nav><section>${stepHTML(B)}</section></div>`;
    if (B.keepScroll) { const s2 = w.body.querySelector('.dbuilder section'); if (s2) s2.scrollTop = top; }
    B.keepScroll = false;
  };
  w.body.onclick = (e) => onClick(e, B, draw, w);
  w.body.onchange = (e) => onChange(e, B, draw);
  w.body.oninput = (e) => { if (e.target.dataset.bq != null) { B.q = e.target.value; clearTimeout(B.t); B.t = setTimeout(() => { draw(); const i = w.body.querySelector('[data-bq]'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }, 180); } };
  draw();
}

// ---------------------------------------------------------------- listas por edição
function speciesList(ed) {
  const out = [];
  if (ed === '2014') {
    for (const [id, r] of Object.entries(R.RACES_2014)) out.push({ id, name: r.n, ed: '2014', src: "Player's Handbook 2014", mech: r, subs: r.subs });
    for (const s of DD.species.filter((x) => x.ed === '2014' && !R.RACES_2014[x.id])) out.push({ id: s.id, name: s.name, ed: '2014', src: s.src, data: s, flex: true });
    for (const s of DD.species.filter((x) => x.ed === '2024' && !out.some((o) => o.id === x.id))) out.push({ id: s.id, name: s.name, ed: '2024', src: s.src, data: s, flex: true, legacy: true });
  } else {
    const seen = new Set();
    for (const s of DD.species.filter((x) => x.ed === '2024')) { seen.add(s.id); out.push({ id: s.id, name: s.name, ed: '2024', src: s.src, data: s, mech: R.SPECIES_2024[s.id] }); }
    for (const [id, m] of Object.entries(R.SPECIES_2024)) if (!seen.has(id)) { seen.add(id); out.push({ id, name: m.n, ed: '2024', src: "Player's Handbook 2024", mech: m }); }
    for (const s of DD.species.filter((x) => x.ed === '2014' && !seen.has(x.id))) out.push({ id: s.id, name: s.name, ed: '2014', src: s.src, data: s, legacy: true });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
/**
 * Todos os antecedentes, das duas edições. Os da outra edição entram como "legado":
 * - mesa 2024 + antecedente de 2014: regra de antecedente personalizado do DMG 2024 (3 atributos à escolha e um talento de origem —
 *   se o antecedente já dá um talento, como o Giant Foundling com Strike of the Giants, esse é o talento de origem);
 * - mesa 2014 + antecedente de 2024: dá as perícias e a ferramenta; o talento é opcional.
 */
function bgList(ed) {
  const b14 = [], b24 = [];
  const seen14 = new Set(), seen24 = new Set();
  for (const b of DD.backgrounds.filter((x) => x.ed === '2014')) { if (seen14.has(b.id)) continue; seen14.add(b.id); const pm = R.BACKGROUNDS_2014[b.id]; b14.push({ id: b.id, name: b.name, ed: '2014', src: b.src, data: b, mech: { skills: b.skills?.length ? b.skills : pm?.skills || [], tools: b.tools?.length ? b.tools : pm?.tools || [], langs: b.langs || pm?.langs || 0, gp: pm?.gp || 10, feature: b.feature || pm?.feature, feat: b.feat || '' } }); }
  for (const [id, b] of Object.entries(R.BACKGROUNDS_2014)) if (!seen14.has(id)) { seen14.add(id); b14.push({ id, name: b.n, ed: '2014', src: "Player's Handbook (2014)", mech: b }); }
  for (const b of DD.backgrounds.filter((x) => x.ed === '2024')) { if (seen24.has(b.id)) continue; seen24.add(b.id); const pm = R.BACKGROUNDS_2024[b.id]; b24.push({ id: b.id, name: b.name, ed: '2024', src: b.src, data: b, mech: { abil: b.abil?.length === 3 ? b.abil : pm?.abil, feat: b.feat || pm?.feat, skills: b.skills?.length ? b.skills : pm?.skills || [], tool: b.tool || pm?.tool, gp: 50 } }); }
  for (const [id, b] of Object.entries(R.BACKGROUNDS_2024)) if (!seen24.has(id)) { seen24.add(id); b24.push({ id, name: b.n, ed: '2024', src: "Player's Handbook (2024)", mech: b }); }
  const own = ed === '2014' ? b14 : b24;
  const other = (ed === '2014' ? b24 : b14).filter((x) => !own.some((o) => o.id === x.id)).map((x) => ({ ...x, legacy: true }));
  return [...own, ...other].sort((a, b) => a.name.localeCompare(b.name));
}
/** Talento que o próprio antecedente dá ({feat, opt} ou null). */
const bgOwnFeat = (bg) => {
  if (!bg?.mech?.feat) return null;
  // talento que não está nos dados extraídos: fica registrado pelo nome
  return featByName(bg.mech.feat, bg.ed) || { feat: { id: bg.mech.feat.toLowerCase().replace(/\(.*?\)/g, '').trim().replace(/[^a-z]+/g, '-'), name: bg.mech.feat, src: bg.name, ed: bg.ed, text: '' }, opt: '' };
};
/** Atributos que o antecedente deixa aumentar (2024). Antecedente de 2014 numa mesa 2024: os três escolhidos pelo jogador. */
const bgAbil = (B) => (B.bg?.ed === '2024' ? B.bg.mech?.abil || [] : B.bgAbilPick || []);
function racialPlus(B) {
  const p = {};
  if (B.ed !== '2014') return p;
  const sp = B.species;
  if (!sp) return p;
  if (sp.mech?.asi) for (const [k, v] of Object.entries(sp.mech.asi)) p[k] = (p[k] || 0) + v;
  const sub = sp.subs?.[B.spOpt];
  if (sub?.asi) for (const [k, v] of Object.entries(sub.asi)) p[k] = (p[k] || 0) + v;
  for (const [k, v] of Object.entries(B.race14Plus || {})) p[k] = (p[k] || 0) + v;
  return p;
}
function bgPlus(B) {
  if (B.ed === '2014') return {};
  if (B.bgMode === '1-1-1') return Object.fromEntries(bgAbil(B).map((k) => [k, 1]));
  return { ...B.bgPlus };
}
function asiPlus(B) {
  const p = {};
  for (const x of Object.values(B.asi || {})) if (x?.type === 'asi') for (const [k, v] of Object.entries(x.plus || {})) p[k] = (p[k] || 0) + v;
  for (const s of featSlots(B)) { const k = B.fch[s.key]?.plus; if (s.f?.plus?.length && k) p[k] = (p[k] || 0) + 1; }
  return p;
}
function finalScores(B) {
  const r = racialPlus(B), g = bgPlus(B), s = asiPlus(B);
  const out = {};
  for (const k of AB) out[k] = Math.min(20, Math.min(20, (+B.base[k] || 8) + (r[k] || 0) + (g[k] || 0)) + (s[k] || 0));
  return out;
}
function asiLevels(B) {
  const c = B.cls && R.classDef(B.cls, B.ed);
  return c ? [...c.asi, ...(c.epic ? [c.epic] : [])].filter((l) => l <= B.lvl) : [];
}

// ---------------------------------------------------------------- talentos do personagem (antecedente, humano, níveis)
/** Cada "vaga" de talento: { key, label, f (talento), opt (do nome, ex.: Cleric), fixed (não dá para trocar aqui) }. */
function featSlots(B) {
  const out = [];
  const res = (key) => { if (!key) return null; const [id, e] = key.split('|'); return DD.feats.find((x) => x.id === id && x.ed === e) || DD.feats.find((x) => x.id === id) || null; };
  const bg = B.bg;
  if (bg) {
    const own = bgOwnFeat(bg);
    if (B.ed === '2024' && bg.ed === '2014') { if (B.bgFeat) { const mine = own && B.bgFeat === featKey(own.feat); out.push({ key: 'bg', label: `Antecedente — ${bg.name}`, f: mine ? own.feat : res(B.bgFeat), opt: mine ? own.opt || '' : '', fixed: true }); } }
    else if (own && (bg.ed === B.ed || B.bgFeatOpt)) out.push({ key: 'bg', label: `Antecedente — ${bg.name}`, f: own.feat, opt: own.opt, fixed: true });
  }
  if ((B.ed === '2014' && B.species?.id === 'human' && B.spOpt === 'variant') || (B.ed === '2024' && B.species?.id === 'human')) out.push({ key: 'human', label: B.ed === '2024' ? 'Humano — Versátil (talento de origem)' : 'Humano variante', f: res(B.humanFeat), sel: true });
  for (const l of asiLevels(B)) if (B.asi[l]?.type === 'feat') out.push({ key: `asi:${l}`, label: `Nível ${l}`, f: res(B.asi[l].feat), sel: true, lvl: l });
  // escolhas que vêm do nome ("Magic Initiate (Cleric)") ou do antecedente (Silverquill Student → Silverquill)
  for (const s of out) {
    if (!s.f) continue;
    const ch = (B.fch[s.key] ||= {});
    const cls = s.opt && Object.keys(R.CLASS_EN).find((c) => R.CLASS_EN[c].toLowerCase() === s.opt.toLowerCase());
    if (cls && s.f.spells?.classes) { ch.cls = cls; s.lockCls = true; }
    if (s.f.spells?.college && s.key === 'bg') { const col = Object.keys(R.STRIX).find((c) => bg?.name.includes(c)); if (col) { ch.college = col; ch.opt = col; s.lockCollege = true; } }
  }
  return out;
}
const featKey = (f) => (f ? `${f.id}|${f.ed}` : '');
/** Talentos já resolvidos (para Habilidoso etc. e para criar a ficha). */
const featList = (B) => featSlots(B).filter((s) => s.f).map((s) => s.f);
/** O que falta escolher num talento (opção, +1, lista, magias). */
function featMissing(B, s) {
  const f = s.f;
  if (!f) return s.sel ? ['escolha o talento'] : [];
  const ch = B.fch[s.key] || {};
  const miss = [];
  if (f.choice && !ch.opt) miss.push(f.choice.label.toLowerCase());
  if (f.plus?.length && !ch.plus) miss.push('o +1 de atributo');
  const sp = f.spells;
  if (sp) {
    if (sp.classes?.length > 1 && !sp.college && !ch.cls) miss.push('a lista de magias');
    if (sp.college && !ch.college) miss.push('a faculdade');
    if (sp.abPick?.length > 1 && !ch.ab) miss.push('o atributo de conjuração');
    (sp.picks || []).forEach((p, k) => { if ((ch.picks?.[k] || []).length !== pickN(p, R.profBonus(B.lvl))) miss.push(p.lvl ? `magia de ${p.lvl}º círculo` : 'truques'); });
  }
  return miss;
}

function stepOk(B, k) {
  if (k === 'base') return !!B.name;
  if (k === 'species') return !!B.species && (!B.species.subs || !!B.spOpt) && !speciesMissing(B).length;
  if (k === 'class') { const c = B.cls && R.classDef(B.cls, B.ed); return !!c && B.clsSkills.length === c.skills[0] && (B.lvl < c.subLvl || !!B.sub); }
  if (k === 'bg') return !!B.bg && (B.ed === '2014' || (Object.values(bgPlus(B)).reduce((s, v) => s + v, 0) === 3 && bgAbil(B).length === 3 && (B.bg.ed === '2024' || !!B.bgFeat)));
  if (k === 'abil') return B.method !== 'point' || pointCost(B.base) <= 27;
  // perícias extras (espécie, antecedente repetido, talento): sem isso o personagem sai com menos perícias do que tem direito
  if (k === 'skills') return (B.extraSkills || []).filter((x) => !fixedSkills(B).has(x)).length >= freeSkillCount(B);
  if (k === 'feats') return asiLevels(B).every((l) => B.asi[l]?.type && (B.asi[l].type !== 'feat' || B.asi[l].feat)) && featSlots(B).every((s) => !featMissing(B, s).length);
  return true;
}
const pointCost = (b) => AB.reduce((s, k) => s + (R.POINT_BUY[b[k]] ?? 99), 0);

// ---------------------------------------------------------------- magias de espécie
const spLineage = (B) => (B.ed === '2024' ? B.spOpt : B.spOpt);
function speciesSpellInfo(B) {
  const sp = B.species;
  if (!sp) return null;
  return R.speciesSpells(B.ed === '2014' && sp.ed === '2014' ? '2014' : '2024', sp.id, spLineage(B));
}
function speciesMissing(B) {
  const ss = speciesSpellInfo(B);
  if (!ss) return [];
  const miss = [];
  if (ss.abPick?.length > 1 && !B.spAb) miss.push('o atributo de conjuração da linhagem');
  if (ss.pick && (B.spPick || []).length !== ss.pick.n) miss.push('o truque da espécie');
  return miss;
}
function speciesSpellsFor(B) {
  const sp = B.species;
  if (!sp) return [];
  const e = B.ed === '2014' && sp.ed === '2014' ? '2014' : '2024';
  return speciesSpellEntries(e, sp.id, spLineage(B), B.spAb, sp.subs?.[B.spOpt]?.n || B.spOpt || sp.name, B.spPick || []);
}
function featSpellsFor(B) {
  const out = [];
  for (const s of featSlots(B)) if (s.f?.spells) out.push(...featSpellEntries(s.f, B.fch[s.key] || {}, B.ed));
  return out;
}

// ---------------------------------------------------------------- passos
function stepHTML(B) {
  const ed = B.ed;
  const nav = (prev, next) => `<div class="row bnav">${prev ? `<button data-step="${prev}">‹ Voltar</button>` : ''}<span class="grow"></span>${next ? `<button data-step="${next}" class="primary">Próximo ›</button>` : ''}</div>`;
  const q = norm(B.q || '');
  switch (B.step) {
    case 'base': return `<h3>INÍCIO</h3><p class="hint">Mesa de D&D <b>${ed}</b>. ${ed === '2024' ? 'Regras de 2024: o antecedente dá os aumentos de atributo e um talento de origem.' : 'Regras de 2014: a raça dá os aumentos de atributo; o antecedente dá perícias, ferramentas e idiomas.'}</p>
      <div class="row wrap">${fld('NOME DO PERSONAGEM', `<input data-b="name" value="${esc(B.name)}" autofocus>`)}${fld('NÍVEL INICIAL', `<select data-b="lvl" data-num="1">${Array.from({ length: 20 }, (_, i) => `<option value="${i + 1}" ${B.lvl === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>`)}
      ${fld('PONTOS DE VIDA POR NÍVEL', `<select data-b="hpMode"><option value="avg" ${B.hpMode === 'avg' ? 'selected' : ''}>Média fixa</option><option value="roll" ${B.hpMode === 'roll' ? 'selected' : ''}>Rolar os dados</option></select>`)}${fld('COR', `<input type="color" data-b="accent" value="${esc(B.accent)}">`)}${fld('TENDÊNCIA', `<input data-b="align" value="${esc(B.align)}" placeholder="ex.: Neutro e Bom">`)}</div>
      <p class="hint">O assistente aplica tudo na ficha: proficiências, PV, CA, ataques, recursos de classe, talentos, magias e equipamento. Depois, use “Subir de nível” na ficha.</p>${nav(null, 'species')}`;
    case 'species': {
      const L = speciesList(ed).filter((s) => !q || norm(s.name).includes(q));
      const sp = B.species;
      const traits = sp ? (sp.data?.traits || get('species', sp.id, sp.ed)?.traits || []) : [];
      const opts = sp?.subs ? Object.entries(sp.subs).map(([k, v]) => [k, v.n]) : sp && LINEAGE[sp.id] && ed === '2024' ? LINEAGE[sp.id].map((x) => [x, x[0].toUpperCase() + x.slice(1)]) : null;
      const ss = speciesSpellInfo(B);
      const ssHTML = ss ? `<div class="bfeat"><h5>${I.sparkle} MAGIAS ${sp.subs ? 'DA SUB-RAÇA' : 'DA LINHAGEM'}</h5>
          ${(ss.list || []).length ? `<div class="bspl">${ss.list.map(([id, lv, free]) => { const s = get('spells', id, B.ed); return s ? `<span class="bsp2" data-tip-spell="${esc(s.id + '|' + s.ed)}"><b>${esc(s.name)}</b><small>${s.lvl ? `${s.lvl}º círculo` : 'truque'}${lv > 1 ? ` · nível ${lv}` : ''}${free ? ` · ${free === 'pb' ? 'BP' : free}× sem espaço` : ''}</small></span>` : ''; }).join('')}</div>` : ''}
          ${ss.pick ? `<p>Escolha ${ss.pick.n} truque da lista de ${R.CLASS_PT[ss.pick.cls]} (${(B.spPick || []).length}/${ss.pick.n}):</p><div class="bchips">${spellsFor(ss.pick.cls, B.ed).filter((s) => s.lvl === ss.pick.lvl).map((s) => `<button data-sppick="${esc(s.id)}" class="${(B.spPick || []).includes(s.id) ? 'on' : ''}" data-tip-spell="${esc(s.id + '|' + s.ed)}">${esc(s.name)}</button>`).join('')}</div>` : ''}
          ${ss.abPick?.length > 1 ? fld('ATRIBUTO DE CONJURAÇÃO', `<select data-b="spAb"><option value="">— escolha —</option>${ss.abPick.map((k) => `<option value="${k}" ${B.spAb === k ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`) : `<p class="hint">Atributo de conjuração: ${R.ABN[ss.ab] || '—'}.</p>`}</div>` : '';
      return `<h3>ESPÉCIE ${ed === '2014' ? '(RAÇA)' : ''}</h3><div class="bsplit"><div class="blist"><input data-bq="1" placeholder="Buscar…" value="${esc(B.q || '')}">${L.map((s) => `<button data-sp="${esc(s.id + '|' + s.ed)}" class="${sp?.id === s.id && sp?.ed === s.ed ? 'on' : ''}">${esc(s.name)}<small>${esc(s.src)}${s.legacy ? ' · legado' : ''}</small></button>`).join('')}</div>
        <div class="bdetail">${sp ? `<div class="bsph"><h4>${esc(sp.name)}</h4><small>${esc(sp.src)}${sp.data?.page ? ` · p. ${sp.data.page}` : ''} · regras de ${esc(sp.ed)}${sp.legacy ? ' (legado)' : ''}</small></div>
          <div class="dchips">${speciesChips({ ...(sp.data || {}), traits }, sp.mech?.speed || sp.data?.speed)}</div>
          ${sp.data?.desc ? (() => { const d = sp.data.desc; const cut = d.length > 340 ? (d.slice(0, 340).match(/^[^]*[.!?](?=\s)/) || [d.slice(0, 340)])[0] : d; return `<div class="bdesc">${fmtText(cut)}${cut.length < d.length ? `<details><summary>Ler a descrição completa</summary>${fmtText(d.slice(cut.length))}</details>` : ''}</div>`; })() : ''}
          ${opts ? fld(sp.subs ? 'SUB-RAÇA' : 'LINHAGEM / ANCESTRALIDADE', `<select data-b="spOpt"><option value="">— escolha —</option>${opts.map(([k, n]) => `<option value="${esc(k)}" ${B.spOpt === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`) : ''}
          ${/small or medium/i.test(sp.data?.size || '') ? fld('TAMANHO', `<select data-b="size"><option value="medium" ${B.size !== 'small' ? 'selected' : ''}>Médio</option><option value="small" ${B.size === 'small' ? 'selected' : ''}>Pequeno</option></select>`) : ''}
          ${ed === '2014' && (sp.flex || sp.mech?.free) ? flexAsi(B, sp) : ''}
          ${ed === '2014' && sp.mech?.asi ? `<p><b>Atributos:</b> ${Object.entries({ ...sp.mech.asi, ...(sp.subs?.[B.spOpt]?.asi || {}) }).filter(([, v]) => v).map(([k, v]) => `${R.ABS[k]} ${sg(v)}`).join(', ')}</p>` : ''}
          ${ssHTML}
          <h5>TRAÇOS DA ESPÉCIE${traits.length ? ` <small>${traits.length}</small>` : ''}</h5>
          ${traits.map((t) => `<div class="btrait ${t.n === 'Renown' ? 'minor' : ''}"><b>${esc(traitName(t.n))}</b>${traitHTML(t)}</div>`).join('') || (sp.data?.text ? fmtText(sp.data.text) : `<p class="hint">O texto dos traços desta espécie não veio na importação do livro${sp.data?.page ? ` (veja a p. ${sp.data.page} de ${esc(sp.src)})` : ''}. As regras automáticas que o assistente conhece continuam valendo.</p>`)}` : '<p class="hint">Escolha uma espécie à esquerda para ver a descrição, as etiquetas (tamanho, deslocamento, visão no escuro) e todos os traços.</p>'}</div></div>${nav('base', 'class')}`;
    }
    case 'class': {
      const c = B.cls && R.classDef(B.cls, ed);
      const subs = B.cls ? subclassesFor(B.cls, ed) : [];
      const txt = B.cls ? DD.classText[ed]?.[B.cls] || [] : [];
      const se = B.cls ? R.START_EQUIP[ed][B.cls] : null;
      return `<h3>CLASSE</h3><div class="bsplit"><div class="blist">${Object.keys(R.CLASS_PT).map((k) => `<button data-cls="${k}" class="${B.cls === k ? 'on' : ''}">${R.CLASS_PT[k]}<small>${R.CLASS_EN[k]} · d${R.classDef(k, ed).hd}</small></button>`).join('')}</div>
        <div class="bdetail">${c ? `<h4>${R.CLASS_PT[B.cls]} ${B.lvl}</h4>
          <p class="hint">Dado de Vida d${c.hd} · Salvaguardas ${c.saves.map((k) => R.ABN[k]).join(' e ')} · Armaduras: ${ptCat(c.armor) || 'nenhuma'} · Armas: ${ptCat(c.weapons)}${c.tools ? ` · Ferramentas: ${esc(ptEquip(c.tools))}` : ''}${c.caster ? ` · Conjurador (${c.castAb.toUpperCase()})` : ''}</p>
          ${fld(`${R.SUBCLASS_PT[B.cls].toUpperCase()} (${subs.length} opções · entra no nível ${c.subLvl})`, `<select data-b="sub"><option value="">— escolha —</option>${subs.map((s) => `<option value="${esc(s.id)}" ${B.sub === s.id ? 'selected' : ''}>${esc(s.name)} — ${esc(s.src)}${s.ed !== ed ? ` (${s.ed})` : ''}</option>`).join('')}</select>`)}
          ${B.lvl < c.subLvl ? `<p class="hint">No nível ${B.lvl} ainda não há subclasse: a escolhida aqui fica reservada e é oferecida ao subir para o nível ${c.subLvl}.</p>` : !B.sub ? `<p class="bad">Escolha a subclasse: o nível ${B.lvl} já a inclui.</p>` : ''}
          ${B.sub ? (() => { const s = subs.find((x) => x.id === B.sub); return s ? `<div class="bsubf"><h5>CARACTERÍSTICAS DE ${esc(s.name.toUpperCase())} <small>${esc(s.src)}</small></h5>${s.desc ? `<p class="hint">${esc(s.desc)}</p>` : ''}${[...s.feats].sort((x, y) => x.lvl - y.lvl).map((f) => `<details ${f.lvl <= B.lvl ? 'open' : ''} class="${f.lvl <= B.lvl ? 'have' : 'later'}"><summary><em>Nível ${f.lvl}</em> ${esc(f.n)}${f.lvl <= B.lvl ? ' <b class="ok">✓ já ganha</b>' : ''}</summary>${fmtText(f.t)}</details>`).join('')}</div>` : ''; })() : ''}
          <h5>PERÍCIAS DA CLASSE — escolha ${c.skills[0]}</h5><div class="bchips">${c.skills[1].map((k) => `<button data-csk="${k}" class="${B.clsSkills.includes(k) ? 'on' : ''}">${R.SKILLS[k][0]}</button>`).join('')}</div>
          ${expertiseHTML(B, c)}
          ${(c.style && B.lvl >= c.style) || (B.cls === 'fighter') ? fld('ESTILO DE LUTA', `<select data-b="style"><option value="">—</option>${[['archery', 'Arquearia'], ['defense', 'Defesa'], ['dueling', 'Duelo'], ['great-weapon', 'Combate com Armas Grandes'], ['protection', 'Proteção'], ['two-weapon', 'Combate com Duas Armas']].map(([k, n]) => `<option value="${k}" ${B.style === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`) : ''}
          ${ed === '2024' && c.mastery ? `<h5>MAESTRIA EM ARMAS — escolha ${c.mastery(B.lvl)}</h5><div class="bchips">${R.WEAPONS.filter((x) => x.mastery && (c.weapons.includes('martial') || c.weapons.includes(x.cat.split('-')[0]) || (B.cls === 'rogue' && (x.props.includes('finesse') || x.props.includes('light'))) || (B.cls === 'monk' && x.props.includes('light')))).map((x) => `<button data-mast="${x.id}" class="${B.masteries.includes(x.id) ? 'on' : ''}" title="${esc(`${x.name} — ${R.MASTERY[x.mastery]}`)}">${esc(ptItem(x.name))} <small>${esc((R.MASTERY[x.mastery] || x.mastery).split(':')[0])}</small></button>`).join('')}</div>` : ''}
          <h5>EQUIPAMENTO INICIAL</h5><div class="row wrap"><label class="chk"><input type="radio" name="eq" data-b="equip" value="A" ${B.equip === 'A' ? 'checked' : ''}><span>Pacote: ${esc(se[0].map(ptItem).join(', '))}${se[1] ? ` e ${se[1]} po` : ''}</span></label><label class="chk"><input type="radio" name="eq" data-b="equip" value="B" ${B.equip === 'B' ? 'checked' : ''}><span>Ouro: ${se[2]} po</span></label></div>
          <details><summary>Características da classe até o nível ${B.lvl}</summary>${(txt.length ? txt.filter((f) => f.lvl <= B.lvl) : Object.entries(c.feat || {}).filter(([l]) => +l <= B.lvl).flatMap(([l, fs]) => fs.map((n) => ({ lvl: +l, n, t: '' })))).map((f) => `<p><b>Nível ${f.lvl}: ${esc(f.n)}.</b></p>${fmtText(f.t)}`).join('')}</details>` : '<p class="hint">Escolha uma classe à esquerda.</p>'}</div></div>${nav('species', 'bg')}`;
    }
    case 'bg': {
      const L = bgList(ed).filter((s) => !q || norm(s.name).includes(q));
      const bg = B.bg;
      const abil = bgAbil(B);
      const own = bgOwnFeat(bg);
      const origin = forEd(DD.feats, '2024').filter((f) => f.cat === 'origin' && f.id !== own?.feat.id);
      const legacy = bg && bg.ed !== ed;
      return `<h3>ANTECEDENTE</h3><p class="hint">${L.length} antecedentes de todos os livros. Os marcados “${ed === '2024' ? '2014' : '2024'}” são da outra edição: ${ed === '2024' ? 'numa mesa 2024 eles seguem a regra de antecedente personalizado (você escolhe 3 atributos e um talento de origem; se o antecedente já dá um talento, ele é o talento de origem).' : 'numa mesa 2014 eles dão as perícias e a ferramenta; o talento de origem é opcional.'}</p>
        <div class="bsplit"><div class="blist"><input data-bq="1" placeholder="Buscar…" value="${esc(B.q || '')}">${L.map((b) => `<button data-bg="${esc(b.id + '|' + b.ed)}" class="${bg?.id === b.id && bg?.ed === b.ed ? 'on' : ''}">${esc(b.name)}<small>${esc(b.src)}${b.legacy ? ` · ${b.ed}` : ''}${b.mech?.feat ? ` · ${esc(b.mech.feat)}` : ''}</small></button>`).join('')}</div>
        <div class="bdetail">${bg ? `<h4>${esc(bg.name)} <em class="edb">${bg.ed}</em></h4>
          <p><b>Perícias:</b> ${(bg.mech.skills || []).map((k) => R.SKILLS[k]?.[0] || k).join(', ') || '—'}${bg.mech.tool ? ` · <b>Ferramenta:</b> ${esc(ptItem(bg.mech.tool))}` : ''}${bg.mech.tools?.length ? ` · <b>Ferramentas:</b> ${esc(bg.mech.tools.map(ptItem).join(', '))}` : ''}${bg.mech.langs ? ` · <b>Idiomas extras:</b> ${bg.mech.langs}` : ''}${bg.mech.feat ? ` · <b>Talento:</b> ${esc(bg.mech.feat)}` : ''}${bg.mech.feature ? ` · <b>Característica:</b> ${esc(bg.mech.feature)}` : ''}</p>
          ${ed === '2024' && legacy ? `<h5>ANTECEDENTE PERSONALIZADO (regra de 2024) — escolha 3 atributos</h5><div class="bchips">${AB.map((k) => `<button data-bgab="${k}" class="${(B.bgAbilPick || []).includes(k) ? 'on' : ''}">${R.ABN[k]}</button>`).join('')}</div>
            ${fld('TALENTO DE ORIGEM', `<select data-b="bgFeat"><option value="">— escolha —</option>${own ? `<optgroup label="Do antecedente"><option value="${esc(featKey(own.feat))}" ${B.bgFeat === featKey(own.feat) ? 'selected' : ''}>${esc(bg.mech.feat)} — ${esc(own.feat.src)}</option></optgroup>` : ''}<optgroup label="Talentos de origem (2024)">${origin.map((f) => `<option value="${esc(featKey(f))}" ${B.bgFeat === featKey(f) ? 'selected' : ''}>${esc(f.name)} — ${esc(f.src)}</option>`).join('')}</optgroup></select>`)}
            ${own ? `<p class="hint">${esc(bg.name)} dá o talento <b>${esc(bg.mech.feat)}</b>: ele já vem escolhido como talento de origem (pode trocar por outro talento de origem se o Mestre permitir).</p>` : ''}` : ''}
          ${ed === '2014' && legacy && bg.mech.feat ? `<label class="chk"><input type="checkbox" data-b="bgFeatOpt" ${B.bgFeatOpt ? 'checked' : ''}><span>Ganhar também o talento ${esc(bg.mech.feat)} (opcional; o Mestre decide)</span></label>` : ''}
          ${ed === '2014' && !legacy && own ? `<p class="hint">Este antecedente dá o talento <b>${esc(bg.mech.feat)}</b> — as escolhas dele ficam no passo Talentos.</p>` : ''}
          ${ed === '2024' && abil.length === 3 ? `<h5>AUMENTO DE ATRIBUTOS (${abil.map((k) => R.ABS[k]).join(', ')})</h5><div class="row wrap"><label class="chk"><input type="radio" name="bm" data-b="bgMode" value="2-1" ${B.bgMode === '2-1' ? 'checked' : ''}><span>+2 em um e +1 em outro</span></label><label class="chk"><input type="radio" name="bm" data-b="bgMode" value="1-1-1" ${B.bgMode === '1-1-1' ? 'checked' : ''}><span>+1 nos três</span></label></div>
            ${B.bgMode === '1-1-1' ? `<p>${abil.map((k) => `${R.ABN[k]} +1`).join(' · ')}</p>` : `<div class="row wrap">${fld('+2 EM', `<select data-bgp="2"><option value="">—</option>${abil.map((k) => `<option value="${k}" ${B.bgPlus[k] === 2 ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`)}${fld('+1 EM', `<select data-bgp="1"><option value="">—</option>${abil.map((k) => `<option value="${k}" ${B.bgPlus[k] === 1 ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`)}</div>`}` : ''}
          ${bg.data?.equip ? `<p class="hint" title="${esc(bg.data.equip)}"><b>Equipamento:</b> ${esc(ptEquip(bg.data.equip))}</p>` : ''}${bg.data?.text ? `<div class="bdesc">${fmtText(bg.data.text)}</div>` : ''}` : '<p class="hint">Escolha um antecedente à esquerda.</p>'}</div></div>${nav('class', 'abil')}`;
    }
    case 'abil': {
      const r = racialPlus(B), g = bgPlus(B), s = asiPlus(B), f = finalScores(B);
      const row = (k) => {
        let ctl;
        if (B.method === 'array') ctl = `<select data-base="${k}">${R.STANDARD_ARRAY.map((v) => `<option ${+B.base[k] === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
        else if (B.method === 'point') ctl = `<button data-pb="${k}" data-d="-1">−</button><b>${B.base[k]}</b><button data-pb="${k}" data-d="1">+</button>`;
        else if (B.method === 'roll') ctl = `<select data-base="${k}"><option value="">—</option>${B.rolls.map((v) => `<option value="${v}" ${+B.base[k] === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
        else ctl = `<input type="number" min="3" max="20" data-base="${k}" value="${B.base[k]}">`;
        return `<tr><td><b>${R.ABN[k]}</b></td><td>${ctl}</td><td>${r[k] ? sg(r[k]) : ''}</td><td>${g[k] ? sg(g[k]) : ''}</td><td>${s[k] ? sg(s[k]) : ''}</td><td class="fin">${f[k]} <small>(${sg(R.mod(f[k]))})</small></td></tr>`;
      };
      const vals = AB.map((k) => +B.base[k]);
      const dup = B.method === 'array' && new Set(vals).size !== 6;
      return `<h3>ATRIBUTOS</h3><div class="row wrap">${[['array', 'Conjunto padrão (15, 14, 13, 12, 10, 8)'], ['point', 'Compra de pontos (27)'], ['roll', 'Rolar 4d6 (descarta o menor)'], ['manual', 'Manual']].map(([k, n]) => `<label class="chk"><input type="radio" name="am" data-b="method" value="${k}" ${B.method === k ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>
        ${B.method === 'roll' ? `<div class="row"><button data-roll4="1" class="primary">🎲 Rolar os seis valores</button>${B.rolls.length ? `<span>Resultados: <b>${B.rolls.join(', ')}</b></span>` : ''}</div>` : ''}
        ${B.method === 'point' ? `<p>Pontos gastos: <b>${pointCost(B.base)}</b> / 27 (valores de 8 a 15)</p>` : ''}
        <table class="babil"><tr><th></th><th>Base</th><th>${ed === '2014' ? 'Raça' : ''}</th><th>${ed === '2024' ? 'Antecedente' : ''}</th><th>Nível / talento</th><th>Final</th></tr>${AB.map(row).join('')}</table>
        ${dup ? '<p class="bad">Cada valor do conjunto padrão só pode ser usado uma vez.</p>' : ''}
        <p class="hint">Primários de ${B.cls ? R.CLASS_PT[B.cls] : 'sua classe'}: ${B.cls ? R.classDef(B.cls, ed).prim.map((k) => R.ABN[k]).join(' e ') : '—'}. Aumentos de nível e o +1 dos talentos entram no passo Talentos.</p>${nav('bg', 'skills')}`;
    }
    case 'skills': {
      const fixed = fixedSkills(B);
      const free = freeSkillCount(B);
      const langsBase = baseLangs(B);
      const nLang = langCount(B);
      return `<h3>PERÍCIAS, FERRAMENTAS E IDIOMAS</h3>
        <p><b>Já garantidas:</b> ${[...fixed].map((k) => R.SKILLS[k]?.[0] || k).join(', ') || '—'}</p>
        ${free ? `<h5>ESCOLHA MAIS ${free} PERÍCIA(S) (espécie, antecedente repetido ou talento)</h5><div class="bchips">${Object.keys(R.SKILLS).filter((k) => !fixed.has(k)).map((k) => `<button data-xsk="${k}" class="${B.extraSkills.includes(k) ? 'on' : ''}">${R.SKILLS[k][0]}</button>`).join('')}</div>` : ''}
        <h5>IDIOMAS — ${langsBase.join(', ')}${nLang ? ` + escolha ${nLang}` : ''}</h5>${nLang ? `<div class="bchips">${R.LANGS.filter((l) => !langsBase.includes(l)).map((l) => `<button data-lang="${esc(l)}" class="${B.langs.includes(l) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>` : ''}
        ${fld('OUTRAS FERRAMENTAS / PROFICIÊNCIAS (separadas por vírgula)', `<input data-b="toolsTxt" value="${esc(B.toolsTxt || '')}" placeholder="ex.: Lute, Thieves' Tools">`)}${nav('abil', 'feats')}`;
    }
    case 'feats': {
      const lv = asiLevels(B);
      const allFeats = forEd(DD.feats, ed);
      const featSel = (key, cur, filter) => `<select data-feat="${key}"><option value="">— talento —</option>${allFeats.filter(filter || (() => true)).sort((a, b) => a.name.localeCompare(b.name)).map((f) => `<option value="${esc(featKey(f))}" ${cur === featKey(f) ? 'selected' : ''}>${esc(f.name)}${f.pre ? ` (${esc(f.pre)})` : ''} — ${esc(f.src)}</option>`).join('')}</select>`;
      const slots = featSlots(B);
      const human = slots.find((s) => s.key === 'human');
      const bgS = slots.find((s) => s.key === 'bg');
      return `<h3>TALENTOS E AUMENTOS DE ATRIBUTO</h3>
        ${bgS ? featCard(B, bgS) : B.ed === '2024' && B.bg?.ed === '2014' ? '<p class="bad">Escolha o talento de origem no passo Antecedente.</p>' : ''}
        ${human ? `<div class="basi"><b>${esc(human.label)}</b>${featSel('human', B.humanFeat, ed === '2024' ? (f) => f.cat === 'origin' : null)}</div>${human.f ? featCard(B, human) : ''}` : ''}
        ${lv.length ? lv.map((l) => { const x = B.asi[l] || {}; const sl = slots.find((s) => s.key === `asi:${l}`); return `<div class="basi"><b>Nível ${l}${ed === '2024' && l === 19 ? ' (Dádiva Épica)' : ''}</b>
          <label class="chk"><input type="radio" name="asi${l}" data-asi="${l}" value="asi" ${x.type === 'asi' ? 'checked' : ''}><span>Aumento de atributo</span></label><label class="chk"><input type="radio" name="asi${l}" data-asi="${l}" value="feat" ${x.type === 'feat' ? 'checked' : ''}><span>Talento</span></label>
          ${x.type === 'asi' ? `${fld('+2 EM (ou +1)', `<select data-asip="${l}" data-n="0"><option value="">—</option>${AB.map((k) => `<option value="${k}" ${x.a === k ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`)}${fld('+1 EM (opcional, aí o primeiro vira +1)', `<select data-asip="${l}" data-n="1"><option value="">—</option>${AB.map((k) => `<option value="${k}" ${x.b === k ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`)}` : ''}
          ${x.type === 'feat' ? featSel(`asi:${l}`, x.feat, ed === '2024' && l < 19 ? (f) => f.cat !== 'epicboon' : null) : ''}</div>${sl?.f ? featCard(B, sl) : ''}`; }).join('') : '<p class="hint">Nenhum aumento de atributo até o nível escolhido.</p>'}
        ${!bgS && !human && !lv.length ? '<p class="hint">Nada a escolher aqui neste nível.</p>' : ''}${nav('skills', 'spells')}`;
    }
    case 'spells': {
      const c = B.cls && R.classDef(B.cls, ed);
      const other = [...speciesSpellsFor(B), ...featSpellsFor(B)];
      const otherHTML = other.length ? `<h5>MAGIAS DE OUTRAS FONTES (já incluídas)</h5><div class="bspl">${other.map((s) => `<span class="bsp2" data-tip-spell="${esc(s.id + '|' + s.ed)}"><b>${esc(s.name)}</b><small>${s.lvl ? `${s.lvl}º círculo` : 'truque'} · ${esc(s.src)}${s.minLvl ? ` · nível ${s.minLvl}` : ''}${s.free ? ' · 1× sem espaço' : ''} · ${R.ABS[s.ab] || ''}</small></span>`).join('')}</div>` : '';
      if (!c?.caster) return `<h3>MAGIAS</h3><p class="hint">${B.cls ? R.CLASS_PT[B.cls] : 'Esta classe'} não conjura magias${B.sub && R.THIRD_SUBS.includes(B.sub) ? ' (a subclasse dá magias a partir do nível 3: adicione na ficha)' : ''}.</p>${otherHTML}${nav('feats', 'equip')}`;
      const { nCan, nSp, maxLv } = spellCounts(B);
      if (!nCan && !nSp) return `<h3>MAGIAS</h3><p class="hint">Sem magias de classe até o nível ${B.lvl}.</p>${otherHTML}${nav('feats', 'equip')}`;
      const list = spellsFor(B.cls, ed).filter((s) => !q || norm(s.name).includes(q));
      const can = list.filter((s) => s.lvl === 0), lvl = list.filter((s) => s.lvl > 0 && s.lvl <= maxLv);
      const chip = (s, arr) => `<span class="bsp ${arr.includes(s.id) ? 'on' : ''}"><button data-spick="${esc(s.id)}" data-lv="${s.lvl}" data-tip-spell="${esc(s.id + '|' + s.ed)}">${esc(s.name)}<small>${s.lvl ? s.lvl + 'º' : ''}${s.conc ? ' C' : ''}${s.ritual ? ' R' : ''}</small></button><button class="i" data-sinfo="${esc(s.id)}" title="Descrição">?</button></span>`;
      return `<h3>MAGIAS DE ${R.CLASS_PT[B.cls].toUpperCase()}</h3><input data-bq="1" placeholder="Filtrar magias…" value="${esc(B.q || '')}">
        ${nCan ? `<h5>TRUQUES — ${B.cantrips.length}/${nCan}</h5><div class="bchips">${can.map((s) => chip(s, B.cantrips)).join('')}</div>` : ''}
        ${nSp ? `<h5>MAGIAS (até ${maxLv}º círculo) — ${B.spells.length}/${nSp} ${c.book && ed === '2014' ? '(grimório)' : c.known && ed === '2014' ? '(conhecidas)' : '(preparadas)'}</h5>${Array.from({ length: maxLv }, (_, i) => i + 1).map((n) => { const g = lvl.filter((s) => s.lvl === n).sort((a, b) => a.name.localeCompare(b.name)); if (!g.length) return ''; const pk = g.filter((s) => B.spells.includes(s.id)).length; return `<div class="bspgrp"><h6>${n}º círculo<small>${g.length} magias${pk ? ` · ${pk} escolhida${pk > 1 ? 's' : ''}` : ''}</small></h6><div class="bchips">${g.map((s) => chip(s, B.spells)).join('')}</div></div>`; }).join('')}` : ''}
        ${otherHTML}
        <p class="hint">${ed === '2014' && c.prepared === 'level' && !c.book ? 'Clérigos e druidas (2014) têm a lista toda: estas são as preparadas hoje; dá para trocar depois de um descanso longo na ficha. ' : ''}Passe o mouse sobre uma magia para ver o resumo.</p>${nav('feats', 'equip')}`;
    }
    case 'equip': {
      const items = startItems(B);
      return `<h3>EQUIPAMENTO</h3><p>${B.equip === 'A' ? 'Pacote da classe' : 'Ouro da classe'}${B.bg ? ` + ${ed === '2024' ? 'pacote do antecedente' : 'itens do antecedente'}` : ''}:</p>
        <div class="bitems">${items.list.map((i) => `<span title="${esc(i.name)}">${i.qty > 1 ? i.qty + '× ' : ''}${esc(ptItem(i.name))}</span>`).join('') || '<p class="empty">—</p>'}</div><p><b>Ouro:</b> ${items.gp} po</p>
        ${ed === '2024' ? `<div class="row"><label class="chk"><input type="checkbox" data-b="bgGold" ${B.bgGold ? 'checked' : ''}><span>Trocar o pacote do antecedente por 50 po</span></label></div>` : ''}
        <p class="hint">Armas e armaduras do pacote já entram equipadas. Compre mais depois na ficha (aba INVENTÁRIO).</p>${nav('spells', 'review')}`;
    }
    case 'review': {
      const f = finalScores(B);
      const probs = STEPS.filter(([k]) => !stepOk(B, k)).map(([k, n]) => `<button class="lnk" data-step="${k}">${n}</button>`);
      const feats = featSlots(B).filter((s) => s.f);
      const sps = [...speciesSpellsFor(B), ...featSpellsFor(B)];
      const subName = B.sub ? subclassesFor(B.cls, ed).find((s) => s.id === B.sub)?.name || B.sub : '';
      return `<h3>REVISÃO</h3>
        <div class="brev"><div class="brev-h"><b>${esc(B.name || 'Sem nome')}</b><small>${esc(B.species?.name || '?')}${B.spOpt ? ` (${esc(B.species?.subs?.[B.spOpt]?.n || B.spOpt)})` : ''} · ${B.cls ? R.CLASS_PT[B.cls] : '?'} ${B.lvl}${subName ? ` (${esc(subName)})` : ''} · ${esc(B.bg?.name || '?')} · ${ed}</small></div>
        <div class="brev-ab">${AB.map((k) => `<span><small>${R.ABS[k]}</small><b>${f[k]}</b><em>${sg(R.mod(f[k]))}</em></span>`).join('')}</div>
        ${feats.length ? `<p><b>Talentos:</b> ${feats.map((s) => `${esc(s.f.name)}${(B.fch[s.key]?.opt || s.opt) ? ` (${esc(B.fch[s.key]?.opt || s.opt)})` : ''}`).join(', ')}</p>` : ''}
        ${B.cantrips.length + B.spells.length + sps.length ? `<p><b>Magias:</b> ${[...B.cantrips, ...B.spells].map((id) => esc(get('spells', id, ed)?.name || id)).concat(sps.map((s) => `${esc(s.name)} <small>(${esc(s.src)})</small>`)).join(', ')}</p>` : ''}</div>
        ${(() => { if (!B.cls || !R.classDef(B.cls, ed)?.caster) return ''; const { nCan, nSp } = spellCounts(B); const miss = []; if (B.cantrips.length < nCan) miss.push(`${nCan - B.cantrips.length} truque(s)`); if (B.spells.length < nSp) miss.push(`${nSp - B.spells.length} magia(s)`); return miss.length ? `<p class="hint">Ainda dá para escolher ${miss.join(' e ')} de ${R.CLASS_PT[B.cls]} no passo <button class="lnk" data-step="spells">Magias</button> — ou completar depois na ficha.</p>` : ''; })()}
        ${probs.length ? `<p class="bad">Falta completar: ${probs.join(', ')}.</p>` : '<p class="ok">Tudo pronto.</p>'}
        <div class="row"><button data-step="equip">‹ Voltar</button><span class="grow"></span><button data-create="1" class="primary" ${probs.length ? 'disabled' : ''}>${B.forId ? '✔ Aplicar na ficha' : '✔ Criar personagem'}</button></div>`;
    }
  }
  return '';
}
/** Cartão de um talento no passo Talentos: descrição, opção, +1 de atributo e magias. */
function featCard(B, s) {
  const f = s.f;
  if (!f) return '';
  const ch = (B.fch[s.key] ||= {});
  const sp = f.spells;
  const miss = featMissing(B, s);
  const pb = R.profBonus(B.lvl);
  const parts = [];
  if (f.choice) parts.push(fld(f.choice.label, `<select data-fch="${s.key}:opt"><option value="">— escolha —</option>${f.choice.opts.map((o) => `<option ${ch.opt === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`));
  if (f.plus?.length) parts.push(fld(f.saveProf ? '+1 E SALVAGUARDA' : 'AUMENTO DE ATRIBUTO (+1)', `<select data-fch="${s.key}:plus"><option value="">— escolha —</option>${f.plus.map((k) => `<option value="${k}" ${ch.plus === k ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`));
  if (sp?.college && !s.lockCollege) parts.push(fld('FACULDADE', `<select data-fch="${s.key}:college"><option value="">— escolha —</option>${Object.keys(R.STRIX).map((k) => `<option ${ch.college === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`));
  if (sp?.classes?.length > 1 && !sp.college && !s.lockCls) parts.push(fld('LISTA DE MAGIAS', `<select data-fch="${s.key}:cls"><option value="">— escolha —</option>${sp.classes.map((c) => `<option value="${c}" ${ch.cls === c ? 'selected' : ''}>${R.CLASS_PT[c] || c}</option>`).join('')}</select>`));
  if (sp?.abPick?.length > 1) parts.push(fld('ATRIBUTO DE CONJURAÇÃO', `<select data-fch="${s.key}:ab"><option value="">— escolha —</option>${sp.abPick.map((k) => `<option value="${k}" ${ch.ab === k ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`));
  let spHTML = '';
  if (sp) {
    const fixed = featSpellEntries(f, { ...ch, picks: {} }, B.ed);
    if (fixed.length) spHTML += `<p><b>Magias que o talento dá:</b> ${fixed.map((x) => `<span class="bsp2 in" data-tip-spell="${esc(x.id + '|' + x.ed)}">${esc(x.name)}</span>`).join(' ')}</p>`;
    const needCls = sp.classes?.length > 1 && !sp.college && !ch.cls;
    const needCol = sp.college && !ch.college;
    (sp.picks || []).forEach((p, k) => {
      const n = pickN(p, pb);
      const have = ch.picks?.[k] || [];
      const head = `${p.lvl ? `MAGIA${n > 1 ? 'S' : ''} DE ${p.lvl}º CÍRCULO` : 'TRUQUES'} — ${have.length}/${n}${p.ritual ? ' · rituais' : ''}${p.schools ? ` · ${p.schools.map((x) => R.SCHOOL_PT[x]).join(' ou ')}` : ''}${p.free ? ' · 1× por descanso longo sem espaço' : ''}`;
      if (needCls || needCol) { spHTML += `<h5>${head}</h5><p class="hint">Escolha ${needCol ? 'a faculdade' : 'a lista de magias'} primeiro.</p>`; return; }
      const L = featPickCands(sp, p, ch, B.ed);
      spHTML += `<h5>${head}</h5><div class="bchips">${L.map((x) => `<span class="bsp ${have.includes(x.id) ? 'on' : ''}"><button data-fsp="${esc(`${s.key}|${k}|${x.id}`)}" data-tip-spell="${esc(x.id + '|' + x.ed)}">${esc(x.name)}${x.conc ? '<small> C</small>' : ''}${x.ritual ? '<small> R</small>' : ''}</button><button class="i" data-sinfo="${esc(x.id)}" data-sed="${esc(x.ed)}" title="Descrição">?</button></span>`).join('') || '<p class="empty">Nenhuma magia disponível.</p>'}</div>`;
    });
    const ab = featAb(sp, ch);
    if (ab && !(sp.abPick?.length > 1)) spHTML += `<p class="hint">Atributo de conjuração destas magias: ${R.ABN[ab]}.</p>`;
  }
  const open = B.fopen[s.key];
  return `<div class="bfeat ${miss.length ? 'warn' : 'done'}"><div class="bfh"><b>${esc(f.name)}${s.opt ? ` (${esc(s.opt)})` : ''}</b><small>${esc(s.label)} · ${esc(f.src)}${f.cat ? ` · ${esc(f.cat)}` : ''}</small><button class="lnk" data-fopen="${s.key}">${open ? 'esconder descrição' : 'ver descrição'}</button></div>
    ${open ? `<div class="ftext">${fmtText(f.text || 'Sem descrição.')}</div>` : ''}
    ${parts.length ? `<div class="row wrap">${parts.join('')}</div>` : ''}${spHTML}
    ${miss.length ? `<p class="bad">Falta escolher: ${miss.join(', ')}.</p>` : ''}</div>`;
}
function flexAsi(B, sp) {
  const p = B.race14Plus || {};
  const a = Object.keys(p).find((k) => p[k] === 2) || '', b = Object.keys(p).find((k) => p[k] === 1) || '';
  if (sp.mech?.free) { // meio-elfo / humano variante: +1 em atributos à escolha
    const ks = Object.keys(p).filter((k) => p[k] === 1);
    return `<h5>ESCOLHA ${sp.mech.free === 2 && sp.id === 'half-elf' ? 'DOIS ATRIBUTOS (+1 cada, fora Carisma)' : 'DOIS ATRIBUTOS (+1 cada)'}</h5><div class="bchips">${AB.filter((k) => !(sp.id === 'half-elf' && k === 'cha')).map((k) => `<button data-r14="${k}" class="${ks.includes(k) ? 'on' : ''}">${R.ABN[k]}</button>`).join('')}</div>`;
  }
  return `<h5>ATRIBUTOS (regra de origem flexível: +2 e +1)</h5><div class="row wrap">${fld('+2 EM', `<select data-r14p="2"><option value="">—</option>${AB.map((k) => `<option value="${k}" ${a === k ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`)}${fld('+1 EM', `<select data-r14p="1"><option value="">—</option>${AB.map((k) => `<option value="${k}" ${b === k ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`)}</div>`;
}
function expertiseHTML(B, c) {
  const n = Object.entries(c.expertise || {}).filter(([l]) => +l <= B.lvl).reduce((s, [, v]) => s + v, 0);
  if (!n) return '';
  const pool = [...new Set([...B.clsSkills, ...fixedSkills(B), ...B.extraSkills])];
  return `<h5>ESPECIALIZAÇÃO — escolha ${n} (dobra a proficiência)</h5><div class="bchips">${pool.map((k) => `<button data-exp="${k}" class="${B.expertise.includes(k) ? 'on' : ''}">${R.SKILLS[k]?.[0] || k}</button>`).join('')}${B.cls === 'rogue' ? `<button data-exp="thieves-tools" class="${B.expertise.includes('thieves-tools') ? 'on' : ''}">Ferramentas de Ladrão</button>` : ''}</div>${!pool.length ? '<p class="hint">Escolha as perícias primeiro (aqui e no passo Perícias).</p>' : ''}`;
}
function fixedSkills(B) {
  const s = new Set(B.clsSkills);
  for (const k of B.bg?.mech?.skills || []) s.add(k);
  const sp = B.species;
  for (const k of sp?.mech?.skills || []) s.add(k);
  if (B.ed === '2024' && sp?.id === 'elf' && B.elfSkill) s.add(B.elfSkill);
  return s;
}
function freeSkillCount(B) {
  let n = 0;
  const sp = B.species;
  if (B.ed === '2014' && sp?.mech?.skillAny) n += sp.mech.skillAny;
  if (B.ed === '2014' && sp?.subs?.[B.spOpt]?.skillAny) n += sp.subs[B.spOpt].skillAny;
  if (B.ed === '2024' && sp?.mech?.skillAny) n += sp.mech.skillAny;
  if (B.ed === '2024' && sp?.id === 'elf') n += 1; // Sentidos Aguçados (Intuição, Percepção ou Sobrevivência)
  // sobreposição de perícias (classe × antecedente): escolhe outra
  const bgS = B.bg?.mech?.skills || [];
  n += bgS.filter((k) => B.clsSkills.includes(k)).length;
  for (const f of featList(B)) if (/^skilled/.test(f.id)) n += 3;
  return n;
}
function baseLangs(B) {
  const out = ['Common'];
  if (B.ed === '2014') for (const l of B.species?.mech?.langs || []) if (l !== '+1' && !out.includes(l)) out.push(l);
  return out;
}
function langCount(B) {
  if (B.ed === '2024') return 2;
  let n = 0;
  if ((B.species?.mech?.langs || []).includes('+1')) n++;
  n += +B.bg?.mech?.langs || 0;
  return n;
}
function spellCounts(B) {
  const c = R.classDef(B.cls, B.ed);
  if (!c?.caster) return { nCan: 0, nSp: 0, maxLv: 0 };
  const slots = c.caster === 'pact' ? [R.pactSlots(B.lvl).lv] : R.slotsFor([{ cls: B.cls, lvl: B.lvl, sub: B.sub }], B.ed);
  const maxLv = c.caster === 'pact' ? R.pactSlots(B.lvl).lv : slots.length;
  const nCan = c.cantrips ? c.cantrips(B.lvl) : 0;
  const m = R.mod(finalScores(B)[c.castAb]);
  let nSp = 0;
  if (c.prepTable) nSp = c.prepTable(B.lvl);
  else if (c.known) nSp = c.known(B.lvl);
  else if (c.book) nSp = 6 + 2 * (B.lvl - 1);
  else if (c.prepared === 'level') nSp = Math.max(1, m + B.lvl);
  else if (c.prepared === 'half') nSp = B.lvl >= 2 ? Math.max(1, m + Math.floor(B.lvl / 2)) : 0;
  else if (c.prepared === 'halfUp') nSp = Math.max(1, m + Math.floor(B.lvl / 2));
  if (!maxLv) nSp = 0;
  return { nCan, nSp, maxLv };
}
function parseItem(str) {
  const m = String(str).trim().match(/^(\d+)\s+(.+)$/);
  const qty = m ? +m[1] : 1;
  let name = (m ? m[2] : str).trim().replace(/\s*\(.*?\)\s*$/, (x) => (/\d+ sheets|\d+\)/.test(x) ? '' : x));
  const w = R.WEAPONS.find((x) => x.name.toLowerCase() === name.toLowerCase() || x.name.toLowerCase() + 's' === name.toLowerCase() || x.name.toLowerCase() === name.toLowerCase().replace(/s$/, ''));
  if (w) return { id: randomId(6), name: w.name, type: 'weapon', base: w.id, qty, wt: w.wt, cost: w.cost, equipped: true };
  const a = R.ARMORS.find((x) => x.name.toLowerCase() === name.toLowerCase() || x.name.toLowerCase().replace(' armor', '') === name.toLowerCase());
  if (a) return { id: randomId(6), name: a.name, type: 'armor', base: a.id, armor: a.type, ac: a.ac, dexCap: a.dex, stealth: !!a.stealth, qty, wt: a.wt, cost: a.cost, equipped: true };
  const g = [...R.GEAR, ...R.TOOLS].find((x) => norm(x.name) === norm(name) || norm(x.name).startsWith(norm(name)));
  if (g) return { id: randomId(6), name: g.name, type: g.tool ? 'tool' : 'gear', qty: g.qty ? Math.max(1, Math.round(qty / g.qty)) : qty, wt: g.wt, cost: g.cost, heal: g.heal, consumable: !!g.heal };
  return { id: randomId(6), name, type: 'gear', qty, wt: 0 };
}
function startItems(B) {
  const list = [];
  let gp = 0;
  const se = B.cls ? R.START_EQUIP[B.ed][B.cls] : null;
  if (se) { if (B.equip === 'A') { for (const s of se[0]) list.push(parseItem(s)); gp += se[1]; } else gp += se[2]; }
  if (B.bg) {
    if (B.ed === '2024') {
      const eq = B.bg.data?.equip || '';
      const pkg = eq.match(/\(A\)\s*(.*?);\s*or\s*\(B\)/i)?.[1];
      if (B.bgGold || !pkg) gp += 50;
      else for (const part of pkg.split(/,\s*/)) { const g = part.match(/^(\d+)\s*GP$/i); if (g) gp += +g[1]; else if (part.trim()) list.push(parseItem(part.replace(/\s*\(same as above\)/i, ''))); }
    } else gp += +B.bg.mech?.gp || 10;
  }
  return { list, gp };
}

// ---------------------------------------------------------------- eventos
async function onClick(e, B, draw, w) {
  const b = e.target.closest('button');
  if (!b) return;
  const ds = b.dataset;
  const ed = B.ed;
  const tog = (arr, v, max) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else if (!max || arr.length < max) arr.push(v); else toast(`No máximo ${max}`, 'err'); };
  const keep = () => { B.keepScroll = true; draw(); };
  if (ds.step) { B.step = ds.step; B.q = ''; return draw(); }
  if (ds.sp) { const [id, e2] = ds.sp.split('|'); B.species = speciesList(ed).find((s) => s.id === id && s.ed === e2); B.spOpt = ''; B.race14Plus = {}; B.extraSkills = []; B.spAb = ''; B.spPick = []; return keep(); }
  if (ds.sppick) { const ss = speciesSpellInfo(B); B.spPick ||= []; tog(B.spPick, ds.sppick, ss?.pick?.n || 1); return keep(); }
  if (ds.cls) { B.cls = ds.cls; B.sub = ''; B.clsSkills = []; B.expertise = []; B.masteries = []; B.cantrips = []; B.spells = []; B.asi = {}; for (const k of Object.keys(B.fch)) if (k.startsWith('asi:')) delete B.fch[k]; return keep(); }
  if (ds.bg) {
    const [id, e2] = ds.bg.split('|');
    B.bg = bgList(ed).find((s) => s.id === id && s.ed === e2);
    B.bgPlus = {}; B.bgAbilPick = []; B.bgFeatOpt = false; delete B.fch.bg;
    // antecedente de 2014 numa mesa 2024: o talento que ele já dá vira o talento de origem
    const own = bgOwnFeat(B.bg);
    B.bgFeat = B.ed === '2024' && B.bg?.ed === '2014' && own ? featKey(own.feat) : '';
    return keep();
  }
  if (ds.bgab) { B.bgAbilPick ||= []; tog(B.bgAbilPick, ds.bgab, 3); B.bgPlus = {}; return keep(); }
  if (ds.csk) { tog(B.clsSkills, ds.csk, R.classDef(B.cls, ed).skills[0]); return keep(); }
  if (ds.exp) { const c = R.classDef(B.cls, ed); const n = Object.entries(c.expertise || {}).filter(([l]) => +l <= B.lvl).reduce((s, [, v]) => s + v, 0); tog(B.expertise, ds.exp, n); return keep(); }
  if (ds.mast) { tog(B.masteries, ds.mast, R.classDef(B.cls, ed).mastery(B.lvl)); return keep(); }
  if (ds.xsk) { tog(B.extraSkills, ds.xsk, freeSkillCount(B)); return keep(); }
  if (ds.lang) { tog(B.langs, ds.lang, langCount(B)); return keep(); }
  if (ds.r14) { const p = B.race14Plus || {}; if (p[ds.r14]) delete p[ds.r14]; else if (Object.keys(p).length < 2) p[ds.r14] = 1; B.race14Plus = p; return keep(); }
  if (ds.pb) { const k = ds.pb, v = +B.base[k] + +ds.d; if (v >= 8 && v <= 15) { const nb = { ...B.base, [k]: v }; if (pointCost(nb) <= 27) B.base = nb; else toast('Sem pontos suficientes', 'err'); } return keep(); }
  if (ds.roll4) {
    const r = () => { const d = Array.from({ length: 4 }, () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 6)).sort((x, y) => y - x); return d[0] + d[1] + d[2]; };
    B.rolls = Array.from({ length: 6 }, r).sort((x, y) => y - x);
    B.base = Object.fromEntries(AB.map((k, i) => [k, B.rolls[i]]));
    send('chat', { text: `${B.name || 'Novo personagem'} rolou atributos (4d6, descarta o menor): ${B.rolls.join(', ')}` });
    return keep();
  }
  if (ds.spick) {
    const { nCan, nSp } = spellCounts(B);
    if (+ds.lv === 0) tog(B.cantrips, ds.spick, nCan); else tog(B.spells, ds.spick, nSp);
    return keep();
  }
  if (ds.fsp) {
    const [key, k, id] = ds.fsp.split('|');
    const s = featSlots(B).find((x) => x.key === key);
    const p = s?.f?.spells?.picks?.[+k];
    if (!p) return;
    const ch = (B.fch[key] ||= {});
    ch.picks ||= {};
    tog((ch.picks[k] ||= []), id, pickN(p, R.profBonus(B.lvl)));
    return keep();
  }
  if (ds.fopen) { B.fopen[ds.fopen] = !B.fopen[ds.fopen]; return keep(); }
  if (ds.sinfo) { const sp = get('spells', ds.sinfo, ds.sed || ed); if (sp) showSpell(sp); return; }
  if (ds.create) return create(B, w);
}
function onChange(e, B, draw) {
  const t = e.target, ds = t.dataset;
  const keep = () => { B.keepScroll = true; draw(); };
  if (ds.b) {
    const v = t.type === 'checkbox' ? t.checked : ds.num ? +t.value : t.value;
    if (t.type === 'radio' && !t.checked) return;
    B[ds.b] = v;
    if (ds.b === 'lvl') { B.asi = {}; B.spells = []; B.cantrips = []; for (const k of Object.keys(B.fch)) if (k.startsWith('asi:')) delete B.fch[k]; }
    if (ds.b === 'spOpt') { B.spPick = []; if (B.ed === '2024' && B.species?.id === 'elf') B.elfSkill = ''; }
    if (ds.b === 'bgFeat') delete B.fch.bg;
    if (!['name', 'align', 'toolsTxt'].includes(ds.b)) keep();
    return;
  }
  if (ds.bgp) { const n = +ds.bgp; for (const k of Object.keys(B.bgPlus)) if (B.bgPlus[k] === n) delete B.bgPlus[k]; if (t.value) { delete B.bgPlus[t.value]; B.bgPlus[t.value] = n; } return keep(); }
  if (ds.r14p) { const n = +ds.r14p; const p = B.race14Plus || {}; for (const k of Object.keys(p)) if (p[k] === n) delete p[k]; if (t.value) p[t.value] = n; B.race14Plus = p; return keep(); }
  if (ds.base) { B.base = { ...B.base, [ds.base]: +t.value || 8 }; return keep(); }
  if (ds.asi) { B.asi[ds.asi] = { type: t.value }; delete B.fch[`asi:${ds.asi}`]; return keep(); }
  if (ds.asip) { const x = B.asi[ds.asip] || { type: 'asi' }; if (ds.n === '0') x.a = t.value; else x.b = t.value; x.plus = x.b ? { [x.a]: 1, [x.b]: (x.a === x.b ? 2 : 1) } : x.a ? { [x.a]: 2 } : {}; B.asi[ds.asip] = x; return keep(); }
  if (ds.feat) { if (ds.feat === 'human') { B.humanFeat = t.value; delete B.fch.human; } else { const l = ds.feat.split(':')[1]; B.asi[l] = { type: 'feat', feat: t.value }; delete B.fch[`asi:${l}`]; } return keep(); }
  if (ds.fch) {
    // a chave pode ter ":" (talento de nível = "asi:4"); o campo é sempre o que vem depois do último ":"
    const i = ds.fch.lastIndexOf(':');
    const key = ds.fch.slice(0, i), field = ds.fch.slice(i + 1);
    const ch = (B.fch[key] ||= {});
    ch[field] = t.value;
    if (field === 'cls' || field === 'college') ch.picks = {};
    if (field === 'college') ch.opt = t.value;
    return keep();
  }
}

// ---------------------------------------------------------------- criar / aplicar
async function create(B, w) {
  const ed = B.ed;
  const c = R.classDef(B.cls, ed);
  const f = finalScores(B);
  const d = dndDefaults('dchar');
  d.ed = ed;
  d.built = true;
  d.accent = B.accent;
  d.align = B.align;
  d.abil = f;
  d.abilBase = { ...B.base };
  const sp = B.species;
  const mech = sp.mech || {};
  const sub = sp.subs?.[B.spOpt];
  d.species = { id: sp.id, name: sp.name, src: sp.src, ed: sp.ed, res: [...(mech.res || []), ...(sub?.res || [])], hpLvl: (mech.hpLvl || 0) + (sub?.hpLvl || 0) || undefined };
  if (B.spOpt) d.sub = { id: B.spOpt, name: sub?.n || B.spOpt };
  if (sp.id === 'dragonborn') d.ancestry = (B.spOpt || 'red').toLowerCase();
  d.speed = sub?.speed || mech.speed || sp.data?.speed || 30;
  d.size = B.size || mech.size || 'medium';
  const trTxt = JSON.stringify(sp.data?.traits || get('species', sp.id, sp.ed)?.traits || []);
  d.senses = { dv: sub?.dv || mech.dv || +(trTxt.match(/Darkvision[^.]*?(\d+) feet/i) || [])[1] || 0 };
  const DTYPE = { black: 'acid', blue: 'lightning', brass: 'fire', bronze: 'lightning', copper: 'acid', gold: 'fire', green: 'poison', red: 'fire', silver: 'cold', white: 'cold' };
  if (ed === '2024' && sp.id === 'tiefling') d.species.res = [...d.species.res, B.spOpt === 'Abyssal' ? 'poison' : B.spOpt === 'Chthonic' ? 'necrotic' : 'fire'];
  if (sp.id === 'dragonborn') d.species.res = [...d.species.res, DTYPE[d.ancestry] || 'fire'];
  d.background = { id: B.bg.id, name: B.bg.name, src: B.bg.src, ed: B.bg.ed, feature: B.bg.mech?.feature };
  // classe e PV
  const hp = [];
  for (let i = 0; i < B.lvl; i++) hp.push(i === 0 ? c.hd : B.hpMode === 'roll' ? 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % c.hd) : Math.floor(c.hd / 2) + 1);
  const subObj = B.sub ? subclassesFor(B.cls, ed).find((s) => s.id === B.sub) : null;
  const hasSub = subObj && B.lvl >= c.subLvl;
  d.classes = [{ cls: B.cls, lvl: B.lvl, sub: hasSub ? B.sub : '', subName: hasSub ? subObj.name : '', plannedSub: !hasSub && subObj ? subObj.id : '', hp }];
  // proficiências
  const skills = {};
  for (const k of [...fixedSkills(B), ...B.extraSkills]) skills[k] = 1;
  for (const k of B.expertise) if (R.SKILLS[k]) skills[k] = 2;
  d.profs = { skills, saves: [], armor: [...(mech.armor || []), ...(sub?.armor || [])], weapons: [...(mech.weapons || []), ...(sub?.weapons || [])], tools: [...(B.bg.mech?.tools || []), ...(B.bg.mech?.tool ? [B.bg.mech.tool] : []), ...(c.tools ? [c.tools] : []), ...String(B.toolsTxt || '').split(',').map((x) => x.trim()).filter(Boolean)], langs: [...baseLangs(B), ...B.langs] };
  d.style = B.style;
  d.masteries = B.masteries;
  // talentos (com a opção escolhida e o atributo do Resiliente)
  d.feats = featSlots(B).filter((s) => s.f).map((s) => {
    const ch = B.fch[s.key] || {};
    const opt = ch.opt || s.opt || (s.f.spells?.classes && ch.cls && s.f.spells.classes.length > 1 ? R.CLASS_EN[ch.cls] : '');
    return { id: s.f.id, name: s.f.name, src: s.f.src, ed: s.f.ed, opt: opt || undefined, ab: s.f.saveProf ? ch.plus : undefined, plus: ch.plus || undefined };
  });
  // magias: classe + espécie + talentos
  const L = spellsFor(B.cls, ed);
  d.spells = [...B.cantrips, ...B.spells].map((id) => { const s = L.find((x) => x.id === id); return s && { id: s.id, name: s.name, lvl: s.lvl, prep: true, src: s.src, ed: s.ed, cls: B.cls }; }).filter(Boolean);
  for (const s of [...speciesSpellsFor(B), ...featSpellsFor(B)]) if (!d.spells.some((x) => x.id === s.id)) d.spells.push(s);
  // equipamento
  const st = startItems(B);
  d.items = st.list;
  d.money = { cp: 0, sp: 0, ep: 0, gp: st.gp, pp: 0 };
  d.xp = R.XP_LEVELS[B.lvl - 1] || 0;
  d.hp = { cur: 1, max: 1, temp: 0 };
  // PV máximos (calculados como na ficha)
  const D = derive({ kind: 'dchar', data: d, id: '__tmp' });
  d.hp = { cur: D.hpMax, max: D.hpMax, temp: 0 };
  if (B.forId && S.world.actors[B.forId]) {
    send('actor.set', { id: B.forId, path: 'data', value: { ...S.world.actors[B.forId].data, ...d } });
    send('actor.set', { id: B.forId, path: 'name', value: B.name });
    toast('Ficha atualizada');
  } else {
    await createActor({ kind: 'dchar', name: B.name || 'Aventureiro', data: d, owner: isGM() ? null : undefined });
    toast(`${B.name} criado — veja em PERSONAGENS`);
  }
  w.B = null;
  w.close();
}

// ---------------------------------------------------------------- subir de nível
async function levelUp(a) {
  const d = a.data, ed = d.ed || edition();
  const D = derive(a);
  const total = D.lvl;
  if (total >= 20) return toast('Nível 20: o máximo', 'err');
  const opts = (d.classes || []).map((c, i) => `<option value="${i}">${R.CLASS_PT[c.cls]} ${c.lvl} → ${c.lvl + 1}</option>`).join('');
  const r = await cask(`<h3>${I.up} SUBIR DE NÍVEL — ${esc(a.name)} (nível ${total} → ${total + 1})</h3>
    ${fld('CLASSE', `<select name="ci">${opts}<option value="new">Multiclasse: nova classe…</option></select>`)}
    ${fld('NOVA CLASSE (se multiclasse)', `<select name="nc">${Object.keys(R.CLASS_PT).filter((k) => !(d.classes || []).some((c) => c.cls === k)).map((k) => `<option value="${k}">${R.CLASS_PT[k]}</option>`).join('')}</select>`)}
    ${fld('PONTOS DE VIDA', '<select name="hp"><option value="avg">Média fixa</option><option value="roll">Rolar o dado</option></select>')}
    <p class="hint">Multiclasse pede 13 no atributo principal das duas classes. A subclasse e o Aumento de Atributo/talento são perguntados em seguida, quando o nível der direito.</p>
    <div class="row"><button data-v="ok" class="primary">Subir</button><button data-v="rebuild">Refazer do zero</button><span class="grow"></span><button data-x="1">Cancelar</button></div>`);
  if (!r) return;
  if (r.v === 'rebuild') {
    if (!confirm('Refazer o personagem do zero? A ficha atual será substituída ao concluir o assistente.')) return;
    const w = cwin('dbuild', `CRIADOR // ${a.name}`, 'dbuild');
    w.B = null;
    send('actor.set', { id: a.id, path: 'data.built', value: false });
    a.data.built = false;
    return openBuilder(a.id);
  }
  const classes = structuredClone(d.classes || []);
  let c;
  if (r.ci === 'new') {
    const def = R.classDef(r.nc, ed);
    const okPrim = def.prim.some((k) => D.ab[k] >= 13);
    if (!okPrim && !confirm(`Multiclasse em ${R.CLASS_PT[r.nc]} pede ${def.prim.map((k) => R.ABN[k]).join(' ou ')} 13. Continuar mesmo assim?`)) return;
    c = { cls: r.nc, lvl: 0, sub: '', subName: '', hp: [] };
    classes.push(c);
  } else c = classes[+r.ci];
  const def = R.classDef(c.cls, ed);
  const roll = r.hp === 'roll' ? 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % def.hd) : Math.floor(def.hd / 2) + 1;
  c.hp = [...(c.hp || []), roll];
  c.lvl += 1;
  const notes = [];
  let feats = [...(d.feats || [])], spells = [...(d.spells || [])], abil = { ...d.abil };
  if (c.lvl === def.subLvl || (c.lvl > def.subLvl && !c.sub)) {
    const subs = subclassesFor(c.cls, ed);
    const sr = await cask(`<h3>${R.SUBCLASS_PT[c.cls].toUpperCase()} — escolha uma</h3>
      <div class="bsubpick">${subs.map((s) => `<label class="bsubopt"><input type="radio" name="s" value="${esc(s.id)}" ${c.plannedSub === s.id ? 'checked' : ''}><b>${esc(s.name)}</b> <small>${esc(s.src)}${s.ed !== ed ? ` (${s.ed})` : ''}</small>
        <details><summary>ver características</summary>${s.desc ? `<p class="hint">${esc(s.desc)}</p>` : ''}${[...s.feats].sort((x, y) => x.lvl - y.lvl).map((f) => `<p><b>Nível ${f.lvl}: ${esc(f.n)}.</b></p>${fmtText(f.t)}`).join('')}</details></label>`).join('')}</div>
      <div class="row"><button data-v="ok" class="primary">Escolher</button><span class="grow"></span><button data-x="1">Depois</button></div>`, 'wide');
    if (sr?.s) { const s = subs.find((x) => x.id === sr.s); c.sub = s.id; c.subName = s.name; notes.push(`subclasse ${s.name}`); }
  }
  if (def.asi.includes(c.lvl) || (ed === '2024' && def.epic === c.lvl)) {
    const ar = await cask(`<h3>AUMENTO DE ATRIBUTO OU TALENTO (nível ${c.lvl})</h3>
      <div class="row wrap">${fld('+2 EM (ou +1)', `<select name="a"><option value="">—</option>${AB.map((k) => `<option value="${k}">${R.ABN[k]} (${D.ab[k]})</option>`).join('')}</select>`)}${fld('+1 EM (opcional)', `<select name="b"><option value="">—</option>${AB.map((k) => `<option value="${k}">${R.ABN[k]}</option>`).join('')}</select>`)}</div>
      ${fld('OU UM TALENTO', `<select name="f"><option value="">—</option>${forEd(DD.feats, ed).sort((x, y) => x.name.localeCompare(y.name)).map((f) => `<option value="${esc(f.id + '|' + f.ed)}">${esc(f.name)}${f.pre ? ` (${esc(f.pre)})` : ''} — ${esc(f.src)}</option>`).join('')}</select>`)}
      <p class="hint">Talentos com magias, opção ou +1 de atributo perguntam as escolhas em seguida.</p>
      <div class="row"><button data-v="ok" class="primary">Aplicar</button><span class="grow"></span><button data-x="1">Depois</button></div>`);
    if (ar?.f) {
      const [id, e2] = ar.f.split('|');
      const f = DD.feats.find((x) => x.id === id && x.ed === e2);
      if (f) {
        const ch = await featChoices(f, ed, D);
        if (ch) {
          feats.push({ id: f.id, name: f.name, src: f.src, ed: f.ed, opt: ch.opt || undefined, ab: ch.ab || undefined, plus: ch.plusAb || undefined });
          if (ch.plusAb) abil[ch.plusAb] = Math.min(20, (+abil[ch.plusAb] || 10) + 1);
          for (const s of ch.spells) if (!spells.some((x) => x.id === s.id)) spells.push(s);
          notes.push(`talento ${f.name}${ch.opt ? ` (${ch.opt})` : ''}${ch.spells.length ? ` com ${ch.spells.map((s) => s.name).join(', ')}` : ''}`);
        }
      }
    } else if (ar?.a) {
      if (ar.b && ar.b !== ar.a) { abil[ar.a] = Math.min(20, +abil[ar.a] + 1); abil[ar.b] = Math.min(20, +abil[ar.b] + 1); notes.push(`${R.ABS[ar.a]} +1, ${R.ABS[ar.b]} +1`); }
      else { abil[ar.a] = Math.min(20, +abil[ar.a] + 2); notes.push(`${R.ABS[ar.a]} +2`); }
    }
  }
  const nd = { ...d, classes, abil, feats, spells, xp: Math.max(+d.xp || 0, R.XP_LEVELS[total] || 0) };
  const D2 = derive({ ...a, data: nd });
  nd.hp = { ...d.hp, cur: (+d.hp?.cur || 0) + (D2.hpMax - D.hpMax), max: D2.hpMax };
  send('actor.set', { id: a.id, path: 'data', value: nd });
  const newF = (DD.classText[ed]?.[c.cls] || []).filter((f) => f.lvl === c.lvl).map((f) => f.n).filter((n) => !/Subclass|Ability Score/.test(n));
  const subF = c.sub ? (DD.subclasses.find((s) => s.cls === c.cls && s.id === c.sub)?.feats || []).filter((f) => f.lvl === c.lvl).map((f) => f.n) : [];
  const unlocked = spells.filter((s) => s.minLvl === total + 1).map((s) => s.name);
  send('chat', { actor: a.name, img: a.img || '', text: `${a.name} sobe para o nível ${total + 1} (${R.CLASS_PT[c.cls]} ${c.lvl}). PV +${D2.hpMax - D.hpMax}${newF.length || subF.length ? `. Novas características: ${[...newF, ...subF].join(', ')}` : ''}${unlocked.length ? `. Magias liberadas: ${unlocked.join(', ')}` : ''}${notes.length ? `. ${notes.join('; ')}` : ''}.` });
  if (def.caster) toast('Adicione as magias novas na aba Magias (+ Adicionar magia)');
}

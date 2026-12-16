// D&D 5e — carrega o conteúdo: o SRD 5.2.1 (embutido, CC-BY-4.0) e o que foi extraído dos livros
// do anfitrião (data/dnd/books.json, servido por /api/dnd). Junta tudo em índices por edição e completa
// a mecânica que o texto dá (ataque, salvaguarda, dano, cura, escalonamento por círculo e por nível).
import { S } from './net.js';
import { nameIndex, subSpells, syncSubSpells } from './dnd-subspells.js';
import { SPELL_FIX, FEAT_SPELLS, FEAT_CHOICES, STRIX, speciesSpells, actKind } from './dnd-rules.js';

export const DD = { ready: false, spells: [], monsters: [], items: [], feats: [], species: [], backgrounds: [], subclasses: [], classText: {}, glossary: [], invocations: [], metamagic: [], sources: [], byId: {} };
let loading = null;

export const edition = () => (S.world?.ops?.edition === '2014' ? '2014' : '2024');
export const letters = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

async function getJSON(url) {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Carrega (uma vez) e devolve os dados. */
export function ensureData() {
  if (DD.ready) return Promise.resolve(DD);
  if (loading) return loading;
  loading = (async () => {
    const srd = await getJSON('/dnd/srd.json');
    const books = await getJSON('/api/dnd/books.json');
    const tag = (arr, ed, src) => (arr || []).map((x) => ({ ...x, ed: x.ed || ed, src: x.src || src }));
    const srdEd = '2024';
    DD.license = srd?.license || '';
    DD.sources = [{ id: 'srd', name: 'SRD 5.2.1', ed: '2024' }, ...(books?.sources || [])];
    for (const k of ['spells', 'monsters', 'items', 'feats', 'species', 'backgrounds', 'invocations', 'metamagic', 'glossary']) {
      const base = tag(srd?.[k], srdEd, 'SRD 5.2.1');
      // o mesmo conteúdo do SRD extraído de um livro (com OCR) fica com a versão limpa do SRD
      const have = new Set(base.map((x) => `${x.id}|${x.ed}`));
      DD[k] = [...base, ...tag(books?.[k], '2014', 'Livro').filter((x) => !have.has(`${x.id}|${x.ed}`))];
    }
    // características de classe: SRD (2024) + livros (2014/2024)
    DD.classText = { '2024': {}, '2014': {} };
    for (const [id, c] of Object.entries(srd?.classes || {})) {
      DD.classText['2024'][id] = c.feats.map((f) => ({ ...f, src: 'SRD 5.2.1' }));
      for (const s of c.subs) DD.subclasses.push({ ...s, cls: id, ed: '2024', src: 'SRD 5.2.1' });
    }
    for (const [ed, map] of Object.entries(books?.classText || {})) for (const [id, list] of Object.entries(map)) {
      const cur = (DD.classText[ed] ||= {})[id] ||= [];
      for (const f of list) if (!cur.some((x) => x.n === f.n && x.lvl === f.lvl)) cur.push(f);
    }
    for (const s of books?.subclasses || []) if (!DD.subclasses.some((x) => x.cls === s.cls && x.id === s.id && x.ed === s.ed)) DD.subclasses.push(s);
    for (const s of DD.spells) normSpell(s);
    // duplicatas do OCR ("B East Bond" × "Beast Bond"): fica a do SRD, senão a de nome mais limpo
    const best = new Map();
    for (const s of DD.spells) {
      const k = `${letters(s.name)}|${s.ed}`;
      const o = best.get(k);
      const score = (x) => (x.src === 'SRD 5.2.1' ? 100 : 0) - x.name.split(' ').filter((w) => w.length === 1).length * 5 - x.name.split(' ').length;
      if (!o || score(s) > score(o)) best.set(k, s);
    }
    DD.spells = DD.spells.filter((s) => best.get(`${letters(s.name)}|${s.ed}`) === s);
    DD.spellByName = new Map();
    for (const s of DD.spells) { const k = letters(s.name); if (!DD.spellByName.has(k) || s.ed === '2024') DD.spellByName.set(k, s); }
    for (const f of DD.feats) normFeat(f);
    // índice por id+edição
    for (const k of ['spells', 'monsters', 'items', 'feats', 'species', 'backgrounds']) {
      for (const x of DD[k]) (DD.byId[k] ||= {})[`${x.id}|${x.ed}`] = x;
    }
    DD.ready = true;
    return DD;
  })();
  return loading;
}

/**
 * Itens de uma lista para a edição pedida: os da edição + os da outra edição que não têm versão nesta
 * (conteúdo "legado"). Com strict=true, só os da edição.
 */
export function forEd(list, ed = edition(), strict = false) {
  const seen = new Set();
  const own = list.filter((x) => x.ed === ed);
  for (const x of own) seen.add(x.id);
  if (strict) return own;
  return [...own, ...list.filter((x) => x.ed !== ed && !seen.has(x.id))];
}
/** Busca por id respeitando a edição (cai para a outra se não houver). */
export function get(kind, id, ed = edition()) {
  const m = DD.byId[kind] || {};
  return m[`${id}|${ed}`] || m[`${id}|${ed === '2014' ? '2024' : '2014'}`] || null;
}
export const spellsFor = (cls, ed = edition()) => forEd(DD.spells, ed).filter((s) => (s.cls || []).some((c) => c.toLowerCase() === cls));
export const subclassesFor = (cls, ed = edition()) => {
  const own = DD.subclasses.filter((s) => s.cls === cls && s.ed === ed);
  const legacy = DD.subclasses.filter((s) => s.cls === cls && s.ed !== ed && !own.some((o) => o.id === s.id));
  return [...own, ...legacy];
};
let subIx = null;
const subCache = new Map();
/** Magias sempre preparadas da subclasse de uma entrada de data.classes (ver dnd-subspells.js). */
export function subSpellsOf(c, ed = edition()) {
  const k = `${c.cls}|${c.sub}|${ed}`;
  if (!DD.ready || !c.sub) return null;
  if (!subCache.has(k)) {
    const s = subclassesFor(c.cls, ed).find((x) => x.id === c.sub);
    subCache.set(k, s ? subSpells(s, subIx ||= nameIndex(DD.spells)) : null);
  }
  return subCache.get(k);
}
/** { spells, subGot } com as magias de subclasse em dia, ou null. */
export const subSpellSync = (d, ed = d.ed || '2024') => (DD.ready ? syncSubSpells(d, (c) => subSpellsOf(c, ed), (id) => get('spells', id, ed)) : null);
/** Magia pelo nome (como aparece nos textos: "the Misty Step spell", "detect magic"). */
export function spellByName(name, ed = edition()) {
  const k = letters(name);
  const all = DD.spells.filter((s) => letters(s.name) === k);
  return all.find((s) => s.ed === ed) || all[0] || null;
}
/** Talento pelo nome, como aparece nos antecedentes ("Magic Initiate (Cleric)") → { feat, opt }. */
export function featByName(name, ed = edition()) {
  const raw = String(name || '');
  const opt = (raw.match(/\(([^)]+)\)/) || [])[1] || '';
  const base = letters(raw.replace(/\(.*?\)/g, ''));
  if (!base) return null;
  let c = DD.feats.filter((f) => letters(f.name) === base);
  if (!c.length) c = DD.feats.filter((f) => letters(f.name).length > 3 && base.startsWith(letters(f.name)));
  const f = c.find((x) => x.ed === ed) || c[0];
  return f ? { feat: f, opt } : null;
}

// ================================================================ mecânica das magias
const ABK = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
const DT = 'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder';
/** Valor por edição ({ '2014': x, '2024': y }) ou o próprio valor. */
export const byEd = (v, ed) => (v && typeof v === 'object' && !Array.isArray(v) && ('2014' in v || '2024' in v) ? v[ed] : v);

/** Dano de um acerto só. O texto costuma citar outro dano que não soma com o primeiro:
 *  a alternativa ("3d8 radiante … ou 3d8 necrótico", vira escolha de tipo) e o dano de outro momento
 *  (início/fim de turno, segundo alvo: "Witch Bolt", "Searing Smite", "Hunger of Hadar"), que sai.
 *  Danos da mesma frase ("4d6 fogo e 4d6 radiante") continuam juntos. */
function oneHit(s, main) {
  const dmg = s.dmg;
  const reEsc = (x) => x.replace(/[+]/g, '\\+');
  const pos = (p) => main.search(new RegExp(`${reEsc(p.d)}\\s+${p.t} damage`, 'i'));
  const first = dmg[0];
  const p0 = pos(first);
  const keep = [first], alt = [];
  for (const p of dmg.slice(1)) {
    if (p.d === first.d && p.t === first.t) continue;
    const i = pos(p);
    if (p0 >= 0 && i < 0) continue; // não aparece no texto desta magia (sobra do extrator)
    if (p0 < 0 || i <= p0) { keep.push(p); continue; }
    // dano que vem depois ("… e 2d4 de ácido no fim do próximo turno dele")
    if (/^.{0,60}\b(?:end|start) of (?:its|your|each of its|the target's|their|that creature's) (?:next )?turn/i.test(main.slice(i))) continue;
    const between = main.slice(p0 + first.d.length, i);
    if (p.d === first.d && /\bor\b/i.test(between) && !/[.!?]\s/.test(between)) { alt.push(p.t); continue; }
    if (/[.!?]\s/.test(between)) continue;
    keep.push(p);
  }
  if (alt.length && !s.choose) s.choose = [first.t, ...alt];
  return keep;
}

function normSpell(s) {
  if (s._n) return s;
  s._n = 1;
  const flat = (x) => String(x || '').replace(/-\n(?=[a-z])/g, '').replace(/\s+/g, ' ');
  const txt = flat(s.text), hig = flat(s.higher);
  const cut = txt.search(/At Hi\S{1,3}her Levels\.?|Using a Higher-Level Spell Slot\.?|Cantrip Upgrade\.?/i);
  const main = cut > 0 ? txt.slice(0, cut) : txt;
  const hi = `${hig} ${cut > 0 ? txt.slice(cut) : ''}`;
  s.act = actKind(s.time);
  // campos que o extrator às vezes cola ("Touch Component: V, S Duration: …", "Instantaneous You invoke…")
  if (s.range) s.range = String(s.range).replace(/\s+Components?\s*:.*$/i, '').replace(/\s+Duration\s*:.*$/i, '').trim();
  if (s.dur) {
    const d0 = String(s.dur).replace(/\s+/g, ' ').trim();
    const m = d0.match(/^(Concentration[,.]?\s*)?(up to \d+ (?:round|minute|hour|day)s?|Instantaneous|Until dispelled(?: or triggered)?|\d+ (?:round|minute|hour|day)s?|Special|Permanent)/i);
    if (m) { if (m[1]) s.conc = true; s.dur = m[2][0].toUpperCase() + m[2].slice(1); } else if (d0.length > 40) s.dur = d0.slice(0, 40) + '…';
  }
  if (s.time && s.time.length > 120) s.time = s.time.slice(0, 120) + '…';
  if (!s.atk) { const m = main.match(/\b(melee|ranged) spell attack/i); if (m) s.atk = m[1].toLowerCase(); }
  if (!s.save) { const m = main.match(/\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i); if (m) s.save = ABK[m[1].toLowerCase()]; }
  if (s.save && s.half == null && /half as much damage|half (?:the |that )?damage|half as much on a success|only half|half damage on a success/i.test(main)) s.half = true;
  if (s.dmg?.length > 1) s.dmg = oneHit(s, main);
  if (!s.dmg?.length) {
    const parts = [];
    for (const m of main.matchAll(new RegExp(`(\\d+d\\d+(?:\\s*\\+\\s*\\d+)?)\\s+(${DT}) damage`, 'gi'))) {
      const p = { d: m[1].replace(/\s/g, ''), t: m[2].toLowerCase() };
      if (!parts.some((x) => x.d === p.d && x.t === p.t)) parts.push(p);
      if (parts.length >= 2) break;
    }
    if (parts.length) { s.dmg = parts; s.dmg = oneHit(s, main); }
  }
  if (!s.heal) { const m = main.match(/regains? (?:a number of )?hit points equal to (\d+d\d+|\d+)(\s*\+\s*your spellcasting ability modifier)?/i); if (m) s.heal = { d: m[1], mod: !!m[2] }; }
  if (!s.temp) { const m = main.match(/(?:gains?|have) (\d+d\d+\s*\+\s*\d+|\d+d\d+|\d+) temporary hit points/i); if (m) s.temp = m[1].replace(/\s/g, ''); }
  if (s.lvl > 0) {
    if (!s.up) {
      const up = (t) => t.match(/increases? by (\d+d\d+) for (each|every two) (?:spell )?slot levels?/i) || t.match(/(\d+d\d+) for (each|every two) (?:spell )?slot levels? above/i);
      const m = up(hi) || up(txt);
      if (m) { s.up = m[1]; if (/every two/i.test(m[2])) s.upEvery = 2; }
    }
    if (!s.tempUp) { const m = `${hi} ${txt}`.match(/(\d+) additional temporary hit points for each/i); if (m) s.tempUp = +m[1]; }
  } else if (!s.scale && s.dmg?.length) {
    const m = `${txt} ${hig}`.match(/damage increases by (\d+d\d+) when you reach (?:5th level|level 5)/i);
    if (m) s.scale = m[1];
    else if (/increases by one die when you reach|(?:5th|level 5)[^.]{0,40}\(2d\d+/i.test(`${txt} ${hig}`)) s.scale = `1d${s.dmg[0].d.split('d')[1]}`;
  }
  // correções conhecidas
  const fx = SPELL_FIX[s.id];
  if (fx) for (const [k, v] of Object.entries(fx)) { const val = byEd(v, s.ed); if (val !== undefined) s[k] = val; }
  if (s.rider && typeof s.rider.t === 'object') s.rider = { ...s.rider, t: s.rider.t[s.ed] || 'force' };
  if (s.atk === null) delete s.atk;
  if (s.save === null) delete s.save;
  return s;
}

// ================================================================ talentos
/** Completa o talento: atributos do +1 (plus), magias que dá (spells) e escolhas (choice). */
function normFeat(f) {
  if (f._n) return f;
  f._n = 1;
  const t = String(f.text || '').replace(/\s+/g, ' ');
  // "Increase your Intelligence, Wisdom, or Charisma score by 1" (o OCR troca 1 por l/I)
  const m = t.match(/Increase (?:your|one|the chosen|one of your)\b([\s\S]{0,90}?)\bscores? by (?:1|l|I)\b/i);
  if (m) {
    const ab = [...m[1].matchAll(/Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma/gi)].map((x) => ABK[x[0].toLowerCase()]);
    f.plus = ab.length ? [...new Set(ab)] : ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  } else if (/Increase the chosen ability score by 1|ability score of your choice by 1/i.test(t)) f.plus = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  if (f.id === 'resilient') { f.plus = ['str', 'dex', 'con', 'int', 'wis', 'cha']; f.saveProf = true; }
  const fs = FEAT_SPELLS[f.id];
  f.spells = fs ? fs[f.ed] || fs.all || null : parseFeatSpells(t);
  if (FEAT_CHOICES[f.id]) f.choice = FEAT_CHOICES[f.id];
  return f;
}
const NUM = { one: 1, two: 2, three: 3, four: 4, a: 1 };
/** Leitura genérica das magias de um talento (Mark of Healing, Aberrant Dragonmark, talentos de cenário…). */
function parseFeatSpells(t) {
  if (!/cantrip|spell/i.test(t) || !/\b(learn|know|always have|prepared)\b/i.test(t)) return null;
  const spec = { picks: [], fixedNames: [] };
  if (/Intelligence, Wisdom, or Charisma is your spellcasting ability|spellcasting ability is the ability increased/i.test(t)) spec.abPick = ['int', 'wis', 'cha'];
  else { const m = t.match(/(Intelligence|Wisdom|Charisma) is your spellcasting ability/i); if (m) spec.ab = ABK[m[1].toLowerCase()]; }
  const cm = t.match(/(?:learn|know) (one|two|three|a) cantrips? of your choice from the (\w+) spell list/i);
  let cls = cm ? cm[2].toLowerCase() : '';
  if (cm) spec.picks.push({ n: NUM[cm[1].toLowerCase()] || 1, lvl: 0, classes: [cls] });
  const lm = t.match(/(?:choose|learn) (?:a|one) (?:level 1|1st-level) spell (?:of your choice )?from (?:the (\w+)|that|the same) spell list/i);
  if (lm) {
    const c2 = (lm[1] || cls || '').toLowerCase();
    spec.picks.push({ n: 1, lvl: 1, classes: c2 ? [c2] : undefined, any: !c2, free: /once without (?:expending )?a spell slot|without expending a spell slot/i.test(t) ? 1 : 0 });
  }
  // magias nomeadas: "You learn the X spell", "always have the X spell prepared", "You know the X cantrip"
  for (const x of t.matchAll(/\b(?:learn|know|always have)(?: the)? ([A-Za-z'’ -]{3,40}?) (?:spell|cantrip)s?\b/gi)) {
    const nm = x[1].replace(/^(?:the|a|an)\s+/i, '').trim();
    if (!/^(one|two|three|a|level|that|this|your|these|those|each|any|following)\b/i.test(nm)) spec.fixedNames.push(nm);
  }
  if (!spec.picks.length && !spec.fixedNames.length) return null;
  spec.freeFixed = /once without (?:expending )?a spell slot|without expending a spell slot/i.test(t) ? 1 : 0;
  return spec;
}
/** Magias fixas do talento como [id, círculo, grátis, nível] (resolve os nomes lidos do texto). */
export function featFixed(spec, ed = edition()) {
  if (!spec) return [];
  const out = [...(spec.fixed || [])];
  for (const nm of spec.fixedNames || []) { const s = spellByName(nm, ed); if (s && !out.some((x) => x[0] === s.id)) out.push([s.id, s.lvl, s.lvl ? spec.freeFixed || 0 : 0]); }
  return out;
}
// atributo de conjuração de cada classe (Iniciado em Magia de 2014 usa o da lista escolhida)
export const CLASS_AB = { bard: 'cha', sorcerer: 'cha', warlock: 'cha', paladin: 'cha', cleric: 'wis', druid: 'wis', ranger: 'wis', wizard: 'int', artificer: 'int' };
/** Quantas magias uma escolha de talento pede ('pb' = bônus de proficiência). */
export const pickN = (p, pb = 2) => (p.n === 'pb' ? pb : +p.n || 1);
/** Magias que podem ser escolhidas numa escolha de talento (lista da classe, escola, ritual, faculdade de Strixhaven). */
export function featPickCands(spec, pick, ch = {}, ed = edition()) {
  if (spec.college) {
    const c = STRIX[ch.college];
    if (!c) return [];
    return (pick.lvl === 0 ? c.c : c.l1).map((id) => get('spells', id, ed)).filter(Boolean);
  }
  let L = forEd(DD.spells, ed).filter((s) => s.lvl === pick.lvl);
  if (!pick.any) {
    const cl = pick.classes || (ch.cls ? [ch.cls] : spec.classes || []);
    if (cl.length) L = L.filter((s) => (s.cls || []).some((c) => cl.includes(c.toLowerCase())));
  }
  if (pick.schools) L = L.filter((s) => pick.schools.includes(s.school));
  if (pick.ritual) L = L.filter((s) => s.ritual);
  if (pick.atk) L = L.filter((s) => s.atk);
  return L.sort((a, b) => a.name.localeCompare(b.name));
}
/** Atributo de conjuração das magias de um talento, dada a escolha. */
export function featAb(spec, ch = {}) {
  if (!spec) return null;
  if (spec.ab) return spec.ab;
  if (spec.abByClass) return CLASS_AB[ch.cls] || 'int';
  return ch.ab || spec.abPick?.[0] || 'cha';
}
/** Entradas de data.spells que um talento dá. ch = { cls, ab, college, picks: { [índice]: [ids] } }. */
export function featSpellEntries(f, ch = {}, ed = edition()) {
  const spec = f?.spells;
  if (!spec) return [];
  const ab = featAb(spec, ch);
  const out = [];
  for (const [id, circ, free, minLvl] of featFixed(spec, ed)) {
    const s = get('spells', id, ed);
    if (!s || out.some((x) => x.id === s.id)) continue;
    out.push({ id: s.id, name: s.name, lvl: s.lvl, ed: s.ed, src: f.name, ab, always: true, free: s.lvl && free && free !== 'will' ? free : 0, will: free === 'will', castLvl: circ > s.lvl ? circ : undefined, minLvl: minLvl || undefined });
  }
  (spec.picks || []).forEach((p, k) => {
    for (const id of ch.picks?.[k] || []) {
      const s = get('spells', id, ed);
      if (s && !out.some((x) => x.id === s.id)) out.push({ id: s.id, name: s.name, lvl: s.lvl, ed: s.ed, src: f.name, ab, always: true, free: s.lvl && p.free ? p.free : 0, only: !!p.only });
    }
  });
  return out;
}
/** Entradas de data.spells que a espécie/linhagem dá (as de nível 3 e 5 ficam marcadas com minLvl). */
export function speciesSpellEntries(ed, spId, opt, ab, srcName, pick = []) {
  const ss = speciesSpells(ed, spId, opt);
  if (!ss) return [];
  const a = ss.ab || ab || 'cha';
  const out = [];
  for (const [id, minLvl, free, castLvl] of ss.list || []) {
    const s = get('spells', id, ed);
    if (s) out.push({ id: s.id, name: s.name, lvl: s.lvl, ed: s.ed, src: srcName, ab: a, always: true, free: s.lvl ? free || 0 : 0, castLvl: castLvl || undefined, minLvl: minLvl > 1 ? minLvl : undefined });
  }
  for (const id of pick) { const s = get('spells', id, ed); if (s && !out.some((x) => x.id === s.id)) out.push({ id: s.id, name: s.name, lvl: s.lvl, ed: s.ed, src: srcName, ab: a, always: true }); }
  return out;
}

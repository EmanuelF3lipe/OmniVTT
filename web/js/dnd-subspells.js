// D&D 5e — magias que a subclasse deixa sempre preparadas (domínio, juramento, círculo…). Módulo puro, testado em
// tests/web/dnd-subspells.test.mjs. As listas são lidas do texto das características (SRD e livros do anfitrião); o nível de
// classe vem do círculo da magia, porque as tabelas dos livros costumam perder a coluna de nível no OCR.
import { classDef } from './dnd-rules.js';

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s*\/\s*/g, '/');
const HALF = { paladin: 1, ranger: 1, artificer: 1 };
/** Nível de classe em que o círculo fica disponível (conjurador completo: 1,3,5,7,9; meio: 1,5,9,13,17). */
export const classLvlFor = (cls, circle) => (circle < 2 ? 1 : HALF[cls] ? circle * 4 - 3 : circle * 2 - 1);

/** Índice de nomes: {re, by}. spells = [{id, name, lvl}]. */
export function nameIndex(spells) {
  const by = new Map();
  for (const s of spells) if (!by.has(norm(s.name))) by.set(norm(s.name), s);
  const names = [...by.keys()].filter((n) => n.length > 2).sort((a, b) => b.length - a.length);
  return { ids: new Map(spells.map((s) => [s.id, s])), re: new RegExp(`(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![a-z])`, 'y'), by };
}
/** Nomes de magia em sequência a partir do começo do texto; para quando aparece texto corrido. */
function readNames(t, ix) {
  const out = [];
  let i = 0;
  while (i < t.length) {
    ix.re.lastIndex = i;
    const m = ix.re.exec(t);
    if (m) { out.push(ix.by.get(m[0])); i += m[0].length; continue; }
    const skip = /^(?:[\s,;.|*†—–-]+|\d+(?:st|nd|rd|th)?\b|level\b|spells?\b|(?:prepared|circle|domain|oath)\s+spells?\b)/.exec(t.slice(i));
    if (!skip) break;
    i += skip[0].length;
  }
  return out;
}
const LANDS = { arid: 'Árido', polar: 'Polar', temperate: 'Temperado', tropical: 'Tropical', arctic: 'Ártico', coast: 'Costa', desert: 'Deserto', forest: 'Floresta', grassland: 'Pradaria', mountain: 'Montanha', swamp: 'Pântano', underdark: 'Subterrâneo' };
export const landName = (k) => LANDS[k] || k;

/** Magias da subclasse: { list: [{id, lvl (nível de classe)}], lands: { arid: [...] } | null }. Uma lista pronta (sub.spells ou
 *  sub.lands, ids) vale mais que o texto. Bruxo de 2014: a lista do patrono só amplia as opções, então nada fica preparado. */
export function subSpells(sub, ix) {
  const first = classDef(sub.cls, sub.ed)?.subLvl || 3;
  const entry = (s) => ({ id: s.id, lvl: Math.max(first, classLvlFor(sub.cls, s.lvl)) });
  const uniq = (L) => [...new Map(L.filter((s) => s.lvl <= 5).map((s) => [s.id, entry(s)])).values()];
  const list = [], lands = {};
  if ((sub.cls === 'warlock' && sub.ed === '2014') || /^level-\d/.test(sub.id)) return { list, lands: null }; // level-N… = várias subclasses coladas na importação
  const ready = (L) => uniq(L.map((id) => ix.ids.get(id)).filter(Boolean));
  if (sub.spells || sub.lands) return { list: ready(sub.spells || []), lands: sub.lands ? Object.fromEntries(Object.entries(sub.lands).map(([k, L]) => [k, ready(L)])) : null };
  for (const f of sub.feats || []) {
    const t = norm(f.t);
    if (!/spell/.test(t)) continue;
    for (const m of t.matchAll(/(?:(?:cleric|paladin|druid|ranger|sorcerer|warlock|artificer)\s+level|spell\s+level)\b/g)) {
      const got = readNames(t.slice(m.index + m[0].length), ix);
      if (got.length < 2) continue;
      const land = /(arid|polar|temperate|tropical|arctic|coast|desert|forest|grassland|mountain|swamp|underdark)(?:\s+land)?\s*$/.exec(t.slice(0, m.index));
      if (land) lands[land[1]] = uniq(got); else list.push(...got);
    }
  }
  return { list: uniq(list), lands: Object.keys(lands).length ? lands : null };
}

/** Põe na ficha as magias de subclasse que faltam (sempre preparadas) e tira as de subclasse/terreno que não valem mais.
 *  of(classe) = subSpells da subclasse; get(id) = magia. Devolve { spells, subGot } ou null se nada muda.
 *  data.subGot guarda o que já foi dado: o que o jogador remover não volta. */
export function syncSubSpells(d, of, get) {
  const want = [];
  for (const c of d.classes || []) {
    const s = c.sub && of(c);
    if (!s) continue;
    const key = `${c.cls}:${c.sub}${s.lands && c.land ? ':' + c.land : ''}`;
    for (const x of [...s.list, ...(s.lands?.[c.land] || [])]) if (+c.lvl >= x.lvl) want.push({ id: x.id, c, key, k: `${key}:${x.id}` });
  }
  const got = new Set(d.subGot || []), keys = new Set(want.map((w) => w.k));
  const spells = (d.spells || []).filter((e) => !e.sub || keys.has(`${e.sub}:${e.id}`));
  for (const w of want) {
    if (got.has(w.k)) continue;
    const i = spells.findIndex((e) => e.id === w.id), sp = get(w.id);
    if (!sp || spells[i]?.always) continue;
    const e = { ...(spells[i] || { id: sp.id, name: sp.name, lvl: sp.lvl, ed: sp.ed }), cls: w.c.cls, src: w.c.subName || w.c.sub, always: true, sub: w.key };
    if (i < 0) spells.push(e); else spells[i] = e;
  }
  const subGot = [...keys];
  if (JSON.stringify(spells) === JSON.stringify(d.spells || []) && JSON.stringify(subGot) === JSON.stringify(d.subGot || [])) return null;
  return { spells, subGot };
}

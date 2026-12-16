// D&D 5e — peças puras da ficha (sem DOM nem rede): modo escuro/claro, barra de XP, linha da classe,
// favoritos e ícone de item. Testadas em tests/web/dnd-sheet-parts.test.mjs.

const MODE_KEY = 'lvtt.dnd.sheetMode';

/** Modo da ficha escolhido neste navegador: 'dark' (padrão) ou 'light'. */
export function getSheetMode(store = globalThis.localStorage) {
  let v = null;
  try { v = store?.getItem(MODE_KEY); } catch { /* armazenamento indisponível */ }
  return v === 'light' ? 'light' : 'dark';
}
export function setSheetMode(mode, store = globalThis.localStorage) {
  try { store?.setItem(MODE_KEY, mode === 'light' ? 'light' : 'dark'); } catch { /* idem */ }
}

/** Progresso de XP no nível atual. table = R.XP_LEVELS (table[lvl] = XP do próximo nível). */
export function xpProgress(xp, lvl, table) {
  const next = table[lvl] ?? null;
  if (next == null) return { pct: 100, next: null };
  const prev = table[lvl - 1] || 0;
  const x = Number.isFinite(+xp) ? +xp : 0;
  return { pct: Math.round(Math.max(0, Math.min(100, ((x - prev) / (next - prev)) * 100))), next };
}

/** "Guerreiro 7 · Cavaleiro Arcano"; multiclasse "Guerreiro 5 / Mago 2"; nenhuma = "sem classe". */
export function classLine(classes, ptName) {
  const L = (classes || []).filter((c) => c?.cls);
  if (!L.length) return 'sem classe';
  if (L.length === 1) return `${ptName(L[0].cls)} ${L[0].lvl}${L[0].subName ? ` · ${L[0].subName}` : ''}`;
  return L.map((c) => `${ptName(c.cls)} ${c.lvl}`).join(' / ');
}

/** Põe ou tira um favorito; cheio (max) recusa um novo. */
export function toggleFav(list, key, max = 8, live = () => true) {
  const cur = list || [];
  if (cur.includes(key)) return { list: cur.filter((k) => k !== key), full: false };
  if (cur.filter(live).length >= max) return { list: cur, full: true };
  return { list: [...cur, key], full: false };
}

// live(chave): a chave ainda aponta para algo da ficha (as que sumiram não contam no limite).
/** Chaves "<tipo>:<id>" → itens existentes, na mesma ordem; o que sumiu é descartado. */
export function resolveFavs(keys, pools) {
  const out = [];
  for (const key of keys || []) {
    const i = String(key).indexOf(':');
    if (i < 0) continue;
    const kind = key.slice(0, i), id = key.slice(i + 1);
    const ref = pools[kind]?.get(id);
    if (ref !== undefined) out.push({ key, kind, ref });
  }
  return out;
}

/** Sugestão sem favoritos: o primeiro ataque de arma e os recursos de poucos usos (até 8). */
export function suggestFavs(attacks, res) {
  const out = [];
  const atk = (attacks || []).find((a) => !a.save);
  if (atk) out.push(`atk:${atk.id}`);
  for (const r of res || []) if (r.max <= 20) out.push(`res:${r.id}`);
  return out.slice(0, 8);
}

/** Chave do ícone (dnd-icons.js) para um item do inventário. */
export function itemIconKey(it) {
  if (it.type === 'armor') return 'armor';
  if (it.type === 'weapon') return /bow|crossbow|sling|dart|blowgun|net/.test(it.base || '') || it.range ? 'bow' : 'sword';
  if (it.heal || it.consumable || it.type === 'consumable') return 'potion';
  if (it.type === 'tool') return 'tool';
  if (it.magic || it.type === 'magic') return 'ring';
  return 'bag';
}

/** Separa as magias da ficha por origem: um grimório por classe conjuradora e, no fim, talentos/espécie.
 *  slots/pact = de qual grimório são os espaços; shared = espaços comuns divididos entre classes (cartão próprio).
 *  invos = nomes das invocações do personagem (as magias delas são do bruxo). */
export function spellBooks(casting, classes, rows, D, invos = []) {
  const normal = casting.filter((c) => c.cls !== 'warlock');
  const hasSlots = (D.slots || []).some((n) => n > 0);
  const books = casting.map((c) => ({ cls: c.cls, c, rows: [], slots: hasSlots && normal.length === 1 && normal[0] === c, pact: c.cls === 'warlock' && !!D.pact }));
  const other = { cls: '', c: null, rows: [], slots: false, pact: false };
  const of = (cls) => books.find((b) => b.cls === cls);
  for (const r of rows) {
    const { cls, src, always, free, will } = r.e;
    const sub = src && classes.find((c) => c.subName && c.subName === src);
    const b = (cls && of(cls)) || (sub && of(sub.cls)) || (src && invos.includes(src) && of('warlock')) || (!always && !free && !will && books[0]) || other;
    b.rows.push(r);
  }
  return { books: other.rows.length ? [...books, other] : books, shared: hasSlots && normal.length !== 1 };
}

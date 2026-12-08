// Revisão dos textos de data/dnd/books.json: divide os textos em pedaços para revisar (data/dnd/revisao/chunk-NNN.json).
// Cada item = { k: "colecao:índice", p: caminho do campo, t: texto }. Nada disso vai para o git (data/).
const fs = require('fs'), path = require('path');
const DATA = path.resolve(__dirname, '../../data/dnd');
const OUT = path.join(DATA, 'revisao');
const MAX = +(process.argv[2] || 60000);
const b = JSON.parse(fs.readFileSync(path.join(DATA, 'books.json'), 'utf8'));
const SKIP = new Set(['id', 'src', 'ed', 'cls', 'school', 'cat', 'rarity', 'cr', 'size', 'type']);
const leaves = (o, p, out) => {
  if (typeof o === 'string') { if (/[A-Za-z]{2}/.test(o)) out.push([p, o]); return; }
  if (Array.isArray(o)) o.forEach((v, i) => leaves(v, `${p}[${i}]`, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!SKIP.has(k)) leaves(v, p ? `${p}.${k}` : k, out);
};
const units = [];
for (const col of ['spells', 'monsters', 'items', 'feats', 'species', 'backgrounds', 'subclasses']) {
  b[col].forEach((e, i) => { const out = []; leaves(e, '', out); units.push({ src: e.src || '', col, i, name: e.name, items: out.map(([p, t]) => ({ k: `${col}:${i}`, p, t })) }); });
}
for (const ed of Object.keys(b.classText)) for (const c of Object.keys(b.classText[ed])) {
  const out = []; leaves(b.classText[ed][c], '', out);
  units.push({ src: `classText ${ed}`, col: 'classText', i: `${ed}.${c}`, name: c, items: out.map(([p, t]) => ({ k: `classText:${ed}.${c}`, p, t })) });
}
units.sort((a, b) => (a.src < b.src ? -1 : a.src > b.src ? 1 : 0));
for (const f of fs.readdirSync(OUT)) if (/^chunk-\d+\.json$/.test(f)) fs.unlinkSync(path.join(OUT, f));
let cur = [], size = 0, n = 0;
const flush = () => { if (!cur.length) return; fs.writeFileSync(path.join(OUT, `chunk-${String(n).padStart(3, '0')}.json`), JSON.stringify(cur, null, 1)); n++; cur = []; size = 0; };
for (const u of units) {
  const s = u.items.reduce((a, x) => a + x.t.length, 0);
  if (size && size + s > MAX) flush();
  cur.push({ src: u.src, name: u.name, items: u.items }); size += s;
}
flush();
console.log(`${units.length} entradas em ${n} pedaços`);

// linhas longas quebradas em ~1400 caracteres num espaço; a continuação começa com "↪ " (o espaço da quebra some)
const wrap = (t) => t.split('\n').map((l) => {
  const o = [];
  while (l.length > 1500) { let c = l.lastIndexOf(' ', 1400); if (c < 200) c = 1400; o.push(l.slice(0, c)); l = l.slice(c).replace(/^ /, ''); }
  o.push(l);
  return o.join('\n↪ ');
}).join('\n');
// versão em texto de cada pedaço (mais fácil de ler): "@@ chave campo" e o texto do campo embaixo
for (const f of fs.readdirSync(OUT)) {
  const m = f.match(/^chunk-(\d+)\.json$/); if (!m) continue;
  const ch = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
  const txt = ch.map((u) => `######## ${u.name} — ${u.src}\n` + u.items.map((x) => `@@ ${x.k} ${x.p}\n${wrap(x.t)}`).join('\n')).join('\n\n');
  fs.writeFileSync(path.join(OUT, `chunk-${m[1]}.txt`), txt + '\n');
}

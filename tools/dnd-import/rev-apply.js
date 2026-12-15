// Revisão dos textos: aplica as correções (data/dnd/revisao/fix-*.json) sobre books.antes-revisao.json e grava books.json.
// Sempre parte do original guardado, então rodar de novo dá o mesmo resultado.
// fix-*.json = { fixes: [{ k, p, find, replace, all? }], broken: [{ k, p, why }] }
//   k = "spells:12" ou "classText:2014.barbarian"; p = caminho do campo ("text", "traits[3].t", "[0].text").
// --dry: só o relatório. Relatório em data/dnd/revisao/apply-report.json.
const fs = require('fs'), path = require('path');
const DATA = path.resolve(__dirname, '../../data/dnd');
const REV = path.join(DATA, 'revisao');
const DRY = process.argv.includes('--dry');
const b = JSON.parse(fs.readFileSync(path.join(DATA, 'books.antes-revisao.json'), 'utf8'));

const toks = (p) => {
  const out = [];
  let s = p;
  while (s.length) {
    let m = s.match(/^\[(\d+)\]/);
    if (m) { out.push(+m[1]); s = s.slice(m[0].length); continue; }
    m = s.match(/^\.?([^.[]*)/);
    out.push(m[1]); s = s.slice(m[0].length);
    if (!m[0].length) break;
  }
  return out;
};
const entry = (k) => {
  const [col, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
  if (col === 'classText') { const [ed, c] = id.split('.'); return b.classText[ed]?.[c]; }
  return b[col]?.[+id];
};
/** [objeto pai, chave] do campo, ou null. */
const field = (k, p) => {
  let o = entry(k);
  const t = toks(p);
  if (!o || !t.length) return null;
  for (const x of t.slice(0, -1)) { o = o?.[x]; if (o == null) return null; }
  return typeof o[t.at(-1)] === 'string' ? [o, t.at(-1)] : null;
};

const rep = { files: 0, ok: 0, dropped: 0, missing: [], notFound: [], ambiguous: [], broken: [] };
const drops = [];
const touched = new Set(); // [objeto, chave] dos campos corrigidos, para limpar os espaços que as remoções deixam
const files = fs.readdirSync(REV).filter((f) => /^fix-\d+\.json$/.test(f)).sort();
for (const f of files) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(REV, f), 'utf8')); } catch (e) { rep.missing.push(`${f}: JSON inválido (${e.message})`); continue; }
  rep.files++;
  for (const x of j.fixes || []) {
    const fl = field(x.k, x.p);
    if (!fl) { rep.missing.push({ f, ...x }); continue; }
    const [o, key] = fl, cur = o[key];
    if (typeof x.find !== 'string' || !x.find.length || typeof x.replace !== 'string') { rep.notFound.push({ f, ...x, why: 'find/replace inválido' }); continue; }
    const n = cur.split(x.find).length - 1;
    if (!n) { rep.notFound.push({ f, ...x }); continue; }
    if (n > 1 && !x.all) { rep.ambiguous.push({ f, ...x, n }); continue; }
    o[key] = x.all ? cur.split(x.find).join(x.replace) : cur.replace(x.find, () => x.replace);
    touched.add(fl);
    rep.ok++;
  }
  for (const x of j.broken || []) rep.broken.push({ f, ...x, name: entry(x.k)?.name });
  for (const x of j.drop || []) drops.push({ f, ...x });
}
// espaços: duplos viram um, nada no fim/começo de linha, no máximo uma linha em branco seguida, nada nas pontas do campo
for (const [o, key] of touched) {
  o[key] = o[key].replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
// itens inteiros que não pertencem à entrada: apagados no fim, do maior índice para o menor em cada lista
const dropIdx = (x) => { const t = toks(x.p); return typeof t.at(-1) === 'number' ? t.at(-1) : -1; };
drops.sort((a, b) => dropIdx(b) - dropIdx(a)); // índices maiores primeiro: apagar um não muda o dos outros
const seenDrop = new Set();
for (const x of drops) {
  const t = toks(x.p), idx = t.at(-1), key = `${x.k}|${x.p}`;
  let o = entry(x.k);
  for (const y of t.slice(0, -1)) o = o?.[y];
  if (seenDrop.has(key)) continue;
  if (!Array.isArray(o) || typeof idx !== 'number' || idx >= o.length) { rep.missing.push({ ...x, why: 'drop inválido' }); continue; }
  seenDrop.add(key);
  o.splice(idx, 1);
  rep.dropped++;
}
fs.writeFileSync(path.join(REV, 'apply-report.json'), JSON.stringify(rep, null, 1));
console.log(`${rep.files} arquivos · ${rep.ok} correções aplicadas · ${rep.dropped} itens apagados · ${rep.notFound.length} não achadas · ${rep.ambiguous.length} ambíguas · ${rep.missing.length} campos inexistentes · ${rep.broken.length} quebrados`);
if (!DRY) fs.writeFileSync(path.join(DATA, 'books.json'), JSON.stringify(b));

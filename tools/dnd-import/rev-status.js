// Revisão dos textos: confere cada pedaço (chunk-NNN.txt) contra a saída (fix-NNN.json).
// Lista pedaços sem saída, com JSON inválido ou com leitura incompleta (`seen`/`last` não batem).
const fs = require('fs'), path = require('path');
const REV = path.resolve(__dirname, '../../data/dnd/revisao');
const ok = [], todo = [], bad = [];
for (const f of fs.readdirSync(REV).filter((x) => /^chunk-\d+\.txt$/.test(x)).sort()) {
  const n = f.match(/\d+/)[0];
  const heads = fs.readFileSync(path.join(REV, f), 'utf8').split('\n').filter((l) => l.startsWith('@@ '));
  const last = heads.at(-1).slice(3).trim();
  const out = path.join(REV, `fix-${n}.json`);
  if (!fs.existsSync(out)) { todo.push(n); continue; }
  let j;
  try { j = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { bad.push(`${n} (JSON inválido)`); continue; }
  if (j.seen !== heads.length || String(j.last || '').trim() !== last) bad.push(`${n} (seen ${j.seen}/${heads.length}, last "${j.last}" ≠ "${last}")`);
  else ok.push(n);
}
console.log(`ok ${ok.length} · faltam ${todo.length} · ruins ${bad.length}`);
if (process.argv.includes('-v')) { console.log('faltam:', todo.join(' ')); console.log('ruins:\n ' + bad.join('\n ')); }

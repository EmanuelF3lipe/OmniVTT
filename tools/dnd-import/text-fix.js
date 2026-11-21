// Arruma os textos de data/dnd/books.json (OCR dos livros) para leitura no estilo do 5etools:
//   1. parágrafos: junta as quebras de linha do OCR e só separa onde o parágrafo acaba de verdade
//      (linha curta terminada em ponto, item de lista, título em caixa alta, "Nome." de entrada, "Rótulo:");
//   2. hifenização de fim de linha ("magi-\ncal" → "magical");
//   3. palavras com erro de OCR, conferidas contra o vocabulário do SRD (texto limpo, CC-BY):
//      letras trocadas por acentos ("Hiéher" → "Higher", "maéic" → "magic", "creatüre" → "creature"),
//      números ("IO-foot" → "10-foot"), apóstrofos ("canit" → "can't", "poweris" → "power's"),
//      maiúsculas no meio da frase ("pools Of darkness" → "pools of darkness") e espaços perdidos;
//   4. campos que são só lixo de tabela ("3rd\n+2") ficam vazios.
// Os textos já arrumados (com "\n\n") não são refeitos: rodar de novo não estraga nada.
// Uso: node tools/dnd-import/text-fix.js [data/dnd/books.json] [--dry]
const fs = require('fs');
const path = require('path');
const FILE = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(__dirname, '../../data/dnd/books.json');
const DRY = process.argv.includes('--dry');
const B = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const SRD = JSON.parse(fs.readFileSync(path.join(__dirname, '../../web/dnd/srd.json'), 'utf8'));
const KEYS = new Set(['t', 'text', 'desc', 'higher', 'equip']);

// ------------------------------------------------------------------ vocabulário
const VOC = new Map();
const addWords = (s, w = 1) => { for (const x of String(s).toLowerCase().match(/[a-z][a-z']*/g) || []) VOC.set(x, (VOC.get(x) || 0) + w); };
(function walk(o) { if (typeof o === 'string') addWords(o, 3); else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.values(o).forEach(walk); })(SRD);
// palavras frequentes dos próprios livros (nomes próprios, termos de cenário) também valem
const BOOKW = new Map();
(function walk(o) { if (typeof o === 'string') { for (const x of o.toLowerCase().match(/[a-z][a-z']*/g) || []) BOOKW.set(x, (BOOKW.get(x) || 0) + 1); } else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.values(o).forEach(walk); })(B);
for (const [w, n] of BOOKW) if (n >= 6) VOC.set(w, (VOC.get(w) || 0) + 1);
const known = (w) => VOC.has(w.toLowerCase());
// palavras do SRD (inglês limpo): uma palavra que existe ali nunca é "descolada"
const SRDW = new Set();
(function walk(o) { if (typeof o === 'string') { for (const x of o.toLowerCase().match(/[a-z][a-z']*/g) || []) SRDW.add(x); } else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.values(o).forEach(walk); })(SRD);
const FA = new Set(['of', 'the', 'or', 'and', 'your', 'you', 'if', 'each', 'half', 'its']);
const FB = new Set(['and', 'or', 'of', 'the', 'you', 'your', 'if', 'with', 'from', 'who', 'but', 'when', 'each', 'to']);
const JOINED_OK = new Set(['therein', 'thereby', 'theft', 'them', 'then', 'there', 'these', 'theory', 'theme', 'themself', 'oneself', 'itself', 'yourself', 'yourselves', 'orbit', 'order', 'origin', 'halfway', 'halfling', 'halflings', 'orcish', 'oran', 'anyone', 'anything', 'anytime', 'anywhere', 'whereas', 'whereby', 'into', 'onto', 'upon', 'within', 'without', 'withdraw', 'withstand', 'together', 'eachother', 'ifrit', 'orchard', 'ordain', 'ornate', 'ifs', 'successor', 'successors', 'seethe', 'seething']);
const NO_SWAP = new Set(['cheek', 'cheeks', 'clash', 'clashes', 'lip', 'lips', 'ail', 'ails', 'eon', 'eons', 'baton', 'batons', 'ae', 'horri', 'wisdo', 'conside', 'riot', 'riots', 'hite', 'candie', 'hond', 'lien', 'clay', 'rite', 'rites']);
const freq = (w) => VOC.get(w.toLowerCase()) || 0;
const keepCase = (orig, fix) => (orig === orig.toUpperCase() && orig.length > 1 ? fix.toUpperCase() : orig[0] === orig[0].toUpperCase() ? fix[0].toUpperCase() + fix.slice(1) : fix);
const NAMES = new Set(['faerûn', 'faerûnian', 'faerûnians', 'selûne', 'ancunín', 'ysgard']);

// ------------------------------------------------------------------ palavras
const DIA = { é: ['g', 'e'], É: ['G', 'E'], ü: ['u', 'i', 'it'], Ü: ['U', 'I'], ä: ['a', 'g'], Ä: ['A', 'G'], ö: ['o'], Ö: ['O'], è: ['e'], ê: ['e'], á: ['a'], í: ['i'], ó: ['o'], ú: ['u'], â: ['a'], ô: ['o'], û: ['u'], ë: ['e'], ï: ['i'] };
const stats = {};
const bump = (k) => (stats[k] = (stats[k] || 0) + 1);
function fixWord(w) {
  const lw = w.toLowerCase();
  if (w.length < 2) return w;
  // "lf" é "If" lido errado (o OCR repete tanto que parece palavra conhecida)
  if (w === 'lf') { bump('letra'); return 'If'; }
  // Faerün / FaerOn → Faerûn
  if (/^Faer[üuO]n/.test(w) || /^FAER[ÜU]N/.test(w)) { bump('nome'); return w.replace(/^(faer)[üuO](n)/i, (x, a, b) => `${a}${w === w.toUpperCase() ? 'Û' : 'û'}${b}`); }
  if (NAMES.has(lw) || known(lw)) return w;
  // letras trocadas por acentos: testa cada troca possível
  if (/[^\x00-\x7f]/.test(w)) {
    let cands = [''];
    for (const ch of w) { const opts = DIA[ch] || [ch]; cands = cands.flatMap((c) => opts.map((o) => c + o)).slice(0, 64); }
    const best = cands.filter((c) => known(c)).sort((a, b) => freq(b) - freq(a))[0];
    if (best) { bump('acento'); const r = keepCase(w, best); return /^[A-Z][a-z]*[A-Z][a-z]/.test(r) ? r[0] + r.slice(1).toLowerCase() : r; }
    return w;
  }
  // apóstrofo lido como letra: canit, don,t, poweris
  let m = w.match(/^(can|don|won|isn|aren|doesn|didn|couldn|wouldn|shouldn|haven|hasn|wasn|weren)[i1l,]t$/i);
  if (m) { bump('apóstrofo'); return `${m[1]}'t`; }
  m = w.match(/^([a-z]{3,})is$/i);
  if (m && known(m[1]) && freq(m[1]) > 20) { bump('apóstrofo'); return `${m[1]}'s`; }
  // títulos em caixa alta ficam como estão (sem separar nem trocar letras)
  if (w === w.toUpperCase()) return w;
  // camelCase do OCR: "HigherLevels" → "Higher Levels"
  const cc = w.match(/^([A-Za-z][a-z]+)([A-Z][a-z]+)$/);
  if (cc && (cc[1] === 'lf' || (cc[1].length >= 3 && known(cc[1]))) && cc[2].length >= 3 && known(cc[2])) { bump('colada'); return `${fixWord(cc[1])} ${fixWord(cc[2])}`; }
  if (cc && ['of', 'if', 'or', 'by', 'to'].includes(cc[1].toLowerCase()) && cc[2].length >= 3) { bump('colada'); return `${cc[1]} ${cc[2]}`; }
  // palavras coladas: só quando uma das partes é palavra funcional ("ofthose", "orthe", "itselfand", "foryou")
  if (!SRDW.has(lw) && !JOINED_OK.has(lw)) {
    for (let i = 2; i < w.length - 1; i++) {
      const a = w.slice(0, i), b = w.slice(i), la = a.toLowerCase(), lb = b.toLowerCase();
      if (!known(a) || !known(b)) continue;
      if ((FA.has(la) && lb.length >= 3 && freq(lb) > 30) || (FB.has(lb) && la.length >= 3 && freq(la) > 30)) { bump('colada'); return `${a} ${b}`; }
    }
  }
  // uma letra trocada (rn→m, cl→d, l↔i, c↔e…): só para palavras raras no livro, trocando por uma bem comum
  if ((BOOKW.get(lw) || 0) > 2 || NO_SWAP.has(lw) || lw.length < 3) return w;
  const SW = [['rn', 'm'], ['cl', 'd'], ['ii', 'n'], ['vv', 'w'], ['l', 'i'], ['i', 'l'], ['1', 'l'], ['0', 'o'], ['ri', 'n'], ['c', 'e'], ['e', 'c'], ['h', 'b'], ['li', 'h']];
  for (const [x, y] of SW) {
    let i = lw.indexOf(x);
    while (i >= 0) { const c = lw.slice(0, i) + y + lw.slice(i + x.length); if (freq(c) > 40) { bump('letra'); return keepCase(w, c); } i = lw.indexOf(x, i + 1); }
  }
  return w;
}
function fixLine(s) {
  return s
    // rodapés de página dentro do texto ("Chapter 2 | Spells 16", "CHAPTER 4 J CHARACTER ORIGINS")
    .replace(/\s*\b(?:\d{1,3}\s*)?Chapter \d+\s*[|J}Il]\s*[A-Z][A-Za-z ,']+?\s+\d{1,3}\b\s*/g, () => (bump('rodapé'), ' '))
    .replace(/\s*\b(?:\d{1,3}\s*[}|]?\s*)?CHAPTER \d+\s*[|J}Il1]?\s*[A-Z][A-Z ,']{3,}?(?=\s+(?:[a-z]|[A-Z][a-z]))/g, () => (bump('rodapé'), ' '))
    // maiúsculas e minúsculas misturadas pelo OCR: "40-fOOt" → "40-foot"
    .replace(/\b([a-z]+[A-Z]+[A-Za-z]*|[A-Z][A-Z]+[a-z]+[A-Za-z]*)\b/g, (w) => (known(w.toLowerCase()) ? (bump('caixa'), w.toLowerCase()) : w))
    // números lidos como letras: IO-foot, I0 feet, l5
    .replace(/\b([IlO0-9]{2,3})(?=(?:-|\s)(?:foot|feet|ft|mile|miles|minutes?|hours?|days?|rounds?|pounds?|lb|gp|sp|cp|hit points?|damage|times)\b)/g, (x) => (/^[0-9]+$/.test(x) ? x : (bump('número'), x.replace(/[Il]/g, '1').replace(/O/g, '0'))))
    .replace(/\b(\d)([IlO])\b/g, (x, a, b) => (bump('número'), a + (b === 'O' ? '0' : '1')))
    // nível e dados lidos como letras: "LEVEL IO", "Level l4", "dlC)" → d10, "dl2" → d12
    .replace(/\b(LEVEL|Level|level) ([IlO0-9]{1,2})\b/g, (x, w, n) => (/^\d+$/.test(n) ? x : (bump('número'), `${w} ${n.replace(/[Il]/g, '1').replace(/O/g, '0')}`)))
    .replace(/\bd[lI1][O0Co]\)?(?=[\s.,;]|$)/g, () => (bump('número'), 'd10'))
    .replace(/\bd[lI1]([0-9])\b/g, (x, n) => (bump('número'), `d1${n}`))
    // "Of/In/To" maiúsculos no meio da frase
    .replace(/([a-z,]) (Of|In|To|On|At|With|For|From|By|And|Or|An|Its|Their|Can|Be|Has|Have|Are|Was|Were|Must|Not|But|Than|Into|Onto|Within) (?=[a-z])/g, (x, a, w) => (bump('maiúscula'), `${a} ${w.toLowerCase()} `))
    // ponto perdido pelo OCR antes de palavra que abre frase: "saving throw If it succeeds" → "saving throw. If it succeeds"
    .replace(/([a-z]) (If|When|While) (?=[a-z]+ )/g, (x, a, w) => (bump('ponto'), `${a}. ${w} `))
    // ponto lido no lugar da vírgula antes de minúscula: "Until the transformation ends. you have"
    .replace(/([a-z]{3,})\. ([a-z]{2,})/g, (x, a, b) => (/^(etc|vs|ft|lb|lbs|gp|sp|cp|pp|ep|oz|pg|vol|ch|no|approx|mr|mrs|dr|st|e\.g|i\.e)$/i.test(a) ? x : (bump('pontuação'), `${a}, ${b}`)))
    .replace(/\b([A-Za-zÀ-ÿ']+)\b/g, (w) => fixWord(w))
    .replace(/ {2,}/g, ' ');
}

// ------------------------------------------------------------------ parágrafos
const LABEL = /^(Skill Proficiencies|Tool Proficienc(?:y|ies)|Languages|Equipment|Feature|Prerequisites?|Ability Scores|Feat|Armor Training|Weapon Proficiencies|Saving Throw Proficiencies|Hit Point Die|Hit Points at Level 1|Primary Ability|Casting Time|Range|Components|Duration|Repeatable|Using a Higher-Level Spell Slot|At Higher Levels|Cantrip Upgrade)\s*:/i;
const isHeading = (l) => l.length <= 48 && /[A-Z]{3}/.test(l) && !/[a-z]{3}/.test(l) && !/^[•\-–]/.test(l);
const isEntry = (l) => /^[A-Z][A-Za-z'’\-]*(?: (?:[A-Z][A-Za-z'’\-]*|of|the|and|to|in|from|with|a|an|or|\([^)]{1,25}\))){0,6}\. [A-Z"“(0-9]/.test(l);
const isBullet = (l) => /^[•●▪◦‣]\s*/.test(l);
function reflow(t) {
  const lines = t.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter((l) => l.length);
  if (lines.length < 2) return lines.join(' ');
  const lens = lines.filter((l) => l.length > 25).map((l) => l.length).sort((a, b) => a - b);
  const M = lens.length ? lens[Math.floor(lens.length / 2)] : 60;
  const out = [];
  let cur = lines[0];
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1], ln = lines[i];
    const endS = /[.!?:"”)\]]$/.test(prev);
    const brk = isBullet(ln) || isHeading(ln) || isHeading(prev) || LABEL.test(ln)
      || (endS && isEntry(ln) && prev.length < M * 0.92)
      || (endS && prev.length < M * 0.72 && /^[A-Z"“(0-9]/.test(ln));
    if (brk) { out.push(cur); cur = ln; continue; }
    if (/[a-z]-$/.test(cur) && /^[a-z]/.test(ln)) { cur = cur.slice(0, -1) + ln; bump('hífen'); } else cur += ` ${ln}`;
  }
  out.push(cur);
  return out.join('\n\n');
}
const junk = (t) => t.replace(/[^A-Za-z]/g, '').length < 12 && !/[a-z]{3,} [a-z]{3,}/.test(t);

function fixText(t, canJunk) {
  if (typeof t !== 'string' || !t.trim()) return t;
  if (canJunk && junk(t)) { bump('lixo removido'); return ''; }
  let s = t.includes('\n\n') ? t : reflow(t);
  s = s.split('\n\n').map((p) => fixLine(p.replace(/\s*\n\s*/g, ' '))).join('\n\n');
  return s;
}

// ------------------------------------------------------------------ aplica
let changed = 0, total = 0;
const samples = [];
(function walk(o) {
  if (Array.isArray(o)) return o.forEach(walk);
  if (!o || typeof o !== 'object') return;
  for (const [k, v] of Object.entries(o)) {
    // "t" só é texto em entradas com nome ({ n, t }); em magias e monstros "t" é o tipo de dano
    if (typeof v === 'string' && KEYS.has(k) && (k !== 't' || typeof o.n === 'string')) {
      total++;
      // descrição de subclasse que é só o título da tabela ("SUBCLASS") também é lixo
      const n = k === 'desc' && /^[A-Z\s]{3,30}$/.test(v.trim()) ? (bump('lixo removido'), '') : fixText(v, k === 't');
      if (n !== v) { changed++; o[k] = n; if (samples.length < 6 && v.length > 200 && Math.random() < 0.01) samples.push([v.slice(0, 260), n.slice(0, 260)]); }
    } else if (v && typeof v === 'object') walk(v);
  }
})(B);
console.log(`${changed} de ${total} textos alterados`, stats);
for (const [a, b] of samples) console.log(`\n--- antes:\n${a}\n--- depois:\n${b}`);
if (!DRY) {
  const bak = FILE.replace(/\.json$/, '.antes-text-fix.json');
  if (!fs.existsSync(bak)) fs.copyFileSync(FILE, bak);
  fs.writeFileSync(FILE, JSON.stringify(B));
  console.log(`\ngravado em ${FILE} (cópia em ${path.basename(bak)})`);
}

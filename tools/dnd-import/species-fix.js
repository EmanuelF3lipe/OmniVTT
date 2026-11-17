// Conserta as espécies (raças) de data/dnd/books.json sem precisar do texto original dos livros.
//
// O extrator antigo (books.js) lia uma janela de 60 linhas a partir do título de cada espécie, sem parar na espécie
// seguinte: cada uma levava os traços das próximas, trechos de outros capítulos e "traços" falsos (frases que
// começam com "Then." ou "Optionally,"), e o primeiro traço depois do título se perdia (ex.: Darkflight do Worgen).
// Como as janelas se sobrepõem, juntas elas ainda guardam o texto contínuo da seção de espécies de cada livro.
// Este script:
//   1. remonta esse texto por livro (emendando cada janela onde a anterior a repete);
//   2. limpa o lixo do OCR (legendas "ARTIST:", cabeçalhos de página, palavras quebradas);
//   3. corta espécie por espécie (título → descrição → bloco "Traits" → traços);
//   4. separa os traços pelo padrão "Nome. Texto", com as sublistas ("you gain the following benefits:") aninhadas.
// Uso: node tools/dnd-import/species-fix.js [data/dnd/books.json]  (guarda uma cópia .antes-species-fix.json)
const fs = require('fs');
const path = require('path');
const FILE = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(__dirname, '../../data/dnd/books.json');
// sempre parte das espécies originais (a cópia feita na primeira vez): rodar de novo dá o mesmo resultado
const BAK = FILE.replace(/\.json$/, '.antes-species-fix.json');
const B = JSON.parse(fs.readFileSync(FILE, 'utf8'));
if (fs.existsSync(BAK)) B.species = JSON.parse(fs.readFileSync(BAK, 'utf8')).species;
const letters = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ------------------------------------------------------------------ 1. texto contínuo por livro
const ser = (s) => s.traits.map((t) => `${t.n}. ${t.t}`).join(' ');
/** Emenda a janela b no texto a: b começa dentro da última janela emendada (de `from` em diante). */
function merge(a, b, from) {
  if (!a) return { s: b, at: 0 };
  for (const len of [260, 160, 100, 70]) {
    const key = b.slice(0, len);
    if (key.length < len) continue;
    const i = a.indexOf(key, from);
    if (i >= 0) return { s: a.slice(0, i) + b, at: i };
  }
  return { s: `${a} ${b}`, at: a.length + 1 };
}

// ------------------------------------------------------------------ 2. limpeza do OCR
function clean(s) {
  return s
    .replace(/\s+/g, ' ')
    .replace(/([a-z])• ?([a-z])/g, '$1$2') // "Ne• crotic"
    .replace(/\b(of|and|the|to|in)([A-Z][a-z])/g, '$1 $2') // "Speech ofBeast and Leaf"
    .replace(/\b(Dual|Fey|Hungry)(Mind|Ancestry|Jaws)\b/g, '$1 $2')
    .replace(/(?:↑\s*)?\bARTIST:[^a-z]*?[.!?](?=\s|$)/g, ' ') // legenda inteira em caixa alta
    .replace(/(?:↑\s*)?\bARTIST:[^a-z]*?(?=\s[A-Z][a-z])/g, ' ')
    .replace(/↑/g, ' ')
    .replace(/\.{1,2}\d{1,3}(?=\s+(?:\d+\s*)?CHAPTER)/g, '.')
    .replace(/\b(?:\d+\s*[}|]?\s*)?CHAPTER[?\s]*\d*\s*[|J}Il1]?\s*[A-Z][A-Z' ]+?(?=\s(?:[A-Z][a-z]|[a-z])|$)/g, ' ') // rodapé de página
    .replace(/\bRACES PART \w\b/g, ' ')
    .replace(/\bIntelligence\. (Wisdom, or Charisma)/g, 'Intelligence, $1')
    .replace(/\bLeve! /g, 'Level ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------------ 3. traços
const STOP = new Set(['then', 'however', 'otherwise', 'optionally', 'also', 'alternatively', 'additionally', 'instead', 'thereafter', 'once', 'afterward', 'finally', 'note', 'example', 'yes', 'no', 'mr', 'mrs', 'dr', 'st', 'vol', 'etc', 'level', 'lineage', 'for example', 'in addition', 'as a result', 'even so', 'at first', 'today', 'meanwhile', 'later', 'eventually', 'still', 'now', 'here', 'there', 'some', 'many', 'most', 'others', 'besides']);
const META = /^(Ability Score Increases?|Age|Alignment|Size|Speed|Languages?|Creature Type|Subraces?)$/i;
/** Nomes candidatos: "Palavra Palavra. " no começo de frase. */
const reEntry = /(^|[.!?:"”)\]*]\s|,\s(?=[A-Z][a-z'’\-]+\s[A-Z][a-z'’\-]+\.\s)|\s•\s|^•\s)((?:[A-Z][A-Za-z'’\-]*|\d+(?:st|nd|rd|th))(?:\s(?:[A-Z][A-Za-z'’\-]*|of|the|and|to|in|from|with|a|an|or|\([A-Za-z'’ ]+\)))*)\.\s(?=["“•(]?[A-Z0-9])/g;
function splitEntries(body) {
  const cuts = [];
  for (const m of body.matchAll(reEntry)) {
    const name = m[2].trim();
    const words = name.split(/\s+/);
    if (words.length > 6 || STOP.has(name.toLowerCase())) continue;
    if (name === name.toUpperCase() && name.length > 3) continue; // legenda em caixa alta
    if (/^(The|A|An|You|Your|If|When|While|As|At|In|On|This|These|That|It|Its|They|Their|Each|Any|All|Some|Most|One|Two|Three|After|Before|During|Until|Unless|Although|Because|Since|With|Without|For|From|By|To|Of)$/.test(words[0]) && words.length > 1 && !/[A-Z]/.test(words.slice(1).join('').slice(0, 1))) continue;
    if (/^(I|II|III|IV|V)$/.test(name)) continue;
    cuts.push({ at: m.index + m[1].length, name, start: m.index + m[0].length });
  }
  const out = [];
  for (let i = 0; i < cuts.length; i++) out.push({ n: cuts[i].name, t: body.slice(cuts[i].start, i + 1 < cuts.length ? cuts[i + 1].at : body.length).replace(/\s•\s*$/, '').trim() });
  return { lead: cuts.length ? body.slice(0, cuts[0].at).trim() : body.trim(), list: out };
}
/** Traços com sublistas: depois de "…the following benefits:" os itens viram filhos do traço. */
function nest(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    out.push(t);
    if (!/(following (?:benefits|ways|options|traits|effects)|one of the following|choose one of)[^.]*:\s*$/i.test(t.t) && !/:\s*$/.test(t.t)) continue;
    const kids = [];
    while (i + 1 < list.length && kids.length < 5) {
      const n = list[i + 1];
      // termina a sublista: traço que normalmente é independente ou que fala do traço pai pelo nome
      if (/^(Darkvision|Languages?|Creature Type|Size|Speed)$/i.test(n.n) || new RegExp(`\\b${reEsc(t.n)}\\b`, 'i').test(n.t)) break;
      kids.push(n);
      i++;
    }
    if (kids.length) t.sub = kids;
  }
  return out;
}

// ------------------------------------------------------------------ 4. espécie por espécie
function namePat(name) {
  // tolera espaço no meio da palavra ("GNOM E") e plural ("Dwarves", "Elves")
  const base = name.split('').map((c) => (/[a-z]/i.test(c) ? `${reEsc(c)}\\s?` : c === ' ' ? '\\s+' : reEsc(c))).join('');
  return base;
}
function markerOf(stream, name, from) {
  const p = namePat(name);
  const res = [
    new RegExp(`\\b${p}\\s*Traits\\b`, 'gi'),
    new RegExp(`\\bAs an? ${p}[,.]? you have (?:these|the following)`, 'gi'),
    new RegExp(`\\bCreature Type:\\s*\\w+`, 'g'),
  ];
  for (const re of res.slice(0, 2)) {
    re.lastIndex = from;
    const m = re.exec(stream);
    if (m) return m.index;
  }
  return -1;
}
function headingOf(stream, name, from, to) {
  // o título da espécie: o nome com maiúscula seguido de outra frase (não no meio de uma frase sobre ela)
  const re = new RegExp(`(^|[.!?"”]\\s|——\\S+\\s|\\s)(${namePat(name)})(?=\\s+(?:[A-Z"“]|$))`, 'gi');
  re.lastIndex = from;
  let m;
  while ((m = re.exec(stream)) && m.index < to) {
    const at = m.index + m[1].length;
    if (!/^[A-Z]/.test(m[2])) continue;
    if (/[.!?"”]\s$|^$|——\S+\s$/.test(m[1]) || at === 0) return at;
  }
  return -1;
}
// povos que abrem seções nos livros (inclusive os que só remetem a outro livro, como o Anão do World of Warcraft)
const PEOPLES = ['Aarakocra', 'Aasimar', 'Astral Elf', 'Autognome', 'Bugbear', 'Centaur', 'Changeling', 'Deep Gnome', 'Duergar', 'Eladrin', 'Fairy', 'Firbolg', 'Genasi', 'Giff', 'Githyanki', 'Githzerai', 'Goblin', 'Goliath', 'Hadozee', 'Harengon', 'Hobgoblin', 'Kalashtar', 'Kender', 'Kenku', 'Kobold', 'Leonin', 'Lizardfolk', 'Loxodon', 'Minotaur', 'Orc', 'Owlin', 'Plasmoid', 'Satyr', 'Sea Elf', 'Shadar-kai', 'Shifter', 'Simic Hybrid', 'Tabaxi', 'Thri-kreen', 'Tortle', 'Triton', 'Vedalken', 'Verdan', 'Warforged', 'Yuan-ti', 'Dhampir', 'Dragonborn', 'Dwarf', 'Elf', 'Gnome', 'Halfling', 'Human', 'Tiefling', 'Dracthyr', 'Draenei', 'Earthen', 'Forsaken', 'Haranir', 'Mechagnome', 'Pandaren', 'Tauren', 'Troll', 'Vulpera', 'Worgen', 'Night Elf', 'Blood Elf', 'High Elf', 'Void Elf', 'Nightborne', 'Dark Iron Dwarf', 'Kul Tiras', 'Kul Tiran', 'Zandalari Troll', "Mag'har Orc"];
/** Onde o bloco de regras de uma espécie termina: começo da seção de outro povo, bloco de talento etc. */
function rulesEnd(rules, own) {
  const names = PEOPLES.filter((n) => letters(n) !== letters(own)).sort((a, b) => b.length - a.length).map(reEsc).join('|');
  const res = [
    new RegExp(`[.!?]\\s(?:${names})\\s(?=[A-Z][a-z'’]|[A-Z]{3,}\\s)`, 'g'),
    /\s[A-Z][\w'’ ]{2,30} (?:Origin|General|Epic Boon) Feat\b/g,
    /\s[A-Z][a-z'’]+(?: [A-Z][a-z'’]+)? Renown (?:Your|If you)\b/g,
  ];
  let cut = rules.length;
  // seção de outro povo com "X Renown"/"X Traits" adiante: corta no primeiro título "X Algo" antes dele
  const blk = new RegExp(`\\b(${names}) (?:Renown|Traits)\\b`, 'g');
  blk.lastIndex = 60;
  const bm = blk.exec(rules);
  if (bm) {
    const hd = new RegExp(`\\b${reEsc(bm[1])}\\s(?=[A-Z])`, 'g');
    hd.lastIndex = 60;
    const hm = hd.exec(rules);
    cut = hm && hm.index <= bm.index ? hm.index : bm.index;
  }
  for (const re of res) { re.lastIndex = 60; const m = re.exec(rules); if (m && m.index < cut) cut = m.index + (m[0][0] === '.' || m[0][0] === '!' || m[0][0] === '?' ? 1 : 0); }
  return cut;
}
/** Erros comuns do OCR no texto de regras. */
const ocrFix = (t) => t
  .replace(/\bIO\b/g, '10').replace(/\bcliatacter\b/g, 'character').replace(/\bTWO\b/g, 'Two').replace(/\bsce\b/g, 'see').replace(/\barc\b(?= actually)/g, 'are')
  .replace(/([a-z]) (Of|On|In|To|With) (?=[a-z])/g, (m, a, w) => `${a} ${w.toLowerCase()} `)
  .replace(/'S\b/g, "'s").replace(/\b(\w+)S a day\b/g, '$1s a day')
  .replace(/\.\.+$/, '.').replace(/[*,;]\s*$/, '.').replace(/([a-z])$/, '$1.')
  .replace(/\s+/g, ' ').trim();
const END = /\s(?:Chapter \d+\s[A-Z]|[A-Z]{3,}(?:\s[A-Z'’]{2,})+\s(?=[A-Z]?[a-z])|(?:ORIGIN|GENERAL|EPIC BOON) FEATS|FEATS\s+This section)/;
function parseHeader(s) {
  const type = (s.match(/Creature Type[:.]\s*(?:You are an? )?(\w+)/i) || [])[1];
  const sizeM = s.match(/Size[:.]\s*((?:You are )?(?:Tiny|Small|Medium|Large)(?:\s+or\s+(?:Small|Medium))?[^.]*?)(?=\s+Speed|\.|$)/i);
  const speed = +((s.match(/Speed[:.]\s*(?:Your (?:walking )?speed is\s*)?(\d+)\s*feet/i) || [])[1] || 0);
  return { type, size: sizeM ? sizeM[1].replace(/^You are /i, '').trim() : '', speed };
}
const sizeKey = (s) => (/small or medium|medium or small/i.test(s) ? 'Small or Medium' : /^small/i.test(s) ? 'Small' : /^large/i.test(s) ? 'Large' : 'Medium');

const books = {};
for (const s of B.species) (books[s.src] ||= []).push(s);
const report = [];
const fixed = [];
for (const [src, arr0] of Object.entries(books)) {
  const arr = [...arr0].sort((x, y) => x.page - y.page || 0);
  let st = '', last = 0;
  for (const s of arr) { const r = merge(st, ser(s), last); st = r.s; last = r.at; }
  const stream = clean(st);
  // marcadores do bloco de regras ("X Traits", "As an X, you have…"), em ordem de página
  const mk = [];
  let pos = 0;
  for (const s of arr) {
    const m = markerOf(stream, s.name, pos);
    mk.push(m);
    if (m >= 0) pos = m + 1;
  }
  // sem marcador (o OCR perdeu o título): a janela original da espécie, procurada só entre os vizinhos
  const anc = arr.map((s, k) => {
    if (mk[k] >= 0) return -1;
    const lo = Math.max(0, ...mk.slice(0, k).filter((x) => x >= 0));
    const hiM = mk.slice(k + 1).find((x) => x >= 0);
    const hi = hiM === undefined ? stream.length : hiM;
    const snip = clean(ser(s));
    for (const len of [120, 70, 40]) {
      if (snip.length < len) continue;
      const i = stream.indexOf(snip.slice(0, len), k ? lo + 1 : 0);
      if (i >= 0 && i < hi) return i;
    }
    return -1;
  });
  const startOf = (k) => (mk[k] >= 0 ? mk[k] : anc[k]);
  for (let k = 0; k < arr.length; k++) {
    const s = arr[k];
    const prevMk = k ? Math.max(0, ...arr.slice(0, k).map((_, j) => startOf(j)).filter((x) => x >= 0)) : 0;
    const myMk = mk[k];
    const mine = startOf(k);
    // início: título da espécie (depois do bloco da anterior); sem marcador, a âncora
    let start = myMk >= 0 ? headingOf(stream, s.name, prevMk + 1, myMk) : -1;
    if (start < 0) start = mine;
    // fim: título da próxima espécie (antes do marcador dela) ou a âncora dela
    let end = stream.length;
    for (let j = k + 1; j < arr.length; j++) {
      const nx = startOf(j);
      if (nx < 0 || nx <= mine) continue;
      const h = headingOf(stream, arr[j].name, mine + 1, nx);
      end = h > mine ? h : nx;
      break;
    }
    if (start < 0 || end <= start) { report.push(`?? ${src} | ${s.name}: não achei o bloco`); fixed.push(s); continue; }
    let chunk = stream.slice(start, end);
    // epígrafe da próxima espécie ("… ——Chromie") fica fora deste bloco
    chunk = chunk.replace(/\s[^.!?]*[.!?]\s——\S+\s*$/, '');
    // descrição (até o bloco de regras) e regras
    const rel = myMk >= 0 ? myMk - start : 0;
    let lore = chunk.slice(0, rel).replace(new RegExp(`^${namePat(s.name)}\\s+(?=[A-Z"“])`, 'i'), '').trim();
    let rules = chunk.slice(rel);
    if (k === arr.length - 1) { const e = rules.slice(200).search(END); if (e >= 0) rules = rules.slice(0, 200 + e); }
    const renown = lore.match(/\b\S+ Renown\s+(Your Renown Score[^]*?|If you[^]*?)$/);
    if (renown) lore = lore.slice(0, renown.index).trim();
    // cabeçalho 2024 ("Creature Type: … Size: … Speed: …") e frase de abertura
    const head = parseHeader(rules.slice(0, 400));
    // bloco "Creature Type: … Size: … Speed: …" (com dois-pontos) é o formato das regras de 2024 (ex.: World of Warcraft)
    const ed2024 = /^\S+(?:\s\S+)?\s+Traits\s+Creature Type:|^Creature Type:/i.test(rules.slice(0, 120));
    rules = rules
      .replace(new RegExp(`^${namePat(s.name)}\\s*Traits\\s*`, 'i'), '')
      .replace(/^Creature Type:[^]*?Speed:\s*[\d]+\s*feet\.?\s*/i, '')
      .replace(/^[^.]{0,120}?\bAs an? [^,.]{2,40}[,.]? you have (?:these|the following)(?: special| racial)? traits\.?\s*/i, '')
      .replace(/^Your [a-z\- ]+ character has [^.]*\.\s*/i, '');
    rules = rules.slice(0, rulesEnd(rules, s.name));
    const { lead, list } = splitEntries(rules);
    const meta = {};
    const traits = [];
    for (const t of list) { t.t = ocrFix(t.t); if (META.test(t.n)) meta[t.n.toLowerCase().replace(/s$/, '')] = t.t; else traits.push(t); }
    if (renown) traits.unshift({ n: 'Renown', t: renown[1].trim() });
    const hdr = { ...parseHeader(`${meta['creature type'] ? `Creature Type. ${meta['creature type']}` : ''} ${meta.size ? `Size. ${meta.size}` : ''} ${meta.speed ? `Speed. ${meta.speed}` : ''}`), ...Object.fromEntries(Object.entries(head).filter(([, v]) => v)) };
    const out = {
      ...s,
      ed: ed2024 ? '2024' : s.ed,
      desc: lore.length > 40 ? lore : (lead.length > 60 && !traits.length ? lead : s.desc || ''),
      type: hdr.type || s.type || 'Humanoid',
      size: hdr.size ? sizeKey(hdr.size) : s.size,
      sizeText: hdr.size || '',
      speed: hdr.speed || s.speed || 30,
      traits: nest(traits),
      asiText: meta['ability score increase'] || s.asiText || '',
    };
    if (meta.language) out.langText = meta.language;
    if (meta.age) out.ageText = meta.age;
    if (!out.desc) delete out.desc;
    if (!out.sizeText) delete out.sizeText;
    if (!out.asiText) delete out.asiText;
    fixed.push(out);
    const show = (process.argv.find((a) => a.startsWith('--show=')) || '').slice(7);
    if (show && `${src}|${s.name}`.toLowerCase().includes(show.toLowerCase())) console.log(`\n##### ${src} | ${s.name}\nCHUNK: ${chunk}\n\nDESC: ${out.desc || ''}\n\n${out.traits.map((t) => `* ${t.n}: ${t.t}${t.sub ? t.sub.map((x) => `\n    - ${x.n}: ${x.t}`).join('') : ''}`).join('\n')}\n`);
    const long = out.traits.filter((t) => t.t.length > 1400).map((t) => `${t.n}(${t.t.length})`);
    report.push(`${long.length ? '!! ' : '   '}${src.slice(0, 32).padEnd(32)} | ${s.name.padEnd(18)} | desc ${String(out.desc?.length || 0).padStart(5)} | ${out.size}/${out.speed} | ${out.traits.map((t) => t.n + (t.sub ? `[${t.sub.map((x) => x.n).join('; ')}]` : '')).join(', ').slice(0, 260)}${long.length ? ` | LONGOS: ${long.join(', ')}` : ''}`);
  }
}
// um livro é de uma edição só: se a maioria das espécies dele está no formato de 2024, todas ficam 2024
const by = {};
for (const s of fixed) (by[s.src] ||= []).push(s);
for (const arr of Object.values(by)) if (arr.filter((s) => s.ed === '2024').length * 2 > arr.length) for (const s of arr) s.ed = '2024';
if (process.argv.includes('--dry')) { console.log(report.join('\n')); process.exit(0); }
if (!fs.existsSync(BAK)) fs.copyFileSync(FILE, BAK);
B.species = fixed;
fs.writeFileSync(FILE, JSON.stringify(B));
console.log(report.join('\n'));
console.log(`\n${fixed.length} espécies gravadas em ${FILE} (originais em ${path.basename(BAK)})`);

// Consertos estruturais depois da revisão (rode depois do rev-apply.js; pode rodar de novo, dá o mesmo resultado).
// Só reorganiza o que já está no books.json — não inventa texto:
//  - monstros: recalcula a mecânica (ataque, dano, CD, recarga, área) a partir do texto revisado; quando o monstro
//    ficou sem ações, as entradas de "Traços" a partir do primeiro ataque/Multiattack viram ações; versões de 2014
//    quebradas (sem ações ou com atributos zerados) de monstros que o SRD tem saem — o programa usa a do SRD.
//  - magias: a duração que engoliu o começo da descrição é separada (o resto volta para o texto); durações com
//    o número comido pelo OCR ("up to minute"); nomes quebrados; linhas de crédito de arte e cabeçalhos no texto;
//    listas de classe vazias.
// Uso: node tools/dnd-import/post-fix.js [--dry]
const fs = require('fs');
const path = require('path');
const { mechanics, area } = require('./common');

const ROOT = path.resolve(__dirname, '..', '..');
const FILE = path.join(ROOT, 'data', 'dnd', 'books.json');
const SRD = path.join(ROOT, 'web', 'dnd', 'srd.json');
const dry = process.argv.includes('--dry');
const B = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const S = JSON.parse(fs.readFileSync(SRD, 'utf8'));
const rep = {};
const note = (k, s) => (rep[k] ||= []).push(s);
const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

// ---------------------------------------------------------------- monstros
const CONDW = /\b(blinded|charmed|deafened|exhaustion|frightened|grappled|incapacitated|invisible|paralyzed|petrified|poisoned|prone|restrained|stunned|unconscious)\b/i;
const SECS = ['traits', 'actions', 'bonus', 'reactions', 'legendary', 'mythic', 'lair'];
const isAtk = (x) => /^Multiattack\b/i.test(x.n) || /(Melee|Ranged)[^.:]{0,30}Attack(?: Roll)?:/i.test(x.t || '');
const srdNames = new Set(S.monsters.map((m) => m.name.toLowerCase()));
B.monsters = B.monsters.filter((mo) => {
  if (!(mo.actions || []).length) {
    const tr = mo.traits || [];
    const i = tr.findIndex(isAtk);
    if (i >= 0) { mo.actions = tr.slice(i); mo.traits = tr.slice(0, i); note('monstro: ações tiradas de traços', mo.name); }
  }
  const broken = !(mo.actions || []).length || AB.filter((k) => mo[k] === 10).length >= 5;
  if (broken && mo.ed === '2014' && srdNames.has(mo.name.toLowerCase())) { note('monstro 2014 quebrado trocado pelo SRD', mo.name); return false; }
  // imunidade a condição misturada com a de dano ("Poison; Charmed, Frightened"): a condição vai para cimm
  if (CONDW.test(String(mo.imm || ''))) {
    const cs = new Set(mo.cimm || []), keep = [];
    for (const seg of String(mo.imm).split(/[;,]/)) {
      const w = seg.trim().toLowerCase().replace(/^and\s+/, '');
      const c = w.match(CONDW);
      if (c && w.replace(CONDW, '').trim() === '') cs.add(c[1].toLowerCase()); else if (w) keep.push(seg.trim().replace(/^and\s+/i, ''));
    }
    mo.imm = keep.join(', ');
    if (!mo.imm) delete mo.imm;
    mo.cimm = [...cs];
    note('monstro: imunidade a condição separada', mo.name);
  }
  if (mo.name === 'Yuan-Tibroodguard') { mo.name = 'Yuan-ti Broodguard'; note('monstro: nome', mo.name); }
  for (const k of SECS) for (const x of mo[k] || []) {
    const t0 = x.t || '';
    if (t0) x.t = t0.replace(/\bWeapo n Attack/g, 'Weapon Attack').replace(/\bMe\/ee (Weapon|Spell) Attack/g, 'Melee $1 Attack');
    if (x.t !== t0) note('monstro: texto do ataque', `${mo.name}/${x.n}`);
    const before = JSON.stringify([x.m || null, x.area || null]);
    const mc = mechanics(`${x.n}. ${x.t || ''}`);
    if (Object.keys(mc).length) x.m = mc; else delete x.m;
    const ar = area(x.t || '');
    if (ar) x.area = ar; else delete x.area;
    if (JSON.stringify([x.m || null, x.area || null]) !== before) note('monstro: mecânica recalculada', `${mo.name}/${x.n}`);
  }
  if (!(mo.actions || []).length) note('AINDA SEM AÇÕES (conferir no livro)', `${mo.name} — ${mo.src}`);
  if (AB.filter((k) => mo[k] === 10).length >= 5) note('ATRIBUTOS SUSPEITOS (quase todos 10)', `${mo.name} — ${mo.src}`);
  if (String(mo.cr) === '0' && (+mo.hp > 40 || +mo.pb > 2)) note('ND SUSPEITO (0 com muitos PV)', `${mo.name} — ${mo.src} (PV ${mo.hp})`);
  return true;
});

// ---------------------------------------------------------------- magias
const UNITS = '(?:round|minute|hour|day)s?';
const DUR_RE = new RegExp(`^(?:Concentration,? )?(?:Instantaneous(?: or 1 hour \\(see below\\))?|Until dispelled(?: or triggered)?|Special|Permanent|(?:[Uu]p ?to )?\\d+ ${UNITS})`);
const fixDur = (d) => {
  let s = String(d || '').replace(/^\s*:\s*/, '').replace(/\bIO\b/g, '10').replace(/"tinutes/, 'minutes');
  // palavras partidas pelo OCR
  s = s.replace(/I\s?n\s?s\s?t\s?a\s?n\s?t\s?a\s?n\s?e\s?o\s?u\s?s/g, 'Instantaneous').replace(/C\s?o\s?n\s?c\s?e\s?n\s?t\s?r\s?a\s?t\s?i\s?o\s?n/g, 'Concentration')
    .replace(/m\s?i\s?n\s?u\s?t\s?e/g, 'minute').replace(/\bupto\b/i, 'up to');
  s = s.replace(/^(Concentration,? )?([Uu]p to )?(round|minute|hour|day)s?\b/, (m, c, u, unit) => `${c || ''}${u || ''}1 ${unit}`);
  return s;
};
const NAMES = { 'Creat E B O Nfire': 'Create Bonfire', 'I Nvu Lnerability': 'Invulnerability', 'Life Tran Sfe Re Nce': 'Life Transference',
  'Melf Is Minute Meteors': "Melf's Minute Meteors", 'Aganazzaris Scorcher': "Aganazzar's Scorcher", 'Spell Wall of Water': 'Wall of Water', 'Spell Encode Thoughts': 'Encode Thoughts' };
const CLS = { 'Air Bubble': ['Artificer', 'Sorcerer', 'Wizard'], 'Create Spelljamming Helm': ['Artificer', 'Wizard'], 'Kinetic Jaunt': ['Artificer', 'Bard', 'Sorcerer', 'Wizard'],
  "Aganazzar's Scorcher": ['Sorcerer', 'Wizard'], 'Druid Grove': ['Druid'], 'Find Greater Steed': ['Paladin'], 'Guardian of Nature': ['Druid', 'Ranger'],
  "Melf's Minute Meteors": ['Sorcerer', 'Wizard'], 'Shadow of Moil': ['Warlock'], 'Temple of the Gods': ['Cleric'], 'Wall of Water': ['Druid', 'Sorcerer', 'Wizard'],
  'Encode Thoughts': ['Wizard'], 'Distort Value': ['Bard', 'Warlock', 'Wizard'], 'Fast Friends': ['Bard', 'Wizard'], 'Gift of Gab': ['Bard', 'Wizard'],
  "Jim's Glowing Coin": ['Bard', 'Wizard'], 'Motivational Speech': ['Bard', 'Wizard'] };
const JUNK = [/^.*\bARTISTS?: .*$/gm, /^[A-Z][a-z]+(?: [A-Z][a-z]+)* ↑\s*$/gm, /^(\S)\1(\S)\2\S*(?: \S+)*$/gm];
const slug = (s) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
for (const s of B.spells) {
  if (NAMES[s.name]) { note('magia: nome', `${s.name} → ${NAMES[s.name]}`); s.name = NAMES[s.name]; s.id = slug(s.name); }
  const d0 = s.dur || '';
  let d = fixDur(d0);
  if (d.length > 40) {
    const m = DUR_RE.exec(d);
    if (m) {
      const rest = d.slice(m[0].length).trim();
      d = m[0];
      if (rest) s.text = rest + (s.text ? (/^[a-z]/.test(s.text) ? ' ' : '\n\n') + s.text : '');
      note('magia: descrição tirada da duração', s.name);
    } else note('DURAÇÃO NÃO SEPARADA (conferir)', `${s.name}: ${d.slice(0, 50)}`);
  }
  if (d !== d0) { s.dur = d; if (d0.length <= 40) note('magia: duração', `${s.name}: "${d0}" → "${d}"`); }
  if (/^Concentration/.test(s.dur) && !s.conc) s.conc = true;
  if (s.name === 'Cloudkill' && /^Action 120 feet/.test(s.time || '')) { s.time = '1 action'; note('magia: tempo', s.name); }
  const t0 = s.text || '';
  let t = t0;
  for (const re of JUNK) t = t.replace(re, '');
  t = t.replace(/\n{3,}/g, '\n\n').trim();
  if (t !== t0) { s.text = t; note('magia: lixo de página tirado do texto', s.name); }
  if (!(s.cls || []).length && CLS[s.name]) { s.cls = CLS[s.name]; note('magia: classes', s.name); }
  if ((s.text || '').length < 30) note('MAGIA SEM DESCRIÇÃO (conferir)', `${s.name} — ${s.src}`);
}
// "Create Spelljamming Helm" saiu duas vezes do mesmo livro
{
  const seen = new Set();
  B.spells = B.spells.filter((s) => { const k = `${s.name}|${s.ed}|${s.src}`; if (seen.has(k)) { note('magia: duplicata removida', s.name); return false; } seen.add(k); return true; });
}

for (const [k, v] of Object.entries(rep)) console.log(`${k}: ${v.length}${/^[A-Z]{3}/.test(k) ? '\n  ' + v.join('\n  ') : ''}`);
if (!dry) { const bak = FILE.replace(/\.json$/, '.antes-post-fix.json'); if (!fs.existsSync(bak)) fs.copyFileSync(FILE, bak); fs.writeFileSync(FILE, JSON.stringify(B)); console.log('gravado', FILE); }

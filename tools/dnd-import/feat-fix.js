// Limpa os talentos extraídos por OCR: nomes ("Magic Initi Ate", "CROSSB€»s EXPERT"), ids, pré-requisitos
// ("Level 44, Charisma 139" → "Level 4+, Charisma 13+", com o resto que o OCR deixou na 1ª linha do texto)
// e entradas que não são talentos (linhas do índice como "Musket, 21 5").
//
// Usado pelo books.js ao gerar o books.json. Também roda sozinho para consertar um books.json já gerado:
//   node tools/dnd-import/feat-fix.js data/dnd/books.json
// (guarda uma cópia books.antes-feat-fix.json ao lado, na primeira vez)

// Nomes certos dos talentos (PHB 2014/2024, Tasha, Xanathar e cenários). Serve de referência para corrigir o OCR.
const NAMES = [
  // PHB 2024 — origem, gerais, estilos de luta e dádivas épicas
  'Alert', 'Crafter', 'Healer', 'Lucky', 'Magic Initiate', 'Musician', 'Savage Attacker', 'Skilled', 'Tavern Brawler', 'Tough',
  'Ability Score Improvement', 'Actor', 'Athlete', 'Charger', 'Chef', 'Crossbow Expert', 'Crusher', 'Defensive Duelist', 'Dual Wielder', 'Durable',
  'Elemental Adept', 'Fey-Touched', 'Grappler', 'Great Weapon Master', 'Heavily Armored', 'Heavy Armor Master', 'Inspiring Leader', 'Keen Mind',
  'Lightly Armored', 'Mage Slayer', 'Martial Weapon Training', 'Medium Armor Master', 'Moderately Armored', 'Mounted Combatant', 'Observant',
  'Piercer', 'Poisoner', 'Polearm Master', 'Resilient', 'Ritual Caster', 'Sentinel', 'Shadow-Touched', 'Sharpshooter', 'Shield Master',
  'Skill Expert', 'Skulker', 'Slasher', 'Speedy', 'Spell Sniper', 'Telekinetic', 'Telepathic', 'War Caster', 'Weapon Master',
  'Archery', 'Blind Fighting', 'Defense', 'Dueling', 'Great Weapon Fighting', 'Interception', 'Protection', 'Thrown Weapon Fighting',
  'Two-Weapon Fighting', 'Unarmed Fighting',
  'Boon of Combat Prowess', 'Boon of Dimensional Travel', 'Boon of Energy Resistance', 'Boon of Fate', 'Boon of Fortitude',
  'Boon of Irresistible Offense', 'Boon of Recovery', 'Boon of Skill', 'Boon of Speed', 'Boon of Spell Recall', 'Boon of the Night Spirit',
  'Boon of Truesight',
  // 2014 (PHB, Tasha, Xanathar)
  'Dungeon Delver', 'Linguist', 'Martial Adept', 'Mobile', 'Artificer Initiate', 'Eldritch Adept', 'Fey Touched', 'Fighting Initiate', 'Gunner',
  'Metamagic Adept', 'Shadow Touched', 'Dragon Fear', 'Dragon Hide', 'Drow High Magic', 'Dwarven Fortitude', 'Elven Accuracy', 'Fade Away',
  'Fey Teleportation', 'Flames of Phlegethos', 'Infernal Constitution', 'Orcish Fury', 'Prodigy', 'Second Chance', 'Squat Nimbleness',
  'Wood Elf Magic', 'Bountiful Luck',
];
// O OCR às vezes corta o nome; aqui ficam os casos que a distância de letras não resolve.
const ALIAS = { keen: 'Keen Mind' };
// Títulos que o OCR pegou como se fossem talentos (cabeçalhos, tabelas, créditos).
const NOT_FEATS = new Set(['general', 'origin', 'feats', 'epicboon', 'morgravecharacters', 'grouppatronbenefitsm', 'spelllevelspells']);
// Pré-requisitos do PHB 2024 (o OCR do livro troca "4+" por "44", corta a linha etc.).
const L4 = 'Level 4+', L19 = 'Level 19+', SPC = 'Spellcasting or Pact Magic Feature';
const PRE_PHB24 = {
  'ability-score-improvement': L4, actor: `${L4}, Charisma 13+`, athlete: `${L4}, Strength or Dexterity 13+`, charger: `${L4}, Strength or Dexterity 13+`,
  chef: L4, 'crossbow-expert': `${L4}, Dexterity 13+`, crusher: L4, 'defensive-duelist': `${L4}, Dexterity 13+`, 'dual-wielder': `${L4}, Strength or Dexterity 13+`,
  durable: L4, 'elemental-adept': `${L4}, ${SPC}`, 'fey-touched': L4, grappler: `${L4}, Strength or Dexterity 13+`, 'great-weapon-master': `${L4}, Strength 13+`,
  'heavily-armored': `${L4}, Medium Armor Training`, 'heavy-armor-master': `${L4}, Heavy Armor Training`, 'inspiring-leader': `${L4}, Wisdom or Charisma 13+`,
  'keen-mind': `${L4}, Intelligence 13+`, 'lightly-armored': L4, 'mage-slayer': L4, 'martial-weapon-training': L4, 'medium-armor-master': `${L4}, Medium Armor Training`,
  'moderately-armored': `${L4}, Light Armor Training`, 'mounted-combatant': L4, observant: `${L4}, Intelligence or Wisdom 13+`, piercer: L4, poisoner: L4,
  'polearm-master': `${L4}, Strength or Dexterity 13+`, resilient: L4, 'ritual-caster': `${L4}, Intelligence, Wisdom, or Charisma 13+`,
  sentinel: `${L4}, Strength or Dexterity 13+`, 'shadow-touched': L4, sharpshooter: `${L4}, Dexterity 13+`, 'shield-master': `${L4}, Shield Training`,
  'skill-expert': L4, skulker: `${L4}, Dexterity 13+`, slasher: L4, speedy: `${L4}, Dexterity or Constitution 13+`, 'spell-sniper': `${L4}, ${SPC}`,
  telekinetic: L4, telepathic: L4, 'war-caster': `${L4}, ${SPC}`, 'weapon-master': L4, 'boon-of-spell-recall': `${L19}, Spellcasting Feature`,
};
const PHB24 = "Player's Handbook (2024)";

const letters = (s) => String(s).toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// a primeira grafia vence: as de 2024 vêm antes na lista (Shadow-Touched × Shadow Touched)
const KNOWN = new Map();
for (const n of NAMES) if (!KNOWN.has(letters(n))) KNOWN.set(letters(n), n);

function dist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Nome certo do talento, ou o próprio nome se não houver um parecido o bastante. */
function fixName(name) {
  const k = letters(name);
  if (ALIAS[k]) return ALIAS[k];
  const flat = (x) => x.replace(/-/g, ' ');
  if (KNOWN.has(k)) return flat(KNOWN.get(k)) === flat(name) || NAMES.some((n) => n === name) ? name : KNOWN.get(k);
  let best = null, bd = Infinity;
  for (const [kk, n] of KNOWN) { const x = dist(k, kk); if (x < bd) { bd = x; best = n; } }
  // até ~20% das letras erradas (ex.: "MEDIUM A RNfOR MASTER", "Boon Oe ! Rresistldle Offense")
  if (best && bd <= Math.max(2, Math.floor(letters(best).length * 0.2))) return best;
  // sem referência: só arruma a caixa ("SPELL SNIPER" → "Spell Sniper")
  return name === name.toUpperCase() ? name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : name;
}

/** Pré-requisito sem os erros típicos de OCR ("Level 44" = "Level 4+", "139" = "13+", "Leve14+.", "ofHigh"). */
function fixPre(pre, cat) {
  let p = String(pre || '').replace(/\s+/g, ' ').trim();
  if (!p) return p;
  // só no começo: "4th Level, …" (livros de 2014) fica como está
  p = p.replace(/^Leve[l1r]?\s*([0-9€]*)\s*[+*•]?\s*[.;,]?\s*/i, (m, n) => (cat === 'epicboon' || /^19/.test(n) ? 'Level 19+, ' : 'Level 4+, '))
    .replace(/\b13[0-9*•€](?=[\s,)]|$)/g, '13+')
    .replace(/\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) (?=(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\b)/g, '$1 or ')
    .replace(/\bSpel\/casting\b/g, 'Spellcasting')
    .replace(/Spellcasl?ting ?or ?Pact/gi, 'Spellcasting or Pact')
    .replace(/\bof(?=[A-Z])/g, 'of ')
    .replace(/hi[ée]her/g, 'higher')
    .replace(/\bfight armor\b/g, 'light armor')
    .replace(/\s+/g, ' ').trim()
    .replace(/,$/, '');
  return p;
}

/** Corrige uma lista de talentos (muda os objetos) e devolve a lista sem as entradas falsas. */
function fixFeats(feats) {
  const out = [];
  for (const f of feats) {
    if (/\d|:/.test(f.name) || NOT_FEATS.has(letters(f.name))) continue; // linhas do índice, cabeçalhos, créditos
    const name = fixName(f.name);
    if (/[.,]/.test(name)) continue; // "Gehenna. 344", "Bardic Inspiration, S9"
    f.name = name;
    f.id = slug(name);
    // "(Prerequisite: …)" quebrado em duas linhas: o fim ficou na 1ª linha do texto ("Dexterity 13+)", "Strike) Feat")
    const lines = String(f.text || '').split('\n');
    const first = lines[0] || '';
    if (lines.length > 1 && first.length < 45 && !/^You\b/.test(first) && !/\.$/.test(first) && /(\)|\bFeat|\bBackground)\s*$/.test(first)) {
      f.pre = `${f.pre || ''} ${first.replace(/\)\s*$/, '')}`.trim();
      f.text = lines.slice(1).join('\n');
    }
    if (f.src === PHB24 && PRE_PHB24[f.id]) f.pre = PRE_PHB24[f.id];
    else if (f.src === PHB24 && f.cat === 'epicboon') f.pre = L19;
    else if (f.src === PHB24 && f.cat === 'fightingstyle') f.pre = 'Fighting Style Feature';
    else f.pre = fixPre(f.pre, f.cat);
    out.push(f);
  }
  return out;
}

module.exports = { fixFeats, fixName, fixPre };

// uso direto: conserta um books.json já gerado
if (require.main === module) {
  const fs = require('fs');
  const path = require('path');
  const file = process.argv[2];
  if (!file) { console.error('Uso: node tools/dnd-import/feat-fix.js data/dnd/books.json'); process.exit(2); }
  const R = JSON.parse(fs.readFileSync(file, 'utf8'));
  const bak = path.join(path.dirname(file), 'books.antes-feat-fix.json');
  if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
  const before = R.feats.map((f) => `${f.name} [${f.pre || ''}]`);
  R.feats = fixFeats(R.feats);
  const after = new Set(R.feats.map((f) => `${f.name} [${f.pre || ''}]`));
  const changed = before.filter((x) => !after.has(x));
  fs.writeFileSync(file, JSON.stringify(R));
  console.log(`${changed.length} talentos corrigidos ou removidos; ${R.feats.length} ficaram. Cópia anterior: ${bak}`);
}

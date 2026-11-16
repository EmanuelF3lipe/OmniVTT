// Utilidades comuns aos extratores de D&D (texto vindo do pdftotext ou do OCR do Windows).
const fs = require('fs');

const ABIL = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
const AB3 = { str: 'str', dex: 'dex', con: 'con', int: 'int', wis: 'wis', cha: 'cha' };
const DTYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
const SKILLS = {
  acrobatics: 'dex', 'animal handling': 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int', insight: 'wis', intimidation: 'cha',
  investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha', religion: 'int', 'sleight of hand': 'dex', stealth: 'dex', survival: 'wis',
};
const CONDS = ['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];

/** Lê o texto e devolve páginas (separadas por \f no pdftotext ou <<<PAGE n>>> no OCR). */
function pages(file) {
  const raw = fs.readFileSync(file, 'utf8');
  if (raw.includes('<<<PAGE ')) return raw.split(/<<<PAGE \d+>>>\r?\n/).slice(1);
  return raw.split('\f');
}
/** Junta hifenização de fim de linha e normaliza aspas/traços. */
function clean(s) {
  return s
    .replace(/\r/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/­/g, '')
    .replace(/([a-z])-\n([a-z])/g, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/ +\n/g, '\n');
}
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (s) => { const n = parseInt(String(s).replace(/[−–—]/g, '-').replace(/\s+/g, ''), 10); return Number.isFinite(n) ? n : 0; };
const mod = (sc) => Math.floor((sc - 10) / 2);
const CR_XP = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
const crNum = (cr) => (cr === '1/8' ? 0.125 : cr === '1/4' ? 0.25 : cr === '1/2' ? 0.5 : +cr || 0);
const pbFor = (cr) => Math.max(2, Math.floor((Math.max(1, crNum(cr)) - 1) / 4) + 2);

/** Extrai a mecânica de um texto de ataque/efeito: rolagem de ataque, salvaguarda, dano. */
function mechanics(t) {
  const out = {};
  const s = t.replace(/[−–]/g, '-');
  let m;
  // 2024: "Melee Attack Roll: +9, reach 15 ft." · 2014: "Melee Weapon Attack: +9 to hit, reach 15 ft."
  if ((m = s.match(/(Melee or Ranged|Melee|Ranged)\s+(?:Weapon\s+|Spell\s+)?Attack(?: Roll)?:\s*([+-]\s?\d+)(?: to hit)?,?\s*(?:reach (\d+) ?(?:ft|feet)\.?)?(?:\s*or\s*)?(?:range (\d+)(?:\/(\d+))? ?(?:ft|feet))?/i))) {
    out.atk = { kind: m[1].toLowerCase().startsWith('melee or') ? 'both' : m[1].toLowerCase().startsWith('melee') ? 'melee' : 'ranged', bonus: num(m[2]) };
    if (m[3]) out.atk.reach = +m[3];
    if (m[4]) out.atk.range = [+m[4], m[5] ? +m[5] : +m[4]];
  }
  if ((m = s.match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw:\s*DC (\d+)/i)) || (m = s.match(/DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i))) {
    const ab = isNaN(+m[1]) ? m[1] : m[2], dc = isNaN(+m[1]) ? m[2] : m[1];
    out.save = { ab: ABIL[ab.toLowerCase()], dc: +dc, half: /half (?:as much )?damage/i.test(s) };
  }
  // dano: "12 (2d6 + 5) Bludgeoning damage" · também "(2d6 + 5) bludgeoning"
  const dmg = [];
  const re = /(?:(\d+)\s*)?\((\d+d\d+(?:\s*[+-]\s*\d+)?)\)\s*([A-Za-z]+)\s+damage/g;
  while ((m = re.exec(s))) {
    if (!DTYPES.includes(m[3].toLowerCase())) continue;
    const x = { d: m[2].replace(/\s+/g, ''), t: m[3].toLowerCase(), avg: m[1] ? +m[1] : undefined };
    // dano extra condicional ("plus 2 (1d4) Slashing damage if the attack roll had Advantage")
    const after = s.slice(re.lastIndex, re.lastIndex + 70).split(/[.;]/)[0];
    if (dmg.length && /\b(if|while|against|when|instead)\b/i.test(after)) x.cond = true;
    dmg.push(x);
  }
  if (!dmg.length) {
    const re2 = /(?:^|\s)(\d+)\s+([A-Za-z]+) damage/g; // dano fixo: "1 Piercing damage"
    while ((m = re2.exec(s))) if (DTYPES.includes(m[2].toLowerCase())) dmg.push({ d: m[1], t: m[2].toLowerCase(), avg: +m[1] });
  }
  if (dmg.length) out.dmg = dmg;
  if ((m = s.match(/\(Recharge (\d)(?:[–-]6)?\)/i))) out.recharge = +m[1];
  if ((m = s.match(/\((\d+)\/Day(?:[^)]*)?\)/i))) out.perDay = +m[1];
  return out;
}

/** Área: "20-foot-radius Sphere", "15-foot Cone", "Line 100 feet long and 5 feet wide", "30-foot Emanation". */
function area(t) {
  let m;
  const s = t.replace(/\n/g, ' ');
  if ((m = s.match(/(\d+)-foot-radius,? (?:(\d+)-foot-(?:high|tall) )?(Sphere|Cylinder|Emanation|Circle)/i))) return { shape: m[3].toLowerCase() === 'emanation' ? 'emanation' : m[3].toLowerCase() === 'cylinder' ? 'cylinder' : 'sphere', size: +m[1] };
  if ((m = s.match(/(\d+)-foot(?: |-)(Cone|Cube|Emanation|Sphere|Square)/i))) return { shape: m[2].toLowerCase() === 'square' ? 'cube' : m[2].toLowerCase(), size: +m[1] };
  if ((m = s.match(/Line (?:that is )?(\d+) feet long and (\d+) feet wide/i)) || (m = s.match(/(\d+)-foot-long,? (\d+)-foot-wide Line/i))) return { shape: 'line', size: +m[1], width: +m[2] };
  if ((m = s.match(/line (\d+) feet long and (\d+) feet wide/i))) return { shape: 'line', size: +m[1], width: +m[2] };
  if ((m = s.match(/(\d+)-foot (?:radius|cube)/i))) return { shape: /cube/i.test(m[0]) ? 'cube' : 'sphere', size: +m[1] };
  return null;
}

module.exports = { fs, ABIL, AB3, DTYPES, SIZES, SKILLS, CONDS, pages, clean, slug, num, mod, CR_XP, crNum, pbFor, mechanics, area };

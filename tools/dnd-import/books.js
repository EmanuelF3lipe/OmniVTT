// Extrai o conteúdo dos livros do anfitrião (texto do pdftotext/OCR) para data/dnd/books.json.
// Fica só no computador dele; o programa só embute o SRD 5.2.1.
const { fs, ABIL, DTYPES, SKILLS, CONDS, pages, clean, slug, num, mod, CR_XP, pbFor, mechanics, area } = require('./common');
const path = require('path');
const SP = path.resolve(__dirname, '..');
const OUT = process.argv[2] || path.join(SP, 'books.json');

// livro: arquivo de texto, nome, edição e o que extrair
const BOOKS = [
  { f: 'ocr/2014 Player_s Handbook.txt', n: "Player's Handbook (2014)", ed: '2014', core: 1, cls14: 1 },
  { f: 'dnd2/2014 Dungeon Masters Guide.txt', n: "Dungeon Master's Guide (2014)", ed: '2014', core: 1 },
  { f: 'ocr/2024 Dungeon Master_s Guide.txt', n: "Dungeon Master's Guide (2024)", ed: '2024', core: 1 },
  { f: 'ocr/2024 Monster Manual.txt', n: 'Monster Manual (2024)', ed: '2024', core: 1 },
  { f: 'dnd2/Mordenkainen Presents Monsters of the Multiverse - Dungeon  Dragons Book OCR .txt', n: 'Monsters of the Multiverse', ed: '2014', core: 1 },
  { f: "dnd2/Tasha_s Cauldron of Everything.txt", n: "Tasha's Cauldron of Everything", ed: '2014' },
  { f: "dnd2/Fizban_s Treasury Of Dragons.txt", n: "Fizban's Treasury of Dragons", ed: '2014' },
  { f: "dnd2/Explorer_s Guide To Wildemount.txt", n: "Explorer's Guide to Wildemount", ed: '2014' },
  { f: 'dnd2/Mythic Odysseys Of Theroes.txt', n: 'Mythic Odysseys of Theros', ed: '2014' },
  { f: 'dnd2/Eberron Rising from the last war.txt', n: 'Eberron: Rising from the Last War', ed: '2014', artificer14: 1 },
  { f: 'ocr/Eberron - Forge of the Artificer.txt', alt: 'dnd2/Eberron - Forge of the Artificer.txt', n: 'Eberron: Forge of the Artificer', ed: '2024', artificer24: 1 },
  { f: "dnd2/Spelljammer_s Guide Astral Adventure.txt", n: "Spelljammer: Astral Adventurer's Guide", ed: '2014' },
  { f: 'ocr/Planescape Adventures In The Multiverse.txt', alt: 'dnd2/Planescape Adventures In The Multiverse.txt', n: 'Planescape: Adventures in the Multiverse', ed: '2014' },
  { f: 'dnd2/A Curriculum of Chaos.txt', n: 'Strixhaven: A Curriculum of Chaos', ed: '2014' },
  { f: 'dnd2/Heroes of Faerun.txt', n: 'Forgotten Realms: Heroes of Faerûn', ed: '2024' },
  { f: 'dnd2/Heroes of the Borderlands.txt', n: 'Heroes of the Borderlands', ed: '2024' },
  { f: 'dnd2/UA2025+Updated+Subclasses.txt', n: 'Unearthed Arcana 2025 (Subclasses)', ed: '2024' },
  { f: "dnd2/Astarion_s Book of Hungers.txt", n: "Astarion's Book of Hungers", ed: '2024' },
  { f: 'dnd2/EE_PlayersCompanion_copy.txt', n: "Elemental Evil Player's Companion", ed: '2014' },
  { f: 'dnd2/Baldur_s Gate - Descent into Avernus.txt', n: "Baldur's Gate: Descent into Avernus", ed: '2014' },
  { f: 'ocr/Curse Of Strahd.txt', n: 'Curse of Strahd', ed: '2014' },
  { f: 'dnd2/Dragonlance Shadow of the Dragon Queen.txt', n: 'Dragonlance: Shadow of the Dragon Queen', ed: '2014' },
  { f: 'dnd2/Icewind Dale Rime Of The Frostmaiden.txt', n: 'Icewind Dale: Rime of the Frostmaiden', ed: '2014' },
  { f: 'ocr/lmop.txt', n: 'Lost Mine of Phandelver', ed: '2014' },
  { f: "ocr/Minsc and Boo_s Journal of Villainy.txt", n: "Minsc and Boo's Journal of Villainy", ed: '2014' },
  { f: 'dnd2/World of Warcraft Player Options-Dungeons & Dragons.txt', n: 'World of Warcraft: Player Options', ed: '2014' },
  { f: 'dnd2/World of Warcraft-Icecrown Citadel.txt', n: 'World of Warcraft: Icecrown Citadel', ed: '2014' },
  // livros acrescentados depois
  { f: "ocr/2024 Player_s Handbook.txt", alt: "dnd2/2024 Player_s Handbook.txt", n: "Player's Handbook (2024)", ed: '2024', core: 1 },
  { f: "dnd2/Xanathar_s Guide to Everything.txt", n: "Xanathar's Guide to Everything", ed: '2014' },
  { f: "dnd2/Volo_s Guide to Monsters.txt", n: "Volo's Guide to Monsters", ed: '2014' },
  { f: "dnd2/Mordenkainen_s Tome of Foes.txt", n: "Mordenkainen's Tome of Foes", ed: '2014' },
  { f: 'ocr/Sword Coast Adventures Guide.txt', n: "Sword Coast Adventurer's Guide", ed: '2014' },
  { f: 'dnd2/Guildmasters Guide to Ravnica.txt', n: "Guildmasters' Guide to Ravnica", ed: '2014' },
  { f: "dnd2/Van Richten’s Guide to Ravenloft.txt", n: "Van Richten's Guide to Ravenloft", ed: '2014' },
  { f: 'ocr/Bigby Presents Glory of the Giants.txt', n: 'Bigby Presents: Glory of the Giants', ed: '2014' },
  { f: 'dnd2/Acquisitions Incorporated.txt', n: 'Acquisitions Incorporated', ed: '2014' },
  { f: 'ocr/Mordenkainen_s Fiendish Folio, Volume 1.txt', n: "Mordenkainen's Fiendish Folio, Volume 1", ed: '2024' },
  { f: 'dnd2/Forgotten Realms - Adventures in Faerûn.txt', n: 'Forgotten Realms: Adventures in Faerûn', ed: '2024' },
  { f: 'dnd2/Ravenloft The Horrors Within.txt', n: 'Ravenloft: The Horrors Within', ed: '2024' },
  { f: 'ocr/Lorwyn - First Light.txt', alt: 'dnd2/Lorwyn - First Light.txt', n: 'Lorwyn: First Light', ed: '2024' },
  { f: 'dnd2/Out Of The Abyss.txt', n: 'Out of the Abyss', ed: '2014' },
  { f: 'dnd2/Princes Of The Apocalypse.txt', n: 'Princes of the Apocalypse', ed: '2014' },
  { f: 'ocr/Tales Of The Yawning Portal.txt', n: 'Tales from the Yawning Portal', ed: '2014' },
  { f: 'ocr/Waterdeep Dragon Heist.txt', n: 'Waterdeep: Dragon Heist', ed: '2014' },
  { f: 'ocr/Call of the Netherdeep.txt', n: 'Critical Role: Call of the Netherdeep', ed: '2014' },
  { f: 'ocr/One Grung Above.txt', n: 'One Grung Above', ed: '2014' },
  { f: 'ocr/Adventures in Space.txt', n: 'Spelljammer: Adventures in Space', ed: '2014' },
];

// ------------------------------------------------------------------ OCR
const digit = (s) => s.replace(/[lI|]/g, '1').replace(/[Oo]/g, '0').replace(/S/g, '5');
function fixOcr(s) {
  // dígitos separados pelo OCR nos campos do bloco ("Armor Class 1 4", "Hit Points 1 72 (l 5dl 2 + 75)", "CON 1 2 (+l )")
  s = s.replace(/\{([+\-])/g, '($1')
    .replace(/\b(Armor Class|Hit Points|STR|DEX|CON|INT|WIS|CHA|Challenge|AC|HP) ([1lI]) (\d)/g, '$1 1$3')
    .replace(/\(([lI1]) (\d)\s*d\s*([lI1]?) ?(\d)/g, (m, a, b, c, d) => `(1${b}d${c ? '1' : ''}${d}`)
    .replace(/(\d)d ?([lI1]) ?(\d)\b/g, '$1d1$3')
    .replace(/\(([lI1]) ?,(\d{3}) ?X ?P\)/g, '(1,$2 XP)').replace(/(\d) ?X P\)/g, '$1 XP)');
  return s
    .replace(/\b([0-9lIO]{0,3})d([0-9lIO]{1,3})\b/g, (m, a, b) => (/[0-9]/.test(a + b) || /^[lI]$/.test(a) ? digit(a) + 'd' + digit(b) : m))
    .replace(/\(\s*([+\-−–])\s*([0-9lIOS]{1,2})\s*\)/g, (m, sgn, n) => `(${sgn === '+' ? '+' : '-'}${digit(n)})`)
    .replace(/([+\-])([lIOS])(?=[\s,.;)]|$)/g, (m, sgn, n) => sgn + digit(n))
    .replace(/\b([lI])(\d)/g, '1$2').replace(/(\d)[lI]\b/g, '$11').replace(/(\d)O\b/g, '$10')
    .replace(/(\d) ,(\d{3})/g, '$1,$2').replace(/ft \./g, 'ft.').replace(/\s+([,.;:])/g, '$1')
    .replace(/\bRo\/\/:/g, 'Roll:').replace(/Attack Ro\/\//g, 'Attack Roll').replace(/\bfoot ?wide\b/g, 'foot-wide')
    .replace(/\b[Il] (action|bonus action|reaction|minute|hour|round|day)\b/g, '1 $1').replace(/-foo\w?radius/g, '-foot-radius').replace(/(\d+)-fooe?t?radius/g, '$1-foot-radius')
    .replace(/\(Recharge (\d)\s*[—–-]\s*6\)/g, '(Recharge $1–6)')
    .replace(/\((\d{1,2}) d(\d{1,3})/g, '($1d$2').replace(/\b(\d{1,2})d (\d{1,3})\b/g, '$1d$2');
}
// nomes conhecidos (SRD) para consertar erros de OCR nos títulos
const SRD = JSON.parse(fs.readFileSync(path.join(__dirname, 'srd.json'), 'utf8'));
const letters = (s) => s.toLowerCase().replace(/[^a-z]/g, '');
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function fixName(name, known) {
  const k = letters(name);
  if (known.has(k)) return known.get(k);
  if (k.length < 6) return name;
  let best = null, bd = 99;
  for (const [kk, nm] of known) { const dd = lev(k, kk); if (dd < bd) { bd = dd; best = nm; } }
  return bd <= (k.length > 12 ? 3 : 2) ? best : name;
}
const KNOWN_SPELLS = new Map(SRD.spells.map((s) => [letters(s.name), s.name]));
const SPELL_CLS = new Map(SRD.spells.map((s) => [letters(s.name), s.cls]));
const KNOWN_MONS = new Map(SRD.monsters.map((s) => [letters(s.name), s.name]));
const KNOWN_SPECIES = new Map(['Aarakocra', 'Aasimar', 'Astral Elf', 'Autognome', 'Bugbear', 'Centaur', 'Changeling', 'Deep Gnome', 'Duergar', 'Eladrin', 'Fairy', 'Firbolg', 'Genasi', 'Air Genasi', 'Earth Genasi', 'Fire Genasi', 'Water Genasi', 'Giff', 'Githyanki', 'Githzerai', 'Goblin', 'Goliath', 'Hadozee', 'Harengon', 'Hobgoblin', 'Kalashtar', 'Kender', 'Kenku', 'Kobold', 'Leonin', 'Lizardfolk', 'Loxodon', 'Minotaur', 'Orc', 'Owlin', 'Plasmoid', 'Satyr', 'Sea Elf', 'Shadar-kai', 'Shifter', 'Simic Hybrid', 'Tabaxi', 'Thri-kreen', 'Tortle', 'Triton', 'Vedalken', 'Verdan', 'Warforged', 'Yuan-ti', 'Hollow One', 'Pallid Elf', 'Dhampir', 'Hexblood', 'Reborn', 'Dragonborn', 'Dwarf', 'Elf', 'Gnome', 'Half-Elf', 'Half-Orc', 'Halfling', 'Human', 'Tiefling', 'Gith', 'Grung', 'Feral Tiefling', 'Locathah', 'Dracthyr', 'Draenei', 'Earthen', 'Forsaken', 'Haranir', 'Mechagnome', 'Pandaren', 'Tauren', 'Troll', 'Vulpera', 'Worgen', 'Night Elf', 'Blood Elf', 'Nightborne', 'Void Elf', 'Lightforged Draenei', 'Dark Iron Dwarf', 'Kul Tiran', 'Zandalari Troll', "Mag'har Orc", 'Highmountain Tauren', 'Verdan', 'Svirfneblin', 'Ghostwise Halfling', 'Tiefling Variant', 'Gith', 'Firbolg', 'Kenku', 'Tabaxi', 'Triton', 'Lizardfolk', 'Orc of Exandria', 'Leonin', 'Grung', 'Kobold', 'Plasmoid'].map((n) => [letters(n), n]));
// antecedentes oficiais (para consertar títulos quebrados pelo OCR)
const KNOWN_BG = new Map(['Acolyte', 'Charlatan', 'Criminal', 'Spy', 'Entertainer', 'Gladiator', 'Folk Hero', 'Guild Artisan', 'Guild Merchant', 'Hermit', 'Noble', 'Knight', 'Outlander', 'Sage', 'Sailor', 'Pirate', 'Soldier', 'Urchin',
  'City Watch', 'Investigator', 'Clan Crafter', 'Cloistered Scholar', 'Courtier', 'Faction Agent', 'Far Traveler', 'Inheritor', 'Knight of the Order', 'Mercenary Veteran', 'Urban Bounty Hunter', 'Uthgardt Tribe Member', 'Waterdhavian Noble',
  'Azorius Functionary', 'Boros Legionnaire', 'Dimir Operative', 'Golgari Agent', 'Gruul Anarch', 'Izzet Engineer', 'Orzhov Representative', 'Rakdos Cultist', 'Selesnya Initiate', 'Simic Scientist',
  'Haunted One', 'Giant Foundling', 'Rune Carver', 'Athlete', 'House Agent', 'Grinner', 'Volstrucker Agent', 'Lorehold Student', 'Prismari Student', 'Quandrix Student', 'Silverquill Student', 'Witherbloom Student',
  'Astral Drifter', 'Wildspacer', 'Gate Warden', 'Planar Philosopher', 'Knight of Solamnia', 'Mage of High Sorcery', 'Faceless', 'Feylost', 'Witchlight Hand', 'Celebrity Adventurer\'s Scion', 'Failed Merchant', 'Gambler', 'Plaintiff', 'Rival Intern',
  'Artisan', 'Farmer', 'Guard', 'Guide', 'Merchant', 'Scribe', 'Wayfarer', 'Black Fist Double Agent', 'Dragon Casualty', 'Iron Route Bandit', 'Phlan Insurgent', 'Stojanow Prisoner', 'Ticket Master', 'Harborfolk', 'Mulmaster Aristocrat', 'Cormanthor Refugee',
  'Chondathan Freebooter', 'Dead Magic Dweller', 'Dragon Cultist', 'Emerald Enclave Caretaker', 'Flaming Fist Mercenary', 'Genie Touched', 'Harper Recruit', 'Ice Fisher', 'Knight of the Gauntlet', "Lords' Alliance Vassal", 'Moonwell Pilgrim', 'Mulhorandi Tomb Raider', 'Mythalkeeper', 'Purple Dragon Squire', 'Rashemi Wanderer', 'Spellfire Initiate', 'Zhentarim Mercenary',
  'Carouser', 'Vampire Devotee', 'Vampire Survivor', 'Lorwyn Expert', 'Shadowmoor Expert'].map((n) => [letters(n), n]));
// magias de 2014 que não estão no SRD 5.2 (nomes do Livro do Jogador 2014)
for (const n of ['Arcane Gate', 'Aura of Purity', "Bigby's Hand", 'Clone', 'Conjure Animals', 'Contingency', 'Destructive Wave', "Drawmij's Instant Summons", 'Goodberry', 'Guardian of Faith', 'Hex', 'Hypnotic Pattern', 'Magic Jar', 'Magic Missile', 'Maze', 'Phantasmal Killer', 'Power Word Heal', 'Staggering Smite', 'Thunderous Smite', 'Wrathful Smite', 'Branding Smite', 'Blinding Smite', 'Searing Smite', 'Ensnaring Strike', 'Hail of Thorns', 'Lightning Arrow', 'Conjure Barrage', 'Conjure Volley', 'Swift Quiver', 'Grasping Vine', "Hunter's Mark", 'Witch Bolt', 'Armor of Agathys', 'Arms of Hadar', 'Hunger of Hadar', 'Crown of Madness', 'Feign Death', 'Friends', 'Beast Sense', 'Compelled Duel', 'Cordon of Arrows', 'Chromatic Orb', 'Telepathy', 'Tsunami', 'Storm of Vengeance', 'Circle of Power', 'Dominate Beast', 'Elemental Weapon', 'Find Greater Steed', 'Holy Aura', 'Mordenkainen\'s Faithful Hound', 'Mordenkainen\'s Magnificent Mansion', 'Mordenkainen\'s Private Sanctum', 'Mordenkainen\'s Sword']) KNOWN_SPELLS.set(letters(n), n);
const HEADS = { ACTIONS: 'actions', 'BONUS ACTIONS': 'bonus', REACTIONS: 'reactions', 'LEGENDARY ACTIONS': 'legendary', 'MYTHIC ACTIONS': 'mythic', TRAITS: 'traits', 'LAIR ACTIONS': 'lair' };
function headKey(line) {
  const t = line.replace(/\s+/g, '').toUpperCase();
  for (const [k, v] of Object.entries(HEADS)) if (t === k.replace(/\s+/g, '')) return v;
  return null;
}
function loadBook(file) {
  const L = [];
  pages(path.join(SP, file)).forEach((pg, i) => {
    for (let ln of clean(pg).split('\n')) {
      ln = ln.trim();
      if (!ln || /^\d{1,3}$/.test(ln)) continue;
      const t = fixOcr(ln);
      let m = t.match(/^([A-Z][A-Z'’ \-\/]{2,40}?) ((?:\d(?:st|nd|rd|th)-level [a-z]+|[A-Za-z]+ cantrip)(?: \(ritual\))?)$/);
      if (!m) m = t.match(/^([A-Z][A-Z'’ \-]{2,40}?) (\d{1,2}(?:st|nd|rd|th)-level .+ feature)$/);
      if (m) { L.push({ t: m[1].trim(), p: i + 1 }); L.push({ t: m[2], p: i + 1 }); continue; }
      L.push({ t, p: i + 1 });
    }
  });
  // rodapés de página ("CHAPTER 1 I CHARACTER OPTIONS", "58 } CHAPTER 2 | ...")
  const out = L.filter((x) => !/^(\d+\s*[}|]?\s*)?CHAPTER \d+\s*[I|l1]\s+[A-Z]/.test(x.t) && !/[|}] CHAPTER \d+ [|]/.test(x.t));
  for (let i = 0; i < out.length - 1; i++) if (/[a-z]-$/.test(out[i].t) && /^[a-z]/.test(out[i + 1].t)) { out[i].t = out[i].t.slice(0, -1) + out[i + 1].t; out.splice(i + 1, 1); i--; }
  return out;
}
const title = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\-(])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Of|The|And|In|On|A|An|To|With|From|For)\b/g, (w, x, i) => (i ? w.toLowerCase() : w)) : s).replace(/\s+/g, ' ').trim();
const SMALL = new Set(['of', 'the', 'a', 'an', 'and', 'or', 'in', 'on', 'to', 'with', 'from', 'for', 'by', 'at', 'into']);
function entryName(line) {
  const m = line.match(/^([A-Z][^.:]{0,70}?(?: \([^)]*\))?)[.,]\s+(.*)$/);
  if (!m) return null;
  const nm = m[1].replace(/\([^)]*\)/g, '').trim();
  if (!nm || nm.split(/\s+/).length > 9) return null;
  const ok = nm.split(/\s+/).every((w, k) => /^[A-Z0-9'"]/.test(w) || (k > 0 && SMALL.has(w)) || /^[+-]?\d/.test(w) || /^[a-z]+-[A-Z]/.test(w));
  return ok ? { n: m[1].trim(), t: m[2] } : null;
}

// ------------------------------------------------------------------ monstros
const reSize = /^(Tiny|Small|Medium|Large|Huge|Gargantuan)(?: or (?:Tiny|Small|Medium|Large|Huge))?\s+([A-Za-z][A-Za-z ]*?)(?:\s?\(([^)]*)\))?\s?,\s?([A-Za-z][A-Za-z ,()]*)$/i;
function speedParse(s) {
  const o = {};
  const w = s.match(/^(\d+) ?ft/); if (w) o.walk = +w[1];
  for (const k of ['burrow', 'climb', 'fly', 'swim']) { const m = s.match(new RegExp(`${k} (\\d+) ?ft\\.?( \\(hover\\))?`, 'i')); if (m) { o[k] = +m[1]; if (m[2]) o.hover = true; } }
  if (!Object.keys(o).length) o.walk = 0;
  return o;
}
function parseMonsters(L, book) {
  const T = L.map((x) => x.t);
  const out = [];
  const starts = [];
  for (let i = 1; i < T.length - 2; i++) {
    if (!reSize.test(T[i])) continue;
    const look = T.slice(i + 1, i + 5).join(' ');
    if (!/\b(Armor Class|AC) ?\d/.test(look)) continue;
    // nome: linha anterior (às vezes o nome se repete)
    let k = i - 1;
    if (!T[k] || T[k].length > 60 || /[.:]$/.test(T[k])) continue;
    starts.push([k, i]);
  }
  starts.forEach(([s, sl], idx) => {
    const end = Math.min(idx + 1 < starts.length ? starts[idx + 1][0] : T.length, sl + 120);
    let rawN = T[s].replace(/[^A-Za-z' ,()\-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!rawN || /^[a-z]/.test(rawN) || /^chapter/i.test(rawN) || rawN.replace(/[^A-Za-z]/g, '').length < 3 || rawN.split(' ').length > 6 || rawN.length > 40) return;
    // letras soltas do OCR ("C Ore Spawn") e caixa misturada ("HusK ZOMBIE")
    rawN = rawN.replace(/\b([A-Z]) ([a-z]{2,})/g, '$1$2').replace(/\b([A-Za-z]) ([A-Z]{2,})/g, '$1$2');
    if (/[a-z][A-Z]/.test(rawN) || (rawN.match(/[A-Z]/g) || []).length > rawN.split(' ').length + 1) rawN = rawN.toUpperCase();
    let name = title(rawN);
    if (!name || name.length < 3) return;
    name = fixName(name.replace(/\bDracon\b/g, 'Dragon').replace(/\bNaca\b/g, 'Naga').replace(/\bCiant\b/g, 'Giant').replace(/\bCoblin\b/g, 'Goblin').replace(/\bCnoll\b/g, 'Gnoll'), KNOWN_MONS);
    const sm = T[sl].match(reSize);
    const mo = { id: slug(name), name, size: sm[1].toLowerCase(), type: title(sm[2].trim()) + (sm[3] ? ` (${sm[3].trim()})` : ''), align: title(sm[4].trim()), src: book.n, ed: book.ed, page: L[s].p };
    // cabeçalho até o primeiro traço/seção
    let j = sl + 1;
    const head = [];
    while (j < end && head.length < 30) {
      const ln = T[j];
      if (headKey(ln) || (/^(Challenge|CR) /.test(ln) === false && entryName(ln) && /Challenge|CR \d|Proficiency Bonus|PB \+/.test(head.join(' ')))) break;
      head.push(ln);
      j++;
      if (/Proficiency Bonus \+\d|; PB \+\d\)|Challenge [\d/]+ \([\d,]+ XP\)\s*$/.test(ln) && !/Proficiency Bonus/.test(T[j] || '')) break;
    }
    let H = head.join(' ').replace(/\b(MOD|SAVE)\b/g, ' ').replace(/[−–]/g, '-').replace(/\b(STR|DEX|CON|INT|WIS|CHA|Str|Dex|Con|Int|Wis|Cha)(\d)/g, '$1 $2').replace(/\bAC(\d)/g, 'AC $1').replace(/\s+/g, ' ');
    let m;
    if ((m = H.match(/\b(?:Armor Class|AC) (\d+)(?: ?\(([^)]+)\))?/))) { mo.ac = +m[1]; if (m[2]) mo.acNote = m[2]; }
    if ((m = H.match(/\b(?:Hit Points|HP) (\d+)(?: ?\(([^)]+)\))?/))) { mo.hp = +m[1]; mo.hd = (m[2] || '').replace(/\s+/g, ''); }
    if ((m = H.match(/Speed (.+?)(?= STR\b| Str \d| Initiative| HP \d|$)/))) mo.speed = speedParse(m[1]);
    if ((m = H.match(/Initiative ([+-]\d+)/))) mo.init = +m[1];
    // atributos: formato 2014 "STR DEX ... 16 (+3) 12 (+1)..." ou 2024 "Str 16 +3 +3"
    const pairs = [...H.matchAll(/\b(\d{1,2}) ?\(([+-]\d{1,2})\)/g)];
    if (pairs.length >= 6) { ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach((k, q) => (mo[k] = +pairs[q][1])); }
    else {
      // 2024: "STR 25 +7 +7 DEX 9 -1 +3 CON23 +6 +10 INT 10 +0 +0 14 +2 +2 CHA 13" (rótulo pode faltar: segue a ordem)
      const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
      const a0 = H.search(/\b(STR|Str)\b/);
      const seg = (a0 >= 0 ? H.slice(a0) : H).split(/\b(?:Skills|Saving Throws|Vulnerabilities|Resistances|Immunities|Senses|Languages|Gear|CR)\b/)[0];
      const tk = seg.split(' ').filter(Boolean);
      let idx = 0;
      for (let q = 0; q < tk.length && idx < 6; q++) {
        const lab = AB.indexOf(tk[q].toLowerCase());
        if (lab >= 0) { idx = lab; continue; }
        if (/^\d{1,2}$/.test(tk[q]) && +tk[q] >= 1 && +tk[q] <= 30) {
          const k = AB[idx];
          if (mo[k] == null) {
            mo[k] = +tk[q];
            if (/^[+-]\d+$/.test(tk[q + 1] || '') && /^[+-]\d+$/.test(tk[q + 2] || '') && +tk[q + 1] === mod(+tk[q])) { if (+tk[q + 2] !== mod(+tk[q])) (mo.saves ||= {})[k] = +tk[q + 2]; q += 2; }
            idx++;
          }
        }
      }
    }
    for (const k of ['str', 'dex', 'con', 'int', 'wis', 'cha']) if (!(mo[k] > 0 && mo[k] <= 30)) mo[k] = 10;
    // a coluna da direita (salvaguardas, sentidos, ND…) às vezes vem depois das ações: junta essas linhas ao cabeçalho
    const FIELD = /^(Saving Throws|Skills|Damage Vulnerabilities|Damage Resistances|Damage Immunities|Condition Immunities|Senses|Languages|Challenge|Proficiency Bonus)\b/;
    const extra = [];
    for (let q = j; q < end; q++) if (FIELD.test(T[q])) { extra.push(T[q]); if (/^Damage (Resistances|Immunities)/.test(T[q]) && /^[a-z]/.test(T[q + 1] || '')) extra.push(T[q + 1]); }
    if (extra.length && !/\b(Challenge|CR) \d/.test(H)) H += ' ' + extra.join(' ').replace(/\s+/g, ' ');
    const fld = (k) => (H.match(new RegExp(`\\b${k} (.+?)(?= (?:Saving Throws|Skills|Damage Vulnerabilities|Damage Resistances|Damage Immunities|Condition Immunities|Vulnerabilities|Resistances|Immunities|Gear|Senses|Languages|Challenge|CR|Proficiency Bonus) |$)`)) || [])[1];
    const sv = fld('Saving Throws');
    if (sv) for (const x of sv.split(/,\s*/)) { const q = x.match(/^(Str|Dex|Con|Int|Wis|Cha)\w* ([+-]\d+)/i); if (q) (mo.saves ||= {})[q[1].toLowerCase()] = +q[2]; }
    const sk = fld('Skills');
    if (sk) { mo.skills = {}; for (const x of sk.split(/,\s*/)) { const q = x.match(/^([A-Za-z ]+?) ([+-]\d+)/); if (q && SKILLS[q[1].toLowerCase().trim()] != null) mo.skills[q[1].toLowerCase().trim()] = +q[2]; } }
    const list = (s) => (s || '').toLowerCase().replace(/;.*$/, '');
    const vu = fld('Damage Vulnerabilities') || fld('Vulnerabilities'); if (vu) mo.vuln = list(vu);
    const rs = fld('Damage Resistances') || fld('Resistances'); if (rs) mo.res = list(rs);
    const im = fld('Damage Immunities') || fld('Immunities'); if (im) mo.imm = list(im);
    const ci = fld('Condition Immunities') || (im && im.includes(';') ? im.split(';')[1] : '');
    if (ci) mo.cimm = ci.toLowerCase().split(/,\s*|\s+and\s+/).map((x) => x.trim()).filter((x) => CONDS.includes(x));
    const se = fld('Senses'); if (se) { mo.senses = se.replace(/[;,]?\s*passive Perception \d+/i, '').trim(); const pp = se.match(/passive Perception (\d+)/i); if (pp) mo.pp = +pp[1]; }
    const la = fld('Languages'); if (la) mo.langs = la;
    if ((m = H.match(/\b(?:Challenge|CR) (\d+\/\d+|\d+) \((?:XP )?([\d,]+)/))) { mo.cr = m[1]; mo.xp = num(m[2].replace(/,/g, '')); }
    else mo.cr = '0';
    if (!CR_XP[mo.cr]) mo.cr = '0';
    mo.xp ||= CR_XP[mo.cr] || 0;
    mo.pb = (H.match(/(?:Proficiency Bonus|PB) \+(\d)/) || [])[1] ? +(H.match(/(?:Proficiency Bonus|PB) \+(\d)/))[1] : pbFor(mo.cr);
    if (!mo.pp) mo.pp = 10 + (mo.skills?.perception ?? mod(mo.wis));
    if (mo.init == null) mo.init = mod(mo.dex);
    // seções (traços antes da primeira seção)
    let sec = 'traits', cur = null, cont = 0;
    mo.traits = [];
    for (; j < end; j++) {
      let ln = T[j];
      const hk = headKey(ln);
      if (hk) { sec = hk; mo[sec] ||= []; cur = null; continue; }
      // "ACTIONS Mace. Melee..." (título grudado)
      const g = ln.match(/^(A ?C ?T ?I ?O ?N ?S|R ?E ?A ?C ?T ?I ?O ?N ?S|B ?O ?N ?U ?S A ?C ?T ?I ?O ?N ?S|L ?E ?G ?E ?N ?D ?A ?R ?Y A ?C ?T ?I ?O ?N ?S)\s+(.*)$/);
      if (g) { const hk2 = headKey(g[1]); if (hk2) { sec = hk2; mo[sec] ||= []; cur = null; ln = g[2]; } }
      if (FIELD.test(ln)) { cur = null; continue; }
      if (cur && /^[a-z]/.test(ln) && /^Damage (Resistances|Immunities)/.test(T[j - 1] || '')) continue;
      if (sec === 'legendary' && /can take \d legendary actions|Legendary Action Uses: (\d+)/i.test(ln) && !cur) { mo.legUses = +((ln.match(/can take (\d)|Uses: (\d+)/i) || [])[1] || (ln.match(/Uses: (\d+)/) || [])[1] || 3); mo.legText = ln; continue; }
      const en = entryName(ln);
      if (en) { cur = { n: en.n, t: en.t }; (mo[sec] ||= []).push(cur); cont = 0; continue; }
      if (!cur) continue;
      // fim do bloco: título em caixa alta ou texto corrido longo demais
      if (/^[A-Z][A-Z' ]{6,}$/.test(ln) && !headKey(ln)) break;
      if (++cont > 6) break;
      cur.t += '\n' + ln;
    }
    for (const k of ['traits', 'actions', 'bonus', 'reactions', 'legendary', 'mythic', 'lair']) for (const x of mo[k] || []) { const mc = mechanics(x.n + '. ' + x.t); if (Object.keys(mc).length) x.m = mc; const ar = area(x.t); if (ar) x.area = ar; }
    if (!mo.legUses && mo.legendary?.length) mo.legUses = 3;
    if (mo.hp && mo.ac && (mo.actions?.length || mo.traits?.length)) out.push(mo);
  });
  return out;
}

// ------------------------------------------------------------------ magias
const SCH = 'abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation';
const re14 = new RegExp(`^(?:(\\d)(?:st|nd|rd|th)-level (${SCH})|(${SCH}) cantrip)( \\(ritual\\))?$`, 'i');
const re24 = new RegExp(`^(?:Level (\\d) (${SCH})|(${SCH}) Cantrip) \\((.*)$`, 'i');
function parseSpells(L, book) {
  const T = L.map((x) => x.t);
  const out = [];
  const isHead = (k) => k + 1 < T.length && (re14.test(T[k + 1]) || re24.test(T[k + 1])) && T[k].length < 45 && !/[.:,]$/.test(T[k]) && /^[A-Z]/.test(T[k]);
  for (let i = 0; i < T.length; i++) {
    if (!isHead(i)) continue;
    let raw = T[i].replace(/[^A-Za-z' \-/]/g, (c) => (c === '1' ? 'I' : c === '0' ? 'O' : ''));
    if ((raw.match(/\b[A-Z]{3,}\b/g) || []).length >= 1) raw = raw.toUpperCase();
    const name = fixName(title(raw), KNOWN_SPELLS);
    let lv = T[i + 1], j = i + 2;
    let cls = [];
    let m = lv.match(re14), lvl, school, ritual = false;
    if (m) { lvl = m[1] ? +m[1] : 0; school = (m[2] || m[3]).toLowerCase(); ritual = !!m[4]; }
    else {
      while (!lv.includes(')') && j < T.length && j < i + 5) lv += ' ' + T[j++];
      m = lv.match(re24);
      lvl = m[1] ? +m[1] : 0; school = (m[2] || m[3]).toLowerCase();
      cls = m[4].replace(/\).*$/, '').split(/,\s*/).map((x) => x.trim()).filter(Boolean);
    }
    let hd = '';
    let guard = 0;
    while (j < T.length && !/Duration:/i.test(hd) && guard++ < 8) hd += (hd ? ' ' : '') + T[j++];
    if (!/Casting Time/i.test(hd)) continue;
    const body = [];
    while (j < T.length && !isHead(j) && body.length < 60) {
      if (/^(CHAPTER|APPENDIX) [0-9A-Z]+:/.test(T[j])) break;
      body.push(T[j++]);
    }
    const g = (k, nx) => (hd.replace(/Casting Time[;:]/i, 'Casting Time:').match(new RegExp(`${k}[:;]\\s*(.*?)\\s*(?:${nx}[:;]|$)`, 'i')) || [])[1] || '';
    const time = g('Casting Time', 'Range'), range = g('Range', 'Components'), comp = g('Components', 'Duration'), dur = g('Duration', '\\$\\$');
    let text = body.join('\n');
    let higher = '';
    const hm = text.match(/\n?(At Higher Levels|Using a Higher-Level Spell Slot|Cantrip Upgrade)\.\s*([\s\S]*)$/);
    if (hm) { higher = hm[2].trim(); text = text.slice(0, hm.index).trim(); }
    const s = { id: slug(name), name, lvl, school, cls, time: time.replace(/\s*or Ritual/i, ''), ritual: ritual || /Ritual/i.test(time), range, comp: { v: /\bV\b/.test(comp), s: /\bS\b/.test(comp), m: (comp.match(/M \((.*)\)/) || [])[1] || (/\bM\b/.test(comp) ? '—' : '') }, dur: dur.replace(/^Concentration,\s*/i, ''), conc: /^Concentration/i.test(dur), text, higher, src: book.n, ed: book.ed, page: L[i].p };
    Object.assign(s, spellMech(s));
    out.push(s);
  }
  return out;
}
function spellMech(s) {
  const t = s.text;
  const o = {};
  let m;
  if ((m = t.match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i))) o.save = ABIL[m[1].toLowerCase()];
  if ((m = t.match(/\b(melee|ranged) spell attack/i))) o.atk = m[1].toLowerCase();
  if (o.save && /half as much damage|half damage/i.test(t)) o.half = true;
  const dmg = [];
  const re = /(\d+d\d+(?:\s*\+\s*\d+)?)\s+(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)\s+damage/gi;
  while ((m = re.exec(t)) && dmg.length < 3) dmg.push({ d: m[1].replace(/\s+/g, ''), t: m[2].toLowerCase() });
  if (dmg.length) o.dmg = dmg;
  if ((m = t.match(/regains? (?:a number of )?hit points equal to (\d+d\d+)(\s*\+?\s*(?:plus )?your spellcasting ability modifier)?/i)) || (m = t.match(/regains? (\d+d\d+)(\s*\+\s*your spellcasting ability modifier)? hit points/i))) o.heal = { d: m[1], mod: !!m[2] };
  const ar = area(t); if (ar) o.area = ar;
  if ((m = s.higher.match(/increases by (\d+d\d+) for each (?:spell )?slot level above/i))) o.up = m[1];
  if (s.lvl === 0 && (m = (s.higher + ' ' + t).match(/increases by (\d+d\d+) when you reach (?:5th|levels? 5)/i))) o.scale = m[1];
  return o;
}
/** Listas de magias por classe ("BARD SPELLS" + nomes). */
function parseSpellLists(L) {
  const T = L.map((x) => x.t);
  const map = {};
  const CL = ['artificer', 'bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'];
  let cur = null, n = 0;
  const reInline = /([A-Z][A-Za-z'’\- ]{2,40}?)\s*\((?:abj|conj|div|ench|evoc|illus|necro|trans)[a-z.]*(?:,\s*ritual)?\)/gi;
  for (const ln of T) {
    const m = ln.match(/^(ARTIFICER|BARD|CLERIC|DRUID|PALADIN|RANGER|SORCERER|WARLOCK|WIZARD) SPELL(?:S| LIST)$/i);
    if (m) { cur = m[1].toLowerCase(); n = 0; continue; }
    if (!cur) continue;
    if (/^SPELL DESCRIPTIONS$/i.test(ln) || /^CHAPTER/i.test(ln) || ++n > 400) { cur = null; continue; }
    if (/^(CANTRIPS|\d(ST|ND|RD|TH) LEVEL)/i.test(ln)) continue;
    const inl = [...ln.matchAll(reInline)];
    if (inl.length) { for (const x of inl) (map[letters(x[1])] ||= new Set()).add(cur); continue; }
    for (const part of ln.split(/\s{2,}|\t/)) {
      const nm = part.replace(/\s*\((ritual|R|C|dunamancy)\)\s*$/i, '').replace(/[*†‡]+$/, '').trim();
      if (nm.length > 2 && nm.length < 40 && /^[A-Z]/.test(nm) && !/[.:]$/.test(nm)) (map[letters(nm)] ||= new Set()).add(cur);
    }
  }
  return map;
}

// ------------------------------------------------------------------ itens mágicos
const reItem = /^(Armor|Weapon|Wondrous item|Potion|Ring|Rod|Scroll|Staff|Wand)(?: ?\(([^)]*)\))?,\s*((?:very rare|common|uncommon|rare|legendary|artifact|varies|rarity varies|rarity by figurine)[^]*?)$/i;
function parseItems(L, book) {
  const T = L.map((x) => x.t);
  const out = [];
  const starts = [];
  for (let i = 1; i < T.length - 1; i++) if (reItem.test(T[i]) && T[i - 1].length < 60 && /^[A-Z]/.test(T[i - 1]) && !/[.:,]$/.test(T[i - 1])) starts.push(i - 1);
  starts.forEach((s, k) => {
    const e = Math.min(k + 1 < starts.length ? starts[k + 1] : T.length, s + 60);
    const m = T[s + 1].match(reItem);
    const body = [];
    for (let j = s + 2; j < e; j++) { if (/^(CHAPTER|APPENDIX) [0-9A-Z]+:/.test(T[j])) break; body.push(T[j]); }
    const rar = m[3];
    const name = title(T[s]);
    out.push({ id: slug(name), name, cat: m[1].toLowerCase(), sub: m[2] || '', rarity: ((rar.match(/very rare|uncommon|common|rare|legendary|artifact|varies/i) || [''])[0]).toLowerCase(), attune: /requires attunement/i.test(rar) ? ((rar.match(/requires attunement by ([^)]+)/i) || [])[1] || true) : false, text: body.join('\n'), src: book.n, ed: book.ed, page: L[s].p, bonus: (name.match(/\+(\d)/) || [])[1] ? +(name.match(/\+(\d)/))[1] : undefined });
  });
  return out;
}

// ------------------------------------------------------------------ talentos
const FEATS14 = ['Alert', 'Athlete', 'Actor', 'Charger', 'Crossbow Expert', 'Defensive Duelist', 'Dual Wielder', 'Dungeon Delver', 'Durable', 'Elemental Adept', 'Grappler', 'Great Weapon Master', 'Healer', 'Heavily Armored', 'Heavy Armor Master', 'Inspiring Leader', 'Keen Mind', 'Lightly Armored', 'Linguist', 'Lucky', 'Mage Slayer', 'Magic Initiate', 'Martial Adept', 'Medium Armor Master', 'Mobile', 'Moderately Armored', 'Mounted Combatant', 'Observant', 'Polearm Master', 'Resilient', 'Ritual Caster', 'Savage Attacker', 'Sentinel', 'Sharpshooter', 'Shield Master', 'Skilled', 'Skulker', 'Spell Sniper', 'Tavern Brawler', 'Tough', 'War Caster', 'Weapon Master',
  'Artificer Initiate', 'Chef', 'Crusher', 'Eldritch Adept', 'Fey Touched', 'Fighting Initiate', 'Gunner', 'Metamagic Adept', 'Piercer', 'Poisoner', 'Shadow Touched', 'Skill Expert', 'Slasher', 'Telekinetic', 'Telepathic',
  'Gift of the Chromatic Dragon', 'Gift of the Gem Dragon', 'Gift of the Metallic Dragon', 'Strixhaven Initiate', 'Strixhaven Mascot', 'Aberrant Dragonmark', 'Adept of the Black Robes', 'Adept of the Red Robes', 'Adept of the White Robes', 'Divinely Favored', 'Knight of the Crown', 'Knight of the Rose', 'Knight of the Sword', 'Squire of Solamnia',
  'Agent of Order', 'Baleful Scion', 'Cohort of Chaos', 'Outlands Envoy', 'Planar Wanderer', 'Scion of the Outer Planes', 'Cartomancer', 'Svirfneblin Magic', 'Ember of the Fire Giant', 'Fury of the Frost Giant', 'Guile of the Cloud Giant', 'Keenness of the Stone Giant', 'Rune Shaper', 'Soul of the Storm Giant', 'Strike of the Giants', 'Vigor of the Hill Giant', 'Elemental Touched', 'Dragon Fear', 'Dragon Hide', 'Drow High Magic', 'Dwarven Fortitude', 'Elven Accuracy', 'Fade Away', 'Fey Teleportation', 'Flames of Phlegethos', 'Infernal Constitution', 'Orcish Fury', 'Prodigy', 'Second Chance', 'Squat Nimbleness', 'Wood Elf Magic', 'Bountiful Luck'];
const featKey = (s) => s.toLowerCase().replace(/[^a-z]/g, '');
const FEATSET = new Map(FEATS14.map((n) => [featKey(n), n]));
function parseFeats(L, book) {
  const T = L.map((x) => x.t);
  const out = [];
  // 2024: "Nome" + "Origin Feat" / "General Feat (Prerequisite: …)"
  const reCat = /^(Origin|General|Fighting Style|Epic Boon|Dragonmark) Feat(?: \((Prerequisite: [^)]*)\)?)?/i;
  for (let i = 1; i < T.length - 1; i++) {
    if (book.ed === '2024' && reCat.test(T[i]) && T[i - 1].length < 45 && !/[.:,]$/.test(T[i - 1]) && /^[A-Z]/.test(T[i - 1])) {
      const m = T[i].match(reCat);
      const body = [];
      for (let j = i + 1; j < Math.min(T.length, i + 40); j++) { if (reCat.test(T[j + 1] || '') && T[j].length < 45) break; if (/^(CHAPTER|APPENDIX) [0-9A-Z]+:/.test(T[j])) break; body.push(T[j]); }
      const name = title(T[i - 1]);
      out.push({ id: slug(name), name, cat: m[1].toLowerCase().replace(' ', ''), pre: (m[2] || '').replace(/^Prerequisite:\s*/i, ''), text: body.join('\n'), repeat: /Repeatable\./.test(body.join(' ')), src: book.n, ed: book.ed, page: L[i].p });
    }
  }
  if (book.ed === '2014') {
    for (let i = 0; i < T.length - 1; i++) {
      const nm = FEATSET.get(featKey(T[i]));
      if (!nm || T[i].length > 40) continue;
      // precisa parecer título: linha curta seguida de texto ou "Prerequisite"
      if (!/^Prerequisite|^You |^[A-Z][a-z]/.test(T[i + 1])) continue;
      if (out.some((f) => f.name === nm)) continue;
      const body = [];
      let pre = '';
      for (let j = i + 1; j < Math.min(T.length, i + 30); j++) {
        if (FEATSET.has(featKey(T[j])) && T[j].length < 40) break;
        if (/^(CHAPTER|APPENDIX) [0-9A-Z]+:/.test(T[j]) || /^[A-Z][A-Z ]{8,}$/.test(T[j])) break;
        if (/^Prerequisite[s]?:/i.test(T[j]) && !pre) { pre = T[j].replace(/^Prerequisites?:\s*/i, ''); continue; }
        body.push(T[j]);
      }
      if (body.join(' ').length < 60) continue;
      out.push({ id: slug(nm), name: nm, cat: 'general', pre, text: body.join('\n'), src: book.n, ed: book.ed, page: L[i].p });
    }
  }
  return out;
}

// ------------------------------------------------------------------ antecedentes
function parseBackgrounds(L, book) {
  const T = L.map((x) => x.t);
  const out = [];
  for (let i = 1; i < T.length; i++) {
    if (/^Ability Scores\s?:/i.test(T[i]) && (book.ed === '2024' || /Feat:/i.test(T.slice(i, i + 4).join(' ')))) {
      // nome: título curto logo acima (ou nome oficial conhecido); OCR pode separar letras
      let name = '';
      for (let k = i - 1; k > i - 8 && k >= 0 && !name; k--) {
        if (/^Ability Scores/i.test(T[k])) break;
        const c = T[k].replace(/[^A-Za-z'’ -]/g, '').trim();
        if (KNOWN_BG.has(letters(c)) && (book.n.startsWith("Player's Handbook") || !PHB24_BG.has(letters(c)))) name = KNOWN_BG.get(letters(c));
      }
      for (let k = i - 1; k > i - 6 && k >= 0 && !name; k--) {
        const cand = T[k].replace(/[^A-Za-z' -]/g, '').trim();
        if (!cand || cand.length > 34 || /[.:]$/.test(T[k]) || /^(ARTIST|Background|Backgrounds|Character)/i.test(cand)) continue;
        const known = KNOWN_BG.get(letters(cand)) || fixName(cand, KNOWN_BG);
        const okKnown = KNOWN_BG.has(letters(known)) && (book.n.startsWith("Player's Handbook") || !PHB24_BG.has(letters(known)));
        name = okKnown ? known : title(cand);
        // casas com marca de dragão (Eberron): "Housetharashk Heir" → "House Tharashk Heir"
        const house = letters(name).match(/(cannith|deneith|ghallanda|jorasco|kundarak|lyrandar|medani|orien|phiarlan|sivis|siv|tharashk|thuranni|vadalis)/);
        if (house && /heir|hei$/i.test(name)) name = `House ${house[1] === 'siv' ? 'Sivis' : house[1][0].toUpperCase() + house[1].slice(1)} Heir`;
        if (/^Eir$/i.test(name)) name = 'House Cannith Heir';
        break;
      }
      const h = T.slice(i, i + 12).filter((x) => !/^ARTIST:/i.test(x)).join(' ').replace(/\s*:\s*/g, ': ');
      const g = (a, nx) => ((h.match(new RegExp(`${a}:\\s*(.*?)\\s*(?:${nx}:|$)`, 'i')) || [])[1] || '').trim();
      // atributos sem depender dos espaços ("Dexte rity")
      const ab = letters(g('Ability Scores', 'Feat'));
      const abil = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map((w) => [ab.indexOf(w), ABIL[w]]).filter(([p]) => p >= 0).sort((x, y) => x[0] - y[0]).map(([, k]) => k);
      if (!name || abil.length !== 3) continue;
      const skl = letters(g('Skill Proficiencies', 'Tool Proficienc(?:y|ies)'));
      const skills = Object.keys(SKILLS).filter((k) => skl.includes(letters(k)));
      out.push({ id: slug(name), name, abil, feat: g('Feat', 'Skill Proficiencies').replace(/\s*\(see.*?\)/i, '').replace(/\s+/g, ' '), skills, tool: g('Tool Proficienc(?:y|ies)', 'Equipment').replace(/\s*\(see.*?\)/i, ''), equip: g('Equipment', '\\$\\$').slice(0, 400), src: book.n, ed: '2024', page: L[i].p });
    }
    if (book.ed === '2014' && /^Skill Proficiencies\s?[:;]/i.test(T[i]) && !/Ability Scores/i.test(T.slice(i - 3, i).join(' '))) {
      T[i] = T[i].replace(/^Skill Proficiencies\s?[:;]/i, 'Skill Proficiencies:');
      let k = i - 1, guard = 0, name = '', qi = -1;
      const bad = /^(FEATURE|SUGGESTED|VARIANT|PERSONALITY|IDEALS?|BONDS?|FLAWS?|SPECIALTY|D\d|TOOL|LANGUAGES|EQUIPMENT|PART|CHAPTER|BACKGROUND)/i;
      // procura para cima: primeiro um nome oficial conhecido; senão, um título em caixa alta
      for (let q = i - 1; q > Math.max(0, i - 60); q--) {
        if (/^Skill Proficiencies/i.test(T[q])) break; // chegou ao antecedente anterior
        const clean1 = (s) => s.replace(/\(.*?\)/g, '').replace(/^\s*background\s*:\s*/i, '').replace(/[^A-Za-z' -]/g, '').trim();
        const cand = clean1(T[q]);
        const cand2 = clean1((T[q - 1] || '') + ' ' + T[q]); // título quebrado em duas linhas ("BACKGROUND: AZORIUS" / "FUNCTIONARY")
        if (cand && cand.length < 34 && KNOWN_BG.has(letters(cand))) { name = KNOWN_BG.get(letters(cand)); qi = q; break; }
        if (cand2.length < 40 && KNOWN_BG.has(letters(cand2))) { name = KNOWN_BG.get(letters(cand2)); qi = q; break; }
      }
      if (!name) {
        while (k > 0 && guard++ < 60 && !(T[k].length < 32 && /^[A-Z][A-Z' \-]+$/.test(T[k]) && !bad.test(T[k]))) k--;
        if (guard >= 60) continue;
        name = title(T[k]);
        qi = k;
      }
      const h = T.slice(i, i + 6).join(' ');
      const g = (a) => ((h.match(new RegExp(`${a}:\\s*(.*?)\\s*(?:(?:Skill Proficiencies|Tool Proficiencies|Languages|Equipment):|$)`, 'i')) || [])[1] || '').trim();
      const skl = letters(g('Skill Proficiencies'));
      const skills = Object.keys(SKILLS).filter((k) => skl.includes(letters(k)));
      if (!skills.length || !name || /background|trinket|origin|event|character/i.test(name) || name.split(' ').some((w) => w.length < 3 && !/^(of|the|to)$/i.test(w))) continue;
      const featIdx = T.slice(i, i + 40).findIndex((x) => /^FEATURE:/i.test(x));
      const langs = g('Languages');
      out.push({ id: slug(name), name, skills, tools: g('Tool Proficiencies') ? [g('Tool Proficiencies')] : [], langs: /two/i.test(langs) ? 2 : /one|any/i.test(langs) ? 1 : 0, equip: g('Equipment').slice(0, 400), feature: featIdx >= 0 ? title(T[i + featIdx].replace(/^FEATURE:\s*/i, '')) : '', text: T.slice(qi >= 0 && i - qi < 40 ? qi + 1 : i, i + 25).join('\n'), src: book.n, ed: '2014', page: L[i].p });
    }
  }
  return out;
}

// ------------------------------------------------------------------ espécies / raças
function parseSpecies(L, book) {
  const T = L.map((x) => x.t);
  const out = [];
  // 2024: "Nome" + "Creature Type: Humanoid Size: … Speed: 30 feet" + traços "Nome. texto"
  for (let i = 1; i < T.length; i++) {
    if (!/^Creature Type:/i.test(T[i]) || book.ed !== '2024') continue;
    let k = i - 1;
    while (k > i - 4 && (T[k].length > 40 || /[.:]$/.test(T[k]))) k--;
    let nm = title(T[k].replace(/[^A-Za-z' \-]/g, '').replace(/\s*traits\s*$/i, '').trim());
    if (!nm || nm.length < 3) continue;
    nm = fixName(nm, KNOWN_SPECIES);
    const h = T.slice(i, i + 3).join(' ');
    const traits = [];
    let cur = null;
    for (let j = i + 1; j < Math.min(T.length, i + 70); j++) {
      if (/^Creature Type:/i.test(T[j])) break;
      for (const part of T[j].split(/(?<=\.)\s+(?=[A-Z][A-Za-z' ]{2,40}\.\s)/)) {
        const en = entryName(part.replace(/^As an? .*?, you have these special traits\.\s*/, ''));
        if (en && en.n.split(' ').length <= 5) { cur = { n: en.n, t: en.t }; traits.push(cur); } else if (cur) cur.t += ' ' + part;
      }
    }
    if (!traits.length) continue;
    const id = slug(nm);
    if (out.some((s) => s.id === id)) continue;
    out.push({ id, name: nm, type: (h.match(/Creature Type:\s*(\w+)/i) || [])[1], size: (h.match(/Size:\s*([^(]+?)(?: \(|Speed|$)/i) || [])[1]?.trim() || 'Medium', speed: +((h.match(/Speed:\s*(\d+)/i) || [])[1] || 30), traits, src: book.n, ed: '2024', page: L[i].p });
  }
  for (let i = 0; i < T.length; i++) {
    let name = null;
    let m = T[i].match(/^([A-Z][A-Za-z' \-]{2,30}) TRAITS$/i);
    if (m && !/CLASS|SUBCLASS|RACIAL|DRAGON|MONSTER/i.test(m[1])) name = title(m[1]);
    else if ((m = T[i].match(/^As an? ([A-Z][A-Za-z' \-]{2,30}), you have (?:the following|these) (?:racial )?traits/))) name = m[1];
    if (!name) continue;
    const traits = [];
    let cur = null;
    for (let j = i + 1; j < Math.min(T.length, i + 60); j++) {
      const ln = T[j];
      if (/^[A-Z][A-Z' \-]{6,}$/.test(ln) && traits.length) break;
      const en = entryName(ln);
      if (en && en.n.split(' ').length <= 5) { cur = { n: en.n, t: en.t }; traits.push(cur); } else if (cur && traits.length) cur.t += ' ' + ln;
    }
    if (traits.length < 2) continue;
    // nome: corrige letras separadas pelo OCR e descarta blocos que não são espécies (traços de NPC etc.)
    if (/'s$|personality|racial|creature|sentient|item|devil|^variant/i.test(name)) continue;
    const fixed = fixName(name, KNOWN_SPECIES);
    if (!KNOWN_SPECIES.has(letters(fixed)) && !/World of Warcraft/.test(book.n)) continue;
    name = fixed;
    const tr = (re) => traits.find((t) => re.test(t.n));
    const speed = +((tr(/^Speed/)?.t || '').match(/(\d+) feet/) || [])[1] || 30;
    const size = /small or medium|medium or small/i.test(tr(/^Size/)?.t || '') ? 'Small or Medium' : /\bsmall\b/i.test(tr(/^Size/)?.t || '') ? 'Small' : 'Medium';
    const id = slug(name.replace(/s$/, '') === name ? name : name);
    if (out.some((s) => s.id === id)) continue;
    out.push({ id, name, size, speed, traits: traits.filter((t) => !/^(Age|Alignment|Languages|Size|Speed|Creature Type|Ability Score Increase)$/i.test(t.n)), asiText: tr(/^Ability Score Increase/)?.t || '', src: book.n, ed: book.ed, page: L[i].p });
  }
  return out;
}

// ------------------------------------------------------------------ subclasses
const SUBS = {
  barbarian: ['Path of the Battlerager', 'Path of the Berserker', 'Path of the Totem Warrior', 'Path of the Ancestral Guardian', 'Path of the Storm Herald', 'Path of the Zealot', 'Path of the Beast', 'Path of Wild Magic', 'Path of the Giant', 'Path of the World Tree', 'Path of the Wild Heart', 'Path of the Spiritual Guardian'],
  bard: ['College of Lore', 'College of Valor', 'College of Glamour', 'College of Swords', 'College of Whispers', 'College of Creation', 'College of Eloquence', 'College of Spirits', 'College of Dance', 'College of the Moon'],
  cleric: ['Unity Domain', 'Knowledge Domain', 'Life Domain', 'Light Domain', 'Nature Domain', 'Tempest Domain', 'Trickery Domain', 'War Domain', 'Death Domain', 'Forge Domain', 'Grave Domain', 'Order Domain', 'Peace Domain', 'Twilight Domain', 'Arcana Domain'],
  druid: ['Circle of the Land', 'Circle of the Moon', 'Circle of Dreams', 'Circle of the Shepherd', 'Circle of Spores', 'Circle of Stars', 'Circle of Wildfire', 'Circle of the Sea'],
  fighter: ['Champion', 'Battle Master', 'Eldritch Knight', 'Arcane Archer', 'Cavalier', 'Samurai', 'Psi Warrior', 'Rune Knight', 'Echo Knight', 'Purple Dragon Knight', 'Banneret'],
  monk: ['Warrior of the Open Hand', 'Way of the Open Hand', 'Way of Shadow', 'Way of the Four Elements', 'Way of the Long Death', 'Way of the Sun Soul', 'Way of the Drunken Master', 'Way of the Kensei', 'Way of the Astral Self', 'Way of Mercy', 'Way of the Ascendant Dragon', 'Warrior of Intoxication', 'Warrior of the Elements', 'Warrior of Mercy', 'Warrior of Shadow'],
  paladin: ['Oath of Devotion', 'Oath of the Ancients', 'Oath of Vengeance', 'Oath of Conquest', 'Oath of Redemption', 'Oath of Glory', 'Oath of the Watchers', 'Oath of the Crown', 'Oathbreaker', 'Oath of the Noble Genies'],
  ranger: ['Hunter', 'Beast Master', 'Gloom Stalker', 'Horizon Walker', 'Monster Slayer', 'Fey Wanderer', 'Swarmkeeper', 'Drakewarden', 'Winter Walker'],
  rogue: ['Thief', 'Assassin', 'Arcane Trickster', 'Inquisitive', 'Mastermind', 'Scout', 'Swashbuckler', 'Phantom', 'Soulknife', 'Scion of the Three'],
  sorcerer: ['Draconic Bloodline', 'Wild Magic', 'Divine Soul', 'Shadow Magic', 'Storm Sorcery', 'Aberrant Mind', 'Clockwork Soul', 'Lunar Sorcery', 'Spellfire Sorcery', 'Aberrant Sorcery', 'Clockwork Sorcery', 'Wild Magic Sorcery', 'Draconic Sorcery'],
  warlock: ['The Archfey', 'The Fiend', 'The Great Old One', 'The Celestial', 'The Hexblade', 'The Fathomless', 'The Genie', 'The Undead', 'The Undying', 'Archfey Patron', 'Celestial Patron', 'Fiend Patron', 'Great Old One Patron'],
  wizard: ['School of Abjuration', 'School of Conjuration', 'School of Divination', 'School of Enchantment', 'School of Evocation', 'School of Illusion', 'School of Necromancy', 'School of Transmutation', 'Bladesinging', 'War Magic', 'Chronurgy Magic', 'Graviturgy Magic', 'Order of Scribes', 'Bladesinger', 'Abjurer', 'Diviner', 'Evoker', 'Illusionist'],
  artificer: ['Alchemist', 'Armorer', 'Artillerist', 'Battle Smith', 'Cartographer'],
};
const ORD = { '1st': 1, '2nd': 2, '3rd': 3, first: 1, second: 2, third: 3 };
const lvlFrom = (s) => { const m = s.match(/\b(\d{1,2})(?:st|nd|rd|th) level\b/i) || s.match(/\bLevel (\d{1,2})\b/); return m ? +m[1] : 0; };
const sk = (s) => s.toLowerCase().replace(/[^a-z]/g, '');
function parseSubclasses(L, book) {
  const T = L.map((x) => x.t);
  const out = [];
  const idx = [];
  for (let i = 0; i < T.length; i++) {
    const raw = T[i].replace(/\s*\((Barbarian|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard|Artificer)\)\s*$/i, '').replace(/^(Barbarian|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard|Artificer) Subclass:\s*/i, '');
    if (raw.length > 40) continue;
    const k = sk(raw);
    // nome desconhecido, mas com a classe explícita: "Nome (Classe)" ou "Classe Subclass: Nome"
    const ex = T[i].match(/^(.{4,40}?)\s*\((Barbarian|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard|Artificer)\)\s*$/i) || T[i].match(/^(Barbarian|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard|Artificer) Subclass:\s*(.{4,40})$/i);
    if (ex && !Object.values(SUBS).flat().some((nm) => sk(nm) === k)) {
      const cls = (ex[2] && /^[A-Z]/i.test(ex[2]) && SUBS[ex[2].toLowerCase()] ? ex[2] : ex[1]).toLowerCase();
      const nm = title(ex[2] && SUBS[ex[2].toLowerCase()] ? ex[1] : ex[2]).trim();
      if (SUBS[cls] && /Level \d+:|\d{1,2}(st|nd|rd|th)[ -]level/i.test(T.slice(i + 1, i + 60).join(' '))) idx.push({ i, cls, name: nm });
      continue;
    }
    for (const [cls, names] of Object.entries(SUBS)) for (const nm of names) if (sk(nm) === k) {
      // o título precisa começar uma seção: as linhas seguintes têm texto ou características
      const near = T.slice(i + 1, i + 90).join(' ');
      // não confundir com uma característica de mesmo nome (ex.: "War Magic" do Cavaleiro Arcano)
      if (/^(Starting|Beginning|At \d|When you reach|\d{1,2}(st|nd|rd|th)-level)/i.test(T[i + 1] || '')) continue;
      if (/(\d{1,2}(st|nd|rd|th)[ -]level|Level \d+:)/i.test(near)) idx.push({ i, cls, name: nm });
    }
  }
  // cada ocorrência vira candidata (sumário, menções…); fica a que tiver mais características
  const heads = idx;
  const best = new Map();
  heads.forEach((h, n) => {
    const end = Math.min(n + 1 < heads.length ? heads[n + 1].i : T.length, h.i + 260);
    const feats = [];
    let cur = null;
    const desc = [];
    for (let j = h.i + 1; j < end; j++) {
      const ln = T[j];
      if (/^(CHAPTER|APPENDIX) [0-9A-Z]+:/.test(ln)) break;
      let m;
      if ((m = ln.match(/^Level (\d{1,2}): (.+)$/i))) { cur = { lvl: +m[1], n: title(m[2]), t: '' }; feats.push(cur); continue; }
      // Tasha/Xanathar: "3rd-level Path of the Beast feature" logo abaixo do título
      const fl = (T[j + 1] || '').match(/^(\d{1,2})(?:st|nd|rd|th)-level .+ feature$/i);
      if (fl && ln.length < 45 && /^[A-Z]/.test(ln) && !/[.,]$/.test(ln)) { cur = { lvl: +fl[1], n: title(ln), t: '' }; feats.push(cur); j++; continue; }
      // 2014: título da característica em caixa alta/título curto, e o texto diz o nível
      const nextTxt = (T[j + 1] || '') + ' ' + (T[j + 2] || '');
      if (ln.length < 45 && /^[A-Z][A-Za-z' :\-]+$/.test(ln) && !/[.,]$/.test(ln) && /^(Starting|Beginning|At|When|By|Also|Once|Starting at|From) /.test(T[j + 1] || '') && /level/i.test(nextTxt)) {
        cur = { lvl: lvlFrom(nextTxt) || (feats.length ? feats[feats.length - 1].lvl : 3), n: title(ln), t: '' };
        feats.push(cur);
        continue;
      }
      if (cur) cur.t += (cur.t ? '\n' : '') + ln; else if (desc.length < 6) desc.push(ln);
    }
    const k = h.cls + h.name;
    if (process.env.DBG && h.name === process.env.DBG) console.error('CAND', book.n, h.i, end, feats.map((f) => f.lvl + ':' + f.n).join(' | '), '>>', T.slice(h.i, h.i + 3).join(' / '));
    if (feats.length >= 2 && (!best.has(k) || best.get(k).feats.length < feats.length)) best.set(k, { id: slug(h.name), name: h.name, cls: h.cls, feats, desc: desc.join(' ').slice(0, 500), src: book.n, ed: book.ed, page: L[h.i].p });
  });
  out.push(...best.values());
  return out;
}

// ------------------------------------------------------------------ características de classe (PHB 2014 / Artífice)
function parseClassText14(L, names) {
  const T = L.map((x) => x.t);
  const res = {};
  const order = Object.keys(names);
  const starts = order.map((c) => T.findIndex((t, i) => new RegExp(`^THE ${c.toUpperCase()}$`).test(t) && T.slice(i, i + 900).some((x) => /CLASS FEATURES/.test(x))));
  order.forEach((c, k) => {
    const a = starts[k];
    if (a < 0) return;
    const b = Math.min(...starts.filter((x) => x > a), T.length, a + 1400);
    const feats = names[c];
    const list = [];
    let cur = null;
    for (let i = a; i < b; i++) {
      const ln = T[i];
      const hit = feats.find(([, n]) => sk(n.replace(/\s*\(.*\)$/, '')) === sk(ln));
      if (hit && ln.length < 45) { cur = { lvl: hit[0], n: hit[1], t: '' }; list.push(cur); continue; }
      if (cur && /^[A-Z][A-Z' ]{8,}$/.test(ln) && !feats.some(([, n]) => sk(n) === sk(ln))) { cur = null; continue; }
      if (cur) cur.t += (cur.t ? '\n' : '') + ln;
    }
    res[c] = list;
  });
  return res;
}
const F14 = {
  barbarian: [[1, 'Rage'], [1, 'Unarmored Defense'], [2, 'Reckless Attack'], [2, 'Danger Sense'], [3, 'Primal Path'], [4, 'Ability Score Improvement'], [5, 'Extra Attack'], [5, 'Fast Movement'], [7, 'Feral Instinct'], [9, 'Brutal Critical'], [11, 'Relentless Rage'], [15, 'Persistent Rage'], [18, 'Indomitable Might'], [20, 'Primal Champion']],
  bard: [[1, 'Spellcasting'], [1, 'Bardic Inspiration'], [2, 'Jack of All Trades'], [2, 'Song of Rest'], [3, 'Bard College'], [3, 'Expertise'], [4, 'Ability Score Improvement'], [5, 'Font of Inspiration'], [6, 'Countercharm'], [10, 'Magical Secrets'], [20, 'Superior Inspiration']],
  cleric: [[1, 'Spellcasting'], [1, 'Divine Domain'], [2, 'Channel Divinity'], [4, 'Ability Score Improvement'], [5, 'Destroy Undead'], [10, 'Divine Intervention']],
  druid: [[1, 'Druidic'], [1, 'Spellcasting'], [2, 'Wild Shape'], [2, 'Druid Circle'], [4, 'Ability Score Improvement'], [18, 'Timeless Body'], [18, 'Beast Spells'], [20, 'Archdruid']],
  fighter: [[1, 'Fighting Style'], [1, 'Second Wind'], [2, 'Action Surge'], [3, 'Martial Archetype'], [4, 'Ability Score Improvement'], [5, 'Extra Attack'], [9, 'Indomitable']],
  monk: [[1, 'Unarmored Defense'], [1, 'Martial Arts'], [2, 'Ki'], [2, 'Unarmored Movement'], [3, 'Monastic Tradition'], [3, 'Deflect Missiles'], [4, 'Ability Score Improvement'], [4, 'Slow Fall'], [5, 'Extra Attack'], [5, 'Stunning Strike'], [6, 'Ki-Empowered Strikes'], [7, 'Evasion'], [7, 'Stillness of Mind'], [10, 'Purity of Body'], [13, 'Tongue of the Sun and Moon'], [14, 'Diamond Soul'], [15, 'Timeless Body'], [18, 'Empty Body'], [20, 'Perfect Self']],
  paladin: [[1, 'Divine Sense'], [1, 'Lay on Hands'], [2, 'Fighting Style'], [2, 'Spellcasting'], [2, 'Divine Smite'], [3, 'Divine Health'], [3, 'Sacred Oath'], [4, 'Ability Score Improvement'], [5, 'Extra Attack'], [6, 'Aura of Protection'], [10, 'Aura of Courage'], [11, 'Improved Divine Smite'], [14, 'Cleansing Touch']],
  ranger: [[1, 'Favored Enemy'], [1, 'Natural Explorer'], [2, 'Fighting Style'], [2, 'Spellcasting'], [3, 'Ranger Archetype'], [3, 'Primeval Awareness'], [4, 'Ability Score Improvement'], [5, 'Extra Attack'], [8, "Land's Stride"], [10, 'Hide in Plain Sight'], [14, 'Vanish'], [18, 'Feral Senses'], [20, 'Foe Slayer']],
  rogue: [[1, 'Expertise'], [1, 'Sneak Attack'], [1, "Thieves' Cant"], [2, 'Cunning Action'], [3, 'Roguish Archetype'], [4, 'Ability Score Improvement'], [5, 'Uncanny Dodge'], [7, 'Evasion'], [11, 'Reliable Talent'], [14, 'Blindsense'], [15, 'Slippery Mind'], [18, 'Elusive'], [20, 'Stroke of Luck']],
  sorcerer: [[1, 'Spellcasting'], [1, 'Sorcerous Origin'], [2, 'Font of Magic'], [3, 'Metamagic'], [4, 'Ability Score Improvement'], [20, 'Sorcerous Restoration']],
  warlock: [[1, 'Otherworldly Patron'], [1, 'Pact Magic'], [2, 'Eldritch Invocations'], [3, 'Pact Boon'], [4, 'Ability Score Improvement'], [11, 'Mystic Arcanum'], [20, 'Eldritch Master']],
  wizard: [[1, 'Spellcasting'], [1, 'Arcane Recovery'], [2, 'Arcane Tradition'], [4, 'Ability Score Improvement'], [18, 'Spell Mastery'], [20, 'Signature Spells']],
};
const F14ART = { artificer: [[1, 'Magical Tinkering'], [1, 'Spellcasting'], [2, 'Infuse Item'], [3, 'Artificer Specialist'], [3, 'The Right Tool for the Job'], [4, 'Ability Score Improvement'], [6, 'Tool Expertise'], [7, 'Flash of Genius'], [10, 'Magic Item Adept'], [11, 'Spell-Storing Item'], [14, 'Magic Item Savant'], [18, 'Magic Item Master'], [20, 'Soul of Artifice']] };
function parseClassLevels24(L, cls) {
  // "Level N: Nome" antes da primeira subclasse (Artífice 2024)
  const T = L.map((x) => x.t);
  const list = [];
  let cur = null, started = false;
  for (let i = 0; i < T.length; i++) {
    const ln = T[i];
    if (/Artificer Class Features|ARTIFICER CLASS FEATURES/i.test(ln)) started = true;
    if (!started) continue;
    if (/^(Alchemist|Armorer|Artillerist|Battle Smith|Cartographer)$/i.test(ln) && list.length > 5) break;
    const m = ln.match(/^Level (\d{1,2}): (.+)$/i);
    if (m) { cur = { lvl: +m[1], n: title(m[2]), t: '' }; list.push(cur); continue; }
    if (cur) cur.t += (cur.t ? '\n' : '') + ln;
  }
  return list;
}

// ------------------------------------------------------------------ execução
const R = { sources: [], spells: [], monsters: [], items: [], feats: [], species: [], backgrounds: [], subclasses: [], classText: { '2014': {}, '2024': {} } };
const report = [];
const TEXTS = {};
const PHB24_BG = new Set(['Acolyte', 'Artisan', 'Charlatan', 'Criminal', 'Entertainer', 'Farmer', 'Guard', 'Guide', 'Hermit', 'Merchant', 'Noble', 'Sage', 'Sailor', 'Scribe', 'Soldier', 'Wayfarer'].map(letters));
// Antecedentes oficiais cujo bloco de regras o OCR não leu direito: mecânica conhecida + texto do próprio livro.
const MANUAL_BG = [
  ['Giant Foundling', 'Bigby Presents: Glory of the Giants', { skills: ['intimidation', 'survival'], langs: 1, langNote: 'Giant + 1', equip: 'A backpack, a set of traveler’s clothes, a small stone or sprig that reminds you of home, and a pouch containing 10 gp', feature: 'Strike of the Giants (talento)', feat: 'Strike of the Giants' }],
  ['Rune Carver', 'Bigby Presents: Glory of the Giants', { skills: ['history', 'perception'], tools: ["One type of artisan's tools"], langs: 1, langNote: 'Giant', equip: "A set of artisan's tools, a small knife, a whetstone, a set of common clothes, and a pouch containing 10 gp", feature: 'Rune Shaper (talento)', feat: 'Rune Shaper' }],
  ['Gate Warden', 'Planescape: Adventures in the Multiverse', { skills: ['persuasion', 'survival'], langs: 2, equip: 'A set of traveler’s clothes, a ring of keys, a pouch containing 10 gp', feature: 'Scion of the Outer Planes (talento)', feat: 'Scion of the Outer Planes' }],
  ['Planar Philosopher', 'Planescape: Adventures in the Multiverse', { skills: ['arcana', 'persuasion'], langs: 2, equip: 'A set of traveler’s clothes, a blank book, a pouch containing 10 gp', feature: 'Scion of the Outer Planes (talento)', feat: 'Scion of the Outer Planes' }],
  ['Silverquill Student', 'Strixhaven: A Curriculum of Chaos', { skills: ['intimidation', 'persuasion'], langs: 2, equip: 'A bottle of black ink, an ink pen, a book of poetry, a school uniform, and a pouch containing 15 gp', feature: 'Strixhaven Initiate (talento)', feat: 'Strixhaven Initiate' }],
  ['Witherbloom Student', 'Strixhaven: A Curriculum of Chaos', { skills: ['nature', 'survival'], tools: ['Herbalism Kit'], langs: 1, equip: 'A bottle of black ink, an ink pen, a book about plant identification, an iron pot, an herbalism kit, a school uniform, and a pouch containing 15 gp', feature: 'Strixhaven Initiate (talento)', feat: 'Strixhaven Initiate' }],
  ['Azorius Functionary', "Guildmasters' Guide to Ravnica", { skills: ['insight', 'intimidation'], langs: 2, feature: 'Legal Authority' }],
  ['Boros Legionnaire', "Guildmasters' Guide to Ravnica", { skills: ['athletics', 'intimidation'], tools: ['One type of gaming set'], langs: 1, feature: 'Legion Station' }],
  ['Dimir Operative', "Guildmasters' Guide to Ravnica", { skills: ['deception', 'stealth'], tools: ['Disguise Kit'], langs: 1, feature: 'False Identity' }],
  ['Golgari Agent', "Guildmasters' Guide to Ravnica", { skills: ['nature', 'survival'], tools: ["Poisoner's Kit"], langs: 1, feature: 'Undercity Paths' }],
  ['Gruul Anarch', "Guildmasters' Guide to Ravnica", { skills: ['animal handling', 'athletics'], tools: ['Herbalism Kit'], langs: 1, feature: 'Rubblebelt Refuge' }],
  ['Izzet Engineer', "Guildmasters' Guide to Ravnica", { skills: ['arcana', 'investigation'], tools: ["One type of artisan's tools"], langs: 1, feature: 'Urban Infrastructure' }],
  ['Orzhov Representative', "Guildmasters' Guide to Ravnica", { skills: ['intimidation', 'religion'], langs: 2, feature: 'Leverage' }],
  ['Rakdos Cultist', "Guildmasters' Guide to Ravnica", { skills: ['acrobatics', 'performance'], tools: ['One type of musical instrument'], langs: 1, feature: 'Fearsome Reputation' }],
  ['Selesnya Initiate', "Guildmasters' Guide to Ravnica", { skills: ['nature', 'persuasion'], tools: ['One type of musical instrument'], langs: 1, feature: 'Conclave’s Shelter' }],
  ['Simic Scientist', "Guildmasters' Guide to Ravnica", { skills: ['arcana', 'medicine'], langs: 2, feature: 'Researcher' }],
  ['Haunted One', "Van Richten's Guide to Ravenloft", { skills: [], langs: 2, skillNote: 'escolha duas entre Arcana, Investigation, Religion e Survival', feature: 'Heart of Darkness' }],
  ['Charlatan', "Player's Handbook (2014)", { skills: ['deception', 'sleight of hand'], tools: ['Disguise Kit', 'Forgery Kit'], feature: 'False Identity' }],
  ['Criminal', "Player's Handbook (2014)", { skills: ['deception', 'stealth'], tools: ["Thieves' Tools", 'One type of gaming set'], feature: 'Criminal Contact' }],
  ['Folk Hero', "Player's Handbook (2014)", { skills: ['animal handling', 'survival'], tools: ["One type of artisan's tools", 'Vehicles (land)'], feature: 'Rustic Hospitality' }],
  ['Outlander', "Player's Handbook (2014)", { skills: ['athletics', 'survival'], tools: ['One type of musical instrument'], langs: 1, feature: 'Wanderer' }],
  ['Sailor', "Player's Handbook (2014)", { skills: ['athletics', 'perception'], tools: ["Navigator's Tools", 'Vehicles (water)'], feature: "Ship's Passage" }],
];
const MANUAL_BG24 = [['Farmer', "Player's Handbook (2024)", { abil: ['str', 'con', 'wis'], feat: 'Tough', skills: ['animal handling', 'nature'], tool: "Carpenter's Tools", equip: "Choose A or B: (A) Sickle, Carpenter's Tools, Healer's Kit, Iron Pot, Shovel, Traveler's Clothes, 30 GP; or (B) 50 GP" }],
  ['Harper Recruit', 'Forgotten Realms: Heroes of Faerûn', {}]];
function bookText(src, name) {
  const L = TEXTS[src];
  if (!L) return { text: '', page: 0 };
  const k = letters(name);
  // o nome aparece no sumário e no capítulo: fica com a ocorrência seguida do bloco de regras
  // (Skill Proficiencies) ou, sem ele, a de texto corrido mais longo
  const hits = [];
  L.forEach((x, i) => { if (letters(x.t) === k || letters(x.t.replace(/^background\s*:?\s*/i, '')) === k) hits.push(i); });
  if (!hits.length) return { text: '', page: 0 };
  const score = (i) => {
    const nx = L.slice(i + 1, i + 30).map((x) => x.t);
    const rules = nx.findIndex((t) => /Skill Proficiencies|Ability Scores/i.test(t));
    const prose = nx.slice(0, 12).filter((t) => t.length > 45 && /[a-z]{3,} [a-z]{3,}/.test(t)).length;
    return (rules >= 0 ? 100 - rules : 0) + prose * 3;
  };
  const i = hits.sort((a, b) => score(b) - score(a))[0];
  const body = L.slice(i + 1, i + 40).map((x) => x.t);
  // corta no próximo título de antecedente/capítulo (linha curta em caixa alta depois de prosa)
  let end = body.length;
  for (let j = 8; j < body.length; j++) if (/^[A-Z][A-Z' -]{3,30}$/.test(body[j]) && !/^(SKILL|TOOL|LANGUAGES|EQUIPMENT|FEAT)/.test(body[j])) { end = j; break; }
  return { text: body.slice(0, end).join('\n'), page: L[i].p };
}
/** Nome de talento limpo: o OCR às vezes cola o texto seguinte ("Mark of Making success of the house…"). */
let FEAT_NAMES = [];
function cleanFeat(s) {
  s = String(s || '').replace(/\s+(?:Skill Proficiencies|Tool Proficienc|Equipment)\b.*$/i, '').trim();
  const ls = letters(s);
  let best = '';
  for (const n of FEAT_NAMES) { const ln = letters(n); if (ln.length > 3 && ls.startsWith(ln) && ln.length > letters(best).length) best = n; }
  const paren = (s.match(/^[^(]*?(\([A-Z][a-z]+\))/) || [])[1];
  if (best) return best + (paren && !best.includes('(') ? ` ${paren}` : '');
  const out = [];
  for (const w of s.split(/\s+/)) { if (/^[A-Z(]/.test(w) || (/^(of|the|and)$/.test(w) && out.length)) out.push(w); else break; }
  while (out.length && /^(of|the|and)$/.test(out[out.length - 1])) out.pop();
  return out.join(' ') || s;
}
let spellLists = {};
for (const b of BOOKS) {
  const rel = fs.existsSync(path.join(SP, b.f)) && fs.statSync(path.join(SP, b.f)).size > 3000 ? b.f : b.alt;
  if (!rel || !fs.existsSync(path.join(SP, rel))) { report.push(`FALTA ${b.n}`); continue; }
  const L = loadBook(rel);
  const id = slug(b.n);
  R.sources.push({ id, name: b.n, ed: b.ed });
  const mons = parseMonsters(L, b);
  const sps = parseSpells(L, b);
  const its = parseItems(L, b);
  const fts = parseFeats(L, b);
  const bgs = parseBackgrounds(L, b);
  const spc = parseSpecies(L, b);
  const subs = parseSubclasses(L, b);
  const lists = parseSpellLists(L);
  for (const [k, v] of Object.entries(lists)) for (const c of v) (spellLists[k] ||= new Set()).add(c);
  if (b.cls14) Object.assign(R.classText['2014'], parseClassText14(L, F14));
  if (b.artificer14) Object.assign(R.classText['2014'], parseClassText14(L, F14ART));
  if (b.artificer24) R.classText['2024'].artificer = parseClassLevels24(L, 'artificer');
  TEXTS[b.n] = L;
  R.monsters.push(...mons); R.spells.push(...sps); R.items.push(...its); R.feats.push(...fts); R.backgrounds.push(...bgs); R.species.push(...spc); R.subclasses.push(...subs);
  report.push(`${b.n.padEnd(48)} monstros ${String(mons.length).padStart(4)} magias ${String(sps.length).padStart(3)} itens ${String(its.length).padStart(3)} talentos ${String(fts.length).padStart(3)} antecedentes ${String(bgs.length).padStart(2)} espécies ${String(spc.length).padStart(2)} subclasses ${String(subs.length).padStart(2)}`);
}
// listas de classe das magias (2014): as do SRD quando a magia existe lá; senão as listas lidas do livro
const CL14 = { "Bigby's Hand": ['Wizard'], 'Hex': ['Warlock'], 'Magic Missile': ['Sorcerer', 'Wizard'], 'Goodberry': ['Druid', 'Ranger'], 'Hypnotic Pattern': ['Bard', 'Sorcerer', 'Warlock', 'Wizard'], 'Clone': ['Wizard'], 'Contingency': ['Wizard'], 'Maze': ['Wizard'], 'Magic Jar': ['Wizard'], 'Arcane Gate': ['Sorcerer', 'Warlock', 'Wizard'], 'Aura of Purity': ['Paladin'], 'Destructive Wave': ['Paladin'], "Drawmij's Instant Summons": ['Wizard'], 'Guardian of Faith': ['Cleric'], "Hunter's Mark": ['Ranger'], 'Witch Bolt': ['Sorcerer', 'Warlock', 'Wizard'], 'Armor of Agathys': ['Warlock'], 'Arms of Hadar': ['Warlock'], 'Hunger of Hadar': ['Warlock'], 'Chromatic Orb': ['Sorcerer', 'Wizard'], 'Conjure Animals': ['Druid', 'Ranger'], 'Phantasmal Killer': ['Wizard'], 'Power Word Heal': ['Bard'], 'Crown of Madness': ['Bard', 'Sorcerer', 'Warlock', 'Wizard'], 'Feign Death': ['Bard', 'Cleric', 'Druid', 'Wizard'], 'Friends': ['Bard', 'Sorcerer', 'Warlock', 'Wizard'], 'Compelled Duel': ['Paladin'], 'Ensnaring Strike': ['Ranger'], 'Hail of Thorns': ['Ranger'], 'Lightning Arrow': ['Ranger'], 'Searing Smite': ['Paladin'], 'Thunderous Smite': ['Paladin'], 'Wrathful Smite': ['Paladin'], 'Branding Smite': ['Paladin'], 'Blinding Smite': ['Paladin'], 'Staggering Smite': ['Paladin'], 'Telepathy': ['Wizard'], 'Tsunami': ['Druid'], 'Storm of Vengeance': ['Druid'] };
Object.assign(CL14, {
  'Booming Blade': ['Artificer', 'Sorcerer', 'Warlock', 'Wizard'], 'Green-Flame Blade': ['Artificer', 'Sorcerer', 'Warlock', 'Wizard'], 'Lightning Lure': ['Artificer', 'Sorcerer', 'Warlock', 'Wizard'], 'Mind Sliver': ['Sorcerer', 'Warlock', 'Wizard'], 'Sword Burst': ['Artificer', 'Sorcerer', 'Warlock', 'Wizard'],
  "Tasha's Caustic Brew": ['Artificer', 'Sorcerer', 'Wizard'], 'Intellect Fortress': ['Artificer', 'Bard', 'Sorcerer', 'Warlock', 'Wizard'], 'Spirit Shroud': ['Cleric', 'Paladin', 'Warlock', 'Wizard'], 'Summon Beast': ['Druid', 'Ranger'], 'Summon Fey': ['Druid', 'Ranger', 'Warlock', 'Wizard'],
  'Summon Shadowspawn': ['Warlock', 'Wizard'], 'Summon Shadow Spawn': ['Warlock', 'Wizard'], 'Summon Undead': ['Warlock', 'Wizard'], 'Summon Aberration': ['Warlock', 'Wizard'], 'Summon Construct': ['Artificer', 'Wizard'], 'Summon Elemental': ['Druid', 'Ranger', 'Wizard'], 'Summon Celestial': ['Cleric', 'Paladin'], 'Summon Fiend': ['Warlock', 'Wizard'],
  "Tasha's Mind Whip": ['Sorcerer', 'Wizard'], "Tasha's Otherworldly Guise": ['Sorcerer', 'Warlock', 'Wizard'], 'Blade of Disaster': ['Sorcerer', 'Warlock', 'Wizard'], 'Dream of the Blue Veil': ['Bard', 'Sorcerer', 'Warlock', 'Wizard'],
  "Ashardalon's Stride": ['Artificer', 'Ranger', 'Sorcerer', 'Wizard'], 'Draconic Transformation': ['Druid', 'Sorcerer', 'Wizard'], "Fizban's Platinum Shield": ['Sorcerer', 'Wizard'], "Nathair's Mischief": ['Bard', 'Sorcerer', 'Wizard'], "Raulothim's Psychic Lance": ['Bard', 'Sorcerer', 'Warlock', 'Wizard'], "Rime's Binding Ice": ['Sorcerer', 'Wizard'], 'Summon Draconic Spirit': ['Druid', 'Sorcerer', 'Wizard'],
  "Mordenkainen's Faithful Hound": ['Wizard'], "Mordenkainen's Private Sanctum": ['Wizard'], "Otiluke's Freezing Sphere": ['Wizard'], "Rary's Telepathic Bond": ['Wizard'],
  'Aura of Vitality': ['Paladin'], 'Banishing Smite': ['Paladin'], 'Beast Sense': ['Druid', 'Ranger'], 'Blade Ward': ['Bard', 'Sorcerer', 'Warlock', 'Wizard'], 'Circle of Power': ['Paladin'], 'Cloud of Daggers': ['Bard', 'Sorcerer', 'Warlock', 'Wizard'],
  'Conjure Barrage': ['Ranger'], 'Conjure Volley': ['Ranger'], 'Cordon of Arrows': ['Ranger'], "Crusader's Mantle": ['Paladin'], 'Elemental Weapon': ['Paladin'], "Evard's Black Tentacles": ['Wizard'], 'Feeblemind': ['Bard', 'Druid', 'Warlock', 'Wizard'],
  'Grasping Vine': ['Druid', 'Ranger'], "Leomund's Secret Chest": ['Wizard'], "Leomund's Tiny Hut": ['Bard', 'Wizard'], "Melf's Acid Arrow": ['Wizard'], "Mordenkainen's Sword": ['Bard', 'Wizard'], "Nystul's Magic Aura": ['Wizard'],
  "Otiluke's Resilient Sphere": ['Wizard'], "Otto's Irresistible Dance": ['Bard', 'Wizard'], 'Swift Quiver': ['Ranger'], "Tasha's Hideous Laughter": ['Bard', 'Wizard'], "Tenser's Floating Disk": ['Wizard'], 'Thorn Whip': ['Druid'],
});
const CLKEY = new Map(Object.entries(CL14).map(([k, v]) => [letters(k), v]));
const fromLists = (s) => (spellLists[letters(s.name)] ? [...spellLists[letters(s.name)]].map((c) => c[0].toUpperCase() + c.slice(1)) : null);
for (const s of R.spells) {
  if (s.ed === '2014' && s.src.startsWith("Player's Handbook")) s.cls = CLKEY.get(letters(s.name)) || SPELL_CLS.get(letters(s.name)) || fromLists(s) || [];
  else if (!s.cls.length) s.cls = CLKEY.get(letters(s.name)) || fromLists(s) || SPELL_CLS.get(letters(s.name)) || (s.src.includes('Wildemount') ? ['Wizard'] : []);
}
// sem duplicatas por edição (livro principal primeiro)
const dedup = (arr) => { const m = new Map(); for (const x of arr) { const k = `${x.id}|${x.ed}`; if (!m.has(k)) m.set(k, x); } return [...m.values()]; };
const subKey = (arr) => { const m = new Map(); for (const x of arr) { const k = `${x.cls}|${x.id}|${x.ed}`; if (!m.has(k) || m.get(k).feats.length < x.feats.length) m.set(k, x); } return [...m.values()]; };
// antecedentes: tira os de nome quebrado e completa os oficiais que faltaram
R.backgrounds = R.backgrounds.filter((b) => KNOWN_BG.has(letters(b.name)) || (b.ed === '2024' && /^[A-Z][a-z'’]+( [A-Za-z'’]+){0,3}$/.test(b.name) && b.name.length <= 30));
for (const [name, src, m] of MANUAL_BG) {
  if (R.backgrounds.some((b) => b.ed === '2014' && letters(b.name) === letters(name))) continue;
  if (!TEXTS[src]) continue;
  const t = bookText(src, name);
  R.backgrounds.push({ id: slug(name), name, skills: m.skills, tools: m.tools || [], langs: m.langs || 0, equip: m.equip || '', feature: m.feature || '', feat: m.feat || '', note: [m.langNote && `Idiomas: ${m.langNote}`, m.skillNote && `Perícias: ${m.skillNote}`].filter(Boolean).join(' · '), text: t.text, src, ed: '2014', page: t.page });
}
for (const [name, src, m] of MANUAL_BG24) {
  if (!m.abil || R.backgrounds.some((b) => b.ed === '2024' && letters(b.name) === letters(name)) || !TEXTS[src]) continue;
  const t = bookText(src, name);
  R.backgrounds.push({ id: slug(name), name, ...m, text: t.text, src, ed: '2024', page: t.page });
}
for (const b of R.backgrounds) if (b.name === 'Harper') { b.name = 'Harper Recruit'; b.id = 'harper-recruit'; }
// talentos: nomes, ids e pré-requisitos sem os erros do OCR; tira as entradas que não são talentos
R.feats = require('./feat-fix').fixFeats(R.feats);
// talentos dos antecedentes com o nome certo (lista: SRD + livros)
try { FEAT_NAMES = [...new Set([...JSON.parse(fs.readFileSync(path.join(__dirname, '../../web/dnd/srd.json'), 'utf8')).feats.map((f) => f.name), ...R.feats.map((f) => f.name)])]; } catch { FEAT_NAMES = R.feats.map((f) => f.name); }
for (const b of R.backgrounds) if (b.feat) b.feat = cleanFeat(b.feat);
// espécies: nome curto, sem frases
R.species = R.species.filter((s) => /^[A-Z]/.test(s.name) && s.name.split(' ').length <= 3 && s.name.length <= 26 && !/\b(the|and|of times|you)\b/.test(s.name));
for (const k of ['spells', 'monsters', 'items', 'feats', 'species', 'backgrounds']) R[k] = dedup(R[k]);
R.subclasses = subKey(R.subclasses);
fs.writeFileSync(OUT, JSON.stringify(R));
console.log(report.join('\n'));
console.log('TOTAL', Object.entries(R).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `${k} ${v.length}`).join(' · '), '· classText14', Object.keys(R.classText['2014']).join(','), '· art24', (R.classText['2024'].artificer || []).length);

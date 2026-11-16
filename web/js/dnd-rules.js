// D&D 5e — regras e tabelas mecânicas (2014 e 2024): atributos, perícias, condições, classes,
// espaços de magia, armas, armaduras e equipamento. Os textos das regras vêm do SRD 5.2.1 (CC-BY-4.0)
// e dos livros do próprio anfitrião (data/dnd); aqui ficam só os números e as tabelas.

export const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABN = { str: 'Força', dex: 'Destreza', con: 'Constituição', int: 'Inteligência', wis: 'Sabedoria', cha: 'Carisma' };
export const ABS = { str: 'FOR', dex: 'DES', con: 'CON', int: 'INT', wis: 'SAB', cha: 'CAR' };
export const ABEN = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
export const mod = (s) => Math.floor(((+s || 10) - 10) / 2);
export const sg = (n) => (n >= 0 ? '+' : '') + n;
export const profBonus = (lvl) => 2 + Math.floor((Math.max(1, lvl) - 1) / 4);

export const SKILLS = {
  acrobatics: ['Acrobacia', 'dex'], 'animal handling': ['Adestrar Animais', 'wis'], arcana: ['Arcanismo', 'int'], athletics: ['Atletismo', 'str'],
  deception: ['Enganação', 'cha'], history: ['História', 'int'], insight: ['Intuição', 'wis'], intimidation: ['Intimidação', 'cha'],
  investigation: ['Investigação', 'int'], medicine: ['Medicina', 'wis'], nature: ['Natureza', 'int'], perception: ['Percepção', 'wis'],
  performance: ['Atuação', 'cha'], persuasion: ['Persuasão', 'cha'], religion: ['Religião', 'int'], 'sleight of hand': ['Prestidigitação', 'dex'],
  stealth: ['Furtividade', 'dex'], survival: ['Sobrevivência', 'wis'],
};
export const SKILL_EN = { acrobatics: 'Acrobatics', 'animal handling': 'Animal Handling', arcana: 'Arcana', athletics: 'Athletics', deception: 'Deception', history: 'History', insight: 'Insight', intimidation: 'Intimidation', investigation: 'Investigation', medicine: 'Medicine', nature: 'Nature', perception: 'Perception', performance: 'Performance', persuasion: 'Persuasion', religion: 'Religion', 'sleight of hand': 'Sleight of Hand', stealth: 'Stealth', survival: 'Survival' };

export const DMG = {
  acid: 'ácido', bludgeoning: 'concussão', cold: 'frio', fire: 'fogo', force: 'energia', lightning: 'elétrico', necrotic: 'necrótico',
  piercing: 'perfurante', poison: 'veneno', psychic: 'psíquico', radiant: 'radiante', slashing: 'cortante', thunder: 'trovão', healing: 'cura',
};
export const DMG_COLOR = { acid: '#8bd450', bludgeoning: '#b8a88a', cold: '#8fd3ff', fire: '#ff7a2f', force: '#c58bff', lightning: '#7fb8ff', necrotic: '#7c9a6a', piercing: '#c9c0b0', poison: '#4fbf6a', psychic: '#ff7ad9', radiant: '#ffe680', slashing: '#d8cfc2', thunder: '#a7a2ff', healing: '#6fe08a' };

// condições: nome, ícone, efeito resumido e automação usada nas rolagens
export const CONDITIONS = {
  blinded: { n: 'Cego', i: '🙈', d: 'Falha em testes que dependem de visão. Ataques contra ele têm vantagem; os ataques dele têm desvantagem.', atkDis: 1, defAdv: 1 },
  charmed: { n: 'Enfeitiçado', i: '💗', d: 'Não pode atacar quem o enfeitiçou nem mirá-lo com efeitos nocivos. Quem enfeitiçou tem vantagem em testes sociais contra ele.' },
  deafened: { n: 'Surdo', i: '🔇', d: 'Não ouve e falha em testes que dependem de audição.' },
  exhaustion: { n: 'Exaustão', i: '😩', d: '2024: −2 por nível em todos os Testes de d20 e −5 pés de deslocamento por nível; morre no nível 6. 2014: efeitos cumulativos por nível (desvantagem em testes, deslocamento pela metade, desvantagem em ataques e salvaguardas, PV máximo pela metade, deslocamento 0, morte).', lvl: 1 },
  frightened: { n: 'Amedrontado', i: '😱', d: 'Desvantagem em testes e ataques enquanto a fonte do medo estiver à vista; não pode se aproximar dela.', atkDis: 1, chkDis: 1 },
  grappled: { n: 'Agarrado', i: '🤼', d: 'Deslocamento 0. (2024: desvantagem em ataques contra alvos que não sejam quem o agarrou.)', speed0: 1 },
  incapacitated: { n: 'Incapacitado', i: '💫', d: 'Não pode realizar ações, ações bônus nem reações. (2024: perde a Concentração e tem desvantagem na Iniciativa.)' },
  invisible: { n: 'Invisível', i: '👻', d: 'Ataques contra ele têm desvantagem; os ataques dele têm vantagem.', atkAdv: 1, defDis: 1 },
  paralyzed: { n: 'Paralisado', i: '⚡', d: 'Incapacitado, não se move. Falha em salvaguardas de FOR e DES. Ataques contra ele têm vantagem e um acerto a até 1,5 m é crítico.', defAdv: 1, autoFailStrDex: 1, crit5: 1, speed0: 1 },
  petrified: { n: 'Petrificado', i: '🗿', d: 'Vira pedra: incapacitado, resistência a todo dano, imune a veneno. Ataques contra ele têm vantagem; falha em salvaguardas de FOR e DES.', defAdv: 1, autoFailStrDex: 1, resAll: 1, speed0: 1 },
  poisoned: { n: 'Envenenado', i: '🤢', d: 'Desvantagem em jogadas de ataque e testes de atributo.', atkDis: 1, chkDis: 1 },
  prone: { n: 'Caído', i: '🛌', d: 'Só rasteja. Desvantagem nos próprios ataques. Ataques a até 1,5 m contra ele têm vantagem; de mais longe, desvantagem.', atkDis: 1, proneDef: 1 },
  restrained: { n: 'Contido', i: '⛓', d: 'Deslocamento 0. Ataques contra ele têm vantagem; os dele, desvantagem. Desvantagem em salvaguardas de DES.', atkDis: 1, defAdv: 1, dexSaveDis: 1, speed0: 1 },
  stunned: { n: 'Atordoado', i: '😵', d: 'Incapacitado. Falha em salvaguardas de FOR e DES. Ataques contra ele têm vantagem.', defAdv: 1, autoFailStrDex: 1 },
  unconscious: { n: 'Inconsciente', i: '💤', d: 'Incapacitado e caído, larga o que segura. Falha em salvaguardas de FOR e DES. Ataques contra ele têm vantagem; acerto a até 1,5 m é crítico.', defAdv: 1, autoFailStrDex: 1, crit5: 1, speed0: 1 },
  // estados úteis no VTT
  concentrating: { n: 'Concentrando', i: '🔮', d: 'Mantendo uma magia de Concentração. Ao sofrer dano: salvaguarda de CON (CD 10 ou metade do dano, o que for maior; máximo 30 em 2024).' },
  bloodied: { n: 'Sangrando', i: '🩸', d: 'Com metade dos PV ou menos.' },
  dodging: { n: 'Esquivando', i: '🌀', d: 'Ação Esquivar: ataques contra ele têm desvantagem e ele tem vantagem em salvaguardas de DES.', defDis: 1 },
  raging: { n: 'Em Fúria', i: '🔥', d: 'Vantagem em testes e salvaguardas de FOR; bônus no dano de FOR; resistência a dano cortante, perfurante e de concussão.' },
  hidden: { n: 'Escondido', i: '🫥', d: 'Escondido: ataques dele têm vantagem até ser descoberto.', atkAdv: 1 },
  dead: { n: 'Morto', i: '💀', d: 'Morto.' },
};

// ---------------------------------------------------------------- classes
export const CLASS_PT = { barbarian: 'Bárbaro', bard: 'Bardo', cleric: 'Clérigo', druid: 'Druida', fighter: 'Guerreiro', monk: 'Monge', paladin: 'Paladino', ranger: 'Patrulheiro', rogue: 'Ladino', sorcerer: 'Feiticeiro', warlock: 'Bruxo', wizard: 'Mago', artificer: 'Artífice' };
export const CLASS_EN = { barbarian: 'Barbarian', bard: 'Bard', cleric: 'Cleric', druid: 'Druid', fighter: 'Fighter', monk: 'Monk', paladin: 'Paladin', ranger: 'Ranger', rogue: 'Rogue', sorcerer: 'Sorcerer', warlock: 'Warlock', wizard: 'Wizard', artificer: 'Artificer' };
export const SUBCLASS_PT = { barbarian: 'Caminho Primal', bard: 'Colégio de Bardo', cleric: 'Domínio Divino', druid: 'Círculo Druídico', fighter: 'Arquétipo Marcial', monk: 'Tradição Monástica', paladin: 'Juramento Sagrado', ranger: 'Arquétipo de Patrulheiro', rogue: 'Arquétipo Ladino', sorcerer: 'Origem de Feitiçaria', warlock: 'Patrono Transcendental', wizard: 'Tradição Arcana', artificer: 'Especialização' };

const T20 = (a) => (l) => a[Math.max(1, Math.min(20, l)) - 1];
const STEP = (pairs) => (l) => { let v = 0; for (const [from, x] of pairs) if (l >= from) v = x; return v; };
const ALL_SKILLS = Object.keys(SKILLS);

// Espaços de magia por nível de conjurador (iguais nas duas edições)
export const FULL_SLOTS = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
const PACT = [[1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5]];
export const pactSlots = (l) => { const [n, lv] = PACT[Math.max(1, Math.min(20, l)) - 1]; return { n, lv }; };

/** Nível de conjurador de uma classe para a tabela de multiclasse. */
export function casterLevel(cls, lvl, ed, sub) {
  const c = classDef(cls, ed);
  if (!c) return 0;
  const t = c.caster === 'third' || (sub && THIRD_SUBS.includes(sub)) ? 'third' : c.caster;
  if (t === 'full') return lvl;
  if (t === 'half') return cls === 'artificer' || ed === '2024' ? Math.ceil(lvl / 2) : Math.floor(lvl / 2);
  if (t === 'third') return Math.floor(lvl / 3);
  return 0;
}
export const THIRD_SUBS = ['eldritch-knight', 'arcane-trickster'];

/** Espaços de magia do personagem (classes = [{cls, lvl, sub}]). Usa a tabela de multiclasse. */
export function slotsFor(classes, ed) {
  const casters = classes.filter((c) => casterLevel(c.cls, c.lvl, ed, c.sub) > 0);
  if (!casters.length) return [];
  let cl;
  if (casters.length === 1) {
    const c = casters[0];
    const d = classDef(c.cls, ed);
    const t = THIRD_SUBS.includes(c.sub) ? 'third' : d.caster;
    if (t === 'full') cl = c.lvl;
    else if (t === 'half') return halfSlots(c.lvl, ed, c.cls);
    else if (t === 'third') return thirdSlots(c.lvl);
  } else cl = casters.reduce((s, c) => s + casterLevel(c.cls, c.lvl, ed, c.sub), 0);
  return cl ? FULL_SLOTS[Math.min(20, cl) - 1].slice() : [];
}
function halfSlots(l, ed, cls) {
  const start = ed === '2024' || cls === 'artificer' ? 1 : 2;
  if (l < start) return [];
  const eff = Math.ceil(l / 2);
  if (eff === 1) return [2];
  return FULL_SLOTS[eff - 1].slice(0, 5).map((n, i) => (i === 0 ? Math.min(4, n) : n));
}
function thirdSlots(l) {
  if (l < 3) return [];
  const T = { 3: [2], 4: [3], 5: [3], 6: [3], 7: [4, 2], 8: [4, 2], 9: [4, 2], 10: [4, 3], 11: [4, 3], 12: [4, 3], 13: [4, 3, 2], 14: [4, 3, 2], 15: [4, 3, 2], 16: [4, 3, 3], 17: [4, 3, 3], 18: [4, 3, 3], 19: [4, 3, 3, 1], 20: [4, 3, 3, 1] };
  return T[l].slice();
}

// Classes: valores mecânicos. feat = características por nível (nomes no idioma dos livros).
// sub = níveis das características de subclasse. res = recursos com usos e descanso.
const C14 = {
  barbarian: { hd: 12, prim: ['str'], saves: ['str', 'con'], armor: ['light', 'medium', 'shield'], weapons: ['simple', 'martial'], skills: [2, ['animal handling', 'athletics', 'intimidation', 'nature', 'perception', 'survival']], subLvl: 3, sub: [3, 6, 10, 14], asi: [4, 8, 12, 16, 19],
    feat: { 1: ['Rage', 'Unarmored Defense'], 2: ['Reckless Attack', 'Danger Sense'], 3: ['Primal Path'], 5: ['Extra Attack', 'Fast Movement'], 7: ['Feral Instinct'], 9: ['Brutal Critical (1 die)'], 11: ['Relentless Rage'], 13: ['Brutal Critical (2 dice)'], 15: ['Persistent Rage'], 17: ['Brutal Critical (3 dice)'], 18: ['Indomitable Might'], 20: ['Primal Champion'] },
    res: [{ id: 'rage', n: 'Fúria', uses: T20([2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 99]), reset: 'long' }], cols: { rageDmg: STEP([[1, 2], [9, 3], [16, 4]]) }, unarmored: 'con', extraAttack: [5] },
  bard: { hd: 8, prim: ['cha'], saves: ['dex', 'cha'], armor: ['light'], weapons: ['simple', 'hand crossbow', 'longsword', 'rapier', 'shortsword'], skills: [3, ALL_SKILLS], tools: '3 instrumentos musicais', subLvl: 3, sub: [3, 6, 14], asi: [4, 8, 12, 16, 19],
    caster: 'full', castAb: 'cha', known: T20([4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22]), cantrips: STEP([[1, 2], [4, 3], [10, 4]]),
    feat: { 1: ['Spellcasting', 'Bardic Inspiration'], 2: ['Jack of All Trades', 'Song of Rest'], 3: ['Bard College', 'Expertise'], 5: ['Font of Inspiration'], 6: ['Countercharm'], 10: ['Expertise', 'Magical Secrets'], 14: ['Magical Secrets'], 18: ['Magical Secrets'], 20: ['Superior Inspiration'] },
    res: [{ id: 'inspiration', n: 'Inspiração de Bardo', uses: (l, a) => Math.max(1, a.cha), reset: (l) => (l >= 5 ? 'short' : 'long') }], cols: { inspDie: STEP([[1, 6], [5, 8], [10, 10], [15, 12]]) }, expertise: { 3: 2, 10: 2 } },
  cleric: { hd: 8, prim: ['wis'], saves: ['wis', 'cha'], armor: ['light', 'medium', 'shield'], weapons: ['simple'], skills: [2, ['history', 'insight', 'medicine', 'persuasion', 'religion']], subLvl: 1, sub: [1, 2, 6, 8, 17], asi: [4, 8, 12, 16, 19],
    caster: 'full', castAb: 'wis', prepared: 'level', cantrips: STEP([[1, 3], [4, 4], [10, 5]]),
    feat: { 1: ['Spellcasting', 'Divine Domain'], 2: ['Channel Divinity: Turn Undead'], 5: ['Destroy Undead'], 10: ['Divine Intervention'], 20: ['Divine Intervention Improvement'] },
    res: [{ id: 'channel', n: 'Canalizar Divindade', uses: STEP([[2, 1], [6, 2], [18, 3]]), reset: 'short' }] },
  druid: { hd: 8, prim: ['wis'], saves: ['int', 'wis'], armor: ['light', 'medium', 'shield'], weapons: ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear'], skills: [2, ['arcana', 'animal handling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival']], tools: 'Kit de herbalismo', subLvl: 2, sub: [2, 6, 10, 14], asi: [4, 8, 12, 16, 19],
    caster: 'full', castAb: 'wis', prepared: 'level', cantrips: STEP([[1, 2], [4, 3], [10, 4]]),
    feat: { 1: ['Druidic', 'Spellcasting'], 2: ['Wild Shape', 'Druid Circle'], 18: ['Timeless Body', 'Beast Spells'], 20: ['Archdruid'] },
    res: [{ id: 'wildshape', n: 'Forma Selvagem', uses: (l) => (l >= 20 ? 99 : l >= 2 ? 2 : 0), reset: 'short' }] },
  fighter: { hd: 10, prim: ['str', 'dex'], saves: ['str', 'con'], armor: ['light', 'medium', 'heavy', 'shield'], weapons: ['simple', 'martial'], skills: [2, ['acrobatics', 'animal handling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival']], subLvl: 3, sub: [3, 7, 10, 15, 18], asi: [4, 6, 8, 12, 14, 16, 19],
    feat: { 1: ['Fighting Style', 'Second Wind'], 2: ['Action Surge'], 3: ['Martial Archetype'], 5: ['Extra Attack'], 9: ['Indomitable'], 11: ['Extra Attack (2)'], 20: ['Extra Attack (3)'] },
    res: [{ id: 'secondwind', n: 'Retomar o Fôlego', uses: () => 1, reset: 'short' }, { id: 'surge', n: 'Surto de Ação', uses: STEP([[2, 1], [17, 2]]), reset: 'short' }, { id: 'indomitable', n: 'Indomável', uses: STEP([[9, 1], [13, 2], [17, 3]]), reset: 'long' }], extraAttack: [5, 11, 20], style: 1 },
  monk: { hd: 8, prim: ['dex', 'wis'], saves: ['str', 'dex'], armor: [], weapons: ['simple', 'shortsword'], skills: [2, ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth']], tools: '1 ferramenta de artesão ou instrumento', subLvl: 3, sub: [3, 6, 11, 17], asi: [4, 8, 12, 16, 19],
    feat: { 1: ['Unarmored Defense', 'Martial Arts'], 2: ['Ki', 'Unarmored Movement'], 3: ['Monastic Tradition', 'Deflect Missiles'], 4: ['Slow Fall'], 5: ['Extra Attack', 'Stunning Strike'], 6: ['Ki-Empowered Strikes'], 7: ['Evasion', 'Stillness of Mind'], 10: ['Purity of Body'], 13: ['Tongue of the Sun and Moon'], 14: ['Diamond Soul'], 15: ['Timeless Body'], 18: ['Empty Body'], 20: ['Perfect Self'] },
    res: [{ id: 'ki', n: 'Ki', uses: (l) => (l >= 2 ? l : 0), reset: 'short' }], cols: { martialDie: STEP([[1, 4], [5, 6], [11, 8], [17, 10]]), move: STEP([[2, 10], [6, 15], [10, 20], [14, 25], [18, 30]]) }, unarmored: 'wis', extraAttack: [5] },
  paladin: { hd: 10, prim: ['str', 'cha'], saves: ['wis', 'cha'], armor: ['light', 'medium', 'heavy', 'shield'], weapons: ['simple', 'martial'], skills: [2, ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion']], subLvl: 3, sub: [3, 7, 15, 20], asi: [4, 8, 12, 16, 19],
    caster: 'half', castAb: 'cha', prepared: 'half',
    feat: { 1: ['Divine Sense', 'Lay on Hands'], 2: ['Fighting Style', 'Spellcasting', 'Divine Smite'], 3: ['Divine Health', 'Sacred Oath'], 5: ['Extra Attack'], 6: ['Aura of Protection'], 10: ['Aura of Courage'], 11: ['Improved Divine Smite'], 14: ['Cleansing Touch'] },
    res: [{ id: 'layonhands', n: 'Cura pelas Mãos (pontos)', uses: (l) => 5 * l, reset: 'long', pool: 1 }, { id: 'divinesense', n: 'Sentido Divino', uses: (l, a) => 1 + Math.max(0, a.cha), reset: 'long' }, { id: 'channel', n: 'Canalizar Divindade', uses: (l) => (l >= 3 ? 1 : 0), reset: 'short' }], extraAttack: [5], style: 2 },
  ranger: { hd: 10, prim: ['dex', 'wis'], saves: ['str', 'dex'], armor: ['light', 'medium', 'shield'], weapons: ['simple', 'martial'], skills: [3, ['animal handling', 'athletics', 'insight', 'investigation', 'nature', 'perception', 'stealth', 'survival']], subLvl: 3, sub: [3, 7, 11, 15], asi: [4, 8, 12, 16, 19],
    caster: 'half', castAb: 'wis', known: T20([0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11]),
    feat: { 1: ['Favored Enemy', 'Natural Explorer'], 2: ['Fighting Style', 'Spellcasting'], 3: ['Ranger Archetype', 'Primeval Awareness'], 5: ['Extra Attack'], 8: ["Land's Stride"], 10: ['Hide in Plain Sight'], 14: ['Vanish'], 18: ['Feral Senses'], 20: ['Foe Slayer'] },
    extraAttack: [5], style: 2 },
  rogue: { hd: 8, prim: ['dex'], saves: ['dex', 'int'], armor: ['light'], weapons: ['simple', 'hand crossbow', 'longsword', 'rapier', 'shortsword'], skills: [4, ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleight of hand', 'stealth']], tools: "Ferramentas de ladrão", subLvl: 3, sub: [3, 9, 13, 17], asi: [4, 8, 10, 12, 16, 19],
    feat: { 1: ['Expertise', 'Sneak Attack', "Thieves' Cant"], 2: ['Cunning Action'], 3: ['Roguish Archetype'], 5: ['Uncanny Dodge'], 6: ['Expertise'], 7: ['Evasion'], 11: ['Reliable Talent'], 14: ['Blindsense'], 15: ['Slippery Mind'], 18: ['Elusive'], 20: ['Stroke of Luck'] },
    res: [{ id: 'luck', n: 'Golpe de Sorte', uses: (l) => (l >= 20 ? 1 : 0), reset: 'short' }], cols: { sneak: (l) => Math.ceil(l / 2) }, expertise: { 1: 2, 6: 2 } },
  sorcerer: { hd: 6, prim: ['cha'], saves: ['con', 'cha'], armor: [], weapons: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'], skills: [2, ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion']], subLvl: 1, sub: [1, 6, 14, 18], asi: [4, 8, 12, 16, 19],
    caster: 'full', castAb: 'cha', known: T20([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15]), cantrips: STEP([[1, 4], [4, 5], [10, 6]]),
    feat: { 1: ['Spellcasting', 'Sorcerous Origin'], 2: ['Font of Magic'], 3: ['Metamagic'], 10: ['Metamagic'], 17: ['Metamagic'], 20: ['Sorcerous Restoration'] },
    res: [{ id: 'sorcery', n: 'Pontos de Feitiçaria', uses: (l) => (l >= 2 ? l : 0), reset: 'long' }], metamagic: { 3: 2, 10: 1, 17: 1 } },
  warlock: { hd: 8, prim: ['cha'], saves: ['wis', 'cha'], armor: ['light'], weapons: ['simple'], skills: [2, ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion']], subLvl: 1, sub: [1, 6, 10, 14], asi: [4, 8, 12, 16, 19],
    caster: 'pact', castAb: 'cha', known: T20([2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15]), cantrips: STEP([[1, 2], [4, 3], [10, 4]]), invocations: T20([0, 2, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8]),
    feat: { 1: ['Otherworldly Patron', 'Pact Magic'], 2: ['Eldritch Invocations'], 3: ['Pact Boon'], 11: ['Mystic Arcanum (6th level)'], 13: ['Mystic Arcanum (7th level)'], 15: ['Mystic Arcanum (8th level)'], 17: ['Mystic Arcanum (9th level)'], 20: ['Eldritch Master'] } },
  wizard: { hd: 6, prim: ['int'], saves: ['int', 'wis'], armor: [], weapons: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'], skills: [2, ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion']], subLvl: 2, sub: [2, 6, 10, 14], asi: [4, 8, 12, 16, 19],
    caster: 'full', castAb: 'int', prepared: 'level', cantrips: STEP([[1, 3], [4, 4], [10, 5]]), book: true,
    feat: { 1: ['Spellcasting', 'Arcane Recovery'], 2: ['Arcane Tradition'], 18: ['Spell Mastery'], 20: ['Signature Spells'] },
    res: [{ id: 'arcanerecovery', n: 'Recuperação Arcana', uses: () => 1, reset: 'long' }] },
  artificer: { hd: 8, prim: ['int'], saves: ['con', 'int'], armor: ['light', 'medium', 'shield'], weapons: ['simple', 'firearms'], skills: [2, ['arcana', 'history', 'investigation', 'medicine', 'nature', 'perception', 'sleight of hand']], tools: "Ferramentas de ladrão, de funileiro e 1 de artesão", subLvl: 3, sub: [3, 5, 9, 15], asi: [4, 8, 12, 16, 19],
    caster: 'half', castAb: 'int', prepared: 'halfUp', cantrips: STEP([[1, 2], [10, 3], [14, 4]]),
    feat: { 1: ['Magical Tinkering', 'Spellcasting'], 2: ['Infuse Item'], 3: ['Artificer Specialist', 'The Right Tool for the Job'], 6: ['Tool Expertise'], 7: ['Flash of Genius'], 10: ['Magic Item Adept'], 11: ['Spell-Storing Item'], 14: ['Magic Item Savant'], 18: ['Magic Item Master'], 20: ['Soul of Artifice'] },
    res: [{ id: 'genius', n: 'Lampejo de Genialidade', uses: (l, a) => (l >= 7 ? Math.max(1, a.int) : 0), reset: 'long' }], cols: { infusions: STEP([[2, 4], [6, 6], [10, 8], [14, 10], [18, 12]]) } },
};

const C24 = {
  barbarian: { ...C14.barbarian, subLvl: 3, sub: [3, 6, 10, 14], asi: [4, 8, 12, 16], epic: 19, mastery: STEP([[1, 2], [4, 3], [10, 4]]),
    res: [{ id: 'rage', n: 'Fúria', uses: T20([2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6]), reset: 'long', shortPlus1: true }], feat: null },
  bard: { ...C14.bard, weapons: ['simple'], subLvl: 3, sub: [3, 6, 14], asi: [4, 8, 12, 16], epic: 19, known: null, prepared: 'table', prepTable: T20([4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22]), expertise: { 2: 2, 9: 2 }, feat: null },
  cleric: { ...C14.cleric, subLvl: 3, sub: [3, 6, 17], asi: [4, 8, 12, 16], epic: 19, prepared: 'table', prepTable: T20([4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22]),
    res: [{ id: 'channel', n: 'Canalizar Divindade', uses: STEP([[2, 2], [6, 3], [18, 4]]), reset: 'long', shortPlus1: true }], feat: null },
  druid: { ...C14.druid, armor: ['light', 'shield'], weapons: ['simple'], subLvl: 3, sub: [3, 6, 10, 14], asi: [4, 8, 12, 16], epic: 19, prepared: 'table', prepTable: T20([4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22]),
    res: [{ id: 'wildshape', n: 'Forma Selvagem', uses: STEP([[2, 2], [6, 3], [17, 4]]), reset: 'long', shortPlus1: true }], feat: null },
  fighter: { ...C14.fighter, skills: [2, ['acrobatics', 'animal handling', 'athletics', 'history', 'insight', 'intimidation', 'persuasion', 'perception', 'survival']], asi: [4, 6, 8, 12, 14, 16], epic: 19, mastery: STEP([[1, 3], [4, 4], [10, 5], [16, 6]]),
    res: [{ id: 'secondwind', n: 'Retomar o Fôlego', uses: STEP([[1, 2], [4, 3], [10, 4]]), reset: 'long', shortPlus1: true }, { id: 'surge', n: 'Surto de Ação', uses: STEP([[2, 1], [17, 2]]), reset: 'short' }, { id: 'indomitable', n: 'Indomável', uses: STEP([[9, 1], [13, 2], [17, 3]]), reset: 'long' }], feat: null },
  monk: { ...C14.monk, weapons: ['simple', 'martial-light'], asi: [4, 8, 12, 16], epic: 19,
    res: [{ id: 'ki', n: 'Pontos de Foco', uses: (l) => (l >= 2 ? l : 0), reset: 'short' }], cols: { martialDie: STEP([[1, 6], [5, 8], [11, 10], [17, 12]]), move: STEP([[2, 10], [6, 15], [10, 20], [14, 25], [18, 30]]) }, feat: null },
  paladin: { ...C14.paladin, asi: [4, 8, 12, 16], epic: 19, prepared: 'table', prepTable: T20([2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15]), mastery: () => 2,
    res: [{ id: 'layonhands', n: 'Cura pelas Mãos (pontos)', uses: (l) => 5 * l, reset: 'long', pool: 1 }, { id: 'channel', n: 'Canalizar Divindade', uses: STEP([[3, 2], [11, 3]]), reset: 'long', shortPlus1: true }], style: 2, feat: null },
  ranger: { ...C14.ranger, asi: [4, 8, 12, 16], epic: 19, known: null, prepared: 'table', prepTable: T20([2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15]), mastery: () => 2,
    res: [{ id: 'favored', n: 'Inimigo Favorito (Marca do Caçador grátis)', uses: STEP([[1, 2], [5, 3], [9, 4], [13, 5], [17, 6]]), reset: 'long' }], expertise: { 2: 1, 9: 2 }, style: 2, feat: null },
  rogue: { ...C14.rogue, weapons: ['simple', 'martial-finesse-light'], asi: [4, 8, 10, 12, 16], epic: 19, mastery: () => 2, res: [{ id: 'luck', n: 'Golpe de Sorte', uses: (l) => (l >= 20 ? 1 : 0), reset: 'short' }], feat: null },
  sorcerer: { ...C14.sorcerer, weapons: ['simple'], subLvl: 3, sub: [3, 6, 14, 18], asi: [4, 8, 12, 16], epic: 19, known: null, prepared: 'table', prepTable: T20([2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22]),
    res: [{ id: 'sorcery', n: 'Pontos de Feitiçaria', uses: (l) => (l >= 2 ? l : 0), reset: 'long' }, { id: 'innate', n: 'Feitiçaria Inata', uses: () => 2, reset: 'long' }], metamagic: { 2: 2, 10: 2, 17: 2 }, feat: null },
  warlock: { ...C14.warlock, subLvl: 3, sub: [3, 6, 10, 14], asi: [4, 8, 12, 16], epic: 19, known: null, prepared: 'table', prepTable: T20([2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15]), invocations: T20([1, 3, 3, 3, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 10, 10, 10]),
    res: [{ id: 'magicalcunning', n: 'Astúcia Mágica', uses: (l) => (l >= 2 ? 1 : 0), reset: 'long' }], feat: null },
  wizard: { ...C14.wizard, weapons: ['simple'], subLvl: 3, sub: [3, 6, 10, 14], asi: [4, 8, 12, 16], epic: 19, prepared: 'table', prepTable: T20([4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25]), feat: null },
  artificer: { ...C14.artificer, prepared: 'table', prepTable: T20([2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15]), cols: { replicate: STEP([[2, 4], [6, 5], [10, 6], [14, 7], [18, 8]]) } },
};
export const CLASSES = { '2014': C14, '2024': C24 };
export const classDef = (cls, ed) => CLASSES[ed === '2014' ? '2014' : '2024'][cls];

/** Valores derivados de uma coluna/recurso de classe. a = modificadores {str..cha}. */
export function resourcesFor(cls, lvl, ed, a) {
  const c = classDef(cls, ed);
  return (c?.res || []).map((r) => ({ id: r.id, n: r.n, max: Math.max(0, r.uses(lvl, a) | 0), reset: typeof r.reset === 'function' ? r.reset(lvl) : r.reset, pool: !!r.pool, shortPlus1: !!r.shortPlus1 })).filter((r) => r.max > 0);
}

// ---------------------------------------------------------------- armas
// [nome, categoria, dano, tipo, propriedades, maestria(2024), custo gp, peso lb, alcance]
const W = (n, cat, d, t, props, mastery, cost, wt, range) => ({ id: n.toLowerCase().replace(/[^a-z]+/g, '-'), name: n, cat, d, t, props, mastery, cost, wt, range });
export const WEAPONS = [
  W('Club', 'simple-melee', '1d4', 'bludgeoning', ['light'], 'Slow', 0.1, 2),
  W('Dagger', 'simple-melee', '1d4', 'piercing', ['finesse', 'light', 'thrown'], 'Nick', 2, 1, [20, 60]),
  W('Greatclub', 'simple-melee', '1d8', 'bludgeoning', ['two-handed'], 'Push', 0.2, 10),
  W('Handaxe', 'simple-melee', '1d6', 'slashing', ['light', 'thrown'], 'Vex', 5, 2, [20, 60]),
  W('Javelin', 'simple-melee', '1d6', 'piercing', ['thrown'], 'Slow', 0.5, 2, [30, 120]),
  W('Light Hammer', 'simple-melee', '1d4', 'bludgeoning', ['light', 'thrown'], 'Nick', 2, 2, [20, 60]),
  W('Mace', 'simple-melee', '1d6', 'bludgeoning', [], 'Sap', 5, 4),
  W('Quarterstaff', 'simple-melee', '1d6', 'bludgeoning', ['versatile:1d8'], 'Topple', 0.2, 4),
  W('Sickle', 'simple-melee', '1d4', 'slashing', ['light'], 'Nick', 1, 2),
  W('Spear', 'simple-melee', '1d6', 'piercing', ['thrown', 'versatile:1d8'], 'Sap', 1, 3, [20, 60]),
  W('Dart', 'simple-ranged', '1d4', 'piercing', ['finesse', 'thrown'], 'Vex', 0.05, 0.25, [20, 60]),
  W('Light Crossbow', 'simple-ranged', '1d8', 'piercing', ['ammunition', 'loading', 'two-handed'], 'Slow', 25, 5, [80, 320]),
  W('Shortbow', 'simple-ranged', '1d6', 'piercing', ['ammunition', 'two-handed'], 'Vex', 25, 2, [80, 320]),
  W('Sling', 'simple-ranged', '1d4', 'bludgeoning', ['ammunition'], 'Slow', 0.1, 0, [30, 120]),
  W('Battleaxe', 'martial-melee', '1d8', 'slashing', ['versatile:1d10'], 'Topple', 10, 4),
  W('Flail', 'martial-melee', '1d8', 'bludgeoning', [], 'Sap', 10, 2),
  W('Glaive', 'martial-melee', '1d10', 'slashing', ['heavy', 'reach', 'two-handed'], 'Graze', 20, 6),
  W('Greataxe', 'martial-melee', '1d12', 'slashing', ['heavy', 'two-handed'], 'Cleave', 30, 7),
  W('Greatsword', 'martial-melee', '2d6', 'slashing', ['heavy', 'two-handed'], 'Graze', 50, 6),
  W('Halberd', 'martial-melee', '1d10', 'slashing', ['heavy', 'reach', 'two-handed'], 'Cleave', 20, 6),
  W('Lance', 'martial-melee', '1d10', 'piercing', ['heavy', 'reach', 'two-handed'], 'Topple', 10, 6),
  W('Longsword', 'martial-melee', '1d8', 'slashing', ['versatile:1d10'], 'Sap', 15, 3),
  W('Maul', 'martial-melee', '2d6', 'bludgeoning', ['heavy', 'two-handed'], 'Topple', 10, 10),
  W('Morningstar', 'martial-melee', '1d8', 'piercing', [], 'Sap', 15, 4),
  W('Pike', 'martial-melee', '1d10', 'piercing', ['heavy', 'reach', 'two-handed'], 'Push', 5, 18),
  W('Rapier', 'martial-melee', '1d8', 'piercing', ['finesse'], 'Vex', 25, 2),
  W('Scimitar', 'martial-melee', '1d6', 'slashing', ['finesse', 'light'], 'Nick', 25, 3),
  W('Shortsword', 'martial-melee', '1d6', 'piercing', ['finesse', 'light'], 'Vex', 10, 2),
  W('Trident', 'martial-melee', '1d8', 'piercing', ['thrown', 'versatile:1d10'], 'Topple', 5, 4, [20, 60]),
  W('War Pick', 'martial-melee', '1d8', 'piercing', ['versatile:1d10'], 'Sap', 5, 2),
  W('Warhammer', 'martial-melee', '1d8', 'bludgeoning', ['versatile:1d10'], 'Push', 15, 2),
  W('Whip', 'martial-melee', '1d4', 'slashing', ['finesse', 'reach'], 'Slow', 2, 3),
  W('Blowgun', 'martial-ranged', '1', 'piercing', ['ammunition', 'loading'], 'Vex', 10, 1, [25, 100]),
  W('Hand Crossbow', 'martial-ranged', '1d6', 'piercing', ['ammunition', 'light', 'loading'], 'Vex', 75, 3, [30, 120]),
  W('Heavy Crossbow', 'martial-ranged', '1d10', 'piercing', ['ammunition', 'heavy', 'loading', 'two-handed'], 'Push', 50, 18, [100, 400]),
  W('Longbow', 'martial-ranged', '1d8', 'piercing', ['ammunition', 'heavy', 'two-handed'], 'Slow', 50, 2, [150, 600]),
  W('Musket', 'martial-ranged', '1d12', 'piercing', ['ammunition', 'loading', 'two-handed'], 'Slow', 500, 10, [40, 120]),
  W('Pistol', 'martial-ranged', '1d10', 'piercing', ['ammunition', 'loading'], 'Vex', 250, 3, [30, 90]),
  W('Net', 'martial-ranged', '0', 'bludgeoning', ['special', 'thrown'], '', 1, 3, [5, 15]),
];
// diferenças da edição de 2014
export const WEAPONS_2014 = { Lance: { d: '1d12', props: ['reach', 'special'] }, Trident: { d: '1d6', props: ['thrown', 'versatile:1d8'] }, 'War Pick': { props: [] } };
export const MASTERY = {
  Cleave: 'Trespassar: ao acertar, pode fazer um ataque extra contra outra criatura a até 1,5 m do alvo (dano sem o modificador de atributo, exceto se negativo). Uma vez por turno.',
  Graze: 'Raspão: ao errar, causa dano igual ao modificador de atributo usado no ataque.',
  Nick: 'Talho: o ataque extra da propriedade Leve faz parte da ação de Ataque, não da ação bônus. Uma vez por turno.',
  Push: 'Empurrar: ao acertar, empurra o alvo (Grande ou menor) até 3 m para longe.',
  Sap: 'Enfraquecer: ao acertar, o alvo tem desvantagem na próxima jogada de ataque antes do seu próximo turno.',
  Slow: 'Lentidão: ao acertar e causar dano, o deslocamento do alvo cai 3 m até o início do seu próximo turno.',
  Topple: 'Derrubar: ao acertar, o alvo faz salvaguarda de CON (CD 8 + mod. + proficiência) ou fica Caído.',
  Vex: 'Irritar: ao acertar e causar dano, você tem vantagem no próximo ataque contra essa criatura antes do fim do seu próximo turno.',
};
export const PROP_PT = { light: 'Leve', finesse: 'Acuidade', thrown: 'Arremesso', 'two-handed': 'Duas Mãos', versatile: 'Versátil', heavy: 'Pesada', reach: 'Alcance', ammunition: 'Munição', loading: 'Recarga', special: 'Especial' };

// ---------------------------------------------------------------- armaduras
export const ARMORS = [
  { id: 'padded', name: 'Padded Armor', type: 'light', ac: 11, dex: 99, stealth: true, cost: 5, wt: 8 },
  { id: 'leather', name: 'Leather Armor', type: 'light', ac: 11, dex: 99, cost: 10, wt: 10 },
  { id: 'studded-leather', name: 'Studded Leather Armor', type: 'light', ac: 12, dex: 99, cost: 45, wt: 13 },
  { id: 'hide', name: 'Hide Armor', type: 'medium', ac: 12, dex: 2, cost: 10, wt: 12 },
  { id: 'chain-shirt', name: 'Chain Shirt', type: 'medium', ac: 13, dex: 2, cost: 50, wt: 20 },
  { id: 'scale-mail', name: 'Scale Mail', type: 'medium', ac: 14, dex: 2, stealth: true, cost: 50, wt: 45 },
  { id: 'breastplate', name: 'Breastplate', type: 'medium', ac: 14, dex: 2, cost: 400, wt: 20 },
  { id: 'half-plate', name: 'Half Plate Armor', type: 'medium', ac: 15, dex: 2, stealth: true, cost: 750, wt: 40 },
  { id: 'ring-mail', name: 'Ring Mail', type: 'heavy', ac: 14, dex: 0, stealth: true, cost: 30, wt: 40 },
  { id: 'chain-mail', name: 'Chain Mail', type: 'heavy', ac: 16, dex: 0, str: 13, stealth: true, cost: 75, wt: 55 },
  { id: 'splint', name: 'Splint Armor', type: 'heavy', ac: 17, dex: 0, str: 15, stealth: true, cost: 200, wt: 60 },
  { id: 'plate', name: 'Plate Armor', type: 'heavy', ac: 18, dex: 0, str: 15, stealth: true, cost: 1500, wt: 65 },
  { id: 'shield', name: 'Shield', type: 'shield', ac: 2, cost: 10, wt: 6 },
];

// ---------------------------------------------------------------- equipamento de aventura
const G = (name, cost, wt, extra = {}) => ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, cost, wt, ...extra });
export const GEAR = [
  G('Acid (vial)', 25, 1), G("Alchemist's Fire (flask)", 50, 1), G('Antitoxin', 50, 0), G('Arrows (20)', 1, 1, { ammo: 'arrow', qty: 20 }), G('Bolts (20)', 1, 1.5, { ammo: 'bolt', qty: 20 }),
  G('Sling Bullets (20)', 0.04, 1.5, { ammo: 'bullet', qty: 20 }), G('Needles (50)', 1, 1, { ammo: 'needle', qty: 50 }), G('Firearm Bullets (10)', 3, 2, { ammo: 'firearm', qty: 10 }),
  G('Backpack', 2, 5), G('Ball Bearings', 1, 2), G('Bedroll', 1, 7), G('Bell', 1, 0), G('Blanket', 0.5, 3), G('Block and Tackle', 1, 5), G('Book', 25, 5), G('Bottle, Glass', 2, 2),
  G('Bucket', 0.05, 2), G('Caltrops', 1, 2), G('Candle', 0.01, 0), G('Case, Crossbow Bolt', 1, 1), G('Case, Map or Scroll', 1, 1), G('Chain (10 feet)', 5, 10), G('Chest', 5, 25),
  G("Climber's Kit", 25, 12), G("Clothes, Fine", 15, 6), G("Clothes, Traveler's", 2, 4), G('Costume', 5, 4), G('Crowbar', 2, 5), G('Flask', 0.02, 1), G('Grappling Hook', 2, 4), G('Hammer', 1, 3),
  G("Healer's Kit", 5, 3, { uses: 10 }), G('Holy Symbol', 5, 1, { focus: 'holy' }), G('Holy Water (flask)', 25, 1), G('Hunting Trap', 5, 25), G('Ink (1-ounce bottle)', 10, 0), G('Ink Pen', 0.02, 0),
  G('Jug', 0.02, 4), G('Ladder (10 feet)', 0.1, 25), G('Lamp', 0.5, 1), G('Lantern, Bullseye', 10, 2), G('Lantern, Hooded', 5, 2), G('Lock', 10, 1), G('Magnifying Glass', 100, 0), G('Manacles', 2, 6),
  G('Mirror', 5, 0.5), G('Oil (flask)', 0.1, 1), G('Paper (sheet)', 0.2, 0), G('Parchment (sheet)', 0.1, 0), G('Perfume (vial)', 5, 0), G('Poison, Basic (vial)', 100, 0), G('Pole (10 feet)', 0.05, 7),
  G('Pot, Iron', 2, 10), G('Potion of Healing', 50, 0.5, { heal: '2d4+2' }), G('Pouch', 0.5, 1), G('Quiver', 1, 1), G('Ram, Portable', 4, 35), G('Rations (1 day)', 0.5, 2), G('Robe', 1, 4), G('Rope (50 feet)', 1, 5),
  G('Sack', 0.01, 0.5), G('Shovel', 2, 5), G('Signal Whistle', 0.05, 0), G('Spell Scroll (Cantrip)', 30, 0), G('Spell Scroll (Level 1)', 50, 0), G('Spellbook', 50, 3), G('Spikes, Iron (10)', 1, 5),
  G('Spyglass', 1000, 1), G('String (10 feet)', 0.1, 0), G('Tent', 2, 20), G('Tinderbox', 0.5, 1), G('Torch', 0.01, 1), G('Vial', 1, 0), G('Waterskin', 0.2, 5),
  G('Arcane Focus (Crystal)', 10, 1, { focus: 'arcane' }), G('Arcane Focus (Orb)', 20, 3, { focus: 'arcane' }), G('Arcane Focus (Rod)', 10, 2, { focus: 'arcane' }), G('Arcane Focus (Staff)', 5, 4, { focus: 'arcane' }), G('Arcane Focus (Wand)', 10, 1, { focus: 'arcane' }),
  G('Component Pouch', 25, 2, { focus: 'arcane' }), G('Druidic Focus (Sprig of Mistletoe)', 1, 0, { focus: 'druid' }), G('Druidic Focus (Wooden Staff)', 5, 4, { focus: 'druid' }), G('Druidic Focus (Yew Wand)', 10, 1, { focus: 'druid' }),
  G("Burglar's Pack", 16, 42, { pack: true }), G("Diplomat's Pack", 39, 39, { pack: true }), G("Dungeoneer's Pack", 12, 55, { pack: true }), G("Entertainer's Pack", 40, 58, { pack: true }), G("Explorer's Pack", 10, 55, { pack: true }), G("Priest's Pack", 33, 29, { pack: true }), G("Scholar's Pack", 40, 22, { pack: true }),
];
export const TOOLS = [
  G("Alchemist's Supplies", 50, 8, { tool: 'artisan' }), G("Brewer's Supplies", 20, 9, { tool: 'artisan' }), G("Calligrapher's Supplies", 10, 5, { tool: 'artisan' }), G("Carpenter's Tools", 8, 6, { tool: 'artisan' }),
  G("Cartographer's Tools", 15, 6, { tool: 'artisan' }), G("Cobbler's Tools", 5, 5, { tool: 'artisan' }), G("Cook's Utensils", 1, 8, { tool: 'artisan' }), G("Glassblower's Tools", 30, 5, { tool: 'artisan' }),
  G("Jeweler's Tools", 25, 2, { tool: 'artisan' }), G("Leatherworker's Tools", 5, 5, { tool: 'artisan' }), G("Mason's Tools", 10, 8, { tool: 'artisan' }), G("Painter's Supplies", 10, 5, { tool: 'artisan' }),
  G("Potter's Tools", 10, 3, { tool: 'artisan' }), G("Smith's Tools", 20, 8, { tool: 'artisan' }), G("Tinker's Tools", 50, 10, { tool: 'artisan' }), G("Weaver's Tools", 1, 5, { tool: 'artisan' }), G("Woodcarver's Tools", 1, 5, { tool: 'artisan' }),
  G('Disguise Kit', 25, 3, { tool: 'other' }), G('Forgery Kit', 15, 5, { tool: 'other' }), G('Herbalism Kit', 5, 3, { tool: 'other' }), G("Navigator's Tools", 25, 2, { tool: 'other' }), G("Poisoner's Kit", 50, 2, { tool: 'other' }), G("Thieves' Tools", 25, 1, { tool: 'other' }),
  G('Dice Set', 0.1, 0, { tool: 'gaming' }), G('Dragonchess Set', 1, 0.5, { tool: 'gaming' }), G('Playing Card Set', 0.5, 0, { tool: 'gaming' }), G('Three-Dragon Ante Set', 1, 0, { tool: 'gaming' }),
  G('Bagpipes', 30, 6, { tool: 'music' }), G('Drum', 6, 3, { tool: 'music' }), G('Dulcimer', 25, 10, { tool: 'music' }), G('Flute', 2, 1, { tool: 'music' }), G('Horn', 3, 2, { tool: 'music' }), G('Lute', 35, 2, { tool: 'music' }),
  G('Lyre', 30, 2, { tool: 'music' }), G('Pan Flute', 12, 2, { tool: 'music' }), G('Shawm', 2, 1, { tool: 'music' }), G('Viol', 30, 1, { tool: 'music' }),
];

// pacotes iniciais por classe (A = equipamento, B = ouro). 2014: escolhas simplificadas em pacotes prontos.
export const START_EQUIP = {
  '2024': {
    barbarian: [['Greataxe', '4 Handaxe', "Explorer's Pack"], 15, 75], bard: [['Leather Armor', '2 Dagger', 'Lute', "Entertainer's Pack"], 19, 90],
    cleric: [['Chain Shirt', 'Shield', 'Mace', 'Holy Symbol', "Priest's Pack"], 7, 110], druid: [['Leather Armor', 'Shield', 'Sickle', 'Druidic Focus (Wooden Staff)', "Explorer's Pack", 'Herbalism Kit'], 9, 50],
    fighter: [['Chain Mail', 'Greatsword', 'Flail', '8 Javelin', "Dungeoneer's Pack"], 4, 155], monk: [['Spear', '5 Dagger', "Explorer's Pack"], 11, 50],
    paladin: [['Chain Mail', 'Shield', 'Longsword', '6 Javelin', 'Holy Symbol', "Priest's Pack"], 9, 150], ranger: [['Studded Leather Armor', 'Scimitar', 'Shortsword', 'Longbow', 'Arrows (20)', 'Quiver', 'Druidic Focus (Sprig of Mistletoe)', "Explorer's Pack"], 7, 150],
    rogue: [['Leather Armor', '2 Dagger', 'Shortsword', 'Shortbow', 'Arrows (20)', 'Quiver', "Thieves' Tools", "Burglar's Pack"], 8, 100], sorcerer: [['Spear', '2 Dagger', 'Arcane Focus (Crystal)', "Dungeoneer's Pack"], 28, 50],
    warlock: [['Leather Armor', 'Sickle', '2 Dagger', 'Arcane Focus (Orb)', 'Book', "Scholar's Pack"], 15, 100], wizard: [['2 Dagger', 'Arcane Focus (Staff)', 'Robe', 'Spellbook', "Scholar's Pack"], 5, 55],
    artificer: [['Studded Leather Armor', 'Dagger', "Thieves' Tools", "Tinker's Tools", "Dungeoneer's Pack"], 16, 150],
  },
  '2014': {
    barbarian: [['Greataxe', '2 Handaxe', "Explorer's Pack", '4 Javelin'], 0, 50], bard: [['Rapier', "Diplomat's Pack", 'Lute', 'Leather Armor', 'Dagger'], 0, 125],
    cleric: [['Mace', 'Scale Mail', 'Light Crossbow', 'Bolts (20)', "Priest's Pack", 'Shield', 'Holy Symbol'], 0, 125], druid: [['Shield', 'Scimitar', 'Leather Armor', "Explorer's Pack", 'Druidic Focus (Wooden Staff)'], 0, 50],
    fighter: [['Chain Mail', 'Longsword', 'Shield', 'Light Crossbow', 'Bolts (20)', "Dungeoneer's Pack"], 0, 125], monk: [['Shortsword', "Dungeoneer's Pack", '10 Dart'], 0, 12.5],
    paladin: [['Longsword', 'Shield', '5 Javelin', "Priest's Pack", 'Chain Mail', 'Holy Symbol'], 0, 125], ranger: [['Scale Mail', '2 Shortsword', "Dungeoneer's Pack", 'Longbow', 'Arrows (20)', 'Quiver'], 0, 125],
    rogue: [['Rapier', 'Shortbow', 'Arrows (20)', 'Quiver', "Burglar's Pack", 'Leather Armor', '2 Dagger', "Thieves' Tools"], 0, 100], sorcerer: [['Light Crossbow', 'Bolts (20)', 'Component Pouch', "Dungeoneer's Pack", '2 Dagger'], 0, 75],
    warlock: [['Light Crossbow', 'Bolts (20)', 'Component Pouch', "Scholar's Pack", 'Leather Armor', 'Quarterstaff', '2 Dagger'], 0, 100], wizard: [['Quarterstaff', 'Component Pouch', "Scholar's Pack", 'Spellbook'], 0, 100],
    artificer: [['Light Crossbow', 'Bolts (20)', 'Studded Leather Armor', "Thieves' Tools", "Dungeoneer's Pack", '2 Dagger'], 0, 125],
  },
};

// ---------------------------------------------------------------- espécies e antecedentes (mecânica)
// 2014: bônus de atributo vêm da raça. 2024: vêm do antecedente.
export const RACES_2014 = {
  dwarf: { n: 'Dwarf', asi: { con: 2 }, size: 'medium', speed: 25, dv: 60, weapons: ['battleaxe', 'handaxe', 'light hammer', 'warhammer'], subs: { 'hill-dwarf': { n: 'Hill Dwarf', asi: { wis: 1 }, hpLvl: 1 }, 'mountain-dwarf': { n: 'Mountain Dwarf', asi: { str: 2 }, armor: ['light', 'medium'] } }, res: ['poison'], langs: ['Common', 'Dwarvish'] },
  elf: { n: 'Elf', asi: { dex: 2 }, size: 'medium', speed: 30, dv: 60, skills: ['perception'], subs: { 'high-elf': { n: 'High Elf', asi: { int: 1 }, cantrip: 'wizard', weapons: ['longsword', 'shortsword', 'shortbow', 'longbow'] }, 'wood-elf': { n: 'Wood Elf', asi: { wis: 1 }, speed: 35, weapons: ['longsword', 'shortsword', 'shortbow', 'longbow'] }, drow: { n: 'Dark Elf (Drow)', asi: { cha: 1 }, dv: 120, weapons: ['rapier', 'shortsword', 'hand crossbow'] } }, langs: ['Common', 'Elvish'] },
  halfling: { n: 'Halfling', asi: { dex: 2 }, size: 'small', speed: 25, subs: { lightfoot: { n: 'Lightfoot', asi: { cha: 1 } }, stout: { n: 'Stout', asi: { con: 1 }, res: ['poison'] } }, langs: ['Common', 'Halfling'] },
  human: { n: 'Human', asi: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, size: 'medium', speed: 30, subs: { standard: { n: 'Human', asi: {} }, variant: { n: 'Variant Human', asi: { str: -1, dex: -1, con: -1, int: -1, wis: -1, cha: -1 }, free: 2, feat: 1, skillAny: 1 } }, langs: ['Common', '+1'] },
  dragonborn: { n: 'Dragonborn', asi: { str: 2, cha: 1 }, size: 'medium', speed: 30, langs: ['Common', 'Draconic'] },
  gnome: { n: 'Gnome', asi: { int: 2 }, size: 'small', speed: 25, dv: 60, subs: { 'forest-gnome': { n: 'Forest Gnome', asi: { dex: 1 } }, 'rock-gnome': { n: 'Rock Gnome', asi: { con: 1 } } }, langs: ['Common', 'Gnomish'] },
  'half-elf': { n: 'Half-Elf', asi: { cha: 2 }, free: 2, size: 'medium', speed: 30, dv: 60, skillAny: 2, langs: ['Common', 'Elvish', '+1'] },
  'half-orc': { n: 'Half-Orc', asi: { str: 2, con: 1 }, size: 'medium', speed: 30, dv: 60, skills: ['intimidation'], langs: ['Common', 'Orc'] },
  tiefling: { n: 'Tiefling', asi: { cha: 2, int: 1 }, size: 'medium', speed: 30, dv: 60, res: ['fire'], langs: ['Common', 'Infernal'] },
};
// 2014: antecedentes do Livro do Jogador (perícias, ferramentas, idiomas)
export const BACKGROUNDS_2014 = {
  acolyte: { n: 'Acolyte', skills: ['insight', 'religion'], langs: 2, gp: 15, feature: 'Shelter of the Faithful' },
  charlatan: { n: 'Charlatan', skills: ['deception', 'sleight of hand'], tools: ['Disguise Kit', 'Forgery Kit'], gp: 15, feature: 'False Identity' },
  criminal: { n: 'Criminal', skills: ['deception', 'stealth'], tools: ["Thieves' Tools", 'gaming set'], gp: 15, feature: 'Criminal Contact' },
  entertainer: { n: 'Entertainer', skills: ['acrobatics', 'performance'], tools: ['Disguise Kit', 'musical instrument'], gp: 15, feature: 'By Popular Demand' },
  'folk-hero': { n: 'Folk Hero', skills: ['animal handling', 'survival'], tools: ["artisan's tools", 'vehicles (land)'], gp: 10, feature: 'Rustic Hospitality' },
  'guild-artisan': { n: 'Guild Artisan', skills: ['insight', 'persuasion'], tools: ["artisan's tools"], langs: 1, gp: 15, feature: 'Guild Membership' },
  hermit: { n: 'Hermit', skills: ['medicine', 'religion'], tools: ['Herbalism Kit'], langs: 1, gp: 5, feature: 'Discovery' },
  noble: { n: 'Noble', skills: ['history', 'persuasion'], tools: ['gaming set'], langs: 1, gp: 25, feature: 'Position of Privilege' },
  outlander: { n: 'Outlander', skills: ['athletics', 'survival'], tools: ['musical instrument'], langs: 1, gp: 10, feature: 'Wanderer' },
  sage: { n: 'Sage', skills: ['arcana', 'history'], langs: 2, gp: 10, feature: 'Researcher' },
  sailor: { n: 'Sailor', skills: ['athletics', 'perception'], tools: ["Navigator's Tools", 'vehicles (water)'], gp: 10, feature: "Ship's Passage" },
  soldier: { n: 'Soldier', skills: ['athletics', 'intimidation'], tools: ['gaming set', 'vehicles (land)'], gp: 10, feature: 'Military Rank' },
  urchin: { n: 'Urchin', skills: ['sleight of hand', 'stealth'], tools: ['Disguise Kit', "Thieves' Tools"], gp: 10, feature: 'City Secrets' },
};
// 2024: antecedentes do Livro do Jogador 2024 (atributos, talento de origem, perícias, ferramenta)
export const BACKGROUNDS_2024 = {
  acolyte: { n: 'Acolyte', abil: ['int', 'wis', 'cha'], feat: 'Magic Initiate (Cleric)', skills: ['insight', 'religion'], tool: "Calligrapher's Supplies", gp: 50 },
  artisan: { n: 'Artisan', abil: ['str', 'dex', 'int'], feat: 'Crafter', skills: ['investigation', 'persuasion'], tool: "artisan's tools", gp: 50 },
  charlatan: { n: 'Charlatan', abil: ['dex', 'con', 'cha'], feat: 'Skilled', skills: ['deception', 'sleight of hand'], tool: 'Forgery Kit', gp: 50 },
  criminal: { n: 'Criminal', abil: ['dex', 'con', 'int'], feat: 'Alert', skills: ['sleight of hand', 'stealth'], tool: "Thieves' Tools", gp: 50 },
  entertainer: { n: 'Entertainer', abil: ['str', 'dex', 'cha'], feat: 'Musician', skills: ['acrobatics', 'performance'], tool: 'musical instrument', gp: 50 },
  farmer: { n: 'Farmer', abil: ['str', 'con', 'wis'], feat: 'Tough', skills: ['animal handling', 'nature'], tool: "Carpenter's Tools", gp: 50 },
  guard: { n: 'Guard', abil: ['str', 'int', 'wis'], feat: 'Alert', skills: ['athletics', 'perception'], tool: 'gaming set', gp: 50 },
  guide: { n: 'Guide', abil: ['dex', 'con', 'wis'], feat: 'Magic Initiate (Druid)', skills: ['stealth', 'survival'], tool: "Cartographer's Tools", gp: 50 },
  hermit: { n: 'Hermit', abil: ['con', 'wis', 'cha'], feat: 'Healer', skills: ['medicine', 'religion'], tool: 'Herbalism Kit', gp: 50 },
  merchant: { n: 'Merchant', abil: ['con', 'int', 'cha'], feat: 'Lucky', skills: ['animal handling', 'persuasion'], tool: "Navigator's Tools", gp: 50 },
  noble: { n: 'Noble', abil: ['str', 'int', 'cha'], feat: 'Skilled', skills: ['history', 'persuasion'], tool: 'gaming set', gp: 50 },
  sage: { n: 'Sage', abil: ['con', 'int', 'wis'], feat: 'Magic Initiate (Wizard)', skills: ['arcana', 'history'], tool: "Calligrapher's Supplies", gp: 50 },
  sailor: { n: 'Sailor', abil: ['str', 'dex', 'wis'], feat: 'Tavern Brawler', skills: ['acrobatics', 'perception'], tool: "Navigator's Tools", gp: 50 },
  scribe: { n: 'Scribe', abil: ['dex', 'int', 'wis'], feat: 'Skilled', skills: ['investigation', 'perception'], tool: "Calligrapher's Supplies", gp: 50 },
  soldier: { n: 'Soldier', abil: ['str', 'dex', 'con'], feat: 'Savage Attacker', skills: ['athletics', 'intimidation'], tool: 'gaming set', gp: 50 },
  wayfarer: { n: 'Wayfarer', abil: ['dex', 'wis', 'cha'], feat: 'Lucky', skills: ['insight', 'stealth'], tool: "Thieves' Tools", gp: 50 },
};
// 2024: espécies do Livro do Jogador 2024 (mecânica básica; os traços completos vêm do texto)
export const SPECIES_2024 = {
  aasimar: { n: 'Aasimar', size: 'medium', speed: 30, dv: 60, res: ['necrotic', 'radiant'] },
  dragonborn: { n: 'Dragonborn', size: 'medium', speed: 30, dv: 60 },
  dwarf: { n: 'Dwarf', size: 'medium', speed: 30, dv: 120, res: ['poison'], hpLvl: 1 },
  elf: { n: 'Elf', size: 'medium', speed: 30, dv: 60, skillsOne: ['insight', 'perception', 'survival'] },
  gnome: { n: 'Gnome', size: 'small', speed: 30, dv: 60 },
  goliath: { n: 'Goliath', size: 'medium', speed: 35 },
  halfling: { n: 'Halfling', size: 'small', speed: 30 },
  human: { n: 'Human', size: 'medium', speed: 30, skillAny: 1, originFeat: 1 },
  orc: { n: 'Orc', size: 'medium', speed: 30, dv: 120 },
  tiefling: { n: 'Tiefling', size: 'medium', speed: 30, dv: 60 },
};

// talentos com efeito automático na ficha
export const FEAT_FX = {
  alert: { init: 'pb2024', init5: 'init2014' }, tough: { hpLvl: 2 }, 'war-caster': {}, lucky: { res: { id: 'luck', n: 'Sortudo', uses: (l, a, pb, ed) => (ed === '2014' ? 3 : pb), reset: 'long' } },
  'great-weapon-master': {}, sharpshooter: {}, mobile: { speed: 10 }, observant: { pp: 5 }, resilient: {}, 'heavy-armor-master': {}, 'medium-armor-master': {}, durable: {},
};

/** Nível de personagem → XP mínimo. */
export const XP_LEVELS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
export const CR_XP = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
export const crNum = (cr) => (cr === '1/8' ? 0.125 : cr === '1/4' ? 0.25 : cr === '1/2' ? 0.5 : +cr || 0);
// orçamento de XP por personagem (2024: Baixa / Moderada / Alta) e limiares de 2014 (Fácil/Média/Difícil/Mortal)
export const XP_BUDGET_2024 = [[50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]];
export const XP_THRESH_2014 = [[25, 50, 75, 100], [50, 100, 150, 200], [75, 150, 225, 400], [125, 250, 375, 500], [250, 500, 750, 1100], [300, 600, 900, 1400], [350, 750, 1100, 1700], [450, 900, 1400, 2100], [550, 1100, 1600, 2400], [600, 1200, 1900, 2800], [800, 1600, 2400, 3600], [1000, 2000, 3000, 4500], [1100, 2200, 3400, 5100], [1250, 2500, 3800, 5700], [1400, 2800, 4300, 6400], [1600, 3200, 4800, 7200], [2000, 3900, 5900, 8800], [2100, 4200, 6300, 9500], [2400, 4900, 7300, 10900], [2800, 5700, 8500, 12700]];
export const encounterMult2014 = (n) => (n <= 1 ? 1 : n === 2 ? 1.5 : n <= 6 ? 2 : n <= 10 ? 2.5 : n <= 14 ? 3 : 4);

export const POINT_BUY = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
export const LANGS = ['Common', 'Common Sign Language', 'Draconic', 'Dwarvish', 'Elvish', 'Giant', 'Gnomish', 'Goblin', 'Halfling', 'Orc', 'Abyssal', 'Celestial', 'Deep Speech', 'Druidic', 'Infernal', 'Primordial', 'Sylvan', "Thieves' Cant", 'Undercommon'];
export const SIZE_PT = { tiny: 'Miúdo', small: 'Pequeno', medium: 'Médio', large: 'Grande', huge: 'Enorme', gargantuan: 'Imenso' };
export const SIZE_CELLS = { tiny: 0.5, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };
export const SCHOOL_PT = { abjuration: 'Abjuração', conjuration: 'Conjuração', divination: 'Adivinhação', enchantment: 'Encantamento', evocation: 'Evocação', illusion: 'Ilusão', necromancy: 'Necromancia', transmutation: 'Transmutação' };
export const RARITY_PT = { common: 'Comum', uncommon: 'Incomum', rare: 'Raro', 'very rare': 'Muito Raro', legendary: 'Lendário', artifact: 'Artefato', varies: 'Varia' };

// ---------------------------------------------------------------- magias de espécie, de talento e correções
// Cada magia: [id, nível do personagem em que chega, usos grátis por descanso longo (0 = só com espaço/à vontade, 'pb' = bônus de proficiência), círculo em que é conjurada]
const AB3 = ['int', 'wis', 'cha'];
const CL6 = ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard'];
export const SPECIES_SPELLS = {
  '2024': {
    aasimar: { ab: 'cha', list: [['light', 1]] },
    elf: { abPick: AB3, opt: { Drow: [['dancing-lights', 1], ['faerie-fire', 3, 1], ['darkness', 5, 1]], 'High Elf': [['prestidigitation', 1], ['detect-magic', 3, 1], ['misty-step', 5, 1]], 'Wood Elf': [['druidcraft', 1], ['longstrider', 3, 1], ['pass-without-trace', 5, 1]] } },
    gnome: { abPick: AB3, opt: { 'Forest Gnome': [['minor-illusion', 1], ['speak-with-animals', 1, 'pb']], 'Rock Gnome': [['mending', 1], ['prestidigitation', 1]] } },
    tiefling: { abPick: AB3, list: [['thaumaturgy', 1]], opt: { Abyssal: [['poison-spray', 1], ['ray-of-sickness', 3, 1], ['hold-person', 5, 1]], Chthonic: [['chill-touch', 1], ['false-life', 3, 1], ['ray-of-enfeeblement', 5, 1]], Infernal: [['fire-bolt', 1], ['hellish-rebuke', 3, 1], ['darkness', 5, 1]] } },
  },
  '2014': {
    tiefling: { ab: 'cha', list: [['thaumaturgy', 1], ['hellish-rebuke', 3, 1, 2], ['darkness', 5, 1]] },
    elf: { opt: { drow: { ab: 'cha', list: [['dancing-lights', 1], ['faerie-fire', 3, 1], ['darkness', 5, 1]] }, 'high-elf': { ab: 'int', pick: { cls: 'wizard', lvl: 0, n: 1 } } } },
    gnome: { opt: { 'forest-gnome': { ab: 'int', list: [['minor-illusion', 1]] } } },
  },
};
/** Magias que a espécie dá: { ab, abPick, list:[[id, nível, grátis, círculo]], pick:{cls,lvl,n} } */
export function speciesSpells(ed, id, opt) {
  const s = SPECIES_SPELLS[ed === '2014' ? '2014' : '2024'][id];
  if (!s) return null;
  const o = s.opt?.[opt];
  if (Array.isArray(o)) return { ab: s.ab, abPick: s.abPick, list: [...(s.list || []), ...o] };
  if (o) return { ab: o.ab || s.ab, abPick: o.abPick || s.abPick, list: [...(s.list || []), ...(o.list || [])], pick: o.pick };
  return s.list ? { ab: s.ab, abPick: s.abPick, list: s.list } : null;
}
// faculdades de Strixhaven (talento Strixhaven Initiate)
export const STRIX = {
  Lorehold: { c: ['light', 'sacred-flame', 'thaumaturgy'], l1: ['comprehend-languages', 'identify'] },
  Prismari: { c: ['fire-bolt', 'prestidigitation', 'ray-of-frost'], l1: ['chromatic-orb', 'thunderwave'] },
  Quandrix: { c: ['druidcraft', 'guidance', 'mage-hand'], l1: ['entangle', 'guiding-bolt'] },
  Silverquill: { c: ['sacred-flame', 'thaumaturgy', 'vicious-mockery'], l1: ['dissonant-whispers', 'silvery-barbs'] },
  Witherbloom: { c: ['chill-touch', 'druidcraft', 'spare-the-dying'], l1: ['cure-wounds', 'inflict-wounds'] },
};
/**
 * Talentos que dão magias. classes = listas possíveis; abPick = atributos possíveis; abByClass = o atributo depende da classe (2014);
 * fixed = [id, círculo, grátis, nível do personagem] (grátis: 1 = uma vez por descanso longo; 'will' = à vontade);
 * picks = escolhas {n, lvl, schools?, ritual?, atk?, free?, any? (qualquer lista)}.
 */
export const FEAT_SPELLS = {
  'magic-initiate': {
    '2024': { classes: ['cleric', 'druid', 'wizard'], abPick: AB3, picks: [{ n: 2, lvl: 0 }, { n: 1, lvl: 1, free: 1 }] },
    '2014': { classes: CL6, abByClass: true, picks: [{ n: 2, lvl: 0 }, { n: 1, lvl: 1, free: 1, only: true }] },
  },
  'fey-touched': { all: { abPick: AB3, fixed: [['misty-step', 2, 1]], picks: [{ n: 1, lvl: 1, schools: ['divination', 'enchantment'], free: 1, any: true }] } },
  'shadow-touched': { all: { abPick: AB3, fixed: [['invisibility', 2, 1]], picks: [{ n: 1, lvl: 1, schools: ['illusion', 'necromancy'], free: 1, any: true }] } },
  telekinetic: { all: { abPick: AB3, fixed: [['mage-hand', 0]] } },
  telepathic: { all: { abPick: AB3, fixed: [['detect-thoughts', 2, 1]] } },
  'ritual-caster': {
    '2014': { classes: CL6, abByClass: true, picks: [{ n: 2, lvl: 1, ritual: true }] },
    '2024': { abPick: AB3, picks: [{ n: 'pb', lvl: 1, ritual: true, any: true }] },
  },
  'artificer-initiate': { all: { classes: ['artificer'], ab: 'int', picks: [{ n: 1, lvl: 0 }, { n: 1, lvl: 1, free: 1 }] } },
  'spell-sniper': { '2014': { classes: CL6, abByClass: true, picks: [{ n: 1, lvl: 0, atk: true }] } },
  'drow-high-magic': { all: { ab: 'cha', fixed: [['detect-magic', 1, 'will'], ['levitate', 2, 1], ['dispel-magic', 3, 1]] } },
  'wood-elf-magic': { all: { ab: 'wis', classes: ['druid'], picks: [{ n: 1, lvl: 0 }], fixed: [['longstrider', 1, 1], ['pass-without-trace', 2, 1]] } },
  'svirfneblin-magic': { all: { ab: 'int', fixed: [['nondetection', 3, 'will'], ['blindness-deafness', 2, 1], ['blur', 2, 1], ['disguise-self', 1, 1]] } },
  'gift-of-the-metallic-dragon': { all: { abPick: AB3, fixed: [['cure-wounds', 1, 1]] } },
  'rune-shaper': { all: { abPick: AB3, fixed: [['comprehend-languages', 1, 1]] } },
  'strixhaven-initiate': { all: { abPick: AB3, college: true, picks: [{ n: 2, lvl: 0 }, { n: 1, lvl: 1, free: 1 }] } },
  'mark-of-healing': { '2024': { abPick: AB3, fixed: [['cure-wounds', 1, 1], ['lesser-restoration', 2, 1, 3]] } },
};
// escolhas de talentos que mudam a ficha
export const FEAT_CHOICES = {
  'strike-of-the-giants': { label: 'GOLPE DOS GIGANTES', opts: ['Cloud Strike', 'Fire Strike', 'Frost Strike', 'Hill Strike', 'Stone Strike', 'Storm Strike'] },
  'elemental-adept': { label: 'TIPO DE DANO', opts: ['Acid', 'Cold', 'Fire', 'Lightning', 'Thunder'] },
  'strixhaven-initiate': { label: 'FACULDADE', opts: Object.keys(STRIX) },
};

/**
 * Correções e mecânicas que o texto não dá direito (a regex lê o resto). Valores por edição em { '2014': x, '2024': y }.
 * count/countUp = dardos/raios; beams = feixes da Rajada Mística pelo nível; auto = acerta sem rolagem;
 * choose = tipo de dano à escolha; rider = dano extra nos ataques contra o alvo marcado; mod em dmg = soma o modificador de conjuração.
 */
export const SPELL_FIX = {
  'magic-missile': { auto: true, count: 3, countUp: 1, dmg: [{ d: '1d4+1', t: 'force' }], atk: null, save: null, up: null },
  'scorching-ray': { atk: 'ranged', count: 3, countUp: 1, dmg: [{ d: '2d6', t: 'fire' }], up: null },
  'eldritch-blast': { atk: 'ranged', beams: true, dmg: [{ d: '1d10', t: 'force' }], scale: null },
  'chromatic-orb': { atk: 'ranged', save: null, dmg: [{ d: '3d8', t: 'acid' }], up: '1d8', choose: ['acid', 'cold', 'fire', 'lightning', 'poison', 'thunder'] },
  'dragon-s-breath': { choose: ['acid', 'cold', 'fire', 'lightning', 'poison'] },
  'spiritual-weapon': { atk: 'melee', save: null, dmg: [{ d: '1d8', t: 'force', mod: true }], up: '1d8', upEvery: { '2014': 2, '2024': 1 } },
  'flame-blade': { atk: 'melee', dmg: [{ d: '3d6', t: 'fire' }], up: '1d6', upEvery: 2 },
  'cure-wounds': { heal: { '2014': { d: '1d8', mod: true }, '2024': { d: '2d8', mod: true } }, up: { '2014': '1d8', '2024': '2d8' }, dmg: [] },
  'healing-word': { heal: { '2014': { d: '1d4', mod: true }, '2024': { d: '2d4', mod: true } }, up: { '2014': '1d4', '2024': '2d4' }, dmg: [] },
  'mass-healing-word': { heal: { '2014': { d: '1d4', mod: true }, '2024': { d: '2d4', mod: true } }, up: { '2014': '1d4', '2024': '1d4' }, dmg: [] },
  'mass-cure-wounds': { heal: { '2014': { d: '3d8', mod: true }, '2024': { d: '5d8', mod: true } }, up: '1d8', dmg: [] },
  'prayer-of-healing': { heal: { d: '2d8', mod: true }, up: '1d8', dmg: [] },
  heal: { heal: { d: '70' }, upFlat: 10, dmg: [] },
  regenerate: { heal: { d: '4d8+15' }, dmg: [] },
  'false-life': { temp: { '2014': '1d4+4', '2024': '2d4+4' }, tempUp: 5, dmg: [] },
  'armor-of-agathys': { temp: '5', tempUp: 5 },
  'toll-the-dead': { save: 'wis', dmg: [{ d: '1d8', t: 'necrotic' }], alt: { n: 'alvo ferido (d12)', dmg: [{ d: '1d12', t: 'necrotic' }] }, scale: '1d8' },
  hex: { rider: { d: '1d6', t: 'necrotic' }, dmg: [] },
  'hunter-s-mark': { rider: { d: '1d6', t: { '2014': 'weapon', '2024': 'force' } }, dmg: [] },
  sleep: { roll: { '2014': { d: '5d8', up: '2d8', n: 'PV de criaturas afetadas' } } },
  'color-spray': { roll: { '2014': { d: '6d10', up: '2d10', n: 'PV de criaturas afetadas' } } },
  // o OCR do livro de 2014 perdeu o "4d6" ("tld6 cold")
  'ice-storm': { dmg: { '2014': [{ d: '2d8', t: 'bludgeoning' }, { d: '4d6', t: 'cold' }] } },
  // trovão + radiante ou necrótico (à escolha); fica radiante, o Mestre troca se for o caso
  'destructive-wave': { dmg: [{ d: '5d6', t: 'thunder' }, { d: '5d6', t: 'radiant' }] },
  shield: { note: '+5 na CA até o início do seu próximo turno (inclusive contra o ataque que provocou a reação).' },
};
/** Tipo de ação a partir do tempo de conjuração ("1 action", "Bonus Action", "1 reaction, which…"). */
export const actKind = (t) => (/bonus/i.test(t || '') ? 'bonus' : /reaction/i.test(t || '') ? 'reaction' : /^\s*(1\s+)?action/i.test(t || '') ? 'action' : 'long');
export const ACT_PT = { action: 'Ação', bonus: 'Ação Bônus', reaction: 'Reação', long: 'Demorada' };

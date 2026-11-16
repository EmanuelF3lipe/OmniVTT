// Cyberpunk RED — NPCs prontos ("Capangas e Grunhidos", Executando Cyberpunk) e o mapa de nomes
// em inglês das habilidades (usado também na importação do Companion).

/** Nome em inglês (livro / Companion / Foundry) → chave da habilidade. */
export const SKILL_EN = {
  'Accounting': 'contabilidade', 'Acting': 'atuacao', 'Air Vehicle Tech': 'tec_aeronaves', 'Animal Handling': 'animais', 'Archery': 'arquearia', 'Athletics': 'atletismo',
  'Autofire': 'disparo_auto', 'Basic Tech': 'tec_basica', 'Brawling': 'briga', 'Bribery': 'suborno', 'Bureaucracy': 'burocracia', 'Business': 'negocios',
  'Composition': 'composicao', 'Conceal/Reveal Object': 'ocultar', 'Concentration': 'concentracao', 'Contortionist': 'contorcionismo', 'Conversation': 'conversacao',
  'Criminology': 'criminologia', 'Cryptography': 'criptografia', 'Cybertech': 'cybertec', 'Dance': 'danca', 'Deduction': 'deducao', 'Demolitions': 'demolicoes',
  'Drive Land Vehicle': 'dirigir', 'Education': 'educacao', 'Electronics/Security Tech': 'eletronica', 'Endurance': 'resistencia', 'Evasion': 'evasao',
  'First Aid': 'primeiros_socorros', 'Forgery': 'falsificacao', 'Gamble': 'jogos', 'Handgun': 'armas_mao', 'Heavy Weapons': 'armas_pesadas',
  'Human Perception': 'percepcao_humana', 'Interrogation': 'interrogatorio', 'Land Vehicle Tech': 'tec_terrestres', 'Language': 'linguagem',
  'Language (Streetslang)': 'linguagem', 'Library Search': 'pesquisa', 'Lip Reading': 'leitura_labial', 'Local Expert': 'especialista_local',
  'Martial Arts': 'artes_marciais', 'Melee Weapon': 'armas_brancas', 'Melee Weapons': 'armas_brancas', 'Paint/Draw/Sculpt': 'arte', 'Paramedic': 'paramedico',
  'Perception': 'percepcao', 'Personal Grooming': 'cuidados_pessoais', 'Persuasion': 'persuasao', 'Photography/Film': 'fotografia', 'Pick Lock': 'arrombamento',
  'Pick Pocket': 'batedor', 'Pilot Air Vehicle': 'pilotar_aereo', 'Pilot Sea Vehicle': 'pilotar_maritimo', 'Play Instrument': 'instrumento',
  'Resist Torture/Drugs': 'resistir_tortura', 'Riding': 'equitacao', 'Science': 'ciencias', 'Sea Vehicle Tech': 'tec_maritimos', 'Shoulder Arms': 'armas_ombro',
  'Stealth': 'furtividade', 'Streetwise': 'malandragem', 'Tactics': 'taticas', 'Tracking': 'rastrear', 'Trading': 'negociacao', 'Wardrobe & Style': 'estilo',
  'Weaponstech': 'tec_armas', 'Wilderness Survival': 'sobrevivencia', 'Surgery': 'cirurgia', 'Medical Tech': 'tec_medica',
};

/**
 * tier: capanga (mook) | tenente | chefe. skills: BASES do livro (STAT + nível) em inglês;
 * a ficha guarda o nível = base − STAT. weapons: [id do catálogo ou objeto, qualidade].
 */
export const NPCS = [
  {
    name: 'Guarda-costas', en: 'Bodyguard', tier: 'capanga', stats: { int: 3, ref: 6, dex: 5, tech: 2, cool: 4, will: 4, luck: 0, move: 4, body: 6, emp: 3 }, hp: 35, armor: 'kevlar',
    weapons: [['espingarda', 'ma'], ['pistola_mpesada']],
    skills: { 'Athletics': 9, 'Brawling': 11, 'Concentration': 6, 'Conversation': 5, 'Drive Land Vehicle': 10, 'Education': 5, 'Endurance': 9, 'Evasion': 7, 'First Aid': 4, 'Handgun': 10, 'Human Perception': 5, 'Interrogation': 6, 'Language': 5, 'Local Expert': 5, 'Perception': 9, 'Persuasion': 6, 'Resist Torture/Drugs': 8, 'Shoulder Arms': 10, 'Stealth': 7 },
    gear: 'Munição de balote ×25, munição de Pistola Muito Pesada ×25, Comunicador de Rádio',
  },
  {
    name: 'Boostergang', en: 'Boosterganger', tier: 'capanga', stats: { int: 2, ref: 6, dex: 5, tech: 2, cool: 4, will: 2, luck: 0, move: 4, body: 4, emp: 3 }, hp: 20, armor: 'couros',
    weapons: [['pistola_mpesada', 'ma'], [{ cyber: 'rippers' }]],
    skills: { 'Athletics': 9, 'Brawling': 9, 'Conceal/Reveal Object': 4, 'Concentration': 4, 'Conversation': 5, 'Drive Land Vehicle': 10, 'Education': 4, 'Endurance': 6, 'Evasion': 7, 'First Aid': 4, 'Handgun': 12, 'Human Perception': 5, 'Interrogation': 6, 'Language': 4, 'Local Expert': 4, 'Melee Weapon': 11, 'Perception': 6, 'Persuasion': 6, 'Resist Torture/Drugs': 4, 'Stealth': 7 },
    gear: 'Munição de Pistola Muito Pesada ×30, Celular Descartável', cyber: ['rippers', 'techhair'],
  },
  {
    name: 'Gangue de Estrada', en: 'Road Ganger', tier: 'capanga', stats: { int: 4, ref: 6, dex: 4, tech: 4, cool: 3, will: 3, luck: 0, move: 3, body: 3, emp: 3 }, hp: 25, armor: 'couros',
    weapons: [['pistola_mpesada'], ['arco'], ['branca_leve']],
    skills: { 'Archery': 10, 'Athletics': 10, 'Brawling': 6, 'Concentration': 5, 'Conversation': 6, 'Drive Land Vehicle': 12, 'Education': 6, 'Endurance': 5, 'Evasion': 6, 'First Aid': 6, 'Handgun': 10, 'Human Perception': 5, 'Land Vehicle Tech': 10, 'Language': 6, 'Local Expert': 6, 'Melee Weapon': 8, 'Perception': 6, 'Persuasion': 5, 'Stealth': 8, 'Tracking': 8, 'Wilderness Survival': 8 },
    gear: 'Munição de Pistola Muito Pesada ×20, flechas ×20, Corda, Lanterna', cyber: ['neural_link', 'interface_plugs'],
  },
  {
    name: 'Operativo de Segurança', en: 'Security Operative', tier: 'capanga', stats: { int: 3, ref: 7, dex: 4, tech: 2, cool: 2, will: 3, luck: 0, move: 3, body: 5, emp: 3 }, hp: 30, armor: 'kevlar',
    weapons: [['rifle_assalto', 'ma'], ['pistola_mpesada'], ['branca_media']],
    skills: { 'Athletics': 8, 'Autofire': 10, 'Brawling': 6, 'Concentration': 7, 'Conversation': 5, 'Education': 5, 'Evasion': 6, 'First Aid': 4, 'Handgun': 10, 'Human Perception': 5, 'Interrogation': 6, 'Language': 5, 'Local Expert': 5, 'Melee Weapon': 6, 'Perception': 5, 'Persuasion': 4, 'Resist Torture/Drugs': 5, 'Shoulder Arms': 10, 'Stealth': 6 },
    gear: 'Munição de rifle ×40, munição de Pistola Muito Pesada ×20, Comunicador de Rádio',
  },
  {
    name: 'Netrunner', en: 'Netrunner', tier: 'tenente', interface: 4, stats: { int: 7, ref: 5, dex: 4, tech: 7, cool: 4, will: 5, luck: 0, move: 5, body: 3, emp: 4 }, hp: 30, armor: 'traje',
    weapons: [['pistola_mpesada']],
    skills: { 'Athletics': 9, 'Basic Tech': 13, 'Brawling': 6, 'Conceal/Reveal Object': 11, 'Concentration': 9, 'Conversation': 6, 'Cryptography': 11, 'Deduction': 11, 'Education': 11, 'Electronics/Security Tech': 11, 'Evasion': 6, 'First Aid': 9, 'Forgery': 13, 'Handgun': 10, 'Human Perception': 6, 'Language': 9, 'Local Expert': 13, 'Library Search': 9, 'Perception': 11, 'Persuasion': 6, 'Pick Lock': 11, 'Resist Torture/Drugs': 7, 'Stealth': 8 },
    gear: 'Munição de Pistola Muito Pesada ×50, Lanterna, Óculos de Virtualidade', cyber: ['neural_link', 'interface_plugs'],
    programs: ['banhammer', 'deckkrash', 'eraser', 'hellbolt', 'shield', 'sword', 'worm'],
  },
  {
    name: 'Chefe Recuperador', en: 'Reclaimer Chief', tier: 'tenente', stats: { int: 3, ref: 6, dex: 6, tech: 5, cool: 4, will: 5, luck: 0, move: 4, body: 6, emp: 4 }, hp: 40, armor: 'leve',
    weapons: [['espingarda'], ['pistola_pesada'], ['branca_leve'], ['branca_pesada']],
    skills: { 'Athletics': 12, 'Basic Tech': 9, 'Brawling': 8, 'Concentration': 7, 'Conversation': 6, 'Deduction': 7, 'Drive Land Vehicle': 10, 'Education': 5, 'Electronics/Security Tech': 9, 'Endurance': 11, 'Evasion': 8, 'First Aid': 7, 'Handgun': 10, 'Human Perception': 6, 'Land Vehicle Tech': 7, 'Language': 5, 'Local Expert': 5, 'Melee Weapon': 10, 'Paramedic': 7, 'Perception': 8, 'Persuasion': 6, 'Pick Lock': 7, 'Resist Torture/Drugs': 10, 'Shoulder Arms': 10, 'Stealth': 10, 'Weaponstech': 9, 'Wilderness Survival': 7 },
    gear: 'Munição de balote ×25, munição de Pistola Pesada ×25, Agente, Arma de Gancho, Comunicador de Rádio, Barraca e Camping', cyber: ['nasal', 'neural_link', 'chipware_socket', 'tactile'],
  },
  {
    name: 'Oficial de Segurança', en: 'Security Officer', tier: 'tenente', stats: { int: 4, ref: 8, dex: 6, tech: 4, cool: 6, will: 5, luck: 0, move: 6, body: 7, emp: 4 }, hp: 40, armor: 'media',
    weapons: [['rifle_assalto'], ['pistola_mpesada'], ['branca_media']],
    skills: { 'Athletics': 10, 'Autofire': 12, 'Brawling': 10, 'Concentration': 7, 'Conversation': 6, 'Deduction': 6, 'Drive Land Vehicle': 12, 'Education': 6, 'Evasion': 10, 'First Aid': 6, 'Handgun': 10, 'Human Perception': 6, 'Interrogation': 8, 'Language': 6, 'Local Expert': 6, 'Melee Weapon': 10, 'Perception': 6, 'Persuasion': 8, 'Resist Torture/Drugs': 10, 'Shoulder Arms': 10, 'Stealth': 6, 'Tactics': 4 },
    gear: 'Munição de rifle ×50, munição de Pistola Muito Pesada ×30, Escudo à Prova de Balas (10 HP), Binóculos, Celular Descartável, Lanterna, Algemas ×2, Comunicador de Rádio, Scanner de Rádio', cyber: ['neural_link', 'kerenzikov'],
    note: 'As bases do livro já descontam a penalidade da Blindagem Média (entre parênteses no livro).',
  },
  {
    name: 'Batedor (Outrider)', en: 'Outrider', tier: 'chefe', role: 'nomad', rank: 4, stats: { int: 6, ref: 8, dex: 8, tech: 3, cool: 5, will: 6, luck: 0, move: 6, body: 6, emp: 6 }, hp: 40, armor: 'leve',
    weapons: [['rifle_assalto'], ['pistola_mpesada'], ['branca_leve']],
    skills: { 'Animal Handling': 8, 'Athletics': 14, 'Autofire': 12, 'Basic Tech': 5, 'Brawling': 14, 'Concentration': 10, 'Conversation': 6, 'Criminology': 10, 'Drive Land Vehicle': 14, 'Education': 8, 'Endurance': 10, 'Evasion': 14, 'First Aid': 5, 'Handgun': 14, 'Human Perception': 8, 'Land Vehicle Tech': 7, 'Language': 8, 'Local Expert': 10, 'Melee Weapon': 12, 'Perception': 14, 'Persuasion': 7, 'Resist Torture/Drugs': 12, 'Shoulder Arms': 14, 'Stealth': 12, 'Streetwise': 9, 'Tracking': 10 },
    gear: 'Munição de rifle ×60, munição de Pistola Muito Pesada ×40, Algemas ×2, Rastreadores, Comunicador de Rádio', cyber: ['cyberaudio', 'amp_hearing', 'cybereye', 'targeting_scope', 'teleoptics', 'neural_link', 'interface_plugs'],
  },
  {
    name: 'Piromaníaco (Pyro)', en: 'Pyro', tier: 'chefe', role: 'solo', rank: 4, stats: { int: 5, ref: 8, dex: 6, tech: 7, cool: 4, will: 4, luck: 0, move: 6, body: 5, emp: 3 }, hp: 35, armor: 'leve',
    weapons: [[{ exotic: 'lanca_chamas' }], ['pistola_pesada'], ['branca_pesada'], ['granada']],
    skills: { 'Athletics': 11, 'Basic Tech': 12, 'Brawling': 10, 'Concentration': 8, 'Conversation': 5, 'Demolitions': 13, 'Drive Land Vehicle': 10, 'Education': 7, 'Evasion': 13, 'First Aid': 9, 'Handgun': 14, 'Heavy Weapons': 14, 'Human Perception': 5, 'Interrogation': 10, 'Language': 7, 'Local Expert': 7, 'Melee Weapon': 13, 'Perception': 12, 'Persuasion': 6, 'Resist Torture/Drugs': 14, 'Science': 10, 'Stealth': 10, 'Streetwise': 8, 'Tactics': 8 },
    gear: 'Cartuchos incendiários ×8, munição de Pistola Muito Pesada ×50, Granada Incendiária ×1, Granada Flashbang ×1', cyber: ['cyberaudio', 'level_damper', 'cybereye', 'cybereye', 'anti_dazzle', 'anti_dazzle', 'nasal'],
  },
  {
    name: 'Cyberpsicopata', en: 'Cyberpsycho', tier: 'chefe', stats: { int: 5, ref: 8, dex: 8, tech: 5, cool: 4, will: 7, luck: 0, move: 8, body: 10, emp: 0 }, hp: 55, armor: null, subdermal: 11,
    weapons: [[{ cyber: 'popup_gl' }], [{ name: 'SMG Pesada Retrátil', base: 'smg_pesada' }], [{ cyber: 'cybersnake' }], [{ cyber: 'wolvers' }]],
    skills: { 'Athletics': 16, 'Autofire': 14, 'Basic Tech': 11, 'Brawling': 15, 'Concentration': 6, 'Conversation': 2, 'Drive Land Vehicle': 10, 'Education': 7, 'Endurance': 10, 'Evasion': 13, 'First Aid': 6, 'Handgun': 12, 'Heavy Weapons': 14, 'Human Perception': 2, 'Interrogation': 13, 'Language': 7, 'Local Expert': 7, 'Melee Weapon': 17, 'Perception': 9, 'Persuasion': 6, 'Resist Torture/Drugs': 15, 'Stealth': 10, 'Tracking': 10 },
    gear: 'Granada Anti Blindagem ×2, munição de Pistola Pesada ×100', cyber: ['cyberarm', 'cyberarm', 'popup_gl', 'popup_ranged', 'wolvers', 'cyberleg', 'cyberleg', 'jump_booster', 'cybersnake', 'muscle_lace', 'neural_link', 'chipware_socket', 'pain_editor', 'subdermal_armor'],
    note: 'Chefe completo. Ignora Seriamente Ferido (Editor de Dor).',
  },
];

/** STATs da equipe do Exec por 1d6: [INT, REF, DEX, TECH, COOL, WILL, MOVE, BODY, EMP]. */
export const EXEC_STATS = {
  guarda: [[3, 7, 7, 4, 7, 6, 4, 8, 4], [5, 8, 6, 2, 7, 8, 4, 8, 2], [4, 8, 5, 3, 7, 8, 6, 6, 3], [4, 7, 8, 4, 7, 7, 4, 7, 2], [3, 8, 5, 2, 8, 7, 4, 6, 7], [5, 7, 7, 2, 7, 6, 5, 7, 4]],
  secreto: [[4, 8, 5, 4, 6, 8, 5, 7, 3], [3, 8, 6, 2, 8, 6, 6, 6, 5], [6, 7, 5, 5, 7, 6, 3, 7, 4], [5, 6, 5, 3, 6, 8, 7, 6, 4], [3, 8, 4, 4, 8, 7, 4, 8, 4], [5, 8, 3, 7, 7, 8, 3, 6, 3]],
  motorista: [[5, 8, 6, 4, 6, 5, 6, 5, 5], [5, 7, 7, 5, 5, 7, 4, 7, 3], [6, 8, 8, 4, 7, 4, 5, 6, 2], [8, 7, 4, 5, 4, 7, 5, 6, 4], [7, 8, 3, 5, 7, 6, 4, 6, 4], [6, 8, 6, 6, 8, 5, 3, 5, 3]],
  netrunner: [[6, 7, 8, 7, 5, 4, 5, 5, 3], [7, 8, 4, 6, 8, 3, 4, 6, 4], [5, 6, 8, 8, 6, 6, 4, 4, 3], [7, 8, 5, 6, 4, 4, 6, 5, 5], [5, 8, 8, 5, 5, 3, 6, 4, 6], [8, 7, 6, 6, 4, 7, 4, 4, 4]],
  tech: [[8, 8, 5, 7, 3, 4, 4, 5, 6], [8, 7, 6, 8, 3, 5, 5, 4, 4], [8, 6, 5, 8, 4, 3, 3, 7, 6], [8, 8, 5, 7, 4, 4, 4, 5, 5], [7, 7, 3, 7, 5, 3, 6, 6, 3], [7, 8, 5, 8, 6, 3, 3, 5, 5]],
};
/** Ganhar e perder Lealdade (p. 154). */
export const LOYALTY = {
  gain: [['Elogiar o trabalho (uso excessivo numa semana para de render)', 1], ['Bônus ou benefício de 200eb ou mais', 4], ['Apoiar contra a Administração', 4], ['Dar 20% do seu pagamento por um trabalho', 6], ['Folga paga por uma sessão inteira', 6], ['Arriscar dano físico pelo membro da equipe', 8]],
  lose: [['Uma sessão inteira sem ganhar lealdade', -2], ['Criticar ou esculachar o membro ou o trabalho', -4], ['Ignorar a contribuição dele num trabalho / esquecer o aniversário', -6], ['Não pagar um bônus prometido', -6], ['Jogá-lo para a Administração', -8], ['Abandoná-lo sob fogo', -8]],
};

/** Equipe do Exec (Trabalho em Equipe): cargos e pacotes padrão. As STATs são roladas na tabela do livro (p. 155-157). */
export const EXEC_TEAM = [
  { id: 'guarda', name: 'Guarda-costas da Corporação', cover: 'Escolta, personal trainer', job: 'Proteger o Exec em situações perigosas.', s2: 'Concentração, Conversação, Educação, Primeiros Socorros, Percepção Humana, Linguagem, Especialista Local, Persuasão, Furtividade', s4: 'Atletismo, Evasão, Interrogatório, Percepção, Resistir Tortura/Drogas, Táticas', s6: 'Armas de Uma Mão, Briga', cyber: 'Anticorpos Aprimorados, Armadura Subdérmica (SP 11), Conjunto Cyberaudio, Agente Interno, Rastreador', gear: 'Agente, Blindagem Leve, Pistola Muito Pesada, munição ×50' },
  { id: 'secreto', name: 'Agente Secreto da Corporação', cover: 'Assistente pessoal, estilista', job: 'Impedir que o Exec suje as mãos.', s2: 'Atletismo, Briga, Concentração, Conversação, Educação, Primeiros Socorros, Linguagem, Especialista Local, Percepção, Persuasão', s4: 'Suborno, Burocracia, Negócios, Evasão, Percepção Humana, Arrombamento, Malandragem, Negociação, Guarda-roupa & Estilo', s6: 'Armas de Uma Mão, Furtividade', cyber: 'Cyberolhos com Luz Baixa/IR/UV, Mudança de Cor, Cyberbraço com Mão Gancho e Arma Retrátil (Pistola Muito Pesada), Realskinn', gear: 'Agente, Blindagem Leve, Pistola Muito Pesada, munição' },
  { id: 'motorista', name: 'Motorista Corporativo', cover: 'Manobrista, motorista pessoal', job: 'Dirigir, pilotar e manter os veículos da equipe.', s2: 'Atletismo, Concentração, Conversação, Educação, Primeiros Socorros, Percepção Humana, Linguagem, Especialista Local, Percepção, Persuasão', s4: 'Briga, Resistência, Evasão, Tec. Veículos Terrestres, Pilotar Aéreo, Pilotar Marítimo, Tec. Veículos Marítimos, Furtividade, Rastrear', s6: 'Dirigir Veículos Terrestres, Armas de Uma Mão', cyber: 'Radar/Sonar, Conjunto Cyberaudio, Agente Interno, Rastreador, Detector de Radar', gear: 'Blindagem Leve, Groundcar Compacto com Upgrade de Assento, Pistola Muito Pesada, munição ×50' },
  { id: 'netrunner', name: 'Netrunner Corporativo', cover: 'Engenheiro de TI, pesquisador', job: 'Netrunning e coleta de informações.', s2: 'Interface, Atletismo, Briga, Concentração, Conversação, Evasão, Primeiros Socorros, Percepção Humana, Linguagem, Especialista Local, Percepção, Persuasão', s4: 'Tecnologia Básica, Criptografia, Cybertecnologia, Educação, Eletrônica/Segurança, Falsificação, Pesquisa Bibliotecária, Armas de Uma Mão, Furtividade', s6: '', cyber: 'Link Neural, Soquete de Chipware, Editor de Dor, Plugs de Interface, Cyberolhos com Virtualidade', gear: 'Agente, Blindagem Leve, Cyberdeck (Sword, Sword, Killer, Worm, Worm, Armor), Pistola Muito Pesada, munição ×50' },
  { id: 'tech', name: 'Tech Corporativo', cover: 'Engenheiro de TI, estagiário', job: 'Reparar equipamentos e armas da equipe.', s2: 'Atletismo, Briga, Concentração, Conversação, Evasão, Primeiros Socorros, Percepção Humana, Linguagem, Especialista Local, Percepção, Persuasão, Furtividade', s4: 'Educação, Armas de Uma Mão, Tecnologia de Armas', s6: 'Tecnologia Básica, Cybertecnologia, Eletrônica/Segurança', cyber: 'Mão Ferramenta, Conjunto Cyberaudio, Agente Interno, Detector de Escutas, Gravador de Áudio', gear: 'Blindagem Leve, Pistola Muito Pesada, munição ×50' },
];

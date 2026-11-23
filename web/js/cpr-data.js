// Cyberpunk RED — dados de regra (edição em português). Números das tabelas do livro básico;
// os textos são resumos curtos para consulta rápida na mesa (o livro completo fica no PDF).

export const BOOK_URL = '/assets/cyberpunklivro.pdf';
/** Metros por quadrado: no grid, cada quadrado é 2 m e o MOVE é o número de quadrados. */
export const M_PER_CELL = 2;
/** Diferença entre a página do livro e a página do PDF. */
export const PAGE_OFF = 1;

export const STATS = [
  ['int', 'INT', 'Inteligência'], ['ref', 'REF', 'Reflexos'], ['dex', 'DEX', 'Destreza'], ['tech', 'TECH', 'Técnica'], ['cool', 'COOL', 'Frieza'],
  ['will', 'WILL', 'Vontade'], ['luck', 'LUCK', 'Sorte'], ['move', 'MOVE', 'Movimento'], ['body', 'BODY', 'Corpo'], ['emp', 'EMP', 'Empatia'],
];
export const STAT_NAME = Object.fromEntries(STATS.map(([k, n]) => [k, n]));

/** [chave, nome, STAT, custo x2, categoria] */
export const SKILLS = [
  ['concentracao', 'Concentração', 'will', 0, 'Consciência'], ['ocultar', 'Ocultar/Revelar Objetos', 'int', 0, 'Consciência'], ['leitura_labial', 'Leitura Labial', 'int', 0, 'Consciência'],
  ['percepcao', 'Percepção', 'int', 0, 'Consciência'], ['rastrear', 'Rastrear', 'int', 0, 'Consciência'],
  ['atletismo', 'Atletismo', 'dex', 0, 'Corporais'], ['contorcionismo', 'Contorcionismo', 'dex', 0, 'Corporais'], ['danca', 'Dança', 'dex', 0, 'Corporais'],
  ['resistencia', 'Resistência (Endurance)', 'will', 0, 'Corporais'], ['resistir_tortura', 'Resistir Tortura/Drogas', 'will', 0, 'Corporais'], ['furtividade', 'Furtividade', 'dex', 0, 'Corporais'],
  ['dirigir', 'Dirigir Veículos Terrestres', 'ref', 0, 'Controle'], ['pilotar_aereo', 'Pilotar Veículos Aéreos', 'ref', 1, 'Controle'], ['pilotar_maritimo', 'Pilotar Veículos Marítimos', 'ref', 0, 'Controle'], ['equitacao', 'Equitação', 'ref', 0, 'Controle'],
  ['contabilidade', 'Contabilidade', 'int', 0, 'Educação'], ['animais', 'Afinidade com Animais', 'int', 0, 'Educação'], ['burocracia', 'Burocracia', 'int', 0, 'Educação'], ['negocios', 'Negócios', 'int', 0, 'Educação'],
  ['composicao', 'Composição', 'int', 0, 'Educação'], ['criminologia', 'Criminologia', 'int', 0, 'Educação'], ['criptografia', 'Criptografia', 'int', 0, 'Educação'], ['deducao', 'Dedução', 'int', 0, 'Educação'],
  ['educacao', 'Educação', 'int', 0, 'Educação'], ['jogos', 'Jogos', 'int', 0, 'Educação'], ['linguagem', 'Linguagem', 'int', 0, 'Educação'], ['pesquisa', 'Pesquisa Bibliotecária', 'int', 0, 'Educação'],
  ['especialista_local', 'Especialista Local', 'int', 0, 'Educação'], ['ciencias', 'Ciências', 'int', 0, 'Educação'], ['taticas', 'Táticas', 'int', 0, 'Educação'], ['sobrevivencia', 'Sobrevivência', 'int', 0, 'Educação'],
  ['briga', 'Briga', 'dex', 0, 'Luta'], ['evasao', 'Evasão', 'dex', 0, 'Luta'], ['artes_marciais', 'Artes Marciais', 'dex', 1, 'Luta'], ['armas_brancas', 'Armas Brancas', 'dex', 0, 'Luta'],
  ['atuacao', 'Atuação', 'cool', 0, 'Performance'], ['instrumento', 'Tocar Instrumento', 'tech', 0, 'Performance'],
  ['arquearia', 'Arquearia', 'ref', 0, 'Armas à Distância'], ['disparo_auto', 'Disparo Automático', 'ref', 1, 'Armas à Distância'], ['armas_mao', 'Armas de Uma Mão', 'ref', 0, 'Armas à Distância'],
  ['armas_pesadas', 'Armas Pesadas', 'ref', 1, 'Armas à Distância'], ['armas_ombro', 'Armas de Ombro', 'ref', 0, 'Armas à Distância'],
  ['suborno', 'Suborno', 'cool', 0, 'Sociais'], ['conversacao', 'Conversação', 'emp', 0, 'Sociais'], ['percepcao_humana', 'Percepção Humana', 'emp', 0, 'Sociais'], ['interrogatorio', 'Interrogatório', 'cool', 0, 'Sociais'],
  ['persuasao', 'Persuasão', 'cool', 0, 'Sociais'], ['cuidados_pessoais', 'Cuidados Pessoais', 'cool', 0, 'Sociais'], ['malandragem', 'Malandragem', 'cool', 0, 'Sociais'], ['negociacao', 'Negociação', 'cool', 0, 'Sociais'],
  ['estilo', 'Guarda-roupa & Estilo', 'cool', 0, 'Sociais'],
  ['tec_aeronaves', 'Tecnologia de Aeronaves', 'tech', 0, 'Técnicas'], ['tec_basica', 'Tecnologia Básica', 'tech', 0, 'Técnicas'], ['cybertec', 'Cybertecnologia', 'tech', 0, 'Técnicas'], ['demolicoes', 'Demolições', 'tech', 1, 'Técnicas'],
  ['eletronica', 'Tecnologia Eletrônica/Segurança', 'tech', 1, 'Técnicas'], ['primeiros_socorros', 'Primeiros Socorros', 'tech', 0, 'Técnicas'], ['falsificacao', 'Falsificação', 'tech', 0, 'Técnicas'],
  ['tec_terrestres', 'Tecnologia de Veículos Terrestres', 'tech', 0, 'Técnicas'], ['arte', 'Pintura/Desenho/Escultura', 'tech', 0, 'Técnicas'], ['paramedico', 'Paramédico', 'tech', 1, 'Técnicas'],
  ['fotografia', 'Fotografia/Filme', 'tech', 0, 'Técnicas'], ['arrombamento', 'Arrombamento', 'tech', 0, 'Técnicas'], ['batedor', 'Batedor de Carteira', 'tech', 0, 'Técnicas'],
  ['tec_maritimos', 'Tecnologia de Veículos Marítimos', 'tech', 0, 'Técnicas'], ['tec_armas', 'Tecnologia de Armas', 'tech', 0, 'Técnicas'],
  ['cirurgia', 'Cirurgia (Medtech)', 'tech', 0, 'Medtech'], ['tec_medica', 'Tecnologia Médica (Medtech)', 'tech', 0, 'Medtech'],
];
/** Habilidades que só existem pela Habilidade de Papel do Medtech (não se compram com PM). */
export const MEDTECH_SKILLS = ['cirurgia', 'tec_medica'];
/** Custo em Pontos de Melhoria: habilidade 20 × novo nível (×2 para as difíceis); Habilidade de Papel 60 × novo rank. */
export const ipSkill = (x2, lvl) => (x2 ? 40 : 20) * lvl;
export const ipRole = (rank) => 60 * rank;
/** Habilidades técnicas que recebem Especialização de Campo (Tech) e as de veículo que recebem Moto (Nômade). */
export const TECH_SKILLS = ['tec_basica', 'cybertec', 'eletronica', 'tec_armas', 'tec_terrestres', 'tec_maritimos', 'tec_aeronaves'];
export const VEHICLE_SKILLS = ['dirigir', 'pilotar_aereo', 'pilotar_maritimo', 'tec_aeronaves', 'tec_terrestres', 'tec_maritimos'];
export const SKILL = Object.fromEntries(SKILLS.map(([k, n, s, x2, c]) => [k, { k, n, s, x2, c }]));
export const SKILL_CATS = [...new Set(SKILLS.map((s) => s[4]))];
/** Habilidades que todo personagem tem no mínimo 2 (criação Pacote Completo). */
export const BASIC_SKILLS = ['atletismo', 'briga', 'concentracao', 'conversacao', 'educacao', 'evasao', 'primeiros_socorros', 'percepcao_humana', 'linguagem', 'especialista_local', 'percepcao', 'persuasao', 'furtividade'];

export const ROLES = [
  ['rockerboy', 'Rockerboy', 'Impacto Carismático', 'Influencia fãs: Impacto Carismático + 1d10 contra o DV do favor pedido.'],
  ['solo', 'Solo', 'Consciência de Combate', 'Distribui o rank entre Desvio de Dano, Recuperação de Falha, Reação de Iniciativa, Ataque de Precisão, Detectar Fraqueza e Detecção de Ameaças.'],
  ['netrunner', 'Netrunner', 'Interface', 'Habilidades de Interface na NET; o rank define as Ações NET por turno.'],
  ['tech', 'Tech', 'Artífice', 'Especialidade de campo, melhorias, fabricação e invenção.'],
  ['medtech', 'Medtech', 'Medicina', 'Cirurgia, Farmacêuticos e Sistemas Criogênicos.'],
  ['media', 'Media', 'Credibilidade', 'Publica histórias e descobre rumores; a credibilidade define o alcance.'],
  ['exec', 'Exec', 'Trabalho em Equipe', 'Equipe de membros leais fornecida pela corporação.'],
  ['lawman', 'Lawman', 'Reforços', 'Chama reforços conforme o rank e a jurisdição.'],
  ['fixer', 'Fixer', 'Operador', 'Contatos, negócios e acesso aos Mercados Noturnos.'],
  ['nomad', 'Nômade', 'Moto', 'Veículos da família e melhorias.'],
];
export const ROLE = Object.fromEntries(ROLES.map(([k, n, a, d]) => [k, { k, n, a, d }]));
/** Consciência de Combate (p. 146): pontos distribuídos → efeito. */
export const SOLO_PARTS = [
  ['desvio', 'Deflexão de Dano', 'A cada 2 pontos, −1 no primeiro dano que você sofrer na rodada (até −5 com 10).'],
  ['recuperacao', 'Recuperação de Falhas', 'Com 4 pontos, ignora a Falha Crítica (1 no dado) ao atacar.'],
  ['iniciativa', 'Reação de Iniciativa', '+1 na Iniciativa por ponto.'],
  ['precisao', 'Ataque de Precisão', 'A cada 3 pontos, +1 em qualquer ataque (até +3 com 9).'],
  ['fraqueza', 'Ponto Fraco', '+1 de dano por ponto (antes da armadura) no primeiro ataque bem-sucedido da rodada.'],
  ['ameaca', 'Detecção de Ameaça', '+1 em qualquer teste de Percepção por ponto.'],
];
export const soloFx = (s = {}) => ({
  deflect: Math.min(5, Math.floor((+s.desvio || 0) / 2)), noFumble: (+s.recuperacao || 0) >= 4, init: +s.iniciativa || 0,
  precision: Math.min(3, Math.floor((+s.precisao || 0) / 3)), weak: +s.fraqueza || 0, threat: +s.ameaca || 0,
});

/** Dificuldade de testes (p. 129). */
export const DVS = [[9, 'Simples'], [13, 'Comum'], [15, 'Difícil'], [17, 'Profissional'], [21, 'Heroico'], [24, 'Incrível'], [29, 'Lendário']];

// ------------------------------------------------------------- alcance (p. 173)
export const BANDS = [[6, '0–6 m'], [12, '7–12 m'], [25, '13–25 m'], [50, '26–50 m'], [100, '51–100 m'], [200, '101–200 m'], [400, '201–400 m'], [800, '401–800 m']];
/** DV por faixa; null = fora de alcance. */
export const RANGE_DV = {
  pistola: [13, 15, 20, 25, 30, 30, null, null],
  smg: [15, 13, 15, 20, 25, 25, 30, null],
  espingarda: [13, 15, 20, 25, 30, 35, null, null],
  rifle: [17, 16, 15, 13, 15, 20, 25, 30],
  sniper: [30, 25, 25, 20, 15, 16, 17, 20],
  arco: [15, 13, 15, 17, 20, 22, null, null],
  granadas: [16, 15, 15, 17, 20, 22, 25, null],
  misseis: [17, 16, 15, 15, 20, 20, 25, 30],
};
export const AUTO_DV = { smg: [20, 17, 20, 25, 30, null, null, null], rifle: [22, 20, 17, 20, 25, null, null, null] };
export function rangeDV(table, meters, auto = false) {
  const t = auto ? AUTO_DV[table] : RANGE_DV[table];
  if (!t) return null;
  const i = BANDS.findIndex(([m]) => meters <= m);
  return i < 0 ? null : t[i];
}

// --------------------------------------------------------------- armas (p. 171-177)
/** kind: ranged | melee | brawl. range: tabela de alcance. skill: habilidade. auto: multiplicador máximo. */
export const WEAPONS = [
  { id: 'pistola_media', name: 'Pistola Média', kind: 'ranged', range: 'pistola', skill: 'armas_mao', dmg: '2d6', mag: 12, rof: 2, hands: 1, conceal: true, cost: 50, fx: 'shot' },
  { id: 'pistola_pesada', name: 'Pistola Pesada', kind: 'ranged', range: 'pistola', skill: 'armas_mao', dmg: '3d6', mag: 8, rof: 2, hands: 1, conceal: true, cost: 100, fx: 'shot' },
  { id: 'pistola_mpesada', name: 'Pistola Muito Pesada', kind: 'ranged', range: 'pistola', skill: 'armas_mao', dmg: '4d6', mag: 8, rof: 1, hands: 1, conceal: false, cost: 100, fx: 'heavyshot' },
  { id: 'smg', name: 'SMG', kind: 'ranged', range: 'smg', skill: 'armas_mao', dmg: '2d6', mag: 30, rof: 1, hands: 1, conceal: true, auto: 3, supp: true, cost: 100, fx: 'shot' },
  { id: 'smg_pesada', name: 'SMG Pesada', kind: 'ranged', range: 'smg', skill: 'armas_mao', dmg: '3d6', mag: 40, rof: 1, hands: 1, conceal: false, auto: 3, supp: true, cost: 100, fx: 'shot' },
  { id: 'espingarda', name: 'Espingarda', kind: 'ranged', range: 'espingarda', skill: 'armas_ombro', dmg: '5d6', mag: 4, rof: 1, hands: 2, conceal: false, shell: true, cost: 500, fx: 'shotgun' },
  { id: 'rifle_assalto', name: 'Rifle de Assalto', kind: 'ranged', range: 'rifle', skill: 'armas_ombro', dmg: '5d6', mag: 25, rof: 1, hands: 2, conceal: false, auto: 4, supp: true, cost: 500, fx: 'heavyshot' },
  { id: 'rifle_sniper', name: 'Rifle Sniper', kind: 'ranged', range: 'sniper', skill: 'armas_ombro', dmg: '5d6', mag: 4, rof: 1, hands: 2, conceal: false, cost: 500, fx: 'sniper' },
  { id: 'arco', name: 'Arco ou Besta', kind: 'ranged', range: 'arco', skill: 'arquearia', dmg: '4d6', mag: 0, rof: 1, hands: 2, conceal: false, cost: 100, fx: 'arrow' },
  { id: 'lanca_granadas', name: 'Lançador de Granadas', kind: 'ranged', range: 'granadas', skill: 'armas_pesadas', dmg: '6d6', mag: 2, rof: 1, hands: 2, conceal: false, explosive: true, cost: 500, fx: 'grenade' },
  { id: 'lanca_misseis', name: 'Lança-Mísseis', kind: 'ranged', range: 'misseis', skill: 'armas_pesadas', dmg: '8d6', mag: 1, rof: 1, hands: 2, conceal: false, explosive: true, cost: 500, fx: 'rocket' },
  { id: 'granada', name: 'Granada (arremessada)', kind: 'ranged', range: 'granadas', skill: 'atletismo', stat: 'dex', dmg: '6d6', mag: 1, rof: 1, hands: 1, conceal: true, explosive: true, thrown: true, maxRange: 25, cost: 100, fx: 'grenade' },
  { id: 'branca_leve', name: 'Arma Branca Leve', kind: 'melee', skill: 'armas_brancas', dmg: '1d6', rof: 2, hands: 1, conceal: true, cost: 50, note: 'Faca de combate, tomahawk', fx: 'blade' },
  { id: 'branca_media', name: 'Arma Branca Média', kind: 'melee', skill: 'armas_brancas', dmg: '2d6', rof: 2, hands: 1, conceal: false, cost: 50, note: 'Taco, pé de cabra, facão', fx: 'blade' },
  { id: 'branca_pesada', name: 'Arma Branca Pesada', kind: 'melee', skill: 'armas_brancas', dmg: '3d6', rof: 2, hands: 2, conceal: false, cost: 100, note: 'Cano de ferro, espada, bastão com espetos', fx: 'blade' },
  { id: 'branca_mpesada', name: 'Arma Branca Muito Pesada', kind: 'melee', skill: 'armas_brancas', dmg: '4d6', rof: 1, hands: 2, conceal: false, cost: 500, note: 'Motosserra, marreta, naginata', fx: 'blade' },
];
/** Dano de Briga pelo BODY (Cyberbraço garante pelo menos 2d6). */
export const brawlDice = (body, cyberarm) => (body >= 11 ? '4d6' : body >= 7 ? '3d6' : body >= 5 || cyberarm ? '2d6' : '1d6');

export const ARMOR = [
  { id: 'couros', name: 'Couros', sp: 4, pen: 0, cost: 20 }, { id: 'kevlar', name: 'Kevlar', sp: 7, pen: 0, cost: 50 },
  { id: 'leve', name: 'Blindagem Leve', sp: 11, pen: 0, cost: 100 }, { id: 'traje', name: 'Traje Corporal', sp: 11, pen: 0, cost: 1000 },
  { id: 'media', name: 'Blindagem Média', sp: 12, pen: 2, cost: 100 }, { id: 'pesada', name: 'Blindagem Pesada', sp: 13, pen: 2, cost: 500 },
  { id: 'flak', name: 'Flak', sp: 15, pen: 4, cost: 500 }, { id: 'metalgear', name: 'Metalgear', sp: 18, pen: 4, cost: 5000 },
];
export const COVER = [['Aço', 50, 25], ['Pedra', 40, 20], ['Vidro blindado', 30, 15], ['Concreto', 25, 10], ['Madeira', 20, 5], ['Gesso/espuma/plástico', 15, 0]];

// ---------------------------------------------------- ferimentos (p. 186-189)
export const WOUNDS = [
  ['ileso', 'Ileso', 0, ''], ['leve', 'Levemente Ferido', 0, 'Nenhuma penalidade.'], ['grave', 'Seriamente Ferido', -2, '−2 em todas as ações. Estabilizar DV 13.'],
  ['mortal', 'Mortalmente Ferido', -4, '−4 em todas as ações, −6 MOVE (mínimo 1). Death Save no início de cada turno. Toda vez que sofrer dano de ataque, recebe uma Lesão Crítica. Estabilizar DV 15.'],
  ['morto', 'Morto', 0, ''],
];
/** Efeitos: all/ranged/melee/move/ds(death save)/speech/percep. qf = reparo rápido, tr = tratamento. */
export const CRIT_BODY = {
  2: { n: 'Braço Desmembrado', d: 'O braço se foi; larga o que estiver nessa mão.', fx: { ds: 1 }, qf: '—', tr: 'Cirurgia DV 17' },
  3: { n: 'Mão Desmembrada', d: 'A mão se foi; larga o que estiver nela.', fx: { ds: 1 }, qf: '—', tr: 'Cirurgia DV 17' },
  4: { n: 'Colapso no Pulmão', d: '−2 MOVE (mínimo 1).', fx: { move: -2, ds: 1 }, qf: 'Paramédico DV 15', tr: 'Cirurgia DV 15' },
  5: { n: 'Costelas Quebradas', d: 'No fim de cada turno em que se mover mais de 4 m a pé, sofre de novo o dano bônus (5) direto no HP.', fx: { moveHurt: true }, qf: 'Paramédico DV 13', tr: 'Paramédico DV 15 ou Cirurgia DV 13' },
  6: { n: 'Braço Quebrado', d: 'O braço não pode ser usado; larga o que estiver nessa mão.', fx: {}, qf: 'Paramédico DV 13', tr: 'Paramédico DV 15 ou Cirurgia DV 13' },
  7: { n: 'Objeto Estranho Alojado', d: 'No fim de cada turno em que se mover mais de 4 m a pé, sofre de novo o dano bônus direto no HP.', fx: { moveHurt: true }, qf: 'Primeiros Socorros ou Paramédico DV 13', tr: 'Reparo rápido remove permanentemente' },
  8: { n: 'Perna Quebrada', d: '−4 MOVE (mínimo 1).', fx: { move: -4 }, qf: 'Paramédico DV 13', tr: 'Paramédico DV 15 ou Cirurgia DV 13' },
  9: { n: 'Lesão Muscular', d: '−2 em ataques corpo a corpo.', fx: { melee: -2 }, qf: 'Primeiros Socorros ou Paramédico DV 13', tr: 'Reparo rápido remove permanentemente' },
  10: { n: 'Lesão na Coluna Vertebral', d: 'No próximo turno não pode fazer uma Ação (só a Ação de Movimento).', fx: { ds: 1, skipAction: true }, qf: 'Paramédico DV 15', tr: 'Cirurgia DV 15' },
  11: { n: 'Dedos Esmagados', d: '−4 em ações que envolvam essa mão.', fx: { hand: -4 }, qf: 'Paramédico DV 13', tr: 'Cirurgia DV 15' },
  12: { n: 'Perna Desmembrada', d: '−6 MOVE (mínimo 1) e não pode se esquivar de ataques.', fx: { move: -6, noDodge: true, ds: 1 }, qf: '—', tr: 'Cirurgia DV 17' },
};
export const CRIT_HEAD = {
  2: { n: 'Olho Perdido', d: '−4 em ataques à distância e Percepção visual.', fx: { ranged: -4, ds: 1 }, qf: '—', tr: 'Cirurgia DV 17' },
  3: { n: 'Lesão Cerebral', d: '−2 em todas as ações.', fx: { all: -2, ds: 1 }, qf: '—', tr: 'Cirurgia DV 17' },
  4: { n: 'Olho Danificado', d: '−2 em ataques à distância e Percepção visual.', fx: { ranged: -2 }, qf: 'Paramédico DV 15', tr: 'Cirurgia DV 13' },
  5: { n: 'Contusão', d: '−2 em todas as ações.', fx: { all: -2 }, qf: 'Primeiros Socorros ou Paramédico DV 13', tr: 'Reparo rápido remove permanentemente' },
  6: { n: 'Maxilar Quebrado', d: '−4 em ações que envolvam a fala.', fx: { speech: -4 }, qf: 'Paramédico DV 13', tr: 'Paramédico ou Cirurgia DV 13' },
  7: { n: 'Objeto Estranho Alojado', d: 'No fim de cada turno em que se mover mais de 4 m a pé, sofre de novo o dano bônus direto no HP.', fx: { moveHurt: true }, qf: 'Primeiros Socorros ou Paramédico DV 13', tr: 'Reparo rápido remove permanentemente' },
  8: { n: 'Traumatismo Cervical', d: 'Death Save base +1.', fx: { ds: 1 }, qf: 'Paramédico DV 13', tr: 'Paramédico ou Cirurgia DV 13' },
  9: { n: 'Traumatismo Craniano', d: 'Disparos Concentrados na cabeça multiplicam o dano por 3 em vez de 2.', fx: { headX3: true, ds: 1 }, qf: 'Paramédico DV 15', tr: 'Paramédico ou Cirurgia DV 15' },
  10: { n: 'Ouvido Danificado', d: 'Ao se mover mais de 4 m num turno, não tem Ação de Movimento no próximo. −2 Percepção auditiva.', fx: {}, qf: 'Paramédico DV 13', tr: 'Cirurgia DV 13' },
  11: { n: 'Traqueia Esmagada', d: 'Não pode falar.', fx: { ds: 1 }, qf: 'Paramédico DV 15', tr: 'Cirurgia DV 15' },
  12: { n: 'Orelha Perdida', d: 'Ao se mover mais de 4 m num turno, não tem Ação de Movimento no próximo. −4 Percepção auditiva.', fx: { ds: 1 }, qf: '—', tr: 'Cirurgia DV 17' },
};

/** Condições no token: [código, nome, efeito]. */
export const CPR_CONDS = [
  ['CAI', 'Caído', 'Não usa a Ação de Movimento até usar a Ação Levantar.'],
  ['VEI', 'Num veículo', 'A bordo de um veículo: anda com ele. Pode ser alvo pela janela (o vidro não dá cobertura, salvo Vidro Blindado) e esquivar como a pé.'],
  ['AGR', 'Agarrado', '−2 em todas as ações enquanto durar o agarramento; o defensor não usa a Ação de Movimento.'],
  ['COB', 'Em cobertura', 'Atrás de algo que para balas: sem linha de visão, não pode ser alvo (destrua a cobertura).'],
  ['ESC', 'Com escudo', 'Escudo interposto: o escudo recebe o ataque.'],
  ['SUP', 'Suprimido', 'Falhou contra Disparo Supressivo: usa a próxima Ação de Movimento para buscar cobertura.'],
  ['FOG', 'Em chamas', 'Sofre dano no fim de cada turno até usar uma Ação para se apagar.'],
  ['OCU', 'Oculto', 'Fora da vista dos inimigos.'],
  ['INC', 'Inconsciente', 'Fora de ação.'],
  ['NET', 'Conectado', 'Netrunner conectado a uma Arquitetura NET.'],
  ['MOR', 'Mortalmente ferido', 'Death Save no início de cada turno.'],
];

// ===================================================================== NET
export const NET_ACTIONS = (rank) => (rank >= 10 ? 5 : rank >= 7 ? 4 : rank >= 4 ? 3 : 2);
export const DECKS = [['Cyberdeck de má qualidade', 5, 100], ['Cyberdeck', 7, 500], ['Cyberdeck de excelente qualidade', 9, 1000]];
export const INTERFACE_ABILITIES = [
  ['scanner', 'Scanner', 'Ação Carnal: localiza pontos de acesso no Espaço Carnal.'],
  ['backdoor', 'Backdoor', 'Quebra uma Senha (Interface + 1d10 contra o DV).'],
  ['cloak', 'Cloak', 'Esconde seus rastros e vírus; o resultado vira o DV para quem procurar.'],
  ['control', 'Control', 'Assume um Nó de Controle (câmeras, torretas, portas). Cada uso do que ele controla é outra Ação NET.'],
  ['eyedee', 'Eye-Dee', 'Identifica um Arquivo e o seu valor.'],
  ['pathfinder', 'Pathfinder', 'Revela andares até o resultado ou até a primeira obstrução com DV maior.'],
  ['slide', 'Slide', 'Foge de um Black ICE não-demoníaco para um andar adjacente (contra PER + 1d10). Uma vez por turno.'],
  ['virus', 'Vírus', 'No último andar: deixa um vírus que persiste (DV e Ações NET definidos pelo Mestre).'],
  ['zap', 'Zap', 'Ataque: 1d6 de dano no REZ de um programa ou no cérebro de um netrunner.'],
];
/** Programas não Black ICE (p. 203-204). cls: booster | defender | antiprogram | antipersonnel. */
export const PROGRAMS = [
  { id: 'eraser', name: 'Eraser', cls: 'booster', atk: 0, def: 0, rez: 7, cost: 20, d: '+2 em Cloak enquanto ativo.', bonus: { cloak: 2 } },
  { id: 'seeya', name: 'See Ya', cls: 'booster', atk: 0, def: 0, rez: 7, cost: 20, d: '+2 em Pathfinder enquanto ativo.', bonus: { pathfinder: 2 } },
  { id: 'speedy', name: 'Speedy Gonzalvez', cls: 'booster', atk: 0, def: 0, rez: 7, cost: 100, d: '+2 de Velocidade enquanto ativo.', bonus: { speed: 2 } },
  { id: 'worm', name: 'Worm', cls: 'booster', atk: 0, def: 0, rez: 7, cost: 50, d: '+2 em Backdoor enquanto ativo.', bonus: { backdoor: 2 } },
  { id: 'armor', name: 'Armor', cls: 'defender', atk: 0, def: 0, rez: 7, cost: 50, d: 'Reduz em 4 todo dano cerebral recebido. Uma vez por Trilha.' },
  { id: 'flak', name: 'Flak', cls: 'defender', atk: 0, def: 0, rez: 7, cost: 50, d: 'Reduz a 0 o ATK de programas de ataque não Black ICE contra você.' },
  { id: 'shield', name: 'Shield', cls: 'defender', atk: 0, def: 0, rez: 7, cost: 20, d: 'Impede o primeiro dano cerebral de um programa não Black ICE; depois se desativa.' },
  { id: 'banhammer', name: 'Banhammer', cls: 'antiprogram', atk: 1, def: 0, rez: 0, cost: 50, d: '3d6 de REZ em programa não Black ICE ou 2d6 em Black ICE.', dmg: ['3d6', '2d6'] },
  { id: 'sword', name: 'Sword', cls: 'antiprogram', atk: 1, def: 0, rez: 0, cost: 50, d: '3d6 de REZ em Black ICE ou 2d6 em programa não Black ICE.', dmg: ['2d6', '3d6'] },
  { id: 'deckkrash', name: 'DeckKRASH', cls: 'antipersonnel', atk: 0, def: 0, rez: 0, cost: 100, d: 'Força o netrunner inimigo a uma desconexão insegura.' },
  { id: 'hellbolt', name: 'Hellbolt', cls: 'antipersonnel', atk: 2, def: 0, rez: 0, cost: 100, d: '2d6 de dano cerebral; o deck pega fogo (2 HP por turno até apagar).', brain: '2d6' },
  { id: 'nervescrub', name: 'Nervescrub', cls: 'antipersonnel', atk: 0, def: 0, rez: 0, cost: 100, d: 'INT, REF e DEX do inimigo −1d6 por uma hora.' },
  { id: 'poisonflatline', name: 'Poison Flatline', cls: 'antipersonnel', atk: 0, def: 0, rez: 0, cost: 100, d: 'Destrói um programa não Black ICE aleatório do deck inimigo.' },
  { id: 'superglue', name: 'Superglue', cls: 'antipersonnel', atk: 2, def: 0, rez: 0, cost: 100, d: 'O inimigo não avança nem se desconecta com segurança por 1d6 rodadas.' },
  { id: 'vrizzbolt', name: 'Vrizzbolt', cls: 'antipersonnel', atk: 1, def: 0, rez: 0, cost: 50, d: '1d6 de dano cerebral e −1 Ação NET no próximo turno.', brain: '1d6' },
];
/** Black ICE (p. 207). ap = antipessoal, apr = antiprograma. */
export const ICE = [
  { id: 'asp', name: 'Asp', cls: 'ap', per: 4, spd: 6, atk: 2, def: 2, rez: 15, cost: 100, d: 'Destrói um programa aleatório do cyberdeck do netrunner.', eff: { destroyProgram: true }, icon: 'Cobra egípcia dourada cuspindo raios verdes.' },
  { id: 'giant', name: 'Giant', cls: 'ap', per: 2, spd: 2, atk: 8, def: 4, rez: 25, cost: 1000, d: '3d6 de dano cerebral e desconexão insegura forçada.', eff: { brain: '3d6', unsafeOut: true }, icon: 'Pés e tornozelos gigantes sobre o netrunner.' },
  { id: 'hellhound', name: 'Hellhound', cls: 'ap', per: 6, spd: 6, atk: 6, def: 2, rez: 20, cost: 500, d: '2d6 de dano cerebral; deck e roupas pegam fogo (2 HP por turno até apagar).', eff: { brain: '2d6', fire: true }, icon: 'Lobo de metal preto em chamas que repete o nome do netrunner.' },
  { id: 'kraken', name: 'Kraken', cls: 'ap', per: 6, spd: 2, atk: 8, def: 4, rez: 30, cost: 1000, d: '3d6 de dano cerebral; até o fim do próximo turno não avança nem se desconecta com segurança.', eff: { brain: '3d6', stuck: true }, icon: 'Massa de tentáculos laranja saindo das paredes.' },
  { id: 'liche', name: 'Liche', cls: 'ap', per: 8, spd: 2, atk: 6, def: 2, rez: 25, cost: 500, d: 'INT, REF e DEX −1d6 por uma hora.', eff: { debuff: true }, icon: 'Esqueleto metálico em vestes pretas.' },
  { id: 'raven', name: 'Raven', cls: 'ap', per: 6, spd: 4, atk: 4, def: 2, rez: 15, cost: 50, d: 'Desativa um programa Defensor ativo e causa 1d6 de dano cerebral.', eff: { brain: '1d6', derezDefender: true }, icon: 'Corvo de armadura com lança branca.' },
  { id: 'scorpion', name: 'Scorpion', cls: 'ap', per: 2, spd: 6, atk: 2, def: 2, rez: 15, cost: 100, d: 'MOVE −1d6 por uma hora.', eff: { moveDebuff: true }, icon: 'Escorpião preto que sibila quando o netrunner fala.' },
  { id: 'skunk', name: 'Skunk', cls: 'ap', per: 2, spd: 4, atk: 4, def: 2, rez: 10, cost: 500, d: 'Slide −2 até este ICE ser desativado.', eff: { slidePen: 2 }, icon: 'Gambá de desenho animado colado no netrunner.' },
  { id: 'wisp', name: 'Wisp', cls: 'ap', per: 4, spd: 4, atk: 4, def: 2, rez: 15, cost: 50, d: '1d6 de dano cerebral e −1 Ação NET no próximo turno.', eff: { brain: '1d6', actionPen: 1 }, icon: 'Orbe de luz com um olho minúsculo.' },
  { id: 'dragon', name: 'Dragon', cls: 'apr', per: 6, spd: 4, atk: 6, def: 6, rez: 30, cost: 1000, d: '6d6 de dano num programa; se o desativar, ele é destruído.', eff: { prog: '6d6' }, icon: 'Dragão robô dourado em descargas elétricas.' },
  { id: 'killer', name: 'Killer', cls: 'apr', per: 4, spd: 8, atk: 6, def: 2, rez: 20, cost: 500, d: '4d6 de dano num programa; se o desativar, ele é destruído.', eff: { prog: '4d6' }, icon: 'Samurai robótico de olhos vermelhos.' },
  { id: 'sabertooth', name: 'Sabertooth', cls: 'apr', per: 8, spd: 6, atk: 6, def: 2, rez: 25, cost: 1000, d: '6d6 de dano num programa; se o desativar, ele é destruído.', eff: { prog: '6d6' }, icon: 'Gato imenso de dentes brancos brilhantes.' },
];
export const ICE_BY = Object.fromEntries(ICE.map((x) => [x.id, x]));
export const DEMONS = [
  { id: 'imp', name: 'Imp', rez: 15, iface: 3, actions: 2, combat: 14 },
  { id: 'efreet', name: 'Efreet', rez: 25, iface: 4, actions: 3, combat: 14 },
  { id: 'balron', name: 'Balron', rez: 30, iface: 7, actions: 4, combat: 14 },
];

/** Dificuldade da Arquitetura (p. 210). */
export const ARCH_DIFF = { basica: ['Básica', 6], padrao: ['Padrão', 8], incomum: ['Incomum', 10], avancada: ['Avançada', 12] };
/** Andares do lobby (1d6) e dos demais (3d6) por dificuldade (p. 211). Formato: 'pass' | 'file' | 'ctrl' | ICE ids separados por vírgula. */
export const LOBBY = { 1: 'file:6', 2: 'pass:6', 3: 'pass:8', 4: 'skunk', 5: 'wisp', 6: 'killer' };
export const FLOORS = {
  basica: { 3: 'hellhound', 4: 'sabertooth', 5: 'raven,raven', 6: 'hellhound', 7: 'wisp', 8: 'raven', 9: 'pass', 10: 'file', 11: 'ctrl', 12: 'pass', 13: 'skunk', 14: 'asp', 15: 'scorpion', 16: 'killer,skunk', 17: 'wisp,wisp,wisp', 18: 'liche' },
  padrao: { 3: 'hellhound,hellhound', 4: 'hellhound,killer', 5: 'skunk,skunk', 6: 'sabertooth', 7: 'scorpion', 8: 'hellhound', 9: 'pass', 10: 'file', 11: 'ctrl', 12: 'pass', 13: 'asp', 14: 'killer', 15: 'liche', 16: 'asp', 17: 'raven,raven,raven', 18: 'liche,raven' },
  incomum: { 3: 'kraken', 4: 'hellhound,scorpion', 5: 'hellhound,killer', 6: 'raven,raven', 7: 'sabertooth', 8: 'hellhound', 9: 'pass', 10: 'file', 11: 'ctrl', 12: 'pass', 13: 'killer', 14: 'liche', 15: 'dragon', 16: 'asp,raven', 17: 'dragon,wisp', 18: 'giant' },
  avancada: { 3: 'hellhound,hellhound,hellhound', 4: 'asp,asp', 5: 'hellhound,liche', 6: 'wisp,wisp,wisp', 7: 'hellhound,sabertooth', 8: 'kraken', 9: 'pass', 10: 'file', 11: 'ctrl', 12: 'pass', 13: 'giant', 14: 'dragon', 15: 'killer,scorpion', 16: 'kraken', 17: 'raven,wisp,hellhound', 18: 'dragon,dragon' },
};

// ================================================================ consulta
export const QUICKREF = [
  ['Teste', 'STAT + Habilidade + 1d10 contra DV ou contra o oponente (empate: defensor vence).', 130],
  ['DV', '9 Simples · 13 Comum · 15 Difícil · 17 Profissional · 21 Heroico · 24 Incrível · 29 Lendário.', 130],
  ['Crítico', '10 natural: role outro d10 e some. 1 natural: role outro d10 e subtraia. Não encadeia.', 131],
  ['Sorte', 'Antes de rolar, gaste pontos de LUCK: +1 por ponto. Recarrega a cada sessão.', 131],
  ['Iniciativa', 'REF + 1d10. Turno: 1 Ação de Movimento (MOVE quadrados, 2 m cada) + 1 Ação.', 169],
  ['À distância', 'REF + habilidade + 1d10 contra o DV da tabela de alcance, ou contra DEX + Evasão + 1d10 se o alvo tem REF 8+ e quer esquivar.', 173],
  ['Corpo a corpo', 'DEX + habilidade + 1d10 contra DEX + Evasão + 1d10. Armas brancas ignoram metade do SP (arredonde para cima). CDT 2 (exceto muito pesadas).', 177],
  ['Disparo Automático', '10 balas, habilidade Disparo Automático, DV da tabela automática. Dano 2d6 × quanto passou do DV (máx. 3 SMG, 4 rifle).', 174],
  ['Supressivo', '10 balas. Quem estiver a até 25 m, fora de cobertura e à vista, rola WILL + Concentração contra REF + Disparo Automático; quem falhar busca cobertura.', 175],
  ['Disparo Concentrado', '−8 no ataque. Cabeça: dano que passa o SP ×2. Perna: Perna Quebrada. Item: o alvo larga o item.', 171],
  ['Explosivos', 'Dano em área de 5 × 5 quadrados no ponto. REF 8+ pode tentar sair da área.', 175],
  ['Dano', 'Dano − SP do local. Se passou, o SP cai 1 (ablação). Acerto que passa causa o dano no HP.', 187],
  ['Lesão Crítica', 'Dois ou mais 6 no dano: role 2d6 na tabela (cabeça se mirou a cabeça) e cause +5 direto no HP.', 188],
  ['Ferimentos', 'Abaixo da metade: Seriamente Ferido (−2). Abaixo de 1: Mortalmente Ferido (−4, −6 MOVE, Death Save a cada turno).', 187],
  ['Death Save', '1d10 no início de cada turno mortalmente ferido; precisa ficar abaixo do BODY. Cada teste soma +1. 10 sempre falha.', 189],
  ['Agarrar', 'DEX + Briga contra DEX + Briga. Estrangular ou Derrubar: dano igual ao BODY direto no HP.', 178],
  ['Cobertura', 'Cobertura bloqueia a linha de visão; destrua-a pelos PV dela (aço 50/25, concreto 25/10…).', 183],
  ['NET', 'Ações NET por turno pelo rank de Interface: 1–3: 2 · 4–6: 3 · 7–9: 4 · 10: 5. Interface + 1d10 contra o DV.', 198],
  ['Combate NET', 'Interface + ATK do programa + 1d10 contra DEF + 1d10 do ICE (ou Interface + 1d10 do netrunner).', 202],
  ['Black ICE', 'Ao abrir o andar: Interface + Velocidade + 1d10 contra SPD + 1d10 do ICE; se perder, sofre o efeito. Depois ele age no topo da iniciativa.', 206],
  ['Arquitetura', '3d6 andares. DV de Senha/Arquivo/Nó: Básica 6 · Padrão 8 · Incomum 10 · Avançada 12.', 211],
];
export const CHAPTERS = [
  [5, 'Nunca Desaparece'], [17, 'Vivendo no Limite — Papéis'], [40, 'Criação de personagens'], [71, 'Pronto para o Futuro'], [79, 'Estatísticas derivadas'],
  [81, 'Habilidades'], [99, 'Armas e Armaduras'], [107, 'Cyberware'], [125, 'Cuidando de Tudo — testes'], [131, 'Lista de habilidades'], [142, 'Habilidades de Papel'],
  [167, 'Tiroteio de Sexta à Noite — combate'], [170, 'Combate à distância'], [175, 'Combate corpo a corpo'], [182, 'Cobertura e armadura'], [186, 'Ferimentos e lesões'],
  [189, 'Combate com veículos'], [195, 'Netrunning'], [201, 'Programas e Black ICE'], [209, 'Arquitetura NET'], [219, 'Trauma Team — cura'], [227, 'Drogas'],
  [230, 'Cyberpsicose'], [233, 'O Futuro Sombrio'], [283, 'Night City'], [315, 'Vida Cotidiana'], [333, 'Mercados Noturnos'], [387, 'Executando Cyberpunk'],
];

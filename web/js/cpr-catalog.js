// Cyberpunk RED — catálogo completo do Mercado Noturno (livro básico, "A Nova Economia de Rua").
// Preços em eurobucks; categorias: Barato 10, Quotidiano 20, Oneroso 50, Premium 100, Caro 500,
// Muito Caro 1000, Luxuoso 5000, Super Luxuoso 10000+. Textos resumidos para a mesa.

export const PRICE_CAT = [[10, 'Barato'], [20, 'Quotidiano'], [50, 'Oneroso'], [100, 'Premium'], [500, 'Caro'], [1000, 'Muito Caro'], [5000, 'Luxuoso'], [10000, 'Super Luxuoso']];
export const priceCat = (eb) => [...PRICE_CAT].reverse().find(([v]) => eb >= v)?.[1] || 'Barato';

// ------------------------------------------------------------ armas: qualidade
/** Má qualidade: trava na Falha Crítica (uma Ação para destravar). Excelente: +1 no ataque. */
export const QUALITY = { ma: { n: 'Má qualidade', atk: 0, jam: true }, padrao: { n: 'Padrão', atk: 0 }, excelente: { n: 'Excelente qualidade', atk: 1 } };
export const QUALITY_COST = { 50: [20, 100], 100: [50, 500], 500: [100, 1000] };
export const BRANDS = {
  pistola_media: ['Dai Lung Streetmaster', 'Federated Arms X-9mm', 'Militech "Avenger"'],
  pistola_pesada: ['Dai Lung Magnum', 'Mustang Arms "Mark III"', 'Nova "Cityhunter"'],
  pistola_mpesada: ['Federated Arms "Super Chief"', 'Sternmeyer P-35', 'Militech "Boomer Buster"'],
  arco: ['GunMart "Sherwood" / "Hunter"', 'Eagletech "Tomcat" / "Striker"', 'Eagletech "Bearcat" / "Scorpion"'],
  smg: ['Federated Arms Tech-Assault III', 'Militech "Mini-Gat"', 'Arasaka "Minami 10"'],
  smg_pesada: ['Chadran Arms "City Reaper"', 'Sternmeyer SMG-21', 'Militech "Viper"'],
  espingarda: ['GunMart "Home Defender"', 'Arasaka "Rapid Assault"', 'Militech "Bulldog"'],
  rifle_assalto: ['Chadran Arms "Jungle Reaper"', 'Militech "Ronin"', 'Militech "Dragon"'],
  rifle_sniper: ['GunMart "Snipe-Star"', 'Nomad "Long Rifle"', 'Arasaka WSSA Sniper System'],
  lanca_granadas: ['Towa Manufacturing Type-G', 'Militech "Mini-Grenade"', 'Tsunami Arms Type-18'],
  lanca_misseis: ['Towa Manufacturing Type-R', 'Militech "Urban"', 'Militech "Hotshot"'],
};

// ------------------------------------------------------------ acessórios (3 slots)
export const ATTACHMENTS = [
  { id: 'baioneta', name: 'Baioneta', cost: 100, slots: 1, elig: 'Armas de Ombro', d: 'Pode ser usada como Arma Branca Leve. Impede ocultar a arma.' },
  { id: 'tambor', name: 'Carregador Tambor', cost: 500, slots: 1, elig: 'à distância, exceto arcos', d: 'Capacidade da coluna Tambor. Impede ocultar a arma.', mag: 'drum' },
  { id: 'estendido', name: 'Carregador Estendido', cost: 100, slots: 1, elig: 'à distância, exceto arcos', d: 'Capacidade da coluna Estendido. Impede ocultar a arma.', mag: 'ext' },
  { id: 'lg_cano', name: 'Lança-granadas de Cano Curto', cost: 500, slots: 2, elig: 'Armas de Ombro', d: 'Em duas mãos, dispara como lança-granadas com 1 granada. Impede ocultar.' },
  { id: 'luneta_ir', name: 'Luneta de Visão Noturna por Infravermelhos', cost: 500, slots: 1, elig: 'à distância', d: 'Zera as penalidades por escuridão, fumaça e névoa ao disparar.' },
  { id: 'esp_cano', name: 'Espingarda de Cano Curto', cost: 500, slots: 2, elig: 'Armas de Ombro', d: 'Em duas mãos, dispara como espingarda com 2 tiros. Impede ocultar.' },
  { id: 'smartlink', name: 'Link de Arma Inteligente', cost: 500, slots: 2, elig: 'à distância', d: '+1 nos ataques à distância. Exige Link Neural e Plugs de Interface ou Pegada Subdérmica.', atk: 1 },
  { id: 'luneta', name: 'Luneta de Mira Telescópica', cost: 100, slots: 1, elig: 'à distância', d: '+1 em tiro único ou mirado contra alvos a 51 m ou mais. Não acumula com cyberware óptico.' },
];
/** Capacidade por tipo: [padrão, estendido, tambor]. */
export const MAGAZINES = {
  pistola_media: [12, 18, 36], pistola_pesada: [8, 14, 28], pistola_mpesada: [8, 14, 28], smg: [30, 40, 50], smg_pesada: [40, 50, 60],
  espingarda: [4, 8, 16], rifle_assalto: [25, 35, 45], rifle_sniper: [4, 8, 12], lanca_granadas: [2, 4, 6], lanca_misseis: [1, 2, 3],
};

// ------------------------------------------------------------ munição (pacotes de 10; granadas e mísseis por unidade)
/** calibres: pm pistola média · pp pistola pesada · pmp pistola muito pesada · balote · cartucho · rifle · flecha · granada · missil */
export const CALIBERS = { pistola_media: 'pm', pistola_pesada: 'pp', pistola_mpesada: 'pmp', smg: 'pm', smg_pesada: 'pp', espingarda: 'balote', rifle_assalto: 'rifle', rifle_sniper: 'rifle', arco: 'flecha', lanca_granadas: 'granada', lanca_misseis: 'missil', granada: 'granada' };
export const CAL_NAME = { pm: 'Pistola Média', pp: 'Pistola Pesada', pmp: 'Pistola Muito Pesada', balote: 'Balote', cartucho: 'Cartucho de Espingarda', rifle: 'Rifle', flecha: 'Flecha', granada: 'Granada', missil: 'Míssil' };
const ALLB = ['pm', 'pp', 'pmp', 'balote', 'rifle', 'flecha', 'cartucho'];
export const AMMO = [
  { id: 'basica', name: 'Básica', cost: 10, cals: ALLB, d: 'Munição padrão, sem efeito especial.' },
  { id: 'ap', name: 'Anti Blindagem', cost: 100, cals: ['pm', 'pp', 'pmp', 'balote', 'rifle', 'flecha', 'granada', 'missil'], d: 'Ao atingir a armadura, ela perde 2 de SP em vez de 1.', fx: { ablate: 2 } },
  { id: 'biotoxina', name: 'Biotoxina', cost: 500, cals: ['flecha', 'granada'], d: 'Sem dano: quem for atingido testa Resistir Tortura/Drogas DV 15; se falhar, 3d6 direto no HP.', fx: { save: 15, direct: '3d6' } },
  { id: 'emp', name: 'EMP', cost: 500, cals: ['granada'], d: 'Sem dano: Cybertech DV 15; se falhar, 2 peças de cyberware ou eletrônicos param por 1 minuto.', fx: { emp: 15 } },
  { id: 'expansiva', name: 'Expansiva', cost: 100, cals: ['flecha', 'pm', 'pp', 'pmp', 'rifle', 'balote'], d: 'Lesão Crítica "Objeto Estranho Alojado" é rerrolada até dar outra, e a vítima sofre as duas.', fx: { expansive: true } },
  { id: 'flashbang', name: 'Flashbang', cost: 100, cals: ['granada'], d: 'Sem dano: Resistir Tortura/Drogas DV 15; se falhar, Lesões de olho e ouvido por 1 minuto (sem dano bônus).', fx: { save: 15, flash: true } },
  { id: 'incendiaria', name: 'Incendiária', cost: 100, cals: ['flecha', 'pm', 'pp', 'pmp', 'rifle', 'granada', 'cartucho'], d: 'Se o dano atravessar a armadura, o alvo pega fogo: 2 direto no HP no fim de cada turno até gastar uma Ação para se apagar.', fx: { fire: true } },
  { id: 'veneno', name: 'Venenosa', cost: 100, cals: ['flecha', 'granada'], d: 'Sem dano: Resistir Tortura/Drogas DV 13; se falhar, 2d6 direto no HP.', fx: { save: 13, direct: '2d6' } },
  { id: 'borracha', name: 'Borracha', cost: 10, cals: ['flecha', 'pm', 'pp', 'pmp', 'rifle', 'balote'], d: 'Não causa Lesão Crítica nem desgasta armadura; não leva abaixo de 1 HP quem tinha mais de 1.', fx: { rubber: true } },
  { id: 'dormir', name: 'Para Dormir', cost: 500, cals: ['flecha', 'granada'], d: 'Sem dano: Resistir Tortura/Drogas DV 13; se falhar, cai e fica inconsciente por 1 minuto ou até sofrer dano.', fx: { save: 13, sleep: true } },
  { id: 'inteligente', name: 'Inteligente', cost: 500, cals: ['flecha', 'pm', 'pp', 'pmp', 'rifle', 'missil'], d: 'Exige o cyberware Luneta de Mira. Tiro único que errar por 4 ou menos tem segunda chance: 1d10 + 10 contra o mesmo DV.', fx: { smart: true } },
  { id: 'fumaca', name: 'Fumaça', cost: 50, cals: ['granada'], d: 'Fumaça numa área de 10 × 10 m por 1 minuto: −4 para agir dentro dela.', fx: { smoke: true } },
  { id: 'lacrimogeneo', name: 'Gás Lacrimogêneo', cost: 50, cals: ['granada'], d: 'Sem dano: quem tem olhos de carne testa Resistir Tortura/Drogas DV 13; se falhar, Lesão de olho por 1 minuto (sem dano bônus).', fx: { save: 13, tear: true } },
];

// ------------------------------------------------------------ armas exóticas (qualidade média; sem acessórios nem munição especial)
/** base: tipo de arma de que derivam (tabela de alcance, dano, habilidade). */
export const EXOTIC = [
  { id: 'pistola_ar', name: 'Pistola de Ar', base: 'pistola_media', cost: 100, dmg: '0', d: 'Bolas de tinta, sem dano. Com tinta ácida, cada acerto reduz 1 de SP no local. Não causa Lesão Crítica.', fx: { acid: true, noCrit: true } },
  { id: 'luva_batalha', name: 'Luva de Batalha', base: 'briga', cost: 1000, d: 'Luva pesada com 3 slots de opções de Cyberbraço. Colocar ou tirar é uma Ação. Não pode ser ocultada.' },
  { id: 'hurricane', name: 'Constitution Arms Hurricane Assault Weapon', base: 'espingarda', cost: 5000, rof: 2, mag: 16, d: 'Espingarda exótica CDT 2, tambor de 16. Sem tiro mirado. Recarregar leva 2 Ações. Exige BODY 11+ (ou montada).', fx: { body11: true, noAim: true, reload2: true } },
  { id: 'dartgun', name: 'Arma de Dardos', base: 'pistola_mpesada', cost: 100, mag: 8, d: 'Pistola Muito Pesada exótica que só dispara flechas não básicas (8 por carregador).' },
  { id: 'lanca_chamas', name: 'Lança-Chamas', base: 'espingarda', skill: 'armas_pesadas', cost: 500, d: 'Espingarda exótica com Armas Pesadas; só dispara cartuchos incendiários. O alvo pega fogo: 4 no HP por turno até se apagar. Sem Lesão Crítica nem tiro mirado.', fx: { fire4: true, noCrit: true, noAim: true, shellOnly: true } },
  { id: 'mono_three', name: 'Kendachi Mono-Three', base: 'branca_mpesada', cost: 5000, quality: 'excelente', hands: 2, d: 'Arma Branca Muito Pesada exótica de excelente qualidade. Com a chave biométrica certa, ignora armaduras com SP abaixo de 11.', fx: { ignoreSP11: true } },
  { id: 'malorian', name: 'Malorian Arms 3516', base: 'pistola_mpesada', cost: 10000, quality: 'excelente', dmg: '5d6', d: 'Pistola Muito Pesada exótica de excelente qualidade, 5d6 por tiro, com Link de Arma Inteligente fixo (exige Plugs de Interface ou Pegada Subdérmica).', fx: { smart: true } },
  { id: 'microwaver', name: 'Microwaver', base: 'pistola_mpesada', cost: 500, dmg: '0', mag: 8, d: 'Sem dano: Cybertech DV 15; se falhar, 2 peças de cyberware ou eletrônicos param por 1 minuto. Bateria de 8 tiros (50eb a extra).', fx: { emp: 15 } },
  { id: 'cowboy', name: 'Militech "Cowboy" U-56', base: 'lanca_granadas', cost: 5000, rof: 2, mag: 4, d: 'Lança-granadas exótico CDT 2, 4 granadas, dispara todas as munições de granada. Recarregar leva 2 Ações. Exige BODY 11+.', fx: { body11: true, reload2: true, anyGrenade: true } },
  { id: 'railgun', name: 'Rhinemetall EMG-86 Railgun', base: 'rifle_assalto', skill: 'armas_pesadas', cost: 5000, mag: 4, d: 'Rifle exótico com Armas Pesadas, 4 tiros, sem automático nem mirado. Ignora armaduras com SP abaixo de 11. Recarregar leva 2 Ações. Exige BODY 11+.', fx: { ignoreSP11: true, noAuto: true, noAim: true, reload2: true, body11: true } },
  { id: 'shrieker', name: 'Shrieker', base: 'pistola_mpesada', cost: 500, dmg: '0', mag: 8, d: 'Sem dano: Resistir Tortura/Drogas DV 15 ou sofre Ouvido Danificado. Sem proteção auricular, quem dispara sofre Ouvido Danificado.', fx: { save: 15, ear: true } },
  { id: 'bastao_atordoante', name: 'Bastão Atordoante', base: 'branca_media', cost: 100, d: 'Arma Branca Média exótica de uma mão. Se o dano levaria abaixo de 1 HP, deixa inconsciente com 1 HP. Sem Lesão Crítica nem ablação.', fx: { stun: true, noCrit: true, noAblate: true } },
  { id: 'pistola_atordoante', name: 'Pistola Atordoante', base: 'pistola_pesada', cost: 100, mag: 8, d: 'Pistola Pesada exótica. Se o dano levaria abaixo de 1 HP, deixa inconsciente com 1 HP. Sem Lesão Crítica nem ablação. Bateria de 8 tiros.', fx: { stun: true, noCrit: true, noAblate: true } },
  { id: 'helix', name: 'Tsunami Arms Helix', base: 'rifle_assalto', skill: 'disparo_auto', cost: 5000, mag: 40, d: 'Rifle exótico só em Disparo Automático: 20 balas por ataque, dano 2d6 × margem até ×5. Recarregar leva 2 Ações. Exige BODY 11+.', fx: { autoOnly: true, autoMax: 5, autoAmmo: 20, reload2: true, body11: true } },
];

// ------------------------------------------------------------ armaduras
export const ARMORS = [
  { id: 'couros', name: 'Couros', sp: 4, pen: 0, cost: 20, d: 'Couro fino com reforços nos ombros, quadris e barriga. Preferido dos Nômades.' },
  { id: 'kevlar', name: 'Kevlar', sp: 7, pen: 0, cost: 50, d: 'Pode ser feito em roupas, coletes, jaquetas e ternos.' },
  { id: 'leve', name: 'Blindagem Leve', sp: 11, pen: 0, cost: 100, d: 'Kevlar com malha plástica no tecido.' },
  { id: 'traje', name: 'Traje Corporal (Bodyweight)', sp: 11, pen: 0, cost: 1000, both: true, d: 'Vestido sempre em cabeça e corpo (SP 11 em cada). Dá um slot extra de Hardware ao cyberdeck conectado.' },
  { id: 'media', name: 'Blindagem Média', sp: 12, pen: 2, cost: 100, d: 'Placas plásticas sólidas e malha de Kevlar mais grossa.' },
  { id: 'pesada', name: 'Blindagem Pesada', sp: 13, pen: 2, cost: 500, d: 'O Armorjack mais grosso.' },
  { id: 'flak', name: 'Flak', sp: 15, pen: 4, cost: 500, d: 'Colete e calças com placas de metal contra explosivos.' },
  { id: 'metalgear', name: 'Metalgear', sp: 18, pen: 4, cost: 5000, d: 'Placas de metal e plástico sobre malha: para quase tudo.' },
];
export const SHIELD = { id: 'escudo', name: 'Escudo à Prova de Balas', hp: 10, cost: 100, d: 'Policarbonato transparente, 10 HP; ocupa um braço. Interpor o escudo: ele recebe o ataque.' };

// ------------------------------------------------------------ equipamento geral (Lista Mestra de Equipamento)
/** bonus: habilidade → bônus enquanto o item está com o personagem (não acumula com outro igual). */
export const GEAR = [
  { id: 'agent', name: 'Agente', cost: 100, d: 'Smartphone com IA adaptativa: chamadas, Data Pool, agenda, memória. +2 em Pesquisa Bibliotecária e +2 em Guarda-roupa & Estilo (usando as roupas que ele sugere).', bonus: { pesquisa: 2, estilo: 2 } },
  { id: 'airhypo', name: 'Airhypo', cost: 50, d: 'Aplica uma dose de droga com uma Ação num alvo voluntário, ou com um ataque de Arma Branca num alvo relutante (a dose no lugar do dano).' },
  { id: 'mascara', name: 'Máscara Anti-Smog', cost: 20, d: 'Imunidade a gases tóxicos, fumaça e perigos inalados.' },
  { id: 'gravador', name: 'Gravador de Áudio', cost: 100, d: 'Grava até 24 horas de áudio num Chip de Memória.' },
  { id: 'abafador', name: 'Protetor Auricular Automático', cost: 1000, d: 'Imunidade a surdez e efeitos de barulhos perigosos (como flashbang).' },
  { id: 'binoculos', name: 'Binóculos', cost: 50, d: 'Aumentam 2 ou 3 vezes o que você vê.' },
  { id: 'bd_viewer', name: 'Visor de Braindance', cost: 1000, d: 'Reproduz gravações de braindance com todos os sentidos e emoções.' },
  { id: 'detector_escuta', name: 'Detector de Escutas', cost: 500, d: 'Apita a até 2 m de grampos ou escutas.' },
  { id: 'carryall', name: 'Bolsa (Carryall)', cost: 20, d: 'Bolsas de náilon de vários tamanhos.' },
  { id: 'analisador', name: 'Analisador Químico', cost: 1000, d: 'Com uma Ação, identifica a composição química de uma substância.' },
  { id: 'computador', name: 'Computador', cost: 50, d: 'Laptop ou desktop para texto e Data Pool.' },
  { id: 'cryopump', name: 'Cryopump', cost: 5000, d: 'Só Medtech opera. Com uma Ação, põe um alvo em estase por até uma semana (sem Death Saves); conta como cobertura de 15 HP. 1 carga; recarregar custa 50eb.', medtech: true },
  { id: 'cryotank', name: 'Cryotank', cost: 5000, d: 'Só Medtech opera. Tecnologia Médica DV 13 mantém uma pessoa em estase; cura em dobro; cobertura de 30 HP.', medtech: true },
  { id: 'deck_ma', name: 'Cyberdeck (Má Qualidade)', cost: 100, d: '5 slots de Programas e Hardware. Exige Plugs de Interface e Link Neural.', deck: 5 },
  { id: 'deck', name: 'Cyberdeck (Qualidade Padrão)', cost: 500, d: '7 slots de Programas e Hardware. Exige Plugs de Interface e Link Neural.', deck: 7 },
  { id: 'deck_ex', name: 'Cyberdeck (Excelente Qualidade)', cost: 1000, d: '9 slots de Programas e Hardware. Exige Plugs de Interface e Link Neural.', deck: 9 },
  { id: 'celular', name: 'Celular Descartável', cost: 50, d: 'Bom para quem não quer ser rastreado.' },
  { id: 'bateria_sint', name: 'Sintetizador de Bateria', cost: 500, d: 'Pads que simulam qualquer bateria (precisa de amplificação).' },
  { id: 'fita', name: 'Fita Adesiva', cost: 20, d: 'Várias cores, pode brilhar no escuro.' },
  { id: 'guitarra', name: 'Guitarra Elétrica ou outro Instrumento', cost: 500, d: 'Instrumentos eletrônicos precisam de amplificador.' },
  { id: 'lanterna', name: 'Lanterna', cost: 20, d: 'Feixe de 100 m, 10 horas por carga.' },
  { id: 'food_stick', name: 'Barra de Comida', cost: 10, d: 'Uma refeição seca de sabor duvidoso.' },
  { id: 'tinta_glow', name: 'Tinta Fluorescente', cost: 20, d: 'Spray que brilha no escuro.' },
  { id: 'glow_stick', name: 'Bastão Luminoso', cost: 10, d: 'Ilumina 4 m por 10 horas. Uso único.' },
  { id: 'grapple', name: 'Arma de Gancho', cost: 100, d: 'Com uma Ação dispara um gancho até 30 m em cobertura grossa; a corda (10 HP) anula a penalidade de escalar. Não serve como arma.' },
  { id: 'algemas', name: 'Algemas', cost: 50, d: 'Quebradas facilmente com BODY acima de 10.' },
  { id: 'rastreador', name: 'Rastreador (Homing Tracer)', cost: 500, d: 'Segue um marcador ligado a até 1 milha. Marcador extra 50eb.' },
  { id: 'cama', name: 'Cama Inflável e Saco de Dormir', cost: 20, d: 'Dobra até um pacote pequeno.' },
  { id: 'kibble', name: 'Pacote de Kibble', cost: 10, d: 'Ração em flocos equivalente a uma refeição.' },
  { id: 'frame_beta', name: 'Linear Frame β (Beta)', cost: 5000, d: 'Exoesqueleto: BODY vira 14 enquanto plugado (não muda HP nem Death Save). Exige 2 instalações de Plugs de Interface.', body: 14 },
  { id: 'frame_sigma', name: 'Linear Frame ∑ (Sigma)', cost: 1000, d: 'Exoesqueleto: BODY vira 12 enquanto plugado (não muda HP nem Death Save). Exige 1 instalação de Plugs de Interface.', body: 12 },
  { id: 'gazuas', name: 'Kit de Arrombamento', cost: 20, d: 'Ferramentas para fechaduras mecânicas.' },
  { id: 'medscanner', name: 'Medscanner', cost: 1000, d: '+2 em Primeiros Socorros e Paramédico. Não acumula consigo mesmo.', bonus: { primeiros_socorros: 2, paramedico: 2 } },
  { id: 'medtech_bag', name: 'Maleta Médica', cost: 100, d: 'Kit completo de primeiros socorros e cirurgia de campo.' },
  { id: 'chip', name: 'Chip de Memória', cost: 10, d: 'Armazena informação.' },
  { id: 'mre', name: 'MRE', cost: 10, d: 'Refeição autoaquecida.' },
  { id: 'carepak', name: 'Kit de Higiene (CarePak)', cost: 20, d: 'Escova, lenços, pente.' },
  { id: 'amplificador', name: 'Amplificador de Bolso', cost: 50, d: 'Som até 100 m por 6 horas, dois instrumentos.' },
  { id: 'detector_radar', name: 'Detector de Radar', cost: 500, d: 'Apita se houver radar ativo a até 100 m.' },
  { id: 'radio', name: 'Comunicador de Rádio', cost: 100, d: 'Ponto auricular com alcance de 1 milha.' },
  { id: 'scanner_radio', name: 'Scanner de Rádio / Tocador de Música', cost: 50, d: 'Música do Data Pool ou de um chip; varre rádios a até 1 milha.' },
  { id: 'sinalizador', name: 'Sinalizador de Estrada', cost: 10, d: 'Ilumina 100 m por 1 hora. Uso único.' },
  { id: 'corda', name: 'Corda (60 m)', cost: 20, d: 'Aguenta até 360 kg.' },
  { id: 'scrambler', name: 'Codificador / Decodificador', cost: 500, d: 'Embaralha suas comunicações; inclui o decodificador.' },
  { id: 'smart_glasses', name: 'Óculos Inteligentes', cost: 500, d: 'Dois slots de opções de Cyberolho (contam como par).', slots: 2 },
  { id: 'tech_bag', name: 'Bolsa de Ferramentas (Tech Bag)', cost: 500, d: 'Ferramentas e peças para eletrônica e máquinas.' },
  { id: 'techscanner', name: 'Techscanner', cost: 1000, d: '+2 em Tecnologia Básica, Cybertecnologia, Veículos (terra, mar, ar), Eletrônica/Segurança e Tecnologia de Armas. Não acumula.', bonus: { tec_basica: 2, cybertec: 2, tec_terrestres: 2, tec_maritimos: 2, tec_aeronaves: 2, eletronica: 2, tec_armas: 2 } },
  { id: 'techtool', name: 'Ferramenta Multiuso (Techtool)', cost: 100, d: 'Ferramenta para eletrônica e máquinas.' },
  { id: 'barraca', name: 'Barraca e Equipamento de Camping', cost: 50, d: 'Barraca individual, panela autoaquecida e talher.' },
  { id: 'frasco_biotoxina', name: 'Frasco de Biotoxina', cost: 500, d: 'Com uma Ação, unta uma Arma Branca Leve por 30 min: quem for atingido testa Resistir Tortura/Drogas DV 15 ou sofre 3d6 direto no HP (no lugar do dano).' },
  { id: 'frasco_veneno', name: 'Frasco de Veneno', cost: 100, d: 'Com uma Ação, unta uma Arma Branca Leve por 30 min: Resistir Tortura/Drogas DV 13 ou 2d6 direto no HP (no lugar do dano).' },
  { id: 'camera', name: 'Câmera de Vídeo', cost: 100, d: 'Grava até 12 horas de vídeo e áudio.' },
  { id: 'oculos_virtualidade', name: 'Óculos de Virtualidade', cost: 100, d: 'Projeta o ciberespaço sobre a visão. Recomendado para Netrunners.' },
];

// ------------------------------------------------------------ moda (estilo × peça)
export const FASHION_PIECES = ['Calças', 'Blusa', 'Jaqueta', 'Calçado', 'Joias', 'Espelhados', 'Óculos', 'Lentes de Contato', 'Chapéu'];
export const FASHION = [
  ['Bag Lady Chic', 'sem-teto, esfarrapado', [20, 10, 20, 20, 20, 20, 10, 10, 10]],
  ['Gang Colors', 'perigoso, violento, rebelde', [50, 20, 50, 20, 50, 20, 20, 10, 10]],
  ['Generic Chic', 'padrão, colorido, modular', [50, 20, 50, 20, 50, 20, 20, 10, 10]],
  ['Bohemian', 'folk, retrô, livre', [50, 20, 50, 50, 100, 50, 50, 10, 10]],
  ['Leisurewear', 'conforto, agilidade, atletismo', [100, 20, 100, 50, 100, 50, 50, 20, 50]],
  ['Nomad Leathers', 'faroeste, rústico, tribal', [100, 20, 100, 100, 100, 50, 50, 20, 100]],
  ['Asia Pop', 'vibrante, fantasia, jovem', [100, 20, 100, 100, 100, 100, 100, 100, 100]],
  ['Urban Flash', 'chamativo, tecnológico, urbano', [100, 20, 100, 100, 100, 100, 100, 100, 100]],
  ['Businesswear', 'liderança, presença, autoridade', [500, 50, 500, 500, 5000, 500, 500, 100, 500]],
  ['High Fashion', 'exclusivo, grife, alta-costura', [1000, 500, 1000, 5000, 50000, 1000, 1000, 1000, 5000]],
];

// ------------------------------------------------------------ drogas de rua
export const DRUGS = [
  { id: 'black_lace', name: 'Black Lace', cost: 50, dur: '24 horas', dv: 17, d: 'Perde 2d6 de Humanidade ao tomar (devolvida se escapar do efeito secundário). Ignora as penalidades de Seriamente Ferido.', sec: 'A perda de Humanidade fica. Vicia: enquanto viciado e fora do efeito, −2 REF.', fx: { ignoreSW: true, humLoss: '2d6' }, addict: { ref: -2 } },
  { id: 'blue_glass', name: 'Blue Glass', cost: 20, dur: '4 horas', dv: 15, d: 'Alucinações: o Mestre avisa quando você "apaga" e perde a Ação do turno.', sec: 'Vicia: o Mestre avisa quando você apaga; no efeito, fica imune a apagar.' },
  { id: 'boost', name: 'Boost', cost: 50, dur: '24 horas', dv: 17, d: '+2 INT (pode passar de 8).', sec: 'Vicia: enquanto viciado, −2 INT.', fx: { int: 2 }, addict: { int: -2 } },
  { id: 'smash', name: 'Smash', cost: 10, dur: '4 horas', dv: 15, d: 'Euforia: +2 em Dança, Contorcionismo, Conversação, Percepção Humana, Persuasão e Atuação.', sec: 'Vicia: −2 nessas mesmas habilidades enquanto viciado.', fx: { skills: { danca: 2, contorcionismo: 2, conversacao: 2, percepcao_humana: 2, persuasao: 2, atuacao: 2 } }, addict: { skills: { danca: -2, contorcionismo: -2, conversacao: -2, percepcao_humana: -2, persuasao: -2, atuacao: -2 } } },
  { id: 'synthcoke', name: 'Synthcoke', cost: 20, dur: '4 horas', dv: 15, d: '+1 REF (pode passar de 8), com paranoia.', sec: 'Vicia: −2 REF fora do efeito.', fx: { ref: 1 }, addict: { ref: -2 } },
];
// ================================================================ CYBERWARE
/** Categorias: slots de opção da base (fundação) e onde ficam as opções. */
export const CYBER_CATS = {
  fashion: ['Fashionware', 7, null], neural: ['Neuralware', 5, 'Link Neural'], eye: ['Cyberóptica', 3, 'Cyberolho'], audio: ['Cyberaudio', 3, 'Conjunto Cyberaudio'],
  internal: ['Cyberware Interno', 7, null], external: ['Cyberware Externo', 7, null], arm: ['Cyberbraço', 4, 'Cyberbraço'], leg: ['Cyberperna', 3, 'Cyberperna'], borg: ['Borgware', 0, null],
};
/** install: Shopping | Clínica | Hospital | N/A. hl: [média fixa, dados]. foundation: é a base da categoria. slots: espaços que ocupa. paired: exige par. req: o que exige. */
const C = (id, name, cat, install, cost, hl, dice, d, o = {}) => ({ id, name, cat, install, cost, hl, hlDice: dice, d, slots: 1, ...o });
export const CYBERWARE = [
  // Fashionware
  C('biomonitor', 'Biomonitor', 'fashion', 'Shopping', 100, 0, '', 'Leitura subdérmica de pulso, temperatura, respiração; liga ao Agente.'),
  C('chemskin', 'Chemskin', 'fashion', 'Shopping', 100, 0, '', 'Pigmentos na pele. Com Techhair: +2 em Cuidados Pessoais (uma vez).', { combo: 'techhair', bonus: { cuidados_pessoais: 2 } }),
  C('emp_threading', 'Fios EMP', 'fashion', 'Shopping', 10, 0, '', 'Linhas prateadas decorativas; dizem proteger de EMP (não protegem).'),
  C('light_tattoo', 'Tatuagem de Luz', 'fashion', 'Shopping', 100, 0, '', 'Tatuagens luminosas. Com 3 ou mais instalações: +2 em Guarda-roupa & Estilo (uma vez).', { stack3: { estilo: 2 } }),
  C('shift_tacts', 'Shift Tacts', 'fashion', 'Shopping', 100, 0, '', 'Lentes implantadas que mudam de cor.'),
  C('skinwatch', 'Skinwatch', 'fashion', 'Shopping', 100, 0, '', 'Relógio LED visível sob a pele.'),
  C('techhair', 'Techhair', 'fashion', 'Shopping', 100, 0, '', 'Cabelo artificial luminoso. Com Chemskin: +2 em Cuidados Pessoais (uma vez).', { combo: 'chemskin' }),
  // Neuralware
  C('neural_link', 'Link Neural', 'neural', 'Clínica', 500, 7, '2d6', 'Sistema nervoso artificial. Exigido pelo Neuralware e pela Pegada Subdérmica. 5 slots de opção.', { foundation: true, slots: 0 }),
  C('bd_recorder', 'Gravador de Braindance', 'neural', 'Clínica', 500, 7, '2d6', 'Grava braindance num chip ou Agente.', { req: 'neural_link' }),
  C('chipware_socket', 'Soquete de Chipware', 'neural', 'Clínica', 500, 7, '2d6', 'Soquete na nuca para um chip. Trocar o chip é uma Ação; a primeira instalação de cada chip custa Humanidade. Pode instalar vários.', { req: 'neural_link' }),
  C('interface_plugs', 'Plugs de Interface', 'neural', 'Clínica', 500, 7, '2d6', 'Plugs para conectar Smartguns, Cyberdecks, máquinas e veículos.', { req: 'neural_link', plugs: true }),
  C('kerenzikov', 'Kerenzikov', 'neural', 'Clínica', 500, 14, '4d6', 'Speedware sempre ativo: +2 na Iniciativa. Só um Speedware por vez.', { req: 'neural_link', speedware: true, init: 2 }),
  C('sandevistan', 'Sandevistan', 'neural', 'Clínica', 500, 7, '2d6', 'Speedware: ativar é uma Ação; +3 na Iniciativa por um minuto, depois 1 hora de recarga.', { req: 'neural_link', speedware: true, initActive: 3 }),
  C('chip_analisador', 'Analisador Químico (chip)', 'neural', 'N/A', 500, 3, '1d6', 'Chipware: identifica substâncias com uma Ação.', { req: 'chipware_socket', slots: 0, chip: true }),
  C('chip_memoria', 'Chip de Memória', 'neural', 'N/A', 10, 0, '', 'Chipware: armazenamento de dados.', { req: 'chipware_socket', slots: 0, chip: true }),
  C('olfactory', 'Olfato Ampliado', 'neural', 'N/A', 100, 7, '2d6', 'Chipware: Rastrear pode usar o olfato.', { req: 'chipware_socket', slots: 0, chip: true }),
  C('pain_editor', 'Editor de Dor', 'neural', 'N/A', 1000, 14, '4d6', 'Chipware: ignora as penalidades de Seriamente Ferido.', { req: 'chipware_socket', slots: 0, chip: true, ignoreSW: true }),
  C('skill_chip', 'Chip de Habilidade', 'neural', 'N/A', 500, 7, '2d6', 'Chipware: a habilidade conta como nível 3 (se a sua for menor). Habilidades (x2) custam 1000eb.', { req: 'chipware_socket', slots: 0, chip: true, skillChip: 3 }),
  C('tactile', 'Tato Ampliado', 'neural', 'N/A', 100, 7, '2d6', 'Chipware: com a mão numa superfície, detecta movimento a até 20 m.', { req: 'chipware_socket', slots: 0, chip: true }),
  // Cyberóptica
  C('cybereye', 'Cyberolho', 'eye', 'Clínica', 100, 7, '2d6', 'Olho artificial com 3 slots de opção. Opções pareadas exigem os dois olhos.', { foundation: true, slots: 0 }),
  C('anti_dazzle', 'Anti-Ofuscamento', 'eye', 'Shopping', 100, 2, '1d6/2', 'Imune a cegueira por flashes. Pareado.', { req: 'cybereye', paired: true }),
  C('chyron', 'Chyron', 'eye', 'Shopping', 100, 2, '1d6/2', 'Subtela no campo de visão (mensagens, vídeo).', { req: 'cybereye' }),
  C('color_shift', 'Mudança de Cor', 'eye', 'Shopping', 100, 2, '1d6/2', 'Muda a cor do olho com uma Ação.', { req: 'cybereye' }),
  C('eye_dartgun', 'Arma de Dardos (olho)', 'eye', 'Clínica', 500, 2, '1d6/2', 'Arma de Dardos exótica de um tiro oculta no olho. Ocupa 3 slots.', { req: 'cybereye', slots: 3, weapon: 'dartgun1' }),
  C('image_enhance', 'Aprimoramento de Imagem', 'eye', 'Shopping', 500, 3, '1d6', '+2 em Percepção, Leitura Labial e Ocultar/Revelar com a visão. Pareado.', { req: 'cybereye', paired: true, bonus: { percepcao: 2, leitura_labial: 2, ocultar: 2 } }),
  C('lowlight', 'Luz Baixa / Infravermelho / UV', 'eye', 'Shopping', 500, 3, '1d6', 'Zera penalidades de escuridão, fumaça e névoa. Pareado; 2 slots por olho.', { req: 'cybereye', paired: true, slots: 2 }),
  C('microoptics', 'MicroÓptica', 'eye', 'Clínica', 100, 2, '1d6/2', 'Microscópio de até 400×.', { req: 'cybereye' }),
  C('microvideo', 'MicroVídeo', 'eye', 'Clínica', 500, 2, '1d6/2', 'Câmera no olho; ocupa 2 slots.', { req: 'cybereye', slots: 2 }),
  C('rad_detector', 'Detector de Radiação', 'eye', 'Clínica', 1000, 3, '1d6', 'Mostra radiação a até 100 m como brilho azul.', { req: 'cybereye' }),
  C('targeting_scope', 'Luneta de Mira', 'eye', 'Clínica', 500, 3, '1d6', '+1 em Disparo Concentrado (tiro mirado). Exigida pela Munição Inteligente.', { req: 'cybereye', aimed: 1 }),
  C('teleoptics', 'TeleÓptica', 'eye', 'Clínica', 500, 3, '1d6', 'Vê detalhes até 800 m; +1 em tiro único ou mirado a 51 m ou mais. Não acumula com Luneta Telescópica.', { req: 'cybereye', longShot: 1 }),
  C('virtuality', 'Virtualidade', 'eye', 'Shopping', 100, 2, '1d6/2', 'Projeta o ciberespaço na visão (substitui os Óculos de Virtualidade). Pareado.', { req: 'cybereye', paired: true }),
  // Cyberaudio
  C('cyberaudio', 'Conjunto Cyberaudio', 'audio', 'Clínica', 500, 7, '2d6', 'Instalado no crânio, 3 slots de opção. Só um por pessoa.', { foundation: true, slots: 0 }),
  C('amp_hearing', 'Audição Ampliada', 'audio', 'Shopping', 100, 3, '1d6', '+2 em Percepção com a audição.', { req: 'cyberaudio', bonus: { percepcao: 2 } }),
  C('audio_rec', 'Gravador de Áudio (implante)', 'audio', 'Clínica', 100, 2, '1d6/2', 'Grava áudio num chip ou Agente.', { req: 'cyberaudio' }),
  C('bug_det', 'Detector de Escutas (implante)', 'audio', 'Shopping', 100, 2, '1d6/2', 'Apita a até 2 m de escutas.', { req: 'cyberaudio' }),
  C('homing', 'Rastreador (implante)', 'audio', 'Clínica', 100, 2, '1d6/2', 'Segue um marcador a até 1 milha.', { req: 'cyberaudio' }),
  C('internal_agent', 'Agente Interno', 'audio', 'Shopping', 100, 3, '1d6', 'Agente completo por comando de voz.', { req: 'cyberaudio', bonus: { pesquisa: 2, estilo: 2 } }),
  C('level_damper', 'Amortecedor de Nível', 'audio', 'Shopping', 100, 2, '1d6/2', 'Imune a surdez e flashbang.', { req: 'cyberaudio' }),
  C('radio_comm', 'Comunicador de Rádio (implante)', 'audio', 'Shopping', 100, 2, '1d6/2', 'Rádio com alcance de 1 milha.', { req: 'cyberaudio' }),
  C('radio_scanner', 'Scanner de Rádio / Música (implante)', 'audio', 'Clínica', 50, 2, '1d6/2', 'Varre rádios a até 1 milha com uma Ação.', { req: 'cyberaudio' }),
  C('radar_det', 'Detector de Radar (implante)', 'audio', 'Clínica', 500, 2, '1d6/2', 'Apita com radar ativo a até 100 m.', { req: 'cyberaudio' }),
  C('scrambler_i', 'Codificador / Decodificador (implante)', 'audio', 'Shopping', 100, 2, '1d6/2', 'Embaralha as suas comunicações.', { req: 'cyberaudio' }),
  C('voice_stress', 'Analisador de Estresse Vocal', 'audio', 'Shopping', 100, 3, '1d6', '+2 em Percepção Humana e Interrogatório; detector de mentiras por um minuto com uma Ação.', { req: 'cyberaudio', bonus: { percepcao_humana: 2, interrogatorio: 2 } }),
  // Interno
  C('audiovox', 'AudioVox', 'internal', 'Clínica', 500, 3, '1d6', '+2 em Atuação e +2 em Tocar Instrumento cantando.', { bonus: { atuacao: 2, instrumento: 2 } }),
  C('contraceptivo', 'Implante Contraceptivo', 'internal', 'Shopping', 10, 0, '', 'Evita gravidez.'),
  C('antibodies', 'Anticorpos Aprimorados', 'internal', 'Shopping', 500, 2, '1d6/2', 'Depois de estabilizado, cura 2 × BODY por dia de descanso.', { healX2: true }),
  C('cybersnake', 'Cybersnake', 'internal', 'Hospital', 1000, 14, '4d6', 'Tentáculo na garganta: Arma Branca Muito Pesada (4d6, CDT 1), oculta sem teste.', { weapon: 'cybersnake' }),
  C('gills', 'Guelras', 'internal', 'Hospital', 1000, 7, '2d6', 'Respira debaixo da água.'),
  C('muscle_lace', 'Músculo Enxertado e Ossos Reforçados', 'internal', 'Hospital', 1000, 14, '4d6', '+2 BODY (muda HP e Death Save); não passa de 10.', { body: 2, bodyCap: 10 }),
  C('air_supply', 'Suprimento de Ar Independente', 'internal', 'Hospital', 1000, 2, '1d6/2', '30 minutos de ar; recarrega em 1 hora ou trocar o tanque (50eb) é uma Ação.'),
  C('midnight_lady', 'Implante Sexual Midnight Lady', 'internal', 'Clínica', 100, 7, '2d6', 'Seja Vênus, seja o fogo.'),
  C('mr_studd', 'Implante Sexual Mr. Studd', 'internal', 'Clínica', 100, 7, '2d6', 'Toda noite, a noite toda.'),
  C('nasal', 'Filtros Nasais', 'internal', 'Clínica', 100, 2, '1d6/2', 'Imune a gases tóxicos e fumaça inalada.'),
  C('radar_sonar', 'Implante Radar/Sonar', 'internal', 'Clínica', 1000, 7, '2d6', 'Varre 50 m (inclusive debaixo da água) e o Mestre avisa de objetos novos em movimento.'),
  C('toxin_binders', 'Ligantes de Toxinas', 'internal', 'Clínica', 100, 2, '1d6/2', '+2 em Resistir Tortura/Drogas.', { bonus: { resistir_tortura: 2 } }),
  C('vampyres', 'Vampyres', 'internal', 'Clínica', 500, 14, '4d6', 'Presas: Arma Branca Leve de excelente qualidade (1d6, CDT 2), oculta; guarda um frasco de veneno ou biotoxina.', { weapon: 'vampyres' }),
  // Externo
  C('hidden_holster', 'Coldre Oculto', 'external', 'Clínica', 500, 7, '2d6', 'Guarda uma arma ocultável no corpo; sacar não é Ação.'),
  C('skin_weave', 'Trama Dérmica (Skin Weave)', 'external', 'Hospital', 500, 7, '2d6', 'SP 7 na cabeça e no corpo; recupera 1 SP por dia de cura natural.', { sp: 7 }),
  C('subdermal_armor', 'Armadura Subdérmica', 'external', 'Hospital', 1000, 14, '4d6', 'SP 11 na cabeça e no corpo; recupera 1 SP por dia de cura natural.', { sp: 11 }),
  C('subdermal_pocket', 'Bolso Subdérmico', 'external', 'Clínica', 100, 3, '1d6', 'Bolso de 5 × 10 cm com zíper de Realskinn; oculta sem teste.'),
  // Cybermembros
  C('cyberarm', 'Cyberbraço', 'arm', 'Hospital', 500, 7, '2d6', 'Braço artificial com 4 slots e uma Mão Padrão (sem Humanidade). Briga causa no mínimo 2d6.', { foundation: true, slots: 0, cyberarm: true }),
  C('standard_hand', 'Mão Padrão', 'arm', 'Clínica', 100, 2, '1d6/2', 'Mão comum; não ocupa slot.', { slots: 0 }),
  C('big_knucks', 'Big Knucks', 'arm', 'Clínica', 100, 3, '1d6', 'Juntas blindadas: Arma Branca Média (2d6, CDT 2) oculta sem teste.', { weapon: 'big_knucks' }),
  C('arm_cyberdeck', 'Cyberdeck no Braço', 'arm', 'Clínica', 500, 3, '1d6', 'Cyberdeck (fornecido por você) embutido no braço: +1 slot. Ocupa 3 slots.', { slots: 3, deckSlot: 1 }),
  C('grapple_hand', 'Mão Gancho', 'arm', 'Clínica', 100, 3, '1d6', 'Com uma Ação dispara gancho até 30 m em cobertura grossa (corda de 10 HP); anula penalidade de escalar.'),
  C('arm_medscanner', 'Medscanner (braço)', 'arm', 'Clínica', 500, 7, '2d6', '+2 em Primeiros Socorros e Paramédico. Ocupa 2 slots.', { slots: 2, bonus: { primeiros_socorros: 2, paramedico: 2 } }),
  C('popup_gl', 'Lança-Granadas Retrátil', 'arm', 'Clínica', 500, 7, '2d6', 'Lança-granadas de uma mão com 1 granada, oculto; sacar não é Ação. Ocupa 2 slots.', { slots: 2, weapon: 'popup_gl' }),
  C('popup_melee', 'Arma Branca Retrátil', 'arm', 'Clínica', 500, 7, '2d6', 'Arma Branca Leve, Média ou Pesada de uma mão oculta no braço; sacar não é Ação. Ocupa 2 slots.', { slots: 2, weapon: 'popup_melee' }),
  C('popup_shield', 'Escudo Retrátil', 'arm', 'Clínica', 500, 7, '2d6', 'Escudo à prova de balas (10 HP) dobrado no braço; sacar não é Ação. Ocupa 3 slots.', { slots: 3, shield: true }),
  C('popup_ranged', 'Arma de Fogo Retrátil', 'arm', 'Clínica', 500, 7, '2d6', 'Arma à distância de uma mão (fornecida por você) oculta no braço; sacar não é Ação. Ocupa 2 slots.', { slots: 2, weapon: 'popup_ranged' }),
  C('quick_change', 'Engate Rápido', 'arm', 'Clínica', 100, 7, '2d6', 'Instala ou remove o Cyberbraço com uma Ação; reinstalar um braço já usado não custa Humanidade.'),
  C('rippers', 'Rippers', 'arm', 'Clínica', 500, 3, '1d6', 'Unhas de carbono: Arma Branca Média (2d6, CDT 2), oculta. Pode ser instalada num braço de carne.', { weapon: 'rippers', meatOk: true }),
  C('scratchers', 'Scratchers', 'arm', 'Shopping', 100, 2, '1d6/2', 'Unhas cortantes: Arma Branca Leve (1d6, CDT 2), oculta. Pode ser instalada num braço de carne.', { weapon: 'scratchers', meatOk: true }),
  C('shoulder_cam', 'Câmera de Ombro', 'arm', 'Clínica', 500, 7, '2d6', 'Câmera retrátil no ombro que grava independente. Ocupa 2 slots.', { slots: 2 }),
  C('slice_dice', "Slice 'N Dice", 'arm', 'Clínica', 500, 3, '1d6', 'Chicote monofilamento no polegar: Arma Branca Média (2d6, CDT 2), oculta. Pode ir num braço de carne.', { weapon: 'slice_dice', meatOk: true }),
  C('subdermal_grip', 'Pegada Subdérmica', 'arm', 'Clínica', 100, 3, '1d6', 'Placa na palma para usar Smartguns (alternativa aos Plugs). Exige Link Neural e ocupa um slot de Neuralware. Pode ir num braço de carne.', { meatOk: true, plugs: true, req: 'neural_link' }),
  C('arm_techscanner', 'Techscanner (braço)', 'arm', 'Clínica', 500, 7, '2d6', '+2 em Tecnologia Básica, Cybertecnologia, Veículos, Eletrônica/Segurança e Tecnologia de Armas. Ocupa 2 slots.', { slots: 2, bonus: { tec_basica: 2, cybertec: 2, tec_terrestres: 2, tec_maritimos: 2, tec_aeronaves: 2, eletronica: 2, tec_armas: 2 } }),
  C('tool_hand', 'Mão Ferramenta', 'arm', 'Clínica', 100, 3, '1d6', 'Ferramentas nos dedos. Pode ir num braço de carne.', { meatOk: true }),
  C('wolvers', 'Wolvers', 'arm', 'Clínica', 500, 7, '2d6', 'Garras nos nós dos dedos: Arma Branca Pesada (3d6, CDT 2), oculta. Pode ir num braço de carne.', { weapon: 'wolvers', meatOk: true }),
  C('cyberleg', 'Cyberperna', 'leg', 'Hospital', 100, 3, '1d6', 'Perna artificial com 3 slots e Pé Padrão. Opções pareadas exigem as duas pernas. Duas cyberpernas evitam o dano de queda até 30 m.', { foundation: true, slots: 0 }),
  C('standard_foot', 'Pé Padrão', 'leg', 'Clínica', 100, 2, '1d6/2', 'Pé comum; não ocupa slot.', { slots: 0 }),
  C('grip_foot', 'Pé Aderente', 'leg', 'Clínica', 500, 3, '1d6', 'Anula a penalidade de escalar. Pareado.', { paired: true }),
  C('jump_booster', 'Propulsor de Salto', 'leg', 'Clínica', 500, 3, '1d6', 'Anula a penalidade de saltar. Pareado; 2 slots.', { paired: true, slots: 2 }),
  C('skate_foot', 'Pé Patins', 'leg', 'Clínica', 500, 3, '1d6', 'Patins ocultos: +6 m ao Correr. Pareado.', { paired: true, runBonus: 6 }),
  C('talon_foot', 'Pé Garra', 'leg', 'Clínica', 500, 3, '1d6', 'Lâmina no pé: Arma Branca Leve, oculta. Pode ir numa perna de carne.', { weapon: 'talon_foot', meatOk: true }),
  C('web_foot', 'Pé Palmado', 'leg', 'Clínica', 500, 3, '1d6', 'Anula a penalidade de nadar. Pareado.', { paired: true }),
  C('hardened', 'Blindagem Reforçada (cybermembro)', 'arm', 'Clínica', 1000, 3, '1d6', 'O membro e as opções não param por EMP, Microwaver ou programas não Black ICE. Braço ou perna.', { limb: true }),
  C('plastic', 'Cobertura Plástica', 'arm', 'Shopping', 100, 0, '', 'Revestimento colorido; não ocupa slot. Braço ou perna.', { slots: 0, limb: true }),
  C('realskinn', 'Cobertura Realskinn', 'arm', 'Shopping', 500, 0, '', 'Pele artificial; não ocupa slot. Braço ou perna.', { slots: 0, limb: true }),
  C('superchrome', 'Cobertura Superchrome', 'arm', 'Shopping', 1000, 0, '', 'Metálica brilhante: +2 em Guarda-roupa & Estilo (uma vez); não ocupa slot. Braço ou perna.', { slots: 0, limb: true, bonusOnce: { estilo: 2 } }),
  // Borgware
  C('shoulder_mount', 'Suporte de Ombro Artificial', 'borg', 'Hospital', 1000, 14, '4d6', 'Monta 2 Cyberbraços extras abaixo dos primeiros. Só um.', { borg: true }),
  C('frame_sigma_i', 'Linear Frame ∑ (Sigma) Implantado', 'borg', 'Hospital', 1000, 14, '4d6', 'BODY vira 12 (muda HP e Death Save; não passa de 12). Exige BODY 6 e Músculo Enxertado.', { borg: true, bodySet: 12 }),
  C('frame_beta_i', 'Linear Frame β (Beta) Implantado', 'borg', 'Hospital', 5000, 14, '4d6', 'BODY vira 14 (muda HP e Death Save; não passa de 14). Exige BODY 8 e dois Músculos Enxertados.', { borg: true, bodySet: 14 }),
  C('multioptic', 'Suporte MultiÓptico', 'borg', 'Hospital', 1000, 14, '4d6', 'Até 5 Cyberolhos adicionais (comprados à parte). Só um.', { borg: true }),
  C('sensor_array', 'Conjunto de Sensores', 'borg', 'Clínica', 1000, 14, '4d6', '"Orelhas de coelho": até 5 opções de Cyberaudio extras. Exige Conjunto Cyberaudio. Só um.', { borg: true }),
];
/** Armas que vêm de cyberware. */
export const CYBER_WEAPONS = {
  cybersnake: { name: 'Cybersnake', kind: 'melee', skill: 'armas_brancas', dmg: '4d6', rof: 1, hands: 0, conceal: true, fx: 'blade' },
  vampyres: { name: 'Vampyres', kind: 'melee', skill: 'armas_brancas', dmg: '1d6', rof: 2, quality: 'excelente', conceal: true, fx: 'blade' },
  big_knucks: { name: 'Big Knucks', kind: 'melee', skill: 'armas_brancas', dmg: '2d6', rof: 2, conceal: true, fx: 'fist' },
  rippers: { name: 'Rippers', kind: 'melee', skill: 'armas_brancas', dmg: '2d6', rof: 2, conceal: true, fx: 'blade' },
  scratchers: { name: 'Scratchers', kind: 'melee', skill: 'armas_brancas', dmg: '1d6', rof: 2, conceal: true, fx: 'blade' },
  slice_dice: { name: "Slice 'N Dice", kind: 'melee', skill: 'armas_brancas', dmg: '2d6', rof: 2, conceal: true, fx: 'blade' },
  wolvers: { name: 'Wolvers', kind: 'melee', skill: 'armas_brancas', dmg: '3d6', rof: 2, conceal: true, fx: 'blade' },
  talon_foot: { name: 'Pé Garra', kind: 'melee', skill: 'armas_brancas', dmg: '1d6', rof: 2, conceal: true, fx: 'blade' },
  popup_gl: { name: 'Lança-Granadas Retrátil', kind: 'ranged', range: 'granadas', skill: 'armas_pesadas', dmg: '6d6', mag: 1, rof: 1, explosive: true, conceal: true, fx: 'grenade' },
  dartgun1: { name: 'Arma de Dardos (olho)', kind: 'ranged', range: 'pistola', skill: 'armas_mao', dmg: '0', mag: 1, rof: 1, conceal: true, fx: 'shot' },
};
/** Farmacêuticos do Medtech (Tecnologia Médica DV 13 para sintetizar). */
export const PHARMA = [
  { id: 'antibiotico', name: 'Antibiótico', d: 'Quem já iniciou a cura natural cura +2 HP por dia durante uma semana. Um por vez.' },
  { id: 'rapidetox', name: 'Rapidetox', d: 'Purga imediatamente drogas, venenos e intoxicantes.' },
  { id: 'speedheal', name: 'Speedheal', d: 'Fora do estado Mortalmente Ferido, cura na hora BODY + WILL em HP. Um por dia.', heal: 'body+will' },
  { id: 'stim', name: 'Stim', d: 'Ignora as penalidades de Seriamente Ferido por uma hora. Um por dia.', fx: { ignoreSW: true } },
  { id: 'surge', name: 'Surge', d: 'Funciona sem dormir por 24 horas. Um por semana.' },
];

// ------------------------------------------------------------ hardware de cyberdeck (1 slot, salvo indicação)
export const HARDWARE = [
  { id: 'backup', name: 'Backup Drive', cost: 100, slots: 2, d: 'Salva programas não Black ICE (Atacante, Defensor, Booster) que seriam destruídos; reinstala com uma Ação Carnal.' },
  { id: 'dna_lock', name: 'Trava de DNA', cost: 100, slots: 2, d: 'O deck travado só abre com a chave biométrica ou Eletrônica/Segurança DV 17.' },
  { id: 'hardened', name: 'Circuito Reforçado', cost: 100, slots: 1, d: 'O deck não é desativado nem destruído por EMP ou por efeitos de programas não Black ICE.' },
  { id: 'insulated', name: 'Fiação Isolada', cost: 100, slots: 1, d: 'O deck não pega fogo nem incendeia suas roupas por efeitos de programa.', noFire: true },
  { id: 'krash_barrier', name: 'Barreira KRASH', cost: 100, slots: 2, d: 'Imune a efeitos que forçam desconexão (segura ou insegura).', noForcedOut: true },
  { id: 'range_up', name: 'Ampliação de Alcance', cost: 100, slots: 1, d: 'Conecta a pontos de acesso a até 8 m.' },
];

// ------------------------------------------------------------ comprar uma arquitetura NET
export const ARCH_BUY = {
  floors: [[3, 6, 2, true, 1000], [7, 12, 3, false, 5000], [13, 18, null, false, 10000]], // [mín, máx, nós de controle máx., portátil, custo por andar]
  features: { 6: 500, 8: 1000, 10: 5000, 12: 10000 }, // DV de Senha/Nó/Arquivo → custo
  multi: 'Até 3 Black ICE no mesmo andar; com 2, o custo de ambos dobra; com 3, triplica. No máximo 1 Demônio por andar e 1 por 6 andares.',
  demons: { imp: 1000, efreet: 5000, balron: 10000 },
};
/** Defesas ligadas a Nós de Controle (DV para neutralizar com Eletrônica/Segurança → preço). */
export const DEFENSE_DV_COST = { 9: 500, 13: 1000, 17: 5000, 21: 10000 };
export const DEFENSES = [
  // ativas (robôs)
  { id: 'enxame', name: 'Nuvem de Enxame de Drones', type: 'Ativa', move: 8, hp: 15, dv: 17, d: 'Drones minúsculos com nanofios: uma entidade com Arma Branca Muito Pesada.' },
  { id: 'drone_terrestre', name: 'Drone Terrestre', type: 'Ativa', move: 4, hp: 30, dv: 21, d: 'Dois de: Pistola Muito Pesada com 8 balas AP, SMG com 30 balas, câmera.' },
  { id: 'drone_aereo_g', name: 'Drone Aéreo Grande', type: 'Ativa', move: 6, hp: 20, dv: 21, d: 'Dois de: Arma de Dardos com 8 flechas venenosas, Pistola Muito Pesada com 8 balas AP, câmera.' },
  { id: 'drone_aereo_m', name: 'Mini Drone Aéreo', type: 'Ativa', move: 6, hp: 15, dv: 17, d: 'Um de: Arma de Dardos com 8 flechas venenosas, Pistola Muito Pesada com 8 balas AP, câmera.' },
  { id: 'drone_aranha', name: 'Drone Aranha', type: 'Ativa', move: 4, hp: 40, dv: 21, d: 'Dois de: lança-granadas com 2 granadas de gás, Arma Branca Muito Pesada, SMG Pesada com 40 balas, câmera.' },
  // posicionadas
  { id: 'blood_swarm', name: 'Enxame Sanguíneo Automático', type: 'Posicionada', dv: 21, d: 'Névoa de nanitas: Resistir Tortura/Drogas DV 15 ou 3d6 direto no HP (sem ablação). Ataca todos no local.' },
  { id: 'auto_melee', name: 'Arma Branca Automática', type: 'Posicionada', combat: 14, hp: 25, dv: 17, d: 'Arma Branca Muito Pesada (cortador de água, monofilamento) que ataca até todos saírem ou o crachá aparecer.' },
  { id: 'torreta', name: 'Torreta Automática', type: 'Posicionada', combat: 14, hp: 25, dv: 17, d: 'Um de: Rifle de Assalto (25 balas), Lança-Chamas (4 cartuchos), Arma de Dardos (8 venenosas), Pistola Muito Pesada (8 AP), SMG Pesada (40).' },
  // ambientais
  { id: 'cameras', name: 'Câmeras de Observação', type: 'Ambiental', hp: 5, spot: 17, dv: 9, d: 'Veem em luz baixa, infravermelho e UV; reportam a um Demônio ou à segurança.' },
  { id: 'tanglefoot', name: 'Piso Emaranhador', type: 'Ambiental', hp: 20, spot: 17, dv: 13, d: 'Nanofios prendem as pernas: MOVE −1d6 até destruir o carpete ou sair.' },
  { id: 'piso_eletrico', name: 'Piso Elétrico', type: 'Ambiental', hp: 20, spot: 17, dv: 13, d: '6d6 de dano no corpo (armadura reduz, sem ablação) e de novo no fim de cada turno sobre ele.' },
  { id: 'laser_grid', name: 'Grade Laser', type: 'Ambiental', spot: 17, dv: 17, d: 'Tocar um laser = ataque de Arma Branca Muito Pesada no corpo. Atravessar com Contorcionismo DV 17.' },
  { id: 'alcapao', name: 'Alçapão', type: 'Ambiental', spot: 17, dv: 13, d: 'Atletismo DV 15 para não cair; o fundo pode ter 6d6 de lanças ou nanofios.' },
  { id: 'goop', name: 'Gosma', type: 'Ambiental', hp: 10, spot: 17, dv: 13, d: 'Gosma nos pés: MOVE −2d6 até destruir ou sair da área.' },
  { id: 'socadores', name: 'Socadores de Teto/Parede', type: 'Ambiental', hp: 20, spot: 17, dv: 13, d: 'Barras de aço: 6d6 de dano no corpo (armadura reduz).' },
  { id: 'piso_liso', name: 'Piso Escorregadio', type: 'Ambiental', hp: 10, spot: 17, dv: 13, d: 'Ação de Movimento na área exige Atletismo DV 15 ou cai.' },
  { id: 'painel_atordoante', name: 'Painéis Atordoantes', type: 'Ambiental', hp: 5, spot: 17, dv: 13, d: 'Resistir Tortura/Drogas DV 15 ou Olho e Ouvido Danificados por 1 minuto (sem dano bônus). Área de 10 × 10 m.' },
  { id: 'elevador_gas', name: 'Elevador com Gás do Sono', type: 'Ambiental', hp: 60, spot: 17, dv: 17, d: 'Lacra o espaço e entra no topo da iniciativa: Resistir Tortura/Drogas DV 13 ou inconsciente.' },
];

// ------------------------------------------------------------ serviços, estilo de vida e moradia
export const SERVICES = [
  ['Escultura Corporal (padrão)', 500], ['Escultura Corporal (exótica)', 1000], ['Braindance', 20], ['Bebida, bar ruim', 10], ['Bebida, bar bom', 10], ['Bebida, bar excelente', 20], ['Bebida, bar executivo', 50],
  ['Instalação de cyberware encontrado (Shopping)', 100], ['Instalação de cyberware encontrado (Clínica)', 500], ['Instalação de cyberware encontrado (Hospital)', 1000],
  ['Tratamento hospitalar (DV 10)', 50], ['Tratamento hospitalar (DV 13)', 100], ['Tratamento hospitalar (DV 15)', 500], ['Tratamento hospitalar (DV 17+)', 1000],
  ['Hotel, por noite', 100], ['Hotel de luxo, por noite', 500], ['Braindance interativo', 50], ['Show ou evento esportivo', 100], ['Cinema', 20],
  ['Serviço profissional bom, por hora', 100], ['Serviço profissional excelente, por hora', 500], ['Serviço profissional de nível mundial, por trabalho', 5000],
  ['Refeição fast food', 10], ['Refeição boa', 20], ['Refeição excelente', 50], ['Refeição de nível mundial', 500], ['Táxi', 20],
  ['Terapia (perda de Humanidade padrão)', 500], ['Terapia (perda extrema)', 1000], ['Terapia (vício)', 1000], ['Trauma Team Prata, por mês', 500], ['Trauma Team Executivo, por mês', 1000], ['Videogame', 50],
];
export const LIFESTYLES = [
  ['Kibble', 100, 'Comida horrível; um filme ou braindance por mês.'],
  ['Prepak Genérico', 300, 'Comida melhor; todo fim de semana um bar bom ou restaurante bom.'],
  ['Prepak Bom', 600, 'Quase comida de verdade; bares e restaurantes excelentes; um show por mês.'],
  ['Comida Fresca', 1500, 'Comida de verdade; bar executivo; um restaurante de nível mundial por mês.'],
];
export const HOUSING = [
  ['Morar na rua', null, null, 'Resistência DV 15 por noite ou fatigado (−2 em tudo no dia seguinte).'],
  ['Morar na rua num veículo', null, null, 'Precisa de vidros fechados; Resistência DV 15 ou fatigado.'],
  ['Hotel Cubo', 500, null, 'Um cubículo com tranca; dividir é dormir mal.'],
  ['Contêiner de Carga', 1000, 15000, 'Espaço para as coisas, cama, mesa, eletricidade.'],
  ['Apartamento Studio', 1500, 25000, 'Banheiro próprio e uma vaga protegida.'],
  ['Apartamento de Dois Quartos', 2500, 35000, 'Cozinha completa, lavanderia, duas vagas.'],
  ['Conapt Corporativo', 'Corp', null, 'Dado por uma corporação (Exec). Vigiado.'],
  ['Conapt de Luxo', 7500, 85000, 'Dois andares, varanda, três vagas.'],
  ['Cobertura de Luxo', 15000, 500000, 'O topo do luxo na Zona Corporativa.'],
  ['Casa Corporativa em Beaverville', 'Corp', 200000, 'Na Zona Executiva.'],
  ['Mansão Corporativa em Beaverville', 'Corp', 500000, 'Na Zona Executiva.'],
];

// ================================================================ VEÍCULOS (p. 189-192)
/** type: land | sea | air. sdp: Pontos de Dano Estrutural. move: MOVE em combate. skill: habilidade de condução. */
export const VEHICLES = [
  { id: 'moto', name: 'Motocicleta Estradeira', type: 'land', moto: true, sdp: 35, seats: 2, move: 20, mph: '100 mph / 161 km/h', cost: 20000, skill: 'dirigir' },
  { id: 'superbike', name: 'Superbike', type: 'land', moto: true, sdp: 35, seats: 2, move: 60, mph: '300 mph / 483 km/h', cost: 100000, skill: 'dirigir' },
  { id: 'compacto', name: 'Groundcar Compacto', type: 'land', car: true, sdp: 50, seats: 4, move: 20, mph: '100 mph / 161 km/h', cost: 30000, skill: 'dirigir' },
  { id: 'alto_desempenho', name: 'Groundcar de Alto Desempenho', type: 'land', car: true, sdp: 50, seats: 4, move: 40, mph: '200 mph / 322 km/h', cost: 50000, skill: 'dirigir' },
  { id: 'super_groundcar', name: 'Super Groundcar', type: 'land', car: true, sdp: 50, seats: 2, move: 60, mph: '300 mph / 483 km/h', cost: 100000, skill: 'dirigir' },
  { id: 'jetski', name: 'Jetski', type: 'sea', jetski: true, sdp: 35, seats: 2, move: 20, mph: '60 mph / 97 km/h', cost: 20000, skill: 'pilotar_maritimo' },
  { id: 'lancha', name: 'Lancha', type: 'sea', sdp: 50, seats: 4, move: 20, mph: '60 mph / 97 km/h', cost: 30000, skill: 'pilotar_maritimo' },
  { id: 'cabin_cruiser', name: 'Lancha com Cabine', type: 'sea', sdp: 60, seats: '2 por cabine', move: 10, mph: '15 mph / 24 km/h', cost: 30000, skill: 'pilotar_maritimo', note: 'Custo por cabine abaixo do convés (mínimo 2).' },
  { id: 'iate', name: 'Iate', type: 'sea', sdp: 100, seats: '4 por cabine', move: 10, mph: '15 mph / 24 km/h', cost: 50000, skill: 'pilotar_maritimo', note: 'Custo por cabine (mínimo 4).' },
  { id: 'girocoptero', name: 'Girocóptero', type: 'air', gyro: true, sdp: 35, seats: 2, move: 20, mph: '100 mph / 161 km/h', cost: 20000, skill: 'pilotar_aereo' },
  { id: 'helicoptero', name: 'Helicóptero', type: 'air', sdp: 60, seats: 4, move: 40, mph: '200 mph / 322 km/h', cost: 40000, skill: 'pilotar_aereo' },
  { id: 'av4', name: 'AV-4 Polivalente Aerodyne', type: 'air', sdp: 100, seats: 6, move: 40, mph: '200 mph / 322 km/h', cost: 50000, skill: 'pilotar_aereo' },
  { id: 'av9', name: 'AV-9 Super Aerodyne', type: 'air', sdp: 60, seats: 2, move: 60, mph: '300 mph / 483 km/h', cost: 100000, skill: 'pilotar_aereo' },
  { id: 'aerozep', name: 'Aerozep', type: 'air', sdp: 100, seats: '2 por quarto', move: 20, mph: '100 mph / 161 km/h', cost: 30000, skill: 'pilotar_aereo', note: 'Custo por quarto (mínimo 2).' },
];
/** Manobras (REF + habilidade de condução + 1d10 contra o DV; falhar = perde o controle). */
export const MANEUVERS = [['Desviar', 13], ['Curva Fechada', 13], ['Parada de Emergência', 13], ['Cavalo de Pau', 17], ['Fazer um Salto', 17], ['Aterrissagem (aéreo)', 13], ['Manobra Acrobática (aéreo)', 17]];
export const VEHICLE_RULES = [
  'Entrar num veículo é uma Ação; sair é só movimento. Ligar ou parar é uma Ação (inclui conectar os Plugs de Interface).',
  'Ao ligar: o motorista vai para o topo da iniciativa, o MOVE do veículo vira o dele, e ele não usa mais Ações de Movimento.',
  'Condução básica: se REF + habilidade for maior que 9, não gasta Ação; senão, todo turno é uma Ação com teste DV 10 ou perde o controle.',
  'Sem Plugs de Interface, uma mão fica no volante; tirá-la faz perder o controle no começo do próximo turno.',
  'Veículos não esquivam. Quem está dentro pode esquivar do que miraria nele. O vidro não tem HP nem dá cobertura (salvo Vidro Blindado).',
  'Ponto fraco: Disparo Concentrado (−8) que multiplica por 2 o dano que passa o SP. Em movimento, é preciso superar DV 13 também.',
  'Sem PDE o veículo está destruído: não anda nem serve de cobertura.',
  'Bater: o veículo e o alvo sofrem 6d6; todo mundo envolvido sofre uma Lesão Crítica (Traumatismo). Esquivar a pé: DEX + Evasão DV 13.',
  'Perder o controle: o Mestre decide o movimento do turno; se bater em algo, conta como batida.',
];
/** Upgrades do Nômade: [id, nome, rank, onde, texto]. onde: all | nomoto (exceto motos, jetskis, girocópteros) | landsea | land | landcar (terra/mar exceto motos e jetskis) | moto | car | living */
export const VEHICLE_UPGRADES = [
  ['chassis_blindado', 'Chassis Blindado', 5, 'all', 'A blindagem do veículo passa a SP 13 (não inclui o vidro).', { sp: 13 }],
  ['vidro_blindado', 'Vidro Blindado', 1, 'all', 'O vidro vira cobertura: Vidro Blindado Fino (15 HP); comprado de novo, Grosso (30 HP).'],
  ['centro_com', 'Centro de Comunicações', 1, 'all', 'Console com agente e 6 rádios, 6 codificadores, scanner, rastreador com 6 marcadores e gravador.'],
  ['nos', 'NOS', 1, 'all', 'Gaste a Ação para uma Ação de Movimento extra dirigindo. Um tanque por dia; cada compra extra dá outro tanque.', { nos: true }],
  ['lanca_chamas', 'Lança-Chamas Instalado', 1, 'all', 'Lança-chamas fixo (frente, lado ou trás); o motorista dispara com a Ação. Não recarrega em movimento.', { weapon: 'lanca_chamas' }],
  ['metralhadora', 'Metralhadora Instalada', 1, 'all', 'Rifle de Assalto fixo de 30 tiros, com automático, virado para a frente; o motorista dispara com a Ação.', { weapon: 'rifle_assalto' }],
  ['assentos', 'Upgrade de Assento', 1, 'nomoto', '+2 assentos (pode ser carro lateral); assentos ejetores opcionais.', { seats: 2 }],
  ['seguranca', 'Upgrade de Segurança', 5, 'all', 'Travas de DNA (Eletrônica/Segurança DV 17); quem erra a chave leva choque de Bastão Atordoante; camuflagem ativa (Percepção DV 17 parado).'],
  ['contrabando', 'Upgrade de Contrabando', 1, 'nomoto', 'Dois Coldres Ocultos e um compartimento secreto (Ocultar/Revelar DV 17).'],
  ['chassis_pesado', 'Chassis Pesado', 1, 'nomoto', '+20 PDE (sem o vidro); reboca até 10 toneladas.', { sdp: 20 }],
  ['foguetes', 'Lança-Foguetes Instalado', 5, 'nomoto', 'Lança-foguetes fixo com tambor de 3. Exige Chassis Pesado.', { weapon: 'lanca_misseis', req: 'chassis_pesado' }],
  ['arma_pesada', 'Arma Pesada Montada', 5, 'nomoto', 'Suporte giratório para arma de duas mãos operado por um passageiro. Exige Chassis Pesado.', { req: 'chassis_pesado' }],
  ['arma_branca', 'Arma Branca Instalada', 1, 'landsea', 'Arma Branca Muito Pesada fixa; o motorista ataca com a Ação.', { weapon: 'branca_mpesada' }],
  ['hovercraft', 'Upgrade de Hovercraft', 5, 'land', 'Desliza sobre a água na velocidade de uma Lancha com Cabine.'],
  ['motor_av4', 'Motor AV-4', 7, 'land', 'O veículo voa como um AV-4 (Pilotar Veículos Aéreos no ar).'],
  ['implemento', 'Implemento de Combate', 1, 'landcar', 'Batendo de frente, seu veículo não sofre dano e ninguém nele sofre Lesão; com NOS, +2d6 no dano da batida.', { ram: true }],
  ['plug_moto', 'Plug de Integração de Interface Melhorado', 5, 'moto', 'Com REF 8+ e Plugs, pode esquivar com Evasão pela moto e pelo passageiro.'],
  ['tira_pregos', 'Tira de Pregos', 1, 'car', 'Com uma Ação, veículos com pneus atrás testam Dirigir DV 17 ou levam 4d6 no ponto fraco (× 2 o que passa o SP).'],
  ['alojamento', 'Capacidade de Alojamento', 1, 'living', 'Cama, banheiro e cozinha (vira um motorhome); em barcos e Aerozep, uma sala extra.'],
];
/** Oficina da Família: veículos por rank de Moto. */
export const FAMILY_MOTORPOOL = [[1, 4, ['Groundcar Compacto', 'Girocóptero', 'Jetski', 'Motocicleta Estradeira']], [5, 6, ['Helicóptero', 'Groundcar de Alto Desempenho', 'Lancha']], [7, 8, ['AV-4', 'Lancha com Cabine', 'Superbike']], [9, 10, ['Aerozep', 'AV-9', 'Super Groundcar', 'Iate']]];

// ================================================================ REPUTAÇÃO
export const REPUTATION = ['Ninguém sabe de você.', 'Qualquer um que estava lá na época sabe.', 'As histórias chegaram a amigos próximos.', 'Todos os seus colegas e conhecidos sabem.', 'Há histórias por toda a área local.', 'Outros além da sua área local reconhecem seu nome.', 'Outros além da sua área local reconhecem você à vista.', 'Uma ou duas notícias foram escritas sobre suas façanhas.', 'Suas façanhas regularmente fazem as manchetes e screamsheets.', 'Suas façanhas sempre aparecem nos screamsheets e TV.', 'Você é conhecido mundialmente.'];

// ================================================================ SUPLEMENTOS
// Conteúdo de Black Chrome, Danger Gal Dossier, Interface RED etc. (cpr-ext.js) entra nas mesmas listas.
import { EXT_WEAPONS, EXT_ATTACHMENTS, EXT_AMMO, EXT_ARMORS, EXT_CYBER, EXT_CYBER_WEAPONS, EXT_GEAR, EXT_HARDWARE, EXT_DRUGS, EXT_VEHICLES, SOURCES } from './cpr-ext.js';
ATTACHMENTS.push(...EXT_ATTACHMENTS);
AMMO.push(...EXT_AMMO);
ARMORS.push(...EXT_ARMORS);
CYBERWARE.push(...EXT_CYBER);
Object.assign(CYBER_WEAPONS, EXT_CYBER_WEAPONS);
GEAR.push(...EXT_GEAR);
HARDWARE.push(...EXT_HARDWARE);
DRUGS.push(...EXT_DRUGS);
VEHICLES.push(...EXT_VEHICLES);
export { EXT_WEAPONS, SOURCES };

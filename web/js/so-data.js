// Shadow Ops — dados do Guia de Playtest 0.1.0.1 (atributos, perícias, equipamento, técnicas, agentes prontos).

export const PDF_GUIDE = '/docs/shadowops-guia.pdf';
export const PDF_SHEET = '/docs/shadowops-ficha.pdf';
/** Metros por quadrado no mapa 2D. Mover 6 m = 4 quadrados; correr 12 m = 8. */
export const M_PER_CELL = 1.5;

/** Deslocamento em quadrados: 6 m (4); Lesão ou sobrecarga fixam 3 m (2); Preso não se desloca. */
export function soMoveCells(actor, token) {
  const cs = token?.conds || [];
  if (cs.includes('PRE') || cs.includes('INC')) return 0;
  const d = actor?.data || {};
  const load = [...(d.items || []), ...(d.weapons || [])].reduce((s, x) => s + (+x.esp || 0), 0);
  const over = actor?.kind === 'agent' && load > 6 + (+d.attrs?.for || 0);
  return d.lesao || over || cs.includes('LES') || cs.includes('SOB') ? 2 : 4;
}
export const isSOKind = (k) => k === 'agent' || k === 'fig';

export const ATTRS = [
  ['for', 'FOR', 'Potência'], ['des', 'DES', 'Coordenação'], ['vig', 'VIG', 'Resistência'],
  ['int', 'INT', 'Análise'], ['per', 'PER', 'Atenção'], ['car', 'CAR', 'Expressão'],
];
export const ATTR_NAME = Object.fromEntries(ATTRS.map(([k, n]) => [k, n]));

/** [chave, nome, atributo padrão, aplicação, grupo] */
export const SKILLS = [
  ['pontaria', 'Pontaria', 'des', 'Disparos.', 'campo'],
  ['combate', 'Combate Próximo', 'for', 'Golpes e manobras.', 'campo'],
  ['furtividade', 'Furtividade', 'des', 'Passagem e ocultação.', 'campo'],
  ['atletismo', 'Atletismo', 'for', 'Arranque, salto e escalada. DES para equilíbrio/áreas; VIG para esforço longo.', 'campo'],
  ['pilotagem', 'Pilotagem', 'des', 'Condução sob risco. INT planeja a rota, DES executa.', 'campo'],
  ['hacking', 'Hacking', 'int', 'Acesso digital. Superar proteção digital exige nível 1.', 'campo'],
  ['tecnologia', 'Tecnologia', 'int', 'Dispositivos e reparos. DES só na execução fina de procedimento conhecido.', 'campo'],
  ['demolicoes', 'Demolições', 'int', 'Cargas de objetivo. Preparar/desativar carga exige nível 1.', 'campo'],
  ['medicina', 'Medicina', 'int', 'Socorro e tratamento. Tratamento de 15 min exige nível 1.', 'campo'],
  ['investigacao', 'Investigação', 'int', 'Cruzar provas e versões.', 'intel'],
  ['observacao', 'Observação', 'per', 'Vigiar e perceber.', 'intel'],
  ['sobrevivencia', 'Sobrevivência', 'vig', 'Exposição e abrigo. INT pode prevenir desgaste com meios.', 'intel'],
  ['rastreamento', 'Rastreamento', 'per', 'Seguir vestígios.', 'intel'],
  ['persuasao', 'Persuasão', 'car', 'Acordos voluntários.', 'intel'],
  ['enganacao', 'Enganação', 'car', 'Coberturas e blefes.', 'intel'],
  ['intimidacao', 'Intimidação', 'car', 'Ameaças críveis. FOR só com demonstração física imediata.', 'intel'],
  ['lideranca', 'Liderança', 'car', 'Coordenação e apoio.', 'intel'],
  ['contatos', 'Contatos', 'car', 'Mobilizar redes.', 'intel'],
];
export const SKILL = Object.fromEntries(SKILLS.map(([k, n, a, d, g]) => [k, { k, n, a, d, g }]));

export const DFS = [[8, 'Simples sob pressão'], [10, 'Profissional comum'], [12, 'Obstáculo relevante'], [15, 'Oposição especializada / condição ruim'], [18, 'Feito excepcional ainda possível']];
export const RISKS = [['controlado', 'Controlado', 'custo menor ou oportunidade perdida'], ['arriscado', 'Arriscado', 'exposição, perda ou ameaça concreta'], ['desesperado', 'Desesperado', 'dano, captura ou concessão grave']];

/** Resultado pela margem (total − DF). */
export function outcome(margin) {
  if (margin >= 4) return { k: 'exc', n: 'EXCEPCIONAL', d: 'Atinge o objetivo e ganha um benefício proporcional.' };
  if (margin >= 0) return { k: 'ple', n: 'PLENO', d: 'Atinge o objetivo declarado.' };
  if (margin >= -3) return { k: 'cus', n: 'COM CUSTO', d: 'Pode atingir o objetivo se aceitar a condição oferecida.' };
  return { k: 'fal', n: 'FALHA DIRETA', d: 'Objetivo não alcançado; aplique o risco anunciado.' };
}

/** Condições no token: [código, nome, efeito]. */
export const SO_CONDS = [
  ['PRE', 'Preso', 'Sem deslocamento; desvantagem em ataques que exigem movimento amplo. Não pode reagir.'],
  ['CAI', 'Caído', 'Levantar custa uma ação. Ataques próximos contra ele têm vantagem; tiros acima de 10 m, desvantagem.'],
  ['ATD', 'Atordoado', 'Perde uma ação no próximo turno.'],
  ['SUP', 'Suprimido', 'Exposto à supressão: desvantagem ao atacar ou testar travessia até o início do próximo turno de quem suprimiu.'],
  ['MIR', 'Mirando', 'Uma fonte de vantagem no próximo disparo até o fim do turno seguinte. Perde se mover mais de 1 m.'],
  ['COR', 'Correu', 'Correr dá desvantagem aos seus ataques até o próximo turno.'],
  ['CBP', 'Cobertura parcial', '+2 de Defesa.'],
  ['CBF', 'Cobertura forte', '+4 de Defesa.'],
  ['OCU', 'Oculto', 'Fora da visão; iniciativa não revela ocultos.'],
  ['DES', 'Desatento', 'Não percebe a ameaça: o primeiro ataque tem vantagem e ele não pode reagir.'],
  ['INC', 'Inconsciente', '0 PV ou neutralizado.'],
  ['SOB', 'Sobrecarregado', 'Movimento 3 m, corrida 6 m; desvantagem em Furtividade e Atletismo.'],
  ['LES', 'Lesão', 'Movimento 3 m; desvantagem em Atletismo extenuante.'],
  ['RUP', 'Ruptura', 'Tensão 6: gaste a primeira ação do próximo turno para buscar proteção, recompor-se ou pedir ajuda.'],
];

// --------------------------------------------------------------- equipamento
/** Armas: dano, alcance normal em metros (0 = corpo a corpo), carga (munição), espaços, custo em Fundos. */
export const WEAPONS = [
  { id: 'pistola', name: 'Pistola', dmg: '1d6+2', range: 20, ammo: 12, esp: 1, f: 1, kind: 'disparo' },
  { id: 'smg', name: 'Submetralhadora', dmg: '1d6+3', range: 40, ammo: 30, esp: 2, f: 2, kind: 'disparo', auto: true },
  { id: 'fuzil', name: 'Fuzil', dmg: '2d6+2', range: 100, ammo: 30, esp: 2, f: 2, kind: 'disparo', auto: true },
  { id: 'precisao', name: 'Arma de precisão', dmg: '2d6+3', range: 250, ammo: 5, esp: 3, f: 3, kind: 'disparo' },
  { id: 'escopeta', name: 'Escopeta', dmg: '2d6+3', range: 15, ammo: 6, esp: 2, f: 2, kind: 'disparo' },
  { id: 'faca', name: 'Faca / bastão', dmg: '1d6+½FOR', range: 0, ammo: 0, esp: 1, f: 1, kind: 'corpo' },
  { id: 'pesada', name: 'Arma branca pesada', dmg: '2d6+½FOR', range: 0, ammo: 0, esp: 2, f: 2, kind: 'corpo' },
  { id: 'desarmado', name: 'Golpe desarmado', dmg: '1d6+½FOR-2', range: 0, ammo: 0, esp: 0, f: 0, kind: 'corpo' },
  { id: 'granada', name: 'Granada de jogo', dmg: '3d6', range: 10, ammo: 1, esp: 1, f: 1, kind: 'arremesso', area: 3, note: 'Raio 3 m. Arremesse com DES + Atletismo DF 12; em falha cai 3 m fora do ponto. No raio, cada um testa DES + Atletismo DF 12: com 12+, metade do dano (para cima). Subtraia RD depois (mínimo 0).' },
];

export const ITEMS = [
  { id: 'colete-leve', name: 'Colete leve', esp: 2, f: 1, rd: 2, desc: 'RD 2.' },
  { id: 'colete-pesado', name: 'Colete pesado', esp: 3, f: 2, rd: 3, heavy: true, desc: 'RD 3. Desvantagem em Furtividade e travessias atléticas extenuantes.' },
  { id: 'kit-medico', name: 'Kit médico', esp: 1, f: 1, charges: 3, desc: 'Três cargas; repor as três custa 1F.' },
  { id: 'kit-ferramentas', name: 'Kit profissional: ferramentas técnicas', esp: 1, f: 1, desc: 'Fornece os meios apropriados (Tecnologia).' },
  { id: 'kit-intrusao', name: 'Kit profissional: terminal de intrusão', esp: 1, f: 1, desc: 'Fornece os meios apropriados (Hacking).' },
  { id: 'kit-acesso', name: 'Kit profissional: acesso físico', esp: 1, f: 1, desc: 'Fornece os meios apropriados (fechaduras, acessos).' },
  { id: 'kit-documentos', name: 'Kit profissional: documentos', esp: 1, f: 1, desc: 'Fornece os meios apropriados (Enganação, cobertura).' },
  { id: 'kit-escalada', name: 'Kit profissional: escalada', esp: 1, f: 1, desc: 'Fornece os meios apropriados (Atletismo).' },
  { id: 'drone', name: 'Drone', esp: 2, f: 2, charges: 1, desc: 'Reconhecimento por uma cena antes de recarga.' },
  { id: 'bloqueador', name: 'Bloqueador', esp: 2, f: 2, charges: 1, desc: 'Corta canais comuns no ambiente por uma cena, inclusive aliados.' },
  { id: 'fumaca', name: 'Fumaça de jogo', esp: 1, f: 1, charges: 2, desc: 'Dois usos. Bloqueia visão comum em área de 3 m por duas rodadas, sem cobertura física.' },
  { id: 'capacete', name: 'Capacete', esp: 1, f: 1, charges: 1, desc: 'Evita Atordoado por impacto na cabeça uma vez por operação, sem RD extra.' },
  { id: 'amarras', name: 'Amarras', esp: 1, f: 1, desc: 'Mantêm contenção de quem se rendeu ou foi dominado.' },
  { id: 'carregadores', name: 'Carregadores de reserva (até 3)', esp: 1, f: 1, charges: 3, desc: 'Até três carregadores ocupam 1 espaço e custam 1F fora do pacote; o da arma não conta.' },
  { id: 'supressor', name: 'Supressor', esp: 0, f: 1, desc: 'Torna o ruído Abafado, ainda audível perto.' },
  { id: 'mira', name: 'Mira adequada', esp: 0, f: 1, desc: 'Dá uma fonte ao Mirar além do alcance normal, sem ampliar o máximo.' },
  { id: 'carga-objetivo', name: 'Carga de objetivo', esp: 2, f: 2, charges: 1, desc: 'Demolições 1; teste geralmente DF 12 ou 15. Resolve uma barreira material apropriada; não é um ataque.' },
  { id: 'veiculo', name: 'Veículo comum', esp: 0, f: 4, desc: 'Custa 4F ou locação 1F por operação. Comum: Defesa 12, 20 PV, RD 2. Reforçado: Defesa 11, 30 PV, RD 3.' },
];

// ------------------------------------------------------------------ técnicas
/** freq: rodada | cena | operacao | ciclo | livre. req: perícia → nível. pre: técnicas exigidas. */
const T = (code, name, skill, freq, desc, extra = {}) => ({ code, name, skill, freq, desc, req: { [skill]: extra.lvl || 3, ...(extra.req || {}) }, pre: extra.pre || [], adv: !!extra.adv, page: extra.page });
export const TECHNIQUES = [
  T('PON-01', 'Cobertura Cruzada', 'pontaria', 'rodada', 'Ajudar o deslocamento de um aliado dá +2 de Defesa contra um ataque percebido, do início do primeiro movimento até o uso ou seu próximo turno. Veja o aliado e ameace o atacante no alcance normal, com arma carregada e pronta. Gasta o uso ao conceder, sem disparar. Não protege veículo nem acumula bônus de técnica.', { page: 8 }),
  T('PON-02', 'Tiro Paciente', 'pontaria', 'rodada', 'No disparo que gasta Mirar, reduza em 2 o bônus de cobertura parcial ou forte do alvo (mínimo 0). Exige alvo exposto e linha de tiro. Não muda Defesa base, reação, alcance, tiro dirigido ou cobertura total.', { page: 8 }),
  T('COM-01', 'Controle Rápido', 'combate', 'livre', 'Gaste duas ações no mesmo turno e teste FOR + Combate Próximo contra Resistência para neutralizar figurante já agarrado, mesmo ciente. Nenhum inimigo pode intervir ao alcance. Usa as margens da neutralização; o agarrão anterior não aceita custo.', { page: 8 }),
  T('COM-02', 'Aparar', 'combate', 'cena', 'Reação contra ataque corpo a corpo percebido dá +4 em vez de +2; exige mãos livres ou arma apropriada e capacidade de reagir. O +2 da técnica não se soma a outra técnica de Defesa.', { page: 8 }),
  T('ATL-01', 'Mobilidade Vertical', 'atletismo', 'livre', 'Com superfície escalável e apoio/kit, escale usando seu deslocamento normal por ação, em vez da metade. Trecho perigoso ainda exige teste. Ao ajudar uma subida, pode ficar em posição segura se viável.', { page: 8 }),
  T('ATL-02', 'Queda Controlada', 'atletismo', 'cena', 'Gaste reação para reduzir em 1d6 o dano de queda que percebeu e pôde amortecer (mínimo 0). Não vale para ataque, área ou queda inconsciente.', { page: 8 }),
  T('FUR-01', 'Passo Medido', 'furtividade', 'cena', 'No sucesso com custo de Furtividade, troque o Alerta oferecido por atraso que perca uma janela ou avance um prazo real. O mestre anuncia a perda. Em grupo, só o líder aplica. Não apaga testemunha, identificação ou ruído independente.', { page: 8 }),
  T('FUR-02', 'Exfiltração Limpa', 'furtividade', 'rodada', 'Após sua neutralização discreta concluída (inclusive Controle Rápido), mova até 3 m na mesma ação, limitado ao deslocamento normal. Só sem Alerta ou resposta imediata, com rota acessível. Não leva, oculta ou ataca outro alvo.', { req: { combate: 1 }, page: 8 }),
  T('OBS-01', 'Leitura de Ambiente', 'observacao', 'cena', 'Após 1 min sem ameaça imediata, avalie sem teste a rota visível menos exposta e a ameaça perceptível que pode fechá-la. Não revela o que não pode observar.', { page: 8 }),
  T('OBS-02', 'Contravigilância', 'observacao', 'operacao', 'Uma fonte de vantagem para verificar se o seguem. No pleno/excepcional, obtenha um comportamento que permita confirmar a vigilância; não revela identidade ou filiação.', { page: 8 }),
  T('RAS-01', 'Caçador Paciente', 'rastreamento', 'livre', 'Numa trilha confirmada, a primeira interrupção moderada não dá desvantagem por si só se restarem sinais. Sem vestígio, mude de método.', { page: 8 }),
  T('RAS-02', 'Rotas Prováveis', 'rastreamento', 'operacao', 'Após falhar em Rastreamento, obtenha duas rotas plausíveis e um sinal que as distingue. A busca ainda custa tempo e pode envolver outro obstáculo.', { page: 8 }),
  T('TEC-01', 'Kit Versátil', 'tecnologia', 'operacao', 'Após 10 min, consuma item/componente apropriado de pelo menos 1 espaço e monte, sem teste, uma ferramenta pequena para função comum viável. Confirme a função antes. Sem vantagem automática, componentes ausentes ou formação grátis.', { page: 9 }),
  T('TEC-02', 'Contramedidas', 'tecnologia', 'livre', 'Uma fonte de vantagem para procurar vigilância eletrônica com acesso físico. No excepcional, além de localizar, descubra se há modo de interrompê-la sem aviso imediato.', { page: 9 }),
  T('HAC-01', 'Intrusão Discreta', 'hacking', 'operacao', 'Troque 1 segmento de rastreio causado por sucesso com custo pelo dobro do tempo da etapa. Não vale com rastreio cheio ou alteração observada diretamente.', { page: 9 }),
  T('HAC-02', 'Acesso Persistente', 'hacking', 'livre', 'Após pleno/excepcional em uma função, prepare retorno ao mesmo sistema e permissões. Nesta operação, uma desconexão voluntária não exige nova autenticação se o meio persistir. Revogação, isolamento ou corte pela defesa anulam; não zera rastreio.', { page: 9 }),
  T('DEM-01', 'Leitura de Carga', 'demolicoes', 'livre', 'Em exame seguro, interprete indícios externos de carga/isca comum sem teste. Oculta, desconhecida ou sob pressão: teste com uma fonte de vantagem. Identificar não desativa.', { page: 9 }),
  T('DEM-02', 'Área Delimitada', 'demolicoes', 'livre', 'Para carga de objetivo, dedique 15 min adicionais e ganhe uma fonte de vantagem no teste único da barreira. Combine antes quais estruturas adjacentes podem ser preservadas. Não muda custo, dano ou raio da granada.', { page: 9 }),
  T('MED-01', 'Estabilização de Campo', 'medicina', 'operacao', 'Converta falha direta ao estabilizar com kit em estabilização com custo pagando outra carga além da normal. Só paciente vivo e instável. Sem carga adicional, não converte nem gasta o uso. Não apaga Crítico, dano ou fatos independentes.', { page: 9 }),
  T('MED-02', 'Atendimento Organizado', 'medicina', 'livre', 'Fora de ameaça imediata, trate até dois em 15 min com uma carga normal para ambos. Teste e custos adicionais separados. Cada paciente consome sua tentativa de 24 h mesmo se falhar ou recusar custo. Não estabiliza.', { page: 9 }),
  T('SOB-01', 'Autonomia', 'sobrevivencia', 'operacao', 'Antes de exposição nova que possa prevenir com meios reais, faça INT + Sobrevivência pela proteção de até seis, em vez de testes individuais. Pleno/excepcional evita Tensão do trecho; custo pede atraso/consumo; falha aplica o risco.', { page: 9 }),
  T('SOB-02', 'Aguentar Mais Um Trecho', 'sobrevivencia', 'operacao', 'Evite 1 Tensão ao recebê-la exclusivamente por esforço, fadiga ou exposição. Não reduz Tensão já acumulada.', { page: 9 }),
  T('PIL-01', 'Saída Estudada', 'pilotagem', 'operacao', 'Se lidera em rota reconhecida, ajuste a Distância inicial em +1 para fuga ou −1 para perseguição. Um ajuste por lado; combine ambos antes de limitar a 1–5. Não reinicia perseguição.', { page: 9 }),
  T('PIL-02', 'Evasiva', 'pilotagem', 'cena', 'Como condutor com espaço para manobra, reaja a ataque percebido: o veículo recebe +4 em vez de +2. Não muda Defesa pessoal ou avanço; não acumula incrementos de técnicas.', { page: 9 }),
  T('PER-01', 'Proposta Viável', 'persuasao', 'operacao', 'Com evidência da necessidade do alvo, pergunte qual concessão viável tornaria o pedido negociável. O limite pode impedir o pedido. Faça a oferta e resolva a negociação normalmente.', { page: 10 }),
  T('PER-02', 'Acordo Duradouro', 'persuasao', 'livre', 'Registre um acordo voluntário pleno/excepcional. Uma vez por ator por arco, ignore a primeira redução de Relação causada apenas por mal-entendido esclarecível pelo acordo. Não cobre mentira ou descumprimento.', { page: 10 }),
  T('ENG-01', 'Segunda Leitura', 'enganacao', 'operacao', 'Após falha direta ao sustentar cobertura, se restar Integridade 2 ou 3 e o interlocutor ouvir, gaste 1 Integridade e outra ação/tempo da conversa para repetir uma vez o mesmo teste. A consequência anterior permanece; não vence exposição conclusiva.', { page: 10 }),
  T('ENG-02', 'Identidade Sustentada', 'enganacao', 'operacao', 'Evite perder 1 Integridade por inconsistência menor e explique como a contorna. Não impede prova material, reconhecimento ou custo voluntário de Segunda Leitura; não restaura cobertura.', { page: 10 }),
  T('INT-01', 'Ameaça Calculada', 'intimidacao', 'livre', 'Use PER em Pressão quando uma vulnerabilidade verificada sustenta a ameaça. A perda de Relação e os limites do alvo permanecem.', { page: 10 }),
  T('INT-02', 'Rendimento', 'intimidacao', 'cena', 'Intimidação tática pode atingir dois figurantes próximos que percebam a mesma ameaça crível e tenham motivo comum para recuar. Um teste contra a maior Resistência; antagonistas ou protegidos resolvem separado.', { page: 10 }),
  T('LID-01', 'Voz de Apoio', 'lideranca', 'livre', 'Ao reduzir Tensão com Apoiar, retire 2 em vez de 1. Mantém teste, contato, aceitação e uma recuperação por aliado/operação. Não apaga Marcas.', { page: 10 }),
  T('LID-02', 'Coordenação', 'lideranca', 'operacao', 'Uma ação Ajudar fornece vantagem a até dois aliados com tarefas coordenadas na mesma cena. Ambos recebem instruções antes; você compartilha consequências.', { page: 10 }),
  T('CON-01', 'Favor Antigo', 'contatos', 'operacao', 'Peça ajuda pequena de contato conhecido dentro de seus meios. Gera obrigação pessoal com retorno anunciado; não compra equipamento, recruta, nem cria Dívida ou Compromisso automaticamente.', { page: 10 }),
  T('CON-02', 'Rede Ampliada', 'contatos', 'livre', 'A célula pode manter quinto ativo enquanto um integrante da rede conhece a técnica. Não acumula; custos e limites permanecem. Sem nenhum titular, há um ciclo para reorganizar a rede.', { page: 10 }),
  T('INV-01', 'Cruzamento de Dados', 'investigacao', 'livre', 'Duas fontes independentes sobre o mesmo fato dão uma fonte de vantagem a INT + Investigação para cruzá-las. Excepcional aponta contradição verificável, se houver. Cópia/derivação não conta.', { page: 10 }),
  T('INV-02', 'Pergunta Certa', 'investigacao', 'cena', 'Após uma pista essencial, peça um detalhe verificável que distinga duas interpretações plausíveis. O mestre indica um caminho permitido pelos dados; obter confirmação ainda pode custar acesso, tempo ou testes.', { page: 10 }),
  // avançadas (p. 17)
  T('PON-03', 'Tiro de Contenção', 'pontaria', 'rodada', 'Tiro dirigido que consome Mirar, mantém +4 à Defesa e dano normal. Declare desarme até 3 m em ponto plausível ou movimento 3 m/corrida 6 m até o fim do segundo turno seguinte do alvo. Não acumula duração.', { adv: true, lvl: 4, req: { observacao: 1 }, pre: ['PON-02'], page: 17 }),
  T('PON-04', 'Supressão Coordenada', 'pontaria', 'rodada', 'Ao Suprimir, proteja um aliado com Cobertura Cruzada contra atacante dentro da área e em linha de tiro. Gasta o mesmo uso da rodada; não dá Ajudar nem imunidade à área. As 5 munições pagas sustentam a proteção.', { adv: true, lvl: 4, req: { lideranca: 1 }, pre: ['PON-01'], page: 17 }),
  T('FUR-03', 'Passagem Coordenada', 'furtividade', 'livre', 'Líder fora de confronto ignora a falta de treino de um acompanhante consciente com Furtividade 0 a até 3 m que possa seguir instruções. Dobre o tempo; outros motivos da desvantagem seguem. Passo Medido exige atraso adicional real.', { adv: true, lvl: 4, req: { lideranca: 1 }, pre: ['FUR-01'], page: 17 }),
  T('FUR-04', 'Extração Assistida', 'furtividade', 'livre', 'Até 6 m, limitado pelo menor deslocamento, com dois conscientes ao alcance, mãos livres, sem Preso/Sobrecarregado e rota comum. Uma ação cada: um reserva, outro inicia; só move ao comprometer ambas. Não acumula Exfiltração nem para Crítico.', { adv: true, lvl: 4, req: { atletismo: 1 }, pre: ['FUR-02'], page: 17 }),
  T('MED-03', 'Recursos de Contingência', 'medicina', 'livre', 'Estabilização sem kit com materiais plausíveis declarados usa DF 12. Mantém duas ações no mesmo turno e consome materiais. Não combina com a conversão de falha de Estabilização de Campo.', { adv: true, lvl: 4, req: { sobrevivencia: 1 }, pre: ['MED-01'], page: 17 }),
  T('MED-04', 'Recuperação Supervisionada', 'medicina', 'livre', 'Uma ação individual para acompanhar até dois aliados com tempo e cuidados. Cada um usa Recuperar-se e reduz +1 Tensão no fim do ciclo. Sem atender a si; máx. +1 por paciente/ciclo. Não apaga Marcas nem encurta lesão.', { adv: true, lvl: 4, req: { lideranca: 1 }, pre: ['MED-02'], page: 17 }),
];
export const TECH = Object.fromEntries(TECHNIQUES.map((t) => [t.code, t]));
export const FREQ = { rodada: '1/rodada', cena: '1/cena', operacao: '1/operação', ciclo: '1/ciclo', livre: 'sem limite' };

// ------------------------------------------------------------ agentes prontos
const sk = (o) => o;
export const PREGENS = [
  {
    name: 'Bruma', role: 'Infiltração', attrs: { for: 2, des: 4, vig: 3, int: 3, per: 4, car: 2 },
    skills: sk({ furtividade: 3, combate: 3, observacao: 2, pontaria: 2, atletismo: 1, rastreamento: 1 }), techs: ['FUR-01'],
    weapons: ['pistola'], items: ['colete-leve', 'kit-escalada', 'carregadores'],
    cover: { profissao: 'Inspetora portuária', referencia: 'Prestadora legítima como referência', ponto: 'Contratos curtos no histórico' }, agenda: 'Localizar uma antiga parceira.',
  },
  {
    name: 'Lastro', role: 'Proteção', attrs: { for: 4, des: 3, vig: 4, int: 2, per: 3, car: 2 },
    skills: sk({ pontaria: 3, combate: 3, atletismo: 2, sobrevivencia: 2, lideranca: 1, medicina: 1 }), techs: ['PON-01'],
    weapons: ['fuzil'], items: ['colete-leve', 'kit-medico', { id: 'carregadores', charges: 1 }],
    cover: { profissao: 'Motorista de empresa de segurança', referencia: 'Antigo supervisor', ponto: 'Foto de Caldria' }, agenda: 'Proteger uma testemunha.',
  },
  {
    name: 'Pulso', role: 'Sistemas e medicina', attrs: { for: 2, des: 3, vig: 3, int: 5, per: 3, car: 2 },
    skills: sk({ medicina: 3, hacking: 3, tecnologia: 2, investigacao: 2, pontaria: 1, observacao: 1 }), techs: ['MED-01'],
    weapons: ['pistola'], items: ['colete-leve', 'kit-medico', 'carregadores'],
    cover: { profissao: 'Consultor técnico', referencia: 'Clínica como referência', ponto: 'Currículo curto' }, agenda: 'Recuperar registros que protegem colegas.',
  },
  {
    name: 'Vértice', role: 'Acesso e negociação', attrs: { for: 2, des: 3, vig: 2, int: 3, per: 3, car: 5 },
    skills: sk({ enganacao: 3, persuasao: 3, contatos: 2, observacao: 1, investigacao: 1, furtividade: 1, lideranca: 1 }), techs: ['ENG-01'],
    weapons: ['pistola'], items: ['colete-leve', 'kit-documentos', 'carregadores'],
    cover: { profissao: 'Representante comercial de Néria', referencia: 'Escritório de exportação', ponto: 'Alguém conhece a titular' }, agenda: 'Descobrir quem vendeu um arquivo.',
  },
];

// ------------------------------------------------------------ referência
export const QUICKREF = [
  ['Tarefa', 'd12 + atributo + perícia; circunstância: no máx. ±1d6 depois de cancelar vantagens e desvantagens.', 3],
  ['Margem', '4+ excepcional · 0 a 3 pleno · −3 a −1 custo aceito · −4 ou menos falha.', 3],
  ['Dificuldade', 'DF 8 simples sob pressão · 10 profissional · 12 obstáculo relevante · 15 oposição especializada · 18 feito excepcional.', 3],
  ['Ajudar', 'Aliado com perícia 1+ dá uma fonte de vantagem e compartilha consequências. Em combate custa uma ação. Só um ajudante numérico.', 3],
  ['Furtividade', 'DES + Furtividade vs. Vigilância (10 distraída · 12 comum · 14 atenta · 16 excepcional). Até 6 no grupo; um líder testa.', 11],
  ['Alerta', '0–1 Rotina · 2–3 Suspeita · 4–5 Busca · 6 Lockdown. Custo +1/+2; falha +2/+3; corpo ou disparos +2; identificação → 6.', 11],
  ['Neutralização', 'Combate Próximo 1+, alvo que não percebe: FOR + Combate Próximo vs. Resistência. Pleno incapacita por uma cena.', 11],
  ['Confronto', 'Iniciativa d12 + PER; 2 ações/turno, 1 reação/rodada. Igualar Defesa acerta; margem 4+ dá +2 de dano ou posição.', 12],
  ['Ações', 'Mover 6 m / correr 12 m · Atacar · Mirar · Usar item/recarregar · Ajudar/apoiar · Reservar.', 12],
  ['Defesa e dano', 'Base 13 + melhor cobertura (+2/+4) + reação (+2) + maior técnica. Dano − RD (acerto causa no mínimo 1).', 12],
  ['Manobras', 'Agarrar/desarmar: FOR + Combate Próximo vs. Resistência. Tiro dirigido: +4 à Defesa. Supressão: 5 munições, área 6×6 m.', 13],
  ['Distância', 'Perseguição começa em 3; 0 alcança, 6 escapa. Vitória move 1; margem 4+ move 2.', 13],
  ['Crítico', '0 PV: inconsciente, Crítico vazio. Marque 1 ao fim de cada turno próprio enquanto instável ou por novo dano. Em 3, consequência definitiva.', 14],
  ['Socorro', 'Kit pronto: 1 ação, 1 carga, INT + Medicina DF 12. Sem kit: 2 ações, materiais, DF 15.', 14],
  ['Tratamento', 'Medicina 1+, 15 min, 1 carga, DF 12. Pleno: 1d6 + Medicina PV; excepcional +2; custo 1d6. 1 tentativa/24 h.', 14],
  ['Tensão', '+1 exposição/ameaça; +2 perda de aliado, incapacitação. 3–5: desvantagem no 1º teste desesperado da cena. 6: Ruptura.', 14],
  ['Rastreio', 'Intrusão: INT + Hacking DF 10/12/15/18. Sob segurança ativa, Rastreio 4: custo +1, falha +2; em 4, corta acesso.', 15],
  ['Cobertura', 'Integridade 3. Inconsistência −1; prova material −2; exposição conclusiva −3. Em 0, queimada.', 15],
  ['Negociar', 'DF favorável 8 · neutra 10 · desconfiada 12 · hostil 15. Relação −2 a +2. Pressão: Relação −1.', 15],
  ['Calor', 'Fim da operação: +1 vestígio, +2 identidade/veículo reconhecido, +3 prova pública; teto 6.', 16],
  ['Preparação', 'PP 0–3 por operação. 1 PP: uma fonte de vantagem · 2 PP: revelar item · 2 PP: Plano B.', 16],
  ['XP', 'Atributo +1: 5 × novo nível · Perícia +1: 3 × novo nível · Técnica: 4 · Retreinar: 2.', 17],
];

/** Capítulos do guia, para abrir o PDF direto na página. */
export const CHAPTERS = [
  [1, 'Índice'], [2, '01 Cenário'], [3, '02 Regras'], [4, '03 Agentes — criação'], [5, 'Atributos e perícias'], [6, 'Equipar e partir'], [7, 'Agentes prontos'],
  [8, '04 Técnicas — campo'], [9, 'Técnicas — apoio'], [10, 'Técnicas — inteligência'], [11, '05 Campo — infiltração'], [12, 'Confrontos'], [13, 'Manobras e perseguições'],
  [14, 'Ferimentos e Tensão'], [15, '06 Inteligência'], [16, '07 Célula — preparação'], [17, 'XP e técnicas avançadas'], [18, '08 Ficha de agente'], [19, 'Referência de mesa'],
];

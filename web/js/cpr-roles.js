// CYBERPUNK RED — Habilidades de Papel completas (Cuidando de Tudo, p. 144-163).
// Rockerboy (Impacto Carismático), Tech (Artífice), Medtech (Medicina), Media (Credibilidade),
// Exec (Trabalho em Equipe), Lawman (Reforços), Fixer (Operador), Nômade (Moto).
// O Solo (Consciência de Combate) e o Netrunner (Interface) ficam em cpr.js e cpr-net.js.
import { S, send, isGM } from './net.js';
import { esc, toast } from './util.js';
import { cask } from './cpr-ui.js';
import { derived, set, say, roll, cprCheck, cprDefaults, weaponFrom, armorFrom } from './cpr.js';
import { SKILL, SKILLS, ROLE, STATS, TECH_SKILLS, VEHICLE_SKILLS, WEAPONS, DVS } from './cpr-data.js';
import { PHARMA, PRICE_CAT, VEHICLES, VEHICLE_UPGRADES, FAMILY_MOTORPOOL, ARMORS } from './cpr-catalog.js';
import { EXEC_STATS, EXEC_TEAM, LOYALTY } from './cpr-npcs.js';

const band = (r, table) => table.find(([lo, hi]) => r >= lo && r <= hi) || table[0];
const fld = (label, inner, cls = '') => `<label class="fld ${cls}"><span>${label}</span>${inner}</label>`;
const numIn = (p, v, cls = 'n') => `<input type="number" data-path="${p}" value="${+v || 0}" class="${cls}">`;
const tableRows = (rows) => `<table class="cprtbl">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>`;

// ===================================================================== dados
const ROCKER = [
  [1, 2, 'Pequenos clubes locais', 'Um pequeno favor: pagar uma bebida ou refeição, dar uma carona.', 'Pedem autógrafos e lembranças; param você na rua para fazer amizade.', 'Você ainda não tem grandes grupos de fãs.'],
  [3, 4, 'Clubes bem conhecidos', 'Um grande favor: ir para a cama com você, falar bem de você.', 'Saem regularmente com você; fornecem bebidas, drogas e favores.', 'Seguidores locais: compram suas gravações e produtos.'],
  [5, 6, 'Clubes grandes e importantes', 'Cometer um crime menor por você: furto, ajudar numa briga.', 'Viram sua "turma" pessoal: andam com você e atendem suas necessidades.', 'Fãs leais por toda a cidade e arredores; fazem grandes favores em troca de atenção.'],
  [7, 8, 'Pequenas salas de concerto, vídeo local', 'Arrisca a vida por você sem questionar.', 'Cometem um crime menor por você.', 'Fãs leais: brigam com fãs rivais, redes de informação, se unem para ajudar.'],
  [9, 9, 'Grandes salas de concerto, vídeo nacional', 'Comete crimes graves por você: roubar algo caro, surrar alguém.', 'Cometem um crime grave por você.', 'Seguidores de culto: revoltas, destruição de propriedade, até matar por você.'],
  [10, 10, 'Grandes estádios, vídeo internacional', 'Se sacrifica por você sem questionar.', 'Arriscam a vida por você: viram sua proteção pessoal.', 'Seguidores no mundo todo: um exército privado movido pelo seu carisma.'],
];
const MEDIA = [
  [1, 2, 'Chefão local, chefe de gangue, liderança do bairro.', 'Bairro próximo.', 2, 'Pequena, incremental: os bandidos se assustam e mudam um pouco.'],
  [3, 4, 'Gangue da cidade, político menor, executivo, pessoa conhecida no bairro.', 'Colaborador conhecido do screamsheet local ou Data Pool.', 3, 'Efeito direto: bandidos locais presos ou tirados do poder.'],
  [5, 6, 'Grande jogador da cidade, político da cidade, celebridade local.', 'Cidade inteira: colunista de screamsheets ou TV locais.', 4, 'Muda a cidade: bandidos de nível alto caem, leis locais podem ser aprovadas.'],
  [7, 8, 'Presidente de corporação local, prefeito, celebridade da cidade.', 'Região: suas matérias saem em várias cidades.', 5, 'Muda a região: corporações locais e governos regionais sentem.'],
  [9, 9, 'Chefe de divisão corporativa, político estadual, celebridade conhecida.', 'Nacional.', 6, 'Muda o país: escândalos nacionais, executivos derrubados.'],
  [10, 10, 'Líder mundial, chefe de Megacorp, celebridade mundial.', 'Mundial.', 7, 'Muda o mundo: até Megacorps podem cair.'],
];
const RUMORS = [['Vago', 7, 13], ['Típico', 9, 15], ['Substancial', 11, 17], ['Detalhado', 13, 21]];
const FIXER = [
  [1, 2, 'Chefão local, chefe de gangue, liderança local.', 'Sempre acha itens Baratos e Quotidianos (peça por peça, mesmo indisponíveis).', 'Compra ou vende 10% acima/abaixo do preço de mercado.', 'Conhece os meandros culturais do bairro, incluindo as gangues.', 20],
  [3, 4, 'Chefe de gangue da cidade, político menor, executivo, pessoa conhecida no bairro.', 'Sempre acha itens Caros.', 'Comprando 5 ou mais do mesmo item, leva mais um de graça.', 'Se dá bem com mais 1 cultura e ganha um idioma dela no nível 4.', 500],
  [5, 6, 'Grande jogador da cidade, político da cidade, celebridade do bairro.', 'Uma vez por mês organiza um Mercado Noturno com outros Fixers: lá acha até itens Super Luxuosos.', 'Negocia o pagamento por pessoa de um trabalho em até 20%.', 'Mais 2 culturas (3 no total), com um idioma de cada no nível 4.', 500],
  [7, 8, 'Presidente de corporação local, prefeito, celebridade local.', 'Sempre acha itens Muito Caros.', 'Num item Luxuoso ou Super Luxuoso, paga metade agora e metade em um mês.', 'Mais 3 culturas (6 no total), com idiomas no nível 4.', 1000],
  [9, 9, 'Chefe de divisão corporativa, político estadual, celebridade conhecida.', 'Sempre acha itens Luxuosos; num Mercado Noturno pode criar um Mercado da Meia-Noite.', 'Compra ou vende 20% acima/abaixo do preço de mercado.', 'Também se mistura com agências corporativas e governamentais.', 5000],
  [10, 10, 'Grande líder mundial, chefe de Megacorp, celebridade mundial.', 'Sempre acha itens Super Luxuosos.', 'Negocia o dobro do pagamento por pessoa num trabalho perigoso.', 'Se mistura com quase qualquer grupo, até sociedades secretas e cultos.', 10000],
];
/** Reforços do Lawman. */
const BACKUP = [
  [1, 2, 8, 7, 20, 4, 'Segurança privada (rent-a-cops): 4 guardas com Pistolas Pesadas e Kevlar, a pé.', 4, 'pistola_pesada', 'kevlar'],
  [3, 4, 10, 7, 25, 5, 'Policiais de ronda: 4 policiais em 2 Groundcars Compactos, com Pistolas Pesadas e Kevlar.', 4, 'pistola_pesada', 'kevlar'],
  [5, 7, 14, 13, 35, 4, 'Xerifes: 2 xerifes com Espingardas e Pistolas Muito Pesadas, Blindagem Pesada.', 2, 'espingarda', 'pesada'],
  [8, 8, 16, 15, 50, 6, 'Marshal da Zona de Recuperação: 1, numa Superbike, com Pistola Muito Pesada, Rifle de Assalto, Lança-granadas e Flak.', 1, 'rifle_assalto', 'flak'],
  [9, 9, 15, 18, 35, 4, 'C-SWAT (Esquadrão Psico): 2 pesados com Rifles de Assalto e Lança-foguetes, Metalgear, chegam num AV-4.', 2, 'rifle_assalto', 'metalgear'],
  [10, 10, 14, 11, 35, 6, 'Federais / Interpol / Netwatch: 2 agentes num AV-4 com Pistolas Muito Pesadas e Rifles de Assalto, Blindagem Leve. Ficam para investigar.', 2, 'rifle_assalto', 'leve'],
];
const EXEC = [
  [1, 'Roupa corporativa: um terno Businesswear completo (jaqueta, calças, calçado e joias).'],
  [2, 'Moradia corporativa: Conapt Corporativo (grátis enquanto empregado).'],
  [3, 'Primeiro membro da equipe.'],
  [4, 'Plano de saúde corporativo / benefícios (o Mestre detalha).'],
  [5, 'Segundo membro da equipe.'],
  [6, 'Trauma Team Prata pago pela corporação.'],
  [7, 'Moradia melhor: Conapt de Luxo corporativo.'],
  [8, 'Trauma Team Executivo pago pela corporação.'],
  [9, 'Terceiro membro da equipe.'],
  [10, 'Moradia de topo: Casa Corporativa em Beaverville.'],
];
const MAKER = [['Barato', 9, '1 hora'], ['Quotidiano', 9, '1 hora'], ['Oneroso', 13, '6 horas'], ['Premium', 17, '1 dia'], ['Caro', 21, '1 semana'], ['Muito Caro', 24, '2 semanas'], ['Luxuoso', 29, '1 mês'], ['Super Luxuoso', 29, '1 mês por 10.000eb']];
const CRYO = ['Cryopump: opera bombas criogênicas (ver Equipamento).', 'Acesso a Tanques Criogênicos de hospitais e clínicas.', 'Possui um Cryotank próprio.', '+2 tanques e a bomba ganha 2 cargas.', '+3 tanques e a bomba ganha 3 cargas.'];

// ===================================================================== HTML
export function roleHTML(a, D) {
  const d = a.data, r = +d.rank || 0, rd = d.roleData || {};
  const role = d.role;
  const headr = `<section><h3>${esc(ROLE[role]?.a || 'HABILIDADE DE PAPEL')} <small>${esc(ROLE[role]?.n || '')} · rank ${r}</small></h3><p class="hint">${esc(ROLE[role]?.d || '')}</p>`;
  switch (role) {
    case 'rockerboy': {
      const [, , venue, one, small, big] = band(r, ROCKER);
      return `${headr}${tableRows([['Onde você toca', venue], ['Um fã (DV 8)', one], ['Grupo de até 6 (DV 10)', small], ['Grande grupo (DV 12)', big]])}
        <div class="row wrap"><button data-act="rk" data-dv="8" class="primary">Influenciar um fã (DV 8)</button><button data-act="rk" data-dv="10">Grupo pequeno (DV 10)</button><button data-act="rk" data-dv="12">Grande grupo (DV 12)</button><button data-act="rkfan" title="Fora de combate, transforma não-fãs em fãs (salvo quem desgosta de você)">Conquistar fãs</button></div>
        <p class="hint">Só funciona em fãs. Se o favor estiver além do rank, falha automaticamente. Se falhar, não pode pedir o mesmo favor por uma semana.</p></section>`;
    }
    case 'tech': {
      const t = rd.tech || {}, sum = (+t.field || 0) + (+t.upgrade || 0) + (+t.fab || 0) + (+t.inv || 0);
      return `${headr}<p class="hint ${sum > 2 * r ? 'badc' : ''}">Cada rank dá 1 ponto em duas especialidades diferentes: ${sum}/${2 * r} pontos.</p>
        <div class="cprgrid">${[['field', 'Especialização de Campo', 'Soma o rank às habilidades de Tecnologia; gambiarra: conserta algo por 10 min × rank com uma Ação.'], ['upgrade', 'Especialização em Melhoria', 'Melhora itens (qualidade, slots, SP, capacidade).'], ['fab', 'Especialização em Fabricação', 'Fabrica itens com materiais de 1/4 do preço.'], ['inv', 'Especialização em Invenção', 'Inventa itens novos ou melhorias inéditas.']].map(([k, n, x]) => `<label class="cprcell" title="${esc(x)}"><span>${n}</span>${numIn(`data.roleData.tech.${k}`, t[k])}</label>`).join('')}</div>
        <table class="cprtbl"><tr><th>Preço</th><th>DV</th><th>Tempo</th></tr>${MAKER.map(([n, dv, tm]) => `<tr><td>${n}</td><td>${dv}</td><td>${tm}</td></tr>`).join('')}</table>
        <div class="row wrap"><select data-tskill>${TECH_SKILLS.map((k) => `<option value="${k}">${SKILL[k].n}</option>`).join('')}</select><select data-tcat>${MAKER.map(([n, dv], i) => `<option value="${i}">${n} (DV ${dv})</option>`).join('')}</select>
          <button data-act="tk" data-sp="upgrade">Melhorar</button><button data-act="tk" data-sp="fab">Fabricar</button><button data-act="tk" data-sp="inv">Inventar</button><button data-act="tk" data-sp="field">Consertar / gambiarra</button></div>
        <p class="hint">Teste: TECH + habilidade de Tecnologia + rank da especialidade + 1d10 contra o DV da categoria de preço. Fabricar custa materiais de 1/4 do preço; inventar, 1/2.</p></section>`;
    }
    case 'medtech': {
      const m = rd.medtech || {}, sum = (+m.surgery || 0) + (m.pharma || []).length + (+m.cryo || 0);
      return `${headr}<p class="hint ${sum > r ? 'badc' : ''}">Cada rank dá 1 ponto: ${sum}/${r} distribuídos.</p>
        <div class="cprgrid"><label class="cprcell" title="+2 na habilidade Cirurgia por ponto (máx. 10)"><span>Cirurgia</span>${numIn('data.roleData.medtech.surgery', m.surgery)}<small>Cirurgia ${D.base('cirurgia')}</small></label>
          <label class="cprcell" title="Máximo 5"><span>Criossistemas</span>${numIn('data.roleData.medtech.cryo', m.cryo)}</label></div>
        <div class="row wrap"><button data-act="mdsurg" class="primary">🔪 Cirurgia (tratar Lesão / instalar cyberware)</button><button data-act="mdtech">Tecnologia Médica</button></div>
        <h4 class="cprh4">FARMACÊUTICOS <small>um por ponto, máx. 5 · sintetizar no catálogo</small></h4>
        <div class="pharma">${PHARMA.map((p) => { const on = (m.pharma || []).includes(p.id), n = +m.doses?.[p.id] || 0; return `<div class="card ${on ? 'on' : 'off'}"><div class="row"><label class="chk"><input type="checkbox" data-act="mdph" data-id="${p.id}" ${on ? 'checked' : ''}><span><b>${esc(p.name)}</b></span></label><small class="grow">${n} dose(s)</small>${on ? `<button data-act="mdsyn" data-id="${p.id}">Sintetizar</button><button data-act="mduse" data-id="${p.id}" ${n ? '' : 'disabled'}>Aplicar</button>` : ''}</div><p class="tdesc">${esc(p.d)}</p></div>`; }).join('')}</div>
        <h4 class="cprh4">CRIOSSISTEMAS</h4><ol class="cryo">${CRYO.map((x, i) => `<li class="${i < (+m.cryo || 0) ? 'on' : ''}">${x}</li>`).join('')}</ol></section>`;
    }
    case 'media': {
      const [, , access, aud, bel, imp] = band(r, MEDIA);
      return `${headr}${tableRows([['Acesso / fontes', access], ['Audiência', aud], ['Veracidade', `${bel} em 10 de o público acreditar`], ['Impacto', imp]])}
        <table class="cprtbl"><tr><th>Rumor</th><th>Passivo</th><th>Ativo</th></tr>${RUMORS.map(([n, p, ac]) => `<tr><td>${n}</td><td>DV ${p}</td><td>DV ${ac}</td></tr>`).join('')}</table>
        <div class="row wrap"><button data-act="mdrum" title="O Mestre rola duas vezes por semana em segredo">Rumores passivos (Credibilidade + 1d10)</button><select data-rum>${RUMORS.map(([n, , ac], i) => `<option value="${i}">${n} (DV ${ac})</option>`).join('')}</select><button data-act="mdact">Buscar rumor (Pesquisa/Conversação/Interrogatório)</button></div>
        <div class="row wrap"><label class="chk"><input type="checkbox" data-ev1><span>Uma prova verificável (+1)</span></label><label class="chk"><input type="checkbox" data-ev2><span>Mais de 4 provas concretas (+1)</span></label><button data-act="mdpub" class="primary">📰 Publicar matéria (1d10 ≤ ${bel})</button></div>
        <p class="hint">A Sorte nunca vale num teste de Credibilidade. Não dá para publicar de novo o mesmo assunto sem informação nova.</p></section>`;
    }
    case 'exec': {
      const team = rd.exec?.team || [];
      const slots = [3, 5, 9].filter((x) => r >= x).length;
      return `${headr}${tableRows(EXEC.map(([k, v]) => [`Rank ${k}`, `<span class="${r >= k ? 'okc' : 'muted'}">${v}</span>`]))}
        <h4 class="cprh4">EQUIPE <small>${team.length}/${slots} membros</small></h4>
        ${team.map((t, i) => { const m = S.world.actors[t.actor]; return `<div class="card"><div class="row"><b class="grow">${esc(m?.name || t.name)}</b><small>${esc(EXEC_TEAM.find((e) => e.id === t.job)?.name || '')}</small>${fld('LEALDADE', numIn(`data.roleData.exec.team.${i}.loyalty`, t.loyalty), 'nogrow')}<button data-act="exl" data-i="${i}" title="1d6: precisa tirar menos que a Lealdade">Teste de lealdade</button><button data-act="exopen" data-i="${i}">Ficha</button><button class="x" data-act="exdel" data-i="${i}">✕</button></div>
          <div class="row wrap"><select data-loy="${i}"><optgroup label="Ganhar">${LOYALTY.gain.map(([n, v]) => `<option value="${v}">${esc(n)} (+${v})</option>`).join('')}</optgroup><optgroup label="Perder">${LOYALTY.lose.map(([n, v]) => `<option value="${v}">${esc(n)} (${v})</option>`).join('')}</optgroup></select><button data-act="exloy" data-i="${i}">Aplicar</button></div></div>`; }).join('') || '<p class="empty">— sem equipe —</p>'}
        ${team.length < slots || isGM() ? `<div class="row wrap"><select data-job>${EXEC_TEAM.map((e) => `<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select><button data-act="exnew" class="primary">+ Novo membro (rola na tabela)</button></div>` : ''}
        <p class="hint">Lealdade começa em 1d6+1 (máx. 10). Se cair a 0, o membro deixa a equipe (ou trai o Exec).</p></section>`;
    }
    case 'lawman': {
      const b = band(r, BACKUP);
      return `${headr}${tableRows([['Reforço', b[6]], ['Valor de Combate', b[2]], ['SP', b[3]], ['HP', b[4]], ['MOVE e BODY', b[5]]])}
        <div class="row wrap"><button data-act="lwcall" class="primary">📞 Chamar reforços (1d10 ≤ ${r})</button>${isGM() ? `<button data-act="lwspawn">Criar os reforços como NPCs</button>` : ''}</div>
        <p class="hint">Sucesso: chegam em 1d6 rodadas; um 6 nesse dado traz o nível de reforço seguinte. Os reforços usam o Valor de Combate para atacar, esquivar e perceber. Só dentro da jurisdição.</p>
        <table class="cprtbl"><tr><th>Rank</th><th>Reforço</th><th>VC</th><th>SP</th><th>HP</th></tr>${BACKUP.map((x) => `<tr class="${x === b ? 'on' : ''}"><td>${x[0]}${x[1] !== x[0] ? '–' + x[1] : ''}</td><td>${esc(x[6])}</td><td>${x[2]}</td><td>${x[3]}</td><td>${x[4]}</td></tr>`).join('')}</table></section>`;
    }
    case 'fixer': {
      const [, , con, reach, haggle, grease] = band(r, FIXER);
      return `${headr}${tableRows([['Contatos e clientes', con], ['Alcance', reach], ['Pechinchar', haggle], ['Graxa', grease]])}
        <div class="row wrap"><button data-act="fxhag" class="primary">🤝 Pechinchar (COOL + Negociação + ${r})</button><button data-act="fxfind" title="O Fixer encontra o item se a categoria de preço estiver no seu alcance">Procurar item</button></div>
        <p class="hint">Pechinchar: contra COOL + Negociação (+ rank de Operador, se for Fixer) + 1d10 do outro. Um acordo por transação, do seu rank ou menor.</p></section>`;
    }
    case 'nomad': {
      const pool = FAMILY_MOTORPOOL.filter(([lo]) => r >= lo).flatMap(([, , v]) => v);
      const vehs = Object.values(S.world.actors).filter((v) => v.kind === 'cveh' && v.data.owner === a.id);
      return `${headr}<p>Soma o rank de Moto (${r}) a: ${VEHICLE_SKILLS.map((k) => SKILL[k].n).join(', ')} (já aplicado).</p>
        <p class="hint">Cada vez que o rank sobe: um veículo de série da Família (do seu rank ou menor) <b>ou</b> um upgrade num veículo da Família.</p>
        <h4 class="cprh4">OFICINA DA FAMÍLIA <small>disponível no rank ${r}</small></h4>
        <div class="row wrap">${pool.map((n) => `<button data-act="nmveh" data-n="${esc(n)}">+ ${esc(n)}</button>`).join('') || '<span class="hint">—</span>'}</div>
        <h4 class="cprh4">VEÍCULOS DA FAMÍLIA</h4>
        ${vehs.map((v) => `<div class="card"><div class="row"><b class="grow">${esc(v.name)}</b><small>PDE ${v.data.sdp?.cur}/${v.data.sdp?.max} · SP ${v.data.sp} · ${(v.data.upgrades || []).length} upgrade(s)</small><button data-act="nmopen" data-id="${v.id}">Ficha</button></div></div>`).join('') || '<p class="empty">— nenhum —</p>'}
        <h4 class="cprh4">UPGRADES</h4><table class="cprtbl"><tr><th>Rank</th><th>Upgrade</th><th>Efeito</th></tr>${VEHICLE_UPGRADES.map(([, n, rk, , tx]) => `<tr class="${rk <= r ? '' : 'muted'}"><td>${rk}</td><td>${esc(n)}</td><td>${esc(tx)}</td></tr>`).join('')}</table>
        <p class="hint">Aplique upgrades pela ficha do veículo.</p></section>`;
    }
    case 'netrunner': return `${headr}<p>Interface ${r}: ${D.netActions} Ações NET por turno. Use a aba NET da ficha e a janela da Arquitetura.</p><button data-act="netopen" class="primary">⌬ Abrir a Rede</button></section>`;
    case 'solo': return '';
  }
  return `${headr}<button data-act="roletest">Testar ${esc(ROLE[role]?.a || '')} + 1d10</button></section>`;
}

// ===================================================================== ações
const rk = (a) => +a.data.rank || 0;
const rollRank = (a, label, dv, extra = 0, meta = {}) => roll(a, { label, expr: `1d10+${rk(a) + extra}`, mode: 'cpr', meta: { cpr: { k: 'check', dv, actor: a.id }, ...meta } });

export async function roleAct(w, a, b) {
  const d = a.data, ds = b.dataset, el = w.el;
  const pick = (sel) => el.querySelector(sel);
  switch (ds.act) {
    case 'roletest': return cprCheck(a, { stat: '', skill: '', vs: 'dv', dv: 8, label: ROLE[d.role]?.a, mods: [{ label: `Rank de ${ROLE[d.role]?.a}`, v: rk(a), on: true }] });
    // Rockerboy
    case 'rk': return rollRank(a, `Impacto Carismático (DV ${ds.dv})`, +ds.dv);
    case 'rkfan': {
      const ans = await cask(`<h3>CONQUISTAR FÃS</h3><div class="row"><label class="fld"><span>QUEM</span><select name="dv"><option value="8">Uma pessoa (DV 8)</option><option value="10">Grupo de até 6 (DV 10)</option><option value="12">Grande grupo (DV 12)</option></select></label></div><div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-v="ok">Rolar</button></div>`);
      if (ans) rollRank(a, `Conquistar fãs (DV ${ans.dv})`, +ans.dv);
      return;
    }
    // Tech
    case 'tk': {
      const k = pick('[data-tskill]').value, c = MAKER[+pick('[data-tcat]').value];
      const sp = +d.roleData?.tech?.[ds.sp] || 0;
      const n = { upgrade: 'Melhorar', fab: 'Fabricar', inv: 'Inventar', field: 'Consertar' }[ds.sp];
      return cprCheck(a, { stat: 'tech', skill: k, vs: 'dv', dv: ds.sp === 'field' ? 13 : c[1], label: `${n}: ${c[0]} (${c[2]})`, mods: ds.sp === 'field' ? [] : [{ label: `Especialização (${sp})`, v: sp, on: true }], sub: ds.sp === 'fab' ? 'Materiais: 1/4 do preço do item.' : ds.sp === 'inv' ? 'Materiais: 1/2 do preço; o Mestre aprova o projeto.' : '' });
    }
    // Medtech
    case 'mdph': {
      const list = new Set(d.roleData?.medtech?.pharma || []);
      if (b.checked) list.add(ds.id); else list.delete(ds.id);
      if (list.size > 5) return toast('Máximo de 5 farmacêuticos', 'err');
      return set(a, 'data.roleData.medtech.pharma', [...list]);
    }
    case 'mdsurg': return cprCheck(a, { stat: 'tech', skill: 'cirurgia', vs: 'dv', dv: 15, label: 'Cirurgia', sub: 'Tratar Lesão Crítica: DV do tratamento. Instalar cyberware: Shopping 13, Clínica 15, Hospital 17. Leva tempo fora de combate.' });
    case 'mdtech': return cprCheck(a, { stat: 'tech', skill: 'tec_medica', vs: 'dv', dv: 13, label: 'Tecnologia Médica' });
    case 'mdsyn': { const { openShop } = await import('./cpr-shop.js'); return openShop('pharma', a.id); }
    case 'mduse': {
      const p = PHARMA.find((x) => x.id === ds.id);
      const targets = Object.values(S.world.actors).filter((x) => x.kind === 'edge' || x.kind === 'cnpc');
      const ans = await cask(`<h3>APLICAR // ${esc(p.name)}</h3><p class="hint">${esc(p.d)}</p><div class="row"><label class="fld"><span>EM QUEM</span><select name="t">${targets.map((x) => `<option value="${x.id}" ${x.id === a.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div><div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-v="ok">Aplicar (uma Ação)</button></div>`);
      if (!ans) return;
      const t = S.world.actors[ans.t];
      const doses = { ...(d.roleData.medtech.doses || {}) }; doses[p.id] = Math.max(0, (+doses[p.id] || 0) - 1);
      set(a, 'data.roleData.medtech.doses', doses);
      if (p.id === 'speedheal') {
        if ((+t.data.hp?.cur || 0) < 1) return toast('Não funciona em Mortalmente Ferido', 'err');
        const { heal } = await import('./cpr.js'); const TD = derived(t);
        return heal(t, TD.stat('body') + TD.stat('will'), 'Speedheal');
      }
      if (p.id === 'stim') return set(t, 'data.drugs', [...(t.data.drugs || []).filter((x) => x.id !== 'stim'), { id: 'stim', doses: 0, active: true }]), say(t, 'recebe Stim: ignora Seriamente Ferido por 1 hora.');
      if (p.id === 'rapidetox') return set(t, 'data.drugs', (t.data.drugs || []).map((x) => ({ ...x, active: false }))), say(t, 'recebe Rapidetox: drogas e venenos purgados.');
      return say(t, `recebe ${p.name}: ${p.d}`);
    }
    // Media
    case 'mdrum': return roll(a, { label: 'Rumores passivos (Credibilidade + 1d10)', expr: `1d10+${rk(a)}`, meta: { notes: [`Passivo: Vago 7 · Típico 9 · Substancial 11 · Detalhado 13`] } });
    case 'mdact': { const [n, , dv] = RUMORS[+pick('[data-rum]').value]; return cprCheck(a, { skill: 'pesquisa', vs: 'dv', dv, label: `Buscar rumor ${n.toLowerCase()}`, sub: 'Use Pesquisa Bibliotecária, Conversação ou Interrogatório, conforme a abordagem.' }); }
    case 'mdpub': {
      const bel = band(rk(a), MEDIA)[4] + (pick('[data-ev1]').checked ? 1 : 0) + (pick('[data-ev2]').checked ? 1 : 0);
      return roll(a, { label: `Publicar matéria (acredita com ${bel} ou menos)`, expr: '1d10', meta: { cmedia: { bel } } });
    }
    // Exec
    case 'exnew': return execNew(a, pick('[data-job]').value);
    case 'exl': { const t = d.roleData.exec.team[+ds.i]; return roll(a, { label: `Teste de lealdade (${t.name}: precisa tirar menos que ${t.loyalty})`, expr: '1d6', meta: { cloy: { loy: +t.loyalty } } }); }
    case 'exloy': {
      const i = +ds.i, v = +pick(`[data-loy="${i}"]`).value, t = d.roleData.exec.team[i];
      const nl = Math.max(0, Math.min(10, (+t.loyalty || 0) + v));
      set(a, `data.roleData.exec.team.${i}.loyalty`, nl);
      return say(a, `${t.name}: lealdade ${t.loyalty} → ${nl}${nl <= 0 ? ' — DEIXA A EQUIPE' : ''}.`);
    }
    case 'exopen': { const t = d.roleData.exec.team[+ds.i]; if (S.world.actors[t.actor]) { const { openSheet } = await import('./sheets.js'); openSheet(t.actor); } return; }
    case 'exdel': { const team = [...d.roleData.exec.team]; team.splice(+ds.i, 1); return set(a, 'data.roleData.exec.team', team); }
    // Lawman
    case 'lwcall': return roll(a, { label: `Chamar reforços (1d10 ≤ ${rk(a)})`, expr: '1d10', meta: { cbackup: { rank: rk(a), actor: a.id } } });
    case 'lwspawn': return spawnBackup(band(rk(a), BACKUP));
    // Fixer
    case 'fxhag': { const D = derived(a); const base = D.stat('cool') + D.lvl('negociacao') + D.bonus('negociacao') + rk(a); return roll(a, { label: 'Pechinchar (COOL + Negociação + Operador)', expr: `1d10+${base}`, mode: 'cpr', meta: { cpr: { k: 'check', actor: a.id }, notes: [band(rk(a), FIXER)[4]] } }); }
    case 'fxfind': {
      const max = band(rk(a), FIXER)[6];
      return say(a, `procura um item: alcance até ${PRICE_CAT.filter(([v]) => v <= max).map(([, n]) => n).pop()}${rk(a) >= 5 ? ' (ou qualquer item num Mercado Noturno que ajudou a organizar)' : ''}.`);
    }
    // Nômade
    case 'nmveh': {
      const map = { 'Groundcar Compacto': 'compacto', Girocóptero: 'girocoptero', Jetski: 'jetski', 'Motocicleta Estradeira': 'moto', Helicóptero: 'helicoptero', 'Groundcar de Alto Desempenho': 'alto_desempenho', Lancha: 'lancha', 'AV-4': 'av4', 'Lancha com Cabine': 'cabin_cruiser', Superbike: 'superbike', Aerozep: 'aerozep', 'AV-9': 'av9', 'Super Groundcar': 'super_groundcar', Iate: 'iate' };
      const v = VEHICLES.find((x) => x.id === map[ds.n]);
      if (!v) return;
      const { createVehicle } = await import('./cpr-veh.js');
      createVehicle(v, a, true);
      return say(a, `recebe da Família: ${v.name}.`);
    }
    case 'nmopen': { const { openSheet } = await import('./sheets.js'); return openSheet(ds.id); }
  }
}

/** Novo membro da equipe do Exec: STATs da tabela (1d6), lealdade 1d6+1, habilidades do pacote. */
function execNew(a, job) {
  const e = EXEC_TEAM.find((x) => x.id === job);
  const row = EXEC_STATS[job][Math.floor(Math.random() * 6)];
  const keys = ['int', 'ref', 'dex', 'tech', 'cool', 'will', 'move', 'body', 'emp'];
  const stats = Object.fromEntries(keys.map((k, i) => [k, row[i]])); stats.luck = 0;
  const data = cprDefaults('cnpc');
  data.stats = stats; data.tier = 'tenente'; data.realname = e.name; data.accent = '#19f0ff';
  const nrm = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const ALIAS = { tecveiculosterrestres: 'tec_terrestres', tecveiculosmaritimos: 'tec_maritimos', eletronicaseguranca: 'eletronica', pilotaraereo: 'pilotar_aereo', pilotarmaritimo: 'pilotar_maritimo', tecnologiabasica: 'tec_basica', tecnologiadearmas: 'tec_armas' };
  const byName = (n) => ALIAS[nrm(n)] || SKILLS.find(([, sn]) => nrm(sn) === nrm(n))?.[0] || SKILLS.find(([, sn]) => nrm(sn).startsWith(nrm(n)))?.[0];
  for (const [lv, list] of [[2, e.s2], [4, e.s4], [6, e.s6]]) for (const n of (list || '').split(',')) { if (/interface/i.test(n)) { data.net.iface = lv; continue; } const k = byName(n); if (k) data.skills[k] = lv; }
  data.hp = { cur: 10 + 5 * Math.ceil((stats.body + stats.will) / 2), max: 10 + 5 * Math.ceil((stats.body + stats.will) / 2) };
  data.armor = { head: armorFrom(ARMORS.find((x) => x.id === 'leve')), body: armorFrom(ARMORS.find((x) => x.id === 'leve')) };
  data.weapons = [weaponFrom(WEAPONS.find((w) => w.id === 'pistola_mpesada'))];
  data.gear = [{ name: 'Equipamento', desc: e.gear }]; data.notes = `Cobertura: ${e.cover}. Função: ${e.job}\nCyberware: ${e.cyber}`;
  const loyalty = 1 + 1 + Math.floor(Math.random() * 6);
  const name = `${e.name.split(' ')[0]} de ${a.name}`;
  send('actor.create', { kind: isGM() ? 'cnpc' : 'edge', name, data: isGM() ? data : { ...data, role: '', rank: 0 }, owner: a.owner || null });
  // vincula quando o ator chegar
  const tries = { n: 0 };
  const link = () => {
    const m = Object.values(S.world.actors).find((x) => x.name === name && (x.kind === 'cnpc' || x.kind === 'edge') && !(a.data.roleData?.exec?.team || []).some((t) => t.actor === x.id));
    if (m) { set(a, 'data.roleData.exec.team', [...(a.data.roleData?.exec?.team || []), { actor: m.id, name, job, loyalty }]); say(a, `ganha um membro na equipe: ${name} (${e.name}), lealdade ${loyalty}.`); }
    else if (tries.n++ < 20) setTimeout(link, 150);
  };
  setTimeout(link, 150);
}

/** Cria os reforços do Lawman como NPCs (Valor de Combate nas perícias de combate e percepção). */
function spawnBackup(b) {
  const [, , cv, sp, hp, mb, desc, n, wid, arm] = b;
  for (let i = 0; i < n; i++) {
    const data = cprDefaults('cnpc');
    data.tier = 'tenente'; data.realname = 'Reforço do Lawman';
    data.stats = { int: 5, ref: 6, dex: 6, tech: 4, cool: 6, will: 5, luck: 0, move: mb, body: mb, emp: 4 };
    for (const k of ['armas_mao', 'armas_ombro', 'armas_pesadas', 'disparo_auto', 'briga', 'evasao', 'armas_brancas']) data.skills[k] = cv - 6;
    for (const k of ['percepcao', 'percepcao_humana', 'concentracao']) data.skills[k] = cv - 5;
    data.hp = { cur: hp, max: hp };
    const A = ARMORS.find((x) => x.id === arm);
    data.armor = { head: { ...armorFrom(A), sp, cur: sp }, body: { ...armorFrom(A), sp, cur: sp } };
    data.weapons = [weaponFrom(WEAPONS.find((w) => w.id === wid)), weaponFrom(WEAPONS.find((w) => w.id === 'pistola_pesada'))];
    data.notes = desc;
    send('actor.create', { kind: 'cnpc', name: `Reforço ${i + 1} (VC ${cv})`, data });
  }
  toast(`${n} reforço(s) criado(s) na aba Atores`);
}

/** Resultado no chat dos testes de papel. */
export function roleMsgExtra(m) {
  const r = m.roll;
  if (m.meta?.cmedia) { const ok = r.total <= m.meta.cmedia.bel; return `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'O PÚBLICO ACREDITA' : 'O PÚBLICO NÃO COMPRA'}</b>Precisa de ${m.meta.cmedia.bel} ou menos.</div>`; }
  if (m.meta?.cloy) { const ok = r.total < m.meta.cloy.loy; return `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'LEAL' : 'HESITA'}</b>${ok ? 'Faz o que foi pedido.' : 'Recusa ou faz de má vontade (o Mestre decide).'}</div>`; }
  if (m.meta?.cbackup) {
    const c = m.meta.cbackup, ok = r.total <= c.rank;
    return `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'REFORÇOS A CAMINHO' : 'NINGUÉM RESPONDE'}</b>${ok ? 'Role 1d6 para as rodadas até chegarem (um 6 traz o nível seguinte).' : 'Não dá para chamar de novo nesta cena.'}${ok ? `<br><button data-cprole="eta" data-m="${m.id}">Rolar chegada (1d6)</button>` : ''}</div>`;
  }
  return '';
}
export function roleChatClick(e) {
  const b = e.target.closest('[data-cprole]');
  if (!b) return false;
  const m = S.world.chat.find((x) => x.id === b.dataset.m);
  const a = S.world.actors[m?.meta?.cbackup?.actor];
  if (a) roll(a, { label: 'Reforços: rodadas até a chegada', expr: '1d6' });
  b.disabled = true;
  return true;
}

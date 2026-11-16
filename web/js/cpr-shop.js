// CYBERPUNK RED — catálogo nativo (Lista Mestra do livro): armas, exóticas, acessórios, munição,
// armaduras, cyberware (com instalação, requisitos, slots e Humanidade), equipamento, moda, drogas,
// farmacêuticos, hardware e programas de Netrunner, veículos, serviços, moradia e estilo de vida.
// Cada item pode ser só consultado, adicionado à ficha de graça (Mestre/criação) ou comprado com eurobucks.
import { S, send, isGM, canControl } from './net.js';
import { $, esc, toast } from './util.js';
import { cwin, cask } from './cpr-ui.js';
import { isCPRPerson as isCPRActor, derived, weaponFrom, armorFrom, set, say, roll, cyberSlots, fitMag } from './cpr.js';
import { WEAPONS, PROGRAMS, ICE, DECKS, SKILLS, SKILL } from './cpr-data.js';
import {
  priceCat, QUALITY, QUALITY_COST, BRANDS, ATTACHMENTS, MAGAZINES, CAL_NAME, AMMO, EXOTIC, ARMORS, SHIELD, GEAR, FASHION, FASHION_PIECES,
  DRUGS, CYBER_CATS, CYBERWARE, CYBER_WEAPONS, PHARMA, HARDWARE, SERVICES, LIFESTYLES, HOUSING, VEHICLES, EXT_WEAPONS, SOURCES,
} from './cpr-catalog.js';

const CYB = Object.fromEntries(CYBERWARE.map((c) => [c.id, c]));
const RT = { pistola: 'Pistola', smg: 'SMG', espingarda: 'Espingarda', rifle: 'Rifle de Assalto', sniper: 'Rifle Sniper', arco: 'Arco/Besta', granadas: 'Lança-granadas', misseis: 'Lança-mísseis' };
const eb = (n) => (typeof n === 'number' ? `${n.toLocaleString('pt-BR')}eb` : n);
const SECTIONS = [
  ['armas', 'Armas (tipos)'], ['marcas', 'Armas de Marca'], ['exoticas', 'Armas Exóticas'], ['acessorios', 'Acessórios de Arma'], ['municao', 'Munição'], ['armaduras', 'Armaduras'],
  ['cyberware', 'Cyberware'], ['equip', 'Equipamento'], ['moda', 'Moda'], ['drogas', 'Drogas de Rua'], ['pharma', 'Farmacêuticos (Medtech)'],
  ['net', 'Netrunning'], ['veiculos', 'Veículos'], ['servicos', 'Serviços'], ['moradia', 'Moradia e Estilo de Vida'],
];
const st = { sec: 'armas', q: '', actor: '', cyb: 'all', src: '' };

/** Atores que posso equipar. */
const mine = () => Object.values(S.world.actors).filter((a) => isCPRActor(a) && (isGM() || canControl(a)));
const cur = () => S.world.actors[st.actor];
const priceOfWeapon = (cost, q) => (q === 'padrao' ? cost : (QUALITY_COST[cost] || [cost, cost])[q === 'ma' ? 0 : 1]);

/** Abre o catálogo (opcionalmente numa seção e para um personagem). */
export function openShop(sec, actorId, o = {}) {
  if (sec) st.sec = sec;
  // aberto por uma zona do corpo (cadeira do ripperdoc): já filtra a categoria e lembra o lado do membro
  if (o.cyb) st.cyb = o.cyb;
  st.side = o.side || '';
  if (actorId) st.actor = actorId;
  if (!cur() || !mine().includes(cur())) st.actor = mine()[0]?.id || '';
  const w = cwin('cpr-shop', 'CATÁLOGO // LISTA MESTRA', 'cprshop');
  if (w.isNew) {
    w.body.addEventListener('click', (e) => click(e, w));
    w.body.addEventListener('input', (e) => { if (e.target.id === 'shopq') { st.q = e.target.value; list(w); } });
    w.body.addEventListener('change', (e) => { if (e.target.id === 'shopwho') { st.actor = e.target.value; draw(w); } if (e.target.id === 'shopcyb') { st.cyb = e.target.value; list(w); } if (e.target.id === 'shopsrc') { st.src = e.target.value; list(w); } });
  }
  draw(w);
  return w;
}
/** Redesenha se estiver aberto (quando o ator muda). */
export function refreshShop() { const w = document.querySelector('.cprshop'); if (w) openShop(); }

function draw(w) {
  const a = cur();
  w.body.innerHTML = `<div class="shop">
    <nav class="shopnav">${SECTIONS.map(([k, n]) => `<button data-sec="${k}" class="${st.sec === k ? 'on' : ''}">${n}</button>`).join('')}</nav>
    <div class="shopmain">
      <div class="shopbar"><input type="text" id="shopq" placeholder="Buscar no catálogo…" value="${esc(st.q)}">
        ${st.sec === 'cyberware' ? `<select id="shopcyb"><option value="all">Todas as categorias</option>${Object.entries(CYBER_CATS).map(([k, [n]]) => `<option value="${k}" ${st.cyb === k ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}
        <select id="shopsrc" title="Livro de origem"><option value="">Todos os livros</option>${SOURCES.map((x) => `<option ${st.src === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <label class="who"><span>PARA</span><select id="shopwho">${mine().map((x) => `<option value="${x.id}" ${x.id === st.actor ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option value="">— só consulta —</option>'}</select></label>
        ${a ? `<b class="wallet">${eb(+a.data.eb || 0)}</b>` : ''}</div>
      <p class="hint shophint">${HINT[st.sec] || ''}</p>
      <div class="shoplist"></div></div></div>`;
  list(w);
}
const HINT = {
  armas: 'Qualidade: má (encrava numa Falha Crítica, preço menor) · padrão · excelente (+1 no ataque, preço maior). Até 3 slots de acessório por arma.',
  cyberware: 'Comprar inclui a instalação no local indicado. A Humanidade perdida é rolada (ou use a média). Cada implante com perda reduz o máximo em 2 (Borgware em 4).',
  municao: 'Munição vem em pacotes de 10 (granadas e mísseis por unidade). Recarregar puxa do inventário.',
  drogas: 'Tomar aplica o efeito; ao fim do efeito, Resistir Tortura/Drogas contra o DV ou sofre o efeito secundário (vício).',
  pharma: 'Sintetizados pelo Medtech (Farmacêutica): Tecnologia Médica DV 13, 200eb de materiais, doses por hora = nível da habilidade.',
  net: 'Cyberdecks, hardware (ocupa slots do deck), programas e Black ICE (2 slots).',
  moradia: 'Aluguel e estilo de vida são mensais: o botão "Pagar o mês" desconta os dois.',
};

// ------------------------------------------------------------ linhas do catálogo
function rows() {
  const a = cur();
  switch (st.sec) {
    case 'armas': return WEAPONS.map((x) => ({
      key: x.id, name: x.name, cost: x.cost, tag: x.kind === 'melee' ? 'Corpo a corpo' : RT[x.range],
      meta: `${x.dmg} · CDT ${x.rof}${x.mag ? ` · ${x.mag} tiros` : ''}${x.auto ? ` · automático ×${x.auto}` : ''}${x.supp ? ' · supressivo' : ''}${x.explosive ? ' · explosivo' : ''} · ${x.hands} mão(s)${x.conceal ? ' · ocultável' : ''} · ${SKILL[x.skill]?.n}`,
      d: [x.note, BRANDS[x.id] ? `Marcas: ${BRANDS[x.id].join(', ')}` : ''].filter(Boolean).join(' · '),
      ui: x.cost in QUALITY_COST ? `<select data-q="${x.id}">${Object.entries(QUALITY).map(([k, q]) => `<option value="${k}" ${k === 'padrao' ? 'selected' : ''}>${q.n} (${eb(priceOfWeapon(x.cost, k))})</option>`).join('')}</select>` : '',
      act: 'weapon',
    }));
    case 'marcas': return EXT_WEAPONS.map((x) => { const b = WEAPONS.find((w) => w.id === x.base); return {
      key: x.id, name: x.name, cost: x.cost, tag: b?.name || x.base, src: x.src,
      meta: `${QUALITY[x.quality]?.n || 'Padrão'} · ${x.dmg || b?.dmg} · CDT ${x.rof ?? b?.rof}${x.mag || b?.mag ? ` · ${x.mag ?? b.mag} tiros` : ''}${x.att?.length ? ` · com ${x.att.map((a) => ATTACHMENTS.find((t) => t.id === a)?.name || a).join(', ')}` : ''}`,
      d: x.d, act: 'brand' }; });
    case 'exoticas': return EXOTIC.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: 'Exótica', meta: `${x.dmg || WEAPONS.find((w) => w.id === x.base)?.dmg || 'Briga'} · base ${WEAPONS.find((w) => w.id === x.base)?.name || 'Briga'}`, d: x.d, act: 'exotic' }));
    case 'acessorios': return ATTACHMENTS.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: `${x.slots} slot(s)`, meta: `Para: ${x.elig}`, d: x.d, act: 'attach' }));
    case 'municao': {
      const out = [];
      for (const x of AMMO) for (const c of x.cals) out.push({ key: `${x.id}:${c}`, name: `${x.name} — ${CAL_NAME[c]}`, cost: ['granada', 'missil'].includes(c) ? x.cost : x.cost, tag: ['granada', 'missil'].includes(c) ? 'por unidade' : 'pacote de 10', meta: CAL_NAME[c], d: x.d, act: 'ammo' });
      return out;
    }
    case 'armaduras': return [...ARMORS.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: `SP ${x.sp}`, meta: x.pen ? `Penalidade −${x.pen} em REF, DEX e MOVE` : 'Sem penalidade', d: x.d,
      ui: x.both ? '' : '<select data-loc><option value="body">Corpo</option><option value="head">Cabeça</option><option value="both">Cabeça e corpo (2×)</option></select>', act: 'armor' })),
    { key: 'escudo', name: SHIELD.name, cost: SHIELD.cost, tag: `${SHIELD.hp} HP`, meta: 'Ocupa um braço', d: SHIELD.d, act: 'gear' }];
    case 'cyberware': return CYBERWARE.filter((x) => st.cyb === 'all' || x.cat === st.cyb).map((x) => {
      const have = a ? (a.data.cyber || []).filter((c) => c.id === x.id && c.installed !== false).length : 0;
      const why = a ? cyberProblem(a, x) : '';
      return { key: x.id, name: x.name, cost: x.cost, tag: CYBER_CATS[x.cat][0], meta: `Instalação: ${x.install}${x.install !== 'N/A' ? ` (Cirurgia DV ${INSTALL_DV[x.install]})` : ''} · Humanidade ${x.hlDice || '0'} (média ${x.hl})${x.paired ? ' · pareado' : ''}${x.slots > 1 ? ` · ${x.slots} slots` : ''}${have ? ` · <b class="okc">instalado ×${have}</b>` : ''}`, d: x.d + (why ? ` <span class="warnc">⚠ ${why}</span>` : ''), act: 'cyber' };
    });
    case 'equip': return GEAR.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: priceCat(x.cost), meta: x.bonus ? 'Bônus: ' + Object.entries(x.bonus).map(([k, v]) => `${SKILL[k]?.n || k} +${v}`).join(', ') : '', d: x.d, act: 'gear' }));
    case 'moda': { const out = []; for (const [style, desc, prices] of FASHION) FASHION_PIECES.forEach((p, i) => out.push({ key: `${style}:${i}`, name: `${p} — ${style}`, cost: prices[i], tag: style, meta: desc, d: '', act: 'fashion' })); return out; }
    case 'drogas': return DRUGS.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: `DV ${x.dv}`, meta: `Duração: ${x.dur}`, d: `<b>Efeito:</b> ${esc(x.d)}<br><b>Secundário:</b> ${esc(x.sec)}`, raw: true, act: 'drug' }));
    case 'pharma': return PHARMA.map((x) => ({ key: x.id, name: x.name, cost: 200, tag: 'Medtech', meta: 'Materiais: 200eb por lote', d: x.d, act: 'pharma' }));
    case 'net': return [
      ...DECKS.map(([n, slots, c], i) => ({ key: `deck${i}`, name: n, cost: c, tag: 'Cyberdeck', meta: `${slots} slots`, d: 'Programas e hardware ocupam os slots.', act: 'deck' })),
      ...HARDWARE.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: 'Hardware', meta: `${x.slots} slot(s)`, d: x.d, act: 'hardware' })),
      ...PROGRAMS.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: `Programa ${x.cls}`, meta: `ATK ${x.atk} DEF ${x.def}${x.rez ? ` REZ ${x.rez}` : ''}`, d: x.d, act: 'program' })),
      ...ICE.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: 'Black ICE', meta: `PER ${x.per} SPD ${x.spd} ATK ${x.atk} DEF ${x.def} REZ ${x.rez} · 2 slots`, d: x.d, act: 'program' })),
    ];
    case 'veiculos': return VEHICLES.map((x) => ({ key: x.id, name: x.name, cost: x.cost, tag: { land: 'Terrestre', sea: 'Marítimo', air: 'Aéreo' }[x.type], meta: `PDE ${x.sdp} · ${x.seats} assentos · MOVE ${x.move} · ${x.mph} · ${SKILL[x.skill]?.n}`, d: x.note || '', act: 'vehicle' }));
    case 'servicos': return SERVICES.map(([n, c], i) => ({ key: `s${i}`, name: n, cost: c, tag: priceCat(c), meta: '', d: '', act: 'service' }));
    case 'moradia': return [
      ...HOUSING.map(([n, rent, buy, d], i) => ({ key: `h${i}`, name: n, cost: typeof rent === 'number' ? rent : 0, costTxt: rent == null ? 'grátis' : rent === 'Corp' ? 'Corporativo' : `${eb(rent)}/mês`, tag: 'Moradia', meta: buy ? `Compra: ${eb(buy)}` : '', d, act: 'housing', buy })),
      ...LIFESTYLES.map(([n, c, d], i) => ({ key: `l${i}`, name: n, cost: c, costTxt: `${eb(c)}/mês`, tag: 'Estilo de vida', meta: '', d, act: 'lifestyle' })),
    ];
  }
  return [];
}
function list(w) {
  const q = st.q.trim().toLowerCase();
  const R = rows().map((r) => ({ ...r, src: r.src || srcOf(r) || 'Livro básico' })).filter((r) => (!q || `${r.name} ${r.tag} ${r.meta} ${r.d} ${r.src}`.toLowerCase().includes(q)) && (!st.src || r.src === st.src));
  const a = cur();
  const btns = (r) => {
    if (!a) return '';
    const add = `<button data-add="${r.key}" data-act="${r.act}" title="Adicionar sem pagar (criação de personagem, saque, presente)">+ Adicionar</button>`;
    const buy = r.cost ? `<button class="primary" data-buy="${r.key}" data-act="${r.act}">Comprar</button>` : '';
    if (r.act === 'service') return `<button class="primary" data-buy="${r.key}" data-act="service">Pagar</button>`;
    if (r.act === 'housing' || r.act === 'lifestyle') return `<button data-add="${r.key}" data-act="${r.act}">Escolher</button>${r.buy ? `<button data-buy="${r.key}" data-act="housebuy">Comprar imóvel</button>` : ''}`;
    if (r.act === 'pharma') return a.data.role === 'medtech' ? `<button class="primary" data-add="${r.key}" data-act="pharma">Sintetizar</button>` : '';
    if (r.act === 'cyber') return `<button class="primary" data-add="${r.key}" data-act="cyber">Instalar…</button>`;
    return add + buy;
  };
  $('.shoplist', w.body).innerHTML = R.map((r) => `<div class="shopitem" data-key="${esc(r.key)}"><div class="si-h"><b>${esc(r.name)}</b><em>${esc(r.tag || '')}</em><span class="price">${r.costTxt || eb(r.cost)}</span></div><span class="srcb ${r.src === 'Livro básico' ? 'core' : ''}">${esc(r.src)}</span>
    ${r.meta ? `<small>${r.meta}</small>` : ''}${r.d ? `<p>${r.raw ? r.d : r.d}</p>` : ''}<div class="si-a">${r.ui || ''}${btns(r)}</div></div>`).join('') || '<p class="empty">Nada encontrado.</p>';
}

// ------------------------------------------------------------ cyberware: regras de instalação
export const INSTALL_DV = { Shopping: 13, Clínica: 15, Hospital: 17 };
export const INSTALL_COST = { Shopping: 100, Clínica: 500, Hospital: 1000, 'N/A': 0 };
function cyberProblem(a, x) {
  const ids = new Set((a.data.cyber || []).filter((c) => c.installed !== false).map((c) => c.id));
  const cnt = (id) => (a.data.cyber || []).filter((c) => c.id === id && c.installed !== false).length;
  if (x.req && !ids.has(x.req) && !(x.meatOk && ['arm', 'leg'].includes(x.cat))) return `exige ${CYB[x.req]?.name || x.req}`;
  if (x.cat === 'arm' && !x.foundation && !x.meatOk && !x.limb && !ids.has('cyberarm')) return 'exige um Cyberbraço';
  if (x.cat === 'leg' && !x.foundation && !x.limb && !ids.has('cyberleg')) return 'exige uma Cyberperna';
  if (x.paired && x.req && cnt(x.req) < 2) return `pareado: exige dois ${CYB[x.req]?.name}`;
  if (x.speedware && [...ids].some((i) => CYB[i]?.speedware)) return 'só um Speedware por vez';
  if (x.borg && ids.has(x.id) && /Só um/.test(x.d)) return 'só um';
  if (x.foundation && ['eye', 'arm', 'leg'].includes(x.cat) && cnt(x.id) >= 2) return 'já tem dois';
  const sl = cyberSlots(a)[x.cat];
  if (!x.foundation && !x.chip && sl && x.cat !== 'borg' && sl.used + (x.slots ?? 1) * (x.paired ? 2 : 1) > sl.cap) return `sem slots livres em ${sl.n} (${sl.used}/${sl.cap})`;
  return '';
}
/** Fluxo de instalação: onde, quem paga, Humanidade. */
async function installCyber(a, x) {
  const prob = cyberProblem(a, x);
  const surg = x.install !== 'N/A';
  const ans = await cask(`<h3>INSTALAR // ${esc(x.name)}</h3>
    <p class="hint">${esc(x.d)}</p>
    ${prob ? `<p class="warnc">⚠ ${esc(prob)} — o Mestre pode permitir mesmo assim.</p>` : ''}
    <div class="row"><label class="fld"><span>COMO</span><select name="how">
      <option value="buy">Comprar com instalação (${eb(x.cost)})</option>
      ${surg ? `<option value="found">Já tenho a peça: instalar no(a) ${x.install} (${eb(INSTALL_COST[x.install])})</option><option value="medtech">Um Medtech instala (Cirurgia DV ${INSTALL_DV[x.install]})</option>` : ''}
      <option value="free">Adicionar sem custo (criação / Mestre)</option></select></label></div>
    ${x.skillChip ? `<div class="row"><label class="fld"><span>HABILIDADE DO CHIP (nível 3)</span><select name="skill">${SKILLS.filter((s) => !s[3]).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label></div>` : ''}
    ${x.weapon === 'popup_melee' || x.weapon === 'popup_ranged' || ['popup_melee', 'popup_ranged'].includes(x.id) ? `<div class="row"><label class="fld"><span>ARMA OCULTA</span><select name="wtype">${WEAPONS.filter((w) => (x.id === 'popup_melee' ? w.kind === 'melee' : w.kind === 'ranged' && w.hands === 1 && !w.thrown)).map((w) => `<option value="${w.id}">${w.name}</option>`).join('')}</select></label></div>` : ''}
    <div class="row"><label class="fld"><span>PERDA DE HUMANIDADE</span><select name="hl">${x.hlDice ? `<option value="roll">Rolar ${x.hlDice}</option>` : ''}<option value="avg">Média (${x.hl})</option></select></label></div>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-v="ok">Instalar</button></div>`);
  if (!ans) return;
  const cost = ans.how === 'buy' ? x.cost : ans.how === 'found' ? INSTALL_COST[x.install] : 0;
  if (cost && (+a.data.eb || 0) < cost) return toast(`Faltam ${eb(cost - (+a.data.eb || 0))}`, 'err');
  if (cost) set(a, 'data.eb', (+a.data.eb || 0) - cost);
  const item = { id: x.id, name: x.name, hl: ans.hl === 'avg' ? x.hl : 0, installed: true, desc: x.d, ...(st.side && ['arm', 'leg'].includes(x.cat) ? { side: st.side } : {}), ...(ans.skill ? { skill: ans.skill, name: `${x.name}: ${SKILL[ans.skill].n}` } : {}), ...(ans.wtype ? { wtype: ans.wtype, name: `${x.name} (${WEAPONS.find((w) => w.id === ans.wtype).name})` } : {}) };
  const list = [...(a.data.cyber || []), item];
  set(a, 'data.cyber', list);
  if (x.sp) set(a, 'data.subSP', { head: x.sp, body: x.sp });
  if (x.id === 'cyberarm') set(a, 'data.cyberarm', true);
  const idx = list.length - 1;
  if (ans.hl === 'roll' && x.hlDice) {
    const half = x.hlDice.endsWith('/2');
    roll(a, { label: `Perda de Humanidade: ${x.name}`, expr: x.hlDice.replace('/2', ''), meta: { chl: { actor: a.id, idx, half } } });
  } else if (x.hl) set(a, 'data.humanity.cur', (+a.data.humanity?.cur || 0) - x.hl);
  say(a, `instala ${item.name}${cost ? ` por ${eb(cost)}` : ''}${ans.how === 'medtech' ? ` (um Medtech precisa passar em Cirurgia DV ${INSTALL_DV[x.install]})` : ''}.`);
}

// ------------------------------------------------------------ ações
async function click(e, w) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.sec) { st.sec = b.dataset.sec; st.q = ''; return draw(w); }
  const key = b.dataset.add ?? b.dataset.buy;
  if (key == null) return;
  const a = cur();
  if (!a) return toast('Crie ou escolha um personagem primeiro', 'err');
  const buying = b.dataset.buy != null;
  const row = rows().find((r) => r.key === key);
  const item = b.closest('.shopitem');
  const d = a.data;
  const pay = (n, what) => {
    if (!buying || !n) return true;
    if ((+d.eb || 0) < n) { toast(`Eurobucks insuficientes: faltam ${eb(n - (+d.eb || 0))}`, 'err'); return false; }
    set(a, 'data.eb', (+d.eb || 0) - n);
    say(a, `compra ${what} por ${eb(n)}.`);
    return true;
  };
  switch (b.dataset.act) {
    case 'weapon': {
      const x = WEAPONS.find((y) => y.id === key);
      const q = $('[data-q]', item)?.value || 'padrao';
      if (!pay(priceOfWeapon(x.cost, q), `${x.name} (${QUALITY[q].n})`)) return;
      const wp = weaponFrom(x, q);
      if (q !== 'padrao') wp.name = `${x.name} (${q === 'ma' ? 'má qualidade' : 'excelente'})`;
      set(a, 'data.weapons', [...(d.weapons || []), wp]);
      break;
    }
    case 'brand': {
      const x = EXT_WEAPONS.find((y) => y.id === key), b = WEAPONS.find((y) => y.id === x.base);
      if (!pay(x.cost, x.name)) return;
      const wp = weaponFrom(b, x.quality);
      Object.assign(wp, { name: x.name, brand: x.id, attach: [...(x.att || [])], note: x.d, src: x.src });
      for (const k of ['dmg', 'rof', 'skill', 'hands', 'conceal']) if (x[k] != null) wp[k] = x[k];
      if (x.mag != null) { wp.mag = x.mag; wp.ammo = x.mag; } else fitMag(wp);
      if (x.shell) wp.shell = true;
      if (x.exo) wp.exo = x.exo;
      if (x.thrown) { wp.thrown = true; wp.range = 'granadas'; wp.maxRange = 25; }
      set(a, 'data.weapons', [...(d.weapons || []), wp]);
      break;
    }
    case 'exotic': {
      const x = EXOTIC.find((y) => y.id === key);
      if (!pay(x.cost, x.name)) return;
      set(a, 'data.weapons', [...(d.weapons || []), weaponFrom(x)]);
      break;
    }
    case 'attach': {
      const x = ATTACHMENTS.find((y) => y.id === key);
      const ws = (d.weapons || []).map((wp, i) => [wp, i]).filter(([wp]) => wp.kind === 'ranged' && !wp.exotic);
      if (!ws.length) return toast('Nenhuma arma à distância (não exótica) para receber o acessório', 'err');
      const ans = await cask(`<h3>${esc(x.name)}</h3><p class="hint">${esc(x.d)} Ocupa ${x.slots} de 3 slots.</p><div class="row"><label class="fld"><span>EM QUAL ARMA</span><select name="w">${ws.map(([wp, i]) => { const used = (wp.attach || []).reduce((s, id) => s + (ATTACHMENTS.find((t) => t.id === id)?.slots || 1), 0); return `<option value="${i}" ${used + x.slots > 3 ? 'disabled' : ''}>${esc(wp.name)} (${used}/3)</option>`; }).join('')}</select></label></div><div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-v="ok">Instalar</button></div>`);
      if (!ans || ans.w === '') return;
      if (!pay(x.cost, x.name)) return;
      const i = +ans.w, wp = d.weapons[i];
      const att = [...(wp.attach || []), x.id];
      set(a, `data.weapons.${i}.attach`, att);
      const t = MAGAZINES[wp.id];
      if (t && x.mag) set(a, `data.weapons.${i}.mag`, x.mag === 'drum' ? t[2] : t[1]);
      break;
    }
    case 'ammo': {
      const [id, cal] = key.split(':');
      const x = AMMO.find((y) => y.id === id);
      const unit = ['granada', 'missil'].includes(cal);
      const n = unit ? 1 : 10;
      if (!pay(x.cost, `${x.name} ${CAL_NAME[cal]} (${unit ? '1 unidade' : 'pacote de 10'})`)) return;
      const inv = [...(d.ammo || [])];
      const j = inv.findIndex((z) => z.id === id && z.cal === cal);
      if (j >= 0) inv[j] = { ...inv[j], n: (+inv[j].n || 0) + n }; else inv.push({ id, cal, n });
      set(a, 'data.ammo', inv);
      break;
    }
    case 'armor': {
      const x = ARMORS.find((y) => y.id === key);
      const loc = x.both ? 'both' : $('[data-loc]', item)?.value || 'body';
      if (!pay(x.cost * (loc === 'both' && !x.both ? 2 : 1), x.name)) return;
      if (loc === 'both') { set(a, 'data.armor.head', armorFrom(x)); set(a, 'data.armor.body', armorFrom(x)); } else set(a, `data.armor.${loc}`, armorFrom(x));
      break;
    }
    case 'cyber': return installCyber(a, CYB[key]);
    case 'gear': {
      const x = key === 'escudo' ? SHIELD : GEAR.find((y) => y.id === key);
      if (!pay(x.cost, x.name)) return;
      set(a, 'data.gear', [...(d.gear || []), { id: x.id, name: x.name, desc: x.d }]);
      if (x.deck) set(a, 'data.net.deck', { name: x.name, slots: x.deck });
      break;
    }
    case 'fashion': {
      const [style, i] = key.split(':');
      const price = FASHION.find((f) => f[0] === style)[2][+i];
      const name = `${FASHION_PIECES[+i]} ${style}`;
      if (!pay(price, name)) return;
      set(a, 'data.gear', [...(d.gear || []), { id: 'moda', name, desc: `Moda: ${style}` }]);
      break;
    }
    case 'drug': {
      const x = DRUGS.find((y) => y.id === key);
      if (!pay(x.cost, `uma dose de ${x.name}`)) return;
      const list = [...(d.drugs || [])];
      const j = list.findIndex((z) => z.id === key);
      if (j >= 0) list[j] = { ...list[j], doses: (+list[j].doses || 0) + 1 }; else list.push({ id: key, doses: 1, active: false, addicted: false });
      set(a, 'data.drugs', list);
      break;
    }
    case 'pharma': {
      const x = PHARMA.find((y) => y.id === key);
      const lvl = derived(a).lvl('tec_medica');
      if (!(d.roleData?.medtech?.pharma || []).includes(key)) return toast('Este farmacêutico não está liberado na Farmacêutica do Medtech (aba PAPEL)', 'err');
      if ((+d.eb || 0) < 200) return toast('Precisa de 200eb de materiais', 'err');
      const ans = await cask(`<h3>SINTETIZAR // ${esc(x.name)}</h3><p class="hint">${esc(x.d)}</p><p>Tecnologia Médica DV 13. Em 1 hora produz ${Math.max(1, lvl)} dose(s) (nível da habilidade). Materiais: 200eb.</p><div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-v="ok">Rolar</button></div>`);
      if (!ans) return;
      set(a, 'data.eb', (+d.eb || 0) - 200);
      const D = derived(a), base = D.stat('tech') + D.lvl('tec_medica') + D.bonus('tec_medica');
      roll(a, { label: `Sintetizar ${x.name} (Tecnologia Médica)`, expr: `1d10+${base}`, mode: 'cpr', meta: { cpr: { k: 'check', dv: 13, actor: a.id }, cpharma: { actor: a.id, id: key, n: Math.max(1, lvl) } } });
      return;
    }
    case 'deck': {
      const [n, slots, c] = DECKS[+key.slice(4)];
      if (!pay(c, n)) return;
      set(a, 'data.net.deck', { name: n, slots });
      break;
    }
    case 'hardware': {
      const x = HARDWARE.find((y) => y.id === key);
      if (!pay(x.cost, x.name)) return;
      set(a, 'data.net.hardware', [...(d.net?.hardware || []), { id: x.id, name: x.name, slots: x.slots, d: x.d }]);
      break;
    }
    case 'program': {
      const it = PROGRAMS.find((y) => y.id === key) || ICE.find((y) => y.id === key);
      const used = (d.net?.programs || []).reduce((s, p) => s + (p.ice ? 2 : 1), 0) + (d.net?.hardware || []).reduce((s, h) => s + (+h.slots || 1), 0);
      const need = it.per ? 2 : 1;
      if (used + need > (+d.net?.deck?.slots || 7)) return toast('Sem slots livres no cyberdeck', 'err');
      if (!pay(it.cost, it.name)) return;
      const prog = it.per ? { id: it.id, name: it.name, cls: it.cls === 'apr' ? 'Black ICE antiprograma' : 'Black ICE antipessoal', ice: true, atk: it.atk, def: it.def, per: it.per, spd: it.spd, rez: { cur: it.rez, max: it.rez }, active: false, d: it.d }
        : { id: it.id, name: it.name, cls: it.cls, atk: it.atk, def: it.def, rez: { cur: it.rez, max: it.rez }, active: false, d: it.d };
      set(a, 'data.net.programs', [...(d.net?.programs || []), prog]);
      break;
    }
    case 'vehicle': {
      const x = VEHICLES.find((y) => y.id === key);
      if (!pay(x.cost, x.name)) return;
      const { createVehicle } = await import('./cpr-veh.js');
      createVehicle(x, a);
      break;
    }
    case 'service': { const [n, c] = SERVICES[+key.slice(1)]; if (!buying) return; pay(c, n); break; }
    case 'housing': { const h = HOUSING[+key.slice(1)]; set(a, 'data.housing', h[0]); set(a, 'data.rent', typeof h[1] === 'number' ? h[1] : 0); say(a, `passa a morar em: ${h[0]}.`); break; }
    case 'housebuy': { const h = HOUSING[+key.slice(1)]; if (!pay(h[2], `o imóvel ${h[0]}`)) return; set(a, 'data.housing', `${h[0]} (próprio)`); set(a, 'data.rent', 0); break; }
    case 'lifestyle': { const l = LIFESTYLES[+key.slice(1)]; set(a, 'data.lifestyle', l[0]); set(a, 'data.lifestyleCost', l[1]); say(a, `adota o estilo de vida ${l[0]}.`); break; }
  }
  toast(buying ? 'Comprado' : 'Adicionado à ficha');
}

/** Livro de origem de uma linha (itens do livro básico não têm src). */
function srcOf(r) {
  const id = String(r.key).split(':')[0];
  for (const arr of [CYBERWARE, GEAR, ARMORS, DRUGS, HARDWARE, VEHICLES, ATTACHMENTS, AMMO]) { const x = arr.find((y) => y.id === id); if (x) return x.src || ''; }
  return '';
}

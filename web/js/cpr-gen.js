// CYBERPUNK RED — geradores e regras opcionais dos suplementos:
// Clima de Night City (Night City Weather), Tarô de Night City (Night City Tarot),
// Garimpo (Salvaging Night City) e a Biblioteca de PDFs (suplementos e aventuras do anfitrião).
import { S, send, isGM } from './net.js';
import { $, esc, toast } from './util.js';
import { cask } from './cpr-ui.js';
import { derived, roll, say, rollCrit } from './cpr.js';
import { openPdf } from './shadowops.js';

const dN = (s, n = 1) => { let t = 0; for (let i = 0; i < n; i++) t += 1 + Math.floor(Math.random() * s); return t; };
const patch = (key, value) => send('ops.patch', { key, value });

// ================================================================ CLIMA (Night City Weather)
const SEASONS = [
  ['Dezembro a fevereiro', [['Frio (≈2 °C)', 'Céu limpo'], ['Frio (≈4 °C)', 'Chuva fraca / granizo'], ['Frio (≈4 °C)', 'Nublado'], ['Fresco (≈10 °C)', 'Nublado'], ['Fresco (≈10 °C)', 'Chuva forte / granizo'], ['Fresco (≈15 °C)', 'ESTRANHO']]],
  ['Março a maio', [['Frio (≈4 °C)', 'Céu limpo'], ['Fresco (≈10 °C)', 'Chuva fraca'], ['Fresco (≈10 °C)', 'Nublado'], ['Fresco (≈10 °C)', 'Chuva fraca'], ['Ameno (≈15 °C)', 'Chuva forte'], ['Ameno (≈21 °C)', 'ESTRANHO']]],
  ['Junho a agosto', [['Ameno (≈15 °C)', 'Chuva fraca'], ['Ameno (≈21 °C)', 'Céu limpo'], ['Ameno (≈21 °C)', 'Nublado'], ['Quente (≈27 °C)', 'Nublado'], ['Quente (≈27 °C)', 'Céu limpo'], ['Quente (≈32 °C)', 'ESTRANHO']]],
  ['Setembro a novembro', [['Fresco (≈4 °C)', 'Chuva fraca / granizo'], ['Ameno (≈15 °C)', 'Céu limpo'], ['Ameno (≈15 °C)', 'Nublado'], ['Ameno (≈15 °C)', 'Nublado'], ['Ameno (≈21 °C)', 'Céu limpo'], ['Quente (≈27 °C)', 'ESTRANHO']]],
];
const STRANGE = [
  ['Tempestade de vento radioativo', '1d6 × 10 minutos', 'Sem traje de radiação: exposição a radiação alta.'],
  ['Tempestade de cinzas', '1d6 × 10 minutos', 'Após 1 minuto sem filtro/máscara: como Frasco de Veneno e Objeto Estranho Alojado (sem dano bônus). −2 a critério do Mestre.'],
  ['Alagamento', '1d6 dias', 'Água pela rua e subsolos alagados; andar na água é "outra forma de movimento".'],
  ['Chuva de sangue', '1d6 horas', '1–3: como chuva ácida; 4–6: por minuto, como Frasco de Biotoxina. −1 em Percepção visual e tiros à distância.'],
  ['Chuva ácida', '1d6 horas', 'Por minuto sem proteção, toda armadura vestida perde 1 SP.'],
  ['Tempestade mortal', '1d6 × 10 minutos', 'A cada 10 minutos, 1d6: 4–6 o raio cai no mais alto (6d6 e efeito de flashbang). −2 a critério do Mestre.'],
  ['Smog de inversão', '1d6 dias', 'Após 1 minuto sem filtro/máscara: como Frasco de Veneno. −4 em Percepção e tiros à distância.'],
  ['Onda de frio / de calor', '1d6 dias', 'Frio: exposição e gelo (−2 em superfícies). Calor: exposição e +2 na penalidade de armadura.'],
  ['Tempestade de poeira', '1d6 × 10 minutos', 'Após 5 minutos sem filtro/máscara: Objeto Estranho Alojado (sem dano bônus). −2 a critério do Mestre.'],
  ['Apagão', '1d6 dias', 'Sem energia nem CitiNet numa área de 1d10 quarteirões.'],
];
const COND = {
  'Céu limpo': 'Sem efeitos.', Nublado: 'Sem efeitos.',
  'Chuva fraca': '−1 em testes em superfícies molhadas (escalar, manobras).', 'Chuva fraca / granizo': '−1 em testes em superfícies molhadas.',
  'Chuva forte': '−2 em Percepção visual e tiros à distância.', 'Chuva forte / granizo': '−2 em Percepção visual e tiros à distância.',
};
const TEMP = { Frio: 'Frio: o dia todo fora sem roupa adequada causa dano por exposição.', Quente: 'Quente: +1 na penalidade de armadura em REF, DEX e MOVE.' };
export function rollWeather(season = Math.floor(((new Date().getMonth() + 1) % 12) / 3)) {
  const [sn, rows] = SEASONS[season];
  const t = rows[dN(6) - 1][0], c0 = rows[dN(6) - 1][1];
  let txt = `<b>${sn}</b> · ${t} · `;
  let w = { season, temp: t, cond: c0 };
  if (c0 === 'ESTRANHO') {
    const s = STRANGE[dN(10) - 1];
    const dur = s[1].replace(/^1d6/, String(dN(6)));
    w = { ...w, cond: s[0], dur, d: s[2] };
    txt += `<b class="badc">${s[0]}</b> por ${dur}. ${s[2]}`;
  } else txt += `${c0}. ${COND[c0] || ''}`;
  const tk = Object.keys(TEMP).find((k) => t.startsWith(k));
  if (tk) txt += ` ${TEMP[tk]}`;
  send('chat', { text: `☁ CLIMA DE NIGHT CITY — ${txt.replace(/<[^>]+>/g, '')}` });
  if (isGM()) patch('weather', { ...w, txt, t: Date.now() });
  return w;
}

// ================================================================ TARÔ (Night City Tarot)
export const TAROT = [
  ['0', 'O Louco', 'Todo o cyberware da vítima fica inoperante por uma hora (cybermembros pendem como desmembrados). Sem cyberware: Objeto Estranho Alojado e 3d6 de Humanidade.'],
  ['I', 'O Mago', 'O Mestre escolhe um cyberware da vítima: destruído (consertável). A vítima pega Fogo Mortal. Sem cyberware: fogo e uma arma dela emperra.'],
  ['II', 'A Sacerdotisa', 'Objeto Estranho Alojado; ao se mover mais de 4 m, Resistir Tortura/Drogas DV 15 ou 3d6 direto no HP.'],
  ['III', 'A Imperatriz', 'Os próximos três ataques bem-sucedidos contra um oponente neste combate sempre causam Lesão Crítica.'],
  ['IV', 'O Imperador', 'O Mestre escolhe um jogador: ele escolhe uma Lesão de Cabeça e uma de Corpo para a vítima.'],
  ['V', 'O Hierofante', 'O ataque causa o dobro do dano final; a arma usada se destrói sem conserto.'],
  ['VI', 'Os Amantes', 'O ataque acerta a cabeça. Se corpo a corpo, a vítima fica agarrada pelo atacante.'],
  ['VII', 'O Carro', 'A armadura do local perde 5 SP extras, mesmo sem ser atravessada.'],
  ['VIII', 'A Força', 'O ataque causa +25 de dano antes da armadura e multiplicadores.'],
  ['IX', 'O Eremita', 'A vítima sofre Olho Perdido duas vezes (a penalidade conta uma vez).'],
  ['X', 'A Roda da Fortuna', 'Ataque à distância vai para outro alvo aleatório; corpo a corpo: o atacante cai e erra. A arma emperra.'],
  ['XI', 'A Justiça', 'Por um minuto: −5 em Evasão contra corpo a corpo e não pode esquivar de tiros.'],
  ['XII', 'O Enforcado', 'A vítima cai e sofre Lesão na Coluna e Traumatismo Cervical.'],
  ['XIII', 'A Morte', 'Um Death Save imediato. Se falhar: 0 HP e inconsciente por um minuto; ao acordar, recupera 3d6 de Humanidade.'],
  ['XIV', 'A Temperança', 'A vítima escolhe um membro para Desmembramento e outro para Quebrado.'],
  ['XV', 'O Diabo', 'O ataque acerta a cabeça; a vítima sofre Lesão Cerebral e Orelha Perdida.'],
  ['XVI', 'A Torre', 'Crânio Rachado, Traqueia Esmagada e Traumatismo Cervical (sem dano bônus); por uma hora ignora Seriamente Ferido.'],
  ['XVII', 'A Estrela', 'À distância: ricocheteia num segundo inimigo a até 20 m (acerto automático no corpo, novo dano). Corpo a corpo: Costelas Quebradas e Colapso no Pulmão.'],
  ['XVIII', 'A Lua', 'Objeto Estranho Alojado no corpo e na cabeça; uma arma branca fica presa na vítima.'],
  ['XIX', 'O Sol', 'Um explosivo que a vítima carrega explode; sem explosivos, um equipamento dela é destruído.'],
  ['XX', 'O Julgamento', 'Dedos Esmagados numa mão e Mão Desmembrada na outra.'],
  ['XXI', 'O Mundo', 'Quem tirou a carta ganha um turno extra com +5 em tudo, sem penalidades de ferimento e sem Death Save.'],
];
const shuffled = () => { const a = TAROT.map((_, i) => i); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const tarotOn = () => !!S.world?.ops?.tarot?.on;
/** Três ou mais 6 no dano de um ataque a um único alvo: tira-se uma carta no lugar da Lesão Crítica. */
export function tarotDraw(target) {
  const t = S.world.ops?.tarot || {};
  if (!isGM()) {
    send('chat', { text: `🂠 TARÔ DE NIGHT CITY: três ou mais 6 no dano contra ${target?.name || 'o alvo'}! O Mestre compra uma carta.`, meta: { ctarot: { actor: target?.id || '' } } });
    return;
  }
  if (t.used) { say(target, 'tira três 6, mas a carta do Tarô desta sessão já saiu: Lesão Crítica normal.'); rollCrit(target, 'body'); return; }
  const deck = t.deck?.length ? [...t.deck] : shuffled();
  const i = deck.shift();
  deck.push(i);
  patch('tarot', { ...t, on: true, deck, used: true, last: i });
  const [num, name, eff] = TAROT[i];
  send('chat', { text: `🂠 TARÔ DE NIGHT CITY — (${num}) ${name.toUpperCase()} contra ${target?.name || 'o alvo'}: ${eff}`, meta: { ctarotCard: i } });
}

// ================================================================ GARIMPO (Salvaging Night City)
const SALV_CAT = ['Cyberware', 'Armas', 'Equipamento geral', 'Equipamento geral', 'Armaduras', 'Cyberdecks e programas'];
const SALV_WORTH = [[10, 9, 13], [20, 13, 15], [50, 15, 17], [100, 17, 21], [500, 24, 29], [1000, 29, null]];
const PERILS = ['Uma estrutura desaba: 6d6 (a armadura reduz) e uma Lesão Crítica no corpo.', 'Tiroteio: 6d6 (a armadura reduz).', 'Radiação alta por 1d10 rodadas (traje de radiação anula).', 'O chão cede: queda de 30 m, 6d6 (salvo Mão/Arma-gancho ou agarrar a borda).', 'Bolsão de gás tóxico (como Frasco de Biotoxina) por 1 rodada; máscara anula.', 'Fio desencapado: eletrocutado por 1 rodada.'];
export async function salvage(a) {
  const ans = await cask(`<h3>GARIMPO (1 semana de downtime)</h3><p class="hint">Tecnologia Básica contra o DV do valor. Achou peças quebradas (Destruídas) que somam o valor; conserte com a habilidade de Tecnologia certa.</p>
    <div class="row"><label class="fld"><span>O QUE PROCURA</span><select name="cat"><option value="">O que aparecer (1d6)</option>${SALV_CAT.filter((x, i) => SALV_CAT.indexOf(x) === i).map((x) => `<option>${x}</option>`).join('')}</select></label></div>
    <table class="cprtbl"><tr><th>Valor</th><td>Qualquer coisa</td><td>Categoria específica</td></tr>${SALV_WORTH.map(([v, a2, b]) => `<tr><td>${v}eb</td><td>DV ${a2}</td><td>${b ? `DV ${b}` : '—'}</td></tr>`).join('')}</table>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-v="ok">Garimpar</button></div>`);
  if (!ans) return;
  const cat = ans.cat || SALV_CAT[dN(6) - 1];
  const D = derived(a);
  const base = D.stat('tech') + D.lvl('tec_basica') + D.bonus('tec_basica');
  roll(a, { label: `Garimpo: ${cat} (Tecnologia Básica)`, expr: `1d10+${base}`, mode: 'cpr', meta: { csalv: { cat, specific: !!ans.cat } } });
}
function salvageResult(m) {
  const c = m.meta.csalv, r = m.roll;
  if (r.crit === 'falha') return `<div class="tbl cpr-fumble"><b>PERIGO DO GARIMPO</b>${esc(PERILS[(r.dice.find((x) => x.extra)?.v || dN(6)) % 6])}</div>`;
  const got = [...SALV_WORTH].reverse().find(([, a2, b]) => (c.specific ? b != null && r.total > b : r.total > a2));
  return `<div class="tbl ${got ? 'crit' : 'miss'}"><b>${got ? `ACHOU ${got[0]}eb EM ${c.cat.toUpperCase()}` : 'NADA QUE PRESTE'}</b>${got ? 'Escolha itens dessa categoria que somem esse valor; eles estão Destruídos até serem consertados.' : 'Uma semana revirando lixo à toa.'}</div>`;
}

// ================================================================ BIBLIOTECA DE PDFs
let lib = [];
const isHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export async function loadLibrary() {
  try { lib = ((await (await fetch('/api/library')).json()).items || []).filter((x) => x.system === (S.world?.system || 'cyberpunk')); } catch { lib = []; }
  return lib;
}
export const library = () => lib;
export async function uploadLibrary(onDone) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/pdf,.pdf'; inp.multiple = true;
  inp.onchange = async () => {
    const files = [...inp.files];
    let ok = 0;
    for (const f of files) {
      toast(`Enviando ${f.name} (${ok + 1}/${files.length})…`);
      const r = await fetch('/api/library', { method: 'POST', headers: { 'Content-Type': 'application/pdf', 'x-system': S.world?.system || 'cyberpunk', 'x-title': encodeURIComponent(f.name.replace(/\.pdf$/i, '')) }, body: f });
      if (r.ok) ok++; else toast(`${f.name}: ${await r.text()}`, 'err');
    }
    await loadLibrary();
    toast(`${ok} PDF(s) adicionados à biblioteca.`);
    onDone?.();
  };
  inp.click();
}
export async function removeLibrary(file, onDone) {
  if (!confirm('Remover este PDF da biblioteca?')) return;
  const r = await fetch('/api/library/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file }) });
  if (!r.ok) toast(await r.text(), 'err');
  await loadLibrary();
  onDone?.();
}
export const openLibrary = (it) => openPdf(1, it.url, it.title.toUpperCase());
export const libHTML = (q = '') => {
  const list = lib.filter((x) => !q || x.title.toLowerCase().includes(q));
  return `${list.map((x) => `<div class="libitem"><button class="pgb" data-lib="${esc(x.file)}">📄</button><b class="grow" data-lib="${esc(x.file)}">${esc(x.title)}</b><small>${(x.size / 1048576).toFixed(1)} MB</small>${isHost() ? `<button class="x" data-libdel="${esc(x.file)}" title="Remover">✕</button>` : ''}</div>`).join('') || '<p class="hint">Nenhum suplemento carregado.</p>'}
    ${isHost() ? '<button data-libup="1" class="primary">+ Adicionar PDFs (suplementos, aventuras, mapas)</button><p class="hint">Selecione vários de uma vez. Os arquivos ficam na pasta de dados deste computador e todos na mesa conseguem abrir.</p>' : ''}`;
};

// ================================================================ chat
export function genMsgExtra(m) {
  if (m.meta?.csalv && m.roll) return salvageResult(m);
  if (m.meta?.ctarot && isGM() && !m.meta.done) return `<div class="tbl"><button data-cpgen="tarot" data-a="${esc(m.meta.ctarot.actor)}" data-m="${m.id}">🂠 Comprar a carta</button></div>`;
  return '';
}
export function genChatClick(e) {
  const b = e.target.closest('[data-cpgen]');
  if (!b) return false;
  if (b.dataset.cpgen === 'tarot') { tarotDraw(S.world.actors[b.dataset.a]); b.disabled = true; }
  return true;
}
/** Ligar/desligar o Tarô (Mestre) e começar uma nova sessão (libera uma carta). */
export const tarotToggle = (on) => patch('tarot', { ...(S.world.ops?.tarot || {}), on, deck: S.world.ops?.tarot?.deck || shuffled(), used: false });
export const tarotNewSession = () => patch('tarot', { ...(S.world.ops?.tarot || {}), used: false });
export const SEASON_NAMES = SEASONS.map((s) => s[0]);
void $;

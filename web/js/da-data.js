// Dragon Age RPG — conteúdo e regras fixas. O conteúdo dos livros (históricos, classes, talentos, feitiços, façanhas,
// armas, armaduras, adversários e o texto de cada livro) vem do computador do anfitrião (data/dragonage, gerado por
// tools/da-import/build.js) e é servido em /api/da/*.json — nada disso vai embutido no programa.
import { S } from './net.js';

export const DAD = { ready: false, core: null, books: null, loading: null, booksLoading: null, err: '' };

/** Carrega core.json (regras). Os livros (books.json, ~3 MB) só quando o leitor abre. */
export function ensureDA() {
  if (DAD.ready) return Promise.resolve(DAD.core);
  if (DAD.loading) return DAD.loading;
  DAD.loading = (async () => {
    try {
      const r = await fetch('/api/da/core.json');
      if (!r.ok) throw new Error('sem dados');
      DAD.core = await r.json();
      DAD.ready = true;
    } catch {
      DAD.err = 'O conteúdo dos livros de Dragon Age não está neste computador (data/dragonage/core.json). Gere com tools/da-import/build.js.';
      DAD.core = { backgrounds: [], classes: {}, focuses: {}, talents: [], specializations: [], spells: [], stunts: {}, weapons: [], armor: [], adversaries: [] };
    }
    return DAD.core;
  })();
  return DAD.loading;
}
export function ensureBooks() {
  if (DAD.books) return Promise.resolve(DAD.books);
  if (DAD.booksLoading) return DAD.booksLoading;
  DAD.booksLoading = fetch('/api/da/books.json').then((r) => (r.ok ? r.json() : [])).catch(() => []).then((b) => (DAD.books = b));
  return DAD.booksLoading;
}
export const C = () => DAD.core || { backgrounds: [], classes: {}, focuses: {}, talents: [], specializations: [], spells: [], stunts: {}, weapons: [], armor: [], adversaries: [] };
export const isDA = () => S.world?.system === 'dragonage';

// ------------------------------------------------------------------ habilidades
export const AB = ['ast', 'com', 'con', 'des', 'for', 'mag', 'per', 'von'];
export const ABN = { ast: 'Astúcia', com: 'Comunicação', con: 'Constituição', des: 'Destreza', for: 'Força', mag: 'Magia', per: 'Percepção', von: 'Vontade' };
export const ABS = { ast: 'AST', com: 'COM', con: 'CON', des: 'DES', for: 'FOR', mag: 'MAG', per: 'PER', von: 'VON' };
export const ABD = {
  ast: 'Inteligência, conhecimento e estudo.', com: 'Capacidades sociais, interação pessoal, lidar com outras pessoas.', con: 'Resistência física, capacidade de suportar ferimentos.',
  des: 'Agilidade, coordenação motora e rapidez.', for: 'Capacidade física.', mag: 'Poder arcano inato.', per: 'Todos os sentidos e a habilidade de interpretar o que nota.', von: 'Resistência mental, disciplina e autoconfiança.',
};
/** Rolagem de 3d6 → habilidade inicial (tabela Determinando Habilidades). */
export const abilFrom3d6 = (n) => (n <= 3 ? -2 : n <= 5 ? -1 : n <= 8 ? 0 : n <= 11 ? 1 : n <= 14 ? 2 : n <= 17 ? 3 : 4);
/** Avanços exigidos para chegar a uma nova graduação. */
export const advCost = (newRating) => (newRating <= 5 ? 1 : newRating <= 8 ? 2 : 3);
export const sg = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ------------------------------------------------------------------ raças, classes, níveis
export const RACES = { anao: { n: 'Anão', speed: 8 }, elfo: { n: 'Elfo', speed: 12 }, humano: { n: 'Humano', speed: 10 }, qunari: { n: 'Qunari', speed: 10 } };
export const raceKey = (r) => (/an[ãa]o/i.test(r || '') ? 'anao' : /elf/i.test(r || '') ? 'elfo' : /qunari/i.test(r || '') ? 'qunari' : 'humano');
export const CLASSES = {
  guerreiro: { n: 'Guerreiro', health: 30, icon: '⚔', color: '#b8322a' },
  ladino: { n: 'Ladino', health: 25, icon: '🗡', color: '#c9a227' },
  mago: { n: 'Mago', health: 20, icon: '✦', color: '#6a7fd8' },
};
export const XP = [0, 0, 2000, 4000, 6000, 8000, 10000, 13000, 16000, 19000, 22000, 25000, 28000, 32000, 36000, 40000, 44000, 48000, 52000, 56000, 60000];

// ------------------------------------------------------------------ grupos de armas
export const GROUPS = {
  arcos: { n: 'Arcos', ab: 'des', dmgAb: 'per' }, briga: { n: 'Briga', ab: 'des' }, cajados: { n: 'Cajados', ab: 'des' }, duelo: { n: 'Duelo', ab: 'des' }, 'laminas-leves': { n: 'Lâminas Leves', ab: 'des' },
  'armas-de-contusao': { n: 'Armas de Contusão', ab: 'for' }, 'armas-de-haste': { n: 'Armas de Haste', ab: 'for' }, 'laminas-pesadas': { n: 'Lâminas Pesadas', ab: 'for' }, lancas: { n: 'Lanças', ab: 'for' },
  'lancas-de-cavalaria': { n: 'Lanças de Cavalaria', ab: 'for' }, machados: { n: 'Machados', ab: 'for' },
};
export const groupKey = (n) => { const s = slug(n); return GROUPS[s] ? s : Object.keys(GROUPS).find((k) => s.startsWith(k) || k.startsWith(s)) || ''; };
/** Grupos de uma frase do livro ("arcos, briga, lâminas leves e cajados"). */
export const groupsIn = (txt) => Object.keys(GROUPS).filter((k) => norm(txt).includes(norm(GROUPS[k].n)));
// alcances (tabela de armas de ataque à distância) e armas arremessáveis
export const RANGES = { 'arco-curto': [16, 32, 'menor'], 'arco-longo': [26, 52, 'menor'], azagaia: [8, 16, 'menor'], besta: [30, 60, 'principal'], 'faca-de-arremesso': [6, 12, ''], 'lanca-arcana': [16, 16, ''] };

// ------------------------------------------------------------------ condições (no token)
export const CONDITIONS = {
  derrubado: { n: 'Derrubado', i: '⤓', d: 'No chão. Ataques corpo-a-corpo contra você recebem +1. Não pode correr; ficar de pé é uma ação de movimento.' },
  defesa: { n: 'Defendendo', i: '🛡', d: 'Ação Defesa: +2 em Defesa até o início do seu próximo turno.' },
  postura: { n: 'Postura Defensiva', i: '◈', d: 'Façanha: +2 em Defesa até o início do seu próximo turno.' },
  guarda1: { n: 'Guarda erguida +1', i: '①', d: 'Erguer a guarda: +1 em Defesa e −1 em todos os testes até o fim da rodada.' },
  guarda2: { n: 'Guarda erguida +2', i: '②', d: 'Erguer a guarda: +2 em Defesa e −2 em todos os testes até o fim da rodada.' },
  mirando: { n: 'Mirando', i: '◎', d: 'Mirar: +1 na próxima rolagem de ataque.' },
  ataquetotal: { n: 'Ataque total', i: '⚡', d: 'Ataque total: −1 em Defesa até o seu próximo turno.' },
  insultado: { n: 'Insultado', i: '😤', d: 'Façanha Insultar: −1 em rolagens de ataque e de feitiço no próximo turno.' },
  ameacado: { n: 'Desafiado', i: '⚑', d: 'Façanha Ameaçar: deve atacar quem o desafiou no próximo turno.' },
  atordoado: { n: 'Atordoado', i: '💫', d: 'Só pode fazer uma ação de movimento no turno (Luta Suja, feitiços).' },
  paralisado: { n: 'Paralisado', i: '❄', d: 'Não pode agir.' },
  imobilizado: { n: 'Imobilizado', i: '⛓', d: 'Não pode se mover (Prender, Prisão Esmagadora).' },
  cego: { n: 'Cego', i: '🙈', d: 'Não enxerga.' },
  amedrontado: { n: 'Aterrorizado', i: '😱', d: 'Horror e efeitos de medo.' },
  envenenado: { n: 'Envenenado', i: '☠', d: 'Sob efeito de veneno.' },
  lento: { n: 'Lento', i: '🐌', d: 'Velocidade reduzida.' },
  adormecido: { n: 'Adormecido', i: '💤', d: 'Dormindo (feitiço Dormir).' },
  inconsciente: { n: 'Inconsciente', i: '😵', d: 'Desacordado, com Saúde 1.' },
  moribundo: { n: 'Moribundo', i: '🩸', d: 'Saúde 0: morre em 2 + Constituição rodadas sem cura. Pode falar, mas não agir.' },
  morto: { n: 'Morto', i: '💀', d: 'Morto.' },
  oculto: { n: 'Escondido', i: '👁', d: 'Escondido (Furtividade).' },
  marcado: { n: 'Marcado', i: '🎯', d: 'Marcado para a morte (Assassino) ou por um feitiço.' },
};
export const DEF_CONDS = { defesa: 2, postura: 2, guarda1: 1, guarda2: 2, ataquetotal: -1 };

// ------------------------------------------------------------------ magia
export const SCHOOLS = {
  criacao: { n: 'Criação', c: '#5fd67a', i: '✚' }, entropia: { n: 'Entropia', c: '#9a6cff', i: '☾' }, espirito: { n: 'Espírito', c: '#6ab8ff', i: '✧' },
  primal: { n: 'Primal', c: '#ff7a3a', i: '🔥' }, sangue: { n: 'Sangue', c: '#d0202a', i: '🩸' },
};
export const SCHOOL_FOCUS = { criacao: 'Criação', entropia: 'Entropia', espirito: 'Espírito', primal: 'Primal', sangue: 'Sangue' };
/** Dano de um feitiço pela descrição ("3d6 + Magia pontos de dano penetrante"). */
export function spellDamage(sp) {
  const t = String(sp?.text || '').replace(/\s+/g, ' ');
  const m = t.match(/(\d+d6)(?:\s*\+\s*(Magia|Vontade|\d+))?\s+(?:pontos\s+)?de dano( penetrante)?/i);
  if (!m) return null;
  return { d: m[1], plus: m[2] ? (/magia/i.test(m[2]) ? 'mag' : /vontade/i.test(m[2]) ? 'von' : +m[2]) : 0, pen: !!m[3] };
}
/** Cura de um feitiço ("recupera 1d6 + Magia pontos de Saúde"). */
export function spellHeal(sp) {
  const t = String(sp?.text || '').replace(/\s+/g, ' ');
  const m = t.match(/(\d+d6)(?:\s*\+\s*(Magia|Vontade|\d+))?\s+(?:pontos\s+)?(?:de\s+)?Saúde/i);
  if (!m || !/recupera|cura|restaura|ganha/i.test(t)) return null;
  return { d: m[1], plus: m[2] ? (/magia/i.test(m[2]) ? 'mag' : /vontade/i.test(m[2]) ? 'von' : +m[2]) : 0 };
}
/** Área em metros ("raio de 4 metros", "cone de 8 metros"). */
export function spellArea(sp) {
  const t = String(sp?.text || '').replace(/\s+/g, ' ');
  const r = t.match(/raio de (\d+) metros/i);
  if (r) return { geo: 'circle', len: +r[1] };
  const c = t.match(/cone(?: de)? (\d+) metros/i) || t.match(/(\d+) metros de comprimento e (\d+) metros de largura/i);
  if (c) return { geo: 'cone', len: +c[1] };
  return null;
}
/** Teste de resistência do feitiço → { ab, f } (primeira opção). */
export function spellTest(sp) {
  const m = String(sp?.test || '').match(/(ASTÚCIA|COMUNICAÇÃO|CONSTITUIÇÃO|DESTREZA|FORÇA|MAGIA|PERCEPÇÃO|VONTADE)\s*\(([^)]+)\)/i);
  if (!m) return null;
  const ab = AB.find((k) => norm(ABN[k]) === norm(m[1]));
  const f = m[2].split(/,| ou /)[0].trim().toLowerCase().replace(/(^|\s)([a-zà-ú])/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Com)\b/g, (w) => w.toLowerCase());
  return ab ? { ab, f } : null;
}

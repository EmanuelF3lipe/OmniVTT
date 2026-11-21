// Dragon Age RPG — animações do JB2A e sons do PSFX (os mesmos pacotes do D&D, em data/fx/jb2a e data/sfx/psfx),
// tocados pelo motor do dnd-fx.js. Cada feitiço do livro aponta para o efeito equivalente (Bola de Fogo → Fireball,
// Garra do Inverno → Ray of Frost, Relâmpago → Lightning Bolt, Cura → Cure Wounds, Drenar Vida → Toll the Dead…);
// sem equivalente, vale a escola (Primal fogo, Entropia necrótico, Espírito força, Criação luz, Sangue vermelho).
// As armas vão pelo nome (espada longa, machado de duas mãos, arco longo, besta…) e os ataques naturais das crias das
// trevas e demônios (garras, mordida, tentáculo, cauda) pelo tipo. Todos os clientes reagem à mesma mensagem do chat.
import { S, on, viewScene } from './net.js';
import { packFx as P } from './dnd-fx.js';
import { ageDice } from './da.js';
import { C, ensureDA, slug, spellHeal, spellArea } from './da-data.js';

const isDA = () => S.world?.system === 'dragonage';
// feitiço → [efeito do JB2A (nome da magia), tipo de dano para a cor, forma]
const SPELL = {
  'rajada-de-fogo': ['Burning Hands', 'fire', 'cone'], 'bola-de-fogo': ['Fireball', 'fire', 'area'], inferno: ['Wall Of Fire', 'fire', 'area'], 'armas-flamejantes': [null, 'fire', 'buff'],
  'garra-do-inverno': ['Ray Of Frost', 'cold', 'proj'], 'cone-de-frio': ['Cone Of Cold', 'cold', 'cone'], nevasca: ['Sleet Storm', 'cold', 'area'], 'armas-congelantes': [null, 'cold', 'buff'],
  choque: ['Witch Bolt', 'lightning', 'proj'], relampago: ['Lightning Bolt', 'lightning', 'proj'], 'corrente-de-relampagos': ['Chain Lightning', 'lightning', 'proj'], tempestade: ['Call Lightning', 'lightning', 'area'],
  'dominio-elemental': [null, 'fire', 'buff'], 'moldar-clima': ['Call Lightning', 'lightning', 'self'], 'moldar-ventos': ['Gust Of Wind', 'thunder', 'cone'], 'moldar-terra': ['Shatter', 'thunder', 'area'],
  'punho-de-pedra': [null, 'bludgeoning', 'rock'], 'armadura-de-pedra': ['Shield', 'force', 'self'], 'abraco-da-pedra': ['Black Tentacles', 'bludgeoning', 'target'], terremoto: ['Shatter', 'thunder', 'area'],
  fosso: ['Shatter', 'thunder', 'area'], 'passo-da-pedra': ['Misty Step', 'force', 'self'], petrificar: [null, 'bludgeoning', 'target'], 'furia-dos-elfos': ['Entangle', 'poison', 'target'], abrigo: ['Antilife Shell', 'force', 'self'],
  cura: ['Cure Wounds', 'healing', 'heal'], 'cura-em-grupo': ['Cure Wounds', 'healing', 'heal'], rejuvenescer: ['Cure Wounds', 'healing', 'heal'], 'rejuvenescimento-em-massa': ['Cure Wounds', 'healing', 'heal'],
  revigorar: ['Cure Wounds', 'healing', 'heal'], reviver: ['Cure Wounds', 'healing', 'heal'], 'protecao-da-vida': ['Shield', 'radiant', 'buff'],
  'ofensiva-heroica': ['Bless', 'radiant', 'buff'], 'aura-heroica': ['Bless', 'radiant', 'buff'], apressar: ['Bless', 'radiant', 'buff'], 'lume-magico': ['Dancing Lights', 'radiant', 'self'],
  graxa: ['Grease', null, 'area'], 'enxame-doloroso': ['Cloud Of Daggers', 'piercing', 'target'], fonte: ['Cure Wounds', 'healing', 'self'], 'fonte-magica': ['Cure Wounds', 'healing', 'self'],
  'glifo-de-paralisia': [null, 'force', 'glyph'], 'glifo-de-repulsao': [null, 'force', 'glyph'], 'glifo-de-vigilancia': [null, 'force', 'glyph'], 'glifo-de-preservacao': [null, 'radiant', 'glyph'], 'glifo-de-vedacao': [null, 'force', 'glyph'], 'glifo-da-neutralizacao': [null, 'force', 'glyph'],
  'convocar-fera': [null, 'force', 'self'], 'forma-de-animal-pequeno': [null, 'force', 'self'], 'forma-de-animal-grande': [null, 'force', 'self'], 'forma-de-criatura-feroz': [null, 'force', 'self'],
  'drenar-vida': ['Toll The Dead', 'necrotic', 'target'], 'sifao-da-morte': ['Toll The Dead', 'necrotic', 'target'], 'marca-do-espirito': ['Toll The Dead', 'necrotic', 'target'], 'marca-duradoura': ['Toll The Dead', 'necrotic', 'target'],
  horror: [null, 'psychic', 'fear'], 'pesadelo-desperto': [null, 'psychic', 'fear'], atordoar: [null, 'psychic', 'stun'], dormir: ['Sleep', 'psychic', 'area'], fraqueza: [null, 'necrotic', 'curse'], alucinacao: [null, 'psychic', 'fear'],
  'maldicao-da-vulnerabilidade': [null, 'necrotic', 'curse'], 'maldicao-da-aflicao': [null, 'necrotic', 'curse'], 'maldicao-da-desorientacao': [null, 'psychic', 'curse'], 'maldicao-da-mortalidade': ['Toll The Dead', 'necrotic', 'target'], 'maldicao-da-morte': ['Toll The Dead', 'necrotic', 'target'],
  'nuvem-da-morte': ['Fog Cloud', 'necrotic', 'area'], 'nuvem-entropica': ['Fog Cloud', 'necrotic', 'area'], miasma: ['Fog Cloud', 'poison', 'area'], 'magia-da-morte': [null, 'necrotic', 'buff'], decompor: [null, 'necrotic', 'target'], paralisar: [null, 'force', 'stun'], 'paralisia-em-massa': [null, 'force', 'area'],
  'reanimar-os-mortos': [null, 'necrotic', 'self'], 'bomba-ambulante': ['Toll The Dead', 'necrotic', 'target'], 'bomba-ambulante-virulenta': ['Toll The Dead', 'necrotic', 'target'],
  'rajada-arcana': ['Magic Missile', 'force', 'proj'], 'choque-de-mana': ['Eldritch Blast', 'force', 'proj'], 'drenar-mana': ['Eldritch Blast', 'psychic', 'proj'], 'explosao-mental': ['Thunderwave', 'force', 'burst'], 'explosao-telecinetica': ['Thunderwave', 'force', 'area'],
  'punho-do-criador': ['Arcane Hand', 'force', 'target'], 'campo-de-forca': ['Wall Of Force', 'force', 'target'], 'campo-de-repulsao': ['Thunderwave', 'force', 'burst'], 'escudo-magico': ['Shield', 'force', 'self'], 'escudo-arcano': ['Shield', 'force', 'self'], 'escudo-do-turvo': ['Shield', 'psychic', 'self'],
  'dissipar-magia': ['Antilife Shell', 'force', 'target'], 'protecao-antimagia': ['Antilife Shell', 'force', 'self'], 'explosao-antimagia': ['Antilife Shell', 'force', 'burst'], 'forca-de-feitico': [null, 'force', 'buff'], 'purificacao-de-mana': [null, 'force', 'burst'],
  levitar: ['Misty Step', 'force', 'target'], prender: ['Web', null, 'target'], 'prisao-esmagadora': ['Black Tentacles', 'force', 'target'], 'puxao-do-abismo': ['Black Tentacles', 'necrotic', 'target'], 'armas-telecineticas': [null, 'force', 'buff'], 'aura-de-poder': [null, 'force', 'buff'],
  'enviar-sonho': ['Sleep', 'psychic', 'target'], memoria: [null, 'psychic', 'target'], 'varinha-rabdomantica': ['Detect Magic', 'force', 'self'], 'roubo-de-pensamento': [null, 'psychic', 'fear'],
  'escravo-de-sangue': [null, 'necrotic', 'curse'], 'ferimento-de-sangue': ['Toll The Dead', 'necrotic', 'area'], hemorragia: ['Toll The Dead', 'necrotic', 'target'], 'sacrificio-de-sangue': ['Cure Wounds', 'necrotic', 'heal'], tortura: [null, 'psychic', 'curse'],
};
const SCHOOL = { criacao: ['abjuration', 'radiant'], entropia: ['necromancy', 'necrotic'], espirito: ['conjuration', 'force'], primal: ['evocation', 'fire'], sangue: ['necromancy', 'necrotic'] };
// armas do livro → chave do motor (nome em inglês do D&D)
const WEAPON = {
  'arco-curto': 'shortbow', 'arco-longo': 'longbow', besta: 'light-crossbow', maca: 'mace', martelo: 'warhammer', marreta: 'maul', alabarda: 'halberd', 'forcado-militar': 'glaive', glaive: 'glaive',
  'arma-improvisada': 'club', manopla: 'unarmed', punho: 'unarmed', cajado: 'quarterstaff', 'estrela-da-manha': 'morningstar', porrete: 'club', 'broquel-com-espinhos': 'unarmed', florete: 'rapier', 'main-gauche': 'dagger',
  adaga: 'dagger', 'espada-curta': 'shortsword', 'faca-de-arremesso': 'dagger', 'espada-bastarda': 'longsword', 'espada-de-duas-maos': 'greatsword', 'espada-longa': 'longsword', azagaia: 'javelin', lanca: 'spear', pique: 'pike',
  'lanca-de-justa': 'lance', 'lanca-montada': 'lance', 'lanca-montada-pesada': 'lance', 'machado-de-arremesso': 'handaxe', 'machado-de-batalha': 'battleaxe', 'machado-de-duas-maos': 'greataxe', machado: 'battleaxe', marreta2: 'maul',
};
const NATURAL = [[/garra|eviscer/i, 'claw'], [/mordida/i, 'bite'], [/tent[aá]culo/i, 'tentacle'], [/cauda/i, 'tail'], [/coice/i, 'hooves'], [/soco|punho/i, 'fist'], [/enrolar/i, 'slam'], [/l[aâ]mina no bra[çc]o/i, 'scimitar'], [/pedra|rocha/i, 'boulder'], [/marreta/i, 'maul'], [/porrete/i, 'club']];
const NAT_SPELL = [[/cuspe de fogo|rajada de fogo/i, 'Fire Bolt', 'fire'], [/cuspe c[aá]ustico|toque [aá]cido/i, null, 'acid'], [/rajada de corrup/i, 'Eldritch Blast', 'necrotic'], [/toque de dreno/i, 'Toll The Dead', 'necrotic'], [/lan[çc]a arcana/i, 'Eldritch Blast', 'force'], [/enxame/i, 'Cloud Of Daggers', 'piercing']];

const cellsBetween = (sc, a, b) => { const t1 = sc?.tokens[a], t2 = sc?.tokens[b]; return t1 && t2 ? Math.max(Math.abs(t1.x - t2.x), Math.abs(t1.y - t2.y)) : 6; };
const tokenOfActor = (sc, id) => (id && sc ? Object.values(sc.tokens).find((t) => t.actor === id)?.id : null);
const fake = (name, t, extra = {}) => ({ name: name || '', dmg: t ? [{ t }] : [], ...extra });

function weapon(k, from, to, hit, ft) {
  const nat = NAT_SPELL.find(([re]) => re.test(k.n || ''));
  if (nat) return P.spellAttack(fake(nat[1], nat[2], { atk: 'ranged' }), from, to, hit, ft);
  const key = WEAPON[slug(k.n)] || WEAPON[slug(String(k.n || '').split(' ')[0])] || NATURAL.find(([re]) => re.test(k.n || ''))?.[1] || (k.kind === 'ranged' ? 'shortbow' : 'longsword');
  const ranged = k.kind === 'ranged' && !['boulder'].includes(key) ? true : key === 'boulder';
  const gtype = /maca|martelo|marreta|porrete|cajado|punho|manopla|coice|soco|estrela/.test(slug(k.n || '')) ? 'bludgeoning' : /lanca|pique|azagaia|arco|besta|florete|adaga|mordida/.test(slug(k.n || '')) ? 'piercing' : 'slashing';
  P.weaponAttack({ kind: ranged ? 'ranged' : 'melee', n: key, wb: key, gtype, thrown: /arremesso|azagaia/.test(slug(k.n || '')) }, from, to, hit, ft);
}
function spell(k, from, to, ok, ft) {
  const sp0 = C().spells.find((s) => s.id === k.spell);
  const [jb, t0, shape] = SPELL[k.spell] || [null, null, 'target'];
  const [school, st] = SCHOOL[k.school] || ['evocation', 'force'];
  const t = t0 || st;
  const sp = fake(jb, t === 'healing' ? null : t, { school });
  // círculo da escola sob o conjurador, sempre
  if (from) P.castCircle({ school }, from);
  if (!ok) return;
  const at = to || from;
  setTimeout(() => {
    if (shape === 'heal' || spellHeal(sp0)) return P.healOn(jb ? sp : null, at, false);
    if (!at) return;
    if (shape === 'proj' && to && from) return P.spellAttack({ ...sp, atk: 'ranged' }, from, to, true, ft);
    if (shape === 'area' || shape === 'burst' || shape === 'cone') {
      const ar = spellArea(sp0);
      const lenFt = ((ar?.len || 4) / 2) * 5;
      return P.spellArea(jb ? sp : null, { geo: 'circle', len: lenFt, anchor: shape === 'burst' ? from || at : at }, from, t);
    }
    if (shape === 'rock') return P.weaponAttack({ kind: 'ranged', n: 'boulder', wb: 'boulder', gtype: 'bludgeoning' }, from || at, at, true, ft);
    if (shape === 'fear' || shape === 'curse' || shape === 'stun') return P.schoolMark({ school: shape === 'stun' ? 'enchantment' : shape === 'fear' ? 'illusion' : 'necromancy', name: jb || '' }, at);
    if (shape === 'buff' || shape === 'glyph' || shape === 'self') { if (jb) return P.spellOnTarget(sp, from, at, ft); return P.schoolMark({ school: shape === 'glyph' ? 'abjuration' : school }, at); }
    P.spellOnTarget(sp, from, at, ft);
  }, 450);
}
async function onChat(m) {
  if (!isDA() || !P.on()) return;
  const k = m.meta?.da;
  if (!k || !m.roll) return;
  const sc = viewScene();
  if (!sc || (k.scene && k.scene !== sc.id)) return;
  await ensureDA();
  const from = k.from || tokenOfActor(sc, k.actor);
  const ft = Math.max(5, cellsBetween(sc, from, k.to) * 5);
  if (k.k === 'atk' && k.to) {
    const hit = k.def == null || m.roll.total >= k.def;
    if (k.arcane) return P.spellAttack(fake('Eldritch Blast', 'force', { atk: 'ranged' }), from, k.to, hit, ft);
    return weapon(k, from, k.to, hit, ft);
  }
  if (k.k === 'spell') return spell(k, from, k.to, m.roll.total >= k.tn, ft);
  if (k.k === 'dmg' && k.heal && k.to) return P.healOn(null, k.to, false);
  if (k.k === 'test' && k.f === 'Cura' && m.roll.total >= 11) { const tg = S.targets[m.user]?.token; if (tg) P.healOn(null, tg, false); }
  void ageDice;
}
export function initDaFx() {
  on('chat', (m) => { onChat(m).catch(() => {}); });
}

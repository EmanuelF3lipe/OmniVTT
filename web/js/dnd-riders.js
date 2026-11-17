// D&D — recursos próprios de subclasse e "golpes ao acertar" (riders) que aparecem como botões no cartão do ataque.
// Cada golpe diz o custo (dado de superioridade, dado psiônico, Foco, Inspiração, uso diário), as opções (manobras,
// disparos arcanos, efeitos do Golpe Brutal/Astuto), o dano extra, a salvaguarda do alvo e se vale uma vez por turno
// ou por ataque. O clique gasta, rola o dano no alvo do ataque e/ou abre o cartão de salvaguarda.
import { S, send, isGM, canControl } from './net.js';
import { esc, toast } from './util.js';
import * as R from './dnd-rules.js';
import { derive, rollDamage, clsLvl } from './dnd.js';
import { I } from './dnd-icons.js';

const sg = R.sg;
const subOf = (d, cls, re) => (d.classes || []).some((c) => c.cls === cls && re.test(`${c.sub || ''} ${c.subName || ''}`));
const subLvl = (d, cls, re) => (subOf(d, cls, re) ? clsLvl(d, cls) : 0);
const STEPV = (lv, pairs) => pairs.reduce((v, [l, x]) => (lv >= l ? x : v), 0);

// ------------------------------------------------------------------ recursos de subclasse
/** Recursos que só algumas subclasses têm. Devolve { res: [...], info } para o derive. */
export function subclassRes(d, ed, pb, m) {
  const res = [], info = {};
  const bm = subLvl(d, 'fighter', /battle-?master/i);
  if (bm >= 3) {
    info.supDie = STEPV(bm, [[3, 8], [10, 10], [18, 12]]);
    res.push({ id: 'superiority', n: `Dados de Superioridade (d${info.supDie})`, max: STEPV(bm, [[3, 4], [7, 5], [15, 6]]), reset: 'short' });
  }
  const aa = subLvl(d, 'fighter', /arcane-?archer/i);
  if (aa >= 3) res.push({ id: 'arcaneshot', n: 'Disparo Arcano', max: 2, reset: 'short' });
  const rk = subLvl(d, 'fighter', /rune/i);
  if (rk >= 3) res.push({ id: 'giantsmight', n: 'Poder de Gigante', max: pb, reset: 'long' });
  const gs = subLvl(d, 'ranger', /gloom/i);
  if (gs >= 3 && ed === '2024') res.push({ id: 'dreadful', n: 'Golpe Pavoroso', max: Math.max(1, m.wis), reset: 'long' });
  const bs = subLvl(d, 'artificer', /battle-?smith/i);
  if (bs >= 9) res.push({ id: 'jolt', n: 'Choque Arcano', max: Math.max(1, m.int), reset: 'long' });
  const ab = subLvl(d, 'wizard', /abjur/i);
  if (ab >= 2 || (ab && ed === '2024')) res.push({ id: 'ward', n: 'Proteção Arcana (PV)', max: 2 * ab + m.int, reset: 'long', pool: 1 });
  return { res, info };
}

// ------------------------------------------------------------------ opções
const MANEUVERS = [
  ['Ataque de Desarme', 'Disarming Attack', 'O alvo larga um item que esteja segurando (FOR).', 'str'],
  ['Ataque Distrativo', 'Distracting Strike', 'O próximo ataque de outra criatura contra o alvo, antes do seu próximo turno, tem vantagem.', ''],
  ['Ataque Provocador', 'Goading Attack', 'O alvo tem desvantagem em ataques contra quem não for você até o fim do seu próximo turno (SAB).', 'wis'],
  ['Ataque Estendido', 'Lunging Attack', 'Alcance +1,5 m neste ataque.', ''],
  ['Ataque de Manobra', 'Maneuvering Attack', 'Um aliado usa a reação para se mover metade do deslocamento sem provocar ataques de oportunidade do alvo.', ''],
  ['Ataque Ameaçador', 'Menacing Attack', 'O alvo fica Amedrontado até o fim do seu próximo turno (SAB).', 'wis'],
  ['Ataque de Empurrão', 'Pushing Attack', 'Empurra o alvo (Grande ou menor) até 4,5 m (FOR).', 'str'],
  ['Ataque Abrangente', 'Sweeping Attack', 'Outra criatura a 1,5 m do alvo e ao seu alcance sofre o dado de dano (se o ataque a acertaria).', ''],
  ['Ataque de Rasteira', 'Trip Attack', 'O alvo (Grande ou menor) fica Caído (FOR).', 'str'],
  ['Contra-ataque', 'Riposte', 'Depois de um ataque inimigo errar você: reação para atacar, somando o dado ao dano.', ''],
  ['Ataque de Precisão', 'Precision Attack', 'Some o dado à jogada de ataque (use antes de saber se acertou; não soma ao dano).', '', true],
];
const SHOTS = [
  ['Flecha Banidora', 'Banishing Arrow', 'O alvo é banido para o Agrestia das Fadas até o fim do seu próximo turno (CAR).', 'cha', '', 0],
  ['Flecha Sedutora', 'Beguiling Arrow', '2d6 psíquico; o alvo fica Enfeitiçado por um aliado (SAB).', 'wis', 'psychic', 2],
  ['Flecha Explosiva', 'Bursting Arrow', '2d6 de energia nas criaturas a 3 m do alvo.', '', 'force', 2],
  ['Flecha Debilitante', 'Enfeebling Arrow', '2d6 necrótico; o alvo causa metade do dano com armas (CON).', 'con', 'necrotic', 2],
  ['Flecha Agarradora', 'Grasping Arrow', '2d6 de veneno; vinhas reduzem o deslocamento em 3 m e ferem quem se mover.', '', 'poison', 2],
  ['Flecha Perfurante', 'Piercing Arrow', 'Atravessa em linha de 9 m: dano da arma + 1d6 perfurante (DES metade).', 'dex', 'piercing', 1],
  ['Flecha Rastreadora', 'Seeking Arrow', 'Persegue um alvo visto no último minuto: dano da arma + 1d6 de energia (DES metade).', 'dex', 'force', 1],
  ['Flecha Sombria', 'Shadow Arrow', '2d6 psíquico; o alvo enxerga só a 1,5 m (SAB).', 'wis', 'psychic', 2],
];
const BRUTAL = [
  ['Golpe Contundente', 'Forceful Blow', 'O alvo é empurrado 4,5 m para longe; você pode avançar metade do deslocamento até ele sem provocar ataques de oportunidade.', 9],
  ['Golpe no Tendão', 'Hamstring Blow', 'O deslocamento do alvo cai 4,5 m até o início do seu próximo turno.', 9],
  ['Golpe Atordoador', 'Staggering Blow', 'O alvo tem desvantagem na próxima salvaguarda e não pode fazer ataques de oportunidade até o início do seu próximo turno.', 13],
  ['Golpe Demolidor', 'Sundering Blow', 'O próximo ataque de outra criatura contra o alvo, antes do seu próximo turno, tem +5.', 13],
];
const CUNNING = [
  ['Envenenar', 'Poison', 'Custa 1d6 do Furtivo. O alvo fica Envenenado por 1 minuto (CON; repete no fim de cada turno).', 'con', 5],
  ['Derrubar', 'Trip', 'Custa 1d6 do Furtivo. O alvo (Grande ou menor) fica Caído (DES).', 'dex', 5],
  ['Recuar', 'Withdraw', 'Custa 1d6 do Furtivo. Você se move metade do deslocamento sem provocar ataques de oportunidade.', '', 5],
  ['Atordoar', 'Daze', 'Custa 2d6 do Furtivo. No próximo turno o alvo só faz uma ação, ação bônus ou movimento (CON).', 'con', 14],
  ['Nocautear', 'Knock Out', 'Custa 6d6 do Furtivo. O alvo fica Inconsciente por 1 minuto ou até sofrer dano (CON).', 'con', 14],
  ['Ofuscar', 'Obscure', 'Custa 3d6 do Furtivo. O alvo fica Cego até o fim do seu próximo turno (DES).', 'dex', 14],
];

// ------------------------------------------------------------------ golpes ao acertar
/**
 * Golpes disponíveis para um ataque. c: { weapon, kind: 'melee'|'ranged', unarmed, spell, gtype, raging, conc }.
 * Cada item: { id, n, sub, cost:{res,n}, use (recurso de usos), dmg:[{d,t}], pick:[…], save:{ab,dc}, once:'turn'|'attack', slot }.
 */
export function hitRiders(a, D, c) {
  const d = a.data, ed = D.ed, pb = D.pb, m = D.m, out = [];
  const lv = (cls) => clsLvl(d, cls);
  const melee = (c.weapon && c.kind === 'melee') || c.unarmed;
  const wpn = c.weapon || c.unarmed;
  const wt = c.gtype || 'bludgeoning';
  const dc = (ab) => 8 + pb + (m[ab] || 0);
  // Paladino
  if (lv('paladin') >= 2 && melee) out.push({ id: 'smite', n: 'Golpe Divino', sub: 'espaço de magia', slot: 'smite', once: ed === '2024' ? 'turn' : 'attack' });
  if (lv('paladin') >= 11 && melee) out.push({ id: 'radiant', n: ed === '2024' ? 'Golpes Radiantes' : 'Golpe Divino Aprimorado', sub: '+1d8 radiante', dmg: [{ d: '1d8', t: 'radiant' }], once: 'attack' });
  // Guerreiro
  if (D.psiStrike && c.weapon) out.push({ id: 'psi', n: 'Golpe Psíquico', sub: `1d${D.psiDie}${sg(m.int)} energia`, cost: { res: 'psi', n: 1 }, dmg: [{ d: `1d${D.psiDie}${m.int ? sg(m.int) : ''}`, t: 'force' }], once: 'turn' });
  if (D.supDie && wpn) out.push({ id: 'maneuver', n: 'Manobra', sub: `d${D.supDie} de superioridade`, cost: { res: 'superiority', n: 1 }, dmg: [{ d: `1d${D.supDie}`, t: wt }], once: 'attack', pick: MANEUVERS.map(([n, en, t, ab, noDmg]) => ({ n, en, t, save: ab ? { ab, dc: dc(m.str >= m.dex ? 'str' : 'dex') } : null, noDmg })) });
  if (subLvl(d, 'fighter', /arcane-?archer/i) >= 3 && c.weapon && c.kind === 'ranged') {
    const big = lv('fighter') >= 18;
    out.push({ id: 'arcaneshot', n: 'Disparo Arcano', sub: '2 por descanso curto', cost: { res: 'arcaneshot', n: 1 }, once: 'turn', pick: SHOTS.map(([n, en, t, ab, ty, nd]) => ({ n, en, t, save: ab ? { ab, dc: dc('int') } : null, dmg: ty ? [{ d: `${big ? nd * 2 : nd}d6`, t: ty }] : null })) });
  }
  const rk = subLvl(d, 'fighter', /rune/i);
  if (rk >= 3 && wpn) out.push({ id: 'giantsmight', n: 'Poder de Gigante', sub: 'só com o Poder de Gigante ativo', dmg: [{ d: `1d${STEPV(rk, [[3, 6], [10, 8], [18, 10]])}`, t: wt }], once: 'turn' });
  // Bárbaro (em Fúria)
  if (c.raging && wpn) {
    const bl = lv('barbarian');
    if (subOf(d, 'barbarian', /zealot/i)) out.push({ id: 'divinefury', n: 'Fúria Divina', sub: `1d6+${Math.floor(bl / 2)}`, once: 'turn', pick: [{ n: 'Radiante', dmg: [{ d: `1d6+${Math.floor(bl / 2)}`, t: 'radiant' }] }, { n: 'Necrótico', dmg: [{ d: `1d6+${Math.floor(bl / 2)}`, t: 'necrotic' }] }] });
    if (subOf(d, 'barbarian', /berserker/i) && ed === '2024') out.push({ id: 'frenzy', n: 'Frenesi', sub: `${D.rage}d6 (com Ataque Imprudente)`, dmg: [{ d: `${D.rage}d6`, t: wt }], once: 'turn' });
    if (ed === '2024' && bl >= 9) out.push({ id: 'brutal', n: 'Golpe Brutal', sub: 'abre mão da vantagem do Imprudente', once: 'turn', pick: BRUTAL.filter((x) => bl >= x[3]).map(([n, en, t]) => ({ n, en, t, dmg: [{ d: bl >= 17 ? '2d10' : '1d10', t: wt }] })) });
  }
  // Clérigo: Golpe Abençoado / Golpe Divino de domínio
  const cl = lv('cleric');
  if ((ed === '2024' && cl >= 7) || (ed === '2014' && cl >= 8 && !subOf(d, 'cleric', /light|knowledge|arcana|grave|peace/i))) {
    if (wpn || c.spell) out.push({ id: 'divinestrike', n: 'Golpe Abençoado', sub: `+${cl >= 14 ? 2 : 1}d8, uma vez por turno`, once: 'turn', pick: ['radiant', 'necrotic', ...(ed === '2014' ? ['thunder', 'fire', 'cold', 'lightning', 'poison', 'psychic', wt] : [])].filter((x, i, A) => A.indexOf(x) === i).map((t) => ({ n: R.DMG[t] || t, dmg: [{ d: `${cl >= 14 ? 2 : 1}d8`, t }] })) });
  }
  // Patrulheiro
  if (subOf(d, 'ranger', /hunter/i) && lv('ranger') >= 3 && wpn) out.push({ id: 'colossus', n: 'Matador de Colossos', sub: 'alvo já ferido · +1d8', dmg: [{ d: '1d8', t: wt }], once: 'turn' });
  if (subOf(d, 'ranger', /gloom/i) && lv('ranger') >= 3 && wpn) {
    if (ed === '2024') out.push({ id: 'dreadful', n: 'Golpe Pavoroso', sub: '+2d6 psíquico', use: 'dreadful', dmg: [{ d: '2d6', t: 'psychic' }], once: 'turn' });
    else out.push({ id: 'ambush', n: 'Emboscador Temível', sub: 'só no 1º turno do combate · +1d8', dmg: [{ d: '1d8', t: wt }], once: 'turn' });
  }
  // Magias de concentração que somam dano
  if (wpn && /hunter'?s mark|marca do ca/i.test(d.conc || '')) out.push({ id: 'hmark', n: 'Marca do Caçador', sub: `+1d${lv('ranger') >= 20 && ed === '2024' ? 10 : 6}`, dmg: [{ d: `1d${lv('ranger') >= 20 && ed === '2024' ? 10 : 6}`, t: ed === '2024' ? 'force' : wt }], once: 'attack' });
  if ((wpn || c.spell) && /\bhex\b|maldi[cç][aã]o/i.test(d.conc || '')) out.push({ id: 'hex', n: 'Maldição (Hex)', sub: '+1d6 necrótico', dmg: [{ d: '1d6', t: 'necrotic' }], once: 'attack' });
  // Monge
  if (lv('monk') >= 5 && melee) out.push({ id: 'stun', n: 'Golpe Atordoante', sub: `1 ${ed === '2024' ? 'Foco' : 'Ki'} · CON CD ${dc('wis')}`, cost: { res: 'ki', n: 1 }, save: { ab: 'con', dc: dc('wis') }, t: 'O alvo fica Atordoado até o início do seu próximo turno; no sucesso, deslocamento pela metade e o próximo ataque contra ele tem vantagem.', once: ed === '2024' ? 'turn' : 'attack' });
  // Ladino 2024: Golpe Astuto
  if (ed === '2024' && lv('rogue') >= 5 && c.sneak) out.push({ id: 'cunning', n: 'Golpe Astuto', sub: 'troca dados do Furtivo por efeito', once: 'turn', pick: CUNNING.filter((x) => lv('rogue') >= x[4]).map(([n, en, t, ab]) => ({ n, en, t, save: ab ? { ab, dc: dc('dex') } : null })) });
  // Bruxo: Golpe Místico (invocação Eldritch Smite anotada nas características personalizadas)
  if (lv('warlock') >= 5 && c.weapon && D.pact && (d.custom || []).some((x) => /eldritch smite|golpe m[ií]stico/i.test(x.n || ''))) out.push({ id: 'esmite', n: 'Golpe Místico', sub: `espaço de Pacto · ${D.pact.lv + 1}d8 energia`, pact: true, dmg: [{ d: `${D.pact.lv + 1}d8`, t: 'force' }], t: 'Se o alvo for Enorme ou menor, fica Caído.', once: 'turn' });
  // Bardo do Colégio das Espadas: Floreio de Lâmina
  if (subOf(d, 'bard', /swords?/i) && lv('bard') >= 3 && c.weapon) out.push({ id: 'flourish', n: 'Floreio de Lâmina', sub: `1 Inspiração · d${D.inspDie}`, cost: { res: 'inspiration', n: 1 }, once: 'turn', pick: [['Floreio Defensivo', 'some o dado à CA até o início do seu próximo turno'], ['Floreio Cortante', 'o dado também atinge outra criatura a 1,5 m'], ['Floreio Móvel', 'empurra o alvo 1,5 m + o dado em metros']].map(([n, t]) => ({ n, t, dmg: [{ d: `1d${D.inspDie}`, t: wt }] })) });
  // Artífice Ferreiro de Batalha: Choque Arcano
  if (subLvl(d, 'artificer', /battle-?smith/i) >= 9 && c.weapon) out.push({ id: 'jolt', n: 'Choque Arcano', sub: `+${lv('artificer') >= 15 ? 4 : 2}d6 energia`, use: 'jolt', dmg: [{ d: `${lv('artificer') >= 15 ? 4 : 2}d6`, t: 'force' }], once: 'turn' });
  return out;
}

// ------------------------------------------------------------------ uso
export const turnKey = () => { const cb = S.world.combat; return cb?.active ? `${cb.round}:${cb.cur}` : null; };
/** Já usado neste ataque (ou neste turno, para os de "uma vez por turno" em combate)? */
export function riderUsed(actorId, rid, msgId, once) {
  const tk = turnKey();
  return S.world.chat.some((x) => { const k = x.meta?.dnd; return k && k.actor === actorId && k.rider === rid && (k.riderFor === msgId || (once === 'turn' && tk && k.turn === tk)); });
}
/** Botões do cartão de ataque. */
export function riderButtons(m, k) {
  return (k.riders || []).map((x) => (riderUsed(k.actor, x.id, m.id, x.once)
    ? `<small class="ok">${esc(x.n)} ✓</small>`
    : `<button data-drider="${m.id}" data-rid="${esc(x.id)}" title="${esc(`${x.n}${x.sub ? ` — ${x.sub}` : ''}${x.once === 'turn' ? ' (uma vez por turno)' : ''}`)}">${I.sparkle} ${esc(x.n)}${x.sub ? ` <small>${esc(x.sub)}</small>` : ''}</button>`)).join('');
}
/** Executa um golpe a partir do cartão do ataque m. */
export async function runRider(m, rid) {
  const k = m?.meta?.dnd;
  const a = S.world.actors[k?.actor];
  if (!a || !(isGM() || canControl(a))) return;
  const D = derive(a);
  const rd = hitRiders(a, D, k.ctx || {}).find((x) => x.id === rid);
  if (!rd) return toast('Este golpe não está disponível agora', 'err');
  if (riderUsed(a.id, rid, m.id, rd.once)) return toast(rd.once === 'turn' ? `${rd.n}: já usado neste turno` : `${rd.n}: já usado neste ataque`, 'err');
  const left = (id) => { const r = D.res.find((x) => x.id === id); return r ? r.max - r.used : 0; };
  if (rd.cost && left(rd.cost.res) < rd.cost.n) return toast(`${rd.n}: sem ${D.res.find((x) => x.id === rd.cost.res)?.n || 'recurso'} restante`, 'err');
  if (rd.use && left(rd.use) < 1) return toast(`${rd.n}: sem usos restantes`, 'err');
  if (rd.pact && (D.pact.n - (+a.data.pactUsed || 0)) < 1) return toast('Sem espaços de Pacto', 'err');
  let opt = null;
  if (rd.pick?.length) {
    const { cask } = await import('./cpr-ui.js');
    const ans = await cask(`<h3>${I.sparkle} ${esc(rd.n.toUpperCase())}</h3>${rd.sub ? `<p class="hint">${esc(rd.sub)}</p>` : ''}
      <div class="slotpick">${rd.pick.map((p, i) => `<button data-v="${i}"><b>${esc(p.n)}</b><small>${esc(p.t || '')}${p.save ? ` · ${R.ABS[p.save.ab]} CD ${p.save.dc}` : ''}${p.dmg ? ` · ${p.dmg.map((x) => `${x.d} ${R.DMG[x.t] || x.t}`).join(' + ')}` : ''}</small></button>`).join('')}</div>
      <div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
    if (!ans) return;
    opt = rd.pick[+ans.v];
  }
  // gasta
  const used = { ...(a.data.resUsed || {}) };
  if (rd.cost) used[rd.cost.res] = (+used[rd.cost.res] || 0) + rd.cost.n;
  if (rd.use) used[rd.use] = (+used[rd.use] || 0) + 1;
  if (rd.cost || rd.use) send('actor.set', { id: a.id, path: 'data.resUsed', value: used });
  if (rd.pact) send('actor.set', { id: a.id, path: 'data.pactUsed', value: (+a.data.pactUsed || 0) + 1 });
  const tag = { rider: rid, riderFor: m.id, turn: turnKey() };
  const label = opt ? `${rd.n}: ${opt.n}` : rd.n;
  const dmg = opt ? (opt.noDmg ? null : opt.dmg || rd.dmg) : rd.dmg;
  const save = opt?.save || rd.save;
  const crit = (m.roll.nat || 0) >= (k.crit || 20);
  const tgs = k.to ? [{ scene: k.scene, token: k.to, name: k.tname }] : [];
  if (dmg?.length) rollDamage(a, { n: label, dmg }, { crit, to: k.to, scene: k.scene, tname: k.tname, tag });
  // a salvaguarda é só do efeito (o dano extra vale de qualquer jeito): cartão separado
  if (save) send('chat', { actor: a.name, img: a.img || '', text: `${label}: salvaguarda de ${R.ABN[save.ab]} CD ${save.dc}.${opt?.t || rd.t ? ` ${opt?.t || rd.t}` : ''}`, meta: { dnd: { k: 'savecard', n: label, save, targets: tgs, actor: a.id, from: k.from || null, ...tag } } });
  else if (!dmg?.length) send('chat', { actor: a.name, img: a.img || '', text: `${a.name} usa ${label}.${opt?.t || rd.t ? ` ${opt?.t || rd.t}` : ''}${opt?.noDmg ? ` Role o d${D.supDie} e some ao ataque.` : ''}`, meta: { dnd: { actor: a.id, ...tag } } });
  if (dmg?.length && !save && (opt?.t || rd.t)) send('chat', { actor: a.name, img: a.img || '', text: `${label}: ${opt?.t || rd.t}`, meta: { dnd: { actor: a.id } } });
  const me = k.from;
  if (me) send('fx', { scene: k.scene, from: me, to: k.to || me, kind: `dnd:${rid}`.slice(0, 20) });
}

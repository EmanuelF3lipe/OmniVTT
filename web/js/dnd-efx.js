// D&D 5e — efeitos ativos na mesa: grava em actor.data.efx, pede ao Mestre quando o alvo é de outra pessoa, expira
// (concentração, turnos, combate) e reage a ataques, salvaguardas e movimento. O catálogo e as contas estão em dnd-effects.js.
import { S, on, send, isGM, canControl, viewScene } from './net.js';
import { esc, toast } from './util.js';
import * as R from './dnd-rules.js';
import * as E from './dnd-effects.js';
import { I } from './dnd-icons.js';
import { cask } from './cpr-ui.js';
import { derive, isDND, isDNDActor, dndOrder, myTarget, rollDamage, applyDamage, splitDamage, saveOk } from './dnd.js';

const say = (a, text, meta) => send('chat', { actor: a?.name || '', img: a?.img || '', text, meta });
const setA = (a, path, value) => send('actor.set', { id: a.id, path, value });

// ---------------------------------------------------------------- quem age
/** Mestres conectados, sempre na mesma ordem em todos os clientes. */
const gmsOn = () => Object.values(S.world?.users || {}).filter((u) => u.role === 'gm' && S.online.includes(u.id)).map((u) => u.id).sort();
/** Um só cliente faz as automações: o primeiro Mestre conectado; sem Mestre, o dono cuida do próprio ator. */
const leader = () => isGM() && (gmsOn()[0] ?? S.me.id) === S.me.id;
const handles = (a) => leader() || (!isGM() && !gmsOn().length && canControl(a));

/** Todos os tokens de um ator, em qualquer cena: [cena, token]. */
const allTokens = (a) => Object.entries(S.world.scenes).flatMap(([sid, sc]) => Object.values(sc.tokens).filter((t) => t.actor === a.id).map((t) => [sid, t]));
const findToken = (id) => { for (const [sid, sc] of Object.entries(S.world.scenes)) if (sc.tokens[id]) return { scene: sid, token: id, t: sc.tokens[id], a: S.world.actors[sc.tokens[id].actor] }; return null; };
const tgRef = (x) => ({ scene: x.scene, token: x.token, name: x.a?.name || x.t.name });
const setConds = (a, f) => { for (const [scene, t] of allTokens(a)) { const now = t.conds || [], next = f(now); if (next.join() !== now.join()) send('token.update', { scene, id: t.id, patch: { conds: next } }); } };

const combat = () => { const cb = S.world.combat; return cb?.active && cb.cur ? { cur: cb.cur, round: cb.round || 1, ids: dndOrder(cb).map((r) => r.c.id) } : null; };
const entOf = (actorId) => (S.world.combat?.list || []).find((c) => S.world.scenes[c.scene]?.tokens[c.token]?.actor === actorId)?.id || null;

// ---------------------------------------------------------------- gravar e encerrar
export const hasEffect = (a, k) => !!a?.data?.efx?.[k];
// encerramentos já pedidos e ainda não confirmados pelo servidor (evita avisar ou disparar duas vezes)
const gone = new Map();
const pending = (a, k) => { const e = a.data.efx?.[k]; return !e || gone.get(a.id + ':' + k) === e.at; };

/** Grava o efeito no ator. Devolve false se ele for imune. */
function write(a, e0) {
  if (a.kind === 'dmon' && e0.cond && (a.data.mon?.cimm || []).includes(e0.cond)) { say(a, `${a.name} é imune a ${R.CONDITIONS[e0.cond].n}: ${e0.n} não tem efeito.`); return false; }
  const old = a.data.efx?.[e0.k];
  const e = { ...e0, at: Date.now(), ...E.startTimer(e0.rounds, entOf(e0.by), combat()) };
  setA(a, `data.efx.${e.k}`, e);
  // Ajuda: os PV atuais sobem junto com o máximo
  const up = a.kind === 'dchar' ? (+e.m.hpMax || 0) - (+old?.m?.hpMax || 0) : 0;
  if (up > 0) setA(a, 'data.hp', { ...a.data.hp, cur: (+a.data.hp?.cur || 0) + up });
  if (e.cond) setConds(a, (c) => (c.includes(e.cond) ? c : [...c, e.cond]));
  return true;
}
/** Encerra efeitos de um ator. why: fim da frase do aviso (vazio = em silêncio). */
export function removeEffects(a, keys, why = '') {
  const L = keys.filter((k) => !pending(a, k)).map((k) => a.data.efx[k]);
  if (!L.length) return;
  const left = E.effectsOf(a.data).filter((e) => !L.includes(e));
  for (const e of L) { gone.set(a.id + ':' + e.k, e.at); setA(a, `data.efx.${e.k}`, null); }
  const hp = a.kind === 'dchar' ? L.reduce((s, e) => s + (+e.m.hpMax || 0), 0) : 0;
  if (hp) { const max = derive(a).hpMax - hp; if ((+a.data.hp?.cur || 0) > max) setA(a, 'data.hp', { ...a.data.hp, cur: max }); }
  const off = L.map((e) => e.cond).filter((c) => c && !left.some((e) => e.cond === c));
  if (off.length) setConds(a, (c) => c.filter((x) => !off.includes(x)));
  if (why) say(a, `${a.name}: ${L.map((e) => e.n).join(', ')} ${why}.`);
}
/** A condição foi tirada à mão: o efeito que a mantinha acaba junto. */
export const dropCondEffects = (a, cond) => a && removeEffects(a, E.effectsOf(a.data).filter((e) => e.cond === cond).map((e) => e.k));

/** Aplica um efeito a vários atores e conta no chat. Os que não são de quem conjurou vão num pedido ao Mestre. */
export function castEffect(a, e, actors) {
  if (!actors.length) return;
  const mine = actors.filter((x) => canControl(x)), other = actors.filter((x) => !canControl(x));
  if (other.length && !gmsOn().length) toast('O Mestre não está conectado: o efeito em outros personagens não foi aplicado', 'err');
  const d = E.describe(e);
  say(a, `✦ ${e.n} em ${actors.map((x) => x.name).join(', ')}${d ? `: ${d}` : ''}.`, { dnd: { efx: { e, to: other.map((x) => x.id) } } });
  for (const x of mine) write(x, e);
}

// ---------------------------------------------------------------- escolhas
/** Quem recebe uma magia benéfica. Devolve atores, ou null se cancelar. */
export async function pickTargets(a, name, many) {
  const tg = myTarget();
  const seen = new Set([a.id]), L = [a];
  const rank = (x) => (x.kind === 'dchar' ? 0 : x.owner ? 1 : 2);
  const near = Object.values(viewScene()?.tokens || {}).filter((t) => isGM() || !t.hidden).map((t) => S.world.actors[t.actor]).filter((x) => x && isDNDActor(x));
  for (const x of near.sort((p, q) => rank(p) - rank(q) || p.name.localeCompare(q.name))) if (!seen.has(x.id)) { seen.add(x.id); L.push(x); }
  if (L.length === 1) return L;
  // o alvo mirado só é o sugerido quando é um personagem (nunca o inimigo)
  const first = tg?.a?.kind === 'dchar' && L.includes(tg.a) ? tg.a : a;
  const tag = (x) => (x === a ? 'quem conjura' : x.kind === 'dchar' ? 'personagem' : 'criatura') + (tg?.a === x ? ' · mirado' : '');
  const ans = await cask(`<h3>${I.sparkle} ${esc(name)} — quem recebe?</h3>
    ${many ? `<div class="efxpick">${L.map((x, i) => `<label class="chk"><input type="checkbox" name="t${i}" ${x === first ? 'checked' : ''}><span>${esc(x.name)} <small>${tag(x)}</small></span></label>`).join('')}</div>`
    : `<div class="slotpick">${L.map((x, i) => `<button data-v="${i}" class="${x === first ? 'primary' : ''}"><b>${esc(x.name)}</b><small>${tag(x)}</small></button>`).join('')}</div>`}
    <div class="row">${many ? '<button data-v="ok" class="primary">Aplicar</button>' : ''}<span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
  if (!ans) return null;
  const r = many ? L.filter((_, i) => ans[`t${i}`]) : [L[+ans.v]];
  return r.length ? r : null;
}
/** Arma equipada de um ator (pergunta quando há mais de uma). Devolve o item, ou null. */
export async function pickWeapon(a, title, filter = null) {
  const L = (a.data.items || []).filter((i) => i.type === 'weapon' && i.equipped && (!filter || filter(i)));
  if (!L.length) { toast(`${a.name} não tem arma ${filter ? 'corpo a corpo ' : ''}equipada`, 'err'); return null; }
  if (L.length === 1) return L[0];
  const ans = await cask(`<h3>${I.sword} ${esc(title)} — qual arma?</h3><div class="slotpick">${L.map((w, i) => `<button data-v="${i}" class="${i ? '' : 'primary'}"><b>${esc(w.name)}</b></button>`).join('')}</div><div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
  return ans ? L[+ans.v] : null;
}
/** Prende o efeito a uma arma do alvo. Devolve o efeito, ou null se não houver arma ou cancelar. */
export async function bindWeapon(e, target) {
  const w = await pickWeapon(target, e.n);
  return w && { ...e, m: { ...e.m, w: e.m.w.map((x) => ({ ...x, wid: w.id, wn: w.name })) } };
}
/** Escolha própria do efeito (tipo de dano, atributo…). Devolve o valor, ou null se cancelar. */
export async function pickChoice(name, p) {
  const ans = await cask(`<h3>${esc(name)} — ${esc(p.label.toLowerCase())}</h3><div class="slotpick">${p.opts.map((o, i) => `<button data-v="${esc(o.v)}" class="${i ? '' : 'primary'}"><b>${esc(o.n)}</b></button>`).join('')}</div><div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
  return ans ? ans.v : null;
}

// ---------------------------------------------------------------- características
const FEATS = ['bladesong', 'giantsmight', 'sacredweapon', 'vowofenmity', 'psychicveil', 'rage', 'reckless', 'innate'];
/** Liga (ou desliga, se já ativo) o efeito de uma característica. 'off' = desligou · 'no' = não pode ·
 *  função = chame depois de gastar o recurso · null = a característica não deixa efeito. */
export async function featureToggle(a, D, key) {
  const fk = FEATS.find((x) => key === x || (x.length > 8 && key.endsWith(x)));
  if (!fk) return null;
  if (fk !== 'vowofenmity' && hasEffect(a, fk)) { removeEffects(a, [fk], 'acabou'); return 'off'; }
  const clsLvl = (c) => (a.data.classes || []).filter((k) => k.cls === c).reduce((s, k) => s + (+k.lvl || 0), 0);
  const armor = D.armor && { armor: D.armor.armor || R.ARMORS.find((x) => x.id === D.armor.base)?.type };
  const x = E.featureEffect(fk, { ...D, armor, clsLvl });
  if (!x) return null;
  if (x.no) { toast(x.no, 'err'); return 'no'; }
  let e = { ...x.e, by: a.id }, to = a;
  if (x.on === 'target') { to = myTarget()?.a; if (!to || to === a) { toast('Mire o alvo primeiro (T)', 'err'); return 'no'; } }
  if (x.weapon) { e = await bindWeapon(e, a); if (!e) return 'no'; }
  return () => castEffect(a, e, [to]);
}

// ---------------------------------------------------------------- reações
/** Dano automático (Booming Blade, Escudo de Fogo…): este cliente rola e aplica quando o resultado volta. */
const autoDamage = (by, n, dmg, tg) => rollDamage(by, { n, dmg: [dmg] }, { targets: [tg], magic: true, tag: { auto: true } });
const spend = (a, what) => a && handles(a) && removeEffects(a, E.effectsOf(a.data).filter((e) => e.once === what).map((e) => e.k));
const landed = (a, e) => { if (write(a, e)) say(a, `✦ ${a.name} fica sob ${e.n}: ${E.describe(e)}.`); };

function onAttack(m, k) {
  const tg = k.to && findToken(k.to), ta = tg?.a;
  spend(S.world.actors[k.actor], 'atk');
  if (!ta || !isDNDActor(ta)) return;
  spend(ta, 'def');
  if (!handles(ta) || !E.isHit(k, m.roll)) return;
  if (k.onhit) landed(ta, k.onhit);
  const from = k.kind === 'melee' && k.from && findToken(k.from);
  if (from?.a && isDNDActor(from.a)) for (const e of E.effectsOf(ta.data)) if (e.m.thorns && (!e.m.thorns.temp || +ta.data.hp?.temp > 0)) autoDamage(ta, e.n, e.m.thorns, tgRef(from));
}
function onSave(m, k) {
  const a = S.world.actors[k.actor];
  if (!a || !handles(a)) return;
  spend(a, 'save');
  const e = k.for && S.world.chat.find((x) => x.id === k.for)?.meta?.dnd?.onfail;
  if (e && !saveOk(m)) landed(a, e);
}
function onChat(m) {
  const k = m.meta?.dnd;
  if (!isDND() || !k) return;
  if (k.efx?.to?.length && leader()) for (const id of k.efx.to) { const x = S.world.actors[id]; if (x && isDNDActor(x) && k.efx.e?.k && k.efx.e.m) write(x, k.efx.e); }
  if (!m.roll) return;
  if (k.k === 'atk') onAttack(m, k);
  if (k.k === 'save') onSave(m, k);
  if (k.k === 'check') spend(S.world.actors[k.actor], 'chk');
  if (k.k === 'dmg' && k.auto && m.user === S.me?.id) for (const t of k.targets || []) { const x = findToken(t.token); if (x?.a) applyDamage(x.a, splitDamage(m), { card: m.id, tok: t.token, magic: true }); }
}
/** Um token andou: efeitos que castigam o movimento (Booming Blade). force = o Mestre arrastou com Alt (movimento forçado). */
function onMove({ id, force }) {
  if (!isDND() || force) return;
  const tg = findToken(id);
  if (!tg?.a || !handles(tg.a)) return;
  for (const e of E.effectsOf(tg.a.data)) {
    if (!e.m.move || pending(tg.a, e.k)) continue;
    removeEffects(tg.a, [e.k]);
    say(tg.a, `✦ ${tg.a.name} se moveu sob ${e.n}!`);
    autoDamage(S.world.actors[e.by] || tg.a, `${e.n} (movimento)`, e.m.move, tgRef(tg));
  }
}

// ---------------------------------------------------------------- fim dos efeitos
const DOWN = ['incapacitated', 'unconscious', 'paralyzed', 'stunned', 'petrified', 'dead'];
/** Confere todos os atores com efeitos: concentração perdida, 0 PV, armadura proibida. */
function reconcile() {
  if (!S.world || !isDND()) return;
  const now = Date.now();
  for (const a of Object.values(S.world.actors)) {
    const L = isDNDActor(a) ? E.effectsOf(a.data) : [];
    if (!L.length || !handles(a)) continue;
    const eq = (a.data.items || []).filter((i) => i.equipped && i.type === 'armor');
    const armor = eq.find((i) => i.armor !== 'shield');
    const keys = E.staleEffects(L, {
      casters: (id) => S.world.actors[id]?.data || null,
      down: +a.data.hp?.cur === 0 || allTokens(a).some(([, t]) => (t.conds || []).some((c) => DOWN.includes(c))),
      armor: armor ? { armor: armor.armor || R.ARMORS.find((x) => x.id === armor.base)?.type } : null,
      shield: eq.find((i) => i.armor === 'shield') || null,
    });
    // fora de combate, o que dura uma rodada some depois de um minuto
    if (!S.world.combat?.active) for (const e of L) if (e.rounds > 0 && e.rounds <= 2 && now - e.at > 60000 && !keys.includes(e.k)) keys.push(e.k);
    removeEffects(a, keys, 'acabou');
  }
}
let timer = 0;
const later = () => { clearTimeout(timer); timer = setTimeout(reconcile, 200); };

let turn = null, fighting = false;
function onCombat() {
  if (!S.world) return;
  const cb = combat(), was = fighting, first = turn === null;
  const key = cb ? `${cb.cur}:${cb.round}` : '';
  fighting = !!S.world.combat?.active;
  if (key === turn && was === fighting) return;
  turn = key;
  if (first || !isDND()) return;
  for (const a of Object.values(S.world.actors)) {
    const L = isDNDActor(a) ? E.effectsOf(a.data) : [];
    if (!L.length || !handles(a)) continue;
    if (was && !fighting) { removeEffects(a, E.endedBy(L, 'combat'), 'acabou com o combate'); continue; }
    if (!cb) continue;
    const r = E.tick(L, cb, entOf);
    for (const [k, v] of Object.entries(r.set)) setA(a, `data.efx.${k}`, { ...a.data.efx[k], ...v });
    removeEffects(a, r.drop, 'acabou');
    if (entOf(a.id) !== cb.cur) continue;
    const temp = Math.max(0, ...L.filter((e) => !r.drop.includes(e.k)).map((e) => +e.m.turnTemp || 0));
    if (temp > (+a.data.hp?.temp || 0)) { setA(a, 'data.hp', { ...a.data.hp, temp }); say(a, `${a.name} ganha ${temp} PV temporários no início do turno.`); }
  }
}

// ---------------------------------------------------------------- tela
/** Etiquetas dos efeitos ativos (HUD e ficha). ctl = pode encerrar. */
export const efxChips = (a, ctl) => E.effectsOf(a?.data).map((e) => {
  const t = `${e.n} — ${E.describe(e)}${e.left ? ` · ${e.left} rodada(s)` : ''}${ctl ? ' · clique para encerrar' : ''}`;
  return `<button class="efxchip ${e.by && e.by !== a.id ? 'ext' : ''}" ${ctl ? `data-act="efxdel" data-efxdel="${esc(e.k)}"` : 'disabled'} title="${esc(t)}">✦ <span>${esc(e.n)}</span>${e.left ? `<small>${+e.left}</small>` : ''}${ctl ? I.x : ''}</button>`;
}).join('');
/** Texto curto por cima do token: ícones das condições e nomes de até dois efeitos. */
export function tokenBadge(t, a) {
  const ef = E.effectsOf(a?.data).filter((e) => !e.cond);
  return [...(t.conds || []).map((c) => R.CONDITIONS[c]?.i || c), ...ef.slice(0, 2).map((e) => `✦${e.n}`), ef.length > 2 ? `+${ef.length - 2}` : ''].filter(Boolean).join(' ');
}

export function initEfx() {
  on('chat', onChat);
  on('tokenMove', onMove);
  on('actor', (id, path) => { if (path.startsWith('data')) later(); });
  on('actorDeleted', later);
  on('tokens', later);
  on('combat', onCombat);
  on('reset', () => { turn = null; gone.clear(); onCombat(); later(); });
  setInterval(reconcile, 20000);
}

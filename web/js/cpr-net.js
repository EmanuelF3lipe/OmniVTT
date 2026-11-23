// CYBERPUNK RED — a Rede. Arquiteturas NET com RAMIFICAÇÕES (geradas pelas tabelas do livro ou
// montadas pelo Mestre numa janela própria), Habilidades de Interface, programas, Black ICE e Demônios
// (encontro, iniciativa, ataques e efeitos), Ações NET por turno, desconexão segura e insegura, e a
// calculadora de custo para comprar uma arquitetura.
// O estado vive em world.ops.net e qualquer participante altera (net.set), porque o netrunner age no
// próprio turno. Testes opostos usam duas rolagens do servidor ligadas por um id.
// Cada andar tem `parent` (o andar de cima): o andar 1 tem parent null; um ramo é um andar com irmãos.
import { S, on, send, isGM, canControl, viewScene } from './net.js';
import { $, esc, clamp, toast, randomId } from './util.js';
import { ARCH_DIFF, LOBBY, FLOORS, ICE, ICE_BY, DEMONS, PROGRAMS, INTERFACE_ABILITIES } from './cpr-data.js';
import { ARCH_BUY, DEFENSES, DEFENSE_DV_COST } from './cpr-catalog.js';
import { isCPR, isCPRPerson as isCPRActor, derived, roll, tokConds, directDamage } from './cpr.js';
import { cprFx, cprFxAll } from './cpr-fx.js';
import { cwin, cwinGet } from './cpr-ui.js';

const ICON = { asp: '🐍', giant: '👣', hellhound: '🐺', kraken: '🐙', liche: '💀', raven: '🐦', scorpion: '🦂', skunk: '🦨', wisp: '👁', dragon: '🐉', killer: '⚔', sabertooth: '🐯', imp: '😈', efreet: '🔥', balron: '👹' };
const KIND = { pass: ['SENHA', '🔒'], file: ['ARQUIVO', '🗎'], ctrl: ['NÓ DE CONTROLE', '⎔'], ice: ['BLACK ICE', '◆'], empty: ['VAZIO', '·'] };
const BR = 'ABCDEFGHIJKLMNOP';

// --------------------------------------------------------------- estado
const net = () => structuredClone(S.world.ops?.net || { archs: {}, runners: {} });
function save(n, fx) {
  if (fx) n.fx = { ...fx, t: Date.now() };
  for (const ar of Object.values(n.archs || {})) norm(ar);
  S.world.ops = { ...(S.world.ops || {}), net: n }; // otimista
  send('net.set', { net: n });
}
const dN = (s, n = 1) => { let t = 0; for (let i = 0; i < n; i++) t += 1 + Math.floor(Math.random() * s); return t; };
const runnerActors = () => Object.values(S.world.actors).filter((a) => isCPRActor(a) && derived(a).iface > 0 && (isGM() || canControl(a)));
const allRunners = () => Object.values(S.world.actors).filter((a) => isCPRActor(a) && derived(a).iface > 0);
const tokenOf = (a) => Object.values(viewScene()?.tokens || {}).find((t) => t.actor === a.id);
const DEMON_BY = Object.fromEntries(DEMONS.map((d) => [d.id, d]));
/** Black ICE ou Demônio (os demônios usam a Interface em tudo e não têm PER/SPD: sempre percebem). */
const iceDef = (x) => ICE_BY[x.id] || (DEMON_BY[x.id] ? { ...DEMON_BY[x.id], per: DEMON_BY[x.id].iface, spd: 99, atk: DEMON_BY[x.id].iface, def: DEMON_BY[x.id].iface, demon: true, d: `Demônio: Interface ${DEMON_BY[x.id].iface}, ${DEMON_BY[x.id].actions} Ações NET, Valor de Combate ${DEMON_BY[x.id].combat}. Opera os Nós de Controle; sabe sempre onde você está.` } : { name: x.id, per: 2, spd: 2, atk: 2, def: 2, rez: 10 });
const iceName = (x) => iceDef(x).name;

// ---------------------------------------------------------- árvore de andares
/** Arquiteturas antigas (lineares) ganham `parent` em cadeia. */
function norm(ar) {
  if (!ar?.floors) return ar;
  if (ar.floors.some((f) => !('parent' in f))) ar.floors.forEach((f, i) => { if (!('parent' in f)) f.parent = i ? ar.floors[i - 1].uid : null; });
  return ar;
}
const kids = (ar, uid) => ar.floors.filter((f) => (f.parent ?? null) === (uid ?? null));
const fby = (ar, uid) => ar.floors.find((f) => f.uid === uid);
function depthOf(ar, f) { let d = 0; while (f) { d++; f = fby(ar, f.parent); } return d; }
const maxDepth = (ar) => Math.max(0, ...ar.floors.map((f) => depthOf(ar, f)));
const isBottom = (ar, f) => f && !kids(ar, f.uid).length && depthOf(ar, f) === maxDepth(ar);
function subtree(ar, uid) { const out = [uid]; for (const k of kids(ar, uid)) out.push(...subtree(ar, k.uid)); return out; }
/** Posições do desenho: linha = profundidade; o ramo mais longo segue na mesma coluna. */
function layout(ar) {
  norm(ar);
  const h = {};
  const height = (f) => (h[f.uid] ??= 1 + Math.max(0, ...kids(ar, f.uid).map(height)));
  const pos = {}; let next = 0;
  const walk = (f, col, row) => {
    pos[f.uid] = { col, row };
    const ks = kids(ar, f.uid).sort((a, b) => height(b) - height(a));
    ks.forEach((k, i) => walk(k, i === 0 ? col : ++next, row + 1));
  };
  for (const r of kids(ar, null).sort((a, b) => height(b) - height(a))) walk(r, next === 0 && !Object.keys(pos).length ? 0 : ++next, 0);
  return { pos, cols: next + 1, rows: maxDepth(ar) };
}
// ------------------------------------------- o que o netrunner sabe de cada andar
// 0 = não sabe que existe · 1 = sabe que existe ("?") · 2 = sabe o tipo · 3 = visto por inteiro.
// Andares visitados (ou revelados pelo Mestre) = 3; o scan grava `scanned` (1–3, conforme `ar.scanShow`);
// os andares logo abaixo de quem está conectado aparecem como "?" (dá para ver as portas).
export const SCAN_SHOW = { 1: 'Só que os andares existem (?)', 2: 'O tipo de cada andar', 3: 'Tudo (tipo e Black ICE)' };
const scanRows = (ar) => (ar.scan?.length ? ar.scan : defaultScan(ar.diff)).slice().sort((a, b) => a[0] - b[0]);
function defaultScan(diff) { const dv = ARCH_DIFF[diff]?.[1] || 8; return [[dv, 2], [dv + 2, 3], [dv + 4, 5], [dv + 6, 0]]; }
/** Quantos andares um resultado de scan revela (0 = todos; null = falhou). */
function scanFloors(ar, total) { let got = null; for (const [min, fl] of scanRows(ar)) if (total >= min) got = fl; return got; }
/** Nível de conhecimento de cada andar para quem olha (o Mestre vê tudo). */
function knowMap(n, ar) {
  const k = {};
  if (isGM()) { for (const f of ar.floors) k[f.uid] = 3; return k; }
  for (const f of ar.floors) k[f.uid] = f.revealed ? 3 : f.scanned || 0;
  for (const [id, r] of Object.entries(n.runners || {})) {
    if (r.arch !== ar.id || !canControl(S.world.actors[id] || {})) continue;
    for (const f of kids(ar, r.at ?? null)) k[f.uid] = Math.max(k[f.uid], 1);
  }
  // quem sabe de um andar sabe que há um caminho até ele
  for (const f of ar.floors) if (k[f.uid]) for (let p = fby(ar, f.parent); p; p = fby(ar, p.parent)) k[p.uid] = Math.max(k[p.uid], 1);
  return k;
}
/** Arquitetura só com os andares conhecidos (o desenho do jogador não entrega o resto). */
const knownArch = (ar, k) => ({ ...ar, floors: ar.floors.filter((f) => k[f.uid]) });
/** Arquitetura visível para jogadores? (antigas, sem o campo, continuam visíveis) */
const archVisible = (ar) => ar.visible !== false;
/** Distância (m) do token do netrunner ao ponto de acesso mais perto da arquitetura na cena (null = sem ponto). */
function accessDist(a, archId) {
  const sc = viewScene();
  const aps = Object.values(sc?.tokens || {}).filter((t) => t.net === archId && (isGM() || !t.hidden));
  if (!aps.length) return null;
  const me = tokenOf(a);
  if (!me) return Infinity;
  return Math.min(...aps.map((t) => Math.max(Math.abs(t.x - me.x), Math.abs(t.y - me.y)) * 2));
}

// ------------------------------------------- dica de Black ICE / Demônio (mouse em cima)
const iceAttr = (x) => `data-ice="${esc(x.id)}"`;
function iceTipHTML(id) {
  const ice = ICE_BY[id], dem = DEMON_BY[id];
  if (!ice && !dem) return '';
  const st = (k, v) => `<span><i>${k}</i><b>${v}</b></span>`;
  if (dem) return `<div class="it-h"><span>${ICON[id] || '😈'}</span><b>${esc(dem.name)}</b><small>DEMÔNIO</small></div>
    <div class="it-s">${st('INTERFACE', dem.iface)}${st('AÇÕES', dem.actions)}${st('REZ', dem.rez)}${st('COMBATE', dem.combat)}</div>
    <p>Opera os Nós de Controle e as defesas da arquitetura. Sempre sabe onde você está: entra em ação assim que você chega ao andar. Ataca com Zap (1d6 de dano cerebral).</p>`;
  return `<div class="it-h"><span>${ICON[id] || '◆'}</span><b>${esc(ice.name)}</b><small>${ice.cls === 'apr' ? 'ANTIPROGRAMA' : 'ANTIPESSOAL'}</small></div>
    <div class="it-s">${st('PER', ice.per)}${st('SPD', ice.spd)}${st('ATK', ice.atk)}${st('DEF', ice.def)}${st('REZ', ice.rez)}</div>
    <p>${esc(ice.d || '')}</p>${ice.icon ? `<p class="it-i">${esc(ice.icon)}</p>` : ''}`;
}
function initIceTip() {
  let tip = null;
  const hide = () => tip?.classList.remove('show');
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest?.('[data-ice]');
    if (!el) return hide();
    const html = iceTipHTML(el.dataset.ice);
    if (!html) return hide();
    if (!tip) { tip = document.createElement('div'); tip.id = 'icetip'; document.body.appendChild(tip); }
    tip.innerHTML = html;
    tip.classList.add('show');
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8;
    if (y < 6) y = r.bottom + 8;
    tip.style.left = `${clamp(x, 6, innerWidth - w - 6)}px`; tip.style.top = `${clamp(y, 6, innerHeight - h - 6)}px`;
  });
  document.addEventListener('scroll', hide, true);
}

/** Layout e conhecimento de quem olha (o jogador só vê o desenho do que conhece). */
function viewOf(n, ar) { const k = knowMap(n, ar); return { k, L: isGM() ? layout(ar) : layout(knownArch(ar, k)) }; }
const floorName = (ar, f, L = layout(ar)) =>`${String(depthOf(ar, f)).padStart(2, '0')}${L.pos[f.uid]?.col ? BR[L.pos[f.uid].col - 1] : ''}`;

// ------------------------------------------------------------- geração
function parseFloor(code, dv) {
  if (!code) return { kind: 'empty' };
  const [k, v] = code.split(':');
  if (['pass', 'file', 'ctrl'].includes(k)) return { kind: k, dv: v ? +v : dv };
  return { kind: 'ice', ice: code.split(',').map((id) => ({ uid: randomId(6), id, rez: ICE_BY[id].rez, state: 'lurk' })) };
}
/**
 * Passo 1 do livro: 3d6 andares; 1d10 ≥ 7 = um ramo (rola de novo para outro). Ramos só depois do 2º andar
 * do ramo principal, que é sempre o mais longo (o "último andar", onde se deixa o Vírus).
 * Passo 2: andares 1 e 2 na tabela de Lobby; os demais na tabela da dificuldade, sem repetir Programa/Senha.
 */
export function generateArch(name, diff) {
  const [, dv] = ARCH_DIFF[diff];
  const total = dN(6, 3);
  let b = 0; while (dN(10) >= 7 && b < 6) b++;
  let lens = Array.from({ length: b }, () => 1 + Math.floor(Math.random() * 3));
  const ok = () => { const main = total - lens.reduce((s, x) => s + x, 0); return main >= 4 && lens.every((l) => l + 2 < main); };
  while (lens.length && !ok()) { const i = lens.indexOf(Math.max(...lens)); if (lens[i] > 1) lens[i]--; else lens.splice(i, 1); }
  const mainLen = total - lens.reduce((s, x) => s + x, 0);
  const floors = [];
  const mk = (parent) => { const f = { uid: randomId(6), parent, label: '', desc: '', revealed: false }; floors.push(f); return f; };
  const main = [];
  for (let i = 0; i < mainLen; i++) main.push(mk(i ? main[i - 1].uid : null));
  for (const len of lens) {
    const p = 1 + Math.floor(Math.random() * Math.max(1, mainLen - len - 2)); // abaixo do andar p+1 (≥ 2)
    let par = main[Math.min(p, mainLen - 2)].uid;
    for (let i = 0; i < len; i++) par = mk(par).uid;
  }
  const ar = { id: randomId(8), name: name || 'Arquitetura', diff, floors, branches: lens.length };
  const seen = new Set();
  for (const f of [...floors].sort((x, y) => depthOf(ar, x) - depthOf(ar, y))) {
    let code;
    for (let t = 0; t < 12; t++) {
      code = depthOf(ar, f) <= 2 ? LOBBY[dN(6)] : FLOORS[diff][dN(6, 3)];
      const key = code.startsWith('file') || code.startsWith('ctrl') ? '' : code; // arquivos e nós podem repetir
      if (!key || !seen.has(key)) { if (key) seen.add(key); break; }
    }
    Object.assign(f, parseFloor(code, dv));
  }
  return ar;
}

// ------------------------------------------------------- testes da Rede
function check(a, act, label, dv, ctx = {}, bonus = 0) {
  const D = derived(a);
  roll(a, { label: `${label}${dv != null ? ` (DV ${dv})` : ''}`, expr: `1d10+${D.iface + bonus}`, mode: 'cpr', meta: { nc: { act, dv, actor: a.id, ...ctx } } });
}
function pair(aRoll, bRoll, ctx) {
  const id = randomId(10);
  roll(aRoll.actor, { label: aRoll.label, expr: aRoll.expr, mode: 'cpr', meta: { np: { id, side: 'a', ...ctx } } });
  roll(bRoll.actor || null, { label: bRoll.label, expr: bRoll.expr, mode: 'cpr', meta: { np: { id, side: 'b', ...ctx } } });
}
const bonusOf = (a, key) => (a.data.net?.programs || []).filter((p) => p.active && !p.destroyed).reduce((s, p) => s + ((PROGRAMS.find((x) => x.id === p.id)?.bonus || {})[key] || 0), 0);
function spend(n, actorId, cost = 1) {
  const r = n.runners[actorId];
  if (!r) return false;
  if ((r.actions ?? 0) < cost && !isGM()) { toast('Sem Ações NET neste turno (use ↺ no início do seu turno)', 'err'); return false; }
  r.actions = Math.max(0, (r.actions ?? 0) - cost);
  return true;
}
const findIce = (n, archId, uid) => {
  const ar = n.archs[archId];
  for (const f of ar?.floors || []) for (const x of f.ice || []) if (x.uid === uid) return { ar, f, x };
  return null;
};
/** Runner antigo (depth) → posição por andar. */
function runnerAt(n, r) {
  if (!r) return null;
  const ar = norm(n.archs[r.arch]);
  if (r.at === undefined && ar) { let f = null; for (let i = 0; i < (r.depth || 0); i++) f = kids(ar, f?.uid ?? null)[0] || f; r.at = f?.uid ?? null; delete r.depth; }
  return r.at ? fby(ar, r.at) : null;
}

// =========================================================== ações NET
function connect(a, archId) {
  const n = net();
  n.runners[a.id] = { arch: archId, at: null, actions: derived(a).netActions - 1, cloak: 0, slideUsed: false, actionPen: 0, stuck: 0 };
  save(n, { kind: 'open', uid: archId });
  tokConds(a, ['NET']);
  send('chat', { actor: a.name, img: a.img || '', text: `conecta-se à arquitetura ${n.archs[archId].name} (Ação NET).` });
}
/** Desconecta. Insegura: sofre o efeito de todo Black ICE ativo que não foi derrubado. */
export function jackOut(a, unsafe = false, quiet = false) {
  const n = net();
  const r = n.runners[a.id];
  if (!r) return;
  const ar = n.archs[r.arch];
  const active = [];
  for (const f of ar?.floors || []) for (const x of f.ice || []) if (x.state === 'active' && x.target === a.id) active.push(x);
  if (unsafe) for (const x of active) if (!iceDef(x).demon) iceEffect(a, x, n, `desconexão insegura — ${iceName(x)}`);
  // desconectar redefine a arquitetura: os ICE voltam à espreita, senhas fecham, Nós de Controle se perdem
  for (const f of ar?.floors || []) { if (f.kind === 'pass') f.open = false; if (f.ctrlBy === a.name) f.ctrlBy = ''; for (const x of f.ice || []) if (x.target === a.id) { x.state = x.rez > 0 ? 'lurk' : 'derez'; x.target = null; } }
  delete n.runners[a.id];
  save(n, { kind: 'out', uid: r.arch });
  tokConds(a, [], ['NET']);
  if (!quiet) send('chat', { actor: a.name, img: a.img || '', text: unsafe ? `é ARRANCADO da Rede (desconexão insegura)${active.length ? `: sofre o efeito de ${active.map(iceName).join(', ')}` : ''}.` : 'desconecta-se com segurança (Ação NET). A arquitetura redefine as defesas e você perde os Nós de Controle.' });
}
/** Desce para um andar logo abaixo (num ramo, escolhe qual). Senha fechada bloqueia; Black ICE testa Velocidade. */
function goDown(a, toUid) {
  const n = net();
  const r = n.runners[a.id], ar = norm(n.archs[r.arch]);
  const cur = runnerAt(n, r);
  if (cur?.kind === 'pass' && !cur.open) return toast('A senha deste andar bloqueia o caminho: use Backdoor', 'err');
  if (r.stuck) return toast('Preso (Kraken/Superglue): não pode avançar agora', 'err');
  const opts = kids(ar, cur?.uid ?? null);
  if (!opts.length) return toast('Não há andar abaixo deste', 'err');
  const f = toUid ? opts.find((x) => x.uid === toUid) : opts.length === 1 ? opts[0] : null;
  if (!f) return toast('Escolha qual ramo abrir', 'err');
  r.at = f.uid;
  f.revealed = true;
  save(n, { kind: 'open', uid: f.uid });
  for (const x of (f.ice || []).filter((z) => z.state === 'lurk')) {
    const ice = iceDef(x);
    if (ice.demon) { // demônios sempre sabem: entram em ação direto
      const n2 = net(); const h = findIce(n2, r.arch, x.uid); h.x.state = 'active'; h.x.target = a.id; save(n2, { kind: 'ice', uid: x.uid });
      send('chat', { text: `😈 O demônio ${ice.name} já sabia de ${a.name}: entra na iniciativa.` });
      continue;
    }
    const D = derived(a);
    pair(
      { actor: a, label: `Encontro: Interface + Velocidade (${D.iface}+${bonusOf(a, 'speed')})`, expr: `1d10+${D.iface + bonusOf(a, 'speed')}` },
      { label: `${ice.name}: Velocidade ${ice.spd}`, expr: `1d10+${ice.spd}` },
      { act: 'encounter', arch: r.arch, ice: x.uid, runner: a.id },
    );
  }
}
function goUp(a) {
  const n = net();
  const r = n.runners[a.id];
  const cur = runnerAt(n, r);
  if (!cur) return;
  r.at = cur.parent ?? null;
  save(n);
}

// ------------------------------------------------- resolução das rolagens
function resolveCheck(m) {
  const k = m.meta.nc, a = S.world.actors[k.actor];
  if (!a) return;
  const ok = k.dv == null || m.roll.total > k.dv;
  const n = net();
  const r = n.runners[a.id];
  const ar = r && norm(n.archs[r.arch]);
  const f = ar && fby(ar, k.floor);
  switch (k.act) {
    case 'backdoor': if (ok && f) { f.open = true; save(n, { kind: 'unlock', uid: f.uid }); } else save(n, { kind: 'fail', uid: k.floor }); break;
    case 'eyedee': if (ok && f) { f.known = true; save(n, { kind: 'ok', uid: f.uid }); } break;
    case 'control': if (ok && f) { f.ctrlBy = a.name; f.ctrlDv = m.roll.total; save(n, { kind: 'ok', uid: f.uid }); } break;
    case 'cloak': if (r) { r.cloak = m.roll.total; save(n); } break;
    case 'pathfinder': {
      if (!ar) break;
      // tabela do Mestre: resultado → quantos andares (0 = todos). Revela abaixo da posição, em todos os ramos;
      // uma Senha com DV maior que o resultado esconde o que há depois dela.
      const want = scanFloors(ar, m.roll.total);
      if (want == null) { save(n, { kind: 'fail', uid: r.arch }); send('chat', { actor: a.name, img: a.img || '', text: 'o scan não encontra nada além do andar atual.' }); break; }
      const lvl = ar.scanShow || 1;
      let shown = 0;
      const q = [...kids(ar, r.at ?? null)];
      while (q.length && (want === 0 || shown < want)) {
        const fl = q.shift();
        fl.scanned = Math.max(fl.scanned || 0, lvl); shown++;
        if (fl.kind === 'pass' && (fl.dv || 0) > m.roll.total) continue;
        q.push(...kids(ar, fl.uid));
      }
      save(n, { kind: 'scan', uid: r.arch });
      send('chat', { actor: a.name, img: a.img || '', text: `o scan mapeia ${shown} andar(es) abaixo${want === 0 && !q.length ? ' — a arquitetura inteira daqui para baixo' : ''}${ar.floors.some((x) => kids(ar, x.uid).length > 1 && x.scanned) ? ' · há ramificações' : ''}.` });
      break;
    }
    case 'virus': if (ok && ar) { ar.virus = `${k.desc} (DV para remover: ${m.roll.total})`; save(n, { kind: 'ok', uid: ar.id }); } break;
  }
}
function resolvePair(mb) {
  const k = mb.meta.np;
  const ma = S.world.chat.find((x) => x.meta?.np?.id === k.id && x.meta.np.side === 'a');
  if (!ma) return;
  const aWin = ma.roll.total > mb.roll.total; // empate: defensor
  const n = net();
  const hit = findIce(n, k.arch, k.ice);
  const a = S.world.actors[k.runner];
  if (!a) return;
  const r = n.runners[a.id];
  if (k.act === 'encounter') {
    if (!hit) return;
    hit.x.state = 'active'; hit.x.target = a.id;
    if (!aWin) iceEffect(a, hit.x, n, `${iceName(hit.x)} ataca ao ser encontrado`);
    save(n, { kind: aWin ? 'ice' : 'hit', uid: hit.x.uid });
    return;
  }
  if (k.act === 'iceatk') {
    if (!hit) return;
    if (!aWin) { save(n, { kind: 'block', uid: hit.x.uid }); return; }
    if (k.prog != null) programDamage(a, k.prog, ICE_BY[hit.x.id]?.eff?.prog || '1d6', iceName(hit.x));
    else iceEffect(a, hit.x, n, `${iceName(hit.x)} acerta`);
    save(n, { kind: 'hit', uid: hit.x.uid });
    return;
  }
  if (k.act === 'zap' || k.act === 'prog') {
    if (!hit) return;
    if (aWin) roll(a, { label: `${k.act === 'zap' ? 'Zap' : k.pname} — dano no REZ de ${iceName(hit.x)}`, expr: k.act === 'zap' ? '1d6' : k.dmg, meta: { nicedmg: { arch: k.arch, ice: k.ice, runner: a.id } } });
    else save(n, { kind: 'block', uid: hit.x.uid });
    return;
  }
  if (k.act === 'slide') {
    if (!hit || !r) return;
    if (aWin) {
      const cur = runnerAt(n, r);
      hit.x.state = 'lurk'; hit.x.target = null; r.at = cur?.parent ?? null;
      save(n, { kind: 'slide', uid: hit.x.uid });
      send('chat', { actor: a.name, img: a.img || '', text: `desliza para longe de ${iceName(hit.x)} e sobe um andar. O ICE volta a ficar à espreita.` });
    } else save(n, { kind: 'block', uid: hit.x.uid });
  }
}
/** Efeito de um Black ICE (ou Zap de um Demônio) no netrunner. */
function iceEffect(a, x, n, why) {
  const e = ICE_BY[x.id]?.eff || (DEMON_BY[x.id] ? { brain: '1d6' } : {});
  const r = n.runners[a.id];
  if (e.brain) roll(a, { label: `${why}: dano cerebral`, expr: e.brain, meta: { nbrain: { actor: a.id, why: iceName(x) } } });
  if (e.fire) {
    const insulated = (a.data.net?.hardware || []).some((h) => h.id === 'insulated');
    if (insulated) send('chat', { actor: a.name, text: 'a Fiação Isolada impede que o deck pegue fogo.' });
    else { tokConds(a, ['FOG']); send('actor.set', { id: a.id, path: 'data.burn', value: 2 }); send('chat', { actor: a.name, text: 'o cyberdeck e as roupas pegam fogo: 2 de dano no fim de cada turno até gastar uma Ação para se apagar.' }); }
  }
  if (e.stuck && r) r.stuck = (S.world.combat.round || 0) + 1;
  if (e.actionPen && r) r.actionPen = 1;
  if (e.debuff) roll(a, { label: `${iceName(x)}: INT, REF e DEX reduzidos por uma hora`, expr: '1d6' });
  if (e.moveDebuff) roll(a, { label: `${iceName(x)}: MOVE reduzido por uma hora`, expr: '1d6' });
  if (e.slidePen) send('chat', { actor: a.name, text: `${iceName(x)} gruda: −${e.slidePen} em Slide até ele ser derrubado.` });
  const progs = a.data.net?.programs || [];
  if (e.destroyProgram) {
    const live = progs.map((p, i) => [p, i]).filter(([p]) => !p.destroyed);
    if (live.length) {
      const [p, i] = live[Math.floor(Math.random() * live.length)];
      const backup = (a.data.net?.hardware || []).some((h) => h.id === 'backup') && !p.ice;
      send('actor.set', { id: a.id, path: `data.net.programs.${i}.destroyed`, value: true }); send('actor.set', { id: a.id, path: `data.net.programs.${i}.active`, value: false });
      send('chat', { actor: a.name, text: `${iceName(x)} DESTRÓI o programa ${p.name}${backup ? ' (o Backup Drive guardou uma cópia)' : ''}.` });
    }
  }
  if (e.derezDefender) {
    const def = progs.map((p, i) => [p, i]).filter(([p]) => p.active && p.cls === 'defender');
    if (def.length) { const [p, i] = def[Math.floor(Math.random() * def.length)]; send('actor.set', { id: a.id, path: `data.net.programs.${i}.active`, value: false }); send('chat', { actor: a.name, text: `${iceName(x)} desativa o defensor ${p.name}.` }); }
  }
  if (e.unsafeOut) {
    if ((a.data.net?.hardware || []).some((h) => h.id === 'krash_barrier')) send('chat', { actor: a.name, text: 'a Barreira KRASH impede a desconexão forçada.' });
    else setTimeout(() => jackOut(a, true), 400);
  }
  const t = tokenOf(a);
  if (t) cprFxAll('net', { to: t.id, hit: true });
}
function programDamage(a, idx, dice, who) {
  roll(a, { label: `${who}: dano no programa ${a.data.net.programs[idx]?.name}`, expr: dice, meta: { nprog: { actor: a.id, idx } } });
}

// --------------------------------------------- efeitos que voltam do servidor
function onChat(m) {
  const mine = m.user === S.me?.id;
  const np = m.meta?.np;
  if (np?.side === 'b') {
    const a = S.world.actors[np.runner], t = a && tokenOf(a);
    const ma = S.world.chat.find((x) => x.meta?.np?.id === np.id && x.meta.np.side === 'a');
    if (t && ma) cprFx('net', { to: t.id, hit: ma.roll.total > m.roll.total });
  }
  if (!mine) return;
  if (m.meta?.nc) resolveCheck(m);
  if (np?.side === 'b') resolvePair(m);
  if (m.meta?.nbrain) {
    const a = S.world.actors[m.meta.nbrain.actor];
    if (!a) return;
    const armor = (a.data.net?.programs || []).some((p) => p.active && !p.destroyed && p.id === 'armor');
    directDamage(a, Math.max(0, m.roll.total - (armor ? 4 : 0)), `dano cerebral — ${m.meta.nbrain.why}${armor ? ' (Armor −4)' : ''}`);
  }
  if (m.meta?.nprog) {
    const a = S.world.actors[m.meta.nprog.actor], i = m.meta.nprog.idx;
    const p = a?.data.net?.programs?.[i];
    if (!p) return;
    const rez = Math.max(0, (+p.rez?.cur || 0) - m.roll.total);
    send('actor.set', { id: a.id, path: `data.net.programs.${i}.rez.cur`, value: rez });
    if (rez <= 0) { send('actor.set', { id: a.id, path: `data.net.programs.${i}.destroyed`, value: true }); send('actor.set', { id: a.id, path: `data.net.programs.${i}.active`, value: false }); send('chat', { actor: a.name, text: `o programa ${p.name} é DESTRUÍDO.` }); }
  }
  if (m.meta?.nicedmg) {
    const k = m.meta.nicedmg, n = net(), hit = findIce(n, k.arch, k.ice);
    if (!hit) return;
    hit.x.rez = Math.max(0, hit.x.rez - m.roll.total);
    if (hit.x.rez <= 0) { hit.x.state = 'derez'; hit.x.target = null; send('chat', { text: `◆ ${iceName(hit.x)} é DERRUBADO (REZ 0).` }); }
    save(n, { kind: hit.x.rez <= 0 ? 'derez' : 'dmg', uid: hit.x.uid });
  }
}
export function netMsgExtra(m) {
  const r = m.roll;
  if (m.meta?.nc) {
    const k = m.meta.nc;
    if (k.act === 'pathfinder' && k.arch) {
      const ar = S.world.ops?.net?.archs?.[k.arch];
      const fl = ar && scanFloors(ar, r.total);
      if (ar) return fl == null ? `<div class="tbl miss"><b>SCAN FALHOU</b>${r.total} não alcança ${scanRows(ar)[0]?.[0] ?? '—'}.</div>` : `<div class="tbl crit"><b>SCAN ${r.total}</b>${fl === 0 ? 'Mapeia todos os andares abaixo.' : `Mapeia até ${fl} andar(es) abaixo.`}</div>`;
    }
    if (k.dv == null) return `<div class="tbl"><b>${k.act === 'cloak' ? 'CLOAK' : 'RESULTADO'} ${r.total}</b>${k.act === 'cloak' ? 'É o DV para encontrar os seus rastros.' : ''}</div>`;
    const ok = r.total > k.dv;
    return `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'SUCESSO' : 'FALHA'}</b>contra DV ${k.dv}.</div>`;
  }
  if (m.meta?.np?.side === 'b') {
    const ma = S.world.chat.find((x) => x.meta?.np?.id === m.meta.np.id && x.meta.np.side === 'a');
    if (!ma) return '';
    const aWin = ma.roll.total > r.total, act = m.meta.np.act;
    const txt = {
      encounter: aWin ? ['MAIS RÁPIDO', 'O netrunner reage antes do Black ICE; ele entra na iniciativa.'] : ['O ICE ATACA PRIMEIRO', 'Sofre o efeito agora; o ICE entra no topo da iniciativa.'],
      iceatk: aWin ? ['O ICE ACERTA', 'Aplicando o efeito.'] : ['DEFENDEU', 'O ataque do ICE falhou.'],
      zap: aWin ? ['ZAP ACERTA', 'Role o dano no REZ.'] : ['O ICE DEFENDEU', ''],
      prog: aWin ? ['O PROGRAMA ACERTA', 'Role o dano no REZ.'] : ['O ICE DEFENDEU', ''],
      slide: aWin ? ['DESLIZOU', 'O ICE perde o rastro.'] : ['NÃO ESCAPOU', 'O ICE continua na cola.'],
    }[act] || ['', ''];
    return `<div class="tbl ${aWin === (act !== 'iceatk') ? 'crit' : 'miss'}"><b>${txt[0]}</b>${ma.roll.total} × ${r.total} (empate: defensor). ${txt[1]}</div>`;
  }
  if (m.meta?.nbrain) return `<div class="tbl cpr-fumble"><b>DANO CEREBRAL ${r.total}</b>direto no HP.</div>`;
  if (m.meta?.nicedmg) return `<div class="tbl crit"><b>−${r.total} REZ</b></div>`;
  if (m.meta?.nprog) return `<div class="tbl cpr-fumble"><b>−${r.total} REZ no programa</b></div>`;
  return '';
}

// ============================================== Black ICE na iniciativa
export function iceTurn(entryId) {
  const c = S.world.combat.list.find((x) => x.id === entryId);
  if (!c?.ice) return;
  const n = net(), hit = findIce(n, c.ice.arch, c.ice.uid);
  if (!hit || hit.x.state !== 'active') return toast('Este ICE não está ativo', 'err');
  const a = S.world.actors[hit.x.target];
  if (!a) return;
  const ice = iceDef(hit.x), D = derived(a);
  if (ICE_BY[hit.x.id]?.cls === 'apr') {
    const live = (a.data.net?.programs || []).map((p, i) => [p, i]).filter(([p]) => p.active && !p.destroyed);
    if (!live.length) return send('chat', { text: `◆ ${ice.name} persegue ${a.name}, mas não há programas ativos para atacar.` });
    const [p, i] = live[Math.floor(Math.random() * live.length)];
    pair({ actor: null, label: `${ice.name} ataca ${p.name} (ATK ${ice.atk})`, expr: `1d10+${ice.atk}` }, { actor: a, label: `${p.name}: DEF ${p.def}`, expr: `1d10+${+p.def || 0}` }, { act: 'iceatk', arch: c.ice.arch, ice: hit.x.uid, runner: a.id, prog: i });
  } else {
    pair({ actor: null, label: `${ice.name} ${ice.demon ? 'usa Zap' : 'ataca'} contra ${a.name} (${ice.demon ? 'Interface' : 'ATK'} ${ice.atk})`, expr: `1d10+${ice.atk}` }, { actor: a, label: `${a.name}: Interface ${D.iface}`, expr: `1d10+${D.iface}` }, { act: 'iceatk', arch: c.ice.arch, ice: hit.x.uid, runner: a.id });
  }
}
export function turnStart(a) {
  const n = net();
  const r = n.runners?.[a.id];
  if (!r) return;
  r.actions = Math.max(1, derived(a).netActions - (r.actionPen || 0));
  r.actionPen = 0; r.slideUsed = false;
  if (r.stuck && (S.world.combat.round || 0) > r.stuck) r.stuck = 0;
  save(n);
}
function syncCombat() {
  if (!isGM() || !isCPR()) return;
  const n = S.world.ops?.net;
  if (!n) return;
  const cb = structuredClone(S.world.combat);
  let changed = false;
  const active = [];
  for (const ar of Object.values(n.archs || {})) for (const f of ar.floors) for (const x of f.ice || []) if (x.state === 'active') active.push({ ar, x });
  for (const { ar, x } of active) {
    if (cb.list.some((c) => c.ice?.uid === x.uid)) continue;
    const top = Math.max(0, ...cb.list.map((c) => +c.init || 0));
    cb.list.push({ id: randomId(8), ice: { uid: x.uid, arch: ar.id, name: iceName(x), runnerName: S.world.actors[x.target]?.name || '' }, init: top + 1, acted: false });
    if (!cb.active) { cb.active = true; cb.round = Math.max(1, cb.round || 0); cb.turn = 0; }
    changed = true;
  }
  const before = cb.list.length;
  cb.list = cb.list.filter((c) => !c.ice || active.some(({ x }) => x.uid === c.ice.uid));
  if (cb.list.length !== before) changed = true;
  if (changed) { S.world.combat = cb; send('combat.set', { combat: cb }); }
}

// ======================================================== partes do HTML
let selRunner = null, winArch = null, winTab = 'mapa', selFloor = null;
const fxOf = (n) => { const recent = n.fx && Date.now() - n.fx.t < 1600 ? n.fx : null; return (uid) => (recent && recent.uid === uid ? `fx-${recent.kind}` : ''); };

/** Bloco do netrunner (barra lateral e janela). */
function runnerHTML(n, mine, a, r, D) {
  if (!mine.length) return '<p class="hint">Nenhum netrunner seu. Um personagem com o papel Netrunner (ou Interface na aba NET da ficha) aparece aqui.</p>';
  return `<div class="netrunner"><div class="row"><select data-nrsel="1" class="grow">${mine.map((x) => `<option value="${x.id}" ${x.id === selRunner ? 'selected' : ''}>${esc(x.name)} · Interface ${derived(x).iface}</option>`).join('')}</select></div>
    ${a ? `<div class="nrstat"><div><span>HP</span><b class="${D.wound}">${a.data.hp?.cur}/${D.hpMax}</b></div><div><span>AÇÕES NET</span><b>${r ? `${'◆'.repeat(r.actions || 0)}<i>${'◇'.repeat(Math.max(0, D.netActions - (r.actions || 0)))}</i>` : D.netActions}</b></div>
      <div><span>CLOAK</span><b>${r?.cloak || '—'}</b></div>${r?.stuck ? '<div><span>PRESO</span><b class="badc">SIM</b></div>' : ''}</div>
      ${r ? `<div class="row wrap"><button data-n="reset" title="Início do seu turno: Ações NET voltam">↺ Ações</button><button data-n="out">⏏ Desconectar</button><button data-n="unsafe" class="danger" title="Sair sem a Ação NET: sofre todo Black ICE ativo">Arrancar</button></div>` : ''}` : ''}</div>`;
}
/** Ações no andar atual, escolha de ramo, ICE na cola e programas. */
function actionsHTML(n, a, r, ar, fxc) {
  const cur = runnerAt(n, r);
  const { L } = viewOf(n, ar);
  const below = kids(ar, cur?.uid ?? null);
  const blocked = cur?.kind === 'pass' && !cur.open;
  const activeVsMe = [];
  ar.floors.forEach((f) => (f.ice || []).forEach((x) => { if (x.state === 'active' && x.target === a.id) activeVsMe.push(x); }));
  const D = derived(a);
  let h = `<div class="netpos">Você está ${cur ? `no andar <b>${floorName(ar, cur, L)}</b> — ${KIND[cur.kind]?.[0] || ''}` : 'na <b>entrada</b> da arquitetura'}${below.length > 1 ? ` · <b class="warnc">${below.length} caminhos abaixo</b>` : ''}</div>
    <div class="netacts">${below.length ? below.map((f) => `<button data-n="down" data-f="${f.uid}" class="primary" ${blocked ? 'disabled title="Senha fechada"' : ''}>▼ ${below.length > 1 ? `Ramo ${floorName(ar, f, L)}` : 'Abrir próximo andar'}</button>`).join('') : '<button disabled>▼ Fim deste ramo</button>'}
      <button data-n="up" ${cur ? '' : 'disabled'}>▲ Subir</button>
      <button data-n="pathfinder" title="Scan: Interface + 1d10; o resultado diz quantos andares abaixo aparecem (tabela do Mestre)">⌖ Scan</button><button data-n="cloak">Cloak</button><button data-n="scanner" title="Ação Carnal">Scanner</button>
      ${cur?.kind === 'pass' && !cur.open ? `<button data-n="backdoor" class="hot">Backdoor DV ${cur.dv}</button>` : ''}
      ${cur?.kind === 'file' && !cur.known ? `<button data-n="eyedee" class="hot">Eye-Dee DV ${cur.dv}</button>` : ''}
      ${cur?.kind === 'ctrl' && cur.ctrlBy !== a.name ? `<button data-n="control" class="hot">Control DV ${cur.ctrlBy ? cur.ctrlDv || cur.dv : cur.dv}</button>` : ''}
      ${cur?.kind === 'ctrl' && cur.ctrlBy === a.name ? `<button data-n="usectrl" class="hot" title="Cada uso de um Nó de Controle é uma Ação NET (uma vez por turno)">Usar ${esc(cur.label || 'o nó')}</button>` : ''}
      ${isBottom(ar, cur) ? '<button data-n="virus" class="hot">Vírus</button>' : ''}</div>`;
  if (activeVsMe.length) {
    h += `<div class="icefight"><b>BLACK ICE NA COLA</b>${activeVsMe.map((x) => {
      const ice = iceDef(x);
      return `<div class="icerow ${fxc(x.uid)}" ${iceAttr(x)}><span class="iceico">${ICON[x.id] || '◆'}</span><b>${ice.name}</b><div class="rez"><i style="width:${clamp((x.rez / ice.rez) * 100, 0, 100)}%"></i></div><small>${x.rez}/${ice.rez}</small>
        <button data-n="zap" data-u="${x.uid}" title="Interface + 1d10 contra DEF ${ice.def} + 1d10; 1d6 de REZ">Zap</button>${ice.demon ? '' : `<button data-n="slide" data-u="${x.uid}" ${r.slideUsed ? 'disabled' : ''} title="Interface + 1d10 contra PER ${ice.per} + 1d10">Slide</button>`}
        ${(a.data.net?.programs || []).map((p, i) => [p, i]).filter(([p]) => p.cls === 'antiprogram' && !p.destroyed).map(([p, i]) => `<button data-n="prog" data-u="${x.uid}" data-p="${i}" title="Interface + ATK ${p.atk} + 1d10">${esc(p.name)}</button>`).join('')}</div>`;
    }).join('')}</div>`;
  }
  const progs = a.data.net?.programs || [];
  h += `<h4>PROGRAMAS <small>ativar/desativar custa 1 Ação NET · Interface ${D.iface}</small></h4><div class="netprogs">${progs.map((p, i) => `<button data-n="toggle" data-p="${i}" class="${p.active ? 'on' : ''} ${p.destroyed ? 'dead' : ''}" ${p.destroyed ? 'disabled' : ''} title="${esc(p.d || '')}">${esc(p.name)}${p.rez?.max ? ` <small>${p.rez.cur}/${p.rez.max}</small>` : ''}</button>`).join('') || '<p class="empty">Deck vazio (adicione na ficha, aba NET).</p>'}</div>`;
  return h;
}
/** Caminho compacto na barra lateral: do andar 1 até a posição atual e o que há logo abaixo. */
function miniPath(n, ar, r, fxc) {
  const { L, k } = viewOf(n, ar);
  const cur = runnerAt(n, r);
  const path = []; for (let f = cur; f; f = fby(ar, f.parent)) path.unshift(f);
  const rows = [...path, ...kids(ar, cur?.uid ?? null)];
  return `<div class="elevator mini">${rows.map((f) => floorRow(ar, f, n, fxc, L, f === cur, k[f.uid])).join('')}</div>`;
}
/** Badge de um Black ICE/Demônio (com a dica ao passar o mouse). */
const iceBadge = (x, fxc, more = '') => `<span class="iceb s-${x.state} ${fxc ? fxc(x.uid) : ''}" ${iceAttr(x)}>${ICON[x.id] || '◆'} ${iceName(x)}${more}</span>`;
function floorRow(ar, f, n, fxc, L, here, lv = isGM() || f.revealed ? 3 : 1) {
  const show = lv >= 2;
  const [kn, ki] = KIND[f.kind] || KIND.empty;
  const runners = Object.entries(n.runners || {}).filter(([, r]) => r.arch === ar.id && r.at === f.uid).map(([id]) => S.world.actors[id]?.name).filter(Boolean);
  return `<div class="floor ${lv >= 3 ? '' : 'hid'} ${here || runners.length ? 'here' : ''} ${show ? `k-${f.kind}` : 'k-unk'} ${fxc(f.uid)}"><span class="fn">${floorName(ar, f, L)}</span>
    ${show ? `<span class="fk">${ki}</span><div class="fb"><b>${kn}${f.dv ? ` <i>DV ${f.dv}</i>` : ''}</b>${lv >= 3 ? (f.ice || []).map((x) => iceBadge(x, fxc)).join('') : '<small>não explorado</small>'}</div>` : '<span class="fk unk">?</span><div class="fb"><b>NÃO EXPLORADO</b></div>'}
    ${runners.length ? `<span class="rmark">▶ ${esc(runners.join(', '))}</span>` : ''}</div>`;
}

// ================================================================ barra lateral
function panel() {
  const el = $('#tab-cnet');
  if (!el || !isCPR()) return;
  const n = net();
  const mine = runnerActors();
  if (!selRunner || !mine.some((a) => a.id === selRunner)) selRunner = mine.find((a) => n.runners?.[a.id])?.id || mine[0]?.id || null;
  const a = S.world.actors[selRunner];
  const r = a && n.runners?.[a.id];
  const ar = r && norm(n.archs[r.arch]);
  const fxc = fxOf(n);
  const D = a ? derived(a) : null;
  let h = runnerHTML(n, mine, a, r, D);
  if (a && r && ar) {
    h += `<h4>${esc(ar.name)} <small>${ARCH_DIFF[ar.diff]?.[0] || ''}${isGM() ? ` · ${ar.floors.length} andares${layout(ar).cols > 1 ? ` · ${layout(ar).cols - 1} ramo(s)` : ''}` : ''}</small></h4>
      <button data-n="openwin" data-a="${ar.id}" class="primary wide">⌬ Abrir o mapa da arquitetura</button>`;
    h += actionsHTML(n, a, r, ar, fxc) + miniPath(n, ar, r, fxc);
  } else if (a) {
    const list = Object.values(n.archs || {}).filter((x) => isGM() || archVisible(x));
    h += `<h4>CONECTAR <small>a até 6 m de um ponto de acesso</small></h4>${list.map((x) => {
      const dist = accessDist(a, x.id), far = dist != null && dist > 6;
      const where = dist == null ? '' : dist === Infinity ? ' · seu token não está no mapa' : ` · ponto de acesso a ${dist} m`;
      return `<div class="archrow ${far ? 'far' : ''}"><b>${esc(x.name)}</b><small>${ARCH_DIFF[x.diff]?.[0] || ''}${where}${archVisible(x) ? '' : ' · oculta'}</small><button data-n="in" data-a="${x.id}" class="primary" ${far && !isGM() ? 'disabled title="Chegue a até 6 m do ponto de acesso"' : ''}>Conectar</button></div>`;
    }).join('') || '<p class="empty">Nenhuma arquitetura à vista. Quando o Mestre revelar uma (ou um ponto de acesso no mapa), ela aparece aqui.</p>'}`;
  }
  if (isGM()) {
    h += `<h4>ARQUITETURAS <small>Mestre</small></h4>
      <div class="row"><input type="text" id="archname" placeholder="Nome (ex.: Clínica Bairro do Vidro)" class="grow"><select id="archdiff">${Object.entries(ARCH_DIFF).map(([k, [nm, dv]]) => `<option value="${k}" ${k === 'padrao' ? 'selected' : ''}>${nm} (DV ${dv})</option>`).join('')}</select></div>
      <div class="row"><button data-g="gen" class="primary">🎲 Gerar (3d6 andares, ramos)</button><button data-g="blank">Montar do zero</button></div>
      ${Object.values(n.archs || {}).map((x) => {
        norm(x);
        const who = Object.entries(n.runners || {}).filter(([, rr]) => rr.arch === x.id).map(([id]) => S.world.actors[id]?.name).filter(Boolean);
        const aps = Object.values(S.world.scenes || {}).reduce((s2, sc) => s2 + Object.values(sc.tokens || {}).filter((t) => t.net === x.id).length, 0);
        return `<div class="archrow gm ${archVisible(x) ? '' : 'hidden-arch'}"><button data-g="vis" data-a="${x.id}" class="eye ${archVisible(x) ? 'on' : ''}" title="${archVisible(x) ? 'Visível aos jogadores — clique para ocultar' : 'Oculta — clique para revelar aos jogadores'}">${archVisible(x) ? '👁' : '◌'}</button><b>${esc(x.name)}</b><small>${ARCH_DIFF[x.diff]?.[0]} · ${x.floors.length} andares · ${layout(x).cols - 1} ramo(s)${who.length ? ` · ${esc(who.join(', '))}` : ''}${x.virus ? ' · vírus' : ''}${aps ? ` · ${aps} ponto(s) de acesso` : ''}</small><button data-g="ap" data-a="${x.id}" title="Pôr um ponto de acesso no mapa (oculto enquanto a arquitetura estiver oculta)">⌬+</button><button data-n="openwin" data-a="${x.id}">⌬ Abrir</button><button class="x" data-g="del" data-a="${x.id}">✕</button></div>`;
      }).join('')}`;
  }
  h += `<details class="netref"><summary>HABILIDADES DE INTERFACE</summary>${INTERFACE_ABILITIES.map(([, nm, d]) => `<p><b>${nm}</b> — ${esc(d)}</p>`).join('')}</details>`;
  const keep = el.scrollTop;
  el.innerHTML = h;
  el.scrollTop = keep;
}

// ================================================================ janela da arquitetura
const NW = 196, NH = 70, GX = 26, GY = 30;
/** Abre a janela grande (mapa, montagem e custo). Sem argumento: a do netrunner selecionado. */
export function openArchWindow(archId) {
  const n = net();
  winArch = archId || n.runners?.[selRunner]?.arch || winArch || Object.keys(n.archs || {})[0] || null;
  if (!winArch) return toast(isGM() ? 'Crie uma arquitetura na aba NET' : 'Conecte-se a uma arquitetura primeiro', 'err');
  const w = cwin('cpr-arch', 'ARQUITETURA NET', 'cprarch', () => { winArch = null; });
  if (w.isNew) { w.body.addEventListener('click', onClick); w.body.addEventListener('change', onChange); w.body.addEventListener('input', onInput); }
  drawWin();
}
function drawWin() {
  const w = cwinGet('cpr-arch');
  if (!w || !winArch) return;
  const n = net();
  const ar = n.archs[winArch] && norm(n.archs[winArch]);
  if (!ar) { w.close(); return; }
  w.title(`ARQUITETURA // ${ar.name}`);
  const fxc = fxOf(n);
  const gm = isGM();
  const mine = runnerActors();
  const a = S.world.actors[selRunner];
  const r = a && n.runners?.[a.id];
  const inThis = r && r.arch === ar.id;
  if (!gm && winTab !== 'mapa') winTab = 'mapa';
  const { L, k } = viewOf(n, ar);
  const cur = inThis ? runnerAt(n, r) : null;
  const reach = new Set(inThis ? kids(ar, cur?.uid ?? null).map((f) => f.uid) : []);
  // ---- mapa
  const map = () => {
    const wpx = L.cols * (NW + GX) + GX, hpx = Math.max(1, L.rows) * (NH + GY) + GY;
    const xy = (f) => ({ x: GX + L.pos[f.uid].col * (NW + GX), y: GY + L.pos[f.uid].row * (NH + GY) });
    const lines = ar.floors.filter((f) => f.parent && L.pos[f.uid]).map((f) => {
      const p = fby(ar, f.parent); if (!p) return '';
      const a1 = xy(p), b1 = xy(f);
      const x1 = a1.x + NW / 2, y1 = a1.y + NH, x2 = b1.x + NW / 2, y2 = b1.y, my = y1 + GY / 2;
      const seen = k[f.uid] >= 3 && k[p.uid] >= 3;
      return `<path d="M${x1} ${y1} V${my} H${x2} V${y2}" class="${seen ? 'on' : ''} ${cur && (cur.uid === p.uid || cur.uid === f.uid) ? 'cur' : ''}"/>`;
    }).join('');
    const entry = `<div class="anode entry ${inThis && !cur ? 'here' : ''}" style="left:${GX}px;top:${GY - 26}px;width:${NW}px">ENTRADA${inThis && !cur ? ` ▶ ${esc(a.name)}` : ''}</div>`;
    const nodes = ar.floors.filter((f) => L.pos[f.uid]).map((f) => {
      const { x, y } = xy(f);
      const lv = k[f.uid] || 0, show = lv >= 2;
      const [kn, ki] = KIND[f.kind] || KIND.empty;
      const runners = Object.entries(n.runners || {}).filter(([, rr]) => rr.arch === ar.id && rr.at === f.uid).map(([id]) => S.world.actors[id]?.name).filter(Boolean);
      const status = f.kind === 'pass' ? (f.open ? 'ABERTA' : 'FECHADA') : f.kind === 'file' ? (f.known ? 'IDENTIFICADO' : '') : f.kind === 'ctrl' ? (f.ctrlBy ? `↯ ${f.ctrlBy}` : '') : '';
      return `<div class="anode ${show ? `k-${f.kind}` : 'k-unk'} ${lv >= 3 ? '' : 'hid'} ${runners.length ? 'here' : ''} ${reach.has(f.uid) ? 'reach' : ''} ${selFloor === f.uid && gm && winTab === 'montar' ? 'sel' : ''} ${isBottom(ar, f) && lv >= 3 ? 'bottom' : ''} ${fxc(f.uid)}" style="left:${x}px;top:${y}px;width:${NW}px;height:${NH}px" data-node="${f.uid}">
        <span class="an-n">${floorName(ar, f, L)}</span>
        ${show ? `<span class="an-k">${ki}</span><div class="an-b"><b>${kn}${f.dv ? ` <i>DV ${f.dv}</i>` : ''}</b>${lv >= 3 ? `${status ? `<small>${esc(status)}</small>` : ''}${f.label ? `<small>${esc(f.label)}</small>` : ''}
          <div class="an-ice">${(f.ice || []).map((x) => iceBadge(x, fxc, ` <i>${x.state === 'derez' ? '✕' : `${x.rez}`}</i>`)).join('')}</div>` : '<small>não explorado · conteúdo desconhecido</small>'}</div>` : '<span class="an-k unk">?</span><div class="an-b"><b>NÃO EXPLORADO</b><small>o netrunner sabe que existe</small></div>'}
        ${runners.length ? `<span class="an-r">▶ ${esc(runners.join(', '))}</span>` : ''}${isBottom(ar, f) && lv >= 3 ? '<span class="an-last" title="Último andar: onde se deixa um Vírus">FUNDO</span>' : ''}
        ${reach.has(f.uid) ? `<button class="an-go" data-n="down" data-f="${f.uid}" title="Abrir este andar">▼</button>` : ''}</div>`;
    }).join('');
    return `<div class="archmap" style="width:${wpx}px;height:${hpx}px"><svg width="${wpx}" height="${hpx}">${lines}</svg>${entry}${nodes}</div>`;
  };
  // ---- editor do andar (Mestre)
  const editor = () => {
    const f = fby(ar, selFloor);
    const top = `<div class="row wrap"><label class="fld"><span>NOME</span><input type="text" data-ga="name" value="${esc(ar.name)}"></label>
      <label class="fld nogrow"><span>DIFICULDADE</span><select data-ga="diff">${Object.entries(ARCH_DIFF).map(([k, [nm, dv]]) => `<option value="${k}" ${ar.diff === k ? 'selected' : ''}>${nm} (DV ${dv})</option>`).join('')}</select></label></div>
      <div class="row wrap"><button data-g="regen" data-a="${ar.id}">🎲 Gerar de novo</button><button data-g="addroot" data-a="${ar.id}" ${kids(ar, null).length ? 'disabled' : ''}>+ Andar 1</button><button data-g="revall" data-a="${ar.id}">Revelar tudo</button><button data-g="hideall" data-a="${ar.id}">Esconder tudo</button>${ar.virus ? `<span class="badc">Vírus: ${esc(ar.virus)}</span><button data-g="clrvirus" data-a="${ar.id}">limpar</button>` : ''}</div>
      <div class="scancfg"><div class="row wrap"><button data-g="vis" data-a="${ar.id}" class="${archVisible(ar) ? 'on' : 'hot'}">${archVisible(ar) ? '👁 Visível aos jogadores' : '◌ Oculta — revelar aos jogadores'}</button><button data-g="ap" data-a="${ar.id}">⌬ Pôr ponto de acesso no mapa</button></div>
        <h4>SCAN <small>Interface + 1d10 · resultado mínimo → andares revelados abaixo (0 = todos)</small></h4>
        <div class="scanrows">${scanRows(ar).map(([min, fl], i) => `<div class="row"><span>resultado ≥</span><input type="number" min="1" max="40" data-g="scanmin" data-a="${ar.id}" data-i="${i}" value="${min}"><span>→</span><input type="number" min="0" max="18" data-g="scanfl" data-a="${ar.id}" data-i="${i}" value="${fl}"><span>${fl === 0 ? 'todos' : 'andar(es)'}</span><button class="x" data-g="rmscan" data-a="${ar.id}" data-i="${i}">✕</button></div>`).join('')}</div>
        <div class="row wrap"><button data-g="addscan" data-a="${ar.id}">+ faixa</button><button data-g="defscan" data-a="${ar.id}" ${ar.scan ? '' : 'disabled'}>Padrão da dificuldade</button><button data-g="clrscan" data-a="${ar.id}">Esquecer scans</button></div>
        <label class="fld"><span>O SCAN MOSTRA</span><select data-ga="scanShow">${Object.entries(SCAN_SHOW).map(([v, nm]) => `<option value="${v}" ${(+ar.scanShow || 1) === +v ? 'selected' : ''}>${nm}</option>`).join('')}</select></label>
        <p class="hint">Abaixo da menor faixa o scan falha. Uma Senha com DV maior que o resultado esconde o que vem depois dela.</p></div>
      <p class="hint">Clique num andar do mapa para editar. “+ Andar abaixo” num andar que já tem filho cria um RAMO. Ramos só depois do 2º andar; deixe um ramo mais longo (o fundo, onde vai o Vírus).</p>`;
    if (!f) return top + '<p class="empty">Nenhum andar selecionado.</p>';
    const ds = f.defenses || [];
    return `${top}<div class="aedit"><h4>ANDAR ${floorName(ar, f, L)} ${kids(ar, f.uid).length > 1 ? '<small>(ramifica aqui)</small>' : ''}</h4>
      <div class="row wrap"><label class="fld"><span>TIPO</span><select data-g="kind" data-a="${ar.id}" data-f="${f.uid}">${Object.entries(KIND).map(([k, [nm]]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${nm}</option>`).join('')}</select></label>
        ${['pass', 'file', 'ctrl'].includes(f.kind) ? `<label class="fld nogrow"><span>DV</span><select data-g="dv" data-a="${ar.id}" data-f="${f.uid}">${[6, 8, 10, 12].map((v) => `<option ${+f.dv === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : ''}
        <label class="chk"><input type="checkbox" data-g="rev" data-a="${ar.id}" data-f="${f.uid}" ${f.revealed ? 'checked' : ''}><span>visível aos jogadores</span></label></div>
      <div class="row wrap"><label class="fld"><span>RÓTULO</span><input type="text" data-g="label" data-a="${ar.id}" data-f="${f.uid}" value="${esc(f.label || '')}" placeholder="Ex.: Câmeras do saguão"></label></div>
      <label class="fld"><span>CONTEÚDO (revelado com Eye-Dee / Control)</span><textarea data-g="desc" data-a="${ar.id}" data-f="${f.uid}" rows="2">${esc(f.desc || '')}</textarea></label>
      <h4>BLACK ICE E DEMÔNIOS <small>até 3 ICE e 1 Demônio por andar</small></h4>
      <div class="row wrap">${(f.ice || []).map((x) => `<span class="iceb s-${x.state}" ${iceAttr(x)}>${ICON[x.id] || '◆'} ${iceName(x)} <i>${x.rez}/${iceDef(x).rez}</i><button class="x" data-g="rmice" data-a="${ar.id}" data-f="${f.uid}" data-u="${x.uid}">✕</button><button data-g="resetice" data-a="${ar.id}" data-f="${f.uid}" data-u="${x.uid}" title="Restaurar">↺</button></span>`).join('') || '<span class="hint">nenhum</span>'}</div>
      <div class="row"><select data-g="addice" data-a="${ar.id}" data-f="${f.uid}"><option value="">+ adicionar…</option><optgroup label="Black ICE">${ICE.map((x) => `<option value="${x.id}">${x.name} (${x.cls === 'apr' ? 'antiprograma' : 'antipessoal'}, ${x.cost}eb)</option>`).join('')}</optgroup><optgroup label="Demônios">${DEMONS.map((x) => `<option value="${x.id}">${x.name} (${ARCH_BUY.demons[x.id]}eb)</option>`).join('')}</optgroup></select></div>
      ${f.kind === 'ctrl' ? `<h4>DEFESAS DO NÓ DE CONTROLE <small>no Espaço Carnal; precisam de um Demônio para operar sozinhas</small></h4>
        ${ds.map((x, i) => { const def = DEFENSES.find((z) => z.id === x.id); return `<div class="row"><b class="grow">${esc(def?.name || x.id)}</b><small>${esc(def?.type || '')}${def?.hp ? ` · ${def.hp} HP` : ''} · neutralizar DV ${x.dv}</small><button class="x" data-g="rmdef" data-a="${ar.id}" data-f="${f.uid}" data-i="${i}">✕</button></div>`; }).join('')}
        <div class="row"><select data-g="adddef" data-a="${ar.id}" data-f="${f.uid}"><option value="">+ defesa…</option>${DEFENSES.map((x) => `<option value="${x.id}">${x.name} (${x.type}, DV ${x.dv})</option>`).join('')}</select></div>` : ''}
      <div class="row wrap"><button data-g="addchild" data-a="${ar.id}" data-f="${f.uid}" class="primary">+ Andar abaixo${kids(ar, f.uid).length ? ' (novo ramo)' : ''}</button><button data-g="insert" data-a="${ar.id}" data-f="${f.uid}" title="Insere um andar entre este e o de baixo">⇣ Inserir abaixo</button><button data-g="rmfloor" data-a="${ar.id}" data-f="${f.uid}" class="danger">Remover (e tudo abaixo)</button></div></div>`;
  };
  // ---- custo
  const cost = () => {
    const c = archCost(ar);
    return `<table class="cprtbl"><tr><th>Item</th><th>Custo</th></tr>${c.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.toLocaleString('pt-BR')}eb</td></tr>`).join('')}<tr class="on"><th>TOTAL</th><th>${c.total.toLocaleString('pt-BR')}eb</th></tr></table>
      ${c.warn.length ? `<div class="warnc">${c.warn.map((x) => `⚠ ${esc(x)}`).join('<br>')}</div>` : '<p class="okc">Dentro das regras de compra.</p>'}
      <p class="hint">${esc(ARCH_BUY.multi)} 3–6 andares: até 2 Nós de Controle, portátil. 7–12: até 3. 13–18: sem limite.</p>`;
  };
  const side = inThis && a ? actionsHTML(n, a, r, ar, fxc) : a && !r ? `<button data-n="in" data-a="${ar.id}" class="primary wide">Conectar ${esc(a.name)} a esta arquitetura</button>` : a && r ? `<p class="hint">${esc(a.name)} está conectado em outra arquitetura.</p>` : '';
  w.body.innerHTML = `<div class="archwin">
    <div class="archtop"><nav class="stabs">${[['mapa', 'MAPA'], ...(gm ? [['montar', 'MONTAR'], ['custo', 'CUSTO']] : [])].map(([k, nm]) => `<button data-wt="${k}" class="${winTab === k ? 'on' : ''}">${nm}</button>`).join('')}</nav>
      <span class="hint grow">${gm ? `${ARCH_DIFF[ar.diff]?.[0]} · ${ar.floors.length} andares · ${L.cols - 1} ramo(s) · fundo no andar ${maxDepth(ar)}${archVisible(ar) ? '' : ' · <b class="warnc">OCULTA dos jogadores</b>'}` : `${ARCH_DIFF[ar.diff]?.[0]} · ${Object.values(k).filter(Boolean).length} andar(es) conhecido(s)`}</span>
      ${gm ? `<select data-warch="1">${Object.values(n.archs).map((x) => `<option value="${x.id}" ${x.id === ar.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}</div>
    <div class="archbody"><div class="archscroll">${map()}</div>
      <aside class="archside">${winTab === 'montar' ? editor() : winTab === 'custo' ? cost() : `${runnerHTML(n, mine, a, r, a ? derived(a) : null)}${side}
        <div class="legend">${Object.values(KIND).map(([nm, ic]) => `<span>${ic} ${nm}</span>`).join('')}<span>😈 DEMÔNIO</span><span class="unk">? NÃO EXPLORADO</span></div>`}</aside></div></div>`;
}

/** Custo de compra de uma arquitetura (p. 212). */
export function archCost(ar) {
  const rows = [], warn = [];
  const nF = ar.floors.length;
  const br = ARCH_BUY.floors.find(([lo, hi]) => nF >= lo && nF <= hi) || (nF < 3 ? ARCH_BUY.floors[0] : ARCH_BUY.floors[2]);
  rows.push([`${nF} andares × ${br[4]}eb`, nF * br[4]]);
  if (nF < 3) warn.push('Uma arquitetura tem pelo menos 3 andares.');
  if (nF > 18) warn.push('No máximo 18 andares.');
  const ctrl = ar.floors.filter((f) => f.kind === 'ctrl').length;
  if (br[2] != null && ctrl > br[2]) warn.push(`Com ${nF} andares, no máximo ${br[2]} Nós de Controle (há ${ctrl}).`);
  const feat = (dv) => ARCH_BUY.features[[12, 10, 8, 6].find((k) => (+dv || 6) >= k) || 6];
  for (const f of ar.floors) {
    if (['pass', 'file', 'ctrl'].includes(f.kind)) rows.push([`${KIND[f.kind][0]} DV ${f.dv || 6} (${f.label || f.uid})`, feat(f.dv)]);
    const ice = (f.ice || []).filter((x) => ICE_BY[x.id]);
    const dem = (f.ice || []).filter((x) => DEMON_BY[x.id]);
    if (ice.length > 3) warn.push(`Andar com ${ice.length} Black ICE (máx. 3).`);
    if (dem.length > 1) warn.push('Mais de um Demônio no mesmo andar.');
    for (const x of ice) rows.push([`${ICE_BY[x.id].name}${ice.length > 1 ? ` (×${ice.length} no andar)` : ''}`, ICE_BY[x.id].cost * ice.length]);
    for (const x of dem) rows.push([`Demônio ${DEMON_BY[x.id].name}`, ARCH_BUY.demons[x.id]]);
    for (const dfn of f.defenses || []) rows.push([`Defesa: ${DEFENSES.find((z) => z.id === dfn.id)?.name} (DV ${dfn.dv})`, DEFENSE_DV_COST[dfn.dv] || 0]);
  }
  const demons = ar.floors.flatMap((f) => f.ice || []).filter((x) => DEMON_BY[x.id]).length;
  if (demons > Math.max(1, Math.ceil(nF / 6))) warn.push(`No máximo 1 Demônio a cada 6 andares (há ${demons}).`);
  const hasActive = ar.floors.some((f) => (f.defenses || []).some((d) => DEFENSES.find((z) => z.id === d.id)?.type === 'Ativa'));
  if (hasActive && !demons) warn.push('Defesas Ativas precisam de um Demônio na arquitetura.');
  return { rows, total: rows.reduce((s, [, v]) => s + v, 0), warn };
}

// ================================================================ eventos
function onClick(e) {
  const b = e.target.closest('button');
  const node = e.target.closest('[data-node]');
  if (!b && node && isGM() && winTab === 'montar') { selFloor = node.dataset.node; return drawWin(); }
  if (!b && node && isGM() && winTab === 'mapa') { selFloor = node.dataset.node; winTab = 'montar'; return drawWin(); }
  if (!b) return;
  const d = b.dataset;
  if (d.wt) { winTab = d.wt; return drawWin(); }
  if (d.g) return gmClick(d);
  if (d.n === 'openwin') return openArchWindow(d.a);
  const a = S.world.actors[selRunner];
  if (!d.n || !a) return;
  const n = net();
  const r = n.runners?.[a.id];
  const ar = r && norm(n.archs[r.arch]);
  const cur = r && runnerAt(n, r);
  const D = derived(a);
  switch (d.n) {
    case 'in': {
      const ar2 = n.archs[d.a];
      if (!ar2 || (!isGM() && !archVisible(ar2))) return;
      const dist = accessDist(a, d.a);
      if (dist != null && dist > 6 && !isGM()) return toast('Chegue a até 6 m de um ponto de acesso desta arquitetura', 'err');
      return connect(a, d.a);
    }
    case 'out': if (!spend(n, a.id)) return; save(n); return jackOut(a, false);
    case 'unsafe': if (confirm('Desconexão insegura: você sofre o efeito de todo Black ICE ativo. Continuar?')) jackOut(a, true); return;
    case 'reset': return turnStart(a);
    case 'down': return goDown(a, d.f);
    case 'up': return goUp(a);
    case 'pathfinder': if (!spend(n, a.id)) return; save(n); return check(a, 'pathfinder', 'Pathfinder (scan)', null, { arch: r.arch }, bonusOf(a, 'pathfinder'));
    case 'cloak': if (!spend(n, a.id)) return; save(n); return check(a, 'cloak', 'Cloak', null, {}, bonusOf(a, 'cloak'));
    case 'scanner': return check(a, 'scanner', 'Scanner (Ação Carnal)', null);
    case 'backdoor': if (!spend(n, a.id)) return; save(n); return check(a, 'backdoor', 'Backdoor', cur.dv, { floor: cur.uid }, bonusOf(a, 'backdoor'));
    case 'eyedee': if (!spend(n, a.id)) return; save(n); return check(a, 'eyedee', 'Eye-Dee', cur.dv, { floor: cur.uid });
    case 'control': if (!spend(n, a.id)) return; save(n); return check(a, 'control', 'Control', cur.ctrlBy ? cur.ctrlDv || cur.dv : cur.dv, { floor: cur.uid });
    case 'usectrl': if (!spend(n, a.id)) return; save(n); return send('chat', { actor: a.name, img: a.img || '', text: `usa o Nó de Controle ${cur.label || ''}${cur.desc ? `: ${cur.desc}` : ''} (Ação NET).` });
    case 'virus': {
      const desc = prompt('O que o vírus faz? (o Mestre define o DV e quantas Ações NET leva)');
      if (!desc) return;
      const dv = +prompt('DV do vírus (definido pelo Mestre):', '12') || 12;
      if (!spend(n, a.id)) return; save(n);
      return check(a, 'virus', 'Vírus', dv, { desc });
    }
    case 'zap': case 'slide': case 'prog': {
      const hit = findIce(n, r.arch, d.u);
      if (!hit) return;
      const ice = iceDef(hit.x);
      if (d.n === 'slide' && r.slideUsed) return toast('Slide só uma vez por turno', 'err');
      if (!spend(n, a.id)) return;
      if (d.n === 'slide') r.slideUsed = true;
      save(n);
      if (d.n === 'zap') return pair({ actor: a, label: `Zap: Interface ${D.iface}`, expr: `1d10+${D.iface}` }, { label: `${ice.name}: DEF ${ice.def}`, expr: `1d10+${ice.def}` }, { act: 'zap', arch: r.arch, ice: hit.x.uid, runner: a.id });
      if (d.n === 'slide') {
        const skunks = ar.floors.flatMap((f) => f.ice || []).filter((x) => x.id === 'skunk' && x.state === 'active' && x.target === a.id).length * 2;
        return pair({ actor: a, label: `Slide: Interface ${D.iface}${skunks ? ` − ${skunks} (Skunk)` : ''}`, expr: `1d10+${D.iface - skunks}` }, { label: `${ice.name}: PER ${ice.per}`, expr: `1d10+${ice.per}` }, { act: 'slide', arch: r.arch, ice: hit.x.uid, runner: a.id });
      }
      const p = a.data.net.programs[+d.p];
      const def = PROGRAMS.find((x) => x.id === p.id);
      const dmg = def?.dmg ? def.dmg[ICE_BY[hit.x.id] ? 1 : 0] : '2d6';
      send('actor.set', { id: a.id, path: `data.net.programs.${+d.p}.active`, value: false });
      return pair({ actor: a, label: `${p.name}: Interface ${D.iface} + ATK ${p.atk}`, expr: `1d10+${D.iface + (+p.atk || 0)}` }, { label: `${ice.name}: DEF ${ice.def}`, expr: `1d10+${ice.def}` }, { act: 'prog', arch: r.arch, ice: hit.x.uid, runner: a.id, dmg, pname: p.name });
    }
    case 'toggle': {
      const i = +d.p, p = a.data.net.programs[i];
      if (r && !spend(n, a.id)) return;
      if (r) save(n);
      send('actor.set', { id: a.id, path: `data.net.programs.${i}.active`, value: !p.active });
      return;
    }
  }
}
const blankFloor = (parent, ar) => ({ uid: randomId(6), parent, kind: 'empty', dv: ARCH_DIFF[ar.diff][1], label: '', desc: '', revealed: false });
/** Mostra/oculta a arquitetura para os jogadores — e os pontos de acesso dela no mapa junto. */
function setVisible(n, ar, vis) {
  ar.visible = vis;
  save(n);
  for (const sc of Object.values(S.world.scenes || {})) for (const t of Object.values(sc.tokens || {})) if (t.net === ar.id && t.hidden === vis) send('token.update', { scene: sc.id, id: t.id, patch: { hidden: !vis } });
  if (vis) send('chat', { text: `⌬ A arquitetura ${ar.name} agora está à vista dos netrunners.` });
  else toast(`${ar.name} oculta dos jogadores`);
}
/** Token de ponto de acesso no centro da cena (o Mestre arrasta para o lugar). */
function placeAccess(ar) {
  const sc = viewScene();
  if (!sc) return toast('Abra uma cena primeiro', 'err');
  const taken = new Set(Object.values(sc.tokens).map((t) => `${t.x},${t.y}`));
  let x = Math.floor(sc.w / 2), y = Math.floor(sc.h / 2);
  for (let i = 0; i < 40 && taken.has(`${x},${y}`); i++) { x = clamp(x + 1, 0, sc.w - 1); if (i % 6 === 5) y = clamp(y + 1, 0, sc.h - 1); }
  send('token.create', { scene: sc.id, token: { name: `Ponto de acesso · ${ar.name}`, x, y, size: 1, color: '#19f0ff', img: '/img/netap.svg', hidden: !archVisible(ar), elev: 0, conds: [], net: ar.id } });
  toast(archVisible(ar) ? 'Ponto de acesso no centro do mapa: arraste para o lugar' : 'Ponto de acesso no mapa (oculto até você revelar a arquitetura)');
}
function gmClick(d) {
  if (!isGM()) return;
  const n = net();
  const ar = n.archs[d.a] && norm(n.archs[d.a]);
  const f = ar && fby(ar, d.f);
  switch (d.g) {
    case 'gen': case 'blank': {
      const name = $('#archname')?.value.trim() || 'Arquitetura';
      const diff = $('#archdiff')?.value || 'padrao';
      const x = d.g === 'gen' ? generateArch(name, diff) : { id: randomId(8), name, diff, floors: [] };
      if (d.g === 'blank') { let p = null; for (let i = 0; i < 3; i++) { const fl = blankFloor(p, x); if (!i) Object.assign(fl, { kind: 'pass' }); x.floors.push(fl); p = fl.uid; } }
      x.visible = false; // o Mestre revela quando os jogadores a encontram
      n.archs[x.id] = x;
      save(n, { kind: 'open', uid: x.id });
      winTab = d.g === 'blank' ? 'montar' : 'mapa'; selFloor = x.floors[0]?.uid;
      return setTimeout(() => openArchWindow(x.id), 50);
    }
    case 'regen': {
      if (!confirm('Gerar de novo apaga os andares atuais. Continuar?')) return;
      const x = generateArch(ar.name, ar.diff);
      ar.floors = x.floors; selFloor = null;
      for (const r of Object.values(n.runners || {})) if (r.arch === ar.id) r.at = null;
      return save(n, { kind: 'open', uid: ar.id });
    }
    case 'del': if (confirm(`Apagar a arquitetura ${ar.name}?`)) { delete n.archs[d.a]; for (const [id, r] of Object.entries(n.runners || {})) if (r.arch === d.a) delete n.runners[id]; save(n); } return;
    case 'addroot': { const fl = blankFloor(null, ar); ar.floors.push(fl); selFloor = fl.uid; return save(n); }
    case 'addchild': {
      if (kids(ar, f.uid).length && depthOf(ar, f) < 2) return toast('Ramos só depois do 2º andar do ramo principal', 'err');
      const fl = blankFloor(f.uid, ar); ar.floors.push(fl); selFloor = fl.uid; return save(n);
    }
    case 'insert': { const fl = blankFloor(f.uid, ar); for (const k of kids(ar, f.uid)) k.parent = fl.uid; ar.floors.push(fl); selFloor = fl.uid; return save(n); }
    case 'rmfloor': {
      const rm = new Set(subtree(ar, f.uid));
      if (rm.size > 1 && !confirm(`Remover este andar e os ${rm.size - 1} abaixo dele?`)) return;
      ar.floors = ar.floors.filter((x) => !rm.has(x.uid));
      for (const r of Object.values(n.runners || {})) if (r.arch === ar.id && rm.has(r.at)) r.at = f.parent ?? null;
      selFloor = f.parent; return save(n);
    }
    case 'rmice': f.ice = (f.ice || []).filter((x) => x.uid !== d.u); if (!f.ice.length && f.kind === 'ice') f.kind = 'empty'; return save(n);
    case 'resetice': { const x = f.ice.find((z) => z.uid === d.u); x.rez = iceDef(x).rez; x.state = 'lurk'; x.target = null; return save(n); }
    case 'rmdef': f.defenses.splice(+d.i, 1); return save(n);
    case 'revall': case 'hideall': ar.floors.forEach((x) => { x.revealed = d.g === 'revall'; if (d.g === 'hideall') delete x.scanned; }); return save(n);
    case 'clrvirus': ar.virus = ''; return save(n);
    case 'vis': return setVisible(n, ar, !archVisible(ar));
    case 'ap': return placeAccess(ar);
    case 'addscan': { const rows = scanRows(ar); const last = rows[rows.length - 1]; ar.scan = [...rows, [(last?.[0] || 8) + 2, Math.max(1, (last?.[1] || 1) + 1)]]; return save(n); }
    case 'rmscan': { const rows = scanRows(ar); rows.splice(+d.i, 1); ar.scan = rows.length ? rows : [[ARCH_DIFF[ar.diff][1], 0]]; return save(n); }
    case 'defscan': delete ar.scan; return save(n);
    case 'clrscan': ar.floors.forEach((x) => delete x.scanned); return save(n);
  }
}
function onChange(e) {
  const el = e.target, d = el.dataset;
  if (d.nrsel) { selRunner = el.value; panel(); return drawWin(); }
  if (d.warch) { winArch = el.value; selFloor = null; return drawWin(); }
  if (!isGM()) return;
  const n = net();
  if (d.ga) { const ar = n.archs[winArch]; ar[d.ga] = d.ga === 'scanShow' ? +el.value : el.value; return save(n); }
  if (d.g === 'scanmin' || d.g === 'scanfl') { const ar = n.archs[d.a]; const rows = scanRows(ar).map((x) => [...x]); rows[+d.i][d.g === 'scanmin' ? 0 : 1] = Math.max(d.g === 'scanmin' ? 1 : 0, Math.round(+el.value) || 0); ar.scan = rows; return save(n); }
  if (!d.g) return;
  const ar = norm(n.archs[d.a]), f = ar && fby(ar, d.f);
  if (!f) return;
  if (d.g === 'kind') { f.kind = el.value; if (['pass', 'file', 'ctrl'].includes(f.kind) && !f.dv) f.dv = ARCH_DIFF[ar.diff][1]; }
  else if (d.g === 'dv') f.dv = +el.value || 0;
  else if (d.g === 'label') f.label = el.value;
  else if (d.g === 'desc') f.desc = el.value;
  else if (d.g === 'rev') f.revealed = el.checked;
  else if (d.g === 'addice' && el.value) {
    const def = iceDef({ id: el.value });
    if (DEMON_BY[el.value] && (f.ice || []).some((x) => DEMON_BY[x.id])) return toast('Só um Demônio por andar', 'err');
    if (ICE_BY[el.value] && (f.ice || []).filter((x) => ICE_BY[x.id]).length >= 3) return toast('No máximo 3 Black ICE por andar', 'err');
    (f.ice ||= []).push({ uid: randomId(6), id: el.value, rez: def.rez, state: 'lurk' });
    if (f.kind === 'empty') f.kind = 'ice';
  } else if (d.g === 'adddef' && el.value) {
    const def = DEFENSES.find((x) => x.id === el.value);
    (f.defenses ||= []).push({ id: def.id, dv: def.dv });
  } else return;
  save(n);
}
function onInput() {}

export function initCprNet() {
  const el = $('#tab-cnet');
  if (!el) return;
  initIceTip();
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  const typing = (root) => root && root.contains(document.activeElement) && document.activeElement.matches('input[type=text], textarea');
  const redraw = () => {
    if (!isCPR()) return;
    if (!typing(el)) panel();
    const w = cwinGet('cpr-arch');
    if (w && !typing(w.el)) drawWin();
  };
  for (const ev of ['ops', 'reset', 'actor', 'actors', 'combat']) on(ev, redraw);
  let tokTimer = null;
  on('tokens', () => { clearTimeout(tokTimer); tokTimer = setTimeout(() => { if (isCPR() && !typing(el)) panel(); }, 250); });
  on('ops', syncCombat);
  on('chat', onChat);
  let fxTimer = null;
  on('ops', () => { const fx = S.world?.ops?.net?.fx; if (!fx) return; clearTimeout(fxTimer); fxTimer = setTimeout(redraw, 1800); });
}
export { allRunners };

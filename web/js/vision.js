// Visão dinâmica (2.0): linha de visão pelo relevo do mapa, luzes dos tokens, escuridão da cena
// e memória do que cada jogador já explorou. Tudo calculado no cliente.
import { S, isGM } from './net.js';

export const visionOn = (sc) => !!sc?.vision?.on;
export const LIGHTS = [[0, 'Nenhuma'], [1, 'Vela'], [3, 'Lampião'], [4, 'Tocha'], [6, 'Lanterna'], [9, 'Holofote'], [12, 'Farol']];

const cache = { key: '', res: null };
const seenMem = new Map(); // id da cena -> Uint8Array
let saveT = 0;

function seenFor(sc) {
  let a = seenMem.get(sc.id);
  if (!a || a.length !== sc.w * sc.h) {
    a = new Uint8Array(sc.w * sc.h);
    try { const t = localStorage.getItem('lvtt.seen.' + sc.id); if (t && t.length === a.length) for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i) === 49 ? 1 : 0; } catch { /* sem armazenamento */ }
    seenMem.set(sc.id, a);
  }
  return a;
}
function saveSeen(sc, a) {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem('lvtt.seen.' + sc.id, Array.from(a, (v) => (v ? '1' : '0')).join('')); } catch { /* cheio */ } }, 800);
}
/** Esquece o que o jogador explorou nesta cena (o Mestre usa para "reiniciar a exploração" de todos). */
export function forgetSeen(id) { seenMem.delete(id); try { localStorage.removeItem('lvtt.seen.' + id); } catch { /* nada */ } cache.key = ''; }

const isPlayerTok = (t) => { const a = S.world.actors[t.actor]; return !!a?.owner && S.world.users[a.owner]?.role !== 'gm'; };
const fp = (t) => Math.max(1, Math.round(t.size >= 1 ? t.size : 1));

// Paredes (como no Foundry): cada parede restringe visão e luz como "normal" (bloqueia), "limited" (só bloqueia
// com duas no caminho — terreno) ou "none"; porta aberta não restringe; "dir" faz bloquear só de um lado.
let SIGHT = [], LIGHT = [];
function wallSegs(sc, key) {
  return Object.values(sc.walls || {}).filter((w) => w[key] && w[key] !== 'none' && !(w.door && w.door !== 'none' && w.ds === 'open'))
    .map((w) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, lim: w[key] === 'limited', dir: w.dir || 'both' }));
}
const crs = (ox, oy, ax, ay, px, py) => (ax - ox) * (py - oy) - (ay - oy) * (px - ox);
const pos = (d) => d >= -1e-9;
function crossWall(segs, ax, ay, bx, by) {
  let lim = 0;
  for (const w of segs) {
    const d1 = crs(w.x1, w.y1, w.x2, w.y2, ax, ay), d2 = crs(w.x1, w.y1, w.x2, w.y2, bx, by);
    if (pos(d1) === pos(d2)) continue;
    if (pos(crs(ax, ay, bx, by, w.x1, w.y1)) === pos(crs(ax, ay, bx, by, w.x2, w.y2))) continue;
    if ((w.dir === 'left' && !(d1 < 0)) || (w.dir === 'right' && !(d1 > 0))) continue;
    if (!w.lim || ++lim >= 2) return true;
  }
  return false;
}
/** Linha de visão de (ax, ay, altura do olho) até o centro da célula (bx, by). */
function los(sc, ax, ay, eye, bx, by, wall, segs = SIGHT) {
  if (segs.length && crossWall(segs, ax, ay, bx + 0.5, by + 0.5)) return false;
  const dx = bx + 0.5 - ax, dy = by + 0.5 - ay, d = Math.hypot(dx, dy);
  const n = Math.ceil(d * 2.2);
  let px = -1, py = -1;
  for (let k = 1; k < n; k++) {
    const x = Math.floor(ax + (dx * k) / n), y = Math.floor(ay + (dy * k) / n);
    if (x === px && y === py) continue;
    px = x; py = y;
    if (x === bx && y === by) break;
    if (sc.cells[y * sc.w + x][0] - eye >= wall) return false;
  }
  return true;
}

/**
 * Resultado: { vis (vê agora), lit (0..1 luz), litc (cor da luz mais forte), seen (já explorou; jogador),
 * party (algum jogador vê; para o Mestre), dark, lights: [{x, y, r, c}] }.
 */
export function computeVision(sc) {
  if (!visionOn(sc)) return null;
  const vs = sc.vision, gm = isGM();
  const wall = Math.max(1, +vs.wall || 2), range = Math.max(2, +vs.range || 40), dark = Math.min(1, Math.max(0, +vs.dark || 0));
  const toks = Object.values(sc.tokens);
  let hs = 0;
  for (let i = 0; i < sc.cells.length; i += 1) hs = (hs * 31 + sc.cells[i][0] * (i + 7)) | 0;
  const key = [sc.id, S.me?.id, gm, sc.w, sc.h, hs, JSON.stringify(vs), JSON.stringify(sc.walls || null), toks.map((t) => `${t.id}:${t.x},${t.y},${t.elev | 0},${t.light || 0},${t.lightc || ''},${S.world.actors[t.actor]?.owner || ''},${t.size}`).join('|')].join('#');
  if (cache.key === key) return cache.res;
  SIGHT = wallSegs(sc, 'sight'); LIGHT = wallSegs(sc, 'light');
  const N = sc.w * sc.h;
  const H = (x, y) => sc.cells[y * sc.w + x][0];
  // luzes
  const lit = new Float32Array(N), litc = new Array(N);
  const lights = [];
  for (const t of toks) {
    const r = +t.light || 0;
    if (r <= 0) continue;
    const s = fp(t), cx = t.x + s / 2, cy = t.y + s / 2;
    const eye = H(Math.min(sc.w - 1, Math.floor(cx)), Math.min(sc.h - 1, Math.floor(cy))) + (t.elev | 0) + 1;
    const c = /^#[0-9a-f]{6}$/i.test(t.lightc || '') ? t.lightc : '#ffb45a';
    lights.push({ x: cx, y: cy, r, c, id: t.id });
    const R = Math.ceil(r);
    for (let y = Math.max(0, Math.floor(cy - R - 1)); y < Math.min(sc.h, cy + R + 1); y++)
      for (let x = Math.max(0, Math.floor(cx - R - 1)); x < Math.min(sc.w, cx + R + 1); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d > r + 0.5) continue;
        const i = y * sc.w + x;
        const v = Math.max(0, 1 - Math.pow(Math.max(0, d - 0.5) / r, 2));
        if (v <= lit[i] || !los(sc, cx, cy, eye, x, y, wall, LIGHT)) continue;
        lit[i] = v; litc[i] = c;
      }
  }
  // quem enxerga: jogador = os próprios tokens (sem nenhum, a visão do grupo); Mestre = todos os dos jogadores
  let eyes = toks.filter((t) => (gm ? isPlayerTok(t) : S.world.actors[t.actor]?.owner === S.me.id));
  if (!gm && !eyes.length) eyes = toks.filter(isPlayerTok);
  const vis = new Uint8Array(N);
  for (const t of eyes) {
    const s = fp(t), cx = t.x + s / 2, cy = t.y + s / 2;
    const eye = H(Math.min(sc.w - 1, Math.floor(cx)), Math.min(sc.h - 1, Math.floor(cy))) + (t.elev | 0) + 1;
    for (let y = Math.max(0, Math.floor(cy - range)); y < Math.min(sc.h, cy + range); y++)
      for (let x = Math.max(0, Math.floor(cx - range)); x < Math.min(sc.w, cx + range); x++) {
        const i = y * sc.w + x;
        if (vis[i]) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d > range) continue;
        // no escuro só se enxerga o que está iluminado (ou colado no token)
        if (dark >= 0.5 && d > s / 2 + 1.1 && lit[i] < 0.05) continue;
        if (los(sc, cx, cy, eye, x, y, wall)) vis[i] = 1;
      }
  }
  let seen = null;
  if (!gm) {
    seen = seenFor(sc);
    let ch = false;
    for (let i = 0; i < N; i++) if (vis[i] && !seen[i]) { seen[i] = 1; ch = true; }
    if (ch) saveSeen(sc, seen);
  }
  const res = { vis, lit, litc, seen, dark, lights, eyes: eyes.length };
  cache.key = key; cache.res = res;
  return res;
}

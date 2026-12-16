// Renderização isométrica do mapa, câmera, tokens e ferramentas (mover, régua, ping, editor).
import { S, on, emit, send, isGM, viewScene, canControl, createActor } from './net.js';
import { opaqueBox, fitBox } from './tokfit.js';
import { modOn, fxOn } from './modules.js';
import { pickLine } from './voice.js';
import { clamp, CONDS, toast } from './util.js';
import { M_PER_CELL, soMoveCells, isSOKind } from './so-data.js';
import { OPT, lockOnFx, attackFx, boomFx, floatText, bubble, quip, sfx, shakeOf, statusFx, drawWorldFx, drawOverlayFx } from './fx.js';
import { drawCprFx } from './cpr-fx.js';
import { computeVision } from './vision.js';
import { isSkyBg, drawSky, hashStr } from './sky.js';
import { wallsVisible } from './walls.js';
import { drawWeather } from './weather.js';
import { drawDndFx, initDndFx } from './dnd-fx.js';
import { lancerPack, lancerBoom, lancerLock } from './lancer-jb2a.js';
import { drawLwfx, initLwfx, lwfxLock } from './lwfx.js';
import { derived as cprDerived } from './cpr.js';
import { derive as dndDerive, isDNDActor } from './dnd.js';
import { tokenBadge } from './dnd-efx.js';
import { derive as daDerive, isDAActor } from './da.js';
const isCPRKind = (k) => k === 'edge' || k === 'cnpc';
const cprMove = (a, t) => ((t?.conds || []).includes('CAI') || (t?.conds || []).includes('AGR') ? 0 : cprDerived(a).move);

/** Fala própria do personagem (boss / importante): balão sobre o token, lida pela voz do navegador. */
const sayLine = (tokenId, a, l) => bubble(tokenId, l.text, true);

export const TERRAINS = [
  { n: 'Concreto', c: '#8d939c' },
  { n: 'Metal', c: '#5f6b7a' },
  { n: 'Terra', c: '#8a6a4a' },
  { n: 'Grama', c: '#5e8f4e' },
  { n: 'Areia', c: '#cdb47c' },
  { n: 'Rocha', c: '#77706a' },
  { n: 'Água', c: '#3f7fb5' },
  { n: 'Lava', c: '#e2572b' },
  { n: 'Gelo', c: '#b5dcea' },
  { n: 'Asfalto', c: '#3c4048' },
  { n: 'Painel', c: '#27405c' },
  { n: 'Neve', c: '#e6ecf0' },
];
export const DECOS = ['Nenhum', 'Árvore', 'Pedra', 'Caixote', 'Barreira', 'Destroços', 'Objetivo', 'Terreno difícil', 'Zona de perigo', 'Torre', 'Cristal', 'Arbusto'];

const TW = 64, TH = 32, HZ = 16;
const CS = 56; // lado da célula na visão 2D
const is2d = (sc) => sc?.view === '2d';
/** Coordenada do mapa (contínua) → ponto no mundo desenhado, conforme a visão da cena. */
function wpt(sc, u, v, h = 0) {
  const [cx, cy] = rotPt(sc, u, v);
  return is2d(sc) ? [cx * CS, cy * CS] : [(cx - cy) * TW / 2, (cx + cy) * TH / 2 - h * HZ];
}

export const V = {
  cam: { x: 0, y: 0, z: 1, rot: 0 },
  tool: 'select',
  sel: null,
  hover: null,
  grid: true,
  brush: { mode: 'raise', size: 1, level: 1, terrain: 0, deco: 1 },
  ruler: null,
  drag: null,
  target: null,
  hoverTok: null,
  tpl: { shape: 'blast', n: 1 },
  tplDrag: null,
  tplMove: null,
  tplPending: null,
  fogB: { mode: 'hide', size: 2, shape: 'brush' },
  ink: { color: '#ff4d6a', lw: 3, mode: 'pen', size: 1 },
  fogStroke: null,
  sketch: null,
  // 2.2 mapa vivo
  wallK: 'wall', wallDrag: null, wallChain: null, wallHover: null, wallSel: [], wallEnd: null,
  trigEd: null, trigPaint: null, pickPt: null,
  calib: null, // Configurar mapa: {done(box), a, b} enquanto o Mestre desenha a caixa de calibração
};

// ------------------------------------------------- 2.0: névoa de guerra e desenhos
/** Célula coberta pela névoa? (sem névoa na cena = tudo visível) */
export const fogged = (sc, i) => !!sc?.fog && sc.fog.charCodeAt(i) === 49;
/** O jogador vê esta célula? O Mestre vê tudo. */
const hiddenByFog = (sc, x, y) => !isGM() && fogged(sc, clamp(y, 0, sc.h - 1) * sc.w + clamp(x, 0, sc.w - 1));
function fogCells(sc, cell) {
  const n = V.fogB.size, out = [];
  const x0 = cell.x - Math.floor((n - 1) / 2), y0 = cell.y - Math.floor((n - 1) / 2);
  for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) if (x >= 0 && y >= 0 && x < sc.w && y < sc.h) out.push(y * sc.w + x);
  return out;
}
function fogRectCells(sc, a, b) {
  const out = [];
  for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) out.push(y * sc.w + x);
  return out;
}
/** Muda células da névoa na cópia local (o envio é no soltar). */
export function fogSet(sc, cells, val) {
  const n = sc.w * sc.h;
  const arr = (sc.fog && sc.fog.length === n ? sc.fog : '0'.repeat(n)).split('');
  let ch = false;
  for (const i of cells) if (i >= 0 && i < n && arr[i] !== val) { arr[i] = val; ch = true; }
  if (ch) { sc.fog = arr.join(''); mapDirty = true; dirty = true; }
  return ch;
}
export function fogSend(sc) { send('scene.update', { id: sc.id, patch: { fog: sc.fog || '' } }); }
/** Polígono da célula (topo + laterais até o chão); chato = na altura 0. */
function cellPrism(sc, e, flat) {
  const hgt = flat ? 0 : sc.cells[e.i][0];
  if (is2d(sc)) { const x0 = e.rx * CS, y0 = e.ry * CS; return [[x0, y0], [x0 + CS, y0], [x0 + CS, y0 + CS], [x0, y0 + CS]]; }
  const X = (e.rx - e.ry) * TW / 2, B = (e.rx + e.ry) * TH / 2, Yt = B - hgt * HZ, Yb = B + 0.75 * HZ;
  return [[X, Yt], [X + TW / 2, Yt + TH / 2], [X + TW / 2, Yb + TH / 2], [X, Yb + TH], [X - TW / 2, Yb + TH / 2], [X - TW / 2, Yt + TH / 2]];
}
/** Escuridão, memória (já explorado) e brilho das luzes por cima de uma célula. */
function shadeVision(sc, e, VS, gm) {
  const i = e.i, L = VS.lit[i];
  let a = 0;
  if (!VS.vis[i]) a = gm ? 0.3 : 0.66; // fora da vista: memória (jogador) ou ninguém vê (Mestre)
  if (VS.dark > 0) a = Math.max(a, VS.dark * (gm ? 0.5 : 0.85) * (1 - L));
  const pts = cellPrism(sc, e, false);
  if (a > 0.01) poly(pts, `rgba(3,5,14,${a.toFixed(3)})`, null);
  if (L > 0.02 && VS.dark > 0 && (gm || VS.vis[i])) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    poly(pts, hexA(VS.litc[i], 0.13 * L * VS.dark), null);
    ctx.restore();
  }
}
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`; }
function drawFog(sc, e) {
  const gm = isGM();
  const flat = !gm; // para o jogador a névoa é chata: não entrega a forma do terreno
  const hgt = flat ? 0 : sc.cells[e.i][0];
  let pts;
  if (is2d(sc)) { const x0 = e.rx * CS, y0 = e.ry * CS; pts = [[x0, y0], [x0 + CS, y0], [x0 + CS, y0 + CS], [x0, y0 + CS]]; }
  else {
    const X = (e.rx - e.ry) * TW / 2, B = (e.rx + e.ry) * TH / 2, Yt = B - hgt * HZ, Yb = B + 0.75 * HZ;
    pts = [[X, Yt], [X + TW / 2, Yt + TH / 2], [X + TW / 2, Yb + TH / 2], [X, Yb + TH], [X - TW / 2, Yb + TH / 2], [X - TW / 2, Yt + TH / 2]];
  }
  if (gm) {
    poly(pts, 'rgba(18,10,40,.5)', null);
    ctx.strokeStyle = 'rgba(170,140,255,.22)'; ctx.lineWidth = Math.max(0.6, U * 0.6);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.stroke();
    return;
  }
  const hsh = (Math.imul(e.x + 1, 73856093) ^ Math.imul(e.y + 1, 19349663)) >>> 0;
  const c = 9 + (hsh % 4);
  const col = `rgb(${c - 3},${c},${c + 6})`;
  poly(pts, col, col, 1.2);
}
/** Ponto do mapa -> tela, na altura do chão daquela célula. */
function groundPt(sc, u, v) {
  const x = clamp(Math.floor(u), 0, sc.w - 1), y = clamp(Math.floor(v), 0, sc.h - 1);
  return wpt(sc, u, v, sc.cells[y * sc.w + x]?.[0] || 0);
}
function drawSketch(sc, t) {
  const pts = t.pts || [];
  if (!pts.length) return;
  if (!isGM() && pts.every(([u, v]) => hiddenByFog(sc, Math.floor(u), Math.floor(v)))) return;
  const col = validHex(t.ink || t.color);
  if (t.text) {
    const [x, y] = groundPt(sc, pts[0][0], pts[0][1]);
    const fs0 = 13 * (+t.size || 1);
    ctx.font = `700 ${fs0}px "Segoe UI", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineJoin = 'round';
    for (const [i, ln] of String(t.text).split('\n').entries()) { ctx.strokeText(ln, x, y + i * fs0 * 1.15); ctx.fillStyle = col; ctx.fillText(ln, x, y + i * fs0 * 1.15); }
    return;
  }
  const scr = pts.map(([u, v]) => groundPt(sc, u, v));
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  if (t.shape === 'rect' && scr.length >= 2) {
    const [a, b] = pts;
    const cs = [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]].map(([u, v]) => groundPt(sc, u, v));
    cs.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  } else if (t.shape === 'circle' && scr.length >= 2) {
    const [a, b] = pts, r = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = 0; k <= 48; k++) { const an = (k / 48) * Math.PI * 2; const [x, y] = groundPt(sc, a[0] + Math.cos(an) * r, a[1] + Math.sin(an) * r); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  } else scr.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  const lw = +t.lw || 3;
  ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = lw + 2.5; ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
  if (t.shape === 'arrow' && scr.length >= 2) {
    const [x1, y1] = scr[scr.length - 1], [x0, y0] = scr[scr.length - 2], an = Math.atan2(y1 - y0, x1 - x0), L = 10 + lw * 2;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - L * Math.cos(an - 0.45), y1 - L * Math.sin(an - 0.45)); ctx.lineTo(x1 - L * Math.cos(an + 0.45), y1 - L * Math.sin(an + 0.45)); ctx.closePath();
    ctx.fillStyle = col; ctx.fill();
  }
  ctx.restore();
}
/** Desenho mais perto do ponto (para a borracha). */
function sketchAt(sc, u, v) {
  let best = null, bd = 0.45;
  const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-9; const k = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L, 0, 1); return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy); };
  for (const t of Object.values(sc.templates || {})) {
    if (t.kind !== 'draw' || !(isGM() || t.user === S.me.id)) continue;
    const P = t.pts || [];
    let d = 99;
    if (t.text) d = Math.hypot(P[0][0] - u, P[0][1] - v) - 0.3;
    else if (t.shape === 'rect' && P.length >= 2) { const [a, b] = P; const c = [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]; for (let i = 0; i < 4; i++) d = Math.min(d, seg([u, v], c[i], c[(i + 1) % 4])); }
    else if (t.shape === 'circle' && P.length >= 2) d = Math.abs(Math.hypot(u - P[0][0], v - P[0][1]) - Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]));
    else for (let i = 1; i < P.length; i++) d = Math.min(d, seg([u, v], P[i - 1], P[i]));
    if (P.length === 1 && !t.text) d = Math.hypot(P[0][0] - u, P[0][1] - v);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}


// ------------------------------------------- 2.2: mapa vivo (paredes, portas, janelas, gatilhos)
// Paredes como no Foundry: segmentos em qualquer ângulo, com tipo (aparência) e restrições. Ver src/map.rs.
const WALLC = {
  wall: ['#3a3f48', '#e6ebf2'], terrain: ['rgba(90,170,80,.35)', '#8fe07f'], invisible: ['rgba(120,190,255,.12)', '#7fd4ff'],
  ethereal: ['rgba(170,120,255,.25)', '#c9a6ff'], door: ['#7a4a22', '#ffb45a'], secret: ['rgba(150,90,255,.30)', '#c9a6ff'], window: ['rgba(120,190,255,.28)', '#7fd4ff'],
};
const WALL_H = 1.7;
const doorHits = [];
let lastWallClick = { id: null, t: 0 };
const isDoor = (w) => !!w && w.door && w.door !== 'none';
const wOpen = (w) => isDoor(w) && w.ds === 'open';
const wLocked = (w) => isDoor(w) && w.ds === 'locked';
/** Altura do chão num ponto de parede (a maior das células em volta). */
function pieceH(sc, u, v) {
  let h = 0;
  for (const [dx, dy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
    const x = Math.floor(u + dx), y = Math.floor(v + dy);
    if (x >= 0 && y >= 0 && x < sc.w && y < sc.h) h = Math.max(h, sc.cells[y * sc.w + x][0]);
  }
  return h;
}
const fogAll = (sc, u, v) => [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].every(([dx, dy]) => hiddenByFog(sc, Math.floor(u + dx), Math.floor(v + dy)));
/** Divide a parede em pedaços de até 1 quadrado (cada um acompanha a altura do chão). */
function wallPieces(w) {
  const n = Math.max(1, Math.ceil(Math.hypot(w.x2 - w.x1, w.y2 - w.y1)));
  const out = [];
  for (let i = 0; i < n; i++) out.push([w.x1 + ((w.x2 - w.x1) * i) / n, w.y1 + ((w.y2 - w.y1) * i) / n, w.x1 + ((w.x2 - w.x1) * (i + 1)) / n, w.y1 + ((w.y2 - w.y1) * (i + 1)) / n]);
  return out;
}
function doorIcon(x, y, w) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, 11, 0, 7);
  ctx.fillStyle = wOpen(w) ? 'rgba(16,16,20,.78)' : '#2a1a0c'; ctx.fill();
  ctx.lineWidth = 1.6; ctx.strokeStyle = wLocked(w) ? '#ff5a4a' : w.door === 'secret' ? '#c9a6ff' : '#ffb45a'; ctx.stroke();
  ctx.font = '13px "Segoe UI Emoji", "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.fillText(wLocked(w) ? '🔒' : wOpen(w) ? '◫' : '🚪', x, y + 0.5);
  ctx.restore();
}
/** Coordenadas da parede, já com a ponta sendo arrastada (prévia). */
const wallCoords = (id, w) => (V.wallEnd?.id === id ? { ...w, ...(V.wallEnd.end === 1 ? { x1: V.wallEnd.x, y1: V.wallEnd.y } : { x2: V.wallEnd.x, y2: V.wallEnd.y }) } : w);
function drawWalls(sc) {
  doorHits.length = 0;
  if (!sc.walls) return;
  const gm = isGM(), flat = is2d(sc), tool = V.tool === 'wall' && gm;
  const lines = wallsVisible(sc, gm, V.tool); // como no Foundry: fora da ferramenta W, só os ícones de porta
  for (const [id, w0] of Object.entries(sc.walls)) {
    const w = wallCoords(id, w0);
    const door = isDoor(w), open = wOpen(w);
    const [fill, edge] = WALLC[w.k] || WALLC.wall;
    const sel = tool && V.wallSel.includes(id);
    const ghost = w.k === 'invisible' || w.k === 'ethereal';
    if (!gm && w.k === 'invisible') continue;
    let shown = false;
    for (const [u1, v1, u2, v2] of wallPieces(w)) {
      const mu = (u1 + u2) / 2, mv = (v1 + v2) / 2;
      if (!gm && fogAll(sc, mu, mv)) continue;
      shown = true;
      if (!lines) continue;
      const h = pieceH(sc, mu, mv);
      const b1 = wpt(sc, u1, v1, h), b2 = wpt(sc, u2, v2, h);
      ctx.save();
      if (open || (ghost && !tool && gm)) {
        ctx.setLineDash([4, 4]); ctx.strokeStyle = edge; ctx.globalAlpha = open ? 0.75 : 0.45; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(b2[0], b2[1]); ctx.stroke();
      } else if (flat || ghost) {
        ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = ghost ? 6 : 10;
        ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(b2[0], b2[1]); ctx.stroke();
        ctx.strokeStyle = edge; ctx.lineWidth = w.k === 'window' || ghost ? 3 : 5;
        if (w.k === 'secret' || ghost) ctx.setLineDash([6, 4]);
        ctx.stroke();
      } else {
        const t1 = wpt(sc, u1, v1, h + WALL_H), t2 = wpt(sc, u2, v2, h + WALL_H);
        if (w.k === 'secret') ctx.setLineDash([5, 4]);
        poly([b1, b2, t2, t1], fill, edge, 1);
        ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(t1[0], t1[1]); ctx.lineTo(t2[0], t2[1]); ctx.stroke();
        if (w.k === 'window') { const m1 = wpt(sc, u1, v1, h + WALL_H * 0.5), m2 = wpt(sc, u2, v2, h + WALL_H * 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m1[0], m1[1]); ctx.lineTo(m2[0], m2[1]); ctx.stroke(); }
      }
      if (sel) { ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(b2[0], b2[1]); ctx.stroke(); }
      ctx.restore();
    }
    if (!shown) continue;
    const mu = (w.x1 + w.x2) / 2, mv = (w.y1 + w.y2) / 2, hm = pieceH(sc, mu, mv);
    if (tool) {
      // pontas (arrastáveis) e a seta de "um lado só"
      for (const [u, v] of [[w.x1, w.y1], [w.x2, w.y2]]) { const p = wpt(sc, u, v, pieceH(sc, u, v)); ctx.beginPath(); ctx.arc(p[0], p[1], sel ? 5 : 3, 0, 7); ctx.fillStyle = sel ? '#ffd23a' : edge; ctx.fill(); }
      if (w.dir && w.dir !== 'both') {
        const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, nx = (w.y2 - w.y1) / L, ny = -(w.x2 - w.x1) / L; // normal à esquerda (y para baixo)
        const s = w.dir === 'left' ? 1 : -1;
        const a = wpt(sc, mu, mv, hm), b = wpt(sc, mu + nx * 0.45 * s, mv + ny * 0.45 * s, hm);
        ctx.save(); ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.beginPath(); ctx.arc(b[0], b[1], 3, 0, 7); ctx.fillStyle = '#ffd23a'; ctx.fill(); ctx.restore();
      }
    }
    if (door) {
      const p = wpt(sc, mu, mv, hm + (flat ? 0 : WALL_H * 0.55));
      doorHits.push({ id, x: p[0], y: p[1], r: 12 });
      doorIcon(p[0], p[1], w);
    }
  }
}
function wallPreview(sc) {
  if (V.tool !== 'wall' || !isGM()) return;
  const dot = (x, y, c) => { const p = wpt(sc, x, y, pieceH(sc, x, y)); ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, 7); ctx.fillStyle = c; ctx.fill(); };
  const line = (a, b) => {
    const p1 = wpt(sc, a.x, a.y, pieceH(sc, a.x, a.y)), p2 = wpt(sc, b.x, b.y, pieceH(sc, b.x, b.y));
    ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = (WALLC[V.wallK] || WALLC.wall)[1]; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke(); ctx.restore();
    dot(a.x, a.y, '#ffd23a'); dot(b.x, b.y, '#fff');
  };
  if (V.wallDrag) line(V.wallDrag.a, V.wallDrag.b);
  else if (V.wallChain && V.wallHover) line(V.wallChain, V.wallHover);
  else if (V.wallHover && V.wallK !== 'select') dot(V.wallHover.x, V.wallHover.y, 'rgba(255,255,255,.8)');
}
function cellQuad(sc, i, inset = 0.05) {
  const x = i % sc.w, y = Math.floor(i / sc.w), h = sc.cells[i]?.[0] || 0;
  return [[x + inset, y + inset], [x + 1 - inset, y + inset], [x + 1 - inset, y + 1 - inset], [x + inset, y + 1 - inset]].map(([u, v]) => wpt(sc, u, v, h));
}
function drawTriggers(sc) {
  const gm = isGM(), tool = V.tool === 'trig' && gm, ed = tool ? V.trigEd : null;
  for (const t of Object.values(sc.triggers || {})) {
    if (ed && ed.id === t.id) continue;
    const off = t.on === false || (t.once !== false && t.used), click = t.mode === 'click';
    if (gm) {
      if (off && !tool) continue;
      const a = tool ? 1 : 0.55;
      const col = off ? `rgba(140,140,150,${0.2 * a})` : click ? `rgba(255,210,58,${0.24 * a})` : `rgba(255,70,50,${0.26 * a})`;
      const ec = off ? '#8a8f99' : click ? '#ffd23a' : '#ff5a3a';
      for (const c of t.cells) poly(cellQuad(sc, c), col, tool ? ec : null, 0.8);
    } else if (t.vis) for (const c of t.cells) { if (!hiddenByFog(sc, c % sc.w, Math.floor(c / sc.w))) poly(cellQuad(sc, c), 'rgba(255,210,58,.13)', 'rgba(255,210,58,.5)', 0.8); }
    if (!gm && !t.vis) continue;
    const c0 = t.cells[0], x = c0 % sc.w, y = Math.floor(c0 / sc.w);
    if (!gm && hiddenByFog(sc, x, y)) continue;
    const p = wpt(sc, x + 0.5, y + 0.5, (sc.cells[c0]?.[0] || 0) + 0.7);
    ctx.save();
    ctx.globalAlpha = off ? 0.45 : 1;
    ctx.font = '15px "Segoe UI Emoji", "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    ctx.fillText(t.icon || (click ? '🕹' : '⚠'), p[0], p[1]);
    ctx.shadowBlur = 0;
    if (tool) { ctx.font = '700 10px "Segoe UI", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(t.name || '', p[0], p[1] + 14); ctx.fillStyle = '#fff'; ctx.fillText(t.name || '', p[0], p[1] + 14); }
    ctx.restore();
  }
  if (ed) for (const c of ed.cells) poly(cellQuad(sc, c), 'rgba(25,240,255,.28)', '#19f0ff', 1);
}
const segDist = (u, v, w) => {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L = dx * dx + dy * dy || 1e-9;
  const k = clamp(((u - w.x1) * dx + (v - w.y1) * dy) / L, 0, 1);
  return Math.hypot(u - w.x1 - k * dx, v - w.y1 - k * dy);
};
/** Parede mais perto de um ponto do mapa (para selecionar / escolher porta). */
export function wallAt(sc, u, v, onlyDoor = false, maxD = 0.3) {
  let best = null, bd = maxD;
  for (const [id, w] of Object.entries(sc.walls || {})) {
    if (onlyDoor && !isDoor(w)) continue;
    const d = segDist(u, v, w);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}
/** Encaixe na grade: vértices e meios (como o Foundry); Shift = livre. */
const snapW = (sc, u, v, free) => (free ? { x: clamp(Math.round(u * 100) / 100, 0, sc.w), y: clamp(Math.round(v * 100) / 100, 0, sc.h) } : { x: clamp(Math.round(u * 2) / 2, 0, sc.w), y: clamp(Math.round(v * 2) / 2, 0, sc.h) });
function wallDown(sc, mx, my, ev) {
  const [u, v] = mapPt(sc, mx, my);
  const sp = snapW(sc, u, v, ev.shiftKey);
  const hit = wallAt(sc, u, v), now = performance.now();
  // duplo clique numa parede: configurar (qualquer ferramenta de parede)
  if (hit && lastWallClick.id === hit && now - lastWallClick.t < 400) {
    lastWallClick = { id: null, t: 0 }; V.wallDrag = null; V.wallChain = null;
    if (!V.wallSel.includes(hit)) V.wallSel = [hit];
    emit('wallcfg', hit); redraw(); return;
  }
  lastWallClick = { id: hit, t: now };
  // ponta de uma parede selecionada: arrastar
  for (const id of V.wallSel) {
    const w = sc.walls?.[id];
    if (!w) continue;
    for (const end of [1, 2]) if (Math.hypot(u - w['x' + end], v - w['y' + end]) < 0.3) { V.wallEnd = { id, end, x: w['x' + end], y: w['y' + end] }; return; }
  }
  if (V.wallK === 'select') {
    if (hit) V.wallSel = ev.shiftKey ? (V.wallSel.includes(hit) ? V.wallSel.filter((x) => x !== hit) : [...V.wallSel, hit]) : [hit];
    else if (!ev.shiftKey) V.wallSel = [];
    emit('wallsel'); redraw(); return;
  }
  V.wallDrag = { a: V.wallChain || sp, b: sp, chain: !!V.wallChain, sx: mx, sy: my, moved: false };
  redraw();
}
function wallMove(sc, ev) {
  const [u, v] = mapPt(sc, ev.offsetX, ev.offsetY);
  const sp = snapW(sc, u, v, ev.shiftKey);
  if (V.wallEnd) { V.wallEnd.x = sp.x; V.wallEnd.y = sp.y; redraw(); return; }
  if (V.wallDrag) {
    if (Math.hypot(ev.offsetX - V.wallDrag.sx, ev.offsetY - V.wallDrag.sy) > 6) V.wallDrag.moved = true;
    V.wallDrag.b = sp; redraw(); return;
  }
  if (sp.x !== V.wallHover?.x || sp.y !== V.wallHover?.y) { V.wallHover = sp; redraw(); }
}
function wallUp(sc, ev) {
  if (V.wallEnd) {
    const e = V.wallEnd;
    V.wallEnd = null;
    const w = sc.walls?.[e.id];
    if (w && (w['x' + e.end] !== e.x || w['y' + e.end] !== e.y)) send('wall.update', { scene: sc.id, id: e.id, patch: { ['x' + e.end]: e.x, ['y' + e.end]: e.y } });
    redraw(); return;
  }
  if (!V.wallDrag) return;
  const { a, b, chain, moved } = V.wallDrag;
  V.wallDrag = null;
  if (Math.hypot(b.x - a.x, b.y - a.y) >= 0.1) {
    send('wall.add', { scene: sc.id, walls: [{ x1: a.x, y1: a.y, x2: b.x, y2: b.y, k: V.wallK }] });
    // clique a clique (ou Ctrl ao soltar) continua a corrente; arrastar sem Ctrl faz um trecho só
    V.wallChain = chain || !moved || ev.ctrlKey ? b : null;
  } else V.wallChain = chain ? null : b; // clique parado começa a corrente; no mesmo ponto termina
  redraw();
}
export function doorAt(mx, my) {
  const [X, Y] = toWorld(mx, my);
  return doorHits.find((h) => Math.hypot(h.x - X, h.y - Y) <= h.r + 2)?.id || null;
}
function toggleDoor(sc, id) {
  const w = sc.walls?.[id];
  if (!w) return;
  if (wLocked(w) && !isGM()) { toast('🔒 A porta está trancada', 'err'); return; }
  send('wall.door', { scene: sc.id, id, open: !wOpen(w) });
}
/** Mestre, botão direito no 🚪: tranca / destranca (como no Foundry). */
function lockDoor(sc, id) {
  const w = sc.walls?.[id];
  if (w) send('wall.update', { scene: sc.id, id, patch: { ds: wLocked(w) ? 'closed' : 'locked' } });
}
function trigPaintCell(cell) {
  const ed = V.trigEd;
  if (!ed || !V.trigPaint) return;
  if (V.trigPaint === 'add') { if (ed.cells.size < 400) ed.cells.add(cell.i); } else ed.cells.delete(cell.i);
  emit('trigcells'); redraw();
}
function trigDown(sc, cell, ev) {
  if (V.trigEd) { V.trigPaint = ev.shiftKey || V.trigEd.cells.has(cell.i) ? 'rm' : 'add'; trigPaintCell(cell); return; }
  const t = Object.values(sc.triggers || {}).find((g) => g.cells.includes(cell.i));
  emit('trigpick', t?.id || null);
}
/** Jogador clica numa alavanca/botão visível: usa com o token dele (o selecionado ou o mais perto). */
function clickTrig(sc, cell, mx, my) {
  if (!cell || isGM() || tokenAt(mx, my)) return false;
  const t = Object.values(sc.triggers || {}).find((g) => g.mode === 'click' && g.vis && g.cells.includes(cell.i));
  if (!t) return false;
  const mine = (tk) => tk && S.world.actors[tk.actor]?.owner === S.me.id;
  let tok = V.sel && mine(sc.tokens[V.sel]) ? V.sel : null;
  if (!tok) tok = Object.values(sc.tokens).filter(mine).sort((a, b) => Math.hypot(a.x - cell.x, a.y - cell.y) - Math.hypot(b.x - cell.x, b.y - cell.y))[0]?.id || null;
  if (!tok) { toast('Você não tem um token nesta cena', 'err'); return true; }
  send('trigger.use', { scene: sc.id, id: t.id, token: tok });
  return true;
}

window.addEventListener('dblclick', (e) => {
  if (e.target?.id !== 'stage' || V.tool !== 'wall' || !isGM() || document.querySelector('#wallcfg')) return;
  const sc = viewScene();
  if (!sc) return;
  const [u, v] = mapPt(sc, e.offsetX, e.offsetY), id = wallAt(sc, u, v);
  if (id) { V.wallChain = null; V.wallDrag = null; emit('wallcfg', id); }
});

// ------------------------------------------- calibração da grade (Configurar mapa)
/** Arma a calibração: o próximo arraste no mapa desenha uma caixa e chama done({u1, v1, u2, v2}) ao soltar. */
export function startCalib(done) { V.calib = { done, a: null, b: null }; if (cv) cv.style.cursor = 'crosshair'; redraw(); }
export function stopCalib() { V.calib = null; if (cv) cv.style.cursor = V.tool === 'select' ? 'default' : 'crosshair'; redraw(); }
function calibPreview(sc) {
  const c = V.calib;
  if (!c?.a || !c.b) return;
  const pts = [[c.a.u, c.a.v], [c.b.u, c.a.v], [c.b.u, c.b.v], [c.a.u, c.b.v]].map(([u, v]) => wpt(sc, u, v, 0));
  ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.strokeStyle = '#6cf0d2'; ctx.fillStyle = 'rgba(108,240,210,.12)';
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}

// ------------------------------------------- setas do teclado movem o token selecionado (como no Foundry)
const held = new Set(), pend = new Set(); // pend: setas apertadas desde o último passo (um toque rápido conta)
let arrowT = 0, lastArrow = 0;
window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => held.clear());
function arrowToken(k) {
  const sc = viewScene(), t = V.sel && sc?.tokens[V.sel];
  if (!t || !(isGM() || canControl(S.world.actors[t.actor]))) return false;
  held.add(k); pend.add(k);
  if (!arrowT) arrowT = setTimeout(arrowStep, 35); // espera um instante para juntar duas setas (diagonal)
  return true;
}
function arrowStep() {
  arrowT = 0;
  const wait = 130 - (performance.now() - lastArrow);
  if (wait > 0) { arrowT = setTimeout(arrowStep, wait); return; }
  const sc = viewScene(), t = V.sel && sc?.tokens[V.sel];
  const keys = new Set([...held, ...pend]);
  pend.clear();
  if (!t || !keys.size) return;
  let sx = 0, sy = 0; // direção na tela
  if (keys.has('arrowleft')) sx--;
  if (keys.has('arrowright')) sx++;
  if (keys.has('arrowup')) sy--;
  if (keys.has('arrowdown')) sy++;
  if (!sx && !sy) return;
  // tela → grade: na isométrica "para cima" é a diagonal da grade; depois desfaz o giro da câmera
  const rx = is2d(sc) ? sx : Math.sign(sx + sy), ry = is2d(sc) ? sy : Math.sign(sy - sx);
  const [ox, oy] = rot(sc, t.x, t.y);
  const [nx, ny] = unrot(sc, ox + rx, oy + ry);
  const x = clamp(nx, 0, sc.w - 1), y = clamp(ny, 0, sc.h - 1);
  if (x === t.x && y === t.y) return;
  lastArrow = performance.now();
  send('token.update', { scene: sc.id, id: t.id, patch: { x, y } });
}

// ------------------------------------------------- unidades e áreas geométricas
/** Unidade de medida por sistema: D&D em pés (5 por quadrado), Cyberpunk 2 m, Shadow Ops 1,5 m, LANCER em espaços. */
export function unitInfo() {
  const sys = S.world?.system;
  if (sys === 'dnd') return { per: 5, u: 'ft' };
  if (sys === 'cyberpunk' || sys === 'dragonage') return { per: 2, u: 'm' };
  if (sys === 'shadowops') return { per: M_PER_CELL, u: 'm' };
  return { per: 1, u: 'esp.' };
}
export const GEO = ['circle', 'cone', 'ray', 'rect'];
const GEO_NAMES = { circle: 'CÍRCULO', cone: 'CONE', ray: 'LINHA', rect: 'CUBO' };
/** Células cobertas por uma área geométrica: um quadrado entra quando o centro dele está dentro (regra do Foundry). */
function geoCells(sc, t) {
  const per = unitInfo().per;
  const L = (+t.len || 5) / per;
  const W = (+t.w || per) / per;
  let ox = +t.ox, oy = +t.oy;
  if (t.anchor && sc.tokens[t.anchor]) { const k = sc.tokens[t.anchor]; const s2 = footprint(k); ox = k.x + s2 / 2; oy = k.y + s2 / 2; }
  const dir = +t.dir || 0, cx = Math.cos(dir), cy = Math.sin(dir);
  const out = [];
  const eps = 1e-6;
  const extra = t.anchor && sc.tokens[t.anchor] ? footprint(sc.tokens[t.anchor]) / 2 : 0;
  const R2 = L + extra;
  const x0 = Math.max(0, Math.floor(ox - R2 - 1)), x1 = Math.min(sc.w - 1, Math.ceil(ox + R2 + 1));
  const y0 = Math.max(0, Math.floor(oy - R2 - 1)), y1 = Math.min(sc.h - 1, Math.ceil(oy + R2 + 1));
  const sx = cx >= 0 ? 1 : -1, sy = cy >= 0 ? 1 : -1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5 - ox, py = y + 0.5 - oy;
    let inside = false;
    if (t.geo === 'circle') inside = Math.hypot(px, py) <= R2 + eps;
    else if (t.geo === 'cone') { const d = Math.hypot(px, py); if (d > eps && d <= L + eps) { const a = Math.acos(Math.max(-1, Math.min(1, (px * cx + py * cy) / d))); inside = a <= Math.atan(0.5) + 1e-4; } }
    else if (t.geo === 'ray') { const along = px * cx + py * cy, perp = Math.abs(-px * cy + py * cx); inside = along >= -eps && along <= L + eps && perp <= W / 2 + eps; }
    else if (t.geo === 'rect') { const ax = px * sx, ay = py * sy; inside = ax >= -eps && ax <= L + eps && ay >= -eps && ay <= L + eps; }
    if (inside) out.push(y * sc.w + x);
  }
  return out;
}
/** Contorno da área em coordenadas do mapa, para desenhar. */
function geoOutline(sc, t) {
  const per = unitInfo().per;
  const L = (+t.len || 5) / per, W = (+t.w || per) / per;
  let ox = +t.ox, oy = +t.oy, extra = 0;
  if (t.anchor && sc.tokens[t.anchor]) { const k = sc.tokens[t.anchor]; const s2 = footprint(k); ox = k.x + s2 / 2; oy = k.y + s2 / 2; extra = s2 / 2; }
  const dir = +t.dir || 0, cx = Math.cos(dir), cy = Math.sin(dir);
  if (t.geo === 'circle') return Array.from({ length: 48 }, (_, i) => [ox + Math.cos((i / 48) * Math.PI * 2) * (L + extra), oy + Math.sin((i / 48) * Math.PI * 2) * (L + extra)]);
  if (t.geo === 'cone') { const h = Math.atan(0.5); const pts = [[ox, oy]]; for (let i = 0; i <= 16; i++) { const a = dir - h + (2 * h * i) / 16; pts.push([ox + Math.cos(a) * L, oy + Math.sin(a) * L]); } return pts; }
  if (t.geo === 'ray') { const nx = -cy * W / 2, ny = cx * W / 2; return [[ox + nx, oy + ny], [ox + cx * L + nx, oy + cy * L + ny], [ox + cx * L - nx, oy + cy * L - ny], [ox - nx, oy - ny]]; }
  const sx = cx >= 0 ? 1 : -1, sy = cy >= 0 ? 1 : -1;
  return [[ox, oy], [ox + sx * L, oy], [ox + sx * L, oy + sy * L], [ox, oy + sy * L]];
}
/** Tokens com alguma parte dentro da área. */
export function tokensInTemplate(sc, t) {
  const cells = new Set(tplCells(sc, t));
  return Object.values(sc.tokens).filter((k) => {
    if (k.hidden && !isGM()) return false;
    const s2 = footprint(k);
    for (let dy = 0; dy < s2; dy++) for (let dx = 0; dx < s2; dx++) if (cells.has((k.y + dy) * sc.w + k.x + dx)) return true;
    return false;
  }).map((k) => k.id);
}
/** Começa a posicionar uma área pedida por uma magia/ação. cb(tpl, cena) é chamado ao soltar. */
export function beginTemplate(spec, cb) {
  V.tplPrevTool = V.tool;
  setTool('template');
  V.tpl = { ...V.tpl, geo: spec.shape, len: spec.len, w: spec.width || 5, label: spec.label || '', anchor: spec.anchor || null };
  V.tplPending = cb || null;
  // área pedida por uma ação (magia, sopro): esconde fichas e menus para o mapa ficar livre até posicionar ou cancelar
  if (cb) document.body.classList.add('placing');
  emit('tool');
  if (spec.anchor) { // emanação: já sai centrada no token
    const sc = viewScene();
    const k = sc?.tokens[spec.anchor];
    if (sc && k) { const t = { geo: 'circle', len: spec.len, ox: 0, oy: 0, dir: 0, anchor: k.id, label: spec.label }; finishGeo(sc, t); }
  }
}
function finishGeo(sc, t) {
  const tpl = { geo: t.geo, len: t.len, w: t.w, ox: Math.round(t.ox * 1000) / 1000, oy: Math.round(t.oy * 1000) / 1000, dir: Math.round((t.dir || 0) * 10000) / 10000, label: t.label || '', anchor: t.anchor || null };
  send('template.create', { scene: sc.id, tpl });
  const cb = V.tplPending;
  V.tplPending = null;
  if (cb) { try { cb(tpl, sc); } catch (e) { console.error(e); } setTool(V.tplPrevTool && V.tplPrevTool !== 'template' ? V.tplPrevTool : 'select'); }
}
/** Ponto contínuo do mapa (em quadrados, sem rotação de câmera) sob o mouse. */
function mapPt(sc, mx, my) {
  const [X, Y] = toWorld(mx, my);
  let rx, ry;
  if (is2d(sc)) { rx = X / CS; ry = Y / CS; } else { rx = X / TW + Y / TH; ry = Y / TH - X / TW; }
  switch (V.cam.rot) {
    case 1: return [ry, sc.h - rx];
    case 2: return [sc.w - rx, sc.h - ry];
    case 3: return [sc.w - ry, rx];
    default: return [rx, ry];
  }
}
const snapHalf = (v) => Math.round(v * 2) / 2;

// ------------------------------------------------- régua
/** Custo em quadrados de um trecho: diagonal conta 1 (padrão) ou alterna 1/2 (regra 5-10-5); terreno difícil dobra. */
function pathCost(sc, a, b, st) {
  const alt = S.world?.system === 'dnd' && S.world?.ops?.diag === 'alt';
  let x = a.x, y = a.y, cost = 0, diff = 0;
  const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
  let nx = Math.abs(b.x - a.x), ny = Math.abs(b.y - a.y);
  while (nx > 0 || ny > 0) {
    const diag = nx > 0 && ny > 0;
    if (diag) { x += dx; y += dy; nx--; ny--; } else if (nx > 0) { x += dx; nx--; } else { y += dy; ny--; }
    let c = 1;
    if (diag && alt) { st.diag = (st.diag || 0) + 1; if (st.diag % 2 === 0) c = 2; }
    const deco = sc.cells[y * sc.w + x]?.[2];
    if (deco === 7 && S.world?.system === 'dnd') { c *= 2; diff += c / 2; }
    cost += c;
  }
  return { cost, diff };
}
function rulerSegments(sc, pts) {
  const st = {};
  const segs = [];
  for (let i = 1; i < pts.length; i++) segs.push(pathCost(sc, pts[i - 1], pts[i], st));
  return segs;
}
const tokPos = new Map();

/** Células cobertas por uma área de efeito (Blast, Burst, Cone, Line do LANCER, ou geométricas). */
export function tplCells(sc, t) {
  if (t?.kind === 'draw') return [];
  if (t?.geo) return geoCells(sc, t);
  const out = [];
  const add = (x, y) => { if (x >= 0 && y >= 0 && x < sc.w && y < sc.h) out.push(y * sc.w + x); };
  const n = Math.max(1, t.n | 0), s = t.s || 1;
  if (t.shape === 'blast' || t.shape === 'burst') {
    for (let y = t.y - n; y < t.y + s + n; y++) for (let x = t.x - n; x < t.x + s + n; x++) add(x, y);
    return out;
  }
  let dx = t.dx || 0, dy = t.dy || 0;
  if (!dx && !dy) dx = 1;
  if (t.shape === 'line') {
    const m = Math.max(Math.abs(dx), Math.abs(dy));
    for (let i = 1; i <= n; i++) add(Math.round(t.x + (dx * i) / m), Math.round(t.y + (dy * i) / m));
    return out;
  }
  const k = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const sx = Math.round(Math.cos((k * Math.PI) / 4)), sy = Math.round(Math.sin((k * Math.PI) / 4));
  for (let d = 1; d <= n; d++) {
    if (sx && sy) {
      for (let i = 1; i <= d; i++) for (let j = 1; j <= d; j++) if (Math.max(i, j) === d && Math.abs(i - j) <= Math.floor(d / 2)) add(t.x + sx * i, t.y + sy * j);
    } else {
      const half = (d - 1) / 2;
      for (let o = -Math.floor(half); o <= Math.ceil(half); o++) add(t.x + sx * d + (sx ? 0 : o), t.y + sy * d + (sy ? 0 : o));
    }
  }
  return out;
}
const TPL_NAMES = { blast: 'BLAST', burst: 'BURST', cone: 'CONE', line: 'LINE' };
function dragTpl() {
  const g = V.tplDrag;
  if (g?.geo) return { ...g, color: S.me.color };
  return g && { shape: V.tpl.shape, n: V.tpl.n, x: g.x, y: g.y, s: g.s, dx: g.tx - g.x, dy: g.ty - g.y, color: S.me.color };
}

let cv, ov, ctx, wctx, octx, dpr = 1, dirty = true;
let U = 1; // tamanho de um "pixel de arte" em unidades do mundo
let animated = false, lastAnim = 0, frameNow = 0;
const labels = [];
const anim = new Map();
const hits = [];
const pings = [];
const imgs = new Map();
const undoStack = [];
let stroke = null;
let pan = null;

let mapDirty = true;
/** Redesenha tudo. Animações e movimento de tokens só refazem a camada de cima. */
export const redraw = () => { dirty = true; mapDirty = true; };
const pxSize = () => (modOn('pixel-map') ? OPT.px : 1);
const occl = [];
let RETRO = {};
/** Token do Retrograde Minis para a classe de NPC ou o frame do ator (se o módulo estiver ligado). */
function retroFor(actor) {
  if (!actor || actor.kind === 'pilot' || !modOn('retrograde')) return null;
  const f = RETRO[String(actor.data?.frame || '').trim().toUpperCase()];
  return f ? '/tokens/' + f : null;
}
export const tokenArt = (actor) => actor?.img || retroFor(actor);

/** Define (ou tira) a mira deste jogador e avisa a mesa. */
export function setTarget(id) {
  V.target = id || null;
  const sc = viewScene();
  if (sc) send('target', { scene: sc.id, token: V.target });
  emit('sel');
  redraw();
}
const mapImgs = new Map();
/** Imagem de mapa reduzida uma única vez (as originais passam de 30 megapixels). */
function getMapImg(url) {
  let m = mapImgs.get(url);
  if (!m) {
    m = { ready: false };
    mapImgs.set(url, m);
    const im = new Image();
    im.onload = () => {
      const kd = Math.max(1, Math.max(im.naturalWidth, im.naturalHeight) / 2600);
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth / kd); c.height = Math.round(im.naturalHeight / kd);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      Object.assign(m, { ready: true, canvas: c, kd, w: im.naturalWidth, h: im.naturalHeight });
      emit('mapimg');
      redraw();
    };
    im.src = url;
  }
  return m.ready ? m : null;
}
export const mapImgInfo = (url) => mapImgs.get(url);
function drawMapImage(sc) {
  const im = sc.img;
  const m = im?.url && getMapImg(im.url);
  if (!m) return;
  const cellPx = +im.cell > 0 ? +im.cell : m.w / sc.w;
  const P = (u, v) => wpt(sc, u, v, 0);
  const O = P(0, 0), X1 = P(1, 0), Y1 = P(0, 1);
  const ex = [X1[0] - O[0], X1[1] - O[1]], ey = [Y1[0] - O[0], Y1[1] - O[1]];
  const f = m.kd / cellPx, ox = (+im.x || 0) / cellPx, oy = (+im.y || 0) / cellPx;
  ctx.save();
  ctx.transform(ex[0] * f, ex[1] * f, ey[0] * f, ey[1] * f, O[0] - ex[0] * ox - ey[0] * oy, O[1] - ex[1] * ox - ey[1] * oy);
  ctx.drawImage(m.canvas, 0, 0);
  ctx.restore();
}

// ------------------------------------------------------------ cores
const shadeCache = new Map();
function shade(hex, f) {
  const key = hex + (f * 100 | 0);
  let v = shadeCache.get(key);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (s) => clamp(Math.round(((n >> s) & 255) * f), 0, 255);
    v = `rgb(${ch(16)},${ch(8)},${ch(0)})`;
    shadeCache.set(key, v);
  }
  return v;
}
const validHex = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#4aa3ff');

// ------------------------------------------------------- coordenadas
function rot(sc, x, y) {
  switch (V.cam.rot) {
    case 1: return [sc.h - 1 - y, x];
    case 2: return [sc.w - 1 - x, sc.h - 1 - y];
    case 3: return [y, sc.w - 1 - x];
    default: return [x, y];
  }
}
function unrot(sc, rx, ry) {
  switch (V.cam.rot) {
    case 1: return [ry, sc.h - 1 - rx];
    case 2: return [sc.w - 1 - rx, sc.h - 1 - ry];
    case 3: return [sc.w - 1 - ry, rx];
    default: return [rx, ry];
  }
}
function rotPt(sc, cx, cy) {
  switch (V.cam.rot) {
    case 1: return [sc.h - cy, cx];
    case 2: return [sc.w - cx, sc.h - cy];
    case 3: return [cy, sc.w - cx];
    default: return [cx, cy];
  }
}
function hRot(sc, rx, ry) {
  const [x, y] = unrot(sc, rx, ry);
  if (x < 0 || y < 0 || x >= sc.w || y >= sc.h) return -1;
  return sc.cells[y * sc.w + x][0];
}

let orderKey = '', order = [];
function getOrder(sc) {
  const key = `${sc.id}:${sc.w}x${sc.h}:${V.cam.rot}:${sc.view || ""}`;
  if (key !== orderKey) {
    order = [];
    for (let y = 0; y < sc.h; y++)
      for (let x = 0; x < sc.w; x++) {
        const [rx, ry] = rot(sc, x, y);
        order.push({ x, y, rx, ry, i: y * sc.w + x, d: is2d(sc) ? ry : rx + ry });
      }
    order.sort((a, b) => a.d - b.d || a.rx - b.rx);
    orderKey = key;
  }
  return order;
}

function toWorld(mx, my) {
  return [(mx - cv.clientWidth / 2 - V.cam.x) / V.cam.z, (my - cv.clientHeight / 2 - V.cam.y) / V.cam.z];
}

function pick(sc, mx, my) {
  if (is2d(sc)) {
    const [px, py] = toWorld(mx, my);
    const [x, y] = unrot(sc, Math.floor(px / CS), Math.floor(py / CS));
    if (x < 0 || y < 0 || x >= sc.w || y >= sc.h) return null;
    return getOrder(sc).find((e) => e.x === x && e.y === y) || null;
  }
  const [wx, wy] = toWorld(mx, my);
  const ord = getOrder(sc);
  for (let k = ord.length - 1; k >= 0; k--) {
    const e = ord[k];
    const hgt = sc.cells[e.i][0];
    const X = (e.rx - e.ry) * TW / 2;
    const dx = Math.abs(wx - X);
    if (dx > TW / 2) continue;
    const mid = (e.rx + e.ry) * TH / 2 - hgt * HZ + TH / 2;
    const edge = (1 - dx / (TW / 2)) * TH / 2;
    if (wy >= mid - edge && wy <= mid + edge + hgt * HZ) return e;
  }
  return null;
}

// ------------------------------------------------------------ câmera
// V.cam.x/y = deslocamento (em pixels de tela) do centro do mundo em relação ao centro do mapa; z = zoom.
/** Caixa do mapa no mundo (sem a altura dos blocos), para enquadrar e não deixar o mapa sumir da tela. */
function mapBounds(sc) {
  const pts = [[0, 0], [sc.w, 0], [0, sc.h], [sc.w, sc.h]].map(([u, v]) => wpt(sc, u, v, 0));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys) - (is2d(sc) ? 0 : 3 * HZ), y1: Math.max(...ys) };
}
/** Zoom que mostra o mapa inteiro na área visível. */
function fitZoom(sc) {
  const b = mapBounds(sc);
  const w = Math.max(200, cv.clientWidth - 120), h = Math.max(160, cv.clientHeight - 170);
  return Math.min(w / Math.max(1, b.x1 - b.x0), h / Math.max(1, b.y1 - b.y0));
}
/** Limites do zoom: dá para afastar até ver o mapa todo (mesmo os enormes) e aproximar até 4×. */
function zoomLimits(sc) {
  return { min: sc ? Math.max(0.05, Math.min(0.3, fitZoom(sc) * 0.7)) : 0.25, max: 4 };
}
/** Mantém pelo menos um pedaço do mapa na tela: arrastar para longe nunca "perde" o mapa. */
function clampCam(sc) {
  if (!sc || !cv) return;
  const b = mapBounds(sc), z = V.cam.z, w = cv.clientWidth, h = cv.clientHeight, m = Math.min(120, w / 4, h / 4);
  const sx0 = w / 2 + V.cam.x + b.x0 * z, sx1 = w / 2 + V.cam.x + b.x1 * z;
  const sy0 = h / 2 + V.cam.y + b.y0 * z, sy1 = h / 2 + V.cam.y + b.y1 * z;
  if (sx1 < m) V.cam.x += m - sx1; else if (sx0 > w - m) V.cam.x -= sx0 - (w - m);
  if (sy1 < m) V.cam.y += m - sy1; else if (sy0 > h - m) V.cam.y -= sy0 - (h - m);
}
// câmera de cada cena guardada neste navegador (volta ao reabrir a página ou ao trocar de cena)
const CAMKEY = 'lvtt.cam';
let camSaveT = 0;
function camStore() { try { return JSON.parse(localStorage.getItem(CAMKEY) || '{}'); } catch { return {}; } }
function saveCamNow(id) {
  if (!id) return;
  try {
    const all = camStore();
    all[id] = { x: Math.round(V.cam.x), y: Math.round(V.cam.y), z: Math.round(V.cam.z * 1000) / 1000, rot: V.cam.rot, t: Date.now() };
    const keys = Object.keys(all);
    if (keys.length > 60) for (const k of keys.sort((a, b) => all[a].t - all[b].t).slice(0, keys.length - 60)) delete all[k];
    localStorage.setItem(CAMKEY, JSON.stringify(all));
  } catch { /* armazenamento indisponível: a câmera só não fica guardada */ }
}
function camChanged() {
  clampCam(viewScene());
  redraw();
  emit('cam');
  clearTimeout(camSaveT);
  const id = viewScene()?.id;
  camSaveT = setTimeout(() => saveCamNow(id), 400);
}
/** Câmera ao abrir uma cena: a que estava guardada ou o mapa inteiro enquadrado. */
function restoreCam(sc) {
  if (!sc) return;
  const c = camStore()[sc.id];
  if (c && Number.isFinite(c.z)) {
    V.cam.rot = [0, 1, 2, 3].includes(c.rot) ? c.rot : 0;
    const L = zoomLimits(sc);
    V.cam.z = clamp(c.z, L.min, L.max); V.cam.x = c.x; V.cam.y = c.y;
    camChanged();
  } else fitCamera();
}
export function centerCamera() {
  const sc = viewScene();
  if (!sc) return;
  const [px, py] = wpt(sc, sc.w / 2, sc.h / 2);
  V.cam.x = -px * V.cam.z;
  V.cam.y = -py * V.cam.z;
  camChanged();
}
/** Enquadra o mapa inteiro. */
export function fitCamera() {
  const sc = viewScene();
  if (!sc || !cv) return;
  const b = mapBounds(sc);
  const L = zoomLimits(sc);
  const z = clamp(fitZoom(sc), L.min, 1.5);
  V.cam.z = z;
  V.cam.x = -((b.x0 + b.x1) / 2) * z;
  V.cam.y = -((b.y0 + b.y1) / 2) * z + 20;
  camChanged();
}
/** Zoom por um fator, mantendo fixo o ponto (mx, my) da tela (relativo ao centro do mapa). */
export function zoomBy(f, mx = 0, my = 0) {
  const sc = viewScene();
  const L = zoomLimits(sc);
  const z0 = V.cam.z, z1 = clamp(z0 * f, L.min, L.max);
  if (Math.abs(z1 - z0) < 1e-4) return;
  V.cam.x = mx - (mx - V.cam.x) * (z1 / z0);
  V.cam.y = my - (my - V.cam.y) * (z1 / z0);
  V.cam.z = z1;
  camChanged();
}
/** Zoom exato (ex.: 100%), pelo centro da tela. */
export const zoomTo = (z) => zoomBy(z / V.cam.z);
export function panBy(dx, dy) { V.cam.x += dx; V.cam.y += dy; camChanged(); }
/** Centraliza no token selecionado, ou no primeiro token deste jogador. */
export function focusMine() {
  const sc = viewScene();
  if (!sc) return false;
  const mine = (V.sel && sc.tokens[V.sel]) || Object.values(sc.tokens).find((t) => S.world.actors[t.actor]?.owner === S.me?.id);
  if (!mine) return false;
  focusToken(mine.id);
  return true;
}

export function rotateCamera(dir) {
  // gira em torno do que está no centro da tela (não volta para o meio do mapa)
  const sc = viewScene();
  if (!sc) { V.cam.rot = (V.cam.rot + dir + 4) % 4; return; }
  const [wx, wy] = toWorld(cv.clientWidth / 2, cv.clientHeight / 2);
  const flat = is2d(sc);
  // ponto do mapa (u, v) no centro antes de girar
  let u, v;
  if (flat) { [u, v] = [wx / CS, wy / CS]; } else { const a = wx / (TW / 2), b = wy / (TH / 2); [u, v] = [(a + b) / 2, (b - a) / 2]; }
  const [mu, mv] = (() => { switch (V.cam.rot) { case 1: return [v, sc.h - u]; case 2: return [sc.w - u, sc.h - v]; case 3: return [sc.w - v, u]; default: return [u, v]; } })();
  V.cam.rot = (V.cam.rot + dir + 4) % 4;
  const [px, py] = wpt(sc, mu, mv);
  V.cam.x = -px * V.cam.z;
  V.cam.y = -py * V.cam.z;
  camChanged();
}

// ----------------------------------------------------------- desenho
function poly(pts, fill, strokeStyle, lw = 0.7) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}
const diamond = (x, y, a, b) => [[x, y - b], [x + a, y], [x, y + b], [x - a, y]];

function box(cx, cy, f, hz, col) {
  const a = f * TW / 2, b = f * TH / 2;
  const l = shade(col, 0.7), r = shade(col, 0.5);
  poly([[cx - a, cy], [cx, cy + b], [cx, cy + b - hz], [cx - a, cy - hz]], l, l);
  poly([[cx + a, cy], [cx, cy + b], [cx, cy + b - hz], [cx + a, cy - hz]], r, r);
  poly(diamond(cx, cy - hz, a, b), col, col);
}

function drawDeco(d, cx, cy) {
  switch (d) {
    case 1: // árvore
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(cx, cy, 13, 6, 0, 0, 7); ctx.fill();
      box(cx, cy, 0.14, 12, '#6b4a32');
      for (const [w, y0, y1, c] of [[16, -8, -30, '#2f6b3a'], [13, -20, -40, '#377a43'], [9, -32, -50, '#44904f']]) {
        poly([[cx - w, cy + y0], [cx, cy + y0 + 5], [cx, cy + y1]], c);
        poly([[cx + w, cy + y0], [cx, cy + y0 + 5], [cx, cy + y1]], shade(c, 0.72));
      }
      break;
    case 2: // pedra
      poly([[cx - 16, cy + 2], [cx - 10, cy - 12], [cx + 2, cy - 17], [cx + 3, cy + 9]], '#8b8680');
      poly([[cx + 2, cy - 17], [cx + 14, cy - 8], [cx + 17, cy + 3], [cx + 3, cy + 9]], '#625e59');
      break;
    case 3: // caixote
      box(cx, cy, 0.55, 18, '#b08a4a');
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - 17, cy - 9); ctx.lineTo(cx, cy - 0.5); ctx.lineTo(cx + 17, cy - 9); ctx.stroke();
      break;
    case 4: // barreira
      box(cx, cy, 0.94, 13, '#a3abb5');
      break;
    case 5: // destroços
      box(cx - 5, cy + 1, 0.5, 7, '#3d4148');
      poly([[cx + 2, cy - 2], [cx + 15, cy - 18], [cx + 17, cy - 4], [cx + 9, cy + 4]], '#565b63');
      poly([[cx - 12, cy - 6], [cx - 6, cy - 20], [cx - 2, cy - 7]], '#2c2f34');
      ctx.fillStyle = '#ff9a3c'; ctx.fillRect(cx + 6, cy - 9, 2.5, 2.5);
      break;
    case 6: { // objetivo
      const g = ctx.createLinearGradient(0, cy - 70, 0, cy);
      g.addColorStop(0, 'rgba(255,210,80,0)'); g.addColorStop(1, 'rgba(255,210,80,.55)');
      ctx.fillStyle = g; ctx.fillRect(cx - 5, cy - 70, 10, 70);
      poly(diamond(cx, cy, 22, 11), 'rgba(255,210,80,.25)', '#ffd250', 2);
      poly(diamond(cx, cy, 10, 5), '#ffd250');
      break;
    }
    case 7: // terreno difícil
      ctx.setLineDash([4, 3]);
      poly(diamond(cx, cy, 24, 12), 'rgba(217,164,65,.22)', '#d9a441', 1.4);
      ctx.setLineDash([]);
      ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 1.6;
      for (const o of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(cx + o - 4, cy + 2); ctx.lineTo(cx + o, cy - 3); ctx.lineTo(cx + o + 4, cy + 2); ctx.stroke(); }
      break;
    case 8: // zona de perigo
      ctx.setLineDash([5, 3]);
      poly(diamond(cx, cy, 25, 12.5), 'rgba(255,60,40,.3)', '#ff4a36', 1.6);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd8d2'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, cy);
      break;
    case 9: // torre
      box(cx, cy, 0.42, 8, '#4d5663');
      box(cx, cy - 8, 0.24, 58, '#7a8596');
      ctx.fillStyle = '#ff5040'; ctx.beginPath(); ctx.arc(cx, cy - 70, 2.6, 0, 7); ctx.fill();
      break;
    case 10: // cristal
      poly([[cx - 9, cy + 2], [cx - 4, cy - 26], [cx + 1, cy + 5]], '#7fe6ff');
      poly([[cx + 1, cy + 5], [cx - 4, cy - 26], [cx + 6, cy - 2]], '#3aa7c9');
      poly([[cx + 3, cy + 5], [cx + 11, cy - 15], [cx + 15, cy + 1]], '#5fd0ee');
      break;
    case 11: // arbusto
      ctx.fillStyle = '#2f6b3a'; ctx.beginPath(); ctx.ellipse(cx - 6, cy - 5, 11, 8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#3f8a4b'; ctx.beginPath(); ctx.ellipse(cx + 5, cy - 7, 11, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#56a862'; ctx.beginPath(); ctx.ellipse(cx, cy - 11, 7, 5, 0, 0, 7); ctx.fill();
      break;
  }
}

const TEX = [['#7b818a', '#a8aeb6'], ['#4d5866', '#8492a3'], ['#6f5338', '#a8845c'], ['#4a7a3c', '#86b96e'], ['#b89d63', '#e6d19c'], ['#5f5953', '#989088'],
  ['#2f6a9c', '#8cc0e8'], ['#ffc15a', '#a8321a'], ['#8fc3d6', '#ffffff'], ['#2c3036', '#5a606b'], ['#3fd0ff', '#1a2c40'], ['#c4ced6', '#ffffff']];

/** Célula na visão 2D: quadrado visto de cima; a altura aparece como relevo (luz e sombra nas bordas). */
function drawCell2d(sc, e, hi) {
  const c = sc.cells[e.i], hgt = c[0], T = TERRAINS[c[1]] || TERRAINS[0];
  const x0 = e.rx * CS, y0 = e.ry * CS;
  const pts = [[x0, y0], [x0 + CS, y0], [x0 + CS, y0 + CS], [x0, y0 + CS]];
  let hsh = (Math.imul(e.x + 1, 73856093) ^ Math.imul(e.y + 1, 19349663)) >>> 0;
  if (!(sc.img?.url && hgt === 0 && c[1] === 0)) {
    poly(pts, shade(T.c, 1 + ((hsh % 7) - 3) * 0.013 + Math.min(hgt, 10) * 0.06), null);
    const tx = TEX[c[1]] || TEX[0];
    for (let i = 0; i < 6; i++) {
      hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177) >>> 0;
      ctx.fillStyle = tx[i & 1];
      ctx.fillRect(x0 + 4 + ((hsh & 255) / 255) * (CS - 10), y0 + 4 + (((hsh >>> 8) & 255) / 255) * (CS - 10), (1 + ((hsh >>> 16) & 1)) * U, U);
    }
    if (hgt > 0) {
      const k = Math.min(hgt, 6) * 1.5 + 1.5;
      ctx.fillStyle = 'rgba(255,255,255,.24)'; ctx.fillRect(x0, y0, CS, k * 0.6); ctx.fillRect(x0, y0, k * 0.6, CS);
      ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.fillRect(x0, y0 + CS - k, CS, k); ctx.fillRect(x0 + CS - k, y0, k, CS);
    }
  }
  if (V.grid) poly(pts, null, 'rgba(0,0,0,.42)', Math.max(0.6, U * 0.7));
  if (hi) poly(pts, hi[0], hi[1], 1.5 * Math.max(1, U * 0.7));
  if (c[2]) drawDeco(c[2], x0 + CS / 2, y0 + CS / 2 + 6);
}

function drawCell(sc, e, hi) {
  if (is2d(sc)) return drawCell2d(sc, e, hi);
  const c = sc.cells[e.i];
  const hgt = c[0];
  const T = TERRAINS[c[1]] || TERRAINS[0];
  const X = (e.rx - e.ry) * TW / 2;
  const Y = (e.rx + e.ry) * TH / 2 - hgt * HZ;
  const hl = hRot(sc, e.rx, e.ry + 1), hr = hRot(sc, e.rx + 1, e.ry);
  const dl = (hl < 0 ? hgt + 0.75 : hgt - hl) * HZ;
  const dr = (hr < 0 ? hgt + 0.75 : hgt - hr) * HZ;
  let hsh = (Math.imul(e.x + 1, 73856093) ^ Math.imul(e.y + 1, 19349663)) >>> 0;
  const lum = 1 + ((hsh % 7) - 3) * 0.013 + Math.min(hgt, 10) * 0.028;
  const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  if (dl > 0) {
    const f = shade(T.c, 0.64 * lum);
    poly([[X - TW / 2, Y + TH / 2], [X, Y + TH], [X, Y + TH + dl], [X - TW / 2, Y + TH / 2 + dl]], f, f);
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = U;
    for (let j = HZ; j < dl; j += HZ) line(X - TW / 2, Y + TH / 2 + j, X, Y + TH + j);
  }
  if (dr > 0) {
    const f = shade(T.c, 0.46 * lum);
    poly([[X + TW / 2, Y + TH / 2], [X, Y + TH], [X, Y + TH + dr], [X + TW / 2, Y + TH / 2 + dr]], f, f);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = U;
    for (let j = HZ; j < dr; j += HZ) line(X + TW / 2, Y + TH / 2 + j, X, Y + TH + j);
  }
  if (dl > 0 || dr > 0) { ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = U; line(X, Y + TH, X, Y + TH + Math.max(dl, dr)); }
  const top = shade(T.c, lum);
  const pts = [[X, Y], [X + TW / 2, Y + TH / 2], [X, Y + TH], [X - TW / 2, Y + TH / 2]];
  if (sc.img?.url && hgt === 0 && c[1] === 0) { // chão plano sobre imagem de mapa: só a grade
    if (V.grid) poly(pts, null, 'rgba(0,0,0,.45)', Math.max(0.6, U * 0.7));
    if (hi) poly(pts, hi[0], hi[1], 1.5 * Math.max(1, U * 0.7));
    if (c[2]) drawDeco(c[2], X, Y + TH / 2);
    return;
  }
  poly(pts, top, V.grid ? 'rgba(0,0,0,.34)' : top, V.grid ? Math.max(0.6, U * 0.7) : 0.7);
  // textura: pontos e brilho de borda
  const tx = TEX[c[1]] || TEX[0];
  const water = c[1] === 6 || c[1] === 7;
  for (let i = 0; i < 5; i++) {
    hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177) >>> 0;
    const u = 0.16 + ((hsh & 255) / 255) * 0.68, v = 0.16 + (((hsh >>> 8) & 255) / 255) * 0.68;
    ctx.fillStyle = tx[i & 1];
    ctx.fillRect(X + (u - v) * TW / 2 - U, Y + (u + v) * TH / 2 - U / 2, (water ? 4 : 1 + ((hsh >>> 16) & 1)) * U, U);
  }
  ctx.strokeStyle = 'rgba(255,255,255,.17)'; ctx.lineWidth = U;
  ctx.beginPath(); ctx.moveTo(X - TW / 2 + 2 * U, Y + TH / 2); ctx.lineTo(X, Y + U); ctx.lineTo(X + TW / 2 - 2 * U, Y + TH / 2); ctx.stroke();
  if (hi) poly(pts, hi[0], hi[1], 1.5 * Math.max(1, U * 0.7));
  if (c[2]) drawDeco(c[2], X, Y + TH / 2);
}

function getImg(url) {
  if (!url) return null;
  let i = imgs.get(url);
  if (!i) {
    i = new Image();
    i.onload = redraw;
    i.src = url;
    imgs.set(url, i);
  }
  return i.complete && i.naturalWidth ? i : null;
}

const visBoxes = new WeakMap();
/** Parte visível da imagem do token (a margem transparente não conta no encaixe). */
function visBox(img) {
  let b = visBoxes.get(img);
  if (!b) {
    b = [0, 0, 1, 1];
    try {
      const k = Math.min(1, 96 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, c.width, c.height);
      b = opaqueBox(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    } catch { /* imagem de outro site: usa inteira */ }
    visBoxes.set(img, b);
  }
  return b;
}

function drawMech(X, Y, k, col, npc, plain) {
  const dark = shade(col, 0.42), mid = shade(col, 0.7);
  const lite = plain || npc ? shade(col, 1.45) : '#e8edf2';
  const eye = plain ? '#3a3f48' : npc ? '#ff4a3a' : '#7ff0ff';
  const gun = '#2a2e36';
  const parts = [
    [-12, -52, 24, 24, dark], // mochila
    [-12, -24, 8, 17, dark], [4, -24, 8, 17, dark], [-13, -16, 10, 5, lite], [3, -16, 10, 5, lite], [-15, -7, 12, 7, col], [3, -7, 12, 7, col], // pernas
    [-23, -40, 7, 18, col], [16, -40, 7, 18, col], [-23, -23, 7, 5, dark], [16, -23, 7, 5, dark], // braços
    [-13, -46, 26, 24, col], [-9, -43, 18, 10, lite], [-10, -26, 20, 4, dark], [-2, -40, 4, 4, eye], // torso
    [-26, -50, 13, 11, lite], [13, -50, 13, 11, lite], [-26, -45, 13, 3, mid], [13, -45, 13, 3, mid], // ombros
    [-6, -59, 12, 10, lite], [-5, -56, 10, 3, eye], [4, -64, 2, 6, lite], // cabeça
    [13, -30, 24, 5, gun], [31, -33, 4, 3, gun], [17, -26, 4, 5, gun], // arma
  ];
  if (npc) parts.push([-26, -56, 4, 6, lite], [22, -56, 4, 6, lite], [-2, -64, 4, 6, eye]);
  const o = Math.max(1, U / k);
  ctx.save();
  ctx.translate(X, Y);
  ctx.scale(k, k);
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath(); ctx.ellipse(0, 0, 19, 8, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#0b0d12';
  for (const [x, y, w, h] of parts) ctx.fillRect(x - o, y - o, w + 2 * o, h + 2 * o);
  for (const [x, y, w, h, c] of parts) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  ctx.restore();
}

function footprint(t) {
  return Math.max(1, Math.ceil(t.size || 1));
}

/** Cyberpunk: token a bordo de um veículo (condição VEI) — o token do veículo e a posição do assento. */
function aboard(sc, t) {
  if (!(t.conds || []).includes('VEI')) return null;
  const r = S.world.actors[t.actor]?.data?.ride;
  const vt = r && Object.values(sc.tokens).find((x) => x.actor === r.v);
  if (!vt) return null;
  const n = Object.values(S.world.actors).filter((x) => x.data?.ride?.v === r.v).map((x) => x.data.ride.s).sort();
  const i = Math.max(0, n.indexOf(r.s)), k = Math.max(1, n.length);
  const fp = footprint(vt), rad = k === 1 ? 0 : 0.22 * fp;
  return { vt, ox: Math.cos((i / k) * Math.PI * 2 - Math.PI / 2) * rad, oy: Math.sin((i / k) * Math.PI * 2 - Math.PI / 2) * rad, fp };
}
function prepTokens(sc) {
  const out = [];
  for (const t0 of Object.values(sc.tokens)) {
    if (sc.fog && !isGM() && S.world.actors[t0.actor]?.owner !== S.me.id) {
      const s0 = footprint(t0), cx = t0.x + Math.floor((s0 - 1) / 2), cy = t0.y + Math.floor((s0 - 1) / 2);
      if (hiddenByFog(sc, cx, cy)) continue;
    }
    if (sc.vision?.on && !isGM() && S.world.actors[t0.actor]?.owner !== S.me.id) {
      const VS = computeVision(sc), s0 = footprint(t0);
      let seenIt = false;
      for (let dy = 0; dy < s0 && !seenIt; dy++) for (let dx = 0; dx < s0; dx++) if (VS.vis[clamp(t0.y + dy, 0, sc.h - 1) * sc.w + clamp(t0.x + dx, 0, sc.w - 1)]) { seenIt = true; break; }
      if (!seenIt) continue;
    }
    const ab = aboard(sc, t0);
    const t = ab ? { ...t0, size: 0.5, x: ab.vt.x, y: ab.vt.y } : t0;
    const s = ab ? ab.fp : footprint(t);
    let maxH = 0, depth = -1;
    for (let dy = 0; dy < s; dy++)
      for (let dx = 0; dx < s; dx++) {
        const x = t.x + dx, y = t.y + dy;
        if (x < 0 || y < 0 || x >= sc.w || y >= sc.h) continue;
        maxH = Math.max(maxH, sc.cells[y * sc.w + x][0]);
        const [rx, ry] = rot(sc, x, y);
        depth = Math.max(depth, is2d(sc) ? ry : rx + ry);
      }
    let a = anim.get(t.id);
    if (!a) anim.set(t.id, (a = { x: t.x, y: t.y, h: maxH }));
    for (const [k, target] of [['x', t.x], ['y', t.y], ['h', maxH]]) {
      if (Math.abs(target - a[k]) < 0.02) a[k] = target;
      else { a[k] += (target - a[k]) * 0.22; dirty = true; }
    }
    const flat = is2d(sc);
    if (ab) depth += 0.5; // por cima do veículo
    const [px, py] = wpt(sc, a.x + s / 2 + (ab?.ox || 0), a.y + s / 2 + (ab?.oy || 0), a.h);
    const gy = flat ? py + s * CS * 0.34 : py; // em 2D os "pés" ficam um pouco abaixo do centro da célula
    out.push({ t, s: ab ? 0.8 : s, depth, X: px, gy, Y: flat ? gy : gy - (t.elev || 0) * HZ, cy2: py, flat, actor: S.world.actors[t.actor] });
  }
  return out.sort((a, b) => a.depth - b.depth);
}

/** Apaga da camada dos tokens o que fica atrás de um bloco mais alto e mais à frente. */
function occlude(sc, e) {
  const hgt = sc.cells[e.i][0];
  if (!hgt || is2d(sc)) return;
  const X = (e.rx - e.ry) * TW / 2, Y = (e.rx + e.ry) * TH / 2 - hgt * HZ;
  const hl = hRot(sc, e.rx, e.ry + 1), hr = hRot(sc, e.rx + 1, e.ry);
  const dl = Math.max(0, (hl < 0 ? hgt + 0.75 : hgt - hl) * HZ), dr = Math.max(0, (hr < 0 ? hgt + 0.75 : hgt - hr) * HZ);
  const bottom = Y + TH + Math.max(dl, dr);
  if (!occl.some((o) => hgt > o.h && X + TW / 2 > o.x0 && X - TW / 2 < o.x1 && bottom > o.y0 && Y < o.y1)) return;
  octx.globalCompositeOperation = 'destination-out';
  octx.fillStyle = '#000';
  octx.beginPath();
  octx.moveTo(X, Y); octx.lineTo(X + TW / 2, Y + TH / 2); octx.lineTo(X + TW / 2, Y + TH / 2 + dr); octx.lineTo(X, Y + TH + Math.max(dl, dr));
  octx.lineTo(X - TW / 2, Y + TH / 2 + dl); octx.lineTo(X - TW / 2, Y + TH / 2);
  octx.closePath(); octx.fill();
  octx.globalCompositeOperation = 'source-over';
}

function drawToken(p) {
  const U0 = U;
  U = 1; ctx = octx;
  try { drawTokenBody(p); } finally { U = U0; }
}

function drawTokenBody(p) {
  const { t, s, actor } = p;
  const small = (t.size || 1) < 1;
  const k = small ? 0.62 : s;
  const dd = actor?.data;
  const dead = !!dd && (isCPRKind(actor?.kind) ? !!dd.dead : dd.structure ? +dd.structure.cur <= 0 : +dd.hp?.cur <= 0);
  const col = dead ? '#5a5f66' : validHex(t.color);
  const X = p.X + shakeOf(t.id, frameNow, U), Y = p.Y;
  const a = s * (p.flat ? CS : TW) / 2 * 0.86 * (small ? 0.6 : 1), b = a / 2;
  const lift = p.flat ? 0 : b * 0.3;
  const base = (g) => (p.flat ? [[X - a - g, p.cy2 - a - g], [X + a + g, p.cy2 - a - g], [X + a + g, p.cy2 + a + g], [X - a - g, p.cy2 + a + g]] : diamond(X, Y, a + g, b + g / 2));
  const cs = t.conds || [];
  const alpha = t.hidden ? 0.45 : cs.includes('INV') ? 0.36 : cs.includes('HID') ? 0.62 : 1;
  ctx.globalAlpha = alpha;

  if (t.elev) {
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = col; ctx.lineWidth = 1.2 * U;
    ctx.beginPath(); ctx.moveTo(X, p.gy); ctx.lineTo(X, Y); ctx.stroke();
    ctx.setLineDash([]);
    poly(diamond(X, p.gy, a * 0.5, b * 0.5), 'rgba(0,0,0,.3)');
  }
  poly(base(0), col + '48', col, 1.6 * U);
  if (V.sel === t.id) poly(base(p.flat ? 3 : 5), null, '#ffffff', 1.6 * U);

  let top;
  const art = t.img || tokenArt(actor);
  const img = getImg(art);
  if (img && p.flat && (isSOKind(actor?.kind) || isCPRKind(actor?.kind))) {
    // Shadow Ops em 2D: retrato recortado em círculo
    const r = a * 0.86;
    ctx.save();
    ctx.beginPath(); ctx.arc(X, p.cy2, r, 0, 7); ctx.clip();
    if (dead) ctx.filter = 'grayscale(1) brightness(.55)';
    const sc2 = Math.max((2 * r) / img.naturalWidth, (2 * r) / img.naturalHeight);
    ctx.drawImage(img, X - (img.naturalWidth * sc2) / 2, p.cy2 - (img.naturalHeight * sc2) / 2, img.naturalWidth * sc2, img.naturalHeight * sc2);
    ctx.restore();
    ctx.strokeStyle = col; ctx.lineWidth = 2.4 * U;
    ctx.beginPath(); ctx.arc(X, p.cy2, r, 0, 7); ctx.stroke();
    top = p.cy2 - r;
  } else if (img && p.flat) {
    // Visto de cima: a imagem inteira cabe dentro do quadrado do token
    const r = fitBox(img.naturalWidth, img.naturalHeight, visBox(img), X, p.cy2, a * 2);
    if (dead) ctx.filter = 'grayscale(1) brightness(.55)';
    ctx.imageSmoothingEnabled = !art.startsWith('/tokens/');
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
    ctx.imageSmoothingEnabled = true;
    ctx.filter = 'none';
    top = p.cy2 - a;
  } else if (img) {
    // Os tokens do Retrograde Minis são pixel art com margem transparente: desenha maior, sem suavizar.
    const retro = art.startsWith('/tokens/');
    const H = (small ? 0.7 : s) * TW * (retro ? 1.55 : 1.15);
    const W = H * img.naturalWidth / img.naturalHeight;
    const y0 = Y - H + lift + (retro ? H * 0.15 : 0);
    if (dead) ctx.filter = 'grayscale(1) brightness(.55)';
    if (retro) { // sombra no chão
      ctx.fillStyle = 'rgba(0,0,0,.38)';
      ctx.beginPath(); ctx.ellipse(X, Y, a * 0.62, a * 0.24, 0, 0, 7); ctx.fill();
    }
    ctx.imageSmoothingEnabled = !retro;
    ctx.drawImage(img, X - W / 2, y0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.filter = 'none';
    top = retro ? y0 + H * 0.22 : y0;
  } else if (isSOKind(actor?.kind) || isCPRKind(actor?.kind) || S.world.system !== 'lancer') {
    // Shadow Ops: ficha sem imagem vira um disco com as iniciais (vista de cima)
    const r = a * 0.78, cy = p.flat ? p.cy2 : Y - r * 0.9;
    ctx.fillStyle = dead ? '#3a3f46' : '#121820';
    ctx.strokeStyle = col; ctx.lineWidth = 2.4 * U;
    ctx.beginPath(); ctx.arc(X, cy, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dead ? '#777' : col;
    ctx.font = `800 ${Math.round(r * 0.8)}px Bahnschrift, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const nm = (actor?.name || t.name || '?').trim();
    ctx.fillText(nm.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase(), X, cy + 1);
    top = cy - r;
  } else if (p.flat) {
    drawMech(X, p.cy2 + a * 0.78, a * 2 / 72, col, actor?.kind === 'npc', dead);
    top = p.cy2 - a;
  } else {
    drawMech(X, Y, k, col, actor?.kind === 'npc', dead);
    top = Y - 64 * k;
  }
  ctx.globalAlpha = 1;

  if (!dead && !t.hidden && fxOn('status-fx')) {
    const fl = {
      dz: !!dd?.heat && actor.kind !== 'pilot' && +dd.heat.cur > 0 && +dd.heat.cur >= Math.ceil((+dd.heat.max || 1) / 2),
      burn: +dd?.burn > 0, shield: +dd?.overshield > 0,
      jam: cs.includes('JAM'), stun: cs.includes('STN') || cs.includes('ATD'), lock: cs.includes('LCK'), exposed: cs.includes('EXP'), down: cs.includes('SHD'),
    };
    if (statusFx(ctx, { X, Y, top, a }, fl, frameNow, U, parseInt(t.id.slice(0, 6), 16) || 7)) animated = true;
  }
  const foot = p.flat ? p.cy2 + a : Y + b; // até onde o token vai para baixo
  occl.push({ x0: X - Math.max(a, 24 * k), x1: X + Math.max(a, 24 * k), y0: top - 4, y1: foot, h: (anim.get(t.id)?.h ?? 0) + (t.elev || 0) });
  tokPos.set(t.id, { X, Y: p.flat ? foot : Y, top });
  hits.push({ id: t.id, x0: X - Math.max(a, 18 * k), x1: X + Math.max(a, 18 * k), y0: top - 4, y1: foot });

  // nome + barras (camada de alta resolução)
  labels.push(() => {
    if (cs.includes('VEI') && V.sel !== t.id) return; // a bordo de um veículo: nome só quando selecionado
    ctx.globalAlpha = Math.max(alpha, 0.6);
    const name = actor?.name || t.name || '';
    const cb = S.world.combat;
    const ent = cb.active ? cb.list.find((c) => c.token === t.id) : null;
    ctx.font = '600 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    let ly = top - 6;
    const d = actor?.data;
    if (d && (isGM() || actor.owner)) {
      const bw = 46;
      const bar = (cur, max, c) => {
        ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(X - bw / 2 - 1, ly - 5, bw + 2, 5);
        ctx.fillStyle = c; ctx.fillRect(X - bw / 2, ly - 4, bw * clamp((cur || 0) / (max || 1), 0, 1), 3);
        ly -= 6;
      };
      if (d.heat && actor.kind !== 'pilot') bar(d.heat.cur, d.heat.max, '#ff9a3c');
      if (d.hp) bar(d.hp.cur, d.hp.max, '#5fd67a');
      if (d.structure && d.structure.max > 1) {
        for (let i = 0; i < d.structure.max; i++) {
          ctx.fillStyle = i < d.structure.cur ? '#e8edf2' : 'rgba(0,0,0,.6)';
          ctx.fillRect(X - bw / 2 + i * 7, ly - 5, 5, 4);
        }
        for (let i = 0; i < (d.stress?.max || 0); i++) {
          ctx.fillStyle = i < d.stress.cur ? '#ff9a3c' : 'rgba(0,0,0,.6)';
          ctx.fillRect(X + bw / 2 - 5 - i * 7, ly - 5, 5, 4);
        }
        ly -= 7;
      }
    }
    const rank = actor?.data?.rank;
    const label = (dead ? '✖ ' : ent ? (ent.acted ? '✓ ' : '▸ ') : '') + (rank === 'boss' ? '★ ' : rank === 'important' ? '◆ ' : '') + name;
    if (rank === 'boss') ctx.font = '800 13px "Segoe UI", sans-serif';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)';
    ctx.strokeText(label, X, ly - 2);
    ctx.fillStyle = ent?.acted ? '#9aa3ad' : rank === 'boss' ? '#ffd250' : rank === 'important' ? '#9fe8ff' : '#fff';
    ctx.fillText(label, X, ly - 2);
    const badge = isDNDActor(actor) ? tokenBadge(t, actor) : cs.join(' ');
    if (badge) {
      ctx.font = '700 9px Consolas, monospace';
      const txt = badge;
      const w = ctx.measureText(txt).width + 8;
      ctx.fillStyle = 'rgba(224,72,58,.92)';
      ctx.fillRect(X - w / 2, ly - 26, w, 11);
      ctx.fillStyle = '#fff';
      ctx.fillText(txt, X, ly - 17.5);
    }
    ctx.globalAlpha = 1;
  });
}

function highlights(sc) {
  const m = new Map();
  const put = (x, y, fill, strokeStyle) => {
    if (x >= 0 && y >= 0 && x < sc.w && y < sc.h) m.set(y * sc.w + x, [fill, strokeStyle]);
  };
  const dg = V.drag;
  if (dg) {
    const s = dg.s;
    if (dg.speed > 0) {
      for (let yy = dg.oy - dg.speed; yy < dg.oy + s + dg.speed; yy++)
        for (let xx = dg.ox - dg.speed; xx < dg.ox + s + dg.speed; xx++) put(xx, yy, 'rgba(90,170,255,.16)', null);
    }
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) put(dg.tx + dx, dg.ty + dy, 'rgba(90,255,160,.4)', '#7dffb0');
  }
  for (const t of [...Object.values(sc.templates || {}), dragTpl()]) {
    if (!t) continue;
    const c = validHex(t.color);
    for (const i of tplCells(sc, t)) m.set(i, [c + '55', c]);
  }
  if (V.ruler) for (const p of [...V.ruler.pts, V.ruler.live ? V.ruler.cur : null]) if (p) put(p.x, p.y, 'rgba(255,220,90,.4)', '#ffdc5a');
  if (V.fogStroke?.rect && V.hover) for (const i of fogRectCells(sc, V.fogStroke.rect, V.hover)) m.set(i, [V.fogStroke.val === '1' ? 'rgba(120,90,255,.35)' : 'rgba(255,255,255,.3)', '#b9a6ff']);
  if (V.hover && !dg) {
    if (V.tool === 'fog' && isGM() && !V.fogStroke?.rect) for (const i of fogCells(sc, V.hover)) m.set(i, ['rgba(160,130,255,.22)', '#b9a6ff']);
    else if (V.tool === 'edit') for (const i of brushCells(sc, V.hover)) m.set(i, ['rgba(255,255,255,.25)', '#fff']);
    else put(V.hover.x, V.hover.y, 'rgba(255,255,255,.14)', 'rgba(255,255,255,.6)');
  }
  return m;
}

function cellScreen(sc, x, y) {
  return wpt(sc, x + 0.5, y + 0.5, sc.cells[y * sc.w + x]?.[0] || 0);
}

function tag(text, x, y, color = '#ffdc5a') {
  ctx.font = '700 12px Consolas, monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(8,12,18,.9)'; ctx.fillRect(x - w / 2, y - 10, w, 20);
  ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.strokeRect(x - w / 2, y - 10, w, 20);
  ctx.fillStyle = color; ctx.fillText(text, x, y + 1);
}

function posterize() {
  const im = wctx.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = (d[i] & 0xf0) | 8; d[i + 1] = (d[i + 1] & 0xf0) | 8; d[i + 2] = (d[i + 2] & 0xf0) | 8; }
  wctx.putImageData(im, 0, 0);
}

/** Camada do mapa (pixelada): fundo, imagem de mapa, blocos e destaques. Só refaz quando o mapa muda. */
function renderMap(sc, w, h) {
  const PX = pxSize(), ws = PX > 1 ? 1 / PX : dpr, z = V.cam.z;
  U = PX > 1 ? PX / z : 1;
  ctx = wctx;
  ctx.imageSmoothingEnabled = PX === 1;
  ctx.setTransform(ws, 0, 0, ws, 0, 0);
  if (isSkyBg(sc?.bg)) drawSky(ctx, w, h, hashStr(sc?.id || 'omni')); // marca 3.0: o mapa flutua no céu
  else {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, /^#[0-9a-f]{6}$/i.test(sc.bg) ? sc.bg : '#101826');
    g.addColorStop(1, '#04060a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (!sc) return;
  ctx.setTransform(ws * z, 0, 0, ws * z, ws * (w / 2 + V.cam.x), ws * (h / 2 + V.cam.y));
  drawMapImage(sc);
  const ord = getOrder(sc);
  const hl = highlights(sc);
  const fogOn = !!sc.fog && sc.fog.length === sc.w * sc.h, gm = isGM();
  const VS = computeVision(sc);
  for (let k = 0; k < ord.length; k++) {
    const e = ord[k];
    if (fogOn && !gm && fogged(sc, e.i)) { drawFog(sc, e); continue; }
    if (VS && !gm && !VS.vis[e.i] && !VS.seen[e.i]) { drawFog(sc, e); continue; } // nunca explorado: breu
    drawCell(sc, e, hl.get(e.i));
    if (fogOn && gm && fogged(sc, e.i)) drawFog(sc, e);
    if (VS) shadeVision(sc, e, VS, gm);
  }
  if (PX > 1) posterize();
}

function render() {
  const w = cv.clientWidth, h = cv.clientHeight, z = V.cam.z;
  frameNow = performance.now();
  animated = false;
  // o tamanho certo do canvas muda com o sistema da mesa (pixel art só no LANCER) e com a escala da tela:
  // se não bate, refaz antes de desenhar (o mapa saía deslocado e maior que os tokens)
  const cs = canvasSize();
  if (cs.w && cs.h && (cv.width !== cs.cw || cv.height !== cs.ch || ov.width !== cs.ow || ov.height !== cs.oh)) sizeCanvas();
  const sc = viewScene();
  if (mapDirty) { mapDirty = false; renderMap(sc, w, h); }

  // ---------------- camada de cima: tokens, efeitos e textos, em alta resolução
  hits.length = 0; tokPos.clear(); labels.length = 0; occl.length = 0;
  U = 1;
  ctx = octx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!sc) return;
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (w / 2 + V.cam.x), dpr * (h / 2 + V.cam.y));
  ctx.imageSmoothingEnabled = true;

  const ord = getOrder(sc);
  const VS0 = sc.vision?.on ? computeVision(sc) : null;
  if (VS0 && VS0.dark > 0 && VS0.lights.length) { // halo das luzes (tocha tremula)
    const cellPx = is2d(sc) ? CS : TW / Math.SQRT2;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const l of VS0.lights) {
      const ci = clamp(Math.floor(l.y), 0, sc.h - 1) * sc.w + clamp(Math.floor(l.x), 0, sc.w - 1);
      if (!isGM() && !VS0.vis[ci]) continue;
      const [x, y] = groundPt(sc, l.x, l.y);
      const fl = l.c.toLowerCase() === '#ffb45a' || l.c.toLowerCase() === '#ff7a2a' ? 1 + Math.sin(frameNow / 90 + l.x * 7) * 0.035 + Math.sin(frameNow / 37 + l.y) * 0.02 : 1;
      const R = l.r * cellPx * 0.75 * fl;
      const g = ctx.createRadialGradient(x, y - 10, 0, x, y - 10, R);
      g.addColorStop(0, hexA(l.c, 0.24 * VS0.dark)); g.addColorStop(0.5, hexA(l.c, 0.12 * VS0.dark)); g.addColorStop(1, hexA(l.c, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y - 10, R, is2d(sc) ? R : R * 0.6, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    animated = true;
  }
  drawTriggers(sc); drawWalls(sc); wallPreview(sc); calibPreview(sc);
  for (const t of Object.values(sc.templates || {})) if (t.kind === 'draw') drawSketch(sc, t);
  if (V.sketch) drawSketch(sc, V.sketch);
  const toks = prepTokens(sc);
  let ti = 0;
  if (toks.length) {
    for (let k = 0; k < ord.length; k++) {
      const e = ord[k];
      if (occl.length) occlude(sc, e);
      if (k === ord.length - 1 || ord[k + 1].d !== e.d) while (ti < toks.length && toks[ti].depth <= e.d) drawToken(toks[ti++]);
    }
    while (ti < toks.length) drawToken(toks[ti++]);
  }
  ctx = octx;
  if (drawWorldFx(ctx, tokPos, frameNow, 1)) animated = true;
  const fxG = { iso: !is2d(sc), cell: is2d(sc) ? CS : TW / Math.SQRT2, mpt: (u, v) => wpt(sc, u, v, sc.cells[Math.floor(v) * sc.w + Math.floor(u)]?.[0] || 0) };
  if (drawDndFx(ctx, tokPos, frameNow, fxG)) animated = true;
  if (drawLwfx(ctx, tokPos, frameNow, fxG)) animated = true;
  for (const f of labels) f();

  for (const t of [...Object.values(sc.templates || {}), dragTpl()]) {
    if (!t || t.kind === 'draw') continue;
    if (t.geo) {
      const col = validHex(t.color);
      const pts = geoOutline(sc, t).map(([u, v]) => wpt(sc, u, v, 0));
      ctx.save();
      ctx.globalAlpha = 0.9; ctx.strokeStyle = col; ctx.lineWidth = 2 / Math.max(0.5, V.cam.z); ctx.setLineDash([7, 4]);
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
      ctx.globalAlpha = 0.12; ctx.fillStyle = col; ctx.fill();
      ctx.restore();
      const [ox, oy] = t.anchor && sc.tokens[t.anchor] ? wpt(sc, sc.tokens[t.anchor].x + footprint(sc.tokens[t.anchor]) / 2, sc.tokens[t.anchor].y + footprint(sc.tokens[t.anchor]) / 2, 0) : wpt(sc, +t.ox, +t.oy, 0);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ox, oy, 3.5, 0, 7); ctx.fill();
      const ui = unitInfo();
      tag(`${t.label ? t.label + ' · ' : ''}${GEO_NAMES[t.geo] || 'ÁREA'} ${t.len}${ui.u}${t.geo === 'ray' ? ` × ${t.w}${ui.u}` : ''}`, ox, oy - 14, col);
      continue;
    }
    if (t.x >= sc.w || t.y >= sc.h) continue;
    const [lx, ly] = cellScreen(sc, clamp(t.x, 0, sc.w - 1), clamp(t.y, 0, sc.h - 1));
    tag(`${TPL_NAMES[t.shape] || 'ÁREA'} ${t.n}`, lx, ly - 4, validHex(t.color));
  }
  const aims = { ...S.targets };
  if (V.target) aims[S.me.id] = { scene: sc.id, token: V.target }; else delete aims[S.me.id];
  const perTok = {};
  for (const [uid, a] of Object.entries(aims)) {
    const tp = a.scene === sc.id && tokPos.get(a.token);
    if (!tp) continue;
    const u = S.world.users[uid] || S.me;
    const col = validHex(uid === S.me.id ? S.me.color : u.color);
    const n = (perTok[a.token] = (perTok[a.token] || 0) + 1) - 1; // várias miras no mesmo alvo: anéis concêntricos
    const cy0 = (tp.Y + tp.top) / 2, r = Math.max(16, (tp.Y - tp.top) / 2 + 6) + n * 7;
    for (const [c, lw] of [['rgba(0,0,0,.75)', 4.5], [col, 2.2]]) {
      ctx.strokeStyle = c; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(tp.X, cy0, r, 0, 7); ctx.stroke();
      ctx.beginPath();
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(tp.X + ax * (r - 6), cy0 + ay * (r - 6)); ctx.lineTo(tp.X + ax * (r + 7), cy0 + ay * (r + 7)); }
      ctx.stroke();
    }
    ctx.font = '700 10px Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const lx = tp.X + r * 0.75 + 4, ly = cy0 - r * 0.75 - 4 + n * 12;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText('◎ ' + u.name, lx, ly);
    ctx.fillStyle = col; ctx.fillText('◎ ' + u.name, lx, ly);
  }
  if (is2d(sc) && V.hover && !V.hoverTok && !V.drag) { // em 2D a altura não se vê: mostra ao passar o mouse
    const hh = sc.cells[V.hover.i]?.[0];
    if (hh) { const [hx, hy] = cellScreen(sc, V.hover.x, V.hover.y); tag(`altura ${hh}`, hx, hy, '#e8edf2'); }
  }
  const hp0 = tokPos.get(V.hoverTok);
  const ht = hp0 && sc.tokens[V.hoverTok];
  if (ht && !V.drag) {
    const ha = S.world.actors[ht.actor], hd = ha?.data;
    if (hd && isCPRKind(ha.kind) && (isGM() || ha.owner)) {
      const D = cprDerived(ha);
      tag(`HP ${hd.hp?.cur ?? '-'}/${D.hpMax} · SP ${hd.armor?.head?.cur ?? 0}/${hd.armor?.body?.cur ?? 0} · REF ${D.ref} · MOVE ${D.move}${D.wound === 'grave' ? ' · GRAVE' : D.wound === 'mortal' ? ' · MORTAL' : ''}`, hp0.X, hp0.Y + 22, '#19f0ff');
    } else if (hd && ha.kind === 'cveh' && (isGM() || ha.owner)) {
      const on = Object.values(S.world.actors).filter((p) => p.data?.ride?.v === ha.id).length;
      tag(`PDE ${hd.sdp?.cur ?? '-'}/${hd.sdp?.max ?? '-'} · SP ${hd.sp ?? 0} · MOVE ${hd.move ?? '-'}${on ? ` · ${on} a bordo` : ''}`, hp0.X, hp0.Y + 22, '#ffb000');
    } else if (hd && isSOKind(ha.kind) && (isGM() || ha.owner)) {
      const cs = ht.conds || [], cov = cs.includes('CBF') ? 4 : cs.includes('CBP') ? 2 : 0;
      const rd = Math.max(ha.kind === 'fig' ? +hd.rd || 0 : 0, ...(hd.items || []).filter((i) => i.worn !== false).map((i) => +i.rd || 0));
      tag(`PV ${hd.hp?.cur ?? '-'}/${hd.hp?.max ?? '-'} · DEF ${(ha.kind === 'fig' ? +hd.def || 13 : 13) + cov} · RD ${rd}${ha.kind === 'agent' ? ` · TENSÃO ${hd.tension || 0}` : ''}`, hp0.X, hp0.Y + 22, '#ffb38a');
    } else if (hd && (isGM() || ha.owner)) tag(`EVA ${hd.evasion ?? '-'} · E-DEF ${hd.edef ?? '-'} · ARM ${hd.armor ?? 0} · VEL ${hd.speed ?? '-'}`, hp0.X, hp0.Y + 22, '#7fd3ff');
    else tag(`${ha?.name || ht.name} · Size ${ht.size === 0.5 ? '½' : ht.size}`, hp0.X, hp0.Y + 22, '#9aa3ad');
  }
  if (V.ruler) {
    const pts = [...V.ruler.pts, ...(V.ruler.live && V.ruler.cur ? [V.ruler.cur] : [])].filter((p) => p.x < sc.w && p.y < sc.h);
    if (pts.length > 1) {
      const ui = unitInfo();
      const segs = rulerSegments(sc, pts);
      const scr = pts.map((p) => cellScreen(sc, p.x, p.y));
      for (const [c, lw] of [['rgba(0,0,0,.7)', 5], ['#ffdc5a', 2.4]]) {
        ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.setLineDash(c === '#ffdc5a' ? [8, 5] : []);
        ctx.beginPath(); scr.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      }
      ctx.setLineDash([]);
      let tot = 0, totDiff = 0;
      const fmt = (c) => { const v = c * ui.per; return `${Number.isInteger(v) ? v : v.toFixed(1).replace('.', ',')} ${ui.u}`; };
      segs.forEach((sg, i) => {
        tot += sg.cost; totDiff += sg.diff;
        const [x, y] = scr[i + 1];
        ctx.fillStyle = '#ffdc5a'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
        if (segs.length > 1 && i < segs.length - 1) tag(fmt(sg.cost), (scr[i][0] + x) / 2, (scr[i][1] + y) / 2 - 12, '#e8d9a0');
      });
      const last = pts[pts.length - 1], first = pts[0];
      const dh = (sc.cells[last.y * sc.w + last.x]?.[0] || 0) - (sc.cells[first.y * sc.w + first.x]?.[0] || 0);
      const [lx, ly] = scr[scr.length - 1];
      const meters = ui.u === 'ft' ? ` (${(tot * 1.5).toFixed(1).replace('.0', '').replace('.', ',')} m)` : '';
      tag(`${fmt(tot)}${meters}${totDiff ? ` · ${fmt(totDiff)} difícil` : ''}${dh ? ` · ${dh > 0 ? '+' : ''}${dh} alt.` : ''}${segs.length > 1 ? ` · ${segs.length} trechos` : ''}`, lx, ly - 24);
    }
  }
  const dg = V.drag;
  if (dg && (dg.tx !== dg.ox || dg.ty !== dg.oy)) {
    const [x1, y1] = cellScreen(sc, clamp(dg.tx, 0, sc.w - 1), clamp(dg.ty, 0, sc.h - 1));
    const dist = Math.max(Math.abs(dg.tx - dg.ox), Math.abs(dg.ty - dg.oy));
    if (dg.dnd) {
      const st = {};
      const c = pathCost(sc, { x: dg.ox, y: dg.oy }, { x: dg.tx, y: dg.ty }, st);
      const ft = c.cost * 5, sp = dg.speedFt || 0;
      const col = !sp || ft <= sp ? '#7dffb0' : ft <= sp * 2 ? '#ffd23a' : '#ff6a5a';
      tag(`${ft} ft${c.diff ? ` (${c.diff * 5} difícil)` : ''}${sp ? ` / ${sp} ft${ft > sp ? ft <= sp * 2 ? ' · DISPARADA' : ' · além da Disparada' : ''}` : ''}`, x1, y1 - 26, col);
    } else if (dg.cpr) {
      // Cyberpunk RED: Ação de Movimento = MOVE quadrados; Correr (usa a Ação) = mais MOVE quadrados
      const run = dist > dg.speed;
      tag(`${dist * 2} m${run ? dist > dg.speed * 2 ? ` · além de correr (${dg.speed * 4} m)` : ' · CORRER (usa a Ação)' : ' · Movimento'}`, x1, y1 - 26, dist > dg.speed * 2 ? '#ff2a3a' : run ? '#ffd23a' : '#19f0ff');
    } else if (dg.so) {
      // Shadow Ops: mover (1 ação) até o deslocamento; correr até o dobro (desvantagem nos ataques)
      const m = dist * M_PER_CELL, run = dist > dg.speed;
      tag(`${m} m${dg.speed ? run ? dist > dg.speed * 2 ? ` · além da corrida (${dg.speed * 2 * M_PER_CELL} m)` : ' · CORRER' : ' · mover' : ''}`, x1, y1 - 26, dist > dg.speed * 2 ? '#ff6a5a' : run ? '#ffb347' : '#7dffb0');
    } else {
      const over = dg.speed > 0 && dist > dg.speed;
      tag(`${dist} esp.${dg.speed ? ` / vel. ${dg.speed}` : ''}`, x1, y1 - 26, over ? '#ff6a5a' : '#7dffb0');
    }
  }
  for (let i = pings.length - 1; i >= 0; i--) {
    const p = pings[i];
    const age = (frameNow - p.t0) / 1800;
    if (age >= 1) { pings.splice(i, 1); continue; }
    if (p.scene !== sc.id || p.x >= sc.w || p.y >= sc.h) continue;
    const [px, py] = cellScreen(sc, p.x, p.y);
    ctx.strokeStyle = validHex(p.color); ctx.globalAlpha = 1 - age;
    for (const f of [age, (age * 2) % 1]) {
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(px, py, 60 * f, 30 * f, 0, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    tag(p.name, px, py - 34, validHex(p.color));
    animated = true;
  }
  if (drawCprFx(ctx, tokPos, frameNow)) animated = true;
  if (drawOverlayFx(ctx, tokPos, frameNow)) animated = true;
  if (sc.weather?.k && localStorage.getItem('lvtt.fx2.weather') !== '0') {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (drawWeather(ctx, sc.weather, w, h, frameNow, V.cam)) animated = true;
  }
}

function loop(now) {
  // arrastando perto da borda: a câmera anda e o arrasto acompanha o mouse
  if (edge && lastPtr && (V.drag || V.tplDrag || V.ruler?.live || V.tplMove)) { V.cam.x += edge[0]; V.cam.y += edge[1]; camChanged(); onMove(lastPtr); }
  else if (edge) edge = null;
  // a janela mudou de monitor (outra escala de tela): refaz o tamanho do canvas
  if (cv && (window.devicePixelRatio || 1) !== dpr) resize();
  // animações só refazem a camada de cima, a ~30 quadros por segundo
  if (animated && now - lastAnim > 32) dirty = true;
  if (dirty && S.world) {
    dirty = false;
    lastAnim = now;
    try { render(); } catch (err) { console.error(err); } // um erro de desenho nunca pode parar o laço
  }
  requestAnimationFrame(loop);
}

/** Tamanho dos canvas conforme a tela e o estilo do mapa (pixel art desenha o mapa em resolução reduzida). */
function canvasSize() {
  const w = cv.clientWidth, h = cv.clientHeight, PX = pxSize();
  return { w, h, PX, cw: PX > 1 ? Math.ceil(w / PX) : Math.round(w * dpr), ch: PX > 1 ? Math.ceil(h / PX) : Math.round(h * dpr), ow: Math.round(w * dpr), oh: Math.round(h * dpr) };
}
function sizeCanvas() {
  dpr = window.devicePixelRatio || 1;
  const s = canvasSize();
  if (!s.w || !s.h) return false;
  // tamanho inteiro em pixels (escalas como 125% e 150% davam canvas borrado e cliques deslocados)
  if (cv.width !== s.cw) cv.width = s.cw;
  if (cv.height !== s.ch) cv.height = s.ch;
  cv.style.imageRendering = s.PX > 1 ? 'pixelated' : 'auto';
  if (ov.width !== s.ow) ov.width = s.ow;
  if (ov.height !== s.oh) ov.height = s.oh;
  mapDirty = true;
  return true;
}
function resize() {
  if (!sizeCanvas()) return;
  clampCam(viewScene());
  redraw();
  emit('cam');
}
export const applyOpt = () => resize();

/** Remove um token; se ele tinha vida própria (cópia do ator), a cópia vai junto. */
export function removeToken(sc, t) {
  send('token.delete', { scene: sc.id, id: t.id });
  const a = S.world.actors[t.actor];
  if (a?.data?._proto && !Object.values(S.world.scenes).some((x) => Object.values(x.tokens).some((o) => o.id !== t.id && o.actor === a.id))) send('actor.delete', { id: a.id });
}

// ------------------------------------------------------------ editor
function brushCells(sc, e) {
  const out = [];
  const n = V.brush.size, o = Math.floor((n - 1) / 2);
  for (let dy = 0; dy < n; dy++)
    for (let dx = 0; dx < n; dx++) {
      const x = e.x - o + dx, y = e.y - o + dy;
      if (x >= 0 && y >= 0 && x < sc.w && y < sc.h) out.push(y * sc.w + x);
    }
  return out;
}

function applyBrush(sc, e, ev) {
  const edits = [];
  const b = V.brush;
  for (const i of brushCells(sc, e)) {
    if (stroke.seen.has(i)) continue;
    stroke.seen.add(i);
    const c = sc.cells[i];
    let [h, t, d] = c;
    const mode = b.mode === 'raise' && ev.shiftKey ? 'lower' : b.mode;
    if (mode === 'raise') h = Math.min(20, h + 1);
    else if (mode === 'lower') h = Math.max(0, h - 1);
    else if (mode === 'level') h = b.level;
    else if (mode === 'paint') t = b.terrain;
    else if (mode === 'deco') d = b.deco;
    else if (mode === 'erase') d = 0;
    if (h !== c[0] || t !== c[1] || d !== c[2]) {
      stroke.undo.push([i, c[0], c[1], c[2]]);
      edits.push([i, h, t, d]);
    }
  }
  if (edits.length) send('scene.cells', { id: sc.id, edits });
}

export function undoEdit() {
  const u = undoStack.pop();
  if (u && S.world.scenes[u.scene]) send('scene.cells', { id: u.scene, edits: u.edits });
}

// ------------------------------------------------------------- input
function tokenAt(mx, my) {
  const [wx, wy] = toWorld(mx, my);
  for (let i = hits.length - 1; i >= 0; i--) {
    const hbox = hits[i];
    if (wx >= hbox.x0 && wx <= hbox.x1 && wy >= hbox.y0 && wy <= hbox.y1) return hbox.id;
  }
  return null;
}

export function select(id) {
  if (V.sel === id) return;
  V.sel = id;
  emit('sel');
  redraw();
}

export function setTool(t) {
  V.tool = t;
  V.ruler = null;
  if (t !== 'template') document.body.classList.remove('placing');
  cv.style.cursor = t === 'select' ? 'default' : 'crosshair';
  V.fogStroke = null; V.sketch = null;
  V.wallDrag = null; V.wallChain = null; V.wallEnd = null; V.wallSel = []; V.trigPaint = null; V.pickPt = null;
  emit('tool');
  redraw();
}

// toque: dois dedos = pinça (zoom) + arrastar o mapa; segurar o dedo num token = mirar
const touches = new Map();
let pinch = null, lp = 0, lpAt = null, tapStart = null, lastTap = null;
// arrastar um token (ou régua/área) perto da borda da tela move a câmera
let edge = null, lastPtr = null;
function startPinch() {
  clearTimeout(lp); lp = 0;
  // o segundo dedo desfaz o que o primeiro começou (arrastar token, régua, área)
  V.drag = null; V.tplDrag = null; stroke = null; pan = null; edge = null;
  if (V.ruler?.drag) V.ruler = null;
  const [a, b] = [...touches.values()];
  pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  redraw();
}
function onDown(ev) {
  const sc = viewScene();
  if (!sc) return;
  if (ev.button === 1) ev.preventDefault(); // botão do meio: sem a rolagem automática do navegador
  if (ev.pointerType === 'touch') {
    touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (touches.size >= 2) { try { cv.setPointerCapture(ev.pointerId); } catch { /* ponteiro já solto */ } if (!pinch) startPinch(); return; }
  }
  try { cv.setPointerCapture(ev.pointerId); } catch { /* ponteiro já solto */ }
  const mx = ev.offsetX, my = ev.offsetY;
  if (ev.pointerType === 'touch') tapStart = { t: performance.now(), x: ev.clientX, y: ev.clientY, tok: tokenAt(mx, my) };
  if (ev.pointerType === 'touch' && V.tool === 'select' && !V.calib) {
    lpAt = { x: ev.clientX, y: ev.clientY, mx, my };
    clearTimeout(lp);
    lp = setTimeout(() => {
      lp = 0;
      const id = tokenAt(lpAt.mx, lpAt.my);
      if (!id || pinch) return;
      V.drag = null; pan = null;
      setTarget(V.target === id ? null : id);
      try { navigator.vibrate?.(25); } catch { /* sem vibração */ }
    }, 550);
  }
  if (ev.button === 2 && V.tool === 'wall' && (V.wallChain || V.wallDrag)) { V.wallChain = null; V.wallDrag = null; redraw(); return; }
  if (ev.button === 2 && isGM()) { const d = doorAt(mx, my); if (d) { lockDoor(sc, d); return; } }
  if (ev.button !== 0) {
    pan = { x: ev.clientX, y: ev.clientY, cx: V.cam.x, cy: V.cam.y, ctx: ev.button === 2 ? { tok: tokenAt(mx, my), cell: pick(sc, mx, my) } : null };
    return;
  }
  const cell = pick(sc, mx, my);
  if (V.calib && isGM()) { const [u, v] = mapPt(sc, mx, my); V.calib.a = { u, v }; V.calib.b = { u, v }; redraw(); return; }
  if (V.pickPt) { const f = V.pickPt; V.pickPt = null; const [u, v] = mapPt(sc, mx, my); f(u, v, cell); cv.style.cursor = V.tool === 'select' ? 'default' : 'crosshair'; redraw(); return; }
  if (V.tool === 'wall' && isGM()) { wallDown(sc, mx, my, ev); return; }
  if (V.tool === 'trig' && isGM()) { if (cell) trigDown(sc, cell, ev); return; }
  if (V.tool === 'select') {
    const d = doorAt(mx, my);
    if (d) { toggleDoor(sc, d); return; }
    if (clickTrig(sc, cell, mx, my)) return;
  }
  if (V.tool === 'light') { select(tokenAt(mx, my)); return; }
  if (V.tool === 'fog' && isGM()) {
    if (!cell) return;
    const val = (V.fogB.mode === 'hide') !== ev.shiftKey ? '1' : '0';
    if (V.fogB.shape === 'rect') V.fogStroke = { val, rect: { x: cell.x, y: cell.y }, scene: sc.id };
    else { V.fogStroke = { val, scene: sc.id }; fogSet(sc, fogCells(sc, cell), val); }
    redraw();
    return;
  }
  if (V.tool === 'draw') {
    const [u, v] = mapPt(sc, mx, my);
    const p = [Math.round(u * 100) / 100, Math.round(v * 100) / 100];
    const ink = V.ink;
    if (ink.mode === 'erase') { const hit = sketchAt(sc, u, v); if (hit) send('template.delete', { scene: sc.id, id: hit.id }); return; }
    if (ink.mode === 'text') {
      const text = (prompt('Texto no mapa:') || '').trim().slice(0, 200);
      if (text) send('template.create', { scene: sc.id, tpl: { kind: 'draw', text, pts: [p], ink: ink.color, size: ink.size } });
      return;
    }
    V.sketch = { kind: 'draw', shape: ink.mode, pts: [p, p], ink: ink.color, lw: ink.lw };
    if (ink.mode === 'pen') V.sketch.pts = [p];
    redraw();
    return;
  }
  if (V.tool === 'edit' && isGM()) {
    if (cell) {
      stroke = { seen: new Set(), undo: [], scene: sc.id };
      applyBrush(sc, cell, ev);
    }
    return;
  }
  if (V.tool === 'template' && (ev.ctrlKey || ev.metaKey) && cell) {
    // Ctrl + arrastar: move uma área que já está no mapa
    const hit = Object.values(sc.templates || {}).find((t) => (isGM() || t.user === S.me.id) && t.geo && tplCells(sc, t).includes(cell.i));
    if (hit) { const [u, v] = mapPt(sc, mx, my); V.tplMove = { id: hit.id, du: u - hit.ox, dv: v - hit.oy, ox: hit.ox, oy: hit.oy }; return; }
  }
  if (V.tool === 'template' && V.tpl.geo) {
    const [u, v] = mapPt(sc, mx, my);
    const free = ev.shiftKey;
    const ox = free ? u : snapHalf(u), oy = free ? v : snapHalf(v);
    V.tplDrag = { geo: V.tpl.geo, len: V.tpl.len || 15, w: V.tpl.w || 5, ox, oy, dir: V.tpl.dir || 0, label: V.tpl.label || '', anchor: null, free };
    redraw();
    return;
  }
  if (V.tool === 'template') {
    if (!cell) return;
    let g = { x: cell.x, y: cell.y, tx: cell.x, ty: cell.y, s: 1 };
    if (V.tpl.shape === 'burst') {
      const tk = Object.values(sc.tokens).find((t) => cell.x >= t.x && cell.y >= t.y && cell.x < t.x + footprint(t) && cell.y < t.y + footprint(t));
      if (tk) g = { x: tk.x, y: tk.y, tx: tk.x, ty: tk.y, s: footprint(tk) };
    }
    V.tplDrag = g;
    redraw();
    return;
  }
  if (V.tool === 'ruler') {
    if (!cell) return;
    if (V.ruler?.live) { V.ruler.down = { x: cell.x, y: cell.y }; return; } // clique adiciona um ponto (no soltar)
    V.ruler = { pts: [{ x: cell.x, y: cell.y }], cur: { x: cell.x, y: cell.y }, live: true, drag: true, down: { x: cell.x, y: cell.y }, tok: tokenAt(mx, my) };
    redraw();
    return;
  }
  if (V.tool === 'ping') {
    // Mestre + Shift: puxa a câmera de todos para o sinal
    if (cell) send('ping', { scene: sc.id, x: cell.x, y: cell.y, pull: isGM() && ev.shiftKey });
    return;
  }
  const id = tokenAt(mx, my);
  if (id) {
    select(id);
    const t = sc.tokens[id];
    const actor = S.world.actors[t.actor];
    if (cell && (isGM() || canControl(actor))) {
      const d = actor?.data;
      V.drag = {
        id, s: footprint(t), ox: t.x, oy: t.y, tx: t.x, ty: t.y,
        offx: clamp(cell.x - t.x, 0, footprint(t) - 1), offy: clamp(cell.y - t.y, 0, footprint(t) - 1),
        speed: isCPRKind(actor?.kind) ? cprMove(actor, t) : actor?.kind === 'cveh' ? +d?.move || 0 : isSOKind(actor?.kind) ? soMoveCells(actor, t) : Number(d?.speed) || 0,
        so: S.world.system === 'shadowops', cpr: S.world.system === 'cyberpunk', dnd: S.world.system === 'dnd',
      };
      if (S.world.system === 'dragonage' && actor && isDAActor(actor)) { try { V.drag.speed = Math.floor(daDerive(actor).speed / 2); } catch { /* ficha incompleta */ } }
      if (V.drag.dnd && actor && isDNDActor(actor)) { try { const D = dndDerive(actor); V.drag.speedFt = D.speed; V.drag.speed = Math.floor(D.speed / 5); } catch { /* ficha incompleta */ } }
    }
  } else {
    select(null);
    pan = { x: ev.clientX, y: ev.clientY, cx: V.cam.x, cy: V.cam.y };
  }
}

function onMove(ev) {
  const sc = viewScene();
  if (!sc) return;
  if (ev.pointerType === 'touch' && touches.has(ev.pointerId)) {
    touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (lp && lpAt && Math.hypot(ev.clientX - lpAt.x, ev.clientY - lpAt.y) > 10) { clearTimeout(lp); lp = 0; }
    if (pinch) {
      if (touches.size >= 2) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const r = cv.getBoundingClientRect();
        V.cam.x += mx - pinch.mx;
        V.cam.y += my - pinch.my;
        if (pinch.d > 8 && d > 8) zoomBy(d / pinch.d, mx - r.left - cv.clientWidth / 2, my - r.top - cv.clientHeight / 2);
        camChanged();
        pinch.d = d; pinch.mx = mx; pinch.my = my;
      }
      return;
    }
  }
  if (pan) {
    if (Math.abs(ev.clientX - pan.x) + Math.abs(ev.clientY - pan.y) > 5) pan.moved = true;
    V.cam.x = pan.cx + ev.clientX - pan.x;
    V.cam.y = pan.cy + ev.clientY - pan.y;
    camChanged();
    return;
  }
  // arrastando algo perto da borda: a câmera acompanha (o laço de desenho aplica)
  lastPtr = { offsetX: ev.offsetX, offsetY: ev.offsetY, clientX: ev.clientX, clientY: ev.clientY, shiftKey: ev.shiftKey, pointerType: 'edge' };
  if (V.drag || V.tplDrag || V.ruler?.live || V.tplMove) {
    const E = Math.min(48, cv.clientWidth / 8, cv.clientHeight / 8), w = cv.clientWidth, h = cv.clientHeight, mx = ev.offsetX, my = ev.offsetY;
    const vx = mx < E ? E - mx : mx > w - E ? -(mx - (w - E)) : 0;
    const vy = my < E ? E - my : my > h - E ? -(my - (h - E)) : 0;
    edge = vx || vy ? [vx * 0.3, vy * 0.3] : null;
  } else edge = null;
  const hov = tokenAt(ev.offsetX, ev.offsetY);
  if (hov !== V.hoverTok) { V.hoverTok = hov; redraw(); }
  const cell = pick(sc, ev.offsetX, ev.offsetY);
  const prev = V.hover;
  V.hover = cell;
  if (cell?.i !== prev?.i) redraw();
  if (V.calib?.a) { const [u, v] = mapPt(sc, ev.offsetX, ev.offsetY); V.calib.b = { u, v }; redraw(); return; }
  if (V.tool === 'wall' && isGM()) wallMove(sc, ev);
  else if (V.tool === 'select' && !V.drag && !V.pickPt) cv.style.cursor = doorAt(ev.offsetX, ev.offsetY) ? 'pointer' : 'default';
  if (V.trigPaint && cell) trigPaintCell(cell);
  if (V.sketch) {
    const [u, v] = mapPt(sc, ev.offsetX, ev.offsetY);
    const p = [Math.round(u * 100) / 100, Math.round(v * 100) / 100], P = V.sketch.pts;
    if (V.sketch.shape === 'pen') { const l = P[P.length - 1]; if (Math.hypot(l[0] - p[0], l[1] - p[1]) > 0.08 && P.length < 600) P.push(p); }
    else P[1] = p;
    redraw();
    return;
  }
  if (!cell) return;
  if (V.fogStroke) { if (!V.fogStroke.rect) fogSet(sc, fogCells(sc, cell), V.fogStroke.val); return; }
  if (V.tplDrag?.geo) {
    const [u, v] = mapPt(sc, ev.offsetX, ev.offsetY);
    const g = V.tplDrag;
    if (g.geo === 'circle') { g.ox = g.free || ev.shiftKey ? u : snapHalf(u); g.oy = g.free || ev.shiftKey ? v : snapHalf(v); }
    else if (Math.hypot(u - g.ox, v - g.oy) > 0.2) { g.dir = Math.atan2(v - g.oy, u - g.ox); if (!ev.shiftKey && g.geo !== 'rect') g.dir = Math.round(g.dir / (Math.PI / 12)) * (Math.PI / 12); }
    redraw();
    return;
  }
  if (V.tplMove) {
    const [u, v] = mapPt(sc, ev.offsetX, ev.offsetY);
    const t = sc.templates?.[V.tplMove.id];
    if (t) { t.ox = snapHalf(u - V.tplMove.du); t.oy = snapHalf(v - V.tplMove.dv); redraw(); }
    return;
  }
  if (V.tplDrag) { V.tplDrag.tx = cell.x; V.tplDrag.ty = cell.y; redraw(); return; }
  if (stroke) applyBrush(sc, cell, ev);
  else if (V.drag) {
    V.drag.tx = clamp(cell.x - V.drag.offx, 0, sc.w - 1);
    V.drag.ty = clamp(cell.y - V.drag.offy, 0, sc.h - 1);
    redraw();
  } else if (V.ruler?.live) {
    V.ruler.cur = { x: cell.x, y: cell.y };
    redraw();
  }
}

/** Aviso de possível Overwatch: o token começou o movimento dentro da ameaça de um inimigo. */
function overwatchCheck(sc, d) {
  const me = sc.tokens[d.id];
  const side = (t) => (S.world.actors[t?.actor]?.kind === 'npc' ? 1 : 0);
  const near = Object.values(sc.tokens).filter((t) => {
    if (t.id === d.id || side(t) === side(me) || !S.world.actors[t.actor]) return false;
    const s2 = footprint(t);
    const gx = Math.max(t.x - (d.ox + d.s - 1), d.ox - (t.x + s2 - 1), 0), gy = Math.max(t.y - (d.oy + d.s - 1), d.oy - (t.y + s2 - 1), 0);
    return Math.max(gx, gy) <= 1;
  });
  if (near.length) send('chat', { actor: S.world.actors[me.actor]?.name || me.name, text: `⚠ moveu-se saindo da ameaça de ${near.map((t) => S.world.actors[t.actor].name).join(', ')} — possível OVERWATCH (reação).` });
}

function onUp(ev) {
  const sc = viewScene();
  edge = null;
  V.trigPaint = null;
  if (V.calib?.a) {
    // calibração: limpa o registro do toque (senão o próximo toque vira pinça) e só aplica se não foi cancelado
    if (ev?.pointerType === 'touch') { touches.delete(ev.pointerId); clearTimeout(lp); lp = 0; tapStart = null; }
    const c = V.calib; stopCalib();
    if (ev?.type === 'pointercancel' || touches.size) return;
    c.done({ u1: c.a.u, v1: c.a.v, u2: c.b.u, v2: c.b.v });
    return;
  }
  if (sc && V.tool === 'wall') wallUp(sc, ev || {});
  if (ev?.pointerType === 'touch') {
    touches.delete(ev.pointerId);
    clearTimeout(lp); lp = 0;
    if (pinch) { if (touches.size < 2) { pinch = null; pan = null; } return; }
    // dois toques rápidos no mesmo token abrem a ficha (o iPhone não manda duplo clique)
    const now = performance.now();
    if (tapStart && now - tapStart.t < 300 && Math.hypot(ev.clientX - tapStart.x, ev.clientY - tapStart.y) < 12 && tapStart.tok) {
      if (lastTap && lastTap.tok === tapStart.tok && now - lastTap.t < 380) {
        const t = viewScene()?.tokens[tapStart.tok];
        if (t?.actor && S.world.actors[t.actor]) emit('openSheet', t.actor);
        lastTap = null;
      } else lastTap = { t: now, tok: tapStart.tok };
    }
    tapStart = null;
  }
  if (V.fogStroke && sc) {
    const fsx = V.fogStroke;
    V.fogStroke = null;
    if (fsx.rect && V.hover) fogSet(sc, fogRectCells(sc, fsx.rect, V.hover), fsx.val);
    fogSend(sc);
    redraw();
  }
  if (V.sketch && sc) {
    const k = V.sketch;
    V.sketch = null;
    const P = k.pts;
    const big = P.length > 1 && Math.hypot(P[P.length - 1][0] - P[0][0], P[P.length - 1][1] - P[0][1]) > 0.15;
    if (big || (k.shape === 'pen' && P.length > 2)) send('template.create', { scene: sc.id, tpl: k });
    redraw();
  }
  if (pan?.ctx && !pan.moved && sc && V.tool === 'draw') {
    const [u, v] = mapPt(sc, pan.x - cv.getBoundingClientRect().left, pan.y - cv.getBoundingClientRect().top);
    const hit = sketchAt(sc, u, v);
    if (hit) { send('template.delete', { scene: sc.id, id: hit.id }); pan = null; return; }
  }
  if (pan?.ctx && !pan.moved && sc) {
    const { tok, cell } = pan.ctx;
    if (V.tool === 'ruler' && V.ruler?.live) { V.ruler.live = false; redraw(); pan = null; return; }
    const tplHit = V.tool === 'template' && cell && Object.values(sc.templates || {}).find((t) => (isGM() || t.user === S.me.id) && tplCells(sc, t).includes(cell.i));
    if (tplHit) send('template.delete', { scene: sc.id, id: tplHit.id });
    else if (tok) setTarget(V.target === tok ? null : tok);
  }
  if (V.tplMove) {
    const mv = V.tplMove;
    V.tplMove = null;
    const t = sc?.templates?.[mv.id];
    if (t && (t.ox !== mv.ox || t.oy !== mv.oy)) send('template.update', { scene: sc.id, id: t.id, patch: { ox: t.ox, oy: t.oy } });
    redraw();
  }
  if (V.tplDrag?.geo) {
    const t = V.tplDrag;
    V.tplDrag = null;
    if (sc) finishGeo(sc, t);
    redraw();
  } else if (V.tplDrag) {
    const t = dragTpl();
    V.tplDrag = null;
    if (sc) send('template.create', { scene: sc.id, tpl: { shape: t.shape, n: t.n, x: t.x, y: t.y, s: t.s, dx: t.dx, dy: t.dy } });
    redraw();
  }
  pan = null;
  if (stroke) {
    if (stroke.undo.length) {
      undoStack.push({ scene: stroke.scene, edits: stroke.undo });
      if (undoStack.length > 60) undoStack.shift();
    }
    stroke = null;
  }
  if (V.drag) {
    const d = V.drag;
    V.drag = null;
    if (sc && (d.tx !== d.ox || d.ty !== d.oy)) {
      // Mestre + Alt ao soltar: atravessa paredes de propósito (como mover livre no Foundry)
      send('token.update', { scene: sc.id, id: d.id, patch: { x: d.tx, y: d.ty }, ...(isGM() && ev?.altKey ? { force: true } : {}) });
      if (S.world.combat.active && modOn('overwatch')) overwatchCheck(sc, d);
    }
    redraw();
  }
  const ru = V.ruler;
  if (ru?.live && ru.drag) {
    ru.drag = false;
    const st = ru.pts[0];
    // arrastou: mede só o trecho e termina; só clicou: começa a medir por pontos
    if (ru.cur && (ru.cur.x !== st.x || ru.cur.y !== st.y)) { ru.pts.push(ru.cur); ru.live = false; }
  } else if (ru?.live && ru.down) {
    const last = ru.pts[ru.pts.length - 1];
    if (ru.cur && (ru.cur.x !== last.x || ru.cur.y !== last.y)) ru.pts.push({ ...ru.cur });
    ru.down = null;
  }
  redraw();
}

/**
 * Roda do mouse e touchpad.
 * - Ctrl + roda e a pinça do touchpad (o navegador manda Ctrl junto): zoom suave, proporcional ao gesto.
 * - Modo automático: a roda do mouse dá zoom; arrastar dois dedos no touchpad (movimento lateral ou
 *   valores fracionados) move o mapa. Um gesto inteiro fica no mesmo modo (não alterna no meio).
 * - Shift + roda: move na horizontal. Opção em MESA → CONTROLES: "roda = zoom" ou "roda = mover".
 */
const WHEEL = { last: 0, kind: null };
function onWheel(ev) {
  ev.preventDefault();
  const sc0 = viewScene();
  const unit = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1;
  const dx = ev.deltaX * unit, dy = ev.deltaY * unit;
  const realCtrl = (ev.ctrlKey || ev.metaKey) && Math.abs(dy) >= 40; // Ctrl + roda de verdade (a pinça manda valores pequenos)
  if (sc0 && V.tool === 'template' && realCtrl) {
    const step = (dy < 0 ? -1 : 1) * (Math.PI / 12);
    if (V.tplDrag?.geo) { V.tplDrag.dir = (V.tplDrag.dir || 0) + step; redraw(); return; }
    const cell = pick(sc0, ev.offsetX, ev.offsetY);
    const hit = cell && Object.values(sc0.templates || {}).find((t) => (isGM() || t.user === S.me.id) && t.geo && tplCells(sc0, t).includes(cell.i));
    if (hit) { send('template.update', { scene: sc0.id, id: hit.id, patch: { dir: Math.round(((+hit.dir || 0) + step) * 10000) / 10000 } }); return; }
  }
  const now = performance.now();
  const mode = OPT.wheel || 'auto';
  let kind;
  if (ev.ctrlKey || ev.metaKey) kind = 'pinch';
  else if (ev.shiftKey || mode === 'pan') kind = 'pan';
  else if (mode === 'zoom') kind = 'zoom';
  else if (WHEEL.kind && WHEEL.kind !== 'pinch' && now - WHEEL.last < 240) kind = WHEEL.kind; // mesmo gesto
  else kind = (ev.deltaMode === 0 && (Math.abs(dx) >= 1 || dy % 1 !== 0)) ? 'pan' : 'zoom';
  WHEEL.last = now;
  WHEEL.kind = kind;
  if (kind === 'pan') return panBy(-dx, -dy);
  const k = kind === 'pinch' ? 0.012 : 0.0019 * (OPT.zoomSpeed || 1);
  const f = clamp(Math.exp(-dy * k), 0.55, 1.8);
  zoomBy(f, ev.offsetX - cv.clientWidth / 2, ev.offsetY - cv.clientHeight / 2);
}
// Safari (Mac e iPad) manda a pinça como "gesture": sem isto, o navegador dá zoom na página inteira
let gestZ = 1;
function onGesture(ev) {
  ev.preventDefault();
  if (!cv) return;
  const r = cv.getBoundingClientRect();
  if (ev.type === 'gesturestart') { gestZ = 1; return; }
  if (ev.type === 'gesturechange') {
    const f = ev.scale / gestZ;
    gestZ = ev.scale;
    zoomBy(f, ev.clientX - r.left - cv.clientWidth / 2, ev.clientY - r.top - cv.clientHeight / 2);
  }
}

function onKey(ev) {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || !S.world) return;
  const k = ev.key.toLowerCase();
  const inUI = !!ev.target?.closest?.('#side, .win, .dlg, #modal, #hud');
  if (ev.ctrlKey && k === 'z') { undoEdit(); ev.preventDefault(); }
  else if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
  else if ((k === '+' || k === '=') && !inUI) zoomBy(1.2);
  else if ((k === '-' || k === '_') && !inUI) zoomBy(1 / 1.2);
  else if (k === 'f') fitCamera();
  else if (k === 'h') focusMine();
  else if (k.startsWith('arrow') && !inUI && !ev.shiftKey && arrowToken(k)) ev.preventDefault(); // setas movem o token selecionado
  else if (k.startsWith('arrow') && !inUI) {
    ev.preventDefault();
    const s = ev.shiftKey ? 240 : 80;
    panBy(k === 'arrowleft' ? s : k === 'arrowright' ? -s : 0, k === 'arrowup' ? s : k === 'arrowdown' ? -s : 0);
  }
  else if (k === 'q') rotateCamera(-1);
  else if (k === 'e') rotateCamera(1);
  else if (k === 'v') setTool('select');
  else if (k === 'r') setTool('ruler');
  else if (k === 'p') setTool('ping');
  else if (k === 'a') setTool('template');
  else if (k === 't') { // T: mira no token sob o cursor (ou tira a mira)
    setTarget(V.hoverTok && V.hoverTok !== V.target ? V.hoverTok : null);
  }
  else if (k === 'm' && isGM()) setTool('edit');
  else if (k === 'n' && isGM()) setTool(V.tool === 'fog' ? 'select' : 'fog');
  else if (k === 'd') setTool(V.tool === 'draw' ? 'select' : 'draw');
  else if (k === 'l') setTool(V.tool === 'light' ? 'select' : 'light');
  else if (k === 'w' && isGM()) setTool(V.tool === 'wall' ? 'select' : 'wall');
  else if (k === 'k' && isGM()) setTool(V.tool === 'trig' ? 'select' : 'trig');
  else if (k === 'g') { V.grid = !V.grid; redraw(); }
  else if (k === 'c') centerCamera();
  else if (k === 'escape') {
    if (V.calib) { stopCalib(); emit('calibcancel'); return; }
    if (V.wallChain || V.wallDrag || V.wallEnd || V.pickPt) { V.wallChain = null; V.wallDrag = null; V.wallEnd = null; V.pickPt = null; redraw(); return; }
    if (V.tplPending || V.tplDrag) { V.tplPending = null; V.tplDrag = null; setTool(V.tplPrevTool && V.tplPrevTool !== 'template' ? V.tplPrevTool : 'select'); return; }
    select(null); V.ruler = null; redraw();
  }
  else if (k === 'enter' && V.ruler?.live) { V.ruler.live = false; redraw(); }
  else if (k === ' ' && V.ruler && V.ruler.pts.length) { ev.preventDefault(); moveAlongRuler(); }
  else if ((k === 'delete' || k === 'backspace') && V.tool === 'wall' && isGM() && V.wallSel.length) {
    const sc = viewScene();
    if (sc) send('wall.delete', { scene: sc.id, ids: V.wallSel });
    V.wallSel = []; emit('wallsel');
  }
  else if ((k === 'delete' || k === 'backspace') && V.sel) {
    const sc = viewScene();
    const t = sc?.tokens[V.sel];
    if (t && (isGM() || canControl(S.world.actors[t.actor]))) removeToken(sc, t);
  }
}

/** Espaço: leva o token do início da régua até o último ponto (se for seu). */
function moveAlongRuler() {
  const sc = viewScene();
  const ru = V.ruler;
  if (!sc || !ru) return;
  const pts = [...ru.pts, ...(ru.live && ru.cur ? [ru.cur] : [])];
  const st = pts[0], end = pts[pts.length - 1];
  const tk = (ru.tok && sc.tokens[ru.tok]) || Object.values(sc.tokens).find((t) => st.x >= t.x && st.y >= t.y && st.x < t.x + footprint(t) && st.y < t.y + footprint(t));
  if (!tk || !(isGM() || canControl(S.world.actors[tk.actor]))) return;
  const dx = st.x - tk.x, dy = st.y - tk.y;
  send('token.update', { scene: sc.id, id: tk.id, patch: { x: clamp(end.x - dx, 0, sc.w - 1), y: clamp(end.y - dy, 0, sc.h - 1) } });
  V.ruler = null;
  redraw();
}

/** Solta um ator no mapa (arrastado da lista de atores). */
async function onDrop(ev) {
  ev.preventDefault();
  const id = ev.dataTransfer.getData('text/actor');
  const a = S.world.actors[id];
  const sc = viewScene();
  if (!a || !sc || !canControl(a)) return;
  const r = cv.getBoundingClientRect();
  const cell = pick(sc, ev.clientX - r.left, ev.clientY - r.top);
  if (!cell) return;
  // Vida individual: todo token de NPC — e cada token repetido de um mesmo ator — ganha a sua própria cópia da ficha.
  let actorId = a.id, name = a.name;
  const proto = a.data?._proto || a.id;
  const placed = Object.values(S.world.scenes).some((x) => Object.values(x.tokens).some((t) => t.actor === a.id));
  const many = a.kind === 'npc' || a.kind === 'fig' || a.kind === 'cnpc' || a.kind === 'dmon' || a.kind === 'aadv';
  if (many || placed) {
    const n = Object.values(S.world.actors).filter((x) => x.data?._proto === proto).length + (many ? 1 : 2);
    name = `${S.world.actors[proto]?.name || a.name} ${n}`;
    actorId = await createActor({ kind: a.kind, name, img: a.img || '', owner: a.owner, data: { ...structuredClone(a.data), _proto: proto } });
  }
  send('token.create', {
    scene: sc.id,
    token: {
      actor: actorId, name, x: cell.x, y: cell.y,
      size: a.kind === 'pilot' ? 0.5 : a.kind === 'dmon' ? ({ tiny: 0.5, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 }[a.data?.mon?.size] || 1) : a.kind === 'dchar' ? (a.data?.size === 'large' ? 2 : 1) : isDAActor(a) ? Number(a.data?.size) || 1 : Number(a.data?.size) || 1,
      color: a.data?.accent || (many ? '#e0483a' : '#4aa3ff'),
      hidden: false, elev: 0, conds: [],
    },
  });
}

export function focusToken(id) {
  const sc = viewScene();
  const t = sc?.tokens[id];
  if (!t) return;
  select(id);
  const s = footprint(t);
  const [px, py] = wpt(sc, t.x + s / 2, t.y + s / 2, sc.cells[t.y * sc.w + t.x]?.[0] || 0);
  V.cam.x = -px * V.cam.z;
  V.cam.y = -py * V.cam.z;
  camChanged();
}

export function initIso() {
  initDndFx(redraw);
  initLwfx(redraw);
  cv = document.getElementById('stage');
  ov = document.getElementById('overlay');
  wctx = cv.getContext('2d', { willReadFrequently: true });
  octx = ov.getContext('2d');
  ctx = wctx;
  window.addEventListener('resize', resize);
  // o canvas muda de tamanho sem a janela mudar (painel lateral aberto/fechado, barra do navegador no celular)
  if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(cv);
  resize();
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('pointerleave', () => { if (!V.drag && !stroke) { V.hover = null; redraw(); } });
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
  cv.addEventListener('auxclick', (e) => e.preventDefault());
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) cv.addEventListener(t, onGesture, { passive: false });
  // Ctrl + roda / pinça sobre os painéis que ficam em cima do mapa não dão zoom na página inteira
  const overMap = (t) => t && t !== cv && !t.closest?.('#side, .win, .dlg, #modal, #login, #home');
  document.addEventListener('wheel', (e) => { if ((e.ctrlKey || e.metaKey) && overMap(e.target)) e.preventDefault(); }, { passive: false });
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => { if (overMap(e.target)) e.preventDefault(); }, { passive: false });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('dblclick', (ev) => {
    if (V.tool === 'ruler' && V.ruler) { V.ruler.live = false; redraw(); return; }
    const id = tokenAt(ev.offsetX, ev.offsetY);
    const t = viewScene()?.tokens[id];
    if (t?.actor && S.world.actors[t.actor]) emit('openSheet', t.actor);
  });
  cv.addEventListener('dragover', (e) => e.preventDefault());
  cv.addEventListener('drop', onDrop);
  window.addEventListener('keydown', onKey);

  let lastScene = null, lastGeo = '';
  const geoKey = (sc) => (sc ? `${sc.id}:${sc.w}x${sc.h}:${sc.view || ''}` : '');
  const sceneCheck = () => {
    const sc = viewScene();
    if (sc?.id !== lastScene) {
      if (lastScene) saveCamNow(lastScene); // guarda a câmera da cena que ficou para trás
      lastScene = sc?.id;
      lastGeo = geoKey(sc);
      anim.clear();
      V.sel = null; V.ruler = null;
      emit('sel');
      restoreCam(sc);
    } else if (geoKey(sc) !== lastGeo) { // a mesma cena mudou de tamanho ou de visão (2D/isométrica)
      lastGeo = geoKey(sc);
      orderKey = '';
      fitCamera();
    }
    if (V.sel && !sc?.tokens[V.sel]) select(null);
    if (V.target && !sc?.tokens[V.target]) setTarget(null);
    redraw();
  };
  // reconexão (Wi-Fi caiu, servidor reiniciou): a câmera e a seleção ficam onde estavam se a cena for a mesma
  on('reset', () => { anim.clear(); resize(); sceneCheck(); });
  window.addEventListener('pagehide', () => { if (lastScene) saveCamNow(lastScene); });
  on('scenes', sceneCheck);
  on('tokens', sceneCheck);
  for (const ev of ['draw', 'actor', 'actors', 'combat']) on(ev, redraw);
  on('modules', resize);
  on('users', redraw); // cores e nomes das miras
  fetch('/data/tokens.json').then((r) => r.json()).then((m) => { RETRO = m; redraw(); }).catch(() => {});
  on('say', (m) => { // o Mestre mandou o personagem falar
    const sc = viewScene();
    const tk = sc && Object.values(sc.tokens).find((t) => t.actor === m.actor);
    bubble(tk ? tk.id : null, m.text, modOn('npc-voice'));
    redraw();
  });
  on('fx', (m) => {
    if (m.kind !== 'lockon' || m.scene !== viewScene()?.id) return;
    if (!lwfxLock(m.from, m.to) && !lancerLock(m.from, m.to)) lockOnFx(m.from, m.to);
    redraw();
  });
  on('chat', (m) => {
    const k = m.meta?.atk;
    const sc = viewScene();
    if (!k?.to || !sc || k.scene !== sc.id) return;
    const hit = m.roll.total >= k.def, crit = hit && (k.so ? m.roll.total - k.def >= 4 : m.roll.total >= 20);
    if (!fxOn('weapon-fx')) return;
    const fa = S.world.actors[sc.tokens[k.from]?.actor];
    // LANCER com os pacotes JB2A/PSFX: cada arma com o seu vídeo e som; aqui fica só o texto de acerto e o tremor
    const imp = k.w || k.tech ? lancerPack(k.tech ? { tech: 1 } : k.w, { from: k.from, to: k.to, hit, crit }) : 0;
    attackFx({ from: k.from, to: k.to, kind: k.fx || (k.tech ? 'tech' : 'kinetic'), hit, crit, npc: fa?.kind === 'npc', ghost: imp });
    if (fa?.kind === 'npc' && modOn('npc-voice')) {
      const ctxKey = crit ? 'crit' : hit ? 'hit' : 'miss';
      const own = pickLine(fa, ctxKey, m.id);
      const q = quip(m.id, ctxKey, fa.data?.role);
      if (own) sayLine(k.from, fa, own);
      else if (q.say) bubble(k.from, q.line, true);
    }
    redraw();
  });
  // números de dano/cura e explosão ao ser destruído
  const vit = new Map();
  const snap = (a) => ({ hp: +a.data?.hp?.cur || 0, dead: isCPRKind(a.kind) ? !!a.data?.dead : a.data?.structure ? +a.data.structure.cur <= 0 : +a.data?.hp?.cur <= 0 });
  const snapAll = () => { vit.clear(); for (const a of Object.values(S.world.actors)) vit.set(a.id, snap(a)); };
  on('reset', snapAll);
  on('actors', () => { for (const a of Object.values(S.world.actors)) if (!vit.has(a.id)) vit.set(a.id, snap(a)); });
  on('actor', (id, path) => {
    const a = S.world.actors[id];
    if (!a || !/^data(\.hp|\.structure|$)/.test(path)) return;
    const was = vit.get(id), now = snap(a);
    vit.set(id, now);
    const sc = viewScene();
    if (!was || !sc || !fxOn('weapon-fx')) return;
    for (const t of Object.values(sc.tokens)) {
      if (t.actor !== id) continue;
      if (now.dead && !was.dead && (S.world.system === 'dnd' || S.world.system === 'dragonage')) floatText(t.id, a.kind === 'dchar' || a.kind === 'achar' ? 'CAIU' : 'DERROTADO', '#ff4a36', true);
      else if (now.dead && !was.dead) {
        if (!lancerBoom(t.id)) { boomFx(t.id, 1.5); sfx('boom'); }
        floatText(t.id, 'DESTRUÍDO', '#ff4a36', true);
        if (a.kind === 'npc' && modOn('npc-voice')) {
          const own = pickLine(a, 'death', id + path);
          if (own) sayLine(t.id, a, own); else bubble(t.id, quip(id + path, 'death').line, true);
        }
      } else if (now.hp !== was.hp && path.startsWith('data.hp')) {
        if (now.hp < was.hp && a.kind === 'npc' && modOn('npc-voice')) { const own = pickLine(a, 'hurt', id + now.hp); if (own) sayLine(t.id, a, own); }
        floatText(t.id, (now.hp > was.hp ? '+' : '−') + Math.abs(now.hp - was.hp), now.hp > was.hp ? '#5fd67a' : '#ff6a5a');
      }
    }
    redraw();
  });
  on('ping', (p) => {
    pings.push({ ...p, t0: performance.now() });
    // o Mestre chamou a atenção da mesa (Shift + sinalizar): a câmera vai até o ponto
    const sc = viewScene();
    if (p.pull && sc && p.scene === sc.id && p.x < sc.w && p.y < sc.h) {
      const [px, py] = wpt(sc, p.x + 0.5, p.y + 0.5, sc.cells[p.y * sc.w + p.x]?.[0] || 0);
      V.cam.x = -px * V.cam.z;
      V.cam.y = -py * V.cam.z;
      camChanged();
    }
    redraw();
  });
  requestAnimationFrame(loop);
}

export { CONDS };

/** Diagnóstico: tempo (ms) de um quadro completo e de um quadro só da camada de cima. */
export function renderCost() {
  const t0 = performance.now();
  mapDirty = true;
  render();
  const t1 = performance.now();
  render();
  return [+(t1 - t0).toFixed(1), +(performance.now() - t1).toFixed(1)];
}

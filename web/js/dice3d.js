// Dados animados (2.0): cada rolagem que chega pelo chat é jogada na mesa — os dados quicam,
// giram, mostram faces ao acaso e param no resultado. Cor do jogador; máximo dourado, 1 vermelho.
import { on } from './net.js';

export const diceOn = () => { try { return localStorage.getItem('lvtt.fx2.dice') !== '0'; } catch { return true; } };
let cv = null, ctx = null, dice = [], raf = 0, last = 0;

function canvas() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.id = 'dicefx';
  document.body.append(cv);
  ctx = cv.getContext('2d');
}
function fit() {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [w, h];
}
const shade = (hex, f) => {
  const n = parseInt((/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#4aa3ff').slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
};
/** Polígono da face por tipo de dado (raio 1). */
function shape(s) {
  const P = (n, off = -Math.PI / 2, k = 1) => Array.from({ length: n }, (_, i) => [Math.cos(off + (i * 2 * Math.PI) / n) * k, Math.sin(off + (i * 2 * Math.PI) / n) * k]);
  if (s === 4) return P(3, -Math.PI / 2, 1.15);
  if (s === 6) return P(4, Math.PI / 4, 1.1);
  if (s === 8) return P(4, -Math.PI / 2, 1.15);
  if (s === 10 || s === 100) return [[0, -1.15], [0.95, -0.15], [0, 1.05], [-0.95, -0.15]];
  if (s === 12) return P(5, -Math.PI / 2, 1.05);
  return P(6, -Math.PI / 2, 1.08); // d20 e outros
}

function throwDice(m) {
  const list = (m.roll?.dice || []).filter((d) => d && d.s > 1).slice(0, 14);
  if (!list.length) return;
  canvas();
  const [w, h] = fit();
  const n = list.length;
  list.forEach((d, i) => {
    const size = n > 8 ? 22 : 28;
    dice.push({
      s: d.s, v: d.v, drop: !!d.drop, col: document.body.classList.contains('sys-da') && i === 2 && d.s === 6 ? '#b3201a' : m.color || '#4aa3ff', // Dragon Age: o Dado do Dragão é vermelho
      x: w * 0.92 + Math.random() * 40, y: h * (0.55 + Math.random() * 0.3) - i * 6,
      vx: -(700 + Math.random() * 500), vy: -(200 + Math.random() * 400),
      a: Math.random() * 6, va: (Math.random() - 0.5) * 22, size, face: 1 + Math.floor(Math.random() * d.s),
      t0: performance.now() + i * 70, stop: 0, flip: 0,
    });
  });
  if (dice.length > 40) dice.splice(0, dice.length - 40);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}

function drawDie(d, now) {
  const r = d.size, settled = d.stop > 0;
  const age = settled ? (now - d.stop) / 1000 : 0;
  const alpha = settled ? Math.max(0, Math.min(1, 1 - (age - 2.2) / 0.6)) : 1;
  if (alpha <= 0) return false;
  const max = d.v === d.s && !d.drop, one = d.v === 1 && !d.drop && d.s >= 10;
  ctx.save();
  ctx.globalAlpha = alpha * (d.drop && settled ? 0.45 : 1);
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(d.x + 4, d.y + r * 0.95, r * 0.95, r * 0.32, 0, 0, 7); ctx.fill();
  ctx.translate(d.x, d.y);
  const squash = settled ? 1 : 0.82 + 0.18 * Math.abs(Math.cos(d.a * 1.7)); // "rolando": a face achata e volta
  ctx.rotate(d.a);
  ctx.scale(1, squash);
  const pts = shape(d.s).map(([x, y]) => [x * r, y * r]);
  const g = ctx.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, shade(d.col, 1.35)); g.addColorStop(0.55, shade(d.col, 0.95)); g.addColorStop(1, shade(d.col, 0.55));
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = shade(d.col, 0.4); ctx.stroke();
  // facetas (dá volume)
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1;
  if (d.s === 20 || d.s > 12) { ctx.beginPath(); for (let i = 0; i < 3; i++) { const p = pts[i * 2]; i ? ctx.lineTo(p[0] * 0.55, p[1] * 0.55) : ctx.moveTo(p[0] * 0.55, p[1] * 0.55); } ctx.closePath(); ctx.stroke(); pts.forEach((p, i) => { if (i % 2 === 0) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] * 0.55, p[1] * 0.55); ctx.stroke(); } }); }
  else if (d.s === 8 || d.s === 10 || d.s === 100) { ctx.beginPath(); ctx.moveTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[3][0], pts[3][1]); ctx.stroke(); }
  else if (d.s === 12) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * 0.6, y * 0.6) : ctx.moveTo(x * 0.6, y * 0.6))); ctx.closePath(); ctx.stroke(); }
  // brilho
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.35, r * 0.18, -0.6, 0, 7); ctx.fill();
  // número (de pé quando parou)
  if (settled) { ctx.scale(1, 1 / squash); ctx.rotate(-d.a * Math.min(1, age * 6)); }
  const val = settled ? d.v : d.face;
  const txt = d.s === 100 ? String(val).padStart(2, '0') : String(val);
  ctx.font = `800 ${r * (txt.length > 2 ? 0.62 : txt.length > 1 ? 0.8 : 0.95)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.strokeText(txt, 0, d.s === 4 ? r * 0.2 : 1);
  ctx.fillStyle = settled && max ? '#ffe27a' : settled && one ? '#ff6a6a' : '#fff';
  ctx.fillText(txt, 0, d.s === 4 ? r * 0.2 : 1);
  ctx.restore();
  if (settled && (max || one) && age < 1.2) { // anel de destaque
    ctx.save(); ctx.globalAlpha = (1 - age / 1.2) * alpha;
    ctx.strokeStyle = max ? '#ffd23a' : '#ff4a4a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(d.x, d.y, r * (1.2 + age * 1.3), 0, 7); ctx.stroke(); ctx.restore();
  }
  return true;
}

function tick(now) {
  const [w, h] = fit();
  ctx.clearRect(0, 0, w, h);
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;
  const floor = h * 0.78, wallL = w * 0.28;
  dice = dice.filter((d) => {
    if (now < d.t0) return true;
    if (!d.stop) {
      d.vy += 1500 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt;
      if (d.y > floor) { d.y = floor; d.vy *= -0.45; d.vx *= 0.78; d.va *= 0.7; d.face = 1 + Math.floor(Math.random() * d.s); }
      if (d.x < wallL) { d.x = wallL; d.vx = Math.abs(d.vx) * 0.5; }
      if (d.x > w - 20) { d.x = w - 20; d.vx = -Math.abs(d.vx) * 0.5; }
      if ((d.flip += dt) > 0.07) { d.flip = 0; d.face = 1 + Math.floor(Math.random() * d.s); }
      if (Math.abs(d.vx) < 25 && Math.abs(d.vy) < 90 && d.y >= floor - 1) d.stop = now;
    }
    return drawDie(d, now);
  });
  // dados não se atravessam: empurra os que pararam um pouco para o lado
  for (let i = 0; i < dice.length; i++) for (let j = i + 1; j < dice.length; j++) {
    const a = dice[i], b = dice[j], dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy), m = a.size + b.size;
    if (dd > 0.1 && dd < m * 0.95) { const p = (m * 0.95 - dd) / 2, ux = dx / dd, uy = dy / dd; a.x -= ux * p; b.x += ux * p; if (!a.stop) a.y -= uy * p * 0.3; if (!b.stop) b.y += uy * p * 0.3; }
  }
  if (dice.length) raf = requestAnimationFrame(tick);
  else { raf = 0; ctx.clearRect(0, 0, w, h); }
}

export function initDice3d() {
  on('chat', (m) => { if (m?.kind === 'roll' && diceOn() && !document.hidden) throwDice(m); });
}

// Cyberpunk RED — efeitos de combate. Com os pacotes JB2A + PSFX instalados (e o módulo ligado), cada efeito
// usa as animações e os sons deles (cpr-jb2a.js); sem eles, as animações neon desenhadas pelo programa:
// tiros com clarão e traçante, rajadas, chumbo, sniper, lâminas, socos, granadas/foguetes com
// explosão, glitch de netrunning, lesão crítica, flatline, cura e esquiva. Camada de alta resolução.
import { sfx, floatText, shake, boomFx } from './fx.js';
import { on, send, viewScene, viewSceneId } from './net.js';
import { cprPack } from './cpr-jb2a.js';

const list = [];
const rnd = (seed) => { let s = seed | 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)), ((s >>> 0) % 10000) / 10000); };
const NEON = '#19f0ff', RED = '#ff2a3a', YEL = '#ffd23a', MAG = '#ff3df0', GRN = '#3dffa2';
const DUR = { shot: 650, heavyshot: 750, auto: 1100, shotgun: 800, sniper: 1100, arrow: 800, blade: 600, fist: 520, grenade: 1500, rocket: 1400, net: 1300, crit: 1400, flatline: 2600, heal: 1300, dodge: 700, suppress: 1500, miss: 600 };

/** Dispara uma animação. kind: uma das chaves de DUR. from/to: ids de token (from pode faltar). */
export function cprFx(kind, { from = null, to = null, hit = true, crit = false, text = '', wname = '' } = {}) {
  if (!DUR[kind]) kind = 'shot';
  // com os pacotes: o vídeo e o som vêm deles; aqui fica só o texto (ACERTOU/ERROU/CRÍTICO…) e o tremor
  const vid = cprPack(kind, { from, to, hit, wname });
  list.push({ kind, from, to, hit, crit, text, vid, t0: performance.now(), seed: (Math.random() * 1e9) | 0, done: false });
  if (vid) return;
  // som (reaproveita o sintetizador do programa)
  const S = { shot: 'kinetic', heavyshot: 'kinetic', auto: 'kinetic', shotgun: 'cannon', sniper: 'laser', arrow: 'melee', blade: 'melee', fist: 'melee', grenade: 'missile', rocket: 'missile', net: 'tech', suppress: 'kinetic' }[kind];
  if (S) sfx(S, hit);
  if (kind === 'auto' || kind === 'suppress') setTimeout(() => sfx('kinetic', hit), 260);
  if (kind === 'flatline' || kind === 'crit') sfx('boom');
}

const mid = (p) => [p.X, (p.Y + p.top) / 2];
function glow(ctx, c, b) { ctx.shadowColor = c; ctx.shadowBlur = b; }
function line(ctx, x0, y0, x1, y1, c, w, a = 1) { ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
function flash(ctx, x, y, r, c, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, c); g.addColorStop(1, c + '00'); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
function sparks(ctx, x, y, p, r, n, c, spread = 30) {
  for (let i = 0; i < n; i++) {
    const ang = r() * 6.283, d = (8 + r() * spread) * p, len = 3 + r() * 6;
    ctx.globalAlpha = Math.max(0, 1 - p); ctx.strokeStyle = i % 3 ? c : '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * d, y + Math.sin(ang) * d); ctx.lineTo(x + Math.cos(ang) * (d + len), y + Math.sin(ang) * (d + len)); ctx.stroke();
  }
}
function impactText(f) {
  if (f.done) return;
  f.done = true;
  if (!f.to) return;
  if (f.hit) { shake(f.to, f.crit ? 420 : 260); floatText(f.to, f.crit ? 'CRÍTICO!' : 'ACERTOU', f.crit ? YEL : '#ffffff', f.crit); }
  else floatText(f.to, 'ERROU', '#8f8790');
}

/** Tiro: clarão no cano + traçante + faíscas no alvo. */
function tracer(ctx, ax, ay, bx, by, t, D, c, w, r, f, delay = 0) {
  const tt = t - delay;
  if (tt < 0) return;
  const p = Math.min(1, tt / (D * 0.35));
  if (tt < 90) flash(ctx, ax, ay, 18, YEL, 1 - tt / 90);
  const hx = ax + (bx - ax) * p, hy = ay + (by - ay) * p, tail = 0.18;
  const tx = ax + (bx - ax) * Math.max(0, p - tail), ty = ay + (by - ay) * Math.max(0, p - tail);
  glow(ctx, c, 12); line(ctx, tx, ty, hx, hy, c, w, 0.95); line(ctx, tx, ty, hx, hy, '#fff', Math.max(1, w / 3), 0.9); ctx.shadowBlur = 0;
  if (p >= 1) {
    const q = Math.min(1, (tt - D * 0.35) / 380);
    sparks(ctx, bx, by, q, r, f.hit ? 12 : 5, f.hit ? RED : '#bbb');
    if (f.hit) flash(ctx, bx, by, 16, RED, 0.7 * (1 - q));
  }
}

function explosion(ctx, x, y, p, r, R = 70) {
  if (p < 0 || p > 1) return;
  flash(ctx, x, y, R * (0.4 + p), '#ff7a2a', 1 - p);
  ctx.globalAlpha = 1 - p; ctx.strokeStyle = YEL; ctx.lineWidth = 3; glow(ctx, '#ff7a2a', 20);
  ctx.beginPath(); ctx.arc(x, y, R * 1.2 * p, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
  for (let i = 0; i < 18; i++) {
    const ang = r() * 6.283, d = R * 1.4 * p * (0.4 + r() * 0.6);
    ctx.globalAlpha = Math.max(0, 1 - p * 1.1); ctx.fillStyle = i % 2 ? '#ffb347' : '#3a3438';
    ctx.fillRect(x + Math.cos(ang) * d - 2, y + Math.sin(ang) * d - 2, 4, 4);
  }
}

function glitch(ctx, x, y, p, r, c1 = NEON, c2 = MAG) {
  for (let i = 0; i < 9; i++) {
    const w = 10 + r() * 46, h = 2 + r() * 7, ox = (r() - 0.5) * 70, oy = (r() - 0.5) * 70;
    ctx.globalAlpha = (1 - p) * (0.4 + r() * 0.6); ctx.fillStyle = i % 2 ? c1 : c2;
    ctx.fillRect(x + ox - w / 2 + Math.sin(p * 40 + i) * 6, y + oy, w, h);
  }
  ctx.font = '700 10px Consolas, monospace'; ctx.textAlign = 'center';
  for (let i = 0; i < 6; i++) { ctx.globalAlpha = (1 - p) * 0.9; ctx.fillStyle = c1; ctx.fillText(r() > 0.5 ? '1' : '0', x + (r() - 0.5) * 60, y - 30 + ((p * 120 + i * 17) % 70)); }
}

/** Efeito para todos na mesa (quando só quem rolou sabe que ele aconteceu: cura, lesão, flatline…). */
export function cprFxAll(kind, o = {}) {
  if (o.to) send('fx', { scene: viewSceneId(), from: o.from || null, to: o.to, kind: `cpr:${kind}`, hit: o.hit !== false, crit: !!o.crit, text: o.text || '' });
}
on('fx', (m) => {
  if (!String(m.kind || '').startsWith('cpr:') || m.scene !== viewScene()?.id) return;
  cprFx(m.kind.slice(4), { from: m.from, to: m.to, hit: m.hit !== false, crit: !!m.crit, text: m.text || '' });
});
// instante (ms) do impacto em cada vídeo, para o texto de acerto/erro
const IMP = { shot: 420, heavyshot: 450, auto: 650, suppress: 700, shotgun: 420, sniper: 650, arrow: 650, blade: 380, fist: 350, grenade: 1550, rocket: 1500, net: 350 };
function vidText(f, t) {
  if (f.done) return;
  if (IMP[f.kind] != null) { if (t >= IMP[f.kind]) impactText(f); return; }
  f.done = true;
  if (!f.to) return;
  if (f.kind === 'crit') { floatText(f.to, f.text || 'LESÃO CRÍTICA', RED, true); shake(f.to, 500); }
  else if (f.kind === 'flatline') floatText(f.to, 'FLATLINE', RED, true);
  else if (f.kind === 'dodge') floatText(f.to, 'ESQUIVOU', NEON, true);
  else if (f.kind === 'miss') floatText(f.to, 'ERROU', '#8f8790');
}

/** Desenha e avança as animações. Devolve true enquanto houver algo animando. */
export function drawCprFx(ctx, pos, now) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i], D = DUR[f.kind], t = now - f.t0;
    const B = pos.get(f.to), A = pos.get(f.from);
    if (t > D || (!B && f.to)) { if (!f.done && ['shot', 'heavyshot', 'auto', 'shotgun', 'sniper', 'arrow', 'blade', 'fist', 'grenade', 'rocket', 'net'].includes(f.kind)) impactText(f); list.splice(i, 1); continue; }
    if (f.vid) { vidText(f, t); continue; }
    const r = rnd(f.seed);
    const [bx0, by0] = B ? mid(B) : [0, 0];
    const [ax, ay] = A ? mid(A) : [bx0 - 90, by0 - 70];
    const bx = bx0 + (f.hit ? 0 : 26), by = by0 - (f.hit ? 0 : 20);
    switch (f.kind) {
      case 'shot': tracer(ctx, ax, ay, bx, by, t, D, YEL, 2.5, r, f); if (t > D * 0.35) impactText(f); break;
      case 'heavyshot': tracer(ctx, ax, ay, bx, by, t, D, '#ffb347', 4, r, f); if (t > D * 0.35) impactText(f); break;
      case 'auto': case 'suppress': {
        const n = f.kind === 'suppress' ? 10 : 6;
        for (let k = 0; k < n; k++) {
          const jx = (r() - 0.5) * (f.kind === 'suppress' ? 90 : 26), jy = (r() - 0.5) * (f.kind === 'suppress' ? 60 : 20);
          tracer(ctx, ax, ay, bx + jx, by + jy, t, D * 0.55, YEL, 2, r, f, k * 70);
        }
        if (t > D * 0.6) impactText(f);
        break;
      }
      case 'shotgun': {
        if (t < 110) flash(ctx, ax, ay, 28, '#ff9a3c', 1 - t / 110);
        const p = Math.min(1, t / (D * 0.3));
        for (let k = 0; k < 9; k++) {
          const ang = Math.atan2(by - ay, bx - ax) + (r() - 0.5) * 0.35, L = Math.hypot(bx - ax, by - ay) * (0.85 + r() * 0.3) * p;
          ctx.globalAlpha = 1 - p * 0.4; ctx.fillStyle = k % 2 ? YEL : '#fff';
          ctx.fillRect(ax + Math.cos(ang) * L - 1.5, ay + Math.sin(ang) * L - 1.5, 3, 3);
        }
        if (p >= 1) { const q = (t - D * 0.3) / (D * 0.7); sparks(ctx, bx, by, q, r, 16, f.hit ? RED : '#bbb', 40); impactText(f); }
        break;
      }
      case 'sniper': {
        const p = Math.min(1, t / 120);
        if (t < 140) flash(ctx, ax, ay, 22, '#fff', 1 - t / 140);
        glow(ctx, RED, 16); line(ctx, ax, ay, ax + (bx - ax) * p, ay + (by - ay) * p, RED, 2, Math.max(0, 1 - t / D)); ctx.shadowBlur = 0;
        line(ctx, ax, ay, ax + (bx - ax) * p, ay + (by - ay) * p, '#fff', 0.8, Math.max(0, 1 - t / D));
        if (p >= 1) { sparks(ctx, bx, by, (t - 120) / 500, r, 14, RED); impactText(f); }
        // retícula sobre o alvo
        ctx.globalAlpha = Math.max(0, 1 - t / D); ctx.strokeStyle = RED; ctx.lineWidth = 1.5;
        const R = 22 - Math.min(10, t / 30);
        ctx.beginPath(); ctx.arc(bx0, by0, R, 0, 7); ctx.moveTo(bx0 - R - 6, by0); ctx.lineTo(bx0 + R + 6, by0); ctx.moveTo(bx0, by0 - R - 6); ctx.lineTo(bx0, by0 + R + 6); ctx.stroke();
        break;
      }
      case 'arrow': {
        const p = Math.min(1, t / (D * 0.5)), hx = ax + (bx - ax) * p, hy = ay + (by - ay) * p - Math.sin(p * Math.PI) * 18;
        const ang = Math.atan2(by - ay, bx - ax);
        line(ctx, hx - Math.cos(ang) * 16, hy - Math.sin(ang) * 16, hx, hy, '#e8e0d0', 2);
        if (p >= 1) { sparks(ctx, bx, by, (t - D * 0.5) / 300, r, 6, f.hit ? RED : '#bbb'); impactText(f); }
        break;
      }
      case 'blade': {
        const p = Math.min(1, t / (D * 0.45)), ang0 = -2.4 + (r() - 0.5);
        glow(ctx, NEON, 14); ctx.globalAlpha = 1 - Math.max(0, (t - D * 0.45) / (D * 0.55)); ctx.strokeStyle = NEON; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(bx0, by0, 26, ang0, ang0 + 2.6 * p); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx0, by0, 26, ang0, ang0 + 2.6 * p); ctx.stroke(); ctx.shadowBlur = 0;
        if (p >= 1) { if (f.hit) sparks(ctx, bx0, by0, (t - D * 0.45) / 300, r, 10, RED); impactText(f); }
        break;
      }
      case 'fist': {
        const p = t / D;
        for (let k = 0; k < 3; k++) { const q = p - k * 0.12; if (q < 0) continue; ctx.globalAlpha = Math.max(0, 1 - q) ; ctx.strokeStyle = k ? NEON : '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by, 6 + q * 34, 0, 7); ctx.stroke(); }
        if (p > 0.2) impactText(f);
        break;
      }
      case 'grenade': case 'rocket': {
        const fly = f.kind === 'rocket' ? 0.4 : 0.55, p = Math.min(1, t / (D * fly));
        const hx = ax + (bx - ax) * p, hy = ay + (by - ay) * p - (f.kind === 'grenade' ? Math.sin(p * Math.PI) * 60 : 0);
        if (p < 1) {
          ctx.globalAlpha = 1; ctx.fillStyle = f.kind === 'rocket' ? '#ddd' : '#6c7a4a'; ctx.beginPath(); ctx.arc(hx, hy, 4, 0, 7); ctx.fill();
          if (f.kind === 'rocket') { for (let k = 1; k < 8; k++) { const u = Math.max(0, p - k * 0.025); ctx.globalAlpha = 0.5 - k * 0.05; ctx.fillStyle = k < 3 ? '#ffb347' : '#777'; ctx.beginPath(); ctx.arc(ax + (bx - ax) * u, ay + (by - ay) * u, 3 + k, 0, 7); ctx.fill(); } }
        } else { explosion(ctx, bx, by, (t - D * fly) / (D * (1 - fly)), r, f.kind === 'rocket' ? 90 : 75); if (!f.done) { impactText(f); if (f.to) boomFx(f.to, 0.8); } }
        break;
      }
      case 'net': {
        const p = t / D;
        // fluxo de dados do netrunner ao alvo, depois glitch no alvo
        if (A) { const q = Math.min(1, p * 2.2); glow(ctx, NEON, 10); ctx.setLineDash([4, 6]); ctx.lineDashOffset = -t / 12; line(ctx, ax, ay, ax + (bx0 - ax) * q, ay + (by0 - ay) * q, NEON, 2, 1 - p); ctx.setLineDash([]); ctx.shadowBlur = 0; }
        if (B) glitch(ctx, bx0, by0, p, r, f.hit ? NEON : '#555', f.hit ? MAG : '#333');
        if (p > 0.45) impactText(f);
        break;
      }
      case 'crit': {
        const p = t / D;
        flash(ctx, bx0, by0, 60, RED, 0.6 * (1 - p));
        ctx.globalAlpha = 1 - p; ctx.strokeStyle = RED; ctx.lineWidth = 3; glow(ctx, RED, 18);
        for (let k = 0; k < 4; k++) { const a0 = k * 1.57 + p * 2; ctx.beginPath(); ctx.arc(bx0, by0, 30 + p * 20, a0, a0 + 0.9); ctx.stroke(); }
        ctx.shadowBlur = 0;
        if (!f.done) { f.done = true; floatText(f.to, f.text || 'LESÃO CRÍTICA', RED, true); shake(f.to, 500); }
        break;
      }
      case 'flatline': {
        const p = t / D;
        // linha de ECG que vira reta
        ctx.globalAlpha = Math.min(1, (1 - p) * 2); ctx.strokeStyle = RED; ctx.lineWidth = 2; glow(ctx, RED, 12);
        ctx.beginPath();
        for (let k = 0; k <= 60; k++) { const x = bx0 - 60 + k * 2, beat = p < 0.4 && k % 20 > 8 && k % 20 < 12 ? (k % 2 ? -18 : 14) : 0; k ? ctx.lineTo(x, by0 - 50 + beat) : ctx.moveTo(x, by0 - 50 + beat); }
        ctx.stroke(); ctx.shadowBlur = 0;
        if (!f.done) { f.done = true; floatText(f.to, 'FLATLINE', RED, true); }
        break;
      }
      case 'heal': {
        const p = t / D;
        for (let k = 0; k < 8; k++) { ctx.globalAlpha = Math.max(0, 1 - p); ctx.fillStyle = GRN; const x = bx0 + (r() - 0.5) * 44, y = by0 + 20 - p * 60 - r() * 20; ctx.fillRect(x - 1, y - 5, 3, 11); ctx.fillRect(x - 5, y - 1, 11, 3); }
        break;
      }
      case 'dodge': {
        const p = t / D;
        for (let k = 1; k <= 3; k++) { ctx.globalAlpha = (1 - p) * (0.5 - k * 0.12); ctx.strokeStyle = NEON; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx0 - k * 10 * (1 - p), by0, 16, 0, 7); ctx.stroke(); }
        if (!f.done) { f.done = true; floatText(f.to, 'ESQUIVOU', NEON, true); }
        break;
      }
      case 'miss': if (!f.done) { f.done = true; floatText(f.to, 'ERROU', '#8f8790'); } break;
    }
  }
  ctx.restore();
  return list.length > 0;
}

// Efeitos visuais e sonoros em pixel art: animações de armas por tipo, explosões, efeitos de status
// nos tokens, números flutuantes e falas de NPC. Tudo procedural (sem arquivos de vídeo ou áudio).

import { modOn } from './modules.js';

export const OPT = { px: 2, sound: true, voice: true, vol: 0.5 };
try { Object.assign(OPT, JSON.parse(localStorage.getItem('lvtt.opt') || '{}')); } catch {}
export const saveOpt = () => localStorage.setItem('lvtt.opt', JSON.stringify(OPT));

const attacks = [];
const booms = [];
const floats = [];
const bubbles = [];
const shakes = new Map();

const rnd = (seed) => { let s = seed | 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)), ((s >>> 0) % 10000) / 10000); };
const lerp = (a, b, t) => a + (b - a) * t;
const sq = (ctx, x, y, s, c) => { ctx.fillStyle = c; ctx.fillRect(x - s / 2, y - s / 2, s, s); };

// ================================================================ som
let ac = null;
function audio() {
  if (!OPT.sound) return null;
  try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { return null; }
  return ac;
}
function tone(type, f0, f1, dur, vol = 0.2, delay = 0) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol * OPT.vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, vol = 0.2, delay = 0, f0 = 1200, f1 = 300, type = 'lowpass') {
  const a = audio(); if (!a) return;
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = a.currentTime + delay, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol * OPT.vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + dur + 0.02);
}
const boomSfx = (delay = 0, big = 1) => { noise(0.55 * big, 0.55, delay, 900, 60); tone('sine', 120, 32, 0.5 * big, 0.5, delay); };
export function sfx(kind, hit = true) {
  switch (kind) {
    case 'kinetic': for (let i = 0; i < 3; i++) { noise(0.07, 0.4, i * 0.09, 3200, 900); tone('square', 190, 70, 0.05, 0.12, i * 0.09); } if (hit) noise(0.08, 0.2, 0.32, 5000, 2000, 'highpass'); break;
    case 'laser': tone('sawtooth', 1500, 260, 0.38, 0.16); tone('sine', 2400, 900, 0.3, 0.1, 0.02); if (hit) noise(0.2, 0.2, 0.2, 2500, 400); break;
    case 'missile': noise(0.6, 0.22, 0, 500, 2200, 'bandpass'); if (hit) boomSfx(0.62); else noise(0.3, 0.12, 0.62, 800, 200); break;
    case 'cannon': boomSfx(0, 0.5); noise(0.12, 0.5, 0, 2500, 300); if (hit) boomSfx(0.25, 1.1); break;
    case 'melee': noise(0.16, 0.3, 0.05, 900, 6000, 'bandpass'); if (hit) { tone('triangle', 900, 180, 0.14, 0.2, 0.16); noise(0.12, 0.3, 0.16, 3000, 500); } break;
    case 'flame': noise(0.9, 0.3, 0, 1400, 500); break;
    case 'tech': for (let i = 0; i < 7; i++) tone('square', 300 + ((i * 577) % 1400), 200 + ((i * 331) % 900), 0.05, 0.08, i * 0.07); break;
    case 'swarm': tone('sawtooth', 240, 520, 0.7, 0.07); tone('sawtooth', 250, 500, 0.7, 0.07, 0.03); break;
    case 'boom': boomSfx(0, 1.3); break;
    case 'lockon': for (let i = 0; i < 3; i++) tone('square', 880 + i * 220, 880 + i * 220, 0.07, 0.12, i * 0.13); tone('square', 1760, 1760, 0.25, 0.12, 0.42); break;
  }
}

// ====================================================== vídeos do JB2A
// [arquivo, encaixe, instante do impacto em ms]
const VID = { kinetic: ['kinetic', 'ranged', 420], cannon: ['cannon', 'ranged', 330], laser: ['laser', 'ranged', 300], missile: ['missile', 'ranged', 950], tech: ['tech', 'ranged', 350], melee: ['melee', 'melee', 380], flame: ['flame', 'cone', 450] };
function mkVideo(name, loop = false) {
  const v = document.createElement('video');
  v.src = `/fx/${name}.webm`; v.muted = true; v.playsInline = true; v.loop = loop; v.preload = 'auto';
  v.play().catch(() => {});
  return v;
}
const loops = {};
const loopVid = (n) => (loops[n] ||= mkVideo(n, true));
const ready = (v) => !!v && !v.error && v.readyState >= 2;
const locks = [];

// ============================================================ gatilhos
const COLORS = { kinetic: '#ffe08a', laser: '#6fe8ff', missile: '#ffb347', cannon: '#ffd27a', melee: '#ffffff', flame: '#ff8a3c', tech: '#7fd3ff', swarm: '#b6ff7a' };
const DUR = { kinetic: 750, laser: 800, missile: 1250, cannon: 950, melee: 520, flame: 950, tech: 900, swarm: 950 };

export function attackFx({ from, to, kind = 'kinetic', hit = true, crit = false, npc = false, ghost = 0 }) {
  if (!DUR[kind]) kind = 'kinetic';
  if (ghost) { attacks.push({ from, to, kind, hit, crit, t0: performance.now(), ghost, done: false }); return; }
  const vd = modOn('jb2a') ? VID[kind] : null;
  attacks.push({
    from, to, kind, hit, crit, t0: performance.now(), seed: (Math.random() * 1e9) | 0, done: false,
    v: vd ? mkVideo(kind === 'laser' && npc ? 'laser_red' : vd[0]) : null, vt: vd?.[1], imp: vd?.[2],
  });
  sfx(kind, hit);
}
export function boomFx(tokenId, big = 1, at = null) {
  booms.push({ id: tokenId, at, big, t0: performance.now(), seed: (Math.random() * 1e9) | 0, v: modOn('jb2a') ? mkVideo('explosion') : null });
}
/** Ação Lock On: marcador travando no alvo. */
export function lockOnFx(from, to) {
  locks.push({ from, to, t0: performance.now(), v: modOn('jb2a') ? mkVideo('lockon') : null });
  sfx('lockon');
  floatText(to, 'LOCK ON', '#ff3b30', true);
}
function onImpact(f) {
  f.done = true;
  if (f.hit) { shake(f.to, f.crit ? 420 : 260); floatText(f.to, f.crit ? 'CRÍTICO!' : 'ACERTOU', f.crit ? '#ffd250' : '#ffffff', f.crit); }
  else floatText(f.to, 'ERROU', '#9aa3ad');
  if (f.hit && !f.ghost && (f.kind === 'missile' || f.kind === 'cannon')) { boomFx(f.to, f.kind === 'cannon' ? 1.15 : 0.9); if (f.v) boomSfx(0, 0.8); }
}
export function floatText(tokenId, text, color = '#fff', big = false) {
  floats.push({ id: tokenId, text, color, big, t0: performance.now(), off: floats.filter((f) => f.id === tokenId).length * 14 });
}
export function shake(tokenId, ms = 280) { shakes.set(tokenId, performance.now() + ms); }
export function shakeOf(tokenId, now, U) {
  const end = shakes.get(tokenId);
  if (!end) return 0;
  if (now > end) { shakes.delete(tokenId); return 0; }
  return (Math.floor(now / 40) % 2 ? 1 : -1) * 2 * U;
}

export function bubble(tokenId, text, speak = false) {
  bubbles.push({ id: tokenId, text, t0: performance.now(), dur: 2200 + text.length * 45 });
  if (speak && OPT.voice && OPT.sound && 'speechSynthesis' in window) {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR'; u.rate = 1.08; u.pitch = 0.65; u.volume = Math.min(1, OPT.vol * 1.4);
      const v = speechSynthesis.getVoices().find((x) => /^pt/i.test(x.lang));
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch {}
  }
}

/** Falas curtas de NPC (texto próprio), escolhidas de forma determinística pelo id da mensagem. */
const QUIPS = {
  attack: ['Alvo travado.', 'Abrindo fogo!', 'Você está na minha mira.', 'Contato hostil — engajando.', 'Fogo liberado.', 'Isso vai doer.', 'Derrubem o lancer!', 'Sem recuo. Avançar!'],
  hit: ['Impacto confirmado.', 'Na mosca.', 'Blindagem comprometida.', 'Acertei. Continuem pressionando.'],
  crit: ['Tiro perfeito!', 'Reator exposto — acabem com ele!', 'Direto no núcleo.'],
  miss: ['Droga, errei!', 'Alvo evasivo.', 'Recalculando solução de tiro.', 'Fique parado!'],
  striker: ['Chegando perto!', 'Vou te partir ao meio.'], artillery: ['Coordenadas recebidas.', 'Chuva de aço a caminho.'],
  controller: ['Seus sistemas são meus.', 'Você não vai a lugar nenhum.'], defender: ['Ninguém passa por mim.', 'Mantendo a linha.'],
  support: ['Dando cobertura.', 'Marcando o alvo para o esquadrão.'], biological: ['GRRAAAH!', '…'],
  death: ['Sistemas críticos… ejetando!', 'Mayday, mayday!', 'Reator instável—', 'Não… não agora!'],
};
export function quip(seedStr, ctxKey, role) {
  let h = 2166136261;
  for (const ch of String(seedStr)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h >>>= 0;
  const pool = ctxKey === 'death' ? QUIPS.death : [...(QUIPS[ctxKey] || []), ...QUIPS.attack.slice(0, 4), ...(QUIPS[role] || [])];
  return { say: ctxKey === 'death' || h % 100 < 65, line: pool[h % pool.length] };
}

// ============================================================ desenho
function explosion(ctx, x, y, age, U, big, seed) { // age 0..1
  const r = rnd(seed);
  if (age < 0.18) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, (6 + age * 90) * big, 0, 7); ctx.fill(); }
  ctx.strokeStyle = `rgba(255,220,150,${Math.max(0, 0.8 - age)})`; ctx.lineWidth = 2 * U;
  ctx.beginPath(); ctx.ellipse(x, y + 6, (10 + age * 70) * big, (5 + age * 35) * big, 0, 0, 7); ctx.stroke();
  for (let i = 0; i < 16 * big; i++) {
    const ang = r() * 6.283, sp = (18 + r() * 46) * big, life = 0.5 + r() * 0.5;
    if (age > life) continue;
    const k = age / life;
    sq(ctx, x + Math.cos(ang) * sp * k, y + Math.sin(ang) * sp * k * 0.7 - 10 * k + 22 * k * k, (5 - 3 * k) * U, k < 0.3 ? '#fff3b0' : k < 0.6 ? '#ff9a3c' : '#c8321e');
  }
  for (let i = 0; i < 7 * big; i++) {
    const ox = (r() - 0.5) * 40 * big, life = 0.6 + r() * 0.4, k = Math.min(1, age / life);
    if (age < 0.15) continue;
    ctx.globalAlpha = Math.max(0, 0.75 - k * 0.75);
    sq(ctx, x + ox, y - 6 - k * 46 * big, (4 + k * 6) * U, i % 2 ? '#3a3f48' : '#5a606b');
    ctx.globalAlpha = 1;
  }
}
function sparks(ctx, x, y, age, U, seed, col = '#fff3b0') {
  const r = rnd(seed);
  for (let i = 0; i < 7; i++) {
    const ang = r() * 6.283, sp = 10 + r() * 24;
    sq(ctx, x + Math.cos(ang) * sp * age, y + Math.sin(ang) * sp * age + 14 * age * age, (3 - 2 * age) * U, i % 2 ? col : '#ffffff');
  }
}

/** Camada do mundo (pixelada). Devolve true enquanto houver animação. */
export function drawWorldFx(ctx, pos, now, U) {
  const mid = (p) => [p.X, (p.Y + p.top) / 2];
  for (let i = attacks.length - 1; i >= 0; i--) {
    const f = attacks[i];
    const A = pos.get(f.from), B = pos.get(f.to);
    const t = Math.max(0, now - f.t0), D = DUR[f.kind];
    if (f.ghost) { if (!f.done && t >= f.ghost) onImpact(f); if (t > f.ghost + 60) attacks.splice(i, 1); continue; }
    if (t > D || !B) { attacks.splice(i, 1); continue; }
    const [bx0, by0] = mid(B);
    const [ax, ay] = A ? mid(A) : [bx0 - 80, by0 - 60];
    const bx = bx0 + (f.hit ? 0 : 30), by = by0 - (f.hit ? 0 : 24);
    const c = COLORS[f.kind], r = rnd(f.seed);
    if (f.v && f.v.error) f.v = null;
    if (f.v) { // animação do JB2A esticada entre atacante e alvo
      const dur = (Number.isFinite(f.v.duration) ? f.v.duration : 1.6) * 1000;
      if (f.v.ended || t > dur + 400) { if (!f.done) onImpact(f); attacks.splice(i, 1); continue; }
      if (ready(f.v)) {
        const ang = Math.atan2(by - ay, bx - ax), Dd = Math.hypot(bx - ax, by - ay);
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
        if (f.vt === 'ranged') { const sx = Dd / 1200, sy = Math.min(1.1, Math.max(0.42, sx)); ctx.drawImage(f.v, -200 * sx, -200 * sy, 1600 * sx, 400 * sy); }
        else if (f.vt === 'melee') { const sm = Math.max(0.24, Dd / 400); ctx.drawImage(f.v, -260 * sm, -300 * sm, 800 * sm, 600 * sm); }
        else { const L = Math.max(100, Dd * 1.3); ctx.drawImage(f.v, 0, -L / 2, L, L); }
        ctx.restore();
      }
      if (!f.done && t >= f.imp) onImpact(f);
      continue;
    }
    let impact = 0; // instante do impacto (ms)
    ctx.lineCap = 'butt';
    switch (f.kind) {
      case 'kinetic':
        impact = 360;
        for (let s = 0; s < 3; s++) {
          const ts = t - s * 90;
          if (ts < 0) continue;
          if (ts < 60) sq(ctx, ax + (bx - ax) * 0.08, ay + (by - ay) * 0.08, 7 * U, '#fff3b0');
          const p = ts / 180, q = Math.max(0, p - 0.25);
          if (p < 1.25) { ctx.strokeStyle = c; ctx.lineWidth = 2 * U; ctx.beginPath(); ctx.moveTo(lerp(ax, bx, Math.min(1, q)), lerp(ay, by, Math.min(1, q))); ctx.lineTo(lerp(ax, bx, Math.min(1, p)), lerp(ay, by, Math.min(1, p))); ctx.stroke(); }
          if (f.hit && ts > 180 && ts < 420) sparks(ctx, bx, by, (ts - 180) / 240, U, f.seed + s);
        }
        break;
      case 'laser': {
        impact = 120;
        if (t < 140) sq(ctx, ax, ay, (4 + t / 14) * U, '#ffffff');
        else {
          const k = Math.min(1, (t - 120) / 560), wob = Math.floor(now / 50) % 2;
          ctx.globalAlpha = 1 - k * k;
          ctx.strokeStyle = c; ctx.lineWidth = (7 - 4 * k + wob) * U; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = (3 - 2 * k) * U; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          ctx.globalAlpha = 1;
          if (f.hit) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(bx, by, (10 - 6 * k) * U * 0.9 + 4, 0, 7); ctx.fill(); sparks(ctx, bx, by, k, U, f.seed + Math.floor(t / 120), c); }
        }
        break;
      }
      case 'missile':
      case 'swarm': {
        const n = f.kind === 'swarm' ? 7 : 2 + (f.crit ? 1 : 0);
        impact = 700;
        for (let m = 0; m < n; m++) {
          const tm = t - m * (f.kind === 'swarm' ? 45 : 110), p = tm / 640;
          if (p < 0 || p > 1) continue;
          const lift = (f.kind === 'swarm' ? 30 : 70) + r() * 40, side = (r() - 0.5) * 60;
          const P = (u) => { const cxp = (ax + bx) / 2 + side, cyp = (ay + by) / 2 - lift; return [(1 - u) * (1 - u) * ax + 2 * (1 - u) * u * cxp + u * u * bx, (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * cyp + u * u * by]; };
          for (let s = 1; s <= 6; s++) { const u = p - s * 0.035; if (u < 0) break; const [sx, sy] = P(u); ctx.globalAlpha = 0.7 - s * 0.1; sq(ctx, sx, sy + s, (2 + s * 0.6) * U, f.kind === 'swarm' ? c : '#9aa3ad'); }
          ctx.globalAlpha = 1;
          const [mx, my] = P(p);
          sq(ctx, mx, my, 4 * U, f.kind === 'swarm' ? '#ffffff' : '#e8edf2'); sq(ctx, mx - 2 * U, my + U, 3 * U, f.kind === 'swarm' ? c : '#ff9a3c');
        }
        if (t > impact && f.kind === 'swarm' && f.hit) sparks(ctx, bx, by, (t - impact) / 250, U, f.seed, c);
        break;
      }
      case 'cannon': {
        impact = 260;
        if (t < 110) { ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(ax + (bx - ax) * 0.1, ay + (by - ay) * 0.1, (12 - t / 12) * U, 0, 7); ctx.fill(); }
        const p = (t - 60) / 200;
        if (p > 0 && p < 1) { sq(ctx, lerp(ax, bx, p), lerp(ay, by, p), 5 * U, '#ffffff'); sq(ctx, lerp(ax, bx, p - 0.06), lerp(ay, by, p - 0.06), 4 * U, c); }
        break;
      }
      case 'melee': {
        impact = 160;
        const k = Math.min(1, t / 300), dir = Math.atan2(by - ay, bx - ax), a0 = dir - 1.3, a1 = a0 + 2.6 * k;
        ctx.globalAlpha = 1 - Math.max(0, (t - 300) / 220);
        for (const [rad, lw, col] of [[26, 7, c], [24, 3, '#9fe8ff']]) { ctx.strokeStyle = col; ctx.lineWidth = lw * U * 0.8; ctx.beginPath(); ctx.arc(bx0 - Math.cos(dir) * 14, by0 - Math.sin(dir) * 14, rad, a0 + Math.max(0, k - 0.5) * 2.6, a1); ctx.stroke(); }
        ctx.globalAlpha = 1;
        if (f.hit && t > 160 && t < 420) sparks(ctx, bx0, by0, (t - 160) / 260, U, f.seed);
        break;
      }
      case 'flame': {
        impact = 250;
        for (let p = 0; p < 34; p++) {
          const born = r() * 650, life = 260 + r() * 160, tp = t - born;
          if (tp < 0 || tp > life) { r(); continue; }
          const k = tp / life, spread = (r() - 0.5) * 34 * k;
          const nx = -(by - ay), ny = bx - ax, nl = Math.hypot(nx, ny) || 1;
          sq(ctx, lerp(ax, bx, k) + (nx / nl) * spread, lerp(ay, by, k) + (ny / nl) * spread - 8 * k, (3 + 6 * k) * U, k < 0.3 ? '#fff3b0' : k < 0.65 ? '#ff9a3c' : '#c8321e');
        }
        break;
      }
      case 'tech': {
        impact = 200;
        const rr = rnd(f.seed + Math.floor(now / 60));
        ctx.strokeStyle = Math.floor(now / 60) % 2 ? c : '#ffffff'; ctx.lineWidth = 2 * U; ctx.beginPath(); ctx.moveTo(ax, ay);
        for (let s = 1; s < 7; s++) ctx.lineTo(lerp(ax, bx, s / 7) + (rr() - 0.5) * 22, lerp(ay, by, s / 7) + (rr() - 0.5) * 22);
        ctx.lineTo(bx, by); ctx.stroke();
        if (f.hit) for (let s = 0; s < 9; s++) sq(ctx, bx + (rr() - 0.5) * 46, by + (rr() - 0.5) * 46, (2 + rr() * 4) * U, s % 3 ? c : '#ffffff');
        break;
      }
    }
    if (!f.done && t >= impact) onImpact(f);
  }
  for (let i = booms.length - 1; i >= 0; i--) {
    const b = booms[i], age = Math.max(0, (now - b.t0) / (700 * Math.max(1, b.big)));
    const p = b.at || (pos.get(b.id) && { x: pos.get(b.id).X, y: (pos.get(b.id).Y + pos.get(b.id).top) / 2 + 6 });
    if (b.v && b.v.error) b.v = null;
    if (b.v) {
      if (!p || b.v.ended || now - b.t0 > 3000) { booms.splice(i, 1); continue; }
      const sz = 150 * b.big;
      if (ready(b.v)) ctx.drawImage(b.v, p.x - sz / 2, p.y - sz / 2 - 8, sz, sz);
      continue;
    }
    if (age >= 1 || !p) { booms.splice(i, 1); continue; }
    explosion(ctx, p.x, p.y, age, U, b.big, b.seed);
  }
  for (let i = locks.length - 1; i >= 0; i--) {
    const l = locks[i], t = Math.max(0, now - l.t0), B = pos.get(l.to), A = pos.get(l.from);
    if (l.v && l.v.error) l.v = null;
    const dur = l.v && Number.isFinite(l.v.duration) ? l.v.duration * 1000 : 1500;
    if (!B || t > dur + 200 || (l.v && l.v.ended)) { locks.splice(i, 1); continue; }
    const bx = B.X, by = (B.Y + B.top) / 2, k = Math.min(1, t / 900);
    if (A && t < 700) { // feixe de varredura do atacante ao alvo
      ctx.strokeStyle = 'rgba(255,59,48,' + (0.8 - t / 900) + ')'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(A.X, (A.Y + A.top) / 2); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    }
    if (ready(l.v)) { const sz = Math.max(110, (B.Y - B.top) * 2.4); ctx.drawImage(l.v, bx - sz / 2, by - sz / 2, sz, sz); }
    else { // marcador desenhado: anéis fechando sobre o alvo
      ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 2.5;
      for (const m of [1, 1.6]) { const rr = (70 - 46 * k) * m; ctx.beginPath(); ctx.arc(bx, by, rr, now / 300 * m, now / 300 * m + 4.4); ctx.stroke(); }
      ctx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(bx + dx * 10, by + dy * 10); ctx.lineTo(bx + dx * (34 - 14 * k), by + dy * (34 - 14 * k)); } ctx.stroke();
    }
  }
  return attacks.length > 0 || booms.length > 0 || shakes.size > 0 || locks.length > 0;
}

/** Efeitos de status animados sobre um token (camada do mundo). */
export function statusFx(ctx, g, fl, now, U, seed) {
  const { X, Y, top, a } = g, hgt = Y - top;
  let any = false;
  const tick = Math.floor(now / 90);
  if (modOn('jb2a')) { // versões em vídeo (JB2A); enquanto carregam, vale o desenho do programa
    const cyv = Y - hgt / 2;
    const use = (flag, name, x, y, wv, hv) => {
      if (!fl[flag]) return;
      const v = loopVid(name);
      if (!ready(v)) return;
      ctx.drawImage(v, x - wv / 2, y, wv, hv);
      fl = { ...fl, [flag]: false };
      any = true;
    };
    use('burn', 'st_burn', X, Y - a * 3.2 + 8, a * 2.2, a * 3.3);
    use('jam', 'st_jam', X, cyv - hgt * 0.8, hgt * 1.6, hgt * 1.6);
    use('shield', 'st_shield', X, cyv - hgt * 0.9, hgt * 1.8, hgt * 1.8);
    use('stun', 'st_stun', X, top - 26, 44, 44);
  }
  if (fl.dz) { // Danger Zone: brasas subindo
    any = true;
    const r = rnd(seed + 11);
    for (let i = 0; i < 5; i++) { const ph = (now / 1400 + r()) % 1, ox = (r() - 0.5) * a * 1.6; ctx.globalAlpha = 1 - ph; sq(ctx, X + ox, Y - ph * hgt * 0.9, 2 * U, i % 2 ? '#ff9a3c' : '#ffd27a'); }
    ctx.globalAlpha = 1;
  }
  if (fl.burn) { // chamas
    any = true;
    const r = rnd(seed + 23);
    for (let i = 0; i < 9; i++) {
      const ph = (now / 700 + r()) % 1, ox = (r() - 0.5) * a * 1.5 * (1 - ph * 0.5);
      sq(ctx, X + ox, Y - 2 - ph * hgt * 0.75, (5 - 3.5 * ph) * U, ph < 0.3 ? '#fff3b0' : ph < 0.65 ? '#ff9a3c' : '#c8321e');
    }
  }
  if (fl.shield) { // Overshield: bolha azul
    any = true;
    const cy = Y - hgt / 2, rx = a * 0.95 + 4, ry = hgt / 2 + 6, sw = (now / 900) % 1;
    ctx.fillStyle = 'rgba(111,208,255,.14)'; ctx.beginPath(); ctx.ellipse(X, cy, rx, ry, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6fd0ff'; ctx.lineWidth = 1.5 * U; ctx.beginPath(); ctx.ellipse(X, cy, rx, ry, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * U; ctx.beginPath(); ctx.ellipse(X, cy, rx, ry, 0, sw * 6.283, sw * 6.283 + 0.7); ctx.stroke();
  }
  if (fl.jam) { // Jammed: campo elétrico
    any = true;
    const r = rnd(seed + tick * 7);
    ctx.strokeStyle = tick % 2 ? '#9fe8ff' : '#ffffff'; ctx.lineWidth = 1.5 * U;
    for (let i = 0; i < 3; i++) {
      let px = X + (r() - 0.5) * a * 2, py = Y - r() * hgt;
      ctx.beginPath(); ctx.moveTo(px, py);
      for (let s = 0; s < 4; s++) { px += (r() - 0.5) * 16; py += (r() - 0.5) * 16; ctx.lineTo(px, py); }
      ctx.stroke();
    }
  }
  if (fl.stun) { // Stunned: estrelas girando
    any = true;
    for (let i = 0; i < 3; i++) { const ang = now / 300 + (i * 6.283) / 3; sq(ctx, X + Math.cos(ang) * 12, top - 2 + Math.sin(ang) * 4, 3 * U, '#ffd250'); }
  }
  if (fl.lock) { // Lock On: colchetes
    any = true;
    const p = 3 + (tick % 4 < 2 ? 0 : 2), x0 = X - a - p, x1 = X + a + p, y0 = top - p, y1 = Y + p, L = 7;
    ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 2 * U; ctx.beginPath();
    for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { ctx.moveTo(x + dx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * L); }
    ctx.stroke();
  }
  if (fl.exposed) { // Exposed: núcleo pulsando
    any = true;
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(now / 160);
    sq(ctx, X, Y - hgt * 0.55, 8 * U, '#ff3b30'); ctx.globalAlpha = 1;
  }
  if (fl.down) { // Shut Down
    ctx.globalAlpha = 0.8; sq(ctx, X + a * 0.7, top + 4 - ((now / 60) % 14), 3 * U, '#9aa3ad'); ctx.globalAlpha = 1; any = true;
  }
  return any;
}

/** Camada de sobreposição (alta resolução): números flutuantes e balões de fala. */
export function drawOverlayFx(ctx, pos, now) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i], age = Math.max(0, (now - f.t0) / 1300), p = pos.get(f.id);
    if (age >= 1 || !p) { floats.splice(i, 1); continue; }
    ctx.font = `800 ${f.big ? 17 : 13}px Consolas, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = age < 0.7 ? 1 : 1 - (age - 0.7) / 0.3;
    const y = p.top - 30 - f.off - age * 26;
    ctx.lineWidth = 4; ctx.strokeStyle = '#05070a'; ctx.strokeText(f.text, p.X, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, p.X, y);
    ctx.globalAlpha = 1;
  }
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i], t = Math.max(0, now - b.t0), p = pos.get(b.id);
    if (t > b.dur || !p) { bubbles.splice(i, 1); continue; }
    const shown = b.text.slice(0, Math.floor(t / 28));
    ctx.font = '700 12px Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(b.text).width + 14, x = p.X + 16, y = p.top - 34;
    ctx.fillStyle = '#f4f7fa'; ctx.fillRect(x, y - 11, w, 22);
    ctx.fillStyle = '#05070a'; ctx.fillRect(x - 2, y - 9, 2, 18); ctx.fillRect(x + w, y - 9, 2, 18); ctx.fillRect(x, y - 13, w, 2); ctx.fillRect(x, y + 11, w, 2);
    ctx.fillStyle = '#f4f7fa'; ctx.fillRect(x + 4, y + 11, 6, 4); ctx.fillStyle = '#05070a'; ctx.fillRect(x + 2, y + 13, 2, 4); ctx.fillRect(x + 10, y + 13, 2, 2); ctx.fillRect(x + 4, y + 15, 6, 2);
    ctx.fillStyle = '#10131a'; ctx.fillText(shown, x + 7, y + 1);
  }
  return floats.length > 0 || bubbles.length > 0;
}

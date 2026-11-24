// Clima animado da cena (2.0): chuva, tempestade com raios, neve, neblina, chuva neon, cinzas, folhas e areia.
// Partículas em coordenadas de tela, por cima do mapa; acompanham um pouco a câmera (paralaxe).
export const WEATHER = [
  ['', '☀', 'Limpo'], ['rain', '🌧', 'Chuva'], ['storm', '⛈', 'Tempestade'], ['snow', '❄', 'Neve'], ['fog', '🌫', 'Neblina'],
  ['neon', '🌃', 'Chuva neon'], ['ash', '🔥', 'Cinzas e brasas'], ['leaves', '🍂', 'Folhas'], ['sand', '🏜', 'Tempestade de areia'],
];

let parts = [], kindNow = '', last = 0, flash = 0, nextBolt = 0, bolt = null, camPrev = null;
const R = Math.random;
let fogTex = null;
function fogBlob() {
  if (fogTex) return fogTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(210,220,230,.55)'); gr.addColorStop(0.6, 'rgba(200,210,220,.18)'); gr.addColorStop(1, 'rgba(200,210,220,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return (fogTex = c);
}
const NEON = ['#19f0ff', '#ff2a8a', '#b45cff', '#5affb0'];

function spawn(k, w, h, top) {
  const y = top ? -20 - R() * 40 : R() * h;
  switch (k) {
    case 'rain': case 'storm': return { x: R() * (w + 200) - 100, y, v: 900 + R() * 500, l: 14 + R() * 14, a: 0.25 + R() * 0.35 };
    case 'neon': return { x: R() * (w + 200) - 100, y, v: 700 + R() * 400, l: 10 + R() * 18, a: 0.35 + R() * 0.45, c: NEON[(R() * NEON.length) | 0] };
    case 'snow': return { x: R() * w, y, v: 30 + R() * 50, r: 1 + R() * 2.6, ph: R() * 7, a: 0.5 + R() * 0.5 };
    case 'fog': return { x: R() * (w + 400) - 200, y: R() * h, v: 8 + R() * 18, r: 160 + R() * 260, a: 0.25 + R() * 0.35 };
    case 'ash': return { x: R() * w, y: top ? h + 20 : R() * h, v: 20 + R() * 45, r: 0.8 + R() * 2.2, ph: R() * 7, ember: R() < 0.35, a: 0.4 + R() * 0.5 };
    case 'leaves': return { x: R() * w, y, v: 40 + R() * 50, r: 3 + R() * 4, ph: R() * 7, rot: R() * 7, c: ['#c8642a', '#e0a03a', '#9c4a1e', '#b8862c'][(R() * 4) | 0] };
    case 'sand': return { x: top ? -40 : R() * w, y: R() * h, v: 500 + R() * 400, l: 10 + R() * 30, a: 0.15 + R() * 0.3 };
    default: return null;
  }
}
const COUNT = { rain: 360, storm: 620, neon: 320, snow: 260, fog: 14, ash: 160, leaves: 70, sand: 420 };

/** Desenha um quadro do clima. Devolve true (precisa de animação) se houver clima. */
export function drawWeather(ctx, wx, w, h, now, cam) {
  const k = wx?.k || '';
  if (!k || !COUNT[k]) { parts = []; kindNow = ''; return false; }
  const I = Math.min(1, Math.max(0.1, wx.i ?? 0.6));
  const want = Math.round(COUNT[k] * I * Math.min(1.6, (w * h) / (1280 * 720)));
  if (k !== kindNow) { parts = []; kindNow = k; }
  while (parts.length < want) parts.push(spawn(k, w, h, false));
  if (parts.length > want) parts.length = want;
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  // paralaxe: arrastar a câmera empurra as partículas um pouco
  const px = camPrev ? (cam.x - camPrev.x) * 0.6 : 0, py = camPrev ? (cam.y - camPrev.y) * 0.6 : 0;
  camPrev = { x: cam.x, y: cam.y };
  ctx.save();
  // tom geral da cena
  const tint = { storm: `rgba(10,14,30,${0.28 * I})`, rain: `rgba(20,30,50,${0.14 * I})`, neon: `rgba(30,0,40,${0.16 * I})`, sand: `rgba(150,110,50,${0.22 * I})`, fog: `rgba(170,180,190,${0.12 * I})`, ash: `rgba(60,20,0,${0.14 * I})`, snow: `rgba(200,215,235,${0.08 * I})` }[k];
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h); }
  const wind = k === 'storm' ? 0.42 : k === 'neon' ? 0.12 : 0.22;
  ctx.lineCap = 'round';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    p.x += px; p.y += py;
    if (k === 'rain' || k === 'storm' || k === 'neon') {
      p.y += p.v * dt; p.x += p.v * wind * dt;
      ctx.strokeStyle = k === 'neon' ? p.c : `rgba(180,205,235,${p.a})`;
      ctx.globalAlpha = k === 'neon' ? p.a : 1;
      ctx.lineWidth = k === 'neon' ? 1.6 : 1.1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.l * wind, p.y - p.l); ctx.stroke();
      if (p.y > h + 20 || p.x > w + 100) {
        if (k === 'neon' && R() < 0.5) { ctx.fillStyle = p.c; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(p.x, Math.min(p.y, h - 3), 5, 1.6, 0, 0, 7); ctx.fill(); }
        parts[i] = spawn(k, w, h, true);
      }
    } else if (k === 'snow') {
      p.y += p.v * dt; p.x += Math.sin(now / 900 + p.ph) * 18 * dt + 8 * dt;
      ctx.globalAlpha = p.a; ctx.fillStyle = '#f4f8ff';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
      if (p.y > h + 10) parts[i] = spawn(k, w, h, true);
    } else if (k === 'fog') {
      p.x += p.v * dt;
      ctx.globalAlpha = p.a * I; ctx.drawImage(fogBlob(), p.x - p.r, p.y - p.r * 0.55, p.r * 2, p.r * 1.1);
      if (p.x - p.r > w) { p.x = -p.r; p.y = R() * h; }
    } else if (k === 'ash') {
      p.y -= p.v * dt * (p.ember ? 1.4 : 0.6); p.x += Math.sin(now / 700 + p.ph) * 25 * dt + 10 * dt;
      if (p.ember) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(now / 120 + p.ph));
        ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.3, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else { ctx.globalAlpha = p.a * 0.7; ctx.fillStyle = '#9a9a9a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      if (p.y < -10) parts[i] = spawn(k, w, h, true);
    } else if (k === 'leaves') {
      p.y += p.v * dt; p.x += (Math.sin(now / 800 + p.ph) * 50 + 30) * dt; p.rot += dt * 2.5;
      ctx.globalAlpha = 0.85; ctx.fillStyle = p.c;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.abs(Math.sin(p.rot * 1.3)) + 0.25);
      ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.6, p.r * 0.8, 0, 0, 7); ctx.fill(); ctx.restore();
      if (p.y > h + 10 || p.x > w + 20) parts[i] = spawn(k, w, h, true);
    } else if (k === 'sand') {
      p.x += p.v * dt; p.y += Math.sin(now / 300 + i) * 10 * dt;
      ctx.globalAlpha = p.a; ctx.strokeStyle = '#d8b878'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.l, p.y); ctx.stroke();
      if (p.x - p.l > w) parts[i] = spawn(k, w, h, true);
    }
  }
  ctx.globalAlpha = 1;
  // tempestade: relâmpagos
  if (k === 'storm') {
    if (!nextBolt) nextBolt = now + 3000 + R() * 6000;
    if (now > nextBolt) {
      flash = 1; nextBolt = now + 4000 + R() * 9000 / I;
      const x0 = w * (0.15 + R() * 0.7), segs = [[x0, 0]];
      let x = x0, y = 0;
      while (y < h * (0.4 + R() * 0.35)) { y += 18 + R() * 30; x += (R() - 0.5) * 50; segs.push([x, y]); }
      bolt = { segs, t: now };
    }
    if (flash > 0) { ctx.fillStyle = `rgba(220,230,255,${flash * 0.35})`; ctx.fillRect(0, 0, w, h); flash = Math.max(0, flash - dt * 3.5); }
    if (bolt && now - bolt.t < 220) {
      for (const [c, lw] of [['rgba(160,190,255,.35)', 7], ['#f4f8ff', 2]]) {
        ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath();
        bolt.segs.forEach(([bx, by], j) => (j ? ctx.lineTo(bx, by) : ctx.moveTo(bx, by))); ctx.stroke();
      }
    }
  }
  ctx.restore();
  return true;
}

// O céu da marca "Noite índigo" (3.0): posição estável das estrelas-mundo na tela inicial, as constelações
// (mundos do mesmo sistema ligados) e o fundo estrelado — usado na tela inicial e em volta do mapa.
// Funções puras (sem DOM): testadas em tests/web/sky.test.mjs.

/** Fundos com que as cenas nascem (world.rs) e o vazio: todos valem "céu". */
const SKY_BG = new Set(['', '#101826', '#07060b', '#14100b', '#0d0a08']);
export const isSkyBg = (bg) => bg == null || SKY_BG.has(String(bg).toLowerCase());

/** FNV-1a 32 bits. */
export function hashStr(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** Gerador determinístico (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIN_D = 0.11; // distância mínima entre estrelas, em frações da altura

/**
 * Posição de cada mundo no céu, em frações (0..1) da área w×h. Estável: cada mundo tenta, em ordem, as
 * mesmas 40 posições sorteadas pelo próprio id e fica com a primeira longe o bastante das já colocadas
 * (em ordem de id); um mundo novo só desloca quem estiver no caminho dele.
 */
export function placeStars(worlds, w, h, pad = 0.12) {
  const out = new Map();
  const list = [...worlds].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (list.length === 1) { out.set(list[0].id, { x: 0.5, y: 0.46 }); return out; }
  const ar = w / Math.max(1, h);
  const d = (p, q) => Math.hypot((p.x - q.x) * ar, p.y - q.y);
  for (const wd of list) {
    const r = rng(hashStr(wd.id));
    let best = null, bestD = -1;
    for (let k = 0; k < 40; k++) {
      const c = { x: pad + r() * (1 - 2 * pad), y: pad + r() * (1 - 2 * pad) };
      let near = Infinity;
      for (const p of out.values()) near = Math.min(near, d(c, p));
      if (near >= MIN_D) { best = c; break; }
      if (near > bestD) { bestD = near; best = c; }
    }
    out.set(wd.id, best);
  }
  return out;
}

/** Constelações: por sistema, a árvore de ligação mínima (Prim) entre as estrelas dele. */
export function constellations(worlds, pos) {
  const by = new Map();
  for (const wd of worlds) if (pos.has(wd.id)) (by.get(wd.system) || by.set(wd.system, []).get(wd.system)).push(wd.id);
  const edges = [];
  for (const ids of by.values()) {
    if (ids.length < 2) continue;
    const inTree = new Set([ids[0]]);
    while (inTree.size < ids.length) {
      let e = null, bd = Infinity;
      for (const a of inTree) for (const b of ids) {
        if (inTree.has(b)) continue;
        const p = pos.get(a), q = pos.get(b), dd = Math.hypot(p.x - q.x, p.y - q.y);
        if (dd < bd) { bd = dd; e = [a, b]; }
      }
      edges.push(e); inTree.add(e[1]);
    }
  }
  return edges;
}

/**
 * Rotas: a árvore de ligação mínima entre TODOS os mundos (distância com a proporção w/h da área), para o céu
 * nunca ficar com estrelas soltas. Cada aresta = [a, b, mesmoSistema].
 */
export function routes(worlds, pos, ar = 1) {
  const ids = worlds.map((w) => w.id).filter((id) => pos.has(id));
  const sys = new Map(worlds.map((w) => [w.id, w.system]));
  const edges = [];
  if (ids.length < 2) return edges;
  const d = (a, b) => { const p = pos.get(a), q = pos.get(b); return Math.hypot((p.x - q.x) * ar, p.y - q.y); };
  const inTree = new Set([ids[0]]);
  while (inTree.size < ids.length) {
    let e = null, bd = Infinity;
    for (const a of inTree) for (const b of ids) {
      if (inTree.has(b)) continue;
      // mesmo sistema "puxa" a ligação: as constelações de um sistema tendem a ficar juntas
      const dd = d(a, b) * (sys.get(a) === sys.get(b) ? 0.8 : 1);
      if (dd < bd) { bd = dd; e = [a, b]; }
    }
    edges.push([e[0], e[1], sys.get(e[0]) === sys.get(e[1])]); inTree.add(e[1]);
  }
  return edges;
}

/**
 * Asterismo de um mundo: a estrela do mundo (índice 0, em 0,0) e 3 a 5 estrelas companheiras, em pixels,
 * sempre do mesmo jeito para o mesmo id. Ficam acima e dos lados (o nome do mundo vai embaixo).
 * Devolve { pts: [{x, y, m}], edges: [[i, j]] } — `m` = brilho 0..1; cada estrela liga na mais perto já ligada.
 */
export function asterism(id, scale = 1) {
  const r = rng(hashStr(`*${id}`));
  const n = 3 + Math.floor(r() * 3);
  const pts = [{ x: 0, y: 0, m: 1 }];
  for (let k = 0; k < 40 && pts.length <= n; k++) {
    const ang = Math.PI * (1.04 + r() * 0.92), rad = (34 + r() * 62) * scale; // de ~187° a ~353°: acima
    const p = { x: Math.cos(ang) * rad, y: Math.sin(ang) * rad * 0.85, m: 0.35 + r() * 0.5 };
    if (pts.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 22 * scale)) pts.push(p);
  }
  const edges = [], inTree = new Set([0]);
  while (inTree.size < pts.length) {
    let e = null, bd = Infinity;
    for (const a of inTree) for (let b = 0; b < pts.length; b++) {
      if (inTree.has(b)) continue;
      const dd = Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
      if (dd < bd) { bd = dd; e = [a, b]; }
    }
    edges.push(e); inTree.add(e[1]);
  }
  return { pts, edges };
}

const STAR_TINT = ['#ffffff', '#fff4e0', '#ffe2b8', '#dce4ff', '#c9d6ff', '#b8fff0', '#cfc6ff'];
const layers = new Map(); // camada fixa (fundo, Via Láctea, nebulosas, estrelas fracas) por tamanho e semente

/** Camada que não muda: desenhada uma vez num canvas fora da tela (com folga para a deriva). */
function skyLayer(w, h, seed, M, sc) {
  w = Math.round(w); h = Math.round(h); sc = Math.min(2, Math.max(1, Math.round(sc * 4) / 4));
  const key = `${w}x${h}:${seed}@${sc}`;
  if (layers.has(key)) return layers.get(key);
  if (layers.size > 6) layers.clear();
  const W = w + 2 * M, H = h + 2 * M;
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W * sc, H * sc) : Object.assign(document.createElement('canvas'), { width: W * sc, height: H * sc });
  const c = cv.getContext('2d');
  c.scale(sc, sc);
  const r = rng(seed);
  // fundo: abismo com um véu índigo descentrado (nada de brilho redondo no meio)
  const g = c.createLinearGradient(0, 0, W * 0.3, H);
  g.addColorStop(0, '#120d36'); g.addColorStop(0.55, '#0b0926'); g.addColorStop(1, '#07061a');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // a faixa da Via Láctea: uma curva em diagonal; tudo que segue é espalhado em volta dela
  const band = (u) => ({ x: u * W, y: H * (0.92 - u * 0.78) + Math.sin(u * 5.2 + seed) * H * 0.06 });
  const near = () => { const u = r(), b = band(u), off = (r() + r() + r() - 1.5) * H * 0.16; return { x: b.x + off * 0.55, y: b.y + off }; };
  c.globalCompositeOperation = 'lighter';
  const neb = ['#3b2a8f', '#2a1f6b', '#14506a', '#5a2a7a', '#1e3f7a'];
  for (let i = 0; i < 26; i++) { // poeira e brilho difuso
    const p = i < 20 ? near() : { x: r() * W, y: r() * H }, rad = (i < 20 ? 60 : 140) + r() * (i < 20 ? 160 : 260);
    const ng = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
    ng.addColorStop(0, neb[i % neb.length] + (i < 20 ? '4d' : '22')); ng.addColorStop(1, '#00000000');
    c.fillStyle = ng; c.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2);
  }
  c.globalCompositeOperation = 'source-over';
  const dust = Math.min(9000, Math.round((W * H) / 220)); // o "pó" de estrelas da faixa
  for (let i = 0; i < dust; i++) {
    const p = near(), a = 0.08 + r() * 0.32;
    c.globalAlpha = a; c.fillStyle = r() < 0.2 ? '#cfc6ff' : '#ffffff';
    c.fillRect(p.x, p.y, r() < 0.85 ? 0.8 : 1.3, r() < 0.85 ? 0.8 : 1.3);
  }
  // faixas escuras de poeira por cima da Via Láctea
  for (let i = 0; i < 9; i++) {
    const p = near(), rad = 40 + r() * 110;
    const dg = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
    dg.addColorStop(0, '#07061a88'); dg.addColorStop(1, '#07061a00');
    c.globalAlpha = 1; c.fillStyle = dg; c.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2);
  }
  const n = Math.min(1600, Math.round((W * H) / 2200)); // campo de estrelas fracas, no céu todo
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = r() * H, s = r();
    c.globalAlpha = 0.18 + s * 0.5; c.fillStyle = STAR_TINT[Math.floor(r() * STAR_TINT.length)];
    c.beginPath(); c.arc(x, y, s > 0.9 ? 1 : 0.6, 0, 6.283); c.fill();
  }
  // vinheta nas bordas
  c.globalAlpha = 1;
  const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, '#07061a00'); v.addColorStop(1, '#07061acc');
  c.fillStyle = v; c.fillRect(0, 0, W, H);
  layers.set(key, cv);
  return cv;
}

/** Estrela brilhante com raios em cruz (difração), em x, y. */
function spike(ctx, x, y, size, color, a) {
  ctx.globalAlpha = a;
  const g = ctx.createRadialGradient(x, y, 0, x, y, size * 3);
  g.addColorStop(0, color); g.addColorStop(0.25, color + '55'); g.addColorStop(1, color + '00');
  ctx.fillStyle = g; ctx.fillRect(x - size * 3, y - size * 3, size * 6, size * 6);
  ctx.globalAlpha = a * 0.55; ctx.fillStyle = color;
  ctx.fillRect(x - size * 5, y - 0.35, size * 10, 0.7);
  ctx.fillRect(x - 0.35, y - size * 5, 0.7, size * 10);
  ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, Math.max(0.8, size * 0.45), 0, 6.283); ctx.fill();
}

/**
 * Pinta o céu: abismo índigo com a Via Láctea, nebulosas, poeira e estrelas, sempre iguais para a mesma
 * semente. `t` (ms) faz a deriva lenta, o cintilar das estrelas brilhantes e uma estrela cadente de vez em
 * quando; `px, py` (-1..1) deslocam as camadas (paralaxe do mouse). Sem `t`, parado.
 */
export function drawSky(ctx, w, h, seed = 1, t = 0, px = 0, py = 0) {
  const M = 24;
  const dx = (t ? Math.sin(t / 47000) * 7 : 0) + px * 10, dy = (t ? Math.cos(t / 61000) * 4 : 0) + py * 7;
  ctx.globalAlpha = 1;
  const sc = ctx.getTransform ? Math.abs(ctx.getTransform().a) || 1 : 1; // nitidez com a escala da tela
  ctx.drawImage(skyLayer(w, h, seed, M, sc), -M + dx * 0.5, -M + dy * 0.5, Math.round(w) + 2 * M, Math.round(h) + 2 * M);
  const r = rng(seed * 31 + 5);
  const n = Math.max(12, Math.min(90, Math.round((w * h) / 22000))); // estrelas brilhantes, "mais perto"
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = r(), ph = r() * 6.28, sp = 700 + r() * 1400;
    const col = STAR_TINT[Math.floor(r() * STAR_TINT.length)];
    let a = 0.55 + s * 0.4;
    if (t) a *= 0.72 + 0.28 * Math.sin(t / sp + ph);
    const X = (x + dx + w) % w, Y = (y + dy + h) % h;
    if (s > 0.8) spike(ctx, X, Y, 1.2 + s * 1.3, col, a);
    else { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X, Y, 1 + s * 0.6, 0, 6.283); ctx.fill(); }
  }
  if (t) { // estrela cadente: uma a cada ~11 s, em lugar sorteado pelo "número" dela
    const P = 11000, k = Math.floor(t / P), f = (t % P) / 900;
    if (f < 1) {
      const q = rng(seed + k * 7919), x0 = (0.15 + q() * 0.7) * w, y0 = q() * h * 0.45, L = 120 + q() * 160, ang = 0.35 + q() * 0.5;
      const hx = x0 + Math.cos(ang) * L * f, hy = y0 + Math.sin(ang) * L * f;
      const tg = ctx.createLinearGradient(hx - Math.cos(ang) * 90, hy - Math.sin(ang) * 90, hx, hy);
      tg.addColorStop(0, '#ece8ff00'); tg.addColorStop(1, '#ece8ff');
      ctx.globalAlpha = Math.sin(f * Math.PI); ctx.strokeStyle = tg; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(hx - Math.cos(ang) * 90, hy - Math.sin(ang) * 90); ctx.lineTo(hx, hy); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

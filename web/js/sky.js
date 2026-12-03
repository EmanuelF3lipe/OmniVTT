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
 * Pinta o céu: gradiente índigo → noite → abismo e ~1 estrela por 2.500 px², sempre nos mesmos lugares
 * para a mesma semente. `t` (ms) faz uma deriva lentíssima e o brilho de ~10% delas pulsar; sem `t`, parado.
 */
export function drawSky(ctx, w, h, seed = 1, t = 0) {
  const g = ctx.createRadialGradient(w * 0.62, h * 0.38, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  g.addColorStop(0, '#2a1f6b'); g.addColorStop(0.45, '#140f3d'); g.addColorStop(1, '#08071c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const r = rng(seed);
  const n = Math.min(1400, Math.round((w * h) / 2500));
  const dx = t ? Math.sin(t / 47000) * 7 : 0, dy = t ? Math.cos(t / 61000) * 4 : 0;
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = r(), tw = r() < 0.1, ph = r() * 6.28;
    const depth = 0.4 + s * 0.6; // estrelas maiores "mais perto": derivam mais
    let a = 0.25 + s * 0.6;
    if (tw && t) a *= 0.6 + 0.4 * Math.sin(t / 900 + ph);
    ctx.globalAlpha = a;
    ctx.fillStyle = s > 0.93 ? '#cfc6ff' : s > 0.86 ? '#b8fff0' : '#ffffff';
    const rad = s > 0.96 ? 1.6 : s > 0.8 ? 1.1 : 0.7;
    ctx.beginPath(); ctx.arc((x + dx * depth + w) % w, (y + dy * depth + h) % h, rad, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// LANCER — efeitos do módulo "Lancer Weapon FX" do Foundry (https://github.com/Z3nner/lancer-weapon-fx).
// O anfitrião baixa o módulo (pacote "lwfx" → data/fx/lwfx, fora do programa e do git: o repositório não publica
// licença). Cada arma acha a sua macro como no Foundry: pelo ID do LANCER (mw_charged_blade → "Charged Blade",
// tabela scripts/weaponEffects.js do módulo) e, sem ID conhecido, pela heurística do módulo (tipo, dano, alcance).
// A macro roda isolada num Worker (lwfx-worker.js), que devolve o roteiro do Sequencer; aqui ele é tocado no mapa
// com os mesmos tempos (delay, repeats, waitUntilFinished), escalas, filtros de cor e os sons do módulo.
// Também tocam Lock On, Overcharge, Estabilizar e os resultados das tabelas de Estrutura e Superaquecimento.
import { S, on, viewScene } from './net.js';
import { modOn } from './modules.js';
import { OPT, shake } from './fx.js';
import { getComp } from './compendium.js';

const L = { macros: new Map(), map: {}, db: '', jb2a: 0, loading: null, code: new Map(), names: null };
const fx = [];
let redrawFn = null;
const isLancer = () => (S.world?.system || 'lancer') === 'lancer';
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const rnd = (a, b) => a + Math.random() * (b - a);

/** Módulo ligado, macros e banco do JB2A presentes. */
export const lwfxReady = () => isLancer() && modOn('lwfx') && L.macros.size > 0 && !!L.db && L.jb2a > 0;

/** Lê o que está instalado: macros, tabela de IDs e banco de nomes do JB2A. */
export function loadLwfx(force = false) {
  if (L.loading && !force) return L.loading;
  L.loading = (async () => {
    try {
      const j = await (await fetch('/api/pack/lwfx?list=1')).json();
      const files = j.files || [];
      L.macros.clear(); L.code.clear();
      for (const f of files) {
        const m = f.match(/^packs_source\/weaponfx\/[^/]+\/([^/]+?)_[A-Za-z0-9]{16}\.js$/);
        if (m) L.macros.set(norm(m[1].replace(/_/g, ' ')), f);
      }
      L.map = {};
      if (files.includes('scripts/weaponEffects.js')) {
        const t = await (await fetch('/packs/lwfx/scripts/weaponEffects.js')).text();
        for (const m of t.matchAll(/"([^"\n]+)"\s*:\s*"([^"\n]+)"/g)) L.map[m[1]] = m[2];
      }
      L.db = files.includes('jb2a_sequencer.js') ? await (await fetch('/packs/lwfx/jb2a_sequencer.js')).text() : '';
      L.jb2a = (await (await fetch('/api/pack/jb2a')).json()).installed || 0;
      if (L.macros.size) await names();
    } catch { L.macros.clear(); }
  })();
  return L.loading;
}
export const lwfxCount = () => L.macros.size;

// ------------------------------------------------------------------ qual macro
/** Nome → IDs do compêndio (armas de mech e armas de NPC). */
async function names() {
  if (L.names) return L.names;
  const c = await getComp();
  const m = new Map();
  const add = (n, id) => { const k = norm(n); if (!m.has(k)) m.set(k, []); m.get(k).push(id); };
  for (const w of c.weapons || []) add(w.name, w.id);
  for (const f of Object.values(c.npc?.features || {})) if (f.type === 'Weapon') add(f.name, f.id);
  L.names = m;
  return m;
}
/** Heurística do módulo para armas sem efeito próprio (tipo, dano principal, alcance principal, tamanho). */
function heuristic(w) {
  const t = String(w.t || ''), n = String(w.n || '');
  const type = (t.match(/melee|cqb|rifle|launcher|cannon|nexus/i)?.[0] || '').toLowerCase();
  const size = (t.match(/superheavy|heavy|main|aux/i)?.[0] || '').toLowerCase();
  const dmg = (String(w.d || '').match(/kinetic|explosive|energy|burn|heat|variable/i)?.[0] || '').toLowerCase();
  const rng = (String(w.r || '').match(/range|threat|line|cone|blast|burst/i)?.[0] || '').toLowerCase();
  const mg = /\b(?:assault|lmg|hmg|machine gun|minigun)\b/i.test(n);
  if (type === 'melee') return 'lwfx_heuristic_melee';
  if (type === 'cqb') return dmg === 'energy' ? 'lwfx_heuristic_cqb_energy' : rng === 'cone' || /\bshotgun\b/i.test(n) ? 'lwfx_heuristic_cqb_shotgun' : 'lwfx_heuristic_cqb_other';
  if (type === 'rifle') return dmg === 'energy' ? 'lwfx_heuristic_rifle_energy' : mg ? (size === 'heavy' || size === 'superheavy' ? 'lwfx_heuristic_rifle_mg' : 'lwfx_heuristic_rifle_ar') : 'lwfx_heuristic_rifle_other';
  if (type === 'launcher') return 'lwfx_heuristic_launcher';
  if (type === 'cannon') return dmg === 'energy' ? 'lwfx_heuristic_cannon_energy' : mg ? 'lwfx_heuristic_cannon_mg' : 'lwfx_heuristic_cannon_other';
  if (type === 'nexus') return 'lwfx_heuristic_nexus';
  return null;
}
const macroPath = (name) => (name ? L.macros.get(norm(name)) || null : null);
/** Caminho da macro de uma arma ({ n, t, d, r, tech }) ou null. */
function macroForWeapon(w) {
  if (w.tech) return macroPath(L.map.default_tech_attack || 'DefaultTech');
  const ids = L.names?.get(norm(w.n)) || [];
  for (const id of ids) { const p = macroPath(L.map[id]); if (p) return p; }
  return macroPath(L.map[heuristic(w)]);
}

// ------------------------------------------------------------------ execução da macro
function tokInfo(id) {
  const sc = viewScene(), t = sc?.tokens[id];
  if (!t) return null;
  const a = S.world.actors[t.actor];
  const size = Math.max(1, Math.ceil(+t.size || 1));
  return { id, x: t.x, y: t.y, size, elev: t.elev || 0, name: a?.name || t.name || '', actor: t.actor, kind: a?.kind || '', overcharge: +a?.data?.overcharge || 0, heat: +a?.data?.heat?.cur || 0, hp: +a?.data?.hp?.cur || 0 };
}
async function macroCode(path) {
  if (!L.code.has(path)) L.code.set(path, fetch('/packs/lwfx/' + path).then((r) => (r.ok ? r.text() : '')).catch(() => ''));
  return L.code.get(path);
}
/** Roda a macro no Worker e toca o roteiro. */
async function runMacro(path, from, targets, missed) {
  const code = await macroCode(path);
  if (!code) return;
  const ctx = { name: path, source: tokInfo(from), targets: targets.map(tokInfo).filter(Boolean), missed };
  const res = await new Promise((resolve) => {
    const wk = new Worker('/js/lwfx-worker.js');
    const done = (v) => { clearTimeout(tm); wk.terminate(); resolve(v); };
    const tm = setTimeout(() => done({ plays: [] }), 4000);
    wk.onmessage = (e) => done(e.data || {});
    wk.onerror = () => done({ plays: [] });
    wk.postMessage({ db: L.db, code, ctx });
  });
  if (res.err) console.warn('Lancer Weapon FX:', path, res.err);
  const scene = viewScene()?.id;
  for (const p of (res.plays || []).slice(0, 6)) {
    if (!Array.isArray(p.list)) continue;
    setTimeout(() => { if (viewScene()?.id === scene) runPlan(p.list.slice(0, 120), ctx).catch((e) => console.warn('Lancer Weapon FX', e)); }, Math.min(5000, +p.at || 0));
  }
}

// ------------------------------------------------------------------ roteiro (tempos do Sequencer)
const isUrl = (u) => typeof u === 'string' && /^\/packs\/(jb2a|lwfx)\/[A-Za-z0-9_./-]+$/.test(u);
const isImg = (u) => /\.(png|svg)$/i.test(u);
const fpx = (t) => t.size * 100;
/** Ponto de um local no instante do lançamento: { t, off:[dx, dy] } (token + desvio) ou { p: [x, y] } (px do Foundry). */
function bake(l, o = {}, plan, missed) {
  if (!l) return null;
  let b = l.n ? plan.named[l.n] : l.t ? { t: l.t, off: [0, 0] } : l.p ? { p: [...l.p] } : null;
  if (!b) return null;
  b = b.t ? { t: b.t, off: [...b.off] } : { p: [...b.p] };
  const tk = b.t ? plan.tok[b.t] : null;
  const add = (dx, dy) => { if (b.t) { b.off[0] += dx; b.off[1] += dy; } else { b.p[0] += dx; b.p[1] += dy; } };
  if (o.off) add(o.off[0], o.off[1]);
  if (o.ro) { const r = o.ro * (o.grid ? 100 : tk ? fpx(tk) / 2 : 100); add(rnd(-r, r), rnd(-r, r)); }
  if (missed) { const a = Math.random() * Math.PI * 2, r = (tk ? fpx(tk) : 100) * rnd(0.75, 1.15); add(Math.cos(a) * r, Math.sin(a) * r); }
  return b;
}
/** Local → px do Foundry (para medir distâncias). */
function fpt(b, plan) {
  if (!b) return null;
  if (b.p) return b.p;
  const t = plan.tok[b.t];
  return t ? [t.x * 100 + fpx(t) / 2 + b.off[0], t.y * 100 + fpx(t) / 2 + b.off[1]] : null;
}
function pickFt(file, A, B) {
  if (!file) return null;
  if (file.src) return file.src;
  const ft = file.ft || {};
  const ks = Object.keys(ft).map((k) => [parseInt(k, 10), k]).sort((a, b) => a[0] - b[0]);
  if (!ks.length) return null;
  const d = A && B ? (Math.hypot(B[0] - A[0], B[1] - A[1]) / 100) * 5 : 30;
  return ft[(ks.find(([n]) => n >= d) || ks[ks.length - 1])[1]];
}
function mediaDur(el, sec) {
  return new Promise((res) => {
    const fin = () => {
      const rate = sec.rate || 1;
      let full = Number.isFinite(el.duration) && el.duration > 0 ? el.duration * 1000 : 1000;
      if (sec.end) full = Math.min(full, sec.end);
      const st = sec.start || (sec.startPerc ? full * sec.startPerc : 0);
      res(sec.dur || Math.max(100, (full - st) / rate));
    };
    if (el.readyState >= 1 || el.naturalWidth) return fin();
    const tm = setTimeout(() => res(sec.dur || 1200), 2500);
    el.addEventListener('loadedmetadata', () => { clearTimeout(tm); fin(); }, { once: true });
    el.addEventListener('load', () => { clearTimeout(tm); res(sec.dur || 1000); }, { once: true });
    el.addEventListener('error', () => { clearTimeout(tm); res(0); }, { once: true });
  });
}
/** Uma ocorrência de efeito ou som. Resolve com a duração (ms). */
async function launch(sec, plan) {
  if (sec.k === 'pan') { if (sec.shake) for (const id of Object.keys(plan.tok)) shake(id, sec.shake[0]); return 0; }
  if (sec.k === 's') {
    const src = sec.file?.src;
    if (!isUrl(src)) return 0;
    const a = new Audio(src);
    a.volume = OPT.sound ? Math.max(0, Math.min(1, (OPT.vol ?? 0.5) * (sec.vol ?? 1) * 1.6)) : 0;
    if (sec.rate && sec.rate !== 1) { a.preservesPitch = false; a.playbackRate = sec.rate; }
    if (sec.start) a.currentTime = sec.start / 1000;
    if (OPT.sound) a.play().catch(() => {});
    const d = await mediaDur(a, sec);
    if (sec.dur) setTimeout(() => a.pause(), sec.dur);
    return d;
  }
  if (sec.k !== 'e') return 0;
  const at = bake(sec.at, sec.atO, plan, false);
  const to = sec.to ? bake(sec.to, sec.toO, plan, sec.missed) : null;
  const move = sec.move ? bake(sec.move, sec.moveO, plan, sec.missed) : null;
  const rotTo = sec.rotTo ? bake(sec.rotTo, sec.rotO, plan, false) : null;
  if (sec.name) plan.named[sec.name] = to || move || at;
  const src = pickFt(sec.file, fpt(at, plan), fpt(to || move, plan));
  if (!isUrl(src) || !at) return 0;
  let el;
  if (isImg(src)) { el = new Image(); el.src = src; } else {
    el = document.createElement('video');
    el.src = src; el.muted = true; el.playsInline = true; el.preload = 'auto';
    el.loop = !!(sec.dur || sec.persist) && !sec.noLoop;
    if (sec.rate) el.playbackRate = sec.rate;
    if (sec.start) el.currentTime = sec.start / 1000;
    el.play().catch(() => {});
  }
  const inst = { sec, el, at, to, move, rotTo, plan, born: performance.now(), dur: 0, rr: Math.random() * Math.PI * 2 };
  fx.push(inst);
  redrawFn?.();
  inst.dur = Math.min(sec.persist ? 6000 : 15000, await mediaDur(el, sec));
  if (!inst.dur) inst.dead = true;
  return inst.dur;
}
/** Uma seção: atraso, repetições; resolve com o instante (performance.now) em que termina. */
async function startSection(sec, plan) {
  if (sec.delay) await sleep(rnd(sec.delay[0], sec.delay[1]));
  const [n, a, b] = sec.rep || [1, 0, 0];
  const jobs = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const t = at;
    jobs.push(sleep(t).then(() => launch(sec, plan)).then((d) => performance.now() + d));
    at += rnd(a, b);
  }
  const ends = await Promise.all(jobs);
  return Math.max(performance.now(), ...ends);
}
async function runPlan(list, ctx) {
  const tok = {};
  for (const t of [ctx.source, ...ctx.targets]) if (t) tok[t.id] = t;
  const plan = { named: {}, tok, src: ctx.source?.id };
  // aquece o cache com os arquivos fixos (o Sequencer pré-carrega antes de tocar)
  const urls = new Set();
  for (const s of list) if (isUrl(s.file?.src)) urls.add(s.file.src);
  await Promise.race([Promise.all([...urls].map((u) => fetch(u).then((r) => r.blob()).catch(() => {}))), sleep(2500)]);
  for (const sec of list) {
    if (sec.k === 'w') { await sleep(rnd(sec.ms?.[0] || 0, sec.ms?.[1] || 0)); continue; }
    if (sec.skip) continue;
    const p = startSection(sec, plan);
    if (sec.wait !== undefined && sec.wait !== null) {
      const end = await p;
      await sleep(end + (+sec.wait || 0) - performance.now());
    }
  }
}

// ------------------------------------------------------------------ desenho
function cssFilter(sec) {
  const out = [];
  for (const [type, o] of sec.filters || []) {
    if (/colormatrix/i.test(type)) {
      if (o.hue) out.push(`hue-rotate(${+o.hue}deg)`);
      if (o.saturate !== undefined) out.push(`saturate(${Math.max(0, 1 + +o.saturate)})`);
      if (o.brightness !== undefined) out.push(`brightness(${Math.max(0, +o.brightness)})`);
      if (o.contrast !== undefined) out.push(`contrast(${Math.max(0, 1 + +o.contrast)})`);
    } else if (/blur/i.test(type)) out.push(`blur(${Math.min(3, (+o.blur || 4) / 4)}px)`);
    else if (/glow/i.test(type)) out.push(`drop-shadow(0 0 ${Math.min(14, (+o.distance || 10) / 2)}px ${typeof o.color === 'number' ? '#' + o.color.toString(16).padStart(6, '0') : o.color || '#fff'})`);
  }
  return out.join(' ') || 'none';
}
/** Desenha os efeitos ativos (chamado pelo mapa, como o drawDndFx). */
export function drawLwfx(ctx, pos, now, G) {
  if (!fx.length) return false;
  const mid = (p) => [p.X, (p.Y + p.top) / 2];
  // conversão px do Foundry → tela: tokens pela posição desenhada; pontos soltos pelo mapa, na altura do atirador
  const scr = (b, plan) => {
    if (!b) return null;
    if (b.t) {
      const p = pos.get(b.t), t = plan.tok[b.t];
      if (!p || !t) return null;
      const u = t.x + t.size / 2, v = t.y + t.size / 2;
      const o = G.mpt(u, v), ex = G.mpt(u + 1, v), ey = G.mpt(u, v + 1);
      const dx = b.off[0] / 100, dy = b.off[1] / 100;
      const m = mid(p);
      return [m[0] + (ex[0] - o[0]) * dx + (ey[0] - o[0]) * dy, m[1] + (ex[1] - o[1]) * dx + (ey[1] - o[1]) * dy];
    }
    const q = G.mpt(b.p[0] / 100, b.p[1] / 100);
    const sp = plan.src && pos.get(plan.src);
    return [q[0], q[1] - (sp ? (sp.Y - sp.top) / 2 : 0)];
  };
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i], s = f.sec, el = f.el, t = now - f.born;
    if (f.dead || (f.dur && t > f.dur + 60) || t > 16000 || el.error) {
      fx.splice(i, 1);
      if (el.tagName === 'VIDEO') { el.pause(); el.removeAttribute('src'); el.load(); }
      continue;
    }
    if (s.end && el.tagName === 'VIDEO' && el.currentTime * 1000 >= s.end) el.pause();
    const vw = el.videoWidth || el.naturalWidth, vh = el.videoHeight || el.naturalHeight;
    if (!vw || !vh || (el.tagName === 'VIDEO' && el.readyState < 2)) continue;
    const A = scr(f.at, f.plan);
    if (!A) continue;
    const dur = f.dur || 1500;
    let alpha = s.opacity ?? 1;
    if (s.fadeIn) alpha *= Math.min(1, t / s.fadeIn);
    if (s.fadeOut) alpha *= Math.max(0, Math.min(1, (dur - t) / s.fadeOut));
    let k = 1;
    if (s.scaleIn) k *= s.scaleIn[0] + (1 - s.scaleIn[0]) * Math.min(1, t / Math.max(1, s.scaleIn[1]));
    if (s.scaleOut) { const r = Math.max(0, Math.min(1, (dur - t) / Math.max(1, s.scaleOut[1]))); k *= s.scaleOut[0] + (1 - s.scaleOut[0]) * r; }
    // animateProperty: posição, opacidade, giro e escala ao longo do tempo
    const an = { x: 0, y: 0, rot: 0, sx: 1, sy: 1 };
    for (const [prop, from, to, d, delay, grid, fromEnd] of s.anim || []) {
      const st = fromEnd ? dur - d - delay : delay;
      const v = from + (to - from) * Math.max(0, Math.min(1, (t - st) / Math.max(1, d)));
      const u = grid ? G.cell : G.cell / 100;
      if (/position\.x$/.test(prop)) an.x += v * u;
      else if (/position\.y$/.test(prop)) an.y += v * u;
      else if (/alpha$/.test(prop)) alpha *= Math.max(0, Math.min(1, v));
      else if (/(rotation|angle)$/.test(prop)) an.rot += v;
      else if (/scale\.x$/.test(prop)) an.sx *= v;
      else if (/scale\.y$/.test(prop)) an.sy *= v;
    }
    const tpl = s.file?.tpl || [100, 0, 0];
    const f0 = G.cell / (tpl[0] || 100);
    const sc = [(s.scale || [1, 1])[0] * an.sx, (s.scale || [1, 1])[1] * an.sy];
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.filter = cssFilter(s);
    const B = f.to ? scr(f.to, f.plan) : null;
    if (B) {
      // esticado da origem ao alvo: o gabarito do JB2A diz onde o efeito começa e termina dentro do vídeo
      const D = Math.max(8, Math.hypot(B[0] - A[0], B[1] - A[1])), ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
      let use = vw - (tpl[1] || 0) - (tpl[2] || 0);
      if (use < vw * 0.2) use = vw;
      const sx = D / use, sy = Math.min(Math.max(sx, f0 * 0.6), f0 * 1.7) * sc[1] * k;
      ctx.translate(A[0], A[1]); ctx.rotate(ang);
      if (s.mirrorY) ctx.scale(1, -1);
      ctx.drawImage(el, -(tpl[1] || 0) * sx, (-vh * sy) / 2, vw * sx, vh * sy);
    } else {
      let C = [A[0] + an.x, A[1] + an.y], ang = (an.rot * Math.PI) / 180;
      const M = f.move ? scr(f.move, f.plan) : null;
      if (M) {
        const fa = fpt(f.at, f.plan), fm = fpt(f.move, f.plan);
        const travel = s.speed && fa && fm ? (Math.hypot(fm[0] - fa[0], fm[1] - fa[1]) / s.speed) * 1000 : dur;
        const p = Math.min(1, t / Math.max(1, travel));
        C = [A[0] + (M[0] - A[0]) * p, A[1] + (M[1] - A[1]) * p];
        ang = Math.atan2(M[1] - A[1], M[0] - A[0]);
      }
      const R = f.rotTo ? scr(f.rotTo, f.plan) : null;
      if (R) ang = Math.atan2(R[1] - C[1], R[0] - C[0]);
      if (s.randRot) ang += f.rr;
      if (s.rot) ang -= (s.rot * Math.PI) / 180;
      let w, h;
      if (s.toObj) {
        const tk = f.at.t ? f.plan.tok[f.at.t] : null;
        w = (tk ? tk.size : 1) * G.cell * s.toObj * k; h = w * (vh / vw);
      } else if (s.sizePx) {
        const u = s.sizePx[2] ? G.cell : G.cell / 100;
        w = s.sizePx[0] * u; h = s.sizePx[1] * u;
        if (!w) w = h * (vw / vh);
        if (!h) h = w * (vh / vw);
        w *= k; h *= k;
      } else { w = vw * f0 * sc[0] * k; h = vh * f0 * sc[1] * k; }
      ctx.translate(C[0], C[1]);
      if (s.below && G.iso && !M) ctx.scale(1, 0.6); // marcas no chão ficam deitadas na visão isométrica
      ctx.rotate(ang);
      if (s.mirrorX) ctx.scale(-1, 1);
      if (s.mirrorY) ctx.scale(1, -1);
      const so = s.sOff ? [s.sOff[0] * (s.sOff[2] ? G.cell : G.cell / 100), s.sOff[1] * (s.sOff[2] ? G.cell : G.cell / 100)] : [0, 0];
      ctx.drawImage(el, -w / 2 + so[0], -h / 2 + so[1], w, h);
    }
    ctx.restore();
  }
  ctx.filter = 'none';
  return true;
}

// ------------------------------------------------------------------ entradas
/** Ataque de arma (ou tech). Devolve o instante aproximado do impacto (ms), ou 0 se não houver macro. */
export function lwfxAttack(w, { from, to, hit }) {
  if (!lwfxReady() || !to || !from) return 0;
  const p = macroForWeapon(w || {});
  if (!p) return 0;
  runMacro(p, from, [to], hit ? [] : [to]);
  return 1000;
}
/** Lock On com a macro "LockOn" do módulo. */
export function lwfxLock(from, to) {
  const p = lwfxReady() && macroPath(L.map.mw_blackspot_targeting_laser || 'LockOn');
  if (!p || !from || !to) return false;
  runMacro(p, from, [to], []);
  return true;
}
/** Efeitos sem arma (Overcharge, Estabilizar, tabelas de Estrutura/Superaquecimento) num token. */
export function lwfxKey(key, tok) {
  const p = lwfxReady() && macroPath(L.map[key]);
  if (!p || !viewScene()?.tokens[tok]) return false;
  runMacro(p, tok, [], []);
  return true;
}
function tableKey(m) {
  const r = m.roll, rem = +m.meta.remaining || 0;
  const ones = (r.dice || []).filter((d) => d.v === 1).length, v = r.total;
  if (m.meta.table === 'structure') return ones >= 2 ? 'lwfx_structure_crushing_hit' : v >= 5 ? 'lwfx_structure_glancing_blow' : v >= 2 ? 'lwfx_structure_system_trauma' : `lwfx_structure_direct_hit_${Math.max(1, Math.min(3, rem))}`;
  return ones >= 2 ? 'lwfx_overheat_irreversible_meltdown' : v >= 5 ? 'lwfx_overheat_emergency_shunt' : v >= 2 ? 'lwfx_overheat_destabilized_power_plant' : `lwfx_overheat_meltdown_${Math.max(1, Math.min(3, rem))}`;
}
const FXKEY = { 'lwfx:oc': 'lwfx_overcharge', 'lwfx:stab': 'lwfx_stabilize' };

export function initLwfx(redraw) {
  redrawFn = redraw;
  on('reset', () => { if (isLancer()) loadLwfx(true); });
  on('chat', (m) => { if (lwfxReady() && m.meta?.table && m.meta.tok && m.roll && m.meta.scene === viewScene()?.id) lwfxKey(tableKey(m), m.meta.tok); });
  on('fx', (m) => { if (FXKEY[m.kind] && m.scene === viewScene()?.id) lwfxKey(FXKEY[m.kind], m.from); });
}

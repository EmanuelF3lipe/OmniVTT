// LANCER — sandbox das macros do "Lancer Weapon FX" (módulo do Foundry, baixado pelo anfitrião em data/fx/lwfx).
// Cada macro roda num Worker novo, sem rede e sem página: um "Sequencer" de mentira grava o que ela pede
// (efeito, som, espera, alvo, escala, atraso…) e devolve esse roteiro para o lwfx.js tocar no mapa.
// Coordenadas no padrão do Foundry: 100 px por quadrado, x/y do token = canto superior esquerdo.
'use strict';
const send = self.postMessage.bind(self);
let started = false;
self.addEventListener('message', (ev) => {
  if (started) return; // um Worker por macro
  started = true;
  run(ev.data).then((plays) => send({ ok: true, plays }), (e) => send({ ok: false, err: String(e?.message || e), plays: PLAYS }));
});

// --------------------------------------------------------------- sem rede, sem armazenamento
(function lock() {
  const KEYS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts', 'Worker', 'SharedWorker', 'indexedDB', 'caches', 'BroadcastChannel', 'RTCPeerConnection', 'Request', 'navigator'];
  for (let o = self; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
    for (const k of KEYS) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      try { delete o[k]; } catch { /* segue */ }
      try { if (k in o) Object.defineProperty(o, k, { value: undefined, configurable: false, writable: false }); } catch { /* segue */ }
    }
  }
})();

// --------------------------------------------------------------- banco de nomes do JB2A
let DB = {};
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const realKeys = (o) => Object.keys(o).filter((k) => !k.startsWith('_'));
const isFt = (k) => /^\d+ft$/.test(k);
const jb2aUrl = (p) => (typeof p === 'string' && p.includes('/JB2A_DnD5e/Library/') ? '/packs/jb2a/' + p.split('/JB2A_DnD5e/Library/')[1] : null);
const modUrl = (p) => '/packs/lwfx/' + String(p).replace(/^modules\/lancer-weapon-fx\//, '').replace(/[^A-Za-z0-9_./-]/g, '_');
function leaf(n) {
  if (typeof n === 'string') return jb2aUrl(n);
  if (Array.isArray(n)) return n.length ? leaf(pickOne(n)) : null;
  return null;
}
function finish(node, tpl) {
  for (let i = 0; i < 12 && node && typeof node === 'object' && !Array.isArray(node); i++) {
    if (node._template) tpl = node._template;
    const ks = realKeys(node);
    if (!ks.length) return null;
    if (ks.every(isFt)) {
      const ft = {};
      for (const k of ks) { const u = leaf(node[k]); if (u) ft[k] = u; }
      return { ft, tpl };
    }
    node = node[pickOne(ks)];
  }
  const u = leaf(node);
  return u ? { src: u, tpl } : null;
}
function walk(path) {
  let node = DB, tpl = DB._template;
  for (const part of path.split('.').slice(1)) {
    if (node == null) return null;
    if (typeof node === 'object' && !Array.isArray(node) && node._template) tpl = node._template;
    node = Array.isArray(node) ? node[+part] : node[part];
  }
  return { node, tpl };
}
/** Arquivo pedido pela macro → { src } ou { ft: {'05ft': url, …} }, mais o gabarito [grade, início, fim] do JB2A. */
function resolveFile(f) {
  if (Array.isArray(f)) f = pickOne(f);
  if (typeof f !== 'string') return null;
  if (f.startsWith('modules/lancer-weapon-fx/')) return { src: modUrl(f), tpl: null };
  if (!f.startsWith('jb2a.')) return null;
  const w = walk(f);
  if (!w || w.node == null) return null;
  const r = finish(w.node, w.tpl);
  if (!r) return null;
  const T = (DB._templates || {})[r.tpl];
  return { ...r, tpl: Array.isArray(T) ? T : null };
}
function pathsUnder(path) {
  const w = walk(path);
  return w?.node && typeof w.node === 'object' && !Array.isArray(w.node) ? realKeys(w.node) : [];
}

// --------------------------------------------------------------- tokens e locais
let CTX = null;
const TOK = new Map();
function tokStub(t) {
  if (!t) return null;
  const px = { x: t.x * 100, y: t.y * 100 }, w = t.size * 100;
  const noop = async () => {};
  const doc = { id: t.id, _id: t.id, x: px.x, y: px.y, width: t.size, height: t.size, elevation: t.elev || 0, name: t.name, flags: {}, texture: { scaleX: 1, scaleY: 1 }, update: noop, getFlag: () => undefined, setFlag: noop };
  const o = {
    __tok: t.id, id: t.id, name: t.name, x: px.x, y: px.y, w, h: w, width: w, height: w, position: { ...px }, center: { x: px.x + w / 2, y: px.y + w / 2 },
    document: doc, actor: { id: t.actor, name: t.name, type: t.kind, system: { overcharge: t.overcharge || 0, heat: { value: t.heat || 0 }, hp: { value: t.hp || 0 } } },
    update: noop, getCenterPoint: () => ({ x: px.x + w / 2, y: px.y + w / 2 }),
  };
  TOK.set(t.id, o);
  return o;
}
/** Local pedido pela macro → { t: id } | { p: [x, y] } | { n: nome }. */
function loc(v) {
  if (v == null) return null;
  if (typeof v === 'string') return TOK.has(v) ? { t: v } : { n: v };
  if (Array.isArray(v)) return loc(v[0]);
  if (typeof v === 'object') {
    if (v.__tok) return { t: v.__tok };
    if (v.object?.__tok) return { t: v.object.__tok };
    if (Number.isFinite(+v.x) && Number.isFinite(+v.y)) return { p: [+v.x, +v.y] };
    if (v.center && Number.isFinite(+v.center.x)) return { p: [+v.center.x, +v.center.y] };
  }
  return null;
}
const locOpts = (o) => (o && typeof o === 'object' ? { ro: +o.randomOffset || 0, grid: !!o.gridUnits, off: o.offset && Number.isFinite(+o.offset.x) ? [+o.offset.x, +o.offset.y || 0] : null, local: !!o.local } : {});

// --------------------------------------------------------------- Sequencer de mentira
const PLAYS = [];
let T0 = 0;
/** Objeto que aceita qualquer método encadeado sem fazer nada (para o que o mapa não reproduz). */
function chainProxy(target) {
  const p = new Proxy(target, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'then') return undefined;
      return () => p;
    },
  });
  return p;
}
const mins = (a, b) => (b === undefined ? [+a || 0, +a || 0] : [+a || 0, +b || 0]);
function section(seq, kind) {
  const r = { k: kind };
  seq._list.push(r);
  const api = {
    file(f) { r.file = resolveFile(f); r.raw = String(Array.isArray(f) ? f[0] : f).slice(0, 120); return P; },
    atLocation(v, o) { r.at = loc(v); r.atO = locOpts(o); return P; },
    attachTo(v, o) { if (!r.at) { r.at = loc(v); r.atO = locOpts(o); } return P; },
    stretchTo(v, o) { r.to = loc(v); r.toO = locOpts(o); return P; },
    moveTowards(v, o) { r.move = loc(v); r.moveO = locOpts(o); return P; },
    rotateTowards(v, o) { r.rotTo = loc(v); r.rotO = locOpts(o); return P; },
    moveSpeed(v) { r.speed = +v || 0; return P; },
    missed(b = true) { r.missed = !!b; return P; },
    name(n) { r.name = String(n); return P; },
    delay(a, b) { r.delay = mins(a, b); return P; },
    waitUntilFinished(off = 0, max) { r.wait = max === undefined ? +off || 0 : rnd(+off || 0, +max || 0); return P; },
    repeats(n, a = 0, b) { r.rep = [Math.min(30, Math.max(1, +n || 1)), ...mins(a, b)]; return P; },
    scale(a, b) { if (typeof a === 'object' && a) r.scale = [+a.x || 1, +a.y || +a.x || 1]; else { const v = b === undefined ? +a : rnd(+a, +b); r.scale = [v || 1, v || 1]; } return P; },
    scaleToObject(s = 1, o) { r.toObj = +s || 1; r.toObjUni = !!o?.uniform; return P; },
    size(v, o) { if (typeof v === 'number') r.sizePx = [v, v, !!o?.gridUnits]; else if (v) r.sizePx = [+v.width || 0, +v.height || 0, !!o?.gridUnits]; return P; },
    scaleIn(s, ms) { r.scaleIn = [typeof s === 'object' ? +s.x || 0 : +s || 0, +ms || 0]; return P; },
    scaleOut(s, ms) { r.scaleOut = [typeof s === 'object' ? +s.x || 0 : +s || 0, +ms || 0]; return P; },
    fadeIn(ms) { r.fadeIn = +ms || 0; return P; },
    fadeOut(ms) { r.fadeOut = +ms || 0; return P; },
    fadeInAudio(ms) { r.fadeIn = +ms || 0; return P; },
    fadeOutAudio(ms) { r.fadeOut = +ms || 0; return P; },
    opacity(v) { r.opacity = Math.max(0, Math.min(1, +v)); return P; },
    volume(v) { r.vol = Math.max(0, Math.min(2, +v || 0)); return P; },
    playbackRate(v) { r.rate = Math.max(0.1, Math.min(4, +v || 1)); return P; },
    duration(ms) { r.dur = +ms || 0; return P; },
    startTime(ms) { r.start = +ms || 0; return P; },
    startTimePerc(p) { r.startPerc = +p || 0; return P; },
    endTime(ms) { r.end = +ms || 0; return P; },
    timeRange(a, b) { r.start = +a || 0; r.end = +b || 0; return P; },
    rotate(d) { r.rot = (r.rot || 0) + (+d || 0); return P; },
    spriteRotation(d) { r.rot = (r.rot || 0) + (+d || 0); return P; },
    randomRotation() { r.randRot = true; return P; },
    randomSpriteRotation() { r.randRot = true; return P; },
    mirrorX(b = true) { r.mirrorX = !!b; return P; },
    mirrorY(b = true) { r.mirrorY = !!b; return P; },
    randomizeMirrorY() { r.mirrorY = Math.random() < 0.5; return P; },
    spriteOffset(o, opt) { if (o) r.sOff = [+o.x || 0, +o.y || 0, !!opt?.gridUnits]; return P; },
    filter(type, o = {}) { (r.filters ||= []).push([String(type), { ...o }]); return P; },
    tint(c) { r.tint = typeof c === 'string' ? c : null; return P; },
    belowTokens(b = true) { r.below = !!b; return P; },
    playIf(v) { let ok = v; try { if (typeof v === 'function') ok = v(); } catch { ok = false; } if (!ok) r.skip = true; return P; },
    persist(b = true) { r.persist = !!b; return P; },
    noLoop(b = true) { r.noLoop = !!b; return P; },
    shake(o = {}) { r.shake = [+o.duration || 300, +o.strength || 10]; return P; },
    animateProperty(target, prop, o = {}) { (r.anim ||= []).push([String(prop), +o.from || 0, +o.to || 0, +o.duration || 0, +o.delay || 0, !!o.gridUnits, !!o.fromEnd]); return P; },
    // encadeia de volta para a sequência
    effect() { return seq.effect(); }, sound() { return seq.sound(); }, wait(a, b) { return seq.wait(a, b); },
    thenDo(fn) { return seq.thenDo(fn); }, play() { return seq.play(); }, canvasPan() { return seq.canvasPan(); },
    addSequence(s) { return seq.addSequence(s); }, macro() { return seq.macro(); }, animation() { return seq.animation(); },
  };
  const P = chainProxy(api);
  return P;
}
class Sequence {
  constructor() { this._list = []; return chainProxy(this); }
  effect(f) { const s = section(this, 'e'); if (typeof f === 'string') s.file(f); return s; }
  sound(f) { const s = section(this, 's'); if (typeof f === 'string') s.file(f); return s; }
  canvasPan() { return section(this, 'pan'); }
  animation() { return section(this, 'x'); }
  macro() { return section(this, 'x'); }
  wait(a, b) { this._list.push({ k: 'w', ms: mins(a, b) }); return this; }
  thenDo(fn) { try { const r = fn?.(); if (r?.catch) r.catch(() => {}); } catch { /* segue */ } return this; }
  addSequence(s) { if (s?._list) this._list.push(...s._list); return this; }
  async play() {
    PLAYS.push({ at: Date.now() - T0, list: this._list.filter((x) => x.k !== 'x') });
    return this;
  }
  preset() { return this; }
}

const noop = () => {};
const anyObj = () => chainProxy(Object.assign(noop, {}));
function lwfxApi() {
  return {
    getMacroVariables: () => ({ sourceToken: TOK.get(CTX.source?.id) || null, targetTokens: CTX.targets.map((t) => TOK.get(t.id)), targetsMissed: new Set(CTX.missed) }),
    getEffectVolume: (v) => +v || 0,
    isEffectIgnoreFogOfWar: () => false,
    isEffectIgnoreLightingColoration: () => false,
    getTargetLocationsFromTokenGroup(tokens, n) {
      const pts = (tokens || []).map((t) => t.center);
      if (!pts.length) return [];
      n = Math.max(1, Math.min(+n || 1, pts.length));
      // k-médias simples (o módulo usa o algoritmo de Lloyd)
      let cs = pts.slice(0, n).map((p) => ({ ...p }));
      for (let it = 0; it < 8; it++) {
        const acc = cs.map(() => ({ x: 0, y: 0, k: 0 }));
        for (const p of pts) { let bi = 0, bd = Infinity; cs.forEach((c, i) => { const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2; if (d < bd) { bd = d; bi = i; } }); acc[bi].x += p.x; acc[bi].y += p.y; acc[bi].k++; }
        cs = cs.map((c, i) => (acc[i].k ? { x: acc[i].x / acc[i].k, y: acc[i].y / acc[i].k } : c));
      }
      return cs;
    },
    getSequencerPathVariant(p) { const u = pathsUnder(p); return u.length ? `${p}.${pickOne(u)}` : p; },
    euclideanDistance: (a, b) => Math.hypot((a?.x || 0) - (b?.x || 0), (a?.y || 0) - (b?.y || 0)),
  };
}

async function run(msg) {
  CTX = msg.ctx;
  // banco do JB2A: o arquivo é um módulo que monta um objeto; aqui vira uma função comum
  try {
    const src = String(msg.db || '').replace(/export\s+async\s+function/g, 'async function').replace(/export\s*\{[^}]*\}\s*;?/g, '');
    const f = new Function(`${src}\nreturn (async () => { await jb2aFreeDatabase(''); return freeDatabase; })();`);
    DB = (await f()) || {};
  } catch { DB = {}; }
  for (const t of [CTX.source, ...CTX.targets]) if (t) tokStub(t);
  const grid = { size: 100, sizeX: 100, sizeY: 100, distance: 5, getSnappedPosition: (x, y) => ({ x: Math.round(x / 100) * 100, y: Math.round(y / 100) * 100 }), measurePath: (w) => ({ distance: w?.length > 1 ? Math.hypot(w[1].x - w[0].x, w[1].y - w[0].y) / 20 : 0 }), getCenterPoint: (p) => ({ x: Math.floor(p.x / 100) * 100 + 50, y: Math.floor(p.y / 100) * 100 + 50 }) };
  const tokensLayer = { get: (id) => TOK.get(id) || null, placeables: [...TOK.values()], controlled: CTX.source ? [TOK.get(CTX.source.id)] : [] };
  const canvas = chainProxy({ grid, dimensions: { size: 100, distance: 5, width: 10000, height: 10000 }, tokens: tokensLayer, scene: chainProxy({ id: 'cena', tokens: { get: (id) => TOK.get(id)?.document } }), stage: chainProxy({ scale: { x: 1, y: 1 }, worldTransform: { tx: 0, ty: 0 } }) });
  const api = lwfxApi();
  const game = chainProxy({
    modules: { get: (id) => (id === 'lancer-weapon-fx' ? { active: true, api } : { active: false, api: {} }) },
    settings: { get: () => undefined },
    user: { id: 'u', isGM: true, targets: Object.assign(new Set(CTX.targets.map((t) => TOK.get(t.id))), { first() { return [...this][0]; } }) },
    combat: null, i18n: { localize: (s) => s, format: (s) => s }, lancer: anyObj(),
  });
  const Sequencer = chainProxy({
    Preloader: { preloadForClients: async () => true, preload: async () => true },
    Helpers: { random_float_between: (a, b) => rnd(+a, +b), random_int_between: (a, b) => Math.floor(rnd(+a, +b)), wait: () => Promise.resolve() },
    Database: { getEntry: (p) => { const r = resolveFile(p); return r ? { file: r.src || Object.values(r.ft || {})[0], template: r.tpl } : false; }, getPathsUnder: pathsUnder, entryExists: (p) => !!resolveFile(p) },
    EffectManager: { endEffects: async () => {}, getEffects: () => [] },
  });
  const ui = chainProxy({ notifications: { info: noop, warn: noop, error: noop } });
  const Hooks = chainProxy({ on: noop, once: noop, off: noop, call: noop, callAll: noop });
  const macroThis = { flags: {}, name: CTX.name || '' };
  const token = TOK.get(CTX.source?.id) || null;
  const g = { game, canvas, Sequence, Sequencer, ui, Hooks, token, PIXI: anyObj(), warpgate: anyObj(), ChatMessage: anyObj(), foundry: anyObj(), CONFIG: anyObj(), Ray: class { constructor(a, b) { this.A = a; this.B = b; this.distance = Math.hypot(b.x - a.x, b.y - a.y); this.angle = Math.atan2(b.y - a.y, b.x - a.x); } } };
  const names = Object.keys(g);
  T0 = Date.now();
  const fn = new Function(...names, `return (async function () {\n${msg.code}\n}).call(this);`);
  await Promise.race([fn.call(macroThis, ...names.map((k) => g[k])), new Promise((r) => setTimeout(r, 2500))]);
  return PLAYS;
}

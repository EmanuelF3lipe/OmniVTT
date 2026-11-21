// D&D 5e — animações do JB2A ("Jules&Ben's Animated Assets", CC BY-NC-SA 4.0) com os sons do PSFX ("Peri's Sound
// Effects", licença própria não comercial). Os dois pacotes ficam no computador do anfitrião (data/fx/jb2a e
// data/sfx/psfx, fora do programa) e são servidos em /packs/jb2a e /packs/psfx.
// Cada evento do chat escolhe um vídeo e um som pelo nome: a pasta da magia (Fireball, Cure Wounds…), a arma do
// ataque, o tipo de dano e a condição. Sem a pasta da magia, usa o círculo da escola e um efeito genérico na cor do
// dano. Todos os clientes tocam o mesmo efeito, porque cada um reage à mesma mensagem do chat.
import { S, on, viewScene } from './net.js';
import { modOn } from './modules.js';
import { get, ensureData } from './dnd-data.js';
import { OPT } from './fx.js';

const LIB = { list: [], snd: [], loading: null };
const fx = [];
const PX = 200; // o JB2A desenha 200 px por quadrado de 5 pés

const letters = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const isDND = () => S.world?.system === 'dnd';
const isCPR = () => S.world?.system === 'cyberpunk';
const isLancer = () => (S.world?.system || 'lancer') === 'lancer';
const isDA = () => S.world?.system === 'dragonage';
/** Os pacotes valem no D&D, no Cyberpunk RED, no LANCER e no Dragon Age (cada um com o seu módulo). */
const enabled = () => ((isDND() && modOn('jb2a-dnd')) || (isCPR() && modOn('jb2a-cpr')) || (isLancer() && modOn('jb2a')) || (isDA() && modOn('jb2a-da'))) && (LIB.list.length > 0 || LIB.snd.length > 0);

function parse(p) {
  const f = p.slice(p.lastIndexOf('/') + 1);
  const lf = f.toLowerCase();
  const dim = f.match(/_(\d+)x(\d+)\.webm$/i);
  const one = f.match(/_(\d+)\.webm$/);
  const w = dim ? +dim[1] : one ? +one[1] : 400, h = dim ? +dim[2] : w;
  return { p, dir: p.slice(0, p.lastIndexOf('/')), lf, w, h, ft: +(f.match(/_(\d+)ft_/i)?.[1] || 0), loop: /loop/i.test(f) && !/complete/i.test(f) };
}
function parseS(p) {
  const lf = p.slice(p.lastIndexOf('/') + 1).toLowerCase();
  return { p, dir: p.slice(0, p.lastIndexOf('/')), lf, ft: +(p.match(/(\d+)ft/i)?.[1] || 0), loop: /loop/.test(lf) };
}
/** Listas de vídeos e sons instalados (o servidor responde com o que há nas pastas dos pacotes). */
export function loadJb2a(force = false) {
  if (LIB.loading && !force) return LIB.loading;
  const list = async (n) => { try { return (await (await fetch(`/api/pack/${n}?list=1`)).json()).files || []; } catch { return []; } };
  LIB.loading = (async () => {
    const [v, s] = await Promise.all([list('jb2a'), list('psfx')]);
    LIB.list = v.map(parse);
    LIB.snd = s.map(parseS);
  })();
  return LIB.loading;
}
export const jb2aCount = () => LIB.list.length;

// ----------------------------------------------------------------- escolha do vídeo e do som
const COLOR = {
  fire: ['orange', 'red', 'orangeyellow', 'yellow'], cold: ['blue', 'white', 'bluewhite'], lightning: ['blue', 'bluepurple', 'purple', 'bluewhite'],
  acid: ['green', 'greenyellow', 'yellow'], poison: ['green', 'purple', 'greenyellow'], necrotic: ['green', 'purple', 'dark', 'black', 'darkpurple'],
  radiant: ['yellow', 'blueyellow', 'white', 'orangeyellow', 'orange'], force: ['purple', 'bluepurple', 'blue', 'pinkpurple'], thunder: ['blue', 'bluewhite', 'white', 'grey'],
  psychic: ['pink', 'pinkpurple', 'purple'], healing: ['green', 'blue', 'yellow'], slashing: ['white', 'grey'], piercing: ['white', 'grey'], bludgeoning: ['white', 'grey'],
};
/** Melhor item da lista que passa no filtro (cor, distância, palavras desejadas/evitadas); empate = sorteio. */
function best(list, filter, o = {}) {
  const L = list.filter(filter);
  if (!L.length) return null;
  const col = o.color ? COLOR[o.color] || [o.color] : null;
  const score = (c) => {
    let s = 0;
    if (c.loop && !o.loop) s -= 30;
    for (const w of o.want || []) if (c.lf.includes(w)) s += 10;
    for (const w of o.avoid || []) if (c.lf.includes(w)) s -= 25;
    if (c.lf.includes('_regular_')) s += 2;
    if (col) { const i = col.findIndex((k) => c.lf.includes(`_${k}_`)); if (i >= 0) s += 12 - i; }
    if (o.ft) s -= c.ft >= o.ft ? (c.ft - o.ft) / 10 : 40 + (o.ft - c.ft);
    if (c.w) s += Math.min(c.w, 800) / 400;
    return s;
  };
  const sc = L.map((c) => [score(c), c]).sort((a, b) => b[0] - a[0]);
  const top = sc.filter((x) => x[0] >= sc[0][0] - 0.2);
  return top[Math.floor(Math.random() * top.length)][1];
}
const pick = (filter, o) => best(LIB.list, filter, o);
const sPick = (filter, o) => best(LIB.snd, filter, o);

/** Pasta de uma magia ou característica no JB2A ("Fire Bolt" → Cantrip/Fire_Bolt/). */
function spellDir(name) {
  const k = letters(name);
  if (!k) return null;
  const c = LIB.list.find((x) => /^(Cantrip|\d\w*_Level)\//.test(x.p) && letters(x.p.split('/')[1]) === k);
  return c ? c.p.split('/').slice(0, 2).join('/') + '/' : null;
}
/** Pasta de uma magia ou característica no PSFX ("Fire Bolt" → cantrips/fire-bolt/, "Shield" → …/shield-spell/). */
function soundDir(name) {
  const k = letters(name);
  if (!k) return null;
  const c = LIB.snd.find((x) => /^(cantrips|\d\w*-level-spells|class-features)\//.test(x.p) && [k, k + 'spell'].includes(letters(x.p.split('/')[1])));
  return c ? c.p.split('/').slice(0, 2).join('/') + '/' : null;
}
const inDir = (d) => (c) => !!d && c.p.startsWith(d);
const isRanged = (c) => c.ft > 0 && c.w >= c.h * 1.4;

// ----------------------------------------------------------------- reprodução
function video(c, loop = false) {
  const v = document.createElement('video');
  v.src = `/packs/jb2a/${c.p}`; v.muted = true; v.playsInline = true; v.loop = loop; v.preload = 'auto';
  v.play().catch(() => {});
  return v;
}
/** Toca um som do PSFX (respeita "Sons" e o volume das opções da mesa). */
function sound(c, delay = 0, vol = 1, rate = 1) {
  if (!c || !OPT.sound) return;
  const go = () => { const a = new Audio(`/packs/psfx/${c.p}`); a.volume = Math.max(0, Math.min(1, (OPT.vol ?? 0.5) * vol * 1.6)); if (rate !== 1) { a.preservesPitch = false; a.playbackRate = rate; } a.play().catch(() => {}); };
  if (delay) setTimeout(go, delay); else go();
}
let redrawFn = null;
/** Toca um vídeo. o: { mode: 'proj'|'line'|'cone'|'melee'|'at', from, to (tokens), pt/apex [u, v] (mapa), dir, cells, ground, miss, then, snd } */
function play(c, o = {}) {
  if (o.snd) sound(o.snd, o.sndDelay || 0, o.vol || 1, o.rate || 1);
  if (!c) { if (o.then) setTimeout(o.then, 600); return; }
  fx.push({ c, v: video(c), t0: performance.now(), ...o });
  redrawFn?.();
}
const tokSize = (id) => Math.max(1, +viewScene()?.tokens[id]?.size || 1);

/** Desenha as animações (chamado pelo mapa). G = { iso, cell (unidades por quadrado), mpt(u, v) → [x, y] }. */
export function drawDndFx(ctx, pos, now, G) {
  if (!fx.length && !loopsOn()) return false;
  const k = G.cell / PX;
  const mid = (p) => [p.X, (p.Y + p.top) / 2];
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i], v = f.v, t = now - f.t0;
    const dur = (Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 2.5) * 1000;
    if (v.error || v.ended || t > Math.min(9000, dur + 600)) {
      fx.splice(i, 1);
      if (f.then && !f.fired) { f.fired = true; f.then(); }
      continue;
    }
    if (f.then && !f.fired && t >= dur * (f.thenAt || 0.92)) { f.fired = true; f.then(); }
    if (v.readyState < 2) continue;
    ctx.filter = f.hue ? `hue-rotate(${f.hue}deg) saturate(1.25)` : 'none';
    const P = (id) => { const p = pos.get(id); return p ? mid(p) : null; };
    const A = f.from ? P(f.from) : f.apex ? G.mpt(...f.apex) : null;
    let B = f.to ? P(f.to) : f.pt ? G.mpt(...f.pt) : null;
    if (f.mode === 'cone' || f.mode === 'line') {
      if (!A) continue;
      const len = (f.cells || 3) * G.cell;
      const E = f.aim ? P(f.aim) || [A[0] + 1, A[1]] : f.apex ? G.mpt(f.apex[0] + Math.cos(f.dir || 0), f.apex[1] + Math.sin(f.dir || 0)) : [A[0] + 1, A[1]];
      const ang = Math.atan2(E[1] - A[1], E[0] - A[0]);
      ctx.save(); ctx.translate(A[0], A[1]); ctx.rotate(ang);
      if (f.mode === 'cone') ctx.drawImage(v, 0, -len / 2, len, len);
      else { const sy = Math.max(k, (len / f.c.w) * 0.9); ctx.drawImage(v, 0, -f.c.h * sy / 2, len, f.c.h * sy); }
      ctx.restore();
      continue;
    }
    if (f.mode === 'proj' || f.mode === 'melee') {
      if (!A || !B) continue;
      if (f.miss) B = [B[0] + 30, B[1] - 24];
      if (f.off) B = [B[0] + f.off[0], B[1] + f.off[1]];
      const ang = Math.atan2(B[1] - A[1], B[0] - A[0]), D = Math.max(8, Math.hypot(B[0] - A[0], B[1] - A[1]));
      ctx.save(); ctx.translate(A[0], A[1]); ctx.rotate(ang);
      if (f.mode === 'proj') {
        const sx = D / Math.max(200, f.c.w - 400), sy = Math.min(Math.max(k, sx * 0.5), k * 1.6);
        ctx.drawImage(v, -200 * sx, -f.c.h * sy / 2, f.c.w * sx, f.c.h * sy);
      } else {
        const sm = Math.max(k * 0.6, D / 400);
        ctx.drawImage(v, -260 * sm, -300 * sm, 800 * sm, 600 * sm);
      }
      ctx.restore();
      continue;
    }
    // 'at': centrado num token ou num ponto do mapa
    let C = B || A;
    if (!C) continue;
    if (f.off) C = [C[0] + f.off[0], C[1] + f.off[1]];
    const w = f.cells ? f.cells * G.cell * (f.pad || 1.15) : f.c.w * k * (f.scale || 1) * (f.to ? tokSize(f.to) : 1);
    const h = w * (f.c.h / f.c.w) * (f.ground && G.iso ? 0.55 : 1);
    ctx.save(); ctx.globalAlpha = f.alpha || 1;
    ctx.drawImage(v, C[0] - w / 2, C[1] - h / 2, w, h);
    ctx.restore();
  }
  ctx.filter = 'none';
  drawLoops(ctx, pos, G, k);
  return true;
}

// ----------------------------------------------------------------- efeitos contínuos
const LOOPS = { concentrating: { f: (c) => c.dir === 'Generic/Token_Border' && /circlespin/.test(c.lf), color: 'blue', scale: 0.55, alpha: 0.85 }, raging: { f: (c) => c.dir === 'Generic/Conditions/Boon01', color: 'red', scale: 0.4, alpha: 0.9 } };
const loopVids = new Map();
function loopsOn() {
  if (!enabled()) return false;
  const sc = viewScene();
  return !!sc && Object.values(sc.tokens).some((t) => (t.conds || []).some((c) => LOOPS[c]));
}
function drawLoops(ctx, pos, G, k) {
  if (!enabled()) return;
  const sc = viewScene();
  if (!sc) return;
  const seen = new Set();
  for (const t of Object.values(sc.tokens)) {
    const p = pos.get(t.id);
    if (!p) continue;
    for (const c of t.conds || []) {
      const L = LOOPS[c];
      if (!L) continue;
      const key = `${t.id}:${c}`;
      seen.add(key);
      let e = loopVids.get(key);
      if (!e) { const clip = pick(L.f, { color: L.color, loop: true }); if (!clip) continue; e = { c: clip, v: video(clip, true) }; loopVids.set(key, e); }
      if (e.v.readyState < 2) continue;
      const w = e.c.w * k * L.scale * tokSize(t.id) * 2, h = w * (e.c.h / e.c.w);
      ctx.save(); ctx.globalAlpha = L.alpha;
      ctx.drawImage(e.v, p.X - w / 2, (p.Y + p.top) / 2 - h / 2, w, h);
      ctx.restore();
    }
  }
  for (const [key, e] of loopVids) if (!seen.has(key)) { e.v.pause(); e.v.removeAttribute('src'); loopVids.delete(key); }
}

// ----------------------------------------------------------------- sons genéricos
/** Impacto mágico por tipo de dano (PSFX: impacts/magicaleffects/<tipo>). */
function sImpact(t) {
  const T = { fire: 'fire', cold: 'cold', lightning: 'lightning', thunder: 'lightning', necrotic: 'necrotic', psychic: 'psychic' };
  return sPick((c) => c.dir.startsWith(`impacts/magicaleffects/${T[t] || 'generic'}`)) || sPick((c) => c.dir.startsWith('impacts/magicaleffects/'));
}
/** Impacto físico (cortante/perfurante → slashing, concussão → bludgeoning). */
const sHit = (t) => sPick((c) => c.dir === `impacts/${t === 'bludgeoning' ? 'bludgeoning' : 'slashing'}/v1`);
const sSwoosh = (heavy, t) => sPick((c) => (COLOR[t] && ['cold', 'fire', 'lightning', 'necrotic', 'psychic'].includes(t) ? c.dir.startsWith(`weapon-swooshes/${t}/`) : c.dir.startsWith(`weapon-swooshes/${heavy ? 'heavy' : 'light'}/`)));
const sProjectile = (ft) => sPick((c) => c.dir === 'ranged-magic/generic/missile/001' && c.lf.includes('complete'), { ft });
const sBoon = () => sPick((c) => c.dir === 'conditions/boon');
const sOf = (dir, o) => sPick((c) => c.dir.startsWith(dir), o);
/** Som de uma pasta de magia do PSFX para um papel (projétil, explosão, conjurador, alvo…). */
function sSpell(name, role, ft) {
  const d = soundDir(name);
  if (!d) return null;
  const R = {
    proj: { want: ['beam', 'missile', 'bolt', 'ray', 'blast'], avoid: ['explosion', 'target', 'outro'] },
    boom: { want: ['explosion', 'target', 'impact', 'strike', 'primary'], avoid: ['beam', 'caster', 'outro', 'cast/'] },
    caster: { want: ['caster', 'cast', 'intro'], avoid: ['target', 'outro'] },
    target: { want: ['target', 'complete', 'intro'], avoid: ['caster', 'outro', 'loop'] },
    any: { want: ['complete', 'intro', '001'], avoid: ['outro', 'loop', 'persist'] },
  }[role] || {};
  return sPick(inDir(d), { ...R, ft });
}

// ----------------------------------------------------------------- escolhas por evento
const SCHOOL = { abjuration: 'abjuration', conjuration: 'conjuration', divination: 'divination', enchantment: 'enchantment', evocation: 'evocation', illusion: 'illusion', necromancy: 'necromancy', transmutation: 'transmutation' };
/** Círculo mágico da escola sob o conjurador, com o som do círculo. */
function castCircle(sp, from) {
  const s = SCHOOL[String(sp?.school || '').toLowerCase()];
  if (!s || !from) return;
  const snd = sPick((c) => c.dir === 'magic-signs/circles/v1' && c.lf.startsWith(`${s}-magic-sign-circle-complete`)) || sOf('casting/generic');
  play(pick((c) => c.dir === 'Generic/Magic_Signs' && c.lf.startsWith(`${s}circlecomplete`)), { mode: 'at', to: from, scale: 0.5, ground: true, alpha: 0.9, snd });
}
/** Vídeos de impacto genéricos por tipo de dano (no alvo). */
function impactFor(t) {
  const T = {
    fire: (c) => c.dir === 'Generic/Explosion' || c.lf.startsWith('impactfire'), cold: (c) => /frostimpact|impacticeshard|snowflakeburst/.test(c.lf),
    lightning: (c) => c.dir === 'Generic/Lightning' && /lightningstrike|staticelectricity/.test(c.lf), thunder: (c) => c.dir === 'Generic/Template/Circle/OutPulse',
    acid: (c) => c.dir.startsWith('Generic/Liquid') && /splash|blob/.test(c.lf), poison: (c) => /markerpoison/.test(c.lf),
    necrotic: (c) => c.dir === 'Generic/Conditions/Curse01', radiant: (c) => c.dir === 'Generic/Conditions/Boon01', psychic: (c) => c.dir === 'Generic/Conditions/Curse01',
    force: (c) => c.dir.startsWith('Generic/Impact') && /^impact_/.test(c.lf),
  };
  return T[t] || ((c) => c.dir.startsWith('Generic/Impact') && /^impact_/.test(c.lf));
}
const genericBolt = () => (c) => c.dir.startsWith('Generic/RangedSpell/Missile/001') && !c.dir.endsWith('Cast') && !c.dir.endsWith('Hit') && !c.lf.includes('missileonly');

/** Ataque de magia (Fire Bolt, Guiding Bolt, Eldritch Blast…): projétil do conjurador ao alvo. */
function spellAttack(sp, from, to, hit, dist) {
  const t = sp.dmg?.[0]?.t;
  const d = spellDir(sp.name);
  const ft = Math.max(5, dist || 30);
  const sProj = sSpell(sp.name, 'proj', ft) || sProjectile(ft);
  const proj = d && pick((c) => inDir(d)(c) && isRanged(c), { ft, color: t });
  if (proj) return play(proj, { mode: 'proj', from, to, miss: !hit, snd: sProj, then: hit ? () => afterHit(sp, d, to) : null });
  const own = d && pick((c) => inDir(d)(c) && !isRanged(c), { want: ['complete', 'attack', 'intro'], avoid: ['outro'], color: t });
  if (sp.atk === 'melee' && own) return play(own, { mode: 'at', to, scale: 0.6, snd: sSpell(sp.name, 'any') || sImpact(t) });
  if (sp.atk === 'melee') return play(pick((c) => c.dir.startsWith('Generic/Unarmed_Attacks/Unarmed_Strike') && c.lf.includes('magical'), { color: t }), { mode: 'melee', from, to, miss: !hit, snd: sSpell(sp.name, 'any') || sSwoosh(false, t), then: hit ? () => sound(sImpact(t)) : null, thenAt: 0.4 });
  play(pick(genericBolt(), { ft, color: t }), { mode: 'proj', from, to, miss: !hit, snd: sProj, then: hit ? () => play(t ? pick(impactFor(t), { color: t }) : null, { mode: 'at', to, scale: 0.6, snd: sImpact(t) }) : null });
}
/** Depois do projétil: a parte "no alvo" da mesma pasta (Fireball → explosão), com o som de impacto. */
function afterHit(sp, d, to, cells) {
  const t = sp.dmg?.[0]?.t;
  const c = pick((x) => inDir(d)(x) && !isRanged(x) && /explosion|impact|target|hit|burst/.test(x.lf), { color: t });
  const snd = sSpell(sp.name, 'boom') || (t ? sImpact(t) : null);
  if (c) play(c, { mode: 'at', to, cells, scale: 0.6, snd });
  else sound(snd);
}
/** Magia com salvaguarda ou acerto automático, num alvo (Sacred Flame, Magic Missile, Toll the Dead…). */
function spellOnTarget(sp, from, to, dist) {
  const t = sp.dmg?.[0]?.t;
  const d = spellDir(sp.name);
  const ft = Math.max(5, dist || 30);
  if (d) {
    const proj = pick((c) => inDir(d)(c) && isRanged(c), { ft, color: t });
    if (proj && from) return play(proj, { mode: 'proj', from, to, snd: sSpell(sp.name, 'proj', ft) || sProjectile(ft), then: () => afterHit(sp, d, to) });
    const src = pick((c) => inDir(d)(c) && /source|caster/.test(c.lf) && !/reversed/.test(c.lf));
    if (src && from) play(src, { mode: 'at', to: from, scale: 0.6, snd: sSpell(sp.name, 'caster') });
    const tg = pick((c) => inDir(d)(c) && !isRanged(c) && !/source|caster/.test(c.lf), { want: ['target', 'complete', 'intro'], avoid: ['outro'], color: t });
    if (tg) return play(tg, { mode: 'at', to, scale: 0.6, snd: sSpell(sp.name, src ? 'target' : 'any') || (t ? sImpact(t) : null) });
  }
  if (t) play(pick(impactFor(t), { color: t }), { mode: 'at', to, scale: 0.6, snd: sSpell(sp.name, 'any') || sImpact(t) });
  else schoolMark(sp, to);
}
/** Magia sem dano e sem vídeo próprio (Imobilizar Pessoa, Comando…): marcador na cor da escola. */
const MARK = { enchantment: ['Curse01', 'pink'], necromancy: ['Curse01', 'green'], illusion: ['Curse01', 'purple'], abjuration: ['Boon01', 'blue'], divination: ['Boon01', 'yellow'], transmutation: ['Boon01', 'orange'], conjuration: ['Boon01', 'yellow'], evocation: ['Boon01', 'white'] };
function schoolMark(sp, to) {
  const [dir, color] = MARK[String(sp?.school || '').toLowerCase()] || ['Curse01', 'purple'];
  const snd = sSpell(sp?.name, 'any') || (dir === 'Curse01' ? sOf('incantations/whispers') : sBoon());
  play(pick((c) => c.dir === `Generic/Conditions/${dir}`, { color }), { mode: 'at', to, scale: 0.45, snd });
}
const BREATH = { fire: 'fire', cold: 'cold', lightning: 'lightning', acid: 'acid', poison: 'poison' };
/** Som de área genérico pelo tipo de dano. */
function sArea(t, geo) {
  if (geo === 'cone') return sPick((c) => c.lf.startsWith(`breath-attack-small-${t === 'cold' ? 'cold' : 'fire'}`)) || sSpell(t === 'cold' ? 'Cone of Cold' : 'Burning Hands', 'any');
  if (t === 'fire') return sSpell('Fireball', 'boom');
  if (t === 'cold') return sSpell('Cone of Cold', 'any');
  if (t === 'lightning') return sOf('3rd-level-spells/call-lightning/v1/primary');
  if (t === 'thunder') return sSpell('Thunderclap', 'any');
  if (t === 'poison' || t === 'acid') return sSpell(t === 'acid' ? 'Acid Splash' : 'Poison Spray', 'any', 30);
  return sImpact(t);
}
/** Magia de área: projétil até o centro (Fireball), cone/linha a partir do conjurador, ou efeito no centro. */
function spellArea(sp, area, from, dmgType) {
  const t = dmgType || sp?.dmg?.[0]?.t;
  const d = sp && spellDir(sp.name);
  const cells = (area.len || 15) / 5;
  if (area.geo === 'cone' || area.geo === 'ray') {
    const apex = [area.ox, area.oy];
    const mode = area.geo === 'cone' ? 'cone' : 'line';
    let c = d && pick((x) => inDir(d)(x) && !isRanged(x), { color: t, want: ['complete', 'burst'] });
    if (!c) c = pick((x) => x.dir === `Generic/Template/${mode === 'cone' ? 'Cone' : 'Line'}/Breath_Weapon` && (!t || x.lf.includes(`_${BREATH[t] || 'fire'}`)), { want: ['burst'] })
      || pick((x) => x.dir === `Generic/Template/${mode === 'cone' ? 'Cone' : 'Line'}/Breath_Weapon`, { color: t });
    return play(c, { mode, apex: area.anchor ? null : apex, from: area.anchor || null, dir: area.dir, cells, snd: (sp && sSpell(sp.name, 'any')) || sArea(t, area.geo) });
  }
  // círculo/quadrado: centro e diâmetro
  const pt = area.anchor ? null : [area.ox + (area.geo === 'rect' ? cells / 2 : 0), area.oy + (area.geo === 'rect' ? cells / 2 : 0)];
  const diam = area.geo === 'rect' ? cells : cells * 2;
  if (d) {
    const proj = pick((c) => inDir(d)(c) && isRanged(c), { ft: 60, color: t });
    const boom = pick((c) => inDir(d)(c) && !isRanged(c), { want: ['explosion', 'complete', 'center', 'burst', 'intro'], avoid: ['nodebris', 'outro', 'bleft', 'bmid'], color: t });
    const sBoom = sSpell(sp.name, 'boom') || sSpell(sp.name, 'any') || sArea(t, area.geo);
    if (proj && from && pt) return play(proj, { mode: 'proj', from, pt, thenAt: 0.75, snd: sSpell(sp.name, 'proj', 60), then: () => play(boom, { mode: 'at', pt, cells: diam, ground: false, snd: sBoom }) });
    if (boom) return play(boom, { mode: 'at', pt, to: area.anchor || null, cells: diam, snd: sBoom, ground: /circle|guardians|moonbeam|darkness|fog|web|grease|entangle|tentacles/.test(boom.lf) });
  }
  const gen = t === 'fire' ? pick((c) => c.dir === 'Generic/Explosion', { color: t }) : t === 'cold' ? pick((c) => /icespikesradialburst/.test(c.lf)) : null;
  play(gen || pick((c) => c.dir === 'Generic/Template/Circle/OutPulse', { color: t }), { mode: 'at', pt, to: area.anchor || null, cells: diam, ground: !gen, snd: (sp && sSpell(sp.name, 'any')) || sArea(t, area.geo) });
}

/** Arma: vídeo do corpo a corpo ou do projétil, pelo nome da arma (ou do ataque do monstro), com sopro e impacto. */
const MELEE = { club: 'Club', dagger: 'Dagger', greatclub: 'GreatClub', handaxe: 'HandAxe', javelin: 'Spear', 'light-hammer': 'Hammer', mace: 'Mace', quarterstaff: 'Quarterstaff', sickle: 'Scimitar', spear: 'Spear',
  battleaxe: 'GreatAxe', flail: 'Mace', glaive: 'Glaive', greataxe: 'GreatAxe', greatsword: 'GreatSword', halberd: 'Halberd', lance: 'Spear', longsword: 'Sword', maul: 'Maul', morningstar: 'Mace', pike: 'Spear',
  rapier: 'Rapier', scimitar: 'Scimitar', shortsword: 'Shortsword', trident: 'Spear', 'war-pick': 'Hammer', warhammer: 'Warhammer', whip: 'GenericSlash', falchion: 'Falchion', sword: 'Sword', axe: 'GreatAxe', hammer: 'Hammer', staff: 'Quarterstaff' };
const HEAVY = new Set(['GreatAxe', 'GreatSword', 'Maul', 'Warhammer', 'Glaive', 'Halberd', 'GreatClub', 'Falchion']);
const RANGED = { shortbow: 'Arrow', longbow: 'Arrow', bow: 'Arrow', 'light-crossbow': 'Bolt', 'hand-crossbow': 'Bolt', 'heavy-crossbow': 'Bolt', crossbow: 'Bolt', sling: 'Bullet', blowgun: 'Bolt', musket: 'Bullet', pistol: 'Bullet',
  dart: 'Dagger', dagger: 'Dagger', javelin: 'Dagger', handaxe: 'Dagger', 'light-hammer': 'Dagger', spear: 'Dagger', trident: 'Dagger', net: 'ThrowFlask', rock: 'BoulderToss', boulder: 'BoulderToss' };
const CREATURE = { claw: 'Claw', claws: 'Claw', talon: 'Claw', talons: 'Claw', bite: 'Claw', rend: 'Claw', slam: 'Fist', fist: 'Fist', punch: 'Fist', tentacle: 'Fist', tentacles: 'Fist', tail: 'Fist', gore: 'Pincer', horns: 'Pincer', pincer: 'Pincer', sting: 'Pincer', beak: 'Pincer', tusk: 'Pincer', hooves: 'Fist' };
function weaponAttack(k, from, to, hit, dist) {
  const ranged = k.kind === 'ranged' || (dist > 10 && k.thrown);
  const names = [k.wb, ...String(k.n || '').toLowerCase().split(/[^a-z-]+/)].filter(Boolean);
  const t = k.gtype || k.dmg?.[0]?.t || 'slashing';
  const ft = Math.max(5, dist || 30);
  if (ranged) {
    const key = names.map((n) => RANGED[n]).find(Boolean) || 'Arrow';
    const c = pick((x) => x.dir === 'Generic/Weapon_Attacks/Ranged' && x.lf.startsWith(key.toLowerCase()), { ft, color: key === 'Arrow' ? 'white' : null, avoid: ['return'] });
    const snd = key === 'Bullet' && names.some((n) => ['musket', 'pistol'].includes(n)) ? sOf('ranged-weapons/guns/revolver/single-fire')
      : ['Arrow', 'Bolt', 'Bullet'].includes(key) ? sPick((x) => x.dir === 'ranged-weapons/longbow/v1', { ft }) : sSwoosh(false);
    return play(c, { mode: 'proj', from, to, miss: !hit, snd, then: hit ? () => sound(sHit(t)) : null, thenAt: 0.7 });
  }
  const cr = names.map((n) => CREATURE[n]).find(Boolean);
  const after = (heavy) => (hit ? () => sound(sHit(heavy && cr === 'Fist' ? 'bludgeoning' : t)) : null);
  if (cr) return play(pick((x) => x.dir === `Generic/Creature/${cr}`, { color: 'red' }), { mode: 'melee', from, to, miss: !hit, snd: sSwoosh(true), then: after(true), thenAt: 0.35 });
  if (names.includes('unarmed') || /desarmado/i.test(k.n || '')) return play(pick((x) => x.dir === 'Generic/Unarmed_Attacks/Unarmed_Strike' && x.lf.includes('physical')), { mode: 'melee', from, to, miss: !hit, snd: sSwoosh(false), then: hit ? () => sound(sHit('bludgeoning')) : null, thenAt: 0.35 });
  const key = names.map((n) => MELEE[n]).find(Boolean) || 'Sword';
  const c = pick((x) => x.dir === 'Generic/Weapon_Attacks/Melee' && x.lf.startsWith(key.toLowerCase()), { color: 'white' })
    || pick((x) => x.dir.startsWith('Generic/Weapon_Attacks/Melee/Group') && x.lf.includes(key.toLowerCase()));
  const snd = /sword|rapier|scimitar|shortsword|falchion/i.test(key) ? sOf('weapon-attacks/sword') : key === 'Spear' ? sOf('weapon-attacks/spear') : sSwoosh(HEAVY.has(key));
  play(c, { mode: 'melee', from, to, miss: !hit, snd, then: hit ? () => sound(sHit(t)) : null, thenAt: 0.35 });
}

/** Cura e PV temporários no alvo. */
function healOn(sp, to, temp) {
  const d = sp && spellDir(sp.name);
  const c = (d && pick((x) => inDir(d)(x) && !isRanged(x), { want: ['complete', 'intro'] }))
    || pick((x) => x.dir === 'Generic/Healing', { color: temp ? 'blue' : 'green' });
  play(c, { mode: 'at', to, scale: 0.6, snd: (sp && sSpell(sp.name, 'any')) || sSpell('Cure Wounds', 'any') || sBoon() });
}

// condições: um marcador rápido (e um som) quando a condição entra
const COND = {
  frightened: [(c) => /^markerfear/.test(c.lf), () => sOf('incantations/whispers')], charmed: [(c) => /^markerheart/.test(c.lf), () => sOf('musical-instruments/strummed-plucked/lute')],
  poisoned: [(c) => /^markerpoison/.test(c.lf), () => sSpell('Poison Spray', 'any')], stunned: [(c) => /^markerstun/.test(c.lf), () => sImpact('psychic')],
  incapacitated: [(c) => /^dizzystars/.test(c.lf), () => sImpact('psychic')], paralyzed: [(c) => /^markerstun/.test(c.lf), () => sImpact('psychic')],
  deafened: [(c) => /^markermute/.test(c.lf), () => sSpell('Thunderclap', 'any')], grappled: [(c) => /^markerchainstandard/.test(c.lf), () => sPick((c) => c.lf.startsWith('entangle-intro'))],
  restrained: [(c) => /^markerchainstandard/.test(c.lf), () => sPick((c) => c.lf.startsWith('entangle-intro'))], unconscious: [(c) => /^sleepsymbol/.test(c.lf), () => sSpell('Sleep', 'any')],
  dead: [(c) => /^markerskull/.test(c.lf), () => sPick((c) => c.lf.startsWith('ominous-bell'))], blinded: [(c) => /^markerhorror/.test(c.lf), () => sOf('incantations/whispers')],
  petrified: [(c) => /^markershieldcracked/.test(c.lf), () => sOf('casting/earth')], dodging: [(c) => /^markershield_/.test(c.lf), () => sBoon()],
  invisible: [(c) => c.dir === 'Generic/Smoke' && /puff|plume/.test(c.lf), () => sSpell('Misty Step', 'any')], hidden: [(c) => c.dir === 'Generic/Smoke' && /puff|plume/.test(c.lf), () => sSpell('Misty Step', 'any')],
  prone: [(c) => /^groundcrackimpact/.test(c.lf), () => sHit('bludgeoning')], concentrating: [null, () => sPick((c) => c.dir === 'magic-signs/runes/v1' && /rune-intro$/.test(c.lf.replace('.ogg', '')))],
  raging: [null, () => sPick((c) => c.lf.startsWith('dragon-roar'))],
};

// características de classe (vêm pelo evento "fx" do servidor): vídeo e som
const FEAT = {
  inspire: () => ({ c: pick(inDir(spellDir('Bardic Inspiration'))), snd: sSpell('Bardic Inspiration', 'any') }),
  layonhands: () => ({ c: pick((x) => x.dir === 'Generic/Healing', { color: 'yellow' }), snd: sSpell('Cure Wounds', 'any') || sBoon() }),
};
const featDefault = () => ({ c: pick((x) => x.dir === 'Generic/On_Token/Buff'), snd: sBoon() });

// ----------------------------------------------------------------- ligação com o chat, os tokens e o "fx"
const sceneOf = (k) => (k.scene && k.scene !== viewScene()?.id ? null : viewScene());
function tokDist(sc, a, b) {
  const t1 = sc?.tokens[a], t2 = sc?.tokens[b];
  if (!t1 || !t2) return 30;
  return Math.max(Math.abs(t1.x - t2.x), Math.abs(t1.y - t2.y)) * 5;
}
const tokenOfActor = (sc, actorId) => (actorId && sc ? Object.values(sc.tokens).find((t) => t.actor === actorId)?.id : null);

async function onChat(m) {
  if (!enabled()) return;
  const k = m.meta?.dnd;
  if (!k) return;
  const sc = sceneOf(k);
  if (!sc) return;
  await ensureData();
  const from = k.from || k.spellCard?.from || tokenOfActor(sc, k.actor || k.spellCard?.by);
  // conjuração: círculo da escola; magias sem ataque, dano nem área tocam o efeito delas no alvo (ou no conjurador)
  if (k.spellCard) {
    const sp = get('spells', k.spellCard.id, k.spellCard.ed);
    if (!sp) return;
    castCircle(sp, from);
    const pure = !sp.atk && !sp.dmg?.length && !sp.heal && !sp.temp && !sp.save && !sp.area;
    if (!pure) return;
    const d = spellDir(sp.name);
    const c = d && pick((x) => inDir(d)(x) && !isRanged(x), { want: ['complete', 'intro', 'pulse', 'caster'], avoid: ['outro', 'reversed'] });
    const snd = sSpell(sp.name, 'any');
    if (c || snd) play(c, { mode: 'at', to: k.spellCard.to || from, scale: 0.6, snd, sndDelay: 250 });
    return;
  }
  if (!m.roll) {
    if (k.k === 'savecard' || k.k === 'areacard') {
      const sp = k.spell ? get('spells', k.spell.id, k.spell.ed) : null;
      if (k.area) return spellArea(sp, k.area, from);
      for (const t of k.targets || []) if (sp) spellOnTarget(sp, from, t.token, tokDist(sc, from, t.token)); else schoolMark(null, t.token);
    }
    return;
  }
  if (k.k === 'atk' && k.to) {
    const nat = m.roll.nat || 0;
    const crit = nat >= (k.crit || 20), fumble = nat === 1;
    const hit = crit || (!fumble && (k.ac == null || m.roll.total >= k.ac));
    const dist = tokDist(sc, from, k.to);
    if (k.spell) { const sp = get('spells', k.spell.id, k.spell.ed); if (sp) return spellAttack(sp, from, k.to, hit, dist); }
    return weaponAttack(k, from, k.to, hit, dist);
  }
  if (k.k === 'dmg') {
    const sp = k.spell ? get('spells', k.spell.id, k.spell.ed) : null;
    const tgs = (k.targets || []).filter((t) => !t.scene || t.scene === sc.id);
    if (k.heal) { for (const t of tgs) healOn(sp, t.token, !!k.spell?.temp); return; }
    if (k.area) return spellArea(sp, k.area, from, k.parts?.[0]?.t);
    if (sp && !sp.atk) { for (const t of tgs) spellOnTarget(sp, from, t.token, tokDist(sc, from, t.token)); return; }
    // características com vídeo próprio
    const feat = /furtivo/i.test(k.n || '') ? 'Sneak Attack' : /golpe divino|divine smite/i.test(k.n || '') ? 'Divine Smite' : null;
    if (feat) {
      const d = spellDir(feat);
      const snd = feat === 'Divine Smite' ? sSpell(feat, 'target') : sHit('slashing');
      for (const t of tgs) play(pick((c) => inDir(d)(c), { want: ['target'], avoid: ['caster', 'reversed'] }), { mode: 'at', to: t.token, scale: 0.6, snd });
    }
  }
}

// condições do Dragon Age com o mesmo efeito das do D&D
const COND_ALIAS = { derrubado: 'prone', atordoado: 'stunned', paralisado: 'paralyzed', morto: 'dead', envenenado: 'poisoned', cego: 'blinded', amedrontado: 'frightened', adormecido: 'unconscious', inconsciente: 'unconscious', imobilizado: 'restrained', oculto: 'hidden', defesa: 'dodging', postura: 'dodging' };
const prevConds = new Map();
function onTokens() {
  const sc = viewScene();
  if (!sc) return;
  const live = enabled();
  for (const t of Object.values(sc.tokens)) {
    const was = prevConds.get(t.id);
    const now = new Set(t.conds || []);
    prevConds.set(t.id, now);
    if (!was || !live) continue;
    for (const c0 of now) {
      const c = COND_ALIAS[c0] || c0;
      if (was.has(c0) || !COND[c]) continue;
      const [vf, sf] = COND[c];
      const snd = sf?.();
      if (vf) play(pick(vf), { mode: 'at', to: t.id, scale: c === 'prone' ? 0.5 : 0.45, snd });
      else sound(snd);
    }
  }
}
function onFx(m) {
  if (!enabled() || !String(m.kind || '').startsWith('dnd:') || m.scene !== viewScene()?.id) return;
  const id = m.kind.slice(4);
  const f = (FEAT[id] || featDefault)();
  play(f.c, { mode: 'at', to: m.to || m.from, scale: 0.55, snd: f.snd });
}

/** Peças do motor para outros sistemas (Cyberpunk: cpr-jb2a.js). */
export const packFx = { ready: () => enabled() && LIB.list.length > 0, on: () => enabled(), pick, sPick, play, sound, sOf, sHit, sSwoosh, sImpact, impactFor, spellAttack, spellOnTarget, spellArea, weaponAttack, healOn, castCircle, schoolMark, spellDir };

export function initDndFx(redraw) {
  redrawFn = redraw;
  on('chat', (m) => { if (isDND()) onChat(m).catch(() => {}); });
  on('fx', onFx);
  on('tokens', onTokens);
  on('reset', () => { prevConds.clear(); onTokens(); if (isDND() || isCPR() || isLancer() || isDA()) loadJb2a(true); });
  on('scenes', () => { prevConds.clear(); onTokens(); });
}

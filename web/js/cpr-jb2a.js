// CYBERPUNK RED — efeitos com as animações do JB2A e os sons do PSFX (os mesmos pacotes do D&D, em data/fx/jb2a e
// data/sfx/psfx). Cada tipo de efeito do Cyberpunk (cpr-fx.js) vira vídeos e sons: tiro com clarão no cano, rajada e
// supressão com vários projéteis espalhados, chumbo em leque, sniper, laser, flecha, granada e foguete com explosão,
// lâminas (espada laser no monofio), socos, netrunning com arco elétrico, lesão crítica, flatline, cura e esquiva.
// Devolve false quando os pacotes não estão instalados ou o módulo está desligado: aí ficam os efeitos neon do programa.
import { S, viewScene } from './net.js';
import { packFx as P } from './dnd-fx.js';

const sc = () => viewScene();
/** Distância em quadrados entre dois tokens, convertida para a escala do JB2A (5 pés por quadrado). */
function ftBetween(a, b) {
  const t1 = sc()?.tokens[a], t2 = sc()?.tokens[b];
  if (!t1 || !t2) return 30;
  return Math.max(5, Math.max(Math.abs(t1.x - t2.x), Math.abs(t1.y - t2.y)) * 5);
}
const rnd = (n) => (Math.random() - 0.5) * n;
const inDir = (d) => (c) => c.dir === d;
const ranged = (name, o = {}) => P.pick((c) => c.dir === 'Generic/Weapon_Attacks/Ranged' && c.lf.startsWith(name), { ...o, avoid: ['return', ...(o.avoid || [])] });
const gunshot = () => P.sOf('ranged-weapons/guns/revolver/single-fire');
const explosionClip = (big) => P.pick(inDir('Generic/Explosion'), { want: big ? ['explosion_01', 'explosion_05'] : ['explosion_0'], avoid: ['side', 'shrapnel'] });
const boomSound = () => P.sPick((c) => c.lf.startsWith('fireball-explosion'));

/** Clarão do cano, apontado para o alvo. */
function muzzle(from, to, big = 1) {
  P.play(P.pick(inDir('Generic/Muzzle_Flash')), { mode: 'line', from, aim: to, cells: 1.1 * big });
}
/** n disparos com intervalo, cada um com projétil, som e, se acertar, impacto. */
function burst(from, to, hit, o) {
  const ft = ftBetween(from, to);
  for (let i = 0; i < o.n; i++) {
    setTimeout(() => {
      if (o.flash !== false) muzzle(from, to, o.big || 1);
      const off = o.spread ? [rnd(o.spread), rnd(o.spread * 0.7)] : null;
      const miss = !hit || (o.n > 1 && i > 0 && Math.random() < 0.35);
      P.play(o.clip(ft), { mode: 'proj', from, to, miss, off, snd: i === 0 || o.everyShot ? o.snd() : null, rate: o.rate || 1, vol: o.vol || 1,
        then: miss ? null : () => P.play(o.impact ? o.impact() : null, { mode: 'at', to, scale: 0.35, off, snd: i === 0 ? P.sHit('slashing') : null }), thenAt: 0.55 });
    }, i * (o.gap || 120));
  }
}

const KIND = {
  shot: (f, h, t, w) => (/laser/i.test(w) ? laser(f, h, t) : burst(f, t, h, { n: 1, clip: (ft) => ranged('bullet_01', { ft, color: 'orange' }), snd: gunshot, rate: 1.1, impact: smallImpact })),
  heavyshot: (f, h, t, w) => (/laser/i.test(w) ? laser(f, h, t) : burst(f, t, h, { n: 1, big: 1.4, clip: (ft) => ranged('bullet_02', { ft, color: 'orange' }), snd: gunshot, rate: 0.82, vol: 1.2, impact: smallImpact })),
  auto: (f, h, t) => burst(f, t, h, { n: 5, gap: 90, spread: 26, everyShot: true, clip: (ft) => ranged('bullet_01', { ft, color: 'orange' }), snd: gunshot, rate: 1.25, vol: 0.8, impact: smallImpact }),
  suppress: (f, h, t) => burst(f, t, h, { n: 9, gap: 75, spread: 90, everyShot: true, clip: (ft) => ranged('bullet_01', { ft, color: 'orange' }), snd: gunshot, rate: 1.3, vol: 0.7 }),
  shotgun: (f, h, t) => { burst(f, t, h, { n: 5, gap: 0, spread: 40, flash: false, clip: (ft) => ranged('bullet_02', { ft, color: 'orange' }), snd: gunshot, rate: 0.62, vol: 1.3, impact: smallImpact }); muzzle(f, t, 1.8); },
  sniper: (f, h, t) => { muzzle(f, t, 1.5); P.play(ranged('snipe', { ft: ftBetween(f, t) }), { mode: 'proj', from: f, to: t, miss: !h, snd: gunshot(), rate: 0.55, vol: 1.4, then: h ? () => P.play(P.pick((c) => c.dir.startsWith('Generic/Liquid') && /splash/.test(c.lf), { color: 'red' }), { mode: 'at', to: t, scale: 0.45, snd: P.sHit('slashing') }) : null, thenAt: 0.6 }); },
  arrow: (f, h, t) => P.play(ranged('arrow', { ft: ftBetween(f, t), color: 'white' }), { mode: 'proj', from: f, to: t, miss: !h, snd: P.sPick((c) => c.dir === 'ranged-weapons/longbow/v1', { ft: ftBetween(f, t) }), then: h ? () => P.sound(P.sHit('slashing')) : null, thenAt: 0.7 }),
  blade: (f, h, t, w) => {
    const mono = /mono|laser|katana de energia|cybersnake/i.test(w);
    const heavy = /motosserra|marreta|naginata|pesad|espada|sword|katana/i.test(w);
    const c = mono ? P.pick((x) => x.dir === 'Generic/Weapon_Attacks/Melee' && x.lf.startsWith('lasersword'))
      : /marreta|taco|cano|bast[aã]o|p[eé] de cabra|sledge|bat/i.test(w) ? P.pick((x) => x.dir === 'Generic/Weapon_Attacks/Melee' && /^(hammer|club|mace)/.test(x.lf), { color: 'white' })
      : P.pick((x) => x.dir === 'Generic/Weapon_Attacks/Melee' && /^(sword|shortsword|dagger|genericslash)/.test(x.lf), { color: 'white' });
    P.play(c, { mode: 'melee', from: f, to: t, miss: !h, snd: mono ? P.sSwoosh(false, 'lightning') : heavy ? P.sOf('weapon-attacks/sword') : P.sSwoosh(false), then: h ? () => P.sound(P.sHit(/marreta|taco|cano|bast/i.test(w) ? 'bludgeoning' : 'slashing')) : null, thenAt: 0.35 });
  },
  fist: (f, h, t) => P.play(P.pick((x) => x.dir === 'Generic/Unarmed_Attacks/Unarmed_Strike' && x.lf.includes('physical')), { mode: 'melee', from: f, to: t, miss: !h, snd: P.sSwoosh(true), then: h ? () => P.sound(P.sHit('bludgeoning')) : null, thenAt: 0.35 }),
  grenade: (f, h, t) => (f ? P.play(ranged('throwbomb', { ft: ftBetween(f, t) }), { mode: 'proj', from: f, to: t, miss: !h, snd: P.sSwoosh(false), thenAt: 0.85, then: () => P.play(explosionClip(false), { mode: 'at', to: t, cells: 4, snd: boomSound() }) })
    : P.play(explosionClip(true), { mode: 'at', to: t, cells: 4, snd: boomSound() })),
  rocket: (f, h, t) => { muzzle(f, t, 2); P.play(ranged('missile', { ft: ftBetween(f, t), color: 'orange' }) || ranged('packhoundmissile', { ft: ftBetween(f, t) }), { mode: 'proj', from: f, to: t, miss: !h, snd: P.sPick((c) => c.lf.startsWith('fireball-beam')), thenAt: 0.85, then: () => P.play(explosionClip(true), { mode: 'at', to: t, cells: 6, snd: boomSound(), vol: 1.3 }) }); },
  net: (f, h, t) => { P.play(P.pick((c) => c.dir === 'Generic/Marker/SciFi' && c.lf.startsWith('markerscificomplete'), { color: h ? 'pinkyellow' : 'bluepurple' }), { mode: 'at', to: t, scale: 0.4, snd: P.sOf('ranged-magic/generic/energy-strands') }); if (h) P.play(P.pick((c) => c.dir === 'Generic/Lightning' && /staticelectricity/.test(c.lf)), { mode: 'at', to: t, scale: 0.5, snd: P.sImpact('lightning'), sndDelay: 300 }); },
  crit: (f, h, t) => { P.play(P.pick((c) => c.dir.startsWith('Generic/Liquid') && /splash/.test(c.lf), { color: 'red' }), { mode: 'at', to: t, scale: 0.55, snd: P.sHit('slashing') }); P.play(P.pick((c) => c.dir.startsWith('Generic/Impact/Impact01')), { mode: 'at', to: t, scale: 0.4, snd: P.sImpact('psychic'), sndDelay: 150 }); },
  flatline: (f, h, t) => { P.play(P.pick((c) => /^markerskull/.test(c.lf), { color: 'red' }), { mode: 'at', to: t, scale: 0.5, snd: P.sPick((c) => c.lf.startsWith('ominous-bell')) }); P.play(P.pick((c) => c.dir === 'Generic/Lightning' && /staticelectricity/.test(c.lf)), { mode: 'at', to: t, scale: 0.5, snd: P.sImpact('lightning') }); },
  heal: (f, h, t) => P.play(P.pick((c) => c.dir === 'Generic/Healing', { color: 'green' }), { mode: 'at', to: t, scale: 0.6, snd: P.sPick((c) => c.lf.startsWith('cure-wounds')) || P.sOf('conditions/boon') }),
  dodge: (f, h, t) => P.play(P.pick((c) => c.dir === 'Generic/Smoke' && /^smokepuff01/.test(c.lf)), { mode: 'at', to: t, scale: 0.45, snd: P.sSwoosh(false) }),
};
function laser(f, h, t) {
  muzzle(f, t, 0.8);
  P.play(ranged('lasershot', { ft: ftBetween(f, t), color: 'red' }), { mode: 'proj', from: f, to: t, miss: !h, snd: P.sOf('ranged-magic/generic/beam'), then: h ? () => P.sound(P.sImpact('fire')) : null, thenAt: 0.6 });
}
const smallImpact = () => P.pick((c) => c.dir.startsWith('Generic/Impact/Impact01'));

/** Toca o efeito com os pacotes. Devolve true se tocou (os pacotes estão instalados e o módulo ligado). */
export function cprPack(kind, { from = null, to = null, hit = true, wname = '' } = {}) {
  if (S.world?.system !== 'cyberpunk' || !P.ready() || !KIND[kind] || !to) return false;
  try { KIND[kind](from, hit, to, String(wname || '')); } catch (e) { console.error('efeito do Cyberpunk', kind, e); return false; }
  return true;
}

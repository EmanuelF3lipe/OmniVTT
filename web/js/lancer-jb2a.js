// LANCER — cada arma com a sua animação (JB2A) e o seu som (PSFX), escolhidos pelo nome, tipo, dano e alcance:
// lâminas de energia viram espada laser (azul nas Charged Blades, vermelha/laranja nas térmicas e de plasma),
// martelos, machados-serra e lanças com o clipe da própria arma, rifles com clarão e bala, railguns e antimaterial
// com traçante de sniper, metralhadoras e canhões de assalto em rajada, escopetas em leque, lasers e lanças
// térmicas com feixe, arcos elétricos em cadeia, mísseis e artilharia com explosão, lança-chamas em cone,
// Nexus com enxame de micromísseis e ataque tech com marcador sci-fi.
// Os pacotes ficam em data/fx/jb2a e data/sfx/psfx (baixados pelo anfitrião); sem eles, ficam os clipes embutidos.
import { S, viewScene } from './net.js';
import { packFx as P } from './dnd-fx.js';
import { lwfxAttack } from './lwfx.js';

const isLancer = () => (S.world?.system || 'lancer') === 'lancer';
/** Distância entre dois tokens na escala do JB2A (5 pés por quadrado). */
function ftBetween(a, b) {
  const t1 = viewScene()?.tokens[a], t2 = viewScene()?.tokens[b];
  if (!t1 || !t2) return 30;
  return Math.max(5, Math.max(Math.abs(t1.x - t2.x), Math.abs(t1.y - t2.y)) * 5);
}
const rnd = (n) => (Math.random() - 0.5) * n;
const dir = (d) => (c) => c.dir === d;
const ranged = (name, o = {}) => P.pick((c) => c.dir === 'Generic/Weapon_Attacks/Ranged' && c.lf.startsWith(name), { ...o, avoid: ['return', ...(o.avoid || [])] });
const melee = (re, o = {}) => P.pick((c) => (c.dir === 'Generic/Weapon_Attacks/Melee' || c.dir.startsWith('Generic/Weapon_Attacks/Melee/Group')) && re.test(c.lf), { color: 'white', ...o });
const gun = () => P.sOf('ranged-weapons/guns/revolver/single-fire');
const boomS = () => P.sPick((c) => c.lf.startsWith('fireball-explosion'));
const smallImpact = () => P.pick((c) => c.dir.startsWith('Generic/Impact/Impact01'));
const explosion = (big) => P.pick(dir('Generic/Explosion'), { want: big ? ['explosion_01', 'explosion_05'] : ['explosion_0'], avoid: ['side', 'shrapnel'] });

/** Classe visual da arma (a partir do que a ficha guarda: nome, tipo, dano, alcance, tags). */
export function weaponClass(w = {}) {
  if (w.tech) return 'tech';
  const n = String(w.n || '').toLowerCase(), t = String(w.t || '').toLowerCase(), d = String(w.d || '').toLowerCase(), r = String(w.r || '').toLowerCase();
  const energy = /energy/.test(d), expl = /explosive/.test(d), burn = /burn/.test(d);
  if (/nexus|swarm|hive|autopod|legion/.test(n) || t.includes('nexus')) return energy ? 'nexusE' : expl ? 'nexusX' : 'nexus';
  if (/flame|thrower|krakatoa|fusion torch/.test(n) || (burn && /cone|line/.test(r) && !t.includes('melee'))) return 'flame';
  const isMelee = t.includes('melee') || (/threat/.test(r) && !/range|line|cone|blast/.test(r));
  if (isMelee) {
    if (/charged blade|superthermal|segment|plasma talon|tempest|laser|beam saber|energy blade/.test(n) || (energy && /blade|sword|knife|saber|katana/.test(n))) return /superthermal|plasma|thermal/.test(n) ? 'saberHot' : 'saber';
    if (/torch|cutter/.test(n)) return 'torch';
    if (/hammer|maul|wrecker|pick|club|baton|mace/.test(n)) return energy || /shock|plasma/.test(n) ? 'hammerE' : 'hammer';
    if (/axe/.test(n)) return 'axe';
    if (/pike|lance|spear|ferrofluid|halberd/.test(n)) return energy ? 'spearE' : 'spear';
    if (/knife|sheathe|dagger/.test(n)) return energy || /shock/.test(n) ? 'knifeE' : 'knife';
    if (/whip/.test(n)) return 'whip';
    if (/drill|saw/.test(n)) return 'drill';
    if (/knuckle|claw|unguis|talon|fist|molt|punch/.test(n)) return energy || /shock/.test(n) ? 'clawE' : 'claw';
    if (/shield/.test(n)) return 'shield';
    return /heavy|great|wrecker|d\/d/.test(n) ? 'greatsword' : 'sword';
  }
  if (/\barc\b|bolt nexus|marathon|tesla|lightning/.test(n)) return 'arc';
  if (/gravity|vorpal|warp|displacer|unravel/.test(n)) return 'warp';
  if (/missile|rocket|launcher|rpg|grenade|cluster|u-rpl|shatterhead|sharanga|pinaka|gandiva|vijaya|torpedo/.test(n) || t.includes('launcher')) return energy ? 'missileE' : 'missile';
  if (/howitzer|mortar|siege|stub|shrapnel|bolt thrower|hurricane|artillery|bombard/.test(n) || (expl && t.includes('cannon'))) return 'artillery';
  if (energy || /laser|beam|plasma|thermal|lance|needlebeam|fuel rod|annihilat|solidcore|slag|magnetic|fusion/.test(n)) return /andromeda|tachyon|heavy|lance|solidcore|slag|fuel rod|annihilat|magnetic|cannon/.test(n + ' ' + t) ? 'beam' : 'laser';
  if (/rail|anti-materiel|sting|sniper|dmr|vulture|marksman/.test(n)) return 'rail';
  if (/shotgun|deck-sweeper|daisy|flayer|cannibal|flechette|bristlecrown|scatter/.test(n)) return 'shotgun';
  if (/machine gun|lmg|assault cannon|leviathan|reaper|autogun|retort|cyclone|smartgun|minigun|gatling|hmg/.test(n)) return 'auto';
  if (t.includes('cannon')) return 'cannon';
  if (t.includes('cqb') || /pistol|hand cannon|mjolnir|nailgun|revolver/.test(n)) return 'pistol';
  return 'rifle';
}

/** Clarão do cano apontado para o alvo. */
const muzzle = (from, to, big = 1) => P.play(P.pick(dir('Generic/Muzzle_Flash')), { mode: 'line', from, aim: to, cells: 1.1 * big });
/** n disparos com intervalo: projétil, som (com tom ajustável) e impacto nos que acertam. */
function burst(from, to, hit, o) {
  const ft = ftBetween(from, to);
  for (let i = 0; i < o.n; i++) {
    setTimeout(() => {
      if (o.flash !== false) muzzle(from, to, o.big || 1);
      const off = o.spread ? [rnd(o.spread), rnd(o.spread * 0.7)] : null;
      const miss = !hit || (o.n > 1 && i > 0 && Math.random() < 0.3);
      P.play(o.clip(ft), { mode: 'proj', from, to, miss, off, hue: o.hue, snd: i === 0 || o.every ? o.snd() : null, rate: o.rate || 1, vol: o.vol || 1,
        then: miss ? null : () => P.play(o.impact ? o.impact() : null, { mode: 'at', to, scale: 0.35, off, hue: o.hue, snd: i === 0 && o.hitSnd ? o.hitSnd() : null }), thenAt: 0.55 });
    }, i * (o.gap ?? 110));
  }
}
/** Golpe corpo a corpo: vídeo + sopro + impacto. */
function swing(from, to, hit, clip, o = {}) {
  P.play(clip, { mode: 'melee', from, to, miss: !hit, hue: o.hue, snd: o.snd, then: hit ? () => { P.sound(o.hitSnd); if (o.spark) P.play(o.spark, { mode: 'at', to, scale: 0.35, hue: o.hue }); } : null, thenAt: 0.38 });
}

/**
 * Toca o ataque com os pacotes. w: { n, t, d, r, g, tech } da arma. Devolve o instante (ms) do impacto para o texto
 * "ACERTOU/ERROU" e o tremor (fx.js), ou 0 quando os pacotes não estão disponíveis (aí ficam os clipes embutidos).
 */
export function lancerPack(w, { from, to, hit, crit }) {
  if (!isLancer() || !to) return 0;
  // módulo Lancer Weapon FX (macros do Foundry) tem a preferência; sem macro para a arma, segue o mapeamento abaixo
  const lw = lwfxAttack(w, { from, to, hit });
  if (lw) return lw;
  if (!P.ready()) return 0;
  const k = weaponClass(w);
  const ft = ftBetween(from, to);
  try {
    switch (k) {
      case 'saber': case 'saberHot': {
        const hue = k === 'saberHot' ? 165 : 0; // azul → vermelho/laranja nas lâminas térmicas e de plasma
        swing(from, to, hit, melee(/^lasersword/), { hue, snd: P.sSwoosh(false, k === 'saberHot' ? 'fire' : 'lightning'), hitSnd: P.sImpact(k === 'saberHot' ? 'fire' : 'lightning'), spark: P.pick((c) => c.dir === 'Generic/Lightning' && /staticelectricity/.test(c.lf)) });
        return 420;
      }
      case 'torch': P.play(P.pick((c) => /^firejet/.test(c.lf)), { mode: 'line', from, aim: to, cells: 1.6, snd: P.sPick((c) => c.lf.startsWith('burning-hands')) }); return 450;
      case 'hammer': case 'hammerE': swing(from, to, hit, melee(/^(warhammer|maul|hammer)/), { snd: P.sSwoosh(true), hitSnd: k === 'hammerE' ? P.sImpact('lightning') : P.sHit('bludgeoning'), spark: k === 'hammerE' ? P.pick((c) => c.dir === 'Generic/Lightning' && /staticelectricity/.test(c.lf)) : smallImpact() }); return 420;
      case 'axe': swing(from, to, hit, melee(/^greataxe/), { snd: P.sSwoosh(true), hitSnd: P.sHit('slashing'), spark: smallImpact() }); return 420;
      case 'spear': case 'spearE': swing(from, to, hit, melee(/^spear/), { hue: k === 'spearE' ? 190 : 0, snd: P.sOf('weapon-attacks/spear'), hitSnd: k === 'spearE' ? P.sImpact('lightning') : P.sHit('slashing') }); return 400;
      case 'knife': case 'knifeE': swing(from, to, hit, melee(/^dagger/), { snd: P.sSwoosh(false, k === 'knifeE' ? 'lightning' : undefined), hitSnd: k === 'knifeE' ? P.sImpact('lightning') : P.sHit('slashing') }); return 350;
      case 'whip': swing(from, to, hit, melee(/^genericslash/, { color: 'blue' }), { snd: P.sSwoosh(false), hitSnd: P.sHit('slashing') }); return 380;
      case 'drill': swing(from, to, hit, melee(/^genericwhirlwind/), { snd: P.sSwoosh(true), hitSnd: P.sHit('bludgeoning'), spark: smallImpact() }); return 450;
      case 'claw': case 'clawE': swing(from, to, hit, P.pick(dir('Generic/Creature/Claw'), { color: 'red' }), { hue: k === 'clawE' ? 200 : 0, snd: P.sSwoosh(true), hitSnd: k === 'clawE' ? P.sImpact('lightning') : P.sHit('slashing') }); return 380;
      case 'shield': swing(from, to, hit, melee(/^meleeattack06_shield/), { snd: P.sSwoosh(true), hitSnd: P.sHit('bludgeoning') }); return 380;
      case 'sword': case 'greatsword': swing(from, to, hit, melee(k === 'greatsword' ? /^greatsword/ : /^sword/), { snd: P.sOf('weapon-attacks/sword'), hitSnd: P.sHit('slashing'), spark: smallImpact() }); return 400;
      case 'pistol': burst(from, to, hit, { n: 1, clip: (f) => ranged('bullet_01', { ft: f, color: 'orange' }), snd: gun, rate: 1.1, impact: smallImpact, hitSnd: () => P.sHit('slashing') }); return 420;
      case 'rifle': burst(from, to, hit, { n: 2, gap: 130, every: true, clip: (f) => ranged('bullet_01', { ft: f, color: 'orange' }), snd: gun, rate: 0.95, impact: smallImpact, hitSnd: () => P.sHit('slashing') }); return 480;
      case 'auto': burst(from, to, hit, { n: 6, gap: 80, spread: 28, every: true, big: 1.2, clip: (f) => ranged('bullet_02', { ft: f, color: 'orange' }), snd: gun, rate: 1.2, vol: 0.8, impact: smallImpact }); return 700;
      case 'shotgun': burst(from, to, hit, { n: 6, gap: 0, spread: 44, flash: false, clip: (f) => ranged('bullet_02', { ft: f, color: 'orange' }), snd: gun, rate: 0.6, vol: 1.3, impact: smallImpact, hitSnd: () => P.sHit('bludgeoning') }); muzzle(from, to, 1.8); return 450;
      case 'cannon': burst(from, to, hit, { n: 1, big: 1.8, clip: (f) => ranged('bullet_02', { ft: f, color: 'orange' }), snd: gun, rate: 0.5, vol: 1.4, impact: () => explosion(false), hitSnd: boomS }); return 520;
      case 'rail': muzzle(from, to, 1.6); P.play(ranged('snipe', { ft }), { mode: 'proj', from, to, miss: !hit, snd: gun(), rate: 0.45, vol: 1.4, then: hit ? () => P.play(smallImpact(), { mode: 'at', to, scale: 0.5, snd: P.sImpact('lightning') }) : null, thenAt: 0.55 }); P.sound(P.sOf('ranged-magic/generic/beam'), 0, 0.7); return 650;
      case 'laser': P.play(ranged('lasershot', { ft, color: /thermal|heat|burn/i.test(w.n + w.d) ? 'red' : 'blue' }), { mode: 'proj', from, to, miss: !hit, snd: P.sOf('ranged-magic/generic/beam'), then: hit ? () => P.sound(P.sImpact('fire')) : null, thenAt: 0.6 }); return 420;
      case 'beam': {
        const c = P.pick((x) => x.dir === 'Generic/RangedSpell/Beam', { ft }) || P.pick((x) => x.dir === 'Generic/Energy' && x.lf.startsWith('energybeam'));
        P.play(c, { mode: 'proj', from, to, miss: !hit, hue: /tachyon|andromeda|laser/i.test(w.n) ? 0 : 200, snd: P.sOf('ranged-magic/generic/beam'), vol: 1.3, then: hit ? () => P.play(explosion(false), { mode: 'at', to, scale: 0.5, snd: P.sImpact('fire') }) : null, thenAt: 0.6 });
        return 650;
      }
      case 'arc': P.play(P.pick((c) => c.p.includes('Chain_Lightning') && c.lf.includes('primary'), { ft }), { mode: 'proj', from, to, miss: !hit, snd: P.sOf('3rd-level-spells/call-lightning/v1/secondary'), then: hit ? () => P.sound(P.sImpact('lightning')) : null, thenAt: 0.5 }); return 450;
      case 'warp': P.play(P.pick((c) => c.p.includes('RangedSpell/Helix/001/') && !/cast|hit/.test(c.lf), { ft }), { mode: 'proj', from, to, miss: !hit, hue: 230, snd: P.sOf('ranged-magic/generic/energy-strands'), thenAt: 0.7, then: hit ? () => P.play(P.pick((c) => c.p.includes('Black_Hole') && c.lf.includes('complete')), { mode: 'at', to, cells: 2, snd: P.sImpact('psychic') }) : null }); return 750;
      case 'missile': case 'missileE': {
        const n = /rack|sharanga|pinaka|vijaya|cluster|hurricane|shatterhead|swarm/i.test(w.n) ? 4 : 1;
        for (let i = 0; i < n; i++) setTimeout(() => P.play(ranged(n > 1 ? 'packhoundmissile' : 'missile', { ft, color: 'white' }) || ranged('missile', { ft }), { mode: 'proj', from, to, miss: !hit, off: n > 1 ? [rnd(40), rnd(30)] : null, hue: k === 'missileE' ? 200 : 0, snd: i === 0 ? P.sPick((c) => c.lf.startsWith('fireball-beam')) : null, thenAt: 0.85, then: hit ? () => P.play(explosion(n === 1), { mode: 'at', to, cells: n > 1 ? 1.6 : 2.4, off: n > 1 ? [rnd(40), rnd(30)] : null, hue: k === 'missileE' ? 200 : 0, snd: i === 0 ? boomS() : null }) : null }), i * 140);
        return 1500;
      }
      case 'artillery': muzzle(from, to, 2.2); P.play(ranged('launchcannonball', { ft }) || ranged('bullet_02', { ft }), { mode: 'proj', from, to, miss: !hit, snd: gun(), rate: 0.4, vol: 1.5, thenAt: 0.85, then: () => P.play(explosion(true), { mode: 'at', to, cells: 3.2, snd: boomS(), vol: 1.3 }) }); return 1300;
      case 'flame': P.play(P.pick((c) => c.dir === 'Generic/Template/Cone/Breath_Weapon' && c.lf.includes('fire'), { want: ['burst'] }), { mode: 'cone', from, aim: to, cells: Math.min(6, Math.max(3, ft / 5 + 1)), snd: P.sPick((c) => c.lf.startsWith('breath-attack-small-fire')) || P.sPick((c) => c.lf.startsWith('burning-hands')) }); return 600;
      case 'nexus': case 'nexusE': case 'nexusX':
        for (let i = 0; i < 5; i++) setTimeout(() => P.play(ranged('packhoundmissile', { ft }), { mode: 'proj', from, to, miss: !hit || Math.random() < 0.2, off: [rnd(50), rnd(36)], hue: k === 'nexusE' ? 260 : k === 'nexusX' ? 160 : 0, snd: i === 0 ? P.sOf('ranged-magic/generic/energy-strands') : null, thenAt: 0.8, then: hit && i === 0 ? () => P.sound(k === 'nexusX' ? boomS() : P.sHit('slashing')) : null }), i * 90);
        return 1100;
      case 'tech':
        P.play(P.pick((c) => c.p.includes('RangedSpell/Helix/001/') && !/cast|hit/.test(c.lf), { ft }), { mode: 'proj', from, to, miss: !hit, hue: 120, snd: P.sOf('ranged-magic/generic/energy-strands'), thenAt: 0.7, then: () => P.play(P.pick((c) => c.dir === 'Generic/Marker/SciFi' && c.lf.startsWith('markerscificomplete'), { color: hit ? 'greenyellow' : 'bluepurple' }), { mode: 'at', to, scale: 0.4, snd: hit ? P.sImpact('psychic') : null }) });
        return 800;
      default: return 0;
    }
  } catch (e) { console.error('efeito do LANCER', k, e); return 0; }
}

/** Mech destruído: explosão grande do pacote (com estilhaços). Devolve true se tocou. */
export function lancerBoom(tokenId) {
  if (!isLancer() || !P.ready()) return false;
  P.play(explosion(true), { mode: 'at', to: tokenId, cells: 4, snd: P.sPick((c) => c.lf.startsWith('fireball-explosion')), vol: 1.4 });
  setTimeout(() => P.play(P.pick((c) => c.dir === 'Generic/Explosion' && c.lf.startsWith('shrapnelbomb')), { mode: 'at', to: tokenId, cells: 3 }), 250);
  return true;
}
/** Lock On com o marcador sci-fi do pacote. */
export function lancerLock(from, to) {
  if (!isLancer() || !P.ready()) return false;
  P.play(P.pick((c) => c.dir === 'Generic/Marker/SciFi' && c.lf.startsWith('markerscificomplete'), { color: 'pinkyellow' }), { mode: 'at', to, scale: 0.5, snd: P.sPick((c) => c.dir === 'magic-signs/runes/v1' && /rune-complete/.test(c.lf)) });
  return true;
}

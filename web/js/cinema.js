// Cinema (2.0): cartão de abertura quando o Mestre troca de cena, "COMBATE!" quando a luta começa
// e o holofote de turno — o retrato de quem age entra na tela, e para o dono aparece "SUA VEZ".
import { S, on } from './net.js';
import { esc } from './util.js';

export const cineOn = () => { try { return localStorage.getItem('lvtt.fx2.cine') !== '0'; } catch { return true; } };
let layer = null;
function host() {
  if (!layer) { layer = document.createElement('div'); layer.id = 'cine'; document.body.append(layer); }
  return layer;
}
function show(html, cls, ms) {
  const el = document.createElement('div');
  el.className = 'cine ' + cls;
  el.innerHTML = html;
  host().append(el);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 700);
  return el;
}
let actx = null;
function chime(notes) {
  try {
    if (localStorage.getItem('lvtt.fx2.cinesnd') === '0') return;
    actx ||= new AudioContext();
    const t = actx.currentTime;
    notes.forEach(([f, d, k = 0.12], i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(k, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.6 + i * 0.05);
      o.connect(g).connect(actx.destination); o.start(t + d); o.stop(t + d + 0.8);
    });
  } catch { /* sem áudio */ }
}

export function sceneCard(name, sub = 'NOVA CENA', ms = 2600) {
  if (!cineOn()) return;
  show(`<i class="bar t"></i><i class="bar b"></i><div class="ctitle"><small>${esc(sub)}</small><h1>${esc(name)}</h1><em></em></div>`, 'scene', ms);
  chime([[196, 0, 0.08], [294, 0.15, 0.07], [392, 0.3, 0.06]]);
}

function entryInfo(c) {
  const t = S.world.scenes[c.scene]?.tokens[c.token];
  const a = t && S.world.actors[t.actor];
  return { name: a?.name || t?.name || c.ice?.name || c.name || '???', img: a?.img || t?.img || '', mine: !!a && a.owner === S.me?.id, color: t?.color || '#4aa3ff', hidden: !!t?.hidden };
}

export function initCinema() {
  let lastScene = null, lastCur = null, lastActive = null, ready = false;
  on('reset', () => {
    lastScene = S.world?.activeScene; lastCur = S.world?.combat?.cur ?? null; lastActive = !!S.world?.combat?.active;
    ready = true;
  });
  on('scenes', () => {
    if (!ready || !S.world) return;
    const id = S.world.activeScene;
    if (id && id !== lastScene) { lastScene = id; sceneCard(S.world.scenes[id]?.name || 'Cena'); }
  });
  on('combat', () => {
    if (!ready || !cineOn()) return;
    const cb = S.world.combat || {};
    const starting = cb.active && !lastActive;
    if (starting) {
      show('<div class="cfight"><h1>⚔ COMBATE!</h1><small>Rolem a iniciativa</small></div>', 'fight', 1600);
      chime([[220, 0, 0.12], [165, 0.12, 0.12], [110, 0.24, 0.14]]);
    }
    lastActive = !!cb.active;
    const cur = cb.active ? cb.cur : null;
    if (cur && cur !== lastCur) {
      const c = (cb.list || []).find((x) => x.id === cur);
      if (c) {
        const e = entryInfo(c);
        if (!e.hidden || S.me?.role === 'gm') setTimeout(() => {
          show(`<div class="cturn ${e.mine ? 'mine' : ''}" style="--tc:${esc(e.color)}">${e.img ? `<i class="pic" style="background-image:url('${esc(e.img)}')"></i>` : `<i class="pic none">${esc(e.name.slice(0, 1))}</i>`}
            <div><small>RODADA ${cb.round || 1}${e.mine ? '' : ' · VEZ DE'}</small><b>${e.mine ? 'SUA VEZ!' : esc(e.name)}</b>${e.mine ? `<em>${esc(e.name)}</em>` : ''}</div></div>`, 'turn', e.mine ? 2200 : 1500);
          if (e.mine) chime([[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1]]);
        }, starting ? 1300 : 0);
      }
    }
    lastCur = cur;
  });
}

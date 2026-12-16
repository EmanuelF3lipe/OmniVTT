// Omni VTT 2.0: névoa de guerra e desenho (painéis), trilha sonora sincronizada, pausa,
// "mostrar aos jogadores" (handouts), relógio de sessão e a tela de atalhos.
import { S, on, send, isGM, viewScene } from './net.js';
import { V, fogSet, fogSend, redraw } from './iso.js';
import { LIGHTS, forgetSeen } from './vision.js';
import { WEATHER } from './weather.js';
import { initDice3d } from './dice3d.js';
import { initCinema } from './cinema.js';
import { initDirector, dirBar, toggleDirector } from './director.js';
import { initMapx } from './mapx.js';
import { $, esc, toast, pickFile, uploadImage, uploadAudio, clamp } from './util.js';

const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem('lvtt.' + k); localStorage.setItem('lvtt.' + k, v); } catch { return null; } return null; };
export const VERSION = '3.1.5';

// ------------------------------------------------------------ painel da névoa
/** Células em volta dos tokens dos jogadores (raio em quadrados). */
function aroundCells(sc, r) {
  const cells = [];
  for (const tk of Object.values(sc.tokens)) {
    const a = S.world.actors[tk.actor];
    if (!a?.owner || !S.world.users[a.owner] || S.world.users[a.owner].role === 'gm') continue;
    const s0 = Math.max(1, Math.round(tk.size >= 1 ? tk.size : 1));
    for (let y = tk.y - r; y < tk.y + s0 + r; y++) for (let x = tk.x - r; x < tk.x + s0 + r; x++) if (x >= 0 && y >= 0 && x < sc.w && y < sc.h) cells.push(y * sc.w + x);
  }
  return cells;
}
const fogR = () => clamp(+LS('fogr') || 4, 1, 20);
const fogAuto = (sc) => !!sc && LS('fogauto.' + sc.id) === '1';
function fogPanel() {
  const el = document.createElement('div');
  el.id = 'fogpanel'; el.className = 'panel hidden toolpanel';
  document.body.append(el);
  const draw = () => {
    const on1 = V.tool === 'fog' && isGM();
    el.classList.toggle('hidden', !on1);
    if (!on1) return;
    const b = V.fogB, sc = viewScene();
    const n = (sc?.fog || '').split('1').length - 1;
    el.innerHTML = `<h3>☁ NÉVOA DE GUERRA</h3>
      <div class="modes"><button data-fm="hide" class="${b.mode === 'hide' ? 'on' : ''}">■ Cobrir</button><button data-fm="reveal" class="${b.mode === 'reveal' ? 'on' : ''}">□ Revelar</button></div>
      <div class="modes"><button data-fs="brush" class="${b.shape === 'brush' ? 'on' : ''}">● Pincel</button><button data-fs="rect" class="${b.shape === 'rect' ? 'on' : ''}">▭ Retângulo</button></div>
      ${b.shape === 'brush' ? `<label class="fld"><span>PINCEL</span><input type="range" min="1" max="8" value="${b.size}" data-fz="1"><b class="fzv">${b.size}×${b.size}</b></label>` : ''}
      <div class="row wrap"><button data-fc="all">Cobrir o mapa todo</button><button data-fc="none">Revelar tudo</button></div>
      <div class="row wrap"><button data-fc="around" title="Revela as células em volta dos tokens dos jogadores">◉ Revelar ao redor dos jogadores</button>
        <label class="fld sm"><span>RAIO</span><input type="number" min="1" max="20" value="${fogR()}" data-fr="1"></label></div>
      <label class="chk"><input type="checkbox" data-fa="1" ${fogAuto(sc) ? 'checked' : ''}><span>Revelar sozinho quando os jogadores andam</span></label>
      <p class="hint">${sc?.fog ? `${n} de ${sc.w * sc.h} células cobertas.` : 'Sem névoa nesta cena.'} Shift inverte (cobre ↔ revela). Os jogadores não veem o terreno nem os tokens embaixo da névoa — só os próprios. Você vê tudo, com a névoa em roxo.</p>`;
  };
  el.onclick = (e) => {
    const t = e.target.closest('button'), sc = viewScene();
    if (!t || !sc) return;
    const d = t.dataset;
    if (d.fm) V.fogB.mode = d.fm;
    else if (d.fs) V.fogB.shape = d.fs;
    else if (d.fc === 'all') { sc.fog = '1'.repeat(sc.w * sc.h); fogSend(sc); }
    else if (d.fc === 'none') { sc.fog = ''; fogSend(sc); }
    else if (d.fc === 'around') {
      const cells = aroundCells(sc, fogR());
      if (!cells.length) return toast('Nenhum token de jogador nesta cena');
      if (fogSet(sc, cells, '0')) fogSend(sc);
    }
    redraw(); draw();
  };
  el.oninput = (e) => {
    if (e.target.dataset.fz) { V.fogB.size = +e.target.value; const v = el.querySelector('.fzv'); if (v) v.textContent = `${V.fogB.size}×${V.fogB.size}`; }
    if (e.target.dataset.fr) LS('fogr', clamp(+e.target.value || 4, 1, 20));
  };
  // revelar ao andar: o cliente do Mestre abre a névoa em volta dos tokens dos jogadores na cena ativa
  let tm = 0;
  const autoReveal = () => {
    const sc = S.world?.scenes[S.world.activeScene];
    if (!isGM() || !sc?.fog || !fogAuto(sc)) return;
    if (fogSet(sc, aroundCells(sc, fogR()), '0')) fogSend(sc);
  };
  el.onchange = (e) => { const sc = viewScene(); if (e.target.dataset.fa && sc) { LS('fogauto.' + sc.id, e.target.checked ? '1' : '0'); if (e.target.checked) autoReveal(); } };
  on('tokens', () => { clearTimeout(tm); tm = setTimeout(autoReveal, 250); });
  for (const ev of ['tool', 'reset', 'scenes']) on(ev, draw);
}

// ------------------------------------------------------- luz, visão e clima
const LCOL = [['#ffb45a', 'Fogo'], ['#fff4d8', 'Branca'], ['#7fc8ff', 'Fria'], ['#19f0ff', 'Neon ciano'], ['#ff2a8a', 'Neon rosa'], ['#ff3a2a', 'Emergência'], ['#7dff8a', 'Química'], ['#b48cff', 'Arcana']];
const DARK = [[0, 'Dia'], [0.35, 'Entardecer'], [0.65, 'Noite'], [0.92, 'Breu']];
function envPanel() {
  const el = document.createElement('div');
  el.id = 'envpanel'; el.className = 'panel hidden toolpanel wide';
  document.body.append(el);
  const draw = () => {
    el.classList.toggle('hidden', V.tool !== 'light');
    if (V.tool !== 'light') return;
    const sc = viewScene();
    if (!sc) return;
    const vs = sc.vision || {}, wx = sc.weather || {}, gm = isGM();
    const t = sc.tokens[V.sel], a = t && S.world.actors[t.actor];
    const mine = t && (gm || a?.owner === S.me.id);
    el.innerHTML = `<h3>💡 LUZ E AMBIENTE</h3>
      ${gm ? `<h4>VISÃO DINÂMICA</h4>
      <label class="chk big"><input type="checkbox" data-vo="1" ${vs.on ? 'checked' : ''}><span>Ligada nesta cena</span></label>
      ${vs.on ? `<div class="modes m4">${DARK.map(([v, n]) => `<button data-vd="${v}" class="${Math.abs((+vs.dark || 0) - v) < 0.06 ? 'on' : ''}">${n}</button>`).join('')}</div>
        <label class="fld"><span>ESCURIDÃO</span><input type="range" min="0" max="1" step="0.05" value="${+vs.dark || 0}" data-vk="dark"></label>
        <label class="fld"><span>PAREDE</span><input type="range" min="1" max="5" step="1" value="${+vs.wall || 2}" data-vk="wall"><b>${+vs.wall || 2} alt.</b></label>
        <label class="fld"><span>ALCANCE</span><input type="range" min="4" max="60" step="1" value="${+vs.range || 40}" data-vk="range"><b>${+vs.range || 40} q.</b></label>
        <div class="row wrap"><button data-vx="reset" title="Todos os jogadores esquecem o que já exploraram nesta cena">↺ Reiniciar exploração</button></div>
        <p class="hint">Blocos com ${+vs.wall || 2}+ de altura acima dos olhos bloqueiam a visão. Cada jogador vê o que os próprios tokens veem, lembra (escurecido) do que já explorou, e no escuro (Noite/Breu) só enxerga o que está iluminado. Você vê tudo; o que nenhum jogador vê fica sombreado.</p>` : ''}
      <h4>CLIMA</h4>
      <div class="modes m3 wx">${WEATHER.map(([k, i, n]) => `<button data-wk="${k}" class="${(wx.k || '') === k ? 'on' : ''}" title="${n}">${i} ${n}</button>`).join('')}</div>
      ${wx.k ? `<label class="fld"><span>INTENSIDADE</span><input type="range" min="0.1" max="1" step="0.05" value="${wx.i ?? 0.6}" data-wi="1"></label>` : ''}` : ''}
      <h4>LUZ DO TOKEN</h4>
      ${!t ? '<p class="hint">Clique num token no mapa para dar luz a ele (tocha, lanterna, farol de carro…).</p>' : !mine ? '<p class="hint">Você só muda a luz dos seus tokens.</p>'
        : `<p class="tsel"><b>${esc(a?.name || t.name)}</b> · luz ${+t.light || 0} q.</p>
        <div class="modes m4">${LIGHTS.map(([r, n]) => `<button data-lr="${r}" class="${(+t.light || 0) === r ? 'on' : ''}">${n}${r ? ` <small>${r}</small>` : ''}</button>`).join('')}</div>
        <label class="fld"><span>RAIO</span><input type="range" min="0" max="20" step="0.5" value="${+t.light || 0}" data-lrr="1"></label>
        <div class="inks">${LCOL.map(([c, n]) => `<button data-lc="${c}" class="${(t.lightc || '#ffb45a') === c ? 'on' : ''}" style="background:${c}" title="${n}"></button>`).join('')}</div>`}
      <p class="hint">Tecla L. A luz só aparece com a visão dinâmica ligada e alguma escuridão.</p>`;
  };
  const upd = (patch) => { const sc = viewScene(); if (sc) send('scene.update', { id: sc.id, patch }); };
  const tok = (patch) => { const sc = viewScene(); if (sc && V.sel) send('token.update', { scene: sc.id, id: V.sel, patch }); };
  el.onclick = (e) => {
    const b = e.target.closest('button'), sc = viewScene();
    if (!b || !sc) return;
    const d = b.dataset, vs = sc.vision || {};
    if (d.vd !== undefined) upd({ vision: { ...vs, on: true, dark: +d.vd } });
    else if (d.vx === 'reset') { send('fx', { kind: 'vis:reset', scene: sc.id }); toast('Exploração reiniciada para todos'); }
    else if (d.wk !== undefined) upd({ weather: d.wk ? { k: d.wk, i: sc.weather?.i ?? 0.6 } : null });
    else if (d.lr !== undefined) tok({ light: +d.lr });
    else if (d.lc) tok({ light: +(sc.tokens[V.sel]?.light) || 4, lightc: d.lc });
  };
  el.onchange = (e) => {
    const sc = viewScene(), d = e.target.dataset;
    if (!sc) return;
    const vs = sc.vision || {};
    if (d.vo) upd({ vision: e.target.checked ? { dark: 0, wall: 2, range: 40, ...vs, on: true } : { ...vs, on: false } });
    else if (d.vk) upd({ vision: { ...vs, [d.vk]: +e.target.value } });
    else if (d.wi) upd({ weather: { ...(sc.weather || {}), i: +e.target.value } });
    else if (d.lrr) tok({ light: +e.target.value });
  };
  for (const ev of ['tool', 'reset', 'scenes', 'sel', 'tokens']) on(ev, () => { if (!el.contains(document.activeElement) || document.activeElement.type !== 'range') draw(); });
  on('fx', (m) => { if (m.kind === 'vis:reset') { forgetSeen(m.scene); redraw(); } });
}

// ----------------------------------------------------------- painel de desenho
const INKS = ['#ff4d6a', '#ffb020', '#ffe45a', '#4dff88', '#3ad6ff', '#4a7dff', '#c86bff', '#ffffff', '#20242c'];
function drawPanel() {
  const el = document.createElement('div');
  el.id = 'drawpanel'; el.className = 'panel hidden toolpanel';
  document.body.append(el);
  const MODES = [['pen', '✎ Livre'], ['line', '╱ Reta'], ['arrow', '➚ Seta'], ['rect', '▭ Retângulo'], ['circle', '◯ Círculo'], ['text', 'T Texto'], ['erase', '⌫ Borracha']];
  const draw = () => {
    el.classList.toggle('hidden', V.tool !== 'draw');
    if (V.tool !== 'draw') return;
    const k = V.ink;
    el.innerHTML = `<h3>✎ DESENHO</h3>
      <div class="modes m3">${MODES.map(([m, n]) => `<button data-im="${m}" class="${k.mode === m ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="inks">${INKS.map((c) => `<button data-ic="${c}" class="${k.color === c ? 'on' : ''}" style="background:${c}" title="${c}"></button>`).join('')}<input type="color" value="${k.color}" data-icc="1" title="Outra cor"></div>
      ${k.mode === 'text' ? `<label class="fld"><span>TAMANHO DO TEXTO</span><input type="range" min="0.7" max="3" step="0.1" value="${k.size}" data-isz="1"></label>`
        : `<label class="fld"><span>ESPESSURA</span><input type="range" min="1" max="12" value="${k.lw}" data-ilw="1"></label>`}
      <div class="row wrap"><button data-iclr="mine">Apagar os meus</button>${isGM() ? '<button data-iclr="all" class="danger">Apagar todos</button>' : ''}</div>
      <p class="hint">Todos na mesa veem os desenhos. Clique direito num desenho apaga (os seus; o Mestre apaga qualquer um). Atalho: D.</p>`;
  };
  el.onclick = (e) => {
    const t = e.target.closest('button'), sc = viewScene();
    if (!t) return;
    const d = t.dataset;
    if (d.im) V.ink.mode = d.im;
    else if (d.ic) V.ink.color = d.ic;
    else if (d.iclr && sc) {
      const ids = Object.values(sc.templates || {}).filter((x) => x.kind === 'draw' && (d.iclr === 'all' ? isGM() : x.user === S.me.id)).map((x) => x.id);
      if (ids.length && (d.iclr !== 'all' || confirm(`Apagar os ${ids.length} desenhos desta cena?`))) for (const id of ids) send('template.delete', { scene: sc.id, id });
    }
    LS('ink', JSON.stringify(V.ink));
    draw();
  };
  el.oninput = (e) => {
    const d = e.target.dataset;
    if (d.ilw) V.ink.lw = +e.target.value;
    if (d.isz) V.ink.size = +e.target.value;
    if (d.icc) { V.ink.color = e.target.value; }
    LS('ink', JSON.stringify(V.ink));
  };
  el.onchange = (e) => { if (e.target.dataset.icc) draw(); };
  try { Object.assign(V.ink, JSON.parse(LS('ink') || '{}')); } catch { /* preferência velha */ }
  if (V.ink.mode === 'erase') V.ink.mode = 'pen';
  for (const ev of ['tool', 'reset']) on(ev, draw);
}

// ----------------------------------------------------------- trilha sonora
const audio = new Audio();
audio.preload = 'auto';
let skew = 0; // relógio do servidor − relógio local
let needClick = false;
const musicVol = () => clamp(+(LS('musvol') ?? 0.6), 0, 1);
const M = () => S.world?.music || {};
const curTrack = () => (M().list || []).find((x) => x.id === M().cur);

function syncAudio() {
  const m = M(), tr = curTrack();
  audio.loop = !!m.loop;
  rampVol(clamp((m.vol ?? 1) * musicVol(), 0, 1));
  if (!tr || !m.playing) { audio.pause(); return; }
  const src = new URL(tr.url, location.href).href;
  const pos = (m.off || 0) + Math.max(0, (Date.now() + skew - (m.at || 0)) / 1000);
  const start = () => {
    let p = pos;
    if (audio.duration && isFinite(audio.duration)) p = m.loop ? p % audio.duration : Math.min(p, audio.duration);
    if (Math.abs(audio.currentTime - p) > 1.5) audio.currentTime = p;
    audio.play().then(() => { needClick = false; badge(); }).catch(() => { needClick = true; badge(); });
  };
  if (audio.src !== src) { audio.src = src; audio.addEventListener('loadedmetadata', start, { once: true }); audio.load(); }
  else start();
}
let rampT = 0;
function rampVol(to) {
  clearInterval(rampT);
  const from = audio.volume, t0 = performance.now(), dur = Math.abs(to - from) > 0.05 && !audio.paused ? 1200 : 0;
  if (!dur) { audio.volume = to; return; }
  rampT = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / dur); audio.volume = clamp(from + (to - from) * k, 0, 1); if (k >= 1) clearInterval(rampT); }, 50);
}
// faixa acabou (sem repetir): o Mestre passa para a próxima
audio.addEventListener('ended', () => {
  if (!isGM()) return;
  const m = M(), l = m.list || [];
  const i = l.findIndex((x) => x.id === m.cur);
  if (m.loop || i < 0) return;
  if (m.shuffle && l.length > 1) return setMusic({ cur: l[(i + 1 + Math.floor(Math.random() * (l.length - 1))) % l.length].id, off: 0, playing: true }, true);
  if (i + 1 < l.length) setMusic({ cur: l[i + 1].id, off: 0, playing: true }, true);
  else setMusic({ playing: false, off: 0 }, false);
});
function setMusic(patch, stamp) {
  const m = { list: [], vol: 1, ...M(), ...patch };
  if (m.playing && !stamp) stamp = true;
  send('music.set', { music: m, stamp });
}
function badge() {
  const b = $('#tb-music');
  if (!b) return;
  const m = M();
  b.classList.toggle('on', !!(m.playing && curTrack()));
  b.classList.toggle('warn', needClick && !!m.playing);
  b.title = needClick && m.playing ? 'Clique para ouvir a trilha sonora (o navegador bloqueou o som)' : m.playing && curTrack() ? `Tocando: ${curTrack().name}` : 'Trilha sonora';
}
function pickFiles(accept) {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = true;
    i.onchange = () => res([...i.files]);
    i.click();
  });
}
const fmtT = (s) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '--:--');

function musicPanel() {
  const el = document.createElement('div');
  el.id = 'musicpanel'; el.className = 'panel hidden';
  document.body.append(el);
  let open = false, tick = 0;
  const draw = () => {
    el.classList.toggle('hidden', !open);
    badge();
    if (!open) return;
    const m = M(), l = m.list || [], tr = curTrack(), gm = isGM();
    el.innerHTML = `<div class="mhead"><h3>♫ TRILHA SONORA</h3><button class="x" data-mx="close" title="Fechar">✕</button></div>
      <div class="mnow">${tr ? `<b>${esc(tr.name)}</b><small class="mpos">${fmtT(audio.currentTime)} / ${fmtT(audio.duration)}</small>` : '<small>Nada tocando.</small>'}</div>
      ${gm ? `<div class="mctl"><button data-mx="prev" title="Anterior">⏮</button><button data-mx="play" class="primary" title="${m.playing ? 'Pausar' : 'Tocar'}">${m.playing ? '⏸' : '▶'}</button><button data-mx="stop" title="Parar">⏹</button><button data-mx="next" title="Próxima">⏭</button>
        <button data-mx="loop" class="${m.loop ? 'on' : ''}" title="Repetir a faixa">🔁</button><button data-mx="shuf" class="${m.shuffle ? 'on' : ''}" title="Aleatório">🔀</button></div>
        <label class="fld"><span>VOLUME PARA A MESA</span><input type="range" min="0" max="1" step="0.05" value="${m.vol ?? 1}" data-mv="1"></label>` : ''}
      <label class="fld"><span>MEU VOLUME</span><input type="range" min="0" max="1" step="0.05" value="${musicVol()}" data-myv="1"></label>
      ${needClick && m.playing ? '<button data-mx="unlock" class="primary">🔊 Ativar o som</button>' : ''}
      ${gm ? `<h4>FAIXAS</h4><div class="mlist">${l.map((x) => `<div class="mrow ${x.id === m.cur ? 'cur' : ''}" data-id="${x.id}"><button data-mx="pick" title="Tocar">${x.id === m.cur && m.playing ? '♪' : '▶'}</button><span>${esc(x.name)}</span><button class="x" data-mx="rm" title="Tirar da lista">✕</button></div>`).join('') || '<p class="empty">— nenhuma faixa —</p>'}</div>
        <div class="row"><button data-mx="add">+ Enviar músicas</button></div>
        <p class="hint">MP3, OGG, WAV, M4A ou FLAC. Todos ouvem a mesma faixa no mesmo ponto; cada jogador ajusta o próprio volume.</p>`
        : '<p class="hint">O Mestre escolhe a trilha. Aqui você ajusta só o seu volume.</p>'}`;
  };
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.mx, m = M(), l = m.list || [];
    const i = l.findIndex((x) => x.id === m.cur);
    const pos = () => (m.playing ? (m.off || 0) + (Date.now() + skew - (m.at || 0)) / 1000 : m.off || 0);
    if (k === 'close') { open = false; draw(); }
    else if (k === 'unlock') { needClick = false; syncAudio(); draw(); }
    else if (k === 'play') {
      if (!l.length) return toast('Envie uma música primeiro');
      if (m.playing) setMusic({ playing: false, off: audio.currentTime || pos() }, false);
      else setMusic({ playing: true, cur: m.cur || l[0].id, off: m.cur ? m.off || 0 : 0 }, true);
    } else if (k === 'stop') setMusic({ playing: false, off: 0 }, false);
    else if (k === 'next' && l.length) setMusic({ cur: l[(i + 1) % l.length].id, off: 0, playing: true }, true);
    else if (k === 'prev' && l.length) setMusic({ cur: l[(i - 1 + l.length) % l.length].id, off: 0, playing: true }, true);
    else if (k === 'loop') setMusic({ loop: !m.loop, off: m.playing ? audio.currentTime : m.off || 0 }, !!m.playing);
    else if (k === 'shuf') setMusic({ shuffle: !m.shuffle, off: m.playing ? audio.currentTime : m.off || 0 }, !!m.playing);
    else if (k === 'pick') setMusic({ cur: b.closest('.mrow').dataset.id, off: 0, playing: true }, true);
    else if (k === 'rm') {
      const id = b.closest('.mrow').dataset.id;
      setMusic({ list: l.filter((x) => x.id !== id), ...(id === m.cur ? { cur: null, playing: false, off: 0 } : { off: m.playing ? audio.currentTime : m.off || 0 }) }, !!m.playing && id !== m.cur);
    } else if (k === 'add') {
      const files = await pickFiles('audio/*,.mp3,.ogg,.wav,.m4a,.flac');
      const add = [];
      for (const f of files) {
        toast(`Enviando ${f.name}…`);
        const url = await uploadAudio(f);
        if (url) add.push({ id: Math.random().toString(36).slice(2, 10), name: f.name.replace(/\.[^.]+$/, '').slice(0, 80), url });
      }
      if (add.length) { const mm = M(); setMusic({ list: [...(mm.list || []), ...add], off: mm.playing ? audio.currentTime : mm.off || 0 }, !!mm.playing); toast(`${add.length} faixa(s) adicionada(s)`); }
    }
  };
  el.oninput = (e) => {
    if (e.target.dataset.myv) { LS('musvol', e.target.value); audio.volume = clamp((M().vol ?? 1) * musicVol(), 0, 1); }
  };
  el.onchange = (e) => {
    if (e.target.dataset.mv) { const m = M(); setMusic({ vol: +e.target.value, off: m.playing ? audio.currentTime : m.off || 0 }, !!m.playing); }
  };
  setInterval(() => { if (open && !el.classList.contains('hidden')) { const p = el.querySelector('.mpos'); if (p) p.textContent = `${fmtT(audio.currentTime)} / ${fmtT(audio.duration)}`; } if (++tick % 20 === 0 && M().playing && !audio.paused) syncAudio(); }, 500);
  on('music', () => { syncAudio(); draw(); });
  on('reset', () => { syncAudio(); draw(); });
  return { toggle: () => { open = !open; if (needClick) { needClick = false; syncAudio(); } draw(); } };
}

// --------------------------------------------------- mostrar aos jogadores
export function showToAll(o) { send('show', o); }
function showWin(m) {
  const old = $('#showwin');
  if (old) old.remove();
  const el = document.createElement('div');
  el.id = 'showwin';
  el.innerHTML = `<div class="shbox">${m.title ? `<h3>${esc(m.title)}</h3>` : ''}${m.img ? `<img src="${esc(m.img)}" alt="">` : ''}${m.text ? `<div class="shtext">${esc(m.text)}</div>` : ''}
    <small>Mostrado por ${esc(m.by || 'Mestre')} · clique fora para fechar</small></div>`;
  el.onclick = (e) => { if (!e.target.closest('.shbox') || e.target.tagName === 'IMG') el.remove(); };
  document.body.append(el);
}
async function showImagePrompt() {
  const f = await pickFile('image/png,image/jpeg,image/webp,image/gif');
  const url = await uploadImage(f);
  if (!url) return;
  const title = (prompt('Título (opcional):') || '').trim();
  showToAll({ img: url, title });
}

// ------------------------------------------------------------------ pausa
function pauseBanner() {
  const el = document.createElement('div');
  el.id = 'pausebar';
  el.innerHTML = '<b>⏸ JOGO PAUSADO</b><small>O Mestre pausou a mesa — os tokens não se movem.</small>';
  document.body.append(el);
  const draw = () => { el.classList.toggle('on', !!S.world?.paused); $('#tb-pause')?.classList.toggle('on', !!S.world?.paused); };
  on('paused', draw); on('reset', draw);
}
const togglePause = () => { if (isGM()) send('pause.set', { paused: !S.world?.paused }); };

// --------------------------------------------------------------- atalhos
const KEYS = [
  ['Mapa', [['V', 'Selecionar / mover'], ['R', 'Régua (clique: pontos; Espaço move o token pela régua)'], ['P', 'Sinalizar (Mestre + Shift: leva a câmera de todos)'], ['A', 'Área de efeito'], ['D', 'Desenho'], ['L', 'Luz e ambiente (luz do token; Mestre: visão e clima)'], ['T', 'Mirar no token sob o mouse'], ['G', 'Grade'], ['Q / E', 'Girar a câmera'], ['C', 'Centralizar'], ['F', 'Ver o mapa inteiro'], ['H', 'Meu token'], ['+ / −', 'Zoom'], ['Setas', 'Mover o token selecionado (duas setas: diagonal); sem token, a câmera'], ['Shift + setas', 'Mover a câmera'], ['Esc', 'Cancelar / tirar a seleção'], ['Clique no 🚪', 'Abrir / fechar a porta'], ['Clique no 🕹', 'Usar alavanca (com o seu token perto)'], ['Del', 'Apagar o token selecionado']]],
  ['Mestre', [['M', 'Editor de mapa'], ['N', 'Névoa de guerra'], ['W', 'Paredes (como no Foundry): tipos na barra, duplo clique configura, Del apaga'], ['Botão direito no 🚪', 'Trancar / destrancar a porta'], ['Alt ao soltar o token', 'Atravessar paredes (só o Mestre)'], ['K', 'Gatilhos e armadilhas'], ['Ctrl+Z', 'Desfazer edição do mapa'], ['Pause', 'Pausar / continuar o jogo']]],
  ['Mouse', [['Botão direito / do meio', 'Arrastar o mapa'], ['Clique direito num token', 'Mirar'], ['Duplo clique', 'Abrir a ficha'], ['Ctrl + roda', 'Zoom (ou girar uma área)']]],
  ['Chat', [['/r 2d6+3', 'Rolar dados'], ['/r 1d20 # motivo', 'Rolar com descrição'], ['/gr 1d20', 'Rolagem secreta (só você e o Mestre)'], ['🔒', 'Botão do chat: todas as rolagens secretas'], ['?', 'Esta tela']]],
];
function helpWin() {
  const old = $('#helpwin');
  if (old) return old.remove();
  const el = document.createElement('div');
  el.id = 'helpwin';
  el.innerHTML = `<div class="hbox"><div class="mhead"><h3>⌨ ATALHOS · Omni VTT ${VERSION}</h3><button class="x" title="Fechar">✕</button></div>
    <div class="fxopts"><b>Efeitos:</b>${[['dice', '🎲 Dados animados'], ['cine', '🎬 Cenas e turnos'], ['cinesnd', '🔔 Sons das cenas'], ['weather', '🌧 Clima'], ['portal', '🌀 Travessia'], ['dirfx', '⚡ Clarões e tremores']].map(([k, n]) => `<label class="chk"><input type="checkbox" data-fx2="${k}" ${LS('fx2.' + k) === '0' ? '' : 'checked'}><span>${n}</span></label>`).join('')}</div>
    <div class="hcols">${KEYS.filter(([g]) => g !== 'Mestre' || isGM()).map(([g, l]) => `<section><h4>${g}</h4>${l.map(([k, d]) => `<div><kbd>${esc(k)}</kbd><span>${esc(d)}</span></div>`).join('')}</section>`).join('')}</div></div>`;
  el.onclick = (e) => { if (!e.target.closest('.hbox') || e.target.closest('.x')) el.remove(); };
  el.onchange = (e) => { const k = e.target.dataset.fx2; if (k) { LS('fx2.' + k, e.target.checked ? '1' : '0'); redraw(); } };
  document.body.append(el);
}

// ----------------------------------------------------- relógio da sessão
function sessionClock() {
  const t0 = Date.now();
  setInterval(() => {
    const b = $('#tb-clock');
    if (!b) return;
    const s = Math.floor((Date.now() - t0) / 1000);
    b.textContent = `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
  }, 15000);
}

// ----------------------------------------------------------------- barra
export function initTable2() {
  fogPanel(); drawPanel(); envPanel(); pauseBanner(); sessionClock(); initDice3d(); initCinema(); initDirector(); initMapx();
  const mp = musicPanel();
  const bar = document.createElement('div');
  bar.id = 'topx';
  $('#topbar').insertBefore(bar, $('#conn'));
  const draw = () => {
    bar.innerHTML = `<button id="tb-clock" class="ghost" title="Tempo desta sessão">0:00</button>
      <button id="tb-music" title="Trilha sonora">♫</button>
      ${dirBar()}
      ${isGM() ? `<button id="tb-show" title="Mostrar uma imagem para todos (handout)">🖼</button><button id="tb-pause" class="${S.world?.paused ? 'on' : ''}" title="Pausar o jogo (Pause)">⏸</button>` : ''}
      <button id="tb-help" title="Atalhos do teclado (?)">?</button>`;
    badge();
  };
  bar.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'tb-music') mp.toggle();
    else if (b.id === 'tb-pause') togglePause();
    else if (b.id === 'tb-show') showImagePrompt();
    else if (b.id === 'tb-help') helpWin();
    else if (b.id === 'tb-dir') toggleDirector();
    else if (b.id === 'tb-dstop') send('director.stop');
  };
  on('reset', draw);
  on('director', draw);
  // rolagens secretas: o cadeado do chat liga/desliga para todas as rolagens deste jogador
  const privBtn = () => { const b = $('#quick [data-priv]'); if (b) { b.classList.toggle('on', !!S.rollPriv); b.title = S.rollPriv ? 'Rolagens SECRETAS ligadas: só você e o Mestre veem. Clique para voltar ao público.' : 'Rolagens secretas: só você e o Mestre veem (ou /gr no chat)'; } };
  $('#quick')?.addEventListener('click', (e) => { if (e.target.closest('[data-priv]')) { S.rollPriv = !S.rollPriv; privBtn(); toast(S.rollPriv ? '🔒 Rolagens secretas: só você e o Mestre veem' : 'Rolagens públicas'); } });
  on('show', showWin);
  on('skew', (v) => { skew = v; });
  window.addEventListener('keydown', (ev) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || !S.world) return;
    if (ev.key === '?') { helpWin(); ev.preventDefault(); }
    else if (ev.key === 'Pause') togglePause();
    else if (ev.key === 'Escape') { $('#showwin')?.remove(); $('#helpwin')?.remove(); }
  });
  // destrava o som no primeiro clique (os navegadores bloqueiam áudio antes de uma interação)
  window.addEventListener('pointerdown', () => { if (needClick) { needClick = false; syncAudio(); } }, { capture: true });
}

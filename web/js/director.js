// Modo Diretor (2.1): o Mestre monta sequências (passos com tempo) e dispara para todos.
// O servidor aplica os passos de estado (música, clima, escuridão, cena, pausa) e manda os de apresentação
// (título, som, clarão, tremor, tela preta, mostrar) com a hora exata — aqui cada cliente toca no mesmo instante,
// respeitando as preferências dele (lvtt.fx2.cine, lvtt.fx2.dirfx e o som dos efeitos). Ver src/director.rs.
import { S, on, emit, send, isGM } from './net.js';
import { OPT } from './fx.js';
import { WEATHER } from './weather.js';
import { sceneCard } from './cinema.js';
import { $, esc, toast, pickFile, uploadImage, uploadAudio, clamp } from './util.js';

export const KINDS = [
  ['title', '🏷', 'Título'], ['sfx', '🔊', 'Som'], ['music', '♫', 'Música'], ['weather', '🌧', 'Clima'], ['dark', '🌙', 'Escuridão'],
  ['flash', '⚡', 'Clarão'], ['shake', '💥', 'Tremor'], ['black', '⬛', 'Tela preta'], ['show', '🖼', 'Mostrar'], ['scene', '🗺', 'Trocar cena'], ['pause', '⏸', 'Pausa'],
];
const SHOW = ['title', 'sfx', 'flash', 'shake', 'black', 'show'];
export const SNDS = [['thunder', 'Trovão'], ['boom', 'Explosão'], ['gong', 'Gongo'], ['alarm', 'Alarme'], ['whoosh', 'Rajada'], ['heart', 'Coração']];
const DARK = [[0, 'Dia'], [0.35, 'Entardecer'], [0.65, 'Noite'], [0.92, 'Breu']];
export const DEF = {
  title: { text: 'Título', sub: '', ms: 3000 }, sfx: { snd: 'thunder', url: '', name: '', vol: 0.8 }, music: { op: 'play', track: '', vol: 1 },
  weather: { wk: 'rain', i: 0.6 }, dark: { v: 0.65 }, flash: { color: '#ffffff', ms: 600 }, shake: { i: 0.6, ms: 700 }, black: { ms: 2000 },
  show: { title: '', text: '', img: '' }, scene: { id: '' }, pause: { on: true },
};
const TEMPLATES = {
  boss: () => ({ name: 'Entrada do chefe', steps: [
    { at: 0, k: 'music', op: 'vol', vol: 0.2 }, { at: 300, k: 'dark', v: 0.85 },
    { at: 900, k: 'sfx', snd: 'thunder', url: '', vol: 0.9 }, { at: 900, k: 'flash', color: '#dfe8ff', ms: 700 }, { at: 950, k: 'shake', i: 0.7, ms: 900 },
    { at: 1800, k: 'weather', wk: 'fog', i: 0.8 }, { at: 2600, k: 'sfx', snd: 'heart', url: '', vol: 0.8 },
    { at: 3200, k: 'title', text: 'Nome do chefe', sub: 'CHEFE', ms: 3500 },
    { at: 6800, k: 'music', op: 'play', track: '', vol: 1 }, { at: 7200, k: 'dark', v: 0.45 },
  ] }),
  thunder: () => ({ name: 'Trovão', steps: [
    { at: 0, k: 'flash', color: '#e8eeff', ms: 500 }, { at: 0, k: 'shake', i: 0.5, ms: 600 }, { at: 150, k: 'sfx', snd: 'thunder', url: '', vol: 0.9 },
  ] }),
  cut: () => ({ name: 'Corte para outra cena', steps: [
    { at: 0, k: 'black', ms: 2600 }, { at: 900, k: 'scene', id: '' }, { at: 1200, k: 'music', op: 'play', track: '', vol: 1 },
  ] }),
};
const kindOf = (k) => KINDS.find((x) => x[0] === k) || ['', '?', k];
const stepLen = (s) => (s.at || 0) + (SHOW.includes(s.k) ? s.ms || 1500 : 0);
const seqLen = (q) => Math.max(0, ...(q.steps || []).map(stepLen));
const rid = () => Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const fxOn = () => { try { return localStorage.getItem('lvtt.fx2.dirfx') !== '0'; } catch { return true; } };
let skew = 0;

// ============================================================ apresentação (todos)
let layer = null;
function host() {
  if (!layer || !layer.isConnected) { layer = document.createElement('div'); layer.id = 'dirfx'; document.body.append(layer); }
  return layer;
}
let actx = null;
const ac = () => (actx ||= new AudioContext());
function noiseBuf(sec) {
  const c = ac(), b = c.createBuffer(1, Math.ceil(c.sampleRate * sec), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
/** Sons embutidos, sintetizados na hora (nenhum arquivo de terceiros). */
function synth(kind, vol) {
  const c = ac(), t = c.currentTime, out = c.createGain();
  out.gain.value = vol;
  out.connect(c.destination);
  const env = (node, a, peak, dec, at = 0) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(peak, t + at + a); g.gain.exponentialRampToValueAtTime(0.0001, t + at + a + dec); node.connect(g).connect(out); return g; };
  const noise = (sec, type, f0, f1, a, peak, dec, at = 0) => {
    const s = c.createBufferSource(), f = c.createBiquadFilter();
    s.buffer = noiseBuf(sec); f.type = type; f.frequency.setValueAtTime(f0, t + at); f.frequency.exponentialRampToValueAtTime(f1, t + at + sec);
    s.connect(f); env(f, a, peak, dec, at); s.start(t + at); s.stop(t + at + sec);
  };
  const osc = (type, f0, f1, a, peak, dec, at = 0) => {
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(f1, t + at + a + dec);
    env(o, a, peak, dec, at); o.start(t + at); o.stop(t + at + a + dec + 0.05);
  };
  if (kind === 'thunder') { noise(0.25, 'highpass', 3000, 1200, 0.005, 0.7, 0.22); noise(3.2, 'lowpass', 900, 90, 0.08, 1, 3); noise(2, 'lowpass', 300, 60, 0.3, 0.8, 1.6, 0.5); }
  else if (kind === 'boom') { osc('sine', 120, 32, 0.01, 1, 1.4); noise(1.4, 'lowpass', 1500, 80, 0.005, 0.9, 1.3); }
  else if (kind === 'gong') { for (const [f, p] of [[110, 0.6], [164, 0.35], [237, 0.25], [312, 0.15], [445, 0.08]]) osc('sine', f, f * 0.99, 0.01, p, 4.5); }
  else if (kind === 'alarm') { for (let i = 0; i < 6; i++) osc('square', i % 2 ? 660 : 880, i % 2 ? 660 : 880, 0.01, 0.18, 0.3, i * 0.35); }
  else if (kind === 'whoosh') noise(1.1, 'bandpass', 300, 3000, 0.4, 0.8, 0.7);
  else if (kind === 'heart') for (let i = 0; i < 3; i++) { osc('sine', 70, 45, 0.01, 1, 0.18, i * 0.85); osc('sine', 60, 40, 0.01, 0.7, 0.2, i * 0.85 + 0.22); }
}
const audios = new Set();
function playSfx(st) {
  if (!OPT.sound) return;
  const vol = clamp((st.vol ?? 0.8) * Math.min(1, OPT.vol * 1.6), 0, 1);
  try {
    if (st.url) {
      const a = new Audio(st.url);
      a.volume = vol; audios.add(a);
      a.onended = () => audios.delete(a);
      a.play().catch(() => audios.delete(a));
    } else synth(st.snd, vol);
  } catch { /* sem áudio: a sequência continua */ }
}
function overlay(cls, ms, style = '') {
  const el = document.createElement('div');
  el.className = 'dfx ' + cls;
  el.style.cssText = style + `;--ms:${ms}ms`;
  host().append(el);
  setTimeout(() => el.remove(), ms + 50);
}
function shake(st) {
  const els = [$('#stage'), $('#overlay')].filter(Boolean);
  const px = Math.round(3 + 12 * (st.i ?? 0.6));
  for (const el of els) {
    el.animate(Array.from({ length: 9 }, (_, i) => ({ transform: i === 8 ? 'none' : `translate(${(Math.random() - 0.5) * 2 * px}px, ${(Math.random() - 0.5) * 2 * px}px)` })), { duration: st.ms || 700, easing: 'ease-out' });
  }
}
/** Toca um passo de apresentação aqui. Uma falha nunca derruba o resto. */
export function playStep(st) {
  try {
    switch (st.k) {
      case 'title': sceneCard(st.text, st.sub || '', st.ms || 3000); break;
      case 'sfx': playSfx(st); break;
      case 'flash': if (fxOn()) overlay('flash', st.ms || 600, `background:${/^#[0-9a-f]{6}$/i.test(st.color) ? st.color : '#fff'}`); break;
      case 'shake': if (fxOn()) shake(st); break;
      case 'black': if (fxOn()) overlay('black', st.ms || 2000); break;
      case 'show': emit('show', { title: st.title, img: st.img, text: st.text, by: 'Mestre' }); break;
    }
  } catch (e) { console.error('Diretor:', e); }
}

// ---------------------------------------------------------------- agenda
const timers = new Map(); // execução → [timeouts]
const played = new Set();
function cancelAll() {
  for (const l of timers.values()) l.forEach(clearTimeout);
  timers.clear();
  for (const a of audios) { try { a.pause(); } catch { /* */ } }
  audios.clear();
  if (layer) layer.textContent = '';
}
function schedule(m) {
  const key = `${m.run}:${m.i}`;
  if (played.has(key)) return; // nunca toca duas vezes
  played.add(key);
  if (played.size > 500) played.clear();
  const delay = m.at - (Date.now() + skew);
  if (delay < -1500) return; // chegou atrasado demais (reconexão): pula
  const t = setTimeout(() => playStep(m.step), Math.max(0, delay));
  (timers.get(m.run) || timers.set(m.run, []).get(m.run)).push(t);
}

// ======================================================= painel do Mestre
let panel = null, open = false, mode = 'list', ed = null;
const D = () => S.world?.director || {};
const seqs = () => Object.values(D().seqs || {}).sort((a, b) => a.name.localeCompare(b.name));

/** Botões do Diretor na barra de cima (o ⏹ só aparece com uma sequência rodando). */
export function dirBar() {
  if (!isGM()) return '';
  const run = D().run;
  return `<button id="tb-dir" class="${open ? 'on' : ''}" title="Modo Diretor: sequências cinematográficas">🎬</button>${run ? `<button id="tb-dstop" class="danger" title="Parar a sequência &quot;${esc(run.name || '')}&quot;">⏹</button>` : ''}`;
}
export function toggleDirector() { open = !open; draw(); $('#tb-dir')?.classList.toggle('on', open); }

function sel(f, opts, cur) {
  return `<select data-f="${f}">${opts.map(([v, n]) => `<option value="${esc(String(v))}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
}
const secs = (f, v, title = 'Duração (s)') => `<input type="number" data-f="${f}" data-sec="1" min="0.2" max="15" step="0.1" value="${(v || 0) / 1000}" title="${title}" class="dsec">`;
const range = (f, v, title) => `<input type="range" data-f="${f}" min="0" max="1" step="0.05" value="${v ?? 1}" title="${title}">`;
function params(st) {
  const music = S.world.music?.list || [];
  switch (st.k) {
    case 'title': return `<input data-f="text" value="${esc(st.text || '')}" placeholder="Título" maxlength="80"><input data-f="sub" value="${esc(st.sub || '')}" placeholder="SUBTÍTULO" maxlength="40" class="dsub">${secs('ms', st.ms)}`;
    case 'sfx': return `${sel('snd', [...SNDS, ...(st.url ? [['', '📁 ' + (st.name || 'arquivo')]] : [])], st.url ? '' : st.snd)}<button data-d="upl" title="Usar um arquivo de som (MP3, OGG…)">📁</button>${range('vol', st.vol ?? 0.8, 'Volume')}`;
    case 'music': return `${sel('op', [['play', 'Tocar'], ['vol', 'Volume'], ['stop', 'Parar']], st.op)}${st.op === 'play' ? sel('track', [['', '(a faixa atual)'], ...music.map((x) => [x.id, x.name])], st.track) : ''}${st.op !== 'stop' ? range('vol', st.vol ?? 1, 'Volume da mesa') : ''}`;
    case 'weather': return `${sel('wk', WEATHER.map(([k, i, n]) => [k, `${i} ${n}`]), st.wk)}${st.wk ? range('i', st.i ?? 0.6, 'Intensidade') : ''}`;
    case 'dark': return sel('v', DARK.some(([v]) => v === st.v) ? DARK : [...DARK, [st.v, `${Math.round(st.v * 100)}%`]], st.v);
    case 'flash': return `<input type="color" data-f="color" value="${esc(st.color || '#ffffff')}">${secs('ms', st.ms)}`;
    case 'shake': return `${range('i', st.i ?? 0.6, 'Força')}${secs('ms', st.ms)}`;
    case 'black': return secs('ms', st.ms);
    case 'show': return `<input data-f="title" value="${esc(st.title || '')}" placeholder="Título" maxlength="120"><button data-d="img" title="Imagem">${st.img ? '🖼 ✓' : '🖼'}</button><input data-f="text" value="${esc(st.text || '')}" placeholder="Texto" maxlength="2000" class="dsub">`;
    case 'scene': return sel('id', [['', '— escolha —'], ...Object.values(S.world.scenes).map((s) => [s.id, s.name])], st.id);
    case 'pause': return sel('on', [['1', 'Pausar'], ['0', 'Continuar']], st.on ? '1' : '0');
    default: return '';
  }
}
function stepRow(st, i) {
  const [, ic, n] = kindOf(st.k);
  return `<div class="dstep ${SHOW.includes(st.k) ? 'show' : 'state'}" data-i="${i}">
    <input type="number" class="dt" data-f="at" data-sec="1" min="0" max="300" step="0.1" value="${(st.at || 0) / 1000}" title="Começa em (segundos)">
    <span class="dk" title="${SHOW.includes(st.k) ? 'Apresentação: cada um vê/ouve conforme as próprias preferências' : 'Muda a mesa: fica gravado'}">${ic} ${n}</span>
    <div class="dpar">${params(st)}</div>
    <span class="dmv"><button data-d="up" title="Antes">↑</button><button data-d="down" title="Depois">↓</button><button class="x" data-d="rm" title="Tirar">✕</button></span></div>`;
}
function draw() {
  if (!panel) return;
  panel.classList.toggle('hidden', !open || !isGM());
  if (!open || !isGM()) return;
  const run = D().run;
  const runBar = run ? `<div class="drun"><b>▶ ${esc(run.name || '')}</b><i class="dprog"><i></i></i><button data-d="stop" class="danger" title="Interrompe para todos">⏹ PARAR</button></div>` : '';
  if (mode === 'edit' && ed) {
    panel.innerHTML = `<div class="mhead"><h3>🎬 SEQUÊNCIA</h3><button class="x" data-d="close" title="Fechar">✕</button></div>${runBar}
      <label class="fld"><span>NOME</span><input data-name="1" value="${esc(ed.name)}" maxlength="60"></label>
      <div class="dsteps">${ed.steps.map(stepRow).join('') || '<p class="empty">— adicione passos —</p>'}</div>
      <div class="row wrap dadd">${sel('addk', KINDS.map(([k, i, n]) => [k, `${i} ${n}`]), 'title').replace('data-f="addk"', 'data-addk="1"')}<button data-d="add">+ Passo</button><small>${ed.steps.length}/40 · ${(seqLen(ed) / 1000).toFixed(1)} s</small></div>
      <div class="row wrap"><button data-d="back">‹ Voltar</button><button data-d="test" title="Toca só aqui; música, clima e cena só aparecem como aviso">👁 Testar só para mim</button><button data-d="save">💾 Salvar</button><button data-d="saverun" class="primary">▶ Salvar e executar</button></div>
      <p class="hint">O tempo de cada passo é em segundos desde o início. <b>Música, clima, escuridão, cena e pausa</b> mudam a mesa (o servidor aplica e grava; escuridão liga a visão dinâmica da cena ativa). <b>Título, som, clarão, tremor, tela preta e mostrar</b> só aparecem — cada jogador pode desligar clarões e tremores na tela de atalhos (?).</p>`;
  } else {
    const list = seqs();
    panel.innerHTML = `<div class="mhead"><h3>🎬 MODO DIRETOR</h3><button class="x" data-d="close" title="Fechar">✕</button></div>${runBar}
      <div class="dlist">${list.map((q) => `<div class="drow" data-id="${esc(q.id)}"><span><b>${esc(q.name)}</b><small>${q.steps.length} passos · ${(seqLen(q) / 1000).toFixed(1)} s</small></span>
        <button data-d="run" class="primary" title="Executar para todos">▶</button><button data-d="edit" title="Editar">✎</button><button data-d="dup" title="Duplicar">⧉</button><button class="x" data-d="del" title="Apagar">✕</button></div>`).join('') || '<p class="empty">— nenhuma sequência —</p>'}</div>
      <div class="row wrap"><button data-d="new">+ Nova sequência</button></div>
      <h4>MODELOS</h4><div class="row wrap"><button data-d="tpl" data-tpl="boss">👑 Entrada do chefe</button><button data-d="tpl" data-tpl="thunder">⚡ Trovão</button><button data-d="tpl" data-tpl="cut">🎞 Corte de cena</button></div>
      <p class="hint">Monte a sequência uma vez e dispare na hora certa: todos veem no mesmo instante. ⏹ na barra de cima interrompe a qualquer momento.</p>`;
  }
  tickProg();
}
function tickProg() {
  const b = panel?.querySelector('.dprog > i'), run = D().run;
  if (b && run) b.style.width = `${clamp(((Date.now() + skew) - run.start) / Math.max(1, run.end - run.start), 0, 1) * 100}%`;
}
const curSeq = (el) => D().seqs?.[el.closest('.drow')?.dataset.id];
const clone = (q) => JSON.parse(JSON.stringify(q));
function edit(q) { ed = { id: q.id || rid(), name: q.name || 'Sequência', steps: clone(q.steps || []) }; mode = 'edit'; draw(); }
function sortSteps() { ed.steps.sort((a, b) => (a.at || 0) - (b.at || 0)); }
function testLocal(q) {
  toast(`👁 Testando "${q.name}" só para você`);
  for (const st of q.steps) {
    setTimeout(() => {
      if (SHOW.includes(st.k)) playStep(st);
      else toast(`(teste) ${kindOf(st.k)[1]} ${kindOf(st.k)[2]}${st.k === 'weather' ? ': ' + (WEATHER.find((w) => w[0] === st.wk)?.[2] || '') : st.k === 'dark' ? ': ' + (DARK.find(([v]) => v === st.v)?.[1] || st.v) : st.k === 'music' ? ': ' + ({ play: 'tocar', vol: 'volume', stop: 'parar' }[st.op]) : ''}`);
    }, st.at || 0);
  }
}
function save(thenRun) {
  if (!ed.steps.length) return toast('Adicione pelo menos um passo', 'err');
  sortSteps();
  send('director.save', { seq: ed });
  if (thenRun) send('director.run', { id: ed.id });
}

function buildPanel() {
  panel = document.createElement('div');
  panel.id = 'dirpanel'; panel.className = 'panel hidden';
  document.body.append(panel);
  panel.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset.d, row = b.closest('.dstep'), i = row ? +row.dataset.i : -1;
    if (d === 'close') toggleDirector();
    else if (d === 'stop') send('director.stop');
    else if (d === 'run') { const q = curSeq(b); if (q) send('director.run', { id: q.id }); }
    else if (d === 'edit') { const q = curSeq(b); if (q) edit(q); }
    else if (d === 'dup') { const q = curSeq(b); if (q) send('director.save', { seq: { ...clone(q), id: rid(), name: (q.name + ' (cópia)').slice(0, 60) } }); }
    else if (d === 'del') { const q = curSeq(b); if (q && confirm(`Apagar a sequência "${q.name}"?`)) send('director.delete', { id: q.id }); }
    else if (d === 'new') edit({ name: 'Nova sequência', steps: [] });
    else if (d === 'tpl') { const q = TEMPLATES[b.dataset.tpl](); if (b.dataset.tpl === 'cut') q.steps[1].id = Object.keys(S.world.scenes).find((id) => id !== S.world.activeScene) || ''; edit(q); }
    else if (d === 'back') { mode = 'list'; ed = null; draw(); }
    else if (d === 'add') {
      if (ed.steps.length >= 40) return toast('No máximo 40 passos', 'err');
      const k = panel.querySelector('[data-addk]').value;
      const last = ed.steps.length ? Math.max(...ed.steps.map((s) => s.at || 0)) + 1000 : 0;
      ed.steps.push({ at: Math.min(300000, last), k, ...clone(DEF[k]), ...(k === 'scene' ? { id: Object.keys(S.world.scenes).find((id) => id !== S.world.activeScene) || '' } : {}) });
      draw();
      panel.querySelector('.dsteps')?.lastElementChild?.scrollIntoView({ block: 'nearest' });
    } else if (d === 'rm') { ed.steps.splice(i, 1); draw(); }
    else if (d === 'up' || d === 'down') {
      const j = d === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= ed.steps.length) return;
      const [a, c] = [ed.steps[i], ed.steps[j]];
      [a.at, c.at] = [c.at, a.at];
      [ed.steps[i], ed.steps[j]] = [c, a];
      sortSteps(); draw();
    } else if (d === 'upl') {
      const f = await pickFile('audio/*,.mp3,.ogg,.wav,.m4a,.flac');
      if (!f) return;
      toast(`Enviando ${f.name}…`);
      const url = await uploadAudio(f);
      if (url) { Object.assign(ed.steps[i], { url, snd: '', name: f.name.replace(/\.[^.]+$/, '').slice(0, 60) }); draw(); }
    } else if (d === 'img') {
      const url = await uploadImage(await pickFile('image/png,image/jpeg,image/webp,image/gif'));
      if (url) { ed.steps[i].img = url; draw(); }
    } else if (d === 'test') testLocal(ed);
    else if (d === 'save') save(false);
    else if (d === 'saverun') save(true);
  };
  const setField = (e, redraw) => {
    const t = e.target;
    if (t.dataset.name) { ed.name = t.value; return; }
    const row = t.closest('.dstep'), f = t.dataset.f;
    if (!row || !f || !ed) return;
    const st = ed.steps[+row.dataset.i];
    let v = t.value;
    if (t.dataset.sec) v = Math.round(clamp(+v || 0, 0, 300) * 1000);
    else if (t.type === 'range' || f === 'v') v = +v;
    else if (f === 'on') v = v === '1';
    if (f === 'snd' && v) { st.url = ''; st.name = ''; }
    if (f === 'snd' && !v) return;
    st[f] = v;
    if (redraw) { if (f === 'at') sortSteps(); draw(); }
  };
  panel.oninput = (e) => setField(e, false);
  panel.onchange = (e) => setField(e, e.target.tagName === 'SELECT' || e.target.dataset.f === 'at');
}

export function initDirector() {
  buildPanel();
  on('skew', (v) => { skew = v; });
  on('dstep', schedule);
  on('director', (m) => {
    if ('run' in m && !m.run) cancelAll();
    if (m.stopped && isGM()) toast('⏹ Sequência interrompida');
    if (m.saved && ed && m.saved === ed.id) toast('💾 Sequência salva');
    if (mode === 'edit' && ed && !D().seqs?.[ed.id] && m.seqs && !m.saved) { mode = 'list'; ed = null; }
    draw();
  });
  on('reset', () => { cancelAll(); draw(); });
  setInterval(() => { if (open && D().run) tickProg(); }, 250);
}

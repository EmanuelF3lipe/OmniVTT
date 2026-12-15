// Interface: login, barra de ferramentas, editor de mapa, HUD do token e painel lateral.
import { isSkyBg, placeStars, routes, asterism, drawSky, hashStr } from './sky.js';
import { portalStart, portalReveal, portalCancel } from './portal.js';
import { S, on, emit, send, connect, isGM, viewScene, viewSceneId, canControl, canViewActor } from './net.js';
import { cask } from './cpr-ui.js';
import { $, $$, esc, toast, randomId, pickFile, clamp } from './util.js';
import { V, TERRAINS, DECOS, setTool, rotateCamera, centerCamera, fitCamera, zoomBy, zoomTo, focusMine, redraw, undoEdit, focusToken } from './iso.js';
import { defaults, openSheet, applyDamage, quickAct } from './sheets.js';
import { MODULES, modOn } from './modules.js';
import { removeToken, setTarget, tokenArt, unitInfo } from './iso.js';
import { uploadImage } from './util.js';
import { initTable2, VERSION } from './table2.js';
import { initExtras, openComm } from './extras.js';
import { openNpcBuilder } from './npcbuilder.js';
import { OPT, saveOpt, sfx } from './fx.js';
import { importSceneFile, openCartografo, CARTO_KEY } from './cartografo.js';
import { cartoOrigin } from './omniscene.js';
import { applyOpt } from './iso.js';

import { importCompcon } from './compendium.js';
import { isSO, isSOActor, soDefaults, soHudHTML, soHudClick, soMsgExtra, soChatClick, soCombatHTML, soCombatClick, soCombatChange, initShadowOps } from './shadowops.js';
import { lancerHudHTML, lancerHudClick, initLancer } from './lancer-hud.js';
import { isCPR, isCPRActor, cprDefaults, cprHudHTML, cprHudClick, cprHudKey, cprMsgExtra, cprChatClick, cprCombatHTML, cprCombatClick, cprCombatChange, initCPR } from './cpr.js';
import { netMsgExtra } from './cpr-net.js';
import { isDND, isDNDActor, dndDefaults, dndHudHTML, dndHudClick, dndHudKey, dndMsgExtra, dndChatClick, dndCombatHTML, dndCombatClick, dndCombatChange, dndTurnBarHTML, dndTurnBarClick, initDND } from './dnd.js';
import { isDA, isDAActor, daDefaults, daHudHTML, daHudClick, daHudKey, daWrap, daChatClick, daCombatHTML, daCombatClick, daCombatChange, daTurnBarHTML, daTurnBarClick, initDA } from './da.js';

const LS = (k, v) => (v === undefined ? localStorage.getItem('lvtt.' + k) : localStorage.setItem('lvtt.' + k, v));

// ------------------------------------------------------------- módulos
const isHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
function modulesHTML(state, sys = S.world?.system || 'lancer') {
  const on = (m) => (typeof state?.[m.id] === 'boolean' ? state[m.id] : m.def);
  return `<h4>MÓDULOS</h4>${MODULES.filter((m) => !m.sys || m.sys === sys).map((m) => `<label class="mod ${on(m) ? 'on' : ''}" title="${esc(m.desc)}"><input type="checkbox" data-mod="${m.id}" ${on(m) ? 'checked' : ''} ${isHost() ? '' : 'disabled'}><span><b>${esc(m.name)}</b><small>${esc(m.desc)}</small></span></label>`).join('')}
    ${isHost() ? '' : '<p class="hint">Só o computador anfitrião liga ou desliga módulos.</p>'}${['dnd', 'cyberpunk', 'lancer', 'dragonage'].includes(sys) ? jb2aBoxHTML(sys) : ''}`;
}
// ---------------------------------------------- pacotes de animações e sons (D&D)
// Ficam em data/fx/jb2a e data/sfx/psfx, fora do programa: o anfitrião baixa uma vez e o servidor entrega aos jogadores.
const PACKS = [
  { id: 'jb2a', n: 'ANIMAÇÕES JB2A', what: 'animações', size: '~1,6 GB, 2.129 vídeos', total: 2129, credit: 'JB2A — Jules&amp;Ben’s Animated Assets, pacote gratuito (CC BY-NC-SA 4.0). Fica em data/fx/jb2a, fora do programa.' },
  { id: 'lwfx', sys: 'lancer', n: 'LANCER WEAPON FX', what: 'arquivos', size: '~20 MB, 193 arquivos', total: 193, credit: 'Módulo Lancer Weapon FX do Foundry, de Z3nner e colaboradores (github.com/Z3nner/lancer-weapon-fx): macros por arma, sons e sprites. O repositório não publica licença, por isso não vem no programa: uso pessoal, não redistribua. Usa as animações do pacote JB2A. Fica em data/fx/lwfx.' },
  { id: 'psfx', n: 'SONS PSFX', what: 'sons', size: '~27 MB, 451 sons', total: 451, credit: 'PSFX — Peri’s Sound Effects, de Peri Eskell (uso não comercial; a licença proíbe redistribuir o pacote, por isso ele não vem no programa). Fica em data/sfx/psfx.' },
];
function jb2aBoxHTML(sys) { setTimeout(refreshJb2a, 0); return `<div class="jb2abox" data-sys="${esc(sys || '')}"><p class="hint">Verificando os pacotes de animações e sons…</p></div>`; }
let jb2aTimer = null;
async function refreshJb2a() {
  if (!$$('.jb2abox').length) return;
  const st = {};
  for (const p of PACKS) { try { st[p.id] = await (await fetch(`/api/pack/${p.id}`)).json(); } catch { return; } }
  const box = (p) => {
    const x = st[p.id], total = x.total || p.total, have = x.installed || 0;
    const pct = Math.min(100, Math.round(((x.running ? x.done + x.failed : have) / (x.running ? x.total || total : total)) * 100));
    return `<div class="jb2a"><b>${p.n}</b>
      <small>${x.running ? `Baixando: ${x.done + x.failed} de ${x.total || '…'}${x.failed ? ` (${x.failed} falharam)` : ''}` : have ? `${have} ${p.what} ${p.id === 'jb2a' ? 'instaladas' : 'instalados'}` : `Pacote ainda não baixado (${p.size}).`}</small>
      ${x.running || (have && have < total) ? `<div class="jbar"><i style="width:${pct}%"></i></div>` : ''}
      ${x.msg && !x.running ? `<small>${esc(x.msg)}</small>` : ''}
      ${isHost() ? (x.running ? '' : `<button data-pack="${p.id}" class="${have ? '' : 'primary'}">${have ? 'Verificar / completar o pacote' : `Baixar ${p.id === 'jb2a' ? 'as' : 'os'} ${p.what} (${p.size.split(', ')[0]})`}</button>`) : '<small>Só o computador anfitrião baixa o pacote.</small>'}
      <small class="dim">${p.credit}</small></div>`;
  };
  for (const el of $$('.jb2abox')) el.innerHTML = PACKS.filter((p) => !el.dataset.sys || !p.sys || p.sys === el.dataset.sys).map(box).join('');
  clearTimeout(jb2aTimer);
  if (PACKS.some((p) => st[p.id].running)) jb2aTimer = setTimeout(refreshJb2a, 1500);
  else { import('./dnd-fx.js').then((f) => f.loadJb2a(true)); import('./lwfx.js').then((f) => f.loadLwfx(true)); }
}
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-pack]');
  if (!btn) return;
  btn.disabled = true;
  const r = await fetch(`/api/pack/${btn.dataset.pack}`, { method: 'POST' });
  if (!r.ok) toast(await r.text(), 'err');
  setTimeout(refreshJb2a, 300);
});
async function toggleModule(e) {
  const id = e.target.dataset?.mod;
  if (!id) return false;
  const r = await fetch('/api/modules', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [id]: e.target.checked }) });
  if (!r.ok) toast(await r.text(), 'err');
  return true;
}
function applyModules() {
  const b = document.body.classList;
  b.toggle('theme-cosmic', modOn('theme-cosmic'));
  b.toggle('no-clocks', !modOn('clocks'));
  b.toggle('no-comm', !modOn('communicator'));
}

// --------------------------------------------------------------- login
// A tela inicial (Mundos, Sistemas, Configurações) fica em initHome; aqui só o que vale depois de conectar.
function initLogin() {
  on('joinError', (m) => { portalCancel(); const e = $('#loginerr'); if (e) e.textContent = m; });
  on('reset', portalReveal); // a travessia se abre já dentro da mesa
  on('reset', () => {
    $('#home').classList.add('hidden');
    document.body.classList.toggle('gm', isGM());
  });
  on('conn', () => $('#conn').classList.toggle('off', !S.connected));
  on('modules', applyModules);
  on('reset', applyModules);
  // sussurro do Mestre: aparece só para quem recebeu
  on('whisper', (m) => {
    const w = $('#whisper');
    w.textContent = m.text;
    w.classList.remove('show'); void w.offsetWidth; w.classList.add('show');
    setTimeout(() => w.classList.remove('show'), 5200 + m.text.length * 60);
  });
}

// ------------------------------------------------------------ nova cena
function openSceneDialog() {
  const m = $('#modal');
  let file = null, dims = null, view = isSO() || isCPR() || isDA() ? '2d' : 'iso';
  m.innerHTML = `<div class="dlg scdlg"><h3>NOVA CENA</h3>
    <label class="fld"><span>NOME</span><input type="text" id="scname" style="font-family:var(--ui)" placeholder="Nova cena"></label>
    <h4>VISÃO</h4>
    <div class="row"><button data-view="iso" class="${view === 'iso' ? 'on' : ''}">◆ Isométrica</button><button data-view="2d" class="${view === '2d' ? 'on' : ''}">▦ 2D (vista de cima)</button></div>
    ${isSO() ? '<p class="hint">Shadow Ops: cada quadrado vale 1,5 m (mover 6 m = 4 quadrados; correr 12 m = 8).</p>' : ''}${isCPR() ? '<p class="hint">Cyberpunk RED: cada quadrado vale 2 m; a Ação de Movimento anda MOVE quadrados.</p>' : ''}${isDA() ? '<p class="hint">Dragon Age: cada quadrado vale 2 metros (Velocidade 10 = 5 quadrados).</p>' : ''}
    <h4>TAMANHO DA GRADE (em células)</h4>
    <div class="row"><label class="fld"><span>LARGURA</span><input type="number" id="scw" min="4" max="100" value="24"></label><label class="fld"><span>ALTURA</span><input type="number" id="sch" min="4" max="100" value="24"></label></div>
    <h4>MAPA (opcional)</h4>
    <div class="row"><button data-pick="img">Escolher imagem…</button><span id="scfile" class="hint grow">nenhuma imagem</span></div>
    <div class="row"><label class="fld"><span>QUADRADO NA IMAGEM (px)</span><input type="number" id="sccell" min="0" value="0"></label><label class="fld"><span>DESLOC. X (px)</span><input type="number" id="scx" value="0"></label><label class="fld"><span>DESLOC. Y (px)</span><input type="number" id="scy" value="0"></label></div>
    <p class="hint">A imagem vira o chão da cena. Se ela já tem grade, informe o tamanho de um quadrado em pixels (e o deslocamento até o canto da grade): a largura e a altura em células são calculadas sozinhas. Com 0, a imagem é esticada na largura escolhida. Máximo: 100 × 100 células.</p>
    <div class="row end"><button data-pick="json" class="ghost">Importar cena (.json)</button><span class="grow"></span><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-ok="1">Criar cena</button></div></div>`;
  m.classList.add('show');
  const close = () => { m.classList.remove('show'); m.onclick = m.oninput = m.onkeydown = null; };
  const recalc = () => {
    const cell = +$('#sccell', m).value || 0;
    if (!dims || cell <= 0) return;
    $('#scw', m).value = clamp(Math.round((dims.w - (+$('#scx', m).value || 0)) / cell), 4, 100);
    $('#sch', m).value = clamp(Math.round((dims.h - (+$('#scy', m).value || 0)) / cell), 4, 100);
  };
  m.oninput = (e) => { if (['sccell', 'scx', 'scy'].includes(e.target.id)) recalc(); };
  m.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  m.onclick = async (e) => {
    const b = e.target.closest('button');
    if (e.target === m || b?.dataset.x) return close();
    if (!b) return;
    const d = b.dataset;
    if (d.view) { view = d.view; for (const x of $$('[data-view]', m)) x.classList.toggle('on', x === b); return; }
    if (d.pick === 'img') {
      const fl = await pickFile('image/png,image/jpeg,image/webp');
      if (!fl) return;
      file = fl;
      const im = new Image();
      im.onload = () => { dims = { w: im.naturalWidth, h: im.naturalHeight }; $('#scfile', m).textContent = `${fl.name} — ${dims.w}×${dims.h} px`; URL.revokeObjectURL(im.src); recalc(); };
      im.src = URL.createObjectURL(fl);
      if (!$('#scname', m).value) $('#scname', m).value = fl.name.replace(/\.[^.]+$/, '');
      return;
    }
    if (d.pick === 'json') {
      const fl = await pickFile('.json,.omniscene,application/json');
      if (fl && (await importSceneFile(fl))) close();
      return;
    }
    if (d.ok) {
      b.disabled = true;
      let img = null;
      if (file) {
        b.textContent = 'Enviando imagem…';
        const url = await uploadImage(file);
        if (!url) { b.disabled = false; b.textContent = 'Criar cena'; return; }
        img = { url, cell: +$('#sccell', m).value || 0, x: +$('#scx', m).value || 0, y: +$('#scy', m).value || 0 };
      }
      send('scene.create', { name: $('#scname', m).value, w: +$('#scw', m).value, h: +$('#sch', m).value, view, img });
      if (img) emit('mapcfg:pending', img.url); // a cena nova abre o Configurar mapa já pronto para calibrar
      close();
    }
  };
  $('#scname', m).focus();
}

// --------------------------------------------------------- ferramentas
function initTools() {
  const el = $('#tools');
  const draw = () => {
    const t = (k, ico, tip, gm) => (gm && !isGM() ? '' : `<button data-tool="${k}" class="${V.tool === k ? 'on' : ''}" title="${tip}">${ico}</button>`);
    el.innerHTML = `${t('select', '➤', 'Selecionar / mover (V)')}${t('ruler', '📏', 'Régua (R)')}${t('ping', '◎', 'Sinalizar no mapa (P)')}${t('template', '◈', 'Área de efeito: círculo, cone, linha, cubo (A)')}${t('draw', '✎', 'Desenho: traço livre, reta, seta, formas e texto (D)')}${t('fog', '☁', 'Névoa de guerra (N)', true)}${t('wall', '🧱', 'Paredes, portas e janelas (W)', true)}${t('trig', '⚠', 'Gatilhos e armadilhas (K)', true)}${t('light', '💡', 'Luz e ambiente: luz dos tokens, visão dinâmica, escuridão e clima (L)')}${t('edit', '⛏', 'Editor de mapa (M)', true)}
      <hr><button data-cmd="rl" title="Girar câmera (Q)">⟲</button><button data-cmd="rr" title="Girar câmera (E)">⟳</button>
      <button data-cmd="center" title="Centralizar (C)">⌖</button><button data-cmd="grid" title="Grade (G)" class="${V.grid ? 'on' : ''}">▦</button>`;
    $('#editor').classList.toggle('hidden', V.tool !== 'edit');
    $('#tplpanel').classList.toggle('hidden', V.tool !== 'template');
    $('#scenename').textContent = viewScene()?.name || '';
    $('#sceneflag').textContent = isGM() && viewSceneId() !== S.world?.activeScene ? 'PRÉVIA — jogadores estão em outra cena' : '';
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tool) setTool(b.dataset.tool);
    else if (b.dataset.cmd === 'rl') rotateCamera(-1);
    else if (b.dataset.cmd === 'rr') rotateCamera(1);
    else if (b.dataset.cmd === 'center') centerCamera();
    else if (b.dataset.cmd === 'grid') { V.grid = !V.grid; redraw(); draw(); }
  };
  for (const ev of ['tool', 'reset', 'scenes']) on(ev, draw);
}

// -------------------------------------------------------------- editor
function initEditor() {
  const el = $('#editor');
  const MODES = [['raise', '▲ Elevar'], ['lower', '▼ Rebaixar'], ['level', '═ Nivelar'], ['paint', '▧ Terreno'], ['deco', '♣ Objeto'], ['erase', '✕ Apagar obj.']];
  const draw = () => {
    const b = V.brush, sc = viewScene();
    if (!sc) return;
    el.innerHTML = `<h3>EDITOR DE MAPA</h3>
      <div class="row"><button data-cmd="mapcfg" class="primary" title="Imagem do mapa, tamanho do quadrado, deslocamento da grade e tamanho da cena — com calibração">🗺 Configurar mapa (imagem e grade)</button></div>
      <div class="modes">${MODES.map(([k, n]) => `<button data-mode="${k}" class="${b.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="row"><label class="fld"><span>PINCEL</span><select data-b="size">${[1, 2, 3, 4, 5].map((n) => `<option ${b.size === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="fld"><span>ALTURA (nivelar)</span><input type="number" data-b="level" min="0" max="20" value="${b.level}"></label></div>
      <h4>TERRENO</h4><div class="pal">${TERRAINS.map((t, i) => `<button data-terrain="${i}" class="${b.terrain === i ? 'on' : ''}" title="${t.n}" style="background:${t.c}"></button>`).join('')}</div>
      <p class="hint">${TERRAINS[b.terrain].n}</p>
      <h4>OBJETOS</h4><div class="decos">${DECOS.slice(1).map((n, i) => `<button data-deco="${i + 1}" class="${b.deco === i + 1 ? 'on' : ''}">${n}</button>`).join('')}</div>
      <h4>VISÃO DA CENA</h4>
      <div class="row"><button data-view="iso" class="${sc.view === '2d' ? '' : 'on'}">◆ Isométrica</button><button data-view="2d" class="${sc.view === '2d' ? 'on' : ''}">▦ 2D</button></div>
      <h4>CENA</h4>
      <div class="row"><label class="fld"><span>LARG.</span><input type="number" id="edw" min="4" max="100" value="${sc.w}"></label>
        <label class="fld"><span>ALT.</span><input type="number" id="edh" min="4" max="100" value="${sc.h}"></label><button data-cmd="resize">Redimensionar</button></div>
      <div class="row"><label class="fld"><span>FUNDO</span><input type="color" id="edbg" value="${/^#[0-9a-f]{6}$/i.test(sc.bg) && !isSkyBg(sc.bg) ? sc.bg : '#101826'}"></label><label class="chk" title="Céu estrelado em volta do mapa"><input type="checkbox" id="edsky" ${isSkyBg(sc.bg) ? 'checked' : ''}><span>Céu</span></label><button data-cmd="undo">↶ Desfazer (Ctrl+Z)</button></div>
      <p class="hint">Clique e arraste para pintar. Shift + Elevar rebaixa. Cada nível de altura = 1 espaço.</p>`;
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.mode) V.brush.mode = d.mode;
    else if (d.terrain) { V.brush.terrain = +d.terrain; V.brush.mode = 'paint'; }
    else if (d.deco) { V.brush.deco = +d.deco; V.brush.mode = 'deco'; }
    else if (d.cmd === 'undo') return undoEdit();
    else if (d.view) return send('scene.update', { id: viewSceneId(), patch: { view: d.view } });
    else if (d.cmd === 'resize') return send('scene.resize', { id: viewSceneId(), w: +$('#edw').value, h: +$('#edh').value });
    else if (d.cmd === 'mapcfg') return emit('mapcfg', { scene: viewSceneId() });
    draw();
  };
  el.onchange = (e) => {
    const t = e.target;
    if (t.dataset.b) V.brush[t.dataset.b] = clamp(+t.value || 0, 0, 20);
    else if (t.id === 'edbg') send('scene.update', { id: viewSceneId(), patch: { bg: t.value } });
    else if (t.id === 'edsky') send('scene.update', { id: viewSceneId(), patch: { bg: t.checked ? '' : (v => (isSkyBg(v) ? '#1b2236' : v))($('#edbg')?.value || '') } }); // sem céu: uma cor que não conte como céu
    if (t.dataset.b === 'level') V.brush.mode = 'level';
    draw();
  };
  for (const ev of ['tool', 'reset', 'scenes', 'mapimg']) on(ev, draw);
}

// ------------------------------------------------------ áreas de efeito
function initTpl() {
  const el = $('#tplpanel');
  const SH = [['blast', 'Blast', 'Raio N ao redor de um ponto'], ['burst', 'Burst', 'Raio N ao redor de um token (clique nele)'], ['cone', 'Cone', 'Clique na origem e arraste na direção'], ['line', 'Line', 'Clique na origem e arraste na direção']];
  const GSH = [['circle', '◯ Círculo', 'Esfera, cilindro ou emanação: clique no centro (arraste para ajustar)'], ['cone', '◺ Cone', 'Cone de 53°: clique na origem e arraste para apontar'], ['ray', '━ Linha', 'Linha com largura: clique na origem e arraste para apontar'], ['rect', '▢ Cubo', 'Cubo/quadrado: clique num canto e arraste para o lado em que ele cresce']];
  const draw = () => {
    const ui = unitInfo();
    const geoFirst = S.world?.system && S.world.system !== 'lancer';
    if (geoFirst && !V.tpl.geo && !V.tpl.lancer) V.tpl.geo = 'circle';
    const sizes = ui.u === 'ft' ? [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 90, 100, 120, 150] : ui.u === 'm' ? [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30] : [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20];
    if (!V.tpl.len) V.tpl.len = ui.u === 'ft' ? 20 : ui.u === 'm' ? 4 : 3;
    if (!V.tpl.w) V.tpl.w = ui.u === 'ft' ? 5 : ui.u === 'm' ? ui.per : 1;
    const cur = V.tpl.geo ? GSH.find((x) => x[0] === V.tpl.geo) : SH.find((x) => x[0] === V.tpl.shape);
    el.innerHTML = `<h3>ÁREA DE EFEITO</h3>
      <div class="modes">${GSH.map(([k, n, tip]) => `<button data-geo="${k}" title="${tip}" class="${V.tpl.geo === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="row"><label class="fld"><span>${V.tpl.geo === 'circle' ? 'RAIO' : V.tpl.geo === 'rect' ? 'LADO' : 'COMPRIMENTO'} (${ui.u})</span><select data-len="1">${[...new Set([...sizes, V.tpl.len])].sort((x, y) => x - y).map((n) => `<option value="${n}" ${+V.tpl.len === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        ${V.tpl.geo === 'ray' ? `<label class="fld"><span>LARGURA (${ui.u})</span><select data-w="1">${[ui.per, ui.per * 2, ui.per * 3, ui.per * 4].map((n) => `<option value="${n}" ${+V.tpl.w === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}</div>
      <details ${V.tpl.geo ? '' : 'open'}><summary>Formas do LANCER (em quadrados)</summary><div class="modes">${SH.map(([k, n, tip]) => `<button data-shape="${k}" title="${tip}" class="${!V.tpl.geo && V.tpl.shape === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="row"><label class="fld"><span>TAMANHO</span><select data-n="1">${Array.from({ length: 20 }, (_, i) => `<option ${V.tpl.n === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label></div></details>
      <div class="row wrap"><button data-clear="mine">Limpar as minhas</button>${isGM() ? '<button data-clear="all" class="danger">Limpar todas</button>' : ''}</div>
      <p class="hint">${cur ? cur[2] + '. ' : ''}Os quadrados cujo centro fica dentro da área são atingidos. Shift: sem encaixar na grade. Ctrl + arrastar move uma área já colocada; Ctrl + roda do mouse gira. Clique direito apaga. Todos na mesa veem as áreas.</p>`;
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.geo) { V.tpl.geo = b.dataset.geo; V.tpl.lancer = false; V.tpl.label = ''; V.tpl.anchor = null; }
    else if (b.dataset.shape) { V.tpl.shape = b.dataset.shape; V.tpl.geo = null; V.tpl.lancer = true; }
    else if (b.dataset.clear) return send('template.delete', { scene: viewSceneId(), all: b.dataset.clear === 'all' });
    draw();
  };
  el.onchange = (e) => { if (e.target.dataset.n) V.tpl.n = +e.target.value || 1; if (e.target.dataset.len) { V.tpl.len = +e.target.value; draw(); } if (e.target.dataset.w) V.tpl.w = +e.target.value; };
  for (const ev of ['tool', 'reset']) on(ev, draw);
}

// ----------------------------------------------------------------- HUD
function initHud() {
  const el = $('#hud');
  const draw = () => {
    const sc = viewScene();
    const t = sc?.tokens[V.sel];
    if (!t) return el.classList.add('hidden');
    el.classList.remove('hidden');
    const a = S.world.actors[t.actor];
    if (isSO()) return void (el.innerHTML = soHudHTML(t, a));
    if (isCPR()) return void (el.innerHTML = cprHudHTML(t, a));
    if (isDND()) return void (el.innerHTML = dndHudHTML(t, a));
    if (isDA()) return void (el.innerHTML = daHudHTML(t, a));
    el.innerHTML = lancerHudHTML(t, a);
  };
  const upd = (patch) => send('token.update', { scene: viewSceneId(), id: V.sel, patch });
  el.onclick = (e) => {
    const b = e.target.closest('button');
    const t = viewScene()?.tokens[V.sel];
    if (!b || !t) return;
    const a = S.world.actors[t.actor];
    const d = b.dataset;
    if (isSO() && soHudClick(e, t, a)) return;
    if (isCPR() && cprHudClick(e, t, a)) return;
    if (isDND() && dndHudClick(e, t, a)) return;
    if (isDA() && daHudClick(e, t, a)) return;
    if (!isSO() && !isCPR() && !isDND() && !isDA() && lancerHudClick(e, t, a, draw)) return;
    if (d.adj) {
      const [, k] = d.adj.split('.');
      send('actor.set', { id: a.id, path: d.adj, value: clamp((+a.data[k].cur || 0) + +d.d, 0, 999) });
    } else if (d.cond) {
      const cs = new Set(t.conds || []);
      cs.has(d.cond) ? cs.delete(d.cond) : cs.add(d.cond);
      upd({ conds: [...cs] });
    } else if (d.actn) {
      const as = new Set(t.acts || []);
      if (d.actn === 'reset') as.clear();
      else if (as.has(d.actn)) as.delete(d.actn);
      else { as.add(d.actn); if (d.actn === 'fa') { as.add('q1'); as.add('q2'); } }
      upd({ acts: [...as] });
    } else if (d.watk !== undefined) quickAct(a, a.kind === 'pilot' ? 'pattack' : 'attack', +d.watk);
    else if (d.wdmg !== undefined) quickAct(a, a.kind === 'pilot' ? 'pdamage' : 'damage', +d.wdmg, e.shiftKey);
    else if (d.cmd === 'lockon') {
      const tt = viewScene().tokens[V.target];
      if (!tt) return;
      send('lockon', { scene: viewSceneId(), from: t.id, to: tt.id, on: true });
      send('chat', { actor: a.name, img: a.img || '', text: `usa LOCK ON em ${S.world.actors[tt.actor]?.name || tt.name}.` });
    } else if (d.cmd === 'target') { setTarget(V.target === t.id ? null : t.id); draw(); }
    else if (d.cmd === 'scan') {
      const x = a.data;
      const h = x.hase || {};
      send('chat', { actor: a.name, img: a.img || '', text: [
        `🔎 SCAN — ${a.name}${x.frame ? ` (${x.frame})` : ''}`,
        `HP ${x.hp?.cur}/${x.hp?.max} · Armor ${x.armor ?? 0} · Structure ${x.structure?.cur ?? '-'} · Stress ${x.stress?.cur ?? '-'} · Heat ${x.heat?.cur ?? '-'}/${x.heat?.max ?? '-'}`,
        `Evasion ${x.evasion} · E-Defense ${x.edef} · Speed ${x.speed} · Sensors ${x.sensors ?? '-'} · Save ${x.save ?? '-'} · Size ${x.size ?? '-'}`,
        `HULL ${h.hull ?? 0} · AGI ${h.agi ?? 0} · SYS ${h.sys ?? 0} · ENG ${h.eng ?? 0}`,
        x.weapons?.length ? 'Armas: ' + x.weapons.map((w) => `${w.name} (${[w.range, w.damage, w.tags].filter(Boolean).join(', ')})`).join('; ') : '',
        x.systems?.length ? 'Sistemas: ' + x.systems.map((s) => s.name).join('; ') : '',
        x.traits?.length ? 'Traços: ' + x.traits.map((s) => s.name).join('; ') : '',
      ].filter(Boolean).join('\n') });
    } else if (d.cmd === 'sheet') openSheet(a.id);
    else if (d.cmd === 'up') upd({ elev: (t.elev || 0) + 1 });
    else if (d.cmd === 'down') upd({ elev: Math.max(0, (t.elev || 0) - 1) });
    else if (d.cmd === 'hide') upd({ hidden: !t.hidden });
    else if (d.cmd === 'del') removeToken(viewScene(), t);
    else if (d.cmd === 'combat') addCombatants([t]);
  };
  el.onchange = (e) => {
    const c = e.target.dataset.cmd;
    if (c === 'size') upd({ size: +e.target.value });
    if (c === 'color') upd({ color: e.target.value });
  };
  el.addEventListener('keydown', (e) => {
    const t = viewScene()?.tokens[V.sel];
    const a = t && S.world.actors[t.actor];
    if (isDND() && a && dndHudKey(e, t, a)) e.preventDefault();
    if (isDA() && a && daHudKey(e, t, a)) e.preventDefault();
    if (isCPR() && a && cprHudKey(e, t, a)) e.preventDefault();
  });
  for (const ev of ['sel', 'tokens', 'actor', 'reset', 'scenes']) on(ev, draw);
}

// ---------------------------------------------------------------- chat
const STRUCT = (v, ones, rem) =>
  ones >= 2 ? ['GOLPE ESMAGADOR', 'O mech é destruído.']
  : v >= 5 ? ['GOLPE DE RASPÃO', 'IMPAIRED até o fim do seu próximo turno.']
  : v >= 2 ? ['TRAUMA DE SISTEMA', 'Role 1d6: 1–3, todas as armas de um mount são destruídas; 4–6, um sistema é destruído. Quem sofre escolhe qual.']
  : rem >= 3 ? ['IMPACTO DIRETO', 'STUNNED até o fim do seu próximo turno.']
  : rem === 2 ? ['IMPACTO DIRETO', 'Teste de HULL: sucesso, STUNNED até o fim do próximo turno; falha, o mech é destruído.']
  : ['IMPACTO DIRETO', 'O mech é destruído.'];
const HEATT = (v, ones, rem) =>
  ones >= 2 ? ['FUSÃO IRREVERSÍVEL', 'O reator entra em fusão no fim do seu próximo turno.']
  : v >= 5 ? ['DESVIO DE EMERGÊNCIA', 'IMPAIRED até o fim do seu próximo turno.']
  : v >= 2 ? ['REATOR DESESTABILIZADO', 'O mech fica EXPOSED.']
  : rem >= 3 ? ['FUSÃO', 'O mech fica EXPOSED.']
  : rem === 2 ? ['FUSÃO', 'Teste de ENGINEERING: sucesso, EXPOSED; falha, o reator entra em fusão em 1d6 turnos.']
  : ['FUSÃO', 'O reator entra em fusão no fim do seu próximo turno.'];

function msgHTML(m) {
  // uma mensagem com dados inesperados não pode apagar o chat inteiro
  try {
    if (isDND()) return dndWrap(m, msgHTML0(m));
    if (isDA()) return daWrap(m, msgHTML0(m));
    return msgHTML0(m);
  } catch (e) {
    console.error('Mensagem do chat ilegível', m, e);
    return `<div class="msg"><small>(mensagem ilegível)</small></div>`;
  }
}
/** D&D: as mensagens ganham um id e a parte de baixo (cartão) pode ser redesenhada depois. */
function dndWrap(m, html) {
  const x = dndMsgExtra(m);
  return html.replace(/^<div class="msg( roll)?"/, `<div data-msg="${m.id}" class="msg$1"`).replace(/<\/div>$/, `<div class="dndx">${x}</div></div>`);
}
function msgHTML0(m) {
  const who = `<div class="who">${m.img ? `<i class="cp" style="background-image:url('${esc(m.img)}')"></i>` : ''}<b style="color:${esc(m.color)}">${esc(m.name)}</b>${m.actor ? ` <span>${esc(m.actor)}</span>` : ''}${m.priv ? '<em class="privb" title="Rolagem secreta: só quem rolou e o Mestre veem">🔒 SECRETA</em>' : ''}<time>${new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>`;
  if (m.kind !== 'roll') return `<div class="msg">${who}<div class="txt">${esc(m.text)}</div></div>`;
  const r = m.roll;
  const dice = r.dice.map((d) => `<i class="die d${d.s} ${d.drop ? 'drop' : ''} ${d.extra ? 'extra' : ''} ${d.v === d.s ? 'max' : d.v === 1 ? 'min' : ''}" title="d${d.s}">${d.neg ? '−' : ''}${d.v}</i>`).join('');
  const acc = r.acc ? `<span class="acc ${r.acc > 0 ? 'pos' : 'neg'}">${r.acc > 0 ? 'Precisão' : 'Dificuldade'} ${Math.abs(r.acc)}: [${r.accDice.join(', ')}] → ${r.accVal > 0 ? '+' : ''}${r.accVal}</span>` : '';
  const isAtk = r.dice.length === 1 && r.dice[0].s === 20;
  let extra = isCPR() ? cprMsgExtra(m) + netMsgExtra(m) : isSO() ? soMsgExtra(m) : '';
  if (isDND() || isDA()) extra = ' ';
  if (extra) {
    // Shadow Ops: resultado pela margem
  } else if (m.meta?.table) {
    const ones = r.dice.filter((d) => d.v === 1).length;
    const [t, x] = (m.meta.table === 'structure' ? STRUCT : HEATT)(r.total, ones, +m.meta.remaining);
    extra = `<div class="tbl"><b>${t}</b>${x}</div>`;
  } else if (m.meta?.recharge) {
    const ok = r.total >= m.meta.recharge.need;
    extra = `<div class="tbl ${ok ? 'crit' : 'miss'}"><b>${ok ? 'RECARREGOU' : 'NÃO RECARREGOU'}</b></div>`;
  } else if (m.meta?.atk?.to) {
    const k = m.meta.atk, hit = r.total >= k.def;
    extra = `<div class="tbl ${hit ? 'crit' : 'miss'}"><b>${hit ? (r.total >= 20 ? 'ACERTO CRÍTICO' : 'ACERTOU') : 'ERROU'} — ${esc(k.target)}</b>${isGM() ? `contra ${k.tech ? 'E-Defense' : 'Evasion'} ${k.def}` : ''}</div>`;
  } else if (m.meta?.dmg?.to) {
    extra = `<div class="tbl dmgto"><b>ALVO — ${esc(m.meta.dmg.target)}</b>${isGM() ? `<button data-applydmg="${m.id}">Aplicar ${r.total}${m.meta.dmg.ap ? ' (AP)' : ''}</button><button data-applydmg="${m.id}" data-half="1" title="Alvo com Resistência: metade do dano">½ Resistência</button>` : ''}</div>`;
  } else if (isAtk && r.total >= 20) extra = '<div class="tbl crit"><b>20+ — ACERTO CRÍTICO</b>se for um ataque que acertou.</div>';
  if (m.meta?.notes?.length) extra += `<div class="notes">${m.meta.notes.map((n) => `<span>${esc(n)}</span>`).join('')}</div>`;
  return `<div class="msg roll">${who}<div class="lbl">${esc(m.label || 'Rolagem')}</div>
    <div class="dice">${dice}${r.mod ? `<span class="mod">${r.mod > 0 ? '+' : '−'}${Math.abs(r.mod)}</span>` : ''}<code>${esc(r.expr)}${r.mode === 'low' ? ' (menor)' : r.mode === 'crit' ? ' (crítico)' : /(^|,)adv3?(,|$)/.test(r.mode || '') ? ' (vantagem)' : /(^|,)dis(,|$)/.test(r.mode || '') ? ' (desvantagem)' : /dcrit/.test(r.mode || '') ? ' (crítico)' : ''}</code></div>
    ${acc}<div class="total">${r.total}</div>${extra}</div>`;
}

function initChat() {
  const log = $('#chatlog');
  const add = (m) => {
    const near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    log.insertAdjacentHTML('beforeend', msgHTML(m));
    if (near) log.scrollTop = log.scrollHeight;
    if (!$('#tab-chat').classList.contains('on')) $('[data-tab="chat"]').classList.add('unread');
  };
  const reset = () => {
    log.innerHTML = S.world.chat.map(msgHTML).join('');
    log.scrollTop = log.scrollHeight;
  };
  log.onclick = (e) => {
    if (isSO() && soChatClick(e)) return;
    if (isCPR() && cprChatClick(e)) return;
    if (isDND() && dndChatClick(e)) return;
    if (isDA() && daChatClick(e)) return;
    const b = e.target.closest('[data-applydmg]');
    if (!b) return;
    const m = S.world.chat.find((x) => x.id === b.dataset.applydmg);
    const tk = m && S.world.scenes[m.meta.dmg.scene]?.tokens[m.meta.dmg.to];
    const a = tk && S.world.actors[tk.actor];
    if (!a) return toast('O alvo não está mais no mapa', 'err');
    applyDamage(a, m.roll.total, !!m.meta.dmg.ap, !!b.dataset.half);
    b.parentElement.querySelectorAll('button').forEach((x) => (x.disabled = true));
  };
  on('chat', add);
  on('chatReset', reset);
  on('reset', reset);
  const inp = $('#chatin');
  const submit = () => {
    let v = inp.value.trim();
    if (!v) return;
    const gr = /^\/gr\s/i.test(v); // /gr = rolagem secreta (só você e o Mestre veem)
    if (gr) v = v.replace(/^\/gr/i, '/r');
    const m = v.match(/^\/r(?:oll)?\s+(.+?)(?:\s+(?:acc|a)\s*(-?\d+))?(?:\s+#\s*(.*))?$/i);
    if (m) send('roll', { expr: m[1], acc: +m[2] || 0, label: m[3] || '', ...(gr ? { priv: true } : {}) });
    else send('chat', { text: v });
    inp.value = '';
  };
  inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } };
  $('#quick').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.x) send('roll', { expr: b.dataset.x, acc: +$('#qacc').value || 0, label: '' });
    if (b.dataset.clear && confirm('Limpar todo o chat?')) send('chat.clear');
    if (b.dataset.comm) openComm();
  };
}

// ------------------------------------------------------------- combate
function addCombatants(tokens) {
  const cb = structuredClone(S.world.combat);
  const sid = viewSceneId();
  for (const t of tokens) if (!cb.list.some((c) => c.token === t.id)) cb.list.push({ id: randomId(8), token: t.id, scene: sid, acted: false });
  if (!cb.active) { cb.active = true; cb.round = Math.max(1, cb.round || 0); }
  send('combat.set', { combat: cb });
}

function initCombat() {
  const el = $('#tab-combat');
  const draw = () => {
    if (isSO() || isCPR() || isDND() || isDA()) { if (!el.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') el.innerHTML = isDND() ? dndCombatHTML() : isDA() ? daCombatHTML() : isCPR() ? cprCombatHTML() : soCombatHTML(); return; }
    const cb = S.world.combat;
    const rows = cb.list.map((c) => {
      const t = S.world.scenes[c.scene]?.tokens[c.token];
      const a = t && S.world.actors[t.actor];
      return { c, t, a, enemy: a?.kind === 'npc' || (!a?.owner && a?.kind !== 'pilot' && a?.kind !== 'mech') };
    }).filter((r) => r.t);
    const side = (enemy, title) => {
      const rs = rows.filter((r) => r.enemy === enemy);
      return `<h4>${title} <small>${rs.filter((r) => !r.c.acted).length} / ${rs.length} prontos</small></h4>${rs.map(({ c, t, a }) => {
        const ctl = isGM() || canControl(a);
        return `<div class="cbt ${c.acted ? 'acted' : ''}" data-token="${t.id}"><i style="background:${esc(t.color)}"></i><span>${esc(a?.name || t.name)}</span>
          <button data-acted="${c.id}" ${ctl ? '' : 'disabled'}>${c.acted ? '✓ agiu' : 'agir'}</button>${isGM() ? `<button class="x" data-rm="${c.id}">✕</button>` : ''}</div>`;
      }).join('') || '<p class="empty">—</p>'}`;
    };
    el.innerHTML = `<div class="cbhead"><div class="round">${cb.active ? `RODADA <b>${cb.round}</b>` : 'SEM COMBATE'}</div>
      ${isGM() ? `<div class="row wrap"><button data-cmd="next" ${cb.active ? '' : 'disabled'}>Próxima rodada ▸</button><button data-cmd="all">+ Todos da cena</button><button data-cmd="end" class="danger" ${cb.active ? '' : 'disabled'}>Encerrar</button></div>` : ''}</div>
      ${cb.active ? side(false, 'JOGADORES') + side(true, 'OPOSIÇÃO') : '<p class="hint">O Mestre adiciona tokens ao combate (selecione um token e clique em “+ Combate”, ou use “+ Todos da cena”).</p>'}
      <p class="hint">LANCER não usa iniciativa numérica: os lados alternam turnos. Um jogador age, depois um NPC, até todos terem agido — então começa a próxima rodada.</p>`;
  };
  el.onchange = (e) => { if (isSO()) soCombatChange(e); if (isCPR()) cprCombatChange(e); if (isDND()) dndCombatChange(e); if (isDA()) daCombatChange(e); };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    const row = e.target.closest('.cbt');
    const cb = structuredClone(S.world.combat);
    if (isSO() && soCombatClick(e)) return;
    if (isCPR() && cprCombatClick(e)) return;
    if (isDND() && dndCombatClick(e)) return;
    if (isDA() && daCombatClick(e)) return;
    if (e.target.tagName === 'INPUT') return;
    if (b?.dataset.acted) {
      const c = cb.list.find((x) => x.id === b.dataset.acted);
      return send('combat.acted', { id: c.id, acted: !c.acted });
    }
    if (b?.dataset.rm) { cb.list = cb.list.filter((x) => x.id !== b.dataset.rm); return send('combat.set', { combat: cb }); }
    if (b?.dataset.cmd === 'next') {
      cb.round++;
      cb.list.forEach((c) => {
        c.acted = false;
        const tk = S.world.scenes[c.scene]?.tokens[c.token];
        if (tk?.acts?.length) send('token.update', { scene: c.scene, id: c.token, patch: { acts: [] } });
        const na = tk && S.world.actors[tk.actor];
        if (na?.kind === 'npc') (na.data.systems || []).forEach((sy, i) => {
          const need = +(sy.tags || '').match(/Recharge\s*(\d)/i)?.[1];
          if (sy.used && need) send('roll', { actor: na.name, img: na.img || '', label: `Recarga: ${sy.name} (${need}+)`, expr: '1d6', meta: { recharge: { actor: na.id, i, need } } });
        });
      });
      return send('combat.set', { combat: cb });
    }
    if (b?.dataset.cmd === 'end') return send('combat.set', { combat: { active: false, round: 0, list: [] } });
    if (b?.dataset.cmd === 'all') return addCombatants(Object.values(viewScene().tokens));
    if (row) focusToken(row.dataset.token);
  };
  for (const ev of ['combat', 'reset', 'tokens', 'actors', 'scenes']) on(ev, draw);
}

// -------------------------------------------------------------- atores
// A aba é uma árvore: seções por tipo de ficha (EDGERUNNERS, NPCs…) e pastas criadas pelo usuário.
// Cada um organiza a própria aba (world.folders[eu] no servidor); o que está recolhido fica no navegador.
// Pasta: { id, name, parent } — parent é 'top' (seção própria, aceita qualquer ficha), 'k:<tipo>' ou outra pasta.
const FOLD = new Set((() => { try { return JSON.parse(localStorage.getItem('lvtt.fold') || '[]'); } catch { return []; } })());
const saveFold = () => { try { localStorage.setItem('lvtt.fold', JSON.stringify([...FOLD])); } catch { /* sem armazenamento */ } };
const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'pt');
const nrm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function actorSections() {
  if (isDND()) return [['dchar', 'PERSONAGENS', true], ['dmon', 'MONSTROS E NPCs', isGM()]];
  if (isDA()) return [['achar', 'PERSONAGENS', true], ['aadv', 'ADVERSÁRIOS', isGM()]];
  if (isCPR()) return [['edge', 'EDGERUNNERS', true], ['cnpc', 'NPCs', isGM()], ['cveh', 'VEÍCULOS', true]];
  if (isSO()) return [['agent', 'AGENTES', true], ['fig', 'FIGURANTES', isGM()]];
  return [['pilot', 'PILOTOS', true], ['mech', 'MECHS', true], ['npc', 'NPCs', isGM()]];
}
function myFolders() {
  const v = S.world?.folders?.[S.me?.id];
  return { f: Array.isArray(v?.f) ? v.f.filter((x) => x && x.id) : [], at: v?.at && typeof v.at === 'object' ? { ...v.at } : {} };
}
function saveFolders(F) {
  const at = {};
  for (const [a, f] of Object.entries(F.at)) if (S.world.actors[a] && F.f.some((x) => x.id === f)) at[a] = f;
  const v = { f: F.f.map(({ id, name, parent }) => ({ id, name, parent })), at };
  (S.world.folders ||= {})[S.me.id] = v;
  send('folders.set', { value: v });
  emit('folders');
}
/** Pai válido de uma pasta (pasta órfã vira seção própria). */
function folderParent(F, f, kinds) {
  const p = f.parent;
  if (p === 'top') return p;
  if (typeof p === 'string' && p.startsWith('k:')) return kinds.has(p.slice(2)) ? p : 'top';
  return F.f.some((x) => x.id === p && x.id !== f.id) ? p : 'top';
}
/** true se `node` é a pasta `fid` ou está dentro dela (evita pasta dentro dela mesma). */
function insideFolder(F, node, fid) {
  for (let cur = node, i = 0; cur && i < 50; i++) {
    if (cur === fid) return true;
    cur = F.f.find((x) => x.id === cur)?.parent;
  }
  return false;
}
const ownerList = () => Object.values(S.world.users || {}).filter((u) => u.role !== 'gm' && u.id !== S.me?.id).sort(byName);
function actorSub(a) {
  const k = a.kind, d = a.data || {};
  if (k === 'dchar') return [(d.classes || []).map((c) => `${c.cls ? c.cls[0].toUpperCase() + c.cls.slice(1) : ''} ${c.lvl}`).join('/'), d.species?.name].filter(Boolean).join(' · ');
  if (k === 'dmon') return `ND ${d.mon?.cr ?? '?'} · ${d.mon?.type || ''}`;
  return k === 'pilot' ? d.callsign || '' : k === 'agent' ? d.origin || '' : k === 'fig' ? d.role || '' : k === 'edge' || k === 'cnpc' ? d.realname || '' : k === 'cveh' ? `PDE ${d.sdp?.cur ?? '?'}/${d.sdp?.max ?? '?'}` : d.frame || '';
}
/** Lista de pastas para um <select>, com recuo pela profundidade. */
function folderOptions(F) {
  const kinds = new Set(actorSections().map((s) => s[0]));
  const secT = Object.fromEntries(actorSections().map(([k, t]) => ['k:' + k, t]));
  const out = [];
  const walk = (key, depth) => {
    for (const f of F.f.filter((x) => folderParent(F, x, kinds) === key).sort(byName)) {
      if (depth > 12) return;
      out.push([f.id, `${'   '.repeat(depth)}📁 ${f.name}${depth === 0 && secT[key] ? ` (em ${secT[key]})` : ''}`]);
      walk(f.id, depth + 1);
    }
  };
  for (const k of Object.keys(secT)) walk(k, 0);
  walk('top', 0);
  return out;
}
async function askName(title, value = '') {
  const p = cask(`<h3>${esc(title)}</h3><label class="fld"><span>NOME</span><input name="nm" maxlength="40" value="${esc(value)}"></label>
    <div class="row"><button data-v="ok" class="primary">Salvar</button><button data-x="1">Cancelar</button></div>`);
  const inp = $('#modal [name=nm]');
  inp?.focus();
  inp?.select();
  const r = await p;
  const nm = r?.nm?.trim();
  return r && nm ? nm.slice(0, 40) : null;
}
async function organizeActor(a) {
  const F = myFolders();
  const sec = actorSections().find((s) => s[0] === a.kind)?.[1] || '';
  const users = ownerList();
  const r = await cask(`<h3>ORGANIZAR — ${esc(a.name)}</h3>
    <label class="fld"><span>PASTA (só muda a sua aba)</span><select name="fold"><option value="">— fora das pastas (${esc(sec)}) —</option>${folderOptions(F).map(([id, l]) => `<option value="${id}" ${F.at[a.id] === id ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    ${isGM() ? `<label class="fld"><span>ATRIBUÍDA A (quem controla a ficha)</span><select name="owner"><option value="">— Mestre —</option>${users.map((u) => `<option value="${u.id}" ${a.owner === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
      ${users.length ? '' : '<p class="hint">Os jogadores aparecem aqui depois de entrarem na mesa pela primeira vez.</p>'}
      <label class="chk"><input type="checkbox" name="shared" ${a.data?._shared ? 'checked' : ''}> Visível para todos os jogadores (eles abrem a ficha, mas só o dono edita)</label>` : ''}
    <div class="row"><button data-v="ok" class="primary">Salvar</button><button data-v="newf">📁 Nova pasta…</button><button data-x="1">Cancelar</button></div>`);
  if (!r) return;
  if (r.v === 'newf') {
    const nm = await askName('NOVA PASTA');
    if (!nm) return;
    const f = { id: randomId(10), name: nm, parent: 'k:' + a.kind };
    F.f.push(f);
    F.at[a.id] = f.id;
    FOLD.delete('k:' + a.kind); saveFold();
    return saveFolders(F);
  }
  if ((F.at[a.id] || '') !== r.fold) {
    if (r.fold) F.at[a.id] = r.fold; else delete F.at[a.id];
    saveFolders(F);
  }
  if (isGM()) {
    if ((a.owner || '') !== r.owner) send('actor.set', { id: a.id, path: 'owner', value: r.owner || null });
    if (!!a.data?._shared !== !!r.shared) send('actor.set', { id: a.id, path: 'data._shared', value: !!r.shared });
  }
}

function initActors() {
  const el = $('#tab-actors');
  let q = '', ownF = '';
  const ownerOpts = () => `<option value="">Todos os donos</option><option value="-">— Mestre —</option>${ownerList().map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}`;
  const foot = () => {
    if (isDND()) return `<div class="row wrap"><button data-cmd="dbuild" class="primary">🧙 Criar personagem (assistente)</button>${isGM() ? '<button data-cmd="dbest">🐉 Bestiário</button>' : ''}<button data-cmd="dcomp">📖 Compêndio</button></div>
        <p class="hint">Clique para abrir a ficha. Arraste para o mapa para criar o token (cada monstro ganha a sua cópia). O assistente monta o personagem pelos livros da mesa: espécie, classe, antecedente, atributos, perícias, equipamento e magias.</p>`;
    if (isDA()) return `<div class="row wrap"><button data-cmd="dabuild" class="primary">🐉 Criar personagem (assistente)</button>${isGM() ? '<button data-cmd="daadv">☠ Adversários do livro</button>' : ''}<button data-cmd="dacomp">📖 Compêndio e livros</button></div>
        <p class="hint">Clique para abrir a ficha. Arraste para o mapa para criar o token (cada adversário ganha a sua cópia). O assistente segue o Livro Básico: habilidades em 3d6, histórico com a tabela de benefícios, classe, focos, talentos, feitiços e equipamento.</p>`;
    if (isCPR()) return `<div class="row wrap"><button data-cmd="cprimport" class="primary">⇩ Importar do Cyberpunk RED Companion</button><button data-cmd="cprshop">◈ Catálogo (Lista Mestra)</button>${isGM() ? '<button data-cmd="cprnpcs">☠ NPCs prontos do livro</button>' : ''}</div>
        <p class="hint">Clique para abrir a ficha. Arraste para o mapa para criar o token (cada NPC ganha a sua cópia). Criação rápida: Pacote Completo, 62 pontos de STAT (2 a 8) e 86 pontos de habilidade; as 13 habilidades básicas começam em 2.</p>`;
    if (isSO()) return `<div class="row"><button data-cmd="pregens" class="primary">⧉ Agentes prontos (Bruma, Lastro, Pulso, Vértice)</button></div>
        <p class="hint">Clique para abrir a ficha. Arraste para o mapa para criar o token (cada figurante ganha a sua cópia). Criação: 18 pontos de atributo (1 a 5), 12 níveis de perícia (0 a 3) e uma técnica básica.</p>`;
    return `${isGM() ? '<div class="row"><button data-cmd="npcbuild" class="primary">⚙ Criador de inimigos (classe + tier + templates)</button></div>' : ''}
      <div class="row"><button data-cmd="compcon" class="primary">⭱ Importar piloto do COMP/CON (.json)</button></div>
      <p class="hint">Clique para abrir a ficha. Arraste para o mapa para criar o token. No COMP/CON: piloto → Export → “Download Pilot Data”.</p>`;
  };
  const shell = () => {
    if (!S.world || !S.me) return;
    el.innerHTML = `<div class="atools"><input type="search" id="aq" placeholder="Buscar ficha…" value="${esc(q)}">
        ${isGM() ? `<select id="aown" title="Mostrar só as fichas de um dono">${ownerOpts()}</select>` : ''}
        <button data-cmd="newsec" title="Criar uma seção sua, que aceita qualquer tipo de ficha">📁+</button><button data-cmd="foldall" title="Recolher tudo">⊟</button><button data-cmd="openall" title="Expandir tudo">⊞</button></div>
      <div class="atree"></div><div class="afoot">${foot()}
      <p class="hint">${isGM() ? 'Você vê todas as fichas; cada jogador vê só as atribuídas a ele (botão ⋯ → Atribuída a) e as que você marcar como visíveis. ' : 'Você vê as fichas atribuídas a você e as que o Mestre deixou visíveis. '}Clique no título de uma seção para abrir ou fechar. Arraste fichas e pastas para dentro de outras pastas; 📁+ cria uma pasta nova.</p></div>`;
    if ($('#aown', el)) $('#aown', el).value = ownF;
    draw();
  };
  const draw = () => {
    const tree = $('.atree', el);
    if (!S.world || !S.me || !tree) return;
    const F = myFolders();
    const secs = actorSections();
    const kinds = new Set(secs.map((s) => s[0]));
    const fids = new Set(F.f.map((f) => f.id));
    const nq = nrm(q);
    const shown = Object.values(S.world.actors)
      .filter((a) => !a.data?._proto && kinds.has(a.kind) && canViewActor(a))
      .filter((a) => !nq || nrm(`${a.name} ${actorSub(a)} ${S.world.users[a.owner]?.name || ''}`).includes(nq))
      .filter((a) => !ownF || (ownF === '-' ? !a.owner : a.owner === ownF))
      .sort(byName);
    const loc = (a) => (fids.has(F.at[a.id]) ? F.at[a.id] : 'k:' + a.kind);
    const kidsOf = (key) => F.f.filter((f) => folderParent(F, f, kinds) === key).sort(byName);
    const actorsOf = (key) => shown.filter((a) => loc(a) === key);
    const count = (key, d = 0) => (d > 12 ? 0 : actorsOf(key).length + kidsOf(key).reduce((n, f) => n + count(f.id, d + 1), 0));
    const row = (a) => {
      const own = S.world.users[a.owner];
      const ctl = canControl(a);
      const art = tokenArt(a);
      return `<div class="actor" draggable="true" data-id="${a.id}"><div class="thumb" style="${art ? `background-image:url('${esc(art)}')` : ''};border-color:${esc(a.data?.accent || '#555')}"></div>
        <div class="an"><b>${esc(a.name)}</b><small>${esc(actorSub(a))}${own ? ` · ${esc(own.name)}` : isGM() ? ' · <i>Mestre</i>' : ''}${a.data?._shared ? ' · 👁 visível' : ''}</small></div>
        <button data-org="${a.id}" title="Organizar: pasta${isGM() ? ', dono e visibilidade' : ''}">⋯</button>${ctl ? `<button data-dup="${a.id}" title="Duplicar">⧉</button><button class="x" data-del="${a.id}" title="Apagar">✕</button>` : ''}</div>`;
    };
    const node = (key, title, depth, add) => {
      const isF = !key.startsWith('k:');
      const kids = kidsOf(key), acts = actorsOf(key), n = count(key);
      if ((nq || ownF) && !n) return '';
      const closed = FOLD.has(key) && !nq;
      return `<div class="agrp ${isF ? 'isf' : 'iss'} ${closed ? 'closed' : ''}" data-node="${key}">
        <div class="agh" data-node="${key}" ${isF ? `draggable="true" data-fid="${key}"` : ''} title="Clique para ${closed ? 'abrir' : 'fechar'}"><span class="car">${closed ? '▸' : '▾'}</span>${isF ? '<span class="fic">📁</span>' : ''}<b>${esc(title)}</b><small>${n}</small>
          ${add ? `<button data-new="${key.slice(2)}" title="Criar uma ficha nova">+ novo</button>` : ''}<button data-sub="${key}" title="Nova pasta aqui dentro">📁+</button>${isF ? `<button data-ren="${key}" title="Renomear a pasta">✎</button><button class="x" data-rmf="${key}" title="Apagar a pasta (as fichas e pastas de dentro saem para fora)">✕</button>` : ''}</div>
        ${closed ? '' : `<div class="agb">${kids.map((f) => (depth < 12 ? node(f.id, f.name, depth + 1, false) : '')).join('')}${acts.map(row).join('')}${!kids.length && !acts.length ? `<p class="empty">${isF ? 'pasta vazia — arraste fichas para cá' : '—'}</p>` : ''}</div>`}</div>`;
    };
    const html = secs.map(([k, t, add]) => {
      const key = 'k:' + k;
      if (!add && !isGM() && !count(key) && !kidsOf(key).length) return ''; // jogador sem nada nesta seção
      return node(key, t, 0, add);
    }).join('') + kidsOf('top').map((f) => node(f.id, f.name, 0, false)).join('');
    tree.innerHTML = html || `<p class="empty">${nq || ownF ? 'Nenhuma ficha encontrada.' : 'Nenhuma ficha.'}</p>`;
  };
  const allKeys = () => [...actorSections().map((s) => 'k:' + s[0]), ...myFolders().f.map((f) => f.id)];
  el.oninput = (e) => {
    if (e.target.id === 'aq') { q = e.target.value; draw(); }
  };
  el.onchange = (e) => {
    if (e.target.id === 'aown') { ownF = e.target.value; draw(); }
  };
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    const row = e.target.closest('.actor');
    const hd = e.target.closest('.agh');
    if (b?.dataset.cmd === 'npcbuild') return openNpcBuilder();
    if (b?.dataset.cmd === 'dbuild') return (await import('./dnd-builder.js')).openBuilder(null);
    if (b?.dataset.cmd === 'dbest') return (await import('./dnd-comp.js')).openBestiary();
    if (b?.dataset.cmd === 'dcomp') { $('[data-tab="dcomp"]')?.click(); return; }
    if (b?.dataset.cmd === 'dabuild') return (await import('./da-builder.js')).openDaBuilder(null);
    if (b?.dataset.cmd === 'dacomp' || b?.dataset.cmd === 'daadv') { if (b.dataset.cmd === 'daadv') emit('daCompCat', 'adv'); $('[data-tab="acomp"]')?.click(); return; }
    if (b?.dataset.cmd === 'cprimport') return (await import('./cpr-import.js')).importDialog(null);
    if (b?.dataset.cmd === 'cprshop') return (await import('./cpr-shop.js')).openShop();
    if (b?.dataset.cmd === 'cprnpcs') return (await import('./cpr-comp.js')).openNpcs();
    if (b?.dataset.new === 'cveh') return (await import('./cpr-veh.js')).newVehicleDialog();
    if (b?.dataset.cmd === 'pregens') {
      $('[data-tab="comp"]').click();
      return emit('compOpen', 'agentes');
    }
    if (b?.dataset.cmd === 'compcon') {
      const f = await pickFile('.json,application/json');
      if (!f) return;
      try { await importCompcon(JSON.parse(await f.text())); } catch (err) { console.error(err); toast('Não consegui ler esse arquivo do COMP/CON', 'err'); }
      return;
    }
    if (b?.dataset.cmd === 'foldall') { allKeys().forEach((k) => FOLD.add(k)); saveFold(); return draw(); }
    if (b?.dataset.cmd === 'openall') { FOLD.clear(); saveFold(); return draw(); }
    if (b?.dataset.cmd === 'newsec' || b?.dataset.sub) {
      const nm = await askName(b.dataset.sub ? 'NOVA PASTA' : 'NOVA SEÇÃO (aceita qualquer ficha)');
      if (!nm) return;
      const F = myFolders();
      F.f.push({ id: randomId(10), name: nm, parent: b.dataset.sub || 'top' });
      if (b.dataset.sub) { FOLD.delete(b.dataset.sub); saveFold(); }
      return saveFolders(F);
    }
    if (b?.dataset.ren) {
      const F = myFolders();
      const f = F.f.find((x) => x.id === b.dataset.ren);
      const nm = f && (await askName('RENOMEAR PASTA', f.name));
      if (!nm) return;
      f.name = nm;
      return saveFolders(F);
    }
    if (b?.dataset.rmf) {
      const F = myFolders();
      const f = F.f.find((x) => x.id === b.dataset.rmf);
      if (!f) return;
      const n = Object.values(F.at).filter((x) => x === f.id).length;
      const r = await cask(`<h3>APAGAR A PASTA “${esc(f.name)}”?</h3><p>${n ? `As ${n} ficha(s) de dentro não são apagadas: saem para fora da pasta.` : 'A pasta está vazia.'} As pastas de dentro sobem um nível.</p>
        <div class="row"><button data-v="ok" class="primary">Apagar a pasta</button><button data-x="1">Cancelar</button></div>`);
      if (!r) return;
      const up = f.parent;
      const upIsFolder = F.f.some((x) => x.id === up && x.id !== f.id);
      for (const x of F.f) if (x.parent === f.id) x.parent = up;
      for (const [aid, fid] of Object.entries(F.at)) if (fid === f.id) { if (upIsFolder) F.at[aid] = up; else delete F.at[aid]; }
      F.f = F.f.filter((x) => x.id !== f.id);
      FOLD.delete(f.id); saveFold();
      return saveFolders(F);
    }
    if (b?.dataset.org) return organizeActor(S.world.actors[b.dataset.org]);
    if (b?.dataset.new) {
      const k = b.dataset.new;
      if (k === 'dchar') return (await import('./dnd-sheet.js')).newDndChar();
      if (k === 'achar') return (await import('./da-builder.js')).openDaBuilder(null);
      return send('actor.create', { kind: k, name: { pilot: 'Novo Piloto', mech: 'Novo Mech', npc: 'Novo NPC', agent: 'Novo Agente', fig: 'Novo Figurante', edge: 'Novo Edgerunner', cnpc: 'Novo NPC', dmon: 'Novo Monstro', aadv: 'Novo Adversário' }[k], data: isDAActor({ kind: k }) ? daDefaults(k) : isDNDActor({ kind: k }) ? dndDefaults(k) : isCPRActor({ kind: k }) ? cprDefaults(k) : isSOActor({ kind: k }) ? soDefaults(k) : defaults(k) });
    }
    if (b?.dataset.dup) {
      const a = S.world.actors[b.dataset.dup];
      return send('actor.create', { kind: a.kind, name: a.name + ' (cópia)', data: a.data, img: a.img, owner: a.owner });
    }
    if (b?.dataset.del) {
      const a = S.world.actors[b.dataset.del];
      if (confirm(`Apagar "${a.name}" definitivamente?`)) send('actor.delete', { id: a.id });
      return;
    }
    if (hd && !b) {
      const k = hd.dataset.node;
      if (FOLD.has(k)) FOLD.delete(k); else FOLD.add(k);
      saveFold();
      return draw();
    }
    if (row) openSheet(row.dataset.id);
  };
  // arrastar: ficha → mapa (cria token) ou → pasta; pasta → outra pasta/seção
  let dragF = null;
  el.ondragstart = (e) => {
    const fh = e.target.closest('.agh[data-fid]');
    if (fh) { dragF = fh.dataset.fid; e.dataTransfer.setData('text/folder', dragF); e.dataTransfer.effectAllowed = 'move'; return; }
    const row = e.target.closest('.actor');
    if (row) { dragF = null; e.dataTransfer.setData('text/actor', row.dataset.id); }
  };
  el.ondragend = () => { dragF = null; $$('.agrp.drop', el).forEach((x) => x.classList.remove('drop')); };
  el.ondragover = (e) => {
    const g = e.target.closest('.agrp');
    if (!g) return;
    if (dragF && insideFolder(myFolders(), g.dataset.node, dragF)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    $$('.agrp.drop', el).forEach((x) => x !== g && x.classList.remove('drop'));
    g.classList.add('drop');
  };
  el.ondragleave = (e) => { if (!el.contains(e.relatedTarget)) $$('.agrp.drop', el).forEach((x) => x.classList.remove('drop')); };
  el.ondrop = (e) => {
    const g = e.target.closest('.agrp');
    $$('.agrp.drop', el).forEach((x) => x.classList.remove('drop'));
    if (!g) return;
    e.preventDefault();
    const node = g.dataset.node;
    const F = myFolders();
    const fid = e.dataTransfer.getData('text/folder');
    if (fid) {
      const f = F.f.find((x) => x.id === fid);
      if (!f || insideFolder(F, node, fid) || f.parent === node) return;
      f.parent = node;
      return saveFolders(F);
    }
    const aid = e.dataTransfer.getData('text/actor');
    if (!aid || !S.world.actors[aid]) return;
    const cur = F.at[aid] || '';
    if (node.startsWith('k:')) delete F.at[aid]; else F.at[aid] = node;
    if ((F.at[aid] || '') !== cur) saveFolders(F);
  };
  on('reset', shell);
  on('users', () => { const s = $('#aown', el); if (s) { s.innerHTML = ownerOpts(); s.value = ownF; } draw(); });
  for (const ev of ['actors', 'folders']) on(ev, draw);
  on('actor', (id, path) => { if (/^data\.(callsign|frame|accent|realname|origin|role|_shared)$|^data\.sdp/.test(path)) draw(); });
}

// --------------------------------------------------------------- cenas
function initScenes() {
  const el = $('#tab-scenes');
  const draw = () => {
    if (!isGM()) return (el.innerHTML = '<p class="hint">Apenas o Mestre gerencia as cenas.</p>');
    const vid = viewSceneId();
    el.innerHTML = `<h4>CENAS</h4>${Object.values(S.world.scenes).map((s) =>
      `<div class="scene ${s.id === vid ? 'view' : ''}" data-id="${s.id}"><div class="an"><b>${esc(s.name)}</b><small>${s.w}×${s.h} · ${s.view === '2d' ? '2D' : 'isométrica'}${s.id === S.world.activeScene ? ' · <em>ATIVA</em>' : ''}</small></div>
        ${s.id === S.world.activeScene ? '' : `<button data-activate="${s.id}" title="Levar os jogadores para esta cena">Ativar</button>`}
        <button data-mapcfg="${s.id}" title="Configurar mapa: imagem, grade e tamanho">🗺</button><button data-rename="${s.id}" title="Renomear">✎</button><button data-export="${s.id}" title="Exportar mapa">⭳</button><button class="x" data-del="${s.id}" title="Apagar">✕</button></div>`).join('')}
      <div class="row"><button data-cmd="new" class="primary">+ Nova cena…</button><button data-cmd="import" title="Importar cena (.omniscene do Cartógrafo ou .json exportado aqui)">⇩ Importar cena</button><button data-cmd="carto" title="Abrir o Cartógrafo aqui dentro e mandar o mapa direto para a mesa">🗺 Abrir Cartógrafo</button></div>
      <p class="hint">Clique numa cena para editá-la sem mover os jogadores. “Ativar” leva todos para ela. Use o Editor de mapa (M) para esculpir o terreno.</p>`;
  };
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    const row = e.target.closest('.scene');
    const d = b?.dataset;
    if (d?.activate) return send('scene.activate', { id: d.activate });
    if (d?.mapcfg) { S.gmView = d.mapcfg === S.world.activeScene ? null : d.mapcfg; emit('scenes'); return emit('mapcfg', { scene: d.mapcfg }); }
    if (d?.rename) {
      const n = prompt('Nome da cena:', S.world.scenes[d.rename].name);
      if (n) send('scene.update', { id: d.rename, patch: { name: n } });
      return;
    }
    if (d?.export) {
      const s = S.world.scenes[d.export];
      const blob = new Blob([JSON.stringify({ id: 'x', name: s.name, w: s.w, h: s.h, cells: s.cells, bg: s.bg, img: s.img || null })], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = s.name.replace(/[^\w\- ]+/g, '_') + '.lancermap.json';
      a.click();
      return;
    }
    if (d?.del) {
      if (confirm(`Apagar a cena "${S.world.scenes[d.del].name}" e seus tokens?`)) {
        for (const tk of Object.values(S.world.scenes[d.del].tokens)) if (S.world.actors[tk.actor]?.data?._proto) send('actor.delete', { id: tk.actor });
        send('scene.delete', { id: d.del });
      }
      return;
    }
    if (d?.cmd === 'new') return openSceneDialog();
    if (d?.cmd === 'import') return importSceneFile(await pickFile('.json,.omniscene,application/json'));
    if (d?.cmd === 'carto') return openCartografo();
    if (row) {
      S.gmView = row.dataset.id === S.world.activeScene ? null : row.dataset.id;
      emit('scenes');
    }
  };
  for (const ev of ['scenes', 'reset']) on(ev, draw);
}

// ---------------------------------------------------------------- mesa
function initTable() {
  const el = $('#tab-table');
  let urls = [];
  const draw = () => {
    const users = Object.values(S.world.users).filter((u) => S.online.includes(u.id));
    el.innerHTML = `<div class="row backrow"><button data-cmd="home" class="primary" title="Sai do mundo e volta à tela inicial">‹ Tela inicial</button><span class="hint grow">${esc(SYSNAME[S.world.system] || '')}</span></div>
      <h4>NA MESA</h4>${users.map((u) => `<div class="user"><i style="background:${esc(u.color)}"></i><b>${esc(u.name)}</b><small>${u.role === 'gm' ? 'MESTRE' : 'JOGADOR'}${u.id === S.me.id ? ' · você' : ''}</small>${isGM() && u.id !== S.me.id ? `<button data-whisper="${u.id}" title="Mensagem que só este jogador vê, no meio da tela">sussurrar</button>` : ''}</div>`).join('')}
      <h4>ENDEREÇO PARA OS JOGADORES</h4>${urls.length ? urls.map((u) => `<code class="url">${esc(u)}${/\/\/26\./.test(u) ? ' <small>← Radmin VPN</small>' : ''}</code>`).join('') : '<p class="hint">Nenhuma rede local detectada.</p>'}
      <p class="hint">Quem estiver na mesma rede (Wi-Fi/cabo) abre esse endereço no navegador. Na primeira vez, o Windows pode pedir para liberar o programa no firewall — permita em redes privadas.</p>
      <h4>VOCÊ</h4><div class="row"><input type="text" id="myname" value="${esc(S.me.name)}" class="grow"><input type="color" id="mycolor" value="${esc(S.me.color)}"></div>
      ${isGM() ? (() => {
        const accs = S.world.accounts || [];
        return `<h4>LOGINS DA MESA</h4>${accs.map((a) => `<div class="user"><i style="background:${esc(a.color || '#4aa3ff')}"></i><b>${esc(a.name)}</b><small>${a.role === 'gm' ? 'MESTRE' : 'JOGADOR'}</small><button data-accpw="${a.id}">trocar senha</button><button class="x" data-accdel="${a.id}" title="Apagar login">✕</button></div>`).join('')
          || '<p class="hint">Sem logins: qualquer um na rede entra como jogador e só este computador entra como Mestre. Crie primeiro o <b>login do Mestre</b>; a partir daí, só entra quem tiver login e senha.</p>'}
          <div class="row"><input type="text" id="accname" placeholder="Nome do login" maxlength="32" class="grow"><select id="accrole">${accs.length ? '<option value="player">Jogador</option><option value="gm">Mestre</option>' : '<option value="gm">Mestre</option>'}</select></div>
          <div class="row"><input type="password" id="accpw" placeholder="Senha (mín. 4)" class="grow" autocomplete="new-password"><input type="color" id="acccolor" value="#4aa3ff" title="Cor"><button data-cmd="addacc" class="primary">Criar login</button></div>
          ${accs.length ? '<p class="hint">Cada login entra sempre no papel definido aqui. Depois de criar um jogador, escolha-o como DONO na ficha dele. Esqueceu a senha do Mestre? Inicie o programa com <code>--reset-logins</code>.</p>' : ''}`;
      })() : ''}
      ${isGM() && ['lancer', 'dnd', 'cyberpunk', 'dragonage'].includes(S.world.system || 'lancer') ? modulesHTML(S.world.modules) : ''}
      <h4>VISUAL E SOM</h4>
      <div class="row lancer-only"><label class="fld"><span>ESTILO DO MAPA</span><select id="optpx">${[[1, 'Suave (sem pixel)'], [2, 'Pixel art'], [3, 'Pixel art — grosso'], [4, 'Pixel art — retrô']].map(([v, n]) => `<option value="${v}" ${OPT.px === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="row"><label class="chk"><input type="checkbox" id="optsound" ${OPT.sound ? 'checked' : ''}><span>Sons dos efeitos (armas, magias, condições)</span></label>
        <label class="chk lancer-only"><input type="checkbox" id="optvoice" ${OPT.voice ? 'checked' : ''}><span>Voz nas falas de NPC</span></label></div>
      <div class="row"><label class="fld"><span>VOLUME</span><input type="range" id="optvol" min="0" max="1" step="0.05" value="${OPT.vol}"></label></div>
      <h4>CÂMERA</h4>
      <div class="row"><label class="fld"><span>RODA DO MOUSE E TOUCHPAD</span><select id="optwheel">${[['auto', 'Automático: roda dá zoom, dois dedos no touchpad movem'], ['zoom', 'Roda e dois dedos dão zoom'], ['pan', 'Roda e dois dedos movem (zoom: pinça ou Ctrl + roda)']].map(([v, n]) => `<option value="${v}" ${(OPT.wheel || 'auto') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="row"><label class="fld"><span>VELOCIDADE DO ZOOM DA RODA</span><input type="range" id="optzoom" min="0.4" max="2.5" step="0.1" value="${OPT.zoomSpeed || 1}"></label></div>
      <h4>CONTROLES</h4><ul class="keys">
        <li><kbd>Arrastar</kbd> o mapa (ou botão direito/do meio): mover · <kbd>Roda</kbd> ou pinça: zoom · <kbd>+</kbd>/<kbd>−</kbd>: zoom · setas: mover</li>
        <li><kbd>F</kbd>: mapa inteiro · <kbd>H</kbd>: meu token · <kbd>C</kbd>: centralizar · <kbd>Q</kbd>/<kbd>E</kbd>: girar · <kbd>G</kbd>: grade · botões no canto do mapa fazem o mesmo</li>
        <li>Toque: um dedo arrasta o mapa ou o token · dois dedos: zoom e mover · segurar o dedo num token: mirar · ☰ no topo abre o painel</li>
        <li><kbd>T</kbd> com o mouse sobre um token: mirar (clique direito também). Ataques dizem se acertou.</li><li>Com um token selecionado, ataque pelas armas da barra inferior</li><li><kbd>V</kbd> mover · <kbd>R</kbd> régua · <kbd>P</kbd> sinalizar · <kbd>A</kbd> área de efeito${isGM() ? ' · <kbd>M</kbd> editor' : ''}</li>
        <li>Arraste um token para movê-lo (mostra distância e alcance pela Velocidade)</li><li>Duplo clique no token: abre a ficha · <kbd>Del</kbd>: remove</li>
        ${(S.world.system || 'lancer') === 'lancer' ? `<li>Tokens em pixel art: Retrograde Minis (os que acompanham o sistema Lancer do Foundry)</li>
        <li>Animações de ataque: JB2A — Jules&amp;Ben’s Animated Assets (CC BY-NC-SA 4.0)</li>
        <li>Chat: <code>/r 2d6+3</code> · <code>/r 1d20+2 acc 1</code> · <code>/r 1d20 acc -2 # motivo</code></li>` : `<li>Chat: <code>/r 1d10+12</code> · <code>/r 3d6 # dano</code></li>${['dnd', 'dragonage'].includes(S.world.system) ? '<li>Animações: JB2A — Jules&amp;Ben’s Animated Assets, pacote gratuito (CC BY-NC-SA 4.0)</li>' : ''}${S.world.system === 'dragonage' ? '<li>Testes: 3d6 — o dado vermelho é o Dado do Dragão; números duplos num sucesso dão pontos de façanha</li>' : ''}`}</ul>`;
  };
  el.onchange = (e) => {
    if (e.target.dataset?.mod) return void toggleModule(e);
    const id = e.target.id;
    if (id.startsWith('opt')) {
      if (id === 'optpx') OPT.px = +e.target.value || 2;
      else if (id === 'optsound') OPT.sound = e.target.checked;
      else if (id === 'optvoice') OPT.voice = e.target.checked;
      else if (id === 'optvol') OPT.vol = +e.target.value;
      else if (id === 'optwheel') OPT.wheel = e.target.value;
      else if (id === 'optzoom') OPT.zoomSpeed = +e.target.value || 1;
      saveOpt();
      applyOpt();
      if (!['optpx', 'optwheel', 'optzoom'].includes(id)) sfx('laser');
      return;
    }
    if (e.target.id === 'myname' || e.target.id === 'mycolor') {
      send('user.update', { name: $('#myname').value, color: $('#mycolor').value });
      LS('name', $('#myname').value); LS('color', $('#mycolor').value);
    }
  };
  el.onclick = (e) => {
    const ds = e.target.dataset || {};
    if (ds.cmd === 'home') {
      if (confirm('Voltar à tela inicial? Você sai deste mundo (pode entrar de novo depois).')) location.reload();
      return;
    }
    if (ds.cmd === 'addacc') {
      const name = $('#accname').value.trim(), password = $('#accpw').value;
      if (!name || password.length < 4) return toast('Informe o nome e uma senha de pelo menos 4 caracteres', 'err');
      return send('account.set', { name, role: $('#accrole').value, password, color: $('#acccolor').value });
    }
    if (ds.accpw) {
      const a = S.world.accounts.find((x) => x.id === ds.accpw);
      const pw = prompt(`Nova senha para "${a.name}" (mín. 4 caracteres):`);
      if (pw && pw.length >= 4) { send('account.set', { id: a.id, name: a.name, role: a.role, password: pw }); toast('Senha alterada'); }
      else if (pw) toast('Senha muito curta', 'err');
      return;
    }
    if (ds.accdel) {
      const a = S.world.accounts.find((x) => x.id === ds.accdel);
      if (confirm(`Apagar o login "${a.name}"?`)) send('account.delete', { id: a.id });
      return;
    }
    const uid = ds.whisper;
    if (!uid) return;
    const text = prompt(`Sussurrar para ${S.world.users[uid]?.name}:`);
    if (text) send('whisper', { to: uid, text });
  };
  for (const ev of ['users', 'reset', 'modules', 'accounts']) on(ev, draw);
  on('reset', async () => {
    try { urls = (await (await fetch('/api/info')).json()).urls; draw(); } catch {}
  });
}

// ------------------------------------------------- tela inicial: Mundos, Sistemas, Configurações
// Um "mundo" é uma mesa: tem um sistema de jogo e os seus módulos. Entrar num mundo usa sempre o sistema dele.
const SYSTEMS = [
  { id: 'lancer', name: 'LANCER', tag: 'MECHS · LICENÇAS · COMBATE TÁTICO', desc: 'Pilotos e mechs, compêndio completo, criador de inimigos, mapa isométrico ou 2D.', art: 'tokens/Retrograde-Minis-GMS.png', color: '#4aa3ff' },
  { id: 'dnd', name: 'D&D 5E', tag: 'MASMORRAS · MAGIA · REGRAS 2014 E 2024', desc: 'Fichas automáticas, assistente de criação pelos seus livros, bestiário, magias, ataques contra a CA, áreas e régua em pés.', glyph: 'd20', color: '#c9a227' },
  { id: 'dragonage', name: 'DRAGON AGE', tag: 'THEDAS · O FLAGELO · O DADO DO DRAGÃO', desc: 'Sistema AGE: 3d6 com o Dado do Dragão e façanhas, históricos, classes e especializações, feitiços das escolas, adversários e os livros na mesa.', glyph: '🐉', color: '#b8322a' },
  { id: 'cyberpunk', name: 'CYBERPUNK RED', tag: 'NIGHT CITY · 2045 · O TEMPO DO VERMELHO', desc: 'Edgerunners, combate com alcance, SP e lesões críticas, netrunning com Black ICE, animações neon e o livro em PDF.', glyph: 'RED', color: '#ff2a3a' },
  { id: 'shadowops', name: 'SHADOW OPS', tag: 'ESPIONAGEM · INFILTRAÇÃO · CONSEQUÊNCIAS', desc: 'Agentes, testes d12 com margem, Alerta e Tensão, mapa 2D, compêndio e o guia de playtest em PDF.', glyph: '◢◤', color: '#ff6b3d' },
];
const SYSNAME = { lancer: 'LANCER', shadowops: 'SHADOW OPS', cyberpunk: 'CYBERPUNK RED', dnd: 'D&D 5E', dragonage: 'DRAGON AGE' };
const sysArt = (x) => `<div class="sysart ${x.id}">${x.art ? `<img src="${x.art}" alt="">` : `<span class="glyph">${x.glyph}</span>`}</div>`;
function initHome() {
  const home = $('#home');
  home.innerHTML = '<canvas class="hsky-bg" aria-hidden="true"></canvas><div class="hroot"></div>';
  const root = $('.hroot', home);
  const st = { tab: LS('htab') || 'worlds', info: {}, panel: null, q: '', fsys: '', anim: true, pop: false, sel: null, intro: true };
  const sysOf = (id) => SYSTEMS.find((x) => x.id === (id || 'lancer')) || SYSTEMS[0];
  const api = async (body) => {
    const r = await fetch('/api/tables', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) { toast(await r.text(), 'err'); return null; }
    return r.json();
  };
  const refresh = async () => {
    try { st.info = await (await fetch('/api/info')).json(); } catch { return; }
    document.body.classList.toggle('host', !!st.info.host);
    draw();
  };
  const worlds = () => (st.info.host ? st.info.tables || [] : st.info.mesa ? [st.info.mesa] : []);

  // ---- mundos: o céu (cada mundo é uma estrela; a escolhida vira o portal)
  const visible = (t) => { const q = st.q.trim().toLowerCase(); return (!st.fsys || (t.system || 'lancer') === st.fsys) && (!q || t.name.toLowerCase().includes(q)); };
  const skyHTML = () => {
    const all = worlds(), host = !!st.info.host;
    const ws = all.map((t) => ({ id: t.id, system: t.system || 'lancer' }));
    const narrow = innerWidth <= 700; // mesmas medidas da caixa .hsky do brand.css
    const SW = Math.max(200, narrow ? innerWidth - 32 : innerWidth - 470), SH = Math.max(160, innerHeight - 64 - (narrow ? 490 : 186));
    const pos = placeStars(ws, SW, SH); // todos: o filtro não mexe nas estrelas
    const filtering = host && all.length > 3; // o filtro só vale quando a barra de filtro aparece
    const vis = (t) => !filtering || visible(t);
    const shown = all.filter(vis);
    if (!shown.some((t) => t.id === st.sel)) st.sel = (shown.find((t) => t.id === st.info.mesa?.id) || shown[0])?.id || null;
    const sel = all.find((t) => t.id === st.sel);
    const pct = (v) => (v * 100).toFixed(2);
    // carta celeste: cada mundo é um asterismo (a estrela dele + companheiras sempre iguais) e rotas ligam todos
    const f1 = (v) => v.toFixed(1), P = (id) => [pos.get(id).x * SW, pos.get(id).y * SH];
    const k = (narrow ? 0.55 : 1) * (shown.length > 24 ? 0.5 : shown.length > 10 ? 0.72 : 1); // menores com muitos mundos ou tela estreita
    const rts = routes(shown.map((t) => ({ id: t.id, system: t.system || 'lancer' })), pos, SW / SH).map(([a, b, same], i) => {
      let [x1, y1] = P(a), [x2, y2] = P(b);
      const L = Math.hypot(x2 - x1, y2 - y1) || 1, g = Math.min(18, L / 4), ux = (x2 - x1) / L * g, uy = (y2 - y1) / L * g; // folga perto das estrelas
      x1 += ux; y1 += uy; x2 -= ux; y2 -= uy;
      return `<line class="rt${same ? ' same' : ''}" style="--d:${i}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
    }).join('');
    const asts = shown.map((t) => {
      const [cx, cy] = P(t.id), { pts, edges } = asterism(t.id, k), h = hashStr(t.id);
      const ls = edges.map(([i, j], n) => `<line pathLength="1" style="--d:${n}" x1="${f1(cx + pts[i].x)}" y1="${f1(cy + pts[i].y)}" x2="${f1(cx + pts[j].x)}" y2="${f1(cy + pts[j].y)}"/>`).join('');
      const cs = pts.slice(1).map((p, n) => `<circle cx="${f1(cx + p.x)}" cy="${f1(cy + p.y)}" r="${(0.9 + p.m * 1.4).toFixed(2)}" style="--o:${p.m.toFixed(2)};--tw:${3 + ((h >> n) & 7) * 0.6}s"/>`).join('');
      return `<g class="ast${t.id === st.sel ? ' sel' : ''}" data-ast="${t.id}" style="--sc:${sysOf(t.system).color}">${ls}${cs}</g>`;
    }).join('');
    const intro = st.intro && shown.length ? ' intro' : '';
    if (shown.length) st.intro = false; // as linhas se desenham só na primeira vez
    const stars = all.map((t) => {
      const p = pos.get(t.id), x = sysOf(t.system), on = vis(t);
      return `<button class="hstar${on ? '' : ' off'}${t.id === st.sel ? ' sel' : ''}${t.id === st.info.mesa?.id ? ' open' : ''}" data-hstar="${t.id}" style="left:${pct(p.x)}%;top:${pct(p.y)}%;--sc:${x.color}"${on ? '' : ' tabindex="-1" aria-hidden="true"'} aria-pressed="${t.id === st.sel}"><i></i><b>${esc(t.name)}</b><small>${esc(x.name)}</small></button>`;
    }).join('');
    const portal = sel ? `<div class="hportal" style="left:${pct(pos.get(sel.id).x)}%;top:${pct(pos.get(sel.id).y)}%" aria-hidden="true"><i></i><i></i><i></i></div>` : '';
    const sx = sel && sysOf(sel.system), open = sel && sel.id === st.info.mesa?.id;
    const card = sel ? `<aside class="hcard" style="--sc:${sx.color}"><small>${esc(sx.name)}${sel.edition ? ` · regras ${sel.edition}` : ''}</small><h2>${esc(sel.name)}</h2>${open ? '<em class="wtag">Aberto agora</em>' : ''}
      <div class="hcard-btns"><button class="primary big" data-henter="${sel.id}"${open || !host ? '' : ' title="Abre este mundo: quem estiver conectado vai junto para ele"'}>${open || !host ? 'Atravessar' : 'Abrir e atravessar'}</button>${host ? `<button data-hmods="${sel.id}" title="Módulos ativos deste mundo">Módulos</button><button data-hren="${sel.id}" title="Renomear">✎</button>${open ? '' : `<button class="hdel" data-hdel="${sel.id}" title="Apagar">✕</button>`}` : ''}</div></aside>` : '';
    const filter = host && all.length > 3 ? `<div class="hfilter"><input type="search" id="hq" placeholder="Buscar mundo…" value="${esc(st.q)}"><div class="hchips"><button data-hf="" class="${st.fsys ? '' : 'on'}">Todos <small>${all.length}</small></button>${SYSTEMS.map((x) => { const n = all.filter((t) => (t.system || 'lancer') === x.id).length; return n ? `<button data-hf="${x.id}" class="${st.fsys === x.id ? 'on' : ''}" style="--sc:${x.color}">${x.name} <small>${n}</small></button>` : ''; }).join('')}</div></div>` : '';
    const head = host
      ? `<div class="hsky-head"><div><h1>Para onde agora?</h1><p>Cada estrela é um mundo seu. Escolha uma para atravessar, ou crie um mundo novo.</p></div><div class="hsky-tools">${filter}<button class="primary" data-hnew="1">＋ Criar mundo</button></div></div>`
      : `<div class="hsky-head"><div><h1>Mundo aberto pelo anfitrião</h1><p>Atravesse o portal para entrar na mesa.</p></div></div>`;
    const empty = all.length ? (shown.length ? '' : '<div class="hsky-empty"><p>Nenhum mundo com esse filtro.</p></div>')
      : host ? '<div class="hsky-empty"><p>O céu ainda está vazio.</p><button class="primary big" data-hnew="1">Criar um mundo</button></div>'
        : '<div class="hsky-empty"><p>O anfitrião ainda não abriu nenhum mundo.</p></div>';
    return `${head}<div class="hsky${shown.length > 24 ? ' dense' : ''}"><svg class="hsky-lines${intro}" viewBox="0 0 ${SW} ${SH}" preserveAspectRatio="none" aria-hidden="true">${rts}${asts}</svg>${portal}${stars}</div>${card}${empty}`;
  };
  // ---- sistemas
  const systemsHTML = () => `<div class="hsec-head"><div><h2>Sistemas</h2><p>Os sistemas de jogo que o Omni VTT conhece. Crie um mundo de qualquer um deles.</p></div></div>
    <div class="sgrid">${SYSTEMS.map((x) => { const n = worlds().filter((t) => (t.system || 'lancer') === x.id).length; return `<article class="scard" style="--sc:${x.color}">${sysArt(x)}<div class="sbody"><b>${x.name}</b><small>${x.tag}</small><p>${x.desc}</p>
      <div class="sfoot"><span>${n ? `${n} mundo${n > 1 ? 's' : ''}` : 'nenhum mundo ainda'}</span>${st.info.host ? `<button class="primary" data-hnew="${x.id}">Criar mundo</button>` : ''}</div></div></article>`; }).join('')}</div>`;
  // ---- configurações
  const configHTML = () => `<div class="hsec-head"><div><h2>Configurações</h2><p>Valem para este computador e para todos os mundos.</p></div></div>
    <div class="cgrid">
      <section class="ccard"><h3>Animações e sons</h3><p>Pacotes gratuitos de terceiros. Ficam fora do programa: o anfitrião baixa uma vez e eles valem para todos os mundos que os usam.</p>${jb2aBoxHTML('')}</section>
      <section class="ccard"><h3>Endereço para os jogadores</h3>${(st.info.urls || []).length ? st.info.urls.map((u) => `<code class="url">${esc(u)}${/\/\/26\./.test(u) ? ' <small>← Radmin VPN</small>' : ''}</code>`).join('') : '<p>Nenhuma rede local detectada.</p>'}
        <p>Quem estiver na mesma rede abre esse endereço no navegador. Na primeira vez, o Windows pode pedir para liberar o programa no firewall: permita em redes privadas.</p></section>
      <section class="ccard"><h3>Cartógrafo</h3><p>Editor de mapas que exporta cenas prontas (imagem, grade e paredes) para o Omni. Com o endereço aqui, a aba CENAS da mesa ganha "🗺 Abrir Cartógrafo".</p>
        <label class="hfld"><span>Endereço do Cartógrafo</span><input type="url" id="hcarto" placeholder="http://localhost:5173/" value="${esc(localStorage.getItem(CARTO_KEY) || '')}"></label>
        <p class="hcarto-st">${localStorage.getItem(CARTO_KEY) ? (cartoOrigin(localStorage.getItem(CARTO_KEY)) ? 'Configurado neste computador.' : 'Endereço inválido: use http:// ou https://.') : 'Vale só para este computador.'}</p></section>
      <section class="ccard"><h3>Som e visual</h3>
        <label class="hchk"><input type="checkbox" id="hsound" ${OPT.sound ? 'checked' : ''}><span>Sons dos efeitos</span></label>
        <label class="hfld"><span>Volume</span><input type="range" id="hvol" min="0" max="1" step="0.05" value="${OPT.vol}"></label>
        <p>Dentro de cada mundo, a aba MESA tem as demais opções (câmera, estilo do mapa, logins).</p></section>
      <section class="ccard wide2"><h3>Novidades da versão 3.0</h3><ul class="hnews"><li><b>Marca nova, Noite índigo</b> — logo do portal, cores e letras novas (Unbounded e Figtree, dentro do programa: funciona offline).</li><li><b>Céu de mundos</b> — na tela inicial cada mundo é uma estrela; mundos do mesmo sistema formam constelações; a estrela escolhida acende o portal.</li><li><b>Travessia</b> — entrar num mundo é atravessar o portal (dá para desligar em ? → 🌀 Travessia).</li><li><b>O mapa flutua no céu</b> — o vazio em volta do mapa é um céu estrelado; o editor de mapa tem a opção "Céu" no fundo da cena.</li><li><b>Janelas da mesa na marca</b> — Diretor, paredes, gatilhos, música, luz e clima, atalhos e avisos iguais em todos os sistemas; fichas, chat e HUD continuam com a cara de cada jogo.</li></ul><h3>Novidades da versão 2.3</h3><ul class="hnews"><li><b>🧱 Paredes como no Foundry</b> — barra com os tipos (comum, terreno, invisível, etérea, porta, porta secreta, janela), paredes em qualquer ângulo, arrastar para traçar, pontas arrastáveis, duplo clique abre "Configurar parede" (movimento, visão, luz, direção, porta e estado), botão direito no 🚪 tranca.</li><li><b>⌨ Setas do teclado</b> movem o token selecionado (duas setas = diagonal).</li></ul><h3>Novidades da versão 2.2</h3><ul class="hnews"><li><b>🧱 Paredes, portas e janelas</b> — trace na grade (tecla W): paredes bloqueiam passagem e visão, janelas só a passagem, portas os jogadores abrem com um clique (trancadas, só o Mestre), portas secretas parecem parede.</li><li><b>⚠ Gatilhos e armadilhas</b> — pinte células (tecla K): ao pisar ou ao clicar (alavanca), disparam efeitos, mensagens, pedidos de teste, dano no chat, abrem portas, revelam inimigos, teleportam ou rodam uma sequência do Diretor. Modelos: Fosso, Dardos, Alavanca, Teleporte, Emboscada.</li></ul><h3>Novidades da versão 2.1</h3><ul class="hnews"><li><b>🎬 Modo Diretor</b> — o Mestre monta sequências cinematográficas (música, clima, escuridão, troca de cena, títulos, sons, clarões, tremores, tela preta) e dispara para todos no mesmo instante; ⏹ interrompe a qualquer hora. Modelos prontos: Entrada do chefe, Trovão e Corte de cena.</li></ul><h3>Novidades da versão 2.0</h3><ul class="hnews"><li><b>Névoa de guerra</b> — o Mestre cobre e revela o mapa com pincel ou retângulo (tecla N); os jogadores não veem o que está embaixo.</li><li><b>Desenho no mapa</b> — traço livre, reta, seta, retângulo, círculo e texto, em várias cores, para todos (tecla D).</li><li><b>Trilha sonora</b> — o Mestre envia músicas e todos ouvem a mesma faixa, sincronizada; cada um ajusta o próprio volume.</li><li><b>Mostrar a todos</b> — imagens e notas do Diário abrem na tela de cada jogador (handouts).</li><li><b>Pausar o jogo</b> — trava o movimento dos tokens dos jogadores.</li><li><b>Atalhos</b> — tecla ? mostra todos; relógio da sessão na barra de cima.</li><li><b>Cyberpunk RED</b> — ficha de veículo com cabine, assentos e oficina; NET com arquitetura oculta, ponto de acesso e scan; revisão de regras.</li></ul></section>
      <section class="ccard"><h3>Sobre</h3><p><b>Omni VTT ${st.info?.version || VERSION}</b> — mesa virtual para jogar pela rede local ou internet.</p><p>Animações: JB2A — Jules&amp;Ben’s Animated Assets (CC BY-NC-SA 4.0). Sons: PSFX — Peri’s Sound Effects. Tokens do LANCER: Retrograde Minis.</p></section>
    </div>`;
  // ---- painéis: criar mundo, módulos de um mundo, entrar
  const modRows = (sys, state) => {
    const L = MODULES.filter((m) => !m.sys || m.sys === sys);
    return L.length ? L.map((m) => `<label class="hmod ${(state[m.id] ?? m.def) ? 'on' : ''}"><input type="checkbox" data-hm="${m.id}" ${(state[m.id] ?? m.def) ? 'checked' : ''}><span><b>${esc(m.name)}</b><small>${esc(m.desc)}</small></span></label>`).join('') : '<p class="hempty">Este sistema não tem módulos opcionais: os efeitos já fazem parte dele.</p>';
  };
  const panelHTML = () => {
    const p = st.panel;
    if (!p) return '';
    if (p.k === 'new') {
      return `<div class="hov"><div class="hpanel wide"><header><h3>Novo mundo</h3><button class="hx" data-hclose="1">✕</button></header>
        <label class="hfld"><span>Nome do mundo</span><input id="hwname" maxlength="60" placeholder="Ex.: Campanha de Ferelden" value="${esc(p.name || '')}"></label>
        <h4>Sistema</h4><div class="hsys">${SYSTEMS.map((x) => `<button data-hpick="${x.id}" class="${p.sys === x.id ? 'on' : ''}" style="--sc:${x.color}">${sysArt(x)}<b>${x.name}</b></button>`).join('')}</div>
        ${p.sys === 'dnd' ? `<h4>Edição das regras</h4><div class="hsys ed"><button data-hed="2024" class="${p.ed !== '2014' ? 'on' : ''}"><b>2024</b><small>Livro do Jogador 2024 / SRD 5.2</small></button><button data-hed="2014" class="${p.ed === '2014' ? 'on' : ''}"><b>2014</b><small>Livro do Jogador 2014</small></button></div>` : ''}
        <h4>Módulos ativos</h4><div class="hmods">${modRows(p.sys, p.mods)}</div>
        <footer><button data-hclose="1">Cancelar</button><span class="grow"></span><button data-hcreate="1">Criar mundo</button><button class="primary" data-hcreate="enter">Criar e entrar</button></footer></div></div>`;
    }
    if (p.k === 'mods') {
      const t = worlds().find((x) => x.id === p.id);
      return `<div class="hov"><div class="hpanel"><header><h3>Módulos — ${esc(t?.name || '')}</h3><button class="hx" data-hclose="1">✕</button></header>
        <p class="hp">${esc(sysOf(t?.system).name)}${t?.id === st.info.mesa?.id ? ' · mundo aberto: muda na hora para quem está nele' : ''}</p>
        <div class="hmods">${p.mods ? modRows(t?.system || 'lancer', p.mods) : '<p class="hempty">Carregando…</p>'}</div>
        <footer><button data-hclose="1">Cancelar</button><span class="grow"></span><button class="primary" data-hsavemods="1">Salvar</button></footer></div></div>`;
    }
    // entrar
    const t = st.info.mesa;
    const x = sysOf(t?.system);
    const accs = st.info.accounts || [];
    return `<div class="hov"><form class="hpanel enter" id="lt-enter" autocomplete="off" style="--sc:${x.color}"><header>${sysArt(x)}<div><h3>${esc(t?.name || 'Mundo')}</h3><small>${x.name}${t?.edition ? ` · regras ${t.edition}` : ''}</small></div><button type="button" class="hx" data-hclose="1">✕</button></header>
      ${accs.length ? `<label class="hfld"><span>Quem é você</span><select name="account">${accs.map((a) => `<option value="${a.id}" ${LS('acc') === a.id ? 'selected' : ''}>${esc(a.name)}${a.role === 'gm' ? ' — Mestre' : ''}</option>`).join('')}</select></label>
        <label class="hfld"><span>Senha</span><input name="password" type="password" autocomplete="off"></label><p class="hp">Os logins deste mundo são definidos pelo Mestre.</p>`
      : `<label class="hfld"><span>Seu nome</span><input name="name" type="text" maxlength="32" required value="${esc(LS('name') || '')}"></label>
        <label class="hfld"><span>Sua cor</span><input name="color" type="color" value="${esc(LS('color') || '#4aa3ff')}"></label>
        ${st.info.host ? `<label class="hchk"><input name="gm" type="checkbox" ${LS('gm') === '0' ? '' : 'checked'}><span>Entrar como Mestre</span></label>` : ''}
        <p class="hp">${st.info.host ? 'Este mundo ainda não tem logins: a entrada é livre e só este computador entra como Mestre. Crie logins dentro do mundo, na aba MESA.' : 'Entrada livre: escolha um nome. O Mestre pode exigir login com senha.'}</p>`}
      <div id="loginerr"></div>
      <footer><button type="button" data-hclose="1">Voltar</button><span class="grow"></span><button class="primary big" type="submit">Entrar no mundo</button></footer></form></div>`;
  };
  const draw = () => {
    const tabs = [['worlds', 'Mundos'], ['systems', 'Sistemas'], ['config', 'Configurações']];
    if (!tabs.some(([k]) => k === st.tab)) st.tab = 'worlds';
    root.innerHTML = `<header class="hbar"><div class="hbrand"><img src="logo.png" alt=""><span>OMNI</span><em class="hver">v${st.info?.version || VERSION}</em></div>
        <nav class="htabs">${tabs.map(([k, n]) => `<button data-ht="${k}" class="${st.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>
        <div class="hwho">${st.info.host ? '<span class="hdot"></span>Anfitrião' : '<span class="hdot rem"></span>Jogador na rede'}</div></header>
      <main class="hmain ${st.tab === 'worlds' ? 'hm-sky' : ''} ${st.anim ? 'anim' : ''}">${st.tab === 'systems' ? systemsHTML() : st.tab === 'config' ? configHTML() : skyHTML()}</main>${panelHTML()}`;
    st.anim = false;
    if (st.pop) { $('.hov', home)?.classList.add('pop'); st.pop = false; }
    const q = $('#hq', home);
    if (q && st.focusQ) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); st.focusQ = false; }
    if (st.panel?.k === 'new') $('#hwname', home)?.focus();
  };
  const enter = async (id) => {
    if (st.info.host && id !== st.info.mesa?.id) {
      const r = await api({ action: 'open', id });
      if (!r) return;
      await refresh();
    }
    st.panel = { k: 'enter' };
    st.pop = true;
    draw();
    $('#lt-enter input:not([type=color]):not([type=checkbox])', home)?.focus();
  };
  const openNew = (sys) => { st.pop = true; st.panel = { k: 'new', sys: sys || st.fsys || 'lancer', ed: '2024', mods: {}, name: '' }; draw(); };
  home.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (e.target.classList.contains('hov')) { st.panel = null; return draw(); }
    if (!b) return;
    const d = b.dataset;
    if (d.ht) { st.tab = d.ht; LS('htab', d.ht); st.panel = null; st.anim = true; return draw(); }
    if (d.hf != null) { st.fsys = d.hf; return draw(); }
    if (d.hstar) { st.sel = d.hstar; return draw(); }
    if (d.hclose) { st.panel = null; return draw(); }
    if (d.hnew) { st.tab = 'worlds'; return openNew(d.hnew === '1' ? '' : d.hnew); }
    if (d.hpick) { st.panel.name = $('#hwname', home)?.value || ''; st.panel.sys = d.hpick; st.panel.mods = {}; return draw(); }
    if (d.hed) { st.panel.name = $('#hwname', home)?.value || ''; st.panel.ed = d.hed; return draw(); }
    if (d.hcreate) {
      const p = st.panel;
      const name = ($('#hwname', home)?.value || '').trim();
      if (!name) { toast('Dê um nome ao mundo', 'err'); return $('#hwname', home)?.focus(); }
      const mods = Object.fromEntries(MODULES.filter((m) => !m.sys || m.sys === p.sys).map((m) => [m.id, p.mods[m.id] ?? m.def]));
      const r = await api({ action: 'create', name, system: p.sys, edition: p.sys === 'dnd' ? p.ed : undefined, modules: mods });
      if (!r) return;
      st.panel = null;
      if (r.created) st.sel = r.created; // a estrela nova é a escolhida
      await refresh();
      toast(`Mundo "${name}" criado`);
      if (d.hcreate === 'enter' && r.created) return enter(r.created);
      return;
    }
    if (d.henter) return enter(d.henter);
    if (d.hmods) {
      st.panel = { k: 'mods', id: d.hmods, mods: null };
      st.pop = true;
      draw();
      const r = await api({ action: 'modget', id: d.hmods });
      if (st.panel?.id === d.hmods) { st.panel.mods = (r && r.modules) || {}; draw(); }
      return;
    }
    if (d.hsavemods) {
      const r = await api({ action: 'modules', id: st.panel.id, modules: st.panel.mods || {} });
      if (r) { toast('Módulos salvos'); st.panel = null; await refresh(); }
      return;
    }
    if (d.hren) {
      const t = worlds().find((x) => x.id === d.hren);
      const n = prompt('Novo nome do mundo:', t?.name || '');
      if (n && (await api({ action: 'rename', id: d.hren, name: n }))) refresh();
      return;
    }
    if (d.hdel) {
      const t = worlds().find((x) => x.id === d.hdel);
      if (confirm(`Apagar o mundo "${t?.name}"? Ele sai da lista e vai para a pasta data/mesas_apagadas (dá para recuperar).`) && (await api({ action: 'delete', id: d.hdel }))) refresh();
    }
  });
  home.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.hm && st.panel) { st.panel.mods = { ...(st.panel.mods || {}), [t.dataset.hm]: t.checked }; t.closest('.hmod')?.classList.toggle('on', t.checked); return; }
    if (t.id === 'hsound') { OPT.sound = t.checked; saveOpt(); }
    if (t.id === 'hvol') { OPT.vol = +t.value; saveOpt(); sfx('laser'); }
    if (t.id === 'hcarto') {
      const v = t.value.trim(), ok = !v || cartoOrigin(v);
      if (ok) { if (v) localStorage.setItem(CARTO_KEY, v); else localStorage.removeItem(CARTO_KEY); }
      const p = t.closest('.ccard')?.querySelector('.hcarto-st');
      if (p) p.textContent = !v ? 'Vale só para este computador.' : ok ? 'Salvo neste computador.' : 'Endereço inválido: use http:// ou https://. Não foi salvo.';
    }
  });
  home.addEventListener('input', (e) => {
    if (e.target.id === 'hq') { st.q = e.target.value; st.focusQ = true; draw(); }
    if (e.target.id === 'hwname' && st.panel) st.panel.name = e.target.value;
  });
  home.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const t = st.info.mesa;
    LS('system', t?.system || 'lancer');
    const err = $('#loginerr', home);
    if (err) err.textContent = '';
    if (f.account) {
      LS('acc', f.account.value);
      portalStart($('.hportal', home)); // travessia: cobre a entrada, não espera por ela
      return connect({ account: f.account.value, password: f.password.value });
    }
    const name = f.name.value.trim();
    if (!name) return;
    if (!LS('id')) LS('id', randomId());
    LS('name', name); LS('color', f.color.value); LS('gm', f.gm?.checked ? '1' : '0');
    portalStart($('.hportal', home));
    connect({ id: LS('id'), name, color: f.color.value, gm: !!f.gm?.checked });
  });
  home.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.panel) { st.panel = null; draw(); } });
  // duplo clique entra só no mundo que já está aberto: abrir outro leva todos os conectados junto (isso fica no botão do cartão)
  home.addEventListener('pointerover', (e) => {
    const b = e.target.closest?.('[data-hstar]'), id = b?.dataset.hstar;
    for (const g of home.querySelectorAll('.ast')) g.classList.toggle('hov', g.dataset.ast === id);
  });
  home.addEventListener('dblclick', (e) => { const b = e.target.closest('[data-hstar]'); if (b && (!st.info.host || b.dataset.hstar === st.info.mesa?.id)) enter(b.dataset.hstar); });
  let rsz = 0;
  addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { if (!home.classList.contains('hidden') && st.tab === 'worlds' && !st.panel) draw(); }, 150); });
  document.title = 'Omni VTT';
  // a tela inicial é a marca (Noite índigo): sem o tema de nenhum sistema até entrar num mundo
  for (const c of [...document.body.classList]) if (c.startsWith('sys-') || c === 'theme-cosmic') document.body.classList.remove(c);
  skyLoop(home, () => st.tab === 'worlds');
  refresh();
}

/** Céu animado atrás da tela inicial: deriva lenta (~20 quadros/s) na aba Mundos; parado nas outras abas,
 *  com "reduzir movimento" do sistema, com a aba do navegador escondida ou fora da tela inicial. */
function skyLoop(home, animated) {
  const cv = $('.hsky-bg', home), cx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let last = -1e9, painted = '', mx = 0, my = 0;
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  const frame = (t) => {
    requestAnimationFrame(frame);
    if (home.classList.contains('hidden') || document.hidden) return;
    const dpr = devicePixelRatio || 1, w = innerWidth, h = innerHeight, anim = animated() && !still.matches;
    const key = `${w}x${h}@${dpr}`;
    if (!anim && painted === key) return;
    if (anim && t - last < 50) return;
    last = t;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky(cx, w, h, 7, anim ? t : 0, anim ? -mx : 0, anim ? -my : 0);
    painted = anim ? '' : key;
  };
  requestAnimationFrame(frame);
}

// --------------------------------------------------------------- diário
function initJournal() {
  const el = $('#tab-journal');
  let cur = null, timer = null;
  const mine = (n) => n.owner === S.me.id;
  const when = (ts) => new Date(ts).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const rowHTML = (n) => `<div class="jn" data-id="${n.id}"><i style="background:${esc(n.color || '#4aa3ff')}"></i><div class="an"><b>${esc(n.title)}</b><small>${mine(n) ? '' : esc(n.author) + ' · '}${when(n.ts)}${n.shared && mine(n) ? ' · <em>compartilhada</em>' : ''}</small></div></div>`;
  const draw = () => {
    const notes = Object.values(S.world.journal || {}).sort((a, b) => b.ts - a.ts);
    const n = notes.find((x) => x.id === cur);
    if (!n) {
      cur = null;
      const my = notes.filter(mine), sh = notes.filter((x) => !mine(x));
      el.innerHTML = `<div class="row"><button data-cmd="new" class="primary">+ Nova nota</button></div>
        <h4>MINHAS NOTAS</h4>${my.map(rowHTML).join('') || '<p class="empty">— nenhuma —</p>'}
        <h4>COMPARTILHADAS COM A MESA</h4>${sh.map(rowHTML).join('') || '<p class="empty">— nenhuma —</p>'}
        <p class="hint">Suas notas são só suas até você marcar “Compartilhar com a mesa”. Nem o Mestre vê as notas privadas dos jogadores.</p>`;
    } else if (mine(n)) {
      el.innerHTML = `<div class="row"><button data-cmd="back">‹ notas</button><span class="grow"></span><label class="chk"><input type="checkbox" id="jshared" ${n.shared ? 'checked' : ''}><span>Compartilhar com a mesa</span></label><button class="x" data-cmd="del" title="Apagar nota">✕</button></div>
        <input type="text" id="jtitle" maxlength="80" value="${esc(n.title)}" placeholder="Título">
        <div class="row wrap jimg">${n.img ? `<img src="${esc(n.img)}" alt="" class="jthumb">` : ''}<button data-cmd="jimg">${n.img ? 'Trocar imagem' : '🖼 Pôr imagem'}</button>${n.img ? '<button data-cmd="jnoimg" class="ghost">Tirar</button>' : ''}${isGM() ? '<span class="grow"></span><button data-cmd="jshow" class="primary" title="Abre esta nota (imagem e texto) na tela de todos">👁 Mostrar a todos</button>' : ''}</div>
        <textarea id="jtext" maxlength="20000" placeholder="Escreva aqui…">${esc(n.text)}</textarea>
        <p class="hint" id="jstate">Salva sozinho enquanto você escreve.</p>`;
    } else {
      el.innerHTML = `<div class="row"><button data-cmd="back">‹ notas</button><span class="grow"></span>${isGM() ? '<button class="x" data-cmd="del" title="Apagar nota compartilhada">✕</button>' : ''}</div>
        <h4 style="color:${esc(n.color || '#4aa3ff')}">${esc(n.title)}</h4><p class="hint">${esc(n.author)} · ${when(n.ts)}</p>${n.img ? `<img src="${esc(n.img)}" alt="" class="jthumb big" data-cmd="jview">` : ''}${isGM() ? '<div class="row"><button data-cmd="jshow" class="primary">👁 Mostrar a todos</button></div>' : ''}<div class="jread">${esc(n.text)}</div>`;
    }
  };
  const save = () => {
    clearTimeout(timer);
    if (!cur || !$('#jtitle')) return;
    send('journal.set', { id: cur, title: $('#jtitle').value, text: $('#jtext').value, shared: $('#jshared').checked, img: S.world.journal[cur]?.img || '' });
    const st = $('#jstate');
    if (st) st.textContent = 'Salvo às ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };
  el.oninput = (e) => {
    if (e.target.id === 'jtitle' || e.target.id === 'jtext') { clearTimeout(timer); timer = setTimeout(save, 700); }
  };
  el.onchange = (e) => { if (e.target.id === 'jshared') save(); };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    const row = e.target.closest('.jn');
    if (b?.dataset.cmd === 'new') return send('journal.set', { title: 'Nova nota', text: '', shared: false });
    if (b?.dataset.cmd === 'back') { save(); cur = null; return draw(); }
    if (b?.dataset.cmd === 'jimg') {
      pickFile('image/png,image/jpeg,image/webp,image/gif').then(uploadImage).then((url) => { if (url && S.world.journal[cur]) { S.world.journal[cur].img = url; save(); draw(); } });
      return;
    }
    if (b?.dataset.cmd === 'jnoimg') { if (S.world.journal[cur]) { S.world.journal[cur].img = ''; save(); draw(); } return; }
    if (b?.dataset.cmd === 'jshow' || e.target.dataset.cmd === 'jview') {
      const n = S.world.journal[cur];
      if (!n) return;
      if (e.target.dataset.cmd === 'jview' && !isGM()) return emit('show', { title: n.title, img: n.img, text: '', by: n.author });
      if ($('#jtitle')) save();
      return send('show', { title: n.title, img: n.img || '', text: $('#jtext')?.value ?? n.text });
    }
    if (b?.dataset.cmd === 'del') {
      const n = S.world.journal[cur];
      if (n && confirm(`Apagar a nota "${n.title}"?`)) { clearTimeout(timer); send('journal.delete', { id: cur }); cur = null; }
      return;
    }
    if (row) { cur = row.dataset.id; draw(); }
  };
  on('journal', () => {
    const n = S.world.journal?.[cur];
    // não redesenha por cima de quem está digitando a própria nota
    if (n && mine(n) && el.contains(document.activeElement) && document.activeElement.id !== 'jshared') return;
    draw();
  });
  on('journalCreated', (id) => { cur = id; draw(); $('#jtitle')?.select(); });
  on('reset', () => { cur = null; draw(); });
}

function initTabs() {
  $('#tabs').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    for (const x of $$('#tabs button')) x.classList.toggle('on', x === b);
    for (const s of $$('#side section')) s.classList.toggle('on', s.id === 'tab-' + b.dataset.tab);
    b.classList.remove('unread');
    $('#tabtitle').textContent = (b.title || b.textContent).split(':')[0].toUpperCase();
    if (b.dataset.tab === 'chat') $('#chatlog').scrollTop = $('#chatlog').scrollHeight;
  };
}

// ------------------------------------------------- câmera na tela e painel lateral
const SVG = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
/** Botões de câmera por cima do mapa: aproximar, afastar, 100%, mapa inteiro e meu token (essenciais no toque). */
function initCamCtl() {
  const el = document.createElement('div');
  el.id = 'camctl';
  el.innerHTML = `<button data-cam="in" title="Aproximar (roda do mouse, tecla + ou pinça)">${SVG('<path d="M12 5v14M5 12h14"/>')}</button>
    <button data-cam="z100" class="zl" title="Zoom atual — clique para 100%">100%</button>
    <button data-cam="out" title="Afastar (roda do mouse, tecla − ou pinça)">${SVG('<path d="M5 12h14"/>')}</button><hr>
    <button data-cam="fit" title="Ver o mapa inteiro (F)">${SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')}</button>
    <button data-cam="mine" title="Centralizar no meu token ou no selecionado (H)">${SVG('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>')}</button>`;
  document.body.append(el);
  const upd = () => {
    const z = el.querySelector('.zl');
    if (z) z.textContent = `${Math.round(V.cam.z * 100)}%`;
    el.classList.toggle('hidden', !S.world || !viewScene());
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const c = b.dataset.cam;
    if (c === 'in') zoomBy(1.25);
    else if (c === 'out') zoomBy(0.8);
    else if (c === 'z100') zoomTo(1);
    else if (c === 'fit') fitCamera();
    else if (c === 'mine' && !focusMine()) toast('Você não tem token nesta cena', 'err');
    upd();
  };
  for (const ev of ['cam', 'reset', 'scenes']) on(ev, upd);
  upd();
}
/** Abre/fecha o painel da direita. No computador ele recolhe (o mapa ganha a tela); em tablet e celular vira gaveta. */
function initSideToggle() {
  const b = document.createElement('button');
  b.id = 'sidetog';
  document.body.append(b);
  const mq = matchMedia('(max-width: 900px)');
  let closed = false;
  try { closed = localStorage.getItem('lvtt.side') === 'closed'; } catch { /* sem armazenamento */ }
  const isOpen = () => (mq.matches ? document.body.classList.contains('side-open') : !closed);
  const apply = () => {
    document.body.classList.toggle('side-closed', !mq.matches && closed);
    if (!mq.matches) document.body.classList.remove('side-open');
    const open = isOpen();
    b.innerHTML = open ? SVG('<path d="M6 6l12 12M18 6L6 18"/>') : SVG('<path d="M4 6h16M4 12h16M4 18h10"/>');
    b.title = open ? 'Esconder o painel (chat, fichas, combate)' : 'Mostrar o painel (chat, fichas, combate)';
    if (open) b.classList.remove('unread');
  };
  b.onclick = () => {
    if (mq.matches) document.body.classList.toggle('side-open');
    else { closed = !closed; try { localStorage.setItem('lvtt.side', closed ? 'closed' : 'open'); } catch { /* sem armazenamento */ } }
    apply();
  };
  mq.addEventListener?.('change', apply);
  // no celular, tocar no mapa fecha a gaveta
  $('#stage').addEventListener('pointerdown', () => { if (mq.matches && document.body.classList.contains('side-open')) { document.body.classList.remove('side-open'); apply(); } });
  // mensagem nova com o painel fechado: aviso no botão
  on('chat', () => { if (!isOpen()) b.classList.add('unread'); });
  // abrir uma aba pelo atalho/menu com o painel fechado no celular: abre a gaveta
  on('openSide', () => { if (!isOpen()) b.click(); });
  apply();
}

/** Barra de turnos em cima do mapa (D&D): a ordem de iniciativa e de quem é a vez, para todos. */
function initTurnBar() {
  const el = document.createElement('div');
  el.id = 'turnbar';
  el.className = 'hidden';
  document.body.append(el);
  const draw = () => {
    const html = S.world && isDND() ? dndTurnBarHTML() : S.world && isDA() ? daTurnBarHTML() : '';
    el.innerHTML = html;
    el.classList.toggle('hidden', !html);
    // mantém a vez à vista quando a fila é maior que a tela
    el.querySelector('.tb-chip.cur')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  };
  el.onclick = (e) => {
    if (isDND() && dndTurnBarClick(e)) return;
    if (isDA() && daTurnBarClick(e)) return;
    const b = e.target.closest('[data-tbtok]');
    if (b) focusToken(b.dataset.tbtok);
  };
  for (const ev of ['combat', 'reset', 'tokens', 'actors', 'actor', 'scenes']) on(ev, draw);
}

export function initUI() {
  initShadowOps();
  initCPR();
  initDND();
  initDA();
  initLancer();
  initTable2();
  initHome(); initJournal(); initLogin(); initTools(); initEditor(); initTpl(); initExtras(); initHud(); initTabs(); initChat(); initCombat(); initActors(); initScenes(); initTable();
  initCamCtl(); initSideToggle(); initTurnBar();
}

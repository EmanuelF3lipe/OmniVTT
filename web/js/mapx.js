// Mapa vivo (2.2): painel de paredes/portas/janelas (tecla W) e editor de gatilhos e armadilhas (tecla K),
// a janela "faça o teste" que a armadilha abre para o jogador e o aviso ao Mestre. Servidor: src/map.rs.
import { S, on, send, isGM, viewScene } from './net.js';
import { V, redraw, wallAt, startCalib, stopCalib, mapImgInfo } from './iso.js';
import { cellPx, fitDims, calibrate } from './mapcal.js';
import { SNDS, DEF } from './director.js';
import { $, esc, toast, pickFile, uploadImage } from './util.js';

const AK = [['fx', '✨', 'Efeito'], ['msg', '💬', 'Mensagem'], ['roll', '🎲', 'Pedir teste'], ['dmg', '💥', 'Dano'], ['door', '🚪', 'Porta'], ['reveal', '👁', 'Revelar tokens'], ['tp', '🌀', 'Teleporte'], ['seq', '🎬', 'Sequência']];
const FXK = [['sfx', '🔊 Som'], ['title', '🏷 Título'], ['flash', '⚡ Clarão'], ['shake', '💥 Tremor'], ['black', '⬛ Tela preta']];
const TO_ALL = [['all', 'Todos'], ['owner', 'Quem ativou'], ['gm', 'Só o Mestre']];
const ADEF = {
  fx: { to: 'all', step: { k: 'sfx', ...DEF.sfx } }, msg: { to: 'owner', text: '' }, roll: { to: 'owner', label: 'Teste de resistência', f: '1d20' },
  dmg: { to: 'all', label: 'Dano', f: '2d6' }, door: { wall: '', op: 'toggle' }, reveal: { tokens: [] }, tp: { x: 0, y: 0 }, seq: { id: '' },
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const firstDoor = (sc) => Object.entries(sc.walls || {}).find(([, w]) => w.door && w.door !== 'none')?.[0] || '';
const TPL = {
  pit: () => ({ name: 'Fosso', icon: '🕳', mode: 'enter', stop: true, once: true, acts: [
    { k: 'fx', to: 'all', step: { k: 'shake', i: 0.8, ms: 700 } }, { k: 'fx', to: 'all', step: { k: 'sfx', snd: 'boom', url: '', vol: 0.8 } },
    { k: 'msg', to: 'owner', text: 'O chão cede sob os seus pés!' }, { k: 'roll', to: 'owner', label: 'Teste para se agarrar na borda', f: '1d20' },
    { k: 'dmg', to: 'all', label: 'Queda', f: '2d6' }] }),
  darts: () => ({ name: 'Dardos envenenados', icon: '🎯', mode: 'enter', stop: false, once: true, acts: [
    { k: 'fx', to: 'all', step: { k: 'sfx', snd: 'whoosh', url: '', vol: 0.8 } }, { k: 'msg', to: 'owner', text: 'Clique! Dardos saem das paredes!' },
    { k: 'roll', to: 'owner', label: 'Teste de resistência', f: '1d20' }, { k: 'dmg', to: 'all', label: 'Dardos', f: '1d4+2' }] }),
  lever: (sc) => ({ name: 'Alavanca', icon: '🕹', mode: 'click', vis: true, once: false, acts: [
    { k: 'fx', to: 'all', step: { k: 'sfx', snd: 'gong', url: '', vol: 0.6 } }, { k: 'door', wall: firstDoor(sc), op: 'toggle' }] }),
  portal: () => ({ name: 'Teleporte', icon: '✨', mode: 'enter', vis: true, once: false, acts: [
    { k: 'fx', to: 'all', step: { k: 'flash', color: '#b48cff', ms: 600 } }, { k: 'tp', x: 0, y: 0 }] }),
  ambush: (sc) => ({ name: 'Emboscada', icon: '👹', mode: 'enter', once: true, acts: [
    { k: 'reveal', tokens: Object.values(sc.tokens).filter((t) => t.hidden).map((t) => t.id).slice(0, 20) },
    { k: 'fx', to: 'all', step: { k: 'title', text: 'EMBOSCADA!', sub: 'ROLEM A INICIATIVA', ms: 2600 } }, { k: 'fx', to: 'all', step: { k: 'shake', i: 0.5, ms: 500 } }] }),
};
const opt = (list, cur) => list.map(([v, n]) => `<option value="${esc(String(v))}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(n)}</option>`).join('');
const tokName = (sc, id) => { const t = sc.tokens[id]; return t ? S.world.actors[t.actor]?.name || t.name || '?' : '?'; };

// ============================================================== configurar mapa
// Painel "🗺 Configurar mapa" (Mestre): imagem, quadrado em px, deslocamento da grade e tamanho da cena, ao vivo,
// e a calibração por caixa (mapcal.js). Abre por emit('mapcfg', {scene, calib}).
function mapCfgPanel() {
  const el = document.createElement('div');
  el.id = 'mapcfg'; el.className = 'panel hidden';
  document.body.append(el);
  let sid = null, open = false, pendingUrl = null, wantCalib = false, sendT = 0;
  let pending = null; // mudanças de imagem ainda não enviadas: {url, cell?, x?, y?} — sobrevivem a ecos atrasados do servidor
  const scene = () => (sid && S.world?.scenes[sid]) || null;
  const info = (sc) => (sc?.img?.url ? mapImgInfo(sc.img.url) : null);
  const ready = (sc) => !!info(sc)?.ready;
  const draw = () => {
    const sc = scene();
    const show = open && !!sc && isGM();
    el.classList.toggle('hidden', !show);
    if (!show) return;
    if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // não atrapalha quem digita
    const im = sc.img, inf = info(sc), ok = ready(sc), cell = im?.url ? +im.cell || 0 : 0;
    const eff = ok ? cellPx(im, sc.w, inf.w) : 0;
    el.innerHTML = `<div class="mhead"><h3>🗺 Configurar mapa</h3><button class="x" data-mc="close" title="Fechar">✕</button></div>
      <p class="hint">Cena <b>${esc(sc.name)}</b> · ${sc.w} × ${sc.h} quadrados</p>
      <h4>Imagem</h4>
      <div class="row"><button data-mc="img">${im?.url ? 'Trocar imagem' : 'Enviar imagem'}</button>${im?.url ? '<button data-mc="noimg" class="danger">Remover</button>' : ''}</div>
      ${im?.url ? `<p class="hint">${ok ? `${inf.w} × ${inf.h} px · quadrado efetivo ${Math.round(eff * 100) / 100} px` : 'Carregando a imagem…'}</p>
      <div class="row"><button data-mc="calib" class="primary" ${ok ? '' : 'disabled'}>🎯 Calibrar grade</button></div>
      <p class="hint">Arraste uma caixa em volta de <b>um</b> quadrado desenhado no mapa: o tamanho, o deslocamento e o número de quadrados saem sozinhos. Esc cancela.</p>
      <h4>Grade</h4>
      <div class="mcrow"><span>Quadrado</span><button data-nudge="cell:-1" title="Diminuir (Shift: ¼ px)">−</button><input type="number" step="0.25" min="0" data-f="cell" value="${cell}"><button data-nudge="cell:1" title="Aumentar (Shift: ¼ px)">+</button><small>px · 0 = esticar</small></div>
      <div class="mcrow"><span>Desloc. X</span><button data-nudge="x:-1" title="Esquerda (Shift: ¼ px)">←</button><input type="number" step="0.25" data-f="x" value="${+im.x || 0}"><button data-nudge="x:1" title="Direita (Shift: ¼ px)">→</button><small>px</small></div>
      <div class="mcrow"><span>Desloc. Y</span><button data-nudge="y:-1" title="Cima (Shift: ¼ px)">↑</button><input type="number" step="0.25" data-f="y" value="${+im.y || 0}"><button data-nudge="y:1" title="Baixo (Shift: ¼ px)">↓</button><small>px</small></div>
      <p class="hint">As setas empurram 1 px; com Shift, ¼ de pixel.</p>` : '<p class="hint">Sem imagem: o chão é desenhado com os blocos do Editor de mapa. Envie um PNG/JPG visto de cima para usar como chão.</p>'}
      <h4>Tamanho da cena</h4>
      <div class="mcrow"><span>Largura</span><input type="number" min="4" max="100" data-d="w" value="${sc.w}"><span>Altura</span><input type="number" min="4" max="100" data-d="h" value="${sc.h}"></div>
      <div class="row"><button data-mc="apply">Aplicar tamanho</button>${im?.url ? `<button data-mc="fit" ${ok ? '' : 'disabled'} title="Quantos quadrados inteiros cabem na imagem">Encaixar na imagem</button>` : ''}</div>
      <p class="hint">Até 100 × 100. Diminuir a cena tira do mapa o que ficar de fora.</p>`;
  };
  // mudanças de quadrado/deslocamento: aparecem na hora para o Mestre e vão para a mesa depois de 150 ms.
  // O que ainda não foi enviado fica em `pending` (um eco atrasado do servidor não pode desfazer o que foi digitado depois).
  const cancelSend = () => { clearTimeout(sendT); pending = null; };
  const setImg = (patch) => {
    const sc = scene();
    if (!sc?.img?.url) return;
    pending = { ...(pending?.url === sc.img.url ? pending : {}), url: sc.img.url, ...patch };
    Object.assign(sc.img, patch);
    redraw();
    clearTimeout(sendT);
    const id = sc.id;
    sendT = setTimeout(() => {
      const s2 = S.world?.scenes[id], p = pending;
      pending = null;
      if (!p || !s2?.img?.url || s2.img.url !== p.url) return; // a imagem foi removida ou trocada nesse meio-tempo
      send('scene.update', { id, patch: { img: { url: p.url, cell: +s2.img.cell || 0, x: +s2.img.x || 0, y: +s2.img.y || 0, ...p } } });
    }, 150);
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  const calibrateNow = () => {
    const sc = scene();
    if (!ready(sc)) { wantCalib = true; return; }
    wantCalib = false;
    toast('Arraste uma caixa em volta de um quadrado do mapa');
    startCalib((box) => {
      const s2 = scene(), inf = info(s2);
      if (!s2 || !inf?.ready || viewScene()?.id !== s2.id) return; // a caixa foi desenhada noutra cena
      const r = calibrate(s2.img, s2.w, box, inf.w, inf.h);
      if (!r) { toast('Arraste em volta de um quadrado inteiro do mapa (a caixa ficou pequena demais)', 'err'); return; }
      cancelSend();
      Object.assign(s2.img, { cell: r.cell, x: r.x, y: r.y });
      send('scene.update', { id: s2.id, patch: { img: { url: s2.img.url, cell: r.cell, x: r.x, y: r.y } } });
      if (r.w !== s2.w || r.h !== s2.h) send('scene.resize', { id: s2.id, w: r.w, h: r.h });
      toast(`Grade calibrada: ${r.w} × ${r.h} quadrados de ${r.cell} px`);
      redraw(); draw();
    });
  };
  el.onclick = async (e) => {
    const b = e.target.closest('button'), sc = scene();
    if (!b || !sc) return;
    const d = b.dataset;
    if (d.mc === 'close') { open = false; stopCalib(); draw(); }
    else if (d.mc === 'img') {
      const url = await uploadImage(await pickFile('image/png,image/jpeg,image/webp'));
      if (url) { cancelSend(); send('scene.update', { id: sc.id, patch: { img: { url, cell: 0, x: 0, y: 0 } } }); wantCalib = true; }
    } else if (d.mc === 'noimg') { cancelSend(); send('scene.update', { id: sc.id, patch: { img: null } }); }
    else if (d.mc === 'calib') calibrateNow();
    else if (d.mc === 'apply') send('scene.resize', { id: sc.id, w: +el.querySelector('[data-d=w]').value || sc.w, h: +el.querySelector('[data-d=h]').value || sc.h });
    else if (d.mc === 'fit') {
      const inf = info(sc);
      if (!inf?.ready) return toast('A imagem ainda está carregando', 'err');
      const im = sc.img, c = cellPx(im, sc.w, inf.w);
      const r = fitDims(inf.w, inf.h, c, +im.x || 0, +im.y || 0);
      if (!(+im.cell > 0)) setImg({ cell: r2(c) }); // fixa o quadrado atual para a imagem não reesticar
      send('scene.resize', { id: sc.id, w: r.w, h: r.h });
    } else if (d.nudge) {
      const [k, dir] = d.nudge.split(':'), step = (e.shiftKey ? 0.25 : 1) * +dir, im = sc.img, inf = info(sc);
      if (k === 'cell') { const base = +im.cell > 0 ? +im.cell : inf?.ready ? cellPx(im, sc.w, inf.w) : 0; setImg({ cell: Math.max(1, r2(base + step)) }); }
      else setImg({ [k]: r2((+im[k] || 0) + step) });
      const inp = el.querySelector(`[data-f="${k}"]`);
      if (inp) inp.value = sc.img[k];
    }
  };
  el.oninput = (e) => {
    const f = e.target.dataset.f;
    if (f) setImg({ [f]: Math.max(f === 'cell' ? 0 : -1e6, +e.target.value || 0) });
  };
  el.onchange = () => draw();
  el.onkeydown = (e) => { if (e.key === 'Enter' && e.target.dataset.d) el.querySelector('[data-mc=apply]').click(); };
  on('mapcfg', (o) => { sid = o.scene; open = true; if (o.calib) wantCalib = true; draw(); if (wantCalib) calibrateNow(); });
  on('mapcfg:pending', (url) => { pendingUrl = url; });
  on('scenes', () => {
    const cur = scene();
    if (pending && cur?.img?.url === pending.url) { const { url, ...rest } = pending; void url; Object.assign(cur.img, rest); } // reaplica sobre o eco
    if (V.calib && (!open || viewScene()?.id !== sid)) stopCalib(); // trocou de cena: a calibração era da outra
    if (pendingUrl) { const sc = viewScene(); if (sc?.img?.url === pendingUrl) { pendingUrl = null; sid = sc.id; open = true; wantCalib = true; } }
    if (open && sid && !S.world.scenes[sid]) { open = false; if (V.calib) stopCalib(); }
    draw();
    if (open && wantCalib && ready(scene())) calibrateNow();
  });
  on('mapimg', () => { draw(); if (open && wantCalib && ready(scene())) calibrateNow(); });
  on('reset', draw);
  on('calibcancel', () => toast('Calibração cancelada'));
}

// ============================================================== paredes
// Barra de ferramentas de parede igual à do Foundry (selecionar + um botão por tipo + fechar portas + limpar)
// e a janela "Configurar parede" (duplo clique numa parede).
const WTOOLS = [
  ['select', '⬚', 'Selecionar paredes', 'Clique numa parede para selecionar (Shift soma). Arraste as pontas amarelas para mover. Del apaga. Duplo clique configura.'],
  ['wall', '🧱', 'Parede comum', 'Bloqueia movimento, visão e luz.'],
  ['terrain', '🌿', 'Parede de terreno', 'Visão e luz limitadas: só bloqueia quando há duas no caminho (mato alto, prateleiras).'],
  ['invisible', '👻', 'Parede invisível', 'Bloqueia só o movimento; os jogadores nem a veem (borda do penhasco, campo de força).'],
  ['ethereal', '🌫', 'Parede etérea', 'Bloqueia só a visão e a luz; dá para atravessar (cortina, fumaça densa).'],
  ['door', '🚪', 'Porta', 'Os jogadores abrem e fecham clicando no 🚪. Botão direito no 🚪 (Mestre) tranca.'],
  ['secret', '🕵', 'Porta secreta', 'Para os jogadores é uma parede comum até você abrir.'],
  ['window', '🪟', 'Janela', 'Bloqueia o movimento e deixa ver e passar luz.'],
];
// restrições padrão de cada tipo (iguais às do servidor, src/map.rs PRESETS): movimento, visão, luz, porta
const WPRE = { wall: ['normal', 'normal', 'normal', 'none'], terrain: ['normal', 'limited', 'limited', 'none'], invisible: ['normal', 'none', 'none', 'none'], ethereal: ['none', 'normal', 'normal', 'none'], door: ['normal', 'normal', 'normal', 'door'], secret: ['normal', 'normal', 'normal', 'secret'], window: ['normal', 'none', 'none', 'none'] };
const RS = [['normal', 'Normal'], ['limited', 'Limitada'], ['none', 'Nenhuma']];
function wallPanel() {
  const bar = document.createElement('div');
  bar.id = 'wallbar'; bar.className = 'hidden';
  const hint = document.createElement('div');
  hint.id = 'wallhint'; hint.className = 'hidden';
  document.body.append(bar, hint);
  const draw = () => {
    const show = V.tool === 'wall' && isGM();
    bar.classList.toggle('hidden', !show);
    hint.classList.toggle('hidden', !show);
    if (!show) return;
    const sc = viewScene();
    if (!sc) return;
    const walls = Object.values(sc.walls || {});
    bar.innerHTML = `${WTOOLS.map(([k, i, n, d]) => `<button data-wk="${k}" class="${V.wallK === k ? 'on' : ''}" title="${esc(n)} — ${esc(d)}">${i}</button>`).join('')}
      <hr><button data-wx="closeall" title="Fechar todas as portas abertas">⊠</button><button data-wx="clear" title="Apagar todas as paredes da cena">🗑</button><button data-wx="plvis" class="${sc.walls_vis ? 'on' : ''}" title="Jogadores veem as paredes nesta cena (${sc.walls_vis ? 'ligado' : 'desligado'}). Desligado, como no Foundry: só os ícones de porta aparecem — use em mapas com imagem. Ligue em cenas montadas só com blocos.">👁</button>
      ${sc.vision?.on ? '' : '<button data-wx="vis" class="warn" title="As paredes só escondem o outro lado com a visão dinâmica ligada — clique para ligar">💡</button>'}`;
    const t = WTOOLS.find((x) => x[0] === V.wallK) || WTOOLS[0];
    const sel = V.wallSel.filter((id) => sc.walls?.[id]);
    hint.innerHTML = `<b>${t[1]} ${esc(t[2])}</b> <span>${esc(t[3])}</span>
      ${V.wallK !== 'select' ? '<small>Arraste para traçar um trecho · clique a clique faz uma corrente (Ctrl ao soltar também) · clique no mesmo ponto, botão direito ou Esc termina · Shift: sem encaixe · encaixa nos cantos e meios da grade</small>' : ''}
      <small>Os tokens esbarram nas paredes (você também); Alt ao soltar o token atravessa. Fora desta ferramenta as paredes ficam escondidas (só os ícones de porta), ${sc.walls_vis ? 'mas nesta cena os jogadores veem as paredes (👁 ligado)' : 'e os jogadores nunca as veem (👁 liga)'}.</small>
      <small>${walls.length} parede(s) · ${walls.filter((w) => w.door && w.door !== 'none').length} porta(s)${sel.length ? ` · <b>${sel.length} selecionada(s)</b> — <a href="#" data-wx="cfg">configurar</a> · <a href="#" data-wx="del">apagar</a>` : ''}</small>`;
  };
  const act = (e) => {
    const b = e.target.closest('button, a'), sc = viewScene();
    if (!b || !sc) return;
    e.preventDefault();
    const d = b.dataset;
    if (d.wk) { V.wallK = d.wk; V.wallChain = null; draw(); redraw(); }
    else if (d.wx === 'closeall') send('wall.closeall', { scene: sc.id });
    else if (d.wx === 'plvis') send('scene.update', { id: sc.id, patch: { walls_vis: !sc.walls_vis } });
    else if (d.wx === 'clear' && confirm('Apagar todas as paredes, portas e janelas desta cena?')) { send('wall.delete', { scene: sc.id, all: true }); V.wallSel = []; }
    else if (d.wx === 'vis') send('scene.update', { id: sc.id, patch: { vision: { dark: 0, wall: 2, range: 40, ...(sc.vision || {}), on: true } } });
    else if (d.wx === 'del') { send('wall.delete', { scene: sc.id, ids: V.wallSel }); V.wallSel = []; draw(); }
    else if (d.wx === 'cfg' && V.wallSel[0]) wallCfg(V.wallSel[0]);
  };
  bar.onclick = act; hint.onclick = act;
  for (const ev of ['tool', 'reset', 'walls', 'wallsel', 'scenes']) on(ev, draw);
  on('wallcfg', wallCfg);
}
/** Janela "Configurar parede" (como a do Foundry). */
function wallCfg(id) {
  const sc = viewScene(), w = sc?.walls?.[id];
  if (!w) return;
  $('#wallcfg')?.remove();
  const el = document.createElement('div');
  el.id = 'wallcfg';
  const sel = (k, list, cur) => `<select data-k="${k}">${opt(list, cur)}</select>`;
  const num = (k) => `<input type="number" data-k="${k}" value="${w[k]}" step="0.5" min="0" max="${k[0] === 'x' ? sc.w : sc.h}">`;
  el.innerHTML = `<div class="wbox"><div class="mhead"><h3>🧱 CONFIGURAR PAREDE</h3><button class="x" data-c="x" title="Fechar">✕</button></div>
    <label class="fld"><span>Tipo</span>${sel('k', WTOOLS.slice(1).map(([k, i, n]) => [k, `${i} ${n}`]), w.k)}</label>
    <div class="wco"><span>Ponta A</span>${num('x1')}${num('y1')}<span>Ponta B</span>${num('x2')}${num('y2')}</div>
    <h4>RESTRIÇÕES</h4>
    <label class="fld"><span>Movimento</span>${sel('move', [['normal', 'Bloqueia'], ['none', 'Não bloqueia']], w.move)}</label>
    <label class="fld"><span>Visão</span>${sel('sight', RS, w.sight)}</label>
    <label class="fld"><span>Luz</span>${sel('light', RS, w.light)}</label>
    <label class="fld"><span>Direção</span>${sel('dir', [['both', 'Os dois lados'], ['left', 'Só pela esquerda (A→B)'], ['right', 'Só pela direita (A→B)']], w.dir)}</label>
    <h4>PORTA</h4>
    <label class="fld"><span>Tipo de porta</span>${sel('door', [['none', 'Nenhuma'], ['door', 'Porta'], ['secret', 'Porta secreta']], w.door)}</label>
    <label class="fld"><span>Estado</span>${sel('ds', [['closed', 'Fechada'], ['open', 'Aberta'], ['locked', 'Trancada']], w.ds)}</label>
    <p class="hint">Limitada = só bloqueia quando há duas no caminho. Direção: a parede só bloqueia quem vem daquele lado (a seta amarela no mapa mostra).</p>
    <div class="row"><button data-c="del" class="danger">🗑 Apagar</button><span class="grow"></span><button data-c="x">Cancelar</button><button data-c="ok" class="primary">💾 Salvar</button></div></div>`;
  const val = (k) => el.querySelector(`[data-k="${k}"]`).value;
  el.onchange = (e) => {
    // trocar o tipo põe as restrições padrão dele (como os botões do Foundry)
    if (e.target.dataset.k === 'k') { const p = WPRE[e.target.value]; ['move', 'sight', 'light', 'door'].forEach((k, i) => { el.querySelector(`[data-k="${k}"]`).value = p[i]; }); }
  };
  // fora da caixa fecha só num clique que começou fora (o 2º clique do duplo clique que abriu não conta)
  let downOut = false;
  el.onpointerdown = (e) => { downOut = e.target === el; };
  el.onclick = (e) => {
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (!c && !(e.target === el && downOut)) return;
    if (c === 'ok') {
      const patch = { k: val('k'), move: val('move'), sight: val('sight'), light: val('light'), dir: val('dir'), door: val('door'), ds: val('ds') };
      for (const k of ['x1', 'y1', 'x2', 'y2']) patch[k] = +val(k);
      send('wall.update', { scene: sc.id, id, patch });
    } else if (c === 'del') { send('wall.delete', { scene: sc.id, ids: [id] }); V.wallSel = V.wallSel.filter((x) => x !== id); }
    el.remove();
  };
  el.onkeydown = (e) => { if (e.key === 'Escape') el.remove(); else if (e.key === 'Enter') el.querySelector('[data-c=ok]').click(); };
  document.body.append(el);
  el.querySelector('select')?.focus();
}

// ============================================================= gatilhos
function fxParams(st) {
  const f = (k, v, ph, cls = '') => `<input data-sf="${k}" value="${esc(v ?? '')}" placeholder="${ph}" class="${cls}">`;
  const sub = `<select data-sf="k">${opt(FXK, st.k)}</select>`;
  switch (st.k) {
    case 'title': return sub + f('text', st.text, 'Título') + f('sub', st.sub, 'SUBTÍTULO');
    case 'sfx': return sub + `<select data-sf="snd">${opt(SNDS, st.snd)}</select>`;
    case 'flash': return sub + `<input type="color" data-sf="color" value="${esc(st.color || '#ffffff')}">`;
    case 'shake': return sub + `<input type="range" data-sf="i" min="0.1" max="1" step="0.05" value="${st.i ?? 0.6}" title="Força">`;
    default: return sub;
  }
}
function actParams(sc, a) {
  const to = (list) => `<select data-af="to" title="Para quem">${opt(list, a.to)}</select>`;
  switch (a.k) {
    case 'fx': return to(TO_ALL) + fxParams(a.step || {});
    case 'msg': return to(TO_ALL) + `<input data-af="text" value="${esc(a.text || '')}" placeholder="Texto que aparece no meio da tela" maxlength="300" class="wide">`;
    case 'roll': return to([['owner', 'Quem ativou'], ['gm', 'O Mestre']]) + `<input data-af="label" value="${esc(a.label || '')}" placeholder="Qual teste (ex.: Destreza CD 15)" maxlength="80"><input data-af="f" value="${esc(a.f || '')}" placeholder="1d20" class="dice" maxlength="40">`;
    case 'dmg': return to([['all', 'Todos veem'], ['gm', 'Só o Mestre']]) + `<input data-af="label" value="${esc(a.label || '')}" placeholder="Nome do dano" maxlength="80"><input data-af="f" value="${esc(a.f || '')}" placeholder="2d6" class="dice" maxlength="40">`;
    case 'door': {
      const doors = Object.entries(sc.walls || {}).filter(([, w]) => w.door && w.door !== 'none').map(([id, w]) => [id, `${w.door === 'secret' ? '🕵 Secreta' : '🚪 Porta'} (${(w.x1 + w.x2) / 2}, ${(w.y1 + w.y2) / 2})`]);
      return `<select data-af="op">${opt([['toggle', 'Abrir/fechar'], ['open', 'Abrir'], ['close', 'Fechar'], ['unlock', 'Destrancar'], ['lock', 'Trancar']], a.op)}</select><select data-af="wall">${opt([['', '— escolha —'], ...doors], a.wall)}</select><button data-tp="door" title="Escolher a porta no mapa">🎯</button>`;
    }
    case 'reveal': {
      const hid = Object.values(sc.tokens).filter((t) => t.hidden || (a.tokens || []).includes(t.id));
      return hid.length ? hid.map((t) => `<label class="chk"><input type="checkbox" data-rv="${t.id}" ${(a.tokens || []).includes(t.id) ? 'checked' : ''}><span>${esc(tokName(sc, t.id))}</span></label>`).join('') : '<span class="hint">Nenhum token oculto nesta cena (oculte os inimigos primeiro).</span>';
    }
    case 'tp': return `<span class="hint">Destino: (${a.x}, ${a.y})</span><button data-tp="cell" title="Escolher o destino no mapa">🎯 No mapa</button>`;
    case 'seq': return `<select data-af="id">${opt([['', '— escolha —'], ...Object.values(S.world.director?.seqs || {}).map((q) => [q.id, q.name])], a.id)}</select>`;
    default: return '';
  }
}
function trigPanel() {
  const el = document.createElement('div');
  el.id = 'trigpanel'; el.className = 'panel hidden toolpanel wide';
  document.body.append(el);
  const ed = () => V.trigEd;
  const draw = () => {
    const show = V.tool === 'trig' && isGM();
    el.classList.toggle('hidden', !show);
    if (!show) return;
    const sc = viewScene();
    if (!sc) return;
    const e = ed();
    if (!e) {
      const list = Object.values(sc.triggers || {});
      el.innerHTML = `<h3>⚠ GATILHOS E ARMADILHAS</h3>
        <div class="tlist">${list.map((t) => { const off = t.on === false || (t.once !== false && t.used); return `<div class="trow ${off ? 'off' : ''}" data-id="${t.id}"><span>${esc(t.icon || (t.mode === 'click' ? '🕹' : '⚠'))} <b>${esc(t.name)}</b><small>${t.mode === 'click' ? 'ao clicar' : 'ao entrar'} · ${t.cells.length} célula(s) · ${t.on === false ? 'desligado' : off ? 'já disparou' : 'armado'}</small></span>
          <button data-tx="edit" title="Editar">✎</button><button data-tx="fire" title="Disparar agora (teste)">▶</button>${t.once !== false && t.used ? '<button data-tx="rearm" title="Rearmar">↺</button>' : ''}<button class="x" data-tx="del" title="Apagar">✕</button></div>`; }).join('') || '<p class="empty">— nenhum gatilho nesta cena —</p>'}</div>
        <div class="row"><button data-tx="new" class="primary">+ Novo gatilho</button></div>
        <h4>MODELOS</h4><div class="row wrap">${[['pit', '🕳 Fosso'], ['darts', '🎯 Dardos'], ['lever', '🕹 Alavanca → porta'], ['portal', '✨ Teleporte'], ['ambush', '👹 Emboscada']].map(([k, n]) => `<button data-tpl="${k}">${n}</button>`).join('')}</div>
        <p class="hint">Gatilhos disparam quando um token <b>entra</b> nas células (pelo caminho do movimento) ou quando o jogador <b>clica</b> (alavanca, botão) com o token colado. Os escondidos os jogadores nunca recebem. Clique num gatilho no mapa para editar.</p>`;
      return;
    }
    el.innerHTML = `<h3>⚠ ${e.id && sc.triggers?.[e.id] ? 'EDITAR' : 'NOVO'} GATILHO</h3>
      <div class="row"><input data-g="icon" value="${esc(e.icon || '')}" maxlength="4" class="ticon" title="Ícone (emoji)"><input data-g="name" value="${esc(e.name)}" maxlength="40" class="grow" placeholder="Nome"></div>
      <div class="modes"><button data-gm="enter" class="${e.mode !== 'click' ? 'on' : ''}">👣 Ao entrar</button><button data-gm="click" class="${e.mode === 'click' ? 'on' : ''}">🕹 Ao clicar</button></div>
      <div class="tchk">${e.mode !== 'click' ? `<label class="chk"><input type="checkbox" data-gb="anyt" ${e.who === 'any' ? 'checked' : ''}><span>Qualquer token (não só jogadores)</span></label><label class="chk"><input type="checkbox" data-gb="stop" ${e.stop ? 'checked' : ''}><span>Para o token aqui</span></label>` : ''}
        <label class="chk"><input type="checkbox" data-gb="once" ${e.once !== false ? 'checked' : ''}><span>Só uma vez</span></label><label class="chk"><input type="checkbox" data-gb="vis" ${e.vis ? 'checked' : ''}><span>Jogadores veem o ícone</span></label><label class="chk"><input type="checkbox" data-gb="on" ${e.on !== false ? 'checked' : ''}><span>Ligado</span></label></div>
      <p class="hint tcells"><b>${e.cells.size}</b> célula(s) — pinte no mapa (clique/arraste; clicar numa marcada ou Shift apaga). <button data-tx="clr">Limpar</button></p>
      <h4>AÇÕES</h4><div class="tacts">${e.acts.map((a, i) => { const [, ic, n] = AK.find((x) => x[0] === a.k) || ['', '?', a.k]; return `<div class="tact" data-i="${i}"><span class="tk">${ic} ${n}</span><div class="tpar">${actParams(sc, a)}</div><span class="tmv"><button data-ta="up" title="Antes">↑</button><button class="x" data-ta="rm" title="Tirar">✕</button></span></div>`; }).join('') || '<p class="empty">— sem ações —</p>'}</div>
      <div class="row"><select data-addk>${opt(AK.map(([k, i, n]) => [k, `${i} ${n}`]), 'fx')}</select><button data-tx="add">+ Ação</button></div>
      <div class="row wrap"><button data-tx="back">‹ Voltar</button><button data-tx="save" class="primary">💾 Salvar</button><button data-tx="savefire" title="Salva e dispara agora, sem token (teste)">▶ Salvar e testar</button></div>
      <p class="hint">O dano é rolado e mostrado no chat — aplique na ficha (nada muda sozinho na ficha). "Pedir teste" abre para quem ativou um botão de rolar. Mensagens "Quem ativou" só o jogador (e você) veem.</p>`;
  };
  const doSave = (fire) => {
    const sc = viewScene(), e = ed();
    if (!sc || !e) return;
    if (!e.cells.size) return toast('Pinte pelo menos uma célula no mapa', 'err');
    const trig = { ...e, cells: [...e.cells], who: e.who || 'pc' };
    send('trigger.save', { scene: sc.id, trig });
    if (fire) send('trigger.use', { scene: sc.id, id: e.id });
    V.trigEd = null; redraw(); draw();
  };
  const startEdit = (t) => { V.trigEd = { on: true, once: true, ...clone(t), id: t.id || Math.random().toString(36).slice(2, 12).replace(/[^a-z0-9]/g, 'x').padEnd(10, 'x'), cells: new Set(t.cells || []), acts: clone(t.acts || []) }; redraw(); draw(); };
  el.onclick = (ev) => {
    const b = ev.target.closest('button'), sc = viewScene();
    if (!b || !sc) return;
    const d = b.dataset, e = ed(), row = b.closest('.trow'), act = b.closest('.tact'), i = act ? +act.dataset.i : -1;
    if (d.tx === 'new') startEdit({ name: 'Armadilha', icon: '⚠', mode: 'enter', acts: [] });
    else if (d.tpl) startEdit(TPL[d.tpl](sc));
    else if (d.tx === 'edit') startEdit(sc.triggers[row.dataset.id]);
    else if (d.tx === 'fire') send('trigger.use', { scene: sc.id, id: row.dataset.id });
    else if (d.tx === 'rearm') send('trigger.save', { scene: sc.id, trig: { ...sc.triggers[row.dataset.id], used: false } });
    else if (d.tx === 'del') { if (confirm(`Apagar o gatilho "${sc.triggers[row.dataset.id]?.name}"?`)) send('trigger.delete', { scene: sc.id, id: row.dataset.id }); }
    else if (!e) return;
    else if (d.gm) { e.mode = d.gm; if (d.gm === 'click') { e.vis = true; e.once = false; } draw(); }
    else if (d.tx === 'clr') { e.cells.clear(); redraw(); draw(); }
    else if (d.tx === 'add') { if (e.acts.length >= 12) return toast('No máximo 12 ações', 'err'); const k = el.querySelector('[data-addk]').value; e.acts.push({ k, ...clone(ADEF[k]), ...(k === 'door' ? { wall: firstDoor(sc) } : {}) }); draw(); }
    else if (d.ta === 'rm') { e.acts.splice(i, 1); draw(); }
    else if (d.ta === 'up' && i > 0) { [e.acts[i - 1], e.acts[i]] = [e.acts[i], e.acts[i - 1]]; draw(); }
    else if (d.tp) {
      const a = e.acts[i];
      toast(d.tp === 'door' ? 'Clique na porta no mapa' : 'Clique no destino no mapa');
      V.pickPt = (u, v, cell) => {
        if (d.tp === 'door') { const id = wallAt(sc, u, v, true, 0.8); if (id) a.wall = id; else toast('Nenhuma porta aí', 'err'); }
        else if (cell) { a.x = cell.x; a.y = cell.y; }
        draw();
      };
    } else if (d.tx === 'back') { V.trigEd = null; redraw(); draw(); }
    else if (d.tx === 'save') doSave(false);
    else if (d.tx === 'savefire') doSave(true);
  };
  const field = (ev) => {
    const t = ev.target, e = ed(), d = t.dataset;
    if (!e) return;
    if (d.g) { e[d.g] = t.value; return; }
    if (d.gb) { if (d.gb === 'anyt') e.who = t.checked ? 'any' : 'pc'; else e[d.gb] = t.checked; return; }
    const act = t.closest('.tact');
    if (!act) return;
    const a = e.acts[+act.dataset.i];
    if (d.af) a[d.af] = t.value;
    else if (d.sf) { if (d.sf === 'k') { a.step = { k: t.value, ...clone(DEF[t.value]) }; draw(); } else a.step[d.sf] = t.type === 'range' ? +t.value : t.value; }
    else if (d.rv) { const s = new Set(a.tokens || []); if (t.checked) s.add(d.rv); else s.delete(d.rv); a.tokens = [...s]; }
  };
  el.oninput = field;
  el.onchange = field;
  for (const ev of ['tool', 'reset', 'triggers', 'scenes', 'walls']) on(ev, () => { if (!el.contains(document.activeElement) || !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) draw(); });
  on('trigcells', () => { const c = el.querySelector('.tcells b'); if (c && ed()) c.textContent = ed().cells.size; });
  on('trigpick', (id) => { const sc = viewScene(); if (id && sc?.triggers?.[id]) startEdit(sc.triggers[id]); });
}

// ======================================================= jogador e avisos
function trapRoll(m) {
  $('#trapwin')?.remove();
  const el = document.createElement('div');
  el.id = 'trapwin';
  el.innerHTML = `<div class="tbox"><small>⚠ ${esc(m.trap || 'Armadilha')}</small><h3>${esc(m.label || 'Teste')}</h3>${m.token ? `<p>${esc(m.token)}, faça o teste:</p>` : ''}
    <div class="row"><input data-tf value="${esc(m.f || '1d20')}" maxlength="40"><button class="primary" data-tr="1">🎲 Rolar</button><button data-tx="1">Depois</button></div>
    <p class="hint">Some o seu modificador se precisar (ex.: 1d20+3).</p></div>`;
  el.onclick = (e) => {
    if (e.target.closest('[data-tr]')) {
      const expr = el.querySelector('[data-tf]').value.trim();
      if (expr) send('roll', { expr, label: `⚠ ${m.trap}: ${m.label || 'teste'}`, actor: m.token || '' });
      el.remove();
    } else if (e.target.closest('[data-tx]')) el.remove();
  };
  el.onkeydown = (e) => { if (e.key === 'Enter') el.querySelector('[data-tr]').click(); };
  document.body.append(el);
  el.querySelector('[data-tf]').focus();
}

export function initMapx() {
  wallPanel(); trigPanel(); mapCfgPanel();
  on('walls', redraw);
  on('triggers', redraw);
  on('trap.roll', trapRoll);
  on('trigger.fired', (m) => { if (isGM()) toast(`⚠ ${m.name}${m.token ? ' — ' + m.token : ''}`); });
  on('tool', () => { if (V.tool !== 'trig' && V.trigEd) { V.trigEd = null; redraw(); } });
}

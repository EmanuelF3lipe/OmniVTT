// Janelas flutuantes grandes do Cyberpunk RED (catálogo, arquitetura NET, veículos, importação).
import { $, clamp, topZ } from './util.js';

const open = new Map();

/**
 * Abre (ou traz para frente) uma janela flutuante redimensionável.
 * @returns {{el:HTMLElement, body:HTMLElement, close:Function, title:Function, isNew:boolean}}
 */
export function cwin(id, title, cls = '', onClose) {
  let w = open.get(id);
  if (w) { w.el.style.zIndex = topZ(); w.title(title); w.isNew = false; return w; }
  const el = document.createElement('div');
  el.className = `win cwin ${cls}`;
  el.innerHTML = `<header><span class="ttl"></span><button class="cw-max" title="Maximizar">▢</button><button class="x" title="Fechar">✕</button></header><div class="body"></div>`;
  el.style.zIndex = topZ();
  const n = open.size;
  el.style.left = Math.max(10, (innerWidth - Math.min(1100, innerWidth - 40)) / 2 + n * 24) + 'px';
  el.style.top = 40 + n * 20 + 'px';
  $('#windows').append(el);
  const body = $('.body', el);
  const close = () => { el.remove(); open.delete(id); onClose?.(); };
  const hd = $('header', el);
  hd.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = el.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top;
    hd.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    const mv = (m) => {
      el.style.left = clamp(m.clientX - ox, -r.width + 80, innerWidth - 60) + 'px';
      el.style.top = clamp(m.clientY - oy, 0, innerHeight - 40) + 'px';
    };
    const up = () => { el.classList.remove('dragging'); hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); };
    hd.addEventListener('pointermove', mv);
    hd.addEventListener('pointerup', up);
  });
  $('.x', hd).onclick = close;
  $('.cw-max', hd).onclick = () => el.classList.toggle('max');
  el.addEventListener('pointerdown', () => (el.style.zIndex = topZ()));
  w = { el, body, close, isNew: true, title: (t) => ($('.ttl', el).textContent = t) };
  w.title(title);
  open.set(id, w);
  return w;
}
export const cwinGet = (id) => open.get(id);
export const cwinClose = (id) => open.get(id)?.close();

/** Diálogo modal simples que devolve uma Promise com o valor do botão clicado (ou null). */
export function cask(html, cls = '') {
  const m = $('#modal');
  m.innerHTML = `<div class="dlg cprdlg ${cls}">${html}</div>`;
  m.classList.add('show');
  return new Promise((res) => {
    const done = (v) => { m.classList.remove('show'); m.onclick = m.onkeydown = null; res(v); };
    m.onclick = (e) => {
      const b = e.target.closest('button');
      if (e.target === m || b?.dataset.x) return done(null);
      if (b?.dataset.v != null) {
        const vals = {};
        m.querySelectorAll('[name]').forEach((x) => { if (x.type === 'radio') { if (x.checked) vals[x.name] = x.value; return; } vals[x.name] = x.type === 'checkbox' ? x.checked : x.value; });
        done({ v: b.dataset.v, ...vals });
      }
    };
    m.onkeydown = (e) => {
      if (e.key === 'Escape') return done(null);
      // Enter num campo de texto aciona o primeiro botão (ex.: "Salvar")
      if (e.key === 'Enter' && e.target.matches?.('input:not([type=checkbox]):not([type=radio])')) { e.preventDefault(); m.querySelector('button[data-v]')?.click(); }
    };
  });
}

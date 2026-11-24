export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function getPath(o, path) {
  for (const p of path.split('.')) {
    if (o == null) return undefined;
    o = o[p];
  }
  return o;
}

export function setPath(o, path, val) {
  const ps = path.split('.');
  for (let i = 0; i < ps.length - 1; i++) {
    const p = ps[i];
    if (o[p] == null || typeof o[p] !== 'object') o[p] = {};
    o = o[p];
  }
  o[ps[ps.length - 1]] = val;
}

let toastTimer;
export function toast(msg, kind = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 3200);
}

export function randomId(n = 16) {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (const b of crypto.getRandomValues(new Uint8Array(n))) s += abc[b % abc.length];
  return s;
}

/** Envia uma imagem ao servidor e devolve a URL. */
export async function uploadImage(file) {
  if (!file) return null;
  if (file.size > 10 * 1024 * 1024) {
    toast('Imagem muito grande (máx. 10 MB)', 'err');
    return null;
  }
  const r = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
  if (!r.ok) {
    toast(await r.text(), 'err');
    return null;
  }
  return (await r.json()).url;
}

/** Envia um áudio (trilha, sons do Diretor) e devolve a URL em /assets/. */
export async function uploadAudio(file) {
  if (!file) return null;
  if (file.size > 75 * 1024 * 1024) { toast('Áudio muito grande (máx. 75 MB)', 'err'); return null; }
  const type = file.type || (/\.mp3$/i.test(file.name) ? 'audio/mpeg' : /\.ogg$/i.test(file.name) ? 'audio/ogg' : /\.wav$/i.test(file.name) ? 'audio/wav' : /\.m4a$/i.test(file.name) ? 'audio/mp4' : /\.flac$/i.test(file.name) ? 'audio/flac' : '');
  const r = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': type }, body: file });
  if (!r.ok) { toast(await r.text(), 'err'); return null; }
  return (await r.json()).url;
}

export function pickFile(accept) {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    i.onchange = () => res(i.files[0] || null);
    i.click();
  });
}

/** Condições e status do Lancer: [código, nome]. */
export const CONDS = [
  ['IMP', 'Impaired'],
  ['JAM', 'Jammed'],
  ['IMB', 'Immobilized'],
  ['SLW', 'Slowed'],
  ['STN', 'Stunned'],
  ['SHR', 'Shredded'],
  ['LCK', 'Lock On'],
  ['EXP', 'Exposed'],
  ['PRN', 'Prone'],
  ['ENG', 'Engaged'],
  ['HID', 'Hidden'],
  ['INV', 'Invisible'],
  ['DZ', 'Danger Zone'],
  ['SHD', 'Shut Down'],
  ['D&O', 'Down and Out'],
];

// Ordem de empilhamento compartilhada entre todas as janelas flutuantes (fichas, catálogo, PDF…).
// O contêiner #windows fica abaixo do #modal, então um diálogo sempre aparece por cima delas.
let zWin = 10;
export const topZ = () => ++zWin;

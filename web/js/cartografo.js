// Cartógrafo: importar .omniscene pela aba Cenas e o modo embutido (iframe + postMessage), conforme o contrato
// docs/contracts/omniscene-v1.md. As regras puras ficam em omniscene.js.
import { S, emit, send, joinCreds } from './net.js';
import { $, esc, toast } from './util.js';
import { isOmniscene, cartoOrigin, embedSrc, acceptMessage, gmHeaders, postOmniscene } from './omniscene.js';

export const CARTO_KEY = 'lvtt.cartografo'; // endereço do Cartógrafo (por computador)
let gmPass = null; // senha de Mestre digitada neste computador: só em memória, nunca no localStorage

/** Leva o Mestre para a cena nova assim que ela chegar pelo WebSocket. */
function focusScene(id) {
  let n = 0;
  const go = () => {
    if (S.world?.scenes[id]) { S.gmView = id === S.world.activeScene ? null : id; emit('scenes'); return; }
    if (++n < 40) setTimeout(go, 100);
  };
  go();
}

let askedFromFrame = false; // o iframe só faz o Omni pedir a senha uma vez por sessão (sem clique do Mestre aqui)

/** POST do texto .omniscene com as credenciais da entrada; sem login e fora do anfitrião, pede a senha de Mestre.
 *  `fromFrame`: o pedido veio do Cartógrafo embutido, não de um clique no Omni. */
async function importText(text, fromFrame = false) {
  const creds = joinCreds();
  let r = await postOmniscene(text, gmHeaders(creds, gmPass));
  const mayAsk = !fromFrame || !askedFromFrame;
  if (!r.ok && r.status === 403 && !creds?.account && mayAsk) {
    if (fromFrame) askedFromFrame = true;
    const p = prompt('Este computador não é o anfitrião. Digite a senha de Mestre da mesa (a do --gm-password) para importar:');
    if (p) {
      r = await postOmniscene(text, gmHeaders(null, p));
      if (r.ok) gmPass = p;
    }
  }
  if (r.ok) {
    toast(`Cena “${r.name}” importada (${r.wallCount} parede${r.wallCount === 1 ? '' : 's'}).${r.warnings?.length ? ' ' + r.warnings.join(' ') : ''}`);
    focusScene(r.sceneId);
  } else toast(r.error, 'err');
  return r;
}

/** Importa um arquivo de cena: .omniscene vai para a rota; o .json antigo da aba Cenas continua no scene.create. */
export async function importSceneFile(file) {
  if (!file) return false;
  let text, obj;
  try { text = await file.text(); obj = JSON.parse(text); } catch { toast('Arquivo inválido', 'err'); return false; }
  if (isOmniscene(obj)) return (await importText(text)).ok;
  if (!obj || typeof obj !== 'object') { toast('Arquivo inválido', 'err'); return false; }
  send('scene.create', { scene: obj });
  return true;
}

// ------------------------------------------------------------ modo embutido
let frame = null, origin = null, readyT = 0;
const status = (txt, kind = '') => { const el = $('#cartowin .cw-st'); if (el) { el.textContent = txt; el.className = 'cw-st ' + kind; } };
const closeWin = () => { const w = $('#cartowin'); if (w) w.hidden = true; };

export function openCartografo() {
  const url = localStorage.getItem(CARTO_KEY) || '';
  const src = embedSrc(url);
  if (!src) return toast('Configure o endereço do Cartógrafo na tela inicial → Configurações.', 'err');
  let w = $('#cartowin');
  if (w && w.dataset.src === src) { w.hidden = false; return; } // reabre sem perder o que estava no Cartógrafo
  w?.remove();
  origin = cartoOrigin(url);
  w = document.createElement('div');
  w.id = 'cartowin';
  w.dataset.src = src;
  w.innerHTML = `<div class="cw-box"><header><h3>🗺 Cartógrafo</h3><small class="cw-st">Carregando…</small>
    <a href="${esc(src)}" target="_blank" rel="noopener noreferrer" title="Abrir o Cartógrafo numa aba do navegador">Abrir em aba ↗</a>
    <button data-cwx="1" title="Fechar (o Cartógrafo continua aberto por trás)">✕</button></header>
    <iframe src="${esc(src)}" title="Cartógrafo" referrerpolicy="no-referrer" allow="clipboard-read; clipboard-write; fullscreen"></iframe></div>`;
  document.body.appendChild(w);
  frame = $('iframe', w);
  w.onclick = (e) => { if (e.target === w || e.target.closest('[data-cwx]')) closeWin(); };
  w.onkeydown = (e) => { if (e.key === 'Escape') closeWin(); };
  clearTimeout(readyT);
  readyT = setTimeout(() => status('O Cartógrafo não respondeu. Confira o endereço nas Configurações (e se ele aceita ser embutido).', 'err'), 10000);
}

window.addEventListener('message', async (ev) => {
  const type = acceptMessage(ev, origin, frame?.contentWindow);
  if (!type) return; // outra origem, outra janela ou mensagem desconhecida: ignora
  if (type === 'cartografo:ready') { clearTimeout(readyT); status('Conectado · use “Exportar para o Omni” no Cartógrafo.', 'ok'); return; }
  const { requestId, payload } = ev.data;
  const src = ev.source, to = ev.origin;
  status('Importando…');
  const r = await importText(JSON.stringify(payload), true);
  status(r.ok ? `Cena “${r.name}” importada.` : r.error, r.ok ? 'ok' : 'err');
  src.postMessage(r.ok
    ? { type: 'omnivtt:import-result', requestId, ok: true, sceneId: r.sceneId, name: r.name }
    : { type: 'omnivtt:import-result', requestId, ok: false, error: r.error }, to);
});

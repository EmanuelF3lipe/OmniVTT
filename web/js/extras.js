// Relógios de progresso e Comunicador (inspirados nos módulos Global Progress Clocks e Lancer Communicator).
import { S, on, send, isGM, canControl } from './net.js';
import { $, esc, randomId, clamp } from './util.js';

// ------------------------------------------------------------ relógios
function pie(c) {
  const n = clamp(+c.size || 4, 1, 12), v = clamp(+c.val || 0, 0, n);
  const R = 20, C = 22;
  const pt = (i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [C + R * Math.cos(a), C + R * Math.sin(a)]; };
  let h = '';
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pt(i), [x1, y1] = pt(i + 1);
    const d = n === 1 ? `M${C - R},${C} a${R},${R} 0 1,0 ${2 * R},0 a${R},${R} 0 1,0 ${-2 * R},0` : `M${C},${C} L${x0.toFixed(2)},${y0.toFixed(2)} A${R},${R} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z`;
    h += `<path d="${d}" data-seg="${i + 1}" class="${i < v ? 'on' : ''}"/>`;
  }
  return `<svg viewBox="0 0 44 44" width="44" height="44">${h}</svg>`;
}

function initClocks() {
  const el = $('#clocks');
  const draw = () => {
    const cs = S.world.clocks || [];
    el.innerHTML = cs.map((c) => `<div class="clock ${+c.val >= +c.size ? 'full' : ''}" data-id="${esc(c.id)}" title="${esc(c.name)} — ${c.val}/${c.size}">${pie(c)}<span>${esc(c.name)}</span>${isGM() ? '<button class="x" data-rm="1">✕</button>' : ''}</div>`).join('')
      + (isGM() ? '<button id="addclock" title="Novo relógio de progresso">+ relógio</button>' : '');
  };
  el.onclick = (e) => {
    if (!isGM()) return;
    const cs = structuredClone(S.world.clocks || []);
    if (e.target.id === 'addclock') {
      const name = prompt('Nome do relógio:', 'Reforços chegam');
      if (!name) return;
      const size = clamp(parseInt(prompt('Quantos segmentos? (1–12)', '6'), 10) || 6, 1, 12);
      cs.push({ id: randomId(8), name: name.slice(0, 40), size, val: 0 });
      return send('clocks.set', { clocks: cs });
    }
    const box = e.target.closest('.clock');
    const c = box && cs.find((x) => x.id === box.dataset.id);
    if (!c) return;
    if (e.target.dataset.rm) return send('clocks.set', { clocks: cs.filter((x) => x !== c) });
    const seg = +e.target.dataset?.seg;
    if (seg) {
      c.val = c.val === seg ? seg - 1 : seg;
      send('clocks.set', { clocks: cs });
    }
  };
  on('clocks', draw);
  on('reset', draw);
}

// ---------------------------------------------------------- comunicador
function initComm() {
  const el = $('#comm');
  let timer, typer;
  on('comm', (m) => {
    clearTimeout(timer); clearInterval(typer);
    el.innerHTML = `<div class="cport" style="${m.img ? `background-image:url('${esc(m.img)}')` : ''};border-color:${esc(m.color)}"></div>
      <div class="cbody"><b style="color:${esc(m.color)}">${esc(m.actor || 'TRANSMISSÃO')}</b><small>// CANAL ABERTO</small><p></p></div>`;
    el.classList.remove('hidden');
    const p = $('p', el);
    let i = 0;
    typer = setInterval(() => {
      i += 2;
      p.textContent = m.text.slice(0, i);
      if (i >= m.text.length) clearInterval(typer);
    }, 24);
    timer = setTimeout(() => el.classList.add('hidden'), 4500 + m.text.length * 55);
  });
  el.onclick = () => el.classList.add('hidden');
}

/** Abre o diálogo para transmitir uma mensagem com retrato para todos. */
export function openComm() {
  const m = $('#modal');
  const mine = Object.values(S.world.actors).filter((a) => canControl(a)).sort((a, b) => a.name.localeCompare(b.name));
  m.innerHTML = `<div class="dlg"><h3>📡 COMUNICADOR</h3>
    <label class="fld"><span>QUEM FALA</span><select id="cwho"><option value="">${esc(S.me.name)}</option>${mine.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label>
    <label class="fld" style="margin-top:8px"><span>MENSAGEM</span><textarea id="ctext" rows="4" maxlength="600" style="font-family:var(--ui)"></textarea></label>
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button class="primary" data-ok="1">Transmitir</button></div></div>`;
  m.classList.add('show');
  const close = () => { m.classList.remove('show'); m.onclick = m.onkeydown = null; };
  const go = () => {
    const a = S.world.actors[$('#cwho', m).value];
    const text = $('#ctext', m).value.trim();
    if (text) send('comm', { text, actor: a?.name || S.me.name, img: a?.img || '' });
    close();
  };
  m.onclick = (e) => {
    const b = e.target.closest('button');
    if (e.target === m || b?.dataset.x) close();
    else if (b?.dataset.ok) go();
  };
  m.onkeydown = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && e.ctrlKey) go();
  };
  $('#ctext', m).focus();
}

export function initExtras() {
  initClocks();
  initComm();
}

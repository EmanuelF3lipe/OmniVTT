// Falas de NPCs importantes e bosses: o Mestre escreve o que o personagem diz em cada momento
// (atacar, acertar, errar, crítico, levar dano, ser destruído) ou manda falar na hora.
import { S, send, isGM } from './net.js';
import { $, esc } from './util.js';

export const WHEN = [['attack', 'Ao atacar'], ['hit', 'Ao acertar'], ['miss', 'Ao errar'], ['crit', 'No crítico'], ['hurt', 'Ao levar dano'], ['death', 'Ao ser destruído'], ['manual', 'Só quando eu mandar']];

/** Escolhe uma fala do ator para o momento; a mesma em todos os clientes (pela semente). */
export function pickLine(actor, ctx, seed) {
  const d = actor?.data;
  if (!d?.rank) return null;
  const all = (d.lines || []).filter((l) => l.text?.trim());
  let pool = all.filter((l) => l.when === ctx);
  if (!pool.length && ['hit', 'miss', 'crit'].includes(ctx)) pool = all.filter((l) => l.when === 'attack');
  if (!pool.length) return null;
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h >>>= 0;
  if (d.rank !== 'boss' && ctx !== 'death' && h % 100 >= 70) return null; // importante: nem sempre fala
  if (ctx === 'hurt' && h % 100 >= 45) return null; // levar dano: de vez em quando
  return pool[h % pool.length];
}

/** Tela de falas do personagem. */
export function openVoice(actorId) {
  const m = $('#modal');
  const A = () => S.world.actors[actorId];
  if (!A() || !isGM()) return;
  const lines = () => structuredClone(A().data.lines || []).map((l) => ({ when: l.when, text: l.text }));
  const save = (ls) => send('actor.set', { id: actorId, path: 'data.lines', value: ls });
  const close = () => { m.classList.remove('show'); m.onclick = m.onchange = m.onkeydown = null; };
  const draw = () => {
    const a = A();
    if (!a) return close();
    const ls = a.data.lines || [];
    m.innerHTML = `<div class="dlg voicedlg"><h3>🎙 FALAS // ${esc(a.name)} <small>${a.data.rank === 'boss' ? '★ BOSS' : '◆ NPC IMPORTANTE'}</small></h3>
      <h4>FALAS <small>várias no mesmo momento são sorteadas</small></h4>
      <div class="vlines">${ls.map((l, i) => `<div class="vline"><select data-i="${i}" data-f="when">${WHEN.map(([k, n]) => `<option value="${k}" ${l.when === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <input type="text" data-i="${i}" data-f="text" value="${esc(l.text || '')}" maxlength="400" placeholder="O que ${esc(a.name)} diz…">
          <button data-say="${i}" title="Falar agora, para a mesa toda">▶ falar</button><button class="x" data-del="${i}">✕</button></div>`).join('') || '<p class="empty">Nenhuma fala ainda.</p>'}</div>
      <div class="row"><button data-cmd="add">+ fala</button><span class="grow"></span><button class="ghost" data-x="1">Fechar</button></div>
      <p class="hint">As falas aparecem num balão sobre o token e são lidas pela voz do navegador de cada jogador. Sem fala própria para um momento, o personagem usa as frases padrão dos NPCs. Bosses sempre falam; NPCs importantes, na maioria das vezes.</p></div>`;
  };
  m.classList.add('show');
  draw();
  m.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  m.onchange = (e) => {
    const t = e.target;
    if (!t.dataset.f) return;
    const ls = lines();
    ls[+t.dataset.i][t.dataset.f] = t.value;
    save(ls);
    setTimeout(draw, 250);
  };
  m.onclick = (e) => {
    const b = e.target.closest('button');
    if (e.target === m || b?.dataset.x) return close();
    if (!b) return;
    const d = b.dataset;
    if (d.cmd === 'add') { save([...lines(), { when: 'attack', text: '' }]); return setTimeout(draw, 250); }
    if (d.del !== undefined) { const ls = lines(); ls.splice(+d.del, 1); save(ls); return setTimeout(draw, 250); }
    if (d.say !== undefined) {
      const l = (A().data.lines || [])[+d.say];
      if (l?.text?.trim()) send('say', { actor: actorId, text: l.text });
    }
  };
}

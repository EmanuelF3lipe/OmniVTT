// Dragon Age RPG — assistente de criação de personagem, na ordem do Livro Básico: conceito, habilidades (3d6 na
// ordem, organizando os resultados ou comprando com 10 avanços), histórico (habilidade, foco, idiomas, raça e duas
// rolagens na tabela de benefícios), classe (Saúde, mana, grupos de armas, talentos e feitiços iniciais),
// equipamento (kit da classe, armas dos grupos conhecidos, 50 + 3d6 peças de prata), Defesa, Velocidade e nome.
import { S, send, createActor } from './net.js';
import { $, esc, toast } from './util.js';
import { ensureDA, C, AB, ABN, ABD, sg, norm, slug, RACES, raceKey, CLASSES, GROUPS, groupKey, groupsIn, SCHOOLS, abilFrom3d6 } from './da-data.js';
import { daDefaults } from './da.js';
import { I } from './dnd-icons.js';

const d6 = () => 1 + Math.floor(Math.random() * 6);
const r3d6 = () => d6() + d6() + d6();
const STEPS = [['conceito', 'Conceito'], ['hab', 'Habilidades'], ['hist', 'Histórico'], ['classe', 'Classe'], ['equip', 'Equipamento'], ['fim', 'Revisão']];
const BEN_ROWS = ['2', '3–4', '5', '6', '7–8', '9', '10–11', '12'];
const benIndex = (n) => (n <= 2 ? 0 : n <= 4 ? 1 : n === 5 ? 2 : n === 6 ? 3 : n <= 8 ? 4 : n === 9 ? 5 : n <= 11 ? 6 : 7);
const CONCEPTS = ['Um garoto de rua, criado nos becos, capaz de tudo para sobreviver.', 'Uma pessoa de espírito livre, que fugiu de um casamento arranjado.', 'O filho de um cavaleiro caído em desgraça, que quer reconquistar a honra da família.', 'Um mercenário cínico que só confia no dinheiro.', 'Alguém que busca conhecimento proibido e age antes de pensar.', 'Um refugiado de uma aldeia saqueada e destruída.', 'Um filho da floresta, mais à vontade entre animais do que entre pessoas.'];

let B = null; // estado do assistente
function fresh(actorId) {
  return {
    actorId, step: 0, name: '', concept: '', method: 'ordem', rolls: [], pool: [], swap: [], abil: Object.fromEntries(AB.map((k) => [k, 0])), bought: Object.fromEntries(AB.map((k) => [k, 0])), rolled: false,
    bg: null, race: '', bgFocus: '', ben: [], benRolls: [], cls: '', groups: [], talents: [], spells: [], weapons: [], armor: '', shield: '', money: 0, hpRoll: 0, mpRoll: 0, goal: '', ties: '', bio: '', accent: '#b8322a',
  };
}

// ------------------------------------------------------------------ cálculos
/** Habilidades finais: base (rolagem/compra) + histórico + benefícios da tabela. */
function finalAbil() {
  const base = B.method === 'compra' ? { ...B.bought } : { ...B.abil };
  const bg = B.bg && C().backgrounds.find((x) => x.id === B.bg);
  for (const [k, v] of Object.entries(bg?.abil || {})) base[k] = (base[k] || 0) + v;
  for (const b of benefits()) if (b.ab) base[b.ab] = (base[b.ab] || 0) + 1;
  return base;
}
/** Tabela de benefícios do histórico na raça escolhida (as de duas colunas têm elfo e humano). */
function benTable(bg) {
  if (!bg) return [];
  if (Array.isArray(bg.table)) return bg.table;
  return (raceKey(B.race) === 'elfo' ? bg.table.elfo : bg.table.humano) || [];
}
function parseBen(s) {
  const t = String(s || '');
  let m = t.match(/^Foco:\s*([A-ZÁ-Ú]+)\s*\(([^)]+)\)/i);
  if (m) { const ab = AB.find((k) => norm(ABN[k]) === norm(m[1])); return { txt: t, focus: ab ? { ab, f: titleCase(m[2]) } : null }; }
  m = t.match(/^([A-Za-zÁ-Úá-ú]+) \+1$/);
  if (m) { const ab = AB.find((k) => norm(ABN[k]) === norm(m[1])); return { txt: t, ab }; }
  m = t.match(/^Grupo de armas:\s*(.+)$/i);
  if (m) return { txt: t, group: groupKey(m[1]) };
  m = t.match(/^Talento:\s*(.+)$/i);
  if (m) return { txt: t, talent: C().talents.find((x) => norm(x.name).startsWith(norm(m[1])))?.id || '' };
  return { txt: t, note: t };
}
const titleCase = (s) => String(s).toLowerCase().replace(/(^|\s)([a-zà-ú])/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E|Com)\b/g, (w) => w.toLowerCase());
const benefits = () => B.ben.map((i) => parseBen(benTable(C().backgrounds.find((x) => x.id === B.bg))[i])).filter(Boolean);
function allFocus() {
  const L = [];
  const add = (f) => { if (!f) return; const ex = L.find((x) => x.ab === f.ab && norm(x.f) === norm(f.f)); if (!ex) L.push({ ab: f.ab, f: f.f, lvl: 1 }); };
  if (B.bgFocus) { const [ab, f] = B.bgFocus.split('|'); add({ ab, f }); }
  for (const b of benefits()) add(b.focus);
  return L;
}
function classGroups() {
  const c = C().classes[B.cls];
  if (!c) return [];
  if (B.cls === 'guerreiro') return ['briga', ...B.groups.filter((g) => g !== 'briga')];
  return groupsIn(c.groups);
}
function startTalentChoices() {
  const c = C().classes[B.cls];
  const p = c?.levels?.[1]?.find((x) => /Talentos? Inicia(?:l|is)/i.test(x.n));
  if (!p) return { n: 0, list: [] };
  const n = /dois/.test(p.t) ? 2 : 1;
  const seg = (p.t.split('—')[1] || '').split('.')[0];
  const list = seg.split(/,| ou /).map((x) => x.trim()).filter(Boolean).map((x) => C().talents.find((t) => norm(t.name) === norm(x) || norm(t.name).startsWith(norm(x)))?.id).filter(Boolean);
  return { n, list, fixed: /Treinamento com Armadura/i.test(p.t) ? ['treinamento-com-armaduras'] : [] };
}
const KIT = { guerreiro: { armor: 'couro-pesado', weapons: 3 }, ladino: { armor: 'couro-leve', weapons: 2 }, mago: { armor: '', weapons: 1 } };

// ------------------------------------------------------------------ telas
function stepHTML() {
  const bgs = C().backgrounds;
  const s = STEPS[B.step][0];
  if (s === 'conceito') {
    return `<h3>Quem é o seu herói?</h3><p class="hint">Uma ideia geral sobre o personagem: você começa como um aventureiro iniciante e desconhecido em Thedas. O histórico e a classe vêm nos passos seguintes.</p>
      <label class="fld"><span>NOME</span><input data-b="name" value="${esc(B.name)}" placeholder="Ex.: Lorrahn, Jannelle, Gerhard"></label>
      <label class="fld"><span>CONCEITO</span><textarea data-b="concept" rows="3" placeholder="Em uma ou duas frases…">${esc(B.concept)}</textarea></label>
      <div class="dab-ideas">${CONCEPTS.map((c) => `<button data-idea="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
  }
  if (s === 'hab') {
    const meth = [['ordem', 'Rolar na ordem', '3d6 para cada habilidade, de Astúcia a Vontade. Depois, troque o valor de duas.'], ['organizar', 'Rolar e organizar', 'Rola 3d6 oito vezes e você distribui os resultados.'], ['compra', 'Comprar', '10 avanços; cada habilidade começa em 0 e vai até 3.']];
    let body = '';
    if (B.method === 'compra') {
      const spent = AB.reduce((t, k) => t + B.bought[k], 0);
      body = `<p class="dab-pts">Avanços: <b>${10 - spent}</b> de 10</p><div class="dab-abs">${AB.map((k) => `<div class="dab-ab"><b>${ABN[k]}</b><small>${esc(ABD[k])}</small><div class="dab-pm"><button data-buy="${k}" data-d="-1" ${B.bought[k] <= 0 ? 'disabled' : ''}>−</button><em>${B.bought[k]}</em><button data-buy="${k}" data-d="1" ${B.bought[k] >= 3 || spent >= 10 ? 'disabled' : ''}>+</button></div></div>`).join('')}</div>`;
    } else if (B.method === 'organizar') {
      body = `<div class="row"><button data-rollall="1" class="primary">${I.dice} Rolar 3d6 oito vezes</button></div>
        ${B.pool.length ? `<p class="hint">Resultados: ${B.pool.map((r) => `<b>${r.n}</b> (${sg(r.v)})`).join(' · ')} — escolha qual vai em cada habilidade.</p>
        <div class="dab-abs">${AB.map((k) => `<div class="dab-ab"><b>${ABN[k]}</b><small>${esc(ABD[k])}</small><select data-assign="${k}"><option value="">—</option>${B.pool.map((r, i) => `<option value="${i}" ${B.assign?.[k] === i ? 'selected' : ''} ${Object.entries(B.assign || {}).some(([kk, ii]) => ii === i && kk !== k) ? 'disabled' : ''}>${r.n} → ${sg(r.v)}</option>`).join('')}</select></div>`).join('')}</div>` : ''}`;
    } else {
      body = `<div class="row"><button data-rollall="1" class="primary">${I.dice} ${B.rolled ? 'Rolar de novo' : 'Rolar 3d6 para cada habilidade'}</button></div>
        ${B.rolled ? `<div class="dab-abs">${AB.map((k, i) => `<div class="dab-ab ${B.swap.includes(k) ? 'sel' : ''}" data-swap="${k}"><b>${ABN[k]}</b><small>3d6 = ${B.rolls[i]}</small><span class="hexv"><b>${sg(B.abil[k])}</b></span></div>`).join('')}</div>
          <p class="hint">Clique em duas habilidades para trocar os valores (uma troca).${B.swapped ? ' Troca feita.' : ''}</p>` : ''}`;
    }
    return `<h3>Habilidades</h3><div class="dab-meth">${meth.map(([k, n, x]) => `<button data-meth="${k}" class="${B.method === k ? 'on' : ''}"><b>${n}</b><small>${x}</small></button>`).join('')}</div>${body}
      <p class="hint">Tabela: 3 → −2 · 4–5 → −1 · 6–8 → 0 · 9–11 → 1 · 12–14 → 2 · 15–17 → 3 · 18 → 4. O histórico ainda soma +1 numa habilidade.</p>`;
  }
  if (s === 'hist') {
    const bg = B.bg && bgs.find((x) => x.id === B.bg);
    const races = bg ? (/elfo ou humano/.test(bg.race) ? ['elfo', 'humano'] : [raceKey(bg.race)]) : [];
    const focusOpts = bg ? bg.focus : [];
    const tb = benTable(bg);
    return `<h3>Histórico</h3><div class="dab-split"><div class="dab-list">${bgs.map((x) => `<button data-bg="${x.id}" class="${B.bg === x.id ? 'on' : ''}"><b>${esc(x.name)}</b><small>${esc(x.race)} · ${x.classes.map((c) => CLASSES[c]?.n || c).join(', ')}</small></button>`).join('')}</div>
      <div class="dab-det">${bg ? `<h4>${esc(bg.name)}</h4>${bg.text.split('\n\n').slice(0, 6).map((p) => `<p>${esc(p)}</p>`).join('')}
        <h5>Jogando com ${esc(bg.name)}</h5><ul>${bg.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        ${races.length > 1 ? `<label class="fld"><span>RAÇA</span><select data-b="race">${races.map((r) => `<option value="${r}" ${raceKey(B.race) === r ? 'selected' : ''}>${RACES[r].n}</option>`).join('')}</select></label>` : ''}
        ${focusOpts.length ? `<label class="fld"><span>FOCO DO HISTÓRICO</span><select data-b="bgFocus"><option value="">— escolha —</option>${focusOpts.map((f) => `<option value="${f.ab}|${esc(f.f)}" ${B.bgFocus === `${f.ab}|${f.f}` ? 'selected' : ''}>${ABN[f.ab]} (${esc(f.f)})</option>`).join('')}</select></label>` : ''}
        <h5>Benefícios (2d6, role duas vezes; resultado repetido rola de novo)</h5>
        <div class="dab-ben">${tb.map((x, i) => `<button data-ben="${i}" class="${B.ben.includes(i) ? 'on' : ''}"><em>${BEN_ROWS[i] || ''}</em><span>${esc(x)}</span></button>`).join('')}</div>
        <div class="row"><button data-benroll="1" class="primary">${I.dice} Rolar duas vezes</button><span class="hint">${B.benRolls.length ? `Rolagens: ${B.benRolls.join(', ')}` : 'Ou clique em dois benefícios.'}</span></div>` : '<p class="hint">Escolha um histórico à esquerda. Ele define a raça, um aumento de habilidade, focos, idiomas e as classes possíveis.</p>'}</div></div>`;
  }
  if (s === 'classe') {
    const bg = B.bg && bgs.find((x) => x.id === B.bg);
    const allowed = bg?.classes || Object.keys(CLASSES);
    const c = C().classes[B.cls];
    const st = startTalentChoices();
    const fa = finalAbil();
    const spellOpts = C().spells.filter((x) => !x.req || x.req === 'nenhum' || /^Magia (de |do )?[A-Za-zÀ-ú]+ \(novato\)$/i.test(x.req));
    return `<h3>Classe</h3><div class="dab-cls">${Object.entries(CLASSES).map(([k, x]) => `<button data-cls="${k}" class="${B.cls === k ? 'on' : ''}" ${allowed.includes(k) ? '' : 'disabled title="O histórico não permite esta classe"'} style="--cc:${x.color}"><i>${x.icon}</i><b>${x.n}</b><small>Saúde ${x.health} + CON + 1d6</small></button>`).join('')}</div>
      ${c ? `<div class="dab-det"><p>${esc(c.text.split('\n\n')[0])}</p>
        <p class="hint">Primárias: ${c.prim.map((k) => ABN[k]).join(', ')} · Secundárias: ${c.sec.map((k) => ABN[k]).join(', ')}</p>
        ${B.cls === 'guerreiro' ? `<h5>Grupos de armas: Briga e mais três</h5><div class="dab-gr">${Object.entries(GROUPS).filter(([k]) => k !== 'briga').map(([k, g]) => `<label class="${B.groups.includes(k) ? 'on' : ''}"><input type="checkbox" data-grp="${k}" ${B.groups.includes(k) ? 'checked' : ''}>${esc(g.n)}</label>`).join('')}</div>` : `<p>Grupos de armas: <b>${classGroups().map((g) => GROUPS[g].n).join(', ')}</b></p>`}
        ${st.n ? `<h5>${st.n === 2 ? 'Dois talentos iniciais' : 'Talento inicial'} (novato)</h5><div class="dab-gr">${st.list.map((id) => { const t = C().talents.find((x) => x.id === id); return `<label class="${B.talents.includes(id) ? 'on' : ''}" title="${esc(t.novato)}"><input type="checkbox" data-tal="${id}" ${B.talents.includes(id) ? 'checked' : ''}>${esc(t.name)}</label>`; }).join('')}</div>${st.fixed.length ? '<p class="hint">Também: novato em Treinamento com Armaduras.</p>' : ''}` : ''}
        ${B.cls === 'mago' ? `<h5>Três feitiços iniciais <small>(${B.spells.length}/3)</small></h5><div class="dab-sp">${spellOpts.map((x) => `<label class="${B.spells.includes(x.id) ? 'on' : ''}" style="--sc:${SCHOOLS[x.school]?.c}" title="${esc(x.text.slice(0, 300))}"><input type="checkbox" data-spl="${x.id}" ${B.spells.includes(x.id) ? 'checked' : ''}><i>${SCHOOLS[x.school]?.i}</i>${esc(x.name)}<small>${x.mp} PM · NA ${x.tn}</small></label>`).join('')}</div>` : ''}
        <h5>Poderes de nível 1</h5>${(c.levels[1] || []).map((p) => `<details class="ash-pow"><summary>${esc(p.n)}</summary><p>${esc(p.t)}</p></details>`).join('')}
        <p class="dab-sum">Saúde inicial: <b>${CLASSES[B.cls].health} + ${fa.con} (CON) + ${B.hpRoll || '1d6'}</b>${B.cls === 'mago' ? ` · Mana: <b>10 + ${fa.mag} (MAG) + ${B.mpRoll || '1d6'}</b>` : ''} <button data-hproll="1">${I.dice} Rolar</button></p></div>` : '<p class="hint">Escolha a classe. As que o histórico não permite ficam bloqueadas.</p>'}`;
  }
  if (s === 'equip') {
    const kit = KIT[B.cls] || { armor: '', weapons: 1 };
    const gs = new Set(classGroups());
    const W = C().weapons.filter((w) => w.dmg && w.dmg !== '—');
    const st = startTalentChoices();
    return `<h3>Equipamento</h3><p>Uma mochila, roupas de viajante e um odre.${kit.armor ? ` <b>${esc(C().armor.find((x) => x.id === kit.armor)?.name || '')}</b>.` : ''} Escolha <b>${kit.weapons}</b> arma(s)${B.cls === 'mago' ? ' e um cajado para a Lança Arcana' : ''} dos grupos que conhece.</p>
      <div class="dab-wp">${W.map((w) => { const g = groupKey(w.group); const ok = gs.has(g); return `<label class="${B.weapons.includes(w.id) ? 'on' : ''} ${ok ? '' : 'off'}" title="${ok ? '' : 'Grupo que o personagem não conhece: −2 no ataque e metade do dano'}"><input type="checkbox" data-wp="${w.id}" ${B.weapons.includes(w.id) ? 'checked' : ''}><b>${esc(w.name)}</b><small>${esc(w.group)} · ${esc(w.dmg)}${w.str != null ? ` · FOR ${w.str}` : ''}</small></label>`; }).join('')}</div>
      ${B.talents.includes('estilo-de-arma-e-escudo') || st.fixed.length ? `<label class="fld"><span>ESCUDO</span><select data-b="shield"><option value="">Sem escudo</option>${C().armor.filter((x) => x.shield).map((x) => `<option value="${x.id}" ${B.shield === x.id ? 'selected' : ''}>${esc(x.name)} (+${x.def})</option>`).join('')}</select></label>` : ''}
      <p class="dab-sum">Peças de prata: <b>${B.money ? 50 + B.money : '50 + 3d6'}</b> <button data-money="1">${I.dice} Rolar 3d6</button></p>`;
  }
  // revisão
  const fa = finalAbil();
  const bg = C().backgrounds.find((x) => x.id === B.bg);
  const race = raceKey(B.race || bg?.race);
  const shield = C().armor.find((x) => x.id === B.shield);
  const def = 10 + fa.des + (shield ? Math.min(B.talents.includes('estilo-de-arma-e-escudo') ? 9 : 1, shield.def) : 0);
  const kit = KIT[B.cls] || {};
  const arm = C().armor.find((x) => x.id === kit.armor);
  const speed = RACES[race].speed + fa.des - (arm && B.cls !== 'ladino' ? arm.pen : 0);
  const hp = (CLASSES[B.cls]?.health || 0) + fa.con + (B.hpRoll || 0);
  return `<h3>Revisão</h3><div class="dab-rev">
    <div class="dab-revh"><b>${esc(B.name || 'Sem nome')}</b><span>${RACES[race].n} · ${esc(bg?.name || '—')} · ${esc(CLASSES[B.cls]?.n || '—')}</span></div>
    <div class="dab-abs mini">${AB.map((k) => `<div class="dab-ab"><b>${ABN[k]}</b><span class="hexv"><b>${sg(fa[k])}</b></span></div>`).join('')}</div>
    <p>Focos: ${allFocus().map((f) => `${ABN[f.ab]} (${esc(f.f)})`).join(', ') || '—'}</p>
    <p>Benefícios: ${benefits().map((b) => esc(b.txt)).join(' · ') || '—'}</p>
    <p>Saúde <b>${hp}</b>${B.cls === 'mago' ? ` · Mana <b>${10 + fa.mag + (B.mpRoll || 0)}</b>` : ''} · Defesa <b>${def}</b> · Velocidade <b>${speed}</b> m</p>
    <label class="fld"><span>OBJETIVOS</span><textarea data-b="goal" rows="2" placeholder="O que o personagem quer conquistar?">${esc(B.goal)}</textarea></label>
    <label class="fld"><span>LIGAÇÕES</span><textarea data-b="ties" rows="2" placeholder="Pessoas, lugares ou causas importantes.">${esc(B.ties)}</textarea></label>
    <label class="fld"><span>COR DO TOKEN</span><input type="color" data-b="accent" value="${esc(B.accent)}"></label></div>
    ${problems().length ? `<div class="dab-warn">${problems().map((p) => `<p>⚠ ${esc(p)}</p>`).join('')}</div>` : ''}`;
}
function problems() {
  const P = [];
  if (!B.name.trim()) P.push('Dê um nome ao personagem.');
  if (B.method === 'compra' ? AB.reduce((t, k) => t + B.bought[k], 0) !== 10 : B.method === 'organizar' ? Object.keys(B.assign || {}).length < 8 : !B.rolled) P.push('Defina as habilidades.');
  if (!B.bg) P.push('Escolha um histórico.');
  else if (C().backgrounds.find((x) => x.id === B.bg).focus.length && !B.bgFocus) P.push('Escolha o foco do histórico.');
  if (B.bg && B.ben.length < 2) P.push('Role (ou escolha) os dois benefícios do histórico.');
  if (!B.cls) P.push('Escolha a classe.');
  if (B.cls === 'guerreiro' && B.groups.filter((g) => g !== 'briga').length !== 3) P.push('O guerreiro escolhe três grupos de armas além de Briga.');
  const st = startTalentChoices();
  if (B.cls && st.n && B.talents.filter((t) => st.list.includes(t)).length !== st.n) P.push(`Escolha ${st.n === 2 ? 'os dois talentos iniciais' : 'o talento inicial'}.`);
  if (B.cls === 'mago' && B.spells.length !== 3) P.push('O mago escolhe três feitiços iniciais.');
  if (B.cls && !B.weapons.length) P.push('Escolha as armas.');
  return P;
}
function draw() {
  const el = $('#dabuild');
  if (!el || !B) return;
  const keep = el.querySelector('.dab-body')?.scrollTop || 0;
  el.innerHTML = `<div class="dab-win">
    <header><span class="dab-logo">🐉</span><b>CRIAÇÃO DE PERSONAGEM</b><span class="grow"></span><button data-close="1" class="x">✕</button></header>
    <nav class="dab-steps">${STEPS.map(([k, n], i) => `<button data-step="${i}" class="${B.step === i ? 'on' : ''} ${i < B.step ? 'done' : ''}"><em>${i + 1}</em>${n}</button>`).join('')}</nav>
    <div class="dab-body">${stepHTML()}</div>
    <footer><button data-prev="1" ${B.step ? '' : 'disabled'}>‹ Voltar</button><span class="grow"></span>${B.step < STEPS.length - 1 ? '<button data-next="1" class="primary">Avançar ›</button>' : `<button data-finish="1" class="primary" ${problems().length ? 'disabled' : ''}>${I.check} Criar personagem</button>`}</footer></div>`;
  const body = el.querySelector('.dab-body');
  if (body) body.scrollTop = keep;
}
function setAbilFromRolls() {
  B.rolls = AB.map(() => r3d6());
  AB.forEach((k, i) => { B.abil[k] = abilFrom3d6(B.rolls[i]); });
  B.rolled = true; B.swap = []; B.swapped = false;
}
function onClick(e) {
  const b = e.target.closest('button, [data-swap]');
  if (!b) return;
  const ds = b.dataset;
  if (ds.close) { if (confirm('Fechar o assistente? O que foi feito aqui se perde.')) close(); return; }
  if (ds.step != null) { B.step = +ds.step; return draw(); }
  if (ds.prev) { B.step = Math.max(0, B.step - 1); return draw(); }
  if (ds.next) { B.step = Math.min(STEPS.length - 1, B.step + 1); return draw(); }
  if (ds.idea) { B.concept = ds.idea; return draw(); }
  if (ds.meth) { B.method = ds.meth; return draw(); }
  if (ds.buy) { B.bought[ds.buy] = Math.max(0, Math.min(3, B.bought[ds.buy] + +ds.d)); return draw(); }
  if (ds.rollall) {
    if (B.method === 'organizar') { B.pool = AB.map(() => { const n = r3d6(); return { n, v: abilFrom3d6(n) }; }).sort((x, y) => y.n - x.n); B.assign = {}; } else setAbilFromRolls();
    return draw();
  }
  if (ds.swap && B.method === 'ordem' && B.rolled && !B.swapped) {
    if (B.swap.includes(ds.swap)) B.swap = B.swap.filter((x) => x !== ds.swap); else B.swap.push(ds.swap);
    if (B.swap.length === 2) { const [x, y] = B.swap; [B.abil[x], B.abil[y]] = [B.abil[y], B.abil[x]]; const ix = AB.indexOf(x), iy = AB.indexOf(y); [B.rolls[ix], B.rolls[iy]] = [B.rolls[iy], B.rolls[ix]]; B.swap = []; B.swapped = true; }
    return draw();
  }
  if (ds.bg) {
    const bg = C().backgrounds.find((x) => x.id === ds.bg);
    if (B.bg !== ds.bg) { B.bg = ds.bg; B.bgFocus = ''; B.ben = []; B.benRolls = []; B.race = /elfo ou humano/.test(bg.race) ? 'humano' : raceKey(bg.race); if (B.cls && !bg.classes.includes(B.cls)) B.cls = ''; }
    return draw();
  }
  if (ds.ben != null) {
    const i = +ds.ben;
    if (B.ben.includes(i)) B.ben = B.ben.filter((x) => x !== i); else if (B.ben.length < 2) B.ben.push(i); else toast('Só dois benefícios: tire um antes', 'err');
    B.benRolls = [];
    return draw();
  }
  if (ds.benroll) {
    B.ben = []; B.benRolls = [];
    let guard = 0;
    while (B.ben.length < 2 && guard++ < 40) { const n = d6() + d6(); const i = benIndex(n); B.benRolls.push(n); if (!B.ben.includes(i)) B.ben.push(i); }
    return draw();
  }
  if (ds.cls) { if (B.cls !== ds.cls) { B.cls = ds.cls; B.groups = []; B.talents = []; B.spells = []; B.weapons = []; B.shield = ''; B.hpRoll = 0; B.mpRoll = 0; } return draw(); }
  if (ds.hproll) { B.hpRoll = d6(); if (B.cls === 'mago') B.mpRoll = d6(); return draw(); }
  if (ds.money) { B.money = r3d6(); return draw(); }
  if (ds.finish) return finish();
}
function onChange(e) {
  const t = e.target;
  const ds = t.dataset;
  if (ds.b) { B[ds.b] = t.value; if (ds.b === 'race') { B.ben = []; B.benRolls = []; } return draw(); }
  if (ds.assign) { B.assign ||= {}; if (t.value === '') delete B.assign[ds.assign]; else B.assign[ds.assign] = +t.value; AB.forEach((k) => { B.abil[k] = B.assign[k] != null ? B.pool[B.assign[k]].v : 0; }); return draw(); }
  if (ds.grp) { const s = new Set(B.groups); t.checked ? s.add(ds.grp) : s.delete(ds.grp); if (s.size > 3) { t.checked = false; return toast('Três grupos, além de Briga', 'err'); } B.groups = [...s]; return draw(); }
  if (ds.tal) { const st = startTalentChoices(); const s = new Set(B.talents); t.checked ? s.add(ds.tal) : s.delete(ds.tal); if ([...s].filter((x) => st.list.includes(x)).length > st.n) { t.checked = false; return toast(`Só ${st.n}`, 'err'); } B.talents = [...s]; return draw(); }
  if (ds.spl) { const s = new Set(B.spells); t.checked ? s.add(ds.spl) : s.delete(ds.spl); if (s.size > 3) { t.checked = false; return toast('Três feitiços iniciais', 'err'); } B.spells = [...s]; return draw(); }
  if (ds.wp) { const kit = KIT[B.cls] || { weapons: 1 }; const s = new Set(B.weapons); t.checked ? s.add(ds.wp) : s.delete(ds.wp); if (s.size > kit.weapons + (B.cls === 'mago' ? 1 : 0)) { t.checked = false; return toast(`${kit.weapons} arma(s)${B.cls === 'mago' ? ' + o cajado' : ''}`, 'err'); } B.weapons = [...s]; return draw(); }
}
function onInput(e) {
  const t = e.target;
  if (t.dataset.b && t.tagName !== 'SELECT' && t.type !== 'color') B[t.dataset.b] = t.value;
}

async function finish() {
  if (problems().length) return toast(problems()[0], 'err');
  const fa = finalAbil();
  const bg = C().backgrounds.find((x) => x.id === B.bg);
  const race = raceKey(B.race || bg.race);
  if (!B.hpRoll) B.hpRoll = d6();
  if (B.cls === 'mago' && !B.mpRoll) B.mpRoll = d6();
  if (!B.money) B.money = r3d6();
  const st = startTalentChoices();
  const talents = [...new Set([...B.talents, ...st.fixed, ...benefits().map((x) => x.talent).filter(Boolean)])].map((id) => ({ id, deg: 'novato' }));
  const groups = [...new Set([...classGroups(), ...benefits().map((x) => x.group).filter(Boolean)])];
  const W = C().weapons;
  const weapons = B.weapons.map((id) => W.find((w) => w.id === id)).filter(Boolean).map((w) => ({ base: w.id, name: w.name, group: groupKey(w.group), dmg: w.dmg, str: w.str }));
  if (B.cls === 'mago' && !weapons.some((w) => /cajado/i.test(w.name))) { const st0 = W.find((w) => w.id === 'cajado'); if (st0) weapons.push({ base: st0.id, name: st0.name, group: 'cajados', dmg: st0.dmg }); }
  const notes = benefits().filter((x) => x.note).map((x) => x.note);
  const hp = CLASSES[B.cls].health + fa.con + B.hpRoll;
  const mp = B.cls === 'mago' ? 10 + fa.mag + B.mpRoll : 0;
  const data = {
    ...daDefaults('achar'), built: true, race, bg: bg.id, bgName: bg.name, cls: B.cls, lvl: 1, xp: 0, abil: fa, focus: allFocus(), groups, talents, spells: [...B.spells],
    hp: { cur: hp, max: hp }, mp: { cur: mp, max: mp }, armor: KIT[B.cls]?.armor || '', shield: B.shield || '', weapons,
    gear: `Mochila, roupas de viajante e um odre.${weapons.some((w) => /arco|besta/i.test(w.name)) ? ' Aljava com 20 flechas ou virotes.' : ''}`, money: { po: 0, pp: 50 + B.money, pc: 0 },
    langs: [bg.langs, ...notes.filter((n) => /falar/i.test(n))].filter(Boolean).join('; '), goal: B.goal, ties: B.ties, bio: B.concept, accent: B.accent, notes: notes.filter((n) => !/falar/i.test(n)).join('\n'),
  };
  if (B.actorId && S.world.actors[B.actorId]) {
    send('actor.set', { id: B.actorId, path: 'data', value: data });
    send('actor.set', { id: B.actorId, path: 'name', value: B.name.trim() });
  } else {
    await createActor({ kind: 'achar', name: B.name.trim(), data, owner: S.me?.role === 'gm' ? null : S.me?.id });
  }
  toast(`${B.name} está pronto para Thedas!`);
  close();
}
function close() { $('#dabuild')?.remove(); B = null; }

export async function openDaBuilder(actorId = null) {
  await ensureDA();
  if (!C().backgrounds.length) return toast('Os livros de Dragon Age não estão neste computador (data/dragonage)', 'err');
  B = fresh(actorId);
  const a = actorId && S.world.actors[actorId];
  if (a) B.name = a.name === 'Novo Personagem' ? '' : a.name;
  let el = $('#dabuild');
  if (!el) { el = document.createElement('div'); el.id = 'dabuild'; document.body.append(el); }
  el.onclick = onClick;
  el.onchange = onChange;
  el.oninput = onInput;
  draw();
}
void slug; void sg;

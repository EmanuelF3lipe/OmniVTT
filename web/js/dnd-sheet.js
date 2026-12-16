// D&D 5e — fichas: personagem (dchar) e monstro/NPC (dmon), com rolagens clicáveis.
// Personagem: cabeçalho (retrato, nível, XP, PV), medalhões de atributo, coluna de perícias/sentidos/estado
// e abas (Combate, Magias, Inventário, Características, Biografia, Ajustes).
import { S, on, send, isGM, canControl, viewSceneId } from './net.js';
import { $, esc, toast, randomId } from './util.js';
import * as R from './dnd-rules.js';
import { DD, ensureData, edition, get, forEd, featPickCands, featSpellEntries, featAb, pickN, subSpellSync, subSpellsOf } from './dnd-data.js';
import { derive, dndDefaults, rollCheck, rollSkill, rollSave, rollAttack, rollDamage, rollDeath, useAttack, endConc, applyDamage, applyHeal, tokenOf, myTarget, meleeWeapon, castSpell, spellRows, spellSummary, classActions, fmtText, showSpell, compTxt, spellTags, clsLvl, ptTime, ptRange, ptDur, traitFull, traitName } from './dnd.js';
import { cask } from './cpr-ui.js';
import * as E from './dnd-effects.js';
import { efxChips, removeEffects, dropCondEffects, featureToggle, pickWeapon } from './dnd-efx.js';
import { I, SCHOOL_ICON } from './dnd-icons.js';
import { landName } from './dnd-subspells.js';
import { classProfs, classNeeds, needText, needSig, STYLES } from './dnd-multi.js';
import { getSheetMode, setSheetMode, xpProgress, classLine, toggleFav, resolveFavs, suggestFavs, itemIconKey, spellBooks } from './dnd-sheet-parts.js';

export { fmtText, showSpell };
const { AB, sg } = R;
const setA = (a, path, value) => send('actor.set', { id: a.id, path, value });
const say = (a, text) => send('chat', { actor: a.name, img: a.img || '', text });
const fld = (l, h, cls = '') => `<label class="fld ${cls}"><span>${l}</span>${h}</label>`;
const LV = (l) => (l ? `${l}º círculo` : 'Truque');
const rnd = (n) => Math.round(n * 10) / 10;
const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const ARMOR_PT = { light: 'leves', medium: 'médias', heavy: 'pesadas', shield: 'escudos' };
const WEAP_PT = { simple: 'simples', martial: 'marciais', 'martial-light': 'marciais leves', 'martial-finesse-light': 'marciais com Acuidade ou Leves', firearms: 'armas de fogo' };

/** Campo de valor manual (data.ovr.<chave>): vazio = automático (mostrado esmaecido). */
const ovIn = (a, key, auto, cls = '', title = '') => {
  const v = key.split('.').reduce((o, k) => o?.[k], a.data.ovr || {});
  const set = v != null && v !== '';
  return `<input type="number" class="ovr ${set ? 'set' : ''} ${cls}" data-path="data.ovr.${key}" value="${set ? esc(v) : ''}" placeholder="${esc(auto)}" title="${esc(title ? title + ' — ' : '')}automático: ${esc(auto)}. Apague para voltar ao automático.">`;
};
const clsPT = (c) => R.CLASS_PT[c] || c || 'Classe';

export const dndSheetTitle = (a) => `${a.kind === 'dmon' ? 'MONSTRO' : 'PERSONAGEM'} // ${a.name}`;

// ================================================================ ficha do personagem
const TABS = [['det', 'Detalhes', 'd20'], ['acoes', 'Combate', 'sword'], ['magias', 'Magias', 'sparkle'], ['inv', 'Inventário', 'bag'], ['tracos', 'Características', 'scroll'], ['bio', 'Biografia', 'quill'], ['cfg', 'Ajustes', 'gear']];
export function dndSheetHTML(a, w) {
  if (!DD.ready) ensureData().then(() => import('./sheets.js').then((s) => s.refreshSheet?.(a.id)));
  if (a.kind === 'dmon') return monHTML(a, w);
  const d = a.data, D = derive(a);
  if (!TABS.some(([k]) => k === w.tab)) w.tab = 'det';
  if (w.edit === undefined) w.edit = !!d.manual && !(d.classes || []).some((c) => c.cls);
  if (+d.hp?.max !== D.hpMax && canControl(a)) setTimeout(() => setA(a, 'data.hp.max', D.hpMax), 0);
  if (DD.ready && canControl(a) && subSpellSync(d)) setTimeout(() => putSubSpells(a.id), 0);
  keepScroll(w);
  const ed = !!w.edit && canControl(a);
  let body = '';
  try {
    if (w.tab === 'det') body = detailsTab(a, D, w);
    else if (w.tab === 'acoes') body = combatTab(a, D, w);
    else if (w.tab === 'magias') body = spellsTab(a, D, w);
    else if (w.tab === 'inv') body = invTab(a, D, w);
    else if (w.tab === 'tracos') body = featsTab(a, D, w);
    else if (w.tab === 'bio') body = bioTab(a);
    else body = cfgTab(a, D);
  } catch (err) { console.error(err); body = `<p class="bad">Erro ao desenhar esta aba: ${esc(err.message)}</p>`; }
  if (canControl(a)) {
    const fav = new Set(d.fav || []);
    body = body.replace(/(<div class="tr[^"]*"[^>]*? data-fk="([^"]+)"[^>]*>)/g, (m, open, k) => `${open}<button class="dsx-star ${fav.has(k) ? 'on' : ''}" data-act="fav" data-k="${k}" title="${fav.has(k) ? 'Tirar dos favoritos' : 'Fixar nos favoritos'}">${I.star}</button>`);
  }
  const mode = getSheetMode();
  return `<div class="dsx dch ${mode} ${ed ? 'editing' : ''}">${headHTML(a, D, ed, mode)}
    <div class="dsx-body"><aside class="dsx-col">${colHTML(a, D, ed)}</aside>
      <div class="dsx-right">${statsHTML(a, D, ed)}${needsHTML(a, D)}<section class="dsx-pane">${body}</section></div></div>
    <nav class="dsx-tabs">${TABS.map(([k, n, ic]) => `<button data-act="tab" data-tab="${k}" class="${w.tab === k ? 'on' : ''}" aria-label="${n}">${I[ic]}<em>${n}</em></button>`).join('')}</nav></div>`;
}
/** A coluna guarda a rolagem entre redesenhos; trocar de aba volta o conteúdo ao topo (e o redesenho comum o mantém). */
function keepScroll(w) {
  if (!w._dsc) {
    w._dsc = 1;
    w.el.addEventListener('scroll', (e) => {
      if (e.target.classList?.contains('dsx-col')) w.sideTop = e.target.scrollTop;
      else if (e.target.classList?.contains('dsx-pane')) w.paneTop = e.target.scrollTop;
    }, true);
  }
  const changed = w._lastTab !== w.tab;
  w._lastTab = w.tab;
  if (changed) w.paneTop = 0;
  queueMicrotask(() => {
    const s = w.el.querySelector('.dsx-col');
    if (s) s.scrollTop = w.sideTop || 0;
    const p = w.el.querySelector('.dsx-pane');
    if (p) p.scrollTop = w.paneTop || 0;
    if (w.tab === 'magias' && w.el.dataset.spq) spFilter(w.el, w.el.dataset.spq);
  });
}
/** Cartão com moldura dupla e cantoneiras (as quatro são a mesma figura espelhada). */
const card = (title, inner, cls = '') => `<div class="dsx-card ${cls}"><i class="cn a"></i><i class="cn b"></i><i class="cn c"></i><i class="cn d"></i>${title ? `<h4>${title}</h4>` : ''}${inner}</div>`;
/** Medalhão com raios (nível do personagem / ND do monstro). */
const medal = (txt, title) => `<svg class="dsx-medal" viewBox="0 0 86 86" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>
  <defs><radialGradient id="dsxmg" cx=".45" cy=".4"><stop offset="0" stop-color="#3a3632"/><stop offset="1" stop-color="#121110"/></radialGradient></defs>
  <circle cx="43" cy="43" r="41" fill="#1a1816" stroke="#8c7d66" stroke-width="1.5"/>
  <path d="M43 2v8M43 76v8M2 43h8M76 43h8M14 14l6 6M66 66l6 6M72 14l-6 6M14 72l6-6" stroke="#bda97f" stroke-width="2"/>
  <circle cx="43" cy="43" r="31" fill="url(#dsxmg)" stroke="#d8c7a0" stroke-width="2.2"/><circle cx="43" cy="43" r="27" fill="none" stroke="#6b5f4e"/>
  <text x="43" y="${String(txt).length > 2 ? 51 : 53}" text-anchor="middle" font-family="Bahnschrift SemiCondensed,Arial Narrow,sans-serif" font-weight="700" font-size="${String(txt).length > 2 ? 22 : 30}" fill="#f4ecdb">${esc(txt)}</text></svg>`;
/** Escudo da CA (o número vai por cima, em HTML, para caber o campo do modo de edição). */
const SHIELD = '<svg viewBox="0 0 58 66" aria-hidden="true"><path d="M29 2 54 10v22c0 16-11 26-25 32C15 58 4 48 4 32V10z" fill="#2a2724" stroke="#cdbb93" stroke-width="2"/><path d="M29 7 49 13.5V32c0 12.5-8.5 21-20 26C17.5 53 9 44.5 9 32V13.5z" fill="#3a3632" stroke="#7d705c"/></svg>';
/** Filtro de magias por nome (sem redesenhar a ficha). */
function spFilter(win, q) {
  q = String(q || '').toLowerCase();
  win.querySelectorAll('.spr').forEach((r) => { r.style.display = !q || r.dataset.name.includes(q) ? '' : 'none'; });
  win.querySelectorAll('.splv').forEach((g) => { g.style.display = [...g.querySelectorAll('.spr')].some((r) => r.style.display !== 'none') ? '' : 'none'; });
}

/** Identidade em modo de edição: classes (texto livre ou da lista), espécie, antecedente, edição. */
function idEdit(a) {
  const d = a.data;
  const rows = (d.classes || []).map((c, i) => `<div class="ecls"><input list="dcls-list" data-path="data.classes.${i}.cls" data-clsname="1" value="${esc(c.cls ? clsPT(c.cls) : '')}" placeholder="Classe"><input type="number" min="1" max="20" data-path="data.classes.${i}.lvl" value="${+c.lvl || 1}" title="Nível nesta classe"><input data-path="data.classes.${i}.subName" value="${esc(c.subName || '')}" placeholder="Subclasse"><select data-path="data.classes.${i}.hd" data-num="1" title="Dado de Vida">${[0, 6, 8, 10, 12].map((n) => `<option value="${n}" ${(+c.hd || 0) === n ? 'selected' : ''}>${n ? 'd' + n : 'DV da classe'}</option>`).join('')}</select><button class="x" data-act="clsdel" data-i="${i}" title="Tirar esta classe">${I.x}</button></div>`).join('');
  return `<div class="dsh-edit"><datalist id="dcls-list">${Object.values(R.CLASS_PT).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="erow"><input data-path="data.species.name" value="${esc(d.species?.name || '')}" placeholder="Espécie / raça"><input data-path="data.sub.name" value="${esc(d.sub?.name || '')}" placeholder="Subespécie"><input data-path="data.background.name" value="${esc(d.background?.name || '')}" placeholder="Antecedente"><input data-path="data.align" value="${esc(d.align || '')}" placeholder="Tendência"><select data-path="data.ed" title="Edição das regras"><option value="2024" ${(d.ed || '2024') === '2024' ? 'selected' : ''}>2024</option><option value="2014" ${d.ed === '2014' ? 'selected' : ''}>2014</option></select><label class="exp" title="Experiência">XP<input type="number" min="0" data-path="data.xp" value="${+d.xp || 0}"></label></div>
    ${rows}<button data-act="clsadd" class="mini">${I.plus} Classe</button></div>`;
}

/** Grava as magias de subclasse que faltam (recalcula na hora: a ficha pode ter mudado desde o desenho). */
function putSubSpells(id) {
  const a = S.world?.actors[id], r = a && subSpellSync(a.data);
  if (!r) return;
  setA(a, 'data.spells', r.spells);
  setA(a, 'data.subGot', r.subGot);
}
/** Aviso do que a classe dá e ainda não foi escolhido (magias, invocações, perícias…). */
function needsHTML(a, D) {
  const L = canControl(a) ? classNeeds(a.data, D.m) : [];
  if (!L.length || a.data.skipNeeds === needSig(L)) return '';
  const by = new Map();
  for (const x of L) by.set(x.cls, [...(by.get(x.cls) || []), needText(x)]);
  return `<button class="dsx-needs" data-act="needs" title="Clique para escolher">${I.star}<span><b>Escolhas pendentes</b> ${esc([...by].map(([c, t]) => `${clsPT(c)}: ${t.join(', ')}`).join(' · '))}</span></button>`;
}
function headHTML(a, D, ed, mode) {
  const d = a.data;
  const xp = +d.xp || 0;
  const { pct, next } = xpProgress(xp, D.lvl, R.XP_LEVELS);
  const line = classLine(d.classes, clsPT);
  return `<header class="dsx-head"${a.img ? ` style="--por:url('${esc(a.img)}')"` : ''}>
    <button data-act="smode" class="dsx-tog" title="${mode === 'dark' ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'}"><i></i></button>
    <div class="dsx-tools">
      <button data-act="edit" class="${ed ? 'on' : ''}" title="${ed ? 'Concluir edição' : 'Editar ficha: todos os números viram campos (vazio = automático)'}">${I.quill}</button>
      ${d.manual ? '' : `<button data-act="builder" title="${d.built ? 'Subir de nível (ou refazer o personagem)' : 'Assistente de criação passo a passo'}">${I.up}</button>`}
    </div>
    <div class="dsx-id">
      <input class="dname" data-path="name" value="${esc(a.name)}" spellcheck="false" title="${esc(a.name)}">
      ${ed ? idEdit(a) : `<div class="dsx-cls" title="${esc(line)}">${esc(line)}<em class="edb" title="Edição das regras">${D.ed}</em></div>`}
    </div>
    <div class="dsx-acts">
      <button data-act="short" title="Descanso curto: gaste Dados de Vida e recupere os recursos de descanso curto">${I.campfire}</button>
      <button data-act="long" title="Descanso longo: recupera PV, espaços de magia, recursos e Dados de Vida">${I.moon}</button>
      <button data-act="insp" class="${d.insp ? 'on' : ''}" title="Inspiração Heroica: clique para dar ou gastar">${I.star}</button>
    </div>
    <div class="dsx-xp" title="${next ? `Faltam ${(next - xp).toLocaleString('pt-BR')} XP para o nível ${D.lvl + 1}` : 'Nível máximo'}">${xp.toLocaleString('pt-BR')}${next ? ` / ${next.toLocaleString('pt-BR')}` : ''} XP<div><i style="width:${pct}%"></i></div></div>
    ${medal(D.lvl, 'Nível de personagem')}
  </header>`;
}

/** Bandeirolas dos atributos: sigla, modificador (teste) e valor. A salvaguarda fica na aba Detalhes. */
function statsHTML(a, D) {
  return `<div class="dsx-abil">${AB.map((k) => `<div class="dsx-ab"><div class="p"><small>${R.ABS[k]}</small>
      <button class="abm" data-act="check" data-ab="${k}" title="Teste de ${R.ABN[k]} (Shift = vantagem, Ctrl = desvantagem)">${sg(D.m[k])}</button></div>
      <input class="abs" type="number" min="1" max="30" data-path="data.abil.${k}" value="${D.ab[k]}" title="Valor de ${R.ABN[k]}"></div>`).join('')}</div>`;
}

/** Coluna escura: retrato, CA no escudo com os testes contra a morte, losangos, PV, Dados de Vida e favoritos. */
function colHTML(a, D, ed) {
  const d = a.data;
  const cur = +d.hp?.cur || 0, max = D.hpMax, tmp = +d.hp?.temp || 0;
  const pct = Math.max(0, Math.min(100, (cur / max) * 100));
  const state = cur <= 0 ? 'down' : cur <= max / 4 ? 'crit' : cur <= max / 2 ? 'hurt' : 'ok';
  const down = cur <= 0;
  const live = down && canControl(a);
  const pips = (k, n, lbl) => `<span class="dsx-ds ${k} ${live ? 'live' : ''}" title="Testes contra a morte: ${lbl}${live ? ' — clique para rolar' : down ? '' : ' (só com 0 PV)'}">${[0, 1, 2].map((i) => `<i class="${n > i ? 'on' : ''}" ${live ? 'data-act="death"' : ''}></i>`).join('')}</span>`;
  const tk = tokenOf(a);
  const conds = tk ? Object.entries(R.CONDITIONS).filter(([c]) => tk.conds?.includes(c)) : [];
  const hdl = Object.entries(D.hd).map(([s, n]) => `<b>${n - (+d.hdUsed?.[s] || 0)}</b> / ${n} · d${s}`).join('  ·  ');
  const dia = (inner, lbl, extra = '') => `<span class="dsx-dia">${inner}</span><small>${lbl}</small>${extra}`;
  return `<div class="dsx-dark">
    <div class="dsx-por" data-act="img" title="Clique para trocar a imagem"><div class="pimg" style="${a.img ? `background-image:url('${esc(a.img)}')` : ''}">${a.img ? '' : `<span>${esc(initials(a.name))}</span>`}</div></div>
    <div class="dsx-acrow">${pips('s', d.death?.s || 0, 'sucessos')}
      <span style="position:relative" title="Classe de Armadura${D.armor ? ` — ${esc(D.armor.name)}` : ''}${D.shield ? ' + escudo' : ''}">${SHIELD}<span class="acv">${ed ? ovIn(a, 'ac', D.auto.ac, '', 'Classe de Armadura') : D.ac}</span></span>
      ${pips('f', d.death?.f || 0, 'falhas')}${live ? '<button class="dsx-dreset" data-act="deathreset" title="Zerar os testes contra a morte">↺</button>' : ''}</div>
    ${conds.length ? `<div class="dsx-conds" title="${esc(conds.map(([, x]) => x.n).join(', '))}">${conds.map(([, x]) => x.i).join('')}</div>` : ''}
    <div class="dsx-badges">
      ${ed ? `<div>${dia(ovIn(a, 'init', sg(D.auto.init), '', 'Iniciativa'), 'Iniciativa')}</div>` : `<button data-act="init" title="Rolar iniciativa">${dia(sg(D.init), 'Iniciativa')}</button>`}
      <div class="mid">${dia(ed ? ovIn(a, 'speed', D.auto.speed, '', 'Deslocamento (ft)') : D.speed, 'Desloc. (ft)')}</div>
      <div>${dia(ed ? ovIn(a, 'pb', sg(D.auto.pb), '', 'Bônus de proficiência') : sg(D.pb), 'Proficiência')}</div>
    </div>
    <div class="dsx-lab">${I.heart}Pontos de vida</div>
    <div class="dsx-hp ${state}"><i class="fill" style="width:${pct}%"></i>${tmp ? `<i class="tmpf" style="width:${Math.min(100, (tmp / max) * 100)}%"></i>` : ''}
      <div class="v"><input type="number" data-path="data.hp.cur" value="${cur}" title="PV atuais"><span>/</span>${ed ? ovIn(a, 'hpMax', D.auto.hpMax, '', 'PV máximo') : `<span>${max}</span>`}${tmp ? `<em title="PV temporários">+${tmp}</em>` : ''}</div>
      <label class="t" title="PV temporários">TEMP<input type="number" data-path="data.hp.temp" value="${tmp}"></label></div>
    <div class="dsx-hpctl"><button data-act="hpdmg" class="dmg" title="Aplicar dano (valor do campo)">${I.minus}</button><input type="number" data-hpq="1" placeholder="dano / cura" title="Digite e Enter: negativo = dano, positivo = cura"><button data-act="hpheal" class="heal" title="Curar (valor do campo)">${I.plus}</button></div>
    ${d.conc ? `<button class="dsx-conc" data-act="concend" title="Concentrando — clique para encerrar">${I.aura}<span>${esc(d.conc)}</span></button>` : ''}
    ${E.effectsOf(d).length ? `<div class="dsx-efx">${efxChips(a, canControl(a))}</div>` : ''}
    <div class="dsx-lab">${I.d20}Dados de vida</div>
    <div class="dsx-hd" title="Dados de Vida restantes (gaste no descanso curto)">${hdl || '—'}</div>
  </div>
  <div class="dsx-fav">${favHTML(a, D)}</div>`;
}

/** Favoritos na coluna escura: atalhos para o que está fixado (ou uma sugestão esmaecida). */
function favPools(a, D) {
  const d = a.data;
  const rows = spellRows(a, D);
  return {
    atk: new Map(D.attacks.map((x) => [String(x.id), x])),
    act: new Map(classActions(a, D).map((x) => [String(x.id), x])),
    res: new Map(D.res.map((x) => [String(x.id), x])),
    sp: new Map(rows.map((r) => [String(r.e.id), r])),
    it: new Map((d.items || []).map((it, i) => [String(it.id || it.name), { it, i }])),
  };
}
function favHTML(a, D) {
  const d = a.data;
  const pools = favPools(a, D);
  let list = resolveFavs(d.fav || [], pools);
  const sug = !list.length;
  if (sug) list = resolveFavs(suggestFavs(D.attacks, D.res), pools);
  if (!list.length) return '';
  const line = ({ kind, ref }) => {
    if (kind === 'atk') return [ref.id === 'unarmed' ? I.fist : ref.kind === 'ranged' ? I.bow : I.sword, ref.n, ref.save ? `CD ${ref.save.dc}` : sg(ref.bonus), dmgTxt(ref.dmg), `data-act="atk" data-id="${esc(ref.id)}"`];
    if (kind === 'act') return [I[ref.ic] || I.star, ref.n, ref.res ? `${ref.res.max - ref.res.used}/${ref.res.max}` : '', R.ACT_PT[ref.act] || '', `data-act="cact" data-id="${esc(ref.id)}"${(ref.res && ref.res.used >= ref.res.max && ref.id !== 'sorcery') || ref.noCost ? ' disabled' : ''}`];
    if (kind === 'res') return [I.hourglass, ref.n, `${ref.max - ref.used}/${ref.max}`, ref.reset === 'short' ? 'descanso curto' : 'descanso longo', `data-act="useres" data-id="${esc(ref.id)}"`];
    if (kind === 'sp') return [SCHOOL_ICON[ref.sp.school] || I.sparkle, ref.sp.name, ref.lvl ? `${ref.lvl}º` : 'T', R.ACT_PT[ref.sp.act] || '', `data-act="cast" data-i="${ref.i}"${ref.locked ? ' disabled title="Disponível em um nível mais alto"' : ''}`];
    const use = ref.it.heal || ref.it.consumable;
    return [I[itemIconKey(ref.it)] || I.bag, ref.it.name, `×${+ref.it.qty || 1}`, use ? 'usar' : 'item', `data-act="${use ? 'itemuse' : 'iteminfo'}" data-i="${ref.i}"`];
  };
  return `<div class="dsx-lab">${I.star}Favoritos${sug ? ' <small>sugestão</small>' : ''}</div><div class="dsx-favs ${sug ? 'sug' : ''}">${list.map((f) => {
    const [ic, n, big, sub, attr] = line(f);
    return `<button class="dsx-fv" ${attr} title="${esc(n)}"><span class="dsx-ic">${ic}</span><span class="t"><b>${esc(n)}</b><small>${esc(sub || '')}</small></span><em>${esc(String(big))}</em></button>`;
  }).join('')}</div>`;
}
const dmgTxt = (dm) => (Array.isArray(dm) ? dm.map((x) => x.d || x).join(' + ') : typeof dm === 'object' && dm ? dm.d || '' : dm || '');
const exhTxt = (ed) => (ed === '2024' ? 'Cada nível: −2 em todos os Testes de d20 e −5 pés de deslocamento (já aplicado). Nível 6: morte.' : '1: desvantagem em testes · 2: deslocamento pela metade · 3: desvantagem em ataques e salvaguardas · 4: PV máximo pela metade · 5: deslocamento 0 · 6: morte.');
const tags = (arr, cls = '') => (arr.length ? `<div class="dsx-tags">${arr.map((x) => `<span class="${cls}">${x}</span>`).join('')}</div>` : '<span class="dimt">—</span>');
const sec = (ic, title, inner) => `<div class="dsx-sec"><h5>${I[ic] || ''}${title}</h5>${inner}</div>`;
const pip = (p) => `<i class="dsx-pip p${p}"></i>`;

/** Aba Detalhes: perícias e ferramentas à esquerda; estado, salvaguardas, origem, sentidos, defesas e proficiências à direita. */
function detailsTab(a, D, w) {
  const d = a.data, ed = !!w.edit && canControl(a);
  const pr = d.profs || {};
  const sk = Object.entries(R.SKILLS).sort((x, y) => x[1][0].localeCompare(y[1][0], 'pt')).map(([k, [n, ab]]) => {
    const s = D.skills[k];
    return `<div class="dsx-sk"><button data-act="skprof" data-sk="${k}" title="Proficiência: nenhuma → proficiente → especialista">${pip(s.p)}</button><em>${R.ABS[ab]}</em>
      <button class="sn" data-act="skill" data-sk="${k}" title="Rolar ${esc(n)} (Shift = vantagem, Ctrl = desvantagem)">${esc(n)}</button>
      ${ed ? ovIn(a, 'skill.' + k, sg(s.auto ?? s.b)) : `<b>${sg(s.b)}</b>`}<small title="Valor passivo">${10 + s.b}</small></div>`;
  }).join('');
  const tools = (pr.tools || []).map((t) => `<div class="dsx-sk tool">${pip(1)}<em></em><span class="sn">${esc(t)}</span><b></b><small></small></div>`).join('');
  const tk = tokenOf(a);
  const conds = tk ? Object.entries(R.CONDITIONS).filter(([c]) => tk.conds?.includes(c)) : [];
  const estado = `${tk ? `<div class="dsx-tags">${conds.map(([c, x]) => `<button class="rd" data-act="cond" data-c="${c}" title="${esc(x.d)} — clique para tirar">${x.i} ${esc(x.n)}</button>`).join('')}<button data-act="condadd" title="Aplicar uma condição ao token">+ condição</button></div>` : '<small class="dimt">Coloque o personagem no mapa para marcar condições.</small>'}
    <div class="dsx-exh"><span title="${esc(exhTxt(D.ed))}">Exaustão</span>${[0, 1, 2, 3, 4, 5, 6].map((n) => `<button data-act="exh" data-n="${n}" class="${D.exh === n ? 'on' : ''} ${n && n <= D.exh ? 'lit' : ''}" title="${n ? `Nível ${n}` : 'Sem exaustão'}">${n}</button>`).join('')}</div>`;
  const saves = AB.map((k) => `<div class="dsx-sv">${ed ? `<button data-act="saveprof" data-ab="${k}" title="Proficiência na salvaguarda de ${R.ABN[k]}">${pip(D.saves[k].prof ? 1 : 0)}</button>` : pip(D.saves[k].prof ? 1 : 0)}
      <button class="sn" data-act="save" data-ab="${k}" title="Salvaguarda de ${R.ABN[k]}${D.saves[k].prof ? ' (proficiente)' : ''}">${R.ABS[k]}</button>
      ${ed ? ovIn(a, 'save.' + k, sg(D.saves[k].auto ?? D.saves[k].b)) : `<b>${sg(D.saves[k].b)}</b>`}</div>`).join('');
  const hdSz = Object.keys(D.hd).map((s) => 'd' + s).join('/');
  const orig = (ic, hue, title, sub) => `<div class="dsx-orig" style="--hue:${hue}"><span class="dsx-ic">${I[ic] || ''}</span><span><b title="${esc(title)}">${esc(title)}</b><small>${esc(sub)}</small></span></div>`;
  const origins = [
    orig('user', '#8fae6a', `${d.species?.name || 'Sem espécie'}${d.sub?.name ? ` (${d.sub.name})` : ''}`, `Espécie · ${R.SIZE_PT[d.size || 'medium'] || ''}`),
    orig('sword', '#c98a5e', classLine(d.classes, clsPT), `Classe${hdSz ? ` · ${hdSz}` : ''}`),
    orig('scroll', '#9a8fc4', d.background?.name || 'Sem antecedente', 'Antecedente'),
  ].join('');
  const armorP = [...new Set([...classProfs(D.cls, D.ed).armor, ...(pr.armor || [])])].map((x) => ARMOR_PT[x] || x);
  const weapP = [...new Set([...classProfs(D.cls, D.ed).weapons, ...(pr.weapons || [])])].map((x) => WEAP_PT[x] || x);
  const senses = ed
    ? `<div class="dsx-grid" style="grid-template-columns:1fr 1fr">${fld('PERCEPÇÃO PASSIVA', ovIn(a, 'pp', D.auto.pp), 'dsx-fld')}${fld('VISÃO NO ESCURO (ft)', `<input type="number" min="0" step="5" data-path="data.senses.dv" value="${+d.senses?.dv || 0}">`, 'dsx-fld')}</div>`
    : tags([`Percepção passiva<b>${D.pp}</b>`, `Intuição passiva<b>${10 + D.skills.insight.b}</b>`, `Investigação passiva<b>${10 + D.skills.investigation.b}</b>`, ...(+d.senses?.dv ? [`Visão no escuro<b>${+d.senses.dv} ft</b>`] : [])]);
  const dmg = (arr) => [...new Set(arr)].map((x) => esc(R.DMG[x] || x));
  const defs = D.res2.length || D.imm.length || D.vuln.length
    ? [D.res2.length ? tags(dmg(D.res2), 'g') : '', D.imm.length ? tags(dmg(D.imm).map((x) => `Imune: ${x}`), 'bl') : '', D.vuln.length ? tags(dmg(D.vuln).map((x) => `Vulnerável: ${x}`), 'rd') : ''].join('')
    : '';
  const profEd = (k, l, ph) => fld(l, `<input data-list="data.profs.${k}" value="${esc((pr[k] || []).join(', '))}" placeholder="${esc(ph)}">`, 'dsx-fld');
  const profs = ed
    ? sec('tool', 'Proficiências', `${profEd('armor', 'ARMADURAS', 'light, medium, heavy, shield')}${profEd('weapons', 'ARMAS', 'simple, martial…')}${profEd('tools', 'FERRAMENTAS', '')}${profEd('langs', 'IDIOMAS', '')}<small class="dimt">Separe por vírgula.</small>`)
    : `${sec('shield', 'Armaduras', tags(armorP.map(esc)))}${sec('sword', 'Armas', tags(weapP.map(esc)))}${sec('scroll', 'Idiomas', tags((pr.langs || []).map(esc)))}`;
  return `<div class="dsx-two">
    <div>${card(`${I.d20}Perícias`, sk)}${card(`${I.tool}Ferramentas`, tools || '<p class="empty">Nenhuma ferramenta.</p>')}</div>
    <div>${card(`${I.aura}Estado`, estado)}${card(`${I.shield}Salvaguardas`, `<div class="dsx-svs">${saves}</div>`)}
      ${origins}
      ${sec('eye', 'Sentidos', senses)}${defs ? sec('shield', 'Defesas', defs) : ''}${profs}</div>
  </div>`;
}

// ---------------------------------------------------------------- aba Combate
const dmgHTML = (parts) => (parts || []).map((p) => `<b style="--dc:${R.DMG_COLOR[p.t] || '#ddd'}">${esc(p.d)}</b><small>${esc(p.t === 'healing' ? 'cura' : R.DMG[p.t] || p.t)}</small>`).join('<i>+</i>');
const STD = {
  '2024': [['Attack', 'Atacar', 'Um ataque com arma ou desarmado (mais com Ataque Extra).'], ['Dash', 'Disparada', 'Deslocamento extra igual ao seu deslocamento neste turno.'], ['Disengage', 'Desengajar', 'Seu movimento não provoca ataques de oportunidade neste turno.'], ['Dodge', 'Esquivar', 'Ataques contra você têm desvantagem e você tem vantagem em salvaguardas de DES (até o próximo turno).'], ['Help', 'Ajudar', 'Um aliado tem vantagem no próximo teste ou ataque.'], ['Hide', 'Esconder', 'Teste de DES (Furtividade) CD 15 para ficar Invisível (escondido).'], ['Influence', 'Influenciar', 'Teste de CAR ou SAB para mudar a atitude de alguém.'], ['Magic', 'Magia', 'Conjurar uma magia, usar um item mágico ou um traço mágico.'], ['Ready', 'Preparar', 'Prepare uma ação para um gatilho (usa a Reação).'], ['Search', 'Procurar', 'Teste de SAB (Percepção, Intuição, Medicina ou Sobrevivência).'], ['Study', 'Estudar', 'Teste de INT (Arcanismo, História, Investigação, Natureza ou Religião).'], ['Utilize', 'Usar', 'Usar um objeto não mágico.']],
  '2014': [['Attack', 'Atacar', 'Um ataque corpo a corpo ou à distância (mais com Ataque Extra).'], ['Cast a Spell', 'Conjurar Magia', 'Conjurar uma magia com tempo de 1 ação.'], ['Dash', 'Disparada', 'Deslocamento extra igual ao seu deslocamento neste turno.'], ['Disengage', 'Desengajar', 'Seu movimento não provoca ataques de oportunidade neste turno.'], ['Dodge', 'Esquivar', 'Ataques contra você têm desvantagem e você tem vantagem em salvaguardas de DES.'], ['Help', 'Ajudar', 'Um aliado tem vantagem no próximo teste ou ataque.'], ['Hide', 'Esconder', 'Teste de DES (Furtividade) para se esconder.'], ['Ready', 'Preparar', 'Prepare uma ação para um gatilho (usa a Reação).'], ['Search', 'Procurar', 'Teste de SAB (Percepção) ou INT (Investigação).'], ['Use an Object', 'Usar Objeto', 'Interagir com um segundo objeto ou usar um item.']],
};
/** Tabela no estilo lista do Foundry: cabeçalho escuro e linhas alternadas; cols = grid-template-columns. */
const tbl = (cols, head, rows, cls = '') => `<div class="dsx-tbl ${cls}" style="--cols:${cols}"><div class="th">${head}</div>${rows}</div>`;
/** Ícone + nome + linha pequena. */
const nmH = (ic, name, sub = '', attr = '') => `<span class="dsx-nm"><span class="dsx-ic">${ic || ''}</span><span><b ${attr}>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span></span>`;
/** Usos em losangos (acesos = disponíveis); muitos usos viram "n / máx". */
const usePips = (max, used, act = '', id = '') => (max > 10 ? `<b class="dsx-n">${max - used} / ${max}</b>`
  : `<span class="dsx-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < used ? 'used' : ''}" ${act ? `data-act="${act}" data-id="${esc(id)}" data-i="${i}" title="${i < used ? 'Usado' : 'Disponível'}"` : ''}></i>`).join('')}</span>`);

function combatTab(a, D, w) {
  const d = a.data, ed = !!w?.edit && canControl(a);
  const dmgSel = (path, v) => `<select data-path="${path}">${Object.keys(R.DMG).map((k) => `<option value="${k}" ${v === k ? 'selected' : ''}>${R.DMG[k]}</option>`).join('')}</select>`;
  const atkEd = ed && (d.atkCustom || []).length ? `<div class="eatk">${(d.atkCustom || []).map((c, i) => `<div class="erow"><input data-path="data.atkCustom.${i}.n" value="${esc(c.n || '')}" placeholder="Nome"><label>Acerto<input type="number" data-path="data.atkCustom.${i}.bonus" value="${+c.bonus || 0}"></label><label>Dano<input data-path="data.atkCustom.${i}.d" value="${esc(c.d || '')}" placeholder="1d8+3"></label>${dmgSel(`data.atkCustom.${i}.t`, c.t)}<input data-path="data.atkCustom.${i}.range" value="${esc(c.range || '')}" placeholder="Alcance"><input data-path="data.atkCustom.${i}.note" value="${esc(c.note || '')}" placeholder="Notas"><button class="dsx-x" data-act="atkdel" data-id="${esc(c.id)}" title="Remover">${I.x}</button></div>`).join('')}</div>` : '';
  const resEd = ed && (d.customRes || []).length ? `<div class="eatk">${(d.customRes || []).map((r, i) => `<div class="erow"><input data-path="data.customRes.${i}.n" value="${esc(r.n || '')}" placeholder="Nome"><label>Usos<input type="number" min="0" data-path="data.customRes.${i}.max" value="${+r.max || 0}"></label><select data-path="data.customRes.${i}.reset"><option value="long" ${r.reset !== 'short' ? 'selected' : ''}>descanso longo</option><option value="short" ${r.reset === 'short' ? 'selected' : ''}>descanso curto</option></select><button class="dsx-x" data-act="resdel" data-id="${esc(r.id)}" title="Remover">${I.x}</button></div>`).join('')}</div>` : '';
  const kindIc = (x) => (x.id === 'unarmed' ? I.fist : x.kind === 'ranged' ? I.bow : I.sword);

  const A = 'minmax(0,1fr) 78px 64px 200px 22px';
  const atkRows = D.attacks.map((x) => {
    const sub = [x.props?.length ? x.props.map((p) => R.PROP_PT[p.split(':')[0]] || p).join(', ') : '', x.prof === false ? '<span class="bad">sem proficiência</span>' : ''].filter(Boolean).join(' · ');
    const name = `${esc(x.n)}${x.mastery ? ` <span class="dsx-chip" title="${esc(R.MASTERY[x.mastery] || '')}">${esc(x.mastery)}</span>` : ''}`;
    return `<div class="tr" data-fk="atk:${esc(x.id)}">${nmH(kindIc(x), name, sub)}<span class="c">${esc(x.range || '—')}</span>
      <span class="c"><button class="dsx-btn" data-act="atk" data-id="${esc(x.id)}" title="Rolar o ataque contra o alvo mirado (Shift = vantagem, Ctrl = desvantagem)">${x.save ? `CD ${x.save.dc} <small>${R.ABS[x.save.ab]}</small>` : sg(x.bonus)}</button></span>
      <span class="c dsx-dmgs"><button class="dsx-btn g" data-act="dmg" data-id="${esc(x.id)}" title="Rolar só o dano">${dmgHTML(x.dmg)}</button>${x.vers ? `<button class="dsx-btn g" data-act="dmg" data-id="${esc(x.id)}" data-vers="1" title="Versátil: usando com as duas mãos">${dmgHTML(x.vers)}<small>2 mãos</small></button>` : ''}</span>
      ${x.src === 'custom' ? `<button class="dsx-x" data-act="atkdel" data-id="${esc(x.id.slice(2))}" title="Remover">${I.x}</button>` : '<span></span>'}</div>`;
  }).join('');
  const atkHead = `<b>Ataques</b><span class="c">Alcance</span><span class="c">Acerto</span><span class="c">Dano</span><span></span>`;
  const atkNote = D.extraAttacks ? `Ataque Extra: ${D.extraAttacks + 1} ataques por ação de Ataque` : 'mire o alvo com T antes de atacar';

  const rows = spellRows(a, D).filter((r) => !r.locked && r.prep && (r.sp.atk || r.sp.save || r.sp.dmg?.length || r.sp.heal || r.sp.temp));
  rows.sort((x, y) => x.lvl - y.lvl || x.sp.name.localeCompare(y.sp.name));
  const spells = rows.length ? tbl(A, `<b>Magias de combate</b><span class="c">Alcance</span><span class="c">Efeito</span><span class="c">Dano</span><span></span>`, rows.map((r) => {
    const s = spellSummary(a, r.sp, r.e);
    return `<div class="tr" data-fk="sp:${esc(String(r.e.id))}">${nmH(`<i class="sdot sch-${esc(r.sp.school || '')}">${SCHOOL_ICON[r.sp.school] || ''}</i>`, esc(r.sp.name), `${LV(r.lvl)} · ${esc(R.ACT_PT[r.sp.act] || '')}${r.sp.conc ? ' · <span class="dsx-chip c">Conc.</span>' : ''}`, `data-tip-spell="${esc(r.sp.id + '|' + (r.sp.ed || ''))}"`)}
      <span class="c">${esc(ptRange(r.sp.range) || '—')}</span>
      <span class="c"><button class="dsx-btn" data-act="cast" data-i="${r.i}" title="Conjurar">${esc(s.hit || '—')}</button></span>
      <span class="c dsx-dmgs"><button class="dsx-btn g" data-act="cast" data-i="${r.i}" title="Conjurar">${s.dm ? esc(s.dm) : I.wand}</button></span><span></span></div>`;
  }).join('')) : '';

  const acts = classActions(a, D);
  const groups = { action: [], bonus: [], reaction: [], free: [] };
  for (const x of acts) (groups[x.act] || groups.free).push(x);
  const G = 'minmax(0,1fr) 120px 74px';
  const actTbls = ['action', 'bonus', 'reaction', 'free'].filter((k) => groups[k].length).map((k) => tbl(G, `<b>${k === 'free' ? 'Sem ação / especial' : R.ACT_PT[k]}</b><span class="c">Usos</span><span></span>`, groups[k].map((x) => {
    const off = (x.res && x.res.used >= x.res.max && x.id !== 'sorcery') || x.noCost;
    return `<div class="tr" data-fk="act:${esc(x.id)}">${nmH(I[x.ic] || I.star, esc(x.n), esc(x.sub || ''))}<span class="c">${x.res ? usePips(x.res.max, x.res.used) : '—'}</span>
      <span class="r"><button class="dsx-btn g" data-act="cact" data-id="${esc(x.id)}" ${off ? 'disabled' : ''}>Usar</button></span></div>`;
  }).join(''))).join('');

  const R2 = 'minmax(0,1fr) 220px 22px';
  const resRows = D.res.map((r) => `<div class="tr" data-fk="res:${esc(r.id)}">${nmH(I.hourglass, esc(r.n), `${r.reset === 'short' ? 'descanso curto' : 'descanso longo'}${r.shortPlus1 ? ' · +1 no curto' : ''}`)}
      <span class="r">${r.pool ? `<span class="dsx-pool"><input type="number" value="${r.max - r.used}" min="0" max="${r.max}" data-respool="${r.id}" data-max="${r.max}" title="Pontos restantes"> / ${r.max}</span>`
        : r.max > 20 ? `<span class="dsx-pool"><b class="dsx-n">${r.max - r.used} / ${r.max}</b> <button class="dsx-btn g" data-act="useres" data-id="${r.id}">−1</button></span>`
        : usePips(r.max, r.used, 'respip', r.id)}</span>
      ${r.custom ? `<button class="dsx-x" data-act="resdel" data-id="${r.id.slice(2)}" title="Remover">${I.x}</button>` : '<span></span>'}</div>`).join('');

  return `<div class="dsx-ptitle">${I.sword}Combate</div>
    ${tbl(A, atkHead, atkRows || '<div class="tr"><span class="empty">Sem ataques — equipe uma arma no Inventário.</span></div>')}<p class="hint dsx-under">${atkNote}</p>${atkEd}
    <details class="dadd" ${ed ? 'open' : ''}><summary>+ Ataque personalizado</summary><div class="row wrap">${fld('NOME', '<input name="an">')}${fld('ACERTO', '<input name="ab" type="number" value="0">')}${fld('DANO', '<input name="ad" value="1d6">')}${fld('TIPO', `<select name="at">${Object.keys(R.DMG).filter((k) => k !== 'healing').map((k) => `<option value="${k}">${R.DMG[k]}</option>`).join('')}</select>`)}${fld('ALCANCE', '<input name="ar" placeholder="5 ft">')}<button data-act="atkadd" class="primary">Adicionar</button></div></details>
    ${spells}${actTbls}
    ${tbl(R2, '<b>Recursos</b><span class="r">Usos</span><span></span>', resRows || '<div class="tr"><span class="empty">Sem recursos de classe.</span></div>')}${resEd}
    <details class="dadd" ${ed ? 'open' : ''}><summary>+ Recurso personalizado</summary><div class="row wrap">${fld('NOME', '<input name="rn">')}${fld('USOS', '<input name="rm" type="number" value="1">')}${fld('RECUPERA', '<select name="rr"><option value="long">descanso longo</option><option value="short">descanso curto</option></select>')}<button data-act="resadd" class="primary">Adicionar</button></div></details>
    <div class="dsx-sec"><h5>${I.hand}Ações padrão</h5><div class="dsx-tags">${STD[D.ed].map(([k, n, t]) => `<button data-act="std" data-n="${k}" data-pt="${esc(n)}" title="${esc(t)}">${esc(n)}</button>`).join('')}</div></div>`;
}

// ---------------------------------------------------------------- aba Magias
function prepLimit(def, c, D) {
  const m = D.m[def.castAb];
  if (def.prepared === 'level') return { n: Math.max(1, m + c.lvl), label: 'preparadas' };
  if (def.prepared === 'half') return { n: Math.max(1, m + Math.floor(c.lvl / 2)), label: 'preparadas' };
  if (def.prepared === 'halfUp') return { n: Math.max(1, m + Math.floor(c.lvl / 2)), label: 'preparadas' };
  if (def.prepTable) return { n: def.prepTable(c.lvl), label: 'preparadas' };
  if (def.known) return { n: def.known(c.lvl), label: 'conhecidas' };
  return null;
}
const SPC = '20px minmax(0,1fr) 84px 92px 82px 22px';
function spellsTab(a, D, w) {
  const d = a.data;
  const rows = spellRows(a, D);
  const ed = !!w.edit && canControl(a);
  const O = d.ovr || {};
  const edBox = ed ? card(`${I.gear}Conjuração <small class="dimt">vazio = automático</small>`, `<div class="dsx-grid" style="grid-template-columns:repeat(3,1fr)">
      ${fld('ATRIBUTO', `<select data-path="data.ovr.castAb"><option value="">${D.casting.some((c) => !c.manual) ? 'da classe' : '— nenhum —'}</option>${AB.map((k) => `<option value="${k}" ${O.castAb === k ? 'selected' : ''}>${R.ABN[k]}</option>`).join('')}</select>`, 'dsx-fld')}
      ${fld('CD', ovIn(a, 'dc', D.casting[0]?.dcAuto ?? '—'), 'dsx-fld')}${fld('ATAQUE', ovIn(a, 'atk', D.casting[0] ? sg(D.casting[0].atkAuto) : '—'), 'dsx-fld')}</div>
      <div class="dsx-grid" style="grid-template-columns:repeat(9,1fr)">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lv) => fld(`${lv}º`, ovIn(a, 'slots.' + lv, D.auto.slots[lv - 1] || 0), 'dsx-fld')).join('')}</div>`) : '';
  const title = `<div class="dsx-ptitle">${I.sparkle}Magias</div>`;
  if (!D.casting.length && !rows.length) return title + edBox + `<div class="dsx-empty">${I.sparkle}<p>Este personagem não conjura magias.</p><p class="hint">Talentos como Iniciado em Magia e algumas espécies também dão magias — elas aparecem aqui.</p><button data-act="spadd" class="dsx-btn">${I.plus} Adicionar magia</button></div>`;
  const gem = (act, lv, k, used, tip) => `<i class="${k < used ? 'used' : ''}" data-act="${act}" ${lv ? `data-lv="${lv}"` : ''} data-i="${k}" title="${tip}"></i>`;
  const slotBox = (act, lv, n, used, tip) => `<div class="dsx-slot"><b>${lv}º</b><span class="dsx-pips">${Array.from({ length: n }, (_, k) => gem(act, act === 'slot' ? lv : 0, k, used, tip)).join('')}</span><small>${Math.max(0, n - used)}/${n}</small></div>`;
  const line = (n, when, inner) => `<div class="dsx-slots"><span class="lb"><b>${n}</b><small>${when}</small></span>${inner}</div>`;
  const slots = line('Espaços de magia', 'voltam no descanso longo', D.slots.map((n, i) => (n ? slotBox('slot', i + 1, n, +d.slotsUsed?.[i + 1] || 0, `Espaço de ${i + 1}º círculo — clique para gastar/recuperar`) : '')).join(''));
  const pact = D.pact ? line('Espaços de Pacto', 'voltam no descanso curto', slotBox('pact', D.pact.lv, D.pact.n, +d.pactUsed || 0, 'Espaço de Pacto — clique para gastar/recuperar')) : '';
  const only = !!w.sponly;
  const open = (w.spOpen ||= new Set());
  const { books, shared } = spellBooks(D.casting, d.classes || [], rows, D, (d.custom || []).map((c) => c.n));
  const fact = (l, v, cls = '', tip = '') => `<span class="fc ${cls}"${tip ? ` title="${esc(tip)}"` : ''}><small>${l}</small><b>${v}</b></span>`;
  const keyOf = (b) => b.cls || '-';
  const sel = books.length > 1 && books.some((b) => keyOf(b) === w.spBook) ? w.spBook : '';
  const left = D.slots.reduce((t, n, i) => t + Math.max(0, n - (+d.slotsUsed?.[i + 1] || 0)), 0), tot = D.slots.reduce((t, n) => t + n, 0);
  const bar = books.length > 1 ? `<div class="dsx-bks"><button data-act="spbook" data-k="" class="${sel ? '' : 'on'}"><b>Todas</b><small>${rows.length} magias</small></button>${books.map((b) => `<button data-act="spbook" data-k="${esc(keyOf(b))}" class="${sel === keyOf(b) ? 'on' : ''} ${b.pact ? 'pact' : b.c ? '' : 'other'}"><b>${b.c ? esc(b.c.manual ? 'Conjuração' : clsPT(b.cls)) : 'Outras'}</b><small>${b.pact ? `${Math.max(0, D.pact.n - (+d.pactUsed || 0))}/${D.pact.n} de Pacto` : b.slots ? `${left}/${tot} espaços` : `${b.rows.length} magias`}</small></button>`).join('')}</div>` : '';
  const list = books.filter((b) => !sel || keyOf(b) === sel).map((b) => {
    const c = b.c, def = c && R.classDef(c.cls, D.ed);
    let facts = '';
    if (c) {
      const lim = def ? prepLimit(def, c, D) : null, nc = def?.cantrips ? def.cantrips(c.lvl) : 0;
      const mine = b.rows.filter((r) => !r.e.always && !r.e.free && !r.e.will), sp = mine.filter((r) => r.lvl > 0);
      const n = lim?.label === 'preparadas' ? sp.filter((r) => r.e.prep).length : sp.length, hc = mine.length - sp.length;
      facts = fact('Atributo', R.ABS[c.ab], '', R.ABN[c.ab]) + fact('CD', c.dc) + fact('Ataque', sg(c.atk)) + (nc ? fact('Truques', `${hc}/${nc}`, hc > nc ? 'over' : '') : '')
        + (lim ? fact(lim.label, `${n}/${lim.n}`, n > lim.n ? 'over' : '', lim.label === 'preparadas' ? 'Marque as preparadas na bolinha à esquerda de cada magia' : 'Magias conhecidas') : '');
    }
    // Círculo da Terra: o terreno define as magias do círculo (2024: dá para trocar a cada descanso longo)
    const ci = c ? (d.classes || []).findIndex((x) => x.cls === c.cls) : -1, lands = ci >= 0 && subSpellsOf(d.classes[ci], D.ed)?.lands;
    if (lands) facts = `<label class="fc"><small>Terreno</small><select data-path="data.classes.${ci}.land"><option value="">— escolha —</option>${Object.keys(lands).map((k) => `<option value="${k}" ${d.classes[ci].land === k ? 'selected' : ''}>${landName(k)}</option>`).join('')}</select></label>` + facts;
    const by = {};
    for (const r of b.rows) (by[r.lvl] ||= []).push(r);
    const body = Object.keys(by).sort((x, y) => x - y).map((lv) => `<div class="splv"><div class="dsx-lv">${+lv ? `${lv}º círculo` : 'Truques'}</div>${by[lv].sort((x, y) => x.sp.name.localeCompare(y.sp.name)).map((r) => spRow(a, D, r, open)).join('')}</div>`).join('');
    const name = !c ? 'Talentos, espécie e outros' : c.manual ? 'Conjuração' : `${esc(clsPT(c.cls))} <i>${c.lvl}</i>`;
    return `<section class="dsx-book ${b.pact ? 'pact' : c ? '' : 'other'} "><header><div class="bk">${I[c ? (b.pact ? 'eye' : 'book') : 'star']}<b>${name}</b></div><div class="fcs">${facts}</div></header>
      ${b.slots ? slots : ''}${b.pact ? pact : ''}
      <div class="dsx-tbl" style="--cols:${SPC}">${body || '<p class="empty">Nenhuma magia desta classe ainda.</p>'}</div></section>`;
  }).join('');
  return `${title}${edBox}${bar}${shared ? `<section class="dsx-book">${slots}</section>` : ''}
    <div class="dsx-tools2"><input type="search" placeholder="Filtrar magias…" data-spq="1" value="${esc(w.el?.dataset.spq || '')}"><button data-act="sponly" class="dsx-btn g ${only ? 'on' : ''}" title="Mostrar só as preparadas">Só preparadas</button><button data-act="spadd" class="dsx-btn">${I.plus}<span>Adicionar magia</span></button></div>
    <div class="dsx-splist ${only ? 'only' : ''}">${list || '<p class="empty">Nenhuma magia.</p>'}</div>
    <p class="hint">Conjurar escolhe o círculo, gasta o espaço, marca a Concentração, mostra a magia no chat e rola ataque, dano, cura ou salvaguarda. Magias de área pedem para posicionar o gabarito no mapa e pegam os alvos dentro dele.</p>`;
}
function spRow(a, D, r, open) {
  const { e, i, sp, lvl } = r;
  const s = spellSummary(a, sp, e);
  const key = String(e.id);
  const isOpen = open.has(key);
  const comp = compTxt(sp);
  const chips = [sp.conc ? '<span class="dsx-chip c" title="Concentração">Conc.</span>' : '', sp.ritual ? '<span class="dsx-chip m" title="Ritual">Ritual</span>' : '', e.src && e.always ? `<span class="dsx-chip">${esc(e.src)}</span>` : '', r.free ? `<span class="dsx-chip">grátis ${r.free.max - r.free.used}/${r.free.max}</span>` : '', r.locked ? `<span class="dsx-chip">nível ${e.minLvl}</span>` : ''].join('');
  const prep = lvl === 0 ? `<span class="dsx-prep" title="Truque">${I.sparkle}</span>`
    : e.always || e.free || e.will ? `<span class="dsx-prep" title="Sempre preparada${e.src ? ` (${esc(e.src)})` : ''}">${I.star}</span>`
    : `<button class="dsx-prep" data-act="sprep" data-i="${i}" title="${e.prep ? 'Preparada' : 'Não preparada'} — clique para alternar"><i class="dsx-pip ${e.prep ? 'p1' : 'p0'}"></i></button>`;
  const sum = [s.hit, s.dm].filter(Boolean).join(' · ');
  return `<div class="tr spr ${r.prep ? '' : 'unprep'} ${r.locked ? 'locked' : ''} ${isOpen ? 'open' : ''}" data-name="${esc(sp.name.toLowerCase())}" data-fk="sp:${esc(key)}">
    ${prep}<button class="dsx-nm" data-act="spopen" data-k="${esc(key)}" data-tip-spell="${esc(sp.id + '|' + (sp.ed || ''))}"><span class="dsx-ic sdot sch-${esc(sp.school || '')}" title="${esc(R.SCHOOL_PT[sp.school] || '')}">${SCHOOL_ICON[sp.school] || ''}</span><span><b title="${esc(sp.name)}">${esc(sp.name)}${chips}</b><small>${esc(R.SCHOOL_PT[sp.school] || '')}${sum ? ` · ${esc(sum)}` : ''}</small></span></button>
    <span class="c">${esc(R.ACT_PT[sp.act] || ptTime(sp.time) || '—')}</span><span class="c">${esc(ptRange(sp.range) || '—')}</span>
    <span class="r"><button class="dsx-btn" data-act="cast" data-i="${i}" ${r.locked ? 'disabled title="Disponível em um nível mais alto"' : 'title="Conjurar"'}>Conjurar</button></span>
    <button class="dsx-x" data-act="spdel" data-i="${i}" title="Remover da ficha">${I.x}</button>
    ${isOpen ? `<div class="desc"><div class="dsx-spgrid"><div><small>TEMPO</small><b>${esc(ptTime(sp.time) || '—')}</b></div><div><small>ALCANCE</small><b>${esc(ptRange(sp.range) || '—')}</b></div><div><small>COMPONENTES</small><b>${esc(comp || '—')}</b></div><div><small>DURAÇÃO</small><b>${sp.conc ? 'Concentração, ' : ''}${esc(ptDur(sp.dur) || '—')}</b></div></div>${spellTags(sp)}<div class="ftext">${fmtText(sp.text)}${sp.higher ? `<p><b>${lvl ? 'Em círculos superiores.' : 'Melhoria de truque.'}</b> ${esc(sp.higher)}</p>` : ''}</div><p class="hint">${esc(sp.src || '')}${sp.page ? ` p.${sp.page}` : ''} · ${esc((sp.cls || []).join(', '))}</p></div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- aba Inventário
const itemGroup = (it) => (it.type === 'weapon' ? 'weapon' : it.type === 'armor' ? 'armor' : it.consumable || it.heal || it.type === 'consumable' ? 'consumable' : it.magic || it.type === 'magic' ? 'magic' : it.type === 'tool' ? 'tool' : 'gear');
const INV = 'minmax(0,1fr) 64px 92px 84px 70px 24px';
function invTab(a, D, w) {
  const d = a.data, ed = !!w?.edit && canControl(a);
  const items = (d.items || []).map((it, i) => ({ it, i }));
  const wt = items.reduce((s, { it }) => s + (+it.wt || 0) * (+it.qty || 1), 0);
  const att = items.filter(({ it }) => it.attuned).length;
  const coins = [['pp', 'PL', 'Peças de platina'], ['gp', 'PO', 'Peças de ouro'], ['ep', 'PE', 'Peças de electro'], ['sp', 'PP', 'Peças de prata'], ['cp', 'PC', 'Peças de cobre']];
  const groups = [['weapon', 'Armas'], ['armor', 'Armaduras e escudos'], ['consumable', 'Consumíveis'], ['magic', 'Itens mágicos'], ['tool', 'Ferramentas'], ['gear', 'Equipamento']];
  const encPct = Math.min(100, (wt / Math.max(1, D.carry)) * 100);
  const inner = groups.map(([g, n]) => {
    const L = items.filter(({ it }) => itemGroup(it) === g);
    return L.length ? tbl(INV, `<b>${n} <small>${L.length}</small></b><span class="c">Peso</span><span class="c">Qtd</span><span class="c">Estado</span><span></span><span></span>`, L.map(({ it, i }) => itemRow(it, i, ed)).join('')) : '';
  }).join('');
  return `<div class="dsx-ptitle">${I.bag}Inventário</div>
    <div class="dsx-invtop">
      <div class="dsx-coins">${coins.map(([c, ab, n]) => `<label class="dsx-coin c-${c}" title="${n}"><i>${ab}</i><input type="number" min="0" data-path="data.money.${c}" value="${+d.money?.[c] || 0}"></label>`).join('')}</div>
      <div class="dsx-enc" title="Capacidade de carga: FOR × 15"><small>Carga <b>${rnd(wt)}</b> / ${D.carry} lb</small><div class="bar ${encPct > 66 ? 'heavy' : ''}"><i style="width:${encPct}%"></i></div></div>
      <div class="dsx-attn ${att > 3 ? 'over' : ''}" title="Itens sintonizados (máximo 3)">${I.ring}<b>${att}</b>/3</div>
    </div>
    <div class="dsx-tags dsx-invadd">${[['weapon', 'Arma', 'sword'], ['armor', 'Armadura', 'armor'], ['gear', 'Equipamento', 'bag'], ['magic', 'Item mágico', 'ring'], ['custom', 'Personalizado', 'plus']].map(([k, n, ic]) => `<button data-act="itemadd" data-k="${k}">${I[ic]}${n}</button>`).join('')}</div>
    ${inner || `<div class="dsx-empty">${I.chest}<p>Inventário vazio.</p></div>`}
    <p class="hint">Equipe armas e armaduras no quadrado verde: a CA e os ataques se ajustam sozinhos. O quadrado roxo sintoniza. Itens mágicos +1/+2/+3 entram no acerto e no dano ou na CA.</p>`;
}
function itemRow(it, i, ed) {
  const eqable = it.type === 'weapon' || it.type === 'armor' || it.magic || it.type === 'magic';
  const ic = I[itemIconKey(it)] || I.bag;
  const name = ed
    ? `<span class="dsx-nm"><span class="dsx-ic">${ic}</span><span class="dsx-ited"><input data-path="data.items.${i}.name" value="${esc(it.name || '')}" placeholder="Nome"><input type="number" min="0" step="0.1" data-path="data.items.${i}.wt" value="${+it.wt || 0}" title="Peso unitário (lb)"><input data-path="data.items.${i}.note" value="${esc(it.note || '')}" placeholder="Notas"></span></span>`
    : `<button class="dsx-nm" data-act="iteminfo" data-i="${i}"><span class="dsx-ic">${ic}</span><span><b title="${esc(it.name)}">${esc(it.name)}</b><small>${esc([itemSub(it), it.note].filter(Boolean).join(' · '))}</small></span></button>`;
  const state = [
    eqable ? `<button class="dsx-sq eq ${it.equipped ? 'on' : ''}" data-act="itemeq" data-i="${i}" title="${it.equipped ? 'Equipado — clique para tirar' : 'Clique para equipar'}"></button>` : '',
    it.attune ? `<button class="dsx-sq att ${it.attuned ? 'on' : ''}" data-act="itematt" data-i="${i}" title="${it.attuned ? 'Sintonizado' : 'Requer sintonia — clique para sintonizar'}"></button>` : '',
    it.charges != null ? `<label class="dsx-chg" title="Cargas"><input type="number" data-path="data.items.${i}.charges" value="${+it.charges}">${it.maxCharges ? `<small>/${it.maxCharges}</small>` : ''}</label>` : '',
  ].join('');
  return `<div class="tr ${it.equipped ? 'eq' : ''} ${it.magic ? 'mag' : ''}" data-fk="it:${esc(String(it.id || it.name))}">${name}
    <span class="c dsx-wt">${it.wt ? `${rnd((+it.wt) * (+it.qty || 1))} lb` : '—'}</span>
    <span class="c dsx-qty"><button data-act="qty" data-i="${i}" data-d="-1" title="Menos">−</button><input type="number" min="0" data-path="data.items.${i}.qty" value="${+it.qty || 1}" title="Quantidade"><button data-act="qty" data-i="${i}" data-d="1" title="Mais">+</button></span>
    <span class="c dsx-state">${state || '—'}</span>
    <span class="r">${it.heal || it.consumable ? `<button class="dsx-btn g" data-act="itemuse" data-i="${i}">Usar</button>` : ''}</span>
    <button class="dsx-x" data-act="itemdel" data-i="${i}" title="Remover">${I.x}</button></div>`;
}
function itemSub(it) {
  if (it.type === 'weapon') { const b = R.WEAPONS.find((w) => w.id === it.base); return `${it.dmg || b?.d || ''} ${R.DMG[it.dt || b?.t] || ''}${it.bonus ? ` · +${it.bonus}` : ''}${b ? ` · ${b.props.map((p) => R.PROP_PT[p.split(':')[0]] || p).join(', ')}` : ''}`; }
  if (it.type === 'armor') { const b = R.ARMORS.find((x) => x.id === it.base); return b ? (b.type === 'shield' ? `+2 CA${it.bonus ? ` +${it.bonus}` : ''}` : `CA ${b.ac}${b.dex === 99 ? ' + DES' : b.dex ? ' + DES (máx. 2)' : ''}${it.bonus ? ` +${it.bonus}` : ''}${b.stealth ? ' · desv. Furtividade' : ''}`) : ''; }
  return [it.rarity ? R.RARITY_PT[it.rarity] || it.rarity : '', it.heal ? `cura ${it.heal}` : '', it.attune ? 'sintonia' : ''].filter(Boolean).join(' · ');
}

// ---------------------------------------------------------------- aba Características
const FT = 'minmax(0,1fr) 110px 24px';
function featsTab(a, D, w) {
  const d = a.data, ed = D.ed;
  const open = (w.open ||= new Set());
  const badge = (t, cls = '') => `<span class="dsx-chip ${cls}">${esc(t)}</span>`;
  const row = (key, title, badges, text, right = '', extra = '') => `<div class="tr ft ${open.has(key) ? 'open' : ''}">
      <button class="dsx-nm" data-act="ftoggle" data-k="${esc(key)}"><span class="dsx-ic">${open.has(key) ? '▾' : '▸'}</span><span><b>${esc(title)}</b>${badges ? `<small>${badges}</small>` : ''}</span></button>
      <span class="c">${right}</span>${extra || '<span></span>'}
      ${open.has(key) ? `<div class="desc"><div class="ftext">${fmtText(text || 'Descrição completa no livro (veja o Compêndio).')}</div></div>` : ''}</div>`;
  const table = (head, rows, empty = '—', btn = '') => tbl(FT, `<b>${head}</b><span class="c">${btn || 'Nível'}</span><span></span>`, rows || `<div class="tr"><span class="empty">${empty}</span></div>`);
  const out = [];
  for (const c of D.cls) {
    const def = R.classDef(c.cls, ed);
    const txt = DD.classText[ed]?.[c.cls] || DD.classText[ed === '2014' ? '2024' : '2014']?.[c.cls] || [];
    const names = [];
    if (txt.length) for (const f of txt.filter((f) => f.lvl <= c.lvl)) names.push([f.lvl, f.n, f.t]);
    else for (const [lv, fs] of Object.entries(def?.feat || {})) if (+lv <= c.lvl) for (const n of fs) names.push([+lv, n, '']);
    const sub = c.sub && DD.subclasses.find((s) => s.cls === c.cls && s.id === c.sub);
    if (sub) for (const f of sub.feats.filter((f) => f.lvl <= c.lvl)) names.push([f.lvl, f.n, f.t, true]);
    names.sort((x, y) => x[0] - y[0]);
    const keep = names.filter(([, n]) => !/Subclass$|Subclass Feature|Ability Score Improvement/.test(n));
    const mk = (L) => L.map(([lv, n, t]) => row(`${c.cls}:${n}:${lv}`, n, '', t, badge(`Nv ${lv}`, 'lv'))).join('');
    out.push(table(`${esc(clsPT(c.cls))} ${c.lvl}${!c.subName && c.plannedSub ? ' <small>(subclasse reservada)</small>' : ''}`, mk(keep.filter((x) => !x[3]))));
    if (c.subName || sub) out.push(table(esc(c.subName || sub?.name || 'Subclasse'), mk(keep.filter((x) => x[3]))));
  }
  if (d.species) {
    const spc = d.species.id ? get('species', d.species.id, d.species.ed || ed) || get('species', d.species.id, ed) : null;
    const tr = (spc?.traits || []).map((t) => row(`sp:${t.n}`, traitName(t.n), '', traitFull(t))).join('') || row('sp:all', d.species.name, badge('traços'), spc?.text || d.species.text || '');
    out.push(table(`${esc(d.species.name)}${d.sub?.name ? ` (${esc(d.sub.name)})` : ''} <small>espécie</small>`, tr));
  }
  if (d.background) {
    const bg = get('backgrounds', d.background.id, d.background.ed || ed);
    out.push(table('Antecedente', row('bg', d.background.name, bg?.feat ? badge(`talento: ${bg.feat}`) : d.background.feature ? badge(d.background.feature) : '', [bg?.text, bg?.equip ? `Equipamento: ${bg.equip}` : ''].filter(Boolean).join('\n\n'))));
  }
  const feats = (d.feats || []).map((f, i) => { const ft = get('feats', f.id, ed); return row(`ft:${f.id}:${i}`, f.name, (ft?.cat ? badge(ft.cat) : '') + (f.opt ? badge(f.opt, 'm') : ''), ft?.text || '', f.ab ? badge(`+1 ${R.ABS[f.ab]}`, 'lv') : '', `<button class="dsx-x" data-act="featdel" data-i="${i}" title="Remover talento">${I.x}</button>`); }).join('');
  out.push(table('Talentos', feats, 'Nenhum talento.', `<button data-act="featadd" class="dsx-btn g">${I.plus} Talento</button>`));
  const cust = (d.custom || []).map((f, i) => `<div class="tr ft custom"><span class="dsx-cust"><input data-path="data.custom.${i}.n" value="${esc(f.n)}" placeholder="Nome"><textarea data-path="data.custom.${i}.t" rows="2" placeholder="Descrição">${esc(f.t || '')}</textarea></span><span></span><button class="dsx-x" data-act="custdel" data-i="${i}" title="Remover">${I.x}</button></div>`).join('');
  out.push(table('Características personalizadas', cust, 'Itens, bênçãos, marcas… qualquer coisa extra.', `<button data-act="custadd" class="dsx-btn g">${I.plus} Nova</button>`));
  return `<div class="dsx-ptitle">${I.book}Características</div>${out.join('')}`;
}
function bioTab(a) {
  const b = a.data.bio || {};
  const f = (l, h) => fld(l, h, 'dsx-fld');
  const t = (k, n, rows = 3, ph = '') => f(n, `<textarea data-path="data.bio.${k}" rows="${rows}" placeholder="${esc(ph)}">${esc(b[k] || '')}</textarea>`);
  return `<div class="dsx-ptitle">${I.quill}Biografia</div><div class="dsx-bio">
    <div class="dsx-grid" style="grid-template-columns:2fr 1.4fr 1fr 1.2fr">${f('NOME COMPLETO', `<input data-path="data.realname" value="${esc(a.data.realname || '')}">`)}${f('TENDÊNCIA', `<input data-path="data.align" value="${esc(a.data.align || '')}" placeholder="ex.: Neutro e Bom">`)}${f('IDADE', `<input data-path="data.bio.age" value="${esc(b.age || '')}">`)}${f('ALTURA / PESO', `<input data-path="data.bio.size" value="${esc(b.size || '')}">`)}</div>
    ${t('appearance', 'APARÊNCIA', 3, 'Como os outros veem o personagem')}
    <div class="dsx-grid" style="grid-template-columns:1fr 1fr">${t('traits', 'TRAÇOS DE PERSONALIDADE', 3)}${t('ideals', 'IDEAIS', 3)}${t('bonds', 'VÍNCULOS', 3)}${t('flaws', 'DEFEITOS', 3)}</div>
    ${t('backstory', 'HISTÓRIA', 7, 'De onde veio, o que busca…')}
    ${f('ANOTAÇÕES', `<textarea data-path="data.notes" rows="6" placeholder="Pistas, aliados, dívidas…">${esc(a.data.notes || '')}</textarea>`)}</div>`;
}
function cfgTab(a, D) {
  const d = a.data;
  const F = (l, h) => fld(l, h, 'dsx-fld');
  const n = (path, l, v, ph = '') => F(l, `<input type="number" data-path="${path}" value="${esc(v ?? '')}" placeholder="${ph}">`);
  const lst = (path, l, v, ph = '') => F(l, `<input data-list="${path}" value="${esc((v || []).join(', '))}" placeholder="${esc(ph)}">`);
  const grid = (h) => `<div class="dsx-grid dsx-cfg">${h}</div>`;
  const users = Object.values(S.world.users).filter((u) => u.role !== 'gm');
  return `<div class="dsx-ptitle">${I.gear}Ajustes</div>
    ${card(`${I.shield}Combate`, grid(`
      ${F('CA', `<select data-path="data.ac.mode"><option value="auto" ${d.ac?.mode !== 'manual' ? 'selected' : ''}>automática (armadura)</option><option value="manual" ${d.ac?.mode === 'manual' ? 'selected' : ''}>manual</option></select>`)}
      ${d.ac?.mode === 'manual' ? n('data.ac.manual', 'CA MANUAL', d.ac?.manual ?? 10) : ''}${n('data.ac.bonus', 'BÔNUS DE CA', +d.ac?.bonus || 0)}${n('data.initBonus', 'BÔNUS DE INICIATIVA', +d.initBonus || 0)}
      ${n('data.speed', 'DESLOCAMENTO BASE', +d.speed || 30)}${n('data.speedBonus', 'BÔNUS DE DESLOC.', +d.speedBonus || 0)}${n('data.hpBonus', 'BÔNUS DE PV MÁX.', +d.hpBonus || 0)}${n('data.senses.dv', 'VISÃO NO ESCURO (ft)', +d.senses?.dv || 0)}
      ${n('data.spellAtkBonus', 'BÔNUS ATAQUE MÁGICO', +d.spellAtkBonus || 0)}${n('data.spellDcBonus', 'BÔNUS NA CD', +d.spellDcBonus || 0)}
      ${F('TAMANHO', `<select data-path="data.size">${['tiny', 'small', 'medium', 'large'].map((k) => `<option value="${k}" ${(d.size || 'medium') === k ? 'selected' : ''}>${R.SIZE_PT[k]}</option>`).join('')}</select>`)}
      ${F('ESTILO DE LUTA', `<select data-path="data.style"><option value="">—</option>${STYLES.map(([k, nn]) => `<option value="${k}" ${d.style === k ? 'selected' : ''}>${nn}</option>`).join('')}</select>`)}`)
      + (D.ed === '2024' ? lst('data.masteries', 'MAESTRIA EM ARMAS (ids das armas)', d.masteries, 'ex.: longsword, shortbow') : ''))}
    ${card(`${I.aura}Defesas <small class="dimt">tipos em inglês, separados por vírgula</small>`, grid(`${lst('data.res', 'RESISTÊNCIAS', d.res, 'ex.: fire, poison')}${lst('data.imm', 'IMUNIDADES', d.imm)}${lst('data.vuln', 'VULNERABILIDADES', d.vuln)}`)
      + `<p class="hint">${Object.entries(R.DMG).filter(([k]) => k !== 'healing').map(([k, v]) => `${k} = ${v}`).join(' · ')}</p>`)}
    ${card(`${I.tool}Proficiências <small class="dimt">além das da classe</small>`, grid(`${lst('data.profs.armor', 'ARMADURAS', d.profs?.armor, 'light, medium, heavy, shield')}${lst('data.profs.weapons', 'ARMAS', d.profs?.weapons, 'simple, martial, longsword…')}${lst('data.profs.tools', 'FERRAMENTAS', d.profs?.tools)}${lst('data.profs.langs', 'IDIOMAS', d.profs?.langs)}${lst('data.profs.saves', 'SALVAGUARDAS EXTRAS', d.profs?.saves, 'str, dex, con, int, wis, cha')}`))}
    ${card(`${I.gear}Ficha`, grid(`${n('data.xp', 'EXPERIÊNCIA (XP)', +d.xp || 0)}${F('COR', `<input type="color" data-path="data.accent" value="${esc(d.accent || '#c9a227')}">`)}
      ${isGM() ? F('ATRIBUÍDA A', `<select data-path="owner" data-nullable="1"><option value="">— Mestre —</option>${users.map((u) => `<option value="${u.id}" ${a.owner === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`) : ''}`))}`;
}

// ================================================================ ficha do monstro
const MCOL = 'minmax(0,1fr) minmax(150px,auto)';
function monHTML(a, w) {
  const d = a.data, mo = d.mon || {}, D = derive(a);
  const ctl = canControl(a);
  const mode = getSheetMode();
  if (!['bloco', 'editar'].includes(w.tab)) w.tab = 'bloco';
  const gmEdit = w.tab === 'editar' && isGM();
  keepScroll(w);
  const spdL = ['walk', 'burrow', 'climb', 'fly', 'swim'].filter((k) => mo.speed?.[k] != null);
  const spd = spdL.map((k) => (k === 'walk' ? `${mo.speed[k]} ft` : `${{ fly: 'voo', swim: 'natação', climb: 'escalada', burrow: 'escavação' }[k] || k} ${mo.speed[k]} ft${k === 'fly' && mo.speed.hover ? ' (pairar)' : ''}`)).join(', ');
  const cur = +d.hp?.cur || 0, max = +d.hp?.max || 1, tmp = +d.hp?.temp || 0;
  const pct = Math.max(0, Math.min(100, (cur / max) * 100));
  const state = cur <= 0 ? 'down' : cur <= max / 4 ? 'crit' : cur <= max / 2 ? 'hurt' : 'ok';
  const dia = (inner, lbl) => `<span class="dsx-dia">${inner}</span><small>${lbl}</small>`;
  const head = `<header class="dsx-head"${a.img ? ` style="--por:url('${esc(a.img)}')"` : ''}>
    <button data-act="smode" class="dsx-tog" title="${mode === 'dark' ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'}"><i></i></button>
    ${isGM() ? `<div class="dsx-tools"><button data-act="tab" data-tab="${gmEdit ? 'bloco' : 'editar'}" class="${gmEdit ? 'on' : ''}" title="${gmEdit ? 'Voltar ao bloco' : 'Editar o bloco de estatísticas'}">${I.quill}</button></div>` : ''}
    <div class="dsx-id"><input class="dname" data-path="name" value="${esc(a.name)}" spellcheck="false" title="${esc(a.name)}">
      <div class="dsx-cls" title="${esc(`${R.SIZE_PT[mo.size] || mo.size || ''} ${mo.type || ''}`)}">${esc(R.SIZE_PT[mo.size] || mo.size || '')} ${esc(mo.type || '')}${mo.align ? `, ${esc(mo.align)}` : ''}${mo.src ? `<em class="edb">${esc(mo.src)}${mo.page ? ` p.${mo.page}` : ''}</em>` : ''}</div></div>
    ${isGM() ? `<div class="dsx-acts"><button data-act="mrest" title="Restaurar: PV, usos por dia, recargas e ações lendárias">${I.moon}</button></div>` : ''}
    ${medal(esc(mo.cr || '0'), 'Nível de desafio')}
  </header>`;
  const abil = `<div class="dsx-abil">${AB.map((k) => `<div class="dsx-ab"><div class="p"><small>${R.ABS[k]}</small>
      <button class="abm" data-act="check" data-ab="${k}" title="Teste de ${R.ABN[k]}">${sg(D.m[k])}</button></div><span class="abs">${D.ab[k]}</span></div>`).join('')}</div>`;
  const col = `<div class="dsx-dark">
    <div class="dsx-por" data-act="img" title="Clique para trocar a imagem"><div class="pimg" style="${a.img ? `background-image:url('${esc(a.img)}')` : ''}">${a.img ? '' : `<span>${esc(initials(a.name))}</span>`}</div></div>
    <div class="dsx-acrow"><span style="position:relative" title="Classe de Armadura${mo.acNote ? ` (${esc(mo.acNote)})` : ''}">${SHIELD}<span class="acv">${D.ac}</span></span></div>
    <div class="dsx-badges">
      <button data-act="init" title="Rolar iniciativa">${dia(sg(D.init), 'Iniciativa')}</button>
      <div class="mid" title="${esc(spd)}">${dia(+mo.speed?.walk || 0, 'Desloc. (ft)')}</div>
      <div>${dia(sg(D.pb), 'Proficiência')}</div>
    </div>
    ${spdL.some((k) => k !== 'walk') ? `<div class="dsx-spd">${esc(spd)}</div>` : ''}
    <div class="dsx-lab">${I.heart}Pontos de vida</div>
    <div class="dsx-hp ${state}"><i class="fill" style="width:${pct}%"></i>${tmp ? `<i class="tmpf" style="width:${Math.min(100, (tmp / max) * 100)}%"></i>` : ''}
      <div class="v"><input type="number" data-path="data.hp.cur" value="${cur}" title="PV atuais"><span>/</span><input type="number" data-path="data.hp.max" value="${max}" title="PV máximo">${tmp ? `<em title="PV temporários">+${tmp}</em>` : ''}</div>
      <label class="t" title="PV temporários">TEMP<input type="number" data-path="data.hp.temp" value="${tmp}"></label></div>
    <div class="dsx-hpctl"><button data-act="hpdmg" class="dmg" title="Aplicar dano (valor do campo)">${I.minus}</button><input type="number" data-hpq="1" placeholder="dano / cura"><button data-act="hpheal" class="heal" title="Curar (valor do campo)">${I.plus}</button></div>
    ${mo.hd ? `<button class="dsx-btn g dsx-rollhp" data-act="mrollhp" title="Rolar os PV (${esc(mo.hd)})">${I.d20} Rolar PV · ${esc(mo.hd)}</button>` : ''}
  </div>`;
  let body;
  if (gmEdit) body = monEdit(a);
  else {
    const saves = AB.map((k) => `<div class="dsx-sv"><i class="dsx-pip ${D.saves[k].prof ? 'p1' : 'p0'}"></i><button class="sn" data-act="save" data-ab="${k}" title="Salvaguarda de ${R.ABN[k]}">${R.ABS[k]}</button><b>${sg(D.saves[k].b)}</b></div>`).join('');
    const skills = Object.entries(mo.skills || {}).map(([k, v]) => `<button data-act="skill" data-sk="${k}" title="Rolar ${esc(R.SKILLS[k]?.[0] || k)}">${esc(R.SKILLS[k]?.[0] || k)}<b>${sg(v)}</b></button>`).join('');
    const tag = (ic, title, txt) => (txt ? `<div class="dsx-sec"><h5>${I[ic] || ''}${title}</h5><div class="dsx-mtxt">${txt}</div></div>` : '');
    const attacksBy = Object.fromEntries(D.attacks.map((x) => [`${x.sec}:${x.i}`, x]));
    const dis = ctl ? '' : 'disabled';
    const sec = (k, title) => {
      if (!(mo[k] || []).length) return '';
      const leg = k === 'legendary' && mo.legUses ? `<span class="dsx-pips">${Array.from({ length: mo.legUses }, (_, i) => `<i class="${i < (+d.legUsed || 0) ? 'used' : ''}" data-act="leg" data-i="${i}" title="Ação lendária"></i>`).join('')}</span>` : '';
      const rows = mo[k].map((x, i) => {
        const atk = attacksBy[`${k}:${i}`];
        const key = `${k}_${i}`;
        const spent = atk?.recharge && d.spent?.[key];
        const used = atk?.perDay ? +d.used?.[key] || 0 : 0;
        const btns = atk ? [
          atk.bonus != null && atk.kind !== 'save' ? `<button class="dsx-btn" data-act="matk" data-id="${esc(atk.id)}" ${dis} title="Atacar">${sg(atk.bonus)}</button>` : '',
          atk.save ? `<button class="dsx-btn" data-act="muse" data-id="${esc(atk.id)}" ${dis} title="Usar (salvaguarda)">${atk.area ? '◈ ' : ''}CD ${atk.save.dc} <small>${R.ABS[atk.save.ab]}</small></button>` : '',
          atk.dmg.length ? `<button class="dsx-btn g" data-act="mdmg" data-id="${esc(atk.id)}" ${dis} title="Rolar o dano">${atk.dmg.map((p) => esc(p.d)).join(' + ')}</button>` : '',
          atk.recharge ? `<span class="dsx-chip ${spent ? 'rd' : ''}" title="Recarga ${atk.recharge}–6">${spent ? 'gasta' : 'pronta'}</span>${spent && ctl ? `<button class="dsx-btn g" data-act="mrech" data-id="${esc(atk.id)}" title="Rolar a recarga">${I.d20}</button>` : ''}` : '',
          atk.perDay ? `<span class="dsx-chip">${atk.perDay - used}/${atk.perDay} hoje</span>` : '',
        ].join('') : '';
        return `<div class="tr mtr"><div class="dsx-mtxt"><b>${esc(x.n)}.</b> ${linkSpells(esc(x.t))}</div><span class="r dsx-mbtn">${btns}</span></div>`;
      }).join('');
      return tbl(MCOL, `<b>${title}</b><span class="r">${leg}</span>`, `${k === 'legendary' && mo.legText ? `<div class="tr"><span class="empty">${esc(mo.legText)}</span></div>` : ''}${rows}`);
    };
    body = `<div class="dsx-two">
        <div>${card(`${I.shield}Salvaguardas`, `<div class="dsx-svs">${saves}</div>`)}</div>
        <div>${card(`${I.d20}Perícias`, skills ? `<div class="dsx-tags dsx-mskills">${skills}</div>` : '<p class="empty">—</p>')}</div></div>
      <div class="dsx-two">
        <div>${tag('eye', 'Sentidos', `${esc(mo.senses || '—')}; Percepção passiva ${D.pp}`)}${tag('scroll', 'Idiomas', esc(mo.langs || '—'))}${tag('star', 'Nível de desafio', `${esc(mo.cr || '0')} (${(+mo.xp || 0).toLocaleString('pt-BR')} XP${mo.xpLair ? `, ou ${(+mo.xpLair).toLocaleString('pt-BR')} no covil` : ''})`)}</div>
        <div>${tag('shield', 'Resistências', esc(mo.res || ''))}${tag('shield', 'Imunidades', esc(mo.imm || ''))}${tag('shield', 'Vulnerabilidades', esc(mo.vuln || ''))}${tag('aura', 'Imune a condições', (mo.cimm || []).map((c) => esc(R.CONDITIONS[c]?.n || c)).join(', '))}${tag('bag', 'Equipamento', esc(mo.gear || ''))}</div></div>
      ${sec('traits', 'Traços')}${sec('actions', 'Ações')}${sec('bonus', 'Ações bônus')}${sec('reactions', 'Reações')}${sec('legendary', 'Ações lendárias')}
      ${mo.lore ? `<details class="dsx-lore"><summary>Descrição</summary><div class="ftext">${fmtText(mo.lore)}</div></details>` : ''}
      ${isGM() ? `<div class="dsx-grid" style="grid-template-columns:1fr 120px">${fld('ATRIBUÍDA A', `<select data-path="owner" data-nullable="1"><option value="">— Mestre —</option>${Object.values(S.world.users).filter((u) => u.role !== 'gm').map((u) => `<option value="${u.id}" ${a.owner === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`, 'dsx-fld')}${fld('COR', `<input type="color" data-path="data.accent" value="${esc(d.accent || '#b3392f')}">`, 'dsx-fld')}</div>` : ''}`;
  }
  return `<div class="dsx dch mon ${mode}">${head}
    <div class="dsx-body"><aside class="dsx-col">${col}</aside>
      <div class="dsx-right">${abil}<section class="dsx-pane">${body}</section></div></div></div>`;
}
/** Nomes de magias dentro do texto (Spellcasting) viram links que abrem a descrição. */
function linkSpells(html) {
  if (!/Spellcasting|spell/i.test(html) || !DD.ready) return html;
  const names = new Set(DD.spells.map((s) => s.name.toLowerCase()));
  return html.replace(/\b([A-Z][a-z']+(?: (?:of |the |and )?[A-Z][a-z']+){0,4})\b/g, (x) => (names.has(x.toLowerCase()) ? `<a href="#" class="splink" data-spell="${esc(x)}">${x}</a>` : x));
}
function monEdit(a) {
  const mo = a.data.mon || {};
  const n = (k, l) => fld(l, `<input type="number" data-mon="${k}" value="${esc(mo[k] ?? '')}">`, 'dsx-fld');
  const t = (k, l) => fld(l, `<input data-mon="${k}" value="${esc(mo[k] ?? '')}">`, 'dsx-fld');
  const grid = (h) => `<div class="dsx-grid dsx-cfg">${h}</div>`;
  return `<div class="dsx-ptitle">${I.quill}Editar bloco</div>
    ${card(`${I.user}Identidade e defesa`, grid(`${t('size', 'TAMANHO (tiny…gargantuan)')}${t('type', 'TIPO')}${t('align', 'TENDÊNCIA')}${n('ac', 'CA')}${t('acNote', 'NOTA DA CA')}${t('hd', 'DADOS DE VIDA')}${t('cr', 'ND')}${n('xp', 'XP')}${n('pb', 'BP')}${n('init', 'INICIATIVA')}${n('pp', 'PERC. PASSIVA')}`))}
    ${card(`${I.d20}Atributos`, `<div class="dsx-grid" style="grid-template-columns:repeat(6,1fr)">${AB.map((k) => n(k, R.ABS[k])).join('')}</div>`)}
    ${card(`${I.shield}Defesas e sentidos`, grid(`${t('res', 'RESISTÊNCIAS')}${t('imm', 'IMUNIDADES')}${t('vuln', 'VULNERABILIDADES')}${t('senses', 'SENTIDOS')}${t('langs', 'IDIOMAS')}`))}
    ${card(`${I.gear}Bloco completo (JSON — avançado)`, `${fld('', `<textarea data-monjson="1" rows="18">${esc(JSON.stringify(mo, null, 1))}</textarea>`, 'dsx-fld')}<button data-act="monjson" class="dsx-btn">Aplicar JSON</button>
      <p class="hint">Ações têm o texto em “t” e a mecânica em “m” (atk.bonus, dmg[{d,t}], save{ab,dc,half}).</p>`)}`;
}

// ================================================================ ações da ficha
export async function dndAct(w, a, b, ev) {
  const ds = b.dataset, d = a.data;
  await ensureData();
  const D = derive(a);
  const refresh = () => import('./sheets.js').then((s) => s.refreshSheet(a.id));
  switch (ds.act) {
    case 'builder': return (await import('./dnd-builder.js')).openBuilder(a.id);
    case 'edit': { w.edit = !w.edit; return refresh(); }
    case 'smode': { setSheetMode(getSheetMode() === 'dark' ? 'light' : 'dark'); const sh = await import('./sheets.js'); for (const el of document.querySelectorAll('.win.sheet .dsx')) sh.refreshSheet(el.closest('.win').dataset.actor); return; }
    case 'clsadd': return setA(a, 'data.classes', [...(d.classes || []), { cls: '', lvl: 1, hp: [] }]);
    case 'clsdel': { const c = d.classes?.[+ds.i]; if (c?.cls && !confirm(`Tirar ${clsPT(c.cls)} ${c.lvl} da ficha?`)) return; return setA(a, 'data.classes', (d.classes || []).filter((_, i) => i !== +ds.i)); }
    case 'saveprof': {
      const k = ds.ab;
      if ((R.classDef(D.cls[0]?.cls, D.ed)?.saves || []).includes(k)) return toast('Essa proficiência vem da classe — para mudar o número, preencha o valor ao lado', 'err');
      const L = d.profs?.saves || [];
      return setA(a, 'data.profs.saves', L.includes(k) ? L.filter((x) => x !== k) : [...L, k]);
    }
    case 'check': return rollCheck(a, ds.ab, ev);
    case 'save': return rollSave(a, ds.ab, ev);
    case 'skill': return rollSkill(a, ds.sk, ev);
    case 'init': { const { rollInit } = await import('./dnd.js'); const cb = S.world.combat; const tk = tokenOf(a); const c = cb.active && tk && cb.list.find((x) => x.token === tk.id); return rollInit(a, ev, c?.id); }
    case 'skprof': { const cur = +d.profs?.skills?.[ds.sk] || 0; return setA(a, `data.profs.skills.${ds.sk}`, (cur + 1) % 3); }
    case 'exh': return setA(a, 'data.exhaustion', +ds.n);
    case 'insp': { setA(a, 'data.insp', !d.insp); return say(a, d.insp ? `${a.name} gasta a Inspiração Heroica.` : `${a.name} recebe Inspiração Heroica.`); }
    case 'concend': return endConc(a);
    case 'efxdel': return removeEffects(a, [ds.efxdel], 'acabou');
    case 'cond': case 'condadd': return condToggle(a, ds.act === 'cond' ? ds.c : null);
    case 'death': return rollDeath(a);
    case 'deathreset': return setA(a, 'data.death', { s: 0, f: 0 });
    case 'hpdmg': case 'hpheal': {
      const inp = $('[data-hpq]', w.el);
      const v = Math.abs(parseInt(inp?.value, 10) || 0);
      if (!v) { inp?.focus(); return toast('Digite um valor no campo ao lado primeiro', 'err'); }
      if (ds.act === 'hpdmg') applyDamage(a, [{ v }]); else applyHeal(a, v);
      return;
    }
    case 'atk': case 'matk': { const x = D.attacks.find((t) => t.id === ds.id); return x && (ds.act === 'matk' ? rollAttack(a, x, ev) : useAttack(a, x, ev)); }
    case 'muse': { const x = D.attacks.find((t) => t.id === ds.id); return x && useAttack(a, x, ev); }
    case 'dmg': case 'mdmg': { const x = D.attacks.find((t) => t.id === ds.id); return x && rollDamage(a, x, { vers: !!ds.vers }); }
    case 'mrech': { const x = D.attacks.find((t) => t.id === ds.id); return x && send('roll', { actor: a.name, img: a.img || '', label: `Recarga: ${x.n}`, expr: '1d6', meta: { dnd: { k: 'recharge', need: x.recharge, key: `${x.sec}_${x.i}`, n: x.n, actor: a.id } } }); }
    case 'leg': return setA(a, 'data.legUsed', +ds.i < (+d.legUsed || 0) ? +ds.i : +ds.i + 1);
    case 'mrest': return doRest(a, 'mon');
    case 'mrollhp': return rollMonHP(a);
    case 'monjson': {
      try { return setA(a, 'data.mon', JSON.parse($('[data-monjson]', w.el).value)); } catch { return toast('JSON inválido', 'err'); }
    }
    case 'atkadd': {
      const box = b.closest('.dadd');
      const g = (n) => box.querySelector(`[name=${n}]`)?.value;
      if (!g('an')) return toast('Dê um nome ao ataque', 'err');
      return setA(a, 'data.atkCustom', [...(d.atkCustom || []), { id: randomId(6), n: g('an'), bonus: +g('ab') || 0, d: g('ad') || '1d6', t: g('at'), range: g('ar') || '' }]);
    }
    case 'atkdel': return setA(a, 'data.atkCustom', (d.atkCustom || []).filter((x) => x.id !== ds.id));
    case 'resadd': {
      const box = b.closest('.dadd');
      const g = (n) => box.querySelector(`[name=${n}]`)?.value;
      if (!g('rn')) return toast('Dê um nome ao recurso', 'err');
      return setA(a, 'data.customRes', [...(d.customRes || []), { id: randomId(6), n: g('rn'), max: +g('rm') || 1, reset: g('rr') }]);
    }
    case 'resdel': return setA(a, 'data.customRes', (d.customRes || []).filter((x) => x.id !== ds.id));
    case 'respip': { const r = D.res.find((x) => x.id === ds.id); const i = +ds.i; return setA(a, `data.resUsed.${ds.id}`, i < r.used ? i : i + 1); }
    case 'useres': return spendRes(a, D, ds.id, 1, true);
    case 'cact': return doClassAction(a, ds.id, ev);
    case 'std': return stdAction(a, D, ds.n, ds.pt, ev);
    // magias
    case 'slot': { const lv = +ds.lv, i = +ds.i, used = +d.slotsUsed?.[lv] || 0; return setA(a, `data.slotsUsed.${lv}`, i < used ? i : i + 1); }
    case 'pact': { const i = +ds.i, used = +d.pactUsed || 0; return setA(a, 'data.pactUsed', i < used ? i : i + 1); }
    case 'needs': return (await import('./dnd-choices.js')).openNeeds(a);
    case 'spadd': return addSpell(a, D);
    case 'spdel': { const s = d.spells[+ds.i]; if (s?.always && !confirm(`${s.name} vem de ${s.src || 'uma característica'}. Remover mesmo assim?`)) return; return setA(a, 'data.spells', (d.spells || []).filter((_, i) => i !== +ds.i)); }
    case 'sprep': return setA(a, `data.spells.${+ds.i}.prep`, !d.spells[+ds.i]?.prep);
    case 'spopen': { const o = (w.spOpen ||= new Set()); o.has(ds.k) ? o.delete(ds.k) : o.add(ds.k); return refresh(); }
    case 'spbook': { w.spBook = ds.k; return refresh(); }
    case 'sponly': { w.sponly = !w.sponly; return refresh(); }
    case 'spinfo': { const s = d.spells[+ds.i]; const sp = get('spells', s.id, s.ed || D.ed) || s; return showSpell(sp); }
    case 'cast': { const e = d.spells[+ds.i]; return e && castSpell(a, e, ev); }
    // inventário
    case 'itemadd': return addItem(a, ds.k);
    case 'itemdel': { const it = d.items[+ds.i]; if (it && !confirm(`Remover ${it.name}?`)) return; return setA(a, 'data.items', (d.items || []).filter((_, i) => i !== +ds.i)); }
    case 'fav': { const P = favPools(a, D); const r = toggleFav(d.fav || [], ds.k, 8, (k) => resolveFavs([k], P).length > 0); if (r.full) return toast('Até 8 favoritos', 'err'); return setA(a, 'data.fav', r.list); }
    case 'iteminfo': return showItem(d.items[+ds.i]);
    case 'itemuse': return useItem(a, +ds.i);
    case 'itemeq': return equipItem(a, +ds.i);
    case 'itematt': {
      const it = d.items[+ds.i];
      if (!it.attuned && d.items.filter((x) => x.attuned).length >= 3) return toast('Limite de 3 itens sintonizados', 'err');
      return setA(a, `data.items.${+ds.i}.attuned`, !it.attuned);
    }
    case 'qty': { const it = d.items[+ds.i]; return setA(a, `data.items.${+ds.i}.qty`, Math.max(0, (+it.qty || 1) + +ds.d)); }
    // características
    case 'ftoggle': { const o = (w.open ||= new Set()); o.has(ds.k) ? o.delete(ds.k) : o.add(ds.k); return refresh(); }
    case 'featadd': return addFeat(a, D);
    case 'featdel': {
      const f = d.feats[+ds.i];
      if (!f || !confirm(`Remover o talento ${f.name}?${(d.spells || []).some((s) => s.src === f.name) ? ' As magias que ele deu também saem.' : ''}`)) return;
      send('actor.set', { id: a.id, path: 'data', value: { ...d, feats: d.feats.filter((_, i) => i !== +ds.i), spells: (d.spells || []).filter((s) => s.src !== f.name) } });
      return;
    }
    case 'custadd': return setA(a, 'data.custom', [...(d.custom || []), { n: 'Nova característica', t: '' }]);
    case 'custdel': return setA(a, 'data.custom', (d.custom || []).filter((_, i) => i !== +ds.i));
    // descansos
    case 'short': return shortRest(a, D);
    case 'long': return longRest(a, D);
  }
}
const COST_PT = (ed) => ({ psi: 'Dado(s) de Energia Psiônica', ki: ed === '2024' ? 'Ponto(s) de Foco' : 'Ponto(s) de Ki', sorcery: 'Ponto(s) de Feitiçaria', channel: 'uso(s) de Canalizar Divindade', inspiration: 'uso(s) de Inspiração de Bardo' });
/** Usa uma característica lida do texto (Flurry of Blows, Darkflight…): custo, usos, PV temporários, golpes e cartão no chat. */
async function useFeature(a, D, key, fxk) {
  const f = (D.feats || []).find((x) => x.key === key);
  if (!f) return;
  // Golpe Psíquico depende do ataque que acertou: vai para o último ataque deste personagem
  const RIDER = { psionicstrike: 'psi', stunningstrike: 'stun', colossusslayer: 'colossus', dreadfulstrike: 'dreadful', cunningstrike: 'cunning', brutalstrike: 'brutal', divinefury: 'divinefury', arcanejolt: 'jolt', bladeflourish: 'flourish', arcaneshot: 'arcaneshot', giantsmight: 'giantsmight', frenzy: 'frenzy' };
  if (RIDER[key] && !(key === 'giantsmight' || key === 'frenzy')) return (await import('./dnd.js')).riderLast(a, RIDER[key], f.n);
  // características que deixam um efeito ligado (Bladesong, Arma Sagrada…); já ativa = encerra sem gastar
  const go = await featureToggle(a, D, key);
  if (go === 'off' || go === 'no') return;
  let paid = false;
  if (f.cost) {
    const cr = D.res.find((x) => x.id === f.cost.res);
    const left = cr ? cr.max - cr.used : 0;
    const lbl = `${f.cost.n} ${COST_PT(D.ed)[f.cost.res]}`;
    let pay = !f.cost.alt;
    if (f.cost.alt) {
      const ans = await cask(`<h3>${I.star} ${esc(f.n.toUpperCase())}</h3><div class="ftext">${fmtText(f.t)}</div>
        <div class="slotpick"><button data-v="free"><b>Versão básica</b><small>sem custo</small></button><button data-v="pay" ${left >= f.cost.n ? '' : 'disabled'}><b>Gastar ${esc(lbl)}</b><small>restam ${left}</small></button></div>
        <div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
      if (!ans) return;
      pay = ans.v === 'pay';
    }
    if (pay) {
      if (!cr) return toast(`Sem ${COST_PT(D.ed)[f.cost.res]} na ficha`, 'err');
      if (!spendRes(a, D, f.cost.res, f.cost.n)) return;
      paid = true;
    }
  }
  if (f.poolId && !spendRes(a, D, f.poolId, 1)) return;
  // uso limitado: gastar o recurso opcional (ex.: um Dado Psiônico no Movimento Telecinético) devolve o uso esgotado
  if (f.max) {
    const ur = D.res.find((x) => x.id === 'f_' + f.key);
    const out = ur && ur.used >= ur.max;
    if (!(out && paid && f.cost?.alt) && !spendRes(a, D, 'f_' + f.key, 1)) return;
  }
  if (f.temp) {
    const hp = a.data.hp || {};
    if (f.temp > (+hp.temp || 0)) setA(a, 'data.hp', { ...hp, temp: f.temp });
  }
  fxk('feat');
  send('chat', { actor: a.name, img: a.img || '', text: `${a.name} usa ${f.n}${paid ? ` (gasta ${f.cost.n} ${COST_PT(D.ed)[f.cost.res]})` : ''}.`, meta: { dnd: { featCard: { actor: a.id, key: f.key, n: f.n, paid, temp: f.temp || 0 } } } });
  if (go) go();
  // dado psiônico pago: rola o dano (dado + mod.) ou o valor (Campo Protetor: redução = dado + INT)
  if (paid && f.cost.res === 'psi' && (f.rollAb || f.dmgT)) {
    const mv = f.rollAb ? +D.m[f.rollAb] || 0 : 0;
    const ex = `1d${D.psiDie || 6}${mv ? (mv > 0 ? '+' : '') + mv : ''}`;
    if (f.dmgT) rollDamage(a, { n: f.n, dmg: [{ d: ex, t: f.dmgT }] }, {});
    else send('roll', { actor: a.name, img: a.img || '', label: `${f.n} — dado psiônico${f.rollAb ? ` + ${R.ABS[f.rollAb] || f.rollAb.toUpperCase()}` : ''}`, expr: ex });
  }
  // golpes desarmados da característica (ex.: Rajada de Golpes: dois golpes)
  if (f.strikes && (!f.cost || paid)) {
    const un = D.attacks?.find((x) => x.id === 'unarmed');
    if (un) for (let i = 0; i < f.strikes; i++) setTimeout(() => rollAttack(a, un, null), 350 * (i + 1));
  }
}
function spendRes(a, D, id, n = 1, announce = false) {
  const r = D.res.find((x) => x.id === id);
  if (!r) return false;
  if (r.used + n > r.max) { toast(`${r.n}: sem usos restantes`, 'err'); return false; }
  setA(a, `data.resUsed.${id}`, r.used + n);
  if (announce) say(a, `${a.name} usa ${r.n} (${r.max - r.used - n}/${r.max} restantes).`);
  return true;
}
async function condToggle(a, c) {
  const tk = tokenOf(a);
  if (!tk) return toast('Coloque o personagem no mapa primeiro', 'err');
  if (!c) {
    const r = await cask(`<h3>CONDIÇÃO — ${esc(a.name)}</h3><div class="condpick">${Object.entries(R.CONDITIONS).filter(([k]) => k !== 'bloodied').map(([k, x]) => `<button data-v="${k}" class="${tk.conds?.includes(k) ? 'on' : ''}" title="${esc(x.d)}"><i>${x.i}</i><span>${esc(x.n)}</span></button>`).join('')}</div><div class="row"><span class="grow"></span><button data-x="1">Fechar</button></div>`, 'wide');
    if (!r) return;
    c = r.v;
  }
  const has = tk.conds?.includes(c);
  send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: has ? tk.conds.filter((x) => x !== c) : [...(tk.conds || []), c] } });
  if (c === 'concentrating' && has && a.data.conc) setA(a, 'data.conc', '');
  if (has) dropCondEffects(a, c);
}
function stdAction(a, D, k, pt, ev) {
  const tk = tokenOf(a);
  const addCond = (c) => tk && !tk.conds?.includes(c) && send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: [...(tk.conds || []), c] } });
  say(a, `${a.name} usa a ação ${pt || k}.`);
  if (k === 'Dodge') addCond('dodging');
  if (k === 'Hide') { rollSkill(a, 'stealth', ev, { dc: D.ed === '2024' ? 15 : undefined }); addCond('hidden'); }
  if (k === 'Search') rollSkill(a, 'perception', ev);
  if (k === 'Study') rollSkill(a, 'investigation', ev);
}
/** Botões de classe/espécie (ficha e HUD). */
export async function doClassAction(a, id, ev) {
  await ensureData();
  const D = derive(a);
  // efeito (animação e som) da característica para todos na mesa
  const fxk = (k) => { const me = tokenOf(a); if (me) send('fx', { scene: viewSceneId(), from: me.id, to: myTarget()?.token || me.id, kind: `dnd:${k}` }); };
  if (id.startsWith('useres:')) { if (spendRes(a, D, id.slice(7), 1, true)) fxk('res'); return; }
  if (id.startsWith('feat:')) return useFeature(a, D, id.slice(5), fxk);
  switch (id) {
    case 'rage': {
      // clicar de novo encerra a Fúria sem gastar outro uso
      const go = await featureToggle(a, D, 'rage');
      if (typeof go !== 'function' || !spendRes(a, D, 'rage', 1)) return;
      return go();
    }
    case 'pactweapon': { const it = await pickWeapon(a, 'Arma do Pacto', meleeWeapon); if (it) { setA(a, 'data.pactWeapon', it.id); say(a, `${a.name} faz de ${it.name} a sua Arma do Pacto.`); } return; }
    case 'reckless': { const go = await featureToggle(a, D, 'reckless'); if (typeof go === 'function') go(); return; }
    case 'innate': { const go = await featureToggle(a, D, 'innate'); if (typeof go === 'function' && spendRes(a, D, 'innate', 1, true)) { fxk('innate'); go(); } return; }
    case 'inspire': { if (!spendRes(a, D, 'inspiration', 1)) return; fxk('inspire'); return say(a, `${a.name} concede Inspiração de Bardo (d${D.inspDie}) ${myTarget() ? 'a ' + myTarget().name : 'a um aliado'}.`); }
    case 'secondwind': {
      if (!spendRes(a, D, 'secondwind', 1)) return;
      const lv = clsLvl(a.data, 'fighter') || 1;
      return rollDamage(a, { n: 'Retomar o Fôlego', dmg: [{ d: `1d10+${lv}`, t: 'healing' }] }, { heal: true, targets: tokenOf(a) ? [{ scene: viewSceneId(), token: tokenOf(a).id, name: a.name }] : [] });
    }
    case 'surge': { if (!spendRes(a, D, 'surge', 1)) return; fxk('surge'); return say(a, `${a.name} usa o Surto de Ação: uma ação adicional neste turno.`); }
    case 'layonhands': {
      const r = D.res.find((x) => x.id === 'layonhands');
      if (!r) return;
      const left = r.max - r.used;
      const tg = myTarget();
      const ans = await cask(`<h3>${I.hand} CURA PELAS MÃOS</h3><p>Pontos restantes: <b>${left}</b>. Alvo: <b>${esc(tg?.name || a.name)}</b> ${tg ? '' : '<small>(mire outro token para curar um aliado)</small>'}</p>${fld('PONTOS', `<input name="n" type="number" value="${Math.min(5, left)}" min="1" max="${left}">`)}<div class="row"><button data-v="ok" class="primary">Curar</button><span class="grow"></span><button data-x="1">Cancelar</button></div>`);
      const n = Math.min(left, Math.max(0, +ans?.n || 0));
      if (!ans || !n) return;
      setA(a, 'data.resUsed.layonhands', r.used + n);
      fxk('layonhands');
      return applyHeal(tg?.a || a, n);
    }
    case 'breath': return breath(a, D);
    case 'sneak': return rollDamage(a, { n: 'Ataque Furtivo', dmg: [{ d: `${D.sneak}d6`, t: 'piercing' }] }, {});
    case 'magicalcunning': {
      if (!D.pact) return toast('Sem espaços de Pacto', 'err');
      if (!spendRes(a, D, 'magicalcunning', 1)) return;
      setA(a, 'data.pactUsed', Math.max(0, (+a.data.pactUsed || 0) - Math.ceil(D.pact.n / 2)));
      return say(a, `${a.name} usa Astúcia Mágica e recupera espaços de Pacto.`);
    }
    case 'arcanerecovery': {
      // Recuperação Arcana: espaços somando até metade do nível de mago (arredondado para cima), nenhum de 6º círculo ou mais
      const r = D.res.find((x) => x.id === 'arcanerecovery');
      if (!r || r.used >= r.max) return toast('Recuperação Arcana já usada hoje', 'err');
      const lim = Math.ceil(clsLvl(a.data, 'wizard') / 2);
      const used = a.data.slotsUsed || {};
      const lvls = [1, 2, 3, 4, 5].filter((lv) => +used[lv] > 0);
      if (!lvls.length) return toast('Nenhum espaço gasto para recuperar', 'err');
      for (;;) {
        const ans = await cask(`<h3>${I.book} RECUPERAÇÃO ARCANA</h3><p>Recupere espaços gastos somando até <b>${lim}</b> círculos (nenhum de 6º ou mais).</p><div class="row wrap">${lvls.map((lv) => fld(`${lv}º CÍRCULO (gastos: ${used[lv]})`, `<input type="number" name="l${lv}" value="0" min="0" max="${used[lv]}">`)).join('')}</div><div class="row"><button data-v="ok" class="primary">Recuperar</button><span class="grow"></span><button data-x="1">Cancelar</button></div>`);
        if (!ans) return;
        const pick = Object.fromEntries(lvls.map((lv) => [lv, Math.max(0, Math.min(+used[lv], +ans[`l${lv}`] || 0))]));
        const sum = Object.entries(pick).reduce((s, [lv, n]) => s + lv * n, 0);
        if (!sum) return;
        if (sum > lim) { toast(`Passou do limite: ${sum} de ${lim} círculos`, 'err'); continue; }
        const nu = { ...used };
        for (const [lv, n] of Object.entries(pick)) nu[lv] = Math.max(0, +nu[lv] - n);
        send('actor.set', { id: a.id, path: 'data', value: { ...a.data, slotsUsed: nu, resUsed: { ...(a.data.resUsed || {}), arcanerecovery: r.used + 1 } } });
        return say(a, `${a.name} usa Recuperação Arcana e recupera ${Object.entries(pick).filter(([, x]) => x).map(([lv, x]) => `${x}× ${lv}º círculo`).join(', ')}.`);
      }
    }
    case 'sorcery': {
      // Fonte de Magia: gastar pontos, criar espaços ou converter espaços em pontos
      const r = D.res.find((x) => x.id === 'sorcery');
      if (!r) return;
      const left = r.max - r.used;
      const COST = { 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 };
      const used = a.data.slotsUsed || {};
      const canMake = Object.entries(COST).filter(([lv, c]) => c <= left && D.slots[lv - 1] && +used[lv] > 0);
      const canBurn = D.slots.map((n, i) => ({ lv: i + 1, left: n - (+used[i + 1] || 0) })).filter((x) => x.left > 0);
      const ans = await cask(`<h3>${I.sparkle} FONTE DE MAGIA</h3><p>Pontos de Feitiçaria: <b>${left}</b>/${r.max}</p>
        <div class="slotpick"><button data-v="spend" ${left ? '' : 'disabled'}><b>Gastar 1 ponto</b><small>metamagia ou outro uso</small></button>
        ${canMake.map(([lv, c]) => `<button data-v="make:${lv}"><b>Criar espaço de ${lv}º</b><small>custa ${c} pontos</small></button>`).join('')}
        ${canBurn.map((x) => `<button data-v="burn:${x.lv}" class="dim"><b>Espaço de ${x.lv}º → ${x.lv} pontos</b><small>restam ${x.left}</small></button>`).join('')}</div>
        <div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
      if (!ans) return;
      const [k, lvS] = ans.v.split(':');
      const lv = +lvS;
      if (k === 'spend') return spendRes(a, D, 'sorcery', 1, true);
      if (k === 'make') { send('actor.set', { id: a.id, path: 'data', value: { ...a.data, slotsUsed: { ...used, [lv]: Math.max(0, +used[lv] - 1) }, resUsed: { ...(a.data.resUsed || {}), sorcery: r.used + COST[lv] } } }); return say(a, `${a.name} converte ${COST[lv]} Pontos de Feitiçaria num espaço de ${lv}º círculo.`); }
      if (k === 'burn') { send('actor.set', { id: a.id, path: 'data', value: { ...a.data, slotsUsed: { ...used, [lv]: (+used[lv] || 0) + 1 }, resUsed: { ...(a.data.resUsed || {}), sorcery: Math.max(0, r.used - lv) } } }); return say(a, `${a.name} converte um espaço de ${lv}º círculo em ${lv} Pontos de Feitiçaria.`); }
      return;
    }
    default: {
      const map = { channel: 'channel', divinesense: 'divinesense', wildshape: 'wildshape', ki: 'ki', favored: 'favored', genius: 'genius', giant: 'giant', adrenaline: 'adrenaline', lucky: 'lucky', leader: 'leader', luck: 'luck', indomitable: 'indomitable' };
      if (map[id] && spendRes(a, D, map[id], 1, true)) fxk(id);
      return;
    }
  }
}
function breath(a, D) {
  const d = a.data;
  const anc = d.ancestry || 'red';
  const TYPE = { black: 'acid', blue: 'lightning', brass: 'fire', bronze: 'lightning', copper: 'acid', gold: 'fire', green: 'poison', red: 'fire', silver: 'cold', white: 'cold' };
  const t = TYPE[anc] || 'fire';
  const lvl = D.lvl;
  const dice = D.ed === '2024' ? `${lvl >= 17 ? 4 : lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1}d10` : `${lvl >= 16 ? 5 : lvl >= 11 ? 4 : lvl >= 6 ? 3 : 2}d6`;
  if (!spendRes(a, D, 'breath', 1)) return;
  const ab = D.ed === '2024' ? 'dex' : (['green', 'silver', 'white'].includes(anc) ? 'con' : 'dex');
  const dc = 8 + D.m.con + D.pb;
  const atk = { id: 'breath', n: 'Sopro', dmg: [{ d: dice, t }], save: { ab, dc, half: true }, area: D.ed === '2024' ? { shape: 'cone', size: 15 } : (['black', 'blue', 'brass', 'bronze', 'copper'].includes(anc) ? { shape: 'line', size: 30, width: 5 } : { shape: 'cone', size: 15 }) };
  return placeArea(a, atk);
}
async function rollMonHP(a) {
  const hd = a.data.mon?.hd;
  if (!hd) return;
  send('roll', { actor: a.name, img: a.img || '', label: 'Pontos de Vida', expr: hd, meta: { dnd: { k: 'mhp', actor: a.id } } });
}

// ---------------------------------------------------------------- magias
async function addSpell(a, D) {
  const { pickSpell } = await import('./dnd-comp.js');
  const classes = D.cls.map((c) => c.cls);
  const sp = await pickSpell({ classes, maxLvl: 9 });
  if (!sp) return;
  const list = a.data.spells || [];
  if (list.some((s) => s.id === sp.id)) return toast('Essa magia já está na ficha', 'err');
  const cls = D.casting.find((c) => (sp.cls || []).some((x) => x.toLowerCase() === c.cls))?.cls || D.casting[0]?.cls || '';
  const prepared = cls && R.classDef(cls, D.ed)?.prepared;
  setA(a, 'data.spells', [...list, { id: sp.id, name: sp.name, lvl: sp.lvl, prep: sp.lvl === 0 || !prepared, src: sp.src, ed: sp.ed, cls: cls || undefined }]);
  toast(`${sp.name} adicionada${sp.lvl && prepared ? ' — marque como preparada para usar' : ''}`);
}

// ---------------------------------------------------------------- área no mapa
/** Pede para posicionar o gabarito da área e rola com os alvos dentro dela. */
export async function placeArea(a, atk) {
  const iso = await import('./iso.js');
  const ar = atk.area;
  const spec = { shape: ar.shape === 'cone' ? 'cone' : ar.shape === 'line' ? 'ray' : ar.shape === 'cube' ? 'rect' : 'circle', len: ar.size, width: ar.width || 5, label: atk.n };
  const me = tokenOf(a);
  if (ar.shape === 'emanation' && me) spec.anchor = me.id;
  toast(`Posicione a área de ${atk.n}: clique e arraste no mapa (Esc cancela)`);
  iso.beginTemplate(spec, (tpl, sc) => {
    const ids = iso.tokensInTemplate(sc, tpl);
    const targets = ids.map((id) => ({ scene: sc.id, token: id, name: S.world.actors[sc.tokens[id].actor]?.name || sc.tokens[id].name }));
    const from = tokenOf(a)?.id || null;
    if (atk.dmg?.length) rollDamage(a, atk, { targets, save: atk.save, heal: atk.heal, spell: atk.spell, area: tpl });
    else if (atk.save) send('chat', { actor: a.name, img: a.img || '', text: `${atk.n}: salvaguarda de ${R.ABN[atk.save.ab]} CD ${atk.save.dc}.`, meta: { dnd: { k: 'savecard', n: atk.n, save: atk.save, targets, actor: a.id, spell: atk.spell || null, from, area: tpl, onfail: atk.onFail || undefined } } });
    else send('chat', { actor: a.name, img: a.img || '', text: `${atk.n}. Na área: ${targets.map((t) => t.name).join(', ') || 'ninguém'}.`, meta: { dnd: { k: 'areacard', n: atk.n, targets, actor: a.id, spell: atk.spell || null, from, area: tpl } } });
  });
}

// ---------------------------------------------------------------- inventário
async function addItem(a, k) {
  const { pickItem } = await import('./dnd-comp.js');
  if (k === 'custom') return setA(a, 'data.items', [...(a.data.items || []), { id: randomId(6), name: 'Item', type: 'gear', qty: 1, wt: 0 }]);
  const it = await pickItem(k);
  if (it) setA(a, 'data.items', [...(a.data.items || []), it]);
}
function equipItem(a, i) {
  const items0 = a.data.items || [];
  const it = items0[i];
  if (!it) return;
  const on2 = !it.equipped;
  const items = items0.map((x, k) => {
    if (k === i) return { ...x, equipped: on2 };
    // só uma armadura (e um escudo) equipados por vez
    if (on2 && it.type === 'armor' && x.type === 'armor' && x.equipped && (x.armor === 'shield') === (it.armor === 'shield')) return { ...x, equipped: false };
    return x;
  });
  setA(a, 'data.items', items);
}
export function showItem(it) {
  if (!it) return;
  const mi = it.magic ? get('items', it.magic, edition()) : null;
  return cask(`<h3>${esc(it.name)}</h3><p class="hint">${esc(itemSub(it))}${mi ? ` · ${esc(R.RARITY_PT[mi.rarity] || mi.rarity)}${mi.attune ? ' · requer sintonia' : ''} · <em>${esc(mi.src)}${mi.page ? ` p.${mi.page}` : ''}</em>` : ''}</p><div class="ftext">${fmtText(mi?.text || it.text || it.notes || '') || '<p class="hint">Sem descrição.</p>'}</div>
    <div class="row"><span class="grow"></span><button data-x="1">Fechar</button></div>`, 'wide');
}
export function useItem(a, i) {
  const it = a.data.items?.[i];
  if (!it) return;
  const items = [...a.data.items];
  if (it.heal) rollDamage(a, { n: it.name, dmg: [{ d: it.heal, t: 'healing' }] }, { heal: true, targets: myTarget() ? [{ scene: myTarget().scene, token: myTarget().token, name: myTarget().name }] : tokenOf(a) ? [{ scene: viewSceneId(), token: tokenOf(a).id, name: a.name }] : [] });
  else say(a, `${a.name} usa ${it.name}.`);
  if (it.charges != null && !it.consumable) { items[i] = { ...it, charges: Math.max(0, +it.charges - 1) }; return setA(a, 'data.items', items); }
  if ((+it.qty || 1) <= 1) items.splice(i, 1); else items[i] = { ...it, qty: +it.qty - 1 };
  setA(a, 'data.items', items);
}

// ---------------------------------------------------------------- talentos
/** Escolhas de um talento ao adicioná-lo pela ficha: +1 de atributo, opção (ex.: Golpe dos Gigantes) e magias. */
export async function featChoices(f, ed, D) {
  const out = { opt: '', ab: '', spells: [], plusAb: '' };
  const spec = f.spells;
  // passo 1: opção, atributo do +1, lista de magias e atributo de conjuração
  const need1 = f.choice || f.plus?.length || (spec && ((spec.classes?.length > 1 && !spec.college) || spec.abPick?.length > 1 || spec.college));
  let ch = {};
  if (need1) {
    const r = await cask(`<h3>${esc(f.name)}</h3><p class="hint">${esc(f.src || '')}</p>
      ${f.choice ? fld(f.choice.label, `<select name="opt">${f.choice.opts.map((o) => `<option>${esc(o)}</option>`).join('')}</select>`) : ''}
      ${f.plus?.length ? fld(f.saveProf ? 'ATRIBUTO (+1 E PROFICIÊNCIA NA SALVAGUARDA)' : 'AUMENTO DE ATRIBUTO (+1)', `<select name="plus">${f.plus.map((k) => `<option value="${k}">${R.ABN[k]}${D ? ` (${D.ab[k]})` : ''}</option>`).join('')}</select>`) : ''}
      ${spec?.college ? fld('FACULDADE', `<select name="college">${Object.keys(R.STRIX).map((k) => `<option>${k}</option>`).join('')}</select>`) : ''}
      ${spec?.classes?.length > 1 && !spec.college ? fld('LISTA DE MAGIAS', `<select name="cls">${spec.classes.map((c) => `<option value="${c}">${R.CLASS_PT[c] || c}</option>`).join('')}</select>`) : ''}
      ${spec?.abPick?.length > 1 ? fld('ATRIBUTO DE CONJURAÇÃO', `<select name="ab">${spec.abPick.map((k) => `<option value="${k}">${R.ABN[k]}${D ? ` (${sg(D.m[k])})` : ''}</option>`).join('')}</select>`) : ''}
      <div class="row"><button data-v="ok" class="primary">Continuar</button><span class="grow"></span><button data-x="1">Cancelar</button></div>`);
    if (!r) return null;
    out.opt = r.opt || (f.id === 'strixhaven-initiate' ? r.college : '') || '';
    out.plusAb = r.plus || '';
    ch = { cls: r.cls || spec?.classes?.[0], ab: r.ab || spec?.abPick?.[0], college: r.college || out.opt };
  } else if (spec) ch = { cls: spec.classes?.[0], ab: spec.abPick?.[0] };
  if (f.saveProf) out.ab = out.plusAb;
  // passo 2: magias
  if (spec?.picks?.length) {
    const picks = {};
    const blocks = spec.picks.map((p, k) => {
      const L = featPickCands(spec, p, ch, ed);
      const n = pickN(p, D?.pb || 2);
      return `<h5>${p.lvl ? `${p.lvl}º CÍRCULO` : 'TRUQUES'} — escolha ${n}${p.ritual ? ' (rituais)' : ''}${p.schools ? ` (${p.schools.map((s) => R.SCHOOL_PT[s]).join(' ou ')})` : ''}</h5><div class="fspk">${L.map((s) => `<label class="chk" title="${esc(String(s.text || '').slice(0, 300))}"><input type="checkbox" name="p${k}:${esc(s.id)}"><span>${esc(s.name)}</span></label>`).join('') || '<p class="empty">Nenhuma magia nesta lista.</p>'}</div>`;
    }).join('');
    for (;;) {
      const r = await cask(`<h3>${esc(f.name)} — magias</h3>${blocks}<div class="row"><button data-v="ok" class="primary">Adicionar</button><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'wide');
      if (!r) return null;
      let ok = true;
      spec.picks.forEach((p, k) => {
        picks[k] = Object.entries(r).filter(([nm, v]) => v === true && nm.startsWith(`p${k}:`)).map(([nm]) => nm.slice(nm.indexOf(':') + 1));
        if (picks[k].length !== pickN(p, D?.pb || 2)) ok = false;
      });
      if (ok) break;
      toast('Escolha a quantidade pedida em cada lista', 'err');
    }
    ch.picks = picks;
  }
  out.spells = featSpellEntries(f, ch, ed);
  out.spellAb = featAb(spec, ch);
  return out;
}
async function addFeat(a, D) {
  const { pickFeat } = await import('./dnd-comp.js');
  const f = await pickFeat();
  if (!f) return;
  const ch = await featChoices(f, D.ed, D);
  if (!ch) return;
  const d = a.data;
  const entry = { id: f.id, name: f.name, src: f.src, ed: f.ed, opt: ch.opt || undefined, ab: ch.ab || undefined };
  const abil = { ...d.abil };
  if (ch.plusAb) abil[ch.plusAb] = Math.min(20, (+abil[ch.plusAb] || 10) + 1);
  const spells = [...(d.spells || [])];
  for (const s of ch.spells) if (!spells.some((x) => x.id === s.id)) spells.push(s);
  send('actor.set', { id: a.id, path: 'data', value: { ...d, feats: [...(d.feats || []), entry], abil, spells } });
  toast(`${f.name} adicionado${ch.plusAb ? ` (+1 ${R.ABS[ch.plusAb]})` : ''}${ch.spells.length ? ` com ${ch.spells.length} magia(s)` : ''}`);
}

// ---------------------------------------------------------------- descansos
export function doRest(a, kind) {
  const D = derive(a);
  if (kind === 'mon') return send('actor.set', { id: a.id, path: 'data', value: { ...a.data, hp: { ...a.data.hp, cur: +a.data.hp.max, temp: 0 }, used: {}, spent: {}, legUsed: 0, conc: '', efx: {} } });
  return kind === 'long' ? longRest(a, D) : shortRest(a, D);
}
async function shortRest(a, D) {
  const d = a.data;
  const dice = Object.entries(D.hd).map(([s, n]) => ({ s: +s, left: n - (+d.hdUsed?.[s] || 0) })).filter((x) => x.left > 0);
  const ans = await cask(`<h3>${I.campfire} DESCANSO CURTO</h3><p>Gaste Dados de Vida para recuperar PV (cada um: dado + mod. de CON ${sg(D.m.con)}).</p>
    <div class="row wrap">${dice.map((x) => fld(`d${x.s} (restam ${x.left})`, `<input type="number" name="h${x.s}" value="0" min="0" max="${x.left}">`)).join('') || '<p class="empty">Sem Dados de Vida.</p>'}</div>
    <p class="hint">Recursos de descanso curto voltam ao máximo${D.pact ? ' (inclui os espaços de Pacto)' : ''}.</p><div class="row"><button data-v="ok" class="primary">Descansar</button><span class="grow"></span><button data-x="1">Cancelar</button></div>`);
  if (!ans) return;
  const used = { ...(d.hdUsed || {}) };
  const parts = [];
  for (const x of dice) { const n = Math.min(x.left, Math.max(0, +ans['h' + x.s] || 0)); if (n) { used[x.s] = (+used[x.s] || 0) + n; for (let i = 0; i < n; i++) parts.push(`1d${x.s}${D.m.con ? sg(D.m.con) : ''}`); } }
  const resUsed = { ...(d.resUsed || {}) };
  for (const r of D.res) if (r.reset === 'short') resUsed[r.id] = 0; else if (r.shortPlus1 && resUsed[r.id]) resUsed[r.id] = Math.max(0, resUsed[r.id] - 1);
  send('actor.set', { id: a.id, path: 'data', value: { ...d, hdUsed: used, resUsed, pactUsed: 0 } });
  removeEffects(a, E.endedBy(E.effectsOf(d), 'short'), 'acabou no descanso');
  if (parts.length) send('roll', { actor: a.name, img: a.img || '', label: 'Descanso curto — Dados de Vida', expr: parts.join('+'), meta: { dnd: { k: 'hdheal', actor: a.id } } });
  else say(a, `${a.name} faz um descanso curto.`);
}
async function longRest(a, D) {
  const d = a.data;
  if (!(await cask(`<h3>${I.moon} DESCANSO LONGO</h3><p>Recupera todos os PV, os espaços de magia, os recursos, os usos grátis de magias e ${D.ed === '2024' ? 'todos os' : 'metade dos'} Dados de Vida gastos. Exaustão −1.</p><div class="row"><button data-v="ok" class="primary">Descansar</button><span class="grow"></span><button data-x="1">Cancelar</button></div>`))) return;
  const used = {};
  const tot = Object.values(D.hd).reduce((s, n) => s + n, 0);
  let back = D.ed === '2024' ? tot : Math.max(1, Math.floor(tot / 2));
  for (const [s, n] of Object.entries(d.hdUsed || {})) { const r = Math.min(+n, back); back -= r; if (+n - r > 0) used[s] = +n - r; }
  send('actor.set', { id: a.id, path: 'data', value: { ...d, hp: { cur: D.hpMax - D.M.hpMax, max: D.hpMax - D.M.hpMax, temp: 0 }, efx: {}, slotsUsed: {}, pactUsed: 0, resUsed: {}, freeUsed: {}, hdUsed: used, death: { s: 0, f: 0 }, exhaustion: Math.max(0, (+d.exhaustion || 0) - 1), conc: '', mark: null } });
  const tk = tokenOf(a);
  const fxc = E.effectsOf(d).map((e) => e.cond);
  if (tk?.conds?.length) send('token.update', { scene: viewSceneId(), id: tk.id, patch: { conds: tk.conds.filter((c) => !fxc.includes(c) && !['unconscious', 'bloodied', 'concentrating', 'raging', 'dodging', 'hidden'].includes(c)) } });
  say(a, `${a.name} faz um descanso longo e recupera as forças.`);
}

// ================================================================ alterações de campo
export function dndSheetChange(a, t) {
  const p = t.dataset.path || '';
  if (p.startsWith('data.ovr.')) { setA(a, p, t.value === '' ? null : p === 'data.ovr.castAb' ? t.value : +t.value); return true; }
  if (t.dataset.clsname) {
    const v = t.value.trim();
    const id = Object.keys(R.CLASS_PT).find((k) => k === v.toLowerCase() || R.CLASS_PT[k].toLowerCase() === v.toLowerCase()) || v;
    setA(a, p, id);
    return true;
  }
  if (t.dataset.list) { send('actor.set', { id: a.id, path: t.dataset.list, value: t.value.split(',').map((x) => x.trim()).filter(Boolean) }); return true; }
  if (t.dataset.respool) { const max = +t.dataset.max; const v = Math.max(0, Math.min(max, +t.value || 0)); setA(a, `data.resUsed.${t.dataset.respool}`, max - v); return true; }
  if (t.dataset.mon) {
    const k = t.dataset.mon;
    const v = t.type === 'number' ? (t.value === '' ? null : +t.value) : t.value;
    setA(a, `data.mon.${k}`, v);
    return true;
  }
  if (t.dataset.hpq || t.dataset.spq || t.dataset.monjson) return true;
  return false;
}
export function dndOnChange() {}

// ================================================================ novo personagem
/** Pergunta como criar: assistente com as regras ou ficha em branco para preencher à mão. */
export async function newDndChar() {
  const ans = await cask(`<h3>${I.user} NOVO PERSONAGEM</h3><p>Como você quer criar a ficha?</p>
    <div class="slotpick"><button data-v="wiz"><b>Assistente passo a passo</b><small>espécie, classe, antecedente e atributos seguindo as regras</small></button>
    <button data-v="blank"><b>Ficha em branco</b><small>preencha tudo à mão, como na ficha de papel — tudo editável</small></button></div>
    <div class="row"><span class="grow"></span><button data-x="1">Cancelar</button></div>`, 'castdlg');
  if (!ans) return;
  if (ans.v === 'wiz') return (await import('./dnd-builder.js')).openBuilder(null);
  const data = { ...dndDefaults('dchar'), manual: true, classes: [{ cls: '', lvl: 1, hp: [] }], hp: { cur: 10, max: 10, temp: 0 } };
  send('actor.create', { kind: 'dchar', name: 'Novo Personagem', data, owner: isGM() ? null : undefined });
}

// ================================================================ início
export function initDndSheet() {
  // PV de monstro rolados / cura dos Dados de Vida
  on('chat', (m) => {
    const k = m.meta?.dnd;
    if (!k || !m.roll || m.user !== S.me?.id) return;
    const a = S.world.actors[k.actor];
    if (!a) return;
    if (k.k === 'mhp') setA(a, 'data.hp', { cur: m.roll.total, max: m.roll.total, temp: 0 });
    if (k.k === 'hdheal') applyHeal(a, m.roll.total);
  });
  // filtro de magias (sem redesenhar) e ± de PV na ficha (Enter)
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.dataset?.spq) return;
    const win = t.closest('.win');
    if (!win) return;
    win.dataset.spq = t.value;
    spFilter(win, t.value);
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.key !== 'Enter' || !t.dataset?.hpq) return;
    const win = t.closest('.win');
    const a = S.world.actors[win?.dataset.actor];
    const v = parseInt(t.value, 10);
    if (!a || !v) return;
    if (v < 0) applyDamage(a, [{ v: -v }]); else applyHeal(a, v);
    t.value = '';
  });
  // links de magia nos blocos de monstro
  document.addEventListener('click', async (e) => {
    const l = e.target.closest('.splink');
    if (!l) return;
    e.preventDefault();
    await ensureData();
    const sp = forEd(DD.spells).find((s) => s.name.toLowerCase() === l.dataset.spell.toLowerCase());
    if (sp) showSpell(sp);
  });
}

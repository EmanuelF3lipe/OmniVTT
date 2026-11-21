// Dragon Age RPG — ficha do personagem (no estilo da ficha oficial: habilidades em selos com os focos embaixo, Saúde,
// mana, Defesa, Armadura e Velocidade em destaque) e bloco do adversário. Inclui a subida de nível: Saúde, mana,
// avanço de habilidade (primária nos níveis pares, secundária nos ímpares) e as escolhas do nível da classe.
import { S, send, isGM } from './net.js';
import { esc, toast } from './util.js';
import { cask } from './cpr-ui.js';
import { DAD, ensureDA, C, AB, ABN, ABS, ABD, sg, norm, slug, RACES, raceKey, CLASSES, GROUPS, groupKey, CONDITIONS, SCHOOLS, XP, advCost } from './da-data.js';
import { isDAActor, derive, rollTest, rollAttack, castSpell, rollInit, showSpell, talentRank } from './da.js';
import { I } from './dnd-icons.js';
import { refreshSheet } from './sheets.js';

const num = (x) => (Number.isFinite(+x) ? +x : 0);
const setA = (a, path, value) => send('actor.set', { id: a.id, path, value });
const DEG = { novato: 'Novato', experiente: 'Experiente', mestre: 'Mestre' };
const NEXT_DEG = { novato: 'experiente', experiente: 'mestre' };

export function daSheetTitle(a) {
  if (a.kind === 'aadv') return `ADVERSÁRIO // ${a.name}`;
  const c = CLASSES[a.data?.cls];
  return `${c ? c.n.toUpperCase() : 'PERSONAGEM'} // ${a.name}`;
}

// ------------------------------------------------------------------ personagem
function abilBox(a, D, k) {
  const fs = (a.data.focus || []).filter((f) => f.ab === k);
  return `<div class="ash-ab" title="${esc(ABD[k])}">
    <button class="ash-abv" data-act="dtest" data-ab="${k}" title="Teste de ${ABN[k]}">${sg(D.ab[k])}</button>
    <div class="ash-abn"><b>${ABN[k]}</b>${a.data.adv?.[k] ? `<small title="Avanços gastos para a próxima graduação">${a.data.adv[k]}/${advCost(D.ab[k] + 1)} avanço</small>` : ''}</div>
    <input type="number" class="ash-abin" data-path="data.abil.${k}" value="${num(a.data.abil?.[k])}" title="Valor de ${ABN[k]}">
    <div class="ash-fs">${fs.map((f) => `<span class="ash-f"><button data-act="dtest" data-ab="${k}" data-f="${esc(f.f)}" title="Teste de ${ABN[k]} (${esc(f.f)})">${esc(f.f)} <b>${sg(D.ab[k] + (f.lvl >= 2 ? 3 : 2))}</b></button><button class="x" data-act="dfocusdel" data-i="${(a.data.focus || []).indexOf(f)}" title="Tirar o foco">×</button></span>`).join('')}</div>
  </div>`;
}
function statPanel(a, D) {
  const d = a.data;
  const hp = num(d.hp?.cur), mp = num(d.mp?.cur);
  return `<div class="ash-vit">
    <div class="ash-bar hp"><span>SAÚDE</span><div class="bar"><i style="width:${Math.max(0, Math.min(100, (hp / D.hpMax) * 100))}%"></i></div><input type="number" data-path="data.hp.cur" value="${hp}"><small>/</small><input type="number" data-path="data.hp.max" value="${num(d.hp?.max)}"></div>
    ${D.mpMax || d.cls === 'mago' ? `<div class="ash-bar mp"><span>MANA</span><div class="bar"><i style="width:${D.mpMax ? Math.max(0, Math.min(100, (mp / D.mpMax) * 100)) : 0}%"></i></div><input type="number" data-path="data.mp.cur" value="${mp}"><small>/</small><input type="number" data-path="data.mp.max" value="${num(d.mp?.max)}"></div>` : ''}
    <div class="ash-big">
      <div title="${a.kind === 'aadv' ? 'Defesa' : `Defesa = 10 + Destreza + escudo${D.trained ? '' : ' (Destreza com a penalidade da armadura sem treino)'}`}"><small>DEFESA</small><b>${D.def}</b></div>
      <div title="Valor da armadura"><small>ARMADURA</small><b>${D.ar}</b></div>
      <div title="${RACES[D.race] ? `Velocidade em metros (${RACES[D.race].n}: ${RACES[D.race].speed} + Destreza − penalidade)` : 'Velocidade em metros'}"><small>VELOCIDADE</small><b>${D.speed}</b></div>
      <div title="Iniciativa (Destreza + foco)"><small>INICIATIVA</small><button data-act="dinit">${sg(D.init)}</button></div>
      ${d.cls === 'mago' || D.spells.length ? `<div title="Poder de feitiço = 10 + Magia + foco"><small>P. FEITIÇO</small><b>${D.spellpower('')}</b></div>` : ''}
    </div></div>`;
}
function weaponsHTML(a, D) {
  const opts = C().weapons.filter((w) => w.dmg && w.dmg !== '—').map((w) => `<option value="${esc(w.id)}">${esc(w.name)} — ${esc(w.group)} ${esc(w.dmg)}</option>`).join('');
  return `<h4>${I.sword} ATAQUES</h4><div class="ash-atks">${D.attacks.map((x) => `<div class="ash-atk ${x.trained === false ? 'untr' : ''}">
      <button class="ash-roll" data-act="datk" data-id="${esc(x.id)}" title="Atacar o alvo mirado"><b>${esc(x.n)}</b><small>${esc(x.gname || '')}${x.range ? ` · ${x.range}${x.longRange && x.longRange !== x.range ? `/${x.longRange}` : ''} m` : ''}${x.trained === false ? ' · sem treino (−2, metade do dano)' : ''}</small></button>
      <span class="ash-atkv"><em>${sg(x.bonus)}</em><small>${esc(x.dice)}${x.mod ? sg(x.mod) : ''}</small></span>
      ${/^w\d+$/.test(x.id) ? `<button class="x" data-act="dwdel" data-i="${x.id.slice(1)}" title="Tirar a arma">×</button>` : '<span></span>'}</div>`).join('')}</div>
    <div class="row"><select id="daw-${a.id}" class="grow"><option value="">+ Adicionar arma…</option>${opts}</select><button data-act="dwadd">Adicionar</button></div>`;
}
function armorHTML(a, D) {
  const d = a.data;
  const arms = C().armor.filter((x) => !x.shield), sh = C().armor.filter((x) => x.shield);
  return `<h4>${I.armor} ARMADURA E ESCUDO</h4><div class="row wrap">
    <label class="fld grow"><span>ARMADURA</span><select data-path="data.armor"><option value="">Sem armadura</option>${arms.map((x) => `<option value="${x.id}" ${d.armor === x.id ? 'selected' : ''}>${esc(x.name)} — VA ${x.ar}, pen. −${x.pen}</option>`).join('')}</select></label>
    <label class="fld grow"><span>ESCUDO</span><select data-path="data.shield"><option value="">Sem escudo</option>${sh.map((x) => `<option value="${x.id}" ${d.shield === x.id ? 'selected' : ''}>${esc(x.name)} — +${x.def} Defesa</option>`).join('')}</select></label></div>
    ${D.armor && !D.trained ? `<p class="hint warn">Sem Treinamento com Armaduras para ${esc(D.armor.name)}: a penalidade −${D.pen} vai para a Destreza (e a Velocidade).</p>` : ''}
    ${D.shield && talentRank(d, 'estilo-de-arma-e-escudo') < 1 && D.shield.def > 1 ? '<p class="hint warn">Sem o talento Estilo de Arma e Escudo, o escudo dá no máximo +1 em Defesa.</p>' : ''}
    <div class="row wrap"><label class="fld"><span>DEFESA +</span><input type="number" data-path="data.defBonus" value="${num(d.defBonus)}"></label><label class="fld"><span>ARMADURA +</span><input type="number" data-path="data.arBonus" value="${num(d.arBonus)}"></label><label class="fld"><span>VELOC. +</span><input type="number" data-path="data.speedBonus" value="${num(d.speedBonus)}"></label><label class="fld"><span>INICIAT. +</span><input type="number" data-path="data.initBonus" value="${num(d.initBonus)}"></label></div>`;
}
function talentsHTML(a) {
  const d = a.data;
  const row = (t, i, spec) => {
    const x = (spec ? C().specializations : C().talents).find((y) => y.id === t.id);
    if (!x) return '';
    const deg = t.deg || 'novato';
    return `<div class="ash-tal ${spec ? 'spec' : ''}"><div class="ash-talh"><b>${spec ? I.crown : I.star} ${esc(x.name)}</b>
      <span class="ash-deg">${['novato', 'experiente', 'mestre'].map((g) => `<button data-act="ddeg" data-spec="${spec ? 1 : ''}" data-i="${i}" data-deg="${g}" class="${(['novato', 'experiente', 'mestre'].indexOf(deg) >= ['novato', 'experiente', 'mestre'].indexOf(g)) ? 'on' : ''}">${DEG[g]}</button>`).join('')}</span><button class="x" data-act="dtaldel" data-spec="${spec ? 1 : ''}" data-i="${i}" title="Tirar">×</button></div>
      <p class="ash-taltx">${['novato', 'experiente', 'mestre'].filter((g) => ['novato', 'experiente', 'mestre'].indexOf(g) <= ['novato', 'experiente', 'mestre'].indexOf(deg)).map((g) => `<span><i>${DEG[g]}:</i> ${esc(x[g] || '')}</span>`).join('')}</p></div>`;
  };
  const tOpts = C().talents.map((t) => `<option value="${t.id}">${esc(t.name)}${t.classes.length < 3 ? ` (${t.classes.join(', ')})` : ''}</option>`).join('');
  const sOpts = C().specializations.map((t) => `<option value="${t.id}">${esc(t.name)} (${t.classes.join(', ')})</option>`).join('');
  const cls = C().classes[d.cls];
  const powers = cls ? Object.entries(cls.levels).filter(([lv]) => +lv <= num(d.lvl || 1)).flatMap(([lv, L]) => L.filter((p) => !/^Novo |^Nova |Talento de Especiali|Bônus de Façanha$/.test(p.n) || /Bônus de Façanha/.test(p.n)).map((p) => ({ lv: +lv, ...p }))) : [];
  return `<h4>${I.star} TALENTOS</h4>${(d.talents || []).map((t, i) => row(t, i, false)).join('') || '<p class="empty">Nenhum talento.</p>'}
    <div class="row"><select id="dat-${a.id}" class="grow"><option value="">+ Talento…</option>${tOpts}</select><button data-act="dtaladd">Adicionar</button></div>
    <h4>${I.crown} ESPECIALIZAÇÕES</h4>${(d.spec || []).map((t, i) => row(t, i, true)).join('') || '<p class="empty">Nenhuma (a partir do nível 6).</p>'}
    <div class="row"><select id="das-${a.id}" class="grow"><option value="">+ Especialização…</option>${sOpts}</select><button data-act="dspecadd">Adicionar</button></div>
    ${powers.length ? `<h4>${I.book} PODERES DE CLASSE</h4>${powers.map((p) => `<details class="ash-pow"><summary><em>Nv ${p.lv}</em> ${esc(p.n)}</summary><p>${esc(p.t)}</p></details>`).join('')}` : ''}`;
}
function spellsHTML(a, D) {
  const d = a.data;
  const L = (d.spells || []).map((id) => C().spells.find((s) => s.id === id)).filter(Boolean).sort((x, y) => x.school.localeCompare(y.school) || x.name.localeCompare(y.name));
  const opts = C().spells.filter((s) => !(d.spells || []).includes(s.id)).sort((x, y) => x.name.localeCompare(y.name)).map((s) => `<option value="${s.id}">${esc(s.name)} — ${SCHOOLS[s.school]?.n || ''}, ${s.mp} PM${s.req && s.req !== 'nenhum' ? ` (req.: ${esc(s.req)})` : ''}</option>`).join('');
  return `<div class="ash-cast"><span>Poder de feitiço <b>${D.spellpower('')}</b></span>${Object.keys(SCHOOLS).map((s) => (D.spellpower(s) !== D.spellpower('') || (D.focus || []).some((f) => f.ab === 'mag' && norm(f.f) === norm(SCHOOLS[s].n)) ? `<span style="color:${SCHOOLS[s].c}">${SCHOOLS[s].n} <b>${D.spellpower(s)}</b></span>` : '')).join('')}<span>Mana <b>${num(d.mp?.cur)}/${D.mpMax}</b></span></div>
    <div class="ash-spells">${L.map((s) => `<div class="ash-sp" style="--sc:${SCHOOLS[s.school]?.c || '#c9a227'}"><button class="ash-roll" data-act="dcast" data-id="${s.id}" ${s.mp > num(d.mp?.cur) ? 'disabled' : ''}><i>${SCHOOLS[s.school]?.i || '✦'}</i><b>${esc(s.name)}</b><small>${esc(s.type)} · ${esc(s.time)} · NA ${s.tn}${s.test && s.test !== 'nenhum' ? ` · resiste ${esc(s.test)}` : ''}</small></button><em>${s.mp} PM</em><button data-act="dspinfo" data-id="${s.id}" title="Descrição">${I.info}</button><button class="x" data-act="dspdel" data-id="${s.id}" title="Esquecer">×</button></div>`).join('') || '<p class="empty">Nenhum feitiço.</p>'}</div>
    <div class="row"><select id="dasp-${a.id}" class="grow"><option value="">+ Feitiço…</option>${opts}</select><button data-act="dspadd">Aprender</button></div>`;
}
function focusAdder(a) {
  const F = C().focuses || {};
  return `<div class="row"><select id="daf-${a.id}" class="grow"><option value="">+ Foco…</option>${AB.map((k) => `<optgroup label="${ABN[k]}">${(F[k] || []).map((f) => `<option value="${k}|${esc(f.n)}">${esc(f.n)}</option>`).join('')}</optgroup>`).join('')}</select><button data-act="dfocusadd">Adicionar</button></div>`;
}
function charHTML(a, w) {
  const d = a.data;
  const D = derive(a);
  const cls = CLASSES[d.cls];
  const lvl = num(d.lvl) || 1;
  const nx = XP[Math.min(20, lvl + 1)] || 0, pv = XP[lvl] || 0;
  const pct = lvl >= 20 ? 100 : Math.max(0, Math.min(100, ((num(d.xp) - pv) / Math.max(1, nx - pv)) * 100));
  const canUp = lvl < 20 && (num(d.xp) >= nx || isGM());
  const art = a.img || '';
  const tabs = [['ficha', 'Ficha'], ['tal', 'Talentos'], ...(d.cls === 'mago' || (d.spells || []).length ? [['mag', 'Feitiços']] : []), ['eq', 'Equipamento'], ['bio', 'Histórico']];
  if (!tabs.some(([k]) => k === w.tab)) w.tab = 'ficha';
  const head = `<div class="ash-head" style="--acc:${esc(cls?.color || '#b8322a')}">
    <div class="ash-por" data-act="img" title="Trocar retrato">${art ? `<div class="pimg" style="background-image:url('${esc(art)}')"></div>` : `<div class="pimg"><span>${esc(a.name.slice(0, 1))}</span></div>`}<span class="plv" title="Nível">${lvl}</span></div>
    <div class="ash-id"><input class="ash-name" data-path="name" value="${esc(a.name)}">
      <div class="ash-sub">${cls ? `<b style="color:${cls.color}">${cls.icon} ${cls.n}</b>` : '<b>sem classe</b>'}<i>◆</i><span>${esc(RACES[raceKey(d.race)].n)}</span>${d.bgName ? `<i>◆</i><span>${esc(d.bgName)}</span>` : ''}${(d.spec || []).length ? `<i>◆</i><span>${(d.spec || []).map((s) => esc(C().specializations.find((x) => x.id === s.id)?.name || '')).join(', ')}</span>` : ''}</div>
      <div class="ash-xp"><div class="xpbar"><i style="width:${pct}%"></i></div><small>XP <input type="number" data-path="data.xp" value="${num(d.xp)}"> / ${lvl >= 20 ? '—' : nx.toLocaleString('pt-BR')}</small>${canUp ? `<button data-act="dlevel" class="primary">${I.up} Subir para o nível ${lvl + 1}</button>` : ''}</div>
      <div class="ash-btns">${d.built ? '' : `<button data-act="dbuild" class="primary">${I.quill} Assistente de criação</button>`}<button data-act="dinit">${I.bolt} Iniciativa</button><button data-act="drest">${I.campfire} Descansar</button></div></div>
    ${statPanel(a, D)}</div>`;
  const tb = `<div class="ash-tabs">${tabs.map(([k, n]) => `<button data-act="tab" data-tab="${k}" class="${w.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  let body = '';
  if (w.tab === 'ficha') body = `<div class="ash-abs">${AB.map((k) => abilBox(a, D, k)).join('')}</div>${focusAdder(a)}
      <h4>${I.shield} GRUPOS DE ARMAS</h4><div class="ash-groups">${Object.entries(GROUPS).map(([k, g]) => `<label class="ash-g ${(d.groups || []).includes(k) ? 'on' : ''}"><input type="checkbox" data-act="dgroup" data-g="${k}" ${(d.groups || []).includes(k) ? 'checked' : ''}><span>${esc(g.n)}</span><small>${ABS[g.ab]}</small></label>`).join('')}</div>
      ${weaponsHTML(a, D)}`;
  else if (w.tab === 'tal') body = talentsHTML(a);
  else if (w.tab === 'mag') body = spellsHTML(a, D);
  else if (w.tab === 'eq') body = `${armorHTML(a, D)}<h4>${I.bag} EQUIPAMENTO</h4><textarea data-path="data.gear" rows="5">${esc(d.gear || '')}</textarea>
      <h4>${I.coin} DINHEIRO</h4><div class="row"><label class="fld"><span>PEÇAS DE OURO</span><input type="number" data-path="data.money.po" value="${num(d.money?.po)}"></label><label class="fld"><span>PRATA</span><input type="number" data-path="data.money.pp" value="${num(d.money?.pp)}"></label><label class="fld"><span>COBRE</span><input type="number" data-path="data.money.pc" value="${num(d.money?.pc)}"></label></div>`;
  else body = `<div class="row wrap"><label class="fld grow"><span>RAÇA</span><select data-path="data.race">${Object.entries(RACES).map(([k, r]) => `<option value="${k}" ${raceKey(d.race) === k ? 'selected' : ''}>${r.n}</option>`).join('')}</select></label>
      <label class="fld grow"><span>CLASSE</span><select data-path="data.cls"><option value="">—</option>${Object.entries(CLASSES).map(([k, c]) => `<option value="${k}" ${d.cls === k ? 'selected' : ''}>${c.n}</option>`).join('')}</select></label>
      <label class="fld"><span>NÍVEL</span><input type="number" min="1" max="20" data-path="data.lvl" value="${lvl}"></label>
      <label class="fld"><span>COR</span><input type="color" data-path="data.accent" value="${/^#[0-9a-f]{6}$/i.test(d.accent || '') ? d.accent : '#b8322a'}"></label></div>
      <label class="fld"><span>HISTÓRICO</span><input data-path="data.bgName" value="${esc(d.bgName || '')}"></label>
      <label class="fld"><span>IDIOMAS</span><input data-path="data.langs" value="${esc(d.langs || '')}"></label>
      <label class="fld"><span>OBJETIVOS</span><textarea data-path="data.goal" rows="2">${esc(d.goal || '')}</textarea></label>
      <label class="fld"><span>LIGAÇÕES</span><textarea data-path="data.ties" rows="2">${esc(d.ties || '')}</textarea></label>
      <label class="fld"><span>APARÊNCIA E HISTÓRIA</span><textarea data-path="data.bio" rows="5">${esc(d.bio || '')}</textarea></label>
      <label class="fld"><span>ANOTAÇÕES</span><textarea data-path="data.notes" rows="4">${esc(d.notes || '')}</textarea></label>
      ${d.bg ? bgNote(d.bg) : ''}`;
  return `<div class="ash">${head}${tb}<div class="tabbody ash-body">${body}</div></div>`;
}
function bgNote(id) {
  const b = C().backgrounds.find((x) => x.id === id);
  if (!b) return '';
  return `<details class="ash-pow"><summary>${I.book} ${esc(b.name)} — o livro</summary>${b.text.split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('')}<ul>${b.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></details>`;
}

// ------------------------------------------------------------------ adversário
function advHTML(a) {
  const d = a.data;
  const adv = d.adv || {};
  const D = derive(a);
  const art = a.img || '';
  return `<div class="ash adv">
    <div class="ash-head" style="--acc:#8a1c1c">
      <div class="ash-por" data-act="img">${art ? `<div class="pimg" style="background-image:url('${esc(art)}')"></div>` : `<div class="pimg"><span>${esc(a.name.slice(0, 1))}</span></div>`}</div>
      <div class="ash-id"><input class="ash-name" data-path="name" value="${esc(a.name)}"><div class="ash-sub"><input data-path="data.adv.kind" value="${esc(adv.kind || '')}" placeholder="Tipo (cria das trevas, demônio…)"><span>ameaça</span><select data-path="data.adv.threat">${['menor', 'moderada', 'maior', 'terrível', 'lendária'].map((t) => `<option ${adv.threat === t ? 'selected' : ''}>${t}</option>`).join('')}${adv.threat && !['menor', 'moderada', 'maior', 'terrível', 'lendária'].includes(adv.threat) ? `<option selected>${esc(adv.threat)}</option>` : ''}</select></div>
        <div class="ash-btns"><button data-act="dinit">${I.bolt} Iniciativa ${sg(D.init)}</button><button data-act="drest">${I.moon} Restaurar Saúde${D.mpMax ? ' e mana' : ''}</button></div></div>
      ${statPanel(a, D)}</div>
    <div class="tabbody ash-body">
      <div class="ash-abs">${AB.map((k) => `<div class="ash-ab"><button class="ash-abv" data-act="dtest" data-ab="${k}">${sg(D.ab[k])}</button><div class="ash-abn"><b>${ABN[k]}</b></div><input type="number" class="ash-abin" data-path="data.adv.abil.${k}" value="${num(adv.abil?.[k])}">
        <div class="ash-fs">${(adv.focus || []).filter((f) => f.ab === k).map((f) => `<span class="ash-f"><button data-act="dtest" data-ab="${k}" data-f="${esc(f.f)}">${esc(f.f)} <b>${sg(D.ab[k] + 2)}</b></button></span>`).join('')}</div></div>`).join('')}</div>
      <div class="row wrap"><label class="fld"><span>VELOCIDADE</span><input type="number" data-path="data.adv.speed" value="${num(adv.speed)}"></label><label class="fld"><span>DEFESA</span><input type="number" data-path="data.adv.def" value="${num(adv.def)}"></label><label class="fld"><span>ARMADURA</span><input type="number" data-path="data.adv.ar" value="${num(adv.ar)}"></label><label class="fld"><span>TAMANHO</span><select data-path="data.size" data-num="1">${[1, 2, 3, 4].map((s) => `<option value="${s}" ${num(d.size || 1) === s ? 'selected' : ''}>${s}×${s}</option>`).join('')}</select></label></div>
      <h4>${I.sword} ATAQUES</h4><div class="ash-atks">${D.attacks.map((x, i) => `<div class="ash-atk"><button class="ash-roll" data-act="datk" data-id="${x.id}"><b>${esc(x.n)}</b><small>${x.kind === 'ranged' ? 'à distância' : 'corpo-a-corpo'}${x.pen ? ' · penetrante' : ''}</small></button><span class="ash-atkv"><em>${sg(x.bonus)}</em><small>${esc(x.dice)}${x.mod ? sg(x.mod) : ''}</small></span>
        <span class="ash-atked"><input data-path="data.adv.attacks.${i}.n" value="${esc(adv.attacks[i].n)}"><input type="number" data-path="data.adv.attacks.${i}.atk" value="${num(adv.attacks[i].atk)}"><input data-path="data.adv.attacks.${i}.dmg" value="${esc(adv.attacks[i].dmg)}"><button class="x" data-act="dadvatkdel" data-i="${i}">×</button></span></div>`).join('')}</div>
      <div class="row"><button data-act="dadvatkadd">+ Ataque</button></div>
      ${D.spells.length ? `<h4>${I.sparkle} FEITIÇOS <small>poder de feitiço ${D.spellpower('')}</small></h4><div class="ash-spells">${D.spells.map((id) => C().spells.find((s) => s.id === id)).filter(Boolean).map((s) => `<div class="ash-sp" style="--sc:${SCHOOLS[s.school]?.c}"><button class="ash-roll" data-act="dcast" data-id="${s.id}"><i>${SCHOOLS[s.school]?.i}</i><b>${esc(s.name)}</b><small>NA ${s.tn} · ${s.mp} PM</small></button><em>${s.mp} PM</em><button data-act="dspinfo" data-id="${s.id}">${I.info}</button><span></span></div>`).join('')}</div>` : ''}
      <h4>${I.star} CARACTERÍSTICAS ESPECIAIS</h4>${(adv.feats || []).map((f) => `<p class="ash-feat"><b>${esc(f.n)}:</b> ${esc(f.t)}</p>`).join('') || '<p class="empty">—</p>'}
      ${adv.text ? `<h4>${I.book} DESCRIÇÃO</h4>${String(adv.text).split('\n\n').map((p) => `<p class="ash-lore">${esc(p)}</p>`).join('')}` : ''}
    </div></div>`;
}

export function daSheetHTML(a, w) {
  if (!DAD.ready) { ensureDA().then(() => refreshSheet(a.id)); return '<p class="hint">Carregando o conteúdo dos livros…</p>'; }
  return a.kind === 'aadv' ? advHTML(a) : charHTML(a, w);
}

// ------------------------------------------------------------------ ações
export async function daAct(w, a, b) {
  const ds = b.dataset;
  const d = a.data;
  const D = derive(a);
  const sel = (id) => w.el.querySelector(`#${id}-${a.id}`)?.value || '';
  switch (ds.act) {
    case 'dtest': return rollTest(a, ds.ab, ds.f || '');
    case 'dinit': return rollInit(a);
    case 'datk': { const atk = D.attacks.find((x) => x.id === ds.id); if (atk) rollAttack(a, atk); return; }
    case 'dcast': return castSpell(a, ds.id);
    case 'dspinfo': return showSpell(ds.id);
    case 'drest': setA(a, 'data.hp.cur', D.hpMax); if (D.mpMax) setA(a, 'data.mp.cur', D.mpMax); return toast('Saúde e mana restauradas');
    case 'dbuild': return (await import('./da-builder.js')).openDaBuilder(a.id);
    case 'dlevel': return levelUp(a);
    case 'dgroup': { const g = new Set(d.groups || []); g.has(ds.g) ? g.delete(ds.g) : g.add(ds.g); return setA(a, 'data.groups', [...g]); }
    case 'dfocusdel': { const f = [...(d.focus || [])]; f.splice(+ds.i, 1); return setA(a, 'data.focus', f); }
    case 'dfocusadd': {
      const v = sel('daf');
      if (!v) return;
      const [ab, f] = v.split('|');
      const L = [...(d.focus || [])];
      const ex = L.find((x) => x.ab === ab && norm(x.f) === norm(f));
      if (ex) { if ((num(d.lvl) || 1) < 11) return toast('Esse foco já está na ficha (dobrar o foco só a partir do nível 11)', 'err'); ex.lvl = 2; } else L.push({ ab, f, lvl: 1 });
      return setA(a, 'data.focus', L);
    }
    case 'dwadd': {
      const w0 = C().weapons.find((x) => x.id === sel('daw'));
      if (!w0) return;
      return setA(a, 'data.weapons', [...(d.weapons || []), { base: w0.id, name: w0.name, group: groupKey(w0.group), dmg: w0.dmg, str: w0.str }]);
    }
    case 'dwdel': { const L = [...(d.weapons || [])]; L.splice(+ds.i, 1); return setA(a, 'data.weapons', L); }
    case 'dtaladd': case 'dspecadd': {
      const id = sel(ds.act === 'dtaladd' ? 'dat' : 'das');
      if (!id) return;
      const key = ds.act === 'dtaladd' ? 'talents' : 'spec';
      if ((d[key] || []).some((t) => t.id === id)) return toast('Já está na ficha: suba a graduação', 'err');
      return setA(a, `data.${key}`, [...(d[key] || []), { id, deg: 'novato' }]);
    }
    case 'ddeg': { const key = ds.spec ? 'spec' : 'talents'; const L = structuredClone(d[key] || []); L[+ds.i].deg = ds.deg; return setA(a, `data.${key}`, L); }
    case 'dtaldel': { const key = ds.spec ? 'spec' : 'talents'; const L = [...(d[key] || [])]; L.splice(+ds.i, 1); return setA(a, `data.${key}`, L); }
    case 'dspadd': { const id = sel('dasp'); if (id && !(d.spells || []).includes(id)) setA(a, 'data.spells', [...(d.spells || []), id]); return; }
    case 'dspdel': return setA(a, 'data.spells', (d.spells || []).filter((x) => x !== ds.id));
    case 'dadvatkadd': return setA(a, 'data.adv.attacks', [...(d.adv?.attacks || []), { n: 'Ataque', atk: 2, dmg: '1d6+2' }]);
    case 'dadvatkdel': { const L = [...(d.adv?.attacks || [])]; L.splice(+ds.i, 1); return setA(a, 'data.adv.attacks', L); }
  }
}
export function daSheetChange(actor, t) {
  // o tamanho do adversário vale para os tokens já no mapa
  if (t.dataset?.path === 'data.size' && actor.kind === 'aadv') {
    const v = +t.value || 1;
    send('actor.set', { id: actor.id, path: 'data.size', value: v });
    for (const sc of Object.values(S.world.scenes)) for (const tk of Object.values(sc.tokens)) if (tk.actor === actor.id) send('token.update', { scene: sc.id, id: tk.id, patch: { size: v } });
    return true;
  }
  return false;
}
export function daOnChange() {}

// ------------------------------------------------------------------ subir de nível
const roll1d6 = () => 1 + Math.floor(Math.random() * 6);
async function levelUp(a) {
  await ensureDA();
  const d = a.data;
  const D = derive(a);
  const lv = (num(d.lvl) || 1) + 1;
  if (lv > 20) return;
  const cls = C().classes[d.cls];
  if (!cls) return toast('Escolha a classe do personagem primeiro (aba Histórico)', 'err');
  const feats = cls.levels[lv] || [];
  const prim = lv % 2 === 0;
  const pool = prim ? cls.prim : cls.sec;
  const hpGain = lv <= 10 ? roll1d6() + D.ab.con : D.ab.con;
  const mpGain = d.cls === 'mago' ? (lv <= 10 ? roll1d6() + D.ab.mag : D.ab.mag) : 0;
  const has = (re) => feats.some((f) => re.test(f.n));
  const tOpts = C().talents.filter((t) => t.classes.includes(d.cls)).map((t) => { const cur = (d.talents || []).find((x) => x.id === t.id); return cur?.deg === 'mestre' ? '' : `<option value="${t.id}">${esc(t.name)}${cur ? ` → ${DEG[NEXT_DEG[cur.deg]]}` : ''}${t.req && t.req !== 'nenhum' ? ` (req.: ${esc(t.req)})` : ''}</option>`; }).join('');
  const sOpts = C().specializations.filter((t) => t.classes.includes(d.cls) && !(d.spec || []).some((x) => x.id === t.id)).map((t) => `<option value="${t.id}">${esc(t.name)} (req.: ${esc(t.req)})</option>`).join('');
  const spOpts = C().spells.filter((s) => !(d.spells || []).includes(s.id)).sort((x, y) => x.name.localeCompare(y.name)).map((s) => `<option value="${s.id}">${esc(s.name)} — ${SCHOOLS[s.school]?.n}${s.req && s.req !== 'nenhum' ? ` (req.: ${esc(s.req)})` : ''}</option>`).join('');
  const F = C().focuses || {};
  const fOpts = AB.map((k) => `<optgroup label="${ABN[k]}">${(F[k] || []).map((f) => `<option value="${k}|${esc(f.n)}">${esc(f.n)}${(d.focus || []).some((x) => x.ab === k && norm(x.f) === norm(f.n)) ? (lv >= 11 ? ' (dobrar: +3)' : ' (já tem)') : ''}</option>`).join('')}</optgroup>`).join('');
  const gOpts = Object.entries(GROUPS).filter(([k]) => !(d.groups || []).includes(k)).map(([k, g]) => `<option value="${k}">${g.n}</option>`).join('');
  const specOwned = (d.spec || []).filter((x) => x.deg !== 'mestre');
  const r = await cask(`<h3>${I.up} NÍVEL ${lv} — ${esc(a.name)}</h3>
    <div class="dalv"><p>Saúde <b>+${hpGain}</b> ${lv <= 10 ? `(1d6 + Constituição ${sg(D.ab.con)})` : '(Constituição)'}${mpGain ? ` · Mana <b>+${mpGain}</b> ${lv <= 10 ? '(1d6 + Magia)' : '(Magia)'}` : ''}</p>
    <label class="fld"><span>AVANÇO DE HABILIDADE ${prim ? '(PRIMÁRIA — nível par)' : '(SECUNDÁRIA — nível ímpar)'}</span><select name="ab">${pool.map((k) => `<option value="${k}">${ABN[k]} ${sg(D.ab[k])}${advCost(D.ab[k] + 1) > 1 ? ` — ${num(d.adv?.[k]) + 1}/${advCost(D.ab[k] + 1)} avanços para ${sg(D.ab[k] + 1)}` : ` → ${sg(D.ab[k] + 1)}`}</option>`).join('')}</select></label>
    ${feats.map((f) => `<div class="dalv-f"><b>${esc(f.n)}</b><p>${esc(f.t)}</p></div>`).join('')}
    ${has(/^Novo Talento$/) ? `<label class="fld"><span>NOVO TALENTO (ou próxima graduação)</span><select name="tal"><option value="">—</option>${tOpts}</select></label>` : ''}
    ${has(/^Nova Especializa/) ? `<label class="fld"><span>NOVA ESPECIALIZAÇÃO</span><select name="spec"><option value="">—</option>${sOpts}</select></label>` : ''}
    ${has(/Talento de Especializa/) && specOwned.length ? `<label class="fld"><span>GRADUAÇÃO NA ESPECIALIZAÇÃO</span><select name="specup">${specOwned.map((x) => `<option value="${x.id}">${esc(C().specializations.find((y) => y.id === x.id)?.name || x.id)} → ${DEG[NEXT_DEG[x.deg]]}</option>`).join('')}</select></label>` : ''}
    ${has(/^Novo Feiti/) ? `<label class="fld"><span>NOVO FEITIÇO</span><select name="spell"><option value="">—</option>${spOpts}</select></label>` : ''}
    ${has(/Foco/) ? `<label class="fld"><span>NOVO FOCO</span><select name="focus"><option value="">—</option>${fOpts}</select></label>` : ''}
    ${has(/Grupo/) ? `<label class="fld"><span>NOVO GRUPO DE ARMAS</span><select name="group"><option value="">—</option>${gOpts}</select></label>` : ''}
    </div><div class="row"><button data-v="ok" class="primary">Subir de nível</button><button data-x="1">Cancelar</button></div>`, 'dalvdlg');
  if (!r) return;
  const nd = structuredClone(d);
  nd.lvl = lv;
  nd.xp = Math.max(num(d.xp), XP[lv]);
  nd.hp = { max: num(d.hp?.max) + hpGain, cur: num(d.hp?.cur) + hpGain };
  if (mpGain) nd.mp = { max: num(d.mp?.max) + mpGain, cur: num(d.mp?.cur) + mpGain };
  // avanço: completa a graduação quando junta os avanços exigidos
  nd.adv ||= {};
  const k = r.ab;
  nd.adv[k] = num(nd.adv[k]) + 1;
  if (nd.adv[k] >= advCost(num(nd.abil[k]) + 1)) { nd.abil[k] = num(nd.abil[k]) + 1; nd.adv[k] = 0; }
  if (r.tal) { const L = nd.talents ||= []; const ex = L.find((x) => x.id === r.tal); if (ex) ex.deg = NEXT_DEG[ex.deg] || ex.deg; else L.push({ id: r.tal, deg: 'novato' }); }
  if (r.spec) (nd.spec ||= []).push({ id: r.spec, deg: 'novato' });
  if (r.specup) { const ex = (nd.spec || []).find((x) => x.id === r.specup); if (ex) ex.deg = NEXT_DEG[ex.deg] || ex.deg; }
  if (r.spell) (nd.spells ||= []).push(r.spell);
  if (r.focus) { const [ab, f] = r.focus.split('|'); const ex = (nd.focus ||= []).find((x) => x.ab === ab && norm(x.f) === norm(f)); if (ex) { if (lv >= 11) ex.lvl = 2; } else nd.focus.push({ ab, f, lvl: 1 }); }
  if (r.group) (nd.groups ||= []).push(r.group);
  setA(a, 'data', nd);
  send('chat', { actor: a.name, img: a.img || '', text: `sobe para o nível ${lv}! Saúde +${hpGain}${mpGain ? `, mana +${mpGain}` : ''}.` });
}

export function initDaSheet() {}
void slug; void CONDITIONS; void isDAActor;

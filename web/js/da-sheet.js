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
  const adv = a.data.adv?.[k] ? `<small class="padv" title="Avanços gastos para a próxima graduação">${a.data.adv[k]}/${advCost(D.ab[k] + 1)} avanço</small>` : '';
  return abilRow(k, D, `data.abil.${k}`, num(a.data.abil?.[k]), fs.map((f) => `<span class="ash-f"><button data-act="dtest" data-ab="${k}" data-f="${esc(f.f)}" title="Teste de ${ABN[k]} (${esc(f.f)})">${esc(f.f)} <b>${sg(D.ab[k] + (f.lvl >= 2 ? 3 : 2))}</b></button><button class="x" data-act="dfocusdel" data-i="${(a.data.focus || []).indexOf(f)}" title="Tirar o foco">×</button></span>`).join('') + adv);
}
// ícones das habilidades (como na ficha de papel: punho, livro, coração, olho…)
const AB_IC = { ast: 'book', com: 'chat', con: 'heart', des: 'boot', for: 'fist', mag: 'sparkle', per: 'eye', von: 'brain' };
function abilRow(k, D, path, raw, chips) {
  return `<div class="prow" title="${esc(ABD[k])}"><i class="pico">${I[AB_IC[k]] || ''}</i>
    <div class="pname"><b>${ABN[k]}</b>${chips ? `<div class="pfs">${chips}</div>` : ''}</div>
    <input type="number" class="pabin" data-path="${path}" value="${raw}" title="Valor de ${ABN[k]}">
    <button class="hexv" data-act="dtest" data-ab="${k}" title="Teste de ${ABN[k]}"><b>${sg(D.ab[k])}</b></button></div>`;
}
/** Quadro com a faixa vermelha no título (como os da ficha de papel). */
const box = (title, inner, cls = '') => `<section class="pbox ${cls}"><h5 class="pban"><span>${title}</span></h5><div class="pin">${inner}</div></section>`;
// dragão heráldico (silhueta) do canto da ficha
export const DRAGON = `<svg class="pdragon" viewBox="0 0 200 224" aria-hidden="true"><g fill="#8a1410" stroke="#5a0806" stroke-width="1.2" stroke-linejoin="round">
  <path d="M98 98C88 80 72 70 64 52L42 43L27 50L44 55L30 65L53 63C60 72 70 82 80 100C74 112 66 120 56 124L45 132L58 130L50 141L62 134L66 141L70 128C78 124 84 121 86 128C84 150 96 170 120 176C150 182 162 200 142 212C122 222 92 212 80 196C100 207 130 206 132 194C134 182 110 178 100 168C95 160 104 140 112 124L118 104C122 70 150 40 188 16C178 44 184 70 180 92C170 84 161 88 157 100C149 90 141 94 139 106C131 98 123 102 122 114C114 104 106 98 98 98Z"/>
  <path d="M62 50L80 26L68 52Z M55 46L61 22L50 44Z M142 211L158 220L148 206Z"/>
  <path d="M120 106C134 80 156 52 180 30M124 110C140 92 158 76 178 62M128 112C144 102 160 96 176 88" fill="none" stroke="#f3e2c0" stroke-opacity=".45" stroke-width="1.4"/></g>
  <circle cx="47" cy="49" r="2.2" fill="#f3e2c0"/></svg>`;
const SIGIL = `<svg class="psigil" viewBox="0 0 64 140" aria-hidden="true"><path d="M0 0h64v116l-32 22-32-22z" fill="#7d1510"/><path d="M5 0v113l27 18 27-18V0" fill="none" stroke="#f2d9b0" stroke-opacity=".35"/>
  <g transform="translate(32 54)" fill="none" stroke="#f4dcb4" stroke-width="1.8">${Array.from({ length: 16 }, (_, i) => { const t = (i * Math.PI) / 8, r1 = i % 2 ? 19 : 17, r2 = i % 2 ? 24 : 30; return `<line x1="${(Math.cos(t) * r1).toFixed(1)}" y1="${(Math.sin(t) * r1).toFixed(1)}" x2="${(Math.cos(t) * r2).toFixed(1)}" y2="${(Math.sin(t) * r2).toFixed(1)}"/>`; }).join('')}
  <path d="M-15 0q15-13 30 0q-15 13-30 0z"/><circle r="5.5"/><circle r="2.2" fill="#f4dcb4"/></g></svg>`;
function combatBox(a, D) {
  const d = a.data;
  const row = (ic, n, v, tip, act = '') => `<div class="pcomb" title="${esc(tip)}"><i class="pico">${I[ic]}</i><span>${n}</span>${act ? `<button class="hexv sm" data-act="${act}"><b>${v}</b></button>` : `<span class="hexv sm"><b>${v}</b></span>`}</div>`;
  return box('Combate', row('shield', 'Defesa', D.def, a.kind === 'aadv' ? 'Defesa' : `Defesa = 10 + Destreza + escudo${D.trained ? '' : ' (Destreza com a penalidade da armadura sem treino)'}`)
    + row('armor', 'Armadura', D.ar, 'Valor da armadura: desconta do dano (penetrante ignora)')
    + row('bolt', 'Iniciativa', sg(D.init), 'Destreza (Iniciativa): clique para rolar', 'dinit')
    + row('boot', 'Velocidade', `${D.speed}`, RACES[D.race] ? `Velocidade em metros (${RACES[D.race].n}: ${RACES[D.race].speed} + Destreza − penalidade)` : 'Velocidade em metros')
    + (d.cls === 'mago' || D.spells.length ? row('sparkle', 'Poder de feitiço', D.spellpower(''), 'Poder de feitiço = 10 + Magia + foco') : ''), 'pcombat');
}
function vitalBox(a, D) {
  const d = a.data;
  const hp = num(d.hp?.cur), mp = num(d.mp?.cur);
  const bar = (v, m, cls) => `<div class="pbarv ${cls}"><i style="width:${m ? Math.max(0, Math.min(100, (v / m) * 100)) : 0}%"></i></div>`;
  return box('Saúde', `<div class="pvit"><i class="pheart">${I.heart}</i><label><small>Atuais</small><input type="number" data-path="data.hp.cur" value="${hp}"></label><em>/</em><label><small>Máximos</small><input type="number" data-path="data.hp.max" value="${num(d.hp?.max)}"></label></div>${bar(hp, D.hpMax, 'hp')}`, 'pvital')
    + (D.mpMax || d.cls === 'mago' ? box('Mana', `<div class="pvit"><i class="pheart mp">${I.sparkle}</i><label><small>Atuais</small><input type="number" data-path="data.mp.cur" value="${mp}"></label><em>/</em><label><small>Máximos</small><input type="number" data-path="data.mp.max" value="${num(d.mp?.max)}"></label></div>${bar(mp, D.mpMax, 'mp')}`, 'pvital') : '');
}
function attackTable(a, D, adv = false) {
  return `<table class="ptab"><tr><th>Arma / Ataque</th><th>Bônus</th><th>Dano</th><th></th></tr>${D.attacks.map((x, i) => `<tr class="${x.trained === false ? 'untr' : ''}">
    <td><button class="plink" data-act="datk" data-id="${esc(x.id)}" title="Atacar o alvo mirado">${esc(x.n)}</button><small>${esc(x.gname || (x.kind === 'ranged' ? 'à distância' : 'corpo-a-corpo'))}${x.range ? ` · ${x.range}${x.longRange && x.longRange !== x.range ? `/${x.longRange}` : ''} m` : ''}${x.trained === false ? ' · sem treino' : ''}${x.pen ? ' · penetrante' : ''}</small></td>
    <td class="pnum">${sg(x.bonus)}</td><td class="pnum">${esc(x.dice)}${x.mod ? sg(x.mod) : ''}</td>
    <td>${adv ? `<button class="x" data-act="dadvatkdel" data-i="${i}" title="Tirar">×</button>` : /^w\d+$/.test(x.id) ? `<button class="x" data-act="dwdel" data-i="${x.id.slice(1)}" title="Tirar a arma">×</button>` : ''}</td></tr>`).join('')}</table>`;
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
  const spec = (d.spec || []).map((s) => C().specializations.find((x) => x.id === s.id)?.name).filter(Boolean).join(', ');
  const head = `<div class="phead" style="--acc:${esc(cls?.color || '#8e1616')}">
    ${DRAGON}
    <div class="ptitle"><div class="plogo">Dragon Age</div><div class="psub"><i></i>RPG<i></i></div></div>
    <div class="pfields">
      <label><span>Nome:</span><input data-path="name" value="${esc(a.name)}"></label>
      <label><span>Nível:</span><b>${lvl}</b></label>
      <label><span>Raça:</span><b>${esc(RACES[raceKey(d.race)].n)}</b></label>
      <label><span>Histórico:</span><b>${esc(d.bgName || '—')}</b></label>
      <label><span>Classe:</span><b>${cls ? `${cls.n}${spec ? ` · ${esc(spec)}` : ''}` : '—'}</b></label>
      <label><span>Experiência:</span><input type="number" data-path="data.xp" value="${num(d.xp)}"><small>/ ${lvl >= 20 ? '—' : nx.toLocaleString('pt-BR')}</small></label>
      <div class="pxp"><i style="width:${pct}%"></i></div>
    </div>
    <div class="ppor" data-act="img" title="Trocar retrato">${art ? `<div class="pimg" style="background-image:url('${esc(art)}')"></div>` : `<div class="pimg"><span>${esc(a.name.slice(0, 1))}</span></div>`}<span class="plv" title="Nível">${lvl}</span></div>
    ${SIGIL}</div>
    <div class="pacts">${canUp ? `<button data-act="dlevel" class="primary">${I.up} Subir para o nível ${lvl + 1}</button>` : ''}${d.built ? '' : `<button data-act="dbuild" class="primary">${I.quill} Assistente de criação</button>`}<button data-act="dinit">${I.bolt} Iniciativa</button><button data-act="drest">${I.campfire} Descansar</button></div>`;
  const tb = `<div class="ash-tabs">${tabs.map(([k, n]) => `<button data-act="tab" data-tab="${k}" class="${w.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  let body = '';
  const wOpts = C().weapons.filter((x) => x.dmg && x.dmg !== '—').map((x) => `<option value="${esc(x.id)}">${esc(x.name)} — ${esc(x.group)} ${esc(x.dmg)}</option>`).join('');
  if (w.tab === 'ficha') body = `<div class="pgrid">
      <div class="pcol">${box('Atributos', AB.map((k) => abilBox(a, D, k)).join(''))}${box('Focos', `${focusAdder(a)}<p class="hint">Foco: +2 no teste (+3 dobrado, do nível 11).</p>`, 'pfoc')}</div>
      <div class="pcol">${box('Ataques', `${attackTable(a, D)}<div class="row"><select id="daw-${a.id}" class="grow"><option value="">+ Arma…</option>${wOpts}</select><button data-act="dwadd">Adicionar</button></div>`)}
        ${box('Grupos de Armas', `<div class="ash-groups">${Object.entries(GROUPS).map(([k, g]) => `<label class="ash-g ${(d.groups || []).includes(k) ? 'on' : ''}"><input type="checkbox" data-act="dgroup" data-g="${k}" ${(d.groups || []).includes(k) ? 'checked' : ''}><span>${esc(g.n)}</span><small>${ABS[g.ab]}</small></label>`).join('')}</div>`)}</div>
      <div class="pcol">${combatBox(a, D)}${vitalBox(a, D)}</div></div>`;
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
  const TH = ['menor', 'moderada', 'maior', 'terrível', 'lendária'];
  return `<div class="ash adv">
    <div class="phead adv">
      ${DRAGON}
      <div class="ptitle"><div class="plogo">${esc(a.name)}</div><div class="psub"><i></i>Adversário<i></i></div></div>
      <div class="pfields">
        <label><span>Nome:</span><input data-path="name" value="${esc(a.name)}"></label>
        <label><span>Ameaça:</span><select data-path="data.adv.threat">${TH.map((t) => `<option ${adv.threat === t ? 'selected' : ''}>${t}</option>`).join('')}${adv.threat && !TH.includes(adv.threat) ? `<option selected>${esc(adv.threat)}</option>` : ''}</select></label>
        <label><span>Tipo:</span><input data-path="data.adv.kind" value="${esc(adv.kind || '')}" placeholder="cria das trevas, demônio…"></label>
        <label><span>Tamanho:</span><select data-path="data.size" data-num="1">${[1, 2, 3, 4].map((s) => `<option value="${s}" ${num(d.size || 1) === s ? 'selected' : ''}>${s}×${s} quadrados</option>`).join('')}</select></label>
      </div>
      <div class="ppor" data-act="img">${art ? `<div class="pimg" style="background-image:url('${esc(art)}')"></div>` : `<div class="pimg"><span>${esc(a.name.slice(0, 1))}</span></div>`}</div>
      ${SIGIL}</div>
    <div class="pacts"><button data-act="dinit">${I.bolt} Iniciativa ${sg(D.init)}</button><button data-act="drest">${I.moon} Restaurar Saúde${D.mpMax ? ' e mana' : ''}</button></div>
    <div class="tabbody ash-body"><div class="pgrid">
      <div class="pcol">${box('Atributos', AB.map((k) => abilRow(k, D, `data.adv.abil.${k}`, num(adv.abil?.[k]), (adv.focus || []).filter((f) => f.ab === k).map((f) => `<span class="ash-f"><button data-act="dtest" data-ab="${k}" data-f="${esc(f.f)}">${esc(f.f)} <b>${sg(D.ab[k] + 2)}</b></button></span>`).join(''))).join(''))}</div>
      <div class="pcol">${box('Ataques', `${attackTable(a, D, true)}<div class="ash-atked-list">${(adv.attacks || []).map((x, i) => `<span class="ash-atked"><input data-path="data.adv.attacks.${i}.n" value="${esc(x.n)}" title="Nome"><input type="number" data-path="data.adv.attacks.${i}.atk" value="${num(x.atk)}" title="Ataque"><input data-path="data.adv.attacks.${i}.dmg" value="${esc(x.dmg)}" title="Dano"></span>`).join('')}</div><div class="row"><button data-act="dadvatkadd">+ Ataque</button></div>`)}</div>
      <div class="pcol">${combatBox(a, D)}${vitalBox(a, D)}${box('Valores', `<div class="row wrap"><label class="fld"><span>VELOC.</span><input type="number" data-path="data.adv.speed" value="${num(adv.speed)}"></label><label class="fld"><span>DEFESA</span><input type="number" data-path="data.adv.def" value="${num(adv.def)}"></label><label class="fld"><span>ARMAD.</span><input type="number" data-path="data.adv.ar" value="${num(adv.ar)}"></label></div>`)}</div></div>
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

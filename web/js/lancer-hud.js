// LANCER — HUD do token selecionado: identidade com a cor do fabricante, Estrutura/HP/Estresse/Calor em barras
// táticas, economia de ações, cartões de arma (atacar e dano), ações rápidas (Tech, Lock On, checagens, estabilizar)
// e condições. Os botões usam os mesmos data-* que o ui.js já trata (data-adj, data-cond, data-actn, data-watk,
// data-wdmg, data-cmd); os novos (data-lq, data-lpop) são tratados aqui em lancerHudClick.
import { S, on, isGM, canControl } from './net.js';
import { esc, clamp, CONDS } from './util.js';
import { V } from './iso.js';
import { quickAct } from './sheets.js';
import { weaponClass } from './lancer-jb2a.js';

export const ACTS = [['mv', 'MOV', 'Movimento padrão'], ['q1', 'RÁPIDA', 'Ação rápida'], ['q2', 'RÁPIDA', 'Ação rápida'], ['fa', 'COMPLETA', 'Ação completa (ocupa as duas rápidas)'], ['oc', 'OVERCHARGE', 'Overcharge: uma ação rápida extra, ao custo de calor'], ['re', 'REAÇÃO', 'Reação (ex.: Overwatch, Brace)'], ['pr', 'PROTOCOLO', 'Protocolo (início do turno)']];
const MF = [[/\bgms\b|general massive/i, 'GMS', '#e0413c'], [/ips-?n|northstar/i, 'IPS-N', '#3f86e0'], [/\bssc\b|smith-shimano/i, 'SSC', '#e2b23c'], [/horus/i, 'HORUS', '#3ed17c'], [/\bha\b|harrison/i, 'HA', '#a466ea']];
const ICON = {
  saber: '⚔', saberHot: '⚔', sword: '⚔', greatsword: '⚔', knife: '🗡', knifeE: '🗡', axe: '🪓', hammer: '🔨', hammerE: '🔨', spear: '↟', spearE: '↟',
  whip: '〰', drill: '⚙', claw: '✋', clawE: '✋', shield: '⛨', torch: '🜂', flame: '🜂', arc: 'ϟ', warp: '◉', missile: '➶', missileE: '➶',
  artillery: '✸', beam: '═', laser: '─', rail: '⇶', shotgun: '⁂', auto: '⋯', cannon: '●', pistol: '⌐', rifle: '⌖', nexus: '⬡', nexusE: '⬡', nexusX: '⬡',
};
const OC = ['1', '1d3', '1d6', '1d6+4'];
let condOpen = false;

const blocks = (cur, max, cls) => {
  let h = '';
  for (let i = 1; i <= clamp(+max || 0, 0, 12); i++) h += `<i class="${i <= cur ? 'on' : ''}"></i>`;
  return `<span class="lhb ${cls}">${h}</span>`;
};
function bar(d, k, label, path, ctl, cls) {
  const v = d?.[k];
  if (!v) return '';
  const c = +v.cur || 0, m = Math.max(1, +v.max || 1);
  return `<div class="lhbar ${cls}" style="--p:${clamp((c / m) * 100, 0, 100)}%;--n:${clamp(m, 1, 40)}">
    <span>${label}</span>${ctl ? `<button data-adj="${path}" data-d="-1">−</button>` : ''}<div class="t"><b></b>${cls === 'heat' ? '<u></u>' : ''}<em>${c}/${m}</em></div>${ctl ? `<button data-adj="${path}" data-d="1">+</button>` : ''}</div>`;
}

/** HTML do HUD do LANCER para o token t (ator a, que pode faltar). */
export function lancerHudHTML(t, a) {
  const ctl = isGM() || (!!a && canControl(a));
  const d = a?.data;
  const showStats = d && (isGM() || a.owner);
  const pilot = a?.kind === 'pilot', npc = a?.kind === 'npc';
  const mfm = MF.find(([re]) => re.test(`${d?.manufacturer || ''} ${d?.source || ''}`));
  const mf = mfm ? mfm[2] : npc ? '#e0413c' : t.color || '#4aa3ff';
  const heat = +d?.heat?.cur || 0, cap = +d?.heat?.max || 1;
  const dz = !pilot && heat > 0 && heat >= Math.ceil(cap / 2);
  const sub = a ? (pilot ? `PILOTO · LL ${+d.ll || 0}` : npc ? `NPC · ${esc(d.frame || 'HOSTIL')} · T${+d.tier || 1}` : `${esc(d.frame || 'MECH')}${mfm ? ` · ${mfm[1]}` : ''}`) : 'TOKEN';
  const ws = !a ? [] : pilot ? d.pweapons || [] : d.weapons || [];
  const conds = t.conds || [];
  const statsLine = showStats ? `<div class="lhdef">${[['EVA', d.evasion], ['E-DEF', d.edef], ['ARM', d.armor ?? 0], ['VEL', d.speed], ...(pilot ? [] : [['SENS', d.sensors], ['SAVE', d.save]])].map(([k, v]) => `<span><small>${k}</small>${v ?? '-'}</span>`).join('')}</div>` : '';
  const vit = showStats ? `<div class="lhvit ${dz ? 'dz' : ''}">
      ${pilot ? '' : `<div class="lhpip"><span>EST</span>${blocks(+d.structure?.cur || 0, d.structure?.max || 4, 'st')}</div>`}
      ${bar(d, 'hp', 'HP', 'data.hp.cur', ctl, 'hp')}
      ${pilot ? '' : `<div class="lhpip"><span>STR</span>${blocks(+d.stress?.cur || 0, d.stress?.max || 4, 'sr')}</div>`}
      ${pilot ? '' : bar(d, 'heat', 'CALOR', 'data.heat.cur', ctl, 'heat')}
      ${+d.overshield ? `<span class="lhtag os">◈ ${+d.overshield}</span>` : ''}${+d.burn ? `<span class="lhtag burn">🜂 ${+d.burn}</span>` : ''}
      ${!pilot && !npc ? `<span class="lhtag core ${d.corePower ? 'on' : ''}" title="Core Power ${d.corePower ? 'disponível' : 'gasto'}">CORE</span>` : ''}
      ${dz ? '<span class="lhtag dzt">⚠ DANGER ZONE</span>' : ''}
    </div>` : '';
  const acts = a && !pilot ? `<div class="lhacts">${ACTS.map(([c, n, tip]) => `<button data-actn="${c}" title="${tip}" class="${t.acts?.includes(c) ? 'on' : ''}" ${ctl ? '' : 'disabled'}>${n}</button>`).join('')}${ctl ? '<button data-actn="reset" class="ghost" title="Novo turno: libera todas as ações">↺</button>' : ''}</div>` : '';
  const weps = ctl && ws.length ? `<div class="lhweps">${ws.map((w, i) => {
    const k = weaponClass({ n: w.name, t: w.type || w.mount, d: w.damage, r: w.range });
    return `<span class="lhw ${w.destroyed ? 'dead' : ''} ${w.loaded === false ? 'unl' : ''}" title="${esc([w.mount, w.range, w.damage, w.tags].filter(Boolean).join(' · '))}">
      <button data-watk="${i}" ${w.destroyed ? 'disabled' : ''}><i>${ICON[k] || '⌖'}</i>${esc(w.name || 'arma')}</button><button data-wdmg="${i}" class="dm" title="Rolar dano (Shift = crítico)">${esc((w.damage || 'dano').split(' ')[0])}</button></span>`;
  }).join('')}</div>` : '';
  const q = (k, label, tip, cls = '') => `<button data-lq="${k}" title="${tip}" class="${cls}">${label}</button>`;
  const quick = `<div class="lhq">
    ${ctl && a && !pilot ? q('tech', '⌁ TECH', 'Ataque tech contra a E-Defense do alvo mirado', 'tech') : ''}
    ${ctl && a && !pilot ? `<button data-cmd="lockon" ${V.target && V.target !== t.id ? '' : 'disabled'} title="Ação rápida LOCK ON no alvo mirado: quem atacar pode consumir para +1 Precisão">◎ LOCK ON</button>` : ''}
    <button data-cmd="target" class="${V.target === t.id ? 'on' : ''}" title="Mirar neste token (tecla T com o mouse sobre ele, ou clique direito). Ataques rolados comparam com a defesa do alvo.">🎯 ${V.target === t.id ? 'MIRADO' : 'MIRAR'}</button>
    ${ctl && a && !pilot ? `${q('structure', 'ESTRUTURA', 'Checagem de Estrutura', 'warn')}${q('overheat', 'SUPERAQ.', 'Checagem de Superaquecimento', 'warn')}${q('cool', '❄ RESFRIAR', 'Estabilizar: zera o calor')}${npc ? '' : `${q('patch', '✚ REPARAR', 'Estabilizar: gasta 1 reparo e restaura o HP')}${q('oc', `⚡ OC ${OC[clamp(+d.overcharge || 0, 0, 3)]}`, 'Overcharge: ação rápida extra ao custo de calor', 'heatb')}`}` : ''}
    <button data-lpop="cond" class="${condOpen ? 'on' : ''}" title="Condições">COND ${conds.length ? `<b>${conds.length}</b>` : ''}</button>
  </div>`;
  const cl = condOpen ? CONDS : CONDS.filter(([c]) => conds.includes(c));
  const condRow = cl.length ? `<div class="lhcond">${cl.map(([c, n]) => `<button data-cond="${c}" title="${n}" class="${conds.includes(c) ? 'on' : ''}" ${ctl ? '' : 'disabled'}>${condOpen ? n : c}</button>`).join('')}</div>` : '';
  const gm = `<div class="lhgm">${a ? '<button data-cmd="sheet">▤ Ficha</button>' : ''}
    ${isGM() && a ? '<button data-cmd="scan" title="Publica no chat as estatísticas deste token (ação Scan)">Scan</button>' : ''}
    ${ctl ? `<button data-cmd="down" title="Descer">▼</button><span class="hstat">VOO ${t.elev || 0}</span><button data-cmd="up" title="Subir (voo)">▲</button>` : ''}
    ${isGM() ? `<select data-cmd="size" title="Tamanho">${[0.5, 1, 2, 3, 4].map((s) => `<option value="${s}" ${+t.size === s ? 'selected' : ''}>Size ${s === 0.5 ? '½' : s}</option>`).join('')}</select>
      <input type="color" data-cmd="color" value="${/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#4aa3ff'}" title="Cor do token">
      <button data-cmd="hide">${t.hidden ? 'Revelar' : 'Ocultar'}</button><button data-cmd="combat">+ Combate</button>` : ''}
    ${ctl ? '<button data-cmd="del" class="danger">Remover</button>' : ''}</div>`;
  return `<div class="lhud ${npc ? 'npc' : ''} ${dz ? 'dz' : ''}" style="--mf:${esc(mf)}">
    <div class="lhtop"><div class="lhpor" style="${a?.img ? `background-image:url('${esc(a.img)}')` : `background:${esc(t.color || '#4aa3ff')}`}"></div>
      <div class="lhid"><b>${esc(a?.name || t.name)}</b><small>${sub}</small></div>${statsLine}</div>
    ${vit}${acts}${weps}${quick}${condRow}${gm}</div>`;
}
/** Cliques próprios do HUD do LANCER. Devolve true se tratou. */
export function lancerHudClick(e, t, a, redraw) {
  const b = e.target.closest('button');
  if (!b) return false;
  if (b.dataset.lpop) { condOpen = !condOpen; redraw(); return true; }
  if (b.dataset.lq && a) { quickAct(a, b.dataset.lq, 0); return true; }
  return false;
}

/** Tema do LANCER: classe sys-lancer no body enquanto a mesa aberta for de LANCER. */
export function initLancer() {
  const apply = () => {
    const on_ = (S.world?.system || 'lancer') === 'lancer';
    document.body.classList.toggle('sys-lancer', on_);
    if (on_) document.title = 'LANCER // Omni VTT';
  };
  on('reset', apply);
}

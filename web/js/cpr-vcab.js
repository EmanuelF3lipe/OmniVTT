// CYBERPUNK RED — interior do veículo visto de cima ("oficina"), no mesmo espírito da cadeira do ripperdoc.
// Desenho original em SVG gerado pelo formato do veículo (carro, moto, helicóptero, aerodyne, girocóptero, barco,
// zepelim). Cada zona de upgrade é um grupo [data-z] clicável (acende quando tem upgrade) e cada assento é um
// [data-seat] clicável com quem está sentado nele.

/** Zonas de upgrade: [id, número, nome]. */
export const VZONES = [
  ['motor', '01', 'MOTOR'], ['chassis', '02', 'CHASSIS'], ['vidros', '03', 'VIDROS'],
  ['armas', '04', 'ARMAMENTO'], ['cabine', '05', 'CABINE / ELETRÔNICA'], ['carga', '06', 'CARGA / COMPARTIMENTOS'],
];
/** Zona de cada upgrade do Nômade. */
export const UPG_ZONE = {
  nos: 'motor', hovercraft: 'motor', motor_av4: 'motor', plug_moto: 'motor',
  chassis_blindado: 'chassis', chassis_pesado: 'chassis', implemento: 'chassis',
  vidro_blindado: 'vidros',
  lanca_chamas: 'armas', metralhadora: 'armas', foguetes: 'armas', arma_pesada: 'armas', arma_branca: 'armas', tira_pregos: 'armas',
  centro_com: 'cabine', seguranca: 'cabine', assentos: 'cabine',
  contrabando: 'carga', alojamento: 'carga',
};

/** Formato do desenho. */
export function vehShape(d) {
  if (d.moto || d.jetski || d.skill === 'atletismo') return d.jetski ? 'jetski' : 'moto';
  if (d.type === 'air') {
    if (d.gyro) return 'gyro';
    if (d.vid === 'aerozep') return 'zep';
    if (/av4|av9|aerocop|aerovox|destination|herakles|tdt004/.test(d.vid || '')) return 'av';
    return 'heli';
  }
  if (d.type === 'sea') return 'boat';
  return 'car';
}
/** Quantos assentos (cabines/quartos contam pelo mínimo do livro). */
export function seatCount(d) {
  if (typeof d.seats === 'number') return Math.max(1, Math.min(16, d.seats));
  const per = parseInt(d.seats, 10) || 2;
  const rooms = +d.rooms || (d.vid === 'iate' ? 4 : 2);
  return Math.max(1, Math.min(16, per * rooms));
}
export const seatIds = (d) => ['d', ...Array.from({ length: seatCount(d) - 1 }, (_, i) => `p${i + 1}`)];
/** O assento que vira o suporte giratório da Arma Pesada Montada (o último). */
export const gunSeat = (d) => ((d.upgrades || []).includes('arma_pesada') && seatCount(d) > 1 ? `p${seatCount(d) - 1}` : '');

const W = 300;
/** Posições dos assentos e medidas do corpo, por formato. */
function plan(d) {
  const shape = vehShape(d), n = seatCount(d), ids = seatIds(d);
  const seats = [];
  const SW = 50, SH = 52;
  if (shape === 'moto' || shape === 'jetski') {
    // em fila no meio; a partir do 3º, um carro lateral (sidecar) à direita
    const y0 = 170;
    ids.forEach((id, i) => {
      if (i < 2) seats.push({ id, x: W / 2 - 22, y: y0 + i * 80, w: 44, h: 50 });
      else seats.push({ id, x: W / 2 + 52, y: y0 - 10 + (i - 2) * 80, w: 46, h: 50, side: true });
    });
    const bottom = Math.max(y0 + 2 * 80, ...seats.map((s) => s.y + s.h)) + 70;
    return { shape, seats, H: bottom + 20, bottom, n };
  }
  const cols = shape === 'gyro' ? Math.min(2, n) : 2;
  const rows = Math.ceil(n / cols);
  const top = shape === 'car' ? 150 : shape === 'boat' ? 140 : shape === 'zep' ? 120 : 120;
  const gap = 84;
  ids.forEach((id, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const x = inRow === 1 ? W / 2 - SW / 2 : (c === 0 ? W / 2 - SW - 8 : W / 2 + 8);
    seats.push({ id, x, y: top + r * gap, w: SW, h: SH });
  });
  const last = top + (rows - 1) * gap + SH;
  const bottom = last + (shape === 'car' ? 96 : shape === 'heli' ? 150 : shape === 'boat' ? 80 : shape === 'zep' ? 70 : shape === 'gyro' ? 120 : 70);
  return { shape, seats, H: bottom + 26, bottom, n, top, last };
}

const initials = (nm) => (nm || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();

/**
 * @param {object} d data do veículo
 * @param {Record<string, {name:string, mine?:boolean}>} occ ocupante de cada assento
 * @param {{zones?: Record<string, boolean>, sel?: string, seat?: string}} st
 */
export function vehSVG(d, occ = {}, st = {}) {
  const P = plan(d), { shape, seats, H, bottom } = P;
  const on = (z) => (st.zones?.[z] ? 'on' : '');
  const z = (k, inner) => `<g class="vz ${on(k)} ${st.sel === k ? 'sel' : ''}" data-z="${k}" data-act="vzone">${inner}</g>`;
  const tagAt = {};
  const cx = W / 2;
  let body = '', extra = '';
  const gun = gunSeat(d);
  // ------------------------------------------------------------ corpo por formato
  if (shape === 'car') {
    const t = 30, L = 72, R = 228;
    body = `<path d="M${L + 18} ${t} Q${cx} ${t - 14} ${R - 18} ${t} Q${R} ${t + 6} ${R} ${t + 40} L${R} ${bottom - 30} Q${R} ${bottom} ${R - 24} ${bottom} L${L + 24} ${bottom} Q${L} ${bottom} ${L} ${bottom - 30} L${L} ${t + 40} Q${L} ${t + 6} ${L + 18} ${t} Z" class="hull"/>`;
    extra += z('chassis', `<path d="M${L + 18} ${t} Q${cx} ${t - 14} ${R - 18} ${t} Q${R} ${t + 6} ${R} ${t + 40} L${R} ${bottom - 30} Q${R} ${bottom} ${R - 24} ${bottom} L${L + 24} ${bottom} Q${L} ${bottom} ${L} ${bottom - 30} L${L} ${t + 40} Q${L} ${t + 6} ${L + 18} ${t} Z" class="frame"/>
      ${[[L - 12, t + 34], [R - 2, t + 34], [L - 12, bottom - 76], [R - 2, bottom - 76]].map(([x, y]) => `<rect x="${x}" y="${y}" width="14" height="40" rx="4" class="wheel"/>`).join('')}
      <path d="M${L + 22} ${t - 4} Q${cx} ${t - 18} ${R - 22} ${t - 4}" class="bumper"/><path d="M${L + 24} ${bottom + 5} H${R - 24}" class="bumper"/>`);
    extra += z('motor', `<path d="M${L + 14} ${t + 8} H${R - 14} V${t + 86} H${L + 14} Z" class="bay"/><rect x="${cx - 34}" y="${t + 22}" width="68" height="44" rx="4" class="engine"/>${[0, 1, 2, 3].map((i) => `<line x1="${cx - 26 + i * 17}" y1="${t + 28}" x2="${cx - 26 + i * 17}" y2="${t + 60}" class="fin"/>`).join('')}`);
    extra += z('vidros', `<path d="M${L + 10} ${t + 98} Q${cx} ${t + 84} ${R - 10} ${t + 98} L${R - 18} ${t + 114} Q${cx} ${t + 104} ${L + 18} ${t + 114} Z" class="glass"/>
      <path d="M${L + 18} ${bottom - 84} Q${cx} ${bottom - 76} ${R - 18} ${bottom - 84} L${R - 12} ${bottom - 70} Q${cx} ${bottom - 62} ${L + 12} ${bottom - 70} Z" class="glass"/>
      <path d="M${L + 4} ${t + 120} V${bottom - 92}" class="glass side"/><path d="M${R - 4} ${t + 120} V${bottom - 92}" class="glass side"/>`);
    extra += z('cabine', `<rect x="${L + 14}" y="${t + 112}" width="${R - L - 28}" height="10" rx="2" class="dash"/><rect x="${cx - 12}" y="${t + 113}" width="24" height="8" class="screen"/>`);
    extra += z('carga', `<rect x="${L + 18}" y="${bottom - 56}" width="${R - L - 36}" height="44" rx="4" class="trunk"/><path d="M${L + 30} ${bottom - 34} H${R - 30}" class="trunkline"/>`);
    extra += z('armas', `<circle cx="${cx}" cy="${P.top + 70}" r="7" class="turret"/><path d="M${cx} ${P.top + 63} V${P.top + 30}" class="barrel"/>
      <path d="M${L + 30} ${t - 2} V${t - 20} M${R - 30} ${t - 2} V${t - 20}" class="barrel front"/>`);
    Object.assign(tagAt, { motor: [R + 30, t + 50], chassis: [L - 34, bottom - 56], vidros: [L - 34, t + 104], armas: [R + 30, P.top + 70], cabine: [R + 30, t + 117], carga: [R + 30, bottom - 34] });
  } else if (shape === 'moto' || shape === 'jetski') {
    const t = 26;
    const jet = shape === 'jetski';
    body = jet ? `<path d="M${cx} ${t} Q${cx + 50} ${t + 70} ${cx + 44} ${bottom - 20} Q${cx} ${bottom + 6} ${cx - 44} ${bottom - 20} Q${cx - 50} ${t + 70} ${cx} ${t} Z" class="hull"/>`
      : `<path d="M${cx - 18} ${t + 70} Q${cx} ${t + 56} ${cx + 18} ${t + 70} L${cx + 26} ${bottom - 60} Q${cx} ${bottom - 40} ${cx - 26} ${bottom - 60} Z" class="hull"/>`;
    extra += z('chassis', jet ? `<path d="M${cx} ${t} Q${cx + 50} ${t + 70} ${cx + 44} ${bottom - 20} Q${cx} ${bottom + 6} ${cx - 44} ${bottom - 20} Q${cx - 50} ${t + 70} ${cx} ${t} Z" class="frame"/>`
      : `<rect x="${cx - 13}" y="${t}" width="26" height="62" rx="12" class="wheel"/><rect x="${cx - 15}" y="${bottom - 66}" width="30" height="66" rx="13" class="wheel"/><path d="M${cx - 18} ${t + 70} Q${cx} ${t + 56} ${cx + 18} ${t + 70} L${cx + 26} ${bottom - 60} Q${cx} ${bottom - 40} ${cx - 26} ${bottom - 60} Z" class="frame"/>${seats.some((s) => s.side) ? `<rect x="${cx + 44}" y="${150}" width="62" height="${Math.max(80, ...seats.filter((s) => s.side).map((s) => s.y + s.h - 140))}" rx="22" class="frame"/>` : ''}`);
    extra += z('motor', `<rect x="${cx - 20}" y="${t + 96}" width="40" height="40" rx="6" class="engine"/><line x1="${cx - 12}" y1="${t + 102}" x2="${cx - 12}" y2="${t + 130}" class="fin"/><line x1="${cx}" y1="${t + 102}" x2="${cx}" y2="${t + 130}" class="fin"/><line x1="${cx + 12}" y1="${t + 102}" x2="${cx + 12}" y2="${t + 130}" class="fin"/>`);
    extra += z('vidros', `<path d="M${cx - 22} ${t + 74} Q${cx} ${t + 62} ${cx + 22} ${t + 74} L${cx + 16} ${t + 86} Q${cx} ${t + 80} ${cx - 16} ${t + 86} Z" class="glass"/>`);
    extra += z('cabine', `<path d="M${cx - 46} ${t + 90} Q${cx} ${t + 80} ${cx + 46} ${t + 90}" class="handle"/><rect x="${cx - 9}" y="${t + 86}" width="18" height="8" class="screen"/>`);
    extra += z('carga', `<rect x="${cx - 54}" y="${bottom - 110}" width="20" height="40" rx="3" class="trunk"/><rect x="${cx + 34}" y="${bottom - 110}" width="20" height="40" rx="3" class="trunk"/>`);
    extra += z('armas', `<path d="M${cx - 30} ${t + 88} V${t + 50} M${cx + 30} ${t + 88} V${t + 50}" class="barrel front"/>`);
    Object.assign(tagAt, { motor: [cx - 70, t + 116], chassis: [cx + 70, bottom - 30], vidros: [cx + 60, t + 70], armas: [cx - 70, t + 56], cabine: [cx + 74, t + 96], carga: [cx - 80, bottom - 90] });
  } else {
    // aéreos e barcos: casco com proa em cima
    const L = shape === 'gyro' ? 92 : shape === 'zep' ? 78 : 76, R = W - L, t = 30;
    const hull = shape === 'boat' ? `M${cx} ${t - 6} Q${R + 6} ${t + 70} ${R} ${t + 140} L${R} ${bottom - 12} Q${R} ${bottom} ${R - 12} ${bottom} L${L + 12} ${bottom} Q${L} ${bottom} ${L} ${bottom - 12} L${L} ${t + 140} Q${L - 6} ${t + 70} ${cx} ${t - 6} Z`
      : shape === 'zep' ? `M${cx} ${t - 10} Q${R + 40} ${t + 40} ${R + 30} ${(t + bottom) / 2} Q${R + 40} ${bottom - 40} ${cx} ${bottom + 6} Q${L - 40} ${bottom - 40} ${L - 30} ${(t + bottom) / 2} Q${L - 40} ${t + 40} ${cx} ${t - 10} Z`
      : shape === 'heli' ? `M${cx} ${t} Q${R} ${t + 6} ${R} ${t + 70} L${R} ${P.last + 30} Q${R} ${P.last + 60} ${cx + 16} ${P.last + 64} L${cx + 8} ${bottom - 10} L${cx + 30} ${bottom} L${cx - 30} ${bottom} L${cx - 8} ${bottom - 10} L${cx - 16} ${P.last + 64} Q${L} ${P.last + 60} ${L} ${P.last + 30} L${L} ${t + 70} Q${L} ${t + 6} ${cx} ${t} Z`
      : shape === 'gyro' ? `M${cx} ${t + 40} Q${R + 10} ${t + 50} ${R} ${P.last + 20} Q${cx} ${P.last + 50} ${L} ${P.last + 20} Q${L - 10} ${t + 50} ${cx} ${t + 40} Z M${cx - 6} ${P.last + 40} L${cx + 6} ${P.last + 40} L${cx + 4} ${bottom - 10} L${cx - 4} ${bottom - 10} Z`
      : `M${L + 30} ${t} Q${cx} ${t - 18} ${R - 30} ${t} Q${R} ${t + 20} ${R} ${t + 80} L${R} ${bottom - 30} Q${R} ${bottom} ${R - 30} ${bottom} L${L + 30} ${bottom} Q${L} ${bottom} ${L} ${bottom - 30} L${L} ${t + 80} Q${L} ${t + 20} ${L + 30} ${t} Z`;
    body = `<path d="${hull}" class="hull"/>`;
    extra += z('chassis', `<path d="${hull}" class="frame"/>${shape === 'heli' || shape === 'gyro' ? `<path d="M${L - 10} ${t + 60} V${P.last + 30} M${R + 10} ${t + 60} V${P.last + 30}" class="skid"/>` : ''}${shape === 'boat' ? `<path d="M${L - 4} ${t + 150} V${bottom - 20} M${R + 4} ${t + 150} V${bottom - 20}" class="bumper"/>` : ''}`);
    const fans = shape === 'av' ? [[L - 6, t + 40], [R + 6, t + 40], [L - 6, bottom - 40], [R + 6, bottom - 40]] : [];
    const rotorY = shape === 'gyro' ? (P.top + P.last) / 2 + 10 : (P.top + P.last) / 2;
    extra += z('motor', shape === 'boat' ? `<rect x="${cx - 30}" y="${bottom - 50}" width="60" height="34" rx="5" class="engine"/><rect x="${cx - 10}" y="${bottom - 2}" width="20" height="14" class="engine"/>`
      : shape === 'av' ? fans.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="26" class="fan"/><circle cx="${x}" cy="${y}" r="6" class="engine"/>`).join('')
      : shape === 'zep' ? `<circle cx="${L - 24}" cy="${(t + bottom) / 2}" r="16" class="fan"/><circle cx="${R + 24}" cy="${(t + bottom) / 2}" r="16" class="fan"/>`
      : `<circle cx="${cx}" cy="${rotorY}" r="${shape === 'gyro' ? 110 : 132}" class="rotor"/><path d="M${cx - (shape === 'gyro' ? 110 : 132)} ${rotorY} H${cx + (shape === 'gyro' ? 110 : 132)} M${cx} ${rotorY - (shape === 'gyro' ? 110 : 132)} V${rotorY + (shape === 'gyro' ? 110 : 132)}" class="blade"/><circle cx="${cx}" cy="${rotorY}" r="9" class="engine"/>${shape === 'heli' ? `<circle cx="${cx + 24}" cy="${bottom - 8}" r="16" class="rotor"/>` : ''}`);
    extra += z('vidros', shape === 'zep' ? `<path d="M${cx - 40} ${t + 50} Q${cx} ${t + 36} ${cx + 40} ${t + 50} L${cx + 34} ${t + 64} Q${cx} ${t + 54} ${cx - 34} ${t + 64} Z" class="glass"/>`
      : `<path d="M${L + 14} ${P.top - 30} Q${cx} ${P.top - 56} ${R - 14} ${P.top - 30} L${R - 22} ${P.top - 12} Q${cx} ${P.top - 30} ${L + 22} ${P.top - 12} Z" class="glass"/>`);
    extra += z('cabine', `<rect x="${cx - 46}" y="${P.top - 12}" width="92" height="9" rx="2" class="dash"/><rect x="${cx - 11}" y="${P.top - 11}" width="22" height="7" class="screen"/>`);
    extra += z('carga', shape === 'heli' || shape === 'gyro' ? `<rect x="${cx - 26}" y="${P.last + 16}" width="52" height="30" rx="4" class="trunk"/>` : `<rect x="${cx - 50}" y="${P.last + 14}" width="100" height="${shape === 'boat' ? 22 : 34}" rx="4" class="trunk"/>`);
    extra += z('armas', `<circle cx="${cx}" cy="${t + (shape === 'zep' ? 20 : 30)}" r="12" class="turret"/><path d="M${cx} ${t + (shape === 'zep' ? 8 : 18)} V${t - 10}" class="barrel"/>`);
    Object.assign(tagAt, { motor: [shape === 'boat' ? cx + 62 : R + 30, shape === 'boat' ? bottom - 34 : shape === 'av' ? t + 40 : rotorY - 60], chassis: [L - 34, bottom - 40], vidros: [L - 34, P.top - 30], armas: [cx + 40, t + 20], cabine: [R + 30, P.top - 8], carga: [R + 30, P.last + 30] });
  }
  // ------------------------------------------------------------ assentos
  const seatG = seats.map((s) => {
    const o = occ[s.id];
    const driver = s.id === 'd', isGun = s.id === gun;
    const lbl = driver ? (d.type === 'air' ? 'PILOTO' : 'MOTORISTA') : isGun ? 'ARTILHEIRO' : '';
    return `<g class="vseat ${o ? 'occ' : ''} ${o?.mine ? 'mine' : ''} ${driver ? 'drv' : ''} ${isGun ? 'gun' : ''} ${st.seat === s.id ? 'sel' : ''}" data-seat="${s.id}" data-act="vseat">
      <rect x="${s.x}" y="${s.y + 8}" width="${s.w}" height="${s.h - 8}" rx="8" class="cush"/><rect x="${s.x + 8}" y="${s.y}" width="${s.w - 16}" height="12" rx="4" class="head"/>
      ${driver && (shape === 'car' || shape === 'heli' || shape === 'av' || shape === 'boat' || shape === 'gyro' || shape === 'zep') ? `<circle cx="${s.x + s.w / 2}" cy="${s.y - 14}" r="10" class="wheelc"/><line x1="${s.x + s.w / 2 - 10}" y1="${s.y - 14}" x2="${s.x + s.w / 2 + 10}" y2="${s.y - 14}" class="wheelc"/>` : ''}
      ${isGun ? `<circle cx="${s.x + s.w / 2}" cy="${s.y + s.h / 2 + 4}" r="${s.w / 2 + 6}" class="gunring"/>` : ''}
      ${o ? `<circle cx="${s.x + s.w / 2}" cy="${s.y + s.h / 2 + 5}" r="15" class="who"/><text x="${s.x + s.w / 2}" y="${s.y + s.h / 2 + 9.5}" class="ini">${initials(o.name)}</text>` : `<text x="${s.x + s.w / 2}" y="${s.y + s.h / 2 + 9}" class="free">+</text>`}
      ${lbl ? `<text x="${s.x + s.w / 2}" y="${s.y + s.h + 11}" class="slbl">${lbl}</text>` : ''}
      ${o ? `<text x="${s.x + s.w / 2}" y="${s.y + s.h + (lbl ? 21 : 11)}" class="sname">${esc8(o.name)}</text>` : ''}</g>`;
  }).join('');
  const tags = VZONES.map(([k, n]) => {
    const p = tagAt[k];
    if (!p) return '';
    const [x, y] = p;
    return `<g class="vtag ${on(k)} ${st.sel === k ? 'sel' : ''}" data-z="${k}" data-act="vzone"><rect x="${x - 13}" y="${y - 9}" width="26" height="16" rx="2"/><text x="${x}" y="${y + 3}">${n}</text></g>`;
  }).join('');
  return `<svg class="vcab" viewBox="-20 -24 ${W + 40} ${H + 30}" xmlns="http://www.w3.org/2000/svg" aria-label="Interior do veículo visto de cima">
  <defs><pattern id="vgrid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#ffb000" stroke-opacity=".06"/></pattern>
    <radialGradient id="vglow" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#ffb000" stop-opacity=".12"/><stop offset="1" stop-color="#ffb000" stop-opacity="0"/></radialGradient></defs>
  <rect x="-20" y="-24" width="${W + 40}" height="${H + 30}" fill="url(#vgrid)"/><ellipse cx="${W / 2}" cy="${H / 2}" rx="${W / 2 + 10}" ry="${H / 2}" fill="url(#vglow)"/>
  ${body}${extra}${seatG}${tags}
  <text x="-12" y="${H}" class="readout">OFICINA // VISTA SUPERIOR</text><text x="${W + 12}" y="${H}" class="readout r">${(d.running ? 'MOTOR LIGADO' : 'MOTOR DESLIGADO')}</text>
</svg>`;
}
const esc8 = (s) => { const t = String(s || '').trim(); const c = t.length > 11 ? t.slice(0, 10) + '…' : t; return c.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])); };

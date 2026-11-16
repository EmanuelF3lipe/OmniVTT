// CYBERPUNK RED — figura do "ripperdoc": o personagem sentado na cadeira cirúrgica, de frente, em traço neon.
// Desenho original em SVG. Cada zona do corpo é um grupo [data-z] clicável que acende quando tem cyberware
// instalado e pulsa quando está selecionada. Os números (01–10) casam com os painéis ao redor da figura.
//
// Zonas: neural (crânio/coluna), eye (olhos), audio (ouvidos), fashion (pele), internal (órgãos), external (placas),
// armR / armL (braço direito/esquerdo do personagem — o direito fica do lado esquerdo de quem olha), legR / legL.

/** Ordem, número e nome das zonas (usado também pelos painéis da ficha). */
export const ZONES = [
  ['neural', '01', 'NEURAL', 'neural'], ['eye', '02', 'ÓPTICA', 'eye'], ['audio', '03', 'AUDITIVO', 'audio'],
  ['internal', '04', 'INTERNO', 'internal'], ['external', '05', 'EXTERNO', 'external'], ['fashion', '06', 'MODA / PELE', 'fashion'],
  ['armR', '07', 'BRAÇO DIREITO', 'arm'], ['armL', '08', 'BRAÇO ESQUERDO', 'arm'], ['legR', '09', 'PERNA DIREITA', 'leg'], ['legL', '10', 'PERNA ESQUERDA', 'leg'],
];
/** Lado de cada zona de membro. */
export const ZONE_SIDE = { armR: 'R', armL: 'L', legR: 'R', legL: 'L' };

// posição das etiquetas numéricas na figura
const TAG = {
  neural: [180, 22], eye: [236, 80], audio: [124, 96], internal: [180, 212], external: [242, 150], fashion: [120, 176],
  armR: [62, 236], armL: [298, 236], legR: [124, 404], legL: [236, 404],
};

/**
 * @param {Record<string, {on?: boolean, n?: number}>} st estado de cada zona (on = tem cyberware)
 * @param {string} sel zona selecionada
 */
export function dollSVG(st = {}, sel = '') {
  const z = (k, inner) => `<g class="dz ${st[k]?.on ? 'on' : ''} ${sel === k ? 'sel' : ''}" data-z="${k}" data-act="cybzone">${inner}</g>`;
  const tag = (k) => { const [x, y] = TAG[k]; const n = ZONES.find((q) => q[0] === k)[1]; return `<g class="dtag ${st[k]?.on ? 'on' : ''} ${sel === k ? 'sel' : ''}" data-z="${k}" data-act="cybzone"><rect x="${x - 13}" y="${y - 9}" width="26" height="16" rx="2"/><text x="${x}" y="${y + 3}">${n}</text></g>`; };
  return `<svg class="doll" viewBox="0 0 360 520" xmlns="http://www.w3.org/2000/svg" aria-label="Paciente na cadeira do ripperdoc">
  <defs>
    <radialGradient id="dgl" cx="50%" cy="42%" r="55%"><stop offset="0" stop-color="#19f0ff" stop-opacity=".16"/><stop offset="1" stop-color="#19f0ff" stop-opacity="0"/></radialGradient>
    <pattern id="dgrid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" fill="none" stroke="#19f0ff" stroke-opacity=".07"/></pattern>
    <linearGradient id="dlamp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c8" stop-opacity=".55"/><stop offset="1" stop-color="#fff6c8" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="360" height="520" fill="url(#dgrid)"/>
  <ellipse cx="180" cy="230" rx="170" ry="210" fill="url(#dgl)"/>
  <!-- braço cirúrgico e luz -->
  <g class="dchair">
    <path d="M352 6 L300 6 L270 30 L232 30" class="arm"/>
    <circle cx="300" cy="6" r="4" class="joint"/><circle cx="270" cy="30" r="4" class="joint"/>
    <path d="M206 22 h52 l-6 14 h-40 z" class="lamp"/>
    <path d="M212 36 L150 150 L290 150 L252 36 z" fill="url(#dlamp)" class="beam"/>
    <!-- cadeira: encosto de cabeça, encosto, braços, assento e pedestal -->
    <rect x="148" y="38" width="64" height="72" rx="14" class="seat"/>
    <path d="M104 118 Q104 96 126 96 L234 96 Q256 96 256 118 L262 318 L98 318 Z" class="seat"/>
    <rect x="40" y="252" width="80" height="18" rx="5" class="seat"/><rect x="240" y="252" width="80" height="18" rx="5" class="seat"/>
    <path d="M86 318 L274 318 L262 352 L98 352 Z" class="seat"/>
    <rect x="164" y="352" width="32" height="104" class="seat"/>
    <path d="M110 488 L250 488 L232 470 L128 470 Z" class="seat"/><path d="M128 462 L232 462 L240 472 L120 472 Z" class="seat"/>
    <line x1="120" y1="270" x2="120" y2="318" class="seat-l"/><line x1="240" y1="270" x2="240" y2="318" class="seat-l"/>
    <!-- monitores laterais -->
    <rect x="8" y="70" width="44" height="30" rx="2" class="mon"/><path d="M12 90 l8-8 6 5 7-11 6 7 7-4" class="monline"/>
    <rect x="308" y="70" width="44" height="30" rx="2" class="mon"/><path d="M312 84 h8 l3-8 4 16 4-12 3 4 h12" class="monline"/>
  </g>
  <!-- corpo -->
  ${z('legR', `<path d="M144 298 L178 298 L176 338 L140 342 Z" class="limb"/><ellipse cx="158" cy="348" rx="17" ry="10" class="limb"/><path d="M144 356 L172 356 L168 446 L150 446 Z" class="limb"/><path d="M146 446 L170 446 L174 460 L138 460 Z" class="limb"/><line x1="146" y1="400" x2="170" y2="400" class="seam"/>`)}
  ${z('legL', `<path d="M182 298 L216 298 L220 342 L184 338 Z" class="limb"/><ellipse cx="202" cy="348" rx="17" ry="10" class="limb"/><path d="M188 356 L216 356 L210 446 L192 446 Z" class="limb"/><path d="M190 446 L214 446 L222 460 L186 460 Z" class="limb"/><line x1="190" y1="400" x2="214" y2="400" class="seam"/>`)}
  ${z('armR', `<path d="M124 136 L106 142 L92 200 L86 250 L104 252 L112 204 L130 158 Z" class="limb"/><path d="M86 250 L104 252 L100 272 L70 272 L66 262 Z" class="limb"/><path d="M60 262 L72 258 L76 276 L58 280 Z" class="limb"/><line x1="92" y1="200" x2="112" y2="204" class="seam"/>`)}
  ${z('armL', `<path d="M236 136 L254 142 L268 200 L274 250 L256 252 L248 204 L230 158 Z" class="limb"/><path d="M274 250 L256 252 L260 272 L290 272 L294 262 Z" class="limb"/><path d="M300 262 L288 258 L284 276 L302 280 Z" class="limb"/><line x1="268" y1="200" x2="248" y2="204" class="seam"/>`)}
  ${z('internal', `<path d="M128 132 L232 132 L226 210 L218 298 L142 298 L134 210 Z" class="torso"/><g class="organs"><path d="M168 160 q12 -10 24 0 q10 14 -12 30 q-22 -16 -12 -30z"/><ellipse cx="160" cy="222" rx="14" ry="10"/><ellipse cx="200" cy="222" rx="14" ry="10"/><path d="M152 248 h56 v26 h-56z"/></g>`)}
  ${z('external', `<path d="M128 132 L150 132 L146 168 L126 160 Z" class="plate"/><path d="M232 132 L210 132 L214 168 L234 160 Z" class="plate"/><path d="M150 136 L210 136 L206 176 L180 186 L154 176 Z" class="plate thin"/><path d="M144 256 L216 256 L214 270 L146 270 Z" class="plate thin"/>`)}
  <rect x="168" y="112" width="24" height="22" class="neck"/>
  ${z('neural', `<path d="M150 66 Q150 34 180 34 Q210 34 210 66 L208 72 L152 72 Z" class="skull"/><path d="M180 36 v30 M164 44 l8 10 h16 l8 -10 M160 60 h40" class="circuit"/><path d="M180 112 v22 M180 134 v150" class="spine"/>`)}
  <path d="M152 70 Q150 118 180 124 Q210 118 208 70 Z" class="face"/>
  ${z('eye', `<path d="M154 80 L206 80 L204 92 L156 92 Z" class="visor"/><circle cx="168" cy="86" r="3" class="pupil"/><circle cx="192" cy="86" r="3" class="pupil"/>`)}
  ${z('audio', `<rect x="140" y="78" width="12" height="24" rx="3" class="ear"/><rect x="208" y="78" width="12" height="24" rx="3" class="ear"/>`)}
  ${z('fashion', `<path d="M70 268 l6 -6 l6 6 l-6 6 z M178 128 l4 -4 l4 4 l-4 4 z M96 216 l10 2 M98 224 l8 2" class="tattoo"/><circle cx="180" cy="128" r="9" class="ring"/>`)}
  <!-- leitura -->
  <text x="14" y="512" class="readout">PACIENTE // ANESTESIA OK</text><text x="346" y="512" class="readout r">SINAIS VITAIS ESTÁVEIS</text>
  ${ZONES.map(([k]) => tag(k)).join('')}
</svg>`;
}

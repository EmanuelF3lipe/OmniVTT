// Encaixe do token no quadrado (mapa visto de cima). Puro, testado em tests/web/tokfit.test.mjs.

/** Parte visível de uma imagem RGBA (w×h), em frações [x, y, largura, altura]. Tudo transparente = imagem inteira. */
export function opaqueBox(data, w, h, min = 24) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > min) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? [0, 0, 1, 1] : [x0 / w, y0 / h, (x1 - x0 + 1) / w, (y1 - y0 + 1) / h];
}

/** Onde desenhar a imagem inteira (iw×ih) para a parte visível caber, centrada em (cx, cy), num quadrado de lado `side`. */
export function fitBox(iw, ih, [bx, by, bw, bh], cx, cy, side) {
  const k = side / Math.max(iw * bw, ih * bh);
  return { x: cx - (bx + bw / 2) * iw * k, y: cy - (by + bh / 2) * ih * k, w: iw * k, h: ih * k, top: cy - ih * bh * k / 2 };
}

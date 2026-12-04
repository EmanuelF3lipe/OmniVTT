// Calibração da grade sobre a imagem do mapa (Configurar mapa). Funções puras, testadas em tests/web/mapcal.test.mjs.
// Scene.img = {url, cell, x, y}: cell = pixels de um quadrado na imagem (0 = imagem esticada na largura da cena),
// x/y = deslocamento em pixels até o canto da grade. Um ponto u (em quadrados) cai no pixel px = u·cell + x.
const r2 = (v) => Math.round(v * 100) / 100;
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Tamanho efetivo de um quadrado, em pixels da imagem. */
export const cellPx = (img, w, imgW) => (+img?.cell > 0 ? +img.cell : imgW / Math.max(1, w));

/** Quantos quadrados inteiros cabem na imagem a partir do deslocamento (entre 4 e max). */
export function fitDims(imgW, imgH, cell, x, y, max = 100) {
  return {
    w: clampInt(Math.floor((imgW - x) / cell + 0.01), 4, max),
    h: clampInt(Math.floor((imgH - y) / cell + 0.01), 4, max),
  };
}

/**
 * A caixa {u1, v1, u2, v2} (em quadrados da cena) foi desenhada em volta de UM quadrado da grade da imagem:
 * devolve o novo {cell, x, y, w, h}, ou null se a caixa for pequena demais (menos de 4 px de lado na imagem).
 */
export function calibrate(img, w, box, imgW, imgH, max = 100) {
  const c = cellPx(img, w, imgW), ox = +img?.x || 0, oy = +img?.y || 0;
  const side = ((Math.abs(box.u2 - box.u1) + Math.abs(box.v2 - box.v1)) / 2) * c;
  if (!(side >= 4)) return null;
  const cell = r2(side);
  const px = Math.min(box.u1, box.u2) * c + ox, py = Math.min(box.v1, box.v2) * c + oy;
  const x = r2(((px % cell) + cell) % cell), y = r2(((py % cell) + cell) % cell);
  return { cell, x: x >= cell ? 0 : x, y: y >= cell ? 0 : y, ...fitDims(imgW, imgH, cell, x, y, max) };
}

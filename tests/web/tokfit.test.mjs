import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opaqueBox, fitBox } from '../../web/js/tokfit.js';

const img = (w, h, on) => { const d = new Uint8ClampedArray(w * h * 4); for (const [x, y] of on) d[(y * w + x) * 4 + 3] = 255; return d; };
test('opaqueBox ignora a margem transparente', () => {
  assert.deepEqual(opaqueBox(img(4, 4, [[1, 2], [2, 3]]), 4, 4), [0.25, 0.5, 0.5, 0.5]);
  assert.deepEqual(opaqueBox(img(4, 4, []), 4, 4), [0, 0, 1, 1]);
});
test('a parte visível cabe no quadrado, centrada, sem deformar', () => {
  for (const [iw, ih, b] of [[200, 200, [0, 0, 1, 1]], [100, 300, [0, 0, 1, 1]], [300, 100, [0.1, 0.2, 0.5, 0.5]]]) {
    const r = fitBox(iw, ih, b, 50, 70, 48), near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9);
    const vw = r.w * b[2], vh = r.h * b[3];
    near(Math.max(vw, vh), 48); near(r.w / r.h, iw / ih);
    near(r.x + b[0] * r.w + vw / 2, 50); near(r.y + b[1] * r.h + vh / 2, 70); near(r.top, 70 - vh / 2);
  }
});

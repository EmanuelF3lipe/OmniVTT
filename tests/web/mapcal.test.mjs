// Testes de web/js/mapcal.js (calibração da grade sobre a imagem do mapa). Rodar: node --test "tests/web/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellPx, fitDims, calibrate } from '../../web/js/mapcal.js';

// imagem de teste: 1500 × 1000 px com grade de 50 px
test('cellPx: quadrado da imagem ou imagem esticada na largura', () => {
  assert.equal(cellPx({ cell: 50 }, 24, 1500), 50);
  assert.equal(cellPx({ cell: 0 }, 24, 1500), 62.5);
});

test('calibrar com a imagem esticada', () => {
  // quadrado efetivo 62,5 px; a caixa cobre os px 100–150 × 50–100 da imagem
  const r = calibrate({ cell: 0, x: 0, y: 0 }, 24, { u1: 1.6, v1: 0.8, u2: 2.4, v2: 1.6 }, 1500, 1000);
  assert.deepEqual(r, { cell: 50, x: 0, y: 0, w: 30, h: 20 });
});

test('calibrar uma grade deslocada', () => {
  // grade desenhada com deslocamento 12,7: caixa sobre os px 112–162 × 57–107
  const r = calibrate({ cell: 50, x: 0, y: 0 }, 30, { u1: 2.24, v1: 1.14, u2: 3.24, v2: 2.14 }, 1500, 1000);
  assert.deepEqual(r, { cell: 50, x: 12, y: 7, w: 29, h: 19 });
});

test('a caixa pode ser desenhada de trás para frente', () => {
  const r = calibrate({ cell: 50, x: 0, y: 0 }, 30, { u1: 3.24, v1: 2.14, u2: 2.24, v2: 1.14 }, 1500, 1000);
  assert.deepEqual(r, { cell: 50, x: 12, y: 7, w: 29, h: 19 });
});

test('respeita o limite de quadrados', () => {
  const r = calibrate({ cell: 50, x: 0, y: 0 }, 30, { u1: 0, v1: 0, u2: 1, v2: 1 }, 6000, 300);
  assert.equal(r.w, 100);
  assert.equal(r.h, 6);
});

test('caixa minúscula (clique sem arrastar) não calibra', () => {
  assert.equal(calibrate({ cell: 50, x: 0, y: 0 }, 30, { u1: 1, v1: 1, u2: 1.04, v2: 1.04 }, 1500, 1000), null);
});

test('fitDims: quadrados inteiros a partir do deslocamento, entre 4 e o máximo', () => {
  assert.deepEqual(fitDims(1000, 800, 40, 0, 0), { w: 25, h: 20 });
  assert.deepEqual(fitDims(100, 100, 50, 0, 0), { w: 4, h: 4 });
});

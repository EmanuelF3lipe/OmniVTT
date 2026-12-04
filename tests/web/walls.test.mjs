// Testes de web/js/walls.js (paredes invisíveis como no Foundry). Rodar: node --test "tests/web/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallsVisible } from '../../web/js/walls.js';

test('jogador não vê as paredes sem a opção da cena', () => {
  assert.equal(wallsVisible({ walls_vis: false }, false, 'select'), false);
  assert.equal(wallsVisible({}, false, 'wall'), false);
});
test('com a opção da cena, todos veem', () => {
  assert.equal(wallsVisible({ walls_vis: true }, false, 'select'), true);
});
test('Mestre vê só com a ferramenta de paredes', () => {
  assert.equal(wallsVisible({}, true, 'wall'), true);
  assert.equal(wallsVisible({}, true, 'select'), false);
});
test('sem cena, nada', () => {
  assert.equal(wallsVisible(null, true, 'wall'), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { isOmniscene, cartoOrigin, embedSrc, acceptMessage, gmHeaders } from '../../web/js/omniscene.js';

test('isOmniscene reconhece só o formato do contrato', () => {
  assert.equal(isOmniscene({ format: 'omniscene', version: 1 }), true);
  assert.equal(isOmniscene({ format: 'omniscene', version: 2 }), true); // o servidor diz o erro de versão
  assert.equal(isOmniscene({ id: 'x', name: 'Mapa', w: 20 }), false); // .json antigo da aba Cenas
  assert.equal(isOmniscene(null), false);
  assert.equal(isOmniscene('omniscene'), false);
});

test('cartoOrigin aceita só http(s) e devolve a origem', () => {
  assert.equal(cartoOrigin('http://localhost:5173/app/'), 'http://localhost:5173');
  assert.equal(cartoOrigin('  https://carto.exemplo.com/x?y=1 '), 'https://carto.exemplo.com');
  assert.equal(cartoOrigin('localhost:5173'), null);
  assert.equal(cartoOrigin('javascript:alert(1)'), null);
  assert.equal(cartoOrigin('file:///C:/carto/index.html'), null);
  assert.equal(cartoOrigin(''), null);
  assert.equal(cartoOrigin(null), null);
});

test('embedSrc acrescenta embed e tema mantendo a consulta', () => {
  assert.equal(embedSrc('http://localhost:5173/'), 'http://localhost:5173/?embed=omnivtt&theme=noiteindigo');
  assert.equal(embedSrc('http://h:1/app?lang=pt#m'), 'http://h:1/app?lang=pt&embed=omnivtt&theme=noiteindigo#m');
  assert.equal(embedSrc('ftp://h/'), null);
});

test('acceptMessage: origem e janela certas, tipo conhecido', () => {
  const win = {};
  const ok = { origin: 'http://localhost:5173', source: win, data: { type: 'cartografo:ready' } };
  assert.equal(acceptMessage(ok, 'http://localhost:5173', win), 'cartografo:ready');
  assert.equal(acceptMessage({ ...ok, origin: 'http://evil.test' }, 'http://localhost:5173', win), null);
  assert.equal(acceptMessage({ ...ok, source: {} }, 'http://localhost:5173', win), null);
  assert.equal(acceptMessage({ ...ok, data: { type: 'outra:coisa' } }, 'http://localhost:5173', win), null);
  assert.equal(acceptMessage({ ...ok, data: 'texto' }, 'http://localhost:5173', win), null);
  const ex = { ...ok, data: { type: 'cartografo:export-omniscene', requestId: 'r1', payload: { format: 'omniscene' } } };
  assert.equal(acceptMessage(ex, 'http://localhost:5173', win), 'cartografo:export-omniscene');
  assert.equal(acceptMessage({ ...ex, data: { ...ex.data, payload: null } }, 'http://localhost:5173', win), null);
  assert.equal(acceptMessage(ok, null, win), null);
});

test('gmHeaders: login de conta, senha de Mestre ou nada', () => {
  assert.deepEqual(gmHeaders({ account: 'ana', password: 's3' }), { 'X-Omni-Enc': 'uri', 'X-Omni-Account': 'ana', 'X-Omni-Password': 's3' });
  assert.deepEqual(gmHeaders({ account: 'joão', password: 'ação' }), { 'X-Omni-Enc': 'uri', 'X-Omni-Account': 'jo%C3%A3o', 'X-Omni-Password': 'a%C3%A7%C3%A3o' });
  assert.deepEqual(gmHeaders({ name: 'Mestre', gm: true }, 'sênha'), { 'X-Omni-Enc': 'uri', 'X-Omni-Gm-Password': 's%C3%AAnha' });
  assert.deepEqual(gmHeaders({ name: 'Mestre', gm: true }), {});
  assert.deepEqual(gmHeaders(null), {});
});

// Testes do céu da tela inicial (web/js/sky.js). Rodar: node --test tests/web/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeStars, constellations, routes, asterism, isSkyBg } from '../../web/js/sky.js';

const W = (n, sys = 'dnd') => Array.from({ length: n }, (_, i) => ({ id: `mundo${i}x${(i * 7919) % 1000}`, system: sys }));
const dist = (a, b, ar) => Math.hypot((a.x - b.x) * ar, a.y - b.y); // em unidades da altura

test('placeStars é estável', () => {
  const ws = W(8);
  const a = placeStars(ws, 1000, 600), b = placeStars(ws, 1000, 600);
  for (const w of ws) assert.deepEqual(a.get(w.id), b.get(w.id));
  const c = placeStars([...ws, { id: 'novo123', system: 'da' }], 1000, 600);
  for (const w of ws) {
    const p = a.get(w.id), q = c.get(w.id);
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) <= 0.15, `${w.id} andou demais`);
  }
});

test('placeStars respeita a margem e o espaçamento', () => {
  const ws = W(12);
  const pos = placeStars(ws, 1000, 600);
  const ps = [...pos.values()];
  for (const p of ps) {
    assert.ok(p.x >= 0.12 && p.x <= 0.88, `x fora da margem: ${p.x}`);
    assert.ok(p.y >= 0.12 && p.y <= 0.88, `y fora da margem: ${p.y}`);
  }
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    assert.ok(dist(ps[i], ps[j], 1000 / 600) >= 0.11, `estrelas ${i} e ${j} grudadas`);
  }
});

test('placeStars com 0 e 1 mundo', () => {
  assert.equal(placeStars([], 1000, 600).size, 0);
  const one = placeStars(W(1), 1000, 600);
  const p = [...one.values()][0];
  assert.ok(Math.abs(p.x - 0.5) < 0.25, `um mundo deveria ficar perto do centro, x=${p.x}`);
});

test('constellations só liga o mesmo sistema', () => {
  const ws = [...W(3, 'dnd'), ...W(2, 'cyberpunk').map((w) => ({ ...w, id: w.id + 'c' }))];
  const pos = placeStars(ws, 1000, 600);
  const edges = constellations(ws, pos);
  assert.equal(edges.length, 3);
  const sys = new Map(ws.map((w) => [w.id, w.system]));
  for (const [a, b] of edges) assert.equal(sys.get(a), sys.get(b));
});

test('isSkyBg reconhece os fundos-padrão e o vazio', () => {
  for (const bg of ['', undefined, '#101826', '#07060B', '#14100b', '#0d0a08']) assert.equal(isSkyBg(bg), true, String(bg));
  assert.equal(isSkyBg('#335577'), false);
});

test('routes liga todos os mundos, mesmo de sistemas diferentes', () => {
  const ws = ['dnd', 'cyberpunk', 'lancer', 'dragonage', 'dnd'].map((s, i) => ({ id: `w${i}q${i * 31}`, system: s }));
  const pos = placeStars(ws, 1000, 600);
  const edges = routes(ws, pos, 1000 / 600);
  assert.equal(edges.length, ws.length - 1);
  const seen = new Set([edges[0][0]]); // árvore: tudo alcançável a partir do primeiro
  for (let k = 0; k < ws.length; k++) for (const [a, b] of edges) if (seen.has(a) || seen.has(b)) { seen.add(a); seen.add(b); }
  assert.equal(seen.size, ws.length);
  for (const [a, b, same] of edges) assert.equal(same, ws.find((w) => w.id === a).system === ws.find((w) => w.id === b).system);
  assert.deepEqual(routes(ws.slice(0, 1), pos), []);
});

test('asterism é estável, fica acima do nome e liga tudo', () => {
  const a = asterism('mundo-abc'), b = asterism('mundo-abc');
  assert.deepEqual(a, b);
  assert.ok(a.pts.length >= 4 && a.pts.length <= 6, `estrelas: ${a.pts.length}`);
  assert.deepEqual(a.pts[0], { x: 0, y: 0, m: 1 });
  for (const p of a.pts.slice(1)) assert.ok(p.y < 0, 'companheira abaixo da estrela (em cima do nome)');
  assert.equal(a.edges.length, a.pts.length - 1);
  const half = asterism('mundo-abc', 0.5);
  assert.ok(Math.abs(half.pts[1].x - a.pts[1].x / 2) < 1e-9);
});

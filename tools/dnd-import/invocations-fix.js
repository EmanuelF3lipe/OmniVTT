// Refaz a lista de invocações do SRD (web/dnd/srd.json) a partir do texto da classe: as que não têm pré-requisito
// (Pact of the Blade, Eldritch Mind…) tinham ficado coladas no fim da anterior. Uso: node tools/dnd-import/invocations-fix.js
const fs = require('fs'), path = require('path');
const F = path.join(__dirname, '../../web/dnd/srd.json');
const srd = JSON.parse(fs.readFileSync(F, 'utf8'));
const txt = srd.classes.warlock.feats.find((f) => f.t.includes('\nAgonizing Blast\n')).t;
const body = txt.slice(txt.indexOf('Agonizing Blast\n'));
const names = [...new Set([...srd.invocations.map((x) => x.n), 'Armor of Shadows', 'Eldritch Mind', 'Pact of the Blade', 'Pact of the Chain', 'Pact of the Tome'])];
const at = names.map((n) => ({ n, i: ('\n' + body).indexOf(`\n${n}\n`) })).sort((a, b) => a.i - b.i);
if (at.some((x) => x.i < 0)) throw new Error('não achei: ' + at.filter((x) => x.i < 0).map((x) => x.n));
srd.invocations = at.map((x, k) => ({ n: x.n, t: body.slice(x.i + x.n.length + 1, at[k + 1] ? at[k + 1].i : undefined).trim() }));
fs.writeFileSync(F, JSON.stringify(srd));
console.log(srd.invocations.map((x) => `${x.n}: ${x.t.length}`).join('\n'));

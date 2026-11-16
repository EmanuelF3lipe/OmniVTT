// Gera web/data/compendium.json a partir do pacote @massif/lancer-data e, opcionalmente,
// de uma pasta com arquivos .lcp (suplementos e NPCs do COMP/CON). Só texto de regra, sem lore.
//
// Uso:  node tools/build-compendium.js <pasta lib do lancer-data> [pasta com arquivos .lcp]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const lib = process.argv[2];
const lcpRoot = process.argv[3];
if (!lib) {
  console.error('Uso: node tools/build-compendium.js <pasta lib do lancer-data> [pasta com arquivos .lcp]');
  process.exit(1);
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const arr_ = (v) => (Array.isArray(v) ? v : v ? [v] : []);

// ------------------------------------------------------------- fontes
/** Cada fonte: { name, get(arquivo) -> lista } */
const sources = [{ name: 'Core', get: (n) => (fs.existsSync(path.join(lib, n + '.json')) ? readJson(path.join(lib, n + '.json')) : []) }];

function findLcps(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...findLcps(p));
    else if (/\.lcp$/i.test(e.name)) out.push(p);
  }
  return out.sort();
}
function extract(file, dest) {
  fs.mkdirSync(dest, { recursive: true });
  try {
    execFileSync('unzip', ['-q', '-o', file, '-d', dest], { stdio: 'ignore' });
  } catch {
    const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
    execFileSync(tar, ['-xf', file, '-C', dest], { stdio: 'ignore' });
  }
}
if (lcpRoot) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lcp-'));
  findLcps(lcpRoot).forEach((file, i) => {
    const d = path.join(tmp, String(i));
    extract(file, d);
    const man = fs.existsSync(path.join(d, 'lcp_manifest.json')) ? readJson(path.join(d, 'lcp_manifest.json')) : {};
    const name = (man.name || path.basename(file, '.lcp')).replace(/^lancer:?\s*/i, '').replace(/\s*(npc\s*)?data$/i, '').replace(/\s*NPCs?$/i, '').trim();
    sources.push({ name, get: (n) => (fs.existsSync(path.join(d, n + '.json')) ? arr_(readJson(path.join(d, n + '.json'))) : []) });
    console.log('  LCP:', name, `(v${man.version || '?'})`);
  });
}
/** Junta um arquivo de todas as fontes, marcando a origem e descartando ids repetidos. */
function all(n) {
  const seen = new Set();
  const out = [];
  for (const s of sources)
    for (const x of arr_(s.get(n))) {
      if (!x || !x.id || seen.has(x.id)) continue;
      seen.add(x.id);
      out.push({ ...x, _src: s.name });
    }
  return out;
}

// ------------------------------------------------------------- texto
const text = (s) =>
  String(s ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li>/gi, '\n• ')
    .replace(/<\/(p|ul|ol|div|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const tagDefs = Object.fromEntries(all('tags').map((t) => [t.id, t]));
const tagName = (t) => (tagDefs[t.id]?.name || t.id.replace(/^tg_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
const tags = (arr) =>
  arr_(arr)
    .filter((t) => t && t.id && !tagDefs[t.id]?.hidden)
    .map((t) => tagName(t).replace('{VAL}', t.val ?? '').trim())
    .join(', ');
const range = (arr) => arr_(arr).map((r) => `${r.type} ${r.val}`).join(' / ');
const damage = (arr) => arr_(arr).map((d) => `${d.val} ${d.type}`).join(' + ');
const actions = (arr) => arr_(arr).map((a) => `[${a.activation || 'Ação'}] ${a.name}: ${text(a.detail)}`).join('\n');
const join = (...parts) => parts.filter(Boolean).join('\n');
const weaponBody = (w) =>
  join(text(w.effect), w.on_attack && 'No ataque: ' + text(w.on_attack), w.on_hit && 'Ao acertar: ' + text(w.on_hit), w.on_crit && 'No crítico: ' + text(w.on_crit), actions(w.actions));

// ------------------------------------------------------------ jogador
const out = {
  version: sources[0].get('info').version || '',
  packs: sources.map((s) => s.name),
  frames: all('frames').filter((f) => f.stats && f.name).map((f) => ({
    id: f.id, name: f.name, source: f.source, ll: f.license_level ?? 2, role: arr_(f.mechtype).join('/'), pack: f._src, variant: f.variant || '',
    mounts: f.mounts || [], stats: f.stats,
    traits: arr_(f.traits).map((t) => ({ name: t.name, desc: text(t.description) })),
    core: {
      name: f.core_system?.name || '',
      desc: join(
        f.core_system?.passive_name && `PASSIVO — ${f.core_system.passive_name}: ${text(f.core_system.passive_effect)}`,
        f.core_system?.active_name && `ATIVO — ${f.core_system.active_name} [${f.core_system.activation || 'Protocol'}]: ${text(f.core_system.active_effect)}`,
        tags(f.core_system?.tags),
      ),
      integrated: f.core_system?.integrated || [],
    },
  })),
  weapons: all('weapons').filter((w) => w.name && !w.id.startsWith('missing')).map((w) => {
    const p = arr_(w.profiles)[0] || w;
    return {
      id: w.id, name: w.name, source: w.source, ll: w.license_level ?? 0, pack: w._src, mount: w.mount, type: w.type, sp: w.sp || 0,
      range: range(p.range), damage: damage(p.damage), tags: tags(p.tags || w.tags),
      notes: join(
        weaponBody(w),
        ...arr_(w.profiles).map((pr, i) => `PERFIL ${i + 1} — ${pr.name}: ${range(pr.range)} · ${damage(pr.damage)}${tags(pr.tags) ? ' · ' + tags(pr.tags) : ''}\n${weaponBody(pr)}`),
      ),
    };
  }),
  systems: [
    ...all('systems').filter((s) => s.name).map((s) => ({
      id: s.id, name: s.name, source: s.source, ll: s.license_level ?? 0, pack: s._src, type: s.type || 'System', sp: s.sp || 0, tags: tags(s.tags),
      desc: join(text(s.effect), actions(s.actions), ...arr_(s.deployables).map((d) => `Implantável — ${d.name}: ${text(d.detail)}`)),
    })),
    ...all('mods').filter((s) => s.name).map((s) => ({
      id: s.id, name: s.name + ' (Mod)', source: s.source, ll: s.license_level ?? 0, pack: s._src, type: 'Weapon Mod', sp: s.sp || 0, tags: tags(s.tags),
      desc: join(text(s.effect), actions(s.actions)),
    })),
  ],
  talents: all('talents').filter((t) => t.name).map((t) => ({ id: t.id, name: t.name, pack: t._src, terse: t.terse || '', ranks: arr_(t.ranks).map((r) => ({ name: r.name, desc: text(r.description) })) })),
  bonuses: all('core_bonuses').filter((c) => c.name).map((c) => ({ id: c.id, name: c.name, source: c.source, pack: c._src, desc: text(c.effect) })),
  skills: all('skills').map((s) => ({ id: s.id, name: s.name, desc: text(s.description) })),
  gear: all('pilot_gear').filter((g) => g.name).map((g) => ({
    id: g.id, name: g.name, type: g.type, pack: g._src, desc: text(g.description), tags: tags(g.tags), range: range(g.range), damage: damage(g.damage),
    bonuses: Object.fromEntries(arr_(g.bonuses).map((b) => [b.id, b.val])),
  })),
  backgrounds: Object.fromEntries(all('backgrounds').map((b) => [b.id, b.name])),
};

// ---------------------------------------------------------------- NPCs
const feats = all('npc_features').filter((f) => f.name);
out.npc = {
  classes: all('npc_classes').map((c) => ({
    id: c.id, name: c.name, role: c.role || '', pack: c._src, stats: c.stats, tactics: text(c.info?.tactics),
    base: c.base_features || [], optional: c.optional_features || [],
  })),
  templates: all('npc_templates').map((t) => ({ id: t.id, name: t.name, pack: t._src, desc: text(t.description), base: t.base_features || [], optional: t.optional_features || [] })),
  features: Object.fromEntries(feats.map((f) => [f.id, {
    id: f.id, name: f.name, type: f.type || 'Trait', origin: f.origin?.name || '', pack: f._src,
    effect: text(f.effect), trigger: text(f.trigger), onHit: text(f.on_hit),
    tags: arr_(f.tags).filter((t) => t?.id).map((t) => [tagName(t), t.val ?? '']),
    wtype: f.weapon_type || '', techType: f.tech_type || '', atk: f.attack_bonus || null, acc: f.accuracy || null,
    dmg: arr_(f.damage).map((d) => ({ type: d.type, damage: d.damage })), range: range(f.range),
    bonus: f.bonus || null, override: f.override || null,
  }])),
};

const dest = path.join(__dirname, '..', 'web', 'data', 'compendium.json');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, JSON.stringify(out));
console.log('compendium.json', (fs.statSync(dest).size / 1024).toFixed(0) + ' KB');
console.log(Object.entries(out).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `${k}:${v.length}`).join(' '),
  `| npc classes:${out.npc.classes.length} templates:${out.npc.templates.length} features:${feats.length}`);

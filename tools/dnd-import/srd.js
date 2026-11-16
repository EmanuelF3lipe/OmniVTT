// Extrai o SRD 5.2.1 (CC-BY-4.0) para JSON: magias, monstros, itens mágicos, talentos, espécies,
// antecedentes, características de classe/subclasse e o glossário de regras.
const { fs, ABIL, DTYPES, SKILLS, CONDS, pages, clean, slug, num, mod, CR_XP, pbFor, mechanics, area } = require('./common');

const SRC = 'SRD 5.2.1';
const file = process.argv[2];
const out = process.argv[3];

// ---- linhas limpas, com o número da página
const L = [];
pages(file).forEach((pg, i) => {
  for (let ln of clean(pg).split('\n')) {
    ln = ln.trim();
    if (!ln) continue;
    if (/^\d+$/.test(ln) || /^(\d+ )?System Reference Document 5\.2\.1( \d+)?$/.test(ln)) continue;
    L.push({ t: ln, p: i + 1 });
  }
});
// junta hifenização que atravessa linhas ("Initia-" + "tive")
for (let i = 0; i < L.length - 1; i++) {
  if (/[a-z]-$/.test(L[i].t) && /^[a-z]/.test(L[i + 1].t)) { L[i].t = L[i].t.slice(0, -1) + L[i + 1].t; L.splice(i + 1, 1); i--; }
}
const T = L.map((x) => x.t);
const find = (re, from = 0) => { for (let i = from; i < T.length; i++) if (typeof re === 'string' ? T[i] === re : re.test(T[i])) return i; return -1; };

// =========================================================== magias
const SCHOOLS = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation'];
const reLvl = new RegExp(`^(?:Level (\\d) (${SCHOOLS.join('|')})|(${SCHOOLS.join('|')}) Cantrip) \\((.*)$`);
function parseSpells(a, b) {
  const sp = [];
  let i = a;
  const isHead = (k) => k + 1 < b && reLvl.test(T[k + 1]) && !/[.:]$/.test(T[k]) && T[k].length < 40;
  while (i < b) {
    if (!isHead(i)) { i++; continue; }
    const name = T[i];
    let lv = T[i + 1];
    let j = i + 2;
    while (!lv.includes(')') && j < b) lv += ' ' + T[j++];
    const m = lv.match(reLvl);
    const classes = m[4].replace(/\).*$/, '').split(/,\s*/).map((x) => x.trim()).filter(Boolean);
    let hd = '';
    while (j < b && !/Duration:/.test(hd)) hd += (hd ? ' ' : '') + T[j++];
    // a linha de Duração pode continuar ("Concentration, up to 1 minute")
    const body = [];
    const page = L[i].p;
    while (j < b && !isHead(j)) body.push(T[j++]);
    i = j;
    const g = (k, next) => (hd.match(new RegExp(`${k}:\\s*(.*?)\\s*(?:${next}:|$)`)) || [])[1] || '';
    const time = g('Casting Time', 'Range'), range = g('Range', 'Components'), comp = g('Components', 'Duration'), dur = g('Duration', '\\$\\$');
    let text = body.join('\n');
    let higher = '';
    const hm = text.match(/\n?(Using a Higher-Level Spell Slot|Cantrip Upgrade)\.\s*([\s\S]*)$/);
    if (hm) { higher = hm[2].trim(); text = text.slice(0, hm.index).trim(); }
    const s = {
      id: slug(name), name, lvl: m[1] ? +m[1] : 0, school: (m[2] || m[3]).toLowerCase(), cls: classes,
      time: time.replace(/\s*or Ritual/i, ''), ritual: /Ritual/i.test(time), range, comp: { v: /\bV\b/.test(comp), s: /\bS\b/.test(comp), m: (comp.match(/M \((.*)\)/) || [])[1] || (/\bM\b/.test(comp) ? '—' : '') },
      dur: dur.replace(/^Concentration,\s*/i, ''), conc: /^Concentration/i.test(dur), text, higher, src: SRC, page,
    };
    Object.assign(s, spellMech(s));
    sp.push(s);
  }
  return sp;
}
function spellMech(s) {
  const t = s.text;
  const o = {};
  let m;
  if ((m = t.match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i))) o.save = ABIL[m[1].toLowerCase()];
  if ((m = t.match(/\b(melee|ranged) spell attack/i))) o.atk = m[1].toLowerCase();
  if (o.save && /half as much damage|half damage/i.test(t)) o.half = true;
  const dmg = [];
  const re = /(\d+d\d+(?:\s*\+\s*\d+)?)\s+(Acid|Bludgeoning|Cold|Fire|Force|Lightning|Necrotic|Piercing|Poison|Psychic|Radiant|Slashing|Thunder) damage/g;
  while ((m = re.exec(t)) && dmg.length < 3) dmg.push({ d: m[1].replace(/\s+/g, ''), t: m[2].toLowerCase() });
  if (dmg.length) o.dmg = dmg;
  if ((m = t.match(/regains? (?:a number of )?Hit Points equal to (\d+d\d+)(\s*plus your spellcasting ability modifier)?/i)) || (m = t.match(/regains? (\d+d\d+)(\s*\+\s*your spellcasting ability modifier)? Hit Points/i))) o.heal = { d: m[1], mod: !!m[2] };
  const ar = area(t);
  if (ar) o.area = ar;
  if ((m = s.higher.match(/increases by (\d+d\d+) for each spell slot level above/i))) o.up = m[1];
  if (s.lvl === 0 && (m = s.higher.match(/increases by (\d+d\d+) when you reach level/i))) o.scale = m[1];
  return o;
}

// =========================================================== monstros
const reSize = /^(Tiny|Small|Medium|Large|Huge|Gargantuan)(?: or (?:Tiny|Small|Medium|Large|Huge))? ([A-Z][A-Za-z ]+?(?: \([^)]+\))?), ([A-Za-z ]+)$/;
const SECT = { Traits: 'traits', Actions: 'actions', 'Bonus Actions': 'bonus', Reactions: 'reactions', 'Legendary Actions': 'legendary' };
const SMALL = new Set(['of', 'the', 'a', 'an', 'and', 'or', 'in', 'on', 'to', 'with', 'from', 'for', 'by', 'at', 'into']);
function entryName(line) {
  const m = line.match(/^([A-Z][^.:]{0,70}?(?: \([^)]*\))?)\.\s+(.*)$/);
  if (!m) return null;
  const nm = m[1].replace(/\([^)]*\)/g, '').trim();
  const ok = nm.split(/\s+/).every((w, k) => /^[A-Z0-9]/.test(w) || (k > 0 && SMALL.has(w)) || /^[+-]?\d/.test(w) || /^[a-z]+-[A-Z]/.test(w));
  return ok ? { n: m[1].trim(), t: m[2] } : null;
}
function parseMonsters(a, b) {
  const mons = [];
  const starts = [];
  for (let i = a; i < b - 1; i++) if (reSize.test(T[i + 1]) && T[i].length < 50 && !/[.:]$/.test(T[i])) starts.push(i);
  starts.forEach((s, k) => {
    const e = k + 1 < starts.length ? starts[k + 1] : b;
    const name = T[s];
    const sm = T[s + 1].match(reSize);
    const mo = { id: slug(name), name, size: sm[1].toLowerCase(), type: sm[2], align: sm[3], src: SRC, page: L[s].p };
    // cabeçalho até a primeira seção
    let j = s + 2;
    const head = [];
    while (j < e && !SECT[T[j]]) head.push(T[j++]);
    let H = head.join(' ').replace(/MOD SAVE/g, ' ').replace(/\b(Str|Dex|Con|Int|Wis|Cha)(\d)/g, '$1 $2').replace(/[\u2212\u2013]/g, '-').replace(/\s+/g, ' ');
    let m;
    if ((m = H.match(/\bAC (\d+)(?: \(([^)]+)\))?/))) { mo.ac = +m[1]; if (m[2]) mo.acNote = m[2]; }
    if ((m = H.match(/Initiative ([+-]\d+) \((\d+)\)/))) mo.init = +m[1];
    if ((m = H.match(/\bHP (\d+)(?: \(([^)]+)\))?/))) { mo.hp = +m[1]; mo.hd = (m[2] || '').replace(/\s+/g, ''); }
    if ((m = H.match(/Speed (.+?)(?= Initiative| Str \d| HP \d|$)/))) mo.speed = speedParse(m[1]);
    // atributos: "Str 21 +5 +5 Dex 9 -1 +3 Con 15 Int 18 +4 +8 ..." + sobras (mod/save que o PDF jogou para o fim)
    const ab = {}, sv = {};
    const parsed = parseAbil(H);
    Object.assign(ab, parsed.ab); Object.assign(sv, parsed.sv); H = parsed.rest;
    Object.assign(mo, ab);
    const saves = {};
    for (const k of Object.keys(sv)) if (ab[k] != null && sv[k] !== mod(ab[k])) saves[k] = sv[k];
    if (Object.keys(saves).length) mo.saves = saves;
    const fld = (k) => (H.match(new RegExp(`\\b${k} (.+?)(?= (?:Skills|Vulnerabilities|Resistances|Immunities|Gear|Senses|Languages|CR) |$)`)) || [])[1];
    const sk = fld('Skills');
    if (sk) { mo.skills = {}; for (const x of sk.split(/,\s*/)) { const q = x.match(/^([A-Za-z ]+?) ([+-]\d+)/); if (q && SKILLS[q[1].toLowerCase()] != null) mo.skills[q[1].toLowerCase()] = +q[2]; } }
    const dl = (k) => { const v = fld(k); if (!v) return; const [d, c] = v.split(';'); return { d: d.split(/,\s*|\s+and\s+/).map((x) => x.trim().toLowerCase()).filter(Boolean), c: (c || '').split(/,\s*/).map((x) => x.trim().toLowerCase()).filter((x) => CONDS.includes(x)) }; };
    const vu = dl('Vulnerabilities'), re2 = dl('Resistances'), im = dl('Immunities');
    if (vu) mo.vuln = vu.d.join(', ');
    if (re2) mo.res = re2.d.join(', ');
    if (im) { mo.imm = im.d.filter((x) => !CONDS.includes(x)).join(', '); if (im.c.length) mo.cimm = im.c; }
    const gear = fld('Gear'); if (gear) mo.gear = gear;
    const se = fld('Senses'); if (se) { mo.senses = se.replace(/;?\s*Passive Perception \d+/, '').trim(); const pp = se.match(/Passive Perception (\d+)/); if (pp) mo.pp = +pp[1]; }
    const la = fld('Languages'); if (la) mo.langs = la;
    if ((m = H.match(/\bCR (\d+\/\d+|\d+) \(XP ([\d,]+)(?:,? or ([\d,]+) in lair)?(?:; PB \+(\d+))?/))) { mo.cr = m[1]; mo.xp = num(m[2].replace(/,/g, '')); if (m[3]) mo.xpLair = num(m[3].replace(/,/g, '')); mo.pb = m[4] ? +m[4] : pbFor(m[1]); }
    else { mo.cr = '0'; mo.xp = 0; mo.pb = 2; }
    // seções
    let sec = null, cur = null;
    for (; j < e; j++) {
      const ln = T[j];
      if (SECT[ln]) { sec = SECT[ln]; cur = null; mo[sec] ||= []; continue; }
      if (!sec) continue;
      if (sec === 'legendary' && /^Legendary Action Uses: (\d+)/.test(ln)) { mo.legUses = +ln.match(/Uses: (\d+)/)[1]; mo.legText = ln; cur = null; continue; }
      const en = entryName(ln);
      if (en) { cur = { n: en.n, t: en.t }; mo[sec].push(cur); }
      else if (cur) cur.t += '\n' + ln;
      else if (sec === 'legendary' && mo.legText) mo.legText += ' ' + ln;
    }
    for (const k of ['traits', 'actions', 'bonus', 'reactions', 'legendary']) for (const x of mo[k] || []) { const mc = mechanics(x.n + ". " + x.t); if (Object.keys(mc).length) x.m = mc; const ar = area(x.t); if (ar) x.area = ar; }
    if (mo.hp) mons.push(mo);
  });
  return mons;
}
function parseAbil(H) {
  const tk = H.split(' ');
  const ab = {}, sv = {}, missing = [];
  const AB = ['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha'];
  let lastI = -1, firstI = -1;
  const sg = (x) => /^[+-]\d+$/.test(x || '');
  for (let i = 0; i < tk.length; i++) {
    if (AB.includes(tk[i]) && /^\d+$/.test(tk[i + 1] || '')) {
      const k = tk[i].toLowerCase(), sc = +tk[i + 1];
      if (firstI < 0) firstI = i;
      ab[k] = sc;
      if (sg(tk[i + 2]) && +tk[i + 2] === mod(sc) && sg(tk[i + 3])) { sv[k] = +tk[i + 3]; i += 3; } else { missing.push(k); i += 1; }
      lastI = i;
      if (Object.keys(ab).length === 6) break;
    }
  }
  let j = lastI + 1;
  for (const k of missing) {
    if (sg(tk[j]) && sg(tk[j + 1]) && +tk[j] === mod(ab[k])) { sv[k] = +tk[j + 1]; j += 2; } else sv[k] = mod(ab[k]);
  }
  const rest = firstI < 0 ? H : [...tk.slice(0, firstI), ...tk.slice(j)].join(' ');
  return { ab, sv, rest };
}
function speedParse(s) {
  const o = {};
  const w = s.match(/^(\d+) ft/); if (w) o.walk = +w[1];
  for (const k of ['Burrow', 'Climb', 'Fly', 'Swim']) { const m = s.match(new RegExp(`${k} (\\d+) ft\\.?( \\(hover\\))?`, 'i')); if (m) { o[k.toLowerCase()] = +m[1]; if (m[2]) o.hover = true; } }
  if (!Object.keys(o).length) o.walk = 0;
  return o;
}

// =========================================================== itens mágicos
const reItem = /^(Armor|Weapon|Wondrous Item|Potion|Ring|Rod|Scroll|Staff|Wand)(?: \(([^)]*)\))?, (.*?(?:Common|Uncommon|Rare|Very Rare|Legendary|Artifact|Varies).*?)$/;
function parseItems(a, b) {
  const items = [];
  const starts = [];
  for (let i = a; i < b - 1; i++) if (reItem.test(T[i + 1]) && T[i].length < 60 && !/[.:]$/.test(T[i])) starts.push(i);
  starts.forEach((s, k) => {
    const e = k + 1 < starts.length ? starts[k + 1] : b;
    const m = T[s + 1].match(reItem);
    const rar = m[3];
    items.push({
      id: slug(T[s]), name: T[s], cat: m[1].toLowerCase(), sub: m[2] || '', rarity: (rar.match(/Very Rare|Common|Uncommon|Rare|Legendary|Artifact|Varies/i) || [''])[0].toLowerCase(),
      attune: /Requires Attunement/i.test(rar) ? (rar.match(/Requires Attunement(?: by ([^)]+))?/i)[1] || true) : false,
      text: T.slice(s + 2, e).join('\n'), src: SRC, page: L[s].p, bonus: (T[s].match(/\+(\d)/) || [])[1] ? +(T[s].match(/\+(\d)/))[1] : undefined,
    });
  });
  return items;
}

// =========================================================== talentos
function parseFeats(a, b) {
  const feats = [];
  const reCat = /^(Origin|General|Fighting Style|Epic Boon) Feat(?: \((Prerequisite: [^)]*)\))?$/;
  const starts = [];
  for (let i = a; i < b - 1; i++) {
    let nx = T[i + 1];
    if (/^General Feat \(Prerequisite:/.test(nx) && !nx.endsWith(')') && T[i + 2]) nx += ' ' + T[i + 2];
    if (reCat.test(nx)) starts.push([i, nx]);
  }
  starts.forEach(([s, cl], k) => {
    const e = k + 1 < starts.length ? starts[k + 1][0] : b;
    const m = cl.match(reCat);
    let body = T.slice(s + 2, e);
    if (!T[s + 1].endsWith(')') && /Prerequisite/.test(T[s + 1])) body = body.slice(1);
    feats.push({ id: slug(T[s]), name: T[s], cat: m[1].toLowerCase().replace(' ', ''), pre: (m[2] || '').replace(/^Prerequisite:\s*/, ''), text: body.join('\n'), repeat: /Repeatable\./.test(body.join(' ')), src: SRC, page: L[s].p });
  });
  return feats;
}

// =========================================================== espécies e antecedentes
function parseSpecies(a, b) {
  const sp = [];
  const starts = [];
  for (let i = a; i < b - 1; i++) if (/^Creature Type: /.test(T[i + 1])) starts.push(i);
  starts.forEach((s, k) => {
    const e = k + 1 < starts.length ? starts[k + 1] : b;
    const h = T[s + 1];
    const traits = [];
    let cur = null;
    for (const ln of T.slice(s + 2, e)) {
      if (/^As an? .*, you have these special traits\.?/.test(ln)) { const rest = ln.replace(/^As an? .*?, you have these special traits\.\s*/, ''); if (rest) { const en = entryName(rest); if (en) { cur = { n: en.n, t: en.t }; traits.push(cur); } } continue; }
      const parts = ln.split(/(?<=\.)\s+(?=[A-Z][A-Za-z' ]{2,40}\.\s)/);
      for (const part of parts) {
        const en = entryName(part);
        if (en && en.n.split(' ').length <= 5) { cur = { n: en.n, t: en.t }; traits.push(cur); } else if (cur) cur.t += (cur.t.endsWith('-') ? '' : ' ') + part;
      }
    }
    sp.push({ id: slug(T[s]), name: T[s], type: (h.match(/Creature Type: (\w+)/) || [])[1], size: (h.match(/Size: ([^(]+?)(?: \(|Speed|$)/) || [])[1]?.trim(), speed: +((h.match(/Speed: (\d+)/) || [])[1] || 30), traits, src: SRC, page: L[s].p });
  });
  return sp;
}
function parseBackgrounds(a, b) {
  const bg = [];
  const starts = [];
  for (let i = a; i < b - 1; i++) if (/^Ability Scores: /.test(T[i + 1])) starts.push(i);
  starts.forEach((s, k) => {
    const e = k + 1 < starts.length ? starts[k + 1] : b;
    const h = T.slice(s + 1, e).join(' ');
    const g = (k2, nx) => ((h.match(new RegExp(`${k2}:\\s*(.*?)\\s*(?:${nx}:|$)`)) || [])[1] || '').trim();
    bg.push({
      id: slug(T[s]), name: T[s], abil: g('Ability Scores', 'Feat').split(/,\s*|\s+and\s+/).map((x) => ABIL[x.trim().toLowerCase()]).filter(Boolean),
      feat: g('Feat', 'Skill Proficiencies').replace(/\s*\(see "Feats"\)/, ''), skills: g('Skill Proficiencies', 'Tool Proficiency').split(/,\s*|\s+and\s+/).map((x) => x.trim().toLowerCase()).filter((x) => SKILLS[x] != null),
      tool: g('Tool Proficiency', 'Equipment').replace(/\s*\(see "Equipment"\)/, ''), equip: g('Equipment', '\\$\\$'), src: SRC, page: L[s].p,
    });
  });
  return bg;
}

// =========================================================== classes (texto das características)
const CLASSES = ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard'];
function parseClasses() {
  const res = {};
  CLASSES.forEach((c, ci) => {
    const a = find(`Core ${c} Traits`);
    const b = ci + 1 < CLASSES.length ? find(`Core ${CLASSES[ci + 1]} Traits`, a + 1) : find('Character Origins', a + 1);
    const feats = [], subs = [];
    let cur = null, sub = null;
    for (let i = a; i < b; i++) {
      const ln = T[i];
      let m;
      if ((m = ln.match(new RegExp(`^${c} Subclass: (.+)$`)))) { sub = { name: m[1], id: slug(m[1]), feats: [], desc: '', page: L[i].p }; subs.push(sub); cur = null; continue; }
      if ((m = ln.match(/^Level (\d+): (.+)$/))) { cur = { lvl: +m[1], n: m[2].trim(), t: '' }; (sub ? sub.feats : feats).push(cur); continue; }
      if (/^(Barbarian|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard) (Features|Spell List)$/.test(ln) || /^(Cantrips|Level \d Spells) \(/.test(ln)) { cur = null; continue; }
      if (cur) cur.t += (cur.t ? '\n' : '') + ln;
      else if (sub && !sub.feats.length) sub.desc += (sub.desc ? ' ' : '') + ln;
    }
    // listas de opções que aparecem dentro do capítulo (Metamagia, Invocações, Estilos…)
    res[slug(c)] = { name: c, feats, subs, page: L[a]?.p };
  });
  return res;
}
// opções de Invocação Sobrenatural e Metamagia
function parseOptions(head, end, reHead) {
  const a = find(head), b = find(end, a + 1);
  const opts = [];
  let cur = null;
  for (let i = a + 1; i < b; i++) {
    if (reHead.test(T[i + 1] || '') || (i + 1 < b && /^(Prerequisite|Cost):/.test(T[i + 1]))) { cur = { n: T[i], t: '' }; opts.push(cur); continue; }
    if (cur) cur.t += (cur.t ? '\n' : '') + T[i];
  }
  return opts;
}

// =========================================================== glossário de regras
function parseGlossary(a, b) {
  const g = [];
  let cur = null;
  for (let i = a; i < b; i++) {
    const ln = T[i];
    const m = ln.match(/^([A-Z][A-Za-z' -]{1,40}?)(?: \[(Condition|Action|Area of Effect|Attitude|Hazard)\])?$/);
    if (m && i + 1 < b && !/[.,;:]$/.test(ln) && ln.split(' ').length <= 5 && T[i + 1].length > 40) { cur = { n: m[1], tag: m[2] || '', t: '' }; g.push(cur); continue; }
    if (cur) cur.t += (cur.t ? '\n' : '') + ln;
  }
  return g;
}

// ---- seções do livro
const iSpellDesc = find('Spell Descriptions', 200);
const iGloss = find('Rules Glossary', iSpellDesc);
const iTool = find('Gameplay Toolbox', iGloss);
const iItems = find('Magic Items A–Z', 200);
const iMon = find('Monsters A–Z', 200);
const iMonEnd = T.length;
const iBg = find('Background Descriptions');
const iSpc = find('Species Descriptions');
const iFeat = find('Feat Descriptions');
const iEquip = find(/^Coins$/, iFeat);

const data = {
  src: SRC, license: 'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
  spells: parseSpells(iSpellDesc, iGloss),
  monsters: parseMonsters(iMon, iMonEnd),
  items: parseItems(iItems, find('Monsters', iItems)),
  feats: parseFeats(iFeat, iEquip),
  species: parseSpecies(iSpc, iFeat),
  backgrounds: parseBackgrounds(iBg, find('Character Species', iBg)),
  classes: parseClasses(),
  invocations: parseOptions('Eldritch Invocation Options', 'Warlock Spell List', /^Prerequisite:/),
  metamagic: parseOptions('Metamagic Options', 'Sorcerer Spell List', /^Cost:/),
  glossary: parseGlossary(iGloss + 1, iTool),
};
fs.writeFileSync(out, JSON.stringify(data));
console.log(Object.entries(data).map(([k, v]) => `${k}:${Array.isArray(v) ? v.length : typeof v === 'object' ? Object.keys(v).length : ''}`).join(' '));

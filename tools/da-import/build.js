// Dragon Age RPG (Jambô / Green Ronin): extrai dos livros do anfitrião o conteúdo de jogo para data/dragonage/core.json.
// O texto vem do pdftotext (livro básico, Crônicas de Thedas, referências, errata, aventura) e fica só no computador
// do anfitrião — nada disso vai para o git. Este script lê data/dragonage/txt/*.txt e grava:
//   backgrounds, classes (níveis e poderes), focos, talentos, especializações, feitiços, façanhas (combate, magia,
//   exploração, interpretação), armas, armaduras, adversários e o texto de cada livro (para leitura no compêndio).
// Uso: node tools/da-import/build.js [--report]
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '../../data/dragonage');
const TXT = path.join(DIR, 'txt');
const REPORT = process.argv.includes('--report');

const norm = (s) => s.replace(/\r/g, '').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/ﬀ/g, 'ff').replace(/ﬃ/g, 'ffi').replace(/ﬄ/g, 'ffl').replace(/\u00ad/g, '')
  .replace(/([a-zà-ú])-\n([a-zà-ú])/g, '$1$2').replace(/[ \t]+/g, ' ')
  // ligaduras fi/fl que o pdftotext separa: "Af lição", "Petrif icar", "f lagelado"
  .replace(/([A-Za-zÀ-ú])f ([il][a-zà-ú])/g, '$1f$2').replace(/(^|[\s(])f ([il][a-zà-ú]{2})/g, '$1f$2');
const pagesOf = (f) => norm(fs.readFileSync(path.join(TXT, f), 'utf8')).split('\f');
const LB = pagesOf('dragon-age-rpg-livro-basico.txt'); // índice 0 = página 1 do PDF (página impressa = índice)
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s(\-])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E|Em|A|O|Com)\b/g, (w, x, i) => (i ? w.toLowerCase() : w));
/** Páginas [a, b] (números do PDF, 1 = primeira) juntas num texto. */
const span = (a, b) => LB.slice(a - 1, b).join('\n');
/** Tira rodapés ("52\n\nCapítulo Dois", "Criação de Personagem\n\n13"). */
const unfoot = (s) => s.replace(/\n\d{1,3}\n+(Capítulo [A-ZÁ-Úa-zá-ú]+|Criação de Personagem|Introdução)\s*\n/g, '\n').replace(/\n(Capítulo [A-Za-zá-ú]+|Criação de Personagem)\n+\d{1,3}\s*(\n|$)/g, '\n');
const joinPara = (s) => s.split(/\n{2,}/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).join('\n\n');

// ------------------------------------------------------------------ habilidades e focos
const ABIL = [['ast', 'Astúcia'], ['com', 'Comunicação'], ['con', 'Constituição'], ['des', 'Destreza'], ['for', 'Força'], ['mag', 'Magia'], ['per', 'Percepção'], ['von', 'Vontade']];
const abilKey = (n) => (ABIL.find(([, x]) => slug(x) === slug(n)) || [])[0];
/** "FORÇA (MACHADOS)" → { ab: 'for', f: 'Machados' } */
const focusRef = (s) => { const m = s.match(/([A-ZÁ-Ú]{4,})\s*\(([^)]+)\)/); return m && abilKey(m[1]) ? { ab: abilKey(m[1]), f: titleCase(m[2].trim()) } : null; };

function parseFocuses() {
  const t = unfoot(span(55, 57)).replace(/\s+/g, ' ');
  const out = {};
  const UP = 'A-ZÁ-ÚÇÃÕÂÊÔ';
  for (const [k, n] of ABIL) {
    const i = t.search(new RegExp(`Focos de ${n}`, 'i'));
    if (i < 0) continue;
    const rest = t.slice(i + 9 + n.length);
    const j = rest.search(/Focos de (?:Astúcia|Comunicação|Constituição|Destreza|Força|Magia|Percepção|Vontade)/i);
    const body = j > 0 ? rest.slice(0, j) : rest.slice(0, 3000);
    const re = new RegExp(`([${UP}][${UP} ]{2,34}):\\s*(.+?)(?=\\s[${UP}][${UP} ]{2,34}:|$)`, 'g');
    out[k] = [...body.matchAll(re)].filter((m) => !/^CAP[ÍI]TULO/.test(m[1].trim()))
      .map((m) => ({ n: titleCase(m[1].trim()), t: m[2].replace(/\s*Veja o$/, '').replace(/\s*\d{1,3} Capítulo [A-Za-zá-ú]+\s*/g, ' ').trim() }));
  }
  return out;
}

// ------------------------------------------------------------------ históricos
const BG_NAMES = ['Anão da Superfície', 'Anão de Casta Alta', 'Anão de Casta Baixa', 'Anão do Pó', 'Andarilho Antivano', 'Apóstata', 'Artesão Fereldeniano', 'Avvar', 'Aventureiro Nevarrano', 'Beresaad Qunari', 'Burguês das Planícies Livres', 'Convertido Seheron', 'Elfo Escravo Fugitivo', 'Elfo Urbano', 'Elfo Valeano', 'Estudante Orlesiano', 'Exilado Orlesiano', 'Homem Livre Fereldeniano', 'Mago do Círculo', 'Mercador Rivaini', 'Nobre Fereldeniano', 'Nobre Orlesiano', 'Plebeu Orlesiano', 'Saqueador do Mar Desperto', 'Selvagem Chasind', 'Sobrevivente Ander', 'Tal-Vashoth', 'Tevinter, Altus', 'Tevinter, Laetan', 'Tevinter, Soporati'];
const BG_RACE = { 'beresaad-qunari': 'qunari', 'convertido-seheron': 'humano', 'tal-vashoth': 'qunari', apostata: 'elfo ou humano', 'mago-do-circulo': 'elfo ou humano' };
const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'um', 'uma']);
const toks = (s) => slug(s).split('-').filter((w) => w && !STOP.has(w));
const nameRe = (n) => n.replace(/,/g, ',?').replace(/ /g, '\\s+').replace(/Seheron/, 'Se[hr]+[ae]ron');
/** Benefício da tabela 2d6: "Foco: FORÇA (MACHADOS)", "Força +1", "Grupo de armas: X", "Talento: X", "Falar élfico". */
const BEN_RE = /Foco:\s*[A-Za-zÁ-Úá-ú]+\s*\([^)]+\)|(?:Astúcia|Comunicação|Constituição|Destreza|Força|Magia|Percepção|Vontade) \+1|Grupo de [Aa]rmas:\s*[A-Za-zÁ-Úá-ú]+(?: [a-zá-ú]+)*|Talento:\s*[A-Za-zÁ-Úá-ú]+(?: [a-zá-ú]+)*|Arma:\s*[A-Za-zÁ-Úá-ú]+(?: [a-zá-ú]+)*|Falar [a-zá-ú]+/g;
const isTableLine = (l) => /^\d{1,2}(?:-\d{1,2})?$/.test(l) || /^(?:Foco:|Grupo de|Talento:|Arma:|Falar |(?:Astúcia|Comunicação|Constituição|Destreza|Força|Magia|Percepção|Vontade) \+1)/.test(l) || /^[A-ZÁ-ÚÇÃÕÂÊÔ ]+\)$/.test(l);
function bgTable(t, n) {
  const m = new RegExp(`\\n${nameRe(n)}\\s*\\n\\s*(?:2D6\\s*\\n\\s*)?BENEF[ÍI]CIO(\\s*\\(ELFO\\)\\s*BENEF[ÍI]CIO\\s*\\(HUMANO\\))?`, 'i').exec(t);
  if (!m) return null;
  const L = t.slice(m.index + m[0].length).split('\n').map((x) => x.trim());
  const keep = [];
  let blank = 0;
  for (const l of L) {
    if (!l) { if (++blank > 2) break; continue; }
    blank = 0;
    if (!keep.length || isTableLine(l) || /\([^)]*$/.test(keep[keep.length - 1])) keep.push(l); else break;
  }
  const flat = keep.join(' ').replace(/\s+/g, ' ').replace(/\*/g, '');
  const L2 = (flat.match(BEN_RE) || []).map((x) => x.trim().replace(/^Foco:\s*([A-Za-zÁ-Úá-ú]+)/, (y, a) => `Foco: ${a.toUpperCase()}`).replace(/^Grupo de armas/i, 'Grupo de armas').replace(/élfico$/, 'élfico'));
  if (m[1]) { const el = [], hu = []; L2.slice(0, 16).forEach((x, i) => (i % 2 ? hu : el).push(x)); return { elfo: el, humano: hu }; }
  return L2.slice(0, 8);
}
function parseBackgrounds() {
  const t = unfoot(span(14, 31));
  const out = [];
  // títulos de lore: o nome numa linha que não é seguida pela tabela
  const heads = BG_NAMES.map((n) => {
    const nr = n === 'Homem Livre Fereldeniano' ? 'Homem \\(Mulher\\) Livre Fereldeniano \\(a\\)' : nameRe(n);
    const m = new RegExp(`\\n${nr}\\s*\\n(?!\\s*(?:2D6|BENEF))`, 'i').exec(t);
    return { n, at: m ? m.index : -1, end: m ? m.index + m[0].length : -1 };
  });
  const starts = heads.filter((h) => h.at >= 0).map((h) => h.at).sort((a, b) => a - b);
  const plays = [...t.matchAll(/Jogando com (?:um|uma) ([^\n]+)/g)].map((m) => ({ tk: toks(m[1]), at: m.index, bl: [] }));
  // blocos de "•": o PDF quebra listas entre colunas (às vezes antes do título). O primeiro bloco depois do título é
  // do histórico; os soltos são cortados em "Role duas vezes…" e cada pedaço vai para o histórico incompleto mais perto.
  const isEnd = (b) => /^Role duas vezes/.test(b);
  const isStart = (b) => /^Adicione \d/.test(b);
  const orphans = [];
  for (const run of t.matchAll(/(?:^|\n)((?:•[^\n]*(?:\n(?!\s*\n|•)[^\n]*)*\n?)+)/g)) {
    const items = run[1].split('•').slice(1).map((b) => b.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const prev = plays.filter((p) => p.at < run.index);
    const own = prev[prev.length - 1];
    const nextAt = plays.find((p) => p.at > own?.at)?.at ?? Infinity;
    if (own && !own.bl.length && run.index < nextAt) {
      const k = items.findIndex(isEnd);
      own.bl.push(...(k >= 0 ? items.slice(0, k + 1) : items));
      if (k >= 0 && k + 1 < items.length) orphans.push({ at: run.index, items: items.slice(k + 1) });
      own.last = run.index;
    } else {
      let cur = [];
      for (const b of items) { cur.push(b); if (isEnd(b)) { orphans.push({ at: run.index, items: cur }); cur = []; } }
      if (cur.length) orphans.push({ at: run.index, items: cur });
    }
  }
  for (const o of orphans) {
    const lastP = plays[plays.length - 1];
    if (o.at > (lastP.last ?? lastP.at)) continue; // depois do último histórico (texto de outra seção)
    const open = plays.filter((p) => (isStart(o.items[0]) ? !p.bl.some(isStart) : !p.bl.some(isEnd)));
    const dist = (p) => Math.min(Math.abs(o.at - p.at), Math.abs(o.at - (p.last ?? p.at)));
    const tgt = open.sort((a, b) => dist(a) - dist(b))[0];
    if (!tgt) continue;
    if (isStart(o.items[0])) tgt.bl.unshift(...o.items); else tgt.bl.push(...o.items);
  }
  for (const h of heads) {
    let lore = '';
    if (h.at >= 0) {
      const next = starts.find((x) => x > h.at) ?? t.length;
      let body = t.slice(h.end, next);
      const cut = body.search(/\nJogando com|\n2D6|\n•/);
      if (cut >= 0) body = body.slice(0, cut);
      lore = joinPara(body);
    }
    const bt = toks(h.n);
    const pb = plays.filter((p) => bt.every((w) => p.tk.includes(w))).sort((a, b) => a.tk.length - b.tk.length)[0];
    const bullets = pb ? pb.bl : [];
    const abil = {}, focus = [], classes = new Set();
    let langs = '';
    for (const b of bullets) {
      for (const am of b.matchAll(/Adicione (\d) (?:à|ao|a) sua ([A-ZÁ-Úa-zá-ú]+)/gi)) if (abilKey(am[2])) abil[abilKey(am[2])] = +am[1];
      if (/^(?:Escolha|Você (?:recebe|ganha))/i.test(b) && /focos?/i.test(b) && !/classe/i.test(b)) for (const m of b.matchAll(/([A-ZÁ-Ú]{4,})\s*\(([^)]+)\)/g)) { const r = focusRef(m[0]); if (r && !focus.some((f) => f.ab === r.ab && f.f === r.f)) focus.push(r); }
      if (/idioma|língua/i.test(b) && /falar|ler/i.test(b)) langs = b.replace(/^Você (?:é capaz de|pode) /i, '').replace(/\.$/, '');
      if (/classes?[:\s]/i.test(b) && /^Escolha|^Você (?:é|deve)/i.test(b)) for (const c of ['guerreiro', 'ladino', 'mago']) if (new RegExp(c, 'i').test(b)) classes.add(c);
    }
    const sl = slug(h.n);
    const tb = bgTable(t, h.n);
    const race = (bullets.some((b) => /^Escolha sua raça entre humano ou elfo/i.test(b)) && 'elfo ou humano') || BG_RACE[sl] || (/^an[ãa]o/i.test(h.n) ? 'anão' : /^elfo/i.test(h.n) ? 'elfo' : 'humano');
    out.push({ id: sl, name: h.n, race, abil, focus, langs, classes: classes.size ? [...classes] : ['guerreiro', 'ladino', 'mago'], table: tb || [], text: lore, rules: bullets, page: pageOf(h.n.split(',')[0]) });
  }
  return out;
}
function pageOf(needle, from = 1) { for (let i = from - 1; i < LB.length; i++) if (LB[i].includes(needle)) return i; return 0; }

// ------------------------------------------------------------------ classes
function parseClasses() {
  const out = {};
  // cada classe vai do seu título até o título da próxima (as páginas são compartilhadas)
  const all = unfoot(span(32, 40)).replace(/Nívl /g, 'Nível ');
  const CL = [['guerreiro', 'Guerreiro', 33], ['ladino', 'Ladino', 35], ['mago', 'Mago', 37]];
  const hp = CL.map(([, n], i) => { let k = -1; for (let j = 0; j <= i; j++) k = all.indexOf('HABILIDADES PRIMÁRIAS', k + 1); return all.lastIndexOf(`\n${n}\n`, k); });
  const tail = all.search(/\nEspecializações\n|\nCAPÍTULO 3|\nCapítulo Três\n\n?Focos/);
  for (const [ci, [id, n, a]] of CL.entries()) {
    const raw = all.slice(hp[ci], ci + 1 < CL.length ? hp[ci + 1] : tail > hp[ci] ? tail : all.length);
    const t = raw.replace(/\s+/g, ' ');
    const g = (re) => (t.match(re) || [])[1]?.trim() || '';
    const prim = g(/HABILIDADES PRIMÁRIAS:\s*([^.]+)\./).split(/,|\se\s/).map((x) => abilKey(x.trim())).filter(Boolean);
    const sec = g(/HABILIDADES SECUNDÁRIAS:\s*([^.]+)\./).split(/,|\se\s/).map((x) => abilKey(x.trim())).filter(Boolean);
    const health = +(g(/SAÚDE INICIAL:\s*(\d+)/) || 0);
    const groups = g(/GRUPOS DE ARMAS:\s*(.+?)\.\s*Poderes de [Cc]lasse/);
    const levels = {};
    for (const m of t.matchAll(/Nível (\d{1,2}) ((?:[A-ZÁ-ÚÇÃÕÂÊÔ]{2,}[ -]?)+):\s*(.+?)(?=(?: Nível \d{1,2} [A-ZÁ-Ú]{2,})|(?: [A-ZÁ-Ú][a-zá-ú]+ \d+ (?:[A-ZÁ-Ú]{3,}))|$)/g)) {
      const lv = +m[1];
      if (lv < 1 || lv > 20) continue;
      (levels[lv] ||= []).push({ n: titleCase(m[2].trim()), t: m[3].trim() });
    }
    // continuação de "Nível N" dentro do mesmo nível ("TÍTULO: texto" sem "Nível")
    const intro = joinPara(raw.split(/HABILIDADES PRIMÁRIAS/)[0].replace(new RegExp(`^\\n${n}\\n`), ''));
    out[id] = { id, name: n, prim, sec, health, groups, levels, text: intro.slice(0, 2500), page: a - 1 };
  }
  return out;
}

// ------------------------------------------------------------------ talentos e especializações
function parseTalentLike(a, b, kind) {
  const t = unfoot(span(a, b));
  const out = [];
  const re = /\n([A-ZÁ-Ú][^\n]{2,45})\n(CLASSES?:[^\n]*(?:\n(?!NOVATO|[A-ZÁ-Ú][^\n]{2,45}\nCLASSES?:)[^\n]*)*?)\n?NOVATO:/g;
  const hits = [];
  let m;
  while ((m = re.exec(t))) hits.push({ n: m[1].trim(), at: m.index, head: m[2] });
  // especializações: "Nome\n<lore>\nTalento Nome\nCLASSES…" — o lore pertence à especialização, não ao talento anterior
  hits.forEach((h, i) => {
    h.cut = h.at;
    if (!/^Talento /.test(h.n)) return;
    const bare = h.n.replace(/^Talento /, '');
    const k = t.lastIndexOf(`\n${bare}\n`, h.at);
    if (k > (i ? hits[i - 1].at : 0)) { h.cut = k; h.lore = joinPara(t.slice(k + bare.length + 2, h.at)); }
  });
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    let raw = t.slice(h.at, i + 1 < hits.length ? hits[i + 1].cut : Math.min(t.length, h.at + 6000));
    // o último grau termina no fim do parágrafo quando vem um título ("Especializações", fim do capítulo)
    const ms = raw.lastIndexOf('MESTRE:');
    if (ms > 0) { const e = raw.slice(ms).search(/\n\s*\n+(?=[A-ZÁ-Ú][^\n.]{2,40}\n)/); if (e > 0) raw = raw.slice(0, ms + e); }
    const body = raw.replace(/\s+/g, ' ');
    const g = (re2) => (body.match(re2) || [])[1]?.trim() || '';
    const classes = (g(/CLASSES?:\s*([^.]+)\./) || '').split(/,| ou /).map((x) => x.trim().toLowerCase()).filter((x) => /guerreiro|ladino|mago/.test(x));
    const req = g(/PRÉ-REQUISITOS?:\s*(.+?)\.(?= [A-ZÁ-Ú])/);
    const flavor = g(/PRÉ-REQUISITOS?:[^.]+\.\s*(.+?)\s*NOVATO:/) || g(/CLASSES?:[^.]+\.\s*(.+?)\s*NOVATO:/);
    const deg = (k, nx) => g(new RegExp(`${k}:\\s*(.+?)\\s*(?:${nx}|$)`));
    out.push({ id: slug(h.n), name: h.n, kind, classes, req, text: flavor, lore: h.lore || '', novato: deg('NOVATO', 'EXPERIENTE:'), experiente: deg('EXPERIENTE', 'MESTRE:'), mestre: deg('MESTRE', '$^'), page: pageOf(`
${h.n}
CLASSE`, a) || a - 1 });
  }
  return out;
}

// ------------------------------------------------------------------ feitiços
const SCHOOLS = { CRIAÇÃO: 'criacao', ENTROPIA: 'entropia', ESPÍRITO: 'espirito', PRIMAL: 'primal', SANGUE: 'sangue' };
function parseSpells() {
  const t = unfoot(span(108, 122));
  const out = [];
  const re = /\n([A-ZÁ-Ú][^\n]{2,45})\n(CRIAÇÃO|ENTROPIA|ESPÍRITO|PRIMAL|SANGUE)\s*\(([A-ZÁ-ÚÇ]+)\)\.\s*CUSTO:\s*([^.]+)\.\s*TEMPO:\s*([^.]+)\.\s*NA:\s*(\d+)\.\s*TESTE:\s*([^.]+)\.(?:\s*PRÉ-REQUISITOS?:\s*([^\n]+?)\.)?\s*\n/g;
  const hits = [];
  let m;
  while ((m = re.exec(t))) hits.push({ m, at: m.index, end: m.index + m[0].length });
  for (let i = 0; i < hits.length; i++) {
    const { m: x, end } = hits[i];
    const body = joinPara(t.slice(end, i + 1 < hits.length ? hits[i + 1].at : end + 2500).split(/\n(?:Façanhas|Tabela|Feitiços de)/)[0]);
    const cost = x[4].trim();
    out.push({ id: slug(x[1]), name: x[1].trim(), school: SCHOOLS[x[2]], type: cap(x[3].toLowerCase()), cost, mp: +(cost.match(/(\d+)/) || [])[1] || 0, time: x[5].trim(), tn: +x[6], test: x[7].trim(), req: (x[8] || '').trim(), text: body, page: pageOf(`\n${x[1].trim()}\n`, 100) || 0 });
  }
  return out;
}

// ------------------------------------------------------------------ façanhas
/** Tabela de façanhas: coluna de custos ("CUSTO EM PF 1+ 1 1 2 …") e entradas "NOME: texto". */
function stuntTable(t, title) {
  const i = t.indexOf(title);
  if (i < 0) return [];
  const before = t.slice(Math.max(0, i - 400), i);
  const costs = ((before.match(/CUSTO EM PF\s*([\d+\s–-]+)$/) || [])[1] || '').trim().split(/\s+/).filter(Boolean);
  const after = t.slice(i + title.length);
  const stop = after.search(/\n\s*\n(?=[A-ZÁ-Ú][a-zá-ú]|\d{1,3}\n)/);
  const body = (stop > 0 ? after.slice(0, stop) : after.slice(0, 6000)).replace(/^\s*FAÇANHA[^\n]*\n/, '');
  const items = [...body.matchAll(/(?:^|\n)\s*(?:(\d\+?)\s*\n+\s*)?([A-ZÁ-ÚÇÃÕÂÊÔ][A-ZÁ-ÚÇÃÕÂÊÔ ,!?'\-]{2,60}):\s*([\s\S]+?)(?=\n\s*(?:\d\+?\s*\n+\s*)?[A-ZÁ-ÚÇÃÕÂÊÔ][A-ZÁ-ÚÇÃÕÂÊÔ ,!?'\-]{2,60}:|$)/g)];
  return items.map((m, k) => ({ n: titleCase(m[2].trim()), cost: m[1] || costs[k] || '', t: m[3].replace(/\s+/g, ' ').trim() }));
}
/** Tabela de magia: "CUSTO" numa linha ("1 a 3", "2", "1+") e "NOME: texto" quebrado em várias linhas. */
function magicStunts(t, title) {
  const i = t.indexOf(title);
  if (i < 0) return [];
  let rest = t.slice(i + title.length);
  const h = rest.indexOf('FAÇANHA DE MAGIA');
  if (h >= 0 && h < 200) rest = rest.slice(h + 16);
  // fim: próxima tabela ou um título seguido de parágrafo longo ("Poder de feitiço\nPara muitos…")
  const stop = rest.search(/\nFaçanhas de Magia|\n\s*\n[A-ZÁ-Ú][a-zá-ú][^\n:]{2,50}\n[^\n]{90,}/);
  const body = (stop > 0 ? rest.slice(0, stop) : rest.slice(0, 6000)).replace(/\n\s*\n/g, '\n');
  const UP = 'A-ZÁ-ÚÇÃÕÂÊÔÍ';
  const COST = '\\d+\\+?(?: a \\d+)?';
  const re = new RegExp(`(?:^|\\n)\\s*(${COST})\\s+([${UP}][${UP} ,!?'\\-]{2,60}):\\s*([\\s\\S]+?)(?=\\n\\s*${COST}\\s+[${UP}][${UP} ,!?'\\-]{2,60}:|$)`, 'g');
  return [...body.matchAll(re)].map((m) => ({ n: titleCase(m[2].trim()), cost: m[1], t: m[3].replace(/-\n-/g, '-').replace(/([a-zà-ú])-\n([a-zà-ú])/g, '$1$2').replace(/\s+/g, ' ').trim() }));
}
function parseStunts() {
  const p53 = unfoot(span(53, 54)), p126 = unfoot(span(125, 127)), mag = unfoot(span(104, 110));
  const ROLE = stuntTable(p126, 'Façanhas de Interpretação');
  const out = { combate: stuntTable(p53, 'Façanhas de Combate'), exploracao: stuntTable(p126, 'Façanhas de Exploração'), interpretacao: ROLE, magia: magicStunts(mag, 'Façanhas de Magia Normais'), magia_avancada: magicStunts(mag, 'Façanhas de Magia Avançadas') };
  for (const [k, n] of [['criacao', 'de Criação'], ['entropia', 'de Entropia'], ['espirito', 'de Espírito'], ['primal', 'Primal']]) {
    const title = `Façanhas de Magia ${n} Avançadas`;
    const a = magicStunts(mag, title);
    out[`magia_${k}`] = a.length ? a : stuntTable(mag, title); // Primal: custos numa coluna antes do título
  }
  return out;
}

// ------------------------------------------------------------------ armas e armaduras
function parseWeapons() {
  const t = unfoot(span(76, 80)).replace(/\n\s*\n/g, '\n');
  const out = [];
  let group = '', ab = '';
  const L = t.split('\n').map((x) => x.trim()).filter(Boolean);
  for (let i = 0; i < L.length; i++) {
    const gm = L[i].match(/^GRUPO (?:DOS|DAS|DA|DO|DE) (.+?) \((DESTREZA|FORÇA|PERCEPÇÃO)\)$/);
    if (gm) { group = titleCase(gm[1]); ab = abilKey(gm[2]); continue; }
    if (!group) continue;
    // linha de arma: nome, dano, força mínima, custo
    if (/^[A-ZÁ-Ú][a-zá-ú]/.test(L[i]) && /^(\d+d\d+(?:\s*[+–-]\s*\d+)?|—|–)$/.test(L[i + 1] || '') && /^(–?\d+|—|–|-)$/.test(L[i + 2] || '')) {
      out.push({ id: slug(L[i]), name: L[i], group, ab, dmg: (L[i + 1] || '').replace(/–/g, '-').replace(/\s/g, ''), str: /\d/.test(L[i + 2]) ? +L[i + 2].replace('–', '-') : null, cost: L[i + 3] || '' });
      i += 3;
    }
  }
  // alcances das armas de ataque à distância
  const rt = unfoot(span(78, 81));
  for (const w of out) {
    const re = new RegExp(`\\n${w.name}\\s*\\n\\s*(\\d+)\\s*m?\\s*\\n\\s*(\\d+)\\s*m?\\s*\\n\\s*(\\d|—|–)?`, 'i');
    const m = re.exec(rt);
    if (m && /alcance/i.test(rt.slice(Math.max(0, m.index - 1500), m.index))) { w.range = [+m[1], +m[2]]; if (m[3] && /\d/.test(m[3])) w.reload = m[3]; }
  }
  return out;
}
function parseArmor() {
  const t = unfoot(span(74, 76));
  const flat = t.replace(/\s+/g, ' ');
  const out = [];
  const costs = ((flat.match(/CUSTO ((?:\+?\d+ P[PO] ?)+)/) || [])[1] || '').trim().match(/\+?\d+ P[PO]/g) || [];
  ['Couro leve', 'Couro pesado', 'Malha leve', 'Malha pesada', 'Placas leves', 'Placas pesadas'].forEach((n, i) => {
    const m = flat.match(new RegExp(`${n} (\\d+) ([–-]?\\d+)`));
    if (m) out.push({ id: slug(n), name: n, shield: false, ar: +m[1], pen: Math.abs(+m[2].replace('–', '-')), def: 0, cost: costs[i] || '' });
  });
  const sm = flat.match(/BÔNUS DE ESCUDO \+(\d) \+(\d) \+(\d)/) || flat.match(/VALOR DE ESCUDO \+(\d) \+(\d) \+(\d)/);
  const sc = (flat.match(/Escudo pesado[^C]*?CUSTO ((?:\d+ P[PO] ?){3})/) || [])[1]?.match(/\d+ P[PO]/g) || ['15 PP', '30 PP', '60 PP'];
  ['Escudo leve', 'Escudo médio', 'Escudo pesado'].forEach((n, i) => out.push({ id: slug(n), name: n, shield: true, ar: 0, pen: 0, def: sm ? +sm[i + 1] : i + 1, cost: sc[i] || '' }));
  return out;
}

// ------------------------------------------------------------------ adversários
const ADV_CAT = /^(Cria das trevas(?: maculada| Única)?|Não-combatente|Velho Deus corrompido|Dragão|Alma perdida|Demônio d[ao] [a-zà-ú]+(?:\/[a-zà-ú]+)?)$/i;
const NUMS8 = /^(?:[–−-]?\d+\s+){7}[–−-]?\d+$/;
const okName = (l) => l && l.length <= 40 && /^[A-ZÁ-Úa-zá-ú]/.test(l) && !/[.:;]$/.test(l) && !/^(AMEAÇA|Capítulo|Adversários|ARMADURA|DANO|ATAQUE|FAÇANHAS)/.test(l) && !/^[A-ZÁ-ÚÇÃÕÂÊÔ ,:]+$/.test(l);
const AB_RE = 'ASTÚCIA|COMUNICAÇÃO|CONSTITUIÇÃO|DESTREZA|FORÇA|MAGIA|PERCEPÇÃO|VONTADE';
const num = (x) => +String(x).replace(/[–—−]/g, '-');
function parseAdversaries() {
  const t = unfoot(span(262, 306)).replace(/ f (?=[a-zá-ú])/g, ' f');
  const out = [];
  const hits = [];
  for (const m of t.matchAll(/HABILIDADES \(FOCOS\)/g)) {
    const L = t.slice(Math.max(0, m.index - 600), m.index).split('\n').map((x) => x.trim()).filter(Boolean);
    let nums = null, kind = '', name = '';
    if (NUMS8.test(L[L.length - 1] || '')) nums = L.pop().split(/\s+/).map(num);
    let last = L[L.length - 1] || '';
    const inl = last.match(/^(.+?) (Cria das trevas(?: maculada| Única)?)$/);
    if (inl) { name = inl[1]; kind = inl[2]; } else {
      if (NUMS8.test(last)) { nums = L.pop().split(/\s+/).map(num); last = L[L.length - 1]; }
      if (ADV_CAT.test(last) && ((okName(L[L.length - 2]) && !/^\d+$/.test(L[L.length - 2])) || NUMS8.test(L[L.length - 2] || ''))) { kind = L.pop(); last = L[L.length - 1]; }
      if (!nums && NUMS8.test(last)) { nums = L.pop().split(/\s+/).map(num); last = L[L.length - 1]; }
      name = last;
    }
    hits.push({ n: cap(name.replace(/\s+/g, ' ')), kind, nums, at: m.index, end: m.index + m[0].length, hdr: Math.max(0, t.lastIndexOf(name, m.index)) });
  }
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    const blk = t.slice(h.end, i + 1 < hits.length ? hits[i + 1].hdr : h.end + 5000);
    const flat = blk.replace(/\s+/g, ' ');
    const abSeg = flat.split(/VELOCIDADE/)[0];
    const abil = {}, focus = [];
    const addF = (k, fs) => { if (fs) for (const f of fs.split(',')) if (f.trim()) focus.push({ ab: k, f: titleCase(f.trim()) }); };
    if (h.nums) {
      ABIL.forEach(([k], j) => { abil[k] = h.nums[j]; });
      for (const am of abSeg.matchAll(new RegExp(`(${AB_RE})(?:\\s*\\(([^)]+)\\))?`, 'g'))) addF(abilKey(am[1]), am[2]);
    } else if (/\d,/.test(abSeg)) {
      for (const am of abSeg.matchAll(new RegExp(`(${AB_RE})(?:\\s*\\(([^)]+)\\))?\\s*([–-]?\\d+)`, 'g'))) { const k = abilKey(am[1]); abil[k] = num(am[3]); addF(k, am[2]); }
    } else {
      for (const am of abSeg.matchAll(new RegExp(`([–-]?\\d+)\\s*(${AB_RE})(?:\\s*\\(([^)]+)\\))?`, 'g'))) { const k = abilKey(am[2]); abil[k] = num(am[1]); addF(k, am[3]); }
    }
    // atributos de combate: rótulos e números podem vir separados ("VELOCIDADE SAÚDE 9 20 … DEFESA 11/13")
    const statSeg = (flat.match(/VELOCIDADE[\s\S]*?(?=CARACTERÍSTICAS ESPECIAIS|AMEAÇA:|$)/) || [''])[0]
      .replace(/(DANO\s+(?:\d*d\d+(?:[+–-]\d+)?(?:\s*\(P\))*\s*)+)[\s\S]*$/, '$1'); // DANO é sempre o último campo
    const st = {}, q = [];
    const LBL = { VELOCIDADE: 'speed', SAÚDE: 'health', DEFESA: 'def', ARMADURA: 'ar' };
    for (const tok of statSeg.split(' ')) {
      if (LBL[tok]) q.push(LBL[tok]);
      else if (/^\d+(?:\/\d+)?$/.test(tok) && q.length) st[q.shift()] = tok;
    }
    // armas: o que sobra entre ARMA e DANO depois de tirar os números de atributos
    const fav = (statSeg.match(/FAÇANHAS FAVORITAS:\s*(.+?\.)/) || [])[1] || '';
    let wseg = statSeg.replace(/FAÇANHAS FAVORITAS:\s*.+?\./, ' ').replace(/(?:VELOCIDADE|SAÚDE|DEFESA|ARMADURA)(?:\s+\d+(?:\/\d+)?)?/g, ' ');
    wseg = wseg.replace(/^.*?\bARMA\b/, '');
    const toks = wseg.split(/\s+/).filter(Boolean);
    const atks = toks.filter((x) => /^[+–-]\d+$/.test(x)).map(num);
    const dmgs = toks.filter((x) => /^\d*d\d+(?:[+–-]\d+)?$/.test(x)).map((x) => x.replace(/–/g, '-'));
    const names = toks.filter((x) => !/^[+–-]\d+$/.test(x) && !/^\d*d\d+(?:[+–-]\d+)?$/.test(x) && !/^(ATAQUE|DANO|\d+)$/.test(x)).join(' ');
    const n = Math.max(atks.length, dmgs.length);
    const wn = splitNames(names, n);
    const special = (flat.match(/CARACTERÍSTICAS ESPECIAIS\s+(.+?)\s+AMEAÇA:/) || [])[1] || '';
    const threat = ((flat.match(/AMEAÇA:\s*([A-ZÁ-Ú ,]+?)(?=\s+[A-ZÁ-Ú][a-zá-ú]|\s*$)/) || [])[1] || '').trim();
    const feats = [...special.matchAll(/([A-ZÁ-ÚÇÃÕÂÊÔ][A-ZÁ-ÚÇÃÕÂÊÔ \-]{2,40}):\s*(.+?)(?=\s[A-ZÁ-ÚÇÃÕÂÊÔ][A-ZÁ-ÚÇÃÕÂÊÔ \-]{2,40}:|$)/g)].map((x) => ({ n: titleCase(x[1].trim()), t: x[2].trim() }));
    if (fav && !feats.some((f) => /^Façanhas Favoritas/.test(f.n))) feats.unshift({ n: 'Façanhas Favoritas', t: fav });
    // descrição: o texto entre o bloco anterior e este título
    const prevEnd = i ? t.indexOf('\n', t.indexOf('AMEAÇA:', hits[i - 1].end) + 1) : Math.max(0, h.at - 3000);
    const lore = joinPara(t.slice(Math.max(prevEnd, h.at - 4000), h.at).replace(/\n\s*[–-]?\d+(?:\s+[–-]?\d+){7}\s*\n/g, '\n'))
      .split('\n\n').filter((p) => p.length > 60 || !/^[A-ZÁ-Ú][^.]{0,40}$/.test(p)).join('\n\n');
    // preferência: a seção "Nome\n<parágrafos>" do capítulo (o PDF põe o texto longe do bloco de estatísticas)
    const esc = h.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
    const lm = new RegExp(`\\n${esc}\\s*\\n(?=[^\\n]{60,})`, 'i').exec(t);
    let own = '';
    if (lm) {
      const rest = t.slice(lm.index + lm[0].length);
      const stop = rest.search(/\n[^\n.]{2,40}\n(?=[^\n]{60,})|\n[^\n.]{2,40}\n\s*\n|\nHABILIDADES \(FOCOS\)/);
      own = joinPara(stop > 0 ? rest.slice(0, stop) : rest.slice(0, 2500));
    }
    const id0 = slug(h.n);
    out.push({
      id: out.some((x) => x.id === id0) ? `${id0}-${i}` : id0, name: h.n, kind: h.kind, abil, focus,
      speed: +(st.speed || 0), health: +(st.health || 0), def: +String(st.def || '10').split('/')[0], defShield: /\//.test(st.def || '') ? +st.def.split('/')[1] : undefined, ar: +(st.ar || 0),
      attacks: wn.map((nm, k) => ({ n: nm.replace(/\s*\(P\)/g, '').trim(), atk: atks[k] || 0, dmg: dmgs[k] || '', pen: /\(P\)/.test(nm) || undefined })),
      feats, threat: threat.toLowerCase(), text: own.length > 80 ? own : lore.replace(/^\d{1,3}\s*\n+/, '').slice(-2500), page: pageOf(`\n${h.n}\n`, 260) || pageOf(h.n, 260),
    });
  }
  // variações sem texto próprio ("Hurlock alfa", "Bandido, Arqueiro") herdam o texto da criatura base
  for (const a of out) if (a.text.length < 80) {
    const w = slug(a.name).split('-')[0];
    const base = out.find((b) => b !== a && b.text.length >= 80 && slug(b.name).split('-')[0] === w);
    a.text = base ? base.text : '';
  }
  return out;
}
/** "Cajado Lança arcana" com 2 ataques → ["Cajado", "Lança arcana"] (cada nome começa com maiúscula). */
function splitNames(s, n) {
  const w = s.trim().split(/\s+/).filter(Boolean);
  if (n <= 1) return [s.trim()].filter(Boolean);
  const parts = [];
  for (const x of w) { if (/^[A-ZÁ-Ú]/.test(x) && parts.length < n) parts.push(x); else if (parts.length) parts[parts.length - 1] += ` ${x}`; else parts.push(x); }
  while (parts.length < n) parts.push(`Ataque ${parts.length + 1}`);
  return parts;
}

// ------------------------------------------------------------------ livros para leitura
const BOOKS = [
  ['dragon-age-rpg-livro-basico.txt', 'Dragon Age RPG — Livro Básico', 'pt'],
  ['cronicas-de-thedas.txt', 'Crônicas de Thedas', 'pt'],
  ['dragon-age-rpg-sobre-o-luar-do-lobisomem.txt', 'Sobre o Luar do Lobisomem', 'pt'],
  ['da-referencias_de_jogo_alta_cópia.txt', 'Referências de Jogo', 'pt'],
  ['da-errata (1)_cópia.txt', 'Errata', 'pt'],
  ['the-world-of-thedas-vol1.txt', 'The World of Thedas — Vol. 1', 'en'],
  ['face-of-thedas.txt', 'Faces of Thedas', 'en'],
];
/** Parágrafos de uma página: linhas quebradas viram texto corrido; títulos curtos e itens com "•" ficam separados. */
function pageParas(p) {
  const L = p.split('\n').map((x) => x.trim());
  const out = [];
  let cur = '';
  const flush = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  const heading = (x, nx) => x.length <= 48 && /^[A-ZÁ-ÚÇ0-9]/.test(x) && !/[.,:;!?)\-–]$/.test(x) && (!nx || /^[A-ZÁ-ÚÇ•"“(]/.test(nx)) && !/^\d+$/.test(x);
  for (let i = 0; i < L.length; i++) {
    const x = L[i];
    if (!x) { flush(); continue; }
    if (/^[•●▪]/.test(x)) { flush(); cur = x; continue; }
    const nx = L.slice(i + 1).find(Boolean) || '';
    if (heading(x, nx) && (!cur || /[.!?:"”)]$/.test(cur))) { flush(); out.push(x); continue; }
    cur = cur ? `${cur} ${x}` : x;
  }
  flush();
  return out.join('\n\n');
}
function books() {
  return BOOKS.filter(([f]) => fs.existsSync(path.join(TXT, f))).map(([f, name, lang]) => {
    const pages = pagesOf(f).map(pageParas);
    return { id: slug(name), name, lang, pages };
  });
}

// ------------------------------------------------------------------ grava
const R = {
  version: 1, src: "Dragon Age RPG (Jambô / Green Ronin) — extraído dos livros do anfitrião",
  focuses: parseFocuses(), backgrounds: parseBackgrounds(), classes: parseClasses(),
  talents: parseTalentLike(57, 74, 'talento'), specializations: [],
  spells: parseSpells(), stunts: parseStunts(), weapons: parseWeapons(), armor: parseArmor(), adversaries: parseAdversaries(),
};
// "Talento Campeão" etc. são especializações; "Nome do Talento" é o exemplo do livro
R.talents = R.talents.filter((t) => !/^Nome do/i.test(t.name)).map((t) => ({ ...t, name: t.name.replace(/^Ref lexos/, 'Reflexos') }));
R.specializations = R.talents.filter((t) => /^Talento /.test(t.name)).map((t) => { const name = t.name.replace(/^Talento /, ''); return { ...t, id: slug(name), name, kind: 'especializacao' }; });
R.talents = R.talents.filter((t) => !/^Talento /.test(t.name)).map((t) => ({ ...t, id: slug(t.name) }));
// poderes de classe sem "Nível N" na frente ficam colados no anterior ("… ARMADURA DO LADINO: …"): separa
for (const c of Object.values(R.classes)) {
  for (const lv of Object.keys(c.levels)) {
    c.levels[lv] = c.levels[lv].flatMap((p) => {
      const parts = p.t.replace(/\s*Cap[íi]tulo (?:Um|Dois|Três)\s*/g, ' ').split(/(?<=[.!?)])\s+(?=[A-ZÁ-ÚÇÃÕÂÊÔ][A-ZÁ-ÚÇÃÕÂÊÔ -]{3,}:\s)/);
      return parts.map((x, i) => {
        if (!i) return { n: p.n, t: x.trim() };
        const k = x.indexOf(':');
        return { n: titleCase(x.slice(0, k).trim()), t: x.slice(k + 1).trim() };
      });
    });
  }
}
const BK = books();
fs.writeFileSync(path.join(DIR, 'core.json'), JSON.stringify(R));
fs.writeFileSync(path.join(DIR, 'books.json'), JSON.stringify(BK));
const cnt = Object.fromEntries(Object.entries(R).filter(([, v]) => typeof v === 'object').map(([k, v]) => [k, Array.isArray(v) ? v.length : Object.keys(v).length]));
console.log('core.json', cnt, '| stunts', Object.fromEntries(Object.entries(R.stunts).map(([k, v]) => [k, v.length])), '| livros', BK.map((b) => `${b.name}: ${b.pages.length} p.`).join(', '));
if (REPORT) {
  const show = (k, f) => console.log(`\n=== ${k}\n` + f);
  show('focos', Object.entries(R.focuses).map(([k, v]) => `${k}: ${v.map((x) => x.n).join(', ')}`).join('\n'));
  show('históricos', R.backgrounds.map((b) => `${b.name} [${b.race}] ${JSON.stringify(b.abil)} focos:${b.focus.map((f) => f.ab + ':' + f.f).join('|')} classes:${b.classes} lang:${b.langs.slice(0, 40)} lore:${b.text.length} regras:${b.rules.length} tab:${Array.isArray(b.table) ? b.table.join(' / ') : 'E:' + b.table.elfo.join(' / ') + ' H:' + b.table.humano.join(' / ')}`).join('\n'));
  show('classes', Object.values(R.classes).map((c) => `${c.name} prim:${c.prim} sec:${c.sec} saúde:${c.health} grupos:${c.groups.slice(0, 80)} níveis:${Object.keys(c.levels).join(',')}`).join('\n'));
  show('talentos', R.talents.map((t) => `${t.name} [${t.classes}] req:${t.req} N:${t.novato.length} E:${t.experiente.length} M:${t.mestre.length}`).join('\n'));
  show('especializações', R.specializations.map((t) => `${t.name} [${t.classes}] req:${t.req} N:${t.novato.length}`).join('\n'));
  show('feitiços', R.spells.map((s) => `${s.name} ${s.school}/${s.type} ${s.mp}PM NA${s.tn} ${s.test} req:${s.req} (${s.text.length})`).join('\n'));
  show('façanhas', Object.entries(R.stunts).map(([k, v]) => `${k}: ${v.map((x) => `${x.n}(${x.cost})`).join(', ')}`).join('\n'));
  show('armas', R.weapons.map((w) => `${w.name} [${w.group}/${w.ab}] ${w.dmg} F${w.str} ${w.cost}${w.range ? ` alc ${w.range}` : ''}`).join('\n'));
  show('armaduras', R.armor.map((a) => `${a.name} VA${a.ar} pen${a.pen} def${a.def} ${a.cost}`).join('\n'));
  show('adversários', R.adversaries.map((a) => `${a.name} ${JSON.stringify(a.abil)} V${a.speed} S${a.health} D${a.def} A${a.ar} ${a.attacks.map((x) => `${x.n} +${x.atk} ${x.dmg}`).join('; ')} | ${a.threat} | feats ${a.feats.length}`).join('\n'));
}

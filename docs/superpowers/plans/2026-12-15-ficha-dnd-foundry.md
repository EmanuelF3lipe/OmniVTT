# Ficha de D&D no estilo Foundry — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o visual da ficha de personagem e da ficha de monstro do D&D pelo arranjo aprovado (cabeçalho vermelho, bandeirolas, coluna escura, abas na borda), com modo escuro/claro e Favoritos, sem perder nenhuma ação.

**Architecture:** O HTML da ficha em `web/js/dnd-sheet.js` é reescrito no lugar, reaproveitando `derive` e todos os `data-act` existentes. A raiz passa de `.dsheet` para `.dsx` (classe nova), então nenhuma das regras antigas de `.dsheet` em `style.css`/`dnd-grimorio.css` se aplica; todo o visual novo fica em `web/dnd-sheet.css`. A lógica pura nova (modo, XP, linha de classe, favoritos, ícone de item) vai para `web/js/dnd-sheet-parts.js`, testada com `node --test`.

**Tech Stack:** JavaScript puro (módulos ES, sem bundler), CSS, `node:test`. Servidor Rust inalterado.

**Spec:** `docs/superpowers/specs/2026-12-15-ficha-dnd-foundry-design.md`. Modelo visual de referência (local, fora do git): `.superpowers/brainstorm/1282-1797336227/content/foundry-v4.html` — abra no navegador e copie medidas/cores/ornamentos dele.

## Global Constraints

- Interface toda em português do Brasil.
- Nada copiado do módulo Tidy 5e nem do Foundry (imagens, ícones, CSS). Ornamentos (cantoneiras, escudo, medalhão, bandeirolas, ruído) em SVG/CSS próprios, como no modelo.
- Fontes: `"Bahnschrift SemiCondensed","Bahnschrift","Arial Narrow",sans-serif` para rótulos/números; `"Palatino Linotype","Book Antiqua",Georgia,serif` para textos longos.
- Modo: `localStorage['lvtt.dnd.sheetMode']` = `dark` | `light`, padrão `dark`.
- Escuro: números `#ffd66b`, nomes `#ead7a6`, títulos/bolinhas/losangos `#e6bf5c`, papel `#25211c`/`#1d1a17`, linhas `#6e5a36`/`#40362a`. Claro: papel `#ece6da`/`#f4efe4`, tinta `#2a2420`, linhas `#b7a789`/`#d4c8b2`. Iguais nos dois: cabeçalho vermelho (`#a8282e`→`#4a0d11`), coluna escura (`#2f2c29`→`#211f1d`), barra de PV verde (`#3e9a54`), DV vermelha (`#7b1a20`), etiqueta de resistência verde (`#2e7a3c`).
- Coluna esquerda com 232 px; abas: Detalhes, Combate, Magias, Inventário, Características, Biografia, Ajustes; Detalhes abre por padrão.
- Favoritos: no máximo 8, em `data.fav` (lista de chaves).
- Todo `data-act`, `data-path`, `data-list`, `data-hpq`, `data-respool`, `data-spq`, `data-mon`, `data-monjson` atual continua existindo com o mesmo significado. O modo de edição (`w.edit`, `ovIn`) funciona em todos os números.
- Testes no navegador só com `--data data-teste` (preview `omni-dev`, porta 7790). Não matar nem sobrescrever o `OmniVTT.exe` em execução.
- Cada tarefa termina com commit e push em `main` (`rtk git add … && rtk git commit … && rtk git push origin main`), mensagem terminando em `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

### Verificação padrão no navegador (usada pelas tarefas 2–8)

Com o preview `omni-dev` aberto como Mestre, rodar no console (via `javascript_tool`):

```js
const { S } = await import('/js/net.js'); const m = await import('/js/dnd-sheet.js?' + Date.now());
const bad = [];
for (const a of Object.values(S.world.actors).filter((a) => a.kind === 'dchar' || a.kind === 'dmon'))
  for (const tab of a.kind === 'dmon' ? ['bloco'] : ['det', 'acoes', 'magias', 'inv', 'tracos', 'bio', 'cfg'])
    for (const edit of [false, true]) {
      try { const h = m.dndSheetHTML(a, { tab, edit, el: document.createElement('div') });
        if (/undefined|NaN/.test(h.replace(/(data-[\w-]+|title|placeholder)="[^"]*"/g, ''))) bad.push(`${a.name} ${tab} ${edit}`); }
      catch (e) { bad.push(`${a.name} ${tab} ${edit}: ${e.message}`); }
    }
bad;
```

Esperado: `[]`. Depois, abrir uma ficha de verdade (paladino `T-2024-paladin-5` ou outra com magias), tirar screenshot nos modos escuro e claro e comparar com o modelo. Recarregar a página antes (módulos em cache).

## Review Focus

1. Ficha em branco (`data.manual`, sem classe, sem espécie) no modo de edição: cabeçalho mostra "sem classe", XP sem `NaN`, coluna sem buracos. → teste `classLine` (tarefa 1) + verificação padrão (tarefa 2).
2. PV ≤ 0: pontos dos testes contra a morte acesos e clicáveis (`death`, `deathreset`); com PV > 0, apagados e sem ação. → passo dedicado na tarefa 2.
3. Multiclasse longa ou nome longo: linha da classe e nome cortam com reticências, sem empurrar o medalhão; nomes longos de item/magia cortam na tabela sem rolagem horizontal. → passo dedicado na tarefa 9.
4. Favorito apontando para algo apagado (ataque, item, magia removidos): some da lista sem erro. → teste `resolveFavs` (tarefa 1).
5. Jogador sem controle da ficha (`canControl` falso) vendo a ficha: botões continuam desabilitados como hoje e a estrela de favorito não aparece. → passo dedicado na tarefa 8.

---

### Task 1: Funções puras da ficha (`dnd-sheet-parts.js`)

**Files:**
- Create: `web/js/dnd-sheet-parts.js`
- Test: `tests/web/dnd-sheet-parts.test.mjs`

**Interfaces:**
- Produces (todas exportadas; o módulo não importa nada do navegador além do `store` passado):
  - `getSheetMode(store = globalThis.localStorage): 'dark'|'light'`
  - `setSheetMode(mode: 'dark'|'light', store = globalThis.localStorage): void`
  - `xpProgress(xp: number, lvl: number, table: number[]): { pct: number, next: number|null }` — `table` é `R.XP_LEVELS` (`table[lvl]` = XP do próximo nível, `table[lvl-1]` = do atual); `pct` entre 0 e 100; nível 20 → `{pct: 100, next: null}`.
  - `classLine(classes: {cls:string, lvl:number, subName?:string}[], ptName: (id:string)=>string): string`
  - `toggleFav(list: string[], key: string, max = 8): { list: string[], full: boolean }`
  - `resolveFavs(keys: string[], pools: { atk: Map, act: Map, res: Map, sp: Map, it: Map }): { key: string, kind: string, ref: any }[]` — chave `"<kind>:<id>"`; kinds `atk` (id do ataque em `D.attacks`), `act` (id de `classActions`), `res` (id de `D.res`), `sp` (`String(e.id)` da linha de `spellRows`), `it` (`it.id || it.name`).
  - `suggestFavs(attacks: {id:string, kind?:string, save?:object}[], res: {id:string, max:number}[]): string[]`
  - `itemIconKey(it: object): 'armor'|'sword'|'bow'|'potion'|'tool'|'ring'|'bag'`

- [ ] **Step 1: Escrever os testes**

```js
// Testes de web/js/dnd-sheet-parts.js. Rodar: node --test "tests/web/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSheetMode, setSheetMode, xpProgress, classLine, toggleFav, resolveFavs, suggestFavs, itemIconKey } from '../../web/js/dnd-sheet-parts.js';

const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
const XP = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
const PT = { fighter: 'Guerreiro', wizard: 'Mago' };

test('modo da ficha: escuro por padrão, guarda a escolha, ignora lixo', () => {
  const s = mem();
  assert.equal(getSheetMode(s), 'dark');
  setSheetMode('light', s); assert.equal(getSheetMode(s), 'light');
  s.setItem('lvtt.dnd.sheetMode', 'roxo'); assert.equal(getSheetMode(s), 'dark');
});
test('xpProgress: meio do nível, nível 20 e XP vazio', () => {
  assert.deepEqual(xpProgress(28500, 7, XP), { pct: 50, next: 34000 });
  assert.deepEqual(xpProgress(400000, 20, XP), { pct: 100, next: null });
  assert.deepEqual(xpProgress(NaN, 1, XP), { pct: 0, next: 300 });
});
test('classLine: uma classe com subclasse, multiclasse, nenhuma', () => {
  assert.equal(classLine([{ cls: 'fighter', lvl: 7, subName: 'Cavaleiro Arcano' }], (c) => PT[c] || c), 'Guerreiro 7 · Cavaleiro Arcano');
  assert.equal(classLine([{ cls: 'fighter', lvl: 5, subName: 'Campeão' }, { cls: 'wizard', lvl: 2 }], (c) => PT[c] || c), 'Guerreiro 5 / Mago 2');
  assert.equal(classLine([{ cls: '', lvl: 1 }], (c) => PT[c] || c), 'sem classe');
  assert.equal(classLine(undefined, (c) => c), 'sem classe');
});
test('toggleFav: põe, tira, recusa o 9º', () => {
  assert.deepEqual(toggleFav([], 'atk:a'), { list: ['atk:a'], full: false });
  assert.deepEqual(toggleFav(['atk:a', 'res:r'], 'atk:a'), { list: ['res:r'], full: false });
  const eight = Array.from({ length: 8 }, (_, i) => `res:${i}`);
  assert.deepEqual(toggleFav(eight, 'atk:x'), { list: eight, full: true });
});
test('resolveFavs: mantém a ordem e descarta o que sumiu', () => {
  const pools = { atk: new Map([['axe', { id: 'axe' }]]), act: new Map(), res: new Map([['f_surge', { id: 'f_surge' }]]), sp: new Map(), it: new Map() };
  assert.deepEqual(resolveFavs(['res:f_surge', 'atk:gone', 'atk:axe', 'lixo'], pools).map((f) => f.key), ['res:f_surge', 'atk:axe']);
});
test('suggestFavs: primeiro ataque de arma e recursos com poucos usos', () => {
  const atks = [{ id: 'breath', save: { dc: 13 } }, { id: 'axe', kind: 'melee' }, { id: 'jav', kind: 'ranged' }];
  assert.deepEqual(suggestFavs(atks, [{ id: 'f_wind', max: 3 }, { id: 'lay', max: 30 }]), ['atk:axe', 'res:f_wind']);
});
test('itemIconKey por tipo', () => {
  assert.equal(itemIconKey({ type: 'armor' }), 'armor');
  assert.equal(itemIconKey({ type: 'weapon', base: 'longbow', range: true }), 'bow');
  assert.equal(itemIconKey({ type: 'weapon', base: 'longsword' }), 'sword');
  assert.equal(itemIconKey({ heal: '2d4+2' }), 'potion');
  assert.equal(itemIconKey({ type: 'tool' }), 'tool');
  assert.equal(itemIconKey({ magic: true }), 'ring');
  assert.equal(itemIconKey({}), 'bag');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test "tests/web/*.test.mjs"` (na raiz do repositório)
Expected: FAIL — `Cannot find module .../dnd-sheet-parts.js`.

- [ ] **Step 3: Implementar `web/js/dnd-sheet-parts.js`**

Regras que os testes não fixam sozinhos: `xpProgress` arredonda `pct` com `Math.round`; arma é "à distância" (`bow`) se `it.range` for verdadeiro ou `it.base` contiver `bow`, `crossbow`, `sling`, `dart` ou `javelin`… — use: `/bow|crossbow|sling|dart|blowgun|net/.test(it.base || '') || !!it.range`. `suggestFavs` pega o primeiro ataque sem `save`, depois os recursos com `max <= 20`, total até 8.

- [ ] **Step 4: Rodar e ver passar**

Run: `node --test "tests/web/*.test.mjs"`
Expected: PASS (os 4 arquivos antigos + o novo).

- [ ] **Step 5: Commit e push**

```bash
rtk git add web/js/dnd-sheet-parts.js tests/web/dnd-sheet-parts.test.mjs
rtk git commit -m "D&D: funções puras da ficha nova (modo, XP, classe, favoritos)"
rtk git push origin main
```

---

### Task 2: Moldura da ficha nova (cabeçalho, bandeirolas, coluna, abas, modo)

**Files:**
- Create: `web/dnd-sheet.css`
- Modify: `web/index.html` (link do CSS logo depois de `dnd-grimorio.css`)
- Modify: `web/js/dnd-sheet.js` — `TABS`, `dndSheetHTML`, `headHTML`, `statsHTML` (vira as bandeirolas), nova `colHTML` (coluna esquerda), `keepScroll`, `dndAct` (`smode`)
- Modify: `web/style.css` linha 794 (`.win.sheet.dnd`): largura `min(1060px, calc(100vw - 24px))`, altura `min(900px, calc(100vh - 56px))`

**Interfaces:**
- Consumes: `getSheetMode`, `setSheetMode`, `xpProgress`, `classLine` (Task 1).
- Produces:
  - Raiz: `<div class="dsx dch ${mode} ${editing}">` com `mode` = `dark`|`light`. Filhos: `header.dsx-head`, `div.dsx-abil`, `div.dsx-body` > `aside.dsx-col` + `section.dsx-pane`, `nav.dsx-tabs`.
  - `TABS = [['det','Detalhes','d20'], ['acoes','Combate','sword'], ['magias','Magias','sparkle'], ['inv','Inventário','bag'], ['tracos','Características','scroll'], ['bio','Biografia','quill'], ['cfg','Ajustes','gear']]`; aba desconhecida → `'det'`.
  - Classes CSS reutilizáveis pelas tarefas 3–8 (definidas aqui no `dnd-sheet.css`, cópia das do modelo): `.dsx-card` (cartão com moldura dupla + cantoneiras, `h4` centralizado), `.dsx-tbl` com `.th` e `.tr` (tabela com cabeçalho escuro e linhas alternadas; colunas via `style="grid-template-columns:…"`), `.dsx-nm` (ícone `.ic` + `b` + `small`), `.dsx-btn` (vermelho) e `.dsx-btn.g` (escuro), `.dsx-chip`, `.dsx-pips`, `.dsx-tags`, `.dsx-ptitle`, `.dsx-fld`, `.dsx-strip`/`.dsx-stat`. Variáveis no `.dsx` e redefinidas em `.dsx.dark`.
  - `dndAct` caso `'smode'`: alterna o modo (`setSheetMode`) e redesenha **todas** as fichas abertas de D&D (`document.querySelectorAll('.win.sheet .dsx')` → `refreshSheet(win.dataset.actor)`).
  - Até as tarefas 3–7, o conteúdo das abas antigas é renderizado dentro de `.dsx-pane` como está; `det` mostra o `sideHTML` antigo provisoriamente.

- [ ] **Step 1: Ligar o CSS e a raiz**

`index.html`: `<link rel="stylesheet" href="dnd-sheet.css">` depois do `dnd-grimorio.css`. `dndSheetHTML` devolve a raiz `.dsx` acima (sem `.dsheet`).

- [ ] **Step 2: Cabeçalho (`headHTML`)**

Conteúdo, da esquerda para a direita, como no modelo: chavinha de modo (`<button data-act="smode" class="dsx-tog" title="Modo escuro/claro">`); nome (`input.dname data-path="name"`, caixa alta, `text-overflow: ellipsis`); linha `classLine(d.classes, clsPT)` (no modo de edição, `idEdit(a)` no lugar dela); barra de ferramentas no canto superior direito com `edit` e (se não `d.manual`) `builder`, ícones com `title`; botões `short`, `long`, `insp` (quadradinhos 28 px); barra de XP (`xpProgress`); medalhão SVG com `D.lvl`. Marca-d'água: `background-image` do `a.img` com `opacity:.16` e `mix-blend-mode: luminosity` num `::before` (passar a URL por `style="--por:url('…')"`).

- [ ] **Step 3: Bandeirolas (`statsHTML`)**

Seis `.dsx-ab` sobrepostas à borda do cabeçalho: sigla (`R.ABS[k]`), `button.abm data-act="check" data-ab` com `sg(D.m[k])`, plaquinha com `input.abs data-path="data.abil.<k>"`. A salvaguarda sai da bandeirola (vai para Detalhes, Task 3).

- [ ] **Step 4: Coluna esquerda (`colHTML(a, D, ed)`)**

Retrato `.dsh-por data-act="img"` (moldura dupla + círculo; sem imagem, iniciais grandes); escudo SVG com `D.ac` (no modo de edição, `ovIn(a,'ac',…)` dentro dele); à esquerda do escudo 3 pontos de sucesso, à direita 3 de falha (`d.death.s/f`), clicáveis (`data-act="death"`) só com PV ≤ 0, mais um `↺` (`deathreset`) nesse caso; losangos `button data-act="init"` (`sg(D.init)`), deslocamento (`D.speed` ft; em metros só se a ficha já mostra metros — manter ft), proficiência (`sg(D.pb)`), com `ovIn` no modo de edição; barra de PV com `input data-path="data.hp.cur"`, máximo (ou `ovIn(a,'hpMax',…)`), temp, e a linha `hpctl` atual (`hpdmg`, `data-hpq`, `hpheal`, `data.hp.temp`) logo abaixo; concentração (`concend`) como chip sobre a barra quando `d.conc`; barra de Dados de Vida com o texto de `hdl` atual. Embaixo da coluna, um `<div class="dsx-fav"></div>` vazio (Task 8).

- [ ] **Step 5: Abas na borda direita**

`nav.dsx-tabs` em coluna, colada na borda direita da ficha (dentro da janela), cada uma `button data-act="tab" data-tab` só com ícone e o nome num `em` que aparece no hover; ativa com filete vermelho à esquerda. `keepScroll`: guardar a rolagem de `.dsx-col` (no lugar de `.dsh-side`) e zerar a de `.dsx-pane` ao trocar de aba.

- [ ] **Step 6: Morte com PV ≤ 0 (Review Focus 2)**

No preview, numa ficha de teste: digitar 0 em PV → os 6 pontos ficam acesos/clicáveis; clicar em um ponto rola o teste no chat (mesmo cartão de hoje); `↺` zera. Voltar o PV → pontos apagados, clique não faz nada.

- [ ] **Step 7: Verificação padrão + screenshots**

Rodar a verificação padrão (Expected `[]`), screenshot da ficha nos dois modos (chavinha alterna e outra ficha aberta acompanha), e uma ficha em branco (`+ Personagem` → ficha em branco) no modo de edição.

- [ ] **Step 8: Commit e push**

```bash
rtk git add web/dnd-sheet.css web/index.html web/style.css web/js/dnd-sheet.js
rtk git commit -m "D&D: moldura da ficha nova (cabeçalho, atributos, coluna, abas, modo escuro)"
rtk git push origin main
```

---

### Task 3: Aba Detalhes

**Files:**
- Modify: `web/js/dnd-sheet.js` — nova `detailsTab(a, D, w)`; `sideHTML` removida (o conteúdo dela muda para cá).
- Modify: `web/dnd-sheet.css`

**Interfaces:**
- Consumes: classes `.dsx-card`, `.dsx-tags`, `.dsx-chip` (Task 2).
- Produces: `detailsTab(a, D, w): string`, chamada por `dndSheetHTML` quando `w.tab === 'det'`.

- [ ] **Step 1: Coluna da esquerda da aba**

Cartão **Perícias**: uma linha por perícia (ordem alfabética em pt, como hoje): `button.pm data-act="skprof" data-sk` (○ ● ◆ → bolinha vazia/cheia/especialização desenhada), sigla do atributo, `button data-act="skill" data-sk` com o nome, bônus (ou `ovIn(a,'skill.'+k,…)`), passivo (`10 + bônus`) esmaecido. Cartão **Ferramentas**: `d.profs.tools`, uma linha cada com o atributo não identificado (só o nome) — sem rolagem, como hoje.

- [ ] **Step 2: Coluna da direita da aba**

Cartão **Estado** (primeiro): condições do token (`cond`, `condadd`), exaustão (`exh` 0–6, com `exhTxt` no `title`) e aviso "coloque no mapa" sem token — mesma lógica de hoje. Cartão **Salvaguardas** em duas colunas: `button data-act="saveprof"` (bolinha) só no modo de edição, `button data-act="save" data-ab` com sigla e bônus (no modo de edição, `ovIn(a,'save.'+k,…)`). Três cartões de origem com ícone e fundo em degradê: espécie (`d.species.name`, `d.sub.name`, tamanho), classe (`classLine` + dado de vida), antecedente. Seções em etiquetas com título sublinhado: Sentidos (Percepção, Intuição, Investigação passivas e visão no escuro; edição: `ovIn(a,'pp',…)` e `data.senses.dv`), Defesas (resistências verdes, imunidades, vulnerabilidades), Armaduras, Armas, Idiomas (edição: os `data-list` de hoje).

- [ ] **Step 3: Aviso de condição na coluna**

Em `colHTML`: com condição ativa no token, uma linha pequena sob o escudo com os ícones das condições (só leitura; o `title` lista os nomes).

- [ ] **Step 4: Verificação padrão + screenshot da aba nos dois modos e em edição**

Expected `[]`. Conferir no preview: clique em perícia/salvaguarda rola no chat; `skprof` alterna; condição aplica/tira.

- [ ] **Step 5: Commit e push**

```bash
rtk git add web/js/dnd-sheet.js web/dnd-sheet.css
rtk git commit -m "D&D: aba Detalhes da ficha nova"
rtk git push origin main
```

---

### Task 4: Aba Combate

**Files:**
- Modify: `web/js/dnd-sheet.js` — `combatTab`
- Modify: `web/dnd-sheet.css`

**Interfaces:**
- Consumes: `.dsx-tbl`, `.dsx-nm`, `.dsx-btn`, `.dsx-pips` (Task 2).
- Produces: cada linha de tabela que pode virar favorito recebe `data-fk="<chave>"` (`atk:<id>`, `act:<id>`, `res:<id>`, `sp:<e.id>`), usado pela Task 8.

- [ ] **Step 1: Tabela Ataques**

Colunas `1fr 80px 64px 140px 24px`: ícone (`kindIc`) + nome + etiqueta da maestria (`.dsx-chip`, `title` = `R.MASTERY`) + linha pequena (propriedades, "sem proficiência" em vermelho); Alcance; `button.dsx-btn data-act="atk" data-id` (acerto ou "CD n ATR"); `button.dsx-btn.g data-act="dmg" data-id` com `dmgHTML`, e o versátil como segundo botão na mesma célula; `x` (`atkdel`) para personalizados. Cabeçalho da tabela traz o texto do Ataque Extra à direita. Edição dos personalizados (`atkEd`) e o `details.dadd` "+ Ataque personalizado" continuam embaixo da tabela.

- [ ] **Step 2: Magias de combate**

Mesma tabela (título "Magias de combate"), linhas de `spellRows` como hoje, botões `cast data-i`.

- [ ] **Step 3: Tabelas por tempo de ação**

`classActions` agrupadas em **Ação**, **Ação bônus**, **Reação**, **Sem ação** (só as que têm itens): colunas `1fr 110px 80px`: nome + `sub`; usos em losangos (`x.res`: `max-used` acesos de `max`) ou `—`; `button.dsx-btn.g data-act="cact" data-id` "Usar" (desabilitado nas mesmas condições de hoje).

- [ ] **Step 4: Recursos e Ações padrão**

Tabela **Recursos**: nome + "descanso curto/longo"; à direita os losangos clicáveis (`respip`), ou o campo `data-respool`, ou `useres` para máximos > 20 — mesma regra de hoje; `resdel` para personalizados; `details.dadd` "+ Recurso personalizado". **Ações padrão**: fila de `.dsx-chip` clicáveis (`std`), com o texto no `title`.

- [ ] **Step 5: Verificação padrão + cliques**

Expected `[]`. No preview: atacar (com alvo mirado) e dano vão ao chat como hoje; Retomar o Fôlego/Surto de Ação gastam e mostram os losangos apagados; ação padrão Esquivar marca o token.

- [ ] **Step 6: Commit e push**

```bash
rtk git add web/js/dnd-sheet.js web/dnd-sheet.css
rtk git commit -m "D&D: aba Combate da ficha nova"
rtk git push origin main
```

---

### Task 5: Aba Magias

**Files:**
- Modify: `web/js/dnd-sheet.js` — `spellsTab`, `spRow`, `spFilter` (seletores)
- Modify: `web/dnd-sheet.css`

**Interfaces:**
- Consumes: `.dsx-strip`, `.dsx-stat`, `.dsx-tbl`, `.dsx-pips` (Task 2).
- Produces: linhas `.spr` com `data-name` e `data-fk="sp:<e.id>"`; grupos `.splv` (o `spFilter` continua usando esses dois nomes).

- [ ] **Step 1: Faixas do topo**

Por conjuração (`D.casting`): `.dsx-strip` com Atributo, CD, Ataque mágico, Truques n/m e Preparadas/Conhecidas n/m (vermelho quando passa). Edição: o `edBox` atual no novo visual de campos. Faixa de espaços: um bloco por círculo com losangos clicáveis (`slot data-lv data-i`) e o de Pacto (`pact`). Ferramentas: busca (`data-spq`), `sponly`, `spadd`.

- [ ] **Step 2: Tabelas por círculo**

Uma `.dsx-tbl` por círculo (título "Truques"/"Nº círculo" + espaços restantes à direita). Colunas `20px 1fr 92px 92px 110px 88px 24px`: preparar (`sprep`/ícones de sempre preparada/truque como hoje); nome com ícone da escola (`SCHOOL_ICON`) + linha pequena (`spellSummary`: acerto/dano); Tempo; Alcance; Componentes + chips Conc./Ritual/fonte/grátis/nível; `button.dsx-btn data-act="cast" data-i` "Conjurar"; `x` (`spdel`). Clique no nome (`spopen`) abre a descrição dentro da linha (o `spdesc` atual, com texto em Palatino).

- [ ] **Step 3: Verificação padrão + cliques**

Expected `[]`. No preview (personagem conjurador): conjurar gasta espaço e aparece no chat; filtro esconde linhas e grupos vazios; preparar alterna.

- [ ] **Step 4: Commit e push**

```bash
rtk git add web/js/dnd-sheet.js web/dnd-sheet.css
rtk git commit -m "D&D: aba Magias da ficha nova"
rtk git push origin main
```

---

### Task 6: Aba Inventário

**Files:**
- Modify: `web/js/dnd-sheet.js` — `invTab`, `itemRow`
- Modify: `web/dnd-sheet.css`

**Interfaces:**
- Consumes: `itemIconKey` (Task 1); `.dsx-tbl` (Task 2).
- Produces: linhas com `data-fk="it:<it.id || it.name>"`.

- [ ] **Step 1: Topo**

Moedas em medalhões (`input data-path="data.money.<c>"`, cores PL/PO/PE/PP/PC do modelo); barra de Carga (`D.carry`, pesado > 66%); sintonia `n/3` (vermelho > 3); botões `itemadd` por tipo.

- [ ] **Step 2: Tabelas por categoria**

Mesmos grupos de hoje (`itemGroup`). Colunas `1fr 64px 92px 84px 70px 24px`: ícone (`I[itemIconKey(it)]`) + nome + `itemSub`/nota (`iteminfo`; no modo de edição os 3 campos de hoje); Peso total; Qtd com `−`/campo/`+` (`qty`, `data.items.<i>.qty`); Estado: quadrado verde `itemeq` (equipado) quando equipável, quadrado roxo `itematt` quando pede sintonia, cargas (`data.items.<i>.charges`); `Usar` (`itemuse`) para consumíveis; `x` (`itemdel`).

- [ ] **Step 3: Verificação padrão + cliques**

Expected `[]`. No preview: equipar a armadura muda a CA no escudo; Usar poção cura.

- [ ] **Step 4: Commit e push**

```bash
rtk git add web/js/dnd-sheet.js web/dnd-sheet.css
rtk git commit -m "D&D: aba Inventário da ficha nova"
rtk git push origin main
```

---

### Task 7: Abas Características, Biografia e Ajustes

**Files:**
- Modify: `web/js/dnd-sheet.js` — `featsTab`, `bioTab`, `cfgTab`
- Modify: `web/dnd-sheet.css`

**Interfaces:**
- Consumes: `.dsx-tbl`, `.dsx-fld`, `.dsx-ptitle` (Task 2).

- [ ] **Step 1: Características**

Uma `.dsx-tbl` por origem, na ordem: cada classe ("Guerreiro 7"), subclasse (linhas marcadas com `isSub` vão para uma tabela própria com o nome da subclasse), espécie, antecedente, Talentos (botão `featadd` no cabeçalho; `featdel` por linha), Personalizadas (`custadd`, campos `data.custom.<i>.n/t`, `custdel`). Colunas `1fr 70px 24px`: nome + etiquetas (`Nv n`, categoria, `+1 ATR`); coluna da direita com a etiqueta do nível; clique (`ftoggle data-k`) abre o texto (`fmtText`) dentro da linha, em Palatino.

- [ ] **Step 2: Biografia e Ajustes**

Os mesmos campos e `data-path`/`data-list` de hoje dentro de `.dsx-fld` (caixas escuras no modo escuro, texto dourado); Biografia em grade de 4 (nome, tendência, idade, altura/peso), aparência, grade 2×2 (traços, ideais, vínculos, defeitos), história, anotações. Ajustes: as quatro seções de hoje como `.dsx-card`.

- [ ] **Step 3: Verificação padrão**

Expected `[]`. Editar um campo da Biografia grava (recarregar a ficha mostra o valor).

- [ ] **Step 4: Commit e push**

```bash
rtk git add web/js/dnd-sheet.js web/dnd-sheet.css
rtk git commit -m "D&D: abas Características, Biografia e Ajustes da ficha nova"
rtk git push origin main
```

---

### Task 8: Favoritos

**Files:**
- Modify: `web/js/dnd-sheet.js` — `favHTML(a, D)` (preenche `.dsx-fav`), estrela nas linhas com `data-fk`, caso `'fav'` em `dndAct`
- Modify: `web/dnd-sheet.css`

**Interfaces:**
- Consumes: `toggleFav`, `resolveFavs`, `suggestFavs` (Task 1); `data-fk` nas linhas (Tasks 4–6).
- Produces: `data.fav: string[]` no ator.

- [ ] **Step 1: Estrela nas linhas**

Para `canControl(a)`, cada `.tr[data-fk]` ganha `button.fav data-act="fav" data-k` (estrela; cheia se a chave está em `d.fav`), visível no hover e sempre visível quando cheia. `dndAct` caso `'fav'`: `toggleFav(d.fav || [], ds.k)`; `full` → `toast('Até 8 favoritos', 'err')`; senão `setA(a, 'data.fav', list)`.

- [ ] **Step 2: Lista na coluna**

`favHTML`: monta `pools` com `D.attacks` (id), `classActions(a, D)` (id), `D.res` (id), `spellRows(a, D)` (`String(r.e.id)`), `d.items` (`it.id || it.name`, guardando o índice); `resolveFavs(d.fav || [], pools)`; vazio → `suggestFavs(D.attacks, D.res)` resolvidas e mostradas esmaecidas (`.sug`). Cada linha: ícone, nome, linha pequena e número principal (ataque: `sg(bonus)` e dano; ação/recurso: `max-used / max`; magia: círculo; item: quantidade) dentro de um `button` com o mesmo `data-act` e dados da origem (`atk data-id`, `cact data-id`, `useres data-id`, `cast data-i`, `itemuse data-i` — item não consumível abre `iteminfo`). Título "★ Favoritos".

- [ ] **Step 3: Jogador sem controle (Review Focus 5)**

No preview, trocar o `lvtt.id` para um jogador que não é dono da ficha (ver "Testes no navegador" no `CLAUDE.md`), abrir a ficha de outro: sem estrelas; botões continuam como hoje para quem não controla. Restaurar o `lvtt.id` do Mestre.

- [ ] **Step 4: Verificação padrão + cliques**

Expected `[]`. No preview: fixar ataque, recurso, magia e item; clicar cada favorito faz o mesmo que na aba; apagar o item fixado → some dos favoritos sem erro.

- [ ] **Step 5: Commit e push**

```bash
rtk git add web/js/dnd-sheet.js web/dnd-sheet.css
rtk git commit -m "D&D: favoritos na ficha nova"
rtk git push origin main
```

---

### Task 9: Ficha de monstro, janela estreita e acabamento

**Files:**
- Modify: `web/js/dnd-sheet.js` — `monHTML`, `monEdit`
- Modify: `web/dnd-sheet.css`
- Modify: `CLAUDE.md` (seção "Ficha de D&D")

**Interfaces:**
- Consumes: moldura e classes da Task 2.

- [ ] **Step 1: Monstro**

Raiz `.dsx mon ${mode}`. Cabeçalho vermelho com nome (`data-path="name"`), linha "Tamanho Tipo, Tendência", fonte/página, medalhão com `mo.cr`, chavinha de modo, botões do Mestre (`tab editar`, `mrest`). Bandeirolas: valor + modificador (`check`). Coluna escura: retrato (`img`), escudo `D.ac`, losangos Iniciativa (`init`), Deslocamento (texto `spd` abaixo se tiver vários), BP; barra de PV com `data.hp.cur`/`data.hp.max`/temp e `hpctl` + `mrollhp`. Direita (sem abas, rolando): cartão Salvaguardas (`save`, proficiente destacado) e Perícias (`skill`); etiquetas de Sentidos/Idiomas/Resistências/Imunidades/Vulnerabilidades/Imune a condições/Equipamento e "ND n (XP)"; tabelas **Traços**, **Ações**, **Ações bônus**, **Reações**, **Ações lendárias** (contador `leg` no cabeçalho) com o texto (`linkSpells`) e, à direita, os botões de hoje (`matk`, `muse`, `mdmg`, recarga `mrech`, usos por dia). Descrição (`mo.lore`) em `details`; "Atribuída a"/cor para o Mestre. `monEdit`: mesmos campos, no visual `.dsx-fld`.

- [ ] **Step 2: Janela estreita**

`.dsx { container-type: inline-size }`; `@container (max-width: 720px)`: bandeirolas em 3+3; `.dsx-body` vira uma coluna com `.dsx-col` em faixa horizontal no topo (retrato menor, escudo, losangos e barras lado a lado); as duas colunas de Detalhes viram uma. Abas continuam na borda direita.

- [ ] **Step 3: Nomes longos (Review Focus 3)**

No preview, temporariamente: nome do personagem com 60 letras, multiclasse com 3 classes, item e magia com nomes de 60 letras. Expected: tudo cortado com reticências (`title` com o texto todo), sem rolagem horizontal na largura padrão nem a 720 px. Desfazer os nomes.

- [ ] **Step 4: Verificação final**

Verificação padrão (Expected `[]`, agora incluindo os monstros); `node --test "tests/web/*.test.mjs"` passa; screenshots: personagem nos dois modos e em edição, monstro com lendárias, janela estreita. Conferir que HUD, compêndio, assistente e ficha do Dragon Age não mudaram (abrir cada um).

- [ ] **Step 5: Documentar no `CLAUDE.md`**

Na seção "Ficha de D&D": raiz `.dsx` em `web/dnd-sheet.css` (o `.dsheet` antigo e a 2ª parte do `dnd-grimorio.css` não valem mais para a ficha), abas (com `det` padrão), modo em `lvtt.dnd.sheetMode`, favoritos em `data.fav` (chaves `atk:`/`act:`/`res:`/`sp:`/`it:`), funções puras em `dnd-sheet-parts.js` com teste.

- [ ] **Step 6: Commit, push e grafo**

```bash
rtk git add web/js/dnd-sheet.js web/dnd-sheet.css CLAUDE.md
rtk git commit -m "D&D: ficha de monstro no visual novo, janela estreita e documentação"
rtk git push origin main
graphify update .
```

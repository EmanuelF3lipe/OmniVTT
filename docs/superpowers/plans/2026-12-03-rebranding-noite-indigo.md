# Rebranding "Noite índigo" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao Omni VTT a marca "Noite índigo": tela inicial como céu de mundos-estrela com portal, travessia ao entrar, céu em volta do mapa, janelas comuns da mesa e logo/ícones na marca — versão 3.0.

**Architecture:** Um arquivo de marca novo (`web/brand.css`, carregado depois de `style.css`) com `@font-face`, tokens próprios (`--abyss … --haze`, `--display`, `--brand-ui`) que nenhum tema de sistema sobrescreve, e os estilos das partes de marca, escritos com seletor de **id** para vencer `body.sys-* .panel`. A lógica nova fica em módulos pequenos: `web/js/sky.js` (posição das estrelas, constelações, fundo do céu; funções puras testáveis com `node --test`) e `web/js/portal.js` (travessia). `:root` e os temas de sistema **não mudam** (a marca não depende deles), então o LANCER mantém o vermelho sem cópia de paleta.

**Tech Stack:** JS puro (módulos ES, sem bundler), CSS, Rust (axum, `rust_embed` serve `web/`), `node --test` para os JS puros, `cargo test`, Edge headless para gerar PNGs do ícone.

**Spec:** `docs/superpowers/specs/2026-12-03-rebranding-noite-indigo-design.md`

## Global Constraints

- Paleta: `--abyss #08071c`, `--night #140f3d`, `--indigo #2a1f6b`, `--portal #6cf0d2`, `--ember #ffb547`, `--mist #ece8ff`, `--haze #b9b0e8`.
- Letras: Unbounded (títulos/marca, `--display`), Figtree (texto, `--brand-ui`), mono do sistema para números. Arquivos `.woff2` em `web/fonts/` (SIL OFL, com `OFL.txt`). Nada de CDN.
- Movimento: céu deriva devagar, portal respira, travessia ~1 s; tudo parado com `prefers-reduced-motion`; travessia pula com `localStorage['lvtt.fx2.portal'] === '0'`.
- Temas de sistema (`sys-lancer`, `sys-so`, `sys-cpr`, `sys-dnd`, `sys-da`, `theme-cosmic`) e `:root` intactos; fichas, chat, HUD, painel lateral e barra de ferramentas do mapa continuam com a cara do sistema.
- Fundos de cena que valem "céu": `''`, `#07060b`, `#14100b`, `#0d0a08`, `#101826` (os padrões de `world.rs`). Outro hex escolhido pelo Mestre continua valendo.
- Modo claro da tela inicial sai (`LS('htheme')`, botões `data-hmode`, CSS `#home.dark`).
- Texto em pt-BR; logo escrito "OMNI" (sem "//VTT"); título da janela "Omni VTT"; versão 3.0.

## Review Focus

- Zero mundos (anfitrião novo): o céu mostra só "Criar um mundo" e nenhum portal — não pode quebrar nem mostrar cartão vazio.
- Jogador numa máquina que não é o anfitrião: vê um céu com uma única estrela-portal (o mundo aberto) e entra normalmente.
- Login recusado depois de clicar Entrar: a travessia some e o erro aparece no formulário, sem ficar preso numa tela turquesa.
- Muitos mundos (30+) e nomes longos: rótulos não se sobrepõem a ponto de não dar para clicar; busca/filtro reduzem o céu.
- Celular (375 px): o céu, o cartão do portal e o formulário cabem sem rolagem lateral.

---

## File Structure

- Create `web/brand.css` — fontes, tokens, tela inicial, travessia, barra de cima, janelas da mesa, toasts.
- Create `web/fonts/` — `unbounded-latin-{400,700,900}-normal.woff2`, `figtree-latin-{400,600}-normal.woff2`, `OFL.txt`.
- Create `web/js/sky.js` — `placeStars`, `constellations`, `isSkyBg`, `drawSky`.
- Create `web/js/portal.js` — `portalStart`, `portalReveal`, `portalCancel`.
- Create `tests/web/sky.test.mjs` — testes de `sky.js`.
- Create `branding/omni-portal.svg`, `tools/brand-icons.sh`, `tools/brand-icon.html` — logo e geração dos ícones.
- Modify `web/index.html` (link do `brand.css`, logo da barra), `web/style.css` (remover `#home*` e `#home.dark*`),
  `web/js/ui.js` (`initHome`: céu no lugar da grade de mundos, travessia, tirar modo claro; editor: opção Céu),
  `web/js/iso.js` (`renderMap`: céu), `web/js/table2.js` (versão, opção "🌀 Travessia"), `src/world.rs` (cena nova
  nasce com `bg` vazio), `Cargo.toml`, `installer/Cargo.toml`, `branding/*`, `web/favicon.png`, `web/logo.png`, `CLAUDE.md`.

---

### Task 1: Fontes e tokens da marca

**Files:**
- Create: `web/fonts/*.woff2`, `web/fonts/OFL.txt`, `web/brand.css`
- Modify: `web/index.html:7-8`

**Interfaces:**
- Produces: CSS custom properties no `:root` de `brand.css`: `--abyss`, `--night`, `--indigo`, `--portal`, `--ember`, `--mist`, `--haze`, `--display` (`"Unbounded", "Segoe UI", sans-serif`), `--brand-ui` (`"Figtree", "Segoe UI", system-ui, sans-serif`), `--brand-line` (`#6cf0d22e`), `--brand-glass` (`#140f3dd9`). Famílias `Unbounded` e `Figtree` via `@font-face` com `font-display: swap`.

- [ ] **Step 1:** Baixar `@fontsource/unbounded@5.3.0` e `@fontsource/figtree@5.3.0` com `npm pack` numa pasta temporária, copiar os `.woff2` latinos dos pesos listados e o `LICENSE` (como `OFL.txt`) para `web/fonts/`.
- [ ] **Step 2:** Criar `web/brand.css` com os `@font-face` e os tokens acima; em `index.html`, `<link rel="stylesheet" href="brand.css">` logo depois de `style.css`.
- [ ] **Step 3:** Verificar: `rtk cargo build`, servidor `omni-dev`, no console `document.fonts.check('700 16px Unbounded')` → `true` depois de `await document.fonts.ready`, e `/fonts/figtree-latin-400-normal.woff2` responde 200 sem rede externa.
- [ ] **Step 4:** Commit `Marca: fontes Unbounded/Figtree embutidas e tokens Noite índigo`.

### Task 2: Céu — funções puras (`sky.js`)

**Files:**
- Create: `web/js/sky.js`, `tests/web/sky.test.mjs`

**Interfaces:**
- Produces:
  - `placeStars(worlds: {id:string, system:string}[], w:number, h:number, pad=0.12) -> Map<id, {x:number, y:number}>` em fração 0..1 da área; estável por `id` (hash do id → semente); distância mínima entre estrelas ≥ 0.11 (em fração do menor lado) quando cabem; tenta até 40 posições por estrela e fica com a mais afastada.
  - `constellations(worlds, pos) -> [idA, idB][]` — por sistema, árvore de ligação mínima (Prim) entre as estrelas daquele sistema.
  - `isSkyBg(bg: string) -> boolean` — `true` para `''`, `undefined` e os cinco padrões das Global Constraints (sem diferenciar maiúsculas).
  - `drawSky(ctx: CanvasRenderingContext2D, w:number, h:number, seed=1, t=0)` — gradiente `--indigo`→`--night`→`--abyss` e ~1 estrela por 2.500 px², posições determinísticas por `seed`; `t` (ms) só desloca levemente (deriva) e muda o brilho de ~10% delas.

- [ ] **Step 1: Write the failing tests** in `tests/web/sky.test.mjs` (`node:test` + `assert`):
  - `placeStars é estável`: duas chamadas com os mesmos mundos → mesmas posições; acrescentar um mundo não move os outros mais que 0.15.
  - `placeStars respeita a margem e o espaçamento`: 12 mundos em 1000×600 → todo `x,y` em `[0.12, 0.88]` e distância mínima entre pares ≥ 0.11 × 600/1000 (em unidades de largura).
  - `placeStars com 0 e 1 mundo`: `Map` vazio; um mundo fica perto do centro (`|x−0.5|<0.25`).
  - `constellations só liga o mesmo sistema`: 3 `dnd` + 2 `cyberpunk` → 3 arestas (2+1), nenhuma entre sistemas.
  - `isSkyBg`: `''`, `'#101826'`, `'#07060B'` → true; `'#335577'` → false.
- [ ] **Step 2:** `node --test tests/web/` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `web/js/sky.js` (sem `import` de DOM; `drawSky` só usa o `ctx` recebido).
- [ ] **Step 4:** `node --test tests/web/` → PASS; `npx eslint` limpo (cópia em `scratchpad/lint/src`).
- [ ] **Step 5:** Commit `Céu: posições estáveis das estrelas, constelações e fundo`.

### Task 3: Céu em volta do mapa e opção "Céu" no editor

**Files:**
- Modify: `web/js/iso.js` (`renderMap`, ~linha 1419: o gradiente de fundo), `web/js/ui.js:216` (campo FUNDO), `src/world.rs:803` (cena nova)
- Test: `src/world.rs` (módulo de testes existente em `director.rs`/`map.rs` serve de modelo; criar `#[cfg(test)]` no fim de `world.rs`)

**Interfaces:**
- Consumes: `isSkyBg`, `drawSky` (Task 2).

- [ ] **Step 1: Write the failing test** `cena_nova_nasce_com_ceu`: `World::new()`, `apply(gm, {t:"scene.create", name:"X"})` → a cena criada tem `bg == ""`.
- [ ] **Step 2:** `rtk cargo test cena_nova` → FAIL.
- [ ] **Step 3:** `scene.create` grava `bg: String::new()`. Em `renderMap`: se `isSkyBg(sc?.bg)`, `drawSky(ctx, w, h, hash(sc.id))` (sem `t`: céu parado no mapa, custo zero por quadro); senão o gradiente atual. No editor: ao lado do seletor de cor, um checkbox "Céu" marcado quando `isSkyBg(sc.bg)`; marcar envia `scene.update {patch:{bg:''}}`, escolher uma cor desmarca.
- [ ] **Step 4:** `rtk cargo test` → todos passam. No navegador (`omni-dev`, mundo Teste CPR): o vazio em volta do mapa é o céu; escolher uma cor no editor troca para a cor; marcar "Céu" volta.
- [ ] **Step 5:** Commit `Céu estrelado em volta do mapa; opção Céu no fundo da cena`.

### Task 4: Tela inicial — o céu de mundos

**Files:**
- Modify: `web/js/ui.js` (`initHome`, linhas 1011–1215: `worldCard`/`worldsHTML` viram o céu; remover `hmode`/`htheme` nas linhas 1062, 1139, 1211), `web/index.html:15` (logo da barra: `OMNI` sem `<span>//VTT</span>`)
- Modify: `web/style.css` (apagar as regras `#home…` das linhas 328–333 e 2037–2165, inclusive `#home.dark` e `body.theme-cosmic #home`)
- Modify: `web/brand.css` (estilos da tela inicial)

**Interfaces:**
- Consumes: `placeStars`, `constellations`, `drawSky` (Task 2).
- Produces: no DOM da tela inicial, `.hsky` (contém `canvas.hsky-bg`, `svg.hsky-lines`, `button.hstar[data-wid]` com `style="left:%;top:%"`), `.hportal` (o losango aceso sobre a estrela escolhida) e `.hcard` (cartão do mundo escolhido com os botões que já existem: `data-henter`, `data-hmods`, `data-hren`, `.hdel`). Estado `st.sel` (id do mundo escolhido; padrão: o aberto, senão o primeiro).

- [ ] **Step 1:** Trocar a aba Mundos: céu ocupando a área, estrelas posicionadas por `placeStars` (área = tamanho do `.hsky`), linhas por `constellations`, rótulo nome + sistema, cor do sistema (`sysOf(id).color`) num anel discreto. Clique ou Enter/espaço numa estrela → `st.sel`. Cartão `.hcard` ao lado do portal (embaixo no celular). Sem mundos: só o botão "Criar um mundo" no centro. Busca e filtro continuam no cabeçalho e filtram as estrelas. Animação do `canvas.hsky-bg` com `requestAnimationFrame` chamando `drawSky(…, t)`, parada se `prefers-reduced-motion`, se a aba não estiver visível ou fora da tela inicial.
- [ ] **Step 2:** "Abrir"/"Entrar" do cartão viram **"Atravessar"** (`--ember`). Botão principal do formulário de entrada vira "Entrar". O formulário (`.hpanel`) abre ao lado do portal, sobre o céu.
- [ ] **Step 3:** Remover o modo claro (seção "Aparência da tela inicial", `data-hmode`, `LS('htheme')`, classe `dark`) e o CSS antigo de `#home` em `style.css`; abas Sistemas e Configurações com a paleta nova sobre o céu parado (`drawSky` sem `t`).
- [ ] **Step 4:** Verificar no navegador (anfitrião com os 4 mundos de `data-teste`; `S.info` simulado com 0 mundos e com 40 mundos; jogador: `st.info.host=false`): os 5 casos do Review Focus ligados à tela inicial, teclado (Tab chega nas estrelas, foco visível) e 375 px de largura. `npx eslint` limpo.
- [ ] **Step 5:** Commit `Tela inicial: céu de mundos com portal`.

### Task 5: Travessia

**Files:**
- Create: `web/js/portal.js`
- Modify: `web/js/ui.js` (submit do formulário de entrada, linhas ~1195–1207; `on('joinError')` linha 86), `web/js/table2.js` (lista `fxopts` da tela "?": `['portal', '🌀 Travessia']`), `web/brand.css`

**Interfaces:**
- Produces: `portalStart(fromEl?: Element) -> void` (cria `#portalfx`, losango cresce a partir de `fromEl` até cobrir a tela em ~600 ms); `portalReveal() -> void` (abre a luz e remove em ~400 ms); `portalCancel() -> void` (remove já). Não faz nada (e não cria nada) quando `prefers-reduced-motion` ou `lvtt.fx2.portal === '0'`.

- [ ] **Step 1:** Implementar `portal.js` e os estilos `#portalfx` em `brand.css` (transform/opacity apenas).
- [ ] **Step 2:** No submit: `portalStart(document.querySelector('.hportal'))` e então `connect(...)`; `on('reset')` → `portalReveal()`; `on('joinError')` → `portalCancel()`. A travessia nunca atrasa a entrada.
- [ ] **Step 3:** Verificar no navegador: entrar mostra a travessia e cai no mapa; com `lvtt.fx2.portal='0'` entra direto; mundo com login e senha errada → erro no formulário, sem tela presa; desligar/ligar "🌀 Travessia" na tela "?".
- [ ] **Step 4:** Commit `Travessia do portal ao entrar num mundo`.

### Task 6: Partes comuns da mesa na marca

**Files:**
- Modify: `web/brand.css`, `web/index.html:15` (já feito na Task 4), `web/style.css` só se alguma regra de sistema com `!important` impedir

**Interfaces:**
- Consumes: tokens da Task 1.

- [ ] **Step 1:** Em `brand.css`, com seletores de id (`#topbar .brand`, `#topx`, `#dirpanel`, `#wallbar`, `#wallhint`, `#wallcfg`, `#trigpanel`, `#trapwin`, `#musicpanel`, `#showwin`, `#helpwin`, `#pausebar`, `#toast`, e `#fogpanel`, `#drawpanel`, `#envpanel`): fundo `--brand-glass` com `backdrop-filter: blur(6px)`, contorno `--brand-line`, raio 10px (losango só no botão ativo/foco), títulos `--display` 600–700 sem caixa alta forçada, texto `--brand-ui`, realce/seleção `--portal`, botão `.primary` em `--ember` com texto `--abyss`, foco `outline: 2px solid var(--portal)`. Logo da barra: "OMNI" em Unbounded `--portal`.
- [ ] **Step 2:** Verificar no navegador cada sistema (LANCER, LANCER + Horror Cósmico, Shadow Ops, Cyberpunk, D&D, Dragon Age): janelas da marca iguais em todos; fichas/chat/HUD/painel lateral sem mudança (comparar screenshot antes/depois do painel lateral). Corrigir colisões (ex.: `.cyb` de Cyberpunk em `label.fld`).
- [ ] **Step 3:** Commit `Janelas comuns da mesa na marca Noite índigo`.

### Task 7: Logo, ícones, versão 3.0 e documentação

**Files:**
- Create: `branding/omni-portal.svg`, `tools/brand-icon.html`, `tools/brand-icons.sh`
- Modify: `branding/logo.png`, `branding/icon-{16,24,32,48,64,256}.png`, `branding/omni.ico`, `web/logo.png`, `web/favicon.png`, `Cargo.toml`, `installer/Cargo.toml` (`version = "3.0.0"`), `web/js/table2.js` (`VERSION = '3.0'`), `web/js/ui.js` (Novidades da 3.0), `CLAUDE.md`

**Interfaces:**
- Produces: `tools/brand-icons.sh` regenera todos os PNG/ICO a partir de `branding/omni-portal.svg` (Edge headless `--screenshot --window-size=N,N --default-background-color=00000000` sobre `tools/brand-icon.html?s=N`, depois `node tools/make-ico.js`).

- [ ] **Step 1:** Desenhar `omni-portal.svg`: o losango arredondado com o "infinito/S" do logo atual, contorno `--portal`, brilho interno; abaixo de 32 px, versão chapada (losango cheio índigo com contorno turquesa grosso).
- [ ] **Step 2:** Rodar `bash tools/brand-icons.sh`; conferir `branding/icon-16.png` e `icon-256.png` com a ferramenta de leitura de imagem.
- [ ] **Step 3:** Versão 3.0, Novidades da 3.0 na tela inicial, `CLAUDE.md` (seção "Marca Noite índigo": tokens, `brand.css`, `sky.js`, `portal.js`, regra do céu, como gerar ícones).
- [ ] **Step 4:** `rtk cargo test`, `node --test tests/web/`, eslint; `bash tools/release.sh`; conferir o ícone do `OmniVTT.exe`.
- [ ] **Step 5:** Commit `Omni VTT 3.0: marca Noite índigo` e `git push origin main`.

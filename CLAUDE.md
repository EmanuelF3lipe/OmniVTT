# Omni VTT

Mesa virtual (VTT) para jogar pela rede local ou internet. Um servidor Rust (axum) serve o front-end
estático e mantém o estado da mesa; o front-end é JavaScript puro (módulos ES, sem bundler).
Sistemas suportados: **LANCER**, **Shadow Ops**, **Cyberpunk RED**, **D&D 5e (2024)** e **Dragon Age RPG** (sistema AGE).

O usuário escreve em pt-BR: toda a interface, os textos e as respostas devem ser em **português do Brasil**.

## Estrutura

- `src/main.rs` — CLI, servidor HTTP/WebSocket, logins, abre a janela do navegador (`--app=`).
- `src/world.rs` — estado da mesa e todas as operações (`op`) que os clientes mandam pelo WebSocket.
  O servidor valida permissão (Mestre x dono do token/ator) e retransmite eventos (`{"t":"..."}`).
- `src/dice.rs` — rolagem de dados no servidor.
- `src/director.rs` — Modo Diretor (sequências com hora marcada). `src/map.rs` — mapa vivo (paredes, portas, gatilhos).
  Os dois têm os testes do projeto: `cargo test`.
- `web/index.html`, `web/style.css` — página única. O CSS por sistema usa `body.sys-dnd`, `body.sys-cpr` etc.
  `web/brand.css` — a marca (3.0, ver "Marca Noite índigo"), carregado depois do `style.css`.
- `web/js/`
  - `main.js` (entrada), `net.js` (WebSocket, `send`, `on`, estado global `S`), `ui.js` (painéis, combate, barra de turno),
    `iso.js` (mapa isométrico, câmera, zoom, toque/pinça), `sheets.js`, `extras.js`, `fx.js`, `voice.js`.
  - D&D: `dnd.js` (HUD do token, combate, turno; `speciesChips`/`traitHTML` para exibir espécies), `dnd-pt.js`
    (nomes de armas/armaduras/ferramentas/equipamento em português só na tela — as regras guardam o nome em inglês), `dnd-sheet.js` (ficha), `dnd-builder.js` (criação),
    `dnd-rules.js` (regras derivadas), `dnd-data.js`, `dnd-comp.js` (compêndio), `dnd-icons.js`.
  - Dragon Age: `da.js` (derivados, testes 3d6 com o Dado do Dragão, façanhas no cartão do chat, ataques, feitiços, HUD, combate,
    barra de turnos), `da-data.js` (constantes e carga de `/api/da/*.json`), `da-sheet.js` (ficha, adversário, subida de nível),
    `da-builder.js` (assistente de criação), `da-comp.js` (compêndio, bestiário e leitor dos livros), `da-fx.js` (JB2A/PSFX por feitiço e arma).
  - Cyberpunk RED: `cpr*.js` (ficha e HUD em `cpr.js`; a figura da cadeira do ripperdoc, com as zonas do corpo, em `cpr-doll.js`;
    implantes de braço/perna guardam `side: "R"|"L"` — sem ele, `cyberSides` deduz pela ordem). A Rede fica em `cpr-net.js`:
    arquitetura nova nasce oculta (`ar.visible = false`; o Mestre revela no 👁); ponto de acesso = token com `net: <id da arquitetura>`
    (campo `Token.net` no `world.rs`), que some junto quando a arquitetura é ocultada e exige o netrunner a até 6 m para conectar.
    O jogador só vê os andares que conhece (`knowMap`): visitados/revelados = tudo; `scanned` (1 = "?", 2 = tipo, 3 = tudo,
    conforme `ar.scanShow`) vem do Scan (Pathfinder), cuja tabela `ar.scan = [[resultado mínimo, andares (0 = todos)]]` o Mestre
    edita na aba MONTAR; os andares logo abaixo de quem está conectado aparecem como "?". Black ICE/Demônio com `data-ice` ganham a
    dica `#icetip` ao passar o mouse.
    Veículos (`cveh`) em `cpr-veh.js` + `cpr-vcab.js` (desenho da cabine vista de cima, por formato: carro, moto, heli, aerodyne,
    giro, barco, zepelim): aba CABINE (assentos clicáveis e 6 zonas de upgrade, `UPG_ZONE`) e PILOTAGEM. Quem senta onde fica no
    personagem, `data.ride = {v, s}` (`s = 'd'` é o motorista; `data.driver` do veículo é mantido em sincronia quando dá); use
    `occupants`/`driverOf`/`rideOf`. Tokens a bordo ganham a condição `VEI`, andam com o veículo (`followVehicles`) e o `iso.js`
    (`aboard`) os desenha pequenos dentro dele. Batida: Traumatismo Cervical (+5) em quem estava dentro — o cliente do Mestre
    aplica (`meta.vcrash`). Upgrades respeitam "uma vez por veículo" (`MULTI`), requisitos e desfazem o efeito ao remover. Shadow Ops: `shadowops.js`, `so-data.js`.
  - LANCER: `sheets.js` (fichas de piloto/mech/NPC; cor do fabricante em `mfOf`: GMS, IPS-N, SSC, HORUS, HA), `lancer-hud.js`
    (HUD do token e a classe `sys-lancer` do tema), `lancer-jb2a.js` (animação/som por arma), `lwfx.js` + `lwfx-worker.js`
    (macros do Lancer Weapon FX), `compendium.js`, `npcbuilder.js`.
- `web/dnd/srd.json` — SRD 5.2 (CC-BY) usado pelo D&D. `web/fx/` — animações JB2A (ver `ATTRIBUTION.txt`).
- `tools/` — `release.sh` (gera os .exe), `make-ico.js`, `build-compendium.js`,
  `dnd-import/` (scripts Node que geram `web/dnd/srd.json` e `data/dnd/books.json` a partir de PDFs/OCR; `ocr.ps1 -Lang pt-BR`),
  `da-import/build.js` (Dragon Age: gera `data/dragonage/core.json` e `books.json`).
- `installer/` — pacote Rust separado: `OmniVTT-Setup` (instalador que embute `target/release/OmniVTT.exe`)
  e `seticon` (põe o ícone `branding/omni.ico` nos .exe).
- `data/` — **não vai para o git** (ver abaixo).

### Marca "Noite índigo" (3.0: `web/brand.css`, `web/js/sky.js`, `web/js/portal.js`)

- Desenho: `docs/superpowers/specs/2026-12-03-rebranding-noite-indigo-design.md`; plano: `docs/superpowers/plans/2026-12-03-rebranding-noite-indigo.md`.
- Tokens da marca em `brand.css` (`--abyss #08071c`, `--night #140f3d`, `--indigo #2a1f6b`, `--portal #6cf0d2`, `--ember #ffb547`,
  `--mist #ece8ff`, `--haze #b9b0e8`, `--display` Unbounded, `--brand-ui` Figtree). Fontes em `web/fonts/` (OFL, `OFL.txt`), embutidas.
  `:root` e os temas de sistema **não** mudam; a marca usa nomes próprios que os temas não sobrescrevem.
- Tela inicial (`initHome` em `ui.js`): canvas `.hsky-bg` fixo (`skyLoop`: deriva lenta só na aba Mundos, parado com reduzir
  movimento) + `.hroot` redesenhado. Mundos = estrelas (`placeStars`: posição estável pelo id; área `.hsky` reservada ao lado do
  cartão — as medidas do CSS e do JS andam juntas). Carta celeste: cada mundo é um asterismo (`asterism`: a estrela + 3–5
  companheiras sorteadas pelo id, acima do nome) e rotas pontilhadas ligam todos (`routes`, árvore mínima; tracejada no mesmo sistema);
  o SVG usa a mesma largura×altura do `placeStars`. Fundo (`drawSky`): Via Láctea, nebulosas e estrelas fracas numa camada em cache
  (`skyLayer`), estrelas brilhantes com raios, estrela cadente e paralaxe do mouse. Estrela escolhida (`st.sel`) ganha o retículo
  `.hportal` com o cartão `.hcard` ("Atravessar" = `data-henter`). Mais de 24 visíveis = `.dense` (nome só no hover/foco).
  O filtro só vale quando a barra de filtro aparece (anfitrião com mais de 3 mundos). Modo claro removido.
- Travessia (`portal.js`): `portalStart` no submit da entrada (antes do `connect`), `portalReveal` no `reset` (espera o portal
  crescer, ~650 ms), `portalCancel` no `joinError`; trava de 10 s. Pula com reduzir movimento ou `lvtt.fx2.portal = '0'` (opção 🌀 na tela "?").
- Céu em volta do mapa: `renderMap` usa `drawSky` quando `isSkyBg(sc.bg)` (vazio ou os fundos-padrão antigos de `world.rs`);
  cena nova nasce com `bg: ""`; o editor de mapa tem o checkbox "Céu".
- Partes comuns da mesa na marca (qualquer sistema): `#topbar .brand`, `#topx`, `#dirpanel`, `#wallbar`, `#wallhint`, `#wallcfg`,
  `#trigpanel`, `#trapwin`, `#musicpanel`, `#fogpanel`, `#drawpanel`, `#envpanel`, `#showwin`, `#helpwin`, `#pausebar`, `#toast`.
  Dentro delas o `brand.css` redefine as variáveis dos temas (`--text`, `--panel`, `--accent`, `--ui`, `--gold`, `--parch`…) — janela
  nova da marca entra nessas listas. Fichas, chat, HUD, painel lateral e barra de ferramentas do mapa continuam com o tema do sistema.
- Logo/ícones: `branding/omni-portal.svg`; PNGs gerados por `tools/brand-icon.html` (abrir no navegador, "Baixar todos" para
  `branding/`) e `bash tools/brand-icons.sh` (monta `omni.ico`, `logo.png`, `web/logo.png`, `web/favicon.png`).
- Testes dos JS puros: `node --test "tests/web/*.test.mjs"` (no Windows, com aspas e o padrão; `tests/web/` sozinho não funciona).

### Recursos de mesa da 2.0 (`table2.js` + `iso.js`)

- **Névoa de guerra**: `Scene.fog` (texto com uma letra por célula, `'1'` = coberta; vazio = sem névoa), gravada por
  `scene.update {patch:{fog}}`. Ferramenta `fog` (tecla N, só Mestre): pincel ou retângulo, cobrir/revelar (Shift inverte),
  "revelar ao redor dos jogadores" e "revelar sozinho quando andam" (cliente do Mestre, preferência por cena no localStorage).
  Jogador: a célula coberta é desenhada chata e escura (`drawFog` no `renderMap`) e os tokens que não são dele somem (`prepTokens`).
  É só no cliente — os dados das células chegam a todos.
- **Desenho**: ferramenta `draw` (tecla D). Cada desenho é uma área (`templates`) com `kind: 'draw'` (`shape`: pen/line/arrow/
  rect/circle, `pts` em coordenadas do mapa, `ink`, `lw`; ou `text` + `size`). `tplCells` devolve [] para eles.
- **Trilha sonora**: `World.music = {list, cur, playing, loop, shuffle, vol, at, off}`; op `music.set` (Mestre; `stamp: true`
  carimba `at` com a hora do servidor). Os clientes calculam a posição com `now` do servidor (evento `skew`). Upload aceita áudio
  (até 80 MB na rota `/api/upload`).
- **Pausa**: `World.paused` + op `pause.set`; o servidor recusa mover tokens de jogadores.
- **Mostrar a todos**: op `show {title, img, text}` (Mestre) abre `#showwin` para todos; o Diário tem imagem (`img`) e o botão.
- **Rolagem secreta**: `roll {priv: true}` (chat `/gr`, ou o cadeado do chat liga `S.rollPriv` no `send`) vai só para quem rolou
  e para o Mestre; `snapshot_for` filtra do histórico.
- **Visão dinâmica** (`vision.js`): `Scene.vision = {on, dark, wall, range}`; luz no token (`Token.light` em quadrados,
  `Token.lightc`; o jogador muda a dos próprios). `computeVision` (com cache) faz a linha de visão pelo relevo (bloco com
  `wall`+ de altura acima dos olhos bloqueia), as luzes e a memória do explorado (`localStorage lvtt.seen.<cena>`; op `fx`
  `kind: "vis:reset"` apaga de todos). `iso.js`: `shadeVision` no `renderMap`, halo das luzes no `render`, tokens fora da vista
  somem para o jogador. Ferramenta `light` (tecla L, painel `#envpanel`).
- **Clima** (`weather.js`): `Scene.weather = {k, i}` (rain, storm, snow, fog, neon, ash, leaves, sand), partículas em
  coordenadas de tela no fim do `render`.
- **Dados animados** (`dice3d.js`, canvas `#dicefx`) e **cinema** (`cinema.js`: cartão de cena ao trocar a cena ativa,
  "COMBATE!", holofote de turno / "SUA VEZ"). Liga/desliga por jogador na tela de atalhos (`lvtt.fx2.*`).
- Barra de cima (`#topx`): relógio da sessão, trilha, Diretor (🎬, e ⏹ enquanto uma sequência roda), mostrar imagem, pausa, atalhos (tecla `?`).

### Mapa vivo (2.2–2.3: `src/map.rs` + `web/js/mapx.js` + `iso.js`)

- **Paredes (como no Foundry, 2.3)**: `Scene.walls = {id: {x1, y1, x2, y2, k, move, sight, light, door, ds, dir}}`, segmentos em
  qualquer ângulo (0..=w, 0..=h; o cliente encaixa em 0,5 e Shift solta). `k` = tipo/aparência com restrições padrão (`PRESETS` em
  `map.rs`, espelhado em `WPRE` no `mapx.js`): wall, terrain (visão/luz `limited` = só bloqueia com duas no caminho), invisible
  (só movimento; nem vai para o jogador), ethereal (só visão/luz), door, secret (para o jogador vira parede comum enquanto não abre),
  window. `move` normal|none, `sight`/`light` normal|limited|none, `door` none|door|secret, `ds` closed|open|locked (porta aberta
  não restringe nada), `dir` both|left|right (só bloqueia quem vem daquele lado de A→B; "esquerda" com y para baixo). Formato antigo
  da 2.2 (`k` + `open`/`lock`) migra no `sanitize` (`migrate_walls`). Ops: `wall.add`, `wall.update {id, patch}` (trocar `k`
  volta as restrições ao padrão do tipo), `wall.delete {ids | all}`, `wall.closeall` (Mestre) e `wall.door {id, open}` (qualquer um;
  trancada só o Mestre).
- **Movimento**: `token.update` com x/y chama `plan_move`: caminho reto (diagonal primeiro); cada passo leva o centro do token de
  célula em célula e não pode cruzar parede que barra movimento (`Blk`: segmentos indexados por célula; `crosses` conta "em cima da
  linha" como um lado só, então nada vaza por quinas). Se barrar, BFS em 8 direções; sem caminho = erro "🧱". Barra **todos, inclusive o Mestre**;
  o Mestre atravessa de propósito com Alt ao soltar o token (`token.update {force: true}`, ignorado para jogadores). Passageiro indo
  para a célula de um token `cveh` (veículo) passa — a condição `VEI` sozinha não. **Setas do teclado** movem o token selecionado um quadrado (duas setas = diagonal; na isométrica
  "cima" é a diagonal da grade; desfaz o giro da câmera) pelo mesmo `token.update`; Shift + setas (ou sem token) move a câmera.
- **Gatilhos**: `Scene.triggers = {id: {name, cells, mode: enter|click, who: pc|any, once, used, stop, vis, icon, on, acts}}`.
  `enter` dispara quando o token *entra* nas células ao longo do caminho (`stop` para o token ali); `click` = alavanca (o jogador
  clica com um token dele a até 1 quadrado: `trigger.use`; o Mestre dispara qualquer um para testar). Ações (`clean_act`, catálogo
  fechado): `fx` (passo de apresentação do Diretor, vira `dstep`), `msg` (sussurro), `roll` (`trap.roll` → janela "faça o teste"
  no jogador), `dmg` (o servidor rola e põe no chat; **não** aplica na ficha), `door`, `reveal` (tokens ocultos), `tp`, `seq` (sequência do
  Diretor). `to`: all | owner (só quem ativou) | gm. O Mestre recebe `trigger.fired`. Jogadores só recebem os gatilhos com `vis`, sem
  `acts` (`player_triggers`, aplicado em `scene_value` e no `snapshot`).
- **Paredes invisíveis (como no Foundry):** os trechos só são desenhados quando `wallsVisible(sc, gm, tool)` (`web/js/walls.js`): Mestre com a
  ferramenta W, ou todos se a cena tiver `walls_vis` (botão 👁 na barra; padrão desligado, para mapas com imagem). Ícones de porta
  aparecem sempre (para o Mestre, inclusive porta secreta). Bloqueio e visão não mudam.
- Cliente: ferramenta `wall` (W, só Mestre) tem a barra `#wallbar` (selecionar + um botão por tipo + fechar portas + limpar) e a dica
  `#wallhint`; arrastar traça um trecho, clique a clique (ou Ctrl ao soltar) faz corrente, botão direito/Esc termina; em "selecionar"
  as pontas amarelas arrastam; duplo clique abre `#wallcfg` (Configurar parede); Del apaga. Clique no 🚪 abre/fecha (`doorHits`),
  botão direito no 🚪 (Mestre) tranca. `trig` (K) edita gatilhos; clique no 🕹 usa a alavanca. `vision.js` corta visão e luz nas paredes
  (`crossWall`, com limitada e direção) — só com a visão dinâmica ligada. `V.pickPt` = escolher um ponto
  no mapa (destino do teleporte, porta da alavanca).

### Configurar mapa (`mapx.js` mapCfgPanel + `web/js/mapcal.js` + `iso.js`)

- Painel `#mapcfg` (Mestre), aberto por `emit('mapcfg', {scene, calib})`: botão no topo do Editor de mapa, 🗺 em cada cena da aba
  CENAS e sozinho ao criar cena com imagem (`mapcfg:pending` com a url). Imagem, quadrado (`img.cell`, 0 = esticar), deslocamento
  (`img.x/y`) ao vivo (`scene.update` após 150 ms), setas ±1 px (Shift ±¼), "Aplicar tamanho"/"Encaixar na imagem" (`scene.resize`).
- Calibrar: `startCalib(done)` arma `V.calib`; o arraste desenha a caixa (`calibPreview`), soltar chama `done({u1,v1,u2,v2})`; Esc
  cancela. `calibrate()` (`mapcal.js`, testado) converte a caixa sobre UM quadrado da imagem em `{cell, x, y, w, h}` (`px = u·cell + x`).
- `MAX_MAP = 100` (cena até 100×100).

### Token no mapa (`iso.js` drawTokenBody + `tokfit.js`)

- Visto de cima (`is2d`), a arte do token cabe inteira no quadrado: `fitBox` centra a parte visível (`opaqueBox` ignora a margem transparente) no lado
  `a * 2`; 2×2, pequeno e mech seguem a mesma regra. Na isométrica ele continua "em pé", mais alto que o quadrado.

### Cartógrafo (`.omniscene` v1: `src/omniscene.rs`, `web/js/omniscene.js`, `web/js/cartografo.js`)

- Contrato em `docs/contracts/omniscene-v1.md`. Rota `POST /api/import/omniscene` (80 MB): `omniscene::authorize` (conta de
  Mestre nos cabeçalhos `X-Omni-*`, ou loopback/`--gm-password` sem logins) e `omniscene::build` (valida, confere a imagem pelos
  bytes, paredes por `clean_wall` com ids novos); a rota grava o asset e manda `scene.create` separado para Mestre e Jogadores.
- Aba CENAS: "⇩ Importar cena" (`importSceneFile`: `.omniscene` vai para a rota com `joinCreds()`; `.json` antigo segue no
  `scene.create`) e "🗺 Abrir Cartógrafo" (`#cartowin`, iframe; fechar só esconde). Endereço em Configurações da tela inicial
  (`lvtt.cartografo`). `acceptMessage` confere origem e janela antes de qualquer `postMessage`.

### Modo Diretor (2.1: `src/director.rs` + `web/js/director.js`)

- `World.director = {seqs: {id: {id, name, steps}}, run}`. Passo = `{at (ms desde o início), k, ...}` de um **catálogo fechado**
  validado por `clean_step` (no máximo 40 passos, 5 min, 60 sequências; arquivos só de `/assets/`; sons embutidos sintetizados
  no cliente: thunder, boom, gong, alarm, whoosh, heart).
- Passos de **estado** (`music` play/vol/stop, `weather`, `dark` — liga a visão dinâmica da cena ativa —, `scene`, `pause`):
  o servidor aplica na hora certa chamando o próprio `apply` como um Mestre "diretor" — mesmas validações, fica gravado,
  quem reconecta já recebe o resultado. Erro num passo vai só para o Mestre (`error`) e a sequência segue.
- Passos de **apresentação** (`title`, `sfx`, `flash`, `shake`, `black`, `show`): o servidor manda `{t:"dstep", run, i, at, step}`
  ~350 ms antes (`LEAD_MS`) com a hora absoluta do servidor; o cliente agenda com o `skew` e não repete (`run:i`); chegou
  mais de 1,5 s atrasado = pula. Preferências: título segue `lvtt.fx2.cine`, clarão/tremor/tela preta `lvtt.fx2.dirfx`, sons o som
  dos efeitos (`OPT`).
- Ops (só Mestre): `director.save {seq}`, `director.delete {id}`, `director.run {id}` (começa em +400 ms), `director.stop`.
  O laço de 50 ms em `main.rs` chama `director_tick(now)`. Jogadores recebem só `run` público (`{id, seq, name, start, end}`) —
  nunca as sequências nem os passos futuros (`snapshot_for`). Execução que terminou com o servidor fechado é limpa no `sanitize`.
- Cliente: painel `#dirpanel` (lista, editor em lista com tempo em segundos, ↑↓ trocam os tempos, "Testar só para mim" toca
  a apresentação localmente e mostra o resto como aviso), camada `#dirfx`. `sceneCard(name, sub, ms)` em `cinema.js` faz o título.
  A trilha muda de volume suavemente (`rampVol` em `table2.js`).

### Tela inicial (`initHome` em `ui.js`)

Três abas, em branco e azul (sem o tema de nenhum sistema até entrar): **Mundos** (cada mundo = uma mesa, com sistema e
módulos; criar, abrir, renomear, apagar, editar módulos), **Sistemas** (descrição e "Criar mundo") e **Configurações**
(pacotes JB2A/PSFX/LWFX, endereço para os jogadores, som). Entrar num mundo abre a mesa (`/api/tables {action:"open"}`)
e só então pede o login — o sistema vem sempre do mundo aberto. `/api/tables` também tem `create` com `modules` (devolve
`created`), `modget {id}` e `modules {id, modules}` (vale para mundos fechados: lê e grava o `world.json`). Jogadores na rede
veem só o mundo aberto.

### Ficha de D&D: visual (dez/2026, estilo de ficha em lista)

- Desenho: `docs/superpowers/specs/2026-12-15-ficha-dnd-foundry-design.md`; plano: `docs/superpowers/plans/2026-12-15-ficha-dnd-foundry.md`.
- Raiz `.dsx` (personagem e monstro, `.dsx.mon`) com todo o CSS em `web/dnd-sheet.css`, dentro de `body.sys-dnd :is(.win, .dlg) { … }`
  (aninhamento CSS) para vencer as regras genéricas do `dnd-grimorio.css`. O `.dsheet` antigo e as regras de ficha do Grimório
  não valem mais para a ficha (o Grimório continua no HUD, compêndio, assistente e diálogos).
- Estrutura: `headHTML` (faixa vermelha, nome, linha da classe com `classLine`, descansos, XP, medalhão do nível), `statsHTML`
  (bandeirolas dos atributos), `colHTML` (coluna escura: retrato, CA no escudo com os testes contra a morte — vivos só com 0 PV —,
  losangos, PV, Dados de Vida e favoritos) e as abas na borda direita: `det` (Detalhes, padrão), `acoes`, `magias`, `inv`, `tracos`,
  `bio`, `cfg`. Listas em `.dsx-tbl` (colunas em `--cols`, linhas `.tr`, texto aberto em `.desc`), cartões `card()`, campos `.dsx-fld`.
- Modo escuro/claro por jogador em `localStorage['lvtt.dnd.sheetMode']` (padrão escuro; classe `.dsx.dark`/`.dsx.light`, cores em
  variáveis `--p`, `--card`, `--ink`, `--num`…). O botão `smode` funciona até em ficha só de leitura (`sheets.js`).
- Aba Magias: um grimório (`.dsx-book`) por classe conjuradora, com os próprios números e espaços (o de Pacto só no do bruxo, em roxo), e
  "Outras" para talentos/espécie; `spellBooks` (puro, testado) separa. Com mais de um grupo, a barra `.dsx-bks` filtra (`w.spBook`). Dois conjuradores
  comuns dividem os mesmos espaços, que ganham um cartão próprio no topo.
- Favoritos: `data.fav` (até 8 chaves `atk:<id>`, `act:<id>`, `res:<id>`, `sp:<id da magia na ficha>`, `it:<id ou nome>`). Linhas com
  `data-fk` ganham a estrela (`data-act="fav"`, só para quem controla a ficha); `favHTML` monta a lista da coluna (sem favoritos =
  sugestão esmaecida). O que foi apagado some sozinho (`resolveFavs`).
- Funções puras em `web/js/dnd-sheet-parts.js` (modo, XP, linha da classe, favoritos, ícone do item), testadas em
  `tests/web/dnd-sheet-parts.test.mjs`. Janela estreita: `@container (max-width: 720px)`.

### Ficha de D&D: edição manual (estilo Roll20)

"+ Personagem" pergunta (`newDndChar` em `dnd-sheet.js`): assistente (`openBuilder`) ou **ficha em branco** (`data.manual = true`,
sem botão do assistente; abre já no modo de edição). Botão **Editar ficha** (`w.edit`, em qualquer ficha): cada número vira campo.
Valores manuais ficam em `data.ovr` (`pb`, `ac`, `init`, `speed`, `hpMax`, `pp`, `save.<ab>`, `skill.<id>`, `dc`, `atk`,
`castAb`, `slots.<círculo>`); vazio/`null` = calculado. O `derive` aplica por cima e guarda o automático em `D.auto`
(e `saves[k].auto`, `skills[k].auto`, `casting[i].dcAuto/atkAuto`) para o placeholder do campo (`ovIn`). Classe pode ser texto livre
(`classes[i].cls` = id se bater com `CLASS_PT`, senão o texto) com `classes[i].hd` (dado de vida manual); `castAb` cria uma
conjuração `manual` quando nenhuma classe conhecida conjura. Ataques/recursos personalizados e itens (nome, peso, notas) ficam
editáveis na linha no modo de edição.

### Combate / ordem de turno (D&D)

`S.world.combat = {active, round, list:[{id, token, scene, acted, init, dex}], cur, turn}`; `cur` é o `id` da entrada da vez.
Ordem: iniciativa desc (sem valor = −99), depois DES desc, depois `id` asc — igual no servidor e no cliente (`dndOrder`).
Ops: `combat.set` (Mestre), `combat.acted`, `combat.init {id, init, dex}` (Mestre ou dono do token),
`combat.turn` (Mestre: `{dir:±1}` ou `{cur, round}`; jogador: só `{from: cur}` quando é o dono de quem está na vez).
Mortos (condição `dead`) são pulados. Efeitos de início de turno rodam no cliente do Mestre (`onCombatTurn` em `dnd.js`).

### Características ativáveis (HUD → Recursos e ficha → Habilidades)

`featureDefs` (`dnd.js`) lê o texto das características de classe (até o nível), subclasse e espécie e guarda as que se
**usam**: ação, ação bônus, reação ou usos limitados (bônus de proficiência, uma vez por descanso). Detecta custo
(Foco/Ki, Feitiçaria, Canalizar Divindade, Inspiração; `alt` = custo opcional), PV temporários e golpes desarmados.
Sub-entradas "Nome. texto" viram botões próprios (Flurry of Blows dentro de Monk's Focus); as de algo já tratado
(`SKIP_FEAT`) ficam de fora, menos Canalizar Divindade e Foco (`SUB_OK`). Usos limitados viram recurso `f_<chave>` em
`D.res` (os descansos já zeram). `classActions` junta tudo; o clique vai para `useFeature` (`dnd-sheet.js`), que gasta,
aplica e manda o cartão `meta.dnd.featCard` (só a chave — o texto é montado em cada cliente).
Dados de Energia Psiônica (Guerreiro Psíquico / Lâmina da Alma): recurso `psi` (`psiDice`, tabela fixa por nível; recupera 1 no
descanso curto). Ataque com arma do Guerreiro Psíquico leva `meta.dnd.psi` e o cartão mostra "Golpe Psíquico" (`psiStrike`);
o dano sai com `psiFor` = id do ataque (uma vez por ataque). No HUD, Psionic Strike usa o último ataque que acertou (`psiStrikeLast`).

### Multiclasse e escolhas de classe (`dnd-multi.js` + `dnd-choices.js`)

- `dnd-multi.js` é puro e testado (`tests/web/dnd-multi.test.mjs`): proficiências (`classProfs`: a primeira classe dá tudo, as outras só a tabela
  `MULTI`), pré-requisitos (`multiMissing`), truques/magias por classe (`spellNeeds`, com Cavaleiro Arcano e Trapaceiro Arcano) e
  `classNeeds(data, mods)`: compara o que cada classe dá com o que a ficha tem. **Escolha nova de classe = uma linha ali + um teste.**
- `dnd-choices.js` tem as janelas (`askNeeds`), chamadas no fim do `levelUp` e pelo aviso "Escolhas pendentes" da ficha (`needsHTML`; só em ficha
  `built` e para quem a controla). "Ignorar" grava `data.skipNeeds` (assinatura): o aviso volta se as pendências mudarem.
- Invocações e metamagias ficam em `data.custom` com `k: 'invocation' | 'metamagic'`; perícia da multiclasse em `classes[i].mcSkill`; estilos de
  luta além do primeiro em `data.styles` (use `hasStyle`). `INVO_SPELL` = magias à vontade das invocações; Pacto da Lâmina usa
  `data.pactWeapon` (Carisma no ataque). `tools/dnd-import/invocations-fix.js` refaz a lista de invocações do `srd.json`.

### Magias de subclasse (`dnd-subspells.js`)

- Puro e testado (`tests/web/dnd-subspells.test.mjs`). `subSpells` lê a lista do texto da subclasse (SRD ou `books.json`) e deduz o nível de classe pelo
  círculo; `syncSubSpells` põe na ficha as que faltam (`{always: true, sub: "<classe>:<subclasse>[:<terreno>]"}`, fora do limite de preparadas) e tira as
  que não valem mais. Roda ao abrir a ficha (`putSubSpells`) e no `askNeeds`. `data.subGot` = o que já foi dado (removida à mão não volta).
- Círculo da Terra: `classes[i].land`, escolhido no bloco da classe na aba Magias. Bruxo de 2014: a lista do patrono só amplia opções, nada entra sozinho.
- Subclasse cujo texto se perdeu no OCR usa o campo `spells`/`lands` no `books.json`, gravado por `node data/dnd/subclasses-magias.cjs` (fora do git;
  rode de novo depois de `rev-apply`/`post-fix`).

### Efeitos ativos (`dnd-effects.js` + `dnd-efx.js`)

- Desenho: `docs/superpowers/specs/2026-12-15-efeitos-dnd-design.md`. Efeito = `actor.data.efx[<k>] = {k, n, by, conc, cid, rounds, left, last, ent,
  at, cond, ko, guard, once, m}` (removido = `null`); `m` são os modificadores (CA, deslocamento, dano, resistência, vantagem, dados extras…).
- `dnd-effects.js` é puro e testado (`tests/web/dnd-effects.test.mjs`): catálogo `spellEffect` (por id da magia), `weaponCantrip` (Booming Blade,
  Green-Flame Blade, True Strike 2024), `featureEffect` (Fúria, Bladesong…), `sumMods`, duração (`startTimer`/`tick`), `staleEffects` e
  `describe`. **Magia nova com efeito = uma entrada no catálogo + um teste.** `derive`/`deriveMon` somam tudo em `D.M`, também sobre valores manuais.
- `dnd-efx.js` é a mesa: grava e remove, janelas de escolha, etiquetas (HUD, ficha, token) e reações. Só um cliente age: o Mestre conectado de menor id
  (sem Mestre, o dono no próprio ator). Alvo que não é de quem conjurou vai em `meta.dnd.efx` e o Mestre aplica. `onhit` (ataque) e `onfail`
  (salvaguarda) levam o efeito até o alvo. Movimento: evento `tokenMove` do `net.js`; `force` (Alt do Mestre) não dispara.
- A Fúria vale pelo efeito ou pela condição `raging` posta à mão (`isRaging`).

### Golpes ao acertar e recursos de subclasse (`dnd-riders.js`)

`subclassRes` cria os recursos próprios (Dados de Superioridade, Disparo Arcano, Poder de Gigante, Golpe Pavoroso, Choque
Arcano, Proteção Arcana). `hitRiders(a, D, ctx)` lista os golpes que um ataque permite (ctx: arma/desarmado/magia,
corpo a corpo/distância, tipo de dano, em Fúria, Furtivo): Golpe Divino (2014 e 2024) e Golpes Radiantes, Golpe Psíquico,
Manobras, Disparos Arcanos, Poder de Gigante, Fúria Divina/Frenesi/Golpe Brutal, Golpe Abençoado, Matador de Colossos,
Golpe Pavoroso, Marca do Caçador/Hex em concentração, Golpe Atordoante, Golpe Astuto, Golpe Místico (invocação anotada
em características personalizadas) e Floreio de Lâmina. `rollAttack` guarda `meta.dnd.riders` + `ctx`; o cartão mostra
os botões (`riderButtons`) e `runRider` gasta, pede a opção, rola o dano (`rollDamage` com `tag`) e abre o cartão de
salvaguarda separado (o efeito; o dano extra vale sempre). "Uma vez por turno" usa `turnKey()` (rodada + vez no combate).
No HUD, as características equivalentes vão para o último ataque que acertou (`riderLast`).

## Dados que ficam fora do git (`data/`)

`data/` guarda a mesa salva, logins, uploads e conteúdo com direitos autorais — por isso está no `.gitignore`.
Para trabalhar em outra máquina com o mesmo conteúdo, copie manualmente (pendrive/nuvem) a pasta `data/` inteira, ou pelo menos:

- `data/dnd/books.json` — conteúdo dos livros de D&D (PHB/MM/DMG) importado pelos scripts de `tools/dnd-import`.
  Depois de importar (ou ao copiar um `books.json` antigo de outro PC), rode os consertos: `node tools/dnd-import/feat-fix.js`
  e `node tools/dnd-import/species-fix.js` — este remonta as espécies (raças) a partir das janelas sobrepostas do
  extrator antigo: descrição (`desc`), tipo/tamanho/deslocamento, traços separados e sublistas em `traits[].sub`
  (ex.: Darkflight do Worgen). Ele guarda os originais em `books.antes-species-fix.json` e sempre parte deles
  (rodar de novo dá o mesmo resultado). `--dry` só mostra o relatório; `--show=nome` imprime o texto de uma espécie.
  Por último, `node tools/dnd-import/text-fix.js`: refaz os parágrafos (quebras do OCR, hifenização), corrige palavras
  contra o vocabulário do SRD (acentos no lugar de letras, números, apóstrofos, maiúsculas, palavras coladas), tira
  rodapés de página e lixo de tabela. Ordem: feat-fix → species-fix → text-fix (o species-fix refaz as espécies a partir
  dos originais, então o text-fix vem depois). A exibição (`fmtText` em `dnd.js`) segue o 5etools: nome da entrada em
  negrito itálico, listas, títulos em caixa alta e "Rótulo:" em negrito.
  **Revisão dos textos (dez/2026):** o `books.json` atual já passou por uma revisão linha a linha do OCR
  (`tools/dnd-import/rev-split.js` → `data/dnd/revisao/chunk-NNN` → correções em `fix-NNN.json` → `rev-apply.js`).
  O `rev-apply.js` sempre parte de `data/dnd/books.antes-revisao.json` e grava o `books.json` (+ `apply-report.json`;
  `--dry` só o relatório); `rev-status.js` mostra quais pedaços faltam. **Depois de todo `rev-apply`, rode
  `node tools/dnd-import/post-fix.js`** (idempotente; backup em `books.antes-post-fix.json`): recalcula a mecânica dos
  monstros (`m`: ataque/dano/CD/recarga e `area`) a partir do texto revisado, move para `actions` as ações que caíram em
  `traits`, separa imunidade a condição (`cimm`) da de dano, tira versões 2014 quebradas de monstros que o SRD tem, e nas
  magias separa a descrição que caiu na duração, corrige durações/nomes do OCR e preenche classes vazias. O relatório lista
  o que ainda precisa do livro (monstros sem ações, atributos quase todos 10, ND 0 suspeito). As magias dos livros de
  World of Warcraft e Heroes of Faerûn estão com as descrições desalinhadas dos nomes (só com o livro dá para refazer). **Não rode de novo** feat-fix, species-fix nem
  text-fix sobre o `books.json` revisado — eles partem de cópias antigas e desfariam a revisão.
- `data/dragonage/` — Dragon Age RPG. `txt/` tem o texto de cada livro (pdftotext -layout não; `pdftotext -enc UTF-8`, uma página
  por ``), e `node tools/da-import/build.js [--report]` gera `core.json` (históricos com a tabela de benefícios, classes e
  poderes por nível, focos, talentos, especializações, feitiços, façanhas, armas, armaduras, adversários) e `books.json`
  (os 7 livros página a página, para o leitor). Servidos em `/api/da/<nome>.json` (`sys_data` em `main.rs`). `--report` mostra
  o que foi extraído de cada parte para conferir.
- `data/assets/` — mapas, tokens e PDFs enviados (Cyberpunk etc.).
- `data/tables/`, `data/tables.json`, `data/library.json` — mesas salvas e biblioteca.

- `data/fx/jb2a/` — pacote gratuito de animações JB2A (~1,6 GB, 2.129 vídeos, CC BY-NC-SA 4.0), usado pelo D&D.
- `data/fx/lwfx/` — módulo Lancer Weapon FX do Foundry (macros, sons, sprites; ~20 MB). O repositório não publica
  licença: nunca no git, no exe nem no instalador. Inclui `jb2a_sequencer.js` (banco de nomes do JB2A, do repositório do JB2A).
- `data/sfx/psfx/` — sons do PSFX (~27 MB, 451 .ogg). **A licença proíbe redistribuir o pacote** (e qualquer uso para
  IA): nunca coloque esses arquivos no git, no exe nem no instalador — cada anfitrião baixa a sua cópia.

Sem `data/`, o servidor cria uma mesa vazia e o D&D usa só o SRD.

### Dragon Age RPG (sistema AGE)

Atores `achar` (personagem) e `aadv` (adversário; cada token ganha a sua cópia). Testes: `2d6+1d6+mod` — o servidor mantém a
ordem, então o 3º d6 é o Dado do Dragão (`ageDice`). Duplo num sucesso = PF iguais ao Dado do Dragão; a escolha vira outra
mensagem do chat `meta.da.k = "stunts"` apontando `for` para o cartão (`stuntsOf`), que redesenha (Golpe Poderoso/Letal
somam dados ao dano, Penetrar Armadura corta a armadura, Derrubar/Postura/Escudo de Mana viram condição, Tomar a Iniciativa
muda a iniciativa). Dano: dados + Força (Percepção nos arcos), metade sem treino no grupo, menos a Armadura (penetrante
ignora; Treinamento com Armaduras mestre ainda reduz à metade). Feitiço: gasta mana, 3d6 + Magia + foco da escola contra o NA;
resistência do alvo contra o poder de feitiço (`k.resist`). Condições do token em `CONDITIONS` (`da-data.js`); Defesa,
Postura e Ataque total acabam no início do turno do dono (`onCombatTurn`). Combate usa as mesmas ops do D&D (`combat.init`,
`combat.turn`). O CSS do HUD/combate do D&D vale para os dois (`body:is(.sys-dnd, .sys-da)`); o tema próprio é `body.sys-da`.

### Animações JB2A e sons PSFX (D&D)

Os pacotes não vão no exe nem no git: ficam em `data/fx/jb2a` (estrutura de `Library/` do repositório
`Jules-Bens-Aa/JB2A_DnD5e`) e `data/sfx/psfx` (estrutura de `library/` de `JimHPerry/psfx`). O anfitrião baixa pelos
botões em MESA → Módulos (ou na aba MÓDULOS da entrada). No servidor (`main.rs`, tabela `PACKS`):
`POST /api/pack/<nome>` usa o `curl.exe` do Windows para buscar a lista no GitHub e baixar o que falta (6 em paralelo);
`GET /api/pack/<nome>?list=1` devolve os arquivos instalados; `/packs/<nome>/<caminho>` entrega cada arquivo.
`web/js/dnd-fx.js` escolhe vídeo e som pelo evento do chat (pasta da magia → `Cantrip/Fire_Bolt/…` e
`cantrips/fire-bolt/…`; arma; ataque de criatura; cura; área; condição; características de classe pelo op `fx`
com `kind: "dnd:<id>"`) e desenha na camada do mapa (`drawDndFx`, chamado pelo `iso.js`). Os sons respeitam
"Sons dos efeitos" e o volume da aba MESA. Módulo `jb2a-dnd` liga/desliga.
O Cyberpunk RED usa o mesmo motor (`packFx`, exportado por `dnd-fx.js`): `cpr-jb2a.js` transforma cada efeito de
`cpr-fx.js` (shot, auto, shotgun, sniper, blade, grenade, net, crit, flatline…) em vídeos e sons; sem os pacotes, ou com
o módulo `jb2a-cpr` desligado, ficam as animações neon desenhadas pelo programa. Efeitos que só quem rolou conhece
(cura, lesão crítica, flatline) vão para todos com `cprFxAll` (op `fx` com `kind: "cpr:<tipo>"`).
No LANCER, `lancer-jb2a.js` classifica cada arma (`weaponClass`: nome, tipo, dano e alcance que a ficha manda em
`meta.atk.w`) — lâminas de energia viram espada laser (azul; as térmicas/de plasma ganham `hue` vermelho-laranja),
railgun, rajada, escopeta, feixe, arco elétrico, mísseis, artilharia, lança-chamas, Nexus, tech — e `iso.js` chama
`lancerPack`; quando os pacotes tocam, `attackFx` recebe `ghost` (só o texto ACERTOU/ERROU e o tremor). Lock On e
mech destruído também usam os pacotes.

### Lancer Weapon FX (macros do Foundry)

Pacote `lwfx` (`PACKS` em `main.rs`, várias pastas/extensões; caminhos com espaço viram `_`). `lwfx.js` acha a macro
da arma como o módulo: ID do LANCER pelo nome no compêndio (`mw_charged_blade`) → tabela `scripts/weaponEffects.js`;
sem ID, a heurística do módulo (tipo, dano, alcance). A macro roda num **Worker novo por execução** (`lwfx-worker.js`,
sem fetch/XHR/WebSocket/importScripts) com um Sequencer de mentira que grava o roteiro (arquivo, local, stretchTo,
moveTowards, delay, repeats, waitUntilFinished, escala, filtros, animateProperty…); `lwfx.js` toca o roteiro com
os mesmos tempos e desenha com `drawLwfx` (chamado pelo `iso.js`). Coordenadas do Foundry: 100 px por quadrado.
Também tocam Lock On (`LockOn`), Overcharge/Estabilizar (op `fx` com `kind: "lwfx:oc" | "lwfx:stab"`) e os resultados
de Estrutura/Superaquecimento (`meta.table` + `meta.tok` da rolagem). O servidor entrega os arquivos com CSP
`sandbox` e `nosniff`; os `.js` vão como `text/plain`. Módulo `lwfx` liga/desliga; tem preferência sobre `lancer-jb2a.js`. Sem eles, ou com o módulo `jb2a` desligado, ficam os 15 clipes embutidos em `web/fx/`.

## Build e execução

Toolchain: Rust **stable-x86_64-pc-windows-gnu**, sem MinGW nem Visual Studio. O `.cargo/config.toml` só define
`linker = "rust-lld"` com `-Clinker-flavor=ld.lld`: o rustc linka com o LLD da própria toolchain, **sem caminhos
absolutos** — o mesmo arquivo serve em qualquer PC. Fora do repositório, cada PC precisa de um `dlltool.exe` no PATH
(cópia do `llvm-ar.exe` do componente `llvm-tools` em `~/.cargo/bin`). Para preparar uma máquina nova
(o `release.sh` também roda isso sozinho se faltar o `dlltool`):

```bash
bash tools/setup-toolchain.sh
```

(Se a máquina usar a toolchain MSVC, o `config.toml` não se aplica e pode ser ignorado.)

```bash
cargo run -- --port 7790 --no-open --data data-teste   # servidor de desenvolvimento
```

Opções: `--port`, `--data PASTA`, `--no-open`, `--gm-password`, `--reset-logins`, `--join`.
O front-end é servido direto de `web/` — mudanças em JS/CSS só precisam de recarregar a página; mudanças em Rust precisam reiniciar.

### Release

`bash tools/release.sh` gera `OmniVTT.exe` e `OmniVTT-Setup.exe` na raiz (os .exe não vão para o git).
O instalador embute `target/release/OmniVTT.exe` via `include_bytes!`, então o servidor precisa ser compilado antes,
e é preciso `touch installer/src/setup.rs` para o cargo perceber que o .exe embutido mudou (o script já faz isso).

## Testes no navegador

- Preview: `.claude/launch.json` tem a configuração `omni-dev` (porta 7790, dados em `data-teste/`).
- Logins: o primeiro usuário vira Mestre. A identidade fica em `localStorage['lvtt.id']`, **compartilhada entre abas** —
  para testar como jogador em outra aba, troque temporariamente o `lvtt.id` e depois restaure o do Mestre.
- Módulos ES podem ser acessados no console com `await import('/js/net.js')` etc. (estado em `S`).
- Com o painel do navegador oculto o viewport fica 0×0 e o `requestAnimationFrame` não roda: redimensione a janela
  ou tire um screenshot para forçar um quadro.
- Verifique JS com `node --check` (copie para um `.mjs` temporário se o arquivo usar `import`).

## Dicas de edição

- Heredocs e `node -e` no shell corrompem barras invertidas de regex: para patches grandes, escreva um script `.js`
  num arquivo e rode com `node`, ou use as ferramentas de edição direto.
- Mantenha o estilo existente: funções curtas, HTML gerado com template strings, ícones de `dnd-icons.js` (`I.xxx`).

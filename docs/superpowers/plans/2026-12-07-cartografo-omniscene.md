# Integração com o Cartógrafo (.omniscene v1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Importar cenas `.omniscene` do Cartógrafo (rota `POST /api/import/omniscene`, botão na aba Cenas e modo embutido por iframe + postMessage), conforme o contrato.

**Architecture:** Validação e montagem da cena num módulo puro `src/omniscene.rs` (testado com `cargo test`); `main.rs` só faz a rota fina (autoriza, grava o asset, insere, transmite separado Mestre/Jogadores). Front: `web/js/omniscene.js` (importar arquivo e modo embutido), ganchos em `ui.js`.

**Tech Stack:** Rust (axum 0.7, base64 0.22 — já no Cargo.lock), JS ES modules.

**Spec:** contrato `C:\Users\APS\Downloads\CONTRATO-INTEGRACAO-CARTOGRAFO-OMNIVTT.pdf` (registrado em `docs/contracts/omniscene-v1.md`) + as decisões aprovadas na conversa: ids de parede novos; validação extra (imagem ≤ 8192 px, nome ≤ 80, visão/clima objeto ≤ 1000 caracteres como `scene.update`); credenciais do Mestre só em memória; endereço do Cartógrafo nas Configurações (por computador).

## Global Constraints

- Corpo máximo 80 MB. MIME: image/webp | image/png | image/jpeg, conferido pelos bytes mágicos.
- `w,h` 4..=100; paredes por `map::clean_wall` (máx. `MAX_WALLS` 1500); `img.cell > 0`, `x,y ≥ 0` finitos.
- Autorização: mesa com logins → `X-Omni-Account` + `X-Omni-Password` de um Mestre; sem logins → loopback ou `X-Omni-Gm-Password` == `--gm-password`.
- Broadcast: `scene.create` com `scene_value(sc, true)` para `Aud::Gm` e `scene_value(sc, false)` para `Aud::Players`; `dirty = true`.
- Mensagens em pt-BR; erros `{"error": "..."}` com 400/401/403/415.

## Review Focus

- Jogador nunca recebe porta secreta como porta nem parede invisível (broadcast e snapshot).
- Mensagem `postMessage` de origem diferente do endereço configurado é ignorada.
- Mesa com logins: o Mestre que entrou com senha importa pelo próprio Omni sem digitar de novo.
- Arquivo `.json` antigo (exportado pela aba Cenas) continua importando como antes.
- Cena importada abre com a grade alinhada, sem disparar a calibração.

---

### Task 1: `src/omniscene.rs` — autorização e montagem (TDD)
- Produces: `authorize(w: &World, gm_password: Option<&str>, h: &Hdr, loopback: bool) -> Result<(), (u16, String)>` (`Hdr {account, password, gm_password}`); `build(body: &Value) -> Result<Built, (u16, String)>` com `Built { scene: Scene, bytes: Vec<u8>, ext: &'static str, warnings: Vec<String> }` (scene sem `img.url`; a rota completa); `World::insert_imported_scene(sc) -> (Value, Value)`.
- Testes (antes do código): importação válida com PNG pequeno e os 4 tipos (wall/door/secret/window) + invisible; visão do jogador (secret → wall, invisible some); 400 formato/versão; 400 base64 inválido; 400 bytes ≠ MIME; 415 MIME; 400 parede fora/curta; 400 > 1500 paredes; 401 senha errada; 403 conta de jogador; 403 sem login fora do loopback; ok com senha de Mestre; ok loopback.

### Task 2: rota `POST /api/import/omniscene`
- `main.rs`: rota com `DefaultBodyLimit::max(80 MB)`, handler fino; grava `data/assets/<id>.<ext>`; casts separados; `dirty`. Verificar com curl: 200 (+ cena no mundo), 415, 400.

### Task 3: importar `.omniscene` na aba Cenas
- `web/js/omniscene.js`: `importSceneFile(file)` → `.omniscene` vai para a rota com `authHeaders()` (de `net.js`, credenciais da entrada em memória), senão `scene.create` como hoje. Botão "⇩ Importar cena" na aba Cenas; o diálogo de nova cena aceita `.json,.omniscene`. Sem `mapcfg:pending`.

### Task 4: modo embutido
- Configurações (tela inicial): campo "Endereço do Cartógrafo" (`lvtt.cartografo`). Aba Cenas: "🗺 Abrir Cartógrafo" abre janela com `<iframe src="URL?embed=omnivtt&theme=noiteindigo">`. Listener `message`: só aceita `event.origin` == origem da URL; `cartografo:export-omniscene` → POST → responde `omnivtt:import-result {requestId, ok, sceneId, name | error}` para `event.source` com `targetOrigin` = origem.
- Verificar no navegador com uma página falsa de Cartógrafo (mesma porta? origem diferente: servida de outra porta) mandando a mensagem.

### Task 5: documentação, revisão e release
- `docs/contracts/omniscene-v1.md`, `CLAUDE.md`; revisão final; push; `bash tools/release.sh`.

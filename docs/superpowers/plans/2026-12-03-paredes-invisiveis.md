# Paredes invisíveis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Paredes deixam de ser desenhadas para os jogadores (e para o Mestre fora da ferramenta W), com opção por cena para mostrá-las.

**Architecture:** Campo `Scene.walls_vis` no servidor (gravado via `scene.update`); no cliente, `wallsVisible()` em `web/js/walls.js` (puro, testável) decide se `drawWalls` (iso.js) desenha os trechos; os ícones de porta continuam sempre.

**Tech Stack:** Rust (serde), JS ES modules, `node --test`, `cargo test`.

**Spec:** `docs/superpowers/specs/2026-12-03-paredes-invisiveis-design.md`

## Global Constraints

- Bloqueio de movimento/visão, portas, gatilhos e os dados mandados ao jogador não mudam.
- `walls_vis` padrão `false`; só o Mestre muda. Texto em pt-BR.

## Review Focus

- Porta secreta fechada para o jogador: não pode aparecer nem como ícone (o servidor já a manda como parede comum, `door: none`).
- Mestre fora da ferramenta W precisa continuar conseguindo abrir/trancar portas pelo ícone.
- Cena antiga sem o campo carrega com `walls_vis = false`.

---

### Task 1: `walls_vis` na cena

**Files:** Modify `src/world.rs` (struct `Scene`, os literais de `Scene`, `scene.update`); Test: `src/world.rs` `mod tests`.

**Interfaces:** Produces: `Scene.walls_vis: bool` serializado como `walls_vis` (omitido quando `false`); `scene.update {patch:{walls_vis: bool}}` (Mestre) e broadcast `scene.update` com `patch.walls_vis`.

- [ ] **Step 1:** teste `walls_vis_liga_e_desliga`: `World::new()`, Mestre manda `scene.update {id: active, patch:{walls_vis:true}}` → `w.scenes[active].walls_vis == true`; jogador mandando o mesmo → `Err`; JSON de cena sem o campo desserializa com `false`.
- [ ] **Step 2:** `rtk cargo test walls_vis` → FAIL (campo não existe).
- [ ] **Step 3:** campo com `#[serde(default, skip_serializing_if = "std::ops::Not::not")]`; literais com `walls_vis: false`; em `scene.update`, `if let Some(b) = m["patch"]["walls_vis"].as_bool()`.
- [ ] **Step 4:** `rtk cargo test` → todos passam. Commit `Cena: opção walls_vis (jogadores veem as paredes)`.

### Task 2: esconder as paredes no cliente

**Files:** Create `web/js/walls.js`, `tests/web/walls.test.mjs`; Modify `web/js/iso.js` (`drawWalls`), `web/js/mapx.js` (`wallPanel`: botão), `CLAUDE.md`.

**Interfaces:** Consumes: `sc.walls_vis` (Task 1). Produces: `wallsVisible(sc, gm: boolean, tool: string) -> boolean` = `sc?.walls_vis === true || (gm && tool === 'wall')`.

- [ ] **Step 1:** testes: jogador sem opção → false; jogador com `walls_vis` → true; Mestre com `tool 'wall'` → true; Mestre com `tool 'select'` → false; `sc` nulo → false.
- [ ] **Step 2:** `node --test "tests/web/*.test.mjs"` → FAIL (módulo não existe).
- [ ] **Step 3:** `walls.js`; em `drawWalls`, os trechos só são desenhados se `wallsVisible(sc, isGM(), V.tool)`; o bloco dos ícones de porta continua (para o Mestre, inclusive porta secreta). Barra de paredes: botão `👁` (`data-wx="plvis"`, `class on` quando ligado, título "Jogadores veem as paredes nesta cena") que manda `scene.update {walls_vis: !atual}`; a dica da barra explica que fora da ferramenta as paredes ficam escondidas.
- [ ] **Step 4:** testes passam; no navegador (cena com paredes e porta): Mestre com W vê tudo; com V só o ícone da porta; jogador simulado só o ícone; ligar 👁 faz o jogador ver as paredes; clique no ícone abre a porta fora da ferramenta.
- [ ] **Step 5:** `CLAUDE.md` (seção Mapa vivo) e commit `Paredes invisíveis como no Foundry`; push; `bash tools/release.sh`.

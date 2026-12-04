# Configurar mapa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Painel "🗺 Configurar mapa" com campos ao vivo, calibração da grade por uma caixa sobre um quadrado da imagem, ajuste fino e limite de 100×100.

**Architecture:** Cálculos puros em `web/js/mapcal.js` (testados); painel `#mapcfg` em `web/js/mapx.js`; modo de calibração (arrastar uma caixa) em `web/js/iso.js` via `V.calib`; servidor só sobe `MAX_MAP`. Formato `Scene.img = {url, cell, x, y}` não muda.

**Tech Stack:** Rust, JS ES modules, `node --test`, `cargo test`.

**Spec:** `docs/superpowers/specs/2026-12-04-configurar-mapa-design.md`

## Global Constraints

- `MAX_MAP = 100`. Ponto da imagem: `px = u·cell + x` (u em quadrados); `cell = 0` = esticar, quadrado efetivo `imgW / w`.
- `scene.update {img}` com espera de ~150 ms entre mudanças; `scene.resize` só em "Aplicar tamanho", "Encaixar na imagem" ou após calibrar.
- Só o Mestre; textos pt-BR; painel na marca (tokens de `brand.css`, id na lista de janelas da marca).

## Review Focus

- Cena sem imagem: o painel mostra só largura/altura e "Enviar imagem"; calibrar fica desabilitado.
- Imagem ainda carregando (tamanho desconhecido): "Encaixar" e calibrar esperam a imagem (mensagem), sem calcular com 0.
- Caixa minúscula ou feita sem querer (clique sem arrastar): nada muda e aparece um aviso.
- Redimensionar para menor com tokens/paredes fora: o servidor já recorta tokens; paredes fora do mapa são descartadas por `migrate_walls`? (verificar no navegador e anotar).
- Outro jogador conectado vê a mudança de grade ao vivo, sem recarregar.

---

### Task 1: limite de 100 quadrados

**Files:** Modify `src/world.rs:10` e o diálogo/editor que limitam a 64 (`web/js/ui.js` campos `max="64"` e `clamp(..., 4, 64)`). Test: `src/world.rs` `mod tests`.

- [ ] **Step 1:** teste `mapa_ate_100`: Mestre `scene.resize {w:100,h:100}` → 100×100 e `cells.len()==10000`; `{w:150}` → 100.
- [ ] **Step 2:** `rtk cargo test mapa_ate_100` → FAIL (fica 64).
- [ ] **Step 3:** `MAX_MAP = 100`; no front, todo `64` de dimensão de cena vira `100` (diálogo de nova cena e editor).
- [ ] **Step 4:** `rtk cargo test` → passa. Commit `Mapa: até 100×100 quadrados`.

### Task 2: cálculos da grade (`mapcal.js`)

**Files:** Create `web/js/mapcal.js`, `tests/web/mapcal.test.mjs`.

**Interfaces:** Produces:
- `cellPx(img, w, imgW) -> number` — `img.cell > 0 ? img.cell : imgW / w`.
- `fitDims(imgW, imgH, cell, x, y, max = 100) -> {w, h}` — `floor((imgW − x)/cell + 0.01)`, idem altura, limitados a `[4, max]`.
- `calibrate(img, w, box, imgW, imgH, max = 100) -> {cell, x, y, w, h} | null` — `box = {u1, v1, u2, v2}` em quadrados; lado em px = média de `|u2−u1|` e `|v2−v1|` vezes `cellPx`; `null` se o lado < 4 px; `cell` arredondado a 0,01; `x = px₁ mod cell` (positivo), idem `y`; `w,h` por `fitDims`.

- [ ] **Step 1:** testes (imagem 1500×1000 com grade de 50 px):
  - esticada (`cell 0`, `w 24` → quadrado efetivo 62,5): caixa `{u1:1.6, v1:0.8, u2:2.4, v2:1.6}` → `{cell:50, x:0, y:0, w:30, h:20}`;
  - grade com deslocamento 12,7 (caixa sobre os px 112–162 × 57–107, `img {cell:50, x:0, y:0}`) → `{cell:50, x:12, y:7, w:29, h:19}`;
  - limite: imagem 6000×300, quadrado 50 → `w:100`;
  - caixa minúscula (lado 2 px) → `null`;
  - `fitDims(1000, 800, 40, 0, 0)` → `{w:25, h:20}`.
- [ ] **Step 2:** `node --test "tests/web/*.test.mjs"` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar `mapcal.js` (sem DOM).
- [ ] **Step 4:** testes passam; eslint limpo. Commit `Mapa: cálculos de calibração da grade`.

### Task 3: painel "Configurar mapa" e modo de calibração

**Files:** Modify `web/js/mapx.js` (painel `#mapcfg`, abre por evento `mapcfg`), `web/js/iso.js` (`V.calib`: arraste desenha caixa, soltar chama `V.calib.done(box)`; Esc cancela; exportar `mapImgInfo` já existe), `web/js/ui.js` (editor: botão "🗺 Configurar mapa" no topo e remover o bloco IMAGEM DE MAPA; aba CENAS: botão por cena; diálogo de nova cena: após criar com imagem, emitir `mapcfg` com a cena nova e `calib: true`), `web/brand.css` (`#mapcfg` nas listas de janelas da marca).

**Interfaces:** Consumes: `cellPx`, `fitDims`, `calibrate` (Task 2); `mapImgInfo(url) -> {ready, w, h}` (iso.js). Produces: `emit('mapcfg', {scene, calib?: boolean})`; `V.calib = {done(box)} | null`.

- [ ] **Step 1:** painel: imagem (Enviar/Trocar/Remover), Quadrado (px) com −/+ , Desloc. X/Y com ←/→ e ↑/↓ (Shift = 0,25), Largura/Altura + "Aplicar tamanho", "Encaixar na imagem", "🎯 Calibrar grade" e dica curta; mudanças de img com espera de 150 ms.
- [ ] **Step 2:** calibração: botão arma `V.calib`; cursor em cruz; arraste desenha caixa tracejada turquesa; soltar → `calibrate(...)`; `null` → aviso "Arraste em volta de um quadrado do mapa"; senão `scene.update {img}` + `scene.resize {w,h}` e aviso "Grade calibrada: 30 × 20 quadrados de 50 px".
- [ ] **Step 3:** no navegador (cena criada com um PNG de grade conhecida, 1500×1000, 50 px, deslocada 12,7): calibrar arrastando sobre um quadrado → grade encaixa (linhas da imagem sob as da grade); setas ajustam; "Encaixar" recalcula; cena sem imagem; clique sem arrastar; jogador simulado vê a mudança ao vivo. eslint limpo.
- [ ] **Step 4:** Commit `Configurar mapa: painel ao vivo e calibração da grade`.

### Task 4: documentação, revisão e release

- [ ] `CLAUDE.md` (seção "Configurar mapa"); revisão final por revisor novo; corrigir Critical/Important com checagem antes/depois; `git push`; `bash tools/release.sh`.

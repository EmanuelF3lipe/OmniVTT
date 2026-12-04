// Paredes invisíveis (como no Foundry): os trechos de parede só são desenhados para o Mestre com a ferramenta
// de paredes (W) ativa, ou para todos quando a cena liga "Jogadores veem as paredes" (Scene.walls_vis).
// Os ícones de porta são desenhados sempre (iso.js, drawWalls). Testado em tests/web/walls.test.mjs.
export const wallsVisible = (sc, gm, tool) => !!sc && (sc.walls_vis === true || (gm && tool === 'wall'));

# Paredes invisíveis (como no Foundry) — desenho curto

Data: 2026-12-03 · Projeto 1 de 4 da rodada "Omni mais funcional" (campanha de Cyberpunk, 6–7 jogadores pelo Radmin).

**Intenção:** o mapa com imagem já mostra onde estão as paredes; os blocos desenhados por cima poluem a mesa. No Foundry
as paredes não aparecem para os jogadores — só os ícones de porta. O dono pediu o mesmo.

**Metas**
- Jogadores não veem paredes, janelas nem portas secretas desenhadas; continuam bloqueando movimento e visão igual.
  Das portas, só o ícone 🚪 (abrir/fechar).
- Mestre vê as paredes só com a ferramenta de paredes ativa (W), como a camada de paredes do Foundry; fora dela, só os
  ícones de porta (inclusive o da porta secreta, para ele poder abrir).
- Opção por cena "Jogadores veem as paredes" (`Scene.walls_vis`, padrão desligado) na barra de paredes, para cenas
  montadas só com blocos, sem imagem. Ligada, todos veem as paredes como hoje.

**Não-metas:** mudar bloqueio, visão, portas, gatilhos, o formato das paredes ou o que o servidor manda ao jogador.

**Abordagens:** (1) seguir o Foundry — *escolhida pelo dono*; (2) paredes fracas para os jogadores — ainda polui o mapa
com imagem; (3) esconder também do Mestre ao editar — impossível traçar.

**Como:** campo `walls_vis: bool` na cena (serde default, `scene.update` só do Mestre); no cliente, um predicado
`wallsVisible(sc, gm, tool)` decide se os trechos são desenhados; os ícones de porta são sempre desenhados.

**Com o construtor:** o ícone e o texto do botão na barra; testes.

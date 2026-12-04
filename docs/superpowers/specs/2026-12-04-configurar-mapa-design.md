# Configurar mapa (grade ajustável sobre a imagem) — desenho

Data: 2026-12-04 · Projeto 2 de 4 da rodada "Omni mais funcional" (Cyberpunk, 6–7 jogadores pelo Radmin).

## Intenção

Às vezes o Mestre monta o mapa no editor, às vezes envia um PNG pronto. Depois de importar, ajustar a grade sobre a
imagem é escondido (fim do painel "Editor de mapa") e na tentativa e erro com números; o cálculo de "quantos quadrados
tem a imagem" só existe na criação da cena; e o mapa é limitado a 64×64 quadrados. O dono quer **a grade ajustável** com
facilidade, como no Foundry e no Roll20.

## Metas

1. Painel próprio **"🗺 Configurar mapa"** (Mestre), não modal — o mapa continua visível e tudo aparece **ao vivo**:
   imagem (trocar/remover), quadrado em pixels da imagem, deslocamento X/Y, largura/altura da cena em quadrados.
2. **Calibrar grade:** o Mestre arrasta uma caixa em volta de **um quadrado** desenhado na imagem; o Omni calcula o
   tamanho do quadrado, o deslocamento e quantos quadrados a imagem tem, e aplica.
3. Ajuste fino: setas que empurram o deslocamento (±1 px; Shift ±0,25 px) e o tamanho do quadrado (±1 px; Shift ±0,25).
4. Botão **"Encaixar na imagem"**: recalcula largura/altura a partir do tamanho da imagem, do quadrado e do deslocamento.
5. Ao criar uma cena com imagem, o painel abre sozinho já com a calibração armada.
6. Limite do mapa sobe de **64 para 100** quadrados por lado.

## Não-metas

- Mover/esticar a imagem à mão (abordagem 2, descartada).
- Mudar o editor de terreno/objetos, paredes, névoa ou tokens. Mapas maiores que 100×100.

## Anti-metas

- Calibração que deixa o mapa "quase" encaixado: o cálculo usa a caixa desenhada sobre a imagem real e aceita frações.
- Travar a mesa: redimensionar a cena (que refaz as células) não pode disparar a cada tecla.

## Abordagens

1. **Configurar mapa + calibrar pela caixa + campos ao vivo** — *escolhida pelo dono.*
2. Esticar/arrastar a imagem sob a grade — intuitivo, impreciso com mapas que já têm grade.
3. Só mover os campos e calcular sozinho — rápido de fazer, continua tentativa e erro.

## Como (decidido)

- Hoje a imagem é `Scene.img = {url, cell, x, y}`: `cell` = pixels de um quadrado na imagem (0 = esticar na largura),
  `x/y` = deslocamento em pixels até o canto da grade. Ponto da imagem `px = u·cell + x` (u em quadrados). Nada muda no formato.
- Funções puras em `web/js/mapcal.js` (testadas com `node --test`):
  - `calibrate(img, box, imgW, imgH, max)`: `box` em coordenadas do mapa (quadrados) desenhada sobre um quadrado da
    imagem → `{cell, x, y, w, h}`; `cell` = média do lado da caixa em pixels da imagem; `x = px₁ mod cell`; `w,h` = quadrados
    inteiros que cabem a partir do deslocamento, limitados a `max`.
  - `fitDims(imgW, imgH, cell, x, y, max)` → `{w, h}`.
  - Com `cell = 0` (esticar), o quadrado efetivo é `imgW / w`.
- Mudanças de quadrado/deslocamento vão por `scene.update {img}` com espera curta (~150 ms) entre teclas; largura/altura
  por `scene.resize` só ao clicar "Aplicar tamanho" ou "Encaixar na imagem" (ou após calibrar).
- Abrir o painel: botão "🗺 Configurar mapa" no topo do "Editor de mapa" (tecla M) e em cada cena da aba CENAS. Os campos
  de imagem que ficavam no fim do editor saem de lá.
- Calibrar: modo do mapa em que o arraste desenha uma caixa (prévia tracejada turquesa); Esc cancela; soltar aplica.
- Servidor: `MAX_MAP = 100`; nada mais muda.

## Com o construtor

- Posição e visual do painel (marca Noite índigo), textos, o desenho da caixa de calibração.
- Imagens muito grandes já são reduzidas a 2.600 px no lado maior para desenhar; com mapas de 100 quadrados isso pode
  deixar a imagem menos nítida — aceitável nesta rodada.

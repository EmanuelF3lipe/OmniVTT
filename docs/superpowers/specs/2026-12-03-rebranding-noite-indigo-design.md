# Rebranding "Noite índigo" — desenho

Data: 2026-12-03 · Projeto: Omni VTT (servidor Rust/axum + front-end JS puro em `web/`)

## Intenção e o porquê

Quem abre o Omni deve sentir que está **prestes a desbravar um universo novo** — perto de viver histórias e personagens
novos. Hoje o dono acha o visual "parado, monótono": a tela inicial é branco-e-azul de escritório e a mesa é um
azul-marinho chapado com vermelho. A marca nova junta duas ideias que ele escolheu nos esboços: o **mapa estelar**
(cada mundo é uma estrela; campanhas do mesmo sistema formam constelações) e o **portal** (o losango do logo aceso;
entrar num mundo é atravessá-lo), na paleta **Noite índigo**.

## Metas

1. Tela inicial nova: um céu índigo vivo onde os mundos são estrelas, a estrela escolhida vira portal, e "Atravessar"
   leva ao mundo com uma travessia curta.
2. Dentro da mesa, a marca aparece **nas partes comuns a todos os sistemas** (decisão do dono, opção "a"): o céu
   estrelado em volta do mapa, a barra de cima com o logo, a travessia e as janelas da mesa (Diretor, paredes, gatilhos,
   música, atalhos, mostrar, pausa, avisos). Fichas, chat, HUD e painéis continuam com a cara de cada sistema.
3. Logo, ícone do programa/instalador e favicon refeitos no losango-portal turquesa.
4. Uma paleta central (variáveis CSS) da qual a estrutura toda depende — trocar a cor da marca no futuro é mexer num lugar.

## Não-metas

- Refazer os temas próprios dos sistemas (`body.sys-cpr`, `sys-da`, `sys-dnd`, `sys-lancer`, `sys-so`, `theme-cosmic`).
  Eles continuam por cima da marca e seguem como estão. Só se ajusta o que quebrar por causa da troca de variáveis.
- Mudar regras, fichas, HUDs de sistema, mapas, efeitos de combate.
- Telas novas de funcionalidade (nada de "última sessão" se o dado não existir — ver abaixo).

## Anti-metas (falharia mesmo "funcionando")

- Movimento demais: tudo piscando, cada cartão animando. O céu se move **devagar**; o portal **respira**; a travessia é
  **um** momento. Nada mais anima sozinho.
- Perder legibilidade da mesa durante o jogo (chat, fichas, números) por causa de brilho, transparência ou fonte decorativa.
- Depender de internet: o Omni roda em LAN/offline. Nenhuma fonte, imagem ou script de CDN.
- Apagar a personalidade dos sistemas (o neon do Cyberpunk, o pergaminho do Dragon Age).
- Deixar "cores velhas" escapando (vermelho `#e0483a`, azul de escritório) em cantos da estrutura.

## Restrições

- Front-end sem bundler: `web/style.css` (~2.450 linhas, ~2.000 cores hexadecimais escritas à mão, ~1.570 usos de `var(--…)`),
  módulos ES em `web/js/`. Servido direto de `web/` e embutido no exe (`rust_embed`).
- Fontes: **Unbounded** (títulos) e **Figtree** (texto), licença SIL OFL — arquivos `.woff2` dentro de `web/fonts/`
  com `@font-face`. Mono continua a do sistema (Consolas / Cascadia Mono) para números e dados.
- Preferências por jogador já existem (`lvtt.fx2.*`, tela de atalhos "?"); `prefers-reduced-motion` deve ser respeitado.
- Ícones: `branding/` tem os PNGs e `omni.ico`; `tools/make-ico.js` monta o `.ico`; `installer` (`seticon`) aplica nos exe.
- Os temas de sistema hoje redefinem variáveis (`--bg`, `--panel`, `--panel2`, `--line`, `--text`, `--dim`, `--accent`, `--cyan`…)
  em `body.sys-*`; manter esses nomes funcionando é o que deixa eles por cima da marca.
- Português do Brasil em tudo.

## Abordagens consideradas

1. **Paleta central primeiro, depois a cara nova** — *escolhida pelo dono.* Criar os tokens da marca e trocar as cores
   escritas à mão da *estrutura* por variáveis; em cima disso, tela inicial, céu, travessia, ícone. Mais trabalho no
   começo, mas coerente em todo canto e sem restos.
2. Uma "capa" CSS por cima do existente — rápida, mas o CSS antigo continua brigando e cores velhas escapam.
3. Só a tela inicial agora — mostra o céu logo, mas a mesa (a parte "parada") ficaria igual por um tempo.

## O que foi decidido

### Paleta (tokens em `:root`)

| Token | Valor | Uso |
|---|---|---|
| `--abyss` | `#08071c` | fundo mais fundo (bordas do céu, vazio do mapa) |
| `--night` | `#140f3d` | fundo de tela / `--bg` da estrutura |
| `--indigo` | `#2a1f6b` | painéis elevados, brilho central do céu |
| `--portal` | `#6cf0d2` | cor da marca: portal, foco, seleção, links, realce |
| `--ember` | `#ffb547` | ação principal (botões "Atravessar", "Entrar", "Salvar") |
| `--mist` | `#ece8ff` | texto |
| `--haze` | `#b9b0e8` | texto secundário |

Atenção: todo mundo tem um sistema, e os cinco temas (`sys-lancer:not(.theme-cosmic)`, `sys-so`, `sys-cpr`, `sys-dnd`,
`sys-da`, `theme-cosmic`) já redefinem `--bg/--panel/--line/--text/--accent/--cyan/--ui`. Por isso a marca usa **tokens
próprios** (`--abyss`, `--night`, `--indigo`, `--portal`, `--ember`, `--mist`, `--haze`, `--display`, `--brand-ui`) que
os temas **não** sobrescrevem, e as partes comuns da mesa (lista na meta 2) passam a usar esses tokens. O `:root` atual é,
na prática, a paleta do LANCER (vermelho de comando): antes de trocar o `:root`, os valores atuais são copiados para
dentro de `body.sys-lancer` para o LANCER não mudar de cara. A tela inicial (fora de qualquer mundo) usa só a marca. Os valores exatos de
`--panel/--panel2/--line` (tons entre night e indigo) e das cores de estado (ok/erro/aviso, que hoje são `--ok`, `--heat`
e vermelhos soltos) ficam com o construtor, desde que harmonizem e mantenham contraste AA no texto.

### Letras

- Títulos e marca: **Unbounded** (larga, geométrica) — logo "OMNI", títulos de tela/painel, nome do mundo.
- Texto e interface: **Figtree**.
- Números e dados: mono do sistema (como hoje).
- `--ui` passa a ser Figtree; novo `--display` = Unbounded. Temas que trocam `--ui` (Dragon Age usa serifa) continuam trocando.

### Tela inicial (o céu)

- Fundo: céu índigo (gradiente `--indigo` → `--night` → `--abyss`) com campo de estrelas em canvas que se move
  muito devagar (deriva/paralaxe leve com o mouse); estrelas cintilam pouco. Parado com `prefers-reduced-motion` ou com
  os efeitos desligados.
- Cada mundo é uma estrela clicável e acessível por teclado (elementos DOM sobre o canvas, com foco visível), com o nome
  e o sistema embaixo. A posição de cada mundo é **estável** (derivada do id), espalhada sem sobrepor rótulos.
- Mundos do mesmo sistema se ligam por linhas finas turquesa (constelação). O sistema pode ter uma cor discreta no ponto.
- A estrela selecionada (por padrão o mundo aberto, senão o último usado/primeiro) vira o **portal**: losango aceso
  turquesa que respira. Ao lado, um cartão com nome, sistema/edição, se está aberto agora, e os botões que hoje existem
  no cartão do mundo: **Atravessar** (âmbar; abre/entra), Módulos, Renomear, Apagar (anfitrião).
- "Criar mundo" = uma estrela nova/apagada no céu (ou botão claro "Criar um mundo"), abrindo o fluxo de criação de hoje.
- Abas "Mundos / Sistemas / Configurações" continuam (barra de cima com o logo OMNI em Unbounded turquesa).
  "Sistemas" e "Configurações" ganham a paleta nova, sem céu interativo (fundo de céu estático serve).
- Busca e filtro por sistema continuam (com muitos mundos o céu pode ficar cheio: filtro apaga as estrelas de fora).
- Jogador numa máquina que não é o anfitrião vê só o mundo aberto: um céu com uma estrela-portal.
- O modo claro da tela inicial (Configurações → "Aparência da tela inicial", `LS('htheme')`) **sai** — decisão do dono:
  a marca é noturna. Somem a opção e o CSS `#home.dark`/claro.
- Quantidade: até ~30 mundos espalhados livres sem sobrepor rótulos; acima disso a busca e o filtro por sistema viram o
  caminho principal (o céu mostra só os que passam no filtro). *(chamada do construtor)*
- O formulário de entrada (nome, cor, Mestre, login) abre como painel ao lado do portal, sobre o céu, no estilo novo.

### Travessia (entrar num mundo)

- Hora: clicar na estrela abre o formulário ao lado do portal; a travessia roda **ao clicar em Entrar**, cobrindo o `join`.
  Se o login falhar, a travessia não roda (ou é desfeita) e o erro aparece no formulário. *(chamada do construtor)*
- ~1 s: o portal cresce até engolir a tela (turquesa/índigo), e o mundo aparece com a luz se abrindo. Um único momento.
- Pulada se `prefers-reduced-motion`, se o jogador desligou efeitos (nova opção em "?": "🌀 Travessia" sob `lvtt.fx2.portal`)
  ou se a conexão demorar (a travessia nunca atrasa a entrada: ela cobre o carregamento, não espera por ele).
- Também na volta para a tela inicial? Não — só ao entrar.

### Estrutura da mesa

- **Ganham a marca** (tokens próprios, em qualquer sistema): a barra de cima com o logo OMNI e os botões da mesa
  (`#topx`), as janelas da mesa — Diretor (`#dirpanel`), paredes (`#wallbar`, `#wallhint`, `#wallcfg`), gatilhos
  (`#trigpanel`, `#trapwin`), música, mostrar (`#showwin`), atalhos (`#helpwin`), pausa — e os toasts/avisos. Fundos
  `--night/--indigo` com leve transparência, contornos finos, realce `--portal`, ação principal `--ember`, títulos em
  Unbounded, texto em Figtree.
- **Continuam com a cara do sistema**: fichas, chat, HUD do token, painel lateral, barra de ferramentas do mapa,
  combate, e tudo que o tema do sistema já pinta.
- A forma da marca é o **losango** — com parcimônia (seleção/foco e botão ativo nas janelas da marca), não em todo cartão.
- O vazio em volta do mapa (`iso.js`, hoje um gradiente com `sc.bg` ou `#101826`) vira o **céu estrelado** (estrelas
  quase paradas, desenhadas por baixo do mapa, custo baixo). Regra (*chamada do construtor*): os fundos-padrão com que as
  cenas nascem (`#101826` e os tons por sistema em `world.rs`) contam como "céu"; um fundo escolhido pelo Mestre no editor
  continua valendo; o seletor "FUNDO" do editor ganha a opção "Céu" (valor vazio = céu), e as cenas novas nascem com céu.
- O construtor confere visualmente cada sistema (e o Horror Cósmico do LANCER) depois da troca.

### Marca e ícone

- Logo: o losango com o "infinito/S" atual, redesenhado em SVG com contorno turquesa e brilho (portal); versão chapada
  para tamanhos pequenos. Gera `branding/logo.png`, `icon-16…256.png`, `omni.ico`, `web/favicon.png`, `web/logo.png`.
- Nome escrito: "OMNI" em Unbounded (o "//VTT" sai do logotipo; "Omni VTT" continua no título da janela e no instalador).
- Versão: 3.0 (rebranding é virada de cara). Novidades na tela de Configurações/Sobre.

## O que fica com o construtor

- Tons intermediários da paleta e cores de estado; mapa exato de cada cor velha para token.
- Algoritmo de posicionamento das estrelas (estável por id, sem sobreposição) e desenho das constelações.
- Técnica da travessia (CSS sobre a tela ou canvas) e do céu em volta do mapa, dentro do limite de "custo baixo".
- Ordem de trabalho e como dividir o CSS (pode separar em `web/css/brand.css` ou manter num arquivo).
- Testes: este trabalho é visual; a verificação é no navegador (cada sistema, tela inicial com 0/1/muitos mundos,
  anfitrião e jogador, efeitos ligados/desligados, celular), mais `node --check`/eslint nos JS.

## Revisão do construtor (respondida)

1. Até onde a marca vai dentro da mesa → **dono: partes comuns** (meta 2 e "Estrutura da mesa").
2. Vermelho `#e0483a`/`#e8413b` → é a cara do LANCER: fica, guardado dentro de `body.sys-lancer`. *(chamada)*
3. Céu x `bg` das cenas → fundos-padrão contam como céu; "Céu" no seletor; escolha do Mestre vale. *(chamada)*
4. Modo claro da tela inicial → **dono: sai.**
5. Quantos mundos → ~30 livres; acima disso busca/filtro. *(chamada)*
6. Hora da travessia → no "Entrar", cobrindo o `join`; falha de login não anima. *(chamada)*

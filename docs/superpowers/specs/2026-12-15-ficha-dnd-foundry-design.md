# Ficha de D&D no estilo Foundry (Tidy) — desenho

Data: 15/12/2026. Modelo aprovado: `.superpowers/brainstorm/1282-1797336227/content/foundry-v4.html`
(local, fora do git; abre com qualquer navegador; o retrato usado nele é um arquivo de `data/assets`, então a cópia
`retrato.png` também não vai para o git).

## Por que

O usuário vai mestrar uma mesa de D&D e acha a ficha atual feia: "muito simples" e "parecida com a do Dragon Age"
(as duas usam pergaminho com vermelho e dourado). Três direções novas (Tomo arcano, Livro moderno, Heráldico) foram
recusadas; ele pediu "algo tipo a do Foundry" e mandou um print da ficha Tidy 5e do Foundry. O primeiro modelo com
esse espírito foi recusado por "cara de IA, muito simples" e pela orientação errada. O segundo, seguindo o arranjo do
print, foi aprovado, junto com um **modo escuro** (pergaminho escuro, textos em dourado/amarelo) e as demais abas.

Sucesso = a ficha de D&D tem identidade própria, rica em detalhe (molduras, texturas, ornamentos), com o arranjo do
Tidy 5e, e nada do que a ficha atual faz deixa de funcionar.

## Metas

1. Ficha de personagem (`dchar`) no arranjo aprovado:
   - **Cabeçalho vermelho** com textura e o retrato como marca-d'água esmaecida; nome grande em caixa alta; linha
     "Classe N · Subclasse" (multiclasse: "Guerreiro 5 / Mago 2"); botões pequenos de descanso curto, descanso longo e
     Inspiração; barra de XP; nível num **medalhão** com raios (canto superior direito).
   - **Seis bandeirolas** de atributos penduradas na borda do cabeçalho: sigla, modificador grande, valor numa plaquinha
     escura embaixo. Clique = teste do atributo (como hoje).
   - **Coluna escura fixa à esquerda** (232 px): retrato em moldura dupla com círculo (clique troca a imagem, como hoje);
     CA num **escudo** entre os três pontos de sucesso e os três de falha dos testes contra a morte; **losangos** de
     Iniciativa, Deslocamento e Proficiência; barra de PV verde (atual/máx + espaço "TEMP"); barra de Dados de Vida vermelha.
     Embaixo da coluna, **Favoritos** (ver meta 4).
   - **Abas na borda direita da janela**, quadradas, em pé, só ícone (o nome aparece ao passar o mouse):
     Detalhes, Combate, Magias, Inventário, Características, Biografia, Ajustes.
   - O cabeçalho, as bandeirolas e a coluna esquerda ficam iguais em todas as abas; só a área da direita muda.
2. Conteúdo das abas (área da direita):
   - **Detalhes** (nova, abre por padrão): à esquerda, cartão **Perícias** (bolinha de proficiência — vazia, cheia,
     especialização —, sigla do atributo, nome, bônus, valor passivo) e cartão **Ferramentas**; à direita, cartão
     **Salvaguardas** em duas colunas, três **cartões de origem** com ícone (espécie, classe/subclasse, antecedente),
     e as seções em etiquetas: Sentidos, Resistências/Imunidades/Vulnerabilidades (etiqueta verde), Armaduras, Armas,
     Idiomas. Condições, exaustão e concentração também moram aqui (ver "Partes da ficha atual").
   - **Combate**: tabela **Ataques** (ícone, nome + etiqueta de maestria, linha pequena com tipo/propriedades,
     Alcance, botão vermelho de acerto, botão escuro de dano + tipo); depois tabelas **Ação**, **Ação bônus**,
     **Reação**, **Sem ação** com usos em losangos e botão Usar/Conjurar. Recursos personalizados entram na tabela do tipo deles.
   - **Magias**: faixa com Atributo, CD, Ataque mágico, Conhecidas/Preparadas; faixa de espaços por círculo em losangos
     (clique gasta/recupera); uma tabela por círculo (Truques, 1º…9º) com Tempo, Alcance, Componentes, etiqueta de
     Concentração/Ritual e botão Conjurar; clique na linha abre a descrição (como `spopen` hoje). Filtro "só preparadas",
     preparar e "Adicionar magia" continuam.
   - **Inventário**: moedas em medalhões (PL, PO, PE, PP, PC; editáveis), barra de Carga, tabelas por categoria
     (Armas, Armaduras e escudos, Consumíveis, Itens mágicos, Ferramentas, Equipamento) com Peso, Qtd, Estado
     (quadrado verde = equipado, roxo = sintonizado) e Usar quando houver.
   - **Características**: tabelas por origem — Classe (uma por classe), Subclasse, Espécie, Antecedente, Talentos,
     Personalizadas — com usos e Usar quando ativável; clique na linha abre o texto.
   - **Biografia**: os mesmos campos de hoje em caixas.
   - **Ajustes**: os mesmos campos de hoje em caixas.
3. **Modo escuro e claro** da ficha, escolha de cada jogador, guardada no navegador
   (`localStorage['lvtt.dnd.sheetMode']`, `dark` | `light`, padrão `dark`). A chavinha fica no canto superior esquerdo
   do cabeçalho. No escuro: áreas de papel viram marrom-quase-preto com a mesma textura; números em amarelo vivo
   (`#ffd66b`), nomes em dourado suave (`#ead7a6`/`#e6bf5c`); bolinhas e losangos em dourado. Cabeçalho vermelho,
   coluna escura, barras de PV/DV e etiqueta verde não mudam.
4. **Favoritos**: lista curta (até 8) de ataques, ações/recursos, magias e itens que o jogador fixou, com ícone,
   nome, linha pequena e o número principal (acerto, usos "2 / 3" ou espaços). Clicar faz a mesma coisa que na aba
   de origem. Fixar/soltar por uma estrela que aparece ao passar o mouse nas linhas das tabelas. Guardado no ator
   (`data.fav = ["atk:<id>", "res:<id>", "sp:<id>", "it:<id>", "feat:<key>"]`). Sem favoritos: o primeiro ataque de arma
   e os recursos com usos limitados aparecem sugeridos (esmaecidos) até o jogador fixar algo.
5. **Ficha de monstro** (`monHTML`) no mesmo visual: cabeçalho vermelho (nome, "Tamanho Tipo, Tendência"), medalhão
   com o ND, bandeirolas dos atributos, coluna escura com retrato, CA no escudo, PV, deslocamento, bônus de
   proficiência/iniciativa; à direita, em cartões/tabelas: salvaguardas e perícias, sentidos/idiomas/resistências/imunidades
   em etiquetas, Traços, Ações, Ações bônus, Reações, Lendárias (com o contador de ações lendárias) e Conjuração.
   Sem abas laterais (o monstro cabe numa página), mas com os mesmos botões de hoje (atacar, dano, recarga, usar, PV, descanso, JSON).
6. Fontes e ornamentos **próprios**: cantoneiras, escudo, medalhão, bandeirolas e textura de ruído em SVG/CSS feitos no
   projeto. Fontes do sistema (Bahnschrift SemiCondensed com fallback Arial Narrow; Palatino para textos longos).
   Nada copiado do módulo Tidy 5e nem do Foundry (imagens, ícones, CSS).

## Não metas

- Não mudar regras, cálculos (`derive`), dados, ops do servidor nem o que cada botão faz.
- Não mexer no HUD do token, no compêndio, no assistente de criação, no chat nem nos diálogos: continuam no tema
  Grimório. (O HUD já é escuro com dourado e combina.)
- Não mudar a ficha do Dragon Age nem a de outros sistemas.
- Sem ícones de imagem por item/magia (o Foundry usa artes por item): os ícones são glifos/SVG do `dnd-icons.js`
  escolhidos pelo tipo (arma corpo a corpo, distância, escola da magia, poção, anel…).

## Anti-metas (falhou mesmo que funcione)

- Parecer "feito por IA": caixas lisas iguais, tudo do mesmo peso, sem moldura nem textura — exatamente o que o
  usuário recusou duas vezes. Cada cartão leva moldura dupla + cantoneiras; tabelas têm cabeçalho escuro e linhas
  alternadas; números em fonte condensada grande.
- Voltar a parecer a ficha do Dragon Age (pergaminho bege como cor principal no modo escuro).
- Perder qualquer coisa que a ficha atual faz (lista em "Partes da ficha atual").
- Ficar ilegível ou estourar na janela de tamanho normal (o problema da ficha atual, em que a linha de CA/iniciativa e os
  ataques transbordavam).

## Restrições

- Front-end puro (módulos ES, sem bundler); HTML por template string; ícones de `dnd-icons.js` (`I.xxx`).
- O tema Grimório (`dnd-grimorio.css`) continua valendo para o resto do D&D; a 2ª parte dele (cores da ficha,
  36 regras `.dsheet`) deixa de valer para a ficha nova.
- Os `data-act` existentes e o roteamento em `dnd-sheet.js` ficam; o HTML muda de lugar, a ação não.
- O modo de edição (`w.edit`, `data.ovr`, `ovIn`) precisa funcionar em todos os números da ficha nova, com o mesmo
  comportamento (placeholder = automático).
- Retrato: `a.img`; sem imagem, as iniciais em fonte grande no círculo.
- Português do Brasil em toda a interface.
- Testes no navegador só em `data-teste`.

## Abordagens consideradas

1. **Reescrever o HTML da ficha no lugar + CSS novo dedicado** (escolhida). Novas funções de HTML em `dnd-sheet.js`
   (cabeçalho, bandeirolas, coluna, abas, cada aba) reaproveitando os mesmos `data-act` e o `derive`; um arquivo
   `web/dnd-sheet.css` só da ficha, carregado depois do `dnd-grimorio.css`, com classe raiz própria. Troca: mexe em
   bastante HTML de uma vez, mas é o único jeito de chegar no arranjo (colunas e bandeirolas não existem no HTML atual).
2. Só CSS sobre o HTML atual. Barato, mas o HTML atual não tem as peças (coluna com escudo/losangos, perícias numa
   coluna do meio, bandeirolas sobre o cabeçalho, abas na borda); o resultado seria a ficha atual recolorida — o que
   o usuário recusou.
3. Ficha nova num módulo separado com a antiga como opção. Dá para comparar, mas duplica toda a manutenção das ações
   e do modo de edição; o usuário não pediu as duas.

O usuário falou de resultado, não de como fazer; a escolha da 1 é minha.

## Partes da ficha atual que precisam de lugar no desenho novo

| Hoje | Onde fica |
|---|---|
| Nome editável, espécie/classe/antecedente/tendência/edição/XP editáveis | Cabeçalho (nome, linha da classe, XP); demais no modo de edição na aba Detalhes (cartões de origem viram campos) |
| Inspiração, descanso curto/longo | Botões do cabeçalho |
| Editar ficha, Assistente (`builder`) | Ícones na barra do cabeçalho (canto superior direito, junto do fechar) |
| PV: dano/cura/temp/máx (`hpdmg`, `hpheal`) | Barra de PV da coluna: clique abre o mesmo controle de hoje |
| Testes contra a morte (`death`, `deathreset`) | Pontos em volta do escudo da CA; clique rola; com PV > 0 ficam apagados |
| Dados de Vida | Barra vermelha da coluna (clique = gastar no descanso curto como hoje) |
| Condições (`cond`, `condadd`), Exaustão (`exh`), Concentração (`concend`) | Aba Detalhes, cartão "Estado" no alto da coluna direita; com condição ativa, um aviso pequeno aparece também sob a CA na coluna |
| Iniciativa (`init`) | Losango da coluna (clique rola) |
| Perícias, salvaguardas, proficiências (`skill`, `save`, `skprof`, `saveprof`) | Aba Detalhes |
| Ataques, ações de classe, recursos e personalizados (`atk*`, `cact`, `useres`, `respip`, `res*`, `cust*`, `pact`) | Aba Combate |
| Magias (`cast`, `slot`, `sprep`, `sponly`, `spopen`, `spadd`, `spdel`) | Aba Magias |
| Itens (`item*`, `qty`) e moedas | Aba Inventário |
| Características (`ftoggle`, `feat*`), classes (`cls*`) | Aba Características (classes editáveis no modo de edição) |
| Biografia, Ajustes | Abas próprias |

## O que fica para quem constrói

- Nomes de classes CSS, divisão das funções de HTML e organização do `dnd-sheet.css`.
- Ícone de cada linha (tabela simples tipo → ícone em `dnd-icons.js`; criar os glifos que faltarem).
- Comportamento em janela estreita: abaixo de ~720 px de largura (container query na `.dsheet`), as bandeirolas
  quebram em 3+3 e a coluna esquerda passa para cima, em faixa horizontal; as abas continuam na borda.
- O medalhão, o escudo e as cantoneiras podem ser SVG inline ou `background` em data-URI, como no modelo.
- Tamanho inicial da janela da ficha: o necessário para o arranjo de três colunas caber sem rolagem horizontal
  (~860 × 900); a janela continua redimensionável.

## Verificação

- Abrir no navegador (dev, `data-teste`) as 60 fichas de teste e alguns monstros em todas as abas, nos modos claro,
  escuro e de edição: sem erro no console, sem "undefined"/"NaN", nada transbordando na largura padrão.
- Clicar cada `data-act` e conferir que faz o mesmo que antes (rolagens no chat, PV, espaços, equipar, preparar,
  favoritos).
- `node --test "tests/web/*.test.mjs"` continua passando.

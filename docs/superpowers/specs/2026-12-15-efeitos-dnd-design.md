# Efeitos ativos no D&D — desenho

**Por quê.** Magias e características que mudam números (Mage Armor, Bladesong, Fúria, Bênção…) eram só texto no chat:
a Fúria só valia com o token na cena aberta, e as outras não mudavam nada. Booming Blade rolava dano sem ataque e não
reagia ao movimento do alvo.

**O que é.** Cada ficha guarda os efeitos ligados em `data.efx = {<chave>: efeito | null}`. `derive`, as rolagens e o dano somam esses
efeitos. Assim o efeito vale para todos os tokens do ator, em qualquer cena, e aparece no HUD e na ficha com um ✕ para encerrar.

**Regras de funcionamento**
- Quem controla o ator grava o efeito. Magia em ator alheio vai num pedido pelo chat, que o cliente do Mestre aplica
  (um só Mestre: o de menor id entre os conectados).
- Fim do efeito: perda da Concentração do conjurador, duração (contada no início dos turnos), fim do combate (os de até 1 minuto),
  descanso, requisito quebrado (Bladesong com armadura ou escudo, Fúria com 0 PV) ou ✕.
- Magia benéfica pergunta quem recebe. O inimigo mirado nunca é o padrão.
- Ataque que deixa efeito (Booming Blade, Ray of Frost, Guiding Bolt): aplicado quando o ataque acerta a CA.
- Salvaguarda que deixa efeito (Bane, Slow, Faerie Fire, Hold Person…): aplicado quando o alvo falha.
- Booming Blade: ao mover o token marcado, o Mestre rola e aplica o dano sozinho. Alt ao soltar = movimento forçado, não dispara.

**Abordagens.** (1) Marcar tudo com condições no token: simples, mas não guarda números nem dono e some ao trocar de cena.
(2) Efeitos no ator, catálogo fechado em JS — escolhida. (3) Interpretar o texto das magias: pouco confiável com textos de OCR.

**Fora desta etapa.** Auras e áreas que ficam no mapa (Spirit Guardians, Moonbeam), salvaguarda repetida no fim do turno,
dano dividido do Warding Bond, redução por tipo do Resistance de 2024.

**Arquivos.** `web/js/dnd-effects.js` (catálogo e contas, puro e testado), `web/js/dnd-efx.js` (gravar, pedir, expirar, reagir),
ganchos em `dnd.js`, `dnd-sheet.js`, `net.js` e o campo `force` no evento `token.update` (`world.rs`).

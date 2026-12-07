# Contrato Cartógrafo → Omni VTT: `.omniscene` v1

Como o Cartógrafo (editor de mapas) entrega uma cena pronta ao Omni VTT. Implementação: `src/omniscene.rs` (validação),
rota em `src/main.rs`, `web/js/omniscene.js` (regras puras) e `web/js/cartografo.js` (tela).

## Arquivo `.omniscene`

JSON com a imagem embutida em base64.

```json
{
  "format": "omniscene",
  "version": 1,
  "source": "cartografo",
  "exportedAt": "2026-12-07T12:00:00Z",
  "image": { "mime": "image/webp", "width": 2600, "height": 1800, "dataBase64": "…" },
  "scene": {
    "name": "Taverna",
    "w": 26, "h": 18,
    "view": "2d",
    "img": { "cell": 100, "x": 0, "y": 0 },
    "walls_vis": false,
    "vision": { "on": true, "dark": 0.4, "wall": 1, "range": 12 },
    "weather": { "k": "rain", "i": 0.3 },
    "walls": { "w1": { "x1": 0, "y1": 0, "x2": 5, "y2": 0, "k": "wall", "move": "normal", "sight": "normal",
                       "light": "normal", "door": "none", "ds": "closed", "dir": "both" } }
  }
}
```

| Campo | Regra |
|---|---|
| `format`, `version` | `"omniscene"` e `1`; outra coisa = 400 |
| `image.mime` | `image/webp`, `image/png` ou `image/jpeg` (outro = 415); conferido pelos bytes do arquivo |
| `image.width/height` | 1..=8192 px |
| `image.dataBase64` | base64 padrão; os bytes precisam bater com o `mime` |
| `scene.name` | até 80 caracteres (corta); vazio = "Nova cena" |
| `scene.w/h` | quadrados, 4..=100 (fora disso é ajustado) |
| `scene.view` | `"2d"` ou `"iso"` (qualquer outro = `2d`) |
| `scene.img` | `cell > 0` (pixels por quadrado na imagem), `x, y ≥ 0` (deslocamento da grade). Grade: `px = u·cell + x` |
| `scene.walls` | opcional, até 1500; cada parede com os 11 campos do Omni (`map.rs`, `clean_wall`); ids novos são gerados |
| `scene.walls_vis` | opcional, desenhar paredes para todos (padrão `false`) |
| `scene.vision`, `scene.weather` | opcionais, objeto de até 1000 caracteres; inválido vira `null` com aviso |

O Cartógrafo reduz a imagem para no máximo 2600 px no lado maior antes de exportar.

## Rota `POST /api/import/omniscene`

- Corpo: o JSON acima (`Content-Type: application/json`), até 80 MB (acima = 413).
- Autorização:
  - mesa **com logins**: `X-Omni-Account` + `X-Omni-Password` de uma conta de Mestre (senha errada = 401, conta de jogador = 403);
  - mesa **sem logins**: o computador anfitrião (loopback) ou `X-Omni-Gm-Password` igual ao `--gm-password` (senão 403).
  - Com `X-Omni-Enc: uri`, os três cabeçalhos vão em percent-encoding UTF-8 (`encodeURIComponent`) — necessário para
    senhas com acento, já que o navegador só manda ASCII em cabeçalhos. Sem ele, os bytes são lidos como UTF-8.
  - Falha de autorização responde depois de 600 ms (como o login da mesa).
- O tamanho de verdade da imagem é lido dos bytes (PNG IHDR, WebP VP8/VP8L/VP8X, JPEG SOFn) e também precisa estar em 1..=8192 px.
- Sucesso (200): `{ "ok": true, "sceneId": "…", "name": "…", "wallCount": 4, "warnings": [] }`. A imagem vai para
  `data/assets/` e a cena aparece na hora para todos — jogadores recebem a versão filtrada (porta secreta como parede, sem paredes invisíveis).
- Erro: `{ "error": "mensagem em pt-BR" }` com 400, 401, 403, 413 ou 415.

## Modo embutido (iframe + postMessage)

O Omni abre `<iframe src="<endereço>?embed=omnivtt&theme=noiteindigo">` (endereço em Configurações da tela inicial,
`localStorage lvtt.cartografo`, por computador). Mensagens:

| De → para | Mensagem |
|---|---|
| Cartógrafo → Omni | `{ type: "cartografo:ready" }` ao carregar |
| Cartógrafo → Omni | `{ type: "cartografo:export-omniscene", requestId, payload }` (`payload` = o objeto `.omniscene`) |
| Omni → Cartógrafo | `{ type: "omnivtt:import-result", requestId, ok: true, sceneId, name }` ou `{ …, ok: false, error }` |

O Omni só aceita mensagens cuja `origin` é a do endereço configurado e cuja janela é o próprio iframe; responde com
`targetOrigin` = essa origem. O POST usa as credenciais da entrada do Mestre (só em memória); sem login e fora do anfitrião,
pede a senha de Mestre uma vez.

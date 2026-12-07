// Integração com o Cartógrafo (contrato .omniscene v1, docs/contracts/omniscene-v1.md).
// Só funções puras e o POST para a rota — a parte de tela fica em cartografo.js (testes: tests/web/omniscene.test.mjs).

export const EMBED_THEME = 'noiteindigo';
const KNOWN = ['cartografo:ready', 'cartografo:export-omniscene'];

/** O objeto é um arquivo .omniscene (e não o .json antigo exportado pela aba Cenas)? */
export const isOmniscene = (o) => !!o && typeof o === 'object' && o.format === 'omniscene';

/** Origem (protocolo://host:porta) do endereço configurado, ou null se não for http(s). */
export function cartoOrigin(url) {
  try {
    const u = new URL(String(url ?? '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : null;
  } catch { return null; }
}

/** Endereço do iframe: o configurado com ?embed=omnivtt&theme=noiteindigo. */
export function embedSrc(url) {
  if (!cartoOrigin(url)) return null;
  const u = new URL(String(url).trim());
  u.searchParams.set('embed', 'omnivtt');
  u.searchParams.set('theme', EMBED_THEME);
  return u.href;
}

/** Tipo da mensagem se ela veio do Cartógrafo embutido (origem e janela conferidas), senão null. */
export function acceptMessage(ev, origin, frameWin) {
  if (!origin || !ev || ev.origin !== origin || ev.source !== frameWin) return null;
  const d = ev.data;
  if (!d || typeof d !== 'object' || !KNOWN.includes(d.type)) return null;
  if (d.type === 'cartografo:export-omniscene' && (!d.payload || typeof d.payload !== 'object')) return null;
  return d.type;
}

/** Cabeçalhos de autorização: conta + senha (mesa com logins) ou senha de Mestre (`--gm-password`).
 *  Vão em percent-encoding (`X-Omni-Enc: uri`): cabeçalho HTTP só leva ASCII e senha pode ter acento. */
export function gmHeaders(creds, gmPassword) {
  const e = encodeURIComponent;
  if (creds?.account && creds.password != null) return { 'X-Omni-Enc': 'uri', 'X-Omni-Account': e(creds.account), 'X-Omni-Password': e(creds.password) };
  return gmPassword ? { 'X-Omni-Enc': 'uri', 'X-Omni-Gm-Password': e(gmPassword) } : {};
}

/** Manda o .omniscene (texto JSON) para a rota. Devolve {ok, status, sceneId, name, wallCount, warnings, error}. */
export async function postOmniscene(text, headers = {}) {
  try {
    const r = await fetch('/api/import/omniscene', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: text });
    let j = {};
    try { j = await r.json(); } catch { /* corpo vazio (ex.: 413 do limite de tamanho) */ }
    if (r.ok && j.ok) return { ...j, ok: true, status: r.status };
    const error = j.error || (r.status === 413 ? 'Arquivo grande demais (máximo 80 MB).' : `Falha ao importar (HTTP ${r.status}).`);
    return { ok: false, status: r.status, error };
  } catch {
    return { ok: false, status: 0, error: 'Sem conexão com o servidor.' };
  }
}

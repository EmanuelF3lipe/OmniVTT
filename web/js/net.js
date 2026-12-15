// Conexão com o servidor e cópia local do estado do mundo.
import { setPath, toast } from './util.js';

export const S = { world: null, me: null, online: [], connected: false, gmView: null, targets: {} };

const listeners = {};
export function on(ev, fn) {
  (listeners[ev] ||= []).push(fn);
}
export function emit(ev, ...a) {
  for (const f of listeners[ev] || []) {
    try { f(...a); } catch (e) { console.error(`Erro ao tratar "${ev}":`, e); }
  }
}

let ws = null;
let creds = null;

/** Credenciais da entrada (só em memória): a importação de cena usa a conta/senha do Mestre. */
export const joinCreds = () => creds;

export function connect(c) {
  creds = c;
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'join', ...creds }));
  else if (!ws || ws.readyState > 1) open();
}

function open() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => {
    if (creds) ws.send(JSON.stringify({ t: 'join', ...creds }));
  };
  ws.onmessage = (e) => apply(JSON.parse(e.data));
  ws.onclose = () => {
    const was = S.connected;
    S.connected = false;
    emit('conn');
    if (was) toast('Conexão perdida — reconectando…', 'err');
    if (creds) setTimeout(open, 1500);
  };
}

export function send(t, o = {}) {
  if (t === 'roll' && S.rollPriv && o.priv === undefined) o = { ...o, priv: true };
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t, ...o }));
  else toast('Sem conexão com o servidor', 'err');
}

const createCbs = [];
/** Cria um ator e devolve o id quando o servidor confirmar (não abre a ficha). */
export function createActor(o) {
  return new Promise((res) => {
    createCbs.push(res);
    send('actor.create', o);
  });
}

export const isGM = () => S.me?.role === 'gm';
export const viewSceneId = () =>
  isGM() && S.gmView && S.world.scenes[S.gmView] ? S.gmView : S.world.activeScene;
export const viewScene = () => S.world?.scenes[viewSceneId()];
export const canControl = (actor) => isGM() || (!!actor && actor.owner === S.me?.id);
/** Quem pode abrir a ficha: o Mestre vê todas; o jogador, as dele e as que o Mestre deixou visíveis. */
export const canViewActor = (actor) => !!actor && (isGM() || actor.owner === S.me?.id || !!actor.data?._shared);

function apply(m) {
  const W = S.world;
  switch (m.t) {
    case 'welcome':
      S.world = m.state;
      S.me = m.you;
      if (m.state?.now) emit('skew', m.state.now - Date.now());
      S.connected = true;
      emit('reset');
      emit('conn');
      break;
    case 'joinError':
      emit('joinError', m.msg);
      break;
    case 'error':
      toast(m.msg, 'err');
      break;
    case 'target': // quem está mirando em quem
      if (m.token) S.targets[m.user] = { scene: m.scene, token: m.token };
      else delete S.targets[m.user];
      emit('draw');
      break;
    case 'presence':
      S.online = m.online;
      for (const uid of Object.keys(S.targets)) if (!m.online.includes(uid)) delete S.targets[uid];
      emit('users');
      break;
    case 'user':
      if (!W) break;
      W.users[m.user.id] = m.user;
      if (S.me && m.user.id === S.me.id) {
        S.me.name = m.user.name;
        S.me.color = m.user.color;
      }
      emit('users');
      break;

    case 'actor.create':
      W.actors[m.actor.id] = m.actor;
      emit('actors');
      if (m.by === S.me.id) {
        const cb = createCbs.shift();
        if (cb) cb(m.actor.id); // criado por createActor(): quem pediu decide o que fazer
        else if (S.quiet > 0) S.quiet--; // criação em lote: não abre uma ficha por ator
        else emit('actorCreated', m.actor.id);
      }
      break;
    case 'actor.set': {
      const a = W.actors[m.id];
      if (!a) break;
      setPath(a, m.path, m.value);
      emit('actor', m.id, m.path);
      if (m.path === 'name' || m.path === 'img' || m.path === 'owner') emit('actors');
      break;
    }
    case 'actor.delete':
      delete W.actors[m.id];
      emit('actors');
      emit('actorDeleted', m.id);
      break;

    case 'scene.create':
      W.scenes[m.scene.id] = m.scene;
      if (m.by === S.me.id) S.gmView = m.scene.id;
      emit('scenes');
      break;
    case 'scene.update':
      if (W.scenes[m.id]) Object.assign(W.scenes[m.id], m.patch);
      emit('scenes');
      break;
    case 'scene.delete':
      delete W.scenes[m.id];
      if (S.gmView === m.id) S.gmView = null;
      emit('scenes');
      break;
    case 'scene.activate':
      W.activeScene = m.id;
      if (S.gmView === m.id) S.gmView = null;
      emit('scenes');
      break;
    case 'scene.cells': {
      const sc = W.scenes[m.id];
      if (!sc) break;
      for (const [i, h, t, d] of m.edits) sc.cells[i] = [h, t, d];
      emit('draw');
      break;
    }

    case 'token.create':
      if (W.scenes[m.scene]) W.scenes[m.scene].tokens[m.token.id] = m.token;
      emit('tokens');
      break;
    case 'token.update': {
      const t = W.scenes[m.scene]?.tokens[m.id];
      const from = t && { x: t.x, y: t.y };
      if (t) Object.assign(t, m.patch);
      emit('tokens');
      if (t && (t.x !== from.x || t.y !== from.y)) emit('tokenMove', { scene: m.scene, id: m.id, from, force: !!m.force });
      break;
    }
    case 'token.delete':
      if (W.scenes[m.scene]) delete W.scenes[m.scene].tokens[m.id];
      emit('tokens');
      break;

    case 'template.create':
    case 'template.update':
      if (W.scenes[m.scene]) (W.scenes[m.scene].templates ||= {})[m.tpl.id] = m.tpl;
      emit('draw');
      emit('templates', m.scene, m.tpl.id);
      break;
    case 'template.delete': {
      const sc = W.scenes[m.scene];
      if (sc?.templates) for (const id of m.ids) delete sc.templates[id];
      emit('draw');
      break;
    }
    case 'ops':
      W.ops = m.ops;
      emit('ops');
      break;
    case 'folders':
      (W.folders ||= {})[S.me.id] = m.value;
      emit('folders');
      break;
    case 'clocks':
      W.clocks = m.clocks;
      emit('clocks');
      break;
    case 'comm':
      emit('comm', m);
      break;
    case 'journal.set': {
      const isNew = !(W.journal ||= {})[m.note.id];
      W.journal[m.note.id] = m.note;
      emit('journal');
      if (isNew && m.note.owner === S.me.id) emit('journalCreated', m.note.id);
      break;
    }
    case 'journal.delete':
      if (W.journal) delete W.journal[m.id];
      emit('journal');
      break;
    case 'accounts':
      if (W) W.accounts = m.accounts;
      emit('accounts');
      break;
    case 'reload': // o anfitrião abriu outra mesa
      location.reload();
      break;
    case 'modules':
      if (W) W.modules = m.modules;
      emit('modules');
      break;
    case 'fx':
      emit('fx', m);
      break;
    case 'say':
      emit('say', m);
      break;
    case 'whisper':
      emit('whisper', m);
      break;

    case 'chat':
      W.chat.push(m.msg);
      emit('chat', m.msg);
      break;
    case 'chat.clear':
      W.chat = [];
      emit('chatReset');
      break;
    case 'ping':
      emit('ping', m);
      break;
    case 'music':
      if (W) W.music = m.music;
      if (m.now) emit('skew', m.now - Date.now());
      emit('music');
      break;
    case 'paused':
      if (W) W.paused = m.paused;
      emit('paused');
      break;
    case 'show':
      emit('show', m);
      break;
    case 'director': // Modo Diretor: sequências (só o Mestre recebe) e a execução em andamento
      if (W) {
        W.director ||= {};
        if (m.seqs !== undefined) W.director.seqs = m.seqs;
        if ('run' in m) W.director.run = m.run;
      }
      emit('director', m);
      break;
    case 'walls': // mapa vivo (2.2)
    case 'triggers': {
      const sc = W?.scenes[m.scene];
      if (sc) sc[m.t] = m[m.t];
      emit(m.t, m);
      break;
    }
    case 'trigger.fired':
    case 'trap.roll':
      emit(m.t, m);
      break;
    case 'dstep':
      emit('dstep', m);
      break;
    case 'combat':
      W.combat = m.combat;
      emit('combat');
      break;
  }
}

// Travessia (marca 3.0): ao entrar num mundo, o portal da tela inicial cresce até engolir a tela e se abre
// já dentro da mesa. Cobre o carregamento, nunca o atrasa. Desligada com "reduzir movimento" do sistema ou
// pela opção "🌀 Travessia" na tela de atalhos (localStorage lvtt.fx2.portal = '0').
const GROW_MS = 650;
let el = null, started = 0, guard = 0;

const skip = () => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('lvtt.fx2.portal') === '0'; } catch { return false; }
};

/** Começa a travessia a partir de um elemento (o portal da tela inicial) ou do centro da tela. */
export function portalStart(fromEl) {
  portalCancel();
  if (skip()) return;
  const r = fromEl?.getBoundingClientRect?.();
  el = document.createElement('div');
  el.id = 'portalfx';
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--px', `${r ? r.left + r.width / 2 : innerWidth / 2}px`);
  el.style.setProperty('--py', `${r ? r.top + r.height / 2 : innerHeight / 2}px`);
  el.innerHTML = '<i></i>';
  document.body.append(el);
  started = performance.now();
  void el.firstChild.getBoundingClientRect(); // fixa o tamanho inicial para a transição partir dele
  el.classList.add('grow');
  guard = setTimeout(portalCancel, 10000); // nada respondeu: não deixa a tela presa
}

/** O mundo chegou: a luz se abre (depois de o portal terminar de crescer). */
export function portalReveal() {
  if (!el) return;
  clearTimeout(guard);
  const e = el;
  el = null;
  setTimeout(() => { e.classList.add('open'); setTimeout(() => e.remove(), 600); }, Math.max(0, GROW_MS - (performance.now() - started)));
}

/** Deu errado (login recusado, conexão caiu): some na hora. */
export function portalCancel() {
  clearTimeout(guard);
  if (el) { el.remove(); el = null; }
}

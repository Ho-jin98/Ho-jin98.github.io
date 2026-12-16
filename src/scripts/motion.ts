const fine = matchMedia('(pointer: fine) and (hover: hover)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dot = document.querySelector<HTMLElement>('.pointer-dot')!;
const layer = document.querySelector<HTMLElement>('.ripple-layer')!;
const circle = document.querySelector<HTMLElement>('.orbit-circle');
const node = document.querySelector<HTMLElement>('.orbit-node');

function initMotion() {
  const controller = new AbortController();
  const { signal } = controller;
  let frame = 0;
  let x = innerWidth / 2, y = innerHeight / 2;
  let targetX = x, targetY = y;
  let radius = 0;
  let press: PointerEvent | undefined;
  let magnet: HTMLElement | null = null;

  function measure() {
    if (!circle || !node) return;
    radius = Math.max(0, (circle.offsetWidth - node.offsetWidth) / 2 - 3);
    updateOrbit();
  }

  function updateOrbit() {
    if (!node) return;
    const dx = targetX * 2 / innerWidth - 1;
    const dy = targetY * 2 / innerHeight - 1;
    const scale = radius / Math.max(1, Math.hypot(dx, dy));
    node.style.setProperty('--orbit-x', dx * scale + 'px');
    node.style.setProperty('--orbit-y', dy * scale + 'px');
  }

  function render() {
    x += (targetX - x) * 0.16;
    y += (targetY - y) * 0.16;
    const settled = Math.hypot(targetX - x, targetY - y) < 0.1;
    if (settled) { x = targetX; y = targetY; }
    dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    frame = settled ? 0 : requestAnimationFrame(render);
  }

  function resetMagnet() {
    magnet?.style.removeProperty('translate');
    magnet = null;
  }

  function resetPointer() {
    cancelAnimationFrame(frame);
    frame = 0;
    dot.classList.remove('is-visible');
    resetMagnet();
    node?.style.removeProperty('--orbit-x');
    node?.style.removeProperty('--orbit-y');
  }

  const options = { signal, capture: true };
  document.addEventListener('pointerdown', event => {
    press = event.isPrimary && event.button === 0 ? event : undefined;
    if (event.pointerType !== 'mouse') resetPointer();
  }, options);
  document.addEventListener('pointermove', event => {
    if (press && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) > 5) press = undefined;
    if (!fine.matches || event.pointerType !== 'mouse') return;
    targetX = event.clientX;
    targetY = event.clientY;
    if (!frame) render();
    dot.classList.add('is-visible');
    updateOrbit();

    const next = event.target instanceof Element ? event.target.closest<HTMLElement>('.magnetic') : null;
    if (magnet !== next) resetMagnet();
    magnet = next;
    if (!magnet) return;
    const rect = magnet.getBoundingClientRect();
    const strength = Number(magnet.dataset.magneticStrength ?? 0.12);
    const mx = (targetX - rect.left - rect.width / 2) * strength;
    const my = (targetY - rect.top - rect.height / 2) * strength;
    magnet.style.translate = `${mx}px ${my}px`;
  }, options);
  document.addEventListener('pointerout', event => {
    if (!event.relatedTarget) resetPointer();
    else if (event.relatedTarget instanceof Node && !magnet?.contains(event.relatedTarget)) resetMagnet();
  }, options);
  document.addEventListener('pointercancel', () => { press = undefined; }, options);
  document.addEventListener('pointerup', event => {
    const start = press;
    press = undefined;
    if (!start || start.pointerId !== event.pointerId || event.button !== 0 ||
        Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 5) return;
    const ripple = document.createElement('span');
    ripple.className = 'click-ripple';
    ripple.style.left = event.clientX + 'px';
    ripple.style.top = event.clientY + 'px';
    const remove = () => ripple.remove();
    ripple.addEventListener('animationend', remove, { once: true });
    ripple.addEventListener('animationcancel', remove, { once: true });
    layer.append(ripple);
  }, options);

  fine.addEventListener('change', resetPointer, { signal });
  window.addEventListener('blur', () => { press = undefined; resetPointer(); }, { signal });
  if (circle) {
    measure();
    window.addEventListener('resize', measure, { signal });
  }
  return () => {
    controller.abort();
    resetPointer();
    layer.replaceChildren();
  };
}

let cleanup: (() => void) | undefined;
function syncMotion() {
  cleanup?.();
  cleanup = reduced.matches || document.hidden ? undefined : initMotion();
}
reduced.addEventListener('change', syncMotion);
document.addEventListener('visibilitychange', syncMotion);
window.addEventListener('pagehide', () => { cleanup?.(); cleanup = undefined; });
window.addEventListener('pageshow', event => { if (event.persisted) syncMotion(); });
syncMotion();

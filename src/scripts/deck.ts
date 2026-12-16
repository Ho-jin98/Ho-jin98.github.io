const interactive = 'a, button, input, textarea, select, label, summary, audio, video, [contenteditable], [role="button"], [data-deck-ignore]';
const modified = (event: MouseEvent | KeyboardEvent) =>
  event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
const isControl = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest(interactive);

// A paragraph's empty space is still draggable. Leave actual text to native selection.
function overText(event: PointerEvent) {
  if (!(event.target instanceof Element)) return false;
  const range = document.createRange();
  for (const child of event.target.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE || !child.textContent?.trim()) continue;
    range.selectNodeContents(child);
    for (const rect of range.getClientRects()) {
      if (event.clientX >= rect.left && event.clientX <= rect.right &&
          event.clientY >= rect.top && event.clientY <= rect.bottom) return true;
    }
  }
  return false;
}

interface PanelInput {
  panel: HTMLElement;
  step: (direction: number, startedAt: number) => void;
  open: () => void;
}

export function initDeck(deck: HTMLElement, onActive?: (panel: HTMLElement) => void, input?: PanelInput) {
  const panels = [...deck.querySelectorAll<HTMLElement>('[data-panel]')];
  const progress = document.querySelectorAll<HTMLAnchorElement>('.panel-progress a');
  const controls = document.querySelector<HTMLElement>('.panel-controls');
  const previous = controls?.querySelector<HTMLButtonElement>('[data-previous]');
  const next = controls?.querySelector<HTMLButtonElement>('[data-next]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!panels.length || deck.classList.contains('has-reveal')) return;

  const controller = new AbortController();
  const { signal } = controller;
  let active = -1;
  let moving = false;
  let settleTimer = 0;
  let wheelTotal = 0;
  let wheelStartedAt = 0;
  let lastWheel = -Infinity;
  let consumed = false;
  let press: PointerEvent | undefined;
  let startScroll = 0;
  let dragging = false;
  const panelInput = () => input && panels[active] === input.panel ? input : undefined;

  function update() {
    const center = deck.scrollTop + deck.clientHeight / 2;
    const index = panels.findIndex(panel => panel.offsetTop + panel.offsetHeight > center);
    if (index < 0 || index === active) return;
    const current = panels[index];
    active = index;
    panels.forEach(panel => panel.classList.toggle('is-active', panel === current));
    progress.forEach(link => {
      const selected = link.hash === '#' + current.id;
      link.classList.toggle('is-current', selected);
      if (selected) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    if (previous) previous.disabled = index === 0;
    if (next) next.disabled = index === panels.length - 1;
    onActive?.(current);
  }

  function settle() {
    clearTimeout(settleTimer);
    if (dragging) return;
    moving = false;
    update();
    const current = panels[active];
    // Finish a short native swipe before routing wheel input to the inner panel.
    if (panelInput() && current.offsetTop - deck.scrollTop > 2) {
      go(active);
      return;
    }
    if (deck.contains(document.activeElement) && document.activeElement !== deck &&
        !current.contains(document.activeElement)) {
      current.focus({ preventScroll: true });
    }
    // Only explicit links add history entries. A scroll updates the current entry.
    if (location.hash.slice(1) !== current.id && (location.hash || active !== 0)) {
      history.replaceState(history.state, '', active === 0 ? location.pathname + location.search : '#' + current.id);
    }
  }

  function scrollTo(top: number, instant = false) {
    clearTimeout(settleTimer);
    moving = true;
    deck.scrollTo({ top, behavior: instant || reduced.matches ? 'instant' : 'smooth' });
    // Also covers browsers without scrollend and jumps to the current position.
    settleTimer = window.setTimeout(settle, 160);
  }

  function go(index: number, instant = false) {
    if (!panels[index]) return;
    scrollTo(panels[index].offsetTop, instant);
  }

  function step(direction: number) {
    if (moving || dragging || deck.inert) return;
    go(active + direction);
  }

  deck.addEventListener('scroll', () => {
    update();
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(settle, 120);
  }, { passive: true, signal });
  deck.addEventListener('scrollend', settle, { signal });
  previous?.addEventListener('click', () => step(-1), { signal });
  next?.addEventListener('click', () => step(1), { signal });

  function restore() {
    const index = location.hash ? panels.findIndex(p => p.id === location.hash.slice(1)) : 0;
    if (index >= 0) go(index, true);
  }

  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    '.wordmark, [data-main-nav], .panel-progress a, .drag-cue, [data-deck-link]'
  )) {
    if (link.origin !== location.origin || link.pathname !== location.pathname) continue;
    const index = link.hash ? panels.findIndex(p => p.id === link.hash.slice(1)) : 0;
    if (index < 0) continue;
    link.addEventListener('click', event => {
      if (modified(event) || event.button !== 0 || event.defaultPrevented) return;
      event.preventDefault();
      if (location.href !== link.href) history.pushState(null, '', link.href);
      panels[index].focus({ preventScroll: true });
      go(index);
    }, { signal });
  }
  window.addEventListener('popstate', restore, { signal });
  window.addEventListener('hashchange', restore, { signal });

  // If the panel extends beyond the viewport, read its remaining content first.
  function remaining(direction: number) {
    const panel = panels[active];
    const edge = direction > 0 ? panel.offsetTop + panel.offsetHeight - deck.clientHeight : panel.offsetTop;
    return Math.max(0, (edge - deck.scrollTop) * direction);
  }

  deck.addEventListener('wheel', event => {
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? deck.clientHeight : 1;
    if (modified(event) || event.defaultPrevented || deck.inert ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
        (event.target instanceof Element && event.target.closest('[data-deck-ignore], textarea, select'))) return;
    const delta = event.deltaY * unit;
    const direction = Math.sign(delta);
    if (event.timeStamp - lastWheel > 140 || direction !== Math.sign(wheelTotal)) {
      wheelStartedAt = event.timeStamp;
      wheelTotal = 0;
      consumed = false;
    }
    lastWheel = event.timeStamp;
    wheelTotal += delta;
    if (moving || dragging || consumed) {
      event.preventDefault();
      consumed = true;
      return;
    }
    const local = panelInput();
    if (local) {
      event.preventDefault();
      if (Math.abs(wheelTotal) >= 32) {
        consumed = true;
        local.step(direction, wheelStartedAt);
      }
      return;
    }
    const space = remaining(direction);
    if (space > 2) {
      // Let the browser handle scrolling within a long panel, but don't jump its edge.
      if (Math.abs(delta) >= space) {
        event.preventDefault();
        deck.scrollBy({ top: direction * space, behavior: 'instant' });
        consumed = true;
      }
      return;
    }
    event.preventDefault();
    if (Math.abs(wheelTotal) < 32) return;
    consumed = true;
    const target = panels[active + direction];
    if (target && direction < 0) scrollTo(target.offsetTop + target.offsetHeight - deck.clientHeight);
    else step(direction);
  }, { passive: false, signal });

  document.addEventListener('keydown', event => {
    if (modified(event) || event.defaultPrevented || event.isComposing || deck.inert ||
        !window.getSelection()?.isCollapsed) return;
    const local = panelInput();
    const arrow = event.key === 'ArrowDown' || event.key === 'ArrowUp';
    if (isControl(event.target) && !(local && arrow && local.panel.contains(document.activeElement))) return;
    const down = ['ArrowDown', 'PageDown', 'Enter'].includes(event.key);
    if (!down && !['ArrowUp', 'PageUp'].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat || moving || dragging) return;
    const direction = down ? 1 : -1;
    if (local) {
      if (event.key === 'Enter') local.open();
      else local.step(direction, event.timeStamp);
      return;
    }
    const space = remaining(direction);
    if (space > 2) scrollTo(deck.scrollTop + direction * Math.min(space, deck.clientHeight * 0.75));
    else step(direction);
  }, { signal });

  function cancel() {
    const id = press?.pointerId;
    press = undefined;
    dragging = false;
    deck.classList.remove('is-dragging');
    if (id !== undefined && deck.hasPointerCapture(id)) deck.releasePointerCapture(id);
  }

  deck.addEventListener('pointerdown', event => {
    cancel();
    if (deck.inert || moving || panelInput() || !event.isPrimary || event.button !== 0 || modified(event) ||
        isControl(event.target) || overText(event) || !window.getSelection()?.isCollapsed) return;
    press = event;
    startScroll = deck.scrollTop;
  }, { signal });

  window.addEventListener('pointermove', event => {
    if (!press || event.pointerId !== press.pointerId) return;
    const dy = press.clientY - event.clientY;
    if (!dragging) {
      if (Math.hypot(event.clientX - press.clientX, dy) <= 5) return;
      if (panelInput() || event.pointerType !== 'mouse' || Math.abs(dy) <= Math.abs(event.clientX - press.clientX) ||
          !window.getSelection()?.isCollapsed || !(event.buttons & 1)) return cancel();
      deck.setPointerCapture(event.pointerId);
      deck.classList.add('is-dragging');
      dragging = true;
    }
    deck.scrollTop = startScroll + dy * 1.25;
  }, { signal });

  window.addEventListener('pointerup', event => {
    if (!press || event.pointerId !== press.pointerId) return;
    const start = press;
    const wasDragging = dragging;
    update();
    cancel();
    if (wasDragging) {
      const panel = panels[active];
      const bottom = panel.offsetTop + panel.offsetHeight - deck.clientHeight;
      scrollTo(Math.max(panel.offsetTop, Math.min(bottom, deck.scrollTop)));
      return;
    }
    if (event.button !== 0 || modified(event) || event.defaultPrevented || isControl(event.target) ||
        !(event.target instanceof Element) || !deck.contains(event.target) || overText(event) ||
        !window.getSelection()?.isCollapsed || Math.abs(deck.scrollTop - startScroll) > 2 ||
        Math.hypot(start.clientX - event.clientX, start.clientY - event.clientY) > 5) return;
    if (!panelInput()) step(1);
  }, { signal });
  window.addEventListener('pointercancel', cancel, { signal });
  deck.addEventListener('lostpointercapture', cancel, { signal });
  window.addEventListener('blur', cancel, { signal });

  panels.forEach(panel => panel.tabIndex = -1);
  const resize = new ResizeObserver(update);
  panels.forEach(panel => resize.observe(panel));
  resize.observe(deck);
  update();
  deck.classList.add('has-reveal');
  if (controls) controls.hidden = false;
  if (location.hash) restore();

  window.addEventListener('pagehide', event => {
    cancel();
    clearTimeout(settleTimer);
    moving = false;
    if (!event.persisted) {
      controller.abort();
      resize.disconnect();
    }
  }, { signal });
  window.addEventListener('pageshow', update, { signal });
}

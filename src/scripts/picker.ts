export function initPicker(panel: HTMLElement, returnToOverview: () => void) {
  const viewport = panel.querySelector<HTMLElement>('.picker-window')!;
  const track = viewport.querySelector('ol')!;
  const links = [...track.querySelectorAll('a')];
  const up = panel.querySelector<HTMLButtonElement>('[data-up]')!;
  const down = panel.querySelector<HTMLButtonElement>('[data-down]')!;
  const actions = panel.querySelector<HTMLElement>('.picker-actions')!;
  const detail = actions.querySelector('a')!;
  const toggle = panel.querySelector<HTMLButtonElement>('.picker-toggle')!;
  const count = panel.querySelector('.picker-count strong')!;
  const announce = panel.querySelector('[data-announce]')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let selected = 0;
  let list = false;
  let stableAt = 0;
  let start: PointerEvent | undefined;
  let blockClick = false;

  function remember() {
    const url = new URL(location.href);
    url.searchParams.set('experience', links[selected].dataset.slug!);
    if (list) url.searchParams.set('view', 'list');
    else url.searchParams.delete('view');
    url.hash = panel.id;
    history.replaceState(history.state, '', url);
  }

  function render() {
    const current = links[selected];
    const title = current.querySelector('strong')!.textContent;
    count.textContent = current.querySelector('span')!.textContent;
    announce.textContent = `${selected + 1} / ${links.length}, ${title}`;
    detail.href = current.href;
    detail.setAttribute('aria-label', `${title} 상세 보기`);
    up.disabled = selected === 0;
    down.disabled = selected === links.length - 1;
    track.style.setProperty('--index', String(selected));
    for (const [index, link] of links.entries()) {
      const distance = Math.abs(index - selected);
      link.dataset.distance = String(Math.min(distance, 3));
      const magnetic = !list && distance === 0;
      link.classList.toggle('magnetic', magnetic);
      if (!magnetic) link.style.removeProperty('translate');
      link.tabIndex = list || !distance ? 0 : -1;
      if (distance) link.removeAttribute('aria-current');
      else link.setAttribute('aria-current', 'true');
    }
    if (!list && track.contains(document.activeElement)) current.focus({ preventScroll: true });
  }

  function select(index: number) {
    if (!links[index] || index === selected) return;
    selected = index;
    stableAt = performance.now() + (reduced.matches ? 0 : 320);
    render();
    remember();
  }

  function setView(showList: boolean) {
    list = showList;
    panel.classList.toggle('is-list', list);
    viewport.toggleAttribute('data-deck-ignore', list);
    actions.hidden = list;
    toggle.textContent = list ? '선택형 보기' : '전체 목록 보기';
    for (const link of links) link.search = list ? '?view=list' : '';
    render();
    viewport.scrollTop = list ? links[selected].offsetTop - viewport.clientHeight / 3 : 0;
  }

  function restore() {
    const params = new URLSearchParams(location.search);
    selected = Math.max(0, links.findIndex(link => link.dataset.slug === params.get('experience')));
    setView(params.get('view') === 'list');
  }

  function step(direction: number, startedAt: number) {
    if (list) viewport.scrollBy({ top: direction * viewport.clientHeight * 0.7 });
    else if (direction < 0 && selected === 0) {
      // Use the gesture start, not the time its accumulated delta crossed the threshold.
      if (startedAt >= stableAt && !track.getAnimations().length) returnToOverview();
    } else select(selected + direction);
  }

  function open() {
    if (!list && !start) detail.click();
  }

  toggle.addEventListener('click', () => {
    setView(!list);
    remember();
  });
  up.addEventListener('click', () => select(selected - 1));
  down.addEventListener('click', () => select(selected + 1));

  links.forEach((link, index) => {
    link.addEventListener('keydown', event => {
      if (!list || event.defaultPrevented || event.isComposing ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      const target = links[index + (event.key === 'ArrowDown' ? 1 : -1)] ?? link;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });

    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
      if ((blockClick && event.detail) || !window.getSelection()?.isCollapsed) {
        event.preventDefault();
      } else if (list) {
        select(index);
      } else if (index !== selected) {
        event.preventDefault();
        select(index);
      }
    });
  });

  // Keep the deck stationary while swiping the dial. List mode uses native scrolling.
  panel.addEventListener('pointerdown', event => {
    blockClick = false;
    start = undefined;
    if (list || !event.isPrimary || event.button || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || !(event.target instanceof Element) ||
        event.target.closest('button, .picker-actions') ||
        (event.pointerType === 'mouse' && !viewport.contains(event.target))) return;
    start = event;
  });
  panel.addEventListener('pointermove', event => {
    if (!start || start.pointerId !== event.pointerId) return;
    if (!blockClick && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 5) {
      blockClick = true;
      // Touch already has implicit capture on the original link.
      if (event.pointerType === 'mouse') panel.setPointerCapture(event.pointerId);
    }
  });
  panel.addEventListener('pointerup', event => {
    if (!start || start.pointerId !== event.pointerId) return;
    const startedAt = start.timeStamp;
    const dy = start.clientY - event.clientY;
    const dx = start.clientX - event.clientX;
    start = undefined;
    if (Math.abs(dy) > Math.max(24, Math.abs(dx)) && window.getSelection()?.isCollapsed) {
      blockClick = true;
      step(Math.sign(dy), startedAt);
    }
  });
  function cancel() {
    start = undefined;
    blockClick = true;
  }
  panel.addEventListener('pointercancel', cancel);
  panel.addEventListener('lostpointercapture', () => { if (start) cancel(); });
  window.addEventListener('blur', cancel);
  window.addEventListener('popstate', restore);
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });

  panel.classList.add('picker-ready');
  toggle.hidden = false;
  restore();
  return { panel, step, open };
}

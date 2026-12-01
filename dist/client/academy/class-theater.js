/* Keep the same film, timeline and decoder throughout the move into the reel player. */
(() => {
  'use strict';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const openEase = 'cubic-bezier(.19, 1, .22, 1)';
  const closeEase = 'cubic-bezier(.5, 0, .25, 1)';
  let active;

  function visibleFocusTargets(stage) {
    return [...stage.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="0"]')]
      .filter(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
  }

  function transformBetween(box, base) {
    return 'translate3d(' + (box.left - base.left) + 'px,' + (box.top - base.top) +
      'px,0) scale(' + box.width / base.width + ',' + box.height / base.height + ')';
  }

  function rectInPreviousLayout(state) {
    const transform = getComputedStyle(state.stage).transform;
    if (!state.base || transform === 'none' || !window.DOMMatrixReadOnly) return state.stage.getBoundingClientRect();
    const matrix = new DOMMatrixReadOnly(transform);
    const base = state.base;
    return { left: base.left + matrix.e, top: base.top + matrix.f, width: base.width * matrix.a, height: base.height * matrix.d };
  }

  function moveStage(stage, parent, before = null) {
    // A state-preserving move keeps the current decoder and focus on older popover-less engines.
    if (typeof parent.moveBefore === 'function') {
      try { parent.moveBefore(stage, before); return; } catch { /* The fallback below handles unsupported moves. */ }
    }
    const playing = [...stage.querySelectorAll('video,audio')].filter(media => !media.paused && !media.ended);
    parent.insertBefore(stage, before);
    for (const media of playing) if (media.paused) media.play().catch(() => {});
  }

  function fly(state, source, duration) {
    state.flight?.cancel();
    state.flight = null;
    const { stage, dialog, seat } = state;
    const base = stage.getBoundingClientRect();
    state.base = base;
    const target = state.closing ? seat.getBoundingClientRect() : base;
    const finish = () => {
      if (active !== state) return;
      if (state.closing) reset(state);
      else {
        dialog.dataset.classTheater = 'open';
        state.flight?.cancel();
        state.flight = null;
      }
    };
    if (reduced.matches || !stage.animate || !source.width || !base.width || !target.width || duration < 24) {
      finish();
      return;
    }
    const flight = stage.animate([
      { transform: transformBetween(source, base) }, { transform: transformBetween(target, base) },
    ], { duration, easing: state.closing ? closeEase : openEase, fill: 'both' });
    state.flight = flight;
    state.endsAt = performance.now() + duration;
    flight.finished.then(() => { if (state.flight === flight) finish(); }, () => {});
  }

  function surroundOpacity(state, returning) {
    for (const item of state.muted) {
      const { node } = item;
      const initial = getComputedStyle(node).opacity;
      item.fade?.cancel();
      item.fade = null;
      if (reduced.matches || !node.animate) {
        node.toggleAttribute('data-theater-cut', !returning);
        continue;
      }
      const to = returning ? getComputedStyle(node).opacity : '0';
      item.fade = node.animate([{ opacity: initial }, { opacity: to }], {
        duration: returning ? 320 : 300,
        easing: returning ? 'cubic-bezier(.25,.75,.28,1)' : 'ease-out',
        fill: 'both',
      });
    }
  }

  function reset(state, focus = true) {
    if (active !== state) return;
    active = undefined;
    state.listeners.abort();
    state.observer?.disconnect();
    state.flight?.cancel();
    const { stage, dialog, trigger, seat, toggle, veil, back } = state;
    if (state.popover) {
      if (stage.matches(':popover-open')) stage.hidePopover();
      stage.removeAttribute('popover');
    } else {
      moveStage(stage, seat.parentNode, seat);
      state.fallback.remove();
    }
    seat.remove();
    stage.removeAttribute('data-theater-active');
    stage.setAttribute('role', 'group');
    stage.removeAttribute('aria-modal');
    stage.setAttribute('aria-label', state.label);
    toggle?.setAttribute('aria-label', 'Expand theater view');
    toggle?.setAttribute('aria-pressed', 'false');
    for (const item of state.muted) {
      item.fade?.cancel();
      item.node.removeAttribute('data-theater-muted');
      item.node.removeAttribute('data-theater-cut');
      if (!item.keepInert) item.node.inert = false;
    }
    back.remove();
    veil.remove();
    dialog.removeAttribute('data-class-theater');
    if (focus && dialog.open && dialog.dataset.view === 'lesson') {
      const target = trigger.getClientRects().length ? trigger : toggle ?? stage;
      target.focus({ preventScroll: true });
    }
  }

  function close(animate = true, returnToPlayer = false) {
    const state = active;
    if (!state) return;
    if (state.closing && animate) return;
    state.closing = true;
    const { dialog, stage, seat } = state;
    const visible = stage.getBoundingClientRect();
    stage.dispatchEvent(new CustomEvent('academy:theater-close', {detail: {returnToPlayer}}));
    dialog.dataset.classTheater = 'returning';
    if (!animate || !dialog.open || !seat.getClientRects().length) return reset(state, animate);
    surroundOpacity(state, true);
    fly(state, visible, 440);
  }

  function muteSurroundings(state) {
    for (let branch = state.popover ? state.stage : state.fallback; branch && branch !== state.dialog; branch = branch.parentElement) {
      for (const sibling of branch.parentElement.children) {
        if (sibling === branch || sibling === state.veil || sibling === state.seat ||
            sibling.classList.contains('academy-world-scene')) continue;
        const keepInert = sibling.inert;
        sibling.inert = true;
        sibling.setAttribute('data-theater-muted', '');
        state.muted.push({ node: sibling, keepInert });
      }
    }
  }

  function open(stage, trigger) {
    if (active || document.fullscreenElement) return;
    const dialog = stage.closest('.academy-course-dialog[open][data-view="lesson"]');
    if (!dialog) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const seat = document.createElement('div');
    seat.className = 'class-theater-seat';
    seat.style.aspectRatio = rect.width + ' / ' + rect.height;
    seat.setAttribute('aria-hidden','true');
    stage.before(seat);
    const veil = document.createElement('div');
    veil.className = 'class-theater-veil';
    veil.setAttribute('aria-hidden','true');
    const legend = document.createElement('div');
    legend.className = 'class-theater-legend';
    const course = document.createElement('span');
    course.textContent = dialog.querySelector('#academy-course-name')?.textContent || '';
    const title = document.createElement('strong');
    title.textContent = dialog.querySelector('#academy-lesson-title')?.textContent || '';
    legend.append(course, title);
    veil.append(legend);
    dialog.append(veil);

    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'class-theater-back';
    back.setAttribute('aria-label','Back to lesson');
    back.title = 'Back to lesson';
    back.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    stage.append(back);
    const toggle = stage.querySelector('[data-class-theater]');
    const state = active = {
      stage, dialog, trigger, seat, toggle, veil, back,
      label: stage.getAttribute('aria-label') || 'Lesson player',
      listeners: new AbortController(), muted: []
    };
    const { signal } = state.listeners;
    dialog.dataset.classTheater = 'opening';
    stage.setAttribute('data-theater-active','');
    stage.setAttribute('role','dialog');
    stage.setAttribute('aria-modal','true');
    stage.setAttribute('aria-label', title.textContent + ' — theater');
    toggle?.setAttribute('aria-label', 'Return to inline player');
    toggle?.setAttribute('aria-pressed','true');
    if (typeof stage.showPopover === 'function') {
      stage.setAttribute('popover','manual');
      try { stage.showPopover(); state.popover = true; }
      catch { stage.removeAttribute('popover'); }
    }
    if (!state.popover) {
      state.fallback = document.createElement('div');
      state.fallback.className = 'academy-film class-theater-fallback';
      dialog.append(state.fallback);
      moveStage(stage, state.fallback);
    }

    muteSurroundings(state);
    surroundOpacity(state, false);
    fly(state, rect, 590);
    const reflow = () => {
      if (active !== state || !state.flight || document.fullscreenElement) return;
      const visible = rectInPreviousLayout(state);
      fly(state, visible, Math.max(60, state.endsAt - performance.now()));
    };
    window.addEventListener('resize', reflow, { signal });
    window.visualViewport?.addEventListener('resize', reflow, { signal });
    reduced.addEventListener('change', () => {
      if (!reduced.matches || active !== state) return;
      if (state.closing) return reset(state);
      surroundOpacity(state, false);
      fly(state, stage.getBoundingClientRect(), 0);
    }, { signal });
    stage.focus({ preventScroll: true });
    back.addEventListener('click', () => close(), { signal });
    veil.addEventListener('click', () => close(), { signal });
    for (const surface of [stage, veil]) surface.addEventListener('wheel', event => {
      if (event.cancelable && !event.ctrlKey && !event.metaKey) event.preventDefault();
    }, { passive: false, signal });
    window.addEventListener('keydown', event => {
      if (document.fullscreenElement) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
      } else if (event.key === 'Tab') {
        const items = visibleFocusTargets(stage);
        const first = items[0], last = items[items.length - 1];
        if (items.length && ((event.shiftKey && [first, stage].includes(document.activeElement)) ||
                             (!event.shiftKey && document.activeElement === last))) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus({ preventScroll: true });
        }
      }
    }, { capture: true, signal });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    }, { capture: true, signal });
    dialog.addEventListener('close', () => close(false), { once:true, signal });
    dialog.addEventListener('academy:classroom-reset', () => close(false), { capture:true, signal });
    state.observer = new MutationObserver(() => {
      if (!dialog.open || dialog.dataset.view !== 'lesson') close(false);
    });
    state.observer.observe(dialog,{ attributes:true, attributeFilter:['open','data-view','data-course'] });
  }

  document.addEventListener('click', event => {
    const control = event.target.closest?.('.academy-film-start, button[data-class-theater]');
    if (!control || event.defaultPrevented) return;
    const stage = control.closest('.academy-film-stage');
    if (!stage) return;
    if (active) {
      if (control.matches('button[data-class-theater]')) close(true, true);
    } else open(stage, control);
  }, true);
})();

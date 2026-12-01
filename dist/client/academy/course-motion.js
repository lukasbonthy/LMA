(() => {
  'use strict';

  const dialogId = 'academy-course-dialog';
  const paneSelector = '[data-academy-lesson-pane]';
  const revealSelector = '[data-class-scroll-section]:is(.academy-class-chapters, .academy-class-extras)';
  const nativeControl = 'input, select, textarea, [contenteditable]:not([contenteditable="false"]), video[controls], audio[controls], [data-class-native-scroll]';
  const interruptionKeys = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape']);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function createController(pane) {
    const bend = window.AcademyCourseBend?.mount(pane);
    const veil = pane.closest('dialog')?.querySelector('.academy-world-scrim');
    const stage = pane.querySelector('.academy-film-stage');
    const sections = [...pane.querySelectorAll(revealSelector)];
    const listeners = new AbortController();
    const signal = listeners.signal;
    const sizeObserver = new ResizeObserver(refreshLayout);
    const revealObserver = new IntersectionObserver((entries) => {
      if (signal.aborted) return;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.classMotionReveal = 'visible';
        revealObserver.unobserve(entry.target);
      }
    }, { root: pane, rootMargin: '0px 0px -20px 0px' });

    let frame = 0;
    let lastTime = 0;
    let painted = '';
    let layout = false;
    let lastDirection = 0;
    let rendered = pane.scrollTop;
    let position = rendered;
    let destination = null;
    let sampleTop = rendered;
    let sampleTime = 0;
    let amount = 0;
    let cssAmount = '';

    function stopMomentum() {
      rendered = pane.scrollTop;
      position = rendered;
      destination = null;
      lastDirection = 0;
      lastTime = 0;
    }

    function scheduleFrame() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function paint() {
      const pageDepth = clamp(pane.scrollTop / Math.max(1, pane.clientHeight * .83), 0, 1);
      const state = pageDepth.toFixed(3);
      if (state === painted) return;
      painted = state;
      const scene = window.AcademyCourseStage?.state;
      if (scene?.reading) scene.pageDepth = pageDepth;
      veil?.style.setProperty('--class-scene-dusk', (pageDepth * .82).toFixed(3));
    }

    function updateBend(now) {
      const elapsed = sampleTime ? clamp(now - sampleTime, 1, 100) : 1000 / 60;
      const top = pane.scrollTop;
      const distance = top - sampleTop;
      sampleTop = top;
      sampleTime = now;

      // Sample the rendered scroll, not the wheel input. Native touch momentum,
      // keyboard movement and the damped wheel all pass through this point.
      const speed = distance * 1000 / elapsed;
      const target = Math.sign(speed) * Math.tanh(Math.max(0, Math.abs(speed) - 16) / 1120);
      const reversing = target * amount < 0;
      const release = Math.abs(target) < Math.abs(amount);
      // Damping approaches the measured velocity monotonically. Reversals
      // pass through a flat frame before the opposite edge picks up depth.
      const timeConstant = reversing ? 76 : release ? 136 : 64;
      const next = amount + (target - amount) * (1 - Math.exp(-elapsed / timeConstant));
      const crossed = next * amount < 0;
      amount = crossed ? 0 : next;
      if (!distance && Math.abs(amount) < .001) amount = 0;

      const cssValue = amount.toFixed(3);
      if (cssValue !== cssAmount) {
        cssAmount = cssValue;
        pane.style.setProperty('--class-scroll-bend', cssValue);
      }
      bend?.render(amount);
      if (amount || (crossed && distance)) scheduleFrame();
      else sampleTime = 0;
    }

    function placeReveals() {
      layout = false;
      const bottom = pane.getBoundingClientRect().bottom - 20;
      for (const section of sections) {
        if (section.dataset.classMotionReveal === 'visible' || section.getBoundingClientRect().top < bottom) continue;
        section.dataset.classMotionReveal = 'pending';
        revealObserver.observe(section);
      }
    }

    function update(now) {
      frame = 0;
      if (destination !== null) {
        if (Math.abs(pane.scrollTop - rendered) > 1) {
          stopMomentum();
        } else {
          const max = Math.max(0, pane.scrollHeight - pane.clientHeight);
          position = clamp(position, 0, max);
          destination = clamp(destination, 0, max);
          const distance = destination - position;
          const elapsed = clamp(now - lastTime, 6, 34) / 1000;
          const settling = Math.abs(distance) <= .85;
          const damping = 10.5 + Math.min(10, Math.abs(distance) / 85);

          lastTime = now;
          position = settling ? destination : position + distance * (1 - Math.exp(-elapsed * damping));
          pane.scrollTop = position;
          rendered = pane.scrollTop;
          if (settling) stopMomentum();
          else scheduleFrame();
        }
      }
      if (layout) placeReveals();
      paint();
      updateBend(now);
    }

    function usesNativeScroll(path, delta) {
      for (const node of path) {
        if (node === pane) return false;
        if (!(node instanceof Element)) continue;
        if (node.matches(nativeControl) || node.matches('[data-lenis-prevent-wheel]')) return true;
        if (!(node instanceof HTMLElement) || node.scrollHeight <= node.clientHeight + 2) continue;
        if (!['auto', 'scroll'].includes(getComputedStyle(node).overflowY)) continue;
        const max = node.scrollHeight - node.clientHeight;
        if ((delta < 0 && node.scrollTop > 0) || (delta > 0 && node.scrollTop < max)) return true;
      }
      return false;
    }

    function onWheel(event) {
      const mode = event.deltaMode;
      const { deltaX, deltaY } = event;
      if (!Number.isFinite(deltaY) || Math.abs(deltaY) <= Math.abs(deltaX)) return;
      if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey
        || usesNativeScroll(event.composedPath(), deltaY)) {
        stopMomentum();
        return;
      }
      const max = pane.scrollHeight - pane.clientHeight;
      if (max <= 0) return;
      if (Math.abs(pane.scrollTop - rendered) > 1) stopMomentum();
      const direction = Math.sign(deltaY);
      if (lastDirection !== direction) stopMomentum();

      const unit = mode === 1 ? 19 : mode === 2 ? pane.clientHeight : 1;
      const headroom = Math.max(520, pane.clientHeight * 1.6);
      const next = clamp((destination ?? position) + deltaY * unit,
        Math.max(0, position - headroom), Math.min(max, position + headroom));
      if (destination === null && Math.abs(next - position) < .1) return;

      event.preventDefault();
      lastDirection = direction;
      destination = next;
      if (!lastTime) lastTime = performance.now();
      scheduleFrame();
    }

    function onScroll() {
      if (Math.abs(pane.scrollTop - rendered) > 1) stopMomentum();
      scheduleFrame();
    }

    function refreshLayout() {
      layout = true;
      painted = '';
      scheduleFrame();
    }

    function reset() {
      stopMomentum();
      sampleTop = pane.scrollTop;
      sampleTime = 0;
      amount = 0;
      cssAmount = '';
      bend?.reset();
      revealObserver.disconnect();
      for (const section of sections) delete section.dataset.classMotionReveal;
      refreshLayout();
    }

    pane.dataset.classroomMotion = 'active';
    pane.addEventListener('wheel', onWheel, { passive: false, signal });
    pane.addEventListener('scroll', onScroll, { passive: true, signal });
    pane.addEventListener('pointerdown', stopMomentum, { capture: true, passive: true, signal });
    pane.addEventListener('focusin', stopMomentum, { signal });
    pane.addEventListener('click', (event) => {
      if (event.target.closest?.('a[href]')) stopMomentum();
    }, { capture: true, signal });
    pane.addEventListener('keydown', (event) => {
      if (interruptionKeys.has(event.key)) stopMomentum();
    }, { capture: true, signal });
    pane.addEventListener('academy:classroom-reset', reset, { signal });
    sizeObserver.observe(pane);
    if (stage) sizeObserver.observe(stage);
    reset();

    return () => {
      listeners.abort();
      sizeObserver.disconnect();
      revealObserver.disconnect();
      if (frame) cancelAnimationFrame(frame);
      bend?.destroy();
      pane.style.removeProperty('--class-scroll-bend');
      delete pane.dataset.classroomMotion;
      for (const section of sections) delete section.dataset.classMotionReveal;
      veil?.style.removeProperty('--class-scene-dusk');
      const scene = window.AcademyCourseStage?.state;
      if (scene) scene.pageDepth = 0;
    };
  }

  function mount(dialog) {
    const pane = dialog.querySelector(paneSelector);
    if (!pane) return;
    let teardown;

    function sync() {
      const enabled = !document.hidden && dialog.open && dialog.dataset.view === 'lesson' && !dialog.hasAttribute('data-class-theater')
        && !reduceMotion.matches && !dialog.contains(document.fullscreenElement);
      if (enabled && !teardown) teardown = createController(pane);
      if (!enabled && teardown) {
        teardown();
        teardown = undefined;
      }
    }

    const lifecycle = new MutationObserver(sync);
    lifecycle.observe(dialog, { attributes: true, attributeFilter: ['open', 'data-view', 'data-class-theater'] });
    reduceMotion.addEventListener('change', sync);
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
  }

  function findDialog() {
    const dialog = document.getElementById(dialogId);
    if (!dialog) return false;
    mount(dialog);
    return true;
  }

  if (!findDialog()) {
    const bootstrap = new MutationObserver(() => {
      if (findDialog()) bootstrap.disconnect();
    });
    bootstrap.observe(document.body, { childList: true });
  }
})();

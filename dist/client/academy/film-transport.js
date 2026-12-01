/* The visible scrub rail is slim; the native input keeps a full-size hit target. */
(() => {
  'use strict';

  function clock(seconds) {
    const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  }

  function bindScrubber(input, { seek, labelAt, onDragStart, onDragEnd }) {
    const track = input.parentElement;
    const tip = track.querySelector('[data-scrub-tip]');
    const tipTime = tip.querySelector('time');
    const tipLabel = tip.querySelector('[data-scrub-label]');
    let pointerId;

    function inspect(time) {
      const max = Number(input.max) || 1;
      const value = Math.min(max, Math.max(0, time));
      track.style.setProperty('--inspect-position', (value / max * 100) + '%');
      tipTime.textContent = clock(value);
      if (tipLabel) tipLabel.textContent = labelAt?.(value) || '';
      tip.hidden = false;
    }

    function pointerTime(event) {
      const box = input.getBoundingClientRect();
      if (box.width) inspect((event.clientX - box.left) / box.width * Number(input.max));
    }

    function hideTip() {
      if (pointerId === undefined) tip.hidden = true;
    }

    function finishDrag(event) {
      if (pointerId === undefined || (event && event.pointerId !== pointerId)) return;
      pointerId = undefined;
      delete track.dataset.scrubbing;
      hideTip();
      onDragEnd?.();
    }

    input.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.isPrimary === false || input.disabled) return;
      pointerId = event.pointerId;
      track.dataset.scrubbing = '';
      onDragStart?.();
      pointerTime(event);
      try { input.setPointerCapture(event.pointerId); } catch { /* Native range capture is optional. */ }
    });
    input.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'touch' || pointerId === event.pointerId) pointerTime(event);
    });
    input.addEventListener('pointerleave', hideTip);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) input.addEventListener(type, finishDrag);
    input.addEventListener('blur', hideTip);
    input.addEventListener('focus', () => {
      if (input.matches(':focus-visible')) inspect(Number(input.value));
    });
    input.addEventListener('input', () => {
      const value = Number(input.value);
      seek(value);
      inspect(value);
    });
    input.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const max = Number(input.max), now = Number(input.value);
      const next = {
        Home: 0, End: max, ArrowLeft: now - 5, ArrowRight: now + 5,
        ArrowDown: now - 5, ArrowUp: now + 5,
        PageDown: now - Math.max(10, max / 10), PageUp: now + Math.max(10, max / 10),
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      input.value = String(Math.max(0, Math.min(max, next)));
      seek(Number(input.value));
      inspect(Number(input.value));
    });

    return function reset() {
      pointerId = undefined;
      delete track.dataset.scrubbing;
      hideTip();
    };
  }

  window.AcademyFilmTransport = Object.freeze({ bindScrubber, clock });
})();

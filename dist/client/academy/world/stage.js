import { buildNativeSculpture } from '/academy/native/sculptures.js';

const HERO_MOUNT = '[data-hero-canvas]';
const ADOPT_TIMEOUT = 25000;
const DRAG_THRESHOLD = 6;
const MAX_YAW = .65;
const MAX_PITCH = .3;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function restoreAttribute(element, name, value) {
  if (value == null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

function visibleBounds(bounds) {
  if (!bounds || bounds.visible === false) return null;
  const { x, y, width, height } = bounds;
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
  const left = clamp(x - width / 2, 0, 1);
  const right = clamp(x + width / 2, 0, 1);
  const top = clamp(y - height / 2, 0, 1);
  const bottom = clamp(y + height / 2, 0, 1);
  if (right <= left || bottom <= top) return null;
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
}

// A course borrows the homepage WebGL canvas. Its renderer, context and assets remain live.
export function mountStage(mountEl, {
  course, lessonIndex = 0, completed = [], onPick, onReady, onFail,
}) {
  const hit = mountEl?.closest('dialog')?.querySelector('#academy-sculpture-hit');
  if (!mountEl || !hit || !course?.id) throw new Error('Course scene markup is unavailable');

  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const mountAriaHidden = mountEl.getAttribute('aria-hidden');
  const state = {
    active: true,
    courseId: course.id,
    track: course.trackKey ?? course.track?.toLowerCase(),
    variant: course.variant ?? course.id,
    lessonIndex,
    previewIndex: -1,
    completed: [...completed],
    reading: false,
    practice: 0,
    hover: 0,
    yaw: 0,
    pitch: 0,
    reduceMotion: media.matches,
  };

  let canvas;
  let home;
  let nextSibling;
  let originalAttributes;
  let originalVisibility;
  let waiting;
  let deadline;
  let observer;
  let closed = false;
  let ready = false;
  let lastStyle;
  let gesture;
  let ignoreClick = false;
  let overSculpture = false;
  let focusSculpture = false;

  hit.hidden = true;
  mountEl.hidden = false;

  function onFrame(bounds) {
    if (closed || !canvas || !bounds) return;

    const point = visibleBounds(bounds);
    hit.hidden = !point;
    if (point) {
      const values = Object.fromEntries(
        Object.entries(point).map(([name, value]) => [name, (100 * value).toFixed(2) + '%']),
      );
      for (const [name, value] of Object.entries(values)) {
        if (lastStyle?.[name] !== value) hit.style.setProperty('--sculpt-' + name, value);
      }
      lastStyle = values;
    }
    if (!ready) {
      ready = true;
      window.clearTimeout(deadline);
      onReady?.();
    }
  }

  const bridge = {
    state,
    buildSculpture: buildNativeSculpture,
    onFrame,
    onFail: fail,
    captureFrame: (options) => window.AcademyNativeScene?.captureFrame?.(options),
  };
  window.AcademyCourseStage = bridge;

  function dispose() {
    if (closed) return;
    closed = true;
    state.active = false;
    window.clearInterval(waiting);
    window.clearTimeout(deadline);
    observer?.disconnect();
    listeners.abort();
    hit.hidden = true;
    mountEl.hidden = true;
    restoreAttribute(mountEl, 'aria-hidden', mountAriaHidden);
    hit.removeAttribute('data-dragging');
    mountEl.removeAttribute('data-dragging');
    if (window.AcademyCourseStage === bridge) delete window.AcademyCourseStage;

    if (!canvas) return;
    if (canvas.parentNode === mountEl || !canvas.parentNode) {
      const destination = home?.isConnected ? home : document.querySelector(HERO_MOUNT);
      if (destination) {
        const anchor = nextSibling?.parentNode === destination ? nextSibling : null;
        destination.insertBefore(canvas, anchor);
      }
    }
    for (const [name, value] of originalAttributes) restoreAttribute(canvas, name, value);
    canvas.style.visibility = originalVisibility;
    try {
      window.AcademyNativeScene?.refresh();
    } catch {
      // The canvas can lose its context before its original wrapper is restored.
    }
  }

  function fail() {
    if (closed) return;
    dispose();
    onFail?.();
  }

  function hover() {
    state.hover = Number(overSculpture || focusSculpture || Boolean(gesture?.moved));
  }

  function startGesture(event) {
    if (gesture || event.isPrimary === false || event.button !== 0) return;
    const target = event.currentTarget;
    ignoreClick = false;
    gesture = {
      pointer: event.pointerId,
      target,
      x: event.clientX,
      y: event.clientY,
      yaw: state.yaw,
      pitch: state.pitch,
      moved: false,
    };
    try {
      target.setPointerCapture?.(event.pointerId);
    } catch {
      // Some pointer events end before capture can be granted.
    }
  }

  function moveGesture(event) {
    if (event.pointerId !== gesture?.pointer) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    gesture.moved = true;
    const bounds = mountEl.getBoundingClientRect();
    state.yaw = clamp(gesture.yaw + 2.5 * dx / Math.max(1, bounds.width), -MAX_YAW, MAX_YAW);
    state.pitch = clamp(gesture.pitch + 1.4 * dy / Math.max(1, bounds.height), -MAX_PITCH, MAX_PITCH);
    hit.toggleAttribute('data-dragging', true);
    mountEl.toggleAttribute('data-dragging', true);
    hover();
  }

  function endGesture(event) {
    if (event.pointerId !== gesture?.pointer) return;
    const { pointer, target, moved } = gesture;
    ignoreClick = moved && target === hit;
    gesture = undefined;
    if (target.hasPointerCapture?.(pointer)) target.releasePointerCapture(pointer);
    hit.removeAttribute('data-dragging');
    mountEl.removeAttribute('data-dragging');
    hover();
  }

  function rotateWithKeys(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { key } = event;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      state.yaw = clamp(state.yaw + (key === 'ArrowLeft' ? -.1 : .1), -MAX_YAW, MAX_YAW);
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      state.pitch = clamp(state.pitch + (key === 'ArrowUp' ? -.07 : .07), -MAX_PITCH, MAX_PITCH);
    } else {
      return;
    }
    event.preventDefault();
  }

  function bindInput(target) {
    const { signal } = listeners;
    target.addEventListener('pointerdown', startGesture, { signal });
    target.addEventListener('pointermove', moveGesture, { signal });
    target.addEventListener('pointerup', endGesture, { signal });
    target.addEventListener('pointercancel', endGesture, { signal });
    target.addEventListener('lostpointercapture', endGesture, { signal });
    target.addEventListener('keydown', rotateWithKeys, { signal });
  }

  const { signal } = listeners;
  bindInput(hit);
  hit.addEventListener('pointerenter', (event) => {
    overSculpture = event.pointerType !== 'touch';
    hover();
  }, { signal });
  hit.addEventListener('pointerleave', () => {
    overSculpture = false;
    hover();
  }, { signal });
  hit.addEventListener('focus', () => {
    focusSculpture = hit.matches(':focus-visible');
    hover();
  }, { signal });
  hit.addEventListener('blur', () => {
    focusSculpture = false;
    hover();
  }, { signal });
  hit.addEventListener('click', (event) => {
    if (ignoreClick && event.detail !== 0) {
      ignoreClick = false;
      event.preventDefault();
      return;
    }
    if (ready && !state.reading && !hit.hidden) onPick?.(state.lessonIndex, hit);
  }, { signal });
  media.addEventListener('change', (event) => { state.reduceMotion = event.matches; }, { signal });

  function tryAttach() {
    if (closed) return;
    const owner = document.querySelector(HERO_MOUNT);
    const nativeScene = window.AcademyNativeScene;
    if (owner?.hasAttribute('data-no-webgl') || nativeScene?.available === false) {
      fail();
      return;
    }
    if (canvas) return;
    const candidate = nativeScene?.canvas;
    if (!owner || !candidate || !owner.contains(candidate)) return;

    canvas = candidate;
    home = canvas.parentNode;
    nextSibling = canvas.nextSibling;
    originalVisibility = canvas.style.visibility;
    originalAttributes = ['tabindex', 'role', 'aria-label'].map((key) => [key, canvas.getAttribute(key)]);

    bindInput(canvas);
    canvas.addEventListener('webglcontextlost', fail, { signal, once: true });
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('role', 'group');
    canvas.setAttribute('aria-label', 'Course sculpture. Use the arrow keys to turn it.');
    canvas.style.visibility = '';
    mountEl.removeAttribute('aria-hidden');
    mountEl.append(canvas);
    try {
      nativeScene.refresh();
    } catch {
      fail();
    }
  }

  // The native engine can finish loading after navigation to a course deep link.
  // Mutation observation handles its canvas and explicit fallback, and the timer
  // covers API availability that does not itself change the DOM.
  observer = new MutationObserver(tryAttach);
  const owner = document.querySelector(HERO_MOUNT);
  observer.observe(owner ?? document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['data-no-webgl'],
  });
  waiting = window.setInterval(() => {
    tryAttach();
    if (canvas || closed) window.clearInterval(waiting);
  }, 100);
  deadline = window.setTimeout(fail, ADOPT_TIMEOUT);
  tryAttach();

  return {
    setLesson(index, nextCompleted = []) {
      if (closed) return;
      state.lessonIndex = index;
      state.completed = [...nextCompleted];
    },
    setReading(reading) {
      if (closed) return;
      state.reading = Boolean(reading);
      state.previewIndex = -1;
    },
    previewLesson(index) {
      if (closed) return;
      state.previewIndex = !state.reading && Number.isInteger(index) && course.lessons?.[index] ? index : -1;
    },
    setPractice(value) {
      if (closed) return;
      state.practice = Number.isFinite(value) ? clamp(value, 0, 1) : 0;
    },
    dispose,
  };
}

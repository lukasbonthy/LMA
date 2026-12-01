(() => {
  'use strict';

  const tracks = ['wealth', 'god', 'mindset'];
  const root = document.documentElement;
  const positions = new Map();
  const previewsReady = new Set();
  let group;
  let hero;
  let canvas;
  let hovered;
  let focused;
  let latestFrame;
  let reel;
  let previewProvider;
  let projectedAt;
  let fallback;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function getOrigin(track, { aperture = false } = {}) {
    const mesh = latestFrame?.find((item) => item.track === track && item.visible !== false);
    if (!canvas?.isConnected || !mesh) return null;
    const projection = aperture
      ? previewProvider?.getAperture?.(track) ?? (fallback ? { ...mesh, width: mesh.width * .55, height: mesh.height * .47 } : mesh)
      : mesh;
    const { x, y, width, height } = projection;
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
    const area = canvas.getBoundingClientRect();
    const rect = new DOMRect(
      area.left + (x - width / 2) * area.width,
      area.top + (y - height / 2) * area.height,
      width * area.width,
      height * area.height,
    );
    if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) {
      return null;
    }
    return rect;
  }

  function reelState() {
    if (!reel) return null;
    const progress = Math.min(1, (performance.now() - reel.startedAt) / reel.duration);
    if (reel.closing && progress >= 1) {
      reel = undefined;
      return null;
    }
    const eased = 1 - (1 - progress) ** 3;
    const end = reel.closing ? 0 : 1;
    return {
      track: reel.track,
      amount: reduceMotion.matches ? 0 : reel.from + (end - reel.from) * eased,
    };
  }

  function beginReel(track) {
    if (!tracks.includes(track)) return null;
    if (reel?.track === track && !reel.closing) return reel.token;
    const current = reelState();
    const token = Symbol(track);
    reel = { track, token, startedAt: performance.now(), duration: 560, from: current?.track === track ? current.amount : 0 };
    return token;
  }

  function endReel(token, options) {
    if (!reel || reel.token !== token || reel.closing) return;
    if (options?.handoff || reduceMotion.matches) {
      reel = undefined;
      return;
    }
    const from = reelState()?.amount ?? 0;
    reel = { ...reel, from, closing: true, startedAt: performance.now(), duration: 520 };
  }

  function setPreviewProvider(provider) {
    previewProvider = provider;
  }

  function getPreview(track) {
    if (!fallback) return previewProvider?.getPreview(track) ?? null;
    if (fallback.active === track && fallback.video.readyState >= 2) return fallback.video;
    const image = fallback.entries.get(track)?.image;
    return image?.naturalWidth ? image : null;
  }

  function setPreviewReady(track) {
    if (previewsReady.has(track)) return;
    previewsReady.add(track);
    positions.get(track)?.button.setAttribute('data-academy-preview-ready', '');
    removeFallback();
  }

  function removeFallback() {
    if (!fallback) return;
    fallback.video.pause();
    fallback.video.removeAttribute('src');
    fallback.video.load();
    for (const [track, { lens }] of fallback.entries) {
      lens.remove();
      if (!previewsReady.has(track)) positions.get(track)?.button.removeAttribute('data-academy-preview-ready');
    }
    fallback = undefined;
  }

  function createFallback() {
    const video = document.createElement('video');
    video.muted = video.defaultMuted = video.loop = video.playsInline = true;
    video.preload = 'none';
    const fill = { display: 'block', width: '100%', height: '100%', objectFit: 'cover' };
    Object.assign(video.style, fill, { position: 'absolute', inset: '0' });
    const entries = new Map(tracks.map((track) => {
      const lens = document.createElement('span');
      lens.setAttribute('aria-hidden', 'true');
      Object.assign(lens.style, {
        position: 'absolute', transform: 'translate(-50%,-50%)', pointerEvents: 'none',
        opacity: '.89', maskImage: 'radial-gradient(ellipse,#000 54%,transparent 75%)',
      });
      const image = new Image();
      Object.assign(image.style, fill);
      image.addEventListener('load', () => {
        if (lens.isConnected) positions.get(track)?.button.setAttribute('data-academy-preview-ready', '');
      }, { once: true });
      image.src = `/academy/intros/${track}-loop.webp`;
      lens.append(image);
      hero.insertBefore(lens, group);
      return [track, { lens, image, geometry: '' }];
    }));
    return { video, entries, idleAt: performance.now() };
  }

  function paintFallback(centers) {
    if (previewsReady.size || !centers.length || document.hidden) {
      removeFallback();
      return;
    }
    const now = performance.now();
    projectedAt ??= now;
    if (now - projectedAt < 1500) return;
    fallback ??= createFallback();
    for (const [track, entry] of fallback.entries) {
      const center = centers.find((item) => item.track === track);
      entry.lens.hidden = !center;
      if (!center) continue;
      const pixels = [center.x, center.y, center.width * .55, center.height * .47].map(Math.round);
      const geometry = pixels.join(',');
      if (entry.geometry === geometry) continue;
      entry.geometry = geometry;
      const [left, top, width, height] = pixels.map((value) => `${value}px`);
      Object.assign(entry.lens.style, { left, top, width, height });
    }
    const selected = reelState()?.track ?? root.dataset.academyHover;
    if (selected) fallback.idleAt = now;
    const active = reduceMotion.matches ? undefined
      : selected ?? ['god', 'wealth', 'mindset'][Math.floor((now - fallback.idleAt) / 7200) % 3];
    if (fallback.active === active) return;
    fallback.active = active;
    fallback.video.pause();
    fallback.video.remove();
    if (!active || !fallback.entries.has(active)) return;
    fallback.video.src = `/academy/intros/${active}-loop.mp4`;
    fallback.entries.get(active).lens.append(fallback.video);
    fallback.video.play().catch(() => {});
  }

  function reflectInteraction() {
    const choice = [hovered, focused].find((button) =>
      button && (!group.hasAttribute('data-scene-projected') || button.hasAttribute('data-scene-positioned'))
    );
    if (!choice || document.body.classList.contains('academy-course-open')) {
      if (root.hasAttribute('data-academy-hover')) root.removeAttribute('data-academy-hover');
      return;
    }
    const track = choice.dataset.academyPortal;
    if (root.dataset.academyHover !== track) root.dataset.academyHover = track;
  }

  function resetPosition(entry) {
    entry.button.removeAttribute('data-scene-positioned');
    entry.geometry = undefined;
  }

  function paint(frame) {
    if (!group || !canvas?.isConnected) return;
    if (frame.length && !group.hasAttribute('data-scene-projected')) {
      group.setAttribute('data-scene-projected', '');
    }
    if (!frame.some((projection) => projection.visible !== false)) {
      projectedAt = undefined;
      removeFallback();
      for (const entry of positions.values()) {
        if (entry.geometry) resetPosition(entry);
      }
      if (root.hasAttribute('data-academy-hover')) reflectInteraction();
      return;
    }

    const bounds = canvas.getBoundingClientRect();
    const heroBounds = hero.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const centers = frame.flatMap((projection) => {
      const entry = positions.get(projection.track);
      if (!entry || projection.visible === false) return [];
      const { x, y, width, height } = projection;
      if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return [];
      return [{
        track: projection.track,
        x: bounds.left + x * bounds.width - heroBounds.left,
        y: bounds.top + y * bounds.height - heroBounds.top,
        width: width * bounds.width,
        height: height * bounds.height,
      }];
    });

    const visibleTracks = new Set();
    for (const center of centers) {
      const { x, y, height, track } = center;
      const nearest = centers.reduce((distance, neighbor) => {
        return neighbor.track === track ? distance : Math.min(distance, Math.abs(x - neighbor.x));
      }, Infinity);
      const width = Math.min(Math.max(44, center.width), Math.max(1, nearest - 4));
      const geometry = [x, y, width, Math.max(44, height)].map(Math.round);
      const entry = positions.get(track);
      visibleTracks.add(track);
      if (entry.geometry?.every((value, index) => value === geometry[index])) continue;
      const style = entry.button.style;
      style.setProperty('--portal-x', geometry[0] + 'px');
      style.setProperty('--portal-y', geometry[1] + 'px');
      style.setProperty('--portal-w', geometry[2] + 'px');
      style.setProperty('--portal-h', geometry[3] + 'px');
      entry.button.setAttribute('data-scene-positioned', '');
      entry.geometry = geometry;
    }
    for (const [track, entry] of positions) {
      if (!visibleTracks.has(track) && entry.geometry) resetPosition(entry);
    }
    if (hovered || focused || root.hasAttribute('data-academy-hover')) reflectInteraction();
    paintFallback(centers);
  }

  function update(projected) {
    if (!Array.isArray(projected)) return;
    latestFrame = projected;
    paint(projected);
  }

  function bind(container) {
    if (!container || group) return;
    group = container;
    hero = container.closest('#academy-hero-root') ?? container;
    canvas = document.querySelector('[data-hero-canvas]');
    for (const track of tracks) {
      const button = container.querySelector('[data-academy-portal="' + track + '"]');
      if (!button) continue;
      positions.set(track, { button });
      if (previewsReady.has(track)) button.setAttribute('data-academy-preview-ready', '');
      button.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'touch') return;
        hovered = button;
        reflectInteraction();
      });
      button.addEventListener('pointerleave', () => {
        if (hovered === button) hovered = undefined;
        reflectInteraction();
      });
      button.addEventListener('focusin', () => {
        focused = button.matches(':focus-visible') ? button : undefined;
        reflectInteraction();
      });
      button.addEventListener('focusout', () => {
        if (focused === button) focused = undefined;
        reflectInteraction();
      });
    }

    const noWebgl = () => {
      if (!canvas?.matches('[data-no-webgl]') && !canvas?.querySelector('[data-no-webgl]')) return;
      latestFrame = undefined;
      previewProvider = undefined;
      previewsReady.clear();
      projectedAt = undefined;
      removeFallback();
      group.removeAttribute('data-scene-projected');
      for (const entry of positions.values()) {
        entry.button.removeAttribute('data-academy-preview-ready');
        resetPosition(entry);
      }
      reflectInteraction();
    };
    if (canvas) {
      const status = new MutationObserver(noWebgl);
      status.observe(canvas, { subtree: true, attributes: true, attributeFilter: ['data-no-webgl'] });
      noWebgl();
    }
    if (latestFrame) paint(latestFrame);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) removeFallback();
    });
  }

  window.AcademyPortals = {
    bind, update, getOrigin, beginReel, endReel, reelState, setPreviewProvider, setPreviewReady, getPreview,
  };
})();

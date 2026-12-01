/* Keep the selected portal or gallery card in view while the shared scene changes rooms. */
(() => {
  'use strict';

  if (window.AcademyCourseEntry) return;

  const departureTime = 158;
  const revealDeadline = 710;
  const cleanupTime = 710;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const colors = {
    wealth: '255 199 146',
    god: '231 214 255',
    mindset: '182 237 224',
  };
  let current;
  let pendingReel;

  const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

  function discardReel() {
    if (!pendingReel) return;
    clearTimeout(pendingReel.expiry);
    pendingReel.layer.remove();
    pendingReel = undefined;
  }

  function snapshot(source, transparent = false) {
    if (!source) return null;
    const width = source.videoWidth || source.naturalWidth || source.width;
    const height = source.videoHeight || source.naturalHeight || source.height;
    if (width < 1 || height < 1 || !width || !height || (source.readyState != null && source.readyState < 2)) return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1500, width);
    canvas.height = Math.max(1, Math.round(canvas.width * height / width));
    try {
      canvas.getContext('2d', { alpha: transparent }).drawImage(source, 0, 0, canvas.width, canvas.height);
      return canvas;
    } catch { return null; }
  }

  function fittedRect(box, picture, fit, position = '50% 50%') {
    const iw = picture.width, ih = picture.height;
    const scale = (fit === 'contain' ? Math.min : Math.max)(box.width / iw, box.height / ih);
    const width = iw * scale, height = ih * scale;
    const [x, y] = position.split(' ');
    const offset = (value, room) => value?.endsWith('%') ? parseFloat(value) * room / 100 :
      value?.endsWith('px') ? parseFloat(value) : room / 2;
    return { left: box.left + offset(x, box.width - width), top: box.top + offset(y, box.height - height), width, height };
  }

  function visibleCrop(box, pane) {
    const left = Math.max(0, box.left, pane?.left ?? 0), top = Math.max(0, box.top, pane?.top ?? 0);
    const right = Math.min(innerWidth, box.left + box.width, pane?.right ?? innerWidth);
    const bottom = Math.min(innerHeight, box.top + box.height, pane?.bottom ?? innerHeight);
    return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  }

  function mask(box, radius) {
    return 'inset(' + box.top + 'px calc(100% - ' + (box.left + box.width) + 'px) calc(100% - ' +
      (box.top + box.height) + 'px) ' + box.left + 'px round ' + radius + 'px)';
  }
  function place(box, picture) {
    return 'translate3d(' + box.left + 'px,' + box.top + 'px,0) scale(' + box.width / picture.width + ')';
  }

  function captureReel(origin, video, state = {}) {
    discardReel();
    if (motion.matches || document.hidden || !origin?.isConnected || !video?.isConnected) return;
    const bounds = video.getBoundingClientRect();
    const clip = visibleCrop(state.bounds ?? bounds);
    if (clip.width < 2 || clip.height < 2) return;
    let picture = snapshot(state.preview) ?? snapshot(video) ?? snapshot(state.poster);
    if (!picture && video.poster) {
      // The same poster is already in the media element's cache if playback hasn't painted yet.
      picture = new Image(1280, 720);
      picture.src = video.poster;
    }
    if (!picture) return;
    stageImage(origin, picture, clip, fittedRect(bounds, picture, getComputedStyle(video).objectFit), state.radius ?? 12, 'reel');
  }

  function stageImage(origin, picture, clip, source, radius, kind, previousShade) {
    const layer = document.createElement('div');
    layer.className = 'academy-course-entry academy-reel-handoff';
    layer.dataset.surface = kind;
    layer.setAttribute('aria-hidden', 'true');
    const shade = document.createElement('div');
    shade.className = 'academy-reel-handoff__shade';
    if (previousShade) {
      shade.style.backgroundColor = previousShade.backgroundColor;
      shade.style.opacity = previousShade.opacity;
    }
    const aperture = document.createElement('div');
    aperture.className = 'academy-reel-handoff__aperture';
    aperture.style.clipPath = mask(clip, radius);
    picture.className = 'academy-reel-handoff__picture';
    Object.assign(picture.style, { width: picture.width + 'px', height: picture.height + 'px', transform: place(source, picture) });
    aperture.append(picture);
    layer.append(shade, aperture);
    document.body.append(layer);
    pendingReel = { origin, layer, clip, source, radius, shade, aperture, picture, expiry: setTimeout(discardReel, 1800) };
  }

  function carryFrame(entry) {
    const { clip, source, radius, picture, shade, aperture } = entry.reel;
    const frame = entry.dialog.querySelector('.academy-film-stage');
    if (!frame?.getClientRects().length || !picture.animate) return stop(entry, true);
    const target = () => {
      const box = frame.getBoundingClientRect();
      if (!box.width || !box.height) return null;
      return { clip: box, source: fittedRect(box, picture, 'cover'), radius: parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0 };
    };
    const firstTarget = target();
    if (!firstTarget) return stop(entry, true);

    const duration = 660, travelEnds = performance.now() + duration;
    const listener = entry.listening.signal;
    let from = { clip, source, radius }, to = firstTarget, flight, crop, checkFrame, destinationReady = false, arrived = false;
    entry.animations = [];
    const light = shade.animate([{ opacity: getComputedStyle(shade).opacity }, { opacity: 0 }], { duration: 490, easing: 'ease-out', fill: 'both' });
    entry.animations.push(light);

    function dissolve() {
      if (current !== entry || !destinationReady || !arrived || entry.revealed) return;
      entry.revealed = true;
      entry.dialog.dataset.entryLanding = '';
      const fade = aperture.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 210, easing: 'ease-out', fill: 'both' });
      entry.animations.push(fade);
      fade.finished.then(() => stop(entry, true), () => {});
    }
    function go(remaining) {
      flight?.cancel();
      crop?.cancel();
      const timing = { duration: Math.max(1, remaining), easing: 'cubic-bezier(.24,.84,.23,1)', fill: 'both' };
      flight = picture.animate([{ transform: place(from.source, picture) }, { transform: place(to.source, picture) }], timing);
      crop = aperture.animate([{ clipPath: mask(from.clip, from.radius) }, { clipPath: mask(to.clip, to.radius) }], timing);
      entry.animations = [light, flight, crop];
      const trip = flight;
      trip.finished.then(() => {
        if (flight !== trip || current !== entry) return;
        arrived = true;
        dissolve();
      }, () => {});
    }

    // A second chapter choice can redirect this exact in-flight surface.
    entry.sampleSurface = () => {
      const progress = flight?.effect.getComputedTiming().progress ?? 0;
      function mixRect(a, b) {
        const result = {};
        for (const key of ['top','left','width','height']) result[key] = a[key] + (b[key] - a[key]) * progress;
        return result;
      }
      return { clip: mixRect(from.clip, to.clip), source: mixRect(from.source, to.source),
        radius: from.radius + (to.radius - from.radius) * progress };
    };
    function remeasure() {
      checkFrame = 0;
      if (current !== entry || entry.revealed) return;
      const next = target();
      if (!next) return stop(entry, true);
      const same = ['top', 'left', 'width', 'height'].every(key => Math.abs(next.clip[key] - to.clip[key]) < .75);
      if (same) return;
      from = entry.sampleSurface();
      to = next;
      arrived = false;
      go(travelEnds - performance.now());
    }
    function scheduleMeasure() {
      if (!checkFrame) checkFrame = requestAnimationFrame(remeasure);
    }

    go(duration);
    window.addEventListener('resize', scheduleMeasure, { signal: listener });
    entry.dialog.addEventListener('scroll', scheduleMeasure, { capture: true, passive: true, signal: listener });
    listener.addEventListener('abort', () => cancelAnimationFrame(checkFrame), { once: true });
    if (window.ResizeObserver) {
      entry.observer = new ResizeObserver(scheduleMeasure);
      entry.observer.observe(frame);
    }
    const destination = frame.querySelector('.academy-film-episode-still');
    const ready = () => { destinationReady = true; dissolve(); };
    if (destination?.decode) {
      destination.addEventListener('load', ready, { once: true, signal: listener });
      destination.decode().then(ready, () => {
        if (destination.complete && destination.naturalWidth) ready();
      });
    } else ready();
    // A slow/erroring cover can never hold an input or a transition indefinitely.
    entry.revealTimer = setTimeout(ready, 900);
    entry.cleanup = setTimeout(() => stop(entry, true), 1270);
  }

  function composite(box, layers) {
    const image = document.createElement('canvas');
    const scale = Math.min(2, 1500 / box.width);
    image.width = Math.max(1, Math.round(box.width * scale));
    image.height = Math.max(1, Math.round(box.height * scale));
    try {
      const ctx = image.getContext('2d');
      ctx.scale(image.width / box.width, image.height / box.height);
      for (const { node, rect, opacity = 1 } of layers) {
        ctx.globalAlpha = opacity;
        ctx.drawImage(node, rect.left - box.left, rect.top - box.top, rect.width, rect.height);
      }
      return image;
    } catch { return null; }
  }

  function filmSource(frame) {
    const video = frame.querySelector('.academy-film-feature:not([hidden])') ??
      (frame.hasAttribute('data-cutaway') ? frame.querySelector('.academy-film-motion[data-ready]') : null);
    const picture = snapshot(video) ?? snapshot(frame.querySelector('.academy-film-episode-still'));
    return picture ? { node: picture, rect: fittedRect(frame.getBoundingClientRect(), picture,
      video?.matches('.academy-film-feature') ? 'contain' : 'cover') } : null;
  }

  function resumeSurface(origin, dialog) {
    if (current?.dialog !== dialog || !current.reel) return false;
    const { reel } = current;
    const pose = current.sampleSurface?.() ?? reel;
    const style = getComputedStyle(reel.shade);
    const shade = { opacity: style.opacity, backgroundColor: style.backgroundColor };
    let picture = snapshot(reel.picture, true), source = pose.source;
    if (!picture || !pose.clip.width || !pose.clip.height) return false;
    const opacity = Number(getComputedStyle(reel.aperture).opacity);
    if (opacity < 1) {
      const stage = dialog.querySelector('.academy-film-stage');
      const under = stage && filmSource(stage);
      if (under) {
        const mixed = composite(pose.clip, [under, { node: picture, rect: source, opacity }]);
        if (mixed) { picture = mixed; source = pose.clip; }
      }
    }
    stageImage(origin, picture, pose.clip, source, pose.radius, 'chapter', shade);
    return true;
  }

  function bentSurface(frame, base) {
    if (!frame.hasAttribute('data-course-bent')) return null;
    const canvas = frame.querySelector('.academy-course-bend-canvas');
    const picture = snapshot(canvas, true);
    if (!picture) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const opacity = Number(getComputedStyle(canvas).opacity);
    if (opacity < 1 && base) {
      const mixed = composite(rect, [base, { node: picture, rect, opacity }]);
      if (mixed) return { node: mixed, rect };
    }
    return { node: picture, rect };
  }

  function capturePhotograph(origin, frame, image, kind) {
    if (!image?.naturalWidth || !frame) return false;
    const bounds = frame.getBoundingClientRect();
    const pane = frame.closest('[data-academy-lesson-pane]')?.getBoundingClientRect();
    const clip = visibleCrop(bounds, pane);
    if (clip.width < 4 || clip.height < 4) return false;
    const picture = snapshot(image);
    if (!picture) return false;
    const style = getComputedStyle(image);
    const source = fittedRect(image.getBoundingClientRect(), picture, style.objectFit, style.objectPosition);
    const radius = parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0;
    const bent = bentSurface(frame, { node: picture, rect: source });
    stageImage(origin, bent?.node ?? picture, clip, bent?.rect ?? source, radius, kind);
    return true;
  }

  function captureGallery(origin) {
    if (motion.matches || document.hidden) return;
    const tile = origin?.closest?.('#academy-course-library figure');
    const image = tile?.querySelector('img');
    capturePhotograph(origin, tile?.querySelector('[data-frame]') ?? image, image, 'gallery');
  }

  function openChapter(origin, dialog, courseId, open) {
    const frame = origin.querySelector('.academy-class-thumb');
    if (motion.matches || document.hidden || !frame) return false;
    discardReel();
    const continuing = resumeSurface(origin, dialog);
    cancel(dialog);
    if (!continuing && (!pictureVisible(frame) || !capturePhotograph(origin, frame, frame.querySelector('img'), 'chapter'))) return false;
    return launch({ origin, dialog, courseId, track: dialog.dataset.track, open });
  }

  function switchChapter(dialog, courseId, open) {
    const frame = dialog.querySelector('.academy-film-stage');
    if (motion.matches || document.hidden || !frame) return false;
    discardReel();
    const continuing = resumeSurface(frame, dialog);
    cancel(dialog);
    if (!continuing) {
      if (!pictureVisible(frame)) return false;
      const base = filmSource(frame);
      const source = bentSurface(frame, base) ?? base;
      if (!source) return false;
      const bounds = frame.getBoundingClientRect();
      const clip = visibleCrop(bounds, frame.closest('[data-academy-lesson-pane]')?.getBoundingClientRect());
      if (clip.width < 4 || clip.height < 4) return false;
      stageImage(frame, source.node, clip, source.rect, parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0, 'chapter');
    }
    return launch({ origin: frame, dialog, courseId, track: dialog.dataset.track, open });
  }

  function pictureVisible(frame) {
    const bounds = frame.getBoundingClientRect();
    const pane = frame.closest('[data-academy-lesson-pane]')?.getBoundingClientRect();
    return pane && bounds.width > 0 && bounds.height > 0 && bounds.bottom > pane.top && bounds.top < pane.bottom;
  }

  function photograph(frame) {
    const image = frame?.querySelector('img');
    if (!image) return null;
    try {
      const url = new URL(image.currentSrc || image.getAttribute('src'), location.href);
      return url.origin === location.origin && url.protocol === location.protocol ? url.href : null;
    } catch {
      return null;
    }
  }

  function measure(origin) {
    if (!origin?.isConnected) return null;
    const frame = origin.closest('[data-frame]')
      ?? origin.closest('#academy-course-library figure')?.querySelector('[data-frame]');
    const portal = Boolean(origin.closest('[data-academy-portal]'));
    const target = frame ?? origin;
    const bounds = target.getBoundingClientRect();
    const viewport = document.documentElement;
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;

    if (!width || !height || bounds.width < 8 || bounds.height < 8 ||
        bounds.right <= 0 || bounds.left >= width || bounds.bottom <= 0 || bounds.top >= height) return null;

    let lensHeight = bounds.height;
    if (portal) {
      const projectedHeight = Number.parseFloat(origin.style.getPropertyValue('--portal-h'));
      if (projectedHeight > 0) lensHeight = Math.min(lensHeight, projectedHeight);
    }
    const x = clamp((bounds.left + bounds.width / 2) / width, .06, .94);
    const y = clamp((bounds.top + lensHeight / 2) / height, .08, .92);

    return {
      kind: portal ? 'portal' : frame ? 'gallery' : 'link',
      x, y,
      width: clamp(bounds.width / width, .08, .86),
      height: clamp(lensHeight / height, .08, .77),
      photo: photograph(frame),
    };
  }

  function buildEffect(shot, track) {
    const layer = document.createElement('div');
    layer.className = 'academy-course-entry';
    layer.dataset.kind = shot.kind;
    layer.dataset.phase = 'prepared';
    layer.setAttribute('aria-hidden', 'true');
    for (const [name, value] of Object.entries({
      x: shot.x * 100 + '%',
      y: shot.y * 100 + '%',
      width: shot.width * 100 + '%',
      height: shot.height * 100 + '%',
      color: colors[track] ?? colors.wealth,
    })) layer.style.setProperty('--entry-' + name, value);

    if (shot.photo) {
      const tile = document.createElement('div');
      tile.className = 'academy-course-entry__card';
      tile.style.backgroundImage = 'url(' + JSON.stringify(shot.photo) + ')';
      layer.append(tile);
    }

    const light = document.createElement('div');
    light.className = 'academy-course-entry__light';
    layer.append(light);
    return layer;
  }

  function clearEntryState(event) { event.currentTarget.removeAttribute('data-academy-course-entry'); }

  function stop(entry, settled = false) {
    if (current !== entry) return;
    current = undefined;
    cancelAnimationFrame(entry.firstFrame);
    clearTimeout(entry.departure);
    clearTimeout(entry.revealTimer);
    clearTimeout(entry.cleanup);
    entry.observer?.disconnect();
    entry.listening.abort();
    for (const animation of entry.animations || []) animation.cancel();
    entry.dialog.removeAttribute('data-entry-surface');
    entry.dialog.removeAttribute('data-entry-landing');
    entry.layer.remove();
    if (settled && entry.dialog.open) {
      entry.dialog.dataset.academyCourseEntry = 'settled';
      entry.dialog.addEventListener('close', clearEntryState, { once: true });
    } else {
      entry.dialog.removeAttribute('data-academy-course-entry');
    }
  }

  function cancel(dialog) {
    if (current && (!dialog || current.dialog === dialog)) stop(current);
  }

  function reveal(entry) {
    if (current !== entry || entry.revealed) return;
    entry.revealed = true;
    clearTimeout(entry.revealTimer);
    entry.observer?.disconnect();
    entry.layer.dataset.phase = 'revealing';
    entry.cleanup = setTimeout(() => stop(entry, true), cleanupTime);
  }

  function handoff(entry) {
    if (current !== entry || entry.opened) return;
    entry.opened = true;
    entry.dialog.dataset.academyCourseEntry = 'active';
    entry.layer.dataset.phase = 'handoff';
    entry.dialog.append(entry.layer);
    try {
      entry.open();
    } catch (error) {
      stop(entry);
      throw error;
    }
    if (current !== entry || !entry.dialog.open) {
      stop(entry);
      return;
    }

    if (entry.reel) {
      entry.firstFrame = requestAnimationFrame(() => {
        if (current === entry) carryFrame(entry);
      });
      return;
    }
    const loaded = () => {
      if (['ready', 'fallback'].includes(entry.dialog.dataset.renderer)) reveal(entry);
    };
    entry.observer = new MutationObserver(loaded);
    entry.observer.observe(entry.dialog, { attributes: true, attributeFilter: ['data-renderer'] });
    entry.revealTimer = setTimeout(() => reveal(entry), revealDeadline);
    loaded();
  }

  function launch({ origin, courseId, track, dialog, open }) {
    if (typeof open !== 'function' || !dialog?.isConnected) return false;
    if (current) {
      if (current.opened || current.courseId === courseId) return true;
      stop(current);
    }

    if (!pendingReel) captureGallery(origin);
    const reel = !motion.matches && !document.hidden && pendingReel?.origin === origin ? pendingReel : null;
    if (reel) {
      clearTimeout(reel.expiry);
      pendingReel = undefined;
    } else discardReel();
    const shot = reel ? { kind: 'reel' } : !motion.matches && !document.hidden ? measure(origin) : null;
    if (!shot || (!reel && typeof MutationObserver !== 'function')) {
      open();
      return true;
    }

    const entry = {
      courseId, track, dialog, open, shot, reel,
      layer: reel?.layer ?? buildEffect(shot, track),
      listening: new AbortController(),
      started: performance.now(),
      opened: false,
      revealed: false,
    };
    current = entry;
    document.body.append(entry.layer);
    entry.dialog.addEventListener('close', () => stop(entry), { signal: entry.listening.signal, once: true });
    if (reel) {
      dialog.dataset.entrySurface = 'reel';
      handoff(entry);
      return true;
    }
    entry.firstFrame = requestAnimationFrame(() => {
      if (current === entry && !entry.opened) entry.layer.dataset.phase = 'departing';
    });
    entry.departure = setTimeout(() => handoff(entry), departureTime);
    return true;
  }

  function homeSample() {
    if (!current || current.opened || current.shot.kind !== 'portal' || motion.matches) return null;
    const phase = clamp((performance.now() - current.started) / departureTime, 0, 1);
    return { track: current.track, push: phase * phase * (3 - 2 * phase), x: current.shot.x, y: current.shot.y };
  }

  function nativeSample(courseId) {
    if (!current?.opened || current.reel || current.courseId !== courseId || motion.matches) return null;
    return current.shot;
  }

  motion.addEventListener('change', () => {
    if (motion.matches) discardReel();
    if (!motion.matches || !current) return;
    const entry = current;
    const alreadyOpen = entry.opened;
    stop(entry);
    if (!alreadyOpen) entry.open();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && current && !current.opened) cancel();
  });
  function cancelDeparture() {
    if (current && !current.opened) cancel();
  }
  window.addEventListener('popstate', cancelDeparture);
  window.addEventListener('hashchange', cancelDeparture);

  window.AcademyCourseEntry = Object.freeze({ launch, cancel, captureReel, openChapter, switchChapter, homeSample, nativeSample });
})();

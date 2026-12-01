(() => {
  'use strict';

  if (window.AcademyIntroReels) return;

  const films = {
    wealth: { label: 'Wealth', course: 'money-foundations' },
    god: { label: 'God', course: 'start-with-jesus' },
    mindset: { label: 'Mindset', course: 'build-discipline' },
  };
  const icons = {
    play: '<path fill="currentColor" stroke="none" d="M8 4.8 19 12 8 19.2z"/>',
    pause: '<path d="M9 5.5v13m6-13v13"/>',
    replay: '<path d="M5.2 9a7.6 7.6 0 1 1 .3 6.8M4.8 4.8v5.4h5.3"/>',
    volume: '<path d="M4 9h3l4-3.5v13L7 15H4zm11 .2a4 4 0 0 1 0 5.6M17.6 7a7.1 7.1 0 0 1 0 10"/>',
    muted: '<path d="M4 9h3l4-3.5v13L7 15H4zm11 0 5 6m0-6-5 6"/>',
    full: '<path d="M4.5 9V4.5H9m6 0h4.5V9m0 6v4.5H15m-6 0H4.5V15"/>',
    exitFull: '<path d="M9 4.5V9H4.5m15 0H15V4.5M15 19.5V15h4.5m-15 0H9v4.5"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    arrow: '<path d="M4.5 12h14m-5-5 5 5-5 5"/>',
  };
  const icon = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
  const historyKey = 'academyIntroReel';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function settledFrame() {
    const radius = getComputedStyle(player.frame).borderTopLeftRadius || '12px';
    return { transform: 'none', clipPath: 'inset(0% 0% round ' + radius + ')', opacity: 1 };
  }
  const openingTime = 560;
  const closingTime = 520;
  let player, active, series = 0;
  let captions = false;
  let muted = false;

  function createPlayer() {
    const dialog = document.createElement('dialog');
    dialog.id = 'academy-reel-dialog';
    dialog.className = 'academy-intro-reel';
    dialog.setAttribute('aria-labelledby', 'academy-reel-title');
    dialog.setAttribute('data-lenis-prevent', '');
    dialog.innerHTML = `
      <div class="academy-reel-scrim" aria-hidden="true"></div>
      <header class="academy-reel-header" data-reel-chrome>
          <p class="academy-reel-kicker">Track intro</p>
          <h2 id="academy-reel-title"></h2>
      </header>
      <button class="academy-reel-close" type="button" aria-label="Close reel" data-reel-content data-reel-chrome><span>Close</span>${icon('close')}</button>
      <div class="academy-reel-stage">
      <div class="academy-reel-player" data-reel-content>
        <div class="academy-reel-image">
          <video preload="metadata" playsinline disablepictureinpicture disableremoteplayback controlslist="nodownload noremoteplayback"></video>
          <canvas class="academy-reel-preview-frame" aria-hidden="true" hidden></canvas>
          <button class="academy-reel-picture-play" type="button" aria-label="Play video">
            ${icon('play')}
          </button>
          <p class="academy-reel-status" role="status"></p>
          <section class="academy-reel-end" aria-label="Intro complete" hidden>
            <p>Intro complete</p>
            <strong class="academy-reel-end-title"></strong>
            <span class="academy-reel-countdown" role="timer" hidden></span>
            <div class="academy-reel-end-controls">
              <button class="academy-reel-stay" type="button" data-academy-glass="button">Stay here</button>
              <button class="academy-reel-replay" type="button" data-academy-glass="button">Replay</button>
            </div>
          </section>
        </div>
        <div class="academy-reel-controls" data-reel-chrome role="group" aria-label="Video controls">
          <button data-control="play" type="button" aria-label="Play video">${icon('play')}</button>
          <span class="academy-reel-time" aria-hidden="true"><span class="academy-reel-current">0:00</span><span class="academy-reel-duration"> / 0:00</span></span>
          <div class="academy-scrub-track">
            <input data-control="seek" type="range" min="0" max="1" step="0.05" value="0" aria-label="Seek video" disabled>
            <span class="academy-scrub-tip" data-scrub-tip aria-hidden="true" hidden><time></time></span>
          </div>
          <button data-control="mute" type="button" aria-label="Mute">${icon('volume')}</button>
          <button data-control="captions" type="button" aria-label="Captions" aria-pressed="false">CC</button>
          <button data-control="fullscreen" type="button" aria-label="Full screen">${icon('full')}</button>
        </div>
      </div>
      <footer class="academy-reel-footer" data-reel-content data-reel-chrome>
        <p><span>Up next</span><strong class="academy-reel-course-title"></strong></p>
        <button class="academy-reel-start" type="button">Start course ${icon('arrow')}</button>
      </footer>
      </div>`;

    const get = (name) => dialog.querySelector(name);
    const media = get('video');
    const controls = Object.fromEntries([...dialog.querySelectorAll('[data-control]')].map((button) => [button.dataset.control, button]));
    player = {
      dialog, media, controls,
      title: get('#academy-reel-title'),
      stage: get('.academy-reel-stage'),
      frame: get('.academy-reel-player'),
      preview: get('.academy-reel-preview-frame'),
      close: get('.academy-reel-close'),
      start: get('.academy-reel-start'),
      picture: get('.academy-reel-picture-play'),
      status: get('.academy-reel-status'),
      now: get('.academy-reel-current'),
      duration: get('.academy-reel-duration'),
      course: get('.academy-reel-course-title'),
      end: get('.academy-reel-end'),
      endTitle: get('.academy-reel-end-title'),
      countdown: get('.academy-reel-countdown'),
      stay: get('.academy-reel-stay'),
      replay: get('.academy-reel-replay'),
    };

    player.close.addEventListener('click', () => requestClose(false));
    player.start.addEventListener('click', () => requestClose(true));
    player.stay.addEventListener('click', () => {
      stopCountdown(active, true);
      player.replay.focus({ preventScroll: true });
    });
    player.replay.addEventListener('click', togglePlayback);
    player.picture.addEventListener('click', togglePlayback);
    player.media.addEventListener('click', togglePlayback);
    controls.play.addEventListener('click', togglePlayback);
    controls.mute.addEventListener('click', () => { media.muted = !media.muted; });
    controls.captions.addEventListener('click', () => { captions = !captions; syncCaptions(); });
    controls.fullscreen.addEventListener('click', toggleFullscreen);
    let resumeAfterDrag = false;
    player.resetScrub = window.AcademyFilmTransport.bindScrubber(controls.seek, {
      seek(value) {
        if (!Number.isFinite(media.duration)) return;
        media.currentTime = value;
        syncTransport();
        syncPlayback();
      },
      onDragStart() {
        resumeAfterDrag = !media.paused && !media.ended;
        if (resumeAfterDrag) media.pause();
        revealControls();
      },
      onDragEnd() {
        if (resumeAfterDrag && active && !active.closing && media.currentTime < media.duration) void play();
        resumeAfterDrag = false;
        revealControls();
      },
    });

    for (const event of ['loadedmetadata', 'durationchange', 'timeupdate']) media.addEventListener(event, syncTransport);
    for (const event of ['play', 'pause', 'ended']) media.addEventListener(event, syncPlayback);
    media.addEventListener('playing', () => {
      if (!active) return;
      player.status.textContent = '';
      revealControls();
    });
    media.addEventListener('ended', showEnd);
    media.addEventListener('volumechange', syncMute);
    media.addEventListener('error', () => {
      if (!active) return;
      player.status.textContent = 'This intro couldn’t load. The course is ready to open.';
      syncPlayback();
    });
    media.addEventListener('webkitendfullscreen', syncFullscreen);
    document.addEventListener('fullscreenchange', syncFullscreen);

    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      if (document.fullscreenElement) toggleFullscreen();
      else requestClose(false);
    });
    let openBackdrop = false;
    dialog.addEventListener('pointerdown', (event) => { openBackdrop = !event.target.closest('[data-reel-content]'); });
    dialog.addEventListener('click', (event) => {
      if (openBackdrop && !event.target.closest('[data-reel-content]')) requestClose(false);
      openBackdrop = false;
    });
    for (const event of ['pointermove', 'pointerdown', 'focusin', 'focusout']) dialog.addEventListener(event, revealControls);
    dialog.addEventListener('keydown', onKeyDown);
    dialog.addEventListener('close', () => {
      if (active && !dialog.open) requestClose(false);
    });
    document.body.append(dialog);
    return player;
  }

  function formatTime(seconds) {
    const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  }

  function syncTransport() {
    const { media, controls, now, duration } = player;
    const total = Number.isFinite(media.duration) ? Math.max(0, media.duration) : 0;
    const clock = total ? Math.min(total, media.currentTime) : 0;
    controls.seek.disabled = total <= 0;
    controls.seek.max = String(total || 1);
    controls.seek.value = String(clock);
    controls.seek.setAttribute('aria-valuetext', formatTime(clock) + ' of ' + formatTime(total));
    controls.seek.style.setProperty('--reel-played', total ? clock / total * 100 + '%' : '0%');
    now.textContent = formatTime(clock);
    duration.textContent = ' / ' + formatTime(total);
  }

  function syncPlayback() {
    const { media, controls, picture } = player;
    const paused = media.paused || media.ended;
    const action = media.ended ? 'Replay' : paused ? 'Play video' : 'Pause video';
    const drawing = icon(media.ended ? 'replay' : paused ? 'play' : 'pause');
    controls.play.setAttribute('aria-label', action);
    controls.play.innerHTML = drawing;
    picture.setAttribute('aria-label', 'Play track intro');
    picture.innerHTML = drawing;
    picture.hidden = !paused || media.ended;
    if (paused) revealControls();
    if (!media.ended) {
      player.dialog.removeAttribute('data-reel-ended');
      if (!player.end.hidden) stopCountdown(active, true);
      player.end.hidden = true;
    }
  }

  function stopCountdown(visit, disable = false) {
    if (!visit) return;
    clearTimeout(visit.autostartTimer);
    visit.autostartTimer = undefined;
    if (disable) visit.noAutostart = true;
    player.countdown.hidden = true;
    player.stay.hidden = true;
  }

  function showEnd() {
    const visit = active;
    if (!visit || visit.closing) return;
    player.status.textContent = '';
    player.end.hidden = false;
    player.dialog.setAttribute('data-reel-ended', '');
    stopCountdown(visit);
    if (document.hidden || reducedMotion.matches || visit.noAutostart) return;
    const finishAt = performance.now() + 5000;
    player.countdown.hidden = false;
    player.stay.hidden = false;
    const update = () => {
      if (active !== visit || visit.closing || !player.media.ended || document.hidden || reducedMotion.matches) {
        stopCountdown(visit, true);
        return;
      }
      const remaining = finishAt - performance.now();
      if (remaining <= 0) {
        requestClose(true);
        return;
      }
      player.countdown.textContent = 'Starting course in ' + Math.ceil(remaining / 1000) + '…';
      visit.autostartTimer = setTimeout(update, (remaining % 1000 || 1000) + 12);
    };
    update();
  }

  async function play() {
    const started = active;
    if (!started) return;
    const { media } = player;
    if (media.ended) {
      stopCountdown(started, true);
      media.currentTime = 0;
      syncPlayback();
      player.controls.play.focus({ preventScroll: true });
    }
    try {
      await media.play();
    } catch (error) {
      if (active === started && !started.closing && error?.name !== 'AbortError' && !media.error) {
        player.status.textContent = 'Select play to watch the intro.';
      }
    }
  }

  function togglePlayback() {
    if (!active || active.closing || player.media.error) return;
    if (player.media.paused || player.media.ended) void play();
    else player.media.pause();
  }

  function revealControls() {
    const visit = active;
    if (!visit || visit.closing) return;
    player.dialog.removeAttribute('data-reel-idle');
    clearTimeout(visit.idleTimer);
    if (!player.media.paused && !player.media.ended) {
      visit.idleTimer = setTimeout(() => {
        if (active === visit && !visit.closing && !player.media.paused) player.dialog.setAttribute('data-reel-idle', '');
      }, 3000);
    }
  }

  function onKeyDown(event) {
    revealControls();
    if (!active || active.closing || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.target.closest('input, select, textarea, [contenteditable]')) return;
    const { media } = player;
    switch (event.key.toLowerCase()) {
      case ' ':
        if (event.target.closest('button, a')) return;
        togglePlayback();
        break;
      case 'm':
        media.muted = !media.muted;
        break;
      case 'c':
        captions = !captions;
        syncCaptions();
        break;
      case 'arrowleft':
      case 'arrowright':
        if (!Number.isFinite(media.duration)) return;
        media.currentTime = Math.min(media.duration, Math.max(0, media.currentTime + (event.key === 'ArrowLeft' ? -5 : 5)));
        syncTransport();
        syncPlayback();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  function syncMute() {
    if (!active) return;
    muted = player.media.muted;
    const button = player.controls.mute;
    const label = muted ? 'Unmute' : 'Mute';
    if (button.getAttribute('aria-label') === label) return;
    button.setAttribute('aria-label', label);
    button.innerHTML = icon(muted ? 'muted' : 'volume');
  }

  function syncCaptions() {
    player.controls.captions.setAttribute('aria-pressed', String(captions));
    const track = player.media.textTracks[0];
    if (track) track.mode = captions ? 'showing' : 'hidden';
  }

  function syncFullscreen() {
    const fullscreen = document.fullscreenElement === player.frame;
    const button = player.controls.fullscreen;
    button.setAttribute('aria-label', fullscreen ? 'Exit full screen' : 'Full screen');
    button.innerHTML = icon(fullscreen ? 'exitFull' : 'full');
  }

  async function toggleFullscreen() {
    if (!active) return;
    try {
      if (document.fullscreenElement === player.frame) await document.exitFullscreen();
      else if (player.frame.requestFullscreen && document.fullscreenEnabled) await player.frame.requestFullscreen();
      else if (player.media.webkitEnterFullscreen) player.media.webkitEnterFullscreen();
    } catch {
      if (active) player.status.textContent = 'Full screen is unavailable.';
    }
  }

  function courseFor(track) {
    const { courses } = window.AcademyCurriculum?.[track] ?? {};
    return courses?.[0] ?? { id: films[track].course, title: films[track].label };
  }

  function currentMarker() {
    return history.state?.[historyKey];
  }

  function runCourse(visit) {
    const courses = window.AcademyCourses;
    if (courses?.launch) courses.launch(visit.courseId, visit.origin);
    else courses?.open?.(visit.courseId, visit.origin);
  }

  function visibleRect(node, base) {
    let box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    if (base && window.DOMMatrixReadOnly) {
      const transform = style.transform === 'none' ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(style.transform);
      const width = base.width * transform.a, height = base.height * transform.d;
      box = { left: base.left + (base.width - width) / 2 + transform.e,
        top: base.top + (base.height - height) / 2 + transform.f, width, height };
    }
    const inset = /^inset\(([^)]+)\)/.exec(style.clipPath);
    if (!inset) return box;
    const offsets = inset[1].split(/\s+round\s+/)[0].trim().split(/\s+/);
    const [top, right = top, bottom = top, left = right] = offsets;
    const length = (value, axis, original) => value.endsWith('%')
      ? parseFloat(value) / 100 * axis : parseFloat(value) * axis / (original || axis);
    const x = length(left, box.width, node.offsetWidth), y = length(top, box.height, node.offsetHeight);
    return { left: box.left + x, top: box.top + y,
      width: box.width - x - length(right, box.width, node.offsetWidth),
      height: box.height - y - length(bottom, box.height, node.offsetHeight) };
  }

  function apertureFrame(bounds) {
    if (!bounds) return null;
    const target = player.stage.getBoundingClientRect();
    if (!target.width || !target.height) return null;
    const scale = Math.max(bounds.width / target.width, bounds.height / target.height);
    if (!Number.isFinite(scale) || scale <= 0) return null;
    const x = bounds.left + bounds.width / 2 - (target.left + target.width / 2);
    const y = bounds.top + bounds.height / 2 - (target.top + target.height / 2);
    const insetX = Math.max(0, (1 - bounds.width / (target.width * scale)) * 50);
    const insetY = Math.max(0, (1 - bounds.height / (target.height * scale)) * 50);
    const radius = Math.min(12, bounds.height * .21) / scale;
    return {
      transform: `translate(${x}px, ${y}px) scale(${scale})`,
      clipPath: `inset(${insetY}% ${insetX}% round ${radius}px)`, opacity: 1,
    };
  }

  function portalFrame(visit) {
    const bounds = window.AcademyPortals?.getOrigin(visit.track, { aperture: true }) ?? visit.origin?.getBoundingClientRect();
    const visible = bounds?.width && bounds?.height && bounds.top < innerHeight && bounds.left < innerWidth &&
      bounds.top + bounds.height > 0 && bounds.left + bounds.width > 0;
    return (visible && apertureFrame(bounds)) || { ...settledFrame(), transform: 'scale(.93)', opacity: 0 };
  }

  function animateFrame(visit, from, closing, duration, complete) {
    visit.cancelFrameMotion?.();
    if (!duration || !player.frame.animate) { complete(); return; }
    const target = () => closing ? portalFrame(visit) : settledFrame();
    const easing = closing ? 'cubic-bezier(.45,.05,.61,.96)' : 'cubic-bezier(.22,.71,.19,1)';
    let timeLeft = duration, base, flight, deadline, timer, raf, lastSample = 0;
    const listeners = new AbortController();

    function start(first) {
      base = player.stage.getBoundingClientRect();
      deadline = performance.now() + timeLeft;
      flight = player.frame.animate([first, target()], { duration: timeLeft, easing, fill: 'both' });
      const instance = flight;
      instance.finished.then(() => { if (flight === instance) finish(); }, () => {});
      timer = setTimeout(finish, timeLeft + 75);
      if (closing) raf = requestAnimationFrame(followPortal);
    }

    function followPortal(now) {
      if (active !== visit || visit.cancelFrameMotion !== cancel) return;
      // The portal keeps rotating and its camera is moving back throughout the close.
      if (now - lastSample >= 30) {
        flight.effect.setKeyframes([from, target()]);
        if (deadline - now < 175 && !reducedMotion.matches) {
          if (copyPreview(window.AcademyPortals?.getPreview?.(visit.track))) {
            player.preview.hidden = false;
            player.dialog.setAttribute('data-reel-preview', '');
          }
        }
        lastSample = now;
      }
      raf = requestAnimationFrame(followPortal);
    }

    function clear() {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      flight?.cancel();
      flight = null;
    }
    function resize() {
      if (!flight || visit.frozen) return;
      const prior = visibleRect(player.frame, base);
      timeLeft = Math.max(50, deadline - performance.now());
      clear();
      from = apertureFrame(prior) ?? settledFrame();
      start(from);
    }
    function cancel() {
      listeners.abort();
      clear();
      if (visit.cancelFrameMotion === cancel) {
        visit.cancelFrameMotion = visit.finishFrameMotion = visit.freezeFrameMotion = undefined;
      }
    }
    function finish() {
      if (visit.cancelFrameMotion !== cancel) return;
      cancel();
      if (active === visit) complete();
    }
    visit.cancelFrameMotion = cancel;
    visit.finishFrameMotion = finish;
    visit.freezeFrameMotion = () => { visit.frozen = true; clearTimeout(timer); flight?.pause(); };
    window.addEventListener('resize', resize, { signal: listeners.signal });
    start(from);
  }

  function copyPreview(source) {
    const width = source?.videoWidth || source?.naturalWidth;
    const height = source?.videoHeight || source?.naturalHeight;
    if (!width || !height || ('readyState' in source && source.readyState < 2) || reducedMotion.matches) return false;
    const canvas = player.preview;
    const drawWidth = Math.min(832, width), drawHeight = Math.round(drawWidth * height / width);
    if (canvas.width !== drawWidth || canvas.height !== drawHeight) {
      canvas.width = drawWidth;
      canvas.height = drawHeight;
    }
    try {
      const context = canvas.getContext('2d');
      if (!context) return false;
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      return true;
    } catch {
      return false;
    }
  }

  function fadeAudio(visit) {
    const media = player.media;
    if (media.paused || media.ended || media.muted || !media.volume || reducedMotion.matches) {
      media.pause();
      return;
    }
    visit.volume = media.volume;
    const start = performance.now();
    function fade(now) {
      if (active !== visit) return;
      const opacity = Math.max(0, 1 - (now - start) / 330);
      media.volume = visit.volume * opacity;
      if (opacity > 0) visit.audioFrame = requestAnimationFrame(fade);
      else media.pause();
    }
    visit.audioFrame = requestAnimationFrame(fade);
  }

  function finish(visit) {
    if (active !== visit) return;
    stopCountdown(visit);
    clearTimeout(visit.idleTimer);
    clearTimeout(visit.previewTimer);
    visit.previewListeners?.abort();
    clearTimeout(visit.historyTimer);
    const { media, dialog, frame } = player;
    player.resetScrub();
    if (visit.begin) {
      const preview = !player.preview.hidden && Number(getComputedStyle(player.preview).opacity) > .5 ? player.preview : null;
      window.AcademyCourseEntry?.captureReel?.(visit.origin, media, { bounds: visibleRect(frame), preview,
        poster: visit.poster, radius: parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0 });
      window.AcademyPortals?.endReel(visit.portalToken, { handoff: true });
    }
    active = undefined;
    visit.cancelFrameMotion?.();
    cancelAnimationFrame(visit.audioFrame);
    if (document.fullscreenElement === frame) document.exitFullscreen().catch(() => {});
    media.pause();
    if (visit.volume !== undefined) media.volume = visit.volume;
    media.removeAttribute('src');
    media.removeAttribute('poster');
    media.replaceChildren();
    media.load();
    player.preview.hidden = true;
    if (dialog.open) dialog.close();
    document.documentElement.removeAttribute('data-academy-reel-open');

    if (visit.begin) {
      runCourse(visit);
    } else {
      if (visit.origin?.isConnected && !visit.reopen) visit.origin.focus({ preventScroll: true });
      if (!document.hidden && !document.getElementById('academy-course-dialog')?.open) {
        for (const video of visit.pausedVideos) if (video.isConnected) video.play().catch(() => {});
      }
      if (visit.reopen) restoreMarker(visit.reopen);
    }
  }

  function finishWhenReady(visit) {
    if (visit.historyDone && visit.motionDone) finish(visit);
  }

  function closeMotion(visit, begin) {
    stopCountdown(visit);
    visit.closing = true;
    visit.begin = begin;
    clearTimeout(visit.idleTimer);
    clearTimeout(visit.previewTimer);
    visit.previewListeners?.abort();
    const { dialog, frame, media } = player;
    const complete = () => {
      if (!begin) dialog.dataset.reelPhase = 'closed';
      visit.motionDone = true;
      finishWhenReady(visit);
    };
    if (begin) {
      visit.freezeFrameMotion?.();
      dialog.dataset.reelPhase = 'handoff';
      media.pause();
      complete();
      return;
    }
    dialog.dataset.reelPhase = 'closing';
    if (document.fullscreenElement === frame || media.webkitDisplayingFullscreen) {
      if (document.fullscreenElement === frame) document.exitFullscreen().catch(() => {});
      else media.webkitExitFullscreen?.();
    }
    const current = getComputedStyle(frame);
    const from = {
      transform: current.transform,
      clipPath: current.clipPath === 'none' ? settledFrame().clipPath : current.clipPath,
      opacity: current.opacity,
    };
    visit.cancelFrameMotion?.();
    window.AcademyPortals?.endReel(visit.portalToken);
    fadeAudio(visit);
    animateFrame(visit, from, true, dialog.open && !reducedMotion.matches ? closingTime : 0, complete);
  }

  function requestClose(begin) {
    const visit = active;
    if (!visit || visit.closing) return;
    closeMotion(visit, begin);
    if (currentMarker()?.id !== visit.id) {
      visit.historyDone = true;
      finishWhenReady(visit);
      return;
    }
    history.back();
    visit.historyTimer = setTimeout(() => {
      if (active !== visit) return;
      if (currentMarker()?.id === visit.id) {
        const { [historyKey]: _, ...state } = history.state;
        history.replaceState(state, '', location.href);
      }
      visit.historyDone = true;
      finishWhenReady(visit);
    }, 560);
  }

  function open(track, origin, { restore, marker } = {}) {
    const film = Object.hasOwn(films, track) && films[track];
    if (!film || active || document.getElementById('academy-course-dialog')?.open) return false;
    const course = courseFor(track);
    const { dialog, media, controls } = player ?? createPlayer();
    if (typeof dialog.showModal !== 'function') {
      runCourse({ courseId: course.id, origin });
      return true;
    }

    const id = marker?.id ?? 'intro-' + Date.now() + '-' + ++series;
    const portals = window.AcademyPortals;
    const bounds = portals?.getOrigin(track, { aperture: true });
    const previewSource = bounds ? portals?.getPreview?.(track) : null;
    const copiedPreview = copyPreview(previewSource);
    const visit = { id, track, courseId: course.id, origin, bounds, closing: false, pausedVideos: [] };
    active = visit;
    if (!restore) history.pushState({ ...history.state, [historyKey]: { id, track } }, '', location.href);
    visit.pausedVideos = Array.from(document.querySelectorAll('video')).filter(video => video !== media && video !== previewSource && !video.paused && !video.ended);
    for (const video of visit.pausedVideos) video.pause();

    dialog.dataset.track = track;
    dialog.dataset.reelPhase = 'preparing';
    dialog.removeAttribute('data-reel-preview');
    player.preview.hidden = true;
    dialog.removeAttribute('data-reel-ended');
    dialog.removeAttribute('data-reel-idle');
    player.title.textContent = film.label;
    player.course.textContent = course.title;
    player.endTitle.textContent = course.title;
    player.end.hidden = true;
    player.status.textContent = '';
    document.documentElement.setAttribute('data-academy-reel-open', '');
    media.setAttribute('aria-label', film.label + ' intro video');
    visit.poster = new Image();
    visit.poster.src = '/academy/intros/' + track + '.webp?v=academy-principles-6';
    visit.poster.decode?.().catch(() => {});
    media.poster = visit.poster.src;
    media.muted = muted;
    media.src = '/academy/intros/' + track + '.mp4?v=academy-principles-6';
    const caption = document.createElement('track');
    caption.kind = 'captions';
    caption.label = 'English';
    caption.srclang = 'en';
    caption.src = '/academy/intros/' + track + '.vtt?v=academy-principles-6';
    caption.addEventListener('load', () => {
      for (const cue of Array.from(caption.track.cues ?? [])) {
        if (cue.line === 'auto') cue.line = -4;
      }
    }, { once: true });
    media.replaceChildren(caption);
    controls.fullscreen.hidden = !(document.fullscreenEnabled && player.frame.requestFullscreen) && !media.webkitEnterFullscreen;
    syncMute();
    syncCaptions();
    syncPlayback();
    syncTransport();
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    const from = apertureFrame(bounds) ?? portalFrame(visit);
    if (copiedPreview) {
      player.preview.hidden = false;
      dialog.setAttribute('data-reel-preview', '');
      const earliest = performance.now() + 190;
      visit.previewListeners = new AbortController();
      function releasePreview() {
        if (active !== visit || visit.closing || (media.readyState < 2 && !media.error)) return;
        clearTimeout(visit.previewTimer);
        visit.previewTimer = setTimeout(() => {
          if (active !== visit || visit.closing) return;
          dialog.removeAttribute('data-reel-preview');
          visit.previewTimer = setTimeout(() => { if (active === visit && !visit.closing) player.preview.hidden = true; }, 345);
        }, Math.max(0, earliest - performance.now()));
        visit.previewListeners.abort();
      }
      for (const event of ['loadeddata', 'playing', 'canplay', 'error']) {
        media.addEventListener(event, releasePreview, { signal: visit.previewListeners.signal });
      }
      releasePreview();
    }
    visit.portalToken = portals?.beginReel(track);
    dialog.dataset.reelPhase = 'opening';
    animateFrame(visit, from, false, reducedMotion.matches ? 0 : openingTime, () => {
      dialog.dataset.reelPhase = 'open';
      revealControls();
    });
    if (!restore) void play();
    return true;
  }

  function restoreMarker(marker) {
    if (!marker || !Object.hasOwn(films, marker.track)) return;
    const origin = document.querySelector('[data-academy-reel="' + marker.track + '"]');
    if (origin) open(marker.track, origin, { restore: true, marker });
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const origin = event.target.closest?.('[data-academy-reel]');
    if (origin && open(origin.dataset.academyReel, origin)) event.preventDefault();
  });

  window.addEventListener('popstate', () => {
    const marker = currentMarker();
    if (active) {
      const visit = active;
      if (marker?.id === visit.id && !visit.historyDone) return;
      if (!visit.begin) visit.reopen = marker;
      if (!visit.closing) closeMotion(visit, false);
      visit.historyDone = true;
      finishWhenReady(visit);
      return;
    }
    restoreMarker(marker);
  });

  document.addEventListener('visibilitychange', () => {
    if (!active || !document.hidden) return;
    if (active.autostartTimer) stopCountdown(active, true);
    player.media.pause();
  });
  reducedMotion.addEventListener('change', () => {
    if (!active || !reducedMotion.matches) return;
    stopCountdown(active, true);
    if (!active.begin) active.finishFrameMotion?.();
  });

  window.AcademyIntroReels = Object.freeze({ open, close: () => requestClose(false) });
})();

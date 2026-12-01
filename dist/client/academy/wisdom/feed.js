(() => {
  'use strict';

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const filters = { all: 'All', wealth: 'Wealth', god: 'God', mindset: 'Mindset' };
  const formatter = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
  const api = '/api/wisdom';
  const icons = {
    heart: '<path d="M20.4 5.5a5.2 5.2 0 0 0-7.4 0l-1 1-1-1a5.2 5.2 0 0 0-7.4 7.4l8.4 8 8.4-8a5.2 5.2 0 0 0 0-7.4Z"/>',
    eye: '<path d="M2 12s3.2-6 10-6 10 6 10 6-3.2 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/>',
    play: '<path d="M8 5.4v13.2L19 12Z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M9 6v12M15 6v12" stroke-width="2.7"/>',
    muted: '<path d="M4 9v6h4l4 4V5L8 9H4ZM16 9l5 6m0-6-5 6"/>',
    sound: '<path d="M4 9v6h4l4 4V5L8 9H4Zm11.2-1a5.8 5.8 0 0 1 0 8m2.8-11a9.8 9.8 0 0 1 0 14"/>',
    captions: '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M10 10.2c-2.6-1.7-4.5-.1-4.5 1.8s1.9 3.5 4.5 1.8m7.6-3.6c-2.6-1.7-4.5-.1-4.5 1.8s1.9 3.5 4.5 1.8"/>',
    up: '<path d="m6 14 6-6 6 6"/>',
    down: '<path d="m6 10 6 6 6-6"/>',
  };
  let mountRequest;

  function icon(type) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[type]}</svg>`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function mediaUrl(value, extension) {
    try {
      const url = new URL(value, window.location.origin);
      return url.origin === window.location.origin &&
        url.pathname.startsWith('/academy/wisdom/media/') && url.pathname.endsWith(extension) ? url.href : '';
    } catch {
      return '';
    }
  }

  function referenceLink(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url.href : '';
    } catch {
      return '';
    }
  }

  function parseClips(data) {
    if (!Array.isArray(data)) return [];
    const ids = new Set();
    return data.flatMap((clip) => {
      if (!clip || !Object.hasOwn(filters, clip.track) || clip.track === 'all' ||
          !clip.title || !clip.text || !/^[a-z0-9-]+$/.test(clip.id) ||
          !/^[a-z0-9-]+$/.test(clip.courseId) || ids.has(clip.id)) return [];
      const landscape = mediaUrl(clip.landscape, '.webp');
      const video = mediaUrl(clip.video, '.mp4');
      const poster = mediaUrl(clip.poster, '.webp');
      if (!video || !poster) return [];
      const captions = Array.isArray(clip.captions) ? clip.captions
        .filter(cue => cue && typeof cue.text === 'string' && cue.text.trim() &&
          Number.isFinite(cue.start) && Number.isFinite(cue.end) && cue.start >= 0 && cue.end > cue.start)
        .sort((a, b) => a.start - b.start) : [];
      const references = Array.isArray(clip.references) ? clip.references.flatMap((item) => {
        const url = referenceLink(item?.href);
        return url && item.title ? [{ title: item.title, url }] : [];
      }) : [];
      ids.add(clip.id);
      return [{ ...clip, video, poster, landscape: landscape || poster, captions, references, source: referenceLink(clip.source) }];
    });
  }

  function clipMarkup(clip, index) {
    const title = escapeHtml(clip.title);
    const id = 'academy-wisdom-' + clip.id;
    const credit = clip.source && clip.credit ?
      `<a class="wisdom-credit" href="${escapeHtml(clip.source)}" target="_blank" rel="noopener noreferrer">Film by ${escapeHtml(clip.credit)}</a>` : '';
    const sources = clip.references.map(item => `<a class="wisdom-source" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Read ${escapeHtml(item.title)}</a>`).join('');
    const caption = clip.captions[0]?.text ?? '';
    const transcript = clip.captions.length ?
      `<p class="wisdom-screen-reader" id="${id}-transcript">${escapeHtml(clip.captions.map(cue => cue.text).join(' '))}</p>` : '';
    return `
      <article class="wisdom-entry academy-track-${clip.track}" data-wisdom-card="${index}" aria-labelledby="${id}">
        <div class="wisdom-atmosphere" aria-hidden="true"><img src="${escapeHtml(clip.landscape)}" loading="${index ? 'lazy' : 'eager'}" alt=""></div>
        ${transcript}
        <div class="wisdom-stage" data-frame>
          <div class="wisdom-media" data-inner>
            <video src="${escapeHtml(clip.video)}" poster="${escapeHtml(clip.poster)}" data-user="paused"
              width="450" height="800" muted playsinline loop preload="none" aria-hidden="true"></video>
          </div>
          <div class="wisdom-video-scrim" aria-hidden="true"></div>
          <div class="wisdom-tap" data-wisdom-tap aria-hidden="true"></div>
          <div class="wisdom-transport" aria-label="Reel playback controls">
            <button type="button" data-wisdom-playback aria-label="Play ${title}" title="Play">
              ${icon('play')}
            </button>
            ${clip.hasAudio ? `<button type="button" data-wisdom-mute aria-label="Unmute narration" aria-pressed="false" title="Unmute narration">${icon('muted')}</button>` : ''}
            ${clip.captions.length ? `<button type="button" data-wisdom-captions aria-label="Hide captions" aria-pressed="true" aria-describedby="${id}-transcript" title="Hide captions">${icon('captions')}</button>` : ''}
          </div>
          <div class="wisdom-social" aria-label="Reel counts">
            <div class="wisdom-like">
              <button type="button" aria-pressed="false" aria-label="Like ${title}" data-wisdom-like title="Like" disabled>
                ${icon('heart')}
              </button>
              <span data-wisdom-likes aria-label="Likes unavailable">–</span>
            </div>
            <div class="wisdom-views">
              ${icon('eye')}
              <span data-wisdom-views aria-label="Views unavailable">–</span>
            </div>
          </div>
          <p class="wisdom-caption" data-wisdom-cue aria-hidden="true"${caption ? '' : ' hidden'}>${escapeHtml(caption)}</p>
          <p class="wisdom-playback-error" data-wisdom-error role="status" hidden></p>
          <div class="wisdom-progress" aria-hidden="true"><span></span></div>
        </div>
        <div class="wisdom-details">
          <p class="wisdom-track">${filters[clip.track]}</p>
          <h3 id="${id}">${title}</h3>
          <p class="wisdom-text">${escapeHtml(clip.text)}</p>
          <div class="wisdom-actions">
            <button type="button" data-academy-course="${clip.courseId}" data-academy-glass="button"
              aria-label="Open full course for ${title}">Full course</button>
            ${sources}
            ${credit}
          </div>
        </div>
      </article>`;
  }

  function render(root, clips) {
    root.setAttribute('aria-labelledby', 'academy-wisdom-heading');
    const categories = Object.entries(filters).map(([id, name]) =>
      `<button type="button" data-wisdom-filter="${id}" aria-pressed="${id === 'all'}">${name}</button>`,
    ).join('');
    root.innerHTML = `
      <div class="wisdom-topbar">
        <header class="wisdom-header">
          <h2 id="academy-wisdom-heading">Wisdom</h2>
          <div class="wisdom-toolbar">
            <div class="wisdom-filters" aria-label="Filter reels">${categories}</div>
            <div class="wisdom-navigation" aria-label="Browse reels">
              <button type="button" data-wisdom-direction="-1" aria-label="Previous reel" title="Previous reel" disabled>${icon('up')}</button>
              <button type="button" data-wisdom-direction="1" aria-label="Next reel" title="Next reel">${icon('down')}</button>
            </div>
          </div>
        </header>
      </div>
      <canvas class="wisdom-canvas" aria-hidden="true"></canvas>
      <div class="wisdom-feed" data-gallery-grid>
        ${clips.map(clipMarkup).join('')}
      </div>
      <p class="wisdom-screen-reader" data-wisdom-status aria-live="polite"></p>`;
  }

  async function request(path, options) {
    const response = await fetch(api + path, { credentials: 'same-origin', ...options });
    if (!response.ok) throw new Error('Wisdom statistics unavailable');
    return response.json();
  }

  function writeStats(path, method, data) {
    return request(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  function isCount(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function viewKey(id) {
    const key = 'academy-wisdom-view:' + id;
    const random = () => typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) return saved;
      const value = random();
      sessionStorage.setItem(key, value);
      return value;
    } catch {
      return random();
    }
  }

  function wireFeed(root, clips) {
    root.setAttribute('data-wisdom-suspended', '');
    const status = root.querySelector('[data-wisdom-status]');
    const navPrevious = root.querySelector('[data-wisdom-direction="-1"]');
    const navNext = root.querySelector('[data-wisdom-direction="1"]');
    const entries = [...root.querySelectorAll('[data-wisdom-card]')].map((element, index) => {
      const video = element.querySelector('video');
      video.muted = true;
      return {
        clip: clips[index],
        element,
        frame: element.querySelector('[data-frame]'),
        inner: element.querySelector('[data-inner]'),
        tap: element.querySelector('[data-wisdom-tap]'),
        video,
        toggle: element.querySelector('[data-wisdom-playback]'),
        mute: element.querySelector('[data-wisdom-mute]'),
        captionToggle: element.querySelector('[data-wisdom-captions]'),
        cue: element.querySelector('[data-wisdom-cue]'),
        progress: element.querySelector('.wisdom-progress span'),
        error: element.querySelector('[data-wisdom-error]'),
        heart: element.querySelector('[data-wisdom-like]'),
        likes: element.querySelector('[data-wisdom-likes]'),
        views: element.querySelector('[data-wisdom-views]'),
        viewKey: viewKey(clips[index].id),
        choice: null,
        stats: null,
        pending: false,
        report: 'idle',
        watchTime: 0,
        lastVideoTime: null,
        lastUpdate: 0,
        queue: Promise.resolve(),
      };
    });

    const nativeGallery = window.AcademyWisdomGallery?.mount(root.querySelector('canvas'), entries.map((entry) => ({
      frame: entry.frame, inner: entry.inner, media: entry.video, depth: .02,
    })));
    if (!nativeGallery) root.dataset.wisdomRenderer = 'fallback';
    const connection = navigator.connection;
    let track = 'all';
    let current = null;
    let lastReel = null;
    let pendingFocus = null;
    let suspended = true;
    let animation;
    let needsMeasure = false;
    let measuredPosition;
    let sound = false;
    let captions = true;
    let touchStart = null;
    let wheelDirection = 0;
    let wheelAmount = 0;
    let wheelConsumed = false;
    let wheelTimer;
    let lastNavigation = -Infinity;
    let entrance = '';

    const visibleEntries = () => entries.filter(entry => !entry.element.hidden);
    const autoPlay = () => !motion.matches && !connection?.saveData && !connection?.effectiveType?.endsWith('2g');

    function announce(text) {
      status.textContent = text;
    }

    function applyStats(entry, data) {
      if (!data || !isCount(data.likes) || !isCount(data.views) || typeof data.liked !== 'boolean') return;
      entry.stats = data;
      entry.lastUpdate += 1;
      entry.heart.disabled = entry.pending;
      entry.heart.setAttribute('aria-pressed', String(data.liked));
      entry.heart.setAttribute('aria-label', `${data.liked ? 'Unlike' : 'Like'} ${entry.clip.title}`);
      entry.heart.title = data.liked ? 'Unlike' : 'Like';
      entry.likes.textContent = formatter.format(data.likes);
      entry.likes.setAttribute('aria-label', `${data.likes.toLocaleString()} likes`);
      entry.views.textContent = formatter.format(data.views);
      entry.views.setAttribute('aria-label', `${data.views.toLocaleString()} views`);
    }

    function loadStats() {
      const versions = entries.map(entry => entry.lastUpdate);
      return request('/stats').then(({ clips: stats }) => {
        entries.forEach((entry, index) => {
          if (entry.lastUpdate === versions[index]) applyStats(entry, stats?.[entry.clip.id]);
        });
      }).catch(() => {
        if (!entries.some(entry => entry.stats)) announce('Reel counts are unavailable right now.');
      });
    }

    function like(entry) {
      if (!entry.stats || entry.pending) return;
      entry.pending = true;
      entry.heart.disabled = true;
      const desired = !entry.stats.liked;
      entry.queue = entry.queue.then(async () => {
        try {
          const data = await writeStats('/' + entry.clip.id + '/like', 'PUT', { liked: desired });
          applyStats(entry, data);
        } catch {
          announce('Could not update your like. Please try again.');
        } finally {
          entry.pending = false;
          entry.heart.disabled = !entry.stats;
        }
      });
    }

    function reportView(entry) {
      if (entry.report !== 'idle') return;
      entry.report = 'pending';
      entry.queue = entry.queue.then(async () => {
        try {
          const data = await writeStats('/' + entry.clip.id + '/view', 'POST', { playId: entry.viewKey });
          applyStats(entry, data);
          entry.report = 'done';
        } catch {
          entry.report = 'unavailable';
        }
      });
    }

    function renderCue(entry) {
      const seconds = entry.video.currentTime;
      const cue = captions && entry.clip.captions.find(item => item.start <= seconds && item.end > seconds);
      const text = cue ? cue.text : '';
      entry.cue.hidden = !text;
      if (entry.cue.textContent !== text) entry.cue.textContent = text;
    }

    function trackPlayback(entry) {
      const time = entry.video.currentTime;
      const duration = entry.video.duration;
      if (Number.isFinite(duration) && duration > 0) {
        entry.progress.style.transform = `scaleX(${Math.min(1, time / duration)})`;
      }
      renderCue(entry);
      const previous = entry.lastVideoTime;
      entry.lastVideoTime = entry === current && !entry.video.paused && !suspended && !document.hidden ? time : null;
      if (entry.lastVideoTime === null || previous === null || time <= previous || time - previous > 1.5) return;
      entry.watchTime += time - previous;
      if (entry.watchTime >= 3) reportView(entry);
    }

    function updateSoundMix() {
      const audible = current && !current.video.paused && !current.video.muted && !suspended && !document.hidden;
      document.documentElement.toggleAttribute('data-academy-wisdom-audio', Boolean(audible));
    }

    function markPlaying(entry, playing) {
      updateSoundMix();
      entry.element.toggleAttribute('data-wisdom-playing', playing);
      entry.toggle.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} ${entry.clip.title}`);
      entry.toggle.title = playing ? 'Pause' : 'Play';
      entry.toggle.innerHTML = icon(playing ? 'pause' : 'play');
      if (!playing) entry.lastVideoTime = null;
    }

    function renderAudio(entry, muted) {
      if (entry.video.muted !== muted) entry.video.muted = muted;
      updateSoundMix();
      if (!entry.mute) return;
      entry.mute.innerHTML = icon(muted ? 'muted' : 'sound');
      entry.mute.setAttribute('aria-label', muted ? 'Unmute narration' : 'Mute narration');
      entry.mute.setAttribute('aria-pressed', String(!muted));
      entry.mute.title = muted ? 'Unmute narration' : 'Mute narration';
    }

    function setDesired(entry, play, immediate = false) {
      const desired = play ? 'playing' : 'paused';
      if (entry.video.dataset.user !== desired) entry.video.dataset.user = desired;
      if (!play && !entry.video.paused) entry.video.pause();
      if (!play || !entry.video.paused || (!immediate && nativeGallery)) return;
      entry.video.play().catch(() => {
        if (!immediate) return;
        entry.choice = 'pause';
        markPlaying(entry, false);
      });
    }

    function chooseEntry() {
      const height = window.innerHeight;
      let best = null;
      let score = -Infinity;
      for (const entry of visibleEntries()) {
        const box = entry.element.getBoundingClientRect();
        const visible = Math.min(height, box.bottom) - Math.max(0, box.top);
        const fraction = box.height > 0 ? visible / Math.min(height, box.height) : 0;
        if (fraction < .55) continue;
        const rank = fraction - Math.abs(box.top + box.height / 2 - height / 2) / height;
        if (rank > score) {
          best = entry;
          score = rank;
        }
      }
      return best;
    }

    function updateNav() {
      const shown = visibleEntries();
      const index = Math.max(0, shown.indexOf(current ?? lastReel));
      navPrevious.disabled = index === 0;
      navNext.disabled = index >= shown.length - 1;
    }

    function refresh() {
      animation = undefined;
      const bounds = root.getBoundingClientRect();
      const position = bounds.top + window.scrollY;
      if (needsMeasure || measuredPosition === undefined || Math.abs(position - measuredPosition) > .75) {
        nativeGallery?.measure();
        measuredPosition = position;
        needsMeasure = false;
      }
      const height = window.innerHeight;
      // Keep the terrain visible through the approach. The film and editorial
      // title enter together, then the controls arrive as the picture settles.
      const coverage = Math.min(height - bounds.top, bounds.bottom) / height;
      const reveal = Math.max(0, Math.min(1, (coverage - .18) / .42));
      const value = (motion.matches ? 1 : reveal * reveal * (3 - 2 * reveal)).toFixed(3);
      if (value !== entrance) {
        entrance = value;
        root.style.setProperty('--wisdom-arrival', value);
        root.toggleAttribute('data-wisdom-arriving', Number(value) > .01);
      }
      const courseOpen = document.getElementById('academy-course-dialog')?.hasAttribute('open');
      const pauseScene = document.hidden || courseOpen || bounds.top > height * 1.04 || bounds.bottom < -height * .04;
      if (pauseScene !== suspended) {
        suspended = pauseScene;
        root.toggleAttribute('data-wisdom-suspended', suspended);
        nativeGallery?.suspend(suspended);
      }
      const active = suspended ? null : chooseEntry();
      if (active !== current) {
        if (current) {
          current.element.removeAttribute('data-wisdom-active');
          current.lastVideoTime = null;
          if (!current.video.muted) renderAudio(current, true);
        }
        current = active;
        root.toggleAttribute('data-wisdom-engaged', Boolean(current));
        if (current) {
          lastReel = current;
          current.element.setAttribute('data-wisdom-active', '');
          renderAudio(current, !sound || !current.clip.hasAudio);
        }
        updateNav();
      }
      if (pendingFocus) {
        if (performance.now() > pendingFocus.expires || pendingFocus.origin !== document.activeElement) {
          pendingFocus = null;
        } else if (current === pendingFocus.entry && Math.abs(current.element.getBoundingClientRect().top) < 8) {
          pendingFocus = null;
          current.toggle.focus({ preventScroll: true });
        }
      }
      entries.forEach(entry => {
        const play = entry === current && entry.choice !== 'pause' &&
          (entry.choice === 'play' || autoPlay()) && !entry.video.error;
        setDesired(entry, play);
      });
    }

    function schedule(measure = false) {
      needsMeasure ||= measure;
      if (animation === undefined) animation = requestAnimationFrame(refresh);
    }

    function navigate(entry, { focus = false, immediate = false } = {}) {
      if (!entry) return false;
      const instant = immediate || motion.matches;
      const mode = instant ? 'instant' : 'smooth';
      lastNavigation = performance.now();
      pendingFocus = focus ? { entry, origin: document.activeElement, expires: lastNavigation + 1200 } : null;
      if (window.lenis?.scrollTo) {
        window.lenis.resize?.();
        const top = entry.element.getBoundingClientRect().top + window.scrollY;
        window.lenis.scrollTo(Math.max(0, top), { immediate: instant, duration: .55, force: true });
      } else entry.element.scrollIntoView({ behavior: mode, block: 'start' });
      schedule();
      return true;
    }

    function neighbor(direction, entry = current ?? lastReel) {
      const shown = visibleEntries();
      const index = shown.indexOf(entry);
      if (index < 0) return direction > 0 ? shown[0] : null;
      return shown[index + direction] ?? null;
    }

    function toggle(entry) {
      const play = entry.video.paused || entry.choice === 'pause';
      entry.choice = play ? 'play' : 'pause';
      if (play) {
        if (entry !== current) navigate(entry);
        for (const other of entries) if (other !== entry) setDesired(other, false);
        renderAudio(entry, !sound || !entry.clip.hasAudio);
      }
      setDesired(entry, play, true);
      nativeGallery?.ripple(entry.frame);
    }

    for (const entry of entries) {
      const { video, tap } = entry;
      entry.toggle.addEventListener('click', () => toggle(entry));
      tap.addEventListener('click', () => toggle(entry));
      entry.heart.addEventListener('click', () => like(entry));
      entry.mute?.addEventListener('click', () => {
        sound = video.muted;
        renderAudio(entry, !sound);
        if (sound && video.paused) {
          entry.choice = 'play';
          setDesired(entry, true, true);
        }
      });
      entry.captionToggle?.addEventListener('click', () => {
        captions = !captions;
        for (const candidate of entries) {
          candidate.captionToggle?.setAttribute('aria-pressed', String(captions));
          candidate.captionToggle?.setAttribute('aria-label', captions ? 'Hide captions' : 'Show captions');
          if (candidate.captionToggle) candidate.captionToggle.title = captions ? 'Hide captions' : 'Show captions';
          renderCue(candidate);
        }
      });
      video.addEventListener('playing', () => markPlaying(entry, true));
      video.addEventListener('pause', () => markPlaying(entry, false));
      video.addEventListener('error', () => {
        entry.error.textContent = 'Video unavailable';
        entry.error.hidden = false;
        entry.toggle.disabled = true;
        markPlaying(entry, false);
      });
      video.addEventListener('timeupdate', () => trackPlayback(entry));
    }

    root.querySelectorAll('[data-wisdom-filter]').forEach(button => {
      button.addEventListener('click', () => {
        const selected = button.dataset.wisdomFilter;
        if (selected === track) return;
        track = selected;
        const previously = current;
        root.querySelectorAll('[data-wisdom-filter]').forEach(item => {
          item.setAttribute('aria-pressed', String(item === button));
        });
        for (const entry of entries) entry.element.hidden = track !== 'all' && entry.clip.track !== track;
        const shown = visibleEntries();
        announce(`${shown.length} ${track === 'all' ? '' : filters[track] + ' '}${shown.length === 1 ? 'reel' : 'reels'}`);
        nativeGallery?.refreshPage();
        navigate(previously && shown.includes(previously) ? previously : shown[0], { immediate: true });
        updateNav();
        schedule(true);
      });
    });

    navPrevious.addEventListener('click', () => navigate(neighbor(-1)));
    navNext.addEventListener('click', () => navigate(neighbor(1)));

    // Lenis continues to own the window. Reels catch one gesture at a time
    // only when a neighboring reel exists in the requested direction.
    root.addEventListener('wheel', event => {
      if (!current || event.ctrlKey || !event.cancelable || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (current.element.getBoundingClientRect().top > window.innerHeight * .12) return;
      const direction = Math.sign(event.deltaY);
      if (!direction) return;
      if (direction !== wheelDirection) {
        wheelDirection = direction;
        wheelAmount = 0;
        wheelConsumed = false;
      }
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        wheelDirection = 0;
        wheelAmount = 0;
        wheelConsumed = false;
      }, 165);
      const next = neighbor(direction);
      if (!next && !wheelConsumed) return;
      event.preventDefault();
      event.lenisStopPropagation = true;
      if (wheelConsumed || performance.now() - lastNavigation < 390) return;
      wheelAmount += Math.abs(event.deltaY) * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
      if (wheelAmount >= 22 && navigate(next)) wheelConsumed = true;
    }, { passive: false });

    root.addEventListener('touchstart', event => {
      if (!current || event.touches.length !== 1 ||
          current.element.getBoundingClientRect().top > window.innerHeight * .12) return;
      const finger = event.touches[0];
      touchStart = { x: finger.clientX, y: finger.clientY, entry: current };
    }, { passive: true });
    root.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });
    root.addEventListener('touchend', event => {
      const start = touchStart;
      touchStart = null;
      const finger = event.changedTouches[0];
      if (!start || !finger) return;
      const delta = start.y - finger.clientY;
      if (Math.abs(delta) < 46 || Math.abs(delta) < Math.abs(start.x - finger.clientX) * 1.15) return;
      const next = neighbor(Math.sign(delta), start.entry);
      if (next) requestAnimationFrame(() => navigate(next));
    }, { passive: true });

    document.addEventListener('keydown', event => {
      if (!current || suspended || event.ctrlKey || event.metaKey || event.altKey ||
          event.target.closest?.('input,textarea,select,[contenteditable]')) return;
      const focusedInFeed = root.contains(document.activeElement);
      if (!focusedInFeed && document.activeElement !== document.body) return;
      const direction = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key];
      if (!direction) {
        if (event.key === ' ' && !event.target.closest?.('button,a,summary')) {
          event.preventDefault();
          toggle(current);
        }
        return;
      }
      const focus = focusedInFeed && !document.activeElement.closest('.wisdom-topbar');
      if (navigate(neighbor(direction), { focus })) event.preventDefault();
    });

    const dialog = document.getElementById('academy-course-dialog');
    if (dialog) new MutationObserver(() => schedule()).observe(dialog, { attributeFilter: ['open'] });
    if ('ResizeObserver' in window) new ResizeObserver(() => schedule(true)).observe(root);
    window.addEventListener('scroll', () => schedule(), { passive: true });
    window.addEventListener('resize', () => schedule(true), { passive: true });
    document.addEventListener('visibilitychange', () => schedule());
    motion.addEventListener('change', () => schedule());
    connection?.addEventListener?.('change', () => schedule());
    document.fonts?.ready.then(() => schedule(true));
    requestAnimationFrame(() => nativeGallery?.refreshPage());
    loadStats();
    schedule(true);
  }

  async function load(root) {
    root.classList.add('academy-wisdom');
    try {
      const response = await fetch('/academy/wisdom/clips.json?v=academy-principles-6');
      if (!response.ok) throw new Error('Wisdom reels could not be loaded');
      const clips = parseClips(await response.json());
      if (!clips.length) throw new Error('Wisdom reels are missing');
      render(root, clips);
      wireFeed(root, clips);
      root.dataset.wisdomReady = '';
      return true;
    } catch (error) {
      root.innerHTML = '<h2 id="academy-wisdom-heading">Wisdom</h2><p role="status">The reels are unavailable right now.</p>';
      console.warn('Wisdom reels initialization failed', error);
      return false;
    }
  }

  window.AcademyWisdomFeed = {
    mount() {
      const root = document.getElementById('academy-wisdom');
      if (!root) return Promise.resolve(false);
      return mountRequest ??= load(root);
    },
  };
})();

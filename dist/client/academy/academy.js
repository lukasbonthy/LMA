(() => {
  'use strict';

  const curriculum = window.AcademyCurriculum;
  const tracks = Object.entries(curriculum);
  let mounted = false;

  function escapeHtml(value) {
    const text = document.createElement('span');
    text.textContent = String(value);
    return text.innerHTML.replaceAll('"', '&quot;');
  }

  function heroMarkup() {
    const choices = tracks.map(([key, track]) => {
      return `<button type="button" class="academy-portal academy-track-${key}"
        data-academy-portal="${key}"
        data-academy-reel="${key}"
        aria-haspopup="dialog" aria-label="Play ${escapeHtml(track.label)} reel">
        <span class="academy-portal-label"><span class="academy-portal-reel-cue" aria-hidden="true"><span>Play</span><i></i><span>Reel</span></span></span><span class="academy-portal-subject" aria-hidden="true">${escapeHtml(track.label)}</span>
      </button>`;
    }).join('');

    return `
      <div class="academy-topbar">
        <a class="academy-brand" href="#academy-hero-root" aria-label="Lukas’s Mindset Academy home">
          <img class="academy-brand-symbol" src="/academy/brand/symbol.svg?v=academy-studio-2" width="38" height="38" alt="" aria-hidden="true">
          <span><strong>Lukas’s Mindset</strong><small>Academy</small></span>
        </a>
        <nav class="academy-header-nav" aria-label="Academy navigation">
          <a class="academy-library-link" data-academy-glass="button" href="#academy-course-library" aria-label="Course library"><span class="academy-nav-name">Course library</span><span class="academy-nav-short">Courses</span></a>
          <a class="academy-library-link" data-academy-glass="button" href="#academy-wisdom" aria-label="Wisdom feed">Wisdom<span class="academy-nav-suffix">&nbsp;feed</span></a>
        </nav>
      </div>
      <div class="academy-portals" role="group" aria-label="Choose a course">${choices}</div>
      <a class="academy-scroll" href="#content" aria-label="Scroll to About the academy">Scroll to explore<span aria-hidden="true"></span></a>`;
  }

  function createCourseDialog() {
    const dialog = document.createElement('dialog');
    dialog.id = 'academy-course-dialog';
    dialog.className = 'academy-course-dialog';
    dialog.dataset.view = 'world';
    dialog.dataset.renderer = 'loading';
    dialog.setAttribute('aria-labelledby', 'academy-course-name');
    dialog.setAttribute('data-lenis-prevent', '');
    dialog.innerHTML = `
      <div class="academy-world-scene">
        <picture><source id="academy-course-cover-mobile" media="(max-aspect-ratio: 4/5)"><img id="academy-course-cover" alt="" decoding="async"></picture>
        <div id="academy-native-mount" aria-hidden="true"></div>
        <div class="academy-world-scrim" aria-hidden="true"></div>
        <button type="button" id="academy-sculpture-hit" aria-label="Open selected lesson" hidden>
          <span id="academy-sculpture-label" data-academy-glass="tag" aria-hidden="true">Open lesson</span>
        </button>
      </div>
      <header class="academy-world-topbar">
        <div class="academy-world-signature academy-brand">
          <img class="academy-brand-symbol" src="/academy/brand/symbol.svg?v=academy-studio-2" alt="" width="38" height="38">
          <span><strong>Lukas’s Mindset</strong><small>Academy</small></span>
        </div>
        <div class="academy-world-top-actions">
          <button type="button" class="academy-world-map" data-academy-glass="button" data-academy-map>Course overview</button>
          <button type="button" class="academy-close-course" data-academy-glass="button" data-academy-close aria-label="Close course">Close <span aria-hidden="true"></span></button>
        </div>
      </header>
      <div class="academy-course-intro">
        <div class="academy-course-facts"><span id="academy-course-track"></span><span id="academy-course-meta"></span></div>
        <h2 id="academy-course-name"></h2>
        <p id="academy-course-description"></p>
        <div id="academy-project-brief"><h3>Course project</h3><p id="academy-project"></p></div>
      </div>
      <footer class="academy-world-bottom">
        <div class="academy-world-actions">
          <button type="button" id="academy-enter-lesson" data-academy-glass="primary">Begin lesson</button>
          <p id="academy-world-hint"></p>
          <div class="academy-world-progress-meter">
            <p id="academy-course-progress" role="status"></p>
            <progress id="academy-course-meter" value="0" max="1" aria-label="Course progress"></progress>
          </div>
        </div>
        <nav class="academy-world-lesson-nav" data-academy-glass="rail" aria-label="Course lessons"><ol id="academy-lesson-list"></ol></nav>
      </footer>
      <section class="academy-reading-sheet" aria-labelledby="academy-lesson-title">
        <article class="academy-lesson-panel" data-academy-lesson-pane>
          <p class="academy-eyebrow" id="academy-lesson-number"></p>
          <h3 id="academy-lesson-title"></h3>
          <div id="academy-lesson-body"></div>
          <details id="academy-reader-project" class="academy-study-disclosure academy-reader-project">
            <summary>Course project</summary><p id="academy-reader-project-text"></p>
          </details>
          <section class="academy-practice academy-assignment">
            <h4>Your assignment</h4>
            <p id="academy-lesson-practice"></p>
            <details class="academy-study-disclosure" id="academy-work">
              <summary>Write your response</summary>
              <label for="academy-response" class="academy-response-label">Your chapter notes</label>
              <textarea id="academy-response" rows="5" spellcheck="true" aria-describedby="academy-storage-note"></textarea>
              <p class="academy-storage-note" id="academy-storage-note"></p>
            </details>
            <details class="academy-study-disclosure" id="academy-self-review">
              <summary>Check your work</summary>
              <p id="academy-feedback"></p>
            </details>
            <details class="academy-study-disclosure" id="academy-workshop" hidden>
              <summary>Open the guided exercise</summary>
              <div id="academy-lesson-activity" hidden></div>
            </details>
          </section>
          <section class="academy-reading-list" id="academy-resources" aria-labelledby="academy-sources-title">
            <h4 id="academy-sources-title">Read &amp; watch</h4>
            <ul id="academy-sources-list"></ul>
          </section>
        </article>
        <footer class="academy-lesson-controls" aria-label="Lesson actions">
          <button type="button" id="academy-prev-lesson" data-academy-glass="button">Previous</button>
          <button type="button" id="academy-complete-lesson" data-academy-glass="primary">Mark complete</button>
          <button type="button" id="academy-next-lesson" data-academy-glass="button">Next lesson</button>
        </footer>
      </section>`;
    document.body.append(dialog);
    return dialog;
  }

  function scrollTo(target) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top);
    if (window.lenis?.scrollTo) {
      window.lenis.resize();
      window.lenis.scrollTo(top, { immediate: reduce, duration: .8, force: true });
    } else {
      window.scrollTo({ top, behavior: reduce ? 'instant' : 'smooth' });
    }
  }

  function wireNavigation() {
    const anchors = new Set(['#content', '#academy-hero-root', '#academy-course-library', '#academy-wisdom']);
    document.addEventListener('click', (event) => {
      const link = event.target.closest?.('a[href^="#"]');
      if (!anchors.has(link?.hash) || event.defaultPrevented ||
          event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (window.location.hash !== link.hash) history.pushState(null, '', link.hash);
      scrollTo(target);
      if (target.hasAttribute('tabindex')) target.focus({ preventScroll: true });
    });

    const initialAnchor = window.location.hash;
    const initialTarget = anchors.has(initialAnchor) && document.getElementById(initialAnchor.slice(1));
    if (initialTarget) {
      const tryInitialScroll = () => {
        if (document.querySelector('[class*="SitePreloader_sitePreloader"]')) return false;
        if (window.location.hash === initialAnchor) {
          const ready = initialAnchor === '#academy-wisdom' ? window.AcademyWisdomFeed?.mount() : undefined;
          Promise.resolve(ready).then(() => requestAnimationFrame(() => {
            if (window.location.hash === initialAnchor) scrollTo(initialTarget);
          }));
        }
        return true;
      };
      if (tryInitialScroll()) return;
      const loader = new MutationObserver(() => {
        if (tryInitialScroll()) loader.disconnect();
      });
      loader.observe(document.getElementById('__next'), { childList: true, subtree: true });
    }
  }

  function wireGalleryProgress(gallery) {
    if (!gallery) return;

    function renderProgress(marker, status = window.AcademyCourses.progress(marker.dataset.courseProgress)) {
      marker.hidden = !status.completed;
      marker.textContent = status.finished ? 'Course complete' : `${status.completed}/${status.total} complete`;
    }

    function renderNewMarkers(element) {
      if (element.matches('[data-course-progress]')) renderProgress(element);
      for (const marker of element.querySelectorAll('[data-course-progress]')) renderProgress(marker);
    }

    renderNewMarkers(gallery);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) renderNewMarkers(node);
        }
      }
    });
    observer.observe(gallery, { childList: true, subtree: true });

    document.addEventListener('academy:progress', ({ detail }) => {
      for (const marker of gallery.querySelectorAll('[data-course-progress]')) {
        if (marker.dataset.courseProgress === detail.courseId) renderProgress(marker, detail);
      }
    });
  }

  function mount() {
    if (mounted) return;
    const hero = document.getElementById('academy-hero-root');
    if (!hero) return;
    mounted = true;

    hero.innerHTML = heroMarkup();
    window.AcademyPortals.bind(hero.querySelector('.academy-portals'));
    createCourseDialog();
    const library = document.getElementById('academy-course-library');
    if (library) {
      const feed = document.createElement('section');
      feed.id = 'academy-wisdom';
      feed.tabIndex = -1;
      library.after(feed);
      window.AcademyWisdomFeed?.mount();
    }
    wireNavigation();
    if (window.AcademyCourses.init(curriculum)) wireGalleryProgress(document.getElementById('academy-course-library'));
    document.documentElement.classList.add('academy-ready');
  }

  if (document.documentElement.hasAttribute('data-academy-mounted')) mount();
  else window.addEventListener('academy:mount', mount, { once: true });
})();

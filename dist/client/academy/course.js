(() => {
  'use strict';

  const storagePrefix = 'lukas-mindset-academy:v2:';
  const previousEditionPrefix = 'lukas-mindset-academy:v1:';
  const sessionProgress = new Map();
  let stage;
  let sceneRequest = 0;
  let pickedFrom;
  let resumeLesson = -1;
  let previewIndex = -1;
  let leavingCourse = false;
  let exitFade;
  const lowMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let courseDialog;
  let elements;
  let activeCourse;
  let activeLesson = 0;
  let returnFocus;
  let player;
  const courses = new Map();
  const footage = {
    'plan-paycheck': ['olia danilevich', 'Using a calculator and writing', 'using-a-calculator-and-writing-5466772'],
    'make-useful-work': ['Ono Kosuki', 'A carpenter shaving wood', 'close-up-shot-of-a-carpenter-shaving-wood-5972632'],
    'read-the-whole-thought': ['Thirdman', 'A person reading the Bible', 'a-person-reading-the-bible-8468912'],
    'bring-honest-words': ['Anna Shvets', 'A woman praying in church', 'woman-praying-in-church-6656869'],
    'start-with-one-action': ['K2 Production', 'A person writing in a notebook', 'close-up-shot-of-a-person-writing-in-the-notebook-8824734'],
    'take-the-next-step': ['Florian Delée', 'A misty mountain hike', 'aerial-view-of-misty-mountain-hike-at-sunrise-35274206'],
  };
  const backgroundFootage = {
    'money-foundations': 'plan-paycheck', 'earn-with-value': 'make-useful-work', 'investing-basics': 'plan-paycheck',
    'start-with-jesus': 'read-the-whole-thought', 'read-scripture-well': 'read-the-whole-thought', 'prayer-and-discipleship': 'bring-honest-words',
    'build-discipline': 'start-with-one-action', 'focus-on-purpose': 'start-with-one-action', 'handle-setbacks': 'take-the-next-step',
  };

  const select = (name) => document.getElementById('academy-' + name);

  function readProgress(key) {
    if (sessionProgress.has(key)) return sessionProgress.get(key);
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeProgress(key, value) {
    try {
      localStorage.setItem(key, value);
      sessionProgress.delete(key);
      return true;
    } catch {
      sessionProgress.set(key, value);
      return false;
    }
  }

  function courseKey(courseId, prefix = storagePrefix) {
    return prefix + encodeURIComponent(courseId) + ':';
  }

  function lessonKey(course, index) {
    return courseKey(course.id) + 'lesson:' + index;
  }

  function isComplete(course, index) {
    return readProgress(lessonKey(course, index)) === '1';
  }

  function progress(courseId) {
    const course = courses.get(courseId);
    const total = course?.lessons.length ?? 0;
    const completed = course?.lessons.filter((_, index) => isComplete(course, index)).length ?? 0;
    return { completed, total, finished: total > 0 && completed === total };
  }

  function emitProgress(courseId) {
    document.dispatchEvent(new CustomEvent('academy:progress', {
      detail: { courseId, ...progress(courseId) },
    }));
  }

  function completedLessons() {
    return activeCourse.lessons.flatMap((lesson, index) => isComplete(activeCourse, index) ? [index] : []);
  }

  function renderLessonList() {
    const list = elements['lesson-list'];
    const useListItems = list.tagName === 'UL' || list.tagName === 'OL';

    list.replaceChildren(...activeCourse.lessons.map((lesson, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'academy-lesson-button';
      button.dataset.academyLesson = index;

      const icon = document.createElement('span');
      icon.className = 'academy-lesson-icon';
      icon.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.className = 'academy-lesson-label';
      label.textContent = lesson.title;
      button.append(icon, label);

      if (!useListItems) return button;
      const item = document.createElement('li');
      item.append(button);
      return item;
    }));
  }

  function renderProgress() {
    const status = progress(activeCourse.id);
    const indicator = elements['course-progress'];
    const currentComplete = isComplete(activeCourse, activeLesson);
    const progressText = status.completed + ' of ' + status.total + ' lessons complete';

    indicator.textContent = progressText;
    elements['course-meter'].max = status.total;
    elements['course-meter'].value = status.completed;

    for (const button of elements['lesson-list'].querySelectorAll('[data-academy-lesson]')) {
      const index = Number(button.dataset.academyLesson);
      const completed = isComplete(activeCourse, index);
      button.dataset.complete = String(completed);
      button.querySelector('.academy-lesson-icon').textContent = completed ? '✓' : String(index + 1).padStart(2, '0');
      button.setAttribute('aria-label', 'Lesson ' + (index + 1) + '. ' + activeCourse.lessons[index].title + (completed ? '. Completed' : ''));
      if (index === activeLesson) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }

    const number = String(activeLesson + 1).padStart(2, '0');
    const label = activeCourse.lessons[activeLesson].title;
    const action = status.finished ? 'Revisit' : resumeLesson === activeLesson ? 'Resume' :
      (resumeLesson < 0 && activeLesson === 0 ? 'Begin' : 'Open');
    elements['enter-lesson'].textContent = action + ' lesson ' + number;
    elements['enter-lesson'].setAttribute('aria-label', action + ' lesson ' + (activeLesson + 1) + '. ' + label);
    elements['sculpture-label'].textContent = courseDialog.dataset.view === 'lesson' ? 'Drag to rotate' : 'Enter lesson ' + number;
    const sculpt = elements['sculpture-hit'];
    sculpt.setAttribute('aria-label', courseDialog.dataset.view === 'lesson'
      ? 'Rotate the sculpture with the left and right arrow keys'
      : 'Enter lesson ' + (activeLesson + 1) + '. ' + label);
    stage?.setLesson(activeLesson, completedLessons());

    const completionButton = elements['complete-lesson'];
    completionButton.textContent = currentComplete ? 'Lesson complete' : 'Mark complete';
    completionButton.setAttribute('aria-disabled', String(currentComplete));
    completionButton.dataset.complete = String(currentComplete);
    elements['prev-lesson'].disabled = activeLesson === 0;
    elements['next-lesson'].textContent = activeLesson === status.total - 1 ? 'Course overview' : 'Next lesson';
    player?.setChapterProgress(activeCourse, activeLesson, status, isComplete);
  }

  function textElement(tag, content, className) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = content;
    return el;
  }

  function createClassPlayer(dialog, refs) {
    const reader = refs['reader-scroll'];
    const tray = reader.parentElement;
    const extras = document.createElement('div');
    extras.className = 'academy-class-extras';
    extras.innerHTML = `
      <h4 class="academy-class-section-title">Lesson materials</h4>
      <div class="academy-class-tabs" role="tablist" aria-label="Lesson materials">
        <button type="button" role="tab" id="class-tab-transcript" aria-controls="class-transcript">Transcript</button>
        <button type="button" role="tab" id="class-tab-notes" aria-controls="class-notes">Notes</button>
        <button type="button" role="tab" id="class-tab-sources" aria-controls="class-sources">Sources</button>
      </div>
      <section role="tabpanel" id="class-transcript" aria-labelledby="class-tab-transcript" tabindex="0">
        <div class="academy-class-pane-head"><h4>Lesson transcript</h4><button type="button" data-class-print>Print</button></div>
        <div data-class-transcript class="academy-film-transcript"></div>
        <details class="academy-study-disclosure" data-class-study><summary>View study guide</summary></details>
      </section>
      <section role="tabpanel" id="class-notes" aria-labelledby="class-tab-notes" tabindex="0"></section>
      <section role="tabpanel" id="class-sources" aria-labelledby="class-tab-sources" tabindex="0"></section>`;

    const header = document.createElement('div');
    header.className = 'academy-class-header';
    const time = textElement('span', '', 'academy-class-duration');
    const objective = textElement('p', '', 'academy-class-objective');
    const meta = document.createElement('div');
    meta.className = 'academy-class-meta';
    const chaptersJump = textElement('button', 'All chapters', 'academy-class-jump');
    chaptersJump.type = 'button';
    chaptersJump.setAttribute('aria-controls', 'academy-chapter-gallery');
    time.title = 'Lesson duration';
    meta.append(chaptersJump, time);
    header.append(refs['lesson-number'], refs['lesson-title'], objective, meta);

    const player = document.createElement('div');
    player.className = 'academy-film';
    player.innerHTML = `
      <div class="academy-film-stage" role="group" aria-label="Lesson player" tabindex="0">
        <img class="academy-film-episode-still" alt="" decoding="async" draggable="false">
        <video class="academy-film-motion" preload="metadata" loop muted playsinline disablepictureinpicture disableremoteplayback controlslist="nodownload noplaybackrate noremoteplayback" aria-hidden="true" tabindex="-1"></video>
        <video class="academy-film-feature" preload="metadata" playsinline disablepictureinpicture disableremoteplayback aria-label="Lesson video" hidden></video>
        <audio preload="metadata"></audio>
        <div class="academy-film-shade" aria-hidden="true"></div>
        <div class="academy-film-visual" aria-hidden="true" hidden></div>
        <div class="academy-film-cover">
          <button type="button" class="academy-film-start ReelControls_playBadge__VFKaB" aria-label="Play lesson">
            <svg viewBox="0 0 24 24" class="ReelControls_playIcon__LkTrA" aria-hidden="true"><path d="M5 3.7c0-1.1 1.1-1.7 2.1-1.1l14 8.4c.9.5.9 1.6 0 2.1l-14 8.3C6.1 22 5 21.4 5 20.2Z"/></svg>
          </button>
        </div>
        <div class="academy-film-cue" data-film-captions aria-hidden="true">
          <span class="academy-film-cue-number"></span><strong></strong><p></p>
        </div>
        <p class="academy-film-subtitle" aria-hidden="true" hidden></p>
        <p class="academy-film-status" role="status"></p>
        <div class="academy-film-controls ReelControls_controls__HXaFV" role="group" aria-label="Playback controls" data-cursor-ring>
          <button type="button" class="academy-film-toggle" aria-label="Play" title="Play or pause (K)"><span class="academy-film-play-icon" aria-hidden="true"></span></button>
          <span class="academy-film-time ReelControls_time__fkkk2" aria-hidden="true"><span data-film-position>0:00</span><span class="academy-film-total"> / <span data-film-duration>0:00</span></span></span>
          <div class="academy-scrub-track">
            <input type="range" class="academy-film-seek" min="0" max="1" value="0" step="0.05" aria-label="Seek lesson">
            <span class="academy-scrub-tip" data-scrub-tip aria-hidden="true" hidden><time></time><span data-scrub-label></span></span>
          </div>
          <button type="button" data-film-cc aria-label="Lesson captions" aria-pressed="true" title="Captions (C)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.75" y="5.25" width="18.5" height="13.5" rx="3.2" fill="none" stroke="currentColor" stroke-width="1.55"/><path d="M10 10a2.7 2.7 0 1 0 0 4m7-4a2.7 2.7 0 1 0 0 4" stroke="currentColor" fill="none" stroke-width="1.4" stroke-linecap="round"/></svg>
          </button>
          <button type="button" data-film-mute aria-label="Mute lesson" title="Sound (M)" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3l4-3.5v12l-4-3.5H4Z" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linejoin="round"/><g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path data-film-wave d="M15 9.5a3.5 3.5 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10"/><path data-film-silence d="m15.5 9.5 5 5m0-5-5 5"/></g></svg></button>
          <button type="button" data-class-theater aria-label="Expand theater view" aria-pressed="false" title="Theater view"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5.7" width="19" height="12.6" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.65"/><path d="M5.5 14.75h13" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.45"/></svg></button>
          <button type="button" data-film-full aria-label="Fullscreen lesson" title="Fullscreen (F)" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5m11-5v5h-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        </div>
      </div>
      <nav class="academy-film-beats" aria-label="Lesson segments"></nav>
      <div class="academy-film-companion" hidden></div>`;

    const aside = document.createElement('aside');
    aside.className = 'academy-class-chapters';
    aside.id = 'academy-chapter-gallery';
    aside.innerHTML = `
      <header><h4 class="academy-class-section-title" tabindex="-1">Chapters</h4><p class="academy-class-count"></p><progress value="0" max="1" aria-label="Course progress"></progress></header>
      <ol aria-label="Course chapters"></ol>`;
    chaptersJump.addEventListener('click', () => {
      aside.scrollIntoView({ block: 'start', behavior: reduce.matches ? 'instant' : 'smooth' });
      aside.querySelector('h4').focus({ preventScroll: true });
    });

    const study = extras.querySelector('[data-class-study]');
    study.append(refs['lesson-body'], refs['reader-project']);
    document.getElementById('academy-sources-title').textContent = 'Sources and further viewing';
    extras.querySelector('#class-sources').append(refs.resources);
    const legacyNotes = document.createElement('details');
    legacyNotes.className = 'academy-study-disclosure';
    legacyNotes.hidden = true;
    const legacyText = document.createElement('p');
    legacyText.style.whiteSpace = 'pre-wrap';
    legacyText.style.overflowWrap = 'anywhere';
    legacyNotes.append(textElement('summary', 'Notes from the previous edition'), legacyText);
    extras.querySelector('#class-notes').append(reader.querySelector('.academy-assignment'), legacyNotes);
    refs['work'].querySelector('summary').textContent = 'My private notes';
    refs['self-review'].querySelector('summary').textContent = 'Review your approach';

    const content = document.createElement('div');
    content.className = 'academy-class-content';
    const screening = document.createElement('div');
    screening.className = 'academy-class-screening';
    screening.append(header, player, tray.querySelector('.academy-lesson-controls'));
    content.append(screening, aside, extras);
    for (const section of content.children) section.setAttribute('data-class-scroll-section', '');
    reader.replaceChildren(content);

    const tabs = Array.from(extras.querySelectorAll('[role="tab"]'));
    const tablist = extras.querySelector('[role="tablist"]');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const panels = tabs.map(button => extras.querySelector('#' + button.getAttribute('aria-controls')));
    const sheet = document.createElement('div');
    sheet.className = 'academy-material-pages';
    extras.append(sheet);
    sheet.append(...panels);
    let selectedPanel, materialAnimations = [];
    function settlePanels() {
      for (const animation of materialAnimations) animation.cancel();
      materialAnimations = [];
      for (const panel of panels) {
        panel.removeAttribute('data-leaving');
        panel.hidden = panel !== selectedPanel;
      }
    }
    const horizontalTabs = matchMedia('(max-width: 670px)');
    const setTabOrientation = () => tablist.setAttribute('aria-orientation', horizontalTabs.matches ? 'horizontal' : 'vertical');
    horizontalTabs.addEventListener('change', setTabOrientation);
    setTabOrientation();
    function activateTab(index, focus = false) {
      const next = panels[index];
      if (next === selectedPanel) return;
      const previous = selectedPanel;
      const height = sheet.getBoundingClientRect().height;
      const previousOpacity = previous ? getComputedStyle(previous).opacity : '1';
      settlePanels();
      selectedPanel = next;
      tabs.forEach((button, i) => {
        const selected = i === index;
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
        panels[i].hidden = !selected;
        panels[i].inert = !selected;
      });
      if (focus) tabs[index].focus({ preventScroll: true });
      if (!previous || reduce.matches || !sheet.animate) return;
      const nextHeight = next.getBoundingClientRect().height;
      previous.dataset.leaving = '';
      previous.hidden = false;
      const timing = { duration: 310, easing: 'cubic-bezier(.22,.72,.22,1)' };
      const resize = sheet.animate([{ height: height + 'px' }, { height: nextHeight + 'px' }], timing);
      materialAnimations = [
        resize,
        previous.animate([{opacity: previousOpacity}, {opacity: 0}], {duration: 145, fill:'both'}),
        next.animate([{opacity: 0}, {opacity: 1}], timing),
      ];
      resize.onfinish = () => { if (materialAnimations[0] === resize) settlePanels(); };
    }
    tabs.forEach((button, index) => {
      button.addEventListener('click', () => activateTab(index));
      button.addEventListener('keydown', (event) => {
        const offsets = horizontalTabs.matches ? { ArrowLeft: -1, ArrowRight: 1 } :
          { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
          event.key in offsets ? (index + offsets[event.key] + tabs.length) % tabs.length : -1;
        if (next < 0) return;
        event.preventDefault();
        activateTab(next, true);
      });
    });
    extras.querySelector('[data-class-print]').addEventListener('click', () => window.print());
    activateTab(0);

    const frame = player.querySelector('.academy-film-stage');
    const episodeStill = player.querySelector('.academy-film-episode-still');
    const motion = player.querySelector('.academy-film-motion');
    const feature = player.querySelector('.academy-film-feature');
    const narration = player.querySelector('audio');
    const start = player.querySelector('.academy-film-start');
    const toggle = player.querySelector('.academy-film-toggle');
    const seek = player.querySelector('.academy-film-seek');
    const mute = player.querySelector('[data-film-mute]');
    const captions = player.querySelector('[data-film-cc]');
    const full = player.querySelector('[data-film-full]');
    const position = player.querySelector('[data-film-position]');
    const durationLabel = player.querySelector('[data-film-duration]');
    const beatList = player.querySelector('.academy-film-beats');
    const cue = player.querySelector('.academy-film-cue');
    const visual = player.querySelector('.academy-film-visual');
    const subtitle = player.querySelector('.academy-film-subtitle');
    const status = player.querySelector('.academy-film-status');
    const transcript = extras.querySelector('[data-class-transcript]');
    const companion = player.querySelector('.academy-film-companion');
    const controls = frame.querySelector('.academy-film-controls');
    let media, episode, beatStarts, beats = [], cues = [], slices = [], frameId, previousFrame, renderingBeat = -1;
    let generation = 0;
    let duration = 0, playbackTime = 0, playing = false, started = false, showCaptions = true;
    let storedMuted = false;
    let cueReveal, chapterStripCourse, idleTimer;
    let smallFilm = false, resumeAfterDrag = false, ambientPath = '';

    function layoutAids() {
      const compact = frame.clientWidth > 0 && frame.clientWidth <= 620 &&
        !frame.hasAttribute('data-theater-active') && document.fullscreenElement !== frame;
      if (compact !== smallFilm) {
        smallFilm = compact;
        if (compact) companion.append(cue, visual);
        else {
          frame.insertBefore(visual, subtitle);
          frame.insertBefore(cue, subtitle);
        }
      }
      companion.hidden = !compact || !started;
      frame.toggleAttribute('data-aids-below', compact);
    }
    new ResizeObserver(layoutAids).observe(frame);
    new MutationObserver(layoutAids).observe(frame, { attributes: true, attributeFilter: ['data-theater-active'] });

    function wakeControls() {
      clearTimeout(idleTimer);
      frame.removeAttribute('data-controls-idle');
      if (!playing) return;
      idleTimer = setTimeout(() => {
        if (playing && !controls.matches(':hover, :has(:focus-visible), :has([data-scrubbing])')) {
          frame.dataset.controlsIdle = '';
        }
      }, 3000);
    }

    const clock = window.AcademyFilmTransport.clock;

    function safeAsset(path, type) {
      if (typeof path !== 'string' || !path.startsWith('/academy/') || path.includes('..')) return '';
      return type.test(path) ? path : '';
    }

    function showImage(node, source, courseId) {
      const backup = '/academy/media/' + courseId + '.webp';
      node.onerror = () => {
        node.onerror = null;
        if (node.getAttribute('src') !== backup) node.src = backup;
      };
      node.src = source || backup;
    }

    function stillPath(courseId, index) {
      return '/academy/frames/' + courseId + '-' + String(index + 1).padStart(2, '0') + '.webp';
    }

    function segmentReveal() {
      if (!started || reduce.matches || !cue.animate) return;
      cueReveal?.cancel();
      cueReveal = cue.animate([
        { opacity: .24, transform: 'translateY(7px)' }, { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 340, easing: 'cubic-bezier(.2,.68,.26,1)' });
    }

    function setDuration(value) {
      duration = value;
      let cursor = 0;
      const weights = beats.map(({ title, caption }) => Math.max(10, (title + ' ' + caption).split(/\s+/).length));
      const total = weights.reduce((sum, count) => sum + count, 0) || 1;
      slices = Array.isArray(beatStarts) && beatStarts.length === beats.length && beatStarts[0] === 0 &&
        beatStarts.every((start, index) => Number.isFinite(start) && start < value && (!index || start > beatStarts[index - 1]))
        ? beatStarts : beats.map((_, index) => {
        const begin = cursor;
        cursor += duration * weights[index] / total;
        return begin;
      });
      seek.max = String(duration);
      time.textContent = clock(duration);
      durationLabel.textContent = clock(duration);
    }

    function paint() {
      const i = Math.max(0, slices.findLastIndex(value => value <= playbackTime));
      updateCutaway();
      if (i !== renderingBeat && beats[i]) {
        const beat = beats[i];
        renderingBeat = i;
        cue.querySelector('span').textContent = 'Part ' + (i + 1) + ' of ' + beats.length;
        cue.querySelector('strong').textContent = beat.title;
        cue.querySelector('p').textContent = beat.caption;
        cue.dataset.beat = i;
        window.AcademyFilmVisuals?.draw(visual, beat.visual);
        segmentReveal();
        for (const [index, button] of Array.from(beatList.children).entries()) {
          if (index === i) button.setAttribute('aria-current', 'step');
          else button.removeAttribute('aria-current');
          button.style.setProperty('--segment-played', index < i ? '1' : '0');
        }
      }
      const currentButton = beatList.children[i];
      if (currentButton && slices.length) {
        const length = (slices[i + 1] ?? duration) - slices[i];
        const proportion = Math.min(1, Math.max(0, (playbackTime - slices[i]) / (length || 1)));
        const progress = proportion.toFixed(3);
        if (currentButton.style.getPropertyValue('--segment-played') !== progress)
          currentButton.style.setProperty('--segment-played', progress);
        if (started && transcript.children[i]?.getAttribute('aria-current') !== 'time') {
          transcript.querySelector('[aria-current]')?.removeAttribute('aria-current');
          transcript.children[i]?.setAttribute('aria-current', 'time');
        }
      }
      const caption = showCaptions && started && media && cues.find(({ start, end }) => start <= playbackTime && end > playbackTime);
      const captionText = caption?.text ?? '';
      if (subtitle.textContent !== captionText) subtitle.textContent = captionText;
      subtitle.hidden = !captionText;
      const timeText = clock(playbackTime);
      if (position.textContent !== timeText) position.textContent = timeText;
      seek.value = String(playbackTime);
      const timeDescription = timeText + ' of ' + clock(duration);
      if (seek.getAttribute('aria-valuetext') !== timeDescription) seek.setAttribute('aria-valuetext', timeDescription);
      seek.style.setProperty('--film-progress', (playbackTime / (duration || 1) * 100) + '%');
      if (frame.dataset.started !== String(started)) {
        frame.dataset.started = String(started);
        companion.hidden = !smallFilm || !started;
      }
      if (frame.dataset.playing !== String(playing)) {
        frame.dataset.playing = String(playing);
        toggle.dataset.playing = String(playing);
        toggle.setAttribute('aria-label', playing ? 'Pause' : 'Play');
        start.tabIndex = playing ? -1 : 0;
        start.setAttribute('aria-label', playbackTime >= duration ? 'Replay lesson' : started ? 'Resume lesson' : 'Play lesson');
        wakeControls();
      }
      document.documentElement.toggleAttribute('data-academy-listening', Boolean(media && playing && !storedMuted));
      if (frame.dataset.captions !== String(showCaptions)) {
        frame.dataset.captions = String(showCaptions);
        captions.setAttribute('aria-pressed', String(showCaptions));
      }
      if (mute.getAttribute('aria-pressed') !== String(storedMuted)) {
        mute.setAttribute('aria-pressed', String(storedMuted));
        mute.setAttribute('aria-label', (storedMuted ? 'Unmute' : 'Mute') + ' lesson');
      }
    }

    function stopClock() {
      cancelAnimationFrame(frameId);
      frameId = undefined;
      previousFrame = undefined;
    }

    function beginClock() {
      if (frameId === undefined) frameId = requestAnimationFrame(tick);
    }

    function cutawayStart() { return Math.min(3.6, duration * .1); }

    function alignFootage() {
      if (!frame.hasAttribute('data-cutaway') || !Number.isFinite(motion.duration) || !motion.duration) return;
      const offset = Math.max(0, playbackTime - cutawayStart()) % motion.duration;
      if (Math.abs(motion.currentTime - offset) > .2) motion.currentTime = offset;
    }

    function updateCutaway() {
      const last = slices.length > 2 ? slices[slices.length - 1] : duration - 2;
      const visible = Boolean(episode && started && !reduce.matches && !motion.dataset.failed &&
        motion.hasAttribute('src') && playbackTime >= cutawayStart() && playbackTime < last);
      if (visible === frame.hasAttribute('data-cutaway')) return;
      frame.toggleAttribute('data-cutaway', visible);
      if (visible) alignFootage();
      syncBackground();
    }

    function syncBackground() {
      if (playing && frame.hasAttribute('data-cutaway') && !reduce.matches) motion.play().catch(() => {});
      else motion.pause();
    }

    function pause() {
      playing = false;
      media?.pause();
      syncBackground();
      stopClock();
      paint();
    }

    function tick(now) {
      frameId = undefined;
      if (!playing || !episode) return;
      if (media) playbackTime = Math.min(duration, media.currentTime);
      else if (previousFrame !== undefined) playbackTime = Math.min(duration, playbackTime + (now - previousFrame) / 1000);
      previousFrame = now;
      if (playbackTime >= duration) {
        pause();
        return;
      }
      paint();
      beginClock();
    }

    function jump(value) {
      playbackTime = Math.max(0, Math.min(duration, value));
      if (media) media.currentTime = playbackTime;
      paint();
      alignFootage();
    }

    function useTimedFallback(node) {
      if (node !== media || !episode) return;
      if (node === feature) feature.hidden = true;
      media = undefined;
      frame.dataset.subtitles = 'false';
      mute.hidden = true;
      status.textContent = 'Media is unavailable. The guided visual lesson and transcript are still available.';
      if (playing) beginClock();
      paint();
    }

    function play() {
      if (!episode || playing) return;
      status.textContent = '';
      if (playbackTime >= duration) jump(0);
      started = true;
      playing = true;
      if (media) {
        const node = media;
        const version = generation;
        node.play().catch((error) => {
          if (version !== generation || !playing) return;
          if (error.name === 'NotSupportedError') useTimedFallback(node);
          else { pause(); status.textContent = 'Playback is paused. Press play to try again.'; }
        });
      }
      syncBackground();
      beginClock();
      paint();
    }

    function togglePlayback() {
      if (playing) pause();
      else play();
    }

    start.addEventListener('click', () => {
      play();
      frame.focus({ preventScroll: true });
    });
    toggle.addEventListener('click', togglePlayback);
    const resetScrub = window.AcademyFilmTransport.bindScrubber(seek, {
      labelAt: value => beats[Math.max(0, slices.findLastIndex(start => start <= value))]?.title,
      seek(value) { started = true; jump(value); },
      onDragStart() {
        resumeAfterDrag = playing;
        if (playing) pause();
        wakeControls();
      },
      onDragEnd() {
        if (resumeAfterDrag && episode && playbackTime < duration) play();
        resumeAfterDrag = false;
        wakeControls();
      },
    });
    captions.addEventListener('click', () => { showCaptions = !showCaptions; paint(); });
    mute.addEventListener('click', () => {
      storedMuted = !storedMuted;
      if (media) media.muted = storedMuted;
      paint();
    });
    full.hidden = !frame.requestFullscreen || document.fullscreenEnabled === false;
    full.addEventListener('click', () => {
      const request = document.fullscreenElement === frame ? document.exitFullscreen() : frame.requestFullscreen();
      request?.catch(() => {});
    });
    document.addEventListener('fullscreenchange', () => {
      full.setAttribute('aria-label', document.fullscreenElement === frame ? 'Exit fullscreen' : 'Fullscreen lesson');
      layoutAids();
      wakeControls();
    });
    let touchWakeOnly = false;
    frame.addEventListener('pointerdown', event => {
      touchWakeOnly = event.pointerType === 'touch' && frame.hasAttribute('data-controls-idle');
      wakeControls();
    });
    frame.addEventListener('click', event => {
      if (event.target.closest('button, input, .academy-film-controls')) return;
      if (!touchWakeOnly) togglePlayback();
      touchWakeOnly = false;
    });
    frame.addEventListener('pointermove', wakeControls);
    frame.addEventListener('pointerleave', wakeControls);
    frame.addEventListener('focusin', wakeControls);
    frame.addEventListener('focusout', wakeControls);
    frame.addEventListener('academy:theater-close', event => {
      resumeAfterDrag = false;
      resetScrub();
      if (!event.detail?.returnToPlayer) pause();
    });
    frame.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.target.closest('input')) return;
      wakeControls();
      const key = event.key.toLowerCase();
      if (key === 'k' || (key === ' ' && !event.target.closest('button, a'))) togglePlayback();
      else if (key === 'm' && !mute.hidden) mute.click();
      else if (key === 'c') captions.click();
      else if (key === 'f' && !full.hidden) full.click();
      else if (key === 'arrowleft' || key === 'arrowright') jump(playbackTime + (key === 'arrowleft' ? -5 : 5));
      else if (key === 'home' || key === 'end') jump(key === 'home' ? 0 : duration);
      else return;
      event.preventDefault();
    });
    for (const node of [feature, narration]) {
      node.addEventListener('durationchange', () => {
        if (node === media && Number.isFinite(node.duration) && node.duration > 0) {
          setDuration(node.duration);
          renderingBeat = -1;
          paint();
        }
      });
      node.addEventListener('error', () => useTimedFallback(node));
      node.addEventListener('waiting', () => { if (node === media && playing) status.textContent = 'Buffering lesson…'; });
      node.addEventListener('playing', () => { if (node === media) status.textContent = ''; });
      node.addEventListener('ended', () => { if (node === media) { jump(duration); pause(); } });
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause(); });
    window.addEventListener('beforeprint', () => { if (playing) pause(); });
    motion.addEventListener('loadedmetadata', alignFootage);
    motion.addEventListener('loadeddata', () => { motion.dataset.ready = 'true'; });
    motion.addEventListener('error', () => {
      if (!motion.hasAttribute('src')) return;
      delete motion.dataset.ready;
      motion.dataset.failed = 'true';
      updateCutaway();
    });
    reduce.addEventListener('change', () => {
      if (!reduce.matches && ambientPath && !motion.hasAttribute('src')) motion.src = ambientPath;
      updateCutaway();
      if (reduce.matches) {
        settlePanels();
        cueReveal?.cancel();
      }
    });

    function release() {
      generation++;
      settlePanels();
      cueReveal?.cancel();
      resetScrub();
      resumeAfterDrag = false;
      if (document.fullscreenElement === frame) document.exitFullscreen()?.catch(() => {});
      episode = undefined;
      pause();
      media = undefined;
      for (const node of [narration, feature, motion]) {
        if (!node.hasAttribute('src')) continue;
        node.removeAttribute('src');
        node.load();
      }
      delete motion.dataset.ready;
      delete motion.dataset.failed;
      ambientPath = '';
      frame.removeAttribute('data-cutaway');
    }

    function setEpisode(course, index) {
      release();
      const lesson = course.lessons[index];
      const film = { ...lesson.film, ...window.AcademyFilmMedia?.[course.id]?.[index] };
      episode = lesson;
      beats = Array.isArray(film.beats) && film.beats.length ? film.beats : [{ title: lesson.title, caption: lesson.objective ?? lesson.body?.[0] ?? '' }];
      cues = Array.isArray(film.cues) ? film.cues : [];
      frame.dataset.subtitles = String(Boolean(cues.length));
      beatStarts = film.starts;
      playbackTime = 0;
      renderingBeat = -1;
      started = false;
      status.textContent = '';
      objective.textContent = lesson.objective ?? '';
      const cover = stillPath(course.id, index);
      episodeStill.onerror = () => {
        episodeStill.onerror = null;
        showImage(episodeStill, cover, course.id);
      };
      episodeStill.src = cover.replace('/frames/', '/frames/theater/');
      start.setAttribute('aria-label', 'Play lesson');
      wakeControls();
      const stock = backgroundFootage[course.id];
      const ambientSrc = safeAsset(film.background ?? course.film?.background, /\.(mp4|webm)(\?|$)/i) ||
        (stock ? '/academy/films/landscape/' + stock + '.mp4' : '');
      const videoSrc = safeAsset(film.video, /\.(mp4|webm)(\?|$)/i);
      const audioSrc = safeAsset(film.audio, /\.(mp3|m4a|wav|ogg)(\?|$)/i);
      feature.hidden = !videoSrc;
      ambientPath = videoSrc ? '' : ambientSrc;
      if (ambientPath && !reduce.matches) motion.src = ambientPath;
      if (videoSrc) { media = feature; feature.src = videoSrc; }
      else if (audioSrc) { media = narration; narration.src = audioSrc; }
      if (media) media.muted = storedMuted;
      mute.hidden = !media;
      setDuration(Number.isFinite(film.duration) && film.duration > 0 ? film.duration : Math.max(16,
        beats.reduce((words, beat) => words + (beat.title + ' ' + beat.caption).split(/\s+/).length, 0) / 2.35));
      beatList.replaceChildren(...beats.map(({ title }, beatIndex) => {
        const button = textElement('button', title, 'academy-film-beat');
        button.type = 'button';
        button.addEventListener('click', () => { started = true; jump(slices[beatIndex]); });
        const timestamp = textElement('span', clock(slices[beatIndex]), 'academy-beat-time');
        button.prepend(timestamp);
        return button;
      }));
      const authoredTranscript = typeof film.transcript === 'string' ? [film.transcript] : film.transcript;
      transcript.replaceChildren(...beats.map(({ title, caption }, i) => {
        const section = document.createElement('section');
        const stamp = textElement('button', clock(slices[i]), 'academy-transcript-stamp');
        stamp.type = 'button';
        stamp.setAttribute('aria-label', 'Seek to ' + clock(slices[i]) + ', ' + title);
        stamp.addEventListener('click', () => {
          started = true;
          jump(slices[i]);
          frame.focus({ preventScroll: true });
          frame.scrollIntoView({ block: 'center', behavior: reduce.matches ? 'instant' : 'smooth' });
        });
        section.append(stamp, textElement('h5', title), textElement('p', authoredTranscript?.[i] ?? caption));
        return section;
      }));
      paint();
    }

    function setChapterProgress(course, active, { total, completed }, isComplete) {
      aside.querySelector('.academy-class-count').textContent = completed + ' of ' + total + ' chapters complete';
      aside.querySelector('progress').max = total;
      aside.querySelector('progress').value = completed;
      const list = aside.querySelector('ol');
      if (chapterStripCourse !== course.id) {
        chapterStripCourse = course.id;
        list.replaceChildren(...course.lessons.map((lesson, index) => {
          const item = document.createElement('li');
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.academyLesson = index;
          const frame = document.createElement('span');
          frame.className = 'academy-class-thumb';
          const img = document.createElement('img');
          img.alt = '';
          img.loading = 'lazy';
          img.decoding = 'async';
          const chapter = String(index + 1).padStart(2, '0');
          showImage(img, stillPath(course.id, index), course.id);
          const seconds = window.AcademyFilmMedia?.[course.id]?.[index]?.duration;
          const caption = document.createElement('span');
          caption.className = 'academy-class-caption';
          caption.append(textElement('strong', lesson.title), textElement('small', '', 'academy-class-chapter-state'));
          frame.append(img);
          const indexLabel = textElement('span', chapter, 'academy-class-index');
          indexLabel.setAttribute('aria-hidden', 'true');
          button.setAttribute('aria-label', 'Chapter ' + (index + 1) + '. ' + lesson.title);
          caption.prepend(indexLabel);
          if (Number.isFinite(seconds)) caption.append(textElement('span', clock(seconds), 'academy-class-thumb-time'));
          button.append(frame, caption);
          item.append(button);
          return item;
        }));
      }

      for (const button of list.querySelectorAll('button')) {
        const index = Number(button.dataset.academyLesson);
        const complete = isComplete(course, index);
        if (active === index) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
        button.dataset.complete = String(complete);
        const state = button.querySelector('small');
        state.textContent = active === index ? 'Current chapter' : complete ? 'Complete' : '';
        state.id = 'academy-chapter-state-' + (index + 1);
        if (state.textContent) button.setAttribute('aria-describedby', state.id);
        else button.removeAttribute('aria-describedby');
      }
    }

    function setPreviousEditionNotes(notes) {
      legacyNotes.open = false;
      legacyNotes.hidden = !notes?.trim();
      legacyText.textContent = notes ?? '';
    }

    return { setEpisode, setChapterProgress, setPreviousEditionNotes, release };
  }

  function readingSection(section, example = false) {
    const block = document.createElement('section');
    if (example) {
      block.className = 'academy-worked-example';
      block.append(textElement('p', 'Worked example', 'academy-section-kicker'));
    }
    block.append(textElement('h4', section.heading));
    block.append(...section.paragraphs.map(paragraph => textElement('p', paragraph)));
    return block;
  }

  function renderResources(resources) {
    const links = [];
    for (const resource of resources ?? []) {
      let url;
      try { url = new URL(resource.url); } catch { continue; }
      if (url.protocol !== 'https:' || url.username || url.password) continue;
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.append(textElement('span', resource.kind + ' · ' + resource.creator, 'academy-source-byline'),
        textElement('span', resource.title, 'academy-source-title'));
      if (resource.note) link.append(textElement('span', resource.note, 'academy-source-note'));
      item.append(link);
      links.push(item);
    }
    elements['sources-list'].replaceChildren(...links);
    elements.resources.hidden = !links.length;
  }

  function responseKey(prefix) {
    return courseKey(activeCourse.id, prefix) + 'response:' + activeLesson;
  }

  function fillLesson(index) {
    const lesson = activeCourse?.lessons[index];
    if (!lesson) return;

    activeLesson = index;
    elements['lesson-number'].textContent = activeCourse.title + '  ·  Chapter ' + (index + 1) + ' of ' + activeCourse.lessons.length;
    elements['lesson-title'].textContent = lesson.title;
    const body = elements['lesson-body'];
    if (lesson.sections?.length) {
      body.replaceChildren(textElement('p', lesson.objective, 'academy-learning-objective'),
        ...lesson.sections.map(section => readingSection(section)),
        ...(lesson.example ? [readingSection(lesson.example, true)] : []));
    } else {
      body.replaceChildren(...(lesson.body ?? []).map(paragraph => textElement('p', paragraph)));
    }
    elements['lesson-practice'].textContent = lesson.assignment ?? lesson.practice;
    elements.feedback.textContent = lesson.check ?? '';
    elements['self-review'].hidden = !lesson.check;
    for (const disclosure of [elements['reader-project'], elements.work, elements['self-review'], elements.workshop]) disclosure.open = false;
    elements.response.value = readProgress(responseKey()) ?? '';
    player.setPreviousEditionNotes(readProgress(responseKey(previousEditionPrefix)));
    elements['storage-note'].textContent = 'Your notes stay in this browser.';
    const stock = footage[backgroundFootage[activeCourse.id]];
    renderResources([...(lesson.resources ?? []), ...(stock ? [{
      kind: 'Background footage', creator: stock[0], title: stock[1], url: 'https://www.pexels.com/video/' + stock[2] + '/',
      note: 'Visual footage licensed through Pexels.',
    }] : [])]);
    renderProgress();
    stage?.setPractice(0);
  }

  function releaseStage() {
    sceneRequest++;
    const previous = stage;
    stage = undefined;
    if (previous) previous.dispose();
  }

  async function openWorldScene() {
    const generation = ++sceneRequest;
    const isCurrent = () => generation === sceneRequest && courseDialog.open;
    courseDialog.dataset.renderer = 'loading';
    const fail = () => {
      if (!isCurrent()) return;
      courseDialog.dataset.renderer = 'fallback';
      elements['sculpture-hit'].hidden = true;
    };
    try {
      const { mountStage } = await import('/academy/world/stage.js?v=native-sculpture');
      if (!isCurrent()) return;
      stage = mountStage(elements['native-mount'], {
        course: activeCourse, lessonIndex: activeLesson, completed: completedLessons(),
        onPick: () => {
          if (isCurrent() && courseDialog.dataset.view === 'world') {
            enterLesson(activeLesson, elements['sculpture-hit']);
          }
        },
        onReady: () => { if (isCurrent()) courseDialog.dataset.renderer = 'ready'; },
        onFail: fail,
      });
      stage.setReading(courseDialog.dataset.view === 'lesson');
      if (previewIndex >= 0 && courseDialog.dataset.view === 'world') stage.previewLesson(previewIndex);
      stage.setPractice(0);
    } catch {
      fail();
    }
  }

  function route(id, lesson) {
    return '#course/' + id + (Number.isInteger(lesson) ? '/lesson/' + (lesson + 1) : '');
  }

  function setRoute(hash, mode, depth) {
    const state = { ...history.state, academyDepth: depth };
    if (mode === 'push') history.pushState(state, '', hash);
    else history.replaceState(state, '', hash);
  }

  function setClassView(view, crossfade) {
    const reading = view === 'lesson';
    courseDialog.toggleAttribute('data-crossfade-views', Boolean(crossfade));
    courseDialog.dataset.view = view;
    courseDialog.querySelector('.academy-reading-sheet').inert = !reading;
    for (const panel of courseDialog.querySelectorAll('.academy-course-intro, .academy-world-bottom')) panel.inert = reading;
  }

  function enterLesson(index, origin, sync = true) {
    if (!activeCourse?.lessons[index]) return;
    previewIndex = -1;
    const wasInWorld = courseDialog.dataset.view === 'world';
    if (wasInWorld) pickedFrom = origin;
    setClassView('lesson', wasInWorld && courseDialog.dataset.renderer === 'ready' && !courseDialog.hasAttribute('data-entry-surface'));
    resumeLesson = index;
    writeProgress(courseKey(activeCourse.id) + 'resume', String(index));
    fillLesson(index);
    player.setEpisode(activeCourse, index);
    stage?.setReading(true);
    elements['reader-scroll'].scrollTop = 0;
    elements['reader-scroll'].dispatchEvent(new Event('academy:classroom-reset'));
    elements['lesson-title'].focus({ preventScroll: true });
    if (sync) setRoute(route(activeCourse.id, index), wasInWorld ? 'push' : 'replace',
      (history.state?.academyDepth || 0) + Number(wasInWorld));
  }

  function showMap() {
    player.release();
    setClassView('world', true);
    stage?.setReading(false);
    renderProgress();
    const chapter = pickedFrom?.closest?.('[data-academy-lesson]');
    const focusTarget = chapter ? elements['lesson-list'].querySelector('[data-academy-lesson="' + activeLesson + '"]')
      : pickedFrom?.isConnected && !pickedFrom.hidden ? pickedFrom : elements['enter-lesson'];
    focusTarget.focus({ preventScroll: true });
  }

  function backToMap() {
    if (courseDialog.dataset.view !== 'lesson') return;
    if (history.state?.academyDepth > 0) history.back();
    else {
      setRoute(route(activeCourse.id), 'replace', 0);
      showMap();
    }
  }

  function open(courseId, origin = document.activeElement, sync = true) {
    const course = courses.get(courseId);
    if (!courseDialog || !course) return false;
    cancelExitFade();

    if (!courseDialog.open) returnFocus = origin;
    else {
      player.release();
      releaseStage();
    }
    pickedFrom = undefined;
    previewIndex = -1;
    activeCourse = course;
    courseDialog.dataset.track = course.trackKey;
    courseDialog.dataset.course = course.id;
    setClassView('world', false);
    elements['course-name'].textContent = course.title;
    elements['course-track'].textContent = course.track;
    elements['course-description'].textContent = course.outcome ?? course.description;
    elements.project.textContent = course.project ?? '';
    elements['reader-project-text'].textContent = course.project ?? '';
    elements['project-brief'].hidden = !course.project;
    const lessonCount = course.lessons.length;
    elements['course-meta'].textContent = lessonCount + ' chapters · Self-paced';
    elements['sculpture-hit'].hidden = true;
    const poster = course.id + '.webp';
    elements['course-cover-mobile'].srcset = '/academy/native/posters/mobile/' + poster;
    elements['course-cover'].src = '/academy/native/posters/' + poster;
    const saved = readProgress(courseKey(course.id) + 'resume');
    resumeLesson = saved != null && Number.isInteger(Number(saved)) && course.lessons[Number(saved)] ? Number(saved) : -1;
    const firstIncomplete = course.lessons.findIndex((_, i) => !isComplete(course, i));
    renderLessonList();
    if (firstIncomplete >= 0 && resumeLesson >= 0 && isComplete(course, resumeLesson)) resumeLesson = firstIncomplete;
    fillLesson(resumeLesson >= 0 ? resumeLesson : Math.max(0, firstIncomplete));
    if (!courseDialog.open) courseDialog.showModal();
    document.body.classList.add('academy-course-open');
    elements['course-name'].focus({ preventScroll: true });
    if (sync && location.hash !== route(course.id)) setRoute(route(course.id), 'push', 1);
    openWorldScene();
    return true;
  }

  function cancelExitFade() {
    exitFade?.cancel();
    exitFade = undefined;
    courseDialog?.removeAttribute('data-leaving-course');
  }

  function dismissCourse() {
    if (!courseDialog.open || exitFade) return;
    if (lowMotion.matches || document.hidden || !courseDialog.animate) {
      courseDialog.close();
      return;
    }
    courseDialog.setAttribute('data-leaving-course', '');
    const from = getComputedStyle(courseDialog).opacity;
    const fade = courseDialog.animate([{opacity: from}, {opacity: 0}],
      {duration: 230, easing: 'ease-in-out', fill: 'both'});
    exitFade = fade;
    fade.onfinish = () => { if (exitFade === fade) courseDialog.close(); };
  }

  function exitToLibrary() {
    setRoute('#academy-course-library', 'replace', 0);
    document.getElementById('academy-course-library')?.scrollIntoView({ block: 'start' });
    dismissCourse();
  }

  function close() {
    if (!courseDialog?.open || leavingCourse || exitFade) return;
    const depth = Number(history.state?.academyDepth || 0);
    if (!depth) return exitToLibrary();
    leavingCourse = true;
    history.go(-depth);
  }

  function readRoute() {
    if (leavingCourse) {
      leavingCourse = false;
      if (location.hash.startsWith('#course/')) return exitToLibrary();
      dismissCourse();
      return;
    }
    const match = /^#course\/([a-z0-9-]+)(?:\/lesson\/([1-9]\d*))?$/.exec(location.hash);
    if (!match || !courses.has(match[1])) {
      dismissCourse();
      return;
    }
    cancelExitFade();
    if (!courseDialog.open || activeCourse?.id !== match[1]) open(match[1], document.activeElement, false);
    if (match[2] && activeCourse.lessons[Number(match[2]) - 1]) {
      const index = Number(match[2]) - 1;
      if (activeLesson !== index || courseDialog.dataset.view !== 'lesson') enterLesson(index, null, false);
    } else if (courseDialog.dataset.view !== 'world') showMap();
  }

  function launch(courseId, origin = document.activeElement) {
    const course = courses.get(courseId);
    if (!courseDialog || !course) return false;

    const openSelectedLesson = () => {
      if (open(course.id, origin)) enterLesson(activeLesson, elements['enter-lesson']);
    };
    if (!window.AcademyCourseEntry?.launch({ origin, courseId: course.id,
      track: course.trackKey, dialog: courseDialog, open: openSelectedLesson })) openSelectedLesson();
    return true;
  }

  function init(curriculum) {
    if (courseDialog) return true;
    const dialog = select('course-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') return false;

    const required = ['course-name', 'course-track', 'course-description', 'course-progress',
      'course-meta', 'course-cover', 'course-cover-mobile', 'course-meter', 'native-mount', 'sculpture-hit', 'sculpture-label',
      'enter-lesson', 'lesson-activity',
      'lesson-list', 'lesson-number', 'lesson-title', 'lesson-body', 'lesson-practice',
      'project', 'project-brief', 'reader-project', 'reader-project-text', 'work', 'self-review', 'workshop', 'feedback', 'response', 'storage-note',
      'resources', 'sources-list', 'prev-lesson', 'complete-lesson', 'next-lesson'];
    elements = Object.fromEntries(required.map((name) => [name, select(name)]));
    elements['reader-scroll'] = dialog.querySelector('[data-academy-lesson-pane]');
    if (!elements['reader-scroll'] || required.some((name) => !elements[name])) return false;

    courseDialog = dialog;
    player = createClassPlayer(dialog, elements);
    for (const [trackKey, track] of Object.entries(curriculum)) {
      for (const [variant, course] of track.courses.entries()) {
        if (course.lessons.length) courses.set(course.id, { ...course, track: track.label, trackKey, variant });
      }
    }

    elements['course-name'].tabIndex = -1;
    elements['lesson-title'].tabIndex = -1;

    document.addEventListener('click', (event) => {
      const target = event.target.closest?.('[data-academy-course]');
      if (!target || event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
      if (launch(target.dataset.academyCourse, target)) event.preventDefault();
    });

    elements.response.addEventListener('input', () => {
      if (!activeCourse) return;
      const saved = writeProgress(responseKey(), elements.response.value);
      elements['storage-note'].textContent = saved ? 'Saved in this browser.' : 'Available for this visit.';
    });

    const lessonList = elements['lesson-list'];
    function previewChapter(target) {
      if (courseDialog.dataset.view !== 'world') return;
      const chapter = target?.closest?.('[data-academy-lesson]');
      previewIndex = chapter ? Number(chapter.dataset.academyLesson) : -1;
      stage?.previewLesson(previewIndex);
    }
    lessonList.addEventListener('pointerover', (event) => {
      if (event.pointerType === 'mouse') previewChapter(event.target);
    });
    lessonList.addEventListener('pointerleave', () => previewChapter(document.activeElement));
    lessonList.addEventListener('focusin', (event) => previewChapter(event.target));
    lessonList.addEventListener('focusout', (event) => previewChapter(event.relatedTarget));
    lessonList.addEventListener('keydown', (event) => {
      const button = event.target.closest('[data-academy-lesson]');
      if (!button || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const count = activeCourse.lessons.length;
      const index = (Number(button.dataset.academyLesson) + (event.key === 'ArrowRight' ? 1 : count - 1)) % count;
      lessonList.querySelector('[data-academy-lesson="' + index + '"]').focus({ preventScroll: true });
    });
    dialog.addEventListener('click', (event) => {
      const button = event.target.closest?.('[data-academy-lesson]');
      if (button) {
        const openChapter = () => enterLesson(Number(button.dataset.academyLesson), button);
        if (!window.AcademyCourseEntry?.openChapter(button, dialog, activeCourse.id, openChapter)) openChapter();
      }
      else if (event.target.closest?.('[data-academy-map]')) backToMap();
    });
    elements['enter-lesson'].addEventListener('click', event => enterLesson(activeLesson, event.currentTarget));
    function switchChapter(index) {
      if (!activeCourse?.lessons[index]) return;
      const open = () => enterLesson(index);
      if (!window.AcademyCourseEntry?.switchChapter?.(dialog, activeCourse.id, open)) open();
    }
    elements['prev-lesson'].addEventListener('click', () => switchChapter(activeLesson - 1));
    elements['next-lesson'].addEventListener('click', () => {
      if (activeLesson < activeCourse.lessons.length - 1) switchChapter(activeLesson + 1);
      else backToMap();
    });
    elements['complete-lesson'].addEventListener('click', () => {
      if (!activeCourse || isComplete(activeCourse, activeLesson)) return;
      writeProgress(lessonKey(activeCourse, activeLesson), '1');
      renderProgress();
      emitProgress(activeCourse.id);
    });

    dialog.addEventListener('click', (event) => {
      if (event.target.closest?.('[data-academy-close]')) {
        event.preventDefault();
        close();
      }
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (document.fullscreenElement) {
        document.exitFullscreen()?.catch(() => {});
        return;
      }
      if (courseDialog.dataset.view === 'lesson') backToMap();
      else close();
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      if (courseDialog.dataset.view === 'lesson') backToMap();
      else close();
    });
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      cancelExitFade();
      window.AcademyCourseEntry?.cancel(dialog);
      document.body.classList.remove('academy-course-open');
      player.release();
      releaseStage();
      activeCourse = undefined;
      if (returnFocus?.isConnected && returnFocus !== document.body) returnFocus.focus({ preventScroll: true });
      else document.getElementById('academy-course-library')?.focus({ preventScroll: true });
      returnFocus = undefined;
    });
    window.addEventListener('storage', (event) => {
      if (!event.key?.startsWith(storagePrefix)) return;
      const match = /^(.*):lesson:\d+$/.exec(event.key.slice(storagePrefix.length));
      if (!match) return;
      const courseId = decodeURIComponent(match[1]);
      if (!courses.has(courseId)) return;
      if (activeCourse?.id === courseId) renderProgress();
      emitProgress(courseId);
    });

    window.addEventListener('popstate', readRoute);
    window.addEventListener('hashchange', readRoute);
    readRoute();
    return true;
  }

  window.AcademyCourses = { init, open, launch, close, progress };
})();

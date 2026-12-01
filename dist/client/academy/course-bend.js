(() => {
  'use strict';

  const surfaceSelector = '.academy-film-stage, .academy-class-thumb';
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  function ready(media) {
    return media && (media.tagName === 'VIDEO'
      ? media.readyState >= 2 && media.videoWidth > 0
      : media.complete && media.naturalWidth > 0);
  }

  function drawFitted(context, media, width, height, contain) {
    const w = media.videoWidth || media.naturalWidth;
    const h = media.videoHeight || media.naturalHeight;
    const scale = (contain ? Math.min : Math.max)(width / w, height / h);
    const dw = w * scale, dh = h * scale;
    context.drawImage(media, (width - dw) / 2, (height - dh) / 2, dw, dh);
  }

  function shade(context, width, height, playing, opacity) {
    context.globalAlpha = opacity;
    if (playing) {
      const side = context.createLinearGradient(0, 0, width * .83, 0);
      side.addColorStop(0, 'rgba(6,8,12,.55)');
      side.addColorStop(1, 'rgba(6,8,12,0)');
      context.fillStyle = side;
      context.fillRect(0, 0, width, height);
    }
    const falloff = context.createLinearGradient(0, 0, 0, height);
    falloff.addColorStop(0, playing ? 'rgba(4,7,12,.08)' : 'rgba(7,10,15,.04)');
    falloff.addColorStop(playing ? .27 : .4, 'rgba(7,10,15,0)');
    falloff.addColorStop(1, playing ? 'rgba(2,5,9,.43)' : 'rgba(7,10,15,.21)');
    context.fillStyle = falloff;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
  }

  // The gallery's carpet path starts flat and turns through a circular arc.
  // Project each cross-section toward one vanishing point behind the picture.
  // Changing direction exchanges the anchored and curled edges.
  function projectRows(width, height, amount, film) {
    const angle = Math.abs(amount) * (film ? .53 : .64);
    const flat = .22;
    const length = 1 - flat;
    const lens = 1.75;
    const horizon = .82;
    const count = Math.round(clamp(height / 9, 24, 56));
    const rows = [];
    for (let i = 0; i <= count; i++) {
      const v = i / count;
      const travel = amount > 0 ? v : 1 - v;
      const turn = Math.max(0, (travel - flat) / length) * angle;
      let along = travel, depth = 0;
      if (turn > 0) {
        const radius = length / angle;
        along = flat + radius * Math.sin(turn);
        depth = radius * 2 * Math.sin(turn / 2) ** 2;
      }
      const scale = lens / (lens + depth);
      const projected = horizon + (along - horizon) * scale;
      rows.push({
        y: height * (amount > 0 ? projected : 1 - projected),
        left: width * (1 - scale) / 2,
        shade: .3 * (1 - Math.cos(turn))
      });
    }
    return rows;
  }

  function projectTexture(screen, texture, rows) {
    const { width, height } = texture;
    const count = rows.length - 1;
    const slice = height / count;
    screen.save();
    screen.beginPath();
    screen.moveTo(rows[0].left, rows[0].y);
    for (const row of rows) screen.lineTo(row.left, row.y);
    for (let i = count; i >= 0; i--) screen.lineTo(width - rows[i].left, rows[i].y);
    screen.closePath();
    screen.clip();

    for (let i = 0; i < count; i++) {
      const a = rows[i], b = rows[i + 1];
      const h = b.y - a.y;
      // Cover the full trapezoid, then trim it with the continuous outline.
      // Shared half-pixel source samples seal adjacent rows at fractional DPR.
      const x = Math.min(a.left, b.left);
      const overlap = Math.min(.7, h / 3);
      const sourceOverlap = overlap * slice / h;
      const sampleHeight = Math.min(height - i * slice, slice + sourceOverlap);
      screen.drawImage(texture, 0, i * slice, width, sampleHeight,
        x, a.y, width - 2 * x, sampleHeight * h / slice);
    }
    // Light falls away slightly as the surface turns away from the viewer.
    const rolloff = screen.createLinearGradient(0, rows[0].y, 0, rows[count].y);
    for (let i = 0; i <= 4; i++) {
      const row = rows[Math.round(i * count / 4)];
      const stop = (row.y - rows[0].y) / (rows[count].y - rows[0].y);
      rolloff.addColorStop(stop, 'rgba(0,0,0,' + row.shade + ')');
    }
    screen.globalCompositeOperation = 'source-atop';
    screen.fillStyle = rolloff;
    screen.fillRect(0, 0, width, height);
    screen.restore();
  }

  function makeSurface(node) {
    const film = node.matches('.academy-film-stage');
    const still = node.querySelector('img');
    const cutaway = node.querySelector('.academy-film-motion');
    const feature = node.querySelector('.academy-film-feature');
    const shadeLayer = node.querySelector('.academy-film-shade');
    const picture = document.createElement('canvas');
    const texture = document.createElement('canvas');
    picture.className = 'academy-course-bend-canvas';
    picture.setAttribute('aria-hidden', 'true');
    const screen = picture.getContext('2d');
    const source = texture.getContext('2d');
    let snapshotKey = '';
    let dead = !screen || !source;

    function clear() {
      if (node.hasAttribute('data-course-bent')) node.removeAttribute('data-course-bent');
    }

    // Cache the still in the same cover crop as the DOM. Video cutaways are
    // sampled directly from the existing decoder, including their crossfade.
    function updateTexture(width, height, radius, bounds) {
      const featured = feature && !feature.hidden;
      const hasVideo = featured ? ready(feature) : ready(cutaway);
      const alpha = !featured && hasVideo ? Number(getComputedStyle(cutaway).opacity) : 0;
      const video = hasVideo && (featured || alpha > .001) ? (featured ? feature : cutaway) : null;
      if (featured ? !video : !ready(still) && (!video || alpha < .999)) return false;

      const teaching = node.dataset.started === 'true' && !node.hasAttribute('data-aids-below');
      const shadeOpacity = shadeLayer ? Number(getComputedStyle(shadeLayer).opacity) : 0;
      // The chapter photos already pan beneath their crop on a view timeline.
      const crop = !film ? still.getBoundingClientRect() : bounds;
      const zoom = crop.width / bounds.width;
      const offset = (crop.top - bounds.top) / bounds.height;
      const key = [width, height, radius, still?.currentSrc, still?.src, teaching, shadeOpacity,
        zoom.toFixed(4), offset.toFixed(4), video?.currentSrc, video?.currentTime, alpha].join('|');
      if (key === snapshotKey) return true;

      if (width !== texture.width || height !== texture.height) {
        texture.width = width;
        texture.height = height;
      }
      source.fillStyle = '#0a0b0c';
      source.fillRect(0, 0, width, height);
      if (!featured && ready(still) && alpha < .999) {
        source.save();
        source.translate((1 - zoom) * width / 2, offset * height);
        drawFitted(source, still, width * zoom, height * zoom, false);
        source.restore();
      }
      if (video) {
        source.globalAlpha = featured ? 1 : alpha;
        drawFitted(source, video, width, height, featured);
        source.globalAlpha = 1;
      }
      if (shadeLayer) shade(source, width, height, teaching, shadeOpacity);
      if (radius) {
        source.save();
        source.globalCompositeOperation = 'destination-in';
        source.fillStyle = '#fff';
        source.beginPath();
        source.roundRect(0, 0, width, height, radius);
        source.fill();
        source.restore();
      }
      snapshotKey = key;
      return true;
    }

    function draw(bounds, velocity) {
      if (dead || bounds.width < 2 || bounds.height < 2) return clear();
      const density = Math.min(window.devicePixelRatio || 1, 1.8, (film ? 1600 : 880) / bounds.width);
      const width = Math.round(bounds.width * density);
      const height = Math.round(bounds.height * density);
      const radius = film ? Math.min(12 * density, height * .1) : 0;
      const rows = projectRows(width, height, velocity, film);
      const tail = velocity > 0 ? rows[rows.length - 1] : rows[0];
      const inset = tail.left / density;
      if (inset < .04) return clear();

      try {
        if (!updateTexture(width, height, radius, bounds)) return clear();
        if (width !== picture.width || height !== picture.height) {
          picture.width = width;
          picture.height = height;
        }
        if (!picture.parentNode) node.appendChild(picture);
        screen.resetTransform();
        screen.clearRect(0, 0, width, height);
        projectTexture(screen, texture, rows);

        // At either end of a scroll the two images are less than one CSS
        // pixel apart. Blend in that interval, then restore the native picture.
        // The video decoder and controls remain active throughout.
        const blend = clamp((inset - .04) / .8, 0, 1);
        const mode = blend < 1 ? 'blending' : 'projected';
        const opacity = String(Number(blend.toFixed(3)));
        if (picture.style.opacity !== opacity) picture.style.opacity = opacity;
        if (node.getAttribute('data-course-bent') !== mode) node.setAttribute('data-course-bent', mode);
      } catch (error) {
        // A video can change readyState between measurement and drawing.
        // Media playback and the original composited surface remain available.
        if (error.name !== 'InvalidStateError') dead = true;
        clear();
      }
    }

    function destroy() {
      clear();
      picture.remove();
      picture.width = texture.width = 1;
      picture.height = texture.height = 1;
    }

    return { node, draw, clear, destroy };
  }

  function mount(pane) {
    let surfaces = [];
    function reset() {
      for (const surface of surfaces) surface.destroy();
      surfaces = [...pane.querySelectorAll(surfaceSelector)].map(makeSurface);
    }
    function render(velocity) {
      if (!Number.isFinite(velocity) || velocity === 0) {
        for (const surface of surfaces) surface.clear();
        return;
      }
      const viewport = pane.getBoundingClientRect();
      const rects = surfaces.map(({ node }) => node.getBoundingClientRect());
      for (let i = 0; i < surfaces.length; i++) {
        const rect = rects[i];
        if (rect.bottom < viewport.top || rect.top > viewport.bottom) surfaces[i].clear();
        else surfaces[i].draw(rect, clamp(velocity, -1, 1));
      }
    }
    function destroy() {
      for (const surface of surfaces) surface.destroy();
      surfaces = [];
    }
    reset();
    return { render, reset, destroy };
  }
  window.AcademyCourseBend = { mount };
})();

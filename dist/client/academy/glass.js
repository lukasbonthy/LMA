/* SwiflyTV lens geometry, applied to visible academy controls and panels. */
(() => {
  'use strict';

  if (window.AcademyGlass) return;

  const NS = 'http://www.w3.org/2000/svg';
  const FILTER_PROPERTY = '--academy-optic-filter';
  const SELECTOR = [
    '[data-academy-glass]',
    '#academy-course-library [data-glass-surface]',
    '[class*="CasesGallery_moreSurface"]',
    '[class*="CopyEmailButton_surface"]',
  ].join(',');
  const MAX_TEXTURES = 48;
  const MAX_FILTERS = 36;
  const reducedTransparency = window.matchMedia('(prefers-reduced-transparency: reduce)');
  const forcedColors = window.matchMedia('(forced-colors: active)');
  const ua = navigator.userAgent;
  const appleTouch = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const supported = !appleTouch && /(?:Chrome|Chromium|Edg|OPR)\//.test(ua)
    && window.CSS?.supports('backdrop-filter', 'url(#academy-liquid-glass)') === true;
  const entries = new Map();
  const sheets = new Map();
  const textures = new Map();
  const pending = new Set();
  let nextId = 0;
  let frame = 0;
  let intersection, resize;

  function svgElement(tag, attributes = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    return node;
  }

  function lensTexture(width, height, radius) {
    const key = [width, height, radius].join(':');
    if (textures.has(key)) {
      const texture = textures.get(key);
      textures.delete(key);
      textures.set(key, texture);
      return texture;
    }

    const inset = Math.min(width, height) * .035;
    const rect = `width="${width}" height="${height}" rx="${radius}"`;
    // The gradients and soft, nearly neutral inset describe the glass lens.
    // feDisplacementMap gets its source pixels from the live backdrop.
    const geometry = `<svg xmlns="${NS}" viewBox="0 0 ${width} ${height}"><defs>
      <linearGradient id="x" x1="1" y1="0" x2="0" y2="0"><stop stop-color="transparent"/><stop offset="1" stop-color="#f00"/></linearGradient>
      <linearGradient id="y" x1="0" y1="0" x2="0" y2="1"><stop stop-color="transparent"/><stop offset="1" stop-color="#00f"/></linearGradient>
      </defs><rect width="${width}" height="${height}" fill="#000"/>
      <rect ${rect} fill="url(#x)"/><rect ${rect} fill="url(#y)" style="mix-blend-mode:screen"/>
      <rect x="${inset}" y="${inset}" width="${width - 2 * inset}" height="${height - 2 * inset}" rx="${radius}" fill="rgb(50% 50% 50% / .93)" style="filter:blur(7px)"/>
      </svg>`;
    const texture = { key, uri: 'data:image/svg+xml,' + encodeURIComponent(geometry), status: 'ready', decoded: null };
    if (typeof Image.prototype.decode === 'function') {
      const image = new Image();
      texture.status = 'pending';
      image.src = texture.uri;
      texture.decoded = image.decode().then(
        () => { texture.status = 'ready'; },
        () => { texture.status = 'failed'; },
      );
    }

    textures.set(key, texture);
    if (textures.size > MAX_TEXTURES) textures.delete(textures.keys().next().value);
    return texture;
  }

  function filterSheet(scope) {
    if (sheets.has(scope)) return sheets.get(scope);
    const svg = svgElement('svg', { 'data-academy-optic-defs': '', 'aria-hidden': 'true', focusable: 'false', width: 0, height: 0 });
    svg.setAttribute('style', 'position:absolute;inset:0 auto auto 0;width:0;height:0;overflow:hidden;pointer-events:none');
    const defs = svgElement('defs');
    svg.append(defs);
    scope.append(svg);
    const sheet = { svg, defs, graphs: new Map() };
    sheets.set(scope, sheet);
    return sheet;
  }

  function pruneFilters(sheet) {
    if (sheet.graphs.size <= MAX_FILTERS) return;
    for (const [key, graph] of sheet.graphs) {
      if (graph.references) continue;
      graph.node.remove();
      sheet.graphs.delete(key);
      if (sheet.graphs.size <= MAX_FILTERS) return;
    }
  }

  function getGraph(sheet, texture) {
    const previous = sheet.graphs.get(texture.key);
    if (previous) return previous;
    const id = 'academy-liquid-glass-' + ++nextId;
    const node = svgElement('filter', { id, x: '0%', y: '0%', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' });
    node.append(svgElement('feImage', {
      href: texture.uri, width: '100%', height: '100%', preserveAspectRatio: 'none', result: 'lens-map',
    }));

    for (const [channel, color] of ['red', 'green', 'blue'].entries()) {
      const values = Array.from({ length: 20 }, (_, index) => index === channel * 6 || index === 18 ? 1 : 0).join(' ');
      node.append(
        svgElement('feDisplacementMap', {
          in: 'SourceGraphic', in2: 'lens-map', scale: -180 + channel * 10, xChannelSelector: 'R',
          yChannelSelector: 'G', result: 'sample-' + color,
        }),
        svgElement('feColorMatrix', { in: 'sample-' + color, type: 'matrix', values, result: color }),
      );
    }

    node.append(
      svgElement('feBlend', { in: 'red', in2: 'green', mode: 'screen', result: 'rg' }),
      svgElement('feBlend', { in: 'rg', in2: 'blue', mode: 'screen', result: 'refracted' }),
      svgElement('feGaussianBlur', { in: 'refracted', stdDeviation: .5 }),
    );
    const graph = { id, node, sheet, references: 0 };
    sheet.defs.append(node);
    sheet.graphs.set(texture.key, graph);
    return graph;
  }

  function detach(entry) {
    if (!entry.graph) return;
    entry.graph.references--;
    pruneFilters(entry.graph.sheet);
    entry.graph = null;
    entry.host.removeAttribute('data-academy-optic');
    entry.host.style.removeProperty(FILTER_PROPERTY);
  }

  function allowed() {
    return !document.hidden && !reducedTransparency.matches && !forcedColors.matches
      && !document.documentElement.hasAttribute('data-lite');
  }

  function geometry(entry) {
    if (!entry.visible || !allowed() || !entry.host.isConnected) return null;
    const { host } = entry;
    const width = host.offsetWidth, height = host.offsetHeight;
    if (width < 1 || height < 1) return null;
    const style = getComputedStyle(host);
    // Native entrances can reveal visibility without resizing the control.
    // Prepare the stable layout size while the entrance is still hidden.
    const [rawX, rawY = rawX] = style.borderTopLeftRadius.split(/\s+/);
    const radiusValue = (raw, size) => (Number.parseFloat(raw) || 0) * (raw.endsWith('%') ? size / 100 : 1);
    const radius = Math.round(Math.max(0, Math.min(radiusValue(rawX, width), radiusValue(rawY, height), width / 2, height / 2)) * 2) / 2;
    return { texture: lensTexture(width, height, radius), scope: host.closest('dialog') ?? document.body };
  }

  function apply(entry, next) {
    if (!next) {
      detach(entry);
      return;
    }
    const { texture, scope } = next;
    if (texture.status !== 'ready') {
      detach(entry);
      if (texture.decoded && texture.status === 'pending' && entry.waiting !== texture.key) {
        entry.waiting = texture.key;
        texture.decoded.then(() => {
          if (entry.waiting === texture.key) entry.waiting = null;
          schedule(entry);
        });
      }
      return;
    }

    const sheet = filterSheet(scope);
    const graph = getGraph(sheet, texture);
    if (entry.graph !== graph) {
      // The current lens is always retained through pruning.
      graph.references++;
      detach(entry);
      entry.graph = graph;
      entry.host.style.setProperty(FILTER_PROPERTY, 'url(#' + graph.id + ')');
      entry.host.dataset.academyOptic = 'svg';
      pruneFilters(sheet);
    }
  }

  function flush() {
    frame = 0;
    const work = Array.from(pending);
    pending.clear();
    // Offset dimensions stay stable under GSAP transforms. Batch geometry
    // reads before assigning SVG references to the actual backdrop hosts.
    const plans = work.filter(entry => entries.get(entry.host) === entry)
      .map(entry => [entry, geometry(entry)]);
    for (const [entry, plan] of plans) apply(entry, plan);
  }

  function schedule(entry) {
    if (entries.get(entry.host) !== entry) return;
    pending.add(entry);
    if (!frame) frame = requestAnimationFrame(flush);
  }

  function mount(host) {
    const previous = entries.get(host);
    if (previous) {
      schedule(previous);
      return;
    }
    const entry = { host, visible: !intersection, graph: null, waiting: null };
    entries.set(host, entry);
    intersection?.observe(host);
    resize?.observe(host);
    if (!intersection) schedule(entry);
  }

  function unmount(host) {
    const entry = entries.get(host);
    if (!entry) return;
    intersection?.unobserve(host);
    resize?.unobserve(host);
    pending.delete(entry);
    entries.delete(host);
    detach(entry);
  }

  function scan(root) {
    if (!supported || !root) return;
    if (root.matches?.(SELECTOR)) mount(root);
    for (const host of root.querySelectorAll(SELECTOR)) mount(host);
  }

  function sync() {
    if (allowed()) {
      for (const entry of entries.values()) schedule(entry);
    } else {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      pending.clear();
      for (const entry of entries.values()) detach(entry);
    }
  }

  function start() {
    if (!supported) return;
    if (typeof IntersectionObserver === 'function') {
      intersection = new IntersectionObserver((changes) => {
        for (const change of changes) {
          const entry = entries.get(change.target);
          if (!entry) continue;
          entry.visible = change.isIntersecting;
          schedule(entry);
        }
      }, { rootMargin: '36px 0px' });
    }
    if (typeof ResizeObserver === 'function') {
      resize = new ResizeObserver(changes => {
        for (const change of changes) {
          const entry = entries.get(change.target);
          if (entry?.visible) schedule(entry);
        }
      });
    }

    new MutationObserver(changes => {
      let removed = false;
      for (const change of changes) {
        if (change.target.closest?.('[data-academy-optic-defs]')) continue;
        if (change.type === 'attributes') {
          if (change.target.matches(SELECTOR)) mount(change.target);
          else unmount(change.target);
          continue;
        }
        for (const node of change.addedNodes) {
          if (node instanceof HTMLElement) scan(node);
        }
        removed ||= Array.from(change.removedNodes).some(node => node instanceof HTMLElement);
      }
      if (!removed) return;
      for (const host of entries.keys()) {
        if (!host.isConnected) unmount(host);
      }
      for (const [scope, sheet] of sheets) {
        if (scope.isConnected) continue;
        sheet.svg.remove();
        sheets.delete(scope);
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-academy-glass'] });
    new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    reducedTransparency.addEventListener('change', sync);
    forcedColors.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    if (!resize) window.addEventListener('resize', sync, { passive: true });
    scan(document.body);
  }

  window.AcademyGlass = Object.freeze({ supported, refresh: (root = document.body) => scan(root) });
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();

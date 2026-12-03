/* ═══════════════════════════════════════════════════════════════
   moosazafar.com — shared behaviour for every page

   Two rules this file is built around:

   1. Nothing here is required in order to read the site. Every
      effect is additive and each feature is isolated in safe(). If
      this file 404s or errors, the inline bootstrap in each page
      forces the final visible state.

   2. Animation loops stop when the tab is hidden or the pointer has
      settled, and never start under prefers-reduced-motion.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* Set to true at the very end of this file, once every feature has
     been set up. The inline bootstrap in each page watches this exact
     flag — a flag set at the top of the file would wrongly suppress the
     failsafe if anything below it threw. */
  window.__siteReady = false;

  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var dark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* Runs a feature in isolation. One broken effect must not take the
     rest of the page down with it. */
  function safe(label, fn) {
    try { fn(); }
    catch (e) {
      if (window.console && console.warn) console.warn('[site.js] ' + label + ' failed:', e);
    }
  }

  /* No preloader, intro or clock code any more (v1.6.0). Content shows
     on first paint; the name and hairline animate in plain CSS (see
     INTRO in site.css), so they never wait on this file. The clock and
     date in the home page's nav were replaced by section links. */

  /* ── TICKER ───────────────────────────────────────────────── */
  safe('ticker', function () {
    var tkri = $('#tkri');
    if (!tkri) return;
    var items = (tkri.getAttribute('data-items') || '').split('|').filter(Boolean);
    if (!items.length) return;

    var frag = document.createDocumentFragment();
    // Two passes: the -50% keyframe needs exactly double the content.
    for (var pass = 0; pass < 2; pass++) {
      items.forEach(function (t) {
        var s = document.createElement('span');
        s.className = 'ti';
        s.textContent = t;
        frag.appendChild(s);
        var g = document.createElement('span');
        g.className = 'tg';
        g.textContent = '✦';
        frag.appendChild(g);
      });
    }
    tkri.appendChild(frag);
  });

  /* The home page's lists (projects, timeline, tools) are plain static
     markup. They used to be generated from a JS array, which meant a
     section rendered empty whenever this file failed to load. */

  /* ── SCROLL REVEAL ────────────────────────────────────────── */
  var REVEAL = '.proj, .pcard, .tl-i';
  safe('scroll-reveal', function () {
    var targets = $$(REVEAL);
    if (!('IntersectionObserver' in window) || reduced) {
      targets.forEach(function (el) { el.classList.add('vis'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('vis');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    targets.forEach(function (el) { io.observe(el); });
  });

  /* Safety net: content must never remain invisible because a reveal
     mechanism misfired. */
  window.setTimeout(function () {
    $$(REVEAL).forEach(function (el) { el.classList.add('vis'); });
  }, 3000);

  /* ── GRAIN ────────────────────────────────────────────────── */
  safe('grain', function () {
    var grain = $('#grain');
    if (!grain || reduced) return;
    var ns = "<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'>" +
      "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' " +
      "numOctaves='4' stitchTiles='stitch'/></filter>" +
      "<rect width='300' height='300' filter='url(#n)'/></svg>";
    grain.style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(ns) + '")';
    grain.style.backgroundSize = '300px 300px';
    grain.style.opacity = dark ? '.03' : '.018';
  });

  /* ── CUSTOM CURSOR ───────────────────────────────────────────
     Only on a real pointer, never under reduced motion. The old
     build set `cursor:none` on <body> unconditionally, so touch
     users and anyone whose JS failed lost all pointer feedback.
     ──────────────────────────────────────────────────────────── */
  var mx = 0, my = 0;

  safe('cursor', function () {
    if (!finePointer || reduced) return;
    var dot = $('#cdot'), ring = $('#cring');
    if (!dot || !ring) return;

    root.classList.add('cursor-on');
    var rx = 0, ry = 0, raf = null;

    function followRing() {
      rx += (mx - rx) * 0.14;
      ry += (my - ry) * 0.14;
      ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px) translate(-50%,-50%)';
      // Stops once it has caught up rather than spinning forever.
      if (Math.abs(mx - rx) > 0.4 || Math.abs(my - ry) > 0.4) {
        raf = requestAnimationFrame(followRing);
      } else {
        raf = null;
      }
    }

    document.addEventListener('mousemove', function (e) {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = 'translate(' + mx + 'px,' + my + 'px) translate(-50%,-50%)';
      if (raf === null) raf = requestAnimationFrame(followRing);
    }, { passive: true });

    $$('a, button, .int, .photo-frame').forEach(function (el) {
      el.addEventListener('mouseenter', function () { ring.classList.add('big'); });
      el.addEventListener('mouseleave', function () { ring.classList.remove('big'); });
    });
  });

  /* ── BACKGROUND CANVAS ───────────────────────────────────────
     Was 704 dots redrawn every frame, forever, even on a hidden tab.
     Now: skipped entirely under reduced motion, density scales with
     the viewport, and the loop pauses when the tab is backgrounded.
     ──────────────────────────────────────────────────────────── */
  safe('canvas', function () {
    var canvas = $('#bg-canvas');
    if (!canvas || reduced || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    var dots = [];
    var raf = null;

    function build() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var cols = Math.max(10, Math.min(32, Math.round(window.innerWidth / 46)));
      var rows = Math.max(8, Math.min(22, Math.round(window.innerHeight / 40)));
      dots = [];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          dots.push({
            x: (c + 0.5) / cols,
            y: (r + 0.5) / rows,
            p: Math.random() * Math.PI * 2,
            s: 0.3 + Math.random() * 0.7
          });
        }
      }
    }

    function draw(ts) {
      var t = ts / 1000;
      var w = window.innerWidth, h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        var x = d.x * w, y = d.y * h;
        var boost = 0;
        if (finePointer) {
          var dx = x - mx, dy = y - my;
          var dist = Math.sqrt(dx * dx + dy * dy);
          boost = Math.max(0, 1 - dist / 200) * 0.15;
        }
        var a = (dark ? 0.05 : 0.08) + 0.025 * Math.sin(t * d.s + d.p) + boost;
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fillStyle = dark
          ? 'rgba(201,169,110,' + a + ')'
          : 'rgba(90,70,34,' + a + ')';
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    }

    function play() { if (raf === null) raf = requestAnimationFrame(draw); }
    function pause() { if (raf !== null) { cancelAnimationFrame(raf); raf = null; } }

    build();
    play();

    var rsz;
    window.addEventListener('resize', function () {
      window.clearTimeout(rsz);
      rsz = window.setTimeout(build, 150);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pause(); else play();
    });
  });

  /* ── PHONE: FADE THE PINNED PORTRAIT AS THE PAGE SCROLLS ─────
     The frame is fixed by CSS; this only drives its opacity. The
     .photo-fade class is set by the inline bootstrap before paint, so
     nothing here affects layout — if this block never runs, the
     bootstrap's failsafe drops the class and the photo returns to
     normal flow.
     ──────────────────────────────────────────────────────────── */
  safe('photo-fade', function () {
    var frame = $('.photo-frame');
    if (!frame) return;

    var mq = window.matchMedia('(max-width:768px)');
    var raf = null;

    // The gap between the dissolve edge and the rising text, in px. It
    // starts open and closes as you scroll, so the edge converges on the
    // text rather than running away from it. Driving this gap directly is
    // the only reliable way to control it: the parallax drift moves the
    // frame too, so a wipe derived from scroll alone drifts out of step.
    var LEAD_OPEN = 40;   // gap at rest
    var LEAD_TIGHT = 16;  // gap once settled — never 0, or type sits on the photo
    var LEAD_CLOSE = 300; // px of scroll over which it closes

    var DRIFT = 0.16;   // how far the photo creeps up per pixel scrolled
    var EASE = 0.16;    // follow factor; lower trails more softly

    // Dimming begins once you have scrolled this fraction of the photo's
    // own height — tied to the image rather than to the run, so it starts
    // at the same visual point whatever the screen size.
    var DIM_START_H = 0.2;
    // Finish the dim before the wipe does. Running them to the same point
    // meant the photo was already mostly erased by the time the dim
    // became visible, so the wipe appeared to be doing all the work.
    var DIM_END_SPAN = 0.8;
    // Below 2 the curve is far less back-loaded, so the dim reads early
    // instead of only in its last few frames.
    var DIM_POWER = 1.5;

    var shown = 0;      // eased wipe fraction actually rendered
    var baseTop = 0, baseH = 1;

    // Measured with the drift removed. The frame is position:fixed, so
    // these do not change while scrolling — only on resize.
    function measure() {
      // Publish the real nav height rather than trusting the CSS default:
      // the offset has to follow the nav if its type size ever changes.
      var nav = $('nav[aria-label="Primary"]');
      if (nav) {
        root.style.setProperty(
          '--phone-nav', Math.round(nav.getBoundingClientRect().height) + 'px');
      }
      root.style.setProperty('--photo-shift', '0px');
      var b = frame.getBoundingClientRect();
      baseTop = b.top;
      baseH = b.height || 1;
    }

    function update() {
      raf = null;
      if (!root.classList.contains('photo-fade')) return;

      var y = window.scrollY;
      var riser = $('.hmeta') || $('.hbio');
      var lead = LEAD_TIGHT +
        (LEAD_OPEN - LEAD_TIGHT) * Math.max(0, 1 - y / LEAD_CLOSE);

      // The frame's bottom edge for THIS scroll position, derived from the
      // measured base plus the drift about to be applied. Reading the live
      // rect instead returns last frame's drift, which is harmless while
      // scrolling smoothly but wrong after a jump (reload mid-page, jump to
      // top) — enough to leave type sitting on the photo.
      var bottom = baseTop + baseH - y * DRIFT;
      var erased = riser
        ? bottom - (riser.getBoundingClientRect().top - lead)
        : y;

      var target = Math.min(1, Math.max(0, erased / baseH));

      // Ease toward the target so the edge glides instead of stepping with
      // each scroll event, but never let easing leave it behind the text.
      shown += (target - shown) * EASE;
      if (shown < target && target - shown > 0.25) shown = target;
      if (Math.abs(target - shown) < 0.002) shown = target;

      // Scroll distance over which the photo clears, derived rather than
      // hardcoded so the dim finishes with the wipe at any screen size.
      // Solves for the scroll at which the wipe would reach full height,
      // accounting for the drift moving the frame as the text rises.
      var restGap = (riser
        ? riser.getBoundingClientRect().top + y - (baseTop + baseH)
        : 0);
      var span = Math.max(1, (baseH + restGap - LEAD_TIGHT) / (1 - DRIFT));

      // Holds briefly, then eases away — starting early enough and on a
      // shallow enough curve that the dimming is actually visible rather
      // than being hidden behind the wipe.
      var dimFrom = baseH * DIM_START_H;
      var dimTo = span * DIM_END_SPAN;
      var u = dimTo > dimFrom
        ? Math.min(1, Math.max(0, (y - dimFrom) / (dimTo - dimFrom)))
        : (y >= dimFrom ? 1 : 0);
      var dim = 1 - Math.pow(u, DIM_POWER);

      root.style.setProperty('--photo-wipe', (shown * 100).toFixed(2) + '%');
      // Soft edge ramps in over the first 10% of the wipe, so the photo is
      // crisp to its bottom edge while the page is at rest.
      root.style.setProperty(
        '--photo-soft', (16 * Math.min(1, shown / 0.1)).toFixed(2) + '%');
      root.style.setProperty('--photo-shift', (-y * DRIFT).toFixed(1) + 'px');
      root.style.setProperty('--photo-dim', dim.toFixed(3));
      // No mask support: opacity has to carry the dissolve as well.
      root.style.setProperty('--photo-fade', ((1 - shown) * dim).toFixed(3));

      if (shown !== target && raf === null) raf = requestAnimationFrame(update);
    }

    function onScroll() {
      if (raf === null) raf = requestAnimationFrame(update);
    }

    function sync() {
      if (mq.matches && !reduced) {
        root.classList.add('photo-fade');
        measure();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', measure);
        update();
      } else {
        // Rotating to landscape or widening past the breakpoint must put
        // the photo back in flow, or it stays pinned on desktop.
        root.classList.remove('photo-fade');
        root.style.removeProperty('--photo-wipe');
        root.style.removeProperty('--photo-soft');
        root.style.removeProperty('--photo-shift');
        root.style.removeProperty('--photo-dim');
        root.style.removeProperty('--photo-fade');
        shown = 0;
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', measure);
        if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
      }
    }

    sync();
    if (mq.addEventListener) mq.addEventListener('change', sync);
    else if (mq.addListener) mq.addListener(sync);

    // The nav is set in a webfont, so it grows once that loads. Measuring
    // only at startup captured the fallback-font height and left the
    // portrait a few px high. Re-measure when the fonts settle and again
    // on load.
    function remeasure() {
      if (!root.classList.contains('photo-fade')) return;
      measure();
      update();
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(remeasure).catch(function () {});
    }
    window.addEventListener('load', remeasure, { once: true });
  });

  /* ── LINK LABEL SCRAMBLE (photography page tiles) ─────────── */
  safe('scramble', function () {
    if (reduced) return;
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    $$('.int').forEach(function (el) {
      var target = $('.it', el);
      if (!target) return;
      var original = target.textContent;
      var raf = null;

      el.addEventListener('mouseenter', function () {
        var upper = original.toUpperCase();
        var start = performance.now();
        if (raf !== null) cancelAnimationFrame(raf);
        (function frame(now) {
          var p = Math.min((now - start) / 420, 1);
          target.textContent = upper.split('').map(function (c, i) {
            if (c === ' ' || c === '&') return c;
            return i / upper.length < p ? c : chars[Math.floor(Math.random() * chars.length)];
          }).join('');
          if (p < 1) raf = requestAnimationFrame(frame);
          else { target.textContent = upper; raf = null; }
        })(start);
      });

      el.addEventListener('mouseleave', function () {
        if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
        target.textContent = original;
      });
    });
  });

  /* ── SCREENSHOT POPUP ─────────────────────────────────────────
     A project row carrying data-shot opens its image(s) in a modal
     <dialog>. Several images are given as "|"-separated lists in
     data-shot, -w, -h, -alt and -cap; then Prev / Next, the arrow
     keys, or a click on the image step through them. Built on first
     use, so nothing is downloaded by people who never open it.
     Escape, Close, or a click outside the image closes it.
     ──────────────────────────────────────────────────────────── */
  safe('screenshot popup', function () {
    var rows = $$('.proj[data-shot]');
    if (!rows.length || !window.HTMLDialogElement) {
      $$('.proj-open').forEach(function (el) { el.style.display = 'none'; });
      rows.forEach(function (el) { el.classList.remove('has-shot'); });
      return;
    }
    var dlg = null, img = null, cap = null, count = null, prev = null, next = null;
    var opener = null, shots = [], at = 0;

    function list(row, name) {
      return (row.getAttribute(name) || '').split('|').map(function (v) { return v.trim(); });
    }

    function button(label, cls) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = label;
      return b;
    }

    function show(i) {
      at = (i + shots.length) % shots.length;
      var sh = shots[at];
      img.src = sh.src;
      img.width = sh.w;
      img.height = sh.h;
      img.alt = sh.alt;
      cap.textContent = sh.cap;
      count.textContent = shots.length > 1 ? (at + 1) + ' / ' + shots.length : '';
      dlg.setAttribute('aria-label', sh.cap || 'Screenshot');
    }

    function build() {
      dlg = document.createElement('dialog');
      dlg.className = 'shot-dlg';
      img = document.createElement('img');
      var bar = document.createElement('div');
      bar.className = 'shot-bar';
      cap = document.createElement('span');
      cap.className = 'shot-cap';
      count = document.createElement('span');
      count.className = 'shot-count';
      prev = button('Prev', 'shot-nav');
      next = button('Next', 'shot-nav');
      var close = button('Close', 'shot-close');
      [cap, count, prev, next, close].forEach(function (el) { bar.appendChild(el); });
      dlg.appendChild(img);
      dlg.appendChild(bar);
      document.body.appendChild(dlg);

      prev.addEventListener('click', function (e) { e.stopPropagation(); show(at - 1); });
      next.addEventListener('click', function (e) { e.stopPropagation(); show(at + 1); });
      dlg.addEventListener('click', function (e) {
        if (e.target === img) { if (shots.length > 1) show(at + 1); return; }
        if (bar.contains(e.target) && e.target !== close) return;
        dlg.close();
      });
      dlg.addEventListener('keydown', function (e) {
        if (shots.length < 2) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1); }
      });
      dlg.addEventListener('close', function () {
        if (opener && opener.focus) opener.focus();
        opener = null;
      });
    }

    function open(row, from) {
      if (!dlg) build();
      var src = list(row, 'data-shot'), w = list(row, 'data-shot-w'), h = list(row, 'data-shot-h');
      var alt = list(row, 'data-shot-alt'), caps = list(row, 'data-shot-cap');
      shots = src.filter(Boolean).map(function (u, i) {
        return { src: u, w: +w[i] || 0, h: +h[i] || 0, alt: alt[i] || '', cap: caps[i] || caps[0] || '' };
      });
      if (!shots.length) return;
      var many = shots.length > 1;
      prev.hidden = next.hidden = count.hidden = !many;
      dlg.classList.toggle('many', many);
      opener = from;
      show(0);
      dlg.showModal();
      if (many) next.focus();
    }

    rows.forEach(function (row) {
      var btn = $('.shot-btn', row);
      row.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('a')) return;
        if (window.getSelection && String(window.getSelection())) return;
        open(row, btn);
      });
    });
  });

  /* ── PREFETCH FALLBACK ────────────────────────────────────────
     Chromium prerenders the section pages from the speculation rules
     in the page's <head>. Other browsers get a plain prefetch of the
     same pages, added only after load so it never competes with the
     page's own files on a slow connection. */
  safe('prefetch', function () {
    var rules = $('script[type="speculationrules"]');
    if (!rules) return;
    if (window.HTMLScriptElement && HTMLScriptElement.supports &&
        HTMLScriptElement.supports('speculationrules')) return;
    var urls;
    try { urls = JSON.parse(rules.textContent).prerender[0].urls; } catch (e) { return; }
    function add() {
      urls.forEach(function (u) {
        var l = document.createElement('link');
        l.rel = 'prefetch';
        l.href = u;
        document.head.appendChild(l);
      });
    }
    if (document.readyState === 'complete') add();
    else window.addEventListener('load', add, { once: true });
  });

  /* ── INDEX FILTER (home, v1.7.0) ─────────────────────────────
     The buttons stay hidden without this script, so every row shows. */
  safe('index filter', function () {
    var bar = $('.xf');
    if (!bar) return;
    var rows = $$('.xr');
    bar.hidden = false;
    $$('.xf-b', bar).forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-f');
        $$('.xf-b', bar).forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        rows.forEach(function (r) {
          r.hidden = !(f === 'all' || r.getAttribute('data-cat') === f);
        });
      });
    });
  });

  /* ── INDEX PREVIEW (home, v1.7.0) ────────────────────────────
     Mouse users: a picture of the hovered row floats beside the
     cursor, easing after it. Touch screens show inline thumbnails
     (CSS) instead, so this only runs with a fine pointer. */
  safe('index preview', function () {
    var links = $$('.xr a[data-img]');
    if (!links.length || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    var box = document.createElement('div');
    box.className = 'xprev';
    box.setAttribute('aria-hidden', 'true');
    var img = document.createElement('img');
    img.alt = '';
    box.appendChild(img);
    document.body.appendChild(box);

    var tx = 0, ty = 0, x = 0, y = 0, raf = null, on = false;
    var W = 320, H = 213;
    function tick() {
      x += (tx - x) * (reduced ? 1 : 0.18);
      y += (ty - y) * (reduced ? 1 : 0.18);
      box.style.setProperty('--px', x + 'px');
      box.style.setProperty('--py', y + 'px');
      raf = (on && (Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5)) ? requestAnimationFrame(tick) : null;
    }
    function aim(e) {
      // Sit to the right of the cursor, or to the left near the edge.
      var right = e.clientX + 28 + W < window.innerWidth;
      tx = right ? e.clientX + 28 : e.clientX - 28 - W;
      ty = Math.min(Math.max(e.clientY - H / 2, 12), window.innerHeight - H - 12);
      if (raf === null) raf = requestAnimationFrame(tick);
    }
    links.forEach(function (a) {
      // Warm the cache so the first hover isn't blank.
      a.addEventListener('mouseenter', function (e) {
        img.src = a.getAttribute('data-img');
        box.classList.toggle('cut', a.hasAttribute('data-cut'));
        if (!on) { aim(e); x = tx; y = ty; tick(); }
        on = true;
        box.classList.add('on');
      });
      a.addEventListener('mousemove', aim);
      a.addEventListener('mouseleave', function () { on = false; box.classList.remove('on'); });
    });
    window.addEventListener('scroll', function () { on = false; box.classList.remove('on'); }, { passive: true });
  });

  /* ── AIRFLOW (home hero, v2.0) ───────────────────────────────
     Streamlines of air flowing left to right past a round obstacle —
     the textbook potential flow past a cylinder:
       u = U (1 - R²(x² - y²) / r⁴),   v = -U · 2R²xy / r⁴
     The obstacle follows the mouse; with no mouse it drifts on its
     own. Particles leave fading trails. Paused off-screen and on a
     hidden tab; under reduced motion one still frame is drawn.
     ──────────────────────────────────────────────────────────── */
  safe('airflow', function () {
    var c = $('#flow');
    if (!c || !c.getContext) return;
    var hero = c.parentNode;
    var ctx = c.getContext('2d');
    var W = 0, H = 0, dpr = 1, parts = [], raf = null, visible = true;
    var ox = 0, oy = 0, tx = 0, ty = 0, R = 110, U = 1.6, mouseAt = 0;
    var col = getComputedStyle(root).getPropertyValue('--accent').trim() || '#c9a96e';

    function size() {
      var r = hero.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      c.width = W * dpr; c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      R = Math.max(70, Math.min(140, W * 0.08));
      var n = Math.round(Math.min(650, W * H / 2000));
      parts = [];
      for (var i = 0; i < n; i++) parts.push(spawn(true));
      if (!ox) { ox = W * 0.72; oy = H * 0.5; tx = ox; ty = oy; }
    }
    function spawn(anywhere) {
      return { x: anywhere ? Math.random() * W : -10 - Math.random() * 60, y: Math.random() * H,
               life: 0, max: 120 + Math.random() * 220, s: 0.6 + Math.random() * 0.8 };
    }
    function vel(x, y) {
      var dx = x - ox, dy = y - oy, r2 = dx * dx + dy * dy;
      if (r2 < R * R * 0.9) return null;
      var R2 = R * R, r4 = r2 * r2;
      return [U * (1 - R2 * (dx * dx - dy * dy) / r4), -U * 2 * R2 * dx * dy / r4];
    }
    function step(t) {
      if (Date.now() - mouseAt > 2500) {
        // Wander when no one is steering.
        tx = W * (0.68 + 0.12 * Math.sin(t / 5200));
        ty = H * (0.5 + 0.22 * Math.sin(t / 3700));
      }
      ox += (tx - ox) * 0.06; oy += (ty - oy) * 0.06;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.globalAlpha = dark ? 0.5 : 0.6;
      ctx.beginPath();
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i], v = vel(p.x, p.y);
        if (!v || p.x > W + 10 || p.life++ > p.max) { parts[i] = spawn(false); continue; }
        var nx = p.x + v[0] * p.s * 1.6, ny = p.y + v[1] * p.s * 1.6;
        ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny);
        p.x = nx; p.y = ny;
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    function loop(t) { step(t); raf = (visible && !document.hidden) ? requestAnimationFrame(loop) : null; }
    function play() { if (raf === null && !reduced && visible && !document.hidden) raf = requestAnimationFrame(loop); }

    size();
    if (reduced) {
      // One still frame: long streamlines traced across the hero.
      for (var k = 0; k < 400; k++) step(0);
      return;
    }
    play();
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = hero.getBoundingClientRect();
      tx = e.clientX - r.left; ty = e.clientY - r.top; mouseAt = Date.now();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; play(); }).observe(hero);
    }
    document.addEventListener('visibilitychange', play);
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 200); });
  });

  /* ── DOORS (home, v2.0) ──────────────────────────────────────
     The hovered or focused door opens; the last one opened stays
     open when the pointer leaves, so the row never collapses flat. */
  safe('doors', function () {
    var doors = $$('.door');
    function open(d) { doors.forEach(function (o) { o.classList.toggle('is-open', o === d); }); }
    doors.forEach(function (d) {
      d.addEventListener('mouseenter', function () { open(d); });
      d.addEventListener('focus', function () { open(d); });
    });
  });

  /* ── COUNTERS (home, v2.0) ───────────────────────────────────
     Numbers count up once on first sight. The final value is already
     in the markup, so nothing is lost without this. */
  safe('counters', function () {
    var els = $$('.pf-n[data-to]');
    if (!els.length || reduced || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        var el = e.target, to = +el.getAttribute('data-to'), suf = el.getAttribute('data-suf') || '', t0 = null;
        (function f(ts) {
          if (t0 === null) t0 = ts;
          var k = Math.min(1, (ts - t0) / 1400), ease = 1 - Math.pow(1 - k, 3);
          el.textContent = Math.round(to * ease) + (k === 1 ? suf : '');
          if (k < 1) requestAnimationFrame(f);
        })(performance.now());
      });
    }, { threshold: 0.6 });
    els.forEach(function (el) { io.observe(el); });
  });

  /* ── SCROLL PROGRESS (home, v2.0) ──────────────────────────── */
  safe('scroll progress', function () {
    var bar = $('.sprog');
    if (!bar) return;
    var q = false;
    function upd() {
      q = false;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.setProperty('--sp', h > 0 ? Math.min(1, window.scrollY / h) : 0);
    }
    window.addEventListener('scroll', function () { if (!q) { q = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  });

  /* Everything above was set up without throwing out of a safe() block,
     so the bootstrap's failsafe can stand down. */
  window.__siteReady = true;
})();

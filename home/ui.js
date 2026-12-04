/* SYSTEMS — page UI that works with or without WebGL.
   Maps scroll to a "station" coordinate S (0 = hero … 4 = contact),
   fades the panels, drives the rail and the static stills. */
(function () {
  'use strict';
  var root = document.documentElement;
  var rm = root.classList.contains('rm');
  var secs = [].slice.call(document.querySelectorAll('.stop'));
  var pins = secs.map(function (s) { return [].slice.call(s.querySelectorAll('.pin')); });
  var railLinks = [].slice.call(document.querySelectorAll('.rail a'));
  var railFill = document.querySelector('.rail-fill');
  var stills = [].slice.call(document.querySelectorAll('.stills img'));
  var scrimHero = document.querySelector('.scrim-hero');
  var scrimSide = document.querySelector('.scrim-side');
  var scrimEnd = document.querySelector('.scrim-end');
  var gaps = [].slice.call(document.querySelectorAll('.transit p'));
  var N = secs.length;
  var centers = [], vh = 0, S = 0, lastActive = -1, queued = false;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  function measure() {
    vh = window.innerHeight;
    centers = secs.map(function (s) {
      var top = s.getBoundingClientRect().top + window.scrollY;
      return top + Math.max(0, s.offsetHeight - vh) / 2;
    });
  }
  function computeS() {
    var y = window.scrollY;
    if (y <= centers[0]) return 0;
    for (var i = 0; i < N - 1; i++) {
      if (y < centers[i + 1]) return i + (y - centers[i]) / (centers[i + 1] - centers[i]);
    }
    return N - 1;
  }

  function update() {
    queued = false;
    S = computeS();
    for (var i = 0; i < N; i++) {
      var d = Math.abs(S - i);
      var o = 1 - smooth(0.12, 0.3, d);   /* gone before the between-stops caption appears */
      if (i === 0) o = 1 - smooth(0.1, 0.3, S);
      for (var k = 0; k < pins[i].length; k++) {
        var p = pins[i][k];
        p.style.opacity = o.toFixed(3);
        if (!rm) p.style.transform = 'translate3d(0,' + ((i - S) * 60).toFixed(1) + 'px,0)';
        p.style.pointerEvents = o > 0.5 ? '' : 'none';
      }
    }
    var active = Math.round(S);
    if (active !== lastActive) {
      railLinks.forEach(function (a, i) {
        a.classList.toggle('on', i === active);
        if (i === active) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
      });
      stills.forEach(function (im, i) { im.classList.toggle('on', i === active); });
      root.classList.toggle('at-hero', active === 0);
      lastActive = active;
    }
    /* between two stations, the next one's number and a line about the move */
    for (var g = 0; g < gaps.length; g++) {
      var f = S - g, go = smooth(0.32, 0.44, f) * (1 - smooth(0.56, 0.68, f));
      gaps[g].style.opacity = go.toFixed(3);
      if (!rm) gaps[g].style.transform = (window.innerWidth > 760 ? 'translateY(-50%) ' : '') + 'translate3d(0,' + ((0.5 - f) * 50).toFixed(1) + 'px,0)';
    }
    if (railFill) railFill.style.height = (clamp(S / (N - 1), 0, 1) * 100).toFixed(2) + '%';
    scrimHero.style.opacity = (1 - smooth(0.2, 0.6, S)).toFixed(3);
    var side = Math.min(smooth(0.45, 0.8, S), 1 - smooth(3.2, 3.6, S));
    scrimSide.style.opacity = side.toFixed(3);
    scrimEnd.style.opacity = smooth(3.4, 3.8, S).toFixed(3);
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }

  /* In-page links glide to the centre of a station, where the camera rests */
  function indexOfHash(h) {
    for (var i = 0; i < N; i++) if ('#' + secs[i].id === h) return i;
    return -1;
  }
  function go(i, instant) {
    window.scrollTo({ top: Math.round(centers[i]), behavior: (rm || instant) ? 'auto' : 'smooth' });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var i = indexOfHash(a.getAttribute('href'));
    if (i < 0) return;
    e.preventDefault();
    go(i);
    if (history.replaceState) history.replaceState(null, '', i === 0 ? location.pathname + location.search : a.getAttribute('href'));
    var target = secs[i].querySelector(i === 0 ? '.btn' : 'h2');
    if (target && i > 0) { target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
  });
  /* Keyboard users: focusing a link in a faded panel brings its station into view */
  document.addEventListener('focusin', function (e) {
    var s = e.target.closest && e.target.closest('.stop');
    if (!s) return;
    var i = secs.indexOf(s);
    if (Math.abs(S - i) > 0.12) go(i, true);
  });

  window.addEventListener('scroll', queue, { passive: true });
  var lastW = window.innerWidth;
  window.addEventListener('resize', function () { measure(); queue(); lastW = window.innerWidth; });
  window.addEventListener('load', function () { measure(); queue(); });
  measure(); update();
  if (location.hash) { var hi = indexOfHash(location.hash); if (hi > 0) setTimeout(function () { measure(); go(hi, true); }, 60); }

  function goStatic() {
    root.classList.add('static');
    root.classList.remove('gl-ready');
    lastActive = -1; queue();
  }
  window.SYS = {
    getS: function () { return S; },
    goStatic: goStatic
  };
  /* Failsafe: if WebGL hasn't come up (CDN blocked, driver issue), show the stills */
  if (!root.classList.contains('static') && !root.classList.contains('still')) {
    setTimeout(function () { if (!root.classList.contains('gl-ready')) goStatic(); }, 9000);
  }
})();

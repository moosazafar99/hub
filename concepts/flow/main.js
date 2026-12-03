import { createFluid } from './fluid.js';

const root = document.documentElement;
const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
const mqNarrow = matchMedia('(max-width: 820px)');
const mqFine = matchMedia('(hover: hover) and (pointer: fine)');
const reduce = mqReduce.matches;
const small = mqNarrow.matches || !mqFine.matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

document.getElementById('yr').textContent = new Date().getFullYear();

/* ---------------- fluid hosts ---------------- */
const SUPPLY = [0.55, 0, 0], RETURN = [0, 0.55, 0];

function fluidOpts(extra) {
  return Object.assign(small
    ? { simRes: 80, dyeRes: 320, iterations: 14, dyeDiss: 0.7, dpr: Math.min(devicePixelRatio || 1, 1.5) }
    : { simRes: 128, dyeRes: 640, iterations: 22, dpr: Math.min(devicePixelRatio || 1, 2) }, extra);
}

// Hero: a supply diffuser top-left, a warm return plume bottom-right, occasional gusts.
function heroAmbient() {
  let gustT = 3.2;
  return (t, dt, f) => {
    const k = small ? 1.15 : 1, ck = small ? 1.6 : 1;
    const pulse = 0.65 + 0.35 * Math.sin(t * 0.8);
    const a = -0.32 + 0.22 * Math.sin(t * 0.47);
    f.splat(0.0, 0.8, Math.cos(a) * 170 * pulse * k, Math.sin(a) * 170 * pulse, [0.028 * pulse * ck, 0, 0], 0.6);
    const b = Math.PI - 0.95 + 0.25 * Math.sin(t * 0.61 + 1.3);
    f.splat(1.0, 0.12, Math.cos(b) * 150 * k, Math.sin(b) * 150, [0, ck * 0.03 * (0.7 + 0.3 * Math.sin(t * 0.9 + 2)), 0], 0.6);
    // opening: two jets fire at the name — cool supply from the left, warm return rising from below
    if (t < 3.2) {
      const e = t < 2.2 ? 1 : 1 - (t - 2.2);
      const wob = 0.03 * Math.sin(t * 7);
      f.splat(0.0, (small ? 0.62 : 0.5) + wob, 1400 * e, 60 * Math.sin(t * 5), [0.09 * e * ck, 0, 0], 0.55);
      f.splat(0.72 + wob, 0.0, -80 * Math.sin(t * 4), 1300 * e, [0, 0.09 * e * ck, 0], 0.55);
    }
    // a gust every few seconds keeps the room alive when nobody is stirring
    if (t > gustT) {
      gustT = t + 4.5 + Math.random() * 3;
      const left = Math.random() < 0.5, y = 0.25 + Math.random() * 0.5;
      f.splat(left ? 0.02 : 0.98, y, (left ? 1 : -1) * 900, (Math.random() - 0.5) * 300, left ? [0.3, 0, 0] : [0, 0.3, 0], 1.3);
    }
  };
}

// Finale: warm rising from the floor, cool falling in from the sides.
function finaleAmbient() {
  let burst = true;
  return (t, dt, f) => {
    const p = 0.6 + 0.4 * Math.sin(t * 0.7);
    f.splat(0.5 + 0.18 * Math.sin(t * 0.33), 0.0, 0, 200 * p, [0, 0.06 * p, 0], 0.9);
    f.splat(0.0, 0.62, 160, -40, [0.045, 0, 0], 0.7);
    f.splat(1.0, 0.62, -160, -40, [0.045, 0, 0], 0.7);
    if (burst && t > 0.1) {
      burst = false;
      for (let i = 0; i < 6; i++) {
        const x = 0.1 + i * 0.16, s = i % 2 ? 1 : -1;
        f.splat(x, 0.35 + 0.3 * (i % 2), s * 500, 700, f.colorAt(x, 0.5), 1.8);
      }
    }
  };
}

function setupHost(host, kind) {
  const canvas = host.querySelector('canvas.fluid');
  const textEls = kind === 'hero' ? [...host.querySelectorAll('#name span')] : [...host.querySelectorAll('.fluid-text')];
  let fluid;
  try {
    fluid = createFluid(canvas, fluidOpts({
      textEls,
      ambient: reduce ? null : (kind === 'hero' ? heroAmbient() : finaleAmbient()),
      dilate: kind === 'hero' ? 0.045 : 0.06,
    }));
  } catch (e) {
    return null;
  }

  // pre-roll the hero so the very first painted frame already has air curling round the letters
  if (!reduce && kind === 'hero') fluid.still(small ? 50 : 80);

  if (reduce) {
    const paint = () => { fluid.resize(true); fluid.still(small ? 120 : 150, kind === 'hero' ? heroAmbient() : finaleAmbient()); };
    paint();
    let tm; addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(paint, 250); });
    return fluid;
  }

  // stirring: mouse/pen through pointer events, fingers through passive touch events so scrolling still works
  host.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') fluid.move('m', e.clientX, e.clientY); });
  host.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') fluid.end('m'); });
  const onTouch = e => { for (const t of e.changedTouches) fluid.move('t' + t.identifier, t.clientX, t.clientY); };
  host.addEventListener('touchstart', e => {
    for (const t of e.changedTouches) {
      const r = canvas.getBoundingClientRect();
      const x = (t.clientX - r.left) / r.width, y = 1 - (t.clientY - r.top) / r.height;
      fluid.splat(x, y, 0, 260, fluid.colorAt(x, 0.6), 2.2);
    }
    onTouch(e);
  }, { passive: true });
  host.addEventListener('touchmove', onTouch, { passive: true });
  const endTouch = e => { for (const t of e.changedTouches) fluid.end('t' + t.identifier); };
  host.addEventListener('touchend', endTouch, { passive: true });
  host.addEventListener('touchcancel', endTouch, { passive: true });

  let visible = false;
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && !document.hidden) fluid.start(); else fluid.stop();
  }, { rootMargin: '80px 0px' }).observe(host);
  document.addEventListener('visibilitychange', () => { if (document.hidden) fluid.stop(); else if (visible) fluid.start(); });

  let tm;
  addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(() => fluid.resize(false) || fluid.drawText(), 200); });
  return fluid;
}

const fontsReady = Promise.race([
  Promise.all([
    document.fonts.load('600 100px Cormorant'),
    document.fonts.load('400 16px "IBM Plex Sans"'),
  ]).then(() => document.fonts.ready),
  new Promise(r => setTimeout(r, 2500)),
]);

fontsReady.then(() => {
  const probe = document.createElement('canvas');
  const ok = !!(probe.getContext && probe.getContext('webgl2'));
  let hero = null, fin = null;
  if (ok) {
    root.classList.add('gl');
    hero = setupHost(document.getElementById('hero'), 'hero');
    fin = setupHost(document.getElementById('contact'), 'finale');
  }
  if (!hero || !fin) { root.classList.remove('gl'); root.classList.add('no-gl'); }
  if (reduce) root.classList.add('still-mode');
  requestAnimationFrame(() => root.classList.add('ready'));
});

/* ---------------- nav ---------------- */
const nav = document.getElementById('nav');
const onNav = () => nav.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', onNav, { passive: true }); onNav();

/* ---------------- rooms: pinned horizontal gallery ---------------- */
const rooms = document.getElementById('rooms');
const pin = rooms.querySelector('.rooms-pin');
const track = rooms.querySelector('.rooms-track');
const bar = rooms.querySelector('.rooms-progress i');
const panels = [...rooms.querySelectorAll('.panel')];
const layers = [...rooms.querySelectorAll('.layer')].map(el => ({ el, depth: +el.dataset.depth || 0, px: 0, mx: 0, my: 0, tx: 0, ty: 0 }));
let stacked = true, travel = 0;

function layoutRooms() {
  stacked = reduce || mqNarrow.matches || innerHeight < 560 || innerWidth / innerHeight < 1.05;
  root.classList.toggle('stack', stacked);
  if (stacked) { rooms.style.height = ''; track.style.transform = ''; layers.forEach(l => (l.el.style.transform = '')); return; }
  travel = Math.max(0, track.scrollWidth - innerWidth);
  rooms.style.height = (travel + innerHeight) + 'px';
  updateRooms();
}

let mouseTick = false;
function updateRooms() {
  if (stacked) return;
  const top = rooms.getBoundingClientRect().top;
  const p = clamp(-top / Math.max(1, travel), 0, 1);
  track.style.transform = `translate3d(${(-p * travel).toFixed(1)}px,0,0)`;
  bar.style.transform = `scaleX(${p.toFixed(4)})`;
  const vc = innerWidth / 2;
  for (const l of layers) {
    const panel = l.el.closest('.panel');
    const r = panel.getBoundingClientRect();
    l.px = -((r.left + r.width / 2) - vc) * l.depth;
  }
  applyLayers();
}
function applyLayers() {
  for (const l of layers) {
    l.el.style.transform = `translate3d(${(l.px + l.mx).toFixed(1)}px,${l.my.toFixed(1)}px,0)`;
  }
}

let scrollQueued = false;
addEventListener('scroll', () => {
  if (scrollQueued) return; scrollQueued = true;
  requestAnimationFrame(() => { scrollQueued = false; updateRooms(); });
}, { passive: true });
let rtm;
addEventListener('resize', () => { clearTimeout(rtm); rtm = setTimeout(layoutRooms, 120); });
layoutRooms();
addEventListener('load', layoutRooms);
fontsReady.then(layoutRooms);

/* depth on pointer + heat-shimmer distortion on hover (fine pointers only) */
if (!reduce && mqFine.matches) {
  const noise = document.getElementById('shimmer-noise');
  const map = document.getElementById('shimmer-map');
  let active = null, scale = 0, target = 0, raf = 0, t0 = performance.now();

  function tick(now) {
    scale += (target - scale) * 0.1;
    const t = (now - t0) / 1000;
    noise.setAttribute('baseFrequency', `${(0.010 + 0.002 * Math.sin(t * 1.3)).toFixed(4)} ${(0.028 + 0.006 * Math.sin(t * 0.9)).toFixed(4)}`);
    map.setAttribute('scale', scale.toFixed(2));
    for (const l of layers) { l.mx += (l.tx - l.mx) * 0.08; l.my += (l.ty - l.my) * 0.08; }
    applyLayers();
    if (target === 0 && scale < 0.3) {
      map.setAttribute('scale', '0');
      if (active) { active.forEach(el => { el.classList.remove('hot'); el.querySelector('img').style.filter = ''; }); active = null; }
      const moving = layers.some(l => Math.abs(l.tx - l.mx) > 0.2 || Math.abs(l.ty - l.my) > 0.2);
      if (!moving) { raf = 0; return; }
    }
    raf = requestAnimationFrame(tick);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  for (const panel of panels) {
    const stage = panel.querySelector('.panel-stage');
    const dist = [...stage.querySelectorAll('.distort')];
    const own = layers.filter(l => panel.contains(l.el));
    panel.addEventListener('pointerenter', () => {
      if (stacked) return;
      if (active) active.forEach(el => { el.classList.remove('hot'); el.querySelector('img').style.filter = ''; });
      active = dist; dist.forEach(el => { el.classList.add('hot'); el.querySelector('img').style.filter = 'url(#shimmer)'; });
      target = 11; kick();
    });
    panel.addEventListener('pointermove', e => {
      if (stacked) return;
      const r = stage.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
      for (const l of own) { l.tx = -nx * l.depth * 160; l.ty = -ny * l.depth * 120; }
      kick();
    });
    panel.addEventListener('pointerleave', () => {
      target = 0; for (const l of own) { l.tx = 0; l.ty = 0; } kick();
    });
  }
}

/* ---------------- selected work strip ---------------- */
const strip = document.querySelector('.strip');
document.querySelectorAll('.work-ctrl .arrow').forEach(b => b.addEventListener('click', () => {
  const card = strip.querySelector('li');
  strip.scrollBy({ left: +b.dataset.dir * (card.offsetWidth + 20) * 2, behavior: reduce ? 'auto' : 'smooth' });
}));

/* ---------------- reveals ---------------- */
if (!reduce && 'IntersectionObserver' in window) {
  const els = document.querySelectorAll('.work-head, .strip, .work-credit, .rooms-intro');
  els.forEach(el => el.classList.add('rv'));
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
  els.forEach(el => io.observe(el));
}

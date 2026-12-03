/* LIVING DRAWING — sheet M-001
   Hand-built isometric linework, generated from world coordinates (mm/10),
   drawn in stroke by stroke, then brought to life with flow along the
   ducts, pipes and control wiring. No libraries. */
(function () {
  'use strict';
  var doc = document.documentElement;
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mqPhone = window.matchMedia('(max-width: 760px)');
  var fine = window.matchMedia('(pointer: fine)').matches;
  if (!RM) doc.classList.add('anim');
  if (fine) doc.classList.add('fine');

  /* ───────── isometric projection ───────── */
  var K = 0.56, OX = 470, OY = 374, C30 = 0.8660254, S30 = 0.5;
  function P(x, y, z) { return [OX + (x - y) * C30 * K, OY + (x + y) * S30 * K - z * K]; }
  function f(n) { return Math.round(n * 10) / 10; }
  function pts(arr) { return arr.map(function (p) { var q = P(p[0], p[1], p[2]); return f(q[0]) + ',' + f(q[1]); }); }
  function dPoly(arr, close) { var s = pts(arr); return 'M' + s.join('L') + (close ? 'Z' : ''); }

  /* ───────── tiny SVG string builder with draw-in timing ───────── */
  var out = [];          // current buffer
  var T = 0, STEP = 0.012; // draw-in clock (seconds)
  function at(t, step) { T = t; STEP = step == null ? STEP : step; }
  function path(d, cls, extra) {
    out.push('<path class="ln ' + (cls || '') + '" d="' + d + '" pathLength="1" data-t="' + f(T * 100) / 100 + '"' + (extra || '') + '/>');
    T += STEP;
  }
  function line(a, b, cls) { path(dPoly([a, b]), cls); }
  function poly(arr, cls, close) { path(dPoly(arr, close), cls); }
  function raw(s) { out.push(s); }
  function text(x, y, s, cls, extra) {
    out.push('<text class="fade ' + cls + '" x="' + f(x) + '" y="' + f(y) + '" data-t="' + f(T * 100) / 100 + '"' + (extra || '') + '>' + s + '</text>');
  }
  // text lying on a vertical plane, running along world x (a) or world y (b)
  function isoText(w, s, axis, cls, anchor) {
    var p = P(w[0], w[1], w[2]);
    var m = axis === 'x' ? '0.866,0.5,0,1' : '0.866,-0.5,0,1';
    out.push('<text class="fade ' + cls + '" transform="matrix(' + m + ',' + f(p[0]) + ',' + f(p[1]) + ')" text-anchor="' + (anchor || 'middle') + '" data-t="' + f(T * 100) / 100 + '">' + s + '</text>');
  }

  /* box with visible edges solid and the three hidden edges dashed */
  function box(x0, x1, y0, y1, z0, z1, cls, noHidden) {
    var c = function (i, j, k) { return [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0]; };
    // silhouette + interior visible edges
    poly([c(1, 0, 0), c(1, 1, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1), c(1, 0, 1)], cls, true);
    poly([c(1, 0, 0), c(1, 0, 1)], cls);
    poly([c(0, 1, 1), c(1, 1, 1), c(1, 0, 1)], cls);
    poly([c(1, 1, 1), c(1, 1, 0)], cls);
    if (!noHidden) {
      poly([c(0, 0, 1), c(0, 0, 0), c(1, 0, 0)], 'h');
      poly([c(0, 0, 0), c(0, 1, 0)], 'h');
    }
  }
  /* solid face fill (to mask what's behind) */
  function faces(x0, x1, y0, y1, z0, z1) {
    var c = function (i, j, k) { return [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0]; };
    raw('<path class="fill-sheet" d="' + dPoly([c(1, 0, 0), c(1, 1, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1), c(1, 0, 1)], true) + '"/>');
  }
  /* circle in a plane: 'z' (horizontal), 'y' (plane y=const), 'x' */
  function circ(c, r, plane, a0, a1, n) {
    a0 = a0 || 0; a1 = a1 == null ? Math.PI * 2 : a1; n = n || 40;
    var arr = [];
    for (var i = 0; i <= n; i++) {
      var a = a0 + (a1 - a0) * i / n, u = Math.cos(a) * r, v = Math.sin(a) * r;
      if (plane === 'z') arr.push([c[0] + u, c[1] + v, c[2]]);
      else if (plane === 'y') arr.push([c[0] + u, c[1], c[2] + v]);
      else arr.push([c[0], c[1] + u, c[2] + v]);
    }
    return arr;
  }
  function circle(c, r, plane, cls, a0, a1) { poly(circ(c, r, plane, a0, a1), cls, a1 == null); }
  /* vertical cylinder */
  function cylZ(cx, cy, r, z0, z1, cls) {
    circle([cx, cy, z1], r, 'z', cls);
    circle([cx, cy, z0], r, 'z', cls, -Math.PI / 4, Math.PI * 3 / 4);
    var a = [cx + r * 0.7071, cy - r * 0.7071], b = [cx - r * 0.7071, cy + r * 0.7071];
    line([a[0], a[1], z0], [a[0], a[1], z1], cls);
    line([b[0], b[1], z0], [b[0], b[1], z1], cls);
  }
  /* pipe: double line made by a wide light stroke + narrow sheet-coloured core */
  function pipe(arr) {
    var d = dPoly(arr);
    out.push('<path class="pipe-o" d="' + d + '" pathLength="1" data-t="' + T + '"/>');
    out.push('<path class="pipe-i" d="' + d + '" pathLength="1" data-t="' + T + '"/>');
    T += STEP * 2;
  }
  var flows = [];
  function flow(arr, kind) { flows.push([dPoly(arr), kind]); }
  /* linear dimension between world points a,b, offset by world vector o */
  function dim(a, b, o, label, axis) {
    var a2 = [a[0] + o[0], a[1] + o[1], a[2] + o[2]], b2 = [b[0] + o[0], b[1] + o[1], b[2] + o[2]];
    var e = 1.12;
    line([a[0] + o[0] * .12, a[1] + o[1] * .12, a[2] + o[2] * .12], [a[0] + o[0] * e, a[1] + o[1] * e, a[2] + o[2] * e], 'dm');
    line([b[0] + o[0] * .12, b[1] + o[1] * .12, b[2] + o[2] * .12], [b[0] + o[0] * e, b[1] + o[1] * e, b[2] + o[2] * e], 'dm');
    line(a2, b2, 'dm');
    [a2, b2].forEach(function (w) {
      var p = P(w[0], w[1], w[2]);
      out.push('<path class="ln dm" style="stroke-width:1.3" d="M' + f(p[0] - 4) + ',' + f(p[1] + 4) + 'L' + f(p[0] + 4) + ',' + f(p[1] - 4) + '" pathLength="1" data-t="' + T + '"/>');
    });
    var m = [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2, (a2[2] + b2[2]) / 2];
    if (axis === 'z') {
      var p = P(m[0], m[1], m[2]);
      text(p[0] - 6, p[1], label, 'dtx', ' transform="rotate(-90 ' + f(p[0] - 6) + ' ' + f(p[1]) + ')" text-anchor="middle"');
    } else {
      var lift = axis === 'x' ? [0, 0, 10] : [0, 0, 10];
      isoText([m[0] + lift[0], m[1] + lift[1], m[2] + lift[2]], label, axis, 'dtx');
    }
  }
  /* label with a leader from a world point */
  function leader(w, dx, dy, label, sub) {
    var p = P(w[0], w[1], w[2]);
    var q = [p[0] + dx, p[1] + dy];
    var tx = q[0] + (dx >= 0 ? 4 : -4);
    out.push('<circle class="fade" cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="2" fill="#eaf3ff" data-t="' + T + '"/>');
    path('M' + f(p[0]) + ',' + f(p[1]) + 'L' + f(q[0]) + ',' + f(q[1]) + 'L' + f(q[0] + (dx >= 0 ? 40 : -40)) + ',' + f(q[1]), 'dm');
    text(q[0] + (dx >= 0 ? 2 : -2), q[1] - 5, label, 'ltx', dx >= 0 ? '' : ' text-anchor="end"');
    if (sub) text(q[0] + (dx >= 0 ? 2 : -2), q[1] + 11, sub, 'stx', dx >= 0 ? '' : ' text-anchor="end"');
  }
  function partOpen(id) { out.push('<g class="part" data-part="' + id + '">'); }
  function partClose() { out.push('</g>'); }

  /* ═════════════ SHEET (border, zones) ═════════════ */
  var sheetOut = [];
  out = sheetOut;
  at(0, 0.02);
  raw('<rect class="sheet-bg" x="10" y="10" width="1580" height="980"/>');
  path('M10,10H1590V990H10Z', 'bd2');
  path('M34,34H1566V966H34Z', 'bd');
  at(0.2, 0.01);
  for (var i = 1; i < 8; i++) {
    var x = 34 + i * 1532 / 8;
    path('M' + f(x) + ',10V34M' + f(x) + ',966V990', 'bd2');
  }
  for (var j = 1; j < 5; j++) {
    var y = 34 + j * 932 / 5;
    path('M10,' + f(y) + 'H34M1566,' + f(y) + 'H1590', 'bd2');
  }
  for (i = 0; i < 8; i++) {
    var xc = 34 + (i + .5) * 1532 / 8;
    text(xc, 22, String(8 - i), 'ztx'); text(xc, 978, String(8 - i), 'ztx');
  }
  for (j = 0; j < 5; j++) {
    var yc = 34 + (j + .5) * 932 / 5;
    text(22, yc, 'EDCBA'[j], 'ztx'); text(1578, yc, 'EDCBA'[j], 'ztx');
  }
  document.getElementById('sheet').innerHTML = sheetOut.join('');

  /* ═════════════ ROOM ═════════════ */
  var roomOut = [];
  out = roomOut;

  // view title + north arrow (top-left)
  at(0.3, 0.02);
  text(70, 84, 'M-001', 'ttl2');
  text(70, 116, 'Mechanical room', 'ttl');
  text(70, 136, 'ISOMETRIC · SCALE N.T.S.', 'ttl2');
  var nx = 98, ny = 196;
  out.push('<g class="part" data-part="north">');
  out.push('<circle class="hit" cx="' + nx + '" cy="' + ny + '" r="34"/>');
  path('M' + nx + ',' + (ny - 30) + 'L' + (nx + 11) + ',' + (ny + 14) + 'L' + nx + ',' + (ny + 6) + 'L' + (nx - 11) + ',' + (ny + 14) + 'Z', '');
  raw('<path class="fade" d="M' + nx + ',' + (ny - 30) + 'L' + (nx + 11) + ',' + (ny + 14) + 'L' + nx + ',' + (ny + 6) + 'Z" fill="#eaf3ff" data-t="0.5"/>');
  path('M' + (nx - 26) + ',' + ny + 'A26,26 0 1 0 ' + (nx + 26) + ',' + ny + 'A26,26 0 1 0 ' + (nx - 26) + ',' + ny, 't');
  text(nx, ny - 38, 'N', 'ltx', ' text-anchor="middle"');
  text(nx + 36, ny + 4, '53.5° N', 'stx');
  text(nx + 36, ny + 17, 'EDMONTON, AB', 'stx');
  out.push('</g>');

  // floor grid (faint)
  at(0.25, 0.006);
  for (var g = 100; g < 1000; g += 100) line([g, 0, 0], [g, 800, 0], 'fg');
  for (g = 100; g < 800; g += 100) line([0, g, 0], [1000, g, 0], 'fg');

  // walls: cut tops with hatch, wall thickness 25
  at(0.35, 0.03);
  var W = 25, H = 500;
  raw('<path class="fill-hatch fade" data-t="1.2" d="' + dPoly([[0, 0, H], [1000, 0, H], [1000, -W, H], [-W, -W, H], [-W, 800, H], [0, 800, H]], true) + '"/>');
  poly([[0, 800, 0], [0, 0, 0], [1000, 0, 0]], 'k');
  poly([[0, 0, 0], [0, 0, H]], '');
  poly([[0, 800, 0], [0, 800, H], [0, 0, H], [1000, 0, H], [1000, 0, 0]], 'k');
  poly([[1000, 0, H], [1000, -W, H], [-W, -W, H], [-W, 800, H], [0, 800, H]], '');
  poly([[1000, -W, H], [1000, -W, 0], [1000, 0, 0]], 't');
  poly([[-W, 800, H], [-W, 800, 0], [0, 800, 0]], 't');
  // slab
  raw('<path class="fill-hatch2 fade" data-t="1.3" d="' + dPoly([[1000, -W, 0], [1000, 800, 0], [-W, 800, 0], [-W, 800, -40], [1000, 800, -40], [1000, -W, -40]], true) + '"/>');
  poly([[1000, -W, 0], [1000, 800, 0], [-W, 800, 0]], 'k');
  poly([[1000, -W, 0], [1000, -W, -40], [1000, 800, -40], [-W, 800, -40], [-W, 800, 0]], '');
  line([1000, 800, 0], [1000, 800, -40], '');
  // floor drain + door opening on wall x=0
  at(0.9, 0.01);
  circle([620, 300, 0], 16, 'z', 't'); circle([620, 300, 0], 9, 'z', 't');
  poly([[0, 640, 0], [0, 640, 230], [0, 740, 230], [0, 740, 0]], '');
  poly([[0, 650, 0], [0, 650, 220], [0, 730, 220], [0, 730, 0]], 't');

  /* ---- control panel CP-1 on wall x=0 ---- */
  at(1.1, 0.014);
  partOpen('cp');
  raw('<path class="hit" d="' + dPoly([[24, 140, 60], [24, 320, 60], [24, 320, 300], [24, 140, 300]], true) + '"/>');
  faces(0, 24, 140, 320, 60, 300);
  box(0, 24, 140, 320, 60, 300, 'k', true);
  poly([[24, 152, 72], [24, 308, 72], [24, 308, 288], [24, 152, 288]], 't', true);
  poly([[24, 170, 200], [24, 240, 200], [24, 240, 260], [24, 170, 260]], '', true);   // HMI screen
  for (var r = 0; r < 4; r++) line([24, 176, 210 + r * 12], [24, 222 - r * 8, 210 + r * 12], 't');
  line([24, 290, 150], [24, 290, 200], 'k');                                          // handle
  for (var dd = 0; dd < 5; dd++) line([24, 172, 100 + dd * 14], [24, 250, 100 + dd * 14], 'h'); // terminal rails
  var led = function (yv, zv, cl) { var p = P(24, yv, zv); out.push('<circle class="led ' + cl + '" cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="2.4"/>'); };
  led(262, 250, 'l1'); led(276, 250, 'l2'); led(290, 250, 'l3');
  leader([12, 240, 300], -20, -86, 'CP-1', 'BMS CONTROLS');
  partClose();

  /* ---- AHU-1 ---- */
  at(1.0, 0.012);
  partOpen('ahu');
  raw('<path class="hit" d="' + dPoly([[540, 380, 30], [540, 600, 30], [120, 600, 30], [120, 600, 250], [120, 380, 250], [540, 380, 250]], true) + '"/>');
  box(100, 560, 360, 620, 0, 30, 't');                                                 // housekeeping pad
  faces(120, 540, 380, 600, 30, 250);
  box(120, 540, 380, 600, 30, 250, 'k');
  [200, 300, 460].forEach(function (xs) {                                              // section joints
    poly([[xs, 600, 30], [xs, 600, 250], [xs, 380, 250]], '');
  });
  // filter section: pleats
  var pl = [];
  for (var q = 0; q <= 8; q++) pl.push([128 + q * 8.5, 600, q % 2 ? 60 : 220]);
  poly(pl, 't');
  // coil: fins
  for (q = 0; q < 14; q++) line([210 + q * 6.5, 600, 50], [210 + q * 6.5, 600, 230], 't');
  poly([[206, 600, 46], [294, 600, 46], [294, 600, 234], [206, 600, 234]], '', true);
  // fan section: housing ring + spinning blades
  circle([380, 600, 140], 72, 'y', '');
  circle([380, 600, 140], 60, 'y', 't');
  circle([380, 600, 140], 14, 'y', '');
  out.push('<path id="fan" class="ln" d="" style="stroke-width:1"/>');
  // discharge section: access door + nameplate
  poly([[470, 600, 50], [530, 600, 50], [530, 600, 230], [470, 600, 230]], 't', true);
  line([522, 600, 120], [522, 600, 160], 'k');
  // side (x=540) face louvres
  for (q = 0; q < 9; q++) line([540, 400, 60 + q * 19], [540, 580, 60 + q * 19], 't');
  leader([250, 600, 30], -70, 70, 'AHU-1', 'AIR-HANDLING UNIT');
  partClose();

  /* ---- ducts ---- */
  at(1.6, 0.014);
  partOpen('duct');
  raw('<path class="hit" d="' + dPoly([[540, 0, 370], [540, 530, 370], [540, 530, 450], [460, 530, 450], [460, 0, 450]], true) + '"/>');
  // supply riser + run along -y into wall y=0
  faces(460, 540, 0, 430, 370, 450);
  box(460, 540, 0, 430, 370, 450, '', true);
  faces(460, 540, 430, 530, 250, 450);
  box(460, 540, 430, 530, 250, 450, '', false);
  // branch along +x with diffusers
  faces(540, 960, 445, 515, 385, 445);
  box(540, 960, 445, 515, 385, 445, '', true);
  [690, 880].forEach(function (xd) {
    faces(xd - 30, xd + 30, 450, 510, 362, 385);
    box(xd - 30, xd + 30, 450, 510, 362, 385, 't', true);
    for (var s = 0; s < 4; s++) line([xd - 26 + s * 2, 510 - s * 6, 362], [xd + 26 - s * 2, 510 - s * 6, 362], 't');
  });
  // flexible connector at AHU
  for (q = 0; q < 4; q++) line([460, 530, 256 + q * 5], [540, 530, 256 + q * 5], 't');
  // MD-1: motorised damper on the run at y=200
  poly([[540, 192, 370], [540, 192, 450], [460, 192, 450]], '');
  poly([[540, 208, 370], [540, 208, 450], [460, 208, 450]], '');
  line([540, 196, 378], [540, 204, 442], 'k');
  box(490, 530, 188, 214, 450, 470, 't', true);                                       // actuator
  leader([540, 200, 410], 70, -40, 'MD-1', 'MOTORISED DAMPER');
  // return duct
  faces(130, 205, 440, 540, 250, 360);
  box(130, 205, 440, 540, 250, 360, '', false);
  faces(0, 130, 450, 530, 290, 360);
  box(0, 130, 450, 530, 290, 360, '', true);
  partClose();
  flow([[500, 480, 250], [500, 480, 410], [500, 10, 410]], 'fa');
  flow([[500, 480, 415], [950, 480, 415]], 'fa');
  flow([[0, 490, 325], [167, 490, 325], [167, 490, 255]], 'fa');
  at(2.1, 0.01);
  isoText([520, 330, 452], 'SA →', 'y', 'stx');
  isoText([760, 480, 447], 'SA →', 'x', 'stx');

  /* ---- hydronic piping ---- */
  at(1.7, 0.02);
  partOpen('pipes');
  var S = [[960, 280, 70], [960, 280, 300], [960, 60, 300], [0, 60, 300]];
  var R = [[0, 100, 300], [800, 100, 300], [800, 100, 70], [800, 280, 70], [850, 280, 70]];
  var SB = [[230, 60, 300], [230, 470, 300], [230, 470, 250]];
  var RB = [[270, 470, 250], [270, 470, 330], [270, 100, 330], [270, 100, 300]];
  raw('<path class="hit" style="stroke:transparent;stroke-width:16;fill:none" d="' + dPoly(S) + dPoly(R) + dPoly(SB) + dPoly(RB) + '"/>');
  pipe(R); pipe(S); pipe(SB); pipe(RB);
  at(2.2, 0.01);
  isoText([120, 60, 316], 'HWS 100Ø', 'x', 'stx', 'start');
  isoText([120, 100, 316], 'HWR 100Ø', 'x', 'stx', 'start');
  partClose();
  flow(S, 'fw'); flow(R, 'fw'); flow(SB, 'fw'); flow(RB, 'fw');

  // control valve on supply branch
  at(2.0, 0.012);
  partOpen('cv');
  var cvp = P(230, 300, 300);
  raw('<circle class="hit" cx="' + f(cvp[0]) + '" cy="' + f(cvp[1]) + '" r="22"/>');
  (function () {
    var a = P(230, 284, 300), b = P(230, 316, 300);
    // bow-tie across the pipe, perpendicular in screen
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx2 = -dy / L * 9, ny2 = dx / L * 9;
    raw('<path class="ln fill-sheet" style="fill:#0c2d55" d="M' + f(a[0] + nx2) + ',' + f(a[1] + ny2) + 'L' + f(b[0] - nx2) + ',' + f(b[1] - ny2) + 'L' + f(b[0] + nx2) + ',' + f(b[1] + ny2) + 'L' + f(a[0] - nx2) + ',' + f(a[1] - ny2) + 'Z" pathLength="1" data-t="' + T + '"/>');
    T += STEP;
  })();
  line([230, 300, 300], [230, 300, 330], '');
  box(218, 242, 288, 312, 330, 352, '', true);
  leader([230, 300, 352], -60, -36, 'CV-1', 'CONTROL VALVE');
  partClose();

  // pump P-1 (inline) on pad
  at(1.4, 0.014);
  partOpen('pump');
  raw('<path class="hit" d="' + dPoly([[930, 230, 0], [930, 330, 0], [830, 330, 0], [830, 330, 190], [830, 230, 190], [930, 230, 190]], true) + '"/>');
  box(830, 930, 230, 330, 0, 20, 't');
  cylZ(880, 280, 34, 20, 100, 'k');
  cylZ(880, 280, 24, 100, 170, '');
  for (q = 0; q < 5; q++) circle([880, 280, 112 + q * 11], 24, 'z', 't', -Math.PI / 4, Math.PI * 3 / 4);
  circle([880, 280, 175], 10, 'z', '');
  pipe([[910, 280, 70], [960, 280, 70]]);
  leader([905, 290, 140], 64, -30, 'P-1', 'INLINE PUMP');
  partClose();
  flow([[850, 280, 70], [910, 280, 70]], 'fw');

  /* ---- Detail A target: probe holder clamped on HWS main ---- */
  at(2.3, 0.01);
  partOpen('probe');
  var px = 640;
  var pr = P(px, 60, 300);
  raw('<circle class="hit" cx="' + f(pr[0]) + '" cy="' + f(pr[1]) + '" r="26"/>');
  [px - 12, px + 12].forEach(function (xx) {
    var arch = [[xx, 38, 282], [xx, 38, 318]].concat(circ([xx, 60, 318], 22, 'x', Math.PI, 0, 12)).concat([[xx, 82, 318], [xx, 82, 282]]);
    poly(arch, 'k');
  });
  line([px - 12, 38, 282], [px + 12, 38, 282], ''); line([px - 12, 82, 282], [px + 12, 82, 282], '');
  line([px - 12, 60, 340], [px + 12, 60, 340], '');
  [[38], [82]].forEach(function (yy) { circle([px - 16, yy[0], 288], 6, 'x', ''); circle([px + 16, yy[0], 288], 6, 'x', ''); });
  box(px - 7, px + 7, 52, 68, 288, 300, '', true);                                    // transducer
  for (q = 0; q < 4; q++) line([px - 12, 40, 292 + q * 6], [px - 12, 44, 292 + q * 6], 't'); // spring
  partClose();

  /* ---- Detail C target: printed lamp shade hanging from the slab ---- */
  at(2.4, 0.012);
  partOpen('lamp');
  var LX = 770, LY = 660;
  var lp = P(LX, LY, 250);
  raw('<path class="lampglow" d="M' + f(lp[0] - 40) + ',' + f(lp[1] + 18) + 'L' + f(lp[0] - 150) + ',' + f(lp[1] + 270) + 'L' + f(lp[0] + 150) + ',' + f(lp[1] + 270) + 'L' + f(lp[0] + 40) + ',' + f(lp[1] + 18) + 'Z"/>');
  raw('<circle class="hit" cx="' + f(lp[0]) + '" cy="' + f(lp[1]) + '" r="44"/>');
  line([LX, LY, 500], [LX, LY, 340], 't');
  circle([LX, LY, 500], 10, 'z', 't');
  // shade: bulged profile from z 340 (r 28) to z 230 (r 44)
  var prof = [[340, 30], [325, 40], [300, 47], [270, 48], [245, 45], [230, 40]];
  circle([LX, LY, 340], 30, 'z', '');
  circle([LX, LY, 230], 40, 'z', 'k');
  var sideL = prof.map(function (p) { return [LX - p[1] * 0.7071, LY + p[1] * 0.7071, p[0]]; });
  var sideR = prof.map(function (p) { return [LX + p[1] * 0.7071, LY - p[1] * 0.7071, p[0]]; });
  poly(sideL, 'k'); poly(sideR, 'k');
  for (q = 1; q < 6; q++) {                                                            // ripples
    var ang = -Math.PI / 4 + q * Math.PI / 6;
    poly(prof.map(function (p, ix) { var w = p[1] + Math.sin(ix * 1.7 + q) * 2.5; return [LX + Math.cos(ang) * w, LY + Math.sin(ang) * w, p[0]]; }), 't');
  }
  partClose();

  /* ---- control wiring (BMS) ---- */
  at(2.5, 0.02);
  var W1 = [[12, 240, 300], [12, 240, 480], [510, 240, 480], [510, 200, 480], [510, 200, 470]];
  var W2 = [[230, 240, 480], [230, 300, 480], [230, 300, 352]];
  var W3 = [[12, 260, 480], [12, 600, 480], [880, 600, 480], [880, 280, 480], [880, 280, 175]];
  poly(W1, 'wire'); poly(W2, 'wire'); poly(W3, 'wire');
  flow(W1, 'fs'); flow(W2, 'fs'); flow(W3, 'fs');

  /* ---- dimensions ---- */
  at(2.6, 0.02);
  dim([0, 800, 0], [1000, 800, 0], [0, 110, 0], '10 000', 'x');
  dim([1000, 0, 0], [1000, 800, 0], [110, 0, 0], '8 000', 'y');
  dim([-W, 800, 0], [-W, 800, 500], [-70, 0, 0], '5 000', 'z');
  dim([100, 620, 0], [560, 620, 0], [0, 50, 0], '4 600', 'x');

  /* ---- detail bubbles (navigation inside the drawing) ---- */
  at(2.8, 0.03);
  function bubble(letter, ref, w, bx, by, title, href) {
    var p = P(w[0], w[1], w[2]);
    raw('<a class="dbub" href="' + href + '" data-go="' + ('ABC'.indexOf(letter) + 1) + '" aria-label="Detail ' + letter + ': ' + title + ' — zoom in">');
    path('M' + f(p[0]) + ',' + f(p[1]) + 'L' + bx + ',' + by, 'dm');
    raw('<circle class="fade" cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="3.2" fill="#ffb340" data-t="' + T + '"/>');
    raw('<circle class="ring" cx="' + bx + '" cy="' + by + '" r="30"/>');
    raw('<g class="fade" data-t="' + T + '"><circle class="c" cx="' + bx + '" cy="' + by + '" r="30"/>' +
      '<line x1="' + (bx - 28) + '" y1="' + (by + 3) + '" x2="' + (bx + 28) + '" y2="' + (by + 3) + '" stroke="#eaf3ff" stroke-width="1"/>' +
      '<text class="bl" x="' + bx + '" y="' + (by - 4) + '">' + letter + '</text>' +
      '<text class="bs" x="' + bx + '" y="' + (by + 17) + '">' + ref + '</text>' +
      '<text class="bt" x="' + (bx + 40) + '" y="' + (by - 3) + '">DETAIL ' + letter + '</text>' +
      '<text class="bt2" x="' + (bx + 40) + '" y="' + (by + 12) + '">' + title.toUpperCase() + '</text></g>');
    raw('</a>');
  }
  var pA = P(640, 60, 330), pB = P(330, 600, 250), pC = P(LX - 30, LY + 30, 240);
  bubble('A', 'M-501', [640, 60, 340], f(pA[0] + 70), f(pA[1] - 150), 'Engineering', '#detail-a');
  bubble('B', 'M-502', [330, 600, 180], 140, 770, 'Experience', '#detail-b');
  bubble('C', 'M-503', [LX - 30, LY + 30, 236], f(pC[0] + 96), f(pC[1] + 168), 'Design & Making', '#detail-c');

  // flows go last (on top)
  flows.forEach(function (fl) {
    roomOut.push('<path class="flow ' + fl[1] + ' g" d="' + fl[0] + '"/>');
    roomOut.push('<path class="flow ' + fl[1] + '" d="' + fl[0] + '"/>');
  });
  var room = document.getElementById('room');
  room.innerHTML = roomOut.join('');
  var cloneHTML = roomOut.join('').replace(/ id="fan"/, ' class="fanc"').replace(/<a class="dbub"[^>]*>/g, '<g class="dbub">').replace(/<\/a>/g, '</g>');
  document.querySelectorAll('.panel .zoom').forEach(function (z) { z.innerHTML = '<g>' + cloneHTML + '</g>'; });

  /* ═════════════ draw-in ═════════════ */
  var svg = document.getElementById('dwg');
  var drawn = svg.querySelectorAll('[pathLength]');
  var fades = svg.querySelectorAll('.fade');
  var SPEED = 0.62; // compress the timeline
  if (!RM && svg.animate) {
    drawn.forEach(function (el) {
      var t = parseFloat(el.getAttribute('data-t')) * SPEED;
      el.style.strokeDasharray = '1 1';
      el.style.strokeDashoffset = '1';
      var dur = el.classList.contains('bd') ? 900 : 700;
      var fin = getComputedStyle(el).stroke;
      var hotInk = el.classList.contains('ln') && !el.classList.contains('bd') && !el.classList.contains('bd2');
      var a = el.animate(hotInk ? [{ strokeDashoffset: 1, stroke: '#ffc560' }, { strokeDashoffset: 0, stroke: '#ffc560', offset: .7 }, { strokeDashoffset: 0, stroke: fin }]
        : [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
        { duration: dur, delay: t * 1000, easing: 'cubic-bezier(.55,.05,.35,1)', fill: 'forwards' });
      a.onfinish = function () { el.style.strokeDasharray = ''; el.style.strokeDashoffset = ''; a.cancel(); };
    });
    fades.forEach(function (el) {
      var t = parseFloat(el.getAttribute('data-t') || 0) * SPEED;
      el.style.opacity = 0;
      var a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: t * 1000 + 250, fill: 'forwards' });
      a.onfinish = function () { el.style.opacity = ''; a.cancel(); };
    });
    // the name arrives first
    var tb = document.getElementById('tb');
    tb.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 300, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    document.querySelectorAll('.tb h1 span').forEach(function (s, k) {
      s.animate([{ opacity: 0, letterSpacing: '.12em', filter: 'blur(6px)' }, { opacity: 1, letterSpacing: '-.01em', filter: 'blur(0)' }],
        { duration: 1300, delay: 450 + k * 220, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
    ['.notes', '.index'].forEach(function (sel, k) {
      var el = document.querySelector(sel);
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 800, delay: 1300 + k * 300, fill: 'backwards' });
    });
    setTimeout(function () { doc.classList.add('flowing'); }, 2100);
  } else {
    doc.classList.add('flowing');
  }

  /* fan blades */
  var fan = document.getElementById('fan'), fanA = 0, fanC = document.querySelectorAll('.fanc');
  function drawFan() {
    var d = '';
    for (var b = 0; b < 7; b++) {
      var a = fanA + b * Math.PI * 2 / 7;
      var p1 = [380 + Math.cos(a) * 15, 600, 140 + Math.sin(a) * 15];
      var p2 = [380 + Math.cos(a + .45) * 56, 600, 140 + Math.sin(a + .45) * 56];
      d += dPoly([p1, p2]);
    }
    fan.setAttribute('d', d);
    for (var c = 0; c < fanC.length; c++) fanC[c].setAttribute('d', d);
  }
  drawFan();

  /* ═════════════ camera (desktop) ═════════════ */
  var paper = document.getElementById('paper');
  var panels = [null].concat([].slice.call(document.querySelectorAll('.panel')));
  var navLinks = document.querySelectorAll('.nav a[data-go]');
  var dots = document.querySelectorAll('#dots i');
  var nextBtn = document.getElementById('next'), nextT = document.getElementById('next-t');
  var viewEl = document.getElementById('view');
  var stamp = document.getElementById('stamp');
  var names = ['OVERVIEW', 'DETAIL A · ENGINEERING', 'DETAIL B · EXPERIENCE', 'DETAIL C · DESIGN & MAKING', 'TITLE BLOCK · CONTACT'];
  var nextLabels = ['Zoom to Detail A — Engineering', 'Next: Detail B — Experience', 'Next: Detail C — Design & Making', 'Next: Title block — Contact', 'Back to the full sheet'];
  var Wv = 0, Hv = 0, cam = null, phone = false;

  function anchors() {
    var a = P(640, 60, 305), b = P(330, 520, 150), c = P(LX, LY, 300);
    return [a, b, c];
  }
  function keyRects() {
    var A = Wv / Hv;
    var top = 64, bot = 46, side = 24;
    // overview: fit sheet into the free area
    var s0 = Math.min((Wv - side * 2) / 1600, (Hv - top - bot) / 1000);
    var w0 = Wv / s0, h0 = Hv / s0;
    var ov = { x: 800 - w0 / 2, y: 500 - (top + (Hv - top - bot) / 2) / s0, w: w0 };
    var an = anchors();
    function at2(p, w, fx, fy) { var h = w / A; return { x: p[0] - w * fx, y: p[1] - h * fy, w: w }; }
    var panelFrac = Math.min(620, Wv * 0.44) / Wv;
    var fx = Math.max(0.2, (1 - panelFrac - 0.04) / 2);
    var zA = Math.max(380, 420 * (A / 1.6)), zB = Math.max(620, 700 * (A / 1.6)), zC = Math.max(420, 470 * (A / 1.6));
    return [ov,
      at2(an[0], zA, fx, 0.53),
      at2(an[1], zB, fx, 0.52),
      at2(an[2], zC, fx, 0.5),
      at2([1288, 725], Math.max(1160, 1180 * (A / 1.6)), 0.66, 0.5)];
  }
  var rects = [];
  function setCam(r) {
    cam = r;
    var h = r.w * Hv / Wv;
    svg.setAttribute('viewBox', f(r.x) + ' ' + f(r.y) + ' ' + f(r.w) + ' ' + f(h));
    var s = Wv / r.w;
    paper.style.transform = 'translate(' + (-r.x * s).toFixed(2) + 'px,' + (-r.y * s).toFixed(2) + 'px) scale(' + s.toFixed(5) + ')';
  }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var lastStop = -1;
  function onScroll() {
    if (phone) return;
    var p = clamp(window.scrollY / Hv, 0, 4);
    var i = Math.min(3, Math.floor(p)), t = p - i;
    var e = RM ? (t < .5 ? 0 : 1) : ease(clamp((t - 0.1) / 0.8, 0, 1));
    var a = rects[i], b = rects[i + 1];
    var w = Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * e);
    // interpolate the focal centre, not the corner, so zoom feels anchored
    var ha = a.w * Hv / Wv, hb = b.w * Hv / Wv;
    var cx = (a.x + a.w / 2) + ((b.x + b.w / 2) - (a.x + a.w / 2)) * e;
    var cy = (a.y + ha / 2) + ((b.y + hb / 2) - (a.y + ha / 2)) * e;
    setCam({ x: cx - w / 2, y: cy - (w * Hv / Wv) / 2, w: w });
    for (var k = 1; k <= 4; k++) {
      var o = RM ? (Math.round(p) === k ? 1 : 0) : clamp(1 - Math.abs(p - k) / 0.32, 0, 1);
      var el = panels[k];
      el.style.opacity = o;
      el.style.visibility = o < 0.03 ? 'hidden' : 'visible';
      el.style.transform = 'translateY(-50%) translateX(' + ((1 - o) * (k === 4 ? -40 : 40)).toFixed(1) + 'px)';
    }
    var stop = Math.round(p);
    if (stop !== lastStop) {
      lastStop = stop;
      navLinks.forEach(function (l) { l.classList.toggle('on', +l.getAttribute('data-go') === stop); });
      dots.forEach(function (d, k) { d.classList.toggle('on', k === stop); });
      viewEl.textContent = 'VIEW ' + (stop + 1) + '/5 · ' + names[stop];
      nextT.textContent = nextLabels[stop];
      nextBtn.querySelector('.arr').textContent = stop === 4 ? '↑' : '↓';
      stamp.classList.toggle('on', stop === 4);
      nextBtn.classList.toggle('right', stop === 4);
    }
    nextBtn.classList.toggle('gone', Math.abs(p - Math.round(p)) > 0.18);
  }
  function goStop(k) {
    if (phone) {
      if (k === 0) window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' });
      else panels[k].scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
      return;
    }
    window.scrollTo({ top: k * Hv, behavior: RM ? 'auto' : 'smooth' });
  }
  function layout() {
    phone = mqPhone.matches;
    Wv = window.innerWidth; Hv = window.innerHeight;
    if (phone) {
      svg.setAttribute('viewBox', '40 52 1000 905');
      paper.style.transform = '';
      panels.forEach(function (el) { if (el) { el.style.opacity = ''; el.style.visibility = ''; el.style.transform = ''; } });
      // per-sheet zoom windows into the same drawing
      var an = anchors(), zs = [300, 560, 300];
      document.querySelectorAll('.panel .zoom').forEach(function (z, k) {
        var w = zs[k], h = w * 9 / 16;
        z.setAttribute('viewBox', f(an[k][0] - w / 2) + ' ' + f(an[k][1] - h / 2) + ' ' + w + ' ' + f(h));
      });
      return;
    }
    rects = keyRects();
    lastStop = -1;
    onScroll();
  }

  /* links that zoom */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-go]');
    if (!a) return;
    var k = +a.getAttribute('data-go');
    // header nav goes to the real page on phone; elsewhere it zooms first
    if (a.closest('.nav') && (phone || lastStop === k)) return;
    e.preventDefault();
    goStop(k);
  });
  nextBtn.addEventListener('click', function () { goStop(lastStop >= 4 ? 0 : lastStop + 1); });
  document.addEventListener('keydown', function (e) {
    if (phone || e.target.closest('input,textarea')) return;
    if (e.key === 'Home') { e.preventDefault(); goStop(0); }
  });
  // focus inside a hidden panel (keyboard users) brings its stop into view
  document.addEventListener('focusin', function (e) {
    if (phone) return;
    var pnl = e.target.closest && e.target.closest('.panel');
    if (pnl) { var k = +pnl.getAttribute('data-stop'); if (k !== lastStop) window.scrollTo({ top: k * Hv }); }
    else if (e.target.closest && e.target.closest('.paper') && lastStop !== 0 && lastStop !== 4) window.scrollTo({ top: 0 });
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', layout);
  if (mqPhone.addEventListener) mqPhone.addEventListener('change', layout);
  layout();
  // deep links: #detail-a etc.
  var hashStops = { '#detail-a': 1, '#detail-b': 2, '#detail-c': 3, '#contact': 4 };
  if (hashStops[location.hash] && !phone) setTimeout(function () { window.scrollTo({ top: hashStops[location.hash] * Hv }); }, 60);

  /* ═════════════ crosshair, coordinates, callouts ═════════════ */
  var xh = document.getElementById('xh'), xhH = xh.querySelector('.xh-h'), xhV = xh.querySelector('.xh-v'), xhB = xh.querySelector('.xh-box'), xht = document.getElementById('xht');
  var xyEl = document.getElementById('xy'), zoneEl = document.getElementById('zone');
  var co = document.getElementById('callout'), coT = document.getElementById('co-t'), coN = document.getElementById('co-n');
  var INFO = {
    ahu: ['AHU-1 · Air-handling unit', 'Filter, coil, fan. The air side of the work: load and static-pressure calculations and Revit models. Detail B — Experience.'],
    duct: ['Supply & return ductwork', 'Every motorised damper is a point on a BMS I/O list — lists he prepares, under senior engineering review.'],
    pipes: ['HWS / HWR · Heating-water mains', 'The water side: hydronic piping, pumps and control valves.'],
    cv: ['CV-1 · Control valve', 'Modulated by the building controls to hold coil temperature.'],
    pump: ['P-1 · Inline pump', 'Equipment like this arrives as a submittal; he does the first-pass review.'],
    cp: ['CP-1 · BMS controls panel', 'Building-management controls: I/O lists that map every sensor, actuator and alarm.'],
    probe: ['Detail A · ARC 40M probe holder', 'His own design: a spring-loaded magnetic holder for ultrasonic pipe scanning. Click to zoom.'],
    lamp: ['Detail C · Printed lamp shade', 'Designed in CAD, printed, hung. Click to zoom.'],
    north: ['Edmonton, Alberta · 53.5° N', 'Working on projects from Yellowknife and Fort Smith to Washington State.']
  };
  var CLICK = { ahu: 2, probe: 1, lamp: 3 };
  var mx = -100, my = -100, hot = null, raf = 0;
  function sheetXY(cx, cy) {
    if (!cam) return null;
    var s = Wv / cam.w;
    return [cam.x + cx / s, cam.y + cy / s];
  }
  function paint() {
    raf = 0;
    xhH.style.transform = 'translateY(' + my + 'px)';
    xhV.style.transform = 'translateX(' + mx + 'px)';
    xhB.style.transform = xht.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
    var q = sheetXY(mx, my);
    if (q) {
      var fm = function (v) { var a = Math.abs(v).toFixed(1); while (a.length < 6) a = '0' + a; return (v < 0 ? '−' : '') + a; };
      var s = 'X ' + fm(q[0]) + '  Y ' + fm(q[1]);
      xyEl.textContent = s; xht.textContent = s;
      var col = 8 - Math.floor(clamp((q[0] - 34) / (1532 / 8), 0, 7.99));
      var row = 'EDCBA'[Math.floor(clamp((q[1] - 34) / (932 / 5), 0, 4.99))];
      zoneEl.textContent = 'ZONE ' + row + col;
    }
    if (hot) {
      var x = mx + 36, y = my - co.offsetHeight - 22;
      if (x + co.offsetWidth > Wv - 12) x = Wv - 12 - co.offsetWidth;
      if (y < 64) y = my + 30;
      co.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    }
  }
  if (fine) {
    window.addEventListener('pointermove', function (e) {
      if (!e.clientX && !e.clientY) return;
      mx = e.clientX; my = e.clientY;
      xh.classList.add('on');
      xh.classList.toggle('link', !!(e.target.closest && e.target.closest('a,button,.part')));
      if (!raf) raf = requestAnimationFrame(paint);
    }, { passive: true });
    document.addEventListener('pointerleave', function () { xh.classList.remove('on'); });
  }
  svg.addEventListener('pointerover', function (e) {
    var g = e.target.closest('.part');
    if (g === hot) return;
    if (hot) hot.classList.remove('hot');
    hot = g;
    if (g && INFO[g.getAttribute('data-part')]) {
      g.classList.add('hot');
      var info = INFO[g.getAttribute('data-part')];
      coT.textContent = info[0]; coN.textContent = info[1];
      co.classList.add('on');
      paint();
    } else co.classList.remove('on');
  });
  svg.addEventListener('pointerleave', function () { if (hot) hot.classList.remove('hot'); hot = null; co.classList.remove('on'); });
  svg.addEventListener('click', function (e) {
    var g = e.target.closest('.part');
    if (g && CLICK[g.getAttribute('data-part')] != null) goStop(CLICK[g.getAttribute('data-part')]);
  });

  /* animation loop: fan only, paused when hidden */
  if (!RM) {
    var last = 0;
    (function tick(ts) {
      if (ts - last > 33) { fanA += 0.09 * (ts - last) / 33; last = ts; drawFan(); }
      requestAnimationFrame(tick);
    })(0);
  }
})();

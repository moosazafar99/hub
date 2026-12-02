/* HVAC ESP Calculator: a playable example run.
   The calculation follows the desktop tool (hvac_pressure_calc v7) line for line,
   for the few fittings this example uses. Only the table rows the example needs
   are here, each from its original published source:
     smooth radius elbow, r/W = 1.5 ......... Idelchik et al. 1986, Diagram 6-1
     mitered elbow, 90°, with Re correction .. Idelchik et al. 1986, Diagram 6-5
     opposed blade damper, L/R = 0.5 ........ Brown and Fellows 1957
     abrupt exit (Co = 1) ................... Idelchik et al. 1986, Diagram 11-1
   Straight duct: Darcy–Weisbach with the Altshul–Tsal friction factor. */
(function () {
  'use strict';

  /* ---------- constants (as in the desktop tool) ---------- */
  var RHO = 1.204;          // kg/m³, standard air at 20 °C
  var RHO_SD = 1.2014;      // kg/m³, McQuay standard air for straight-duct friction
  var NU = 1.487e-5;        // m²/s, kinematic viscosity of air
  var EPS = 0.0002;         // m, galvanised steel with transverse joints
  var PA_TO_INWC = 0.00401463;
  var LS_TO_CFM = 2.11888;

  /* ---------- the table rows this example uses ---------- */
  var HW = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0];
  var SMOOTH_RW15 = [0.22, 0.20, 0.19, 0.17, 0.15, 0.14, 0.14, 0.15, 0.16, 0.17, 0.17];
  var MITER_90 = [1.30, 1.30, 1.20, 1.20, 1.10, 1.10, 0.98, 0.92, 0.89, 0.85, 0.83];
  var KRE_X = [1, 2, 3, 4, 6, 8, 10, 14];                // Re × 10⁻⁴
  var KRE_Y = [1.40, 1.26, 1.19, 1.14, 1.09, 1.06, 1.04, 1.00];
  var DAMPER_ANG = [0, 10, 20, 30, 40, 50];
  var DAMPER_LR05 = [0.52, 1.00, 2.3, 5.4, 13, 33];

  /* Linear interpolation, clamped at the table edges as the desktop tool does.
     Returns [value, note or null]. */
  function interp(xs, ys, x, name, openEnds) {
    var note = null, lo = xs[0], hi = xs[xs.length - 1];
    openEnds = openEnds || '';
    if (name && x < lo && openEnds.indexOf('lo') < 0) note = name + ' ' + fmt(x, 2) + ' is below the table (' + lo + '); the edge value is used.';
    if (name && x > hi && openEnds.indexOf('hi') < 0) note = name + ' ' + fmt(x, 2) + ' is above the table (' + hi + '); the edge value is used.';
    if (x <= lo) return [ys[0], note];
    if (x >= hi) return [ys[ys.length - 1], note];
    for (var i = 0; i < xs.length - 1; i++) {
      if (x >= xs[i] && x <= xs[i + 1]) {
        var t = (x - xs[i]) / (xs[i + 1] - xs[i]);
        return [ys[i] + t * (ys[i + 1] - ys[i]), note];
      }
    }
    return [ys[ys.length - 1], note];
  }
  function fmt(v, d) { return Number(v).toFixed(d); }

  /* ---------- the run ---------- */
  // s: {q: L/s, w: mm, h: mm, len: m (total straight duct), elbow: 'smooth'|'miter', damper: degrees}
  function compute(s) {
    var notes = [];
    var W = s.w / 1000, H = s.h / 1000, Q = s.q / 1000;
    var A = W * H, V = Q / A, Pv = 0.5 * RHO * V * V;

    // straight duct: equivalent round duct, Altshul–Tsal, Darcy–Weisbach (McQuay calibration)
    var De = 1.30 * Math.pow(W * H, 0.625) / Math.pow(W + H, 0.25);
    var Ve = Q / (Math.PI * De * De / 4);
    var Re = Ve * De / NU;
    var f1 = 0.11 * Math.pow(EPS / De + 68 / Re, 0.25);
    var f = f1 >= 0.018 ? f1 : 0.85 * f1 + 0.0028;
    var PvSD = 0.5 * RHO_SD * Ve * Ve;
    var dpSD = f * (s.len / De) * PvSD;

    // elbows: two 90° elbows; W is the dimension in the plane of the bend
    var hw = H / W, elbowCo;
    if (s.elbow === 'miter') {
      var co = interp(HW, MITER_90, hw, 'H/W');
      var Dh = 2 * H * W / (H + W), ReE = V * Dh / NU;
      var kre = interp(KRE_X, KRE_Y, ReE / 1e4, null);
      if (ReE < KRE_X[0] * 1e4) notes.push('Reynolds number ' + Math.round(ReE) + ' is below the table (10000); the edge value is used.');
      if (co[1]) notes.push(co[1]);
      elbowCo = kre[0] * co[0];
    } else {
      var cs = interp(HW, SMOOTH_RW15, hw, 'H/W');
      if (cs[1]) notes.push(cs[1]);
      elbowCo = cs[0];
    }

    var dm = interp(DAMPER_ANG, DAMPER_LR05, s.damper, 'Blade angle θ');
    if (dm[1]) notes.push(dm[1]);

    var rows = [
      { key: 'duct', name: 'Straight duct, ' + fmt(s.len, 0) + ' m in three runs', co: dpSD / PvSD, dp: dpSD, extra: 'Equivalent round duct Ø' + Math.round(De * 1000) + ' mm, f = ' + fmt(f, 4) },
      { key: 'elbow', name: (s.elbow === 'miter' ? 'Mitered elbow, no vanes' : 'Smooth radius elbow, r/W 1.5') + ' ×2', co: elbowCo, dp: 2 * elbowCo * Pv },
      { key: 'damper', name: 'Opposed blade damper at ' + fmt(s.damper, 0) + '°', co: dm[0], dp: dm[0] * Pv },
      { key: 'exit', name: 'Open end into the room', co: 1.0, dp: Pv },
    ];
    var total = rows.reduce(function (a, r) { return a + r.dp; }, 0);
    return { V: V, Pv: Pv, De: De, Re: Re, f: f, frictionRate: dpSD / s.len, rows: rows, total: total, notes: notes };
  }
  window.ESPDemo = { compute: compute };

  /* ---------- page ---------- */
  var root = document.getElementById('esp-demo');
  if (!root) return;
  var $ = function (sel) { return root.querySelector(sel); };
  var state = { q: 900, w: 500, h: 300, len: 24, elbow: 'smooth', damper: 0 };
  var outs = {
    q: function (v) { return v + ' L/s <span>' + Math.round(v * LS_TO_CFM) + ' cfm</span>'; },
    w: function (v) { return v + ' mm <span>' + fmt(v / 25.4, 1) + ' in</span>'; },
    h: function (v) { return v + ' mm <span>' + fmt(v / 25.4, 1) + ' in</span>'; },
    len: function (v) { return v + ' m <span>' + Math.round(v * 3.28084) + ' ft</span>'; },
    damper: function (v) { return v + '° <span>' + (v == 0 ? 'fully open' : v >= 40 ? 'mostly closed' : 'partly closed') + '</span>'; },
  };

  ['q', 'w', 'h', 'len', 'damper'].forEach(function (k) {
    var inp = $('#esp-' + k);
    var out = $('#esp-' + k + '-o');
    var set = function () { state[k] = Number(inp.value); out.innerHTML = outs[k](state[k]); render(); };
    inp.addEventListener('input', set);
    state[k] = Number(inp.value);
    out.innerHTML = outs[k](state[k]);
  });
  root.querySelectorAll('[data-elbow]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.elbow = b.getAttribute('data-elbow');
      root.querySelectorAll('[data-elbow]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      render();
    });
  });

  var tbody = $('#esp-rows'), totalPa = $('#esp-total-pa'), totalIn = $('#esp-total-in');
  var miniPa = $('#esp-mini-pa'), miniIn = $('#esp-mini-in');
  var vEl = $('#esp-v'), notesEl = $('#esp-notes'), live = $('#esp-live');
  var liveTimer = 0;

  var b1 = root.querySelector('#esp-b1'), b2 = root.querySelector('#esp-b2');
  function render() {
    var r = compute(state);
    root.classList.toggle('miter', state.elbow === 'miter');
    // opposed blades: fully open lies along the flow; the two blades turn opposite ways
    b1.style.transform = 'rotate(' + state.damper + 'deg)';
    b2.style.transform = 'rotate(' + (-state.damper) + 'deg)';
    var max = Math.max.apply(null, r.rows.map(function (x) { return x.dp; }));
    tbody.innerHTML = '';
    r.rows.forEach(function (x) {
      var tr = document.createElement('tr');
      var pct = r.total > 0 ? Math.round(x.dp / r.total * 100) : 0;
      tr.innerHTML =
        '<th scope="row">' + x.name + (x.extra ? '<small>' + x.extra + '</small>' : '') + '</th>' +
        '<td class="n">' + fmt(x.co, 2) + '</td>' +
        '<td class="n">' + fmt(x.dp, 1) + '</td>' +
        '<td class="bar" aria-hidden="true"><i style="width:' + (max > 0 ? x.dp / max * 100 : 0).toFixed(1) + '%"></i><b>' + pct + '%</b></td>';
      tbody.appendChild(tr);
      var tag = root.querySelector('[data-dp="' + x.key + '"]');
      if (tag) tag.textContent = fmt(x.dp, 0) + ' Pa';
    });
    totalPa.textContent = fmt(r.total, 0);
    totalIn.textContent = fmt(r.total * PA_TO_INWC, 2);
    miniPa.textContent = fmt(r.total, 0); miniIn.textContent = fmt(r.total * PA_TO_INWC, 2);
    vEl.innerHTML = 'Duct velocity <b>' + fmt(r.V, 1) + ' m/s</b> (' + Math.round(r.V * 196.85) + ' fpm) · velocity pressure ' + fmt(r.Pv, 1) + ' Pa · friction ' + fmt(r.frictionRate, 2) + ' Pa/m';
    notesEl.innerHTML = '';
    r.notes.forEach(function (n) { var li = document.createElement('li'); li.textContent = n; notesEl.appendChild(li); });
    notesEl.hidden = !r.notes.length;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () { live.textContent = 'Total ' + fmt(r.total, 0) + ' pascals.'; }, 600);
  }
  render();
})();

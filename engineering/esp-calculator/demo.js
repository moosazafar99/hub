/* HVAC ESP Calculator: a playable example run, laid out like the desktop tool.
   The calculation follows the desktop tool (hvac_pressure_calc v7) line for line,
   for the fittings this example offers. Only the table rows the example needs are
   here, each from its original published source:
     smooth radius elbow, r/W 0.75 to 2.0 .......... Idelchik et al. 1986, Diagram 6-1
     mitered elbow, 90°, with Re correction ........ Idelchik et al. 1986, Diagram 6-5
     smooth elbow, one splitter vane, R/W 0.20 ..... Locklin 1950
     mitered elbow with turning vanes .............. Rozell 1974
     opposed blade damper, L/R = 0.5 ............... Brown and Fellows 1957
     abrupt exit (Co = 1) .......................... Idelchik et al. 1986, Diagram 11-1
   Straight duct: Darcy–Weisbach with the Altshul–Tsal friction factor. */
(function () {
  'use strict';

  /* ---------- constants (as in the desktop tool) ---------- */
  var RHO = 1.204, RHO_SD = 1.2014, NU = 1.487e-5, EPS = 0.0002;
  var PA_TO_INWC = 0.00401463, LS_TO_CFM = 2.11888, MS_TO_FPM = 196.85, MM_TO_IN = 1 / 25.4;
  var FR_INWC_100FT = PA_TO_INWC * 30.48;

  /* ---------- the table rows this example uses ---------- */
  var HW = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0];
  var SMOOTH_RW = [0.75, 1.0, 1.5, 2.0];
  var SMOOTH = [
    [0.57, 0.52, 0.48, 0.44, 0.40, 0.39, 0.39, 0.40, 0.42, 0.43, 0.44],
    [0.27, 0.25, 0.23, 0.21, 0.19, 0.18, 0.18, 0.19, 0.20, 0.21, 0.21],
    [0.22, 0.20, 0.19, 0.17, 0.15, 0.14, 0.14, 0.15, 0.16, 0.17, 0.17],
    [0.20, 0.18, 0.16, 0.15, 0.14, 0.13, 0.13, 0.14, 0.14, 0.15, 0.15],
  ];
  var MITER_90 = [1.30, 1.30, 1.20, 1.20, 1.10, 1.10, 0.98, 0.92, 0.89, 0.85, 0.83];
  var KRE_X = [1, 2, 3, 4, 6, 8, 10, 14], KRE_Y = [1.40, 1.26, 1.19, 1.14, 1.09, 1.06, 1.04, 1.00];
  var VANE1_HW = [0.25, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0];
  var VANE1_RW020 = [0.22, 0.16, 0.14, 0.14, 0.15, 0.16, 0.17, 0.18, 0.19, 0.20, 0.21], VANE1_CR = 0.408;
  var SINGLE_VANE = { 1: 0.12, 2: 0.15, 3: 0.18 };
  var DOUBLE_FPM = [1000, 2000, 3000, 4000];
  var DOUBLE_VANE = { 1: [0.27, 0.22, 0.19, 0.17], 2: [0.33, 0.29, 0.26, 0.23], 3: [0.38, 0.31, 0.27, 0.24], 4: [0.26, 0.21, 0.18, 0.16] };
  var DAMPER_ANG = [0, 10, 20, 30, 40, 50], DAMPER_LR05 = [0.52, 1.00, 2.3, 5.4, 13, 33];

  var ELBOWS = {
    '3-5': { name: '3-5 Rect Smooth Radius Elbow', src: 'Idelchik et al. 1986, Diagram 6-1' },
    '3-6': { name: '3-6 Rect Mitered Elbow', src: 'Idelchik et al. 1986, Diagram 6-5' },
    '3-7': { name: '3-7 Rect Smooth Elbow (Splitter Vanes)', src: 'Locklin 1950' },
    '3-8': { name: '3-8 Rect Mitered (Single-Thickness Vanes)', src: 'Rozell 1974' },
    '3-9': { name: '3-9 Rect Mitered (Double-Thickness Vanes)', src: 'Rozell 1974' },
  };
  var SINGLE_DESIGNS = [
    ['1', '1 - trailing edge', 'r 51, s 38, L 19 mm'],
    ['2', '2 - no trailing edge', 'r 114, s 57 mm'],
    ['3', '3 - long trailing edge', 'r 114, s 83, L 41 mm'],
  ];
  var DOUBLE_DESIGNS = [
    ['1', '1 - embossed runner', 'r 51, s 38 mm'],
    ['2', '2 - push-on runner', 'r 51, s 38 mm'],
    ['3', '3 - embossed, wider', 'r 51, s 54 mm'],
    ['4', '4 - embossed, large', 'r 114, s 83 mm'],
  ];

  function fmt(v, d) { return Number(v).toFixed(d); }
  function num(v) { return Number(v) === Math.round(Number(v)) ? String(Number(v)) : String(Number(v)); }

  /* Linear interpolation clamped at the table edges, as the desktop tool does.
     A name records a warning when the input is past an edge that is not open. */
  function interp(xs, ys, x, name, notes, openEnds) {
    var lo = xs[0], hi = xs[xs.length - 1];
    openEnds = openEnds || '';
    if (name && x < lo && openEnds.indexOf('lo') < 0) notes.push(name + ' = ' + fmt(x, 2) + ' is below the table (' + lo + '); the edge value was used.');
    if (name && x > hi && openEnds.indexOf('hi') < 0) notes.push(name + ' = ' + fmt(x, 2) + ' is above the table (' + hi + '); the edge value was used.');
    if (x <= lo) return ys[0];
    if (x >= hi) return ys[ys.length - 1];
    for (var i = 0; i < xs.length - 1; i++) {
      if (x >= xs[i] && x <= xs[i + 1]) return ys[i] + (x - xs[i]) / (xs[i + 1] - xs[i]) * (ys[i + 1] - ys[i]);
    }
    return ys[ys.length - 1];
  }
  function interp2(rows, cols, data, r, c, rname, cname, notes) {
    var perRow = data.map(function (row) { return interp(cols, row, c, null, notes); });
    if (cname) interp(cols, data[0], c, cname, notes);
    return interp(rows, perRow, r, rname, notes);
  }

  /* ---------- one calculation per component, per unit (as run_fitting) ---------- */
  function straightDuct(s) {
    var notes = [], remarks = [];
    var W = s.w / 1000, H = s.h / 1000, Q = s.q / 1000;
    var De = 1.30 * Math.pow(W * H, 0.625) / Math.pow(W + H, 0.25);
    var V = Q / (Math.PI * De * De / 4), Re = V * De / NU;
    var f1 = 0.11 * Math.pow(EPS / De + 68 / Re, 0.25), f = f1 >= 0.018 ? f1 : 0.85 * f1 + 0.0028;
    var Pv = 0.5 * RHO_SD * V * V, dP = f * (s.len / De) * Pv;
    remarks.push('Friction is calculated in the equivalent round duct Ø' + Math.round(De * 1000) + ' at ' + fmt(V, 2) + ' m/s.');
    return { V: Q / (W * H), Pv: Pv, Co: dP / Pv, dP: dP, De: De, Re: Re, f: f, fr: dP / s.len, notes: notes, remarks: remarks };
  }
  function elbow(s) {
    var notes = [], remarks = [], e = s.elbow;
    var W = s.w / 1000, H = s.h / 1000, Q = s.q / 1000, V = Q / (W * H), Pv = 0.5 * RHO * V * V, hw = H / W, Co;
    if (e.type === '3-5') {
      Co = interp2(SMOOTH_RW, HW, SMOOTH, e.rw, hw, 'r/W', 'H/W', notes);
    } else if (e.type === '3-6') {
      var Dh = 2 * H * W / (H + W), Re = V * Dh / NU;
      if (Re < 1e4) notes.push('Reynolds number = ' + Math.round(Re) + ' is below the table (10000); the edge value was used.');
      Co = interp(KRE_X, KRE_Y, Re / 1e4, null, notes) * interp(HW, MITER_90, hw, 'H/W', notes);
    } else if (e.type === '3-7') {
      Co = interp(VANE1_HW, VANE1_RW020, hw, 'H/W', notes);
      var R = 0.20 * s.w;
      remarks.push('Splitter vane radii (curve ratio ' + fmt(VANE1_CR, 3) + '): R1 = ' + Math.round(R / VANE1_CR) + ' mm; throat radius R = ' + Math.round(R) + ' mm.');
    } else if (e.type === '3-8') {
      Co = SINGLE_VANE[e.single];
      if (e.single === 1) remarks.push('Design 1 assumes its 0.75 in trailing-edge extension. Without it the loss is about the same for a single elbow but rises considerably for elbows in series.');
    } else {
      Co = interp(DOUBLE_FPM, DOUBLE_VANE[e.double], V * MS_TO_FPM, 'Velocity (fpm)', notes);
    }
    return { V: V, Pv: Pv, Co: Co, dP: Co * Pv, notes: notes, remarks: remarks };
  }
  function damper(s) {
    var notes = [], W = s.w / 1000, H = s.h / 1000, V = s.q / 1000 / (W * H), Pv = 0.5 * RHO * V * V;
    var Co = interp(DAMPER_ANG, DAMPER_LR05, s.damper, 'Blade angle θ', notes);
    return { V: V, Pv: Pv, Co: Co, dP: Co * Pv, notes: notes, remarks: [] };
  }
  function exit(s) {
    var W = s.w / 1000, H = s.h / 1000, V = s.q / 1000 / (W * H), Pv = 0.5 * RHO * V * V;
    return { V: V, Pv: Pv, Co: 1.0, dP: Pv, notes: [], remarks: [] };
  }

  // s: {q, w, h, len, elbow: {type, rw, single, double, qty}, damper}
  function compute(s) {
    var rows = [
      { key: 'duct', id: 'SD', qty: 1, r: straightDuct(s) },
      { key: 'elbow', id: s.elbow.type, qty: s.elbow.qty, r: elbow(s) },
      { key: 'damper', id: '6-6', qty: 1, r: damper(s) },
      { key: 'exit', id: '2-1', qty: 1, r: exit(s) },
    ];
    rows.forEach(function (x) { x.line = x.qty * x.r.dP; });
    return { rows: rows, total: rows.reduce(function (a, x) { return a + x.line; }, 0) };
  }
  window.ESPDemo = { compute: compute };

  /* ---------- page ---------- */
  var root = document.getElementById('esp-demo');
  if (!root) return;
  var $ = function (sel) { return root.querySelector(sel); };
  var state = { q: 900, w: 500, h: 300, len: 24, elbow: { type: '3-5', rw: 1.5, single: 1, double: 1, qty: 2 }, damper: 0, sf: 15, units: 'si', sel: 1 };
  var imp = function () { return state.units === 'imperial'; };

  function label(i) {
    if (i === 0) return 'Straight Duct (Rect ' + state.w + '×' + state.h + ', ' + num(state.len) + 'm)';
    if (i === 1) return ELBOWS[state.elbow.type].name;
    if (i === 2) return '6-6 Opposed Blade Damper (Rect)';
    return '2-1 Abrupt Exit';
  }
  function dpText(v) { return imp() ? fmt(v * PA_TO_INWC, 3) + ' in.WC' : fmt(v, 1) + ' Pa'; }
  function pad(t, n, right) { t = String(t); if (t.length >= n) return t.slice(0, n); var sp = new Array(n - t.length + 1).join(' '); return right ? sp + t : t + sp; }

  /* the component list */
  var listEl = $('#esp-list'), headEl = $('#esp-list-head');
  var compact = matchMedia('(max-width: 760px)');
  function renderList(res) {
    var flow = imp() ? Math.round(state.q * LS_TO_CFM) + ' cfm' : state.q + ' L/s';
    var size = imp() ? fmt(state.w * MM_TO_IN, 0) + '×' + fmt(state.h * MM_TO_IN, 0) : state.w + '×' + state.h;
    var narrow = compact.matches, N = narrow ? 27 : 45;
    headEl.textContent = narrow ? pad('   Component', N) + pad('ΔP', 12, true)
      : pad('   Component', N) + pad('Size', 8) + pad('Flow', 9, true) + pad('', 4) + pad('ΔP', 11, true);
    listEl.innerHTML = '';
    res.rows.forEach(function (x, i) {
      var li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === state.sel));
      li.tabIndex = i === state.sel ? 0 : -1;
      var flag = x.r.notes.length ? '!' : '.';
      var name = (i + 1) + flag + ' ' + label(i);
      if (narrow && name.length > N - 1) name = name.slice(0, N - 2) + '…';
      li.textContent = narrow ? pad(name, N) + pad((x.qty > 1 ? '×' + x.qty + ' ' : '') + dpText(x.line), 12, true)
        : pad(name, N) + pad(size, 8) + pad(flow, 9, true) + pad(x.qty > 1 ? ' ×' + x.qty : '', 4) + pad(dpText(x.line), 11, true);
      li.title = label(i);
      li.addEventListener('click', function () { select(i); });
      li.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); select(Math.max(0, Math.min(3, i + (e.key === 'ArrowDown' ? 1 : -1))), true); }
      });
      listEl.appendChild(li);
    });
    var sf = state.sf / 100;
    $('#esp-total').textContent = 'Total ΔP: ' + dpText(res.total);
    $('#esp-sftotal').textContent = 'Total incl. SF (+' + num(state.sf) + '%): ' + dpText(res.total * (1 + sf));
    $('#esp-legend').hidden = !res.rows.some(function (x) { return x.r.notes.length; });
    $('#esp-mini-pa').textContent = fmt(res.total, 0); $('#esp-mini-in').textContent = fmt(res.total * PA_TO_INWC, 2);
  }

  /* the fitting tree: everything in the desktop tool, with the ones this example can use enabled */
  var TREE = [
    ['1  Entries', [['1-1', '1-1 Duct in Wall (Entry)'], ['1-2', '1-2 Bellmouth Entry (no wall)'], ['1-3', '1-3 Bellmouth Entry (with wall)'], ['1-7', '1-7 Hood, Tapered'], ['1-8', '1-8 Orifice, Sharp-Edged (Entry)']], false],
    ['2  Exits', [['2-1', '2-1 Abrupt Exit'], ['2-2', '2-2 Exit with End Wall'], ['2-4', '2-4 Exit, Round Conical']], true],
    ['3  Elbows', [['3-1', '3-1 Round Smooth Radius Elbow'], ['3-2', '3-2 Round Multi-Piece Elbow'], ['3-3', '3-3 Round Mitered Elbow'], ['3-5', '3-5 Rect Smooth Radius Elbow'], ['3-6', '3-6 Rect Mitered Elbow'], ['3-7', '3-7 Rect Smooth Elbow (Splitter Vanes)'], ['3-8', '3-8 Rect Mitered (Single-Thickness Vanes)'], ['3-9', '3-9 Rect Mitered (Double-Thickness Vanes)'], ['3-13', '3-13 Offset, S-Shaped (Gooseneck)'], ['3-14', '3-14 Offset, S-Shaped in Two Planes']], true],
    ['4  Transitions', [['4-1', '4-1 Round Symmetric Transition'], ['4-2', '4-2 Rect Transition, 2 Sides Parallel'], ['4-3', '4-3 Rect Transition, 3 Sides Straight'], ['4-4', '4-4 Rect Transition, Pyramidal'], ['4-5', '4-5 Round to Rect Transition'], ['4-6', '4-6 Transition Rect to Round']], false],
    ['5  Junctions (Tees & Wyes)', [['5-1', '5-1 Wye 30° Converging'], ['5-2', '5-2 Wye 45° Converging (Round)'], ['5-3', '5-3 Tee Converging (Round)'], ['5-6', '5-6 Tee Converging (Rect)'], ['5-8', '5-8 Tee Converging (Rect, Std Tap)'], ['5-9', '5-9 Tee Converging (Rect, 45° Tap)'], ['5-22', '5-22 Tee Diverging (Rect)'], ['5-23', '5-23 Wye Diverging (Round/Rect)'], ['5-25', '5-25 Tee Diverging (Rect Main / Round Tap)']], false],
    ['6  Dampers & Obstructions', [['6-1', '6-1 Butterfly Damper (Round)'], ['6-2', '6-2 Butterfly Damper (Rect)'], ['6-3', '6-3 Gate Damper (Round)'], ['6-5', '6-5 Parallel Blade Damper (Rect)'], ['6-6', '6-6 Opposed Blade Damper (Rect)'], ['6-7', '6-7 Screen / Grille']], true],
    ['7  Fan-System Connections', [['7-1', '7-1 Fan Discharging into a Plenum'], ['7-2', '7-2 SWSI Fan with Outlet Elbow'], ['7-3', '7-3 DWDI Fan with Outlet Elbow'], ['7-4', '7-4 Elbow into a Fan Inlet']], false],
    ['   Straight Duct', [['SD', 'Straight Duct']], true],
    ['   Manual Equipment', [['EQ', 'Manual Equipment (fixed ΔP)']], false],
  ];
  var ROW_OF = { SD: 0, '6-6': 2, '2-1': 3 };
  var treeEl = $('#esp-tree'), lockedMsg = null;
  function buildTree() {
    TREE.forEach(function (cat) {
      var li = document.createElement('li'), btn = document.createElement('button'), ul = document.createElement('ul');
      li.className = 'cat';
      btn.type = 'button'; btn.className = 'cat-b';
      btn.setAttribute('aria-expanded', String(cat[2]));
      btn.innerHTML = '<span class="pm" aria-hidden="true"></span>' + cat[0].trim();
      btn.addEventListener('click', function () { btn.setAttribute('aria-expanded', String(btn.getAttribute('aria-expanded') !== 'true')); });
      cat[1].forEach(function (it) {
        var il = document.createElement('li'), b = document.createElement('button');
        var usable = ELBOWS[it[0]] || it[0] in ROW_OF;
        b.type = 'button'; b.className = 'fit' + (usable ? '' : ' locked'); b.dataset.id = it[0];
        b.textContent = it[1];
        if (!usable) b.title = 'In the full desktop tool';
        b.addEventListener('click', function () { pick(it[0], it[1], usable); });
        il.appendChild(b); ul.appendChild(il);
      });
      li.appendChild(btn); li.appendChild(ul); treeEl.appendChild(li);
    });
  }
  function markTree() {
    var cur = state.sel === 1 ? state.elbow.type : ['SD', null, '6-6', '2-1'][state.sel];
    treeEl.querySelectorAll('.fit').forEach(function (b) { b.setAttribute('aria-pressed', String(!lockedMsg && b.dataset.id === cur)); });
  }
  function pick(id, name, usable) {
    if (!usable) { lockedMsg = name; renderEditor(); markTree(); return; }
    lockedMsg = null;
    if (ELBOWS[id]) { state.elbow.type = id; state.sel = 1; }
    else state.sel = ROW_OF[id];
    render();
  }

  /* the component editor */
  var edEl = $('#esp-editor'), edTitle = $('#esp-ed-title');
  function fieldsFor(i) {
    var shared = [['w', 'Width W', 'mm'], ['h', 'Height H', 'mm'], ['q', 'Flow Q', 'L/s']];
    if (i === 0) return shared.concat([['len', 'Length L', 'm'], ['fixed', 'Roughness ε', 'mm', '0.2'], ['fixed', 'Lining factor', '—', '1.0']]);
    if (i === 2) return shared.concat([['fixed', 'Blade ratio L/R', '—', '0.5'], ['damper', 'Blade angle θ', 'deg (0=open)', 'select', [0, 10, 20, 30, 40, 50].map(function (v) { return [String(v), String(v), v === 0 ? 'fully open' : '']; })]]);
    if (i === 3) return shared;
    var t = state.elbow.type, f = shared.slice();
    if (t === '3-5') f.push(['rw', 'r/W ratio', '—', 'select', SMOOTH_RW.map(function (v) { return [String(v), String(v), '']; })]);
    if (t === '3-7') { f.push(['fixed', 'R/W (throat r/width)', '—', '0.20']); f.push(['fixed', 'Splitter vanes', '—', '1']); }
    if (t === '3-8') f.push(['single', 'Vane design', '—', 'select', SINGLE_DESIGNS]);
    if (t === '3-9') f.push(['double', 'Vane design', '—', 'select', DOUBLE_DESIGNS]);
    f.push(['fixed', 'Angle θ', 'deg', '90']);
    f.push(['qty', 'Qty', '', 'select', [1, 2, 3, 4, 5, 6].map(function (v) { return [String(v), String(v), '']; })]);
    return f;
  }
  var LIMITS = { w: [100, 2000], h: [100, 2000], q: [20, 10000], len: [0.5, 300] };
  function shown(key, v) {
    if (!imp()) return String(v);
    if (key === 'w' || key === 'h') return fmt(v * MM_TO_IN, 1);
    if (key === 'q') return String(Math.round(v * LS_TO_CFM));
    if (key === 'len') return fmt(v * 3.28084, 1);
    return String(v);
  }
  function toSI(key, v) {
    if (!imp()) return v;
    if (key === 'w' || key === 'h') return v * 25.4;
    if (key === 'q') return v / LS_TO_CFM;
    if (key === 'len') return v / 3.28084;
    return v;
  }
  function unitShown(key, u) {
    if (!imp()) return u;
    return { mm: 'in', 'L/s': 'cfm', m: 'ft' }[u] || u;
  }
  function renderEditor() {
    edEl.innerHTML = '';
    if (lockedMsg) {
      edTitle.textContent = lockedMsg;
      var p = document.createElement('div');
      p.className = 'locked-msg';
      p.innerHTML = '<p>This fitting is in the full desktop tool, along with 42 others, tees and wyes for both paths, and the Excel export.</p><p><a href="mailto:moosazafar@gmail.com?subject=HVAC%20ESP%20Calculator">Ask me about the full tool →</a></p>';
      edEl.appendChild(p);
      return;
    }
    var i = state.sel, id = i === 1 ? state.elbow.type : ['SD', null, '6-6', '2-1'][i];
    edTitle.textContent = (id === 'SD' ? 'Straight Duct' : 'ASHRAE ' + id + ' — ' + label(i)) + (i !== 0 && i !== 1 ? '' : '');
    fieldsFor(i).forEach(function (f) {
      var key = f[0], row = document.createElement('div');
      row.className = 'ed-row';
      var id2 = 'esp-f-' + key + '-' + f[1].replace(/\W+/g, '');
      var lab = document.createElement('label'); lab.htmlFor = id2; lab.textContent = f[1];
      var unit = document.createElement('span'); unit.className = 'u'; unit.textContent = unitShown(key, f[2]);
      var ctl;
      if (key === 'fixed') {
        ctl = document.createElement('input'); ctl.value = f[3]; ctl.readOnly = true; ctl.className = 'ro';
        ctl.title = 'Fixed in this example';
      } else if (f[3] === 'select') {
        ctl = document.createElement('select');
        f[4].forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; ctl.appendChild(op); });
        var cur = key === 'rw' ? state.elbow.rw : key === 'single' ? state.elbow.single : key === 'double' ? state.elbow.double : key === 'qty' ? state.elbow.qty : state[key];
        ctl.value = String(cur);
        ctl.addEventListener('change', function () {
          var v = Number(ctl.value);
          if (key === 'rw' || key === 'single' || key === 'double' || key === 'qty') state.elbow[key] = v; else state[key] = v;
          render(true);
        });
      } else {
        ctl = document.createElement('input'); ctl.type = 'text'; ctl.inputMode = 'decimal'; ctl.value = shown(key, state[key]);
        ctl.addEventListener('input', function () {
          var v = toSI(key, parseFloat(ctl.value)), lim = LIMITS[key];
          var ok = ctl.value.trim() !== '' && isFinite(v) && v >= lim[0] && v <= lim[1];
          ctl.classList.toggle('bad', !ok);
          ctl.title = ok ? '' : 'Enter ' + shown(key, lim[0]) + ' to ' + shown(key, lim[1]) + ' ' + unitShown(key, f[2]);
          if (!ok) return;
          state[key] = key === 'len' ? Math.round(v * 10) / 10 : Math.round(v);
          render(true);
        });
      }
      ctl.id = id2;
      row.appendChild(lab); row.appendChild(ctl); row.appendChild(unit);
      edEl.appendChild(row);
      if (f[3] === 'select') {
        var hit = f[4].filter(function (o) { return o[0] === ctl.value; })[0];
        if (hit && hit[2]) { var d = document.createElement('p'); d.className = 'ed-detail'; d.textContent = hit[2]; edEl.appendChild(d); }
      }
    });
    var note = document.createElement('p'); note.className = 'ed-note';
    note.textContent = 'Size and flow carry through the whole run in this example.';
    edEl.appendChild(note);
  }

  /* results for the selected component (per unit, as the desktop tool shows them) */
  function renderResults(res) {
    var x = res.rows[state.sel].r, I = imp();
    var cells = [
      ['V', I ? fmt(x.V * MS_TO_FPM, 0) : fmt(x.V, 2), I ? 'fpm' : 'm/s'],
      ['Pv', I ? fmt(x.Pv * PA_TO_INWC, 4) : fmt(x.Pv, 1), I ? 'in.WC' : 'Pa'],
      ['Co', fmt(x.Co, 3), ''],
      ['De', x.De ? (I ? fmt(x.De * 1000 * MM_TO_IN, 1) : fmt(x.De * 1000, 0)) : '—', I ? 'in' : 'mm'],
      ['Re', x.Re ? Math.round(x.Re).toLocaleString('en-US') : '—', ''],
      ['f', x.f ? fmt(x.f, 4) : '—', ''],
      ['Friction', x.fr ? (I ? fmt(x.fr * FR_INWC_100FT, 3) : fmt(x.fr, 2)) : '—', I ? 'in.WC/100ft' : 'Pa/m'],
      ['ΔP', I ? fmt(x.dP * PA_TO_INWC, 3) : fmt(x.dP, 1), I ? 'in.WC' : 'Pa'],
    ];
    $('#esp-res').innerHTML = cells.map(function (c) { return '<dt>' + c[0] + '</dt><dd><b>' + c[1] + '</b><span>' + c[2] + '</span></dd>'; }).join('');
    var nEl = $('#esp-notes');
    nEl.innerHTML = '';
    x.notes.forEach(function (t) { var li = document.createElement('li'); li.className = 'warn'; li.textContent = t; nEl.appendChild(li); });
    x.remarks.forEach(function (t) { var li = document.createElement('li'); li.className = 'rem'; li.textContent = t; nEl.appendChild(li); });
  }

  /* the run drawing: elbows drawn as the chosen type, the selected component picked out */
  var b1 = $('#esp-b1'), b2 = $('#esp-b2'), fig = $('#esp-fig');
  function renderFig(res) {
    fig.setAttribute('data-elbow', state.elbow.type);
    fig.setAttribute('data-sel', ['duct', 'elbow', 'damper', 'exit'][state.sel]);
    b1.style.transform = 'rotate(' + state.damper + 'deg)';
    b2.style.transform = 'rotate(' + (-state.damper) + 'deg)';
    res.rows.forEach(function (x) { var t = fig.querySelector('[data-dp="' + x.key + '"]'); if (t) t.textContent = dpText(x.line); });
  }

  var liveTimer = 0;
  function render(keepEditor) {
    var res = compute(state);
    renderList(res);
    if (!keepEditor) renderEditor();
    else edTitle.textContent = lockedMsg || ((state.sel === 0 ? 'Straight Duct' : 'ASHRAE ' + (state.sel === 1 ? state.elbow.type : ['SD', null, '6-6', '2-1'][state.sel]) + ' — ' + label(state.sel)));
    renderResults(res);
    renderFig(res);
    markTree();
    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () { $('#esp-live').textContent = 'Total ' + fmt(res.total, 0) + ' pascals.'; }, 700);
  }
  function select(i, focus) {
    state.sel = i; lockedMsg = null; render();
    if (focus) { var li = listEl.children[i]; if (li) li.focus(); }
  }

  /* menus and the safety factor */
  $('#esp-sf').addEventListener('input', function (e) {
    var v = parseFloat(e.target.value), ok = isFinite(v) && v >= 0 && v <= 100;
    e.target.classList.toggle('bad', !ok);
    if (ok) { state.sf = v; render(true); }
  });
  root.querySelectorAll('[data-units]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.units = b.getAttribute('data-units');
      root.querySelectorAll('[data-units]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      render();
    });
  });

  buildTree();
  render();
  if (compact.addEventListener) compact.addEventListener('change', function () { render(true); });
  // open the tree at the elbows
  var elb = treeEl.querySelectorAll('.cat-b')[2];
  if (elb) treeEl.scrollTop = elb.getBoundingClientRect().top - treeEl.getBoundingClientRect().top + treeEl.scrollTop - 4;
})();

/* WORKSHOP — the Engineering station: a maker's workshop, built entirely in code.
   Two printers at work (a bed-slinger growing an ARC 40M probe holder layer by layer,
   an enclosed CoreXY spiralling a twisted lamp shade), a filament rack, a long bench
   under a pegboard tool wall, a monitor with a duct drawing from the ESP calculator,
   an ultrasonic thickness gauge, a drill press, a vise and a 3D-scan turntable.

   export buildWorkshop(THREE, { M, ACCENT, phone, castShadow }) — see the contract.
   Local frame: floor at y = 0, centred on x = z = 0, open side +z, low wall +x. 1 unit = 1 m. */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function buildWorkshop(THREE, opts = {}) {
  const { M, ACCENT = new THREE.Color('#e2bd72'), phone = false, castShadow = true } = opts;
  const W = 12, D = 9, H = 3.2;
  const X0 = -W / 2, Z0 = -D / 2;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const UP = V(0, 1, 0);
  const SEG = phone ? 10 : 16; // round-part detail
  const disposables = [];
  const own = (o) => { disposables.push(o); return o; };

  const group = new THREE.Group();
  group.name = 'workshop';

  /* ---------------- Materials (scene palette + a few of our own) ---------------- */
  const std = (c, r = 0.9, m = 0, extra = {}) => own(new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, extra)));
  const W_ = {
    print: std('#f5f1ea', 0.72),                                     // white PLA (finished prints)
    fil: std(ACCENT.clone(), 0.55, 0, { emissive: ACCENT.clone(), emissiveIntensity: 0.18 }), // fresh accent filament
    glass: std('#dfe7ee', 0.15, 0, { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    warm: own(new THREE.MeshBasicMaterial({ color: '#fff1dc', toneMapped: false })),            // light diffusers
    glow: own(new THREE.MeshBasicMaterial({ color: ACCENT.clone(), toneMapped: false })),        // hot-ends
    led: own(new THREE.MeshBasicMaterial({ color: ACCENT.clone(), toneMapped: false })),         // steady LEDs
    blink: own(new THREE.MeshBasicMaterial({ color: ACCENT.clone(), toneMapped: false })),       // blinking LEDs
    laser: own(new THREE.MeshBasicMaterial({ color: ACCENT.clone(), transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false })),
  };
  // vase-mode print that grows: fragments above uCut are discarded (local height)
  const cut = { value: 0 };
  W_.printCut = std('#f5f1ea', 0.72, 0, { side: THREE.DoubleSide });
  W_.printCut.onBeforeCompile = (sh) => {
    sh.uniforms.uCut = cut;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCutH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutH = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCut;\nvarying float vCutH;')
      .replace('void main() {', 'void main() {\n\tif (vCutH > uCut) discard;');
  };
  W_.printCut.customProgramCacheKey = () => 'workshop-cut';

  /* Canvas textures drawn in code */
  const screenTex = own(new THREE.CanvasTexture(drawScreens()));
  screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 4;
  W_.screen = own(new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  const pegTex = own(new THREE.CanvasTexture(drawPegboard()));
  pegTex.colorSpace = THREE.SRGBColorSpace; pegTex.anisotropy = 4;
  W_.peg = std('#ffffff', 0.95, 0, { map: pegTex });

  /* ---------------- Geometry bins: static parts merged per material ---------------- */
  let bins = new Map();
  let XF = null; // optional transform applied to everything added (for rotated sub-assemblies)
  const add = (g, mat) => { if (XF) g.applyMatrix4(XF); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(g); return g; };
  function box(w, h, d, x, y, z, mat, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return add(g, mat);
  }
  function cyl(r, h, x, y, z, mat, axis = 'y', seg = SEG, r2 = r, open = false) {
    const g = new THREE.CylinderGeometry(r2, r, h, seg, 1, open);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    return add(g, mat);
  }
  function rod(a, b, r, mat, seg = 8) {
    const d = b.clone().sub(a); const len = d.length();
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    return add(g, mat);
  }
  function tube(pts, r, mat, seg = 40) {
    const c = new THREE.CatmullRomCurve3(pts);
    return add(new THREE.TubeGeometry(c, seg, r, 6, false), mat);
  }
  // flat extruded silhouette (pegboard tools): shape in XY, depth along +z, rotated about z
  function flat(shape, depth, x, y, z, mat, rz = 0) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: phone ? 6 : 10 });
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    return add(g, mat);
  }
  const rect = (w, h, cx = 0, cy = 0) => { const s = new THREE.Shape(); s.moveTo(cx - w / 2, cy - h / 2); s.lineTo(cx + w / 2, cy - h / 2); s.lineTo(cx + w / 2, cy + h / 2); s.lineTo(cx - w / 2, cy + h / 2); s.closePath(); return s; };
  // a textured quad sampling a sub-rectangle [u0,v0]-[u1,v1] of a canvas texture
  function quad(w, h, uv, mat) {
    const g = new THREE.PlaneGeometry(w, h);
    const a = g.attributes.uv;
    for (let i = 0; i < a.count; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
    return add(g, mat);
  }
  function place(g, x, y, z, ry = 0, rx = 0) { // re-position a geometry already added
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g;
  }
  function flush(map, parent, cast = castShadow) {
    const out = [];
    for (const [mat, arr] of map) {
      const geo = mergeGeometries(arr.map((g) => (g.index ? g.toNonIndexed() : g)), false);
      arr.forEach((g) => g.dispose());
      own(geo);
      const mesh = new THREE.Mesh(geo, mat);
      const lit = mat.isMeshStandardMaterial && !mat.transparent;
      mesh.castShadow = cast && lit;
      mesh.receiveShadow = lit;
      parent.add(mesh); out.push(mesh);
    }
    return out;
  }
  // build a moving sub-assembly: everything added inside fn() becomes its own meshes under `parent`
  function part(parent, fn) {
    const savedB = bins, savedX = XF; bins = new Map(); XF = null;
    fn();
    const meshes = flush(bins, parent, false); // moving parts don't cast (the scene's shadow map is static)
    bins = savedB; XF = savedX;
    return meshes;
  }
  const xf = (x, y, z, ry = 0, k = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), V(k, k, k));
  const PS = 1.2; // printers are drawn a touch over-scale, as model makers do, so they read from afar

  /* ---------------- Shapes used more than once ---------------- */
  // ARC 40M probe holder: a squared U (horseshoe) magnetic frame, opening toward +x
  const U = { w: 0.14, d: 0.12, t: 0.03 };
  function uShape(s = 1) {
    const w = U.w * s, d = U.d * s, t = U.t * s;
    const sh = new THREE.Shape();
    const p = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, -d / 2 + t], [-w / 2 + t, -d / 2 + t], [-w / 2 + t, d / 2 - t], [w / 2, d / 2 - t], [w / 2, d / 2], [-w / 2, d / 2]];
    sh.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) sh.lineTo(p[i][0], p[i][1]); sh.closePath();
    return { shape: sh, pts: p };
  }
  function uGeo(s, h) { // extruded upward from y = 0; shape (x, y) -> (x, h, -y)
    const g = new THREE.ExtrudeGeometry(uShape(s).shape, { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return g;
  }
  function probeHolder(x, y, z, ry, s = 1, mat = W_.print, probe = false) { // finished: frame + magnets + four wheels
    const g = uGeo(s, 0.035 * s); g.translate(0, 0.012 * s, 0); add(place(g, 0, 0, 0, ry), mat).translate(x, y, z);
    const c = Math.cos(ry), sn = Math.sin(ry);
    const P = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
    for (const [lx, lz] of [[-0.05, -0.045], [0.05, -0.045], [-0.05, 0.045], [0.05, 0.045]]) {
      const [wx, wz] = P(lx * s, lz * s);
      const g2 = new THREE.CylinderGeometry(0.011 * s, 0.011 * s, 0.008 * s, 12); g2.rotateX(Math.PI / 2); g2.rotateY(ry); g2.translate(wx, y + 0.011 * s, wz); add(g2, M.poche);
    }
    for (const lz of [-0.045, 0.045]) { const [mx, mz] = P(0.058 * s, lz * s); box(0.022 * s, 0.008 * s, 0.031 * s, mx, y + 0.05 * s, mz, M.frame, ry); } // magnets on the arm tips
    if (probe) { const [qx, qz] = P(0.02 * s, 0); cyl(0.017 * s, 0.075 * s, qx, y + 0.04 * s, qz, M.poche, 'y', 14); cyl(0.006 * s, 0.03 * s, qx, y + 0.09 * s, qz, M.metal, 'y', 8); }
  }
  // twisted-rib lamp shade (as in the room downstairs), wide end down, height 0.62*s
  function shadeGeo(s, segs = phone ? 72 : 120, rings = 28) {
    const prof = [];
    for (let i = 0; i <= rings; i++) { const t = i / rings; const u = 1 - t; prof.push(new THREE.Vector2(s * (0.14 + 0.32 * Math.sin(u * Math.PI * 0.62) + 0.04 * u), 0.62 * s * t)); }
    const g = new THREE.LatheGeometry(prof, segs);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x), r = Math.hypot(x, z);
      const rr = r * (1 + 0.075 * Math.sin(a * 14 + (y / s) * 9));
      p.setXYZ(i, Math.cos(a) * rr, y, Math.sin(a) * rr);
    }
    g.computeVertexNormals();
    return g;
  }
  const shadeR = (s, y, a) => { const u = 1 - y / (0.62 * s); const r = s * (0.14 + 0.32 * Math.sin(u * Math.PI * 0.62) + 0.04 * u); return r * (1 + 0.075 * Math.sin(a * 14 + (y / s) * 9)); };

  function spool(x, y, z, axis, windMat, flangeMat = M.frame, r = 0.1, w = 0.068) {
    cyl(r, 0.006, x, y, z + (axis === 'z' ? w / 2 : 0), flangeMat, axis, 24);
    cyl(r, 0.006, x, y, z - (axis === 'z' ? w / 2 : 0), flangeMat, axis, 24);
    if (axis === 'y') { cyl(r, 0.006, x, y + w / 2, z, flangeMat, 'y', 24); cyl(r, 0.006, x, y - w / 2, z, flangeMat, 'y', 24); }
    cyl(r * 0.84, w - 0.008, x, y, z, windMat, axis, 24);
    cyl(r * 0.3, w + 0.004, x, y, z, M.poche, axis, 12);
  }

  /* ================= ROOM ================= */
  box(W, 0.01, D, 0, 0.005, 0, M.concrete);                                    // epoxy floor
  box(W + 0.4, H, 0.2, 0, H / 2, Z0 - 0.1, M.pale);                             // back wall
  box(W + 0.42, 0.03, 0.22, 0, H + 0.015, Z0 - 0.1, M.poche);
  box(0.2, H, D, X0 - 0.1, H / 2, 0, M.pale);                                   // left wall
  box(0.22, 0.03, D, X0 - 0.1, H + 0.015, 0, M.poche);
  box(0.16, 0.95, D, -X0 + 0.08, 0.475, 0, M.pale);                             // low right wall
  box(0.18, 0.03, D, -X0 + 0.08, 0.965, 0, M.poche);
  box(W, 0.1, 0.012, 0, 0.05, Z0 + 0.006, M.panel);                             // skirting
  box(0.012, 0.1, D, X0 + 0.006, 0.05, 0, M.panel);
  box(2.6, 0.012, 0.9, -1.2, 0.016, -3.2, M.poche);                             // anti-fatigue mat
  // floor safety line around the printers
  box(0.04, 0.003, 6.3, -4.85, 0.012, -1.35, M.deep);

  /* ================= PRINTER TABLE (left wall) ================= */
  const PT = { x: -5.52, z: -1.4, len: 6.2, d: 0.92, y: 0.78 };
  box(PT.d, 0.045, PT.len, PT.x, PT.y - 0.0225, PT.z, M.pale);
  box(PT.d + 0.01, 0.012, PT.len + 0.01, PT.x, PT.y - 0.05, PT.z, M.frame);
  for (const lz of [-PT.len / 2 + 0.06, -0.9, 0.9, PT.len / 2 - 0.06]) for (const lx of [-PT.d / 2 + 0.05, PT.d / 2 - 0.05]) box(0.05, PT.y - 0.05, 0.05, PT.x + lx, (PT.y - 0.05) / 2, PT.z + lz, M.frame);
  box(PT.d - 0.06, 0.025, PT.len - 0.1, PT.x, 0.22, PT.z, M.panel);
  // storage boxes on the lower shelf
  for (let i = 0; i < 7; i++) { const z = PT.z - 2.7 + i * 0.82; box(0.62, 0.26 + (i % 3) * 0.04, 0.5, PT.x + 0.02, 0.235 + 0.13 + (i % 3) * 0.02, z, i % 2 ? M.deep : M.panel); box(0.64, 0.02, 0.52, PT.x + 0.02, 0.235 + 0.27 + (i % 3) * 0.04, z, M.poche); }

  /* ---------------- Bed-slinger printer (front = local +z) ---------------- */
  const glowMeshes = [];
  const slingers = [];
  function bedSlinger(px, pz, ry, active) {
    const root = new THREE.Group(); root.position.set(px, PT.y, pz); root.rotation.y = ry; root.scale.setScalar(PS); group.add(root);
    XF = xf(px, PT.y, pz, ry, PS);
    // base frame
    box(0.04, 0.04, 0.52, -0.15, 0.02, 0, M.frame); box(0.04, 0.04, 0.52, 0.15, 0.02, 0, M.frame);
    box(0.5, 0.05, 0.04, 0, 0.025, 0.25, M.frame); box(0.5, 0.05, 0.04, 0, 0.025, -0.25, M.frame);
    cyl(0.005, 0.48, -0.07, 0.055, 0, M.metal, 'z', 8); cyl(0.005, 0.48, 0.07, 0.055, 0, M.metal, 'z', 8);
    // gantry uprights + top bar
    box(0.035, 0.52, 0.035, -0.245, 0.285, -0.06, M.frame); box(0.035, 0.52, 0.035, 0.245, 0.285, -0.06, M.frame);
    box(0.525, 0.035, 0.035, 0, 0.56, -0.06, M.frame);
    for (const sx of [-1, 1]) {
      box(0.045, 0.045, 0.045, sx * 0.205, 0.075, -0.06, M.poche);                // Z motors
      cyl(0.0045, 0.46, sx * 0.205, 0.33, -0.06, M.metal, 'y', 6);                // lead screws
    }
    box(0.2, 0.06, 0.09, 0, 0.055, -0.19, M.poche);                                 // PSU
    // control box + screen + knob on the front
    box(0.13, 0.075, 0.035, 0.13, 0.06, 0.275, M.poche, 0, -0.35);
    box(0.08, 0.04, 0.004, 0.115, 0.065, 0.294, active ? M.metal : M.frame, 0, -0.35);
    cyl(0.009, 0.012, 0.18, 0.062, 0.296, M.pale, 'z', 10);
    box(0.008, 0.008, 0.006, 0.065, 0.085, 0.293, active ? W_.led : W_.blink);
    // extruder on the top bar (filament enters here)
    box(0.06, 0.05, 0.05, 0.15, 0.6, -0.06, M.pale); cyl(0.016, 0.052, 0.15, 0.6, -0.06, M.poche, 'z', 12);
    XF = null;

    const bed = new THREE.Group(); root.add(bed);
    part(bed, () => {
      box(0.24, 0.012, 0.24, 0, 0.072, 0, M.frame);
      box(0.235, 0.005, 0.235, 0, 0.0805, 0, M.copper);                            // textured PEI sheet
    });
    const gantry = new THREE.Group(); root.add(gantry);
    part(gantry, () => {
      box(0.46, 0.024, 0.026, 0, 0.055, -0.06, M.frame);
      box(0.06, 0.06, 0.05, -0.245, 0.055, -0.06, M.pale); box(0.06, 0.06, 0.05, 0.245, 0.055, -0.06, M.pale);
      box(0.042, 0.042, 0.042, -0.195, 0.055, -0.1, M.poche);
    });
    const head = new THREE.Group(); gantry.add(head);
    part(head, () => {
      box(0.062, 0.075, 0.06, 0, 0.05, -0.022, M.pale);
      cyl(0.02, 0.006, 0, 0.052, 0.009, M.poche, 'z', 16);
      box(0.018, 0.02, 0.016, 0.03, 0.02, 0.0, M.pale);                              // part-cooling duct
      cyl(0.0015, 0.008, 0, 0.004, 0, M.copper, 'y', 8, 0.005);                     // nozzle
    });
    const heat = new THREE.Mesh(own(new THREE.BoxGeometry(0.02, 0.011, 0.018)), active ? W_.glow : M.frame);
    heat.position.set(0, 0.0135, 0); head.add(heat);
    if (active) glowMeshes.push(heat);
    const s = { root, bed, gantry, head, active, print: null };
    slingers.push(s);
    return s;
  }

  // P-1: active, printing the probe holder in accent filament (front faces the room, +x)
  const P1 = bedSlinger(-5.5, -2.15, Math.PI / 2, true);
  {
    const UH = 0.045;
    const g = own(uGeo(1, UH));
    g.translate(0, 0, 0);
    const m = new THREE.Mesh(g, W_.fil); m.position.y = 0.083; m.receiveShadow = true;
    P1.bed.add(m); P1.print = m; P1.UH = UH;
    // toolhead path: the U outline in bed coordinates (x, -y)
    const pts = uShape(1).pts.map(([x, y]) => [x, -y]);
    pts.push(pts[0]);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    P1.path = { pts, cum, L: cum[cum.length - 1] };
  }
  // P-3: idle, a finished white shade waiting on the bed, status LED blinking
  const P3 = phone ? null : bedSlinger(-5.5, -0.62, Math.PI / 2, false);
  if (P3) {
    const m = new THREE.Mesh(own(shadeGeo(0.17, 64, 20)), W_.print); m.position.y = 0.083; m.castShadow = false; P3.bed.add(m);
    P3.bed.position.z = 0.06; P3.gantry.position.y = 0.083 + 0.14; P3.head.position.x = 0.16;
  }

  /* ---------------- P-2: enclosed CoreXY cube, vase-mode shade ---------------- */
  const P2 = { x: -5.5, z: -3.68, s: 0.62 };
  const P2parts = {};
  {
    const root = new THREE.Group(); root.position.set(P2.x, PT.y, P2.z); root.rotation.y = Math.PI / 2; root.scale.setScalar(PS); group.add(root);
    XF = xf(P2.x, PT.y, P2.z, Math.PI / 2, PS);
    const s = P2.s, h = 0.66, b = 0.1, e = s / 2 - 0.015;
    box(s, b, s, 0, b / 2, 0, M.poche);                                               // electronics plinth
    box(0.14, 0.05, 0.004, 0.17, b / 2, s / 2 + 0.002, M.frame);                       // screen
    box(0.1, 0.006, 0.004, 0.17, b / 2 + 0.012, s / 2 + 0.004, W_.led);               // status bar
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.03, h, 0.03, sx * e, b + h / 2, sz * e, M.frame);
    for (const y of [b + 0.015, b + h - 0.015]) {
      box(s, 0.03, 0.03, 0, y, e, M.frame); box(s, 0.03, 0.03, 0, y, -e, M.frame);
      box(0.03, 0.03, s, e, y, 0, M.frame); box(0.03, 0.03, s, -e, y, 0, M.frame);
    }
    box(s - 0.03, h - 0.03, 0.006, 0, b + h / 2, -e, M.panel);                          // solid back
    box(0.006, h - 0.03, s - 0.03, -e, b + h / 2, 0, W_.glass); box(0.006, h - 0.03, s - 0.03, e, b + h / 2, 0, W_.glass);
    box(s - 0.03, 0.006, s - 0.03, 0, b + h, 0, W_.glass);                               // lid
    box(s - 0.04, h - 0.04, 0.006, 0, b + h / 2, e + 0.012, W_.glass);                   // door
    box(0.016, 0.16, 0.02, e - 0.06, b + h / 2, e + 0.03, M.frame);                      // handle
    box(s - 0.08, 0.006, 0.02, 0, b + h - 0.035, e - 0.03, W_.warm);                     // chamber light
    // CoreXY rails along local z, motors at the back, Z rods
    for (const sx of [-1, 1]) {
      box(0.02, 0.022, s - 0.06, sx * (e - 0.03), b + h - 0.07, 0, M.frame);
      box(0.045, 0.045, 0.045, sx * (e - 0.04), b + h - 0.06, -e + 0.05, M.poche);
      cyl(0.006, h - 0.08, sx * 0.11, b + h / 2, -e + 0.04, M.metal, 'y', 8);
    }
    // spool on the lid feeding in
    spool(0, b + h + 0.075, -0.1, 'z', W_.print, M.frame, 0.09, 0.065);
    box(0.12, 0.02, 0.06, 0, b + h + 0.01, -0.1, M.frame);
    XF = null;
    const bedG = new THREE.Group(); root.add(bedG);
    part(bedG, () => {
      box(0.32, 0.008, 0.32, 0, -0.004, 0, M.copper);
      box(0.34, 0.016, 0.02, 0, -0.016, -0.12, M.frame); box(0.02, 0.016, 0.3, -0.11, -0.016, -0.1, M.frame); box(0.02, 0.016, 0.3, 0.11, -0.016, -0.1, M.frame);
    });
    const shade = new THREE.Mesh(own(shadeGeo(0.22, phone ? 72 : 108, 26)), W_.printCut);
    shade.receiveShadow = true; bedG.add(shade);
    const beam = new THREE.Group(); root.add(beam);
    part(beam, () => { box(s - 0.07, 0.018, 0.024, 0, b + h - 0.07, 0, M.frame); });
    const head = new THREE.Group(); beam.add(head);
    const NOZ = b + h - 0.165;                                                          // nozzle tip height (local)
    part(head, () => {
      box(0.055, 0.07, 0.055, 0, NOZ + 0.055, 0, M.pale);
      cyl(0.016, 0.006, 0, NOZ + 0.06, 0.03, M.poche, 'z', 14);
      cyl(0.0015, 0.008, 0, NOZ + 0.004, 0, M.copper, 'y', 8, 0.005);
    });
    const heat = new THREE.Mesh(own(new THREE.BoxGeometry(0.018, 0.011, 0.018)), W_.glow);
    heat.position.set(0, NOZ + 0.0135, 0); head.add(heat); glowMeshes.push(heat);
    // the freshest layer: an accent ring riding the top edge of the shade
    const ring = new THREE.Mesh(own(new THREE.TorusGeometry(1, 0.03, 4, phone ? 48 : 96)), W_.glow);
    ring.rotation.x = Math.PI / 2; bedG.add(ring);
    Object.assign(P2parts, { root, bedG, shade, beam, head, ring, NOZ, SH: 0.22 });
  }

  // a filament dryer + a tray of fresh prints at the front end of the table
  box(0.36, 0.26, 0.42, -5.6, PT.y + 0.13, 0.75, M.pale); box(0.3, 0.02, 0.36, -5.6, PT.y + 0.27, 0.75, M.frame);
  box(0.004, 0.05, 0.1, -5.418, PT.y + 0.19, 0.75, M.poche); box(0.004, 0.01, 0.04, -5.416, PT.y + 0.19, 0.74, W_.led);
  box(0.42, 0.035, 0.34, -5.55, PT.y + 0.0175, 1.35, M.deep);
  probeHolder(-5.62, PT.y + 0.035, 1.32, 0.4, 0.9);
  cyl(0.03, 0.06, -5.45, PT.y + 0.065, 1.42, W_.print, 'y', 12); cyl(0.022, 0.04, -5.5, PT.y + 0.055, 1.24, M.pale, 'y', 6);

  /* ---------------- Filament rack on the left wall ---------------- */
  {
    const rx = X0 + 0.15, rows = [1.8, 2.3], z0 = -3.12, n = phone ? 6 : 9, dz = 0.115;
    box(0.02, 0.92, n * dz + 0.42, X0 + 0.012, 2.05, z0 + (n - 1) * dz / 2, M.panel);
    box(0.024, 0.02, n * dz + 0.42, X0 + 0.014, 2.52, z0 + (n - 1) * dz / 2, M.poche);
    const winds = [M.pale, M.poche, W_.print, M.deep, M.metal, M.panel, M.copper, M.frame, M.pale];
    for (let r = 0; r < rows.length; r++) {
      const y = rows[r];
      rod(V(rx, y, z0 - 0.1), V(rx, y, z0 + n * dz + 0.02), 0.008, M.metal);
      for (const zz of [z0 - 0.1, z0 + n * dz + 0.02]) box(0.17, 0.04, 0.02, X0 + 0.085, y, zz, M.frame);
      for (let i = 0; i < n; i++) {
        const z = z0 + i * dz;
        const isAccent = r === 0 && i === 2;
        spool(rx, y, z, 'z', isAccent ? W_.fil : winds[(i + r * 4) % winds.length], (i + r) % 3 === 0 ? M.pale : M.frame);
      }
    }
    // the accent spool feeds P-1's extruder (world position of the extruder on its top bar)
    const sz = z0 + 2 * dz;
    const ex = V(0.15, 0.625, -0.06).applyMatrix4(xf(-5.5, PT.y, -2.15, Math.PI / 2, PS));
    tube([V(rx + 0.03, rows[0] - 0.07, sz), V(rx + 0.16, rows[0] - 0.02, sz + 0.12), V(ex.x + 0.02, ex.y + 0.2, ex.z - 0.12), V(ex.x, ex.y + 0.07, ex.z), V(ex.x, ex.y + 0.02, ex.z)], 0.0032, W_.fil, phone ? 24 : 48);
  }

  /* ================= BACK BENCH + PEGBOARD ================= */
  const BY = 0.92, BZ = Z0 + 0.4, BX0 = -4.7, BX1 = 2.8;
  {
    const len = BX1 - BX0, cx = (BX0 + BX1) / 2;
    box(len, 0.055, 0.8, cx, BY - 0.0275, BZ, M.panel);                                // solid top
    box(len + 0.01, 0.014, 0.81, cx, BY - 0.002, BZ, M.pale);                          // top skin
    box(len, 0.1, 0.03, cx, BY - 0.1, BZ + 0.38, M.frame);                             // apron
    for (const x of [BX0 + 0.05, -2.2, 0.3, BX1 - 0.05]) for (const dz of [-0.34, 0.34]) box(0.06, BY - 0.06, 0.06, x, (BY - 0.06) / 2, BZ + dz, M.frame);
    box(len - 0.1, 0.03, 0.7, cx, 0.2, BZ, M.panel);
    for (let i = 0; i < 6; i++) { const x = BX0 + 0.55 + i * 1.18; box(0.5, 0.24, 0.4, x, 0.335, BZ - 0.05, i % 2 ? M.pale : M.deep); box(0.16, 0.03, 0.01, x, 0.38, BZ + 0.155, M.poche); }
    // power strip under the pegboard
    box(1.2, 0.05, 0.04, -2.6, BY + 0.12, Z0 + 0.02, M.pale);
    for (let i = 0; i < 6; i++) box(0.05, 0.025, 0.005, -3.1 + i * 0.2, BY + 0.12, Z0 + 0.042, M.poche);
  }
  // pegboard (canvas texture of holes) + black trim
  const PB = { x0: -4.4, x1: 0.6, y0: 1.18, y1: 2.5, z: Z0 + 0.03 };
  {
    const w = PB.x1 - PB.x0, h = PB.y1 - PB.y0, cx = (PB.x0 + PB.x1) / 2, cy = (PB.y0 + PB.y1) / 2;
    box(w, h, 0.012, cx, cy, PB.z, W_.peg);
    box(w + 0.04, 0.025, 0.025, cx, PB.y1 + 0.012, PB.z, M.poche); box(w + 0.04, 0.025, 0.025, cx, PB.y0 - 0.012, PB.z, M.poche);
    box(0.025, h, 0.025, PB.x0 - 0.008, cy, PB.z, M.poche); box(0.025, h, 0.025, PB.x1 + 0.008, cy, PB.z, M.poche);
  }
  const TZ = PB.z + 0.008; // tool back face
  // --- tools on the wall ---
  function wrench(L, x, y, rz = 0) {
    const R = 0.022 * (L / 0.24), hw = 0.0085 * (L / 0.24);
    const g = [];
    g.push(rect(hw * 2, L - 2 * R, 0, 0));
    const ring = new THREE.Shape(); ring.absarc(0, L / 2 - R, R, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.absarc(0, L / 2 - R, R * 0.52, 0, Math.PI * 2, true); ring.holes.push(hole); g.push(ring);
    const s = R * 0.48, c = Math.sqrt(R * R - s * s), cy = -L / 2 + R;
    const open = new THREE.Shape();
    open.moveTo(s, cy - c); open.lineTo(s, cy + 0.15 * R); open.lineTo(-s, cy + 0.15 * R); open.lineTo(-s, cy - c);
    open.absarc(0, cy, R, Math.atan2(-c, -s), Math.atan2(-c, s), true);
    g.push(open);
    for (const sh of g) flat(sh, 0.008, x, y, TZ, M.metal, rz);
  }
  {
    const y0 = 1.88;
    // hammer (head up)
    flat(rect(0.026, 0.3, 0, 0), 0.022, -4.18, y0 - 0.03, TZ, M.deep);
    flat(rect(0.13, 0.034, 0, 0), 0.03, -4.18, y0 + 0.13, TZ, M.poche);
    flat(rect(0.03, 0.08, 0, 0), 0.024, -4.18, y0 - 0.16, TZ + 0.001, M.poche);
    // wrenches, graduated
    [0.3, 0.27, 0.24, 0.21, 0.18].forEach((L, i) => wrench(L, -3.92 + i * 0.075, y0 + 0.02 + (0.3 - L) / 2, 0));
    // pliers x2
    for (const [px, k] of [[-3.42, 1], [-3.22, 0.88]]) {
      const py = y0 + 0.06;
      flat(rect(0.016 * k, 0.2 * k, 0, -0.1 * k), 0.012, px, py, TZ, M.poche, 0.13);
      flat(rect(0.016 * k, 0.2 * k, 0, -0.1 * k), 0.012, px, py, TZ, M.poche, -0.13);
      const jaw = new THREE.Shape(); jaw.moveTo(-0.018 * k, 0); jaw.lineTo(0.018 * k, 0); jaw.lineTo(0.004 * k, 0.08 * k); jaw.lineTo(-0.004 * k, 0.08 * k); jaw.closePath();
      flat(jaw, 0.012, px, py, TZ, M.metal);
      cyl(0.012 * k, 0.016, px, py, TZ + 0.008, M.metal, 'z', 12);
    }
    // screwdriver rack + five drivers
    box(0.42, 0.025, 0.07, -2.78, y0 + 0.17, TZ + 0.035, M.frame);
    for (let i = 0; i < 5; i++) {
      const x = -2.94 + i * 0.08, L = 0.12 + (i % 3) * 0.03;
      cyl(0.013, 0.09, x, y0 + 0.23, TZ + 0.035, i === 2 ? M.deep : M.poche, 'y', 10);
      cyl(0.0035, L, x, y0 + 0.17 - L / 2, TZ + 0.035, M.metal, 'y', 6);
    }
    // calipers
    {
      const cx = -2.32, cy = y0 + 0.02;
      flat(rect(0.02, 0.3, 0, 0), 0.006, cx, cy, TZ, M.metal);
      flat(rect(0.06, 0.016, 0.03, 0.14), 0.006, cx, cy, TZ, M.metal);
      flat(rect(0.06, 0.016, 0.03, 0.06), 0.006, cx, cy, TZ + 0.002, M.metal);
      flat(rect(0.045, 0.07, 0.008, 0.035), 0.012, cx, cy, TZ + 0.004, M.metal);
      flat(rect(0.03, 0.022, 0.008, 0.042), 0.002, cx, cy, TZ + 0.016, M.poche);
    }
    // engineer's square
    flat(rect(0.022, 0.32, 0, 0), 0.004, -2.02, y0 - 0.01, TZ, M.metal);
    flat(rect(0.14, 0.035, 0.06, 0.142), 0.016, -2.02, y0 - 0.01, TZ, M.poche);
    // hacksaw: frame + blade
    { const sx = -1.62, sy = y0 + 0.06;
      flat(rect(0.34, 0.016, 0, 0.09), 0.01, sx, sy, TZ, M.frame);
      flat(rect(0.016, 0.1, -0.162, 0.045), 0.01, sx, sy, TZ, M.frame);
      flat(rect(0.016, 0.1, 0.162, 0.045), 0.01, sx, sy, TZ, M.frame);
      flat(rect(0.33, 0.012, 0, 0.0), 0.004, sx, sy, TZ + 0.003, M.metal);
      flat(rect(0.05, 0.08, 0.19, 0.03), 0.02, sx, sy, TZ, M.poche); }
    // tape measure + utility knife + F-clamps
    cyl(0.035, 0.035, -1.62, y0 - 0.2, TZ + 0.018, M.poche, 'z', 20); cyl(0.022, 0.037, -1.62, y0 - 0.2, TZ + 0.018, M.deep, 'z', 16);
    flat(rect(0.14, 0.025, 0, 0), 0.012, -1.4, y0 - 0.2, TZ, M.deep); flat(rect(0.03, 0.012, 0.085, 0.004), 0.003, -1.4, y0 - 0.2, TZ + 0.004, M.metal);
    for (let i = 0; i < 3; i++) {
      const cx = -1.0 + i * 0.16, cy = y0 - 0.02, L = 0.36 - i * 0.04;
      flat(rect(0.014, L, 0, 0), 0.006, cx, cy, TZ, M.metal);
      flat(rect(0.09, 0.022, 0.04, L / 2 - 0.011), 0.016, cx, cy, TZ, M.poche);
      flat(rect(0.09, 0.022, 0.04, -L / 2 + 0.07), 0.016, cx, cy, TZ, M.poche);
      flat(rect(0.022, 0.08, 0.075, -L / 2 + 0.02), 0.02, cx, cy, TZ, M.deep);
    }
    // a shelf of sanding blocks / glue / spray at the right end of the board
    box(0.6, 0.02, 0.12, 0.15, y0 - 0.33, TZ + 0.06, M.frame);
    for (let i = 0; i < 5; i++) cyl(0.022 - (i % 2) * 0.006, 0.08 + (i % 3) * 0.04, -0.07 + i * 0.1, y0 - 0.32 + 0.04 + (i % 3) * 0.02, TZ + 0.06, i === 1 ? M.poche : M.pale, 'y', 10);
    // a row of hanging parts bins along the bottom of the board
    for (let i = 0; i < 9; i++) {
      const x = -3.7 + i * 0.19, m = i % 4 === 1 ? M.deep : i % 4 === 3 ? M.frame : M.pale;
      box(0.16, 0.1, 0.13, x, 1.33, TZ + 0.065, m);
      box(0.15, 0.012, 0.005, x, 1.37, TZ + 0.132, M.pale);
      box(0.06, 0.03, 0.004, x, 1.33, TZ + 0.133, M.poche);
    }
    // hex-key set (fan)
    box(0.2, 0.025, 0.04, 0.3, y0 + 0.16, TZ + 0.02, M.frame);
    for (let i = 0; i < 6; i++) { const L = 0.16 - i * 0.018, x = 0.22 + i * 0.032; flat(rect(0.008, L, x, y0 + 0.16 - L / 2), 0.008, 0, 0, TZ + 0.012, M.poche); flat(rect(0.03, 0.008, x + 0.011, y0 + 0.16 - L), 0.008, 0, 0, TZ + 0.012, M.poche); }
  }
  // finished-prints shelves to the right of the pegboard
  {
    const sx = 1.75, sw = 1.7;
    for (const y of [1.74, 2.2, 2.66]) { box(sw, 0.025, 0.3, sx, y, Z0 + 0.15, M.pale); box(sw + 0.01, 0.006, 0.305, sx, y - 0.015, Z0 + 0.15, M.poche); }
    for (const x of [sx - sw / 2 + 0.1, sx + sw / 2 - 0.1]) box(0.02, 1.0, 0.03, x, 2.2, Z0 + 0.015, M.frame);
    // shelf 1: twisted shade, probe holder with wheels, a vase
    add(shadeGeo(0.3, phone ? 64 : 96, 22), W_.print).translate(1.15, 1.7525, Z0 + 0.15);
    probeHolder(1.65, 1.7525, Z0 + 0.16, -0.35, 1.1, W_.print, true);
    add(shadeGeo(0.18, phone ? 48 : 72, 18), M.pale).translate(2.05, 1.7525, Z0 + 0.15);
    for (let i = 0; i < 3; i++) cyl(0.035, 0.012, 2.35 + i * 0.07, 1.759 + i * 0.012, Z0 + 0.16, W_.print, 'y', 16);
    // shelf 2: printed duct transition (rect-to-round), gears, boxes
    { const g = new THREE.CylinderGeometry(0.045, 0.085, 0.12, 4, 1, true); g.rotateY(Math.PI / 4); g.translate(1.1, 2.2125 + 0.06, Z0 + 0.15); add(g, W_.print);
      cyl(0.045, 0.04, 1.1, 2.2125 + 0.14, Z0 + 0.15, W_.print, 'y', 16, 0.045, true); }
    for (let i = 0; i < 3; i++) { cyl(0.05 - i * 0.012, 0.018, 1.45 + i * 0.12, 2.2215, Z0 + 0.16, i === 1 ? M.poche : W_.print, 'y', 14); }
    box(0.22, 0.14, 0.2, 2.0, 2.2825, Z0 + 0.15, M.panel); box(0.18, 0.1, 0.2, 2.3, 2.2625, Z0 + 0.15, M.deep);
    // shelf 3: binders + a spare spool
    for (let i = 0; i < 6; i++) box(0.05, 0.26, 0.22, 0.98 + i * 0.055, 2.6725 + 0.13, Z0 + 0.15, i % 3 === 0 ? M.poche : M.pale);
    spool(1.75, 2.6725 + 0.1, Z0 + 0.15, 'z', W_.print, M.frame);
    box(0.3, 0.12, 0.2, 2.3, 2.6725 + 0.06, Z0 + 0.15, M.panel);
  }
  // overhead linear shop lights above the bench
  for (const x of [-3.0, -0.4, 1.9]) {
    box(1.2, 0.045, 0.14, x, 2.95, BZ + 0.08, M.frame);
    box(1.16, 0.004, 0.11, x, 2.926, BZ + 0.08, W_.warm);
    rod(V(x - 0.5, 2.97, BZ + 0.08), V(x - 0.5, H, BZ + 0.08), 0.004, M.frame, 4);
    rod(V(x + 0.5, 2.97, BZ + 0.08), V(x + 0.5, H, BZ + 0.08), 0.004, M.frame, 4);
  }

  /* ---------------- On the bench ---------------- */
  // parts drawer unit (5 x 5 small drawers)
  {
    const cx = -4.32, cz = Z0 + 0.2;
    box(0.5, 0.44, 0.3, cx, BY + 0.22, cz, M.pale);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
      const x = cx - 0.18 + c * 0.12, y = BY + 0.05 + r * 0.083;
      box(0.108, 0.072, 0.006, x, y, cz + 0.152, r === 1 && c === 2 ? M.deep : M.panel);
      box(0.03, 0.008, 0.012, x, y - 0.01, cz + 0.158, M.poche);
    }
  }
  // bench vise bolted at the front edge
  {
    const vx = -3.6, vz = BZ + 0.3, y = BY;
    box(0.16, 0.03, 0.18, vx, y + 0.015, vz - 0.03, M.frame);
    box(0.13, 0.075, 0.12, vx, y + 0.068, vz - 0.06, M.frame);                         // fixed body
    box(0.13, 0.075, 0.07, vx, y + 0.068, vz + 0.07, M.frame);                         // moving jaw
    box(0.075, 0.035, 0.15, vx, y + 0.045, vz + 0.04, M.frame);
    box(0.14, 0.03, 0.012, vx, y + 0.118, vz + 0.004, M.metal); box(0.14, 0.03, 0.012, vx, y + 0.118, vz + 0.03, M.metal);
    cyl(0.007, 0.12, vx, y + 0.06, vz + 0.16, M.metal, 'z', 8);
    cyl(0.005, 0.2, vx, y + 0.06, vz + 0.22, M.metal, 'x', 8);
    for (const sx of [-1, 1]) cyl(0.011, 0.016, vx + sx * 0.105, y + 0.06, vz + 0.22, M.poche, 'x', 10);
    // a probe-holder blank clamped in it
    box(0.04, 0.06, 0.012, vx, y + 0.15, vz + 0.017, W_.print);
  }
  // ultrasonic thickness gauge + probe + couplant + step-wedge
  {
    const gx = -2.85, gz = BZ + 0.06, y = BY;
    const g = new THREE.BoxGeometry(0.09, 0.026, 0.16); g.rotateX(0.12); g.rotateY(0.25); g.translate(gx, y + 0.022, gz); add(g, M.pale);
    const f = new THREE.BoxGeometry(0.094, 0.006, 0.07); f.rotateX(0.12); f.rotateY(0.25); f.translate(gx - 0.007, y + 0.04, gz - 0.025); add(f, M.poche);
    // display (sampled from the screen canvas)
    const sc = quad(0.07, 0.04, UV.gauge, W_.screen); sc.rotateX(-Math.PI / 2 + 0.12); sc.rotateY(0.25); sc.translate(gx - 0.008, y + 0.0445, gz - 0.026);
    for (let i = 0; i < 3; i++) { const k = new THREE.BoxGeometry(0.018, 0.006, 0.012); k.rotateX(0.12); k.rotateY(0.25); k.translate(gx + 0.012 - i * 0.022 + 0.01 * i * 0.25, y + 0.036, gz + 0.04 + i * 0.002); add(k, M.poche); }
    // probe: transducer on a steel step-wedge, cable back to the gauge
    const px = gx + 0.24, pz = gz + 0.08;
    box(0.2, 0.012, 0.06, px, y + 0.006, pz, M.metal); box(0.13, 0.012, 0.06, px + 0.035, y + 0.018, pz, M.metal); box(0.06, 0.012, 0.06, px + 0.07, y + 0.03, pz, M.metal);
    cyl(0.012, 0.035, px - 0.03, y + 0.03, pz, M.poche, 'y', 14);
    cyl(0.007, 0.02, px - 0.03, y + 0.055, pz, M.metal, 'y', 8);
    tube([V(px - 0.03, y + 0.065, pz), V(px - 0.05, y + 0.12, pz - 0.02), V(px - 0.15, y + 0.05, pz - 0.12), V(gx + 0.03, y + 0.02, gz - 0.11), V(gx + 0.02, y + 0.03, gz - 0.085)], 0.003, M.poche, 32);
    cyl(0.022, 0.09, gx + 0.45, y + 0.045, gz - 0.04, M.pale, 'y', 12); cyl(0.008, 0.03, gx + 0.45, y + 0.105, gz - 0.04, M.poche, 'y', 8, 0.004);
  }
  // monitor with the duct drawing, keyboard, mouse, a closed laptop
  const MON = { x: -1.55, y: BY, z: Z0 + 0.22 };
  {
    const { x, y, z } = MON, mw = 0.68, mh = 0.4, tilt = -0.08;
    box(0.22, 0.012, 0.16, x, y + 0.006, z, M.frame);
    box(0.045, 0.24, 0.025, x, y + 0.13, z - 0.03, M.frame);
    const bz = new THREE.BoxGeometry(mw + 0.02, mh + 0.02, 0.022); bz.rotateX(tilt); bz.translate(x, y + 0.27, z); add(bz, M.poche);
    const sc = quad(mw - 0.01, mh - 0.01, UV.mon, W_.screen); sc.rotateX(tilt); sc.translate(x, y + 0.27, z + 0.0115);
    box(0.44, 0.016, 0.14, x, y + 0.008, z + 0.36, M.pale);
    box(0.42, 0.004, 0.12, x, y + 0.017, z + 0.36, M.panel);
    const ms = new THREE.SphereGeometry(0.03, 12, 8); ms.scale(0.8, 0.45, 1.2); ms.translate(x + 0.32, y + 0.01, z + 0.37); add(ms, M.pale);
    // laptop, closed, under the lamp
    box(0.33, 0.018, 0.23, x + 0.7, y + 0.009, z + 0.12, M.metal, 0.2);
    // a printed drawing set + a ruler
    box(0.42, 0.003, 0.3, x - 0.62, y + 0.0015, z + 0.34, M.floor, -0.12); box(0.3, 0.004, 0.03, x - 0.6, y + 0.005, z + 0.42, M.metal, -0.12);
  }
  // articulated desk lamp clamped to the back edge
  {
    const b = V(-0.62, BY, Z0 + 0.12), j1 = V(-0.62, BY + 0.5, Z0 + 0.28), j2 = V(-0.9, BY + 0.62, Z0 + 0.52);
    box(0.06, 0.06, 0.07, b.x, b.y + 0.03, b.z, M.poche);
    rod(b, j1, 0.008, M.poche); rod(j1, j2, 0.008, M.poche);
    cyl(0.013, 0.02, j1.x, j1.y, j1.z, M.pale, 'x', 10);
    const sh = new THREE.CylinderGeometry(0.03, 0.075, 0.11, 18, 1, true); sh.rotateZ(0.4); sh.translate(j2.x - 0.02, j2.y - 0.05, j2.z); add(sh, M.pale);
    const bl = new THREE.CylinderGeometry(0.068, 0.068, 0.004, 18); bl.rotateZ(0.4); bl.translate(j2.x - 0.04, j2.y - 0.098, j2.z); add(bl, W_.warm);
  }
  // calipers on the bench with a small printed part
  { const cx = -0.15, cz = BZ + 0.12;
    box(0.26, 0.004, 0.018, cx, BY + 0.002, cz, M.metal, 0.3); box(0.06, 0.012, 0.04, cx + 0.02, BY + 0.006, cz + 0.01, M.metal, 0.3);
    box(0.022, 0.004, 0.06, cx - 0.12, BY + 0.003, cz + 0.06, M.metal, 0.3);
    probeHolder(cx + 0.25, BY, cz - 0.05, 0.9, 0.9); }
  // bench drill press
  {
    const x = 1.45, z = Z0 + 0.3, y = BY;
    box(0.28, 0.035, 0.36, x, y + 0.0175, z, M.frame);
    cyl(0.026, 0.72, x, y + 0.36, z - 0.11, M.metal, 'y', 14);
    box(0.2, 0.02, 0.18, x, y + 0.28, z + 0.05, M.frame); box(0.06, 0.05, 0.08, x, y + 0.27, z - 0.06, M.frame);
    box(0.17, 0.16, 0.32, x, y + 0.62, z, M.pale);                                       // head
    box(0.18, 0.06, 0.36, x, y + 0.73, z - 0.01, M.pale);                                 // belt cover
    cyl(0.06, 0.18, x, y + 0.66, z - 0.24, M.poche, 'y', 16);                              // motor
    cyl(0.02, 0.07, x, y + 0.5, z + 0.08, M.metal, 'y', 12);                               // quill
    cyl(0.004, 0.06, x, y + 0.44, z + 0.08, M.metal, 'y', 12, 0.016);                      // chuck
    cyl(0.0025, 0.07, x, y + 0.38, z + 0.08, M.metal, 'y', 6);                             // bit
    for (let i = 0; i < 3; i++) { const a = 0.6 + i * (Math.PI * 2 / 3); const p0 = V(x + 0.09, y + 0.6, z + 0.02); const p1 = p0.clone().add(V(0.0, Math.sin(a) * 0.12, Math.cos(a) * 0.12)); rod(p0, p1, 0.005, M.metal); add(new THREE.SphereGeometry(0.012, 8, 6).translate(p1.x, p1.y, p1.z), M.poche); }
    cyl(0.02, 0.025, x + 0.085, y + 0.6, z + 0.02, M.poche, 'x', 12);
    box(0.004, 0.02, 0.02, x + 0.0875, y + 0.66, z + 0.15, W_.led);                       // power indicator
  }
  // a cup of pens/drivers + a parts tray
  cyl(0.04, 0.11, 2.3, BY + 0.055, Z0 + 0.25, M.poche, 'y', 14);
  for (let i = 0; i < 5; i++) rod(V(2.3 + (i - 2) * 0.012, BY + 0.06, Z0 + 0.25), V(2.3 + (i - 2) * 0.03, BY + 0.2, Z0 + 0.25 + (i % 2) * 0.02), 0.005, i % 2 ? M.pale : M.deep, 6);
  box(0.3, 0.03, 0.2, 2.45, BY + 0.015, BZ + 0.15, M.deep); for (let i = 0; i < 5; i++) cyl(0.012, 0.012, 2.35 + i * 0.05, BY + 0.036, BZ + 0.15 + (i % 2) * 0.04, M.metal, 'y', 6);

  // shop stool
  {
    const sx = -1.6, sz = -3.15;
    cyl(0.19, 0.05, sx, 0.68, sz, M.poche, 'y', 22);
    cyl(0.17, 0.012, sx, 0.65, sz, M.frame, 'y', 18);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; rod(V(sx + Math.cos(a) * 0.1, 0.65, sz + Math.sin(a) * 0.1), V(sx + Math.cos(a) * 0.24, 0.0, sz + Math.sin(a) * 0.24), 0.012, M.metal); }
    const ring = new THREE.TorusGeometry(0.19, 0.008, 6, 24); ring.rotateX(Math.PI / 2); ring.translate(sx, 0.24, sz); add(ring, M.metal);
  }
  // rolling tool chest at the bench's right end
  {
    const cx = 3.3, cz = Z0 + 0.3, y = 0.07;
    box(0.78, 0.95, 0.5, cx, y + 0.475, cz, M.poche);
    for (let i = 0; i < 6; i++) { const h = i < 3 ? 0.09 : 0.16, yy = y + 0.9 - (i < 3 ? 0.07 + i * 0.105 : 0.38 + (i - 3) * 0.18); box(0.72, h, 0.01, cx, yy, cz + 0.252, M.frame); box(0.5, 0.012, 0.02, cx, yy + h / 2 - 0.02, cz + 0.262, M.metal); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.035, 0.03, cx + sx * 0.33, 0.035, cz + sz * 0.19, M.frame, 'x', 12);
    box(0.8, 0.02, 0.52, cx, y + 0.96, cz, M.pale);
    box(0.36, 0.1, 0.24, cx - 0.1, y + 1.02, cz, M.deep); box(0.1, 0.05, 0.1, cx + 0.25, y + 0.995, cz, M.pale);
  }

  /* ================= ASSEMBLY TABLE + 3D-SCAN TURNTABLE ================= */
  const AT = { x: -2.5, z: -0.35, y: 0.9 };
  {
    box(2.0, 0.05, 1.0, AT.x, AT.y - 0.025, AT.z, M.pale);
    box(2.01, 0.012, 1.01, AT.x, AT.y - 0.056, AT.z, M.poche);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, AT.y - 0.06, 0.05, AT.x + sx * 0.94, (AT.y - 0.06) / 2, AT.z + sz * 0.44, M.frame);
    box(1.9, 0.03, 0.03, AT.x, 0.15, AT.z - 0.44, M.frame); box(1.9, 0.03, 0.03, AT.x, 0.15, AT.z + 0.44, M.frame);
    // cutting mat + a large printed duct elbow (HVAC fitting mock-up) + drawings
    box(0.9, 0.004, 0.6, AT.x + 0.45, AT.y + 0.002, AT.z + 0.05, M.deep);
    {
      const r0 = 0.12, segs = 4;
      // a printed duct elbow (smooth bend, hollow) with flanged ends: an HVAC fitting mock-up
      const r1 = 0.07, ox = AT.x + 0.72, oy = AT.y + 0.012, oz = AT.z + 0.1;
      const arc = new THREE.Curve(); arc.getPoint = (u, out = V()) => out.set(Math.cos(u * Math.PI / 2) * r0 * 1.4 - r0 * 1.4, Math.sin(u * Math.PI / 2) * r0 * 1.4, 0);
      const eg = new THREE.TubeGeometry(arc, phone ? 10 : 18, r1, SEG + 4, false); eg.rotateY(0.5); eg.translate(ox, oy, oz); add(eg, M.pipe || W_.print);
      for (const [px, py, rz] of [[0, 0, 0], [-r0 * 1.4, r0 * 1.4, Math.PI / 2]]) {
        const f = new THREE.TorusGeometry(r1 + 0.004, 0.01, 6, SEG + 4); f.rotateX(Math.PI / 2); f.rotateZ(rz); f.translate(px, py, 0); f.rotateY(0.5); f.translate(ox, oy, oz); add(f, W_.print);
      }
    }
    box(0.3, 0.003, 0.42, AT.x - 0.55, AT.y + 0.0015, AT.z + 0.15, M.floor, 0.18);
    box(0.3, 0.003, 0.42, AT.x - 0.5, AT.y + 0.0045, AT.z + 0.2, M.floor, 0.32);
    // turntable base + scanner on a short tripod
    cyl(0.13, 0.03, AT.x - 0.1, AT.y + 0.015, AT.z - 0.15, M.poche, 'y', 24);
    const tp = V(AT.x + 0.38, AT.y, AT.z - 0.35);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; rod(V(tp.x, tp.y + 0.2, tp.z), V(tp.x + Math.cos(a) * 0.09, tp.y, tp.z + Math.sin(a) * 0.09), 0.005, M.frame, 6); }
    box(0.06, 0.05, 0.22, tp.x, tp.y + 0.24, tp.z, M.pale, Math.atan2(0.2, -0.48) + Math.PI / 2);
    cyl(0.012, 0.012, tp.x - 0.027, tp.y + 0.24, tp.z + 0.012, M.poche, 'x', 10);
  }
  const turn = new THREE.Group(); turn.position.set(AT.x - 0.1, AT.y + 0.03, AT.z - 0.15); group.add(turn);
  part(turn, () => { cyl(0.12, 0.012, 0, 0.006, 0, M.frame, 'y', 28); probeHolder(0, 0.012, 0, 0, 1.25, W_.print, true); });
  turn.children.forEach((m) => { m.castShadow = false; });
  // laser fan from the scanner to a vertical stripe on the part
  const laser = new THREE.Group(); group.add(laser);
  {
    const src = V(AT.x + 0.34, AT.y + 0.24, AT.z - 0.33), tgt = V(AT.x - 0.1, AT.y, AT.z - 0.15);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([src.x, src.y, src.z, tgt.x, tgt.y + 0.015, tgt.z, tgt.x, tgt.y + 0.11, tgt.z], 3));
    own(g);
    const fan = new THREE.Mesh(g, W_.laser); laser.add(fan);
    const line = new THREE.Mesh(own(new THREE.BoxGeometry(0.003, 0.095, 0.16)), W_.glow);
    line.position.set(tgt.x + 0.0, tgt.y + 0.062, tgt.z); line.rotation.y = Math.atan2(src.x - tgt.x, src.z - tgt.z) + Math.PI / 2; line.scale.set(1, 1, 0.9);
    laser.add(line);
    laser.visible = !phone;
  }

  /* ================= RIGHT: low storage along the low wall + shop vac ================= */
  {
    const sx = 5.62, sz = -1.0, len = 3.6;
    box(0.5, 0.03, len, sx, 0.82, sz, M.pale); box(0.5, 0.03, len, sx, 0.42, sz, M.pale); box(0.5, 0.03, len, sx, 0.04, sz, M.pale);
    for (const dz of [-len / 2, 0, len / 2]) box(0.5, 0.82, 0.03, sx, 0.43, sz + dz, M.frame);
    for (let i = 0; i < 6; i++) for (let r = 0; r < 2; r++) { const z = sz - len / 2 + 0.33 + i * 0.585; const h = 0.26; box(0.42, h, 0.46, sx - 0.02, 0.055 + r * 0.38 + h / 2 + 0.005, z, (i + r) % 3 === 0 ? M.deep : M.panel); box(0.02, 0.06, 0.16, sx - 0.24, 0.055 + r * 0.38 + h * 0.7, z, M.poche); }
    // printed parts drying on top
    for (let i = 0; i < 4; i++) probeHolder(sx, 0.835, sz - 1.2 + i * 0.32, i * 0.7, 0.85, i === 2 ? M.pale : W_.print);
  }
  { const vx = -4.4, vz = 1.9;
    cyl(0.2, 0.42, vx, 0.27, vz, M.frame, 'y', 22); cyl(0.21, 0.1, vx, 0.53, vz, M.pale, 'y', 22, 0.17);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3; cyl(0.025, 0.04, vx + Math.cos(a) * 0.17, 0.03, vz + Math.sin(a) * 0.17, M.poche, 'y', 8); }
    tube([V(vx + 0.15, 0.45, vz), V(vx + 0.45, 0.4, vz + 0.1), V(vx + 0.6, 0.06, vz - 0.2), V(vx + 0.3, 0.04, vz - 0.6)], 0.022, M.poche, 24); }

  /* ---------------- Merge the static model ---------------- */
  flush(bins, group);
  bins = new Map();

  /* ---------------- LEDs: one steady set, one blinking set (already in bins above via materials) ---------------- */

  /* ---------------- Tags, views ---------------- */
  const tags = [
    { k: 'P-1', t: '3D printer · ARC 40M holder', p: V(-5.55, PT.y + 0.8, -2.15) },
    { k: 'P-2', t: 'CoreXY · printed shade', p: V(P2.x, PT.y + 1.02, P2.z) },
    { k: 'F-1', t: 'Filament rack', p: V(X0 + 0.15, 2.45, -2.6) },
    { k: 'ESP', t: 'Duct calculator · CAD', p: V(MON.x, BY + 0.5, MON.z) },
    { k: 'UT-1', t: 'Thickness gauge', p: V(-2.85, BY + 0.08, BZ + 0.06) },
    { k: 'R/E', t: 'Reverse-engineered · probe holder', p: V(AT.x - 0.1, AT.y + 0.2, AT.z - 0.15) },
  ];
  const view = { pos: V(1.6, 3.4, 2.9), target: V(-2.9, 0.9, -2.4) };
  const viewPhone = { pos: V(-3.0, 3.5, 2.2), target: V(-5.5, 0.72, -3.0) };

  /* ---------------- Animation ---------------- */
  const T1 = 44, T2 = 56;
  const tmp = { x: 0, z: 0 };
  function alongU(f) {
    const P = P1.path, s = f * P.L;
    let i = 1; while (i < P.cum.length - 1 && P.cum[i] < s) i++;
    const a = P.pts[i - 1], b = P.pts[i], k = (s - P.cum[i - 1]) / (P.cum[i] - P.cum[i - 1] || 1);
    tmp.x = a[0] + (b[0] - a[0]) * k; tmp.z = a[1] + (b[1] - a[1]) * k; return tmp;
  }
  let lastK = -1, frame = 0;
  function update(t, dt = 0.016, k = 1) {
    if (k <= 0.001 && lastK <= 0.001) return;
    lastK = k;
    frame++;
    if (phone && frame % 2 && k < 0.999) return; // half rate while passing through on phones

    // hot-end glow + LEDs
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
    W_.glow.color.copy(ACCENT).multiplyScalar(0.62 + 0.38 * pulse);
    W_.blink.color.copy(ACCENT).multiplyScalar(Math.sin(t * 4.2) > 0.2 ? 1 : 0.18);

    // P-1: layer-by-layer U frame
    {
      const ph = (t % T1) / T1, NL = 24;
      const g = P1;
      if (ph < 0.88) {
        const p = ph / 0.88, L = Math.floor(p * NL), f = p * NL - L;
        const hgt = (L / NL) * g.UH;
        g.print.visible = L > 0; g.print.scale.y = Math.max(0.001, L / NL);
        const q = alongU(f);
        g.head.position.x = q.x;
        g.bed.position.z = -q.z;
        g.gantry.position.y = 0.083 + hgt + (1 / NL) * g.UH;
      } else { // done: park the head, present the bed
        const e = Math.min(1, (ph - 0.88) / 0.04);
        g.print.visible = true; g.print.scale.y = 1;
        g.head.position.x = THREE.MathUtils.lerp(g.head.position.x, 0.17, e);
        g.bed.position.z = THREE.MathUtils.lerp(g.bed.position.z, 0.08, e);
        g.gantry.position.y = THREE.MathUtils.lerp(g.gantry.position.y, 0.083 + g.UH + 0.06, e);
      }
    }
    // P-2: vase-mode spiral; bed drops as the shade grows
    {
      const ph = (t % T2) / T2, s = P2parts.SH, HT = 0.62 * s * 0.985;
      const p = Math.min(1, ph / 0.9), hgt = p * HT;
      cut.value = hgt;
      P2parts.shade.visible = hgt > 0.002;
      const a = t * (phone ? 4.5 : 6.0);
      const r = shadeR(s, Math.min(hgt, HT), a);
      const B = P2parts.NOZ - hgt;
      P2parts.bedG.position.y = B;
      if (ph < 0.9) {
        P2parts.head.position.x = Math.cos(a) * r; P2parts.beam.position.z = Math.sin(a) * r;
        P2parts.ring.visible = hgt > 0.004;
        P2parts.ring.position.y = hgt; { const R0 = shadeR(s, hgt, 0) * 0.985; P2parts.ring.scale.set(R0, R0, 0.12); }
      } else {
        P2parts.ring.visible = false;
        P2parts.head.position.x = THREE.MathUtils.lerp(P2parts.head.position.x, 0.2, 0.05);
        P2parts.beam.position.z = THREE.MathUtils.lerp(P2parts.beam.position.z, 0.2, 0.05);
      }
    }
    // turntable + scanner laser
    turn.rotation.y = t * 0.5;
    if (!phone) W_.laser.opacity = 0.2 + 0.08 * Math.sin(t * 9.0);
  }
  update(12.5, 0, 1); // a pleasant mid-print first frame

  function dispose() {
    for (const d of disposables) d.dispose && d.dispose();
    group.removeFromParent();
  }

  return { group, size: { w: W, d: D, h: H }, tags, view, viewPhone, update, dispose };

  /* ================= Canvas drawings ================= */
  // One 1024² canvas: the monitor's duct drawing (top 1024x640) + the thickness gauge display.
  function drawScreens() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
    const g = c.getContext('2d');
    const A = '#' + ACCENT.getHexString();
    g.fillStyle = '#12151b'; g.fillRect(0, 0, 1024, 1024);
    // --- monitor (0,0)-(1024,600) ---
    g.fillStyle = '#1d222b'; g.fillRect(0, 0, 1024, 44);
    g.fillStyle = A; g.beginPath(); g.arc(26, 22, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c9c3b8'; g.font = '600 22px system-ui, sans-serif'; g.fillText('esp_calc.py  —  supply run B  ·  plan', 46, 30);
    g.fillStyle = '#7d8694'; g.font = '20px system-ui, sans-serif'; g.fillText('ESP', 960, 30);
    // grid
    g.strokeStyle = 'rgba(200,190,175,0.07)'; g.lineWidth = 1;
    for (let x = 0; x < 700; x += 32) { g.beginPath(); g.moveTo(x, 44); g.lineTo(x, 600); g.stroke(); }
    for (let y = 44; y < 600; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(700, y); g.stroke(); }
    // duct plan: double-line ducts
    const duct = (x0, y0, x1, y1, w) => {
      g.strokeStyle = '#e8e2d6'; g.lineWidth = 3;
      if (y0 === y1) { g.beginPath(); g.moveTo(x0, y0 - w / 2); g.lineTo(x1, y1 - w / 2); g.moveTo(x0, y0 + w / 2); g.lineTo(x1, y1 + w / 2); g.stroke(); }
      else { g.beginPath(); g.moveTo(x0 - w / 2, y0); g.lineTo(x1 - w / 2, y1); g.moveTo(x0 + w / 2, y0); g.lineTo(x1 + w / 2, y1); g.stroke(); }
    };
    g.fillStyle = 'rgba(232,226,214,0.08)';
    g.fillRect(40, 150, 140, 120); g.strokeStyle = '#e8e2d6'; g.lineWidth = 3; g.strokeRect(40, 150, 140, 120);
    g.fillStyle = '#c9c3b8'; g.font = '600 22px system-ui, sans-serif'; g.fillText('AHU-1', 74, 218);
    duct(180, 210, 420, 210, 70); duct(420, 210, 640, 210, 52);
    duct(300, 245, 300, 440, 40); duct(520, 236, 520, 470, 34); duct(640, 210, 640, 380, 40);
    for (const [x, y] of [[300, 470], [520, 500], [640, 410]]) { g.strokeStyle = '#e8e2d6'; g.lineWidth = 3; g.strokeRect(x - 28, y - 28, 56, 56); g.beginPath(); g.moveTo(x - 28, y - 28); g.lineTo(x + 28, y + 28); g.moveTo(x + 28, y - 28); g.lineTo(x - 28, y + 28); g.stroke(); }
    // critical path in accent
    g.strokeStyle = A; g.lineWidth = 5; g.setLineDash([16, 10]);
    g.beginPath(); g.moveTo(180, 210); g.lineTo(640, 210); g.lineTo(640, 410); g.stroke(); g.setLineDash([]);
    g.fillStyle = A; for (const [x, y] of [[180, 210], [420, 210], [640, 210], [640, 410]]) { g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); }
    // dimensions
    g.fillStyle = '#9aa2ad'; g.font = '19px system-ui, sans-serif';
    g.fillText('600×400', 250, 160); g.fillText('450×300', 470, 172); g.fillText('Ø250', 316, 360); g.fillText('Ø200', 536, 360); g.fillText('Ø250', 656, 300);
    g.strokeStyle = '#6f7885'; g.lineWidth = 2; g.beginPath(); g.moveTo(180, 120); g.lineTo(640, 120); g.moveTo(180, 110); g.lineTo(180, 130); g.moveTo(640, 110); g.lineTo(640, 130); g.stroke();
    g.fillText('L = 14.2 m', 370, 110);
    // right: results table
    g.fillStyle = '#181c23'; g.fillRect(700, 44, 324, 556);
    g.fillStyle = '#c9c3b8'; g.font = '600 24px system-ui, sans-serif'; g.fillText('Pressure loss', 724, 92);
    g.font = '20px ui-monospace, monospace';
    const rows = [['AHU → A', '38'], ['A → B', '61'], ['B → C', '47'], ['Elbow ×3', '54'], ['Diffuser', '25'], ['Filter', '87']];
    rows.forEach(([a, b], i) => { const y = 136 + i * 40; g.fillStyle = '#9aa2ad'; g.fillText(a, 724, y); g.fillStyle = '#e8e2d6'; g.fillText(b + ' Pa', 920, y); g.fillStyle = 'rgba(232,226,214,0.12)'; g.fillRect(724, y + 12, 276, 2); });
    // bar chart
    rows.forEach(([, b], i) => { g.fillStyle = i === 5 ? A : '#5b6370'; const h = +b * 1.3; g.fillRect(730 + i * 44, 520 - h, 28, h); });
    g.fillStyle = A; g.font = '700 30px system-ui, sans-serif'; g.fillText('ESP 312 Pa', 724, 580);
    // --- thickness gauge display (0,700)-(256,846) ---
    g.fillStyle = '#0d1013'; g.fillRect(0, 700, 256, 146);
    g.fillStyle = A; g.font = '700 64px ui-monospace, monospace'; g.fillText('12.7', 18, 790);
    g.fillStyle = '#9aa2ad'; g.font = '600 24px system-ui, sans-serif'; g.fillText('mm', 180, 790); g.fillText('STEEL  5920', 18, 830);
    return c;
  }
  function drawPegboard() {
    const cw = 2048, ch = Math.round(2048 * 1.32 / 5.0);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    g.fillStyle = '#d9d3c7'; g.fillRect(0, 0, cw, ch);
    const step = cw / (5.0 / 0.0254 / 1.0); // one hole per inch
    g.fillStyle = 'rgba(55,48,40,0.55)';
    for (let y = step / 2; y < ch; y += step) for (let x = step / 2; x < cw; x += step) { g.beginPath(); g.arc(x, y, step * 0.17, 0, Math.PI * 2); g.fill(); }
    return c;
  }
}

// UV sub-rectangles in the shared screen canvas (v is flipped: canvas top = v 1)
const UV = {
  mon: [0, 1 - 600 / 1024, 1, 1],
  gauge: [0, 1 - 846 / 1024, 256 / 1024, 1 - 700 / 1024],
};

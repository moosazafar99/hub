/* SYSTEMS — a procedural, scroll-driven cutaway of a building's mechanical systems.
   Everything here is built in code: slab, walls, air-handling unit, ducts, pipes,
   hot-water plant, controls, rooms, furniture, a printed lamp shade and the trees outside.
   The maker's workshop wing (printers, tools, bench) is built in workshop.js.
   Stations: 0 hero · 1 workshop (Engineering) · 2 air handler + boiler plant (Experience)
             · 3 the room with the lamp (Design & Making) · 4 overview (Contact). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildWorkshop } from './workshop.js?v=1.7.0';

const root = document.documentElement;
const params = new URLSearchParams(location.search);
const STILL = params.has('still') ? Math.max(0, Math.min(4, +params.get('still') || 0)) : null;
const PHONE = matchMedia('(max-width: 760px)').matches ||
  (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820);

if (!root.classList.contains('static') || STILL !== null) start();

function start() {
  const canvas = document.getElementById('gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: STILL !== null });
  } catch (e) {
    window.SYS && window.SYS.goStatic();
    return;
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); window.SYS && window.SYS.goStatic(); });

  const DPR_CAP = PHONE ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const BG = new THREE.Color('#0c0f14');
  const scene = new THREE.Scene();
  scene.background = BG;
  scene.fog = new THREE.Fog(BG, 80, 175);

  const camera = new THREE.PerspectiveCamera(PHONE ? 42 : 34, 1, 0.5, 400);

  /* ---------------- Light: a warm key, a cool sky, a soft rim ---------------- */
  const hemi = new THREE.HemisphereLight('#dfe7f3', '#2b2420', 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffeedd', 2.6);
  sun.position.set(-26, 42, 30);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(PHONE ? 1024 : 2048, PHONE ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -42; sc.right = 40; sc.top = 28; sc.bottom = -28; sc.near = 10; sc.far = 110;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#9db4dc', 0.7);
  rim.position.set(30, 18, -30);
  scene.add(rim);

  /* ---------------- Materials ---------------- */
  const std = (c, r = 0.9, m = 0, extra = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, extra));
  const M = {
    pale: std('#ebe7df'),
    panel: std('#d8d2c6'),
    deep: std('#a9a194'),
    floor: std('#e4dfd5', 0.95),
    concrete: std('#cbc4b8', 0.95),
    poche: std('#22252b', 0.75),
    frame: std('#2f333a', 0.6),
    metal: std('#9c958a', 0.5, 0.25),
    copper: std('#b98f6d', 0.45, 0.35),
    tree: std('#a9adb1', 0.95, 0, { flatShading: true }),
    pipe: std('#ece8e0', 0.8, 0, { side: THREE.DoubleSide }),
    pipeIn: std('#8d867b', 0.9, 0, { side: THREE.DoubleSide }),
  };
  const ACCENT = new THREE.Color('#e2bd72');

  /* ---------------- Geometry bins (merged per material) ---------------- */
  const bins = new Map();
  const add = (g, mat) => { if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(g); return g; };
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  function box(w, h, d, x, y, z, mat, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return add(g, mat);
  }
  /* local X→a, Y→d (run), Z→o (open side); a = d × o */
  function orient(g, d, o, pos) {
    const a = new THREE.Vector3().crossVectors(d, o).normalize();
    g.applyMatrix4(new THREE.Matrix4().makeBasis(a, d, o).setPosition(pos));
    return g;
  }
  const UP = V(0, 1, 0), FRONT = V(0, 0, 1);
  const openFor = (d) => (Math.abs(d.y) > 0.9 ? FRONT : UP);

  /* Cutaway duct: floor + two cheeks, open on top (or to the front when vertical) */
  function duct(pts, w, h, { flanges = true, cap = true } = {}) {
    const t = 0.05;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const d = p1.clone().sub(p0); const len = d.length(); d.normalize();
      const o = openFor(d);
      const e0 = i > 0 ? w / 2 : 0, e1 = i < pts.length - 2 ? w / 2 : 0;
      const L = len + e0 + e1;
      const mid = p0.clone().addScaledVector(d, (len + e1 - e0) / 2);
      add(orient(new THREE.BoxGeometry(w + 2 * t, L, t).translate(0, 0, -h / 2), d, o, mid), M.deep);
      add(orient(new THREE.BoxGeometry(t, L, h).translate(-w / 2 - t / 2, 0, 0), d, o, mid), M.pale);
      add(orient(new THREE.BoxGeometry(t, L, h).translate(w / 2 + t / 2, 0, 0), d, o, mid), M.pale);
      if (cap) {
        add(orient(new THREE.BoxGeometry(t + 0.012, L, 0.025).translate(-w / 2 - t / 2, 0, h / 2), d, o, mid), M.poche);
        add(orient(new THREE.BoxGeometry(t + 0.012, L, 0.025).translate(w / 2 + t / 2, 0, h / 2), d, o, mid), M.poche);
      }
      if (flanges && len > 2.2) {
        const n = Math.floor(len / 2.6);
        for (let k = 1; k <= n; k++) {
          const c = p0.clone().addScaledVector(d, (k * len) / (n + 1));
          const f = 0.06;
          add(orient(new THREE.BoxGeometry(w + 2 * t + 2 * f, 0.07, f).translate(0, 0, -h / 2 - t / 2 - f / 2), d, o, c), M.frame);
          add(orient(new THREE.BoxGeometry(f, 0.07, h + f).translate(-w / 2 - t - f / 2, 0, -f / 2), d, o, c), M.frame);
          add(orient(new THREE.BoxGeometry(f, 0.07, h + f).translate(w / 2 + t + f / 2, 0, -f / 2), d, o, c), M.frame);
        }
      }
    }
  }

  /* Cutaway pipe: half-shell (open on top / to the front), cut edges in poché */
  function pipe(pts, r, { cap = true } = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const d = p1.clone().sub(p0); const len = d.length(); d.normalize();
      const o = openFor(d);
      const e0 = i > 0 ? r : 0, e1 = i < pts.length - 2 ? r : 0;
      const L = len + e0 + e1;
      const mid = p0.clone().addScaledVector(d, (len + e1 - e0) / 2);
      add(orient(new THREE.CylinderGeometry(r, r, L, 16, 1, true, Math.PI / 2, Math.PI), d, o, mid), M.pipe);
      add(orient(new THREE.CylinderGeometry(r * 0.86, r * 0.86, L, 12, 1, true, Math.PI / 2, Math.PI), d, o, mid), M.pipeIn);
      if (cap) {
        add(orient(new THREE.BoxGeometry(r * 0.2, L, 0.02).translate(-r * 0.93, 0, 0), d, o, mid), M.poche);
        add(orient(new THREE.BoxGeometry(r * 0.2, L, 0.02).translate(r * 0.93, 0, 0), d, o, mid), M.poche);
      }
    }
  }

  function cyl(r, h, x, y, z, mat, axis = 'y', seg = 24, open = false) {
    const g = new THREE.CylinderGeometry(r, r, h, seg, 1, open);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    return add(g, mat);
  }

  /* Wall with a charcoal cut on top, like a section drawing */
  function wall(x0, z0, x1, z1, h, t = 0.3) {
    const w = Math.abs(x1 - x0) || t, d = Math.abs(z1 - z0) || t;
    box(w, h, d, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, M.pale);
    box(w + 0.01, 0.03, d + 0.01, (x0 + x1) / 2, h + 0.015, (z0 + z1) / 2, M.poche);
  }

  /* ---------------- The model ---------------- */
  // ground + blueprint grid
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), std('#11151c', 1));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62; ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(240, 120, '#2a3446', '#1a212c');
  grid.position.y = -0.6; grid.material.transparent = true; grid.material.opacity = 0.55; grid.material.depthWrite = false;
  scene.add(grid);

  // slab (cut edges dark)
  // floor finish: a faint 1.2 m tile grid, drawn once into a canvas
  const floorTop = (() => {
    const cw = 2048, ch = Math.round(2048 * 18.6 / 44.6);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    g.fillStyle = '#e4dfd5'; g.fillRect(0, 0, cw, ch);
    const px = cw / 44.6;
    g.strokeStyle = 'rgba(60,50,40,0.10)'; g.lineWidth = 1.5;
    for (let x = 0.3; x < 44.6; x += 1.2) { g.beginPath(); g.moveTo(x * px, 0); g.lineTo(x * px, ch); g.stroke(); }
    for (let z = 0.3; z < 18.6; z += 1.2) { g.beginPath(); g.moveTo(0, z * px); g.lineTo(cw, z * px); g.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return std('#ffffff', 0.95, 0, { map: tex });
  })();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(44.6, 0.6, 18.6), [M.poche, M.poche, floorTop, M.poche, M.poche, M.poche]);
  slab.position.y = -0.3; slab.receiveShadow = true; slab.castShadow = true;
  scene.add(slab);
  box(16, 0.02, 18, -14.2, 0.01, 0, M.concrete); // mechanical-room floor

  /* --- The workshop wing: west of the plant room, front half (the louvre still breathes behind it) --- */
  const WING = { x0: -34.85, x1: -22.3, z0: -0.3, z1: 9.3 };
  const WC = V(-28.45, 0, 4.5);           // where the workshop group sits
  {
    const ws = new THREE.Mesh(new THREE.BoxGeometry(WING.x1 - WING.x0, 0.6, WING.z1 - WING.z0), [M.poche, M.poche, M.concrete, M.poche, M.poche, M.poche]);
    ws.position.set((WING.x0 + WING.x1) / 2, -0.3, (WING.z0 + WING.z1) / 2); ws.receiveShadow = true; ws.castShadow = true;
    scene.add(ws);
    // (the wing's own walls come with workshop.js: back, west, and a low wall toward the plant room)
  }

  // envelope + partitions
  wall(-22, -9.15, 22, -9.15, 4.4);                     // back wall
  // left wall with outside-air opening (z -4.6…-2.4, y 0.5…2.6)
  box(0.3, 4.4, 4.4, -22.15, 2.2, -6.8, M.pale); box(0.3, 4.4, 2.4, -22.15, 2.2, -1.2, M.pale);
  box(0.3, 0.5, 2.2, -22.15, 0.25, -3.5, M.pale); box(0.3, 1.8, 2.2, -22.15, 3.5, -3.5, M.pale);
  box(0.31, 0.03, 9.15, -22.15, 4.415, -4.575, M.poche);
  // toward the workshop wing the outside wall stops: the wing's own low wall takes over
  for (let k = 0; k < 7; k++) box(0.5, 0.05, 2.2, -22.1, 0.72 + k * 0.29, -3.5, M.frame, 0); // louver blades
  wall(22.15, -9, 22.15, 9, 1.0);                        // low right parapet
  // mechanical-room partition with a door
  wall(-6, -9, -6, 5.6, 1.6, 0.2); wall(-6, 7.2, -6, 9, 1.6, 0.2);
  // office partitions (open to the front)
  wall(4, -9, 4, 2.5, 1.6, 0.16); wall(12, -9, 12, 2.5, 1.6, 0.16);
  // a glazed front edge: thin mullions + sill (keeps the cutaway readable)
  for (let x = -5; x <= 21; x += 2.6) box(0.06, 0.9, 0.06, x, 0.45, 8.95, M.frame);
  box(27, 0.05, 0.08, 8, 0.9, 8.95, M.frame);

  /* --- AHU-1: intake → mixing → filter → coil → fan → discharge --- */
  const AX0 = -21.6, AX1 = -9.5, AZ = -3.5, AW = 2.6, AH = 2.6, AY0 = 0.25;
  const AL = AX1 - AX0, AXc = (AX0 + AX1) / 2;
  box(AL + 0.2, 0.25, AW + 0.3, AXc, 0.125, AZ, M.frame);                       // base rail
  box(AL + 0.6, 0.12, AW + 0.9, AXc, 0.06, AZ, M.concrete);                      // housekeeping pad
  box(AL, 0.05, AW, AXc, AY0 + 0.025, AZ, M.panel);                              // floor panel
  box(AL, AH, 0.06, AXc, AY0 + AH / 2, AZ - AW / 2, M.panel);                    // back panel
  box(AL, 0.06, 0.75, AXc, AY0 + AH, AZ - AW / 2 + 0.375, M.panel);              // partial roof
  box(AL, 0.03, 0.04, AXc, AY0 + AH + 0.03, AZ - AW / 2 + 0.75, M.poche);         // its cut edge
  box(0.06, AH, AW, AX0, AY0 + AH / 2, AZ, M.panel);                             // intake end (with opening frame below)
  for (const x of [AX0, -19.4, -17.7, -16.3, -14.4, -11.4, AX1]) {
    box(0.09, AH, 0.09, x, AY0 + AH / 2, AZ + AW / 2, M.frame);
    box(0.09, AH, 0.09, x, AY0 + AH / 2, AZ - AW / 2, M.frame);
    box(0.09, 0.09, AW, x, AY0 + AH, AZ, M.frame);
  }
  box(AL, 0.08, 0.08, AXc, AY0 + AH, AZ + AW / 2, M.frame);
  box(AL, 0.08, 0.08, AXc, AY0 + 0.04, AZ + AW / 2, M.frame);
  // intake opening in the end panel (dark)
  box(0.07, 1.9, 2.1, AX0 + 0.01, 1.45, AZ, M.poche);
  // mixing-box dampers under the return drop
  for (let k = 0; k < 6; k++) { const g = new THREE.BoxGeometry(0.28, 0.03, 1.1); g.rotateZ(0.6); g.translate(-20.75 + k * 0.28, AY0 + AH - 0.15, AZ); add(g, M.metal); }
  // filter bank: pleats
  {
    const n = 18, x = -17.0;
    for (let k = 0; k < n; k++) {
      const za = AZ - AW / 2 + 0.08 + (k * (AW - 0.16)) / n, zb = AZ - AW / 2 + 0.08 + ((k + 1) * (AW - 0.16)) / n;
      const xa = x + (k % 2 ? 0.22 : -0.22), xb = x + (k % 2 ? -0.22 : 0.22);
      const len = Math.hypot(xb - xa, zb - za);
      const g = new THREE.BoxGeometry(0.02, AH - 0.3, len);
      g.rotateY(Math.atan2(xb - xa, zb - za));
      g.translate((xa + xb) / 2, AY0 + AH / 2, (za + zb) / 2);
      add(g, M.pale);
    }
    box(0.6, 0.08, AW - 0.1, x, AY0 + 0.12, AZ, M.frame); box(0.6, 0.08, AW - 0.1, x, AY0 + AH - 0.1, AZ, M.frame);
  }
  // heating coil: fins + tubes + headers
  {
    const x = -15.35, n = PHONE ? 26 : 46;
    for (let k = 0; k < n; k++) box(0.5, AH - 0.4, 0.012, x, AY0 + AH / 2, AZ - AW / 2 + 0.12 + (k * (AW - 0.24)) / (n - 1), M.pale);
    for (let r = 0; r < 7; r++) {
      const y = AY0 + 0.4 + r * 0.31;
      cyl(0.035, AW + 0.1, x + (r % 2 ? 0.12 : -0.12), y, AZ, M.copper, 'z', 8);
    }
    cyl(0.08, AH - 0.4, -15.8, AY0 + AH / 2, AZ + AW / 2 + 0.1, M.copper, 'y', 12);
    cyl(0.08, AH - 0.4, -15.0, AY0 + AH / 2, AZ + AW / 2 + 0.1, M.copper, 'y', 12);
    box(0.7, 0.1, AW, x, AY0 + 0.1, AZ, M.metal); // drain pan
  }
  // fan inlet panel with a ring
  {
    const g = new THREE.TorusGeometry(0.72, 0.07, 10, 40); g.rotateY(Math.PI / 2); g.translate(-14.25, AY0 + 1.2, AZ); add(g, M.frame);
    const lathe = new THREE.LatheGeometry([new THREE.Vector2(0.95, 0), new THREE.Vector2(0.78, 0.12), new THREE.Vector2(0.66, 0.4)], 40);
    lathe.rotateZ(-Math.PI / 2); lathe.translate(-14.3, AY0 + 1.2, AZ); add(lathe, M.pale);
  }
  // motor + base
  cyl(0.34, 0.8, -12.25, AY0 + 1.2, AZ, M.frame, 'x', 20);
  box(1.2, 0.5, 0.9, -12.3, AY0 + 0.4, AZ, M.metal);
  box(0.5, 0.06, 0.5, -11.75, AY0 + 1.2, AZ, M.metal);

  // the fan wheel (separate: it spins)
  const fan = new THREE.Group();
  {
    const mats = [M.pale, M.frame];
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.04, 40), M.pale); back.rotation.z = Math.PI / 2; back.position.x = 0.32; fan.add(back);
    const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 8, 40), M.frame); shroud.rotation.y = Math.PI / 2; shroud.position.x = -0.28; fan.add(shroud);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 16), M.frame); hub.rotation.z = Math.PI / 2; hub.position.x = 0.1; fan.add(hub);
    const n = 12;
    for (let k = 0; k < n; k++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.03), mats[0]);
      const a = (k / n) * Math.PI * 2;
      b.position.set(0.02, Math.cos(a) * 0.56, Math.sin(a) * 0.56);
      b.rotation.x = -a; b.rotateY(0); b.rotateX(0.5);
      fan.add(b);
    }
    fan.position.set(-13.3, AY0 + 1.2, AZ);
    fan.traverse((o) => { o.castShadow = false; o.receiveShadow = true; });
    scene.add(fan);
  }

  /* --- Air distribution --- */
  const SY = 3.45;          // supply main centreline
  const SZ = -3.5;
  duct([V(-10.4, AY0 + AH, SZ), V(-10.4, SY, SZ), V(19.2, SY, SZ)], 1.5, 0.8);
  const BRANCH = [[-1, 3.2], [8, 3.2], [18, 1.6]];
  for (const [bx, bz] of BRANCH) {
    duct([V(bx, SY - 0.1, SZ + 0.78), V(bx, SY - 0.1, bz), V(bx, 2.72, bz)], 0.9, 0.55, { cap: true });
    // diffuser: square face + rings
    box(1.25, 0.05, 1.25, bx, 2.66, bz, M.pale);
    box(1.05, 0.03, 1.05, bx, 2.635, bz, M.frame);
    box(0.75, 0.03, 0.75, bx, 2.62, bz, M.pale);
    box(0.4, 0.03, 0.4, bx, 2.605, bz, M.frame);
  }
  // return main (pale flow) back into the mixing box
  const RY = 3.75, RZ = -7.3;
  duct([V(18.5, RY, RZ), V(-19.6, RY, RZ), V(-19.6, RY, SZ - 0.2), V(-19.6, AY0 + AH, SZ - 0.2)], 1.0, 0.55);
  const RETURNS = [0.5, 9.5, 17.5];
  for (const rx of RETURNS) {
    box(0.95, 0.05, 0.95, rx, RY - 0.55, RZ, M.pale);
    for (let k = 0; k < 4; k++) box(0.85, 0.02, 0.05, rx, RY - 0.52, RZ - 0.3 + k * 0.2, M.frame);
    box(0.85, 0.28, 0.85, rx, RY - 0.4, RZ, M.panel);
  }

  /* --- Hot-water plant --- */
  const PR = PHONE ? 0.15 : 0.13;
  // boiler B-1
  cyl(0.82, 2.3, -19.2, 1.27, 5.5, M.pale, 'y', 32);
  cyl(0.86, 0.06, -19.2, 2.45, 5.5, M.frame, 'y', 32);
  cyl(0.86, 0.06, -19.2, 0.15, 5.5, M.frame, 'y', 32);
  box(2.2, 0.12, 2.2, -19.2, 0.06, 5.5, M.concrete);
  cyl(0.18, 3.2, -19.6, 4.0, 5.2, M.metal, 'y', 16);
  box(0.4, 0.03, 0.4, -19.6, 5.62, 5.2, M.poche);
  // pumps P-1 (duty) / P-2 (standby)
  for (const [pz, live] of [[5.5, true], [7.0, false]]) {
    cyl(0.34, 0.36, -16.6, 0.72, pz, M.pale, 'z', 24);
    cyl(0.24, 0.62, -16.6, 0.72, pz - 0.46, M.frame, 'z', 18);
    box(0.9, 0.3, 1.5, -16.6, 0.15, pz - 0.2, M.concrete);
    if (!live) { cyl(0.11, 1.2, -17.3, 0.72, pz, M.pipe, 'x', 12); }
  }
  // expansion tank + air separator
  cyl(0.38, 1.3, -13.2, 0.8, 7.4, M.pale, 'y', 24); box(1, 0.12, 1, -13.2, 0.06, 7.4, M.concrete);
  cyl(0.2, 0.9, -13.4, 2.2, 5.5, M.metal, 'y', 16);
  // pipes (cutaway half-shells)
  const HWS = [V(-19.2, 2.48, 5.5), V(-19.2, 2.75, 5.5), V(-15.8, 2.75, 5.5), V(-15.8, 2.75, -1.9), V(-15.8, 2.0, -1.9)];
  const HWR = [V(-15.0, 0.62, -2.0), V(-15.0, 0.72, -2.0), V(-15.0, 0.72, 5.5), V(-16.25, 0.72, 5.5)];
  const HWR2 = [V(-16.95, 0.72, 5.5), V(-18.4, 0.72, 5.5)];
  const LOOP = [V(-15.8, 2.75, 5.5), V(-8.2, 2.75, 5.5), V(-8.2, 2.75, -8.55), V(-8.2, 0.55, -8.55), V(21.5, 0.55, -8.55)];
  const LOOPR = [V(21.5, 0.95, -8.55), V(-7.6, 0.95, -8.55), V(-7.6, 0.95, -6.8), V(-7.6, -0.2, -6.8)];
  pipe(HWS, PR); pipe(HWR, PR); pipe(HWR2, PR); pipe(LOOP, PR * 0.85); pipe(LOOPR, PR * 0.85);
  // pipe supports
  for (const x of [-12, -10]) box(0.06, 2.75, 0.06, x, 1.375, 5.5 - PR - 0.05, M.frame);
  // perimeter fin-tube covers along the back wall in each room
  for (const [x0, x1] of [[-5.4, 3.4], [4.6, 11.4], [12.6, 21.4]]) {
    box(x1 - x0, 0.42, 0.22, (x0 + x1) / 2, 0.26, -8.82, M.panel);
  }

  /* --- Controls: BMS panel, sensors, control wiring --- */
  const BMS = V(-11.6, 1.7, -8.75);
  box(1.3, 1.9, 0.35, BMS.x, BMS.y, BMS.z, M.pale);
  box(1.36, 0.04, 0.38, BMS.x, BMS.y + 0.97, BMS.z, M.poche);
  { const door = new THREE.BoxGeometry(0.03, 1.86, 1.28); door.translate(0, 0, 0.64); door.rotateY(-0.5); door.translate(BMS.x + 0.66, BMS.y, BMS.z + 0.18); add(door, M.panel); }
  box(1.1, 1.7, 0.02, BMS.x, BMS.y, BMS.z + 0.18, M.frame);
  const ledN = 6 * 8;
  const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), ledN);
  {
    const m4 = new THREE.Matrix4(); const c = new THREE.Color();
    for (let i = 0; i < ledN; i++) {
      const cx = i % 6, cy = Math.floor(i / 6);
      m4.makeTranslation(BMS.x - 0.4 + cx * 0.16, BMS.y + 0.62 - cy * 0.12, BMS.z + 0.2);
      leds.setMatrixAt(i, m4);
      leds.setColorAt(i, c.set(i % 3 ? '#3a4a3c' : '#e2bd72'));
    }
    box(0.6, 0.36, 0.02, BMS.x, BMS.y - 0.5, BMS.z + 0.2, M.poche);
  }
  scene.add(leds);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.28), new THREE.MeshBasicMaterial({ color: '#ffd9b8', toneMapped: false }));
  screen.position.set(BMS.x, BMS.y - 0.5, BMS.z + 0.215); scene.add(screen);
  // room sensors on the back wall
  const SENS = [V(-1, 1.45, -8.98), V(8, 1.45, -8.98), V(16.5, 1.45, -8.98)];
  for (const s of SENS) box(0.16, 0.16, 0.05, s.x, s.y, s.z, M.pale);
  // control routes (dashed) — panel → AHU, panel → room sensors, panel → plant
  const CTRL = [
    [V(BMS.x, 2.66, -8.7), V(BMS.x, 3.1, -8.7), V(BMS.x, 3.1, -5.0), V(-12.3, 3.1, -5.0), V(-12.3, 2.9, -4.85)],
    [V(BMS.x + 0.3, 2.66, -8.9), V(BMS.x + 0.3, 3.0, -8.9), V(-1, 3.0, -8.9), V(-1, 1.53, -8.9)],
    [V(BMS.x + 0.3, 3.0, -8.9), V(8, 3.0, -8.9), V(8, 1.53, -8.9)],
    [V(BMS.x + 0.3, 3.0, -8.9), V(16.5, 3.0, -8.9), V(16.5, 1.53, -8.9)],
    [V(BMS.x - 0.3, 0.75, -8.6), V(BMS.x - 0.3, 0.03, -8.6), V(BMS.x - 0.3, 0.03, -5.8), V(-8.9, 0.03, -5.8), V(-8.9, 0.03, 4.2), V(-16.6, 0.03, 4.2), V(-16.6, 0.03, 4.95)],
    [V(-8.9, 0.03, 4.2), V(-8.9, 0.03, 4.5), V(-18.3, 0.03, 4.5), V(-18.3, 0.03, 4.9)],
  ];
  const dashMat = new THREE.LineDashedMaterial({ color: '#4d535d', dashSize: 0.2, gapSize: 0.13 });
  for (const route of CTRL) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(route), dashMat);
    l.computeLineDistances(); scene.add(l);
  }

  /* --- Rooms: furniture + people (architectural-model white) --- */
  function desk(x, z, w = 1.5, d = 0.75, ry = 0) {
    const g = [];
    const top = new THREE.BoxGeometry(w, 0.05, d).translate(0, 0.74, 0); g.push(top);
    for (const sx of [-1, 1]) g.push(new THREE.BoxGeometry(0.05, 0.72, d - 0.08).translate(sx * (w / 2 - 0.05), 0.36, 0));
    for (const geo of g) { geo.rotateY(ry); geo.translate(x, 0, z); add(geo, M.pale); }
  }
  function chair(x, z, ry = 0) {
    const a = new THREE.BoxGeometry(0.46, 0.06, 0.46).translate(0, 0.46, 0);
    const b = new THREE.BoxGeometry(0.46, 0.5, 0.05).translate(0, 0.72, -0.21);
    const c = new THREE.CylinderGeometry(0.03, 0.03, 0.44, 6).translate(0, 0.22, 0);
    for (const geo of [a, b, c]) { geo.rotateY(ry); geo.translate(x, 0, z); add(geo, M.panel); }
  }
  function person(x, z, h = 1.72, ry = 0) {
    const body = new THREE.CylinderGeometry(0.15, 0.2, h - 0.3, 10).translate(0, (h - 0.3) / 2, 0);
    const head = new THREE.SphereGeometry(0.12, 12, 8).translate(0, h - 0.13, 0);
    for (const geo of [body, head]) { geo.rotateY(ry); geo.translate(x, 0, z); add(geo, M.pale); }
  }
  // room 1: desks in pairs
  for (const [x, z] of [[-3.6, -5.6], [-1.6, -5.6], [0.4, -5.6], [-3.6, -1.8], [-1.6, -1.8], [0.4, -1.8]]) { desk(x, z, 1.8, 0.8); chair(x, z + 0.72, Math.PI); }
  person(-2.6, 2.2, 1.74, 0.4); person(1.8, 4.8, 1.68, -0.6);
  // room 2: meeting table
  desk(8, -4.2, 3.2, 1.3);
  for (const [x, z, r] of [[7, -5.25, 0], [8, -5.25, 0], [9, -5.25, 0], [7, -3.15, Math.PI], [8, -3.15, Math.PI], [9, -3.15, Math.PI]]) chair(x, z, r);
  person(6.2, 1.4, 1.7, 1.2);
  // room 3: a work table under the lamp + shelving
  desk(16, 4.8, 2.2, 1.0); chair(16, 5.7, Math.PI);
  box(3.2, 1.8, 0.4, 19.6, 0.9, -8.2, M.panel);
  for (let k = 0; k < 4; k++) box(3.2, 0.04, 0.42, 19.6, 0.2 + k * 0.5, -8.2, M.frame);
  box(0.6, 0.5, 0.4, 14.8, 0.99, 4.6, M.panel);
  person(13.6, 6.6, 1.76, 2.4);
  // a model on the table (tiny printed shade + drawings)
  box(0.9, 0.006, 0.62, 16.4, 0.77, 4.7, M.floor);

  /* --- Outside: northern pines in model white, scattered on the dark ground --- */
  let trees;
  {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const spots = [];
    for (let i = 0; i < (PHONE ? 26 : 46); i++) {
      let x, z;
      const side = rnd();
      if (side < 0.45) { x = -40 + rnd() * 80; z = 11.5 + rnd() * 8; }
      else if (side < 0.75) { x = -27 - rnd() * 14; z = -18 + rnd() * 34; }
      else { x = 26 + rnd() * 14; z = -18 + rnd() * 34; }
      spots.push([x, z, 0.55 + rnd() * 0.5]);
    }
    // keep the workshop wing (and a margin round it) clear of trees
    for (const sp of spots) {
      if (sp[0] > -38 && sp[0] < -19 && sp[1] > -2.5 && sp[1] < 12) sp[0] -= 9 + sp[2] * 6;
    }
    const tg = mergeGeometries([
      new THREE.ConeGeometry(1.2, 2.6, 7).translate(0, 1.6, 0),
      new THREE.ConeGeometry(0.9, 2.2, 7).translate(0, 2.7, 0),
      new THREE.CylinderGeometry(0.12, 0.14, 0.6, 6).translate(0, 0.3, 0),
    ].map((g) => g.toNonIndexed()), false);
    trees = new THREE.InstancedMesh(tg, M.tree, spots.length);
    trees.castShadow = !PHONE; trees.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    spots.forEach(([x, z, s], i) => { m4.makeScale(s, s, s).setPosition(x, -0.6, z); trees.setMatrixAt(i, m4); });
    trees.userData.spots = spots;
    scene.add(trees);
  }

  /* --- Merge static geometry: one draw call per material --- */
  for (const [mat, arr] of bins) {
    const geo = mergeGeometries(arr.map((g) => (g.index ? g : g)), false);
    arr.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mat !== M.tree || !PHONE;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  /* --- The printed lamp shade (twisted ribs) + its light --- */
  const LAMP = V(16, 2.15, 4.8);
  const shadeMat = new THREE.MeshStandardMaterial({ color: '#f6efe4', roughness: 0.7, emissive: new THREE.Color('#ff9a52'), emissiveIntensity: 0.55, side: THREE.DoubleSide });
  {
    const prof = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; prof.push(new THREE.Vector2(0.14 + 0.32 * Math.sin(t * Math.PI * 0.62) + 0.04 * t, 0.62 * (1 - t))); }
    const g = new THREE.LatheGeometry(prof, PHONE ? 72 : 120);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x), r = Math.hypot(x, z);
      const rr = r * (1 + 0.075 * Math.sin(a * 14 + y * 9));
      p.setXYZ(i, Math.cos(a) * rr, y, Math.sin(a) * rr);
    }
    g.computeVertexNormals();
    const shade = new THREE.Mesh(g, shadeMat);
    shade.position.copy(LAMP).add(V(0, -0.3, 0));
    scene.add(shade);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 2.6, 4), M.frame);
    cord.position.set(LAMP.x, LAMP.y + 1.6, LAMP.z); scene.add(cord);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffe2c0', toneMapped: false }));
    bulb.position.copy(LAMP).add(V(0, -0.12, 0)); scene.add(bulb);
  }
  const lampLight = new THREE.PointLight('#ffb070', 6, 9, 1.6);
  lampLight.position.copy(LAMP).add(V(0, -0.2, 0));
  scene.add(lampLight);
  // a warm pool of light on the plant floor
  const plantLight = new THREE.PointLight('#ff9a5a', 0, 10, 1.8);
  plantLight.position.set(-16.8, 3.2, 4.2);
  scene.add(plantLight);

  /* ---------------- Flow: particles riding through ducts, pipes and wires ---------------- */
  const pxUniform = { value: 1 };
  const pointVS = `
    attribute float aAlpha; attribute float aSize;
    uniform float uPx; varying float vA;
    void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
      gl_PointSize = aSize*uPx/max(-mv.z,0.1); vA = aAlpha; }`;
  const pointFS = `
    uniform vec3 uColor; uniform vec3 uCore; varying float vA;
    void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c);
      float a = smoothstep(0.5, 0.12, d)*vA; if(a<0.01) discard;
      vec3 col = mix(uColor, uCore, smoothstep(0.26, 0.0, d)*0.65);
      gl_FragColor = vec4(col, a); }`;

  class Flow {
    constructor({ paths, count, speed, size, color, core = [1, 0.93, 0.85], alpha = 1, plume = 0, weights }) {
      this.paths = paths.map((pts) => this.prep(pts));
      this.count = count; this.speed = speed; this.plume = plume; this.alpha = alpha;
      this.pi = new Uint16Array(count); this.s0 = new Float32Array(count);
      this.la = new Float32Array(count); this.lb = new Float32Array(count); this.sp = new Float32Array(count);
      const pos = new Float32Array(count * 3), al = new Float32Array(count), sz = new Float32Array(count);
      const wsum = (weights || paths.map(() => 1)).reduce((a, b) => a + b, 0);
      for (let i = 0; i < count; i++) {
        let r = Math.random() * wsum, k = 0;
        const w = weights || paths.map(() => 1);
        while (r > w[k] && k < w.length - 1) { r -= w[k]; k++; }
        this.pi[i] = k;
        const P = this.paths[k];
        this.s0[i] = Math.random() * (P.L + plume);
        const ang = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random());
        this.la[i] = Math.cos(ang) * rad; this.lb[i] = Math.sin(ang) * rad;
        this.sp[i] = 0.8 + Math.random() * 0.4;
        sz[i] = size * (0.7 + Math.random() * 0.6);
      }
      this.baseSize = sz.slice();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aAlpha', new THREE.BufferAttribute(al, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1).setUsage(THREE.DynamicDrawUsage));
      g.boundingSphere = new THREE.Sphere(V(0, 0, 0), 80);
      this.mat = new THREE.ShaderMaterial({
        uniforms: { uPx: pxUniform, uColor: { value: new THREE.Vector3(...color) }, uCore: { value: new THREE.Vector3(...core) } },
        vertexShader: pointVS, fragmentShader: pointFS, transparent: true, depthWrite: false,
      });
      this.points = new THREE.Points(g, this.mat);
      this.points.frustumCulled = false;
      this.points.renderOrder = 2;
      scene.add(this.points);
    }
    prep(pts) {
      const P = { p: [], lane: [], cum: [0], d: [], a: [], b: [] };
      for (const q of pts) { P.p.push(V(q[0], q[1], q[2])); P.lane.push(q[3] ?? 0.2); }
      for (let i = 0; i < P.p.length - 1; i++) {
        const d = P.p[i + 1].clone().sub(P.p[i]); const len = d.length(); d.normalize();
        P.cum.push(P.cum[i] + len); P.d.push(d);
        let a, b;
        if (Math.abs(d.y) > 0.9) { a = V(1, 0, 0); b = V(0, 0, 1); } else { a = V().crossVectors(d, UP).normalize(); b = UP.clone(); }
        P.a.push(a); P.b.push(b);
      }
      P.L = P.cum[P.cum.length - 1];
      return P;
    }
    update(t) {
      const pos = this.points.geometry.attributes.position.array;
      const al = this.points.geometry.attributes.aAlpha.array;
      const sz = this.points.geometry.attributes.aSize.array;
      const tmp = this._t || (this._t = V()), o1 = this._o1 || (this._o1 = V()), o2 = this._o2 || (this._o2 = V());
      for (let i = 0; i < this.count; i++) {
        const P = this.paths[this.pi[i]];
        const total = P.L + this.plume;
        const s = (this.s0[i] + t * this.speed * this.sp[i]) % total;
        let x, y, z, a = this.alpha;
        if (s <= P.L) {
          let k = 0; while (k < P.d.length - 1 && s > P.cum[k + 1]) k++;
          const f = s - P.cum[k], segL = P.cum[k + 1] - P.cum[k];
          const ln = P.lane[k] + (P.lane[k + 1] - P.lane[k]) * (f / segL);
          tmp.copy(P.p[k]).addScaledVector(P.d[k], f);
          o1.copy(P.a[k]).multiplyScalar(this.la[i] * ln).addScaledVector(P.b[k], this.lb[i] * ln);
          const blend = Math.min(ln * 1.4 + 0.05, segL / 2);
          if (k > 0 && f < blend) {
            o2.copy(P.a[k - 1]).multiplyScalar(this.la[i] * ln).addScaledVector(P.b[k - 1], this.lb[i] * ln);
            o1.lerp(o2, 0.5 - 0.5 * (f / blend));
          } else if (k < P.d.length - 1 && segL - f < blend) {
            o2.copy(P.a[k + 1]).multiplyScalar(this.la[i] * ln).addScaledVector(P.b[k + 1], this.lb[i] * ln);
            o1.lerp(o2, 0.5 - 0.5 * ((segL - f) / blend));
          }
          x = tmp.x + o1.x; y = tmp.y + o1.y; z = tmp.z + o1.z;
          if (s < 0.6) a *= s / 0.6;
          if (!this.plume && P.L - s < 0.6) a *= (P.L - s) / 0.6;
          sz[i] = this.baseSize[i];
        } else {
          const q = (s - P.L) / this.plume;
          const end = P.p[P.p.length - 1];
          const r = 0.25 + q * 2.3 * (0.4 + Math.hypot(this.la[i], this.lb[i]));
          const ang = Math.atan2(this.lb[i], this.la[i]);
          x = end.x + Math.cos(ang) * r; z = end.z + Math.sin(ang) * r;
          y = end.y - 0.1 - q * 1.9 + q * q * 0.6;
          a *= Math.pow(1 - q, 1.6) * 0.85;
          sz[i] = this.baseSize[i] * (1 - q * 0.5);
        }
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; al[i] = a;
      }
      const g = this.points.geometry.attributes;
      g.position.needsUpdate = true; g.aAlpha.needsUpdate = true; g.aSize.needsUpdate = true;
    }
  }

  const AYc = AY0 + 1.2;
  const intake = [[-24.5, AYc, SZ, 0.75], [-21.4, AYc, SZ, 0.8], [-10.4, AYc, SZ, 0.85], [-10.4, SY, SZ, 0.38]];
  const supplyPaths = BRANCH.map(([bx, bz]) => intake.concat([[bx, SY, SZ, 0.32], [bx, SY - 0.1, bz, 0.22], [bx, 2.6, bz, 0.22]]));
  const Q = PHONE ? 0.45 : 1;
  const GOLD = [1.0, 0.78, 0.42];   // the site gold, bright enough to glow
  const flows = [];
  flows.push(new Flow({ paths: supplyPaths, count: Math.round(1500 * Q), speed: 3.1, size: 0.13, color: GOLD, plume: 2.6, weights: [1, 1, 1.1] }));
  const retPaths = RETURNS.map((rx) => [[rx, 2.4, RZ, 0.5], [rx, RY, RZ, 0.25], [-19.6, RY, RZ, 0.25], [-19.6, RY, SZ - 0.2, 0.25], [-19.6, AYc, SZ, 0.6], [-17.6, AYc, SZ, 0.8]]);
  flows.push(new Flow({ paths: retPaths, count: Math.round(520 * Q), speed: 2.2, size: 0.1, color: [0.93, 0.95, 1.0], core: [1, 1, 1], alpha: 0.7 }));
  const w = (arr, lane) => arr.map((v) => [v.x, v.y, v.z, lane]);
  flows.push(new Flow({ paths: [w(HWS, 0.05)], count: Math.round(140 * Q), speed: 1.6, size: 0.12, color: GOLD }));
  flows.push(new Flow({ paths: [w(HWR.concat(HWR2), 0.05)], count: Math.round(110 * Q), speed: 1.4, size: 0.1, color: [0.95, 0.86, 0.68] }));
  flows.push(new Flow({ paths: [w(LOOP, 0.04)], count: Math.round(260 * Q), speed: 1.8, size: 0.11, color: GOLD }));
  flows.push(new Flow({ paths: [w(LOOPR, 0.04)], count: Math.round(200 * Q), speed: 1.8, size: 0.09, color: [0.95, 0.86, 0.68] }));
  flows.push(new Flow({ paths: CTRL.map((r) => w(r, 0)), count: Math.round(70 * Q) + 10, speed: 4.2, size: 0.09, color: GOLD, core: [1, 1, 1] }));

  /* Snow over the north: slow, sparse, drawn by the GPU */
  const snow = (() => {
    const n = PHONE ? 380 : 1100;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = -60 + Math.random() * 120; pos[i * 3 + 1] = Math.random() * 36; pos[i * 3 + 2] = -45 + Math.random() * 90; seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uPx: pxUniform, uA: { value: 1 } },
      vertexShader: `attribute float aSeed; uniform float uT; uniform float uPx; varying float vA;
        void main(){ vec3 p = position; p.y = mod(p.y - uT*(0.55+aSeed*0.5), 36.0) - 1.0;
          p.x += sin(uT*0.4 + aSeed*30.0)*0.8; p.z += cos(uT*0.3 + aSeed*20.0)*0.6;
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
          gl_PointSize = (0.05+aSeed*0.06)*uPx/max(-mv.z,0.1); vA = smoothstep(-1.0, 3.0, p.y)*(0.35+aSeed*0.4); }`,
      fragmentShader: `uniform float uA; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d)*vA*uA; if(a<0.01) discard; gl_FragColor = vec4(vec3(0.95,0.97,1.0), a); }`,
      transparent: true, depthWrite: false,
    });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
    return mat;
  })();

  /* ---------------- The maker's workshop (workshop.js) ---------------- */
  let WS = null, WSP = V(-20.5, 7.5, 15.5), WST = V(-29, 1.0, 3.2);
  const wsTags = [];
  try {
    WS = buildWorkshop(THREE, { M, ACCENT, phone: PHONE, castShadow: true });
    WS.group.position.copy(WC);
    scene.add(WS.group);
    WS.group.updateMatrixWorld(true);
    // desktop: the copy sits on the left, so look across the room from the plant-room side —
    // printers on the west wall land centre-right, the bench and tool wall to the right
    const v = PHONE ? { pos: V(1.0, 5.6, 7.6), target: V(-3.9, 0.9, -2.0) } : { pos: V(3.0, 3.9, 5.2), target: V(-4.4, 1.15, -2.1) };
    if (v) { WSP = WS.group.localToWorld(v.pos.clone()); WST = WS.group.localToWorld(v.target.clone()); }
    for (const t of WS.tags || []) wsTags.push({ k: t.k || '', t: t.t, p: WS.group.localToWorld(t.p.clone()), s: 1 });
  } catch (e) {
    WS = null; // the rest of the building still works without the workshop
  }
  // a little warm work light over the bench, up when you arrive
  const workLight = new THREE.PointLight('#ffb27a', 0, 11, 1.7);
  workLight.position.set(WC.x - 1.5, 3.0, WC.z - 0.5);
  scene.add(workLight);

  /* ---------------- Camera path: hero → workshop → plant room → room → overview ---------------- */
  const KP = [
    V(12, 37, 47),      // 0 hero
    V(-10, 17, 28),
    WSP,                // 1 engineering — the workshop
    V(-12, 12, 19),
    V(-9.5, 16, 20),    // 2 experience — air handler + boiler plant, one frame
    V(3, 9, 14),
    V(23.6, 5.8, 12.6), // 3 design — room + lamp
    V(14, 18, 31),
    V(-36, 33, 45),     // 4 overview
  ];
  const KT = [
    V(-7, 0, -1),
    V(-22, 1.2, 1),
    WST,
    V(-19, 1.0, 1),
    V(-16.5, 0.2, 1.2),
    V(5, 2.6, -2.5),
    V(15.6, 1.4, 3.2),
    V(6, 1, 1),
    V(-6, -1, -1),
  ];
  if (PHONE) {
    KP[0].set(38, 64, 34); KT[0].set(-8, -1, 0);
    KP[4].set(-9, 25, 27); KT[4].set(-16, 0.4, 1.8);
    KP[6].set(21.5, 6.2, 13.5); KT[6].set(16, 1.6, 3.2);
    KP[8].set(-28, 44, 54); KT[8].set(-4, -2, 0);
  }
  // a slow glide while you read: offset of camera / target across a station's dwell
  const GLIDE = [null, [V(0.8, -0.4, -0.8), V(0.4, 0, 0)], [V(-3.2, 0, 0.6), V(-2.2, 0, 0.6)], null, null];
  const posCurve = new THREE.CatmullRomCurve3(KP, false, 'centripetal');
  const tgtCurve = new THREE.CatmullRomCurve3(KT, false, 'centripetal');
  // framing: where on screen the subject sits (fraction of width/height to shift the image)
  const FRAME = PHONE
    ? [[0, -0.17], [0, 0.17], [0, 0.17], [0, 0.17], [0, 0.03]]
    : [[0.1, -0.17], [0.2, -0.04], [0.24, -0.04], [0.2, 0.02], [0, -0.02]];

  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // S (scroll stations) → u (camera parameter) with dwell at each station
  function dwell(S) {
    const i = Math.min(3, Math.floor(S)), f = S - i;
    return i + smooth(0.24, 0.76, f);
  }
  // base camera pose for a camera parameter uu and scroll position SS (no parallax, no intro)
  function basePose(uu, SS, outP, outT) {
    const tt = Math.min(1, Math.max(0, uu / 4));
    posCurve.getPoint(tt, outP);
    tgtCurve.getPoint(tt, outT);
    const i = Math.round(SS), x = SS - i, g = GLIDE[i];
    if (g) {
      const w = Math.max(-1, Math.min(1, x / 0.3)) * (1 - smooth(0.3, 0.5, Math.abs(x)));
      outP.addScaledVector(g[0], w); outT.addScaledVector(g[1], w);
    }
  }
  function frameOffset(uu) {
    const i0 = Math.min(3, Math.floor(uu)), f = uu - i0;
    return [FRAME[i0][0] + (FRAME[i0 + 1][0] - FRAME[i0][0]) * f, FRAME[i0][1] + (FRAME[i0 + 1][1] - FRAME[i0][1]) * f];
  }

  /* ---------------- HTML tags projected from the model ---------------- */
  const TAGS = [
    ...wsTags,
    { k: 'AHU-1', t: 'Air-handling unit', p: V(-18.6, 3.0, -2.2), s: 2 },
    { k: 'SF-1', t: 'Supply fan', p: V(-13.3, 2.6, -2.3), s: 2 },
    { k: 'HC-1', t: 'Heating coil', p: V(-15.4, 3.15, -2.6), s: 2 },
    { k: 'B-1', t: 'Boiler', p: V(-19.2, 2.7, 5.5), s: 2 },
    { k: 'P-1', t: 'Hot-water pump', p: V(-16.6, 1.15, 5.5), s: 2 },
    { k: 'HWS', t: 'Hot-water supply', p: V(-12.2, 2.9, 5.5), s: 2 },
    { k: 'SD-3', t: 'Supply diffuser', p: V(18, 2.65, 1.6), s: 3 },
    { k: 'BMS', t: 'Room sensor', p: V(16.5, 1.6, -8.95), s: 3 },
    { k: '', t: 'Printed lamp shade', p: V(16, 2.3, 4.8), s: 3 },
  ];
  const tagLayer = document.querySelector('.tags');
  for (const tg of TAGS) {
    const el = document.createElement('div'); el.className = 'tag';
    el.innerHTML = `<b>${tg.k ? `<em>${tg.k}</em>` : ''}${tg.t}</b><i></i><s></s>`;
    tagLayer.appendChild(el); tg.el = el; tg.o = -1;
  }
  const proj = V();

  /* ---------------- Sizing ---------------- */
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  let W = 0, H = 0;
  function resize(force) {
    const w = window.innerWidth, h = Math.max(window.innerHeight, probe.offsetHeight || 0);
    if (!force && w === W && Math.abs(h - H) < 140) return;
    W = w; H = h;
    renderer.setSize(W, H, false);
    canvas.style.height = H + 'px';
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    pxUniform.value = (H * renderer.getPixelRatio() * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  }
  /* Keep pines from poking through the name: hide any tree that lands on the title in the hero frame */
  const heroCam = camera.clone();
  const tp = V(), hp = V(), ht = V();
  function cullTrees() {
    let ws = [...document.querySelectorAll('#name .w')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
    // baking the stills (title hidden): keep the band where the title sits on the live page clear
    if (!ws.length && STILL !== null) ws = [{ left: W * 0.12, right: W * 0.88, top: H * 0.08, bottom: H * 0.4 }];
    if (!ws.length || !trees) return;
    const pad = 18;
    const L = Math.min(...ws.map((r) => r.left)) - pad, R = Math.max(...ws.map((r) => r.right)) + pad;
    const T = Math.min(...ws.map((r) => r.top)) - pad, B = Math.max(...ws.map((r) => r.bottom)) + pad;
    basePose(0, 0, hp, ht);
    heroCam.aspect = W / H; heroCam.position.copy(hp); heroCam.lookAt(ht);
    const [fx, fy] = frameOffset(0);
    heroCam.setViewOffset(W, H, -fx * W, fy * H, W, H);
    heroCam.updateMatrixWorld(); heroCam.updateProjectionMatrix();
    const m4 = new THREE.Matrix4();
    trees.userData.spots.forEach(([x, z, s], i) => {
      let hit = false;
      for (const [dx, dy] of [[0, 3.8], [-1.2, 0.6], [1.2, 0.6], [0, 2.2], [-0.8, 2.2], [0.8, 2.2], [0, 0]]) {
        tp.set(x + dx * s, -0.6 + dy * s, z).project(heroCam);
        const sx = (tp.x * 0.5 + 0.5) * W, sy = (-tp.y * 0.5 + 0.5) * H;
        if (sx > L && sx < R && sy > T && sy < B) { hit = true; break; }
      }
      const k = hit ? 0.0001 : s;
      m4.makeScale(k, k, k).setPosition(x, -0.6, z); trees.setMatrixAt(i, m4);
    });
    trees.instanceMatrix.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
  }
  window.addEventListener('resize', () => { resize(false); cullTrees(); });
  resize(true);
  cullTrees();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(cullTrees);

  /* ---------------- Pointer parallax (desktop only) ---------------- */
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  if (!PHONE) window.addEventListener('pointermove', (e) => { ptr.x = e.clientX / W * 2 - 1; ptr.y = e.clientY / H * 2 - 1; }, { passive: true });

  /* ---------------- Loop ---------------- */
  const clock = new THREE.Clock();
  let u = STILL !== null ? STILL : 0, Ss = u, time = STILL !== null ? 9 : 0, intro = STILL !== null ? 1 : 0;
  const introFrom = V(0, 88, 0.01), introTgt = V(0, 0, 0);
  const camPos = V(), camTgt = V(), right = V(), upv = V(), fwd = V();
  let ledTimer = 0, frames = 0, fpsT = 0;
  window.__fps = 0;

  renderer.shadowMap.needsUpdate = true;

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (STILL === null) time += dt;
    const S = STILL !== null ? STILL : (window.SYS ? window.SYS.getS() : 0);
    const goal = dwell(S);
    const ease = STILL !== null ? 1 : 1 - Math.exp(-dt * 4.2);
    u += (goal - u) * ease;
    Ss += (S - Ss) * ease;
    if (intro < 1) intro = Math.min(1, intro + dt / 3.2);
    const ie = 1 - Math.pow(1 - intro, 3);

    // camera
    basePose(u, Ss, camPos, camTgt);
    // gentle life: breathing drift + pointer parallax
    ptr.sx += (ptr.x - ptr.sx) * 0.05; ptr.sy += (ptr.y - ptr.sy) * 0.05;
    fwd.copy(camTgt).sub(camPos).normalize();
    right.crossVectors(fwd, UP).normalize(); upv.crossVectors(right, fwd);
    const dist = camPos.distanceTo(camTgt);
    const par = dist * 0.03;
    camPos.addScaledVector(right, ptr.sx * par + Math.sin(time * 0.21) * dist * 0.006);
    camPos.addScaledVector(upv, -ptr.sy * par * 0.6 + Math.sin(time * 0.17) * dist * 0.004);
    if (ie < 1) { camPos.lerpVectors(introFrom, camPos, ie); camTgt.lerpVectors(introTgt, camTgt, ie); }
    camera.position.copy(camPos);
    camera.lookAt(camTgt);

    // framing (subject to the right on desktop, up on phones)
    const [fx, fy] = frameOffset(u);
    camera.setViewOffset(W, H, -fx * W * ie, fy * H * ie, W, H);

    // the system comes alive as you arrive at each station
    const near = (k) => Math.max(0, 1 - Math.abs(u - k) * 1.6);
    lampLight.intensity = 3 + 10 * near(3) + 4 * near(4);
    shadeMat.emissiveIntensity = 0.45 + 0.6 * near(3);
    plantLight.intensity = 9 * near(2);
    workLight.intensity = 7 * near(1);
    if (WS && WS.update) WS.update(time, dt, near(1));
    snow.uniforms.uT.value = time;
    snow.uniforms.uA.value = 0.5 + 0.5 * Math.max(near(0), near(4));
    sun.intensity = 2.6 - 0.5 * near(4);

    fan.rotation.x = -time * 7.5;
    for (const fl of flows) fl.update(time * (0.25 + 0.75 * ie));

    ledTimer += dt;
    if (ledTimer > 0.14) {
      ledTimer = 0;
      const c = new THREE.Color();
      for (let k = 0; k < 4; k++) {
        const i = (Math.random() * ledN) | 0;
        leds.setColorAt(i, c.set(Math.random() < 0.45 ? '#e2bd72' : '#2f3b31'));
      }
      leds.instanceColor.needsUpdate = true;
    }

    renderer.render(scene, camera);

    // tags (labels that would collide are lifted on a longer stem)
    const placed = [];
    for (const tg of TAGS) {
      let o = Math.max(0, 1 - Math.abs(u - tg.s) * 2.6) * ie;
      if (STILL !== null) o = 0;
      proj.copy(tg.p).project(camera);
      if (proj.z > 1) o = 0;
      const x = (proj.x * 0.5 + 0.5) * W, y = (-proj.y * 0.5 + 0.5) * H;
      if (!PHONE && x < W * 0.54) o *= Math.max(0, (x - W * 0.47) / (W * 0.07));
      if (x > W - 150) o *= Math.max(0, (W - 40 - x) / 110);
      if (PHONE && y > H * 0.3) o *= Math.max(0, 1 - (y - H * 0.3) / (H * 0.05));
      let lift = 0;
      if (o > 0.02) {
        if (!tg.w) { tg.w = tg.el.firstChild.offsetWidth; tg.h = tg.el.firstChild.offsetHeight; tg.stem = tg.el.children[1]; tg.base = tg.stem.offsetHeight; tg.lift = 0; }
        const x0 = x - tg.w / 2 - 4, x1 = x + tg.w / 2 + 4;
        let top = y - tg.base - 7 - tg.h;
        for (let pass = 0; pass < 3; pass++) {
          let moved = false;
          for (const r of placed) {
            if (x0 < r[1] && x1 > r[0] && top < r[3] && top + tg.h > r[2]) { top = r[2] - tg.h - 4; moved = true; }
          }
          if (!moved) break;
        }
        lift = Math.max(0, (y - tg.base - 7 - tg.h) - top);
        placed.push([x0, x1, top, top + tg.h]);
      }
      if (o > 0.02) {
        tg.lift += (lift - tg.lift) * 0.25;
        if (Math.abs(tg.lift - (tg.lastLift || 0)) > 0.5) { tg.stem.style.height = (tg.base + tg.lift).toFixed(0) + 'px'; tg.lastLift = tg.lift; }
      }
      if (tg.w) { const l = x - tg.w / 2, r = W - (x + tg.w / 2); o *= Math.max(0, Math.min(1, (l - 6) / 24, (r - 6) / 24)); }
      const topY = y - (tg.base || 0) - (tg.lift || 0) - 7 - (tg.h || 0);
      if (topY < 76) o *= Math.max(0, (topY - 60) / 16); // keep clear of the header
      if (o > 0.005 || tg.o > 0.005) {
        tg.el.style.opacity = o.toFixed(3);
        tg.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
      tg.o = o;
    }

    frames++; fpsT += dt;
    if (fpsT > 1) { window.__fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
  }

  // first frame, then reveal
  frame();
  root.classList.add('gl-ready');
  if (STILL !== null) {
    renderer.shadowMap.needsUpdate = true;
    frame();
    window.__stillReady = true;
    return;
  }
  let running = true;
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) { clock.getDelta(); renderer.setAnimationLoop(frame); } else renderer.setAnimationLoop(null);
  });
  renderer.setAnimationLoop(frame);
}

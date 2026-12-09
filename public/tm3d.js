// A live 3D Turing machine: tape of cells, read-write head and control unit.
// It runs a small machine (marks a→X, b→Y, flips q0/q1, accepts even-length input).
import * as THREE from 'three';

const COL = { bg: 0xFAF8F3, ink: 0x0F1A2E, cell: 0xFFFFFF, head: 0xEA580C, rod: 0x334155, ctrl: 0xFFFFFF };
export const RULES = {
  q0: { a: ['q1', 'X', 'R'], b: ['q1', 'Y', 'R'], B: ['qf', 'B', 'R'] },
  q1: { a: ['q0', 'X', 'R'], b: ['q0', 'Y', 'R'] },
  qf: {},
};
const INPUTS = ['abba', 'aab', 'abab', 'ba', 'aabb', 'bab'];
const SPAN = 15;                     // cells each side of 0
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const texCache = new Map();
function symbolTexture(sym, renderer) {
  if (texCache.has(sym)) return texCache.get(sym);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = sym === 'B' ? '#A3A9B3' : (sym === 'X' || sym === 'Y') ? '#C2410C' : '#0F1A2E';
  g.font = `${sym === 'B' ? 500 : 700} 156px "JetBrains Mono", Consolas, "Courier New", monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(sym, 128, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  texCache.set(sym, t);
  return t;
}

function labelTexture({ state, color = '#0F1A2E' }) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#6B7280';
  g.font = '700 34px Inter, "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('CONTROL UNIT', 256, 70);
  g.fillStyle = color;
  g.font = `700 ${state.length > 4 ? 80 : 104}px "JetBrains Mono", Consolas, monospace`;
  g.fillText(state, 256, 188);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TM3D {
  constructor(container, { mode = 'hero', onState } = {}) {
    this.el = container;
    this.mode = mode;
    this.onState = onState || (() => {});
    this.active = false;
    this.time = 0;
    this.tweens = [];
    this.headX = 0;
    this.camX = 0;
    this.scale = 1;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);
    r.domElement.style.display = 'block';

    const s = (this.scene = new THREE.Scene());
    s.fog = new THREE.Fog(COL.bg, 11, mode === 'hero' ? 24 : 22);
    this.camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 100);

    s.add(new THREE.HemisphereLight(0xffffff, 0xE9E3D6, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(4, 10, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 8, bottom: -8, near: 1, far: 30 });
    sun.shadow.radius = 6;
    sun.shadow.bias = -0.0005;
    s.add(sun, sun.target);
    this.sun = sun;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), new THREE.ShadowMaterial({ opacity: 0.12 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.12;
    ground.receiveShadow = true;
    s.add(ground);

    // Tape
    this.cells = new Map();
    const baseGeo = new THREE.BoxGeometry(1, 0.22, 1);
    const baseMat = new THREE.MeshStandardMaterial({ color: COL.ink, roughness: 0.6 });
    const topGeo = new THREE.PlaneGeometry(0.88, 0.88);
    for (let i = -SPAN; i <= SPAN; i++) {
      const g = new THREE.Group();
      g.position.x = i;
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.castShadow = true;
      base.receiveShadow = true;
      const pivot = new THREE.Group();
      pivot.position.y = 0.111;
      const top = new THREE.Mesh(topGeo, new THREE.MeshBasicMaterial({ map: symbolTexture('B', r), side: THREE.DoubleSide }));
      top.rotation.x = -Math.PI / 2;
      pivot.add(top);
      g.add(base, pivot);
      s.add(g);
      this.cells.set(i, { group: g, pivot, top, sym: 'B' });
    }

    // Head + control unit assembly
    const head = (this.head = new THREE.Group());
    const headMat = new THREE.MeshStandardMaterial({ color: COL.head, roughness: 0.4, metalness: 0.05 });
    const frame = new THREE.Group();
    const barH = new THREE.BoxGeometry(1.12, 0.06, 0.08);
    const barV = new THREE.BoxGeometry(0.08, 0.06, 1.12);
    [0.52, -0.52].forEach((z) => { const m = new THREE.Mesh(barH, headMat); m.position.set(0, 0, z); frame.add(m); });
    [0.52, -0.52].forEach((x) => { const m = new THREE.Mesh(barV, headMat); m.position.set(x, 0, 0); frame.add(m); });
    frame.position.y = 0.2;
    this.frame = frame;
    const cone = (this.cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 40), headMat));
    cone.rotation.x = Math.PI;
    cone.position.y = 0.95;
    cone.castShadow = true;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 16), new THREE.MeshStandardMaterial({ color: COL.rod }));
    rod.position.y = 1.9;
    rod.castShadow = true;
    const box = (this.box = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.15, 0.9),
      new THREE.MeshStandardMaterial({ color: COL.ctrl, roughness: 0.5 })
    ));
    box.position.y = 3.1;
    box.castShadow = true;
    box.add(new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: COL.ink })));
    const face = (this.face = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.05), new THREE.MeshBasicMaterial({ map: labelTexture({ state: 'q0' }) })));
    face.position.z = 0.451;
    box.add(face);
    const lamp = (this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), new THREE.MeshBasicMaterial({ color: 0x9AA0AA })));
    lamp.position.set(0.95, 0.42, 0.46);
    box.add(lamp);
    head.add(frame, cone, rod, box);
    s.add(head);

    this.anchor = new THREE.Vector3();
    this.resize();
    this.loop();
  }

  setScale(scale) { this.scale = scale; this.resize(); }
  resize() {
    const w = this.el.clientWidth || 1920, h = this.el.clientHeight || 1080;
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(Math.max(0.75, Math.min(2, (window.devicePixelRatio || 1) * this.scale)));
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px';
    this.renderer.domElement.style.height = h + 'px';
    this.camera.aspect = w / h;
    if (this.mode === 'hero') this.camera.setViewOffset(w, h, -w * 0.25, -h * 0.21, w, h);
    this.camera.updateProjectionMatrix();
  }

  // tiny tween clock: time only moves while the scene is on screen
  tween(ms, fn) { return new Promise((res) => this.tweens.push({ t0: this.time, dur: ms / 1000, fn, res })); }
  wait(ms) { return this.tween(ms, () => {}); }
  step(dt) {
    this.time += dt;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      const raw = Math.min(1, (this.time - tw.t0) / tw.dur);
      tw.fn(ease(raw), raw);
      if (raw >= 1) { this.tweens.splice(i, 1); tw.res(); }
    }
  }

  setSym(i, sym) {
    const c = this.cells.get(i);
    if (!c) return;
    c.sym = sym;
    c.top.material.map = symbolTexture(sym, this.renderer);
    c.top.material.needsUpdate = true;
  }
  setState(state) {
    const color = state === 'qf' ? '#15803D' : state.includes('halt') ? '#B91C1C' : '#C2410C';
    this.face.material.map.dispose();
    this.face.material.map = labelTexture({ state, color });
    this.face.material.needsUpdate = true;
    this.onState(state);
  }

  async dip() {
    this.lamp.material.color.set(0xEA580C);
    await this.tween(420, (e, raw) => {
      const k = Math.sin(raw * Math.PI);
      this.cone.position.y = 0.95 - 0.28 * k;
      this.frame.position.y = 0.2 - 0.06 * k;
    });
    this.lamp.material.color.set(0x9AA0AA);
  }
  async flip(i, sym) {
    const c = this.cells.get(i);
    if (!c || c.sym === sym) { await this.wait(250); return; }
    let swapped = false;
    await this.tween(560, (e) => {
      c.pivot.rotation.x = e * Math.PI;
      if (!swapped && e >= 0.5) { swapped = true; this.setSym(i, sym); c.top.rotation.z = Math.PI; }
      c.pivot.position.y = 0.111 + Math.sin(e * Math.PI) * 0.35;
    });
    c.pivot.rotation.x = 0; c.top.rotation.z = 0; c.pivot.position.y = 0.111;
  }
  async moveHead(to) {
    const from = this.headX;
    await this.tween(520, (e) => { this.headX = from + (to - from) * e; });
  }

  async run() {
    let k = 0;
    for (;;) {
      const input = INPUTS[k++ % INPUTS.length];
      for (let i = -SPAN; i <= SPAN; i++) this.setSym(i, i >= 0 && i < input.length ? input[i] : 'B');
      this.headX = 0;
      let state = 'q0', pos = 0;
      this.setState(state);
      await this.wait(1100);
      for (let guard = 0; guard < 40; guard++) {
        const sym = this.cells.get(pos)?.sym ?? 'B';
        await this.dip();
        const rule = RULES[state]?.[sym];
        if (!rule) { this.setState(state === 'qf' ? 'qf' : state + ' halt'); break; }
        const [next, write, move] = rule;
        await this.flip(pos, write);
        state = next;
        this.setState(state);
        pos += move === 'R' ? 1 : -1;
        await this.moveHead(pos);
      }
      await this.wait(2200);
    }
  }

  start() { if (!this.started) { this.started = true; this.run(); } }

  loop() {
    let last = performance.now();
    const frame = (now) => {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!this.active) return;
      this.step(dt);
      this.head.position.x = this.headX;
      this.camX += (this.headX - this.camX) * Math.min(1, dt * 2.2);
      const t = this.time, cam = this.camera;
      if (this.mode === 'hero') {
        cam.position.set(this.camX + 3.6 + Math.sin(t * 0.25) * 0.8, 5.6 + Math.sin(t * 0.18) * 0.3, 11.8);
        cam.lookAt(this.camX + 0.4, 1.2, 0);
      } else {
        cam.position.set(this.camX + 2.6 + Math.sin(t * 0.2) * 0.7, 3.9, 8.4);
        cam.lookAt(this.camX + 0.6, 1.55, 0);
      }
      this.sun.position.set(this.camX + 4, 10, 7);
      this.sun.target.position.set(this.camX, 0, 0);
      this.renderer.render(this.scene, cam);
      if (this.afterRender) this.afterRender();
    };
    requestAnimationFrame(frame);
  }

  // screen position (container px) of each part, for the HTML labels
  project(name) {
    const v = this.anchor;
    if (name === 'tape') v.set(this.camX - 3.6, 0.1, 0.5);
    if (name === 'head') v.set(this.headX + 0.4, 0.9, 0);
    if (name === 'ctrl') v.set(this.headX + 1.2, 3.65, 0.45);
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h };
  }
}

import * as THREE from 'three';
import { toVec, BOSS_PARTS } from './sim.js';
import { buildToy, isToy, toyDebris } from './toys.js';

const YELLOW = 0xffc414, RED = 0xff2a1a;

const SCALE = { kamikaze: 1, gunner: 1, heavy: 1.45, boss: 3 };
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35, ...o });
const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 20),
  cone: new THREE.CylinderGeometry(0.35, 1, 1, 6),
  sphere: new THREE.SphereGeometry(1, 20, 14),
  disc: new THREE.CircleGeometry(1, 28),
  ring: new THREE.TorusGeometry(1, 0.035, 8, 36),
  chip: new THREE.TetrahedronGeometry(1),
};

function part(parent, geometry, material, pos, scale, rot) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...pos);
  m.scale.set(...scale);
  if (rot) m.rotation.set(...rot);
  parent.add(m);
  return m;
}

/** Drone procedural; a frente aponta para +Z (Object3D.lookAt aponta +Z ao alvo). */
export function buildDrone(type) {
  if (isToy(type)) return buildToy(type, glowTexture());
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const boss = type === 'boss', heavy = type === 'heavy' || boss, gunner = type === 'gunner';
  const shell = mat(boss ? 0x7d1510 : heavy ? 0x3a3f3c : gunner ? 0xd9d6cc : 0x1d1f21);
  const dark = mat(0x111214, { roughness: 0.6 });
  const accent = mat(YELLOW, { roughness: 0.5, metalness: 0.1 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: RED });
  const blur = new THREE.MeshBasicMaterial({ color: 0x15171a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const rotors = [];

  // Fuselagem
  part(body, geo.box, shell, [0, 0, 0], [0.34, 0.13, 0.56]);
  part(body, geo.cone, shell, [0, 0.1, -0.02], [0.2, 0.1, 0.3], [0, Math.PI / 6, 0]);
  part(body, geo.box, accent, [0, 0.03, -0.29], [0.24, 0.05, 0.03]);
  part(body, geo.box, accent, [0, 0.158, -0.02], [0.05, 0.012, 0.3]);
  // Olho
  part(body, geo.sphere, dark, [0, -0.02, 0.28], [0.12, 0.12, 0.1]);
  const eye = part(body, geo.sphere, eyeMat, [0, -0.02, 0.345], [0.058, 0.058, 0.045]);

  const n = heavy ? 6 : 4, reach = heavy ? 0.66 : 0.54, size = heavy ? 0.3 : 0.27;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2, x = Math.sin(a) * reach, z = Math.cos(a) * reach;
    part(body, geo.box, dark, [x / 2, 0, z / 2], [0.055, 0.045, reach], [0, a, 0]);
    part(body, geo.cyl, shell, [x, 0.04, z], [0.06, 0.13, 0.06]);
    const rotor = new THREE.Group();
    rotor.position.set(x, 0.12, z);
    part(rotor, geo.disc, blur, [0, 0, 0], [size, size, size], [-Math.PI / 2, 0, 0]);
    part(rotor, geo.box, dark, [0, 0.005, 0], [size * 1.9, 0.01, 0.035]);
    body.add(rotor);
    rotors.push(rotor);
    if (type !== 'kamikaze') part(body, geo.ring, dark, [x, 0.12, z], [size + 0.03, size + 0.03, size], [Math.PI / 2, 0, 0]);
    part(body, geo.sphere, z > 0 ? eyeMat : accent, [x, -0.04, z], [0.028, 0.028, 0.028]);
  }

  if (type === 'kamikaze') {
    // Ogiva sob a fuselagem
    part(body, geo.cyl, accent, [0, -0.15, 0.02], [0.085, 0.44, 0.085], [Math.PI / 2, 0, 0]);
    part(body, geo.sphere, dark, [0, -0.15, 0.24], [0.085, 0.085, 0.13]);
  } else if (gunner) {
    for (const s of [-1, 1]) {
      part(body, geo.box, dark, [s * 0.13, -0.13, 0.05], [0.07, 0.09, 0.26]);
      part(body, geo.cyl, dark, [s * 0.13, -0.13, 0.32], [0.022, 0.34, 0.022], [Math.PI / 2, 0, 0]);
    }
  } else {
    part(body, geo.box, shell, [0, -0.16, 0], [0.46, 0.2, 0.46]);
    part(body, geo.box, accent, [0, -0.16, 0.235], [0.3, 0.045, 0.01]);
    for (const s of [-1, 1]) part(body, geo.box, shell, [s * 0.26, 0.02, 0.06], [0.05, 0.24, 0.5], [0, 0, s * -0.25]);
  }
  root.scale.setScalar(SCALE[type]);
  // Reatores do chefe: posições em metros, desfeita a escala do modelo.
  const cores = !boss ? [] : BOSS_PARTS.map(({ x, y }) => {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: YELLOW });
    g.position.set(x / SCALE.boss, y / SCALE.boss, 0.12);
    part(g, geo.cyl, dark, [0, 0, 0], [0.15, 0.16, 0.15], [Math.PI / 2, 0, 0]);
    const core = part(g, geo.sphere, m, [0, 0, 0.08], [0.1, 0.1, 0.07]);
    body.add(g);
    return { core, material: m };
  });

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: RED, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.set(0, -0.02, 0.42);
  body.add(glow);
  root.userData = { body, rotors, eye, glow, cores, own: [...cores.map((c) => c.material), shell, dark, accent, eyeMat, blur, glow.material], shell };
  return root;
}

let glowTex;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}

const dispose = (o) => o.userData.own?.forEach((m) => m.dispose());

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(66, 1, 0.1, 80);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.sky = new THREE.HemisphereLight(0xffffff, 0x6b5a40, 1.6);
    this.sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
    this.sun.position.set(4, 10, 3);
    this.scene.add(this.sky, this.sun);
    this.scene.environment = this.makeEnvironment();
    this.drones = new Map();
    this.bolts = new Map();
    this.fx = [];
    this.heroes = [];
    this.light = 1;
  }

  makeEnvironment() {
    const s = new THREE.Scene();
    s.background = new THREE.Color(0x77726a);
    const lamp = (color, pos, scale) => part(s, geo.box, new THREE.MeshBasicMaterial({ color }), pos, scale);
    lamp(0xffffff, [0, 9, 0], [12, 0.5, 12]);
    lamp(0xd8e4ee, [-10, 3, 0], [0.5, 5, 9]);
    lamp(0xfff0d0, [7, 5, 8], [3, 3, 0.4]);
    lamp(0x2c2722, [0, -9, 0], [20, 0.5, 20]);
    const p = new THREE.PMREMGenerator(this.renderer);
    const tex = p.fromScene(s, 0.03).texture;
    p.dispose();
    return tex;
  }

  resize(w, h, fov) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /** Aproxima a luz dos drones à do ambiente filmado (0..1). */
  setAmbient(luma) { this.lightGoal = 0.35 + Math.min(1, Math.max(0, luma)) * 1.1; }

  // ---- menu ----
  showHeroes(on) {
    for (const h of this.heroes) { this.scene.remove(h); dispose(h); }
    this.heroes = [];
    if (!on) return;
    // x e y em fração da meia-tela, para enquadrar igual em qualquer proporção.
    for (const [type, x, y, z] of [['kamikaze', 0.1, 0.5, 2.7], ['gunner', 0.62, 0.84, 6.5], ['kamikaze', -0.66, 0.86, 9]]) {
      const h = buildDrone(type);
      h.userData.spot = [x, y, z];
      this.heroes.push(h);
      this.scene.add(h);
    }
  }

  animate(o, t, dt, { glow = 0.35, tilt = 0, roll = 0 } = {}) {
    const u = o.userData;
    if (u.toy) { tilt *= 0.25; u.key.rotation.y += dt * 5; } // o rosto fica virado para o jogador
    u.rotors.forEach((r, i) => { r.rotation.y += dt * (i % 2 ? 41 : -41); });
    u.body.rotation.x += (tilt - u.body.rotation.x) * Math.min(1, dt * 6);
    u.body.rotation.z += (roll - u.body.rotation.z) * Math.min(1, dt * 6);
    u.body.position.y = Math.sin(t * 3.1 + o.id) * 0.03;
    u.glow.scale.setScalar(glow);
  }

  // ---- jogo ----
  sync(sim, dt) {
    const t = sim.time, seen = new Set();
    for (const d of sim.drones) {
      seen.add(d.id);
      let o = this.drones.get(d.id);
      if (!o) {
        o = buildDrone(d.type);
        this.drones.set(d.id, o);
        this.scene.add(o);
      }
      const p = toVec(d);
      o.position.set(p.x, p.y, p.z);
      o.lookAt(0, 0, 0);
      const enter = Math.min(1, d.age * 2);
      o.scale.setScalar(SCALE[d.type] * (0.2 + 0.8 * enter));
      const boss = d.type === 'boss';
      const angry = d.beam > 0 ? 0.6 + (1.6 - d.beam) * 1.1 : d.diving ? 0.9 + Math.sin(t * 40) * 0.3 : d.charge ? 0.5 + (0.9 - d.charge) * 1.6 : 0.35;
      this.animate(o, t, dt, { glow: angry, tilt: boss ? 0 : d.diving ? 0.55 : 0.18, roll: boss ? 0 : Math.sin(d.age * d.freq + d.phase) * 0.35 });
      if (d.stun > 0) o.userData.body.rotation.z = Math.sin(d.stun * 9) * 0.8; // tonto
      d.parts?.forEach((q, i) => {
        const { core, material } = o.userData.cores[i];
        material.color.set(q.dead ? 0x1a1512 : q.flash > 0.2 ? 0xffffff : YELLOW);
        core.scale.setScalar(q.dead ? 0.06 : 0.1 + Math.sin(t * 9 + i) * 0.012);
      });
      o.userData.shell.emissive.setRGB(d.flash, d.flash * 0.7, d.flash * 0.4);
    }
    for (const b of sim.bolts) {
      seen.add(b.id);
      let o = this.bolts.get(b.id);
      if (!o) {
        o = this.sprite(RED, 0.9);
        o.add(this.sprite(0xffe0b0, 0.4));
        this.bolts.set(b.id, o);
        this.scene.add(o);
      }
      const p = toVec(b);
      o.position.set(p.x, p.y, p.z);
      o.scale.setScalar(0.85 + Math.sin(t * 50) * 0.15);
    }
    for (const map of [this.drones, this.bolts]) {
      for (const [id, o] of map) {
        if (seen.has(id)) continue;
        this.scene.remove(o);
        if (map === this.drones) dispose(o); else o.traverse((c) => c.material?.dispose());
        map.delete(id);
      }
    }
  }

  sprite(color, scale) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(scale);
    return s;
  }

  addFx(object, life, update, parent = this.scene) {
    parent.add(object);
    this.fx.push({ object, life, age: 0, update, parent });
  }

  explode(target, big = 1) {
    const p = toVec(target), at = new THREE.Vector3(p.x, p.y, p.z);
    const flash = this.sprite(0xffb347, 1);
    flash.position.copy(at);
    this.addFx(flash, 0.35, (k) => { flash.scale.setScalar((1 + k * 4) * big); flash.material.opacity = 1 - k; });
    const smokeMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0x2b2724, transparent: true, depthWrite: false });
    const smoke = new THREE.Sprite(smokeMat);
    smoke.position.copy(at);
    this.addFx(smoke, 1.1, (k) => { smoke.scale.setScalar((0.8 + k * 3) * big); smoke.position.y = at.y + k * 0.7; smokeMat.opacity = 0.6 * (1 - k); });
    if (isToy(target.type)) {
      const toy = toyDebris(target.type);
      toy.position.copy(at);
      this.addFx(toy, 1.7, (k, dt) => {
        for (const m of toy.children) {
          const { v, w, drag } = m.userData;
          if (drag) v.multiplyScalar(Math.exp(-drag * dt));
          v.y -= (drag ? 2.2 : 9.8) * dt;
          m.position.addScaledVector(v, dt);
          m.rotation.x += dt * w;
          m.rotation.y += dt * w * 0.7;
        }
      });
      return;
    }
    const g = new THREE.Group(), chips = mat(0x1d1f21), hot = new THREE.MeshBasicMaterial({ color: 0xff8a1f });
    for (let i = 0; i < 12 * big; i++) {
      const m = new THREE.Mesh(geo.chip, i % 3 ? chips : hot);
      m.scale.setScalar(0.04 + Math.random() * 0.09 * big);
      m.userData.v = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 4);
      g.add(m);
    }
    g.position.copy(at);
    this.addFx(g, 1.2, (k, dt) => {
      for (const m of g.children) {
        m.userData.v.y -= 9.8 * dt;
        m.position.addScaledVector(m.userData.v, dt);
        m.rotation.x += dt * 9;
        m.rotation.y += dt * 7;
      }
    });
  }

  tracer(dist) {
    // Dois feixes que saem dos cantos inferiores e convergem na mira.
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const to = new THREE.Vector3(0, 0, -dist);
    for (const s of [-1, 1]) {
      const from = new THREE.Vector3(s * 0.32, -0.6, -0.6), beam = new THREE.Mesh(geo.box, m);
      beam.position.lerpVectors(from, to, 0.5);
      beam.scale.set(0.02, 0.02, from.distanceTo(to));
      beam.lookAt(to);
      g.add(beam);
    }
    this.addFx(g, 0.08, (k) => { m.opacity = 1 - k; }, this.camera);
  }

  /** Raio do chefe; quando erra, passa ao lado do jogador. */
  beam(boss, missed) {
    const p = toVec(boss), from = new THREE.Vector3(p.x, p.y, p.z);
    const to = new THREE.Vector3(missed ? 1.3 : 0.12, -0.25, 0.5).applyQuaternion(this.camera.quaternion);
    const m = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const b = new THREE.Mesh(geo.box, m);
    b.position.lerpVectors(from, to, 0.5);
    b.lookAt(to);
    this.addFx(b, 0.45, (k) => { const w = 0.28 * (1 - k); b.scale.set(w, w, from.distanceTo(to)); m.opacity = 1 - k * 0.5; });
  }

  pulse() {
    const m = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, side: THREE.BackSide, depthWrite: false });
    const s = new THREE.Mesh(geo.sphere, m);
    this.addFx(s, 0.5, (k) => { s.scale.setScalar(1 + k * 16); m.opacity = 0.6 * (1 - k); });
  }

  clearFx() { for (const f of this.fx) f.age = f.life; }

  render(dt, t) {
    this.light += ((this.lightGoal ?? 1) - this.light) * Math.min(1, dt * 2);
    this.sky.intensity = 1.6 * this.light;
    this.sun.intensity = 2.2 * this.light;
    this.scene.environmentIntensity = this.light;
    for (const f of this.fx) {
      f.age += dt;
      if (f.age < f.life) f.update(f.age / f.life, dt);
      else {
        f.parent.remove(f.object);
        // Peças de brinquedo usam materiais compartilhados: descarta só os próprios.
        if (f.object.userData.own) dispose(f.object);
        else f.object.traverse((o) => o.material?.dispose());
      }
    }
    this.fx = this.fx.filter((f) => f.age < f.life);
    if (this.heroes.length) {
      this.camera.quaternion.identity();
      const h = Math.tan((this.camera.fov * Math.PI) / 360), w = h * this.camera.aspect;
      this.heroes.forEach((o, i) => {
        const [x, y, z] = o.userData.spot;
        o.position.set(x * w * z + Math.sin(t * 0.5 + i * 2) * 0.12, y * h * z + Math.cos(t * 0.7 + i) * 0.1, -z);
        o.lookAt(0, -0.4, 0);
        this.animate(o, t, dt, { tilt: 0.2, roll: Math.sin(t * 0.6 + i) * 0.14 });
      });
    }
    this.renderer.render(this.scene, this.camera);
  }
}

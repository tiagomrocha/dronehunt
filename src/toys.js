// Drones de lata: brinquedos de corda dos anos 60, modelados e pintados em código.
// A frente aponta para +Z. As texturas são equirretangulares, com o rosto em u = 0,25.
import * as THREE from 'three';

const RED = '#c8281e', CREAM = '#f3e3c0', TEAL = '#1f8a8c', BRASS = '#c99a3c', INK = '#1c1512', TIN = '#a9a49a';
const W = 2048, H = 1024, RAD = W / (Math.PI * 2); // pixels por radiano
const TAU = Math.PI * 2;

const LOOK = {
  kamikaze: { top: RED, mid: CREAM, low: TEAL, motor: RED, blade: CREAM, tip: RED },
  gunner: { top: TEAL, mid: CREAM, low: RED, motor: TEAL, blade: CREAM, tip: TEAL },
};
export const isToy = (type) => type in LOOK;

// ---- pintura ----
function seeded(s) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function paint(type) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), k = LOOK[type], rnd = seeded(type.length * 977);
  const y = (lat) => H / 2 - lat * RAD, band = (a, b, color) => { g.fillStyle = color; g.fillRect(0, y(a), W, y(b) - y(a)); };
  band(1.6, 0.42, k.top);
  band(0.42, -0.5, k.mid);
  band(-0.5, -1.6, k.low);
  // Filetes e raios litografados
  band(0.46, 0.41, BRASS); band(0.4, 0.375, INK);
  band(-0.46, -0.51, BRASS); band(-0.435, -0.45, INK);
  g.fillStyle = CREAM;
  for (let i = 0; i < 16; i++) {
    const x = (i + 0.5) * (W / 16);
    g.beginPath(); g.moveTo(x - 9, y(0.62)); g.lineTo(x + 9, y(0.62)); g.lineTo(x, y(1.15)); g.fill();
    star(g, x, y(-0.72), 22, CREAM);
  }
  // Costura e rebites
  for (const lat of [0.52, -0.57]) {
    for (let i = 0; i < 32; i++) rivet(g, (i * W) / 32, y(lat), 8);
  }
  // Losangos nas laterais e nas costas
  for (let i = 0; i < 8; i++) {
    const x = W * 0.5 + (i * W) / 14.5;
    g.fillStyle = i % 2 ? k.top : k.low;
    g.beginPath(); g.moveTo(x, y(0.27)); g.lineTo(x + 46, y(-0.03)); g.lineTo(x, y(-0.33)); g.lineTo(x - 46, y(-0.03)); g.fill();
  }
  face(g, W * 0.25, H / 2, type, k);
  wear(g, rnd);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function star(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.42 : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.fill();
}

function rivet(g, x, y, r) {
  g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(x + 2, y + 3, r, 0, 7); g.fill();
  g.fillStyle = BRASS; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x - 2, y - 3, r * 0.4, 0, 7); g.fill();
}

function face(g, cx, cy, type, k) {
  const gunner = type === 'gunner';
  g.lineJoin = g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.save();
    g.translate(cx + s * 225, cy - 62);
    g.scale(s, 1);
    // Bochecha
    g.fillStyle = 'rgba(226,92,64,.55)';
    g.beginPath(); g.arc(75, 128, 40, 0, 7); g.fill();
    // Olho bravo, cortado pela sobrancelha
    g.save();
    g.beginPath(); g.moveTo(-92, 8); g.lineTo(100, -78); g.lineTo(120, 90); g.lineTo(-92, 90); g.clip();
    g.fillStyle = '#fffaf0'; g.strokeStyle = INK; g.lineWidth = 9;
    g.beginPath(); g.ellipse(0, 10, 76, 66, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = gunner ? RED : TEAL; g.beginPath(); g.arc(-20, 18, 36, 0, 7); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(-22, 19, 20, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-32, 8, 9, 0, 7); g.fill();
    g.restore();
    g.fillStyle = INK;
    g.beginPath(); g.moveTo(-96, 22); g.lineTo(-88, -18); g.lineTo(104, -104); g.lineTo(98, -62); g.closePath(); g.fill();
    g.restore();
  }
  // Boca
  const mouth = new Path2D();
  if (gunner) mouth.roundRect(cx - 190, cy + 132, 380, 92, 40);
  else {
    mouth.moveTo(cx - 290, cy + 70);
    mouth.quadraticCurveTo(cx, cy + 205, cx + 290, cy + 70);
    mouth.quadraticCurveTo(cx + 190, cy + 290, cx, cy + 296);
    mouth.quadraticCurveTo(cx - 190, cy + 290, cx - 290, cy + 70);
  }
  g.fillStyle = gunner ? '#fffaf0' : '#5d0f0c';
  g.fill(mouth);
  g.save();
  g.clip(mouth);
  if (gunner) { // dentes cerrados
    g.strokeStyle = INK; g.lineWidth = 7;
    g.beginPath(); g.moveTo(cx - 200, cy + 178); g.lineTo(cx + 200, cy + 178);
    for (let x = -150; x <= 150; x += 50) { g.moveTo(cx + x, cy + 130); g.lineTo(cx + x, cy + 226); }
    g.stroke();
  } else { // serra de tubarão
    g.fillStyle = '#fffaf0'; g.strokeStyle = INK; g.lineWidth = 5;
    for (let i = -6; i <= 6; i++) {
      const x = cx + i * 46, up = cy + 137 - i * i * 1.9, low = cy + 296 - i * i * 3.6;
      g.beginPath(); g.moveTo(x - 24, up - 26); g.lineTo(x + 24, up - 26); g.lineTo(x, up + 62); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x + 1, low + 14); g.lineTo(x + 45, low + 14); g.lineTo(x + 23, low - 48); g.closePath(); g.fill(); g.stroke();
    }
  }
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 11; g.stroke(mouth);
  // Assento da lente
  g.fillStyle = k.top; g.beginPath(); g.arc(cx, cy, 128, 0, 7); g.fill();
  g.strokeStyle = INK; g.lineWidth = 7; g.stroke();
}

function wear(g, rnd) {
  // Tinta lascada: bordas claras com a lata aparecendo
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W, y = H * (0.12 + rnd() * 0.76), r = 3 + rnd() ** 3 * 26;
    const blob = new Path2D();
    for (let a = 0; a < 9; a++) {
      const q = r * (0.55 + rnd() * 0.6);
      blob.lineTo(x + Math.cos((a / 9) * TAU) * q * 1.3, y + Math.sin((a / 9) * TAU) * q);
    }
    blob.closePath();
    g.strokeStyle = 'rgba(60,30,15,.55)'; g.lineWidth = 3; g.stroke(blob);
    g.fillStyle = rnd() < 0.3 ? '#7c4a2a' : TIN; g.fill(blob);
  }
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1.5;
  for (let i = 0; i < 60; i++) {
    const x = rnd() * W, y = rnd() * H;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 90 - 45, y + rnd() * 40 - 20); g.stroke();
  }
  // Sujeira acumulada nas emendas
  for (const lat of [0.44, -0.48]) {
    const y = H / 2 - lat * RAD, s = g.createLinearGradient(0, y - 30, 0, y + 30);
    s.addColorStop(0, 'rgba(50,28,12,0)'); s.addColorStop(0.5, 'rgba(50,28,12,.32)'); s.addColorStop(1, 'rgba(50,28,12,0)');
    g.fillStyle = s; g.fillRect(0, y - 30, W, 60);
  }
}

/** Disco da hélice girando: borrão com as pontas coloridas. */
function paintRotor(k) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * TAU, soft = 0.24 + 0.5 * Math.max(0, Math.cos(a * 2)) ** 3;
    for (const [r0, r1, color] of [[14, 100, k.blade], [100, 126, k.tip]]) {
      g.globalAlpha = soft * (color === k.tip ? 1.35 : 1);
      g.fillStyle = color;
      g.beginPath(); g.arc(0, 0, r1, a, a + TAU / 88); g.arc(0, 0, r0, a + TAU / 88, a, true); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- geometria ----
const lathe = (points, n = 40) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n, -Math.PI / 2);

function half(top) {
  const g = new THREE.SphereGeometry(0.33, 24, 10, 0, TAU, top ? 0 : Math.PI / 2, Math.PI / 2), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) / 2 + (top ? 0.5 : 0));
  return g;
}

function gearGeometry() {
  const s = new THREE.Shape(), n = 10;
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * TAU, r = i % 4 < 2 ? 1 : 0.76;
    s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.holes.push(new THREE.Path().absarc(0, 0, 0.32, 0, TAU, true));
  return new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false, curveSegments: 8 });
}

class Helix extends THREE.Curve {
  getPoint(t, v = new THREE.Vector3()) { return v.set(Math.cos(t * TAU * 5) * 0.4, (t - 0.5) * 2.4, Math.sin(t * TAU * 5) * 0.4); }
}

let kit;
function parts() {
  if (kit) return kit;
  // Perfil do Atirador: tambor abaulado; o v da textura segue a altura.
  const drum = lathe(Array.from({ length: 29 }, (_, i) => {
    const a = (i / 28 - 0.5) * Math.PI; // superelipse: mais quadrada que a esfera
    return [Math.max(0.001, 0.338 * Math.cos(a) ** 0.62), 0.29 * Math.sign(a) * Math.abs(Math.sin(a)) ** 0.85];
  }));
  const pos = drum.attributes.position, uv = drum.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 + Math.asin(Math.max(-1, Math.min(1, pos.getY(i) / 0.29))) / Math.PI);
  const metal = (color, roughness = 0.3, metalness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  kit = {
    geo: {
      kamikaze: new THREE.SphereGeometry(0.33, 40, 28),
      gunner: drum,
      ball: new THREE.SphereGeometry(1, 20, 14),
      rod: new THREE.CylinderGeometry(1, 1, 1, 14),
      cone: new THREE.CylinderGeometry(0.55, 1, 1, 18),
      ring: new THREE.TorusGeometry(1, 0.2, 10, 32),
      loop: new THREE.TorusGeometry(1, 0.3, 8, 22),
      disc: new THREE.CircleGeometry(1, 32),
      blade: new THREE.BoxGeometry(1, 0.05, 0.14),
      top: half(true),
      bottom: half(false),
      gear: gearGeometry(),
      spring: new THREE.TubeGeometry(new Helix(), 90, 0.07, 5),
      paper: new THREE.PlaneGeometry(1, 0.6),
    },
    // Materiais que nenhuma instância altera são compartilhados.
    brass: metal(BRASS), steel: metal('#b9b4a8', 0.35), dark: metal('#2a2320', 0.5, 0.4),
    glint: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    skin: {}, enamel: {}, rotor: {},
  };
  for (const [type, k] of Object.entries(LOOK)) {
    kit.skin[type] = paint(type);
    kit.enamel[type] = { motor: metal(k.motor, 0.25, 0.2), cream: metal(CREAM, 0.3, 0.15) };
    kit.rotor[type] = new THREE.MeshBasicMaterial({ map: paintRotor(k), transparent: true, side: THREE.DoubleSide, depthWrite: false });
  }
  return kit;
}

function add(parent, geometry, material, [x, y, z], scale, rot) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  if (typeof scale === 'number') m.scale.setScalar(scale); else m.scale.set(...scale);
  if (rot) m.rotation.set(...rot);
  parent.add(m);
  return m;
}

/** Mesmo contrato de buildDrone em world.js: devolve um Group com userData. */
export function buildToy(type, glowMap) {
  const { geo, brass, steel, dark, glint, skin, enamel, rotor } = parts();
  const { motor, cream } = enamel[type];
  const root = new THREE.Group(), body = new THREE.Group(), gunner = type === 'gunner';
  root.add(body);
  const shell = new THREE.MeshStandardMaterial({ map: skin[type], roughness: 0.27, metalness: 0.18 });
  add(body, geo[type], shell, [0, 0, 0], 1);

  // Lente: aro de latão, vidro vermelho aceso e um brilho
  const lens = new THREE.MeshStandardMaterial({ color: 0xff2412, emissive: 0xd01405, emissiveIntensity: 0.6, roughness: 0.08, metalness: 0 });
  add(body, geo.rod, dark, [0, 0, 0.315], [0.108, 0.07, 0.108], [Math.PI / 2, 0, 0]);
  add(body, geo.ring, brass, [0, 0, 0.345], 0.107);
  const eye = add(body, geo.ball, lens, [0, 0, 0.335], [0.094, 0.094, 0.062]);
  add(body, geo.ball, glint, [-0.034, 0.038, 0.383], [0.017, 0.012, 0.006]);

  // Corda no topo
  const key = new THREE.Group();
  key.position.set(0, gunner ? 0.29 : 0.33, -0.02);
  add(key, geo.rod, brass, [0, 0.05, 0], [0.018, 0.12, 0.018]);
  for (const s of [-1, 1]) add(key, geo.loop, brass, [s * 0.062, 0.15, 0], [0.056, 0.056, 0.05]);
  body.add(key);

  const rotors = [], reach = 0.6, size = 0.27, lift = 0.17; // braços acima dos olhos
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * TAU, x = Math.sin(a) * reach, z = Math.cos(a) * reach;
    add(body, geo.rod, motor, [x * 0.7, lift, z * 0.7], [0.034, 0.36, 0.034], [Math.PI / 2, a, 0, 'YXZ']);
    add(body, geo.ball, motor, [x, lift, z], [0.1, 0.085, 0.1]);
    add(body, geo.ring, cream, [x, lift, z], [0.096, 0.096, 0.09], [Math.PI / 2, 0, 0]);
    add(body, geo.rod, steel, [x, lift + 0.09, z], [0.014, 0.09, 0.014]);
    const spin = new THREE.Group();
    spin.position.set(x, lift + 0.135, z);
    add(spin, geo.disc, rotor[type], [0, 0, 0], size, [-Math.PI / 2, 0, 0]);
    add(spin, geo.ball, brass, [0, 0.008, 0], [0.032, 0.026, 0.032]);
    body.add(spin);
    rotors.push(spin);
  }

  if (gunner) {
    // Canhõezinhos de rolha
    for (const s of [-1, 1]) {
      add(body, geo.ball, motor, [s * 0.25, -0.24, 0.1], 0.085);
      add(body, geo.rod, steel, [s * 0.25, -0.24, 0.27], [0.044, 0.3, 0.044], [Math.PI / 2, 0, 0]);
      add(body, geo.ring, brass, [s * 0.25, -0.24, 0.42], 0.05);
      add(body, geo.ball, cream, [s * 0.25, -0.24, 0.42], [0.036, 0.036, 0.03]);
    }
  } else {
    // Espoleta de bomba embaixo
    add(body, geo.cone, brass, [0, -0.35, 0], [0.09, 0.08, 0.09], [Math.PI, 0, 0]);
    add(body, geo.ball, motor, [0, -0.4, 0], 0.045);
  }

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: 0xff2a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.set(0, 0, 0.44);
  body.add(glow);
  // `own`: só o que é exclusivo desta instância e precisa de dispose.
  root.userData = { body, rotors, eye, glow, key, cores: [], own: [shell, lens, glow.material], shell, toy: true };
  return root;
}

/** Peças que voam quando o brinquedo quebra. */
export function toyDebris(type) {
  const { geo, brass, steel, skin } = parts(), g = new THREE.Group(), own = [];
  const make = (o) => { const m = new THREE.MeshStandardMaterial(o); own.push(m); return m; };
  const tin = make({ map: skin[type], roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide });
  const fling = (mesh, speed, up = 1.5) => {
    mesh.userData.v = new THREE.Vector3().randomDirection().multiplyScalar(speed);
    mesh.userData.v.y += up;
    mesh.userData.w = 4 + Math.random() * 9;
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0);
  };
  fling(add(g, geo.top, tin, [0, 0.05, 0], 1), 1.6, 3.2);
  fling(add(g, geo.bottom, tin, [0, -0.05, 0], 1), 1.6, 0.5);
  for (let i = 0; i < 4; i++) fling(add(g, geo.spring, steel, [0, 0, 0], 0.09 + Math.random() * 0.06), 3.2, 2);
  for (let i = 0; i < 5; i++) fling(add(g, geo.gear, i % 2 ? steel : brass, [0, 0, 0], 0.07 + Math.random() * 0.07), 3.6, 2);
  const papers = [RED, CREAM, TEAL, '#f0b429'].map((color) => { const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }); own.push(m); return m; });
  for (let i = 0; i < 26; i++) {
    const p = add(g, geo.paper, papers[i % 4], [0, 0, 0], 0.06 + Math.random() * 0.04);
    fling(p, 2 + Math.random() * 2.6, 1.6);
    p.userData.drag = 2.6; // confete flutua
  }
  g.userData.own = own;
  return g;
}

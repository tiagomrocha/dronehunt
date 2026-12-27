import * as THREE from 'three';
import { UPGRADES } from './upgrades.js';
import { toVec, TYPES, wrapAngle, headingOf } from './sim.js';

const YELLOW = '#ffc414', RED = '#ff3b2a', WHITE = '#fff';
const $ = (id) => document.getElementById(id);
const v = new THREE.Vector3(), inv = new THREE.Quaternion();

/** Mira, radar e setas em um canvas 2D; números e barras no DOM. */
export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.shown = {};
    this.popups = [];
    this.hurts = [];
    this.kick = 0;
  }

  resize(w, h, safeTop) {
    const r = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = w * r;
    this.canvas.height = h * r;
    this.g.setTransform(r, 0, 0, r, 0, 0);
    Object.assign(this, { w, h, safeTop });
  }

  /** Aviso curto acima da mira. */
  say(text, color = YELLOW) { this.call = { text, color, age: 0 }; }

  reset() { this.call = null; this.popups = []; this.hurts = []; this.shown = {}; }

  set(key, value, apply) {
    if (this.shown[key] === value) return;
    this.shown[key] = value;
    apply(value);
  }

  banner(text, sub = '') {
    const b = $('banner');
    b.firstElementChild.textContent = text;
    b.lastElementChild.textContent = sub;
    b.classList.remove('show');
    void b.offsetWidth; // reinicia a animação
    b.classList.add('show');
  }

  popup(target, text) { this.popups.push({ ...toVec(target), text, age: 0 }); }
  hurt(az) { this.hurts.push({ az, age: 0 }); }

  update(sim) {
    this.set('score', sim.score, (s) => { $('score').textContent = s.toLocaleString('pt-BR'); });
    this.set('wave', Math.max(1, sim.wave), (s) => { $('wave').textContent = `Onda ${s}`; });
    this.set('combo', sim.combo, (s) => { $('combo').textContent = s > 1 ? `x${s}` : ''; });
    this.set('hp', Math.ceil(sim.health), (s) => {
      $('hp').style.transform = `scaleX(${s / 100})`;
      $('hpn').textContent = s;
      $('life').classList.toggle('low', s <= 30);
    });
    this.set('shield', sim.shield, (s) => { $('shield').textContent = s ? `Escudo ${s}` : ''; });
    const boss = sim.drones.find((d) => d.parts);
    this.set('boss', boss ? Math.ceil((boss.parts.reduce((n, p) => n + Math.max(0, p.hp), Math.max(0, boss.hp)) / boss.maxHp) * 100) : -1, (s) => {
      $('boss').hidden = s < 0;
      $('bosshp').style.transform = `scaleX(${Math.max(0, s) / 100})`;
    });
    this.set('open', !!boss?.parts.every((p) => p.dead), (open) => { $('bosstip').textContent = open ? 'Blindagem rompida: atire no centro' : 'Destrua os reatores'; });
    this.set('emp', Math.floor(sim.emp * 100), (s) => {
      $('emp').style.setProperty('--p', `${s}%`);
      $('emp').disabled = s < 100;
    });
  }

  /** Mostra as melhorias; onPick recebe a chave escolhida. */
  offer(sim, onPick) {
    $('cards').replaceChildren(...sim.choices.map((key) => {
      const u = UPGRADES[key], level = sim.levels[key] || 0, b = document.createElement('button');
      b.className = 'card';
      const [name, text, lv] = ['strong', 'span', 'small'].map((n) => b.appendChild(document.createElement(n)));
      name.textContent = u.name;
      text.textContent = u.text;
      lv.textContent = u.max === Infinity ? 'Uso imediato' : `Nível ${level + 1} de ${u.max}`;
      b.addEventListener('click', () => onPick(key));
      return b;
    }));
  }

  draw(sim, camera, dt) {
    const { g, w, h } = this, cx = w / 2, cy = h / 2;
    g.clearRect(0, 0, w, h);
    inv.copy(camera.quaternion).invert();
    const half = Math.tan((camera.fov * Math.PI) / 360), px = cy / half; // pixels por unidade em z=1
    const project = (p) => {
      v.set(p.x, p.y, p.z).applyQuaternion(inv);
      const front = v.z < -0.05;
      const x = cx + (v.x / -v.z) * px, y = cy - (v.y / -v.z) * px;
      return { x, y, on: front && x > 0 && x < w && y > 0 && y < h, angle: Math.atan2(-v.y, v.x) };
    };
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const target = sim.targetAt(dir);

    // Ameaças: colchetes na tela, setas fora dela
    g.lineWidth = 2;
    g.font = '700 14px "Barlow Condensed", sans-serif';
    g.textAlign = 'center';
    const parts = sim.drones.flatMap((d) => d.parts?.filter((p) => !p.dead) || []);
    for (const p of parts) {
      const s = project(toVec(p));
      if (!s.on) continue;
      g.strokeStyle = p === target ? WHITE : YELLOW;
      g.lineWidth = p === target ? 4 : 2;
      g.beginPath();
      g.arc(s.x, s.y, Math.max(12, (p.radius * 1.2 * px) / p.dist), 0, 7);
      g.stroke();
    }
    g.lineWidth = 2;
    for (const d of [...sim.drones, ...sim.bolts]) {
      const p = project(toVec(d)), hot = d.diving || d.beam > 0 || !d.type;
      if (d.parts?.some((q) => !q.dead) && p.on) continue; // só os reatores são alvo
      if (p.on) {
        const s = Math.max(15, (d.radius * 1.35 * px) / d.dist);
        if (s > w * 0.6) continue;
        g.strokeStyle = hot ? RED : d === target ? YELLOW : 'rgba(255,255,255,.75)';
        g.beginPath();
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          g.moveTo(p.x + a * s, p.y + b * s * 0.6);
          g.lineTo(p.x + a * s, p.y + b * s);
          g.lineTo(p.x + a * s * 0.6, p.y + b * s);
        }
        g.stroke();
        if (d.type) this.text(`${Math.round(d.dist)} m`, p.x, p.y + s + 16, hot ? RED : WHITE);
        if (d.stun > 0) this.text('Tonto: dano x2', p.x, p.y - s - 14, YELLOW, 18);
        if (d.type === 'heavy') {
          g.fillStyle = 'rgba(0,0,0,.5)';
          g.fillRect(p.x - s, p.y - s - 9, s * 2, 4);
          g.fillStyle = YELLOW;
          g.fillRect(p.x - s, p.y - s - 9, s * 2 * Math.max(0, d.hp / TYPES.heavy.hp), 4);
        }
      } else {
        const r = Math.min(w, h) * 0.36, near = Math.max(0, 1 - d.dist / 24);
        g.save();
        g.translate(cx + Math.cos(p.angle) * r, cy + Math.sin(p.angle) * r);
        g.rotate(p.angle);
        g.globalAlpha = 0.5 + near * 0.5;
        g.fillStyle = hot || d.dist < 9 ? RED : YELLOW;
        const k = 10 + near * 10;
        g.beginPath();
        g.moveTo(k, 0); g.lineTo(-k * 0.5, -k * 0.75); g.lineTo(-k * 0.1, 0); g.lineTo(-k * 0.5, k * 0.75);
        g.fill();
        g.restore();
      }
    }

    // Mira + aquecimento
    this.kick = Math.max(0, this.kick - dt * 8);
    const r = 20 + this.kick * 7;
    g.strokeStyle = g.fillStyle = sim.overheated ? RED : target ? YELLOW : WHITE;
    g.shadowColor = 'rgba(0,0,0,.6)';
    g.shadowBlur = 4;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      g.lineTo(cx + Math.cos(a) * (r + 10), cy + Math.sin(a) * (r + 10));
    }
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, 2.2, 0, 7);
    g.fill();
    if (sim.heat > 0.02) {
      g.lineWidth = 4;
      g.strokeStyle = sim.overheated || sim.heat > 0.75 ? RED : YELLOW;
      g.beginPath();
      g.arc(cx, cy, 42, Math.PI / 2 - sim.heat * 1.2, Math.PI / 2 + sim.heat * 1.2);
      g.stroke();
    }
    g.shadowBlur = 0;
    if (sim.overheated) this.text('Superaqueceu', cx, cy + 68, RED, 18);

    // Aviso de desvio e resposta
    if (sim.danger() <= sim.stats().dodgeWindow && sim.dodgeLeft === 0) {
      this.text('DESVIE', cx, cy - 96, RED, 46);
      if (this.hint) this.text(this.hint, cx, cy - 68, WHITE, 24);
    }
    else if (this.call) {
      this.call.age += dt;
      g.globalAlpha = Math.max(0, 1 - this.call.age / 1.1);
      this.text(this.call.text, cx, cy - 72, this.call.color, 32);
      g.globalAlpha = 1;
      if (this.call.age > 1.1) this.call = null;
    }

    // Pontos
    for (const p of this.popups) {
      p.age += dt;
      const s = project(p);
      if (!s.on) continue;
      g.globalAlpha = Math.max(0, 1 - p.age / 0.9);
      this.text(p.text, s.x, s.y - 20 - p.age * 45, YELLOW, 26);
    }
    g.globalAlpha = 1;
    this.popups = this.popups.filter((p) => p.age < 0.9);

    // De onde veio o golpe
    const heading = headingOf(dir);
    for (const q of this.hurts) {
      q.age += dt;
      const a = wrapAngle(q.az - heading) - Math.PI / 2;
      g.globalAlpha = Math.max(0, 1 - q.age / 1.2);
      g.strokeStyle = RED;
      g.lineWidth = 12;
      g.beginPath();
      g.arc(cx, cy, Math.min(w, h) * 0.3, a - 0.35, a + 0.35);
      g.stroke();
    }
    g.globalAlpha = 1;
    this.hurts = this.hurts.filter((q) => q.age < 1.2);
    this.radar(sim, heading, half * camera.aspect);
  }

  text(s, x, y, color, size = 14) {
    const { g } = this;
    g.font = `700 ${size}px "Barlow Condensed", sans-serif`;
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,.65)';
    g.strokeText(s, x, y);
    g.fillStyle = color;
    g.fillText(s, x, y);
    g.lineWidth = 2;
  }

  radar(sim, heading, tanHalf) {
    const { g, w } = this, R = 44, x = w - R - 16, y = this.safeTop + R + 14;
    g.fillStyle = 'rgba(16,16,14,.62)';
    g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
    const a = Math.atan(tanHalf);
    g.fillStyle = 'rgba(255,255,255,.2)';
    g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, -Math.PI / 2 - a, -Math.PI / 2 + a); g.fill();
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(255,255,255,.35)';
    for (const k of [0.5, 1]) { g.beginPath(); g.arc(x, y, R * k, 0, 7); g.stroke(); }
    g.fillStyle = WHITE;
    g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill();
    for (const d of [...sim.drones, ...sim.bolts]) {
      const rel = wrapAngle(d.az - heading), q = Math.min(1, d.dist / 25) * (R - 4);
      g.fillStyle = d.diving || !d.type ? RED : YELLOW;
      g.beginPath();
      g.arc(x + Math.sin(rel) * q, y - Math.cos(rel) * q, d.type === 'boss' ? 7 : d.type === 'heavy' ? 5 : d.type ? 3.5 : 2, 0, 7);
      g.fill();
    }
  }
}

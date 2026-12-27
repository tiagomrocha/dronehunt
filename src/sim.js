// Simulação do jogo: sem DOM e sem Three.js, para poder ser testada no Node.
//
// O jogador fica na origem. Cada ameaça é guardada em coordenadas esféricas:
//   az   azimute em radianos (0 = -Z, positivo = direita)
//   el   elevação em radianos (positivo = acima)
//   dist distância em metros

export const TYPES = {
  // Kamikaze: ziguezagueia e mergulha em cima do jogador.
  kamikaze: { hp: 1, speed: 3.2, radius: 0.5, damage: 15, score: 100, weave: 2.6 },
  // Atirador: para a uma certa distância, orbita e dispara.
  gunner: { hp: 2, speed: 3.6, radius: 0.55, damage: 20, score: 200, weave: 1.4, hold: 10 },
  // Pesado: lento, aguenta muito, bate forte.
  heavy: { hp: 7, speed: 1.7, radius: 1.0, damage: 35, score: 400, weave: 0.6 },
};

export const RULES = {
  maxHealth: 100,
  fireInterval: 0.17,
  heatPerShot: 0.075,
  coolRate: 0.42, // por segundo, com o gatilho solto
  coolFiring: 0.18, // atirando: ~4 s de rajada contínua até superaquecer
  overheatResume: 0.3,
  aimAssist: 0.021, // ~1,2° de tolerância
  contact: 0.9,
  diveAt: 7,
  diveBoost: 1.9,
  boltSpeed: 6.5,
  boltDamage: 8,
  boltRadius: 0.28,
  chargeTime: 0.9,
  comboWindow: 4,
  maxCombo: 5,
  empKills: 8,
  empRange: 16,
  empDamage: 4,
  breakTime: 3,
  healPerWave: 12,
};

const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrapAngle = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

export function toVec({ az, el, dist }) {
  const c = Math.cos(el) * dist;
  return { x: Math.sin(az) * c, y: Math.sin(el) * dist, z: -Math.cos(az) * c };
}

export const headingOf = (dir) => Math.atan2(dir.x, -dir.z);

export function angleBetween(dir, target) {
  const v = toVec({ az: target.az, el: target.el, dist: 1 });
  return Math.acos(clamp(dir.x * v.x + dir.y * v.y + dir.z * v.z, -1, 1));
}

/** Composição da onda n (a partir de 1). */
export function waveSpec(n) {
  const list = [];
  const add = (type, count) => { for (let i = 0; i < count; i++) list.push(type); };
  add('kamikaze', 3 + Math.floor(n * 1.3));
  add('gunner', n < 2 ? 0 : Math.floor(n * 0.7));
  add('heavy', n < 3 ? 0 : Math.floor(n / 3));
  return {
    list,
    // A onda 1 vem pela frente; a partir da 4 eles surgem de qualquer lado.
    spread: Math.min(Math.PI, (50 + (n - 1) * 45) * Math.PI / 180),
    interval: Math.max(0.7, 2.3 - n * 0.16),
    maxAlive: Math.min(9, 3 + Math.floor(n * 0.7)),
    speed: Math.min(1.7, 1 + (n - 1) * 0.06),
  };
}

export class Sim {
  constructor({ random = Math.random } = {}) {
    this.random = random;
    this.events = [];
    this.reset();
  }

  reset() {
    Object.assign(this, {
      time: 0, health: RULES.maxHealth, score: 0, kills: 0, shots: 0, hits: 0,
      combo: 1, comboLeft: 0, heat: 0, overheated: false, fireLeft: 0,
      emp: 0, wave: 0, breakLeft: RULES.breakTime, queue: [], spec: null, spawnLeft: 0,
      drones: [], bolts: [], over: false, nextId: 1,
    });
    this.events.length = 0;
    this.emit('incoming', { wave: 1 });
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { return this.events.splice(0); }

  /** @param {{dir:{x,y,z}, firing:boolean}} input dir = vetor unitário da mira */
  step(dt, input) {
    if (this.over) return;
    this.time += dt;
    if (this.comboLeft > 0 && (this.comboLeft -= dt) <= 0) this.combo = 1;
    this.updateWeapon(dt, input);
    this.updateWave(dt, headingOf(input.dir));
    this.updateDrones(dt);
    this.updateBolts(dt);
  }

  updateWave(dt, heading) {
    if (this.breakLeft > 0) {
      if ((this.breakLeft -= dt) > 0) return;
      this.wave++;
      this.spec = waveSpec(this.wave);
      this.queue = this.shuffle(this.spec.list.slice());
      this.spawnLeft = 0;
      this.emit('wave', { wave: this.wave });
    }
    this.spawnLeft -= dt;
    if (this.queue.length && this.spawnLeft <= 0 && this.drones.length < this.spec.maxAlive) {
      this.spawn(this.queue.pop(), heading);
      this.spawnLeft = this.spec.interval * (0.75 + this.random() * 0.5);
    }
    if (!this.queue.length && !this.drones.length && !this.bolts.length) {
      this.health = Math.min(RULES.maxHealth, this.health + RULES.healPerWave);
      this.breakLeft = RULES.breakTime;
      this.emit('cleared', { wave: this.wave });
      this.emit('incoming', { wave: this.wave + 1 });
    }
  }

  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  spawn(type, heading) {
    const t = TYPES[type], r = this.random;
    const drone = {
      id: this.nextId++, type, hp: t.hp, radius: t.radius,
      az: wrapAngle(heading + (r() * 2 - 1) * this.spec.spread),
      el: 0.12 + r() * 0.5,
      dist: 20 + r() * 5,
      targetEl: 0.02 + r() * 0.35,
      phase: r() * TAU, freq: 1 + r() * 0.9, side: r() < 0.5 ? -1 : 1,
      speed: t.speed * this.spec.speed,
      diving: false, charge: 0, reload: 1 + r() * 1.5, age: 0, flash: 0,
    };
    this.drones.push(drone);
    this.emit('spawn', { drone });
    return drone;
  }

  updateDrones(dt) {
    for (const d of this.drones) {
      const t = TYPES[d.type];
      d.age += dt;
      d.flash = Math.max(0, d.flash - dt * 6);
      if (t.hold && d.dist <= t.hold) {
        // Órbita com tiro telegrafado.
        d.az = wrapAngle(d.az + d.side * 0.13 * dt);
        d.el += (d.targetEl + Math.sin(d.age * d.freq + d.phase) * 0.06 - d.el) * dt * 1.5;
        if (d.charge > 0) {
          if ((d.charge -= dt) <= 0) {
            d.charge = 0;
            d.reload = 2.6 + this.random() * 1.6;
            const bolt = { id: this.nextId++, az: d.az, el: d.el, dist: d.dist - 0.6, radius: RULES.boltRadius };
            this.bolts.push(bolt);
            this.emit('bolt', { bolt });
          }
        } else if ((d.reload -= dt) <= 0) {
          d.charge = RULES.chargeTime;
          this.emit('charge', { drone: d });
        }
        continue;
      }
      if (!t.hold && !d.diving && d.dist < RULES.diveAt) {
        d.diving = true;
        this.emit('dive', { drone: d });
      }
      if (d.diving) {
        d.dist -= d.speed * RULES.diveBoost * dt;
        d.el += (0 - d.el) * dt * 2;
      } else {
        const sway = Math.sin(d.age * d.freq + d.phase) * t.weave;
        d.dist -= d.speed * dt;
        d.az = wrapAngle(d.az + (sway / Math.max(d.dist, 4)) * dt);
        d.el += (d.targetEl + Math.cos(d.age * d.freq * 1.3 + d.phase) * 0.07 - d.el) * dt;
      }
      if (d.dist <= RULES.contact) {
        d.dead = true;
        this.emit('impact', { drone: d });
        this.hurt(t.damage, d.az);
      }
    }
    this.drones = this.drones.filter((d) => !d.dead);
  }

  updateBolts(dt) {
    for (const b of this.bolts) {
      b.dist -= RULES.boltSpeed * dt;
      b.el += (0 - b.el) * dt * 0.4;
      if (b.dist <= 0.5) {
        b.dead = true;
        this.hurt(RULES.boltDamage, b.az);
      }
    }
    this.bolts = this.bolts.filter((b) => !b.dead);
  }

  hurt(amount, az) {
    if (this.over) return;
    this.health = Math.max(0, this.health - amount);
    this.combo = 1;
    this.comboLeft = 0;
    this.emit('hurt', { amount, az });
    if (this.health === 0) {
      this.over = true;
      this.emit('over');
    }
  }

  /** Ameaça sob a mira (a mais próxima), ou null. */
  targetAt(dir) {
    let best = null;
    for (const t of [...this.drones, ...this.bolts]) {
      if (t.dead) continue;
      const tolerance = Math.atan((t.radius * 1.2) / t.dist) + RULES.aimAssist;
      if (angleBetween(dir, t) <= tolerance && (!best || t.dist < best.dist)) best = t;
    }
    return best;
  }

  updateWeapon(dt, { dir, firing }) {
    this.heat = Math.max(0, this.heat - (firing && !this.overheated ? RULES.coolFiring : RULES.coolRate) * dt);
    if (this.overheated && this.heat <= RULES.overheatResume) this.overheated = false;
    this.fireLeft = Math.max(0, this.fireLeft - dt);
    if (!firing || this.overheated || this.fireLeft > 0) return;
    this.fireLeft = RULES.fireInterval;
    this.shots++;
    this.heat += RULES.heatPerShot;
    if (this.heat >= 1) {
      this.heat = 1;
      this.overheated = true;
      this.emit('overheat');
    }
    const target = this.targetAt(dir);
    this.emit('shot', { dist: target ? target.dist : 40, hit: !!target });
    if (!target) return;
    this.hits++;
    this.damage(target, 1);
    this.sweep();
  }

  damage(target, amount) {
    if (!target.type) { // projétil inimigo
      target.dead = true;
      this.score += 25 * this.combo;
      this.emit('boltDown', { bolt: target });
      return;
    }
    target.hp -= amount;
    target.flash = 1;
    if (target.hp > 0) {
      this.emit('hit', { drone: target });
      return;
    }
    target.dead = true;
    this.kills++;
    const points = TYPES[target.type].score * this.combo;
    this.score += points;
    this.combo = Math.min(RULES.maxCombo, this.combo + 1);
    this.comboLeft = RULES.comboWindow;
    const before = this.emp;
    this.emp = Math.min(1, this.emp + 1 / RULES.empKills + 1e-9);
    this.emit('kill', { drone: target, points });
    if (before < 1 && this.emp >= 1) this.emit('empReady');
  }

  sweep() {
    this.drones = this.drones.filter((d) => !d.dead);
    this.bolts = this.bolts.filter((b) => !b.dead);
  }

  fireEmp() {
    if (this.over || this.emp < 1) return false;
    this.emit('emp');
    for (const t of [...this.drones, ...this.bolts]) {
      if (t.dist <= RULES.empRange) this.damage(t, RULES.empDamage);
    }
    this.sweep();
    this.emp = 0; // zera depois: abates do próprio pulso não recarregam
    return true;
  }
}

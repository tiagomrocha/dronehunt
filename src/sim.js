// Simulação do jogo: sem DOM e sem Three.js, para poder ser testada no Node.
//
// O jogador fica na origem. Cada ameaça é guardada em coordenadas esféricas:
//   az   azimute em radianos (0 = -Z, positivo = direita)
//   el   elevação em radianos (positivo = acima)
//   dist distância em metros

import { UPGRADES } from './upgrades.js';

export const TYPES = {
  // Kamikaze: ziguezagueia e mergulha em cima do jogador.
  kamikaze: { hp: 1, speed: 3.2, radius: 0.5, damage: 15, score: 100, weave: 2.6 },
  // Atirador: para a uma certa distância, orbita e dispara.
  gunner: { hp: 2, speed: 3.6, radius: 0.55, damage: 20, score: 200, weave: 1.4, hold: 10 },
  // Pesado: lento, aguenta muito, bate forte.
  heavy: { hp: 7, speed: 1.7, radius: 1.0, damage: 35, score: 400, weave: 0.6 },
  // Chefe (a cada 5 ondas): blindado até perder os reatores (parts).
  boss: { hp: 14, speed: 3, radius: 1.1, damage: 0, score: 2500, weave: 0.5, hold: 11 },
};

/** Reatores do chefe: posição em metros vista pelo jogador (x direita, y cima). */
export const BOSS_PARTS = [{ x: -1.75, y: 0.45 }, { x: 1.75, y: 0.45 }, { x: -0.95, y: -0.8 }, { x: 0.95, y: -0.8 }];
const BOSS_ATTACKS = ['salvo', 'launch', 'beam'];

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
  dodgeWindow: 1, // s antes do impacto em que o desvio funciona
  dodgePerfect: 0.4,
  dodgeRest: 1,
  dodgeEarly: 2.2,
  stunTime: 1.8,
  bossPartHp: 5,
  beamTime: 1.6,
  beamDamage: 25,
  blastRadius: 3.5,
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
  const boss = n % 5 === 0;
  const list = [];
  const add = (type, count) => { for (let i = 0; i < count; i++) list.push(type); };
  add('kamikaze', boss ? Math.floor(n / 5) : 3 + Math.floor(n * 1.3));
  add('gunner', boss ? Math.floor(n / 10) : n < 2 ? 0 : Math.floor(n * 0.7));
  add('heavy', boss || n < 3 ? 0 : Math.floor(n / 3));
  if (boss) list.push('boss');
  return {
    list,
    boss,
    // A onda 1 vem pela frente; a partir da 4 eles surgem de qualquer lado.
    spread: Math.min(Math.PI, (50 + (n - 1) * 45) * Math.PI / 180),
    interval: Math.max(0.45, 2.3 - n * 0.16),
    maxAlive: Math.min(12, 3 + Math.floor(n * 0.7)),
    speed: 1 + (n - 1) * 0.06,
    // As melhorias acumulam; o dano cresce depois da onda 8 para acompanhar.
    damage: 1 + Math.max(0, n - 8) * 0.08,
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
      levels: {}, choices: null, shield: 0, dodgeLeft: 0, warned: false,
    });
    this.events.length = 0;
    this.emit('incoming', { wave: 1 });
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { return this.events.splice(0); }

  /** Valores da arma e da defesa com as melhorias aplicadas. */
  stats() {
    const l = (k) => this.levels[k] || 0;
    return {
      power: 1 + l('power'),
      fireInterval: RULES.fireInterval / (1 + 0.25 * l('rapid')),
      heat: RULES.heatPerShot * 0.75 ** l('cool'),
      aim: RULES.aimAssist + 0.012 * l('aim'),
      shield: l('shield'),
      empKills: RULES.empKills - 2 * l('emp'),
      dodgeWindow: RULES.dodgeWindow + 0.2 * l('reflex'),
      stun: RULES.stunTime + 0.7 * l('reflex'),
      blast: l('blast'),
    };
  }

  offer() {
    const open = Object.keys(UPGRADES).filter((k) => (this.levels[k] || 0) < UPGRADES[k].max && (k !== 'repair' || this.health < RULES.maxHealth));
    this.choices = this.shuffle(open).slice(0, 3);
    if (this.choices.length) this.emit('choose', { choices: this.choices });
    else this.nextWave();
  }

  /** Aplica a melhoria escolhida e chama a próxima onda. */
  choose(key) {
    if (!this.choices?.includes(key)) return false;
    this.levels[key] = (this.levels[key] || 0) + 1;
    if (key === 'repair') this.health = Math.min(RULES.maxHealth, this.health + 40);
    this.nextWave();
    return true;
  }

  nextWave() {
    this.choices = null;
    this.shield = this.stats().shield;
    this.breakLeft = RULES.breakTime;
    this.emit('incoming', { wave: this.wave + 1, boss: waveSpec(this.wave + 1).boss });
  }

  /** @param {{dir:{x,y,z}, firing:boolean}} input dir = vetor unitário da mira */
  step(dt, input) {
    if (this.over || this.choices) return; // parado enquanto o jogador escolhe
    this.time += dt;
    if (this.comboLeft > 0 && (this.comboLeft -= dt) <= 0) this.combo = 1;
    this.updateWeapon(dt, input);
    this.updateWave(dt, headingOf(input.dir));
    this.updateDrones(dt);
    this.updateBolts(dt);
    this.dodgeLeft = Math.max(0, this.dodgeLeft - dt);
    const danger = this.danger() <= this.stats().dodgeWindow;
    if (danger && !this.warned) this.emit('warn');
    this.warned = danger;
  }

  /** Segundos até o golpe, ou Infinity se ainda não dá para desviar dele. */
  impactIn(t) {
    if (t.dead) return Infinity;
    if (!t.type) return (t.dist - 0.5) / RULES.boltSpeed;
    if (t.beam > 0) return t.beam;
    return t.diving ? (t.dist - RULES.contact) / (t.speed * RULES.diveBoost) : Infinity;
  }

  danger() {
    let min = Infinity;
    for (const t of [...this.drones, ...this.bolts]) min = Math.min(min, this.impactIn(t));
    return min;
  }

  /** Desvio: escapa de tudo que está prestes a acertar. */
  dodge() {
    if (this.over || this.choices || this.dodgeLeft > 0) return false;
    const { dodgeWindow, stun } = this.stats(), first = this.danger();
    if (first > RULES.dodgeEarly) return false; // sem ameaça: movimento comum, ignora
    this.dodgeLeft = RULES.dodgeRest;
    if (first > dodgeWindow) {
      this.emit('dodge', { evaded: 0 });
      return false;
    }
    let evaded = 0;
    for (const t of [...this.drones, ...this.bolts]) {
      if (this.impactIn(t) > dodgeWindow) continue;
      evaded++;
      if (!t.type) t.dead = true;
      else if (t.type === 'boss') {
        t.beam = 0;
        t.reload = 2.5;
        this.emit('beam', { drone: t, missed: true });
      } else {
        t.diving = false;
        t.stun = stun;
      }
    }
    this.sweep();
    const perfect = first <= RULES.dodgePerfect, points = (perfect ? 100 : 25) * this.combo;
    this.score += points;
    if (this.combo > 1) this.comboLeft = RULES.comboWindow;
    this.emit('dodge', { evaded, perfect, points });
    return true;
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
      this.emit('cleared', { wave: this.wave });
      this.offer();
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
      diving: false, stun: 0, beam: 0, charge: 0, reload: 1 + r() * 1.5, age: 0, flash: 0,
    };
    if (type === 'boss') {
      const tier = Math.max(0, Math.floor(this.wave / 5) - 1);
      Object.assign(drone, { el: 0.35, targetEl: 0.16, attack: 0, hp: t.hp + tier * 8 });
      drone.parts = BOSS_PARTS.map((o) => ({ part: true, boss: drone, ...o, hp: RULES.bossPartHp + tier * 3, radius: 0.42, flash: 0 }));
      drone.maxHp = drone.hp + drone.parts.reduce((n, p) => n + p.hp, 0);
      this.placeParts(drone);
    }
    this.drones.push(drone);
    this.emit('spawn', { drone });
    return drone;
  }

  placeParts(boss) {
    for (const p of boss.parts) {
      p.az = wrapAngle(boss.az + p.x / boss.dist);
      p.el = boss.el + p.y / boss.dist;
      p.dist = boss.dist - 0.5; // à frente do casco
    }
  }

  fireBolt(d, spread = 0, delay = 0) {
    const bolt = { id: this.nextId++, az: wrapAngle(d.az + spread), el: d.el, dist: d.dist - 0.6 + delay, radius: RULES.boltRadius };
    this.bolts.push(bolt);
    this.emit('bolt', { bolt });
  }

  updateBoss(d, dt) {
    for (const p of d.parts) p.flash = Math.max(0, p.flash - dt * 6);
    d.az = wrapAngle(d.az + d.side * 0.1 * dt);
    d.el += (d.targetEl + Math.sin(d.age * 0.8) * 0.05 - d.el) * dt * 1.5;
    if (d.beam > 0) {
      if ((d.beam -= dt) <= 0) {
        d.beam = 0;
        d.reload = 2;
        this.emit('beam', { drone: d, missed: false });
        this.hurt(RULES.beamDamage, d.az);
      }
    } else if (d.charge > 0) {
      if ((d.charge -= dt) <= 0) {
        d.charge = 0;
        d.reload = 2.4;
        for (const i of [-1, 0, 1]) this.fireBolt(d, i * 0.14, (i + 1) * 1.6);
      }
    } else if ((d.reload -= dt) <= 0) {
      const attack = BOSS_ATTACKS[d.attack++ % BOSS_ATTACKS.length];
      if (attack === 'beam') d.beam = RULES.beamTime;
      if (attack === 'salvo') d.charge = RULES.chargeTime;
      if (attack === 'launch') {
        d.reload = 2.5;
        for (const side of [-1, 1]) {
          if (this.drones.length < 6) Object.assign(this.spawn('kamikaze', 0), { az: wrapAngle(d.az + side * 0.2), el: d.el, dist: d.dist });
        }
      } else this.emit('charge', { drone: d, attack });
    }
  }

  updateDrones(dt) {
    for (const d of this.drones) {
      const t = TYPES[d.type];
      d.age += dt;
      d.flash = Math.max(0, d.flash - dt * 6);
      if (d.parts) this.placeParts(d);
      if (d.stun > 0) {
        // Errou o golpe: passa direto, afasta-se e fica vulnerável.
        d.stun -= dt;
        d.az = wrapAngle(d.az + d.side * dt * 0.45);
        d.el += (0.12 - d.el) * dt * 2;
        d.dist += (RULES.diveAt + 1 - d.dist) * Math.min(1, dt * 3);
        continue;
      }
      if (d.type === 'boss' && d.dist <= t.hold) {
        this.updateBoss(d, dt);
        continue;
      }
      if (t.hold && d.dist <= t.hold) {
        // Órbita com tiro telegrafado.
        d.az = wrapAngle(d.az + d.side * 0.13 * dt);
        d.el += (d.targetEl + Math.sin(d.age * d.freq + d.phase) * 0.06 - d.el) * dt * 1.5;
        if (d.charge > 0) {
          if ((d.charge -= dt) <= 0) {
            d.charge = 0;
            d.reload = 2.6 + this.random() * 1.6;
            this.fireBolt(d);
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
    if (this.shield > 0) {
      this.shield--;
      this.emit('blocked', { az });
      return;
    }
    amount = Math.round(amount * (this.spec?.damage ?? 1));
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
    const aim = this.stats().aim, parts = this.drones.flatMap((d) => d.parts || []);
    for (const t of [...this.drones, ...parts, ...this.bolts]) {
      if (t.dead) continue;
      const tolerance = Math.atan((t.radius * 1.2) / t.dist) + aim;
      if (angleBetween(dir, t) <= tolerance && (!best || t.dist < best.dist)) best = t;
    }
    return best;
  }

  updateWeapon(dt, { dir, firing }) {
    this.heat = Math.max(0, this.heat - (firing && !this.overheated ? RULES.coolFiring : RULES.coolRate) * dt);
    if (this.overheated && this.heat <= RULES.overheatResume) this.overheated = false;
    this.fireLeft = Math.max(0, this.fireLeft - dt);
    if (!firing || this.overheated || this.fireLeft > 0) return;
    const stats = this.stats();
    this.fireLeft = stats.fireInterval;
    this.shots++;
    this.heat += stats.heat;
    if (this.heat >= 1) {
      this.heat = 1;
      this.overheated = true;
      this.emit('overheat');
    }
    const target = this.targetAt(dir);
    this.emit('shot', { dist: target ? target.dist : 40, hit: !!target });
    if (!target) return;
    this.hits++;
    this.damage(target, stats.power);
    this.sweep();
  }

  damagePart(part, amount) {
    part.hp -= amount;
    part.flash = 1;
    if (part.hp > 0) {
      this.emit('hit', { drone: part });
      return;
    }
    part.dead = true;
    const boss = part.boss, points = 200 * this.combo;
    this.score += points;
    this.emit('partDown', { part, points, last: boss.parts.every((p) => p.dead) });
    if (boss.beam > 0) { // perder um reator interrompe o raio
      boss.beam = 0;
      boss.reload = 2;
    }
  }

  damage(target, amount) {
    if (target.part) {
      this.damagePart(target, amount);
      return;
    }
    if (!target.type) { // projétil inimigo
      target.dead = true;
      this.score += 25 * this.combo;
      this.emit('boltDown', { bolt: target });
      return;
    }
    if (target.parts?.some((p) => !p.dead)) { // casco ainda blindado
      this.emit('armor', { drone: target });
      return;
    }
    target.hp -= target.stun > 0 ? amount * 2 : amount;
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
    this.emp = Math.min(1, this.emp + 1 / this.stats().empKills + 1e-9);
    this.emit('kill', { drone: target, points });
    if (before < 1 && this.emp >= 1) this.emit('empReady');
    const blast = this.stats().blast;
    if (!blast) return;
    const a = toVec(target);
    for (const d of [...this.drones]) {
      if (d.dead || d.parts) continue;
      const b = toVec(d);
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < RULES.blastRadius) this.damage(d, blast);
    }
  }

  sweep() {
    this.drones = this.drones.filter((d) => !d.dead);
    this.bolts = this.bolts.filter((b) => !b.dead);
  }

  fireEmp() {
    if (this.over || this.emp < 1) return false;
    this.emit('emp');
    for (const t of [...this.drones, ...this.bolts]) {
      if (t.dead || t.dist > RULES.empRange) continue;
      const parts = t.parts?.filter((p) => !p.dead);
      if (parts?.length) for (const p of parts) this.damage(p, 2);
      else this.damage(t, RULES.empDamage);
    }
    this.sweep();
    this.emp = 0; // zera depois: abates do próprio pulso não recarregam
    return true;
  }
}

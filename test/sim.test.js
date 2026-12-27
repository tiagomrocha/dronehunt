import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, RULES, waveSpec, toVec, headingOf, wrapAngle, angleBetween } from '../src/sim.js';
import { matchFov } from '../src/view.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const FWD = { x: 0, y: 0, z: -1 };
const dirTo = (t) => toVec({ az: t.az, el: t.el, dist: 1 });
const inWave = (seed = 1) => {
  const s = new Sim({ random: seeded(seed) });
  s.step(RULES.breakTime + 0.01, { dir: FWD, firing: false });
  s.drones = []; s.queue = ['kamikaze']; s.spawnLeft = 1e9; s.drain();
  return s;
};

test('coordenadas: direita é +x, frente é -z', () => {
  assert.ok(toVec({ az: Math.PI / 2, el: 0, dist: 2 }).x > 1.99);
  assert.ok(Math.abs(headingOf(toVec({ az: 1.1, el: 0.3, dist: 5 })) - 1.1) < 1e-9);
  assert.ok(Math.abs(wrapAngle(Math.PI * 3.5) + Math.PI / 2) < 1e-9);
});

test('tiro acerta quem está na mira e erra quem está atrás', () => {
  const s = inWave(), d = s.spawn('kamikaze', 0);
  assert.equal(s.targetAt(dirTo(d)), d);
  const v = dirTo(d);
  assert.equal(s.targetAt({ x: -v.x, y: -v.y, z: -v.z }), null);
  s.step(0.001, { dir: dirTo(d), firing: true });
  assert.equal(s.kills, 1);
  assert.equal(s.score, 100);
  assert.equal(s.drones.length, 0);
});

test('kamikaze ignorado mergulha, atinge o jogador e some', () => {
  const s = inWave();
  s.spawn('kamikaze', 0);
  const seen = [];
  for (let i = 0; i < 60 * 15 && s.drones.length; i++) {
    s.step(1 / 60, { dir: FWD, firing: false });
    seen.push(...s.drain().map((e) => e.type));
  }
  assert.ok(seen.includes('dive') && seen.includes('impact'));
  assert.equal(s.health, 85);
});

test('atirador mantém distância e dispara projétil que pode ser abatido', () => {
  const s = inWave();
  s.spawn('gunner', 0);
  for (let i = 0; i < 60 * 20 && !s.bolts.length; i++) s.step(1 / 60, { dir: FWD, firing: false });
  assert.equal(s.bolts.length, 1);
  assert.ok(s.drones[0].dist > 9);
  s.step(0.001, { dir: dirTo(s.bolts[0]), firing: true });
  assert.equal(s.bolts.length, 0);
  assert.equal(s.health, 100);
});

test('arma superaquece e volta a funcionar', () => {
  const s = inWave();
  for (let i = 0; i < 60 * 20 && !s.overheated; i++) s.step(1 / 60, { dir: FWD, firing: true });
  assert.ok(s.overheated);
  const shots = s.shots;
  s.step(0.5, { dir: FWD, firing: true });
  assert.equal(s.shots, shots);
  for (let i = 0; i < 180; i++) s.step(1 / 60, { dir: FWD, firing: false });
  assert.ok(!s.overheated);
});

test('PEM exige carga, limpa a área e não se recarrega sozinho', () => {
  const s = inWave();
  assert.equal(s.fireEmp(), false);
  for (let i = 0; i < 5; i++) s.spawn('kamikaze', i).dist = 10;
  s.emp = 1;
  assert.equal(s.fireEmp(), true);
  assert.equal(s.drones.length, 0);
  assert.equal(s.emp, 0);
});

test('8 abates carregam o PEM', () => {
  const s = inWave();
  for (let i = 0; i < 8; i++) s.damage(s.spawn('kamikaze', 0), 1);
  assert.equal(s.emp, 1);
});

test('ondas ficam mais difíceis e passam a cercar o jogador', () => {
  for (let n = 1; n < 20; n++) assert.ok(waveSpec(n + 1).list.length >= waveSpec(n).list.length);
  assert.ok(waveSpec(1).spread < 1);
  assert.equal(waveSpec(4).spread, Math.PI);
});

test('FOV: sem corte mantém o lado maior; com corte reduz', () => {
  assert.ok(Math.abs(matchFov(720, 1280, 360, 640) - 66) < 1e-6);
  assert.ok(matchFov(720, 1280, 640, 360) < 66);
});

// Robô que gira em velocidade humana, com erro de mira, até a ameaça mais próxima.
function bot(seed, turn, jitter, limit = 900) {
  const rnd = seeded(seed), s = new Sim({ random: seeded(seed + 99) }), dt = 1 / 30;
  let az = 0, el = 0;
  while (!s.over && s.time < limit) {
    const t = [...s.drones, ...s.bolts].sort((a, b) => a.dist - b.dist)[0];
    let firing = false;
    if (t) {
      const max = turn * dt;
      az += Math.max(-max, Math.min(max, wrapAngle(t.az - az))) + (rnd() - 0.5) * jitter;
      el += Math.max(-max, Math.min(max, t.el - el)) + (rnd() - 0.5) * jitter;
      firing = angleBetween(toVec({ az, el, dist: 1 }), t) < 0.09 && s.heat < 0.9;
    }
    if (s.emp >= 1 && s.drones.length > 3) s.fireEmp();
    s.step(dt, { dir: toVec({ az, el, dist: 1 }), firing });
    s.drain();
  }
  return s;
}

test('equilíbrio: parado perde logo, jogador mediano dura, ninguém é imortal', () => {
  const idle = new Sim({ random: seeded(3) });
  while (!idle.over && idle.time < 300) idle.step(1 / 30, { dir: FWD, firing: false });
  assert.ok(idle.over && idle.time > 15 && idle.time < 90, `parado: ${idle.time}s`);
  const runs = [1, 2, 3, 4, 5, 6, 7].map((n) => bot(n, 1.6, 0.05));
  const waves = runs.map((r) => r.wave).sort((a, b) => a - b);
  console.log('robô mediano  ondas', waves, 'segundos', runs.map((r) => Math.round(r.time)));
  assert.ok(waves[3] >= 4 && waves[3] <= 14, `mediana ${waves[3]}`);
  assert.ok(runs.every((r) => r.over));
});

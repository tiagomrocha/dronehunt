import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, RULES, waveSpec, toVec, headingOf, wrapAngle, angleBetween } from '../src/sim.js';
import { UPGRADES } from '../src/upgrades.js';
import { DodgeDetector } from '../src/dodge.js';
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
  const normal = Array.from({ length: 25 }, (_, i) => waveSpec(i + 1)).filter((w) => !w.boss);
  for (let i = 1; i < normal.length; i++) assert.ok(normal[i].list.length >= normal[i - 1].list.length);
  assert.ok(waveSpec(5).list.includes('boss') && !waveSpec(6).list.includes('boss'));
  assert.ok(waveSpec(1).spread < 1);
  assert.equal(waveSpec(4).spread, Math.PI);
});

test('FOV: sem corte mantém o lado maior; com corte reduz', () => {
  assert.ok(Math.abs(matchFov(720, 1280, 360, 640) - 66) < 1e-6);
  assert.ok(matchFov(720, 1280, 640, 360) < 66);
});

test('desvio escapa do mergulho, atordoa o drone e dobra o dano nele', () => {
  const s = inWave(), d = Object.assign(s.spawn('heavy', 0), { dist: 6.9 });
  assert.equal(s.dodge(), false); // ainda não mergulha
  while (s.danger() > 0.35) s.step(1 / 60, { dir: FWD, firing: false });
  assert.equal(s.dodge(), true);
  const e = s.drain().find((x) => x.type === 'dodge');
  assert.ok(e.perfect && e.evaded === 1);
  for (let i = 0; i < 60; i++) s.step(1 / 60, { dir: FWD, firing: false });
  assert.equal(s.health, 100);
  assert.ok(d.stun > 0 && d.dist > 5);
  s.damage(d, 1);
  assert.equal(d.hp, 5);
});

test('desvio cedo demais não salva e entra em espera', () => {
  const s = inWave();
  Object.assign(s.spawn('heavy', 0), { dist: 6.5, diving: true });
  assert.equal(s.dodge(), false);
  assert.ok(s.dodgeLeft > 0);
});

test('chefe: casco blindado até perder os reatores; reator interrompe o raio', () => {
  const s = inWave(), b = s.spawn('boss', 0);
  const hp = b.hp;
  s.damage(b, 5);
  assert.equal(b.hp, hp);
  b.beam = 1;
  assert.equal(s.targetAt(dirTo(b.parts[0])), b.parts[0]);
  s.damage(b.parts[0], 99);
  assert.equal(b.beam, 0);
  b.parts.forEach((p) => p.dead || s.damage(p, 99));
  s.damage(b, hp);
  assert.equal(s.kills, 1);
});

test('raio do chefe fere quem não desvia e poupa quem desvia', () => {
  for (const dodge of [false, true]) {
    const s = inWave(), b = Object.assign(s.spawn('boss', 0), { dist: 10, beam: 0.3, reload: 9 });
    if (dodge) assert.equal(s.dodge(), true);
    for (let i = 0; i < 30; i++) s.step(1 / 60, { dir: FWD, firing: false });
    assert.equal(s.health, dodge ? 100 : 75);
    assert.equal(b.beam, 0);
  }
});

test('melhorias: 3 opções distintas, jogo parado até escolher, efeito aplicado', () => {
  const s = inWave();
  s.queue = [];
  s.step(0.01, { dir: FWD, firing: false });
  assert.equal(new Set(s.choices).size, 3);
  const t = s.time;
  s.step(1, { dir: FWD, firing: false });
  assert.equal(s.time, t);
  assert.equal(s.choose('inexistente'), false);
  s.choices = ['shield'];
  assert.ok(s.choose('shield'));
  s.hurt(30, 0);
  assert.equal(s.health, 100);
  s.hurt(30, 0);
  assert.equal(s.health, 70);
  for (const k of Object.keys(UPGRADES)) if (k !== 'repair') s.levels[k] = UPGRADES[k].max;
  s.offer();
  assert.deepEqual(s.choices, ['repair']);
});

test('detector: passo conta uma vez; tremor, toque e giro não contam', () => {
  const run = (f, turn = () => 10, time = 2) => {
    const d = new DodgeDetector();
    let n = 0;
    for (let t = 0; t < time; t += 1 / 60) n += d.feed(f(t), turn(t), 1 / 60);
    return n;
  };
  // Passo: acelera 0,25 s e freia 0,25 s, pico de 3,5 m/s²
  const step = (t) => (t < 0.5 ? 3.5 * Math.sin((t / 0.25) * Math.PI) : 0);
  assert.equal(run(step), 1);
  assert.equal(run((t) => -step(t)), 1);
  assert.equal(run((t) => 1.5 * Math.sin(t * Math.PI * 2 * 8), undefined, 10), 0);
  assert.equal(run((t) => (t < 0.03 ? 8 : 0)), 0);
  assert.equal(run(step, (t) => (t < 0.6 ? 200 : 0)), 0);
});

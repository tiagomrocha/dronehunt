import * as THREE from 'three';
import { Sim, toVec } from './sim.js';
import { UPGRADES } from './upgrades.js';
import { matchFov } from './view.js';
import { World } from './world.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import { Look, BodyDodge, startCamera, askMotionPermission } from './sensors.js';

const $ = (id) => document.getElementById(id);
const video = $('cam'), stage = $('stage');
const world = new World($('scene')), hud = new Hud($('overlay')), sound = new Sound(), look = new Look(stage);
const sim = new Sim();

let state = 'menu'; // menu | starting | playing | choosing | paused | over
const firing = new Set();
let last = performance.now(), clock = 0, overAt = 0;

const vibrate = (p) => navigator.vibrate?.(p); // o iPhone não suporta; é ignorado
const store = {
  get best() { try { return Number(localStorage.getItem('dronehunt.best')) || 0; } catch { return 0; } },
  get button() { try { return localStorage.getItem('dronehunt.dodge') === 'button'; } catch { return false; } },
  set button(on) { try { localStorage.setItem('dronehunt.dodge', on ? 'button' : 'body'); } catch { /* modo privado */ } },
  set best(n) { try { localStorage.setItem('dronehunt.best', n); } catch { /* modo privado */ } },
};

// O botão aparece se o jogador preferir ou se o aparelho não mede movimento.
let useButton = store.button, shownAt = 0, taught = 0;
const tryDodge = () => { if (state === 'playing') sim.dodge(); };
const body = new BodyDodge(() => { if (!useButton) tryDodge(); });
function showDodgeMode() {
  $('dodge').hidden = !useButton && body.available;
  $('mode').textContent = useButton ? 'Desviar: com botão' : 'Desviar: com o corpo';
}

function setState(s) {
  state = s;
  document.body.dataset.state = s;
  firing.clear();
}

function resize() {
  const w = innerWidth, h = innerHeight;
  const vw = video.videoWidth, vh = video.videoHeight;
  // Sem câmera, usa um quadro 16:9 virtual na mesma orientação da tela.
  world.resize(w, h, vw ? matchFov(vw, vh, w, h) : h > w ? matchFov(720, 1280, w, h) : matchFov(1280, 720, w, h));
  hud.resize(w, h, parseFloat(getComputedStyle($('safe')).paddingTop) || 0);
}
addEventListener('resize', resize);
video.addEventListener('resize', resize);
video.addEventListener('loadedmetadata', resize);

let wakeLock;
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
}

async function start() {
  if (state === 'starting') return;
  setState('starting');
  sound.unlock();
  const notes = [];
  // O iOS só mostra o pedido de movimento se ele vier primeiro, ainda no toque.
  await askMotionPermission();
  body.listen();
  look.listen(); // se foi negado, os eventos não chegam e vale o modo de arrastar
  if (!video.srcObject) {
    try {
      await startCamera(video);
      document.body.classList.add('has-cam');
    } catch (e) {
      console.warn('Câmera indisponível:', e);
      notes.push('Sem câmera: libere o acesso no navegador para jogar em RA.');
    }
  }
  if (matchMedia('(pointer: coarse)').matches) {
    try { await document.documentElement.requestFullscreen?.(); } catch { /* opcional */ }
  }
  if (!look.gyro) await new Promise((r) => setTimeout(r, 700));
  showDodgeMode();
  if (!look.gyro) notes.push('Sem giroscópio: arraste para olhar em volta.');
  keepAwake();
  $('note').textContent = notes.join(' ');
  setTimeout(() => { $('note').textContent = ''; }, 6000);
  play();
}

function play() {
  world.showHeroes(false);
  world.clearFx();
  hud.reset();
  sim.reset();
  resize();
  setState('playing');
  if (document.hidden) pause();
}

function pause() {
  if (state !== 'playing') return;
  setState('paused');
  sound.suspend();
}

function resume() {
  if (state !== 'paused') return;
  sound.unlock();
  video.play().catch(() => {});
  keepAwake();
  setState('playing');
}

function gameOver() {
  setState('over');
  overAt = clock;
  sound.over();
  wakeLock?.release().catch(() => {});
  const best = store.best, record = sim.score > best;
  if (record) store.best = sim.score;
  $('final').textContent = sim.score.toLocaleString('pt-BR');
  $('record').textContent = record ? 'Novo recorde' : `Recorde: ${best.toLocaleString('pt-BR')}`;
  $('build').textContent = Object.entries(sim.levels).map(([k, n]) => `${UPGRADES[k].name}${n > 1 ? ` x${n}` : ''}`).join(', ');
  $('s-wave').textContent = sim.wave;
  $('s-kills').textContent = sim.kills;
  $('s-acc').textContent = `${sim.shots ? Math.round((sim.hits / sim.shots) * 100) : 0}%`;
}

const handlers = {
  incoming: (e) => {
    if (e.boss) sound.boss();
    hud.banner(e.boss ? 'Chefe' : `Onda ${e.wave}`, e.boss ? 'Destrua os quatro reatores' : e.wave === 1 ? 'Mire neles e segure o dedo na tela' : 'Prepare-se');
  },
  wave: () => sound.wave(),
  charge: (e) => sound.charge(toVec(e.drone)),
  dive: (e) => sound.dive(toVec(e.drone)),
  warn: () => {
    // Ensina o gesto nos primeiros avisos; a faixa da onda sai da frente.
    $('banner').classList.remove('show');
    hud.hint = taught++ < 4 ? ($('dodge').hidden ? 'Dê um passo para o lado' : 'Toque em Desviar') : '';
    sound.warn();
    vibrate(60);
  },
  dodge: (e) => {
    if (!e.evaded) { hud.say('Cedo demais', '#fff'); return; }
    hud.say(e.perfect ? `Desvio perfeito +${e.points}` : `Desviou +${e.points}`);
    sound.dodge(e.perfect);
    vibrate(30);
    stage.classList.remove('dodge');
    void stage.offsetWidth;
    stage.classList.add('dodge');
  },
  beam: (e) => { world.beam(e.drone, e.missed); sound.beam(toVec(e.drone)); },
  armor: (e) => { sound.armor(toVec(e.drone)); hud.say('Blindado', '#fff'); },
  partDown: (e) => {
    world.explode(e.part, 1);
    sound.boom(toVec(e.part), e.last);
    hud.popup(e.part, `+${e.points}`);
    if (e.last) hud.banner('Blindagem rompida', 'Atire no centro');
  },
  blocked: () => { sound.shield(); hud.say('Escudo bloqueou'); vibrate(40); },
  choose: () => {
    hud.offer(sim, pick);
    setState('choosing');
    shownAt = clock;
  },
  bolt: (e) => sound.bolt(toVec(e.bolt)),
  shot: (e) => { sound.shot(); world.tracer(e.dist); hud.kick = 1; },
  hit: (e) => sound.hit(toVec(e.drone)),
  boltDown: (e) => { sound.hit(toVec(e.bolt)); world.explode(e.bolt, 0.4); },
  kill: (e) => {
    const boss = e.drone.type === 'boss', heavy = boss || e.drone.type === 'heavy';
    world.explode(e.drone, boss ? 4 : heavy ? 2 : 1);
    sound.boom(toVec(e.drone), heavy);
    hud.popup(e.drone, `+${e.points}`);
    vibrate(25);
  },
  impact: (e) => { world.explode(e.drone, 0.6); sound.boom(toVec(e.drone), true); },
  hurt: (e) => {
    hud.hurt(e.az);
    sound.hurt();
    vibrate([90, 40, 90]);
    stage.classList.remove('hurt');
    void stage.offsetWidth;
    stage.classList.add('hurt');
  },
  overheat: () => sound.overheat(),
  empReady: () => { sound.ready(); hud.banner('Pulso pronto', 'Toque em PEM'); },
  emp: () => { world.pulse(); sound.emp(); vibrate(150); },
  over: gameOver,
};

function pick(key) {
  // Evita escolher sem querer com o dedo que estava atirando.
  if (state !== 'choosing' || clock - shownAt < 0.5) return;
  setState('playing');
  sound.unlock();
  sound.pick();
  sim.choose(key);
}

const dir = new THREE.Vector3(), up = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state === 'paused') return;
  clock += dt;
  if (state !== 'menu' && state !== 'starting') look.apply(world.camera, dt);
  world.camera.getWorldDirection(dir);
  if (state === 'playing') sim.step(dt, { dir, firing: firing.size > 0 });
  for (const e of sim.drain()) if (state === 'playing') handlers[e.type]?.(e);
  if (state === 'playing') {
    up.set(0, 1, 0).applyQuaternion(world.camera.quaternion);
    sound.listener(dir, up);
    hud.update(sim);
    hud.draw(sim, world.camera, dt);
  }
  sound.syncBuzz(state === 'playing' ? [...sim.drones].sort((p, q) => p.dist - q.dist).slice(0, 8).map((d) => ({ ...d, pos: toVec(d) })) : []);
  if (state !== 'menu') world.sync(sim, state === 'playing' ? dt : 0);
  world.render(dt, clock);
}

// Mede o brilho da câmera uma vez por segundo para iluminar os drones.
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
probe.canvas.width = probe.canvas.height = 8;
setInterval(() => {
  if (state !== 'playing' || !video.videoWidth) return;
  probe.drawImage(video, 0, 0, 8, 8);
  const { data } = probe.getImageData(0, 0, 8, 8);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] * 0.21 + data[i + 1] * 0.72 + data[i + 2] * 0.07;
  world.setAmbient(sum / 64 / 255);
}, 1000);

// ---- entrada ----
stage.addEventListener('pointerdown', (e) => { if (state === 'playing') firing.add(e.pointerId); });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => firing.delete(e.pointerId));
addEventListener('blur', () => firing.clear());
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (state !== 'playing') return;
  if (e.code === 'Space') { firing.add('key'); e.preventDefault(); }
  if (e.code === 'KeyE') sim.fireEmp();
  if (e.code === 'KeyA' || e.code === 'KeyD') tryDodge();
  if (e.code === 'Escape') pause();
});
addEventListener('keyup', (e) => { if (e.code === 'Space') firing.delete('key'); });
$('emp').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (state === 'playing') sim.fireEmp(); });
$('dodge').addEventListener('pointerdown', (e) => { e.stopPropagation(); tryDodge(); });
$('mode').addEventListener('click', () => { useButton = store.button = !useButton; showDodgeMode(); });
$('start').addEventListener('click', start);
// Quem estava atirando ao morrer não deve reiniciar sem querer.
$('again').addEventListener('click', () => { if (clock - overAt > 0.6) { sound.unlock(); keepAwake(); play(); } });
$('pause').addEventListener('pointerdown', (e) => e.stopPropagation());
$('pause').addEventListener('click', pause);
$('resume').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

if (store.best) $('best').textContent = `Seu recorde: ${store.best.toLocaleString('pt-BR')}`;
world.showHeroes(true);
resize();
setState('menu');
requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('debug')) window.dronehunt = { sim, world, look, sound };

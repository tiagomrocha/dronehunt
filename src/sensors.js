import * as THREE from 'three';
import { DodgeDetector } from './dodge.js';

/** Câmera traseira. Lança erro se for negada ou não existir. */
export async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem suporte a câmera (HTTPS é obrigatório)');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  video.srcObject = stream;
  await video.play();
}

/** No iOS precisa ser chamado direto do toque do usuário. */
export async function askMotionPermission() {
  // Os dois pedidos saem juntos: depois de um await o toque já não vale mais.
  const ask = [window.DeviceOrientationEvent, window.DeviceMotionEvent].map((D) => D?.requestPermission?.());
  await Promise.allSettled(ask);
}

const Z = new THREE.Vector3(0, 0, 1);
const BACK = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); // câmera sai pelas costas do aparelho

/** Chama onDodge quando o jogador dá um passo ou se inclina para o lado. */
export class BodyDodge {
  constructor(onDodge) {
    this.available = false;
    this.onDodge = onDodge;
    this.detector = new DodgeDetector();
  }

  listen() {
    if (this.listening) return;
    this.listening = true;
    let last = 0;
    window.addEventListener('devicemotion', (e) => {
      const a = e.acceleration, r = e.rotationRate;
      if (a?.x == null || a.y == null) return;
      this.available = true;
      const dt = Math.min(0.05, Math.max(0, (e.timeStamp - last) / 1000));
      last = e.timeStamp;
      const angle = ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180;
      const lateral = a.x * Math.cos(angle) + a.y * Math.sin(angle);
      const turn = Math.hypot(r?.alpha || 0, r?.beta || 0, r?.gamma || 0);
      if (this.detector.feed(lateral, turn, dt)) this.onDodge();
    });
  }
}

/** Orientação da vista: giroscópio quando existe, arrastar caso contrário. */
export class Look {
  constructor(surface) {
    this.gyro = false;
    this.yaw = 0;
    this.pitch = 0.1;
    this.target = new THREE.Quaternion();
    this.euler = new THREE.Euler();
    this.roll = new THREE.Quaternion();
    let last = null;
    surface.addEventListener('pointerdown', (e) => { last = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointermove', (e) => {
      if (!last || e.pointerId !== last.id || this.gyro) return;
      this.yaw -= (e.clientX - last.x) * 0.005;
      this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - (e.clientY - last.y) * 0.005));
      last.x = e.clientX; last.y = e.clientY;
    });
    for (const n of ['pointerup', 'pointercancel']) {
      window.addEventListener(n, (e) => { if (last?.id === e.pointerId) last = null; });
    }
  }

  listen() {
    if (this.listening) return;
    this.listening = true;
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha == null || e.beta == null || e.gamma == null) return; // desktops mandam nulos
      const rad = Math.PI / 180;
      const screenAngle = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
      this.euler.set(e.beta * rad, e.alpha * rad, -e.gamma * rad, 'YXZ');
      this.target.setFromEuler(this.euler).multiply(BACK).multiply(this.roll.setFromAxisAngle(Z, -screenAngle));
      this.fresh = !this.gyro;
      this.gyro = true;
    });
  }

  apply(camera, dt) {
    if (!this.gyro) {
      camera.quaternion.setFromEuler(this.euler.set(this.pitch, this.yaw, 0, 'YXZ'));
    } else if (this.fresh) {
      camera.quaternion.copy(this.target);
      this.fresh = false;
    } else {
      // Filtra o tremor do sensor sem atraso perceptível.
      camera.quaternion.slerp(this.target, 1 - Math.exp(-dt * 28));
    }
  }
}

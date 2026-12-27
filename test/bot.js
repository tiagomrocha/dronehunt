import { Sim, toVec, wrapAngle, angleBetween } from '../src/sim.js';

export const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const DT = 1 / 30;

/** Robô que gira em velocidade humana, com erro de mira, até a ameaça mais próxima. */
export function bot(seed, { turn = 1.6, jitter = 0.05, dodges = 0, shoots = true, limit = 1200 } = {}) {
  const rnd = seeded(seed), s = new Sim({ random: seeded(seed + 99) });
  let az = 0, el = 0;
  for (let i = 0; i < limit / DT && !s.over; i++) {
    if (s.choices) s.choose(s.choices[0]);
    if (s.warned && s.dodgeLeft === 0 && rnd() < dodges * DT) s.dodge();
    let firing = false;
    if (shoots) {
      const live = s.drones.flatMap((d) => { const p = d.parts?.filter((x) => !x.dead); return p?.length ? p : [d]; });
      const t = [...live, ...s.bolts].sort((a, b) => a.dist - b.dist)[0];
      if (t) {
        const max = turn * DT, lim = (v) => Math.max(-max, Math.min(max, v));
        az += lim(wrapAngle(t.az - az)) + (rnd() - 0.5) * jitter;
        el += lim(t.el - el) + (rnd() - 0.5) * jitter;
        firing = angleBetween(toVec({ az, el, dist: 1 }), t) < 0.09 && s.heat < 0.9;
      }
      if (s.emp >= 1 && s.drones.length > 3) s.fireEmp();
    }
    s.step(DT, { dir: toVec({ az, el, dist: 1 }), firing });
    s.drain();
  }
  return s;
}

export function report(name, options) {
  const runs = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => bot(n, options));
  const waves = runs.map((r) => r.wave).sort((a, b) => a - b);
  console.log(`${name}: ondas ${waves.join(' ')} | s ${runs.map((r) => Math.round(r.time)).join(' ')}`);
  return { runs, median: waves[4] };
}

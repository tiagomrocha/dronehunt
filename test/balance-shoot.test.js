import test from 'node:test';
import assert from 'node:assert/strict';
import { bot, report } from './bot.js';

test('parado perde logo', () => {
  const s = bot(3, { shoots: false });
  assert.ok(s.over && s.time > 15 && s.time < 120, `${s.time}s`);
});

test('só atirando: dura algumas ondas e não é imortal', () => {
  const { runs, median } = report('sem desviar', {});
  assert.ok(median >= 5 && median <= 15, `mediana ${median}`);
  assert.ok(runs.every((r) => r.over));
});

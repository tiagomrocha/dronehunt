import test from 'node:test';
import assert from 'node:assert/strict';
import { report } from './bot.js';

test('desviando às vezes: vai mais longe, mas ainda perde', () => {
  const { runs, median } = report('desviando', { dodges: 1.5 });
  assert.ok(median >= 6 && median <= 22, `mediana ${median}`);
  assert.ok(runs.every((r) => r.over));
});

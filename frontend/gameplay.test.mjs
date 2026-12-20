import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareNotes, judgmentFor, summarize } from './src/gameplay.ts';

test('legacy 6K adaptation uses all eight lanes and preserves note identity and timing', () => {
  const notes = Array.from({ length: 96 }, (_, i) => ({
    timeMs: i * 400,
    lane: i % 6,
    durationMs: 0,
  }));
  const chart = { difficulty: 'HARD', keyCount: 6, notes };
  const adapted = prepareNotes(chart, true);
  assert.equal(new Set(adapted.map((n) => n.lane)).size, 8);
  adapted.forEach((n, i) => {
    assert.equal(n.index, i);
    assert.equal(n.timeMs, notes[i].timeMs);
    assert.equal(n.durationMs, notes[i].durationMs);
  });
  assert.deepEqual(
    prepareNotes(chart, false).map((n) => n.lane),
    notes.map((n) => n.lane),
  );
});

test('adaptation avoids collisions for chords and held notes', () => {
  const chart = {
    difficulty: 'HARD',
    keyCount: 6,
    notes: [
      { timeMs: 0, lane: 0, durationMs: 1000 },
      { timeMs: 0, lane: 1, durationMs: 0 },
      { timeMs: 400, lane: 0, durationMs: 0 },
    ],
  };
  const notes = prepareNotes(chart, true);
  assert.notEqual(notes[0].lane, notes[1].lane);
  assert.notEqual(notes[0].lane, notes[2].lane);
});

test('judgments and scoring follow backend values', () => {
  assert.equal(judgmentFor(-100), 'EARLY');
  assert.equal(judgmentFor(100), 'LATE');
  const result = summarize(
    ['PERFECT', 'GOOD', 'EARLY', 'MISS'].map((judgment, noteIndex) => ({ judgment, noteIndex })),
  );
  assert.equal(result.score, 310);
  assert.equal(result.maxCombo, 2);
  assert.equal(result.health, 90);
});

import type { BeatmapChart, ChartNote, JudgmentEvent, JudgmentType } from './types/api.types';

export const FOUR_KEYS = ['D', 'F', 'J', 'K'];
export const EIGHT_KEYS = ['A', 'W', 'D', 'S', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'];
export const keyLabel = (key: string) =>
  ({ ArrowLeft: '←', ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓' })[key] ?? key;
export const normalizeKey = (key: string) => (key.length === 1 ? key.toUpperCase() : key);
export const HIT_WINDOW = 155;
export const FALL_MS = 1600;
export type PlayNote = ChartNote & { index: number };

export function prepareNotes(chart: BeatmapChart, adapt: boolean): PlayNote[] {
  const notes = (chart.notes ?? []).map((note, index) => ({ ...note, index }));
  if (!adapt || chart.keyCount >= 8 || chart.difficulty !== 'HARD') return notes;
  // Spread legacy lanes across the keyboard. Alternate the outer pair per phrase
  // and reserve lanes occupied by holds or simultaneous notes.
  const usedUntil = Array<number>(8).fill(-Infinity);
  const lastUsed = Array<number>(8).fill(-Infinity);
  const ordered = [...notes].sort((a, b) => a.timeMs - b.timeMs || a.index - b.index);
  for (const note of ordered) {
    const original = note.lane;
    const base =
      (Math.round((original * 7) / Math.max(1, chart.keyCount - 1)) +
        Math.floor(note.index / chart.keyCount)) %
      8;
    const candidates = Array.from({ length: 8 }, (_, i) => i)
      .filter((lane) => usedUntil[lane] < note.timeMs)
      .sort((a, b) => {
        const cost = (lane: number) =>
          Math.abs(lane - base) * 90 + Math.max(0, 600 - (note.timeMs - lastUsed[lane]));
        return cost(a) - cost(b) || a - b;
      });
    const lane = candidates[0] ?? -1;
    note.lane = lane;
    if (lane >= 0) {
      usedUntil[lane] = note.timeMs + Math.max(0, note.durationMs || 0);
      lastUsed[lane] = note.timeMs;
    }
  }
  return notes;
}

export function judgmentFor(delta: number): JudgmentType {
  const distance = Math.abs(delta);
  return distance < 48 ? 'PERFECT' : distance < 92 ? 'GOOD' : delta < 0 ? 'EARLY' : 'LATE';
}

export function summarize(judgments: JudgmentEvent[]) {
  let score = 0,
    combo = 0,
    maxCombo = 0,
    health = 100;
  const counts: Record<JudgmentType, number> = { PERFECT: 0, GOOD: 0, EARLY: 0, LATE: 0, MISS: 0 };
  for (const event of [...judgments].sort((a, b) => a.noteIndex - b.noteIndex)) {
    counts[event.judgment]++;
    score += { PERFECT: 150, GOOD: 100, EARLY: 60, LATE: 60, MISS: 0 }[event.judgment];
    if (event.judgment === 'MISS') {
      combo = 0;
      health -= 10;
    } else if (event.judgment === 'PERFECT' || event.judgment === 'GOOD') {
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      if (event.judgment === 'PERFECT') health = Math.min(100, health + 1);
    }
    if (health <= 0) {
      health = 0;
      break;
    }
  }
  return { score, combo, maxCombo, health, counts };
}

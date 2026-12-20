export type JudgmentType = 'PERFECT' | 'GOOD' | 'EARLY' | 'LATE' | 'MISS';

export interface ChartNote {
  timeMs: number;
  lane: number;
  durationMs: number;
}

export interface JudgmentEvent {
  noteIndex: number;
  judgment: JudgmentType;
}

export interface ScoringResult {
  totalScore: number;
  maxCombo: number;
  baseXp: number;
  bonusXp: number;
  xpEarned: number;
  perfectCount: number;
  goodCount: number;
  earlyCount: number;
  lateCount: number;
  missCount: number;
  finalHealth: number;
  isGameOver: boolean;
  status: 'CLEARED' | 'FAILED';
}

const BASE_NOTE_SCORE = 100;
const STARTING_HEALTH = 100;
const MAX_HEALTH = 100;

const JUDGMENT_MULTIPLIER: Record<JudgmentType, number> = {
  PERFECT: 1.5,
  GOOD: 1.0,
  EARLY: 0.6,
  LATE: 0.6,
  MISS: 0.0,
};

export function calculateLevelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
}

export function evaluateRun(
  notes: ChartNote[],
  songDurationMs: number,
  judgments: JudgmentEvent[],
): ScoringResult {
  const ordered = [...judgments].sort((a, b) => a.noteIndex - b.noteIndex);
  const rampThresholdMs = songDurationMs * 0.1;

  let health = STARTING_HEALTH;
  let currentCombo = 0;
  let maxCombo = 0;
  let totalScore = 0;
  let bonusXp = 0;

  let perfectCount = 0;
  let goodCount = 0;
  let earlyCount = 0;
  let lateCount = 0;
  let missCount = 0;
  let isGameOver = false;

  for (const event of ordered) {
    const note = notes[event.noteIndex];
    const multiplier = JUDGMENT_MULTIPLIER[event.judgment];

    switch (event.judgment) {
      case 'PERFECT':
        perfectCount += 1;
        currentCombo += 1;
        health = Math.min(MAX_HEALTH, health + 1);
        totalScore += Math.round(BASE_NOTE_SCORE * multiplier);
        break;
      case 'GOOD':
        goodCount += 1;
        currentCombo += 1;
        totalScore += Math.round(BASE_NOTE_SCORE * multiplier);
        break;
      case 'EARLY':
        earlyCount += 1;
        totalScore += Math.round(BASE_NOTE_SCORE * multiplier);
        break;
      case 'LATE':
        lateCount += 1;
        totalScore += Math.round(BASE_NOTE_SCORE * multiplier);
        break;
      case 'MISS':
        missCount += 1;
        currentCombo = 0;
        health -= 10;
        break;
    }

    if (currentCombo > maxCombo) {
      maxCombo = currentCombo;
    }

    if (
      event.judgment !== 'MISS' &&
      currentCombo > 0 &&
      note &&
      note.timeMs >= rampThresholdMs
    ) {
      bonusXp += Math.floor(
        10 * multiplier * (1 + Math.floor(currentCombo / 10) * 0.25),
      );
    }

    if (health <= 0) {
      health = 0;
      isGameOver = true;
      break;
    }
  }

  const baseXp = Math.floor(totalScore / 10);
  const rawTotalXp = baseXp + bonusXp;
  const xpEarned = isGameOver ? Math.floor(rawTotalXp * 0.1) : rawTotalXp;

  return {
    totalScore,
    maxCombo,
    baseXp,
    bonusXp: isGameOver ? Math.floor(bonusXp * 0.1) : bonusXp,
    xpEarned,
    perfectCount,
    goodCount,
    earlyCount,
    lateCount,
    missCount,
    finalHealth: health,
    isGameOver,
    status: isGameOver ? 'FAILED' : 'CLEARED',
  };
}

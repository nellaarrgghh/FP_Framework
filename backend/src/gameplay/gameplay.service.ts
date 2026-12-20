import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { SubmitScoreDto } from './dto/submit-score.dto';
import { QueryLeaderboardDto } from './dto/query-leaderboard.dto';
import {
  calculateLevelFromXp,
  ChartNote,
  evaluateRun,
} from './scoring.engine';

@Injectable()
export class GameplayService {
  constructor(private readonly prisma: PrismaService) {}

  async submitScore(dto: SubmitScoreDto, user: AuthenticatedUser) {
    const chart = await this.prisma.beatmapChart.findUnique({
      where: { id: dto.chartId },
      include: { beatmap: true },
    });

    if (!chart) {
      throw new NotFoundException('Beatmap chart not found');
    }

    const notes: ChartNote[] = JSON.parse(chart.notesJson);
    if (dto.judgments.length > notes.length) {
      throw new BadRequestException(
        `Too many judgments submitted (${dto.judgments.length}) for chart with ${notes.length} notes`,
      );
    }

    const seen = new Set<number>();
    for (const j of dto.judgments) {
      if (j.noteIndex < 0 || j.noteIndex >= notes.length) {
        throw new BadRequestException(
          `noteIndex ${j.noteIndex} is out of bounds (0..${notes.length - 1})`,
        );
      }
      if (seen.has(j.noteIndex)) {
        throw new BadRequestException(
          `Duplicate judgment for noteIndex ${j.noteIndex}`,
        );
      }
      seen.add(j.noteIndex);
    }

    const result = evaluateRun(notes, chart.beatmap.durationMs, dto.judgments);

    const score = await this.prisma.score.create({
      data: {
        totalScore: result.totalScore,
        maxCombo: result.maxCombo,
        xpEarned: result.xpEarned,
        perfectCount: result.perfectCount,
        goodCount: result.goodCount,
        earlyCount: result.earlyCount,
        lateCount: result.lateCount,
        missCount: result.missCount,
        finalHealth: result.finalHealth,
        isGameOver: result.isGameOver,
        mode: dto.mode ?? 'SOLO',
        bandRoomCode: dto.bandRoomCode ?? null,
        userId: user.id,
        beatmapId: chart.beatmapId,
        chartId: chart.id,
      },
    });

    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { xp: true },
    });
    const newTotalXp = (dbUser?.xp ?? 0) + result.xpEarned;
    const newLevel = calculateLevelFromXp(newTotalXp);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        xp: newTotalXp,
        level: newLevel,
      },
    });

    return {
      ...score,
      status: result.status,
      baseXp: result.baseXp,
      bonusXp: result.bonusXp,
      newTotalXp,
      newLevel,
    };
  }

  async getLeaderboard(beatmapId: string, query: QueryLeaderboardDto) {
    const beatmap = await this.prisma.beatmap.findUnique({
      where: { id: beatmapId },
    });
    if (!beatmap) {
      throw new NotFoundException('Beatmap not found');
    }

    const where: Prisma.ScoreWhereInput = {
      beatmapId,
      isGameOver: false,
      ...(query.difficulty || query.bandPart
        ? {
            chart: {
              ...(query.difficulty ? { difficulty: query.difficulty } : {}),
              ...(query.bandPart ? { bandPart: query.bandPart } : {}),
            },
          }
        : {}),
    };

    const scores = await this.prisma.score.findMany({
      where,
      include: {
        user: {
          select: { id: true, username: true, level: true, avatarPath: true },
        },
        chart: {
          select: { id: true, difficulty: true, bandPart: true, keyCount: true },
        },
      },
      orderBy: [{ totalScore: 'desc' }, { createdAt: 'asc' }],
      take: 50,
    });

    return scores.map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));
  }
}

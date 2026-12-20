import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  AudioSourceType,
  BandPart,
  Difficulty,
  MapStatus,
  Prisma,
  Role,
} from '@prisma/client';
import * as fs from 'fs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { CreateBeatmapDto } from './dto/create-beatmap.dto';
import { UpdateBeatmapDto } from './dto/update-beatmap.dto';
import { UpdateMapStatusDto } from './dto/update-map-status.dto';
import { ChartNoteDto, CreateChartDto } from './dto/create-chart.dto';
import { QueryBeatmapsDto } from './dto/query-beatmaps.dto';

const MAX_COVER_BYTES = 3 * 1024 * 1024;

@Injectable()
export class BeatmapsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertOwnerOrAdmin(
    beatmap: { creatorId: string },
    user: AuthenticatedUser,
  ) {
    if (user.role !== Role.ADMIN && beatmap.creatorId !== user.id) {
      throw new ForbiddenException(
        'Only the beatmap creator or an admin can perform this action',
      );
    }
  }

  private validateChartSpec(
    difficulty: Difficulty,
    keyCount: number,
    notes: ChartNoteDto[],
  ) {
    if (
      (difficulty === Difficulty.EASY || difficulty === Difficulty.MEDIUM) &&
      keyCount !== 4
    ) {
      throw new BadRequestException(
        `${difficulty} charts must have exactly 4 keys (home row DFJK)`,
      );
    }

    if (difficulty === Difficulty.HARD && (keyCount < 5 || keyCount > 8)) {
      throw new BadRequestException(
        'HARD charts must use 5 to 8 keys (two-row ergonomic layout)',
      );
    }

    if (!Array.isArray(notes) || notes.length === 0) {
      throw new BadRequestException('Chart must contain at least one note');
    }

    for (let i = 0; i < notes.length; i++) {
      const note = notes[i];
      if (
        typeof note.timeMs !== 'number' ||
        note.timeMs < 0 ||
        typeof note.lane !== 'number' ||
        note.lane < 0 ||
        note.lane >= keyCount ||
        typeof note.durationMs !== 'number' ||
        note.durationMs < 0
      ) {
        throw new BadRequestException(
          `Invalid note at index ${i}: lane must be in 0..${keyCount - 1} and timestamps non-negative`,
        );
      }
    }
  }

  async create(dto: CreateBeatmapDto, user: AuthenticatedUser) {
    if (dto.sourceType === AudioSourceType.YOUTUBE && !dto.youtubeVideoId) {
      throw new BadRequestException(
        'youtubeVideoId is required when sourceType is YOUTUBE',
      );
    }

    return this.prisma.beatmap.create({
      data: {
        title: dto.title,
        artist: dto.artist,
        bpm: dto.bpm,
        durationMs: dto.durationMs,
        sourceType: dto.sourceType,
        youtubeVideoId: dto.youtubeVideoId ?? null,
        isBandMap: dto.isBandMap ?? false,
        creatorId: user.id,
      },
      include: {
        creator: { select: { id: true, username: true, role: true } },
        charts: true,
      },
    });
  }

  async update(id: string, dto: UpdateBeatmapDto, user: AuthenticatedUser) {
    const beatmap = await this.prisma.beatmap.findUnique({ where: { id } });
    if (!beatmap) {
      throw new NotFoundException('Beatmap not found');
    }

    this.assertOwnerOrAdmin(beatmap, user);

    return this.prisma.beatmap.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.artist !== undefined && { artist: dto.artist }),
        ...(dto.bpm !== undefined && { bpm: dto.bpm }),
        ...(dto.durationMs !== undefined && { durationMs: dto.durationMs }),
        ...(dto.sourceType !== undefined && { sourceType: dto.sourceType }),
        ...(dto.youtubeVideoId !== undefined && {
          youtubeVideoId: dto.youtubeVideoId,
        }),
        ...(dto.isBandMap !== undefined && { isBandMap: dto.isBandMap }),
      },
      include: {
        creator: { select: { id: true, username: true, role: true } },
        charts: true,
      },
    });
  }

  async uploadMedia(
    id: string,
    user: AuthenticatedUser,
    files: { audio?: Express.Multer.File[]; cover?: Express.Multer.File[] },
  ) {
    const beatmap = await this.prisma.beatmap.findUnique({ where: { id } });
    if (!beatmap) {
      throw new NotFoundException('Beatmap not found');
    }

    this.assertOwnerOrAdmin(beatmap, user);

    const audioFile = files?.audio?.[0];
    const coverFile = files?.cover?.[0];

    if (!audioFile && !coverFile) {
      throw new BadRequestException(
        'Provide at least an audio or cover file to upload',
      );
    }

    if (coverFile && coverFile.size > MAX_COVER_BYTES) {
      if (fs.existsSync(coverFile.path)) {
        fs.unlinkSync(coverFile.path);
      }
      throw new PayloadTooLargeException(
        'Cover image exceeds the 3MB maximum file size',
      );
    }

    return this.prisma.beatmap.update({
      where: { id },
      data: {
        ...(audioFile
          ? { audioFilePath: `uploads/audio/${audioFile.filename}` }
          : {}),
        ...(coverFile
          ? { coverFilePath: `uploads/covers/${coverFile.filename}` }
          : {}),
      },
      include: {
        creator: { select: { id: true, username: true, role: true } },
      },
    });
  }

  async addChart(
    beatmapId: string,
    dto: CreateChartDto,
    user: AuthenticatedUser,
    file?: Express.Multer.File,
  ) {
    const beatmap = await this.prisma.beatmap.findUnique({
      where: { id: beatmapId },
      include: { charts: true },
    });
    if (!beatmap) {
      throw new NotFoundException('Beatmap not found');
    }

    this.assertOwnerOrAdmin(beatmap, user);

    let notes: ChartNoteDto[] | undefined = dto.notes;
    let keyCount = dto.keyCount;
    let chartFileUrl: string | null = null;

    if (file) {
      chartFileUrl = `uploads/beatmaps/${file.filename}`;
      try {
        const raw = fs.readFileSync(file.path, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          notes = parsed;
        } else if (parsed && Array.isArray(parsed.notes)) {
          notes = parsed.notes;
          if (keyCount === undefined && typeof parsed.keyCount === 'number') {
            keyCount = parsed.keyCount;
          }
        }
      } catch {
        throw new BadRequestException('Uploaded chart file is not valid JSON');
      }
    }

    const resolvedKeyCount =
      keyCount ?? (dto.difficulty === Difficulty.HARD ? 6 : 4);
    const bandPart = dto.bandPart ?? BandPart.LEAD;

    this.validateChartSpec(dto.difficulty, resolvedKeyCount, notes ?? []);

    const sortedNotes = [...(notes ?? [])].sort((a, b) => a.timeMs - b.timeMs);

    const existingChart = beatmap.charts.find(
      (c) => c.difficulty === dto.difficulty && c.bandPart === bandPart,
    );

    const chart = existingChart
      ? await this.prisma.beatmapChart.update({
          where: { id: existingChart.id },
          data: {
            keyCount: resolvedKeyCount,
            noteCount: sortedNotes.length,
            notesJson: JSON.stringify(sortedNotes),
            ...(chartFileUrl ? { chartFileUrl } : {}),
          },
        })
      : await this.prisma.beatmapChart.create({
          data: {
            beatmapId,
            difficulty: dto.difficulty,
            bandPart,
            keyCount: resolvedKeyCount,
            noteCount: sortedNotes.length,
            notesJson: JSON.stringify(sortedNotes),
            chartFileUrl,
          },
        });

    const allParts = new Set([
      ...beatmap.charts.map((c) => c.bandPart),
      bandPart,
    ]);
    if (allParts.size > 1 || bandPart !== BandPart.LEAD) {
      await this.prisma.beatmap.update({
        where: { id: beatmapId },
        data: { isBandMap: true },
      });
    }

    return {
      ...chart,
      notes: sortedNotes,
    };
  }

  async updateStatus(
    id: string,
    dto: UpdateMapStatusDto,
    user: AuthenticatedUser,
  ) {
    const beatmap = await this.prisma.beatmap.findUnique({ where: { id } });
    if (!beatmap) {
      throw new NotFoundException('Beatmap not found');
    }

    if (dto.status === MapStatus.RANKED) {
      const canRank =
        user.role === Role.ADMIN ||
        (user.role === Role.VERIFIED_CREATOR && beatmap.creatorId === user.id);
      if (!canRank) {
        throw new ForbiddenException(
          'Only ADMIN or the owning VERIFIED_CREATOR can mark a beatmap as RANKED',
        );
      }
    } else if (dto.status === MapStatus.FLAGGED) {
      if (user.role !== Role.MODERATOR && user.role !== Role.ADMIN) {
        throw new ForbiddenException(
          'Only MODERATOR or ADMIN can flag a beatmap',
        );
      }
    } else if (user.role !== Role.ADMIN && beatmap.creatorId !== user.id) {
      throw new ForbiddenException(
        'Only the creator or ADMIN can reset status to UNRANKED',
      );
    }

    return this.prisma.beatmap.update({
      where: { id },
      data: { status: dto.status },
    });
  }

  async remove(id: string, user: AuthenticatedUser) {
    const beatmap = await this.prisma.beatmap.findUnique({ where: { id } });
    if (!beatmap) {
      throw new NotFoundException('Beatmap not found');
    }

    const canDelete =
      user.role === Role.ADMIN ||
      beatmap.creatorId === user.id ||
      (user.role === Role.MODERATOR && beatmap.status === MapStatus.FLAGGED);

    if (!canDelete) {
      throw new ForbiddenException(
        'Only the owner, ADMIN, or MODERATOR (for flagged maps) can delete this beatmap',
      );
    }

    await this.prisma.beatmap.delete({ where: { id } });
    return { message: 'Beatmap deleted successfully', id };
  }

  async findAll(query: QueryBeatmapsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const where: Prisma.BeatmapWhereInput = {};

    if (query.search) {
      where.OR = [
        { title: { contains: query.search } },
        { artist: { contains: query.search } },
      ];
    }

    if (query.sourceType) {
      where.sourceType = query.sourceType;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.isBandMap !== undefined) {
      where.isBandMap = query.isBandMap === 'true';
    }

    if (query.difficulty) {
      where.charts = {
        some: { difficulty: query.difficulty },
      };
    }

    const orderBy: Prisma.BeatmapOrderByWithRelationInput =
      query.sortBy === 'bpm' ? { bpm: 'desc' } : { createdAt: 'desc' };

    const [total, beatmaps] = await Promise.all([
      this.prisma.beatmap.count({ where }),
      this.prisma.beatmap.findMany({
        where,
        include: {
          creator: { select: { id: true, username: true, role: true } },
          charts: {
            select: {
              id: true,
              difficulty: true,
              bandPart: true,
              keyCount: true,
              noteCount: true,
            },
          },
          _count: { select: { scores: true } },
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      data: beatmaps,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findOne(id: string) {
    const beatmap = await this.prisma.beatmap.findUnique({
      where: { id },
      include: {
        creator: { select: { id: true, username: true, role: true } },
        charts: true,
        scores: {
          where: { isGameOver: false },
          include: {
            user: { select: { id: true, username: true, level: true } },
            chart: { select: { id: true, difficulty: true, bandPart: true } },
          },
          orderBy: { totalScore: 'desc' },
          take: 10,
        },
      },
    });

    if (!beatmap) {
      throw new NotFoundException('Beatmap not found');
    }

    return {
      ...beatmap,
      charts: beatmap.charts.map((c) => ({
        ...c,
        notes: JSON.parse(c.notesJson),
      })),
    };
  }
}

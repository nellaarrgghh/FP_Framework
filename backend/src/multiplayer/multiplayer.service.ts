import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BandPart, Difficulty } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { GameplayService } from '../gameplay/gameplay.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { JudgmentEvent } from '../gameplay/scoring.engine';

export interface BandMember {
  socketId: string | null;
  userId: string;
  username: string;
  bandPart: BandPart | null;
  isReady: boolean;
  score: number;
  combo: number;
  health: number;
  finished: boolean;
}

export interface BandRoom {
  code: string;
  beatmapId: string;
  songTitle: string;
  difficulty: Difficulty;
  isPublic: boolean;
  hostUserId: string;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  bandFever: number;
  bandHealth: number;
  members: BandMember[];
  createdAt: string;
}

@Injectable()
export class MultiplayerService {
  private readonly rooms = new Map<string, BandRoom>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly gameplayService: GameplayService,
  ) {}

  private generateRoomCode(): string {
    return randomBytes(3).toString('hex').toUpperCase();
  }

  async createRoom(
    beatmapId: string,
    difficulty: Difficulty,
    host: { id: string; username: string },
    isPublic = false,
    socketId: string | null = null,
  ): Promise<BandRoom> {
    const beatmap = await this.prisma.beatmap.findUnique({
      where: { id: beatmapId },
      select: { id: true, title: true, isBandMap: true },
    });
    if (!beatmap) {
      throw new NotFoundException('Beatmap not found');
    }
    if (!beatmap.isBandMap) {
      throw new BadRequestException(
        'This song is solo-only and cannot be played in Band Mode',
      );
    }

    let code = this.generateRoomCode();
    while (this.rooms.has(code)) {
      code = this.generateRoomCode();
    }

    const room: BandRoom = {
      code,
      beatmapId: beatmap.id,
      songTitle: beatmap.title,
      difficulty,
      isPublic,
      hostUserId: host.id,
      status: 'WAITING',
      bandFever: 0,
      bandHealth: 100,
      members: [
        {
          socketId,
          userId: host.id,
          username: host.username,
          bandPart: null,
          isReady: false,
          score: 0,
          combo: 0,
          health: 100,
          finished: false,
        },
      ],
      createdAt: new Date().toISOString(),
    };

    this.rooms.set(code, room);
    return room;
  }

  getRoom(code: string): BandRoom {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) {
      throw new NotFoundException(`Band room ${code} not found`);
    }
    return room;
  }

  getOpenRooms(): BandRoom[] {
    return Array.from(this.rooms.values()).filter(
      (r) => r.isPublic && r.status === 'WAITING' && r.members.length < 4,
    );
  }

  async inviteToRoom(
    code: string,
    toEmail: string,
    inviter: AuthenticatedUser,
  ) {
    const room = this.getRoom(code);
    await this.mailService.sendBandRoomInviteEmail(
      toEmail,
      inviter.username,
      room.code,
      room.songTitle,
      room.difficulty,
    );

    return {
      message: `Invitation sent to ${toEmail}`,
      roomCode: room.code,
    };
  }

  joinRoom(
    code: string,
    player: { userId: string; username: string; socketId: string },
  ): BandRoom {
    const room = this.getRoom(code);
    if (room.status !== 'WAITING') {
      throw new BadRequestException('Room has already started playing');
    }

    const existing = room.members.find((m) => m.userId === player.userId);
    if (existing) {
      existing.socketId = player.socketId;
      return room;
    }

    if (room.members.length >= 4) {
      throw new BadRequestException('Band room is full (max 4 players)');
    }

    room.members.push({
      socketId: player.socketId,
      userId: player.userId,
      username: player.username,
      bandPart: null,
      isReady: false,
      score: 0,
      combo: 0,
      health: 100,
      finished: false,
    });

    return room;
  }

  async joinRandomQueue(
    beatmapId: string,
    difficulty: Difficulty,
    player: { userId: string; username: string; socketId: string },
  ): Promise<BandRoom> {
    const open = this.getOpenRooms().find(
      (r) => r.beatmapId === beatmapId && r.difficulty === difficulty,
    );

    if (open) {
      return this.joinRoom(open.code, player);
    }

    return this.createRoom(
      beatmapId,
      difficulty,
      { id: player.userId, username: player.username },
      true,
      player.socketId,
    );
  }

  selectPart(code: string, userId: string, bandPart: BandPart): BandRoom {
    const room = this.getRoom(code);
    const member = room.members.find((m) => m.userId === userId);
    if (!member) {
      throw new ForbiddenException('You are not a member of this band room');
    }

    const takenByOther = room.members.find(
      (m) => m.userId !== userId && m.bandPart === bandPart,
    );
    if (takenByOther) {
      throw new BadRequestException(
        `Instrument part ${bandPart} is already claimed by ${takenByOther.username}`,
      );
    }

    member.bandPart = bandPart;
    return room;
  }

  toggleReady(code: string, userId: string): BandRoom {
    const room = this.getRoom(code);
    const member = room.members.find((m) => m.userId === userId);
    if (!member) {
      throw new ForbiddenException('You are not a member of this band room');
    }

    member.isReady = !member.isReady;
    return room;
  }

  startGame(code: string, userId: string) {
    const room = this.getRoom(code);
    if (room.hostUserId !== userId) {
      throw new ForbiddenException('Only the room host can start the game');
    }

    const notReady = room.members.filter((m) => !m.isReady);
    if (notReady.length > 0) {
      throw new BadRequestException('All band members must be ready to start');
    }

    room.status = 'PLAYING';
    room.bandFever = 0;
    room.bandHealth = 100;

    return {
      room,
      countdownSec: 3,
      startsAt: Date.now() + 3000,
    };
  }

  recordNotePulse(
    code: string,
    userId: string,
    pulse: { score: number; combo: number; health: number },
  ): BandRoom {
    const room = this.getRoom(code);
    const member = room.members.find((m) => m.userId === userId);
    if (!member) {
      throw new ForbiddenException('You are not a member of this band room');
    }

    member.score = pulse.score;
    member.combo = pulse.combo;
    member.health = pulse.health;

    const avgHealth =
      room.members.reduce((sum, m) => sum + m.health, 0) / room.members.length;
    room.bandHealth = Math.round(avgHealth);

    if (pulse.combo > 0) {
      room.bandFever = Math.min(100, room.bandFever + 5);
    } else {
      room.bandFever = Math.max(0, room.bandFever - 10);
    }

    return room;
  }

  async finishSong(
    code: string,
    userId: string,
    payload: {
      chartId?: string;
      judgments?: JudgmentEvent[];
      finalScore?: number;
    },
  ) {
    const room = this.getRoom(code);
    const member = room.members.find((m) => m.userId === userId);
    if (!member) {
      throw new ForbiddenException('You are not a member of this band room');
    }

    let savedScore: any = null;
    if (payload.chartId && payload.judgments && payload.judgments.length > 0) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          username: true,
          role: true,
          xp: true,
          level: true,
          avatarPath: true,
        },
      });
      if (dbUser) {
        savedScore = await this.gameplayService.submitScore(
          {
            chartId: payload.chartId,
            mode: 'BAND',
            bandRoomCode: room.code,
            judgments: payload.judgments,
          },
          dbUser,
        );
        member.score = savedScore.totalScore;
      }
    } else if (typeof payload.finalScore === 'number') {
      member.score = payload.finalScore;
    }

    member.finished = true;
    const allFinished = room.members.every((m) => m.finished);
    if (allFinished) {
      room.status = 'FINISHED';
    }

    const bandTotalScore = room.members.reduce((sum, m) => sum + m.score, 0);

    return {
      roomCode: room.code,
      bandTotalScore,
      allFinished,
      savedScore,
      members: room.members,
    };
  }

  handleDisconnect(socketId: string): BandRoom | null {
    for (const room of this.rooms.values()) {
      const member = room.members.find((m) => m.socketId === socketId);
      if (member) {
        member.socketId = null;
        return room;
      }
    }
    return null;
  }
}

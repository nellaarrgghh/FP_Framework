import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreatorRequestStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { CreateCreatorRequestDto } from './dto/create-creator-request.dto';
import { ReviewCreatorRequestDto } from './dto/review-creator-request.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async getPublicProfile(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        role: true,
        bio: true,
        avatarPath: true,
        xp: true,
        level: true,
        keybindsJson: true,
        createdAt: true,
        _count: {
          select: {
            followers: true,
            following: true,
            beatmaps: true,
            scores: true,
          },
        },
        beatmaps: {
          select: {
            id: true,
            title: true,
            artist: true,
            bpm: true,
            sourceType: true,
            status: true,
            isBandMap: true,
            coverFilePath: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        scores: {
          select: {
            id: true,
            totalScore: true,
            maxCombo: true,
            xpEarned: true,
            finalHealth: true,
            isGameOver: true,
            mode: true,
            createdAt: true,
            beatmap: { select: { id: true, title: true, artist: true } },
            chart: { select: { id: true, difficulty: true, bandPart: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const { keybindsJson, _count, ...rest } = user;
    return {
      ...rest,
      keybinds: JSON.parse(keybindsJson),
      followerCount: _count.followers,
      followingCount: _count.following,
      beatmapCount: _count.beatmaps,
      scoreCount: _count.scores,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    let keybindsJson = existing.keybindsJson;
    if (dto.keybinds) {
      const current = JSON.parse(existing.keybindsJson);
      const merged = {
        ...current,
        ...(dto.keybinds['4'] ? { '4': dto.keybinds['4'] } : {}),
        ...(dto.keybinds['6'] ? { '6': dto.keybinds['6'] } : {}),
        ...(dto.keybinds['8'] ? { '8': dto.keybinds['8'] } : {}),
      };
      keybindsJson = JSON.stringify(merged);
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
        keybindsJson,
      },
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        bio: true,
        avatarPath: true,
        xp: true,
        level: true,
        keybindsJson: true,
        createdAt: true,
      },
    });

    return {
      ...updated,
      keybinds: JSON.parse(updated.keybindsJson),
    };
  }

  async updateAvatar(userId: string, file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Avatar image file is required');
    }

    const avatarPath = `uploads/avatars/${file.filename}`;
    return this.prisma.user.update({
      where: { id: userId },
      data: { avatarPath },
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        bio: true,
        avatarPath: true,
        xp: true,
        level: true,
        createdAt: true,
      },
    });
  }

  async followUser(followerId: string, targetUserId: string) {
    if (followerId === targetUserId) {
      throw new BadRequestException('You cannot follow yourself');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!target) {
      throw new NotFoundException('Target user not found');
    }

    const existing = await this.prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId,
          followingId: targetUserId,
        },
      },
    });

    if (existing) {
      throw new ConflictException('Already following this user');
    }

    await this.prisma.follow.create({
      data: { followerId, followingId: targetUserId },
    });

    return {
      message: `Now following ${target.username}`,
      followerId,
      followingId: targetUserId,
    };
  }

  async unfollowUser(followerId: string, targetUserId: string) {
    const existing = await this.prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId,
          followingId: targetUserId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Follow relationship not found');
    }

    await this.prisma.follow.delete({
      where: {
        followerId_followingId: {
          followerId,
          followingId: targetUserId,
        },
      },
    });

    return {
      message: 'Unfollowed user successfully',
      followerId,
      followingId: targetUserId,
    };
  }

  async submitCreatorRequest(userId: string, dto: CreateCreatorRequestDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.role !== Role.PLAYER) {
      throw new BadRequestException(
        'Only PLAYER accounts need to apply for Verified Creator status',
      );
    }

    const pending = await this.prisma.creatorRequest.findFirst({
      where: { userId, status: CreatorRequestStatus.PENDING },
    });
    if (pending) {
      throw new ConflictException(
        'You already have a pending creator verification request',
      );
    }

    return this.prisma.creatorRequest.create({
      data: {
        userId,
        portfolioUrl: dto.portfolioUrl ?? null,
        reason: dto.reason,
      },
    });
  }

  async listCreatorRequests() {
    return this.prisma.creatorRequest.findMany({
      include: {
        user: { select: { id: true, username: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async reviewCreatorRequest(id: string, dto: ReviewCreatorRequestDto) {
    const request = await this.prisma.creatorRequest.findUnique({
      where: { id },
      include: { user: true },
    });

    if (!request) {
      throw new NotFoundException('Creator request not found');
    }

    const updated = await this.prisma.creatorRequest.update({
      where: { id },
      data: {
        status: dto.status,
        adminNote: dto.adminNote ?? null,
      },
    });

    if (dto.status === CreatorRequestStatus.APPROVED) {
      await this.prisma.user.update({
        where: { id: request.userId },
        data: { role: Role.VERIFIED_CREATOR },
      });
    }

    void this.mailService.sendCreatorStatusEmail(
      request.user.email,
      request.user.username,
      dto.status,
      dto.adminNote,
    );

    return updated;
  }
}

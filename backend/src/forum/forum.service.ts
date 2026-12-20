import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { CreateThreadDto } from './dto/create-thread.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { ModerateThreadDto } from './dto/moderate-thread.dto';
import { QueryThreadsDto } from './dto/query-threads.dto';

@Injectable()
export class ForumService {
  constructor(private readonly prisma: PrismaService) {}

  async createThread(dto: CreateThreadDto, user: AuthenticatedUser) {
    return this.prisma.forumThread.create({
      data: {
        title: dto.title,
        content: dto.content,
        category: dto.category,
        authorId: user.id,
      },
      include: {
        author: { select: { id: true, username: true, role: true } },
        _count: { select: { comments: true } },
      },
    });
  }

  async findAllThreads(query: QueryThreadsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const where: Prisma.ForumThreadWhereInput = {};
    if (query.category) {
      where.category = query.category;
    }
    if (query.search) {
      where.OR = [
        { title: { contains: query.search } },
        { content: { contains: query.search } },
      ];
    }

    const [total, threads] = await Promise.all([
      this.prisma.forumThread.count({ where }),
      this.prisma.forumThread.findMany({
        where,
        include: {
          author: { select: { id: true, username: true, role: true } },
          _count: { select: { comments: true } },
        },
        orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      data: threads,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findOneThread(id: string, page = 1, limit = 10) {
    const thread = await this.prisma.forumThread.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, username: true, role: true } },
      },
    });

    if (!thread) {
      throw new NotFoundException('Forum thread not found');
    }

    const [totalComments, comments] = await Promise.all([
      this.prisma.forumComment.count({ where: { threadId: id } }),
      this.prisma.forumComment.findMany({
        where: { threadId: id },
        include: {
          author: { select: { id: true, username: true, role: true } },
        },
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      ...thread,
      comments: {
        data: comments,
        meta: {
          total: totalComments,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(totalComments / limit)),
        },
      },
    };
  }

  async addComment(
    threadId: string,
    dto: CreateCommentDto,
    user: AuthenticatedUser,
  ) {
    const thread = await this.prisma.forumThread.findUnique({
      where: { id: threadId },
    });

    if (!thread) {
      throw new NotFoundException('Forum thread not found');
    }

    const isStaff = user.role === Role.MODERATOR || user.role === Role.ADMIN;
    if (thread.isLocked && !isStaff) {
      throw new ForbiddenException(
        'This thread is locked. Only moderators or admins can reply.',
      );
    }

    return this.prisma.forumComment.create({
      data: {
        content: dto.content,
        authorId: user.id,
        threadId,
      },
      include: {
        author: { select: { id: true, username: true, role: true } },
      },
    });
  }

  async moderateThread(id: string, dto: ModerateThreadDto) {
    const thread = await this.prisma.forumThread.findUnique({ where: { id } });
    if (!thread) {
      throw new NotFoundException('Forum thread not found');
    }

    return this.prisma.forumThread.update({
      where: { id },
      data: {
        ...(dto.isPinned !== undefined ? { isPinned: dto.isPinned } : {}),
        ...(dto.isLocked !== undefined ? { isLocked: dto.isLocked } : {}),
      },
    });
  }

  async deleteThread(id: string, user: AuthenticatedUser) {
    const thread = await this.prisma.forumThread.findUnique({ where: { id } });
    if (!thread) {
      throw new NotFoundException('Forum thread not found');
    }

    const canDelete =
      thread.authorId === user.id ||
      user.role === Role.MODERATOR ||
      user.role === Role.ADMIN;

    if (!canDelete) {
      throw new ForbiddenException(
        'Only the thread author, a moderator, or an admin can delete this thread',
      );
    }

    await this.prisma.forumThread.delete({ where: { id } });
    return { message: 'Thread deleted successfully', id };
  }
}

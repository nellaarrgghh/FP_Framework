import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { ForumService } from './forum.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { CreateThreadDto } from './dto/create-thread.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { ModerateThreadDto } from './dto/moderate-thread.dto';
import { QueryThreadsDto } from './dto/query-threads.dto';

@Controller('forum/threads')
export class ForumController {
  constructor(private readonly forumService: ForumService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  createThread(
    @Body() dto: CreateThreadDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forumService.createThread(dto, user);
  }

  @Get()
  findAllThreads(@Query() query: QueryThreadsDto) {
    return this.forumService.findAllThreads(query);
  }

  @Get(':id')
  findOneThread(
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.forumService.findOneThread(
      id,
      page ? Number(page) : 1,
      limit ? Number(limit) : 10,
    );
  }

  @Post(':id/comments')
  @UseGuards(JwtAuthGuard)
  addComment(
    @Param('id') id: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forumService.addComment(id, dto, user);
  }

  @Patch(':id/moderate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.MODERATOR, Role.ADMIN)
  moderateThread(@Param('id') id: string, @Body() dto: ModerateThreadDto) {
    return this.forumService.moderateThread(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  deleteThread(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.forumService.deleteThread(id, user);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { createMulterOptions } from '../common/upload.util';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { CreateCreatorRequestDto } from './dto/create-creator-request.dto';
import { ReviewCreatorRequestDto } from './dto/review-creator-request.dto';

const avatarUploadOptions = createMulterOptions({
  folder: 'avatars',
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  maxSizeBytes: 3 * 1024 * 1024,
});

@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Patch('users/me')
  @UseGuards(JwtAuthGuard)
  updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Patch('users/me/avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', avatarUploadOptions))
  uploadAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.usersService.updateAvatar(user.id, file);
  }

  @Post('users/creator-request')
  @UseGuards(JwtAuthGuard)
  submitCreatorRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCreatorRequestDto,
  ) {
    return this.usersService.submitCreatorRequest(user.id, dto);
  }

  @Post('users/:id/follow')
  @UseGuards(JwtAuthGuard)
  followUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetId: string,
  ) {
    return this.usersService.followUser(user.id, targetId);
  }

  @Delete('users/:id/follow')
  @UseGuards(JwtAuthGuard)
  unfollowUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetId: string,
  ) {
    return this.usersService.unfollowUser(user.id, targetId);
  }

  @Get('users/:username')
  getPublicProfile(@Param('username') username: string) {
    return this.usersService.getPublicProfile(username);
  }

  @Get('admin/creator-requests')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  listCreatorRequests() {
    return this.usersService.listCreatorRequests();
  }

  @Patch('admin/creator-requests/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  reviewCreatorRequest(
    @Param('id') id: string,
    @Body() dto: ReviewCreatorRequestDto,
  ) {
    return this.usersService.reviewCreatorRequest(id, dto);
  }
}

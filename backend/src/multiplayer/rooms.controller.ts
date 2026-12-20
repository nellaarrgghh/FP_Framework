import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { MultiplayerService } from './multiplayer.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { CreateRoomDto } from './dto/create-room.dto';
import { InviteRoomDto } from './dto/invite-room.dto';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly multiplayerService: MultiplayerService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  createRoom(
    @Body() dto: CreateRoomDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.multiplayerService.createRoom(
      dto.beatmapId,
      dto.difficulty,
      { id: user.id, username: user.username },
      dto.isPublic ?? false,
    );
  }

  @Post(':code/invite')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  inviteToRoom(
    @Param('code') code: string,
    @Body() dto: InviteRoomDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.multiplayerService.inviteToRoom(code, dto.email, user);
  }

  @Get('open')
  getOpenRooms() {
    return this.multiplayerService.getOpenRooms();
  }
}

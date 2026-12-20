import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GameplayService } from './gameplay.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { SubmitScoreDto } from './dto/submit-score.dto';
import { QueryLeaderboardDto } from './dto/query-leaderboard.dto';

@Controller()
export class GameplayController {
  constructor(private readonly gameplayService: GameplayService) {}

  @Post('scores')
  @UseGuards(JwtAuthGuard)
  submitScore(
    @Body() dto: SubmitScoreDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gameplayService.submitScore(dto, user);
  }

  @Get('beatmaps/:id/leaderboard')
  getLeaderboard(
    @Param('id') beatmapId: string,
    @Query() query: QueryLeaderboardDto,
  ) {
    return this.gameplayService.getLeaderboard(beatmapId, query);
  }
}

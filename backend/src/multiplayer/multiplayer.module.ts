import { Module } from '@nestjs/common';
import { MultiplayerService } from './multiplayer.service';
import { RoomsController } from './rooms.controller';
import { BandGateway } from './band.gateway';
import { GameplayModule } from '../gameplay/gameplay.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [GameplayModule, AuthModule],
  controllers: [RoomsController],
  providers: [MultiplayerService, BandGateway],
  exports: [MultiplayerService],
})
export class MultiplayerModule {}

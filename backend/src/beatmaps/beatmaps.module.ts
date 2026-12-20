import { Module } from '@nestjs/common';
import { BeatmapsService } from './beatmaps.service';
import { BeatmapsController } from './beatmaps.controller';

@Module({
  controllers: [BeatmapsController],
  providers: [BeatmapsService],
  exports: [BeatmapsService],
})
export class BeatmapsModule {}

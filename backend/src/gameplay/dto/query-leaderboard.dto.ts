import { IsEnum, IsOptional } from 'class-validator';
import { BandPart, Difficulty } from '@prisma/client';

export class QueryLeaderboardDto {
  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;

  @IsOptional()
  @IsEnum(BandPart)
  bandPart?: BandPart;
}

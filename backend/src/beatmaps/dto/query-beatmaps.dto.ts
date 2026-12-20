import { Type } from 'class-transformer';
import {
  IsBooleanString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { AudioSourceType, Difficulty, MapStatus } from '@prisma/client';

export class QueryBeatmapsDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;

  @IsOptional()
  @IsEnum(AudioSourceType)
  sourceType?: AudioSourceType;

  @IsOptional()
  @IsEnum(MapStatus)
  status?: MapStatus;

  @IsOptional()
  @IsBooleanString()
  isBandMap?: string;

  @IsOptional()
  @IsIn(['newest', 'bpm'])
  sortBy?: 'newest' | 'bpm' = 'newest';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}

import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { BandPart, Difficulty } from '@prisma/client';

export class ChartNoteDto {
  @IsInt()
  @Min(0)
  timeMs: number;

  @IsInt()
  @Min(0)
  lane: number;

  @IsInt()
  @Min(0)
  durationMs: number;
}

export class CreateChartDto {
  @IsEnum(Difficulty)
  difficulty: Difficulty;

  @IsOptional()
  @IsEnum(BandPart)
  bandPart?: BandPart;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  keyCount?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChartNoteDto)
  notes?: ChartNoteDto[];
}

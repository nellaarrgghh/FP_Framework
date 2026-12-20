import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AudioSourceType } from '@prisma/client';

export class CreateBeatmapDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  artist: string;

  @IsInt()
  @Min(30)
  @Max(400)
  bpm: number;

  @IsInt()
  @Min(5000)
  durationMs: number;

  @IsEnum(AudioSourceType)
  sourceType: AudioSourceType;

  @IsOptional()
  @IsString()
  youtubeVideoId?: string;

  @IsOptional()
  @IsBoolean()
  isBandMap?: boolean;
}

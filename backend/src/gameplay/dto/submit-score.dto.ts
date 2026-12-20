import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { JudgmentType } from '../scoring.engine';

export class JudgmentEventDto {
  @IsInt()
  @Min(0)
  noteIndex: number;

  @IsIn(['PERFECT', 'GOOD', 'EARLY', 'LATE', 'MISS'])
  judgment: JudgmentType;
}

export class SubmitScoreDto {
  @IsUUID()
  chartId: string;

  @IsOptional()
  @IsIn(['SOLO', 'BAND'])
  mode?: 'SOLO' | 'BAND' = 'SOLO';

  @IsOptional()
  @IsString()
  bandRoomCode?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => JudgmentEventDto)
  judgments: JudgmentEventDto[];
}

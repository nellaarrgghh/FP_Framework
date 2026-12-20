import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { Difficulty } from '@prisma/client';

export class CreateRoomDto {
  @IsUUID()
  beatmapId: string;

  @IsEnum(Difficulty)
  difficulty: Difficulty;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

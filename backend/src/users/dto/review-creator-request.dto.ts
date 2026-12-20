import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CreatorRequestStatus } from '@prisma/client';

export class ReviewCreatorRequestDto {
  @IsEnum(CreatorRequestStatus)
  status: CreatorRequestStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}

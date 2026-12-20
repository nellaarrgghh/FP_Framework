import { IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreateCreatorRequestDto {
  @IsOptional()
  @IsUrl()
  portfolioUrl?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

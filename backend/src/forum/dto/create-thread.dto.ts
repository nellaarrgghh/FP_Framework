import { IsIn, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateThreadDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(150)
  title: string;

  @IsString()
  @IsNotEmpty()
  content: string;

  @IsIn(['GENERAL', 'BEATMAP_SHOWCASE', 'BAND_RECRUITMENT', 'HELP'])
  category: string;
}

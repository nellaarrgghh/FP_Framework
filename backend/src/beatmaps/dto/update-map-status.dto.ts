import { IsEnum } from 'class-validator';
import { MapStatus } from '@prisma/client';

export class UpdateMapStatusDto {
  @IsEnum(MapStatus)
  status: MapStatus;
}

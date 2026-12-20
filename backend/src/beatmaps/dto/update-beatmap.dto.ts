import { PartialType } from '@nestjs/mapped-types';
import { CreateBeatmapDto } from './create-beatmap.dto';

export class UpdateBeatmapDto extends PartialType(CreateBeatmapDto) {}

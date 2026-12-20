import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileFieldsInterceptor,
  FileInterceptor,
} from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { BeatmapsService } from './beatmaps.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { createMulterOptions } from '../common/upload.util';
import { CreateBeatmapDto } from './dto/create-beatmap.dto';
import { UpdateBeatmapDto } from './dto/update-beatmap.dto';
import { UpdateMapStatusDto } from './dto/update-map-status.dto';
import { CreateChartDto } from './dto/create-chart.dto';
import { QueryBeatmapsDto } from './dto/query-beatmaps.dto';

const AUDIO_EXTENSIONS = ['.mp3', '.ogg', '.wav'];
const COVER_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

const mediaUploadOptions = {
  storage: diskStorage({
    destination: (_req, file, cb) => {
      const folder = file.fieldname === 'cover' ? 'covers' : 'audio';
      const dir = path.join(process.cwd(), 'uploads', folder);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 15 * 1024 * 1024,
  },
  fileFilter: (
    _req: any,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'audio') {
      if (!AUDIO_EXTENSIONS.includes(ext)) {
        return cb(
          new BadRequestException(
            `Invalid audio file type. Allowed: ${AUDIO_EXTENSIONS.join(', ')}`,
          ),
          false,
        );
      }
      return cb(null, true);
    }
    if (file.fieldname === 'cover') {
      if (!COVER_EXTENSIONS.includes(ext)) {
        return cb(
          new BadRequestException(
            `Invalid cover image type. Allowed: ${COVER_EXTENSIONS.join(', ')}`,
          ),
          false,
        );
      }
      return cb(null, true);
    }
    return cb(new BadRequestException('Unexpected upload field'), false);
  },
};

const chartUploadOptions = createMulterOptions({
  folder: 'beatmaps',
  allowedExtensions: ['.json'],
  maxSizeBytes: 2 * 1024 * 1024,
});

@Controller('beatmaps')
export class BeatmapsController {
  constructor(private readonly beatmapsService: BeatmapsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Body() dto: CreateBeatmapDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.beatmapsService.create(dto, user);
  }

  @Post(':id/audio')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'audio', maxCount: 1 },
        { name: 'cover', maxCount: 1 },
      ],
      mediaUploadOptions,
    ),
  )
  uploadMedia(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles()
    files: { audio?: Express.Multer.File[]; cover?: Express.Multer.File[] },
  ) {
    return this.beatmapsService.uploadMedia(id, user, files);
  }

  @Post(':id/charts')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', chartUploadOptions))
  addChart(
    @Param('id') id: string,
    @Body() dto: CreateChartDto,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.beatmapsService.addChart(id, dto, user, file);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateMapStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.beatmapsService.updateStatus(id, dto, user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBeatmapDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.beatmapsService.update(id, dto, user);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.beatmapsService.remove(id, user);
  }

  @Get()
  findAll(@Query() query: QueryBeatmapsDto) {
    return this.beatmapsService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.beatmapsService.findOne(id);
  }
}

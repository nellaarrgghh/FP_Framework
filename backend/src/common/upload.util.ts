import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface UploadConfig {
  folder: 'avatars' | 'audio' | 'covers' | 'beatmaps';
  allowedExtensions: string[];
  allowedMimeTypes?: string[];
  maxSizeBytes: number;
}

export function createMulterOptions(config: UploadConfig): MulterOptions {
  const destinationDir = path.join(process.cwd(), 'uploads', config.folder);

  return {
    storage: diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(destinationDir, { recursive: true });
        cb(null, destinationDir);
      },
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${randomUUID()}${ext}`);
      },
    }),
    limits: {
      fileSize: config.maxSizeBytes,
    },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const extAllowed = config.allowedExtensions.includes(ext);
      const mimeAllowed =
        !config.allowedMimeTypes ||
        config.allowedMimeTypes.includes(file.mimetype);

      if (!extAllowed || !mimeAllowed) {
        return cb(
          new BadRequestException(
            `Invalid file type. Allowed extensions: ${config.allowedExtensions.join(', ')}`,
          ),
          false,
        );
      }

      cb(null, true);
    },
  };
}

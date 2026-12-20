import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response, NextFunction } from 'express';
import { extname, resolve } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const publicMedia = [
    { folder: 'avatars', extensions: ['.png', '.jpg', '.jpeg', '.webp'] },
    { folder: 'covers', extensions: ['.png', '.jpg', '.jpeg', '.webp'] },
    { folder: 'audio', extensions: ['.mp3', '.ogg', '.wav'] },
  ];
  for (const { folder, extensions } of publicMedia) {
    const prefix = `/uploads/${folder}`;
    app.use(prefix, (req: Request, res: Response, next: NextFunction) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (!extensions.includes(extname(req.path).toLowerCase())) {
        res.sendStatus(404);
        return;
      }
      next();
    });
    app.useStaticAssets(resolve(process.cwd(), 'uploads', folder), {
      prefix,
      dotfiles: 'deny',
      index: false,
      redirect: false,
    });
  }

  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = process.env.PORT ? Number(process.env.PORT) : 3000;
  await app.listen(port);
  console.log(`BeatForge API listening on http://localhost:${port}`);
}

bootstrap();

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { MailModule } from './mail/mail.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { BeatmapsModule } from './beatmaps/beatmaps.module';
import { GameplayModule } from './gameplay/gameplay.module';
import { MultiplayerModule } from './multiplayer/multiplayer.module';
import { ForumModule } from './forum/forum.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    MailModule,
    AuthModule,
    UsersModule,
    BeatmapsModule,
    GameplayModule,
    MultiplayerModule,
    ForumModule,
  ],
  controllers: [AppController],
})
export class AppModule {}

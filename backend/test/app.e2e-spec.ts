import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import * as fs from 'fs';
import * as path from 'path';
import { io, Socket } from 'socket.io-client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { AudioSourceType, BandPart, Difficulty, Role } from '@prisma/client';

describe('BeatForge API & Band Mode WebSockets (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let baseWsUrl: string;

  let playerToken: string;
  let playerId: string;
  let secondPlayerToken: string;
  let secondPlayerId: string;
  let creatorToken: string;
  let modToken: string;
  let adminToken: string;

  const createdFiles: string[] = [];

  const trackFile = (relativePath?: string | null) => {
    if (relativePath) {
      createdFiles.push(path.resolve(process.cwd(), relativePath));
    }
  };

  const resetDatabase = async () => {
    await prisma.forumComment.deleteMany();
    await prisma.forumThread.deleteMany();
    await prisma.score.deleteMany();
    await prisma.beatmapChart.deleteMany();
    await prisma.beatmap.deleteMany();
    await prisma.creatorRequest.deleteMany();
    await prisma.follow.deleteMany();
    await prisma.user.deleteMany();
  };

  const registerUser = async (
    email: string,
    username: string,
    role: Role = Role.PLAYER,
    password = 'Password123!',
  ) => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, username, password, role })
      .expect(201);
    return res.body as {
      accessToken: string;
      refreshToken: string;
      user: { id: string; email: string; username: string; role: Role };
    };
  };

  const emitWithAck = <T = any>(
    socket: Socket,
    event: string,
    payload: any,
  ): Promise<T> =>
    new Promise((resolve) => {
      socket.emit(event, payload, (response: T) => resolve(response));
    });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.enableCors({
      origin: 'http://localhost:5173',
      credentials: true,
    });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    prisma = app.get<PrismaService>(PrismaService);
    await app.listen(0);
    const addr = app.getHttpServer().address();
    baseWsUrl = `http://127.0.0.1:${addr.port}/band`;
  });

  beforeEach(async () => {
    await resetDatabase();

    const p1 = await registerUser('p1@beatforge.test', 'player1', Role.PLAYER);
    playerToken = p1.accessToken;
    playerId = p1.user.id;

    const p2 = await registerUser('p2@beatforge.test', 'player2', Role.PLAYER);
    secondPlayerToken = p2.accessToken;
    secondPlayerId = p2.user.id;

    const cr = await registerUser(
      'creator@beatforge.test',
      'creator1',
      Role.VERIFIED_CREATOR,
    );
    creatorToken = cr.accessToken;

    const mod = await registerUser(
      'mod@beatforge.test',
      'mod1',
      Role.MODERATOR,
    );
    modToken = mod.accessToken;

    const adm = await registerUser('admin@beatforge.test', 'admin1', Role.ADMIN);
    adminToken = adm.accessToken;
  });

  afterAll(async () => {
    await resetDatabase();
    for (const filePath of createdFiles) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    await app.close();
  });

  describe('Health Check', () => {
    it('GET /health returns service status (200)', async () => {
      const res = await request(app.getHttpServer()).get('/health').expect(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('beatforge-api');
    });
  });

  describe('1. Auth (Email, Google Mock, Refresh) & 4-Role RBAC', () => {
    it('registers (201), logs in (200), authenticates via Google mock (200), rotates refresh token (200), and logs out', async () => {
      const regRes = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'newbie@beatforge.test',
          username: 'newbie_jam',
          password: 'Password123!',
        })
        .expect(201);
      expect(regRes.body).toHaveProperty('accessToken');
      expect(regRes.body).toHaveProperty('refreshToken');

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'newbie@beatforge.test', password: 'Password123!' })
        .expect(200);
      expect(loginRes.body.user.username).toBe('newbie_jam');

      const googleRes = await request(app.getHttpServer())
        .post('/auth/google')
        .send({ idToken: 'mock-google:guser@beatforge.test:GooglePlayer:gid_999' })
        .expect(200);
      expect(googleRes.body.user.email).toBe('guser@beatforge.test');

      const refreshRes = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refreshToken: loginRes.body.refreshToken })
        .expect(200);
      expect(refreshRes.body).toHaveProperty('accessToken');

      await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Authorization', `Bearer ${refreshRes.body.accessToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refreshToken: refreshRes.body.refreshToken })
        .expect(401);
    });

    it('enforces 401 for unauthenticated requests and 403/200 for 4-role RBAC', async () => {
      await request(app.getHttpServer())
        .patch('/users/me')
        .send({ bio: 'No token' })
        .expect(401);

      const reqRes = await request(app.getHttpServer())
        .post('/users/creator-request')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({
          portfolioUrl: 'https://example.com/charts',
          reason: 'I have authored 10 high-quality 6-key ensemble charts.',
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`/admin/creator-requests/${reqRes.body.id}`)
        .set('Authorization', `Bearer ${playerToken}`)
        .send({ status: 'APPROVED' })
        .expect(403);

      const approveRes = await request(app.getHttpServer())
        .patch(`/admin/creator-requests/${reqRes.body.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED', adminNote: 'Great chart quality!' })
        .expect(200);
      expect(approveRes.body.status).toBe('APPROVED');

      const profileRes = await request(app.getHttpServer())
        .get('/users/player1')
        .expect(200);
      expect(profileRes.body.role).toBe(Role.VERIFIED_CREATOR);
    });
  });

  describe('2. File Uploads (Audio, Cover, Avatar)', () => {
    it('uploads valid .mp3 and .png (201), rejects unauth (401), invalid .exe (400), and oversized cover > 3MB (413)', async () => {
      const mapRes = await request(app.getHttpServer())
        .post('/beatmaps')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Pulse Runner',
          artist: 'Synthwave Lab',
          bpm: 128,
          durationMs: 120000,
          sourceType: AudioSourceType.UPLOAD,
        })
        .expect(201);
      const mapId = mapRes.body.id as string;

      await request(app.getHttpServer())
        .post(`/beatmaps/${mapId}/audio`)
        .attach('audio', Buffer.from('ID3dummy'), 'track.mp3')
        .expect(401);

      await request(app.getHttpServer())
        .post(`/beatmaps/${mapId}/audio`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .attach('audio', Buffer.from('MZ'), 'virus.exe')
        .expect(400);

      const hugePng = Buffer.alloc(3 * 1024 * 1024 + 100, 'a');
      await request(app.getHttpServer())
        .post(`/beatmaps/${mapId}/audio`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .attach('cover', hugePng, 'huge.png')
        .expect(413);

      const okRes = await request(app.getHttpServer())
        .post(`/beatmaps/${mapId}/audio`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .attach('audio', Buffer.from('ID3validmp3bytes'), 'song.mp3')
        .attach('cover', Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'cover.png')
        .expect(201);

      expect(okRes.body.audioFilePath).toMatch(/^uploads\/audio\/.+\.mp3$/);
      expect(okRes.body.coverFilePath).toMatch(/^uploads\/covers\/.+\.png$/);
      trackFile(okRes.body.audioFilePath);
      trackFile(okRes.body.coverFilePath);

      const avatarRes = await request(app.getHttpServer())
        .patch('/users/me/avatar')
        .set('Authorization', `Bearer ${playerToken}`)
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
          filename: 'me.png',
          contentType: 'image/png',
        })
        .expect(200);
      expect(avatarRes.body.avatarPath).toMatch(/^uploads\/avatars\/.+\.png$/);
      trackFile(avatarRes.body.avatarPath);
    });
  });

  describe('3. Beatmap & Chart Validation + Ownership', () => {
    it('creates UPLOAD & YOUTUBE beatmaps, validates 4-key EASY and 6-key HARD charts, rejects HARD with 4 keys (400), and enforces ownership (403/404)', async () => {
      const ytRes = await request(app.getHttpServer())
        .post('/beatmaps')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Electric Horizon',
          artist: 'Band X',
          bpm: 150,
          durationMs: 100000,
          sourceType: AudioSourceType.YOUTUBE,
          youtubeVideoId: 'abc123XYZ',
        })
        .expect(201);
      const mapId = ytRes.body.id as string;

      await request(app.getHttpServer())
        .post(`/beatmaps/${mapId}/charts`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          difficulty: Difficulty.EASY,
          bandPart: BandPart.LEAD,
          keyCount: 4,
          notes: [
            { timeMs: 1000, lane: 0, durationMs: 0 },
            { timeMs: 2000, lane: 3, durationMs: 0 },
          ],
        })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/beatmaps/${mapId}/charts`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          difficulty: Difficulty.HARD,
          bandPart: BandPart.GUITAR,
          keyCount: 6,
          notes: [
            { timeMs: 1000, lane: 0, durationMs: 0 },
            { timeMs: 2000, lane: 5, durationMs: 200 },
          ],
        })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/beatmaps/${mapId}/charts`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          difficulty: Difficulty.HARD,
          bandPart: BandPart.DRUMS,
          keyCount: 4,
          notes: [{ timeMs: 1000, lane: 0, durationMs: 0 }],
        })
        .expect(400);

      await request(app.getHttpServer())
        .patch(`/beatmaps/${mapId}`)
        .set('Authorization', `Bearer ${playerToken}`)
        .send({ title: 'Stolen Title' })
        .expect(403);

      const rankRes = await request(app.getHttpServer())
        .patch(`/beatmaps/${mapId}/status`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({ status: 'RANKED' })
        .expect(200);
      expect(rankRes.body.status).toBe('RANKED');

      await request(app.getHttpServer())
        .get('/beatmaps/00000000-0000-0000-0000-000000000000')
        .expect(404);
    });
  });

  describe('4. Search, Filter & Pagination (Beatmaps & Forum)', () => {
    it('searches, filters, and paginates beatmaps and forum threads', async () => {
      const m1 = await request(app.getHttpServer())
        .post('/beatmaps')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Midnight Jazz',
          artist: 'Quartet',
          bpm: 110,
          durationMs: 90000,
          sourceType: AudioSourceType.YOUTUBE,
          youtubeVideoId: 'jazz111',
        })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/beatmaps/${m1.body.id}/charts`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          difficulty: Difficulty.HARD,
          bandPart: BandPart.BASS,
          keyCount: 6,
          notes: [{ timeMs: 1000, lane: 2, durationMs: 0 }],
        })
        .expect(201);

      await request(app.getHttpServer())
        .post('/beatmaps')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Midnight Rock',
          artist: 'Amped',
          bpm: 165,
          durationMs: 95000,
          sourceType: AudioSourceType.UPLOAD,
        })
        .expect(201);

      const mapSearch = await request(app.getHttpServer())
        .get('/beatmaps')
        .query({ search: 'Midnight', sortBy: 'bpm', page: 1, limit: 1 })
        .expect(200);

      expect(mapSearch.body.data).toHaveLength(1);
      expect(mapSearch.body.data[0].title).toBe('Midnight Rock');
      expect(mapSearch.body.meta).toEqual({
        total: 2,
        page: 1,
        limit: 1,
        totalPages: 2,
      });

      const hardOnly = await request(app.getHttpServer())
        .get('/beatmaps')
        .query({ difficulty: Difficulty.HARD })
        .expect(200);
      expect(hardOnly.body.data).toHaveLength(1);
      expect(hardOnly.body.data[0].title).toBe('Midnight Jazz');

      await request(app.getHttpServer())
        .post('/forum/threads')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({
          title: 'Looking for Drummer',
          content: 'Need a 6-key drummer for ranked band runs.',
          category: 'BAND_RECRUITMENT',
        })
        .expect(201);

      const forumRes = await request(app.getHttpServer())
        .get('/forum/threads')
        .query({ search: 'Drummer', category: 'BAND_RECRUITMENT', page: 1, limit: 5 })
        .expect(200);
      expect(forumRes.body.data).toHaveLength(1);
      expect(forumRes.body.meta.total).toBe(1);
    });
  });

  describe('5. Scoring, Health, 10% Combo Ramp & Game Over Engine', () => {
    it('enforces EARLY/LATE 0 health loss, PERFECT >10% bonus XP, and 10 MISS Game Over', async () => {
      // Arrange: 100s song (10% threshold = 10,000ms) with 12 notes
      const mapRes = await request(app.getHttpServer())
        .post('/beatmaps')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Scoring Verification Track',
          artist: 'QA Band',
          bpm: 120,
          durationMs: 100000,
          sourceType: AudioSourceType.YOUTUBE,
          youtubeVideoId: 'score_vid',
        })
        .expect(201);

      const notes = [
        // 2 notes before 10% (2000ms, 5000ms)
        { timeMs: 2000, lane: 0, durationMs: 0 },
        { timeMs: 5000, lane: 1, durationMs: 0 },
        // 10 notes at/after 10% (10000ms .. 55000ms)
        ...Array.from({ length: 10 }, (_, i) => ({
          timeMs: 10000 + i * 5000,
          lane: i % 4,
          durationMs: 0,
        })),
      ];

      const chartRes = await request(app.getHttpServer())
        .post(`/beatmaps/${mapRes.body.id}/charts`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          difficulty: Difficulty.EASY,
          bandPart: BandPart.LEAD,
          keyCount: 4,
          notes,
        })
        .expect(201);
      const chartId = chartRes.body.id as string;

      const earlyLateRes = await request(app.getHttpServer())
        .post('/scores')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({
          chartId,
          judgments: notes.map((_, idx) => ({
            noteIndex: idx,
            judgment: idx % 2 === 0 ? 'EARLY' : 'LATE',
          })),
        })
        .expect(201);

      expect(earlyLateRes.body.finalHealth).toBe(100);
      expect(earlyLateRes.body.isGameOver).toBe(false);
      expect(earlyLateRes.body.earlyCount).toBe(6);
      expect(earlyLateRes.body.lateCount).toBe(6);

      const perfectRes = await request(app.getHttpServer())
        .post('/scores')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({
          chartId,
          judgments: notes.map((_, idx) => ({
            noteIndex: idx,
            judgment: 'PERFECT',
          })),
        })
        .expect(201);

      expect(perfectRes.body.totalScore).toBe(12 * 150);
      expect(perfectRes.body.bonusXp).toBeGreaterThan(0);
      expect(perfectRes.body.xpEarned).toBeGreaterThan(perfectRes.body.baseXp);
      expect(perfectRes.body.newLevel).toBeGreaterThanOrEqual(2);

      const gameOverRes = await request(app.getHttpServer())
        .post('/scores')
        .set('Authorization', `Bearer ${secondPlayerToken}`)
        .send({
          chartId,
          judgments: notes.map((_, idx) => ({
            noteIndex: idx,
            judgment: 'MISS',
          })),
        })
        .expect(201);

      expect(gameOverRes.body.finalHealth).toBe(0);
      expect(gameOverRes.body.isGameOver).toBe(true);
      expect(gameOverRes.body.status).toBe('FAILED');
      expect(gameOverRes.body.missCount).toBe(10);

      const lbRes = await request(app.getHttpServer())
        .get(`/beatmaps/${mapRes.body.id}/leaderboard`)
        .query({ difficulty: Difficulty.EASY, bandPart: BandPart.LEAD })
        .expect(200);

      expect(lbRes.body.every((entry: any) => entry.isGameOver === false)).toBe(
        true,
      );
      expect(lbRes.body[0].totalScore).toBe(1800);
    });
  });

  describe('6. Social Graph & Forum Moderation', () => {
    it('handles follow/unfollow (201/200), prevents self-follow (400), and enforces locked thread moderation (403/200)', async () => {
      await request(app.getHttpServer())
        .post(`/users/${playerId}/follow`)
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(400);

      await request(app.getHttpServer())
        .post(`/users/${secondPlayerId}/follow`)
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(201);

      await request(app.getHttpServer())
        .delete(`/users/${secondPlayerId}/follow`)
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);

      const threadRes = await request(app.getHttpServer())
        .post('/forum/threads')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({
          title: '6-Key Ergonomics Guide',
          content: 'Try EFD + JIK for comfortable two-row play.',
          category: 'HELP',
        })
        .expect(201);
      const threadId = threadRes.body.id as string;

      await request(app.getHttpServer())
        .patch(`/forum/threads/${threadId}/moderate`)
        .set('Authorization', `Bearer ${playerToken}`)
        .send({ isLocked: true, isPinned: true })
        .expect(403);

      const modRes = await request(app.getHttpServer())
        .patch(`/forum/threads/${threadId}/moderate`)
        .set('Authorization', `Bearer ${modToken}`)
        .send({ isLocked: true, isPinned: true })
        .expect(200);
      expect(modRes.body.isLocked).toBe(true);
      expect(modRes.body.isPinned).toBe(true);

      await request(app.getHttpServer())
        .post(`/forum/threads/${threadId}/comments`)
        .set('Authorization', `Bearer ${playerToken}`)
        .send({ content: 'Trying to reply while locked' })
        .expect(403);

      await request(app.getHttpServer())
        .post(`/forum/threads/${threadId}/comments`)
        .set('Authorization', `Bearer ${modToken}`)
        .send({ content: 'Pinned for reference!' })
        .expect(201);

      const detailRes = await request(app.getHttpServer())
        .get(`/forum/threads/${threadId}`)
        .expect(200);
      expect(detailRes.body.comments.data).toHaveLength(1);
    });
  });

  describe('7. Band Mode REST + Socket.io WebSocket Sync', () => {
    it('creates room (201), sends invite email (200), syncs two Socket.io clients across LEAD & DRUMS parts, and rejects duplicate part', async () => {
      const mapRes = await request(app.getHttpServer())
        .post('/beatmaps')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Band Jam Anthem',
          artist: 'Ensemble 4',
          bpm: 135,
          durationMs: 90000,
          sourceType: AudioSourceType.YOUTUBE,
          youtubeVideoId: 'band_anthem_1',
          isBandMap: true,
        })
        .expect(201);

      const roomRes = await request(app.getHttpServer())
        .post('/rooms')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({
          beatmapId: mapRes.body.id,
          difficulty: Difficulty.EASY,
          isPublic: true,
        })
        .expect(201);
      const roomCode = roomRes.body.code as string;
      expect(roomCode).toHaveLength(6);

      const openRes = await request(app.getHttpServer())
        .get('/rooms/open')
        .expect(200);
      expect(openRes.body.some((r: any) => r.code === roomCode)).toBe(true);

      await request(app.getHttpServer())
        .post(`/rooms/${roomCode}/invite`)
        .set('Authorization', `Bearer ${playerToken}`)
        .send({ email: 'friend@beatforge.test' })
        .expect(200);

      // A socket without a valid access token is refused at handshake.
      const anon = io(baseWsUrl, { transports: ['websocket'] });
      const anonError = await new Promise<Error>((res) =>
        anon.on('connect_error', (err) => res(err)),
      );
      anon.disconnect();
      expect(anonError.message).toBe('Unauthorized');

      const client1 = io(baseWsUrl, {
        transports: ['websocket'],
        auth: { token: playerToken },
      });
      const client2 = io(baseWsUrl, {
        transports: ['websocket'],
        auth: { token: secondPlayerToken },
      });

      try {
        await Promise.all([
          new Promise<void>((res) => client1.on('connect', () => res())),
          new Promise<void>((res) => client2.on('connect', () => res())),
        ]);

        const join1 = await emitWithAck(client1, 'join_room', {
          roomCode,
          userId: playerId,
          username: 'player1',
        });
        expect(join1.ok).toBe(true);

        const stateReceivedOnClient1 = new Promise<any>((resolve) => {
          client1.once('room_state', (room) => resolve(room));
        });

        const join2 = await emitWithAck(client2, 'join_room', {
          roomCode,
          userId: secondPlayerId,
          username: 'player2',
        });
        expect(join2.ok).toBe(true);

        const broadcastRoom = await stateReceivedOnClient1;
        expect(broadcastRoom.members).toHaveLength(2);

        const part1 = await emitWithAck(client1, 'select_part', {
          roomCode,
          userId: playerId,
          bandPart: BandPart.LEAD,
        });
        expect(part1.ok).toBe(true);

        const dupPart = await emitWithAck(client2, 'select_part', {
          roomCode,
          userId: secondPlayerId,
          bandPart: BandPart.LEAD,
        });
        expect(dupPart.ok).toBe(false);

        const part2 = await emitWithAck(client2, 'select_part', {
          roomCode,
          userId: secondPlayerId,
          bandPart: BandPart.DRUMS,
        });
        expect(part2.ok).toBe(true);

        await emitWithAck(client1, 'toggle_ready', { roomCode, userId: playerId });
        await emitWithAck(client2, 'toggle_ready', {
          roomCode,
          userId: secondPlayerId,
        });

        // client2 claims to be the host; identity comes from its token, so this fails.
        const spoofStart = await emitWithAck(client2, 'start_game', {
          roomCode,
          userId: playerId,
        });
        expect(spoofStart.ok).toBe(false);

        const startAck = await emitWithAck(client1, 'start_game', {
          roomCode,
          userId: playerId,
        });
        expect(startAck.ok).toBe(true);
        expect(startAck.countdownSec).toBe(3);

        const pulseReceived = new Promise<any>((resolve) => {
          client2.once('band_pulse', (data) => resolve(data));
        });

        const pulseAck = await emitWithAck(client1, 'note_pulse', {
          roomCode,
          userId: playerId,
          score: 1500,
          combo: 10,
          health: 100,
        });
        expect(pulseAck.ok).toBe(true);

        const pulseData = await pulseReceived;
        expect(pulseData.bandFever).toBeGreaterThan(0);
        expect(pulseData.bandHealth).toBe(100);

        const finishAck = await emitWithAck(client1, 'finish_song', {
          roomCode,
          userId: playerId,
          finalScore: 1500,
        });
        expect(finishAck.ok).toBe(true);
        expect(finishAck.bandTotalScore).toBe(1500);
      } finally {
        client1.disconnect();
        client2.disconnect();
      }
    });
  });
});

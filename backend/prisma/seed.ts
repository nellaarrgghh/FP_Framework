import {
  AudioSourceType,
  BandPart,
  Difficulty,
  MapStatus,
  PrismaClient,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function buildChartNotes(
  targetLevel: number,
  durationMs: number,
  difficulty: Difficulty,
  keys: number,
  seed: number,
) {
  const nps = Math.max(0.5, targetLevel / 2);
  const stepMs = 1000 / nps;
  const notes: { timeMs: number; lane: number; durationMs: number }[] = [];
  for (let i = 0, t = 2000; t < durationMs - 2000; i++, t += stepMs) {
    notes.push({
      timeMs: Math.round(t),
      lane: (i * 3 + seed + (i >> 2)) % keys,
      durationMs:
        difficulty !== Difficulty.EASY && i % 9 === 4
          ? Math.round(stepMs * 0.8)
          : 0,
    });
  }
  return notes;
}

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@beatforge.local' },
    update: {},
    create: {
      email: 'admin@beatforge.local',
      username: 'admin',
      passwordHash,
      role: Role.ADMIN,
    },
  });

  const moderator = await prisma.user.upsert({
    where: { email: 'mod@beatforge.local' },
    update: {},
    create: {
      email: 'mod@beatforge.local',
      username: 'mod_rhythm',
      passwordHash,
      role: Role.MODERATOR,
    },
  });

  const creator = await prisma.user.upsert({
    where: { email: 'creator@beatforge.local' },
    update: {},
    create: {
      email: 'creator@beatforge.local',
      username: 'chart_master',
      passwordHash,
      role: Role.VERIFIED_CREATOR,
      bio: 'Authoring 4-key and 8-key ensemble charts.',
    },
  });

  const player = await prisma.user.upsert({
    where: { email: 'player@beatforge.local' },
    update: {},
    create: {
      email: 'player@beatforge.local',
      username: 'player_one',
      passwordHash,
      role: Role.PLAYER,
    },
  });

  // Keep only the 3 curated songs in the database.
  await prisma.score.deleteMany();
  await prisma.beatmapChart.deleteMany();
  await prisma.beatmap.deleteMany();

  const songs: Array<{
    title: string;
    artist: string;
    youtubeVideoId: string;
    bpm: number;
    durationMs: number;
    levels: { easy: number; medium: number; hard: number };
    status: MapStatus;
    isBandMap: boolean;
  }> = [
    {
      title: 'Symphony No. 40',
      artist: 'Wolfgang Amadeus Mozart',
      youtubeVideoId: 'l45DAuXYSIs',
      bpm: 196,
      durationMs: 395000,
      levels: { easy: 6, medium: 10, hard: 14 },
      status: MapStatus.RANKED,
      isBandMap: false,
    },
    {
      title: 'Hades in the Dead of Winter',
      artist: 'My Dead Girlfriend',
      youtubeVideoId: 'dAUvysbEJk0',
      bpm: 152,
      durationMs: 120000,
      levels: { easy: 4, medium: 7, hard: 10 },
      status: MapStatus.RANKED,
      isBandMap: true,
    },
    {
      title: 'Fly Me to the Moon',
      artist: 'Frank Sinatra',
      youtubeVideoId: 'JYuyWrkwpok',
      bpm: 118,
      durationMs: 120000,
      levels: { easy: 2, medium: 4, hard: 6 },
      status: MapStatus.RANKED,
      isBandMap: true,
    },
  ];

  for (const [idx, song] of songs.entries()) {
    const easyLead = buildChartNotes(
      song.levels.easy,
      song.durationMs,
      Difficulty.EASY,
      4,
      idx,
    );
    const mediumLead = buildChartNotes(
      song.levels.medium,
      song.durationMs,
      Difficulty.MEDIUM,
      4,
      idx + 1,
    );
    const hardLead = buildChartNotes(
      song.levels.hard,
      song.durationMs,
      Difficulty.HARD,
      8,
      idx + 2,
    );
    const easyDrums = buildChartNotes(
      song.levels.easy,
      song.durationMs,
      Difficulty.EASY,
      4,
      idx + 3,
    );
    const mediumGuitar = buildChartNotes(
      song.levels.medium,
      song.durationMs,
      Difficulty.MEDIUM,
      4,
      idx + 4,
    );

    await prisma.beatmap.create({
      data: {
        title: song.title,
        artist: song.artist,
        bpm: song.bpm,
        durationMs: song.durationMs,
        sourceType: AudioSourceType.YOUTUBE,
        youtubeVideoId: song.youtubeVideoId,
        status: song.status,
        isBandMap: song.isBandMap,
        creatorId: creator.id,
        charts: {
          create: [
            {
              difficulty: Difficulty.EASY,
              bandPart: BandPart.LEAD,
              keyCount: 4,
              noteCount: easyLead.length,
              notesJson: JSON.stringify(easyLead),
            },
            {
              difficulty: Difficulty.MEDIUM,
              bandPart: BandPart.LEAD,
              keyCount: 4,
              noteCount: mediumLead.length,
              notesJson: JSON.stringify(mediumLead),
            },
            {
              difficulty: Difficulty.HARD,
              bandPart: BandPart.LEAD,
              keyCount: 8,
              noteCount: hardLead.length,
              notesJson: JSON.stringify(hardLead),
            },
            ...(song.isBandMap
              ? [
                  {
                    difficulty: Difficulty.EASY,
                    bandPart: BandPart.DRUMS,
                    keyCount: 4,
                    noteCount: easyDrums.length,
                    notesJson: JSON.stringify(easyDrums),
                  },
                  {
                    difficulty: Difficulty.MEDIUM,
                    bandPart: BandPart.GUITAR,
                    keyCount: 4,
                    noteCount: mediumGuitar.length,
                    notesJson: JSON.stringify(mediumGuitar),
                  },
                ]
              : []),
          ],
        },
      },
    });
  }

  console.log('Seed completed with 3 songs:', {
    songs: songs.map(
      (s) =>
        `${s.title} - ${s.artist} (Lv ${s.levels.easy}/${s.levels.medium}/${s.levels.hard})`,
    ),
    users: [admin.email, moderator.email, creator.email, player.email],
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

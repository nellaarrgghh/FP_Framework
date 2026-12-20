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
      bio: 'Authoring 4-key and 6-key ensemble charts.',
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

  const existingMap = await prisma.beatmap.findFirst({
    where: { title: 'Neon Ensemble Overdrive' },
  });

  if (!existingMap) {
    const sampleNotes4k = Array.from({ length: 16 }, (_, i) => ({
      timeMs: 1000 + i * 500,
      lane: i % 4,
      durationMs: i % 4 === 3 ? 250 : 0,
    }));

    const sampleNotes6k = Array.from({ length: 20 }, (_, i) => ({
      timeMs: 800 + i * 400,
      lane: i % 6,
      durationMs: i % 5 === 0 ? 300 : 0,
    }));

    await prisma.beatmap.create({
      data: {
        title: 'Neon Ensemble Overdrive',
        artist: 'The Synth Collective',
        bpm: 140,
        durationMs: 60000,
        sourceType: AudioSourceType.YOUTUBE,
        youtubeVideoId: 'dQw4w9WgXcQ',
        status: MapStatus.RANKED,
        isBandMap: true,
        creatorId: creator.id,
        charts: {
          create: [
            {
              difficulty: Difficulty.EASY,
              bandPart: BandPart.LEAD,
              keyCount: 4,
              noteCount: sampleNotes4k.length,
              notesJson: JSON.stringify(sampleNotes4k),
            },
            {
              difficulty: Difficulty.EASY,
              bandPart: BandPart.DRUMS,
              keyCount: 4,
              noteCount: sampleNotes4k.length,
              notesJson: JSON.stringify(sampleNotes4k),
            },
            {
              difficulty: Difficulty.HARD,
              bandPart: BandPart.GUITAR,
              keyCount: 6,
              noteCount: sampleNotes6k.length,
              notesJson: JSON.stringify(sampleNotes6k),
            },
          ],
        },
      },
    });
  }

  // Songbook from the Figma "Guest songbook" screen. Medium level shown in the
  // UI is derived from note density (notes/sec * 2), so noteCount drives it.
  const songbook: [string, string, number, number, MapStatus][] = [
    ['Last Train Home', 'Tomo + Rei', 128, 5, MapStatus.RANKED],
    ['Metamorphosis', 'VIOLET', 196, 9, MapStatus.RANKED],
    ['Sweet Escape', 'DAYDREAM', 154, 6, MapStatus.UNRANKED],
    ['Turbo Paws!', 'Kiko', 156, 8, MapStatus.RANKED],
    ['Solar Bloom', 'Mika Aoi', 174, 7, MapStatus.RANKED],
    ['Sea Glass', 'Nami', 112, 4, MapStatus.UNRANKED],
    ['REDLINE', 'Overdrive', 182, 10, MapStatus.RANKED],
    ['Low Gravity', 'NOVA', 96, 3, MapStatus.UNRANKED],
    ['Phase Shift', 're:coil', 162, 8, MapStatus.RANKED],
    ['Last Train Home (Reprise)', 'Tomo + Rei', 144, 7, MapStatus.UNRANKED],
    ['Solar Bloom (Night Mix)', 'Mika Aoi', 162, 8, MapStatus.UNRANKED],
    ['After Hours', 'Nami', 138, 6, MapStatus.RANKED],
  ];
  const durationMs = 60000;
  // Notes sit at an even spacing that hits the target density; lanes follow a fixed walk.
  const chartNotes = (nps: number, keys: number, seed: number) => {
    const gap = 1000 / nps;
    const notes: { timeMs: number; lane: number; durationMs: number }[] = [];
    for (let i = 0, t = 1500; t < durationMs - 1500; i++, t += gap) {
      notes.push({
        timeMs: Math.round(t),
        lane: (i * 3 + seed + (i >> 2)) % keys,
        durationMs: i % 9 === 4 ? Math.round(gap * 0.8) : 0,
      });
    }
    return notes;
  };
  for (const [i, [title, artist, bpm, level, status]] of songbook.entries()) {
    if (await prisma.beatmap.findFirst({ where: { title } })) continue;
    const charts: [Difficulty, number, ReturnType<typeof chartNotes>][] = [
      [Difficulty.EASY, 4, chartNotes(Math.max(1, level - 2) / 2, 4, i)],
      [Difficulty.MEDIUM, 4, chartNotes(level / 2, 4, i + 1)],
      [Difficulty.HARD, 6, chartNotes((level + 2) / 2, 6, i + 2)],
    ];
    await prisma.beatmap.create({
      data: {
        title,
        artist,
        bpm,
        durationMs,
        sourceType: AudioSourceType.YOUTUBE,
        youtubeVideoId: 'dQw4w9WgXcQ',
        status,
        isBandMap: i % 3 === 0,
        creatorId: creator.id,
        charts: {
          create: charts.map(([difficulty, keyCount, notes]) => ({
            difficulty,
            bandPart: BandPart.LEAD,
            keyCount,
            noteCount: notes.length,
            notesJson: JSON.stringify(notes),
          })),
        },
      },
    });
  }

  console.log('Seed completed:', {
    admin: admin.email,
    moderator: moderator.email,
    creator: creator.email,
    player: player.email,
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

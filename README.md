# BeatForge (Rhythm Ensemble)

BeatForge is an online community-driven rhythm and co-op band game platform built as an individual Custom Final Project for *Framework Programming (X02)* at the Department of Informatics, Institut Teknologi Sepuluh Nopember (ITS).

Repository: <https://github.com/nellaarrgghh/FP_Framework.git>

## Project Vision & Innovation Comparison

| Capability | Typical Web Rhythm Games | BeatForge (Rhythm Ensemble) |
| --- | --- | --- |
| Multiplayer Mode | Parallel solo scoreboards | Multi-part Band Mode over Socket.io (`/band`) with private invite-code rooms, random matchmaking queues, exclusive instrument parts (`LEAD`, `GUITAR`, `BASS`, `DRUMS`), and shared Band Health / Fever sync |
| Audio & Chart Engine | Single audio source, fixed lanes | Hybrid Audio + YouTube engine (`.mp3`/`.ogg`/`.wav` upload or `youtubeVideoId`) supporting 4-key home row (`DFJK`) for Easy/Medium and 6-key two-row (`EFD` + `JIK`) for Hard |
| Scoring & Progression | Client-trusted totals | Deterministic server replay enforcing `0` health loss on `EARLY`/`LATE`, `-10` health Game Over on `MISS`, and a 10% song-progress combo ramp bonus XP multiplier |
| Community Ecosystem | External Discord / spreadsheets | Built-in discussion forum (categories, pinning, locking, moderation), social follow graph, Google + Email auth, and Verified Creator application workflow |

## Preview

![BeatForge Songbook](asset/Library.png)

## Repository Structure

```text
FP_Framework/
├── README.md              # Project docs, innovation table, setup guide & Prisma ERD
├── asset/                 # Pixel-art sprites, covers, Figma files, and screen previews
├── backend/               # NestJS REST + Socket.io API (Prisma + SQLite)
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── src/
│   │   ├── auth/          # Email + Google OAuth, JWT Access/Refresh, 4-Role RBAC
│   │   ├── users/         # Profile, keybinds, avatar upload, follows, creator requests
│   │   ├── beatmaps/      # Song & Chart CRUD, audio/cover/JSON uploads, search/filter
│   │   ├── gameplay/      # Deterministic scoring engine, health/XP/level, leaderboards
│   │   ├── multiplayer/   # Socket.io /band Gateway + REST /rooms discovery & email invites
│   │   ├── forum/         # Threads, paginated comments, Moderator pin/lock controls
│   │   ├── mail/          # Nodemailer (Ethereal/SMTP) welcome, creator & invite emails
│   │   └── prisma/        # Global PrismaService
│   └── test/
│       ├── jest-e2e.json
│       └── app.e2e-spec.ts
└── frontend/              # React + Vite + TypeScript pixel-art songbook UI
    ├── public/art/        # Runtime pixel sprites and song covers
    └── src/
        ├── api/           # Typed REST client (client.ts) & Band Mode socket (socket.ts)
        ├── types/         # Shared TypeScript DTO interfaces
        ├── Library.tsx    # Songbook discovery, search, filter, and difficulty picker
        ├── GameView.tsx   # 4K/8K falling-note engine (YouTube + uploaded audio)
        ├── BandView.tsx   # Real-time Socket.io Band Mode lobby & part sync
        ├── StudioView.tsx # Beatmap creator, BPM generator, and YouTube Tap-to-Chart
        ├── ForumView.tsx  # Community threads, replies, and moderation
        ├── ModerationView.tsx # Admin creator-request review & beatmap moderation
        ├── SettingsView.tsx   # Custom keybinds, creator request, and player follow
        ├── ProfileView.tsx    # Profile stats, bio, and avatar upload
        └── AuthView.tsx       # Email login, register, and guest mode
```

## Database Schema (Prisma ERD)

```mermaid
erDiagram
    User ||--o{ Beatmap : "creates"
    User ||--o{ Score : "records"
    User ||--o{ ForumThread : "authors"
    User ||--o{ ForumComment : "writes"
    User ||--o{ CreatorRequest : "submits"
    User ||--o{ Follow : "follows"
    User ||--o{ Follow : "followed by"
    Beatmap ||--o{ BeatmapChart : "contains"
    Beatmap ||--o{ Score : "tracks"
    BeatmapChart ||--o{ Score : "scored on"
    ForumThread ||--o{ ForumComment : "has"

    User {
        string id PK
        string email UK
        string username UK
        string passwordHash
        string googleId UK
        string refreshTokenHash
        Role role
        string bio
        string avatarPath
        int xp
        int level
        string keybindsJson
        datetime createdAt
    }

    Follow {
        string followerId PK,FK
        string followingId PK,FK
        datetime createdAt
    }

    CreatorRequest {
        string id PK
        string portfolioUrl
        string reason
        CreatorRequestStatus status
        string adminNote
        string userId FK
        datetime createdAt
    }

    Beatmap {
        string id PK
        string title
        string artist
        int bpm
        int durationMs
        AudioSourceType sourceType
        string audioFilePath
        string youtubeVideoId
        string coverFilePath
        MapStatus status
        boolean isBandMap
        string creatorId FK
        datetime createdAt
    }

    BeatmapChart {
        string id PK
        Difficulty difficulty
        BandPart bandPart
        int keyCount
        int noteCount
        string notesJson
        string chartFileUrl
        string beatmapId FK
    }

    Score {
        string id PK
        int totalScore
        int maxCombo
        int xpEarned
        int perfectCount
        int goodCount
        int earlyCount
        int lateCount
        int missCount
        int finalHealth
        boolean isGameOver
        string mode
        string bandRoomCode
        string userId FK
        string beatmapId FK
        string chartId FK
        datetime createdAt
    }

    ForumThread {
        string id PK
        string title
        string content
        string category
        boolean isPinned
        boolean isLocked
        string authorId FK
        datetime createdAt
    }

    ForumComment {
        string id PK
        string content
        string authorId FK
        string threadId FK
        datetime createdAt
    }
```

## Game Rules & Deterministic Scoring Engine

Charts validate key counts by difficulty: `EASY` and `MEDIUM` require `4` keys (default home row `D F J K`), while `HARD` requires `5` or `6` keys (default two-row `E F D J I K`).

Each note starts from a base of `100` points with player health starting and capping at `100`:

- `PERFECT`: `1.5x` score, `+1` health (capped at `100`), increments combo.
- `GOOD`: `1.0x` score, `0` health change, increments combo.
- `EARLY` / `LATE`: `0.6x` score, `0` health change (does not drain health), keeps combo alive without incrementing.
- `MISS`: `0.0x` score, `-10` health, resets combo to `0`.

If health reaches `0`, the run terminates immediately as `isGameOver: true` (`FAILED`), awards `10%` participation XP, and is excluded from leaderboards.

Once a note timestamp passes `10%` of the song duration, hits on an active combo add `floor(10 * multiplier * (1 + floor(combo / 10) * 0.25))` bonus XP. Account level updates from total XP via `floor(sqrt(xp / 100)) + 1`.

## Setup & Running Locally

### Prerequisites
- Node.js 20+
- `pnpm`

### 1. Backend

```bash
cd backend
cp .env.example .env
pnpm install
pnpm prisma:generate
pnpm prisma:push
pnpm prisma:seed   # Seeds Admin, Moderator, Verified Creator, Player, and a Band Beatmap
pnpm start:dev
```

API runs on `http://localhost:3000` (health check: `GET /health`; Band Mode Socket.io namespace: `/band`).

### 2. E2E Tests & Coverage

```bash
cd backend
pnpm test:e2e
pnpm test:cov
```

### 3. Frontend Placeholder

```bash
cd frontend
pnpm install
pnpm dev
```

Runs on `http://localhost:5173`. See [frontend/README.md](frontend/README.md) for the full REST & Socket.io contract.

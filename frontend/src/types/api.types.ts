export type Role = 'PLAYER' | 'VERIFIED_CREATOR' | 'MODERATOR' | 'ADMIN';
export type AudioSourceType = 'UPLOAD' | 'YOUTUBE';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type BandPart = 'LEAD' | 'GUITAR' | 'BASS' | 'DRUMS';
export type MapStatus = 'UNRANKED' | 'RANKED' | 'FLAGGED';
export type CreatorRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type JudgmentType = 'PERFECT' | 'GOOD' | 'EARLY' | 'LATE' | 'MISS';
export type ForumCategory =
  'GENERAL' | 'BEATMAP_SHOWCASE' | 'BAND_RECRUITMENT' | 'HELP';

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
}

export interface Keybinds {
  '4': string[];
  '6': string[];
  '8'?: string[];
}

export interface UserSummary {
  id: string;
  email: string;
  username: string;
  role: Role;
  bio: string | null;
  avatarPath: string | null;
  xp: number;
  level: number;
  keybinds: Keybinds;
  createdAt: string;
}

export interface PublicProfile {
  id: string;
  username: string;
  role: Role;
  bio: string | null;
  avatarPath: string | null;
  xp: number;
  level: number;
  keybinds: Keybinds;
  followerCount: number;
  followingCount: number;
  beatmapCount: number;
  scoreCount: number;
  beatmaps: Array<{
    id: string;
    title: string;
    artist: string;
    bpm: number;
    sourceType: AudioSourceType;
    status: MapStatus;
    isBandMap: boolean;
    coverFilePath: string | null;
    createdAt: string;
  }>;
  scores: Array<{
    id: string;
    totalScore: number;
    maxCombo: number;
    xpEarned: number;
    finalHealth: number;
    isGameOver: boolean;
    mode: string;
    createdAt: string;
    beatmap?: { id: string; title: string; artist: string };
    chart?: { id: string; difficulty: Difficulty; bandPart: BandPart };
  }>;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: UserSummary;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
  role?: Role;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface GoogleAuthRequest {
  idToken: string;
}

export interface UpdateProfileRequest {
  bio?: string;
  keybinds?: Partial<Keybinds>;
}

export interface CreateCreatorRequest {
  portfolioUrl?: string;
  reason: string;
}

export interface ReviewCreatorRequest {
  status: CreatorRequestStatus;
  adminNote?: string;
}

export interface CreatorRequestItem {
  id: string;
  portfolioUrl: string | null;
  reason: string;
  status: CreatorRequestStatus;
  adminNote: string | null;
  userId: string;
  createdAt: string;
  user?: {
    id: string;
    username: string;
    email: string;
    role: Role;
  };
}

export interface ChartNote {
  timeMs: number;
  lane: number;
  durationMs: number;
}

export interface BeatmapChart {
  id: string;
  difficulty: Difficulty;
  bandPart: BandPart;
  keyCount: number;
  noteCount: number;
  notes?: ChartNote[];
  chartFileUrl: string | null;
  beatmapId: string;
}

export interface Beatmap {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  durationMs: number;
  sourceType: AudioSourceType;
  audioFilePath: string | null;
  youtubeVideoId: string | null;
  coverFilePath: string | null;
  status: MapStatus;
  isBandMap: boolean;
  creatorId: string;
  creator?: { id: string; username: string; role: Role };
  charts?: BeatmapChart[];
  createdAt: string;
}

export interface CreateBeatmapRequest {
  title: string;
  artist: string;
  bpm: number;
  durationMs: number;
  sourceType: AudioSourceType;
  youtubeVideoId?: string;
  isBandMap?: boolean;
}

export interface CreateChartRequest {
  difficulty: Difficulty;
  bandPart?: BandPart;
  keyCount?: number;
  notes?: ChartNote[];
}

export interface QueryBeatmapsParams {
  search?: string;
  difficulty?: Difficulty;
  sourceType?: AudioSourceType;
  status?: MapStatus;
  isBandMap?: 'true' | 'false';
  sortBy?: 'newest' | 'bpm';
  page?: number;
  limit?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface JudgmentEvent {
  noteIndex: number;
  judgment: JudgmentType;
}

export interface SubmitScoreRequest {
  chartId: string;
  mode?: 'SOLO' | 'BAND';
  bandRoomCode?: string;
  judgments: JudgmentEvent[];
}

export interface ScoreResult {
  id: string;
  totalScore: number;
  maxCombo: number;
  xpEarned: number;
  baseXp: number;
  bonusXp: number;
  newTotalXp: number;
  newLevel: number;
  perfectCount: number;
  goodCount: number;
  earlyCount: number;
  lateCount: number;
  missCount: number;
  finalHealth: number;
  isGameOver: boolean;
  status: 'CLEARED' | 'FAILED';
  mode: string;
  bandRoomCode: string | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  totalScore: number;
  maxCombo: number;
  finalHealth: number;
  mode: string;
  createdAt: string;
  user: {
    id: string;
    username: string;
    level: number;
    avatarPath: string | null;
  };
  chart: {
    id: string;
    difficulty: Difficulty;
    bandPart: BandPart;
    keyCount: number;
  };
}

export interface BandMember {
  socketId: string | null;
  userId: string;
  username: string;
  bandPart: BandPart | null;
  isReady: boolean;
  score: number;
  combo: number;
  health: number;
  finished: boolean;
}

export interface BandRoom {
  code: string;
  beatmapId: string;
  songTitle: string;
  difficulty: Difficulty;
  isPublic: boolean;
  hostUserId: string;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  bandFever: number;
  bandHealth: number;
  members: BandMember[];
  createdAt: string;
}

export interface ForumThread {
  id: string;
  title: string;
  content: string;
  category: ForumCategory;
  isPinned: boolean;
  isLocked: boolean;
  authorId: string;
  author?: { id: string; username: string; role: Role };
  createdAt: string;
}

export interface ForumComment {
  id: string;
  content: string;
  authorId: string;
  author?: { id: string; username: string; role: Role };
  threadId: string;
  createdAt: string;
}

import type {
  AuthResponse,
  BandPart,
  BandRoom,
  Beatmap,
  BeatmapChart,
  CreateBeatmapRequest,
  CreateChartRequest,
  CreateCreatorRequest,
  CreatorRequestItem,
  Difficulty,
  ForumCategory,
  ForumComment,
  ForumThread,
  GoogleAuthRequest,
  HealthResponse,
  LeaderboardEntry,
  LoginRequest,
  MapStatus,
  PaginatedResponse,
  PublicProfile,
  QueryBeatmapsParams,
  RegisterRequest,
  ReviewCreatorRequest,
  ScoreResult,
  SubmitScoreRequest,
  UpdateProfileRequest,
  UserSummary,
} from '../types/api.types';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000';

const ACCESS_TOKEN_KEY = 'beatforge_access_token';
const REFRESH_TOKEN_KEY = 'beatforge_refresh_token';

export const tokenStorage = {
  getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setTokens: (accessToken: string, refreshToken: string) => {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const token = tokenStorage.getAccessToken();
  const headers = new Headers(options.headers);

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (
    response.status === 401 &&
    retry &&
    (!endpoint.startsWith('/auth/') || endpoint === '/auth/logout') &&
    tokenStorage.getRefreshToken()
  ) {
    await refreshSession();
    return request<T>(endpoint, options, false);
  }

  const isJson = response.headers
    .get('content-type')
    ?.includes('application/json');
  const data = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const message =
      typeof data === 'object' && data && 'message' in data
        ? String(
            Array.isArray((data as { message: unknown }).message)
              ? (data as { message: string[] }).message.join(', ')
              : (data as { message: string }).message,
          )
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message, data);
  }

  return data as T;
}

let refreshing: Promise<AuthResponse> | null = null;
function refreshSession(): Promise<AuthResponse> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) throw new ApiError(401, 'Please sign in again.');
      try {
        const res = await request<AuthResponse>(
          '/auth/refresh',
          {
            method: 'POST',
            body: JSON.stringify({ refreshToken }),
          },
          false,
        );
        if (tokenStorage.getRefreshToken() !== refreshToken) {
          throw new ApiError(401, 'Session changed.');
        }
        tokenStorage.setTokens(res.accessToken, res.refreshToken);
        return res;
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 401 &&
          tokenStorage.getRefreshToken() === refreshToken
        ) {
          tokenStorage.clear();
          window.dispatchEvent(new Event('beatforge:session-expired'));
        }
        throw error;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export const healthApi = {
  check: () => request<HealthResponse>('/health'),
};

export const authApi = {
  restore: async (): Promise<UserSummary | null> => {
    if (!tokenStorage.getRefreshToken()) return null;
    try {
      return (await refreshSession()).user;
    } catch {
      return null;
    }
  },
  register: async (payload: RegisterRequest) => {
    const res = await request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    tokenStorage.setTokens(res.accessToken, res.refreshToken);
    return res;
  },
  login: async (payload: LoginRequest) => {
    const res = await request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    tokenStorage.setTokens(res.accessToken, res.refreshToken);
    return res;
  },
  googleLogin: async (payload: GoogleAuthRequest) => {
    const res = await request<AuthResponse>('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    tokenStorage.setTokens(res.accessToken, res.refreshToken);
    return res;
  },
  refresh: async (refreshToken?: string) => {
    const token = refreshToken ?? tokenStorage.getRefreshToken() ?? '';
    const res = await request<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: token }),
    });
    tokenStorage.setTokens(res.accessToken, res.refreshToken);
    return res;
  },
  logout: async () => {
    try {
      if (!tokenStorage.getAccessToken()) return { message: 'Signed out' };
      return await request<{ message: string }>('/auth/logout', {
        method: 'POST',
      });
    } finally {
      tokenStorage.clear();
    }
  },
};

export const usersApi = {
  getPublicProfile: (username: string) =>
    request<PublicProfile>(`/users/${encodeURIComponent(username)}`),
  updateMe: (payload: UpdateProfileRequest) =>
    request<UserSummary>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<Omit<UserSummary, 'keybinds'>>('/users/me/avatar', {
      method: 'PATCH',
      body: formData,
    });
  },
  follow: (userId: string) =>
    request<{ message: string }>(`/users/${userId}/follow`, {
      method: 'POST',
    }),
  unfollow: (userId: string) =>
    request<{ message: string }>(`/users/${userId}/follow`, {
      method: 'DELETE',
    }),
  submitCreatorRequest: (payload: CreateCreatorRequest) =>
    request('/users/creator-request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listCreatorRequests: () =>
    request<CreatorRequestItem[]>('/admin/creator-requests'),
  reviewCreatorRequest: (requestId: string, payload: ReviewCreatorRequest) =>
    request(`/admin/creator-requests/${requestId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const beatmapsApi = {
  list: (params: QueryBeatmapsParams = {}) => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') searchParams.set(k, String(v));
    });
    const qs = searchParams.toString();
    return request<PaginatedResponse<Beatmap>>(
      `/beatmaps${qs ? `?${qs}` : ''}`,
    );
  },
  getById: (id: string) => request<Beatmap>(`/beatmaps/${id}`),
  create: (payload: CreateBeatmapRequest) =>
    request<Beatmap>('/beatmaps', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: Partial<CreateBeatmapRequest>) =>
    request<Beatmap>(`/beatmaps/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  uploadMedia: (id: string, files: { audio?: File; cover?: File }) => {
    const formData = new FormData();
    if (files.audio) formData.append('audio', files.audio);
    if (files.cover) formData.append('cover', files.cover);
    return request<Beatmap>(`/beatmaps/${id}/audio`, {
      method: 'POST',
      body: formData,
    });
  },
  addChart: (id: string, payload: CreateChartRequest) =>
    request<BeatmapChart>(`/beatmaps/${id}/charts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateStatus: (id: string, status: MapStatus) =>
    request<Beatmap>(`/beatmaps/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  remove: (id: string) =>
    request<{ message: string; id: string }>(`/beatmaps/${id}`, {
      method: 'DELETE',
    }),
};

export const gameplayApi = {
  submitScore: (payload: SubmitScoreRequest) =>
    request<ScoreResult>('/scores', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getLeaderboard: (
    beatmapId: string,
    params?: { difficulty?: Difficulty; bandPart?: BandPart },
  ) => {
    const searchParams = new URLSearchParams();
    if (params?.difficulty) searchParams.set('difficulty', params.difficulty);
    if (params?.bandPart) searchParams.set('bandPart', params.bandPart);
    const qs = searchParams.toString();
    return request<LeaderboardEntry[]>(
      `/beatmaps/${beatmapId}/leaderboard${qs ? `?${qs}` : ''}`,
    );
  },
};

export const roomsApi = {
  create: (payload: {
    beatmapId: string;
    difficulty: Difficulty;
    isPublic?: boolean;
  }) =>
    request<BandRoom>('/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  invite: (roomCode: string, email: string) =>
    request<{ message: string; roomCode: string }>(
      `/rooms/${roomCode}/invite`,
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
    ),
  listOpen: () => request<BandRoom[]>('/rooms/open'),
};

export const forumApi = {
  listThreads: (params?: {
    search?: string;
    category?: ForumCategory;
    page?: number;
    limit?: number;
  }) => {
    const searchParams = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '') searchParams.set(k, String(v));
      });
    }
    const qs = searchParams.toString();
    return request<PaginatedResponse<ForumThread>>(
      `/forum/threads${qs ? `?${qs}` : ''}`,
    );
  },
  getThread: (id: string, page = 1, limit = 10) =>
    request<ForumThread & { comments: PaginatedResponse<ForumComment> }>(
      `/forum/threads/${id}?page=${page}&limit=${limit}`,
    ),
  createThread: (payload: {
    title: string;
    content: string;
    category: ForumCategory;
  }) =>
    request<ForumThread>('/forum/threads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  addComment: (threadId: string, content: string) =>
    request<ForumComment>(`/forum/threads/${threadId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
  moderateThread: (
    threadId: string,
    payload: { isPinned?: boolean; isLocked?: boolean },
  ) =>
    request<ForumThread>(`/forum/threads/${threadId}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteThread: (threadId: string) =>
    request<{ message: string; id: string }>(`/forum/threads/${threadId}`, {
      method: 'DELETE',
    }),
};

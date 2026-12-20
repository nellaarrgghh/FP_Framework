import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL, tokenStorage } from './client';
import type {
  BandMember,
  BandPart,
  BandRoom,
  Difficulty,
  JudgmentEvent,
} from '../types/api.types';

export interface SocketAck<T = Record<string, unknown>> {
  ok: boolean;
  error?: string;
  room?: BandRoom;
  data?: T;
}

export interface BandPulsePayload {
  roomCode: string;
  bandFever: number;
  bandHealth: number;
  members: BandMember[];
}

export interface GameCountdownPayload {
  room: BandRoom;
  countdownSec: number;
  startsAt: number;
}

export interface BandFinishedPayload {
  roomCode: string;
  bandTotalScore: number;
  allFinished: boolean;
  members: BandMember[];
}

export function createBandSocket(): Socket {
  return io(`${API_BASE_URL}/band`, {
    transports: ['websocket'],
    autoConnect: false,
    // The server takes identity from this token; userId/username in payloads are ignored.
    // A callback so every reconnect sends the latest (refreshed) access token.
    auth: (cb) => cb({ token: tokenStorage.getAccessToken() }),
  });
}

function emitAck<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err: Error | null, response: T) =>
      resolve(err ? ({ ok: false, error: 'The band server did not answer. Try again.' } as T) : response),
    );
  });
}

export const bandSocketActions = {
  createRoom: (
    socket: Socket,
    payload: {
      beatmapId: string;
      difficulty: Difficulty;
      userId: string;
      username: string;
      isPublic?: boolean;
    },
  ) => emitAck<SocketAck>(socket, 'create_room', payload),

  joinRoom: (
    socket: Socket,
    payload: { roomCode: string; userId: string; username: string },
  ) => emitAck<SocketAck>(socket, 'join_room', payload),

  joinRandomQueue: (
    socket: Socket,
    payload: {
      beatmapId: string;
      difficulty: Difficulty;
      userId: string;
      username: string;
    },
  ) => emitAck<SocketAck>(socket, 'join_random_queue', payload),

  selectPart: (
    socket: Socket,
    payload: { roomCode: string; userId: string; bandPart: BandPart },
  ) => emitAck<SocketAck>(socket, 'select_part', payload),

  toggleReady: (
    socket: Socket,
    payload: { roomCode: string; userId: string },
  ) => emitAck<SocketAck>(socket, 'toggle_ready', payload),

  startGame: (socket: Socket, payload: { roomCode: string; userId: string }) =>
    emitAck<SocketAck & Partial<GameCountdownPayload>>(
      socket,
      'start_game',
      payload,
    ),

  notePulse: (
    socket: Socket,
    payload: {
      roomCode: string;
      userId: string;
      score: number;
      combo: number;
      health: number;
    },
  ) => emitAck<SocketAck>(socket, 'note_pulse', payload),

  finishSong: (
    socket: Socket,
    payload: {
      roomCode: string;
      userId: string;
      chartId?: string;
      judgments?: JudgmentEvent[];
      finalScore?: number;
    },
  ) => emitAck<SocketAck & Partial<BandFinishedPayload>>(socket, 'finish_song', payload),
};

import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { BandPart, Difficulty } from '@prisma/client';
import { Namespace, Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';
import {
  jwtAccessSecret,
  JwtPayload,
} from '../auth/strategies/jwt.strategy';
import { MultiplayerService } from './multiplayer.service';
import { JudgmentEvent } from '../gameplay/scoring.engine';

@WebSocketGateway({
  namespace: '/band',
  cors: { origin: '*' },
})
export class BandGateway implements OnGatewayInit, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly multiplayerService: MultiplayerService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  // Identity comes only from the access token sent at handshake
  // (socket.handshake.auth.token). Any userId/username in event payloads is
  // ignored so a client cannot act as another player.
  afterInit(namespace: Namespace) {
    namespace.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth?.token as string | undefined;
        if (!token) throw new Error('missing token');
        const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
          secret: jwtAccessSecret(),
        });
        const user = await this.prisma.user.findUnique({
          where: { id: payload.sub },
          select: { id: true, username: true },
        });
        if (!user) throw new Error('unknown user');
        socket.data.user = user;
        next();
      } catch {
        next(new Error('Unauthorized'));
      }
    });
  }

  private me(client: Socket): { id: string; username: string } {
    return client.data.user;
  }

  handleDisconnect(client: Socket) {
    const room = this.multiplayerService.handleDisconnect(client.id);
    if (room) {
      this.server.to(room.code).emit('room_state', room);
    }
  }

  @SubscribeMessage('create_room')
  async handleCreateRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      beatmapId: string;
      difficulty: Difficulty;
      userId: string;
      username: string;
      isPublic?: boolean;
    },
  ) {
    try {
      const room = await this.multiplayerService.createRoom(
        payload.beatmapId,
        payload.difficulty,
        this.me(client),
        payload.isPublic ?? false,
        client.id,
      );
      await client.join(room.code);
      this.server.to(room.code).emit('room_state', room);
      return { ok: true, room };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  @SubscribeMessage('join_room')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { roomCode: string; userId: string; username: string },
  ) {
    try {
      const room = this.multiplayerService.joinRoom(payload.roomCode, {
        userId: this.me(client).id,
        username: this.me(client).username,
        socketId: client.id,
      });
      await client.join(room.code);
      this.server.to(room.code).emit('room_state', room);
      return { ok: true, room };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  @SubscribeMessage('join_random_queue')
  async handleJoinRandomQueue(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      beatmapId: string;
      difficulty: Difficulty;
      userId: string;
      username: string;
    },
  ) {
    try {
      const room = await this.multiplayerService.joinRandomQueue(
        payload.beatmapId,
        payload.difficulty,
        {
          userId: this.me(client).id,
          username: this.me(client).username,
          socketId: client.id,
        },
      );
      await client.join(room.code);
      this.server.to(room.code).emit('room_state', room);
      return { ok: true, room };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  @SubscribeMessage('select_part')
  handleSelectPart(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { roomCode: string; userId: string; bandPart: BandPart },
  ) {
    try {
      const room = this.multiplayerService.selectPart(
        payload.roomCode,
        this.me(client).id,
        payload.bandPart,
      );
      this.server.to(room.code).emit('room_state', room);
      return { ok: true, room };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  @SubscribeMessage('toggle_ready')
  handleToggleReady(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { roomCode: string; userId: string },
  ) {
    try {
      const room = this.multiplayerService.toggleReady(
        payload.roomCode,
        this.me(client).id,
      );
      this.server.to(room.code).emit('room_state', room);
      return { ok: true, room };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  @SubscribeMessage('start_game')
  handleStartGame(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { roomCode: string; userId: string },
  ) {
    try {
      const result = this.multiplayerService.startGame(
        payload.roomCode,
        this.me(client).id,
      );
      this.server.to(result.room.code).emit('game_countdown', result);
      return { ok: true, ...result };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  @SubscribeMessage('note_pulse')
  handleNotePulse(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      roomCode: string;
      userId: string;
      score: number;
      combo: number;
      health: number;
    },
  ) {
    try {
      const room = this.multiplayerService.recordNotePulse(
        payload.roomCode,
        this.me(client).id,
        {
          score: payload.score,
          combo: payload.combo,
          health: payload.health,
        },
      );
      this.server.to(room.code).emit('band_pulse', {
        roomCode: room.code,
        bandFever: room.bandFever,
        bandHealth: room.bandHealth,
        members: room.members,
      });
      return { ok: true, bandFever: room.bandFever, bandHealth: room.bandHealth };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  @SubscribeMessage('finish_song')
  async handleFinishSong(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      roomCode: string;
      userId: string;
      chartId?: string;
      judgments?: JudgmentEvent[];
      finalScore?: number;
    },
  ) {
    try {
      const summary = await this.multiplayerService.finishSong(
        payload.roomCode,
        this.me(client).id,
        payload,
      );
      this.server.to(summary.roomCode).emit('band_finished', summary);
      return { ok: true, ...summary };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }
}

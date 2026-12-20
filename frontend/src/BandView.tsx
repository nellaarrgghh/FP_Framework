import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Socket } from "socket.io-client";
import { authApi, beatmapsApi, roomsApi } from "./api/client";
import {
  bandSocketActions,
  type GameCountdownPayload,
  type SocketAck,
} from "./api/socket";
import type {
  BandPart,
  BandRoom,
  Beatmap,
  BeatmapChart,
  Difficulty,
  UserSummary,
} from "./types/api.types";
import { Hero, Notebook, PageHead } from "./Notebook";

type Props = {
  user: UserSummary | null;
  socket: Socket;
  onHome: () => void;
  onSignIn: () => void;
  onStart: (
    map: Beatmap,
    chart: BeatmapChart,
    room: BandRoom,
    startsAt: number,
  ) => void;
};
const parts: BandPart[] = ["LEAD", "GUITAR", "BASS", "DRUMS"];
const partArt: Record<BandPart, string> = {
  LEAD: "cat-3",
  GUITAR: "cat-4",
  BASS: "cat-7",
  DRUMS: "cat-1",
};
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

export default function BandView({
  user,
  socket,
  onHome,
  onSignIn,
  onStart,
}: Props) {
  const [room, setRoom] = useState<BandRoom | null>(null);
  const [rooms, setRooms] = useState<BandRoom[]>([]);
  const [maps, setMaps] = useState<Beatmap[]>([]);
  const [hostMap, setHostMap] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("MEDIUM");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const startRef = useRef(onStart);
  startRef.current = onStart;

  useEffect(() => {
    let refreshed = false;
    // Access tokens are short-lived: refresh once, then report the failure.
    const onRefused = async () => {
      if (refreshed) {
        setMsg({ text: "Could not reach the band server. Sign in again and retry." });
        return;
      }
      refreshed = true;
      if (await authApi.restore()) socket.connect();
      else setMsg({ text: "Your session expired. Sign in again to join a band." });
    };
    socket.on("connect_error", onRefused);
    if (user) socket.connect(); // Signed-out visitors only browse open rooms over REST.
    const onState = (r: BandRoom) => setRoom(r);
    const onCountdown = async (p: GameCountdownPayload) => {
      setRoom(p.room);
      try {
        const map = await beatmapsApi.getById(p.room.beatmapId);
        const part = p.room.members.find(
          (m) => m.userId === user?.id,
        )?.bandPart;
        const charts = (map.charts ?? []).filter(
          (c) => c.difficulty === p.room.difficulty,
        );
        // Fall back to the lead chart when this song has no chart for the claimed part.
        const chart =
          charts.find((c) => c.bandPart === part) ??
          charts[0] ??
          map.charts?.[0];
        if (chart) startRef.current(map, chart, p.room, p.startsAt);
        else setMsg({ text: "This song has no playable chart." });
      } catch {
        setMsg({ text: "Could not load the band chart." });
      }
    };
    socket.on("room_state", onState);
    socket.on("game_countdown", onCountdown);
    return () => {
      socket.off("connect_error", onRefused);
      socket.off("room_state", onState);
      socket.off("game_countdown", onCountdown);
    };
  }, [socket, user?.id]);

  useEffect(() => {
    void beatmapsApi
      .list({ isBandMap: "true", limit: 50 })
      .then((res) => {
        setMaps(res.data);
        setHostMap((old) => old || res.data[0]?.id || "");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (room) return;
    let live = true;
    const load = () =>
      roomsApi
        .listOpen()
        .then((r) => live && setRooms(r))
        .catch(() => {});
    void load();
    const timer = window.setInterval(load, 4000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [room]);

  async function act(p: Promise<SocketAck>) {
    setBusy(true);
    setMsg(null);
    const r = await p;
    setBusy(false);
    if (!r.ok) setMsg({ text: r.error ?? "Something went wrong." });
    else if (r.room) setRoom(r.room);
  }
  function leave() {
    socket.disconnect(); // The gateway drops this member on disconnect.
    socket.connect();
    setRoom(null);
    setInviting(false);
    setMsg(null);
  }
  async function invite() {
    if (!room) return;
    try {
      await roomsApi.invite(room.code, email.trim());
      setMsg({ text: `Invite sent to ${email.trim()}.`, ok: true });
      setEmail("");
      setInviting(false);
    } catch (err) {
      setMsg({
        text: err instanceof Error ? err.message : "Could not send the invite.",
      });
    }
  }

  const me = user && room?.members.find((m) => m.userId === user.id);
  const ident = user ? { userId: user.id, username: user.username } : null;
  const notice = msg && (
    <p
      className={"nb-msg" + (msg.ok ? " nb-ok" : "")}
      role={msg.ok ? "status" : "alert"}
    >
      {msg.text}
    </p>
  );

  if (room && ident) {
    const host = room.hostUserId === ident.userId;
    const ready = room.members.filter((m) => m.isReady).length;
    const allReady = room.members.length > 0 && ready === room.members.length;
    const waiting = room.members.filter((m) => !m.bandPart);
    return (
      <Notebook
        onHome={leave}
        homeLabel="Leave room"
        left={
          <>
            <PageHead
              title={`Room ${room.code}`}
              note={
                host
                  ? "You are hosting"
                  : `Hosted by ${room.members.find((m) => m.userId === room.hostUserId)?.username ?? "–"}`
              }
            />
            <Hero art={1} />
            <h2>{room.songTitle}</h2>
            <p>
              {label(room.difficulty)} · {room.members.length} / 4 players ·
              Share code <b>{room.code}</b>
            </p>
            <div className="nb-row">
              <button className="nb-btn" onClick={leave}>
                Leave
              </button>
              {host && (
                <button
                  className="nb-btn nb-mint"
                  aria-expanded={inviting}
                  onClick={() => setInviting(!inviting)}
                >
                  Invite by email
                </button>
              )}
            </div>
            {inviting && (
              <form
                className="nb-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  void invite();
                }}
              >
                <input
                  className="nb-field"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="friend@example.com"
                  aria-label="Friend's email"
                />
                <button className="nb-btn nb-mint">Send</button>
              </form>
            )}
          </>
        }
        right={
          <>
            <PageHead
              title="Choose your part"
              note={`${ready} / ${room.members.length} ready`}
            />
            <div className="nb-list">
              {parts.map((part, i) => {
                const m = room.members.find((x) => x.bandPart === part);
                const mine = m?.userId === ident.userId;
                return (
                  <div
                    key={part}
                    className={"nb-item" + (mine ? " nb-mine" : "")}
                    style={stagger(i)}
                  >
                    <img src={`/art/${partArt[part]}.png`} alt="" />
                    <strong>{label(part)}</strong>
                    <small>{m ? (mine ? "You" : m.username) : "Open"}</small>
                    {m ? (
                      <span>
                        {m.isReady ? "Ready" : mine ? "Selected" : "Joined"}
                      </span>
                    ) : (
                      <button
                        className="nb-btn nb-lilac"
                        disabled={busy || me?.isReady}
                        onClick={() =>
                          void act(
                            bandSocketActions.selectPart(socket, {
                              roomCode: room.code,
                              userId: ident.userId,
                              bandPart: part,
                            }),
                          )
                        }
                      >
                        Claim
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {waiting.length > 0 && (
              <p>
                Picking a part:{" "}
                {waiting
                  .map((m) => (m.userId === ident.userId ? "you" : m.username))
                  .join(", ")}
              </p>
            )}
            <div className="nb-row">
              <button
                className="nb-btn nb-mint"
                disabled={busy || !me?.bandPart}
                onClick={() =>
                  void act(
                    bandSocketActions.toggleReady(socket, {
                      roomCode: room.code,
                      userId: ident.userId,
                    }),
                  )
                }
              >
                {me?.isReady ? "Not ready" : "Ready up"}
              </button>
              {host && (
                <button
                  className="nb-btn nb-pink"
                  disabled={busy || !allReady}
                  onClick={() =>
                    void act(
                      bandSocketActions.startGame(socket, {
                        roomCode: room.code,
                        userId: ident.userId,
                      }),
                    )
                  }
                >
                  Start band
                </button>
              )}
            </div>
            {!host && <p>The host starts the song when everyone is ready.</p>}
            {notice}
          </>
        }
      />
    );
  }

  return (
    <Notebook
      onHome={onHome}
      homeLabel="Menu"
      left={
        <>
          <PageHead title="Band rooms" note="Up to four players" />
          <Hero art={2} />
          <h2>Join with a code</h2>
          {ident ? (
            <form
              className="nb-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim())
                  void act(
                    bandSocketActions.joinRoom(socket, {
                      roomCode: code.trim().toUpperCase(),
                      ...ident,
                    }),
                  );
              }}
            >
              <input
                className="nb-field"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="MINT42"
                aria-label="Room code"
                maxLength={8}
                autoCapitalize="characters"
              />
              <button
                className="nb-btn nb-mint"
                disabled={busy || !code.trim()}
              >
                Join
              </button>
            </form>
          ) : (
            <>
              <p>
                Sign in to join a band. Band scores count toward your level.
              </p>
              <div className="nb-row">
                <button className="nb-btn nb-pink" onClick={onSignIn}>
                  Sign in
                </button>
              </div>
            </>
          )}
          {notice}
        </>
      }
      right={
        <>
          <PageHead title="Open rooms" note={`${rooms.length} available`} />
          <div className="nb-list">
            {rooms.length === 0 && (
              <p>No open rooms right now. Host one below.</p>
            )}
            {rooms.map((r, i) => (
              <div key={r.code} className="nb-item" style={stagger(i)}>
                <img src={`/art/cat-${(i * 5 + 2) % 12}.png`} alt="" />
                <strong>{r.songTitle}</strong>
                <small>
                  {r.code} · {label(r.difficulty)} ·{" "}
                  {r.members.filter((m) => m.isReady).length} /{" "}
                  {r.members.length} ready
                </small>
                <button
                  className="nb-btn nb-lilac"
                  disabled={!ident || busy || r.members.length >= 4}
                  onClick={() =>
                    ident &&
                    void act(
                      bandSocketActions.joinRoom(socket, {
                        roomCode: r.code,
                        ...ident,
                      }),
                    )
                  }
                >
                  {r.members.length >= 4 ? "Full" : "Join"}
                </button>
              </div>
            ))}
          </div>
          <h2>Host a session</h2>
          <p>Pick a band map and difficulty, then share the room code.</p>
          <div className="nb-row">
            <select
              className="nb-field"
              value={hostMap}
              onChange={(e) => setHostMap(e.target.value)}
              aria-label="Band map"
            >
              {maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <select
              className="nb-field"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              aria-label="Difficulty"
            >
              {(["EASY", "MEDIUM", "HARD"] as Difficulty[]).map((d) => (
                <option key={d} value={d}>
                  {label(d)}
                </option>
              ))}
            </select>
          </div>
          <div className="nb-row">
            <button
              className="nb-btn nb-lilac"
              disabled={!ident || !hostMap || busy}
              onClick={() =>
                ident &&
                void act(
                  bandSocketActions.joinRandomQueue(socket, {
                    beatmapId: hostMap,
                    difficulty,
                    ...ident,
                  }),
                )
              }
            >
              Quick match
            </button>
            <button
              className="nb-btn nb-pink"
              disabled={!ident || !hostMap || busy}
              onClick={() =>
                ident &&
                void act(
                  bandSocketActions.createRoom(socket, {
                    beatmapId: hostMap,
                    difficulty,
                    isPublic: true,
                    ...ident,
                  }),
                )
              }
            >
              Create room
            </button>
          </div>
        </>
      }
    />
  );
}

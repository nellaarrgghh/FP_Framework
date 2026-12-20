import { useEffect, useMemo, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { API_BASE_URL, gameplayApi } from "./api/client";
import {
  bandSocketActions,
  type BandFinishedPayload,
  type BandPulsePayload,
} from "./api/socket";
import type {
  BandMember,
  Beatmap,
  BeatmapChart,
  JudgmentEvent,
  JudgmentType,
  ScoreResult,
  UserSummary,
} from "./types/api.types";
import {
  EIGHT_KEYS,
  FOUR_KEYS,
  FALL_MS,
  HIT_WINDOW,
  judgmentFor,
  keyLabel,
  normalizeKey,
  prepareNotes,
  summarize,
} from "./gameplay";
import "./gameplay.css";

type Player = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(t: number, allow: boolean): void;
  getCurrentTime(): number;
  destroy(): void;
};
type YTApi = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, number>;
      events: {
        onReady: () => void;
        onError: () => void;
        onStateChange: (e: { data: number }) => void;
      };
    },
  ) => Player;
};
declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}
let youtubeReady: Promise<YTApi> | undefined;
function loadYoutube(): Promise<YTApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeReady)
    youtubeReady = new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        youtubeReady = undefined;
        reject(new Error("Video player timed out"));
      }, 15000);
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timeout);
        if (window.YT) resolve(window.YT);
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = () => {
        clearTimeout(timeout);
        youtubeReady = undefined;
        reject(new Error("Video player unavailable"));
      };
      document.head.appendChild(script);
    });
  return youtubeReady;
}

type Props = {
  beatmap: Beatmap;
  chart: BeatmapChart;
  user: UserSummary | null;
  band?: { socket: Socket; roomCode: string; startsAt: number };
  onExit: () => void;
};
type Phase = "ready" | "playing" | "paused" | "results";
type AudioMode = "source" | "click";

export default function GameView({
  beatmap,
  chart,
  user,
  band,
  onExit,
}: Props) {
  const bandRef = useRef(band);
  bandRef.current = band;
  const [mates, setMates] = useState<BandMember[]>([]);
  const [bandHealth, setBandHealth] = useState(100);
  const [bandFever, setBandFever] = useState(0);
  const [bandSummary, setBandSummary] = useState<BandFinishedPayload | null>(
    null,
  );
  const [countdown, setCountdown] = useState(0);
  const lastPulse = useRef(0);
  const beginRef = useRef<() => void>(() => {});
  const legacy = chart.difficulty === "HARD" && chart.keyCount < 8;
  const [adapt, setAdapt] = useState(legacy);
  const [audioMode, setAudioMode] = useState<AudioMode>(
    beatmap.audioFilePath || (beatmap.youtubeVideoId && !band)
      ? "source"
      : "click",
  );
  const [audioOffsetMs, setAudioOffsetMs] = useState<number>(() => {
    const saved = Number(localStorage.getItem("bf-audio-offset") || "0");
    return Number.isFinite(saved) ? saved : 0;
  });
  const offsetRef = useRef(audioOffsetMs);
  offsetRef.current = audioOffsetMs;
  const [phase, setPhase] = useState<Phase>("ready");
  const [attempt, setAttempt] = useState(0);
  const [videoStatus, setVideoStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [audioNotice, setAudioNotice] = useState("");
  const [uploadFailed, setUploadFailed] = useState(false);
  const [hud, setHud] = useState(() => summarize([]));
  const [feedback, setFeedback] = useState("");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [saveError, setSaveError] = useState("");
  const [failed, setFailed] = useState(false);
  const [runJudgments, setRunJudgments] = useState<JudgmentEvent[]>([]);
  const [pressed, setPressed] = useState<number[]>([]);
  const videoMount = useRef<HTMLDivElement>(null);
  const video = useRef<Player | null>(null);
  const videoUsable = useRef(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const phaseRef = useRef<Phase>("ready");
  const mediaRequestedAt = useRef(0);
  const notes = useMemo(() => prepareNotes(chart, adapt), [chart, adapt]);
  const keys = useMemo(
    () =>
      chart.difficulty === "HARD"
        ? EIGHT_KEYS.slice(0, adapt ? 8 : chart.keyCount)
        : FOUR_KEYS,
    [chart.difficulty, chart.keyCount, adapt],
  );
  const run = useRef({
    start: 0,
    elapsed: -FALL_MS,
    judgments: new Map<number, JudgmentType>(),
    holds: new Map<number, { lane: number; startJudgment: JudgmentType }>(),
    lastFeedback: 0,
    nextBeat: 0,
    sourceStarted: false,
  });
  const noteNodes = useRef(new Map<number, HTMLDivElement>());
  const laneNodes = useRef(new Map<number, HTMLButtonElement>());
  const lastHud = useRef(0);
  const duration = useMemo(
    () =>
      notes.reduce(
        (end, n) =>
          Math.max(
            end,
            n.timeMs + Math.max(0, n.durationMs || 0) + HIT_WINDOW + 250,
          ),
        1000,
      ),
    [notes],
  );
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const keysRef = useRef(keys);
  keysRef.current = keys;
  const modeRef = useRef(audioMode);
  modeRef.current = audioMode;
  const sourceVideo = Boolean(beatmap.youtubeVideoId && !beatmap.audioFilePath);
  const playable =
    notes.length > 0 &&
    notes.every(
      (n) =>
        Number.isInteger(n.lane) &&
        n.lane >= 0 &&
        n.lane < keys.length &&
        Number.isFinite(n.timeMs),
    );
  const changePhase = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  useEffect(() => {
    if (!sourceVideo || !videoMount.current || !beatmap.youtubeVideoId) return;
    let disposed = false;
    const readyTimeout = window.setTimeout(() => {
      if (!disposed && !videoUsable.current) {
        setVideoStatus("error");
        setAudioMode("click");
      }
    }, 20000);
    const mount = document.createElement("div");
    videoMount.current.appendChild(mount);
    loadYoutube()
      .then((YT) => {
        if (disposed) return;
        video.current = new YT.Player(mount, {
          videoId: beatmap.youtubeVideoId!,
          width: "200",
          height: "112",
          playerVars: { playsinline: 1, controls: 1, rel: 0 },
          events: {
            onReady: () => {
              if (!disposed) {
                clearTimeout(readyTimeout);
                videoUsable.current = true;
                setVideoStatus("ready");
              }
            },
            onError: () => {
              if (!disposed) {
                clearTimeout(readyTimeout);
                videoUsable.current = false;
                setVideoStatus("error");
                fallbackAudio();
              }
            },
            onStateChange: () => {},
          },
        });
      })
      .catch(() => {
        if (!disposed) {
          setVideoStatus("error");
          setAudioMode("click");
        }
      });
    return () => {
      disposed = true;
      clearTimeout(readyTimeout);
      videoUsable.current = false;
      video.current?.destroy();
      video.current = null;
      mount.remove();
    };
  }, [sourceVideo, beatmap.youtubeVideoId]);

  useEffect(() => {
    if (!beatmap.audioFilePath) return;
    const path = beatmap.audioFilePath;
    const element = new Audio(
      /^https?:\/\//i.test(path)
        ? path
        : API_BASE_URL + "/" + path.replace(/^\/+/, ""),
    );
    element.preload = "auto";
    element.onerror = () => {
      setUploadFailed(true);
      fallbackAudio();
    };
    element.onended = () => {
      if (phaseRef.current === "playing") fallbackAudio();
    };
    audio.current = element;
    return () => {
      element.pause();
      element.removeAttribute("src");
      element.load();
      audio.current = null;
    };
  }, [beatmap.audioFilePath]);

  useEffect(
    () => () => {
      audioCtx.current?.close().catch(() => {});
      audio.current?.pause();
      if (videoUsable.current) {
        try {
          video.current?.pauseVideo();
        } catch {
          /* Player may be closing. */
        }
      }
    },
    [],
  );

  function fallbackAudio() {
    const r = run.current;
    if (phaseRef.current === "playing" && modeRef.current === "source") {
      r.start = performance.now() - Math.max(0, r.elapsed);
      r.nextBeat = Math.max(0, r.elapsed);
      setAudioNotice("Song audio stopped. Practice tones are playing.");
    }
    modeRef.current = "click";
    setAudioMode("click");
  }
  function stopSound() {
    audio.current?.pause();
    if (videoUsable.current) {
      try {
        video.current?.pauseVideo();
      } catch {
        /* Player may be closing. */
      }
    }
  }
  function clockTime() {
    const r = run.current;
    if (r.sourceStarted && modeRef.current === "source") {
      if (audio.current) return audio.current.currentTime * 1000 + offsetRef.current;
      if (videoUsable.current && video.current) {
        try {
          return video.current.getCurrentTime() * 1000 + offsetRef.current;
        } catch {
          return r.elapsed;
        }
      }
    }
    return performance.now() - r.start;
  }
  function soundBeat(t: number) {
    const ctx = audioCtx.current;
    if (!ctx || ctx.state !== "running") return;
    const beatMs = 60000 / Math.max(1, beatmap.bpm || 120);
    const index = Math.floor(t / beatMs);
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = [262, 330, 392, 523, 440, 392, 330, 294][index % 8];
    gain.gain.setValueAtTime(0.065, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
  }
  beginRef.current = () => begin();
  function begin() {
    try {
      if (!audioCtx.current) audioCtx.current = new AudioContext();
      void audioCtx.current.resume().catch(() => {});
    } catch {
      /* Sound is optional. */
    }
    stopSound();
    if (audio.current) audio.current.currentTime = 0;
    if (videoUsable.current && modeRef.current === "source")
      video.current?.seekTo(0, true);
    run.current = {
      start: performance.now() + FALL_MS,
      elapsed: -FALL_MS,
      judgments: new Map(),
      holds: new Map(),
      lastFeedback: 0,
      nextBeat: 0,
      sourceStarted: false,
    };
    setHud(summarize([]));
    setFeedback("");
    setProgress(0);
    setResult(null);
    setSaveState("idle");
    setSaveError("");
    setFailed(false);
    setRunJudgments([]);
    setPressed([]);
    setAudioNotice("");
    setAttempt((a) => a + 1);
    changePhase("playing");
  }
  function pause() {
    // Band songs share one timeline, so nobody can pause them.
    if (bandRef.current || phaseRef.current !== "playing") return;
    run.current.elapsed = clockTime();
    stopSound();
    setPressed([]);
    changePhase("paused");
  }
  function resume() {
    const r = run.current;
    r.start = performance.now() - r.elapsed;
    mediaRequestedAt.current = performance.now();
    if (r.sourceStarted && modeRef.current === "source") {
      if (audio.current) {
        audio.current.currentTime = Math.max(0, r.elapsed / 1000);
        void audio.current.play().catch(fallbackAudio);
      } else if (videoUsable.current && video.current) {
        video.current.seekTo(Math.max(0, r.elapsed / 1000), true);
        video.current.playVideo();
      }
    }
    void audioCtx.current?.resume().catch(() => {});
    changePhase("playing");
  }
  function record(index: number, judgment: JudgmentType, t: number) {
    if (run.current.judgments.has(index)) return;
    run.current.judgments.set(index, judgment);
    run.current.lastFeedback = t;
    setFeedback(judgment);
  }
  function strike(lane: number) {
    if (phaseRef.current !== "playing") return;
    const t = clockTime();
    const node = laneNodes.current.get(lane);
    node?.animate(
      [{ backgroundColor: "#ffb2ce" }, { backgroundColor: "transparent" }],
      {
        duration: 140,
      },
    );
    if ([...run.current.holds.values()].some((hold) => hold.lane === lane))
      return;
    const note = notesRef.current.find(
      (n) =>
        n.lane === lane &&
        !run.current.judgments.has(n.index) &&
        Math.abs(t - n.timeMs) <= HIT_WINDOW,
    );
    if (!note) return;
    const judgment = judgmentFor(t - note.timeMs);
    if (note.durationMs > 0)
      run.current.holds.set(note.index, { lane, startJudgment: judgment });
    else record(note.index, judgment, t);
  }
  function release(lane: number, cancelled = false) {
    if (phaseRef.current !== "playing") return;
    const t = clockTime();
    for (const [index, hold] of run.current.holds) {
      if (hold.lane !== lane) continue;
      const note = notesRef.current.find((n) => n.index === index);
      run.current.holds.delete(index);
      if (!note) continue;
      const delta = t - (note.timeMs + note.durationMs);
      if (cancelled || Math.abs(delta) > HIT_WINDOW) record(index, "MISS", t);
      else {
        const end = judgmentFor(delta);
        // A hold receives the worse of its press and release judgments.
        const quality = { PERFECT: 3, GOOD: 2, EARLY: 1, LATE: 1, MISS: 0 };
        record(
          index,
          quality[end] < quality[hold.startJudgment] ? end : hold.startJudgment,
          t,
        );
      }
    }
  }
  async function submit(judgments: JudgmentEvent[]) {
    if (!user || !judgments.length) return;
    setSaveState("saving");
    setSaveError("");
    try {
      const response = await gameplayApi.submitScore({
        chartId: chart.id,
        mode: band ? "BAND" : "SOLO",
        bandRoomCode: band?.roomCode,
        judgments,
      });
      setResult(response);
      setSaveState("saved");
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save score.",
      );
      setSaveState("error");
    }
  }
  function finish(isFailed: boolean) {
    if (phaseRef.current !== "playing") return;
    const judgments = [...run.current.judgments]
      .map(([noteIndex, judgment]) => ({ noteIndex, judgment }))
      .sort((a, b) => a.noteIndex - b.noteIndex);
    setHud(summarize(judgments));
    setRunJudgments(judgments);
    setFailed(isFailed);
    setProgress(100);
    stopSound();
    changePhase("results");
    if (user) void submit(judgments);
    const b = bandRef.current;
    if (b && user)
      void bandSocketActions.finishSong(b.socket, {
        roomCode: b.roomCode,
        userId: user.id,
        chartId: chart.id,
        judgments,
        finalScore: summarize(judgments).score,
      });
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof HTMLElement &&
          /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))
      )
        return;
      if (
        e.key === "Escape" &&
        (phaseRef.current === "playing" || phaseRef.current === "paused")
      ) {
        e.preventDefault();
        if (!e.repeat) {
          if (phaseRef.current === "playing") pause();
          else resume();
        }
        return;
      }
      const lane = keysRef.current.indexOf(normalizeKey(e.key));
      if (lane < 0 || phaseRef.current !== "playing") return;
      e.preventDefault();
      if (e.repeat) return;
      setPressed((p) => (p.includes(lane) ? p : [...p, lane]));
      strike(lane);
    };
    const up = (e: KeyboardEvent) => {
      const lane = keysRef.current.indexOf(normalizeKey(e.key));
      if (lane >= 0) {
        setPressed((p) => p.filter((i) => i !== lane));
        release(lane);
      }
    };
    const hide = () => {
      if (document.hidden) pause();
    };
    const blur = () => {
      setPressed([]);
      if (phaseRef.current === "playing") pause();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", blur);
    };
  }, []);

  useEffect(() => {
    if (phase !== "playing") return;
    let frame = 0;
    const draw = () => {
      if (phaseRef.current !== "playing") return;
      const r = run.current;
      if (performance.now() - r.start >= 0 && !r.sourceStarted) {
        r.sourceStarted = true;
        mediaRequestedAt.current = performance.now();
        if (modeRef.current === "source") {
          if (audio.current) void audio.current.play().catch(fallbackAudio);
          else if (videoUsable.current) video.current?.playVideo();
          else fallbackAudio();
        }
      }
      const t = clockTime();
      r.elapsed = t;
      if (
        r.sourceStarted &&
        modeRef.current === "source" &&
        t === 0 &&
        performance.now() - mediaRequestedAt.current > 10000
      )
        fallbackAudio();
      if (t >= 0 && modeRef.current === "click" && t >= r.nextBeat) {
        soundBeat(t);
        const beat = 60000 / Math.max(1, beatmap.bpm || 120);
        r.nextBeat = (Math.floor(t / beat) + 1) * beat;
      }
      let changed = false;
      for (const n of notesRef.current) {
        const el = noteNodes.current.get(n.index);
        if (r.judgments.has(n.index)) {
          if (el) el.style.visibility = "hidden";
          continue;
        }
        const hold = r.holds.has(n.index);
        if (hold) {
          if (t > n.timeMs + n.durationMs + HIT_WINDOW) {
            r.holds.delete(n.index);
            record(n.index, "MISS", t);
            changed = true;
            if (el) el.style.visibility = "hidden";
          } else if (el) {
            el.style.visibility = "visible";
            el.style.top = "80%";
            const tail = el.querySelector<HTMLElement>(".play-tail");
            if (tail)
              tail.style.height =
                (Math.max(0, n.timeMs + n.durationMs - t) * 80) / FALL_MS +
                "cqh";
          }
          continue;
        }
        const remain = n.timeMs - t;
        if (remain < -HIT_WINDOW) {
          record(n.index, "MISS", t);
          changed = true;
          if (el) el.style.visibility = "hidden";
        } else if (el) {
          el.style.visibility = remain > FALL_MS ? "hidden" : "visible";
          el.style.top = 80 - (80 * remain) / FALL_MS + "%";
        }
      }
      if (changed || performance.now() - lastHud.current > 100) {
        const events = [...r.judgments].map(([noteIndex, judgment]) => ({
          noteIndex,
          judgment,
        }));
        const next = summarize(events);
        setHud(next);
        setProgress(Math.max(0, Math.min(100, (t / duration) * 100)));
        if (t - r.lastFeedback > 550) setFeedback("");
        lastHud.current = performance.now();
        if (next.health <= 0) {
          finish(true);
          return;
        }
      }
      if (t >= duration) {
        finish(false);
        return;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [phase, attempt, duration]);

  const button = (label: string, fn: () => void, primary = false) => (
    <button
      type="button"
      className={"play-btn" + (primary ? " primary" : "")}
      onClick={fn}
    >
      {label.endsWith(" · Esc") ? (
        <>
          {label.slice(0, -6)}
          <span className="play-shortcut"> · Esc</span>
        </>
      ) : (
        label
      )}
    </button>
  );
  const displayScore = result?.totalScore ?? hud.score;

  // Band: listen for bandmates, auto-start at the shared countdown, send pulses.
  useEffect(() => {
    if (!band) return;
    const pulse = (p: BandPulsePayload) => {
      setMates(p.members);
      setBandHealth(p.bandHealth);
      setBandFever(p.bandFever);
    };
    const done = (p: BandFinishedPayload) => {
      setMates(p.members);
      setBandSummary(p);
    };
    band.socket.on("band_pulse", pulse);
    band.socket.on("band_finished", done);
    const tick = () =>
      setCountdown(Math.max(0, Math.ceil((band.startsAt - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 200);
    const go = window.setTimeout(
      () => {
        if (phaseRef.current === "ready") beginRef.current();
      },
      Math.max(0, band.startsAt - Date.now()),
    );
    return () => {
      band.socket.off("band_pulse", pulse);
      band.socket.off("band_finished", done);
      window.clearInterval(timer);
      window.clearTimeout(go);
    };
  }, [band]);
  useEffect(() => {
    if (
      !band ||
      !user ||
      phase !== "playing" ||
      performance.now() - lastPulse.current < 400
    )
      return;
    lastPulse.current = performance.now();
    void bandSocketActions.notePulse(band.socket, {
      roomCode: band.roomCode,
      userId: user.id,
      score: hud.score,
      combo: hud.combo,
      health: hud.health,
    });
  }, [hud, phase, band, user]);
  return (
    <section className="playbook">
      <header className="play-head">
        <button type="button" className="play-back" onClick={onExit}>
          {band ? "← Leave band" : "← Songbook"}
        </button>
        <div>
          <span className="play-eyebrow">
            {band ? `Band session · Room ${band.roomCode}` : "Solo session"}
          </span>
          <h1>{beatmap.title}</h1>
          <p>
            {beatmap.artist} · {chart.difficulty.toLowerCase()}
            {beatmap.isBandMap ? ` · ${chart.bandPart.toLowerCase()}` : ""}
          </p>
        </div>
        {phase === "playing" && !band && button("Pause · Esc", pause)}
        {phase === "paused" && button("Resume · Esc", resume, true)}
      </header>
      <div className="play-body">
        <aside className="play-notes">
          <img src="/art/cat-0.png" alt="" className="play-cat" />
          <div className="play-stat">
            <span>Score</span>
            <strong>{String(hud.score).padStart(6, "0")}</strong>
          </div>
          <div className="play-stat">
            <span>Combo</span>
            <strong>{hud.combo}×</strong>
          </div>
          <div className="play-stat">
            <span>Health</span>
            <strong>{hud.health}%</strong>
          </div>
          <div className="play-meter">
            <i style={{ width: hud.health + "%" }} />
          </div>
          <div className="play-stat">
            <span>Song progress</span>
            <strong>{Math.floor(progress)}%</strong>
          </div>
          <div className="play-meter progress">
            <i style={{ width: progress + "%" }} />
          </div>
          {band && (
            <div className="play-band">
              <div className="play-stat">
                <span>Band health</span>
                <strong>{bandHealth}%</strong>
              </div>
              <div className="play-meter">
                <i style={{ width: bandHealth + "%" }} />
              </div>
              {bandFever > 0 && (
                <p className="play-fever">Fever ×{bandFever}</p>
              )}
              <ul className="play-mates">
                {mates.map((m) => (
                  <li
                    key={m.userId}
                    className={m.userId === user?.id ? "me" : ""}
                  >
                    <b>{m.userId === user?.id ? "You" : m.username}</b>
                    <small>{m.bandPart?.toLowerCase() ?? "–"}</small>
                    <span>
                      {m.finished ? "done" : m.score.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
        <main
          className={
            "play-field" +
            (phase === "ready" || phase === "results" ? " play-field-idle" : "")
          }
        >
          {(phase === "playing" || phase === "paused") && (
            <>
              <div
                className="play-lanes"
                style={{ "--lane-count": keys.length } as React.CSSProperties}
              >
                {keys.map((key, lane) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={
                      "Hit lane " + (lane + 1) + " (" + keyLabel(key) + ")"
                    }
                    ref={(el) => {
                      if (el) laneNodes.current.set(lane, el);
                      else laneNodes.current.delete(lane);
                    }}
                    className={
                      "play-lane" + (pressed.includes(lane) ? " pressed" : "")
                    }
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      strike(lane);
                    }}
                    onPointerUp={() => release(lane)}
                    onPointerCancel={() => release(lane, true)}
                    onLostPointerCapture={() => release(lane, true)}
                  >
                    <span className="play-key">{keyLabel(key)}</span>
                  </button>
                ))}
                {notes.map((n) => (
                  <div
                    key={n.index}
                    className="play-note"
                    ref={(el) => {
                      if (el) noteNodes.current.set(n.index, el);
                      else noteNodes.current.delete(n.index);
                    }}
                    style={{
                      left: "calc(" + (n.lane * 100) / keys.length + "% + 4px)",
                      width: "calc(" + 100 / keys.length + "% - 8px)",
                      background: [
                        "#aee4ff",
                        "#ffbecd",
                        "#ffe496",
                        "#aff2c1",
                        "#dbbbff",
                        "#ffbc95",
                        "#98e7df",
                        "#f7acde",
                      ][n.lane],
                    }}
                  >
                    {n.durationMs > 0 && (
                      <i
                        className="play-tail"
                        style={{
                          height: (n.durationMs * 80) / FALL_MS + "cqh",
                        }}
                      />
                    )}
                  </div>
                ))}
                <div className="play-hitline" />
                <div className="play-feedback" aria-live="polite">
                  {feedback}
                </div>
              </div>
              {phase === "paused" && (
                <div className="play-overlay">
                  <div className="play-card">
                    <img src="/art/cat-2.png" alt="" className="play-cat" />
                    <h2>Paused</h2>
                    <div className="play-actions">
                      {button("Resume", resume, true)}
                      {button("Retry", begin)}
                      {button("Exit", onExit)}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
          {phase === "ready" && (
            <div className="play-card">
              <img src="/art/cat-0.png" alt="" className="play-cat" />
              <h2>{band ? "Band starts in" : "Ready to play?"}</h2>
              {band && (
                <strong className="play-countdown" aria-live="polite">
                  {countdown || "Go!"}
                </strong>
              )}
              {!band && modeRef.current === "source" && (
                <label
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                    fontSize: 13,
                    fontWeight: 800,
                    margin: "8px 0",
                  }}
                >
                  <span>
                    Audio sync offset: {audioOffsetMs > 0 ? `+${audioOffsetMs}` : audioOffsetMs} ms
                  </span>
                  <input
                    type="range"
                    min={-300}
                    max={300}
                    step={10}
                    value={audioOffsetMs}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setAudioOffsetMs(next);
                      localStorage.setItem("bf-audio-offset", String(next));
                    }}
                  />
                </label>
              )}
              <p>Hit each note as it crosses the pink line.</p>
              {legacy && (
                <fieldset>
                  <legend>Hard chart layout</legend>
                  <label>
                    <input
                      type="radio"
                      checked={adapt}
                      onChange={() => setAdapt(true)}
                    />{" "}
                    Adapted 8K
                  </label>
                  <label>
                    <input
                      type="radio"
                      checked={!adapt}
                      onChange={() => setAdapt(false)}
                    />{" "}
                    Original {chart.keyCount}K
                  </label>
                </fieldset>
              )}
              <p className="play-key-guide">
                {keys.map(keyLabel).join("  ·  ")}
              </p>
              <div className="play-audio-label">
                <label htmlFor="play-audio">Audio</label>{" "}
                <select
                  id="play-audio"
                  value={audioMode}
                  onChange={(e) => setAudioMode(e.target.value as AudioMode)}
                >
                  {(beatmap.audioFilePath || beatmap.youtubeVideoId) && (
                    <option
                      value="source"
                      disabled={
                        uploadFailed || (sourceVideo && videoStatus !== "ready")
                      }
                    >
                      Song audio
                    </option>
                  )}
                  <option value="click">Practice tones</option>
                </select>
              </div>
              {sourceVideo && videoStatus === "error" && (
                <p>Video unavailable. Practice tones are enabled.</p>
              )}
              {uploadFailed && (
                <p>Song audio unavailable. Practice tones are enabled.</p>
              )}
              {sourceVideo && videoStatus === "loading" && (
                <p>Loading video player…</p>
              )}
              {!playable && (
                <p role="alert">
                  This chart has no playable notes. Return to the songbook and
                  choose another chart.
                </p>
              )}
              <div className="play-actions">
                {!band && (
                  <button
                    className="play-btn primary"
                    disabled={
                      !playable ||
                      (audioMode === "source" &&
                        sourceVideo &&
                        videoStatus !== "ready")
                    }
                    onClick={begin}
                  >
                    Start session
                  </button>
                )}
                {button("Exit", onExit)}
              </div>
            </div>
          )}
          {phase === "results" && (
            <div className="play-card">
              <img
                src={failed ? "/art/cat-1.png" : "/art/cat-0.png"}
                alt=""
                className="play-cat"
              />
              <span className="play-eyebrow">
                {band ? "Band results" : "Solo results"}
              </span>
              {band && (
                <p role="status">
                  {bandSummary
                    ? `Band total ${bandSummary.bandTotalScore.toLocaleString()} pts${bandSummary.allFinished ? "" : " · waiting for bandmates"}`
                    : "Waiting for bandmates…"}
                </p>
              )}
              <h2>{failed ? "Game over" : "Song complete"}</h2>
              <strong className="play-result-score">
                {displayScore.toLocaleString()} pts
              </strong>
              <p>
                Max combo {result?.maxCombo ?? hud.maxCombo}× ·{" "}
                {runJudgments.length} notes
              </p>
              <div className="play-counts">
                {(
                  ["PERFECT", "GOOD", "EARLY", "LATE", "MISS"] as JudgmentType[]
                ).map((j) => (
                  <span key={j}>
                    {j.toLowerCase()}{" "}
                    <b>
                      {result
                        ? {
                            PERFECT: result.perfectCount,
                            GOOD: result.goodCount,
                            EARLY: result.earlyCount,
                            LATE: result.lateCount,
                            MISS: result.missCount,
                          }[j]
                        : hud.counts[j]}
                    </b>
                  </span>
                ))}
              </div>
              {!user && <p>Guest play · This score will not be saved.</p>}
              {saveState === "saving" && <p role="status">Saving score…</p>}
              {saveState === "saved" && (
                <p role="status">Score saved · +{result?.xpEarned} XP</p>
              )}
              {saveState === "error" && (
                <p role="alert">
                  {saveError}{" "}
                  <button
                    className="play-btn"
                    onClick={() => void submit(runJudgments)}
                  >
                    Retry save
                  </button>
                </p>
              )}
              <div className="play-actions">
                {!band && (
                  <button
                    className="play-btn primary"
                    disabled={saveState === "saving"}
                    onClick={begin}
                  >
                    Play again
                  </button>
                )}
                {button(band ? "Band rooms" : "Songbook", onExit)}
              </div>
            </div>
          )}
        </main>
        <aside className="play-guide">
          <h2>Field notes</h2>
          <p>
            Press the keys or tap the lanes as notes cross the pink line. Hold
            long notes and release when the tail ends.
          </p>
          <div className="play-key-list">
            {keys.map((key, i) => (
              <span key={key}>
                <i
                  style={{
                    background: [
                      "#aee4ff",
                      "#ffbecd",
                      "#ffe496",
                      "#aff2c1",
                      "#dbbbff",
                      "#ffbc95",
                      "#98e7df",
                      "#f7acde",
                    ][i],
                  }}
                />
                {keyLabel(key)}
              </span>
            ))}
          </div>
          {legacy && (
            <p>
              {adapt
                ? "Adapted 8K layout"
                : "Original " + chart.keyCount + "K layout"}
            </p>
          )}
        </aside>
      </div>
      {audioNotice && <p role="status">{audioNotice}</p>}
      {sourceVideo && (
        <div
          className={"play-video" + (audioMode === "source" ? "" : " inactive")}
        >
          <div ref={videoMount} />
          <span>Song video</span>
        </div>
      )}
    </section>
  );
}

import { useEffect, useRef, useState, type FormEvent } from "react";
import { beatmapsApi } from "./api/client";
import { EIGHT_KEYS, FOUR_KEYS, keyLabel, normalizeKey } from "./gameplay";
import { Notebook, PageHead } from "./Notebook";
import type {
  AudioSourceType,
  BandPart,
  Beatmap,
  ChartNote,
  Difficulty,
  UserSummary,
} from "./types/api.types";

type Props = {
  user: UserSummary | null;
  onHome: () => void;
  onSignIn: () => void;
};

type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(t: number, allow: boolean): void;
  getCurrentTime(): number;
  destroy(): void;
};

function extractYoutubeId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  );
  return match ? match[1] : trimmed;
}

function generateBpmChart(
  bpm: number,
  durationMs: number,
  difficulty: Difficulty,
  keyCount: number,
  firstBeatMs?: number,
): ChartNote[] {
  const beatMs = Math.max(150, Math.round(60000 / Math.max(40, bpm)));
  const stepMs =
    difficulty === "EASY"
      ? beatMs
      : difficulty === "MEDIUM"
        ? Math.round(beatMs / 2)
        : Math.round(beatMs / 2);
  const startMs =
    firstBeatMs !== undefined
      ? Math.max(0, Math.round(firstBeatMs))
      : Math.min(2000, Math.round(durationMs * 0.05));
  const endMs = Math.max(startMs + beatMs * 4, durationMs - 2000);
  const notes: ChartNote[] = [];
  let step = 0;

  for (let t = startMs; t < endMs; t += stepMs) {
    const lane = (step + Math.floor(step / 4)) % keyCount;
    const isHold = difficulty !== "EASY" && step % 8 === 7;
    notes.push({
      timeMs: Math.round(t),
      lane,
      durationMs: isHold ? Math.min(beatMs, endMs - t) : 0,
    });

    if (difficulty === "HARD" && step % 4 === 0) {
      const pairLane = (lane + Math.floor(keyCount / 2)) % keyCount;
      if (pairLane !== lane) {
        notes.push({ timeMs: Math.round(t), lane: pairLane, durationMs: 0 });
      }
    }
    step += 1;
    if (notes.length >= 600) break;
  }

  return notes;
}

async function detectBeatsFromAudioFile(
  file: File,
  difficulty: Difficulty,
  keyCount: number,
): Promise<ChartNote[]> {
  const arrayBuffer = await file.arrayBuffer();
  const audioCtx = new AudioContext();
  try {
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    const channel = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const frameSize = Math.floor(sampleRate * 0.02); // 20ms frames
    const frameCount = Math.floor(channel.length / frameSize);
    const energies = new Float32Array(frameCount);

    for (let f = 0; f < frameCount; f++) {
      let sum = 0;
      const offset = f * frameSize;
      for (let i = 0; i < frameSize; i++) {
        const s = channel[offset + i];
        sum += s * s;
      }
      energies[f] = Math.sqrt(sum / frameSize);
    }

    const minGapMs =
      difficulty === "EASY" ? 420 : difficulty === "MEDIUM" ? 260 : 170;
    const thresholdFactor =
      difficulty === "EASY" ? 1.45 : difficulty === "MEDIUM" ? 1.3 : 1.18;
    const windowFrames = 25; // 500ms local average
    const notes: ChartNote[] = [];
    let lastTimeMs = -minGapMs;

    for (let f = windowFrames; f < frameCount - 1; f++) {
      let avg = 0;
      for (let w = f - windowFrames; w < f; w++) avg += energies[w];
      avg /= windowFrames;

      const cur = energies[f];
      const isPeak = cur > energies[f - 1] && cur >= energies[f + 1];
      const timeMs = Math.round(f * 20);

      if (
        isPeak &&
        cur > 0.04 &&
        cur > avg * thresholdFactor &&
        timeMs - lastTimeMs >= minGapMs
      ) {
        const idx = notes.length;
        const lane = (idx * 3 + Math.floor(idx / 4)) % keyCount;
        notes.push({ timeMs, lane, durationMs: 0 });
        if (difficulty === "HARD" && idx % 5 === 0) {
          notes.push({
            timeMs,
            lane: (lane + Math.floor(keyCount / 2)) % keyCount,
            durationMs: 0,
          });
        }
        lastTimeMs = timeMs;
      }
    }

    return notes;
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

export default function StudioView({ user, onHome, onSignIn }: Props) {
  const [myMaps, setMyMaps] = useState<Beatmap[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loadingMaps, setLoadingMaps] = useState(false);

  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [bpm, setBpm] = useState(128);
  const [durationSec, setDurationSec] = useState(90);
  const [sourceType, setSourceType] = useState<AudioSourceType>("YOUTUBE");
  const [youtubeInput, setYoutubeInput] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);

  const [difficulty, setDifficulty] = useState<Difficulty>("EASY");
  const [bandPart, setBandPart] = useState<BandPart>("LEAD");
  const [notesText, setNotesText] = useState("[]");

  const [recording, setRecording] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);
  const [calibrating, setCalibrating] = useState(false);
  const [calTaps, setCalTaps] = useState<number[]>([]);
  const recordedRef = useRef<ChartNote[]>([]);
  const activeHoldsRef = useRef<Map<number, number>>(new Map());
  const recStartRef = useRef(0);
  const ytMountRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const ytReadyRef = useRef(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedMap = myMaps.find((m) => m.id === selectedId) ?? null;
  const keyCount = difficulty === "HARD" ? 8 : 4;
  const activeKeys = keyCount === 8 ? EIGHT_KEYS : FOUR_KEYS;
  const effectiveBandPart: BandPart = selectedMap?.isBandMap
    ? bandPart
    : "LEAD";

  async function loadMyMaps() {
    if (!user) return;
    setLoadingMaps(true);
    try {
      const res = await beatmapsApi.list({ limit: 50 });
      const owned =
        user.role === "ADMIN"
          ? res.data
          : res.data.filter((m) => m.creatorId === user.id);
      setMyMaps(owned);
      if (owned.length > 0 && !selectedId) {
        setSelectedId(owned[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your beatmaps.");
    } finally {
      setLoadingMaps(false);
    }
  }

  useEffect(() => {
    void loadMyMaps();
  }, [user?.id]);

  // Auto-load saved chart notes when switching song, difficulty, or band part.
  useEffect(() => {
    if (!selectedId || recording || calibrating) return;
    let active = true;
    void beatmapsApi
      .getById(selectedId)
      .then((full) => {
        if (!active) return;
        const partToFind = full.isBandMap ? bandPart : "LEAD";
        const match = full.charts?.find(
          (c) => c.difficulty === difficulty && c.bandPart === partToFind,
        );
        if (match?.notes && match.notes.length > 0) {
          setNotesText(JSON.stringify(match.notes, null, 2));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedId, difficulty, bandPart]);

  useEffect(() => {
    const videoId = selectedMap?.youtubeVideoId;
    if (!videoId || !ytMountRef.current) return;
    let disposed = false;

    const initPlayer = () => {
      if (disposed || !ytMountRef.current || !window.YT?.Player) return;
      const host = document.createElement("div");
      ytMountRef.current.innerHTML = "";
      ytMountRef.current.appendChild(host);
      ytPlayerRef.current = new window.YT.Player(host, {
        videoId,
        width: "260",
        height: "146",
        playerVars: { playsinline: 1, controls: 1, rel: 0 },
        events: {
          onReady: () => {
            if (!disposed) ytReadyRef.current = true;
          },
          onError: () => {
            if (!disposed) ytReadyRef.current = false;
          },
          onStateChange: () => {},
        },
      });
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        initPlayer();
      };
      if (
        !document.querySelector(
          'script[src="https://www.youtube.com/iframe_api"]',
        )
      ) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(script);
      }
    }

    return () => {
      disposed = true;
      ytReadyRef.current = false;
      ytPlayerRef.current?.destroy();
      ytPlayerRef.current = null;
    };
  }, [selectedMap?.youtubeVideoId]);

  const currentMediaTimeMs = () => {
    let timeMs = Math.round(performance.now() - recStartRef.current);
    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        const ytMs = Math.round(ytPlayerRef.current.getCurrentTime() * 1000);
        if (ytMs > 0) timeMs = ytMs;
      } catch {
        /* Fallback to local timer. */
      }
    }
    return Math.max(0, timeMs);
  };

  // Live Tap & Hold recorder
  useEffect(() => {
    if (!recording) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const key = normalizeKey(event.key);
      const lane = activeKeys.indexOf(key);
      if (lane < 0) return;
      event.preventDefault();
      if (!activeHoldsRef.current.has(lane)) {
        activeHoldsRef.current.set(lane, currentMediaTimeMs());
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = normalizeKey(event.key);
      const lane = activeKeys.indexOf(key);
      if (lane < 0) return;
      const startMs = activeHoldsRef.current.get(lane);
      if (startMs === undefined) return;
      activeHoldsRef.current.delete(lane);
      const heldMs = Math.max(0, currentMediaTimeMs() - startMs);
      recordedRef.current.push({
        timeMs: startMs,
        lane,
        durationMs: heldMs >= 200 ? heldMs : 0,
      });
      setRecordedCount(recordedRef.current.length);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [recording, activeKeys]);

  // 4-Beat Spacebar Calibrator
  useEffect(() => {
    if (!calibrating) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      event.preventDefault();
      const t = currentMediaTimeMs();
      setCalTaps((prev) => {
        const next = [...prev, t];
        if (next.length >= 4) {
          const gaps = [
            next[1] - next[0],
            next[2] - next[1],
            next[3] - next[2],
          ].filter((g) => g > 120 && g < 2000);
          const avgGap =
            gaps.length > 0
              ? gaps.reduce((a, b) => a + b, 0) / gaps.length
              : 500;
          const detectedBpm = Math.max(
            40,
            Math.min(300, Math.round(60000 / avgGap)),
          );
          const firstBeatMs = next[0];
          const targetDuration = selectedMap?.durationMs ?? durationSec * 1000;
          const notes = generateBpmChart(
            detectedBpm,
            targetDuration,
            difficulty,
            keyCount,
            firstBeatMs,
          );
          setNotesText(JSON.stringify(notes, null, 2));
          setCalibrating(false);
          if (ytReadyRef.current && ytPlayerRef.current) {
            try {
              ytPlayerRef.current.pauseVideo();
            } catch {
              /* Ignore pause errors. */
            }
          }
          setNotice(
            `Calibrated! First beat at ${firstBeatMs}ms, ${detectedBpm} BPM -> generated ${notes.length} synced notes.`,
          );
          return [];
        }
        return next;
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [calibrating, selectedMap, durationSec, difficulty, keyCount]);

  async function handleCreateBeatmap(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await beatmapsApi.create({
        title: title.trim(),
        artist: artist.trim(),
        bpm: Number(bpm),
        durationMs: Math.max(5000, Math.round(Number(durationSec) * 1000)),
        sourceType,
        ...(sourceType === "YOUTUBE"
          ? { youtubeVideoId: extractYoutubeId(youtubeInput) }
          : {}),
      });

      if (audioFile || coverFile) {
        await beatmapsApi.uploadMedia(created.id, {
          ...(audioFile ? { audio: audioFile } : {}),
          ...(coverFile ? { cover: coverFile } : {}),
        });
      }

      setTitle("");
      setArtist("");
      setYoutubeInput("");
      setAudioFile(null);
      setCoverFile(null);
      setSelectedId(created.id);
      setNotice(
        `Beatmap "${created.title}" created. Add a chart on the right page.`,
      );
      await loadMyMaps();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create beatmap.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadMedia() {
    if (!selectedMap || (!audioFile && !coverFile)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await beatmapsApi.uploadMedia(selectedMap.id, {
        ...(audioFile ? { audio: audioFile } : {}),
        ...(coverFile ? { cover: coverFile } : {}),
      });
      setAudioFile(null);
      setCoverFile(null);
      setNotice("Media files uploaded.");
      await loadMyMaps();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  function handleGenerateBpm() {
    const targetBpm = selectedMap?.bpm ?? bpm;
    const targetDuration = selectedMap?.durationMs ?? durationSec * 1000;
    const notes = generateBpmChart(
      targetBpm,
      targetDuration,
      difficulty,
      keyCount,
    );
    setNotesText(JSON.stringify(notes, null, 2));
    setError("");
    setNotice(
      `Generated ${notes.length} ${difficulty} (${keyCount}-key) notes at ${targetBpm} BPM.`,
    );
  }

  function handleStartCalibrate() {
    if (calibrating) {
      setCalibrating(false);
      setCalTaps([]);
      return;
    }
    setRecording(false);
    setCalTaps([]);
    recStartRef.current = performance.now();
    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.seekTo(0, true);
        ytPlayerRef.current.playVideo();
      } catch {
        /* Ignore player startup errors. */
      }
    }
    setCalibrating(true);
    setError("");
    setNotice(
      "Listening: tap SPACEBAR 4 times on the beat (1 - 2 - 3 - 4) when the music starts.",
    );
  }

  async function handleDetectFromAudio(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    setNotice("Analyzing audio waveform for beats...");
    try {
      const notes = await detectBeatsFromAudioFile(file, difficulty, keyCount);
      if (notes.length === 0) {
        throw new Error("No clear beat peaks detected in this audio file.");
      }
      setNotesText(JSON.stringify(notes, null, 2));
      setNotice(
        `Detected ${notes.length} beat-synced notes from "${file.name}". Click Save chart to keep them.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not analyze audio file.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleNudgeNotes(deltaMs: number) {
    setError("");
    try {
      const parsed = JSON.parse(notesText);
      const rawNotes = Array.isArray(parsed) ? parsed : parsed?.notes;
      if (!Array.isArray(rawNotes) || rawNotes.length === 0) {
        throw new Error("No notes in the JSON box to shift.");
      }
      const shifted = rawNotes.map((n: any) => ({
        timeMs: Math.max(0, Math.round(Number(n.timeMs ?? n.time ?? 0) + deltaMs)),
        lane: Number(n.lane ?? 0),
        durationMs: Math.max(0, Math.round(Number(n.durationMs ?? 0))),
      }));
      setNotesText(JSON.stringify(shifted, null, 2));
      setNotice(
        `Shifted ${shifted.length} notes by ${deltaMs > 0 ? `+${deltaMs}` : deltaMs}ms. Click Save chart to apply.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid chart JSON.");
    }
  }

  function handleToggleRecord() {
    if (!recording) {
      setCalibrating(false);
      recordedRef.current = [];
      activeHoldsRef.current.clear();
      setRecordedCount(0);
      recStartRef.current = performance.now();
      if (ytReadyRef.current && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.seekTo(0, true);
          ytPlayerRef.current.playVideo();
        } catch {
          /* Ignore player startup errors. */
        }
      }
      setRecording(true);
      setNotice(
        `Recording live taps & holds. Tap for normal notes, hold >= 0.2s for long notes (${activeKeys.map(keyLabel).join(" ")}).`,
      );
    } else {
      const stopMs = currentMediaTimeMs();
      for (const [lane, startMs] of activeHoldsRef.current.entries()) {
        const heldMs = Math.max(0, stopMs - startMs);
        recordedRef.current.push({
          timeMs: startMs,
          lane,
          durationMs: heldMs >= 200 ? heldMs : 0,
        });
      }
      activeHoldsRef.current.clear();
      recordedRef.current.sort((a, b) => a.timeMs - b.timeMs);
      setRecording(false);
      if (ytReadyRef.current && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          /* Ignore pause errors. */
        }
      }
      if (recordedRef.current.length > 0) {
        const holds = recordedRef.current.filter(
          (n) => n.durationMs > 0,
        ).length;
        setNotesText(JSON.stringify(recordedRef.current, null, 2));
        setNotice(
          `Captured ${recordedRef.current.length} notes (${holds} long hold notes).`,
        );
      } else {
        setNotice("Recording stopped with 0 notes captured.");
      }
    }
  }

  async function handleSaveChart(e: FormEvent) {
    e.preventDefault();
    if (!selectedMap) {
      setError("Select or create a beatmap first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!notesText.trim()) {
        throw new Error(
          "No notes in the JSON box yet. Use 4-Beat Calibrate, Auto-detect Audio, or Tap-to-Chart first.",
        );
      }
      const parsed = JSON.parse(notesText);
      const rawNotes = Array.isArray(parsed) ? parsed : parsed?.notes;
      if (!Array.isArray(rawNotes) || rawNotes.length === 0) {
        throw new Error("Chart JSON must be a non-empty array of notes.");
      }
      const normalized: ChartNote[] = rawNotes.map((n: any) => ({
        timeMs: Math.max(0, Math.round(Number(n.timeMs ?? n.time ?? 0))),
        lane: Number(n.lane ?? 0),
        durationMs: Math.max(0, Math.round(Number(n.durationMs ?? 0))),
      }));

      await beatmapsApi.addChart(selectedMap.id, {
        difficulty,
        bandPart: effectiveBandPart,
        keyCount,
        notes: normalized,
      });
      setNotice(
        selectedMap.isBandMap
          ? `Saved ${difficulty} ${effectiveBandPart} chart (${normalized.length} notes) to "${selectedMap.title}".`
          : `Saved ${difficulty} chart (${normalized.length} notes) to "${selectedMap.title}".`,
      );
      await loadMyMaps();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save chart.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRankSelected() {
    if (!selectedMap) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await beatmapsApi.updateStatus(selectedMap.id, "RANKED");
      setNotice(`"${selectedMap.title}" is now RANKED.`);
      await loadMyMaps();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rank beatmap.");
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <Notebook
        onHome={onHome}
        homeLabel="Menu"
        left={
          <>
            <PageHead title="Beatmap studio" note="Sign in required" />
            <p>
              Sign in to create songs, upload audio, or tap YouTube charts.
            </p>
            <div className="nb-row">
              <button className="nb-btn nb-pink" onClick={onSignIn}>
                Sign in
              </button>
              <button className="nb-btn" onClick={onHome}>
                Back to menu
              </button>
            </div>
          </>
        }
        right={
          <>
            <PageHead title="Studio tools" note="4K & 8K charts" />
            <p>
              Author beatmaps from local audio files or embeddable YouTube
              videos, calibrate with 4 beats, auto-detect audio onsets, or
              record live taps and holds.
            </p>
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
          <PageHead title="Beatmap studio" note={`${myMaps.length} maps`} />
          {error && (
            <div className="nb-msg" role="alert">
              {error}
            </div>
          )}
          {notice && <div className="nb-msg nb-ok">{notice}</div>}

          <h2>Create new song</h2>
          <form
            className="nb-list"
            style={{ gap: 8 }}
            onSubmit={handleCreateBeatmap}
          >
            <input
              className="nb-field"
              placeholder="Song title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <input
              className="nb-field"
              placeholder="Artist"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              required
            />
            <div className="nb-row">
              <input
                className="nb-field"
                type="number"
                min={30}
                max={400}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                aria-label="BPM"
                placeholder="BPM"
              />
              <input
                className="nb-field"
                type="number"
                min={5}
                max={600}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                aria-label="Duration in seconds"
                placeholder="Seconds"
              />
              <select
                className="nb-field"
                value={sourceType}
                onChange={(e) =>
                  setSourceType(e.target.value as AudioSourceType)
                }
                aria-label="Audio source"
              >
                <option value="YOUTUBE">YouTube video</option>
                <option value="UPLOAD">Upload audio</option>
              </select>
            </div>

            {sourceType === "YOUTUBE" && (
              <input
                className="nb-field"
                placeholder="YouTube URL or 11-char video ID"
                value={youtubeInput}
                onChange={(e) => setYoutubeInput(e.target.value)}
                required
              />
            )}

            <div className="nb-row">
              {sourceType === "UPLOAD" && (
                <label className="nb-btn nb-sky">
                  {audioFile ? audioFile.name : "Audio (.mp3/.ogg/.wav)"}
                  <input
                    type="file"
                    accept=".mp3,.ogg,.wav"
                    hidden
                    onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}
              <label className="nb-btn nb-yellow">
                {coverFile ? coverFile.name : "Cover (.png/.jpg/.webp)"}
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  hidden
                  onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <button className="nb-btn nb-pink" type="submit" disabled={busy}>
              {busy ? "Saving..." : "Create beatmap"}
            </button>
          </form>

          <h2>Your beatmaps</h2>
          {loadingMaps ? (
            <p>Loading your maps...</p>
          ) : myMaps.length === 0 ? (
            <p>No beatmaps yet. Create one above.</p>
          ) : (
            <>
              <select
                className="nb-field"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                aria-label="Select beatmap"
              >
                {myMaps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} — {m.artist}
                  </option>
                ))}
              </select>
              {selectedMap && (
                <div className="nb-row">
                  <button
                    type="button"
                    className="nb-btn nb-sky"
                    disabled={busy || (!audioFile && !coverFile)}
                    onClick={() => void handleUploadMedia()}
                  >
                    Attach selected media
                  </button>
                  {(user.role === "ADMIN" ||
                    user.role === "VERIFIED_CREATOR") &&
                    selectedMap.status !== "RANKED" && (
                      <button
                        type="button"
                        className="nb-btn nb-mint"
                        disabled={busy}
                        onClick={() => void handleRankSelected()}
                      >
                        Mark RANKED
                      </button>
                    )}
                </div>
              )}
            </>
          )}
        </>
      }
      right={
        <>
          <PageHead
            title="Chart author"
            note={
              selectedMap
                ? `${selectedMap.title} · ${selectedMap.artist}`
                : "Pick a song"
            }
          />
          <form
            className="nb-list"
            style={{ gap: 8 }}
            onSubmit={handleSaveChart}
          >
            <div className="nb-row">
              <select
                className="nb-field"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                aria-label="Difficulty"
              >
                <option value="EASY">EASY (4 keys)</option>
                <option value="MEDIUM">MEDIUM (4 keys)</option>
                <option value="HARD">HARD (8 keys)</option>
              </select>
              {selectedMap?.isBandMap && (
                <select
                  className="nb-field"
                  value={bandPart}
                  onChange={(e) => setBandPart(e.target.value as BandPart)}
                  aria-label="Band part"
                >
                  <option value="LEAD">LEAD</option>
                  <option value="GUITAR">GUITAR</option>
                  <option value="BASS">BASS</option>
                  <option value="DRUMS">DRUMS</option>
                </select>
              )}
            </div>

            <div className="nb-row">
              <button
                type="button"
                className={calibrating ? "nb-btn nb-pink" : "nb-btn nb-mint"}
                onClick={handleStartCalibrate}
              >
                {calibrating
                  ? `Tap SPACE (${calTaps.length}/4)`
                  : "4-Beat Calibrate"}
              </button>
              <label className="nb-btn nb-sky">
                Detect from Audio
                <input
                  type="file"
                  accept=".mp3,.ogg,.wav"
                  hidden
                  onChange={(e) => {
                    void handleDetectFromAudio(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                className={recording ? "nb-btn nb-pink" : "nb-btn nb-yellow"}
                onClick={handleToggleRecord}
              >
                {recording
                  ? `Stop (${recordedCount})`
                  : "Tap-to-Chart"}
              </button>
            </div>

            <div className="nb-row">
              <button
                type="button"
                className="nb-btn"
                onClick={() => handleNudgeNotes(-50)}
              >
                Nudge -50ms
              </button>
              <button
                type="button"
                className="nb-btn"
                onClick={() => handleNudgeNotes(50)}
              >
                Nudge +50ms
              </button>
              <button
                type="button"
                className="nb-btn nb-lilac"
                onClick={handleGenerateBpm}
              >
                BPM Grid
              </button>
            </div>

            {selectedMap?.youtubeVideoId && (
              <div ref={ytMountRef} aria-label="YouTube preview player" />
            )}

            <p>
              Keys ({keyCount}K):{" "}
              <strong>{activeKeys.map(keyLabel).join(" · ")}</strong>
            </p>

            <textarea
              className="nb-field"
              rows={8}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              aria-label="Chart notes JSON"
              style={{ fontFamily: "monospace", fontSize: 12 }}
            />

            {error && (
              <div className="nb-msg" role="alert">
                {error}
              </div>
            )}
            {notice && <div className="nb-msg nb-ok">{notice}</div>}

            <button
              className="nb-btn nb-pink"
              type="submit"
              disabled={busy || !selectedMap}
            >
              {busy ? "Saving chart..." : "Save chart to beatmap"}
            </button>
          </form>
        </>
      }
    />
  );
}

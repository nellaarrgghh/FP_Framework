import { useEffect, useRef, useState, type CSSProperties } from "react";
import { API_BASE_URL, beatmapsApi, gameplayApi } from "./api/client";
import type {
  BandPart,
  Beatmap,
  BeatmapChart,
  Difficulty,
  LeaderboardEntry,
  UserSummary,
} from "./types/api.types";
import "./library.css";

type Props = {
  user: UserSummary | null;
  sessionReady: boolean;
  guest: boolean;
  active: boolean;
  onSignIn: () => void;
  onMenu: () => void;
  onProfile: () => void;
  onSignOut: () => void;
  onPlay: (map: Beatmap, chart: BeatmapChart) => void;
};
type Tab = "all" | "ranked" | "band" | "favorites";
const difficulties: Difficulty[] = ["EASY", "MEDIUM", "HARD"];
const parts: BandPart[] = ["LEAD", "GUITAR", "BASS", "DRUMS"];
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const duration = (ms: number) =>
  `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
// ponytail: level = notes per second x 2, derived from chart density; add a
// stored level column on BeatmapChart if mappers need to hand-rate charts.
function level(map: Beatmap, d: Difficulty) {
  const charts = map.charts?.filter((c) => c.difficulty === d) ?? [];
  if (!charts.length || !map.durationMs) return null;
  const notes = Math.max(...charts.map((c) => c.noteCount));
  return Math.min(15, Math.max(1, Math.round((notes / map.durationMs) * 2000)));
}
function artIndex(id: string) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 12;
}
function mediaUrl(path: string) {
  return /^https?:\/\//i.test(path)
    ? path
    : `${API_BASE_URL}/${path.replace(/^\/+/, "")}`;
}
function Cover({ map }: { map: Beatmap }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [map.id, map.coverFilePath]);
  const real = !!map.coverFilePath && !failed;
  return (
    <div className={"bf-cover " + (real ? "bf-cover-real" : "bf-cover-pixel")}>
      <img
        src={
          real
            ? mediaUrl(map.coverFilePath!)
            : `/art/covers/${artIndex(map.id)}.png`
        }
        alt=""
        onError={() => setFailed(true)}
      />
    </div>
  );
}
function readFavorites(user: UserSummary | null): string[] {
  if (!user) return [];
  try {
    return JSON.parse(
      localStorage.getItem(`bf-favorites-${user.id}`) || "[]",
    ) as string[];
  } catch {
    return [];
  }
}
export default function Library({
  user,
  sessionReady,
  guest,
  active,
  onSignIn,
  onMenu,
  onProfile,
  onSignOut,
  onPlay,
}: Props) {
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"newest" | "bpm">("newest");
  const [difficultyFilter, setDifficultyFilter] = useState<Difficulty | "">("");
  const [page, setPage] = useState(1);
  const [maps, setMaps] = useState<Beatmap[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Beatmap | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>("MEDIUM");
  const [part, setPart] = useState<BandPart>("LEAD");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [retry, setRetry] = useState(0);
  const [favorites, setFavorites] = useState<string[]>(() =>
    readFavorites(user),
  );
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const [board, setBoard] = useState(false);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [boardError, setBoardError] = useState("");
  const [boardLoading, setBoardLoading] = useState(false);
  const [phoneDetail, setPhoneDetail] = useState(false);
  const [phoneTool, setPhoneTool] = useState<"" | "search" | "filters">("");
  const searchRef = useRef<HTMLInputElement>(null);
  const limit = 12;
  useEffect(() => {
    if (active) setRetry((n) => n + 1);
  }, [active]);
  useEffect(() => {
    setFavorites(readFavorites(user));
    setMenu(false);
    if (!user) setTab((t) => (t === "favorites" ? "all" : t));
  }, [user?.id]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    const fetchMaps = async () => {
      if (tab === "favorites") {
        const all = await Promise.all(
          favorites.map((id) => beatmapsApi.getById(id).catch(() => null)),
        );
        const filtered = all.filter(
          (m): m is Beatmap =>
            !!m &&
            `${m.title} ${m.artist}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (!difficultyFilter ||
              !!m.charts?.some((c) => c.difficulty === difficultyFilter)),
        );
        if (sort === "bpm") filtered.sort((a, b) => b.bpm - a.bpm);
        return {
          data: filtered.slice((page - 1) * limit, page * limit),
          total: filtered.length,
        };
      }
      const res = await beatmapsApi.list({
        search: query || undefined,
        sortBy: sort,
        difficulty: difficultyFilter || undefined,
        status: tab === "ranked" ? "RANKED" : undefined,
        isBandMap: tab === "band" ? "true" : undefined,
        page,
        limit,
      });
      return { data: res.data, total: res.meta.total };
    };
    void fetchMaps()
      .then((res) => {
        if (!live) return;
        setMaps(res.data);
        setTotal(res.total);
        setSelected((old) =>
          res.data.some((m) => m.id === old) ? old : (res.data[0]?.id ?? null),
        );
      })
      .catch(() => {
        if (live) {
          setMaps([]);
          setTotal(0);
          setSelected(null);
          setError(
            "Could not load the songbook. Check the API connection and try again.",
          );
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [tab, query, sort, difficultyFilter, page, favorites, retry]);
  useEffect(() => {
    let live = true;
    setBoard(false);
    setDetail(null);
    setDetailError("");
    if (!selected) return;
    setDetailLoading(true);
    void beatmapsApi
      .getById(selected)
      .then((map) => {
        if (!live) return;
        setDetail(map);
        const candidates = map.charts ?? [];
        const preferred = difficultyFilter || "MEDIUM";
        const chart =
          candidates.find(
            (c) => c.difficulty === preferred && c.bandPart === "LEAD",
          ) ??
          candidates.find((c) => c.difficulty === preferred) ??
          candidates.find((c) => c.bandPart === "LEAD") ??
          candidates[0];
        if (chart) {
          setDifficulty(chart.difficulty);
          setPart(chart.bandPart);
        }
      })
      .catch(() => {
        if (live)
          setDetailError("Could not load this song. Select it again or retry.");
      })
      .finally(() => {
        if (live) setDetailLoading(false);
      });
    return () => {
      live = false;
    };
  }, [selected, retry, difficultyFilter]);
  const charts = detail?.charts ?? [];
  const chart = charts.find(
    (c) => c.difficulty === difficulty && c.bandPart === part,
  );
  useEffect(() => {
    if (!board || !detail || !chart) return;
    let live = true;
    setEntries([]);
    setBoardError("");
    setBoardLoading(true);
    void gameplayApi
      .getLeaderboard(detail.id, { difficulty, bandPart: part })
      .then((res) => {
        if (live) setEntries(res);
      })
      .catch(() => {
        if (live) setBoardError("Could not load the leaderboard.");
      })
      .finally(() => {
        if (live) setBoardLoading(false);
      });
    return () => {
      live = false;
    };
  }, [board, detail, chart, difficulty, part]);
  function favorite() {
    if (!user || !selected) return;
    setFavorites((old) => {
      const next = old.includes(selected)
        ? old.filter((id) => id !== selected)
        : [...old, selected];
      try {
        localStorage.setItem(`bf-favorites-${user.id}`, JSON.stringify(next));
      } catch {
        /* Storage unavailable. */
      }
      return next;
    });
  }
  function chooseDifficulty(d: Difficulty) {
    const available = charts.filter((c) => c.difficulty === d);
    if (!available.length) return;
    setDifficulty(d);
    setPart(
      (available.find((c) => c.bandPart === part) ?? available[0]).bandPart,
    );
    setBoard(false);
  }
  function move(delta: number) {
    const i = maps.findIndex((m) => m.id === selected);
    if (maps.length)
      setSelected(maps[(i + delta + maps.length) % maps.length].id);
  }
  function changeTab(next: Tab) {
    if (next === "favorites" && !user) {
      onSignIn();
      return;
    }
    setTab(next);
    setPage(1);
    setPhoneDetail(false);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!active) return;
      if (e.key === "Escape") {
        setMenu(false);
        setHelp(false);
        setBoard(false);
        setPhoneDetail(false);
        return;
      }
      const target = e.target as HTMLElement;
      if (
        target.closest("input,select,textarea") ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        menu ||
        help ||
        board
      )
        return;
      if (e.key === "Enter" && target.closest("button:not(.bf-song),a")) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        move(e.key === "ArrowDown" ? 1 : -1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const available = difficulties.filter((d) =>
          charts.some((c) => c.difficulty === d),
        );
        if (available.length)
          chooseDifficulty(
            available[
              (available.indexOf(difficulty) +
                (e.key === "ArrowRight" ? 1 : -1) +
                available.length) %
                available.length
            ],
          );
      } else if (
        e.key === "Enter" &&
        sessionReady &&
        detail &&
        chart?.notes?.length
      ) {
        e.preventDefault();
        onPlay(detail, chart);
      } else if (e.key.toLowerCase() === "h") favorite();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const selectedIndex = maps.findIndex((m) => m.id === selected);
  function randomSong() {
    if (maps.length < 2) return;
    let next = selectedIndex;
    while (next === selectedIndex) next = Math.floor(Math.random() * maps.length);
    setSelected(maps[next].id);
    document
      .querySelectorAll(".bf-song")
      [next]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="bf-library">
      <header className="bf-top">
        <a
          className="bf-brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            changeTab("all");
            setSearch("");
            setPhoneDetail(false);
          }}
        >
          <img src="/art/brand-cat.png" alt="" />
          <span>
            Beat<span>Forge</span>
          </span>
        </a>
        <div className="bf-top-actions">
          <label
            className={"bf-search" + (phoneTool === "search" ? " bf-open" : "")}
          >
            <img src="/art/icon-search.png" alt="" />
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPhoneDetail(false);
              }}
              placeholder="Search songs"
              aria-label="Search songs"
            />
            <kbd>/</kbd>
          </label>
          <button className="bf-account bf-menu-btn" onClick={onMenu}>
            <img className="bf-menu-icon" src="/art/icon-menu.png" alt="" />
            Menu
          </button>
          <div className="bf-phone-tools">
            <button
              className="bf-icon-btn"
              aria-label="Search songs"
              aria-pressed={phoneTool === "search"}
              onClick={() => {
                const open = phoneTool !== "search";
                setPhoneTool(open ? "search" : "");
                if (open) window.setTimeout(() => searchRef.current?.focus());
              }}
            >
              <img src="/art/icon-search.png" alt="" />
            </button>
            <button
              className="bf-icon-btn bf-icon-filter"
              aria-label="Filters"
              aria-pressed={phoneTool === "filters"}
              onClick={() =>
                setPhoneTool(phoneTool === "filters" ? "" : "filters")
              }
            >
              <img src="/art/icon-sliders-horizontal.png" alt="" />
            </button>
          </div>
          {user ? (
            <div className="bf-menu-wrap">
              <button
                className="bf-account"
                onClick={() => setMenu(!menu)}
                aria-expanded={menu}
              >
                <img src="/art/cat-0.png" alt="" />
                <span>
                  {user.username} <small>LV. {user.level}</small>
                </span>
              </button>
              {menu && (
                <div className="bf-menu">
                  <button onClick={onProfile}>My profile</button>
                  <button onClick={onSignOut}>Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <>
              {guest && (
                <span className="bf-guest">Guest · Scores not saved</span>
              )}
              <button
                className="bf-account"
                onClick={onSignIn}
                disabled={!sessionReady}
              >
                {guest ? (
                  <>
                    <img
                      className="bf-menu-icon"
                      src="/art/icon-menu.png"
                      alt=""
                    />
                    <span aria-label="Sign in, playing as guest">Guest</span>
                  </>
                ) : (
                  <>
                    <img src="/art/cat-0.png" alt="" /> Sign in
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </header>
      <main className={"bf-book " + (phoneDetail ? "bf-phone-detail" : "")}>
        <aside className="bf-detail">
          <button
            className="bf-phone-back"
            onClick={() => setPhoneDetail(false)}
          >
            ← Songbook
          </button>
          {detailLoading ? (
            <p className="bf-state">Opening song…</p>
          ) : detailError ? (
            <div className="bf-state">
              {detailError}{" "}
              <button onClick={() => setRetry(retry + 1)}>Retry</button>
            </div>
          ) : detail ? (
            <>
              <div className="bf-art-wrap">
                <Cover map={detail} />
                <span className="bf-key-badge">
                  {chart
                    ? `${chart.difficulty === "HARD" && chart.keyCount < 8 ? "8 (adapted)" : chart.keyCount} keys`
                    : "No chart"}
                </span>
                {!guest && (
                  <button
                    className="bf-heart"
                    aria-label={
                      favorites.includes(detail.id)
                        ? "Remove favorite"
                        : "Add favorite"
                    }
                    title={
                      user ? "Toggle favorite" : "Sign in to save favorites"
                    }
                    onClick={() => (user ? favorite() : onSignIn())}
                  >
                    <img src="/art/icon-heart.png" alt="" />
                    {favorites.includes(detail.id) ? " Saved" : ""}
                  </button>
                )}
              </div>
              <h1>{detail.title}</h1>
              <div className="bf-subtitle">
                <strong>{detail.artist}</strong>
                <span>
                  {detail.bpm} BPM · {duration(detail.durationMs)}
                </span>
              </div>
              <div className="bf-diffs" aria-label="Difficulty">
                {difficulties.map((d) => (
                  <button
                    key={d}
                    className={"bf-diff bf-" + d.toLowerCase()}
                    disabled={!charts.some((c) => c.difficulty === d)}
                    aria-pressed={difficulty === d}
                    onClick={() => chooseDifficulty(d)}
                  >
                    <img
                      src={`/art/cat-${difficulties.indexOf(d)}.png`}
                      alt=""
                    />
                    {label(d)}
                  </button>
                ))}
              </div>
              {detail.isBandMap && (
                <label className="bf-part">
                  Band part{" "}
                  <select
                    value={part}
                    onChange={(e) => {
                      setPart(e.target.value as BandPart);
                      setBoard(false);
                    }}
                  >
                    {parts
                      .filter((p) =>
                        charts.some(
                          (c) =>
                            c.difficulty === difficulty && c.bandPart === p,
                        ),
                      )
                      .map((p) => (
                        <option key={p} value={p}>
                          {label(p)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="bf-record">
                <div>
                  <small>Chart notes</small>
                  <strong>{chart?.noteCount.toLocaleString() ?? "—"}</strong>
                </div>
                <button onClick={() => setBoard(true)} disabled={!chart}>
                  Leaderboard
                </button>
              </div>
              <p className="bf-mapper">
                Mapped by{" "}
                <strong>{detail.creator?.username ?? "Unknown creator"}</strong>{" "}
                <span>· {label(detail.status)}</span>
              </p>
              <button
                className="bf-play"
                disabled={!sessionReady || !chart || !chart.notes?.length}
                onClick={() => chart && onPlay(detail, chart)}
              >
                ▶ &nbsp; Play solo <kbd>Enter</kbd>
              </button>
              {guest && (
                <p className="bf-note">
                  Guest play does not save scores or award XP.
                </p>
              )}
              {!chart && (
                <p className="bf-note">
                  This song has no chart for the selected difficulty.
                </p>
              )}
            </>
          ) : (
            <div className="bf-state">
              <img src="/art/cat-book-0.png" alt="" />
              <h2>Song details</h2>
              <p>Select a song to open its chart.</p>
            </div>
          )}
        </aside>
        <div className="bf-binding" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <section className="bf-list-page" aria-label="Song library">
          <div className="bf-tabs">
            {(
              [
                ["all", "All songs"],
                ["ranked", "Ranked"],
                ["band", "Band maps"],
                ...(!guest ? [["favorites", "Favorites"] as const] : []),
              ] as const
            ).map(([key, name]) => (
              <button
                key={key}
                className={"bf-tab bf-tab-" + key}
                aria-pressed={tab === key}
                onClick={() => changeTab(key)}
              >
                {name}
              </button>
            ))}
            <button
              className="bf-sort"
              aria-label={sort === "bpm" ? "Sorted by BPM" : "Sorted by newest"}
              title={sort === "bpm" ? "Sorted by BPM" : "Sorted by newest"}
              data-sort={sort}
              onClick={() => {
                setSort(sort === "bpm" ? "newest" : "bpm");
                setPage(1);
              }}
            >
              <img src="/art/icon-arrow-down-wide-narrow.png" alt="" />
            </button>
          </div>
          <div
            className={
              "bf-list-tools" + (phoneTool === "filters" ? " bf-open" : "")
            }
          >
            <span>
              {total} {total === 1 ? "song" : "songs"}
            </span>
            <label>
              Difficulty{" "}
              <select
                value={difficultyFilter}
                onChange={(e) => {
                  setDifficultyFilter(e.target.value as Difficulty | "");
                  setPage(1);
                }}
              >
                <option value="">Any</option>
                {difficulties.map((d) => (
                  <option key={d} value={d}>
                    {label(d)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sort{" "}
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as "newest" | "bpm");
                  setPage(1);
                }}
              >
                <option value="newest">Newest</option>
                <option value="bpm">BPM</option>
              </select>
            </label>
          </div>
          {loading ? (
            <p className="bf-state" role="status">
              Loading songbook…
            </p>
          ) : error ? (
            <div className="bf-state" role="alert">
              <p>{error}</p>
              <button onClick={() => setRetry(retry + 1)}>
                Retry connection
              </button>
            </div>
          ) : !maps.length ? (
            <div className="bf-state">
              <img src="/art/cat-book-1.png" alt="" />
              <h2>No songs found</h2>
              <p>
                {tab === "favorites"
                  ? "Save songs with the heart button to see them here."
                  : "Try another search or filter."}
              </p>
              <button
                onClick={() => {
                  setSearch("");
                  setDifficultyFilter("");
                  changeTab("all");
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
            <div className="bf-cols" aria-hidden="true">
              <span>
                Song&nbsp; {pad(selectedIndex + 1 + (page - 1) * limit)}
                &nbsp;/&nbsp; {pad(total)}
              </span>
              <span>BPM</span>
              <span>{label(difficulty)} Lv.</span>
            </div>
            <div
              className="bf-song-list"
              key={`${tab}-${page}-${query}-${sort}-${difficultyFilter}`}
            >
              {maps.map((map, i) => (
                <button
                  key={map.id}
                  className={
                    "bf-song " + (selected === map.id ? "bf-selected" : "")
                  }
                  aria-pressed={selected === map.id}
                  style={{ "--i": i } as CSSProperties}
                  onClick={() => {
                    setSelected(map.id);
                    setPhoneDetail(true);
                  }}
                >
                  <img src={`/art/cat-${artIndex(map.id)}.png`} alt="" />
                  <span className="bf-song-name">
                    <strong>{map.title}</strong>
                    <small>{map.artist}</small>
                  </span>
                  <span className="bf-song-bpm">
                    {map.bpm} <small>BPM</small>
                  </span>
                  <span
                    className="bf-song-level"
                    aria-label={`${label(difficulty)} level`}
                  >
                    {level(map, difficulty) ?? "–"}
                  </span>
                </button>
              ))}
            </div>
            </>
          )}
          {!loading &&
            !error &&
            maps.length > 0 &&
            maps.length < 5 &&
            pageCount === 1 && (
              <div className="bf-collection-end" aria-hidden="true">
                <img src="/art/cat-book-5.png" alt="" />
                <span>End of collection</span>
              </div>
            )}
          {!loading && !error && pageCount > 1 && (
            <div className="bf-pages">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ‹ Previous
              </button>
              <span>
                {page} / {pageCount}
              </span>
              <button
                disabled={page >= pageCount}
                onClick={() => setPage(page + 1)}
              >
                Next ›
              </button>
            </div>
          )}
        </section>
      </main>
      <footer className="bf-foot">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> Song &nbsp; <kbd>←</kbd> <kbd>→</kbd>{" "}
          Difficulty
        </span>
        <button className="bf-phone-menu" onClick={onMenu}>
          <img className="bf-menu-icon" src="/art/icon-menu.png" alt="" />
          Menu
        </button>
        <button className="bf-random" onClick={randomSong}>
          Random
        </button>
        <button className="bf-help" onClick={() => setHelp(true)}>
          Help
        </button>
        <button
          className="bf-select"
          disabled={!selected}
          onClick={() => setPhoneDetail(true)}
        >
          Select track →
        </button>
      </footer>
      {(help || board) && (
        <div
          className="bf-overlay"
          onClick={() => {
            setHelp(false);
            setBoard(false);
          }}
        >
          <section
            className="bf-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={help ? "Songbook help" : "Leaderboard"}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="bf-close"
              onClick={() => {
                setHelp(false);
                setBoard(false);
              }}
              aria-label="Close"
            >
              ×
            </button>
            {help ? (
              <>
                <h2>Songbook controls</h2>
                <p>
                  Use ↑ and ↓ to select a song, and ← and → to change
                  difficulty. Press Enter to play, / to search, or H to save a
                  favorite when signed in.
                </p>
                <p>Guests can play without saving scores.</p>
              </>
            ) : (
              <>
                <h2>Leaderboard</h2>
                <p>
                  {detail?.title} · {label(difficulty)} · {label(part)}
                </p>
                {boardLoading ? (
                  <p role="status">Loading leaderboard…</p>
                ) : boardError ? (
                  <p role="alert">{boardError}</p>
                ) : entries.length ? (
                  <ol>
                    {entries.map((e) => (
                      <li key={e.id}>
                        {e.user.username}{" "}
                        <strong>{e.totalScore.toLocaleString()}</strong>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>No scores recorded for this chart yet.</p>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

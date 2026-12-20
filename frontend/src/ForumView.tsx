import { useEffect, useState, type FormEvent } from "react";
import { forumApi } from "./api/client";
import { Notebook, PageHead } from "./Notebook";
import type {
  ForumCategory,
  ForumComment,
  ForumThread,
  PaginatedResponse,
  UserSummary,
} from "./types/api.types";

type Props = {
  user: UserSummary | null;
  onHome: () => void;
  onSignIn: () => void;
};

type ThreadDetail = ForumThread & { comments: PaginatedResponse<ForumComment> };

const CATEGORIES: Array<{ value: "" | ForumCategory; label: string }> = [
  { value: "", label: "All categories" },
  { value: "GENERAL", label: "General" },
  { value: "BEATMAP_SHOWCASE", label: "Beatmap Showcase" },
  { value: "BAND_RECRUITMENT", label: "Band Recruitment" },
  { value: "HELP", label: "Help" },
];

export default function ForumView({ user, onHome, onSignIn }: Props) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"" | ForumCategory>("");
  const [page, setPage] = useState(1);
  const [threads, setThreads] = useState<PaginatedResponse<ForumThread> | null>(
    null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ThreadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newCategory, setNewCategory] = useState<ForumCategory>("GENERAL");
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);

  const isStaff = user?.role === "MODERATOR" || user?.role === "ADMIN";

  async function loadThreads(targetPage = page) {
    setLoading(true);
    setError("");
    try {
      const res = await forumApi.listThreads({
        search: search.trim() || undefined,
        category: category || undefined,
        page: targetPage,
        limit: 6,
      });
      setThreads(res);
      if (res.data.length > 0 && !selectedId) {
        setSelectedId(res.data[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load threads.");
    } finally {
      setLoading(false);
    }
  }

  async function loadDetail(id: string) {
    try {
      const res = await forumApi.getThread(id, 1, 20);
      setDetail(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load thread.");
    }
  }

  useEffect(() => {
    void loadThreads(page);
  }, [category, page]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    } else {
      setDetail(null);
    }
  }, [selectedId]);

  async function handleCreateThread(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await forumApi.createThread({
        title: newTitle.trim(),
        content: newContent.trim(),
        category: newCategory,
      });
      setNewTitle("");
      setNewContent("");
      setSelectedId(created.id);
      setNotice("Thread posted.");
      await loadThreads(1);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create thread.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddReply(e: FormEvent) {
    e.preventDefault();
    if (!detail || !user) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await forumApi.addComment(detail.id, replyText.trim());
      setReplyText("");
      setNotice("Reply posted.");
      await loadDetail(detail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post reply.");
    } finally {
      setBusy(false);
    }
  }

  async function handleModerate(patch: {
    isPinned?: boolean;
    isLocked?: boolean;
  }) {
    if (!detail) return;
    setBusy(true);
    setError("");
    try {
      await forumApi.moderateThread(detail.id, patch);
      await Promise.all([loadDetail(detail.id), loadThreads(page)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Moderation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteThread() {
    if (!detail) return;
    setBusy(true);
    setError("");
    try {
      await forumApi.deleteThread(detail.id);
      setSelectedId(null);
      setDetail(null);
      setNotice("Thread deleted.");
      await loadThreads(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Notebook
      onHome={onHome}
      homeLabel="Menu"
      left={
        <>
          <PageHead
            title="Community"
            note={threads ? `${threads.meta.total} threads` : "Loading"}
          />
          {error && (
            <div className="nb-msg" role="alert">
              {error}
            </div>
          )}
          {notice && <div className="nb-msg nb-ok">{notice}</div>}

          <form
            className="nb-row"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              void loadThreads(1);
            }}
          >
            <input
              className="nb-field"
              placeholder="Search threads..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="nb-field"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as "" | ForumCategory);
                setPage(1);
              }}
              aria-label="Category filter"
            >
              {CATEGORIES.map((c) => (
                <option key={c.label} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <button type="submit" className="nb-btn nb-sky">
              Search
            </button>
          </form>

          {loading ? (
            <p>Loading threads...</p>
          ) : !threads || threads.data.length === 0 ? (
            <p>No threads match your filter yet.</p>
          ) : (
            <div className="nb-list">
              {threads.data.map((t, idx) => (
                <div
                  key={t.id}
                  className={
                    "nb-item" + (selectedId === t.id ? " nb-mine" : "")
                  }
                  style={{ ["--i" as any]: idx }}
                >
                  <img
                    src={t.isPinned ? "/art/cat-9.png" : "/art/cat-3.png"}
                    alt=""
                  />
                  <div>
                    <strong>
                      {t.isPinned ? "[PIN] " : ""}
                      {t.isLocked ? "[LOCKED] " : ""}
                      {t.title}
                    </strong>
                    <div>
                      <small>
                        {t.category} · by {t.author?.username ?? "player"}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="nb-btn nb-yellow"
                    onClick={() => setSelectedId(t.id)}
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}

          {threads && threads.meta.totalPages > 1 && (
            <div className="nb-row">
              <button
                type="button"
                className="nb-btn"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Prev
              </button>
              <span>
                Page {threads.meta.page} / {threads.meta.totalPages}
              </span>
              <button
                type="button"
                className="nb-btn"
                disabled={page >= threads.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}

          <h2>Start a thread</h2>
          {user ? (
            <form
              className="nb-list"
              style={{ gap: 8 }}
              onSubmit={handleCreateThread}
            >
              <div className="nb-row">
                <input
                  className="nb-field"
                  placeholder="Thread title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                  minLength={3}
                />
                <select
                  className="nb-field"
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as ForumCategory)
                  }
                  aria-label="Thread category"
                >
                  <option value="GENERAL">General</option>
                  <option value="BEATMAP_SHOWCASE">Beatmap Showcase</option>
                  <option value="BAND_RECRUITMENT">Band Recruitment</option>
                  <option value="HELP">Help</option>
                </select>
              </div>
              <textarea
                className="nb-field"
                rows={3}
                placeholder="Write your post..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                required
              />
              <button
                className="nb-btn nb-mint"
                type="submit"
                disabled={busy}
              >
                Post thread
              </button>
            </form>
          ) : (
            <button type="button" className="nb-btn nb-pink" onClick={onSignIn}>
              Sign in to post
            </button>
          )}
        </>
      }
      right={
        <>
          <PageHead
            title={detail ? detail.title : "Thread reader"}
            note={detail ? detail.category : "Select a thread"}
          />
          {!detail ? (
            <p>Select any thread on the left to read replies and join in.</p>
          ) : (
            <>
              <p>
                Posted by <strong>{detail.author?.username ?? "player"}</strong>
                {detail.isPinned ? " · Pinned" : ""}
                {detail.isLocked ? " · Locked" : ""}
              </p>
              <div className="nb-msg nb-ok" style={{ background: "#fffdf7" }}>
                {detail.content}
              </div>

              {(isStaff || user?.id === detail.authorId) && (
                <div className="nb-row">
                  {isStaff && (
                    <>
                      <button
                        type="button"
                        className="nb-btn nb-yellow"
                        disabled={busy}
                        onClick={() =>
                          void handleModerate({ isPinned: !detail.isPinned })
                        }
                      >
                        {detail.isPinned ? "Unpin" : "Pin"}
                      </button>
                      <button
                        type="button"
                        className="nb-btn nb-lilac"
                        disabled={busy}
                        onClick={() =>
                          void handleModerate({ isLocked: !detail.isLocked })
                        }
                      >
                        {detail.isLocked ? "Unlock" : "Lock"}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="nb-btn nb-pink"
                    disabled={busy}
                    onClick={() => void handleDeleteThread()}
                  >
                    Delete thread
                  </button>
                </div>
              )}

              <h2>Replies ({detail.comments.meta.total})</h2>
              {detail.comments.data.length === 0 ? (
                <p>No replies yet.</p>
              ) : (
                <div className="nb-list">
                  {detail.comments.data.map((c, i) => (
                    <div
                      key={c.id}
                      className="nb-item"
                      style={{ ["--i" as any]: i }}
                    >
                      <img src="/art/cat-7.png" alt="" />
                      <div>
                        <strong>{c.author?.username ?? "player"}</strong>
                        <p>{c.content}</p>
                      </div>
                      <small>{c.author?.role}</small>
                    </div>
                  ))}
                </div>
              )}

              {!user ? (
                <button
                  type="button"
                  className="nb-btn nb-pink"
                  onClick={onSignIn}
                >
                  Sign in to reply
                </button>
              ) : detail.isLocked && !isStaff ? (
                <div className="nb-msg">
                  This thread is locked. Only moderators or admins can reply.
                </div>
              ) : (
                <form
                  className="nb-list"
                  style={{ gap: 8 }}
                  onSubmit={handleAddReply}
                >
                  <textarea
                    className="nb-field"
                    rows={3}
                    placeholder="Write a reply..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    required
                  />
                  <button
                    className="nb-btn nb-sky"
                    type="submit"
                    disabled={busy}
                  >
                    Send reply
                  </button>
                </form>
              )}
            </>
          )}
        </>
      }
    />
  );
}

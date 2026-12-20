import { useState, type FormEvent } from "react";
import { usersApi } from "./api/client";
import { EIGHT_KEYS, FOUR_KEYS } from "./gameplay";
import { Notebook, PageHead } from "./Notebook";
import type { PublicProfile, UserSummary } from "./types/api.types";

type Props = {
  user: UserSummary | null;
  onHome: () => void;
  onSignIn: () => void;
  onUpdate: (user: UserSummary) => void;
};

export default function SettingsView({
  user,
  onHome,
  onSignIn,
  onUpdate,
}: Props) {
  const [keys4, setKeys4] = useState<string[]>(
    user?.keybinds?.["4"]?.length === 4 ? user.keybinds["4"] : [...FOUR_KEYS],
  );
  const [keys8, setKeys8] = useState<string[]>(
    user?.keybinds?.["8"]?.length === 8 ? user.keybinds["8"] : [...EIGHT_KEYS],
  );
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [reason, setReason] = useState("");

  const [lookupName, setLookupName] = useState("");
  const [foundProfile, setFoundProfile] = useState<PublicProfile | null>(null);
  const [following, setFollowing] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function saveKeybinds(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const clean4 = keys4.map((k) => k.trim().toUpperCase() || "D");
      const clean8 = keys8.map((k) => k.trim() || "A");
      const updated = await usersApi.updateMe({
        keybinds: { "4": clean4, "8": clean8 },
      });
      onUpdate(updated);
      setNotice("Keybinds saved to your account.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save keybinds.");
    } finally {
      setBusy(false);
    }
  }

  async function applyCreator(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await usersApi.submitCreatorRequest({
        reason: reason.trim(),
        ...(portfolioUrl.trim() ? { portfolioUrl: portfolioUrl.trim() } : {}),
      });
      setReason("");
      setPortfolioUrl("");
      setNotice("Verified Creator application submitted for Admin review.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit application.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function lookupPlayer(e: FormEvent) {
    e.preventDefault();
    if (!lookupName.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const profile = await usersApi.getPublicProfile(lookupName.trim());
      setFoundProfile(profile);
      setFollowing(false);
    } catch (err) {
      setFoundProfile(null);
      setError(err instanceof Error ? err.message : "Player not found.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFollow() {
    if (!foundProfile || !user) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (following) {
        await usersApi.unfollow(foundProfile.id);
        setFollowing(false);
        setNotice(`Unfollowed ${foundProfile.username}.`);
      } else {
        await usersApi.follow(foundProfile.id);
        setFollowing(true);
        setNotice(`Now following ${foundProfile.username}.`);
      }
      const refreshed = await usersApi.getPublicProfile(foundProfile.username);
      setFoundProfile(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Follow action failed.");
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
            <PageHead title="Settings" note="Sign in required" />
            <p>Sign in to customize keybinds, follow players, or apply as a creator.</p>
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
        right={<PageHead title="Default keys" note="DFJK / 8K" />}
      />
    );
  }

  return (
    <Notebook
      onHome={onHome}
      homeLabel="Menu"
      left={
        <>
          <PageHead title="Settings" note={user.username} />
          {error && (
            <div className="nb-msg" role="alert">
              {error}
            </div>
          )}
          {notice && <div className="nb-msg nb-ok">{notice}</div>}

          <h2>4-Key layout (Easy / Medium)</h2>
          <form className="nb-list" style={{ gap: 10 }} onSubmit={saveKeybinds}>
            <div className="nb-row">
              {keys4.map((k, idx) => (
                <input
                  key={idx}
                  className="nb-field"
                  style={{ maxWidth: 68, textAlign: "center" }}
                  value={k}
                  maxLength={10}
                  aria-label={`4-key lane ${idx + 1}`}
                  onChange={(e) => {
                    const next = [...keys4];
                    next[idx] = e.target.value;
                    setKeys4(next);
                  }}
                />
              ))}
            </div>

            <h2>8-Key layout (Hard)</h2>
            <div className="nb-row">
              {keys8.map((k, idx) => (
                <input
                  key={idx}
                  className="nb-field"
                  style={{ maxWidth: 96, textAlign: "center" }}
                  value={k}
                  maxLength={12}
                  aria-label={`8-key lane ${idx + 1}`}
                  onChange={(e) => {
                    const next = [...keys8];
                    next[idx] = e.target.value;
                    setKeys8(next);
                  }}
                />
              ))}
            </div>

            <div className="nb-row">
              <button className="nb-btn nb-mint" type="submit" disabled={busy}>
                Save keybinds
              </button>
              <button
                type="button"
                className="nb-btn"
                onClick={() => {
                  setKeys4([...FOUR_KEYS]);
                  setKeys8([...EIGHT_KEYS]);
                }}
              >
                Reset defaults
              </button>
            </div>
          </form>
        </>
      }
      right={
        <>
          <PageHead title="Creator & social" note={user.role} />

          <h2>Verified creator application</h2>
          {user.role === "PLAYER" ? (
            <form
              className="nb-list"
              style={{ gap: 8 }}
              onSubmit={applyCreator}
            >
              <input
                className="nb-field"
                type="url"
                placeholder="Portfolio URL (optional, https://...)"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
              />
              <textarea
                className="nb-field"
                rows={3}
                placeholder="Tell admins about the beatmaps you create..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
              <button className="nb-btn nb-pink" type="submit" disabled={busy}>
                Apply for Verified Creator
              </button>
            </form>
          ) : (
            <p>Your account already has elevated role: {user.role}.</p>
          )}

          <h2>Find & follow players</h2>
          <form className="nb-row" onSubmit={lookupPlayer}>
            <input
              className="nb-field"
              placeholder="Username (e.g. chart_master)"
              value={lookupName}
              onChange={(e) => setLookupName(e.target.value)}
            />
            <button className="nb-btn nb-sky" type="submit" disabled={busy}>
              Find
            </button>
          </form>

          {foundProfile && (
            <div className="nb-item nb-mine">
              <img src="/art/cat-7.png" alt="" />
              <div>
                <strong>
                  {foundProfile.username} · Lv. {foundProfile.level}
                </strong>
                <div>
                  <small>
                    {foundProfile.role} · {foundProfile.followerCount} followers
                    · {foundProfile.beatmapCount} maps
                  </small>
                </div>
              </div>
              {foundProfile.id !== user.id && (
                <button
                  type="button"
                  className={following ? "nb-btn" : "nb-btn nb-yellow"}
                  disabled={busy}
                  onClick={() => void toggleFollow()}
                >
                  {following ? "Unfollow" : "Follow"}
                </button>
              )}
            </div>
          )}
        </>
      }
    />
  );
}

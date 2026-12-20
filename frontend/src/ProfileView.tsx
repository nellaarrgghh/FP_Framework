import { useEffect, useState, type FormEvent } from 'react';
import { API_BASE_URL, usersApi } from './api/client';
import type { PublicProfile, UserSummary } from './types/api.types';
import './account.css';

interface Props {
  user: UserSummary;
  onBack: () => void;
  onUpdate: (user: UserSummary) => void;
}

export default function ProfileView({ user, onBack, onUpdate }: Props) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const [bio, setBio] = useState(user.bio ?? '');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    usersApi
      .getPublicProfile(user.username)
      .then((p) => {
        if (active) setProfile(p);
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : 'Could not load profile.');
      });
    return () => {
      active = false;
    };
  }, [user.username, reload]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await usersApi.updateMe({ bio });
      onUpdate(updated);
      setEditing(false);
      setNotice('Profile saved.');
      setReload((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save profile.');
    } finally {
      setBusy(false);
    }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setError('Choose an image under 3 MB.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await usersApi.uploadAvatar(file);
      onUpdate({ ...user, ...updated });
      setNotice('Avatar saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload avatar.');
    } finally {
      setBusy(false);
    }
  }
  const avatar = user.avatarPath
    ? `${API_BASE_URL}/${user.avatarPath.replace(/^\//, '')}`
    : '/art/brand-cat.png';
  return (
    <section className="account-page profile-page" aria-labelledby="profile-heading">
      <button type="button" className="account-back" onClick={onBack}>
        ← Back
      </button>
      <div className="account-paper profile-paper">
        <div className="account-ribbon" aria-hidden="true" />
        <div className="account-heading">
          <img
            src={avatar}
            onError={(e) => {
              e.currentTarget.src = '/art/brand-cat.png';
            }}
            alt=""
            className="account-cat profile-avatar"
          />
          <div>
            <p className="account-kicker">Player profile</p>
            <h1 id="profile-heading">{user.username}</h1>
            <p className="profile-role">
              {user.role.replace(/_/g, ' ').toLowerCase()} · Level {user.level}
            </p>
          </div>
        </div>
        <div className="profile-stats">
          <div>
            <strong>{user.xp.toLocaleString()}</strong>
            <span>XP</span>
          </div>
          <div>
            <strong>
              {profile ? profile.scoreCount.toLocaleString() : '—'}
            </strong>
            <span>Plays</span>
          </div>
          <div>
            <strong>
              {profile ? profile.beatmapCount.toLocaleString() : '—'}
            </strong>
            <span>Maps</span>
          </div>
          <div>
            <strong>
              {profile ? profile.followerCount.toLocaleString() : '—'}
            </strong>
            <span>Followers</span>
          </div>
        </div>
        <div className="profile-section-title">
          <h2>About</h2>
          <button
            type="button"
            onClick={() => {
              setBio(user.bio ?? '');
              setEditing(!editing);
              setNotice('');
            }}
          >
            {editing ? 'Cancel' : 'Edit bio'}
          </button>
        </div>
        {editing ? (
          <form className="account-form" onSubmit={save}>
            <label>
              Bio
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={300}
                rows={3}
              />
            </label>
            <button className="account-primary" disabled={busy}>
              Save bio
            </button>
          </form>
        ) : (
          <p className="profile-bio">{user.bio || 'No bio yet.'}</p>
        )}
        <label className="profile-upload">
          Change avatar
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <h2>Recent plays</h2>
        {profile?.scores.length ? (
          <ul className="profile-scores">
            {profile.scores.map((score) => (
              <li key={score.id}>
                <span>{score.beatmap?.title ?? score.mode}</span>
                <strong>{score.totalScore.toLocaleString()}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="profile-bio">
            {profile ? 'No plays saved yet.' : 'Loading plays…'}
          </p>
        )}
        {error && (
          <p role="alert" className="account-error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </div>
    </section>
  );
}

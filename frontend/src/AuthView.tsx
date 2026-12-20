import { useState, type FormEvent } from 'react';
import { authApi } from './api/client';
import type { UserSummary } from './types/api.types';
import './account.css';

interface Props {
  onSuccess: (user: UserSummary) => void;
  onGuest: () => void;
  onBack: () => void;
}

export default function AuthView({ onSuccess, onGuest, onBack }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response =
        mode === 'login'
          ? await authApi.login({ email: email.trim(), password })
          : await authApi.register({
              email: email.trim(),
              username: username.trim(),
              password,
            });
      onSuccess(response.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not connect. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  function changeMode(next: 'login' | 'register') {
    setMode(next);
    setError('');
  }
  return (
    <section className="account-page auth-page" aria-labelledby="auth-heading">
      <button
        type="button"
        className="account-back"
        onClick={onBack}
        disabled={busy}
      >
        ← Back
      </button>
      <div className="account-paper auth-paper">
        <div className="auth-story">
          <div className="auth-chapter">
            <h2>Welcome to BeatForge</h2>
          </div>
          <img className="auth-scene" src="/art/account-scene.svg" alt="" />
          <h3>Your songbook is waiting</h3>
          <p>Save your scores and track your progress.</p>
        </div>
        <div className="auth-bind" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="auth-fields">
          <div className="auth-chapter">
            <h1 id="auth-heading">
              {mode === 'login' ? 'Sign in' : 'Create account'}
            </h1>
          </div>
          <p className="auth-intro">
            {mode === 'login'
              ? 'Sign in to save your scores and progress.'
              : 'Create an account to save your plays.'}
          </p>
          <form className="account-form" onSubmit={submit}>
            {mode === 'register' && (
              <label>
                Username
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="nel_wav"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={32}
                  pattern="[a-zA-Z0-9_\-]+"
                />
                <small>3–32 letters, numbers, underscores or hyphens.</small>
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nel.wav@example.com"
                autoComplete="email"
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                minLength={mode === 'register' ? 6 : undefined}
                maxLength={128}
                required
              />
              {mode === 'register' && <small>At least 6 characters.</small>}
            </label>
            {error && (
              <p className="account-error" role="alert">
                {error}
              </p>
            )}
            <div className="auth-actions">
              <button className="account-primary" type="submit" disabled={busy}>
                {busy
                  ? 'Please wait…'
                  : mode === 'login'
                    ? 'Sign in'
                    : 'Create account'}
              </button>
              <button
                className="auth-secondary"
                type="button"
                onClick={() =>
                  changeMode(mode === 'login' ? 'register' : 'login')
                }
                disabled={busy}
              >
                {mode === 'login' ? 'Register' : 'Sign in instead'}
              </button>
            </div>
          </form>
          <div className="account-guest">
            <button type="button" onClick={onGuest} disabled={busy}>
              Log in as guest
            </button>
            <small>Solo play only. Scores and progress won’t be saved.</small>
          </div>
        </div>
      </div>
    </section>
  );
}

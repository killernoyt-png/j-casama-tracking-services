'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from './AdminLoginForm.module.css';
import { ADMIN_PASSWORD, ADMIN_USERNAME, hasAdminSession, startAdminSession } from '@/lib/adminSession';

export default function AdminLoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [recoveryVisible, setRecoveryVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (hasAdminSession()) router.replace(nextPath);
  }, [nextPath, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');

    try {
      await new Promise((resolve) => window.setTimeout(resolve, 180));
      if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
        throw new Error('The username or password is incorrect.');
      }
      startAdminSession();
      router.replace(nextPath);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={styles.shell}>
      <aside className={styles.aside}>
        <div className={styles.brand}><span className={styles.mark}>JC</span><span>J. Casama <span className={styles.brandAccent}>Tracking Services</span></span></div>
        <div className={styles.message}>
          <p className={styles.eyebrow}>FLEET OPERATIONS / ADMIN</p>
          <h1>Every route, in view.</h1>
          <p>One clear view of your vehicles, live signals, and deliveries.</p>
        </div>
        <div className={styles.asideFoot}><span className={styles.statusDot} />PRIVATE OPERATIONS PORTAL</div>
      </aside>

      <section className={styles.main} aria-labelledby="admin-login-title">
        <div className={styles.formWrap}>
          <p className={styles.eyebrow}>WELCOME BACK</p>
          <h2 id="admin-login-title">Administrator sign in</h2>
          <p className={styles.intro}>Sign in to continue to J. Casama Tracking Services.</p>

          <form className={styles.form} onSubmit={handleSubmit} aria-busy={submitting}>
            <div className={styles.inputShell}>
              <label className={styles.visuallyHidden} htmlFor="admin-username">Username</label>
              <input
                id="admin-username"
                name="username"
                type="text"
                placeholder="Username"
                autoComplete="off"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
                maxLength={128}
              />
            </div>

            <div className={styles.inputShell}>
              <label className={styles.visuallyHidden} htmlFor="admin-password">Password</label>
              <input
                id="admin-password"
                name="password"
                type={passwordVisible ? 'text' : 'password'}
                placeholder="Password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                maxLength={1024}
              />
              <button
                type="button"
                className={styles.passwordToggle}
                aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                aria-pressed={passwordVisible}
                onClick={() => setPasswordVisible((visible) => !visible)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
                  <circle cx="12" cy="12" r="3" />
                  {passwordVisible && <path d="m3 3 18 18" />}
                </svg>
              </button>
            </div>

            <button type="button" className={styles.forgot} onClick={() => setRecoveryVisible((visible) => !visible)}>
              {recoveryVisible ? 'Close password help' : 'Forgot password?'}
            </button>
            {recoveryVisible && <div className={styles.recovery} role="status">
              <strong>Reset administrator access</strong>
              <span>The default administrator username is admin and the password remains 1234.</span>
              <small>Contact the site owner if you cannot access the portal.</small>
            </div>}

            {error && <p className={styles.error} role="alert">{error}</p>}

            <button className={styles.submit} type="submit" disabled={submitting}>
              <span>{submitting ? 'Verifying access...' : 'Sign in'}</span>
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <div className={styles.secureNote}><span aria-hidden="true">⌑</span> Firebase-hosted administrator portal</div>
        </div>
        <footer className={styles.footer}>J. CASAMA <span>·</span> TRACKING SERVICES</footer>
      </section>
    </main>
  );
}

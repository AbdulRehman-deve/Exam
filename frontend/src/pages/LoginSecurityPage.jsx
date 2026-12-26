import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

export default function LoginSecurityPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [requires2FA, setRequires2FA] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);

  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [retrySeconds, setRetrySeconds] = useState(0);
  const [loading, setLoading] = useState(false);

  const [authUser, setAuthUser] = useState(null);
  const [authToken, setAuthToken] = useState('');
  const [monitorSummary, setMonitorSummary] = useState(null);
  const [monitorError, setMonitorError] = useState('');

  useEffect(() => {
    if (retrySeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setRetrySeconds(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [retrySeconds]);

  async function handleLoginSubmit(e) {
    e.preventDefault();
    if (retrySeconds > 0 || loading) return;
    setError('');
    setStatusMsg('');
    setLoading(true);

    try {
      const payload = { email, password };
      if (captchaRequired && captchaToken) {
        payload.captchaToken = captchaToken;
      }

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.status === 429) {
        setRetrySeconds(Number(data.retry_after_seconds) || 60);
        setError(data.message || 'Too many login attempts. Please wait before trying again.');
        return;
      }

      if (data.captchaRequired) {
        setCaptchaRequired(true);
      }

      if (!res.ok || !data.success) {
        setError(data.message || 'Invalid email or password.');
        return;
      }

      if (data.requires2FA) {
        setRequires2FA(true);
        setChallengeToken(data.challengeToken || '');
        setStatusMsg(data.message || 'Enter your 6-digit authenticator code.');
        return;
      }

      setAuthToken(data.token || '');
      setAuthUser(data.user || null);
      if (data.token) {
        localStorage.setItem('nigraan_jwt_token', data.token);
      }
      setStatusMsg('Signed in.');
    } catch (_) {
      setError('Unable to reach authentication server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handle2FAVerify(e) {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);

    try {
      const payload = {
        challengeToken,
        ...(useBackupCode ? { backupCode: twoFaCode } : { code: twoFaCode }),
      };
      const res = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.message || 'Invalid or expired verification code.');
        return;
      }

      setRequires2FA(false);
      setAuthToken(data.token || '');
      setAuthUser(data.user || null);
      if (data.token) {
        localStorage.setItem('nigraan_jwt_token', data.token);
      }
      setStatusMsg('Two-factor authentication verified.');
    } catch (_) {
      setError('Unable to verify 2FA code.');
    } finally {
      setLoading(false);
    }
  }

  async function loadSecurityMonitoring() {
    setMonitorError('');
    try {
      const res = await fetch('/api/admin/security-monitoring', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setMonitorError(data.message || 'Unable to load security monitoring.');
        return;
      }
      setMonitorSummary(data.summary);
    } catch (_) {
      setMonitorError('Network error while loading security monitoring.');
    }
  }

  return (
    <div className="login-split-root">
      <style>{`
        .login-split-root {
          min-height: 100vh;
          display: grid;
          grid-template-columns: 1fr;
          background: #F8F7F4;
          color: #111111;
          font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        }
        @media (min-width: 1024px) {
          .login-split-root {
            grid-template-columns: 1fr 1fr;
          }
        }
        .login-left-col {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 32px 24px;
          background: #F8F7F4;
        }
        .login-form-wrap {
          width: 100%;
          max-width: 384px;
          margin: auto;
          padding: 24px 0;
        }
        .login-heading {
          font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
          font-size: 26px;
          font-weight: 600;
          letter-spacing: -0.03em;
          line-height: 1.2;
          margin: 0 0 8px 0;
          color: #111111;
        }
        .login-subtitle {
          margin: 0 0 28px 0;
          font-size: 14px;
          line-height: 1.6;
          color: #52525B;
        }
        .login-label {
          display: block;
          font-size: 13px;
          font-weight: 500;
          color: #3F3F46;
          margin-bottom: 6px;
        }
        .login-input-wrap {
          position: relative;
        }
        .login-input {
          width: 100%;
          box-sizing: border-box;
          background: #FFFFFF;
          border: 1px solid #E4E4E7;
          border-radius: 8px;
          padding: 10px 14px;
          font-size: 14px;
          color: #111111;
          font-family: inherit;
          transition: border-color 0.15s ease;
        }
        .login-input:focus {
          outline: none;
          border-color: #111111;
        }
        .login-input--pw {
          padding-right: 42px;
        }
        .login-pw-toggle {
          position: absolute;
          right: 10px;
          top: 50%;
          transform: translateY(-50%);
          background: transparent;
          border: none;
          padding: 4px;
          cursor: pointer;
          color: #71717A;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .login-pw-toggle:hover {
          color: #111111;
        }
        .login-submit-btn {
          width: 100%;
          padding: 11px 16px;
          border-radius: 8px;
          border: 1px solid #111111;
          background: #111111;
          color: #FFFFFF;
          font-family: inherit;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 0.15s ease, opacity 0.15s ease;
        }
        .login-submit-btn:hover:not(:disabled) {
          background: #27272A;
        }
        .login-submit-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .login-secondary-btn {
          width: 100%;
          padding: 10px 14px;
          border-radius: 8px;
          border: 1px solid #E4E4E7;
          background: #FFFFFF;
          color: #3F3F46;
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
        }
        .login-secondary-btn:hover {
          border-color: #A1A1AA;
          color: #111111;
        }
        .login-right-col {
          display: none;
          background: #111111;
          color: #F4F4F5;
          border-left: 1px solid #27272A;
          position: relative;
          overflow: hidden;
          padding: 48px;
          flex-direction: column;
          justify-content: space-between;
          background-image:
            linear-gradient(to right, rgba(255, 255, 255, 0.04) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255, 255, 255, 0.04) 1px, transparent 1px);
          background-size: 32px 32px;
        }
        @media (min-width: 1024px) {
          .login-right-col {
            display: flex;
          }
        }
        .login-brand-link {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          text-decoration: none;
          color: #111111;
          font-family: 'Space Grotesk', sans-serif;
          font-weight: 600;
          font-size: 16px;
          letter-spacing: -0.02em;
        }
        .login-footer-links {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 13px;
          color: #71717A;
          max-width: 384px;
          width: 100%;
          margin: 0 auto;
        }
        .login-footer-links a {
          color: #52525B;
          text-decoration: none;
        }
        .login-footer-links a:hover {
          color: #111111;
          text-decoration: underline;
        }
      `}</style>

      {/* Left Column: Clean Form Container on Warm Off-White */}
      <div className="login-left-col">
        <div>
          <Link to="/" className="login-brand-link">
            <img src="/favicon.png" alt="Nigraan" width="24" height="24" style={{ borderRadius: 6 }} />
            <span>Nigraan</span>
          </Link>
        </div>

        <div className="login-form-wrap">
          <h1 className="login-heading">Sign in</h1>
          <p className="login-subtitle">
            Enter your account credentials to access the examination portal.
          </p>

          {error && (
            <div
              role="alert"
              style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#B91C1C',
                fontSize: 13,
                borderRadius: 8,
                padding: 12,
                marginBottom: 16,
                lineHeight: 1.5,
              }}
            >
              {error}
              {retrySeconds > 0 && (
                <div style={{ marginTop: 4, fontWeight: 600 }}>Retry available in {retrySeconds}s</div>
              )}
            </div>
          )}

          {statusMsg && !error && (
            <div
              style={{
                background: '#F0FDF4',
                border: '1px solid #BBF7D0',
                color: '#166534',
                fontSize: 13,
                borderRadius: 8,
                padding: 12,
                marginBottom: 16,
                lineHeight: 1.5,
              }}
            >
              {statusMsg}
            </div>
          )}

          {!authUser && !requires2FA && (
            <form onSubmit={handleLoginSubmit}>
              <div style={{ marginBottom: 16 }}>
                <label htmlFor="loginEmail" className="login-label">Email</label>
                <input
                  id="loginEmail"
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@institution.edu"
                  className="login-input"
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label htmlFor="loginPassword" className="login-label" style={{ marginBottom: 0 }}>Password</label>
                  <Link to="/teacher" style={{ fontSize: 12, color: '#52525B', textDecoration: 'none' }}>
                    Forgot password?
                  </Link>
                </div>
                <div className="login-input-wrap">
                  <input
                    id="loginPassword"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="login-input login-input--pw"
                  />
                  <button
                    type="button"
                    className="login-pw-toggle"
                    onClick={() => setShowPassword(prev => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {captchaRequired && (
                <div style={{ marginBottom: 16, padding: 12, background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8 }}>
                  <label htmlFor="loginCaptcha" className="login-label" style={{ color: '#92400E' }}>
                    Security verification token
                  </label>
                  <input
                    id="loginCaptcha"
                    type="text"
                    required
                    value={captchaToken}
                    onChange={e => setCaptchaToken(e.target.value)}
                    placeholder="Enter CAPTCHA token"
                    className="login-input"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || retrySeconds > 0}
                className="login-submit-btn"
              >
                {loading ? 'Signing in...' : retrySeconds > 0 ? `Wait ${retrySeconds}s` : 'Sign in'}
              </button>

              <p style={{ marginTop: 20, textAlign: 'center', fontSize: 13, color: '#52525B' }}>
                Don&apos;t have an account?{' '}
                <Link to="/teacher" style={{ color: '#111111', fontWeight: 500, textDecoration: 'none' }}>
                  Sign up
                </Link>
              </p>
            </form>
          )}

          {!authUser && requires2FA && (
            <form onSubmit={handle2FAVerify}>
              <div style={{ marginBottom: 16 }}>
                <label htmlFor="login2FA" className="login-label">
                  {useBackupCode ? 'Backup recovery code' : '6-digit authenticator code'}
                </label>
                <input
                  id="login2FA"
                  type="text"
                  required
                  value={twoFaCode}
                  onChange={e => setTwoFaCode(e.target.value)}
                  placeholder={useBackupCode ? 'XXXX-XXXX' : '123456'}
                  className="login-input"
                  style={{ fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.1em' }}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="login-submit-btn"
                style={{ marginBottom: 10 }}
              >
                {loading ? 'Verifying...' : 'Verify and continue'}
              </button>

              <button
                type="button"
                onClick={() => { setUseBackupCode(!useBackupCode); setTwoFaCode(''); }}
                className="login-secondary-btn"
              >
                {useBackupCode ? 'Use authenticator app code' : 'Use a backup recovery code'}
              </button>
            </form>
          )}

          {authUser && (
            <div>
              <div style={{ padding: 14, background: '#FFFFFF', borderRadius: 8, border: '1px solid #E4E4E7', fontSize: 13, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 600, color: '#111111' }}>{authUser.name} ({authUser.role})</div>
                  <div style={{ color: '#52525B', marginTop: 2 }}>{authUser.email}</div>
                </div>
                <Link to="/profile" style={{ fontSize: 12, fontWeight: 500, color: '#111111', textDecoration: 'none', border: '1px solid #E4E4E7', borderRadius: 6, padding: '6px 10px' }}>
                  Account
                </Link>
              </div>

              {String(authUser.role || '').toLowerCase() === 'admin' && (
                <button
                  type="button"
                  onClick={loadSecurityMonitoring}
                  className="login-submit-btn"
                >
                  Load admin security monitoring
                </button>
              )}
            </div>
          )}

          {monitorError && (
            <div style={{ marginTop: 16, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13, borderRadius: 8, padding: 12 }}>
              {monitorError}
            </div>
          )}

          {monitorSummary && (
            <div style={{ marginTop: 20, background: '#FFFFFF', borderRadius: 8, padding: 16, border: '1px solid #E4E4E7' }}>
              <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 600, color: '#111111' }}>Security monitoring</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
                <div style={{ padding: 10, background: '#F8F7F4', borderRadius: 6, border: '1px solid #E4E4E7' }}>
                  <div style={{ fontSize: 11, color: '#52525B' }}>Successful logins</div>
                  <div style={{ fontSize: 18, fontWeight: 600 }}>{monitorSummary.totalSuccessfulLogins}</div>
                </div>
                <div style={{ padding: 10, background: '#F8F7F4', borderRadius: 6, border: '1px solid #E4E4E7' }}>
                  <div style={{ fontSize: 11, color: '#52525B' }}>Failed logins</div>
                  <div style={{ fontSize: 18, fontWeight: 600 }}>{monitorSummary.totalFailedLogins}</div>
                </div>
                <div style={{ padding: 10, background: '#F8F7F4', borderRadius: 6, border: '1px solid #E4E4E7' }}>
                  <div style={{ fontSize: 11, color: '#52525B' }}>Suspicious attempts</div>
                  <div style={{ fontSize: 18, fontWeight: 600 }}>{monitorSummary.suspiciousAttempts}</div>
                </div>
                <div style={{ padding: 10, background: '#F8F7F4', borderRadius: 6, border: '1px solid #E4E4E7' }}>
                  <div style={{ fontSize: 11, color: '#52525B' }}>Restricted IPs</div>
                  <div style={{ fontSize: 18, fontWeight: 600 }}>{(monitorSummary.temporarilyRestrictedIps || []).length}</div>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid #E4E4E7', color: '#71717A' }}>
                      <th style={{ padding: '6px 4px' }}>Event</th>
                      <th style={{ padding: '6px 4px' }}>Email</th>
                      <th style={{ padding: '6px 4px' }}>IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(monitorSummary.recentEvents || []).slice(0, 10).map(ev => (
                      <tr key={ev.id} style={{ borderBottom: '1px solid #F4F4F5' }}>
                        <td style={{ padding: '6px 4px', fontWeight: 500 }}>{ev.eventType}</td>
                        <td style={{ padding: '6px 4px' }}>{ev.email || '-'}</td>
                        <td style={{ padding: '6px 4px', fontFamily: "'JetBrains Mono', monospace" }}>{ev.ip}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="login-footer-links">
          <Link to="/student">Student Portal</Link>
          <Link to="/teacher">Teacher Portal</Link>
        </div>
      </div>

      {/* Right Column: High-Contrast Dark Panel (Desktop Only) */}
      <div className="login-right-col">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/favicon.png" alt="Nigraan" width="28" height="28" style={{ borderRadius: 6 }} />
          <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 17, fontWeight: 600, letterSpacing: '-0.02em' }}>
            Nigraan
          </span>
        </div>

        <div style={{ maxWidth: 420 }}>
          <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 28, fontWeight: 500, letterSpacing: '-0.03em', lineHeight: 1.25, margin: '0 0 24px 0', color: '#FAFAFA' }}>
            Proctored examinations and ISO C++ lab evaluations in one controlled workspace.
          </p>

          <div style={{ background: '#18181B', border: '1px solid #27272A', borderRadius: 10, padding: 18, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: '#A1A1AA' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, color: '#71717A' }}>
              <span>auth/session-verify.ts</span>
              <span style={{ color: '#10B981' }}>HS256</span>
            </div>
            <div style={{ lineHeight: 1.7, color: '#E4E4F5' }}>
              <div><span style={{ color: '#71717A' }}>01</span> hashing: Argon2id (salted)</div>
              <div><span style={{ color: '#71717A' }}>02</span> lock: single-device OTP</div>
              <div><span style={{ color: '#71717A' }}>03</span> compiler: ISO C++17 / SD-8</div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: '#71717A' }}>
          Nigraan Examination Platform
        </div>
      </div>
    </div>
  );
}

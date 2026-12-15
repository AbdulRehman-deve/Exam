import React, { useEffect, useState } from 'react';

export default function LoginSecurityPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      setStatusMsg('Signed in securely.');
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
    <div style={{ minHeight: '100vh', background: '#f6f5f2', padding: '48px 16px', fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif", color: '#111827' }}>
      <div style={{ maxWidth: 440, margin: '0 auto', background: '#ffffff', borderRadius: 12, padding: 28, boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)', border: '1px solid rgba(15, 23, 42, 0.1)', borderTop: '2px solid #0f766e' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontFamily: "'JetBrains Mono', monospace", color: '#475569', marginBottom: 12 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#059669', display: 'inline-block' }} />
          NIGRAAN AUTHENTICATION GATEWAY
        </div>
        <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: '#111827' }}>Sign in to Nigraan</h1>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: '#6b7280', lineHeight: 1.5 }}>
          Protected with Argon2id verification, account throttling, and optional TOTP two-factor authentication.
        </p>

        {error && (
          <div role="alert" style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 14 }}>
            {error}
            {retrySeconds > 0 && (
              <div style={{ marginTop: 4, fontWeight: 600 }}>Retry available in {retrySeconds}s</div>
            )}
          </div>
        )}

        {statusMsg && !error && (
          <div style={{ background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 14 }}>
            {statusMsg}
          </div>
        )}

        {!authUser && !requires2FA && (
          <form onSubmit={handleLoginSubmit}>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@institution.edu"
                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter your password"
                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>

            {captchaRequired && (
              <div style={{ marginBottom: 16, padding: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#92400e', marginBottom: 6 }}>
                  Security Verification (CAPTCHA Required)
                </label>
                <input
                  type="text"
                  required
                  value={captchaToken}
                  onChange={e => setCaptchaToken(e.target.value)}
                  placeholder="Enter CAPTCHA verification token"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #fcd34d', boxSizing: 'border-box' }}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading || retrySeconds > 0}
              style={{
                width: '100%',
                padding: '11px 16px',
                borderRadius: 8,
                border: 'none',
                background: loading || retrySeconds > 0 ? '#94a3b8' : '#0f766e',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: 14,
                cursor: loading || retrySeconds > 0 ? 'not-allowed' : 'pointer',
              }}
            >
              {loading ? 'Signing in...' : retrySeconds > 0 ? `Wait ${retrySeconds}s` : 'Sign In'}
            </button>
          </form>
        )}

        {!authUser && requires2FA && (
          <form onSubmit={handle2FAVerify}>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                {useBackupCode ? 'Backup Recovery Code' : '6-Digit Authenticator Code'}
              </label>
              <input
                type="text"
                required
                value={twoFaCode}
                onChange={e => setTwoFaCode(e.target.value)}
                placeholder={useBackupCode ? 'XXXX-XXXX' : '123456'}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{ width: '100%', padding: '11px 16px', borderRadius: 8, border: 'none', background: '#0f766e', color: '#fff', fontWeight: 600, cursor: 'pointer', marginBottom: 10 }}
            >
              {loading ? 'Verifying...' : 'Verify & Complete Login'}
            </button>

            <button
              type="button"
              onClick={() => { setUseBackupCode(!useBackupCode); setTwoFaCode(''); }}
              style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', color: '#475569', fontSize: 12, cursor: 'pointer' }}
            >
              {useBackupCode ? 'Use Authenticator App Code Instead' : 'Use a Backup Recovery Code'}
            </button>
          </form>
        )}

        {authUser && (
          <div>
            <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, marginBottom: 14 }}>
              <div><strong>Signed in as:</strong> {authUser.name} ({authUser.role})</div>
              <div style={{ color: '#64748b' }}>{authUser.email}</div>
            </div>

            {String(authUser.role || '').toLowerCase() === 'admin' && (
              <button
                type="button"
                onClick={loadSecurityMonitoring}
                style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: 'none', background: '#1e293b', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
              >
                Load Admin Security Monitoring
              </button>
            )}
          </div>
        )}
      </div>

      {monitorError && (
        <div style={{ maxWidth: 820, margin: '20px auto 0', color: '#b91c1c', fontSize: 13 }}>{monitorError}</div>
      )}

      {monitorSummary && (
        <div style={{ maxWidth: 820, margin: '24px auto 0', background: '#fff', borderRadius: 14, padding: 24, border: '1px solid #e2e8f0' }}>
          <h2 style={{ margin: '0 0 16px', fontSize: 18, color: '#0f172a' }}>Admin Security Monitoring Dashboard</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 20 }}>
            <div style={{ padding: 12, background: '#f0fdf4', borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: '#166534' }}>Successful Logins</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{monitorSummary.totalSuccessfulLogins}</div>
            </div>
            <div style={{ padding: 12, background: '#fef2f2', borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: '#991b1b' }}>Failed Logins</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{monitorSummary.totalFailedLogins}</div>
            </div>
            <div style={{ padding: 12, background: '#fffbeb', borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: '#92400e' }}>Suspicious Attempts</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{monitorSummary.suspiciousAttempts}</div>
            </div>
            <div style={{ padding: 12, background: '#f1f5f9', borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: '#334155' }}>Restricted IPs</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{(monitorSummary.temporarilyRestrictedIps || []).length}</div>
            </div>
          </div>

          <h3 style={{ fontSize: 14, margin: '0 0 8px', color: '#334155' }}>Recent Security Events</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                  <th style={{ padding: '8px 6px' }}>Event</th>
                  <th style={{ padding: '8px 6px' }}>Email</th>
                  <th style={{ padding: '8px 6px' }}>IP</th>
                  <th style={{ padding: '8px 6px' }}>Time</th>
                </tr>
              </thead>
              <tbody>
                {(monitorSummary.recentEvents || []).slice(0, 15).map(ev => (
                  <tr key={ev.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px 6px', fontWeight: 600 }}>{ev.eventType}</td>
                    <td style={{ padding: '8px 6px' }}>{ev.email || '-'}</td>
                    <td style={{ padding: '8px 6px' }}>{ev.ip}</td>
                    <td style={{ padding: '8px 6px' }}>{ev.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

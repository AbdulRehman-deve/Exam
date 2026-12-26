import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

export default function Profile() {
  const navigate = useNavigate();
  const [token, setToken] = useState(() => localStorage.getItem('nigraan_jwt_token') || '');
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [phone, setPhone] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      if (!token) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/auth/profile', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.success || !data.user) {
          setError(data.message || 'Session expired or invalid. Please sign in again.');
          setProfile(null);
          return;
        }
        const u = data.user;
        setProfile(u);
        setName(u.full_name || u.name || '');
        setDepartment(u.department || '');
        setDesignation(u.designation || '');
        setPhone(u.phone || '');
      } catch (_) {
        if (active) setError('Unable to reach profile service.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProfile();
    return () => { active = false; };
  }, [token]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!token || saving) return;
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          full_name: name.trim(),
          department: department.trim(),
          designation: designation.trim(),
          phone: phone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || 'Failed to update profile.');
        return;
      }
      if (data.user) {
        setProfile(data.user);
      }
      setSuccessMsg('Profile changes saved.');
    } catch (_) {
      setError('Network error while saving profile.');
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem('nigraan_jwt_token');
    setToken('');
    setProfile(null);
    navigate('/login');
  }

  const initials = (name || profile?.email || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0].toUpperCase())
    .join('') || 'U';

  return (
    <div className="profile-root">
      <style>{`
        .profile-root {
          min-height: 100vh;
          background: #F8F7F4;
          color: #111111;
          font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        }
        .profile-container {
          max-width: 768px;
          margin: 0 auto;
          padding: 48px 24px;
        }
        .profile-header {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 16px;
          border-bottom: 1px solid #E4E4E7;
          padding-bottom: 24px;
        }
        .profile-title {
          font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
          font-size: 24px;
          font-weight: 600;
          letter-spacing: -0.03em;
          margin: 0 0 4px 0;
          color: #111111;
        }
        .profile-subtitle {
          margin: 0;
          font-size: 14px;
          color: #71717A;
          line-height: 1.5;
        }
        .profile-row {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
          padding: 32px 0;
          border-bottom: 1px solid #E4E4E7;
        }
        .profile-row:last-child {
          border-bottom: none;
        }
        @media (min-width: 768px) {
          .profile-row {
            grid-template-columns: 1fr 2fr;
          }
        }
        .profile-sec-title {
          margin: 0 0 4px 0;
          font-size: 14px;
          font-weight: 600;
          color: #111111;
        }
        .profile-sec-desc {
          margin: 0;
          font-size: 13px;
          line-height: 1.6;
          color: #71717A;
        }
        .profile-surface {
          background: #FFFFFF;
          border: 1px solid #E4E4E7;
          border-radius: 12px;
          padding: 24px;
        }
        .profile-label {
          display: block;
          font-size: 13px;
          font-weight: 500;
          color: #3F3F46;
          margin-bottom: 6px;
        }
        .profile-input {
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
        .profile-input:focus {
          outline: none;
          border-color: #111111;
        }
        .profile-input[readonly] {
          background: #FAFAFA;
          color: #71717A;
          cursor: not-allowed;
        }
        .profile-btn-primary {
          background: #111111;
          color: #FFFFFF;
          border: 1px solid #111111;
          border-radius: 8px;
          padding: 8px 16px;
          font-size: 14px;
          font-weight: 500;
          font-family: inherit;
          cursor: pointer;
          transition: background-color 0.15s ease, opacity 0.15s ease;
        }
        .profile-btn-primary:hover:not(:disabled) {
          background: #27272A;
        }
        .profile-btn-primary:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .profile-btn-secondary {
          background: #FFFFFF;
          color: #3F3F46;
          border: 1px solid #E4E4E7;
          border-radius: 8px;
          padding: 7px 14px;
          font-size: 13px;
          font-weight: 500;
          font-family: inherit;
          text-decoration: none;
          cursor: pointer;
        }
        .profile-btn-secondary:hover {
          background: #FAFAFA;
          color: #111111;
        }
        .profile-btn-danger {
          background: #FFFFFF;
          color: #DC2626;
          border: 1px solid #FECACA;
          border-radius: 8px;
          padding: 8px 16px;
          font-size: 14px;
          font-weight: 500;
          font-family: inherit;
          cursor: pointer;
        }
        .profile-btn-danger:hover {
          background: #FEF2F2;
        }
      `}</style>

      <div className="profile-container">
        <header className="profile-header">
          <div>
            <h1 className="profile-title">Account</h1>
            <p className="profile-subtitle">
              Manage your personal details, institutional role, and active session.
            </p>
          </div>
          <Link to="/" className="profile-btn-secondary">Back to portal</Link>
        </header>

        {error && (
          <div role="alert" style={{ marginTop: 20, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13, borderRadius: 8, padding: 12 }}>
            {error}
          </div>
        )}

        {successMsg && (
          <div style={{ marginTop: 20, background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: 13, borderRadius: 8, padding: 12 }}>
            {successMsg}
          </div>
        )}

        {loading ? (
          <div style={{ padding: '48px 0', fontSize: 14, color: '#71717A' }}>Loading account...</div>
        ) : !profile ? (
          <div style={{ padding: '40px 0' }}>
            <div className="profile-surface" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#111111' }}>Sign in required</div>
                <div style={{ fontSize: 13, color: '#71717A', marginTop: 2 }}>Authenticate to view and edit your account settings.</div>
              </div>
              <Link to="/login" className="profile-btn-primary" style={{ textDecoration: 'none' }}>Sign in</Link>
            </div>
          </div>
        ) : (
          <>
            {/* Section 1: Identity & Avatar */}
            <section className="profile-row">
              <div>
                <h2 className="profile-sec-title">Profile</h2>
                <p className="profile-sec-desc">Your account identity displayed across portals.</p>
              </div>
              <div className="profile-surface" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  {profile.avatar ? (
                    <img
                      src={profile.avatar}
                      alt={name || 'Avatar'}
                      style={{ width: 64, height: 64, borderRadius: '9999px', border: '1px solid #E4E4E7', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{ width: 64, height: 64, borderRadius: '9999px', background: '#111111', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 18 }}>
                      {initials}
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#111111' }}>{profile.full_name || profile.name}</div>
                    <div style={{ fontSize: 13, color: '#71717A', marginTop: 2 }}>{profile.email}</div>
                  </div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 500, color: '#52525B', background: '#FAFAFA', border: '1px solid #E4E4E7', borderRadius: 6, padding: '4px 10px', textTransform: 'capitalize' }}>
                  {profile.role || 'User'}
                </span>
              </div>
            </section>

            {/* Section 2: Personal Details Form */}
            <section className="profile-row">
              <div>
                <h2 className="profile-sec-title">Personal details</h2>
                <p className="profile-sec-desc">Update your name, department, and contact information.</p>
              </div>
              <form className="profile-surface" onSubmit={handleSaveProfile}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
                  <div>
                    <label htmlFor="profName" className="profile-label">Full name</label>
                    <input
                      id="profName"
                      type="text"
                      required
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="profile-input"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
                    <div>
                      <label htmlFor="profEmail" className="profile-label">Email address</label>
                      <input
                        id="profEmail"
                        type="email"
                        value={profile.email || ''}
                        readOnly
                        className="profile-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="profRole" className="profile-label">Role</label>
                      <input
                        id="profRole"
                        type="text"
                        value={profile.role || ''}
                        readOnly
                        className="profile-input"
                        style={{ textTransform: 'capitalize' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
                    <div>
                      <label htmlFor="profDept" className="profile-label">Department</label>
                      <input
                        id="profDept"
                        type="text"
                        value={department}
                        onChange={e => setDepartment(e.target.value)}
                        placeholder="Computer Science"
                        className="profile-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="profDesig" className="profile-label">Designation</label>
                      <input
                        id="profDesig"
                        type="text"
                        value={designation}
                        onChange={e => setDesignation(e.target.value)}
                        placeholder="Lecturer / Student"
                        className="profile-input"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="profPhone" className="profile-label">Phone</label>
                    <input
                      id="profPhone"
                      type="tel"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      placeholder="+92 300 0000000"
                      className="profile-input"
                    />
                  </div>
                </div>

                <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" disabled={saving} className="profile-btn-primary">
                    {saving ? 'Saving...' : 'Save changes'}
                  </button>
                </div>
              </form>
            </section>

            {/* Section 3: Session & Sign Out */}
            <section className="profile-row">
              <div>
                <h2 className="profile-sec-title">Session</h2>
                <p className="profile-sec-desc">End your authenticated session on this device.</p>
              </div>
              <div className="profile-surface" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ fontSize: 13, color: '#52525B' }}>
                  Signed in via JWT session token.
                </div>
                <button type="button" onClick={handleLogout} className="profile-btn-danger">
                  Sign out
                </button>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

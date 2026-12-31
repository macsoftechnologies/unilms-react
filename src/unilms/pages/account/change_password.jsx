import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../../services/api';
import { useAuth } from '../../context/AuthContext';

// After a password change every old session ends, so the user signs in again on their own portal.
const loginFor = (role) => {
  switch (String(role || '').toLowerCase()) {
    case 'student': return '/unilms/lms/login';
    case 'parent': return '/unilms/parent/login';
    case 'super_admin': return '/superadmin/login';
    default: return '/unilms/org/login';
  }
};

const rules = (pw) => [
  { ok: pw.length >= 8, label: 'At least 8 characters' },
  { ok: /[A-Za-z]/.test(pw), label: 'At least one letter' },
  { ok: /\d/.test(pw), label: 'At least one number' },
];

/** Shown when an account still has a password chosen by someone else, and from the profile menu. */
const ChangePassword = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const mustChange = Boolean(user?.must_change_password);
  const checks = rules(newPassword);
  const valid = checks.every((c) => c.ok) && newPassword === confirm && currentPassword.length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirm) {
      setError('The two new passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await apiClient.post('/auth/change-password', { currentPassword, newPassword });
      // The server ends all sessions for this account when the password changes,
      // so refreshing the old session fails. Sign out cleanly and go to the right login page.
      const role = user?.role;
      const orgCode = localStorage.getItem('unilms_tenant_code') || '';
      sessionStorage.setItem('unilms_login_notice', 'Password changed. Please sign in with your new password.');
      if (orgCode) sessionStorage.setItem('unilms_last_org_code', orgCode);
      logout();
      navigate(loginFor(role), { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Could not change the password.');
    } finally {
      setSaving(false);
    }
  };

  const input = {
    width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)',
    fontSize: '13.5px', boxSizing: 'border-box', marginTop: '6px',
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F4F7FE', padding: '20px', fontFamily: "'Inter', sans-serif" }}>
      <form onSubmit={handleSubmit} style={{ width: '100%', maxWidth: '420px', background: 'var(--c-surface)', borderRadius: '16px', padding: '20px', boxShadow: '0 10px 30px rgba(15,23,42,0.08)' }}>
        <h2 style={{ margin: '0 0 6px', fontSize: '18px', color: 'var(--c-text-strong)' }}>Change your password</h2>
        <p style={{ margin: '0 0 20px', fontSize: '13px', color: 'var(--c-text-muted)' }}>
          {mustChange
            ? 'Your password was set by your administrator. Choose your own password to continue.'
            : 'Choose a new password for your account.'}
        </p>

        <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--c-text)' }}>
          Current password
          <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} style={input} required />
        </label>
        <div style={{ height: '14px' }} />
        <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--c-text)' }}>
          New password
          <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={input} required />
        </label>
        <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', fontSize: '12px' }}>
          {checks.map((c) => (
            <li key={c.label} style={{ color: c.ok ? '#059669' : '#94A3B8' }}>{c.ok ? '✓' : '•'} {c.label}</li>
          ))}
        </ul>
        <div style={{ height: '14px' }} />
        <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--c-text)' }}>
          Confirm new password
          <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={input} required />
        </label>
        {confirm && newPassword !== confirm && (
          <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--c-danger-fg)', fontWeight: 600 }}>
            Passwords do not match.
          </div>
        )}

        {error && (
          <div style={{ marginTop: '14px', padding: '10px 12px', borderRadius: '8px', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '13px' }}>{error}</div>
        )}

        <button type="submit" disabled={!valid || saving} style={{ marginTop: '20px', width: '100%', padding: '11px', borderRadius: '8px', border: 'none', background: valid ? '#4F46E5' : '#A5B4FC', color: '#fff', fontWeight: 700, fontSize: '13.5px', cursor: valid ? 'pointer' : 'not-allowed' }}>
          {saving ? 'Saving…' : 'Save new password'}
        </button>
{/* Opened from the profile menu (not forced): offer a way back instead of signing out. */}
        {!mustChange && (
          <button type="button" onClick={() => navigate(-1)} style={{ marginTop: '10px', width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', fontSize: '13px', cursor: 'pointer' }}>
            Cancel
          </button>
        )}
        {mustChange && (
                  <button type="button" onClick={() => { logout(); navigate('/', { replace: true }); }} style={{ marginTop: '10px', width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', fontSize: '13px', cursor: 'pointer' }}>
          Sign out
        </button>
        )}
      </form>
    </div>
  );
};

export default ChangePassword;

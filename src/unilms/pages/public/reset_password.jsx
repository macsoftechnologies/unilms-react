import React, { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import apiClient from '../../services/api';
import { notify } from '../../utils/notify';

const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const defaultType = searchParams.get('type') || '';
  const [email, setEmail] = useState('');
  const [tenantCode, setTenantCode] = useState('');
  const [userType, setUserType] = useState(defaultType);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post('/auth/forgot-password', {
        email,
        tenantCode: userType === 'superadmin' ? undefined : tenantCode.trim() || undefined,
        userType: userType || undefined,
      });
      setDoneMsg(res?.data?.message || res?.message || 'If an account exists, a reset link has been sent.');
    } catch (err) {
      notify(err?.response?.data?.message || 'Request failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      notify('Password must be at least 8 characters and include at least one letter and one number.', 'warning');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('Passwords do not match.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.post('/auth/reset-password', { token, newPassword });
      setDoneMsg(res?.data?.message || res?.message || 'Password reset successfully.');
    } catch (err) {
      notify(err?.response?.data?.message || 'Reset failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F3F4F6', padding: '20px' }}>
      <div style={{ maxWidth: '420px', width: '100%', background: 'var(--c-surface)', borderRadius: '16px', padding: '28px', boxShadow: '0 10px 30px rgba(0,0,0,0.08)' }}>
        <h3 style={{ marginTop: 0, fontWeight: 700 }}>{token ? 'Set New Password' : 'Forgot Password'}</h3>
        {doneMsg ? (
          <div style={{ padding: '14px', background: 'var(--c-success-bg)', color: '#065F46', borderRadius: '8px', marginBottom: '16px' }}>
            {doneMsg}
          </div>
        ) : token ? (
          <form onSubmit={handleReset} style={{ display: 'grid', gap: '12px' }}>
            <input type="password" className="form-control" placeholder="New Password (8+ chars, letter & number)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
            <input type="password" className="form-control" placeholder="Confirm Password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Updating...' : 'Reset Password'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRequestReset} style={{ display: 'grid', gap: '12px' }}>
            <p style={{ fontSize: '13px', color: 'var(--c-text-muted)', margin: 0 }}>Enter your registered email address and institution code to receive a single-use password reset link.</p>
            {userType !== 'superadmin' && (
              <input type="text" className="form-control" placeholder="Institution Code (e.g. BCE)" value={tenantCode} onChange={(e) => setTenantCode(e.target.value.toUpperCase())} />
            )}
            <input type="email" className="form-control" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <div style={{ fontSize: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input type="checkbox" checked={userType === 'superadmin'} onChange={(e) => setUserType(e.target.checked ? 'superadmin' : '')} />
                Super Admin account
              </label>
            </div>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        )}
        <div style={{ marginTop: '14px', textAlign: 'center', fontSize: '13px' }}>
          <Link to="/unilms/login">Back to Login</Link>
        </div>
      </div>
    </div>
  );
};

export default ResetPasswordPage;

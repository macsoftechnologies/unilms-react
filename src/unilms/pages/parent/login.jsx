import React, { useState, useEffect } from 'react';
import AuthShell from '../../components/ui/AuthShell';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';

const ParentLogin = () => {
  const navigate = useNavigate();
  const { login, logout } = useAuth();
  const { tenant } = useTenant();
  const [orgCode, setOrgCode] = useState(sessionStorage.getItem('unilms_last_org_code') || tenant?.code || localStorage.getItem('unilms_tenant_code') || '');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [error, setError] = useState(null);
  const [loginNotice] = useState(() => {
    const n = sessionStorage.getItem('unilms_login_notice');
    sessionStorage.removeItem('unilms_login_notice');
    return n;
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const storedTheme = localStorage.getItem('theme') || localStorage.getItem('unilms_student_mode') || localStorage.getItem('org_theme_mode');
    if (storedTheme === 'dark' || document.body.classList.contains('dark-mode')) {
      setIsDarkMode(true);
      document.documentElement.classList.add('dark-mode');
      document.body.classList.add('dark-mode');
    } else {
      setIsDarkMode(false);
      document.documentElement.classList.remove('dark-mode');
      document.body.classList.remove('dark-mode');
    }
  }, []);

  const toggleTheme = () => {
    if (isDarkMode) {
      setIsDarkMode(false);
      document.documentElement.classList.remove('dark-mode');
      document.body.classList.remove('dark-mode');
      localStorage.setItem('theme', 'light');
      localStorage.setItem('unilms_student_mode', 'light');
      localStorage.setItem('org_theme_mode', 'light');
    } else {
      setIsDarkMode(true);
      document.documentElement.classList.add('dark-mode');
      document.body.classList.add('dark-mode');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('unilms_student_mode', 'dark');
      localStorage.setItem('org_theme_mode', 'dark');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login({
        orgCode: orgCode.trim().toUpperCase(),
        identifier,
        password,
        role: 'parent',
      });
      if (res.success) {
        const returnedRole = (res.user?.role || '').toLowerCase().trim();
        if (returnedRole !== 'parent') {
          logout();
          if (returnedRole === 'student') {
            setError('Student account detected. Please sign in via the Student LMS Portal at /lms/login.');
          } else if (returnedRole === 'admin' || returnedRole === 'campus_admin') {
            setError('Administrator account detected. Please sign in via the Organization Admin Portal at /org/login.');
          } else if (returnedRole === 'faculty') {
            setError('Faculty account detected. Please sign in via the Faculty Portal at /org/login.');
          } else if (returnedRole === 'super_admin' || returnedRole === 'superadmin') {
            setError('Super Admin account detected. Please sign in via the Super Admin Portal at /superadmin/login.');
          } else {
            setError('Access denied. This portal is strictly reserved for Parents.');
          }
          return;
        }
        navigate('/unilms/parent/dashboard');
      } else {
        setError(res.error || 'Authentication failed. Please check mobile/roll number and password.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server connection error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      role="parent"
      tenantName={tenant?.name}
      title={'Welcome, parent'}
      subtitle="Your child's attendance, marks and fees in one place."
      points={[
        { icon: 'fa-calendar-check', text: 'Daily attendance updates' },
        { icon: 'fa-award', text: 'Marks and results as they come' },
        { icon: 'fa-indian-rupee-sign', text: 'Pay fees and download receipts' },
      ]}
      isDarkMode={isDarkMode}
      onToggleTheme={toggleTheme}
      error={error}
      photo="parent.jpg"
    >
          <div style={{ marginBottom: '18px', textAlign: 'left' }}>
            <div className="auth-eyebrow"><i className="fa-solid fa-people-roof" aria-hidden="true"></i> Parent</div>
            <h2 style={{ fontSize: '26px', fontWeight: 700, margin: '0 0 4px', letterSpacing: '-0.02em', color: isDarkMode ? '#F1F5F9' : '#0F172A' }}>Sign in</h2>
            <div style={{ fontSize: '13px', color: isDarkMode ? '#94A3B8' : '#6B7280' }}>Use your college code and registered mobile number.</div>
          </div>


        {loginNotice && (
          <div role="status" style={{ background: 'var(--c-success-bg)', color: '#166534', border: '1px solid #BBF7D0', padding: '10px 12px', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>
            <i className="fa-solid fa-circle-check" style={{ marginRight: 6 }}></i>{loginNotice}
          </div>
        )}
        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '10px',
            padding: '10px 14px',
            marginBottom: '16px',
            fontSize: '13px',
            color: 'var(--c-danger-fg)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <i className="fa-solid fa-circle-exclamation"></i>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} style={{ textAlign: 'left' }}>
          {/* Organization Code Input */}
          <div style={{ marginBottom: '18px' }}>
            <label style={{
              display: 'block',
              marginBottom: '7px',
              fontSize: '12px',
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              color: isDarkMode ? '#CBD5E1' : '#475569'
            }}>
              Campus / Organization Code
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <i className="fa-solid fa-building-columns" style={{
                position: 'absolute',
                left: '14px',
                color: isDarkMode ? '#64748B' : '#94A3B8',
                fontSize: '14px'
              }}></i>
              <input 
                type="text" 
                name="org_code" 
                value={orgCode}
                onChange={(e) => setOrgCode(e.target.value.toUpperCase())}
                required 
                autoFocus 
                placeholder="e.g. AIT, SXG"
                style={{
                  width: '100%',
                  padding: '12px 14px 12px 40px',
                  border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                  borderRadius: '10px',
                  background: isDarkMode ? '#1B212E' : '#F8FAFC',
                  color: isDarkMode ? '#F8FAFC' : '#0F172A',
                  fontSize: '14px',
                  fontWeight: '700',
                  letterSpacing: '0.8px',
                  boxSizing: 'border-box',
                  outline: 'none',
                  transition: 'all 0.2s ease'
                }}
              />
            </div>
          </div>

          {/* Mobile / Roll Number Input */}
          <div style={{ marginBottom: '18px' }}>
            <label style={{
              display: 'block',
              marginBottom: '7px',
              fontSize: '12px',
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              color: isDarkMode ? '#CBD5E1' : '#475569'
            }}>
              Registered Mobile or Roll Number
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <i className="fa-solid fa-phone" style={{
                position: 'absolute',
                left: '14px',
                color: isDarkMode ? '#64748B' : '#94A3B8',
                fontSize: '13px'
              }}></i>
              <input 
                type="text" 
                name="parent_identifier" 
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required 
                autoFocus 
                placeholder="e.g. 9876543210 or 26CSE001"
                style={{
                  width: '100%',
                  padding: '12px 14px 12px 40px',
                  border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                  borderRadius: '10px',
                  background: isDarkMode ? '#1B212E' : '#F8FAFC',
                  color: isDarkMode ? '#F8FAFC' : '#0F172A',
                  fontSize: '14px',
                  fontWeight: '500',
                  boxSizing: 'border-box',
                  outline: 'none',
                  transition: 'all 0.2s ease'
                }}
              />
            </div>
          </div>

          {/* Password Input */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '7px'
            }}>
              <label style={{
                fontSize: '12px',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                color: isDarkMode ? '#CBD5E1' : '#475569'
              }}>
                Password
              </label>
              <Link to="/unilms/forgot-password" style={{ fontSize: '12px', color: 'var(--c-brand)', textDecoration: 'none', fontWeight: '600' }}>
                Forgot?
              </Link>
            </div>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <i className="fa-solid fa-lock" style={{
                position: 'absolute',
                left: '14px',
                color: isDarkMode ? '#64748B' : '#94A3B8',
                fontSize: '13px'
              }}></i>
              <input 
                type={showPassword ? "text" : "password"} 
                name="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required 
                placeholder="Enter password"
                style={{
                  width: '100%',
                  padding: '12px 40px 12px 40px',
                  border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                  borderRadius: '10px',
                  background: isDarkMode ? '#1B212E' : '#F8FAFC',
                  color: isDarkMode ? '#F8FAFC' : '#0F172A',
                  fontSize: '14px',
                  fontWeight: '500',
                  boxSizing: 'border-box',
                  outline: 'none',
                  transition: 'all 0.2s ease'
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: isDarkMode ? '#94A3B8' : '#64748B',
                  fontSize: '14px',
                  padding: '4px'
                }}
                title={showPassword ? "Hide password" : "Show password"}
              >
                <i className={showPassword ? "fa-solid fa-eye-slash" : "fa-solid fa-eye"}></i>
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button 
            type="submit" 
            disabled={loading}
            style={{
              width: '100%',
              background: loading ? '#64748b' : 'var(--c-brand, #4F46E5)',
              color: '#ffffff',
              border: 'none',
              padding: '13px',
              borderRadius: '10px',
              fontSize: '15px',
              fontWeight: '700',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: 'none',
              transition: 'all 0.2s ease'
            }}
          >
            <i className={loading ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-arrow-right-to-bracket"}></i>
            <span>{loading ? 'Signing in…' : 'Sign in'}</span>
          </button>
        </form>
    </AuthShell>
  );
};

export default ParentLogin;
import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';
import AuthShell from '../../components/ui/AuthShell';

const OrgLogin = () => {
  const navigate = useNavigate();
  const { login, logout } = useAuth();
  const { tenant } = useTenant();
  const [orgCode, setOrgCode] = useState(sessionStorage.getItem('unilms_last_org_code') || tenant?.code || localStorage.getItem('unilms_tenant_code') || '');
  const [employeeCode, setEmployeeCode] = useState('');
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login({
        orgCode: orgCode.trim().toUpperCase(),
        identifier: employeeCode,
        password,
        role: 'campus_admin',
      });
      if (res.success) {
        const returnedRole = (res.user?.role || '').toLowerCase().trim();
        if (returnedRole === 'student') {
          logout();
          setError('Student account detected. Please sign in via the Student LMS Portal at /lms/login.');
          return;
        }
        if (returnedRole === 'parent') {
          logout();
          setError('Parent account detected. Please sign in via the Parent Portal at /parent/login.');
          return;
        }
        if (returnedRole === 'super_admin' || returnedRole === 'superadmin') {
          logout();
          setError('Super Admin account detected. Please sign in via the Super Admin Portal at /superadmin/login.');
          return;
        }
        if (res.user?.must_change_password) {
          navigate('/unilms/change-password');
        } else if (returnedRole === 'faculty') {
          navigate('/unilms/faculty/dashboard');
        } else {
          navigate('/unilms/org/admissions/dashboard');
        }
      } else {
        setError(res.error || 'Authentication failed. Please verify employee code and password.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server connection error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      role="staff"
      tenantName={tenant?.name}
      title={(new URLSearchParams(window.location.search).get('portal') === 'faculty' || new URLSearchParams(window.location.search).get('role') === 'faculty') ? 'Welcome back, teacher' : 'Welcome back'}
      subtitle="Attendance, marks, fees and college work, all in one place."
      points={[
        { icon: 'fa-calendar-check', text: 'Take attendance in seconds' },
        { icon: 'fa-file-pen', text: 'Enter marks and track outcomes' },
        { icon: 'fa-indian-rupee-sign', text: 'Collect fees and print receipts' },
      ]}
      isDarkMode={isDarkMode}
      onToggleTheme={toggleTheme}
      error={error}
      photo="staff.jpg"
    >
          <div style={{ marginBottom: '18px' }}>
            <div className="auth-eyebrow">
              <i className="fa-solid fa-shield-halved" aria-hidden="true"></i>
              {new URLSearchParams(window.location.search).get('portal') === 'faculty' || new URLSearchParams(window.location.search).get('role') === 'faculty'
                ? 'Teachers and staff'
                : 'College staff'}
            </div>
            <h2 style={{ fontSize: '26px', fontWeight: 700, margin: '0 0 4px', letterSpacing: '-0.02em', color: isDarkMode ? '#F1F5F9' : '#0F172A' }}>Sign in</h2>
            <div style={{ fontSize: '13px', color: isDarkMode ? '#94A3B8' : '#6B7280' }}>Use your college code and staff ID.</div>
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
              borderRadius: '8px',
              padding: '8px 12px',
              marginBottom: '12px',
              fontSize: '12.5px',
              color: 'var(--c-danger-fg)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <i className="fa-solid fa-circle-exclamation"></i>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: '18px' }}>
              <label 
                htmlFor="org_code"
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '6px',
                  color: isDarkMode ? '#CBD5E1' : '#475569'
                }}
              >
                CAMPUS / ORGANIZATION CODE
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <i className="fa-solid fa-building-columns" style={{
                  position: 'absolute',
                  left: '15px',
                  color: isDarkMode ? '#64748B' : '#94A3B8',
                  fontSize: '14px'
                }}></i>
                <input 
                  type="text" 
                  id="org_code" 
                  name="org_code" 
                  autoComplete="off"
                  placeholder="e.g. AIT, SXG, HAE" 
                  value={orgCode} 
                  onChange={(e) => setOrgCode(e.target.value.toUpperCase())} 
                  required 
                  autoFocus 
                  style={{
                    width: '100%',
                    padding: '12px 14px 12px 42px',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    fontWeight: '700',
                    letterSpacing: '0.8px',
                    background: isDarkMode ? '#1B212E' : '#F8FAFC',
                    color: isDarkMode ? '#F8FAFC' : '#0F172A',
                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                    borderRadius: '10px',
                    outline: 'none',
                    boxSizing: 'border-box',
                    transition: 'all 0.2s ease'
                  }}
                />
              </div>
            </div>

            <div style={{ marginBottom: '18px' }}>
              <label 
                htmlFor="employee_code"
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '6px',
                  color: isDarkMode ? '#CBD5E1' : '#475569'
                }}
              >
                EMPLOYEE ID / EMAIL ADDRESS / STAFF CODE
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <i className="fa-solid fa-id-badge" style={{
                  position: 'absolute',
                  left: '15px',
                  color: isDarkMode ? '#64748B' : '#94A3B8',
                  fontSize: '14px'
                }}></i>
                <input 
                  type="text" 
                  id="employee_code" 
                  name="employee_code" 
                  placeholder="e.g. Employee ID or official email" 
                  value={employeeCode} 
                  onChange={(e) => setEmployeeCode(e.target.value)} 
                  required 
                  autoFocus 
                  style={{
                    width: '100%',
                    padding: '12px 14px 12px 42px',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    fontWeight: '500',
                    background: isDarkMode ? '#1B212E' : '#F8FAFC',
                    color: isDarkMode ? '#F8FAFC' : '#0F172A',
                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                    borderRadius: '10px',
                    outline: 'none',
                    boxSizing: 'border-box',
                    transition: 'all 0.2s ease'
                  }}
                />
              </div>
            </div>

            <div style={{ marginBottom: '22px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px'
              }}>
                <label 
                  htmlFor="password"
                  style={{
                    fontSize: '12px',
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    color: isDarkMode ? '#CBD5E1' : '#475569'
                  }}
                >
                  PASSWORD
                </label>
                <Link to="/unilms/forgot-password" style={{ fontSize: '12px', color: isDarkMode ? '#A5B4FC' : 'var(--c-brand)', textDecoration: 'none', fontWeight: '600' }}>
                  Forgot?
                </Link>
              </div>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <i className="fa-solid fa-lock" style={{
                  position: 'absolute',
                  left: '15px',
                  color: isDarkMode ? '#64748B' : '#94A3B8',
                  fontSize: '14px'
                }}></i>
                <input 
                  type={showPassword ? "text" : "password"}
                  id="password" 
                  name="password" 
                  placeholder="••••••••" 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  required 
                  style={{
                    width: '100%',
                    padding: '12px 40px 12px 42px',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    fontWeight: '500',
                    background: isDarkMode ? '#1B212E' : '#F8FAFC',
                    color: isDarkMode ? '#F8FAFC' : '#0F172A',
                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                    borderRadius: '10px',
                    outline: 'none',
                    boxSizing: 'border-box',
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

            <button 
              type="submit" 
              disabled={loading}
              style={{
                width: '100%',
                padding: '11px',
                background: loading ? '#64748b' : 'var(--c-brand, #4F46E5)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontFamily: "var(--font-sans)",
                fontSize: '14.5px',
                fontWeight: '700',
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: isDarkMode ? '0 4px 16px rgba(79, 70, 229, 0.5)' : '0 6px 18px rgba(79, 70, 229, 0.3)',
                transition: 'all 0.2s ease',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <span>{loading ? 'Signing in…' : 'Sign in'}</span>
              <i className={loading ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-arrow-right"} style={{ fontSize: '12px' }}></i>
            </button>
          </form>

    </AuthShell>
  );
};

export default OrgLogin;
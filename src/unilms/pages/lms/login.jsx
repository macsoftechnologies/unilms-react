import React, { useState, useEffect } from 'react';
import AuthShell from '../../components/ui/AuthShell';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';

const LmsLogin = () => {
  const navigate = useNavigate();
  const { login, logout } = useAuth();
  const { tenant, currentTenant } = useTenant();
  const [orgCode, setOrgCode] = useState(sessionStorage.getItem('unilms_last_org_code') || currentTenant?.code || tenant?.code || localStorage.getItem('unilms_tenant_code') || '');
  const [rollNumber, setRollNumber] = useState('');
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
        identifier: rollNumber,
        password,
        role: 'student',
        orgCode: orgCode.trim().toUpperCase(),
      });
      if (res.success) {
        const returnedRole = (res.user?.role || '').toLowerCase().trim();
        if (returnedRole !== 'student') {
          logout();
          if (returnedRole === 'admin' || returnedRole === 'campus_admin') {
            setError('Administrator account detected. Please sign in via the Organization Admin Portal at /org/login.');
          } else if (returnedRole === 'faculty') {
            setError('Faculty account detected. Please sign in via the Faculty Portal at /org/login.');
          } else if (returnedRole === 'parent') {
            setError('Parent account detected. Please sign in via the Parent Portal at /parent/login.');
          } else if (returnedRole === 'super_admin' || returnedRole === 'superadmin') {
            setError('Super Admin account detected. Please sign in via the Super Admin Portal at /superadmin/login.');
          } else {
            setError('Access denied. This portal is strictly reserved for Students.');
          }
          return;
        }
        navigate('/unilms/lms/dashboard');
      } else {
        setError(res.error || 'Authentication failed. Please verify roll number and password.');
      }
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      role="student"
      tenantName={currentTenant?.name || tenant?.name}
      title={'Welcome back, student'}
      subtitle="Classes, assignments, results and fees, all in one place."
      points={[
        { icon: 'fa-calendar-day', text: 'See today\'s classes at a glance' },
        { icon: 'fa-list-check', text: 'Submit assignments and take quizzes' },
        { icon: 'fa-chart-line', text: 'Track attendance and results' },
      ]}
      isDarkMode={isDarkMode}
      onToggleTheme={toggleTheme}
      error={error}
      photo="student.jpg"
    >
          <div style={{ marginBottom: '18px', textAlign: 'left' }}>
            <div className="auth-eyebrow"><i className="fa-solid fa-user-graduate" aria-hidden="true"></i> Student</div>
            <h2 style={{ fontSize: '26px', fontWeight: 700, margin: '0 0 4px', letterSpacing: '-0.02em', color: isDarkMode ? '#F1F5F9' : '#0F172A' }}>Sign in</h2>
            <div style={{ fontSize: '13px', color: isDarkMode ? '#94A3B8' : '#6B7280' }}>Use your college code and roll number.</div>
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

          <form onSubmit={handleLogin} id="studentLoginForm">
            {/* Campus Code Input */}
            <div style={{ marginBottom: '12px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '12px',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                color: isDarkMode ? '#CBD5E1' : '#475569',
                marginBottom: '5px'
              }}>
                <span>Campus / Organization Code</span>
                <span style={{ fontSize: '12px', color: isDarkMode ? '#64748B' : '#94A3B8', fontWeight: '500', textTransform: 'none' }}>e.g. AIT, SXG</span>
              </div>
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
                  id="orgCodeInput"
                  placeholder="Enter Campus Code (e.g. AIT)"
                  required
                  autoFocus
                  value={orgCode}
                  onChange={(e) => setOrgCode(e.target.value.toUpperCase())}
                  style={{
                    width: '100%',
                    padding: '10px 14px 10px 40px',
                    fontSize: '13.5px',
                    fontFamily: 'inherit',
                    fontWeight: '700',
                    letterSpacing: '0.8px',
                    background: isDarkMode ? '#1B212E' : '#F8FAFC',
                    color: isDarkMode ? '#F8FAFC' : '#0F172A',
                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                    borderRadius: '8px',
                    outline: 'none',
                    boxSizing: 'border-box',
                    transition: 'all 0.2s ease'
                  }}
                />
              </div>
            </div>

            {/* Roll Number Input */}
            <div style={{ marginBottom: '12px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '12px',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                color: isDarkMode ? '#CBD5E1' : '#475569',
                marginBottom: '5px'
              }}>
                <span>Student Roll Number</span>
                <span style={{ fontSize: '12px', color: isDarkMode ? '#64748B' : '#94A3B8', fontWeight: '500', textTransform: 'none' }}>e.g. 26CSE001</span>
              </div>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <i className="fa-solid fa-id-card" style={{
                  position: 'absolute',
                  left: '14px',
                  color: isDarkMode ? '#64748B' : '#94A3B8',
                  fontSize: '14px'
                }}></i>
                <input
                  type="text"
                  name="roll_number"
                  id="rollNumberInput"
                  placeholder="Enter student roll number"
                  required
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px 10px 40px',
                    fontSize: '13.5px',
                    fontFamily: 'inherit',
                    fontWeight: '500',
                    background: isDarkMode ? '#1B212E' : '#F8FAFC',
                    color: isDarkMode ? '#F8FAFC' : '#0F172A',
                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                    borderRadius: '8px',
                    outline: 'none',
                    boxSizing: 'border-box',
                    transition: 'all 0.2s ease'
                  }}
                />
              </div>
            </div>

            {/* Password Input */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '12px',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                color: isDarkMode ? '#CBD5E1' : '#475569',
                marginBottom: '5px'
              }}>
                <span>Password</span>
                <Link to="/unilms/forgot-password" style={{ fontSize: '12px', color: isDarkMode ? '#818CF8' : '#4F46E5', textDecoration: 'none', fontWeight: '600', textTransform: 'none' }}>
                  Forgot?
                </Link>
              </div>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <i className="fa-solid fa-lock" style={{
                  position: 'absolute',
                  left: '14px',
                  color: isDarkMode ? '#64748B' : '#94A3B8',
                  fontSize: '14px'
                }}></i>
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  id="passwordInput"
                  placeholder="••••••••"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 38px 10px 40px',
                    fontSize: '13.5px',
                    fontFamily: 'inherit',
                    fontWeight: '500',
                    background: isDarkMode ? '#1B212E' : '#F8FAFC',
                    color: isDarkMode ? '#F8FAFC' : '#0F172A',
                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                    borderRadius: '8px',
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
                    right: '10px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: isDarkMode ? '#94A3B8' : '#64748B',
                    fontSize: '13px',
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
              style={{
                width: '100%',
                padding: '11px',
                background: 'var(--c-brand)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontFamily: "var(--font-sans)",
                fontSize: '14.5px',
                fontWeight: '700',
                letterSpacing: '0.2px',
                cursor: 'pointer',
                boxShadow: isDarkMode ? '0 4px 16px rgba(79, 70, 229, 0.5)' : '0 6px 18px rgba(79, 70, 229, 0.3)',
                transition: 'all 0.2s ease',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <span>Sign in</span>
              <i className="fa-solid fa-arrow-right" style={{ fontSize: '12px' }}></i>
            </button>
          </form>
    </AuthShell>
  );
};

export default LmsLogin;
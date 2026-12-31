import React, { useState, useEffect } from 'react';
import AuthShell from '../../components/ui/AuthShell';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const CreatorLogin = () => {
  const navigate = useNavigate();
  const { login, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [error, setError] = useState(null);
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
        identifier: email,
        password,
        role: 'creator',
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
        navigate('/unilms/creator/courses');
      } else {
        setError(res.error || 'Authentication failed. Please verify email and password.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server connection error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      role="creator"
      tenantName={'UniLMS Studio'}
      title={'Welcome to the studio'}
      subtitle="Build courses and interview question sets for colleges."
      points={[
        { icon: 'fa-book-open', text: 'Build courses chapter by chapter' },
        { icon: 'fa-comments', text: 'Write interview question sets' },
        { icon: 'fa-paper-plane', text: 'Send to departments in a click' },
      ]}
      isDarkMode={isDarkMode}
      onToggleTheme={toggleTheme}
      error={error}
      photo="staff.jpg"
      hideRoleLinks
    >
          <div style={{ marginBottom: '18px', textAlign: 'left' }}>
            <div className="auth-eyebrow"><i className="fa-solid fa-clapperboard" aria-hidden="true"></i> Content Creator</div>
            <h2 style={{ fontSize: '26px', fontWeight: 700, margin: '0 0 4px', letterSpacing: '-0.02em', color: isDarkMode ? '#F1F5F9' : '#0F172A' }}>Sign in</h2>
            <div style={{ fontSize: '13px', color: isDarkMode ? '#94A3B8' : '#6B7280' }}>Sign in with your creator email.</div>
          </div>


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
          <div style={{ marginBottom: '16px', fontSize: '12.5px', color: isDarkMode ? '#94A3B8' : '#64748B', lineHeight: 1.5 }}>
            Use the account the UniLMS team created for you. Teachers open the Course Studio from their own portal.
          </div>

          {/* Email Input */}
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
              Creator Email Address
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <i className="fa-solid fa-envelope" style={{
                position: 'absolute',
                left: '14px',
                color: isDarkMode ? '#64748B' : '#94A3B8',
                fontSize: '13px'
              }}></i>
              <input 
                type="email" 
                id="creatorEmail"
                name="email" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required 
                autoFocus 
                placeholder="creator@unilms.in"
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
              <a href="#forgot" onClick={(e) => e.preventDefault()} style={{ fontSize: '12px', color: isDarkMode ? '#A5B4FC' : 'var(--c-brand)', textDecoration: 'none', fontWeight: '600' }}>
                Forgot?
              </a>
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
                id="creatorPass"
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
              background: loading ? '#64748b' : 'linear-gradient(135deg, #7C3AED 0%, #4F46E5 100%)',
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
              boxShadow: isDarkMode ? '0 4px 16px rgba(124, 58, 237, 0.45)' : '0 4px 14px rgba(124, 58, 237, 0.3)',
              transition: 'all 0.2s ease'
            }}
          >
            <span>{loading ? 'Authenticating with Campus Server...' : 'Launch Creator Studio'}</span>
            <i className={loading ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-arrow-right"} style={{ fontSize: '13px' }}></i>
          </button>
        </form>
    </AuthShell>
  );
};

export default CreatorLogin;
import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';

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
    <div 
      className="org-auth-wrapper"
      style={{
        backgroundColor: isDarkMode ? '#0B0E14' : '#F4F7FE',
        color: isDarkMode ? '#F8FAFC' : '#0F172A',
        minHeight: '100vh',
        width: '100vw',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        padding: '16px 20px',
        boxSizing: 'border-box',
        overflow: 'hidden',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        transition: 'background-color 0.25s ease'
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: `
        .org-login-card {
          position: relative;
          z-index: 2;
          width: 100%;
          max-width: 960px;
          border-radius: 20px;
          display: flex;
          overflow: hidden;
          max-height: 94vh;
          transition: all 0.25s ease;
        }
        @media (max-width: 860px) {
          .org-login-card {
            flex-direction: column;
            max-width: 460px;
            max-height: none;
          }
          .org-brand-panel {
            display: none !important;
          }
        }
        .org-feature-item {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 12px;
          font-weight: 500;
          color: #E9D5FF;
        }
        .org-feature-item i {
          color: #A855F7;
          font-size: 13px;
          flex-shrink: 0;
        }
      ` }} />

      {/* Back to Gateway */}
      <Link 
        to="/" 
        style={{ 
          position: 'absolute', 
          top: '20px', 
          left: '20px', 
          width: '38px', 
          height: '38px', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          background: isDarkMode ? '#151A24' : '#ffffff', 
          border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid #e2e8f0', 
          borderRadius: '50%', 
          color: isDarkMode ? '#C084FC' : '#7C3AED', 
          textDecoration: 'none', 
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)', 
          zIndex: 9999,
          transition: 'all 0.2s ease'
        }}
        title="Back to Gateway"
      >
        <i className="fa-solid fa-arrow-left"></i>
      </Link>

      {/* Dark / Light Mode Toggle Button */}
      <button 
        type="button" 
        onClick={toggleTheme}
        style={{
          position: 'absolute',
          top: '20px',
          right: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '7px 14px',
          borderRadius: '24px',
          border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid #cbd5e1',
          background: isDarkMode ? '#151A24' : '#ffffff',
          color: isDarkMode ? '#F8FAFC' : '#1e293b',
          fontSize: '12.5px',
          fontWeight: '600',
          cursor: 'pointer',
          boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
          zIndex: 9999,
          transition: 'all 0.2s ease'
        }}
      >
        <i className={isDarkMode ? "fa-solid fa-sun" : "fa-solid fa-moon"} style={{ color: isDarkMode ? "#FBBF24" : "#7C3AED" }}></i>
        <span>{isDarkMode ? "Light Mode" : "Dark Mode"}</span>
      </button>

      {/* Main Container Card */}
      <div 
        className="org-login-card"
        style={{
          background: isDarkMode ? '#151A24' : '#ffffff',
          border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid #E2E8F0',
          boxShadow: isDarkMode 
            ? '0 25px 65px -15px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(255, 255, 255, 0.08)' 
            : '0 20px 50px -10px rgba(109, 40, 217, 0.12), 0 1px 3px rgba(0, 0, 0, 0.05)'
        }}
      >
        {/* Left Brand Panel */}
        <div 
          className="org-brand-panel"
          style={{
            background: 'linear-gradient(135deg, #2E1065 0%, #4C1D95 50%, #6D28D9 100%)',
            color: 'white',
            padding: '30px 32px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            width: '360px',
            flexShrink: 0,
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              padding: '5px 12px',
              borderRadius: '20px',
              fontSize: '11.5px',
              fontWeight: '600',
              color: '#E9D5FF',
              marginBottom: '16px'
            }}>
              <i className="fa-solid fa-building-columns"></i> Campus Admin &amp; ERP Suite
            </div>

            <h1 style={{
              fontFamily: "'Outfit', sans-serif",
              fontSize: '23px',
              fontWeight: '800',
              lineHeight: 1.25,
              margin: '0 0 8px 0',
              color: '#ffffff'
            }}>
              Central Administration &amp; Governance
            </h1>

            <p style={{ fontSize: '12.5px', lineHeight: '1.5', color: '#DDD6FE', margin: '0 0 18px 0' }}>
              Integrated institutional operations: Department structures, timetable builder, fee collections, daybook ledgers, and platform RBAC settings.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <div className="org-feature-item">
                <i className="fa-solid fa-circle-check"></i>
                <span>Degree Programs, Cohorts &amp; Master Timetable</span>
              </div>
              <div className="org-feature-item">
                <i className="fa-solid fa-circle-check"></i>
                <span>Fee Invoices, Ledger Accounts &amp; Daybook</span>
              </div>
              <div className="org-feature-item">
                <i className="fa-solid fa-circle-check"></i>
                <span>Staff Directory, Payroll &amp; Access Permissions</span>
              </div>
              <div className="org-feature-item">
                <i className="fa-solid fa-circle-check"></i>
                <span>Admissions, Enquiries &amp; Offer Generation</span>
              </div>
              <div className="org-feature-item">
                <i className="fa-solid fa-circle-check"></i>
                <span>Real-Time Audit Logs &amp; Accreditation Metrics</span>
              </div>
            </div>
          </div>

          <div style={{ fontSize: '11.5px', color: '#C4B5FD', marginTop: '16px' }}>
            {tenant?.name || 'Institution Portal'} • Multi-Campus ERP
          </div>
        </div>

        {/* Right Form Panel */}
        <div 
          style={{
            flex: 1,
            padding: '26px 32px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            background: isDarkMode ? '#151A24' : '#ffffff',
            color: isDarkMode ? '#F8FAFC' : '#0F172A',
            transition: 'all 0.25s ease'
          }}
        >
          <div style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <div style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                background: isDarkMode ? 'rgba(168, 85, 247, 0.2)' : 'rgba(109, 40, 217, 0.1)',
                color: isDarkMode ? '#C084FC' : '#7C3AED',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '13px'
              }}>
                <i className="fa-solid fa-shield-halved"></i>
              </div>
              <span style={{
                fontSize: '11.5px',
                fontWeight: '700',
                color: isDarkMode ? '#C084FC' : '#7C3AED',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                {new URLSearchParams(window.location.search).get('portal') === 'faculty' || new URLSearchParams(window.location.search).get('role') === 'faculty'
                  ? 'Faculty & Staff Console'
                  : 'College Admin & Staff Console'}
              </span>
            </div>
            <h2 style={{
              fontFamily: "'Outfit', sans-serif",
              fontSize: '22px',
              fontWeight: '800',
              margin: '0 0 4px 0',
              color: isDarkMode ? '#FFFFFF' : '#0F172A',
              letterSpacing: '-0.3px'
            }}>
              {new URLSearchParams(window.location.search).get('portal') === 'faculty' || new URLSearchParams(window.location.search).get('role') === 'faculty'
                ? 'Faculty & Staff Login'
                : 'Institution Login'}
            </h2>
            <div style={{ fontSize: '12.5px', color: isDarkMode ? '#94A3B8' : '#64748B' }}>
              Sign in to manage admissions, academics, finances and ERP operations
            </div>
          </div>

          {loginNotice && (
            <div role="status" style={{ background: '#DCFCE7', color: '#166534', border: '1px solid #BBF7D0', padding: '10px 12px', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>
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
              color: '#ef4444',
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
                <Link to="/unilms/forgot-password" style={{ fontSize: '12px', color: isDarkMode ? '#C084FC' : '#7C3AED', textDecoration: 'none', fontWeight: '600' }}>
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
                background: loading ? '#64748b' : 'linear-gradient(135deg, #6D28D9 0%, #4C1D95 100%)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontFamily: "'Outfit', sans-serif",
                fontSize: '14.5px',
                fontWeight: '700',
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: isDarkMode ? '0 4px 16px rgba(109, 40, 217, 0.5)' : '0 6px 18px rgba(109, 40, 217, 0.3)',
                transition: 'all 0.2s ease',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <span>{loading ? 'Authenticating with Campus Server...' : 'Sign In to Admin ERP'}</span>
              <i className={loading ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-arrow-right"} style={{ fontSize: '12px' }}></i>
            </button>
          </form>

          <div style={{
            textAlign: 'center',
            marginTop: '14px',
            fontSize: '12px',
            color: isDarkMode ? '#94A3B8' : '#64748B'
          }}>
            Need student access?{' '}
            <Link to="/lms/login" style={{ color: isDarkMode ? '#C084FC' : '#7C3AED', textDecoration: 'none', fontWeight: '600' }}>
              Student LMS Portal &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrgLogin;
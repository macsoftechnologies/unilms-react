import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom';
import { useTenant } from '../../../context/TenantContext';
import { useAuth } from '../../../context/AuthContext';
import { isLmsFeatureOn } from '../../../utils/lmsFeatures';
import NotificationBell from '../../../components/NotificationBell';
import '../../../career.css';

const LmsCareerLayout = () => {
  const { currentTenant, tenant } = useTenant();
  const activeTenant = currentTenant || tenant;
  const isLmsEnabled = Boolean(activeTenant && (activeTenant.lmsEnabled === true || activeTenant.lms_enabled === true));
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const path = location.pathname;
  const user = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; } })();
  const studentInitial = (user.name || user.firstName || 'Student').charAt(0).toUpperCase();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [currentTheme, setCurrentTheme] = useState(() => {
    return localStorage.getItem('unilms_student_theme') || 'purple';
  });
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('unilms_student_mode') === 'dark';
  });
  const paletteRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme);
    document.body.setAttribute('data-theme', currentTheme);
    localStorage.setItem('unilms_student_theme', currentTheme);
  }, [currentTheme]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark-mode');
      document.body.classList.add('dark-mode');
      localStorage.setItem('unilms_student_mode', 'dark');
    } else {
      document.documentElement.classList.remove('dark-mode');
      document.body.classList.remove('dark-mode');
      localStorage.setItem('unilms_student_mode', 'light');
    }
  }, [isDarkMode]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (paletteRef.current && !paletteRef.current.contains(e.target)) {
        setShowPalette(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectTheme = (themeId) => {
    setCurrentTheme(themeId);
  };

  const handleToggleDarkMode = () => {
    setIsDarkMode((prev) => !prev);
  };

  const themesList = [
    { id: 'purple', name: 'Purple', color: '#6366f1' },
    { id: 'blue', name: 'Blue', color: '#2563eb' },
    { id: 'emerald', name: 'Emerald', color: '#059669' },
    { id: 'amber', name: 'Amber', color: '#ea580c' },
    { id: 'rose', name: 'Rose', color: '#e11d48' },
    { id: 'teal', name: 'Teal', color: '#0d9488' }
  ];

  if (!isLmsEnabled) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: '24px' }}>
        <div style={{ maxWidth: '480px', width: '100%', background: '#fff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '40px 32px', textAlign: 'center', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.05)' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#fef2f2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', fontSize: '28px' }}>
            <i className="fa-solid fa-lock"></i>
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#1e293b', marginBottom: '8px' }}>Not included in your plan</h2>
          <p style={{ color: '#64748b', fontSize: '14px', lineHeight: 1.6, marginBottom: '24px' }}>
            Next-Gen LMS Cloud is currently not included in your plan for <strong>{activeTenant?.name || 'this institution'}</strong>. Please contact your campus IT administrator to activate the LMS license.
          </p>
          <Link to="/unilms/lms/dashboard" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px', borderRadius: '8px', textDecoration: 'none' }}>
            <i className="fa-solid fa-arrow-left"></i> Return to Student Portal
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="career-layout-container">
      <style>{`
        .career-shell {
          display: flex;
          min-height: 100vh;
        }
        .career-sidebar {
          width: 224px;
          flex-shrink: 0;
          background: linear-gradient(180deg, #0f172a 0%, #1e1b4b 55%, #1e3a8a 100%);
          color: #fff;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 20px 14px;
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          height: 100vh;
          z-index: 200;
          box-sizing: border-box;
        }
        .career-sidebar-link {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 10px;
          color: rgba(255,255,255,0.78);
          text-decoration: none;
          font-size: 13.5px;
          font-weight: 600;
          transition: all 0.18s;
        }
        .career-sidebar-link:hover {
          background: rgba(255,255,255,0.1);
          color: #fff;
        }
        .career-sidebar-link.active {
          background: rgba(255,255,255,0.16);
          color: #fff;
          font-weight: 700;
          box-shadow: inset 0 0 0 1px rgba(255,255,255,0.2);
        }
        .career-body-wrap {
          flex: 1;
          min-width: 0;
          margin-left: 224px;
          display: flex;
          flex-direction: column;
        }
        @media (max-width: 959px) {
          .career-sidebar {
            display: none;
          }
          .career-body-wrap {
            margin-left: 0;
          }
        }
        .career-topbar {
          padding: 0 24px !important;
          height: 60px !important;
        }
        .career-topbar .ct-left {
          gap: 16px !important;
        }
        .career-topbar .ct-nav {
          gap: 18px !important;
        }
        .career-topbar .ct-nav-link {
          color: #475569 !important;
          background: transparent !important;
          box-shadow: none !important;
          border-radius: 0 !important;
          padding: 18px 4px !important;
          border-bottom: 2px solid transparent !important;
        }
        .career-topbar .ct-nav-link.active {
          color: #533afd !important;
          background: transparent !important;
          box-shadow: none !important;
          border-bottom: 2px solid #533afd !important;
        }
        .career-main-content {
          padding: 24px 28px;
          max-width: 1280px;
          margin: 0 auto;
          width: 100%;
          box-sizing: border-box;
        }
        .career-right-actions {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .career-portal-text, .career-logout-text {
          display: inline;
        }
        @media (max-width: 768px) {
          .career-topbar {
            padding: 0 12px !important;
            height: 56px !important;
          }
          .career-main-content {
            padding: 16px 12px !important;
          }
          .career-right-actions {
            gap: 6px !important;
          }
          .career-portal-btn {
            padding: 6px 10px !important;
            font-size: 11.5px !important;
          }
          .career-portal-text, .career-logout-text {
            display: none !important;
          }
          .btn-sidebar-logout {
            padding: 6px 10px !important;
          }
        }
        @media (max-width: 380px) {
          .career-topbar {
            padding: 0 8px !important;
          }
          .career-main-content {
            padding: 12px 8px !important;
          }
        }
      `}</style>
      <div className="career-shell">
        {/* Left Navy-Indigo Sidebar (Showcase Layout) */}
        <aside className="career-sidebar d-none d-md-flex">
          <div>
            <Link to="/unilms/lms/career" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none', padding: '4px 8px 20px', borderBottom: '1px solid rgba(255,255,255,0.1)', marginBottom: '16px' }}>
              <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: '#533afd', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '15px' }}>
                <i className="fa-solid fa-graduation-cap"></i>
              </div>
              <div style={{ fontFamily: "'Outfit', sans-serif", fontSize: '18px', fontWeight: '800', color: '#ffffff' }}>
                UniLMS
              </div>
            </Link>

            <div style={{ display: 'grid', gap: '6px' }}>
              {isLmsFeatureOn(activeTenant, 'careerHub') && (
                <Link to="/unilms/lms/career" className={`career-sidebar-link ${path === '/unilms/lms/career' ? 'active' : ''}`}>
                  <i className="fa-solid fa-house"></i> <span>Home</span>
                </Link>
              )}
              {isLmsFeatureOn(activeTenant, 'masterclasses') && (
                <Link to="/unilms/lms/learn" className={`career-sidebar-link ${path.includes('/learn') ? 'active' : ''}`}>
                  <i className="fa-solid fa-play-circle"></i> <span>Masterclasses</span>
                </Link>
              )}
              {isLmsFeatureOn(activeTenant, 'resumeBuilder') && (
                <Link to="/unilms/lms/career/resume" className={`career-sidebar-link ${path.includes('/resume') ? 'active' : ''}`}>
                  <i className="fa-solid fa-file-lines"></i> <span>Resume</span>
                </Link>
              )}
              {isLmsFeatureOn(activeTenant, 'portfolio') && (
                <Link to="/unilms/lms/career/portfolio" className={`career-sidebar-link ${path.includes('/portfolio') ? 'active' : ''}`}>
                  <i className="fa-solid fa-globe"></i> <span>Portfolio</span>
                </Link>
              )}
              {isLmsFeatureOn(activeTenant, 'interviewPrep') && (
                <Link to="/unilms/lms/career/interview" className={`career-sidebar-link ${path.includes('/interview') ? 'active' : ''}`}>
                  <i className="fa-solid fa-comments"></i> <span>Interview Prep</span>
                </Link>
              )}
              <Link to="/unilms/lms/dashboard" className="career-sidebar-link">
                <i className="fa-solid fa-arrow-left"></i> <span>Student Portal</span>
              </Link>
            </div>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '14px', padding: '14px', textAlign: 'center' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'linear-gradient(135deg, #f59e0b, #f97316)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', marginBottom: '8px' }}>
              <i className="fa-solid fa-rocket"></i>
            </div>
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#fff' }}>Your Career</div>
            <div style={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.75)' }}>Our Support</div>
          </div>
        </aside>

        <div className="career-body-wrap">
      {/* Crisp White Top Navbar (Showcase Layout) */}
      <nav className="career-topbar" style={{
        position: 'sticky',
        top: 0,
        zIndex: 1000,
        background: 'var(--surface, #ffffff)',
        borderBottom: '1px solid var(--border, #e3e8ee)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <Link to="/unilms/lms/career" className="d-md-none" style={{ display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: '#533afd',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '14px',
            }}>
              <i className="fa-solid fa-graduation-cap"></i>
            </div>
            <div style={{ fontFamily: "'Outfit', sans-serif", fontSize: '16px', fontWeight: '800', color: 'var(--text-main, #0d253d)' }}>
              UniLMS
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} className="d-none d-md-flex">
            {isLmsFeatureOn(activeTenant, 'masterclasses') && (
            <Link
              to="/unilms/lms/learn"
              className={`ct-nav-link ${path.includes('/learn') ? 'active' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                color: path.includes('/learn') ? '#ffffff' : '#94a3b8',
                background: path.includes('/learn') ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(139, 92, 246, 0.2))' : 'transparent',
                boxShadow: path.includes('/learn') ? 'inset 0 0 0 1px rgba(99, 102, 241, 0.4)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              <i className="fa-solid fa-play-circle" style={{ color: path.includes('/learn') ? '#a78bfa' : 'inherit' }}></i>
              <span>Masterclasses</span>
            </Link>
            )}

            {isLmsFeatureOn(activeTenant, 'resumeBuilder') && (
            <Link
              to="/unilms/lms/career/resume"
              className={`ct-nav-link ${path.includes('/resume') ? 'active' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                color: path.includes('/resume') ? '#ffffff' : '#94a3b8',
                background: path.includes('/resume') ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(139, 92, 246, 0.2))' : 'transparent',
                boxShadow: path.includes('/resume') ? 'inset 0 0 0 1px rgba(99, 102, 241, 0.4)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              <i className="fa-solid fa-file-lines"></i>
              <span>Resume</span>
            </Link>
            )}

            {isLmsFeatureOn(activeTenant, 'portfolio') && (
            <Link
              to="/unilms/lms/career/portfolio"
              className={`ct-nav-link ${path.includes('/portfolio') ? 'active' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                color: path.includes('/portfolio') ? '#ffffff' : '#94a3b8',
                background: path.includes('/portfolio') ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(139, 92, 246, 0.2))' : 'transparent',
                boxShadow: path.includes('/portfolio') ? 'inset 0 0 0 1px rgba(99, 102, 241, 0.4)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              <i className="fa-solid fa-globe"></i>
              <span>Portfolio</span>
            </Link>
            )}

            {isLmsFeatureOn(activeTenant, 'interviewPrep') && (
            <Link
              to="/unilms/lms/career/interview"
              className={`ct-nav-link ${path.includes('/interview') ? 'active' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                color: path.includes('/interview') ? '#ffffff' : '#94a3b8',
                background: path.includes('/interview') ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(139, 92, 246, 0.2))' : 'transparent',
                boxShadow: path.includes('/interview') ? 'inset 0 0 0 1px rgba(99, 102, 241, 0.4)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              <i className="fa-solid fa-comments"></i>
              <span>Interview Prep</span>
            </Link>
            )}

            {isLmsFeatureOn(activeTenant, 'careerHub') && (
            <Link
              to="/unilms/lms/career"
              className={`ct-nav-link ${path === '/unilms/lms/career' ? 'active' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                color: path === '/unilms/lms/career' ? '#ffffff' : '#94a3b8',
                background: path === '/unilms/lms/career' ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(139, 92, 246, 0.2))' : 'transparent',
                boxShadow: path === '/unilms/lms/career' ? 'inset 0 0 0 1px rgba(99, 102, 241, 0.4)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              <i className="fa-solid fa-th-large"></i>
              <span>Hub</span>
            </Link>
            )}
          </div>
        </div>

        {/* Right side actions */}
        <div className="career-right-actions">
          <Link
            to="/unilms/lms/dashboard"
            className="career-portal-btn"
            title="Back to Student Portal"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 16px',
              borderRadius: '8px',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: '700',
              textDecoration: 'none',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-arrow-left"></i> <span className="career-portal-text">Student Portal</span>
          </Link>

          <NotificationBell scope="college" buttonStyle={{ background: 'rgba(255,255,255,0.08)', color: '#E2E8F0', border: '1px solid rgba(255,255,255,0.15)' }} />
          <button
            type="button"
            className="btn-sidebar-logout"
            onClick={() => setShowLogoutModal(true)}
            title="Sign Out"
            style={{ width: 'auto', padding: '6px 14px', borderRadius: '8px', whiteSpace: 'nowrap' }}
          >
            <i className="fa-solid fa-arrow-right-from-bracket"></i>
            <span className="career-logout-text ms-1">Sign Out</span>
          </button>

          <div 
            ref={paletteRef}
            className="theme-control-box" 
            style={{ 
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 6px',
              background: 'rgba(255, 255, 255, 0.05)',
              borderRadius: '24px',
              border: '1px solid rgba(255, 255, 255, 0.08)'
            }}
          >
            <button 
              type="button" 
              className={`theme-btn ${showPalette ? 'active' : ''}`}
              title="Theme Color" 
              onClick={() => setShowPalette(!showPalette)}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: showPalette ? 'rgba(255, 255, 255, 0.15)' : 'transparent',
                border: showPalette ? '2px solid #ffffff' : '2px solid transparent',
                color: showPalette ? '#ffffff' : '#94a3b8',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                padding: 0
              }}
            >
              <i className="fa-solid fa-palette"></i>
            </button>
            <button 
              type="button" 
              className="theme-btn" 
              title="Toggle Dark/Light Mode" 
              onClick={handleToggleDarkMode}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
                border: '2px solid transparent',
                color: '#94a3b8',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                padding: 0
              }}
            >
              <i className={`fa-solid ${isDarkMode ? 'fa-sun' : 'fa-moon'}`}></i>
            </button>

            {/* Palette Modal Dropdown */}
            {showPalette && (
              <div 
                style={{
                  position: 'absolute',
                  right: '0',
                  top: '48px',
                  zIndex: 1000,
                  background: '#111827',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '18px',
                  padding: '16px 20px',
                  boxShadow: '0 16px 36px rgba(0, 0, 0, 0.45)',
                  width: '240px'
                }}
              >
                <div style={{
                  fontSize: '11px',
                  fontWeight: '800',
                  textTransform: 'uppercase',
                  color: '#94a3b8',
                  marginBottom: '12px',
                  letterSpacing: '0.6px',
                  fontFamily: "'Outfit', sans-serif"
                }}>
                  Theme Color
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  {themesList.map((t) => {
                    const isSelected = currentTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectTheme(t.id)}
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '50%',
                          background: t.color,
                          border: isSelected ? '2px solid #ffffff' : '2px solid transparent',
                          boxShadow: isSelected ? '0 0 0 2px rgba(255, 255, 255, 0.35)' : 'none',
                          transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          padding: 0
                        }}
                        title={t.name}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* User Avatar */}
          <div style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: '800',
            fontSize: '14px',
            boxShadow: '0 3px 10px rgba(99, 102, 241, 0.4)'
          }}>
            {studentInitial}
          </div>

          <button
            type="button"
            className="d-md-none"
            onClick={() => setMobileOpen(!mobileOpen)}
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              fontSize: '20px',
              cursor: 'pointer'
            }}
          >
            <i className="fa-solid fa-bars"></i>
          </button>
        </div>
      </nav>

      {/* Mobile nav menu */}
      {mobileOpen && (
        <div style={{
          background: 'rgba(15, 23, 42, 0.98)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          padding: '12px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}>
          {isLmsFeatureOn(activeTenant, 'masterclasses') && (
            <Link onClick={() => setMobileOpen(false)} to="/unilms/lms/learn" style={{ color: '#fff', textDecoration: 'none', padding: '8px 0', fontWeight: '600' }}><i className="fa-solid fa-play-circle me-2"></i> Masterclasses</Link>
          )}
          {isLmsFeatureOn(activeTenant, 'resumeBuilder') && (
            <Link onClick={() => setMobileOpen(false)} to="/unilms/lms/career/resume" style={{ color: '#fff', textDecoration: 'none', padding: '8px 0', fontWeight: '600' }}><i className="fa-solid fa-file-lines me-2"></i> Resume Builder</Link>
          )}
          {isLmsFeatureOn(activeTenant, 'portfolio') && (
            <Link onClick={() => setMobileOpen(false)} to="/unilms/lms/career/portfolio" style={{ color: '#fff', textDecoration: 'none', padding: '8px 0', fontWeight: '600' }}><i className="fa-solid fa-globe me-2"></i> Digital Portfolio</Link>
          )}
          {isLmsFeatureOn(activeTenant, 'interviewPrep') && (
            <Link onClick={() => setMobileOpen(false)} to="/unilms/lms/career/interview" style={{ color: '#fff', textDecoration: 'none', padding: '8px 0', fontWeight: '600' }}><i className="fa-solid fa-comments me-2"></i> Interview Prep</Link>
          )}
          {isLmsFeatureOn(activeTenant, 'careerHub') && (
            <Link onClick={() => setMobileOpen(false)} to="/unilms/lms/career" style={{ color: '#fff', textDecoration: 'none', padding: '8px 0', fontWeight: '600' }}><i className="fa-solid fa-th-large me-2"></i> Career Hub</Link>
          )}
        </div>
      )}

      {/* Page Body */}
      <main className="career-main-content">
        <React.Suspense fallback={
          <div style={{ padding: '40px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '300px' }}>
            <div style={{ width: '28px', height: '28px', border: '2.5px solid rgba(99,102,241,0.2)', borderTopColor: '#6366f1', borderRadius: '50%', animation: 'unilmsSpin 0.75s linear infinite' }} />
          </div>
        }>
          <Outlet />
        </React.Suspense>
      </main>
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      {showLogoutModal && (
        <div style={{ display: 'flex', position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#ffffff', borderRadius: '24px', padding: '32px 32px 28px', maxWidth: '400px', width: '90%', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.25)', border: '1px solid #E2E8F0', animation: 'modalFadeIn 0.25s ease' }}>
            <div style={{ width: '56px', height: '56px', margin: '0 auto 16px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>
              <i className="fa-solid fa-arrow-right-from-bracket"></i>
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '22px', fontWeight: '800', color: '#0F172A' }}>Sign Out of LMS?</h3>
            <p style={{ margin: '0 0 24px', fontSize: '14px', color: '#64748B', lineHeight: '1.5' }}>Are you sure you want to end your student session?</p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button type="button" onClick={() => setShowLogoutModal(false)} className="btn btn-outline" style={{ flex: '1', padding: '10px 18px', borderRadius: '12px', border: '1.5px solid #E2E8F0', background: 'transparent', color: '#374151', fontSize: '14px', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
              <button type="button" onClick={() => { setShowLogoutModal(false); logout(); navigate('/unilms/lms/login', { replace: true }); }} className="btn btn-primary" style={{ flex: '1', padding: '10px 18px', borderRadius: '12px', border: 'none', background: '#ef4444', color: '#fff', fontSize: '14px', fontWeight: '600', cursor: 'pointer', boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)' }}>Sign Out</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LmsCareerLayout;
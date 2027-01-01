import React, { useState, useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';
import NotificationBell from '../../components/NotificationBell';
import { Modal } from '../../components/ui';
import './creator-shell.css';

const CreatorLayout = () => {
  const { currentTenant, tenant } = useTenant();
  const activeTenant = currentTenant || tenant;
  const isLmsEnabled = Boolean(activeTenant && (activeTenant.lmsEnabled === true || activeTenant.lms_enabled === true));
  const location = useLocation();
  const navigate = useNavigate();
  const uri = location.pathname;
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const { logout } = useAuth();
  const me = (() => {
    try {
      return JSON.parse(localStorage.getItem('unilms_user') || 'null') || {};
    } catch {
      return {};
    }
  })();
  const myRole = String(me.role || localStorage.getItem('org_user_role') || '').toLowerCase();
  const isPlatformCreator = myRole === 'creator';
  
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const storedTheme = localStorage.getItem('theme') || localStorage.getItem('unilms_student_mode') || localStorage.getItem('org_theme_mode');
    if (storedTheme === 'dark') return true;
    if (storedTheme === 'light') return false;
    return typeof document !== 'undefined' && document.body.classList.contains('dark-mode');
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark-mode');
      document.body.classList.add('dark-mode');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('unilms_student_mode', 'dark');
      localStorage.setItem('org_theme_mode', 'dark');
    } else {
      document.documentElement.classList.remove('dark-mode');
      document.body.classList.remove('dark-mode');
      localStorage.setItem('theme', 'light');
      localStorage.setItem('unilms_student_mode', 'light');
      localStorage.setItem('org_theme_mode', 'light');
    }
  }, [isDarkMode]);

  const toggleTheme = () => {
    setIsDarkMode((prev) => !prev);
  };

  const handleLogout = () => {
    document.querySelector('.modal-backdrop')?.remove();
    document.body.classList.remove('modal-open');
    document.body.style = '';
    const wasCreator = isPlatformCreator;
    logout();
    navigate(wasCreator ? '/creator/login' : '/org/login');
  };

  const isCourses = !uri.includes('create') && !uri.includes('builder') && !uri.includes('preview') && !uri.includes('interview');
  const navItems = [
    { to: '/unilms/creator/courses', icon: 'fa-layer-group', label: 'My courses', active: isCourses },
    { to: '/unilms/creator/create', icon: 'fa-circle-plus', label: 'New course', active: uri.includes('create') },
    ...(isPlatformCreator ? [{ to: '/unilms/creator/interview', icon: 'fa-comments', label: 'Interview questions', active: uri.includes('interview') }] : []),
    { to: '/unilms/creator/builder', icon: 'fa-screwdriver-wrench', label: 'Course builder', active: uri.includes('builder') },
    { to: '/unilms/creator/preview', icon: 'fa-regular fa-eye', label: 'Student view', active: uri.includes('preview'), raw: true },
  ];
  const pageTitle = (navItems.find((n) => n.active) || navItems[0]).label;

  return (
    <div className={`creator-studio-wrapper cs-shell ${isDarkMode ? 'dark-mode' : ''}`}>
      <aside data-role="creator" className="cs-side" aria-label="Creator menu">
        <Link to="/unilms/creator/courses" className="cs-brand">
          <span className="cs-brand-mark" style={{ width: 50, height: 38, background: 'linear-gradient(145deg, #0B193D 0%, #172B5E 100%)', border: '1px solid rgba(251, 191, 36, 0.38)', padding: 2, flexShrink: 0 }}>
            <img src={`${import.meta.env.BASE_URL}images/unilms-logo.png`} alt="UniLMS" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
          </span>
          <span className="cs-brand-text">UniLMS<small>Creator studio</small></span>
        </Link>
        <div className="cs-group">Studio</div>
        <nav className="cs-nav">
          {navItems.map((n) => (
            <Link key={n.to} to={n.to} className={`sidebar-nav-link cs-link ${n.active ? 'active' : ''}`}>
              <i className={n.raw ? n.icon : `fa-solid ${n.icon}`} aria-hidden="true"></i>
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <div className="cs-user">
          <div className="cs-avatar" aria-hidden="true">{String(me.name || '?').trim().charAt(0).toUpperCase()}</div>
          <div className="cs-user-text">
            <strong>{me.name || ''}</strong>
            <small>{isPlatformCreator ? 'Content creator' : 'College course author'}</small>
          </div>
        </div>
      </aside>

      <div className="cs-main">
        <header className="cs-top">
          <h1 className="cs-title">{pageTitle}</h1>
          <div className="cs-top-actions">
            <NotificationBell scope="platform" />
            <button type="button" id="creatorThemeToggleBtn" onClick={toggleTheme} className="cs-icon-btn" title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'} aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
              <i className={isDarkMode ? 'fa-solid fa-sun' : 'fa-solid fa-moon'} aria-hidden="true"></i>
            </button>
            <button type="button" className="cs-signout" onClick={() => setShowLogoutModal(true)}>
              <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i>
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <nav className="cs-mobile-nav" aria-label="Creator menu">
          {navItems.map((n) => (
            <Link key={n.to} to={n.to} className={`cs-chip ${n.active ? 'active' : ''}`}>
              <i className={n.raw ? n.icon : `fa-solid ${n.icon}`} aria-hidden="true"></i> {n.label}
            </Link>
          ))}
        </nav>

        <Modal
          open={showLogoutModal}
          onClose={() => setShowLogoutModal(false)}
          title="Sign out?"
          size="sm"
          footer={(
            <>
              <button type="button" onClick={() => setShowLogoutModal(false)} className="ui-btn ui-btn--secondary">Keep</button>
              <button type="button" onClick={handleLogout} className="ui-btn ui-btn--danger">Sign out</button>
            </>
          )}
        >
          <p style={{ margin: 0, color: 'var(--c-text)' }}>Are you sure you want to end your creator studio session?</p>
        </Modal>

        <main className="content-container cs-content">
          {!isPlatformCreator && myRole !== 'super_admin' && !isLmsEnabled ? (
            <div className="cs-locked">
              <span className="ui-icon-sq ui-icon-sq--lg" style={{ '--sq-fg': 'var(--m-lms)', '--sq-bg': 'var(--m-lms-bg)' }}><i className="fa-solid fa-lock" aria-hidden="true"></i></span>
              <h2>Not included in your plan</h2>
              <p>The LMS and Creator Studio module is not switched on for your college. Contact your campus administrator to upgrade.</p>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  );
};

export default CreatorLayout;

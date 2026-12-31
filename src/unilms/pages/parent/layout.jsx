import React, { useState, useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTenant } from '../../context/TenantContext';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../../components/NotificationBell';
import DpdpConsentGate from '../../components/DpdpConsentGate';
import { Modal } from '../../components/ui';

const ParentLayout = () => {
  const { currentTenant } = useTenant();
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [showLogout, setShowLogout] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [parentInfo, setParentInfo] = useState({
    name: 'Parent / Guardian',
    initials: 'PG',
    wardInfo: 'Registered Ward',
  });
  const path = location.pathname;

  useEffect(() => {
    // 1. Try reading logged-in user from localStorage
    try {
      const stored = localStorage.getItem('unilms_user');
      if (stored) {
        const u = JSON.parse(stored);
        if (u.name) {
          const names = u.name.split(' ');
          const inits = names.length >= 2 ? `${names[0][0]}${names[1][0]}`.toUpperCase() : u.name.slice(0, 2).toUpperCase();
          setParentInfo(prev => ({ ...prev, name: u.name, initials: inits }));
        }
      }
    } catch { }

    // 2. Fetch children to get dynamic ward name
    import('../../services/parent.service').then(({ parentService }) => {
      parentService.getChildren().then(res => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        if (list.length > 0) {
          const p = list[0];
          const st = p.student;
          const parentName = p.fatherName || p.motherName || 'Parent Guardian';
          const names = parentName.split(' ');
          const inits = names.length >= 2 ? `${names[0][0]}${names[1][0]}`.toUpperCase() : parentName.slice(0, 2).toUpperCase();
          const wardText = st ? `Parent of ${st.firstName} (${st.rollNumber})` : 'Registered Ward';

          setParentInfo({
            name: parentName,
            initials: inits,
            wardInfo: wardText,
          });
        }
      }).catch(() => { });
    });
  }, []);

  const handleLogout = (e) => {
    e.preventDefault();
    setShowLogout(false);
    logout();
    navigate('/unilms/parent/login', { replace: true });
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{
        __html: `
        :root {
          --parent-primary: #4F46E5;
          --parent-primary-hover: #4338CA;
          --parent-bg: #F8FAFC;
          --parent-sidebar-bg: var(--c-sidebar-bg);
          --parent-text-main: #0F172A;
          --parent-text-muted: #64748B;
          --parent-border: #E2E8F0;
        }

        .parent-portal-layout {
          display: flex;
          min-height: 100vh;
          background-color: var(--parent-bg);
          font-family: var(--font-sans);
          color: var(--parent-text-main);
        }

        .parent-sidebar {
          width: 260px;
          background: var(--parent-sidebar-bg);
          color: #ffffff;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          position: fixed;
          top: 0;
          bottom: 0;
          left: 0;
          z-index: 1000;
          box-shadow: 4px 0 20px rgba(0, 0, 0, 0.15);
          transition: transform 0.3s ease;
        }

        .parent-sidebar-header {
          padding: 24px 20px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }

        .parent-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          text-decoration: none;
          color: #ffffff;
        }

        .parent-brand-icon {
          width: 40px;
          height: 40px;
          border-radius: 12px;
          background: linear-gradient(135deg, #4F46E5, #818CF8);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          color: #ffffff;
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.4);
        }

        .parent-nav-menu {
          padding: 16px 12px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          overflow-y: auto;
          flex: 1;
        }

        .parent-nav-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 16px;
          border-radius: 10px;
          color: rgba(255, 255, 255, 0.75);
          text-decoration: none;
          font-size: 13.5px;
          font-weight: 600;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .parent-nav-item:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.08);
          transform: translateX(3px);
        }

        .parent-nav-item.active {
          color: #4F46E5;
          background: #ffffff;
          font-weight: 700;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        }

        .parent-nav-item.active i {
          color: #4F46E5;
        }

        .parent-sidebar-footer {
          padding: 16px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          display: flex;
          flex-direction: column;
          gap: 12px;
          background: rgba(0, 0, 0, 0.2);
        }

        .parent-student-pill {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          padding: 10px 12px;
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .parent-main-content {
          margin-left: 260px;
          flex: 1;
          display: flex;
          flex-direction: column;
          min-height: 100vh;
          width: calc(100% - 260px);
        }

        .parent-topbar {
          background: #ffffff;
          border-bottom: 1px solid var(--parent-border);
          padding: 12px clamp(12px, 3vw, 24px); flex-wrap: wrap; gap: 10px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          position: sticky;
          top: 0;
          z-index: 900;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
        }

        @media (max-width: 991px) {
          .parent-sidebar {
            transform: translateX(-100%);
          }
          .parent-sidebar.open {
            transform: translateX(0);
          }
          .parent-main-content {
            margin-left: 0;
            width: 100%;
          }
        }
      ` }} />

      <div className="parent-portal-layout">
        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            className="parent-sidebar-backdrop"
            onClick={() => setMobileMenuOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(4px)',
              zIndex: 995
            }}
          />
        )}
        {/* Left Sidebar */}
        <aside data-role="parent" className={`parent-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
          <div>
            <div className="parent-sidebar-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Link to="/unilms/parent/dashboard" className="parent-brand" onClick={() => setMobileMenuOpen(false)}>
                <div className="parent-brand-icon">
                  <i className="fa-solid fa-graduation-cap"></i>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: '700', lineHeight: '1.2', maxWidth: '140px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={currentTenant?.name || 'Campus ERP'}>
                    {currentTenant?.name || 'Campus ERP'}
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: '700', letterSpacing: '0.8px', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Parent Portal</div>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="d-lg-none"
                style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', cursor: 'pointer' }}
                aria-label="Close sidebar"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <nav className="parent-nav-menu">
              <Link to="/unilms/parent/dashboard" className={`parent-nav-item ${path.includes('dashboard') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-house" style={{ width: '20px' }}></i>
                <span>Dashboard</span>
              </Link>
              <Link to="/unilms/parent/attendance" className={`parent-nav-item ${path.includes('attendance') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-user-check" style={{ width: '20px' }}></i>
                <span>Attendance</span>
              </Link>
              <Link to="/unilms/parent/fees" className={`parent-nav-item ${path.includes('fees') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-indian-rupee-sign" style={{ width: '20px' }}></i>
                <span>Fee Payments</span>
              </Link>
              <Link to="/unilms/parent/marks" className={`parent-nav-item ${path.includes('marks') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-award" style={{ width: '20px' }}></i>
                <span>Marks & Grades</span>
              </Link>
              <Link to="/unilms/parent/homework" className={`parent-nav-item ${path.includes('homework') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-file-signature" style={{ width: '20px' }}></i>
                <span>Homework & Tasks</span>
              </Link>
              <Link to="/unilms/parent/timetable" className={`parent-nav-item ${path.includes('timetable') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-calendar-days" style={{ width: '20px' }}></i>
                <span>Class Timetable</span>
              </Link>
              <Link to="/unilms/parent/hostel" className={`parent-nav-item ${path.includes('hostel') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-hotel" style={{ width: '20px' }}></i>
                <span>Hostel &amp; Outings</span>
              </Link>
              <Link to="/unilms/parent/surveys" className={`parent-nav-item ${path.includes('surveys') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-square-poll-vertical" style={{ width: '20px' }}></i>
                <span>Feedback Surveys</span>
              </Link>
              <Link to="/unilms/parent/privacy" className={`parent-nav-item ${path.includes('privacy') ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-user-shield" style={{ width: '20px' }}></i>
                <span>My Data &amp; Privacy</span>
              </Link>
              {/* F17-07: parents can change their own password */}
              <Link to="/unilms/change-password" className="parent-nav-item" onClick={() => setMobileMenuOpen(false)}>
                <i className="fa-solid fa-key" style={{ width: '20px' }}></i>
                <span>Change Password</span>
              </Link>
            </nav>
          </div>

          {/* Sidebar Footer with Sign Out Button at the Bottom */}
          <div className="parent-sidebar-footer">
            <div className="parent-student-pill">
              <div style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: 'rgba(79, 70, 229, 0.25)',
                color: '#818CF8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: '700',
                fontSize: '13px'
              }}>
                {parentInfo.initials}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {parentInfo.name}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                  {parentInfo.wardInfo}
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="parent-main-content">
          <header className="parent-topbar" style={{ padding: '12px clamp(12px, 3vw, 24px)', flexWrap: 'nowrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: '1 1 0' }}>
              <button
                type="button"
                className="d-lg-none"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '36px',
                  height: '36px',
                  background: 'var(--c-surface-subtle)',
                  border: '1px solid var(--c-border)',
                  borderRadius: '8px',
                  fontSize: '14px',
                  cursor: 'pointer',
                  color: 'var(--parent-text-main)',
                  flexShrink: 0
                }}
                aria-label="Toggle navigation"
              >
                <i className="fa-solid fa-bars"></i>
              </button>
              <div style={{ minWidth: 0 }}>
                <h1 style={{ margin: 0, fontSize: 'var(--fs-title)', fontWeight: 700, color: 'var(--c-text-strong)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {path.includes('attendance') ? 'Attendance' :
                    path.includes('fees') ? 'Fee Invoices & Ledger' :
                      path.includes('marks') ? 'Marks & Grades' :
                        path.includes('homework') ? 'Homework' :
                          path.includes('timetable') ? 'Timetable' :
                            path.includes('hostel') ? 'Hostel & Outings' :
                              path.includes('surveys') ? 'Feedback Surveys' :
                                path.includes('privacy') ? 'My Data & Privacy' :
                                  'Parent Dashboard'}
                </h1>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
              <NotificationBell scope="college" buttonStyle={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', color: 'var(--c-text)' }} />
              <button
                type="button"
                className="ui-btn ui-btn--secondary"
                onClick={() => setShowLogout(true)}
                aria-label="Sign out"
                style={{ height: 34, padding: '0 12px', fontSize: 'var(--fs-label)' }}
              >
                <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
                <span className="d-none d-sm-inline">Sign Out</span>
              </button>
            </div>
          </header>

          <main style={{ padding: 'clamp(12px, 2.5vw, 24px)', flex: 1, width: '100%', maxWidth: '100%', boxSizing: 'border-box', minWidth: 0 }}>
            <DpdpConsentGate />
            <Outlet />
          </main>
        </div>
      </div>

      {/* Sign Out Modal */}
      <Modal
        open={showLogout}
        onClose={() => setShowLogout(false)}
        title="Sign out?"
        size="sm"
        footer={(
          <>
            <button type="button" onClick={() => setShowLogout(false)} className="ui-btn ui-btn--secondary">Keep</button>
            <button type="button" onClick={handleLogout} className="ui-btn ui-btn--danger">Sign out</button>
          </>
        )}
      >
        <p style={{ margin: 0, color: 'var(--c-text)' }}>Are you sure you want to end your parent session?</p>
      </Modal>
    </>
  );
};

export default ParentLayout;

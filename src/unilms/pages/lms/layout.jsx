import React, { useState, useEffect, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTenant } from '../../context/TenantContext';
import { useAuth } from '../../context/AuthContext';
import { isLmsFeatureOn } from '../../utils/lmsFeatures';
import { getCurrentAcademicYear } from '../../utils/date';
import studentsService from '../../services/students.service';
import NotificationBell from '../../components/NotificationBell';
import DpdpConsentGate from '../../components/DpdpConsentGate';
import { useSidebarBadges } from '../../hooks/useSidebarBadges';
import './lms.css';

const LmsLayout = () => {
  const { currentTenant, tenant } = useTenant();
  const activeTenant = currentTenant || tenant;
  const isLmsEnabled = Boolean(activeTenant && (activeTenant.lmsEnabled === true || activeTenant.lms_enabled === true));
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const path = location.pathname;
  const { getBadgeCount } = useSidebarBadges(path, 'college');
  const renderBadge = (route) => {
    const count = getBadgeCount(route);
    if (!count) return null;
    return (
      <span style={{ marginLeft: 'auto', background: '#EF4444', color: '#fff', borderRadius: '999px', padding: '1px 7px', fontSize: '12px', fontWeight: 700, lineHeight: '16px' }}>
        {count > 99 ? '99+' : count}
      </span>
    );
  };
  const [showLogout, setShowLogout] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const userDropdownRef = useRef(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Collapsible menu groups (remembered in this browser); the group holding the current page stays open
  const [closedGroups, setClosedGroups] = useState(() => {
    try { return JSON.parse(localStorage.getItem('lms_menu_closed') || '[]'); } catch { return []; }
  });
  const GROUP_PATHS = {
    academics: ['/lms/dashboard', '/lms/assignments', 'my_groups', 'my_project', '/lms/quizzes', '/lms/timetable', '/lms/attendance', 'grade_card', '/lms/materials', '/lms/obe'],
    career: ['/lms/internships', '/lms/placements', '/lms/learn'],
  };
  const groupHasActive = (key) => key === 'services'
    ? !Object.values(GROUP_PATHS).flat().some((p) => path.includes(p))
    : (GROUP_PATHS[key] || []).some((p) => path.includes(p));
  const toggleGroup = (key) => setClosedGroups((prev) => {
    const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
    try { localStorage.setItem('lms_menu_closed', JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });
  const [studentInfo, setStudentInfo] = useState(() => {
    try {
      const cachedProf = studentsService.getCachedSelfServiceSummary();
      const prof = cachedProf?.studentProfile || cachedProf?.data?.studentProfile || cachedProf;
      const stored = localStorage.getItem('unilms_user');
      const u = stored ? JSON.parse(stored) : {};
      const sem = prof?.currentSemester || u.semester || u.studentProfile?.currentSemester || u.currentSemester || '1';
      return {
        name: prof?.name || u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Student',
        rollNumber: prof?.rollNumber || u.rollNumber || u.roll_number || '—',
        program: (prof?.program && prof.program !== 'N/A') ? prof.program : (u.programName || u.program || u.studentProfile?.program?.name || '—'),
        termType: prof?.termType || u.termType || u.studentProfile?.program?.termType || 'SEMESTER',
        semester: String(sem).replace(/semester/i, '').trim() || '1',
        status: prof?.status || u.status || u.studentProfile?.status || 'Active',
      };
    } catch (e) {}
    return { name: 'Student', rollNumber: '—', program: '—', termType: 'SEMESTER', semester: '1', status: 'Active' };
  });

  useEffect(() => {
    let isMounted = true;
    studentsService.getSelfServiceSummary()
      .then((res) => {
        if (!isMounted || !res) return;
        const prof = res.studentProfile || res.data?.studentProfile || res;
        if (prof) {
          setStudentInfo((prev) => ({
            ...prev,
            name: prof.name || prev.name,
            rollNumber: prof.rollNumber || prev.rollNumber,
            program: prof.program && prof.program !== 'N/A' ? prof.program : prev.program,
            termType: prof.termType || prev.termType,
            semester: prof.currentSemester ? String(prof.currentSemester) : prev.semester,
            status: prof.status || prev.status,
          }));
        }
      })
      .catch(() => {});
    return () => { isMounted = false; };
  }, []);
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

  // Automatically close mobile sidebar on route transition
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [path]);

  // Lock body scroll when mobile sidebar drawer is open
  useEffect(() => {
    if (isSidebarOpen) {
      document.body.classList.add('mobile-sidebar-open');
    } else {
      document.body.classList.remove('mobile-sidebar-open');
    }
    return () => {
      document.body.classList.remove('mobile-sidebar-open');
    };
  }, [isSidebarOpen]);

  // Close menus on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsSidebarOpen(false);
        setShowPalette(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (paletteRef.current && !paletteRef.current.contains(e.target)) {
        setShowPalette(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target)) {
        setShowUserDropdown(false);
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
    { id: 'purple', name: 'Royal Purple', color: '#7C3AED' },
    { id: 'blue', name: 'Sapphire Blue', color: '#2563EB' },
    { id: 'emerald', name: 'Emerald Green', color: '#059669' },
    { id: 'amber', name: 'Sunset Amber', color: '#D97706' },
    { id: 'rose', name: 'Crimson Rose', color: '#E11D48' },
    { id: 'teal', name: 'Ocean Cyan', color: '#0891B2' }
  ];

  const handleLogout = (e) => {
    e.preventDefault();
    setShowLogout(false);
    logout(); // clears the saved token so Back cannot reopen the portal
    navigate('/unilms/lms/login', { replace: true });
  };

  const getPageName = () => {
    if (path.includes('dashboard')) return 'Dashboard';
    if (path.includes('assessments') || path.includes('assignments')) return 'Assignments & Tests';
    if (path.includes('quizzes')) return 'CBT Quizzes';
    if (path.includes('timetable')) return 'Class Timetable';
    if (path.includes('attendance')) return 'Attendance';
    if (path.includes('grade_card')) return 'Semester Grade Card';
    if (path.includes('materials')) return 'Course Materials';
    if (path.includes('obe')) return 'OBE Matrix';
    if (path.includes('internships')) return 'Industry Internships';
    if (path.includes('placements')) return 'Placements Hub';
    if (path.includes('learn')) return 'LMS Learning Cloud';
    if (path.includes('fees')) return 'Fee Ledger & Dues';
    if (path.includes('self_service')) return 'Self Service Desk';
    if (path.includes('certificate_requests')) return 'Certificates Desk';
    if (path.includes('exam_applications')) return 'Exam Registration';
    if (path.includes('/portal/revaluation')) return 'Revaluation & Recounting';
    if (path.includes('leaves')) return 'Leave Applications';
    if (path.includes('diary')) return 'Academic Diary';
    if (path.includes('hostel')) return 'Hostel Accommodation';
    if (path.includes('transport')) return 'Campus Transport';
    if (path.includes('complaints')) return 'Grievance Desk';
    if (path.includes('feedback')) return 'Course Feedback';
    return '';
  };

  return (
    <>
      <div className="html-wrapper" lang="en">
        <div className="body-wrapper">
          {/* Mobile Overlay Backdrop */}
          <div 
            className={`sidebar-backdrop ${isSidebarOpen ? 'active' : ''}`} 
            id="sidebarBackdrop" 
            onClick={() => setIsSidebarOpen(false)}
          ></div>

          {/* Persistent Sidebar */}
          <aside data-role="student" className={`lms-sidebar ${isSidebarOpen ? 'active' : ''}`} id="lmsSidebar">
            {/* Header Brand */}
            <div className="sidebar-brand">
              <div className="brand-logo-icon">
                <i className="fa-solid fa-graduation-cap"></i>
              </div>
              <div className="brand-text-box">
                <div className="brand-title">{currentTenant?.name || 'Campus ERP'}</div>
                <div className="brand-subtitle">{currentTenant?.code ? `${currentTenant.code} Student Portal` : 'Student Portal'}</div>
              </div>
              <button 
                type="button" 
                className="sidebar-close-btn" 
                onClick={() => setIsSidebarOpen(false)}
                title="Close Navigation"
                aria-label="Close Navigation"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Student Profile Identity Card */}
            <div className="sidebar-student-card">
              <div className="student-avatar">
                {studentInfo.name.charAt(0)}
              </div>
              <div className="student-info">
                <div className="student-name">{studentInfo.name}</div>
                <div className="student-roll">
                  <span className="student-roll-badge">{studentInfo.rollNumber}</span>
                  <span>&bull; {studentInfo.program}</span>
                </div>
              </div>
            </div>

            {/* Full Unified Navigation Menu with All Items */}
            <div className="sidebar-nav-container">
              {/* Academics & Learning */}
              <button type="button" className="nav-category-header nav-group-toggle" aria-expanded={!closedGroups.includes('academics')} onClick={() => toggleGroup('academics')}>
                <span>Academics &amp; Learning</span><i className={`fa-solid fa-chevron-${closedGroups.includes('academics') ? 'right' : 'down'}`} aria-hidden="true"></i>
              </button>
              <div className={`nav-group ${closedGroups.includes('academics') && !groupHasActive('academics') ? 'nav-group-closed' : ''}`}>
              <Link to="/unilms/lms/dashboard" className={`sidebar-nav-link ${path.includes('dashboard') ? 'active' : ''}`}>
                <i className="fa-solid fa-gauge-high nav-icon"></i>
                <span>Dashboard</span>
              </Link>
              <Link to="/unilms/lms/assignments" className={`sidebar-nav-link ${path.includes('assignments') ? 'active' : ''}`}>
                <i className="fa-solid fa-file-pen nav-icon" style={{ color: "#ec4899" }}></i>
                <span>Assessments &amp; Assignments</span>
                {renderBadge('/unilms/lms/assignments')}
              </Link>
              <Link to="/unilms/lms/portal/my_groups" className={`sidebar-nav-link ${path.includes('my_groups') ? 'active' : ''}`}>
                <i className="fa-solid fa-people-group nav-icon" style={{ color: "var(--c-brand)" }}></i>
                <span>My Groups</span>
              </Link>
              <Link to="/unilms/lms/portal/my_project" className={`sidebar-nav-link ${path.includes('my_project') ? 'active' : ''}`}>
                <i className="fa-solid fa-diagram-project nav-icon" style={{ color: "#0EA5E9" }}></i>
                <span>My Project</span>
              </Link>
              {isLmsEnabled && (
                <Link to="/unilms/lms/quizzes" className={`sidebar-nav-link ${path.includes('quizzes') ? 'active' : ''}`}>
                  <i className="fa-solid fa-circle-question nav-icon" style={{ color: "var(--c-success-fg)" }}></i>
                  <span>CBT Quizzes &amp; Tests</span>
                  {renderBadge('/unilms/lms/quizzes')}
                </Link>
              )}
              <Link to="/unilms/lms/timetable" className={`sidebar-nav-link ${path.includes('timetable') ? 'active' : ''}`}>
                <i className="fa-solid fa-calendar-days nav-icon"></i>
                <span>Class Timetable</span>
              </Link>
              <Link to="/unilms/lms/attendance" className={`sidebar-nav-link ${path.includes('attendance') ? 'active' : ''}`}>
                <i className="fa-solid fa-clipboard-user nav-icon"></i>
                <span>Attendance Monitor</span>
              </Link>
              <Link to="/unilms/lms/portal/grade_card" className={`sidebar-nav-link ${path.includes('grade_card') ? 'active' : ''}`}>
                <i className="fa-solid fa-award nav-icon"></i>
                <span>Semester Grade Card</span>
              </Link>
              <Link to="/unilms/lms/materials" className={`sidebar-nav-link ${path.includes('materials') ? 'active' : ''}`}>
                <i className="fa-solid fa-book-open nav-icon" style={{ color: "#38bdf8" }}></i>
                <span>Course Materials &amp; Notes</span>
              </Link>
              <Link to="/unilms/lms/obe" className={`sidebar-nav-link ${path.includes('obe') ? 'active' : ''}`}>
                <i className="fa-solid fa-bullseye nav-icon"></i>
                <span>OBE Outcomes &amp; Matrix</span>
              </Link>

              </div>
              {/* Career & Industry */}
              <button type="button" className="nav-category-header nav-group-toggle" aria-expanded={!closedGroups.includes('career')} onClick={() => toggleGroup('career')}>
                <span>Career &amp; Industry</span><i className={`fa-solid fa-chevron-${closedGroups.includes('career') ? 'right' : 'down'}`} aria-hidden="true"></i>
              </button>
              <div className={`nav-group ${closedGroups.includes('career') && !groupHasActive('career') ? 'nav-group-closed' : ''}`}>
              <Link to="/unilms/lms/internships/v2" className={`sidebar-nav-link ${path.includes('internships') ? 'active' : ''}`}>
                <i className="fa-solid fa-route nav-icon"></i>
                <span>Industry Internships</span>
                {renderBadge('/unilms/lms/internships')}
              </Link>
              <Link to="/unilms/lms/placements" className={`sidebar-nav-link ${path.includes('placements') ? 'active' : ''}`}>
                <i className="fa-solid fa-building-user nav-icon"></i>
                <span>Placements Hub</span>
                {renderBadge('/unilms/lms/placements')}
              </Link>
              {isLmsEnabled && isLmsFeatureOn(currentTenant, 'masterclasses') && (
                <Link to="/unilms/lms/learn" className={`sidebar-nav-link ${path.includes('learn') ? 'active' : ''}`}>
                  <i className="fa-solid fa-graduation-cap nav-icon" style={{ color: "#A855F7" }}></i>
                  <span>Courses</span>
                </Link>
              )}

              </div>
              {/* Student Services & Desk */}
              <button type="button" className="nav-category-header nav-group-toggle" aria-expanded={!closedGroups.includes('services')} onClick={() => toggleGroup('services')}>
                <span>Campus Life &amp; Services</span><i className={`fa-solid fa-chevron-${closedGroups.includes('services') ? 'right' : 'down'}`} aria-hidden="true"></i>
              </button>
              <div className={`nav-group ${closedGroups.includes('services') && !groupHasActive('services') ? 'nav-group-closed' : ''}`}>
              <Link to="/unilms/lms/fees" className={`sidebar-nav-link ${path.includes('fees') ? 'active' : ''}`}>
                <i className="fa-solid fa-indian-rupee-sign nav-icon"></i>
                <span>Fee Ledger &amp; Dues</span>
              </Link>
              <Link to="/unilms/lms/portal/self_service" className={`sidebar-nav-link ${path.includes('self_service') ? 'active' : ''}`}>
                <i className="fa-solid fa-receipt nav-icon"></i>
                <span>Self Service</span>
              </Link>
              <Link to="/unilms/lms/portal/certificate_requests" className={`sidebar-nav-link ${path.includes('certificate_requests') ? 'active' : ''}`}>
                <i className="fa-solid fa-certificate nav-icon" style={{ color: "#EAB308" }}></i>
                <span>Certificates</span>
              </Link>
              <Link to="/unilms/lms/portal/exam_applications" className={`sidebar-nav-link ${path.includes('exam_applications') ? 'active' : ''}`}>
                <i className="fa-solid fa-file-signature nav-icon"></i>
                <span>Exam Applications</span>
              </Link>
              <Link to="/unilms/lms/portal/subject_registration" className={`sidebar-nav-link ${path.includes('subject_registration') ? 'active' : ''}`}>
                <i className="fa-solid fa-layer-group nav-icon"></i>
                <span>Subject Registration</span>
              </Link>
              <Link to="/unilms/lms/portal/revaluation" className={`sidebar-nav-link ${path.includes('/portal/revaluation') ? 'active' : ''}`}>
                <i className="fa-solid fa-magnifying-glass-chart nav-icon"></i>
                <span>Revaluation</span>
              </Link>
              <Link to="/unilms/lms/portal/leaves" className={`sidebar-nav-link ${path.includes('/portal/leaves') ? 'active' : ''}`}>
                <i className="fa-solid fa-calendar-minus nav-icon"></i>
                <span>Leave Applications</span>
              </Link>
              <Link to="/unilms/lms/portal/diary" className={`sidebar-nav-link ${path.includes('diary') ? 'active' : ''}`}>
                <i className="fa-solid fa-book-bookmark nav-icon" style={{ color: "#14B8A6" }}></i>
                <span>Campus Notices &amp; Diary</span>
              </Link>
              <Link to="/unilms/lms/portal/hostel" className={`sidebar-nav-link ${path.includes('hostel') ? 'active' : ''}`}>
                <i className="fa-solid fa-hotel nav-icon"></i>
                <span>Residential Hostel</span>
              </Link>
              <Link to="/unilms/lms/portal/library" className={`sidebar-nav-link ${path.includes('/portal/library') ? 'active' : ''}`}>
                <i className="fa-solid fa-book nav-icon"></i>
                <span>Library Books</span>
              </Link>
              <Link to="/unilms/lms/portal/transport" className={`sidebar-nav-link ${path.includes('transport') ? 'active' : ''}`}>
                <i className="fa-solid fa-bus nav-icon"></i>
                <span>Campus Transit</span>
              </Link>
              <Link to="/unilms/lms/portal/complaints" className={`sidebar-nav-link ${path.includes('complaints') ? 'active' : ''}`}>
                <i className="fa-solid fa-shield-halved nav-icon" style={{ color: "#F43F5E" }}></i>
                <span>Complaints &amp; Grievances</span>
              </Link>
              <Link to="/unilms/lms/portal/feedback" className={`sidebar-nav-link ${path.includes('feedback') ? 'active' : ''}`}>
                <i className="fa-solid fa-comment-dots nav-icon"></i>
                <span>Course Feedback</span>
              </Link>
              <Link to="/unilms/lms/portal/surveys" className={`sidebar-nav-link ${path.includes('/portal/surveys') ? 'active' : ''}`}>
                <i className="fa-solid fa-square-poll-vertical nav-icon"></i>
                <span>Feedback Surveys</span>
              </Link>
              <Link to="/unilms/lms/portal/privacy" className={`sidebar-nav-link ${path.includes('/portal/privacy') ? 'active' : ''}`}>
                <i className="fa-solid fa-user-shield nav-icon"></i>
                <span>My Data &amp; Privacy</span>
              </Link>
              {studentInfo.status === 'Graduated' && (
                <>
                  <div className="sidebar-section-label">Alumni Portal</div>
                  <Link to="/unilms/lms/alumni/profile" className={`sidebar-nav-link ${path.includes('/lms/alumni/profile') ? 'active' : ''}`}>
                    <i className="fa-solid fa-user-graduate nav-icon" style={{ color: '#8B5CF6' }}></i>
                    <span>Alumni Profile</span>
                  </Link>
                  <Link to="/unilms/lms/portal/certificate_requests" className={`sidebar-nav-link ${path.includes('certificate_requests') ? 'active' : ''}`}>
                    <i className="fa-solid fa-certificate nav-icon"></i>
                    <span>Certificates Request</span>
                  </Link>
                </>
              )}
              </div>
            </div>
          </aside>

          {/* Main Viewport Wrapper */}
          <div className="lms-main-wrapper">
            {/* Top Responsive Header Navbar */}
            <header className="lms-top-header">
              <div className="header-left">
                <button 
                  type="button"
                  className="btn-mobile-toggle" 
                  onClick={() => setIsSidebarOpen(true)}
                  aria-label="Open sidebar navigation"
                  title="Toggle Navigation"
                >
                  <i className="fa-solid fa-bars"></i>
                </button>
                <div className="page-breadcrumb">
                  <span className="breadcrumb-root">Student Portal</span>
                  {getPageName() && (
                    <>
                      <i className="fa-solid fa-chevron-right breadcrumb-sep" style={{ fontSize: "12px", opacity: 0.5 }}></i>
                      <span className="current">{getPageName()}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="header-right">
                {isLmsEnabled && isLmsFeatureOn(currentTenant, 'masterclasses') && (
                  <Link to="/unilms/lms/learn" className="ui-btn ui-btn--secondary" title="Open courses" style={{ textDecoration: 'none' }}>
                    <i className="fa-solid fa-graduation-cap"></i> <span>Courses</span>
                  </Link>
                )}

                <div className="term-badge-header">
                  <i className="fa-solid fa-graduation-cap"></i>
                  <span className="term-text-full">
                    {String(studentInfo.termType || 'SEMESTER').toUpperCase() === 'ANNUAL' ? 'Year' : 'Semester'} {studentInfo.semester} ({getCurrentAcademicYear()})
                  </span>
                  <span className="term-text-short">
                    {String(studentInfo.termType || 'SEMESTER').toUpperCase() === 'ANNUAL' ? 'Yr' : 'Sem'} {studentInfo.semester}
                  </span>
                </div>

                {/* Notifications */}
                <NotificationBell scope="college" />

                {/* Theme Palette & Dark Mode Controls */}
                <div className="theme-control-box" ref={paletteRef} style={{ position: 'relative' }}>
                  <button 
                    type="button" 
                    className={`theme-btn ${showPalette ? 'active' : ''}`} 
                    onClick={() => setShowPalette((prev) => !prev)} 
                    title="Change Color Palette"
                  >
                    <i className="fa-solid fa-palette"></i>
                  </button>
                  <button 
                    type="button" 
                    className="theme-btn" 
                    onClick={handleToggleDarkMode} 
                    title="Toggle Dark/Light Mode"
                  >
                    <i className={`fa-solid ${isDarkMode ? 'fa-sun' : 'fa-moon'}`}></i>
                  </button>

                  {/* Palette Modal Dropdown */}
                  {showPalette && (
                    <div 
                      id="paletteDropdownMenu" 
                      className="palette-dropdown-menu"
                    >
                      <div className="palette-title">
                        Theme Color
                      </div>
                      <div className="palette-colors-row">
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

                {/* Student Profile Dropdown Trigger */}
                <div className="user-profile-dropdown-wrapper" ref={userDropdownRef} style={{ position: 'relative' }}>
                  <div 
                    className="header-avatar" 
                    title={`${studentInfo.name} (${studentInfo.rollNumber})`}
                    onClick={() => setShowUserDropdown(prev => !prev)}
                    style={{ cursor: 'pointer', userSelect: 'none' }}
                  >
                    {studentInfo.name.charAt(0)}
                  </div>

                  {showUserDropdown && (
                    <div 
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 10px)',
                        right: 0,
                        width: '240px',
                        maxWidth: 'calc(100vw - 20px)',
                        boxSizing: 'border-box',
                        background: 'var(--surface, #ffffff)',
                        border: '1px solid var(--border, rgba(0,0,0,0.1))',
                        borderRadius: '16px',
                        boxShadow: '0 16px 36px rgba(0, 0, 0, 0.18)',
                        padding: '14px',
                        zIndex: 9999,
                        animation: 'fadeIn 0.18s ease-out'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '10px', borderBottom: '1px solid var(--border, rgba(0,0,0,0.06))' }}>
                        <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--c-brand)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '14px' }}>
                          {studentInfo.name.charAt(0)}
                        </div>
                        <div>
                          <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main, #0F172A)' }}>
                            {studentInfo.name}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '600' }}>
                            {studentInfo.rollNumber} &bull; {studentInfo.program}
                          </div>
                        </div>
                      </div>

                      <div style={{ margin: '8px 0', borderTop: '1px solid var(--border, rgba(0,0,0,0.06))' }}></div>

{/* F17-07: profile page path fixed (was a 404) plus a working change-password page */}
                                            <Link
                        to="/unilms/lms/portal/self_service"
                        onClick={() => setShowUserDropdown(false)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          color: 'var(--text-main, #0F172A)',
                          textDecoration: 'none',
                          fontSize: '13px',
                          fontWeight: '600',
                        }}
                      >
                        <i className="fa-solid fa-id-card" style={{ width: '16px', color: 'var(--c-brand)' }}></i>
                        <span>My Profile</span>
                      </Link>
                                            <Link
                        to="/unilms/change-password"
                        onClick={() => setShowUserDropdown(false)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          color: 'var(--text-main, #0F172A)',
                          textDecoration: 'none',
                          fontSize: '13px',
                          fontWeight: '600',
                        }}
                      >
                        <i className="fa-solid fa-key" style={{ width: '16px', color: 'var(--c-brand)' }}></i>
                        <span>Change Password</span>
                      </Link>

                      <button 
                        type="button" 
                        onClick={() => {
                          setShowUserDropdown(false);
                          setShowLogout(true);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          background: 'none',
                          border: 'none',
                          color: 'var(--c-danger-fg)',
                          fontSize: '13px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          textAlign: 'left',
                          width: '100%'
                        }}
                      >
                        <i className="fa-solid fa-arrow-right-from-bracket" style={{ width: '16px' }}></i>
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* Sub-Page Content Container */}
            <main className="lms-page-container">
              <React.Suspense fallback={
                <div style={{ padding: '28px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '300px' }}>
                  <div style={{ width: '28px', height: '28px', border: '2.5px solid rgba(99,102,241,0.2)', borderTopColor: '#6366f1', borderRadius: '50%', animation: 'unilmsSpin 0.75s linear infinite' }} />
                </div>
              }>
                {/* N11-07: only the LMS-tab pages need the LMS plan; course materials and their player are part of Academics (CMS). */}
                {!isLmsEnabled && (path.includes('/lms/learn') || path.includes('/lms/career') || path.includes('/lms/quizzes')) ? (
                  <div style={{ maxWidth: '520px', margin: '60px auto', padding: '22px', borderRadius: '16px', background: 'var(--surface)', border: '1px solid var(--border)', textAlign: 'center' }}>
                    <h2 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: 700 }}>Not included in your plan</h2>
                    <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13.5px' }}>
                      The LMS &amp; Career Suite is not enabled for your institution. Contact your campus administrator to upgrade.
                    </p>
                  </div>
                ) : (
                  <><DpdpConsentGate /><Outlet /></>
                )}
              </React.Suspense>
            </main>
          </div>

          {/* Sign Out Modal Confirmation */}
          {showLogout && (
            <div id="lmsLogoutModal" style={{ display: "flex", position: "fixed", inset: "0", background: "rgba(0,0,0,0.6)", backdropFilter: "blur(6px)", zIndex: 9999, alignItems: "center", justifyContent: "center" }}>
              <div style={{ background: "var(--surface)", borderRadius: "20px", padding: "28px", width: "100%", maxWidth: "380px", textAlign: "center", boxShadow: "0 20px 40px rgba(0,0,0,0.25)", border: "1px solid var(--border)" }}>
                <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "rgba(239, 68, 68, 0.1)", color: "var(--c-danger-fg)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", margin: "0 auto 16px" }}>
                  <i className="fa-solid fa-arrow-right-from-bracket"></i>
                </div>
                <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: "700", marginBottom: "8px" }}>Sign Out of LMS?</h3>
                <p style={{ color: "var(--text-muted)", fontSize: "13.5px", marginBottom: "24px" }}>Are you sure you want to end your student session?</p>
                <div style={{ display: "flex", gap: "10px" }}>
                  <button type="button" onClick={() => setShowLogout(false)} className="btn btn-outline" style={{ flex: "1" }}>Cancel</button>
                  <button type="button" onClick={handleLogout} className="btn btn-primary" style={{ flex: "1", background: "#ef4444", border: "none", color: "white" }}>Sign Out</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default LmsLayout;

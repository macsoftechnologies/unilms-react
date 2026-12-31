import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTenant } from '../../context/TenantContext';
import { useAuth } from '../../context/AuthContext';
import ErrorBoundary from '../../components/ErrorBoundary';
import SubscriptionBanner from '../../components/SubscriptionBanner';
import { facultyService } from '../../services/faculty.service';
import api from '../../services/api';
import NotificationBell from '../../components/NotificationBell';
import DpdpConsentGate from '../../components/DpdpConsentGate';
import { useSidebarBadges } from '../../hooks/useSidebarBadges';
import { isLmsFeatureOn } from '../../utils/lmsFeatures';
import { appPath } from '../../utils/appUrl';

const themeGradients = {
  purple: {
    primary: '#7C3AED',
    primaryHover: '#6D28D9',
    // One navy menu for every theme; the theme shows as a faint glow and the active-item bar
    sidebarBg: 'radial-gradient(ellipse 120% 38% at 12% 0%, rgba(124, 58, 237, 0.22) 0%, transparent 70%), linear-gradient(180deg, #0B1220 0%, #111A33 100%)',
    waveBg: 'none',
    accentLight: '#C4B5FD'
  },
  blue: {
    primary: '#2563EB',
    primaryHover: '#1D4ED8',
    // One navy menu for every theme; the theme shows as a faint glow and the active-item bar
    sidebarBg: 'radial-gradient(ellipse 120% 38% at 12% 0%, rgba(37, 99, 235, 0.22) 0%, transparent 70%), linear-gradient(180deg, #0B1220 0%, #111A33 100%)',
    waveBg: 'none',
    accentLight: '#93C5FD'
  },
  emerald: {
    primary: '#059669',
    primaryHover: '#047857',
    // One navy menu for every theme; the theme shows as a faint glow and the active-item bar
    sidebarBg: 'radial-gradient(ellipse 120% 38% at 12% 0%, rgba(5, 150, 105, 0.22) 0%, transparent 70%), linear-gradient(180deg, #0B1220 0%, #111A33 100%)',
    waveBg: 'none',
    accentLight: '#6EE7B7'
  },
  amber: {
    primary: '#D97706',
    primaryHover: '#B45309',
    // One navy menu for every theme; the theme shows as a faint glow and the active-item bar
    sidebarBg: 'radial-gradient(ellipse 120% 38% at 12% 0%, rgba(217, 119, 6, 0.22) 0%, transparent 70%), linear-gradient(180deg, #0B1220 0%, #111A33 100%)',
    waveBg: 'none',
    accentLight: '#FCD34D'
  },
  rose: {
    primary: '#E11D48',
    primaryHover: '#BE123C',
    // One navy menu for every theme; the theme shows as a faint glow and the active-item bar
    sidebarBg: 'radial-gradient(ellipse 120% 38% at 12% 0%, rgba(225, 29, 72, 0.22) 0%, transparent 70%), linear-gradient(180deg, #0B1220 0%, #111A33 100%)',
    waveBg: 'none',
    accentLight: '#FDA4AF'
  },
  teal: {
    primary: '#0D9488',
    primaryHover: '#0F766E',
    // One navy menu for every theme; the theme shows as a faint glow and the active-item bar
    sidebarBg: 'radial-gradient(ellipse 120% 38% at 12% 0%, rgba(13, 148, 136, 0.22) 0%, transparent 70%), linear-gradient(180deg, #0B1220 0%, #111A33 100%)',
    waveBg: 'none',
    accentLight: '#5EEAD4'
  }
};

const OrgLayout = () => {
  const { currentTenant } = useTenant();
  const isLmsEnabled = Boolean(currentTenant && (currentTenant.lmsEnabled === true || currentTenant.lms_enabled === true));
  const { user, logout, refreshAccess } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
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

  const [activeTheme, setActiveTheme] = useState(() => localStorage.getItem('org_theme_color') || 'purple');
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('org_theme_mode') === 'dark');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const currentUser = useMemo(() => {
    try {
      const stored = localStorage.getItem('unilms_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        return { ...(user || {}), ...parsed };
      }
    } catch { }
    return user || null;
  }, [user, location.pathname]);

  const userRole = (currentUser?.role || localStorage.getItem('org_user_role') || 'admin').toLowerCase();
  const isFaculty = path.startsWith('/unilms/faculty') || path.startsWith('/faculty') || userRole === 'faculty';
  const [currPersona, setCurrPersona] = useState(() => localStorage.getItem('faculty_persona') || 'faculty');

  // Dynamic Verified Faculty Privileges (isClassTeacher, isHOD)
  const [privileges, setPrivileges] = useState(() => {
    try {
      const cached = localStorage.getItem('unilms_privileges');
      if (cached) return JSON.parse(cached);
    } catch { }
    return {
      isFaculty: isFaculty,
      isClassTeacher: false,
      isHOD: false,
      designation: '',
      department: '',
      assignedSections: []
    };
  });

  const [staffAttendanceEnabled, setStaffAttendanceEnabled] = useState(true);

  // Fetch verified privileges from backend for faculty
  useEffect(() => {
    if (isFaculty) {
      setPrivileges({
        isFaculty: true,
        isClassTeacher: false,
        isHOD: false,
        designation: '',
        department: '',
        assignedSections: [],
      });
      const fetchPrivs = async () => {
        try {
          const res = await facultyService.getPrivileges({
            email: currentUser?.email || localStorage.getItem('org_user_email'),
            staffId: currentUser?.id
          });
          const privData = (res && res.isFaculty !== undefined) ? res : (res?.data || res);
          if (privData && privData.isFaculty !== undefined) {
            setPrivileges(privData);
            localStorage.setItem('unilms_privileges', JSON.stringify(privData));
            const currentP = localStorage.getItem('faculty_persona') || 'faculty';
            if (currentP === 'hod' && !privData.isHOD) {
              setCurrPersona('faculty');
              localStorage.setItem('faculty_persona', 'faculty');
            } else if (currentP === 'class_teacher' && !privData.isClassTeacher) {
              setCurrPersona('faculty');
              localStorage.setItem('faculty_persona', 'faculty');
            }
          }
        } catch (err) {
          console.warn('Could not load faculty privileges:', err);
        }
      };
      fetchPrivs();
    } else {
      setPrivileges({
        isFaculty: false,
        isClassTeacher: false,
        isHOD: false,
        designation: '',
        department: '',
        assignedSections: [],
      });
    }
  }, [isFaculty, currentUser?.id]);

  // Immediate Session & Route Protection Guard (Prevents back-button access after sign out)
  useEffect(() => {
    const storedToken = localStorage.getItem('unilms_access_token');
    const storedUser = localStorage.getItem('unilms_user');
    if (!storedToken || !storedUser) {
      navigate(isFaculty ? '/unilms/faculty/login' : '/unilms/org/login', { replace: true });
    }
  }, [location.pathname, isFaculty, navigate]);

  useEffect(() => {
    const syncPersona = () => {
      const p = localStorage.getItem('faculty_persona') || 'faculty';
      setCurrPersona(p);
    };
    window.addEventListener('faculty_persona_changed', syncPersona);
    return () => window.removeEventListener('faculty_persona_changed', syncPersona);
  }, []);

  // Automatically close mobile sidebar when path changes
  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [path]);

  // Lock body scroll when mobile sidebar drawer is open
  useEffect(() => {
    if (isMobileSidebarOpen) {
      document.body.classList.add('mobile-sidebar-open');
    } else {
      document.body.classList.remove('mobile-sidebar-open');
    }
    return () => {
      document.body.classList.remove('mobile-sidebar-open');
    };
  }, [isMobileSidebarOpen]);

  // Close menus on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsMobileSidebarOpen(false);
        setShowPalette(false);
        setShowUserDropdown(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSwitchPersona = (p) => {
    if (p === 'class_teacher' && !privileges.isClassTeacher) {
      return;
    }
    if (p === 'hod' && !privileges.isHOD) {
      return;
    }
    setCurrPersona(p);
    localStorage.setItem('faculty_persona', p);
    window.dispatchEvent(new Event('faculty_persona_changed'));
    if (path.startsWith('/unilms/org/') && !path.startsWith('/unilms/org/faculty')) {
      navigate('/unilms/faculty/dashboard');
    }
  };

  const paletteRef = useRef(null);
  const userDropdownRef = useRef(null);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showMoreModules, setShowMoreModules] = useState(false);
  const [dropdownPos, setDropdownPos] = useState({ top: 70, right: 20 });
  const modulesCardRef = useRef(null);
  const moreModulesRef = useRef(null);
  const moreDropdownRef = useRef(null);

  const handleToggleMoreModules = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!showMoreModules && moreModulesRef.current) {
      const rect = moreModulesRef.current.getBoundingClientRect();
      const rightOffset = Math.max(16, window.innerWidth - rect.right);
      setDropdownPos({
        top: Math.round(rect.bottom + 8),
        right: Math.round(rightOffset)
      });
    }
    setShowMoreModules(prev => !prev);
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (paletteRef.current && !paletteRef.current.contains(e.target)) {
        setShowPalette(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target)) {
        setShowUserDropdown(false);
      }
      if (moreModulesRef.current && !moreModulesRef.current.contains(e.target) &&
          (!moreDropdownRef.current || !moreDropdownRef.current.contains(e.target))) {
        setShowMoreModules(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync theme and dark mode
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme);
    document.body.setAttribute('data-theme', activeTheme);
    localStorage.setItem('org_theme_color', activeTheme);

    const t = themeGradients[activeTheme] || themeGradients.purple;
    let styleTag = document.getElementById('dynamic-theme-style');
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'dynamic-theme-style';
      document.head.appendChild(styleTag);
    }
    styleTag.innerHTML = `
      :root, html, body {
        --primary: ${t.primary} !important;
        --primary-hover: ${t.primaryHover} !important;
        --c-brand: ${t.primary} !important;
        --c-brand-hover: ${t.primaryHover} !important;
      }
      .sidebar {
        background: ${t.sidebarBg} !important;
      }
      .sidebar::before {
        background: ${t.waveBg} !important;
      }
      .nav-item.active {
        background: rgba(255, 255, 255, 0.10) !important;
        color: #FFFFFF !important;
        border-radius: 8px !important;
        box-shadow: inset 3px 0 0 ${t.accentLight || '#818CF8'} !important;
      }
      .nav-item.active i,
      .nav-item.active span {
        color: #FFFFFF !important;
        opacity: 1 !important;
      }
      .btn-primary {
        background: ${t.primary} !important;
        color: #ffffff !important;
      }
    `;
  }, [activeTheme]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark-mode');
      document.body.classList.add('dark-mode');
      localStorage.setItem('org_theme_mode', 'dark');
    } else {
      document.documentElement.classList.remove('dark-mode');
      document.body.classList.remove('dark-mode');
      localStorage.setItem('org_theme_mode', 'light');
    }
  }, [darkMode]);

  // Determine active module
  let activeModule = 'admissions';
  if (path.includes('/org/admissions')) {
    activeModule = 'admissions';
  } else if (
    path.includes('/org/academics') ||
    path.includes('/org/faculty') ||
    path.includes('/org/attendance') ||
    path.includes('/org/obe') ||
    path.includes('/org/marks') ||
    path.includes('/org/timetable') ||
    path.includes('/org/students') ||
    path.includes('/org/materials') ||
    path.includes('/org/assessments') ||
    path.includes('/org/assignments') ||
    path.includes('/org/quizzes')
  ) {
    activeModule = 'academics';
  } else if (path.includes('/org/examinations')) {
    activeModule = 'examinations';
  } else if (path.includes('/org/fees')) {
    activeModule = 'fees';
  } else if (path.includes('/org/hr') || path.includes('/org/payroll')) {
    activeModule = 'hr';
  } else if (path.includes('/org/accounts')) {
    activeModule = 'accounts';
  } else if (path.includes('/org/placements') || path.includes('/org/internships')) {
    activeModule = 'placements';
  } else if (path.includes('/org/transport')) {
    activeModule = 'transport';
  } else if (path.includes('/org/library')) {
    activeModule = 'library';
  } else if (path.includes('/org/stores')) {
    activeModule = 'stores';
  } else if (path.includes('/org/staff')) {
    activeModule = 'staff';
  } else if (path.includes('/org/correspondence')) {
    activeModule = 'correspondence';
  } else if (path.includes('/org/front_office') || path.includes('/org/front-office')) {
    activeModule = 'front_office';
  } else if (path.includes('/org/hostel')) {
    activeModule = 'hostel';
  } else if (path.includes('/org/administration')) {
    activeModule = 'administration';
  } else if (path.includes('/org/lms')) {
    activeModule = 'lms';
  } else if (path.includes('/org/mis')) {
    activeModule = 'mis';
  } else if (path.includes('/org/systems')) {
    activeModule = 'systems';
  }

  // Determine dynamic page title
  const getPageTitle = () => {
    if (/\/org\/dashboard\/?$/.test(path)) return 'Home';
    if (path.includes('/faculty/dashboard') || path.includes('/org/faculty_dashboard')) return 'Dashboard';
    if (path.includes('/mentor_allocation')) return 'Mentor Allocation';
    if (path.includes('/faculty/my_mentees')) return 'My Mentees';
    if (path.includes('/surveys')) return 'Feedback Surveys';
    if (path.includes('/events')) return 'Events & Extension Activities';
    if (path.includes('/faculty/my_research')) return 'My Research & Publications';
    if (path.includes('/academics/research')) return 'Research & Publications';
    if (path.includes('/academics/alumni')) return 'Alumni Directory & Progression';
    if (path.includes('/systems/dpdp')) return 'Data Protection (DPDP)';
    if (path.includes('/privacy')) return 'My Data & Privacy';
    if (path.includes('/accreditation')) return 'Accreditation (NAAC / NBA / NIRF)';
    if (path.includes('/allocations')) return 'Subject & Faculty Allocations';
    if (path.includes('/faculty/class_teacher_monitor')) return 'Class Teacher Monitor';
    if (path.includes('/faculty/profiles')) return 'Faculty Directory & Profiles';
    if (path.includes('/faculty/subjects')) return 'My Subjects';
    if (path.includes('/attendance')) return 'Attendance Management';
    if (path.includes('/assignments')) return 'Assignments & Tasks';
    if (path.includes('/faculty/marks')) return 'Faculty Marks Entry';
    if (path.includes('/faculty/timetable')) return 'My Timetable';
    if (path.includes('/faculty/po_setup') || path.includes('/faculty/po-setup')) return 'POs & PSOs Setup';
    if (path.includes('/faculty/co_po_matrix')) return 'CO-PO Articulation Matrix';
    if (path.includes('/faculty/po_attainment')) return 'PO Attainment Report';
    if (path.includes('/faculty/my-attendance')) return 'My Attendance';
    if (path.includes('/faculty/malpractice')) return 'Malpractice Cases';
    if (path.includes('/faculty/payslips')) return 'My Payslips';
    if (path.includes('/internships')) return 'Internships';
    if (path.includes('/faculty/attainment')) return 'OBE Attainment Report';
    if (path.includes('/faculty/electives-approval')) return 'Department Elective Approvals';
    if (path.includes('/faculty/leaves')) {
      return currPersona === 'hod'
        ? 'Faculty Leaves & OD Approvals'
        : currPersona === 'class_teacher'
        ? 'Student Leaves & Absence Approvals'
        : 'My Leaves & Leave Applications';
    }
    if (path.includes('/faculty/groups')) return 'Student Groups';
    if (path.includes('/faculty/lesson_plans')) return 'Lesson Plans';
    if (path.includes('/faculty/projects')) return 'My Projects';
    if (path.includes('/org/academics/projects')) return 'Student Projects';
    if (path.includes('/admissions/joining_analytics') || path.includes('/admissions/joining-analytics') || path.includes('/admissions/funnel')) return 'Admissions Funnel';
    if (path.includes('/academics/student_analysis') || path.includes('/academics/student-analysis') || path.includes('/students/analysis')) return 'Student Analysis';
    if (path.includes('/mis/dashboard') || path === '/unilms/org/mis') return 'MIS Dashboard';
    if (path.includes('/mis/reports')) return 'MIS Reports';
    if (path.includes('/admissions/dashboard')) return 'Admissions Dashboard';
    if (path.includes('/admissions/leads')) return 'Leads (CRM)';
    if (path.includes('/admissions/applications')) return 'Applications';
    if (path.includes('/admissions/documents')) return 'Verification';
    if (path.includes('/admissions/offers')) return 'Offers';
    if (path.includes('/admissions/offer_letter_pdf')) return 'Offer Letter PDF';
    if (path.includes('/admissions/payments')) return 'Payments';
    if (path.includes('/admissions/enrollment')) return 'Enrollment';
    if (path.includes('/admissions/college_strength')) return 'College Strength';
    if (path.includes('/admissions/categories')) return 'Categories/Castes';
    if (path.includes('/admissions/scholarships')) return 'Scholarships';
    if (path.includes('/admissions/detained')) return 'Detained Students';

    if (path.includes('/academics/dashboard')) return 'Academics';
    if (path.includes('/academics/departments')) return 'Academic Departments';
    if (path.includes('/academics/programs')) return 'Degree Programs';
    if (path.includes('/academics/regulations')) return 'Academic Regulations';
    if (path.includes('/academics/academic_years')) return 'Academic Years';
    if (path.includes('/academics/rollover')) return 'Year-End Rollover';
    if (path.includes('/academics/setup')) return 'College Setup Checklist';
    if (path.includes('/academics/semesters')) return 'Semesters';
    if (path.includes('/academics/cohorts')) return 'Batches & Cohorts';
    if (path.includes('/academics/sections')) return 'Class Sections';
    if (path.includes('/academics/subjects')) return 'Subjects';
    if (path.includes('/timetable')) return 'Timetable & Periods';
    if (path.includes('/attendance')) return 'Attendance & Roll Call';
    if (path.includes('/students')) return 'Student Directory';
    if (path.includes('/materials')) return 'Study Materials';
    if (path.includes('/obe/bulk_upload')) return 'Upload COs & CO-PO Mapping';
    if (path.includes('/obe/po_report')) return 'PO Attainment Report';
    if (path.includes('/obe/admin_po_setup') || path.includes('/po_setup')) return 'POs & PSOs Setup';
    if (path.includes('/obe/faculty_mapping_matrix') || path.includes('/co_po_matrix')) return 'CO-PO Matrix';
    if (path.includes('/obe/attainment_report') || path.includes('/attainment')) return 'Attainment Report';
    if (path.includes('/obe/gap_analysis') || path.includes('/gap_analysis')) return 'CO Gap Analysis & Action Plan';
    if (path.includes('/marks/components') || path.includes('/obe/admin_components_setup')) return 'Components & Assessment Mapping';
    if (path.includes('/marks/entry') || path.includes('/marks/faculty_marks_entry')) return 'Marks Entry';
    if (path.includes('/marks/audit')) return 'Marks Audit Log';
    if (path.includes('/assessments')) return 'Assessments';

    if (path.includes('/examinations')) return 'Examinations';
    if (path.includes('/fees/matrix')) return 'Fee Structure';
    if (path.includes('/fees/invoicing')) return 'Billing & Invoices';
    if (path.includes('/fees/collections')) return 'Collections Counter';
    if (path.includes('/fees/online_payments')) return 'Online Payments';
    if (path.includes('/fees/dues_list')) return 'Collections Counter';
    if (path.includes('/fees/structures') || path.includes('/fees/program_batches') || path.includes('/fees/semester_plan') || path.includes('/fees/types')) return 'Fee Structure';
    if (path.includes('/fees/manual_assign')) return 'Billing & Invoices';
    if (path.includes('/fees/receipt_pdf')) return 'Collections Counter';
    if (path.includes('/fees')) return 'Fees';
    if (path.includes('/hr')) return 'HR & Payroll';
    if (path.includes('/accounts')) return 'Accounts & Finance';
    if (path.includes('/placements')) return 'Placements & Internships';
    if (path.includes('/transport')) return 'Transport';
    if (path.includes('/library/books')) return 'Books Catalog';
    if (path.includes('/library/members')) return 'Library Members';
    if (path.includes('/library/issues')) return 'Issue & Return Books';
    if (path.includes('/library/categories')) return 'Book Categories';
    if (path.includes('/library/periodicals')) return 'Periodicals & Journals';
    if (path.includes('/library/stock')) return 'Stock Verification';
    if (path.includes('/library/suppliers')) return 'Suppliers & Publishers';
    if (path.includes('/library')) return 'Library';
    if (path.includes('/staff/directory')) return 'Staff Directory';
    if (path.includes('/staff/duties')) return 'Academic Duties';
    if (path.includes('/staff/certificates')) return 'Staff Certificates';
    if (path.includes('/staff/checklists')) return 'Staff Checklists';
    if (path.includes('/staff')) return 'Staff Directory';
    if (path.includes('/correspondence/templates')) return 'Message Templates';
    if (path.includes('/correspondence/festivals')) return 'Festival Greetings';
    if (path.includes('/correspondence')) return 'Announcements';

    // Front Office
    if (path.includes('/front_office/visitors') || path.includes('/front-office/visitors')) return 'Visitors';
    if (path.includes('/front_office/call_logs') || path.includes('/front_office/calls') || path.includes('/front-office/calls')) return 'Phone Call Logs';
    if (path.includes('/front_office/postal') || path.includes('/front-office/postal')) return 'Postal';
    if (path.includes('/front_office/enquiries') || path.includes('/front-office/enquiries')) return 'Admission Enquiries';
    if (path.includes('/front_office') || path.includes('/front-office')) return 'Front Office';

    // Hostel
    if (path.includes('/hostel/rooms')) return 'Hostel Rooms Setup';
    if (path.includes('/hostel/registrations')) return 'Hostel Registrations';
    if (path.includes('/hostel/outings')) return 'Hostel Outings & Passes';
    if (path.includes('/hostel')) return 'Hostel Dashboard';

    // Administration
    if (path.includes('/administration/college_details') || path.includes('/administration/college-details')) return 'College Details';
    if (path.includes('/administration/settings')) return 'Campus Settings';
    if (path.includes('/administration/online_payments')) return 'Online Payments Setup';
    if (path.includes('/administration/sms_log')) return 'SMS Log';
    if (path.includes('/administration/sms')) return 'SMS Setup';
    if (path.includes('/administration/lecture_halls') || path.includes('/administration/lecture-halls')) return 'Lecture Halls';
    if (path.includes('/administration/locations')) return 'Locations';
    if (path.includes('/administration/agents')) return 'Agents & Admission Counselors';
    if (path.includes('/administration/holidays')) return 'Academic & Public Holidays';
    if (path.includes('/administration')) return 'Administration';

    // LMS
    if (path.includes('/lms')) return 'LMS Courses';

    // System Settings
    if (path.includes('/systems/settings')) return 'System Settings';
    if (path.includes('/systems/users')) return 'Users';
    if (path.includes('/systems/access_groups') || path.includes('/systems/access-groups')) return 'Access Groups & Permissions';
    if (path.includes('/systems/audit_logs') || path.includes('/systems/audit-logs')) return 'Audit Log';
    if (path.includes('/systems/data_import')) return 'Data Import';
    if (path.includes('/systems')) return 'System Settings';

    const moduleFallbacks = {
      admissions: 'Admissions Dashboard',
      academics: 'Academics Management',
      examinations: 'Examinations',
      fees: 'Fees',
      hr: 'HR & Payroll',
      accounts: 'Accounts & Finance',
      placements: 'Placements & Internships',
      transport: 'Transport',
      library: 'Library',
      staff: 'Staff Directory',
      correspondence: 'Announcements',
      front_office: 'Front Office',
      hostel: 'Hostel Dashboard',
      administration: 'Campus Administration',
      lms: 'LMS Courses',
      mis: 'Institutional MIS & Analytics',
      systems: 'System Settings',
    };
    return moduleFallbacks[activeModule] || 'Campus ERP Dashboard';
  };

  // Master definition of institutional modules with access group keyword mappings
  const ALL_MODULES = useMemo(() => [
    { id: 'admissions', label: 'Admissions', path: '/unilms/org/admissions/dashboard', icon: 'fa-solid fa-user-plus', bg: '#EDE9FE', color: 'var(--c-brand)', groupKeywords: ['admission', 'crm', 'leads'] },
    { id: 'academics', label: 'Academics', path: '/unilms/org/academics/dashboard', icon: 'fa-solid fa-building-columns', bg: '#E0F2FE', color: '#0284C7', groupKeywords: ['academic', 'faculty allocation', 'curriculum'] },
    { id: 'examinations', label: 'Examinations', path: '/unilms/org/examinations', icon: 'fa-solid fa-file-pen', bg: '#D1FAE5', color: 'var(--c-success-fg)', groupKeywords: ['exam', 'marks processing', 'evaluation'] },
    { id: 'fees', label: 'Fees', path: '/unilms/org/fees/matrix', icon: 'fa-solid fa-indian-rupee-sign', bg: '#FEF3C7', color: 'var(--c-warning-fg)', groupKeywords: ['fee', 'student accounts'] },
    { id: 'hr', label: 'HR & Payroll', path: '/unilms/org/hr/employees', icon: 'fa-solid fa-users', bg: '#FCE7F3', color: '#DB2777', groupKeywords: ['hr', 'payroll', 'staff'] },
    { id: 'accounts', label: 'Accounts', path: '/unilms/org/accounts', icon: 'fa-solid fa-credit-card', bg: '#E0E7FF', color: 'var(--c-brand)', groupKeywords: ['account', 'finance', 'ledger'] },
    { id: 'placements', label: 'Placements', path: '/unilms/org/placements', icon: 'fa-solid fa-briefcase', bg: '#FFEDD5', color: '#EA580C', groupKeywords: ['placement', 'corporate', 'drive'] },
    { id: 'transport', label: 'Transport', path: '/unilms/org/transport/vehicles', icon: 'fa-solid fa-bus', bg: '#CCFBF1', color: '#0D9488', groupKeywords: ['transport', 'vehicle', 'bus'] },
    { id: 'mis', label: 'MIS & Reports', path: '/unilms/org/mis/dashboard', icon: 'fa-solid fa-chart-pie', bg: '#EEF2FF', color: 'var(--c-brand)', groupKeywords: ['mis', 'executive', 'cockpit'] },
    { id: 'library', label: 'Library', path: '/unilms/org/library', icon: 'fa-solid fa-book-bookmark', bg: '#ECFDF5', color: 'var(--c-success-fg)', groupKeywords: ['library', 'books'] },
    // N11-01: Stores & Assets is its own module so a Stores-only user lands there.
    { id: 'stores', label: 'Stores & Assets', path: '/unilms/org/stores', icon: 'fa-solid fa-boxes-stacked', bg: '#FFF7ED', color: '#C2410C', groupKeywords: ['stores', 'purchase', 'asset'] },
    { id: 'staff', label: 'Academic Staff', path: '/unilms/org/staff/directory', icon: 'fa-solid fa-user-tie', bg: '#F5F3FF', color: 'var(--c-brand)', groupKeywords: ['staff directory', 'staff'] },
    { id: 'correspondence', label: 'Correspondence', path: '/unilms/org/correspondence', icon: 'fa-solid fa-bullhorn', bg: '#FFF1F2', color: '#E11D48', groupKeywords: ['correspondence', 'notice', 'circular'] },
    { id: 'front_office', label: 'Front Office', path: '/unilms/org/front_office', icon: 'fa-solid fa-headset', bg: '#F0F9FF', color: '#0284C7', groupKeywords: ['front office', 'visitor'] },
    { id: 'hostel', label: 'Hostel', path: '/unilms/org/hostel', icon: 'fa-solid fa-bed', bg: '#FEF3C7', color: 'var(--c-warning-fg)', groupKeywords: ['hostel', 'residential'] },
    { id: 'administration', label: 'Administration', path: '/unilms/org/administration', icon: 'fa-solid fa-building-user', bg: '#F1F5F9', color: 'var(--c-text)', groupKeywords: ['campus administration', 'college details'] },
    { id: 'systems', label: 'Systems', path: '/unilms/org/systems/users', icon: 'fa-solid fa-gear', bg: '#F8FAFC', color: 'var(--c-text)', groupKeywords: ['system', 'security', 'settings', 'it', 'user access', 'helpdesk', 'audit'] },
  ], []);

  // What this user may do comes from their access groups on the server (GET /auth/me/access).
  // It is re-read on load and every minute, so a permission change shows up without signing out.
  useEffect(() => {
    refreshAccess();
    const timer = setInterval(() => refreshAccess(), 60000);
    return () => clearInterval(timer);
  }, [refreshAccess]);

  const userPermissions = useMemo(
    () => (Array.isArray(currentUser?.permissions) ? currentUser.permissions : []),
    [currentUser],
  );

  // Institution administrator: the primary admin account or a member of the Admin group.
  const isOrgAdmin = userRole === 'super_admin' || Boolean(currentUser?.is_org_admin);

  const can = useCallback(
    (perm) => isOrgAdmin || (Array.isArray(perm) ? perm : [perm]).some((p) => userPermissions.includes(p)),
    [isOrgAdmin, userPermissions],
  );

  useEffect(() => {
    const canReadHrSettings = isOrgAdmin || isFaculty || can('hr_attendance') || can('hr_employees') || can('hr_payroll');
    if (!canReadHrSettings) return;
    api.get('/hr/attendance/settings').then((r) => setStaffAttendanceEnabled(r.data?.enabled !== false)).catch(() => {});
  }, [isOrgAdmin, isFaculty, can]);
  // ---- Academics menu: grouped, collapsible, permission-aware ----
  const ACADEMICS_MENU = useMemo(() => {
    const STU = ['stu_view', 'stu_manage'];
    return [
      {
        key: 'setup',
        title: 'Curriculum setup',
        icon: 'fa-solid fa-sitemap',
        items: [
          { to: '/unilms/org/academics/setup', label: 'Setup Checklist', icon: 'fa-solid fa-list-check', perm: 'acad_structure', match: (p) => p.includes('/academics/setup') },
          { to: '/unilms/org/academics/departments', label: 'Departments', icon: 'fa-solid fa-building', perm: 'acad_structure', match: (p) => p.includes('/academics/departments') },
          { to: '/unilms/org/academics/programs', label: 'Programs', icon: 'fa-solid fa-certificate', perm: 'acad_structure', match: (p) => p.includes('/academics/programs') },
          { to: '/unilms/org/academics/regulations', label: 'Academic Regulations', icon: 'fa-solid fa-scroll', perm: 'acad_syllabus', match: (p) => p.includes('/academics/regulations') },
          { to: '/unilms/org/academics/academic_years', label: 'Academic Years', icon: 'fa-solid fa-calendar', perm: 'acad_structure', match: (p) => p.includes('/academics/academic_years') },
          { to: '/unilms/org/academics/semesters', label: 'Semesters', icon: 'fa-solid fa-layer-group', perm: 'acad_structure', match: (p) => p.includes('/academics/semesters') },
          { to: '/unilms/org/academics/subjects', label: 'Subjects', icon: 'fa-solid fa-book-open', perm: 'acad_syllabus', match: (p) => p.includes('/academics/subjects') },
          { to: '/unilms/org/academics/electives', label: 'Electives & Tracks', icon: 'fa-solid fa-diagram-project', perm: ['acad_structure', 'acad_syllabus'], match: (p) => p.includes('/academics/electives') },
        ],
      },
      {
        key: 'students',
        title: 'Students',
        icon: 'fa-solid fa-user-graduate',
        items: [
          {
            to: '/unilms/org/students',
            label: 'Student Directory',
            icon: 'fa-solid fa-user-graduate',
            perm: STU,
            match: (p) => p.includes('/org/students') && !p.includes('/org/students/parents') && !p.includes('/org/students/bulk_promote') && !p.includes('/org/students/apaar_status'),
          },
          { to: '/unilms/org/students/parents', label: 'Parent & Guardian Accounts', icon: 'fa-solid fa-people-roof', perm: STU, match: (p) => p.includes('/org/students/parents') },
          { to: '/unilms/org/students/apaar_status', label: 'APAAR / ABC ID Status', icon: 'fa-solid fa-fingerprint', perm: STU, match: (p) => p.includes('/org/students/apaar_status') },
          { to: '/unilms/org/academics/mentor_allocation', label: 'Mentor Allocation', icon: 'fa-solid fa-people-arrows', perm: 'acad_faculty', match: (p) => p.includes('/mentor_allocation') },
        ],
      },
      {
        key: 'teaching',
        title: 'Classes & teaching',
        icon: 'fa-solid fa-chalkboard-user',
        items: [
          { to: '/unilms/org/academics/cohorts', label: 'Batches (Cohorts)', icon: 'fa-solid fa-users', perm: 'acad_structure', match: (p) => p.includes('/academics/cohorts') },
          { to: '/unilms/org/academics/sections', label: 'Class Sections', icon: 'fa-solid fa-people-line', perm: 'acad_structure', match: (p) => p.includes('/academics/sections') },
          { to: '/unilms/org/academics/allocations', label: 'Faculty Allocations', icon: 'fa-solid fa-user-tie', perm: ['acad_faculty', 'acad_timetable'], match: (p) => p.includes('/academics/allocations') },
          { to: '/unilms/org/timetable', label: 'Timetable & Periods', icon: 'fa-solid fa-calendar-days', perm: 'acad_timetable', match: (p) => p.includes('/org/timetable') },
          { to: '/unilms/org/academics/timetable-generator', label: 'Auto Timetable', icon: 'fa-solid fa-wand-magic-sparkles', perm: 'acad_timetable', match: (p) => p.includes('/timetable-generator') },
          { to: '/unilms/org/attendance', label: 'Attendance', icon: 'fa-solid fa-clipboard-user', perm: ['acad_attendance', 'acad_student_analysis'], match: (p) => p.includes('/org/attendance') },
          { to: '/unilms/org/marks/components', label: 'Marks & Assessments', icon: 'fa-solid fa-list-check', perm: null, match: (p) => p.includes('/org/marks') || p.includes('/org/assessments') },
          { to: '/unilms/org/materials', label: 'Study Materials', icon: 'fa-solid fa-book', perm: null, match: (p) => p.includes('/org/materials') },
        ],
      },
      {
        key: 'yearend',
        title: 'Year-end',
        icon: 'fa-solid fa-flag-checkered',
        hint: 'Once a year. Affects every student — check before running.',
        items: [
          { to: '/unilms/org/students/bulk_promote', label: 'Semester Promotion', icon: 'fa-solid fa-graduation-cap', perm: 'stu_promote', adminOnly: true, match: (p) => p.includes('/org/students/bulk_promote') },
          { to: '/unilms/org/academics/rollover', label: 'Year-End Rollover', icon: 'fa-solid fa-forward-step', perm: 'acad_structure', match: (p) => p.includes('/academics/rollover') },
        ],
      },
      {
        key: 'iqac',
        title: 'Accreditation & engagement',
        icon: 'fa-solid fa-award',
        items: [
          { to: '/unilms/org/academics/teaching_methods', label: 'Teaching Methods', icon: 'fa-solid fa-people-group', perm: 'acad_teaching_methods', match: (p) => p.includes('/academics/teaching_methods') && !p.includes('teaching_methods_report') },
          { to: '/unilms/org/academics/teaching_methods_report', label: 'Teaching Methods Report', icon: 'fa-solid fa-chart-column', perm: ['acad_teaching_report', 'mis_compliance_naac', 'iqac_manage'], match: (p) => p.includes('/academics/teaching_methods_report') },
          { to: '/unilms/org/academics/projects', label: 'Student Projects', icon: 'fa-solid fa-diagram-project', perm: ['acad_projects', 'acad_projects_view'], match: (p) => p.includes('/academics/projects') },
          { to: '/unilms/org/academics/surveys', label: 'Feedback Surveys', icon: 'fa-solid fa-square-poll-vertical', perm: ['acad_faculty', 'acad_structure', 'stu_view'], match: (p) => p.includes('/academics/surveys') },
          { to: '/unilms/org/academics/research', label: 'Research & Publications', icon: 'fa-solid fa-flask', perm: ['acad_faculty', 'research_manage', 'acad_structure'], match: (p) => p.includes('/academics/research') },
          { to: '/unilms/org/academics/events', label: 'Events & Activities', icon: 'fa-solid fa-calendar-check', perm: ['acad_structure', 'acad_faculty', 'stu_view', 'sys_users'], match: (p) => p.includes('/academics/events') },
          { to: '/unilms/org/academics/alumni', label: 'Alumni Directory', icon: 'fa-solid fa-user-clock', perm: ['stu_view', 'place_drives', 'mis_compliance_naac', 'acad_structure'], match: (p) => p.includes('/academics/alumni') },
        ],
      },
    ];
  }, []);

  const visibleAcademicsMenu = useMemo(
    () => ACADEMICS_MENU
      .map((g) => ({ ...g, items: g.items.filter((it) => (it.adminOnly ? isOrgAdmin : (!it.perm || can(it.perm)))) }))
      .filter((g) => g.items.length > 0),
    [ACADEMICS_MENU, can, isOrgAdmin],
  );

  // Which groups are open. Remembered per browser; the group of the current page is always open.
  const [acadMenuOpen, setAcadMenuOpen] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('unilms_acad_menu_open') || 'null');
      return saved && typeof saved === 'object' ? saved : {};
    } catch {
      return {};
    }
  });
  const [acadSetupComplete, setAcadSetupComplete] = useState(false);
  const toggleAcadGroup = useCallback((key, currentlyOpen) => {
    setAcadMenuOpen((prev) => {
      const next = { ...prev, [key]: !currentlyOpen };
      try { localStorage.setItem('unilms_acad_menu_open', JSON.stringify(next)); } catch { /* storage unavailable */ }
      return next;
    });
  }, []);
  useEffect(() => {
    if (activeModule !== 'academics' || !can('acad_structure')) return undefined;
    let cancelled = false;
    api.get('/academics/setup-status')
      .then((res) => { if (!cancelled) setAcadSetupComplete(Number(res?.percent) === 100); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeModule, can]);
  const isAcadGroupOpen = (g) => {
    if (isCollapsed) return true; // icon-only sidebar: show every item, headings are hidden
    if (g.items.some((it) => it.match(path))) return true;
    if (acadMenuOpen[g.key] !== undefined) return acadMenuOpen[g.key];
    if (g.key === 'setup') return !acadSetupComplete; // collapse setup once the checklist is complete
    if (g.key === 'yearend') return false;
    return true;
  };

  const canManageUsers = can('sys_users');
  const canManageAccessGroups = can('sys_access_groups');
  const canViewAuditLogs = can('sys_audit_logs');
  const canEditCollegeProfile = can('sys_college_details');

  // A top-menu module is shown when the user holds any permission of that module.
  const MENU_PERMISSION_PREFIXES = {
    admissions: ['adm_'],
    academics: ['acad_', 'stu_', 'lms_'],
    examinations: ['exam_'],
    fees: ['fee_'],
    hr: ['hr_'],
    accounts: ['acc_'],
    placements: ['place_'],
    transport: ['tr_'],
    mis: ['mis_'],
    library: ['lib_'],
    stores: ['stores_', 'assets_'],
    staff: ['staff_'],
    correspondence: ['corr_'],
    front_office: ['fo_'],
    hostel: ['hostel_'],
    administration: ['admin_'],
    systems: ['sys_'],
  };

  const accessibleModules = useMemo(() => {
    if (isOrgAdmin) return ALL_MODULES;
    return ALL_MODULES.filter((mod) => {
      const prefixes = MENU_PERMISSION_PREFIXES[mod.id] || [];
      return userPermissions.some((perm) => prefixes.some((px) => perm.startsWith(px)));
    }).map((mod) => {
      // Open Systems on the first screen this user may use.
      if (mod.id !== 'systems' || canManageUsers) return mod;
      const first = canManageAccessGroups ? '/unilms/org/systems/access_groups'
        : canViewAuditLogs ? '/unilms/org/systems/audit_logs'
        : '/unilms/org/systems/settings';
      return { ...mod, path: first };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOrgAdmin, userPermissions, ALL_MODULES, canManageUsers, canManageAccessGroups, canViewAuditLogs]);

  // N11-01: login lands every staff user on the Admissions dashboard. Someone without Admissions
  // access (e.g. a Stores-only user) is sent to the first module they can use instead of seeing 403s.
  useEffect(() => {
    if (isOrgAdmin || !currentUser) return;
    const onDefaultLanding = path === '/unilms/org/admissions/dashboard' || path === '/unilms/org/admissions';
    if (!onDefaultLanding) return;
    if (accessibleModules.some((m) => m.id === 'admissions')) return;
    if (accessibleModules.length > 0) navigate(accessibleModules[0].path, { replace: true });
  }, [isOrgAdmin, currentUser, path, accessibleModules, navigate]);

  // Split into primary tabs (up to 8) and overflow "More" dropdown
  const { primaryModules, moreModules } = useMemo(() => {
    if (accessibleModules.length <= 8) {
      return { primaryModules: accessibleModules, moreModules: [] };
    }
    return {
      primaryModules: accessibleModules.slice(0, 8),
      moreModules: accessibleModules.slice(8)
    };
  }, [accessibleModules]);

  // Display top module navigation only on administrative portals (/unilms/org/*) when authorized
  const showTopMenu = !path.startsWith('/unilms/faculty') && !path.includes('/faculty/') && accessibleModules.length > 0;

  // B7 workspace switch: a faculty member who also holds admin permissions (exam cell, attendance desk, …)
  // switches explicitly between the Faculty desk (own teaching scope) and the Admin workspace
  // (the modules they were granted). The server enforces both scopes; this only changes the screens.
  const hasAdminWorkspace = userRole === 'faculty' && !isOrgAdmin && accessibleModules.length > 0;
  const inAdminWorkspace =
    hasAdminWorkspace && path.startsWith('/unilms/org/') && !path.startsWith('/unilms/org/faculty');
  const showFacultySidebar = isFaculty && !inAdminWorkspace;

  const switchToAdminWorkspace = () => {
    if (!hasAdminWorkspace) return;
    navigate(accessibleModules[0].path);
  };

  // Institutional RBAC URL Barrier: Safely block and redirect unauthorized desk navigation
  useEffect(() => {
    if (!path.startsWith('/unilms/org/')) return;
    if (path.includes('/login') || path.includes('/profile') || path.includes('/gateway')) return;
    if (isFaculty && (path.startsWith('/unilms/org/quizzes') || path.startsWith('/unilms/org/internships/faculty_mentorship') || path.startsWith('/unilms/org/internships/review_student') || path.startsWith('/unilms/org/internships/v2/mentor') || path.startsWith('/unilms/faculty/internships/v2') || (currPersona === 'hod' && (path.startsWith('/unilms/org/academics/mentor_allocation') || path.startsWith('/unilms/org/timetable/builder') || path.startsWith('/unilms/org/academics/teaching_methods_report') || path.startsWith('/unilms/org/academics/projects'))))) return;
    if (isOrgAdmin) return;

    // Check if current target module is within accessibleModules
    const isAuthorized = accessibleModules.some(m => m.id === activeModule);
    if (!isAuthorized) {
      if (isFaculty) {
        console.warn(`[RBAC] Access to administrative module "${activeModule}" denied for faculty without access group. Redirecting to Faculty Workbench.`);
        navigate('/unilms/faculty/dashboard', { replace: true });
      } else if (accessibleModules.length > 0) {
        console.warn(`[RBAC] Access denied for module "${activeModule}". Redirecting to authorized desk: ${accessibleModules[0].path}`);
        navigate(accessibleModules[0].path, { replace: true });
      }
    }
  }, [path, activeModule, isOrgAdmin, accessibleModules, isFaculty, navigate]);

  const handleLogout = () => {
    setShowLogoutModal(false);
    try {
      if (typeof logout === 'function') {
        logout();
      }
    } catch (e) {
      console.warn('Logout hook error:', e);
    }
    try {
      logout();
    } catch (e) {
      console.warn('Logout hook error:', e);
    }
    // Completely clear all session, credential tokens, and user profile cache
    localStorage.removeItem('unilms_access_token');
    localStorage.removeItem('unilms_refresh_token');
    localStorage.removeItem('unilms_user');
    localStorage.removeItem('org_user_role');
    localStorage.removeItem('user_role');
    localStorage.removeItem('unilms_privileges');
    localStorage.removeItem('org_user_name');
    localStorage.removeItem('org_user_email');
    localStorage.removeItem('adminEmail');
    localStorage.removeItem('facultyEmail');
    localStorage.removeItem('faculty_persona');
    sessionStorage.clear();

    const targetLogin = isFaculty ? '/unilms/faculty/login' : '/unilms/org/login';
    // Clear history forward/backward state
    window.history.replaceState(null, '', targetLogin);
    navigate(targetLogin, { replace: true });
  };

  return (
    <div className={`org-theme ${darkMode ? 'dark-mode' : ''}`}>
      <div className={`app-container ${isCollapsed ? 'sidebar-collapsed' : ''}`}>

        {/* ================= MOBILE SIDEBAR BACKDROP ================= */}
        <div
          className={`sidebar-backdrop ${isMobileSidebarOpen ? 'active' : ''}`}
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-hidden="true"
        ></div>

        {/* ================= SIDEBAR NAVIGATION ================= */}
        <aside data-role={isFaculty && !inAdminWorkspace ? 'teacher' : 'admin'} className={`sidebar ${isMobileSidebarOpen ? 'mobile-open' : ''}`}>
          <div className="sidebar-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Link
              to={
                isFaculty
                  ? "/unilms/faculty/dashboard"
                  : (accessibleModules[0]?.path || "/unilms/org/admissions/dashboard")
              }
              style={{ textDecoration: 'none', color: 'inherit', display: 'flex', alignItems: 'center', gap: '10px' }}
            >
              <div
                className="logo-icon-box"
                style={
                  currentTenant?.logoUrl
                    ? {
                        background: 'rgba(255, 255, 255, 0.18)',
                        padding: '3px',
                        overflow: 'hidden',
                      }
                    : undefined
                }
              >
                {currentTenant?.logoUrl ? (
                  <img
                    src={currentTenant.logoUrl}
                    alt={currentTenant?.name || 'College Logo'}
                    style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', borderRadius: '6px' }}
                  />
                ) : (
                  <i className="fa-solid fa-graduation-cap"></i>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <span style={{ fontSize: '14px', fontWeight: '700', color: '#FFFFFF', lineHeight: '1.2', letterSpacing: '-0.3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' }} title={currentTenant?.name || 'Campus ERP'}>
                  {currentTenant?.name || 'Campus ERP'}
                </span>
                <span style={{ fontSize: '12px', fontWeight: '500', color: 'rgba(255,255,255,0.75)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                  {currentTenant?.code ? `${currentTenant.code} Portal` : 'Official Portal'}
                </span>
              </div>
            </Link>
            <button
              type="button"
              className="mobile-sidebar-close-btn"
              onClick={() => setIsMobileSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>

          <nav className="sidebar-nav">
            {showFacultySidebar ? (
              <>
                {currPersona === 'class_teacher' ? (
                  <>
                    <div className="sidebar-section-title" style={{ color: '#6EE7B7' }}><i className="fa-solid fa-users-rectangle me-1"></i> Class Teacher Desk</div>
                    <Link to="/unilms/faculty/dashboard" className={`nav-item ${path.includes('/faculty/dashboard') || path.includes('/org/faculty_dashboard') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-pie"></i> <span>Batch Overview</span>
                    </Link>
                    <Link to="/unilms/faculty/class_teacher_monitor" className={`nav-item ${path.includes('class_teacher_monitor') ? 'active' : ''}`}>
                      <i className="fa-solid fa-clipboard-check"></i> <span>Proctor &amp; Defaulter Desk</span>
                    </Link>
                    <Link to="/unilms/faculty/subjects" className={`nav-item ${path.includes('/faculty/subjects') ? 'active' : ''}`}>
                      <i className="fa-solid fa-users"></i> <span>Batch Curriculum</span>
                    </Link>
                    <Link to="/unilms/faculty/leaves" className={`nav-item ${path.includes('/faculty/leaves') ? 'active' : ''}`}>
                      <i className="fa-solid fa-calendar-check"></i> <span>Student Leaves Approval</span>
                      {renderBadge('/unilms/faculty/leaves')}
                    </Link>
                    <Link to="/unilms/faculty/payslips" className={`nav-item ${path.includes('/faculty/payslips') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-invoice-dollar"></i> <span>My Payslips</span>
                    </Link>
                  </>
                ) : currPersona === 'hod' ? (
                  <>
                    <div className="sidebar-section-title" style={{ color: '#A5B4FC' }}><i className="fa-solid fa-landmark me-1"></i> HOD Department Desk</div>
                    <Link to="/unilms/faculty/dashboard" className={`nav-item ${path.includes('/faculty/dashboard') || path.includes('/org/faculty_dashboard') ? 'active' : ''}`}>
                      <i className="fa-solid fa-landmark"></i> <span>Department Overview</span>
                    </Link>
                    <Link to="/unilms/faculty/allocations" className={`nav-item ${path.includes('allocations') ? 'active' : ''}`}>
                      <i className="fa-solid fa-user-tie"></i> <span>Subject Allocations</span>
                    </Link>
                    <Link to="/unilms/faculty/marks?scope=hod" className={`nav-item ${path.includes('/faculty/marks') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-circle-check"></i> <span>Marks Review &amp; Lock</span>
                    </Link>
                    <Link to="/unilms/faculty/electives-approval" className={`nav-item ${path.includes('electives-approval') ? 'active' : ''}`}>
                      <i className="fa-solid fa-list-check"></i> <span>Elective Approvals</span>
                    </Link>
                    <Link to="/unilms/org/academics/teaching_methods_report" className={`nav-item ${path.includes('teaching_methods_report') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-column"></i> <span>Teaching Methods Report</span>
                    </Link>
                    <Link to="/unilms/org/academics/projects" className={`nav-item ${path.includes('/academics/projects') ? 'active' : ''}`}>
                      <i className="fa-solid fa-diagram-project"></i> <span>Student Projects</span>
                    </Link>
                    <Link to="/unilms/org/academics/mentor_allocation" className={`nav-item ${path.includes('mentor_allocation') ? 'active' : ''}`}>
                      <i className="fa-solid fa-people-arrows"></i> <span>Mentor Allocation</span>
                    </Link>
                    <Link to="/unilms/faculty/subjects" className={`nav-item ${path.includes('subjects') ? 'active' : ''}`}>
                      <i className="fa-solid fa-network-wired"></i> <span>Syllabus &amp; Workload</span>
                    </Link>
                    <Link to="/unilms/faculty/timetable" className={`nav-item ${path.includes('timetable') ? 'active' : ''}`}>
                      <i className="fa-solid fa-calendar-days"></i> <span>Department Timetable</span>
                    </Link>
                    <Link to="/unilms/faculty/leaves" className={`nav-item ${path.includes('/faculty/leaves') ? 'active' : ''}`}>
                      <i className="fa-solid fa-calendar-check"></i> <span>Faculty Leaves Approval</span>
                      {renderBadge('/unilms/faculty/leaves')}
                    </Link>
                    {staffAttendanceEnabled && (
                      <Link to="/unilms/faculty/my-attendance" className={`nav-item ${path.includes('/faculty/my-attendance') ? 'active' : ''}`}>
                        <i className="fa-solid fa-fingerprint"></i> <span>My Attendance</span>
                      </Link>
                    )}
                    <Link to="/unilms/faculty/payslips" className={`nav-item ${path.includes('/faculty/payslips') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-invoice-dollar"></i> <span>My Payslips</span>
                    </Link>

                    <div className="sidebar-section-title" style={{ color: '#A5B4FC' }}><i className="fa-solid fa-award me-1"></i> Department OBE &amp; NBA</div>
                    <Link to="/unilms/faculty/po_setup" className={`nav-item ${path.includes('/faculty/po_setup') || path.includes('/faculty/po-setup') || path.includes('/org/obe/admin_po_setup') || path.includes('/org/obe/po-setup') ? 'active' : ''}`}>
                      <i className="fa-solid fa-award"></i> <span>POs &amp; PSOs Setup</span>
                    </Link>
                    <Link to="/unilms/faculty/co_po_matrix" className={`nav-item ${path.includes('/faculty/co_po_matrix') || path.includes('/org/obe/faculty_mapping_matrix') || path.includes('/org/obe/matrix') ? 'active' : ''}`}>
                      <i className="fa-solid fa-table-cells"></i> <span>Department CO-PO Matrix</span>
                    </Link>
                    <Link to="/unilms/faculty/attainment" className={`nav-item ${path.includes('/faculty/attainment') || path.includes('/org/obe/attainment') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-line"></i> <span>Attainment Report</span>
                    </Link>
                    <Link to="/unilms/faculty/po_attainment" className={`nav-item ${path.includes('/faculty/po_attainment') ? 'active' : ''}`}>
                      <i className="fa-solid fa-bullseye"></i> <span>PO Attainment</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <div className="sidebar-section-title"><i className="fa-solid fa-chalkboard-user me-1"></i> Teaching</div>
                    <Link to="/unilms/faculty/dashboard" className={`nav-item ${path === '/unilms/faculty/dashboard' || path.includes('/faculty/dashboard') || path.includes('/org/faculty_dashboard') ? 'active' : ''}`}>
                      <i className="fa-solid fa-table-cells-large"></i> <span>Dashboard</span>
                    </Link>
                    <Link to="/unilms/faculty/subjects" className={`nav-item ${path.includes('/faculty/subjects') ? 'active' : ''}`}>
                      <i className="fa-solid fa-book-open"></i> <span>My Subjects</span>
                    </Link>
                    <Link to="/unilms/faculty/timetable" className={`nav-item ${path.includes('/faculty/timetable') ? 'active' : ''}`}>
                      <i className="fa-solid fa-calendar-days"></i> <span>My Timetable</span>
                    </Link>
                    <Link to="/unilms/faculty/attendance" className={`nav-item ${path.includes('/attendance') ? 'active' : ''}`}>
                      <i className="fa-solid fa-clipboard-user"></i> <span>Session Attendance</span>
                    </Link>
                    <Link to="/unilms/faculty/lesson_plans" className={`nav-item ${path.includes('/faculty/lesson_plans') ? 'active' : ''}`}>
                      <i className="fa-solid fa-list-ol"></i> <span>Lesson Plans</span>
                    </Link>
                    <Link to="/unilms/faculty/materials" className={`nav-item ${path.includes('/faculty/materials') || path.includes('/org/materials') ? 'active' : ''}`}>
                      <i className="fa-solid fa-book-open-reader"></i> <span>Study Materials</span>
                    </Link>
                    <div className="sidebar-section-title"><i className="fa-solid fa-file-pen me-1"></i> Assessment</div>
                    <Link to="/unilms/faculty/assignments" className={`nav-item ${path.includes('/faculty/assignments') || path.includes('/org/assignments') || path.includes('/org/assessments') ? 'active' : ''}`}>
                      <i className="fa-solid fa-list-check"></i> <span>Assignments &amp; Tasks</span>
                    </Link>
                    <Link to="/unilms/org/quizzes" className={`nav-item ${path.includes('/org/quizzes') ? 'active' : ''}`}>
                      <i className="fa-solid fa-stopwatch"></i> <span>CBT Quizzes</span>
                    </Link>
                    <Link to="/unilms/faculty/marks" className={`nav-item ${path.includes('/faculty/marks') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-pen"></i> <span>Enter Marks</span>
                    </Link>
                    <Link to="/unilms/faculty/co_po_matrix" className={`nav-item ${path.includes('/faculty/co_po_matrix') || path.includes('/org/obe/faculty_mapping_matrix') || path.includes('/org/obe/matrix') ? 'active' : ''}`}>
                      <i className="fa-solid fa-table-cells"></i> <span>My CO-PO Matrix</span>
                    </Link>
                    <Link to="/unilms/faculty/attainment" className={`nav-item ${path.includes('/faculty/attainment') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-line"></i> <span>My Attainment</span>
                    </Link>
                    <Link to="/unilms/faculty/malpractice" className={`nav-item ${path.includes('/faculty/malpractice') ? 'active' : ''}`}>
                      <i className="fa-solid fa-triangle-exclamation"></i> <span>Report Malpractice</span>
                    </Link>
                    <div className="sidebar-section-title"><i className="fa-solid fa-user-graduate me-1"></i> Students</div>
                    <Link to="/unilms/faculty/my_mentees" className={`nav-item ${path.includes('/faculty/my_mentees') ? 'active' : ''}`}>
                      <i className="fa-solid fa-user-group"></i> <span>My Mentees</span>
                    </Link>
                    <Link to="/unilms/faculty/groups" className={`nav-item ${path.includes('/faculty/groups') ? 'active' : ''}`}>
                      <i className="fa-solid fa-people-group"></i> <span>Student Groups</span>
                    </Link>
                    <Link to="/unilms/faculty/projects" className={`nav-item ${path.includes('/faculty/projects') ? 'active' : ''}`}>
                      <i className="fa-solid fa-diagram-project"></i> <span>My Projects</span>
                    </Link>
                    <Link to="/unilms/faculty/surveys" className={`nav-item ${path.includes('/faculty/surveys') ? 'active' : ''}`}>
                      <i className="fa-solid fa-square-poll-vertical"></i> <span>Feedback Surveys</span>
                    </Link>
                    <div className="sidebar-section-title"><i className="fa-solid fa-user-check me-1"></i> My account</div>
                    <Link to="/unilms/faculty/my_research" className={`nav-item ${path.includes('/faculty/my_research') ? 'active' : ''}`}>
                      <i className="fa-solid fa-flask"></i> <span>My Research</span>
                    </Link>
                    <Link to="/unilms/faculty/privacy" className={`nav-item ${path.includes('/faculty/privacy') ? 'active' : ''}`}>
                      <i className="fa-solid fa-shield-halved"></i> <span>My Data &amp; Privacy</span>
                    </Link>
                    {staffAttendanceEnabled && (
                      <Link to="/unilms/faculty/my-attendance" className={`nav-item ${path.includes('/faculty/my-attendance') ? 'active' : ''}`}>
                        <i className="fa-solid fa-fingerprint"></i> <span>My Attendance</span>
                      </Link>
                    )}
                    <Link to="/unilms/faculty/payslips" className={`nav-item ${path.includes('/faculty/payslips') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-invoice-dollar"></i> <span>My Payslips</span>
                    </Link>
                    <Link to="/unilms/faculty/internships/v2" className={`nav-item ${path.includes('/internships/v2') ? 'active' : ''}`}>
                      <i className="fa-solid fa-route"></i> <span>Internships (Mentor)</span>
                    </Link>
                    <Link to="/unilms/faculty/leaves" className={`nav-item ${path.includes('/faculty/leaves') ? 'active' : ''}`}>
                      <i className="fa-solid fa-calendar-check"></i> <span>My Leaves</span>
                    </Link>
                  </>
                )}
              </>
            ) : (
              <>
                {activeModule === 'admissions' && (
                  <>
                    <div className="sidebar-section-title">CMS — ADMISSIONS</div>

                    <Link to="/unilms/org/admissions/dashboard" className={`nav-item ${path.includes('/admissions/dashboard') || path === '/unilms/org/admissions' ? 'active' : ''}`}>
                      <i className="fa-solid fa-table-cells-large"></i> <span>Dashboard</span>
                    </Link>

                    <Link to="/unilms/org/admissions/leads" className={`nav-item ${path.includes('/admissions/leads') ? 'active' : ''}`}>
                      <i className="fa-solid fa-users"></i> <span>Leads (CRM)</span>
                    </Link>

                    <Link to="/unilms/org/admissions/applications" className={`nav-item ${path.includes('/admissions/applications') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-lines"></i> <span>Applications</span>
                    </Link>

                    <Link to="/unilms/org/admissions/documents" className={`nav-item ${path.includes('/admissions/documents') ? 'active' : ''}`}>
                      <i className="fa-solid fa-shield-halved"></i> <span>Verification</span>
                    </Link>

                    <Link to="/unilms/org/admissions/offers" className={`nav-item ${path.includes('/admissions/offers') || path.includes('/admissions/offer_letter_pdf') ? 'active' : ''}`}>
                      <i className="fa-solid fa-envelope-open-text"></i> <span>Offers</span>
                    </Link>

                    <Link to="/unilms/org/admissions/payments" className={`nav-item ${path.includes('/admissions/payments') ? 'active' : ''}`}>
                      <i className="fa-solid fa-indian-rupee-sign"></i> <span>Payments</span>
                    </Link>

                    <Link to="/unilms/org/admissions/enrollment" className={`nav-item ${path.includes('/admissions/enrollment') ? 'active' : ''}`}>
                      <i className="fa-solid fa-user-plus"></i> <span>Enrollment</span>
                    </Link>

                    <div className="sidebar-section-title">ADMISSIONS EXTRAS</div>

                    <Link to="/unilms/org/admissions/college_strength" className={`nav-item ${path.includes('/admissions/college_strength') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-column"></i> <span>College Strength</span>
                    </Link>

                    <Link to="/unilms/org/admissions/categories" className={`nav-item ${path.includes('/admissions/categories') ? 'active' : ''}`}>
                      <i className="fa-solid fa-tags"></i> <span>Categories/Castes</span>
                    </Link>

                    <Link to="/unilms/org/admissions/scholarships" className={`nav-item ${path.includes('/admissions/scholarships') ? 'active' : ''}`}>
                      <i className="fa-solid fa-award"></i> <span>Scholarships</span>
                    </Link>

                    <Link to="/unilms/org/admissions/detained" className={`nav-item ${path.includes('/admissions/detained') ? 'active' : ''}`}>
                      <i className="fa-solid fa-user-lock"></i> <span>Detained Students</span>
                    </Link>
                  </>
                )}

                {activeModule === 'academics' && (
                  <>
                    <style>{`
                      .acad-nav-group { margin: 2px 0 4px; }
                      .acad-nav-group-head { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; background: none; border: 0; padding: 9px 14px 5px; margin-top: 4px; font-size: 12px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: inherit; opacity: .62; cursor: pointer; text-align: left; border-radius: 6px; }
                      .acad-nav-group-head:hover { opacity: .95; }
                      .acad-nav-group-head.has-active { opacity: .95; }
                      .acad-nav-chevron { font-size: 12px; opacity: .8; }
                      .sidebar-collapsed .acad-nav-group-head { display: none; }
                    `}</style>
                    <div className="sidebar-section-title">CMS — Academics</div>
                    <Link to="/unilms/org/academics/dashboard" className={`nav-item ${path.includes('/academics/dashboard') || path === '/unilms/org/academics' ? 'active' : ''}`}>
                      <i className="fa-solid fa-graduation-cap"></i> <span>Overview</span>
                    </Link>
                    {visibleAcademicsMenu.map((g) => {
                      const open = isAcadGroupOpen(g);
                      const hasActive = g.items.some((it) => it.match(path));
                      return (
                        <div key={g.key} className="acad-nav-group">
                          <button
                            type="button"
                            className={`acad-nav-group-head ${hasActive ? 'has-active' : ''}`}
                            onClick={() => toggleAcadGroup(g.key, open)}
                            aria-expanded={open}
                            title={g.hint || ''}
                          >
                            <span><i className={`${g.icon} me-2`}></i>{g.title}</span>
                            <i className={`fa-solid fa-chevron-${open ? 'down' : 'right'} acad-nav-chevron`}></i>
                          </button>
                          {open && g.items.map((it) => (
                            <Link key={it.to} to={it.to} className={`nav-item acad-nav-item ${it.match(path) ? 'active' : ''}`}>
                              <i className={it.icon}></i> <span>{it.label}</span>
                            </Link>
                          ))}
                        </div>
                      );
                    })}

                    <div className="sidebar-section-title">OBE & NAAC Metric</div>
                    <Link to="/unilms/org/obe/admin_po_setup" className={`nav-item ${path.includes('/obe/admin_po_setup') || path.includes('/obe/po-setup') ? 'active' : ''}`}>
                      <i className="fa-solid fa-award"></i> <span>POs & PSOs Setup</span>
                    </Link>
                    <Link to="/unilms/org/obe/bulk_upload" className={`nav-item ${path.includes('/obe/bulk_upload') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-arrow-up"></i> <span>Upload COs &amp; Mapping</span>
                    </Link>
                    <Link to="/unilms/org/obe/targets_setup" className={`nav-item ${path.includes('/obe/targets_setup') ? 'active' : ''}`}>
                      <i className="fa-solid fa-sliders"></i> <span>OBE Targets &amp; Thresholds</span>
                    </Link>
                    <Link to="/unilms/org/obe/faculty_mapping_matrix" className={`nav-item ${path.includes('/obe/faculty_mapping_matrix') || path.includes('/obe/matrix') ? 'active' : ''}`}>
                      <i className="fa-solid fa-table-cells"></i> <span>CO-PO Matrix</span>
                    </Link>
                    <Link to="/unilms/org/obe/attainment_report" className={`nav-item ${path.includes('/obe/attainment') && !path.includes('/obe/po_report') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-line"></i> <span>Attainment Report</span>
                    </Link>
                    <Link to="/unilms/org/obe/po_report" className={`nav-item ${path.includes('/obe/po_report') ? 'active' : ''}`}>
                      <i className="fa-solid fa-bullseye"></i> <span>PO Attainment</span>
                    </Link>
                    <Link to="/unilms/org/obe/gap_analysis" className={`nav-item ${path.includes('/obe/gap_analysis') || path.includes('/obe/gap-analysis') ? 'active' : ''}`}>
                      <i className="fa-solid fa-triangle-exclamation"></i> <span>Gap Analysis</span>
                    </Link>
                    <Link to="/unilms/org/obe/s5_reports" className={`nav-item ${path.includes('/obe/s5_reports') ? 'active' : ''}`}>
                      <i className="fa-solid fa-table-cells"></i> <span>Surveys, Action &amp; Matrix</span>
                    </Link>
                  </>
                )}

                {activeModule === 'examinations' && (
                  <>
                    <div className="sidebar-section-title">CMS — EXAMINATIONS</div>
                    <Link to="/unilms/org/examinations" className={`nav-item ${path === '/unilms/org/examinations' ? 'active' : ''}`}>
                      <i className="fa-solid fa-graduation-cap"></i> <span>Exam Setup</span>
                    </Link>
                    <Link to="/unilms/org/examinations/schedules" className={`nav-item ${path.includes('/schedules') ? 'active' : ''}`}>
                      <i className="fa-regular fa-calendar-days"></i> <span>Schedules & Timetable</span>
                    </Link>
                    <Link to="/unilms/org/examinations/applications" className={`nav-item ${path.includes('/applications') ? 'active' : ''}`}>
                      <i className="fa-solid fa-address-card"></i> <span>Student Applications</span>
                    </Link>
                    <Link to="/unilms/org/examinations/hall_tickets" className={`nav-item ${path.includes('/hall_tickets') ? 'active' : ''}`}>
                      <i className="fa-solid fa-ticket"></i> <span>Hall Tickets</span>
                    </Link>
                    <Link to="/unilms/org/examinations/invigilation" className={`nav-item ${path.includes('/invigilation') ? 'active' : ''}`}>
                      <i className="fa-solid fa-user-shield"></i> <span>Invigilation Duties</span>
                    </Link>
                    <Link to="/unilms/org/examinations/seating" className={`nav-item ${path.includes('/examinations/seating') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chair"></i> <span>Seating Plan</span>
                    </Link>
                    <Link to="/unilms/org/examinations/marks_entry" className={`nav-item ${path.includes('/marks_entry') ? 'active' : ''}`}>
                      <i className="fa-solid fa-pen"></i> <span>Marks Entry</span>
                    </Link>
                    <Link to="/unilms/org/examinations/set_papers" className={`nav-item ${path.includes('/examinations/set_papers') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-signature"></i> <span>Question Paper Setting</span>
                    </Link>
                    <Link to="/unilms/org/examinations/external_registrations" className={`nav-item ${path.includes('/external_registrations') ? 'active' : ''}`}>
                      <i className="fa-solid fa-user-plus"></i> <span>External Candidates</span>
                    </Link>
                    <Link to="/unilms/org/examinations/finance" className={`nav-item ${path.includes('/examinations/finance') ? 'active' : ''}`}>
                      <i className="fa-solid fa-indian-rupee-sign"></i> <span>Exam Finance</span>
                    </Link>
                    <Link to="/unilms/org/examinations/backlogs" className={`nav-item ${path.includes('/backlogs') ? 'active' : ''}`}>
                      <i className="fa-solid fa-clock-rotate-left"></i> <span>Backlogs</span>
                    </Link>
                    <Link to="/unilms/org/examinations/revaluations" className={`nav-item ${path.includes('/examinations/revaluations') ? 'active' : ''}`}>
                      <i className="fa-solid fa-magnifying-glass-chart"></i> <span>Revaluation</span>
                    </Link>
                    <Link to="/unilms/org/examinations/s5_ops" className={`nav-item ${path.includes('/examinations/s5_ops') ? 'active' : ''}`}>
                      <i className="fa-solid fa-scroll"></i> <span>Transcripts, Grace &amp; Malpractice</span>
                    </Link>
                    {(isOrgAdmin || can('exam_ratify') || can('mis_academic_reports')) && (
                      <Link to="/unilms/org/examinations/reports" className={`nav-item ${path.includes('/reports') ? 'active' : ''}`}>
                        <i className="fa-solid fa-chart-line"></i> <span>Reports &amp; Gazette</span>
                      </Link>
                    )}
                  </>
                )}

                {activeModule === 'fees' && (
                  <>
                    <div className="sidebar-section-title">CMS — Fee Management</div>
                    <Link to="/unilms/org/fees/matrix" className={`nav-item ${path.includes('/matrix') || path.includes('/structures') || path.includes('/program_batches') || path.includes('/semester_plan') || path.includes('/types') ? 'active' : ''}`}>
                      <i className="fa-solid fa-layer-group"></i> <span>Fee Matrix &amp; Packages</span>
                    </Link>
                    <Link to="/unilms/org/fees/invoicing" className={`nav-item ${path.includes('/invoicing') || path.includes('/manual_assign') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-invoice-dollar"></i> <span>Billing &amp; Invoicing</span>
                    </Link>
                    <Link to="/unilms/org/fees/collections" className={`nav-item ${path.includes('/collections') || path.includes('/dues_list') || path.includes('/receipt_pdf') ? 'active' : ''}`}>
                      <i className="fa-solid fa-cash-register"></i> <span>Collections Counter</span>
                    </Link>
                    <Link to="/unilms/org/fees/online_payments" className={`nav-item ${path.includes('/fees/online_payments') ? 'active' : ''}`}>
                      <i className="fa-solid fa-globe"></i> <span>Online Payments</span>
                    </Link>
                    <Link to="/unilms/org/fees/settings" className={`nav-item ${path.includes('/fees/settings') ? 'active' : ''}`}>
                      <i className="fa-solid fa-sliders"></i> <span>Fee Settings & Ops</span>
                    </Link>
                  </>
                )}

                {activeModule === 'hr' && (
                  <>
                    <div className="sidebar-section-title">CMS — HR & PAYROLL</div>
                    <Link to="/unilms/org/hr/employees" className={`nav-item ${path.includes('/employees') ? 'active' : ''}`}>
                      <i className="fa-solid fa-users-viewfinder"></i> <span>Directory</span>
                    </Link>
                    <Link to="/unilms/org/hr/appraisals" className={`nav-item ${path.includes('/appraisals') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-line"></i> <span>Appraisals</span>
                    </Link>
                    <Link to="/unilms/org/hr/leaves" className={`nav-item ${path.includes('/leaves') ? 'active' : ''}`}>
                      <i className="fa-solid fa-person-walking-arrow-right"></i> <span>Leaves</span>
                    </Link>
                    {staffAttendanceEnabled && (
                      <Link to="/unilms/org/hr/attendance" className={`nav-item ${path.includes('/hr/attendance') ? 'active' : ''}`}>
                        <i className="fa-solid fa-fingerprint"></i> <span>Staff Attendance</span>
                      </Link>
                    )}
                    <Link to="/unilms/org/hr/payroll" className={`nav-item ${path === '/unilms/org/hr/payroll' ? 'active' : ''}`}>
                      <i className="fa-solid fa-play"></i> <span>Run Payroll</span>
                    </Link>
                    <Link to="/unilms/org/hr/payroll/payslips" className={`nav-item ${path.includes('/payslips') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-invoice-dollar"></i> <span>Payslips</span>
                    </Link>
                    <Link to="/unilms/org/hr/payroll/statutory" className={`nav-item ${path.includes('/payroll/statutory') ? 'active' : ''}`}>
                      <i className="fa-solid fa-scale-balanced"></i> <span>Statutory Payroll</span>
                    </Link>
                    <Link to="/unilms/org/hr/payroll/structures" className={`nav-item ${path.includes('/structures') ? 'active' : ''}`}>
                      <i className="fa-solid fa-network-wired"></i> <span>Salary Structures</span>
                    </Link>
                    <Link to="/unilms/org/hr/payroll/components" className={`nav-item ${path.includes('/components') ? 'active' : ''}`}>
                      <i className="fa-solid fa-calculator"></i> <span>Pay Components</span>
                    </Link>
                    <Link to="/unilms/org/hr/settings" className={`nav-item ${path.includes('/hr/settings') ? 'active' : ''}`}>
                      <i className="fa-solid fa-gear"></i> <span>HR Settings</span>
                    </Link>
                  </>
                )}

                {activeModule === 'accounts' && (
                  <>
                    <div className="sidebar-section-title">CMS — Accounts & Finance</div>
                    <Link to="/unilms/org/accounts" className={`nav-item ${path === '/unilms/org/accounts' ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-pie"></i> <span>Dashboard</span>
                    </Link>
                    <Link to="/unilms/org/accounts/heads" className={`nav-item ${path.includes('/heads') ? 'active' : ''}`}>
                      <i className="fa-solid fa-tags"></i> <span>Chart of Accounts</span>
                    </Link>
                    <Link to="/unilms/org/accounts/banks" className={`nav-item ${path.includes('/banks') ? 'active' : ''}`}>
                      <i className="fa-solid fa-building-columns"></i> <span>Bank & Cash A/c</span>
                    </Link>
                    <Link to="/unilms/org/accounts/transactions" className={`nav-item ${path.includes('/transactions') ? 'active' : ''}`}>
                      <i className="fa-solid fa-money-bill-transfer"></i> <span>Transactions</span>
                    </Link>
                    <Link to="/unilms/org/accounts/daybook" className={`nav-item ${path.includes('/daybook') ? 'active' : ''}`}>
                      <i className="fa-solid fa-book"></i> <span>Day Book</span>
                    </Link>
                    <Link to="/unilms/org/accounts/pl-statement" className={`nav-item ${path.includes('/pl') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-line"></i> <span>Profit & Loss</span>
                    </Link>
                    <Link to="/unilms/org/accounts/tally" className={`nav-item ${path.includes('/accounts/tally') ? 'active' : ''}`}>
                      <i className="fa-solid fa-file-code"></i> <span>Tally Export</span>
                    </Link>
                    <Link to="/unilms/org/stores" className={`nav-item ${path.includes('/org/stores') ? 'active' : ''}`}>
                      <i className="fa-solid fa-boxes-stacked"></i> <span>Stores &amp; Assets</span>
                    </Link>
                  </>
                )}

                {activeModule === 'placements' && (
                  <>
                    <div className="sidebar-section-title">CMS — Placements & TPO</div>
                    <Link to="/unilms/org/placements" className={`nav-item ${path === '/unilms/org/placements' ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-pie"></i> <span>Dashboard</span>
                    </Link>
                    <Link to="/unilms/org/internships/v2" className={`nav-item ${path.includes('/internships/v2') ? 'active' : ''}`}>
                      <i className="fa-solid fa-briefcase"></i> <span>Internships (TPO)</span>
                    </Link>
                    <Link to="/unilms/org/placements/companies" className={`nav-item ${path.includes('/companies') ? 'active' : ''}`}>
                      <i className="fa-solid fa-building"></i> <span>Partners / Companies</span>
                    </Link>
                    <Link to="/unilms/org/placements/drives" className={`nav-item ${path.includes('/drives') ? 'active' : ''}`}>
                      <i className="fa-solid fa-bullhorn"></i> <span>Recruitment Drives</span>
                    </Link>
                    <Link to="/unilms/org/placements/offers" className={`nav-item ${path.includes('/offers') ? 'active' : ''}`}>
                      <i className="fa-solid fa-briefcase"></i> <span>Job Offers</span>
                    </Link>
                  </>
                )}

                {activeModule === 'transport' && (
                  <>
                    <div className="sidebar-section-title">CMS — Transport Services</div>
                    <Link to="/unilms/org/transport/vehicles" className={`nav-item ${path.includes('/vehicles') ? 'active' : ''}`}>
                      <i className="fa-solid fa-van-shuttle"></i> <span>Vehicles Fleet</span>
                    </Link>
                    <Link to="/unilms/org/transport/routes" className={`nav-item ${path.includes('/routes') ? 'active' : ''}`}>
                      <i className="fa-solid fa-route"></i> <span>Routes Planner</span>
                    </Link>
                    <Link to="/unilms/org/transport/halts" className={`nav-item ${path.includes('/halts') ? 'active' : ''}`}>
                      <i className="fa-solid fa-map-pin"></i> <span>Stops & Pricing</span>
                    </Link>
                    <Link to="/unilms/org/transport/subscriptions" className={`nav-item ${path.includes('/subscriptions') ? 'active' : ''}`}>
                      <i className="fa-solid fa-id-card"></i> <span>Subscriptions</span>
                    </Link>
                    <Link to="/unilms/org/transport/logbook" className={`nav-item ${path.includes('/logbook') ? 'active' : ''}`}>
                      <i className="fa-solid fa-gas-pump"></i> <span>Log Book & Fuel</span>
                    </Link>
                  </>
                )}

                {activeModule === 'stores' && (
                  <>
                    <div className="sidebar-section-title">Stores &amp; Assets</div>
                    <Link to="/unilms/org/stores" className={`nav-item ${path.includes('/org/stores') ? 'active' : ''}`}>
                      <i className="fa-solid fa-boxes-stacked"></i> <span>Stores &amp; Assets</span>
                    </Link>
                  </>
                )}

                {activeModule === 'library' && (
                  <>
                    <div className="sidebar-section-title">CMS — LIBRARY</div>
                    <Link to="/unilms/org/library" className={`nav-item ${path === '/unilms/org/library' ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-pie"></i> <span>Dashboard</span>
                    </Link>
                    <Link to="/unilms/org/library/books" className={`nav-item ${path.includes('/library/books') ? 'active' : ''}`}>
                      <i className="fa-solid fa-book"></i> <span>Books Catalog</span>
                    </Link>
                    <Link to="/unilms/org/library/members" className={`nav-item ${path.includes('/library/members') ? 'active' : ''}`}>
                      <i className="fa-solid fa-users"></i> <span>Members</span>
                    </Link>
                    <Link to="/unilms/org/library/issues" className={`nav-item ${path.includes('/library/issues') ? 'active' : ''}`}>
                      <i className="fa-solid fa-hand-holding-hand"></i> <span>Issue / Return</span>
                    </Link>
                    <Link to="/unilms/org/library/categories" className={`nav-item ${path.includes('/library/categories') ? 'active' : ''}`}>
                      <i className="fa-solid fa-tags"></i> <span>Categories</span>
                    </Link>
                    <Link to="/unilms/org/library/periodicals" className={`nav-item ${path.includes('/library/periodicals') ? 'active' : ''}`}>
                      <i className="fa-solid fa-newspaper"></i> <span>Periodicals & Journals</span>
                    </Link>
                    <Link to="/unilms/org/library/stock" className={`nav-item ${path.includes('/library/stock') ? 'active' : ''}`}>
                      <i className="fa-solid fa-clipboard-check"></i> <span>Stock Verification</span>
                    </Link>
                    <Link to="/unilms/org/library/suppliers" className={`nav-item ${path.includes('/library/suppliers') ? 'active' : ''}`}>
                      <i className="fa-solid fa-truck-ramp-box"></i> <span>Suppliers & Publishers</span>
                    </Link>
                  </>
                )}

                {activeModule === 'staff' && (
                  <>
                    <div className="sidebar-section-title">CMS — STAFF (ACADEMIC)</div>
                    <Link to="/unilms/org/staff/directory" className={`nav-item ${path.includes('/staff/directory') || path === '/unilms/org/staff' ? 'active' : ''}`}>
                      <i className="fa-solid fa-address-book"></i> <span>Directory Lookup</span>
                    </Link>
                    <Link to="/unilms/org/staff/duties" className={`nav-item ${path.includes('/staff/duties') ? 'active' : ''}`}>
                      <i className="fa-solid fa-list-check"></i> <span>Academic Duties</span>
                    </Link>
                    <Link to="/unilms/org/staff/certificates" className={`nav-item ${path.includes('/staff/certificates') ? 'active' : ''}`}>
                      <i className="fa-solid fa-certificate"></i> <span>Certificates</span>
                    </Link>
                    <Link to="/unilms/org/staff/checklists" className={`nav-item ${path.includes('/staff/checklists') ? 'active' : ''}`}>
                      <i className="fa-solid fa-clipboard-list"></i> <span>Checklists</span>
                    </Link>
                  </>
                )}

                {activeModule === 'correspondence' && (
                  <>
                    <div className="sidebar-section-title">CMS — CORRESPONDENCE</div>
                    <Link to="/unilms/org/correspondence" className={`nav-item ${path === '/unilms/org/correspondence' || path === '/unilms/org/correspondence/' ? 'active' : ''}`}>
                      <i className="fa-solid fa-bell"></i> <span>Dashboard</span>
                    </Link>
                    <Link to="/unilms/org/correspondence/templates" className={`nav-item ${path.includes('/correspondence/templates') ? 'active' : ''}`}>
                      <i className="fa-solid fa-layer-group"></i> <span>Message Templates</span>
                    </Link>
                    <Link to="/unilms/org/correspondence/festivals" className={`nav-item ${path.includes('/correspondence/festivals') ? 'active' : ''}`}>
                      <i className="fa-solid fa-calendar-check"></i> <span>Festival Greetings</span>
                    </Link>
                  </>
                )}

                {activeModule === 'front_office' && (
                  <>
                    <div className="sidebar-section-title">CMS — FRONT OFFICE</div>
                    <Link to="/unilms/org/front_office" className={`nav-item ${path === '/unilms/org/front_office' || path === '/unilms/org/front-office' ? 'active' : ''}`}>
                      <i className="fa-solid fa-headset"></i> <span>Hub Overview</span>
                    </Link>
                    <Link to="/unilms/org/front_office/visitors" className={`nav-item ${path.includes('/front_office/visitors') || path.includes('/front-office/visitors') ? 'active' : ''}`}>
                      <i className="fa-solid fa-person-walking"></i> <span>Visitors Book</span>
                    </Link>
                    <Link to="/unilms/org/front_office/call_logs" className={`nav-item ${path.includes('/front_office/call_logs') || path.includes('/front_office/calls') || path.includes('/front-office/calls') ? 'active' : ''}`}>
                      <i className="fa-solid fa-phone"></i> <span>Call Logs</span>
                    </Link>
                    <Link to="/unilms/org/front_office/postal" className={`nav-item ${path.includes('/front_office/postal') || path.includes('/front-office/postal') ? 'active' : ''}`}>
                      <i className="fa-solid fa-envelopes-bulk"></i> <span>Postal Dispatch</span>
                    </Link>
                    <Link to="/unilms/org/front_office/enquiries" className={`nav-item ${path.includes('/front_office/enquiries') || path.includes('/front-office/enquiries') ? 'active' : ''}`}>
                      <i className="fa-solid fa-clipboard-question"></i> <span>Admission Enquiries</span>
                    </Link>
                  </>
                )}

                {activeModule === 'hostel' && (
                  <>
                    <div className="sidebar-section-title">CMS — HOSTEL</div>
                    <Link to="/unilms/org/hostel" className={`nav-item ${path === '/unilms/org/hostel' || path === '/unilms/org/hostel/' ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-pie"></i> <span>Dashboard</span>
                    </Link>
                    <Link to="/unilms/org/hostel/rooms" className={`nav-item ${path.includes('/hostel/rooms') ? 'active' : ''}`}>
                      <i className="fa-solid fa-bed"></i> <span>Rooms Setup</span>
                    </Link>
                    <Link to="/unilms/org/hostel/registrations" className={`nav-item ${path.includes('/hostel/registrations') ? 'active' : ''}`}>
                      <i className="fa-solid fa-address-card"></i> <span>Registrations</span>
                    </Link>
                    <Link to="/unilms/org/hostel/outings" className={`nav-item ${path.includes('/hostel/outings') ? 'active' : ''}`}>
                      <i className="fa-solid fa-person-walking-arrow-right"></i> <span>Outings / Passes</span>
                    </Link>
                  </>
                )}

                {activeModule === 'administration' && (
                  <>
                    <div className="sidebar-section-title">CMS — ADMINISTRATION</div>
                    <Link to="/unilms/org/administration" className={`nav-item ${path === '/unilms/org/administration' || path === '/unilms/org/administration/' ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-pie"></i> <span>Dashboard</span>
                    </Link>
                    <Link to="/unilms/org/administration/college_details" className={`nav-item ${path.includes('/administration/college_details') || path.includes('/administration/college-details') ? 'active' : ''}`}>
                      <i className="fa-solid fa-building"></i> <span>College Details</span>
                    </Link>
                    <Link to="/unilms/org/administration/settings" className={`nav-item ${path.includes('/administration/settings') ? 'active' : ''}`}>
                      <i className="fa-solid fa-sliders"></i> <span>Campus Settings &amp; Academic Rules</span>
                    </Link>
                    <Link to="/unilms/org/administration/online_payments" className={`nav-item ${path.includes('/administration/online_payments') ? 'active' : ''}`}>
                      <i className="fa-solid fa-credit-card"></i> <span>Online Payments Setup</span>
                    </Link>
                    <Link to="/unilms/org/administration/sms" className={`nav-item ${path.includes('/administration/sms') && !path.includes('/sms_log') ? 'active' : ''}`}>
                      <i className="fa-solid fa-comment-sms"></i> <span>SMS Setup</span>
                    </Link>
                    <Link to="/unilms/org/administration/sms_log" className={`nav-item ${path.includes('/administration/sms_log') ? 'active' : ''}`}>
                      <i className="fa-solid fa-list-check"></i> <span>SMS Log</span>
                    </Link>
                    <Link to="/unilms/org/administration/lecture_halls" className={`nav-item ${path.includes('/administration/lecture_halls') || path.includes('/administration/lecture-halls') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chalkboard"></i> <span>Lecture Halls</span>
                    </Link>
                    <Link to="/unilms/org/administration/locations" className={`nav-item ${path.includes('/administration/locations') ? 'active' : ''}`}>
                      <i className="fa-solid fa-map-location-dot"></i> <span>Locations</span>
                    </Link>
                    <Link to="/unilms/org/administration/agents" className={`nav-item ${path.includes('/administration/agents') ? 'active' : ''}`}>
                      <i className="fa-solid fa-users-viewfinder"></i> <span>Agents/Counselors</span>
                    </Link>
                    <Link to="/unilms/org/administration/holidays" className={`nav-item ${path.includes('/administration/holidays') ? 'active' : ''}`}>
                      <i className="fa-solid fa-umbrella-beach"></i> <span>Holidays</span>
                    </Link>
                    <Link to="/unilms/org/administration/complaints" className={`nav-item ${path.includes('/administration/complaints') ? 'active' : ''}`}>
                      <i className="fa-solid fa-triangle-exclamation"></i> <span>Complaints &amp; Grievances</span>
                      {renderBadge('/unilms/org/administration/complaints')}
                    </Link>
                    <Link to="/unilms/org/administration/certificates" className={`nav-item ${path.includes('/administration/certificates') ? 'active' : ''}`}>
                      <i className="fa-solid fa-certificate"></i> <span>Student Certificates</span>
                      {renderBadge('/unilms/org/administration/certificates')}
                    </Link>
                    <Link to="/unilms/org/administration/diary" className={`nav-item ${path.includes('/administration/diary') ? 'active' : ''}`}>
                      <i className="fa-solid fa-bullhorn"></i> <span>Campus Notices &amp; Diary</span>
                    </Link>
                  </>
                )}

                {activeModule === 'lms' && (isLmsFeatureOn(currentTenant, 'creatorContent') || isLmsFeatureOn(currentTenant, 'masterclasses')) && (
                  <>
                    <div className="sidebar-section-title">CMS — LMS</div>
                    <Link to="/unilms/org/lms/courses" className={`nav-item ${path.includes('/lms/courses') || path === '/unilms/org/lms' ? 'active' : ''}`}>
                      <i className="fa-solid fa-chalkboard-user"></i> <span>Courses</span>
                    </Link>
                    <Link to="/unilms/creator/courses" className={`nav-item ${path.includes('/creator/') ? 'active' : ''}`}>
                      <i className="fa-solid fa-clapperboard"></i> <span>Course Studio &amp; Reviews</span>
                    </Link>
                  </>
                )}

                {activeModule === 'mis' && (
                  <>
                    <div className="sidebar-section-title">CMS — MIS & REPORTS</div>
                    <Link to="/unilms/org/mis/dashboard" className={`nav-item ${path === '/unilms/org/mis/dashboard' || path === '/unilms/org/mis' ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-pie"></i> <span>MIS Dashboard</span>
                    </Link>
                    <Link to="/unilms/org/mis/reports" className={`nav-item ${path.includes('/mis/reports') ? 'active' : ''}`}>
                      <i className="fa-solid fa-table-list"></i> <span>Cross-Module Reports</span>
                    </Link>
                    <Link to="/unilms/org/accreditation/dashboard" className={`nav-item ${path.includes('/accreditation') ? 'active' : ''}`}>
                      <i className="fa-solid fa-award"></i> <span>Accreditation (IQAC)</span>
                    </Link>

                    <div className="sidebar-section-title">EXECUTIVE DRILL-DOWN</div>
                    <Link to="/unilms/org/admissions/joining_analytics" className={`nav-item ${path.includes('/admissions/joining_analytics') ? 'active' : ''}`}>
                      <i className="fa-solid fa-filter-circle-dollar"></i> <span>Admission ➔ Joining Funnel</span>
                    </Link>
                    <Link to="/unilms/org/academics/student_analysis" className={`nav-item ${path.includes('/academics/student_analysis') ? 'active' : ''}`}>
                      <i className="fa-solid fa-chart-user"></i> <span>Student Analysis</span>
                    </Link>
                  </>
                )}

                {activeModule === 'systems' && (
                  <>
                    <div className="sidebar-section-title">CMS — SYSTEM SETTINGS</div>
                    {canEditCollegeProfile && (
                      <Link to="/unilms/org/systems/settings" className={`nav-item ${path.includes('/systems/settings') ? 'active' : ''}`}>
                        <i className="fa-solid fa-building"></i> <span>Global Settings</span>
                      </Link>
                    )}
                    <Link to="/unilms/org/systems/events" className={`nav-item ${path.includes('/systems/events') ? 'active' : ''}`}>
                      <i className="fa-solid fa-calendar-days"></i> <span>Events &amp; Activities</span>
                    </Link>
                    <Link to="/unilms/org/systems/dpdp" className={`nav-item ${path.includes('/systems/dpdp') ? 'active' : ''}`}>
                      <i className="fa-solid fa-user-shield"></i> <span>Data Protection (DPDP)</span>
                    </Link>
                    <Link to="/unilms/org/systems/s5_ops" className={`nav-item ${path.includes('/systems/s5_ops') ? 'active' : ''}`}>
                      <i className="fa-solid fa-id-card"></i> <span>ID Cards, Ops &amp; Jobs</span>
                    </Link>
                    {canManageUsers && (
                      <Link to="/unilms/org/systems/users" className={`nav-item ${path.includes('/systems/users') ? 'active' : ''}`}>
                        <i className="fa-solid fa-users-gear"></i> <span>Users</span>
                      </Link>
                    )}
                    {canManageAccessGroups && (
                      <Link to="/unilms/org/systems/access_groups" className={`nav-item ${path.includes('/systems/access_groups') || path.includes('/systems/access-groups') ? 'active' : ''}`}>
                        <i className="fa-solid fa-shield-halved"></i> <span>Access Groups</span>
                      </Link>
                    )}
                    {canViewAuditLogs && (
                      <Link to="/unilms/org/systems/audit_logs" className={`nav-item ${path.includes('/systems/audit_logs') || path.includes('/systems/audit-logs') ? 'active' : ''}`}>
                        <i className="fa-solid fa-clock-rotate-left"></i> <span>Audit Trail</span>
                      </Link>
                    )}
                    {canManageUsers && (
                      <Link to="/unilms/org/systems/data_import" className={`nav-item ${path.includes('/systems/data_import') ? 'active' : ''}`}>
                        <i className="fa-solid fa-file-import"></i> <span>Data Import</span>
                      </Link>
                    )}
                  </>
                )}
              </>
            )}
          </nav>
        </aside>

        {/* ================= MAIN CONTENT AREA ================= */}
        <main className="main-content">
          <header className={`topbar ${showTopMenu ? 'multi-row' : ''}`}>
            <div className="topbar-main-row">
              <div className="topbar-left" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  className="mobile-sidebar-toggle"
                  onClick={() => setIsMobileSidebarOpen(prev => !prev)}
                  aria-label="Toggle navigation menu"
                >
                  <i className="fa-solid fa-bars"></i>
                </button>
                <h1 id="page-title">{getPageTitle()}</h1>
              </div>

              {/* Persona Switcher for Faculty: Render ONLY the roles the faculty member actually holds */}
              {isFaculty && (privileges.isClassTeacher || privileges.isHOD || hasAdminWorkspace) && (
                <div className="topbar-faculty-personas">
                  <button
                    type="button"
                    className={`topbar-persona-btn ${currPersona === 'faculty' && !inAdminWorkspace ? 'active' : ''}`}
                    onClick={() => handleSwitchPersona('faculty')}
                    title="Course Faculty Teaching Workbench"
                  >
                    <i className="fa-solid fa-chalkboard-user"></i>
                    <span>Faculty</span>
                  </button>

                  {/* Render Class Teacher ONLY if verified in DB */}
                  {privileges.isClassTeacher && (
                    <button
                      type="button"
                      className={`topbar-persona-btn ${currPersona === 'class_teacher' && !inAdminWorkspace ? 'active' : ''}`}
                      onClick={() => handleSwitchPersona('class_teacher')}
                      title="Class Teacher section monitor"
                    >
                      <i className="fa-solid fa-users-rectangle"></i>
                      <span>Class Teacher</span>
                    </button>
                  )}

                  {/* Render HOD ONLY if verified in DB */}
                  {privileges.isHOD && (
                    <button
                      type="button"
                      className={`topbar-persona-btn ${currPersona === 'hod' && !inAdminWorkspace ? 'active' : ''}`}
                      onClick={() => handleSwitchPersona('hod')}
                      title="HOD department leadership desk"
                    >
                      <i className="fa-solid fa-landmark"></i>
                      <span>HOD</span>
                    </button>
                  )}

                  {/* Admin workspace ONLY when this faculty member was granted admin permissions */}
                  {hasAdminWorkspace && (
                    <button
                      type="button"
                      className={`topbar-persona-btn ${inAdminWorkspace ? 'active' : ''}`}
                      onClick={switchToAdminWorkspace}
                      title="Admin workspace: the modules you were given access to"
                    >
                      <i className="fa-solid fa-user-shield"></i>
                      <span>Admin</span>
                    </button>
                  )}
                </div>
              )}

              {/* Actions Cluster (Palette, Bell, User Profile) */}
              <div className="topbar-actions-cluster">
                {/* Theme & Color Picker Trigger */}
                <div className="theme-palette-picker" ref={paletteRef} style={{ position: 'relative' }}>
                  <button
                    type="button"
                    onClick={() => setShowPalette(!showPalette)}
                    className="paletteBtn"
                    style={{ background: 'var(--card-bg, #ffffff)', border: '2px solid #0F172A', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-primary)', transition: 'all 0.2s ease', boxShadow: '0 2px 6px rgba(0,0,0,0.1)', fontSize: '14px', padding: 0 }}
                    title="Theme & Color Customizer"
                  >
                    🎨
                  </button>
                  {showPalette && (
                    <div id="paletteDropdown" style={{ display: 'block', position: 'absolute', right: 0, top: '34px', zIndex: 9999, background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '12px 14px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', width: '210px', maxWidth: 'calc(100vw - 20px)', boxSizing: 'border-box', animation: 'modalFadeIn 0.2s ease' }}>
                      <div style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '8px', letterSpacing: '0.4px' }}>Theme Accent Color</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px', marginBottom: '12px' }}>
                        <button type="button" onClick={() => { setActiveTheme('purple'); setShowPalette(false); }} aria-pressed={activeTheme === 'purple'} style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#7C3AED', border: '2px solid #fff', boxShadow: activeTheme === 'purple' ? '0 0 0 2px #7C3AED, 0 2px 6px rgba(0,0,0,.25)' : '0 0 0 1px rgba(15,23,42,.12)', transform: activeTheme === 'purple' ? 'scale(1.12)' : 'none', cursor: 'pointer', transition: 'transform .15s' }} title="Royal Purple"></button>
                        <button type="button" onClick={() => { setActiveTheme('blue'); setShowPalette(false); }} aria-pressed={activeTheme === 'blue'} style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#2563EB', border: '2px solid #fff', boxShadow: activeTheme === 'blue' ? '0 0 0 2px #2563EB, 0 2px 6px rgba(0,0,0,.25)' : '0 0 0 1px rgba(15,23,42,.12)', transform: activeTheme === 'blue' ? 'scale(1.12)' : 'none', cursor: 'pointer', transition: 'transform .15s' }} title="Sapphire Blue"></button>
                        <button type="button" onClick={() => { setActiveTheme('emerald'); setShowPalette(false); }} aria-pressed={activeTheme === 'emerald'} style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#059669', border: '2px solid #fff', boxShadow: activeTheme === 'emerald' ? '0 0 0 2px #059669, 0 2px 6px rgba(0,0,0,.25)' : '0 0 0 1px rgba(15,23,42,.12)', transform: activeTheme === 'emerald' ? 'scale(1.12)' : 'none', cursor: 'pointer', transition: 'transform .15s' }} title="Emerald Green"></button>
                        <button type="button" onClick={() => { setActiveTheme('amber'); setShowPalette(false); }} aria-pressed={activeTheme === 'amber'} style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#D97706', border: '2px solid #fff', boxShadow: activeTheme === 'amber' ? '0 0 0 2px #D97706, 0 2px 6px rgba(0,0,0,.25)' : '0 0 0 1px rgba(15,23,42,.12)', transform: activeTheme === 'amber' ? 'scale(1.12)' : 'none', cursor: 'pointer', transition: 'transform .15s' }} title="Sunset Amber"></button>
                        <button type="button" onClick={() => { setActiveTheme('rose'); setShowPalette(false); }} aria-pressed={activeTheme === 'rose'} style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#E11D48', border: '2px solid #fff', boxShadow: activeTheme === 'rose' ? '0 0 0 2px #E11D48, 0 2px 6px rgba(0,0,0,.25)' : '0 0 0 1px rgba(15,23,42,.12)', transform: activeTheme === 'rose' ? 'scale(1.12)' : 'none', cursor: 'pointer', transition: 'transform .15s' }} title="Crimson Rose"></button>
                        <button type="button" onClick={() => { setActiveTheme('teal'); setShowPalette(false); }} aria-pressed={activeTheme === 'teal'} style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#0891B2', border: '2px solid #fff', boxShadow: activeTheme === 'teal' ? '0 0 0 2px #0891B2, 0 2px 6px rgba(0,0,0,.25)' : '0 0 0 1px rgba(15,23,42,.12)', transform: activeTheme === 'teal' ? 'scale(1.12)' : 'none', cursor: 'pointer', transition: 'transform .15s' }} title="Ocean Cyan"></button>
                      </div>
                      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-primary)' }}>Dark Theme</span>
                        <button type="button" onClick={() => setDarkMode(!darkMode)} className="darkModeToggleBtn" style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '3px 8px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-primary)' }}>
                          <i className={`fa-solid ${darkMode ? 'fa-sun' : 'fa-moon'}`}></i> <span>Toggle</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Notifications bell */}
                <NotificationBell scope="college" iconSize={15} buttonStyle={{ width: '32px', height: '32px', border: 'none', background: 'none' }} />

                {/* User Profile Container with Click Dropdown */}
                <div className="user-profile-dropdown-wrapper" ref={userDropdownRef} style={{ position: 'relative' }}>
                  <div
                    className="user-profile"
                    onClick={() => setShowUserDropdown(prev => !prev)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      padding: '4px 10px 4px 4px',
                      borderRadius: '30px',
                      border: '1px solid var(--border-color, rgba(0,0,0,0.08))',
                      background: 'var(--bg-card, #ffffff)',
                      boxShadow: showUserDropdown ? '0 4px 14px rgba(0,0,0,0.1)' : 'var(--shadow-sm)',
                      transition: 'all 0.2s ease'
                    }}
                    title="Click for Executive Suite & Account Options"
                  >
                    <div className="avatar" style={{ background: 'var(--c-brand)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '13px', width: '28px', height: '28px' }}>
                      {((currentUser?.name || currentUser?.email || (isFaculty ? 'Faculty' : 'Admin')).trim().charAt(0)).toUpperCase()}
                    </div>
                    <div className="user-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span className="user-name" style={{ fontWeight: '600', fontSize: '12px' }}>
                          {currentUser?.email || currentUser?.name || currentUser?.employeeCode || (isFaculty ? 'Faculty Member' : 'Organization Admin')}
                        </span>
                        <i className={`fa-solid fa-chevron-down`} style={{ fontSize: '12px', color: 'var(--text-muted)', transition: 'transform 0.2s ease', transform: showUserDropdown ? 'rotate(180deg)' : 'none' }}></i>
                      </div>
                      <span className="user-role" style={{ fontSize: '12px' }}>
                        {isOrgAdmin
                          ? 'Organization Admin'
                          : (isFaculty
                            ? (currPersona === 'hod' ? 'HOD' : currPersona === 'class_teacher' ? 'Class Teacher' : (currentUser?.designation || 'Faculty Member'))
                            : (currentUser?.designation || ((currentUser?.access_groups || [])[0] || 'Staff Member'))
                          )
                        }
                      </span>
                    </div>
                  </div>

                  {/* Header Dropdown Menu */}
                  {showUserDropdown && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 8px)',
                        right: 0,
                        width: '330px',
                        maxWidth: 'calc(100vw - 20px)',
                        boxSizing: 'border-box',
                        background: 'var(--bg-card, #ffffff)',
                        border: '1px solid var(--border-color, rgba(0,0,0,0.1))',
                        borderRadius: '16px',
                        boxShadow: '0 16px 36px rgba(0, 0, 0, 0.18)',
                        padding: '14px',
                        zIndex: 9999,
                        animation: 'fadeIn 0.18s ease-out'
                      }}
                    >
                      {/* Identity Header */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '10px', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                        <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'var(--c-brand)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '14px' }}>
                          {((currentUser?.name || currentUser?.email || (isFaculty ? 'Faculty' : 'Admin')).trim().charAt(0)).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main)' }}>
                            {currentUser?.name || (currentUser?.email ? currentUser.email.split('@')[0] : (isFaculty ? 'Faculty Member' : 'Organization Admin'))}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '600' }}>
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }}></span>
                            {userRole === 'admin' || userRole === 'campus_admin'
                              ? (currentUser?.tenant?.name ? `${currentUser.tenant.name}` : (currentTenant?.name || 'Organization Admin'))
                              : (isFaculty
                                ? (currPersona === 'hod' ? 'HOD' : currPersona === 'class_teacher' ? 'Class Teacher' : (currentUser?.designation || 'Faculty Member'))
                                : (currentUser?.tenant?.name ? `${currentUser.tenant.name}` : (currentTenant?.name || 'Organization Admin'))
                              )
                            }
                          </div>
                          {currentUser?.email && (
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                              {currentUser.email}
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ margin: '8px 0', borderTop: '1px solid rgba(0,0,0,0.06)' }}></div>

                      {/* Navigation Links for Admin / Faculty */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        {isOrgAdmin && (
                          <>
                            <div style={{ padding: '6px 10px 4px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--text-muted, #64748b)' }}>
                              Direct View Shortcuts (New Tab)
                            </div>

                            <a
                              href={appPath('/unilms/analytics/dashboard')}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setShowUserDropdown(false)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                padding: '7px 10px',
                                borderRadius: '8px',
                                textDecoration: 'none',
                                color: 'var(--text-muted)',
                                fontSize: '12px',
                                fontWeight: '600',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.color = '#7C3AED'; e.currentTarget.style.background = 'rgba(124, 58, 237, 0.08)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
                            >
                              <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
                                <i className="fa-solid fa-chart-pie"></i>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: '700', fontSize: '12px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                  <span>MIS Dashboard</span>
                                  <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}></i>
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Key numbers and reports</div>
                              </div>
                            </a>

                            <a
                              href={appPath('/unilms/analytics/joining_analytics')}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setShowUserDropdown(false)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                padding: '7px 10px',
                                borderRadius: '8px',
                                textDecoration: 'none',
                                color: 'var(--text-muted)',
                                fontSize: '12px',
                                fontWeight: '600',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.color = '#0284C7'; e.currentTarget.style.background = 'rgba(2, 132, 199, 0.08)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
                            >
                              <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: 'var(--c-info-bg)', color: '#0284C7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
                                <i className="fa-solid fa-filter-circle-dollar"></i>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: '700', fontSize: '12px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                  <span>Admissions &amp; Yield Funnel</span>
                                  <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}></i>
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>7-stage funnel &amp; AI narrative</div>
                              </div>
                            </a>

                            <a
                              href={appPath('/unilms/analytics/student_analysis')}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setShowUserDropdown(false)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                padding: '7px 10px',
                                borderRadius: '8px',
                                textDecoration: 'none',
                                color: 'var(--text-muted)',
                                fontSize: '12px',
                                fontWeight: '600',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.color = '#16A34A'; e.currentTarget.style.background = 'rgba(22, 163, 74, 0.08)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
                            >
                              <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
                                <i className="fa-solid fa-user-shield"></i>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: '700', fontSize: '12px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                  <span>Student Analysis</span>
                                  <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}></i>
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Attendance detention &amp; backlogs</div>
                              </div>
                            </a>

                            <a
                              href={appPath('/unilms/analytics/reports')}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setShowUserDropdown(false)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                padding: '7px 10px',
                                borderRadius: '8px',
                                textDecoration: 'none',
                                color: 'var(--text-muted)',
                                fontSize: '12px',
                                fontWeight: '600',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.color = '#D97706'; e.currentTarget.style.background = 'rgba(217, 119, 6, 0.08)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
                            >
                              <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
                                <i className="fa-solid fa-table-list"></i>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: '700', fontSize: '12px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                  <span>Central Reports &amp; NAAC</span>
                                  <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}></i>
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Compliance SSR &amp; Excel exports</div>
                              </div>
                            </a>

                            <div style={{ margin: '6px 0', borderTop: '1px solid rgba(0,0,0,0.06)' }}></div>
                          </>
                        )}

                        {isOrgAdmin && (
                          <Link
                            to="/unilms/org/systems/settings"
                            onClick={() => setShowUserDropdown(false)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '7px 10px',
                              borderRadius: '8px',
                              textDecoration: 'none',
                              color: 'var(--text-muted)',
                              fontSize: '12px',
                              fontWeight: '600'
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-main)'; e.currentTarget.style.background = 'rgba(0,0,0,0.03)'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
                          >
                            <i className="fa-solid fa-gear" style={{ width: '16px' }}></i>
                            <span>College Settings</span>
                          </Link>
                        )}

{/* F17-07: separate entries for privacy and a working change-password page */}
                                                <Link
                          to="/unilms/faculty/privacy"
                          onClick={() => setShowUserDropdown(false)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            textDecoration: 'none',
                            color: 'var(--text-main)',
                            fontSize: '12px',
                            fontWeight: '600',
                          }}
                        >
                          <i className="fa-solid fa-user-shield" style={{ width: '16px', color: 'var(--c-brand)' }}></i>
                          <span>My Privacy &amp; Consent</span>
                        </Link>
                                                <Link
                          to="/unilms/change-password"
                          onClick={() => setShowUserDropdown(false)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            textDecoration: 'none',
                            color: 'var(--text-main)',
                            fontSize: '12px',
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
                            setShowLogoutModal(true);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            background: 'none',
                            border: 'none',
                            color: 'var(--c-danger-fg)',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            textAlign: 'left',
                            width: '100%',
                            marginTop: '2px'
                          }}
                        >
                          <i className="fa-solid fa-arrow-right-from-bracket" style={{ width: '16px' }}></i>
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Top Module Navigation Card: Shown dynamically for Org Admin & Staff with authorized Access Groups */}
            {showTopMenu && (
              <div className="org-modules-card" ref={modulesCardRef}>
                <div className="module-nav-grid">
                  {primaryModules.map((mod) => (
                    <Link
                      key={mod.id}
                      to={mod.path}
                      className={`module-nav-item ${activeModule === mod.id ? 'active' : ''}`}
                      data-module={mod.id}
                      title={mod.label}
                    >
                      <div className="module-icon-circle" style={{ background: mod.bg, color: mod.color }}>
                        <i className={mod.icon}></i>
                      </div>
                      <span className="module-nav-label">{mod.label}</span>
                    </Link>
                  ))}

                  {moreModules.length > 0 && (
                    <div className="more-modules-container" ref={moreModulesRef} id="moreModulesContainer">
                      <button
                        type="button"
                        className={`module-nav-item more-nav-item ${moreModules.some(m => m.id === activeModule) ? 'active' : ''}`}
                        data-module="more"
                        id="moreModulesBtn"
                        onClick={handleToggleMoreModules}
                        aria-haspopup="true"
                        title="More Modules"
                      >
                        <div className="module-icon-circle module-icon-more" style={{ background: 'var(--c-surface)', color: 'var(--c-text)', border: '2px solid #7C3AED' }}>
                          <i className="fa-solid fa-table-cells-large"></i>
                        </div>
                        <span className="module-nav-label module-nav-label-more" style={{ color: 'var(--c-brand)', fontWeight: 700 }}>More</span>
                      </button>

                      {/* Dropdown Menu Portaled to document.body */}
                      {showMoreModules && typeof document !== 'undefined' && createPortal(
                        <div
                          ref={moreDropdownRef}
                          className="more-modules-dropdown show"
                          id="moreModulesDropdown"
                          style={{
                            position: 'fixed',
                            top: `${dropdownPos.top}px`,
                            right: `${dropdownPos.right}px`,
                            zIndex: 999999,
                            display: 'block'
                          }}
                        >
                          <div className="more-dropdown-arrow"></div>
                          <div className="more-dropdown-list">
                            {moreModules.map((mod) => (
                              <Link
                                key={mod.id}
                                to={mod.path}
                                onClick={() => setShowMoreModules(false)}
                                className={`more-dropdown-item ${activeModule === mod.id ? 'active' : ''}`}
                              >
                                <div className="more-dropdown-icon" style={{ background: mod.bg, color: mod.color }}>
                                  <i className={mod.icon}></i>
                                </div>
                                <div className="more-dropdown-info">
                                  <div className="more-dropdown-title">{mod.label}</div>
                                  <div className="more-dropdown-sub">Access {mod.label} Management</div>
                                </div>
                                <i className="fa-solid fa-chevron-right more-dropdown-chevron"></i>
                              </Link>
                            ))}
                          </div>
                        </div>,
                        document.body
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </header>

          {/* Page Child Content via Outlet with Error Boundary Recovery */}
          <div className="content-body" style={{ padding: '0 16px 20px' }}>
            {isOrgAdmin && <SubscriptionBanner />}
            <ErrorBoundary>
              {!isLmsEnabled && path.includes('/org/lms') ? (
                <div style={{ maxWidth: '520px', margin: '60px auto', padding: '22px', borderRadius: '16px', background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color, var(--c-border))', textAlign: 'center' }}>
                  <h2 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: 700 }}>Not included in your plan</h2>
                  <p style={{ margin: 0, color: 'var(--text-muted, #64748b)', fontSize: '13.5px' }}>
                    The LMS module is not enabled for your institution. Contact your campus administrator to upgrade.
                  </p>
                </div>
              ) : (
                <><DpdpConsentGate /><Outlet /></>
              )}
            </ErrorBoundary>
          </div>

        </main>
      </div>

      {/* ================= CONFIRM LOGOUT MODAL ================= */}
      {showLogoutModal && (
        <div id="logoutModal" style={{ display: 'flex', position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: 'var(--card-bg, #ffffff)', borderRadius: '24px', padding: '32px 32px 28px', maxWidth: '400px', width: '90%', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.25)', border: '1px solid var(--border-color, var(--c-border))', animation: 'modalFadeIn 0.25s ease' }}>
            <div style={{ width: '56px', height: '56px', margin: '0 auto 16px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--c-danger-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
              <i className="fa-solid fa-arrow-right-from-bracket"></i>
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '20px', fontWeight: '700', color: 'var(--text-primary, #0F172A)' }}>
              Sign Out of LMS?
            </h3>
            <p style={{ margin: '0 0 24px', fontSize: '13.5px', color: 'var(--text-muted, #64748B)', lineHeight: '1.5' }}>
              Are you sure you want to end your {isFaculty ? 'faculty' : 'student'} session?
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="btn btn-outline"
                style={{ flex: 1, padding: '10px 18px', borderRadius: '12px', border: '1.5px solid var(--border-color, var(--c-border))', background: 'transparent', color: 'var(--text-primary, #374151)', fontSize: '13.5px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="btn btn-primary"
                style={{ flex: 1, padding: '10px 18px', borderRadius: '12px', border: 'none', background: '#ef4444', color: '#fff', fontSize: '13.5px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)' }}
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgLayout;

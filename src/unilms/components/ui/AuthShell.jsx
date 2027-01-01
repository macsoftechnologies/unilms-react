import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './auth.css';

/**
 * Shared multi-tenant sign-in shell — Pure UniLMS flagship design.
 * Dynamic hero background image, headline, subtitle, and 4 pillars per portal role.
 * Segmented role switcher lives cleanly at the TOP of the login card (no duplicate below).
 * Never displays a tenant/organization name on the shared login screen.
 * All form inputs, validation, forgot-password, and auth logic stay inside each login page.
 */

const ROLE_LINKS = [
  { key: 'student', label: 'Student', icon: 'fa-user-graduate', to: '/lms/login' },
  { key: 'staff', label: 'Faculty / Staff', icon: 'fa-chalkboard-user', to: '/org/login' },
  { key: 'parent', label: 'Parent', icon: 'fa-people-roof', to: '/parent/login' },
];

const ROLE_CONFIG = {
  student: {
    tagline: 'Student Learning & Campus Portal',
    badge: 'Student Portal',
    image: 'images/auth/image3.jpeg',
    headlineTop: 'Learn Smarter.',
    headlinePrefix: 'Achieve ',
    headlineAccent: 'More.',
    subtitleLine1: 'Your classes, notes, PDFs, assignments, attendance,',
    subtitleLine2: 'grade cards and internships — all in one place.',
    pillars: [
      { icon: 'fa-book-open', title: 'Courses & Learning', sub: 'Notes & PDFs' },
      { icon: 'fa-calendar-check', title: 'Attendance', sub: 'Live tracking' },
      { icon: 'fa-award', title: 'Grades & Results', sub: 'Performance' },
      { icon: 'fa-briefcase', title: 'Career & Internships', sub: 'Opportunities' },
    ],
    cardTitle: 'Welcome Back!',
    cardSub: 'Sign in to your campus account',
    discoverSub: 'Explore your campus platform',
    footerTagline: 'Learn Today. Lead Tomorrow.',
  },
  staff: {
    tagline: 'The Operating System for Modern Education',
    badge: 'Faculty & Staff',
    image: 'images/auth/image3.jpeg',
    headlineTop: 'One Platform.',
    headlinePrefix: 'Limitless ',
    headlineAccent: 'Possibilities.',
    subtitleLine1: 'A unified campus ecosystem to manage academics,',
    subtitleLine2: 'attendance, fees, payroll and accreditation — effortlessly.',
    pillars: [
      { icon: 'fa-building-columns', title: 'Campus Ops', sub: 'Unified ERP' },
      { icon: 'fa-graduation-cap', title: 'Academics & OBE', sub: 'Course tracking' },
      { icon: 'fa-chart-line', title: 'Analytics & Insights', sub: 'Live reports' },
      { icon: 'fa-users', title: 'Connected Teams', sub: 'Staff & HODs' },
    ],
    cardTitle: 'Welcome Back!',
    cardSub: 'Sign in to your campus account',
    discoverSub: 'A smarter way to manage your campus',
    footerTagline: 'Smarter Campus. A Brighter Future.',
  },
  parent: {
    tagline: 'Family & Campus Connection Portal',
    badge: 'Parent Portal',
    image: 'images/auth/image3.jpeg',
    headlineTop: 'Stay Connected.',
    headlinePrefix: 'Every ',
    headlineAccent: 'Step.',
    subtitleLine1: 'Follow your child’s daily attendance, timetable,',
    subtitleLine2: 'exam results, notices and fee receipts — clearly.',
    pillars: [
      { icon: 'fa-user-check', title: 'Daily Attendance', sub: 'Instant updates' },
      { icon: 'fa-file-lines', title: 'Marks & Results', sub: 'Grade cards' },
      { icon: 'fa-wallet', title: 'Fees & Receipts', sub: 'Clear dues' },
      { icon: 'fa-bell', title: 'Campus Notices', sub: 'Announcements' },
    ],
    cardTitle: 'Welcome, Parent!',
    cardSub: 'Sign in to your campus account',
    discoverSub: 'Closer to your child’s campus journey',
    footerTagline: 'Connected Families. Brighter Futures.',
  },
  superadmin: {
    tagline: 'Multi-Campus SaaS Control Plane',
    badge: 'Platform Admin',
    image: 'images/auth/hero-campus-superadmin.jpg',
    headlineTop: 'Scale Every',
    headlinePrefix: 'Campus with ',
    headlineAccent: 'Control.',
    subtitleLine1: 'Provision institutions, manage plans, PO templates,',
    subtitleLine2: 'scheduled jobs, telemetry and security — centrally.',
    pillars: [
      { icon: 'fa-layer-group', title: 'Tenant Isolation', sub: 'Strict scoping' },
      { icon: 'fa-cubes', title: 'Plans & Modules', sub: 'Feature control' },
      { icon: 'fa-chart-pie', title: 'Platform Health', sub: 'Live telemetry' },
      { icon: 'fa-shield-halved', title: 'Audit & Security', sub: 'Full logs' },
    ],
    cardTitle: 'Platform Sign In',
    cardSub: 'Use your super administrator credentials',
    discoverSub: 'Unified institutional SaaS control',
    footerTagline: 'Built to Scale. Engineered for Trust.',
  },
  creator: {
    tagline: 'UniLMS Content & Assessment Studio',
    badge: 'Creator Studio',
    image: 'images/auth/image1.jpeg',
    headlineTop: 'Create Courses.',
    headlinePrefix: 'Inspire ',
    headlineAccent: 'Learners.',
    subtitleLine1: 'Build modular video courses, CBT assessments and',
    subtitleLine2: 'department-tagged interview question banks fast.',
    pillars: [
      { icon: 'fa-clapperboard', title: 'Course Builder', sub: 'Video & modules' },
      { icon: 'fa-list-check', title: 'CBT & Quizzes', sub: 'Assessments' },
      { icon: 'fa-comments', title: 'Question Banks', sub: 'Role tagged' },
      { icon: 'fa-paper-plane', title: 'Publishing', sub: 'Ready to deploy' },
    ],
    cardTitle: 'Creator Studio',
    cardSub: 'Sign in with your content creator email',
    discoverSub: 'Powering next-gen digital learning',
    footerTagline: 'Craft Great Content. Reach Every Campus.',
  },
};

const UniLmsLogoMark = ({ width = 52, height = 38 }) => (
  <span
    className="auth-logo-badge"
    style={{ width, height }}
    aria-hidden="true"
  >
    <img
      src={`${import.meta.env.BASE_URL}images/unilms-logo.png`}
      alt="UniLMS"
      style={{ width: '96%', height: '96%', objectFit: 'contain', display: 'block' }}
    />
  </span>
);

const AuthShell = ({
  role = 'staff',
  isDarkMode = false,
  onToggleTheme,
  error,
  hideRoleLinks = false,
  children,
}) => {
  const [shakeKey, setShakeKey] = useState(0);
  const cfg = ROLE_CONFIG[role] || ROLE_CONFIG.staff;

  useEffect(() => {
    if (error) setShakeKey((k) => k + 1);
  }, [error]);

  return (
    <div className={`auth-page auth-role-${role} ${isDarkMode ? 'auth-dark' : ''}`}>
      {/* Full-bleed role-specific campus visual */}
      <div className="auth-campus-layer" aria-hidden="true">
        <img
          src={`${import.meta.env.BASE_URL}${cfg.image}`}
          alt=""
          className="auth-campus-img"
        />
        <div className="auth-campus-fade" />
      </div>

      {/* Subtle architectural ribbon accents */}
      <svg className="auth-ribbon-top" viewBox="0 0 640 420" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="authRibbon1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.46" />
          </linearGradient>
          <linearGradient id="authRibbon2" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#DBEAFE" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <path
          d="M170 -20C215 95 160 220 35 315C165 255 290 140 315 -20H170Z"
          fill="url(#authRibbon1)"
        />
        <path
          d="M275 -20C295 110 215 245 75 350C245 270 390 145 430 -20H275Z"
          fill="url(#authRibbon2)"
        />
      </svg>

      {/* Compact top header strip */}
      <header className="auth-topbar">
        <Link to="/" className="auth-brand" aria-label="UniLMS Home">
          <UniLmsLogoMark width={54} height={40} />
          <span className="auth-brand-text">UniLMS</span>
          <span className="auth-brand-divider" aria-hidden="true" />
          <span className="auth-brand-tag">{cfg.tagline}</span>
        </Link>

        <div className="auth-topbar-right">
          <span className="auth-secure-pill">
            <i className="fa-solid fa-shield-halved" aria-hidden="true" />
            {cfg.badge}
          </span>
          {onToggleTheme && (
            <button
              type="button"
              className="auth-theme-btn"
              onClick={onToggleTheme}
              title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <i className={isDarkMode ? 'fa-solid fa-sun' : 'fa-solid fa-moon'} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Main split workspace (responsive: login card first on mobile/tablet) */}
      <main className="auth-layout">
        {/* Dynamic role-specific left hero copy */}
        <section className="auth-hero">
          <div className="auth-hero-top">
            <h1 className="auth-headline">
              {cfg.headlineTop}
              <br />
              {cfg.headlinePrefix}
              <span className="auth-headline-accent">
                {cfg.headlineAccent}
                <svg className="auth-swoosh" viewBox="0 0 260 22" fill="none" aria-hidden="true">
                  <path
                    d="M4 16C74 6 172 3 256 9"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeOpacity="0.82"
                  />
                </svg>
              </span>
            </h1>

            <p className="auth-subline">
              {cfg.subtitleLine1}
              <br className="auth-br-desktop" /> {cfg.subtitleLine2}
            </p>

            <div className="auth-pillars">
              {cfg.pillars.map((item) => (
                <div key={`${role}-${item.title}`} className="auth-pillar">
                  <span className="auth-pillar-icon">
                    <i className={`fa-solid ${item.icon}`} aria-hidden="true" />
                  </span>
                  <span className="auth-pillar-title">{item.title}</span>
                  <span className="auth-pillar-sub">{item.sub}</span>
                </div>
              ))}
            </div>
          </div>

          <Link to="/" className="auth-discover-pill">
            <span className="auth-discover-play" aria-hidden="true">
              <i className="fa-solid fa-arrow-up-right-from-square" />
            </span>
            <span className="auth-discover-copy">
              <strong>Discover UniLMS</strong>
              <span>{cfg.discoverSub}</span>
            </span>
            <i className="fa-solid fa-chevron-right auth-discover-arrow" aria-hidden="true" />
          </Link>
        </section>

        {/* Right elevated login card — role switcher sits at TOP, zero duplication below */}
        <section className="auth-form-side">
          <div
            key={shakeKey}
            className={`auth-form-card ${shakeKey ? 'auth-shake' : ''}`}
          >
            <div className="auth-card-brand">
              <UniLmsLogoMark width={50} height={38} />
              <span>UniLMS</span>
            </div>

            <div className="auth-card-head">
              <h2 className="auth-card-title">
                {cfg.cardTitle} <span role="img" aria-label="wave">👋</span>
              </h2>
              <p className="auth-card-sub">{cfg.cardSub}</p>
            </div>

            {!hideRoleLinks && (
              <nav className="auth-role-tabs" aria-label="Select portal">
                {ROLE_LINKS.map((r) => {
                  const isActive = r.key === role;
                  return (
                    <Link
                      key={r.key}
                      to={r.to}
                      className={`auth-role-tab ${isActive ? 'is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <i className={`fa-solid ${r.icon}`} aria-hidden="true" />
                      <span>{r.label}</span>
                    </Link>
                  );
                })}
              </nav>
            )}

            <div className="auth-form-body">
              {children}
            </div>

            <div className="auth-card-foot">
              <i className="fa-solid fa-lock" aria-hidden="true" />
              <span>Secure access to your campus account</span>
            </div>
          </div>
        </section>
      </main>

      {/* Thin bottom trust strip — verifiable claims only */}
      <footer className="auth-footer-bar">
        <div className="auth-footer-items">
          <span><i className="fa-solid fa-lock" aria-hidden="true" /> TLS Encrypted</span>
          <i className="auth-footer-sep" aria-hidden="true" />
          <span><i className="fa-solid fa-layer-group" aria-hidden="true" /> Multi-Tenant Isolated</span>
          <i className="auth-footer-sep" aria-hidden="true" />
          <span><i className="fa-solid fa-user-shield" aria-hidden="true" /> Role-Based Access</span>
          <i className="auth-footer-sep" aria-hidden="true" />
          <span><i className="fa-solid fa-database" aria-hidden="true" /> Daily Backups</span>
        </div>
        <span className="auth-footer-tagline">{cfg.footerTagline}</span>
      </footer>
    </div>
  );
};

export default AuthShell;

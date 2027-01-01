import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import './gateway.css';

const TRUST_ITEMS = [
    ['fa-credit-card', 'Razorpay Ready'],
    ['fa-fingerprint', 'Biometric CSV & Bio-ID Sync'],
    ['fa-shield-halved', 'DPDP Act Consent Ready'],
    ['fa-user-lock', 'Role-Based Access (RBAC)'],
    ['fa-layer-group', 'Multi-Tenant Isolation'],
];

const METRICS = [
    { value: '1-Click', label: 'NAAC, NBA SAR & NIRF Exports' },
    { value: '360°', label: 'Student Analysis & Risk Radar' },
    { value: '12', label: 'NAAC 2.3.1 Teaching Methods' },
    { value: '7', label: 'Live IQAC Criteria Tracked' },
];

const HIGHLIGHTS = [
    {
        id: 'analysis',
        badge: 'Student analysis',
        title: 'Catch at-risk students before exams—not after results',
        desc: 'The 360° Early Warning Engine monitors every cohort, flagging attendance drops below 75%, backlog risks, and Dean’s Honor Roll scholars for timely mentor intervention.',
        image: '/images/showcase/student-360.png',
        alt: 'UniLMS Student analysis Early Warning Engine showing cohort risk metrics',
        url: 'unilms.in / org / academics / student-analysis',
        bullets: [
            'Live filters for High Risk, Moderate Risk, Attendance < 75% & Honor Roll',
            'Department-level drill-down with PDF, Excel & CSV exports',
            'Direct link from risk flags to mentor action dossiers',
        ],
    },
    {
        id: 'staff',
        badge: 'Staff attendance',
        title: 'Biometric fingerprint sync connected straight to payroll',
        desc: 'Map employee Bio IDs, import device logs or CSVs, track late-comers and weekly offs on a 31-day muster grid, and feed verified totals directly into HR payroll.',
        image: '/images/showcase/biometric-attendance.png',
        alt: 'UniLMS Staff attendance showing Bio ID mapping and monthly muster grid',
        url: 'unilms.in / org / hr / attendance',
        bullets: [
            'Shifts & Devices setup with per-employee Bio ID mapping',
            'One-click CSV biometric import & date-range muster rebuild',
            'Direct handoff to monthly Payroll & Leave balances',
        ],
        reverse: true,
    },
    {
        id: 'payments',
        badge: 'Online Payments',
        title: 'Accept UPI, cards & counter payments with zero manual reconciliation',
        desc: 'Students and parents pay tuition and hostel dues online through Razorpay while finance tracks Today and Monthly Online vs Counter collections with sequential receipts.',
        image: '/images/showcase/online-payments.png',
        alt: 'UniLMS Online Payments dashboard showing Today and This Month Online vs Counter collections',
        url: 'unilms.in / org / fees / online_payments',
        bullets: [
            'Live Today & This Month Online vs Counter collection cards',
            'Instant search by roll number, student name or Razorpay ID',
            'Auto-synced receipts & Excel / Tally batch exports',
        ],
    },
    {
        id: 'accreditation-preview',
        badge: 'Accreditation (IQAC)',
        title: 'Export audit-ready NAAC, NBA SAR & NIRF workbooks in one click',
        desc: 'Track Criterion 1–7 completion live from ERP data—including CO-PO attainment and NAAC 2.3.1 teaching methods—instead of chasing faculty spreadsheets before an inspection.',
        image: '/images/showcase/accreditation.png',
        alt: 'UniLMS Accreditation and IQAC screen with NAAC, NBA SAR, and NIRF exports',
        url: 'unilms.in / org / accreditation / dashboard',
        bullets: [
            'NAAC (.xlsx / .pdf), NBA SAR (.xlsx) & NIRF (.xlsx) exports',
            'Criterion 1–7 live progress trackers mapped to institutional records',
            'Filter by accreditation framework, academic year & criterion',
        ],
        reverse: true,
    },
];

const PORTAL_TABS = [
    {
        id: 'staff',
        label: 'Faculty & Admin',
        icon: 'fa-chalkboard-user',
        title: 'Run classes, attendance & accreditation from one console',
        image: '/images/showcase/faculty-attendance.png',
        alt: 'UniLMS Faculty Attendance Tracker showing 12 teaching methods',
        url: 'unilms.in / faculty / attendance',
        points: [
            'Record roll-call paired with 12 NAAC 2.3.1 teaching methods',
            'Auto-fill planned methods directly from Lesson Plans',
            'Manage marks, mentoring, leaves & department IQAC reports',
        ],
    },
    {
        id: 'student',
        label: 'Student Portal',
        icon: 'fa-user-graduate',
        title: 'One calm workspace for classes, exams, fees & placements',
        image: '/images/showcase/student-dashboard.png',
        alt: 'UniLMS Student Portal Dashboard on desktop',
        url: 'unilms.in / lms / dashboard',
        points: [
            'Daily timetable, attendance streaks, due-soon alerts & quick actions',
            'Semester Grade Cards, CIA breakdown & QR-verified transcripts',
            'Industry Internships v2, Resume Builder & AI Interview Prep',
        ],
    },
    {
        id: 'parent',
        label: 'Parent Portal',
        icon: 'fa-people-roof',
        title: 'Transparent visibility for families across desktop & mobile',
        image: '/images/showcase/parent-dashboard.png',
        alt: 'UniLMS Parent Dashboard showing ward switcher, marks, and fee status',
        url: 'unilms.in / parent / dashboard',
        points: [
            'Switch seamlessly between multiple enrolled wards',
            'Live attendance, subject-wise marks bars & mentor notes',
            'One-tap online fee payment with instant receipt downloads',
        ],
    },
];

const MIGRATION_STEPS = [
    {
        num: '01',
        title: 'Import your existing records',
        desc: 'Bulk-upload students, faculty, programs, subjects, and fee structures cleanly from Excel or CSV templates.',
    },
    {
        num: '02',
        title: 'Connect devices & train roles',
        desc: 'Configure Bio IDs, CSV biometric sync, Razorpay payment keys, and role permissions for Admin, HOD, Faculty & Staff.',
    },
    {
        num: '03',
        title: 'Parallel run & smooth go-live',
        desc: 'Run live checks alongside your current workflow before switching completely—zero disruption to admissions or exams.',
    },
];

const RECENT_HIGHLIGHTS = [
    { icon: 'fa-fingerprint', fg: '#0284C7', bg: '#E0F2FE', title: 'Biometric & Shifts', desc: 'Bio ID mapping, CSV device import & monthly muster synced to payroll' },
    { icon: 'fa-credit-card', fg: '#059669', bg: '#ECFDF5', title: 'Online Payments', desc: 'Razorpay UPI/cards with live Online vs Counter split & instant receipts' },
    { icon: 'fa-person-chalkboard', fg: '#4F46E5', bg: '#EEF2FF', title: '12 Teaching Methods', desc: 'NAAC 2.3.1 pedagogy tracking linked directly to Lesson Plans' },
    { icon: 'fa-briefcase', fg: '#D97706', bg: '#FEF3C7', title: 'Internships v2', desc: 'Company supervisor portal, weekly logs, mid-gates & rubric grading' },
    { icon: 'fa-compass', fg: '#7C3AED', bg: '#F5F3FF', title: 'Student analysis (360°)', desc: 'Early Warning Engine for <75% attendance, backlogs & Honor Roll' },
    { icon: 'fa-shield-halved', fg: '#0F766E', bg: '#F0FDFA', title: 'DPDP Consent Ready', desc: 'College privacy notice consent gates with role-based audit trail' },
];

const MODULE_TILES = [
    { icon: 'fa-user-graduate', name: 'Student Information', tier: 'CORE' },
    { icon: 'fa-book-open', name: 'Academics & OBE', tier: 'CORE' },
    { icon: 'fa-indian-rupee-sign', name: 'Fees & Collections', tier: 'CORE' },
    { icon: 'fa-users-gear', name: 'HR & Payroll', tier: 'CORE' },
    { icon: 'fa-file-signature', name: 'Exams & Marks', tier: 'CORE' },
    { icon: 'fa-certificate', name: 'Certificates & QR', tier: 'CORE' },
    { icon: 'fa-award', name: 'NAAC / NBA / NIRF', tier: 'CORE' },
    { icon: 'fa-fingerprint', name: 'Biometric Muster', tier: 'NEW' },
    { icon: 'fa-credit-card', name: 'Online Payments', tier: 'NEW' },
    { icon: 'fa-person-chalkboard', name: 'Teaching Methods', tier: 'NEW' },
    { icon: 'fa-compass', name: 'Student analysis', tier: 'NEW' },
    { icon: 'fa-laptop-code', name: 'AI Interview Prep', tier: 'NEW' },
    { icon: 'fa-briefcase', name: 'Internships v2' },
    { icon: 'fa-building-columns', name: 'Tally / Accounts' },
    { icon: 'fa-bullhorn', name: 'Admissions CRM' },
    { icon: 'fa-comment-sms', name: 'SMS & Notices' },
    { icon: 'fa-building', name: 'Hostel & Outings' },
    { icon: 'fa-bus', name: 'Transport & Fleet' },
    { icon: 'fa-book', name: 'Library' },
    { icon: 'fa-boxes-stacked', name: 'Stores & Assets' },
    { icon: 'fa-handshake', name: 'Placements Hub' },
    { icon: 'fa-people-arrows', name: 'Proctor & Mentoring' },
    { icon: 'fa-laptop', name: 'CBT & Quizzes' },
    { icon: 'fa-shield-halved', name: 'DPDP & Audit Logs' },
];

const FAQS = [
    {
        q: 'Which biometric / fingerprint devices are supported?',
        a: 'UniLMS maps a Bio ID to every employee and supports CSV biometric log imports along with Shifts & Devices configuration, feeding directly into the monthly muster grid and payroll.',
    },
    {
        q: 'Can we switch mid-semester without breaking attendance or fees?',
        a: 'Yes. Student rosters, fee structures, and opening balances can be imported via Excel/CSV and validated in a parallel run before you switch live users over.',
    },
    {
        q: 'Does UniLMS generate NAAC, NBA SAR, and NIRF ready formats?',
        a: 'Yes. The Accreditation (IQAC) module tracks Criterion 1–7 completion live from ERP data and exports formatted NAAC (.xlsx / .pdf), NBA SAR (.xlsx), and NIRF (.xlsx) workbooks along with NAAC 2.3.1 teaching-methods evidence.',
    },
    {
        q: 'How is student and institution data protected?',
        a: 'Every college operates in an isolated multi-tenant workspace with strict role-based access control (RBAC), audit trails, and built-in DPDP privacy notice consent gates.',
    },
    {
        q: 'How does pricing work for colleges and universities?',
        a: 'Pricing is tailored based on active student strength and enabled modules (ERP, LMS, OBE/Accreditation). Request a 15-minute demo below to get a custom quote for your institution.',
    },
];

const Gateway = () => {
    const [menuOpen, setMenuOpen] = useState(false);
    const [portalTab, setPortalTab] = useState(PORTAL_TABS[0].id);
    const [formNote, setFormNote] = useState('');
    const [formError, setFormError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [honeypot, setHoneypot] = useState('');
    const formStartedAt = useRef(Date.now());
    const [lead, setLead] = useState({
        name: '',
        role: 'Principal / Director',
        college: '',
        strength: '1,000 – 3,000 students',
        phone: '',
        email: '',
    });

    const menuRef = useRef(null);

    useEffect(() => {
        if (!menuOpen) return;
        const close = (e) => {
            if (!menuRef.current?.contains(e.target)) setMenuOpen(false);
        };
        const onKey = (e) => {
            if (e.key === 'Escape') setMenuOpen(false);
        };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', onKey);
        };
    }, [menuOpen]);

    const handleDemoSubmit = async (e) => {
        e.preventDefault();
        setFormNote('');
        setFormError('');

        const cleanPhone = lead.phone.replace(/\D/g, '');
        if (cleanPhone.length < 10 || cleanPhone.length > 15) {
            setFormError('Please enter a valid 10–15 digit phone or WhatsApp number.');
            return;
        }

        setSubmitting(true);
        try {
            const res = await api.post('/public/demo-requests', {
                ...lead,
                website: honeypot, // honeypot field for bots
                startedAt: formStartedAt.current,
            });
            setFormNote(res.data?.message || 'Thank you! Your demo request has been received.');
            setLead({
                name: '',
                role: 'Principal / Director',
                college: '',
                strength: '1,000 – 3,000 students',
                phone: '',
                email: '',
            });
            setHoneypot('');
            formStartedAt.current = Date.now();
        } catch (err) {
            const msg = err?.response?.data?.message || 'Could not submit your request right now. Please try again.';
            setFormError(Array.isArray(msg) ? msg.join(' ') : msg);
        } finally {
            setSubmitting(false);
        }
    };

    const activePortal = PORTAL_TABS.find((t) => t.id === portalTab) || PORTAL_TABS[0];

    return (
        <div className="gw">
            {/* STICKY HEADER */}
            <header className="gw-nav">
                <div className="gw-nav-inner">
                    <Link to="/" className="gw-brand">
                        <span className="gw-brand-mark" aria-hidden="true" style={{ width: 50, height: 38, background: 'linear-gradient(145deg, #0B193D 0%, #172B5E 100%)', border: '1px solid rgba(251, 191, 36, 0.38)', padding: 2, flexShrink: 0 }}>
                            <img src={`${import.meta.env.BASE_URL}images/unilms-logo.png`} alt="UniLMS" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                        </span>
                        <span className="gw-brand-name">UniLMS</span>
                    </Link>

                    <nav className="gw-nav-links" aria-label="Primary navigation">
                        <a href="#product">Product</a>
                        <a href="#portals">Portals</a>
                        <a href="#migration">Go-Live</a>
                        <a href="#modules">Modules</a>
                        <a href="#faq">FAQ</a>
                    </nav>

                    <div className="gw-nav-actions">
                        <div className="gw-signin" ref={menuRef}>
                            <button
                                type="button"
                                className="gw-btn gw-btn--nav-link"
                                aria-expanded={menuOpen}
                                aria-haspopup="menu"
                                onClick={() => setMenuOpen((o) => !o)}
                            >
                                Sign in <i className="fa-solid fa-chevron-down" aria-hidden="true" />
                            </button>
                            {menuOpen && (
                                <div className="gw-menu" role="menu">
                                    <Link to="/lms/login" className="gw-menu-item" role="menuitem" onClick={() => setMenuOpen(false)}>
                                        <i className="fa-solid fa-user-graduate" style={{ color: '#4F46E5' }} /> Student Portal
                                    </Link>
                                    <Link to="/org/login" className="gw-menu-item" role="menuitem" onClick={() => setMenuOpen(false)}>
                                        <i className="fa-solid fa-chalkboard-user" style={{ color: '#0284C7' }} /> Faculty, HOD &amp; Admin
                                    </Link>
                                    <Link to="/parent/login" className="gw-menu-item" role="menuitem" onClick={() => setMenuOpen(false)}>
                                        <i className="fa-solid fa-people-roof" style={{ color: '#059669' }} /> Parent Portal
                                    </Link>
                                </div>
                            )}
                        </div>
                        <a href="#demo-form" className="gw-btn gw-btn--primary gw-desktop-only">
                            Book a Demo
                        </a>
                    </div>
                </div>
            </header>

            <main>
                {/* SECTION 1: DARK NAVY-BLUE GRID HERO + 3-DEVICE STAGE (DESKTOP + TABLET + MOBILE) */}
                <section className="gw-hero">
                    <div className="gw-hero-grid" aria-hidden="true" />
                    <div className="gw-hero-glow gw-hero-glow--1" aria-hidden="true" />
                    <div className="gw-hero-glow gw-hero-glow--2" aria-hidden="true" />

                    <div className="gw-container gw-hero-layout">
                        <div className="gw-hero-copy">
                            <span className="gw-eyebrow-pill">
                                <span className="gw-dot" aria-hidden="true" />
                                Built for Indian Universities, Autonomous &amp; NAAC/NBA Institutions
                            </span>
                            <h1 className="gw-h1">
                                Stop scrambling for <span className="gw-h1-accent">NAAC, NBA, and NIRF</span> data.
                            </h1>
                            <p className="gw-sub">
                                One unified campus platform that runs daily attendance, fees, payroll, and OBE—and generates audit-ready NAAC, NBA SAR, and NIRF exports in a single click.
                            </p>
                            <div className="gw-cta-row">
                                <a href="#demo-form" className="gw-btn gw-btn--primary gw-btn--lg">
                                    Book a 15-Min Demo <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                                </a>
                                <a href="#accreditation-preview" className="gw-btn gw-btn--glass gw-btn--lg">
                                    See NAAC / NBA Exports
                                </a>
                            </div>
                        </div>

                        <div className="gw-hero-devices">
                            <div className="gw-frame gw-frame--hero-dark">
                                <div className="gw-frame-bar gw-frame-bar--dark" aria-hidden="true">
                                    <span className="gw-frame-dots"><i /><i /><i /></span>
                                    <span className="gw-frame-url gw-frame-url--dark">unilms.in / org / mis / dashboard</span>
                                </div>
                                <img
                                    src="/images/showcase/admin-mis.png"
                                    alt="UniLMS MIS dashboard on Desktop"
                                />
                            </div>

                            <div className="gw-hero-tablet" aria-hidden="true">
                                <img src="/images/showcase/tablet-student.png" alt="" />
                            </div>

                            <div className="gw-hero-phone" aria-hidden="true">
                                <div className="gw-notch" />
                                <img src="/images/showcase/mobile-student.png" alt="" />
                            </div>
                        </div>
                    </div>
                </section>

                {/* METRICS + HONEST COMPATIBILITY & SECURITY STRIP */}
                <section className="gw-proof-band" aria-label="Platform highlights and compatibility">
                    <div className="gw-container">
                        <div className="gw-metrics-grid">
                            {METRICS.map((m) => (
                                <div key={m.label} className="gw-metric">
                                    <strong>{m.value}</strong>
                                    <span>{m.label}</span>
                                </div>
                            ))}
                        </div>
                        <div className="gw-trust-strip">
                            {TRUST_ITEMS.map(([ic, txt]) => (
                                <span key={txt}>
                                    <i className={`fa-solid ${ic}`} aria-hidden="true" /> {txt}
                                </span>
                            ))}
                        </div>
                    </div>
                </section>

                {/* SECTION 2: ALTERNATING FEATURE WALKTHROUGH */}
                <section id="product" className="gw-section gw-section--white" aria-labelledby="gw-prod-h">
                    <div className="gw-container">
                        <div className="gw-head gw-head--center">
                            <span className="gw-eyebrow">Core Platform</span>
                            <h2 id="gw-prod-h" className="gw-h2 gw-h2--lg">Built for real campus accountability</h2>
                            <p className="gw-lead">
                                Replace disconnected spreadsheets with live workflows across academics, biometrics, fees, and accreditation.
                            </p>
                        </div>

                        <div className="gw-walkthrough">
                            {HIGHLIGHTS.map((item) => (
                                <article
                                    key={item.id}
                                    id={item.id}
                                    className={`gw-row ${item.reverse ? 'gw-row--rev' : ''}`}
                                >
                                    <div className="gw-row-copy">
                                        <span className="gw-pill">{item.badge}</span>
                                        <h3>{item.title}</h3>
                                        <p>{item.desc}</p>
                                        <ul className="gw-checklist">
                                            {item.bullets.map((b) => (
                                                <li key={b}>
                                                    <i className="fa-solid fa-check" aria-hidden="true" />
                                                    <span>{b}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                    <div className="gw-row-media">
                                        <div className="gw-frame">
                                            <div className="gw-frame-bar" aria-hidden="true">
                                                <span className="gw-frame-dots"><i /><i /><i /></span>
                                                <span className="gw-frame-url">{item.url}</span>
                                            </div>
                                            <img src={item.image} alt={item.alt} loading="lazy" />
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                {/* SECTION 3: COMPACT 3-TAB INTERACTIVE PORTAL PREVIEW */}
                <section id="portals" className="gw-section gw-section--tint" aria-labelledby="gw-portals-h">
                    <div className="gw-container">
                        <div className="gw-head gw-head--center">
                            <span className="gw-eyebrow">Role Workspaces</span>
                            <h2 id="gw-portals-h" className="gw-h2 gw-h2--lg">Tailored views for every stakeholder</h2>
                        </div>

                        <div className="gw-tabs-center">
                            <div className="gw-tabbar" role="tablist" aria-label="UniLMS Role Portals">
                                {PORTAL_TABS.map((t) => (
                                    <button
                                        key={t.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={portalTab === t.id}
                                        className="gw-tab"
                                        onClick={() => setPortalTab(t.id)}
                                    >
                                        <i className={`fa-solid ${t.icon}`} aria-hidden="true" />
                                        <span>{t.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div role="tabpanel" className="gw-portal-panel">
                            <div className="gw-portal-media">
                                <div className="gw-frame">
                                    <div className="gw-frame-bar" aria-hidden="true">
                                        <span className="gw-frame-dots"><i /><i /><i /></span>
                                        <span className="gw-frame-url">{activePortal.url}</span>
                                    </div>
                                    <img src={activePortal.image} alt={activePortal.alt} loading="lazy" />
                                </div>
                            </div>
                            <div className="gw-portal-copy">
                                <h3>{activePortal.title}</h3>
                                <ul className="gw-checklist">
                                    {activePortal.points.map((p) => (
                                        <li key={p}>
                                            <i className="fa-solid fa-check" aria-hidden="true" />
                                            <span>{p}</span>
                                        </li>
                                    ))}
                                </ul>
                                <a href="#demo-form" className="gw-btn gw-btn--outline">
                                    Request Role Walkthrough <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                                </a>
                            </div>
                        </div>
                    </div>
                </section>

                {/* SECTION 4: 3-STEP ZERO-DISRUPTION MIGRATION */}
                <section id="migration" className="gw-section gw-section--white" aria-labelledby="gw-mig-h">
                    <div className="gw-container">
                        <div className="gw-head gw-head--center">
                            <span className="gw-eyebrow">Zero-Disruption Onboarding</span>
                            <h2 id="gw-mig-h" className="gw-h2 gw-h2--lg">Go live without disrupting your semester</h2>
                        </div>

                        <div className="gw-steps-grid">
                            {MIGRATION_STEPS.map((s) => (
                                <div key={s.num} className="gw-step-card">
                                    <span className="gw-step-num">{s.num}</span>
                                    <h3>{s.title}</h3>
                                    <p>{s.desc}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* SECTION 5: RECENTLY LAUNCHED + COMPLETE MODULE SUITE */}
                <section id="modules" className="gw-section gw-section--tint" aria-labelledby="gw-mod-h">
                    <div className="gw-container">
                        <div className="gw-head gw-head--center">
                            <span className="gw-eyebrow">Platform Releases</span>
                            <h2 id="gw-mod-h" className="gw-h2 gw-h2--lg">Built for how modern colleges run</h2>
                            <p className="gw-lead">
                                Six recent additions alongside the full higher-education ERP, LMS, and accreditation suite.
                            </p>
                        </div>

                        <div className="gw-included-grid">
                            {RECENT_HIGHLIGHTS.map((item) => (
                                <div key={item.title} className="gw-included-card">
                                    <span className="gw-included-icon" style={{ color: item.fg, background: item.bg }} aria-hidden="true">
                                        <i className={`fa-solid ${item.icon}`} />
                                    </span>
                                    <div>
                                        <h3>{item.title}</h3>
                                        <p>{item.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="gw-tiles-head">
                            <h3>24+ Integrated Modules</h3>
                            <div className="gw-tiles-legend" aria-hidden="true">
                                <span className="gw-dot-legend"><i className="is-core" /> Core</span>
                                <span className="gw-dot-legend"><i className="is-new" /> Recent</span>
                                <span className="gw-legend-note">Single login, role-scoped</span>
                            </div>
                        </div>

                        <div className="gw-module-tiles">
                            {MODULE_TILES.map((m) => (
                                <div
                                    key={m.name}
                                    className={`gw-mod-tile ${m.tier === 'CORE' ? 'is-core' : ''} ${m.tier === 'NEW' ? 'is-new' : ''}`}
                                >
                                    <span className="gw-mod-tile-left">
                                        <i className={`fa-solid ${m.icon}`} aria-hidden="true" />
                                        <span>{m.name}</span>
                                    </span>
                                    {m.tier && (
                                        <span
                                            className={`gw-tier-dot ${m.tier === 'CORE' ? 'is-core' : 'is-new'}`}
                                            title={m.tier === 'CORE' ? 'Core module' : 'Recent addition'}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* SECTION 6: OBJECTION-BUSTING FAQ */}
                <section id="faq" className="gw-section gw-section--white" aria-labelledby="gw-faq-h">
                    <div className="gw-container gw-faq-wrap">
                        <div className="gw-head gw-head--center">
                            <span className="gw-eyebrow">FAQ</span>
                            <h2 id="gw-faq-h" className="gw-h2 gw-h2--lg">Common questions from Principals &amp; IT Heads</h2>
                        </div>
                        <div className="gw-faq-list">
                            {FAQS.map((f) => (
                                <details key={f.q} className="gw-faq-item">
                                    <summary>{f.q}</summary>
                                    <p>{f.a}</p>
                                </details>
                            ))}
                        </div>
                    </div>
                </section>

                {/* SECTION 7: B2B DEMO REQUEST FORM */}
                <section id="demo-form" className="gw-section gw-section--dark" aria-labelledby="gw-form-h">
                    <div className="gw-container gw-demo-grid">
                        <div className="gw-demo-copy">
                            <span className="gw-eyebrow gw-eyebrow--light">Schedule a Live Demo</span>
                            <h2 id="gw-form-h" className="gw-h2 gw-h2--lg gw-h2--light">
                                See UniLMS running with your campus workflow.
                            </h2>
                            <p className="gw-lead gw-lead--light">
                                Get a 15-minute walkthrough tailored to your NAAC / NBA cycle, fee structure, biometric attendance, and student strength.
                            </p>
                            <ul className="gw-demo-points">
                                <li><i className="fa-solid fa-check" aria-hidden="true" /> Live walkthrough of MIS, Student analysis &amp; IQAC exports</li>
                                <li><i className="fa-solid fa-check" aria-hidden="true" /> Biometric CSV &amp; Razorpay integration check</li>
                                <li><i className="fa-solid fa-check" aria-hidden="true" /> Custom rollout plan &amp; per-student pricing</li>
                            </ul>
                        </div>

                        <form className="gw-lead-form" onSubmit={handleDemoSubmit}>
                            {/* Anti-bot honeypot field — invisible to real users */}
                            <div
                                aria-hidden="true"
                                style={{
                                    position: 'absolute',
                                    left: '-10000px',
                                    top: 'auto',
                                    width: '1px',
                                    height: '1px',
                                    overflow: 'hidden',
                                }}
                            >
                                <label>
                                    Website
                                    <input
                                        type="text"
                                        name="website"
                                        tabIndex={-1}
                                        autoComplete="off"
                                        value={honeypot}
                                        onChange={(e) => setHoneypot(e.target.value)}
                                    />
                                </label>
                            </div>
                            <div className="gw-form-row">
                                <label>
                                    <span>Full Name *</span>
                                    <input
                                        type="text"
                                        required
                                        placeholder="Dr. Rajesh Kumar"
                                        value={lead.name}
                                        onChange={(e) => setLead({ ...lead, name: e.target.value })}
                                    />
                                </label>
                                <label>
                                    <span>Role *</span>
                                    <select
                                        value={lead.role}
                                        onChange={(e) => setLead({ ...lead, role: e.target.value })}
                                    >
                                        <option>Principal / Director</option>
                                        <option>Trustee / Chairman</option>
                                        <option>IQAC Coordinator</option>
                                        <option>HOD / Dean</option>
                                        <option>IT Head / Admin</option>
                                    </select>
                                </label>
                            </div>

                            <label>
                                <span>College / University Name *</span>
                                <input
                                    type="text"
                                    required
                                    placeholder="Institution name"
                                    value={lead.college}
                                    onChange={(e) => setLead({ ...lead, college: e.target.value })}
                                />
                            </label>

                            <div className="gw-form-row">
                                <label>
                                    <span>Student Strength</span>
                                    <select
                                        value={lead.strength}
                                        onChange={(e) => setLead({ ...lead, strength: e.target.value })}
                                    >
                                        <option>Under 1,000 students</option>
                                        <option>1,000 – 3,000 students</option>
                                        <option>3,000 – 10,000 students</option>
                                        <option>10,000+ students</option>
                                    </select>
                                </label>
                                <label>
                                    <span>Phone / WhatsApp *</span>
                                    <input
                                        type="tel"
                                        required
                                        placeholder="+91 98XXX XXXXX"
                                        value={lead.phone}
                                        onChange={(e) => setLead({ ...lead, phone: e.target.value })}
                                    />
                                </label>
                            </div>

                            <label>
                                <span>Work Email *</span>
                                <input
                                    type="email"
                                    required
                                    placeholder="principal@college.edu.in"
                                    value={lead.email}
                                    onChange={(e) => setLead({ ...lead, email: e.target.value })}
                                />
                            </label>

                            <button
                                type="submit"
                                className="gw-btn gw-btn--primary gw-btn--lg gw-btn--full"
                                disabled={submitting}
                            >
                                {submitting ? 'Submitting...' : 'Request 15-Min Demo'}{' '}
                                {!submitting && <i className="fa-solid fa-arrow-right" aria-hidden="true" />}
                            </button>

                            {formError && (
                                <p
                                    className="gw-form-note"
                                    role="alert"
                                    style={{ color: '#FCA5A5', background: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.35)', padding: '10px 12px', borderRadius: 10 }}
                                >
                                    {formError}
                                </p>
                            )}
                            {formNote && (
                                <p
                                    className="gw-form-note"
                                    role="status"
                                    style={{ color: '#86EFAC', background: 'rgba(34, 197, 94, 0.14)', border: '1px solid rgba(34, 197, 94, 0.35)', padding: '10px 12px', borderRadius: 10 }}
                                >
                                    {formNote}
                                </p>
                            )}
                        </form>
                    </div>
                </section>
            </main>

            {/* QUIET FOOTER WITH EXISTING-USER PORTAL LINKS */}
            <footer className="gw-footer">
                <div className="gw-container">
                    <div className="gw-footer-top">
                        <Link to="/" className="gw-brand gw-brand--light">
                            <span className="gw-brand-mark" aria-hidden="true" style={{ width: 50, height: 38, background: 'linear-gradient(145deg, #0B193D 0%, #172B5E 100%)', border: '1px solid rgba(251, 191, 36, 0.38)', padding: 2, flexShrink: 0 }}>
                                <img src={`${import.meta.env.BASE_URL}images/unilms-logo.png`} alt="UniLMS" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                            </span>
                            <span className="gw-brand-name">UniLMS</span>
                        </Link>
                        <div className="gw-footer-existing">
                            <span>Already using UniLMS?</span>
                            <Link to="/lms/login">Student Portal</Link>
                            <Link to="/org/login">Faculty &amp; Admin</Link>
                            <Link to="/parent/login">Parent Portal</Link>
                        </div>
                    </div>

                    <div className="gw-footer-bottom">
                        <span>© {new Date().getFullYear()} UniLMS. All rights reserved.</span>
                        <div className="gw-footer-meta">
                            <span>Multi-Tenant Isolation</span>
                            <span>RBAC</span>
                            <span>DPDP Act Ready</span>
                        </div>
                    </div>
                </div>
            </footer>

            {/* STICKY MOBILE BUYER CTA BAR */}
            <div className="gw-mobile-bar">
                <a href="#demo-form" className="gw-btn gw-btn--primary">Book a Demo</a>
                <Link to="/lms/login" className="gw-btn gw-btn--outline">Sign in</Link>
            </div>
        </div>
    );
};

export default Gateway;

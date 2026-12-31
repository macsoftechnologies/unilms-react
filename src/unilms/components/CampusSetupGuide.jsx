import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../services/api';
import admissionsService from '../services/admissions.service';
import academicsService from '../services/academics.service';
import { useTenant } from '../context/TenantContext';
import { useAuth } from '../context/AuthContext';

const SETUP_STEPS = [
  {
    key: 'settingsDone',
    step: 'Step 1 of 8',
    title: 'Institution Settings & Contact',
    subtitle: 'Start here first',
    desc: 'Configure your college contact phone, address, and official admin email before setting up academics.',
    to: '/unilms/org/systems/settings',
    cta: 'Open Settings',
    icon: 'fa-solid fa-gear',
    color: 'var(--c-brand)',
  },
  {
    key: 'academicYearsDone',
    step: 'Step 2 of 8',
    title: 'Academic Years',
    subtitle: 'Multi-year foundation',
    desc: 'Create your active academic cycle(s) (e.g. 2025-2026 and 2026-2027) so batches, fees, and exams stay year-scoped.',
    to: '/unilms/org/academics/academic_years',
    cta: 'Configure Academic Years',
    icon: 'fa-solid fa-calendar-days',
    color: '#2563EB',
  },
  {
    key: 'regulationsDone',
    step: 'Step 3 of 8',
    title: 'Curriculum Regulations',
    subtitle: 'Syllabus & pass rules',
    desc: 'Define regulations like R24 and R26 with credit totals and pass percentages so old and new batches never mix.',
    to: '/unilms/org/academics/regulations',
    cta: 'Configure Regulations',
    icon: 'fa-solid fa-scale-balanced',
    color: '#0D9488',
  },
  {
    key: 'departmentsDone',
    step: 'Step 4 of 8',
    title: 'Academic Departments',
    subtitle: 'Branches & faculties',
    desc: 'Set up your institution departments (e.g. CSE, Pharmacy, Management) to organize programs and faculty.',
    to: '/unilms/org/academics/departments',
    cta: 'Configure Departments',
    icon: 'fa-solid fa-building-columns',
    color: 'var(--c-brand)',
  },
  {
    key: 'programsDone',
    step: 'Step 5 of 8',
    title: 'Degree Programs',
    subtitle: 'Semester vs Annual',
    desc: 'Create your degree programs (B.Tech, B.Pharm, MBA, Degree) and choose Semester System or Annual System (e.g. D.Pharm).',
    to: '/unilms/org/academics/programs',
    cta: 'Configure Programs',
    icon: 'fa-solid fa-graduation-cap',
    color: '#0284C7',
  },
  {
    key: 'cohortsDone',
    step: 'Step 6 of 8',
    title: 'Batches (Cohorts) & Sections',
    subtitle: 'Class structure',
    desc: 'Create batches linked to their Academic Year and Regulation, and add class sections (Section A, Section B).',
    to: '/unilms/org/academics/cohorts',
    cta: 'Configure Batches',
    icon: 'fa-solid fa-layer-group',
    color: '#9333EA',
  },
  {
    key: 'subjectsDone',
    step: 'Step 7 of 8',
    title: 'Curriculum Subjects',
    subtitle: 'Per regulation & term',
    desc: 'Map subjects to each Program, Regulation, and Semester/Year so faculty allocations and student LMS stay accurate.',
    to: '/unilms/org/academics/subjects',
    cta: 'Configure Subjects',
    icon: 'fa-solid fa-book',
    color: 'var(--c-warning-fg)',
  },
  {
    key: 'studentsDone',
    step: 'Step 8 of 8',
    title: 'Enroll Students',
    subtitle: 'Ready for operations',
    desc: 'Admit or import students into their Batch and Section. Once enrolled, attendance, fees, exams, and LMS go live.',
    to: '/unilms/org/students',
    cta: 'Go to Students',
    icon: 'fa-solid fa-user-graduate',
    color: 'var(--c-success-fg)',
  },
];

const CampusSetupGuide = () => {
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const { user, hasPermission } = useAuth();
  const dismissKey = `unilms_setup_tour_dismissed_${tenant?.code || user?.tenantCode || 'default'}`;

  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [setupProgress, setSetupProgress] = useState({
    settingsDone: false,
    academicYearsDone: false,
    regulationsDone: false,
    departmentsDone: false,
    programsDone: false,
    cohortsDone: false,
    subjectsDone: false,
    studentsDone: false,
  });

  const canSeeGuide = Boolean(user?.is_org_admin || hasPermission('sys_college_details'));

  useEffect(() => {
    if (!canSeeGuide) {
      setLoading(false);
      return;
    }
    let isMounted = true;
    const loadProgress = async () => {
      try {
        const [admRes, contactRes, ayRes, regRes, deptRes, progRes, cohRes, subRes] = await Promise.allSettled([
          admissionsService.getDashboardStats(),
          apiClient.get('/tenants/settings/org_contact_details'),
          academicsService.getAcademicYears(),
          academicsService.getRegulations(),
          academicsService.getDepartments(),
          academicsService.getPrograms(),
          academicsService.getCohorts(),
          academicsService.getSubjects(),
        ]);
        if (!isMounted) return;

        const admData = admRes.status === 'fulfilled' ? admRes.value : null;
        const contactData = contactRes.status === 'fulfilled' ? (contactRes.value?.data || contactRes.value) : null;
        const ayList = ayRes.status === 'fulfilled' && Array.isArray(ayRes.value) ? ayRes.value : [];
        const regList = regRes.status === 'fulfilled' && Array.isArray(regRes.value) ? regRes.value : [];
        const deptList = deptRes.status === 'fulfilled' && Array.isArray(deptRes.value) ? deptRes.value : [];
        const progList = progRes.status === 'fulfilled' && Array.isArray(progRes.value) ? progRes.value : [];
        const cohList = cohRes.status === 'fulfilled' && Array.isArray(cohRes.value) ? cohRes.value : [];
        const subList = subRes.status === 'fulfilled' && Array.isArray(subRes.value) ? subRes.value : [];

        const progress = {
          settingsDone: Boolean(contactData?.org_phone || contactData?.org_address),
          academicYearsDone: ayList.length > 0,
          regulationsDone: regList.length > 0,
          departmentsDone: deptList.length > 0,
          programsDone: progList.length > 0,
          cohortsDone: cohList.length > 0,
          subjectsDone: subList.length > 0,
          studentsDone: (admData?.totalStudents || admData?.totalEnrolled || 0) > 0,
        };
        setSetupProgress(progress);

        const firstIncomplete = SETUP_STEPS.findIndex((s) => !progress[s.key]);
        if (firstIncomplete !== -1) {
          setActiveIndex(firstIncomplete);
          const dismissed = localStorage.getItem(dismissKey) === 'true';
          if (!dismissed) setIsOpen(true);
        }
      } catch (err) {
        console.warn('Setup guide check failed:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadProgress();
    return () => { isMounted = false; };
  }, [canSeeGuide, dismissKey]);

  const handleSkip = () => {
    localStorage.setItem(dismissKey, 'true');
    setIsOpen(false);
  };

  if (!canSeeGuide || loading || !isOpen) {
    return null;
  }

  const current = SETUP_STEPS[activeIndex];
  const isStepDone = setupProgress[current.key];
  const completedCount = Object.values(setupProgress).filter(Boolean).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="First-Time Campus Setup Guide"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '520px',
          background: 'var(--bg-card, #FFFFFF)',
          borderRadius: '20px',
          border: '1px solid var(--border-color, var(--c-border))',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* Top Bar */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid var(--border-color, var(--c-border))',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.06), rgba(79, 70, 229, 0.03))',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-brand)', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
              Welcome to {tenant?.name || 'UniLMS'}
            </div>
            <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>
              Campus Setup Tour ({completedCount}/{SETUP_STEPS.length} Done)
            </div>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--c-text-muted)',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              padding: '4px 8px',
            }}
          >
            Skip
          </button>
        </div>

        {/* Carousel Slide Body */}
        <div style={{ padding: '26px 24px 20px', textAlign: 'center' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: `color-mix(in srgb, ${current.color} 9%, transparent)`,
              color: current.color,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              marginBottom: '14px',
            }}
          >
            <i className={current.icon}></i>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: current.color, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              {current.step} &bull; {current.subtitle}
            </span>
            {isStepDone && (
              <span style={{ fontSize: '12px', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)' }}>
                Done ✓
              </span>
            )}
          </div>

          <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>
            {current.title}
          </h3>
          <p style={{ margin: '0 auto 18px', maxWidth: '420px', fontSize: '13px', color: 'var(--text-muted, #64748B)', lineHeight: '1.55' }}>
            {current.desc}
          </p>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              navigate(current.to);
            }}
            style={{
              background: current.color,
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '10px',
              padding: '9px 18px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>{current.cta}</span>
            <i className="fa-solid fa-arrow-right"></i>
          </button>

          {/* Carousel Dots */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginTop: '20px' }}>
            {SETUP_STEPS.map((s, idx) => (
              <button
                key={s.key}
                type="button"
                aria-label={s.title}
                onClick={() => setActiveIndex(idx)}
                style={{
                  width: idx === activeIndex ? '20px' : '8px',
                  height: '8px',
                  borderRadius: '999px',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  background: idx === activeIndex ? current.color : (setupProgress[s.key] ? '#10B981' : '#CBD5E1'),
                  transition: 'all 0.2s ease',
                }}
              />
            ))}
          </div>
        </div>

        {/* Footer Prev / Next */}
        <div
          style={{
            padding: '14px 22px',
            borderTop: '1px solid var(--border-color, var(--c-border))',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'var(--bg-canvas, #F8FAFC)',
          }}
        >
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            className="btn btn-outline"
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              fontSize: '12.5px',
              fontWeight: '600',
              opacity: activeIndex === 0 ? 0.45 : 1,
              cursor: activeIndex === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            <i className="fa-solid fa-chevron-left me-1"></i> Previous
          </button>

          {activeIndex < SETUP_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setActiveIndex((i) => Math.min(SETUP_STEPS.length - 1, i + 1))}
              className="btn btn-primary"
              style={{
                padding: '7px 16px',
                borderRadius: '8px',
                fontSize: '12.5px',
                fontWeight: '700',
                background: 'var(--c-brand)',
                color: '#FFFFFF',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Next <i className="fa-solid fa-chevron-right ms-1"></i>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSkip}
              className="btn btn-primary"
              style={{
                padding: '7px 16px',
                borderRadius: '8px',
                fontSize: '12.5px',
                fontWeight: '700',
                background: '#059669',
                color: '#FFFFFF',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Finish Tour <i className="fa-solid fa-check ms-1"></i>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default CampusSetupGuide;

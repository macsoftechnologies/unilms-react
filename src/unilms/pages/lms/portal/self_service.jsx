import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTenant } from '../../../context/TenantContext';
import { studentsService } from '../../../services/students.service';

const LmsPortalSelfService = () => {
  const { tenant } = useTenant();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(() => {
    let studentProfile = {
      rollNumber: '',
      name: '',
      program: '',
      cohort: 'A',
      section: 'Section A',
      currentSemester: 1
    };
    try {
      const stored = localStorage.getItem('unilms_user');
      if (stored) {
        const u = JSON.parse(stored);
        studentProfile.rollNumber = u.rollNumber || u.roll_number || '—';
        studentProfile.name = u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Student';
        studentProfile.program = u.program || '—';
      }
    } catch {}
    return {
      availableServices: 6,
      processedRequests: 0,
      pendingTickets: 0,
      resolvedTickets: 0,
      activeExamsCount: 0,
      studentProfile
    };
  });

  const [digitalId, setDigitalId] = useState(null);
  const [showIdModal, setShowIdModal] = useState(false);
  const [idLoading, setIdLoading] = useState(false);

  const loadSummary = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const res = await studentsService.getSelfServiceSummary();
      if (res && res.data) {
        setSummary(res.data);
      } else if (res && res.availableServices) {
        setSummary(res);
      }
    } catch (err) {
      console.warn('Failed to load self-service summary from PostgreSQL:', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadSummary(true);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleOpenDigitalId = async () => {
    setIdLoading(true);
    setShowIdModal(true);
    try {
      const res = await studentsService.getDigitalId();
      if (res && res.data) {
        setDigitalId(res.data);
      } else if (res && res.cardId) {
        setDigitalId(res);
      }
    } catch (err) {
      console.warn('Failed to load digital ID from PostgreSQL:', err);
    } finally {
      setIdLoading(false);
    }
  };

  const services = [
    {
      title: 'Official Certificates',
      subtitle: 'Bonafide, Transfer, Conduct & NOC',
      icon: 'fa-certificate',
      iconColor: 'var(--primary, #4F46E5)',
      iconBg: 'rgba(99, 102, 241, 0.12)',
      desc: 'Apply for digitally signed academic credentials, Bonafide certificates for visa/passports, and official letters from the registrar.',
      linkText: 'Request Certificate',
      linkUrl: '/unilms/lms/portal/certificate_requests',
      btnColor: 'var(--primary, #4F46E5)'
    },
    {
      title: 'Exam Applications',
      subtitle: 'Semester & Supplementary Exams',
      icon: 'fa-file-signature',
      iconColor: '#10B981',
      iconBg: 'rgba(16, 185, 129, 0.12)',
      desc: 'Enroll for end-semester examinations, register for backlog re-tests, and generate admit hall ticket verification passes.',
      linkText: 'Apply for Exams',
      linkUrl: '/unilms/lms/portal/exam_applications',
      btnColor: '#10B981'
    },
    {
      title: 'Grade Card & Transcripts',
      subtitle: 'CIA Internal + External GPA',
      icon: 'fa-award',
      iconColor: '#F59E0B',
      iconBg: 'rgba(245, 158, 11, 0.12)',
      desc: 'View continuous assessment scores, end-term university examination grades, credits earned, and download printable grade sheets.',
      linkText: 'View Grade Card',
      linkUrl: '/unilms/lms/portal/grade_card',
      btnColor: '#F59E0B'
    },
    {
      title: 'Grievance Desk',
      subtitle: 'Academic, Infra & Helpdesk',
      icon: 'fa-bullhorn',
      iconColor: '#EF4444',
      iconBg: 'rgba(239, 68, 68, 0.12)',
      desc: 'Submit confidential complaints or queries regarding academic matters, campus facilities, or ragging prevention with SLA tracking.',
      linkText: 'Lodge Complaint',
      linkUrl: '/unilms/lms/portal/complaints',
      btnColor: '#EF4444'
    },
    {
      title: 'Hostel & Residence',
      subtitle: 'Room Allotment & Dining',
      icon: 'fa-bed',
      iconColor: '#06B6D4',
      iconBg: 'rgba(6, 182, 212, 0.12)',
      desc: 'Apply for campus residential accommodation, select room types (AC/Non-AC), and check allotment verification status.',
      linkText: 'Hostel Portal',
      linkUrl: '/unilms/lms/portal/hostel',
      btnColor: '#06B6D4'
    },
    {
      title: 'Transit & Bus Pass',
      subtitle: 'Route Selection & Digital Pass',
      icon: 'fa-bus',
      iconColor: '#64748B',
      iconBg: 'rgba(100, 116, 139, 0.12)',
      desc: 'Subscribe to university shuttle bus routes, register designated pickup halts, and track active commute passes.',
      linkText: 'Transport Pass',
      linkUrl: '/unilms/lms/portal/transport',
      btnColor: '#64748B'
    }
  ];

  return (
    <>
      <div className="lms-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <i className="fa-solid fa-receipt me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i>{' '}
              Student Self Service Hub
              
            </h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
              Certificates, exam forms, complaints and campus services.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenDigitalId}
            className="btn btn-primary"
            style={{
              padding: '9px 18px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 14px rgba(79, 70, 229, 0.3)'
            }}
          >
            <i className="fa-solid fa-id-card"></i> View Digital Student ID
          </button>
        </div>
      </div>

      {/* Self Service Overview KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '12px',
          marginBottom: '20px'
        }}
      >
        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid var(--primary, #4F46E5)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            Available Services
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--primary, #4F46E5)', marginTop: '2px', lineHeight: '1.2' }}>
            6 <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Active Services</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '4px' }}>
            <i className="fa-solid fa-receipt me-1"></i> Registrar &amp; COE Gateways
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid var(--success, #10B981)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            Processed Requests
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '2px', lineHeight: '1.2' }}>
            {summary.processedRequests} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Issued</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--success, #10B981)', fontWeight: '700', marginTop: '4px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> Digitally Signed Documents
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid #06B6D4',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            Pending Grievances
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: '#06B6D4', marginTop: '2px', lineHeight: '1.2' }}>
            {summary.pendingTickets || 0} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>In Progress</span>
          </div>
          <div style={{ fontSize: '12px', color: '#0891B2', fontWeight: '700', marginTop: '4px' }}>
            <i className="fa-solid fa-shield-halved me-1"></i> Active Escalations
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid #10B981',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            Resolved Tickets
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '2px', lineHeight: '1.2' }}>
            {summary.resolvedTickets ?? 0} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Closed</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '600', marginTop: '4px' }}>
            <i className="fa-solid fa-check-double me-1"></i> Resolved Under SLA
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid var(--warning, #F59E0B)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            My details
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--warning, #F59E0B)', marginTop: '2px', lineHeight: '1.2' }}>
            {summary.studentProfile?.rollNumber || '—'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '4px' }}>
            {summary.studentProfile?.name || 'Student'} &bull; Sem {summary.studentProfile?.currentSemester || 1}
          </div>
        </div>
      </div>

      {/* Services Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
        {services.map((item, idx) => (
          <div
            key={idx}
            className="card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              border: '1px solid var(--border, var(--c-border))',
              borderRadius: '16px',
              padding: '18px',
              background: 'var(--card-bg, #FFFFFF)',
              boxShadow: '0 4px 14px rgba(0,0,0,0.03)',
              transition: 'transform 0.2s ease, box-shadow 0.2s ease'
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '14px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '12px',
                    background: item.iconBg,
                    color: item.iconColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '20px'
                  }}
                >
                  <i className={`fa-solid ${item.icon}`}></i>
                </div>
                <div>
                  <h3 style={{ fontFamily: "var(--font-sans)", fontSize: '14px', fontWeight: '700', margin: '0', color: 'var(--text-main, #0F172A)' }}>
                    {item.title}
                  </h3>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)' }}>{item.subtitle}</span>
                </div>
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-muted, #64748B)', lineHeight: '1.5', marginBottom: '20px' }}>
                {item.desc}
              </p>
            </div>
            <Link
              to={item.linkUrl}
              className="btn btn-outline"
              style={{
                width: '100%',
                textAlign: 'center',
                fontWeight: '700',
                borderColor: item.btnColor,
                color: item.btnColor,
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '10px 16px',
                borderRadius: '10px'
              }}
            >
              <span>{item.linkText}</span>
              <i className="fa-solid fa-arrow-right"></i>
            </Link>
          </div>
        ))}
      </div>

      {/* Digital Student ID Card Modal */}
      {showIdModal && (
        <div
          id="digitalIdBackdrop"
          onClick={(e) => {
            if (e.target.id === 'digitalIdBackdrop') setShowIdModal(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              width: 'min(460px, 100%)',
              background: 'var(--c-surface)',
              borderRadius: '20px',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              border: '1px solid rgba(255, 255, 255, 0.2)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* ID Card Header Banner */}
            <div
              style={{
                background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 50%, #4338CA 100%)',
                color: '#FFFFFF',
                padding: '20px 24px',
                position: 'relative'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(255, 255, 255, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                    <i className="fa-solid fa-graduation-cap"></i>
                  </div>
                  <div>
                    <div style={{ fontSize: '13.5px', fontWeight: '700', letterSpacing: '0.5px' }}>{digitalId?.collegeName || tenant?.name || 'Institution'}</div>
                    <div style={{ fontSize: '12px', opacity: 0.85 }}>Official Student Identity Card</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIdModal(false)}
                  style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '15px', cursor: 'pointer', padding: '4px' }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
                <span style={{ fontSize: '12px', background: 'rgba(16, 185, 129, 0.25)', color: '#34D399', padding: '3px 10px', borderRadius: '12px', fontWeight: '700', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  <i className="fa-solid fa-circle-check me-1"></i> {digitalId?.status || 'VERIFIED & ACTIVE'}
                </span>
                <span style={{ fontSize: '12px', color: '#E0E7FF', fontWeight: '600' }}>
                  AY {digitalId?.academicYear || '2026 - 2027'}
                </span>
              </div>
            </div>

            {/* ID Card Body */}
            <div style={{ padding: '18px' }}>
              <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', marginBottom: '20px' }}>
                {/* Photo Avatar */}
                <div
                  style={{
                    width: '90px',
                    height: '110px',
                    borderRadius: '12px',
                    border: '2px solid var(--c-border)',
                    background: 'linear-gradient(135deg, #EEF2FF, #E0E7FF)',
                    color: 'var(--c-brand)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: '700',
                    fontSize: '24px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                    flexShrink: 0
                  }}
                >
                  <i className="fa-solid fa-user-graduate"></i>
                  <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-brand)', marginTop: '4px' }}>PHOTO</span>
                </div>

                {/* Main Details */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)', margin: '0 0 2px' }}>
                    {digitalId?.name || summary.studentProfile?.name || 'Student'}
                  </h2>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-brand)', fontWeight: '700', marginBottom: '8px' }}>
                    ROLL NO: {digitalId?.rollNumber || summary.studentProfile?.rollNumber || '—'}
                  </div>

                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', lineHeight: '1.4' }}>
                    <div><strong>Program:</strong> {digitalId?.program || summary.studentProfile?.program || '—'}</div>
                    <div><strong>Cohort / Section:</strong> {digitalId?.cohort || 'Not set'} ({digitalId?.section || 'Not set'})</div>
                    <div><strong>Current Term:</strong> Semester {digitalId?.currentSemester || 1}</div>
                    <div><strong>Blood Group:</strong> {digitalId?.bloodGroup || 'O+ Positive'}</div>
                  </div>
                </div>
              </div>

              {/* Auxiliary Credentials Grid */}
              <div
                style={{
                  background: 'var(--c-surface-subtle)',
                  borderRadius: '12px',
                  padding: '12px 16px',
                  border: '1px solid var(--c-border)',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  fontSize: '12px',
                  marginBottom: '18px'
                }}
              >
                <div>
                  <span style={{ color: 'var(--c-text-muted)', display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Hostel Room</span>
                  <strong style={{ color: 'var(--c-text-strong)' }}>{digitalId?.hostelRoom || 'Not Allocated'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--c-text-muted)', display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Library Membership</span>
                  <strong style={{ color: 'var(--c-text-strong)' }}>{digitalId?.libraryMemberId || 'Not Issued'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--c-text-muted)', display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Transit Pass</span>
                  <strong style={{ color: 'var(--c-text-strong)' }}>{digitalId?.busPassId || 'Not Issued'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--c-text-muted)', display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Validity</span>
                  <strong style={{ color: 'var(--c-success-fg)' }}>
                    {digitalId?.validFrom && digitalId?.validTo
                      ? `${new Date(digitalId.validFrom).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' })} – ${new Date(digitalId.validTo).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' })}`
                      : '—'}
                  </strong>
                </div>
              </div>

              {/* Barcode & Security Stripe */}
              <div style={{ textAlign: 'center', padding: '12px', background: 'var(--c-surface-subtle)', borderRadius: '10px', border: '1px dashed var(--c-border)', marginBottom: '14px' }}>
                <div style={{ fontFamily: 'monospace', letterSpacing: '4px', fontWeight: '700', fontSize: '14px', color: 'var(--c-text)' }}>
                  {digitalId?.barcode || `*UNILMS-${digitalId?.rollNumber || summary.studentProfile?.rollNumber || 'STD'}*`}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '4px' }}>
                  <i className="fa-solid fa-qrcode me-1"></i> Scannable Digital Campus Pass &bull; {digitalId?.emergencyContact}
                </div>
              </div>

              {/* Authorized Signatory */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--c-surface-subtle)', borderRadius: '10px', border: '1px solid var(--c-border)', marginBottom: '18px' }}>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Authorized Signatory</div>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                    {digitalId?.registrarSignature || 'Academic Registrar'}
                  </div>
                </div>
                <div style={{ color: 'var(--c-success-fg)', fontSize: '15px' }}>
                  <i className="fa-solid fa-stamp" title="Digitally Verified Seal"></i>
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn btn-outline"
                  style={{ flex: 1, padding: '10px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <i className="fa-solid fa-print"></i> Print Pass
                </button>
                <button
                  type="button"
                  onClick={() => setShowIdModal(false)}
                  className="btn btn-primary"
                  style={{ flex: 1, padding: '10px', borderRadius: '10px', fontWeight: '700', fontSize: '13px' }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default LmsPortalSelfService;

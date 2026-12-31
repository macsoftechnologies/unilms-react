import '../lms/student-home.css';
import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../components';
import { facultyService } from '../../services/faculty.service';
import { leavesService } from '../../services/leaves.service';
import { notify, promptDialog } from '../../utils/notify';
import { filesService } from '../../services/files.service';
import apiClient from '../../services/api';
import { formatDate } from '../../utils/date';
import TeachingMethodsTile from '../../components/TeachingMethodsTile';

const OrgFacultyDashboard = () => {
  const navigate = useNavigate();
  const { confirm, ConfirmDialog } = useConfirmDialog();

  // Active persona: 'faculty' | 'class_teacher' | 'hod'
  const [activePersona, setActivePersona] = useState(() => {
    return localStorage.getItem('faculty_persona') || 'faculty';
  });

  const [loading, setLoading] = useState(false);
  const [defaulterStudents, setDefaulterStudents] = useState([]);
  const [sentAlerts, setSentAlerts] = useState({});
  const [alertBusyId, setAlertBusyId] = useState(null);
  const [alertToast, setAlertToast] = useState(null);
  const [cohortTotalStudents, setCohortTotalStudents] = useState(0);
  const [deptFacultyWorkload, setDeptFacultyWorkload] = useState([]);
  const [facultyAllocations, setFacultyAllocations] = useState([]);
  const [todaySchedule, setTodaySchedule] = useState([]);
  const [feedbackSummary, setFeedbackSummary] = useState(null);
  const [attendanceThreshold, setAttendanceThreshold] = useState(75);
  const [stats, setStats] = useState({
    totalAllocations: 0,
    totalSessions: 0,
    syllabusDeliveryPct: 0.0,
    pendingLeaves: 0,
    totalFaculty: 0,
    defaultersCount: 0,
  });

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const isHodView = activePersona === 'hod';
      const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const todayDay = WEEKDAYS[new Date().getDay()];
      const personaScope = isHodView ? 'hod' : activePersona === 'class_teacher' ? 'class_teacher' : 'faculty';
      const [defaulterRes, allocRes, statsRes, ttRes, rulesRes, fbRes] = await Promise.allSettled([
        facultyService.getCohortDefaulters('all', personaScope === 'faculty' ? undefined : personaScope),
        facultyService.getAllocations({ scope: personaScope }),
        facultyService.getStats(isHodView ? { scope: 'hod' } : undefined),
        facultyService.getTimetable({
          day: todayDay,
          scope: isHodView ? 'department' : activePersona === 'class_teacher' ? 'class_teacher' : undefined,
        }),
        facultyService.getAcademicRules(),
        apiClient.get('/faculty/feedback-summary'),
      ]);
      if (fbRes.status === 'fulfilled' && fbRes.value) {
        setFeedbackSummary(fbRes.value.data || fbRes.value);
      }
      if (rulesRes.status === 'fulfilled' && rulesRes.value) {
        const r = rulesRes.value.data || rulesRes.value;
        if (r?.attendanceThresholdPct) setAttendanceThreshold(Number(r.attendanceThresholdPct));
      }

      if (statsRes.status === 'fulfilled' && statsRes.value) {
        const s = statsRes.value.data || statsRes.value;
        setStats({
          totalAllocations: s.totalAllocations || 0,
          totalSessions: s.totalSessions || 0,
          syllabusDeliveryPct: Number(s.syllabusDeliveryPct) || 0.0,
          pendingLeaves: s.pendingLeaves || 0,
          totalFaculty: s.totalFaculty || 0,
          defaultersCount: s.defaultersCount || 0,
        });
      }

      if (allocRes.status === 'fulfilled' && Array.isArray(allocRes.value)) {
        setFacultyAllocations(allocRes.value);
      }

      if (ttRes.status === 'fulfilled' && Array.isArray(ttRes.value)) {
        setTodaySchedule(ttRes.value);
      }

      if (defaulterRes.status === 'fulfilled' && Array.isArray(defaulterRes.value)) {
        setCohortTotalStudents(defaulterRes.value.length);
        const defaulters = defaulterRes.value
          .filter((s) => s.isDefaulter)
          .map((s) => ({
            id: s.id,
            roll: s.roll_number,
            name: s.name,
            attendance: s.attendance_pct,
            hasParent: s.hasParent !== false,
          }));
        setDefaulterStudents(defaulters);
      }

      if (allocRes.status === 'fulfilled' && Array.isArray(allocRes.value)) {
        setDeptFacultyWorkload(
          allocRes.value.map((a) => ({
            id: a.id,
            name: a.staff ? `${a.staff.firstName} ${a.staff.lastName || ''}`.trim() : 'Not assigned',
            course: `${a.subject?.code || ''} - ${a.subject?.name || ''}`,
            batch:
              a.cohort?.name && a.section?.name
                ? `${a.cohort.name} • ${a.section.name}`
                : a.section?.name || a.cohortName || '',
            covered:
              a.syllabusProgressPct !== null && a.syllabusProgressPct !== undefined
                ? `${a.syllabusProgressPct}% syllabus · ${a.sessionsTaken || 0} sessions`
                : `${a.sessionsTaken || 0} sessions · no lesson plan`,
            color: 'var(--c-success-fg)',
          }))
        );
      }
    } catch (e) {
      console.error('Failed to load faculty dashboard metrics:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [activePersona]);

  // 30s Background Sync Polling
  useEffect(() => {
    const timer = setInterval(() => {
      loadDashboardData();
    }, 30000);
    return () => clearInterval(timer);
  }, [activePersona]);

  const {
    currentPage: defaulterPage,
    setCurrentPage: setDefaulterPage,
    pageSize: defaulterSize,
    setPageSize: setDefaulterSize,
    paginatedItems: paginatedDefaulters,
    totalItems: totalDefaulters
  } = useTablePagination(defaulterStudents, 5);

  const {
    currentPage: workloadPage,
    setCurrentPage: setWorkloadPage,
    pageSize: workloadSize,
    setPageSize: setWorkloadSize,
    paginatedItems: paginatedWorkload,
    totalItems: totalWorkload
  } = useTablePagination(deptFacultyWorkload, 5);

  const facultyName = localStorage.getItem('org_user_name') || '';
  const facultyEmail = localStorage.getItem('org_user_email') || '';

  // Dynamic Verified Faculty Privileges (Class Teacher, HOD)
  const [privileges, setPrivileges] = useState(() => {
    try {
      const cached = localStorage.getItem('unilms_privileges');
      if (cached) return JSON.parse(cached);
    } catch { }
    return {
      isFaculty: true,
      isClassTeacher: false,
      isHOD: false,
      designation: '',
      department: '',
      employeeCode: '',
      name: facultyName,
      assignedSections: []
    };
  });

  useEffect(() => {
    const fetchPrivs = async () => {
      try {
        const storedUser = localStorage.getItem('unilms_user');
        const parsed = storedUser ? JSON.parse(storedUser) : null;
        const res = await facultyService.getPrivileges({
          email: parsed?.email || facultyEmail,
          staffId: parsed?.id
        });
        const privData = (res && res.isFaculty !== undefined) ? res : (res?.data || res);
        if (privData && privData.isFaculty !== undefined) {
          setPrivileges(privData);
          localStorage.setItem('unilms_privileges', JSON.stringify(privData));
          const currentP = localStorage.getItem('faculty_persona') || 'faculty';
          if (currentP === 'hod' && !privData.isHOD) {
            setActivePersona('faculty');
            localStorage.setItem('faculty_persona', 'faculty');
          } else if (currentP === 'class_teacher' && !privData.isClassTeacher) {
            setActivePersona('faculty');
            localStorage.setItem('faculty_persona', 'faculty');
          }
        }
      } catch (err) {
        console.warn('Failed to load faculty privileges on dashboard:', err);
      }
    };
    fetchPrivs();
  }, [facultyEmail]);

  const handlePersonaChange = (persona) => {
    if (persona === 'class_teacher' && !privileges.isClassTeacher) return;
    if (persona === 'hod' && !privileges.isHOD) return;
    setActivePersona(persona);
    localStorage.setItem('faculty_persona', persona);
    window.dispatchEvent(new Event('faculty_persona_changed'));
  };

  useEffect(() => {
    const handleStorage = () => {
      const p = localStorage.getItem('faculty_persona');
      if (p && p !== activePersona) {
        setActivePersona(p);
      }
    };
    window.addEventListener('faculty_persona_changed', handleStorage);
    return () => window.removeEventListener('faculty_persona_changed', handleStorage);
  }, [activePersona]);

  // Leave approval states for Class Teacher persona
  const [leaveRequests, setLeaveRequests] = useState([]);

  // Student leave requests for the class teacher's own section(s) — from the server.
  const loadStudentLeaves = async () => {
    if (activePersona !== 'class_teacher') {
      setLeaveRequests([]);
      return;
    }
    try {
      const res = await facultyService.getStudentLeaves();
      const list = Array.isArray(res) ? res : res?.data || [];
      setLeaveRequests(
        list.map((l) => ({
          id: l.id,
          name: l.student ? `${l.student.firstName || ''} ${l.student.lastName || ''}`.trim() : '',
          roll: l.student?.rollNumber || '',
          type: l.sessions || l.leaveType || '',
          dates: `${formatDate(l.fromDate)} - ${formatDate(l.toDate)}`,
          reason: l.reason || '',
          attachmentFileId: l.attachmentFileId || l.attachmentFile?.id || null,
          attachmentName: l.attachmentFile?.originalName || null,
          status: String(l.status || 'pending').toLowerCase(),
        }))
      );
    } catch (err) {
      console.warn('Failed to load student leave requests:', err);
      setLeaveRequests([]);
    }
  };

  useEffect(() => {
    loadStudentLeaves();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePersona]);

  const handleLeaveAction = async (id, newStatus) => {
    const decision = newStatus === 'approved' ? 'Approved' : 'Rejected';
    const actionLabel = decision === 'Approved' ? 'Approve' : 'Decline';
    const ok = await confirm({
      title: `${actionLabel} Student Leave Request?`,
      message: `Are you sure you want to ${actionLabel.toLowerCase()} this student leave/OD request?`,
      confirmText: `${actionLabel} Request`,
      variant: decision === 'Approved' ? 'primary' : 'danger',
    });
    if (!ok) return;

    let rejectReason;
    if (decision === 'Rejected') {
      rejectReason = await promptDialog({
        title: 'Reject Leave Request',
        message: 'Enter rejection reason:',
        placeholder: 'Reason for rejection...',
        confirmText: 'Reject',
      });
      if (!rejectReason || !rejectReason.trim()) return;
    }
    try {
      await facultyService.decideStudentLeave(id, { decision, rejectReason: rejectReason?.trim() });
      await loadStudentLeaves();
    } catch (err) {
      notify(err?.response?.data?.message || err?.message || 'Failed to update the leave request.', 'error');
    }
  };

  return (
    <div className="faculty-workbench-container" style={{ padding: '4px 0 24px 0' }}>
      <ConfirmDialog />
      <TeachingMethodsTile mode="teacher" persona={activePersona} />
      {alertToast && (
        <div style={{ position: 'fixed', bottom: '20px', right: '24px', zIndex: 99999, background: alertToast.type === 'err' ? '#FEF2F2' : '#ECFDF5', color: alertToast.type === 'err' ? '#B91C1C' : '#047857', border: `1px solid ${alertToast.type === 'err' ? '#FECACA' : '#A7F3D0'}`, padding: '12px 18px', borderRadius: '10px', fontWeight: 700, fontSize: '13px', boxShadow: '0 10px 25px rgba(0,0,0,0.15)' }}>
          {alertToast.text}
        </div>
      )}
      <style>{`
        .persona-banner {
          background: linear-gradient(135deg, #1e1b4b 0%, #312e81 60%, #4338ca 100%);
          border-radius: 16px;
          padding: 18px 22px;
          color: #ffffff;
          margin-bottom: 20px;
          box-shadow: 0 10px 25px -8px rgba(79, 70, 229, 0.35);
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
          position: relative;
          overflow: hidden;
        }
        .persona-banner::before {
          content: '';
          position: absolute;
          inset: 0;
          background-image: radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px);
          background-size: 18px 18px;
          pointer-events: none;
        }
        .persona-switcher-wrapper {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 4px;
        }
        .persona-switcher-label {
          font-size: 12px;
          font-weight: 700;
          text-transform: uppercase;
          color: #e0e7ff;
          letter-spacing: 0.5px;
          text-align: right;
        }
        .persona-pill-group {
          display: inline-flex;
          background: rgba(255, 255, 255, 0.12);
          border: 1px solid rgba(255, 255, 255, 0.2);
          padding: 3px;
          border-radius: 12px;
          backdrop-filter: blur(8px);
          gap: 4px;
        }
        .persona-pill {
          padding: 6px 14px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
          color: #e0e7ff;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          background: transparent;
          border: none;
          transition: all 0.2s;
        }
        .persona-pill:hover {
          background: rgba(255, 255, 255, 0.15);
          color: #ffffff;
        }
        .persona-pill.active {
          background: var(--c-surface);
          color: #312e81;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        }
        .faculty-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
          margin-bottom: 18px;
        }
        @media (max-width: 1200px) {
          .faculty-kpi-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
          }
        }
        @media (max-width: 580px) {
          .faculty-kpi-grid {
            grid-template-columns: 1fr;
            gap: 10px;
          }
        }
        .faculty-metric-card {
          background: var(--card-bg, #ffffff);
          border: 1px solid var(--border-color, var(--c-border));
          border-radius: 12px;
          padding: 12px 14px;
          display: flex;
          align-items: center;
          gap: 12px;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.03);
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          position: relative;
          overflow: hidden;
          min-width: 0;
        }
        .faculty-metric-card:hover {
          transform: translateY(-2px);
          border-color: var(--c-border);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
        }
        .faculty-metric-icon {
          width: 38px;
          height: 38px;
          min-width: 38px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          flex-shrink: 0;
          transition: transform 0.2s ease;
        }
        .faculty-metric-card:hover .faculty-metric-icon {
          transform: scale(1.05);
        }
        .faculty-metric-info {
          display: flex;
          flex-direction: column;
          min-width: 0;
          flex: 1;
          overflow: hidden;
        }
        .faculty-metric-label {
          font-size: 12px;
          font-weight: 600;
          text-transform: none;
          letter-spacing: 0;
          color: var(--text-secondary, #64748b);
          margin-bottom: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .faculty-metric-value {
          font-size: 16px;
          font-weight: 800;
          line-height: 1.2;
          font-family: var(--font-sans);
          letter-spacing: -0.2px;
          color: var(--text-primary, #1e293b);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .faculty-metric-sub {
          font-size: 12px;
          font-weight: 600;
          margin-top: 2px;
          display: flex;
          align-items: center;
          gap: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .workbench-grid {
          display: grid;
          grid-template-columns: 1.7fr 1.3fr;
          gap: 24px;
        }
        @media (max-width: 1024px) {
          .workbench-grid {
            grid-template-columns: 1fr;
            gap: 20px;
          }
        }
        .subject-card {
          border: 1px solid var(--border-color, var(--c-border));
          border-radius: 14px;
          padding: 18px;
          background: var(--card-bg, #ffffff);
          transition: all 0.2s;
        }
        .subject-card:hover {
          border-color: var(--c-border);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.04);
        }
        .subject-header-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 8px;
          flex-wrap: wrap;
        }
        .subject-action-btns {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .tag-pill {
          font-size: 12px;
          font-weight: 600;
          padding: 3px 9px;
          border-radius: 12px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .schedule-item {
          padding: 14px 16px;
          border-radius: 12px;
          border: 1px solid var(--border-color, var(--c-border));
          background: var(--card-bg, #ffffff);
          margin-bottom: 10px;
          transition: all 0.2s;
        }
        .schedule-item:hover {
          border-color: var(--c-border);
          box-shadow: 0 3px 8px rgba(0,0,0,0.03);
        }
        .quick-links-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        @media (max-width: 768px) {
          .persona-banner {
            padding: 14px 14px !important;
            border-radius: 14px !important;
            margin-bottom: 16px !important;
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 12px !important;
          }
          .persona-banner h1 {
            font-size: 18px !important;
            margin-bottom: 4px !important;
          }
          .persona-banner-details {
            font-size: 12px !important;
            gap: 6px !important;
          }
          .persona-switcher-wrapper {
            width: 100% !important;
            align-items: flex-start !important;
          }
          .persona-switcher-label {
            text-align: left !important;
            font-size: 12px !important;
            margin-bottom: 4px !important;
          }
          .persona-pill-group {
            width: 100% !important;
            display: flex !important;
            gap: 4px !important;
            padding: 3px !important;
            box-sizing: border-box !important;
          }
          .persona-pill {
            flex: 1 !important;
            justify-content: center !important;
            padding: 6px 4px !important;
            font-size: 12px !important;
            text-align: center !important;
            gap: 4px !important;
            white-space: nowrap !important;
          }
          .workbench-grid {
            grid-template-columns: 1fr !important;
            gap: 16px !important;
          }
          .subject-card {
            padding: 12px 10px !important;
          }
          .subject-action-btns {
            width: 100% !important;
            margin-top: 4px !important;
          }
          .subject-action-btns .btn {
            flex: 1 !important;
            text-align: center !important;
            justify-content: center !important;
          }
        }
        @media (max-width: 480px) {
          .quick-links-grid {
            grid-template-columns: 1fr !important;
          }
          .faculty-workbench-container {
            padding-top: 0 !important;
          }
        }
      `}</style>

      {/* ======================================================== */}
      {/* TOP HERO & CONTEXTUAL ROLE / PERSONA SWITCHER            */}
      {/* ======================================================== */}
      <header className="sh-greet ui-rise" style={{ marginBottom: 16 }}>
        <div className="sh-avatar" aria-hidden="true">{String(privileges.name || facultyName || 'T').trim().charAt(0).toUpperCase()}</div>
        <div className="sh-greet-text">
          <h1>{(() => { const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' })); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; })()}, {String(privileges.name || facultyName || '').split(' ')[0]}</h1>
          <div className="sh-meta">
            <span className="sh-chip"><i className="fa-solid fa-graduation-cap" aria-hidden="true" /> {privileges.designation || 'Faculty'}</span>
            {privileges.department && <span className="sh-chip"><i className="fa-solid fa-building" aria-hidden="true" /> {privileges.department}</span>}
            {privileges.employeeCode && <span className="sh-chip"><i className="fa-solid fa-id-card" aria-hidden="true" /> {privileges.employeeCode}</span>}
            <span className="sh-chip sh-chip--good"><i className={`fa-solid ${activePersona === 'hod' ? 'fa-landmark' : activePersona === 'class_teacher' ? 'fa-users-rectangle' : 'fa-chalkboard-user'}`} aria-hidden="true" /> {activePersona === 'hod' ? 'Head of department view' : activePersona === 'class_teacher' ? 'Class teacher view' : 'Teacher view'}</span>
          </div>
        </div>
      </header>

      {/* ======================================================== */}
      {/* PERSONA 1: COURSE FACULTY WORKBENCH                      */}
      {/* ======================================================== */}
      {activePersona === 'faculty' && (
        <>
          {/* Faculty KPIs matching Reference Image 8 */}
          <div className="faculty-kpi-grid">
            {/* Card 1: ALLOCATED COURSES */}
            <div className="faculty-metric-card">
              <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
                <i className="fa-solid fa-book-bookmark"></i>
              </div>
              <div className="faculty-metric-info">
                <div className="faculty-metric-label">My subjects</div>
                <div className="faculty-metric-value">{stats.totalAllocations} Subjects</div>
                <div className="faculty-metric-sub" style={{ color: 'var(--c-brand)' }}>
                  <span>Teaching this semester</span>
                </div>
              </div>
            </div>

            {/* Card 2: CONDUCTED SESSIONS */}
            <div className="faculty-metric-card">
              <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
                <i className="fa-solid fa-clock"></i>
              </div>
              <div className="faculty-metric-info">
                <div className="faculty-metric-label">Classes taken</div>
                <div className="faculty-metric-value" style={{ color: 'var(--c-success-fg)' }}>{stats.totalSessions} Lectures</div>
                <div className="faculty-metric-sub" style={{ color: 'var(--text-muted, #64748b)' }}>
                  <span>Attendance marked</span>
                </div>
              </div>
            </div>

            {/* Card 3: TARGET COHORTS */}
            <div className="faculty-metric-card">
              <div className="faculty-metric-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB' }}>
                <i className="fa-solid fa-users"></i>
              </div>
              <div className="faculty-metric-info">
                <div className="faculty-metric-label">Sections</div>
                <div className="faculty-metric-value" style={{ color: '#2563EB' }}>
                  {stats.totalAllocations > 0 ? `${stats.totalAllocations} Sections` : 'None yet'}
                </div>
                <div className="faculty-metric-sub" style={{ color: 'var(--text-muted, #64748b)' }}>
                  <span>{stats.totalAllocations > 0 ? 'Assigned to you' : 'No sections assigned'}</span>
                </div>
              </div>
            </div>

            {/* Card 4: SYLLABUS DELIVERY */}
            <div className="faculty-metric-card">
              <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)' }}>
                <i className="fa-solid fa-award"></i>
              </div>
              <div className="faculty-metric-info">
                <div className="faculty-metric-label">Syllabus covered</div>
                <div className="faculty-metric-value" style={{ color: 'var(--c-warning-fg)' }}>{stats.syllabusDeliveryPct}%</div>
                <div className="faculty-metric-sub" style={{ color: stats.syllabusDeliveryPct > 0 ? '#059669' : 'var(--text-muted, #64748b)' }}>
                  {stats.syllabusDeliveryPct > 0 ? (
                    <><i className="fa-solid fa-circle-check"></i> <span>On track</span></>
                  ) : (
                    <span>Starts after first class</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Workbench Grid: Left subjects & evals, Right schedule & shortcuts */}
          <div className="workbench-grid">
            {/* Left Column */}
            <div>
              {/* Teaching Allocations Card */}
              <div className="card" style={{ borderRadius: '16px', marginBottom: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', borderBottom: '1px solid var(--border-color, var(--c-border))', paddingBottom: '14px' }}>
                  <div>
                    <h2 style={{ fontSize: '14px', fontWeight: '700', margin: '0', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--c-text-strong)' }}>
                      <i className="fa-solid fa-book-open" style={{ color: 'var(--c-brand)' }}></i> My subjects
                    </h2>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-muted, #64748b)', marginTop: '3px' }}>
                      Take attendance or add tasks for each subject.
                    </div>
                  </div>
                  <Link to="/unilms/faculty/subjects" className="btn btn-primary" style={{ fontSize: '12px', padding: '7px 16px', borderRadius: '10px', background: 'var(--c-brand)', color: '#fff', textDecoration: 'none', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    All Subjects <i className="fa-solid fa-arrow-right"></i>
                  </Link>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {facultyAllocations.length > 0 ? (
                    facultyAllocations.map((alloc) => (
                      <div key={alloc.id} className="subject-card" style={{ background: '#faf5ff', borderColor: '#e9d5ff' }}>
                        <div className="subject-header-row">
                          <div>
                            <span style={{ fontSize: '12px', fontWeight: '700', color: '#6b21a8', background: 'var(--c-brand-tint)', padding: '3px 8px', borderRadius: '6px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                              {alloc.subject?.code || 'COURSE'} &bull; {alloc.subject?.credits || 3.0} CREDITS
                            </span>
                            <h3 style={{ fontSize: '14px', fontWeight: '700', color: '#1f2937', margin: '8px 0 3px' }}>
                              {alloc.subject?.name || alloc.subject?.title || 'Academic Course'}
                            </h3>
                            <div style={{ fontSize: '12.5px', color: 'var(--text-muted, #64748b)' }}>
                              {alloc.cohortName || alloc.semester_name || 'Active Cohort'}
                            </div>
                          </div>
                          <div className="subject-action-btns">
                            <Link to="/unilms/faculty/attendance" className="btn btn-outline" style={{ fontSize: '12px', padding: '5px 12px', borderRadius: '8px', border: '1px solid #d1d5db', background: 'var(--c-surface)', color: 'var(--c-text)', textDecoration: 'none', fontWeight: '600' }} title="Mark Attendance">
                              <i className="fa-solid fa-clipboard-user me-1 text-primary"></i> Attendance
                            </Link>
                            <Link to="/unilms/faculty/assignments" className="btn btn-outline" style={{ fontSize: '12px', padding: '5px 12px', borderRadius: '8px', border: '1px solid #d1d5db', background: 'var(--c-surface)', color: 'var(--c-text)', textDecoration: 'none', fontWeight: '600' }} title="Assessments">
                              <i className="fa-solid fa-file-pen me-1 text-warning"></i> Tasks
                            </Link>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--text-muted, #64748b)', fontSize: '13px' }}>
                      <i className="fa-solid fa-book-open mb-2" style={{ fontSize: '28px', opacity: 0.35, display: 'block' }}></i>
                      No teaching courses allocated yet.
                    </div>
                  )}
                </div>
              </div>

              {/* Continuous Evaluation Card */}
              <div className="card" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--border-color, var(--c-border))', paddingBottom: '12px' }}>
                  <h2 style={{ fontSize: '14px', fontWeight: '700', margin: '0', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--c-text-strong)' }}>
                    <i className="fa-solid fa-list-check" style={{ color: '#f59e0b' }}></i> Marks and grading
                  </h2>
                  <Link to="/unilms/faculty/marks" style={{ fontSize: '12.5px', color: 'var(--c-brand)', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    Enter marks <i className="fa-solid fa-arrow-right"></i>
                  </Link>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ textAlign: 'center', padding: '24px 16px', background: 'var(--c-surface-subtle)', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
                    <div style={{ fontSize: '22px', color: 'var(--c-brand)', marginBottom: '8px' }}>
                      <i className="fa-solid fa-graduation-cap"></i>
                    </div>
                    <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--c-text-strong)', marginBottom: '4px' }}>
                      Enter and review marks
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-muted, #64748b)', maxWidth: '420px', margin: '0 auto 12px' }}>
                      Record test and assignment marks; outcome attainment updates automatically.
                    </div>
                    <Link to="/unilms/faculty/marks" className="btn btn-sm" style={{ background: 'var(--c-brand)', color: '#fff', padding: '6px 18px', borderRadius: '8px', fontWeight: '700', fontSize: '12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-pen-to-square"></i> Open marks entry
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column */}
            <div>
              {/* Today's Schedule Card */}
              <div className="card" style={{ borderRadius: '16px', marginBottom: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--border-color, var(--c-border))', paddingBottom: '12px' }}>
                  <h2 style={{ fontSize: '14px', fontWeight: '700', margin: '0', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--c-text-strong)' }}>
                    <i className="fa-solid fa-clock" style={{ color: '#0ea5e9' }}></i> Today's Schedule ({new Date().toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' })})
                  </h2>
                  <Link to="/unilms/faculty/timetable" style={{ fontSize: '12.5px', color: 'var(--c-brand)', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    Weekly Timetable <i className="fa-solid fa-arrow-right"></i>
                  </Link>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {todaySchedule.length > 0 ? (
                    todaySchedule.map((slot, idx) => (
                      <div key={slot.id || idx} className="schedule-item" style={{ background: 'var(--c-surface-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '700', color: 'var(--c-brand)' }}>
                          <span>Period {slot.periodNumber || (idx + 1)} ({slot.time || '10:00 AM - 11:00 AM'})</span>
                          <span style={{ color: 'var(--c-text-muted)', fontWeight: '600' }}><i className="fa-solid fa-location-dot me-1"></i> {slot.room || 'Classroom'}</span>
                        </div>
                        <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#1f2937', marginTop: '4px' }}>
                          {slot.subject_code ? `${slot.subject_code} - ${slot.subject_name}` : (slot.subject_name || 'Academic Course')}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed var(--c-border)' }}>
                          <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>{slot.cohort_name || 'Active Cohort'}</span>
                          <Link to="/unilms/faculty/attendance" className="btn btn-primary" style={{ fontSize: '12px', padding: '5px 12px', borderRadius: '8px', background: 'var(--c-brand)', color: '#ffffff', textDecoration: 'none', fontWeight: '600' }}>
                            <i className="fa-solid fa-clipboard-user me-1"></i> Mark Attendance
                          </Link>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted, #64748b)', fontSize: '12.5px' }}>
                      <i className="fa-solid fa-calendar-xmark mb-2" style={{ fontSize: '24px', opacity: 0.35, display: 'block' }}></i>
                      No lecture sessions scheduled for today.
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Links Card */}
              <div className="card" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '22px' }}>
                <h2 style={{ fontSize: '14px', fontWeight: '700', margin: '0 0 14px', borderBottom: '1px solid var(--border-color, var(--c-border))', paddingBottom: '12px', color: 'var(--c-text-strong)' }}>
                  <i className="fa-solid fa-bolt me-1" style={{ color: '#f59e0b' }}></i> Quick actions
                </h2>
                <div className="quick-links-grid">
                  <Link to="/unilms/faculty/attendance" className="btn btn-outline" style={{ fontSize: '12px', padding: '12px', justifyContent: 'flex-start', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', textDecoration: 'none', color: 'var(--c-text-strong)', fontWeight: '600', display: 'flex', alignItems: 'center' }}>
                    <i className="fa-solid fa-clipboard-user me-2" style={{ color: 'var(--c-success-fg)', fontSize: '15px' }}></i> Mark Attendance
                  </Link>
                  <Link to="/unilms/faculty/assignments" className="btn btn-outline" style={{ fontSize: '12px', padding: '12px', justifyContent: 'flex-start', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', textDecoration: 'none', color: 'var(--c-text-strong)', fontWeight: '600', display: 'flex', alignItems: 'center' }}>
                    <i className="fa-solid fa-plus-circle me-2" style={{ color: 'var(--c-brand)', fontSize: '15px' }}></i> New Assignment
                  </Link>
                  <Link to="/unilms/faculty/materials" className="btn btn-outline" style={{ fontSize: '12px', padding: '12px', justifyContent: 'flex-start', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', textDecoration: 'none', color: 'var(--c-text-strong)', fontWeight: '600', display: 'flex', alignItems: 'center' }}>
                    <i className="fa-solid fa-file-pdf me-2" style={{ color: 'var(--c-danger-fg)', fontSize: '15px' }}></i> Upload Lecture PDF
                  </Link>
                  <Link to="/unilms/faculty/co_po_matrix" className="btn btn-outline" style={{ fontSize: '12px', padding: '12px', justifyContent: 'flex-start', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', textDecoration: 'none', color: 'var(--c-text-strong)', fontWeight: '600', display: 'flex', alignItems: 'center' }}>
                    <i className="fa-solid fa-chart-line me-2" style={{ color: '#8b5cf6', fontSize: '15px' }}></i> CO-PO Mapping
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ======================================================== */}
      {/* PERSONA 2: CLASS TEACHER MONITOR                         */}
      {/* ======================================================== */}
      {activePersona === 'class_teacher' && (
        <>
          {/* Class Teacher KPIs matching Reference Image 9 */}
          <div className="faculty-kpi-grid">
            {/* Card 1: CLASS TEACHER SECTION */}
            <div className="faculty-metric-card">
              <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
                <i className="fa-solid fa-users"></i>
              </div>
              <div className="faculty-metric-info">
                <div className="faculty-metric-label">CLASS TEACHER SECTION</div>
                <div className="faculty-metric-value" style={{ fontSize: '14px' }}>
                  {privileges?.assignedSections && privileges.assignedSections.length > 0
                    ? privileges.assignedSections[0]
                    : 'BTECH-CSE (2026 - 2030 Batch) • Section A'}
                </div>
                <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
                  <span>{cohortTotalStudents} Enrolled Students</span>
                </div>
              </div>
            </div>

            {/* Card 2: CUMULATIVE ATTENDANCE */}
            <div className="faculty-metric-card">
              <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
                <i className="fa-solid fa-chart-pie"></i>
              </div>
              <div className="faculty-metric-info">
                <div className="faculty-metric-label">CUMULATIVE ATTENDANCE</div>
                <div className="faculty-metric-value" style={{ color: 'var(--c-brand)' }}>Active</div>
                <div className="faculty-metric-sub" style={{ color: 'var(--text-muted, #64748b)' }}>
                  <span>Batch Schedule Live</span>
                </div>
              </div>
            </div>

            {/* Card 3: DEFAULTERS WATCHLIST */}
            <div className="faculty-metric-card">
              <div className="faculty-metric-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--c-danger-fg)' }}>
                <i className="fa-solid fa-triangle-exclamation"></i>
              </div>
              <div className="faculty-metric-info">
                <div className="faculty-metric-label">DEFAULTERS WATCHLIST</div>
                <div className="faculty-metric-value" style={{ color: defaulterStudents.length > 0 ? '#EF4444' : '#10B981' }}>
                  {defaulterStudents.length} Students
                </div>
                <div className="faculty-metric-sub" style={{ color: defaulterStudents.length > 0 ? '#EF4444' : '#10B981' }}>
                  <span>{defaulterStudents.length > 0 ? `Below ${attendanceThreshold}% Exam Eligibility` : 'No Attendance Defaulters'}</span>
                </div>
              </div>
            </div>

            {/* Card 4: PENDING LEAVES & OD */}
            <div className="faculty-metric-card">
              <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)' }}>
                <i className="fa-solid fa-envelope-open-text"></i>
              </div>
              <div className="faculty-metric-info">
                <div className="faculty-metric-label">PENDING LEAVES &amp; OD</div>
                <div className="faculty-metric-value" style={{ color: 'var(--c-warning-fg)' }}>
                  {leaveRequests.filter(l => l.status === 'pending').length} Requests
                </div>
                <div className="faculty-metric-sub" style={{ color: 'var(--text-muted, #64748b)' }}>
                  <span>Awaiting Proctor Approval</span>
                </div>
              </div>
            </div>
          </div>

          <div className="workbench-grid">
            {/* Left: Defaulters */}
            <div>
              <div className="card" style={{ borderRadius: '16px', marginBottom: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--border-color, var(--c-border))', paddingBottom: '12px' }}>
                  <div>
                    <h2 style={{ fontSize: '14px', fontWeight: '700', margin: '0', color: 'var(--c-danger-fg)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-triangle-exclamation"></i> Cumulative Attendance Defaulters (&lt; {attendanceThreshold}%)
                    </h2>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>Aggregate attendance across {facultyAllocations.length || 0} allocated subject(s)</div>
                  </div>
                  <Link to="/unilms/faculty/class_teacher_monitor" className="btn btn-outline" style={{ fontSize: '12px', padding: '6px 14px', borderRadius: '8px', border: '1px solid #d1d5db', background: 'var(--c-surface)', textDecoration: 'none', color: 'var(--c-text)', fontWeight: '600' }}>
                    Detailed Cohort Monitor <i className="fa-solid fa-arrow-right ms-1"></i>
                  </Link>
                </div>

                <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                  <table style={{ width: '100%', minWidth: '480px', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)', color: 'var(--c-text-muted)', textAlign: 'left' }}>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Roll No</th>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Student Name</th>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Attendance</th>
                        <th style={{ padding: '10px 12px', fontWeight: '700', textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <TableSkeletonLoader columns={4} rows={defaulterSize || 3} />
                      ) : paginatedDefaulters.length === 0 ? (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: '18px', color: 'var(--text-muted)' }}>
                            No attendance defaulters found.
                          </td>
                        </tr>
                      ) : (
                        paginatedDefaulters.map(st => (
                          <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '12px', fontFamily: 'monospace', fontWeight: '700' }}>{st.roll}</td>
                            <td style={{ padding: '12px', fontWeight: '600' }}>{st.name}</td>
                            <td style={{ padding: '12px' }}>
                              <span style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', padding: '3px 8px', borderRadius: '12px', fontWeight: '700', fontSize: '12px' }}>{st.attendance}%</span>
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right' }}>
                              <button
                                type="button"
                                disabled={!st.hasParent || alertBusyId === st.id || Boolean(sentAlerts[st.id])}
                                title={!st.hasParent ? 'No parent linked to this student' : 'Send in-app attendance alert to linked parent'}
                                onClick={async () => {
                                  setAlertBusyId(st.id);
                                  try {
                                    await facultyService.sendAttendanceWarning(st.id);
                                    setSentAlerts(prev => ({ ...prev, [st.id]: true }));
                                    setAlertToast({ type: 'ok', text: `Parent alert sent for ${st.name}.` });
                                    setTimeout(() => setAlertToast(null), 3500);
                                  } catch (err) {
                                    setAlertToast({ type: 'err', text: err?.response?.data?.message || err?.message || 'Could not send parent alert.' });
                                    setTimeout(() => setAlertToast(null), 4500);
                                  } finally {
                                    setAlertBusyId(null);
                                  }
                                }}
                                id={`ct-alert-btn-${st.id}`}
                                style={{
                                  background: sentAlerts[st.id] ? '#DCFCE7' : !st.hasParent ? '#F1F5F9' : '#fee2e2',
                                  color: sentAlerts[st.id] ? '#166534' : !st.hasParent ? '#94A3B8' : '#b91c1c',
                                  border: `1px solid ${sentAlerts[st.id] ? '#86EFAC' : !st.hasParent ? '#CBD5E1' : '#fca5a5'}`,
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  fontSize: '12px',
                                  fontWeight: '600',
                                  cursor: !st.hasParent || sentAlerts[st.id] ? 'not-allowed' : 'pointer',
                                }}
                              >
                                <i className="fa-solid fa-bell me-1"></i>
                                {sentAlerts[st.id] ? 'Sent' : alertBusyId === st.id ? 'Sending...' : 'Send Parent Alert'}
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  <TablePagination
                    currentPage={defaulterPage}
                    totalItems={totalDefaulters}
                    pageSize={defaulterSize}
                    onPageChange={setDefaulterPage}
                    onPageSizeChange={setDefaulterSize}
                    itemName="defaulter students"
                  />
                </div>
              </div>
            </div>

            {/* Right: Leave requests & notes */}
            <div>
              <div className="card" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 14px', borderBottom: '1px solid var(--border-color, var(--c-border))', paddingBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '14px', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--c-text-strong)' }}>
                    <i className="fa-solid fa-envelope-open-text" style={{ color: '#f59e0b' }}></i> Leave / OD Approvals
                  </h2>
                  <Link to="/unilms/faculty/leaves" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-brand)', textDecoration: 'none' }}>
                    View All ({leaveRequests.filter((r) => r.status === 'approved').length} Approved)
                  </Link>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {leaveRequests.filter((r) => r.status === 'pending' || r.status === 'approved').length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px 16px', background: 'var(--c-surface-subtle)', borderRadius: '10px', border: '1px solid var(--c-border)', color: 'var(--c-text-muted)', fontSize: '13px' }}>
                      <i className="fa-solid fa-circle-check text-success me-1"></i> No pending or approved leave requests from class cohort.
                    </div>
                  ) : (
                    leaveRequests
                      .filter((r) => r.status === 'pending' || r.status === 'approved')
                      .slice(0, 6)
                      .map(req => (
                      <div key={req.id} style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--c-border)', background: req.status === 'approved' ? '#f0fdf4' : req.status === 'declined' ? '#fef2f2' : '#f8fafc' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <span style={{ fontWeight: '700', fontSize: '13px', color: 'var(--c-text-strong)' }}>{req.name} ({req.roll})</span>
                          <span style={{ fontSize: '12px', fontWeight: '700', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '2px 8px', borderRadius: '10px' }}>{req.type}</span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}><i className="fa-solid fa-calendar me-1"></i> {req.dates}</div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text)', marginTop: '4px' }}>{req.reason}</div>
                        {req.attachmentFileId && (
                          <button
                            type="button"
                            onClick={() => filesService.downloadFile(req.attachmentFileId, req.attachmentName || 'leave-document.pdf')}
                            style={{ marginTop: '6px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', border: 'none', borderRadius: '6px', padding: '3px 8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                          >
                            <i className="fa-solid fa-file-pdf me-1"></i>
                            {req.attachmentName || 'View PDF'}
                          </button>
                        )}

                        {req.status === 'pending' ? (
                          <div style={{ display: 'flex', gap: '8px', marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed var(--c-border)', flexWrap: 'wrap' }}>
                            <button type="button" onClick={() => handleLeaveAction(req.id, 'approved')} style={{ flex: 1, padding: '5px', background: '#059669', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}>
                              <i className="fa-solid fa-check me-1"></i> Approve
                            </button>
                            <button type="button" onClick={() => handleLeaveAction(req.id, 'declined')} style={{ flex: 1, padding: '5px', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #fca5a5', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}>
                              <i className="fa-solid fa-xmark me-1"></i> Decline
                            </button>
                          </div>
                        ) : (
                          <div style={{ marginTop: '8px', fontSize: '12px', fontWeight: '700', color: req.status === 'approved' ? '#15803d' : '#b91c1c' }}>
                            Status: {req.status === 'approved' ? '✓ Approved' : '✗ Rejected'}
                          </div>
                        )}
                      </div>
                    )))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ======================================================== */}
      {/* PERSONA 3: HOD DESK                                      */}
      {/* ======================================================== */}
      {activePersona === 'hod' && (
        <>
          {/* HOD KPIs matching Reference Image 7 */}
          <div className="faculty-kpi-grid">
            {/* Card 1: Department Faculty */}
            <div className="faculty-metric-card" style={{ borderLeft: '3.5px solid #0D9488' }}>
              <div className="faculty-metric-icon" style={{ background: 'rgba(13, 148, 136, 0.1)', color: '#0D9488' }}>
                <i className="fa-solid fa-users-gear"></i>
              </div>
              <div className="faculty-metric-info" style={{ width: '100%' }}>
                <div className="faculty-metric-label">DEPARTMENT FACULTY</div>
                <div className="faculty-metric-value" style={{ color: '#0D9488' }}>{stats.totalFaculty} Faculty</div>
                <div className="faculty-metric-sub" style={{ color: 'var(--text-muted, #64748b)' }}>
                  <span>{privileges.department || 'Unassigned Department'}</span>
                </div>
              </div>
            </div>

            {/* Card 2: NBA OBE Attainment */}
            <div className="faculty-metric-card" style={{ borderLeft: '3.5px solid #10B981' }}>
              <div className="faculty-metric-info" style={{ width: '100%' }}>
                <div className="faculty-metric-label">NBA OBE ATTAINMENT</div>
                <div className="faculty-metric-value">{deptFacultyWorkload.length > 0 ? 'Active' : '—'}</div>
                <div className="faculty-metric-sub" style={{ color: deptFacultyWorkload.length > 0 ? '#059669' : 'var(--text-muted, #64748b)' }}>
                  <i className="fa-solid fa-arrow-trend-up"></i>
                  <span>{deptFacultyWorkload.length > 0 ? 'Accreditation Framework Live' : 'Awaiting Faculty Allocation'}</span>
                </div>
              </div>
            </div>

            {/* Card 3: Active Courses */}
            <div className="faculty-metric-card" style={{ borderLeft: '3.5px solid #0284C7' }}>
              <div className="faculty-metric-info" style={{ width: '100%' }}>
                <div className="faculty-metric-label">ACTIVE COURSES</div>
                <div className="faculty-metric-value" style={{ color: '#0284C7' }}>{stats.totalAllocations} Subjects</div>
                <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
                  <i className="fa-solid fa-check"></i>
                  <span>{stats.totalAllocations > 0 ? 'Allocated' : 'No Allocated Subjects'}</span>
                </div>
              </div>
            </div>

            {/* Card 4: Lab Occupancy */}
            <div className="faculty-metric-card" style={{ borderLeft: '3.5px solid #F59E0B' }}>
              <div className="faculty-metric-info" style={{ width: '100%' }}>
                <div className="faculty-metric-label">LAB OCCUPANCY</div>
                <div className="faculty-metric-value" style={{ color: 'var(--c-warning-fg)' }}>—</div>
                <div className="faculty-metric-sub" style={{ color: 'var(--text-muted, #64748b)' }}>
                  <span>Practical / Lab Batches</span>
                </div>
              </div>
            </div>
          </div>

          <div className="workbench-grid">
            <div>
              <div className="card" style={{ borderRadius: '16px', marginBottom: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--border-color, var(--c-border))', paddingBottom: '12px' }}>
                  <h2 style={{ fontSize: '14px', fontWeight: '700', margin: '0', color: 'var(--c-text-strong)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fa-solid fa-network-wired" style={{ color: 'var(--c-brand)' }}></i> Department Workload &amp; Faculty Allocations
                  </h2>
                  <Link to="/unilms/faculty/allocations" className="btn btn-primary" style={{ fontSize: '12px', padding: '6px 14px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', textDecoration: 'none', fontWeight: '600' }}>
                    Manage Allocations <i className="fa-solid fa-arrow-right ms-1"></i>
                  </Link>
                </div>

                <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                  <table style={{ width: '100%', minWidth: '480px', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)', color: 'var(--c-text-muted)', textAlign: 'left' }}>
                        <th style={{ padding: '10px 12px' }}>Faculty Member</th>
                        <th style={{ padding: '10px 12px' }}>Course Assigned</th>
                        <th style={{ padding: '10px 12px' }}>Batch</th>
                        <th style={{ padding: '10px 12px' }}>Syllabus Covered</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <TableSkeletonLoader columns={4} rows={workloadSize || 3} />
                      ) : paginatedWorkload.length === 0 ? (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: '18px', color: 'var(--text-muted)' }}>
                            No faculty workloads found.
                          </td>
                        </tr>
                      ) : (
                        paginatedWorkload.map(fw => (
                          <tr key={fw.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '12px', fontWeight: '700' }}>{fw.name}</td>
                            <td style={{ padding: '12px' }}>{fw.course}</td>
                            <td style={{ padding: '12px' }}>{fw.batch}</td>
                            <td style={{ padding: '12px' }}>
                              <span style={{ color: fw.color, fontWeight: '700' }}>{fw.covered}</span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  <TablePagination
                    currentPage={workloadPage}
                    totalItems={totalWorkload}
                    pageSize={workloadSize}
                    onPageChange={setWorkloadPage}
                    onPageSizeChange={setWorkloadSize}
                    itemName="faculty workloads"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="card" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '22px' }}>
                <h2 style={{ fontSize: '14px', fontWeight: '700', margin: '0 0 14px', borderBottom: '1px solid var(--border-color, var(--c-border))', paddingBottom: '10px', color: 'var(--c-text-strong)' }}>
                  <i className="fa-solid fa-sliders me-1" style={{ color: 'var(--c-brand)' }}></i> HOD Executive Actions
                </h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <Link to="/unilms/faculty/allocations" style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface-subtle)', textDecoration: 'none', color: 'var(--c-text-strong)', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span><i className="fa-solid fa-user-tie me-2 text-primary"></i> Allocate Teaching Load</span>
                    <i className="fa-solid fa-chevron-right text-muted"></i>
                  </Link>
                  <Link to="/unilms/faculty/subjects" style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface-subtle)', textDecoration: 'none', color: 'var(--c-text-strong)', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span><i className="fa-solid fa-book me-2 text-primary"></i> Review Department Curricula</span>
                    <i className="fa-solid fa-chevron-right text-muted"></i>
                  </Link>
                  <Link to="/unilms/faculty/timetable" style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface-subtle)', textDecoration: 'none', color: 'var(--c-text-strong)', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span><i className="fa-solid fa-calendar-days me-2 text-primary"></i> Department Timetable Master</span>
                    <i className="fa-solid fa-chevron-right text-muted"></i>
                  </Link>
                  <Link to="/unilms/faculty/po_attainment" style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface-subtle)', textDecoration: 'none', color: 'var(--c-text-strong)', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span><i className="fa-solid fa-award me-2 text-primary"></i> NBA CO-PO Attainment Report</span>
                    <i className="fa-solid fa-chevron-right text-muted"></i>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {feedbackSummary && (
        <div className="card mt-4" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>
              <i className="fa-solid fa-star text-warning me-2"></i> Anonymous Student Feedback Summary
            </h4>
            <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-brand)' }}>
              Avg Rating: {feedbackSummary.averageRating || 0} / 5 ({feedbackSummary.totalResponses || 0} responses)
            </div>
          </div>
          {(feedbackSummary.subjects || []).length === 0 ? (
            <div className="text-muted small">No student feedback received yet.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
              {feedbackSummary.subjects.map((sub, idx) => (
                <div key={idx} style={{ padding: '12px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)' }}>
                  <div style={{ fontWeight: '700', fontSize: '13px' }}>{sub.subjectName}</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                    {sub.averageRating} / 5 ({sub.responses} response{sub.responses === 1 ? '' : 's'})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default OrgFacultyDashboard;

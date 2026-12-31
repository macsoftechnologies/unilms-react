import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, IndianDateInput, downloadTableExport, useTablePagination } from '../../components';
import { formatDate } from '../../utils/date';
import { facultyService } from '../../services/faculty.service';
import { studentsService } from '../../services/students.service';
import attendanceService from '../../services/attendance.service';
import { notify, confirmDialog, promptDialog } from '../../utils/notify';
import { teachingMethodsService } from '../../services/teachingMethods.service';
import { MethodChips, EvidencePicker, PeerPicker, SavedTeachingPanel, uploadEvidence, PEER_CODE } from '../../components/TeachingMethodFields';

const FacultyAttendance = () => {
  const [sessions, setSessions] = useState([]);
  const [allocations, setAllocations] = useState([]);

  const [allocationId, setAllocationId] = useState('');
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [periodNumber, setPeriodNumber] = useState('1');
  const [topicTaught, setTopicTaught] = useState('');
  // Teaching method (spec Phase 1): pre-selected from the lesson plan topic, else Lecture.
  const [tmEnabled, setTmEnabled] = useState(false);
  const [tmMethods, setTmMethods] = useState([]);
  const [tmCodes, setTmCodes] = useState(['LECTURE']);
  const [tmTouched, setTmTouched] = useState(false);
  const [tmNote, setTmNote] = useState('');
  const [tmFiles, setTmFiles] = useState([]);
  const [tmPeers, setTmPeers] = useState([]);
  const [lessonPlans, setLessonPlans] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Roll call modal state
  const [activeSessionForRoll, setActiveSessionForRoll] = useState(null);
  // Saved sessions open read-only; "Correct Attendance" turns on audited corrections.
  const [correctMode, setCorrectMode] = useState(false);
  const canEditRoll = Boolean(activeSessionForRoll?.isNew || correctMode);
  const [currentStudents, setCurrentStudents] = useState([]);
  const [rollSearch, setRollSearch] = useState('');

  // Session Attendance Report state (C9)
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportAllocId, setReportAllocId] = useState('');
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportExporting, setReportExporting] = useState(false);

  const allocLabel = (a) => {
    const sec = a.cohort?.name && a.section?.name ? `${a.cohort.name} • ${a.section.name}` : a.section?.name || a.cohortName || '';
    return `${a.subject?.code || ''} - ${a.subject?.name || ''}${sec ? ` (${sec})` : ''}`;
  };

  // Sessions: the server returns only what this user may see (own; HOD → department; class teacher → own sections).
  // Attendance can only be taken for the user's own subject + section allocations.
  const loadData = async () => {
    setLoading(true);
    try {
      const activePersona = localStorage.getItem('faculty_persona') || 'faculty';
      const sessionScope = activePersona === 'hod' ? 'hod' : activePersona === 'class_teacher' ? 'class_teacher' : undefined;
      const [sessRes, allocRes, tmRes, tmSetRes] = await Promise.allSettled([
        facultyService.getSessions(sessionScope ? { scope: sessionScope } : undefined),
        facultyService.getAllocations({ scope: 'faculty' }),
        teachingMethodsService.list(),
        teachingMethodsService.getSettings(),
      ]);
      if (tmRes.status === 'fulfilled' && Array.isArray(tmRes.value)) setTmMethods(tmRes.value);
      setTmEnabled(tmSetRes.status === 'fulfilled' ? tmSetRes.value?.enabled !== false : false);

      const sessList = sessRes.status === 'fulfilled' ? (Array.isArray(sessRes.value) ? sessRes.value : sessRes.value?.data || []) : [];
      setSessions(
        sessList.map((s) => ({
          id: s.id,
          date: new Date(s.sessionDate).toISOString().split('T')[0],
          period: s.periodNumber,
          cohort_name: s.cohortName,
          subject_code: s.subject?.code || '',
          subject_name: s.subject?.name || '',
          faculty_name: s.staff ? `${s.staff.firstName} ${s.staff.lastName || ''}`.trim() : '',
          topic_taught: s.topicTaught,
          methods_label: (s.teachingMethods || []).map((m) => m.name).join(', '),
          present: s.presentStudents,
          total: s.totalStudents,
          status: s.status,
        }))
      );

      const allocList = allocRes.status === 'fulfilled' ? (Array.isArray(allocRes.value) ? allocRes.value : allocRes.value?.data || []) : [];
      const usable = allocList.filter((a) => a.sectionId || a.electiveClassId);
      setAllocations(usable);
      if (usable.length > 0 && !usable.some((a) => a.id === allocationId)) {
        setAllocationId(usable[0].id);
      }
    } catch (err) {
      console.error('Error fetching attendance data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onPersona = () => loadData();
    window.addEventListener('faculty_persona_changed', onPersona);
    return () => window.removeEventListener('faculty_persona_changed', onPersona);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lesson plan topics of the chosen subject: picking one pre-selects its planned method.
  useEffect(() => {
    const alloc = allocations.find((a) => a.id === allocationId);
    if (!alloc?.subjectId || !tmEnabled) { setLessonPlans([]); return; }
    facultyService.getLessonPlans({ subjectId: alloc.subjectId })
      .then((res) => setLessonPlans(Array.isArray(res) ? res : res?.data || []))
      .catch(() => setLessonPlans([]));
  }, [allocationId, allocations, tmEnabled]);

  useEffect(() => {
    if (tmTouched) return;
    const plan = lessonPlans.find((p) => String(p.topicTitle || '').trim().toLowerCase() === topicTaught.trim().toLowerCase());
    const planned = (plan?.plannedMethodCodes || []).filter((c) => tmMethods.some((m) => m.code === c));
    const fallback = tmMethods.some((m) => m.code === 'LECTURE') ? ['LECTURE'] : [];
    setTmCodes(planned.length ? planned : fallback);
  }, [topicTaught, lessonPlans, tmMethods, tmTouched]);

  const resetTeachingFields = () => {
    setTmTouched(false);
    setTmNote('');
    setTmFiles([]);
    setTmPeers([]);
  };

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedSessions,
    totalItems,
  } = useTablePagination(sessions, 5);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    const alloc = allocations.find((a) => a.id === allocationId);
    if (!alloc) {
      showToast('No subject and section is allocated to you yet. Ask your HOD to allocate one.');
      return;
    }
    if (!topicTaught.trim()) {
      showToast('Enter the topic taught in this period.');
      return;
    }

    let roster;
    try {
      const res = await studentsService.getStudents({ sectionId: alloc.sectionId });
      roster = Array.isArray(res) ? res : res?.data || [];
    } catch (err) {
      showToast(err?.response?.data?.message || 'Could not load the students of this section.');
      return;
    }
    if (roster.length === 0) {
      showToast('No students are enrolled in this section yet.');
      return;
    }

    let onLeaveSet = new Set();
    try {
      const leaveRes = await facultyService.getStudentLeavesOnDate(sessionDate);
      const leaveRows = Array.isArray(leaveRes) ? leaveRes : (leaveRes?.data || []);
      onLeaveSet = new Set(leaveRows.map((r) => r.studentId));
    } catch {
      showToast('Could not check approved leaves for this date. Mark students on leave yourself.');
    }

    setCurrentStudents(
      roster.map((st) => ({
        id: st.id,
        roll: st.rollNumber,
        name: `${st.firstName} ${st.lastName || ''}`.trim(),
        status: onLeaveSet.has(st.id) ? 'On leave' : 'Present',
      }))
    );
    setActiveSessionForRoll({
      isNew: true,
      allocation_id: alloc.id,
      date: sessionDate,
      period: Number(periodNumber),
      cohort_name: alloc.cohort?.name && alloc.section?.name ? `${alloc.cohort.name} • ${alloc.section.name}` : alloc.section?.name || '',
      subject_code: alloc.subject?.code || '',
      subject_name: alloc.subject?.name || '',
      topic_taught: topicTaught.trim(),
    });
  };

  const statusLabel = (code) =>
    code === 'PRESENT' ? 'Present' : code === 'LATE' ? 'Late' : code === 'ON_LEAVE' ? 'On leave' : code === 'EXCUSED' ? 'Excused' : 'Absent';
  const statusCode = (label) => String(label || '').toUpperCase().replace(/\s+/g, '_');

  // Saved sessions open read-only: a recorded period cannot be overwritten from here.
  const handleOpenRollCall = async (session) => {
    try {
      const full = await facultyService.getSessionById(session.id);
      const rows = full?.attendances || full?.data?.attendances || [];
      setCurrentStudents(
        rows.map((a) => ({
          id: a.student?.id || a.studentId,
          recordId: a.id,
          roll: a.student?.rollNumber || '—',
          name: a.student ? `${a.student.firstName} ${a.student.lastName || ''}`.trim() : '',
          status: statusLabel(a.status),
          savedStatus: statusLabel(a.status),
        }))
      );
      setCorrectMode(false);
      setActiveSessionForRoll({ ...session, isNew: false });
    } catch (err) {
      showToast(err?.response?.data?.message || 'Could not open this session.');
    }
  };

  const handleStatusChange = (stId, status) => {
    if (!canEditRoll) return;
    setCurrentStudents((prev) => prev.map((s) => (s.id === stId ? { ...s, status } : s)));
  };

  const markAllStudents = (status) => {
    if (!canEditRoll) return;
    setCurrentStudents((prev) => prev.map((s) => (s.status === 'On leave' ? s : { ...s, status })));
  };

  const handleSaveCorrections = async () => {
    const changed = currentStudents.filter((st) => st.recordId && st.status !== st.savedStatus);
    if (changed.length === 0) {
      showToast('No changes to save.');
      return;
    }
    const reason = await promptDialog({
      title: 'Reason for Correction',
      message: `${changed.length} student(s) changed. The reason is recorded in the attendance audit trail.`,
      placeholder: 'e.g. Student was present, marked absent by mistake',
      confirmText: 'Save Corrections',
    });
    if (!reason || !reason.trim()) {
      if (reason !== null) showToast('A reason is required to correct attendance.');
      return;
    }
    setSaving(true);
    let done = 0;
    try {
      for (const st of changed) {
        await attendanceService.correctPeriod(st.recordId, { status: statusCode(st.status), reason: reason.trim() });
        done += 1;
      }
      showToast(`Attendance corrected for ${done} student(s).`);
      setCorrectMode(false);
      setActiveSessionForRoll(null);
      loadData();
    } catch (err) {
      showToast(err?.response?.data?.message || err.message || 'Could not save the correction.');
      if (done > 0) loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRollCall = async (e) => {
    e.preventDefault();
    if (correctMode && !activeSessionForRoll?.isNew) {
      if (!saving) await handleSaveCorrections();
      return;
    }
    if (!activeSessionForRoll?.isNew || saving) return;

    setSaving(true);
    try {
      const payload = {
        allocationId: activeSessionForRoll.allocation_id,
        sessionDate: activeSessionForRoll.date,
        periodNumber: activeSessionForRoll.period,
        topicTaught: activeSessionForRoll.topic_taught,
        attendances: currentStudents.map((st) => ({ studentId: st.id, status: statusCode(st.status) })),
        ...(tmEnabled
          ? {
              teachingMethodCodes: tmCodes,
              activityNote: tmNote.trim() || undefined,
              ...(tmCodes.includes(PEER_CODE) && tmPeers.length ? { peerTeacherStudentIds: tmPeers } : {}),
            }
          : {}),
      };
      const created = await facultyService.createSession(payload);
      let msg = `Attendance saved for ${activeSessionForRoll.subject_code}.`;
      // Evidence is uploaded after the class is saved, so a failed upload never loses the attendance.
      if (tmEnabled && tmFiles.length) {
        const sessionId = created?.id || created?.data?.id;
        try {
          const ids = await uploadEvidence(tmFiles);
          await teachingMethodsService.updateSessionTeaching(sessionId, { evidenceFileIds: ids });
        } catch {
          msg = 'Attendance saved; photo not uploaded, try again from the session page.';
          notify(msg, 'warning', 7000);
        }
      }
      showToast(msg);
      setActiveSessionForRoll(null);
      setTopicTaught('');
      resetTeachingFields();
      loadData();
    } catch (err) {
      showToast(err?.response?.data?.message || err.message || 'Failed to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  // Metrics
  const avgTurnout =
    sessions.length > 0
      ? (
          sessions.reduce((acc, s) => acc + (s.total > 0 ? (s.present / s.total) * 100 : 0), 0) /
          sessions.length
        ).toFixed(1)
      : '0.0';

  const handleDeleteSession = async (s) => {
    let reason = '';
    if ((s.total || 0) > 0) {
      const input = await promptDialog({
        title: 'Delete Marked Class Session',
        message: `This session (${s.subject_code} on ${formatDate(s.date)}) already has ${s.total} attendance record(s). Enter a reason to delete it (audited):`,
        placeholder: 'e.g. Entered under wrong period or date...',
        confirmText: 'Delete Session',
      });
      if (!input || !input.trim()) return;
      reason = input.trim();
    } else {
      const ok = await confirmDialog({
        title: 'Delete Class Session',
        message: `Delete empty class session for ${s.subject_code} on ${formatDate(s.date)}?`,
        confirmText: 'Delete',
        variant: 'danger',
      });
      if (!ok) return;
    }
    try {
      await facultyService.deleteSession(s.id, reason);
      showToast('Class session deleted.');
      await loadData();
    } catch (err) {
      notify(err?.response?.data?.message || err?.message || 'Failed to delete session.', 'error');
    }
  };

  const loadAttendanceReport = async (overrideAllocId) => {
    const targetId = overrideAllocId || reportAllocId || allocationId || allocations[0]?.id;
    const alloc = allocations.find((a) => a.id === targetId);
    if (!alloc) {
      notify('Select a subject and section allocation first.', 'warning');
      return;
    }
    if (!reportAllocId) setReportAllocId(alloc.id);
    setReportLoading(true);
    try {
      const data = await facultyService.getAttendanceReport({
        subjectId: alloc.subjectId,
        sectionId: alloc.sectionId,
        ...(reportFrom ? { from: reportFrom } : {}),
        ...(reportTo ? { to: reportTo } : {}),
      });
      setReportData(data);
    } catch (err) {
      notify(err?.response?.data?.message || err?.message || 'Failed to load attendance report.', 'error');
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <>
      <section className="view-section active">
        {toastMsg && (
          <div
            style={{
              background: '#10B981',
              color: '#fff',
              padding: '12px 18px',
              borderRadius: '10px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
              <i className="fa-solid fa-circle-check"></i>
              {toastMsg}
            </div>
            <button
              onClick={() => setToastMsg(null)}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        )}

        {/* Top Header Card */}
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '22px 26px',
            marginBottom: '22px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                minWidth: '46px',
                borderRadius: '12px',
                background: 'var(--c-brand)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)',
              }}
            >
              <i className="fa-solid fa-clipboard-user"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Attendance Tracker
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                Take attendance for your classes.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setShowReportModal(true);
                const initId = reportAllocId || allocationId || allocations[0]?.id || '';
                if (initId) loadAttendanceReport(initId);
              }}
              className="btn btn-outline"
              style={{
                background: 'var(--c-surface)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '10px',
                fontWeight: '700',
                fontSize: '13px',
                cursor: 'pointer',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
              }}
            >
              <i className="fa-solid fa-chart-pie" style={{ color: 'var(--c-brand)' }}></i>
              <span>View Reports</span>
            </button>
            <Link
              to="/unilms/faculty/dashboard"
              className="btn btn-outline"
              style={{
                background: 'var(--c-surface)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '10px',
                fontWeight: '700',
                fontSize: '13px',
                textDecoration: 'none',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
              }}
            >
              <i className="fa-solid fa-arrow-left"></i>
              <span>Workbench</span>
            </Link>
          </div>
        </div>

        <div className="faculty-kpi-grid">
          {/* Card 1: Total Sessions */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
              <i className="fa-solid fa-calendar-days"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Total Sessions</div>
              <div className="faculty-metric-value">{sessions.length} Recorded</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--c-brand)' }}>
                <span>Academic Semester Ledger</span>
              </div>
            </div>
          </div>

          {/* Card 2: Batch Attendance */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-chart-line"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Batch Attendance</div>
              <div className="faculty-metric-value" style={{ color: 'var(--c-success-fg)' }}>{avgTurnout}% Avg</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
                <i className="fa-solid fa-arrow-trend-up"></i>
                <span>Classroom Turnout</span>
              </div>
            </div>
          </div>

          {/* Card 3: Active Courses */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB' }}>
              <i className="fa-solid fa-book-open"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Active Courses</div>
              <div className="faculty-metric-value" style={{ color: '#2563EB' }}>{new Set(allocations.map((a) => a.subjectId)).size} Subjects</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
                <span>Allocated Teaching Load</span>
              </div>
            </div>
          </div>

          {/* Card 4: Enrolled Students */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)' }}>
              <i className="fa-solid fa-users"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Enrolled Roster</div>
              <div className="faculty-metric-value" style={{ color: 'var(--c-warning-fg)' }}>
                {(() => {
                  const selected = allocations.find((a) => a.id === allocationId);
                  if (selected) {
                    return `${Number(selected.section?._count?.students ?? selected.section?.currentEnrolled) || 0} Students`;
                  }
                  const total = Array.from(new Map(allocations.map((a) => [a.sectionId, Number(a.section?._count?.students ?? a.section?.currentEnrolled) || 0])).values()).reduce((sum, n) => sum + n, 0);
                  return `${total} Students`;
                })()}
              </div>
              <div className="faculty-metric-sub" style={{ color: 'var(--c-warning-fg)' }}>
                <i className="fa-solid fa-id-card"></i>
                <span>{allocations.find((a) => a.id === allocationId)?.section?.name || 'In your allocated sections'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="faculty-responsive-grid">
          {/* Create New Session Card */}
          <div style={{ minWidth: 0, maxWidth: '100%' }}>
            <div className="card" style={{ padding: '20px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' }}>
              <h2 style={{ marginTop: 0, fontSize: '14px', fontWeight: '700', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-calendar-plus" style={{ color: 'var(--c-brand)' }}></i> Create New Session
              </h2>
              <form onSubmit={handleCreateSession}>
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Subject &amp; Section *</label>
                  <select
                    className="form-control"
                    required
                    value={allocationId}
                    onChange={(e) => setAllocationId(e.target.value)}
                  >
                    {allocations.length > 0 ? (
                      allocations.map((a) => (
                        <option key={a.id} value={a.id}>
                          {allocLabel(a)}
                        </option>
                      ))
                    ) : (
                      <option value="">No subject allocated to you</option>
                    )}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Period *</label>
                  <select className="form-control" required value={periodNumber} onChange={(e) => setPeriodNumber(e.target.value)}>
                    {Array.from({ length: 7 }, (_, i) => String(i + 1)).map((p) => (
                      <option key={p} value={p}>
                        Period {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Session Date *</label>
                  <IndianDateInput
                    className="form-control"
                    required
                    value={sessionDate}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={(val) => setSessionDate(val)}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Topic Taught *</label>
                  <input
                    type="text"
                    required
                    className="form-control"
                    placeholder="e.g. Tree Traversal, Graph BFS..."
                    value={topicTaught}
                    list={tmEnabled && lessonPlans.length ? 'lesson-plan-topics' : undefined}
                    onChange={(e) => setTopicTaught(e.target.value)}
                  />
                  {tmEnabled && lessonPlans.length > 0 && (
                    <datalist id="lesson-plan-topics">
                      {lessonPlans.map((p) => <option key={p.id} value={p.topicTitle} />)}
                    </datalist>
                  )}
                </div>

                {tmEnabled && tmMethods.length > 0 && (
                  <div data-testid="tm-form" style={{ marginBottom: '20px', display: 'grid', gap: '10px' }}>
                    <div>
                      <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Teaching Method</label>
                      <MethodChips methods={tmMethods} value={tmCodes} onChange={(v) => { setTmTouched(true); setTmCodes(v); }} />
                    </div>
                    <div>
                      <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Activity Note <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span></label>
                      <textarea className="form-control" name="activityNote" rows={2} maxLength={1000} placeholder="e.g. 6 groups of 10; each solved one sorting problem and presented" value={tmNote} onChange={(e) => setTmNote(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Evidence <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional, up to 3 photos or files)</span></label>
                      <EvidencePicker files={tmFiles} onChange={setTmFiles} />
                    </div>
                    {tmCodes.includes(PEER_CODE) && <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>You can pick the students who taught on the next screen.</p>}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '12px 14px', fontWeight: '700', borderRadius: '10px', background: 'var(--c-brand)', border: 'none', color: '#fff', cursor: 'pointer', boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)', fontSize: '13px', whiteSpace: 'normal', lineHeight: '1.3', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <i className="fa-solid fa-clipboard-user"></i>
                  <span>Create Session &amp; Take Attendance</span>
                </button>
              </form>
            </div>
          </div>

          {/* Recent Sessions List */}
          <div style={{ minWidth: 0, maxWidth: '100%' }}>
            <div className="card" style={{ padding: '20px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
                <h2 style={{ margin: 0, fontSize: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-clock-rotate-left" style={{ color: 'var(--c-brand)' }}></i> Recent Class Sessions
                </h2>
                <span className="badge" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', fontWeight: '700', padding: '4px 10px', borderRadius: '6px' }}>
                  {sessions.length} Recorded
                </span>
              </div>

              <div className="table-responsive" style={{ width: '100%', maxWidth: '100%', minWidth: 0, border: '1px solid var(--border-color)', borderRadius: '10px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', display: 'block', boxSizing: 'border-box' }}>
                <table className="data-table" style={{ width: '100%', minWidth: '660px', margin: 0 }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                      <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Date</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Cohort</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Subject &amp; Topic</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Attendance</th>
                      <th style={{ textAlign: 'right', padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <TableSkeletonLoader columns={5} rows={pageSize || 5} />
                    ) : paginatedSessions.length === 0 ? (
                      <tr>
                        <td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                          No class sessions recorded yet. Create one using the form on the left.
                        </td>
                      </tr>
                    ) : (
                      paginatedSessions.map((s) => (
                        <tr key={s.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '14px 16px', fontWeight: '600' }}>{formatDate(s.date)}</td>
                          <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                            <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-brand)', background: 'rgba(99, 102, 241, 0.1)', padding: '3px 8px', borderRadius: '4px', whiteSpace: 'nowrap' }}>
                              {s.cohort_name}
                            </span>
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>
                              <span style={{ color: 'var(--c-brand)', marginRight: '6px' }}>{s.subject_code}</span>
                              {s.subject_name}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                              Topic: {s.topic_taught}
                              {s.methods_label && <><br /><i className="fa-solid fa-people-group me-1"></i>{s.methods_label}</>}
                            </div>
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ fontWeight: '700', color: 'var(--c-success-fg)', fontSize: '12.5px' }}>
                              {s.present}/{s.total} Present
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                              {s.total > 0 ? ((s.present / s.total) * 100).toFixed(1) : 0}% Turnout
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', padding: '14px 16px', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => { setRollSearch(''); handleOpenRollCall(s); }}
                                className="btn btn-primary"
                                style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '6px', background: 'var(--c-brand)', border: 'none', color: '#fff', cursor: 'pointer' }}
                              >
                                <i className="fa-solid fa-pen me-1"></i> Edit Roll
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSession(s)}
                                title="Delete Class Session"
                                style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '6px', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', cursor: 'pointer' }}
                              >
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <TablePagination
                  currentPage={currentPage}
                  totalItems={totalItems}
                  pageSize={pageSize}
                  onPageChange={setCurrentPage}
                  onPageSizeChange={setPageSize}
                  itemName="class sessions"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Modal for Roll Call */}
        {activeSessionForRoll && (
          <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.5)', zIndex: 1050, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '10px', boxSizing: 'border-box' }}>
            <div className="card" style={{ width: '100%', maxWidth: 'min(780px, calc(100vw - 20px))', maxHeight: '90vh', overflowY: 'auto', borderRadius: '16px', background: 'var(--card-bg, #fff)', padding: '18px 14px', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>
                    <i className="fa-solid fa-clipboard-user text-primary me-2"></i> Mark Attendance: {activeSessionForRoll.subject_code}
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                    Cohort: {activeSessionForRoll.cohort_name} &bull; Date: {formatDate(activeSessionForRoll.date)}
                  </p>
                </div>
                <button
                  onClick={() => setActiveSessionForRoll(null)}
                  style={{ background: 'none', border: 'none', fontSize: '15px', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                  Student Roll Call Ledger ({currentStudents.length} Students)
                </span>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Filter roll no or name..."
                    value={rollSearch}
                    onChange={(e) => setRollSearch(e.target.value)}
                    style={{ width: '190px', height: '30px', fontSize: '12px' }}
                  />
                  {canEditRoll && (<>
                  <button
                    type="button"
                    onClick={() => markAllStudents('Present')}
                    className="btn btn-outline"
                    style={{ fontSize: '12px', padding: '5px 12px', borderRadius: '6px' }}
                  >
                    All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => markAllStudents('Absent')}
                    className="btn btn-outline"
                    style={{ fontSize: '12px', padding: '5px 12px', borderRadius: '6px' }}
                  >
                    All Absent
                  </button>
                  </>)}
                </div>
              </div>

              {tmEnabled && activeSessionForRoll.isNew && tmCodes.includes(PEER_CODE) && (
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '6px' }}>Peer teachers: students who taught in this class</div>
                  <PeerPicker students={currentStudents} value={tmPeers} onChange={setTmPeers} />
                </div>
              )}
              {tmEnabled && !activeSessionForRoll.isNew && activeSessionForRoll.id && (
                <SavedTeachingPanel sessionId={activeSessionForRoll.id} methods={tmMethods} students={currentStudents} onSaved={() => loadData()} />
              )}

              <form onSubmit={handleSaveRollCall}>
                <div style={{ border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden', marginBottom: '20px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '10px 14px', fontSize: '12px', fontWeight: '700' }}>Roll No</th>
                        <th style={{ padding: '10px 14px', fontSize: '12px', fontWeight: '700' }}>Student Name</th>
                        <th style={{ padding: '10px 14px', fontSize: '12px', fontWeight: '700', textAlign: 'center' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentStudents.length === 0 ? (
                        <tr>
                          <td colSpan="3" style={{ textAlign: 'center', padding: '18px', color: 'var(--c-text-muted)' }}>
                            No students in this section.
                          </td>
                        </tr>
                      ) : (
                        currentStudents
                          .filter((st) => {
                            const q = rollSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              String(st.roll || '').toLowerCase().includes(q) ||
                              String(st.name || '').toLowerCase().includes(q)
                            );
                          })
                          .map((st) => (
                          <tr key={st.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '10px 14px', fontWeight: '600', fontSize: '13px' }}>{st.roll}</td>
                            <td style={{ padding: '10px 14px', fontSize: '13px' }}>{st.name}</td>
                            <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                              <div style={{ display: 'inline-flex', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                                {(st.status === 'On leave' ? ['On leave'] : ['Present', 'Late', 'Absent']).map((mode) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    disabled={saving || !canEditRoll}
                                    onClick={() => handleStatusChange(st.id, mode)}
                                    style={{
                                      border: 'none',
                                      padding: '6px 12px',
                                      fontSize: '12px',
                                      fontWeight: '700',
                                      cursor: canEditRoll ? 'pointer' : 'default',
                                      background:
                                        st.status === mode
                                          ? mode === 'Present'
                                            ? '#059669'
                                            : mode === 'Late'
                                            ? '#D97706'
                                            : mode === 'On leave'
                                            ? '#2563EB'
                                            : '#DC2626'
                                          : '#fff',
                                      color: st.status === mode ? '#fff' : 'var(--text-secondary)',
                                    }}
                                  >
                                    {mode}
                                  </button>
                                ))}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => { setCorrectMode(false); setActiveSessionForRoll(null); }}
                    className="btn btn-outline"
                    style={{ padding: '8px 16px', borderRadius: '8px', fontSize: '13px' }}
                  >
                    Cancel
                  </button>
                  {!activeSessionForRoll?.isNew && !correctMode && (
                    <button
                      type="button"
                      onClick={() => setCorrectMode(true)}
                      className="btn btn-primary"
                      style={{ padding: '8px 18px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', border: 'none', fontWeight: '700', fontSize: '13px' }}
                    >
                      <i className="fa-solid fa-pen me-1"></i> Correct Attendance
                    </button>
                  )}
                  {!activeSessionForRoll?.isNew && correctMode && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn btn-primary"
                      style={{ padding: '8px 18px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', border: 'none', fontWeight: '700', fontSize: '13px', cursor: saving ? 'not-allowed' : 'pointer' }}
                    >
                      {saving ? 'Saving…' : 'Save Corrections'}
                    </button>
                  )}
                  {activeSessionForRoll?.isNew && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn btn-primary"
                      style={{ padding: '8px 18px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', border: 'none', fontWeight: '700', fontSize: '13px', cursor: saving ? 'not-allowed' : 'pointer' }}
                    >
                      {saving ? 'Saving…' : 'Save Attendance'}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Session Attendance Report Modal (C9) */}
        {showReportModal && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 1055, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '14px' }}>
            <div className="card" style={{ width: '100%', maxWidth: '1100px', maxHeight: '90vh', overflowY: 'auto', borderRadius: '16px', background: 'var(--card-bg, #fff)', padding: '20px 22px', boxShadow: '0 20px 45px rgba(0,0,0,0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>Session Attendance Report (Students &times; Sessions)</h3>
                  <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>Matrix view across conducted periods with attendance percentage &amp; Excel/CSV export.</p>
                </div>
                <button type="button" onClick={() => setShowReportModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: 'var(--text-muted)' }}>&times;</button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-end', marginBottom: '16px', padding: '12px', background: 'var(--c-surface-subtle)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                <div style={{ flex: '1 1 240px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>Subject &amp; Section</label>
                  <select
                    className="form-control"
                    value={reportAllocId}
                    onChange={(e) => { setReportAllocId(e.target.value); loadAttendanceReport(e.target.value); }}
                  >
                    <option value="">-- Select Subject &amp; Section --</option>
                    {allocations.map((a) => (
                      <option key={a.id} value={a.id}>{allocLabel(a)}</option>
                    ))}
                  </select>
                </div>
                <div style={{ width: '150px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>From</label>
                  <IndianDateInput value={reportFrom} onChange={setReportFrom} placeholder="DD/MM/YYYY" />
                </div>
                <div style={{ width: '150px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>To</label>
                  <IndianDateInput value={reportTo} onChange={setReportTo} placeholder="DD/MM/YYYY" />
                </div>
                <button type="button" onClick={() => loadAttendanceReport()} className="btn btn-primary btn-sm" style={{ height: '36px' }}>
                  Load Grid
                </button>
                {reportData && (
                  <div style={{ display: 'inline-flex', gap: '6px', marginLeft: 'auto' }}>
                    {['xlsx', 'csv'].map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        disabled={reportExporting}
                        onClick={async () => {
                          const alloc = allocations.find((a) => a.id === reportAllocId);
                          if (!alloc) return;
                          try {
                            setReportExporting(true);
                            await downloadTableExport('/faculty/attendance/report/export', {
                              subjectId: alloc.subjectId,
                              sectionId: alloc.sectionId,
                              ...(reportFrom ? { from: reportFrom } : {}),
                              ...(reportTo ? { to: reportTo } : {}),
                              format: fmt,
                            }, `attendance_report.${fmt}`);
                          } finally {
                            setReportExporting(false);
                          }
                        }}
                        className="btn btn-outline btn-sm"
                        style={{ height: '36px' }}
                      >
                        <i className="fa-solid fa-download me-1"></i> {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {reportLoading ? (
                <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading attendance matrix...</div>
              ) : !reportData ? (
                <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>Select a subject &amp; section and click Load Grid.</div>
              ) : (
                <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px' }}>
                  <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                    <thead>
                      <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '10px 12px', textAlign: 'left', position: 'sticky', left: 0, background: 'var(--c-surface-subtle)' }}>Roll No</th>
                        <th style={{ padding: '10px 12px', textAlign: 'left' }}>Student</th>
                        {(reportData.sessions || []).map((s) => (
                          <th key={s.id} style={{ padding: '8px 10px', textAlign: 'center', whiteSpace: 'nowrap' }} title={s.topic || ''}>
                            <div>{s.dateLabel}</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>P{s.periodNumber}</div>
                          </th>
                        ))}
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Attended</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }} title="Raw session attendance % (OD cap applies to final hall-ticket eligibility)">Session %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(reportData.students || []).length === 0 ? (
                        <tr><td colSpan={(reportData.sessions?.length || 0) + 4} style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)' }}>No students found in this section.</td></tr>
                      ) : (
                        (reportData.students || []).map((r) => (
                          <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '8px 12px', fontWeight: '700', position: 'sticky', left: 0, background: 'var(--c-surface)' }}>{r.rollNumber}</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>{r.name}</td>
                            {(reportData.sessions || []).map((s) => {
                              const st = r.statuses[s.id] || '';
                              const short = st === 'PRESENT' ? 'P' : st === 'ABSENT' ? 'A' : st === 'LATE' ? 'L' : st === 'ON_DUTY' ? 'OD' : st === 'ON_LEAVE' ? 'LV' : '—';
                              const col = st === 'ABSENT' ? '#DC2626' : st ? '#059669' : '#94A3B8';
                              return (
                                <td key={s.id} style={{ padding: '8px 10px', textAlign: 'center', fontWeight: '700', color: col }}>{short}</td>
                              );
                            })}
                            <td style={{ padding: '8px 12px', textAlign: 'center' }}>{r.presentCount}/{r.totalCount}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: '700', color: (r.percentage ?? 100) < 75 ? '#DC2626' : '#059669' }}>
                              {r.percentage !== null ? `${r.percentage}%` : '—'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default FacultyAttendance;

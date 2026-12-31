import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../components';
import { facultyService } from '../../services/faculty.service';
import { attendanceService } from '../../services/attendance.service';
import { parentService } from '../../services/parent.service';

const OrgFacultyClassTeacherMonitor = () => {
  // Sections come from the class teacher's own allocations (HOD: department; admin: all) — server-scoped.
  const [sections, setSections] = useState([]);
  const [selectedSection, setSelectedSection] = useState('all');
  const [students, setStudents] = useState([]);
  const [threshold, setThreshold] = useState(null);
  const [alertSuccess, setAlertSuccess] = useState('');
  const [alertError, setAlertError] = useState('');
  const [sendingId, setSendingId] = useState(null);
  // F08-10: condonation recommendations sent from this desk.
  const [recs, setRecs] = useState([]);
  const { promptDialog, ConfirmDialog } = useConfirmDialog();
  const loadRecs = async () => {
    try {
      setRecs(await attendanceService.getCondonationRecommendations({ status: 'ALL' }));
    } catch {
      setRecs([]);
    }
  };
  useEffect(() => { loadRecs(); }, []);
  const recFor = (studentId) => recs.find((r) => r.studentId === studentId && (r.status === 'PENDING' || r.status === 'APPROVED'));
  const handleRecommend = async (student) => {
    const reason = await promptDialog({
      title: `Recommend condonation: ${student.name}`,
      message: `Attendance is ${student.attendance_pct}%. Give the reason (medical, family, sports etc.). The admin will see this when approving condonation.`,
      placeholder: 'e.g. Hospitalised 12/11 to 20/11, medical certificate submitted',
      confirmText: 'Send Recommendation',
      required: true,
    });
    if (!reason || !String(reason).trim()) return;
    try {
      await attendanceService.recommendCondonation({ studentId: student.id, reason: String(reason).trim() });
      setAlertSuccess(`Condonation recommended for ${student.name}. The admin will see it on the attendance approvals screen.`);
      setTimeout(() => setAlertSuccess(''), 5000);
      loadRecs();
    } catch (err) {
      setAlertError(err?.response?.data?.message || 'Could not send the recommendation.');
      setTimeout(() => setAlertError(''), 6000);
    }
  };
  const [loading, setLoading] = useState(true);

  const [defaulterSearch, setDefaulterSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  // Attendance correction (class teacher of the section, or HOD of the department)
  const [correctFor, setCorrectFor] = useState(null);
  const [periodRows, setPeriodRows] = useState([]);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [periodError, setPeriodError] = useState('');
  const [periodEdits, setPeriodEdits] = useState({});
  const [savingPeriodId, setSavingPeriodId] = useState(null);

  // Remark to parents (class teacher of the section, or HOD)
  const [remarkFor, setRemarkFor] = useState(null);
  const [remarkText, setRemarkText] = useState('');
  const [remarkCategory, setRemarkCategory] = useState('ACADEMIC');
  const [remarkError, setRemarkError] = useState('');
  const [remarkSaving, setRemarkSaving] = useState(false);

  const saveRemark = async () => {
    if (remarkText.trim().length < 3) {
      setRemarkError('Write the remark first.');
      return;
    }
    setRemarkSaving(true);
    setRemarkError('');
    try {
      await parentService.createRemark(remarkFor.id, { category: remarkCategory, remark: remarkText.trim() });
      setAlertSuccess(`Remark sent to the parents of ${remarkFor.name}.`);
      setRemarkFor(null);
      setRemarkText('');
    } catch (err) {
      setRemarkError(err?.response?.data?.message || err?.message || 'Could not send the remark.');
    } finally {
      setRemarkSaving(false);
    }
  };

  const openCorrection = async (student) => {
    setCorrectFor(student);
    setPeriodRows([]);
    setPeriodEdits({});
    setPeriodError('');
    setPeriodLoading(true);
    try {
      const rows = await attendanceService.getPeriods({ studentId: student.id });
      setPeriodRows(Array.isArray(rows) ? rows : rows?.data || []);
    } catch (err) {
      setPeriodError(err?.response?.data?.message || err?.message || 'Could not load attendance records.');
    } finally {
      setPeriodLoading(false);
    }
  };

  const savePeriodCorrection = async (row) => {
    const edit = periodEdits[row.id] || {};
    const status = edit.status || row.status;
    const reason = String(edit.reason || '').trim();
    if (status === row.status) {
      setPeriodError('Choose a different status to correct this class.');
      return;
    }
    if (!reason) {
      setPeriodError('A reason is required for every correction.');
      return;
    }
    setPeriodError('');
    setSavingPeriodId(row.id);
    try {
      const updated = await attendanceService.correctPeriod(row.id, { status, reason });
      setPeriodRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, ...(updated || {}), status } : r)));
      setPeriodEdits((prev) => ({ ...prev, [row.id]: {} }));
    } catch (err) {
      setPeriodError(err?.response?.data?.message || err?.message || 'Correction failed.');
    } finally {
      setSavingPeriodId(null);
    }
  };

  const privs = useMemo(() => {
    try {
      const cached = localStorage.getItem('unilms_privileges');
      return cached ? JSON.parse(cached) : {};
    } catch {
      return {};
    }
  }, []);
  const userRole = (localStorage.getItem('org_user_role') || localStorage.getItem('user_role') || '').toLowerCase();
  const persona = localStorage.getItem('faculty_persona') || 'faculty';
  const scope = persona === 'hod' ? 'hod' : 'class_teacher';

  const loadData = async () => {
    setLoading(true);
    try {
      const [allocRes, studentRes, rulesRes] = await Promise.allSettled([
        facultyService.getAllocations({ scope }),
        facultyService.getCohortDefaulters('all', scope, selectedSection === 'all' ? undefined : selectedSection),
        facultyService.getAcademicRules(),
      ]);

      const secMap = new Map();
      if (allocRes.status === 'fulfilled') {
        const list = Array.isArray(allocRes.value) ? allocRes.value : allocRes.value?.data || [];
        list.forEach((a) => {
          if (a.sectionId && !secMap.has(a.sectionId)) {
            secMap.set(a.sectionId, {
              id: a.sectionId,
              name: a.cohort?.name && a.section?.name ? `${a.cohort.name} • ${a.section.name}` : a.section?.name || '',
            });
          }
        });
      }
      if (studentRes.status === 'fulfilled') {
        const stuList = Array.isArray(studentRes.value) ? studentRes.value : studentRes.value?.data || [];
        setStudents(stuList);
        stuList.forEach((s) => {
          if (s.sectionId && !secMap.has(s.sectionId)) {
            secMap.set(s.sectionId, {
              id: s.sectionId,
              name: s.cohortName && s.sectionName ? `${s.cohortName} • ${s.sectionName}` : (s.sectionName || s.cohort || 'Section'),
            });
          }
        });
      } else {
        setStudents([]);
      }
      setSections(Array.from(secMap.values()));
      if (rulesRes.status === 'fulfilled' && rulesRes.value) {
        const r = rulesRes.value.data || rulesRes.value;
        if (r?.attendanceThresholdPct) setThreshold(Number(r.attendanceThresholdPct));
      }
    } catch (err) {
      console.error('Failed to load class teacher monitor metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSection]);

  const handleManualRefresh = () => {
    loadData();
  };

  const handleSendAlert = async (student) => {
    setSendingId(student.id);
    setAlertError('');
    try {
      const res = await facultyService.sendAttendanceWarning(student.id);
      const r = res?.data || res;
      setAlertSuccess(
        `Attendance warning sent to ${student.name}${r?.parents ? ` and ${r.parents} parent account(s)` : ''}.`
      );
      setTimeout(() => setAlertSuccess(''), 4000);
    } catch (err) {
      setAlertError(err?.response?.data?.message || err?.message || 'Could not send the warning.');
      setTimeout(() => setAlertError(''), 5000);
    } finally {
      setSendingId(null);
    }
  };

  const thresholdLabel = threshold ?? students[0]?.threshold_pct ?? '—';

  const defaultersList = useMemo(() => {
    return students.filter((s) => s.isDefaulter);
  }, [students]);

  const filteredDefaulters = useMemo(() => {
    const q = defaulterSearch.toLowerCase();
    if (!q) return defaultersList;
    return defaultersList.filter(
      (d) =>
        (d.roll_number && d.roll_number.toLowerCase().includes(q)) ||
        (d.name && d.name.toLowerCase().includes(q))
    );
  }, [defaulterSearch, defaultersList]);

  const defaultersPagination = useTablePagination(filteredDefaulters, 10);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        (s.roll_number && s.roll_number.toLowerCase().includes(q)) ||
        (s.name && s.name.toLowerCase().includes(q))
    );
  }, [studentSearch, students]);

  const studentsPagination = useTablePagination(filteredStudents, 10);

  const avgAttendance = useMemo(() => {
    const withData = students.filter((s) => s.attendance_pct !== null && s.attendance_pct !== undefined);
    if (withData.length === 0) return '—';
    const sum = withData.reduce((acc, s) => acc + Number(s.attendance_pct), 0);
    return (sum / withData.length).toFixed(1);
  }, [students]);

  return (
    <div className="container-fluid p-0">
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <div>
          <h2 className="fw-bold text-dark mb-1" style={{ fontSize: '20px' }}>
            My class
          </h2>
          <p className="text-muted mb-0" style={{ fontSize: '13px' }}>
            Attendance, marks and alerts for your class.
          </p>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            onClick={handleManualRefresh}
            className="btn btn-outline"
            title="Refresh Cohort Data"
            style={{
              borderRadius: '10px',
              padding: '8px 16px',
              fontSize: '13px',
              border: '1px solid #d1d5db',
              background: 'var(--c-surface)',
              textDecoration: 'none',
              color: 'var(--c-text)',
              fontWeight: '600',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <i className={`fa-solid fa-arrows-rotate ${loading ? 'fa-spin' : ''}`} style={{ color: 'var(--c-brand)' }}></i>
            <span>Refresh</span>
          </button>
          <Link
            to="/unilms/faculty/subjects"
            className="btn btn-outline"
            style={{
              borderRadius: '10px',
              padding: '8px 16px',
              fontSize: '13px',
              border: '1px solid #d1d5db',
              background: 'var(--c-surface)',
              textDecoration: 'none',
              color: 'var(--c-text)',
              fontWeight: '600',
            }}
          >
            <i className="fa-solid fa-arrow-left me-1"></i> Class Teacher Curriculum
          </Link>
          {(privs?.isHOD || userRole === 'admin' || userRole === 'campus_admin' || userRole === 'super_admin') && (
            <Link
              to={userRole === 'faculty' ? '/unilms/faculty/allocations' : '/unilms/org/academics/allocations'}
              className="btn btn-primary"
              style={{
                borderRadius: '10px',
                padding: '8px 16px',
                fontSize: '13px',
                background: 'var(--c-brand)',
                color: '#fff',
                textDecoration: 'none',
                fontWeight: '600',
              }}
            >
              Allocations
            </Link>
          )}
        </div>
      </div>

      {alertError && (
        <div style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #fecaca', padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', fontWeight: '600', fontSize: '13px' }}>
          <i className="fa-solid fa-circle-exclamation me-2"></i> {alertError}
        </div>
      )}
      {alertSuccess && (
        <div
          style={{
            padding: '12px 18px',
            background: 'var(--c-success-bg)',
            border: '1px solid #86efac',
            borderRadius: '10px',
            color: '#166534',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
            fontWeight: '600',
          }}
        >
          <i className="fa-solid fa-circle-check"></i> {alertSuccess}
        </div>
      )}

      {/* KPI Metric Cards */}
      <div className="faculty-kpi-grid">
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
            <i className="fa-solid fa-users"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Cohort Students</div>
            <div className="faculty-metric-value">{students.length} Enrolled</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-brand)' }}>
              <span>Live Database Roster</span>
            </div>
          </div>
        </div>

        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
            <i className="fa-solid fa-chart-line"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Avg Attendance</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-success-fg)' }}>{avgAttendance}% Overall</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-arrow-trend-up"></i>
              <span>Section Performance</span>
            </div>
          </div>
        </div>

        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--c-danger-fg)' }}>
            <i className="fa-solid fa-triangle-exclamation"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Defaulters Flagged</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-danger-fg)' }}>{defaultersList.length} Below {thresholdLabel}%</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-danger-fg)' }}>
              <i className="fa-solid fa-bell"></i>
              <span>Statutory Intervention</span>
            </div>
          </div>
        </div>

        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB' }}>
            <i className="fa-solid fa-bell"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Guardian Alerts</div>
            <div className="faculty-metric-value" style={{ color: '#2563EB' }}>Active</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
              <span>Direct Parent SMS / Email</span>
            </div>
          </div>
        </div>
        {students.some((s) => s.setupIssue === 'NO_ACTIVE_ACADEMIC_YEAR') && (
          <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1E40AF', fontSize: '12.5px', fontWeight: '600' }}>
            <i className="fa-solid fa-circle-info me-2"></i>
            Attendance will appear once the college sets an active academic year.
          </div>
        )}
      </div>

      {/* Cohort Selector Card */}
      <div className="card" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', padding: '20px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ minWidth: '280px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text)', marginBottom: '6px' }}>
              Select In-charge Cohort Section
            </label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', outline: 'none' }}
            >
              <option value="all">All my sections</option>
              {sections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <span style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #fca5a5', padding: '8px 16px', borderRadius: '20px', fontSize: '12.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <i className="fa-solid fa-triangle-exclamation"></i> {defaultersList.length} Defaulters (&lt; {thresholdLabel}% Attendance)
            </span>
            <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', border: '1px solid #c7d2fe', padding: '8px 16px', borderRadius: '20px', fontSize: '12.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <i className="fa-solid fa-graduation-cap"></i> {students.length} Total Students
            </span>
          </div>
        </div>
        {students.some((s) => s.setupIssue === 'NO_ACTIVE_ACADEMIC_YEAR') && (
          <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1E40AF', fontSize: '12.5px', fontWeight: '600' }}>
            <i className="fa-solid fa-circle-info me-2"></i>
            Attendance will appear once the college sets an active academic year.
          </div>
        )}
      </div>

      {/* Defaulter Table */}
      <div className="card" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid #fecaca', borderLeft: '4px solid #ef4444', padding: '22px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-danger-fg)', margin: '0 0 3px' }}>
              <i className="fa-solid fa-triangle-exclamation me-2"></i> Attendance Defaulters Requiring Intervention
            </h3>
            <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
              Students below the college attendance threshold of {thresholdLabel}%. Send an in-app warning to the student and their parents.
            </div>
          </div>
          <div style={{ position: 'relative', width: '240px' }}>
            <i className="fa-solid fa-search" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
            <input
              type="text"
              placeholder="Search defaulters..."
              value={defaulterSearch}
              onChange={(e) => setDefaulterSearch(e.target.value)}
              style={{ width: '100%', paddingLeft: '34px', paddingRight: '12px', height: '32px', fontSize: '12px', borderRadius: '8px', border: '1px solid var(--c-border)', outline: 'none' }}
            />
          </div>
        </div>

        <div className="table-responsive" style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ width: '100%', minWidth: '580px', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)', color: 'var(--c-text-muted)', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Roll Number</th>
                <th style={{ padding: '10px 14px' }}>Student Name</th>
                <th style={{ padding: '10px 14px' }}>Attendance %</th>
                <th style={{ padding: '10px 14px' }}>Sessions Attended</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Immediate Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={5} rows={defaultersPagination.pageSize || 5} />
              ) : defaultersPagination.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: '#166534', background: '#f0fdf4' }}>
                    <i className="fa-solid fa-circle-check" style={{ marginRight: '8px', fontSize: '16px' }}></i>
                    Zero attendance defaulters! All students with recorded attendance meet the {thresholdLabel}% threshold.
                  </td>
                </tr>
              ) : (
                defaultersPagination.paginatedItems.map((d) => (
                  <tr key={d.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{d.roll_number}</td>
                    <td style={{ padding: '12px 14px', fontWeight: '600' }}>{d.name}</td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', padding: '3px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>
                        {d.attendance_pct}%
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)' }}>
                      {d.present} of {d.total} Sessions
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => handleSendAlert(d)}
                        disabled={sendingId === d.id}
                        className="btn btn-outline"
                        style={{ border: '1px solid #fca5a5', color: 'var(--c-danger-fg)', background: 'var(--c-surface)', borderRadius: '6px', fontSize: '12px', padding: '5px 12px', fontWeight: '600', cursor: 'pointer' }}
                      >
                        <i className="fa-solid fa-paper-plane me-1"></i> {sendingId === d.id ? 'Sending…' : 'Send Warning'}
                      </button>
                      {recFor(d.id) ? (
                        <span title={`By ${recFor(d.id).by}: ${recFor(d.id).reason}`} style={{ marginLeft: '8px', fontSize: '12px', fontWeight: '700', padding: '4px 8px', borderRadius: '6px', background: recFor(d.id).status === 'APPROVED' ? '#DCFCE7' : '#FEF3C7', color: recFor(d.id).status === 'APPROVED' ? '#15803D' : '#B45309' }}>
                          {recFor(d.id).status === 'APPROVED' ? 'Condoned' : 'Condonation recommended'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRecommend(d)}
                          className="btn btn-outline"
                          style={{ marginLeft: '8px', border: '1px solid #c4b5fd', color: 'var(--c-brand)', background: 'var(--c-surface)', borderRadius: '6px', fontSize: '12px', padding: '5px 12px', fontWeight: '600', cursor: 'pointer' }}
                        >
                          <i className="fa-solid fa-hand-holding-medical me-1"></i> Recommend Condonation
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <TablePagination
            currentPage={defaultersPagination.currentPage}
            totalItems={defaultersPagination.totalItems}
            pageSize={defaultersPagination.pageSize}
            onPageChange={defaultersPagination.setCurrentPage}
            onPageSizeChange={defaultersPagination.setPageSize}
            itemName="defaulters"
          />
        </div>
      </div>

      {/* Fee Defaulters */}
      <div className="card" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid #FDE68A', borderLeft: '4px solid #F59E0B', padding: '22px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-warning-fg)', margin: '0 0 3px' }}>
              <i className="fa-solid fa-indian-rupee-sign me-2"></i> Fee Defaulters ({students.filter((s) => s.isFeeDefaulter).length})
            </h3>
            <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
              Students in this section with pending fee invoice balances.
            </div>
          </div>
        </div>
        <div className="table-responsive">
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-warning-bg)', borderBottom: '2px solid #FDE68A', color: 'var(--c-warning-fg)', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Roll Number</th>
                <th style={{ padding: '10px 14px' }}>Student Name</th>
                <th style={{ padding: '10px 14px' }}>Pending Dues</th>
              </tr>
            </thead>
            <tbody>
              {students.filter((s) => s.isFeeDefaulter).length === 0 ? (
                <tr>
                  <td colSpan="3" style={{ textAlign: 'center', padding: '20px', color: '#166534', background: '#f0fdf4' }}>
                    Zero fee defaulters in this section.
                  </td>
                </tr>
              ) : (
                students.filter((s) => s.isFeeDefaulter).map((s) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 14px', fontWeight: '700' }}>{s.roll_number}</td>
                    <td style={{ padding: '10px 14px', fontWeight: '600' }}>{s.name}</td>
                    <td style={{ padding: '10px 14px', fontWeight: '700', color: 'var(--c-danger-fg)' }}>
                      ₹{Number(s.pendingFeeAmount || 0).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cohort Student Master Roster */}
      <div className="card" style={{ borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', padding: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', margin: '0 0 3px' }}>
              <i className="fa-solid fa-graduation-cap me-2" style={{ color: 'var(--c-brand)' }}></i> Cohort Student Performance Roster
            </h3>
            <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
              Comprehensive student roster with period attendance and continuous internal marks.
            </div>
          </div>
          <div style={{ position: 'relative', width: '240px' }}>
            <i className="fa-solid fa-search" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
            <input
              type="text"
              placeholder="Search students..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              style={{ width: '100%', paddingLeft: '34px', paddingRight: '12px', height: '32px', fontSize: '12px', borderRadius: '8px', border: '1px solid var(--c-border)', outline: 'none' }}
            />
          </div>
        </div>

        <div className="table-responsive" style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ width: '100%', minWidth: '600px', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)', color: 'var(--c-text-muted)', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Roll Number</th>
                <th style={{ padding: '10px 14px' }}>Student Name</th>
                <th style={{ padding: '10px 14px' }}>Attendance</th>
                <th style={{ padding: '10px 14px' }}>Evaluations Recorded</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={5} rows={studentsPagination.pageSize || 5} />
              ) : studentsPagination.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: 'var(--c-text-muted)' }}>
                    No students registered in this cohort section yet.
                  </td>
                </tr>
              ) : (
                studentsPagination.paginatedItems.map((st) => (
                  <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{st.roll_number}</td>
                    <td style={{ padding: '12px 14px', fontWeight: '600' }}>{st.name}</td>
                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          background: st.attendance_pct === null ? '#f1f5f9' : st.isDefaulter ? '#fee2e2' : '#dcfce7',
                          color: st.attendance_pct === null ? '#64748b' : st.isDefaulter ? '#dc2626' : '#166534',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontWeight: '700',
                          fontSize: '12px',
                        }}
                      >
                        {st.attendance_pct === null ? 'No data' : `${st.attendance_pct}%`}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
                      {Object.keys(st.scores || {}).length > 0 ? (
                        Object.entries(st.scores).map(([k, v]) => (
                          <span key={k} style={{ marginRight: '8px', background: 'var(--c-surface-subtle)', padding: '2px 6px', borderRadius: '4px' }}>
                            {k}: <strong>{v}</strong>
                          </span>
                        ))
                      ) : (
                        <span>No CIA tests posted</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <Link
                        to={`/unilms/faculty/marks?student_id=${st.id}${st.section_id ? `&section_id=${st.section_id}` : ''}`}
                        style={{
                          textDecoration: 'none',
                          color: 'var(--c-brand)',
                          fontSize: '12px',
                          fontWeight: '700',
                          background: 'var(--c-brand-tint)',
                          padding: '5px 10px',
                          borderRadius: '6px',
                        }}
                      >
                        Marks View
                      </Link>
                      <button
                        type="button"
                        onClick={() => openCorrection(st)}
                        style={{
                          marginLeft: '8px',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--c-warning-fg)',
                          fontSize: '12px',
                          fontWeight: '700',
                          background: 'var(--c-warning-bg)',
                          padding: '5px 10px',
                          borderRadius: '6px',
                        }}
                      >
                        Correct Attendance
                      </button>
                      <button
                        type="button"
                        onClick={() => { setRemarkFor(st); setRemarkText(''); setRemarkCategory('ACADEMIC'); setRemarkError(''); }}
                        style={{ marginLeft: '8px', border: 'none', cursor: 'pointer', color: '#0369a1', fontSize: '12px', fontWeight: '700', background: 'var(--c-info-bg)', padding: '5px 10px', borderRadius: '6px' }}
                      >
                        Remark to Parent
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <TablePagination
            currentPage={studentsPagination.currentPage}
            totalItems={studentsPagination.totalItems}
            pageSize={studentsPagination.pageSize}
            onPageChange={studentsPagination.setCurrentPage}
            onPageSizeChange={studentsPagination.setPageSize}
            itemName="students"
          />
        </div>
      </div>
      {remarkFor && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}
          onClick={() => setRemarkFor(null)}
        >
          <div style={{ background: 'var(--c-surface)', borderRadius: '14px', width: '100%', maxWidth: '520px', padding: '20px' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: 700 }}>Remark to parent · {remarkFor.roll_number} {remarkFor.name}</h3>
            <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--c-text-muted)' }}>Parents see this in their portal and get an in-app notice.</p>
            {remarkError && (
              <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '10px 12px', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>{remarkError}</div>
            )}
            <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>Category</label>
            <select className="form-control" value={remarkCategory} onChange={(e) => setRemarkCategory(e.target.value)} style={{ marginBottom: '12px' }}>
              <option value="ACADEMIC">Academic</option>
              <option value="ATTENDANCE">Attendance</option>
              <option value="DISCIPLINE">Discipline</option>
              <option value="COMMENDATION">Commendation</option>
            </select>
            <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>Remark</label>
            <textarea className="form-control" rows={4} value={remarkText} onChange={(e) => setRemarkText(e.target.value)} maxLength={2000} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setRemarkFor(null)}>Cancel</button>
              <button type="button" className="btn btn-primary btn-sm" disabled={remarkSaving} onClick={saveRemark}>
                {remarkSaving ? 'Sending…' : 'Send remark'}
              </button>
            </div>
          </div>
        </div>
      )}
      {correctFor && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}
          onClick={() => setCorrectFor(null)}
        >
          <div
            style={{ background: 'var(--c-surface)', borderRadius: '14px', width: '100%', maxWidth: '820px', maxHeight: '85vh', overflowY: 'auto', padding: '20px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>
                Correct attendance · {correctFor.roll_number} {correctFor.name}
              </h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setCorrectFor(null)}>Close</button>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
              Only the class teacher of the section or the HOD can correct a class. Every correction needs a reason and is kept in the audit log.
            </p>
            {periodError && (
              <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '10px 12px', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>
                {periodError}
              </div>
            )}
            {periodLoading ? (
              <div style={{ padding: '20px', color: 'var(--c-text-muted)' }}>Loading classes…</div>
            ) : periodRows.length === 0 ? (
              <div style={{ padding: '20px', color: 'var(--c-text-muted)' }}>No recorded classes for this student yet.</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', textAlign: 'left' }}>
                    <th style={{ padding: '8px' }}>Date</th>
                    <th style={{ padding: '8px' }}>Subject</th>
                    <th style={{ padding: '8px' }}>Period</th>
                    <th style={{ padding: '8px' }}>Status</th>
                    <th style={{ padding: '8px' }}>Reason</th>
                    <th style={{ padding: '8px' }} />
                  </tr>
                </thead>
                <tbody>
                  {periodRows.map((row) => {
                    const edit = periodEdits[row.id] || {};
                    return (
                      <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px' }}>{row.session?.sessionDate ? new Date(row.session.sessionDate).toLocaleDateString('en-IN') : '—'}</td>
                        <td style={{ padding: '8px' }}>{row.session?.subject?.code || row.session?.subject?.name || '—'}</td>
                        <td style={{ padding: '8px' }}>P{row.session?.periodNumber ?? '—'}</td>
                        <td style={{ padding: '8px' }}>
                          <select
                            className="form-control"
                            value={edit.status || row.status}
                            onChange={(e) => setPeriodEdits((prev) => ({ ...prev, [row.id]: { ...edit, status: e.target.value } }))}
                          >
                            {['PRESENT', 'ABSENT', 'LATE', 'ON_LEAVE', 'ON_DUTY'].map((s) => (
                              <option key={s} value={s}>{s.replace('_', ' ')}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '8px' }}>
                          <input
                            className="form-control"
                            placeholder="Why is this being corrected?"
                            value={edit.reason || ''}
                            onChange={(e) => setPeriodEdits((prev) => ({ ...prev, [row.id]: { ...edit, reason: e.target.value } }))}
                          />
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={savingPeriodId === row.id}
                            onClick={() => savePeriodCorrection(row)}
                          >
                            {savingPeriodId === row.id ? 'Saving…' : 'Save'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog />
    </div>
  );
};

export default OrgFacultyClassTeacherMonitor;

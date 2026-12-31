import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog, IndianDateInput } from '../../../components';
import { usePagedList } from '../../../hooks/usePagedList';
import attendanceService from '../../../services/attendance.service';
import academicsService from '../../../services/academics.service';
import { formatDate } from '../../../utils/date';

const OrgAttendanceIndex = () => {
  const navigate = useNavigate();
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [cohorts, setCohorts] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [telemetry, setTelemetry] = useState({ totalRecords: 0, presentCount: 0, absentCount: 0, lateCount: 0, attendanceRate: 0 });
  const [exporting, setExporting] = useState(false);

  const [cohort, setCohort] = useState('');
  const [subject, setSubject] = useState('');
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().split('T')[0]);
  const [metaLoading, setMetaLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);

  const {
    items: paginatedItems,
    total: totalItems,
    page: currentPage,
    pageSize,
    filters,
    counts,
    loading: recordsLoading,
    setPage: setCurrentPage,
    setPageSize,
    setFilters,
    resetFilters,
    reload: reloadRecords,
  } = usePagedList({
    fetcher: (params) => attendanceService.getRecords({ date: sessionDate, ...params }),
    defaultPageSize: 25,
    defaultSort: 'date:desc',
    withCounts: true,
  });
  const loading = metaLoading || recordsLoading;

  const fetchMetadata = async () => {
    try {
      setMetaLoading(true);
      const [cohortsData, subjectsData, progsData, secsData] = await Promise.all([
        academicsService.getCohorts(),
        academicsService.getSubjects(),
        academicsService.getPrograms().catch(() => []),
        academicsService.getSections().catch(() => []),
      ]);
      setCohorts(Array.isArray(cohortsData) ? cohortsData : []);
      setSubjects(Array.isArray(subjectsData) ? subjectsData : []);
      setPrograms(Array.isArray(progsData) ? progsData : []);
      setSections(Array.isArray(secsData) ? secsData : []);
      if (Array.isArray(cohortsData) && cohortsData.length > 0) setCohort(cohortsData[0].id);
      if (Array.isArray(subjectsData) && subjectsData.length > 0) setSubject(subjectsData[0].id);
    } catch (err) {
      console.error('Fetch attendance metadata error:', err);
    } finally {
      setMetaLoading(false);
    }
  };

  const pollTelemetryAndRecords = useCallback(async () => {
    try {
      const summary = await attendanceService.getSummary(sessionDate);
      if (summary) setTelemetry(summary);
      reloadRecords();
    } catch (err) {
      console.warn('Attendance telemetry poll error:', err.message);
    }
  }, [sessionDate, reloadRecords]);

  useEffect(() => {
    fetchMetadata();
  }, []);

  // Smart Polling Interval (every 12 seconds for live classroom sync, paused when tab hidden)
  useEffect(() => {
    pollTelemetryAndRecords();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        pollTelemetryAndRecords();
      }
    }, 12000);
    return () => clearInterval(interval);
  }, [pollTelemetryAndRecords]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!cohort || !subject) {
      showToast('Please select a Cohort and Subject.');
      return;
    }
    const cohortObj = cohorts.find(c => c.id === cohort);
    const subObj = subjects.find(s => s.id === subject);

    const confirmed = await confirm({
      title: 'Confirm Open Roll Call Register',
      message: `Open attendance register for ${subObj ? `${subObj.code} - ${subObj.name}` : 'Subject'}?`,
      details: [
        `Academic Cohort: ${cohortObj ? cohortObj.name : 'Selected Batch'}`,
        `Subject Course: ${subObj ? `${subObj.name} (${subObj.code})` : 'Operating system (CS111)'}`,
        `Session Date: ${formatDate(sessionDate)}`,
        'Action: Initializes live period roll-call matrix'
      ],
      confirmText: 'Yes, Open Register',
      variant: 'primary',
      icon: 'fa-solid fa-clipboard-user'
    });
    if (!confirmed) return;

    navigate(`/unilms/org/attendance/take?cohort=${cohort}&subject=${subject}&date=${sessionDate}`);
  };

  return (
    <>
      <ConfirmDialog />

      <section className="view-section active">
        {toastMsg && (
          <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
              <i className="fa-solid fa-circle-check"></i>
              {toastMsg}
            </div>
            <button onClick={() => setToastMsg(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}>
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
            padding: 'clamp(16px, 3vw, 22px) clamp(18px, 3vw, 26px)',
            marginBottom: '20px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                minWidth: '46px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #0284C7, #0369A1)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.3)'
              }}
            >
              <i className="fa-solid fa-clipboard-user"></i>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                  Attendance
                </h2>
              </div>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Daily attendance, percentages and class records
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link
              to="/unilms/org/attendance/admin_dashboard"
              className="btn btn-outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', textDecoration: 'none', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-triangle-exclamation text-warning"></i>
              <span>Attendance Intelligence</span>
            </Link>
            <Link
              to="/unilms/org/attendance/report"
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)', color: '#fff', textDecoration: 'none', boxShadow: '0 4px 14px rgba(2, 132, 199, 0.25)', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-file-excel"></i>
              <span>Monthly Register</span>
            </Link>
          </div>
        </div>

        {/* Attendance Sub-Navigation Tabs */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <Link to="/unilms/org/attendance" style={{ padding: '8px 16px', borderRadius: '8px', textDecoration: 'none', fontSize: '13px', fontWeight: '700', background: '#0284C7', color: '#fff', border: '1px solid #0284C7', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <i className="fa-solid fa-chart-pie"></i> Attendance Hub
          </Link>
          <Link to="/unilms/org/attendance/admin_dashboard" style={{ padding: '8px 16px', borderRadius: '8px', textDecoration: 'none', fontSize: '13px', fontWeight: '700', background: 'var(--card-bg, #fff)', color: 'var(--text-secondary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <i className="fa-solid fa-triangle-exclamation"></i> Campus Attendance Intelligence &amp; Defaulters
          </Link>
          <Link to="/unilms/org/attendance/report" style={{ padding: '8px 16px', borderRadius: '8px', textDecoration: 'none', fontSize: '13px', fontWeight: '700', background: 'var(--card-bg, #fff)', color: 'var(--text-secondary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <i className="fa-solid fa-file-excel"></i> Monthly Attendance Register &amp; Reports
          </Link>
        </div>

        {/* Live Telemetry KPI Cards */}
        {(() => {
          const rate = telemetry.attendanceRate ?? telemetry.students?.percentage ?? 0;
          const present = telemetry.presentCount ?? telemetry.students?.present ?? 0;
          const absent = telemetry.absentCount ?? telemetry.students?.absent ?? 0;
          const selectedCohortObj = cohorts.find((c) => c.id === cohort);
          const enrolledInCohort = selectedCohortObj?._count?.students ?? cohorts.reduce((sum, c) => sum + Number(c._count?.students || 0), 0);
          const total = telemetry.totalRecords || telemetry.students?.total || enrolledInCohort || 0;

          return (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '16px' }}>
              <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Attendance Rate</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: '#0284C7', marginTop: '4px' }}>{rate}%</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '2px', fontWeight: '600' }}>Live Synchronized</div>
                </div>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(2, 132, 199, 0.1)', color: '#0284C7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-chart-line"></i>
                </div>
              </div>

              <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Present Marks</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '4px' }}>{present}</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>Total on {formatDate(sessionDate)}</div>
                </div>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-user-check"></i>
                </div>
              </div>

              <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Absent Count</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-danger-fg)', marginTop: '4px' }}>{absent}</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>Requiring follow-up</div>
                </div>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--c-danger-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-user-xmark"></i>
                </div>
              </div>

              <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Total Enrolled</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-brand)', marginTop: '4px' }}>{total}</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>Database entries</div>
                </div>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-database"></i>
                </div>
              </div>
            </div>
          );
        })()}

        {/* 2-Column Layout */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          
          {/* Create New Session Card */}
          <div>
            <div className="card" style={{ padding: '22px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
              <h2 style={{ marginTop: 0, fontSize: '14px', fontWeight: '700', marginBottom: '16px', color: 'var(--text-primary)' }}>
                Open Roll Call Register
              </h2>
              <form onSubmit={handleCreateSession}>
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block', color: 'var(--text-primary)' }}>
                    Academic Cohort
                  </label>
                  <select
                    className="form-control"
                    required
                    value={cohort}
                    onChange={(e) => setCohort(e.target.value)}
                    style={{ width: '100%', height: '40px', borderRadius: '8px', padding: '0 12px' }}
                  >
                    <option value="">Select Cohort</option>
                    {cohorts.map(c => {
                      const yearLabel = c.academicYear?.name || (typeof c.academicYear === 'string' ? c.academicYear : '');
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} {yearLabel ? `(${yearLabel})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block', color: 'var(--text-primary)' }}>
                    Subject
                  </label>
                  <select
                    className="form-control"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    style={{ width: '100%', height: '40px', borderRadius: '8px', padding: '0 12px' }}
                  >
                    <option value="">Select Subject...</option>
                    {(() => {
                      const selCohort = cohorts.find((c) => c.id === cohort);
                      const filteredSubs = selCohort?.regulationId
                        ? subjects.filter((s) => !s.regulationId || s.regulationId === selCohort.regulationId)
                        : subjects;
                      return filteredSubs.map(s => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code}){s.regulation?.code ? ` [${s.regulation.code}]` : ''}
                        </option>
                      ));
                    })()}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block', color: 'var(--text-primary)' }}>
                    Session Date
                  </label>
                  <IndianDateInput
                    className="form-control"
                    required
                    value={sessionDate}
                    onChange={(val) => setSessionDate(val)}
                    style={{ width: '100%', height: '40px', borderRadius: '8px', padding: '0 12px' }}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ 
                    width: '100%', 
                    padding: '12px', 
                    fontWeight: '700', 
                    borderRadius: '10px', 
                    background: '#0284C7', 
                    border: 'none', 
                    color: '#fff', 
                    cursor: 'pointer', 
                    boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center', 
                    gap: '8px' 
                  }}
                >
                  <i className="fa-solid fa-clipboard-user"></i> Open Register &amp; Mark Attendance
                </button>
              </form>
            </div>
          </div>

          {/* Real Attendance Records Table Card */}
          <div>
            <div className="card" style={{ padding: '22px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
              <h2 style={{ marginTop: 0, fontSize: '14px', fontWeight: '700', marginBottom: '12px', color: 'var(--text-primary)' }}>
                Live Attendance Logs ({totalItems})
              </h2>

              <ListFilters
                filters={filters}
                onFiltersChange={setFilters}
                onReset={resetFilters}
                searchPlaceholder="Search by roll no, student or staff name..."
                programs={programs}
                cohorts={cohorts}
                sections={sections}
                showDateRange
                statusOptions={[
                  { value: 'ALL', label: 'All' },
                  { value: 'PRESENT', label: 'Present' },
                  { value: 'ABSENT', label: 'Absent' },
                  { value: 'LATE', label: 'Late' },
                ]}
                counts={counts}
                exporting={exporting}
                onExport={async (fmt) => {
                  try {
                    setExporting(true);
                    await downloadTableExport('/attendance/records/export', { date: sessionDate, ...filters, format: fmt }, `attendance_records.${fmt}`);
                  } finally {
                    setExporting(false);
                  }
                }}
              />

              <div className="table-container" style={{ border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden' }}>
                <table className="data-table" style={{ width: '100%' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                      <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>STUDENT / STAFF</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>SUBJECT</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>DATE</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'center' }}>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <TableSkeletonLoader columns={4} rows={pageSize || 5} />
                    ) : paginatedItems.length === 0 ? (
                      <tr><td colSpan="4" style={{ padding: '22px', textAlign: 'center', color: 'var(--text-muted)' }}>No attendance entries logged for this date yet. Open register on the left to mark roll call.</td></tr>
                    ) : (
                      paginatedItems.map((r) => (
                        <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '12px 16px', fontWeight: '600' }}>
                            {r.student?.user?.name || (r.student ? `${r.student.firstName} ${r.student.lastName || ''}`.trim() : '') || r.staff?.user?.name || (r.staff ? `${r.staff.firstName} ${r.staff.lastName || ''}`.trim() : '') || 'Academic Member'}
                            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{r.student?.rollNumber || r.staff?.employeeCode || ''}</div>
                          </td>
                          <td style={{ padding: '12px 16px', color: 'var(--text-primary)' }}>{r.subject?.name || 'General Session'}</td>
                          <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>{formatDate(r.date || sessionDate)}</td>
                          <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                            <span style={{
                              padding: '3px 10px',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: '700',
                              background: r.status?.toUpperCase() === 'PRESENT' ? 'rgba(16, 185, 129, 0.1)' : r.status?.toUpperCase() === 'LATE' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                              color: r.status?.toUpperCase() === 'PRESENT' ? '#10B981' : r.status?.toUpperCase() === 'LATE' ? '#F59E0B' : '#EF4444'
                            }}>
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <TablePagination
                currentPage={currentPage}
                totalItems={totalItems}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                itemName="attendance logs"
              />
            </div>
          </div>

        </div>
      </section>
    </>
  );
};

export default OrgAttendanceIndex;

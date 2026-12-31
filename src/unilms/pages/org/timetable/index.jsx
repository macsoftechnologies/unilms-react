import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';
import academicsService from '../../../services/academics.service';

const OrgTimetableIndex = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [activeTab, setActiveTab] = useState('schedule'); // 'schedule' | 'master'
  const [scheduleSlots, setScheduleSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);
  // MY1: view a past timetable (academic year + semester). Empty = the live timetable.
  const [academicYears, setAcademicYears] = useState([]);
  const [pastYear, setPastYear] = useState('');
  const [pastSemester, setPastSemester] = useState('');

  useEffect(() => {
    academicsService.getAcademicYears()
      .then((res) => setAcademicYears(Array.isArray(res) ? res : (res?.data || [])))
      .catch(() => setAcademicYears([]));
  }, []);

  const fetchLiveSlots = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const params = pastYear ? { academicYear: pastYear, ...(pastSemester ? { semester: pastSemester } : {}) } : undefined;
      const data = await academicsService.getTimetableSlots(params);
      if (Array.isArray(data) && data.length > 0) {
        setScheduleSlots(
          data.map((s) => ({
            id: s.id,
            day: s.day || s.dayOfWeek || 'Monday',
            period_name: s.period ? (s.period.name || `Period ${s.period.periodNumber}`) : 'Period 1',
            time: s.period ? `${s.period.startTime} - ${s.period.endTime}` : '09:00 AM - 10:00 AM',
            subject_code: s.subject?.code || 'GEN',
            subject_name: s.subject?.name || 'Academic Course',
            cohort_name: `${s.cohort?.name || s.section?.name || 'All Cohorts'}${s.semester ? ` · Sem ${s.semester}` : ''}${s.archivedAt ? ' (past)' : ''}`,
            room: s.room || 'Room 101',
          }))
        );
      } else {
        setScheduleSlots([]);
      }
    } catch (err) {
      console.warn('Failed to fetch timetable slots from backend:', err);
      setScheduleSlots([]);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveSlots();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchLiveSlots(true);
      }
    }, 30000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastYear, pastSemester]);

  const schedulePagination = useTablePagination(scheduleSlots, 5);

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
                background: 'var(--c-brand)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
              }}
            >
              <i className="fa-solid fa-calendar-week"></i>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                  Timetable &amp; Periods
                </h2>
              </div>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Weekly lecture periods, practical laboratory slots, and master schedule configurations
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', background: 'var(--bg-main, #f1f5f9)', padding: '4px', borderRadius: '10px', border: '1px solid var(--border-color)', gap: '4px' }}>
              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                style={{
                  padding: '7px 14px',
                  borderRadius: '7px',
                  border: 'none',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: activeTab === 'schedule' ? '#7C3AED' : 'transparent',
                  color: activeTab === 'schedule' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                <i className="fa-solid fa-calendar-days me-1"></i> Weekly Teaching Schedule
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('master')}
                style={{
                  padding: '7px 14px',
                  borderRadius: '7px',
                  border: 'none',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: activeTab === 'master' ? '#7C3AED' : 'transparent',
                  color: activeTab === 'master' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                <i className="fa-solid fa-sliders me-1"></i> Bell Schedule
              </button>
            </div>
            <Link
              to="/unilms/org/timetable/builder"
              className="btn btn-outline"
              style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none', color: 'var(--c-brand)', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-grid-2"></i> Timetable Matrix Grid
            </Link>
            <Link
              to="/unilms/org/attendance"
              className="btn btn-primary"
              style={{ background: 'linear-gradient(135deg, #2563EB, #1D4ED8)', border: 'none', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none', color: '#fff', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-clipboard-user"></i> Mark Attendance
            </Link>
          </div>
        </div>

        {activeTab === 'schedule' && (
          <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', marginBottom: '16px' }}>
            <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-main, #fafafa)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--text-primary)' }}>
                <i className="fa-solid fa-clock-rotate-left text-primary me-2" style={{ color: 'var(--c-brand)' }}></i> Weekly Allocated Periods
              </span>
              <span className="badge" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '6px' }}>
                {scheduleSlots.length} {pastYear ? 'Slots' : 'Active Slots'} / Week
              </span>
            </div>
            <div style={{ padding: '10px 22px', borderBottom: '1px solid var(--border-color)', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', fontSize: '13px' }}>
              <span style={{ fontWeight: 600 }}>Show:</span>
              <select className="form-control" style={{ width: 'auto', minWidth: '200px' }} value={pastYear} onChange={(e) => { setPastYear(e.target.value); setPastSemester(''); }}>
                <option value="">Current timetable</option>
                {academicYears.map((y) => (
                  <option key={y.id} value={y.name}>Timetable of {y.name}</option>
                ))}
              </select>
              {pastYear && (
                <select className="form-control" style={{ width: 'auto', minWidth: '160px' }} value={pastSemester} onChange={(e) => setPastSemester(e.target.value)}>
                  <option value="">All semesters / years</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                    <option key={n} value={n}>Semester / Year {n}</option>
                  ))}
                </select>
              )}
              {pastYear && <span style={{ color: 'var(--c-text-muted)' }}>Past timetables are read-only.</span>}
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ margin: 0, width: '100%' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                    <th style={{ padding: '14px 22px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Day of Week</th>
                    <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Period / Time Slot</th>
                    <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Subject Course</th>
                    <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Allocated Cohort</th>
                    <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Room / Lab</th>
                    <th style={{ textAlign: 'right', padding: '14px 22px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Quick Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={6} rows={schedulePagination.pageSize || 5} />
                  ) : schedulePagination.paginatedItems.length === 0 ? (
                    <tr><td colSpan="6" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>No scheduled slots found in database.</td></tr>
                  ) : (
                    schedulePagination.paginatedItems.map((slot) => (
                      <tr key={slot.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '14px 22px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--c-brand)', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', padding: '4px 10px', borderRadius: '6px' }}>
                            {slot.day}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>
                            {slot.period_name}
                          </div>
                          <small style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                            <i className="fa-regular fa-clock me-1"></i> {slot.time}
                          </small>
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>
                            <span style={{ color: 'var(--c-brand)', marginRight: '6px' }}>{slot.subject_code}:</span>
                            {slot.subject_name}
                          </div>
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--text-secondary)', fontWeight: '600' }}>
                            <i className="fa-solid fa-graduation-cap" style={{ color: 'var(--c-brand)' }}></i>
                            {slot.cohort_name}
                          </div>
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <span style={{ fontWeight: '600', color: 'var(--text-primary)', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <i className="fa-solid fa-door-open" style={{ color: 'var(--c-success-fg)' }}></i> {slot.room}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', padding: '14px 22px' }}>
                          <Link
                            to="/unilms/org/attendance"
                            className="btn btn-sm"
                            style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)', fontWeight: '700', fontSize: '12px', borderRadius: '8px', textDecoration: 'none', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <i className="fa-solid fa-check-to-slot"></i> Take Attendance
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={schedulePagination.currentPage}
              totalItems={schedulePagination.totalItems}
              pageSize={schedulePagination.pageSize}
              onPageChange={schedulePagination.setCurrentPage}
              onPageSizeChange={schedulePagination.setPageSize}
              itemName="allocated slots"
            />
          </div>
        )}

        {activeTab === 'master' && (
          <div className="card" style={{ borderRadius: '16px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', padding: '20px', maxWidth: '640px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                <i className="fa-solid fa-bell"></i>
              </div>
              <div style={{ flex: 1 }}>
                <h2 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  Bell Schedule
                </h2>
                <p style={{ margin: '0 0 18px', fontSize: '13px', color: 'var(--text-secondary, #64748b)', lineHeight: 1.5 }}>
                  Your college uses one bell schedule. Edit periods here.
                </p>
                <Link
                  to="/unilms/org/timetable/periods"
                  className="btn btn-primary"
                  style={{ padding: '9px 18px', fontSize: '13px', fontWeight: '700', borderRadius: '10px', background: 'var(--c-brand)', textDecoration: 'none', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <i className="fa-solid fa-clock"></i> Edit Bell Schedule &amp; Periods
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgTimetableIndex;

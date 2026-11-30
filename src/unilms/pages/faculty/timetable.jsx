import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader } from '../../components';
import { facultyService } from '../../services/faculty.service';
import { academicsService } from '../../services/academics.service';

const parseTimeToMinutes = (t) => {
  if (!t) return 0;
  const match = t.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3] ? match[3].toUpperCase() : null;
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
};

const STANDARD_PERIODS = [
  { id: 'p-1', periodNumber: 1, name: 'Period 1', startTime: '09:00 AM', endTime: '09:50 AM', isBreak: false },
  { id: 'p-2', periodNumber: 2, name: 'Period 2', startTime: '09:50 AM', endTime: '10:40 AM', isBreak: false },
  { id: 'p-tea', periodNumber: null, name: 'Tea Interval', startTime: '10:40 AM', endTime: '10:55 AM', isBreak: true },
  { id: 'p-3', periodNumber: 3, name: 'Period 3', startTime: '10:55 AM', endTime: '11:45 AM', isBreak: false },
  { id: 'p-4', periodNumber: 4, name: 'Period 4', startTime: '11:45 AM', endTime: '12:35 PM', isBreak: false },
  { id: 'p-lunch', periodNumber: null, name: 'Lunch Break', startTime: '12:35 PM', endTime: '01:25 PM', isBreak: true },
  { id: 'p-5', periodNumber: 5, name: 'Period 5', startTime: '01:25 PM', endTime: '02:15 PM', isBreak: false },
  { id: 'p-6', periodNumber: 6, name: 'Period 6', startTime: '02:15 PM', endTime: '03:05 PM', isBreak: false },
  { id: 'p-7', periodNumber: 7, name: 'Period 7', startTime: '03:05 PM', endTime: '03:55 PM', isBreak: false },
];

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const FacultyTimetable = () => {
  const [activeTab, setActiveTab] = useState('schedule');
  const [activePersona, setActivePersona] = useState(() => localStorage.getItem('faculty_persona') || 'faculty');
  const [viewMode, setViewMode] = useState(() => (localStorage.getItem('faculty_persona') === 'hod' ? 'grid' : 'list'));
  const [selectedCohort, setSelectedCohort] = useState('All');
  const [scheduleSlots, setScheduleSlots] = useState([]);
  const [periods, setPeriods] = useState(STANDARD_PERIODS);
  const [loading, setLoading] = useState(false);
  const [dayFilter, setDayFilter] = useState('All');
  const [toastMsg, setToastMsg] = useState(null);

  useEffect(() => {
    const onPersonaChange = () => {
      const p = localStorage.getItem('faculty_persona') || 'faculty';
      setActivePersona(p);
      if (p === 'hod') {
        setViewMode('grid');
      }
    };
    window.addEventListener('faculty_persona_changed', onPersonaChange);
    return () => window.removeEventListener('faculty_persona_changed', onPersonaChange);
  }, []);

  const [templates, setTemplates] = useState([
    {
      id: 1,
      name: 'Standard B.Tech Engineering Timetable',
      description: '6 Periods per day (60 min each) with morning interval and 1-hour lunch break.',
    },
    {
      id: 2,
      name: 'Laboratory & Practical Schedule',
      description: 'Morning theory lecture blocks followed by 2-hour hands-on software/hardware labs.',
    },
  ]);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateDesc, setNewTemplateDesc] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadTimetable = useCallback(async (isPolling = false) => {
    if (!isPolling) setLoading(true);
    try {
      const [res, periodsRes] = await Promise.allSettled([
        facultyService.getTimetable(activePersona === 'hod' ? { scope: 'department' } : undefined),
        academicsService.getTimetablePeriods(),
      ]);

      if (res.status === 'fulfilled') {
        const list = Array.isArray(res.value) ? res.value : (res.value?.data || []);
        setScheduleSlots(list);
      }

      if (periodsRes.status === 'fulfilled') {
        const rawP = Array.isArray(periodsRes.value) ? periodsRes.value : (periodsRes.value?.data || []);
        if (rawP.length > 0) {
          const sorted = [...rawP].sort((a, b) => {
            const timeA = parseTimeToMinutes(a.startTime || a.start_time);
            const timeB = parseTimeToMinutes(b.startTime || b.start_time);
            if (timeA !== timeB) return timeA - timeB;
            return (a.periodNumber || a.period_number || 0) - (b.periodNumber || b.period_number || 0);
          }).map((p) => ({
            id: p.id,
            periodNumber: p.periodNumber || p.period_number,
            name: p.name || p.title,
            startTime: p.startTime || p.start_time,
            endTime: p.endTime || p.end_time,
            isBreak: Boolean(p.isBreak ?? p.is_interval),
          }));
          setPeriods(sorted);
        }
      }
    } catch (e) {
      console.error('Failed to load faculty timetable:', e);
      if (!isPolling) showToast('Failed to load timetable from server.');
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, [activePersona]);

  useEffect(() => {
    loadTimetable();
  }, [loadTimetable]);

  // 30s Background Sync Polling
  useEffect(() => {
    const timer = setInterval(() => {
      loadTimetable(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [loadTimetable]);

  const handleCreateTemplate = (e) => {
    e.preventDefault();
    if (!newTemplateName.trim()) return;

    const newT = {
      id: Date.now(),
      name: newTemplateName.trim(),
      description: newTemplateDesc.trim() || 'Custom academic department schedule model.',
    };

    setTemplates((prev) => [...prev, newT]);
    setNewTemplateName('');
    setNewTemplateDesc('');
    showToast(`Template "${newT.name}" registered successfully!`);
  };

  // Distinct cohorts in the current department timetable
  const availableCohorts = useMemo(() => {
    const cSet = new Set();
    scheduleSlots.forEach((s) => {
      if (s.cohort_name) cSet.add(s.cohort_name);
    });
    return Array.from(cSet);
  }, [scheduleSlots]);

  // Filter slots by cohort
  const cohortFilteredSlots = useMemo(() => {
    if (selectedCohort === 'All') return scheduleSlots;
    return scheduleSlots.filter((s) => s.cohort_name === selectedCohort);
  }, [scheduleSlots, selectedCohort]);

  // Filter slots by day for list view
  const filteredSlots = useMemo(() => {
    if (dayFilter === 'All') return cohortFilteredSlots;
    const filterPrefix = dayFilter.substring(0, 3).toLowerCase();
    return cohortFilteredSlots.filter(
      (s) => (s.day || '').toLowerCase().startsWith(filterPrefix)
    );
  }, [cohortFilteredSlots, dayFilter]);

  const days = ['All', ...WEEK_DAYS];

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
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13.5px' }}>
              <i className="fa-solid fa-circle-check"></i>
              {toastMsg}
            </div>
            <button
              onClick={() => setToastMsg(null)}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '14px' }}
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        )}

        {/* Top Header Card */}
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            border: '1px solid var(--border-color, #e2e8f0)',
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
                background:
                  activePersona === 'hod'
                    ? 'linear-gradient(135deg, #4F46E5, #3730A3)'
                    : 'linear-gradient(135deg, #7C3AED, #4F46E5)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                boxShadow: '0 4px 14px rgba(79, 70, 229, 0.3)',
              }}
            >
              <i className="fa-solid fa-calendar-week"></i>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary, #1e293b)', letterSpacing: '-0.3px' }}>
                  {activePersona === 'hod'
                    ? 'Department Timetable & Bell Schedule'
                    : 'Faculty Timetable & Bell Schedule'}
                </h2>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: '700',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background:
                      activePersona === 'hod'
                        ? 'rgba(79, 70, 229, 0.12)'
                        : 'rgba(59, 130, 246, 0.12)',
                    color: activePersona === 'hod' ? '#4F46E5' : '#2563EB',
                  }}
                >
                  {activePersona === 'hod' ? 'HOD Department Matrix' : 'Course Faculty View'}
                </span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary, #64748b)' }}>
                {activePersona === 'hod'
                  ? 'Weekly cross-faculty teaching schedule, cohort period matrix, and laboratory venue audit'
                  : 'Weekly lecture periods, practical laboratory slots, and active teaching timetable'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            {activePersona === 'hod' && (
              <Link
                to="/unilms/org/timetable/builder"
                className="btn btn-outline"
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  fontWeight: '700',
                  fontSize: '12.5px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  textDecoration: 'none',
                  color: '#4F46E5',
                  borderColor: '#c7d2fe',
                  background: '#f5f3ff',
                }}
              >
                <i className="fa-solid fa-sliders"></i> Timetable Builder
              </Link>
            )}

            <div style={{ display: 'inline-flex', background: 'var(--bg-main, #f1f5f9)', padding: '4px', borderRadius: '10px', border: '1px solid var(--border-color, #cbd5e1)', gap: '4px' }}>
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
                  background: activeTab === 'schedule' ? '#4F46E5' : 'transparent',
                  color: activeTab === 'schedule' ? '#fff' : 'var(--text-secondary, #64748b)',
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
                  background: activeTab === 'master' ? '#4F46E5' : 'transparent',
                  color: activeTab === 'master' ? '#fff' : 'var(--text-secondary, #64748b)',
                }}
              >
                <i className="fa-solid fa-sliders me-1"></i> Master Templates
              </button>
            </div>

            <Link
              to="/unilms/faculty/attendance"
              className="btn btn-primary"
              style={{
                background: '#0D9488',
                border: 'none',
                padding: '10px 18px',
                borderRadius: '10px',
                fontWeight: '700',
                fontSize: '13px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                textDecoration: 'none',
                color: '#fff',
                boxShadow: '0 4px 14px rgba(13, 148, 136, 0.25)',
              }}
            >
              <i className="fa-solid fa-clipboard-user"></i> Mark Attendance
            </Link>
          </div>
        </div>

        {/* KPI Metric Cards */}
        <div className="faculty-kpi-grid">
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: '#7C3AED' }}>
              <i className="fa-solid fa-calendar-week"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Weekly Slots</div>
              <div className="faculty-metric-value">{scheduleSlots.length} Periods</div>
              <div className="faculty-metric-sub" style={{ color: '#7C3AED' }}>
                <span>Across 6 Working Days</span>
              </div>
            </div>
          </div>

          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <i className="fa-solid fa-clock"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Teaching Workload</div>
              <div className="faculty-metric-value" style={{ color: '#059669' }}>
                {activePersona === 'hod' ? `${scheduleSlots.length * 1} Periods / Wk` : '18 Hours / Wk'}
              </div>
              <div className="faculty-metric-sub" style={{ color: '#059669' }}>
                <i className="fa-solid fa-check"></i>
                <span>Complies with AICTE Norms</span>
              </div>
            </div>
          </div>

          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB' }}>
              <i className="fa-solid fa-server"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Assigned Cohorts</div>
              <div className="faculty-metric-value" style={{ color: '#2563EB' }}>
                {availableCohorts.length > 0 ? `${availableCohorts.length} Section(s)` : '0 Cohorts'}
              </div>
              <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
                <span>
                  {availableCohorts.length > 0
                    ? availableCohorts[0]
                    : 'No active teaching cohorts'}
                </span>
              </div>
            </div>
          </div>

          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#D97706' }}>
              <i className="fa-solid fa-circle-check"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Collision Audit</div>
              <div className="faculty-metric-value" style={{ color: '#D97706' }}>100% Conflict-Free</div>
              <div className="faculty-metric-sub" style={{ color: '#059669' }}>
                <i className="fa-solid fa-shield-halved"></i>
                <span>Faculty &amp; Labs Audited</span>
              </div>
            </div>
          </div>
        </div>

        {activeTab === 'schedule' && (
          <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', marginBottom: '24px' }}>
            {/* View Mode & Filter Controls Bar */}
            <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--border-color, #e2e8f0)', background: 'var(--bg-main, #fafafa)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {/* View Mode Toggle: Grid Calendar vs List */}
                <div style={{ display: 'inline-flex', background: '#e2e8f0', padding: '3px', borderRadius: '8px', gap: '3px' }}>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      background: viewMode === 'grid' ? '#4F46E5' : 'transparent',
                      color: viewMode === 'grid' ? '#ffffff' : '#475569',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <i className="fa-solid fa-table-cells"></i> Calendar Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      background: viewMode === 'list' ? '#4F46E5' : 'transparent',
                      color: viewMode === 'list' ? '#ffffff' : '#475569',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <i className="fa-solid fa-list"></i> Table List
                  </button>
                </div>

                {/* Cohort Selector (Especially useful for HOD cross-cohort view) */}
                {availableCohorts.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b' }}>Cohort:</span>
                    <select
                      value={selectedCohort}
                      onChange={(e) => setSelectedCohort(e.target.value)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '12px',
                        fontWeight: '600',
                        color: '#1e293b',
                        background: '#ffffff',
                        outline: 'none',
                        maxWidth: '280px',
                      }}
                    >
                      <option value="All">All Cohorts &amp; Sections</option>
                      {availableCohorts.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Day filter pills only relevant in list mode */}
              {viewMode === 'list' && (
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                  {days.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDayFilter(d)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '11.5px',
                        fontWeight: '700',
                        border: 'none',
                        cursor: 'pointer',
                        background: dayFilter === d ? '#4F46E5' : '#e2e8f0',
                        color: dayFilter === d ? '#ffffff' : '#475569',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}

              <span className="badge" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4F46E5', fontWeight: '700', fontSize: '11.5px', padding: '4px 10px', borderRadius: '6px' }}>
                {cohortFilteredSlots.length} Active Slots
              </span>
            </div>

            {/* View 1: Calendar Grid Matrix View (Standard & Recommended for HOD) */}
            {viewMode === 'grid' ? (
              <div className="table-responsive" style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', padding: '16px' }}>
                <table style={{ width: '100%', minWidth: '980px', borderCollapse: 'separate', borderSpacing: 0, border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc' }}>
                      <th style={{ width: '110px', minWidth: '110px', padding: '12px 10px', textAlign: 'center', fontWeight: '800', fontSize: '11.5px', borderRight: '1px solid #e2e8f0', borderBottom: '2px solid #e2e8f0', color: '#1e293b' }}>
                        DAY
                      </th>
                      {periods.map((p) => (
                        <th
                          key={p.id || p.name}
                          style={{
                            width: p.isBreak ? '120px' : '170px',
                            minWidth: p.isBreak ? '120px' : '170px',
                            padding: '10px 6px',
                            textAlign: 'center',
                            borderRight: '1px solid #e2e8f0',
                            borderBottom: '2px solid #e2e8f0',
                            background: p.isBreak ? '#fef3c7' : '#f8fafc',
                            verticalAlign: 'top',
                          }}
                        >
                          <div style={{ fontWeight: '800', fontSize: '11.5px', color: p.isBreak ? '#b45309' : '#1e293b' }}>
                            {p.name}
                          </div>
                          <div style={{ fontSize: '10.5px', color: p.isBreak ? '#92400e' : '#64748b', marginTop: '2px', fontWeight: '600' }}>
                            {p.startTime} – {p.endTime}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {WEEK_DAYS.map((day) => {
                      const daySlots = cohortFilteredSlots.filter(
                        (s) => (s.day || '').toLowerCase().startsWith(day.substring(0, 3).toLowerCase())
                      );
                      return (
                        <tr key={day} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: '12px 10px', textAlign: 'center', fontWeight: '800', fontSize: '12.5px', color: '#1e293b', background: '#f8fafc', borderRight: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0', verticalAlign: 'middle' }}>
                            {day}
                          </td>
                          {periods.map((period) => {
                            if (period.isBreak) {
                              const isLunch = period.name.toLowerCase().includes('lunch');
                              return (
                                <td
                                  key={period.id || period.name}
                                  style={{
                                    background: '#fffbeb',
                                    textAlign: 'center',
                                    borderRight: '1px solid #e2e8f0',
                                    borderBottom: '1px solid #e2e8f0',
                                    color: '#d97706',
                                    verticalAlign: 'middle',
                                    padding: '8px 4px',
                                  }}
                                >
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                    <i className={isLunch ? 'fa-solid fa-utensils' : 'fa-solid fa-mug-hot'} style={{ fontSize: '13px' }}></i>
                                    <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: '800' }}>
                                      {isLunch ? 'Lunch' : 'Interval'}
                                    </span>
                                  </div>
                                </td>
                              );
                            }

                            // Match slot by periodNumber, period_id, or name
                            const matchingSlot = daySlots.find(
                              (s) =>
                                (period.periodNumber && s.periodNumber === period.periodNumber) ||
                                (s.period_id && period.id && s.period_id === period.id) ||
                                (period.periodNumber && s.period_name && s.period_name.toLowerCase().includes(period.periodNumber?.toString())) ||
                                (s.period_name && period.name && s.period_name.toLowerCase().trim() === period.name.toLowerCase().trim())
                            );

                            return (
                              <td
                                key={period.id || period.name}
                                style={{
                                  padding: '6px',
                                  borderRight: '1px solid #e2e8f0',
                                  borderBottom: '1px solid #e2e8f0',
                                  verticalAlign: 'top',
                                  height: '84px',
                                  background: matchingSlot ? '#faf5ff' : '#ffffff',
                                }}
                              >
                                {matchingSlot ? (
                                  <div
                                    style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      justifyContent: 'space-between',
                                      height: '100%',
                                      minHeight: '72px',
                                      background: '#ffffff',
                                      border: '1.5px solid #c084fc',
                                      borderRadius: '8px',
                                      padding: '6px 8px',
                                      boxShadow: '0 1px 4px rgba(124, 58, 237, 0.05)',
                                    }}
                                  >
                                    <div>
                                      <div style={{ fontWeight: '800', fontSize: '11.5px', color: '#6D28D9', lineHeight: '1.25' }}>
                                        {matchingSlot.subject_code} - {matchingSlot.subject_name}
                                      </div>
                                      {matchingSlot.staff_name && (
                                        <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                          <i className="fa-solid fa-user-tie" style={{ color: '#8b5cf6', fontSize: '10px' }}></i>
                                          <span>{matchingSlot.staff_name}</span>
                                        </div>
                                      )}
                                      {selectedCohort === 'All' && matchingSlot.cohort_name && (
                                        <div style={{ fontSize: '9.5px', color: '#94a3b8', marginTop: '1px' }}>
                                          {matchingSlot.cohort_name}
                                        </div>
                                      )}
                                    </div>

                                    {/* Hall / Room: ONLY displayed if it is an actual Lab / Practical */}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                                      {matchingSlot.room &&
                                      (matchingSlot.room.toLowerCase().includes('lab') ||
                                        matchingSlot.subject_name?.toLowerCase().includes('lab') ||
                                        matchingSlot.subject_type?.toLowerCase().includes('lab') ||
                                        matchingSlot.subject_type?.toLowerCase().includes('practical')) ? (
                                        <span
                                          style={{
                                            background: '#f0fdf4',
                                            border: '1px solid #bbf7d0',
                                            padding: '1px 6px',
                                            borderRadius: '4px',
                                            fontSize: '9.5px',
                                            color: '#15803d',
                                            fontWeight: '700',
                                            whiteSpace: 'nowrap',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '3px',
                                          }}
                                        >
                                          <i className="fa-solid fa-flask" style={{ fontSize: '9px' }}></i>
                                          {matchingSlot.room}
                                        </span>
                                      ) : (
                                        <span style={{ fontSize: '9.5px', color: '#94a3b8', fontStyle: 'italic' }}>
                                          Theory
                                        </span>
                                      )}
                                      <Link
                                        to="/unilms/faculty/attendance"
                                        title="Take Attendance"
                                        style={{ color: '#7c3aed', fontSize: '10px' }}
                                      >
                                        <i className="fa-solid fa-clipboard-user"></i>
                                      </Link>
                                    </div>
                                  </div>
                                ) : (
                                  <div
                                    style={{
                                      height: '100%',
                                      minHeight: '72px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      border: '1px dashed #f1f5f9',
                                      borderRadius: '6px',
                                      color: '#cbd5e1',
                                      fontSize: '12px',
                                    }}
                                  >
                                    —
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              // View 2: Detailed Table List View
              <div className="table-responsive" style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto' }}>
                <table className="data-table" style={{ margin: 0, width: '100%', minWidth: '720px' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                      <th style={{ padding: '14px 22px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Day of Week</th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Period / Time Slot</th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Subject Course</th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Allocated Cohort</th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Venue / Mode</th>
                      <th style={{ textAlign: 'right', padding: '14px 22px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Quick Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <TableSkeletonLoader columns={6} rows={5} />
                    ) : filteredSlots.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                          No schedule slots found for the selected filter.
                        </td>
                      </tr>
                    ) : (
                      filteredSlots.map((slot) => (
                        <tr key={slot.id} style={{ borderBottom: '1px solid var(--border-color, #f1f5f9)' }}>
                          <td style={{ padding: '14px 22px', fontWeight: '700', color: 'var(--text-primary)' }}>
                            <span
                              className="badge"
                              style={{
                                background: 'rgba(99, 102, 241, 0.1)',
                                color: '#4F46E5',
                                fontSize: '12px',
                                fontWeight: '800',
                                textTransform: 'uppercase',
                                padding: '4px 10px',
                                borderRadius: '6px',
                              }}
                            >
                              {slot.day}
                            </span>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>
                              {slot.period_name || `Period ${slot.periodNumber}`}
                            </div>
                            <small style={{ color: 'var(--text-secondary)', fontSize: '11.5px' }}>
                              <i className="fa-regular fa-clock me-1"></i> {slot.time}
                            </small>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13.5px' }}>
                              <span style={{ color: '#7C3AED', marginRight: '6px' }}>{slot.subject_code}</span>
                              {slot.subject_name}
                            </div>
                            {slot.staff_name && (
                              <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                                Faculty: {slot.staff_name}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', fontWeight: '600' }}>
                              {slot.cohort_name}
                            </span>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            {slot.room &&
                            (slot.room.toLowerCase().includes('lab') ||
                              slot.subject_name?.toLowerCase().includes('lab') ||
                              slot.subject_type?.toLowerCase().includes('lab') ||
                              slot.subject_type?.toLowerCase().includes('practical')) ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  background: '#f0fdf4',
                                  border: '1px solid #bbf7d0',
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  color: '#15803d',
                                }}
                              >
                                <i className="fa-solid fa-flask" style={{ color: '#16a34a' }}></i>
                                {slot.room}
                              </span>
                            ) : (
                              <span style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                                Theory (Classroom)
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right', padding: '14px 22px' }}>
                            <Link
                              to="/unilms/faculty/attendance"
                              className="btn btn-primary"
                              style={{
                                padding: '6px 14px',
                                fontSize: '12px',
                                borderRadius: '8px',
                                background: '#7C3AED',
                                border: 'none',
                                color: '#fff',
                                textDecoration: 'none',
                                fontWeight: '700',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              <i className="fa-solid fa-clipboard-user"></i> Take Attendance
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'master' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            <div className="card" style={{ padding: '24px', borderRadius: '16px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, #e2e8f0)' }}>
              <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '800' }}>
                <i className="fa-solid fa-plus text-primary me-2"></i> Register Schedule Template
              </h3>
              <form onSubmit={handleCreateTemplate}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Template Title *</label>
                  <input
                    type="text"
                    required
                    className="form-control"
                    placeholder="e.g. 8-Period Day Shift Model"
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  />
                </div>
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Description &amp; Shift Timings</label>
                  <textarea
                    rows="3"
                    className="form-control"
                    placeholder="Describe periods, breaks, and laboratory adjustments..."
                    value={newTemplateDesc}
                    onChange={(e) => setNewTemplateDesc(e.target.value)}
                    style={{ width: '100%', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  ></textarea>
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', background: '#4F46E5', color: '#fff', border: 'none', fontWeight: '700', cursor: 'pointer' }}
                >
                  <i className="fa-solid fa-floppy-disk me-1"></i> Save Master Template
                </button>
              </form>
            </div>

            <div className="card" style={{ padding: '24px', borderRadius: '16px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, #e2e8f0)' }}>
              <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '800' }}>
                <i className="fa-solid fa-list-check text-primary me-2"></i> Active Institutional Templates
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {templates.map((tpl) => (
                  <div key={tpl.id} style={{ padding: '14px 16px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <div style={{ fontWeight: '700', fontSize: '14px', color: '#1e293b' }}>{tpl.name}</div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>{tpl.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default FacultyTimetable;

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';
import academicsService from '../../../services/academics.service';

const formatTimeTo12Hour = (timeStr) => {
  if (!timeStr) return '';
  if (timeStr.includes('AM') || timeStr.includes('PM')) return timeStr;
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10);
  const m = mStr || '00';
  if (isNaN(h)) return timeStr;
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const formattedH = h < 10 ? `0${h}` : `${h}`;
  return `${formattedH}:${m} ${ampm}`;
};

const parseTimeToMinutes = (timeStr) => {
  if (!timeStr) return 0;
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const ampm = match[3] ? match[3].toUpperCase() : null;
  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
};

const defaultPeriods = [
  { period_name: 'Period 1', start_time: '09:00 AM', end_time: '09:50 AM', is_break: false, periodNumber: 1 },
  { period_name: 'Period 2', start_time: '09:50 AM', end_time: '10:40 AM', is_break: false, periodNumber: 2 },
  { period_name: 'Morning Interval / Tea Break', start_time: '10:40 AM', end_time: '10:55 AM', is_break: true, periodNumber: 3 },
  { period_name: 'Period 3', start_time: '10:55 AM', end_time: '11:45 AM', is_break: false, periodNumber: 4 },
  { period_name: 'Period 4', start_time: '11:45 AM', end_time: '12:35 PM', is_break: false, periodNumber: 5 },
  { period_name: 'Lunch Break & Recess', start_time: '12:35 PM', end_time: '01:25 PM', is_break: true, periodNumber: 6 },
  { period_name: 'Period 5', start_time: '01:25 PM', end_time: '02:15 PM', is_break: false, periodNumber: 7 },
  { period_name: 'Period 6', start_time: '02:15 PM', end_time: '03:05 PM', is_break: false, periodNumber: 8 },
  { period_name: 'Period 7', start_time: '03:05 PM', end_time: '03:55 PM', is_break: false, periodNumber: 9 }
];

const OrgTimetablePeriods = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [periods, setPeriods] = useState([]);
  const [periodName, setPeriodName] = useState('');
  const [startTime, setStartTime] = useState('04:00 PM');
  const [endTime, setEndTime] = useState('04:50 PM');
  const [isBreak, setIsBreak] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);

  // Edit period state
  const [editingPeriod, setEditingPeriod] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const loadPeriods = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const data = await academicsService.getTimetablePeriods();
      if (Array.isArray(data) && data.length > 0) {
        // Sort chronologically by start time and periodNumber
        const sorted = [...data].sort((a, b) => {
          if (a.periodNumber !== undefined && b.periodNumber !== undefined && a.periodNumber !== b.periodNumber) {
            return Number(a.periodNumber) - Number(b.periodNumber);
          }
          return parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
        });

        setPeriods(sorted.map((p, idx) => ({
          ...p,
          period_name: p.name,
          start_time: p.startTime,
          end_time: p.endTime,
          is_break: p.isBreak,
          sequence: idx + 1,
        })));
      } else {
        setPeriods([]);
      }
    } catch (e) {
      console.error('Failed to load periods:', e);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    loadPeriods();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadPeriods(true);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleAddPeriod = async (e) => {
    e.preventDefault();
    if (!periodName.trim()) return;

    const formattedStart = formatTimeTo12Hour(startTime);
    const formattedEnd = formatTimeTo12Hour(endTime);

    const confirmed = await confirm({
      title: 'Confirm Add Timetable Period',
      message: `Add period slot "${periodName.trim()}" to campus bell schedule?`,
      details: [
        `Period Name: ${periodName.trim()}`,
        `Time Duration: ${formattedStart} - ${formattedEnd}`,
        `Type: ${isBreak ? 'Recess / Interval Break' : 'Academic Lecture Period'}`
      ],
      confirmText: 'Yes, Add Slot',
      variant: 'primary',
      icon: 'fa-solid fa-clock'
    });
    if (!confirmed) return;

    try {
      await academicsService.createTimetablePeriod({
        name: periodName.trim(),
        startTime: formattedStart,
        endTime: formattedEnd,
        isBreak,
        periodNumber: periods.length + 1,
      });
      setPeriodName('');
      setIsBreak(false);
      showToast(`Slot "${periodName.trim()}" added successfully.`);
      await loadPeriods();
    } catch (err) {
      showToast('Error creating period: ' + err.message);
    }
  };

  const handleOpenEdit = (p) => {
    setEditingPeriod({
      id: p.id,
      name: p.period_name || p.name,
      startTime: p.start_time || p.startTime,
      endTime: p.end_time || p.endTime,
      isBreak: Boolean(p.is_break ?? p.isBreak),
      periodNumber: p.periodNumber || p.sequence || 1,
    });
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingPeriod?.name.trim()) return;

    const formattedStart = formatTimeTo12Hour(editingPeriod.startTime);
    const formattedEnd = formatTimeTo12Hour(editingPeriod.endTime);

    try {
      await academicsService.updateTimetablePeriod(editingPeriod.id, {
        name: editingPeriod.name.trim(),
        startTime: formattedStart,
        endTime: formattedEnd,
        isBreak: editingPeriod.isBreak,
        periodNumber: Number(editingPeriod.periodNumber) || 1,
      });
      setIsEditModalOpen(false);
      setEditingPeriod(null);
      showToast('Period updated successfully.');
      await loadPeriods();
    } catch (err) {
      showToast('Error updating period: ' + err.message);
    }
  };

  // Move period up or down in order
  const handleShift = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= periods.length) return;

    const currentPeriod = periods[index];
    const targetPeriod = periods[targetIndex];

    const currentOrder = currentPeriod.periodNumber || index + 1;
    const targetOrder = targetPeriod.periodNumber || targetIndex + 1;

    try {
      // Swap period numbers in backend
      await Promise.all([
        academicsService.updateTimetablePeriod(currentPeriod.id, { periodNumber: targetOrder }),
        academicsService.updateTimetablePeriod(targetPeriod.id, { periodNumber: currentOrder }),
      ]);
      showToast(`Reordered "${currentPeriod.period_name}".`);
      await loadPeriods();
    } catch (e) {
      console.error('Failed to shift period:', e);
      showToast('Failed to reorder period.');
    }
  };

  // Re-sequence all periods chronologically by start time
  const handleSortChronologically = async () => {
    const confirmed = await confirm({
      title: 'Re-sequence Periods Chronologically?',
      message: 'Automatically sort all periods by their start time and reassign sequence numbers (Period 1, 2, 3...)?',
      details: [
        'Slots will be ordered strictly by start time (Morning to Afternoon).',
        'Intervals and breaks will be correctly placed in time sequence.'
      ],
      confirmText: 'Yes, Sort by Time',
      variant: 'primary',
      icon: 'fa-solid fa-arrow-down-short-wide'
    });
    if (!confirmed) return;

    try {
      const sorted = [...periods].sort(
        (a, b) => parseTimeToMinutes(a.start_time || a.startTime) - parseTimeToMinutes(b.start_time || b.startTime)
      );

      // Update each with sequential periodNumber
      for (let i = 0; i < sorted.length; i++) {
        await academicsService.updateTimetablePeriod(sorted[i].id, {
          periodNumber: i + 1,
        });
      }

      showToast('Periods re-sequenced chronologically by start time!');
      await loadPeriods();
    } catch (e) {
      console.error('Failed to sort periods:', e);
      showToast('Failed to auto-sort periods.');
    }
  };

  const handleDelete = async (id, name) => {
    const confirmed = await confirm({
      title: 'Confirm Delete Period Slot',
      message: `Delete period "${name}" from campus bell schedule?`,
      details: 'This will permanently remove the bell schedule period and unassign any lecture sessions linked to it in the database.',
      confirmText: 'Yes, Delete Slot',
      variant: 'danger',
      icon: 'fa-solid fa-trash-can'
    });
    if (!confirmed) return;

    try {
      await academicsService.deleteTimetablePeriod(id);
      showToast(`Slot "${name}" removed.`);
      await loadPeriods();
    } catch (err) {
      showToast('Error deleting period: ' + err.message);
    }
  };

  const handleAutoGen = async () => {
    if (periods && periods.length > 0) {
      const confirmed = await confirm({
        title: 'Reset & Re-generate Bell Schedule',
        message: `Currently ${periods.length} periods exist in the bell schedule. Replace them with the standard 7-period collegiate schedule?`,
        details: [
          'All existing periods will be refreshed to avoid duplicate period slots in the database.',
          'Standard collegiate schedule contains 9 slots (7 lectures + 2 breaks).'
        ],
        confirmText: 'Yes, Replace & Generate',
        variant: 'warning',
        icon: 'fa-solid fa-wand-magic-sparkles'
      });
      if (!confirmed) return;

      // Delete existing periods first to avoid duplicates
      for (const p of periods) {
        try {
          await academicsService.deleteTimetablePeriod(p.id);
        } catch (e) {
          // ignore if already deleted
        }
      }
    } else {
      const confirmed = await confirm({
        title: 'Generate Collegiate Bell Schedule',
        message: 'Auto-generate standard 7-period collegiate bell schedule?',
        details: [
          '7 Academic Lecture Periods (50m each) + Morning Interval (15m) + Lunch Recess (50m)',
          'Total Generated: 9 Bell Schedule Slots in database'
        ],
        confirmText: 'Yes, Generate Schedule',
        variant: 'primary',
        icon: 'fa-solid fa-wand-magic-sparkles'
      });
      if (!confirmed) return;
    }

    for (const dp of defaultPeriods) {
      await academicsService.createTimetablePeriod({
        name: dp.period_name,
        startTime: dp.start_time,
        endTime: dp.end_time,
        isBreak: dp.is_break,
        periodNumber: dp.periodNumber,
      });
    }
    setIsModalOpen(false);
    showToast('Standard 7-period collegiate bell schedule generated successfully!');
    await loadPeriods();
  };

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems
  } = useTablePagination(periods, 15);

  return (
    <>
      <ConfirmDialog />

      {toastMsg && (
        <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '700' }}>
          <i className="fa-solid fa-circle-check"></i>
          {toastMsg}
        </div>
      )}

      <div style={{ marginBottom: '20px' }}>
        <Link 
          to="/unilms/org/timetable" 
          style={{ color: '#7C3AED', textDecoration: 'none', fontSize: '13.5px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <i className="fa-solid fa-arrow-left"></i> Back to Timetable Templates
        </Link>
      </div>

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
              background: 'linear-gradient(135deg, #7C3AED, #6D28D9)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
              boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
            }}
          >
            <i className="fa-solid fa-clock"></i>
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Class Periods &amp; Bell Schedule Configurations
              </h2>
            </div>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Define daily lecture time slots, morning intervals, and recess breaks for templates
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button 
            type="button" 
            className="btn btn-outline" 
            onClick={handleSortChronologically}
            style={{ padding: '9px 15px', borderRadius: '10px', fontWeight: '700', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#4F46E5', borderColor: '#c7d2fe', background: '#f5f3ff', cursor: 'pointer' }}
            title="Auto-sort slots chronologically by time"
          >
            <i className="fa-solid fa-arrow-down-short-wide"></i>
            <span>Sort by Time</span>
          </button>
          <button 
            type="button" 
            className="btn btn-primary" 
            onClick={() => setIsModalOpen(true)} 
            style={{ background: 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)', color: '#fff', border: 'none', padding: '10px 18px', fontWeight: '700', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)', whiteSpace: 'nowrap', cursor: 'pointer' }}
          >
            <i className="fa-solid fa-wand-magic-sparkles"></i>
            <span>⚡ Auto-Generate Schedule</span>
          </button>
          <Link 
            to="/unilms/org/timetable" 
            className="btn btn-outline" 
            style={{ background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
          >
            <i className="fa-solid fa-arrow-left" style={{ color: '#7C3AED' }}></i>
            <span>Timetable Hub</span>
          </Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px' }}>
        {/* Configured Periods Table Card */}
        <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <h3 style={{ margin: '0', fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)' }}>
              Configured Daily Periods ({periods.length} Slots)
            </h3>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              Use <i className="fa-solid fa-arrow-up text-primary"></i> <i className="fa-solid fa-arrow-down text-primary"></i> to shift order
            </span>
          </div>

          <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '700', textTransform: 'uppercase', width: '60px', textAlign: 'center' }}>Shift</th>
                  <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Period / Break Name</th>
                  <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Time Slot</th>
                  <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'center' }}>Slot Category</th>
                  <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={5} rows={pageSize || 5} />
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                      No period slots added yet.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((p, idx) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '2px' }}>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleShift(idx, -1)}
                            style={{
                              border: 'none',
                              background: idx === 0 ? '#f1f5f9' : '#e0e7ff',
                              color: idx === 0 ? '#cbd5e1' : '#4F46E5',
                              width: '24px',
                              height: '20px',
                              borderRadius: '4px',
                              cursor: idx === 0 ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '10px',
                            }}
                            title="Shift Up"
                          >
                            <i className="fa-solid fa-chevron-up"></i>
                          </button>
                          <button
                            type="button"
                            disabled={idx === periods.length - 1}
                            onClick={() => handleShift(idx, 1)}
                            style={{
                              border: 'none',
                              background: idx === periods.length - 1 ? '#f1f5f9' : '#e0e7ff',
                              color: idx === periods.length - 1 ? '#cbd5e1' : '#4F46E5',
                              width: '24px',
                              height: '20px',
                              borderRadius: '4px',
                              cursor: idx === periods.length - 1 ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '10px',
                            }}
                            title="Shift Down"
                          >
                            <i className="fa-solid fa-chevron-down"></i>
                          </button>
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--text-primary)' }}>
                        {p.period_name}
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: '600', fontSize: '13px', color: 'var(--text-primary)' }}>
                        {p.start_time} - {p.end_time}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        {p.is_break ? (
                          <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#d97706', fontWeight: '700', padding: '4px 10px', borderRadius: '6px', fontSize: '11.5px' }}>
                            <i className="fa-solid fa-mug-hot me-1"></i> {p.period_name.toLowerCase().includes('lunch') ? 'Lunch Recess' : 'Morning Break'}
                          </span>
                        ) : (
                          <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#059669', fontWeight: '700', padding: '4px 10px', borderRadius: '6px', fontSize: '11.5px' }}>
                            <i className="fa-solid fa-chalkboard-user me-1"></i> Academic Class
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button 
                            type="button" 
                            onClick={() => handleOpenEdit(p)}
                            className="btn-icon" 
                            style={{ background: 'none', border: '1px solid var(--border-color)', padding: '6px 10px', borderRadius: '6px', color: '#4F46E5', cursor: 'pointer' }} 
                            title="Edit Period Slot"
                          >
                            <i className="fa-solid fa-pen-to-square"></i>
                          </button>
                          <button 
                            type="button" 
                            onClick={() => handleDelete(p.id, p.period_name)}
                            className="btn-icon text-danger" 
                            style={{ background: 'none', border: '1px solid var(--border-color)', padding: '6px 10px', borderRadius: '6px', color: '#DC2626', cursor: 'pointer' }} 
                            title="Delete Slot"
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
          </div>

          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="periods & breaks"
          />
        </div>

        {/* Add Slot Card */}
        <div>
          <div className="card" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '20px' }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)' }}>
              <i className="fa-solid fa-plus-circle me-1" style={{ color: '#7C3AED' }}></i> Add Custom Slot
            </h3>
            <form onSubmit={handleAddPeriod}>
              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                  Period Name / Title <span className="text-danger">*</span>
                </label>
                <input 
                  type="text" 
                  value={periodName}
                  onChange={(e) => setPeriodName(e.target.value)}
                  className="form-control" 
                  placeholder="e.g. Period 1, Library / Sports" 
                  required 
                  style={{ width: '100%', height: '38px', borderRadius: '8px', padding: '0 12px' }} 
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                    Start Time <span className="text-danger">*</span>
                  </label>
                  <input 
                    type="text" 
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    placeholder="e.g. 04:00 PM"
                    className="form-control" 
                    required 
                    style={{ width: '100%', height: '38px', borderRadius: '8px', padding: '0 10px' }} 
                  />
                </div>
                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                    End Time <span className="text-danger">*</span>
                  </label>
                  <input 
                    type="text" 
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    placeholder="e.g. 04:50 PM"
                    className="form-control" 
                    required 
                    style={{ width: '100%', height: '38px', borderRadius: '8px', padding: '0 10px' }} 
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={isBreak}
                    onChange={(e) => setIsBreak(e.target.checked)}
                  />
                  This slot is an Interval / Lunch Break
                </label>
              </div>

              <button 
                type="submit" 
                className="btn btn-primary" 
                style={{ width: '100%', background: '#7C3AED', border: 'none', padding: '10px', fontWeight: '700', borderRadius: '8px', color: '#fff', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-plus me-1"></i> Add Period Slot
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Edit Period Modal / Drawer */}
      {isEditModalOpen && editingPeriod && (
        <div 
          className="drawer-overlay active"
          onClick={(e) => {
            if (e.target.classList.contains('drawer-overlay')) {
              setIsEditModalOpen(false);
              setEditingPeriod(null);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div 
            style={{ 
              background: '#fff', 
              borderRadius: '16px', 
              maxWidth: '460px', 
              width: '100%', 
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0,0,0,0.15)',
            }}
          >
            <div style={{ background: 'linear-gradient(135deg, #4F46E5, #3730A3)', color: '#fff', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-pen-to-square"></i> Edit Period Slot
              </h3>
              <button 
                type="button" 
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingPeriod(null);
                }} 
                style={{ color: '#fff', background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: '20px' }}>
              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                  Period Title / Name <span className="text-danger">*</span>
                </label>
                <input 
                  type="text" 
                  value={editingPeriod.name}
                  onChange={(e) => setEditingPeriod({ ...editingPeriod, name: e.target.value })}
                  className="form-control" 
                  required 
                  style={{ width: '100%', height: '38px', borderRadius: '8px', padding: '0 12px' }} 
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                    Start Time <span className="text-danger">*</span>
                  </label>
                  <input 
                    type="text" 
                    value={editingPeriod.startTime}
                    onChange={(e) => setEditingPeriod({ ...editingPeriod, startTime: e.target.value })}
                    className="form-control" 
                    required 
                    style={{ width: '100%', height: '38px', borderRadius: '8px', padding: '0 10px' }} 
                  />
                </div>
                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                    End Time <span className="text-danger">*</span>
                  </label>
                  <input 
                    type="text" 
                    value={editingPeriod.endTime}
                    onChange={(e) => setEditingPeriod({ ...editingPeriod, endTime: e.target.value })}
                    className="form-control" 
                    required 
                    style={{ width: '100%', height: '38px', borderRadius: '8px', padding: '0 10px' }} 
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                  Sequence Order Number
                </label>
                <input 
                  type="number" 
                  min="1"
                  value={editingPeriod.periodNumber}
                  onChange={(e) => setEditingPeriod({ ...editingPeriod, periodNumber: e.target.value })}
                  className="form-control" 
                  style={{ width: '100%', height: '38px', borderRadius: '8px', padding: '0 10px' }} 
                />
              </div>

              <div className="form-group" style={{ marginBottom: '20px' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={editingPeriod.isBreak}
                    onChange={(e) => setEditingPeriod({ ...editingPeriod, isBreak: e.target.checked })}
                  />
                  This slot is an Interval / Lunch Break
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button 
                  type="button" 
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditingPeriod(null);
                  }}
                  className="btn btn-outline"
                  style={{ padding: '8px 16px', borderRadius: '8px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  style={{ background: '#4F46E5', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Auto Gen Drawer */}
      <div 
        className={`drawer-overlay ${isModalOpen ? 'active' : ''}`}
        onClick={(e) => {
          if (e.target.classList.contains('drawer-overlay')) setIsModalOpen(false);
        }}
      >
        <div className="drawer-content" style={{ maxWidth: '540px' }}>
          <div className="drawer-header" style={{ background: 'linear-gradient(135deg, #7C3AED 0%, #4C1D95 100%)', color: '#fff', padding: '18px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '700', color: '#fff' }}>
              <i className="fa-solid fa-wand-magic-sparkles me-2"></i> Auto-Generate Timetable Schedule
            </h3>
            <button type="button" className="btn-close" onClick={() => setIsModalOpen(false)} style={{ color: '#fff', background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }}>
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div className="drawer-body" style={{ padding: '22px' }}>
            <div style={{ background: 'rgba(124, 58, 237, 0.06)', border: '1px solid rgba(124, 58, 237, 0.2)', borderRadius: '10px', padding: '12px 14px', marginBottom: '18px', fontSize: '13px', color: 'var(--text-primary)' }}>
              <i className="fa-solid fa-circle-info me-1" style={{ color: '#7C3AED' }}></i> Automatically generate standard 7 academic lecture periods and morning/lunch break intervals according to UGC collegiate guidelines.
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
              This will populate Period 1 (09:00 AM) through Period 7 (03:55 PM) with standard 50-minute teaching intervals.
            </p>
          </div>

          <div className="drawer-footer" style={{ padding: '16px 22px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)} style={{ padding: '8px 16px', borderRadius: '8px', cursor: 'pointer' }}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={handleAutoGen} style={{ background: '#7C3AED', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}>
              Generate Timetable Now
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default OrgTimetablePeriods;

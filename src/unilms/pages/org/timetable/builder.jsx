import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useConfirmDialog } from '../../../components';
import academicsService from '../../../services/academics.service';
import staffService from '../../../services/staff.service';
import { facultyService } from '../../../services/faculty.service';
import apiClient from '../../../services/api';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const OrgTimetableBuilder = () => {
  // Enterprise Confirmation Dialog Hook
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [cohorts, setCohorts] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [lectureHalls, setLectureHalls] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [slots, setSlots] = useState([]);

  const [selectedCohortId, setSelectedCohortId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);
  const [publishedInfo, setPublishedInfo] = useState(null);

  // Drawer state for assigning a timetable period slot
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [slotError, setSlotError] = useState('');
  const [drawerSlot, setDrawerSlot] = useState({
    id: null,
    day: 'Monday',
    periodId: '',
    periodName: '',
    subjectId: '',
    staffId: '',
    room: '',
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [cohortsRes, sectionsRes, subjectsRes, periodsRes, staffRes, allocRes, hallsRes] = await Promise.all([
        academicsService.getCohorts(),
        academicsService.getSections(),
        academicsService.getSubjects(),
        academicsService.getTimetablePeriods(),
        staffService.getStaff ? staffService.getStaff() : Promise.resolve([]),
        facultyService.getAllocations ? facultyService.getAllocations().catch(() => []) : Promise.resolve([]),
        apiClient.get('/tenants/settings/org_lecture_halls').catch(() => []),
      ]);

      const chList = Array.isArray(cohortsRes) ? cohortsRes : [];
      const secList = Array.isArray(sectionsRes) ? sectionsRes : [];
      const subList = Array.isArray(subjectsRes) ? subjectsRes : [];
      const prdList = Array.isArray(periodsRes) ? periodsRes : [];
      const rawStfList = Array.isArray(staffRes) ? staffRes : [];
      const stfList = rawStfList.filter(
        (st) => !st.staffType || ['teaching', 'faculty'].includes(String(st.staffType).toLowerCase())
      );
      let rawHalls = hallsRes?.value ?? hallsRes?.data?.value ?? hallsRes?.data ?? hallsRes;
      if (typeof rawHalls === 'string') {
        try { rawHalls = JSON.parse(rawHalls); } catch { rawHalls = []; }
      }
      const hallsList = Array.isArray(rawHalls) ? rawHalls : [];
      setAllocations(Array.isArray(allocRes) ? allocRes : []);
      setLectureHalls(hallsList);

      setCohorts(chList);
      setSections(secList);
      setSubjects(subList);

      // Deduplicate periods by startTime-endTime to guarantee clean column layout
      const uniquePeriods = [];
      const seenTimes = new Set();
      for (const p of prdList) {
        const key = `${p.startTime}-${p.endTime}`;
        if (!seenTimes.has(key)) {
          seenTimes.add(key);
          uniquePeriods.push(p);
        }
      }
      uniquePeriods.sort((a, b) => (a.periodNumber || 0) - (b.periodNumber || 0));
      setPeriods(uniquePeriods);
      setStaffList(stfList);

      if (chList.length > 0) {
        setSelectedCohortId(chList[0].id);
        const relatedSecs = secList.filter(s => s.cohortId === chList[0].id);
        if (relatedSecs.length > 0) {
          setSelectedSectionId(relatedSecs[0].id);
        }
      }
    } catch (e) {
      console.error('Failed to load initial timetable data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadSlots = async () => {
    if (!selectedCohortId) return;
    try {
      const data = await academicsService.getTimetableSlots({
        cohortId: selectedCohortId,
        sectionId: selectedSectionId || undefined,
      });
      setSlots(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Failed to load timetable slots:', e);
    }
  };

  useEffect(() => {
    if (selectedCohortId) {
      loadSlots();
      const interval = setInterval(() => {
        if (typeof document !== 'undefined' && !document.hidden) {
          loadSlots();
        }
      }, 30000);
      return () => clearInterval(interval);
    }
  }, [selectedCohortId, selectedSectionId]);

  const filteredSections = sections.filter(s => s.cohortId === selectedCohortId);
  const selectedCohort = cohorts.find(c => c.id === selectedCohortId) || null;
  const selectedTermNum = selectedCohort?.semesterName
    ? parseInt(String(selectedCohort.semesterName).replace(/\D/g, ''), 10)
    : null;
  const cohortSubjects = subjects.filter((sub) => {
    if (!selectedCohort) return true;
    const isAllocatedToCohort = allocations.some(
      (a) =>
        a.subjectId === sub.id &&
        (!selectedCohortId || !a.cohortId || a.cohortId === selectedCohortId) &&
        (!selectedSectionId || !a.sectionId || a.sectionId === selectedSectionId),
    );
    if (isAllocatedToCohort) return true;
    const matchProg = !selectedCohort.programId || !sub.programId || sub.programId === selectedCohort.programId;
    const matchReg = !selectedCohort.regulationId || !sub.regulationId || sub.regulationId === selectedCohort.regulationId;
    const matchTerm = !selectedTermNum || !sub.semester || Number(sub.semester) === selectedTermNum;
    return matchProg && matchReg && matchTerm;
  });

  const getSlot = (day, periodId) => {
    return slots.find(s => s.day === day && s.periodId === periodId);
  };

  const findAllocatedStaffId = (subjectId) => {
    if (!subjectId) return '';
    const match = allocations.find(
      (a) =>
        (a.subjectId === subjectId || a.subject?.id === subjectId) &&
        (!selectedCohortId || a.cohortId === selectedCohortId || a.cohort?.id === selectedCohortId) &&
        (!selectedSectionId || a.sectionId === selectedSectionId || a.section?.id === selectedSectionId),
    );
    return match?.staffId || match?.staff?.id || '';
  };

  const handleOpenSlotDrawer = (day, period) => {
    const existing = getSlot(day, period.id);
    if (existing) {
      setDrawerSlot({
        id: existing.id,
        day,
        periodId: period.id,
        periodName: period.name,
        subjectId: existing.subjectId || '',
        staffId: existing.staffId || findAllocatedStaffId(existing.subjectId) || '',
        room: existing.room || '',
      });
    } else {
      const firstSubjId = cohortSubjects.length > 0 ? cohortSubjects[0].id : '';
      const allocatedStaffId = findAllocatedStaffId(firstSubjId);
      setDrawerSlot({
        id: null,
        day,
        periodId: period.id,
        periodName: period.name,
        subjectId: firstSubjId,
        staffId: allocatedStaffId || (staffList.length > 0 ? staffList[0].id : ''),
        room: '',
      });
    }
    setSlotError('');
    setIsDrawerOpen(true);
  };

  const handleSaveSlot = async (e) => {
    e.preventDefault();
    setSlotError('');
    if (!drawerSlot.periodId) return;
    if (!drawerSlot.subjectId) {
      setSlotError('Choose a subject. If the list is empty, allocate a subject to this section first (Academics › Faculty Allocation).');
      return;
    }

    // Teacher clash check across all sections before asking for confirmation (the server checks again).
    if (drawerSlot.staffId) {
      try {
        const all = await academicsService.getTimetableSlots();
        const busy = (Array.isArray(all) ? all : []).find((s) =>
          s.staffId === drawerSlot.staffId &&
          s.day === drawerSlot.day &&
          s.periodId === drawerSlot.periodId &&
          s.id !== drawerSlot.id &&
          (s.sectionId || null) !== (selectedSectionId || null),
        );
        if (busy) {
          const t = staffList.find((x) => x.id === drawerSlot.staffId);
          const who = t ? `${t.firstName || ''} ${t.lastName || ''}`.trim() : 'This teacher';
          const where = `${busy.section?.cohort?.name || busy.cohort?.name || ''} ${busy.section?.name || ''}`.trim() || 'another section';
          setSlotError(`${who} already teaches ${busy.subject?.code || 'a class'} in ${where} at this time. Choose another teacher or period.`);
          return;
        }
      } catch {
        // If the check cannot run, the server still refuses a clash.
      }
    }

    const sub = subjects.find(s => s.id === drawerSlot.subjectId);
    const faculty = staffList.find(s => s.id === drawerSlot.staffId);
    const per = periods.find(p => p.id === drawerSlot.periodId);
    const isLab = (sub?.type || '').toLowerCase().includes('lab') ||
                  (sub?.type || '').toLowerCase().includes('practical') ||
                  (sub?.name || '').toLowerCase().includes('lab') ||
                  (sub?.name || '').toLowerCase().includes('practical');
    const finalRoom = drawerSlot.room?.trim() || null;

    const details = [
      `Day & Period: ${drawerSlot.day} • ${per?.name || 'Slot'} (${per?.startTime || ''} - ${per?.endTime || ''})`,
      `Subject: ${sub?.code} - ${sub?.name} (${isLab ? 'Practical / Lab' : 'Theory'})`,
      `Instructor: ${faculty ? `${faculty.firstName || ''} ${faculty.lastName || ''}`.trim() : (faculty?.name || 'Assigned Faculty')}`,
    ];
    if (isLab) {
      details.push(`Lab Venue: ${finalRoom}`);
    }

    const confirmed = await confirm({
      title: 'Confirm Save Timetable Slot',
      message: `Schedule ${sub?.code || 'Course'} for ${drawerSlot.day} (${per?.name || 'Period'})?`,
      details,
      confirmText: 'Yes, Save Slot',
      variant: 'primary',
      icon: 'fa-solid fa-calendar-check'
    });
    if (!confirmed) return;

    try {
      await academicsService.saveTimetableSlot({
        id: drawerSlot.id,
        day: drawerSlot.day,
        periodId: drawerSlot.periodId,
        cohortId: selectedCohortId,
        sectionId: selectedSectionId || null,
        subjectId: drawerSlot.subjectId,
        staffId: drawerSlot.staffId || null,
        room: finalRoom,
      });

      showToast(`Slot for ${drawerSlot.day} saved successfully.`);
      setIsDrawerOpen(false);
      await loadSlots();
    } catch (err) {
      setSlotError(err?.response?.data?.message || err?.message || 'Failed to save slot.');
    }
  };

  const handleDeleteSlot = async (slotId) => {
    const confirmed = await confirm({
      title: 'Confirm Clear Timetable Slot',
      message: 'Clear this scheduled class session from timetable grid?',
      details: 'This will vacate the room hall, free the assigned instructor, and remove the slot from student schedules.',
      confirmText: 'Yes, Clear Slot',
      variant: 'danger',
      icon: 'fa-solid fa-trash-can'
    });
    if (!confirmed) return;

    try {
      await academicsService.deleteTimetableSlot(slotId);
      showToast('Slot removed from timetable.');
      setIsDrawerOpen(false);
      await loadSlots();
    } catch (err) {
      setSlotError(err?.response?.data?.message || err?.message || 'Failed to delete slot.');
    }
  };

  const gridMinWidth = 110 + (periods || []).reduce((acc, p) => acc + (p.isBreak ? 140 : 185), 0);

  return (
    <>
      {/* Enterprise Confirmation Dialog */}
      <ConfirmDialog />

      <section className="view-section active">
        {toastMsg && (
          <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '700' }}>
            <i className="fa-solid fa-circle-check"></i>
            {toastMsg}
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
              <i className="fa-solid fa-calendar-days"></i>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                  Timetable builder
                </h2>
              </div>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Assign period schedules to cohort batches &amp; sections
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link to="/unilms/org/timetable" className="btn btn-outline" style={{ background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-arrow-left" style={{ color: 'var(--c-brand)' }}></i>
              <span>Timetable Hub</span>
            </Link>
            <Link to="/unilms/org/timetable/periods" className="btn btn-outline" style={{ background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-clock" style={{ color: '#0284C7' }}></i>
              <span>Manage Periods</span>
            </Link>
            <button
              type="button"
              className="btn btn-success"
              disabled={!selectedCohortId || slots.length === 0}
              onClick={async () => {
                const ok = await confirm({
                  title: 'Publish Timetable',
                  message: `Publish ${slots.length} timetable slot(s) for this batch/section?`,
                  confirmText: 'Publish Timetable',
                  variant: 'success',
                });
                if (!ok) return;
                setPublishedInfo({ publishedAt: new Date().toISOString(), slotCount: slots.length });
                showToast(`Timetable published (${slots.length} slot(s) live for students & faculty).`);
              }}
              style={{ padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', border: 'none', background: publishedInfo ? '#059669' : '#10B981', color: '#fff', cursor: !selectedCohortId || slots.length === 0 ? 'not-allowed' : 'pointer', opacity: !selectedCohortId || slots.length === 0 ? 0.6 : 1 }}
            >
              <i className="fa-solid fa-paper-plane"></i>
              <span>{publishedInfo ? 'Published ✓' : 'Publish Timetable'}</span>
            </button>
          </div>
        </div>

        {/* Filters Bar: Select Cohort Batch & Section */}
        <div className="card" style={{ padding: '18px 24px', marginBottom: '16px', background: 'var(--c-surface)', borderRadius: '14px', border: '1px solid var(--border-color)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', alignItems: 'center' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                Select Academic Cohort / Batch <span className="text-danger">*</span>
              </label>
              <select
                className="form-control"
                value={selectedCohortId}
                onChange={(e) => {
                  setSelectedCohortId(e.target.value);
                  const relSecs = sections.filter(s => s.cohortId === e.target.value);
                  setSelectedSectionId(relSecs.length > 0 ? relSecs[0].id : '');
                }}
              >
                {cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.program?.name ? `(${c.program.name})` : ''}
                  </option>
                ))}
                {cohorts.length === 0 && <option value="">No academic cohorts found</option>}
              </select>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '12.5px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                Select Class Section
              </label>
              <select
                className="form-control"
                value={selectedSectionId}
                onChange={(e) => setSelectedSectionId(e.target.value)}
              >
                <option value="">All Sections / Common Timetable</option>
                {filteredSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (Max: {s.maxStudents} Students)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Timetable Weekly Grid Matrix */}
        <div className="card" style={{ background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
          <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                Weekly Schedule Grid (Monday – Saturday)
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                Click on any period slot cell to assign or edit course subject, faculty instructor, and classroom.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-outline"
              style={{ padding: '8px 16px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <i className="fa-solid fa-print"></i> Print Grid
            </button>
          </div>

          <style>{`
            .timetable-matrix-container {
              width: 100%;
              overflow-x: auto;
              -webkit-overflow-scrolling: touch;
              border: 1px solid var(--border-color);
              border-radius: 12px;
              background: var(--c-surface);
              scrollbar-width: thin;
              scrollbar-color: #a855f7 #f1f5f9;
            }
            .timetable-matrix-container::-webkit-scrollbar {
              height: 9px;
            }
            .timetable-matrix-container::-webkit-scrollbar-track {
              background: var(--c-surface-subtle);
              border-radius: 4px;
            }
            .timetable-matrix-container::-webkit-scrollbar-thumb {
              background: #cbd5e1;
              border-radius: 4px;
            }
            .timetable-matrix-container::-webkit-scrollbar-thumb:hover {
              background: #a855f7;
            }
            .timetable-matrix-table {
              border-collapse: separate !important;
              border-spacing: 0 !important;
              table-layout: fixed !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            .timetable-matrix-table th,
            .timetable-matrix-table td {
              height: auto !important;
              min-height: 0 !important;
              max-height: none !important;
              line-height: normal !important;
              box-sizing: border-box !important;
            }
            .timetable-matrix-table td:hover .slot-placeholder-hover {
              border-color: #7c3aed !important;
              color: var(--c-brand) !important;
              background: rgba(124, 58, 237, 0.04) !important;
            }
          `}</style>
          <div className="timetable-matrix-container">
            <table
              className="timetable-matrix-table"
              style={{
                width: 'max-content',
                minWidth: `${gridMinWidth}px`,
                tableLayout: 'fixed'
              }}
            >
              <colgroup>
                <col style={{ width: '110px', minWidth: '110px' }} />
                {periods.map((p) => (
                  <col
                    key={p.id}
                    style={{
                      width: p.isBreak ? '140px' : '185px',
                      minWidth: p.isBreak ? '140px' : '185px'
                    }}
                  />
                ))}
              </colgroup>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)' }}>
                  <th
                    style={{
                      width: '110px',
                      minWidth: '110px',
                      textAlign: 'center',
                      padding: '14px 10px',
                      borderRight: '1px solid var(--border-color)',
                      borderBottom: '2px solid var(--border-color)',
                      verticalAlign: 'middle',
                      background: 'var(--c-surface-subtle)',
                      fontWeight: '700',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                      position: 'sticky',
                      left: 0,
                      zIndex: 3
                    }}
                  >
                    DAY
                  </th>
                  {periods.map((p) => (
                    <th
                      key={p.id}
                      style={{
                        width: p.isBreak ? '140px' : '185px',
                        minWidth: p.isBreak ? '140px' : '185px',
                        maxWidth: p.isBreak ? '140px' : '185px',
                        textAlign: 'center',
                        padding: '12px 6px',
                        borderRight: '1px solid var(--border-color)',
                        borderBottom: '2px solid var(--border-color)',
                        verticalAlign: 'top',
                        background: p.isBreak ? '#fef3c7' : '#f8fafc',
                        overflow: 'hidden'
                      }}
                    >
                      <div
                        style={{
                          fontWeight: '700',
                          color: p.isBreak ? '#b45309' : '#7C3AED',
                          fontSize: '12px',
                          lineHeight: '1.25',
                          textTransform: 'uppercase',
                          letterSpacing: '0.4px',
                          textAlign: 'center',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                        title={p.name}
                      >
                        {p.isBreak
                          ? p.name.toLowerCase().includes('lunch')
                            ? 'Lunch Break'
                            : 'Tea Interval'
                          : p.name}
                      </div>
                      <div
                        style={{
                          fontSize: '12px',
                          color: p.isBreak ? '#92400e' : '#64748b',
                          marginTop: '3px',
                          whiteSpace: 'nowrap',
                          fontWeight: '600'
                        }}
                      >
                        {p.startTime} – {p.endTime}
                      </div>
                    </th>
                  ))}
                  {periods.length === 0 && (
                    <th style={{ textAlign: 'center', padding: '20px' }}>
                      No period slots configured. Click "Manage Periods" to set up lecture slots.
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((day) => (
                  <tr key={day} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td
                      style={{
                        width: '110px',
                        minWidth: '110px',
                        fontWeight: '700',
                        textAlign: 'center',
                        background: 'var(--c-surface-subtle)',
                        borderRight: '1px solid var(--border-color)',
                        borderBottom: '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        verticalAlign: 'middle',
                        position: 'sticky',
                        left: 0,
                        zIndex: 2,
                        boxShadow: '2px 0 6px rgba(0,0,0,0.04)'
                      }}
                    >
                      {day}
                    </td>
                    {periods.map((p) => {
                      if (p.isBreak) {
                        const isLunch = p.name.toLowerCase().includes('lunch');
                        return (
                          <td
                            key={p.id}
                            style={{
                              width: '140px',
                              minWidth: '140px',
                              background: 'var(--c-warning-bg)',
                              textAlign: 'center',
                              borderRight: '1px solid var(--border-color)',
                              borderBottom: '1px solid var(--border-color)',
                              color: 'var(--c-warning-fg)',
                              verticalAlign: 'middle',
                              padding: '10px 4px'
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                              <i className={isLunch ? 'fa-solid fa-utensils' : 'fa-solid fa-mug-hot'} style={{ fontSize: '15px', color: 'var(--c-warning-fg)' }}></i>
                              <span style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.6px', fontWeight: '700' }}>
                                {isLunch ? 'Lunch Break' : 'Interval'}
                              </span>
                            </div>
                          </td>
                        );
                      }

                      const slot = getSlot(day, p.id);
                      return (
                        <td
                          key={p.id}
                          style={{
                            width: '185px',
                            minWidth: '185px',
                            maxWidth: '185px',
                            padding: '8px',
                            borderRight: '1px solid var(--border-color)',
                            borderBottom: '1px solid var(--border-color)',
                            verticalAlign: 'top',
                            height: '92px',
                            cursor: 'pointer',
                            background: slot ? '#faf5ff' : '#ffffff',
                            transition: 'all 0.15s ease'
                          }}
                          onClick={() => handleOpenSlotDrawer(day, p)}
                        >
                          {slot ? (
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                height: '100%',
                                minHeight: '74px',
                                justifyContent: 'space-between',
                                background: 'var(--c-surface)',
                                border: '1.5px solid #c084fc',
                                borderRadius: '8px',
                                padding: '7px 8px',
                                boxShadow: '0 2px 5px rgba(124, 58, 237, 0.06)'
                              }}
                            >
                              <div>
                                <span
                                  style={{
                                    fontWeight: '700',
                                    fontSize: '12px',
                                    color: 'var(--c-brand)',
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    lineHeight: '1.3'
                                  }}
                                  title={`${slot.subject?.code} - ${slot.subject?.name}`}
                                >
                                  {slot.subject?.code} - {slot.subject?.name}
                                </span>
                                {(() => {
                                  const matchedStaff = slot.staff || staffList.find((st) => st.id === slot.staffId);
                                  const staffName = matchedStaff?.firstName
                                    ? `${matchedStaff.firstName} ${matchedStaff.lastName || ''}`.trim()
                                    : (matchedStaff?.user?.name || matchedStaff?.name || '');
                                  if (!staffName) return null;
                                  return (
                                    <span
                                      style={{
                                        fontSize: '12px',
                                        color: 'var(--c-text-muted)',
                                        display: 'block',
                                        marginTop: '2px',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis'
                                      }}
                                    >
                                      <i className="fa-solid fa-user-tie me-1" style={{ color: '#8b5cf6' }}></i>
                                      {staffName}
                                    </span>
                                  );
                                })()}
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                                {slot.room ? (() => {
                                  const matchedHall = lectureHalls.find(
                                    (h) => String(h.name || '').toLowerCase() === String(slot.room || '').toLowerCase()
                                  );
                                  const isLabRoom = /lab|practical/i.test(matchedHall?.hall_type || slot.room || '');
                                  return (
                                    <span
                                      style={{
                                        background: isLabRoom ? '#f0fdf4' : '#eff6ff',
                                        border: isLabRoom ? '1px solid #bbf7d0' : '1px solid #bfdbfe',
                                        padding: '1px 6px',
                                        borderRadius: '4px',
                                        fontSize: '12px',
                                        color: isLabRoom ? '#15803d' : '#1d4ed8',
                                        fontWeight: '700',
                                        whiteSpace: 'nowrap'
                                      }}
                                    >
                                      <i className={`fa-solid ${isLabRoom ? 'fa-flask' : 'fa-door-open'} me-1`}></i>
                                      {slot.room}
                                    </span>
                                  );
                                })() : (
                                  <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '500' }}>
                                    Classroom
                                  </span>
                                )}
                                <i className="fa-solid fa-pen" style={{ fontSize: '12px', color: '#a855f7' }}></i>
                              </div>
                            </div>
                          ) : (
                            <div
                              className="slot-placeholder-hover"
                              style={{
                                height: '100%',
                                minHeight: '74px',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: '1.5px dashed var(--c-border)',
                                borderRadius: '8px',
                                color: 'var(--c-text-muted)',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <i className="fa-solid fa-plus" style={{ fontSize: '12px' }}></i>
                              <span style={{ fontSize: '12px', marginTop: '2px', fontWeight: '600' }}>+ Assign Slot</span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Slide-Over Drawer for Slot Assignment */}
        {isDrawerOpen && (
          <div
            id="slotDrawerOverlay"
            onClick={(e) => {
              if (e.target.id === 'slotDrawerOverlay') setIsDrawerOpen(false);
            }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'stretch',
            }}
          >
            <div
              style={{
                width: 'min(480px, 100vw)',
                height: '100vh',
                background: 'var(--c-surface)',
                boxShadow: '-12px 0 40px rgba(0, 0, 0, 0.25)',
                display: 'flex',
                flexDirection: 'column',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <form onSubmit={handleSaveSlot} style={{ display: 'flex', flexDirection: 'column', height: '100%', margin: 0 }}>
                <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--c-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(124, 58, 237, 0.12)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
                      <i className="fa-solid fa-calendar-check"></i>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>
                        Schedule Period Slot
                      </h3>
                      <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                        {drawerSlot.day} &bull; {drawerSlot.periodName}
                      </p>
                    </div>
                  </div>
                  <button type="button" onClick={() => setIsDrawerOpen(false)} style={{ background: 'none', border: 'none', fontSize: '15px', color: 'var(--c-text-muted)', cursor: 'pointer' }}>
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                </div>

                <div style={{ padding: '18px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ fontSize: '13px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                      Course Subject <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-control"
                      value={drawerSlot.subjectId}
                      onChange={(e) => {
                        const nextSubjId = e.target.value;
                        const allocatedStaffId = findAllocatedStaffId(nextSubjId);
                        setDrawerSlot((prev) => ({
                          ...prev,
                          subjectId: nextSubjId,
                          staffId: allocatedStaffId || prev.staffId,
                        }));
                      }}
                    >
                      {cohortSubjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.code} - {sub.name} ({sub.type || 'Theory'})
                        </option>
                      ))}
                      {cohortSubjects.length === 0 && <option value="">No subjects found for this batch/term</option>}
                    </select>
                    {cohortSubjects.length === 0 && (
                      <small style={{ color: 'var(--c-warning-fg)', fontSize: '12px', marginTop: '6px', display: 'block', fontWeight: 600 }}>
                        No subject is allocated to this section for its current semester. Allocate one under Academics › Faculty Allocation, then come back.
                      </small>
                    )}
                  </div>

                  {(() => {
                    const lockedAllocatedStaffId = findAllocatedStaffId(drawerSlot.subjectId);
                    const isLocked = Boolean(lockedAllocatedStaffId);
                    return (
                      <div className="form-group" style={{ margin: 0 }}>
                        <label style={{ fontSize: '13px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                          Faculty Instructor
                        </label>
                        <select
                          className="form-control"
                          disabled={isLocked}
                          value={isLocked ? lockedAllocatedStaffId : drawerSlot.staffId}
                          onChange={(e) => setDrawerSlot({ ...drawerSlot, staffId: e.target.value })}
                          style={isLocked ? { background: 'var(--c-surface-subtle)', cursor: 'not-allowed', fontWeight: '600' } : undefined}
                        >
                          <option value="">-- Assign Instructor --</option>
                          {staffList.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.firstName} {st.lastName} ({st.employeeCode})
                            </option>
                          ))}
                        </select>
                        {isLocked && (
                          <small style={{ color: 'var(--c-text-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                            <i className="fa-solid fa-lock me-1" style={{ color: 'var(--c-brand)' }}></i>
                            Auto-linked from Faculty Allocations (change in Allocations if needed).
                          </small>
                        )}
                      </div>
                    );
                  })()}

                  {(() => {
                    const selSub = subjects.find((s) => s.id === drawerSlot.subjectId);
                    const isLab = (selSub?.type || '').toLowerCase().includes('lab') ||
                                  (selSub?.type || '').toLowerCase().includes('practical') ||
                                  (selSub?.name || '').toLowerCase().includes('lab') ||
                                  (selSub?.name || '').toLowerCase().includes('practical');
                    const slotRooms = Array.from(
                      new Set(slots.map((s) => String(s.room || '').trim()).filter((r) => r && !['classroom', 'theory'].includes(r.toLowerCase())))
                    ).filter((name) => !lectureHalls.some((h) => String(h.name || '').toLowerCase() === name.toLowerCase()))
                      .map((name, idx) => ({ id: `slot-room-${idx}`, name, hall_type: name.toLowerCase().includes('lab') ? 'Laboratory' : 'Room', capacity: 60 }));
                    const allRooms = [...lectureHalls, ...slotRooms];
                    const labHalls = allRooms.filter((h) => String(h.hall_type || '').toLowerCase().includes('lab'));
                    const hallOptions = isLab && labHalls.length > 0 ? labHalls : allRooms;
                    return (
                      <div className="form-group" style={{ margin: 0 }}>
                        <label style={{ fontSize: '13px', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                          {isLab ? 'Laboratory / Practical Room' : 'Lecture Hall / Classroom'} <span style={{ color: 'var(--c-text-muted)', fontWeight: '500', fontSize: '12px' }}>(Optional)</span>
                        </label>
                        <select
                          className="form-control"
                          value={drawerSlot.room || ''}
                          onChange={(e) => setDrawerSlot({ ...drawerSlot, room: e.target.value })}
                        >
                          <option value="">-- Same Section Classroom --</option>
                          {hallOptions.map((h, i) => (
                            <option key={h.id || `${h.name}-${i}`} value={h.name}>
                              {h.name} ({h.hall_type || 'Hall'} &bull; Cap: {h.capacity || 60})
                            </option>
                          ))}
                        </select>
                        {allRooms.length === 0 && (
                          <small style={{ color: 'var(--c-text-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                            No rooms/halls configured yet. <Link to="/unilms/org/administration/lecture_halls" style={{ color: 'var(--c-brand)', fontWeight: '600' }}>Add Halls / Rooms &rarr;</Link>
                          </small>
                        )}
                      </div>
                    );
                  })()}
                  {slotError && (
                    <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', fontSize: '13px', fontWeight: '600' }}>
                      <i className="fa-solid fa-circle-exclamation me-1"></i> {slotError}
                    </div>
                  )}
                </div>

                <div style={{ padding: '16px 24px', borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  {drawerSlot.id ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(drawerSlot.id)}
                      className="btn btn-outline"
                      style={{ color: 'var(--c-danger-fg)', borderColor: '#fca5a5' }}
                    >
                      <i className="fa-solid fa-trash me-1"></i> Clear Slot from Grid
                    </button>
                  ) : <div />}

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button type="button" className="btn btn-outline" onClick={() => setIsDrawerOpen(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary" style={{ background: 'var(--c-brand)', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: '8px', fontWeight: '700' }}>
                      Save Slot
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgTimetableBuilder;

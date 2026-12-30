import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';
import academicsService from '../../../services/academics.service';
import staffService from '../../../services/staff.service';

const OrgAcademicsSections = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [sections, setSections] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [ctModal, setCtModal] = useState(null); // { sec, staffId }
  const [ctSaving, setCtSaving] = useState(false);
  const [pageError, setPageError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [programId, setProgramId] = useState('');
  const [cohortId, setCohortId] = useState('');
  const [maxStudents, setMaxStudents] = useState(60);
  const [isActive, setIsActive] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  const pagination = useTablePagination(sections, 10);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [secData, chData, prData, stData] = await Promise.all([
        academicsService.getSections(),
        academicsService.getCohorts(),
        academicsService.getPrograms(),
        staffService.getStaff().catch(() => []),
      ]);

      setSections(Array.isArray(secData) ? secData : []);
      setStaffList(Array.isArray(stData) ? stData : (stData?.data || []));

      if (Array.isArray(chData)) {
        setCohorts(chData);
      }

      if (Array.isArray(prData)) {
        setPrograms(prData);
        if (prData.length > 0 && !programId) {
          setProgramId(prData[0].id);
        }
      }
    } catch (err) {
      console.error('Error fetching sections or programs:', err);
      setSections([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Escape key listener for slide-over drawer (Mandatory Rule 2)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isModalOpen) {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const openAddModal = () => {
    setEditingId(null);
    setName('');
    const firstProgId = programs[0]?.id || '';
    setProgramId(firstProgId);
    const firstCohort = cohorts.find((c) => c.programId === firstProgId || c.program?.id === firstProgId);
    setCohortId(firstCohort?.id || '');
    setMaxStudents(60);
    setIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (sec) => {
    setEditingId(sec.id);
    setName(sec.name);
    const pId = sec.cohort?.program?.id || sec.cohort?.programId || (programs[0] ? programs[0].id : '');
    setProgramId(pId);
    setCohortId(sec.cohortId || sec.cohort?.id || '');
    setMaxStudents(sec.maxStudents ?? sec.max_students ?? 60);
    setIsActive(sec.status === 'active' || Boolean(sec.is_active));
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setName('');
    setCohortId('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const targetProgram = programs.find((p) => p.id === programId) || programs[0];
    const targetProgramId = targetProgram ? targetProgram.id : programId;
    const matchingCohort =
      cohorts.find((c) => c.id === cohortId) ||
      cohorts.find((c) => c.programId === targetProgramId || c.program?.id === targetProgramId);
    const targetCohortId = matchingCohort?.id || cohortId;

    // Check duplicate section within this specific Batch (Cohort)
    const isDuplicate = sections.some((s) => {
      const sCohortId = s.cohortId || s.cohort?.id;
      return (
        sCohortId === targetCohortId &&
        s.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
        s.id !== editingId
      );
    });

    if (isDuplicate) {
      setPageError(`Conflict: "${trimmedName}" already exists in ${matchingCohort ? matchingCohort.name : 'this batch'}. Please use a unique section name (e.g. Section B, Section C).`);
      return;
    }

    setPageError('');
    try {
      const payload = {
        programId: targetProgramId,
        cohortId: targetCohortId || undefined,
        name: trimmedName,
        maxStudents: Number(maxStudents),
        status: isActive ? 'active' : 'inactive',
      };

      if (editingId) {
        await academicsService.updateSection(editingId, payload);
      } else {
        await academicsService.createSection(payload);
      }
      await loadData();
      closeModal();
    } catch (err) {
      setPageError('Failed to save section: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: 'Delete Class Section',
      message: 'Are you sure you want to delete this class section?',
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (ok) {
      try {
        await academicsService.deleteSection(id);
        await loadData();
      } catch (err) {
        setPageError('Failed to delete section: ' + (err.response?.data?.message || err.message));
      }
    }
  };

  return (
    <>
      <section className="view-section active">
        {pageError && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span><i className="fa-solid fa-circle-exclamation me-2"></i>{pageError}</span>
            <button type="button" onClick={() => setPageError('')} style={{ background: 'none', border: 'none', color: '#B91C1C', cursor: 'pointer', fontWeight: 700 }}>&times;</button>
          </div>
        )}
        {/* Top Header Card matching Centralized Architecture */}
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
                background: 'linear-gradient(135deg, #0284C7, #0369A1)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.3)',
              }}
            >
              <i className="fa-solid fa-people-line"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Degree Program Sections &amp; Class Divisions
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Centralized master sections (Sec A, Sec B, Sec C) assigned to Degree Programs &amp; Departments
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              className="btn btn-primary"
              onClick={openAddModal}
              style={{
                background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                color: '#fff',
                border: 'none',
                padding: '10px 18px',
                borderRadius: '10px',
                fontWeight: '700',
                fontSize: '13px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.25)',
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>Add Program Section</span>
            </button>
            <Link
              to="/unilms/org/academics/programs"
              className="btn btn-outline"
              style={{
                background: 'var(--card-bg, #fff)',
                padding: '10px 18px',
                borderRadius: '10px',
                fontWeight: '700',
                fontSize: '13px',
                textDecoration: 'none',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                whiteSpace: 'nowrap',
              }}
            >
              <i className="fa-solid fa-graduation-cap" style={{ color: '#0284C7' }}></i>
              <span>Degree Programs</span>
            </Link>
          </div>
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Section Name</th>
                <th>Academic Degree Program</th>
                <th>Department</th>
                <th>Class Teacher</th>
                <th>Max Student Capacity</th>
                <th>Status</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <TableSkeletonLoader columns={7} rows={5} />
              ) : pagination.paginatedItems.length > 0 ? (
                pagination.paginatedItems.map((sec) => (
                  <tr key={sec.id}>
                    <td>
                      <strong style={{ color: '#0284C7', fontSize: '15px' }}>{sec.name}</strong>
                    </td>
                    <td>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {sec.cohort?.program?.name || sec.program_name || '—'}
                      </strong>
                      {sec.cohort?.program?.code && (
                        <span style={{ display: 'block', fontSize: '11.5px', color: '#64748b' }}>
                          Code: {sec.cohort.program.code}
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        style={{
                          background: '#EFF6FF',
                          color: '#1D4ED8',
                          padding: '3px 9px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '600',
                          border: '1px solid #DBEAFE',
                        }}
                      >
                        {sec.cohort?.program?.department?.name || '—'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 600, color: sec.classTeacher?.name ? '#0f172a' : '#64748b' }}>
                          {sec.classTeacher?.name ? `Class teacher: ${sec.classTeacher.name}` : 'Unassigned'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCtModal({ sec, staffId: sec.classTeacher?.staffId || '' })}
                          style={{ padding: '2px 8px', fontSize: '11.5px', fontWeight: 700, borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', color: '#4f46e5', cursor: 'pointer' }}
                        >
                          Change
                        </button>
                      </div>
                    </td>
                    <td>{sec.maxStudents ?? sec.max_students ?? 60} Students</td>
                    <td>
                      <span
                        className={`badge ${sec.status === 'active' || sec.is_active ? 'badge-success' : 'badge-warning'}`}
                        style={{ fontWeight: '600' }}
                      >
                        {sec.status === 'active' || sec.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="action-buttons" style={{ display: 'inline-flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => openEditModal(sec)}
                          title="Edit"
                        >
                          <i className="fa-solid fa-pen"></i>
                        </button>
                        <button
                          type="button"
                          className="btn-icon text-danger"
                          onClick={() => handleDelete(sec.id)}
                          title="Delete"
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                    No program sections created yet. Click "Add Program Section" to define Section A, B, etc.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <TablePagination {...pagination} itemName="sections" />
        </div>
      </section>

      {/* Right Slide-over Drawer Standard (Mandatory Rule 2) */}
      {isModalOpen && (
        <div
          onClick={closeModal}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            justifyContent: 'flex-end',
            transition: 'opacity 0.25s ease',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '520px',
              height: '100vh',
              background: 'var(--card-bg, #ffffff)',
              boxShadow: '-8px 0 32px rgba(0, 0, 0, 0.18)',
              display: 'flex',
              flexDirection: 'column',
              animation: 'slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              {/* Drawer Header */}
              <div
                style={{
                  padding: '20px 24px',
                  background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: 'rgba(255, 255, 255, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '18px',
                    }}
                  >
                    <i className="fa-solid fa-people-line"></i>
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#ffffff' }}>
                      {editingId ? 'Edit Program Section' : 'Add Program Section'}
                    </h3>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', opacity: 0.9 }}>
                      Configure centralized section breakdown and student intake capacity
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close drawer"
                  style={{
                    background: 'rgba(255, 255, 255, 0.2)',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#ffffff',
                    width: '32px',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    fontSize: '16px',
                  }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Drawer Body */}
              <div style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
                {/* Degree Program Selector */}
                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                    Select Academic Degree Program <span className="text-danger">*</span>
                  </label>
                  <select
                    name="program_id"
                    className="form-control"
                    required
                    style={{ fontSize: '13.5px', padding: '10px 14px', borderRadius: '10px', width: '100%' }}
                    value={programId}
                    onChange={(e) => {
                      const nextProgId = e.target.value;
                      setProgramId(nextProgId);
                      const firstC = cohorts.find((c) => c.programId === nextProgId || c.program?.id === nextProgId);
                      setCohortId(firstC?.id || '');
                    }}
                  >
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.code}) {p.department?.name ? `— Dept of ${p.department.name}` : ''}
                      </option>
                    ))}
                    {programs.length === 0 && <option value="">No degree programs available</option>}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                    Batch / Cohort <span className="text-danger">*</span>
                  </label>
                  <select
                    name="cohort_id"
                    className="form-control"
                    required
                    style={{ fontSize: '13.5px', padding: '10px 14px', borderRadius: '10px', width: '100%' }}
                    value={cohortId}
                    onChange={(e) => setCohortId(e.target.value)}
                  >
                    {cohorts
                      .filter((c) => !programId || c.programId === programId || c.program?.id === programId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.semesterName ? `(${c.semesterName})` : ''}
                        </option>
                      ))}
                    {cohorts.filter((c) => !programId || c.programId === programId || c.program?.id === programId).length === 0 && (
                      <option value="">No batches available for this program</option>
                    )}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                    Section Name <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    name="name"
                    className="form-control"
                    required
                    placeholder="e.g. Section A, Section B, Section C"
                    style={{ fontSize: '13.5px', padding: '10px 14px', borderRadius: '10px', width: '100%' }}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                    Maximum Student Intake Capacity
                  </label>
                  <input
                    type="number"
                    name="max_students"
                    className="form-control"
                    value={maxStudents}
                    onChange={(e) => setMaxStudents(e.target.value)}
                    min="1"
                    max="250"
                    style={{ fontSize: '13.5px', padding: '10px 14px', borderRadius: '10px', width: '100%' }}
                  />
                  <small style={{ color: 'var(--text-secondary, #64748b)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                    Default capacity is 60 students per section.
                  </small>
                </div>

                <div
                  style={{
                    background: 'var(--hover-bg, #f8fafc)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <input
                    type="checkbox"
                    id="section_active_toggle"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: '#0284C7', cursor: 'pointer' }}
                  />
                  <label htmlFor="section_active_toggle" style={{ fontSize: '13px', fontWeight: '700', cursor: 'pointer', margin: 0 }}>
                    Section Active for Allocations &amp; Timetable
                  </label>
                </div>
              </div>

              {/* Drawer Footer */}
              <div
                style={{
                  padding: '16px 24px',
                  borderTop: '1px solid var(--border-color)',
                  background: 'var(--card-bg, #ffffff)',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '12px',
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={closeModal}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '10px',
                    fontWeight: '600',
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  Cancel (Esc)
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                    border: 'none',
                    padding: '10px 22px',
                    fontWeight: '700',
                    fontSize: '13px',
                    color: '#ffffff',
                    borderRadius: '10px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 14px rgba(2, 132, 199, 0.25)',
                    cursor: 'pointer',
                  }}
                >
                  <i className="fa-solid fa-check"></i>
                  <span>{editingId ? 'Update Section' : 'Save Section'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog />
      {ctModal && (
        <div
          onClick={() => setCtModal(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', zIndex: 9998, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '420px', padding: '24px', boxShadow: '0 20px 45px rgba(15,23,42,0.2)', display: 'grid', gap: '14px' }}
          >
            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>
              Class Teacher — {ctModal.sec.cohort?.name || ''} {ctModal.sec.name}
            </h3>
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, marginBottom: '6px' }}>Select Faculty / Staff</label>
              <select
                className="form-control"
                value={ctModal.staffId}
                onChange={(e) => setCtModal((prev) => ({ ...prev, staffId: e.target.value }))}
              >
                <option value="">-- Unassigned --</option>
                {staffList
                  .filter((st) => {
                    // S12: teaching staff only. staffType comes from HR onboarding; the designation list catches desk roles saved as Teaching.
                    const type = String(st.staffType || st.staff_type || 'Teaching').toLowerCase().replace(/[^a-z]/g, '');
                    if (type && type !== 'teaching') return false;
                    const desig = String(st.designation || '').toLowerCase();
                    const nonTeaching = ['accountant', 'librarian', 'warden', 'driver', 'security', 'receptionist', 'clerk', 'peon', 'office assistant', 'storekeeper', 'hr ', 'transport', 'exam cell', 'examination officer', 'controller of exam', 'registrar', 'superintendent', 'technician', 'lab assistant', 'nurse', 'admission officer', 'front office', 'cashier'];
                    return !nonTeaching.some((kw) => desig.includes(kw));
                  })
                  .map((st) => (
                  <option key={st.id} value={st.id}>
                    {`${st.firstName || ''} ${st.lastName || ''}`.trim() || st.name || st.email}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setCtModal(null)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={ctSaving}
                className="btn btn-primary"
                style={{ background: '#4f46e5', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: '8px', fontWeight: 700 }}
                onClick={async () => {
                  setCtSaving(true);
                  try {
                    if (!ctModal.staffId) {
                      await academicsService.removeSectionClassTeacher(ctModal.sec.id);
                    } else {
                      try {
                        await academicsService.setSectionClassTeacher(ctModal.sec.id, ctModal.staffId, false);
                      } catch (err) {
                        if (err?.response?.status === 409) {
                          const data = err.response.data || {};
                          const chosen = staffList.find((s) => s.id === ctModal.staffId);
                          const newName = chosen ? `${chosen.firstName || ''} ${chosen.lastName || ''}`.trim() : 'this teacher';
                          const ok = await confirm({
                            title: 'Replace Class Teacher?',
                            message: `Replace ${data.currentTeacherName || 'current teacher'} with ${newName} as class teacher of ${data.sectionLabel || ctModal.sec.name}?`,
                            confirmText: 'Yes, Replace',
                            variant: 'warning',
                          });
                          if (!ok) { setCtSaving(false); return; }
                          await academicsService.setSectionClassTeacher(ctModal.sec.id, ctModal.staffId, true);
                        } else {
                          throw err;
                        }
                      }
                    }
                    setCtModal(null);
                    await loadData();
                  } finally {
                    setCtSaving(false);
                  }
                }}
              >
                {ctSaving ? 'Saving...' : 'Save Class Teacher'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default OrgAcademicsSections;

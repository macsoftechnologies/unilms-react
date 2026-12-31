import React, { useState, useEffect, useCallback } from 'react';
import { useConfirmDialog, downloadRowsAsExcel, IndianDateInput } from '../../../components';
import electivesService from '../../../services/electives.service';
import academicsService from '../../../services/academics.service';
import staffService from '../../../services/staff.service';
import { notify } from '../../../utils/notify';

const formatDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
};

const OrgAcademicsElectives = ({ hodMode = false }) => {
  const { confirm, promptDialog, ConfirmDialog } = useConfirmDialog();
  const [activeTab, setActiveTab] = useState(hodMode ? 'windows' : 'groups');
  const [loading, setLoading] = useState(false);

  // Reference lists
  const [programs, setPrograms] = useState([]);
  const [regulations, setRegulations] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [allSubjects, setAllSubjects] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [periods, setPeriods] = useState([]);

  // Filters
  const [filterProgramId, setFilterProgramId] = useState('');
  const [filterRegulationId, setFilterRegulationId] = useState('');
  const [filterSemester, setFilterSemester] = useState('');

  // Tab 1: Elective Groups & Subject Assignment
  const [groups, setGroups] = useState([]);
  const [groupForm, setGroupForm] = useState({
    id: '',
    programId: '',
    regulationId: '',
    semester: 1,
    name: '',
    code: '',
    category: 'PROFESSIONAL_ELECTIVE',
    minChoose: 1,
    maxChoose: 1,
    creditsRequired: '',
    trackId: '',
  });
  const [editingGroup, setEditingGroup] = useState(null);
  const [groupItems, setGroupItems] = useState([]);

  // Tab 2: Specialization Tracks
  const [tracks, setTracks] = useState([]);
  const [trackForm, setTrackForm] = useState({
    id: '',
    programId: '',
    regulationId: '',
    name: '',
    code: '',
    minCredits: 12,
    chooseInSemester: 3,
    maxStudents: '',
    status: 'ACTIVE',
  });

  // Tab 3: Registration Windows, Approvals & Bulk Assign
  const [windows, setWindows] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [winForm, setWinForm] = useState({
    cohortId: '',
    academicYearId: '',
    semester: 1,
    opensAt: '',
    closesAt: '',
    approvalMode: 'AUTO',
    status: 'OPEN',
  });
  const [bulkForm, setBulkForm] = useState({
    academicYearId: '',
    semester: 1,
    csvText: '',
  });

  // Tab 4: Elective Classes & Timetable
  const [classes, setClasses] = useState([]);
  const [classFilter, setClassFilter] = useState({ academicYearId: '', semester: 1 });
  const [assignModal, setAssignModal] = useState(null);
  const [assignForm, setAssignForm] = useState({ staffId: '', room: '', day: '', periodId: '' });

  const loadRefs = useCallback(async () => {
    try {
      const [pRes, rRes, cRes, yRes, sRes, stRes, perRes] = await Promise.all([
        academicsService.getPrograms().catch(() => []),
        academicsService.getRegulations().catch(() => []),
        academicsService.getCohorts().catch(() => []),
        academicsService.getAcademicYears().catch(() => []),
        academicsService.getSubjects().catch(() => []),
        staffService.getStaff({ limit: 300 }).catch(() => []),
        academicsService.getTimetablePeriods().catch(() => []),
      ]);
      const toArr = (r) => (
        Array.isArray(r) ? r
          : Array.isArray(r?.data) ? r.data
          : Array.isArray(r?.items) ? r.items
          : Array.isArray(r?.data?.items) ? r.data.items
          : []
      );
      const pList = toArr(pRes);
      const rList = toArr(rRes);
      const cList = toArr(cRes);
      const yList = toArr(yRes);
      const sList = toArr(sRes);
      const stList = toArr(stRes);
      const perList = toArr(perRes);
      setPrograms(pList);
      setRegulations(rList);
      setCohorts(cList);
      setAcademicYears(yList);
      setAllSubjects(sList);
      setStaffList(stList);
      setPeriods(perList);
      if (yList.length > 0) {
        const activeYr = yList.find((y) => y.isActive) || yList[0];
        setWinForm((f) => ({ ...f, academicYearId: f.academicYearId || activeYr.id }));
        setBulkForm((f) => ({ ...f, academicYearId: f.academicYearId || activeYr.id }));
        setClassFilter((f) => ({ ...f, academicYearId: f.academicYearId || activeYr.id }));
      }
    } catch {
      // ignore
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, tRes, wRes, rRes, clRes] = await Promise.all([
        electivesService.getGroups().catch(() => []),
        electivesService.getTracks().catch(() => []),
        electivesService.getWindows().catch(() => []),
        electivesService.getRegistrations().catch(() => []),
        electivesService.getClasses().catch(() => []),
      ]);
      setGroups(Array.isArray(gRes) ? gRes : gRes?.data || []);
      setTracks(Array.isArray(tRes) ? tRes : tRes?.data || []);
      setWindows(Array.isArray(wRes) ? wRes : wRes?.data || []);
      setRegistrations(Array.isArray(rRes) ? rRes : rRes?.data || []);
      setClasses(Array.isArray(clRes) ? clRes : clRes?.data || []);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load electives data.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRefs();
    loadData();
  }, [loadRefs, loadData]);

  // Handlers
  const handleSaveGroup = async (e) => {
    e.preventDefault();
    try {
      await electivesService.upsertGroup({
        ...groupForm,
        id: groupForm.id || undefined,
        semester: Number(groupForm.semester),
        minChoose: Number(groupForm.minChoose),
        maxChoose: Number(groupForm.maxChoose),
        creditsRequired: groupForm.creditsRequired === '' ? null : Number(groupForm.creditsRequired),
        trackId: groupForm.trackId || null,
      });
      notify('Elective group saved.', 'success');
      setGroupForm({
        id: '',
        programId: groupForm.programId,
        regulationId: groupForm.regulationId,
        semester: groupForm.semester,
        name: '',
        code: '',
        category: 'PROFESSIONAL_ELECTIVE',
        minChoose: 1,
        maxChoose: 1,
        creditsRequired: '',
        trackId: '',
      });
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to save elective group.', 'error');
    }
  };

  const handleDeleteGroup = async (g) => {
    const ok = await confirm({
      title: 'Delete Elective Group',
      message: `Delete group "${g.name}"? Assigned subjects will return to CORE.`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await electivesService.deleteGroup(g.id);
      notify('Elective group deleted.', 'success');
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to delete group.', 'error');
    }
  };

  const openSubjectAssigner = (g) => {
    setEditingGroup(g);
    const current = (g.subjects || []).map((s) => ({
      subjectId: s.id,
      maxSeats: s.maxSeats ?? '',
      offeredToProgramIds: Array.isArray(s.offeredToProgramIds) ? s.offeredToProgramIds : [],
    }));
    setGroupItems(current);
  };

  const toggleSubjectInGroup = (subjId) => {
    setGroupItems((prev) => {
      const exists = prev.find((i) => i.subjectId === subjId);
      if (exists) return prev.filter((i) => i.subjectId !== subjId);
      return [...prev, { subjectId: subjId, maxSeats: '', offeredToProgramIds: [] }];
    });
  };

  const handleSaveGroupSubjects = async () => {
    if (!editingGroup) return;
    try {
      await electivesService.assignSubjectsToGroup(
        editingGroup.id,
        groupItems.map((i) => ({
          subjectId: i.subjectId,
          maxSeats: i.maxSeats === '' ? null : Number(i.maxSeats),
          offeredToProgramIds: i.offeredToProgramIds,
        })),
      );
      notify(`Updated subjects for ${editingGroup.name}.`, 'success');
      setEditingGroup(null);
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update group subjects.', 'error');
    }
  };

  const handleSaveTrack = async (e) => {
    e.preventDefault();
    try {
      await electivesService.upsertTrack({
        ...trackForm,
        id: trackForm.id || undefined,
        minCredits: Number(trackForm.minCredits || 0),
        chooseInSemester: Number(trackForm.chooseInSemester || 3),
        maxStudents: trackForm.maxStudents === '' ? null : Number(trackForm.maxStudents),
      });
      notify('Specialization track saved.', 'success');
      setTrackForm({
        id: '',
        programId: trackForm.programId,
        regulationId: trackForm.regulationId,
        name: '',
        code: '',
        minCredits: 12,
        chooseInSemester: 3,
        maxStudents: '',
        status: 'ACTIVE',
      });
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to save specialization track.', 'error');
    }
  };

  const handleSaveWindow = async (e) => {
    e.preventDefault();
    try {
      const toIstIso = (v) => (v && v.length === 16 && !v.includes('+') && !v.endsWith('Z') ? `${v}:00+05:30` : v);
      await electivesService.upsertWindow({
        ...winForm,
        opensAt: toIstIso(winForm.opensAt),
        closesAt: toIstIso(winForm.closesAt),
        semester: Number(winForm.semester),
      });
      notify('Registration window saved.', 'success');
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to save window.', 'error');
    }
  };

  const handleWindowStatus = async (w, status) => {
    const ok = await confirm({
      title: `Set Window ${status}`,
      message: `Change status of ${w.cohort?.name || 'batch'} (Sem ${w.semester}) window to ${status}?`,
      confirmText: status,
    });
    if (!ok) return;
    try {
      await electivesService.updateWindowStatus(w.id, status);
      notify(`Window status changed to ${status}.`, 'success');
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update window.', 'error');
    }
  };

  const handleDecideReg = async (reg, decision) => {
    let reason = '';
    if (decision === 'REJECTED') {
      reason = await promptDialog({
        title: 'Reject Registration',
        message: `Provide a reason for rejecting ${reg.student?.rollNumber} (${reg.subject?.code}):`,
        placeholder: 'Enter reason...',
        confirmText: 'Reject',
        variant: 'danger',
      });
      if (!reason || !reason.trim()) return;
    }
    try {
      await electivesService.decideRegistration(reg.id, decision, reason);
      notify(`Registration ${decision.toLowerCase()}.`, 'success');
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Decision failed.', 'error');
    }
  };

  const handleBulkAssign = async (e) => {
    e.preventDefault();
    const lines = bulkForm.csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines.map((l) => {
      const [rollNumber, subjectCode] = l.split(/[,\t;]+/).map((s) => (s || '').trim());
      return { rollNumber, subjectCode };
    });
    if (rows.length === 0) {
      notify('Paste rows as: ROLL_NUMBER,SUBJECT_CODE (one per line).', 'warning');
      return;
    }
    try {
      const res = await electivesService.bulkAssign({
        academicYearId: bulkForm.academicYearId,
        semester: Number(bulkForm.semester),
        rows,
      });
      notify(`Bulk assign: ${res.assigned} assigned, ${res.skipped} skipped.`, res.skipped > 0 ? 'warning' : 'success');
      setBulkForm({ ...bulkForm, csvText: '' });
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Bulk assign failed.', 'error');
    }
  };

  const handleFormClasses = async () => {
    if (!classFilter.academicYearId || !classFilter.semester) {
      notify('Select academic year and semester.', 'warning');
      return;
    }
    const ok = await confirm({
      title: 'Form Elective Classes',
      message: `Create/update elective classes from approved registrations for Semester ${classFilter.semester}?`,
      confirmText: 'Form Classes',
    });
    if (!ok) return;
    try {
      const res = await electivesService.formClasses({
        academicYearId: classFilter.academicYearId,
        semester: Number(classFilter.semester),
      });
      notify(`Formed ${res.count} elective class(es).`, 'success');
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to form classes.', 'error');
    }
  };

  const handleSaveClassTeaching = async (e) => {
    e.preventDefault();
    if (!assignModal) return;
    try {
      await electivesService.assignClassTeaching(assignModal.id, assignForm);
      notify(`Updated faculty & timetable for ${assignModal.name}.`, 'success');
      setAssignModal(null);
      loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to assign class.', 'error');
    }
  };

  const exportRegistrations = () => {
    downloadRowsAsExcel(
      registrations.map((r) => ({
        RollNumber: r.student?.rollNumber || '—',
        StudentName: `${r.student?.firstName || ''} ${r.student?.lastName || ''}`.trim(),
        Program: r.student?.program?.code || '—',
        SubjectCode: r.subject?.code || '—',
        SubjectName: r.subject?.name || '—',
        Group: r.electiveGroup?.name || 'Open Elective',
        Status: r.status,
        Source: r.source,
        Date: formatDate(r.createdAt),
      })),
      'elective-registrations',
    );
  };

  const tabs = [
    { key: 'groups', label: 'Elective Groups & Subjects', icon: 'fa-solid fa-layer-group' },
    { key: 'tracks', label: 'Specialization Tracks', icon: 'fa-solid fa-route' },
    { key: 'windows', label: 'Registration & Bulk Assign', icon: 'fa-solid fa-calendar-check' },
    { key: 'classes', label: 'Elective Classes', icon: 'fa-solid fa-chalkboard-user' },
  ];

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ marginBottom: '20px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--c-text-strong)' }}>
          {hodMode ? 'Department Elective Approvals' : 'Electives & Specialization Tracks'}
        </h2>
        <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>
          {hodMode
            ? 'Review and approve or reject student elective registrations for your department.'
            : 'Configure CBCS elective baskets, MBA specialization tracks, registration windows, approvals, and shared elective classes.'}
        </p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px', background: 'var(--c-surface)', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--c-border)', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text)' }}>Filters:</span>
        <select className="form-select form-select-sm" style={{ maxWidth: '240px' }} value={filterProgramId} onChange={(e) => setFilterProgramId(e.target.value)}>
          <option value="">All Programs ({programs.length})</option>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
        </select>
        <select className="form-select form-select-sm" style={{ maxWidth: '220px' }} value={filterRegulationId} onChange={(e) => setFilterRegulationId(e.target.value)}>
          <option value="">All Regulations ({regulations.length})</option>
          {regulations.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
        </select>
        <select className="form-select form-select-sm" style={{ maxWidth: '150px' }} value={filterSemester} onChange={(e) => setFilterSemester(e.target.value)}>
          <option value="">All Semesters</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={String(s)}>Semester {s}</option>)}
        </select>
        {(filterProgramId || filterRegulationId || filterSemester) && (
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { setFilterProgramId(''); setFilterRegulationId(''); setFilterSemester(''); }}>
            Clear
          </button>
        )}
      </div>

      {!hodMode && (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px' }}>
        {tabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: active ? '1px solid #2563EB' : '1px solid #E5E7EB',
                background: active ? '#EFF6FF' : '#fff',
                color: active ? '#1D4ED8' : '#374151',
                fontWeight: active ? 700 : 600,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              <i className={`${t.icon} me-2`}></i>
              {t.label}
            </button>
          );
        })}
      </div>
      )}

      {loading && (
        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
          <i className="fa-solid fa-spinner fa-spin me-2"></i> Loading electives...
        </div>
      )}

      {/* TAB 1: ELECTIVE GROUPS */}
      {!loading && activeTab === 'groups' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          <form onSubmit={handleSaveGroup} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Create / Edit Elective Group</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <select className="form-select" value={groupForm.programId} onChange={(e) => setGroupForm({ ...groupForm, programId: e.target.value })} required>
                <option value="">-- Program * --</option>
                {programs.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
              <select className="form-select" value={groupForm.regulationId} onChange={(e) => setGroupForm({ ...groupForm, regulationId: e.target.value })} required>
                <option value="">-- Regulation * --</option>
                {regulations.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
              </select>
              <input type="number" min="1" max="12" className="form-control" placeholder="Semester *" value={groupForm.semester} onChange={(e) => setGroupForm({ ...groupForm, semester: e.target.value })} required />
              <input type="text" className="form-control" placeholder="Group Name (e.g. Prof Elective I) *" value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} required />
              <input type="text" className="form-control" placeholder="Code (e.g. PE-1) *" value={groupForm.code} onChange={(e) => setGroupForm({ ...groupForm, code: e.target.value })} required />
              <select className="form-select" value={groupForm.category} onChange={(e) => setGroupForm({ ...groupForm, category: e.target.value })}>
                <option value="PROFESSIONAL_ELECTIVE">Professional Elective</option>
                <option value="OPEN_ELECTIVE">Open Elective</option>
                <option value="SPECIALIZATION">Specialization</option>
                <option value="AUDIT">Audit Course</option>
                <option value="VALUE_ADDED">Value Added</option>
              </select>
              <input type="number" min="0" className="form-control" placeholder="Min Choose" value={groupForm.minChoose} onChange={(e) => setGroupForm({ ...groupForm, minChoose: e.target.value })} />
              <input type="number" min="1" className="form-control" placeholder="Max Choose" value={groupForm.maxChoose} onChange={(e) => setGroupForm({ ...groupForm, maxChoose: e.target.value })} />
              <select className="form-select" value={groupForm.trackId} onChange={(e) => setGroupForm({ ...groupForm, trackId: e.target.value })}>
                <option value="">No Specialization Track</option>
                {tracks.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}
              </select>
            </div>
            <button type="submit" className="btn btn-primary">{groupForm.id ? 'Update Group' : 'Save Elective Group'}</button>
          </form>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Configured Elective Groups</h4>
            <div className="table-responsive">
              <table className="table table-hover" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Code &amp; Name</th>
                    <th>Program / Reg / Sem</th>
                    <th>Category</th>
                    <th>Choose</th>
                    <th>Subjects</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {groups
                    .filter((g) => (!filterProgramId || g.programId === filterProgramId) && (!filterRegulationId || g.regulationId === filterRegulationId) && (!filterSemester || String(g.semester) === filterSemester))
                    .length === 0 ? (
                    <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No elective groups configured yet.</td></tr>
                  ) : groups
                    .filter((g) => (!filterProgramId || g.programId === filterProgramId) && (!filterRegulationId || g.regulationId === filterRegulationId) && (!filterSemester || String(g.semester) === filterSemester))
                    .map((g) => (
                    <tr key={g.id}>
                      <td><strong>{g.code}</strong> — {g.name}{g.track && <div style={{ fontSize: '12px', color: 'var(--c-brand)' }}>Track: {g.track.name}</div>}</td>
                      <td>{g.program?.code} / {g.regulation?.code} / Sem {g.semester}</td>
                      <td><span className="badge bg-info text-dark">{g.category}</span></td>
                      <td>{g.minChoose}–{g.maxChoose}</td>
                      <td>{(g.subjects || []).map((s) => s.code).join(', ') || 'None'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openSubjectAssigner(g)}>Assign Subjects</button>
                          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleDeleteGroup(g)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {editingGroup && (
            <div style={{ background: 'var(--c-surface-subtle)', border: '2px solid #2563EB', borderRadius: '12px', padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h5 style={{ margin: 0, fontWeight: 700 }}>Assign Subjects to {editingGroup.name} (Sem {editingGroup.semester})</h5>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setEditingGroup(null)}>Close</button>
              </div>
              <div style={{ display: 'grid', gap: '8px', maxHeight: '320px', overflowY: 'auto', marginBottom: '12px' }}>
                {allSubjects
                  .filter((s) => Number(s.semester) === Number(editingGroup.semester))
                  .map((s) => {
                    const item = groupItems.find((i) => i.subjectId === s.id);
                    const checked = Boolean(item);
                    return (
                      <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'var(--c-surface)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)' }}>
                        <input type="checkbox" checked={checked} onChange={() => toggleSubjectInGroup(s.id)} />
                        <div style={{ flex: 1 }}>
                          <strong>{s.code}</strong> — {s.name} ({s.credits} cr)
                        </div>
                        {checked && (
                          <input
                            type="number"
                            min="1"
                            className="form-control form-control-sm"
                            style={{ width: '120px' }}
                            placeholder="Seat cap"
                            value={item.maxSeats}
                            onChange={(e) =>
                              setGroupItems((prev) => prev.map((x) => (x.subjectId === s.id ? { ...x, maxSeats: e.target.value } : x)))
                            }
                          />
                        )}
                      </div>
                    );
                  })}
              </div>
              <button type="button" className="btn btn-primary" onClick={handleSaveGroupSubjects}>Save Group Subjects</button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SPECIALIZATION TRACKS */}
      {!loading && activeTab === 'tracks' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          <form onSubmit={handleSaveTrack} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Create / Edit Specialization Track</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <select className="form-select" value={trackForm.programId} onChange={(e) => setTrackForm({ ...trackForm, programId: e.target.value })} required>
                <option value="">-- Program * --</option>
                {programs.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
              <select className="form-select" value={trackForm.regulationId} onChange={(e) => setTrackForm({ ...trackForm, regulationId: e.target.value })} required>
                <option value="">-- Regulation * --</option>
                {regulations.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
              </select>
              <input type="text" className="form-control" placeholder="Track Name (e.g. Finance) *" value={trackForm.name} onChange={(e) => setTrackForm({ ...trackForm, name: e.target.value })} required />
              <input type="text" className="form-control" placeholder="Code (e.g. FIN) *" value={trackForm.code} onChange={(e) => setTrackForm({ ...trackForm, code: e.target.value })} required />
              <input type="number" step="0.5" min="0" className="form-control" placeholder="Min Credits" value={trackForm.minCredits} onChange={(e) => setTrackForm({ ...trackForm, minCredits: e.target.value })} />
              <input type="number" min="1" className="form-control" placeholder="Choose in Sem" value={trackForm.chooseInSemester} onChange={(e) => setTrackForm({ ...trackForm, chooseInSemester: e.target.value })} />
              <input type="number" min="1" className="form-control" placeholder="Max Students (optional)" value={trackForm.maxStudents} onChange={(e) => setTrackForm({ ...trackForm, maxStudents: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary">Save Specialization Track</button>
          </form>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Specialization Tracks</h4>
            <table className="table table-hover" style={{ fontSize: '13px' }}>
              <thead>
                <tr>
                  <th>Code &amp; Name</th>
                  <th>Program / Reg</th>
                  <th>Sem</th>
                  <th>Min Credits</th>
                  <th>Enrolled</th>
                </tr>
              </thead>
              <tbody>
                {tracks
                  .filter((t) => (!filterProgramId || t.programId === filterProgramId) && (!filterRegulationId || t.regulationId === filterRegulationId))
                  .length === 0 ? (
                  <tr><td colSpan="5" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No specialization tracks created.</td></tr>
                ) : tracks
                  .filter((t) => (!filterProgramId || t.programId === filterProgramId) && (!filterRegulationId || t.regulationId === filterRegulationId))
                  .map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.code}</strong> — {t.name}</td>
                    <td>{t.program?.code} / {t.regulation?.code}</td>
                    <td>Sem {t.chooseInSemester}</td>
                    <td>{t.minCredits}</td>
                    <td>{t._count?.studentTracks || 0}{t.maxStudents ? ` / ${t.maxStudents}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: REGISTRATION WINDOWS, APPROVALS & BULK */}
      {!loading && activeTab === 'windows' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          {!hodMode && (
          <>
          <form onSubmit={handleSaveWindow} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Open Subject Registration Window</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <select className="form-select" value={winForm.cohortId} onChange={(e) => setWinForm({ ...winForm, cohortId: e.target.value })} required>
                <option value="">-- Batch / Cohort * --</option>
                {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select className="form-select" value={winForm.academicYearId} onChange={(e) => setWinForm({ ...winForm, academicYearId: e.target.value })} required>
                <option value="">-- Academic Year * --</option>
                {academicYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Semester *</label>
                <input type="number" min="1" className="form-control" placeholder="Semester *" value={winForm.semester} onChange={(e) => setWinForm({ ...winForm, semester: e.target.value })} required />
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <IndianDateInput
                  value={(winForm.opensAt || '').split('T')[0] || ''}
                  onChange={(d) => setWinForm({ ...winForm, opensAt: d ? `${d}T${(winForm.opensAt || '').split('T')[1] || '09:00'}` : '' })}
                  required
                />
                <input
                  type="time"
                  className="form-control"
                  style={{ width: '120px' }}
                  value={(winForm.opensAt || '').split('T')[1]?.slice(0, 5) || '09:00'}
                  onChange={(e) => setWinForm({ ...winForm, opensAt: `${(winForm.opensAt || '').split('T')[0] || new Date().toISOString().split('T')[0]}T${e.target.value || '09:00'}` })}
                />
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <IndianDateInput
                  value={(winForm.closesAt || '').split('T')[0] || ''}
                  onChange={(d) => setWinForm({ ...winForm, closesAt: d ? `${d}T${(winForm.closesAt || '').split('T')[1] || '17:00'}` : '' })}
                  required
                />
                <input
                  type="time"
                  className="form-control"
                  style={{ width: '120px' }}
                  value={(winForm.closesAt || '').split('T')[1]?.slice(0, 5) || '17:00'}
                  onChange={(e) => setWinForm({ ...winForm, closesAt: `${(winForm.closesAt || '').split('T')[0] || new Date().toISOString().split('T')[0]}T${e.target.value || '17:00'}` })}
                />
              </div>
              <select className="form-select" value={winForm.approvalMode} onChange={(e) => setWinForm({ ...winForm, approvalMode: e.target.value })}>
                <option value="AUTO">AUTO (While seats remain)</option>
                <option value="MANUAL">MANUAL (HOD approves)</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary">Save &amp; Open Window</button>
          </form>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Registration Windows</h4>
            <table className="table table-sm" style={{ fontSize: '13px' }}>
              <thead>
                <tr>
                  <th>Batch / Year / Sem</th>
                  <th>Window</th>
                  <th>Approval</th>
                  <th>Status</th>
                  <th>Choices</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {windows.map((w) => (
                  <tr key={w.id}>
                    <td>{w.cohort?.name} ({w.academicYear?.name}) — Sem {w.semester}</td>
                    <td>{formatDate(w.opensAt)} → {formatDate(w.closesAt)}</td>
                    <td>{w.approvalMode}</td>
                    <td><span className="badge bg-secondary">{w.status}</span></td>
                    <td>{w._count?.registrations || 0}</td>
                    <td style={{ display: 'flex', gap: '6px' }}>
                      {w.status !== 'OPEN' && <button type="button" className="btn btn-sm btn-success" onClick={() => handleWindowStatus(w, 'OPEN')}>Open</button>}
                      {w.status === 'OPEN' && <button type="button" className="btn btn-sm btn-warning" onClick={() => handleWindowStatus(w, 'CLOSED')}>Close</button>}
                      {w.status !== 'FINALISED' && <button type="button" className="btn btn-sm btn-dark" onClick={() => handleWindowStatus(w, 'FINALISED')}>Finalise</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleBulkAssign} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Bulk Assign Electives (CSV / Paste)</h4>
            <div style={{ display: 'flex', gap: '12px', marginBottom: '10px' }}>
              <select className="form-select" style={{ maxWidth: '240px' }} value={bulkForm.academicYearId} onChange={(e) => setBulkForm({ ...bulkForm, academicYearId: e.target.value })} required>
                <option value="">-- Academic Year --</option>
                {academicYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
              <input type="number" min="1" className="form-control" style={{ maxWidth: '140px' }} value={bulkForm.semester} onChange={(e) => setBulkForm({ ...bulkForm, semester: e.target.value })} required />
            </div>
            <textarea
              className="form-control"
              rows="4"
              placeholder="Paste rows: ROLL_NUMBER,SUBJECT_CODE (one per line)"
              value={bulkForm.csvText}
              onChange={(e) => setBulkForm({ ...bulkForm, csvText: e.target.value })}
            />
            <button type="submit" className="btn btn-outline-primary mt-2">Bulk Assign</button>
          </form>
          </>
          )}

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Student Registrations ({registrations.length})</h4>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={exportRegistrations}>
                <i className="fa-solid fa-file-excel me-1"></i> Export List
              </button>
            </div>
            <div className="table-responsive">
              <table className="table table-hover" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Subject</th>
                    <th>Group</th>
                    <th>Source</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {registrations.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.student?.rollNumber}</strong> — {r.student?.firstName} {r.student?.lastName}</td>
                      <td>{r.subject?.code} — {r.subject?.name}</td>
                      <td>{r.electiveGroup?.name || 'Open Elective'}</td>
                      <td>{r.source}</td>
                      <td><span className="badge bg-secondary">{r.status}</span></td>
                      <td>
                        {r.status === 'PENDING' && (
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button type="button" className="btn btn-sm btn-success" onClick={() => handleDecideReg(r, 'APPROVED')}>Approve</button>
                            <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDecideReg(r, 'REJECTED')}>Reject</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ELECTIVE CLASSES */}
      {!loading && activeTab === 'classes' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Academic Year</label>
              <select className="form-select" style={{ maxWidth: '240px' }} value={classFilter.academicYearId} onChange={(e) => setClassFilter({ ...classFilter, academicYearId: e.target.value })}>
                <option value="">-- Academic Year --</option>
                {academicYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Semester</label>
              <input type="number" min="1" max="12" className="form-control" style={{ maxWidth: '140px' }} value={classFilter.semester} onChange={(e) => setClassFilter({ ...classFilter, semester: e.target.value })} />
            </div>
            <button type="button" className="btn btn-primary" onClick={handleFormClasses}>
              Form Elective Classes from Approved Registrations
            </button>
          </div>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Elective Classes ({classes.length})</h4>
            <table className="table table-hover" style={{ fontSize: '13px' }}>
              <thead>
                <tr>
                  <th>Class Name</th>
                  <th>Subject</th>
                  <th>Semester / Year</th>
                  <th>Assigned Faculty</th>
                  <th>Students</th>
                  <th>Room</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {classes.length === 0 ? (
                  <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No elective classes formed yet.</td></tr>
                ) : classes.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.subject?.code} — {c.subject?.name}</td>
                    <td>Sem {c.semester} ({c.academicYear?.name})</td>
                    <td>
                      {Array.isArray(c.allocations) && c.allocations.length > 0
                        ? c.allocations.map((a) => `${a.staff?.firstName || ''} ${a.staff?.lastName || ''}`.trim()).filter(Boolean).join(', ')
                        : <span style={{ color: 'var(--c-text-muted)' }}>Unassigned</span>}
                    </td>
                    <td>{c.registrations?.length || 0}{c.capacity ? ` / ${c.capacity}` : ''}</td>
                    <td>{c.room || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => {
                          setAssignModal(c);
                          setAssignForm({ staffId: '', room: c.room || '', day: 'Monday', periodId: periods[0]?.id || '' });
                        }}
                      >
                        Assign Faculty &amp; Slot
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {assignModal && (
            <form onSubmit={handleSaveClassTeaching} style={{ background: 'var(--c-surface-subtle)', border: '2px solid #2563EB', borderRadius: '12px', padding: '20px' }}>
              <h5 style={{ marginTop: 0, fontWeight: 700 }}>Assign Faculty &amp; Shared Timetable Slot: {assignModal.name}</h5>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '12px' }}>
                <select className="form-select" value={assignForm.staffId} onChange={(e) => setAssignForm({ ...assignForm, staffId: e.target.value })} required>
                  <option value="">-- Faculty * --</option>
                  {staffList
                    .filter((st) => {
                      const desig = String(st.designation || '').toLowerCase();
                      const nonTeaching = ['accountant', 'librarian', 'warden', 'driver', 'security', 'receptionist', 'clerk', 'peon', 'office assistant', 'storekeeper', 'hr ', 'transport'];
                      return !nonTeaching.some((kw) => desig.includes(kw));
                    })
                    .map((st) => <option key={st.id} value={st.id}>{st.firstName} {st.lastName} ({st.employeeCode})</option>)}
                </select>
                <input type="text" className="form-control" placeholder="Room (e.g. LH-204)" value={assignForm.room} onChange={(e) => setAssignForm({ ...assignForm, room: e.target.value })} />
                <select className="form-select" value={assignForm.day} onChange={(e) => setAssignForm({ ...assignForm, day: e.target.value })}>
                  {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <select className="form-select" value={assignForm.periodId} onChange={(e) => setAssignForm({ ...assignForm, periodId: e.target.value })}>
                  <option value="">-- Optional Period --</option>
                  {periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.startTime}-{p.endTime})</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="submit" className="btn btn-primary">Save Allocation &amp; Slot</button>
                <button type="button" className="btn btn-outline-secondary" onClick={() => setAssignModal(null)}>Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      <ConfirmDialog />
    </div>
  );
};

export default OrgAcademicsElectives;

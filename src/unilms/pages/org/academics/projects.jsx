import React, { useEffect, useMemo, useState } from 'react';
import academicsService from '../../../services/academics.service';
import filesService from '../../../services/files.service';
import projectsService, { PROJECT_TYPE_LABELS, PROJECT_STATUS, DOC_KIND_LABELS } from '../../../services/projects.service';
import { useConfirmDialog } from '../../../components';
import { notify } from '../../../utils/notify';

// Teaching methods Phase 3: HOD / Principal / admin manage student projects.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const asList = (v) => (Array.isArray(v) ? v : Array.isArray(v?.data) ? v.data : []);
const card = { background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', padding: '18px', marginBottom: '16px' };
const label = { display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--c-text)', marginBottom: '6px' };
const emptyCycle = () => ({ name: '', type: 'MINI', cohortId: '', semester: '', academicYear: '', teamSizeMax: 4, guideMode: 'ASSIGN', stages: [{ name: 'Review 1', maxMarks: 25, reviewDate: '' }, { name: 'Review 2', maxMarks: 25, reviewDate: '' }, { name: 'Final review', maxMarks: 50, reviewDate: '', isFinal: true }] });

export const StatusBadge = ({ status }) => {
  const s = PROJECT_STATUS[status] || { label: status, color: 'var(--c-text)', bg: '#F1F5F9' };
  return <span style={{ background: s.bg, color: s.color, fontSize: '12px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', whiteSpace: 'nowrap' }}>{s.label}</span>;
};

export const ProjectDocuments = ({ documents, canDelete, onDelete }) => (
  !documents?.length ? <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>No documents yet.</div> : (
    <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
      <thead><tr><th>Date</th><th>Kind</th><th>Title</th><th>File / link</th><th>Added by</th>{canDelete && <th />}</tr></thead>
      <tbody>
        {documents.map((d) => (
          <tr key={d.id}>
            <td>{d.date}</td>
            <td>{DOC_KIND_LABELS[d.kind] || d.kind}</td>
            <td>{d.title}</td>
            <td>
              {d.fileId ? (
                <button type="button" className="btn btn-sm btn-link p-0" onClick={() => filesService.downloadFile(d.fileId, d.fileName).catch(() => notify('Could not open the file.'))}>
                  <i className="fa-solid fa-download me-1"></i>{d.fileName}
                </button>
              ) : d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer">{d.url.length > 40 ? `${d.url.slice(0, 40)}…` : d.url}</a> : '-'}
            </td>
            <td>{d.uploadedBy}</td>
            {canDelete && <td>{canDelete(d) && <button type="button" className="btn btn-sm" style={{ color: 'var(--c-danger-fg)', background: 'none', border: 'none' }} onClick={() => onDelete(d)} aria-label="Remove document"><i className="fa-solid fa-trash-can"></i></button>}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
);

/** Marks grid: one row per member, one column per review stage, plus total. */
export const MarksGrid = ({ project }) => (
  <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }} data-testid="marks-grid">
    <thead>
      <tr>
        <th>Student</th>
        {project.stages.map((s) => <th key={s.id}>{s.name} (/{s.maxMarks}){s.isFinal ? ' · panel' : ''}</th>)}
        <th>Total (/{project.maxTotal})</th>
      </tr>
    </thead>
    <tbody>
      {project.marks.map((m) => {
        const mem = project.members.find((x) => x.studentId === m.studentId) || {};
        return (
          <tr key={m.studentId}>
            <td>{mem.rollNumber} {mem.name}{mem.isLeader ? ' ★' : ''}</td>
            {m.stages.map((x) => <td key={x.stageId}>{x.marks ?? '-'}{x.entries > 1 ? <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}> (avg of {x.entries})</span> : null}</td>)}
            <td style={{ fontWeight: 700 }}>{m.total ?? '-'}</td>
          </tr>
        );
      })}
    </tbody>
  </table>
);

const OrgProjects = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [cycles, setCycles] = useState([]);
  const [cycleId, setCycleId] = useState('');
  const [projects, setProjects] = useState([]);
  const [summary, setSummary] = useState(null);
  const [staff, setStaff] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [students, setStudents] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [cycleForm, setCycleForm] = useState(null); // null | {..., id?}
  const [teamForm, setTeamForm] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [panelEdit, setPanelEdit] = useState(null); // { projectId, ids: [] }
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(null);
  const [busy, setBusy] = useState(false);
  const [canEdit, setCanEdit] = useState(false); // Principal / IQAC: view only

  const cycle = cycles.find((c) => c.id === cycleId) || null;

  const loadCycles = async (keep) => {
    try {
      const list = asList(await projectsService.listCycles());
      setCycles(list);
      setCycleId((cur) => (list.find((c) => c.id === (keep || cur)) ? (keep || cur) : list[0]?.id || ''));
    } catch (err) {
      if (err?.response?.status === 403) setDenied(errMsg(err, 'Not allowed.'));
      else notify(errMsg(err, 'Could not load project cycles.'));
    } finally {
      setLoading(false);
    }
  };

  const loadProjects = async () => {
    if (!cycleId) { setProjects([]); setSummary(null); return; }
    try {
      const [list, sum, st] = await Promise.all([
        projectsService.list({ cycleId, ...(statusFilter === 'NO_GUIDE' ? { noGuide: 'true' } : statusFilter ? { status: statusFilter } : {}) }),
        projectsService.summary(cycleId),
        projectsService.cycleStudents(cycleId),
      ]);
      setProjects(asList(list));
      setSummary(sum);
      setStudents(asList(st));
    } catch (err) {
      notify(errMsg(err, 'Could not load projects.'));
    }
  };

  useEffect(() => {
    loadCycles();
    projectsService.access().then((a) => setCanEdit(Boolean(a?.canEdit))).catch(() => setCanEdit(false));
    projectsService.staffOptions().then((l) => setStaff(asList(l))).catch(() => setStaff([]));
    academicsService.getCohorts().then((l) => setCohorts(asList(l))).catch(() => setCohorts([]));
  }, []);
  useEffect(() => { loadProjects(); }, [cycleId, statusFilter]);

  const saveCycle = async () => {
    const f = cycleForm;
    if (!f.name.trim()) { notify('Give the cycle a name, for example "Mini Project 2026-27".'); return; }
    if (!f.id && !f.cohortId) { notify('Choose the batch.'); return; }
    const body = {
      name: f.name.trim(), type: f.type, teamSizeMax: Number(f.teamSizeMax), guideMode: f.guideMode,
      semester: f.semester === '' ? undefined : Number(f.semester), academicYear: f.academicYear || null,
      stages: f.stages.map((s) => ({ ...(s.id ? { id: s.id } : {}), name: s.name, maxMarks: Number(s.maxMarks), reviewDate: s.reviewDate || null, isFinal: Boolean(s.isFinal) })),
      ...(f.id ? {} : { cohortId: f.cohortId }),
    };
    setBusy(true);
    try {
      const saved = f.id ? await projectsService.updateCycle(f.id, body) : await projectsService.createCycle(body);
      notify(f.id ? 'Project cycle saved.' : 'Project cycle created. Students of the batch can now propose projects.');
      setCycleForm(null);
      await loadCycles(saved.id);
    } catch (err) {
      notify(errMsg(err, 'Could not save the cycle.'));
    } finally {
      setBusy(false);
    }
  };

  const toggleCycleStatus = async () => {
    const next = cycle.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    const ok = await confirm({ title: next === 'CLOSED' ? 'Close this cycle?' : 'Reopen this cycle?', message: next === 'CLOSED' ? 'Students cannot propose projects and teachers cannot change marks until you reopen it.' : 'Students can propose projects and teachers can enter marks again.', confirmText: next === 'CLOSED' ? 'Yes, close' : 'Yes, reopen', variant: 'primary' });
    if (!ok) return;
    try {
      await projectsService.updateCycle(cycle.id, { status: next });
      await loadCycles(cycle.id);
    } catch (err) { notify(errMsg(err, 'Could not change the cycle.')); }
  };

  const deleteCycle = async () => {
    const ok = await confirm({ title: 'Delete cycle?', message: `Delete "${cycle.name}"? This works only when it has no projects.`, confirmText: 'Yes, delete', variant: 'danger' });
    if (!ok) return;
    try { await projectsService.deleteCycle(cycle.id); notify('Cycle deleted.'); await loadCycles(); } catch (err) { notify(errMsg(err, 'Could not delete.')); }
  };

  const setGuide = async (p, guideStaffId) => {
    try { await projectsService.update(p.id, { guideStaffId: guideStaffId || null }); notify(guideStaffId ? 'Guide assigned.' : 'Guide removed.'); await loadProjects(); } catch (err) { notify(errMsg(err, 'Could not set the guide.')); }
  };

  const savePanel = async () => {
    try { await projectsService.update(panelEdit.projectId, { panelStaffIds: panelEdit.ids }); notify('Review panel saved.'); setPanelEdit(null); await loadProjects(); } catch (err) { notify(errMsg(err, 'Could not save the panel.')); }
  };

  const saveTeam = async () => {
    const f = teamForm;
    if (!f.title.trim()) { notify('Enter the project title.'); return; }
    if (!f.studentIds.length) { notify('Pick at least one student.'); return; }
    setBusy(true);
    try {
      await projectsService.create({ cycleId, title: f.title.trim(), studentIds: f.studentIds, leaderStudentId: f.studentIds[0], guideStaffId: f.guideStaffId || undefined });
      notify('Team formed.');
      setTeamForm(null);
      await loadProjects();
    } catch (err) { notify(errMsg(err, 'Could not form the team.')); } finally { setBusy(false); }
  };

  const removeProject = async (p) => {
    const ok = await confirm({ title: 'Delete project?', message: `Delete "${p.title}"? Projects with marks cannot be deleted.`, confirmText: 'Yes, delete', variant: 'danger' });
    if (!ok) return;
    try { await projectsService.remove(p.id); notify('Project deleted.'); await loadProjects(); } catch (err) { notify(errMsg(err, 'Could not delete.')); }
  };

  const freeStudents = useMemo(() => students.filter((s) => !s.project), [students]);

  if (denied) return <div className="page-container" style={{ padding: '18px' }}><div style={card}>{denied}</div></div>;

  return (
    <div className="page-container" style={{ padding: '18px' }}>
      <ConfirmDialog />
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}><i className="fa-solid fa-diagram-project me-2" style={{ color: 'var(--c-brand)' }}></i>Student Projects</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '4px 0 0' }}>Student projects: teams, guides, reviews and marks.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline-secondary" onClick={() => projectsService.downloadNaac(cycleId ? { cycleId } : {}).catch((e) => notify(errMsg(e, 'Export failed.')))} data-testid="naac-projects-export">
            <i className="fa-solid fa-file-excel me-1"></i> NAAC student projects list
          </button>
          {!canEdit && <span style={{ alignSelf: 'center', fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', background: 'var(--c-surface-subtle)', padding: '5px 10px', borderRadius: '999px' }} data-testid="view-only"><i className="fa-solid fa-eye me-1"></i>View only</span>}
          {canEdit && <button type="button" className="btn btn-primary" onClick={() => setCycleForm(emptyCycle())} data-testid="new-cycle">
            <i className="fa-solid fa-plus me-1"></i> New project cycle
          </button>}
        </div>
      </div>

      {canEdit && cycleForm && (
        <div style={card} data-testid="cycle-form">
          <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 12px' }}>{cycleForm.id ? 'Edit project cycle' : 'New project cycle'}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            <div><label style={label}>Name</label><input className="form-control" value={cycleForm.name} maxLength={150} onChange={(e) => setCycleForm({ ...cycleForm, name: e.target.value })} placeholder="Mini Project 2026-27" data-testid="cycle-name" /></div>
            <div><label style={label}>Type</label>
              <select className="form-control" value={cycleForm.type} onChange={(e) => setCycleForm({ ...cycleForm, type: e.target.value })}>
                {Object.entries(PROJECT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div><label style={label}>Batch</label>
              <select className="form-control" value={cycleForm.cohortId} disabled={Boolean(cycleForm.id)} onChange={(e) => setCycleForm({ ...cycleForm, cohortId: e.target.value })} data-testid="cycle-cohort">
                <option value="">Choose batch</option>
                {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label style={label}>Semester (optional)</label><input className="form-control" type="number" min="1" max="20" value={cycleForm.semester} onChange={(e) => setCycleForm({ ...cycleForm, semester: e.target.value })} /></div>
            <div><label style={label}>Academic year (optional)</label><input className="form-control" value={cycleForm.academicYear || ''} maxLength={50} placeholder="2026-27" onChange={(e) => setCycleForm({ ...cycleForm, academicYear: e.target.value })} /></div>
            <div><label style={label}>Most students per team</label><input className="form-control" type="number" min="1" max="10" value={cycleForm.teamSizeMax} onChange={(e) => setCycleForm({ ...cycleForm, teamSizeMax: e.target.value })} data-testid="cycle-team-size" /></div>
            <div><label style={label}>Guide</label>
              <select className="form-control" value={cycleForm.guideMode} onChange={(e) => setCycleForm({ ...cycleForm, guideMode: e.target.value })} data-testid="cycle-guide-mode">
                <option value="ASSIGN">HOD assigns the guide</option>
                <option value="REQUEST">Team asks a teacher; teacher accepts</option>
              </select>
            </div>
          </div>
          <label style={{ ...label, marginTop: '14px' }}>Review stages</label>
          {cycleForm.stages.map((s, i) => (
            <div key={s.id || i} style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
              <input className="form-control" style={{ maxWidth: '220px' }} value={s.name} maxLength={80} onChange={(e) => setCycleForm({ ...cycleForm, stages: cycleForm.stages.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
              <input className="form-control" style={{ width: '90px' }} type="number" min="1" value={s.maxMarks} onChange={(e) => setCycleForm({ ...cycleForm, stages: cycleForm.stages.map((x, k) => (k === i ? { ...x, maxMarks: e.target.value } : x)) })} aria-label="Marks" />
              <input className="form-control" style={{ width: '140px' }} placeholder="DD/MM/YYYY" value={s.reviewDate || ''} onChange={(e) => setCycleForm({ ...cycleForm, stages: cycleForm.stages.map((x, k) => (k === i ? { ...x, reviewDate: e.target.value } : x)) })} aria-label="Review date" />
              <label style={{ fontSize: '12.5px', display: 'flex', gap: '4px', alignItems: 'center' }}>
                <input type="radio" name="finalStage" checked={Boolean(s.isFinal)} onChange={() => setCycleForm({ ...cycleForm, stages: cycleForm.stages.map((x, k) => ({ ...x, isFinal: k === i })) })} /> Final (panel marks)
              </label>
              <button type="button" className="btn btn-sm" style={{ color: 'var(--c-danger-fg)', background: 'none', border: 'none' }} onClick={() => setCycleForm({ ...cycleForm, stages: cycleForm.stages.filter((_, k) => k !== i) })} aria-label="Remove stage"><i className="fa-solid fa-trash-can"></i></button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
            {cycleForm.stages.length < 10 && <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setCycleForm({ ...cycleForm, stages: [...cycleForm.stages, { name: `Review ${cycleForm.stages.length + 1}`, maxMarks: 25, reviewDate: '' }] })}><i className="fa-solid fa-plus me-1"></i>Add stage</button>}
            <span style={{ fontSize: '12.5px', color: 'var(--c-brand)', fontWeight: 700, alignSelf: 'center' }}>Total: {cycleForm.stages.reduce((t, s) => t + (Number(s.maxMarks) || 0), 0)} marks</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
            <button type="button" className="btn btn-outline-secondary" onClick={() => setCycleForm(null)}>Cancel</button>
            <button type="button" className="btn btn-success" disabled={busy} onClick={saveCycle} data-testid="cycle-save">Save cycle</button>
          </div>
        </div>
      )}

      {loading ? <div>Loading…</div> : cycles.length === 0 ? (
        <div style={card}>{canEdit ? <>No project cycles yet. Click <strong>New project cycle</strong> to start one for a batch.</> : 'No project cycles yet.'}</div>
      ) : (
        <>
          <div style={{ ...card, display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="form-control" style={{ maxWidth: '360px' }} value={cycleId} onChange={(e) => setCycleId(e.target.value)} data-testid="cycle-select">
              {cycles.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.cohortName} {c.status === 'CLOSED' ? '(closed)' : ''}</option>)}
            </select>
            {cycle && (
              <>
                <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                  {PROJECT_TYPE_LABELS[cycle.type] || cycle.type} · up to {cycle.teamSizeMax} per team · {cycle.guideMode === 'REQUEST' ? 'team asks a guide' : 'HOD assigns guides'} · {cycle.stages.map((s) => `${s.name} ${s.maxMarks}${s.reviewDate ? ` (${s.reviewDate})` : ''}`).join(', ')}
                </span>
                <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {canEdit && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setCycleForm({ ...cycle, semester: cycle.semester ?? '', stages: cycle.stages.map((s) => ({ ...s, reviewDate: s.reviewDate || '' })) })}>Edit</button>}
                  {canEdit && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={toggleCycleStatus} data-testid="cycle-toggle">{cycle.status === 'OPEN' ? 'Close cycle' : 'Reopen cycle'}</button>}
                  <button type="button" className="btn btn-sm btn-outline-success" onClick={() => projectsService.downloadMarksSheet(cycle.id, cycle.name).catch((e) => notify(errMsg(e, 'Export failed.')))} data-testid="marks-sheet"><i className="fa-solid fa-file-excel me-1"></i>Marks sheet</button>
                  {canEdit && cycle.projectCount === 0 && <button type="button" className="btn btn-sm btn-outline-danger" onClick={deleteCycle}>Delete</button>}
                </div>
              </>
            )}
          </div>

          {summary && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '16px' }} data-testid="project-summary">
              {[['Projects', summary.projects], ['Students in teams', summary.students], ['Students not in a team', freeStudents.length], ['Without a guide', summary.withoutGuide], ['Waiting for approval', summary.byStatus?.PROPOSED || 0], ['Approved', summary.byStatus?.APPROVED || 0]].map(([k, v]) => (
                <div key={k} style={{ ...card, marginBottom: 0, padding: '12px 14px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 700 }}>{k}</div><div style={{ fontSize: '20px', fontWeight: 700 }}>{v}</div></div>
              ))}
            </div>
          )}

          <div style={card}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' }}>
              <select className="form-control" style={{ maxWidth: '220px' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All projects</option>
                {Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                <option value="NO_GUIDE">Without a guide</option>
              </select>
              {canEdit && <button type="button" className="btn btn-sm btn-outline-primary" style={{ marginLeft: 'auto' }} disabled={!cycle || cycle.status !== 'OPEN'} onClick={() => setTeamForm({ title: '', studentIds: [], guideStaffId: '' })} data-testid="form-team">
                <i className="fa-solid fa-user-plus me-1"></i> Form a team
              </button>}
            </div>

            {canEdit && teamForm && (
              <div style={{ border: '1px dashed var(--border-color)', borderRadius: '10px', padding: '12px', marginBottom: '12px' }} data-testid="team-form">
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  <input className="form-control" style={{ maxWidth: '360px' }} placeholder="Project title" value={teamForm.title} maxLength={255} onChange={(e) => setTeamForm({ ...teamForm, title: e.target.value })} data-testid="team-title" />
                  <select className="form-control" style={{ maxWidth: '260px' }} value={teamForm.guideStaffId} onChange={(e) => setTeamForm({ ...teamForm, guideStaffId: e.target.value })}>
                    <option value="">Guide: choose later</option>
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.ownDepartment ? '' : ` (${s.department})`}</option>)}
                  </select>
                </div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '6px' }}>Students not in a team ({freeStudents.length}); up to {cycle?.teamSizeMax}. The first ticked is the leader.</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                  {freeStudents.map((s) => (
                    <label key={s.id} style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '4px 8px', fontSize: '12.5px', display: 'flex', gap: '5px', alignItems: 'center' }}>
                      <input type="checkbox" checked={teamForm.studentIds.includes(s.id)} onChange={(e) => setTeamForm({ ...teamForm, studentIds: e.target.checked ? [...teamForm.studentIds, s.id] : teamForm.studentIds.filter((x) => x !== s.id) })} />
                      {s.rollNumber} {s.name}
                    </label>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setTeamForm(null)}>Cancel</button>
                  <button type="button" className="btn btn-sm btn-success" disabled={busy} onClick={saveTeam} data-testid="team-save">Save team</button>
                </div>
              </div>
            )}

            {projects.length === 0 ? <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No projects here yet. Students propose projects from their portal, or you can form a team.</div> : (
              <div className="table-responsive">
                <table className="data-table" style={{ width: '100%', fontSize: '13px' }} data-testid="projects-table">
                  <thead><tr><th>Project</th><th>Team</th><th>Guide</th><th>Panel</th><th>Status</th><th>Marks</th><th /></tr></thead>
                  <tbody>
                    {projects.map((p) => (
                      <React.Fragment key={p.id}>
                        <tr data-project={p.title}>
                          <td style={{ maxWidth: '240px' }}><strong>{p.title}</strong>{p.abstract && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{p.abstract.slice(0, 90)}{p.abstract.length > 90 ? '…' : ''}</div>}</td>
                          <td style={{ fontSize: '12px' }}>{p.members.map((m) => `${m.rollNumber}${m.isLeader ? '★' : ''}`).join(', ')}</td>
                          <td>
                            {canEdit ? (
                              <select className="form-control form-control-sm" style={{ minWidth: '150px' }} value={p.guide?.id || ''} onChange={(e) => setGuide(p, e.target.value)} data-testid="guide-select">
                                <option value="">{p.guideRequest ? `Asked: ${p.guideRequest.name}` : 'No guide'}</option>
                                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                              </select>
                            ) : <span style={{ fontSize: '12.5px' }} data-testid="guide-name">{p.guide?.name || (p.guideRequest ? `Asked: ${p.guideRequest.name}` : 'No guide')}</span>}
                          </td>
                          <td style={{ fontSize: '12px' }}>
                            {p.panel.map((x) => x.name).join(', ') || '-'}{' '}
                            {canEdit && <button type="button" className="btn btn-sm btn-link p-0" onClick={() => setPanelEdit({ projectId: p.id, ids: p.panel.map((x) => x.id) })} data-testid="panel-edit">edit</button>}
                          </td>
                          <td><StatusBadge status={p.status} /></td>
                          <td style={{ fontSize: '12px' }}>{p.marks.filter((m) => m.total !== null).length}/{p.members.length} marked</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setOpenId(openId === p.id ? null : p.id)}>{openId === p.id ? 'Hide' : 'Details'}</button>
                            {canEdit && <button type="button" className="btn btn-sm" style={{ color: 'var(--c-danger-fg)', background: 'none', border: 'none' }} onClick={() => removeProject(p)} aria-label="Delete project"><i className="fa-solid fa-trash-can"></i></button>}
                          </td>
                        </tr>
                        {panelEdit?.projectId === p.id && (
                          <tr><td colSpan={7}>
                            <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '6px' }}>Review panel (marks the final review; up to 6)</div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                              {staff.map((s) => (
                                <label key={s.id} style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '3px 8px', fontSize: '12.5px', display: 'flex', gap: '5px' }}>
                                  <input type="checkbox" checked={panelEdit.ids.includes(s.id)} onChange={(e) => setPanelEdit({ ...panelEdit, ids: e.target.checked ? [...panelEdit.ids, s.id] : panelEdit.ids.filter((x) => x !== s.id) })} />{s.name}
                                </label>
                              ))}
                            </div>
                            <div style={{ marginTop: '8px', display: 'flex', gap: '8px' }}>
                              <button type="button" className="btn btn-sm btn-success" onClick={savePanel} data-testid="panel-save">Save panel</button>
                              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPanelEdit(null)}>Cancel</button>
                            </div>
                          </td></tr>
                        )}
                        {openId === p.id && (
                          <tr><td colSpan={7} style={{ background: 'var(--bg-main, #F8FAFC)' }}>
                            {p.guideComment && <div style={{ fontSize: '12.5px', marginBottom: '8px' }}><strong>Guide&apos;s comment:</strong> {p.guideComment}</div>}
                            <MarksGrid project={p} />
                            <div style={{ fontWeight: 700, fontSize: '13px', margin: '12px 0 6px' }}>Documents</div>
                            <ProjectDocuments documents={p.documents} />
                          </td></tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default OrgProjects;

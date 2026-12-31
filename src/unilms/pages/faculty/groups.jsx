import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import facultyService from '../../services/faculty.service';
import studentsService from '../../services/students.service';
import learningActivitiesService from '../../services/learningActivities.service';
import { useConfirmDialog } from '../../components';
import { notify } from '../../utils/notify';

// Teaching methods Phase 2: teachers make student groups for a subject and section.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const asList = (v) => (Array.isArray(v) ? v : Array.isArray(v?.data) ? v.data : []);

const FacultyGroups = () => {
  const [params] = useSearchParams();
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [allocations, setAllocations] = useState([]);
  const [allocId, setAllocId] = useState('');
  const [sets, setSets] = useState([]);
  const [students, setStudents] = useState([]);
  const [activeSetId, setActiveSetId] = useState('');
  const [draft, setDraft] = useState(null); // { groups: [{ key, name, studentIds }] }
  const [newName, setNewName] = useState('');
  const [autoSize, setAutoSize] = useState(4);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const alloc = allocations.find((a) => a.id === allocId);
  const subjectId = alloc?.subjectId || alloc?.subject?.id;
  const sectionId = alloc?.sectionId || alloc?.section?.id;
  const activeSet = sets.find((s) => s.id === activeSetId) || null;
  const locked = Boolean(activeSet?.usedByAssignments);

  useEffect(() => {
    facultyService.getAllocations({ scope: 'faculty' })
      .then((res) => {
        const list = asList(res).filter((a) => a.sectionId);
        setAllocations(list);
        const wantSub = params.get('subjectId');
        const wantSec = params.get('sectionId');
        const match = list.find((a) => (a.subjectId || a.subject?.id) === wantSub && a.sectionId === wantSec);
        setAllocId((match || list[0])?.id || '');
      })
      .catch(() => setAllocations([]))
      .finally(() => setLoading(false));
  }, []);

  const loadSets = async (keep) => {
    if (!subjectId || !sectionId) { setSets([]); return; }
    try {
      const list = asList(await learningActivitiesService.listGroupSets({ subjectId, sectionId }));
      setSets(list);
      const pick = list.find((s) => s.id === keep) || list[0];
      setActiveSetId(pick?.id || '');
    } catch (err) {
      notify(errMsg(err, 'Could not load groups.'));
    }
  };

  useEffect(() => {
    if (!sectionId) return;
    loadSets();
    studentsService.getStudents({ sectionId })
      .then((res) => setStudents(asList(res).filter((s) => !sectionId || s.sectionId === sectionId)))
      .catch(() => setStudents([]));
  }, [allocId]);

  useEffect(() => {
    setDraft(activeSet ? { groups: activeSet.groups.map((g, i) => ({ key: g.id || `g${i}`, name: g.name, studentIds: g.members.map((m) => m.id) })) } : null);
  }, [activeSetId, sets]);

  const groupOf = useMemo(() => {
    const m = new Map();
    (draft?.groups || []).forEach((g) => g.studentIds.forEach((id) => m.set(id, g.key)));
    return m;
  }, [draft]);

  const sortedStudents = [...students].sort((a, b) => String(a.rollNumber).localeCompare(String(b.rollNumber)));
  const unassigned = sortedStudents.filter((s) => !groupOf.has(s.id));

  const createSet = async () => {
    if (!newName.trim()) { notify('Give the group set a name, for example "Mini project groups".'); return; }
    setBusy(true);
    try {
      const created = await learningActivitiesService.createGroupSet({ subjectId, sectionId, name: newName.trim() });
      setNewName('');
      await loadSets(created.id);
      notify('Group set created. Now make the groups.');
    } catch (err) {
      notify(errMsg(err, 'Could not create the group set.'));
    } finally {
      setBusy(false);
    }
  };

  const autoMake = async (mode) => {
    if (activeSet.groups.length) {
      const ok = await confirm({ title: 'Replace the groups?', message: `This replaces the current ${activeSet.groups.length} group(s) in "${activeSet.name}".`, confirmText: 'Yes, replace', variant: 'primary' });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await learningActivitiesService.autoGroups(activeSet.id, mode, Number(autoSize));
      await loadSets(activeSet.id);
      notify(mode === 'random' ? 'Groups made at random.' : 'Groups made in roll number order.');
    } catch (err) {
      notify(errMsg(err, 'Could not make the groups.'));
    } finally {
      setBusy(false);
    }
  };

  const moveStudent = (studentId, key) => {
    setDraft((d) => ({
      groups: d.groups.map((g) => ({
        ...g,
        studentIds: g.key === key ? [...g.studentIds.filter((x) => x !== studentId), studentId] : g.studentIds.filter((x) => x !== studentId),
      })),
    }));
  };

  const saveDraft = async () => {
    setBusy(true);
    try {
      await learningActivitiesService.saveGroups(activeSet.id, draft.groups.map((g) => ({ name: g.name, studentIds: g.studentIds })));
      await loadSets(activeSet.id);
      notify('Groups saved.');
    } catch (err) {
      notify(errMsg(err, 'Could not save the groups.'));
    } finally {
      setBusy(false);
    }
  };

  const removeSet = async () => {
    const ok = await confirm({ title: 'Delete group set?', message: `Delete "${activeSet.name}" and its groups?`, confirmText: 'Yes, delete', variant: 'danger' });
    if (!ok) return;
    try {
      await learningActivitiesService.deleteGroupSet(activeSet.id);
      await loadSets();
      notify('Group set deleted.');
    } catch (err) {
      notify(errMsg(err, 'Could not delete the group set.'));
    }
  };

  const studentLabel = (s) => `${s.rollNumber} ${s.firstName || ''} ${s.lastName || ''}`.trim();

  return (
    <div className="page-container" style={{ padding: '18px' }}>
      <ConfirmDialog />
      <h2 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 4px' }}><i className="fa-solid fa-people-group me-2" style={{ color: 'var(--c-brand)' }}></i>Student Groups</h2>
      <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '0 0 18px' }}>Make groups once and use them for group assignments in this subject and section.</p>

      {loading ? <div>Loading…</div> : allocations.length === 0 ? (
        <div className="card" style={{ padding: '20px' }}>You have no subject and section allocated yet.</div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '16px' }}>
            <select className="form-control" style={{ maxWidth: '380px', height: '40px' }} value={allocId} onChange={(e) => setAllocId(e.target.value)} data-testid="groups-alloc">
              {allocations.map((a) => (
                <option key={a.id} value={a.id}>{a.subject?.code} {a.subject?.name} · {a.section?.name || a.sectionName || ''}</option>
              ))}
            </select>
            <select className="form-control" style={{ maxWidth: '300px', height: '40px' }} value={activeSetId} onChange={(e) => setActiveSetId(e.target.value)} data-testid="groups-set">
              {sets.length === 0 && <option value="">No group sets yet</option>}
              {sets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input className="form-control" style={{ maxWidth: '240px', height: '40px' }} placeholder="New group set name" value={newName} maxLength={120} onChange={(e) => setNewName(e.target.value)} data-testid="groups-new-name" />
            <button type="button" className="btn btn-primary" disabled={busy} onClick={createSet} data-testid="groups-create">
              <i className="fa-solid fa-plus me-1"></i> New group set
            </button>
          </div>

          {activeSet && draft && (
            <div className="card" style={{ padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                <div>
                  <strong style={{ fontSize: '14px' }}>{activeSet.name}</strong>
                  <span style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginLeft: '10px' }}>
                    {draft.groups.length} group(s) · {students.length} students · used by {activeSet.usedByAssignments} assignment(s)
                  </span>
                </div>
                {!locked && <button type="button" className="btn btn-sm btn-outline-danger" onClick={removeSet}>Delete set</button>}
              </div>
              {locked && (
                <div style={{ fontSize: '12.5px', color: 'var(--c-warning-fg)', background: 'var(--c-warning-bg)', padding: '8px 12px', borderRadius: '8px', marginBottom: '12px' }}>
                  An assignment uses this set. You can still change groups until students submit; after that make a new set.
                </div>
              )}
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px' }}>
                <span style={{ fontSize: '13px', fontWeight: 700 }}>Make groups of</span>
                <input type="number" min="2" max="30" className="form-control" style={{ width: '80px', height: '36px' }} value={autoSize} onChange={(e) => setAutoSize(e.target.value)} data-testid="groups-size" />
                <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => autoMake('random')} data-testid="groups-random">At random</button>
                <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => autoMake('roll')} data-testid="groups-roll">By roll number</button>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setDraft((d) => ({ groups: [...d.groups, { key: `new${Date.now()}`, name: `Group ${d.groups.length + 1}`, studentIds: [] }] }))}>
                  <i className="fa-solid fa-plus me-1"></i> Add empty group
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '12px' }}>
                {draft.groups.map((g, gi) => (
                  <div key={g.key} style={{ border: '1px solid var(--border-color)', borderRadius: '10px', padding: '10px' }} data-group-card={g.name}>
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                      <input className="form-control" style={{ height: '32px', fontWeight: 700 }} value={g.name} maxLength={80} onChange={(e) => setDraft((d) => ({ groups: d.groups.map((x, i) => (i === gi ? { ...x, name: e.target.value } : x)) }))} />
                      <button type="button" className="btn btn-sm" style={{ color: 'var(--c-danger-fg)', background: 'none', border: 'none' }} title="Remove group" onClick={() => setDraft((d) => ({ groups: d.groups.filter((_, i) => i !== gi) }))}>
                        <i className="fa-solid fa-xmark"></i>
                      </button>
                    </div>
                    {g.studentIds.length === 0 && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No members</div>}
                    {g.studentIds.map((id) => {
                      const s = students.find((x) => x.id === id);
                      return (
                        <div key={id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', fontSize: '12.5px', padding: '3px 0' }}>
                          <span>{s ? studentLabel(s) : id}</span>
                          <select className="group-move-select" style={{ fontSize: '12px', width: '118px', padding: '2px 4px', height: '28px' }} value={g.key} onChange={(e) => (e.target.value === '' ? setDraft((d) => ({ groups: d.groups.map((x) => ({ ...x, studentIds: x.studentIds.filter((y) => y !== id) })) })) : moveStudent(id, e.target.value))} aria-label="Move to group">
                            {draft.groups.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
                            <option value="">Remove</option>
                          </select>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {unassigned.length > 0 && (
                <div style={{ marginTop: '14px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '6px' }}>Not in a group ({unassigned.length})</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {unassigned.map((s) => (
                      <span key={s.id} style={{ border: '1px dashed var(--border-color)', borderRadius: '8px', padding: '4px 8px', fontSize: '12.5px', display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                        {studentLabel(s)}
                        {draft.groups.length > 0 && (
                          <select style={{ fontSize: '12px' }} value="" onChange={(e) => e.target.value && moveStudent(s.id, e.target.value)} aria-label="Add to group">
                            <option value="">Add to…</option>
                            {draft.groups.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
                          </select>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-success" disabled={busy} onClick={saveDraft} data-testid="groups-save">
                  <i className="fa-solid fa-floppy-disk me-1"></i> Save groups
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default FacultyGroups;

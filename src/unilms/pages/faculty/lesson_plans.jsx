import React, { useEffect, useMemo, useState } from 'react';
import { facultyService } from '../../services/faculty.service';
import { teachingMethodsService } from '../../services/teachingMethods.service';
import { MethodChips } from '../../components/TeachingMethodFields';
import { notify, confirmDialog } from '../../utils/notify';

const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const asList = (v) => (Array.isArray(v) ? v : v?.data || []);
const STATUS_LABEL = { PLANNED: 'Planned', IN_PROGRESS: 'In progress', COMPLETED: 'Completed' };
const blank = { unitNumber: 1, unitTitle: '', topicTitle: '', plannedSessions: 1, plannedMethodCodes: [] };

// Faculty › Lesson Plans: topics per subject, with the planned teaching method for each topic.
const FacultyLessonPlans = () => {
  const [allocations, setAllocations] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [plans, setPlans] = useState([]);
  const [methods, setMethods] = useState([]);
  const [tmEnabled, setTmEnabled] = useState(false);
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState(null);
  const [editCodes, setEditCodes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const subjects = useMemo(() => {
    const m = new Map();
    allocations.forEach((a) => { if (a.subject?.id) m.set(a.subject.id, a.subject); });
    return Array.from(m.values()).sort((a, b) => String(a.code).localeCompare(String(b.code)));
  }, [allocations]);
  const methodName = (code) => methods.find((m) => m.code === code)?.name || code;

  useEffect(() => {
    Promise.allSettled([facultyService.getAllocations({ scope: 'faculty' }), teachingMethodsService.list(), teachingMethodsService.getSettings()]).then(([a, m, st]) => {
      const list = a.status === 'fulfilled' ? asList(a.value) : [];
      setAllocations(list);
      const first = list.map((x) => x.subject).filter(Boolean).sort((a, b) => String(a.code).localeCompare(String(b.code)))[0];
      if (first?.id) setSubjectId(first.id);
      if (m.status === 'fulfilled' && Array.isArray(m.value)) setMethods(m.value);
      setTmEnabled(st.status === 'fulfilled' ? st.value?.enabled !== false : false);
    });
  }, []);

  const loadPlans = async (sid) => {
    if (!sid) { setPlans([]); return; }
    setLoading(true);
    try {
      setPlans(asList(await facultyService.getLessonPlans({ subjectId: sid })));
    } catch (err) {
      notify(errMsg(err, 'Could not load lesson plans.'), 'error');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { loadPlans(subjectId); }, [subjectId]);

  const add = async (e) => {
    e.preventDefault();
    if (!form.topicTitle.trim()) return notify('Enter the topic.', 'warning');
    setBusy(true);
    try {
      await facultyService.createLessonPlan({
        subjectId,
        unitNumber: Number(form.unitNumber),
        unitTitle: form.unitTitle.trim() || undefined,
        topicTitle: form.topicTitle.trim(),
        plannedSessions: Number(form.plannedSessions),
        ...(tmEnabled ? { plannedMethodCodes: form.plannedMethodCodes } : {}),
      });
      notify('Topic added.', 'success');
      setForm({ ...blank, unitNumber: form.unitNumber, unitTitle: form.unitTitle });
      loadPlans(subjectId);
    } catch (err) {
      notify(errMsg(err, 'Could not add the topic.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const savePlanned = async (p) => {
    setBusy(true);
    try {
      await facultyService.updateLessonPlan(p.id, { plannedMethodCodes: editCodes });
      setEditingId(null);
      loadPlans(subjectId);
    } catch (err) {
      notify(errMsg(err, 'Could not save.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const setProgress = async (p, completedSessions) => {
    try {
      await facultyService.updateLessonPlan(p.id, { completedSessions });
      loadPlans(subjectId);
    } catch (err) {
      notify(errMsg(err, 'Could not update progress.'), 'error');
    }
  };

  const remove = async (p) => {
    const ok = await confirmDialog({ title: 'Delete topic', message: `Delete "${p.topicTitle}" from the lesson plan?`, confirmText: 'Delete', variant: 'danger' });
    if (!ok) return;
    try {
      await facultyService.deleteLessonPlan(p.id);
      loadPlans(subjectId);
    } catch (err) {
      notify(errMsg(err, 'Could not delete.'), 'error');
    }
  };

  const th = { padding: '9px 10px', fontSize: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-color, var(--c-border))', background: 'var(--bg-subtle, #f8fafc)' };
  const td = { padding: '9px 10px', fontSize: '13px', borderBottom: '1px solid var(--border-color, #f1f5f9)', verticalAlign: 'top' };

  return (
    <section className="view-section active">
      <div className="card" style={{ padding: '18px 20px', borderRadius: '14px', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}><i className="fa-solid fa-list-ol me-2" style={{ color: 'var(--primary)' }}></i>Lesson Plans</h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>
            Plan the topics of each subject{tmEnabled ? ' and how you will teach them. The planned method is pre-selected when you mark attendance for that topic.' : '.'}
          </p>
        </div>
        <select className="form-control" style={{ maxWidth: '320px' }} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Subject">
          {subjects.length === 0 && <option value="">No subjects allocated</option>}
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}
        </select>
      </div>

      {subjectId && (
        <form onSubmit={add} className="card" style={{ padding: '14px 16px', borderRadius: '14px', marginBottom: '14px', display: 'grid', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '90px minmax(140px, 1fr) minmax(200px, 2fr) 110px auto', gap: '10px', alignItems: 'end' }} className="lp-form-row">
            <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Unit</label><input type="number" min={1} max={50} className="form-control" value={form.unitNumber} onChange={(e) => setForm({ ...form, unitNumber: e.target.value })} /></div>
            <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Unit title</label><input className="form-control" maxLength={255} value={form.unitTitle} onChange={(e) => setForm({ ...form, unitTitle: e.target.value })} placeholder="e.g. Graphs" /></div>
            <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Topic *</label><input className="form-control" name="lpTopic" maxLength={255} value={form.topicTitle} onChange={(e) => setForm({ ...form, topicTitle: e.target.value })} placeholder="e.g. Graph BFS" /></div>
            <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Classes</label><input type="number" min={1} max={200} className="form-control" value={form.plannedSessions} onChange={(e) => setForm({ ...form, plannedSessions: e.target.value })} /></div>
            <button type="submit" className="btn btn-primary" disabled={busy}><i className="fa-solid fa-plus me-1"></i> Add topic</button>
          </div>
          {tmEnabled && methods.length > 0 && (
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>Planned method <span style={{ fontWeight: 400, color: 'var(--text-muted, #64748b)' }}>(optional)</span></label>
              <MethodChips methods={methods} value={form.plannedMethodCodes} onChange={(v) => setForm({ ...form, plannedMethodCodes: v })} />
            </div>
          )}
        </form>
      )}

      <div className="card" style={{ padding: 0, borderRadius: '14px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }} data-testid="lp-table">
          <thead><tr><th style={th}>Unit</th><th style={th}>Topic</th>{tmEnabled && <th style={th}>Planned method</th>}<th style={th}>Progress</th><th style={th}>Status</th><th style={th}></th></tr></thead>
          <tbody>
            {loading && <tr><td style={td} colSpan={6}>Loading…</td></tr>}
            {!loading && plans.length === 0 && <tr><td style={td} colSpan={6}>No topics planned for this subject yet.</td></tr>}
            {!loading && plans.map((p) => (
              <tr key={p.id}>
                <td style={td}>{p.unitNumber}{p.unitTitle ? ` · ${p.unitTitle}` : ''}</td>
                <td style={{ ...td, fontWeight: 600 }}>{p.topicTitle}</td>
                {tmEnabled && (
                  <td style={td}>
                    {editingId === p.id ? (
                      <div style={{ display: 'grid', gap: '6px' }}>
                        <MethodChips methods={methods} value={editCodes} onChange={setEditCodes} disabled={busy} />
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" className="btn btn-primary" style={{ padding: '3px 10px' }} disabled={busy} onClick={() => savePlanned(p)}>Save</button>
                          <button type="button" className="btn btn-outline" style={{ padding: '3px 10px' }} onClick={() => setEditingId(null)}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" className="btn btn-link" style={{ padding: 0, fontSize: '13px', textAlign: 'left' }} onClick={() => { setEditingId(p.id); setEditCodes(p.plannedMethodCodes || []); }}>
                        {(p.plannedMethodCodes || []).length ? p.plannedMethodCodes.map(methodName).join(', ') : 'Set method'}
                      </button>
                    )}
                  </td>
                )}
                <td style={td}>
                  <select className="form-control" style={{ width: '110px', padding: '3px 6px' }} value={p.completedSessions} onChange={(e) => setProgress(p, Number(e.target.value))} aria-label={`Classes done for ${p.topicTitle}`}>
                    {Array.from({ length: (p.plannedSessions || 1) + 1 }, (_, i) => <option key={i} value={i}>{i} of {p.plannedSessions}</option>)}
                  </select>
                </td>
                <td style={td}>{STATUS_LABEL[p.status] || p.status}</td>
                <td style={{ ...td, textAlign: 'right' }}><button type="button" className="btn btn-outline" style={{ padding: '3px 10px', color: 'var(--c-danger-fg)' }} onClick={() => remove(p)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default FacultyLessonPlans;

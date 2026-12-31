import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { teachingMethodsService } from '../../../services/teachingMethods.service';
import { notify, confirmDialog } from '../../../utils/notify';

const CATEGORIES = [
  { value: 'LECTURE', label: 'Lecture' },
  { value: 'PARTICIPATIVE', label: 'Participative' },
  { value: 'EXPERIENTIAL', label: 'Experiential' },
  { value: 'PROBLEM_SOLVING', label: 'Problem solving' },
];
const catLabel = (v) => CATEGORIES.find((c) => c.value === v)?.label || v;
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

const canManage = () => {
  try {
    const u = JSON.parse(localStorage.getItem('unilms_user') || 'null');
    return Boolean(u?.is_org_admin) || ['admin', 'campus_admin', 'super_admin'].includes(String(u?.role || '').toLowerCase())
      || (Array.isArray(u?.permissions) && u.permissions.includes('acad_teaching_methods'));
  } catch {
    return false;
  }
};

const blankForm = { code: '', name: '', category: 'PARTICIPATIVE', isStudentCentric: true };

// Academics › Teaching Methods: the list teachers pick from when they mark attendance.
const TeachingMethods = () => {
  const [methods, setMethods] = useState([]);
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(blankForm);
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState(blankForm);
  const manage = canManage();

  const load = async () => {
    setLoading(true);
    try {
      const [list, settings] = await Promise.all([teachingMethodsService.list(true), teachingMethodsService.getSettings()]);
      setMethods(Array.isArray(list) ? list : []);
      setEnabled(settings?.enabled !== false);
    } catch (err) {
      notify(errMsg(err, 'Could not load teaching methods.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      await fn();
      if (okMsg) notify(okMsg, 'success');
      await load();
      return true;
    } catch (err) {
      notify(errMsg(err, 'Could not save.'), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) return notify('Enter a name and a short code.', 'warning');
    const ok = await run(() => teachingMethodsService.create({ ...form, code: form.code.trim().toUpperCase(), name: form.name.trim() }), `"${form.name.trim()}" added.`);
    if (ok) setForm(blankForm);
  };

  const startEdit = (m) => {
    setEditId(m.id);
    setEditForm({ code: m.code, name: m.name, category: m.category, isStudentCentric: m.isStudentCentric });
  };

  const saveEdit = async (m) => {
    const payload = { name: editForm.name.trim(), category: editForm.category, isStudentCentric: editForm.isStudentCentric };
    if (editForm.code.trim().toUpperCase() !== m.code) payload.code = editForm.code.trim().toUpperCase();
    const ok = await run(() => teachingMethodsService.update(m.id, payload), 'Saved.');
    if (ok) setEditId(null);
  };

  const toggleActive = (m) => run(() => teachingMethodsService.update(m.id, { isActive: !m.isActive }), m.isActive ? `"${m.name}" hidden. Old classes still show it.` : `"${m.name}" shown again.`);

  const move = (idx, dir) => {
    const next = [...methods];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    setMethods(next);
    run(() => teachingMethodsService.reorder(next.map((m) => m.id)));
  };

  const remove = async (m) => {
    const ok = await confirmDialog({ title: 'Delete teaching method', message: `Delete "${m.name}"? It has never been used on a class.`, confirmText: 'Delete', variant: 'danger' });
    if (ok) run(() => teachingMethodsService.remove(m.id), `"${m.name}" deleted.`);
  };

  const toggleFeature = async () => {
    const next = !enabled;
    if (!next) {
      const ok = await confirmDialog({ title: 'Switch off teaching methods?', message: 'Teachers will no longer see the method fields on attendance and lesson plans. Methods already recorded are kept.', confirmText: 'Switch off', variant: 'danger' });
      if (!ok) return;
    }
    run(() => teachingMethodsService.setSettings(next), next ? 'Teaching methods switched on.' : 'Teaching methods switched off.');
  };

  const cell = { padding: '10px 12px', borderBottom: '1px solid var(--border-color, var(--c-border))', fontSize: '13px', verticalAlign: 'middle' };

  return (
    <section className="view-section active">
      <div className="card" style={{ padding: '18px 20px', borderRadius: '14px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}><i className="fa-solid fa-people-group me-2" style={{ color: 'var(--primary)' }}></i>Teaching Methods</h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>
            Teachers pick these when they mark attendance. "Student-centric" methods count towards NAAC 2.3.1.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <Link to="/unilms/org/academics/teaching_methods_report" className="btn btn-outline" style={{ borderRadius: '8px' }}><i className="fa-solid fa-chart-column me-1"></i> Teaching Methods Report</Link>
          {manage && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              <input type="checkbox" checked={enabled} onChange={toggleFeature} disabled={busy} data-testid="tm-enabled" />
              Teaching methods {enabled ? 'on' : 'off'}
            </label>
          )}
        </div>
      </div>

      {manage && (
        <form onSubmit={add} className="card" style={{ padding: '14px 16px', borderRadius: '14px', marginBottom: '16px', display: 'grid', gridTemplateColumns: 'minmax(180px, 2fr) minmax(110px, 1fr) minmax(150px, 1fr) auto auto', gap: '10px', alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Name</label>
            <input className="form-control" name="tmName" value={form.name} maxLength={100} placeholder="e.g. Flipped classroom" onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Short code</label>
            <input className="form-control" name="tmCode" value={form.code} maxLength={30} placeholder="FLIPPED" onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Category</label>
            <select className="form-control" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, isStudentCentric: e.target.value !== 'LECTURE' })}>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 600, paddingBottom: '8px' }}>
            <input type="checkbox" checked={form.isStudentCentric} onChange={(e) => setForm({ ...form, isStudentCentric: e.target.checked })} /> Student-centric
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy} style={{ borderRadius: '8px' }}><i className="fa-solid fa-plus me-1"></i> Add</button>
        </form>
      )}

      <div className="card" style={{ padding: 0, borderRadius: '14px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--bg-subtle, #f8fafc)', textAlign: 'left' }}>
              <th style={cell}>Order</th><th style={cell}>Method</th><th style={cell}>Code</th><th style={cell}>Category</th>
              <th style={cell}>Student-centric</th><th style={cell}>Used on</th><th style={cell}>Status</th>{manage && <th style={cell}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td style={cell} colSpan={8}>Loading…</td></tr>}
            {!loading && methods.length === 0 && <tr><td style={cell} colSpan={8}>No teaching methods yet.</td></tr>}
            {!loading && methods.map((m, idx) => (
              <tr key={m.id} data-testid={`tm-row-${m.code}`} style={{ opacity: m.isActive ? 1 : 0.55 }}>
                <td style={cell}>
                  {manage ? (
                    <span style={{ display: 'inline-flex', gap: '4px' }}>
                      <button type="button" className="btn btn-outline" style={{ padding: '2px 7px' }} disabled={busy || idx === 0} onClick={() => move(idx, -1)} aria-label={`Move ${m.name} up`}><i className="fa-solid fa-arrow-up"></i></button>
                      <button type="button" className="btn btn-outline" style={{ padding: '2px 7px' }} disabled={busy || idx === methods.length - 1} onClick={() => move(idx, 1)} aria-label={`Move ${m.name} down`}><i className="fa-solid fa-arrow-down"></i></button>
                    </span>
                  ) : idx + 1}
                </td>
                {editId === m.id ? (
                  <>
                    <td style={cell}><input className="form-control" value={editForm.name} maxLength={100} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></td>
                    <td style={cell}>
                      <input className="form-control" value={editForm.code} maxLength={30} disabled={m.usedCount > 0} title={m.usedCount > 0 ? 'Used on classes: the code cannot change' : ''} onChange={(e) => setEditForm({ ...editForm, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} />
                    </td>
                    <td style={cell}>
                      <select className="form-control" value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}>
                        {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                      </select>
                    </td>
                    <td style={cell}><input type="checkbox" checked={editForm.isStudentCentric} onChange={(e) => setEditForm({ ...editForm, isStudentCentric: e.target.checked })} /></td>
                  </>
                ) : (
                  <>
                    <td style={{ ...cell, fontWeight: 600 }}>{m.name}</td>
                    <td style={cell}><code>{m.code}</code></td>
                    <td style={cell}>{catLabel(m.category)}</td>
                    <td style={cell}>{m.isStudentCentric ? <span style={{ color: 'var(--c-success-fg)', fontWeight: 700 }}>Yes</span> : 'No'}</td>
                  </>
                )}
                <td style={cell}>{m.usedCount || 0}</td>
                <td style={cell}>{m.isActive ? 'Shown' : 'Hidden'}</td>
                {manage && (
                  <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                    {editId === m.id ? (
                      <>
                        <button type="button" className="btn btn-primary" style={{ padding: '4px 10px', marginRight: '6px' }} disabled={busy} onClick={() => saveEdit(m)}>Save</button>
                        <button type="button" className="btn btn-outline" style={{ padding: '4px 10px' }} onClick={() => setEditId(null)}>Cancel</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', marginRight: '6px' }} disabled={busy} onClick={() => startEdit(m)}>Edit</button>
                        <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', marginRight: '6px' }} disabled={busy} onClick={() => toggleActive(m)}>{m.isActive ? 'Hide' : 'Show'}</button>
                        {!m.usedCount && <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', color: 'var(--c-danger-fg)' }} disabled={busy} onClick={() => remove(m)}>Delete</button>}
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '10px' }}>
        A method already used on a class or lesson plan cannot be deleted; hide it instead. Hidden methods no longer appear on the attendance form but still show on old classes.
      </p>
    </section>
  );
};

export default TeachingMethods;

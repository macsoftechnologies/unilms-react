import React, { useEffect, useMemo, useState } from 'react';
import { superAdminService } from '../../services/superAdmin.service';
import { notify, confirmDialog } from '../../utils/notify';

const ACCREDITATION = [
  ['ENGINEERING', 'Engineering (NBA)'],
  ['MANAGEMENT', 'Management'],
  ['PHARMACY', 'Pharmacy'],
  ['COMPUTER_APPLICATIONS', 'Computer Applications'],
  ['ARCHITECTURE', 'Architecture'],
  ['GENERAL', 'General (UGC / NAAC)'],
];
const LEVELS = ['UG', 'Degree', 'PG', 'PharmD', 'Diploma'];
const ACC_LABEL = Object.fromEntries(ACCREDITATION);


const card = {
  background: 'var(--bg-card, #ffffff)',
  padding: '16px 20px',
  borderRadius: '14px',
  border: '1px solid var(--border-color, var(--c-border))',
  maxWidth: '1100px',
  boxShadow: 'var(--shadow-sm)',
  marginTop: '16px',
};
const cell = { padding: '5px 6px', verticalAlign: 'middle' };
const input = { width: '100%', padding: '6px 8px', border: '1px solid var(--c-border)', borderRadius: '7px', fontSize: '12.5px' };

/**
 * Super Admin → Settings → Master Data → Degree Catalogue.
 * Colleges create programs by choosing a degree from this list; level, duration, term type and
 * accreditation type (and so the standard POs) come from it. Changes affect programs created later.
 */
const DegreeCatalogEditor = () => {
  const [rows, setRows] = useState([]);
  const [snapshot, setSnapshot] = useState('[]');
  const [usage, setUsage] = useState({});
  const [usingDefaults, setUsingDefaults] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await superAdminService.getDegreeCatalog();
      const list = Array.isArray(res?.catalog) ? res.catalog : [];
      setRows(list);
      setSnapshot(JSON.stringify(list));
      setUsage(res?.usage || {});
      setUsingDefaults(Boolean(res?.usingDefaults));
    } catch (err) {
      notify('Could not load the degree catalogue: ' + (err.response?.data?.message || err.message), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const dirty = useMemo(() => JSON.stringify(rows) !== snapshot, [rows, snapshot]);
  const update = (i, field, value) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  const add = () => setRows((prev) => [...prev, { code: '', name: '', fullName: '', level: 'UG', durationYears: 4, termType: 'SEMESTER', accreditationType: 'GENERAL', hasBranches: false, active: true }]);
  const remove = async (i) => {
    const r = rows[i];
    if (usage[r.code]) {
      notify(`${r.name || r.code} is used by ${usage[r.code]} program(s). Mark it inactive instead.`, 'warning');
      return;
    }
    const ok = await confirmDialog({ title: 'Remove degree', message: `Remove ${r.name || r.code || 'this row'} from the catalogue?`, confirmText: 'Remove', variant: 'danger' });
    if (ok) setRows((prev) => prev.filter((_, idx) => idx !== i));
  };

  const cancelEdit = async () => {
    if (dirty) {
      const ok = await confirmDialog({ title: 'Discard changes', message: 'Discard your unsaved changes to the degree catalogue?', confirmText: 'Discard', variant: 'danger' });
      if (!ok) return;
    }
    setRows(JSON.parse(snapshot));
    setEditing(false);
  };

  const save = async () => {
    const ok = await confirmDialog({
      title: 'Save degree catalogue',
      message: 'This list is shared by every college on the platform. New programs in all colleges will use it. Save the changes?',
      confirmText: 'Save for all colleges',
      variant: 'primary',
    });
    if (!ok) return;
    setSaving(true);
    try {
      const res = await superAdminService.saveDegreeCatalog(rows.map((r) => ({ ...r, durationYears: Number(r.durationYears) })));
      const list = res?.catalog || rows;
      setRows(list);
      setSnapshot(JSON.stringify(list));
      setUsingDefaults(false);
      setEditing(false);
      notify('Degree catalogue saved. New programs use it straight away.', 'success');
    } catch (err) {
      notify(err.response?.data?.message || err.message, 'error', 8000);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={card}>Loading degree catalogue…</div>;

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '13.5px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Degree Catalogue</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '12px', color: usingDefaults ? '#92400E' : '#047857', fontWeight: 600 }}>
            {usingDefaults ? 'Using the built-in list' : 'Saved catalogue in use'}
          </span>
          {!editing && (
            <button type="button" onClick={() => setEditing(true)} style={{ padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 700, background: 'var(--c-brand-tint)', color: 'var(--c-brand)', border: '1px solid #C7D2FE', cursor: 'pointer' }}>
              <i className="fa-solid fa-pen me-1" /> Edit
            </button>
          )}
        </div>
      </div>
      <p style={{ margin: '4px 0 12px', fontSize: '12.5px', color: 'var(--c-text-muted)', lineHeight: 1.5 }}>
        Colleges create programs by picking a degree here, then the department and branch. Level, duration, term type and accreditation type come from the degree,
        and its standard POs are created automatically. Editing a degree changes only programs created afterwards. A degree used by programs can be made inactive but not removed.
      </p>
      {!editing ? (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', minWidth: '900px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', textAlign: 'left' }}>
                <th style={cell}>Code</th><th style={cell}>Degree</th><th style={cell}>Level</th><th style={cell}>Years</th>
                <th style={cell}>Term</th><th style={cell}>Accreditation</th><th style={cell}>Branches</th><th style={cell}>Status</th><th style={cell}>Programs</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--c-border)', opacity: r.active === false ? 0.55 : 1 }}>
                  <td style={{ ...cell, fontWeight: 700 }}>{r.code}</td>
                  <td style={cell}><strong>{r.name}</strong><div style={{ color: 'var(--c-text-muted)', fontSize: '12px' }}>{r.fullName}</div></td>
                  <td style={cell}>{r.level}</td>
                  <td style={cell}>{r.durationYears}</td>
                  <td style={cell}>{r.termType === 'ANNUAL' ? 'Annual' : 'Semester'}</td>
                  <td style={cell}>{ACC_LABEL[r.accreditationType] || r.accreditationType}</td>
                  <td style={cell}>{r.hasBranches ? 'Yes' : 'No'}</td>
                  <td style={cell}>
                    <span style={{ fontSize: '12px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: r.active === false ? '#F1F5F9' : '#ECFDF5', color: r.active === false ? '#64748b' : '#047857' }}>
                      {r.active === false ? 'Inactive' : 'Active'}
                    </span>
                  </td>
                  <td style={cell}>{usage[r.code] || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
      <>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', minWidth: '980px' }}>
          <thead>
            <tr style={{ background: 'var(--c-surface-subtle)', textAlign: 'left' }}>
              <th style={cell}>Code</th><th style={cell}>Short name</th><th style={cell}>Full name</th><th style={cell}>Level</th>
              <th style={cell}>Years</th><th style={cell}>Term</th><th style={cell}>Accreditation</th><th style={cell}>Branches</th>
              <th style={cell}>Active</th><th style={cell}>Programs</th><th style={cell} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} style={{ borderTop: '1px solid var(--c-border)', opacity: r.active === false ? 0.55 : 1 }}>
                <td style={{ ...cell, width: '90px' }}>
                  <input style={input} value={r.code} disabled={Boolean(usage[r.code])} title={usage[r.code] ? 'Used by programs — code cannot change' : ''}
                    onChange={(e) => update(i, 'code', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
                </td>
                <td style={{ ...cell, width: '110px' }}><input style={input} value={r.name} onChange={(e) => update(i, 'name', e.target.value)} /></td>
                <td style={cell}><input style={input} value={r.fullName} onChange={(e) => update(i, 'fullName', e.target.value)} /></td>
                <td style={{ ...cell, width: '95px' }}>
                  <select style={input} value={r.level} onChange={(e) => update(i, 'level', e.target.value)}>
                    {Array.from(new Set([...LEVELS, r.level])).map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </td>
                <td style={{ ...cell, width: '64px' }}><input type="number" min="1" max="7" style={input} value={r.durationYears} onChange={(e) => update(i, 'durationYears', e.target.value)} /></td>
                <td style={{ ...cell, width: '105px' }}>
                  <select style={input} value={r.termType} onChange={(e) => update(i, 'termType', e.target.value)}>
                    <option value="SEMESTER">Semester</option>
                    <option value="ANNUAL">Annual</option>
                  </select>
                </td>
                <td style={{ ...cell, width: '160px' }}>
                  <select style={input} value={r.accreditationType} onChange={(e) => update(i, 'accreditationType', e.target.value)}>
                    {ACCREDITATION.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </td>
                <td style={{ ...cell, textAlign: 'center' }}><input type="checkbox" checked={Boolean(r.hasBranches)} onChange={(e) => update(i, 'hasBranches', e.target.checked)} /></td>
                <td style={{ ...cell, textAlign: 'center' }}><input type="checkbox" checked={r.active !== false} onChange={(e) => update(i, 'active', e.target.checked)} /></td>
                <td style={{ ...cell, textAlign: 'center' }}>{usage[r.code] || 0}</td>
                <td style={cell}>
                  <button type="button" title="Remove" onClick={() => remove(i)} style={{ background: 'none', border: 'none', color: 'var(--c-danger-fg)', cursor: 'pointer' }}>
                    <i className="fa-solid fa-trash" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: '12px', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" onClick={add} style={{ padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700, background: 'var(--c-surface)', border: '1px solid var(--c-border)', color: 'var(--c-text)', cursor: 'pointer' }}>
          <i className="fa-solid fa-plus me-1" /> Add degree
        </button>
        <button type="button" disabled={saving || (!dirty && !usingDefaults)} onClick={save}
          style={{ padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700, background: 'var(--c-brand)', color: '#fff', border: 'none', cursor: 'pointer', opacity: saving || (!dirty && !usingDefaults) ? 0.6 : 1 }}>
          <i className="fa-solid fa-floppy-disk me-1" /> Save Degree Catalogue
        </button>
        <button type="button" disabled={saving} onClick={cancelEdit}
          style={{ padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700, background: 'var(--c-surface)', border: '1px solid var(--c-border)', color: 'var(--c-text)', cursor: 'pointer' }}>
          Cancel
        </button>
        {dirty && <span style={{ fontSize: '12px', color: 'var(--c-warning-fg)' }}>Unsaved changes</span>}
      </div>
      </>
      )}
    </div>
  );
};

export default DegreeCatalogEditor;

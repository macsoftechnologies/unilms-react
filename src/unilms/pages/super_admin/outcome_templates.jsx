import React, { useEffect, useMemo, useState } from 'react';
import { superAdminService } from '../../services/superAdmin.service';
import { confirmDialog, notify } from '../../utils/notify';

const TYPE_LABELS = {
  ENGINEERING: 'Engineering (NBA SAR 2025 — PO1 to PO11)',
  MANAGEMENT: 'Management (MBA / PGDM)',
  PHARMACY: 'Pharmacy (B.Pharm / M.Pharm / Pharm.D)',
  COMPUTER_APPLICATIONS: 'Computer Applications (MCA)',
  ARCHITECTURE: 'Architecture (B.Arch)',
  GENERAL: 'General (UGC / NAAC — B.Sc, B.Com, B.A)',
};

const card = {
  background: 'var(--bg-card, #ffffff)',
  padding: '16px 20px',
  borderRadius: '14px',
  border: '1px solid var(--border-color, var(--c-border))',
  maxWidth: '960px',
  boxShadow: 'var(--shadow-sm)',
  marginTop: '16px',
};
const input = { width: '100%', padding: '7px 9px', border: '1px solid var(--c-border)', borderRadius: '7px', fontSize: '13px' };
const btn = (bg, color = '#fff') => ({
  padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700, background: bg, color,
  border: bg === '#fff' ? '1px solid #cbd5e1' : 'none', cursor: 'pointer',
});

/**
 * Super Admin → Settings → Master Data → Outcome Templates.
 * The official Program Outcome (PO) wording for each program type, pasted once for every college.
 * New programs (and "Provision Standard POs") use it; "Apply to existing programs" updates POs that
 * colleges never edited.
 */
const OutcomeTemplatesEditor = () => {
  const [types, setTypes] = useState(Object.keys(TYPE_LABELS));
  const [builtIn, setBuiltIn] = useState({});
  const [templates, setTemplates] = useState({});
  const [savedSnapshot, setSavedSnapshot] = useState('{}');
  const [type, setType] = useState('ENGINEERING');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [applyReport, setApplyReport] = useState(null);
  const [editing, setEditing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await superAdminService.getOutcomeTemplates();
      const saved = res?.saved && typeof res.saved === 'object' ? res.saved : {};
      setTypes(Array.isArray(res?.types) && res.types.length ? res.types : Object.keys(TYPE_LABELS));
      setBuiltIn(res?.builtIn || {});
      setTemplates(saved);
      setSavedSnapshot(JSON.stringify(saved));
    } catch (err) {
      notify('Could not load outcome templates: ' + (err.response?.data?.message || err.message), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const rows = templates[type] || [];
  const usingBuiltIn = rows.length === 0;
  const dirty = useMemo(() => JSON.stringify(templates) !== savedSnapshot, [templates, savedSnapshot]);

  const setRows = (next) => setTemplates((prev) => ({ ...prev, [type]: next }));
  const updateRow = (i, field, value) => setRows(rows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  const removeRow = (i) => setRows(rows.filter((_, idx) => idx !== i));
  const addRow = () => setRows([...rows, { code: `PO${rows.length + 1}`, title: '', description: '' }]);
  const startFromBuiltIn = () => setRows((builtIn[type] || []).map((r) => ({ ...r })));

  const clearType = async () => {
    const ok = await confirmDialog({
      title: 'Use the built-in list',
      message: `Remove the saved wording for ${TYPE_LABELS[type] || type}? New programs will get the built-in list again after you save.`,
      confirmText: 'Remove',
      variant: 'danger',
    });
    if (ok) setRows([]);
  };

  const cancelEdit = async () => {
    if (dirty) {
      const ok = await confirmDialog({ title: 'Discard changes', message: 'Discard your unsaved changes to the outcome templates?', confirmText: 'Discard', variant: 'danger' });
      if (!ok) return;
    }
    setTemplates(JSON.parse(savedSnapshot));
    setEditing(false);
  };

  const save = async () => {
    const ok = await confirmDialog({
      title: 'Save outcome templates',
      message: 'These POs are shared by every college. New programs in all colleges will get this wording (existing programs change only if you use "Apply to existing programs"). Save the changes?',
      confirmText: 'Save for all colleges',
      variant: 'primary',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await superAdminService.saveOutcomeTemplates(templates);
      const saved = res?.saved || {};
      setTemplates(saved);
      setSavedSnapshot(JSON.stringify(saved));
      setEditing(false);
      notify('Outcome templates saved. New programs will use this wording.', 'success');
    } catch (err) {
      notify(err.response?.data?.message || err.message, 'error', 7000);
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (dirty) {
      notify('Save your changes first.', 'warning');
      return;
    }
    setBusy(true);
    try {
      const preview = await superAdminService.applyOutcomeTemplates(true);
      const list = preview?.programs || [];
      const changes = list.reduce((n, p) => n + (p.updated || 0) + (p.added || 0) + (p.removed || 0), 0);
      setApplyReport({ dryRun: true, programs: list });
      if (changes === 0) {
        notify('Nothing to change: existing programs already match, or were edited by their college.', 'info');
        return;
      }
      const ok = await confirmDialog({
        title: 'Apply to existing programs',
        message: `${changes} outcome change(s) across ${list.length} program(s) in all colleges. POs a college edited itself, and POs with CO–PO mappings that would be removed, are left as they are (listed below). Continue?`,
        confirmText: 'Apply',
        variant: 'primary',
      });
      if (!ok) return;
      const res = await superAdminService.applyOutcomeTemplates(false);
      setApplyReport({ dryRun: false, programs: res?.programs || [] });
      notify('Existing programs updated.', 'success');
    } catch (err) {
      notify(err.response?.data?.message || err.message, 'error', 7000);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div style={card}>Loading outcome templates…</div>;

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '6px' }}>
        <h3 style={{ margin: 0, fontSize: '13.5px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Outcome Templates (Program Outcomes)</h3>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select value={type} onChange={(e) => setType(e.target.value)} style={{ ...input, width: 'auto', minWidth: '300px' }}>
            {types.map((t) => (
              <option key={t} value={t}>{TYPE_LABELS[t] || t}{(templates[t] || []).length ? ' — official wording saved' : ''}</option>
            ))}
          </select>
          {!editing && (
            <button type="button" onClick={() => setEditing(true)} style={{ ...btn('#EEF2FF', '#4F46E5'), border: '1px solid #C7D2FE' }}>
              <i className="fa-solid fa-pen me-1" /> Edit
            </button>
          )}
        </div>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--c-text-muted)', lineHeight: 1.5 }}>
        Paste the official PO wording from the accrediting body&apos;s published document (for engineering: NBA SAR 2025, PO1–PO11).
        Every college&apos;s new program of this type gets these POs. PSOs are not listed here — each department adds its own.
      </p>

      {!editing ? (
        <div style={{ overflowX: 'auto' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: usingBuiltIn ? '#92400E' : '#047857', marginBottom: '6px' }}>
            {usingBuiltIn ? `Built-in list in use (${(builtIn[type] || []).length} POs; descriptions are summaries)` : `Official wording saved (${rows.length} POs)`}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', textAlign: 'left' }}>
                <th style={{ padding: '8px', width: '80px' }}>Code</th>
                <th style={{ padding: '8px', width: '240px' }}>Title</th>
                <th style={{ padding: '8px' }}>Description</th>
              </tr>
            </thead>
            <tbody>
              {(usingBuiltIn ? builtIn[type] || [] : rows).map((r, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--c-border)', verticalAlign: 'top' }}>
                  <td style={{ padding: '8px', fontWeight: 700 }}>{r.code}</td>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{r.title}</td>
                  <td style={{ padding: '8px', color: 'var(--c-text)' }}>{r.description}</td>
                </tr>
              ))}
              {(usingBuiltIn ? builtIn[type] || [] : rows).length === 0 && (
                <tr><td colSpan={3} style={{ padding: '10px', color: 'var(--c-text-muted)' }}>No POs for this type yet. Click Edit to add them.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : usingBuiltIn ? (
        <div style={{ padding: '12px', background: 'var(--c-warning-bg)', border: '1px solid #FDE68A', borderRadius: '10px', fontSize: '12.5px', color: 'var(--c-warning-fg)', marginBottom: '12px' }}>
          No official wording saved for this type. Programs get the built-in list
          ({(builtIn[type] || []).length} POs{(builtIn[type] || []).length ? ', descriptions are summaries' : ''}).
          <div style={{ marginTop: '8px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(builtIn[type] || []).length > 0 && (
              <button type="button" style={btn('#4F46E5')} onClick={startFromBuiltIn}>Start from the built-in list</button>
            )}
            <button type="button" style={btn('#fff', '#334155')} onClick={addRow}>Start empty</button>
          </div>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', textAlign: 'left' }}>
                <th style={{ padding: '8px', width: '80px' }}>Code</th>
                <th style={{ padding: '8px', width: '240px' }}>Title</th>
                <th style={{ padding: '8px' }}>Official description</th>
                <th style={{ padding: '8px', width: '40px' }} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--c-border)', verticalAlign: 'top' }}>
                  <td style={{ padding: '6px' }}><input style={input} value={r.code} onChange={(e) => updateRow(i, 'code', e.target.value.toUpperCase())} /></td>
                  <td style={{ padding: '6px' }}><input style={input} value={r.title} onChange={(e) => updateRow(i, 'title', e.target.value)} /></td>
                  <td style={{ padding: '6px' }}>
                    <textarea style={{ ...input, minHeight: '58px', resize: 'vertical' }} value={r.description} onChange={(e) => updateRow(i, 'description', e.target.value)} />
                  </td>
                  <td style={{ padding: '6px' }}>
                    <button type="button" title="Remove" onClick={() => removeRow(i)} style={{ background: 'none', border: 'none', color: 'var(--c-danger-fg)', cursor: 'pointer' }}>
                      <i className="fa-solid fa-trash" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: '8px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" style={btn('#fff', '#334155')} onClick={addRow}><i className="fa-solid fa-plus me-1" /> Add PO</button>
            <button type="button" style={btn('#fff', '#b91c1c')} onClick={clearType}>Use built-in list instead</button>
          </div>
        </div>
      )}

      <div style={{ marginTop: '14px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        {editing ? (
          <>
            <button type="button" disabled={busy || !dirty} onClick={save} style={{ ...btn('#4F46E5'), opacity: busy || !dirty ? 0.6 : 1 }}>
              <i className="fa-solid fa-floppy-disk me-1" /> Save Outcome Templates
            </button>
            <button type="button" disabled={busy} onClick={cancelEdit} style={btn('#fff', '#334155')}>Cancel</button>
            {dirty && <span style={{ fontSize: '12px', color: 'var(--c-warning-fg)' }}>Unsaved changes</span>}
          </>
        ) : (
          <button type="button" disabled={busy} onClick={apply} style={{ ...btn('#0f766e'), opacity: busy ? 0.6 : 1 }}>
            <i className="fa-solid fa-arrows-rotate me-1" /> Apply to existing programs (preview first)
          </button>
        )}
      </div>

      {applyReport && applyReport.programs.length > 0 && (
        <div style={{ marginTop: '14px', fontSize: '12.5px' }}>
          <div style={{ fontWeight: 700, marginBottom: '6px' }}>{applyReport.dryRun ? 'Preview' : 'Result'}</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', textAlign: 'left' }}>
                <th style={{ padding: '6px' }}>Program</th><th style={{ padding: '6px' }}>Type</th>
                <th style={{ padding: '6px' }}>Updated</th><th style={{ padding: '6px' }}>Added</th><th style={{ padding: '6px' }}>Removed</th>
                <th style={{ padding: '6px' }}>Left as is</th>
              </tr>
            </thead>
            <tbody>
              {applyReport.programs.map((p, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--c-border)' }}>
                  <td style={{ padding: '6px' }}>{p.program}</td>
                  <td style={{ padding: '6px' }}>{p.type}</td>
                  <td style={{ padding: '6px' }}>{p.updated}</td>
                  <td style={{ padding: '6px' }}>{p.added}</td>
                  <td style={{ padding: '6px' }}>{p.removed}</td>
                  <td style={{ padding: '6px', color: 'var(--c-warning-fg)' }}>
                    {[
                      p.keptBecauseEditedByCollege?.length ? `edited by college: ${p.keptBecauseEditedByCollege.join(', ')}` : '',
                      p.keptBecauseMapped?.length ? `has CO–PO mappings: ${p.keptBecauseMapped.join(', ')}` : '',
                      p.note || '',
                    ].filter(Boolean).join(' · ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default OutcomeTemplatesEditor;

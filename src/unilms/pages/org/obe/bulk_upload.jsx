import React, { useEffect, useState } from 'react';
import academicsService from '../../../services/academics.service';
import obeService from '../../../services/obe.service';
import { notify, confirmDialog } from '../../../utils/notify';

const KINDS = {
  cos: {
    label: 'Course outcomes (COs)',
    columns: ['subject_code', 'co_code', 'statement', 'bloom_level', 'target_pct'],
    sample: [
      ['CS201', 'CO1', 'Explain the basic operations of stacks, queues and linked lists', 'Understand', '60'],
      ['CS201', 'CO2', 'Apply tree and graph algorithms to solve problems', 'Apply', '60'],
    ],
    help: 'One row per CO. bloom_level: Remember, Understand, Apply, Analyze, Evaluate or Create (blank = Understand). target_pct is optional (blank = 60). Existing COs with the same code are updated.',
  },
  mappings: {
    label: 'CO–PO mapping',
    columns: ['subject_code', 'co_code', 'po_code', 'strength'],
    sample: [
      ['CS201', 'CO1', 'PO1', '3'],
      ['CS201', 'CO1', 'PSO1', '2'],
      ['CS201', 'CO2', 'PO2', '3'],
    ],
    help: 'One row per CO–PO link. strength: 1 (low), 2 (medium), 3 (high); 0 or blank removes the link. Upload the COs first; PSOs must already exist on the POs page.',
  },
};

/** Small CSV reader: commas, quoted values with "" escapes, CRLF or LF line ends. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i += 1; } else if (ch === '"') quoted = false; else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cur); cur = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const toCsv = (cols, data) => [cols, ...data].map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n');

const STATUS_COLOR = { create: '#166534', update: '#1D4ED8', remove: '#B45309', unchanged: '#64748B', error: '#B91C1C' };

/**
 * OBE → Upload COs & Mapping. Fill a whole semester's course outcomes and CO–PO mapping from a
 * CSV (e.g. taken from the university syllabus) instead of typing them subject by subject.
 * Always preview first; nothing is saved until "Save".
 */
const OrgObeBulkUpload = () => {
  const [programs, setPrograms] = useState([]);
  const [regulations, setRegulations] = useState([]);
  const [programId, setProgramId] = useState('');
  const [regulationId, setRegulationId] = useState('');
  const [kind, setKind] = useState('cos');
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    academicsService.getPrograms().then((r) => setPrograms(Array.isArray(r) ? r : (r?.data || []))).catch(() => setPrograms([]));
    academicsService.getRegulations().then((r) => setRegulations(Array.isArray(r) ? r : (r?.data || []))).catch(() => setRegulations([]));
  }, []);

  const spec = KINDS[kind];

  const downloadTemplate = () => {
    const blob = new Blob([toCsv(spec.columns, spec.sample)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = kind === 'cos' ? 'course_outcomes_template.csv' : 'co_po_mapping_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    setResult(null);
    if (!file) return;
    const text = await file.text();
    const table = parseCsv(text.replace(/^﻿/, ''));
    if (table.length < 2) {
      notify('The file needs a header row and at least one data row.', 'warning');
      setRows([]);
      return;
    }
    const header = table[0].map((h) => h.trim().toLowerCase());
    const missing = spec.columns.filter((c) => ['bloom_level', 'target_pct'].indexOf(c) === -1 && !header.includes(c));
    if (missing.length) {
      notify(`Missing column(s): ${missing.join(', ')}. Download the template to see the layout.`, 'error', 7000);
      setRows([]);
      return;
    }
    setFileName(file.name);
    setRows(table.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()]))));
  };

  const send = async (preview) => {
    if (!programId) { notify('Choose the program.', 'warning'); return; }
    if (rows.length === 0) { notify('Choose a CSV file first.', 'warning'); return; }
    if (!preview) {
      const s = result?.summary || {};
      const ok = await confirmDialog({
        title: 'Save upload',
        message: kind === 'cos'
          ? `Create ${s.create || 0} and update ${s.update || 0} course outcome(s)?`
          : `Create ${s.create || 0}, change ${s.update || 0} and remove ${s.remove || 0} CO–PO link(s)?`,
        confirmText: 'Save',
        variant: 'primary',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const payload = { programId, regulationId: regulationId || undefined, rows, preview };
      const res = kind === 'cos' ? await obeService.importCos(payload) : await obeService.importMappings(payload);
      setResult(res);
      if (!preview) {
        notify('Saved.', 'success');
        setRows([]);
        setFileName('');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Upload failed.', 'error', 7000);
    } finally {
      setBusy(false);
    }
  };

  const card = { background: '#fff', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '14px', padding: '18px 20px', marginBottom: '16px' };
  const s = result?.summary;

  return (
    <section className="view-section active">
      <div style={card}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>Upload COs &amp; CO–PO Mapping</h2>
        <p style={{ margin: '4px 0 14px', fontSize: '13px', color: '#64748b' }}>
          Fill a whole semester at once from a CSV file (for example from the university syllabus). You always see a preview first; nothing is saved until you click Save.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>What to upload</label>
            <select className="form-control" value={kind} onChange={(e) => { setKind(e.target.value); setRows([]); setResult(null); setFileName(''); }}>
              {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>Program *</label>
            <select className="form-control" value={programId} onChange={(e) => { setProgramId(e.target.value); setResult(null); }}>
              <option value="">-- Select Program --</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>Regulation (if the same subject code is in several)</label>
            <select className="form-control" value={regulationId} onChange={(e) => { setRegulationId(e.target.value); setResult(null); }}>
              <option value="">Any</option>
              {regulations.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
            </select>
          </div>
        </div>
        <div style={{ marginTop: '12px', fontSize: '12.5px', color: '#475569' }}>
          Columns: <code>{spec.columns.join(', ')}</code>. {spec.help}
        </div>
        <div style={{ marginTop: '12px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-outline" onClick={downloadTemplate}><i className="fa-solid fa-download me-1" /> Download template</button>
          <label className="btn btn-outline" style={{ cursor: 'pointer', margin: 0 }}>
            <i className="fa-solid fa-file-csv me-1" /> Choose CSV file
            <input type="file" accept=".csv,text/csv" onChange={onFile} style={{ display: 'none' }} />
          </label>
          {fileName && <span style={{ fontSize: '12.5px' }}>{fileName} · {rows.length} row(s)</span>}
          <button type="button" className="btn btn-primary" disabled={busy || rows.length === 0} onClick={() => send(true)}>Preview</button>
          {result?.preview && s && s.error === 0 && (s.create + s.update + (s.remove || 0)) > 0 && (
            <button type="button" className="btn btn-primary" style={{ background: '#047857', border: 'none' }} disabled={busy} onClick={() => send(false)}>Save</button>
          )}
        </div>
      </div>

      {result && (
        <div style={card}>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '13px', fontWeight: 700, marginBottom: '10px' }}>
            <span>{result.preview ? 'Preview' : 'Saved'}:</span>
            <span style={{ color: STATUS_COLOR.create }}>{s.create} new</span>
            <span style={{ color: STATUS_COLOR.update }}>{s.update} changed</span>
            {s.remove !== undefined && <span style={{ color: STATUS_COLOR.remove }}>{s.remove} removed</span>}
            <span style={{ color: STATUS_COLOR.unchanged }}>{s.unchanged} unchanged</span>
            <span style={{ color: STATUS_COLOR.error }}>{s.error} with errors</span>
          </div>
          {result.preview && s.error > 0 && (
            <div style={{ fontSize: '12.5px', color: '#B91C1C', marginBottom: '8px' }}>Fix the rows with errors in the file and preview again. Nothing has been saved.</div>
          )}
          <div style={{ overflowX: 'auto', maxHeight: '460px', overflowY: 'auto' }}>
            <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
              <thead>
                <tr><th>Row</th><th>Subject</th><th>CO</th>{kind === 'mappings' && <><th>PO</th><th>Strength</th></>}<th>Result</th><th>Note</th></tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td><td>{r.subject_code}</td><td>{r.co_code}</td>
                    {kind === 'mappings' && <><td>{r.po_code}</td><td>{r.strength || '—'}</td></>}
                    <td style={{ color: STATUS_COLOR[r.status] || '#334155', fontWeight: 700 }}>{r.status}</td>
                    <td>{r.message || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

export default OrgObeBulkUpload;

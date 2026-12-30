import React, { useEffect, useState, useCallback } from 'react';
import apiClient from '../../../services/api';
import { notify } from '../../../utils/notify';

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '—');
const STATUS_COLORS = {
  Applied: { bg: '#FEF3C7', fg: '#92400E' },
  Completed: { bg: '#DCFCE7', fg: '#166534' },
  Rejected: { bg: '#FEE2E2', fg: '#991B1B' },
  Cancelled: { bg: '#E5E7EB', fg: '#374151' },
};

/**
 * Exam cell: revaluation / recounting requests. Completing a request with the re-checked marks
 * applies the regulation's rule (default: the higher of old and new marks) and re-grades the subject.
 */
const OrgExaminationsRevaluations = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('Applied');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null); // { row, action, newMarks, remarks }
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.get('/examinations/revaluations', { params: { status } });
      setRows(Array.isArray(data) ? data : []);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not load requests.', 'error');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    return !q || `${r.rollNumber} ${r.studentName} ${r.subjectCode} ${r.subjectName}`.toLowerCase().includes(q);
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!modal) return;
    if (modal.action === 'COMPLETE' && (modal.newMarks === '' || Number(modal.newMarks) < 0 || Number(modal.newMarks) > Number(modal.row.maxMarks || 100))) {
      notify(`Enter the re-checked marks (0 to ${modal.row.maxMarks || 100}).`, 'warning');
      return;
    }
    if (modal.action === 'REJECT' && !modal.remarks.trim()) {
      notify('Give a reason for rejecting.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient.patch(`/examinations/revaluations/${modal.row.id}/decide`, {
        action: modal.action,
        newMarks: modal.action === 'COMPLETE' ? Number(modal.newMarks) : undefined,
        remarks: modal.remarks.trim() || undefined,
      });
      notify(
        modal.action === 'COMPLETE'
          ? `Done. Final marks: ${Number(res?.finalMarks ?? modal.newMarks)}.`
          : 'Request rejected.',
        'success',
      );
      setModal(null);
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not save.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="view-section active">
      <div className="view-header" style={{ marginBottom: '18px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>Revaluation &amp; Recounting</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '4px 0 0' }}>
          Requests from students after results are published. Enter the re-checked marks to complete a request; the
          regulation decides the final marks (usually the higher of old and new) and the grade and backlog are updated.
        </p>
      </div>

      <div className="card" style={{ padding: '12px 14px', marginBottom: '14px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="form-control" style={{ maxWidth: '320px', height: '36px' }} placeholder="Search roll no, name or subject…" value={search} onChange={(e) => setSearch(e.target.value)} />
        {['Applied', 'Completed', 'Rejected', 'Cancelled', 'ALL'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className="btn btn-sm"
            style={{
              borderRadius: '999px',
              border: status === s ? '1px solid #4F46E5' : '1px solid #E2E8F0',
              background: status === s ? '#EEF2FF' : '#F8FAFC',
              color: status === s ? '#4338CA' : '#475569',
              fontWeight: status === s ? 700 : 500,
            }}
          >
            {s === 'ALL' ? 'All' : s === 'Applied' ? 'Waiting' : s}
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="table" style={{ width: '100%', fontSize: '13px', margin: 0 }}>
          <thead>
            <tr style={{ background: '#F8FAFC' }}>
              <th style={{ padding: '10px' }}>Applied on</th>
              <th>Student</th>
              <th>Exam / Subject</th>
              <th>Type</th>
              <th>Old marks</th>
              <th>Re-checked</th>
              <th>Final</th>
              <th>Status</th>
              <th style={{ textAlign: 'right', paddingRight: '12px' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="9" style={{ padding: '30px', textAlign: 'center', color: '#64748B' }}>Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="9" style={{ padding: '30px', textAlign: 'center', color: '#64748B' }}>No requests.</td></tr>
            ) : (
              filtered.map((r) => {
                const c = STATUS_COLORS[r.status] || STATUS_COLORS.Cancelled;
                return (
                  <tr key={r.id}>
                    <td style={{ padding: '10px' }}>{fmtDate(r.createdAt)}</td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{r.studentName}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748B' }}>{r.rollNumber} · {r.batch}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.subjectCode} — {r.subjectName}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748B' }}>{r.examTitle}</div>
                      {r.reason && <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>“{r.reason}”</div>}
                    </td>
                    <td>{r.type === 'RECOUNTING' ? 'Recounting' : 'Revaluation'}</td>
                    <td>{r.oldMarks} / {r.maxMarks ?? '—'}</td>
                    <td>{r.newMarks ?? '—'}</td>
                    <td style={{ fontWeight: 700 }}>{r.finalMarks ?? '—'}</td>
                    <td>
                      <span style={{ background: c.bg, color: c.fg, padding: '2px 8px', borderRadius: '6px', fontWeight: 700, fontSize: '11.5px' }}>{r.status === 'Applied' ? 'Waiting' : r.status}</span>
                      {r.remarks && <div style={{ fontSize: '11px', color: '#64748B', marginTop: '3px', maxWidth: '200px' }}>{r.remarks}</div>}
                    </td>
                    <td style={{ textAlign: 'right', paddingRight: '12px', whiteSpace: 'nowrap' }}>
                      {r.status === 'Applied' && (
                        <>
                          <button type="button" className="btn btn-sm btn-primary" style={{ marginRight: '6px' }} onClick={() => setModal({ row: r, action: 'COMPLETE', newMarks: '', remarks: '' })}>
                            Enter marks
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setModal({ row: r, action: 'REJECT', newMarks: '', remarks: '' })}>
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '16px' }}>
          <form onSubmit={submit} style={{ background: '#fff', borderRadius: '12px', padding: '20px', width: '100%', maxWidth: '440px' }}>
            <h4 style={{ margin: '0 0 6px' }}>{modal.action === 'COMPLETE' ? 'Enter re-checked marks' : 'Reject request'}</h4>
            <div style={{ fontSize: '13px', color: '#475569', marginBottom: '12px' }}>
              {modal.row.studentName} ({modal.row.rollNumber}) · {modal.row.subjectCode} · old marks {modal.row.oldMarks} / {modal.row.maxMarks ?? '—'}
            </div>
            {modal.action === 'COMPLETE' && (
              <div style={{ marginBottom: '10px' }}>
                <label className="form-label">Re-checked marks (0 to {modal.row.maxMarks ?? 100}) *</label>
                <input type="number" step="0.5" min="0" max={modal.row.maxMarks ?? 100} className="form-control" value={modal.newMarks} onChange={(e) => setModal({ ...modal, newMarks: e.target.value })} autoFocus />
                <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '4px' }}>
                  The regulation's rule is applied: usually the student keeps the higher of the old and the new marks.
                </div>
              </div>
            )}
            <div style={{ marginBottom: '14px' }}>
              <label className="form-label">{modal.action === 'REJECT' ? 'Reason *' : 'Remarks (optional)'}</label>
              <textarea rows={3} className="form-control" value={modal.remarks} onChange={(e) => setModal({ ...modal, remarks: e.target.value })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setModal(null)} disabled={saving}>Cancel</button>
              <button type="submit" className={modal.action === 'REJECT' ? 'btn btn-danger' : 'btn btn-primary'} disabled={saving}>
                {saving ? 'Saving…' : modal.action === 'REJECT' ? 'Reject' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

export default OrgExaminationsRevaluations;

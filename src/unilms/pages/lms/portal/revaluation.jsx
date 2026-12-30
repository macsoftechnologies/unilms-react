import React, { useEffect, useState, useCallback } from 'react';
import apiClient from '../../../services/api';
import { notify, confirmText } from '../../../utils/notify';

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '—');

/** Student: apply for revaluation / recounting of a published end-semester or supplementary result. */
const LmsRevaluation = () => {
  const [options, setOptions] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null); // { option, type, reason }
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [opts, mine] = await Promise.all([
        apiClient.get('/examinations/revaluations/my-options'),
        apiClient.get('/examinations/revaluations/my'),
      ]);
      setOptions(Array.isArray(opts) ? opts : []);
      setRequests(Array.isArray(mine) ? mine : []);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not load your results.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const apply = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post('/examinations/revaluations', {
        examMarkId: form.option.examMarkId,
        type: form.type,
        reason: form.reason.trim() || undefined,
      });
      notify('Request sent to the exam cell.', 'success');
      setForm(null);
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not send the request.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (id) => {
    if (!(await confirmText('Cancel this request?'))) return;
    try {
      await apiClient.patch(`/examinations/revaluations/${id}/cancel`);
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not cancel.', 'error');
    }
  };

  return (
    <div style={{ padding: '4px' }}>
      <h2 style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 4px' }}>Revaluation &amp; Recounting</h2>
      <p style={{ color: '#64748B', fontSize: '13px', margin: '0 0 16px' }}>
        Ask the exam cell to re-check a subject after results are published. Recounting re-adds the marks; revaluation
        re-checks the answer script. Your marks never go down unless your college's rule says so.
      </p>

      <div className="card" style={{ padding: 0, overflowX: 'auto', marginBottom: '18px' }}>
        <div style={{ padding: '12px 14px', fontWeight: 700 }}>My published results</div>
        <table className="table" style={{ width: '100%', fontSize: '13px', margin: 0 }}>
          <thead>
            <tr style={{ background: '#F8FAFC' }}>
              <th style={{ padding: '10px' }}>Exam</th>
              <th>Subject</th>
              <th>Marks</th>
              <th>Grade</th>
              <th>Fee</th>
              <th>Last date to apply</th>
              <th style={{ textAlign: 'right', paddingRight: '12px' }}>Apply</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>Loading…</td></tr>
            ) : options.length === 0 ? (
              <tr><td colSpan="7" style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>No published end-semester results yet.</td></tr>
            ) : (
              options.map((o) => (
                <tr key={o.examMarkId}>
                  <td style={{ padding: '10px' }}>{o.examTitle}</td>
                  <td>{o.subjectCode} — {o.subjectName}</td>
                  <td>{o.marksObtained} / {o.maxMarks}</td>
                  <td>{o.grade || '—'}</td>
                  <td>{o.revaluationFee ? `₹${Number(o.revaluationFee).toLocaleString('en-IN')}` : 'As per Exam Cell'}</td>
                  <td>{fmtDate(o.lastDate)}</td>
                  <td style={{ textAlign: 'right', paddingRight: '12px' }}>
                    {o.cancelledMalpractice ? (
                      <span style={{ fontSize: '12px', color: '#DC2626', fontWeight: 600 }}>Cancelled (Malpractice)</span>
                    ) : o.alreadyApplied?.length ? (
                      <span style={{ fontSize: '12px', color: '#64748B' }}>{o.alreadyApplied.join(', ')}</span>
                    ) : o.windowOpen ? (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => setForm({ option: o, type: 'REVALUATION', reason: '' })}>Apply</button>
                    ) : (
                      <span style={{ fontSize: '12px', color: '#94A3B8' }}>Closed</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <div style={{ padding: '12px 14px', fontWeight: 700 }}>My requests</div>
        <table className="table" style={{ width: '100%', fontSize: '13px', margin: 0 }}>
          <thead>
            <tr style={{ background: '#F8FAFC' }}>
              <th style={{ padding: '10px' }}>Applied on</th>
              <th>Subject</th>
              <th>Type</th>
              <th>Old marks</th>
              <th>Final marks</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 ? (
              <tr><td colSpan="7" style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>No requests yet.</td></tr>
            ) : (
              requests.map((r) => (
                <tr key={r.id}>
                  <td style={{ padding: '10px' }}>{fmtDate(r.createdAt)}</td>
                  <td>{r.subjectCode} — {r.subjectName}</td>
                  <td>{r.type === 'RECOUNTING' ? 'Recounting' : 'Revaluation'}</td>
                  <td>{r.oldMarks}</td>
                  <td style={{ fontWeight: 700 }}>{r.finalMarks ?? '—'}</td>
                  <td>
                    {r.status === 'Applied' ? 'Waiting' : r.status}
                    {r.remarks && <div style={{ fontSize: '11px', color: '#64748B' }}>{r.remarks}</div>}
                  </td>
                  <td style={{ textAlign: 'right', paddingRight: '12px' }}>
                    {r.status === 'Applied' && (
                      <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => cancel(r.id)}>Cancel</button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {form && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '16px' }}>
          <form onSubmit={apply} style={{ background: '#fff', borderRadius: '12px', padding: '20px', width: '100%', maxWidth: '420px' }}>
            <h4 style={{ margin: '0 0 6px' }}>Apply</h4>
            <div style={{ fontSize: '13px', color: '#475569', marginBottom: '12px' }}>
              {form.option.subjectCode} — {form.option.subjectName} · {form.option.marksObtained} / {form.option.maxMarks}
              <div style={{ marginTop: '4px', fontWeight: 600, color: '#0F172A' }}>
                Fee: {form.option.revaluationFee ? `₹${Number(form.option.revaluationFee).toLocaleString('en-IN')}` : 'As per Exam Cell schedule'}
              </div>
            </div>
            <label className="form-label">Type</label>
            <select className="form-control" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} style={{ marginBottom: '10px' }}>
              <option value="REVALUATION">Revaluation (re-check the answer script)</option>
              <option value="RECOUNTING">Recounting (re-add the marks)</option>
            </select>
            <label className="form-label">Reason (optional)</label>
            <textarea rows={3} className="form-control" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} style={{ marginBottom: '14px' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setForm(null)} disabled={saving}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Sending…' : 'Send request'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default LmsRevaluation;

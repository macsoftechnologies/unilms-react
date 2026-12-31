import React, { useEffect, useState } from 'react';
import apiClient from '../../services/api';
import { confirmDialog } from '../../utils/notify';
import { formatDateTime } from '../../utils/date';

// F01-13: platform scheduled jobs. Times are India time (IST).
const JOBS = [
  { name: 'LATE_FEES', label: 'Late fees on overdue invoices', schedule: 'Daily, 01:00', canRun: true },
  { name: 'VEHICLE_DOCUMENTS', label: 'Vehicle document expiry alerts', schedule: 'Daily, 08:00', canRun: true },
  { name: 'ATTENDANCE_SHORTAGE', label: 'Attendance shortage alerts', schedule: 'Daily, 09:00', canRun: true },
  { name: 'FEE_AND_LIBRARY_REMINDERS', label: 'Fee and library reminders', schedule: 'Mondays, 08:00', canRun: true },
  { name: 'SMS_ABSENT_ALERTS', label: 'Absent SMS to parents', schedule: 'Daily, 17:00', canRun: true },
  { name: 'internship_offer_expiry', label: 'Internship offer expiry', schedule: 'Daily, 02:00', canRun: false },
  { name: 'staff_attendance_daily_build', label: 'Staff attendance daily build', schedule: 'Daily, 01:00', canRun: false },
];

const statusStyle = (st) => {
  const s = String(st || '').toUpperCase();
  if (s === 'FAILED') return { background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)' };
  if (s === 'SUCCESS') return { background: 'var(--c-success-bg)', color: 'var(--c-success-fg)' };
  return { background: 'var(--c-surface-subtle)', color: 'var(--c-text)' };
};

const SuperAdminScheduledJobs = () => {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState('');
  const [message, setMessage] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/platform/jobs');
      setRuns(Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []));
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.message || 'Could not load job history.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const lastRun = (name) => runs.find((r) => String(r.jobName).toUpperCase() === name.toUpperCase());

  const runNow = async (job) => {
    const ok = await confirmDialog({
      title: 'Run job now',
      message: `Run "${job.label}" now for all colleges?`,
      confirmText: 'Run Now',
    });
    if (!ok) return;
    setRunning(job.name);
    setMessage(null);
    try {
      const res = await apiClient.post('/platform/jobs/run', { jobName: job.name });
      const r = res?.data || res || {};
      setMessage({ type: r.status === 'FAILED' ? 'error' : 'success', text: `${job.label}: ${r.summary || r.status || 'done'}` });
      await load();
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.message || 'The job could not be run.' });
    } finally {
      setRunning('');
    }
  };

  const cell = { padding: '10px 12px', fontSize: '13px', borderBottom: '1px solid var(--border-color, #f1f5f9)', textAlign: 'left' };
  const head = { ...cell, fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748b)' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {message && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', fontSize: '13px', fontWeight: '600', ...(message.type === 'error' ? { background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)' } : { background: '#F0FDF4', color: 'var(--c-success-fg)' }) }}>
          {message.text}
        </div>
      )}

      <div className="card" style={{ background: 'var(--bg-card, #fff)', borderRadius: '12px', border: '1px solid var(--border-color, var(--c-border))', padding: '16px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: '14px', fontWeight: '700' }}>Scheduled Jobs</h3>
        <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--text-muted, #64748b)' }}>These run automatically every day (India time). "Run Now" runs a job immediately for all colleges.</p>
        <div className="table-responsive" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '640px' }}>
            <thead>
              <tr><th style={head}>Job</th><th style={head}>Schedule</th><th style={head}>Last Run</th><th style={head}>Status</th><th style={{ ...head, textAlign: 'right' }}>Action</th></tr>
            </thead>
            <tbody>
              {JOBS.map((job) => {
                const r = lastRun(job.name);
                return (
                  <tr key={job.name}>
                    <td style={cell}><strong>{job.label}</strong><div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>{job.name}</div></td>
                    <td style={cell}>{job.schedule}</td>
                    <td style={cell}>{r ? formatDateTime(r.finishedAt || r.startedAt || r.createdAt) : 'Not run yet'}</td>
                    <td style={cell}>{r ? <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700', ...statusStyle(r.status) }}>{r.status || 'SUCCESS'}</span> : '—'}</td>
                    <td style={{ ...cell, textAlign: 'right' }}>
                      {job.canRun ? (
                        <button type="button" className="btn btn-outline" disabled={Boolean(running)} onClick={() => runNow(job)} style={{ fontSize: '12px', padding: '5px 12px' }}>
                          {running === job.name ? 'Running...' : 'Run Now'}
                        </button>
                      ) : <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>Automatic only</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ background: 'var(--bg-card, #fff)', borderRadius: '12px', border: '1px solid var(--border-color, var(--c-border))', padding: '16px' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: '700' }}>Run History (last 50)</h3>
        {loading ? (
          <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>Loading...</div>
        ) : runs.length === 0 ? (
          <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>No job has run yet.</div>
        ) : (
          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '640px' }}>
              <thead><tr><th style={head}>Job</th><th style={head}>Finished</th><th style={head}>Status</th><th style={head}>Summary</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td style={cell}>{r.jobName}</td>
                    <td style={cell}>{formatDateTime(r.finishedAt || r.startedAt || r.createdAt)}</td>
                    <td style={cell}><span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700', ...statusStyle(r.status) }}>{r.status || 'SUCCESS'}</span></td>
                    <td style={cell}>{r.summary || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default SuperAdminScheduledJobs;

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { smsService } from '../../../services/onlinePayments.service';
import { notify } from '../../../utils/notify';

// Version 1.1: every SMS the college sent, failed or skipped, with numbers partly hidden.
const STATUS = {
  SENT: { color: 'var(--c-success-fg)', bg: '#ECFDF5' },
  DELIVERED: { color: 'var(--c-success-fg)', bg: '#ECFDF5' },
  FAILED: { color: 'var(--c-danger-fg)', bg: '#FEF2F2' },
  SKIPPED: { color: 'var(--c-text-muted)', bg: '#F1F5F9' },
  QUEUED: { color: 'var(--c-warning-fg)', bg: '#FFFBEB' },
};

const SmsLog = () => {
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ status: '', from: '', to: '' });
  const load = (f = filters) => {
    const params = {};
    if (f.status) params.status = f.status;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(f.from)) params.from = f.from;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(f.to)) params.to = f.to;
    smsService.logs(params).then(setData).catch((err) => { notify(err?.response?.data?.message || 'Could not load the SMS log.'); setData({ rows: [], usedThisMonth: 0 }); });
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="page-container" style={{ padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}><i className="fa-solid fa-list-check me-2" style={{ color: 'var(--c-brand)' }}></i>SMS Log</h2>
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Sent this month: <strong>{data?.usedThisMonth ?? '…'}</strong>{data?.monthlyLimit ? ` of ${data.monthlyLimit}` : ''} · <Link to="/unilms/org/administration/sms">SMS settings</Link>
          </div>
        </div>
        <button type="button" className="btn btn-outline-secondary" onClick={() => smsService.exportExcel({ ...(filters.status ? { status: filters.status } : {}) }).catch(() => notify('Export failed.'))} data-testid="sms-log-export">
          <i className="fa-solid fa-file-excel me-1"></i> Excel
        </button>
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <select className="form-control" style={{ maxWidth: '180px' }} value={filters.status} onChange={(e) => { const f = { ...filters, status: e.target.value }; setFilters(f); load(f); }} data-testid="sms-log-status">
          <option value="">All statuses</option>
          <option value="SENT">Sent</option>
          <option value="FAILED">Failed</option>
          <option value="SKIPPED">Skipped</option>
        </select>
        <input className="form-control" style={{ maxWidth: '140px' }} placeholder="From DD/MM/YYYY" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
        <input className="form-control" style={{ maxWidth: '140px' }} placeholder="To DD/MM/YYYY" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
        <button type="button" className="btn btn-primary" onClick={() => load()}>Apply</button>
      </div>
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }} data-testid="sms-log-table">
          <thead><tr><th>Date</th><th>Time</th><th>Message</th><th>To</th><th>Mobile</th><th>Status</th><th>Reason</th></tr></thead>
          <tbody>
            {!data ? <tr><td colSpan={7} style={{ padding: '20px' }}>Loading…</td></tr> : data.rows.length === 0 ? (
              <tr><td colSpan={7} style={{ padding: '20px', color: 'var(--text-muted)' }}>No SMS yet.</td></tr>
            ) : data.rows.map((r) => {
              const st = STATUS[r.status] || STATUS.QUEUED;
              return (
                <tr key={r.id}>
                  <td>{r.date}</td><td>{r.time}</td>
                  <td>{r.eventLabel}{r.isTest ? <span style={{ color: 'var(--c-warning-fg)', fontSize: '12px' }}> (test)</span> : null}</td>
                  <td>{r.recipientName || '-'}</td><td>{r.phone}</td>
                  <td><span style={{ background: st.bg, color: st.color, fontWeight: 700, padding: '2px 8px', borderRadius: '999px', fontSize: '12px' }}>{r.status}</span></td>
                  <td style={{ color: 'var(--text-muted)' }}>{r.error || '-'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default SmsLog;

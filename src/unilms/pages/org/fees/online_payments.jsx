import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import onlinePaymentsService, { ONLINE_STATUS } from '../../../services/onlinePayments.service';
import { notify } from '../../../utils/notify';

// Version 1.1: accountant view of every online payment attempt (Razorpay), with status checks and refund records.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const card = { background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', padding: '14px 16px' };

/** Online vs counter collections; also used on the Fee Dashboard. */
export const OnlineVsCounterCard = ({ onlyWhenUsed = false }) => {
  const [s, setS] = useState(null);
  useEffect(() => { onlinePaymentsService.summary().then(setS).catch(() => setS(null)); }, []);
  if (!s) return null;
  if (onlyWhenUsed && !s.enabled && !s.month.onlineCount && !s.month.needsReview) return null;
  const box = (title, d) => (
    <div style={{ ...card, flex: '1 1 240px' }}>
      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>{title}</div>
      <div style={{ display: 'flex', gap: '18px', marginTop: '6px', flexWrap: 'wrap' }}>
        <div><div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: 700 }}>Online</div><div style={{ fontSize: '15px', fontWeight: 700 }}>{rupees(d.online)}</div><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{d.onlineCount} receipt(s)</div></div>
        <div><div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: 700 }}>Counter</div><div style={{ fontSize: '15px', fontWeight: 700 }}>{rupees(d.counter)}</div><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{d.counterCount} receipt(s)</div></div>
      </div>
    </div>
  );
  return (
    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }} data-testid="online-vs-counter">
      {box('Today', s.today)}
      {box('This month', s.month)}
      <div style={{ ...card, flex: '1 1 200px' }}>
        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Online payment</div>
        <div style={{ fontSize: '14px', fontWeight: 700, marginTop: '6px', color: s.enabled ? '#047857' : '#64748B' }}>{s.enabled ? `ON · ${s.mode === 'LIVE' ? 'Live' : 'Test mode'}` : 'OFF'}</div>
        {s.month.needsReview > 0 && <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', fontWeight: 700, marginTop: '4px' }}>{s.month.needsReview} payment(s) need review</div>}
        <Link to="/unilms/org/fees/online_payments" style={{ fontSize: '12px', fontWeight: 700 }}>Online payments →</Link>
      </div>
    </div>
  );
};

const OnlinePayments = () => {
  const [rows, setRows] = useState(null);
  const [f, setF] = useState({ status: '', search: '', from: '', to: '' });
  const [busy, setBusy] = useState(null);
  const [refund, setRefund] = useState(null); // { row, amount, reason, refundRef }

  const params = (x = f) => {
    const p = {};
    if (x.status) p.status = x.status;
    if (x.search) p.search = x.search;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(x.from)) p.from = x.from;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(x.to)) p.to = x.to;
    return p;
  };
  const load = (x = f) => onlinePaymentsService.list(params(x)).then((r) => setRows(Array.isArray(r) ? r : [])).catch((err) => { notify(errMsg(err, 'Could not load online payments.')); setRows([]); });
  useEffect(() => { load(); }, []);

  const check = async (r) => {
    setBusy(r.id);
    try {
      const u = await onlinePaymentsService.checkStatus(r.id);
      setRows((list) => list.map((x) => (x.id === r.id ? u : x)));
      notify(u.status === 'PAID' ? `Payment found and receipt ${u.receiptNumbers.join(', ')} created.` : `Status: ${(ONLINE_STATUS[u.status] || {}).label || u.status}.`);
    } catch (err) { notify(errMsg(err, 'Could not check the status.')); } finally { setBusy(null); }
  };

  const saveRefund = async () => {
    try {
      const u = await onlinePaymentsService.recordRefund(refund.row.id, { amount: Number(refund.amount), reason: refund.reason, refundRef: refund.refundRef });
      setRows((list) => list.map((x) => (x.id === u.id ? u : x)));
      setRefund(null);
      notify('Refund recorded. If the fee should be due again, cancel the receipt in Collections Counter.');
    } catch (err) { notify(errMsg(err, 'Could not record the refund.')); }
  };

  return (
    <div className="page-container" style={{ padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}><i className="fa-solid fa-globe me-2" style={{ color: 'var(--c-brand)' }}></i>Online Payments</h2>
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>Every payment students and parents started online. Paid ones already have receipts in Collections Counter.</div>
        </div>
        <button type="button" className="btn btn-outline-secondary" onClick={() => onlinePaymentsService.exportExcel(params()).catch(() => notify('Export failed.'))} data-testid="op-export"><i className="fa-solid fa-file-excel me-1"></i> Excel</button>
      </div>
      <OnlineVsCounterCard />
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <select className="form-control" style={{ maxWidth: '180px' }} value={f.status} onChange={(e) => { const x = { ...f, status: e.target.value }; setF(x); load(x); }} data-testid="op-filter-status">
          <option value="">All statuses</option>
          {Object.entries(ONLINE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <input className="form-control" style={{ maxWidth: '220px' }} placeholder="Roll no, name or Razorpay ID" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} data-testid="op-search" />
        <input className="form-control" style={{ maxWidth: '140px' }} placeholder="From DD/MM/YYYY" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        <input className="form-control" style={{ maxWidth: '140px' }} placeholder="To DD/MM/YYYY" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        <button type="button" className="btn btn-primary" onClick={() => load()} data-testid="op-apply">Apply</button>
      </div>
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }} data-testid="op-table">
          <thead><tr><th>Date</th><th>Student</th><th>Invoices</th><th>Amount</th><th>Status</th><th>Razorpay ID</th><th>Receipt / note</th><th /></tr></thead>
          <tbody>
            {!rows ? <tr><td colSpan={8} style={{ padding: '20px' }}>Loading…</td></tr> : rows.length === 0 ? (
              <tr><td colSpan={8} style={{ padding: '20px', color: 'var(--text-muted)' }}>No online payments yet.</td></tr>
            ) : rows.map((r) => {
              const st = ONLINE_STATUS[r.status] || { label: r.status, color: 'var(--c-text)', bg: '#F1F5F9' };
              return (
                <tr key={r.id} data-op={r.orderId}>
                  <td>{r.createdDate}</td>
                  <td><strong>{r.rollNumber}</strong> {r.studentName}<div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>paid by {r.payerRole === 'PARENT' ? 'parent' : 'student'}</div></td>
                  <td>{r.invoices.map((i) => i.invoiceNumber).join(', ')}</td>
                  <td>{rupees(r.amount)}{r.mode === 'TEST' && <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)' }}>test mode</div>}{r.refundedAmount > 0 && <div style={{ fontSize: '12px', color: '#1D4ED8' }}>refunded {rupees(r.refundedAmount)}</div>}</td>
                  <td><span style={{ background: st.bg, color: st.color, fontWeight: 700, padding: '2px 8px', borderRadius: '999px', fontSize: '12px' }}>{st.label}</span>{r.method && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{r.method}</div>}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{r.paymentId || r.orderId}</td>
                  <td>{r.receiptNumbers.length ? r.receiptNumbers.join(', ') : r.failureReason || r.refundNote || '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {['CREATED', 'PENDING', 'FAILED'].includes(r.status) && <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy === r.id} onClick={() => check(r)} data-testid="op-check">{busy === r.id ? 'Checking…' : 'Check status'}</button>}
                    {['PAID', 'PARTIALLY_REFUNDED', 'NEEDS_REVIEW'].includes(r.status) && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setRefund({ row: r, amount: '', reason: '', refundRef: '' })} data-testid="op-refund">Record refund</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {refund && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9998, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setRefund(null)}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '14px', padding: '20px', width: '100%', maxWidth: '420px' }} onClick={(e) => e.stopPropagation()} data-testid="refund-dialog">
            <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 6px' }}>Record a refund</h3>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '12px' }}>Make the refund in the Razorpay dashboard first, then record it here. Paid {rupees(refund.row.amount)}{refund.row.refundedAmount ? `, already refunded ${rupees(refund.row.refundedAmount)}` : ''}.</div>
            <input className="form-control mb-2" type="number" min="1" placeholder="Amount refunded (₹)" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} data-testid="refund-amount" />
            <input className="form-control mb-2" placeholder="Reason" value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} data-testid="refund-reason" />
            <input className="form-control mb-3" placeholder="Razorpay refund ID (optional)" value={refund.refundRef} onChange={(e) => setRefund({ ...refund, refundRef: e.target.value })} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setRefund(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={saveRefund} data-testid="refund-save">Save refund</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OnlinePayments;

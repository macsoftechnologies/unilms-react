import React, { useCallback, useEffect, useState } from 'react';
import onlinePaymentsService, { ONLINE_STATUS } from '../services/onlinePayments.service';

// Version 1.1: "Pay now" for students and parents, with each college's own Razorpay account.
// When the college has not switched online payment on, nothing here is shown and fees work as before.

const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

let checkoutPromise = null;
/** Loads Razorpay's checkout script once. */
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve(true);
  if (!checkoutPromise) {
    checkoutPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.async = true;
      s.onload = () => resolve(Boolean(window.Razorpay));
      s.onerror = () => { checkoutPromise = null; resolve(false); };
      document.body.appendChild(s);
    });
  }
  return checkoutPromise;
}

/** Whether online payment is available for this college (cached per page). */
export const useOnlinePayConfig = () => {
  const [config, setConfig] = useState(null);
  useEffect(() => {
    let live = true;
    onlinePaymentsService.config().then((c) => live && setConfig(c)).catch(() => live && setConfig({ enabled: false }));
    return () => { live = false; };
  }, []);
  return config;
};

export const TestModeBanner = ({ config }) => (config?.enabled && config.mode === 'TEST' ? (
  <div style={{ background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', border: '1px solid #FCD34D', borderRadius: '10px', padding: '8px 12px', fontSize: '12.5px', fontWeight: 700, margin: '0 0 12px' }} data-testid="test-mode-banner">
    <i className="fa-solid fa-flask me-2"></i>TEST MODE: no real money is taken. Use Razorpay&apos;s test card or UPI ID.
  </div>
) : null);

/**
 * The payment pop-up. invoices: [{ id, invoiceNumber, balance }]. studentId is needed for parents.
 */
const PayDialog = ({ config, invoices, studentId, onClose, onDone }) => {
  const total = invoices.reduce((t, i) => t + Number(i.balance || 0), 0);
  const single = invoices.length === 1;
  const allowPart = Boolean(config?.allowPartPayment && single);
  const minPart = Math.min(Number(config?.minPartAmount || 0), total);
  const [amount, setAmount] = useState(String(total));
  const [stage, setStage] = useState('form'); // form | paying | verifying | done | failed | pending | closed
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);

  const pay = async () => {
    const amt = Number(amount);
    if (allowPart && (!Number.isFinite(amt) || amt < minPart || amt > total)) {
      setMessage(`Enter an amount between ${rupees(minPart)} and ${rupees(total)}.`);
      return;
    }
    setMessage('');
    setStage('paying');
    try {
      const ok = await loadCheckout();
      if (!ok) throw new Error('Could not open the payment window. Check your internet connection and try again.');
      const order = await onlinePaymentsService.createOrder({
        invoiceIds: invoices.map((i) => i.id),
        ...(allowPart && amt !== total ? { amount: amt } : {}),
        ...(studentId ? { studentId } : {}),
      });
      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: order.name,
        description: `Fees: ${order.description}`,
        prefill: order.prefill,
        notes: { invoices: order.description },
        theme: { color: 'var(--c-brand)' },
        handler: async (resp) => {
          setStage('verifying');
          try {
            const r = await onlinePaymentsService.verify(resp);
            setResult(r);
            if (r.status === 'PAID') setStage('done');
            else if (r.status === 'FAILED') { setStage('failed'); setMessage(r.failureReason || 'The payment failed.'); }
            else setStage('pending');
          } catch (err) {
            setStage('pending');
            setMessage(errMsg(err, 'We could not confirm the payment yet.'));
          }
        },
        modal: { ondismiss: () => setStage((s) => (s === 'paying' ? 'closed' : s)) },
      });
      rzp.on('payment.failed', (resp) => {
        setStage('failed');
        setMessage(resp?.error?.description || 'The payment failed. No money was taken, or it will be returned by your bank.');
      });
      rzp.open();
    } catch (err) {
      setStage('form');
      setMessage(errMsg(err, 'Could not start the payment.'));
    }
  };

  const finish = () => { onDone?.(); onClose(); };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9998, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => (stage === 'form' || stage === 'closed' || stage === 'failed') && onClose()}>
      <div style={{ background: 'var(--surface, #fff)', borderRadius: '16px', width: '100%', maxWidth: '440px', padding: '22px' }} onClick={(e) => e.stopPropagation()} data-testid="pay-dialog">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}><i className="fa-solid fa-credit-card me-2" style={{ color: 'var(--c-brand)' }}></i>Pay fees online</h3>
          {(stage === 'form' || stage === 'closed' || stage === 'failed' || stage === 'done' || stage === 'pending') && (
            <button type="button" onClick={stage === 'done' || stage === 'pending' ? finish : onClose} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer' }} aria-label="Close">&times;</button>
          )}
        </div>
        <TestModeBanner config={config} />

        {(stage === 'form' || stage === 'closed') && (
          <>
            <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748B)', marginBottom: '8px' }}>
              {invoices.map((i) => `${i.invoiceNumber} (${rupees(i.balance)})`).join(', ')}
            </div>
            {allowPart ? (
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, marginBottom: '12px' }}>
                Amount to pay (minimum {rupees(minPart)})
                <input type="number" className="form-control" style={{ marginTop: '6px' }} min={minPart} max={total} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="pay-amount" />
              </label>
            ) : (
              <div style={{ fontSize: '20px', fontWeight: 700, margin: '6px 0 14px' }} data-testid="pay-total">{rupees(total)}</div>
            )}
            {stage === 'closed' && <div style={{ fontSize: '12.5px', color: 'var(--c-warning-fg)', marginBottom: '10px' }}>The payment window was closed before paying. You can try again.</div>}
            {message && <div style={{ fontSize: '12.5px', color: 'var(--c-danger-fg)', marginBottom: '10px' }} data-testid="pay-message">{message}</div>}
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', marginBottom: '14px' }}>UPI, debit / credit card, net banking or wallet. Your receipt appears straight after payment.</div>
            <button type="button" className="btn btn-primary w-100" onClick={pay} data-testid="pay-start">
              Pay {rupees(allowPart ? Number(amount || 0) : total)}
            </button>
          </>
        )}
        {(stage === 'paying' || stage === 'verifying') && (
          <div style={{ textAlign: 'center', padding: '20px 0', fontSize: '13.5px' }} data-testid="pay-working">
            <i className="fa-solid fa-circle-notch fa-spin me-2"></i>{stage === 'paying' ? 'Opening the payment window…' : 'Confirming your payment…'}
          </div>
        )}
        {stage === 'done' && (
          <div style={{ textAlign: 'center', padding: '10px 0' }} data-testid="pay-success">
            <i className="fa-solid fa-circle-check" style={{ fontSize: '44px', color: 'var(--c-success-fg)' }}></i>
            <div style={{ fontSize: '14px', fontWeight: 700, marginTop: '8px' }}>Payment received</div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748B)', margin: '6px 0 14px' }}>
              {rupees(result?.amount)} · Receipt {result?.receiptNumbers?.join(', ')} · Razorpay ID {result?.paymentId}
            </div>
            <button type="button" className="btn btn-success" onClick={finish} data-testid="pay-finish">Done</button>
          </div>
        )}
        {stage === 'failed' && (
          <div style={{ textAlign: 'center', padding: '10px 0' }} data-testid="pay-failed">
            <i className="fa-solid fa-circle-xmark" style={{ fontSize: '44px', color: 'var(--c-danger-fg)' }}></i>
            <div style={{ fontSize: '14px', fontWeight: 700, marginTop: '8px' }}>Payment failed</div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748B)', margin: '6px 0 14px' }}>{message}</div>
            <button type="button" className="btn btn-primary" onClick={() => { setMessage(''); setStage('form'); }}>Try again</button>
          </div>
        )}
        {stage === 'pending' && (
          <div style={{ textAlign: 'center', padding: '10px 0' }} data-testid="pay-pending">
            <i className="fa-solid fa-hourglass-half" style={{ fontSize: '40px', color: 'var(--c-warning-fg)' }}></i>
            <div style={{ fontSize: '14px', fontWeight: 700, marginTop: '8px' }}>Waiting for the bank</div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748B)', margin: '6px 0 14px' }}>{message || 'Your bank has not confirmed this payment yet. It will update automatically; do not pay again.'}</div>
            <button type="button" className="btn btn-outline-primary" onClick={finish}>OK</button>
          </div>
        )}
      </div>
    </div>
  );
};

/** "Pay now" button that opens the pop-up. */
export const PayNowButton = ({ config, invoices, studentId, onDone, label, small = true, testId }) => {
  const [open, setOpen] = useState(false);
  if (!config?.enabled || !invoices?.length) return null;
  return (
    <>
      <button type="button" className={`btn ${small ? 'btn-sm' : ''} btn-primary`} onClick={() => setOpen(true)} data-testid={testId || 'pay-now'} style={{ whiteSpace: 'nowrap' }}>
        <i className="fa-solid fa-credit-card me-1"></i>{label || 'Pay now'}
      </button>
      {open && <PayDialog config={config} invoices={invoices} studentId={studentId} onClose={() => setOpen(false)} onDone={onDone} />}
    </>
  );
};

/** Recent online payment attempts, with Refresh for ones still waiting. */
export const OnlinePaymentsHistory = ({ studentId, refreshKey, onChanged }) => {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(null);
  const load = useCallback(() => {
    onlinePaymentsService.mine(studentId).then((r) => setRows(Array.isArray(r) ? r : [])).catch(() => setRows([]));
  }, [studentId]);
  useEffect(() => { load(); }, [load, refreshKey]);
  if (!rows || rows.length === 0) return null;
  const refresh = async (r) => {
    setBusy(r.id);
    try {
      const u = await onlinePaymentsService.myCheckStatus(r.id);
      setRows((list) => list.map((x) => (x.id === r.id ? u : x)));
      if (u.status === 'PAID') onChanged?.();
    } catch { /* keep current */ } finally { setBusy(null); }
  };
  return (
    <div className="card" style={{ marginBottom: '16px' }} data-testid="online-history">
      <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 10px' }}><i className="fa-solid fa-globe me-2" style={{ color: 'var(--c-brand)' }}></i>Online payments</h2>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
          <thead><tr><th>Date</th><th>Invoices</th><th>Amount</th><th>Status</th><th>Receipt / reason</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => {
              const st = ONLINE_STATUS[r.status] || { label: r.status, color: 'var(--c-text)', bg: '#F1F5F9' };
              return (
                <tr key={r.id}>
                  <td>{r.createdDate}</td>
                  <td>{r.invoices.map((i) => i.invoiceNumber).join(', ')}</td>
                  <td>{rupees(r.amount)}{r.mode === 'TEST' ? <span style={{ fontSize: '12px', color: 'var(--c-warning-fg)', marginLeft: '4px' }}>(test)</span> : null}</td>
                  <td><span style={{ background: st.bg, color: st.color, fontWeight: 700, padding: '2px 8px', borderRadius: '999px', fontSize: '12px' }}>{st.label}</span></td>
                  <td>{r.receiptNumbers?.length ? r.receiptNumbers.join(', ') : r.failureReason || '-'}</td>
                  <td>{['CREATED', 'PENDING'].includes(r.status) && (
                    <button type="button" className="btn btn-sm btn-link p-0" disabled={busy === r.id} onClick={() => refresh(r)} data-testid="online-refresh">{busy === r.id ? 'Checking…' : 'Refresh'}</button>
                  )}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import onlinePaymentsService from '../../../services/onlinePayments.service';
import { useConfirmDialog } from '../../../components';
import { notify } from '../../../utils/notify';

// Version 1.1: College Admin sets up online fee payment with the college's own Razorpay account.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const card = { background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', padding: '18px 20px', marginBottom: '16px' };
const label = { display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--c-text)', marginBottom: '6px' };

const KeyBlock = ({ title, mode, view, draft, setDraft, onTest, testing }) => (
  <div style={{ ...card, borderLeft: `4px solid ${mode === 'LIVE' ? '#059669' : '#F59E0B'}` }} data-testid={`keys-${mode.toLowerCase()}`}>
    <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '4px' }}>{title}</div>
    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
      {mode === 'LIVE' ? 'Real money goes into the college bank account linked to Razorpay.' : 'No real money moves. Use these to check everything works before going live.'}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
      <div>
        <label style={label}>Key ID</label>
        <input className="form-control" placeholder={mode === 'LIVE' ? 'rzp_live_…' : 'rzp_test_…'} value={draft.keyId} onChange={(e) => setDraft({ ...draft, keyId: e.target.value.trim() })} data-testid={`${mode.toLowerCase()}-key-id`} />
      </div>
      <div>
        <label style={label}>Key Secret {view?.keySecretSet && <span style={{ color: 'var(--c-success-fg)', fontWeight: 600 }}>(saved: {view.keySecretMasked})</span>}</label>
        <input className="form-control" type="password" autoComplete="new-password" placeholder={view?.keySecretSet ? 'Leave empty to keep the saved secret' : 'Key Secret'} value={draft.keySecret} onChange={(e) => setDraft({ ...draft, keySecret: e.target.value })} data-testid={`${mode.toLowerCase()}-key-secret`} />
      </div>
      <div>
        <label style={label}>Webhook Secret {view?.webhookSecretSet && <span style={{ color: 'var(--c-success-fg)', fontWeight: 600 }}>(saved)</span>}</label>
        <input className="form-control" type="password" autoComplete="new-password" placeholder={view?.webhookSecretSet ? 'Leave empty to keep the saved secret' : 'Secret you set on the Razorpay webhook'} value={draft.webhookSecret} onChange={(e) => setDraft({ ...draft, webhookSecret: e.target.value })} data-testid={`${mode.toLowerCase()}-webhook-secret`} />
      </div>
    </div>
    <button type="button" className="btn btn-sm btn-outline-primary mt-3" disabled={testing} onClick={onTest} data-testid={`${mode.toLowerCase()}-test`}>
      <i className="fa-solid fa-plug me-1"></i>{testing ? 'Checking…' : 'Test connection'}
    </button>
  </div>
);

const OnlinePaymentsSetup = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [view, setView] = useState(null);
  const [test, setTest] = useState({ keyId: '', keySecret: '', webhookSecret: '' });
  const [live, setLive] = useState({ keyId: '', keySecret: '', webhookSecret: '' });
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState('TEST');
  const [allowPart, setAllowPart] = useState(false);
  const [minPart, setMinPart] = useState(1000);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(null);
  const [denied, setDenied] = useState(null);

  const apply = (v) => {
    setView(v);
    setEnabled(v.enabled); setMode(v.mode); setAllowPart(v.allowPartPayment); setMinPart(v.minPartAmount);
    setTest({ keyId: v.test.keyId || '', keySecret: '', webhookSecret: '' });
    setLive({ keyId: v.live.keyId || '', keySecret: '', webhookSecret: '' });
  };

  useEffect(() => {
    onlinePaymentsService.getSettings().then(apply).catch((err) => setDenied(err?.response?.status === 403 ? 'Only the College Admin can set up online payments.' : errMsg(err, 'Could not load settings.')));
  }, []);

  const save = async () => {
    let confirmLive = false;
    if (mode === 'LIVE' && view.mode !== 'LIVE') {
      confirmLive = await confirm({ title: 'Switch to Live mode?', message: 'Students and parents will pay real money into the college account. Make sure a test payment worked first.', confirmText: 'Yes, go live', variant: 'primary' });
      if (!confirmLive) return;
    }
    setSaving(true);
    try {
      const v = await onlinePaymentsService.saveSettings({
        enabled, mode, confirmLive, allowPartPayment: allowPart, minPartAmount: Number(minPart),
        test: { keyId: test.keyId, ...(test.keySecret ? { keySecret: test.keySecret } : {}), ...(test.webhookSecret ? { webhookSecret: test.webhookSecret } : {}) },
        live: { keyId: live.keyId, ...(live.keySecret ? { keySecret: live.keySecret } : {}), ...(live.webhookSecret ? { webhookSecret: live.webhookSecret } : {}) },
      });
      apply(v);
      notify(v.enabled ? `Online payment is ON (${v.mode === 'LIVE' ? 'Live' : 'Test'} mode).` : 'Settings saved. Online payment is OFF.');
    } catch (err) {
      notify(errMsg(err, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };

  const runTest = async (m) => {
    setTesting(m);
    const d = m === 'LIVE' ? live : test;
    try {
      const r = await onlinePaymentsService.testConnection({ mode: m, keyId: d.keyId, keySecret: d.keySecret || undefined });
      notify(r.message);
    } catch (err) {
      notify(errMsg(err, 'Connection failed.'));
    } finally {
      setTesting(null);
    }
  };

  if (denied) return <div className="page-container" style={{ padding: '18px' }}><div style={card}>{denied}</div></div>;
  if (!view) return <div className="page-container" style={{ padding: '18px' }}>Loading…</div>;

  return (
    <div className="page-container" style={{ padding: '18px', maxWidth: '1000px' }}>
      <ConfirmDialog />
      <h2 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 4px' }}><i className="fa-solid fa-credit-card me-2" style={{ color: 'var(--c-brand)' }}></i>Online Payments</h2>
      <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '0 0 16px' }}>
        Let students and parents pay fees online via your Razorpay account.
      </p>

      <div style={{ ...card, display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ display: 'flex', gap: '10px', alignItems: 'center', fontWeight: 700, fontSize: '13.5px', cursor: 'pointer' }}>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} style={{ width: '18px', height: '18px' }} data-testid="op-enabled" />
          Online payment {enabled ? 'ON' : 'OFF'}
        </label>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '13px', fontWeight: 700 }}>Mode:</span>
          {['TEST', 'LIVE'].map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} data-testid={`op-mode-${m.toLowerCase()}`}
              style={{ padding: '6px 14px', borderRadius: '999px', fontWeight: 700, fontSize: '12.5px', cursor: 'pointer', border: mode === m ? `2px solid ${m === 'LIVE' ? '#059669' : '#D97706'}` : '1px solid var(--border-color)', background: mode === m ? (m === 'LIVE' ? '#ECFDF5' : '#FFFBEB') : '#fff', color: m === 'LIVE' ? '#047857' : '#92400E' }}>
              {m === 'LIVE' ? 'Live (real money)' : 'Test (no real money)'}
            </button>
          ))}
        </div>
        {view.updatedAt && <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Last saved {new Date(view.updatedAt).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata' })} by {view.updatedBy}</span>}
      </div>

      <KeyBlock title="Test keys" mode="TEST" view={view.test} draft={test} setDraft={setTest} onTest={() => runTest('TEST')} testing={testing === 'TEST'} />
      <KeyBlock title="Live keys" mode="LIVE" view={view.live} draft={live} setDraft={setLive} onTest={() => runTest('LIVE')} testing={testing === 'LIVE'} />

      <div style={card}>
        <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '8px' }}>Part payment</div>
        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', cursor: 'pointer', marginBottom: '8px' }}>
          <input type="checkbox" checked={allowPart} onChange={(e) => setAllowPart(e.target.checked)} data-testid="op-part" /> Allow paying part of an invoice
        </label>
        {allowPart && (
          <label style={{ fontSize: '13px', display: 'flex', gap: '8px', alignItems: 'center' }}>
            Minimum amount ₹ <input type="number" min="1" className="form-control" style={{ width: '130px' }} value={minPart} onChange={(e) => setMinPart(e.target.value)} data-testid="op-min-part" />
          </label>
        )}
      </div>

      <div style={card}>
        <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '6px' }}>Razorpay webhook (needed)</div>
        <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '8px' }}>
          In your Razorpay dashboard → Settings → Webhooks, add this address for both Test and Live mode, tick the events below, and copy the secret you set there into &quot;Webhook Secret&quot; above. It completes payments even if a student closes the app midway.
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <code style={{ background: 'var(--c-surface-subtle)', padding: '6px 10px', borderRadius: '8px', fontSize: '12.5px', wordBreak: 'break-all' }} data-testid="op-webhook-url">{view.webhookUrl}</code>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { navigator.clipboard?.writeText(view.webhookUrl); notify('Webhook address copied.'); }}>Copy</button>
        </div>
        <div style={{ fontSize: '12px', marginTop: '6px' }}>Events: <strong>{view.webhookEvents.join(', ')}</strong></div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <Link to="/unilms/org/fees/online_payments" style={{ fontSize: '13px', fontWeight: 700 }}>See online payments →</Link>
        <button type="button" className="btn btn-success" disabled={saving} onClick={save} data-testid="op-save">
          <i className="fa-solid fa-floppy-disk me-1"></i>{saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </div>
  );
};

export default OnlinePaymentsSetup;

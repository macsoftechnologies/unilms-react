import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { smsService } from '../../../services/onlinePayments.service';
import { notify } from '../../../utils/notify';

// Version 1.1: College Admin sets up SMS with the college's own provider account and DLT templates.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const card = { background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', padding: '18px 20px', marginBottom: '16px' };
const label = { display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--c-text)', marginBottom: '6px' };

const SmsSetup = () => {
  const [view, setView] = useState(null);
  const [form, setForm] = useState(null);
  const [testPhone, setTestPhone] = useState('');
  const [testEvent, setTestEvent] = useState('ABSENT');
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [denied, setDenied] = useState(null);

  const apply = (v) => {
    setView(v);
    setForm({ enabled: v.enabled, provider: v.provider, apiKey: '', senderId: v.senderId, dltEntityId: v.dltEntityId, monthlyLimit: v.monthlyLimit, events: v.events.map((e) => ({ code: e.code, enabled: e.enabled, templateId: e.templateId })) });
  };
  useEffect(() => {
    smsService.getSettings().then(apply).catch((err) => setDenied(err?.response?.status === 403 ? 'Only the College Admin can set up SMS.' : errMsg(err, 'Could not load settings.')));
  }, []);

  const setEvent = (code, patch) => setForm((f) => ({ ...f, events: f.events.map((e) => (e.code === code ? { ...e, ...patch } : e)) }));

  const save = async () => {
    setSaving(true);
    try {
      const v = await smsService.saveSettings({ ...form, apiKey: form.apiKey || undefined, monthlyLimit: Number(form.monthlyLimit) || 0 });
      apply(v);
      notify(v.enabled ? 'SMS is ON for the messages you switched on.' : 'Settings saved. SMS is OFF; in-app and email continue as before.');
    } catch (err) {
      notify(errMsg(err, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    setSending(true);
    try {
      const ev = form.events.find((e) => e.code === testEvent);
      const r = await smsService.sendTest({ event: testEvent, phone: testPhone, templateId: ev?.templateId || undefined });
      notify(r.message);
    } catch (err) {
      notify(errMsg(err, 'Test SMS failed.'));
    } finally {
      setSending(false);
    }
  };

  if (denied) return <div className="page-container" style={{ padding: '18px' }}><div style={card}>{denied}</div></div>;
  if (!view || !form) return <div className="page-container" style={{ padding: '18px' }}>Loading…</div>;

  return (
    <div className="page-container" style={{ padding: '18px', maxWidth: '1100px' }}>
      <h2 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 4px' }}><i className="fa-solid fa-comment-sms me-2" style={{ color: 'var(--c-brand)' }}></i>SMS</h2>
      <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '0 0 16px' }}>
        Send important messages by SMS from your own account.
      </p>

      <div style={card}>
        <label style={{ display: 'flex', gap: '10px', alignItems: 'center', fontWeight: 700, fontSize: '13.5px', cursor: 'pointer', marginBottom: '14px' }}>
          <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} style={{ width: '18px', height: '18px' }} data-testid="sms-enabled" />
          SMS {form.enabled ? 'ON' : 'OFF'}
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <div>
            <label style={label}>Provider</label>
            <select className="form-control" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} data-testid="sms-provider">
              <option value="MSG91">MSG91</option>
              <option value="FAST2SMS">Fast2SMS</option>
            </select>
          </div>
          <div>
            <label style={label}>API key {view.apiKeySet && <span style={{ color: 'var(--c-success-fg)', fontWeight: 600 }}>(saved: {view.apiKeyMasked})</span>}</label>
            <input className="form-control" type="password" autoComplete="new-password" placeholder={view.apiKeySet ? 'Leave empty to keep the saved key' : 'API key from your SMS provider'} value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} data-testid="sms-api-key" />
          </div>
          <div>
            <label style={label}>Sender ID (6 letters, DLT approved)</label>
            <input className="form-control" maxLength={6} placeholder="e.g. UNILMS" value={form.senderId} onChange={(e) => setForm({ ...form, senderId: e.target.value.toUpperCase() })} data-testid="sms-sender" />
          </div>
          <div>
            <label style={label}>DLT Entity ID</label>
            <input className="form-control" placeholder="From your DLT registration" value={form.dltEntityId} onChange={(e) => setForm({ ...form, dltEntityId: e.target.value.trim() })} data-testid="sms-entity" />
          </div>
          <div>
            <label style={label}>Monthly limit (0 = no limit)</label>
            <input className="form-control" type="number" min="0" value={form.monthlyLimit} onChange={(e) => setForm({ ...form, monthlyLimit: e.target.value })} data-testid="sms-limit" />
          </div>
        </div>
        <div style={{ fontSize: '12.5px', marginTop: '10px', color: 'var(--text-muted)' }}>
          Sent this month: <strong data-testid="sms-used">{view.usedThisMonth}</strong>{view.monthlyLimit ? ` of ${view.monthlyLimit}` : ''}. <Link to="/unilms/org/administration/sms_log">Open the SMS log →</Link>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '4px' }}>Messages</div>
        <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '10px' }}>
          Register each message on DLT with the same number of variables ({'{#var#}'}) in the same order, then paste its template ID here. The suggested wording is only an example.
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
            <thead><tr><th>On</th><th>Message</th><th>Sent to</th><th>Variables (in order)</th><th style={{ minWidth: '190px' }}>DLT template ID</th></tr></thead>
            <tbody>
              {view.events.map((e) => {
                const f = form.events.find((x) => x.code === e.code) || {};
                return (
                  <tr key={e.code} data-event={e.code}>
                    <td><input type="checkbox" checked={Boolean(f.enabled)} onChange={(ev) => setEvent(e.code, { enabled: ev.target.checked })} data-testid={`ev-on-${e.code}`} /></td>
                    <td><strong>{e.label}</strong><div style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '2px' }}>e.g. {e.sample}</div></td>
                    <td>{e.to}</td>
                    <td>{e.variables.map((v, i) => `${i + 1}. ${v}`).join(', ')}</td>
                    <td><input className="form-control form-control-sm" value={f.templateId || ''} placeholder="Template ID" onChange={(ev) => setEvent(e.code, { templateId: ev.target.value.trim() })} data-testid={`ev-tpl-${e.code}`} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '8px' }}>Send a test SMS</div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="form-control" style={{ maxWidth: '300px' }} value={testEvent} onChange={(e) => setTestEvent(e.target.value)} data-testid="sms-test-event">
            {view.events.map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
          </select>
          <input className="form-control" style={{ maxWidth: '180px' }} placeholder="10-digit mobile" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} data-testid="sms-test-phone" />
          <button type="button" className="btn btn-outline-primary" disabled={sending} onClick={sendTest} data-testid="sms-test-send">{sending ? 'Sending…' : 'Send test SMS'}</button>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>Save the API key and Sender ID first. The test uses sample values and is marked as a test in the log.</div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-success" disabled={saving} onClick={save} data-testid="sms-save"><i className="fa-solid fa-floppy-disk me-1"></i>{saving ? 'Saving…' : 'Save settings'}</button>
      </div>
    </div>
  );
};

export default SmsSetup;

import { useEffect, useState } from 'react';
import api from '../../../services/api';
import { IndianDateInput } from '../../../components';
import { formatDate } from '../../../utils/date';

export default function OrgAccountsTally() {
  const now = new Date();
  const [mappings, setMappings] = useState({ feeHeads: [], accountHeads: [], bankAccounts: [], systemLedgers: [] });
  const [batches, setBatches] = useState([]);
  const [from, setFrom] = useState(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10));
  const [to, setTo] = useState(now.toISOString().slice(0, 10));
  const [includeAlreadyExported, setIncludeAlreadyExported] = useState(false);
  const [missing, setMissing] = useState([]);
  const [banner, setBanner] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    try {
      const [mRes, bRes] = await Promise.all([
        api.get('/accounts/tally/mappings'),
        api.get('/accounts/tally/batches'),
      ]);
      const mData = mRes?.feeHeads ? mRes : mRes?.data;
      setMappings(mData || { feeHeads: [], accountHeads: [], bankAccounts: [], systemLedgers: [] });
      setBatches(Array.isArray(bRes) ? bRes : Array.isArray(bRes?.data) ? bRes.data : []);
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || err.message || 'Failed to load Tally settings.' });
    }
  };

  useEffect(() => { loadAll(); }, []);

  const updateLedgerValue = (group, idx, value) => {
    setMappings((prev) => ({
      ...prev,
      [group]: prev[group].map((item, i) => (i === idx ? { ...item, tallyLedgerName: value } : item)),
    }));
  };

  const handleSaveMappings = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const flat = [
        ...mappings.feeHeads,
        ...mappings.accountHeads,
        ...mappings.bankAccounts,
        ...mappings.systemLedgers,
      ];
      const res = await api.put('/accounts/tally/mappings', { mappings: flat });
      setMappings(res?.feeHeads ? res : res?.data || mappings);
      setMissing([]);
      setBanner({ type: 'success', text: 'Tally ledger mappings saved.' });
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || err.message || 'Failed to save mappings.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (e) => {
    e.preventDefault();
    setBusy(true);
    setBanner(null);
    setMissing([]);
    try {
      const res = await api.post('/accounts/tally/export', { from, to, includeAlreadyExported });
      // apiClient already unwraps the response body; keep res.data as a fallback for raw responses.
      const payload = res && res.xml !== undefined ? res : (res?.data || {});
      const { xml, filename, voucherCount } = payload;
      if (!xml) throw new Error('The server returned no XML. Please try again.');
      const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'tally-vouchers.xml';
      a.click();
      URL.revokeObjectURL(url);
      setBanner({ type: 'success', text: `Exported ${voucherCount} voucher(s) to ${filename}.` });
      loadAll();
    } catch (err) {
      const data = err.response?.data;
      if (Array.isArray(data?.missing)) setMissing(data.missing);
      setBanner({ type: 'error', text: data?.message || err.message || 'Export failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadBatch = async (batchId) => {
    const token = localStorage.getItem('unilms_token');
    const tenantCode = localStorage.getItem('unilms_tenant_code');
    const base = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';
    const resp = await fetch(`${base}/accounts/tally/batches/${batchId}/download`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(tenantCode ? { 'X-Tenant-Code': tenantCode } : {}),
      },
    });
    if (!resp.ok) return setBanner({ type: 'error', text: 'Could not download batch XML.' });
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tally-batch-${batchId.slice(0, 8)}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderGroup = (title, groupKey, items) => (
    <div style={{ marginBottom: '16px' }}>
      <h5 style={{ margin: '0 0 8px', fontSize: '13.5px', fontWeight: 700, color: 'var(--c-text)' }}>{title}</h5>
      {items.length === 0 ? (
        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>None configured yet.</div>
      ) : (
        <div style={{ display: 'grid', gap: '8px' }}>
          {items.map((item, idx) => (
            <div key={`${item.sourceType}-${item.sourceId || idx}`} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', alignItems: 'center' }}>
              <div style={{ fontSize: '13px', color: 'var(--c-text-strong)' }}>{item.label}</div>
              <input
                className="form-control"
                placeholder="Exact Tally Ledger Name"
                value={item.tallyLedgerName || ''}
                onChange={(e) => updateLedgerValue(groupKey, idx, e.target.value)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ marginBottom: '16px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Tally Prime XML Export</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>Map ledgers and export vouchers to Tally.</p>
      </div>

      {banner && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', background: banner.type === 'error' ? '#FEE2E2' : '#ECFDF5', color: banner.type === 'error' ? '#991B1B' : '#065F46' }}>
          <div>{banner.text}</div>
          {missing.length > 0 && (
            <ul style={{ margin: '6px 0 0 18px', fontSize: '12px' }}>
              {missing.map((m, i) => <li key={i}>{m.sourceType}: {m.label}</li>)}
            </ul>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '18px', alignItems: 'start' }}>
        <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ margin: 0 }}>Ledger Mappings</h4>
            <button type="button" disabled={busy} onClick={handleSaveMappings} className="btn btn-primary">Save Mappings</button>
          </div>
          <p style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '-6px', marginBottom: '12px' }}>
            Note: Fee heads are matched from the invoice title (since student invoices have no line items); unrecognised titles fall back to Student Debtors.
          </p>
          {renderGroup('System Ledgers', 'systemLedgers', mappings.systemLedgers || [])}
          {renderGroup('Bank & Cash Accounts', 'bankAccounts', mappings.bankAccounts || [])}
          {renderGroup('Fee Heads', 'feeHeads', mappings.feeHeads || [])}
          {renderGroup('Account Heads', 'accountHeads', mappings.accountHeads || [])}
        </div>

        <div style={{ display: 'grid', gap: '16px' }}>
          <form onSubmit={handleExport} style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '10px' }}>
            <h4 style={{ margin: 0 }}>Export Vouchers</h4>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>From Date</label>
              <IndianDateInput value={from} onChange={setFrom} className="form-control" required />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>To Date</label>
              <IndianDateInput value={to} onChange={setTo} className="form-control" required />
            </div>
            <label style={{ fontSize: '12.5px', display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input type="checkbox" checked={includeAlreadyExported} onChange={(e) => setIncludeAlreadyExported(e.target.checked)} />
              Include already-exported vouchers
            </label>
            <button type="submit" disabled={busy} className="btn btn-primary">Generate &amp; Download Tally XML</button>
          </form>

          <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h4 style={{ margin: '0 0 10px' }}>Export History</h4>
            {batches.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--c-text-muted)' }}>No exports yet.</div>
            ) : (
              <table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
                <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '6px', textAlign: 'left' }}>Range</th><th style={{ padding: '6px', textAlign: 'right' }}>Vouchers</th><th style={{ padding: '6px', textAlign: 'left' }}>Exported</th><th style={{ padding: '6px' }}></th></tr></thead>
                <tbody>
                  {batches.map((b) => (
                    <tr key={b.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                      <td style={{ padding: '6px' }}>{b.fromDate} – {b.toDate}</td>
                      <td style={{ padding: '6px', textAlign: 'right', fontWeight: 700 }}>{b.voucherCount}</td>
                      <td style={{ padding: '6px' }}>{formatDate(b.createdAt)}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>
                        <button type="button" onClick={() => handleDownloadBatch(b.id)} className="btn btn-outline-secondary btn-sm">Download</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import api from '../../../services/api';

export default function OrgStoresIndex() {
  const [tab, setTab] = useState('stock');
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [stores, setStores] = useState([]);
  const [accountHeads, setAccountHeads] = useState([]);
  const [stock, setStock] = useState([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [indents, setIndents] = useState([]);
  const [pos, setPos] = useState([]);
  const [grns, setGrns] = useState([]);
  const [assets, setAssets] = useState([]);
  const [depReport, setDepReport] = useState({ financialYear: '2026-27', rows: [], totals: {} });
  const [fy, setFy] = useState('2026-27');
  const [banner, setBanner] = useState(null);
  const [payableModal, setPayableModal] = useState(null);
  const [disposeModal, setDisposeModal] = useState(null);

  // Forms
  const [newCat, setNewCat] = useState({ name: '', type: 'CONSUMABLE', defaultDepreciationMethod: 'SLM', defaultDepreciationRatePct: 15, defaultUsefulLifeYears: 5 });
  const [newItem, setNewItem] = useState({ code: '', name: '', categoryId: '', unit: 'Nos', reorderLevel: 5 });
  const [newVendor, setNewVendor] = useState({ name: '', gstin: '', phone: '' });
  const [newStore, setNewStore] = useState({ name: '', location: '' });
  const [newIndent, setNewIndent] = useState({ itemId: '', qty: 1, remarks: '' });
  const [newPo, setNewPo] = useState({ vendorId: '', itemId: '', qty: 1, rate: 0, taxPct: 0 });
  const [newIssue, setNewIssue] = useState({ storeId: '', itemId: '', qty: 1 });
  const [grnDraft, setGrnDraft] = useState({ poId: '', storeId: '', invoiceNo: '', lines: [] });
  const [ledgerModal, setLedgerModal] = useState(null);
  const [transferModal, setTransferModal] = useState(null);
  const [maintModal, setMaintModal] = useState(null);

  const showMsg = (text, type = 'success') => setBanner({ text, type });

  const loadMaster = async () => {
    try {
      const [c, i, v, s, ah] = await Promise.all([
        api.get('/stores/categories'),
        api.get('/stores/items'),
        api.get('/stores/vendors'),
        api.get('/stores/locations'),
        api.get('/accounts/heads').catch(() => ({ data: [] })),
      ]);
      const unwrap = (r) => (Array.isArray(r) ? r : Array.isArray(r?.items) ? r.items : Array.isArray(r?.data) ? r.data : []);
      setCategories(unwrap(c));
      setItems(unwrap(i));
      setVendors(unwrap(v));
      setStores(unwrap(s));
      setAccountHeads(unwrap(ah));
    } catch {}
  };

  const loadTab = async () => {
    try {
      const unwrap = (r) => (Array.isArray(r) ? r : Array.isArray(r?.items) ? r.items : Array.isArray(r?.data) ? r.data : []);
      if (tab === 'stock') {
        const r = await api.get('/stores/stock', { params: { lowStockOnly: lowStockOnly ? 'true' : undefined } });
        setStock(unwrap(r));
      } else if (tab === 'procurement') {
        const [ind, p] = await Promise.all([
          api.get('/stores/indents', { params: { page, pageSize: 25, search: search || undefined } }),
          api.get('/stores/purchase-orders', { params: { page, pageSize: 25, search: search || undefined } }),
        ]);
        setIndents(unwrap(ind));
        setPos(unwrap(p));
      } else if (tab === 'grn') {
        const [g, p] = await Promise.all([
          api.get('/stores/grns', { params: { page, pageSize: 25, search: search || undefined } }),
          api.get('/stores/purchase-orders'),
        ]);
        setGrns(unwrap(g));
        setPos(unwrap(p));
      } else if (tab === 'assets') {
        const [a, d] = await Promise.all([
          api.get('/stores/assets', { params: { page, pageSize: 25, search: search || undefined } }),
          api.get('/stores/assets/depreciation', { params: { financialYear: fy } }),
        ]);
        setAssets(unwrap(a));
        const dep = d?.data || d;
        setDepReport(dep && dep.rows ? dep : { financialYear: fy, rows: [], totals: {} });
      }
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Load failed.', 'error');
    }
  };

  useEffect(() => { loadMaster(); }, []);
  useEffect(() => { loadTab(); }, [tab, fy, lowStockOnly, page, search]);

  const selectPoForGrn = (poId) => {
    const po = pos.find((p) => p.id === poId);
    setGrnDraft({
      poId,
      storeId: stores[0]?.id || '',
      invoiceNo: '',
      lines: (po?.lines || []).map((l) => ({ poLineId: l.id, itemName: l.item?.name, ordered: Number(l.qty), qtyAccepted: Number(l.qty) })),
    });
  };

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Stores</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>Purchases, stock and assets.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'stock', label: 'Stock & Issues' },
            { id: 'procurement', label: 'Indents & POs' },
            { id: 'grn', label: 'Goods Receipts (GRN)' },
            { id: 'assets', label: 'Assets & Depreciation' },
            { id: 'setup', label: 'Master Setup' },
          ].map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={tab === t.id ? 'btn btn-primary' : 'btn btn-outline-secondary'}>{t.label}</button>
          ))}
        </div>
      </div>

      {banner && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', background: banner.type === 'error' ? '#FEE2E2' : '#ECFDF5', color: banner.type === 'error' ? '#991B1B' : '#065F46', display: 'flex', justifyContent: 'space-between' }}>
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 700 }}>×</button>
        </div>
      )}

      {(tab === 'procurement' || tab === 'grn' || tab === 'assets') && (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search by number, tag, or description..." className="form-control" style={{ maxWidth: '300px' }} />
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="btn btn-outline-secondary btn-sm">Prev</button>
          <span style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>Page {page}</span>
          <button type="button" onClick={() => setPage((p) => p + 1)} className="btn btn-outline-secondary btn-sm">Next</button>
        </div>
      )}

      {tab === 'stock' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '16px', alignItems: 'start' }}>
          <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0 }}>Stock Balances</h4>
              <label style={{ fontSize: '12.5px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
                Low Stock Only
              </label>
            </div>
            <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
              <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '8px', textAlign: 'left' }}>Store</th><th style={{ padding: '8px', textAlign: 'left' }}>Item</th><th style={{ padding: '8px', textAlign: 'right' }}>Balance</th><th style={{ padding: '8px', textAlign: 'right' }}>Reorder</th><th style={{ padding: '8px' }}></th></tr></thead>
              <tbody>
                {stock.map((s) => (
                  <tr key={`${s.storeId}-${s.itemId}`} style={{ borderBottom: '1px solid #F3F4F6', background: s.isLowStock ? '#FEF2F2' : 'transparent' }}>
                    <td style={{ padding: '8px' }}>{s.storeName}</td>
                    <td style={{ padding: '8px' }}><strong>{s.itemCode}</strong> — {s.itemName}</td>
                    <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>{s.balanceQty} {s.unit}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>{s.reorderLevel}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => api.get('/stores/stock/ledger', { params: { storeId: s.storeId, itemId: s.itemId } }).then((r) => setLedgerModal({ title: `${s.itemName} (${s.storeName})`, rows: Array.isArray(r) ? r : r?.data || [] }))}>Ledger</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/stores/issues', { storeId: newIssue.storeId, lines: [{ itemId: newIssue.itemId, qty: Number(newIssue.qty) }] });
                showMsg('Stock issued.');
                loadTab();
              } catch (err) {
                showMsg(err.response?.data?.message || err.message || 'Issue failed.', 'error');
              }
            }}
            style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '10px' }}
          >
            <h4 style={{ margin: 0 }}>Issue Stock</h4>
            <select required value={newIssue.storeId} onChange={(e) => setNewIssue({ ...newIssue, storeId: e.target.value })} className="form-control">
              <option value="">Select Store</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select required value={newIssue.itemId} onChange={(e) => setNewIssue({ ...newIssue, itemId: e.target.value })} className="form-control">
              <option value="">Select Item</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name}</option>)}
            </select>
            <input required type="number" min="1" step="0.01" value={newIssue.qty} onChange={(e) => setNewIssue({ ...newIssue, qty: e.target.value })} className="form-control" placeholder="Quantity" />
            <button type="submit" className="btn btn-primary">Issue Stock</button>
          </form>
        </div>
      )}

      {tab === 'procurement' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', alignItems: 'start' }}>
          <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h4 style={{ marginTop: 0 }}>Indents</h4>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.post('/stores/indents', { remarks: newIndent.remarks, lines: [{ itemId: newIndent.itemId, qty: Number(newIndent.qty) }] });
                  showMsg('Indent submitted.');
                  loadTab();
                } catch (err) {
                  showMsg(err.response?.data?.message || err.message || 'Failed.', 'error');
                }
              }}
              style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}
            >
              <select required value={newIndent.itemId} onChange={(e) => setNewIndent({ ...newIndent, itemId: e.target.value })} className="form-control">
                <option value="">Item</option>
                {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
              <input required type="number" min="1" value={newIndent.qty} onChange={(e) => setNewIndent({ ...newIndent, qty: e.target.value })} className="form-control" style={{ width: '80px' }} />
              <button type="submit" className="btn btn-primary btn-sm">Raise</button>
            </form>
            {indents.map((ind) => (
              <div key={ind.id} style={{ padding: '8px', borderBottom: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                <div><strong>{ind.number}</strong> • {ind.status}<div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{(ind.lines || []).map((l) => `${l.item?.name} × ${l.qty}`).join(', ')}</div></div>
                {ind.status === 'SUBMITTED' && (
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button type="button" className="btn btn-outline-success btn-sm" onClick={() => api.post(`/stores/indents/${ind.id}/approve`).then(() => { showMsg('Approved.'); loadTab(); }).catch((e) => showMsg(e.response?.data?.message || 'Denied.', 'error'))}>Approve</button>
                    <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => api.post(`/stores/indents/${ind.id}/reject`).then(() => { showMsg('Rejected.'); loadTab(); }).catch((e) => showMsg(e.response?.data?.message || 'Denied.', 'error'))}>Reject</button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h4 style={{ marginTop: 0 }}>Purchase Orders</h4>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.post('/stores/purchase-orders', { vendorId: newPo.vendorId, lines: [{ itemId: newPo.itemId, qty: Number(newPo.qty), rate: Number(newPo.rate), taxPct: Number(newPo.taxPct) }] });
                  showMsg('PO created (DRAFT).');
                  loadTab();
                } catch (err) {
                  showMsg(err.response?.data?.message || err.message || 'Failed.', 'error');
                }
              }}
              style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 70px 80px 75px auto', gap: '6px', marginBottom: '12px' }}
            >
              <select required value={newPo.vendorId} onChange={(e) => setNewPo({ ...newPo, vendorId: e.target.value })} className="form-control">
                <option value="">Vendor</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
              <select required value={newPo.itemId} onChange={(e) => setNewPo({ ...newPo, itemId: e.target.value })} className="form-control">
                <option value="">Item</option>
                {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
              <input required type="number" min="1" value={newPo.qty} onChange={(e) => setNewPo({ ...newPo, qty: e.target.value })} className="form-control" placeholder="Qty" />
              <input required type="number" min="0" value={newPo.rate} onChange={(e) => setNewPo({ ...newPo, rate: e.target.value })} className="form-control" placeholder="Rate" />
              <input type="number" min="0" max="100" step="0.5" value={newPo.taxPct} onChange={(e) => setNewPo({ ...newPo, taxPct: e.target.value })} className="form-control" placeholder="Tax %" title="GST / Tax %" />
              <button type="submit" className="btn btn-primary btn-sm">Create PO</button>
            </form>
            {pos.map((po) => (
              <div key={po.id} style={{ padding: '8px', borderBottom: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                <div><strong>{po.number}</strong> • {po.vendor?.name} • <strong>{po.status}</strong><div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>₹{Number(po.totalAmount).toLocaleString()}</div></div>
                {po.status === 'DRAFT' && (
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button type="button" className="btn btn-outline-success btn-sm" onClick={() => api.post(`/stores/purchase-orders/${po.id}/approve`).then(() => { showMsg('PO approved.'); loadTab(); }).catch((e) => showMsg(e.response?.data?.message || 'Failed.', 'error'))}>Approve PO</button>
                    <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => api.post(`/stores/purchase-orders/${po.id}/cancel`).then(() => { showMsg('PO cancelled.'); loadTab(); }).catch((e) => showMsg(e.response?.data?.message || 'Failed.', 'error'))}>Cancel</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'grn' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '16px', alignItems: 'start' }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/stores/grns', grnDraft);
                showMsg('GRN posted and stock/assets updated.');
                setGrnDraft({ poId: '', storeId: '', invoiceNo: '', lines: [] });
                loadTab();
              } catch (err) {
                showMsg(err.response?.data?.message || err.message || 'GRN failed.', 'error');
              }
            }}
            style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '10px' }}
          >
            <h4 style={{ margin: 0 }}>Receive Against Approved PO</h4>
            <select required value={grnDraft.poId} onChange={(e) => selectPoForGrn(e.target.value)} className="form-control">
              <option value="">Select Approved PO</option>
              {pos.filter((p) => ['APPROVED', 'PARTLY_RECEIVED'].includes(p.status)).map((p) => (
                <option key={p.id} value={p.id}>{p.number} — {p.vendor?.name} ({p.status})</option>
              ))}
            </select>
            <select required value={grnDraft.storeId} onChange={(e) => setGrnDraft({ ...grnDraft, storeId: e.target.value })} className="form-control">
              <option value="">Select Store</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input placeholder="Vendor Invoice No" value={grnDraft.invoiceNo} onChange={(e) => setGrnDraft({ ...grnDraft, invoiceNo: e.target.value })} className="form-control" />
            {grnDraft.lines.map((l, idx) => (
              <div key={l.poLineId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', gap: '8px' }}>
                <span>{l.itemName} (Ord: {l.ordered})</span>
                <input type="number" min="0" step="0.01" value={l.qtyAccepted} onChange={(e) => setGrnDraft({ ...grnDraft, lines: grnDraft.lines.map((x, i) => i === idx ? { ...x, qtyAccepted: Number(e.target.value) } : x) })} className="form-control" style={{ width: '90px' }} />
              </div>
            ))}
            <button type="submit" className="btn btn-primary">Post GRN</button>
          </form>

          <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h4 style={{ marginTop: 0 }}>Goods Receipts</h4>
            {grns.map((g) => (
              <div key={g.id} style={{ padding: '10px', borderBottom: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                <div>
                  <strong>{g.number}</strong> • PO {g.po?.number} ({g.po?.vendor?.name})
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>Store: {g.store?.name} • Invoice: {g.invoiceNo || '-'}</div>
                </div>
                {g.payableVoucherId ? (
                  <span style={{ color: 'var(--c-success-fg)', fontWeight: 700, fontSize: '12px' }}>Payable Posted</span>
                ) : (
                  <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setPayableModal({ grnId: g.id, number: g.number, headId: accountHeads[0]?.id || '' })}>
                    Create Payable Voucher
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'assets' && (
        <div style={{ display: 'grid', gap: '16px' }}>
          <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h4 style={{ marginTop: 0 }}>Fixed Asset Register</h4>
            <table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
              <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '8px', textAlign: 'left' }}>Tag</th><th style={{ padding: '8px', textAlign: 'left' }}>Description</th><th style={{ padding: '8px', textAlign: 'left' }}>Location</th><th style={{ padding: '8px', textAlign: 'right' }}>Cost</th><th style={{ padding: '8px', textAlign: 'left' }}>Method</th><th style={{ padding: '8px' }}>Actions</th></tr></thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                    <td style={{ padding: '8px', fontWeight: 700 }}>{a.tag}</td>
                    <td style={{ padding: '8px' }}>{a.description || a.item?.name}</td>
                    <td style={{ padding: '8px' }}>{a.location || '-'}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>₹{Number(a.cost).toLocaleString()}</td>
                    <td style={{ padding: '8px' }}>{a.depreciationMethod} ({Number(a.depreciationRatePct)}%)</td>
                    <td style={{ padding: '8px', display: 'flex', gap: '6px' }}>
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setTransferModal({ id: a.id, tag: a.tag, toLocation: a.location || '' })}>Transfer</button>
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setMaintModal({ id: a.id, tag: a.tag, cost: 0, description: '' })}>Repair</button>
                      {a.status !== 'DISPOSED' && <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setDisposeModal({ id: a.id, tag: a.tag, disposalValue: 0 })}>Dispose</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0 }}>Depreciation Report (FY {depReport.financialYear})</h4>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input value={fy} onChange={(e) => setFy(e.target.value)} className="form-control" style={{ width: '110px' }} placeholder="2026-27" />
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={async () => {
                    const token = localStorage.getItem('unilms_token');
                    const tenantCode = localStorage.getItem('unilms_tenant_code');
                    const base = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';
                    const resp = await fetch(`${base}/stores/assets/depreciation/export?financialYear=${fy}&format=xlsx`, {
                      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(tenantCode ? { 'X-Tenant-Code': tenantCode } : {}) },
                    });
                    if (!resp.ok) return showMsg('Export failed.', 'error');
                    const blob = await resp.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `depreciation-${fy}.xlsx`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  Export XLSX
                </button>
              </div>
            </div>
            <table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
              <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '8px', textAlign: 'left' }}>Tag</th><th style={{ padding: '8px', textAlign: 'left' }}>Purchase Date</th><th style={{ padding: '8px', textAlign: 'left' }}>Method</th><th style={{ padding: '8px', textAlign: 'right' }}>Cost</th><th style={{ padding: '8px', textAlign: 'right' }}>Opening</th><th style={{ padding: '8px', textAlign: 'right' }}>Depreciation</th><th style={{ padding: '8px', textAlign: 'right' }}>Closing</th></tr></thead>
              <tbody>
                {(depReport.rows || []).map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                    <td style={{ padding: '8px', fontWeight: 700 }}>{r.tag}</td>
                    <td style={{ padding: '8px' }}>{r.purchaseDate}</td>
                    <td style={{ padding: '8px' }}>{r.method}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>₹{r.cost.toLocaleString()}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>₹{r.openingValue.toLocaleString()}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>₹{r.depreciation.toLocaleString()}</td>
                    <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>₹{r.closingValue.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'setup' && (
        <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
          <form onSubmit={async (e) => { e.preventDefault(); await api.post('/stores/categories', newCat); setNewCat({ name: '', type: 'CONSUMABLE', defaultDepreciationMethod: 'SLM', defaultDepreciationRatePct: 15, defaultUsefulLifeYears: 5 }); loadMaster(); showMsg('Category added.'); }} style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '8px' }}>
            <h4 style={{ margin: 0 }}>Item Categories</h4>
            <input required placeholder="Category Name" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} className="form-control" />
            <select value={newCat.type} onChange={(e) => setNewCat({ ...newCat, type: e.target.value })} className="form-control"><option value="CONSUMABLE">Consumable</option><option value="ASSET">Fixed Asset</option></select>
            {newCat.type === 'ASSET' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                <select value={newCat.defaultDepreciationMethod} onChange={(e) => setNewCat({ ...newCat, defaultDepreciationMethod: e.target.value })} className="form-control"><option value="SLM">SLM</option><option value="WDV">WDV</option></select>
                <input type="number" placeholder="Rate %" value={newCat.defaultDepreciationRatePct} onChange={(e) => setNewCat({ ...newCat, defaultDepreciationRatePct: Number(e.target.value) })} className="form-control" />
                <input type="number" placeholder="Life yrs" value={newCat.defaultUsefulLifeYears} onChange={(e) => setNewCat({ ...newCat, defaultUsefulLifeYears: Number(e.target.value) })} className="form-control" />
              </div>
            )}
            <button type="submit" className="btn btn-primary">Add Category</button>
          </form>

          <form onSubmit={async (e) => { e.preventDefault(); await api.post('/stores/items', newItem); setNewItem({ code: '', name: '', categoryId: '', unit: 'Nos', reorderLevel: 5 }); loadMaster(); showMsg('Item added.'); }} style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '8px' }}>
            <h4 style={{ margin: 0 }}>Items</h4>
            <select required value={newItem.categoryId} onChange={(e) => setNewItem({ ...newItem, categoryId: e.target.value })} className="form-control">
              <option value="">Select Category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.type})</option>)}
            </select>
            <input required placeholder="Item Code" value={newItem.code} onChange={(e) => setNewItem({ ...newItem, code: e.target.value })} className="form-control" />
            <input required placeholder="Item Name" value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} className="form-control" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <input required placeholder="Unit (e.g. Nos, Box, Kg)" value={newItem.unit} onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })} className="form-control" />
              <input required type="number" min="0" placeholder="Reorder Level" value={newItem.reorderLevel} onChange={(e) => setNewItem({ ...newItem, reorderLevel: Number(e.target.value) })} className="form-control" title="Low-stock reorder alert threshold" />
            </div>
            <button type="submit" className="btn btn-primary">Add Item</button>
          </form>

          <form onSubmit={async (e) => { e.preventDefault(); await api.post('/stores/vendors', newVendor); setNewVendor({ name: '', gstin: '', phone: '' }); loadMaster(); showMsg('Vendor added.'); }} style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '8px' }}>
            <h4 style={{ margin: 0 }}>Vendors</h4>
            <input required placeholder="Vendor Name" value={newVendor.name} onChange={(e) => setNewVendor({ ...newVendor, name: e.target.value })} className="form-control" />
            <input placeholder="GSTIN" value={newVendor.gstin} onChange={(e) => setNewVendor({ ...newVendor, gstin: e.target.value })} className="form-control" />
            <input placeholder="Phone" value={newVendor.phone} onChange={(e) => setNewVendor({ ...newVendor, phone: e.target.value })} className="form-control" />
            <button type="submit" className="btn btn-primary">Add Vendor</button>
          </form>

          <form onSubmit={async (e) => { e.preventDefault(); await api.post('/stores/locations', newStore); setNewStore({ name: '', location: '' }); loadMaster(); showMsg('Store added.'); }} style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '8px' }}>
            <h4 style={{ margin: 0 }}>Stores / Warehouses</h4>
            <input required placeholder="Store Name" value={newStore.name} onChange={(e) => setNewStore({ ...newStore, name: e.target.value })} className="form-control" />
            <input placeholder="Location" value={newStore.location} onChange={(e) => setNewStore({ ...newStore, location: e.target.value })} className="form-control" />
            <button type="submit" className="btn btn-primary">Add Store</button>
          </form>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginTop: '16px' }}>
          <div style={{ background: 'var(--c-surface)', padding: '14px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h5 style={{ margin: '0 0 8px' }}>Saved Categories ({categories.length})</h5>
            {categories.length === 0 ? <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>No categories yet.</div> : (
              <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12.5px' }}>
                {categories.map((c) => <li key={c.id}><strong>{c.name}</strong> ({c.type})</li>)}
              </ul>
            )}
          </div>
          <div style={{ background: 'var(--c-surface)', padding: '14px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h5 style={{ margin: '0 0 8px' }}>Saved Items ({items.length})</h5>
            {items.length === 0 ? <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>No items yet.</div> : (
              <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12.5px' }}>
                {items.map((it) => <li key={it.id}><strong>{it.code}</strong> — {it.name} ({it.unit})</li>)}
              </ul>
            )}
          </div>
          <div style={{ background: 'var(--c-surface)', padding: '14px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h5 style={{ margin: '0 0 8px' }}>Saved Vendors ({vendors.length})</h5>
            {vendors.length === 0 ? <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>No vendors yet.</div> : (
              <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12.5px' }}>
                {vendors.map((v) => <li key={v.id}><strong>{v.name}</strong>{v.phone ? ` · ${v.phone}` : ''}</li>)}
              </ul>
            )}
          </div>
          <div style={{ background: 'var(--c-surface)', padding: '14px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h5 style={{ margin: '0 0 8px' }}>Saved Stores ({stores.length})</h5>
            {stores.length === 0 ? <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>No stores yet.</div> : (
              <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12.5px' }}>
                {stores.map((st) => <li key={st.id}><strong>{st.name}</strong>{st.location ? ` · ${st.location}` : ''}</li>)}
              </ul>
            )}
          </div>
        </div>
        </>
      )}

      {ledgerModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', width: '520px', maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}><h4 style={{ margin: 0 }}>{ledgerModal.title}</h4><button type="button" onClick={() => setLedgerModal(null)} className="btn btn-sm btn-outline-secondary">Close</button></div>
            <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
              <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '6px' }}>Date</th><th style={{ padding: '6px' }}>Ref</th><th style={{ padding: '6px', textAlign: 'right' }}>In</th><th style={{ padding: '6px', textAlign: 'right' }}>Out</th><th style={{ padding: '6px', textAlign: 'right' }}>Bal</th></tr></thead>
              <tbody>{ledgerModal.rows.map((r) => <tr key={r.id}><td style={{ padding: '6px' }}>{r.displayDate}</td><td style={{ padding: '6px' }}>{r.refType}</td><td style={{ padding: '6px', textAlign: 'right' }}>{r.qtyIn}</td><td style={{ padding: '6px', textAlign: 'right' }}>{r.qtyOut}</td><td style={{ padding: '6px', textAlign: 'right', fontWeight: 700 }}>{r.balanceQty}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}

      {transferModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form onSubmit={async (e) => { e.preventDefault(); await api.post(`/stores/assets/${transferModal.id}/transfer`, { toLocation: transferModal.toLocation }); setTransferModal(null); showMsg('Asset transferred.'); loadTab(); }} style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', width: '360px', display: 'grid', gap: '10px' }}>
            <h4 style={{ margin: 0 }}>Transfer {transferModal.tag}</h4>
            <input required placeholder="New Location" value={transferModal.toLocation} onChange={(e) => setTransferModal({ ...transferModal, toLocation: e.target.value })} className="form-control" />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}><button type="button" onClick={() => setTransferModal(null)} className="btn btn-outline-secondary">Cancel</button><button type="submit" className="btn btn-primary">Save Transfer</button></div>
          </form>
        </div>
      )}

      {maintModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form onSubmit={async (e) => { e.preventDefault(); await api.post(`/stores/assets/${maintModal.id}/maintenance`, { cost: Number(maintModal.cost), description: maintModal.description }); setMaintModal(null); showMsg('Maintenance recorded.'); loadTab(); }} style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', width: '360px', display: 'grid', gap: '10px' }}>
            <h4 style={{ margin: 0 }}>Log Repair: {maintModal.tag}</h4>
            <input type="number" min="0" placeholder="Cost (₹)" value={maintModal.cost} onChange={(e) => setMaintModal({ ...maintModal, cost: e.target.value })} className="form-control" />
            <input required placeholder="Repair Description" value={maintModal.description} onChange={(e) => setMaintModal({ ...maintModal, description: e.target.value })} className="form-control" />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}><button type="button" onClick={() => setMaintModal(null)} className="btn btn-outline-secondary">Cancel</button><button type="submit" className="btn btn-primary">Save</button></div>
          </form>
        </div>
      )}

      {payableModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post(`/stores/grns/${payableModal.grnId}/payable-voucher`, { headId: payableModal.headId });
                setPayableModal(null);
                showMsg('Payable voucher created in Accounts.');
                loadTab();
              } catch (err) {
                showMsg(err.response?.data?.message || 'Failed.', 'error');
              }
            }}
            style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', width: '380px', display: 'grid', gap: '10px' }}
          >
            <h4 style={{ margin: 0 }}>Create Payable Voucher ({payableModal.number})</h4>
            <select required value={payableModal.headId} onChange={(e) => setPayableModal({ ...payableModal, headId: e.target.value })} className="form-control">
              <option value="">Select Purchase / Asset Account Head</option>
              {accountHeads.map((h) => <option key={h.id} value={h.id}>{h.code} — {h.name} ({h.type})</option>)}
            </select>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setPayableModal(null)} className="btn btn-outline-secondary">Cancel</button>
              <button type="submit" className="btn btn-primary">Post Payable Voucher</button>
            </div>
          </form>
        </div>
      )}

      {disposeModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post(`/stores/assets/${disposeModal.id}/dispose`, { disposalValue: Number(disposeModal.disposalValue || 0) });
              setDisposeModal(null);
              showMsg('Asset marked disposed.');
              loadTab();
            }}
            style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', width: '360px', display: 'grid', gap: '10px' }}
          >
            <h4 style={{ margin: 0 }}>Dispose Asset: {disposeModal.tag}</h4>
            <input type="number" min="0" placeholder="Disposal / Scrap Value (₹)" value={disposeModal.disposalValue} onChange={(e) => setDisposeModal({ ...disposeModal, disposalValue: e.target.value })} className="form-control" />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setDisposeModal(null)} className="btn btn-outline-secondary">Cancel</button>
              <button type="submit" className="btn btn-danger">Confirm Disposal</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

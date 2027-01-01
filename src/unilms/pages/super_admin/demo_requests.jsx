import React, { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import ConfirmModal from '../../components/ConfirmModal';

const STATUS_META = {
  NEW: { label: 'New', bg: '#DBEAFE', fg: '#1D4ED8' },
  CONTACTED: { label: 'Contacted', bg: '#FEF3C7', fg: '#B45309' },
  SCHEDULED: { label: 'Scheduled', bg: '#EDE9FE', fg: '#6D28D9' },
  CLOSED: { label: 'Closed', bg: '#DCFCE7', fg: '#15803D' },
};

const TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'NEW', label: 'New' },
  { key: 'CONTACTED', label: 'Contacted' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'CLOSED', label: 'Closed' },
];

const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const DemoRequests = () => {
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ ALL: 0, NEW: 0, CONTACTED: 0, SCHEDULED: 0, CLOSED: 0 });
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = useCallback(async (opts = {}) => {
    const nextStatus = opts.status ?? statusFilter;
    const nextSearch = opts.search ?? search;
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/superadmin/demo-requests', {
        params: { status: nextStatus, search: nextSearch || undefined },
      });
      setItems(res.data?.items || []);
      setCounts(res.data?.counts || { ALL: 0, NEW: 0, CONTACTED: 0, SCHEDULED: 0, CLOSED: 0 });
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load demo requests.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = async (id, status) => {
    try {
      await api.patch(`/superadmin/demo-requests/${id}`, { status });
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not update status.');
    }
  };

  const handleSaveNotes = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSavingNote(true);
    try {
      await api.patch(`/superadmin/demo-requests/${editing.id}`, { notes: noteDraft });
      setEditing(null);
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not save notes.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/superadmin/demo-requests/${deleteTarget.id}`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not delete request.');
    }
  };

  const toWaNumber = (phone) => String(phone || '').replace(/\D/g, '');

  return (
    <div style={{ padding: '4px 0 28px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Demo Requests</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--c-text-muted, #64748B)' }}>
            Live demo enquiries submitted from the public UniLMS homepage (protected by honeypot, fill-time check &amp; IP rate limit).
          </p>
        </div>
        <button
          type="button"
          onClick={() => load()}
          style={{
            padding: '8px 14px',
            borderRadius: 10,
            border: '1px solid var(--c-border, #CBD5E1)',
            background: 'var(--c-surface, #FFF)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <i className="fa-solid fa-rotate-right" style={{ marginRight: 6 }} />
          Refresh
        </button>
      </div>

      {/* Status tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {TABS.map((t) => {
            const active = statusFilter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 999,
                  border: active ? '1px solid #2563EB' : '1px solid var(--c-border, #E2E8F0)',
                  background: active ? '#EFF6FF' : 'var(--c-surface, #FFF)',
                  color: active ? '#1D4ED8' : 'var(--c-text, #334155)',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {t.label} <span style={{ opacity: 0.75, marginLeft: 4 }}>({counts[t.key] ?? 0})</span>
              </button>
            );
          })}
        </div>

        <input
          type="search"
          placeholder="Search name, college, email or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            minWidth: 260,
            padding: '8px 12px',
            borderRadius: 10,
            border: '1px solid var(--c-border, #CBD5E1)',
            fontSize: 13,
            background: 'var(--c-surface, #FFF)',
          }}
        />
      </div>

      {error && (
        <div style={{ background: '#FEF2F2', color: '#B91C1C', border: '1px solid #FECACA', padding: '10px 14px', borderRadius: 10, marginBottom: 12, fontSize: 13 }}>
          {error}
        </div>
      )}

      <div style={{ background: 'var(--c-surface, #FFF)', border: '1px solid var(--c-border, #E2E8F0)', borderRadius: 14, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: 'var(--c-surface-alt, #F8FAFC)', borderBottom: '1px solid var(--c-border, #E2E8F0)', textAlign: 'left' }}>
              <th style={{ padding: '12px 14px' }}>Received</th>
              <th style={{ padding: '12px 14px' }}>Contact</th>
              <th style={{ padding: '12px 14px' }}>College / University</th>
              <th style={{ padding: '12px 14px' }}>Phone / Email</th>
              <th style={{ padding: '12px 14px' }}>Status</th>
              <th style={{ padding: '12px 14px' }}>Notes</th>
              <th style={{ padding: '12px 14px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ padding: 28, textAlign: 'center', color: '#64748B' }}>
                  Loading demo requests...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: 32, textAlign: 'center', color: '#64748B' }}>
                  No demo requests found.
                </td>
              </tr>
            ) : (
              items.map((row) => {
                const meta = STATUS_META[row.status] || STATUS_META.NEW;
                return (
                  <tr key={row.id} style={{ borderBottom: '1px solid var(--c-border, #F1F5F9)' }}>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: '#64748B', fontSize: 12 }}>
                      {formatDate(row.createdAt)}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 600 }}>{row.name}</div>
                      <div style={{ fontSize: 12, color: '#64748B' }}>{row.role}</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 600 }}>{row.college}</div>
                      <div style={{ fontSize: 12, color: '#64748B' }}>{row.strength}</div>
                    </td>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <a href={`tel:${row.phone}`} style={{ color: '#0F172A', textDecoration: 'none', fontWeight: 500 }}>
                          {row.phone}
                        </a>
                        {toWaNumber(row.phone) && (
                          <a
                            href={`https://wa.me/${toWaNumber(row.phone)}`}
                            target="_blank"
                            rel="noreferrer"
                            title="WhatsApp"
                            style={{ color: '#16A34A' }}
                          >
                            <i className="fa-brands fa-whatsapp" />
                          </a>
                        )}
                      </div>
                      <a href={`mailto:${row.email}`} style={{ fontSize: 12, color: '#2563EB', textDecoration: 'none' }}>
                        {row.email}
                      </a>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <select
                        value={row.status}
                        onChange={(e) => handleStatusChange(row.id, e.target.value)}
                        style={{
                          padding: '5px 8px',
                          borderRadius: 8,
                          border: '1px solid transparent',
                          background: meta.bg,
                          color: meta.fg,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {Object.entries(STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>{v.label}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding: '12px 14px', maxWidth: 220 }}>
                      <div style={{ fontSize: 12, color: row.notes ? '#334155' : '#94A3B8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.notes || 'No notes yet'}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        onClick={() => { setEditing(row); setNoteDraft(row.notes || ''); }}
                        style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #CBD5E1', background: '#FFF', cursor: 'pointer', marginRight: 6, fontSize: 12 }}
                        title="Edit notes"
                      >
                        <i className="fa-regular fa-note-sticky" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #FECACA', background: '#FEF2F2', color: '#DC2626', cursor: 'pointer', fontSize: 12 }}
                        title="Delete"
                      >
                        <i className="fa-regular fa-trash-can" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Notes Modal */}
      {editing && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <form
            onSubmit={handleSaveNotes}
            style={{ width: '100%', maxWidth: 460, background: '#FFF', borderRadius: 16, padding: 20, boxShadow: '0 24px 50px -12px rgba(0,0,0,0.3)' }}
          >
            <h3 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 700 }}>Follow-up Notes</h3>
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#64748B' }}>
              {editing.name} — {editing.college}
            </p>
            <textarea
              rows={5}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Call summary, demo date, pricing discussed..."
              style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13, boxSizing: 'border-box', resize: 'vertical' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setEditing(null)} style={{ padding: '8px 14px', borderRadius: 9, border: '1px solid #CBD5E1', background: '#FFF', cursor: 'pointer', fontSize: 13 }}>
                Cancel
              </button>
              <button type="submit" disabled={savingNote} style={{ padding: '8px 16px', borderRadius: 9, border: 'none', background: '#2563EB', color: '#FFF', cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
                {savingNote ? 'Saving...' : 'Save Notes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Demo Request?"
        message={deleteTarget ? `Remove the request from ${deleteTarget.name} (${deleteTarget.college})?` : ''}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default DemoRequests;

import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../../components';
import staffService from '../../../../services/staff.service';

const NEXT_STATUS = {
  Draft: 'Submitted',
  Submitted: 'Reviewed',
  Reviewed: 'Closed',
};

const OrgHrAppraisalsIndex = () => {
  const [appraisals, setAppraisals] = useState([]);
  const [liveStaff, setLiveStaff] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const defaultCycle = `${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}`;
  const [formData, setFormData] = useState({
    staffId: '',
    cycle: defaultCycle,
    selfScore: '',
    reviewerScore: '',
    finalRating: '',
    strengths: '',
    improvements: '',
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [appData, staffData] = await Promise.all([
        staffService.getAppraisals(),
        staffService.getStaff(),
      ]);
      const appList = Array.isArray(appData) ? appData : (appData?.data || []);
      setAppraisals(appList);

      const staffList = (Array.isArray(staffData) ? staffData : []).map((s) => ({
        id: s.id,
        name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Staff Member',
        code: s.employeeCode || '—',
        desig: s.designation || 'Faculty',
      }));
      setLiveStaff(staffList);
      if (staffList.length > 0 && !formData.staffId) {
        setFormData((prev) => ({ ...prev, staffId: staffList[0].id }));
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to load staff appraisals.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appraisals.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (!q) return true;
      const name = `${a.staff?.firstName || ''} ${a.staff?.lastName || ''}`.toLowerCase();
      return (
        name.includes(q) ||
        (a.staff?.employeeCode || '').toLowerCase().includes(q) ||
        (a.cycle || '').toLowerCase().includes(q)
      );
    });
  }, [appraisals, searchQuery, statusFilter]);

  const { currentPage, setCurrentPage, pageSize, setPageSize, paginatedItems, totalItems } = useTablePagination(filtered, 10);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormData({
      staffId: '',
      cycle: defaultCycle,
      selfScore: '',
      reviewerScore: '',
      finalRating: '',
      strengths: '',
      improvements: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      staffId: item.staffId,
      cycle: item.cycle,
      selfScore: item.selfScore ?? '',
      reviewerScore: item.reviewerScore ?? '',
      finalRating: item.finalRating || '',
      strengths: item.strengths || '',
      improvements: item.improvements || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    for (const [label, raw] of [['Self Score', formData.selfScore], ['Reviewer Score', formData.reviewerScore]]) {
      if (raw !== '' && raw !== null && raw !== undefined) {
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0 || num > 10) {
          setErrorMsg(`${label} must be between 0 and 10.`);
          return;
        }
      }
    }
    try {
      if (editingItem) {
        await staffService.updateAppraisal(editingItem.id, {
          selfScore: formData.selfScore,
          reviewerScore: formData.reviewerScore,
          finalRating: formData.finalRating,
          strengths: formData.strengths,
          improvements: formData.improvements,
        });
        showToast('Appraisal updated.');
      } else {
        await staffService.createAppraisal(formData);
        showToast('Appraisal created.');
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to save appraisal.');
    }
  };

  const handleAdvanceStatus = async (item) => {
    const next = NEXT_STATUS[item.status];
    if (!next) return;
    setErrorMsg('');
    try {
      await staffService.updateAppraisal(item.id, { status: next });
      showToast(`Appraisal moved to ${next}.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to update appraisal status.');
    }
  };

  return (
    <section className="view-section active">
      {errorMsg && (
        <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13, fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}
      {toastMsg && (
        <div style={{ background: '#10B981', color: '#fff', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13, fontWeight: 700 }}>
          {toastMsg}
        </div>
      )}

      <div className="card" style={{ padding: '20px 24px', borderRadius: 16, border: '1px solid var(--border-color)', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>Appraisals</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Staff review cycles.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-primary" onClick={openCreateModal} style={{ background: 'var(--c-brand)', color: '#fff', border: 'none', padding: '9px 16px', borderRadius: 8, fontWeight: 700 }}>
            <i className="fa-solid fa-plus me-1"></i> New Appraisal
          </button>
          <Link to="/unilms/org/staff/directory" className="btn btn-outline" style={{ padding: '9px 16px', borderRadius: 8, fontWeight: 700, textDecoration: 'none' }}>
            Staff Directory
          </Link>
        </div>
      </div>

      <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)', marginBottom: 18, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <input type="text" placeholder="Search staff name, code, cycle..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ flex: 1, minWidth: 220, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-color)' }} />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-color)' }}>
          <option value="All">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Submitted">Submitted</option>
          <option value="Reviewed">Reviewed</option>
          <option value="Closed">Closed</option>
        </select>
      </div>

      <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)', overflowX: 'auto' }}>
        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
              <th style={{ padding: 12, fontSize: 12 }}>Staff Member</th>
              <th style={{ padding: 12, fontSize: 12 }}>Cycle</th>
              <th style={{ padding: 12, fontSize: 12 }}>Self / Reviewer</th>
              <th style={{ padding: 12, fontSize: 12 }}>Final Rating</th>
              <th style={{ padding: 12, fontSize: 12 }}>Status</th>
              <th style={{ padding: 12, fontSize: 12, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <TableSkeletonLoader columns={6} rows={5} />
            ) : paginatedItems.length > 0 ? (
              paginatedItems.map((a) => (
                <tr key={a.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: 12 }}>
                    <div style={{ fontWeight: 700 }}>{`${a.staff?.firstName || ''} ${a.staff?.lastName || ''}`.trim()}</div>
                    <div style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>{a.staff?.employeeCode} • {a.staff?.designation}</div>
                  </td>
                  <td style={{ padding: 12, fontWeight: 600 }}>{a.cycle}</td>
                  <td style={{ padding: 12 }}>{a.selfScore ?? '—'} / {a.reviewerScore ?? '—'}</td>
                  <td style={{ padding: 12 }}>{a.finalRating || '—'}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ padding: '3px 9px', borderRadius: 6, fontSize: 12, fontWeight: 700, background: a.status === 'Closed' ? '#E2E8F0' : '#EEF2FF', color: a.status === 'Closed' ? '#334155' : '#4338CA' }}>
                      {a.status}
                    </span>
                  </td>
                  <td style={{ padding: 12, textAlign: 'right', display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                    {a.status !== 'Closed' && (
                      <>
                        <button type="button" className="btn btn-outline" onClick={() => openEditModal(a)} style={{ padding: '4px 10px', fontSize: 12, borderRadius: 6 }}>
                          Edit
                        </button>
                        {NEXT_STATUS[a.status] && (
                          <button type="button" className="btn btn-primary" onClick={() => handleAdvanceStatus(a)} style={{ background: '#059669', color: '#fff', border: 'none', padding: '4px 10px', fontSize: 12, borderRadius: 6, fontWeight: 700 }}>
                            Move to {NEXT_STATUS[a.status]}
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr><td colSpan="6" style={{ textAlign: 'center', padding: 32, color: 'var(--c-text-muted)' }}>No staff appraisals recorded yet.</td></tr>
            )}
          </tbody>
        </table>
        <TablePagination currentPage={currentPage} totalItems={totalItems} pageSize={pageSize} onPageChange={setCurrentPage} onPageSizeChange={setPageSize} itemName="appraisals" />
      </div>

      {isModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <form noValidate onSubmit={handleSubmit} style={{ background: 'var(--c-surface)', borderRadius: 14, maxWidth: 520, width: '100%', padding: 24 }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 700 }}>{editingItem ? 'Edit Appraisal' : 'New Staff Appraisal'}</h3>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Staff Member *</label>
              <select disabled={Boolean(editingItem)} required value={formData.staffId} onChange={(e) => setFormData({ ...formData, staffId: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }}>
                <option value="">-- Select Staff Member --</option>
                {liveStaff.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Cycle *</label>
                <input disabled={Boolean(editingItem)} required value={formData.cycle} onChange={(e) => setFormData({ ...formData, cycle: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Self Score</label>
                <input type="number" step="0.1" min="0" max="10" value={formData.selfScore} onChange={(e) => setFormData({ ...formData, selfScore: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Reviewer Score</label>
                <input type="number" step="0.1" min="0" max="10" value={formData.reviewerScore} onChange={(e) => setFormData({ ...formData, reviewerScore: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
              </div>
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Final Rating</label>
              <input value={formData.finalRating} onChange={(e) => setFormData({ ...formData, finalRating: e.target.value })} placeholder="e.g., Exceeds Expectations" style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Strengths</label>
              <textarea rows={2} value={formData.strengths} onChange={(e) => setFormData({ ...formData, strengths: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Areas for Improvement</label>
              <textarea rows={2} value={formData.improvements} onChange={(e) => setFormData({ ...formData, improvements: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" style={{ background: 'var(--c-brand)', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 8, fontWeight: 700 }}>Save</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

export default OrgHrAppraisalsIndex;

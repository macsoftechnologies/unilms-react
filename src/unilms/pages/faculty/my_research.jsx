import React, { useState, useEffect, useCallback } from 'react';
import { TableSkeletonLoader, IndianDateInput } from '../../components';
import { researchService } from '../../services/research.service';
import { formatDate, getCurrentAcademicYear } from '../../utils/date';

const RESEARCH_TYPES = [
  'JOURNAL',
  'CONFERENCE',
  'BOOK',
  'CHAPTER',
  'PATENT_FILED',
  'PATENT_GRANTED',
  'FUNDED_PROJECT',
  'CONSULTANCY',
  'PHD_GUIDED',
  'AWARD',
  'FDP_ATTENDED',
  'FDP_ORGANISED',
];

const INDEXING_OPTIONS = [
  { id: 'SCOPUS', label: 'Scopus' },
  { id: 'WOS', label: 'Web of Science' },
  { id: 'UGC_CARE', label: 'UGC CARE' },
  { id: 'OTHER', label: 'Other Indexed' },
  { id: 'NONE', label: 'Non-Indexed / N/A' },
];

const FacultyMyResearch = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filterType, setFilterType] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    type: 'JOURNAL',
    title: '',
    venue: '',
    issnIsbn: '',
    indexing: 'SCOPUS',
    publishedOn: '',
    coAuthors: '',
    doiUrl: '',
    amount: '',
    agency: '',
    academicYear: getCurrentAcademicYear(),
  });
  const [saving, setSaving] = useState(false);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await researchService.getMyResearch({ type: filterType || undefined });
      setItems(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load research records.');
    } finally {
      setLoading(false);
    }
  }, [filterType]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      type: 'JOURNAL',
      title: '',
      venue: '',
      issnIsbn: '',
      indexing: 'SCOPUS',
      publishedOn: '',
      coAuthors: '',
      doiUrl: '',
      amount: '',
      agency: '',
      academicYear: getCurrentAcademicYear(),
    });
    setShowModal(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      type: r.type || 'JOURNAL',
      title: r.title || '',
      venue: r.venue || '',
      issnIsbn: r.issnIsbn || '',
      indexing: r.indexing || 'NONE',
      publishedOn: r.publishedOn ? String(r.publishedOn).slice(0, 10) : '',
      coAuthors: r.coAuthors || '',
      doiUrl: r.doiUrl || '',
      amount: r.amount ?? '',
      agency: r.agency || '',
      academicYear: r.academicYear || getCurrentAcademicYear(),
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        ...form,
        publishedOn: form.publishedOn || null,
        amount: form.amount === '' ? null : Number(form.amount),
      };
      if (editingId) {
        await researchService.updateMyResearch(editingId, payload);
        setSuccess('Research entry updated.');
      } else {
        await researchService.createMyResearch(payload);
        setSuccess('Research entry submitted for IQAC/HOD verification.');
      }
      setShowModal(false);
      await loadItems();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save research entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this research entry?')) return;
    setError('');
    setSuccess('');
    try {
      await researchService.deleteMyResearch(id);
      setSuccess('Research entry deleted.');
      await loadItems();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to delete entry.');
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">My Research &amp; Publications</h4>
          <p className="text-muted mb-0">
            Submit journal papers, conferences, patents, funded projects, and FDPs for IQAC verification.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <i className="fa-solid fa-plus me-2"></i> Add Research Output
        </button>
      </div>

      {error && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center mb-3">
          <span>{error}</span>
          <button type="button" className="btn-close" onClick={() => setError('')}></button>
        </div>
      )}
      {success && (
        <div className="alert alert-success d-flex justify-content-between align-items-center mb-3">
          <span>{success}</span>
          <button type="button" className="btn-close" onClick={() => setSuccess('')}></button>
        </div>
      )}

      <div className="card border-0 shadow-sm p-3 mb-4">
        <div className="row g-2">
          <div className="col-md-4">
            <select
              className="form-select"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="">All Output Types</option>
              {RESEARCH_TYPES.map((t) => (
                <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Title &amp; Venue</th>
                <th>Type</th>
                <th>Indexing</th>
                <th>Published / AY</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={4} />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted">
                    No research outputs recorded yet.
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="fw-semibold">{r.title}</div>
                      <div className="small text-muted">
                        {r.venue || '—'}
                        {r.issnIsbn ? ` • ISSN/ISBN: ${r.issnIsbn}` : ''}
                        {r.amount ? ` • ₹${Number(r.amount).toLocaleString('en-IN')}` : ''}
                      </div>
                      {r.remarks && (
                        <div className="small text-danger mt-1">Reviewer note: {r.remarks}</div>
                      )}
                    </td>
                    <td><span className="badge bg-info-subtle text-info">{r.type.replace(/_/g, ' ')}</span></td>
                    <td className="small">{r.indexing}</td>
                    <td className="small">
                      <div>{r.publishedOn ? formatDate(r.publishedOn) : '—'}</div>
                      <div className="text-muted">AY {r.academicYear}</div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          r.status === 'VERIFIED'
                            ? 'bg-success-subtle text-success'
                            : r.status === 'REJECTED'
                            ? 'bg-danger-subtle text-danger'
                            : 'bg-warning-subtle text-warning'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td>
                      {r.status !== 'VERIFIED' && (
                        <div className="d-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => openEdit(r)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => handleDelete(r.id)}
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <form className="modal-content" onSubmit={handleSave}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">{editingId ? 'Edit Research Entry' : 'Add Research Output'}</h5>
                <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
              </div>
              <div className="modal-body">
                <div className="row g-3 mb-3">
                  <div className="col-md-5">
                    <label className="form-label fw-semibold">Type *</label>
                    <select
                      className="form-select"
                      value={form.type}
                      onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                    >
                      {RESEARCH_TYPES.map((t) => (
                        <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Indexing</label>
                    <select
                      className="form-select"
                      value={form.indexing}
                      onChange={(e) => setForm((p) => ({ ...p, indexing: e.target.value }))}
                    >
                      {INDEXING_OPTIONS.map((i) => (
                        <option key={i.id} value={i.id}>{i.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold">Academic Year *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.academicYear}
                      onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold">Title *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    required
                  />
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Journal / Conference / Publisher</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.venue}
                      onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold">ISSN / ISBN / Patent No.</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.issnIsbn}
                      onChange={(e) => setForm((p) => ({ ...p, issnIsbn: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold">Published Date</label>
                    <IndianDateInput
                      value={form.publishedOn}
                      onChange={(val) => setForm((p) => ({ ...p, publishedOn: val }))}
                    />
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Co-Authors</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.coAuthors}
                      onChange={(e) => setForm((p) => ({ ...p, coAuthors: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">DOI / URL</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.doiUrl}
                      onChange={(e) => setForm((p) => ({ ...p, doiUrl: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Funding Agency (if project/consultancy)</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.agency}
                      onChange={(e) => setForm((p) => ({ ...p, agency: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Grant / Consultancy Amount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      className="form-control"
                      value={form.amount}
                      onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save & Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FacultyMyResearch;

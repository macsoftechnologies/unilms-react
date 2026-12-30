import React, { useState, useEffect, useCallback } from 'react';
import { TableSkeletonLoader, TablePagination } from '../../../components';
import { researchService } from '../../../services/research.service';
import { academicsService } from '../../../services/academics.service';
import { formatDate } from '../../../utils/date';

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

const OrgResearchPage = () => {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [filterDept, setFilterDept] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Verify / Reject modal
  const [reviewItem, setReviewItem] = useState(null);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  useEffect(() => {
    academicsService.getDepartments()
      .then((res) => setDepartments(Array.isArray(res) ? res : (res?.items || [])))
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [listRes, sumRes] = await Promise.all([
        researchService.getAll({
          page,
          pageSize,
          departmentId: filterDept || undefined,
          type: filterType || undefined,
          status: filterStatus || undefined,
          search: search.trim() || undefined,
        }),
        researchService.getSummary(),
      ]);
      setItems(listRes?.items || []);
      setTotal(listRes?.total || 0);
      setSummary(sumRes || null);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load research records.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filterDept, filterType, filterStatus, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDecision = async (decision) => {
    if (!reviewItem) return;
    setReviewSaving(true);
    setError('');
    setSuccess('');
    try {
      await researchService.verify(reviewItem.id, decision, reviewRemarks);
      setSuccess(`Research entry marked as ${decision}.`);
      setReviewItem(null);
      setReviewRemarks('');
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Verification failed.');
    } finally {
      setReviewSaving(false);
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">Research &amp; Publications (IQAC Verification)</h4>
        <p className="text-muted mb-0">
          Review and verify faculty publications, patents, funded projects, and FDPs for NAAC/NIRF reporting.
        </p>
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

      {summary && (
        <div className="row g-3 mb-4">
          <div className="col-md-4">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Verified Outputs</div>
              <div className="fs-3 fw-bold text-success mt-1">{summary.verifiedCount}</div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Pending Verification</div>
              <div className="fs-3 fw-bold text-warning mt-1">{summary.pendingCount}</div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Verified Grant / Consultancy</div>
              <div className="fs-3 fw-bold text-primary mt-1">
                ₹{Number(summary.totalFundingAmount || 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="card border-0 shadow-sm p-3 mb-4">
        <div className="row g-2">
          <div className="col-md-3">
            <input
              type="text"
              className="form-control"
              placeholder="Search title, venue, faculty..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={filterDept}
              onChange={(e) => { setFilterDept(e.target.value); setPage(1); }}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={filterType}
              onChange={(e) => { setFilterType(e.target.value); setPage(1); }}
            >
              <option value="">All Output Types</option>
              {RESEARCH_TYPES.map((t) => (
                <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}
            >
              <option value="">All Statuses</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Faculty</th>
                <th>Title &amp; Details</th>
                <th>Type / Indexing</th>
                <th>Published / AY</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={5} />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted">
                    No research outputs match the selected filters.
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="fw-semibold">{r.facultyName}</div>
                      <div className="small text-muted">{r.staff?.department?.name || '—'}</div>
                    </td>
                    <td>
                      <div className="fw-semibold">{r.title}</div>
                      <div className="small text-muted">
                        {r.venue || '—'}
                        {r.issnIsbn ? ` • ${r.issnIsbn}` : ''}
                        {r.amount ? ` • ₹${Number(r.amount).toLocaleString('en-IN')}` : ''}
                      </div>
                    </td>
                    <td>
                      <span className="badge bg-info-subtle text-info me-1">{r.type.replace(/_/g, ' ')}</span>
                      <div className="small text-muted mt-1">{r.indexing}</div>
                    </td>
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
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => {
                          setReviewItem(r);
                          setReviewRemarks(r.remarks || '');
                        }}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-3 border-top">
          <TablePagination
            currentPage={page}
            pageSize={pageSize}
            totalItems={total}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
            itemName="entries"
          />
        </div>
      </div>

      {reviewItem && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Verify Research Output</h5>
                <button type="button" className="btn-close" onClick={() => setReviewItem(null)}></button>
              </div>
              <div className="modal-body">
                <div className="fw-semibold mb-1">{reviewItem.title}</div>
                <div className="small text-muted mb-3">
                  By {reviewItem.facultyName} &bull; {reviewItem.type.replace(/_/g, ' ')} &bull; {reviewItem.indexing}
                </div>
                <label className="form-label fw-semibold">IQAC / HOD Remarks</label>
                <textarea
                  rows={3}
                  className="form-control"
                  placeholder="Optional verification note or rejection reason..."
                  value={reviewRemarks}
                  onChange={(e) => setReviewRemarks(e.target.value)}
                />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setReviewItem(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={reviewSaving}
                  onClick={() => handleDecision('REJECTED')}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={reviewSaving}
                  onClick={() => handleDecision('VERIFIED')}
                >
                  Verify &amp; Approve
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgResearchPage;

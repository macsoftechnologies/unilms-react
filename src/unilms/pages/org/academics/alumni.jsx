import React, { useState, useEffect, useCallback } from 'react';
import { TableSkeletonLoader, TablePagination, IndianDateInput } from '../../../components';
import { alumniService } from '../../../services/alumni.service';
import { academicsService } from '../../../services/academics.service';
import apiClient from '../../../services/api';
import { formatDate } from '../../../utils/date';

const ALUMNI_STATUSES = [
  { id: 'EMPLOYED', label: 'Employed' },
  { id: 'HIGHER_STUDIES', label: 'Higher Studies' },
  { id: 'ENTREPRENEUR', label: 'Entrepreneur' },
  { id: 'OTHER', label: 'Other' },
  { id: 'UNKNOWN', label: 'Not Updated' },
];

const CONTRIB_TYPES = [
  { id: 'MONETARY', label: 'Monetary' },
  { id: 'IN_KIND', label: 'In-Kind' },
  { id: 'LECTURE', label: 'Guest Lecture' },
  { id: 'MENTORING', label: 'Mentoring' },
];

const OrgAlumniPage = () => {
  const [activeTab, setActiveTab] = useState('directory'); // 'directory' | 'contributions'
  const [alumni, setAlumni] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [progression, setProgression] = useState(null);
  const [programs, setPrograms] = useState([]);

  const [passingYear, setPassingYear] = useState('');
  const [programId, setProgramId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Add contribution modal
  const [showContribModal, setShowContribModal] = useState(false);
  const [showAddAlumniModal, setShowAddAlumniModal] = useState(false);
  const [savingAlumni, setSavingAlumni] = useState(false);
  const [alumniForm, setAlumniForm] = useState({
    fullName: '',
    rollNumber: '',
    email: '',
    phone: '',
    programId: '',
    passingYear: new Date().getFullYear(),
    status: 'EMPLOYED',
    organisation: '',
    roleTitle: '',
    city: '',
  });
  const [contribForm, setContribForm] = useState({
    alumniId: '',
    date: new Date().toISOString().slice(0, 10),
    type: 'MONETARY',
    amount: '',
    description: '',
  });
  const [savingContrib, setSavingContrib] = useState(false);

  useEffect(() => {
    academicsService.getPrograms()
      .then((res) => setPrograms(Array.isArray(res) ? res : (res?.items || [])))
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [listRes, progRes, contribRes] = await Promise.all([
        alumniService.getAll({
          page,
          pageSize,
          passingYear: passingYear || undefined,
          programId: programId || undefined,
          status: statusFilter || undefined,
          search: search.trim() || undefined,
        }),
        alumniService.getProgression(passingYear || undefined),
        alumniService.getContributions(),
      ]);
      setAlumni(listRes?.items || []);
      setTotal(listRes?.total || 0);
      setProgression(progRes || null);
      setContributions(Array.isArray(contribRes) ? contribRes : []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load alumni data.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, passingYear, programId, statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveContribution = async (e) => {
    e.preventDefault();
    setSavingContrib(true);
    setError('');
    setSuccess('');
    try {
      await alumniService.createContribution({
        ...contribForm,
        amount: contribForm.amount === '' ? undefined : Number(contribForm.amount),
      });
      setSuccess('Alumni contribution recorded.');
      setShowContribModal(false);
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to record contribution.');
    } finally {
      setSavingContrib(false);
    }
  };

  const handleDeleteContribution = async (id) => {
    setError('');
    setSuccess('');
    try {
      await alumniService.deleteContribution(id);
      setSuccess('Contribution deleted.');
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to delete contribution.');
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Alumni Directory &amp; Progression</h4>
          <p className="text-muted mb-0">
            Track graduated batches, career/higher-study progression rates, and alumni contributions for NAAC/NIRF.
          </p>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-primary"
            onClick={() => setShowAddAlumniModal(true)}
          >
            <i className="fa-solid fa-user-plus me-2"></i> Add Alumnus
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={alumni.length === 0}
            onClick={() => {
              setContribForm({
                alumniId: alumni[0]?.id || '',
                date: new Date().toISOString().slice(0, 10),
                type: 'MONETARY',
                amount: '',
                description: '',
              });
              setShowContribModal(true);
            }}
          >
            <i className="fa-solid fa-hand-holding-heart me-2"></i> Record Contribution
          </button>
        </div>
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

      {progression && (
        <div className="row g-3 mb-4">
          <div className="col-md-3">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Total Alumni</div>
              <div className="fs-3 fw-bold mt-1">{progression.totalAlumni}</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Employed</div>
              <div className="fs-3 fw-bold text-success mt-1">{progression.employedPct}%</div>
              <div className="small text-muted">{progression.counts?.EMPLOYED || 0} alumni</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Higher Studies</div>
              <div className="fs-3 fw-bold text-primary mt-1">{progression.higherStudiesPct}%</div>
              <div className="small text-muted">{progression.counts?.HIGHER_STUDIES || 0} alumni</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Monetary Contributions</div>
              <div className="fs-3 fw-bold text-info mt-1">
                ₹{Number(progression.totalMonetaryContribution || 0).toLocaleString('en-IN')}
              </div>
              <div className="small text-muted">{progression.contributionCount} record(s)</div>
            </div>
          </div>
        </div>
      )}

      <ul className="nav nav-pills mb-3 gap-2">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'directory' ? 'active' : 'bg-white border'}`}
            onClick={() => setActiveTab('directory')}
          >
            Alumni Directory ({total})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'contributions' ? 'active' : 'bg-white border'}`}
            onClick={() => setActiveTab('contributions')}
          >
            Contributions ({contributions.length})
          </button>
        </li>
      </ul>

      {activeTab === 'directory' ? (
        <>
          <div className="card border-0 shadow-sm p-3 mb-4">
            <div className="row g-2">
              <div className="col-md-3">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search name, roll no, company..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                />
              </div>
              <div className="col-md-3">
                <input
                  type="number"
                  className="form-control"
                  placeholder="Passing Year (e.g. 2026)"
                  value={passingYear}
                  onChange={(e) => { setPassingYear(e.target.value); setPage(1); }}
                />
              </div>
              <div className="col-md-3">
                <select
                  className="form-select"
                  value={programId}
                  onChange={(e) => { setProgramId(e.target.value); setPage(1); }}
                >
                  <option value="">All Programs</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <select
                  className="form-select"
                  value={statusFilter}
                  onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                >
                  <option value="">All Progression Statuses</option>
                  {ALUMNI_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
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
                    <th>Alumnus</th>
                    <th>Program &amp; Passing Year</th>
                    <th>Status</th>
                    <th>Organisation &amp; Role</th>
                    <th>City</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={5} rows={5} />
                  ) : alumni.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-muted">
                        No alumni records found. Graduating a batch in Semester Promotion creates alumni automatically.
                      </td>
                    </tr>
                  ) : (
                    alumni.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <div className="fw-semibold">{a.name}</div>
                          <div className="small text-muted">{a.rollNumber} {a.email ? `• ${a.email}` : ''}</div>
                        </td>
                        <td>
                          <div>{a.program?.code || a.program?.name || '—'}</div>
                          <div className="small text-muted">Class of {a.passingYear}</div>
                        </td>
                        <td>
                          <span className="badge bg-primary-subtle text-primary">{a.status}</span>
                        </td>
                        <td>
                          <div className="fw-semibold">{a.organisation || '—'}</div>
                          <div className="small text-muted">{a.role || ''}</div>
                        </td>
                        <td className="small">{a.city || '—'}</td>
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
                itemName="alumni"
              />
            </div>
          </div>
        </>
      ) : (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Date</th>
                  <th>Alumnus</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Description</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {contributions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      No alumni contributions recorded yet.
                    </td>
                  </tr>
                ) : (
                  contributions.map((c) => (
                    <tr key={c.id}>
                      <td className="small fw-semibold">{formatDate(c.date)}</td>
                      <td>
                        <div className="fw-semibold">{c.alumniName}</div>
                        <div className="small text-muted">{c.rollNumber} &bull; Class of {c.passingYear}</div>
                      </td>
                      <td><span className="badge bg-info-subtle text-info">{c.type}</span></td>
                      <td className="fw-semibold">
                        {c.amount !== null ? `₹${Number(c.amount).toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="small">{c.description || '—'}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDeleteContribution(c.id)}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAddAlumniModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog">
            <form
              className="modal-content"
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingAlumni(true);
                setError('');
                try {
                  await apiClient.post('/alumni', alumniForm);
                  setShowAddAlumniModal(false);
                  setAlumniForm({ fullName: '', rollNumber: '', email: '', phone: '', programId: '', passingYear: new Date().getFullYear(), status: 'EMPLOYED', organisation: '', roleTitle: '', city: '' });
                  setSuccess('Alumni record added.');
                  if (typeof loadData === 'function') loadData();
                } catch (err) {
                  setError(err?.response?.data?.message || err.message || 'Failed to add alumnus.');
                } finally {
                  setSavingAlumni(false);
                }
              }}
            >
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Add Alumni Record</h5>
                <button type="button" className="btn-close" onClick={() => setShowAddAlumniModal(false)}></button>
              </div>
              <div className="modal-body d-grid gap-2">
                <input required className="form-control" placeholder="Full Name *" value={alumniForm.fullName} onChange={(e) => setAlumniForm((p) => ({ ...p, fullName: e.target.value }))} />
                <div className="row g-2">
                  <div className="col-6"><input className="form-control" placeholder="Roll Number" value={alumniForm.rollNumber} onChange={(e) => setAlumniForm((p) => ({ ...p, rollNumber: e.target.value }))} /></div>
                  <div className="col-6"><input required type="number" className="form-control" placeholder="Passing Year *" value={alumniForm.passingYear} onChange={(e) => setAlumniForm((p) => ({ ...p, passingYear: Number(e.target.value) }))} /></div>
                </div>
                <div className="row g-2">
                  <div className="col-6"><input type="email" className="form-control" placeholder="Email" value={alumniForm.email} onChange={(e) => setAlumniForm((p) => ({ ...p, email: e.target.value }))} /></div>
                  <div className="col-6"><input className="form-control" placeholder="Phone" value={alumniForm.phone} onChange={(e) => setAlumniForm((p) => ({ ...p, phone: e.target.value }))} /></div>
                </div>
                <select className="form-select" value={alumniForm.programId} onChange={(e) => setAlumniForm((p) => ({ ...p, programId: e.target.value }))}>
                  <option value="">-- Program (Optional) --</option>
                  {programs.map((pr) => <option key={pr.id} value={pr.id}>{pr.code} — {pr.name}</option>)}
                </select>
                <select className="form-select" value={alumniForm.status} onChange={(e) => setAlumniForm((p) => ({ ...p, status: e.target.value }))}>
                  {ALUMNI_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
                <div className="row g-2">
                  <div className="col-6"><input className="form-control" placeholder="Organisation / University" value={alumniForm.organisation} onChange={(e) => setAlumniForm((p) => ({ ...p, organisation: e.target.value }))} /></div>
                  <div className="col-6"><input className="form-control" placeholder="Role / Degree" value={alumniForm.roleTitle} onChange={(e) => setAlumniForm((p) => ({ ...p, roleTitle: e.target.value }))} /></div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setShowAddAlumniModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingAlumni}>{savingAlumni ? 'Saving...' : 'Save Alumnus'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showContribModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog">
            <form className="modal-content" onSubmit={handleSaveContribution}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Record Alumni Contribution</h5>
                <button type="button" className="btn-close" onClick={() => setShowContribModal(false)}></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label fw-semibold">Alumnus *</label>
                  <select
                    className="form-select"
                    value={contribForm.alumniId}
                    onChange={(e) => setContribForm((p) => ({ ...p, alumniId: e.target.value }))}
                    required
                  >
                    <option value="">Select Alumnus...</option>
                    {alumni.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.rollNumber} • {a.passingYear})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Date *</label>
                    <IndianDateInput
                      value={contribForm.date}
                      onChange={(val) => setContribForm((p) => ({ ...p, date: val }))}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Type *</label>
                    <select
                      className="form-select"
                      value={contribForm.type}
                      onChange={(e) => setContribForm((p) => ({ ...p, type: e.target.value }))}
                    >
                      {CONTRIB_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Amount (₹, if applicable)</label>
                  <input
                    type="number"
                    min="0"
                    className="form-control"
                    value={contribForm.amount}
                    onChange={(e) => setContribForm((p) => ({ ...p, amount: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label fw-semibold">Description</label>
                  <textarea
                    rows={3}
                    className="form-control"
                    value={contribForm.description}
                    onChange={(e) => setContribForm((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setShowContribModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingContrib}>
                  {savingContrib ? 'Saving...' : 'Save Contribution'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgAlumniPage;

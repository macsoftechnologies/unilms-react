import React, { useState, useEffect, useCallback } from 'react';
import { dpdpService } from '../../../services/dpdp.service';
import { formatDate } from '../../../utils/date';

const OrgDpdpConsole = () => {
  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'notices' | 'retention' | 'breaches'
  const [requests, setRequests] = useState([]);
  const [notices, setNotices] = useState([]);
  const [dpoContact, setDpoContact] = useState({ name: '', email: '', phone: '' });
  const [rules, setRules] = useState([]);
  const [breaches, setBreaches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [noticeForm, setNoticeForm] = useState({ version: '1.0', title: 'Institutional Privacy Notice', body: '' });
  const [breachForm, setBreachForm] = useState({ description: '', actions: '', peopleAffected: 0 });
  const [showBreachModal, setShowBreachModal] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reqRes, notRes, dpoRes, retRes, brRes] = await Promise.all([
        dpdpService.listAllRequests(),
        dpdpService.listNotices(),
        dpdpService.getDpoContact(),
        dpdpService.getRetentionRules(),
        dpdpService.listBreaches(),
      ]);
      setRequests(Array.isArray(reqRes) ? reqRes : []);
      setNotices(Array.isArray(notRes) ? notRes : []);
      setDpoContact(dpoRes || { name: '', email: '', phone: '' });
      setRules(Array.isArray(retRes) ? retRes : []);
      setBreaches(Array.isArray(brRes) ? brRes : []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load DPDP console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleProcessRequest = async (id, status, type) => {
    setError('');
    setSuccess('');
    try {
      const res = await dpdpService.processRequest(id, { status });
      if (type === 'ACCESS' && res?.accessBundle) {
        const blob = new Blob([JSON.stringify(res.accessBundle, null, 2)], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `dpdp-access-${id.slice(0, 8)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      }
      setSuccess(`Request updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to process request.');
    }
  };

  const handleCreateNotice = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await dpdpService.createNotice(noticeForm);
      setSuccess(`Published Privacy Notice v${noticeForm.version}.`);
      setNoticeForm({ version: '', title: '', body: '' });
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to publish privacy notice.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDpo = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await dpdpService.updateDpoContact(dpoContact);
      setSuccess('DPO contact saved.');
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save DPO contact.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRules = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await dpdpService.updateRetentionRules(rules);
      setSuccess('Retention rules saved.');
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save retention rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunRetention = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await dpdpService.runRetention();
      setSuccess(`Retention sweep completed: ${JSON.stringify(res?.summary || {})}`);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Retention run failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBreach = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await dpdpService.createBreach(breachForm);
      setSuccess('Breach incident logged.');
      setShowBreachModal(false);
      setBreachForm({ description: '', actions: '', peopleAffected: 0 });
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to log breach incident.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">Data Protection &amp; DPDP Console</h4>
        <p className="text-muted mb-0">
          Manage privacy notices, DPO contact, data principal requests, retention schedules, and breach incidents.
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

      <ul className="nav nav-pills mb-3 gap-2">
        <li className="nav-item">
          <button type="button" className={`nav-link ${activeTab === 'requests' ? 'active' : 'bg-white border'}`} onClick={() => setActiveTab('requests')}>
            Data Requests ({requests.length})
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link ${activeTab === 'notices' ? 'active' : 'bg-white border'}`} onClick={() => setActiveTab('notices')}>
            Privacy Notice &amp; DPO
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link ${activeTab === 'retention' ? 'active' : 'bg-white border'}`} onClick={() => setActiveTab('retention')}>
            Retention Rules
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link ${activeTab === 'breaches' ? 'active' : 'bg-white border'}`} onClick={() => setActiveTab('breaches')}>
            Breach Register ({breaches.length})
          </button>
        </li>
      </ul>

      {loading ? (
        <div className="card border-0 shadow-sm p-4 text-center text-muted">Loading DPDP workspace...</div>
      ) : activeTab === 'requests' ? (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Requester</th>
                  <th>Type</th>
                  <th>Details</th>
                  <th>Due By</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">No data principal requests submitted yet.</td>
                  </tr>
                ) : (
                  requests.map((r) => (
                    <tr key={r.id}>
                      <td className="small fw-semibold">{r.requesterType}</td>
                      <td><span className="badge bg-info-subtle text-info">{r.type}</span></td>
                      <td className="small">{r.details || '—'}{r.resolution ? <div className="text-success">{r.resolution}</div> : null}</td>
                      <td className="small">{formatDate(r.dueBy)}</td>
                      <td>
                        <span className={`badge ${r.status === 'DONE' ? 'bg-success-subtle text-success' : r.status === 'REJECTED' ? 'bg-danger-subtle text-danger' : 'bg-warning-subtle text-warning'}`}>
                          {r.status}
                        </span>
                      </td>
                      <td>
                        {r.status !== 'DONE' && r.status !== 'REJECTED' && (
                          <div className="d-flex gap-1">
                            <button type="button" className="btn btn-sm btn-success" onClick={() => handleProcessRequest(r.id, 'DONE', r.type)}>
                              {r.type === 'ACCESS' ? 'Generate & Complete' : r.type === 'ERASURE' ? 'Anonymise & Complete' : 'Mark Done'}
                            </button>
                            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleProcessRequest(r.id, 'REJECTED', r.type)}>
                              Reject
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
      ) : activeTab === 'notices' ? (
        <div className="row g-4">
          <div className="col-lg-7">
            <form className="card border-0 shadow-sm p-4 mb-4" onSubmit={handleCreateNotice}>
              <h6 className="fw-bold mb-3">Publish New Privacy Notice Version</h6>
              <div className="row g-3 mb-3">
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Version *</label>
                  <input type="text" className="form-control" value={noticeForm.version} onChange={(e) => setNoticeForm((p) => ({ ...p, version: e.target.value }))} required />
                </div>
                <div className="col-md-8">
                  <label className="form-label small fw-semibold">Title *</label>
                  <input type="text" className="form-control" value={noticeForm.title} onChange={(e) => setNoticeForm((p) => ({ ...p, title: e.target.value }))} required />
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Notice Text *</label>
                <textarea rows={5} className="form-control" value={noticeForm.body} onChange={(e) => setNoticeForm((p) => ({ ...p, body: e.target.value }))} required />
              </div>
              <button type="submit" className="btn btn-primary" disabled={saving}>Publish Notice</button>
            </form>

            <div className="card border-0 shadow-sm p-4">
              <h6 className="fw-bold mb-3">Notice History</h6>
              {notices.length === 0 ? (
                <p className="small text-muted mb-0">No notices published yet.</p>
              ) : (
                notices.map((n) => (
                  <div key={n.id} className="border rounded p-2 mb-2">
                    <div className="d-flex justify-content-between">
                      <span className="fw-semibold">v{n.version} — {n.title}</span>
                      <span className={`badge ${n.active ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'}`}>
                        {n.active ? 'Active' : 'Archived'}
                      </span>
                    </div>
                    <div className="small text-muted">{formatDate(n.effectiveFrom)}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="col-lg-5">
            <form className="card border-0 shadow-sm p-4" onSubmit={handleSaveDpo}>
              <h6 className="fw-bold mb-3">Data Protection Officer (DPO) Contact</h6>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Name</label>
                <input type="text" className="form-control" value={dpoContact.name || ''} onChange={(e) => setDpoContact((p) => ({ ...p, name: e.target.value }))} />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Email</label>
                <input type="email" className="form-control" value={dpoContact.email || ''} onChange={(e) => setDpoContact((p) => ({ ...p, email: e.target.value }))} />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Phone</label>
                <input type="text" className="form-control" value={dpoContact.phone || ''} onChange={(e) => setDpoContact((p) => ({ ...p, phone: e.target.value }))} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={saving}>Save DPO Contact</button>
            </form>
          </div>
        </div>
      ) : activeTab === 'retention' ? (
        <div className="card border-0 shadow-sm p-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="fw-bold mb-0">Data Retention Schedule</h6>
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-outline-warning btn-sm" onClick={handleRunRetention} disabled={saving}>
                Run Retention Sweep Now
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveRules} disabled={saving}>
                Save Rules
              </button>
            </div>
          </div>
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr>
                  <th>Data Type</th>
                  <th>Keep (Months)</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r, idx) => (
                  <tr key={r.dataType}>
                    <td className="fw-semibold">{r.dataType}</td>
                    <td style={{ width: '160px' }}>
                      <input
                        type="number"
                        min="1"
                        className="form-control form-control-sm"
                        value={r.keepMonths}
                        onChange={(e) =>
                          setRules((prev) => prev.map((row, i) => (i === idx ? { ...row, keepMonths: Number(e.target.value) || 1 } : row)))
                        }
                      />
                    </td>
                    <td style={{ width: '180px' }}>
                      <select
                        className="form-select form-select-sm"
                        value={r.action}
                        onChange={(e) =>
                          setRules((prev) => prev.map((row, i) => (i === idx ? { ...row, action: e.target.value } : row)))
                        }
                      >
                        <option value="ANONYMISE">ANONYMISE</option>
                        <option value="DELETE">DELETE</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm p-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="fw-bold mb-0">Breach Incidents Register</h6>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowBreachModal(true)}>
              Log Breach Incident
            </button>
          </div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Detected</th>
                  <th>Description</th>
                  <th>People Affected</th>
                  <th>Actions Taken</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {breaches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-4 text-muted">No breach incidents logged.</td>
                  </tr>
                ) : (
                  breaches.map((b) => (
                    <tr key={b.id}>
                      <td className="small">{formatDate(b.detectedAt)}</td>
                      <td className="small">{b.description}</td>
                      <td>{b.peopleAffected}</td>
                      <td className="small">{b.actions}</td>
                      <td><span className="badge bg-warning-subtle text-warning">{b.status}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showBreachModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog">
            <form className="modal-content" onSubmit={handleCreateBreach}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Log Data Breach Incident</h5>
                <button type="button" className="btn-close" onClick={() => setShowBreachModal(false)}></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Description *</label>
                  <textarea rows={3} className="form-control" value={breachForm.description} onChange={(e) => setBreachForm((p) => ({ ...p, description: e.target.value }))} required />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">People Affected</label>
                  <input type="number" min="0" className="form-control" value={breachForm.peopleAffected} onChange={(e) => setBreachForm((p) => ({ ...p, peopleAffected: Number(e.target.value) || 0 }))} />
                </div>
                <div>
                  <label className="form-label small fw-semibold">Containment &amp; Remediation Actions *</label>
                  <textarea rows={3} className="form-control" value={breachForm.actions} onChange={(e) => setBreachForm((p) => ({ ...p, actions: e.target.value }))} required />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setShowBreachModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>Save Incident</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgDpdpConsole;

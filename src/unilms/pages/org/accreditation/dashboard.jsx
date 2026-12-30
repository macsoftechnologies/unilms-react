import React, { useState, useEffect, useCallback } from 'react';
import { accreditationService } from '../../../services/accreditation.service';
import { getCurrentAcademicYear } from '../../../utils/date';
import academicsService from '../../../services/academics.service';
import TeachingMethodsTile from '../../../components/TeachingMethodsTile';

/** Value shown for an auto figure: the number, or the reason there is none. */
const displayValue = (valObj, unit) => {
  if (!valObj || valObj.value === undefined) return null;
  if (valObj.value === null) return valObj.note || 'Not enough data';
  return `${valObj.value} ${unit || valObj.unit || ''}`.trim();
};

const OrgAccreditationDashboard = () => {
  const [frameworks, setFrameworks] = useState([]);
  const [selectedFrameworkId, setSelectedFrameworkId] = useState('');
  const [academicYear, setAcademicYear] = useState(getCurrentAcademicYear());
  const [dashboard, setDashboard] = useState(null);
  const [metrics, setMetrics] = useState([]);
  const [selectedCriterion, setSelectedCriterion] = useState('');
  const [activeMetric, setActiveMetric] = useState(null);

  const [evidenceForm, setEvidenceForm] = useState({
    manualValue: '',
    narrative: '',
    status: 'DRAFT',
    comments: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [academicYears, setAcademicYears] = useState([]);
  useEffect(() => {
    academicsService.getAcademicYears()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        setAcademicYears(list);
        const active = list.find((y) => String(y.status || '').toLowerCase() === 'active');
        if (active) setAcademicYear(active.name);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    accreditationService.listFrameworks()
      .then((res) => {
        const list = Array.isArray(res) ? res : [];
        setFrameworks(list);
        if (list.length > 0) setSelectedFrameworkId(list[0].id);
      })
      .catch((err) => setError(err?.response?.data?.message || err.message || 'Failed to load frameworks.'));
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!selectedFrameworkId) return;
    setLoading(true);
    setError('');
    try {
      const [dashRes, metRes] = await Promise.all([
        accreditationService.getDashboard(selectedFrameworkId, academicYear),
        accreditationService.getMetrics(selectedFrameworkId, academicYear, selectedCriterion),
      ]);
      setDashboard(dashRes);
      setMetrics(Array.isArray(metRes) ? metRes : []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load accreditation workspace.');
    } finally {
      setLoading(false);
    }
  }, [selectedFrameworkId, academicYear, selectedCriterion]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const openMetricPanel = (m) => {
    setActiveMetric(m);
    const valObj = m.evidence?.value;
    setEvidenceForm({
      manualValue: valObj?.value !== undefined && valObj?.value !== null ? String(valObj.value) : '',
      narrative: m.evidence?.narrative || '',
      status: m.evidence?.status || 'DRAFT',
      comments: m.evidence?.comments || '',
    });
  };

  const handleRefreshAuto = async (metricId) => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await accreditationService.refreshMetric(metricId, academicYear);
      setSuccess(res?.computed?.value === null
        ? (res?.computed?.note || 'Not enough data to compute this figure.')
        : `Computed live value: ${res?.computed?.value} ${res?.computed?.unit || ''}${res?.computed?.note ? ` — ${res.computed.note}` : ''}`);
      await loadWorkspace();
      if (activeMetric && activeMetric.id === metricId) {
        setActiveMetric((prev) => ({ ...prev, evidence: res.evidence }));
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        (!err?.response ? 'The server did not answer this refresh. Check that the backend is running and try again.' : '') ||
        err.message || 'Failed to refresh metric.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEvidence = async (e) => {
    e.preventDefault();
    if (!activeMetric) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        academicYear,
        narrative: evidenceForm.narrative,
        status: evidenceForm.status,
        comments: evidenceForm.comments,
      };
      if (!activeMetric.source.startsWith('AUTO:')) {
        payload.value = { value: evidenceForm.manualValue, unit: activeMetric.unit || '' };
      }
      await accreditationService.saveEvidence(activeMetric.id, payload);
      setSuccess(`Saved evidence for ${activeMetric.code}.`);
      setActiveMetric(null);
      await loadWorkspace();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save evidence.');
    } finally {
      setSaving(false);
    }
  };

  const selectedFw = frameworks.find((f) => f.id === selectedFrameworkId);
  const fwCode = String(selectedFw?.code || 'NAAC').toLowerCase();

  return (
    <div style={{ paddingBottom: '40px' }}>
      {/* NAAC 2.3.1: student-centric methods come from the Teaching Methods Report. */}
      <TeachingMethodsTile mode="college" />
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Accreditation &amp; IQAC (NAAC / NBA / NIRF)</h4>
          <p className="text-muted mb-0">
            Track criterion progress, compute live institutional metrics from ERP data, and export compliance workbooks.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            onClick={() => accreditationService.downloadExport('naac', academicYear, 'xlsx')}
          >
            <i className="fa-solid fa-file-excel me-1"></i> NAAC (.xlsx)
          </button>
          <button
            type="button"
            className="btn btn-outline-danger btn-sm"
            onClick={() => accreditationService.downloadExport('naac', academicYear, 'pdf')}
          >
            <i className="fa-solid fa-file-pdf me-1"></i> NAAC (.pdf)
          </button>
          <button
            type="button"
            className="btn btn-outline-success btn-sm"
            onClick={() => accreditationService.downloadExport('nba', academicYear, 'xlsx')}
          >
            NBA SAR (.xlsx)
          </button>
          <button
            type="button"
            className="btn btn-outline-dark btn-sm"
            onClick={() => accreditationService.downloadExport('nirf', academicYear, 'xlsx')}
          >
            NIRF (.xlsx)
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

      {/* Framework & Year Bar */}
      <div className="card border-0 shadow-sm p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-5">
            <label className="form-label small fw-semibold">Accreditation Framework</label>
            <select
              className="form-select"
              value={selectedFrameworkId}
              onChange={(e) => { setSelectedFrameworkId(e.target.value); setSelectedCriterion(''); }}
            >
              {frameworks.map((f) => (
                <option key={f.id} value={f.id}>{f.name} ({f._count?.metrics || 0} metrics)</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Academic Year</label>
            <select
              className="form-select"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
            >
              {academicYears.length === 0 && <option value={academicYear}>{academicYear}</option>}
              {academicYears.map((y) => (
                <option key={y.id} value={y.name}>{y.name}{String(y.status || '').toLowerCase() === 'active' ? ' (current)' : ''}</option>
              ))}
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Filter by Criterion</label>
            <select
              className="form-select"
              value={selectedCriterion}
              onChange={(e) => setSelectedCriterion(e.target.value)}
            >
              <option value="">All Criteria</option>
              {(dashboard?.criteria || []).map((c) => (
                <option key={c.criterion} value={c.criterion}>{c.criterion}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Criterion Progress Cards */}
      {dashboard?.criteria && dashboard.criteria.length > 0 && (
        <div className="row g-3 mb-4">
          {dashboard.criteria.map((c) => {
            const pct = c.total > 0 ? Math.round((c.final / c.total) * 100) : 0;
            return (
              <div key={c.criterion} className="col-md-4">
                <div
                  className="card border-0 shadow-sm p-3 h-100"
                  style={{ cursor: 'pointer', borderLeft: selectedCriterion === c.criterion ? '4px solid #4F46E5' : undefined }}
                  onClick={() => setSelectedCriterion(selectedCriterion === c.criterion ? '' : c.criterion)}
                >
                  <div className="small fw-bold text-primary mb-1">{c.criterion}</div>
                  <div className="d-flex justify-content-between small text-muted mb-2">
                    <span>{c.final} / {c.total} Final</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="progress" style={{ height: '6px' }}>
                    <div className="progress-bar bg-success" style={{ width: `${pct}%` }}></div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Metrics Table */}
      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Code</th>
                <th>Metric</th>
                <th>Source</th>
                <th>Current Value</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="text-center py-4 text-muted">Loading {fwCode.toUpperCase()} metrics...</td></tr>
              ) : metrics.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-4 text-muted">No metrics found.</td></tr>
              ) : (
                metrics.map((m) => {
                  const ev = m.evidence;
                  const valObj = ev?.value;
                  const isAuto = m.source.startsWith('AUTO:');
                  return (
                    <tr key={m.id}>
                      <td className="fw-bold">{m.code}</td>
                      <td>
                        <div className="fw-semibold">{m.title}</div>
                        <div className="small text-muted">{m.criterion}</div>
                      </td>
                      <td>
                        <span className={`badge ${isAuto ? 'bg-info-subtle text-info' : 'bg-secondary-subtle text-secondary'}`}>
                          {isAuto ? 'AUTO (Live ERP)' : 'MANUAL'}
                        </span>
                      </td>
                      <td className="fw-bold">
                        {valObj?.value === undefined ? (
                          <span className="text-muted small">Not computed</span>
                        ) : valObj.value === null ? (
                          <span className="text-warning small fw-semibold">{valObj.note || 'Not enough data'}</span>
                        ) : (
                          `${valObj.value} ${m.unit || valObj.unit || ''}`
                        )}
                      </td>
                      <td>
                        <span className={`badge ${ev?.status === 'FINAL' ? 'bg-success-subtle text-success' : ev?.status === 'REVIEWED' ? 'bg-primary-subtle text-primary' : 'bg-warning-subtle text-warning'}`}>
                          {ev?.status || 'DRAFT'}
                        </span>
                      </td>
                      <td>
                        <div className="d-flex gap-1">
                          {isAuto && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-info"
                              disabled={saving}
                              onClick={() => handleRefreshAuto(m.id)}
                            >
                              <i className="fa-solid fa-rotate me-1"></i> Refresh
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => openMetricPanel(m)}
                          >
                            Evidence
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Metric Evidence Drawer / Modal */}
      {activeMetric && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <form className="modal-content" onSubmit={handleSaveEvidence}>
              <div className="modal-header">
                <div>
                  <h5 className="modal-title fw-bold mb-0">{activeMetric.code} — Evidence</h5>
                  <small className="text-muted">{activeMetric.title}</small>
                </div>
                <button type="button" className="btn-close" onClick={() => setActiveMetric(null)}></button>
              </div>
              <div className="modal-body">
                {activeMetric.source.startsWith('AUTO:') ? (
                  <div className="mb-3 border rounded p-3 bg-light">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="fw-bold">
                        Auto-Computed Value:{' '}
                        {displayValue(activeMetric.evidence?.value, activeMetric.unit) || 'Click Refresh to compute'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={saving}
                        onClick={() => handleRefreshAuto(activeMetric.id)}
                      >
                        Refresh from ERP
                      </button>
                    </div>
                    {Array.isArray(activeMetric.evidence?.value?.table) && activeMetric.evidence.value.table.length > 0 && (
                      <div className="table-responsive" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                        <table className="table table-sm table-bordered bg-white mb-0">
                          <thead>
                            <tr>
                              {Object.keys(activeMetric.evidence.value.table[0]).map((col) => (
                                <th key={col} className="small">{col}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {activeMetric.evidence.value.table.slice(0, 25).map((row, idx) => (
                              <tr key={idx}>
                                {Object.values(row).map((val, cIdx) => (
                                  <td key={cIdx} className="small">{String(val ?? '—')}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Value ({activeMetric.unit || 'Metric'})</label>
                    <input
                      type="text"
                      className="form-control"
                      value={evidenceForm.manualValue}
                      onChange={(e) => setEvidenceForm((p) => ({ ...p, manualValue: e.target.value }))}
                    />
                  </div>
                )}

                <div className="mb-3">
                  <label className="form-label fw-semibold">Qualitative Narrative / Summary</label>
                  <textarea
                    rows={4}
                    className="form-control"
                    value={evidenceForm.narrative}
                    onChange={(e) => setEvidenceForm((p) => ({ ...p, narrative: e.target.value }))}
                  />
                </div>

                <div className="row g-3">
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Status</label>
                    <select
                      className="form-select"
                      value={evidenceForm.status}
                      onChange={(e) => setEvidenceForm((p) => ({ ...p, status: e.target.value }))}
                    >
                      <option value="DRAFT">Draft</option>
                      <option value="REVIEWED">Reviewed</option>
                      <option value="FINAL">Final</option>
                    </select>
                  </div>
                  <div className="col-md-8">
                    <label className="form-label fw-semibold">IQAC Comments</label>
                    <input
                      type="text"
                      className="form-control"
                      value={evidenceForm.comments}
                      onChange={(e) => setEvidenceForm((p) => ({ ...p, comments: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setActiveMetric(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Evidence'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgAccreditationDashboard;

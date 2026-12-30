import React, { useState, useEffect, useCallback } from 'react';
import { payrollService } from '../../../../services/payroll.service';
import { staffService } from '../../../../services/staff.service';

const OrgStatutoryPayroll = () => {
  const [activeTab, setActiveTab] = useState('runs'); // 'runs' | 'settings' | 'staff' | 'form16'
  const [fy, setFy] = useState('2026-27');
  const [runs, setRuns] = useState([]);
  const [settings, setSettings] = useState(null);
  const [staffList, setStaffList] = useState([]);
  const [form16Items, setForm16Items] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Staff statutory edit modal
  const [editStaff, setEditStaff] = useState(null);
  const [staffForm, setStaffForm] = useState({
    uan: '',
    pfNumber: '',
    esiNumber: '',
    panNumber: '',
    bankAccount: '',
    bankIfsc: '',
    taxRegime: 'NEW',
    pfApplicable: true,
    esiApplicable: true,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [runsRes, setRes, staffRes, f16Res] = await Promise.all([
        payrollService.getPayrollRuns(),
        payrollService.getStatutorySettings(fy),
        staffService.getStaff({ page: 1, pageSize: 200 }),
        payrollService.getForm16(fy),
      ]);
      setRuns(Array.isArray(runsRes) ? runsRes : []);
      setSettings(setRes || null);
      setStaffList(Array.isArray(staffRes) ? staffRes : (staffRes?.items || []));
      setForm16Items(f16Res?.items || []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load statutory payroll data.');
    } finally {
      setLoading(false);
    }
  }, [fy]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await payrollService.saveStatutorySettings({ ...settings, financialYear: fy });
      setSuccess(`Statutory rates saved for FY ${fy}.`);
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save statutory settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveRun = async (runId) => {
    if (!window.confirm('Approve and lock this payroll run? Once locked, payslips cannot be regenerated.')) return;
    setError('');
    setSuccess('');
    try {
      await payrollService.approveRun(runId);
      setSuccess('Payroll run approved and locked.');
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to approve payroll run.');
    }
  };

  const openStaffEdit = (st) => {
    setEditStaff(st);
    setStaffForm({
      uan: st.uan || '',
      pfNumber: st.pfNumber || '',
      esiNumber: st.esiNumber || '',
      panNumber: st.panNumber || '',
      bankAccount: st.bankAccount || '',
      bankIfsc: st.bankIfsc || '',
      taxRegime: st.taxRegime || 'NEW',
      pfApplicable: st.pfApplicable !== false,
      esiApplicable: st.esiApplicable !== false,
    });
  };

  const handleSaveStaffStatutory = async (e) => {
    e.preventDefault();
    if (!editStaff) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await payrollService.updateStaffStatutory(editStaff.id, staffForm);
      setSuccess(`Updated statutory details for ${editStaff.firstName}.`);
      setEditStaff(null);
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to update staff statutory details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Statutory Payroll &amp; Compliance</h4>
          <p className="text-muted mb-0">
            Configure FY PF/ESI/PT/TDS rates, staff UAN/ESI/regime details, approve payroll runs, and download ECR/bank files.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2">
          <label className="small fw-semibold text-muted mb-0">Financial Year:</label>
          <select
            className="form-select form-select-sm"
            style={{ width: '130px' }}
            value={fy}
            onChange={(e) => setFy(e.target.value)}
          >
            <option value="2025-26">2025-26</option>
            <option value="2026-27">2026-27</option>
            <option value="2027-28">2027-28</option>
          </select>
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

      <ul className="nav nav-pills mb-3 gap-2">
        <li className="nav-item">
          <button type="button" className={`nav-link ${activeTab === 'runs' ? 'active' : 'bg-white border'}`} onClick={() => setActiveTab('runs')}>
            Payroll Runs &amp; Exports
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link ${activeTab === 'settings' ? 'active' : 'bg-white border'}`} onClick={() => setActiveTab('settings')}>
            FY Statutory Rates ({fy})
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link ${activeTab === 'staff' ? 'active' : 'bg-white border'}`} onClick={() => setActiveTab('staff')}>
            Staff UAN / ESI / Regime
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link ${activeTab === 'form16' ? 'active' : 'bg-white border'}`} onClick={() => setActiveTab('form16')}>
            Form 16 Part B Summary
          </button>
        </li>
      </ul>

      {loading ? (
        <div className="card border-0 shadow-sm p-4 text-center text-muted">Loading statutory payroll...</div>
      ) : activeTab === 'runs' ? (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Payroll Run</th>
                  <th>Staff</th>
                  <th>Gross / Net</th>
                  <th>Status</th>
                  <th>Actions &amp; Statutory Exports</th>
                </tr>
              </thead>
              <tbody>
                {runs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-4 text-muted">No payroll runs generated yet.</td>
                  </tr>
                ) : (
                  runs.map((r) => {
                    const locked = ['APPROVED', 'PAID', 'DISBURSED'].includes(String(r.status || '').toUpperCase());
                    return (
                      <tr key={r.id}>
                        <td>
                          <div className="fw-semibold">{r.title}</div>
                          <div className="small text-muted">{r.month}/{r.year}</div>
                        </td>
                        <td>{r.staffCount}</td>
                        <td className="small">
                          <div>Gross: <strong>₹{Number(r.totalGross || 0).toLocaleString('en-IN')}</strong></div>
                          <div>Net: <strong className="text-success">₹{Number(r.totalNet || 0).toLocaleString('en-IN')}</strong></div>
                        </td>
                        <td>
                          <span className={`badge ${locked ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-warning'}`}>
                            {r.status}
                          </span>
                        </td>
                        <td>
                          <div className="d-flex flex-wrap gap-1">
                            {!locked && (
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={() => handleApproveRun(r.id)}
                              >
                                Approve &amp; Lock
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => payrollService.downloadRunReport(r.id, 'register', `salary-register-${r.year}-${r.month}.xlsx`)}
                            >
                              Register (.xlsx)
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary"
                              onClick={() => payrollService.downloadRunReport(r.id, 'bank-transfer', `bank-transfer-${r.year}-${r.month}.csv`)}
                            >
                              Bank (.csv)
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-info"
                              onClick={async () => {
                                const skipped = await payrollService.downloadRunReport(r.id, 'pf-ecr', `pf-ecr-${r.year}-${r.month}.txt`);
                                if (skipped) {
                                  setError(`PF ECR downloaded. Excluded staff without UAN (please update UAN in Staff Statutory Details): ${skipped}`);
                                }
                              }}
                            >
                              PF ECR (.txt)
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-dark"
                              onClick={() => payrollService.downloadRunReport(r.id, 'esi-summary', `esi-summary-${r.year}-${r.month}.xlsx`)}
                            >
                              ESI
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-dark"
                              onClick={() => payrollService.downloadRunReport(r.id, 'pt-summary', `pt-summary-${r.year}-${r.month}.xlsx`)}
                            >
                              PT
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-dark"
                              onClick={() => payrollService.downloadRunReport(r.id, 'tds-summary', `tds-summary-${r.year}-${r.month}.xlsx`)}
                            >
                              TDS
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
      ) : activeTab === 'settings' && settings ? (
        <form className="card border-0 shadow-sm p-4" onSubmit={handleSaveSettings}>
          <h6 className="fw-bold mb-3">PF, ESI, PT &amp; TDS Configuration (FY {fy})</h6>
          <div className="row g-3 mb-3">
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Employee PF (%)</label>
              <input type="number" step="0.01" className="form-control" value={settings.pfEmployeePct} onChange={(e) => setSettings((p) => ({ ...p, pfEmployeePct: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Employer EPF (%)</label>
              <input type="number" step="0.01" className="form-control" value={settings.pfEmployerEpfPct} onChange={(e) => setSettings((p) => ({ ...p, pfEmployerEpfPct: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Employer EPS (%)</label>
              <input type="number" step="0.01" className="form-control" value={settings.pfEmployerEpsPct} onChange={(e) => setSettings((p) => ({ ...p, pfEmployerEpsPct: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">PF Wage Ceiling (₹)</label>
              <input type="number" className="form-control" value={settings.pfWageCeiling} onChange={(e) => setSettings((p) => ({ ...p, pfWageCeiling: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">EPS Wage Ceiling (₹)</label>
              <input type="number" className="form-control" value={settings.epsWageCeiling ?? 15000} onChange={(e) => setSettings((p) => ({ ...p, epsWageCeiling: Number(e.target.value) }))} />
            </div>
          </div>

          <div className="row g-3 mb-3">
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Employee ESI (%)</label>
              <input type="number" step="0.01" className="form-control" value={settings.esiEmployeePct} onChange={(e) => setSettings((p) => ({ ...p, esiEmployeePct: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Employer ESI (%)</label>
              <input type="number" step="0.01" className="form-control" value={settings.esiEmployerPct} onChange={(e) => setSettings((p) => ({ ...p, esiEmployerPct: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">ESI Gross Limit (₹)</label>
              <input type="number" className="form-control" value={settings.esiGrossLimit} onChange={(e) => setSettings((p) => ({ ...p, esiGrossLimit: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">PT State</label>
              <input type="text" className="form-control" value={settings.ptState} onChange={(e) => setSettings((p) => ({ ...p, ptState: e.target.value }))} />
            </div>
          </div>

          <div className="row g-3 mb-3">
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Std Deduction (New)</label>
              <input type="number" className="form-control" value={settings.standardDeductionNew} onChange={(e) => setSettings((p) => ({ ...p, standardDeductionNew: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Std Deduction (Old)</label>
              <input type="number" className="form-control" value={settings.standardDeductionOld} onChange={(e) => setSettings((p) => ({ ...p, standardDeductionOld: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Health &amp; Ed Cess (%)</label>
              <input type="number" step="0.1" className="form-control" value={settings.cessPct} onChange={(e) => setSettings((p) => ({ ...p, cessPct: Number(e.target.value) }))} />
            </div>
            <div className="col-md-3 d-flex align-items-end">
              <div className="form-check mb-2">
                <input
                  id="pfActualCheck"
                  type="checkbox"
                  className="form-check-input"
                  checked={Boolean(settings.pfOnActualBasic)}
                  onChange={(e) => setSettings((p) => ({ ...p, pfOnActualBasic: e.target.checked }))}
                />
                <label htmlFor="pfActualCheck" className="form-check-label small fw-semibold">
                  PF on actual basic (ignore ceiling)
                </label>
              </div>
            </div>
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save FY Statutory Settings'}
            </button>
          </div>
        </form>
      ) : activeTab === 'staff' ? (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Staff</th>
                  <th>UAN / PF / ESI</th>
                  <th>PAN &amp; Bank</th>
                  <th>Tax Regime</th>
                  <th>Flags</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {staffList.map((st) => (
                  <tr key={st.id}>
                    <td>
                      <div className="fw-semibold">{st.firstName} {st.lastName || ''}</div>
                      <div className="small text-muted">{st.employeeCode} &bull; {st.designation}</div>
                    </td>
                    <td className="small">
                      <div>UAN: {st.uan || '—'}</div>
                      <div>ESI: {st.esiNumber || '—'}</div>
                    </td>
                    <td className="small">
                      <div>PAN: {st.panNumber || '—'}</div>
                      <div className="text-muted">{st.bankAccount ? `${st.bankAccount} (${st.bankIfsc || ''})` : '—'}</div>
                    </td>
                    <td><span className="badge bg-info-subtle text-info">{st.taxRegime || 'NEW'}</span></td>
                    <td className="small">
                      {st.pfApplicable !== false ? 'PF ✓' : 'PF ✗'} &bull; {st.esiApplicable !== false ? 'ESI ✓' : 'ESI ✗'}
                    </td>
                    <td>
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openStaffEdit(st)}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Staff</th>
                  <th>PAN</th>
                  <th>Regime</th>
                  <th>Months</th>
                  <th>Total Gross</th>
                  <th>PF Deducted</th>
                  <th>PT Deducted</th>
                  <th>TDS Deducted</th>
                </tr>
              </thead>
              <tbody>
                {form16Items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-4 text-muted">No payslips recorded for FY {fy}.</td>
                  </tr>
                ) : (
                  form16Items.map((f) => (
                    <tr key={f.staffId}>
                      <td>
                        <div className="fw-semibold">{f.name}</div>
                        <div className="small text-muted">{f.employeeCode}</div>
                      </td>
                      <td className="small">{f.panNumber || '—'}</td>
                      <td><span className="badge bg-info-subtle text-info">{f.taxRegime}</span></td>
                      <td>{f.monthsPaid}</td>
                      <td className="fw-semibold">₹{Number(f.grossSalary).toLocaleString('en-IN')}</td>
                      <td>₹{Number(f.pfEmployee).toLocaleString('en-IN')}</td>
                      <td>₹{Number(f.professionalTax).toLocaleString('en-IN')}</td>
                      <td className="fw-bold text-primary">₹{Number(f.tdsDeducted).toLocaleString('en-IN')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editStaff && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog">
            <form className="modal-content" onSubmit={handleSaveStaffStatutory}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Statutory Details — {editStaff.firstName}</h5>
                <button type="button" className="btn-close" onClick={() => setEditStaff(null)}></button>
              </div>
              <div className="modal-body">
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">UAN</label>
                    <input type="text" className="form-control" value={staffForm.uan} onChange={(e) => setStaffForm((p) => ({ ...p, uan: e.target.value }))} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">ESI Number</label>
                    <input type="text" className="form-control" value={staffForm.esiNumber} onChange={(e) => setStaffForm((p) => ({ ...p, esiNumber: e.target.value }))} />
                  </div>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">PAN</label>
                    <input type="text" className="form-control" value={staffForm.panNumber} onChange={(e) => setStaffForm((p) => ({ ...p, panNumber: e.target.value }))} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Tax Regime</label>
                    <select className="form-select" value={staffForm.taxRegime} onChange={(e) => setStaffForm((p) => ({ ...p, taxRegime: e.target.value }))}>
                      <option value="NEW">New Regime</option>
                      <option value="OLD">Old Regime</option>
                    </select>
                  </div>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Bank Account</label>
                    <input type="text" className="form-control" value={staffForm.bankAccount} onChange={(e) => setStaffForm((p) => ({ ...p, bankAccount: e.target.value }))} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">IFSC</label>
                    <input type="text" className="form-control" value={staffForm.bankIfsc} onChange={(e) => setStaffForm((p) => ({ ...p, bankIfsc: e.target.value }))} />
                  </div>
                </div>
                <div className="d-flex gap-4">
                  <div className="form-check">
                    <input id="pfAppCheck" type="checkbox" className="form-check-input" checked={staffForm.pfApplicable} onChange={(e) => setStaffForm((p) => ({ ...p, pfApplicable: e.target.checked }))} />
                    <label htmlFor="pfAppCheck" className="form-check-label small fw-semibold">PF Applicable</label>
                  </div>
                  <div className="form-check">
                    <input id="esiAppCheck" type="checkbox" className="form-check-input" checked={staffForm.esiApplicable} onChange={(e) => setStaffForm((p) => ({ ...p, esiApplicable: e.target.checked }))} />
                    <label htmlFor="esiAppCheck" className="form-check-label small fw-semibold">ESI Applicable</label>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setEditStaff(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgStatutoryPayroll;

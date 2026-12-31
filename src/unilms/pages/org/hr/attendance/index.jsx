import { useEffect, useState } from 'react';
import { staffAttendanceService } from '../../../../services/staffAttendance.service';
import api from '../../../../services/api';
import { IndianDateInput } from '../../../../components';

const STATUS_BADGE = {
  PRESENT: { code: 'P', bg: '#ECFDF5', color: 'var(--c-success-fg)' },
  LATE: { code: 'L', bg: '#FEF3C7', color: 'var(--c-warning-fg)' },
  HALF_DAY: { code: 'HD', bg: '#FFEDD5', color: '#EA580C' },
  ABSENT: { code: 'A', bg: '#FEE2E2', color: 'var(--c-danger-fg)' },
  LEAVE: { code: 'CL', bg: '#EFF6FF', color: '#2563EB' },
  HOLIDAY: { code: 'H', bg: '#F3E8FF', color: 'var(--c-brand)' },
  WEEKLY_OFF: { code: 'WO', bg: '#F3F4F6', color: 'var(--c-text-muted)' },
};

export default function OrgHrStaffAttendance() {
  const now = new Date();
  const [tab, setTab] = useState('muster');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [departmentId, setDepartmentId] = useState('ALL');
  const [search, setSearch] = useState('');
  const [departments, setDepartments] = useState([]);
  const [muster, setMuster] = useState({ daysInMonth: 30, staff: [] });
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState(null);

  // Override modal
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [overrideStatus, setOverrideStatus] = useState('PRESENT');
  const [overrideReason, setOverrideReason] = useState('');

  // Rebuild range (local YYYY-MM-DD so IST midnight never shifts to previous day)
  const localYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [rebuildFrom, setRebuildFrom] = useState(localYmd(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [rebuildTo, setRebuildTo] = useState(localYmd(now));

  // CSV import
  const [mapping, setMapping] = useState({ preset: 'ESSL', idType: 'biometricId', idColumn: 'Employee Code', dateColumn: 'Date', timeColumn: 'Time', datetimeColumn: '', dateFormat: 'DD/MM/YYYY' });
  const [presets, setPresets] = useState({});
  const [csvFile, setCsvFile] = useState(null);
  const [validation, setValidation] = useState(null);

  // Shifts & Devices
  const [shifts, setShifts] = useState([]);
  const [devices, setDevices] = useState([]);
  const [newShift, setNewShift] = useState({ name: '', startTime: '09:00', endTime: '16:30', graceMinutes: 10, halfDayAfterMinutes: 120, minHoursFullDay: 6, isDefault: false });
  const [newDevice, setNewDevice] = useState({ name: '', location: '', serialNumber: '' });
  const [createdKey, setCreatedKey] = useState(null);
  const [attEnabled, setAttEnabled] = useState(true);

  // Late comers
  const [lateDate, setLateDate] = useState(localYmd(now));
  const [lateList, setLateList] = useState([]);

  // Staff biometric assignment
  const [assignModal, setAssignModal] = useState(null);

  const showMsg = (text, type = 'success') => setBanner({ text, type });

  const loadMuster = async () => {
    setLoading(true);
    try {
      const res = await staffAttendanceService.getMuster({ month, year, departmentId, search });
      setMuster(res.data || res);
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Failed to load muster.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/academics/departments').then((r) => setDepartments(Array.isArray(r.data) ? r.data : r.data?.items || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'muster') loadMuster();
    if (tab === 'import') {
      staffAttendanceService.getCsvMapping().then((r) => {
        const d = r.data || r;
        if (d.mapping) setMapping(d.mapping);
        if (d.presets) setPresets(d.presets);
      }).catch(() => {});
    }
    if (tab === 'settings') {
      staffAttendanceService.listShifts().then((r) => setShifts(r.data || [])).catch(() => {});
      staffAttendanceService.listDevices().then((r) => setDevices(r.data || [])).catch(() => {});
      api.get('/hr/attendance/settings').then((r) => setAttEnabled(r.data?.enabled !== false)).catch(() => {});
    }
    if (tab === 'late') {
      staffAttendanceService.getLateComers({ date: lateDate }).then((r) => setLateList(r.data || [])).catch(() => {});
    }
  }, [tab, month, year, departmentId]);

  const handleOverride = async (e) => {
    e.preventDefault();
    if (!overrideTarget) return;
    if (!String(overrideReason || '').trim()) {
      showMsg('Please enter a reason for the attendance override.', 'error');
      return;
    }
    try {
      // F14-02: a day with no record yet ('new') must tell the server whose day and which date.
      await staffAttendanceService.overrideDaily(overrideTarget.id, {
        status: overrideStatus,
        reason: overrideReason,
        ...(overrideTarget.id === 'new' ? { staffId: overrideTarget.staffId, date: overrideTarget.date } : {}),
      });
      setOverrideTarget(null);
      setOverrideReason('');
      showMsg('Attendance record updated.');
      loadMuster();
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Override failed.', 'error');
    }
  };

  const handleRebuild = async () => {
    try {
      const r = await staffAttendanceService.rebuildRange(rebuildFrom, rebuildTo);
      showMsg(`Rebuilt ${r.data?.daysRebuilt ?? 0} day(s) of daily attendance.`);
      loadMuster();
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Rebuild failed.', 'error');
    }
  };

  const handleValidateCsv = async () => {
    if (!csvFile) return showMsg('Choose a CSV or Excel file first.', 'error');
    try {
      const r = await staffAttendanceService.validateImport(csvFile, mapping);
      setValidation(r.data);
      showMsg(`Validated: ${r.data.validCount} valid, ${r.data.errorCount} errors.`);
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Validation failed.', 'error');
    }
  };

  const handleCommitCsv = async () => {
    if (!csvFile) return;
    try {
      const r = await staffAttendanceService.commitImport(csvFile, mapping);
      showMsg(`Imported ${r.data.inserted} punches (${r.data.duplicatesSkipped} duplicates skipped).`);
      setValidation(null);
      setCsvFile(null);
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Import failed.', 'error');
    }
  };

  const handleCreateShift = async (e) => {
    e.preventDefault();
    try {
      await staffAttendanceService.createShift(newShift);
      setNewShift({ name: '', startTime: '09:00', endTime: '16:30', graceMinutes: 10, halfDayAfterMinutes: 120, minHoursFullDay: 6, isDefault: false });
      const r = await staffAttendanceService.listShifts();
      setShifts(r.data || []);
      showMsg('Shift saved.');
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Failed to save shift.', 'error');
    }
  };

  const handleCreateDevice = async (e) => {
    e.preventDefault();
    try {
      const r = await staffAttendanceService.createDevice(newDevice);
      setCreatedKey(r.data?.apiKey || null);
      setNewDevice({ name: '', location: '', serialNumber: '' });
      const list = await staffAttendanceService.listDevices();
      setDevices(list.data || []);
      showMsg('Device registered. Copy the API key now — it will not be shown again.');
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Failed to register device.', 'error');
    }
  };

  const handleSaveAssign = async (e) => {
    e.preventDefault();
    if (!assignModal) return;
    try {
      await staffAttendanceService.assignStaffMeta(assignModal.id, {
        biometricId: assignModal.biometricId || null,
        shiftId: assignModal.shiftId || null,
      });
      setAssignModal(null);
      showMsg('Staff biometric ID & shift updated.');
      loadMuster();
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Update failed.', 'error');
    }
  };

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Staff attendance</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>Monthly muster and biometric import.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {[
            { id: 'muster', label: 'Muster Grid' },
            { id: 'import', label: 'CSV Import' },
            { id: 'late', label: 'Late Comers' },
            { id: 'settings', label: 'Shifts & Devices' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={tab === t.id ? 'btn btn-primary' : 'btn btn-outline-secondary'}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', background: banner.type === 'error' ? '#FEE2E2' : '#ECFDF5', color: banner.type === 'error' ? '#991B1B' : '#065F46', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 700 }}>×</button>
        </div>
      )}

      {tab === 'muster' && (
        <div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '14px', background: 'var(--c-surface)', padding: '14px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, display: 'block' }}>Month</label>
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="form-control">
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>{new Date(2026, i, 1).toLocaleString('en-IN', { month: 'long' })}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, display: 'block' }}>Year</label>
              <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="form-control" style={{ width: '90px' }} />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, display: 'block' }}>Department</label>
              <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="form-control">
                <option value="ALL">All Departments</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, display: 'block' }}>Search</label>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or emp code" className="form-control" />
            </div>
            <button type="button" onClick={loadMuster} className="btn btn-primary">Filter</button>
            <button type="button" onClick={() => staffAttendanceService.exportMuster({ month, year, departmentId, search, format: 'xlsx' })} className="btn btn-outline-secondary">Export Excel</button>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', alignItems: 'flex-end' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, display: 'block' }}>Rebuild From</label>
                <IndianDateInput value={rebuildFrom} onChange={setRebuildFrom} className="form-control" />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, display: 'block' }}>To</label>
                <IndianDateInput value={rebuildTo} onChange={setRebuildTo} className="form-control" />
              </div>
              <button type="button" onClick={handleRebuild} className="btn btn-outline-primary">Rebuild Range</button>
            </div>
          </div>

          <div style={{ overflowX: 'auto', background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--c-border)' }}>
                  <th style={{ padding: '8px', textAlign: 'left', position: 'sticky', left: 0, background: 'var(--c-surface-subtle)' }}>Staff</th>
                  <th style={{ padding: '8px', textAlign: 'left' }}>Bio ID</th>
                  {Array.from({ length: muster.daysInMonth || 30 }, (_, i) => (
                    <th key={i + 1} style={{ padding: '4px', textAlign: 'center', minWidth: '28px' }}>{i + 1}</th>
                  ))}
                  <th style={{ padding: '8px', textAlign: 'right' }}>LOP</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={34} style={{ padding: '20px', textAlign: 'center' }}>Loading muster...</td></tr>
                ) : (muster.staff || []).map((st) => {
                  const dayMap = new Map((st.days || []).map((d) => [Number(d.date.slice(8, 10)), d]));
                  return (
                    <tr key={st.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                      <td style={{ padding: '8px', position: 'sticky', left: 0, background: 'var(--c-surface)', whiteSpace: 'nowrap' }}>
                        <strong>{st.fullName}</strong>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{st.employeeCode}</div>
                      </td>
                      <td style={{ padding: '8px' }}>
                        <button
                          type="button"
                          onClick={() => setAssignModal({ id: st.id, fullName: st.fullName, biometricId: st.biometricId || '', shiftId: st.shiftId || '' })}
                          style={{ border: '1px dashed #D1D5DB', background: 'var(--c-surface-subtle)', borderRadius: '6px', padding: '2px 6px', fontSize: '12px', cursor: 'pointer' }}
                        >
                          {st.biometricId || 'Set Bio ID'}
                        </button>
                      </td>
                      {Array.from({ length: muster.daysInMonth || 30 }, (_, i) => {
                        const rec = dayMap.get(i + 1);
                        const meta = rec ? (STATUS_BADGE[rec.status] || { code: '?', bg: '#F3F4F6', color: 'var(--c-text)' }) : null;
                        return (
                          <td key={i + 1} style={{ padding: '3px', textAlign: 'center' }}>
                            {rec ? (
                              <button
                                type="button"
                                title={`${rec.displayDate} — ${rec.status}${rec.isLocked ? ' (Locked)' : ''}`}
                                onClick={() => { if (!rec.isLocked) { setOverrideTarget(rec); setOverrideStatus(rec.status); } }}
                                style={{ background: meta.bg, color: meta.color, border: rec.isLocked ? '1px solid #9CA3AF' : 'none', borderRadius: '4px', padding: '2px 4px', fontSize: '12px', fontWeight: 700, cursor: rec.isLocked ? 'not-allowed' : 'pointer', width: '26px' }}
                              >
                                {meta.code}
                              </button>
                            ) : (
                              <button
                                type="button"
                                title={`Mark ${String(i + 1).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`}
                                onClick={() => {
                                  const dd = String(i + 1).padStart(2, '0');
                                  const mm = String(month).padStart(2, '0');
                                  setOverrideTarget({
                                    id: 'new',
                                    staffId: st.id,
                                    date: `${year}-${mm}-${dd}`,
                                    displayDate: `${dd}/${mm}/${year}`,
                                    status: 'PRESENT',
                                  });
                                  setOverrideStatus('PRESENT');
                                }}
                                style={{ background: 'transparent', color: 'var(--c-text-muted)', border: '1px dashed var(--c-border)', borderRadius: '4px', padding: '2px 4px', fontSize: '12px', cursor: 'pointer', width: '26px' }}
                              >
                                -
                              </button>
                            )}
                          </td>
                        );
                      })}
                      <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>{st.summary?.lopDays ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'import' && (
        <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <h4 style={{ marginTop: 0 }}>CSV / Excel Punch Import (eSSL / ZKTeco / Custom)</h4>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <button type="button" className="btn btn-outline-secondary" onClick={() => presets.ESSL && setMapping(presets.ESSL)}>Load eSSL Preset</button>
            <button type="button" className="btn btn-outline-secondary" onClick={() => presets.ZKTECO && setMapping(presets.ZKTECO)}>Load ZKTeco Preset</button>
            <button type="button" className="btn btn-outline-primary" onClick={() => staffAttendanceService.saveCsvMapping(mapping).then(() => showMsg('Column mapping saved.'))}>Save Mapping</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '14px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>Match Staff By</label>
              <select value={mapping.idType} onChange={(e) => setMapping({ ...mapping, idType: e.target.value })} className="form-control">
                <option value="biometricId">Biometric ID</option>
                <option value="employeeCode">Employee Code</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>ID Column Header</label>
              <input value={mapping.idColumn} onChange={(e) => setMapping({ ...mapping, idColumn: e.target.value })} className="form-control" />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>Date Column</label>
              <input value={mapping.dateColumn} onChange={(e) => setMapping({ ...mapping, dateColumn: e.target.value })} className="form-control" />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>Time Column</label>
              <input value={mapping.timeColumn} onChange={(e) => setMapping({ ...mapping, timeColumn: e.target.value })} className="form-control" />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>Or Combined Datetime Col</label>
              <input value={mapping.datetimeColumn} onChange={(e) => setMapping({ ...mapping, datetimeColumn: e.target.value })} className="form-control" />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>Date Format</label>
              <select value={mapping.dateFormat} onChange={(e) => setMapping({ ...mapping, dateFormat: e.target.value })} className="form-control">
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => { setCsvFile(e.target.files?.[0] || null); setValidation(null); }} />
            <button type="button" onClick={handleValidateCsv} className="btn btn-outline-primary">Validate File</button>
            {validation && validation.validCount > 0 && (
              <button type="button" onClick={handleCommitCsv} className="btn btn-primary">Commit {validation.validCount} Punches</button>
            )}
          </div>

          {validation && (
            <div style={{ marginTop: '14px' }}>
              <p><strong>Total:</strong> {validation.totalRows} | <strong>Valid:</strong> {validation.validCount} | <strong>Errors:</strong> {validation.errorCount}</p>
              {validation.errors?.length > 0 && (
                <div style={{ background: 'var(--c-danger-bg)', padding: '10px', borderRadius: '8px', marginBottom: '10px', fontSize: '12px', color: '#991B1B' }}>
                  {validation.errors.map((er, i) => <div key={i}>Row {er.row} ({er.identifier || '-'}): {er.reason}</div>)}
                </div>
              )}
              {validation.preview?.length > 0 && (
                <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
                  <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '6px', textAlign: 'left' }}>Row</th><th style={{ padding: '6px', textAlign: 'left' }}>Staff</th><th style={{ padding: '6px', textAlign: 'left' }}>Date (dd/mm/yyyy)</th><th style={{ padding: '6px', textAlign: 'left' }}>Time</th></tr></thead>
                  <tbody>
                    {validation.preview.map((p) => (
                      <tr key={p.rowNumber} style={{ borderBottom: '1px solid #F3F4F6' }}>
                        <td style={{ padding: '6px' }}>{p.rowNumber}</td>
                        <td style={{ padding: '6px' }}>{p.staffName} ({p.employeeCode})</td>
                        <td style={{ padding: '6px' }}>{p.displayDate}</td>
                        <td style={{ padding: '6px' }}>{p.displayTime}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'late' && (
        <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '12px' }}>
            <IndianDateInput value={lateDate} onChange={setLateDate} className="form-control" style={{ width: '180px' }} />
            <button type="button" onClick={() => staffAttendanceService.getLateComers({ date: lateDate }).then((r) => setLateList(r.data || []))} className="btn btn-primary">Load</button>
          </div>
          <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '8px', textAlign: 'left' }}>Emp Code</th><th style={{ padding: '8px', textAlign: 'left' }}>Staff</th><th style={{ padding: '8px', textAlign: 'left' }}>Department</th><th style={{ padding: '8px', textAlign: 'left' }}>Status</th><th style={{ padding: '8px', textAlign: 'right' }}>Late (mins)</th></tr></thead>
            <tbody>
              {lateList.length === 0 ? <tr><td colSpan={5} style={{ padding: '16px', textAlign: 'center', color: 'var(--c-text-muted)' }}>No late arrivals for this date.</td></tr> : lateList.map((r) => (
                <tr key={r.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                  <td style={{ padding: '8px' }}>{r.employeeCode}</td>
                  <td style={{ padding: '8px' }}>{r.fullName}</td>
                  <td style={{ padding: '8px' }}>{r.department}</td>
                  <td style={{ padding: '8px' }}>{r.status}</td>
                  <td style={{ padding: '8px', textAlign: 'right' }}>{r.lateMinutes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'settings' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' }}>
          <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h4 style={{ marginTop: 0 }}>Staff Shifts</h4>
            <form onSubmit={handleCreateShift} style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
              <input required placeholder="Shift name (e.g. Regular 9-4:30)" value={newShift.name} onChange={(e) => setNewShift({ ...newShift, name: e.target.value })} className="form-control" />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                <input type="time" value={newShift.startTime} onChange={(e) => setNewShift({ ...newShift, startTime: e.target.value })} className="form-control" />
                <input type="time" value={newShift.endTime} onChange={(e) => setNewShift({ ...newShift, endTime: e.target.value })} className="form-control" />
                <input type="number" placeholder="Grace (min)" value={newShift.graceMinutes} onChange={(e) => setNewShift({ ...newShift, graceMinutes: Number(e.target.value) })} className="form-control" />
              </div>
              <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input type="checkbox" checked={newShift.isDefault} onChange={(e) => setNewShift({ ...newShift, isDefault: e.target.checked })} />
                Default institution shift
              </label>
              <button type="submit" className="btn btn-primary">Add Shift</button>
            </form>
            {shifts.map((s) => (
              <div key={s.id} style={{ padding: '8px', borderBottom: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                <div><strong>{s.name}</strong> {s.isDefault && <span style={{ color: 'var(--c-success-fg)' }}>(Default)</span>}<div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{s.startTime} – {s.endTime} • Grace {s.graceMinutes}m</div></div>
                <button type="button" onClick={() => staffAttendanceService.deleteShift(s.id).then(() => staffAttendanceService.listShifts().then((r) => setShifts(r.data || [])))} className="btn btn-outline-danger btn-sm">Delete</button>
              </div>
            ))}
          </div>

          <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0 }}>Biometric Devices</h4>
              <label style={{ fontSize: '12.5px', display: 'flex', gap: '6px', alignItems: 'center', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={attEnabled}
                  onChange={async (e) => {
                    const next = e.target.checked;
                    setAttEnabled(next);
                    await api.put('/hr/attendance/settings', { enabled: next }).catch(() => {});
                    showMsg(next ? 'Staff attendance module enabled.' : 'Staff attendance module disabled.');
                  }}
                />
                Staff Attendance Enabled
              </label>
            </div>
            {createdKey && (
              <div style={{ padding: '10px', background: 'var(--c-warning-bg)', borderRadius: '8px', marginBottom: '10px', fontSize: '12px' }}>
                <strong>Copy Device API Key (shown once):</strong>
                <div style={{ fontFamily: 'monospace', wordBreak: 'break-all', marginTop: '4px' }}>{createdKey}</div>
              </div>
            )}
            <form onSubmit={handleCreateDevice} style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
              <input required placeholder="Device name (e.g. Main Gate eSSL)" value={newDevice.name} onChange={(e) => setNewDevice({ ...newDevice, name: e.target.value })} className="form-control" />
              <input placeholder="Location" value={newDevice.location} onChange={(e) => setNewDevice({ ...newDevice, location: e.target.value })} className="form-control" />
              <input placeholder="Serial Number (for eSSL / ZKTeco ADMS push)" value={newDevice.serialNumber} onChange={(e) => setNewDevice({ ...newDevice, serialNumber: e.target.value })} className="form-control" />
              <button type="submit" className="btn btn-primary">Register Device &amp; Generate Key</button>
            </form>
            {devices.map((d) => (
              <div key={d.id} style={{ padding: '8px', borderBottom: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                <div><strong>{d.name}</strong><div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{d.location || 'No location'}{d.serialNumber ? ` • SN: ${d.serialNumber}` : ''} • {d.isActive ? 'Active' : 'Disabled'}</div></div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" onClick={() => staffAttendanceService.toggleDevice(d.id, !d.isActive).then(() => staffAttendanceService.listDevices().then((r) => setDevices(r.data || [])))} className="btn btn-outline-secondary btn-sm">{d.isActive ? 'Disable' : 'Enable'}</button>
                  <button type="button" onClick={() => staffAttendanceService.deleteDevice(d.id).then(() => staffAttendanceService.listDevices().then((r) => setDevices(r.data || [])))} className="btn btn-outline-danger btn-sm">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {overrideTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form noValidate onSubmit={handleOverride} style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', width: '380px', display: 'grid', gap: '10px' }}>
            <h4 style={{ margin: 0 }}>Override Attendance ({overrideTarget.displayDate})</h4>
            <select value={overrideStatus} onChange={(e) => setOverrideStatus(e.target.value)} className="form-control">
              {Object.keys(STATUS_BADGE).map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <input required placeholder="Reason for override (required)" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="form-control" />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setOverrideTarget(null)} className="btn btn-outline-secondary">Cancel</button>
              <button type="submit" className="btn btn-primary">Save Override</button>
            </div>
          </form>
        </div>
      )}

      {assignModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form onSubmit={handleSaveAssign} style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', width: '380px', display: 'grid', gap: '10px' }}>
            <h4 style={{ margin: 0 }}>Biometric &amp; Shift: {assignModal.fullName}</h4>
            <input placeholder="Biometric ID" value={assignModal.biometricId} onChange={(e) => setAssignModal({ ...assignModal, biometricId: e.target.value })} className="form-control" />
            <select value={assignModal.shiftId} onChange={(e) => setAssignModal({ ...assignModal, shiftId: e.target.value })} className="form-control">
              <option value="">Default Shift</option>
              {shifts.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.startTime}–{s.endTime})</option>)}
            </select>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setAssignModal(null)} className="btn btn-outline-secondary">Cancel</button>
              <button type="submit" className="btn btn-primary">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

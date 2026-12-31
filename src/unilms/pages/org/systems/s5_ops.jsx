import React, { useState, useEffect, useCallback } from 'react';
import apiClient from '../../../services/api';
import { notify } from '../../../utils/notify';
import { IndianDateInput } from '../../../components';

const formatDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
};

const OrgSystemsS5Ops = () => {
  const [activeTab, setActiveTab] = useState('idcards');
  const [idCardsData, setIdCardsData] = useState(null);
  const [audience, setAudience] = useState('STUDENT');
  const [roomChanges, setRoomChanges] = useState([]);
  const [vehicleDocs, setVehicleDocs] = useState([]);
  const [libSettings, setLibSettings] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [docForm, setDocForm] = useState({ docType: 'INSURANCE', docNumber: '', expiresOn: '', remindDaysBefore: 30 });

  const loadTab = useCallback(async () => {
    try {
      if (activeTab === 'idcards') {
        const res = await apiClient.get('/ops/id-cards/generate', { params: { audience } });
        setIdCardsData(res?.data || res);
      } else if (activeTab === 'hostel') {
        const res = await apiClient.get('/ops/hostel/room-changes');
        setRoomChanges(res?.data || res || []);
      } else if (activeTab === 'transport') {
        const res = await apiClient.get('/ops/transport/documents');
        setVehicleDocs(res?.data || res || []);
      } else if (activeTab === 'library') {
        const res = await apiClient.get('/ops/library/settings');
        setLibSettings(res?.data || res);
      } else if (activeTab === 'jobs') {
        const res = await apiClient.get('/platform/jobs');
        setJobs(res?.data || res || []);
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load data.', 'error');
    }
  }, [activeTab, audience]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const handleSaveLib = async (e) => {
    e.preventDefault();
    try {
      await apiClient.put('/ops/library/settings', libSettings);
      notify('Library circulation & fine rules saved.', 'success');
    } catch (err) {
      notify(err?.response?.data?.message || 'Save failed.', 'error');
    }
  };

  const handleAddVehicleDoc = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/ops/transport/documents', docForm);
      notify('Vehicle document saved.', 'success');
      setDocForm({ docType: 'INSURANCE', docNumber: '', expiresOn: '', remindDaysBefore: 30 });
      loadTab();
    } catch (err) {
      notify(err?.response?.data?.message || 'Save failed.', 'error');
    }
  };

  const handleDecideRoom = async (id, decision) => {
    try {
      await apiClient.patch(`/ops/hostel/room-changes/${id}/decide`, { decision });
      notify(`Room change ${decision.toLowerCase()}.`, 'success');
      loadTab();
    } catch (err) {
      notify(err?.response?.data?.message || 'Decision failed.', 'error');
    }
  };

  const handleTriggerJob = async (jobName) => {
    try {
      await apiClient.post('/platform/jobs/run', { jobName });
      notify(`Job ${jobName} executed.`, 'success');
      loadTab();
    } catch (err) {
      notify(err?.response?.data?.message || 'Job failed.', 'error');
    }
  };

  return (
    <div style={{ padding: '18px' }}>
      <h2 style={{ margin: '0 0 16px', fontSize: '20px', fontWeight: 700 }}>
        More tools
      </h2>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
        {[
          { key: 'idcards', label: 'ID Cards (8/A4)' },
          { key: 'hostel', label: 'Hostel Room Change' },
          { key: 'transport', label: 'Vehicle Documents' },
          { key: 'library', label: 'Library Rules' },
          { key: 'jobs', label: 'Scheduled Jobs' },
        ].map((t) => (
          <button key={t.key} type="button" className={`btn ${activeTab === t.key ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setActiveTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'idcards' && idCardsData && (
        <div style={{ display: 'grid', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <select className="form-select" style={{ maxWidth: '200px' }} value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option value="STUDENT">Student ID Cards</option>
              <option value="STAFF">Staff ID Cards</option>
            </select>
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print A4 Sheet (8/page)</button>
            {idCardsData.missingPhotos?.length > 0 && (
              <span className="badge bg-warning text-dark">{idCardsData.missingPhotos.length} missing photo(s)</span>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
            {(idCardsData.cards || []).slice(0, 24).map((c) => (
              <div key={c.id} style={{ border: '1px solid #D1D5DB', borderRadius: '10px', padding: '12px', background: 'var(--c-surface)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: '12px' }}>
                  <div style={{ fontWeight: 700, color: '#1E3A8A' }}>{idCardsData.tenant?.name}</div>
                  <div style={{ fontWeight: 700, fontSize: '13.5px' }}>{c.name}</div>
                  <div>{c.code} &bull; {c.subtitle}</div>
                  <div>Blood: {c.bloodGroup} &bull; {c.phone}</div>
                </div>
                {c.qrDataUri && <img src={c.qrDataUri} alt="QR" style={{ width: '64px', height: '64px' }} />}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'hostel' && (
        <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <table className="table table-sm" style={{ fontSize: '13px' }}>
            <thead><tr><th>Student</th><th>From Room</th><th>To Room</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {roomChanges.map((r) => (
                <tr key={r.id}>
                  <td>{r.student ? `${r.student.rollNumber} — ${r.student.firstName}` : r.studentId}</td>
                  <td>{r.fromRoom?.roomNumber || r.fromRoomId}</td>
                  <td>{r.toRoom?.roomNumber || r.toRoomId}</td>
                  <td>{r.reason}</td>
                  <td><span className="badge bg-secondary">{r.status}</span></td>
                  <td>
                    {r.status === 'REQUESTED' && (
                      <>
                        <button type="button" className="btn btn-sm btn-success me-1" onClick={() => handleDecideRoom(r.id, 'COMPLETED')}>Complete Transfer</button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDecideRoom(r.id, 'REJECTED')}>Reject</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'transport' && (
        <div style={{ display: 'grid', gap: '16px' }}>
          <form onSubmit={handleAddVehicleDoc} style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <select className="form-select" style={{ maxWidth: '180px' }} value={docForm.docType} onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })}>
              <option value="INSURANCE">Insurance</option>
              <option value="FITNESS">Fitness</option>
              <option value="PERMIT">Permit</option>
              <option value="PUC">PUC</option>
              <option value="ROAD_TAX">Road Tax</option>
              <option value="DRIVING_LICENCE">Driving Licence</option>
            </select>
            <input type="text" className="form-control" style={{ maxWidth: '200px' }} placeholder="Doc Number *" value={docForm.docNumber} onChange={(e) => setDocForm({ ...docForm, docNumber: e.target.value })} required />
            <IndianDateInput style={{ maxWidth: '170px' }} value={docForm.expiresOn} onChange={(val) => setDocForm({ ...docForm, expiresOn: val })} required />
            <button type="submit" className="btn btn-primary">Add Document</button>
          </form>
          <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <table className="table table-sm" style={{ fontSize: '13px' }}>
              <thead><tr><th>Type</th><th>Number</th><th>Expires On</th><th>Status</th></tr></thead>
              <tbody>
                {vehicleDocs.map((d) => (
                  <tr key={d.id}>
                    <td>{d.docType}</td><td>{d.docNumber}</td><td>{formatDate(d.expiresOn)}</td>
                    <td><span className={`badge ${d.docStatus === 'EXPIRED' ? 'bg-danger' : d.docStatus === 'EXPIRING' ? 'bg-warning text-dark' : 'bg-success'}`}>{d.docStatus} ({d.daysLeft}d)</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'library' && libSettings && (
        <form onSubmit={handleSaveLib} style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <div><label className="form-label small">Fine / Day (₹)</label><input type="number" className="form-control" value={libSettings.finePerDay} onChange={(e) => setLibSettings({ ...libSettings, finePerDay: e.target.value })} /></div>
          <div><label className="form-label small">Grace Days</label><input type="number" className="form-control" value={libSettings.graceDays} onChange={(e) => setLibSettings({ ...libSettings, graceDays: e.target.value })} /></div>
          <div><label className="form-label small">Student Max Books</label><input type="number" className="form-control" value={libSettings.studentMaxBooks} onChange={(e) => setLibSettings({ ...libSettings, studentMaxBooks: e.target.value })} /></div>
          <div><label className="form-label small">Student Loan Days</label><input type="number" className="form-control" value={libSettings.studentLoanDays} onChange={(e) => setLibSettings({ ...libSettings, studentLoanDays: e.target.value })} /></div>
          <div><label className="form-label small">Processing Fee (₹)</label><input type="number" className="form-control" value={libSettings.processingFee} onChange={(e) => setLibSettings({ ...libSettings, processingFee: e.target.value })} /></div>
          <div><label className="form-label small">Max Unpaid Fine Limit (₹)</label><input type="number" className="form-control" value={libSettings.maxUnpaidFineLimit} onChange={(e) => setLibSettings({ ...libSettings, maxUnpaidFineLimit: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1' }}><button type="submit" className="btn btn-primary">Save Library Rules</button></div>
        </form>
      )}

      {activeTab === 'jobs' && (
        <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => handleTriggerJob('LATE_FEES')}>Run Late Fees</button>
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => handleTriggerJob('VEHICLE_DOCUMENTS')}>Run Vehicle Docs Check</button>
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => handleTriggerJob('FEE_AND_LIBRARY_REMINDERS')}>Run Reminders</button>
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => handleTriggerJob('ATTENDANCE_SHORTAGE')}>Run Attendance Shortage</button>
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => handleTriggerJob('SMS_ABSENT_ALERTS')}>Run Absent SMS</button>
          </div>
          <table className="table table-sm" style={{ fontSize: '13px' }}>
            <thead><tr><th>Job</th><th>Date</th><th>Status</th><th>Summary</th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}><td>{j.jobName}</td><td>{formatDate(j.runDate)}</td><td>{j.status || 'SUCCESS'}</td><td>{j.summary || '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default OrgSystemsS5Ops;

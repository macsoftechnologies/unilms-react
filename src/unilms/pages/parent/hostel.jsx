import React, { useState, useEffect, useCallback } from 'react';
import parentService from '../../services/parent.service';
import { notify } from '../../utils/notify';

const formatDateTime = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const ParentHostel = () => {
  const [children, setChildren] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [allocations, setAllocations] = useState([]);
  const [outings, setOutings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await parentService.getChildren();
        const list = Array.isArray(res) ? res : (res?.data || []);
        setChildren(list);
        if (list.length > 0) {
          setSelectedStudentId(list[0].studentId || list[0].student?.id || '');
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const loadHostel = useCallback(async () => {
    if (!selectedStudentId) return;
    setLoading(true);
    try {
      const res = await parentService.getStudentHostel(selectedStudentId);
      const data = res?.data || res || {};
      setAllocations(Array.isArray(data.allocations) ? data.allocations : []);
      setOutings(Array.isArray(data.outings) ? data.outings : []);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load hostel & outing records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedStudentId]);

  useEffect(() => {
    loadHostel();
  }, [loadHostel]);

  const handleConsent = async (outing, approved) => {
    try {
      await parentService.decideOutingConsent(selectedStudentId, outing.id, approved);
      notify(approved ? 'Parent consent granted for outing.' : 'Parent consent revoked.', 'success');
      loadHostel();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update outing consent.', 'error');
    }
  };

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>Hostel &amp; Outing Consent</h2>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>
            View your ward&apos;s hostel room allotment and approve or revoke outing gatepass consent.
          </p>
        </div>
        {children.length > 1 && (
          <select
            className="form-select"
            style={{ width: '260px' }}
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
          >
            {children.map((c) => {
              const sid = c.studentId || c.student?.id;
              return (
                <option key={c.id} value={sid}>
                  {c.student?.firstName} {c.student?.lastName || ''} ({c.student?.rollNumber || 'Ward'})
                </option>
              );
            })}
          </select>
        )}
      </div>

      {loading ? (
        <div style={{ padding: '18px', textAlign: 'center', color: 'var(--c-text-muted)' }}>Loading hostel details...</div>
      ) : (
        <div style={{ display: 'grid', gap: '20px' }}>
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Room Allotments</h4>
            {allocations.length === 0 ? (
              <div style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}>No hostel room allotted for this ward.</div>
            ) : (
              <div style={{ display: 'grid', gap: '10px' }}>
                {allocations.map((a) => (
                  <div key={a.id} style={{ padding: '12px', border: '1px solid var(--c-border)', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{a.room?.hostel?.name || 'Hostel'} &bull; Room {a.room?.roomNumber || '—'}</strong>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>Bed: {a.bedNumber || '—'} &bull; {a.room?.roomType || 'Standard'}</div>
                    </div>
                    <span className="badge bg-success">{a.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Outing &amp; Gatepass Requests</h4>
            {outings.length === 0 ? (
              <div style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}>No outing requests recorded.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover" style={{ fontSize: '13px' }}>
                  <thead>
                    <tr>
                      <th>Purpose</th>
                      <th>Out Time</th>
                      <th>Expected Return</th>
                      <th>Warden Status</th>
                      <th>Parent Consent</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outings.map((o) => (
                      <tr key={o.id}>
                        <td><strong>{o.purpose}</strong></td>
                        <td>{formatDateTime(o.outTime)}</td>
                        <td>{formatDateTime(o.expectedReturnTime)}</td>
                        <td><span className="badge bg-secondary">{o.status}</span></td>
                        <td>
                          <span className={`badge ${o.parentApproved ? 'bg-success' : 'bg-warning text-dark'}`}>
                            {o.parentApproved ? 'Consent Given' : 'Pending Consent'}
                          </span>
                        </td>
                        <td>
                          {!o.parentApproved ? (
                            <button type="button" className="btn btn-sm btn-success" onClick={() => handleConsent(o, true)}>
                              Give Consent
                            </button>
                          ) : (
                            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleConsent(o, false)}>
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ParentHostel;

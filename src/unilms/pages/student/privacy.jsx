import React, { useState, useEffect, useCallback } from 'react';
import { dpdpService } from '../../services/dpdp.service';
import parentService from '../../services/parent.service';
import { formatDate } from '../../utils/date';

const MyPrivacyPage = () => {
  const [consentState, setConsentState] = useState(null);
  const [dpoContact, setDpoContact] = useState(null);
  const [requests, setRequests] = useState([]);
  const [children, setChildren] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [purposes, setPurposes] = useState({ academic: true, photos: false, marketing: false });
  const [reqForm, setReqForm] = useState({ type: 'ACCESS', details: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const storedRole = (() => {
        try {
          const u = JSON.parse(localStorage.getItem('unilms_user') || 'null');
          return String(u?.baseRole || u?.role || '').toUpperCase();
        } catch {
          return '';
        }
      })();
      const [cRes, dRes, rRes, chRes] = await Promise.all([
        dpdpService.getMyConsent(),
        dpdpService.getDpoContact(),
        dpdpService.getMyRequests(),
        storedRole === 'PARENT' ? parentService.getChildren().catch(() => []) : Promise.resolve([]),
      ]);
      const rawList = Array.isArray(chRes) ? chRes : chRes?.children || chRes?.data || [];
      // F15-02: /parent/children returns parent-link rows with the child under `student`.
      const chList = rawList
        .map((row) => (row?.student ? { ...row.student, id: row.student.id || row.studentId } : row))
        .filter((c) => c && c.id);
      setChildren(chList);
      if (chList.length > 0 && !selectedChildId) {
        setSelectedChildId(chList[0].id);
      }
      setConsentState(cRes || null);
      if (cRes?.latestConsent?.purposes) {
        setPurposes({
          academic: true,
          photos: Boolean(cRes.latestConsent.purposes.photos),
          marketing: Boolean(cRes.latestConsent.purposes.marketing),
        });
      }
      setDpoContact(dRes || null);
      setRequests(Array.isArray(rRes) ? rRes : []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load privacy settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveConsent = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await dpdpService.recordConsent({
        noticeVersion: consentState?.notice?.version || '1.0',
        purposes,
        ...(selectedChildId ? { studentId: selectedChildId } : {}),
      });
      const selChild = children.find((c) => c.id === selectedChildId);
      setSuccess(selChild ? `Consent preferences saved for ${selChild.firstName} ${selChild.lastName || ''} (${selChild.rollNumber}).` : 'Consent preferences saved.');
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save consent.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await dpdpService.createRequest(reqForm);
      setSuccess('Your data request has been submitted to the DPO.');
      setReqForm({ type: 'ACCESS', details: '' });
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to submit data request.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="card border-0 shadow-sm p-4 text-center text-muted">Loading privacy dashboard...</div>;
  }

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">My Data &amp; Privacy (DPDP)</h4>
        <p className="text-muted mb-0">Review institutional privacy notice, manage consent, or submit a data request.</p>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="row g-4">
        <div className="col-lg-6">
          <div className="card border-0 shadow-sm p-4 mb-4">
            <h6 className="fw-bold mb-2">
              {consentState?.notice?.title || 'Privacy Notice'}
              {consentState?.notice?.version && <span className="badge bg-info-subtle text-info ms-2">v{consentState.notice.version}</span>}
            </h6>
            <p className="small text-muted" style={{ whiteSpace: 'pre-wrap' }}>
              {consentState?.notice?.body || 'Personal data is processed strictly for academic administration, examinations, and statutory compliance.'}
            </p>

            <div className="border-top pt-3 mt-3">
              {children.length > 0 && (
                <div className="mb-3">
                  <label className="form-label fw-semibold small">Child / Student Consent For</label>
                  <select
                    className="form-select form-select-sm"
                    value={selectedChildId}
                    onChange={(e) => setSelectedChildId(e.target.value)}
                  >
                    {children.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.firstName} {ch.lastName || ''} ({ch.rollNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="fw-semibold small mb-2">
                {children.length > 0
                  ? `Consent Preferences for ${(() => { const c = children.find((x) => x.id === selectedChildId); return c ? `${c.firstName} ${c.lastName || ''}`.trim() : 'Child'; })()}`
                  : 'Consent Preferences'}
              </div>
              <div className="form-check mb-1">
                <input type="checkbox" className="form-check-input" checked disabled />
                <label className="form-check-label small">Academic &amp; Statutory Processing (Required)</label>
              </div>
              <div className="form-check mb-1">
                <input
                  id="photosConsent"
                  type="checkbox"
                  className="form-check-input"
                  checked={purposes.photos}
                  onChange={(e) => setPurposes((p) => ({ ...p, photos: e.target.checked }))}
                />
                <label htmlFor="photosConsent" className="form-check-label small">Campus Event Photos &amp; Media</label>
              </div>
              <div className="form-check mb-3">
                <input
                  id="mktConsent"
                  type="checkbox"
                  className="form-check-input"
                  checked={purposes.marketing}
                  onChange={(e) => setPurposes((p) => ({ ...p, marketing: e.target.checked }))}
                />
                <label htmlFor="mktConsent" className="form-check-label small">Alumni Newsletters &amp; Announcements</label>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveConsent} disabled={saving}>
                {saving ? 'Saving...' : 'Save Consent Preferences'}
              </button>
            </div>
          </div>

          {dpoContact && (dpoContact.name || dpoContact.email) && (
            <div className="card border-0 shadow-sm p-4">
              <h6 className="fw-bold mb-2">Data Protection Officer (DPO)</h6>
              <div className="small">{dpoContact.name}</div>
              <div className="small text-muted">{dpoContact.email} {dpoContact.phone ? `• ${dpoContact.phone}` : ''}</div>
            </div>
          )}
        </div>

        <div className="col-lg-6">
          <form className="card border-0 shadow-sm p-4 mb-4" onSubmit={handleSubmitRequest}>
            <h6 className="fw-bold mb-3">Raise a Data Principal Request</h6>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Request Type</label>
              <select className="form-select" value={reqForm.type} onChange={(e) => setReqForm((p) => ({ ...p, type: e.target.value }))}>
                <option value="ACCESS">Access My Personal Data</option>
                <option value="CORRECTION">Request Data Correction</option>
                <option value="ERASURE">Request Data Erasure</option>
                <option value="WITHDRAW_CONSENT">Withdraw Optional Consent</option>
              </select>
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Details</label>
              <textarea rows={3} className="form-control" value={reqForm.details} onChange={(e) => setReqForm((p) => ({ ...p, details: e.target.value }))} />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>Submit Request</button>
          </form>

          <div className="card border-0 shadow-sm p-4">
            <h6 className="fw-bold mb-3">My Requests ({requests.length})</h6>
            {requests.length === 0 ? (
              <p className="small text-muted mb-0">No requests raised yet.</p>
            ) : (
              requests.map((r) => (
                <div key={r.id} className="border rounded p-2 mb-2">
                  <div className="d-flex justify-content-between">
                    <span className="fw-semibold small">{r.type}</span>
                    <span className="badge bg-info-subtle text-info">{r.status}</span>
                  </div>
                  <div className="small text-muted">Submitted {formatDate(r.createdAt)} &bull; Due {formatDate(r.dueBy)}</div>
                  {r.resolution && <div className="small text-success mt-1">{r.resolution}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MyPrivacyPage;

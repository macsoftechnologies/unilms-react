import React, { useState, useEffect } from 'react';
import { dpdpService } from '../services/dpdp.service';

const DpdpConsentGate = () => {
  const [state, setState] = useState(null);
  const [photos, setPhotos] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    dpdpService.getMyConsent()
      .then((res) => {
        if (active && res?.needsConsent && res?.notice) {
          setState(res);
        }
      })
      .catch(() => {
        // Ignore if user has no tenant or DPDP not configured yet
      });
    return () => { active = false; };
  }, []);

  if (!state?.needsConsent || !state?.notice) return null;

  const handleAccept = async (e) => {
    e.preventDefault();
    if (!accepted) {
      setError('Please tick the box to accept the institutional privacy notice.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await dpdpService.recordConsent({
        noticeVersion: state.notice.version,
        purposes: { academic: true, photos, marketing },
      });
      setState(null);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to record consent.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal d-block"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.8)', zIndex: 10999, backdropFilter: 'blur(4px)' }}
    >
      <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <form className="modal-content shadow-lg border-0" onSubmit={handleAccept}>
          <div className="modal-header bg-primary text-white">
            <h5 className="modal-title fw-bold mb-0">
              <i className="fa-solid fa-user-shield me-2"></i>
              {state.notice.title} (v{state.notice.version})
            </h5>
          </div>
          <div className="modal-body">
            <p className="small text-muted mb-2">
              Under the Digital Personal Data Protection (DPDP) framework, please review and accept this privacy notice before continuing.
            </p>
            <div className="border rounded p-3 bg-light mb-3" style={{ maxHeight: '220px', overflowY: 'auto', whiteSpace: 'pre-wrap', fontSize: '13.5px' }}>
              {state.notice.body}
            </div>

            {error && <div className="alert alert-danger py-2 small">{error}</div>}

            <div className="mb-2 fw-semibold small">Optional Processing Purposes:</div>
            <div className="form-check mb-1">
              <input id="gatePhotos" type="checkbox" className="form-check-input" checked={photos} onChange={(e) => setPhotos(e.target.checked)} />
              <label htmlFor="gatePhotos" className="form-check-label small">Campus event photos &amp; institutional media</label>
            </div>
            <div className="form-check mb-3">
              <input id="gateMarketing" type="checkbox" className="form-check-input" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
              <label htmlFor="gateMarketing" className="form-check-label small">Alumni newsletters &amp; announcements</label>
            </div>

            <div className="form-check border-top pt-3">
              <input id="gateAccept" type="checkbox" className="form-check-input" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
              <label htmlFor="gateAccept" className="form-check-label fw-semibold small">
                I have read and accept the Privacy Notice for academic &amp; institutional processing. *
              </label>
            </div>
          </div>
          <div className="modal-footer">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Recording Consent...' : 'Accept & Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DpdpConsentGate;

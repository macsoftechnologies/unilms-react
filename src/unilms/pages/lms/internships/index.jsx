import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import placementsService from '../../../services/placements.service';
import filesService from '../../../services/files.service';
import InternshipStepper from '../../../components/InternshipStepper';

// Student: open internships posted by the TPO, and the student's own applications.
// Flow: Apply → TPO selects → student accepts (or declines) → workspace with milestones.

const STATUS_STYLE = {
  Applied: { bg: '#FEF3C7', fg: '#B45309', text: 'Applied — under review' },
  Selected: { bg: '#DBEAFE', fg: '#1D4ED8', text: 'Selected — please respond' },
  Accepted: { bg: '#D1FAE5', fg: '#047857', text: 'Internship in progress' },
  Completed: { bg: '#EDE9FE', fg: '#6D28D9', text: 'Completed' },
  Rejected: { bg: '#FEE2E2', fg: '#B91C1C', text: 'Not selected' },
  Declined: { bg: '#F1F5F9', fg: '#475569', text: 'You declined' },
};

const money = (n) => (Number(n) > 0 ? `₹${Number(n).toLocaleString('en-IN')}/mo` : 'Unpaid');
const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '—');

const LmsInternshipsIndex = () => {
  const [loading, setLoading] = useState(true);
  const [openings, setOpenings] = useState([]);
  const [onlyEligible, setOnlyEligible] = useState(true);
  const [myApps, setMyApps] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);
  const [respondModal, setRespondModal] = useState(null); // { app, decision }
  const [joiningFileId, setJoiningFileId] = useState('');
  const [joiningFileName, setJoiningFileName] = useState('');
  const [joiningUploading, setJoiningUploading] = useState(false);
  const [joiningUploadError, setJoiningUploadError] = useState('');
  const [declineReason, setDeclineReason] = useState('');

  const showToast = (msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  };

  const load = async () => {
    setLoading(true);
    const [postRes, appRes] = await Promise.allSettled([placementsService.getInternships(), placementsService.getMyInternshipApplications()]);
    setOpenings(postRes.status === 'fulfilled' && Array.isArray(postRes.value) ? postRes.value : []);
    setMyApps(appRes.status === 'fulfilled' && Array.isArray(appRes.value) ? appRes.value : []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const appliedPostingIds = useMemo(() => new Set(myApps.map((a) => a.postingId)), [myApps]);
  const active = myApps.find((a) => ['Selected', 'Accepted', 'Completed'].includes(a.status));

  const openRespondModal = (app, decision) => {
    setRespondModal({ app, decision });
    setJoiningFileId('');
    setJoiningFileName('');
    setJoiningUploadError('');
    setDeclineReason('');
  };

  const handleConfirmRespond = async (e) => {
    e.preventDefault();
    if (!respondModal) return;
    const { app, decision } = respondModal;
    if (decision === 'Declined' && !declineReason.trim()) {
      showToast('Please provide a brief reason for declining.', 'err');
      return;
    }
    setBusyId(app.id);
    try {
      await placementsService.respondToInternship(app.id, decision, {
        ...(joiningFileId ? { joiningLetterFileId: joiningFileId } : {}),
        ...(declineReason.trim() ? { reason: declineReason.trim(), declineReason: declineReason.trim() } : {}),
      });
      showToast(decision === 'Accepted' ? 'Accepted. Your workspace and milestones are now open.' : 'You declined this internship.');
      setRespondModal(null);
      await load();
    } catch (e) {
      showToast(e?.response?.data?.message || e?.message || 'Could not save your response.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  const card = { background: 'var(--surface, #fff)', border: '1px solid var(--border, var(--c-border))', borderRadius: '12px', padding: '14px 16px' };

  return (
    <>
      <div className="lms-page-header">
        <h1>
          <i className="fa-solid fa-briefcase me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i> Internships
        </h1>
        <p>Apply to internships posted by your placement office and track your applications.</p>
      </div>

      {toast && (
        <div style={{ background: toast.kind === 'err' ? '#FEF2F2' : '#ECFDF5', color: toast.kind === 'err' ? '#B91C1C' : '#047857', padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', fontWeight: 600, fontSize: '13px' }}>
          {toast.msg}
        </div>
      )}

      {active && (
        <div style={{ ...card, marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderLeft: '4px solid #4F46E5' }}>
          <div>
            <div style={{ fontWeight: 700 }}>
              {active.posting?.roleTitle} · {active.posting?.companyName}
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>{(STATUS_STYLE[active.status] || {}).text}</div>
          </div>
          <Link to="/unilms/lms/internships/workspace" className="btn btn-primary" style={{ borderRadius: '8px', fontWeight: 700 }}>
            Open workspace
          </Link>
        </div>
      )}

      <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '6px 0 10px' }}>My applications</h3>
      {loading ? (
        <div style={{ ...card, color: 'var(--c-text-muted)' }}>Loading…</div>
      ) : myApps.length === 0 ? (
        <div style={{ ...card, color: 'var(--c-text-muted)', marginBottom: '18px' }}>You have not applied to any internship yet.</div>
      ) : (
        <div style={{ display: 'grid', gap: '10px', marginBottom: '20px' }}>
          {myApps.map((a) => {
            const st = STATUS_STYLE[a.status] || STATUS_STYLE.Declined;
            return (
              <div key={a.id} style={{ ...card, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <InternshipStepper app={a} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', width: '100%' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>
                    {a.posting?.roleTitle} · {a.posting?.companyName}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                    Applied {day(a.createdAt)} · {money(a.posting?.stipendAmount)}
                    {a.mentor ? ` · Mentor: ${a.mentor.firstName} ${a.mentor.lastName || ''}` : ''}
                  </div>
                  {a.status === 'Rejected' && (a.rejectionReason || a.remarks) && (
                    <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', marginTop: '3px' }}>
                      Reason: {a.rejectionReason || a.remarks}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ background: st.bg, color: st.fg, padding: '3px 9px', borderRadius: '6px', fontWeight: 700, fontSize: '12px' }}>{st.text}</span>
                  {a.offerLetterFileId && (
                    <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '6px' }} onClick={() => filesService.downloadFile(a.offerLetterFileId, 'offer-letter.pdf')}>
                      Offer PDF
                    </button>
                  )}
                  {a.joiningLetterFileId && (
                    <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '6px' }} onClick={() => filesService.downloadFile(a.joiningLetterFileId, 'joining-letter.pdf')}>
                      Joining PDF
                    </button>
                  )}
                  {a.status === 'Selected' && (
                    <>
                      <button type="button" disabled={busyId === a.id} className="btn btn-primary" style={{ padding: '5px 12px', fontSize: '12px', borderRadius: '6px' }} onClick={() => openRespondModal(a, 'Accepted')}>
                        Accept
                      </button>
                      <button type="button" disabled={busyId === a.id} className="btn btn-outline" style={{ padding: '5px 12px', fontSize: '12px', borderRadius: '6px', color: 'var(--c-danger-fg)' }} onClick={() => openRespondModal(a, 'Declined')}>
                        Decline
                      </button>
                    </>
                  )}
                </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', margin: '6px 0 10px' }}>
        <h3 style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>Open internships</h3>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700, color: 'var(--c-text)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={onlyEligible}
            onChange={(e) => setOnlyEligible(e.target.checked)}
          />
          Show only eligible
        </label>
      </div>
      {loading ? (
        <div style={{ ...card, color: 'var(--c-text-muted)' }}>Loading…</div>
      ) : openings.filter((p) => !onlyEligible || p.eligibility?.eligible !== false).length === 0 ? (
        <div style={{ ...card, color: 'var(--c-text-muted)' }}>
          {openings.length > 0 && onlyEligible
            ? 'No eligible internships right now. Uncheck "Show only eligible" to view all openings.'
            : 'No internships are open right now. Your placement office will post new ones here.'}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
          {openings
            .filter((p) => !onlyEligible || p.eligibility?.eligible !== false)
            .map((p) => {
            const existingApp = myApps.find((a) => a.postingId === p.id);
            const applied = Boolean(existingApp);
            const full = Number(p.availableSeats) <= 0;
            const notEligible = p.eligibility && p.eligibility.eligible === false;
            const eligParts = [];
            if (p.minCgpa !== null && p.minCgpa !== undefined) eligParts.push(`Min CGPA ${p.minCgpa}`);
            if (p.maxBacklogs !== null && p.maxBacklogs !== undefined) eligParts.push(`Max Backlogs ${p.maxBacklogs}`);
            if (p.eligibleYear) eligParts.push(`Year ${p.eligibleYear}`);
            if (p.applicationDeadline) eligParts.push(`Deadline ${day(p.applicationDeadline)}`);
            return (
              <div key={p.id} style={card}>
                <div style={{ fontWeight: 700 }}>{p.roleTitle}</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--c-text)' }}>{p.companyName}</div>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', margin: '6px 0 10px', lineHeight: 1.6 }}>
                  {p.workMode}
                  {p.location ? ` · ${p.location}` : ''}
                  <br />
                  {money(p.stipendAmount)} · {p.availableSeats}/{p.totalSeats} seats left
                  <br />
                  {p.startDate ? `${day(p.startDate)} – ${day(p.endDate)}` : 'Dates to be announced'}
                  {Array.isArray(p.milestones) && p.milestones.length ? ` · ${p.milestones.length} milestones` : ''}
                  {eligParts.length > 0 && (
                    <>
                      <br />
                      <span style={{ color: 'var(--c-text)', fontWeight: 600 }}>Eligibility: {eligParts.join(' · ')}</span>
                    </>
                  )}
                  {Array.isArray(p.milestones) && p.milestones.length > 0 && (
                    <div style={{ marginTop: '4px', fontSize: '12px', color: 'var(--c-text)' }}>
                      {p.milestones.map((m, idx) => (
                        <div key={m.id || idx}>
                          • {m.title} ({m.weight}%{m.dueDate ? `, due ${day(m.dueDate)}` : ''})
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {notEligible && (
                  <div style={{ marginBottom: '10px', padding: '6px 10px', borderRadius: '8px', background: 'var(--c-surface-subtle)', color: 'var(--c-text)', fontSize: '12px', fontWeight: 700 }}>
                    Not eligible: {p.eligibility.reasons.join('; ')}
                  </div>
                )}
                {applied ? (
                  <span style={{ fontSize: '12px', fontWeight: 700, color: existingApp.status === 'Completed' ? '#6D28D9' : existingApp.status === 'Rejected' ? '#B91C1C' : '#047857' }}>
                    {existingApp.status}
                  </span>
                ) : notEligible ? (
                  <button type="button" disabled className="btn btn-outline-secondary" style={{ padding: '6px 14px', fontSize: '12.5px', borderRadius: '8px', opacity: 0.6, cursor: 'not-allowed' }}>
                    Not eligible
                  </button>
                ) : full ? (
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)' }}>All seats filled</span>
                ) : (
                  <Link to={`/unilms/lms/internships/apply?id=${p.id}`} className="btn btn-primary" style={{ padding: '6px 14px', fontSize: '12.5px', borderRadius: '8px' }}>
                    Apply
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}

      {respondModal && (
        <div onClick={() => setRespondModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '460px', background: 'var(--c-surface)', borderRadius: '14px', padding: '22px' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 700 }}>
              {respondModal.decision === 'Accepted' ? 'Accept Internship Offer' : 'Decline Internship Offer'}
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--c-text-muted)' }}>
              {respondModal.app.posting?.roleTitle} at <strong>{respondModal.app.posting?.companyName}</strong>
            </p>
            <form onSubmit={handleConfirmRespond} style={{ display: 'grid', gap: '12px' }}>
              {respondModal.decision === 'Accepted' ? (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Joining Letter / Signed Offer PDF (Optional)</label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setJoiningUploading(true);
                      setJoiningUploadError('');
                      try {
                        const uploaded = await filesService.uploadFile(f, 'internship');
                        setJoiningFileId(uploaded.id);
                        setJoiningFileName(uploaded.originalName || f.name);
                        showToast('Joining letter uploaded.');
                      } catch (err) {
                        const msg = err?.response?.data?.message || 'Upload failed.';
                        setJoiningFileId('');
                        setJoiningFileName('');
                        setJoiningUploadError(msg);
                        showToast(msg, 'err');
                      } finally {
                        setJoiningUploading(false);
                      }
                    }}
                  />
                  {joiningFileName && <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '4px' }}>Attached: {joiningFileName}</div>}
                  {joiningUploadError && <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', marginTop: '4px', fontWeight: 600 }}>{joiningUploadError}</div>}
                </div>
              ) : (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Reason for declining *</label>
                  <textarea
                    rows={3}
                    required
                    value={declineReason}
                    onChange={(e) => setDeclineReason(e.target.value)}
                    placeholder="Explain why you are declining this offer..."
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setRespondModal(null)}>Cancel</button>
                <button type="submit" disabled={busyId === respondModal.app.id || joiningUploading} className="btn btn-primary" style={{ background: respondModal.decision === 'Accepted' ? '#059669' : '#DC2626', color: '#fff', border: 'none' }}>
                  {joiningUploading ? 'Uploading...' : respondModal.decision === 'Accepted' ? 'Confirm Acceptance' : 'Confirm Decline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default LmsInternshipsIndex;

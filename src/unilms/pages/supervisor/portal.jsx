import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import placementsService from '../../services/placements.service';
import { formatDate } from '../../utils/date';

const SupervisorPortal = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [portalData, setPortalData] = useState(null);
  const [scores, setScores] = useState({});
  const [feedbacks, setFeedbacks] = useState({});
  const [toastMsg, setToastMsg] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [finalEval, setFinalEval] = useState({ attendanceRating: 5, technicalRating: 5, teamworkRating: 5, communicationRating: 5, comments: '' });
  const [savingFinal, setSavingFinal] = useState(false);

  const loadPortal = async () => {
    if (!token) {
      setError('A valid supervisor link token is required.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await placementsService.getSupervisorPortal(token);
      setPortalData(res);
    } catch (err) {
      setError(err?.response?.data?.message || 'Supervisor link is invalid, expired, or has been revoked.');
      setPortalData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortal();
  }, [token]);

  const handleScore = async (submissionId, decision = 'Approved') => {
    const isRevision = decision === 'Revision Requested';
    const scoreVal = Number(scores[submissionId]);
    if (!isRevision && (scores[submissionId] === undefined || scores[submissionId] === '' || !Number.isFinite(scoreVal) || scoreVal < 0 || scoreVal > 100)) {
      setToastMsg('Please enter a score between 0 and 100.');
      return;
    }
    if (isRevision && !String(feedbacks[submissionId] || '').trim()) {
      setToastMsg('Please enter feedback comments when requesting a revision.');
      return;
    }
    setSavingId(submissionId);
    setToastMsg('');
    try {
      await placementsService.scoreMilestoneAsSupervisor(token, submissionId, {
        ...(Number.isFinite(scoreVal) ? { score: scoreVal } : {}),
        feedback: feedbacks[submissionId] || '',
        decision,
      });
      setToastMsg(isRevision ? 'Revision requested from student.' : 'Milestone evaluation saved.');
      await loadPortal();
    } catch (err) {
      setToastMsg(err?.response?.data?.message || 'Failed to save milestone evaluation.');
    } finally {
      setSavingId(null);
    }
  };

  const handleSubmitFinalEval = async (e) => {
    e.preventDefault();
    setSavingFinal(true);
    try {
      await placementsService.submitSupervisorFinalEval(token, finalEval);
      setToastMsg('Final supervisor evaluation submitted. Thank you!');
      await loadPortal();
    } catch (err) {
      setToastMsg(err?.response?.data?.message || 'Failed to submit final evaluation.');
    } finally {
      setSavingFinal(false);
    }
  };

  if (loading) {
    return <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>Verifying supervisor access...</div>;
  }

  if (error || !portalData) {
    return (
      <div className="container" style={{ maxWidth: '680px', margin: '48px auto', padding: '32px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '16px', textAlign: 'center', color: '#991b1b' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '8px' }}>Access Unavailable</h2>
        <p style={{ margin: 0, fontSize: '14px' }}>{error}</p>
      </div>
    );
  }

  const studentName = `${portalData.student?.firstName || ''} ${portalData.student?.lastName || ''}`.trim();
  const subByMilestone = new Map((portalData.submissions || []).map((s) => [s.milestoneId, s]));

  return (
    <div className="container" style={{ maxWidth: '980px', margin: '24px auto', padding: '0 16px' }}>
      <div style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)', color: '#fff', padding: '28px', borderRadius: '16px', marginBottom: '20px' }}>
        <div style={{ fontSize: '12px', color: '#c7d2fe', fontWeight: 700, marginBottom: '6px' }}>
          Industry Supervisor Portal {portalData.supervisorName ? `• ${portalData.supervisorName}` : ''}
        </div>
        <h1 style={{ fontSize: '22px', fontWeight: 800, margin: '0 0 6px' }}>
          {portalData.posting?.companyName} — {portalData.posting?.roleTitle}
        </h1>
        <div style={{ fontSize: '14px', color: '#e0e7ff' }}>
          Mentee: <strong>{studentName}</strong> ({portalData.student?.rollNumber})
        </div>
      </div>

      {toastMsg && (
        <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', fontSize: '13px', fontWeight: 600 }}>
          {toastMsg}
        </div>
      )}

      <div style={{ display: 'grid', gap: '16px' }}>
        {(portalData.milestones || []).map((m, idx) => {
          const sub = subByMilestone.get(m.id);
          return (
            <div key={m.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>
                  Milestone {idx + 1}: {m.title}
                </h3>
                <span style={{ fontSize: '12px', fontWeight: 700, color: sub ? '#059669' : '#64748b' }}>
                  {sub ? sub.status : 'Not submitted yet'}
                </span>
              </div>
              {m.description && <p style={{ fontSize: '13px', color: '#475569', marginBottom: '12px' }}>{m.description}</p>}

              {sub && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px' }}>
                  <div style={{ fontSize: '13px', marginBottom: '8px' }}>
                    <strong>Student Note:</strong> {sub.note || '—'}
                    {sub.submittedAt && (
                      <span style={{ color: '#64748b', fontSize: '12px', marginLeft: '8px' }}>
                        (Submitted {new Date(sub.submittedAt).toLocaleDateString('en-GB')})
                      </span>
                    )}
                  </div>
                  {sub.file && (
                    <div style={{ fontSize: '13px', marginBottom: '8px' }}>
                      <strong>Deliverable File:</strong>{' '}
                      <a href={`/api/files/${sub.file.id}`} target="_blank" rel="noreferrer">
                        {sub.file.originalName || 'Download Deliverable'}
                      </a>
                    </div>
                  )}
                  {sub.supervisorStatus === 'Approved' && (
                    <div style={{ fontSize: '13px', color: '#065f46', fontWeight: 600, marginBottom: '8px' }}>
                      Your Score: {sub.supervisorScore}/100 {sub.supervisorFeedback ? `• ${sub.supervisorFeedback}` : ''}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="Score (0-100)"
                        value={scores[sub.id] ?? (sub.supervisorScore ?? '')}
                        onChange={(e) => setScores((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                        style={{ width: '130px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                      />
                      <input
                        type="text"
                        placeholder="Evaluation feedback..."
                        value={feedbacks[sub.id] ?? (sub.supervisorFeedback ?? '')}
                        onChange={(e) => setFeedbacks((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                        style={{ flex: 1, minWidth: '220px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={savingId === sub.id}
                        onClick={() => handleScore(sub.id, 'Approved')}
                      >
                        {savingId === sub.id ? 'Saving...' : sub.supervisorStatus === 'Approved' ? 'Update Score' : 'Approve & Score'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ color: '#DC2626', borderColor: '#FECACA' }}
                        disabled={savingId === sub.id}
                        onClick={() => handleScore(sub.id, 'Revision Requested')}
                      >
                        Request Revision
                      </button>
                    </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Industry Supervisor Final Evaluation Form */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '22px', marginTop: '20px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 8px' }}>Supervisor Final Evaluation Form</h3>
        {portalData.finalEval ? (
          <div style={{ padding: '18px', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '12px', color: '#065F46' }}>
            <div style={{ fontSize: '15px', fontWeight: 800, marginBottom: '6px' }}>
              Evaluation submitted — thank you!
            </div>
            <div style={{ fontSize: '13px', fontWeight: 600 }}>
              Submitted on {formatDate(portalData.finalEval.submittedAt)} —
              Attendance: {portalData.finalEval.attendanceRating}/5, Technical: {portalData.finalEval.technicalRating}/5,
              Teamwork: {portalData.finalEval.teamworkRating}/5, Communication: {portalData.finalEval.communicationRating}/5
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitFinalEval} style={{ display: 'grid', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
              {[
                ['attendanceRating', 'Attendance & Punctuality (1-5)'],
                ['technicalRating', 'Technical Competency (1-5)'],
                ['teamworkRating', 'Teamwork & Ethics (1-5)'],
                ['communicationRating', 'Communication Skills (1-5)'],
              ].map(([key, label]) => (
                <div key={key}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>{label}</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={finalEval[key]}
                    onChange={(e) => setFinalEval((prev) => ({ ...prev, [key]: e.target.value }))}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  />
                </div>
              ))}
            </div>
            <textarea
              rows={3}
              placeholder="Overall performance comments & recommendation..."
              value={finalEval.comments}
              onChange={(e) => setFinalEval((prev) => ({ ...prev, comments: e.target.value }))}
              style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={savingFinal}>
                {savingFinal ? 'Submitting...' : 'Submit Final Evaluation'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default SupervisorPortal;

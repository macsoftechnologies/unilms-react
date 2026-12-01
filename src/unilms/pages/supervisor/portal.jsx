import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import placementsService from '../../services/placements.service';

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

  const handleScore = async (submissionId) => {
    const scoreVal = Number(scores[submissionId]);
    if (!Number.isFinite(scoreVal) || scoreVal < 0 || scoreVal > 100) {
      setToastMsg('Please enter a score between 0 and 100.');
      return;
    }
    setSavingId(submissionId);
    setToastMsg('');
    try {
      await placementsService.scoreMilestoneAsSupervisor(token, submissionId, {
        score: scoreVal,
        feedback: feedbacks[submissionId] || '',
      });
      setToastMsg('Milestone score and feedback saved.');
      await loadPortal();
    } catch (err) {
      setToastMsg(err?.response?.data?.message || 'Failed to save milestone evaluation.');
    } finally {
      setSavingId(null);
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
                  </div>
                  {sub.status === 'Reviewed' ? (
                    <div style={{ fontSize: '13px', color: '#065f46', fontWeight: 600 }}>
                      Scored: {sub.score}/100 {sub.feedback ? `• ${sub.feedback}` : ''}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="Score (0-100)"
                        value={scores[sub.id] ?? ''}
                        onChange={(e) => setScores((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                        style={{ width: '130px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                      />
                      <input
                        type="text"
                        placeholder="Evaluation feedback..."
                        value={feedbacks[sub.id] ?? ''}
                        onChange={(e) => setFeedbacks((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                        style={{ flex: 1, minWidth: '220px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={savingId === sub.id}
                        onClick={() => handleScore(sub.id)}
                      >
                        {savingId === sub.id ? 'Saving...' : 'Submit Score'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SupervisorPortal;

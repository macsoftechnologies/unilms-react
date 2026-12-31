import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { internshipV2Service } from '../../services/internshipV2.service';

export default function SupervisorV2Portal() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [invalidMsg, setInvalidMsg] = useState('');
  const [loadError, setLoadError] = useState('');
  const [banner, setBanner] = useState(null);
  const [companyTask, setCompanyTask] = useState({ milestoneId: '', title: '', description: '', expectedOutput: '', estimatedHours: 4, submissionType: 'FILE' });
  const [midReview, setMidReview] = useState({ rating: 5, review: '' });
  const [finalSignoff, setFinalSignoff] = useState({ attendance: 5, technical: 5, teamwork: 5, communication: 5, statement: '' });
  const [commentBySub, setCommentBySub] = useState({});
  const [signoffBySub, setSignoffBySub] = useState({});
  const [changesModal, setChangesModal] = useState(null); // { subId, reason }

  const load = async () => {
    try {
      const res = await internshipV2Service.supervisorReq('GET', '/portal', token);
      setData(res);
      if (res.milestones?.length && !companyTask.milestoneId) {
        setCompanyTask((p) => ({ ...p, milestoneId: res.milestones[0].id }));
      }
      setInvalidMsg('');
      setLoadError('');
    } catch (err) {
      // Only a rejected token means the link is invalid; anything else is a temporary problem.
      if (err?.status === 401 || err?.status === 403 || err?.status === 404) {
        setInvalidMsg(err.message || 'This supervisor link is no longer valid.');
      } else {
        setLoadError(err?.message || 'Something went wrong while opening the portal.');
      }
    }
  };

  useEffect(() => { if (token) load(); }, [token]);

  if (invalidMsg) {
    return (
      <div style={{ maxWidth: '520px', margin: '80px auto', padding: '20px', background: 'var(--c-surface)', borderRadius: '14px', border: '1px solid #FECACA', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--c-danger-fg)', marginTop: 0 }}>Link No Longer Valid</h2>
        <p style={{ color: 'var(--c-text)' }}>{invalidMsg}</p>
      </div>
    );
  }
  if (loadError && !data) {
    return (
      <div style={{ maxWidth: '520px', margin: '80px auto', padding: '20px', background: 'var(--c-surface)', borderRadius: '14px', border: '1px solid #FDE68A', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--c-warning-fg)', marginTop: 0 }}>Can't open the portal right now</h2>
        <p style={{ color: 'var(--c-text)' }}>{loadError}</p>
        <button type="button" onClick={() => { setLoadError(''); load(); }} style={{ background: 'var(--c-brand)', color: '#fff', border: 0, borderRadius: '8px', padding: '9px 18px', fontWeight: 600, cursor: 'pointer' }}>Try again</button>
      </div>
    );
  }
  if (!data) return <div style={{ padding: '28px', textAlign: 'center' }}>Loading supervisor portal...</div>;

  const { application: app, milestones } = data;
  const readOnly = Boolean(app.supervisorFinalSignedAt);

  return (
    <div style={{ maxWidth: '1040px', margin: '24px auto', padding: '0 16px' }}>
      <div style={{ background: '#1E1B4B', color: '#fff', padding: '20px 24px', borderRadius: '14px', marginBottom: '18px' }}>
        <h2 style={{ margin: 0 }}>External Supervisor Portal</h2>
        <p style={{ margin: '6px 0 0', opacity: 0.9 }}>
          Student: <strong>{app.student?.firstName} {app.student?.lastName || ''}</strong> ({app.student?.rollNumber}) • {app.posting?.companyName} — {app.posting?.roleTitle}
        </p>
        {readOnly && <div style={{ marginTop: '8px', background: '#059669', display: 'inline-block', padding: '4px 10px', borderRadius: '6px', fontSize: '12px' }}>Final Sign-off Submitted (Read-only)</div>}
      </div>

      {banner && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', background: banner.type === 'error' ? '#FEE2E2' : '#ECFDF5', color: banner.type === 'error' ? '#991B1B' : '#065F46' }}>
          {banner.text}
        </div>
      )}

      {milestones.map((m) => (
        <div key={m.id} style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', marginBottom: '14px' }}>
          <h4 style={{ margin: '0 0 10px' }}>{m.order}. {m.title} {m.isMidpointGate && <span style={{ fontSize: '12px', background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', padding: '2px 8px', borderRadius: '6px' }}>Midpoint Gate</span>}</h4>
          {(m.tasks || []).map((t) => {
            const sub = t.submission;
            return (
              <div key={t.id} style={{ padding: '12px', background: 'var(--c-surface-subtle)', borderRadius: '10px', marginBottom: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{t.title}</strong>
                  {(() => {
                    const STATUS_LABELS = { NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', DONE: 'Done', CHANGES_REQUESTED: 'Changes requested' };
                    const SUP_LABELS = { PENDING: 'Pending sign-off', SIGNED_OFF: 'Signed off', CHANGES_REQUESTED: 'Changes requested' };
                    const stLabel = STATUS_LABELS[sub?.status || 'NOT_STARTED'] || sub?.status || 'Not started';
                    const supLabel = SUP_LABELS[sub?.supervisorStatus || 'PENDING'] || sub?.supervisorStatus || 'Pending sign-off';
                    return <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text)' }}>{stLabel} · {supLabel}</span>;
                  })()}
                </div>
                {sub && (
                  <div style={{ marginTop: '8px', fontSize: '13px' }}>
                    {sub.text && <div><strong>Submission:</strong> {sub.text}</div>}
                    {sub.linkUrl && <div><strong>Link:</strong> <a href={sub.linkUrl} target="_blank" rel="noreferrer">{sub.linkUrl}</a></div>}
                    {sub.fileId && (
                      <div>
                        <strong>Uploaded File:</strong>{' '}
                        <a
                          href={`${import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1'}/files/${sub.fileId}/download`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open / Download Attachment
                        </a>
                      </div>
                    )}
                    <div><strong>Hours Logged:</strong> {(Number(sub.trackedSeconds || 0) / 3600).toFixed(2)}h</div>
                    {!readOnly && sub.status !== 'NOT_STARTED' && (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          placeholder="Score (0-100)"
                          value={signoffBySub[sub.id]?.score ?? sub.supervisorScore ?? ''}
                          onChange={(e) => setSignoffBySub({
                            ...signoffBySub,
                            [sub.id]: { ...(signoffBySub[sub.id] || {}), score: e.target.value },
                          })}
                          className="form-control form-control-sm"
                          style={{ width: '120px' }}
                        />
                        <input
                          placeholder="Sign-off feedback..."
                          value={signoffBySub[sub.id]?.feedback ?? sub.supervisorFeedback ?? ''}
                          onChange={(e) => setSignoffBySub({
                            ...signoffBySub,
                            [sub.id]: { ...(signoffBySub[sub.id] || {}), feedback: e.target.value },
                          })}
                          className="form-control form-control-sm"
                          style={{ flex: 1, minWidth: '180px' }}
                        />
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          onClick={async () => {
                            const sf = signoffBySub[sub.id] || {};
                            const rawScore = sf.score !== undefined ? sf.score : sub.supervisorScore;
                            if (rawScore === undefined || rawScore === null || String(rawScore).trim() === '') {
                              setBanner({ type: 'error', text: 'Please enter a score (0-100) before signing off.' });
                              return;
                            }
                            const numScore = Number(rawScore);
                            if (Number.isNaN(numScore) || numScore < 0 || numScore > 100) {
                              setBanner({ type: 'error', text: 'Score must be between 0 and 100.' });
                              return;
                            }
                            try {
                              await internshipV2Service.supervisorReq('POST', `/submissions/${sub.id}/sign-off`, token, {
                                decision: 'SIGN_OFF',
                                score: numScore,
                                feedback: sf.feedback || undefined,
                              });
                              setBanner({ type: 'success', text: `Signed off "${t.title}".` });
                              load();
                            } catch (e) { setBanner({ type: 'error', text: e.message }); }
                          }}
                        >
                          Sign Off
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          onClick={() => setChangesModal({ subId: sub.id, reason: '' })}
                        >
                          Ask for Changes
                        </button>
                      </div>
                    )}
                    {(sub.comments || []).length > 0 && (
                      <div style={{ marginTop: '8px', padding: '8px 10px', background: 'var(--c-surface-subtle)', borderRadius: '6px', border: '1px solid var(--c-border)' }}>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text)', marginBottom: '4px' }}>Task Discussion</div>
                        {(sub.comments || []).map((c, idx) => (
                          <div key={c.id || idx} style={{ fontSize: '12px', marginBottom: '4px' }}>
                            <strong>{c.authorName || c.authorRole || 'Participant'}:</strong> {c.message}
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ marginTop: '8px', display: 'flex', gap: '6px' }}>
                      <input
                        placeholder="Add comment..."
                        value={commentBySub[sub.id] || ''}
                        onChange={(e) => setCommentBySub({ ...commentBySub, [sub.id]: e.target.value })}
                        className="form-control form-control-sm"
                      />
                      <button
                        type="button"
                        className="btn btn-outline-primary btn-sm"
                        onClick={async () => {
                          if (!commentBySub[sub.id]) return;
                          await internshipV2Service.supervisorReq('POST', `/submissions/${sub.id}/comments`, token, { message: commentBySub[sub.id] });
                          setCommentBySub({ ...commentBySub, [sub.id]: '' });
                          load();
                        }}
                      >
                        Send
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {(app.midSelfReview || app.finalReportNote || app.finalReportFileId) && (
        <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', marginBottom: '14px' }}>
          <h4 style={{ margin: '0 0 10px 0' }}>Student Self-Review &amp; Final Report</h4>
          {app.midSelfReview && (
            <div style={{ marginBottom: '10px', padding: '10px', background: 'var(--c-surface-subtle)', borderRadius: '8px', fontSize: '13px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px' }}>Midpoint Self-Review</div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{app.midSelfReview}</div>
            </div>
          )}
          {(app.finalReportNote || app.finalReportFileId) && (
            <div style={{ padding: '10px', background: 'var(--c-surface-subtle)', borderRadius: '8px', fontSize: '13px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px' }}>Final Report</div>
              {app.finalReportNote && <div style={{ whiteSpace: 'pre-wrap', marginBottom: '6px' }}>{app.finalReportNote}</div>}
              {app.finalReportFileId && (
                <a
                  href={`${import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1'}/files/${app.finalReportFileId}/download`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-outline-primary"
                >
                  Open Final Report Attachment
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {!readOnly && app.posting?.allowCompanyTasks && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!String(companyTask.title || '').trim()) {
              setBanner({ type: 'error', text: 'Enter a task title.' });
              return;
            }
            try {
              await internshipV2Service.supervisorReq('POST', '/tasks', token, companyTask);
              setCompanyTask({ ...companyTask, title: '', description: '', expectedOutput: '' });
              setBanner({ type: 'success', text: 'Company task added (awaiting faculty mentor approval).' });
              load();
            } catch (err) { setBanner({ type: 'error', text: err.message }); }
          }}
          style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', marginBottom: '14px', display: 'grid', gap: '8px' }}
        >
          <h4 style={{ margin: 0 }}>Add Company Task (for this student only)</h4>
          <select value={companyTask.milestoneId} onChange={(e) => setCompanyTask({ ...companyTask, milestoneId: e.target.value })} className="form-control">
            {milestones.map((m) => <option key={m.id} value={m.id}>{m.order}. {m.title}</option>)}
          </select>
          <input placeholder="Task title *" value={companyTask.title} onChange={(e) => setCompanyTask({ ...companyTask, title: e.target.value })} className="form-control" />
          <input placeholder="Expected output" value={companyTask.expectedOutput} onChange={(e) => setCompanyTask({ ...companyTask, expectedOutput: e.target.value })} className="form-control" />
          <button type="submit" className="btn btn-primary">Add Company Task</button>
        </form>
      )}

      {!readOnly && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
          {app.supervisorMidAt ? (
            <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '8px' }}>
              <h4 style={{ margin: 0 }}>Midpoint Review <span style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: 700 }}>(Submitted)</span></h4>
              <div style={{ fontSize: '13px' }}><strong>Rating:</strong> {app.supervisorMidRating ?? '—'} / 5</div>
              <div style={{ fontSize: '13px', color: 'var(--c-text)', background: 'var(--c-surface-subtle)', padding: '10px', borderRadius: '8px' }}>
                {app.supervisorMidReview || 'No review comments recorded.'}
              </div>
              {app.midGateStatus && (
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>Mentor gate status: <strong>{app.midGateStatus}</strong></div>
              )}
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await internshipV2Service.supervisorReq('POST', '/mid-review', token, midReview);
                  setBanner({ type: 'success', text: 'Midpoint review submitted.' });
                  load();
                } catch (err) { setBanner({ type: 'error', text: err.message }); }
              }}
              style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '8px' }}
            >
              <h4 style={{ margin: 0 }}>Midpoint Review</h4>
              <select value={midReview.rating} onChange={(e) => setMidReview({ ...midReview, rating: Number(e.target.value) })} className="form-control">
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>Rating: {n} / 5</option>)}
              </select>
              <textarea required placeholder="Midpoint review comments" value={midReview.review} onChange={(e) => setMidReview({ ...midReview, review: e.target.value })} className="form-control" />
              <button type="submit" className="btn btn-primary">Submit Mid-Review</button>
            </form>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await internshipV2Service.supervisorReq('POST', '/final-signoff', token, finalSignoff);
                setBanner({ type: 'success', text: 'Final sign-off submitted.' });
                load();
              } catch (err) { setBanner({ type: 'error', text: err.message }); }
            }}
            style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gap: '8px' }}
          >
            <h4 style={{ margin: 0 }}>Final Supervisor Sign-off</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text)' }}>
                Attendance (1-5)
                <input type="number" min="1" max="5" value={finalSignoff.attendance} onChange={(e) => setFinalSignoff({ ...finalSignoff, attendance: Number(e.target.value) })} className="form-control" />
              </label>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text)' }}>
                Technical (1-5)
                <input type="number" min="1" max="5" value={finalSignoff.technical} onChange={(e) => setFinalSignoff({ ...finalSignoff, technical: Number(e.target.value) })} className="form-control" />
              </label>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text)' }}>
                Teamwork (1-5)
                <input type="number" min="1" max="5" value={finalSignoff.teamwork} onChange={(e) => setFinalSignoff({ ...finalSignoff, teamwork: Number(e.target.value) })} className="form-control" />
              </label>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text)' }}>
                Communication (1-5)
                <input type="number" min="1" max="5" value={finalSignoff.communication} onChange={(e) => setFinalSignoff({ ...finalSignoff, communication: Number(e.target.value) })} className="form-control" />
              </label>
            </div>
            <textarea required placeholder="Completion statement" value={finalSignoff.statement} onChange={(e) => setFinalSignoff({ ...finalSignoff, statement: e.target.value })} className="form-control" />
            <button type="submit" className="btn btn-success">Submit Final Sign-off</button>
          </form>
        </div>
      )}

      {changesModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '10px', padding: '20px', width: '100%', maxWidth: '420px' }}>
            <h5 style={{ marginTop: 0 }}>Feedback for Changes</h5>
            <textarea
              rows={3}
              className="form-control"
              placeholder="Describe the requested changes..."
              value={changesModal.reason}
              onChange={(e) => setChangesModal({ ...changesModal, reason: e.target.value })}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setChangesModal(null)}>Cancel</button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={!changesModal.reason.trim()}
                onClick={async () => {
                  try {
                    await internshipV2Service.supervisorReq('POST', `/submissions/${changesModal.subId}/sign-off`, token, { decision: 'CHANGES', feedback: changesModal.reason.trim() });
                    setBanner({ type: 'success', text: 'Changes requested.' });
                    setChangesModal(null);
                    load();
                  } catch (e) {
                    setBanner({ type: 'error', text: e.message });
                  }
                }}
              >
                Send Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

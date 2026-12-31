import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../../../services/api';
import placementsService from '../../../services/placements.service';
import filesService from '../../../services/files.service';

const LmsInternshipsWorkspace = () => {
  const [loading, setLoading] = useState(true);
  const [workspace, setWorkspace] = useState(null);
  const [selectedAppId, setSelectedAppId] = useState('');
  const [error, setError] = useState('');
  const [expandedMilestoneId, setExpandedMilestoneId] = useState(null);
  const [notesByMilestone, setNotesByMilestone] = useState({});
  const [filesByMilestone, setFilesByMilestone] = useState({});
  const [submittingId, setSubmittingId] = useState(null);
  const [toast, setToast] = useState(null);
  const [weeklyLogForm, setWeeklyLogForm] = useState({ week: '', hours: 40, attendancePct: 100, summary: '' });
  const [finalReportNote, setFinalReportNote] = useState('');
  const [finalReportFile, setFinalReportFile] = useState(null);

  const showToast = (msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  };

  const loadWorkspace = async (appId = selectedAppId) => {
    setLoading(true);
    setError('');
    try {
      const data = await placementsService.getInternshipWorkspace(appId || undefined);
      setWorkspace(data);
      if (data?.application?.id && !appId) {
        setSelectedAppId(data.application.id);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load internship workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwitchInternship = (newId) => {
    setSelectedAppId(newId);
    setExpandedMilestoneId(null);
    loadWorkspace(newId);
  };

  const handleMilestoneSubmit = async (e, milestoneId, existingNote = '') => {
    e.preventDefault();
    const noteText = String(notesByMilestone[milestoneId] ?? existingNote ?? '').trim();
    const pickedFile = filesByMilestone[milestoneId];
    if (!pickedFile && !noteText) {
      showToast('Please attach a deliverable file or enter a progress note before submitting.', 'err');
      return;
    }
    setSubmittingId(milestoneId);
    try {
      let fileId;
      if (pickedFile) {
        const fd = new FormData();
        fd.append('file', pickedFile);
        fd.append('purpose', 'internship');
        const uploadRes = await apiClient.post('/files', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        fileId = uploadRes?.data?.id || uploadRes?.id;
      }
      await placementsService.submitInternshipMilestone(milestoneId, {
        fileId,
        note: noteText,
      });
      showToast('Milestone deliverable submitted.');
      setFilesByMilestone((prev) => ({ ...prev, [milestoneId]: null }));
      setExpandedMilestoneId(null);
      await loadWorkspace(selectedAppId);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to submit milestone.', 'err');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleAddWeeklyLog = async (e) => {
    e.preventDefault();
    if (!workspace?.application?.id || !weeklyLogForm.summary.trim()) {
      showToast('Enter a summary of tasks completed this week.', 'err');
      return;
    }
    try {
      await placementsService.addInternshipWeeklyLog(workspace.application.id, weeklyLogForm);
      setWeeklyLogForm({ week: '', hours: 40, attendancePct: 100, summary: '' });
      showToast('Weekly log recorded.');
      await loadWorkspace(selectedAppId);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to save weekly log.', 'err');
    }
  };

  const handleFinalReportSubmit = async (e) => {
    e.preventDefault();
    if (!workspace?.application?.id) return;
    if (!finalReportFile && !finalReportNote.trim()) {
      showToast('Upload your final report or enter a summary note.', 'err');
      return;
    }
    try {
      let finalReportFileId;
      if (finalReportFile) {
        const fd = new FormData();
        fd.append('file', finalReportFile);
        fd.append('purpose', 'internship');
        const uploadRes = await apiClient.post('/files', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        finalReportFileId = uploadRes?.data?.id || uploadRes?.id;
      }
      await placementsService.submitInternshipFinalReport(workspace.application.id, {
        finalReportFileId,
        finalReportNote: finalReportNote.trim(),
      });
      setFinalReportFile(null);
      setFinalReportNote('');
      showToast('Final internship report submitted.');
      await loadWorkspace(selectedAppId);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to submit final report.', 'err');
    }
  };

  if (loading) {
    return <div style={{ padding: '48px', textAlign: 'center', color: 'var(--c-text-muted)' }}>Loading internship workspace...</div>;
  }

  if (error) {
    return (
      <div className="container" style={{ maxWidth: '800px', margin: '32px auto', padding: '18px', background: 'var(--c-danger-bg)', border: '1px solid #fecaca', borderRadius: '12px', color: '#991b1b' }}>
        {error}
      </div>
    );
  }

  if (!workspace?.active) {
    return (
      <div className="container" style={{ maxWidth: '720px', margin: '48px auto', padding: '40px 28px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '16px', textAlign: 'center' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', fontSize: '20px' }}>
          <i className="fa-solid fa-briefcase"></i>
        </div>
        <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--c-text-strong)', marginBottom: '8px' }}>No active internship</h2>
        <p style={{ color: 'var(--c-text-muted)', fontSize: '13.5px', marginBottom: '20px' }}>
          Your internship workspace opens once your application is marked Selected or Accepted by the placement cell.
        </p>
        <Link to="/unilms/lms/internships" className="btn btn-primary" style={{ textDecoration: 'none' }}>
          Browse Internships
        </Link>
      </div>
    );
  }

  const app = workspace.application;
  const applicationsList = Array.isArray(workspace.applications) ? workspace.applications : [];
  const posting = app?.posting || {};
  const mentor = app?.mentor;
  const isCompleted = app.status === 'Completed';
  const milestones = Array.isArray(workspace.milestones) ? workspace.milestones : [];
  const reviewedCount = milestones.filter((m) => m.submission?.status === 'Reviewed').length;
  const submittedCount = milestones.filter((m) => Boolean(m.submission)).length;
  const progressPct = milestones.length > 0 ? Math.round((reviewedCount / milestones.length) * 100) : 0;
  const nextDueMilestone = milestones.find((m) => m.submission?.status !== 'Reviewed');
  const weeklyLogs = Array.isArray(app.weeklyLogsJson) ? app.weeklyLogsJson : [];

  return (
    <div className="container" style={{ maxWidth: '1040px', margin: '24px auto', padding: '0 16px' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '24px',
            zIndex: 99999,
            background: toast.kind === 'err' ? '#FEF2F2' : '#ECFDF5',
            color: toast.kind === 'err' ? '#B91C1C' : '#047857',
            border: `1px solid ${toast.kind === 'err' ? '#FECACA' : '#A7F3D0'}`,
            padding: '12px 18px',
            borderRadius: '10px',
            fontWeight: 700,
            fontSize: '13px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
          }}
        >
          {toast.msg}
        </div>
      )}

      {/* Workspace Summary Panel */}
      {(() => {
        const totalWeight = milestones.reduce((sum, m) => sum + Number(m.weight || 0), 0);
        const doneWeight = milestones
          .filter((m) => m.submission?.status === 'Reviewed')
          .reduce((sum, m) => sum + Number(m.weight || 0), 0);
        const supStatus = app.supervisorEvalJson
          ? 'Evaluation received'
          : app.supervisorToken
            ? 'Link sent'
            : 'Not sent yet';
        const now = Date.now();
        const weekAgo = now - 7 * 86400000;
        const hoursThisWeek = weeklyLogs.reduce((sum, l) => {
          const dt = l.date ? new Date(l.date).getTime() : now;
          return dt >= weekAgo ? sum + Number(l.hours || 0) : sum;
        }, 0);
        return (
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '14px 18px', marginBottom: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Internship</div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--c-text-strong)' }}>{posting.companyName || 'Company'} · {posting.roleTitle || 'Role'}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                {posting.startDate ? `${new Date(posting.startDate).toLocaleDateString('en-GB')} – ${posting.endDate ? new Date(posting.endDate).toLocaleDateString('en-GB') : 'Ongoing'}` : 'Dates flexible'}
                {mentor ? ` · Mentor: ${mentor.firstName} ${mentor.lastName || ''}` : ''}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Supervisor Status</div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: app.supervisorEvalJson ? '#059669' : '#4f46e5' }}>{supStatus}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Milestones</div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--c-text-strong)' }}>
                {reviewedCount} of {milestones.length}{totalWeight > 0 ? ` · ${doneWeight}% weight done` : ''}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Hours This Week</div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--c-text-strong)' }}>{hoursThisWeek} hrs logged</div>
            </div>
          </div>
        );
      })()}

      {/* Internship Switcher */}
      {applicationsList.length > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--c-text)' }}>Switch Internship Workspace:</span>
          <select
            value={app.id}
            onChange={(e) => handleSwitchInternship(e.target.value)}
            style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', fontWeight: 600, background: 'var(--c-surface)' }}
          >
            {applicationsList.map((a) => (
              <option key={a.id} value={a.id}>
                {a.companyName} — {a.roleTitle} ({a.status})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Hero Banner */}
      <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', color: '#fff', padding: '16px 20px', borderRadius: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: isCompleted ? '#86efac' : '#93c5fd', marginBottom: '6px' }}>
              {app.status} Internship {isCompleted ? '• Read-Only Archive' : ''}
            </div>
            <h1 style={{ fontSize: '23px', fontWeight: 700, margin: '0 0 6px' }}>
              {posting.companyName} — {posting.roleTitle}
            </h1>
            <div style={{ fontSize: '13px', color: '#cbd5e1' }}>
              Mode: {posting.workMode || '—'} &bull; Location: {posting.location || '—'}
            </div>
            {(app.offerLetterFileId || app.joiningLetterFileId) && (
              <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                {app.offerLetterFileId && (
                  <button type="button" className="btn btn-sm btn-outline" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.35)', fontSize: '12px' }} onClick={() => filesService.downloadFile(app.offerLetterFileId, 'offer-letter.pdf')}>
                    <i className="fa-solid fa-file-pdf me-1"></i> Offer Letter
                  </button>
                )}
                {app.joiningLetterFileId && (
                  <button type="button" className="btn btn-sm btn-outline" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.35)', fontSize: '12px' }} onClick={() => filesService.downloadFile(app.joiningLetterFileId, 'joining-letter.pdf')}>
                    <i className="fa-solid fa-file-pdf me-1"></i> Joining Letter
                  </button>
                )}
              </div>
            )}
          </div>
          <div style={{ background: 'rgba(255,255,255,0.08)', padding: '12px 16px', borderRadius: '12px', minWidth: '220px' }}>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginBottom: '4px' }}>Assigned Faculty Mentor</div>
            <div style={{ fontSize: '13.5px', fontWeight: 700 }}>{mentor ? mentor.name : 'Not assigned'}</div>
            {mentor?.email && <div style={{ fontSize: '12px', color: '#cbd5e1' }}>{mentor.email}</div>}
            {app.certificateNumber && (
              <div style={{ marginTop: '8px', padding: '4px 8px', borderRadius: '6px', background: '#166534', color: '#dcfce7', fontSize: '12px', fontWeight: 700, display: 'inline-block' }}>
                Cert: {app.certificateNumber}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KPIs + Progress Bar */}
      <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '16px 20px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '10px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--c-text-strong)' }}>
            Milestone Progress: {reviewedCount}/{milestones.length} Reviewed ({submittedCount} Submitted)
          </div>
          <div style={{ fontSize: '12.5px', fontWeight: 700, color: nextDueMilestone ? '#4f46e5' : '#059669' }}>
            {nextDueMilestone
              ? `Next Due: ${nextDueMilestone.title}${nextDueMilestone.dueDate ? ` (${new Date(nextDueMilestone.dueDate).toLocaleDateString('en-GB')})` : ''}`
              : 'All milestones reviewed'}
          </div>
        </div>
        <div style={{ height: '10px', background: 'var(--c-surface-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
          <div style={{ width: `${progressPct}%`, height: '100%', background: isCompleted ? '#10b981' : '#4f46e5', transition: 'width 0.3s ease' }} />
        </div>
      </div>

      {/* Milestone Timeline */}
      {milestones.length === 0 ? (
        <div style={{ padding: '22px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
          No milestones have been defined for this internship yet.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          {milestones.map((m, idx) => {
            const sub = m.submission;
            const isExpanded = expandedMilestoneId === m.id;
            const canSubmit = !isCompleted && sub?.status !== 'Reviewed';
            return (
              <div key={m.id} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px 20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-brand)', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <span>Milestone {idx + 1}</span>
                      <span>&bull; Weight {m.weight}%</span>
                      <span style={{ color: m.dueDate ? '#0f172a' : '#94a3b8' }}>
                        &bull; {m.dueDate ? `Due ${new Date(m.dueDate).toLocaleDateString('en-GB')}` : 'No due date'}
                      </span>
                    </div>
                    <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '4px 0', color: 'var(--c-text-strong)' }}>{m.title}</h3>
                    {m.description && <p style={{ fontSize: '13px', color: 'var(--c-text)', margin: 0 }}>{m.description}</p>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, background: sub?.status === 'Reviewed' ? '#dcfce7' : sub?.status === 'Revision Requested' ? '#fee2e2' : sub ? '#dbeafe' : '#f1f5f9', color: sub?.status === 'Reviewed' ? '#166534' : sub?.status === 'Revision Requested' ? '#dc2626' : sub ? '#1e40af' : '#475569' }}>
                      {sub ? sub.status : 'Pending'}
                    </span>
                    {canSubmit && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => setExpandedMilestoneId(isExpanded ? null : m.id)}
                      >
                        {isExpanded ? 'Close' : sub ? 'Update Submission' : 'Submit Deliverable'}
                      </button>
                    )}
                  </div>
                </div>

                {sub && (
                  <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '10px', padding: '12px', marginTop: '12px', fontSize: '13px' }}>
                    <div><strong>Submitted Note:</strong> {sub.note || '—'}</div>
                    {sub.file && (
                      <div style={{ marginTop: '4px' }}>
                        <strong>Deliverable File:</strong>{' '}
                        <button type="button" className="btn btn-link" style={{ padding: 0, fontSize: '13px' }} onClick={() => filesService.downloadFile(sub.file.id, sub.file.originalName)}>
                          <i className="fa-solid fa-paperclip me-1"></i> {sub.file.originalName}
                        </button>
                      </div>
                    )}
                    {sub.status === 'Reviewed' && (
                      <div style={{ marginTop: '6px', color: '#065f46' }}>
                        <strong>Score:</strong> {sub.score}/100
                        {sub.mentorFeedback && <span> &bull; Mentor: {sub.mentorFeedback}</span>}
                        {sub.supervisorFeedback && <span> &bull; Supervisor: {sub.supervisorFeedback}</span>}
                        {!sub.mentorFeedback && !sub.supervisorFeedback && sub.feedback && <span> &bull; Feedback: {sub.feedback}</span>}
                      </div>
                    )}
                    {sub.status === 'Revision Requested' && (
                      <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '8px', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: '#991B1B' }}>
                        <strong>Revision Requested:</strong>{' '}
                        {sub.supervisorFeedback && <span>Supervisor: {sub.supervisorFeedback}. </span>}
                        {sub.mentorFeedback && <span>Mentor: {sub.mentorFeedback}. </span>}
                        {!sub.supervisorFeedback && !sub.mentorFeedback && (sub.feedback || 'Please update and resubmit your deliverable.')}
                      </div>
                    )}
                  </div>
                )}

                {canSubmit && isExpanded && (
                  <form onSubmit={(e) => handleMilestoneSubmit(e, m.id, sub?.note)} style={{ display: 'grid', gap: '10px', marginTop: '12px', paddingTop: '12px', borderTop: '1px dashed var(--c-border)' }}>
                    <textarea
                      rows={2}
                      value={notesByMilestone[m.id] ?? sub?.note ?? ''}
                      onChange={(e) => setNotesByMilestone((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      placeholder="Summary of work completed..."
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', boxSizing: 'border-box' }}
                    />
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 12px', borderRadius: '8px', border: '1px dashed #94a3b8', background: 'var(--c-surface-subtle)', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}>
                        <i className="fa-solid fa-cloud-arrow-up" style={{ color: 'var(--c-brand)' }}></i>
                        <span>{filesByMilestone[m.id]?.name || 'Attach Deliverable (.pdf, .docx, .zip, .png)'}</span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.zip,.png,.jpg,.jpeg"
                          style={{ display: 'none' }}
                          onChange={(e) => setFilesByMilestone((prev) => ({ ...prev, [m.id]: e.target.files?.[0] || null }))}
                        />
                      </label>
                      <button type="submit" className="btn btn-sm btn-primary" disabled={submittingId === m.id}>
                        {submittingId === m.id ? 'Submitting...' : sub ? 'Save Updated Submission' : 'Submit Deliverable'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Weekly Logs & Final Report */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', marginTop: '16px' }}>
        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '20px', overflow: 'hidden' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700 }}>Weekly Progress &amp; Attendance Logs</h3>
          {!isCompleted && (
            <form onSubmit={handleAddWeeklyLog} style={{ display: 'grid', gap: '10px', marginBottom: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', marginBottom: '3px' }}>Week #</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="1"
                    value={weeklyLogForm.week}
                    onChange={(e) => setWeeklyLogForm({ ...weeklyLogForm, week: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', marginBottom: '3px' }}>Hours</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="40"
                    value={weeklyLogForm.hours}
                    onChange={(e) => setWeeklyLogForm({ ...weeklyLogForm, hours: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', marginBottom: '3px' }}>Att %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    placeholder="100"
                    value={weeklyLogForm.attendancePct}
                    onChange={(e) => setWeeklyLogForm({ ...weeklyLogForm, attendancePct: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                </div>
              </div>
              <textarea
                rows={2}
                required
                placeholder="Summary of tasks completed this week..."
                value={weeklyLogForm.summary}
                onChange={(e) => setWeeklyLogForm({ ...weeklyLogForm, summary: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
              />
              <button type="submit" className="btn btn-sm btn-primary">Log Week</button>
            </form>
          )}
          {weeklyLogs.length === 0 ? (
            <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>No weekly logs recorded yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--c-border)', textAlign: 'left' }}>
                    <th style={{ padding: '6px 8px' }}>Week</th>
                    <th style={{ padding: '6px 8px' }}>Hours</th>
                    <th style={{ padding: '6px 8px' }}>Att %</th>
                    <th style={{ padding: '6px 8px' }}>Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {weeklyLogs.map((l, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '6px 8px', fontWeight: 700 }}>W{l.week}</td>
                      <td style={{ padding: '6px 8px' }}>{l.hours}</td>
                      <td style={{ padding: '6px 8px' }}>{l.attendancePct}%</td>
                      <td style={{ padding: '6px 8px' }}>{l.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '20px' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700 }}>Final Report &amp; Certification</h3>
          {(app.finalReportFileId || app.finalReportNote) && (
            <div style={{ padding: '12px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '10px', marginBottom: '12px', fontSize: '13px' }}>
              <div style={{ fontWeight: 700, color: 'var(--c-text-strong)', marginBottom: '4px' }}>Submitted Final Report</div>
              {app.finalReportNote && <div style={{ color: 'var(--c-text)', marginBottom: '6px' }}>{app.finalReportNote}</div>}
              {app.finalReportFileId && (
                <button type="button" className="btn btn-link" style={{ padding: 0, fontWeight: 700, color: 'var(--c-brand)' }} onClick={() => filesService.downloadFile(app.finalReportFileId, 'final-report.pdf')}>
                  <i className="fa-solid fa-file-pdf me-1"></i> Download Submitted Final Report
                </button>
              )}
            </div>
          )}
          {isCompleted && app.certificateNumber ? (
            <div style={{ padding: '16px', background: 'var(--c-success-bg)', border: '1px solid #86EFAC', borderRadius: '12px', color: '#166534' }}>
              <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '6px' }}>
                <i className="fa-solid fa-certificate me-1"></i> Internship Completion Certificate ({app.certificateNumber})
              </div>
              <div style={{ fontSize: '13px', marginBottom: '8px' }}>
                Issued: {app.certificateIssuedAt ? new Date(app.certificateIssuedAt).toLocaleDateString('en-GB') : '—'} &bull; Credits Earned: {app.creditsEarned ?? '—'} &bull; Report: {app.reportScore ?? '—'}/100 &bull; Viva: {app.vivaScore ?? '—'}/100
              </div>
              <button type="button" className="btn btn-sm btn-outline" style={{ background: 'var(--c-surface)', color: '#166534', borderColor: '#86EFAC', fontWeight: 700 }} onClick={() => window.print()}>
                <i className="fa-solid fa-print me-1"></i> Print Certificate Summary
              </button>
            </div>
          ) : !isCompleted ? (
            <form onSubmit={handleFinalReportSubmit} style={{ display: 'grid', gap: '10px' }}>
              <textarea
                rows={3}
                placeholder="Executive summary / final internship report notes..."
                value={finalReportNote}
                onChange={(e) => setFinalReportNote(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
              />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '7px 12px', borderRadius: '8px', border: '1px dashed #94a3b8', background: 'var(--c-surface-subtle)', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}>
                <i className="fa-solid fa-file-arrow-up" style={{ color: 'var(--c-brand)' }}></i>
                <span>{finalReportFile?.name || 'Attach Final Report (.pdf, .docx)'}</span>
                <input type="file" accept=".pdf,.doc,.docx" style={{ display: 'none' }} onChange={(e) => setFinalReportFile(e.target.files?.[0] || null)} />
              </label>
              <button type="submit" className="btn btn-sm btn-primary">
                {(app.finalReportFileId || app.finalReportNote) ? 'Update Final Report' : 'Submit Final Report'}
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default LmsInternshipsWorkspace;

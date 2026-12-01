import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../../../services/api';
import placementsService from '../../../services/placements.service';

const LmsInternshipsWorkspace = () => {
  const [loading, setLoading] = useState(true);
  const [workspace, setWorkspace] = useState(null);
  const [error, setError] = useState('');
  const [notesByMilestone, setNotesByMilestone] = useState({});
  const [filesByMilestone, setFilesByMilestone] = useState({});
  const [submittingId, setSubmittingId] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  const loadWorkspace = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await placementsService.getInternshipWorkspace();
      setWorkspace(data);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load internship workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, []);

  const handleMilestoneSubmit = async (e, milestoneId) => {
    e.preventDefault();
    setSubmittingId(milestoneId);
    setStatusMsg('');
    try {
      let fileId;
      const pickedFile = filesByMilestone[milestoneId];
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
        note: notesByMilestone[milestoneId] || '',
      });
      setStatusMsg('Milestone deliverable submitted.');
      setFilesByMilestone((prev) => ({ ...prev, [milestoneId]: null }));
      await loadWorkspace();
    } catch (err) {
      setStatusMsg(err?.response?.data?.message || 'Failed to submit milestone.');
    } finally {
      setSubmittingId(null);
    }
  };

  if (loading) {
    return <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>Loading internship workspace...</div>;
  }

  if (error) {
    return (
      <div className="container" style={{ maxWidth: '800px', margin: '32px auto', padding: '24px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', color: '#991b1b' }}>
        {error}
      </div>
    );
  }

  if (!workspace?.active) {
    return (
      <div className="container" style={{ maxWidth: '720px', margin: '48px auto', padding: '40px 28px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', textAlign: 'center' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: '#f1f5f9', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', fontSize: '22px' }}>
          <i className="fa-solid fa-briefcase"></i>
        </div>
        <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>No active internship</h2>
        <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '20px' }}>
          Your internship workspace opens once your application is marked Selected or Accepted by the placement cell.
        </p>
        <Link to="/unilms/lms/internships" className="btn btn-primary" style={{ textDecoration: 'none' }}>
          Browse Internships
        </Link>
      </div>
    );
  }

  const app = workspace.application;
  const posting = app?.posting || {};
  const mentor = app?.mentor;
  const milestones = Array.isArray(workspace.milestones) ? workspace.milestones : [];
  const reviewedCount = milestones.filter((m) => m.submission?.status === 'Reviewed').length;
  const submittedCount = milestones.filter((m) => Boolean(m.submission)).length;

  return (
    <div className="container" style={{ maxWidth: '1040px', margin: '24px auto', padding: '0 16px' }}>
      <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', color: '#fff', padding: '28px', borderRadius: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#93c5fd', marginBottom: '6px' }}>
              {app.status} Internship
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '0 0 6px' }}>
              {posting.companyName} — {posting.roleTitle}
            </h1>
            <div style={{ fontSize: '13.5px', color: '#cbd5e1' }}>
              Mode: {posting.workMode || '—'} &bull; Location: {posting.location || '—'}
            </div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.08)', padding: '12px 16px', borderRadius: '12px', minWidth: '220px' }}>
            <div style={{ fontSize: '11.5px', color: '#94a3b8', marginBottom: '4px' }}>Assigned Faculty Mentor</div>
            <div style={{ fontSize: '14px', fontWeight: 700 }}>
              {mentor ? mentor.name : 'Not assigned'}
            </div>
            {mentor?.email && <div style={{ fontSize: '12px', color: '#cbd5e1' }}>{mentor.email}</div>}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b' }}>Total Milestones</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a' }}>{milestones.length}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b' }}>Submitted</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#2563eb' }}>{submittedCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b' }}>Reviewed</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#059669' }}>{reviewedCount}</div>
        </div>
      </div>

      {statusMsg && (
        <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', fontSize: '13px', fontWeight: 600 }}>
          {statusMsg}
        </div>
      )}

      {milestones.length === 0 ? (
        <div style={{ padding: '32px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', textAlign: 'center', color: '#64748b' }}>
          No milestones have been defined for this internship yet.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '16px' }}>
          {milestones.map((m, idx) => {
            const sub = m.submission;
            return (
              <div key={m.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#4f46e5' }}>Milestone {idx + 1} &bull; Weight {m.weight}</div>
                    <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '4px 0', color: '#0f172a' }}>{m.title}</h3>
                    {m.description && <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>{m.description}</p>}
                  </div>
                  <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, background: sub?.status === 'Reviewed' ? '#dcfce7' : sub ? '#dbeafe' : '#f1f5f9', color: sub?.status === 'Reviewed' ? '#166534' : sub ? '#1e40af' : '#475569' }}>
                    {sub ? sub.status : 'Pending'}
                  </span>
                </div>

                {sub && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px', marginBottom: '12px', fontSize: '13px' }}>
                    <div><strong>Note:</strong> {sub.note || '—'}</div>
                    {sub.file && (
                      <div style={{ marginTop: '4px' }}>
                        <strong>File:</strong>{' '}
                        <a href={`/api/files/${sub.file.id}`} target="_blank" rel="noreferrer">
                          {sub.file.originalName}
                        </a>
                      </div>
                    )}
                    {sub.status === 'Reviewed' && (
                      <div style={{ marginTop: '6px', color: '#065f46' }}>
                        <strong>Score:</strong> {sub.score}/100 {sub.feedback ? `• Feedback: ${sub.feedback}` : ''}
                      </div>
                    )}
                  </div>
                )}

                {sub?.status !== 'Reviewed' && (
                  <form onSubmit={(e) => handleMilestoneSubmit(e, m.id)} style={{ display: 'grid', gap: '10px' }}>
                    <textarea
                      rows={2}
                      value={notesByMilestone[m.id] ?? sub?.note ?? ''}
                      onChange={(e) => setNotesByMilestone((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      placeholder="Summary of work completed..."
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                    />
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        type="file"
                        onChange={(e) => setFilesByMilestone((prev) => ({ ...prev, [m.id]: e.target.files?.[0] || null }))}
                      />
                      <button type="submit" className="btn btn-sm btn-primary" disabled={submittingId === m.id}>
                        {submittingId === m.id ? 'Submitting...' : sub ? 'Update Submission' : 'Submit Deliverable'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LmsInternshipsWorkspace;

import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import apiClient from '../../../services/api';

const OrgAssessmentsGrade = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const assessmentId = searchParams.get('assessmentId') || '';
  const submissionId = searchParams.get('submissionId') || searchParams.get('id') || '';

  const [loading, setLoading] = useState(Boolean(assessmentId && submissionId));
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [assessment, setAssessment] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [finalMarks, setFinalMarks] = useState('');
  const [facultyFeedback, setFacultyFeedback] = useState('');

  useEffect(() => {
    if (!assessmentId || !submissionId) {
      setErrorMsg('Select a submission from the Submissions page to evaluate it.');
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get(`/academics/assessments/${assessmentId}/submissions`);
        const payload = res?.data || res;
        if (!active) return;
        setAssessment(payload?.assessment || null);
        const found = (payload?.submissions || payload?.rows || []).find((r) => r.submissionId === submissionId);
        if (!found) {
          setErrorMsg('Submission not found.');
        } else {
          setSubmission(found);
          setFinalMarks(found.score !== null && found.score !== undefined ? String(found.score) : '');
          setFacultyFeedback(found.feedback || '');
        }
      } catch (err) {
        if (active) setErrorMsg(err?.response?.data?.message || 'Failed to load submission.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [assessmentId, submissionId]);

  const handleSubmitGrade = async (e) => {
    e.preventDefault();
    if (!submission?.submissionId) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await apiClient.patch(`/academics/submissions/${submission.submissionId}/grade`, {
        score: Number(finalMarks),
        feedback: facultyFeedback.trim() || undefined,
      });
      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
        navigate(-1);
      }, 1000);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to save assessment grade.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div style={{ padding: '28px', textAlign: 'center', color: 'var(--c-text-muted)' }}>Loading submission...</div>;
  }

  if (!submission) {
    return (
      <div style={{ maxWidth: '680px', margin: '32px auto', padding: '18px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', textAlign: 'center' }}>
        <p style={{ color: '#991b1b', marginBottom: '16px' }}>{errorMsg || 'Select a submission from the Submissions page to evaluate it.'}</p>
        <button type="button" className="btn btn-outline" onClick={() => navigate('/unilms/org/assessments/submissions')}>
          Go to Submissions
        </button>
      </div>
    );
  }

  return (
    <div className="container-fluid p-0" style={{ padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ fontSize: '18px', fontWeight: '700', margin: '0 0 4px 0' }}>Submission Evaluation</h3>
          <p style={{ color: 'var(--text-secondary, #64748b)', margin: 0, fontSize: '13px' }}>
            Student: <strong>{submission.studentName}</strong> (Roll: {submission.rollNumber}) &bull; {assessment?.name || 'Assignment'}
          </p>
        </div>
        <button type="button" onClick={() => navigate(-1)} className="btn btn-outline">
          <i className="fas fa-arrow-left"></i> Back to Submissions
        </button>
      </div>

      {saveSuccess && (
        <div style={{ background: 'var(--c-success-bg)', border: '1px solid #86EFAC', color: '#166534', padding: '12px 16px', borderRadius: '10px', marginBottom: '20px', fontSize: '13.5px', fontWeight: '600' }}>
          Grade saved to database.
        </div>
      )}

      {errorMsg && (
        <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FCA5A5', color: '#991B1B', padding: '12px 16px', borderRadius: '10px', marginBottom: '20px', fontSize: '13.5px', fontWeight: '600' }}>
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '20px', alignItems: 'start' }}>
        <div className="card" style={{ padding: '20px', borderRadius: '14px', background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>
          <h4 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700 }}>Submitted Content</h4>
          {submission.file && (
            <div style={{ marginBottom: '12px', padding: '10px 14px', background: 'var(--c-surface-subtle)', borderRadius: '8px', border: '1px solid var(--c-border)' }}>
              <strong>Attached File:</strong>{' '}
              <a href={`/api/files/${submission.file.id}`} target="_blank" rel="noreferrer">
                {submission.file.originalName}
              </a>
            </div>
          )}
          <div style={{ whiteSpace: 'pre-wrap', fontSize: '13px', color: 'var(--c-text)', lineHeight: 1.6 }}>
            {submission.text || 'No written text submitted.'}
          </div>
        </div>

        <form onSubmit={handleSubmitGrade} className="card" style={{ padding: '20px', borderRadius: '14px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', display: 'grid', gap: '12px' }}>
          <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Marks &amp; Feedback</h4>
          <div>
            <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
              Marks {assessment?.maxMarks ? `(0 - ${assessment.maxMarks})` : ''} *
            </label>
            <input
              type="number"
              min={0}
              max={assessment?.maxMarks || 1000}
              step="0.5"
              className="form-control"
              value={finalMarks}
              onChange={(e) => setFinalMarks(e.target.value)}
              required
            />
          </div>
          <div>
            <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Faculty Feedback</label>
            <textarea
              rows={4}
              className="form-control"
              value={facultyFeedback}
              onChange={(e) => setFacultyFeedback(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Grade'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default OrgAssessmentsGrade;

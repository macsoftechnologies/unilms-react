import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import apiClient from '../../../services/api';
import { GroupSubmitBanner } from '../../../components/LearningActivityFields';
import { notify } from '../../../utils/notify';
import { formatDate } from '../../../utils/date';

const LmsAssessmentsEssayEditor = () => {
  const navigate = useNavigate();
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const assessmentId = paramId || searchParams.get('id');

  const [assessment, setAssessment] = useState({
    title: 'Assignment',
    courseName: '',
    maxMarks: 25,
    minWordCount: 1,
    maxWordCount: 5000,
    description: '',
    submission: {
      submittedAt: null,
      essayWordCount: 0,
      score: null,
      status: 'Pending',
      submittedEssay: '',
      facultyFeedback: '',
    },
  });
  const [essayText, setEssayText] = useState('');
  const [isEditing, setIsEditing] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [rawAssessment, setRawAssessment] = useState(null); // Phase 2: group and rubric details
  const [groupInfo, setGroupInfo] = useState(null);
  const [rubricScores, setRubricScores] = useState(null);

  useEffect(() => {
    if (!assessmentId) return;
    let isMounted = true;
    apiClient.get(`/academics/assessments/${assessmentId}/my-submission`)
      .then((res) => {
        if (!isMounted) return;
        const payload = res?.data?.data || res?.data || res || {};
        const assess = payload.assessment || {};
        const sub = payload.submission || null;
        const textVal = sub?.text || '';
        setRawAssessment(assess);
        setGroupInfo({ group: payload.group || null, submittedBy: payload.submittedBy || null });
        setRubricScores(sub?.rubricScoresJson || null);
        setEssayText(textVal);
        setIsEditing(!sub || sub.status !== 'GRADED');
        setAssessment({
          title: assess.name || 'Assignment',
          courseName: assess.subject ? `${assess.subject.code}: ${assess.subject.name}` : '',
          maxMarks: Number(assess.maxMarks ?? 25),
          minWordCount: 1,
          maxWordCount: 5000,
          description: assess.description || '',
          submission: {
            submittedAt: sub?.submittedAt || null,
            essayWordCount: textVal.trim() ? textVal.trim().split(/\s+/).length : 0,
            score: sub?.score ?? null,
            status: sub?.status || 'Pending',
            submittedEssay: textVal,
            facultyFeedback: sub?.feedback || '',
          },
        });
      })
      .catch((err) => {
        if (isMounted) setErrorMsg(err.response?.data?.message || 'Unable to load assignment.');
      });
    return () => { isMounted = false; };
  }, [assessmentId]);

  const wordCount = essayText.trim() ? essayText.trim().split(/\s+/).length : 0;
  const isWithinLimits = wordCount >= assessment.minWordCount && wordCount <= assessment.maxWordCount;

  const handleBack = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!assessmentId) {
      setErrorMsg('No assignment selected.');
      return;
    }
    if (!isWithinLimits) {
      notify(`Word count must be between ${assessment.minWordCount} and ${assessment.maxWordCount} words (currently ${wordCount} words).`, 'warning');
      return;
    }
    try {
      const res = await apiClient.post(`/academics/assessments/${assessmentId}/submit`, {
        text: essayText,
      });
      const sub = res?.data?.data?.submission || res?.data?.submission || {};
      setAssessment((prev) => ({
        ...prev,
        submission: {
          ...prev.submission,
          submittedAt: sub.submittedAt || new Date().toISOString(),
          essayWordCount: wordCount,
          submittedEssay: essayText,
          status: sub.status || 'SUBMITTED',
        },
      }));
      if (rawAssessment?.isGroupAssignment) setGroupInfo((g) => ({ ...(g || {}), submittedBy: 'you' }));
      setIsEditing(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Submission failed.');
    }
  };

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ marginBottom: '16px' }}>
        <Link 
          to="/unilms/lms/assignments" 
          onClick={handleBack} 
          style={{ color: 'var(--primary, #6366F1)', textDecoration: 'none', fontSize: '13.5px', marginBottom: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '700' }}
        >
          <i className="fa-solid fa-arrow-left"></i> Back to Assessments
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
          <div>
            <span style={{ background: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning-fg)', fontSize: '12px', fontWeight: '700', padding: '4px 10px', borderRadius: '6px', display: 'inline-block', marginBottom: '8px' }}>
              <i className="fa-solid fa-pen-nib me-1"></i> Technical Essay Assessment
            </span>
            <h1 style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-main, #0F172A)', margin: '0 0 6px' }}>
              {assessment.title}
            </h1>
            <p style={{ color: 'var(--text-muted, #64748B)', fontSize: '13px', margin: 0 }}>
              {assessment.courseName} &bull; Review the prompt instructions and submit your analytical response.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <div style={{ background: 'var(--c-surface)', padding: '10px 16px', borderRadius: '12px', border: '1px solid var(--c-border)', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Max Marks</div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--primary, #6366F1)' }}>{assessment.maxMarks} Pts</div>
            </div>
            <div style={{ background: 'var(--c-surface)', padding: '10px 16px', borderRadius: '12px', border: '1px solid var(--c-border)', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Word Range</div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{assessment.minWordCount} - {assessment.maxWordCount}</div>
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #FECACA', padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: '600' }} data-testid="essay-error">
          <i className="fa-solid fa-triangle-exclamation me-2"></i>{errorMsg}
        </div>
      )}
      <GroupSubmitBanner assessment={rawAssessment} info={groupInfo} rubricScores={rubricScores} />
      {saveSuccess && (
        <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '12px', marginBottom: '20px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-circle-check"></i>
          Your revised essay has been saved and submitted for evaluation!
        </div>
      )}

      {/* Prompt Card */}
      <div className="card" style={{ borderRadius: '16px', border: '1px solid var(--c-border)', padding: '22px', marginBottom: '16px', background: 'var(--c-surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
            <i className="fa-solid fa-feather-pointed"></i>
          </div>
          <h2 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', margin: 0 }}>
            Essay Topic & Problem Statement
          </h2>
        </div>
        <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '16px 20px', fontSize: '13px', color: 'var(--c-text)', lineHeight: '1.65' }}>
          {assessment.description}
        </div>
      </div>

      {/* Submitted View or Editor */}
      {!isEditing && assessment.submission ? (
        <div className="card" style={{ borderRadius: '16px', border: '1px solid var(--c-border)', padding: '20px', background: 'var(--c-surface)', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', fontSize: '12.5px', fontWeight: '700', padding: '6px 12px', borderRadius: '20px' }}>
                <i className="fa-solid fa-circle-check me-1"></i> Essay Evaluated
              </span>
              <span style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
                Submitted on {formatDate(assessment.submission.submittedAt)} &bull; <strong>{assessment.submission.essayWordCount} words</strong>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ background: 'var(--c-surface-subtle)', padding: '6px 16px', borderRadius: '12px', border: '1px solid var(--c-border)', fontWeight: '700', fontSize: '14px', color: 'var(--c-success-fg)' }}>
                {assessment.submission.score !== null && assessment.submission.score !== undefined
                  ? `Score: ${assessment.submission.score} / ${assessment.maxMarks}`
                  : 'Not graded yet'}
              </div>
              <button 
                type="button" 
                onClick={() => setIsEditing(true)} 
                style={{ background: 'none', border: '1px solid var(--c-border)', padding: '6px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700', cursor: 'pointer', color: 'var(--c-brand)' }}
              >
                <i className="fa-solid fa-pen-to-square me-1"></i> Revise Draft
              </button>
            </div>
          </div>

          <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px', fontSize: '13.5px', lineHeight: '1.7', color: 'var(--c-text)', whiteSpace: 'pre-wrap', maxHeight: '400px', overflowY: 'auto' }}>
            {essayText}
          </div>

          {assessment.submission.facultyFeedback && (
            <div style={{ marginTop: '20px', background: 'rgba(99, 102, 241, 0.05)', border: '1px solid rgba(99, 102, 241, 0.2)', borderRadius: '12px', padding: '14px 18px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--primary, #6366F1)', marginBottom: '4px' }}>
                <i className="fa-solid fa-comment-dots me-1"></i> Faculty Evaluation Feedback:
              </div>
              <div style={{ fontSize: '13px', color: 'var(--c-text)' }}>
                {assessment.submission.facultyFeedback}
              </div>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSave}>
          <div className="card" style={{ borderRadius: '16px', border: '1px solid var(--c-border)', padding: '18px', background: 'var(--c-surface)', marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <label style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', margin: 0 }}>
                Your Essay Response
              </label>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: '700', padding: '6px 14px', borderRadius: '20px', background: isWithinLimits ? '#ECFDF5' : '#FEF2F2', border: `1px solid ${isWithinLimits ? '#10B981' : '#EF4444'}`, color: isWithinLimits ? '#059669' : '#DC2626' }}>
                <i className={`fa-solid ${isWithinLimits ? 'fa-check' : 'fa-circle-exclamation'}`}></i>
                {wordCount} words {isWithinLimits ? '(Within limits)' : `(Req: ${assessment.minWordCount}-${assessment.maxWordCount})`}
              </div>
            </div>

            <textarea 
              value={essayText} 
              onChange={(e) => setEssayText(e.target.value)} 
              rows="12" 
              style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', fontSize: '13.5px', lineHeight: '1.65', fontFamily: 'inherit', resize: 'vertical' }}
              placeholder="Write your in-depth analytical response here..."
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
              {assessment.submission && (
                <button type="button" onClick={() => setIsEditing(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontWeight: '700', cursor: 'pointer', color: 'var(--c-text-muted)' }}>
                  Cancel
                </button>
              )}
              <button type="submit" disabled={!isWithinLimits} style={{ padding: '10px 22px', borderRadius: '10px', background: isWithinLimits ? 'var(--primary, #6366F1)' : '#94A3B8', color: '#fff', border: 'none', fontWeight: '700', cursor: isWithinLimits ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-paper-plane"></i> Submit Analytical Essay
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

export default LmsAssessmentsEssayEditor;

import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import apiClient from '../../../services/api';
import { confirmText } from '../../../utils/notify';

const formatTimer = (secs) => {
  const s = Math.max(0, Number(secs) || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const LmsAssessmentsAssignmentQuiz = () => {
  const navigate = useNavigate();
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const assessmentId = paramId || searchParams.get('id');

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [assessment, setAssessment] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [resultsPublished, setResultsPublished] = useState(false);
  const [answers, setAnswers] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submittingRef = useRef(false);

  const handleBack = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1);
    }
  };

  const applyPayload = (payload) => {
    const assess = payload.assessment || null;
    const sub = payload.submission || null;
    if (assess) setAssessment(assess);
    setSubmission(sub);
    setResultsPublished(Boolean(payload.resultsPublished ?? assess?.resultsPublished));

    const saved =
      sub?.answersJson?.myAnswers && typeof sub.answersJson.myAnswers === 'object'
        ? sub.answersJson.myAnswers
        : Array.isArray(sub?.answersJson?.answers)
          ? sub.answersJson.answers.reduce((acc, row) => {
              if (row?.questionId !== undefined && row?.selectedIndex !== null && row?.selectedIndex !== undefined) {
                acc[row.questionId] = row.selectedIndex;
              }
              return acc;
            }, {})
          : {};
    setAnswers(saved);

    if (
      payload.remainingSeconds !== null &&
      payload.remainingSeconds !== undefined &&
      sub?.status === 'IN_PROGRESS'
    ) {
      setRemainingSeconds(Number(payload.remainingSeconds));
    } else if (sub && sub.status !== 'IN_PROGRESS') {
      setRemainingSeconds(null);
    }
  };

  useEffect(() => {
    if (!assessmentId) {
      setErrorMsg('No assessment selected.');
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    setErrorMsg(null);

    apiClient
      .get(`/academics/assessments/${assessmentId}/my-submission`)
      .then((res) => {
        if (!mounted) return;
        const payload = res?.data?.data || res?.data || res || {};
        applyPayload(payload);
      })
      .catch((err) => {
        if (mounted) {
          setErrorMsg(err.response?.data?.message || 'Unable to load quiz assessment.');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [assessmentId]);

  const syncDraftProgress = async (nextAnswers) => {
    if (!assessmentId || (submission && submission.status !== 'IN_PROGRESS')) return;
    try {
      const res = await apiClient.patch(`/academics/assessments/${assessmentId}/progress`, {
        answers: nextAnswers,
      });
      const data = res?.data?.data || res?.data || {};
      if (data.expired) {
        setSubmitBanner('Quiz time expired on the server — your saved answers were submitted automatically.');
        const refreshed = await apiClient.get(`/academics/assessments/${assessmentId}/my-submission`);
        applyPayload(refreshed?.data?.data || refreshed?.data || refreshed || {});
      } else if (typeof data.remainingSeconds === 'number') {
        setRemainingSeconds(data.remainingSeconds);
      }
    } catch {
      /* keep local draft active if offline briefly */
    }
  };

  const handleSelectOption = (questionId, optIdx) => {
    const next = { ...answersRef.current, [questionId]: optIdx };
    setAnswers(next);
    syncDraftProgress(next);
  };

  const handleSubmit = async ({ auto = false } = {}) => {
    if (!assessmentId || submittingRef.current) return;
    const questions = Array.isArray(assessment?.quizConfigJson) ? assessment.quizConfigJson : [];
    const answeredCount = questions.filter((q) => answersRef.current[q.id] !== undefined && answersRef.current[q.id] !== null).length;

    if (!auto && questions.length > 0 && answeredCount < questions.length) {
      const proceed = (await confirmText(`You have answered ${answeredCount} of ${questions.length} questions. Submit anyway?`,
      ));
      if (!proceed) return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.post(`/academics/assessments/${assessmentId}/submit`, {
        answers: answersRef.current,
      });
      const data = res?.data?.data || res?.data || res || {};
      setRemainingSeconds(null);
      if (data.submission) setSubmission(data.submission);
      const isPublished = Boolean(data.resultsPublished || assessment?.resultsPublished);
      if (isPublished) setResultsPublished(true);
      if (isPublished && data.autoGraded) {
        setSubmitBanner(
          auto
            ? `Time elapsed — quiz auto-submitted! Score: ${data.autoGraded.score} / ${assessment?.maxMarks || 0}`
            : `Submitted & graded! Score: ${data.autoGraded.score} / ${assessment?.maxMarks || 0} (${data.autoGraded.correctCount}/${data.autoGraded.totalCount} correct)`,
        );
      } else {
        setSubmitBanner(
          auto
            ? 'Time elapsed — your answers were submitted! Score and answer key will appear once faculty publishes results.'
            : 'Quiz answers submitted! Your score and official answer key will unlock once faculty publishes results.',
        );
      }
      const refreshed = await apiClient.get(`/academics/assessments/${assessmentId}/my-submission`);
      applyPayload(refreshed?.data?.data || refreshed?.data || refreshed || {});
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to submit quiz answers.');
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  useEffect(() => {
    if (remainingSeconds === null || (submission && submission.status !== 'IN_PROGRESS')) return undefined;
    if (remainingSeconds <= 0) {
      handleSubmit({ auto: true });
      return undefined;
    }
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSeconds, submission?.status]);

  // Periodic server heartbeat to keep client countdown synced with server clock
  useEffect(() => {
    if (!assessmentId || !assessment?.durationMinutes || submission?.status !== 'IN_PROGRESS') return undefined;
    const heartbeat = setInterval(() => {
      syncDraftProgress(answersRef.current);
    }, 15000);
    return () => clearInterval(heartbeat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessmentId, assessment?.durationMinutes, submission?.status]);

  const questions = Array.isArray(assessment?.quizConfigJson) ? assessment.quizConfigJson : [];
  const isSubmittedLocked = Boolean(submission && submission.status !== 'IN_PROGRESS');
  const canSeeAnswers = resultsPublished && submission?.status === 'GRADED';
  const breakdownMap = new Map(
    (Array.isArray(submission?.answersJson?.answers) ? submission.answersJson.answers : []).map((b) => [
      b.questionId,
      b,
    ]),
  );
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined && answers[q.id] !== null).length;

  return (
    <div style={{ maxWidth: '920px', margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ marginBottom: '22px' }}>
        <Link
          to="/unilms/lms/assessments"
          onClick={handleBack}
          style={{
            color: 'var(--primary, #6366F1)',
            textDecoration: 'none',
            fontSize: '13.5px',
            marginBottom: '12px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontWeight: '700',
          }}
        >
          <i className="fa-solid fa-arrow-left"></i> Back to Assessments
        </Link>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
          <div>
            <span
              style={{
                background: 'rgba(99, 102, 241, 0.12)',
                color: 'var(--c-brand)',
                fontSize: '12px',
                fontWeight: '700',
                padding: '4px 10px',
                borderRadius: '6px',
                display: 'inline-block',
                marginBottom: '8px',
              }}
            >
              <i className="fa-solid fa-stopwatch me-1"></i> CBT Online Quiz Assessment
            </span>
            <h1 style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-main, #0F172A)', margin: '0 0 6px' }}>
              {assessment?.name || 'Online MCQ Quiz'}
            </h1>
            {assessment?.subject && (
              <p style={{ color: 'var(--text-muted, #64748B)', fontSize: '13px', margin: 0 }}>
                {assessment.subject.code}: {assessment.subject.name}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ background: 'var(--c-surface)', padding: '10px 16px', borderRadius: '12px', border: '1px solid var(--c-border)', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Max Marks</div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-brand)' }}>{assessment?.maxMarks || 0} Pts</div>
            </div>
            {remainingSeconds !== null && !isSubmittedLocked && (
              <div
                style={{
                  background: remainingSeconds <= 60 ? '#FEF2F2' : '#fff',
                  padding: '10px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${remainingSeconds <= 60 ? '#FCA5A5' : '#E2E8F0'}`,
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Time Remaining</div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: remainingSeconds <= 60 ? '#DC2626' : '#0F172A' }}>
                  {formatTimer(remainingSeconds)}
                </div>
              </div>
            )}
            {canSeeAnswers && (
              <div style={{ background: 'var(--c-success-bg)', padding: '10px 16px', borderRadius: '12px', border: '1px solid #A7F3D0', textAlign: 'center' }}>
                <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '700' }}>Your Score</div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                  {submission?.score ?? 0} / {assessment?.maxMarks || 0}
                </div>
              </div>
            )}
            {isSubmittedLocked && !canSeeAnswers && (
              <div style={{ background: 'var(--c-warning-bg)', padding: '10px 16px', borderRadius: '12px', border: '1px solid #FCD34D', textAlign: 'center' }}>
                <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', fontWeight: '700' }}>Status</div>
                <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-warning-fg)' }}>
                  Awaiting Publish
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {loading && (
        <div className="card" style={{ borderRadius: '16px', padding: '28px', textAlign: 'center', border: '1px solid var(--c-border)' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: 'var(--c-brand)' }}></i>
          <div style={{ marginTop: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Loading assessment questions...</div>
        </div>
      )}

      {!loading && errorMsg && (
        <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FCA5A5', color: 'var(--c-danger-fg)', padding: '14px 18px', borderRadius: '12px', marginBottom: '20px', fontWeight: '600' }}>
          <i className="fa-solid fa-triangle-exclamation me-2"></i>
          {errorMsg}
        </div>
      )}

      {submitBanner && (
        <div style={{ background: '#10B981', color: '#fff', padding: '14px 18px', borderRadius: '12px', marginBottom: '20px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <i className="fa-solid fa-circle-check"></i>
          <span>{submitBanner}</span>
        </div>
      )}

      {!loading && isSubmittedLocked && !canSeeAnswers && !submitBanner && (
        <div style={{ background: 'var(--c-warning-bg)', border: '1px solid #FCD34D', color: 'var(--c-warning-fg)', padding: '14px 18px', borderRadius: '12px', marginBottom: '20px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <i className="fa-solid fa-lock"></i>
          <span>Your submission is locked. Scores and official answer keys will appear once your faculty publishes results.</span>
        </div>
      )}

      {!loading && assessment && (
        <>
          {assessment.description && (
            <div className="card" style={{ borderRadius: '14px', border: '1px solid var(--c-border)', padding: '16px 20px', marginBottom: '20px', background: 'var(--c-surface-subtle)' }}>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', textTransform: 'uppercase', marginBottom: '6px' }}>
                Instructions
              </div>
              <div style={{ fontSize: '13px', color: 'var(--c-text)', lineHeight: '1.6' }}>{assessment.description}</div>
            </div>
          )}

          {questions.length === 0 ? (
            <div className="card" style={{ borderRadius: '16px', padding: '22px', textAlign: 'center', border: '1px solid var(--c-border)' }}>
              <p style={{ color: 'var(--c-text-muted)', margin: 0 }}>No MCQ questions have been configured for this assessment yet.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {questions.map((q, idx) => {
                const selectedIdx = answers[q.id];
                const b = breakdownMap.get(q.id);
                const correctIdx = canSeeAnswers
                  ? (typeof q.correctIndex === 'number' ? q.correctIndex : b?.correctIndex)
                  : null;

                return (
                  <div
                    key={q.id || idx}
                    className="card"
                    style={{
                      borderRadius: '14px',
                      border: '1px solid var(--c-border)',
                      padding: '20px',
                      background: 'var(--c-surface)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '10px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-brand)', background: 'rgba(99, 102, 241, 0.1)', padding: '4px 10px', borderRadius: '6px' }}>
                        Question {idx + 1} of {questions.length}
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)' }}>
                        {q.marks || 1} {Number(q.marks || 1) === 1 ? 'Mark' : 'Marks'}
                        {assessment?.maxMarks && questions.reduce((s, item) => s + Number(item.marks || 1), 0) !== Number(assessment.maxMarks)
                          ? ` (scaled to ${assessment.maxMarks} Pts total)`
                          : ''}
                      </span>
                    </div>

                    <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '14px', lineHeight: '1.5' }}>
                      {q.question}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {(q.options || []).map((opt, optIdx) => {
                        const isPicked = Number(selectedIdx) === optIdx;
                        const isCorrectOpt = canSeeAnswers && typeof correctIdx === 'number' && correctIdx === optIdx;
                        const isWrongPick = canSeeAnswers && isPicked && typeof correctIdx === 'number' && correctIdx !== optIdx;

                        let borderColor = isPicked ? '#4F46E5' : '#E2E8F0';
                        let bg = isPicked ? 'rgba(99, 102, 241, 0.06)' : '#fff';
                        if (isCorrectOpt) {
                          borderColor = '#10B981';
                          bg = 'rgba(16, 185, 129, 0.08)';
                        } else if (isWrongPick) {
                          borderColor = '#EF4444';
                          bg = 'rgba(239, 68, 68, 0.08)';
                        }

                        return (
                          <label
                            key={optIdx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '12px',
                              padding: '12px 14px',
                              borderRadius: '10px',
                              border: `1.5px solid ${borderColor}`,
                              background: bg,
                              cursor: isSubmittedLocked ? 'default' : 'pointer',
                              margin: 0,
                              fontSize: '13.5px',
                              fontWeight: isPicked ? '700' : '500',
                              color: 'var(--c-text-strong)',
                            }}
                          >
                            <input
                              type="radio"
                              name={`quiz-q-${q.id}`}
                              disabled={isSubmittedLocked || submitting}
                              checked={isPicked}
                              onChange={() => handleSelectOption(q.id, optIdx)}
                              style={{ cursor: isSubmittedLocked ? 'default' : 'pointer' }}
                            />
                            <span style={{ flex: 1 }}>
                              <strong style={{ marginRight: '8px', color: 'var(--c-text-muted)' }}>{String.fromCharCode(65 + optIdx)}.</strong>
                              {opt}
                            </span>
                            {isCorrectOpt && (
                              <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                                <i className="fa-solid fa-check me-1"></i> Correct
                              </span>
                            )}
                            {isWrongPick && (
                              <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-danger-fg)' }}>
                                <i className="fa-solid fa-xmark me-1"></i> Incorrect
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!isSubmittedLocked && questions.length > 0 && (
            <div
              style={{
                marginTop: '16px',
                padding: '16px 20px',
                background: 'var(--c-surface)',
                border: '1px solid var(--c-border)',
                borderRadius: '14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '14px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text)' }}>
                Answered: <span style={{ color: 'var(--c-brand)' }}>{answeredCount}</span> / {questions.length} questions
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit({ auto: false })}
                className="btn btn-primary"
                style={{
                  background: 'var(--c-brand)',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '10px 22px',
                  fontWeight: '700',
                  fontSize: '13.5px',
                  color: '#fff',
                }}
              >
                {submitting ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin me-2"></i> Submitting...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-paper-plane me-2"></i> Submit Quiz Answers
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default LmsAssessmentsAssignmentQuiz;

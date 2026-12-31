import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import interviewService from '../../../../services/interview.service';
import { useConfirmDialog } from '../../../../components';

const card = {
  background: 'var(--surface, #ffffff)',
  border: '1px solid var(--border-color, var(--c-border))',
  borderRadius: '16px',
  padding: '18px',
  color: 'var(--text-main, #0f172a)',
  boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
};

const InterviewSessionPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [state, setState] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(1);

  const [selectedOption, setSelectedOption] = useState(null);
  const [answerText, setAnswerText] = useState('');
  const [modelAnswer, setModelAnswer] = useState(null);
  const [selfRating, setSelfRating] = useState(0);
  const [secondsElapsed, setSecondsElapsed] = useState(0);

  const loadQuestion = async (n, followNextUnanswered = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await interviewService.getSessionQuestion(id, n);
      if (res.status === 'COMPLETED') {
        navigate(`/unilms/lms/career/interview/result/${id}`, { replace: true });
        return;
      }
      if (followNextUnanswered && res.alreadyAnswered && res.nextUnansweredIndex !== n) {
        const nextRes = await interviewService.getSessionQuestion(id, res.nextUnansweredIndex);
        setState(nextRes);
        setCurrentIndex(nextRes.currentIndex);
      } else {
        setState(res);
        setCurrentIndex(res.currentIndex);
      }
      setSelectedOption(null);
      setAnswerText('');
      setModelAnswer(null);
      setSelfRating(0);
      setSecondsElapsed(0);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load question.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestion(1, true);
  }, [id]);

  useEffect(() => {
    if (loading || modelAnswer) return undefined;
    const t = setInterval(() => setSecondsElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [loading, modelAnswer, currentIndex]);

  const q = state?.question;
  const isMcq = q?.type === 'MCQ';

  const handleNextOrFinish = async () => {
    if (!state) return;
    if (currentIndex >= state.totalQuestions) {
      await interviewService.completeSession(id);
      navigate(`/unilms/lms/career/interview/result/${id}`, { replace: true });
    } else {
      await loadQuestion(currentIndex + 1, false);
    }
  };

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (!q || submitting) return;
    setError('');

    if (isMcq && selectedOption === null) {
      setError('Please select an option.');
      return;
    }
    if (!isMcq && answerText.trim().length < 30) {
      setError('Please write at least 30 characters before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await interviewService.submitAnswer(id, {
        questionId: q.id,
        selectedOptionIndex: isMcq ? selectedOption : undefined,
        answerText: isMcq ? undefined : answerText.trim(),
        timeTakenSeconds: secondsElapsed,
      });

      if (isMcq) {
        await handleNextOrFinish();
      } else {
        setModelAnswer(res.modelAnswer || 'No model answer recorded.');
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to submit answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRatingAndNext = async () => {
    if (!q) return;
    if (selfRating < 1 || selfRating > 5) {
      setError('Please pick a self-rating between 1 and 5.');
      return;
    }
    setSubmitting(true);
    try {
      await interviewService.rateAnswer(id, q.id, selfRating);
      await handleNextOrFinish();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to save rating.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExit = async () => {
    const ok = await confirm({
      title: 'Exit Practice Session?',
      message: 'Are you sure you want to abandon this practice session?',
      confirmText: 'Exit Session',
      variant: 'danger',
    });
    if (!ok) return;
    await interviewService.abandonSession(id).catch(() => {});
    navigate('/unilms/lms/career/interview');
  };

  if (loading && !state) {
    return <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted, #64748b)' }}>Loading session…</div>;
  }

  const pct = state?.totalQuestions ? Math.round((currentIndex / state.totalQuestions) * 100) : 0;

  return (
    <div style={{ maxWidth: '820px', margin: '0 auto', padding: '24px 16px', display: 'grid', gap: '16px' }}>
      <ConfirmDialog />

      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: 700 }}>{state?.targetRole} · {state?.type}</div>
          <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main, #0f172a)' }}>
            Question {currentIndex} of {state?.totalQuestions || 0}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {isMcq && (
            <span style={{ padding: '6px 12px', borderRadius: '999px', background: secondsElapsed > 60 ? '#FEE2E2' : '#EEF2FF', color: secondsElapsed > 60 ? '#B91C1C' : '#4338CA', fontSize: '12.5px', fontWeight: 700 }}>
              {secondsElapsed}s / 60s
            </span>
          )}
          <button
            type="button"
            onClick={handleExit}
            style={{ padding: '7px 14px', borderRadius: '8px', background: 'var(--c-surface)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', fontWeight: 700, fontSize: '12.5px', cursor: 'pointer' }}
          >
            Exit
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div style={{ height: '6px', borderRadius: '999px', background: 'var(--border-color, #e2e8f0)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--c-brand)', transition: 'width 0.25s' }} />
      </div>

      {error && (
        <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '10px 14px', borderRadius: '10px', fontSize: '13px', fontWeight: 600 }}>
          {error}
        </div>
      )}

      {q && (
        <div style={card}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)' }}>{q.type}</span>
            <span style={{ fontSize: '12px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: 'var(--c-surface-subtle)', color: 'var(--c-text)' }}>{q.difficulty}</span>
          </div>

          <h2 style={{ margin: '0 0 18px', fontSize: '17px', lineHeight: 1.5, fontWeight: 700, color: 'var(--text-main, #0f172a)' }}>{q.questionText}</h2>

          {!modelAnswer ? (
            <form onSubmit={handleSubmitAnswer} style={{ display: 'grid', gap: '12px' }}>
              {isMcq ? (
                (Array.isArray(q.options) ? q.options : []).map((opt, idx) => {
                  const chosen = selectedOption === idx;
                  return (
                    <label
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '12px 14px',
                        borderRadius: '10px',
                        background: chosen ? '#EEF2FF' : 'var(--surface, #ffffff)',
                        border: chosen ? '1.5px solid #6366f1' : '1px solid var(--border-color, #cbd5e1)',
                        cursor: 'pointer',
                      }}
                    >
                      <input type="radio" name="mcqOption" checked={chosen} onChange={() => setSelectedOption(idx)} />
                      <span style={{ fontSize: '14px', fontWeight: chosen ? 700 : 500 }}>{opt}</span>
                    </label>
                  );
                })
              ) : (
                <div>
                  <textarea
                    rows={5}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="Write your answer (minimum 30 characters)…"
                    style={{ width: '100%', padding: '12px', borderRadius: '10px', background: 'var(--surface, #ffffff)', border: '1.5px solid var(--border-color, var(--c-border))', color: 'var(--text-main, #0f172a)', fontSize: '14px' }}
                  />
                  <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '4px' }}>
                    {answerText.trim().length} / 30 minimum characters
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                style={{
                  marginTop: '6px',
                  padding: '12px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'var(--c-brand)',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '14px',
                  cursor: submitting ? 'wait' : 'pointer',
                }}
              >
                {submitting ? 'Submitting…' : currentIndex >= (state?.totalQuestions || 1) && isMcq ? 'Submit & Finish' : 'Submit Answer'}
              </button>
            </form>
          ) : (
            <div style={{ display: 'grid', gap: '14px' }}>
              <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--c-success-bg)', border: '1px solid #A7F3D0' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-success-fg)', marginBottom: '6px' }}>Model Answer</div>
                <div style={{ fontSize: '13.5px', lineHeight: 1.55, color: '#065F46' }}>{modelAnswer}</div>
              </div>

              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '8px' }}>Self-Rate Your Answer (1–5)</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {[1, 2, 3, 4, 5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelfRating(r)}
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '10px',
                        border: selfRating === r ? '2px solid #6366f1' : '1px solid var(--border-color, #cbd5e1)',
                        background: selfRating === r ? '#EEF2FF' : 'var(--surface, #ffffff)',
                        color: selfRating === r ? '#4338CA' : 'var(--text-main, #0f172a)',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSaveRatingAndNext}
                style={{
                  padding: '12px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'var(--c-brand)',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '14px',
                  cursor: submitting ? 'wait' : 'pointer',
                }}
              >
                {currentIndex >= (state?.totalQuestions || 1) ? 'Finish Session' : 'Next Question'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default InterviewSessionPage;

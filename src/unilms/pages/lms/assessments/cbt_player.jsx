import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { cbtService } from '../../../services/cbt.service';
import { confirmText, notify } from '../../../utils/notify';

const LmsAssessmentsCbtPlayer = () => {
  const [searchParams] = useSearchParams();
  const quizId = searchParams.get('quizId');

  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [result, setResult] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;

  const submittingRef = useRef(false);

  const showResult = (r) => {
    setIsSubmitted(true);
    setResult(r);
  };

  // Start or resume this student's attempt at the selected quiz.
  // Questions arrive WITHOUT correct answers; scoring happens on the server.
  useEffect(() => {
    const initSession = async () => {
      setLoading(true);
      setLoadError(null);
      if (!quizId) {
        setLoadError('No exam selected. Please open the exam from your Quizzes page.');
        setLoading(false);
        return;
      }
      try {
        const s = await cbtService.startOrResumeSession(quizId);
        if (s?.alreadySubmitted) {
          setSession({ id: s.sessionId, title: s.quizTitle });
          showResult(s);
          return;
        }
        setSession({ id: s.sessionId || s.id, title: s.title });
        setRemainingSeconds(Number(s.remainingSeconds) || 0);
        setTabSwitches(s.tabSwitchCount || 0);
        setAnswers(s.answers && typeof s.answers === 'object' ? s.answers : {});
        setQuestions(
          (Array.isArray(s.questions) ? s.questions : []).map((q, idx) => ({
            id: q.id,
            text: q.questionText || `Question ${idx + 1}`,
            points: Number(q.points) || 0,
            options: (Array.isArray(q.options) ? q.options : []).map((text, optIdx) => ({ id: optIdx, text })),
          }))
        );
      } catch (err) {
        setLoadError(err.message || 'This exam could not be started.');
      } finally {
        setLoading(false);
      }
    };

    initSession();
  }, [quizId]);

  const submitAttempt = async ({ auto = false } = {}) => {
    if (!session || submittingRef.current || isSubmitted) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await cbtService.submitSession(session.id, { answers: answersRef.current });
      showResult(res);
      if (auto) {
        setToastMsg('Time is up — your exam was submitted automatically.');
        setTimeout(() => setToastMsg(null), 5000);
      }
    } catch (err) {
      submittingRef.current = false;
      notify(err.message || 'Failed to submit the exam. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // 1-sec countdown (display only — the server enforces the real deadline)
  useEffect(() => {
    if (isSubmitted || loading || !session) return;

    const ticker = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(ticker);
          submitAttempt({ auto: true });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(ticker);
  }, [isSubmitted, loading, session]);

  // 30-sec autosave heartbeat; also re-syncs the timer with the server
  useEffect(() => {
    if (isSubmitted || !session) return;

    const heartbeat = setInterval(async () => {
      try {
        const hb = await cbtService.recordHeartbeat(session.id, { answers: answersRef.current });
        if (hb?.alreadySubmitted) {
          showResult(hb);
        } else if (typeof hb?.remainingSeconds === 'number') {
          setRemainingSeconds(hb.remainingSeconds);
        }
      } catch (e) {
        console.warn('Heartbeat autosave error:', e.message);
      }
    }, 30000);

    return () => clearInterval(heartbeat);
  }, [session, isSubmitted]);

  // Tab-switch detection (logged on the attempt for staff review)
  useEffect(() => {
    if (isSubmitted || !session) return;

    const handleVisibility = async () => {
      if (document.hidden) {
        setTabSwitches((prev) => prev + 1);
        setToastMsg('Warning: switching tabs is recorded on your exam attempt.');
        setTimeout(() => setToastMsg(null), 4000);

        try {
          await cbtService.recordHeartbeat(session.id, {
            answers: answersRef.current,
            tabSwitched: true,
          });
        } catch {
          // The next autosave will record it.
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [session, isSubmitted]);

  const handleSelectOption = (qId, optionId) => {
    if (isSubmitted) return;
    setAnswers((prev) => ({
      ...prev,
      [qId]: optionId,
    }));
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    const unanswered = questions.filter((q) => answers[q.id] === undefined).length;
    const msg = unanswered > 0
      ? `You have ${unanswered} unanswered question(s). Submit anyway? You cannot change answers after submitting.`
      : 'Submit your exam? You cannot change answers after submitting.';
    if (!(await confirmText(msg))) return;
    await submitAttempt();
  };

  const formatTimer = (totalSec) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '800px', margin: '40px auto', textAlign: 'center', padding: '28px' }}>
        <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '32px', color: 'var(--c-brand)' }}></i>
        <p style={{ marginTop: '16px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Initializing CBT Exam Secure Environment...</p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '20px' }}>
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            background: 'var(--c-danger-bg)',
            border: '1px solid #FCA5A5',
            color: 'var(--c-danger-fg)',
            padding: '12px 18px',
            borderRadius: '10px',
            boxShadow: '0 4px 14px rgba(0,0,0,0.1)',
            fontWeight: '700',
            fontSize: '13px',
          }}
        >
          <i className="fa-solid fa-triangle-exclamation me-2"></i>
          {toastMsg}
        </div>
      )}

      {/* Header */}
      <div style={{ marginBottom: '16px' }}>
        <Link
          to="/unilms/lms/quizzes"
          className="btn btn-sm btn-outline"
          style={{ marginBottom: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
        >
          <i className="fa-solid fa-arrow-left"></i> Back to Quizzes
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
          <div>
            <span
              className="badge"
              style={{ background: 'rgba(6, 182, 212, 0.12)', color: '#0891B2', fontSize: '12px', fontWeight: '700', marginBottom: '6px', display: 'inline-block', padding: '4px 10px', borderRadius: '6px' }}
            >
              <i className="fa-solid fa-list-check me-1"></i> CBT Online Examination
            </span>
            <h2 style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)', margin: '0 0 6px' }}>
              {session?.title || 'Computer Based Assessment'}
            </h2>
            <p style={{ color: 'var(--c-text-muted)', fontSize: '13px', margin: '0' }}>
              Your answers are saved automatically every 30 seconds. Tab switches are recorded: <strong>{tabSwitches}</strong>.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <div style={{ background: 'var(--c-surface)', padding: '10px 16px', borderRadius: '12px', border: '1px solid var(--c-border)', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Total Questions</div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-brand)' }}>{questions.length}</div>
            </div>
            <div style={{ background: 'var(--c-danger-bg)', padding: '10px 16px', borderRadius: '12px', border: '1px solid #fca5a5', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', fontWeight: '700' }}>Time Remaining</div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-danger-fg)' }}>
                {formatTimer(remainingSeconds)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {loadError ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--c-border)' }}>
          <i className="fa-solid fa-circle-exclamation" style={{ fontSize: '42px', color: '#f59e0b', marginBottom: '16px' }}></i>
          <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '6px' }}>Exam not available</h3>
          <p style={{ color: 'var(--c-text-muted)', fontSize: '13.5px', margin: '0 0 18px' }}>{loadError}</p>
          <Link to="/unilms/lms/quizzes" className="btn btn-outline" style={{ textDecoration: 'none' }}>Back to Quizzes</Link>
        </div>
      ) : isSubmitted ? (
        <div style={{ textAlign: 'center', padding: '40px 24px', borderRadius: '20px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--c-success-bg)', color: '#166534', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', margin: '0 auto 16px' }}>
            <i className="fa-solid fa-circle-check"></i>
          </div>
          <h3 style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '8px' }}>
            {result?.status === 'TIMED_OUT' ? 'Time Up — Exam Submitted' : 'Exam Submitted'}
          </h3>
          <p style={{ color: 'var(--c-text-muted)', fontSize: '13.5px', marginBottom: '20px' }}>
            {result?.submittedAt ? `Submitted on ${new Date(result.submittedAt).toLocaleString()}. ` : ''}Each exam can be attempted once.
          </p>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '16px', background: 'var(--c-surface-subtle)', padding: '12px 24px', borderRadius: '12px', border: '1px solid var(--c-border)', marginBottom: '16px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <span style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}>Your Score:</span>
            <span style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-brand)' }}>
              {result?.marksObtained ?? 0} / {result?.maxMarks ?? 0}
            </span>
            <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text)' }}>
              ({result?.score ?? 0}%)
            </span>
            {result?.passed !== null && result?.passed !== undefined && (
              <span className="badge" style={{ background: result.passed ? '#dcfce7' : '#fee2e2', color: result.passed ? '#166534' : '#b91c1c', padding: '4px 10px', borderRadius: '6px', fontWeight: '700' }}>
                {result.passed ? 'Passed' : 'Not Passed'}
              </span>
            )}
          </div>
          <div>
            <Link to="/unilms/lms/quizzes" className="btn btn-primary" style={{ padding: '10px 24px', background: 'var(--c-brand)', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: '700' }}>
              Back to Quizzes
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {questions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '50px 20px', background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--c-border)' }}>
                <i className="fa-solid fa-clipboard-question" style={{ fontSize: '42px', color: 'var(--c-text-muted)', marginBottom: '16px' }}></i>
                <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '6px' }}>No Questions Found</h3>
                <p style={{ color: 'var(--c-text-muted)', fontSize: '13.5px', margin: 0 }}>
                  This CBT exam session does not currently contain active questions. Please verify with your instructor.
                </p>
              </div>
            ) : (
              questions.map((q, idx) => (
                <div key={q.id} style={{ borderRadius: '16px', border: '1px solid var(--c-border)', padding: '18px', background: 'var(--c-surface)', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', fontSize: '12px', fontWeight: '700', padding: '4px 10px', borderRadius: '8px' }}>
                      Question {idx + 1} of {questions.length}
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)' }}>
                      {q.points} Marks
                    </span>
                  </div>

                  <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '18px', lineHeight: '1.5' }}>
                    {q.text}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {q.options.map((opt) => {
                      const isSelected = answers[q.id] === opt.id;
                      return (
                        <div
                          key={opt.id}
                          onClick={() => handleSelectOption(q.id, opt.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '12px 16px',
                            borderRadius: '10px',
                            border: isSelected ? '2px solid #7C3AED' : '1px solid #e2e8f0',
                            background: isSelected ? '#F5F3FF' : '#fff',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <div
                            style={{
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              border: isSelected ? '6px solid #7C3AED' : '2px solid #cbd5e1',
                              background: 'var(--c-surface)',
                            }}
                          />
                          <span style={{ fontSize: '13px', color: 'var(--c-text)', fontWeight: isSelected ? '700' : '500' }}>
                            {opt.text}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}

            {questions.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                  style={{ padding: '12px 28px', background: 'var(--c-brand)', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: '700', fontSize: '13.5px', cursor: submitting ? 'wait' : 'pointer', boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)' }}
                >
                  <i className={submitting ? 'fa-solid fa-spinner fa-spin me-2' : 'fa-solid fa-paper-plane me-2'}></i> {submitting ? 'Submitting...' : 'Submit Exam'}
                </button>
              </div>
            )}
          </div>
        </form>
      )}
    </div>
  );
};

export default LmsAssessmentsCbtPlayer;

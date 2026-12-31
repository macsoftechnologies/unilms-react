import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import lmsService from '../../../services/lms.service';
import { useVideoWatchTime, videoProviderOf } from '../../../utils/useVideoWatchTime';

const LmsAssessmentsVideoPlayer = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const courseId = searchParams.get('courseId');
  const lessonId = searchParams.get('lessonId');

  const [loading, setLoading] = useState(Boolean(courseId && lessonId));
  const [course, setCourse] = useState(null);
  const [lesson, setLesson] = useState(null);
  const [error, setError] = useState('');
  const [progressInfo, setProgressInfo] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const positionRef = useRef(0);
  const playerHostRef = useRef(null);
  const vimeoIframeRef = useRef(null);

  useEffect(() => {
    if (!courseId || !lessonId) {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await lmsService.getCourseById(courseId);
        const courseData = res?.data || res;
        if (!active) return;
        setCourse(courseData);
        const foundLesson = (courseData?.modules || [])
          .flatMap((m) => m.lessons || [])
          .find((l) => l.id === lessonId);
        if (!foundLesson) {
          setError('Lesson not found in this course.');
        } else {
          setLesson(foundLesson);
        }
      } catch (err) {
        if (active) setError(err?.response?.data?.message || 'Unable to load video lesson.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [courseId, lessonId]);

  // Video lessons: only seconds actually played count (YouTube / Vimeo player events).
  const { provider: trackedProvider, trackerError } = useVideoWatchTime({
    lesson: lesson?.videoUrl ? lesson : null,
    hostRef: playerHostRef,
    iframeRef: vimeoIframeRef,
    report: async (deltaSeconds, positionSeconds) => {
      const res = await lmsService.recordLessonProgress(lesson.id, deltaSeconds, positionSeconds);
      setProgressInfo(res?.data || res);
    },
  });

  // Lessons without a video (reading / quiz): count time on the page, as before.
  useEffect(() => {
    if (!lesson?.id || lesson.videoUrl) return undefined;
    const interval = setInterval(async () => {
      positionRef.current += 20;
      try {
        const res = await lmsService.recordLessonProgress(lesson.id, 20, positionRef.current);
        setProgressInfo(res?.data || res);
      } catch {
        // Ignore transient network errors during heartbeat
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [lesson?.id, lesson?.videoUrl]);

  const handleBack = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1);
    }
  };

  if (loading) {
    return <div style={{ padding: '48px', textAlign: 'center', color: 'var(--c-text-muted)' }}>Loading lesson...</div>;
  }

  if (!lesson || error) {
    return (
      <div style={{ maxWidth: '720px', margin: '48px auto', padding: '22px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '16px', textAlign: 'center' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--c-text-strong)', marginBottom: '8px' }}>
          {error || 'No video lesson selected'}
        </h2>
        <p style={{ color: 'var(--c-text-muted)', fontSize: '13.5px', marginBottom: '20px' }}>
          Open a video lesson from your enrolled courses in Learn to track watch progress.
        </p>
        <Link to="/unilms/lms/learn" className="btn btn-primary" style={{ textDecoration: 'none' }}>
          Go to Learn
        </Link>
      </div>
    );
  }

  const quizQuestions = Array.isArray(lesson.quizJson) ? lesson.quizJson : [];
  const hasQuiz = quizQuestions.length > 0;

  const handleFinishCheckpoint = (e) => {
    e.preventDefault();
    let total = 0;
    quizQuestions.forEach((q, idx) => {
      const qKey = q.id ?? idx;
      const correct = q.correctIndex !== undefined ? q.correctIndex : q.correctOption;
      if (selectedAnswers[qKey] === correct) {
        total += Number(q.marks || 1);
      }
    });
    setQuizScore(total);
    setQuizSubmitted(true);
  };

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <Link
              to="/unilms/lms/learn"
              onClick={handleBack}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px', borderRadius: '8px', textDecoration: 'none', background: 'var(--c-surface-subtle)', color: 'var(--c-text)', fontWeight: '700' }}
            >
              <i className="fa-solid fa-arrow-left"></i> Back
            </Link>
            {progressInfo && (
              <span style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontSize: '12px', fontWeight: '700', padding: '4px 10px', borderRadius: '20px' }}>
                Course Progress: {progressInfo.courseProgressPct ?? 0}% {progressInfo.completed ? '• Lesson Completed' : ''}
              </span>
            )}
          </div>
          <h1 style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-main, #0F172A)', margin: '4px 0' }}>
            {lesson.title}
          </h1>
          <p style={{ color: 'var(--text-muted, #64748B)', fontSize: '13px', margin: 0 }}>
            {course?.title || ''} &bull;{' '}
            {lesson.durationSec
              ? `${Math.floor(lesson.durationSec / 60)}:${String(lesson.durationSec % 60).padStart(2, '0')}`
              : `${lesson.durationMinutes} min`}
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: hasQuiz ? '1.2fr 0.8fr' : '1fr', gap: '16px', alignItems: 'start' }}>
        <div className="card" style={{ padding: 0, overflow: 'hidden', borderRadius: '18px', border: '1px solid var(--c-border)', background: '#000' }}>
          {lesson.videoUrl && videoProviderOf(lesson) === 'youtube' ? (
            <div style={{ position: 'relative', width: '100%', paddingTop: '56.25%' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
                <div ref={playerHostRef} style={{ width: '100%', height: '100%' }} />
              </div>
            </div>
          ) : lesson.videoUrl ? (
            <div style={{ position: 'relative', width: '100%', paddingTop: '56.25%' }}>
              <iframe
                ref={trackedProvider === 'vimeo' ? vimeoIframeRef : undefined}
                src={lesson.videoUrl}
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 0 }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                title={lesson.title}
              />
            </div>
          ) : (
            <div style={{ padding: '22px', color: 'var(--c-text-strong)', background: 'var(--c-surface)', whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: '13.5px' }}>
              {lesson.textContent || (hasQuiz ? 'Answer the quiz to complete this lesson.' : '')}
            </div>
          )}
          {lesson.videoUrl && (trackerError || !trackedProvider) && (
            <div style={{ padding: '10px 16px', background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', fontSize: '12.5px' }}>
              {trackerError || 'Watch time is tracked only for YouTube and Vimeo videos.'}
            </div>
          )}
          {lesson.videoUrl && lesson.textContent && (
            <div style={{ padding: '18px 22px', color: 'var(--c-text-strong)', background: 'var(--c-surface)', whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: '13.5px' }}>{lesson.textContent}</div>
          )}
        </div>

        {hasQuiz && (
          <div className="card" style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '18px', padding: '18px' }}>
            <h2 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '16px' }}>
              Lesson Quiz ({quizQuestions.length} Questions)
            </h2>
            {quizSubmitted ? (
              <div style={{ padding: '16px', background: 'var(--c-success-bg)', borderRadius: '12px', color: '#065f46', fontWeight: 700 }}>
                Quiz score: {quizScore} / {quizQuestions.reduce((t, q) => t + Number(q.marks || 1), 0)}
              </div>
            ) : (
              <>
                {quizQuestions.map((q, idx) => {
                  const qKey = q.id ?? idx;
                  return (
                    <div key={qKey} style={{ marginBottom: '18px', padding: '14px', borderRadius: '12px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)' }}>
                      <p style={{ margin: '0 0 10px', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-strong)' }}>
                        {idx + 1}. {q.questionText || q.question}
                      </p>
                      {(q.options || []).map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qKey]: oIdx }))}
                          style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', borderRadius: '8px', background: selectedAnswers[qKey] === oIdx ? '#C7D2FE' : '#fff', border: '1px solid var(--c-border)', cursor: 'pointer', marginBottom: '6px', fontSize: '12.5px' }}
                        >
                          <input type="radio" checked={selectedAnswers[qKey] === oIdx} readOnly />
                          <span>{opt}</span>
                        </div>
                      ))}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={handleFinishCheckpoint}
                  style={{ width: '100%', padding: '12px', borderRadius: '10px', background: 'var(--primary, #6366F1)', color: '#fff', border: 'none', fontWeight: '700', cursor: 'pointer' }}
                >
                  Submit Quiz
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default LmsAssessmentsVideoPlayer;

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import lmsService from '../../../services/lms.service';

// Student: one course — curriculum, enrolment and progress. Lessons open in the player,
// which records watch time; progress is computed on the server.
const fmt = (sec) => `${Math.floor((Number(sec) || 0) / 60)}:${String((Number(sec) || 0) % 60).padStart(2, '0')}`;

const LmsLearnCourse = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const courseId = params.get('courseId');
  const [course, setCourse] = useState(null);
  const [enrolment, setEnrolment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [c, mine] = await Promise.all([lmsService.getCourseById(courseId), lmsService.getMyCourses().catch(() => [])]);
      setCourse(c?.data && !c.modules ? c.data : c);
      const list = Array.isArray(mine) ? mine : mine?.data || [];
      setEnrolment(list.find((e) => e.courseId === courseId) || null);
    } catch (e) {
      setError(e?.response?.data?.message || 'This course is not available.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (courseId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const progressByLesson = useMemo(() => new Map((enrolment?.lessonProgress || []).map((p) => [p.lessonId, p])), [enrolment]);
  const lessons = useMemo(() => (course?.modules || []).flatMap((m) => m.lessons || []), [course]);
  const nextLesson = lessons.find((l) => !progressByLesson.get(l.id)?.completedAt) || lessons[0];

  const enrol = async () => {
    setBusy(true);
    try {
      await lmsService.enrollCourse(courseId);
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || 'Could not enrol in this course.');
    } finally {
      setBusy(false);
    }
  };

  const open = (l) => navigate(`/unilms/lms/assessments/video_player?courseId=${courseId}&lessonId=${l.id}`);

  if (!courseId) return <div style={{ padding: '40px' }}>No course selected.</div>;
  if (loading) return <div style={{ padding: '40px', color: '#64748b' }}>Loading course…</div>;
  if (error || !course) {
    return (
      <div style={{ maxWidth: '720px', margin: '40px auto', padding: '24px', background: '#fff', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
        <div style={{ fontWeight: 700, marginBottom: '10px' }}>{error || 'Course not found.'}</div>
        <Link to="/unilms/lms/learn">Back to Learn</Link>
      </div>
    );
  }

  const pct = Number(enrolment?.progressPct || 0);
  const card = { background: 'var(--surface, #fff)', border: '1px solid var(--border, #E2E8F0)', borderRadius: '14px', padding: '18px' };

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '20px 16px' }}>
      <Link to="/unilms/lms/learn" style={{ fontSize: '13px', fontWeight: 700, textDecoration: 'none' }}>
        <i className="fa-solid fa-arrow-left me-1"></i> Learn
      </Link>
      <div style={{ ...card, marginTop: '10px', display: 'flex', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
        <div style={{ maxWidth: '680px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6366F1', textTransform: 'uppercase' }}>
            {course.category} · {course.level}
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '4px 0 8px' }}>{course.title}</h1>
          <div style={{ fontSize: '14px', color: '#475569', whiteSpace: 'pre-wrap' }}>{course.description}</div>
          <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '8px' }}>
            {(course.modules || []).length} modules · {lessons.length} lessons · {fmt(lessons.reduce((t, l) => t + (l.durationSec || l.durationMinutes * 60 || 0), 0))} total
          </div>
        </div>
        <div style={{ minWidth: '220px' }}>
          {enrolment ? (
            <>
              <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '6px' }}>
                Your progress: {pct}%{enrolment.status === 'COMPLETED' ? ' · Completed' : ''}
              </div>
              <div style={{ height: '8px', background: '#E2E8F0', borderRadius: '6px', overflow: 'hidden', marginBottom: '12px' }}>
                <div style={{ width: `${Math.min(100, pct)}%`, height: '100%', background: '#10B981' }} />
              </div>
              {nextLesson && (
                <button type="button" className="btn btn-primary" style={{ width: '100%', borderRadius: '10px', fontWeight: 700 }} onClick={() => open(nextLesson)}>
                  {pct > 0 ? 'Continue' : 'Start'}: {nextLesson.title}
                </button>
              )}
            </>
          ) : (
            <button type="button" className="btn btn-primary" disabled={busy} style={{ width: '100%', borderRadius: '10px', fontWeight: 700 }} onClick={enrol}>
              {busy ? 'Enrolling…' : 'Enrol in this course'}
            </button>
          )}
        </div>
      </div>

      <div style={{ ...card, marginTop: '14px' }}>
        {(course.modules || []).map((m, mi) => (
          <div key={m.id} style={{ marginBottom: '14px' }}>
            <div style={{ fontWeight: 800, marginBottom: '6px' }}>
              {mi + 1}. {m.title}
            </div>
            {(m.lessons || []).map((l) => {
              const p = progressByLesson.get(l.id);
              const done = Boolean(p?.completedAt);
              const total = l.durationSec || l.durationMinutes * 60 || 0;
              return (
                <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: '8px', border: '1px solid #F1F5F9', marginBottom: '6px' }}>
                  <div style={{ fontSize: '13.5px' }}>
                    <i className={`fa-solid ${done ? 'fa-circle-check' : l.contentType === 'VIDEO' ? 'fa-circle-play' : l.contentType === 'QUIZ' ? 'fa-list-check' : 'fa-file-lines'} me-2`} style={{ color: done ? '#10B981' : '#6366F1' }}></i>
                    {l.title}
                    <span style={{ color: '#94a3b8' }}>
                      {' '}
                      · {fmt(total)}
                      {p && !done && total ? ` · ${Math.min(99, Math.round((p.secondsWatched / total) * 100))}% watched` : ''}
                    </span>
                  </div>
                  <button type="button" className="btn btn-sm btn-outline-primary" disabled={!enrolment} title={enrolment ? '' : 'Enrol first'} onClick={() => open(l)}>
                    {done ? 'Review' : 'Open'}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

export default LmsLearnCourse;

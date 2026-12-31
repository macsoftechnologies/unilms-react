import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import lmsService from '../../../services/lms.service';
import { useVideoWatchTime, videoProviderOf } from '../../../utils/useVideoWatchTime';

const fmt = (sec) => {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const LmsLearnCourse = () => {
  const [params] = useSearchParams();
  const courseId = params.get('courseId') || params.get('id');

  const [course, setCourse] = useState(null);
  const [enrolment, setEnrolment] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState('');
  const [collapsedModules, setCollapsedModules] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progressNote, setProgressNote] = useState('');

  const playerHostRef = useRef(null);
  const vimeoIframeRef = useRef(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [c, mine] = await Promise.all([
        lmsService.getCourseById(courseId),
        lmsService.getMyCourses().catch(() => []),
      ]);
      const courseData = c?.data && !c.modules ? c.data : c;
      setCourse(courseData);
      const list = Array.isArray(mine) ? mine : mine?.data || [];
      const foundEnrol = list.find((e) => e.courseId === courseId || e.course?.id === courseId) || null;
      setEnrolment(foundEnrol);

      const allLessons = (courseData?.modules || []).flatMap((m) => m.lessons || []);
      const pMap = new Map((foundEnrol?.lessonProgress || []).map((p) => [p.lessonId, p]));
      const firstUnfinished = allLessons.find((l) => !pMap.get(l.id)?.completedAt) || allLessons[0];
      if (firstUnfinished && !activeLessonId) {
        setActiveLessonId(firstUnfinished.id);
      }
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

  const progressByLesson = useMemo(
    () => new Map((enrolment?.lessonProgress || []).map((p) => [p.lessonId, p])),
    [enrolment],
  );
  const lessons = useMemo(
    () => (course?.modules || []).flatMap((m) => m.lessons || []),
    [course],
  );
  const activeIndex = Math.max(0, lessons.findIndex((l) => l.id === activeLessonId));
  const activeLesson = lessons[activeIndex] || lessons[0] || null;

  const { provider: trackedProvider, trackerError } = useVideoWatchTime({
    lesson: enrolment && activeLesson?.videoUrl ? activeLesson : null,
    hostRef: playerHostRef,
    iframeRef: vimeoIframeRef,
    report: async (deltaSeconds, positionSeconds) => {
      if (!activeLesson?.id || !enrolment) return;
      const res = await lmsService.recordLessonProgress(activeLesson.id, deltaSeconds, positionSeconds);
      const info = res?.data || res;
      if (info?.courseProgressPct != null) {
        setEnrolment((prev) => (prev ? { ...prev, progressPct: info.courseProgressPct } : prev));
      }
      if (info?.completed) {
        setProgressNote('Lesson completed!');
        const mine = await lmsService.getMyCourses().catch(() => []);
        const list = Array.isArray(mine) ? mine : mine?.data || [];
        const updated = list.find((e) => e.courseId === courseId || e.course?.id === courseId);
        if (updated) setEnrolment(updated);
      }
    },
  });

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

  const modules = course?.modules || [];
  const allCollapsed = modules.length > 0 && modules.every((m) => collapsedModules[m.id]);
  const toggleAllModules = () => {
    const next = {};
    if (!allCollapsed) modules.forEach((m) => { next[m.id] = true; });
    setCollapsedModules(next);
  };

  if (!courseId) return <div style={{ padding: '28px' }}>No course selected.</div>;
  if (loading) return <div style={{ padding: '28px', color: 'var(--c-text-muted)' }}>Loading course…</div>;
  if (error || !course) {
    return (
      <div style={{ maxWidth: '720px', margin: '40px auto', padding: '18px', background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--c-border)' }}>
        <div style={{ fontWeight: 700, marginBottom: '10px' }}>{error || 'Course not found.'}</div>
        <Link to="/unilms/lms/learn" style={{ color: 'var(--c-brand)', fontWeight: 700, textDecoration: 'none' }}>
          ← Back to Masterclasses
        </Link>
      </div>
    );
  }

  const pct = Math.min(100, Math.max(0, Math.round(Number(enrolment?.progressPct || 0))));

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', display: 'grid', gap: '18px', paddingBottom: '32px' }}>
      {/* Top Breadcrumb & Course Progress Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <Link to="/unilms/lms/learn" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--c-brand)', textDecoration: 'none' }}>
            <i className="fa-solid fa-arrow-left me-1"></i> Back to Masterclasses
          </Link>
          <h1 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--c-text-strong)', margin: '4px 0 2px' }}>
            {course.title}
          </h1>
          <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
            {course.category || 'Course'} · {course.level || 'Self-Paced'} · {modules.length} Modules · {lessons.length} Lessons
          </div>
        </div>

        <div style={{ minWidth: '240px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '12px 16px', boxShadow: '0 2px 8px rgba(15,23,42,0.04)' }}>
          {enrolment ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: 'var(--c-text-strong)', marginBottom: '6px' }}>
                <span>Course Progress</span>
                <span style={{ color: 'var(--c-brand)' }}>{pct}%</span>
              </div>
              <div style={{ height: '7px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #533afd, #10b981)', borderRadius: '999px' }} />
              </div>
              {progressNote && <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: 700, marginTop: '6px' }}>{progressNote}</div>}
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={enrol}
              style={{ width: '100%', padding: '10px 16px', borderRadius: '10px', border: 'none', background: 'var(--c-brand)', color: '#fff', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
            >
              {busy ? 'Enrolling…' : 'Enrol in Masterclass'}
            </button>
          )}
        </div>
      </div>

      {/* Dark Cinema Video Player Card */}
      {activeLesson && (
        <div style={{ background: '#0b1120', borderRadius: '20px', overflow: 'hidden', boxShadow: '0 14px 34px rgba(15,23,42,0.22)', border: '1px solid #1e293b' }}>
          {activeLesson.videoUrl && videoProviderOf(activeLesson) === 'youtube' ? (
            <div style={{ position: 'relative', width: '100%', paddingTop: '48%' }}>
              <div style={{ position: 'absolute', inset: 0 }}>
                <div ref={playerHostRef} style={{ width: '100%', height: '100%' }} />
              </div>
            </div>
          ) : activeLesson.videoUrl ? (
            <div style={{ position: 'relative', width: '100%', paddingTop: '48%' }}>
              <iframe
                ref={trackedProvider === 'vimeo' ? vimeoIframeRef : undefined}
                src={activeLesson.videoUrl}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                title={activeLesson.title}
              />
            </div>
          ) : (
            <div style={{ padding: '40px 28px', color: '#e2e8f0', textAlign: 'center' }}>
              <i className="fa-solid fa-file-lines" style={{ fontSize: '32px', color: '#818cf8', marginBottom: '12px' }}></i>
              <div style={{ fontSize: '15px', fontWeight: 700, color: '#fff', marginBottom: '8px' }}>{activeLesson.title}</div>
              <div style={{ fontSize: '13.5px', color: '#cbd5e1', maxWidth: '680px', margin: '0 auto', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                {activeLesson.textContent || 'Select a video lesson below to start watching.'}
              </div>
            </div>
          )}

          <div style={{ padding: '14px 20px', background: '#0f172a', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', color: '#fff' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Lesson {activeIndex + 1} of {lessons.length}
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700 }}>{activeLesson.title}</div>
            </div>
            <div style={{ fontSize: '12.5px', color: '#cbd5e1', fontWeight: 600 }}>
              <i className="fa-regular fa-clock me-1"></i>
              {fmt(activeLesson.durationSec || (activeLesson.durationMinutes || 0) * 60)}
              {trackerError ? ` · ${trackerError}` : ''}
            </div>
          </div>
        </div>
      )}

      {/* Course Curriculum Card (Matches Showcase) */}
      <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '20px', padding: '22px 24px', boxShadow: '0 4px 16px rgba(15,23,42,0.04)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Course Curriculum</h2>
          <button
            type="button"
            onClick={toggleAllModules}
            style={{ background: 'transparent', border: 'none', color: 'var(--c-brand)', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
          >
            {allCollapsed ? 'Expand All' : 'Collapse All'}
          </button>
        </div>

        <div style={{ display: 'grid', gap: '12px' }}>
          {modules.map((m, mi) => {
            const modLessons = m.lessons || [];
            const doneCount = modLessons.filter((l) => Boolean(progressByLesson.get(l.id)?.completedAt)).length;
            const isCollapsed = Boolean(collapsedModules[m.id]);

            return (
              <div key={m.id} style={{ border: '1px solid #f1f5f9', borderRadius: '14px', overflow: 'hidden', background: 'var(--c-surface-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setCollapsedModules((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                  style={{ width: '100%', padding: '12px 16px', background: 'transparent', border: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px', fontWeight: 700, color: 'var(--c-text-strong)' }}>
                    <i className={`fa-solid fa-chevron-${isCollapsed ? 'right' : 'down'}`} style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}></i>
                    <span>{mi + 1}. {m.title}</span>
                  </div>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: doneCount === modLessons.length && modLessons.length > 0 ? '#10b981' : '#64748b' }}>
                    {doneCount}/{modLessons.length}
                  </span>
                </button>

                {!isCollapsed && (
                  <div style={{ background: 'var(--c-surface)', padding: '6px 12px 10px', display: 'grid', gap: '6px' }}>
                    {modLessons.map((l) => {
                      const p = progressByLesson.get(l.id);
                      const done = Boolean(p?.completedAt);
                      const isActive = activeLesson?.id === l.id;
                      const total = l.durationSec || (l.durationMinutes || 0) * 60;
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => setActiveLessonId(l.id)}
                          style={{
                            width: '100%',
                            padding: '10px 12px',
                            borderRadius: '10px',
                            border: isActive ? '1px solid #c7d2fe' : '1px solid transparent',
                            background: isActive ? '#eef2ff' : 'transparent',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', fontWeight: isActive ? 700 : 600, color: isActive ? '#3730a3' : '#1e293b' }}>
                            <i
                              className={`fa-solid ${done ? 'fa-circle-check' : 'fa-circle-play'}`}
                              style={{ color: done ? '#10b981' : isActive ? '#533afd' : '#94a3b8', fontSize: '15px' }}
                            ></i>
                            <span>{l.title}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12.5px', color: 'var(--c-text-muted)', fontWeight: 600 }}>
                            <span>{fmt(total)}</span>
                            {done && <i className="fa-solid fa-check" style={{ color: 'var(--c-success-fg)', fontSize: '12px' }}></i>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Previous / Next Lesson Navigation */}
        {lessons.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '18px', paddingTop: '16px', borderTop: '1px solid #f1f5f9' }}>
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => activeIndex > 0 && setActiveLessonId(lessons[activeIndex - 1].id)}
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                border: '1px solid var(--c-border)',
                background: 'var(--c-surface)',
                color: activeIndex <= 0 ? '#cbd5e1' : '#334155',
                fontWeight: 700,
                fontSize: '13px',
                cursor: activeIndex <= 0 ? 'not-allowed' : 'pointer',
              }}
            >
              ← Previous
            </button>
            <button
              type="button"
              disabled={activeIndex >= lessons.length - 1}
              onClick={() => activeIndex < lessons.length - 1 && setActiveLessonId(lessons[activeIndex + 1].id)}
              style={{
                padding: '9px 20px',
                borderRadius: '10px',
                border: 'none',
                background: activeIndex >= lessons.length - 1 ? '#cbd5e1' : '#533afd',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '13px',
                cursor: activeIndex >= lessons.length - 1 ? 'not-allowed' : 'pointer',
              }}
            >
              Next Lesson →
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default LmsLearnCourse;

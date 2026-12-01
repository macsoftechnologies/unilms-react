import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { studioService, studioError, STATUS_STYLE, fmtDuration } from '../../services/studio.service';

// Plays the course from saved data, as a student will see it. Used by authors and reviewers.
const CreatorPreview = () => {
  const [params] = useSearchParams();
  const courseId = params.get('courseId');
  const [course, setCourse] = useState(null);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [answers, setAnswers] = useState({});

  useEffect(() => {
    if (!courseId) return;
    studioService
      .getCourse(courseId)
      .then((c) => {
        setCourse(c);
        const first = c.modules.flatMap((m) => m.lessons)[0];
        setActiveId(first?.id || null);
      })
      .catch((e) => setError(studioError(e, 'Could not open this course.')));
  }, [courseId]);

  const lessons = useMemo(() => (course ? course.modules.flatMap((m) => m.lessons) : []), [course]);
  const active = lessons.find((l) => l.id === activeId) || null;

  if (!courseId) {
    return (
      <div className="container py-5 text-center">
        <Link to="/unilms/creator/courses" className="btn btn-primary rounded-pill px-4">
          Choose a course to preview
        </Link>
      </div>
    );
  }
  if (error) return <div className="container py-5"><div className="alert alert-danger">{error}</div></div>;
  if (!course) return <div className="container py-5 text-muted">Loading…</div>;

  const st = STATUS_STYLE[course.status] || STATUS_STYLE.Draft;
  const card = { background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px' };

  return (
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <Link to={course.editable ? `/unilms/creator/builder?courseId=${course.id}` : '/unilms/creator/courses'} className="small fw-semibold text-decoration-none">
            <i className="fa-solid fa-arrow-left me-1"></i> {course.editable ? 'Back to builder' : 'My courses'}
          </Link>
          <h2 className="fw-bold mt-1 mb-0" style={{ color: 'var(--text-dark)' }}>
            {course.title} <span style={{ background: st.bg, color: st.fg, padding: '3px 9px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, verticalAlign: 'middle' }}>{course.status}</span>
          </h2>
          <div className="small text-muted">
            {course.category} · {course.level}
            {course.creator ? ` · by ${course.creator.name}` : ''}
          </div>
        </div>
        <span className="badge bg-secondary">Preview — progress is not recorded</span>
      </div>

      <div className="row g-3">
        <div className="col-lg-8">
          <div style={card}>
            {!active ? (
              <div className="text-muted">This course has no lessons yet.</div>
            ) : (
              <>
                <h5 className="fw-bold">{active.title}</h5>
                <div className="small text-muted mb-2">{fmtDuration(active.durationSec)}</div>
                {active.contentType === 'VIDEO' && active.videoUrl && (
                  <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: '10px', overflow: 'hidden', background: '#000' }}>
                    <iframe
                      title={active.title}
                      src={active.videoUrl}
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                      allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                    />
                  </div>
                )}
                {active.textContent && <div style={{ whiteSpace: 'pre-wrap', marginTop: '12px', lineHeight: 1.7 }}>{active.textContent}</div>}
                {active.contentType === 'QUIZ' && Array.isArray(active.quizJson) && (
                  <div className="mt-2">
                    {active.quizJson.map((q, qi) => {
                      const picked = answers[`${active.id}:${qi}`];
                      return (
                        <div key={qi} className="mb-3">
                          <div className="fw-semibold mb-1">
                            {qi + 1}. {q.question}
                          </div>
                          {q.options.map((o, oi) => (
                            <label key={oi} className="d-block small" style={{ color: picked === undefined ? undefined : oi === q.correctIndex ? '#047857' : picked === oi ? '#B91C1C' : undefined }}>
                              <input type="radio" name={`q-${active.id}-${qi}`} className="me-2" checked={picked === oi} onChange={() => setAnswers((a) => ({ ...a, [`${active.id}:${qi}`]: oi }))} />
                              {o}
                            </label>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
          <div style={{ ...card, marginTop: '12px' }}>
            <div className="fw-bold mb-1">About this course</div>
            <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
              {course.description}
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div style={card}>
            {course.modules.map((m, mi) => (
              <div key={m.id} className="mb-2">
                <div className="fw-bold small mb-1">
                  {mi + 1}. {m.title}
                </div>
                {m.lessons.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setActiveId(l.id)}
                    className="btn btn-sm w-100 text-start"
                    style={{ background: l.id === activeId ? 'var(--primary-light, #eef2ff)' : 'transparent', border: 'none', fontSize: '13px' }}
                  >
                    <i className={`fa-solid ${l.contentType === 'VIDEO' ? 'fa-circle-play' : l.contentType === 'QUIZ' ? 'fa-list-check' : 'fa-file-lines'} me-2`}></i>
                    {l.title} <span className="text-muted">· {fmtDuration(l.durationSec)}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreatorPreview;

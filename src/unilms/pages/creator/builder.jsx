import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { studioService, studioError, STATUS_STYLE, fmtDuration } from '../../services/studio.service';
import { confirmText, promptText } from '../../utils/notify';

// Course builder: modules and lessons saved to the server as you go.
// Lesson types: VIDEO (YouTube / Vimeo link, checked by the server), ARTICLE (text), QUIZ (questions).
// Every lesson has a length; it is how student progress is measured.

const emptyLesson = {
  id: null,
  moduleId: null,
  title: '',
  contentType: 'VIDEO',
  videoLink: '',
  minutes: '',
  seconds: '',
  textContent: '',
  quiz: [{ question: '', options: ['', ''], correctIndex: 0 }],
};

const toLessonForm = (l, moduleId) => ({
  id: l.id,
  moduleId,
  title: l.title,
  contentType: l.contentType,
  videoLink: l.videoUrl || '',
  minutes: String(Math.floor((l.durationSec || 0) / 60)),
  seconds: String((l.durationSec || 0) % 60),
  textContent: l.textContent || '',
  quiz:
    Array.isArray(l.quizJson) && l.quizJson.length
      ? l.quizJson.map((q) => ({ question: q.question, options: [...q.options], correctIndex: q.correctIndex }))
      : [{ question: '', options: ['', ''], correctIndex: 0 }],
});

const CreatorBuilder = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const courseId = params.get('courseId');

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(null);
  const [newModule, setNewModule] = useState('');
  const [lessonForm, setLessonForm] = useState(null);

  const load = async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    try {
      const c = await studioService.getCourse(courseId);
      setCourse(c);
      setDetails({ title: c.title, description: c.description, category: c.category, level: c.level, thumbnail: c.thumbnail || '' });
    } catch (e) {
      setError(studioError(e, 'Could not open this course.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const editable = Boolean(course?.editable);
  const totalSec = useMemo(
    () => (course?.modules || []).reduce((t, m) => t + m.lessons.reduce((s, l) => s + (l.durationSec || 0), 0), 0),
    [course],
  );

  const run = async (fn, okMsg) => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await fn();
      if (okMsg) setMsg(okMsg);
      await load();
      return true;
    } catch (e) {
      setError(studioError(e, 'Could not save.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveDetails = (e) => {
    e.preventDefault();
    run(() => studioService.updateCourse(courseId, { ...details, thumbnail: details.thumbnail || '' }), 'Course details saved.');
  };

  const addModule = (e) => {
    e.preventDefault();
    if (!newModule.trim()) return;
    run(() => studioService.addModule(courseId, { title: newModule.trim() }), 'Module added.').then((ok) => ok && setNewModule(''));
  };

  const renameModule = async (m) => {
    const title = (await promptText('Module title', m.title));
    if (title && title.trim() && title.trim() !== m.title) run(() => studioService.updateModule(m.id, { title: title.trim() }), 'Module renamed.');
  };

  const deleteModule = async (m) => {
    if ((await confirmText(`Delete module "${m.title}" and its ${m.lessons.length} lesson(s)?`))) run(() => studioService.deleteModule(m.id), 'Module deleted.');
  };

  const move = (kind, moduleIdx, lessonIdx, dir) => {
    const mods = course.modules.map((m) => ({ id: m.id, lessonIds: m.lessons.map((l) => l.id) }));
    if (kind === 'module') {
      const j = moduleIdx + dir;
      if (j < 0 || j >= mods.length) return;
      [mods[moduleIdx], mods[j]] = [mods[j], mods[moduleIdx]];
    } else {
      const list = mods[moduleIdx].lessonIds;
      const j = lessonIdx + dir;
      if (j < 0 || j >= list.length) return;
      [list[lessonIdx], list[j]] = [list[j], list[lessonIdx]];
    }
    run(() => studioService.reorder(courseId, mods));
  };

  const saveLesson = async (e) => {
    e.preventDefault();
    const f = lessonForm;
    const rawDurationSec = (Number(f.minutes) || 0) * 60 + (Number(f.seconds) || 0);
    const durationSec = f.contentType !== 'VIDEO' && rawDurationSec < 30 ? 300 : rawDurationSec;
    const payload = { title: f.title, contentType: f.contentType, durationSec };
    if (f.contentType === 'VIDEO') {
      payload.videoLink = f.videoLink;
      if (f.textContent.trim()) payload.textContent = f.textContent;
    }
    if (f.contentType === 'ARTICLE') payload.textContent = f.textContent;
    if (f.contentType === 'QUIZ') payload.quizJson = f.quiz;
    const ok = await run(
      () => (f.id ? studioService.updateLesson(f.id, payload) : studioService.addLesson(f.moduleId, payload)),
      f.id ? 'Lesson saved.' : 'Lesson added.',
    );
    if (ok) setLessonForm(null);
  };

  const deleteLesson = async (l) => {
    if ((await confirmText(`Delete lesson "${l.title}"?`))) run(() => studioService.deleteLesson(l.id), 'Lesson deleted.');
  };

  const setQ = (qi, patch) => setLessonForm((f) => ({ ...f, quiz: f.quiz.map((q, i) => (i === qi ? { ...q, ...patch } : q)) }));

  const card = { background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px' };
  const input = { width: '100%', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '8px 10px', fontSize: '13px', background: 'var(--card-bg)', color: 'var(--text-dark)' };
  const label = { display: 'block', fontWeight: 700, fontSize: '12.5px', marginBottom: '4px', color: 'var(--text-dark)' };

  if (!courseId) {
    return (
      <div className="container py-5 text-center">
        <div className="fw-bold mb-2">Choose a course to edit</div>
        <Link to="/unilms/creator/courses" className="btn btn-primary rounded-pill px-4">
          My courses
        </Link>
      </div>
    );
  }
  if (loading) return <div className="container py-5 text-muted">Loading course…</div>;
  if (!course) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">{error || 'Course not found.'}</div>
      </div>
    );
  }

  const st = STATUS_STYLE[course.status] || STATUS_STYLE.Draft;

  return (
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div>
          <Link to="/unilms/creator/courses" className="text-decoration-none small fw-semibold">
            <i className="fa-solid fa-arrow-left me-1"></i> My courses
          </Link>
          <h2 className="fw-bold mt-1 mb-1" style={{ color: 'var(--text-dark)' }}>
            {course.title} <span style={{ background: st.bg, color: st.fg, padding: '3px 9px', borderRadius: '6px', fontWeight: 700, fontSize: '12px', verticalAlign: 'middle' }}>{course.status}</span>
          </h2>
          <div className="small text-muted">
            {course.modules.length} modules · {course.modules.reduce((t, m) => t + m.lessons.length, 0)} lessons · {fmtDuration(totalSec)} total
          </div>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => navigate(`/unilms/creator/preview?courseId=${course.id}`)}>
            Preview as student
          </button>
          {editable && (
            <button type="button" className="btn btn-warning btn-sm fw-bold" disabled={busy} onClick={() => run(() => studioService.submit(course.id), 'Submitted for review. Editing is locked until the review is done.')}>
              Submit for review
            </button>
          )}
          {course.status === 'In review' && (
            <button type="button" className="btn btn-outline-secondary btn-sm" disabled={busy} onClick={() => run(() => studioService.withdraw(course.id), 'Withdrawn back to draft.')}>
              Withdraw from review
            </button>
          )}
          {course.canStartNewVersion && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={async () => {
                setError('');
                try {
                  const draft = await studioService.newVersion(course.id);
                  navigate(`/unilms/creator/builder?courseId=${draft.id}`);
                } catch (e) {
                  setError(studioError(e, 'Could not start a new version.'));
                }
              }}
            >
              {course.openRevision ? 'Continue new version' : 'Edit as new version'}
            </button>
          )}
        </div>
      </div>

      {!editable && (
        <div className="alert alert-warning py-2 small">
          {course.status === 'In review'
            ? 'This course is in review, so it cannot be edited. Withdraw it to make changes.'
            : course.status === 'Published'
            ? 'This course is published. Use "Edit as new version" to make changes; students keep this version until the new one is approved.'
            : `This course is ${course.status.toLowerCase()} and cannot be edited.`}
        </div>
      )}
      {course.revisionOf && (
        <div className="alert alert-info py-2 small">
          This is a new version of “{course.revisionOf.title}”. Students keep seeing the published course until this version is approved;
          then lessons are updated in place and their progress is kept.
        </div>
      )}
      {course.status === 'Changes requested' && course.reviewNote && (
        <div className="alert alert-danger py-2 small">
          <strong>Reviewer asked for changes:</strong> {course.reviewNote}
        </div>
      )}
      {error && <div className="alert alert-danger py-2 small fw-semibold">{error}</div>}
      {msg && <div className="alert alert-success py-2 small fw-semibold">{msg}</div>}

      <div className="row g-3">
        <div className="col-lg-4">
          <form onSubmit={saveDetails} style={card}>
            <div className="fw-bold mb-2">Course details</div>
            <fieldset disabled={!editable || busy}>
              <div className="mb-2">
                <label style={label}>Title</label>
                <input style={input} value={details.title} onChange={(e) => setDetails({ ...details, title: e.target.value })} />
              </div>
              <div className="mb-2">
                <label style={label}>Description</label>
                <textarea style={{ ...input, minHeight: '110px' }} value={details.description} onChange={(e) => setDetails({ ...details, description: e.target.value })} />
              </div>
              <div className="mb-2">
                <label style={label}>Category</label>
                <input style={input} value={details.category} onChange={(e) => setDetails({ ...details, category: e.target.value })} />
              </div>
              <div className="mb-2">
                <label style={label}>Level</label>
                <select style={input} value={details.level} onChange={(e) => setDetails({ ...details, level: e.target.value })}>
                  <option>Beginner</option>
                  <option>Intermediate</option>
                  <option>Advanced</option>
                </select>
              </div>
              <div className="mb-3">
                <label style={label}>Cover image link</label>
                <input style={input} value={details.thumbnail} onChange={(e) => setDetails({ ...details, thumbnail: e.target.value })} />
              </div>
              {editable && (
                <button type="submit" className="btn btn-primary btn-sm rounded-pill px-3">
                  Save details
                </button>
              )}
            </fieldset>
          </form>
        </div>

        <div className="col-lg-8">
          <div style={card}>
            <div className="fw-bold mb-2">Curriculum</div>
            {course.modules.length === 0 && <div className="small text-muted mb-2">No modules yet. Add the first module below.</div>}
            {course.modules.map((m, mi) => (
              <div key={m.id} style={{ border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px', marginBottom: '12px' }}>
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <div className="fw-bold">
                    Module {mi + 1}: {m.title}
                  </div>
                  {editable && (
                    <div className="d-flex gap-1">
                      <button type="button" className="btn btn-sm btn-light" disabled={busy || mi === 0} onClick={() => move('module', mi, null, -1)} title="Move up">
                        <i className="fa-solid fa-arrow-up"></i>
                      </button>
                      <button type="button" className="btn btn-sm btn-light" disabled={busy || mi === course.modules.length - 1} onClick={() => move('module', mi, null, 1)} title="Move down">
                        <i className="fa-solid fa-arrow-down"></i>
                      </button>
                      <button type="button" className="btn btn-sm btn-light" onClick={() => renameModule(m)} title="Rename">
                        <i className="fa-solid fa-pen"></i>
                      </button>
                      <button type="button" className="btn btn-sm btn-light text-danger" onClick={() => deleteModule(m)} title="Delete">
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </div>
                  )}
                </div>
                <div className="mt-2">
                  {m.lessons.length === 0 && <div className="small text-muted">No lessons in this module.</div>}
                  {m.lessons.map((l, li) => (
                    <div key={l.id} className="d-flex justify-content-between align-items-center gap-2 py-1" style={{ borderTop: li ? '1px dashed var(--border-color)' : 'none' }}>
                      <div className="small">
                        <i className={`fa-solid ${l.contentType === 'VIDEO' ? 'fa-circle-play' : l.contentType === 'QUIZ' ? 'fa-list-check' : 'fa-file-lines'} me-2`} style={{ color: 'var(--c-brand)' }}></i>
                        {l.title} <span className="text-muted">· {fmtDuration(l.durationSec)}{l.videoProvider ? ` · ${l.videoProvider}` : ''}</span>
                      </div>
                      {editable && (
                        <div className="d-flex gap-1">
                          <button type="button" className="btn btn-sm btn-light" disabled={busy || li === 0} onClick={() => move('lesson', mi, li, -1)}>
                            <i className="fa-solid fa-arrow-up"></i>
                          </button>
                          <button type="button" className="btn btn-sm btn-light" disabled={busy || li === m.lessons.length - 1} onClick={() => move('lesson', mi, li, 1)}>
                            <i className="fa-solid fa-arrow-down"></i>
                          </button>
                          <button type="button" className="btn btn-sm btn-light" onClick={() => setLessonForm(toLessonForm(l, m.id))}>
                            <i className="fa-solid fa-pen"></i>
                          </button>
                          <button type="button" className="btn btn-sm btn-light text-danger" onClick={() => deleteLesson(l)}>
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {editable && (
                  <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={() => setLessonForm({ ...emptyLesson, moduleId: m.id })}>
                    <i className="fa-solid fa-plus me-1"></i> Add lesson
                  </button>
                )}
              </div>
            ))}
            {editable && (
              <form onSubmit={addModule} className="d-flex gap-2">
                <input style={input} placeholder="New module title" value={newModule} onChange={(e) => setNewModule(e.target.value)} />
                <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy || !newModule.trim()}>
                  Add module
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {lessonForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => !busy && setLessonForm(null)}>
          <form onSubmit={saveLesson} onClick={(e) => e.stopPropagation()} style={{ ...card, width: '640px', maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto' }}>
            <h5 className="fw-bold mb-3">{lessonForm.id ? 'Edit lesson' : 'New lesson'}</h5>
            <div className="mb-2">
              <label style={label}>Title *</label>
              <input style={input} value={lessonForm.title} onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })} required />
            </div>
            <div className="row g-2 mb-2">
              <div className="col-6">
                <label style={label}>Type</label>
                <select style={input} value={lessonForm.contentType} onChange={(e) => setLessonForm({ ...lessonForm, contentType: e.target.value })}>
                  <option value="VIDEO">Video (link)</option>
                  <option value="ARTICLE">Article / notes</option>
                  <option value="QUIZ">Quiz</option>
                </select>
              </div>
              <div className="col-3">
                <label style={label}>Length: min{lessonForm.contentType === 'VIDEO' ? ' *' : ''}</label>
                <input type="number" min="0" style={input} value={lessonForm.minutes} onChange={(e) => setLessonForm({ ...lessonForm, minutes: e.target.value })} />
              </div>
              <div className="col-3">
                <label style={label}>sec</label>
                <input type="number" min="0" max="59" style={input} value={lessonForm.seconds} onChange={(e) => setLessonForm({ ...lessonForm, seconds: e.target.value })} />
              </div>
            </div>
            <div className="small text-muted mb-2">
              {lessonForm.contentType === 'VIDEO' ? 'Enter the video’s exact length; students complete the lesson after watching 90% of it.' : 'Estimated time to read or answer; used for progress.'}
            </div>

            {lessonForm.contentType === 'VIDEO' && (
              <>
                <div className="mb-2">
                  <label style={label}>YouTube or Vimeo link *</label>
                  <input style={input} placeholder="https://www.youtube.com/watch?v=… or https://vimeo.com/…" value={lessonForm.videoLink} onChange={(e) => setLessonForm({ ...lessonForm, videoLink: e.target.value })} required />
                  <div className="small text-muted mt-1">Use unlisted YouTube videos or Vimeo; the link is checked when you save.</div>
                </div>
                <div className="mb-2">
                  <label style={label}>Notes under the video (optional)</label>
                  <textarea style={{ ...input, minHeight: '80px' }} value={lessonForm.textContent} onChange={(e) => setLessonForm({ ...lessonForm, textContent: e.target.value })} />
                </div>
              </>
            )}
            {lessonForm.contentType === 'ARTICLE' && (
              <div className="mb-2">
                <label style={label}>Article text *</label>
                <textarea style={{ ...input, minHeight: '200px' }} value={lessonForm.textContent} onChange={(e) => setLessonForm({ ...lessonForm, textContent: e.target.value })} required />
              </div>
            )}
            {lessonForm.contentType === 'QUIZ' && (
              <div className="mb-2">
                {lessonForm.quiz.map((q, qi) => (
                  <div key={qi} style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '10px', marginBottom: '8px' }}>
                    <div className="d-flex justify-content-between">
                      <label style={label}>Question {qi + 1}</label>
                      {lessonForm.quiz.length > 1 && (
                        <button type="button" className="btn btn-sm btn-link text-danger p-0" onClick={() => setLessonForm((f) => ({ ...f, quiz: f.quiz.filter((_, i) => i !== qi) }))}>
                          remove
                        </button>
                      )}
                    </div>
                    <input style={input} value={q.question} onChange={(e) => setQ(qi, { question: e.target.value })} />
                    {q.options.map((o, oi) => (
                      <div key={oi} className="d-flex align-items-center gap-2 mt-1">
                        <input type="radio" name={`correct-${qi}`} checked={q.correctIndex === oi} onChange={() => setQ(qi, { correctIndex: oi })} title="Correct answer" />
                        <input style={input} value={o} placeholder={`Option ${oi + 1}`} onChange={(e) => setQ(qi, { options: q.options.map((x, i) => (i === oi ? e.target.value : x)) })} />
                        {q.options.length > 2 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-light"
                            onClick={() => setQ(qi, { options: q.options.filter((_, i) => i !== oi), correctIndex: q.correctIndex >= oi && q.correctIndex > 0 ? q.correctIndex - 1 : q.correctIndex })}
                          >
                            <i className="fa-solid fa-xmark"></i>
                          </button>
                        )}
                      </div>
                    ))}
                    {q.options.length < 6 && (
                      <button type="button" className="btn btn-sm btn-link p-0 mt-1" onClick={() => setQ(qi, { options: [...q.options, ''] })}>
                        + option
                      </button>
                    )}
                  </div>
                ))}
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setLessonForm((f) => ({ ...f, quiz: [...f.quiz, { question: '', options: ['', ''], correctIndex: 0 }] }))}>
                  + question
                </button>
                <div className="small text-muted mt-1">Select the radio button next to the correct option.</div>
              </div>
            )}

            <div className="d-flex justify-content-end gap-2 mt-3">
              <button type="button" className="btn btn-light" onClick={() => setLessonForm(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary fw-bold" disabled={busy}>
                {busy ? 'Saving…' : 'Save lesson'}
              </button>
            </div>
            {error && <div className="alert alert-danger py-2 small fw-semibold mt-2 mb-0">{error}</div>}
          </form>
        </div>
      )}
    </div>
  );
};

export default CreatorBuilder;

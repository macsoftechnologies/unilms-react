import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { studioService, studioError, STATUS_STYLE } from '../../services/studio.service';
import { confirmText, promptText } from '../../utils/notify';

// My Courses: the author's real courses with status, licences, enrolments and completions.
// College reviewers (administrators / LMS course permission) also see the college's review queue.
const CreatorCourses = () => {
  const navigate = useNavigate();
  const role = String(localStorage.getItem('org_user_role') || '').toLowerCase();
  const isCreator = role === 'creator';
  const [courses, setCourses] = useState([]);
  const [queue, setQueue] = useState([]);
  const [scope, setScope] = useState('mine');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [analytics, setAnalytics] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await studioService.listCourses(scope === 'all' ? 'all' : undefined);
      setCourses(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(studioError(e, 'Could not load your courses.'));
      setCourses([]);
    }
    if (!isCreator) {
      try {
        const q = await studioService.reviewQueue();
        setQueue(Array.isArray(q) ? q : []);
      } catch {
        setQueue([]);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  const act = async (fn, okMsg) => {
    setMsg('');
    setError('');
    try {
      await fn();
      setMsg(okMsg);
      await load();
    } catch (e) {
      setError(studioError(e, 'Action failed.'));
    }
  };

  // Opens (or continues) a draft copy; students keep seeing the published course meanwhile.
  const startNewVersion = async (c) => {
    setMsg('');
    setError('');
    try {
      const draft = await studioService.newVersion(c.id);
      navigate(`/unilms/creator/builder?courseId=${draft.id}`);
    } catch (e) {
      setError(studioError(e, 'Could not start a new version.'));
    }
  };

  const review = async (c, decision) => {
    const note = decision === 'changes' ? (await promptText('What should the author change?')) : (await promptText('Note for the author (optional):')) || '';
    if (decision === 'changes' && !note) return;
    act(() => studioService.review(c.id, decision, note), decision === 'approve' ? 'Course published.' : 'Sent back to the author.');
  };

  const openAnalytics = async (c) => {
    try {
      setAnalytics(await studioService.analytics(c.id));
    } catch (e) {
      setError(studioError(e, 'Could not load analytics.'));
    }
  };

  const card = { background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 18px' };

  return (
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h2 className="fw-bold mb-1" style={{ color: 'var(--text-dark)' }}>My courses</h2>
          <p className="text-muted mb-0 small">
            {isCreator
              ? 'Write a course, submit it for review; once published, the UniLMS team licenses it to colleges.'
              : 'Courses for your college. Submit for review; a college LMS administrator publishes them.'}
          </p>
        </div>
        <div className="d-flex gap-2">
          {!isCreator && (
            <select className="form-select form-select-sm" style={{ width: 'auto' }} value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="mine">My courses</option>
              <option value="all">All college courses (reviewers)</option>
            </select>
          )}
          <Link to="/unilms/creator/create" className="btn btn-primary rounded-pill fw-bold px-3">
            <i className="fa-solid fa-plus me-1"></i> New course
          </Link>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2 small fw-semibold">{error}</div>}
      {msg && <div className="alert alert-success py-2 small fw-semibold">{msg}</div>}

      {!isCreator && queue.length > 0 && (
        <div style={{ ...card, marginBottom: '18px', borderLeft: '4px solid #F59E0B' }}>
          <div className="fw-bold mb-2">Waiting for your review ({queue.length})</div>
          {queue.map((c) => (
            <div key={c.id} className="d-flex justify-content-between align-items-center flex-wrap gap-2 py-2" style={{ borderTop: '1px solid var(--border-color)' }}>
              <div>
                <div className="fw-semibold">{c.title}</div>
                <div className="small text-muted">
                  {c.modules.length} modules · {c.modules.reduce((t, m) => t + m._count.lessons, 0)} lessons · submitted {String(c.submittedAt || '').slice(0, 10)}
                </div>
              </div>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => navigate(`/unilms/creator/preview?courseId=${c.id}`)}>
                  Preview
                </button>
                <button type="button" className="btn btn-sm btn-success" onClick={() => review(c, 'approve')}>
                  Approve &amp; publish
                </button>
                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => review(c, 'changes')}>
                  Send back
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div style={card}>Loading…</div>
      ) : courses.length === 0 ? (
        <div style={{ ...card, textAlign: 'center', padding: '28px' }}>
          <div className="fw-bold mb-1">No courses yet</div>
          <div className="text-muted small mb-3">Create your first course to get started.</div>
          <Link to="/unilms/creator/create" className="btn btn-primary rounded-pill px-4">
            New course
          </Link>
        </div>
      ) : (
        <div className="d-grid gap-3">
          {courses.map((c) => {
            const st = STATUS_STYLE[c.status] || STATUS_STYLE.Draft;
            const editable = c.status === 'Draft' || c.status === 'Changes requested';
            return (
              <div key={c.id} style={card}>
                <div className="d-flex justify-content-between flex-wrap gap-2">
                  <div style={{ minWidth: 0 }}>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span className="fw-bold" style={{ fontSize: '14px', color: 'var(--text-dark)' }}>
                        {c.title}
                      </span>
                      <span style={{ background: st.bg, color: st.fg, padding: '2px 8px', borderRadius: '6px', fontWeight: 700, fontSize: '12px' }}>{c.status}</span>
                      {c.revisionOf && (
                        <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '2px 8px', borderRadius: '6px', fontWeight: 700, fontSize: '12px' }}>
                          New version of “{c.revisionOf.title}”
                        </span>
                      )}
                    </div>
                    <div className="small text-muted mt-1">
                      {c.category} · {c.level} · {c.modules} modules · {c.lessons} lessons
                      {c.owner?.kind === 'college' ? ` · ${c.owner.name}` : ' · Platform course'}
                    </div>
                    <div className="small mt-1">
                      {c.owner?.kind === 'platform' && <span className="me-3">Licensed to {c.activeLicences} college(s)</span>}
                      <span className="me-3">{c.enrolments} enrolled</span>
                      <span>{c.completions} completed</span>
                    </div>
                    {c.status === 'Changes requested' && c.reviewNote && (
                      <div className="small mt-2" style={{ color: 'var(--c-danger-fg)' }}>
                        <strong>Reviewer:</strong> {c.reviewNote}
                      </div>
                    )}
                  </div>
                  <div className="d-flex gap-2 align-items-start flex-wrap">
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => navigate(`/unilms/creator/builder?courseId=${c.id}`)}>
                      {editable ? 'Edit' : 'Open'}
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => navigate(`/unilms/creator/preview?courseId=${c.id}`)}>
                      Preview
                    </button>
                    {editable && (
                      <button type="button" className="btn btn-sm btn-warning" onClick={() => act(() => studioService.submit(c.id), 'Submitted for review. Editing is locked until the review is done.')}>
                        Submit for review
                      </button>
                    )}
                    {c.status === 'In review' && (
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => act(() => studioService.withdraw(c.id), 'Withdrawn back to draft.')}>
                        Withdraw
                      </button>
                    )}
                    {c.status === 'Published' && (
                      <>
                        {!c.revisionOfId && (
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => startNewVersion(c)}>
                            Edit as new version
                          </button>
                        )}
                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openAnalytics(c)}>
                          Analytics
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={async () => (await confirmText(`Archive "${c.title}"? Students will no longer see it.`)) && act(() => studioService.archive(c.id), 'Course archived.')}
                        >
                          Archive
                        </button>
                      </>
                    )}
                    {editable && !c.publishedAt && c.enrolments === 0 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        title="Delete draft"
                        onClick={async () => (await confirmText(`Delete the draft "${c.title}"?`)) && act(() => studioService.deleteCourse(c.id), 'Draft deleted.')}
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {analytics && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setAnalytics(null)}>
          <div style={{ ...card, width: '640px', maxWidth: '100%', maxHeight: '85vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h5 className="fw-bold">{analytics.course.title}</h5>
            <div className="small text-muted mb-3">
              {analytics.totals.enrolments} enrolled · {analytics.totals.completed} completed ({analytics.totals.completionPct}%) · {analytics.activeLicences} active licence(s)
            </div>
            {analytics.colleges.length === 0 ? (
              <div className="small text-muted">No enrolments yet.</div>
            ) : (
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>College</th>
                    <th>Enrolled</th>
                    <th>Completed</th>
                    <th>Completion</th>
                    <th>Avg. progress</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.colleges.map((r) => (
                    <tr key={r.code}>
                      <td>
                        {r.college} ({r.code})
                      </td>
                      <td>{r.enrolments}</td>
                      <td>{r.completed}</td>
                      <td>{r.completionPct}%</td>
                      <td>{r.averageProgressPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="small text-muted">Only totals per college are shown; student names and contact details are never shared with authors.</div>
            <button type="button" className="btn btn-sm btn-outline-secondary mt-3" onClick={() => setAnalytics(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreatorCourses;

import React, { useEffect, useMemo, useState } from 'react';
import { studioService, studioError, STATUS_STYLE } from '../../services/studio.service';
import { confirmDialog, promptDialog } from '../../utils/notify';

// Super Admin: review creator courses (approve / send back) and license published courses to colleges.
const SuperAdminCourses = () => {
  const [tab, setTab] = useState('queue');
  const [queue, setQueue] = useState([]);
  const [courses, setCourses] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [licFor, setLicFor] = useState(null);
  const [licences, setLicences] = useState([]);
  const [pickCollege, setPickCollege] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [q, all, cols] = await Promise.all([studioService.reviewQueue(), studioService.listCourses(), studioService.colleges()]);
      setQueue(Array.isArray(q) ? q : []);
      setCourses(Array.isArray(all) ? all : []);
      setColleges(Array.isArray(cols) ? cols : []);
    } catch (e) {
      setError(studioError(e, 'Could not load courses.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (fn, ok) => {
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      await load();
      return true;
    } catch (e) {
      setError(studioError(e, 'Action failed.'));
      return false;
    }
  };

  const review = async (c, decision) => {
    const note = decision === 'changes'
      ? await promptDialog({ title: 'Request Course Changes', message: `What should "${c.title}" change?`, confirmText: 'Send Back' })
      : (await promptDialog({ title: 'Approve Course', message: 'Note for the creator (optional):', confirmText: 'Approve' })) ?? '';
    if (decision === 'changes' && !note) return;
    if (note === null) return;
    act(() => studioService.review(c.id, decision, note), decision === 'approve' ? 'Course approved and published.' : 'Sent back to the creator.');
  };

  const openLicences = async (c) => {
    setLicFor(c);
    setPickCollege('');
    try {
      setLicences(await studioService.licences(c.id));
    } catch (e) {
      setError(studioError(e, 'Could not load licences.'));
    }
  };

  const grant = async () => {
    if (!pickCollege) return;
    const ok = await act(() => studioService.grantLicence(licFor.id, pickCollege), 'Licence granted.');
    if (ok) setLicences(await studioService.licences(licFor.id));
  };

  const revoke = async (l) => {
    const okRevoke = await confirmDialog({
      title: 'Revoke Course Licence',
      message: `Revoke the licence for ${l.tenant?.name}? Its students lose access to the course.`,
      confirmText: 'Revoke Licence',
      variant: 'danger',
    });
    if (!okRevoke) return;
    const ok = await act(() => studioService.revokeLicence(l.id), 'Licence revoked.');
    if (ok) setLicences(await studioService.licences(licFor.id));
  };

  const platformCourses = useMemo(() => courses.filter((c) => c.creator), [courses]);
  const activeLicTenantIds = new Set(licences.filter((l) => l.status === 'Active').map((l) => l.tenantId));
  const card = { background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', padding: '16px 18px' };
  const tabBtn = (id, text) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '13px', background: tab === id ? '#7C3AED' : 'transparent', color: tab === id ? '#fff' : 'var(--text-muted, #64748b)' }}
    >
      {text}
    </button>
  );

  return (
    <div style={{ padding: '4px 0 24px' }}>
      <div style={{ ...card, marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Course Reviews &amp; Licences</h2>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>Approve creator courses, then license them to colleges with the LMS module.</p>
        </div>
        <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-main, #f1f5f9)', padding: '4px', borderRadius: '10px' }}>
          {tabBtn('queue', `Waiting for review (${queue.length})`)}
          {tabBtn('all', `All creator courses (${platformCourses.length})`)}
        </div>
      </div>

      {error && <div style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', padding: '10px 14px', borderRadius: '10px', marginBottom: '12px', fontWeight: 600, fontSize: '13px' }}>{error}</div>}
      {msg && <div style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', padding: '10px 14px', borderRadius: '10px', marginBottom: '12px', fontWeight: 600, fontSize: '13px' }}>{msg}</div>}

      {loading ? (
        <div style={card}>Loading…</div>
      ) : tab === 'queue' ? (
        queue.length === 0 ? (
          <div style={card}>No courses are waiting for review.</div>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {queue.map((c) => (
              <div key={c.id} style={{ ...card, display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{c.title}</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
                    by {c.creator?.name} ({c.creator?.email}) · {c.category} · {c.level} · {c.modules.length} modules ·{' '}
                    {c.modules.reduce((t, m) => t + m._count.lessons, 0)} lessons · submitted {String(c.submittedAt || '').slice(0, 10)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <a href={`/unilms/creator/preview?courseId=${c.id}`} target="_blank" rel="noreferrer" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: '12.5px', borderRadius: '8px' }}>
                    Preview
                  </a>
                  <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '12.5px', borderRadius: '8px', background: '#059669', border: 'none' }} onClick={() => review(c, 'approve')}>
                    Approve &amp; publish
                  </button>
                  <button type="button" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: '12.5px', borderRadius: '8px', color: 'var(--c-danger-fg)' }} onClick={() => review(c, 'changes')}>
                    Send back
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Course</th>
                <th style={{ padding: '10px 14px' }}>Creator</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
                <th style={{ padding: '10px 14px' }}>Licences</th>
                <th style={{ padding: '10px 14px' }}>Enrolled / completed</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {platformCourses.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ padding: '18px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
                    No creator courses yet.
                  </td>
                </tr>
              ) : (
                platformCourses.map((c) => {
                  const st = STATUS_STYLE[c.status] || STATUS_STYLE.Draft;
                  return (
                    <tr key={c.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 700 }}>{c.title}</div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                          {c.category} · {c.modules} modules · {c.lessons} lessons
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>{c.creator?.name}</td>
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{ background: st.bg, color: st.fg, padding: '3px 8px', borderRadius: '6px', fontWeight: 700, fontSize: '12px' }}>{c.status}</span>
                      </td>
                      <td style={{ padding: '12px 14px' }}>{c.activeLicences}</td>
                      <td style={{ padding: '12px 14px' }}>
                        {c.enrolments} / {c.completions}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <a href={`/unilms/creator/preview?courseId=${c.id}`} target="_blank" rel="noreferrer" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: '12px', borderRadius: '6px', marginRight: '6px' }}>
                          Preview
                        </a>
                        {c.status === 'Published' && (
                          <>
                            <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: '12px', borderRadius: '6px', marginRight: '6px' }} onClick={() => openLicences(c)}>
                              Licences
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '5px 10px', fontSize: '12px', borderRadius: '6px', color: 'var(--c-danger-fg)' }}
                              onClick={async () => {
                                const note = await promptDialog({
                                  title: 'Reopen Course',
                                  message: 'Why does this course need changes? It will be hidden from students until republished.',
                                  confirmText: 'Reopen Course',
                                });
                                if (note) act(() => studioService.reopen(c.id, note), 'Course reopened for the creator.');
                              }}
                            >
                              Reopen
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {licFor && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setLicFor(null)}>
          <div style={{ ...card, width: '560px', maxWidth: '100%', maxHeight: '85vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h4 style={{ fontWeight: 700, fontSize: '14px' }}>Licences — {licFor.title}</h4>
            <div style={{ display: 'flex', gap: '8px', margin: '12px 0' }}>
              <select value={pickCollege} onChange={(e) => setPickCollege(e.target.value)} style={{ flex: 1, height: '38px', borderRadius: '8px', border: '1px solid var(--c-border)', padding: '0 8px' }}>
                <option value="">Choose a college…</option>
                {colleges
                  .filter((t) => !activeLicTenantIds.has(t.id))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.code}){t.lmsEnabled ? '' : ' — LMS not in plan'}
                    </option>
                  ))}
              </select>
              <button type="button" className="btn btn-primary" disabled={!pickCollege} onClick={grant} style={{ borderRadius: '8px', background: 'var(--c-brand)', border: 'none' }}>
                Grant licence
              </button>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginBottom: '10px' }}>Students see a licensed course only when their college has the LMS module in its plan.</div>
            {licences.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--c-text-muted)' }}>Not licensed to any college yet.</div>
            ) : (
              licences.map((l) => (
                <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: '1px solid #f1f5f9', fontSize: '13px' }}>
                  <div>
                    <strong>{l.tenant?.name}</strong> ({l.tenant?.code}) · {l.status} · since {String(l.createdAt).slice(0, 10)}
                  </div>
                  {l.status === 'Active' && (
                    <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '12px', color: 'var(--c-danger-fg)', borderRadius: '6px' }} onClick={() => revoke(l)}>
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
            <button type="button" className="btn btn-outline" style={{ marginTop: '12px', borderRadius: '8px' }} onClick={() => setLicFor(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminCourses;

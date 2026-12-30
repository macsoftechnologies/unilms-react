import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { internshipV2Service } from '../../../services/internshipV2.service';
import { filesService } from '../../../services/files.service';
import { useConfirmDialog } from '../../../components';
import { formatDate, formatDateTime } from '../../../utils/date';
import { appUrl } from '../../../utils/appUrl';
import {
  APP_STATUS,
  Avatar,
  CSS,
  Chip,
  Drawer,
  Empty,
  GATE_STATUS,
  Icon,
  MENTOR_STATUS,
  Modal,
  Progress,
  SUPERVISOR_STATUS,
  SkeletonList,
  Stat,
  StatusChip,
  TASK_STATUS,
  daysUntil,
  errMsg,
  fmtHours,
  toDate,
} from '../../lms/internships/internship_ui';

const RUBRIC_CRITERIA = [
  { key: 'technicalCompetence', label: 'Technical competence' },
  { key: 'problemSolving', label: 'Problem solving' },
  { key: 'communication', label: 'Communication & teamwork' },
  { key: 'professionalism', label: 'Professionalism & punctuality' },
  { key: 'documentation', label: 'Documentation quality' },
  { key: 'learningAgility', label: 'Initiative & learning agility' },
];

const SUP_FINAL_KEYS = [
  ['attendance', 'Attendance'],
  ['technical', 'Technical'],
  ['teamwork', 'Teamwork'],
  ['communication', 'Communication'],
];

const studentName = (s) => (s ? `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || 'Student' : 'Student');

const needsMentorReview = (t) => Boolean(t.submission?.submittedAt) && t.submission.status !== 'DONE' && (t.submission.mentorStatus || 'PENDING') === 'PENDING';

export default function OrgInternshipsV2Mentor() {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [mentees, setMentees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const [selectedId, setSelectedId] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [wsLoading, setWsLoading] = useState(false);
  const [tab, setTab] = useState('queue');
  const [openTaskId, setOpenTaskId] = useState(null);
  const [openMilestones, setOpenMilestones] = useState({});
  const [invite, setInvite] = useState(null);
  const [grading, setGrading] = useState(null);

  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState('');

  const notify = (type, text) => setToast({ type, text, id: Date.now() });
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.type === 'error' ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const run = async (key, fn, successText) => {
    if (busy) return false;
    setBusy(key);
    try {
      await fn();
      if (successText) notify('success', successText);
      return true;
    } catch (e) {
      notify('error', errMsg(e, 'Something went wrong. Please try again.'));
      return false;
    } finally {
      setBusy('');
    }
  };
  const fail = (text) => notify('error', text);

  /* ---------- loading ---------- */

  const loadMentees = useCallback(async () => {
    setLoadError('');
    try {
      const res = await internshipV2Service.getMentees();
      const rows = Array.isArray(res) ? res : res?.data || [];
      setMentees(rows);
      return rows;
    } catch (e) {
      if (e?.response?.status === 403) {
        setLoadError('FORBIDDEN');
      } else {
        setLoadError(errMsg(e, 'Could not load your mentees.'));
      }
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWorkspace = useCallback(async (appId, { silent } = {}) => {
    if (!appId) return;
    if (!silent) setWsLoading(true);
    try {
      const res = await internshipV2Service.getMentorWorkspace(appId);
      setWorkspace(res);
    } catch (e) {
      notify('error', errMsg(e, 'Could not load this student\'s internship.'));
    } finally {
      setWsLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const rows = await loadMentees();
      const first = rows.find((m) => m.waitingReviewCount > 0) || rows.find((m) => m.status === 'In progress') || rows[0];
      if (first) setSelectedId(first.id);
    })();
    internshipV2Service.getGradingSettings().then((g) => setGrading(g)).catch(() => {});
  }, [loadMentees]);

  useEffect(() => {
    if (selectedId) {
      setOpenTaskId(null);
      loadWorkspace(selectedId);
    }
  }, [selectedId, loadWorkspace]);

  const reload = async () => {
    await Promise.all([loadWorkspace(selectedId, { silent: true }), loadMentees()]);
  };

  /* ---------- derived ---------- */

  const filteredMentees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mentees
      .filter((m) => !q || `${studentName(m.student)} ${m.student?.rollNumber || ''} ${m.posting?.companyName || ''} ${m.posting?.roleTitle || ''}`.toLowerCase().includes(q))
      .filter((m) => {
        if (filter === 'review') return m.waitingReviewCount > 0;
        if (filter === 'active') return m.status === 'In progress';
        if (filter === 'done') return m.status === 'Completed';
        return true;
      });
  }, [mentees, search, filter]);

  const totalWaiting = mentees.reduce((s, m) => s + (m.waitingReviewCount || 0), 0);

  const app = workspace?.application || null;
  const milestones = workspace?.milestones || [];
  const weeklyLogs = app?.weeklyLogs || [];
  const cert = workspace?.certConditions || {};
  const allTasks = useMemo(() => milestones.flatMap((m) => (m.tasks || []).map((t) => ({ ...t, milestone: m }))), [milestones]);
  const countable = allTasks.filter((t) => t.approvalStatus === 'APPROVED');
  const doneCount = countable.filter((t) => t.submission?.status === 'DONE').length;
  const reviewQueue = allTasks.filter(needsMentorReview);
  const pendingCompany = allTasks.filter((t) => t.source === 'COMPANY' && t.approvalStatus === 'PENDING');
  const totalSeconds = allTasks.reduce((s, t) => s + Number(t.submission?.trackedSeconds || 0), 0);
  const gateIdx = milestones.findIndex((m) => m.isMidpointGate);
  const startRef = app ? (app.startedAt || app.posting?.startDate || app.createdAt) : null;
  const totalWeeks = useMemo(() => {
    if (!app) return 0;
    const a = toDate(startRef);
    const b = toDate(app.posting?.endDate);
    const fromDates = a && b ? Math.ceil((b - a + 86400000) / (7 * 86400000)) : 0;
    const maxLogged = weeklyLogs.reduce((m, w) => Math.max(m, w.weekNo), 0);
    return Math.min(60, Math.max(fromDates, maxLogged, 1));
  }, [app, startRef, weeklyLogs]);
  const currentWeek = useMemo(() => {
    const a = toDate(startRef);
    if (!a) return 1;
    return Math.max(1, Math.floor((Date.now() - a.getTime()) / (7 * 86400000)) + 1);
  }, [startRef]);
  const unnotedLogs = weeklyLogs.filter((l) => !l.mentorNote).length;
  const openTask = openTaskId ? allTasks.find((t) => t.id === openTaskId) : null;
  const inProgress = app?.status === 'In progress';
  const isOffered = app?.status === 'Offered' || app?.status === 'Selected';
  const waitingCount = reviewQueue.length + pendingCompany.length;

  /* ---------- render ---------- */

  return (
    <div className="ivp ivp-wide">
      <style>{CSS + MENTOR_CSS}</style>
      <ConfirmDialog />

      <header className="ivp-header">
        <div>
          <h2>Internship mentoring</h2>
          <p className="ivp-muted">Review your mentees' work, guide them through the midpoint review and give the final evaluation.</p>
        </div>
        {totalWaiting > 0 && <Chip tone="warning">{totalWaiting} submission{totalWaiting > 1 ? 's' : ''} waiting for your review</Chip>}
      </header>

      {loading && <SkeletonList />}
      {!loading && loadError === 'FORBIDDEN' && (
        <Empty icon="users" title="Faculty Mentor View Only" text="This workspace is for assigned faculty mentors to review their student interns. College admins and TPOs can manage all internships from the Placements → Internships desk." />
      )}
      {!loading && loadError && loadError !== 'FORBIDDEN' && (
        <Empty icon="x" title="Could not load your mentees" text={loadError} action={<button type="button" className="ivp-btn ivp-btn-primary" onClick={() => { setLoading(true); loadMentees(); }}>Try again</button>} />
      )}
      {!loading && !loadError && mentees.length === 0 && (
        <Empty icon="users" title="No mentees yet" text="Students appear here once the placement cell makes them an internship offer with you as their faculty mentor." />
      )}

      {!loading && !loadError && mentees.length > 0 && (
        <div className="ivm-layout">
          {/* ---------- Mentee list ---------- */}
          <aside className="ivp-card ivm-list">
            <div className="ivp-search" style={{ marginBottom: 10 }}>
              <Icon name="search" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search student, roll no. or company" />
            </div>
            <div className="ivm-filters">
              {[
                ['all', 'All', mentees.length],
                ['review', 'To review', mentees.filter((m) => m.waitingReviewCount > 0).length],
                ['active', 'In progress', mentees.filter((m) => m.status === 'In progress').length],
                ['done', 'Completed', mentees.filter((m) => m.status === 'Completed').length],
              ].map(([k, l, c]) => (
                <button key={k} type="button" className={`ivm-filter ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l} <span>{c}</span></button>
              ))}
            </div>
            <div className="ivm-rows">
              {filteredMentees.length === 0 && <div className="ivp-small ivp-muted" style={{ padding: 12 }}>No students match.</div>}
              {filteredMentees.map((m) => (
                <button key={m.id} type="button" className={`ivm-row ${m.id === selectedId ? 'active' : ''}`} onClick={() => { setSelectedId(m.id); setTab('queue'); }}>
                  <Avatar name={studentName(m.student)} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ivm-row-name">{studentName(m.student)}</div>
                    <div className="ivp-small ivp-muted ivm-ellipsis">{m.student?.rollNumber} · {m.posting?.companyName}</div>
                    <div className="ivm-row-meta">
                      <StatusChip map={APP_STATUS} value={m.status} />
                      {m.waitingReviewCount > 0 && <Chip tone="warning">{m.waitingReviewCount} to review</Chip>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </aside>

          {/* ---------- Workspace ---------- */}
          <main className="ivp-stack" style={{ minWidth: 0 }}>
            {(wsLoading || (selectedId && !workspace)) && <SkeletonList />}
            {!wsLoading && app && (
              <>
                <div className="ivp-card ivp-hero">
                  <div className="ivp-app-head">
                    <Avatar name={studentName(app.student)} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="ivp-title-lg">{studentName(app.student)}</div>
                      <div className="ivp-muted ivp-small">
                        {app.student?.rollNumber}{app.student?.program?.name ? ` · ${app.student.program.name}` : ''}
                      </div>
                      <div className="ivp-muted ivp-small">
                        {app.posting?.roleTitle} at {app.posting?.companyName} · {formatDate(startRef)} – {formatDate(app.posting?.endDate)}
                      </div>
                    </div>
                    <StatusChip map={APP_STATUS} value={app.status} />
                  </div>
                  {isOffered ? (
                    <div className="ivp-note">The student hasn't accepted the offer yet. Their roadmap opens once they accept.</div>
                  ) : (
                    <div className="ivp-stats">
                      <Stat label="Tasks done" value={`${doneCount}/${countable.length}`} bar={countable.length ? (doneCount / countable.length) * 100 : 0} />
                      <Stat label="Waiting for you" value={waitingCount ? `${waitingCount} item${waitingCount > 1 ? 's' : ''}` : 'Nothing'} />
                      <Stat label="Hours logged" value={fmtHours(totalSeconds)} />
                      <Stat label="Weekly logs" value={`${weeklyLogs.length} of ${Math.min(currentWeek, totalWeeks)}`} />
                      <Stat label="Midpoint review" value={gateIdx === -1 ? 'Not required' : (GATE_STATUS[app.midGateStatus]?.label || 'Pending')} />
                      {app.finalGrade && <Stat label="Final grade" value={`${app.finalGrade}${app.finalScore != null ? ` · ${app.finalScore}%` : ''}`} />}
                    </div>
                  )}
                  <div className="ivm-supervisor">
                    <div>
                      <div className="ivp-label">Company supervisor</div>
                      {workspace.supervisor ? (
                        <div className="ivp-small">
                          <strong>{workspace.supervisor.supervisorName}</strong>
                          {workspace.supervisor.supervisorDesignation ? ` · ${workspace.supervisor.supervisorDesignation}` : ''}
                          {workspace.supervisor.supervisorEmail ? ` · ${workspace.supervisor.supervisorEmail}` : ''}
                          <span className="ivp-muted">{workspace.supervisor.expiresAt ? ` · link valid till ${formatDate(workspace.supervisor.expiresAt)}` : ''}{workspace.supervisor.lastUsedAt ? ` · last opened ${formatDateTime(workspace.supervisor.lastUsedAt)}` : ' · not opened yet'}</span>
                        </div>
                      ) : <div className="ivp-small ivp-muted">Not invited yet. The supervisor signs off tasks and gives the final rating, so invite them early.</div>}
                    </div>
                    {inProgress && (
                      <button
                        type="button"
                        className={`ivp-btn ivp-btn-sm ${workspace.supervisor ? 'ivp-btn-ghost' : 'ivp-btn-primary'}`}
                        onClick={async () => {
                          if (workspace.supervisor) {
                            const ok = await confirm({ title: 'Send a new supervisor link?', message: 'The current supervisor link will stop working. Use this if the link was lost or the supervisor changed.', confirmText: 'Create new link' });
                            if (!ok) return;
                          }
                          setInvite({
                            name: workspace.supervisor?.supervisorName || '',
                            email: workspace.supervisor?.supervisorEmail || '',
                            phone: workspace.supervisor?.supervisorPhone || '',
                            designation: workspace.supervisor?.supervisorDesignation || '',
                            link: '',
                          });
                        }}
                      >
                        {workspace.supervisor ? 'Send new link' : 'Invite supervisor'}
                      </button>
                    )}
                  </div>
                </div>

                {!isOffered && (
                  <>
                    <nav className="ivp-subtabs">
                      {[
                        ['queue', 'To review', waitingCount],
                        ['roadmap', 'Roadmap'],
                        ['logs', 'Weekly logs', unnotedLogs],
                        ['midpoint', 'Midpoint review'],
                        ['final', 'Final evaluation'],
                      ].map(([k, l, c]) => (
                        <button key={k} type="button" className={`ivp-subtab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
                          {l}{c ? <span className="ivm-count">{c}</span> : null}
                        </button>
                      ))}
                    </nav>

                    {tab === 'queue' && (
                      <QueueTab reviewQueue={reviewQueue} pendingCompany={pendingCompany} unnotedLogs={unnotedLogs} onOpen={setOpenTaskId} goLogs={() => setTab('logs')} />
                    )}

                    {tab === 'roadmap' && (
                      <div className="ivp-stack">
                        {milestones.length === 0 && <Empty title="No roadmap yet" text="The placement cell hasn't added milestones and tasks to this internship." />}
                        {milestones.map((m, idx) => {
                          const tasks = m.tasks || [];
                          const counted = tasks.filter((t) => t.approvalStatus === 'APPROVED');
                          const done = counted.filter((t) => t.submission?.status === 'DONE').length;
                          const isOpen = openMilestones[m.id] ?? true;
                          return (
                            <div key={m.id} className={`ivp-card ivp-milestone ${m.isLockedAfterGate ? 'locked' : ''}`}>
                              <button type="button" className="ivp-milestone-head" onClick={() => setOpenMilestones({ ...openMilestones, [m.id]: !isOpen })}>
                                <span className={`ivp-chevron ${isOpen ? 'open' : ''}`}><Icon name="chevron" /></span>
                                <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                                  <div className="ivp-title">
                                    <span className="ivp-muted">Milestone {idx + 1} · </span>{m.title}
                                    {m.isMidpointGate && <Chip tone="violet"><Icon name="flag" size={12} /> Midpoint review</Chip>}
                                    {m.isLockedAfterGate && <Chip tone="muted"><Icon name="lock" size={12} /> Locked for student until midpoint approval</Chip>}
                                  </div>
                                  <div className="ivp-muted ivp-small">{done}/{counted.length} tasks done</div>
                                </div>
                                <div style={{ width: 120 }}><Progress value={counted.length ? (done / counted.length) * 100 : 0} tone={done === counted.length && counted.length ? 'success' : 'primary'} /></div>
                              </button>
                              {isOpen && (
                                <div className="ivp-task-list">
                                  {tasks.length === 0 && <div className="ivp-muted ivp-small ivp-pad" style={{ paddingBottom: 10 }}>No tasks in this milestone.</div>}
                                  {tasks.map((t) => <MentorTaskRow key={t.id} t={t} onOpen={() => setOpenTaskId(t.id)} />)}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {tab === 'logs' && (
                      <MentorLogsTab logs={weeklyLogs} totalWeeks={totalWeeks} currentWeek={currentWeek} startRef={startRef} run={run} fail={fail} busy={busy} confirm={confirm} reload={reload} />
                    )}

                    {tab === 'midpoint' && (
                      <MidpointTab app={app} milestones={milestones} gateIdx={gateIdx} run={run} fail={fail} busy={busy} confirm={confirm} reload={reload} />
                    )}

                    {tab === 'final' && (
                      <FinalTab key={app.id} app={app} cert={cert} allTasks={allTasks} grading={grading} run={run} fail={fail} busy={busy} confirm={confirm} reload={reload} />
                    )}
                  </>
                )}
              </>
            )}
          </main>
        </div>
      )}

      {openTask && app && (
        <ReviewDrawer key={openTask.id} t={openTask} inProgress={inProgress} run={run} fail={fail} busy={busy} onClose={() => setOpenTaskId(null)} reload={reload} />
      )}

      {invite && (
        <Modal
          title={invite.link ? 'Supervisor link ready' : 'Invite company supervisor'}
          onClose={() => !busy && setInvite(null)}
          footer={invite.link ? (
            <button type="button" className="ivp-btn ivp-btn-primary" onClick={() => setInvite(null)}>Done</button>
          ) : (
            <>
              <button type="button" className="ivp-btn ivp-btn-ghost" disabled={!!busy} onClick={() => setInvite(null)}>Cancel</button>
              <button
                type="button"
                className="ivp-btn ivp-btn-primary"
                disabled={!!busy}
                onClick={async () => {
                  if (invite.name.trim().length < 2) { fail('Enter the supervisor\'s name.'); return; }
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invite.email.trim())) { fail('Enter a valid email address.'); return; }
                  if (invite.phone && !/^[0-9+\-\s]{7,15}$/.test(invite.phone.trim())) { fail('Enter a valid phone number.'); return; }
                  let tokenOut = '';
                  const ok = await run('invite', async () => {
                    const res = await internshipV2Service.inviteSupervisor(selectedId, {
                      name: invite.name.trim(),
                      email: invite.email.trim(),
                      phone: invite.phone.trim() || undefined,
                      designation: invite.designation.trim() || undefined,
                    });
                    tokenOut = res?.supervisorLinkToken || res?.token || '';
                  }, 'Supervisor link created.');
                  if (ok) {
                    setInvite({ ...invite, link: tokenOut ? appUrl(`/unilms/supervisor/v2/${tokenOut}`) : '' });
                    reload();
                  }
                }}
              >
                {busy === 'invite' ? 'Creating…' : 'Create link'}
              </button>
            </>
          )}
        >
          {invite.link ? (
            <div className="ivp-stack">
              <p className="ivp-muted" style={{ margin: 0 }}>Send this link to {invite.name}. It is shown only once, so copy it now. The supervisor does not need a login.</p>
              <div className="ivm-linkbox ivp-mono">{invite.link}</div>
              <div className="ivp-actions">
                <button type="button" className="ivp-btn ivp-btn-primary ivp-btn-sm" onClick={() => { if (navigator.clipboard) navigator.clipboard.writeText(invite.link).then(() => notify('success', 'Link copied.')).catch(() => fail('Could not copy. Select the link and copy it.')); }}>Copy link</button>
                <a className="ivp-btn ivp-btn-ghost ivp-btn-sm" href={`mailto:${invite.email}?subject=${encodeURIComponent(`Internship supervision — ${studentName(app?.student)}`)}&body=${encodeURIComponent(`Dear ${invite.name},\n\nPlease use this link to review and sign off ${studentName(app?.student)}'s internship work:\n${invite.link}\n\nRegards`)}`}>Open in email</a>
              </div>
            </div>
          ) : (
            <>
              <label className="ivp-field"><span className="ivp-label">Name (required)</span><input className="ivp-input" value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} /></label>
              <label className="ivp-field"><span className="ivp-label">Email (required)</span><input type="email" className="ivp-input" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} /></label>
              <div className="ivp-review-grid">
                <label className="ivp-field"><span className="ivp-label">Phone</span><input className="ivp-input" value={invite.phone} onChange={(e) => setInvite({ ...invite, phone: e.target.value })} /></label>
                <label className="ivp-field"><span className="ivp-label">Designation</span><input className="ivp-input" value={invite.designation} onChange={(e) => setInvite({ ...invite, designation: e.target.value })} /></label>
              </div>
            </>
          )}
        </Modal>
      )}

      {toast && (
        <div className={`ivp-toast ivp-toast-${toast.type}`} role="status">
          <Icon name={toast.type === 'error' ? 'x' : 'check'} />
          <span>{toast.text}</span>
          <button type="button" className="ivp-icon-btn" onClick={() => setToast(null)} aria-label="Dismiss"><Icon name="x" size={14} /></button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function QueueTab({ reviewQueue, pendingCompany, unnotedLogs, onOpen, goLogs }) {
  if (!reviewQueue.length && !pendingCompany.length && !unnotedLogs) {
    return <Empty icon="check" title="You're all caught up" text="New submissions from this student will appear here." />;
  }
  return (
    <div className="ivp-stack">
      {pendingCompany.length > 0 && (
        <div className="ivp-card" style={{ padding: 0 }}>
          <div className="ivm-section-head">Company tasks waiting for your approval <span className="ivp-muted ivp-small">· the supervisor added these; the student can start once you approve</span></div>
          {pendingCompany.map((t) => (
            <button key={t.id} type="button" className="ivm-queue-row" onClick={() => onOpen(t.id)}>
              <span className="ivp-dot ivp-bg-violet" />
              <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                <div className="ivp-task-title">{t.title}</div>
                <div className="ivp-small ivp-muted">{t.milestone?.title} · added by {t.createdByName || 'company supervisor'}</div>
              </div>
              <span className="ivp-btn ivp-btn-ghost ivp-btn-sm">Review</span>
            </button>
          ))}
        </div>
      )}
      {reviewQueue.length > 0 && (
        <div className="ivp-card" style={{ padding: 0 }}>
          <div className="ivm-section-head">Submissions waiting for your review <span className="ivp-muted ivp-small">· oldest first</span></div>
          {reviewQueue
            .slice()
            .sort((a, b) => new Date(a.submission.submittedAt) - new Date(b.submission.submittedAt))
            .map((t) => (
              <button key={t.id} type="button" className="ivm-queue-row" onClick={() => onOpen(t.id)}>
                <span className="ivp-dot ivp-bg-info" />
                <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  <div className="ivp-task-title">{t.title}{t.submission.attempt > 1 && <Chip tone="warning">Resubmission #{t.submission.attempt}</Chip>}</div>
                  <div className="ivp-small ivp-muted">{t.milestone?.title} · submitted {formatDateTime(t.submission.submittedAt)} · {fmtHours(t.submission.trackedSeconds)} logged</div>
                </div>
                <span className="ivm-mini"><span className="ivp-muted">Supervisor</span> <StatusChip map={SUPERVISOR_STATUS} value={t.submission.supervisorStatus || 'PENDING'} /></span>
                <span className="ivp-btn ivp-btn-primary ivp-btn-sm">Review</span>
              </button>
            ))}
        </div>
      )}
      {unnotedLogs > 0 && (
        <div className="ivp-card ivp-row-between">
          <div className="ivp-small"><strong>{unnotedLogs} weekly log{unnotedLogs > 1 ? 's' : ''}</strong> without your note</div>
          <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={goLogs}>Open weekly logs</button>
        </div>
      )}
    </div>
  );
}

function MentorTaskRow({ t, onOpen }) {
  const sub = t.submission;
  const status = sub?.status || 'NOT_STARTED';
  const dueDays = daysUntil(t.dueDate);
  const overdue = dueDays != null && dueDays < 0 && status !== 'DONE' && !sub?.submittedAt;
  const pendingApproval = t.approvalStatus !== 'APPROVED';
  return (
    <div className="ivp-task">
      <button type="button" className="ivp-task-main" onClick={onOpen}>
        <span className={`ivp-dot ivp-bg-${TASK_STATUS[status]?.tone || 'muted'}`} />
        <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <div className="ivp-task-title">
            {t.title}
            {t.source === 'COMPANY' && <Chip tone="info">Company task</Chip>}
            {needsMentorReview(t) && <Chip tone="warning">Needs your review</Chip>}
          </div>
          <div className="ivp-small ivp-muted">
            {t.dueDate ? <span className={overdue ? 'ivp-danger-text' : ''}>Due {t.dueDate}{overdue ? ' · overdue' : ''}</span> : 'No due date'}
            {' · '}{fmtHours(sub?.trackedSeconds)} logged
            {(sub?.comments?.length || 0) > 0 && <> · <Icon name="chat" size={12} /> {sub.comments.length}</>}
          </div>
        </div>
      </button>
      <div className="ivp-task-side">
        {pendingApproval ? (
          <Chip tone={t.approvalStatus === 'REJECTED' ? 'danger' : 'violet'}>{t.approvalStatus === 'REJECTED' ? 'Rejected' : 'Needs your approval'}</Chip>
        ) : (
          <>
            {sub?.submittedAt && <span className="ivm-mini"><span className="ivp-muted">You</span> <StatusChip map={MENTOR_STATUS} value={sub.mentorStatus || 'PENDING'} /></span>}
            {sub?.submittedAt && <span className="ivm-mini"><span className="ivp-muted">Supervisor</span> <StatusChip map={SUPERVISOR_STATUS} value={sub.supervisorStatus || 'PENDING'} /></span>}
            <StatusChip map={TASK_STATUS} value={status} />
          </>
        )}
      </div>
    </div>
  );
}

function ReviewDrawer({ t, inProgress, run, fail, busy, onClose, reload }) {
  const sub = t.submission;
  const submitted = Boolean(sub?.submittedAt);
  const isCompanyPending = t.source === 'COMPANY' && t.approvalStatus === 'PENDING';
  const [score, setScore] = useState(sub?.mentorScore != null ? String(sub.mentorScore) : '');
  const [feedback, setFeedback] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [comment, setComment] = useState('');
  const type = String(t.submissionType || 'FILE').toUpperCase();

  const decide = async (status) => {
    const s = score === '' ? undefined : Number(score);
    if (s !== undefined && (!Number.isFinite(s) || s < 0 || s > 100)) { fail('Score must be between 0 and 100.'); return; }
    if (status === 'APPROVED' && s === undefined) { fail('Give a score (0–100) before approving. It counts towards the final grade.'); return; }
    if (status === 'REOPENED' && feedback.trim().length < 5) { fail('Tell the student what to change.'); return; }
    const ok = await run(`review-${status}`, () => internshipV2Service.mentorReview(sub.id, { status, score: s, feedback: feedback.trim() || undefined }),
      status === 'APPROVED' ? 'Submission approved.' : 'Sent back to the student for changes.');
    if (ok) { reload(); onClose(); }
  };

  const decideCompany = async (approve) => {
    if (!approve && rejectReason.trim().length < 5) { fail('Give a reason for rejecting this task.'); return; }
    const ok = await run('company', () => (approve
      ? internshipV2Service.approveCompanyTask(t.id)
      : internshipV2Service.rejectCompanyTask(t.id, rejectReason.trim())), approve ? 'Company task approved. The student can start it now.' : 'Company task rejected.');
    if (ok) { reload(); onClose(); }
  };

  const sendComment = async () => {
    if (!comment.trim() || !sub?.id) return;
    const ok = await run('comment', () => internshipV2Service.addComment(sub.id, comment.trim()));
    if (ok) { setComment(''); reload(); }
  };

  return (
    <Drawer title={t.title} subtitle={`${t.milestone?.title || ''}${t.dueDate ? ` · Due ${formatDate(t.dueDate)}` : ''}`} onClose={onClose}>
      <div className="ivp-stack">
        <div className="ivp-chips">
          {t.approvalStatus !== 'APPROVED' ? <Chip tone="violet">{t.approvalStatus === 'REJECTED' ? 'Rejected' : 'Needs your approval'}</Chip> : <StatusChip map={TASK_STATUS} value={sub?.status || 'NOT_STARTED'} />}
          {t.source === 'COMPANY' && <Chip tone="info">Company task</Chip>}
          <Chip>Submit as: {type === 'FILE' ? 'File' : type === 'LINK' ? 'Link' : type === 'TEXT' ? 'Text' : type === 'VIDEO' ? 'Video link' : type}</Chip>
          <Chip>~{Number(t.estimatedHours || 0)}h estimated</Chip>
        </div>

        {(t.description || t.expectedOutput) && (
          <div className="ivp-card ivp-flat">
            {t.description && (<><div className="ivp-label">Task</div><p className="ivp-pre">{t.description}</p></>)}
            {t.expectedOutput && (<><div className="ivp-label">Expected output</div><p className="ivp-pre">{t.expectedOutput}</p></>)}
          </div>
        )}

        {isCompanyPending && (
          <div className="ivp-card ivp-flat">
            <div className="ivp-title" style={{ marginBottom: 6 }}>Approve this company task?</div>
            <div className="ivp-small ivp-muted" style={{ marginBottom: 10 }}>Added by {t.createdByName || 'the company supervisor'}. Check that it fits the internship's learning goals before the student starts it.</div>
            <label className="ivp-field"><span className="ivp-label">Reason (needed only to reject)</span><textarea rows={2} className="ivp-input" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} /></label>
            <div className="ivp-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="ivp-btn ivp-btn-ghost-danger" disabled={!!busy} onClick={() => decideCompany(false)}>Reject</button>
              <button type="button" className="ivp-btn ivp-btn-success" disabled={!!busy} onClick={() => decideCompany(true)}>{busy === 'company' ? 'Saving…' : 'Approve task'}</button>
            </div>
          </div>
        )}
        {t.approvalStatus === 'REJECTED' && t.rejectReason && <div className="ivp-note ivp-note-danger">You rejected this task: {t.rejectReason}</div>}

        {!isCompanyPending && !submitted && (
          <div className="ivp-note">The student hasn't submitted this task yet{sub?.trackedSeconds ? ` (${fmtHours(sub.trackedSeconds)} logged so far)` : ''}.</div>
        )}

        {submitted && (
          <div className="ivp-card ivp-flat">
            <div className="ivp-row-between">
              <div className="ivp-label">Student's submission · attempt {sub.attempt || 1}</div>
              <span className="ivp-small ivp-muted">{formatDateTime(sub.submittedAt)} · {fmtHours(sub.trackedSeconds)} logged</span>
            </div>
            {sub.fileId && <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" style={{ marginTop: 6 }} onClick={() => filesService.downloadFile(sub.fileId, `${t.title}-submission`).catch(() => fail('Could not download the file.'))}>Download file</button>}
            {sub.linkUrl && <div className="ivp-small" style={{ marginTop: 6 }}><Icon name="link" size={12} /> <a href={sub.linkUrl} target="_blank" rel="noopener noreferrer">{sub.linkUrl}</a></div>}
            {sub.text && <p className="ivp-pre ivp-small">{sub.text}</p>}
            {!sub.fileId && !sub.linkUrl && !sub.text && <div className="ivp-small ivp-muted">No content attached.</div>}
          </div>
        )}

        {submitted && (
          <div className="ivp-review-grid">
            <div className="ivp-card ivp-flat">
              <div className="ivp-label">Your review</div>
              <StatusChip map={MENTOR_STATUS} value={sub.mentorStatus || 'PENDING'} />
              {sub.mentorScore != null && <div className="ivp-small" style={{ marginTop: 6 }}>Score: <strong>{sub.mentorScore}</strong></div>}
              {sub.mentorFeedback && <div className="ivp-small ivp-pre" style={{ marginTop: 6 }}>{sub.mentorFeedback}</div>}
            </div>
            <div className="ivp-card ivp-flat">
              <div className="ivp-label">Company supervisor</div>
              <StatusChip map={SUPERVISOR_STATUS} value={sub.supervisorStatus || 'PENDING'} />
              {sub.supervisorScore != null && <div className="ivp-small" style={{ marginTop: 6 }}>Score: <strong>{sub.supervisorScore}</strong></div>}
              {sub.supervisorFeedback && <div className="ivp-small ivp-pre" style={{ marginTop: 6 }}>{sub.supervisorFeedback}</div>}
            </div>
          </div>
        )}

        {submitted && inProgress && sub.status !== 'DONE' && (
          <div className="ivp-card ivp-flat">
            <div className="ivp-title" style={{ marginBottom: 10 }}>{(sub.mentorStatus || 'PENDING') === 'PENDING' ? 'Your decision' : 'Change your decision'}</div>
            <label className="ivp-field" style={{ maxWidth: 180 }}>
              <span className="ivp-label">Score (0–100)</span>
              <input type="number" min={0} max={100} className="ivp-input" value={score} onChange={(e) => setScore(e.target.value)} />
            </label>
            <label className="ivp-field">
              <span className="ivp-label">Feedback for the student</span>
              <textarea rows={3} className="ivp-input" placeholder="Required when asking for changes" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
            </label>
            <div className="ivp-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="ivp-btn ivp-btn-ghost-danger" disabled={!!busy} onClick={() => decide('REOPENED')}>{busy === 'review-REOPENED' ? 'Sending…' : 'Ask for changes'}</button>
              <button type="button" className="ivp-btn ivp-btn-success" disabled={!!busy} onClick={() => decide('APPROVED')}>{busy === 'review-APPROVED' ? 'Approving…' : 'Approve'}</button>
            </div>
            <div className="ivp-small ivp-muted">The task is marked done once you approve and the company supervisor signs off.</div>
          </div>
        )}

        {sub?.id && (
          <div className="ivp-card ivp-flat">
            <div className="ivp-title" style={{ marginBottom: 8 }}>Discussion</div>
            {(sub.comments || []).length === 0 && <div className="ivp-small ivp-muted">No messages yet.</div>}
            <div className="ivp-thread">
              {(sub.comments || []).map((c) => (
                <div key={c.id} className={`ivp-msg ${c.authorType === 'MENTOR' ? 'mine' : ''}`}>
                  <div className="ivp-msg-meta">
                    <strong>{c.authorName}</strong>
                    <span>{c.authorType === 'STUDENT' ? 'Student' : c.authorType === 'SUPERVISOR' ? 'Company supervisor' : c.authorType === 'MENTOR' ? 'Faculty mentor' : 'Placement cell'}</span>
                    <span>{formatDateTime(c.createdAt)}</span>
                  </div>
                  <div className="ivp-pre">{c.message}</div>
                </div>
              ))}
            </div>
            <div className="ivp-composer">
              <textarea rows={2} className="ivp-input" placeholder="Write a message to the student…" value={comment} onChange={(e) => setComment(e.target.value)} />
              <button type="button" className="ivp-btn ivp-btn-primary" disabled={!!busy || !comment.trim()} onClick={sendComment}>{busy === 'comment' ? 'Sending…' : 'Send'}</button>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}

function MentorLogsTab({ logs, totalWeeks, currentWeek, startRef, run, fail, busy, confirm, reload }) {
  const [noteFor, setNoteFor] = useState(null);
  const [note, setNote] = useState('');
  const start = toDate(startRef);
  const shownWeeks = Math.min(totalWeeks, Math.max(currentWeek, logs.reduce((m, l) => Math.max(m, l.weekNo), 0)));
  const weeks = Array.from({ length: shownWeeks }, (_, i) => shownWeeks - i);
  const totalHours = logs.reduce((s, l) => s + Number(l.hours || 0), 0);

  const save = async (log) => {
    if (note.trim().length < 3) { fail('Write a short note.'); return; }
    const ok = await confirm({ title: 'Save note?', message: `Saving a note locks week ${log.weekNo}'s log, so the student can no longer edit it.`, confirmText: 'Save & lock' });
    if (!ok) return;
    const done = await run('note', () => internshipV2Service.noteWeeklyLog(log.id, note.trim()), `Note saved on week ${log.weekNo}.`);
    if (done) { setNoteFor(null); setNote(''); reload(); }
  };

  return (
    <div className="ivp-card">
      <div className="ivp-title">Weekly logs</div>
      <div className="ivp-small ivp-muted" style={{ marginBottom: 12 }}>{logs.length} logged · {totalHours} hours in total · newest week first. Adding a note locks that week's log.</div>
      <div className="ivp-weeks">
        {weeks.map((w) => {
          const log = logs.find((l) => l.weekNo === w);
          const from = start ? new Date(start.getTime() + (w - 1) * 7 * 86400000) : null;
          const to = from ? new Date(from.getTime() + 6 * 86400000) : null;
          const state = log ? (log.mentorNote ? 'Noted' : 'Needs your note') : w >= currentWeek ? 'This week' : 'Not submitted';
          const tone = log ? (log.mentorNote ? 'success' : 'warning') : w >= currentWeek ? 'muted' : 'danger';
          return (
            <div key={w} className={`ivp-week ${log && !log.mentorNote ? 'current' : ''}`}>
              <div className="ivp-week-head">
                <div><strong>Week {w}</strong>{from && <span className="ivp-small ivp-muted"> · {formatDate(from)} – {formatDate(to)}</span>}</div>
                <div className="ivp-actions">
                  <Chip tone={tone}>{state}</Chip>
                  {log && !log.mentorNote && noteFor !== log.id && <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={() => { setNoteFor(log.id); setNote(''); }}>Add note</button>}
                </div>
              </div>
              {log && (
                <div className="ivp-small">
                  <span className="ivp-strong">{Number(log.hours)}h</span> · <span className="ivp-pre">{log.summary}</span>
                  <div className="ivp-muted" style={{ marginTop: 2 }}>Last updated {formatDateTime(log.updatedAt)}</div>
                  {log.mentorNote && <div className="ivp-mentor-note">Your note: {log.mentorNote}</div>}
                </div>
              )}
              {log && noteFor === log.id && (
                <div className="ivp-week-form">
                  <textarea rows={2} className="ivp-input" placeholder="Feedback on this week's work" value={note} onChange={(e) => setNote(e.target.value)} />
                  <div className="ivp-actions" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
                    <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={() => setNoteFor(null)}>Cancel</button>
                    <button type="button" className="ivp-btn ivp-btn-primary ivp-btn-sm" disabled={!!busy} onClick={() => save(log)}>{busy === 'note' ? 'Saving…' : 'Save note'}</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CheckList({ items }) {
  return (
    <ul className="ivp-check">
      {items.map(([label, ok, hint]) => (
        <li key={label} className={ok ? 'ok' : ''}>
          <span className="ivp-check-box">{ok ? <Icon name="check" size={12} /> : null}</span>
          <span>{label}{!ok && hint ? <span className="ivp-muted ivp-small"> — {hint}</span> : null}</span>
        </li>
      ))}
    </ul>
  );
}

function MidpointTab({ app, milestones, gateIdx, run, fail, busy, confirm, reload }) {
  const [note, setNote] = useState('');
  if (gateIdx === -1) return <Empty icon="flag" title="No midpoint review" text="This internship's roadmap has no midpoint milestone, so no midpoint decision is needed." />;

  const gateTasks = milestones.slice(0, gateIdx + 1).flatMap((m) => m.tasks || []).filter((t) => t.approvalStatus === 'APPROVED');
  const gateDone = gateTasks.filter((t) => t.submission?.status === 'DONE').length;
  const checks = [
    [`Tasks up to "${milestones[gateIdx].title}" done`, gateTasks.length > 0 && gateDone === gateTasks.length, `${gateDone}/${gateTasks.length} done`],
    ['Student self-review submitted', Boolean(app.midSelfReviewAt), 'waiting for the student'],
    ['Company supervisor mid-review submitted', Boolean(app.supervisorMidAt), 'waiting for the supervisor'],
  ];
  const ready = checks.every((c) => c[1]);
  const decided = app.midGateStatus === 'APPROVED';

  const decide = async (decision) => {
    if (decision === 'SEND_BACK' && note.trim().length < 5) { fail('Tell the student what needs to improve before you send it back.'); return; }
    if (decision === 'APPROVE') {
      const ok = await confirm({ title: 'Approve midpoint review?', message: 'This unlocks the second half of the roadmap for the student.', confirmText: 'Approve' });
      if (!ok) return;
    }
    const done = await run('gate', () => internshipV2Service.decideMidGate(app.id, { decision, note: note.trim() || undefined }), decision === 'APPROVE' ? 'Midpoint approved. The rest of the roadmap is unlocked.' : 'Sent back to the student.');
    if (done) { setNote(''); reload(); }
  };

  return (
    <div className="ivp-two-col">
      <div className="ivp-stack">
        <div className="ivp-card">
          <div className="ivp-row-between" style={{ marginBottom: 10 }}>
            <div className="ivp-title">Before you decide</div>
            <StatusChip map={GATE_STATUS} value={app.midGateStatus || 'PENDING'} />
          </div>
          <CheckList items={checks} />
          {app.midGateAt && <div className="ivp-small ivp-muted" style={{ marginTop: 10 }}>Last decision on {formatDateTime(app.midGateAt)}{app.midGateNote ? `: ${app.midGateNote}` : ''}</div>}
        </div>
        {!decided && app.status === 'In progress' && (
          <div className="ivp-card">
            <div className="ivp-title" style={{ marginBottom: 10 }}>Your decision</div>
            <label className="ivp-field"><span className="ivp-label">Note to the student</span><textarea rows={3} className="ivp-input" placeholder="Required when sending back" value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <div className="ivp-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="ivp-btn ivp-btn-ghost-danger" disabled={!!busy} onClick={() => decide('SEND_BACK')}>Send back</button>
              <button type="button" className="ivp-btn ivp-btn-success" disabled={!!busy || !ready} title={ready ? '' : 'Complete the checklist first'} onClick={() => decide('APPROVE')}>{busy === 'gate' ? 'Saving…' : 'Approve midpoint'}</button>
            </div>
          </div>
        )}
      </div>
      <div className="ivp-stack">
        <div className="ivp-card">
          <div className="ivp-label">Student's self-review</div>
          {app.midSelfReviewAt ? (<><div className="ivp-small ivp-muted">{formatDate(app.midSelfReviewAt)}</div><div className="ivp-small ivp-pre">{app.midSelfReview}</div></>) : <div className="ivp-small ivp-muted">Not submitted yet.</div>}
        </div>
        <div className="ivp-card">
          <div className="ivp-label">Company supervisor's mid-review</div>
          {app.supervisorMidAt ? (
            <>
              <div className="ivp-small">Rating: <strong>{app.supervisorMidRating}/5</strong> · {formatDate(app.supervisorMidAt)}</div>
              {app.supervisorMidReview && <div className="ivp-small ivp-pre">{app.supervisorMidReview}</div>}
            </>
          ) : <div className="ivp-small ivp-muted">Not submitted yet.</div>}
        </div>
      </div>
    </div>
  );
}

function FinalTab({ app, cert, allTasks, grading, run, fail, busy, confirm, reload }) {
  const prev = app.rubricJson || {};
  const [rubric, setRubric] = useState(() => Object.fromEntries(RUBRIC_CRITERIA.map((c) => [c.key, prev[c.key] != null ? String(prev[c.key]) : ''])));
  const [viva, setViva] = useState(app.vivaScore != null ? String(app.vivaScore) : '');
  const [report, setReport] = useState(app.reportScore != null ? String(app.reportScore) : '');
  const [remarks, setRemarks] = useState(app.mentorRemarks || '');

  const reportIn = Boolean(app.finalReportFileId || app.finalReportNote);
  const checks = [
    ['All roadmap tasks done', Boolean(cert.allTasksDone), 'some tasks are still open'],
    ['Student submitted the final report', reportIn, 'waiting for the student'],
    ['Company supervisor final sign-off', Boolean(app.supervisorFinalSignedAt), 'waiting for the supervisor'],
  ];
  const ready = checks.every((c) => c[1]);
  const certIssued = Boolean(app.certificateNumber && !app.certificateRevokedAt);
  const supEval = app.supervisorFinalEvalJson || {};

  const preview = useMemo(() => {
    const vals = RUBRIC_CRITERIA.map((c) => rubric[c.key]).filter((v) => v !== '' && Number.isFinite(Number(v))).map(Number);
    if (!grading?.weights || vals.length !== RUBRIC_CRITERIA.length || viva === '' || report === '') return null;
    const w = grading.weights;
    const R = vals.reduce((a, b) => a + b, 0) / vals.length;
    const supR = SUP_FINAL_KEYS.map(([k]) => Number(supEval[k])).filter((n) => n >= 1 && n <= 5);
    const S = supR.length ? (supR.reduce((a, b) => a + b, 0) / supR.length) * 20 : 0;
    const scores = allTasks.map((t) => t.submission).filter(Boolean).flatMap((s) => [s.mentorScore, s.supervisorScore]).filter((n) => n != null).map(Number);
    const has = scores.length > 0;
    const T = has ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    const wR = has ? Number(w.rubric) : Number(w.rubric) + Number(w.taskScores);
    const wT = has ? Number(w.taskScores) : 0;
    const score = (wR * R + Number(w.supervisorFinal) * S + wT * T + Number(w.viva) * Number(viva) + Number(w.report) * Number(report)) / 100;
    const band = (grading.bands || []).slice().sort((a, b) => b.min - a.min).find((b) => score >= b.min);
    return { score: score.toFixed(2), grade: band?.grade || '—' };
  }, [rubric, viva, report, grading, supEval, allTasks]);

  const submit = async () => {
    const all = [...RUBRIC_CRITERIA.map((c) => rubric[c.key]), viva, report];
    if (all.some((v) => v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 100)) { fail('Enter every score between 0 and 100.'); return; }
    const ok = await confirm({ title: 'Submit final evaluation?', message: `Estimated final score ${preview?.score ?? '—'}% (grade ${preview?.grade ?? '—'}). It goes to the placement cell for audit. You can change it until the certificate is issued.`, confirmText: 'Submit' });
    if (!ok) return;
    const done = await run('rubric', () => internshipV2Service.submitRubric(app.id, {
      rubric: Object.fromEntries(RUBRIC_CRITERIA.map((c) => [c.key, Number(rubric[c.key])])),
      vivaScore: Number(viva),
      reportScore: Number(report),
      remarks: remarks.trim() || undefined,
    }), 'Final evaluation submitted to the placement cell.');
    if (done) reload();
  };

  const num = (val, set) => <input type="number" min={0} max={100} className="ivp-input" value={val} onChange={(e) => set(e.target.value)} />;

  return (
    <div className="ivp-two-col">
      <div className="ivp-stack">
        <div className="ivp-card">
          <div className="ivp-title" style={{ marginBottom: 10 }}>Before you grade</div>
          <CheckList items={checks} />
        </div>
        <div className="ivp-card">
          <div className="ivp-label">Final report</div>
          {reportIn ? (
            <>
              {app.finalReportFileId && <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={() => filesService.downloadFile(app.finalReportFileId, 'final-report').catch(() => fail('Could not download the report.'))}>Download report</button>}
              {app.finalReportNote && <div className="ivp-small ivp-pre" style={{ marginTop: 6 }}>{app.finalReportNote}</div>}
            </>
          ) : <div className="ivp-small ivp-muted">Not submitted yet.</div>}
        </div>
        <div className="ivp-card">
          <div className="ivp-label">Company supervisor's final rating</div>
          {app.supervisorFinalSignedAt ? (
            <>
              <div className="ivm-ratings">
                {SUP_FINAL_KEYS.map(([k, l]) => <div key={k}><span className="ivp-muted ivp-small">{l}</span><strong>{supEval[k] ?? '—'}/5</strong></div>)}
              </div>
              {supEval.statement && <div className="ivp-small ivp-pre" style={{ marginTop: 8 }}>{supEval.statement}</div>}
            </>
          ) : <div className="ivp-small ivp-muted">Not signed off yet.</div>}
        </div>
      </div>

      <div className="ivp-card">
        <div className="ivp-row-between" style={{ marginBottom: 10 }}>
          <div className="ivp-title">Your evaluation</div>
          {app.rubricSubmittedAt ? <Chip tone="success">Submitted {formatDate(app.rubricSubmittedAt)}</Chip> : <Chip>Not submitted</Chip>}
        </div>
        {app.rubricSubmittedAt && (
          <div className="ivp-note" style={{ marginTop: 0, marginBottom: 12 }}>
            <span>Final score <strong>{app.finalScore}%</strong> · grade <strong>{app.finalGrade}</strong>
              {app.auditStatus && <span className="ivp-muted"> · placement cell audit: {app.auditStatus === 'APPROVED' ? 'approved' : app.auditStatus === 'PENDING' ? 'pending' : String(app.auditStatus).toLowerCase().replace('_', ' ')}</span>}
            </span>
          </div>
        )}
        {app.auditStatus === 'SENT_BACK' && app.auditNote && <div className="ivp-note ivp-note-warning" style={{ marginBottom: 12 }}>Placement cell: {app.auditNote}</div>}
        {!ready ? (
          <div className="ivp-note"><Icon name="lock" size={14} /> You can grade once everything in the checklist is complete.</div>
        ) : certIssued ? (
          <div className="ivp-note">The certificate has been issued, so the evaluation can no longer be changed.</div>
        ) : (
          <>
            <div className="ivm-rubric">
              {RUBRIC_CRITERIA.map((c) => (
                <label key={c.key} className="ivp-field"><span className="ivp-label">{c.label}</span>{num(rubric[c.key], (v) => setRubric({ ...rubric, [c.key]: v }))}</label>
              ))}
              <label className="ivp-field"><span className="ivp-label">Viva</span>{num(viva, setViva)}</label>
              <label className="ivp-field"><span className="ivp-label">Final report</span>{num(report, setReport)}</label>
            </div>
            <label className="ivp-field"><span className="ivp-label">Remarks</span><textarea rows={3} className="ivp-input" value={remarks} onChange={(e) => setRemarks(e.target.value)} /></label>
            <div className="ivp-row-between">
              <div className="ivp-small">
                {preview ? <>Estimated final: <strong>{preview.score}%</strong> · grade <strong>{preview.grade}</strong></> : <span className="ivp-muted">All scores are out of 100.</span>}
                {grading?.weights && <div className="ivp-muted">Weights: rubric {grading.weights.rubric}% · supervisor {grading.weights.supervisorFinal}% · tasks {grading.weights.taskScores}% · viva {grading.weights.viva}% · report {grading.weights.report}%</div>}
              </div>
              <button type="button" className="ivp-btn ivp-btn-primary" disabled={!!busy} onClick={submit}>{busy === 'rubric' ? 'Submitting…' : app.rubricSubmittedAt ? 'Update evaluation' : 'Submit evaluation'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const MENTOR_CSS = `
.ivp.ivp-wide { max-width: 1360px; }
.ivm-layout { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 16px; align-items: start; }
.ivm-list { padding: 12px; position: sticky; top: 12px; max-height: calc(100vh - 40px); display: flex; flex-direction: column; }
.ivm-filters { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 10px; }
.ivm-filter { border: 1px solid var(--border, #e2e8f0); background: var(--surface, #fff); color: var(--text-muted, #64748b); border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
.ivm-filter span { opacity: .7; margin-left: 2px; }
.ivm-filter.active { background: var(--primary, #6366f1); border-color: var(--primary, #6366f1); color: #fff; }
.ivm-rows { overflow-y: auto; display: grid; gap: 4px; margin: 0 -4px; padding: 0 4px; }
.ivm-row { display: flex; gap: 10px; align-items: flex-start; text-align: left; padding: 10px; border-radius: 10px; border: 1px solid transparent; background: none; cursor: pointer; color: inherit; width: 100%; }
.ivm-row:hover { background: var(--bg-canvas, #f8fafc); }
.ivm-row.active { background: var(--primary-glow, rgba(99, 102, 241, .1)); border-color: var(--primary-light, #a5b4fc); }
.ivm-row .ivp-avatar { width: 36px; height: 36px; font-size: 15px; }
.ivm-row-name { font-weight: 600; font-size: 14px; }
.ivm-row-meta { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 6px; }
.ivm-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ivm-supervisor { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding-top: 12px; border-top: 1px solid var(--border, #e2e8f0); }
.ivm-count { margin-left: 6px; background: #f59e0b; color: #fff; border-radius: 999px; padding: 0 7px; font-size: 11px; }
.ivp-subtab.active .ivm-count { background: rgba(255, 255, 255, .25); }
.ivm-section-head { padding: 12px 16px; font-weight: 600; font-size: 14px; border-bottom: 1px solid var(--border, #e2e8f0); }
.ivm-queue-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 16px; border: 0; border-bottom: 1px solid var(--border, #e2e8f0); background: none; cursor: pointer; color: inherit; }
.ivm-queue-row:last-child { border-bottom: 0; }
.ivm-queue-row:hover { background: var(--bg-canvas, #f8fafc); }
.ivm-mini { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; }
.ivm-linkbox { background: var(--bg-canvas, #f1f5f9); border-radius: 8px; padding: 10px 12px; font-size: 12.5px; word-break: break-all; }
.ivm-rubric { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 12px; }
.ivm-ratings { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 4px; }
.ivm-ratings > div { background: var(--bg-canvas, #f8fafc); border-radius: 8px; padding: 8px; display: grid; gap: 2px; text-align: center; }
@media (max-width: 1100px) { .ivm-mini { display: none; } }
@media (max-width: 900px) {
  .ivm-layout { grid-template-columns: 1fr; }
  .ivm-list { position: static; max-height: 320px; }
}
@media (max-width: 600px) { .ivm-rubric, .ivm-ratings { grid-template-columns: 1fr 1fr; } }
`;

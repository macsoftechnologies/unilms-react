import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { internshipV2Service } from '../../../services/internshipV2.service';
import { filesService } from '../../../services/files.service';
import { useConfirmDialog } from '../../../components';
import { formatDate, formatDateTime } from '../../../utils/date';
import apiClient from '../../../services/api';
import { appUrl } from '../../../utils/appUrl';
import {
  ACTIVE_STATUSES,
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
  OFFER_STATUSES,
  PIPELINE,
  Progress,
  SUPERVISOR_STATUS,
  SkeletonList,
  Stat,
  StatusChip,
  Stepper,
  TASK_STATUS,
  daysUntil,
  durationLabel,
  errMsg,
  fmtClock,
  fmtHours,
  money,
  personName,
  timeLeft,
  toDate,
} from './internship_ui';

/* ------------------------------------------------------------------ */
/* Main page                                                           */
/* ------------------------------------------------------------------ */

export default function LmsInternshipsV2Portal() {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [tab, setTab] = useState('browse');
  const [postings, setPostings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState('');

  // Browse filters
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [detail, setDetail] = useState(null);

  // Apply / decline
  const [applyFor, setApplyFor] = useState(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [resumeFile, setResumeFile] = useState(null);
  const [declineFor, setDeclineFor] = useState(null);
  const [declineReason, setDeclineReason] = useState('');

  // Workspace
  const [activeAppId, setActiveAppId] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [wsLoading, setWsLoading] = useState(false);
  const [wsTab, setWsTab] = useState('overview');
  const [openTaskId, setOpenTaskId] = useState(null);
  const [openMilestones, setOpenMilestones] = useState({});
  const [now, setNow] = useState(Date.now());

  const notify = (type, text) => {
    setToast({ type, text, id: Date.now() });
  };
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

  /* ---------- data loading ---------- */

  const loadPostings = useCallback(async () => {
    setLoadError('');
    try {
      const res = await internshipV2Service.getStudentPostings();
      const rows = Array.isArray(res) ? res : res?.postings || res?.data || [];
      setPostings(rows);
      return rows;
    } catch (e) {
      setLoadError(errMsg(e, 'Could not load internships.'));
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWorkspace = useCallback(async (appId, { silent } = {}) => {
    if (!appId) return;
    if (!silent) setWsLoading(true);
    try {
      const res = await internshipV2Service.getWorkspace(appId);
      setWorkspace(res);
    } catch (e) {
      notify('error', errMsg(e, 'Could not load your internship workspace.'));
    } finally {
      setWsLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const rows = await loadPostings();
      const mine = rows.map((p) => p.myApplication).filter(Boolean);
      const active = mine.find((a) => a.status === 'In progress') || mine.find((a) => a.status === 'Completed');
      if (active) {
        setActiveAppId(active.id);
        setTab('internship');
      } else if (mine.some((a) => OFFER_STATUSES.includes(a.status))) {
        setTab('applications');
      }
    })();
  }, [loadPostings]);

  useEffect(() => {
    if (activeAppId) loadWorkspace(activeAppId);
  }, [activeAppId, loadWorkspace]);

  /* ---------- derived data ---------- */

  const myApps = useMemo(
    () => postings
      .filter((p) => p.myApplication)
      .map((p) => ({ ...p.myApplication, posting: p }))
      .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)),
    [postings],
  );
  const workspaceApps = myApps.filter((a) => ACTIVE_STATUSES.includes(a.status));
  const pendingOffers = myApps.filter((a) => OFFER_STATUSES.includes(a.status));

  const modes = useMemo(() => Array.from(new Set(postings.map((p) => p.workMode).filter(Boolean))), [postings]);

  const browseList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return postings
      .filter((p) => p.isOpen !== false)
      .filter((p) => !q || `${p.roleTitle} ${p.companyName} ${p.location || ''}`.toLowerCase().includes(q))
      .filter((p) => !modeFilter || p.workMode === modeFilter)
      .filter((p) => !eligibleOnly || p.eligible !== false);
  }, [postings, search, modeFilter, eligibleOnly]);

  const app = workspace?.application || null;
  const milestones = workspace?.milestones || [];
  const weeklyLogs = app?.weeklyLogs || [];
  const cert = workspace?.certConditions || {};
  const inProgress = app?.status === 'In progress';

  const allTasks = useMemo(() => milestones.flatMap((m) => (m.tasks || []).map((t) => ({ ...t, milestone: m }))), [milestones]);
  const countable = allTasks.filter((t) => t.approvalStatus === 'APPROVED');
  const doneCount = countable.filter((t) => t.submission?.status === 'DONE').length;
  const totalSeconds = allTasks.reduce((s, t) => s + Number(t.submission?.trackedSeconds || 0), 0);
  const runningTimer = useMemo(() => {
    for (const t of allTasks) {
      const open = (t.timeLogs || []).find((l) => !l.endedAt);
      if (open) return { task: t, log: open };
    }
    return null;
  }, [allTasks]);

  useEffect(() => {
    if (!runningTimer) return undefined;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [runningTimer]);

  const gateIdx = milestones.findIndex((m) => m.isMidpointGate);
  const gateReady = gateIdx === -1 || milestones
    .slice(0, gateIdx + 1)
    .flatMap((m) => m.tasks || [])
    .filter((t) => t.approvalStatus === 'APPROVED')
    .every((t) => t.submission?.status === 'DONE');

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

  const openTask = openTaskId ? allTasks.find((t) => t.id === openTaskId) : null;

  /* ---------- actions ---------- */

  const submitApplication = async () => {
    const ok = await run('apply', async () => {
      let resumeFileId;
      if (resumeFile) {
        const up = await filesService.uploadFile(resumeFile, 'resume');
        resumeFileId = up?.id;
      }
      await internshipV2Service.apply(applyFor.id, { coverLetter: coverLetter.trim() || undefined, resumeFileId });
    }, 'Application submitted. You can track it under My applications.');
    if (ok) {
      setApplyFor(null);
      await loadPostings();
    }
  };

  const withdraw = async (a) => {
    const yes = await confirm({ title: 'Withdraw application?', message: `Withdraw your application for ${a.posting.roleTitle} at ${a.posting.companyName}? You cannot apply to this internship again.` });
    if (!yes) return;
    if (await run(`withdraw-${a.id}`, () => internshipV2Service.withdraw(a.id), 'Application withdrawn.')) loadPostings();
  };

  const acceptOffer = async (a) => {
    const others = myApps.filter((x) => x.id !== a.id && ['Applied', 'Shortlisted', 'Offered', 'Selected'].includes(x.status));
    const extra = others.length ? ` Your ${others.length} other open application${others.length > 1 ? 's' : ''} will be withdrawn automatically.` : '';
    const yes = await confirm({ title: 'Accept this offer?', message: `Accept the internship offer for ${a.posting.roleTitle} at ${a.posting.companyName}?${extra}` });
    if (!yes) return;
    const ok = await run(`accept-${a.id}`, () => internshipV2Service.respond(a.id, { decision: 'ACCEPT' }), 'Offer accepted. Your internship workspace is ready.');
    if (ok) {
      await loadPostings();
      setActiveAppId(a.id);
      setWsTab('overview');
      setTab('internship');
    } else {
      loadPostings();
    }
  };

  const declineOffer = async () => {
    if (declineReason.trim().length < 5) {
      notify('error', 'Please give a short reason for declining.');
      return;
    }
    const ok = await run('decline', () => internshipV2Service.respond(declineFor.id, { decision: 'DECLINE', reason: declineReason.trim() }), 'Offer declined.');
    if (ok) {
      setDeclineFor(null);
      loadPostings();
    }
  };

  const toggleTimer = async (t) => {
    const open = (t.timeLogs || []).find((l) => !l.endedAt);
    if (!open && runningTimer && runningTimer.task.id !== t.id) {
      notify('error', `Stop the timer on "${runningTimer.task.title}" first.`);
      return;
    }
    const ok = await run(`timer-${t.id}`, () => (open
      ? internshipV2Service.stopTimer(t.id, activeAppId)
      : internshipV2Service.startTimer(t.id, activeAppId)), open ? 'Timer stopped. Time added to this task.' : 'Timer started.');
    if (ok) loadWorkspace(activeAppId, { silent: true });
  };

  const downloadCertificate = async () => {
    await run('cert', async () => {
      const res = await apiClient.get(`/placements/internships/applications/${app.id}/certificate.pdf`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const w = window.open(url, '_blank');
      if (!w) {
        const a = document.createElement('a');
        a.href = url;
        a.download = `Internship-Certificate-${app.certificateNumber.replace(/\//g, '-')}.html`;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  };

  /* ---------- render ---------- */

  const tabs = [
    { key: 'browse', label: 'Browse internships', count: browseList.length },
    { key: 'applications', label: 'My applications', count: myApps.length, alert: pendingOffers.length },
    ...(workspaceApps.length ? [{ key: 'internship', label: 'My internship' }] : []),
  ];

  return (
    <div className="ivp">
      <style>{CSS}</style>
      <ConfirmDialog />

      <header className="ivp-header">
        <div>
          <h2>Internships</h2>
          <p className="ivp-muted">Find internships, track your applications and complete your internship roadmap.</p>
        </div>
        {runningTimer && (
          <button type="button" className="ivp-timer-pill" onClick={() => { setTab('internship'); setWsTab('roadmap'); setOpenTaskId(runningTimer.task.id); }}>
            <span className="ivp-pulse" />
            {fmtClock((now - new Date(runningTimer.log.startedAt).getTime()) / 1000)} · {runningTimer.task.title}
          </button>
        )}
      </header>

      <nav className="ivp-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`ivp-tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
            {t.count != null && <span className="ivp-tab-count">{t.count}</span>}
            {t.alert > 0 && <span className="ivp-tab-alert" title="Offer waiting for your response">{t.alert}</span>}
          </button>
        ))}
      </nav>

      {loading && <SkeletonList />}
      {!loading && loadError && (
        <Empty icon="x" title="Could not load internships" text={loadError} action={<button type="button" className="ivp-btn ivp-btn-primary" onClick={() => { setLoading(true); loadPostings(); }}>Try again</button>} />
      )}

      {/* Offer banner across tabs */}
      {!loading && !loadError && tab !== 'applications' && pendingOffers.map((a) => (
        <div key={a.id} className="ivp-offer-banner">
          <div>
            <strong>You have an offer from {a.posting.companyName}</strong>
            <span className="ivp-muted"> · {a.posting.roleTitle}{a.offerExpiresAt ? ` · respond by ${formatDateTime(a.offerExpiresAt)} (${timeLeft(a.offerExpiresAt)})` : ''}</span>
          </div>
          <button type="button" className="ivp-btn ivp-btn-primary ivp-btn-sm" onClick={() => setTab('applications')}>View offer</button>
        </div>
      ))}

      {/* ---------------- BROWSE ---------------- */}
      {!loading && !loadError && tab === 'browse' && (
        <section>
          <div className="ivp-toolbar">
            <div className="ivp-search">
              <Icon name="search" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by role, company or city" />
            </div>
            <select className="ivp-select" value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
              <option value="">All work modes</option>
              {modes.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <label className="ivp-toggle">
              <input type="checkbox" checked={eligibleOnly} onChange={(e) => setEligibleOnly(e.target.checked)} />
              Only show ones I'm eligible for
            </label>
          </div>

          {browseList.length === 0 ? (
            <Empty title={postings.length ? 'No internships match your filters' : 'No internships open right now'} text={postings.length ? 'Try clearing the search or filters.' : 'New internships from your placement cell will appear here.'} />
          ) : (
            <div className="ivp-grid">
              {browseList.map((p) => (
                <PostingCard
                  key={p.id}
                  p={p}
                  onDetails={() => setDetail(p)}
                  onApply={() => { setCoverLetter(''); setResumeFile(null); setApplyFor(p); }}
                  onTrack={() => setTab('applications')}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ---------------- APPLICATIONS ---------------- */}
      {!loading && !loadError && tab === 'applications' && (
        <section className="ivp-stack">
          {myApps.length === 0 ? (
            <Empty title="You haven't applied yet" text="Browse open internships and apply to the ones that interest you." action={<button type="button" className="ivp-btn ivp-btn-primary" onClick={() => setTab('browse')}>Browse internships</button>} />
          ) : myApps.map((a) => (
            <div key={a.id} className={`ivp-card ${OFFER_STATUSES.includes(a.status) ? 'ivp-card-highlight' : ''}`}>
              <div className="ivp-app-head">
                <Avatar name={a.posting.companyName} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="ivp-title">{a.posting.roleTitle}</div>
                  <div className="ivp-muted ivp-small">{a.posting.companyName} · Applied on {formatDate(a.createdAt)}</div>
                </div>
                <StatusChip map={APP_STATUS} value={a.status} />
              </div>

              <Stepper status={a.status} />

              {OFFER_STATUSES.includes(a.status) && (
                <div className="ivp-offer-box">
                  <div className="ivp-offer-grid">
                    <div><div className="ivp-label">Respond by</div><div className="ivp-strong">{a.offerExpiresAt ? formatDateTime(a.offerExpiresAt) : '—'}</div>{a.offerExpiresAt && <div className="ivp-warning-text ivp-small">{timeLeft(a.offerExpiresAt)}</div>}</div>
                    <div><div className="ivp-label">Faculty mentor</div><div className="ivp-strong">{personName(a.mentor) || 'To be assigned'}</div></div>
                    <div><div className="ivp-label">Dates</div><div className="ivp-strong">{formatDate(a.posting.startDate)} – {formatDate(a.posting.endDate)}</div></div>
                    <div><div className="ivp-label">Stipend</div><div className="ivp-strong">{money(a.posting.stipendAmount)}</div></div>
                  </div>
                  <div className="ivp-actions">
                    <button type="button" className="ivp-btn ivp-btn-success" disabled={!!busy} onClick={() => acceptOffer(a)}>{busy === `accept-${a.id}` ? 'Accepting…' : 'Accept offer'}</button>
                    <button type="button" className="ivp-btn ivp-btn-ghost-danger" disabled={!!busy} onClick={() => { setDeclineReason(''); setDeclineFor(a); }}>Decline</button>
                  </div>
                </div>
              )}

              {a.status === 'Rejected' && a.rejectionReason && <div className="ivp-note ivp-note-danger"><strong>Reason:</strong> {a.rejectionReason}</div>}
              {a.status === 'Declined' && a.declineReason && <div className="ivp-note"><strong>Your reason:</strong> {a.declineReason}</div>}
              {a.status === 'Expired' && <div className="ivp-note">The offer expired before it was accepted.</div>}
              {['Applied', 'Shortlisted'].includes(a.status) && (
                <div className="ivp-app-foot">
                  <span className="ivp-muted ivp-small">{a.status === 'Applied' ? 'Waiting for the placement cell to review your application.' : 'You have been shortlisted. The placement cell will contact you about the next round.'}</span>
                  <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" disabled={!!busy} onClick={() => withdraw(a)}>Withdraw</button>
                </div>
              )}
              {ACTIVE_STATUSES.includes(a.status) && (
                <div className="ivp-app-foot">
                  <span className="ivp-muted ivp-small">{a.status === 'Completed' ? 'Internship completed.' : `Started on ${formatDate(a.startedAt)}.`}</span>
                  <button type="button" className="ivp-btn ivp-btn-primary ivp-btn-sm" onClick={() => { setActiveAppId(a.id); setTab('internship'); }}>Open workspace</button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* ---------------- WORKSPACE ---------------- */}
      {!loading && !loadError && tab === 'internship' && (
        <section className="ivp-stack">
          {workspaceApps.length > 1 && (
            <div className="ivp-toolbar">
              <select className="ivp-select" value={activeAppId || ''} onChange={(e) => { setWorkspace(null); setActiveAppId(e.target.value); }}>
                {workspaceApps.map((a) => <option key={a.id} value={a.id}>{a.posting.roleTitle} — {a.posting.companyName} ({APP_STATUS[a.status]?.label})</option>)}
              </select>
            </div>
          )}
          {(wsLoading || !workspace) && <SkeletonList />}
          {!wsLoading && workspace && app && (
            <>
              <div className="ivp-card ivp-hero">
                <div className="ivp-app-head">
                  <Avatar name={app.posting?.companyName} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ivp-title-lg">{app.posting?.roleTitle}</div>
                    <div className="ivp-muted">{app.posting?.companyName}{app.posting?.location ? ` · ${app.posting.location}` : ''} · {formatDate(startRef)} – {formatDate(app.posting?.endDate)}</div>
                  </div>
                  <StatusChip map={APP_STATUS} value={app.status} />
                </div>
                <div className="ivp-stats">
                  <Stat label="Tasks done" value={`${doneCount}/${countable.length}`} bar={countable.length ? (doneCount / countable.length) * 100 : 0} />
                  <Stat label="Hours logged" value={`${(weeklyLogs.reduce((s, w) => s + Number(w.hoursWorked || 0), 0) || Math.round((totalSeconds / 3600) * 10) / 10)}h`} />
                  <Stat label="Current week" value={app.status === 'Completed' ? '—' : `Week ${Math.min(currentWeek, totalWeeks)} of ${totalWeeks}`} />
                  <Stat label="Midpoint review" value={gateIdx === -1 ? 'Not required' : (GATE_STATUS[app.midGateStatus]?.label || 'Pending')} />
                  {app.finalGrade && <Stat label="Final grade" value={`${app.finalGrade}${app.finalScore != null ? ` · ${app.finalScore}%` : ''}`} />}
                </div>
              </div>

              <nav className="ivp-subtabs">
                {[
                  ['overview', 'Overview'],
                  ['roadmap', 'Roadmap'],
                  ['logs', 'Weekly logs'],
                  ['reviews', 'Reviews & report'],
                  ['certificate', 'Certificate'],
                ].map(([k, l]) => (
                  <button key={k} type="button" className={`ivp-subtab ${wsTab === k ? 'active' : ''}`} onClick={() => setWsTab(k)}>{l}</button>
                ))}
              </nav>

              {wsTab === 'overview' && (
                <OverviewTab
                  app={app}
                  supervisor={workspace.supervisor}
                  cert={cert}
                  gateIdx={gateIdx}
                  allTasks={allTasks}
                  weeklyLogs={weeklyLogs}
                  currentWeek={Math.min(currentWeek, totalWeeks)}
                  go={(t, taskId) => { setWsTab(t); if (taskId) setOpenTaskId(taskId); }}
                />
              )}

              {wsTab === 'roadmap' && (
                <div className="ivp-stack">
                  {milestones.length === 0 && <Empty title="Roadmap not published yet" text="Your placement cell hasn't added milestones for this internship." />}
                  {milestones.map((m, idx) => {
                    const tasks = m.tasks || [];
                    const counted = tasks.filter((t) => t.approvalStatus === 'APPROVED');
                    const done = counted.filter((t) => t.submission?.status === 'DONE').length;
                    const isOpen = openMilestones[m.id] ?? (!m.isLockedAfterGate && done < counted.length);
                    const due = m.dueDayOffset != null && startRef ? new Date(toDate(startRef).getTime() + m.dueDayOffset * 86400000) : m.dueDate;
                    return (
                      <div key={m.id} className={`ivp-card ivp-milestone ${m.isLockedAfterGate ? 'locked' : ''}`}>
                        <button type="button" className="ivp-milestone-head" onClick={() => setOpenMilestones({ ...openMilestones, [m.id]: !isOpen })}>
                          <span className={`ivp-chevron ${isOpen ? 'open' : ''}`}><Icon name="chevron" /></span>
                          <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                            <div className="ivp-title">
                              <span className="ivp-muted">Milestone {idx + 1} · </span>{m.title}
                              {m.isMidpointGate && <Chip tone="violet"><Icon name="flag" size={12} /> Midpoint review</Chip>}
                              {m.isLockedAfterGate && <Chip tone="muted"><Icon name="lock" size={12} /> Unlocks after midpoint review</Chip>}
                            </div>
                            <div className="ivp-muted ivp-small">{due ? `Due ${formatDate(due)} · ` : ''}{done}/{counted.length} tasks done</div>
                          </div>
                          <div style={{ width: 120 }}><Progress value={counted.length ? (done / counted.length) * 100 : 0} tone={done === counted.length && counted.length ? 'success' : 'primary'} /></div>
                        </button>
                        {isOpen && (
                          <div className="ivp-task-list">
                            {m.description && <div className="ivp-muted ivp-small ivp-pad">{m.description}</div>}
                            {tasks.length === 0 && <div className="ivp-muted ivp-small ivp-pad">No tasks in this milestone.</div>}
                            {tasks.map((t) => (
                              <TaskRow
                                key={t.id}
                                t={t}
                                locked={m.isLockedAfterGate}
                                inProgress={inProgress}
                                now={now}
                                busy={busy}
                                onOpen={() => setOpenTaskId(t.id)}
                                onTimer={() => toggleTimer(t)}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {wsTab === 'logs' && (
                <WeeklyLogsTab
                  appId={app.id}
                  logs={weeklyLogs}
                  totalWeeks={totalWeeks}
                  currentWeek={currentWeek}
                  startRef={startRef}
                  editable={inProgress}
                  run={run}
                  busy={busy}
                  reload={() => loadWorkspace(activeAppId, { silent: true })}
                />
              )}

              {wsTab === 'reviews' && (
                <ReviewsTab
                  app={app}
                  gateIdx={gateIdx}
                  gateReady={gateReady}
                  cert={cert}
                  inProgress={inProgress}
                  run={run}
                  busy={busy}
                  reload={() => loadWorkspace(activeAppId, { silent: true })}
                />
              )}

              {wsTab === 'certificate' && (
                <CertificateTab app={app} cert={cert} code={workspace.verificationCode} onDownload={downloadCertificate} busy={busy} notify={notify} />
              )}
            </>
          )}
        </section>
      )}

      {/* ---------------- MODALS / DRAWERS ---------------- */}
      {detail && (
        <Drawer title={detail.roleTitle} subtitle={detail.companyName} onClose={() => setDetail(null)}>
          <PostingDetails p={detail} />
          <div className="ivp-drawer-foot">
            {!detail.myApplication ? (
              <button type="button" className="ivp-btn ivp-btn-primary" disabled={detail.eligible === false} onClick={() => { setCoverLetter(''); setResumeFile(null); setApplyFor(detail); setDetail(null); }}>Apply now</button>
            ) : (
              <StatusChip map={APP_STATUS} value={detail.myApplication.status} />
            )}
          </div>
        </Drawer>
      )}

      {applyFor && (
        <Modal
          title={`Apply — ${applyFor.roleTitle}`}
          onClose={() => !busy && setApplyFor(null)}
          footer={(
            <>
              <button type="button" className="ivp-btn ivp-btn-ghost" disabled={!!busy} onClick={() => setApplyFor(null)}>Cancel</button>
              <button type="button" className="ivp-btn ivp-btn-primary" disabled={!!busy} onClick={submitApplication}>{busy === 'apply' ? 'Submitting…' : 'Submit application'}</button>
            </>
          )}
        >
          <div className="ivp-muted ivp-small" style={{ marginBottom: 14 }}>{applyFor.companyName} · {applyFor.workMode}{applyFor.location ? ` · ${applyFor.location}` : ''}</div>
          <label className="ivp-field">
            <span className="ivp-label">Resume (PDF or Word, optional)</span>
            <input type="file" accept=".pdf,.doc,.docx" className="ivp-input" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} />
            {resumeFile && <span className="ivp-small ivp-muted">{resumeFile.name} · {(resumeFile.size / 1024 / 1024).toFixed(1)} MB</span>}
          </label>
          <label className="ivp-field">
            <span className="ivp-label">Why are you a good fit? (optional)</span>
            <textarea rows={5} maxLength={2000} className="ivp-input" placeholder="Mention relevant skills, projects or coursework." value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} />
            <span className="ivp-small ivp-muted" style={{ textAlign: 'right' }}>{coverLetter.length}/2000</span>
          </label>
        </Modal>
      )}

      {declineFor && (
        <Modal
          title="Decline offer"
          onClose={() => !busy && setDeclineFor(null)}
          width={460}
          footer={(
            <>
              <button type="button" className="ivp-btn ivp-btn-ghost" disabled={!!busy} onClick={() => setDeclineFor(null)}>Keep offer</button>
              <button type="button" className="ivp-btn ivp-btn-danger" disabled={!!busy} onClick={declineOffer}>{busy === 'decline' ? 'Declining…' : 'Decline offer'}</button>
            </>
          )}
        >
          <p className="ivp-muted" style={{ marginTop: 0 }}>You are declining {declineFor.posting.roleTitle} at {declineFor.posting.companyName}. This cannot be undone.</p>
          <label className="ivp-field">
            <span className="ivp-label">Reason (required)</span>
            <textarea rows={3} className="ivp-input" placeholder="For example: accepted another offer, location not suitable" value={declineReason} onChange={(e) => setDeclineReason(e.target.value)} />
          </label>
        </Modal>
      )}

      {openTask && app && (
        <TaskDrawer
          key={openTask.id}
          t={openTask}
          appId={app.id}
          inProgress={inProgress}
          locked={openTask.milestone?.isLockedAfterGate}
          now={now}
          busy={busy}
          run={run}
          onTimer={() => toggleTimer(openTask)}
          onClose={() => setOpenTaskId(null)}
          reload={() => loadWorkspace(activeAppId, { silent: true })}
        />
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
/* Sub-components                                                      */
/* ------------------------------------------------------------------ */


function PostingCard({ p, onDetails, onApply, onTrack }) {
  const deadlineDays = daysUntil(p.applicationDeadline);
  const myApp = p.myApplication;
  const eligible = p.eligible !== false;
  const dur = durationLabel(p.startDate, p.endDate);
  return (
    <div className="ivp-card ivp-posting">
      <div className="ivp-app-head">
        <Avatar name={p.companyName} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <button type="button" className="ivp-link-title" onClick={onDetails}>{p.roleTitle}</button>
          <div className="ivp-muted ivp-small">{p.companyName}</div>
        </div>
        {myApp && <StatusChip map={APP_STATUS} value={myApp.status} />}
      </div>

      <div className="ivp-meta">
        <span><Icon name="briefcase" size={14} />{p.workMode || 'Hybrid'}</span>
        {p.location && <span><Icon name="pin" size={14} />{p.location}</span>}
        {(p.startDate || dur) && <span><Icon name="calendar" size={14} />{p.startDate ? formatDate(p.startDate) : ''}{dur ? ` · ${dur}` : ''}</span>}
        <span><Icon name="wallet" size={14} />{money(p.stipendAmount)}</span>
        <span><Icon name="users" size={14} />{Number(p.availableSeats ?? 0)} of {Number(p.totalSeats ?? 0)} seats left</span>
      </div>

      {!myApp && (
        eligible
          ? <div className="ivp-eligible ok"><Icon name="check" size={14} /> You're eligible</div>
          : <div className="ivp-eligible no"><Icon name="lock" size={14} /> Not eligible: {(p.ineligibleReasons || []).join('; ')}</div>
      )}

      <div className="ivp-posting-foot">
        <span className={`ivp-small ${deadlineDays != null && deadlineDays <= 3 ? 'ivp-warning-text' : 'ivp-muted'}`}>
          {p.applicationDeadline
            ? deadlineDays < 0 ? 'Applications closed' : deadlineDays === 0 ? `Closes today (${formatDate(p.applicationDeadline)})` : `Apply by ${formatDate(p.applicationDeadline)} · ${deadlineDays} day${deadlineDays > 1 ? 's' : ''} left`
            : 'No deadline'}
        </span>
        <div className="ivp-actions">
          <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={onDetails}>Details</button>
          {!myApp && <button type="button" className="ivp-btn ivp-btn-primary ivp-btn-sm" disabled={!eligible} onClick={onApply}>Apply</button>}
          {myApp && <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={onTrack}>Track</button>}
        </div>
      </div>
    </div>
  );
}

function PostingDetails({ p }) {
  const skills = Array.isArray(p.requiredSkills) ? p.requiredSkills : typeof p.requiredSkills === 'string' ? p.requiredSkills.split(',') : [];
  return (
    <div className="ivp-stack">
      <div className="ivp-detail-grid">
        <div><div className="ivp-label">Work mode</div><div>{p.workMode || '—'}</div></div>
        <div><div className="ivp-label">Location</div><div>{p.location || '—'}</div></div>
        <div><div className="ivp-label">Dates</div><div>{formatDate(p.startDate)} – {formatDate(p.endDate)}</div></div>
        <div><div className="ivp-label">Stipend</div><div>{money(p.stipendAmount)}</div></div>
        <div><div className="ivp-label">Seats</div><div>{Number(p.availableSeats ?? 0)} of {Number(p.totalSeats ?? 0)} left</div></div>
        <div><div className="ivp-label">Apply by</div><div>{p.applicationDeadline ? formatDate(p.applicationDeadline) : '—'}</div></div>
        {Number(p.credits) > 0 && <div><div className="ivp-label">Credits</div><div>{String(p.credits)}</div></div>}
        <div><div className="ivp-label">Roadmap</div><div>{p._count?.milestones || 0} milestones · {p._count?.tasks || 0} tasks</div></div>
      </div>
      {p.description && (<div><div className="ivp-label">About the internship</div><p className="ivp-pre">{p.description}</p></div>)}
      {skills.length > 0 && (
        <div>
          <div className="ivp-label">Skills</div>
          <div className="ivp-chips">{skills.map((s) => <Chip key={String(s)}>{String(s).trim()}</Chip>)}</div>
        </div>
      )}
      <div>
        <div className="ivp-label">Eligibility</div>
        <ul className="ivp-list">
          {Array.isArray(p.allowedProgramNames) && p.allowedProgramNames.length > 0 && (
            <li>Allowed programs: {p.allowedProgramNames.join(', ')}</li>
          )}
          {Array.isArray(p.allowedPrograms) && p.allowedPrograms.length > 0 && (
            <li>Allowed programs: {p.allowedPrograms.map((x) => x.name || x.code || x).join(', ')}</li>
          )}
          {p.minCgpa != null && <li>Minimum CGPA {String(p.minCgpa)}</li>}
          {p.maxBacklogs != null && <li>At most {p.maxBacklogs} active backlog(s)</li>}
          {p.eligibleYear && <li>Year {p.eligibleYear} and above</li>}
          {p.minCgpa == null && p.maxBacklogs == null && !p.eligibleYear && !(p.allowedPrograms?.length > 0 || p.allowedProgramNames?.length > 0) && <li>Open to all eligible programs</li>}
        </ul>
        {p.eligible === false && <div className="ivp-note ivp-note-danger">You are not eligible: {(p.ineligibleReasons || []).join('; ')}</div>}
      </div>
    </div>
  );
}

function TaskRow({ t, locked, inProgress, now, busy, onOpen, onTimer }) {
  const sub = t.submission;
  const status = sub?.status || 'NOT_STARTED';
  const open = (t.timeLogs || []).find((l) => !l.endedAt);
  const pendingApproval = t.approvalStatus !== 'APPROVED';
  const dueDays = daysUntil(t.dueDate);
  const overdue = dueDays != null && dueDays < 0 && status !== 'DONE';
  const runningSecs = open ? (now - new Date(open.startedAt).getTime()) / 1000 : 0;
  const canTime = inProgress && !locked && !pendingApproval && status !== 'DONE';
  return (
    <div className={`ivp-task ${locked ? 'locked' : ''}`}>
      <button type="button" className="ivp-task-main" onClick={onOpen}>
        <span className={`ivp-dot ivp-bg-${TASK_STATUS[status]?.tone || 'muted'}`} />
        <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <div className="ivp-task-title">
            {t.title}
            {t.source && t.source !== 'TPO' && <Chip tone="info">Company task</Chip>}
          </div>
          <div className="ivp-small ivp-muted">
            {t.dueDate ? <span className={overdue ? 'ivp-danger-text' : ''}>Due {t.dueDate}{overdue ? ' · overdue' : ''}</span> : 'No due date'}
            {' · '}{fmtHours(sub?.trackedSeconds)} of ~{Number(t.estimatedHours || 0)}h
            {(sub?.comments?.length || 0) > 0 && <> · <Icon name="chat" size={12} /> {sub.comments.length}</>}
          </div>
        </div>
      </button>
      <div className="ivp-task-side">
        {pendingApproval
          ? <Chip tone={t.approvalStatus === 'REJECTED' ? 'danger' : 'muted'}>{t.approvalStatus === 'REJECTED' ? 'Rejected by mentor' : 'Awaiting mentor approval'}</Chip>
          : <StatusChip map={TASK_STATUS} value={status} />}
        {canTime && (
          <button type="button" className={`ivp-btn ivp-btn-sm ${open ? 'ivp-btn-danger' : 'ivp-btn-ghost'}`} disabled={!!busy} onClick={onTimer} title={open ? 'Stop timer' : 'Start timer'}>
            <Icon name={open ? 'stop' : 'play'} size={13} /> {open ? fmtClock(runningSecs) : 'Start'}
          </button>
        )}
      </div>
    </div>
  );
}

function TaskDrawer({ t, appId, inProgress, locked, now, busy, run, onTimer, onClose, reload }) {
  const sub = t.submission;
  const status = sub?.status || 'NOT_STARTED';
  const pendingApproval = t.approvalStatus !== 'APPROVED';
  const open = (t.timeLogs || []).find((l) => !l.endedAt);
  const canSubmit = inProgress && !locked && !pendingApproval && status !== 'DONE';
  const type = String(t.submissionType || 'FILE').toUpperCase();

  const [linkUrl, setLinkUrl] = useState(sub?.linkUrl || '');
  const [text, setText] = useState(sub?.text || '');
  const [file, setFile] = useState(null);
  const [manualHours, setManualHours] = useState('');
  const [comment, setComment] = useState('');

  const hasPrevFile = Boolean(sub?.fileId);
  const submit = async () => {
    if (type === 'FILE' && !file && !hasPrevFile && !linkUrl.trim()) { run('x', async () => { throw new Error('Please attach a file (or add a link) for this task.'); }); return; }
    if ((type === 'LINK' || type === 'VIDEO') && !linkUrl.trim()) { run('x', async () => { throw new Error('Please add the link for this task.'); }); return; }
    if (type === 'TEXT' && !text.trim()) { run('x', async () => { throw new Error('Please write your answer for this task.'); }); return; }
    if (linkUrl.trim() && !/^https?:\/\//i.test(linkUrl.trim())) { run('x', async () => { throw new Error('Links must start with http:// or https://'); }); return; }
    const hrs = manualHours === '' ? undefined : Number(manualHours);
    if (hrs !== undefined && (!Number.isFinite(hrs) || hrs < 0 || hrs > 24)) { run('x', async () => { throw new Error('Manual hours must be between 0 and 24.'); }); return; }
    const ok = await run('submit', async () => {
      let fileId;
      if (file) {
        const up = await filesService.uploadFile(file, 'internship');
        fileId = up?.id;
      }
      await internshipV2Service.submitTask(t.id, {
        applicationId: appId,
        fileId,
        linkUrl: linkUrl.trim() || undefined,
        text: text.trim() || undefined,
        manualHours: hrs,
      });
    }, sub?.submittedAt ? 'Task resubmitted for review.' : 'Task submitted for review.');
    if (ok) { setFile(null); setManualHours(''); reload(); }
  };

  const sendComment = async () => {
    if (!comment.trim() || !sub?.id) return;
    const ok = await run('comment', () => internshipV2Service.addComment(sub.id, comment.trim()));
    if (ok) { setComment(''); reload(); }
  };

  const runningSecs = open ? (now - new Date(open.startedAt).getTime()) / 1000 : 0;
  const changes = [sub?.mentorFeedback && MENTOR_STATUS[sub.mentorStatus]?.tone === 'warning' ? { who: 'Faculty mentor', text: sub.mentorFeedback } : null,
    sub?.supervisorFeedback && sub.supervisorStatus === 'CHANGES_REQUESTED' ? { who: 'Company supervisor', text: sub.supervisorFeedback } : null].filter(Boolean);

  return (
    <Drawer title={t.title} subtitle={`${t.milestone?.title || ''}${t.dueDate ? ` · Due ${formatDate(t.dueDate)}` : ''}`} onClose={onClose}>
      <div className="ivp-stack">
        <div className="ivp-chips">
          {pendingApproval ? <Chip tone="muted">Awaiting mentor approval</Chip> : <StatusChip map={TASK_STATUS} value={status} />}
          <Chip>Submit as: {type === 'FILE' ? 'File' : type === 'LINK' ? 'Link' : type === 'TEXT' ? 'Text' : type === 'VIDEO' ? 'Video link' : type}</Chip>
          <Chip>~{Number(t.estimatedHours || 0)}h estimated</Chip>
          {sub?.attempt > 0 && <Chip>Attempt {sub.attempt}</Chip>}
        </div>

        {locked && <div className="ivp-note"><Icon name="lock" size={14} /> This task unlocks after your mentor approves the midpoint review.</div>}
        {t.approvalStatus === 'REJECTED' && <div className="ivp-note ivp-note-danger">Your mentor rejected this company task{t.rejectReason ? `: ${t.rejectReason}` : '.'}</div>}

        {(t.description || t.expectedOutput) && (
          <div className="ivp-card ivp-flat">
            {t.description && (<><div className="ivp-label">What to do</div><p className="ivp-pre">{t.description}</p></>)}
            {t.expectedOutput && (<><div className="ivp-label">Expected output</div><p className="ivp-pre">{t.expectedOutput}</p></>)}
          </div>
        )}

        {changes.map((c) => (
          <div key={c.who} className="ivp-note ivp-note-warning"><strong>{c.who} asked for changes:</strong> {c.text}</div>
        ))}

        {sub?.submittedAt && (
          <div className="ivp-review-grid">
            <div className="ivp-card ivp-flat">
              <div className="ivp-label">Faculty mentor</div>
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

        <div className="ivp-card ivp-flat">
          <div className="ivp-row-between">
            <div>
              <div className="ivp-label">Time on this task</div>
              <div className="ivp-stat-value">{fmtHours(sub?.trackedSeconds)}{open && <span className="ivp-danger-text"> + {fmtClock(runningSecs)}</span>}</div>
            </div>
            {inProgress && !locked && !pendingApproval && status !== 'DONE' && (
              <button type="button" className={`ivp-btn ${open ? 'ivp-btn-danger' : 'ivp-btn-ghost'}`} disabled={!!busy} onClick={onTimer}>
                <Icon name={open ? 'stop' : 'play'} size={14} /> {open ? 'Stop timer' : 'Start timer'}
              </button>
            )}
          </div>
          {(t.timeLogs || []).filter((l) => l.endedAt).length > 0 && (
            <details style={{ marginTop: 8 }}>
              <summary className="ivp-small ivp-muted">Time entries ({(t.timeLogs || []).filter((l) => l.endedAt).length})</summary>
              <ul className="ivp-list ivp-small">
                {(t.timeLogs || []).filter((l) => l.endedAt).map((l) => (
                  <li key={l.id}>{formatDateTime(l.startedAt)} · {fmtHours(l.seconds)} · {l.source === 'MANUAL' ? 'Added manually' : 'Timer'}</li>
                ))}
              </ul>
            </details>
          )}
        </div>

        {canSubmit ? (
          <div className="ivp-card ivp-flat">
            <div className="ivp-title" style={{ marginBottom: 10 }}>{sub?.submittedAt ? 'Resubmit your work' : 'Submit your work'}</div>
            {(type === 'FILE' || hasPrevFile) && (
              <label className="ivp-field">
                <span className="ivp-label"><Icon name="upload" size={13} /> File {type === 'FILE' ? '(required)' : '(optional)'}</span>
                <input type="file" className="ivp-input" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                {hasPrevFile && !file && <span className="ivp-small ivp-muted">A file is already attached from your last submission. Choose a new one to replace it.</span>}
              </label>
            )}
            <label className="ivp-field">
              <span className="ivp-label"><Icon name="link" size={13} /> {type === 'VIDEO' ? 'Video link (required)' : type === 'LINK' ? 'Link (required)' : 'Link (GitHub, Drive, etc., optional)'}</span>
              <input className="ivp-input" placeholder="https://" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
            </label>
            <label className="ivp-field">
              <span className="ivp-label">{type === 'TEXT' ? 'Your answer (required)' : 'Notes for reviewers (optional)'}</span>
              <textarea rows={type === 'TEXT' ? 6 : 3} className="ivp-input" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <label className="ivp-field" style={{ maxWidth: 220 }}>
              <span className="ivp-label">Add hours worked without timer</span>
              <input type="number" min={0} max={24} step={0.5} className="ivp-input" placeholder="e.g. 2.5" value={manualHours} onChange={(e) => setManualHours(e.target.value)} />
            </label>
            <div className="ivp-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="ivp-btn ivp-btn-primary" disabled={!!busy} onClick={submit}>{busy === 'submit' ? 'Submitting…' : sub?.submittedAt ? 'Resubmit' : 'Submit for review'}</button>
            </div>
            <div className="ivp-small ivp-muted">The task is done only when your faculty mentor approves it and your company supervisor signs it off.</div>
          </div>
        ) : sub?.submittedAt ? (
          <div className="ivp-card ivp-flat">
            <div className="ivp-label">Your submission · {formatDateTime(sub.submittedAt)}</div>
            {sub.linkUrl && <div className="ivp-small"><a href={sub.linkUrl} target="_blank" rel="noopener noreferrer">{sub.linkUrl}</a></div>}
            {sub.fileId && <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" style={{ marginTop: 6 }} onClick={() => filesService.downloadFile(sub.fileId, 'submission').catch(() => {})}>Download attached file</button>}
            {sub.text && <p className="ivp-pre ivp-small">{sub.text}</p>}
          </div>
        ) : null}

        {sub?.id && (
          <div className="ivp-card ivp-flat">
            <div className="ivp-title" style={{ marginBottom: 8 }}>Discussion</div>
            {(sub.comments || []).length === 0 && <div className="ivp-small ivp-muted">No messages yet. Ask your mentor or supervisor a question here.</div>}
            <div className="ivp-thread">
              {(sub.comments || []).map((c) => (
                <div key={c.id} className={`ivp-msg ${c.authorType === 'STUDENT' ? 'mine' : ''}`}>
                  <div className="ivp-msg-meta">
                    <strong>{c.authorName}</strong>
                    <span>{c.authorType === 'STUDENT' ? 'You' : c.authorType === 'SUPERVISOR' ? 'Company supervisor' : c.authorType === 'MENTOR' ? 'Faculty mentor' : c.authorType === 'TPO' ? 'Placement cell' : c.authorType}</span>
                    <span>{formatDateTime(c.createdAt)}</span>
                  </div>
                  <div className="ivp-pre">{c.message}</div>
                </div>
              ))}
            </div>
            <div className="ivp-composer">
              <textarea rows={2} className="ivp-input" placeholder="Write a message…" value={comment} onChange={(e) => setComment(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendComment(); }} />
              <button type="button" className="ivp-btn ivp-btn-primary" disabled={!!busy || !comment.trim()} onClick={sendComment}>{busy === 'comment' ? 'Sending…' : 'Send'}</button>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}

function OverviewTab({ app, supervisor, cert, gateIdx, allTasks, weeklyLogs, currentWeek, go }) {
  const steps = [];
  if (app.status === 'In progress') {
    const changes = allTasks.filter((t) => t.submission?.status === 'CHANGES_REQUESTED');
    changes.forEach((t) => steps.push({ tone: 'warning', text: `Changes requested on "${t.title}"`, action: () => go('roadmap', t.id), cta: 'Fix now' }));
    const overdue = allTasks.filter((t) => t.approvalStatus === 'APPROVED' && !t.milestone?.isLockedAfterGate && (t.submission?.status || 'NOT_STARTED') === 'NOT_STARTED' && daysUntil(t.dueDate) != null && daysUntil(t.dueDate) < 0);
    overdue.slice(0, 3).forEach((t) => steps.push({ tone: 'danger', text: `"${t.title}" was due on ${formatDate(t.dueDate)}`, action: () => go('roadmap', t.id), cta: 'Open' }));
    const upcoming = allTasks.filter((t) => t.approvalStatus === 'APPROVED' && !t.milestone?.isLockedAfterGate && (t.submission?.status || 'NOT_STARTED') === 'NOT_STARTED' && daysUntil(t.dueDate) != null && daysUntil(t.dueDate) >= 0 && daysUntil(t.dueDate) <= 7);
    upcoming.slice(0, 3).forEach((t) => steps.push({ tone: 'info', text: `"${t.title}" is due on ${formatDate(t.dueDate)}`, action: () => go('roadmap', t.id), cta: 'Open' }));
    const missing = [];
    for (let w = 1; w < currentWeek; w += 1) if (!weeklyLogs.some((l) => l.weekNo === w)) missing.push(w);
    if (missing.length) steps.push({ tone: 'warning', text: `Weekly log missing for week ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''}`, action: () => go('logs'), cta: 'Add log' });
    if (gateIdx !== -1 && !app.midSelfReviewAt && cert.midpointApproved === false) steps.push({ tone: 'info', text: 'Submit your midpoint self-review once the tasks up to the midpoint are done', action: () => go('reviews'), cta: 'Open' });
    if (cert.allTasksDone && !app.finalReportFileId && !app.finalReportNote) steps.push({ tone: 'info', text: 'All tasks are done. Submit your final report.', action: () => go('reviews'), cta: 'Submit' });
  }
  return (
    <div className="ivp-overview">
      <div className="ivp-stack">
        <div className="ivp-card">
          <div className="ivp-title" style={{ marginBottom: 10 }}>What to do next</div>
          {steps.length === 0 ? (
            <div className="ivp-muted ivp-small">{app.status === 'Completed' ? 'Your internship is complete. Download your certificate from the Certificate tab.' : 'You are all caught up. Keep working on your roadmap tasks.'}</div>
          ) : (
            <ul className="ivp-todo">
              {steps.map((s, i) => (
                <li key={i}>
                  <span className={`ivp-dot ivp-bg-${s.tone}`} />
                  <span style={{ flex: 1 }}>{s.text}</span>
                  <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={s.action}>{s.cta}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <CertChecklist cert={cert} app={app} />
      </div>
      <div className="ivp-stack">
        <div className="ivp-card">
          <div className="ivp-label">Faculty mentor</div>
          {app.mentor ? (
            <>
              <div className="ivp-strong">{personName(app.mentor)}</div>
              {app.mentor.email && <a className="ivp-small" href={`mailto:${app.mentor.email}`}>{app.mentor.email}</a>}
            </>
          ) : <div className="ivp-muted ivp-small">Not assigned yet</div>}
        </div>
        <div className="ivp-card">
          <div className="ivp-label">Company supervisor</div>
          {supervisor ? (
            <>
              <div className="ivp-strong">{supervisor.supervisorName}</div>
              <div className="ivp-small ivp-muted">{supervisor.supervisorDesignation || ''}</div>
              {supervisor.supervisorEmail && <a className="ivp-small" href={`mailto:${supervisor.supervisorEmail}`}>{supervisor.supervisorEmail}</a>}
            </>
          ) : <div className="ivp-muted ivp-small">Your mentor will invite your company supervisor.</div>}
        </div>
        <div className="ivp-card">
          <div className="ivp-label">Internship</div>
          <div className="ivp-small">{app.posting?.companyName}</div>
          <div className="ivp-small ivp-muted">{app.posting?.workMode}{app.posting?.location ? ` · ${app.posting.location}` : ''}</div>
          <div className="ivp-small ivp-muted">Accepted on {formatDate(app.startedAt)}</div>
        </div>
      </div>
    </div>
  );
}

function CertChecklist({ cert, app }) {
  const items = [
    ['All roadmap tasks done', cert.allTasksDone],
    ['Midpoint review approved', cert.midpointApproved],
    ['Company supervisor final sign-off', cert.supervisorSignedOff],
    ['Faculty mentor final evaluation', cert.rubricSubmitted],
    ['Placement cell audit approved', cert.auditApproved],
    ['Certificate issued', Boolean(app.certificateNumber)],
  ];
  return (
    <div className="ivp-card">
      <div className="ivp-title" style={{ marginBottom: 10 }}>Path to your certificate</div>
      <ul className="ivp-check">
        {items.map(([label, ok]) => (
          <li key={label} className={ok ? 'ok' : ''}>
            <span className="ivp-check-box">{ok ? <Icon name="check" size={12} /> : null}</span>{label}
          </li>
        ))}
      </ul>
      {app.auditStatus && app.auditStatus !== 'APPROVED' && app.auditNote && <div className="ivp-note ivp-note-warning" style={{ marginTop: 10 }}>Placement cell note: {app.auditNote}</div>}
    </div>
  );
}

function WeeklyLogsTab({ appId, logs, totalWeeks, currentWeek, startRef, editable, run, busy, reload }) {
  const [editWeek, setEditWeek] = useState(null);
  const [hours, setHours] = useState('');
  const [summary, setSummary] = useState('');
  const start = toDate(startRef);

  const begin = (w) => {
    const existing = logs.find((l) => l.weekNo === w);
    setEditWeek(w);
    setHours(existing ? String(Number(existing.hours)) : '');
    setSummary(existing?.summary || '');
  };

  const save = async () => {
    const h = Number(hours);
    if (hours === '' || !Number.isFinite(h) || h < 0 || h > 80) { run('x', async () => { throw new Error('Enter hours between 0 and 80.'); }); return; }
    if (summary.trim().length < 10) { run('x', async () => { throw new Error('Write a short summary of what you did this week.'); }); return; }
    const ok = await run('log', () => internshipV2Service.upsertWeeklyLog(appId, editWeek, { hours: h, summary: summary.trim() }), `Week ${editWeek} log saved.`);
    if (ok) { setEditWeek(null); reload(); }
  };

  const weeks = Array.from({ length: totalWeeks }, (_, i) => i + 1);
  const totalLogged = logs.reduce((s, l) => s + Number(l.hours || 0), 0);
  return (
    <div className="ivp-card">
      <div className="ivp-row-between" style={{ marginBottom: 12 }}>
        <div>
          <div className="ivp-title">Weekly logs</div>
          <div className="ivp-small ivp-muted">{logs.length} of {totalWeeks} weeks logged · {totalLogged} hours in total. A log is locked once your mentor adds a note.</div>
        </div>
      </div>
      <div className="ivp-weeks">
        {weeks.map((w) => {
          const log = logs.find((l) => l.weekNo === w);
          const from = start ? new Date(start.getTime() + (w - 1) * 7 * 86400000) : null;
          const to = from ? new Date(from.getTime() + 6 * 86400000) : null;
          const future = w > currentWeek;
          const isLocked = Boolean(log?.mentorNote);
          const state = log ? (isLocked ? 'Reviewed' : 'Saved') : future ? 'Upcoming' : w === currentWeek ? 'This week' : 'Missing';
          const tone = log ? (isLocked ? 'success' : 'info') : future ? 'muted' : w === currentWeek ? 'primary' : 'warning';
          return (
            <div key={w} className={`ivp-week ${w === currentWeek ? 'current' : ''}`}>
              <div className="ivp-week-head">
                <div>
                  <strong>Week {w}</strong>
                  {from && <span className="ivp-small ivp-muted"> · {formatDate(from)} – {formatDate(to)}</span>}
                </div>
                <div className="ivp-actions">
                  <Chip tone={tone}>{state}</Chip>
                  {editable && !isLocked && !future && editWeek !== w && (
                    <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={() => begin(w)}>{log ? 'Edit' : 'Add log'}</button>
                  )}
                </div>
              </div>
              {editWeek === w ? (
                <div className="ivp-week-form">
                  <label className="ivp-field" style={{ maxWidth: 160 }}>
                    <span className="ivp-label">Hours worked</span>
                    <input type="number" min={0} max={80} step={0.5} className="ivp-input" value={hours} onChange={(e) => setHours(e.target.value)} />
                  </label>
                  <label className="ivp-field">
                    <span className="ivp-label">What did you work on and learn?</span>
                    <textarea rows={3} className="ivp-input" value={summary} onChange={(e) => setSummary(e.target.value)} />
                  </label>
                  <div className="ivp-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" onClick={() => setEditWeek(null)}>Cancel</button>
                    <button type="button" className="ivp-btn ivp-btn-primary ivp-btn-sm" disabled={!!busy} onClick={save}>{busy === 'log' ? 'Saving…' : 'Save log'}</button>
                  </div>
                </div>
              ) : log ? (
                <div className="ivp-small">
                  <span className="ivp-strong">{Number(log.hours)}h</span> · <span className="ivp-pre">{log.summary}</span>
                  {log.mentorNote && <div className="ivp-mentor-note">Mentor: {log.mentorNote}</div>}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReviewsTab({ app, gateIdx, gateReady, cert, inProgress, run, busy, reload }) {
  const [achievements, setAchievements] = useState('');
  const [challenges, setChallenges] = useState('');
  const [nextPlan, setNextPlan] = useState('');
  const [reportFile, setReportFile] = useState(null);
  const [reportNote, setReportNote] = useState(app.finalReportNote || '');

  const submitMid = async () => {
    if (achievements.trim().length < 10 || nextPlan.trim().length < 10) {
      run('x', async () => { throw new Error('Please fill in your achievements and your plan for the second half.'); });
      return;
    }
    const review = [
      `Achievements: ${achievements.trim()}`,
      challenges.trim() ? `Challenges: ${challenges.trim()}` : '',
      `Plan for second half: ${nextPlan.trim()}`,
    ].filter(Boolean).join('\n\n');
    const ok = await run('mid', () => internshipV2Service.submitMidSelfReview(app.id, review), 'Midpoint self-review submitted.');
    if (ok) reload();
  };

  const submitReport = async () => {
    if (!reportFile && !app.finalReportFileId && !reportNote.trim()) {
      run('x', async () => { throw new Error('Attach your report file or add a link / summary.'); });
      return;
    }
    const ok = await run('report', async () => {
      let fileId = app.finalReportFileId || undefined;
      if (reportFile) {
        const up = await filesService.uploadFile(reportFile, 'internship');
        fileId = up?.id;
      }
      await internshipV2Service.submitFinalReport(app.id, { fileId, note: reportNote.trim() || undefined });
    }, 'Final report submitted.');
    if (ok) { setReportFile(null); reload(); }
  };

  const reportSubmitted = Boolean(app.finalReportFileId || app.finalReportNote);

  return (
    <div className="ivp-two-col">
      <div className="ivp-card">
        <div className="ivp-row-between">
          <div className="ivp-title">Midpoint review</div>
          {gateIdx === -1 ? <Chip>Not required</Chip> : <StatusChip map={GATE_STATUS} value={app.midGateStatus || 'PENDING'} />}
        </div>
        {gateIdx === -1 ? (
          <p className="ivp-muted ivp-small">This internship has no midpoint review.</p>
        ) : (
          <>
            {app.midGateNote && <div className={`ivp-note ${app.midGateStatus === 'APPROVED' ? '' : 'ivp-note-warning'}`} style={{ marginTop: 10 }}>Mentor note: {app.midGateNote}</div>}
            {app.supervisorMidAt && (
              <div className="ivp-card ivp-flat" style={{ marginTop: 10 }}>
                <div className="ivp-label">Company supervisor's midpoint feedback</div>
                <div className="ivp-small">Rating: <strong>{app.supervisorMidRating}/5</strong></div>
                {app.supervisorMidReview && <div className="ivp-small ivp-pre">{app.supervisorMidReview}</div>}
              </div>
            )}
            {app.midSelfReviewAt ? (
              <div className="ivp-card ivp-flat" style={{ marginTop: 10 }}>
                <div className="ivp-label">Your self-review · {formatDate(app.midSelfReviewAt)}</div>
                <div className="ivp-small ivp-pre">{app.midSelfReview}</div>
              </div>
            ) : !gateReady ? (
              <div className="ivp-note" style={{ marginTop: 10 }}><Icon name="lock" size={14} /> Finish every task up to the midpoint milestone to unlock your self-review.</div>
            ) : inProgress ? (
              <div style={{ marginTop: 10 }}>
                <label className="ivp-field"><span className="ivp-label">What have you achieved so far?</span><textarea rows={3} className="ivp-input" value={achievements} onChange={(e) => setAchievements(e.target.value)} /></label>
                <label className="ivp-field"><span className="ivp-label">What challenges did you face? (optional)</span><textarea rows={2} className="ivp-input" value={challenges} onChange={(e) => setChallenges(e.target.value)} /></label>
                <label className="ivp-field"><span className="ivp-label">What is your plan for the second half?</span><textarea rows={3} className="ivp-input" value={nextPlan} onChange={(e) => setNextPlan(e.target.value)} /></label>
                <div className="ivp-actions" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="ivp-btn ivp-btn-primary" disabled={!!busy} onClick={submitMid}>{busy === 'mid' ? 'Submitting…' : 'Submit self-review'}</button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="ivp-card">
        <div className="ivp-row-between">
          <div className="ivp-title">Final report</div>
          {reportSubmitted ? <Chip tone="success">Submitted</Chip> : <Chip>Not submitted</Chip>}
        </div>
        {!cert.allTasksDone && !reportSubmitted ? (
          <div className="ivp-note" style={{ marginTop: 10 }}><Icon name="lock" size={14} /> Complete all roadmap tasks to submit your final report.</div>
        ) : (
          <div style={{ marginTop: 10 }}>
            {app.finalReportFileId && (
              <button type="button" className="ivp-btn ivp-btn-ghost ivp-btn-sm" style={{ marginBottom: 10 }} onClick={() => filesService.downloadFile(app.finalReportFileId, 'final-report').catch(() => {})}>Download submitted report</button>
            )}
            {inProgress ? (
              <>
                <label className="ivp-field">
                  <span className="ivp-label"><Icon name="upload" size={13} /> Report file (PDF or Word)</span>
                  <input type="file" accept=".pdf,.doc,.docx" className="ivp-input" onChange={(e) => setReportFile(e.target.files?.[0] || null)} />
                </label>
                <label className="ivp-field">
                  <span className="ivp-label">Summary or link</span>
                  <textarea rows={4} className="ivp-input" placeholder="Short summary, or a link to your report / repository" value={reportNote} onChange={(e) => setReportNote(e.target.value)} />
                </label>
                <div className="ivp-actions" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="ivp-btn ivp-btn-primary" disabled={!!busy} onClick={submitReport}>{busy === 'report' ? 'Submitting…' : reportSubmitted ? 'Update report' : 'Submit final report'}</button>
                </div>
              </>
            ) : app.finalReportNote ? <div className="ivp-small ivp-pre">{app.finalReportNote}</div> : null}
          </div>
        )}

        {(app.rubricSubmittedAt || app.finalGrade) && (
          <div className="ivp-card ivp-flat" style={{ marginTop: 14 }}>
            <div className="ivp-label">Final evaluation</div>
            <div className="ivp-stat-value">{app.finalGrade || '—'}{app.finalScore != null ? ` · ${app.finalScore}%` : ''}</div>
            {app.mentorRemarks && <div className="ivp-small ivp-pre">{app.mentorRemarks}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

function CertificateTab({ app, cert, code, onDownload, busy, notify }) {
  if (!app.certificateNumber) {
    return (
      <div className="ivp-two-col">
        <Empty icon="award" title="Certificate not issued yet" text="Your certificate is issued once every step below is complete." />
        <CertChecklist cert={cert} app={app} />
      </div>
    );
  }
  const revoked = Boolean(app.certificateRevokedAt);
  const verifyUrl = code ? appUrl(`/unilms/verify-certificate?code=${encodeURIComponent(code)}`) : null;
  return (
    <div className={`ivp-card ivp-cert ${revoked ? 'revoked' : ''}`}>
      <div className="ivp-cert-icon"><Icon name="award" size={30} /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="ivp-title-lg">{revoked ? 'Certificate revoked' : 'Internship completion certificate'}</div>
        {revoked && <div className="ivp-danger-text ivp-small">Revoked on {formatDate(app.certificateRevokedAt)}{app.certificateRevokedReason ? ` · ${app.certificateRevokedReason}` : ''}</div>}
        <div className="ivp-detail-grid" style={{ marginTop: 12 }}>
          <div><div className="ivp-label">Certificate no.</div><div className="ivp-strong">{app.certificateNumber}</div></div>
          <div><div className="ivp-label">Issued on</div><div>{formatDate(app.certificateIssuedAt)}</div></div>
          <div><div className="ivp-label">Grade</div><div>{app.finalGrade || '—'}{app.finalScore != null ? ` (${app.finalScore}%)` : ''}</div></div>
          <div><div className="ivp-label">Credits</div><div>{app.creditsEarned ?? '—'}</div></div>
          {code && <div><div className="ivp-label">Verification code</div><div className="ivp-strong ivp-mono">{code}</div></div>}
        </div>
        {!revoked && (
          <div className="ivp-actions" style={{ marginTop: 16 }}>
            <button type="button" className="ivp-btn ivp-btn-primary" disabled={!!busy} onClick={onDownload}>{busy === 'cert' ? 'Opening…' : 'View & print certificate'}</button>
            {verifyUrl && <a className="ivp-btn ivp-btn-ghost" href={verifyUrl} target="_blank" rel="noopener noreferrer">Open verification page</a>}
            {verifyUrl && (
              <button
                type="button"
                className="ivp-btn ivp-btn-ghost"
                onClick={() => {
                  if (navigator.clipboard) navigator.clipboard.writeText(verifyUrl).then(() => notify('success', 'Verification link copied.')).catch(() => notify('error', 'Could not copy the link.'));
                }}
              >
                Copy verification link
              </button>
            )}
          </div>
        )}
        {!revoked && <div className="ivp-small ivp-muted" style={{ marginTop: 8 }}>Use your browser's Print → Save as PDF to keep a PDF copy. Employers can check the certificate with the verification link or the QR code on it.</div>}
      </div>
    </div>
  );
}


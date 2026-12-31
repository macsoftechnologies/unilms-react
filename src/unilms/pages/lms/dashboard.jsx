import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTenant } from '../../context/TenantContext';
import lmsStudentService from '../../services/lmsStudent.service';
import { lmsService } from '../../services/lms.service';
import { formatDate } from '../../utils/date';
import apiClient from '../../services/api';
import './student-home.css';

const LmsDashboard = () => {
  const { tenant } = useTenant();
  const isLmsEnabled = Boolean(tenant?.lmsEnabled);
  const [dashboardData, setDashboardData] = useState(() => lmsStudentService.getCachedDashboardData());
  const [extraData, setExtraData] = useState({ timetable: null, assignments: [], attendance: null, courses: [] });
  const [loading, setLoading] = useState(() => !lmsStudentService.getCachedDashboardData());

  useEffect(() => {
    let isMounted = true;
    const fetchDashboard = async () => {
      try {
        const [ovRes, ttRes, asgnRes, attRes, crsRes] = await Promise.allSettled([
          lmsStudentService.getDashboardData(),
          lmsStudentService.getTimetable(),
          lmsStudentService.getAssignments(),
          lmsStudentService.getAttendance(),
          isLmsEnabled ? lmsService.getCourses() : Promise.resolve([]),
        ]);
        if (!isMounted) return;
        if (ovRes.status === 'fulfilled' && ovRes.value) setDashboardData(ovRes.value);
        setExtraData({
          timetable: ttRes.status === 'fulfilled' ? ttRes.value : null,
          assignments: asgnRes.status === 'fulfilled'
            ? (Array.isArray(asgnRes.value)
                ? asgnRes.value
                : (asgnRes.value?.assignments || asgnRes.value?.data?.assignments || asgnRes.value?.data || []))
            : [],
          attendance: attRes.status === 'fulfilled' ? attRes.value : null,
          courses: crsRes.status === 'fulfilled' ? (Array.isArray(crsRes.value?.data) ? crsRes.value.data : (Array.isArray(crsRes.value) ? crsRes.value : [])) : [],
        });
      } catch (err) {
        console.warn('Failed to load live student data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchDashboard();
    return () => { isMounted = false; };
  }, []);

  const student = dashboardData?.student || {};
  const metrics = dashboardData?.metrics || {};
  const recentAttendance = Array.isArray(dashboardData?.recentAttendance) ? dashboardData.recentAttendance : [];
  const feeInvoices = Array.isArray(dashboardData?.feeInvoices) ? dashboardData.feeInvoices : [];
  const attendance = extraData.attendance || dashboardData?.attendance || {};
  const feeSummary = dashboardData?.fees?.summary || {};
  const todayDayName = new Date().toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' }).toLowerCase();
  const todayDayShort = todayDayName.slice(0, 3);
  const ttSlots = Array.isArray(extraData.timetable?.slots) ? extraData.timetable.slots : [];
  const ttPeriods = Array.isArray(extraData.timetable?.periods) ? extraData.timetable.periods : [];
  const todayClasses = ttSlots.length > 0
    ? ttSlots
        .filter((s) => {
          const d = String(s.dayOfWeek || s.day || '').trim().toLowerCase();
          return d === todayDayName || d === todayDayShort || d.startsWith(todayDayShort);
        })
        .sort((a, b) => Number(a.periodNumber || 0) - Number(b.periodNumber || 0))
        .map((s) => {
          const p = ttPeriods.find((pr) => pr.id === s.periodId || pr.id === s.period?.id || Number(pr.periodNumber) === Number(s.periodNumber || s.period?.periodNumber));
          const resolvedTime = s.periodTime
            || (s.period?.startTime && s.period?.endTime ? `${s.period.startTime} - ${s.period.endTime}` : '')
            || (s.startTime && s.endTime ? `${s.startTime} - ${s.endTime}` : '')
            || (p?.startTime && p?.endTime ? `${p.startTime} - ${p.endTime}` : '')
            || s.time
            || '—';
          const parts = String(resolvedTime).split(/\s*-\s*/);
          return {
            subject: s.subjectName || s.subject?.name || 'Class Session',
            time: resolvedTime,
            startTime: s.startTime || s.period?.startTime || p?.startTime || parts[0] || '—',
            endTime: s.endTime || s.period?.endTime || p?.endTime || parts[1] || '—',
            period: s.periodNumber || s.period?.periodNumber || p?.periodNumber || '',
            room: s.roomName || s.room || s.lectureHall?.name || 'Campus Room',
            faculty: s.facultyName || (s.staff ? `${s.staff.firstName} ${s.staff.lastName || ''}`.trim() : ''),
          };
        })
    : (Array.isArray(dashboardData?.timetable?.today) ? dashboardData.timetable.today : []);
  const computedBilled = feeInvoices.reduce((sum, inv) => sum + Number(inv.totalAmount ?? inv.amount ?? 0), 0);
  const totalBilled = feeSummary.totalBilled !== undefined ? feeSummary.totalBilled : (computedBilled || feeSummary.totalFees || 0);
  const balanceDue = feeSummary.totalBalance !== undefined ? feeSummary.totalBalance : (metrics.feePending ?? 0);
  const assessmentsList = extraData.assignments.length > 0 ? extraData.assignments : (Array.isArray(dashboardData?.assessments?.list) ? dashboardData.assessments.list : []);
  const activeCieCount = assessmentsList.filter((a) => !a.submitted && !a.isCompleted).length || dashboardData?.assessments?.activeCount || 0;
  const videoCourses = extraData.courses.length > 0 ? extraData.courses : (Array.isArray(dashboardData?.courses) ? dashboardData.courses : []);

  const studentName = student.name || localStorage.getItem('org_user_name') || 'Student';
  const programName = student.program || '—';
  const cohortName = student.cohort || 'General Section';
  const sectionName = student.section && student.section !== 'Not set' ? student.section : '';
  const rollNo = student.rollNumber || '';
  const totalAttendanceSessions = attendance?.summary?.totalSessions ?? attendance?.totalSessions ?? recentAttendance.length ?? 0;
  const attendanceRate = attendance?.summary?.attendanceRate ?? attendance.attendanceRate ?? attendance.attendancePercentage ?? metrics.attendancePct ?? 0;
  const todayFormatted = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' });

  /* ---------- Student home (UI only, 31/12/2026) ---------- */
  const [notes, setNotes] = useState([]);
  const [slide, setSlide] = useState(0);
  const [hidden, setHidden] = useState(() => { try { return JSON.parse(localStorage.getItem('stu_home_hidden') || '[]'); } catch { return []; } });
  useEffect(() => {
    let alive = true;
    apiClient.get('/notifications').then((res) => {
      if (!alive) return;
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setNotes(list);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const hour = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = String(studentName).split(' ')[0];
  const todayDdMm = formatDate(new Date());
  const attPct = Math.round(Number(attendanceRate) || 0);
  const attTone = attPct >= 75 ? 'good' : attPct >= 65 ? 'warn' : 'bad';
  const dueAmount = Number(balanceDue) || 0;
  const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

  const pending = assessmentsList.filter((a) => !a.submitted && !a.isCompleted && String(a.submissionStatus || 'PENDING').toUpperCase() === 'PENDING');
  const dayMs = 86400000;
  const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
  const daysLeft = (d) => (d ? Math.floor((new Date(d).setHours(0, 0, 0, 0) - startToday.getTime()) / dayMs) : null);
  const dueSoon = pending
    .map((a) => ({ ...a, _left: daysLeft(a.dueDate) }))
    .sort((a, b) => (a._left ?? 999) - (b._left ?? 999))
    .slice(0, 5);
  const dueToday = dueSoon.filter((a) => a._left === 0).length;
  const overdue = dueSoon.filter((a) => a._left !== null && a._left < 0).length;

  const nowMin = (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); })();
  const toMin = (t) => { const m = String(t || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i); if (!m) return null; let h = Number(m[1]); if (m[3]) { const pm = m[3].toUpperCase() === 'PM'; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; } return h * 60 + Number(m[2]); };
  const classesToday = todayClasses.map((c) => {
    const st = toMin(c.startTime); const en = toMin(c.endTime);
    const state = st !== null && en !== null ? (nowMin >= st && nowMin < en ? 'now' : nowMin < st ? 'later' : 'done') : 'later';
    return { ...c, state };
  });
  const nextIdx = classesToday.findIndex((c) => c.state === 'later');

  const streak = (() => {
    let n = 0;
    for (const r of recentAttendance) {
      const st = String(r.status || r.attendanceStatus || '').toUpperCase();
      if (st.startsWith('P')) n += 1; else break;
    }
    return n;
  })();

  const importantTypes = ['warning', 'danger', 'academic', 'lms', 'success'];
  const weekAgo = Date.now() - 7 * dayMs;
  const slides = notes.filter((n) => !hidden.includes(n.id) && (importantTypes.includes(n.type) || (!n.isRead && new Date(n.createdAt).getTime() > weekAgo))).slice(0, 3);
  useEffect(() => {
    if (slides.length < 2) return undefined;
    const t = setInterval(() => setSlide((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [slides.length]);
  const hideSlide = (id) => {
    const next = [...hidden, id];
    setHidden(next);
    try { localStorage.setItem('stu_home_hidden', JSON.stringify(next.slice(-50))); } catch { /* ignore */ }
    setSlide(0);
  };
  const unread = notes.filter((n) => !n.isRead).length;
  const NOTE_LOOK = {
    warning: ['fa-triangle-exclamation', 'var(--c-warning-fg)', 'var(--c-warning-bg)'],
    danger: ['fa-circle-exclamation', 'var(--c-danger-fg)', 'var(--c-danger-bg)'],
    academic: ['fa-graduation-cap', 'var(--m-exams)', 'var(--m-exams-bg)'],
    lms: ['fa-book-open', 'var(--m-lms)', 'var(--m-lms-bg)'],
    success: ['fa-circle-check', 'var(--c-success-fg)', 'var(--c-success-bg)'],
    info: ['fa-circle-info', 'var(--c-info-fg)', 'var(--c-info-bg)'],
  };
  const ago = (v) => { const t = new Date(v).getTime(); if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); if (m < 60) return `${Math.max(1, m)} min ago`; const h = Math.round(m / 60); if (h < 24) return `${h} hr ago`; return formatDate(v); };
  const isToday = (v) => { const d = new Date(v); return d.toDateString() === new Date().toDateString(); };

  const alerts = [];
  if (totalAttendanceSessions > 0 && attPct < 75) alerts.push({ tone: 'bad', icon: 'fa-user-clock', text: `Your attendance is ${attPct}%. Attend more classes to stay above the limit.`, to: '/unilms/lms/attendance', cta: 'View attendance' });
  if (dueAmount > 0) alerts.push({ tone: 'warn', icon: 'fa-indian-rupee-sign', text: `Fee of ${inr(dueAmount)} is pending.`, to: '/unilms/lms/fees', cta: 'Pay now' });
  if (overdue > 0) alerts.push({ tone: 'bad', icon: 'fa-hourglass-end', text: `${overdue} assignment${overdue > 1 ? 's are' : ' is'} overdue.`, to: '/unilms/lms/assessments', cta: 'Open' });
  else if (dueToday > 0) alerts.push({ tone: 'warn', icon: 'fa-hourglass-half', text: `${dueToday} assignment${dueToday > 1 ? 's are' : ' is'} due today.`, to: '/unilms/lms/assessments', cta: 'Submit' });

  const upcoming = pending.filter((a) => a.dueDate && daysLeft(a.dueDate) >= 0 && daysLeft(a.dueDate) <= 14)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 4);

  const quick = [
    ['fa-indian-rupee-sign', 'Pay fees', '/unilms/lms/fees', 'fees'],
    ['fa-plane-departure', 'Apply leave', '/unilms/lms/portal/leaves', 'attendance'],
    ['fa-file-signature', 'Certificates', '/unilms/lms/portal/certificate_requests', 'students'],
    ['fa-award', 'Grade card', '/unilms/lms/portal/grade_card', 'exams'],
    ['fa-headset', 'Complaints', '/unilms/lms/portal/complaints', 'comms'],
    ['fa-book', 'Library', '/unilms/lms/portal/library', 'library'],
    ['fa-bus', 'Transport', '/unilms/lms/portal/transport', 'transport'],
    ['fa-bed', 'Hostel', '/unilms/lms/portal/hostel', 'hostel'],
  ];
  const tone = (t) => ({ good: ['var(--c-success-fg)', 'var(--c-success-bg)'], warn: ['var(--c-warning-fg)', 'var(--c-warning-bg)'], bad: ['var(--c-danger-fg)', 'var(--c-danger-bg)'] }[t]);
  const sq = (m) => ({ '--sq-fg': `var(--m-${m})`, '--sq-bg': `var(--m-${m}-bg)` });
  const Skel = ({ h = 14, w = '100%' }) => <div className="ui-shimmer" style={{ height: h, width: w, marginBottom: 8 }} />;

  return (
    <div className="sh">
      {slides.length > 0 && (
        <section className="sh-banner ui-rise" aria-label="Announcements">
          {slides.map((n, i) => {
            const [ic, fg, bg] = NOTE_LOOK[n.type] || NOTE_LOOK.info;
            return (
              <div key={n.id || i} className={`sh-slide ${i === slide ? 'is-on' : ''}`} style={{ '--sl-fg': fg, '--sl-bg': bg }} aria-hidden={i !== slide}>
                <span className="ui-icon-sq" style={{ '--sq-fg': fg, '--sq-bg': '#fff' }}><i className={`fa-solid ${ic}`} aria-hidden="true" /></span>
                <div className="sh-slide-text">
                  <strong>{n.title || 'Announcement'}</strong>
                  {n.message && <span>{n.message}</span>}
                </div>
                <button type="button" className="sh-x" onClick={() => hideSlide(n.id)} aria-label="Dismiss announcement"><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
              </div>
            );
          })}
          {slides.length > 1 && (
            <div className="sh-dots">
              {slides.map((n, i) => <button key={n.id || i} type="button" className={i === slide ? 'is-on' : ''} onClick={() => setSlide(i)} aria-label={`Show announcement ${i + 1}`} />)}
            </div>
          )}
        </section>
      )}

      <header className="sh-greet ui-rise" style={{ animationDelay: '60ms' }}>
        <div className="sh-avatar" aria-hidden="true">{String(studentName).trim().charAt(0).toUpperCase() || 'S'}</div>
        <div className="sh-greet-text">
          <h1>{greet}, {firstName}</h1>
          <div className="sh-meta">
            {rollNo && <span className="sh-chip"><i className="fa-solid fa-id-card" aria-hidden="true" /> {rollNo}</span>}
            <span className="sh-chip"><i className="fa-solid fa-graduation-cap" aria-hidden="true" /> {programName}{sectionName ? ` · ${sectionName}` : ''}</span>
            <span className="sh-chip"><i className="fa-regular fa-calendar" aria-hidden="true" /> {todayDdMm}</span>
            {streak >= 3 && <span className="sh-chip sh-chip--good"><i className="fa-solid fa-fire" aria-hidden="true" /> {streak} days present in a row</span>}
          </div>
        </div>
      </header>

      {alerts.length > 0 && (
        <section className="sh-alerts" aria-label="Needs your attention">
          {alerts.map((a, i) => {
            const [fg, bg] = tone(a.tone);
            return (
              <div key={i} className="sh-alert ui-rise" style={{ '--al-fg': fg, '--al-bg': bg, animationDelay: `${100 + i * 60}ms` }}>
                <i className={`fa-solid ${a.icon}`} aria-hidden="true" />
                <span>{a.text}</span>
                <Link to={a.to} className="sh-alert-btn">{a.cta}</Link>
              </div>
            );
          })}
        </section>
      )}

      <section className="sh-cards">
        <Link to="/unilms/lms/attendance" className="sh-card ui-rise" style={{ animationDelay: '120ms' }}>
          <div className={`sh-ring sh-ring--${attTone}`} style={{ '--pct': attPct }}><span>{loading ? '…' : `${attPct}%`}</span></div>
          <div><div className="sh-card-label">Attendance</div><div className="sh-card-sub">{totalAttendanceSessions} {Number(totalAttendanceSessions) === 1 ? 'class' : 'classes'} recorded</div></div>
        </Link>
        <Link to="/unilms/lms/fees" className="sh-card ui-rise" style={{ animationDelay: '180ms' }}>
          <span className="ui-icon-sq ui-icon-sq--lg" style={sq('fees')}><i className="fa-solid fa-indian-rupee-sign" aria-hidden="true" /></span>
          <div><div className="sh-card-value">{loading ? '…' : inr(dueAmount)}</div><div className="sh-card-sub">{dueAmount > 0 ? 'Fees due · Pay now' : (Number(totalBilled) > 0 ? `All paid of ${inr(totalBilled)}` : 'No fees due')}</div></div>
        </Link>
        <Link to="/unilms/lms/assessments" className="sh-card ui-rise" style={{ animationDelay: '240ms' }}>
          <span className="ui-icon-sq ui-icon-sq--lg" style={sq('exams')}><i className="fa-solid fa-list-check" aria-hidden="true" /></span>
          <div><div className="sh-card-value">{loading ? '…' : activeCieCount}</div><div className="sh-card-sub">Pending assignments and quizzes</div></div>
        </Link>
        <Link to="/unilms/lms/timetable" className="sh-card ui-rise" style={{ animationDelay: '300ms' }}>
          <span className="ui-icon-sq ui-icon-sq--lg" style={sq('academics')}><i className="fa-solid fa-calendar-day" aria-hidden="true" /></span>
          <div><div className="sh-card-value">{loading ? '…' : classesToday.length}</div><div className="sh-card-sub">Classes today</div></div>
        </Link>
      </section>

      <div className="sh-grid">
        <div className="sh-main">
          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('academics')}><i className="fa-solid fa-clock" aria-hidden="true" /></span> Today's classes</h2><Link to="/unilms/lms/timetable">Full timetable</Link></div>
            {loading ? <><Skel h={44} /><Skel h={44} /></> : classesToday.length === 0 ? (
              <div className="sh-empty"><i className="fa-solid fa-mug-hot" aria-hidden="true" /><span>No classes today. Enjoy the break!</span></div>
            ) : (
              <ol className="sh-timeline">
                {classesToday.map((c, i) => (
                  <li key={i} className={`sh-tl sh-tl--${c.state} ${i === nextIdx ? 'is-next' : ''}`}>
                    <div className="sh-tl-time">{c.startTime}<small>{c.endTime}</small></div>
                    <div className="sh-tl-dot" aria-hidden="true" />
                    <div className="sh-tl-body">
                      <strong>{c.subject}</strong>
                      <span>{[c.period ? `Period ${c.period}` : '', c.room, c.faculty].filter(Boolean).join(' · ')}</span>
                    </div>
                    {c.state === 'now' && <span className="sh-badge sh-badge--now">Now</span>}
                    {i === nextIdx && c.state !== 'now' && <span className="sh-badge">Up next</span>}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('exams')}><i className="fa-solid fa-hourglass-half" aria-hidden="true" /></span> Due soon</h2><Link to="/unilms/lms/assessments">View all</Link></div>
            {loading ? <><Skel h={40} /><Skel h={40} /></> : dueSoon.length === 0 ? (
              <div className="sh-empty"><i className="fa-solid fa-circle-check" aria-hidden="true" /><span>Nothing pending. You're all caught up!</span></div>
            ) : (
              <ul className="sh-list">
                {dueSoon.map((a, i) => {
                  const left = a._left;
                  const chip = left === null ? ['No due date', 'neutral'] : left < 0 ? ['Overdue', 'bad'] : left === 0 ? ['Due today', 'warn'] : left <= 3 ? [`Due in ${left} day${left > 1 ? 's' : ''}`, 'warn'] : [`Due ${formatDate(a.dueDate)}`, 'info'];
                  return (
                    <li key={a.id || i}>
                      <span className="ui-icon-sq ui-icon-sq--sm" style={sq('exams')}><i className="fa-solid fa-file-pen" aria-hidden="true" /></span>
                      <div className="sh-list-text"><strong>{a.title}</strong><span>{a.courseName}</span></div>
                      <span className={`sh-pill sh-pill--${chip[1]}`}>{chip[0]}</span>
                      <Link to="/unilms/lms/assessments" className="sh-mini-btn">Open</Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {isLmsEnabled && videoCourses.length > 0 && (
            <section className="sh-panel">
              <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('lms')}><i className="fa-solid fa-laptop" aria-hidden="true" /></span> Continue learning</h2><Link to="/unilms/lms/learn">All courses</Link></div>
              <div className="sh-courses">
                {videoCourses.slice(0, 3).map((c, i) => {
                  const prog = Math.round(Number(c.progress ?? c.progressPercent ?? c.completion ?? 0));
                  return (
                    <Link key={c.id || i} to="/unilms/lms/learn" className="sh-course">
                      <strong>{c.title || c.name || 'Course'}</strong>
                      <div className="sh-bar"><span style={{ width: `${Math.min(100, prog)}%` }} /></div>
                      <small>{prog}% complete · Resume</small>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('dashboard')}><i className="fa-solid fa-bolt" aria-hidden="true" /></span> Quick actions</h2></div>
            <div className="sh-quick">
              {quick.map(([ic, label, to, m]) => (
                <Link key={label} to={to} className="sh-q">
                  <span className="ui-icon-sq" style={sq(m)}><i className={`fa-solid ${ic}`} aria-hidden="true" /></span>
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          </section>
        </div>

        <aside className="sh-side">
          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('comms')}><i className="fa-solid fa-bell" aria-hidden="true" /></span> Notifications {unread > 0 && <span className="sh-count">{unread}</span>}</h2></div>
            {notes.length === 0 ? (
              <div className="sh-empty"><i className="fa-regular fa-bell" aria-hidden="true" /><span>No notifications yet.</span></div>
            ) : (
              <>
                {[['Today', notes.filter((n) => isToday(n.createdAt))], ['Earlier', notes.filter((n) => !isToday(n.createdAt))]].map(([label, list]) => list.length > 0 && (
                  <div key={label}>
                    <div className="sh-group">{label}</div>
                    <ul className="sh-notes">
                      {list.slice(0, label === 'Today' ? 5 : 4).map((n, i) => {
                        const [ic, fg, bg] = NOTE_LOOK[n.type] || NOTE_LOOK.info;
                        return (
                          <li key={n.id || i} className={n.isRead ? '' : 'is-unread'}>
                            <span className="ui-icon-sq ui-icon-sq--sm" style={{ '--sq-fg': fg, '--sq-bg': bg }}><i className={`fa-solid ${ic}`} aria-hidden="true" /></span>
                            <div><strong>{n.title}</strong>{n.message && <span>{n.message}</span>}<small>{ago(n.createdAt)}</small></div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </>
            )}
          </section>

          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('attendance')}><i className="fa-regular fa-calendar" aria-hidden="true" /></span> Upcoming</h2></div>
            {upcoming.length === 0 ? (
              <div className="sh-empty"><i className="fa-regular fa-calendar-check" aria-hidden="true" /><span>No due dates in the next 2 weeks.</span></div>
            ) : (
              <ul className="sh-upcoming">
                {upcoming.map((a, i) => {
                  const d = new Date(a.dueDate);
                  return (
                    <li key={a.id || i}>
                      <div className="sh-date"><b>{String(d.getDate()).padStart(2, '0')}</b><small>{d.toLocaleDateString('en-IN', { month: 'short' })}</small></div>
                      <div><strong>{a.title}</strong><span>{a.courseName}</span></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>


          <section className="sh-panel sh-career">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('career')}><i className="fa-solid fa-briefcase" aria-hidden="true" /></span> Career corner</h2></div>
            <div className="sh-career-links">
              {isLmsEnabled && <Link to="/unilms/lms/career/interview"><i className="fa-solid fa-comments" aria-hidden="true" /> Interview practice</Link>}
              <Link to="/unilms/lms/placements"><i className="fa-solid fa-building" aria-hidden="true" /> Placement drives</Link>
              <Link to="/unilms/lms/internships/v2"><i className="fa-solid fa-user-tie" aria-hidden="true" /> My internships</Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};

export default LmsDashboard;

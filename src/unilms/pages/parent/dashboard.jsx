import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader } from '../../components';
import { parentService } from '../../services/parent.service';
import { getCurrentAcademicYear, formatDate } from '../../utils/date';
import apiClient from '../../services/api';
import '../lms/student-home.css';
import './parent-home.css';

const ParentDashboard = () => {
  const [children, setChildren] = useState([]);
  const [activeChildId, setActiveChildId] = useState('');
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPolling, setIsPolling] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  const pollTimerRef = useRef(null);

  // Load Parent's Registered Wards
  useEffect(() => {
    let isMounted = true;
    const loadChildren = async () => {
      try {
        const res = await parentService.getChildren();
        const wardList = Array.isArray(res) ? res : (res?.data || []);
        if (isMounted) {
          if (wardList.length > 0) {
            setChildren(wardList);
            const savedId = localStorage.getItem('unilms_parent_active_child');
            const matched = savedId && wardList.find((w) => (w.student?.id || w.studentId) === savedId);
            const firstId = matched ? savedId : (wardList[0].student?.id || wardList[0].studentId);
            setActiveChildId(firstId);
          } else {
            setLoading(false);
          }
        }
      } catch (err) {
        console.error('Failed to load parent wards:', err);
        if (isMounted) setLoading(false);
      }
    };
    loadChildren();
    return () => { isMounted = false; };
  }, []);

  // Fetch Ward Overview Data
  const fetchOverview = useCallback(async (silent = false) => {
    if (!activeChildId) return;
    if (!silent) setLoading(true);
    else setIsPolling(true);

    try {
      const data = await parentService.getStudentOverview(activeChildId);
      setOverview(data);
      setLastSynced(new Date());
    } catch (err) {
      console.error('Failed to load child overview:', err);
    } finally {
      setLoading(false);
      setIsPolling(false);
    }
  }, [activeChildId]);

  useEffect(() => {
    fetchOverview(false);

    // 30-Second Smart Background Polling
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(() => {
      if (!document.hidden) fetchOverview(true);
    }, 30000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [fetchOverview]);

  const student = overview?.student;
  const metrics = overview?.metrics || {};
  const marks = useMemo(() => {
    const examList = overview?.recentMarks || [];
    const internalList = (overview?.internalMarks || []).map((im) => ({
      id: im.id,
      marksObtained: im.score,
      maxMarks: im.assessment?.maxMarks || 100,
      grade: im.assessment?.examType || 'CIE',
      schedule: {
        subject: im.assessment?.subject,
        exam: { title: im.assessment?.name || 'Internal Assessment' },
      },
    }));
    return examList.length > 0 ? [...examList, ...internalList] : internalList;
  }, [overview]);
  const remarks = overview?.remarks || [];
  const invoices = overview?.feeInvoices || [];
  const attendance = overview?.recentAttendance || [];

  /* ---------- Parent home (UI only, 31/12/2026) ---------- */
  const [notes, setNotes] = useState([]);
  useEffect(() => {
    let alive = true;
    apiClient.get('/notifications').then((res) => {
      if (!alive) return;
      setNotes(Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const threshold = metrics.attendanceThresholdPct || 75;
  const attKnown = metrics.attendancePct !== null && metrics.attendancePct !== undefined;
  const attPct = attKnown ? Math.round(Number(metrics.attendancePct)) : 0;
  const attTone = !attKnown ? 'good' : attPct >= threshold ? 'good' : attPct >= threshold - 10 ? 'warn' : 'bad';
  const feeDue = Number(metrics.feePending || 0);
  const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const firstName = String(student?.name || '').split(' ')[0];
  const hour = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const syncedAgo = lastSynced ? Math.max(0, Math.round((Date.now() - lastSynced.getTime()) / 60000)) : null;
  const sq = (m) => ({ '--sq-fg': `var(--m-${m})`, '--sq-bg': `var(--m-${m}-bg)` });
  const recentMarks = marks.slice(0, 6);
  const alerts = [];
  if (attKnown && attPct < threshold) alerts.push({ tone: 'bad', icon: 'fa-user-clock', text: `${firstName || 'Your child'}'s attendance is ${attPct}%, below the required ${threshold}%.`, to: '/unilms/parent/attendance', cta: 'View attendance' });
  if (feeDue > 0) alerts.push({ tone: 'warn', icon: 'fa-indian-rupee-sign', text: `Fee of ${inr(feeDue)} is pending.`, to: '/unilms/parent/fees', cta: 'Pay now' });
  const toneColors = { good: ['var(--c-success-fg)', 'var(--c-success-bg)'], warn: ['var(--c-warning-fg)', 'var(--c-warning-bg)'], bad: ['var(--c-danger-fg)', 'var(--c-danger-bg)'] };
  const remarkLook = (c) => {
    const k = String(c || '').toUpperCase();
    if (k.includes('POSITIVE') || k.includes('APPRECIATION') || k.includes('GOOD')) return ['fa-thumbs-up', 'var(--c-success-fg)', 'var(--c-success-bg)'];
    if (k.includes('CONCERN') || k.includes('NEGATIVE') || k.includes('DISCIPLINE') || k.includes('WARNING')) return ['fa-triangle-exclamation', 'var(--c-warning-fg)', 'var(--c-warning-bg)'];
    return ['fa-comment-dots', 'var(--c-info-fg)', 'var(--c-info-bg)'];
  };
  const quick = [
    ['fa-indian-rupee-sign', 'Pay fees', '/unilms/parent/fees', 'fees'],
    ['fa-calendar-check', 'Attendance', '/unilms/parent/attendance', 'attendance'],
    ['fa-award', 'Marks', '/unilms/parent/marks', 'exams'],
    ['fa-clock', 'Timetable', '/unilms/parent/timetable', 'academics'],
    ['fa-book-open', 'Homework', '/unilms/parent/homework', 'lms'],
    ['fa-bed', 'Hostel', '/unilms/parent/hostel', 'hostel'],
  ];

  if (!loading && children.length === 0) {
    return (
      <div className="sh">
        <div className="sh-panel"><div className="sh-empty"><i className="fa-solid fa-user-group" aria-hidden="true" /><span>No child is linked to your account yet. Please contact the college office.</span></div></div>
      </div>
    );
  }

  return (
    <div className="sh ph">
      {children.length > 1 && (
        <nav className="ph-kids ui-rise" aria-label="Choose child">
          {children.map((c) => {
            const st = c.student;
            const sId = st?.id || c.studentId;
            const isActive = sId === activeChildId;
            return (
              <button
                key={sId}
                type="button"
                className={`ph-kid ${isActive ? 'is-on' : ''}`}
                onClick={() => { setActiveChildId(sId); localStorage.setItem('unilms_parent_active_child', sId); }}
                aria-pressed={isActive}
              >
                <span className="ph-kid-av">{String(st?.firstName || st?.name || '?').charAt(0).toUpperCase()}</span>
                {st ? (`${st.firstName || ''} ${st.lastName || ''}`.trim() || st.name || 'Child') : (c.fatherName || 'Child')}
              </button>
            );
          })}
        </nav>
      )}

      <header className="sh-greet ui-rise" style={{ animationDelay: '60ms' }}>
        <div className="sh-avatar" aria-hidden="true">{String(student?.name || 'C').charAt(0).toUpperCase()}</div>
        <div className="sh-greet-text">
          <h1>{greet}! Here's {firstName ? `${firstName}'s` : 'your child\'s'} day</h1>
          <div className="sh-meta">
            {student?.rollNumber && <span className="sh-chip"><i className="fa-solid fa-id-card" aria-hidden="true" /> {student.rollNumber}</span>}
            {student?.program && <span className="sh-chip"><i className="fa-solid fa-graduation-cap" aria-hidden="true" /> {student.program}{student.section ? ` · ${student.section}` : ''}</span>}
            <span className="sh-chip"><i className="fa-regular fa-calendar" aria-hidden="true" /> {formatDate(new Date())}</span>
            <span className="sh-chip ph-live"><span className={`ph-dot ${isPolling ? 'is-busy' : ''}`} aria-hidden="true" /> {syncedAgo === null ? 'Loading…' : syncedAgo < 1 ? 'Updated just now' : `Updated ${syncedAgo} min ago`}</span>
          </div>
        </div>
      </header>

      {alerts.length > 0 && (
        <section className="sh-alerts" aria-label="Needs your attention">
          {alerts.map((a, i) => {
            const [fg, bg] = toneColors[a.tone];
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
        <Link to="/unilms/parent/attendance" className="sh-card ui-rise" style={{ animationDelay: '120ms' }}>
          <div className={`sh-ring sh-ring--${attTone}`} style={{ '--pct': attPct }}><span>{loading && !overview ? '…' : attKnown ? `${attPct}%` : '—'}</span></div>
          <div><div className="sh-card-label">Attendance</div><div className="sh-card-sub">{attKnown ? `Required ${threshold}%` : 'Not recorded yet'}</div></div>
        </Link>
        <Link to="/unilms/parent/marks" className="sh-card ui-rise" style={{ animationDelay: '180ms' }}>
          <span className="ui-icon-sq ui-icon-sq--lg" style={sq('exams')}><i className="fa-solid fa-award" aria-hidden="true" /></span>
          <div><div className="sh-card-value">{metrics.academicPct != null ? `${metrics.academicPct}%` : '—'}</div><div className="sh-card-sub">{metrics.academicPct != null ? 'Average marks' : 'No marks published yet'}</div></div>
        </Link>
        <Link to="/unilms/parent/fees" className="sh-card ui-rise" style={{ animationDelay: '240ms' }}>
          <span className="ui-icon-sq ui-icon-sq--lg" style={sq('fees')}><i className="fa-solid fa-indian-rupee-sign" aria-hidden="true" /></span>
          <div><div className="sh-card-value">{loading && !overview ? '…' : inr(feeDue)}</div><div className="sh-card-sub">{feeDue > 0 ? 'Fees due · Pay now' : 'All fees paid'}</div></div>
        </Link>
        <div className="sh-card ui-rise" style={{ animationDelay: '300ms' }}>
          <span className="ui-icon-sq ui-icon-sq--lg" style={sq('comms')}><i className="fa-solid fa-comment-dots" aria-hidden="true" /></span>
          <div><div className="sh-card-value">{metrics.activeRemarks || remarks.length || 0}</div><div className="sh-card-sub">Teacher remarks</div></div>
        </div>
      </section>

      <div className="sh-grid">
        <div className="sh-main">
          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('exams')}><i className="fa-solid fa-chart-column" aria-hidden="true" /></span> Recent marks</h2><Link to="/unilms/parent/marks">All marks</Link></div>
            {loading && !overview ? <TableSkeletonLoader rows={3} columns={3} /> : recentMarks.length === 0 ? (
              <div className="sh-empty"><i className="fa-regular fa-file-lines" aria-hidden="true" /><span>No marks published yet.</span></div>
            ) : (
              <ul className="ph-marks">
                {recentMarks.map((m, i) => {
                  const max = Number(m.maxMarks) || 100;
                  const got = Number(m.marksObtained) || 0;
                  const pct = Math.max(0, Math.min(100, Math.round((got / max) * 100)));
                  const tone = pct >= 60 ? 'good' : pct >= 40 ? 'warn' : 'bad';
                  return (
                    <li key={m.id || i}>
                      <div className="ph-mark-text">
                        <strong>{m.schedule?.subject?.name || 'Subject'}</strong>
                        <span>{m.schedule?.exam?.title || 'Assessment'}{m.schedule?.subject?.code ? ` · ${m.schedule.subject.code}` : ''}</span>
                      </div>
                      <div className="ph-mark-bar"><span className={`is-${tone}`} style={{ width: `${pct}%` }} /></div>
                      <div className="ph-mark-score"><b>{got}</b>/{max}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('comms')}><i className="fa-solid fa-comments" aria-hidden="true" /></span> Teacher remarks</h2></div>
            {remarks.length === 0 ? (
              <div className="sh-empty"><i className="fa-regular fa-face-smile" aria-hidden="true" /><span>No remarks from teachers yet.</span></div>
            ) : (
              <ul className="sh-notes">
                {remarks.slice(0, 5).map((r, i) => {
                  const [ic, fg, bg] = remarkLook(r.category);
                  return (
                    <li key={r.id || i}>
                      <span className="ui-icon-sq ui-icon-sq--sm" style={{ '--sq-fg': fg, '--sq-bg': bg }}><i className={`fa-solid ${ic}`} aria-hidden="true" /></span>
                      <div><strong>{r.remark}</strong><small>{[r.facultyName, r.createdAt ? formatDate(r.createdAt) : ''].filter(Boolean).join(' · ')}</small></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="sh-side">
          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('dashboard')}><i className="fa-solid fa-bolt" aria-hidden="true" /></span> Quick actions</h2></div>
            <div className="sh-quick ph-quick">
              {quick.map(([ic, label, to, m]) => (
                <Link key={label} to={to} className="sh-q"><span className="ui-icon-sq" style={sq(m)}><i className={`fa-solid ${ic}`} aria-hidden="true" /></span><span>{label}</span></Link>
              ))}
            </div>
          </section>

          <section className="sh-panel">
            <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('comms')}><i className="fa-solid fa-bell" aria-hidden="true" /></span> Notices</h2></div>
            {notes.length === 0 ? (
              <div className="sh-empty"><i className="fa-regular fa-bell" aria-hidden="true" /><span>No notices yet.</span></div>
            ) : (
              <ul className="sh-notes">
                {notes.slice(0, 5).map((n, i) => (
                  <li key={n.id || i} className={n.isRead ? '' : 'is-unread'}>
                    <span className="ui-icon-sq ui-icon-sq--sm" style={sq('comms')}><i className="fa-solid fa-bullhorn" aria-hidden="true" /></span>
                    <div><strong>{n.title}</strong>{n.message && <span>{n.message}</span>}<small>{n.createdAt ? formatDate(n.createdAt) : ''}</small></div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {overview?.mentor && (
            <section className="sh-panel ph-mentor">
              <div className="sh-panel-head"><h2><span className="ui-icon-sq ui-icon-sq--sm" style={sq('hr')}><i className="fa-solid fa-user-tie" aria-hidden="true" /></span> Faculty mentor</h2></div>
              <div className="ph-mentor-row">
                <div className="sh-avatar ph-mentor-av" aria-hidden="true">{String(overview.mentor.name || 'M').charAt(0).toUpperCase()}</div>
                <div>
                  <strong>{overview.mentor.name}</strong>
                  {overview.mentor.phone && <a href={`tel:${overview.mentor.phone}`}><i className="fa-solid fa-phone" aria-hidden="true" /> {overview.mentor.phone}</a>}
                </div>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
};

export default ParentDashboard;

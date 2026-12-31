import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../../services/api';
import admissionsService from '../../services/admissions.service';
import CampusSetupGuide from '../../components/CampusSetupGuide';
import { formatDate } from '../../utils/date';
import { useTenant } from '../../context/TenantContext';
import financeService from '../../services/finance.service';
import '../lms/student-home.css';
import './admin-home.css';

const OrgDashboard = () => {
  const { tenant } = useTenant();
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalStudents: 0,
    totalLeads: 0,
    enrolledCount: 0,
    planTier: 'Enterprise Pro',
    planStatus: 'Active',
    planExpiry: 'Enterprise License Active'
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchStats = async () => {
      try {
        const storedUser = (() => {
          try {
            return JSON.parse(localStorage.getItem('unilms_user') || 'null');
          } catch {
            return null;
          }
        })();
        const roleLower = String(storedUser?.baseRole || storedUser?.role || localStorage.getItem('org_user_role') || '').toLowerCase();
        const perms = Array.isArray(storedUser?.permissions) ? storedUser.permissions : [];
        const canReadAdmissions = roleLower === 'super_admin' || Boolean(storedUser?.is_org_admin) || perms.some((p) => String(p).startsWith('adm_'));

        const [usersRes, admRes] = await Promise.allSettled([
          apiClient.get('/auth/users'),
          canReadAdmissions ? admissionsService.getDashboardStats() : Promise.resolve(null),
        ]);

        if (isMounted) {
          let userCount = 0;
          if (usersRes.status === 'fulfilled') {
            const users = Array.isArray(usersRes.value?.data) ? usersRes.value.data : (Array.isArray(usersRes.value) ? usersRes.value : []);
            userCount = users.length;
          }

          let admData = null;
          if (admRes.status === 'fulfilled' && admRes.value) {
            admData = admRes.value;
          }

          setStats((prev) => ({
            ...prev,
            totalUsers: userCount > 0 ? userCount : (admData?.totalStudents || 0),
            totalStudents: admData?.totalStudents || userCount,
            totalLeads: admData?.totalLeads || 0,
            enrolledCount: admData?.enrolledCount || 0,
            planTier: tenant?.plan || 'Enterprise Pro',
            planStatus: 'Active',
            planExpiry: tenant?.subscriptionEndDate ? `Valid Through ${formatDate(tenant.subscriptionEndDate)}` : 'Enterprise License Active'
          }));
        }
      } catch (err) {
        console.warn('Dashboard stats fetch failed:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchStats();
    return () => { isMounted = false; };
  }, [tenant]);

  /* ---------- College Admin home v2 (UI only, 31/12/2026) ---------- */
  const me = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || 'null'); } catch { return null; } })();
  const perms = Array.isArray(me?.permissions) ? me.permissions : [];
  const isAdmin = Boolean(me?.is_org_admin) || String(me?.role || '').toLowerCase() === 'super_admin';
  const can = (prefix) => isAdmin || perms.some((x) => String(x).startsWith(prefix));

  const [invoices, setInvoices] = useState(null);
  const [students, setStudents] = useState(null);
  const [staff, setStaff] = useState(null);
  const [adm, setAdm] = useState(null);
  const [notes, setNotes] = useState([]);
  const [logs, setLogs] = useState(null);
  const [hubQ, setHubQ] = useState('');
  const [hubCat, setHubCat] = useState('All');
  const [feedTab, setFeedTab] = useState('All');
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    const arr = (r) => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : Array.isArray(r?.items) ? r.items : Array.isArray(r?.data?.items) ? r.data.items : []);
    Promise.allSettled([
      can('fee_') ? financeService.getInvoices() : Promise.resolve(null),
      apiClient.get('/students'),
      apiClient.get('/auth/users'),
      can('adm_') ? admissionsService.getDashboardStats() : Promise.resolve(null),
      apiClient.get('/notifications'),
      isAdmin ? apiClient.get('/auth/audit-logs', { params: { limit: 100 } }) : Promise.resolve(null),
    ]).then(([inv, stu, usr, ad, nt, lg]) => {
      if (!alive) return;
      if (inv.status === 'fulfilled' && inv.value) setInvoices(arr(inv.value));
      if (stu.status === 'fulfilled') setStudents(arr(stu.value));
      if (usr.status === 'fulfilled') setStaff(arr(usr.value));
      if (ad.status === 'fulfilled' && ad.value) setAdm(ad.value?.data || ad.value);
      if (nt.status === 'fulfilled') setNotes(arr(nt.value));
      if (lg.status === 'fulfilled' && lg.value) setLogs(arr(lg.value));
    });
    const close = (e) => { if (!e.target.closest?.('.ah2-add')) setAddOpen(false); };
    document.addEventListener('mousedown', close);
    return () => { alive = false; document.removeEventListener('mousedown', close); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inr = (n) => {
    const v = Number(n || 0);
    if (v >= 10000000) return `₹${(v / 10000000).toFixed(2)} Cr`;
    if (v >= 100000) return `₹${(v / 100000).toFixed(2)} L`;
    return `₹${Math.round(v).toLocaleString('en-IN')}`;
  };
  const hour = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = String(me?.name || me?.full_name || me?.firstName || '').split(' ')[0];

  // Last 6 months, oldest first
  const months = (() => { const out = []; const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); for (let i = 5; i >= 0; i -= 1) { const m = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(m); } return out; })();
  const monthIdx = (dt) => { if (!dt) return -1; const x = new Date(dt); return months.findIndex((m) => m.getFullYear() === x.getFullYear() && m.getMonth() === x.getMonth()); };
  const monthLabel = (m) => m.toLocaleString('en-IN', { month: 'short' });

  // Fees
  const fee = (() => {
    if (!invoices) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let billed = 0; let due = 0; let collected = 0; let overdue = 0; let open = 0; let onlineAmt = 0; let monthAmt = 0; let onlineMonth = 0;
    const byMonth = Array(6).fill(0);
    invoices.forEach((inv) => {
      billed += Number(inv.totalAmount || 0);
      const bal = Number(inv.balanceAmount ?? (Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0))) || 0;
      if (bal > 0) { due += bal; open += 1; if (inv.dueDate && new Date(inv.dueDate) < today) overdue += 1; }
      (inv.payments || []).forEach((p) => {
        if (p.status && p.status !== 'ACTIVE') return;
        const amt = Number(p.amountPaid || p.amount || 0);
        collected += amt;
        const online = String(p.paymentMode || '').toUpperCase() === 'ONLINE';
        if (online) onlineAmt += amt;
        const mi = monthIdx(p.paidAt || p.createdAt);
        if (mi >= 0) { byMonth[mi] += amt; if (mi === 5) { monthAmt += amt; if (online) onlineMonth += amt; } }
      });
    });
    if (!collected) collected = invoices.reduce((t, i) => t + Number(i.paidAmount || 0), 0);
    return { billed, due, collected, overdue, open, onlineAmt, monthAmt, onlineMonth, byMonth, pct: billed ? Math.round((collected / billed) * 100) : 0, onlinePct: collected ? Math.round((onlineAmt / collected) * 100) : 0 };
  })();

  // Students
  const stu = (() => {
    if (!students) return null;
    const byMonth = Array(6).fill(0);
    const prog = {};
    let female = 0;
    students.forEach((s) => {
      const mi = monthIdx(s.createdAt); if (mi >= 0) byMonth[mi] += 1;
      const pn = s.program?.name || s.program?.code || 'Other'; prog[pn] = (prog[pn] || 0) + 1;
      if (String(s.gender || '').toUpperCase().startsWith('F')) female += 1;
    });
    const top = Object.entries(prog).sort((x, y) => y[1] - x[1]);
    return { total: students.length, byMonth, top, female };
  })();

  // Staff
  const stf = ((staffIn) => { let staff = staffIn;
    if (!staff) return null;
    staff = staff.filter((u) => !/student|parent/i.test(String(u.role || '')));
    const roles = {};
    staff.forEach((u) => { const r = String(u.designation || u.role || 'Staff'); const k = r.charAt(0).toUpperCase() + r.slice(1).toLowerCase(); roles[k] = (roles[k] || 0) + 1; });
    const active = staff.filter((u) => !u.status || String(u.status).toUpperCase() === 'ACTIVE').length;
    return { total: staff.length, active, roles: Object.entries(roles).sort((x, y) => y[1] - x[1]).slice(0, 3) };
  })(staff);

  const totalStudents = stu ? stu.total : stats.totalStudents;
  const apps = Number(adm?.totalApplications || 0);
  const enrolled = Number(adm?.totalEnrolled ?? stats.enrolledCount ?? 0);
  const leads = Number(adm?.totalLeads ?? stats.totalLeads ?? 0);
  const unread = notes.filter((n) => !n.isRead).length;

  const Spark = ({ data, color }) => {
    const max = Math.max(1, ...data);
    return (
      <svg className="ah2-spark" viewBox="0 0 66 30" aria-hidden="true">
        {data.map((v, i) => { const h = Math.max(3, (v / max) * 28); return <rect key={i} x={i * 11 + 1} y={30 - h} width="7" height={h} rx="2" fill={color} opacity={i === data.length - 1 ? 1 : 0.35 + (i * 0.1)} />; })}
      </svg>
    );
  };
  const Bar = ({ pct, color }) => (<div className="ah2-bar"><span style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} /></div>);

  const kpis = [
    { label: 'Students', value: loading && !stu ? '…' : totalStudents, sub: stu && stu.byMonth[5] ? `+${stu.byMonth[5]} this month` : 'Enrolled', color: 'var(--m-students)', icon: 'fa-user-graduate', to: '/unilms/org/students', spark: stu?.byMonth },
    { label: 'Fees collected', value: fee ? inr(fee.collected) : '—', sub: fee ? `${inr(fee.monthAmt)} this month` : 'No access', color: 'var(--m-fees)', icon: 'fa-indian-rupee-sign', to: '/unilms/org/fees/collections', spark: fee?.byMonth },
    { label: 'Pending dues', value: fee ? inr(fee.due) : '—', sub: fee ? `${fee.open} invoices · ${fee.overdue} overdue` : 'No access', color: 'var(--c-danger-fg)', icon: 'fa-hourglass-half', to: '/unilms/org/fees/dues_list', ring: fee ? 100 - fee.pct : null },
    { label: 'Staff', value: stf ? stf.total : (loading ? '…' : stats.totalUsers), sub: stf ? `${stf.active} active` : 'Users', color: 'var(--m-hr)', icon: 'fa-id-badge', to: '/unilms/org/hr/employees', roles: stf?.roles },
  ];

  const glance = [
    { title: 'Admissions', icon: 'fa-user-plus', color: '#7C3AED', to: '/unilms/org/admissions/dashboard', show: can('adm_'),
      value: `${enrolled}`, valueSub: 'admitted this cycle', pct: apps ? (enrolled / apps) * 100 : 0,
      rows: [['Applications', apps], ['Enquiries to follow up', leads]] },
    { title: 'Fee collection', icon: 'fa-wallet', color: '#D97706', to: '/unilms/org/fees/collections', show: !!fee,
      value: fee ? `${fee.pct}%` : '—', valueSub: 'of billed fees collected', pct: fee?.pct || 0,
      rows: fee ? [['Billed', inr(fee.billed)], ['Overdue invoices', fee.overdue]] : [] },
    { title: 'Online payments', icon: 'fa-credit-card', color: '#0891B2', to: '/unilms/org/fees/online_payments', show: !!fee,
      value: fee ? inr(fee.onlineMonth) : '—', valueSub: 'paid online this month', pct: fee?.onlinePct || 0,
      rows: fee ? [['Paid online (all time)', inr(fee.onlineAmt)], ['Share of collection', `${fee.onlinePct}%`]] : [] },
    { title: 'Students by program', icon: 'fa-graduation-cap', color: '#2563EB', to: '/unilms/org/academics/programs', show: !!stu,
      value: stu?.top[0] ? stu.top[0][1] : 0, valueSub: stu?.top[0] ? `in ${stu.top[0][0]}` : 'no students yet', pct: stu && stu.total ? ((stu.top[0]?.[1] || 0) / stu.total) * 100 : 0,
      rows: stu ? [['Programs with students', stu.top.length], ['Girls', `${stu.female} of ${stu.total}`]] : [] },
    { title: 'Notices', icon: 'fa-bullhorn', color: '#E11D48', to: '/unilms/org/correspondence', show: true,
      value: notes.length, valueSub: 'notifications', pct: notes.length ? ((notes.length - unread) / notes.length) * 100 : 0,
      rows: [['Unread', unread], ['Latest', notes[0]?.createdAt ? formatDate(notes[0].createdAt) : '—']] },
    { title: 'Team', icon: 'fa-users', color: '#DB2777', to: '/unilms/org/systems/users', show: !!stf,
      value: stf?.active || 0, valueSub: 'active staff accounts', pct: stf && stf.total ? (stf.active / stf.total) * 100 : 0,
      rows: stf ? stf.roles.slice(0, 2).map(([r, n]) => [r, n]) : [] },
  ].filter((g) => g.show);

  const HUB = [
    ['Students', 'fa-user-graduate', '/unilms/org/students', 'Students', '#2563EB', 'stu_'],
    ['Add student', 'fa-user-plus', '/unilms/org/students/create_edit', 'Students', '#2563EB', 'stu_'],
    ['Attendance', 'fa-calendar-check', '/unilms/org/attendance', 'Students', '#059669', 'att_'],
    ['Hostel', 'fa-bed', '/unilms/org/hostel', 'Students', '#CA8A04', 'hos_'],
    ['Transport', 'fa-bus', '/unilms/org/transport/routes', 'Students', '#0D9488', 'tra_'],
    ['Collect fees', 'fa-hand-holding-dollar', '/unilms/org/fees/collections', 'Finance', '#D97706', 'fee_'],
    ['Fee structure', 'fa-table-cells', '/unilms/org/fees/matrix', 'Finance', '#D97706', 'fee_'],
    ['Invoices', 'fa-file-invoice', '/unilms/org/fees/invoicing', 'Finance', '#D97706', 'fee_'],
    ['Accounts', 'fa-scale-balanced', '/unilms/org/accounts', 'Finance', '#4F46E5', 'acc_'],
    ['Payroll', 'fa-money-check-dollar', '/unilms/org/hr/payroll', 'Finance', '#DB2777', 'hr_'],
    ['Subjects', 'fa-book', '/unilms/org/academics/subjects', 'Academics', '#0284C7', 'aca_'],
    ['Timetable', 'fa-table', '/unilms/org/timetable', 'Academics', '#0284C7', 'tt_'],
    ['Exam schedules', 'fa-file-pen', '/unilms/org/examinations/schedules', 'Academics', '#059669', 'exm_'],
    ['Marks entry', 'fa-pen-to-square', '/unilms/org/examinations/marks_entry', 'Academics', '#059669', 'exm_'],
    ['OBE reports', 'fa-bullseye', '/unilms/org/obe/po_report', 'Academics', '#7C3AED', 'obe_'],
    ['Library', 'fa-book-open', '/unilms/org/library', 'Academics', '#16A34A', 'lib_'],
    ['Admissions', 'fa-door-open', '/unilms/org/admissions/dashboard', 'Operations', '#7C3AED', 'adm_'],
    ['Enquiries', 'fa-headset', '/unilms/org/admissions/leads', 'Operations', '#7C3AED', 'adm_'],
    ['Front office', 'fa-person-booth', '/unilms/org/front_office', 'Operations', '#0891B2', 'fo_'],
    ['Placements', 'fa-briefcase', '/unilms/org/placements', 'Operations', '#EA580C', 'plc_'],
    ['Stores', 'fa-boxes-stacked', '/unilms/org/stores', 'Operations', '#C2410C', 'sto_'],
    ['Send notice', 'fa-bullhorn', '/unilms/org/correspondence', 'Operations', '#E11D48', 'cor_'],
    ['Staff', 'fa-id-badge', '/unilms/org/hr/employees', 'Admin', '#DB2777', 'hr_'],
    ['Users & access', 'fa-users-gear', '/unilms/org/systems/users', 'Admin', '#334155', 'sys_'],
    ['College settings', 'fa-sliders', '/unilms/org/administration', 'Admin', '#475569', 'adm'],
    ['Audit log', 'fa-clock-rotate-left', '/unilms/org/systems/audit_logs', 'Admin', '#334155', 'sys_'],
    ['MIS reports', 'fa-chart-pie', '/unilms/org/mis/dashboard', 'Admin', '#2563EB', 'mis_'],
    ['Data import', 'fa-file-import', '/unilms/org/systems/data_import', 'Admin', '#334155', 'sys_'],
  ];
  const cats = ['All', 'Students', 'Finance', 'Academics', 'Operations', 'Admin'];
  const hub = HUB.filter(([label, , , cat]) => (hubCat === 'All' || cat === hubCat) && (!hubQ.trim() || label.toLowerCase().includes(hubQ.trim().toLowerCase())));

  const modTone = (m) => {
    const x = String(m || '').toLowerCase();
    if (/fee|finance|account|payment|invoice/.test(x)) return ['fa-indian-rupee-sign', '#D97706', 'Fees'];
    if (/admission|lead|enquir/.test(x)) return ['fa-user-plus', '#7C3AED', 'Admissions'];
    if (/student/.test(x)) return ['fa-user-graduate', '#2563EB', 'Students'];
    if (/exam|mark/.test(x)) return ['fa-file-pen', '#059669', 'Exams'];
    if (/hr|staff|payroll|user|auth|access/.test(x)) return ['fa-id-badge', '#DB2777', 'Staff'];
    return ['fa-pen', '#475569', 'Changes'];
  };
  const ago = (dt) => { if (!dt) return ''; const s2 = Math.max(0, (Date.now() - new Date(dt).getTime()) / 1000); if (s2 < 60) return 'just now'; if (s2 < 3600) return `${Math.floor(s2 / 60)} min ago`; if (s2 < 86400) return `${Math.floor(s2 / 3600)} h ago`; return `${Math.floor(s2 / 86400)} d ago`; };
  const meaningful = (logs || []).filter((l) => !/login|logout|sign/i.test(String(l.action || '')) && !/^auth/i.test(String(l.module || '')));
  const payFeed = [];
  (invoices || []).forEach((inv) => (inv.payments || []).forEach((p) => {
    if (p.status && p.status !== 'ACTIVE') return;
    const st = inv.student || {};
    const name = [st.firstName, st.lastName].filter(Boolean).join(' ') || st.rollNumber || 'A student';
    payFeed.push({ id: `p-${p.id}`, icon: 'fa-check', color: '#059669', tag: 'Fees', title: `${name} paid ${inr(p.amountPaid || p.amount)}`, sub: [inv.title, String(p.paymentMode || '').toLowerCase()].filter(Boolean).join(' · '), at: p.paidAt || p.createdAt, badge: 'Paid' });
  }));
  const logFeed = meaningful.map((l) => {
    const [icon, color, tag] = modTone(l.module);
    const who = typeof l.performedBy === 'string' ? l.performedBy : (l.performedBy?.full_name || l.performedBy?.email || '');
    const act = String(l.action || '').toLowerCase().replace(/_/g, ' ');
    return { id: l.id, icon, color, tag, title: `${act ? act.charAt(0).toUpperCase() + act.slice(1) : 'Change'}${l.recordLabel ? ` · ${l.recordLabel}` : ''}`, sub: [l.subModule || l.module, who].filter(Boolean).join(' · '), at: l.performedAt };
  });
  const noteFeed = notes.map((n) => ({ id: `n-${n.id}`, icon: 'fa-bullhorn', color: '#E11D48', tag: 'Notices', title: n.title, sub: n.message, at: n.createdAt }));
  const feed = [...payFeed, ...logFeed, ...noteFeed].filter((f) => f.at).sort((x, y) => new Date(y.at) - new Date(x.at));
  const feedTabs = ['All', ...Array.from(new Set(feed.map((f) => f.tag))).slice(0, 3)];
  const feedShown = feed.filter((f) => feedTab === 'All' || f.tag === feedTab).slice(0, 8);

  const attention = [];
  if (fee && fee.overdue > 0) attention.push({ icon: 'fa-hourglass-end', tone: 'bad', text: `${fee.overdue} fee invoice${fee.overdue > 1 ? 's are' : ' is'} overdue`, to: '/unilms/org/fees/dues_list', cta: 'View dues' });
  if (leads > 0) attention.push({ icon: 'fa-user-plus', tone: 'info', text: `${leads} enquir${leads > 1 ? 'ies' : 'y'} to follow up`, to: '/unilms/org/admissions/leads', cta: 'Open' });

  const openFinder = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  const adds = [
    ['fa-user-plus', 'Add student', '/unilms/org/students/create_edit', can('stu_')],
    ['fa-headset', 'New enquiry', '/unilms/org/admissions/leads', can('adm_')],
    ['fa-hand-holding-dollar', 'Collect fee', '/unilms/org/fees/collections', can('fee_')],
    ['fa-bullhorn', 'Send notice', '/unilms/org/correspondence', can('cor_') || isAdmin],
    ['fa-id-badge', 'Add staff', '/unilms/org/hr/employees', can('hr_')],
  ].filter((x) => x[3]);

  return (
    <section className="view-section active ah2">
      <header className="ah2-head ui-rise">
        <div>
          <h1>{greet}{firstName ? `, ${firstName}` : ''} <span aria-hidden="true">👋</span></h1>
          <p>{tenant?.name || 'Your college'} · {formatDate(new Date())} <span className="ah2-plan"><i className="fa-solid fa-circle-check" aria-hidden="true" /> {stats.planTier}</span></p>
        </div>
        <div className="ah2-head-actions">
          <button type="button" className="ah2-search" onClick={openFinder}><i className="fa-solid fa-magnifying-glass" aria-hidden="true" /> Find a page <kbd>Ctrl K</kbd></button>
          {adds.length > 0 && (
            <div className="ah2-add">
              <button type="button" className="btn btn-primary" onClick={() => setAddOpen((v) => !v)} aria-expanded={addOpen}><i className="fa-solid fa-plus" aria-hidden="true" /> Add</button>
              {addOpen && (
                <div className="ah2-add-menu" role="menu">
                  {adds.map(([ic, label, to]) => (
                    <Link key={label} to={to} role="menuitem" onClick={() => setAddOpen(false)}><i className={`fa-solid ${ic}`} aria-hidden="true" />{label}</Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {attention.length > 0 && (
        <div className="ah2-alerts ui-rise">
          {attention.map((a) => (
            <Link key={a.text} to={a.to} className={`ah2-alert ah2-alert--${a.tone}`}><i className={`fa-solid ${a.icon}`} aria-hidden="true" /><span>{a.text}</span><b>{a.cta} <i className="fa-solid fa-arrow-right" aria-hidden="true" /></b></Link>
          ))}
        </div>
      )}

      <section className="ah2-kpis">
        {kpis.map((k, i) => (
          <Link key={k.label} to={k.to} className="ah2-kpi ui-rise" style={{ animationDelay: `${60 + i * 50}ms`, '--k': k.color }}>
            <div className="ah2-kpi-top">
              <span className="ah2-kpi-ic"><i className={`fa-solid ${k.icon}`} aria-hidden="true" /></span>
              {k.spark && <Spark data={k.spark} color={k.color} />}
              {k.ring != null && (
                <svg className="ah2-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="var(--c-border)" strokeWidth="4" /><circle cx="18" cy="18" r="15" fill="none" stroke={k.color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(k.ring / 100) * 94.2} 94.2`} transform="rotate(-90 18 18)" /></svg>
              )}
              {k.roles && (
                <div className="ah2-roles">{k.roles.map(([r, n]) => (<div key={r}><span>{r}</span><b>{n}</b><Bar pct={(n / Math.max(1, k.roles[0][1])) * 100} color={k.color} /></div>))}</div>
              )}
            </div>
            <div className="ah2-kpi-value">{k.value}</div>
            <div className="ah2-kpi-label">{k.label}</div>
            <div className="ah2-kpi-sub">{k.sub}</div>
          </Link>
        ))}
      </section>

      <h2 className="ah2-section">Campus at a glance</h2>
      <section className="ah2-glance">
        {glance.map((g, i) => (
          <Link key={g.title} to={g.to} className="ah2-gcard ui-rise" style={{ animationDelay: `${100 + i * 40}ms`, '--g': g.color }}>
            <div className="ah2-gcard-head"><span className="ah2-gcard-ic"><i className={`fa-solid ${g.icon}`} aria-hidden="true" /></span><strong>{g.title}</strong></div>
            <div className="ah2-gcard-value">{g.value}</div>
            <div className="ah2-gcard-sub">{g.valueSub}</div>
            <Bar pct={g.pct} color={g.color} />
            <dl>{g.rows.map(([k2, v]) => (<div key={k2}><dt>{k2}</dt><dd>{v}</dd></div>))}</dl>
          </Link>
        ))}
      </section>

      <div className="ah2-grid">
        <section className="ah2-panel">
          <div className="ah2-panel-head">
            <div><h2><i className="fa-solid fa-grip" aria-hidden="true" /> Everything in one place</h2><p>{HUB.length} shortcuts to the screens you use most</p></div>
          </div>
          <div className="ah2-hub-tools">
            <label className="ah2-hub-search"><i className="fa-solid fa-magnifying-glass" aria-hidden="true" /><input type="search" value={hubQ} onChange={(e) => setHubQ(e.target.value)} placeholder="Search shortcuts…" aria-label="Search shortcuts" /></label>
            <div className="ah2-chips" role="tablist">
              {cats.map((c) => (<button key={c} type="button" role="tab" aria-selected={hubCat === c} className={hubCat === c ? 'on' : ''} onClick={() => setHubCat(c)}>{c}</button>))}
            </div>
          </div>
          {hub.length === 0 ? (
            <div className="sh-empty"><i className="fa-solid fa-magnifying-glass" aria-hidden="true" /><span>No shortcut matches "{hubQ}". Try Ctrl+K to search every page.</span></div>
          ) : (
            <div className="ah2-hub">
              {hub.map(([label, ic, to, , color]) => (
                <Link key={label} to={to} className="ah2-tile" style={{ '--t': color }}><span><i className={`fa-solid ${ic}`} aria-hidden="true" /></span>{label}</Link>
              ))}
            </div>
          )}
          <div style={{ marginTop: 14 }}><CampusSetupGuide /></div>
        </section>

        <aside className="ah2-panel ah2-feed">
          <div className="ah2-panel-head">
            <div><h2><i className="fa-solid fa-wave-square" aria-hidden="true" /> Live activity</h2><p>Fees paid, changes and notices, newest first</p></div>
          </div>
          {feedTabs.length > 1 && (
            <div className="ah2-chips ah2-chips--sm">{feedTabs.map((t) => (<button key={t} type="button" className={feedTab === t ? 'on' : ''} onClick={() => setFeedTab(t)}>{t}</button>))}</div>
          )}
          {feedShown.length === 0 ? (
            <div className="sh-empty"><i className="fa-regular fa-bell" aria-hidden="true" /><span>Nothing new yet.</span></div>
          ) : (
            <ul className="ah2-feed-list">
              {feedShown.map((f, i) => (
                <li key={f.id || i} style={{ '--f': f.color }}>
                  <span className="ah2-feed-ic"><i className={`fa-solid ${f.icon}`} aria-hidden="true" /></span>
                  <div><strong>{f.title}</strong>{f.sub && <small>{f.sub}</small>}{f.badge && <em className="ah2-badge">{f.badge}</em>}</div>
                  <time>{ago(f.at)}<br /><span>{f.at ? formatDate(f.at) : ''}</span></time>
                </li>
              ))}
            </ul>
          )}
          {isAdmin && <Link to="/unilms/org/systems/audit_logs" className="ah2-more">See all activity <i className="fa-solid fa-arrow-right" aria-hidden="true" /></Link>}
        </aside>
      </div>
    </section>
  );
};

export default OrgDashboard;

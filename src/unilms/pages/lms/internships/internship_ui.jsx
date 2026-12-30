import React from 'react';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export const errMsg = (e, fallback) => {
  const m = e?.response?.data?.message;
  if (Array.isArray(m)) return m.join(', ');
  return m || e?.message || fallback;
};

export const fmtHours = (seconds) => {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0 && m === 0) return '0h';
  return h > 0 ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
};

export const fmtClock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${sec}`;
};

export const money = (v) => {
  const n = Number(v || 0);
  if (!n) return 'Unpaid';
  return `₹${n.toLocaleString('en-IN')}/month`;
};

/** Parse dd/mm/yyyy or ISO into a Date. */
export const toDate = (v) => {
  if (!v) return null;
  if (typeof v === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(v)) {
    const [d, m, y] = v.split('/').map(Number);
    return new Date(y, m - 1, d);
  }
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
};

export const daysUntil = (v) => {
  const d = toDate(v);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const t = new Date(d);
  t.setHours(0, 0, 0, 0);
  return Math.round((t - today) / 86400000);
};

export const timeLeft = (v) => {
  const d = toDate(v);
  if (!d) return null;
  const ms = d.getTime() - Date.now();
  if (ms <= 0) return 'expired';
  const days = Math.floor(ms / 86400000);
  const hrs = Math.floor((ms % 86400000) / 3600000);
  if (days > 0) return `${days} day${days > 1 ? 's' : ''} ${hrs}h left`;
  const mins = Math.floor((ms % 3600000) / 60000);
  return `${hrs}h ${mins}m left`;
};

export const durationLabel = (start, end) => {
  const a = toDate(start);
  const b = toDate(end);
  if (!a || !b) return null;
  const weeks = Math.max(1, Math.round((b - a) / (7 * 86400000)));
  return `${weeks} week${weeks > 1 ? 's' : ''}`;
};

export const personName = (p) => (p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() : '');

/* Status vocabularies → plain English + tone */
export const APP_STATUS = {
  Applied: { label: 'Applied', tone: 'info' },
  Shortlisted: { label: 'Shortlisted', tone: 'violet' },
  Offered: { label: 'Offer received', tone: 'warning' },
  Selected: { label: 'Offer received', tone: 'warning' },
  'In progress': { label: 'In progress', tone: 'primary' },
  Completed: { label: 'Completed', tone: 'success' },
  Rejected: { label: 'Not selected', tone: 'danger' },
  Declined: { label: 'Offer declined', tone: 'muted' },
  Expired: { label: 'Offer expired', tone: 'muted' },
  Withdrawn: { label: 'Withdrawn', tone: 'muted' },
  Cancelled: { label: 'Cancelled', tone: 'muted' },
};

export const TASK_STATUS = {
  NOT_STARTED: { label: 'Not started', tone: 'muted' },
  SUBMITTED: { label: 'Under review', tone: 'info' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'warning' },
  DONE: { label: 'Done', tone: 'success' },
};

export const MENTOR_STATUS = {
  PENDING: { label: 'Pending', tone: 'muted' },
  APPROVED: { label: 'Approved', tone: 'success' },
  REJECTED: { label: 'Changes requested', tone: 'warning' },
  REOPENED: { label: 'Changes requested', tone: 'warning' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'warning' },
};

export const SUPERVISOR_STATUS = {
  PENDING: { label: 'Pending', tone: 'muted' },
  SIGNED_OFF: { label: 'Signed off', tone: 'success' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'warning' },
};

export const GATE_STATUS = {
  PENDING: { label: 'Pending', tone: 'muted' },
  APPROVED: { label: 'Approved', tone: 'success' },
  SENT_BACK: { label: 'Sent back', tone: 'warning' },
  SEND_BACK: { label: 'Sent back', tone: 'warning' },
};

export const ACTIVE_STATUSES = ['In progress', 'Completed'];
export const OFFER_STATUSES = ['Offered', 'Selected'];
export const PIPELINE = ['Applied', 'Shortlisted', 'Offered', 'In progress', 'Completed'];

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */

export const Chip = ({ tone = 'muted', children, title }) => (
  <span className={`ivp-chip ivp-${tone}`} title={title}>{children}</span>
);

export const StatusChip = ({ map, value }) => {
  const s = map[value] || { label: value || '—', tone: 'muted' };
  return <Chip tone={s.tone}>{s.label}</Chip>;
};

export const Icon = ({ name, size = 16 }) => {
  const p = {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
  };
  switch (name) {
    case 'pin': return <svg {...p}><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>;
    case 'calendar': return <svg {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>;
    case 'clock': return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case 'wallet': return <svg {...p}><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M16 13h2M3 10h18" /></svg>;
    case 'users': return <svg {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></svg>;
    case 'lock': return <svg {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
    case 'check': return <svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
    case 'x': return <svg {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>;
    case 'play': return <svg {...p}><path d="M7 5l12 7-12 7z" /></svg>;
    case 'stop': return <svg {...p}><rect x="6" y="6" width="12" height="12" rx="1.5" /></svg>;
    case 'chevron': return <svg {...p}><path d="M9 6l6 6-6 6" /></svg>;
    case 'search': return <svg {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;
    case 'award': return <svg {...p}><circle cx="12" cy="9" r="6" /><path d="M8.5 14L7 22l5-3 5 3-1.5-8" /></svg>;
    case 'flag': return <svg {...p}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>;
    case 'chat': return <svg {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z" /></svg>;
    case 'upload': return <svg {...p}><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>;
    case 'link': return <svg {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>;
    case 'briefcase': return <svg {...p}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></svg>;
    default: return null;
  }
};

export const Avatar = ({ name }) => {
  const letter = String(name || '?').trim().charAt(0).toUpperCase() || '?';
  return <div className="ivp-avatar">{letter}</div>;
};

export const Progress = ({ value, tone = 'primary' }) => (
  <div className="ivp-progress"><div className={`ivp-progress-bar ivp-bg-${tone}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>
);

export const Empty = ({ icon = 'briefcase', title, text, action }) => (
  <div className="ivp-empty">
    <div className="ivp-empty-icon"><Icon name={icon} size={26} /></div>
    <div className="ivp-empty-title">{title}</div>
    {text && <div className="ivp-muted">{text}</div>}
    {action}
  </div>
);

export const Modal = ({ title, onClose, children, footer, width = 520 }) => (
  <div className="ivp-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="ivp-modal" style={{ maxWidth: width }} role="dialog" aria-modal="true">
      <div className="ivp-modal-head">
        <h5>{title}</h5>
        <button type="button" className="ivp-icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      </div>
      <div className="ivp-modal-body">{children}</div>
      {footer && <div className="ivp-modal-foot">{footer}</div>}
    </div>
  </div>
);

export const Drawer = ({ title, subtitle, onClose, children }) => (
  <div className="ivp-overlay ivp-overlay-right" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <aside className="ivp-drawer" role="dialog" aria-modal="true">
      <div className="ivp-drawer-head">
        <div style={{ minWidth: 0 }}>
          <h5>{title}</h5>
          {subtitle && <div className="ivp-muted ivp-small">{subtitle}</div>}
        </div>
        <button type="button" className="ivp-icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      </div>
      <div className="ivp-drawer-body">{children}</div>
    </aside>
  </div>
);

export const Stepper = ({ status }) => {
  const exitStates = ['Rejected', 'Declined', 'Expired', 'Withdrawn', 'Cancelled'];
  const normal = status === 'Selected' ? 'Offered' : status;
  const isExit = exitStates.includes(status);
  let reached = PIPELINE.indexOf(normal);
  if (isExit) reached = status === 'Rejected' || status === 'Withdrawn' || status === 'Cancelled' ? 0 : 2;
  return (
    <div className="ivp-stepper">
      {PIPELINE.map((step, idx) => {
        const done = idx < reached || (idx === reached && (status === 'Completed' || isExit));
        const current = !isExit && idx === reached && status !== 'Completed';
        const failed = isExit && idx === reached + 1;
        return (
          <div key={step} className={`ivp-step ${done ? 'done' : ''} ${current ? 'current' : ''} ${failed ? 'failed' : ''}`}>
            <span className="ivp-step-dot">{done ? <Icon name="check" size={12} /> : failed ? <Icon name="x" size={12} /> : idx + 1}</span>
            <span className="ivp-step-label">{failed ? (APP_STATUS[status]?.label || status) : step === 'Offered' ? 'Offer' : step}</span>
          </div>
        );
      })}
    </div>
  );
};

export function SkeletonList() {
  return (
    <div className="ivp-grid">
      {[0, 1, 2].map((i) => (
        <div key={i} className="ivp-card">
          <div className="ivp-skel" style={{ width: '60%', height: 16 }} />
          <div className="ivp-skel" style={{ width: '40%', height: 12, marginTop: 10 }} />
          <div className="ivp-skel" style={{ width: '90%', height: 12, marginTop: 18 }} />
        </div>
      ))}
    </div>
  );
}

export function Stat({ label, value, bar }) {
  return (
    <div className="ivp-stat">
      <div className="ivp-label">{label}</div>
      <div className="ivp-stat-value">{value}</div>
      {bar != null && <Progress value={bar} tone="success" />}
    </div>
  );
}
/* ------------------------------------------------------------------ */
/* Styles (theme variables from lms.css, dark-mode friendly)           */
/* ------------------------------------------------------------------ */

export const CSS = `
.ivp { padding: 20px; max-width: 1180px; margin: 0 auto; color: var(--text-main, #0f172a); }
.ivp *, .ivp *::before, .ivp *::after { box-sizing: border-box; }
.ivp-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.ivp-header h2 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.01em; }
.ivp-header p { margin: 4px 0 0; }
.ivp-muted { color: var(--text-muted, #64748b); }
.ivp-small { font-size: 12.5px; }
.ivp-strong { font-weight: 600; }
.ivp-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.04em; }
.ivp-pre { white-space: pre-wrap; word-break: break-word; margin: 4px 0 0; }
.ivp-label { font-size: 11.5px; font-weight: 600; color: var(--text-muted, #64748b); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; display: flex; align-items: center; gap: 4px; }
.ivp-title { font-weight: 600; font-size: 15px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ivp-title-lg { font-weight: 700; font-size: 19px; }
.ivp-stack { display: grid; gap: 14px; }
.ivp-row-between { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.ivp-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.ivp-warning-text { color: #b45309; font-weight: 600; }
.ivp-danger-text { color: #dc2626; font-weight: 600; }

.ivp-tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--border, #e2e8f0); margin-bottom: 18px; }
.ivp-tab { background: none; border: 0; padding: 10px 14px; font-weight: 600; font-size: 14px; color: var(--text-muted, #64748b); border-bottom: 2px solid transparent; margin-bottom: -1px; display: flex; align-items: center; gap: 8px; white-space: nowrap; cursor: pointer; }
.ivp-tab:hover { color: var(--text-main, #0f172a); }
.ivp-tab.active { color: var(--primary, #6366f1); border-bottom-color: var(--primary, #6366f1); }
.ivp-tab-count { font-size: 11px; background: var(--bg-canvas, #f1f5f9); color: var(--text-muted, #64748b); padding: 1px 7px; border-radius: 999px; }
.ivp-tab-alert { font-size: 11px; background: #f59e0b; color: #fff; padding: 1px 7px; border-radius: 999px; }
.ivp-subtabs { display: flex; gap: 6px; flex-wrap: wrap; }
.ivp-subtab { border: 1px solid var(--border, #e2e8f0); background: var(--surface, #fff); color: var(--text-muted, #64748b); padding: 7px 14px; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer; }
.ivp-subtab.active { background: var(--primary, #6366f1); border-color: var(--primary, #6366f1); color: #fff; }

.ivp-card { background: var(--surface, #fff); border: 1px solid var(--border, #e2e8f0); border-radius: 12px; padding: 16px; }
.ivp-card.ivp-flat { background: var(--bg-canvas, #f8fafc); border-color: transparent; padding: 12px 14px; }
.ivp-card-highlight { border-color: #f59e0b; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.12); }
.ivp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }

.ivp-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; white-space: nowrap; border: 1px solid transparent; }
.ivp-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.ivp-muted.ivp-chip, .ivp-chip.ivp-muted { background: rgba(100, 116, 139, 0.12); color: var(--text-muted, #475569); }
.ivp-chip.ivp-info { background: rgba(59, 130, 246, 0.12); color: #2563eb; }
.ivp-chip.ivp-primary { background: var(--primary-glow, rgba(99, 102, 241, 0.15)); color: var(--primary, #6366f1); }
.ivp-chip.ivp-violet { background: rgba(139, 92, 246, 0.13); color: #7c3aed; }
.ivp-chip.ivp-success { background: rgba(16, 185, 129, 0.14); color: #059669; }
.ivp-chip.ivp-warning { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.ivp-chip.ivp-danger { background: rgba(239, 68, 68, 0.13); color: #dc2626; }
.ivp-bg-muted { background: #94a3b8; } .ivp-bg-info { background: #3b82f6; } .ivp-bg-primary { background: var(--primary, #6366f1); }
.ivp-bg-violet { background: #8b5cf6; } .ivp-bg-success { background: #10b981; } .ivp-bg-warning { background: #f59e0b; } .ivp-bg-danger { background: #ef4444; }
.ivp-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; display: inline-block; }

.ivp-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border-radius: 8px; border: 1px solid transparent; padding: 8px 14px; font-size: 13.5px; font-weight: 600; cursor: pointer; text-decoration: none; line-height: 1.2; transition: background .15s, border-color .15s, opacity .15s; }
.ivp-btn:disabled { opacity: .55; cursor: not-allowed; }
.ivp-btn-sm { padding: 5px 10px; font-size: 12.5px; }
.ivp-btn-primary { background: var(--primary, #6366f1); color: #fff; }
.ivp-btn-primary:hover:not(:disabled) { background: var(--primary-dark, #4f46e5); }
.ivp-btn-success { background: #059669; color: #fff; }
.ivp-btn-success:hover:not(:disabled) { background: #047857; }
.ivp-btn-danger { background: #dc2626; color: #fff; }
.ivp-btn-ghost { background: var(--surface, #fff); border-color: var(--border, #e2e8f0); color: var(--text-main, #0f172a); }
.ivp-btn-ghost:hover:not(:disabled) { border-color: var(--primary-light, #a5b4fc); color: var(--primary, #6366f1); }
.ivp-btn-ghost-danger { background: transparent; border-color: rgba(220, 38, 38, .35); color: #dc2626; }
.ivp-icon-btn { background: none; border: 0; padding: 6px; border-radius: 8px; color: var(--text-muted, #64748b); cursor: pointer; display: inline-flex; }
.ivp-icon-btn:hover { background: var(--bg-canvas, #f1f5f9); color: var(--text-main, #0f172a); }

.ivp-toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
.ivp-search { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 8px; border: 1px solid var(--border, #e2e8f0); background: var(--surface, #fff); border-radius: 10px; padding: 0 12px; color: var(--text-muted, #64748b); }
.ivp-search input { border: 0; outline: 0; background: transparent; padding: 10px 0; width: 100%; color: var(--text-main, #0f172a); font-size: 14px; }
.ivp-select, .ivp-input { border: 1px solid var(--border, #e2e8f0); background: var(--surface, #fff); color: var(--text-main, #0f172a); border-radius: 8px; padding: 9px 11px; font-size: 14px; width: 100%; font-family: inherit; }
.ivp-select { width: auto; min-width: 170px; }
.ivp-input:focus, .ivp-select:focus { outline: none; border-color: var(--primary, #6366f1); box-shadow: 0 0 0 3px var(--primary-glow, rgba(99, 102, 241, .18)); }
.ivp-toggle { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-muted, #64748b); cursor: pointer; }
.ivp-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }

.ivp-avatar { width: 42px; height: 42px; border-radius: 10px; background: var(--primary-glow, rgba(99, 102, 241, .15)); color: var(--primary, #6366f1); display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 17px; flex-shrink: 0; }
.ivp-app-head { display: flex; gap: 12px; align-items: center; }
.ivp-posting { display: flex; flex-direction: column; gap: 12px; }
.ivp-link-title { background: none; border: 0; padding: 0; font-weight: 600; font-size: 15px; color: var(--text-main, #0f172a); cursor: pointer; text-align: left; }
.ivp-link-title:hover { color: var(--primary, #6366f1); }
.ivp-meta { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px; color: var(--text-muted, #64748b); }
.ivp-meta span { display: inline-flex; align-items: center; gap: 5px; }
.ivp-eligible { font-size: 12.5px; font-weight: 600; display: flex; align-items: flex-start; gap: 6px; padding: 7px 10px; border-radius: 8px; }
.ivp-eligible.ok { background: rgba(16, 185, 129, .1); color: #059669; }
.ivp-eligible.no { background: rgba(245, 158, 11, .12); color: #b45309; }
.ivp-posting-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: auto; padding-top: 10px; border-top: 1px solid var(--border, #e2e8f0); }

.ivp-offer-banner { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; background: rgba(245, 158, 11, .1); border: 1px solid rgba(245, 158, 11, .4); border-radius: 12px; padding: 12px 16px; margin-bottom: 14px; }
.ivp-offer-box { margin-top: 14px; background: rgba(245, 158, 11, .07); border-radius: 10px; padding: 14px; }
.ivp-offer-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 12px; }
.ivp-app-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 12px; }
.ivp-note { font-size: 13px; padding: 9px 12px; border-radius: 8px; background: var(--bg-canvas, #f1f5f9); display: flex; gap: 6px; align-items: flex-start; margin-top: 10px; }
.ivp-note-danger { background: rgba(239, 68, 68, .09); color: #b91c1c; }
.ivp-note-warning { background: rgba(245, 158, 11, .12); color: #92400e; display: block; }

.ivp-stepper { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 4px; margin-top: 14px; padding-bottom: 2px; }
.ivp-step { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 92px; font-size: 12px; color: var(--text-muted, #94a3b8); position: relative; }
.ivp-step:not(:last-child)::after { content: ''; flex: 1; height: 2px; background: var(--border, #e2e8f0); margin: 0 6px; min-width: 12px; }
.ivp-step.done:not(:last-child)::after { background: #10b981; }
.ivp-step-dot { width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--border, #e2e8f0); display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; flex-shrink: 0; background: var(--surface, #fff); }
.ivp-step.done .ivp-step-dot { background: #10b981; border-color: #10b981; color: #fff; }
.ivp-step.done { color: var(--text-main, #0f172a); }
.ivp-step.current .ivp-step-dot { border-color: var(--primary, #6366f1); color: var(--primary, #6366f1); }
.ivp-step.current { color: var(--primary, #6366f1); font-weight: 700; }
.ivp-step.failed .ivp-step-dot { background: #ef4444; border-color: #ef4444; color: #fff; }
.ivp-step.failed { color: #dc2626; font-weight: 700; }
.ivp-step-label { white-space: nowrap; }

.ivp-hero { display: grid; gap: 16px; }
.ivp-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.ivp-stat { background: var(--bg-canvas, #f8fafc); border-radius: 10px; padding: 10px 12px; display: grid; gap: 4px; }
.ivp-stat-value { font-size: 17px; font-weight: 700; }
.ivp-progress { height: 6px; background: var(--border, #e2e8f0); border-radius: 999px; overflow: hidden; }
.ivp-progress-bar { height: 100%; border-radius: 999px; transition: width .3s; }

.ivp-milestone { padding: 0; overflow: hidden; }
.ivp-milestone.locked { opacity: .75; }
.ivp-milestone-head { width: 100%; display: flex; align-items: center; gap: 12px; padding: 14px 16px; background: none; border: 0; cursor: pointer; color: inherit; }
.ivp-chevron { color: var(--text-muted, #64748b); transition: transform .15s; display: inline-flex; }
.ivp-chevron.open { transform: rotate(90deg); }
.ivp-task-list { border-top: 1px solid var(--border, #e2e8f0); }
.ivp-pad { padding: 10px 16px 0; }
.ivp-task { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-bottom: 1px solid var(--border, #e2e8f0); }
.ivp-task:last-child { border-bottom: 0; }
.ivp-task:hover { background: var(--bg-canvas, #f8fafc); }
.ivp-task-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; background: none; border: 0; padding: 0; cursor: pointer; color: inherit; }
.ivp-task-title { font-weight: 600; font-size: 14px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ivp-task-side { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

.ivp-overview { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 14px; align-items: start; }
.ivp-two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px; align-items: start; }
.ivp-todo, .ivp-check, .ivp-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.ivp-list { list-style: disc; padding-left: 18px; gap: 4px; }
.ivp-todo li { display: flex; align-items: center; gap: 10px; font-size: 13.5px; padding: 8px 10px; background: var(--bg-canvas, #f8fafc); border-radius: 8px; }
.ivp-check li { display: flex; align-items: center; gap: 10px; font-size: 13.5px; color: var(--text-muted, #64748b); }
.ivp-check li.ok { color: var(--text-main, #0f172a); }
.ivp-check-box { width: 20px; height: 20px; border-radius: 6px; border: 2px solid var(--border, #cbd5e1); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ivp-check li.ok .ivp-check-box { background: #10b981; border-color: #10b981; color: #fff; }

.ivp-weeks { display: grid; gap: 8px; }
.ivp-week { border: 1px solid var(--border, #e2e8f0); border-radius: 10px; padding: 10px 12px; display: grid; gap: 8px; }
.ivp-week.current { border-color: var(--primary, #6366f1); }
.ivp-week-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.ivp-week-form { display: grid; gap: 0; }
.ivp-mentor-note { margin-top: 6px; padding: 6px 10px; border-left: 3px solid var(--primary, #6366f1); background: var(--bg-canvas, #f8fafc); border-radius: 0 6px 6px 0; }

.ivp-review-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.ivp-thread { display: grid; gap: 8px; margin-bottom: 10px; max-height: 320px; overflow-y: auto; }
.ivp-msg { background: var(--surface, #fff); border: 1px solid var(--border, #e2e8f0); border-radius: 10px; padding: 8px 10px; font-size: 13px; max-width: 92%; }
.ivp-msg.mine { justify-self: end; background: var(--primary-glow, rgba(99, 102, 241, .1)); border-color: transparent; }
.ivp-msg-meta { display: flex; gap: 8px; flex-wrap: wrap; font-size: 11.5px; color: var(--text-muted, #64748b); margin-bottom: 2px; }
.ivp-composer { display: flex; gap: 8px; align-items: flex-end; }

.ivp-detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; font-size: 13.5px; }
.ivp-cert { display: flex; gap: 18px; align-items: flex-start; border-color: rgba(16, 185, 129, .4); }
.ivp-cert.revoked { border-color: rgba(239, 68, 68, .4); }
.ivp-cert-icon { width: 58px; height: 58px; border-radius: 14px; background: rgba(16, 185, 129, .12); color: #059669; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ivp-cert.revoked .ivp-cert-icon { background: rgba(239, 68, 68, .12); color: #dc2626; }

.ivp-empty { text-align: center; padding: 48px 20px; background: var(--surface, #fff); border: 1px dashed var(--border, #e2e8f0); border-radius: 12px; display: grid; gap: 8px; justify-items: center; }
.ivp-empty-icon { width: 52px; height: 52px; border-radius: 50%; background: var(--bg-canvas, #f1f5f9); color: var(--text-muted, #64748b); display: flex; align-items: center; justify-content: center; }
.ivp-empty-title { font-weight: 700; font-size: 16px; }
.ivp-skel { border-radius: 6px; background: linear-gradient(90deg, var(--bg-canvas, #f1f5f9) 25%, var(--border, #e2e8f0) 50%, var(--bg-canvas, #f1f5f9) 75%); background-size: 200% 100%; animation: ivp-shimmer 1.2s infinite; }
@keyframes ivp-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

.ivp-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, .45); z-index: 1050; display: flex; align-items: center; justify-content: center; padding: 16px; }
.ivp-overlay-right { justify-content: flex-end; padding: 0; align-items: stretch; }
.ivp-modal { background: var(--surface, #fff); color: var(--text-main, #0f172a); border-radius: 14px; width: 100%; max-height: 90vh; display: flex; flex-direction: column; box-shadow: 0 20px 50px rgba(0, 0, 0, .25); }
.ivp-modal-head, .ivp-drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; padding: 16px 18px; border-bottom: 1px solid var(--border, #e2e8f0); }
.ivp-modal-head h5, .ivp-drawer-head h5 { margin: 0; font-size: 17px; font-weight: 700; }
.ivp-modal-body { padding: 16px 18px; overflow-y: auto; }
.ivp-modal-foot { padding: 12px 18px; border-top: 1px solid var(--border, #e2e8f0); display: flex; justify-content: flex-end; gap: 8px; }
.ivp-drawer { background: var(--surface, #fff); color: var(--text-main, #0f172a); width: 100%; max-width: 560px; height: 100%; display: flex; flex-direction: column; box-shadow: -10px 0 40px rgba(0, 0, 0, .2); animation: ivp-slide .2s ease-out; }
.ivp-drawer-body { padding: 16px 18px; overflow-y: auto; flex: 1; }
.ivp-drawer-foot { position: sticky; bottom: -16px; background: var(--surface, #fff); padding: 12px 0; margin-top: 16px; border-top: 1px solid var(--border, #e2e8f0); display: flex; justify-content: flex-end; }
@keyframes ivp-slide { from { transform: translateX(30px); opacity: 0; } to { transform: none; opacity: 1; } }

.ivp-toast { position: fixed; right: 20px; bottom: 20px; z-index: 1100; display: flex; align-items: center; gap: 10px; padding: 11px 12px 11px 14px; border-radius: 10px; font-size: 13.5px; font-weight: 500; color: #fff; box-shadow: 0 10px 30px rgba(0, 0, 0, .2); max-width: min(440px, calc(100vw - 40px)); }
.ivp-toast .ivp-icon-btn { color: rgba(255, 255, 255, .85); }
.ivp-toast-success { background: #047857; }
.ivp-toast-error { background: #b91c1c; }

.ivp-timer-pill { display: inline-flex; align-items: center; gap: 8px; background: rgba(239, 68, 68, .1); color: #dc2626; border: 1px solid rgba(239, 68, 68, .3); padding: 7px 12px; border-radius: 999px; font-weight: 600; font-size: 13px; cursor: pointer; font-variant-numeric: tabular-nums; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ivp-pulse { width: 8px; height: 8px; border-radius: 50%; background: #ef4444; animation: ivp-pulse 1.2s infinite; flex-shrink: 0; }
@keyframes ivp-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .3; } }

@media (max-width: 860px) {
  .ivp-overview { grid-template-columns: 1fr; }
}
@media (max-width: 600px) {
  .ivp { padding: 12px; }
  .ivp-grid { grid-template-columns: 1fr; }
  .ivp-review-grid { grid-template-columns: 1fr; }
  .ivp-task { flex-wrap: wrap; }
  .ivp-task-side { width: 100%; justify-content: flex-end; }
  .ivp-milestone-head > div:last-child { display: none; }
  .ivp-select { width: 100%; }
  .ivp-cert { flex-direction: column; }
  .ivp-composer { flex-direction: column; align-items: stretch; }
}
`;


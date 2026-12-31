import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient from '../services/api';

const POLL_MS = 60 * 1000;

const ICONS = {
  warning: { icon: 'fa-triangle-exclamation', bg: '#FEF3C7', fg: '#D97706' },
  danger: { icon: 'fa-circle-exclamation', bg: '#FEE2E2', fg: '#DC2626' },
  academic: { icon: 'fa-graduation-cap', bg: '#EDE9FE', fg: '#7C3AED' },
  lms: { icon: 'fa-book-open', bg: '#EDE9FE', fg: '#7C3AED' },
  success: { icon: 'fa-circle-check', bg: '#DCFCE7', fg: '#16A34A' },
  info: { icon: 'fa-circle-info', bg: '#EFF6FF', fg: '#2563EB' },
};

function timeAgo(value) {
  const t = new Date(value).getTime();
  if (!t) return '';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(t).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Header bell with unread count and a dropdown list.
 * scope "college" → /notifications (college users: admin, staff, faculty, students, parents).
 * scope "platform" → /platform-notifications (Super Admin and content creators).
 */
export default function NotificationBell({ scope = 'college', buttonStyle, iconSize = 16 }) {
  const base = scope === 'platform' ? '/platform-notifications' : '/notifications';
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get(base);
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setItems(list);
      setError('');
    } catch {
      setError('Could not load notifications.');
    }
  }, [base]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, POLL_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    window.addEventListener('unilms_notifications_updated', onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('unilms_notifications_updated', onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const unread = items.filter((n) => !n.isRead).length;

  const markOne = async (n) => {
    if (n.isRead) return;
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    try {
      await apiClient.patch(`${base}/${n.id}/read`);
      window.dispatchEvent(new Event('unilms_notifications_updated'));
    } catch {
      load();
    }
  };

  const markAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    try {
      await apiClient.patch(`${base}/mark-all-read`);
      window.dispatchEvent(new Event('unilms_notifications_updated'));
    } catch {
      load();
    }
  };

  return (
    <div ref={ref} className="notification-bell" style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        title="Notifications"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '36px',
          height: '36px',
          borderRadius: '10px',
          border: '1px solid var(--border-color, rgba(0,0,0,0.1))',
          background: 'var(--bg-card, transparent)',
          color: 'var(--text-secondary, inherit)',
          cursor: 'pointer',
          flexShrink: 0,
          ...buttonStyle,
        }}
      >
        <i className="fa-solid fa-bell" style={{ fontSize: `${iconSize}px` }}></i>
        {unread > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-5px',
              right: '-5px',
              minWidth: '17px',
              height: '17px',
              padding: '0 4px',
              borderRadius: '9px',
              background: '#EF4444',
              color: '#fff',
              fontSize: '12px',
              fontWeight: 700,
              lineHeight: '17px',
              textAlign: 'center',
              border: '1.5px solid #fff',
              boxSizing: 'content-box',
            }}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            right: 0,
            width: '360px',
            maxWidth: 'calc(100vw - 24px)',
            background: 'var(--bg-card, #ffffff)',
            color: 'var(--text-main, #0F172A)',
            border: '1px solid var(--border-color, rgba(0,0,0,0.1))',
            borderRadius: '14px',
            boxShadow: '0 16px 36px rgba(0,0,0,0.16)',
            padding: '12px',
            zIndex: 9999,
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', marginBottom: '8px', borderBottom: '1px solid var(--border-color, rgba(0,0,0,0.08))' }}>
            <div style={{ fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              Notifications
              {unread > 0 && (
                <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', fontSize: '12px', fontWeight: 700, padding: '1px 7px', borderRadius: '10px' }}>{unread} new</span>
              )}
            </div>
            {unread > 0 && (
              <button type="button" onClick={markAll} style={{ background: 'none', border: 'none', color: 'var(--c-brand)', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                Mark all read
              </button>
            )}
          </div>

          <div style={{ maxHeight: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {error && items.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '20px 10px', fontSize: '12.5px', color: 'var(--c-danger-fg)' }}>
                {error}{' '}
                <button type="button" onClick={load} style={{ background: 'none', border: 'none', color: 'var(--c-brand)', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                  Retry
                </button>
              </div>
            ) : items.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 10px', fontSize: '12.5px', color: 'var(--text-muted, #64748B)' }}>
                <i className="fa-solid fa-check-double" style={{ fontSize: '22px', color: 'var(--c-success-fg)', display: 'block', marginBottom: '8px' }}></i>
                You're all caught up.
              </div>
            ) : (
              items.map((n) => {
                const look = ICONS[n.type] || ICONS.info;
                return (
                  <button
                    type="button"
                    key={n.id}
                    onClick={() => markOne(n)}
                    style={{
                      display: 'flex',
                      gap: '10px',
                      width: '100%',
                      textAlign: 'left',
                      padding: '9px 10px',
                      borderRadius: '10px',
                      cursor: n.isRead ? 'default' : 'pointer',
                      color: 'inherit',
                      background: n.isRead ? 'transparent' : 'rgba(124, 58, 237, 0.06)',
                      border: n.isRead ? '1px solid var(--border-color, rgba(0,0,0,0.06))' : '1px solid rgba(124, 58, 237, 0.25)',
                    }}
                    title={n.isRead ? '' : 'Mark as read'}
                  >
                    <span style={{ width: '28px', height: '28px', borderRadius: '8px', background: look.bg, color: look.fg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', flexShrink: 0 }}>
                      <i className={`fa-solid ${look.icon}`}></i>
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ fontWeight: n.isRead ? 600 : 800, fontSize: '12.5px' }}>{n.title}</span>
                        {!n.isRead && <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--c-brand)', marginTop: '5px', flexShrink: 0 }}></span>}
                      </span>
                      <span style={{ display: 'block', fontSize: '12px', lineHeight: 1.45, color: 'var(--text-secondary, #475569)', marginTop: '2px', overflowWrap: 'anywhere' }}>{n.message}</span>
                      <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted, #94A3B8)', marginTop: '4px' }}>{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

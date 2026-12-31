import React, { useEffect, useState } from 'react';
import apiClient from '../services/api';

/**
 * Institution-side renewal banner (shown inside the college admin portal).
 * Data comes from GET /tenants/subscription (real subscription end date, grace period,
 * plan student limit). Shown only when action is needed:
 *  - subscription ends within 30 days
 *  - subscription ended and the institution is in its grace period
 *  - active students at 90%+ of the plan limit
 */
const formatDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '');

const SubscriptionBanner = () => {
  const [info, setInfo] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .get('/tenants/subscription')
      .then((res) => {
        if (active) setInfo(res);
      })
      .catch(() => {
        // Banner is informational; never block the page if this call fails.
      });
    return () => {
      active = false;
    };
  }, []);

  if (!info || dismissed) return null;

  const messages = [];
  let tone = 'info';

  if (info.inGracePeriod) {
    tone = 'danger';
    messages.push(
      `Your subscription ended on ${formatDate(info.subscriptionEndDate)}. Access continues only until ${formatDate(info.graceEndsAt)} — please renew to avoid your institution being locked.`
    );
  } else if (typeof info.daysRemaining === 'number' && info.daysRemaining >= 0 && info.daysRemaining <= 30) {
    tone = info.daysRemaining <= 7 ? 'danger' : 'warning';
    messages.push(
      `Your ${info.planName || ''} subscription ends on ${formatDate(info.subscriptionEndDate)} (${info.daysRemaining} day${info.daysRemaining === 1 ? '' : 's'} left). Please contact the UniLMS team to renew.`
    );
  }

  if (info.maxStudents && info.maxStudents < 999999 && info.studentCount >= Math.floor(info.maxStudents * 0.9)) {
    if (tone === 'info') tone = 'warning';
    messages.push(
      `Student limit: ${info.studentCount} of ${info.maxStudents} used on the ${info.planName || 'current'} plan. Upgrade the plan to add more students.`
    );
  }

  if (messages.length === 0) return null;

  const palette = {
    danger: { bg: 'rgba(239, 68, 68, 0.08)', border: 'rgba(239, 68, 68, 0.35)', color: 'var(--c-danger-fg)', icon: 'fa-solid fa-triangle-exclamation' },
    warning: { bg: 'rgba(245, 158, 11, 0.10)', border: 'rgba(245, 158, 11, 0.35)', color: 'var(--c-warning-fg)', icon: 'fa-solid fa-hourglass-half' },
    info: { bg: 'rgba(59, 130, 246, 0.08)', border: 'rgba(59, 130, 246, 0.3)', color: '#1d4ed8', icon: 'fa-solid fa-circle-info' },
  }[tone];

  return (
    <div
      role="alert"
      style={{
        margin: '12px 0',
        padding: '12px 16px',
        borderRadius: '12px',
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.color,
        display: 'flex',
        gap: '12px',
        alignItems: 'flex-start',
        fontSize: '13px',
        fontWeight: 600,
        lineHeight: 1.5,
      }}
    >
      <i className={palette.icon} style={{ marginTop: '3px' }}></i>
      <div style={{ flex: 1 }}>
        {messages.map((m) => (
          <div key={m}>{m}</div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
        style={{ background: 'transparent', border: 'none', color: palette.color, cursor: 'pointer', fontSize: '14px', padding: 0 }}
      >
        <i className="fa-solid fa-xmark"></i>
      </button>
    </div>
  );
};

export default SubscriptionBanner;

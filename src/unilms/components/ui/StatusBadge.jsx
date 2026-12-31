import React from 'react';

const STATUS_MAP = {
    paid: 'success',
    active: 'success',
    present: 'success',
    approved: 'success',
    published: 'success',
    'published & live': 'success',
    completed: 'success',
    cleared: 'success',
    valid: 'success',
    done: 'success',

    pending: 'warning',
    partial: 'warning',
    draft: 'neutral',
    'in review': 'info',
    in_review: 'info',
    under_review: 'info',
    scheduled: 'info',
    open: 'info',
    submitted: 'info',

    failed: 'danger',
    overdue: 'danger',
    absent: 'danger',
    rejected: 'danger',
    cancelled: 'danger',
    debarred: 'danger',
    detained: 'danger',
    hold: 'danger',
};

const LABEL_NORMALIZE = {
    'Published & Live': 'Published',
};

/**
 * Unified pill status badge mapped to palette status tokens.
 */
export function StatusBadge({ status, tone, children }) {
    const raw = String(status ?? children ?? '').trim();
    const display = LABEL_NORMALIZE[raw] || raw;
    const resolvedTone = tone || STATUS_MAP[raw.toLowerCase()] || 'neutral';

    return (
        <span className={`ui-badge ui-badge--${resolvedTone}`}>
            {display}
        </span>
    );
}

export default StatusBadge;

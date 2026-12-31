import React from 'react';

/**
 * Standard empty state: centred icon, one sentence, and primary action button.
 */
export function EmptyState({ icon = 'fa-solid fa-inbox', message, actionLabel, onAction }) {
    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '40px 24px',
                color: 'var(--c-text-muted)',
                gap: 12,
            }}
        >
            <div
                style={{
                    width: 44,
                    height: 44,
                    borderRadius: 'var(--r-pill)',
                    background: 'var(--c-surface-subtle)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '15px',
                    color: 'var(--c-text-muted)',
                }}
                aria-hidden="true"
            >
                <i className={icon} />
            </div>
            <div style={{ fontSize: 'var(--fs-body)', color: 'var(--c-text)' }}>{message}</div>
            {actionLabel && onAction && (
                <button type="button" className="ui-btn ui-btn--primary" onClick={onAction}>
                    {actionLabel}
                </button>
            )}
        </div>
    );
}

export default EmptyState;

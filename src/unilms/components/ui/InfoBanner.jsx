import React, { useState } from 'react';

/**
 * Actionable one-line banner (info or warning), dismissible with localStorage persistence.
 */
export function InfoBanner({ storageKey, tone = 'info', children, action }) {
    const [dismissed, setDismissed] = useState(() => {
        if (!storageKey) return false;
        try {
            return localStorage.getItem(`unilms_banner_${storageKey}`) === '1';
        } catch {
            return false;
        }
    });

    if (dismissed) return null;

    const isWarning = tone === 'warning';
    const fg = isWarning ? 'var(--c-warning-fg)' : 'var(--c-info-fg)';
    const bg = isWarning ? 'var(--c-warning-bg)' : 'var(--c-info-bg)';

    const handleClose = () => {
        setDismissed(true);
        if (storageKey) {
            try {
                localStorage.setItem(`unilms_banner_${storageKey}`, '1');
            } catch {
                // ignore storage errors
            }
        }
    };

    return (
        <div
            role="status"
            style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 14px',
                borderRadius: 'var(--r-control)',
                background: bg,
                color: fg,
                border: '1px solid var(--c-border)',
                fontSize: 'var(--fs-table)',
                marginBottom: 16,
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <i
                    className={isWarning ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-circle-info'}
                    aria-hidden="true"
                />
                <span>{children}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                {action}
                {storageKey && (
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label="Dismiss notice"
                        style={{
                            background: 'transparent',
                            border: 'none',
                            color: fg,
                            cursor: 'pointer',
                            padding: 4,
                            lineHeight: 1,
                        }}
                    >
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                    </button>
                )}
            </div>
        </div>
    );
}

export default InfoBanner;

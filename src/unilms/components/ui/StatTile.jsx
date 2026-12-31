import React from 'react';

/**
 * Calm neutral stat tile: 12.5px muted label, 24px strong tabular number,
 * optional 12px helper line, optional 18px muted icon.
 */
export function StatTile({ label, value, helper, helperTone = 'muted', icon }) {
    const toneColor =
        helperTone === 'danger' ? 'var(--c-danger-fg)'
            : helperTone === 'warning' ? 'var(--c-warning-fg)'
                : helperTone === 'success' ? 'var(--c-success-fg)'
                    : 'var(--c-text-muted)';

    return (
        <div
            style={{
                background: 'var(--c-surface)',
                border: '1px solid var(--c-border)',
                borderRadius: 'var(--r-card)',
                boxShadow: 'var(--c-shadow-card)',
                padding: 16,
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
            }}
        >
            <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 'var(--fs-label)', color: 'var(--c-text-muted)', fontWeight: 500, marginBottom: 4 }}>
                    {label}
                </div>
                <div
                    style={{
                        fontSize: 'var(--fs-stat)',
                        fontWeight: 700,
                        lineHeight: 1.2,
                        fontVariantNumeric: 'tabular-nums',
                        color: 'var(--c-text-strong)',
                    }}
                >
                    {value}
                </div>
                {helper && (
                    <div style={{ fontSize: 'var(--fs-caption)', fontWeight: 500, color: toneColor, marginTop: 4 }}>
                        {helper}
                    </div>
                )}
            </div>
            {icon && (
                <div
                    style={{
                        width: 36,
                        height: 36,
                        borderRadius: 'var(--r-control)',
                        background: 'var(--c-surface-subtle)',
                        color: 'var(--c-text-muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '15px',
                        flexShrink: 0,
                    }}
                    aria-hidden="true"
                >
                    <i className={icon} />
                </div>
            )}
        </div>
    );
}

export default StatTile;

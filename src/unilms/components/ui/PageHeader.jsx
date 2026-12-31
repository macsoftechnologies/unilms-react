import React, { useState } from 'react';

/**
 * Standard single-row page header: 22px title, optional 1-line subtitle,
 * optional breadcrumb, optional help tooltip, and at most 2 visible action buttons + "More" menu.
 */
export function PageHeader({
    title,
    subtitle,
    breadcrumb,
    helpText,
    actions = [],
    children,
}) {
    const [moreOpen, setMoreOpen] = useState(false);
    const visibleActions = actions.slice(0, 2);
    const overflowActions = actions.slice(2);

    return (
        <header className="ui-page-header">
            <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                {breadcrumb && (
                    <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--c-text-muted)', marginBottom: 4 }}>
                        {breadcrumb}
                    </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h1 className="ui-page-header-title">{title}</h1>
                    {helpText && (
                        <span
                            title={helpText}
                            aria-label={helpText}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 20,
                                height: 20,
                                borderRadius: 'var(--r-pill)',
                                border: '1px solid var(--c-border)',
                                color: 'var(--c-text-muted)',
                                fontSize: 'var(--fs-caption)',
                                cursor: 'help',
                                flexShrink: 0,
                            }}
                        >
                            <i className="fa-solid fa-info" aria-hidden="true" style={{ fontSize: 12 }} />
                        </span>
                    )}
                </div>
                {subtitle && <p className="ui-page-header-subtitle">{subtitle}</p>}
            </div>

            {(visibleActions.length > 0 || overflowActions.length > 0 || children) && (
                <div className="ui-page-header-actions" style={{ position: 'relative' }}>
                    {children}
                    {visibleActions.map((act, idx) => (
                        <button
                            key={idx}
                            type="button"
                            className={`ui-btn ${act.variant === 'primary' ? 'ui-btn--primary' : 'ui-btn--secondary'}`}
                            onClick={act.onClick}
                            disabled={act.disabled}
                            data-testid={act.testId}
                        >
                            {act.icon && <i className={act.icon} aria-hidden="true" />}
                            <span>{act.label}</span>
                        </button>
                    ))}
                    {overflowActions.length > 0 && (
                        <div style={{ position: 'relative' }}>
                            <button
                                type="button"
                                className="ui-btn ui-btn--secondary"
                                onClick={() => setMoreOpen((v) => !v)}
                                aria-expanded={moreOpen}
                                aria-label="More actions"
                            >
                                <span>More</span>
                                <i className="fa-solid fa-chevron-down" aria-hidden="true" style={{ fontSize: 12 }} />
                            </button>
                            {moreOpen && (
                                <div
                                    style={{
                                        position: 'absolute',
                                        right: 0,
                                        top: 'calc(100% + 4px)',
                                        minWidth: 180,
                                        background: 'var(--c-surface)',
                                        border: '1px solid var(--c-border)',
                                        borderRadius: 'var(--r-control)',
                                        boxShadow: 'var(--c-shadow-modal)',
                                        padding: 4,
                                        zIndex: 50,
                                    }}
                                    onMouseLeave={() => setMoreOpen(false)}
                                >
                                    {overflowActions.map((act, idx) => (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => { setMoreOpen(false); act.onClick?.(); }}
                                            disabled={act.disabled}
                                            data-testid={act.testId}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 8,
                                                width: '100%',
                                                padding: '8px 12px',
                                                border: 'none',
                                                background: 'transparent',
                                                color: act.danger ? 'var(--c-danger-fg)' : 'var(--c-text-strong)',
                                                fontSize: 'var(--fs-body)',
                                                borderRadius: 6,
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                            }}
                                        >
                                            {act.icon && <i className={act.icon} aria-hidden="true" />}
                                            <span>{act.label}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </header>
    );
}

export default PageHeader;

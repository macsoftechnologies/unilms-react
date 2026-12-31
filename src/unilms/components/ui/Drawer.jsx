import React, { useEffect, useId } from 'react';

/**
 * Shared right-side drawer (md = 480px, lg = 720px; full-screen on phones).
 */
export function Drawer({
    open,
    onClose,
    title,
    subtitle,
    badge,
    size = 'md',
    dirty = false,
    footer,
    children,
}) {
    const titleId = useId();
    const sizeClass = size === 'lg' ? 'ui-drawer--lg' : 'ui-drawer--md';

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (dirty && !window.confirm('Discard unsaved changes?')) return;
                onClose?.();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, dirty, onClose]);

    const requestClose = () => {
        if (dirty && !window.confirm('Discard unsaved changes?')) return;
        onClose?.();
    };

    if (!open) return null;

    return (
        <div
            className="drawer-overlay active"
            role="presentation"
            onClick={(e) => {
                if (e.target === e.currentTarget) requestClose();
            }}
        >
            <div
                className={`drawer-content ${sizeClass}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div className="drawer-header">
                    <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <h3 id={titleId}>{title}</h3>
                            {badge}
                        </div>
                        {subtitle && (
                            <div style={{ fontSize: 'var(--fs-table)', color: 'var(--c-text-muted)', marginTop: 2 }}>
                                {subtitle}
                            </div>
                        )}
                    </div>
                    <button type="button" className="btn-close" aria-label="Close" onClick={requestClose}>
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                    </button>
                </div>
                <div className="drawer-body" style={{ padding: 24, overflowY: 'auto', flex: '1 1 auto' }}>
                    {children}
                </div>
                {footer && (
                    <div
                        className="drawer-footer"
                        style={{
                            padding: '16px 24px',
                            borderTop: '1px solid var(--c-border)',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: 12,
                            background: 'var(--c-surface)',
                            position: 'sticky',
                            bottom: 0,
                        }}
                    >
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}

export default Drawer;

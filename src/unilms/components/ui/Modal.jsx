import React, { useEffect, useId, useRef } from 'react';

/**
 * Shared accessible centre modal built on native <dialog> (Modern Web Guidance).
 * Sizes: sm (420px), md (560px), lg (760px).
 */
export function Modal({
    open,
    onClose,
    title,
    subtitle,
    size = 'md',
    dirty = false,
    footer,
    children,
}) {
    const dialogRef = useRef(null);
    const titleId = useId();
    const sizeClass = size === 'sm' ? 'ui-modal--sm' : size === 'lg' ? 'ui-modal--lg' : 'ui-modal--md';

    useEffect(() => {
        const el = dialogRef.current;
        if (!el) return;
        if (open) {
            if (!el.open) el.showModal();
        } else if (el.open) {
            el.close();
        }
    }, [open]);

    const requestClose = () => {
        if (dirty && !window.confirm('Discard unsaved changes?')) {
            return;
        }
        onClose?.();
    };

    const handleCancel = (e) => {
        e.preventDefault();
        requestClose();
    };

    const handleBackdropClick = (e) => {
        const el = dialogRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        if (outside) requestClose();
    };

    if (!open) return null;

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            onCancel={handleCancel}
            onClick={handleBackdropClick}
            className={`modal-content ${sizeClass}`}
            style={{
                padding: 0,
                border: '1px solid var(--c-border)',
                borderRadius: 'var(--r-modal)',
                background: 'var(--c-surface)',
                color: 'var(--c-text)',
                boxShadow: 'var(--c-shadow-modal)',
                maxHeight: '85vh',
                margin: 'auto',
                width: '100%',
            }}
        >
            <div className="modal-header">
                <div style={{ minWidth: 0 }}>
                    <h2 id={titleId} style={{ margin: 0, fontSize: 'var(--fs-section)', fontWeight: 600, color: 'var(--c-text-strong)' }}>
                        {title}
                    </h2>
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
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-footer">{footer}</div>}
        </dialog>
    );
}

export default Modal;

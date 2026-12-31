import React, { useState } from 'react';

/**
 * Row action standard: one visible main text action + a "..." menu for secondary actions.
 * Destructive items render last in danger colour.
 */
export function RowActionMenu({ primary, items = [] }) {
    const [open, setOpen] = useState(false);

    return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, position: 'relative' }}>
            {primary && (
                <button
                    type="button"
                    className="ui-btn ui-btn--ghost"
                    style={{ height: 30, padding: '0 10px', fontSize: 'var(--fs-label)' }}
                    onClick={primary.onClick}
                    disabled={primary.disabled}
                    data-testid={primary.testId}
                >
                    {primary.label}
                </button>
            )}
            {items.length > 0 && (
                <>
                    <button
                        type="button"
                        className="ui-btn ui-btn--ghost"
                        style={{ height: 30, width: 30, padding: 0, color: 'var(--c-text-muted)' }}
                        aria-label="Row actions"
                        aria-expanded={open}
                        onClick={() => setOpen((v) => !v)}
                    >
                        <i className="fa-solid fa-ellipsis" aria-hidden="true" />
                    </button>
                    {open && (
                        <div
                            style={{
                                position: 'absolute',
                                right: 0,
                                top: 'calc(100% + 4px)',
                                minWidth: 170,
                                background: 'var(--c-surface)',
                                border: '1px solid var(--c-border)',
                                borderRadius: 'var(--r-control)',
                                boxShadow: 'var(--c-shadow-modal)',
                                padding: 4,
                                zIndex: 60,
                            }}
                            onMouseLeave={() => setOpen(false)}
                        >
                            {items.map((item, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => { setOpen(false); item.onClick?.(); }}
                                    disabled={item.disabled}
                                    data-testid={item.testId}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        width: '100%',
                                        padding: '8px 10px',
                                        border: 'none',
                                        background: 'transparent',
                                        color: item.danger ? 'var(--c-danger-fg)' : 'var(--c-text-strong)',
                                        fontSize: 'var(--fs-table)',
                                        borderRadius: 6,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                    }}
                                >
                                    {item.icon && <i className={item.icon} aria-hidden="true" style={{ width: 16 }} />}
                                    <span>{item.label}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

export default RowActionMenu;

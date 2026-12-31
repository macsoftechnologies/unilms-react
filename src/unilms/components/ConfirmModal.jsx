import React, { useState, useEffect, useCallback } from 'react';

/**
 * UniLMS Enterprise Standard Confirmation Dialog
 * Supports 4 semantic variants:
 * - 'primary' (Purple/Indigo) -> Standard saves, additions, schedule creations
 * - 'success' (Emerald)        -> Final publishes, fee collections, grade approvals
 * - 'warning' (Amber)          -> Overwrite changes, gate bypasses, exam submissions
 * - 'danger'  (Rose/Red)       -> Deletions, rejections, revocations, cancellations
 */
export const ConfirmModal = ({
  isOpen,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed with this operation?',
  details = null,
  confirmText = 'Confirm & Proceed',
  cancelText = 'Cancel',
  variant = 'primary',
  icon = null,
  loading = false,
  promptMode = false,
  placeholder = '',
  defaultValue = '',
  required = false,
  onConfirm,
  onCancel
}) => {
  const [inputValue, setInputValue] = useState(defaultValue || '');
  const [inputError, setInputError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setInputValue(defaultValue || '');
      setInputError('');
    }
  }, [isOpen, defaultValue]);

  const submitAction = useCallback(() => {
    if (loading) return;
    if (promptMode) {
      if (required && !String(inputValue || '').trim()) {
        setInputError('This field is required.');
        return;
      }
      onConfirm && onConfirm(inputValue);
    } else {
      onConfirm && onConfirm();
    }
  }, [loading, promptMode, required, inputValue, onConfirm]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onCancel && onCancel();
      } else if (e.key === 'Enter' && !loading) {
        submitAction();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, submitAction, onCancel]);

  if (!isOpen) return null;

  const variantStyles = {
    primary: {
      bgIcon: 'var(--c-brand-tint)',
      colorIcon: 'var(--c-brand)',
      defaultIcon: 'fa-solid fa-circle-question',
      btnBg: 'var(--c-brand)',
      btnBorder: 'var(--c-brand)',
      btnColor: '#FFFFFF',
    },
    success: {
      bgIcon: 'var(--c-success-bg)',
      colorIcon: 'var(--c-success-fg)',
      defaultIcon: 'fa-solid fa-circle-check',
      btnBg: 'var(--c-success-fg)',
      btnBorder: 'var(--c-success-fg)',
      btnColor: '#FFFFFF',
    },
    warning: {
      bgIcon: 'var(--c-warning-bg)',
      colorIcon: 'var(--c-warning-fg)',
      defaultIcon: 'fa-solid fa-triangle-exclamation',
      btnBg: 'var(--c-warning-fg)',
      btnBorder: 'var(--c-warning-fg)',
      btnColor: '#FFFFFF',
    },
    danger: {
      bgIcon: 'var(--c-danger-bg)',
      colorIcon: 'var(--c-danger-fg)',
      defaultIcon: 'fa-solid fa-trash-can',
      btnBg: 'var(--c-danger-fg)',
      btnBorder: 'var(--c-danger-fg)',
      btnColor: '#FFFFFF',
    }
  };

  const currentTheme = variantStyles[variant] || variantStyles.primary;
  const displayIcon = icon || currentTheme.defaultIcon;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(2px)',
        WebkitBackdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onCancel && onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          background: 'var(--c-surface)',
          border: '1px solid var(--c-border)',
          borderRadius: 'var(--r-modal)',
          width: '100%',
          maxWidth: '420px',
          boxShadow: 'var(--c-shadow-modal)',
          overflow: 'hidden',
          position: 'relative'
        }}
      >
        <div style={{ padding: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: 'var(--r-pill)',
                background: currentTheme.bgIcon,
                color: currentTheme.colorIcon,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px',
                flexShrink: 0
              }}
            >
              <i className={displayIcon}></i>
            </div>
            <h3
              style={{
                margin: 0,
                fontSize: 'var(--fs-section)',
                fontWeight: 600,
                color: 'var(--c-text-strong)',
                lineHeight: 1.4
              }}
            >
              {title}
            </h3>
          </div>

          <p
            style={{
              margin: '0 0 16px 0',
              fontSize: 'var(--fs-body)',
              color: 'var(--c-text)',
              lineHeight: 1.5
            }}
          >
            {message}
          </p>

          {/* Optional Details Box / Change Summary */}
          {details && (
            <div
              style={{
                background: 'var(--c-surface-subtle)',
                border: '1px solid var(--c-border)',
                borderRadius: 'var(--r-control)',
                padding: '12px',
                marginBottom: '16px',
                fontSize: 'var(--fs-table)',
                color: 'var(--c-text)'
              }}
            >
              {typeof details === 'string' ? (
                <div>{details}</div>
              ) : Array.isArray(details) ? (
                <ul style={{ margin: 0, paddingLeft: '18px' }}>
                  {details.map((d, i) => (
                    <li key={i} style={{ marginBottom: i === details.length - 1 ? 0 : '4px' }}>
                      {d}
                    </li>
                  ))}
                </ul>
              ) : (
                details
              )}
            </div>
          )}

          {/* Optional Prompt Input Box */}
          {promptMode && (
            <div style={{ marginBottom: '16px' }}>
              <input
                type="text"
                autoFocus
                value={inputValue}
                placeholder={placeholder}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (inputError) setInputError('');
                }}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '8px 12px',
                  minHeight: '40px',
                  borderRadius: 'var(--r-control)',
                  border: inputError ? '1px solid var(--c-danger-fg)' : '1px solid var(--c-border)',
                  background: 'var(--input-bg)',
                  color: 'var(--c-text-strong)',
                  fontSize: 'var(--fs-body)',
                  outline: 'none'
                }}
              />
              {inputError && (
                <div style={{ marginTop: '6px', fontSize: 'var(--fs-caption)', color: 'var(--c-danger-fg)', fontWeight: 500 }}>
                  {inputError}
                </div>
              )}
            </div>
          )}

          {/* Actions Footer */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px', marginTop: '20px' }}>
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="ui-btn ui-btn--secondary"
              style={{ cursor: loading ? 'not-allowed' : 'pointer' }}
            >
              {cancelText}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={submitAction}
              className="ui-btn"
              style={{
                background: currentTheme.btnBg,
                borderColor: currentTheme.btnBorder,
                color: currentTheme.btnColor,
                cursor: loading ? 'not-allowed' : 'pointer'
              }}
            >
              {loading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i>
                  <span>Processing...</span>
                </>
              ) : (
                confirmText
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * useConfirmDialog Hook
 * Allows any React component across all 5 modules to trigger an enterprise confirmation modal
 * asynchronously with `const ok = await confirm({ title, message, ... })`.
 */
export const useConfirmDialog = () => {
  const [dialogState, setDialogState] = useState({
    isOpen: false,
    title: '',
    message: '',
    details: null,
    confirmText: 'Confirm & Proceed',
    cancelText: 'Cancel',
    variant: 'primary',
    icon: null,
    promptMode: false,
    placeholder: '',
    defaultValue: '',
    required: false,
    resolve: null
  });

  const confirm = useCallback((options = {}) => {
    return new Promise((resolve) => {
      setDialogState({
        isOpen: true,
        title: options.title || 'Confirm Action',
        message: options.message || 'Are you sure you want to proceed?',
        details: options.details || null,
        confirmText: options.confirmText || options.confirmLabel || 'Confirm & Proceed',
        cancelText: options.cancelText || 'Cancel',
        variant: options.variant || (options.isDestructive ? 'danger' : 'primary'),
        icon: options.icon || null,
        promptMode: false,
        placeholder: '',
        defaultValue: '',
        required: false,
        onConfirmCb: options.onConfirm,
        resolve
      });
    });
  }, []);

  const promptDialog = useCallback((options = {}) => {
    return new Promise((resolve) => {
      setDialogState({
        isOpen: true,
        title: options.title || 'Enter Details',
        message: options.message || '',
        details: options.details || null,
        confirmText: options.confirmText || options.confirmLabel || 'Submit',
        cancelText: options.cancelText || 'Cancel',
        variant: options.variant || options.confirmVariant || (options.isDestructive ? 'danger' : 'primary'),
        icon: options.icon || null,
        promptMode: true,
        placeholder: options.placeholder || '',
        defaultValue: options.defaultValue || '',
        required: Boolean(options.required),
        onConfirmCb: null,
        resolve
      });
    });
  }, []);

  const handleConfirm = useCallback(async (promptVal) => {
    if (dialogState.promptMode) {
      if (dialogState.resolve) dialogState.resolve(promptVal ?? '');
      setDialogState((prev) => ({ ...prev, isOpen: false }));
      return;
    }
    if (dialogState.onConfirmCb) {
      try {
        await dialogState.onConfirmCb();
      } catch (err) {
        console.error('Confirm callback error:', err);
      }
    }
    if (dialogState.resolve) dialogState.resolve(true);
    setDialogState((prev) => ({ ...prev, isOpen: false }));
  }, [dialogState]);

  const handleCancel = useCallback(() => {
    if (dialogState.resolve) dialogState.resolve(dialogState.promptMode ? null : false);
    setDialogState((prev) => ({ ...prev, isOpen: false }));
  }, [dialogState]);

  const ConfirmDialog = useCallback(() => {
    return (
      <ConfirmModal
        isOpen={dialogState.isOpen}
        title={dialogState.title}
        message={dialogState.message}
        details={dialogState.details}
        confirmText={dialogState.confirmText}
        cancelText={dialogState.cancelText}
        variant={dialogState.variant}
        icon={dialogState.icon}
        promptMode={dialogState.promptMode}
        placeholder={dialogState.placeholder}
        defaultValue={dialogState.defaultValue}
        required={dialogState.required}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    );
  }, [dialogState, handleConfirm, handleCancel]);

  return {
    confirm,
    confirmAction: confirm,
    promptDialog,
    ConfirmDialog,
    ConfirmModal: ConfirmDialog
  };
};

export default ConfirmModal;

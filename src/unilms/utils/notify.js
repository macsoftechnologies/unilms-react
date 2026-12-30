/**
 * In-app toast and modal dialog helpers to replace browser alert(), confirm(), and prompt().
 */

function getToastContainer() {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById('unilms-toast-container');
  if (!el) {
    el = document.createElement('div');
    el.id = 'unilms-toast-container';
    el.style.cssText =
      'position:fixed;bottom:20px;right:20px;z-index:99999;display:flex;flex-direction:column;gap:10px;max-width:420px;pointer-events:none;';
    document.body.appendChild(el);
  }
  return el;
}

export function notify(message, type = 'info', duration = 4500) {
  const container = getToastContainer();
  if (!container) return;

  const palette = {
    success: { bg: '#ECFDF5', border: '#A7F3D0', text: '#065F46', icon: 'fa-circle-check' },
    error: { bg: '#FEF2F2', border: '#FECACA', text: '#991B1B', icon: 'fa-circle-exclamation' },
    warning: { bg: '#FFFBEB', border: '#FDE68A', text: '#92400E', icon: 'fa-triangle-exclamation' },
    info: { bg: '#EFF6FF', border: '#BFDBFE', text: '#1E40AF', icon: 'fa-circle-info' },
  }[type] || { bg: '#EFF6FF', border: '#BFDBFE', text: '#1E40AF', icon: 'fa-circle-info' };

  const toast = document.createElement('div');
  toast.setAttribute('role', 'alert');
  toast.style.cssText = `pointer-events:auto;background:${palette.bg};color:${palette.text};border:1px solid ${palette.border};border-radius:10px;padding:12px 14px;box-shadow:0 10px 25px rgba(15,23,42,0.12);font-size:13.5px;font-weight:600;display:flex;align-items:flex-start;gap:10px;line-height:1.4;white-space:pre-line;`;

  const iconEl = document.createElement('i');
  iconEl.className = `fa-solid ${palette.icon}`;
  iconEl.style.marginTop = '2px';

  const textEl = document.createElement('span');
  textEl.style.flex = '1';
  textEl.textContent = String(message ?? '');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.style.cssText =
    'background:none;border:none;color:inherit;font-size:18px;line-height:1;cursor:pointer;padding:0 2px;opacity:0.7;';
  closeBtn.onclick = () => toast.remove();

  toast.appendChild(iconEl);
  toast.appendChild(textEl);
  toast.appendChild(closeBtn);
  container.appendChild(toast);

  if (duration > 0) {
    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, duration);
  }
}

export function confirmDialog({
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
} = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(15,23,42,0.55);backdrop-filter:blur(3px);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;';

    const card = document.createElement('div');
    card.style.cssText =
      'background:#ffffff;border-radius:14px;max-width:440px;width:100%;padding:22px;box-shadow:0 20px 50px rgba(15,23,42,0.22);border:1px solid #e2e8f0;';

    const h = document.createElement('h4');
    h.style.cssText = 'margin:0 0 8px;font-size:16px;font-weight:800;color:#0f172a;';
    h.textContent = title;

    const p = document.createElement('p');
    p.style.cssText = 'margin:0 0 18px;font-size:13.5px;color:#475569;line-height:1.5;white-space:pre-line;';
    p.textContent = message;

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;justify-content:flex-end;gap:10px;';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = cancelText;
    cancelBtn.style.cssText =
      'padding:8px 16px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#334155;font-weight:600;font-size:13px;cursor:pointer;';

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.textContent = confirmText;
    const okBg = variant === 'danger' ? '#dc2626' : '#4f46e5';
    okBtn.style.cssText = `padding:8px 16px;border-radius:8px;border:none;background:${okBg};color:#ffffff;font-weight:600;font-size:13px;cursor:pointer;`;

    const cleanup = (val) => {
      overlay.remove();
      resolve(val);
    };

    cancelBtn.onclick = () => cleanup(false);
    okBtn.onclick = () => cleanup(true);
    overlay.onclick = (e) => {
      if (e.target === overlay) cleanup(false);
    };

    actions.appendChild(cancelBtn);
    actions.appendChild(okBtn);
    card.appendChild(h);
    card.appendChild(p);
    card.appendChild(actions);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    okBtn.focus();
  });
}

export function promptDialog({
  title = 'Enter Details',
  message = '',
  placeholder = '',
  defaultValue = '',
  confirmText = 'Submit',
  cancelText = 'Cancel',
} = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(15,23,42,0.55);backdrop-filter:blur(3px);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;';

    const card = document.createElement('div');
    card.style.cssText =
      'background:#ffffff;border-radius:14px;max-width:440px;width:100%;padding:22px;box-shadow:0 20px 50px rgba(15,23,42,0.22);border:1px solid #e2e8f0;';

    const h = document.createElement('h4');
    h.style.cssText = 'margin:0 0 8px;font-size:16px;font-weight:800;color:#0f172a;';
    h.textContent = title;

    const p = document.createElement('p');
    p.style.cssText = 'margin:0 0 12px;font-size:13.5px;color:#475569;line-height:1.45;';
    p.textContent = message;

    const input = document.createElement('input');
    input.type = 'text';
    input.value = defaultValue || '';
    input.placeholder = placeholder || '';
    input.style.cssText =
      'width:100%;box-sizing:border-box;padding:9px 12px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;margin-bottom:16px;outline:none;';

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;justify-content:flex-end;gap:10px;';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = cancelText;
    cancelBtn.style.cssText =
      'padding:8px 16px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#334155;font-weight:600;font-size:13px;cursor:pointer;';

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.textContent = confirmText;
    okBtn.style.cssText =
      'padding:8px 16px;border-radius:8px;border:none;background:#4f46e5;color:#ffffff;font-weight:600;font-size:13px;cursor:pointer;';

    const cleanup = (val) => {
      overlay.remove();
      resolve(val);
    };

    cancelBtn.onclick = () => cleanup(null);
    okBtn.onclick = () => cleanup(input.value);
    input.onkeydown = (e) => {
      if (e.key === 'Enter') cleanup(input.value);
      if (e.key === 'Escape') cleanup(null);
    };
    overlay.onclick = (e) => {
      if (e.target === overlay) cleanup(null);
    };

    actions.appendChild(cancelBtn);
    actions.appendChild(okBtn);
    card.appendChild(h);
    if (message) card.appendChild(p);
    card.appendChild(input);
    card.appendChild(actions);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    input.focus();
  });
}

/** Drop-in for window.confirm(message): resolves true / false. */
export function confirmText(message, options = {}) {
  return confirmDialog({ title: 'Please confirm', message: String(message ?? ''), confirmText: 'Yes, continue', ...options });
}

/** Drop-in for window.prompt(message, defaultValue): resolves the text, or null on cancel. */
export function promptText(message, defaultValue = '') {
  return promptDialog({ title: String(message ?? 'Enter details'), defaultValue: defaultValue == null ? '' : String(defaultValue) });
}

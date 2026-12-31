import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/*
 * UI-only helpers, mounted once inside the Router:
 *  1. Unsaved-changes guard: if someone types into a real form (2+ fields) and
 *     then clicks a link or closes the tab without saving, ask first.
 *     Search and filter boxes are ignored. Saving (submit) clears the warning.
 *  2. Signed-in tick: a short "Signed in" toast right after any sign-in page.
 */

const isLoginPath = (p) => /\/login\/?$/.test(p) || /\/(org|lms|parent|creator|superadmin|faculty)\/login/.test(p);

const isGuardedField = (el) => {
  if (!el || !el.closest) return null;
  const tag = el.tagName;
  if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return null;
  const type = (el.getAttribute('type') || '').toLowerCase();
  if (['search', 'hidden', 'password'].includes(type)) return null;
  const hint = `${el.getAttribute('placeholder') || ''} ${el.getAttribute('name') || ''} ${el.getAttribute('aria-label') || ''}`.toLowerCase();
  if (/search|filter|find/.test(hint)) return null;
  if (el.closest('[data-no-guard], .ah-finder, .ah-help')) return null;
  const form = el.closest('form');
  if (!form) return null;
  if (isLoginPath(window.location.pathname)) return null;
  const fields = form.querySelectorAll('input:not([type="hidden"]):not([type="search"]), textarea, select');
  if (fields.length < 2) return null;
  return form;
};

const FormGuard = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const dirtyForm = useRef(null);
  const [ask, setAsk] = useState(null); // { href }
  const [tick, setTick] = useState(false);
  const prevPath = useRef(pathname);

  // Signed-in tick: shown when we move from a sign-in page into the app.
  useEffect(() => {
    const from = prevPath.current;
    prevPath.current = pathname;
    if (from !== pathname && isLoginPath(from) && !isLoginPath(pathname)) {
      setTick(true);
      const t = setTimeout(() => setTick(false), 2200);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [pathname]);

  // A new page means a fresh start.
  useEffect(() => { dirtyForm.current = null; }, [pathname]);

  useEffect(() => {
    const isDirty = () => {
      const f = dirtyForm.current;
      if (f && !document.contains(f)) dirtyForm.current = null; // form/modal was closed
      return !!dirtyForm.current;
    };
    const onInput = (e) => {
      if (!e.isTrusted) return;
      const form = isGuardedField(e.target);
      if (form) dirtyForm.current = form;
    };
    const onSubmit = () => { dirtyForm.current = null; };
    const onClick = (e) => {
      if (!isDirty() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      if (dirtyForm.current && dirtyForm.current.contains(a)) return;
      const href = a.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      e.preventDefault();
      e.stopPropagation();
      setAsk({ href: a.href });
    };
    const onBeforeUnload = (e) => {
      if (!isDirty()) return undefined;
      e.preventDefault();
      e.returnValue = '';
      return '';
    };
    document.addEventListener('input', onInput, true);
    document.addEventListener('change', onInput, true);
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('change', onInput, true);
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  useEffect(() => {
    if (!ask) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setAsk(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ask]);

  const leave = () => {
    const href = ask?.href;
    dirtyForm.current = null;
    setAsk(null);
    if (!href) return;
    try {
      const u = new URL(href, window.location.href);
      if (u.origin === window.location.origin) {
        const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
        let p = u.pathname;
        if (base && p.startsWith(base)) p = p.slice(base.length) || '/';
        navigate(p + u.search + u.hash);
        return;
      }
    } catch { /* fall through */ }
    window.location.href = href;
  };

  return (
    <>
      {ask && (
        <div className="fg-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setAsk(null); }}>
          <div className="fg-dialog" role="alertdialog" aria-modal="true" aria-labelledby="fg-title" data-testid="unsaved-dialog">
            <span className="fg-icon"><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /></span>
            <h2 id="fg-title">Leave without saving?</h2>
            <p>You have changes on this page that are not saved yet.</p>
            <div className="fg-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setAsk(null)} autoFocus>Stay on page</button>
              <button type="button" className="btn btn-danger" onClick={leave}>Leave</button>
            </div>
          </div>
        </div>
      )}
      {tick && (
        <div className="fg-tick" role="status" aria-live="polite">
          <span className="fg-tick-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          Signed in
        </div>
      )}
    </>
  );
};

export default FormGuard;

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import './app-helpers.css';

/*
 * App-wide helpers (UI only, 31/12/2026):
 *  - Quick finder (Ctrl+K): searches the pages already in the user's own menu.
 *  - Shortcuts: "/" focuses the page search box, "?" lists shortcuts.
 *  - A one-time welcome card per role.
 * Nothing here calls the server or changes what a user may open.
 */

const ROLE_TIPS = {
  student: {
    title: 'Welcome to your student portal',
    tips: [
      ['fa-house', 'Your home shows today\'s classes, work due soon and notices.'],
      ['fa-bell', 'The bell at the top lists every new notification.'],
      ['fa-magnifying-glass', 'Press Ctrl+K to jump to any page.'],
    ],
  },
  parent: {
    title: 'Welcome, parent',
    tips: [
      ['fa-user-group', 'Switch between your children from the top of the menu.'],
      ['fa-indian-rupee-sign', 'Pay fees and download receipts from Fees.'],
      ['fa-magnifying-glass', 'Press Ctrl+K to jump to any page.'],
    ],
  },
  staff: {
    title: 'Welcome to UniLMS',
    tips: [
      ['fa-bars', 'Every module you can use is in the left menu.'],
      ['fa-magnifying-glass', 'Press Ctrl+K to find any page; press / to search the current list.'],
      ['fa-circle-question', 'Press ? any time to see all shortcuts.'],
    ],
  },
  platform: {
    title: 'Welcome back',
    tips: [
      ['fa-magnifying-glass', 'Press Ctrl+K to find any page.'],
      ['fa-circle-question', 'Press ? any time to see all shortcuts.'],
    ],
  },
};

const roleFromPath = (p) => {
  if (/\/login|\/change-password|\/reset|\/verify/.test(p) || p === '/' || p === '') return null;
  if (p.includes('/lms/')) return 'student';
  if (p.includes('/parent/')) return 'parent';
  if (p.includes('/superadmin') || p.includes('/creator')) return 'platform';
  if (p.includes('/org/') || p.includes('/faculty/') || p.includes('/analytics') || p.includes('/supervisor')) return 'staff';
  return null;
};

const isTyping = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

const AppHelpers = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const role = roleFromPath(pathname);
  const base = import.meta.env.BASE_URL || '/';

  const [finder, setFinder] = useState(false);
  const [help, setHelp] = useState(false);
  const [q, setQ] = useState('');
  const [links, setLinks] = useState([]);
  const [sel, setSel] = useState(0);
  const [welcome, setWelcome] = useState(false);
  const inputRef = useRef(null);

  const welcomeKey = role ? `ui_welcome_seen_${role}` : null;
  useEffect(() => {
    if (!welcomeKey) { setWelcome(false); return; }
    let seen = false;
    try { seen = localStorage.getItem(welcomeKey) === '1'; } catch { seen = true; }
    if (typeof navigator !== 'undefined' && navigator.webdriver) seen = true; // keep automated test runs clean
    if (!seen) { const t = setTimeout(() => setWelcome(true), 900); return () => clearTimeout(t); }
    return undefined;
  }, [welcomeKey]);
  const closeWelcome = () => {
    setWelcome(false);
    try { if (welcomeKey) localStorage.setItem(welcomeKey, '1'); } catch { /* ignore */ }
  };

  const collect = useCallback(() => {
    const seen = new Map();
    document.querySelectorAll('aside a[href], .sidebar a[href], nav a[href], .org-modules-card a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const isModule = Boolean(a.closest('.org-modules-card'));
      const raw = (a.textContent || a.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
      const text = isModule ? `${raw} (module)` : raw;
      if (!href || href.startsWith('http') || href === '#' || text.length < 2 || /log ?out|sign ?out/i.test(text)) return;
      if (!seen.has(href)) seen.set(href, { href, text: text.replace(/\s\d+$/, '') });
    });
    let recent = [];
    try { recent = JSON.parse(localStorage.getItem('ui_finder_recent') || '[]'); } catch { recent = []; }
    const all = [...seen.values()];
    const rec = recent.map((h) => all.find((x) => x.href === h)).filter(Boolean);
    setLinks({ all, rec });
  }, []);

  const openFinder = useCallback(() => { collect(); setQ(''); setSel(0); setFinder(true); }, [collect]);

  useEffect(() => {
    if (!role) return undefined;
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setHelp(false); setFinder((o) => { if (!o) collect(); return !o; }); setQ(''); setSel(0); return; }
      if (isTyping(document.activeElement)) return;
      if (e.key === '/') {
        const box = [...document.querySelectorAll('main input[type="search"], main input[placeholder*="earch"], .main-content input[placeholder*="earch"], input[type="search"]')].find((el) => el.offsetParent);
        if (box) { e.preventDefault(); box.focus(); }
      } else if (e.key === '?') { e.preventDefault(); setFinder(false); setHelp((h) => !h); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [role, collect]);

  useEffect(() => { setFinder(false); setHelp(false); }, [pathname]);
  useEffect(() => { if (finder) setTimeout(() => inputRef.current?.focus(), 20); }, [finder]);

  const results = useMemo(() => {
    const all = links.all || [];
    if (!q.trim()) return (links.rec && links.rec.length ? links.rec : []).concat(all.filter((x) => !(links.rec || []).includes(x))).slice(0, 12);
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const ql = q.trim().toLowerCase();
    const score = (t) => { const l = t.toLowerCase(); if (l === ql || l.startsWith(`${ql} `)) return 0; if (/\(module\)$/.test(l) && l.startsWith(ql)) return 1; if (l.startsWith(ql)) return 2; if (l.split(/[\s&/-]+/).some((w) => w === ql)) return 3; return 4; };
    return all.filter((x) => words.every((w) => x.text.toLowerCase().includes(w)))
      .sort((a, b) => score(a.text) - score(b.text) || a.text.length - b.text.length).slice(0, 12);
  }, [q, links]);

  const go = (item) => {
    if (!item) return;
    try {
      const rec = JSON.parse(localStorage.getItem('ui_finder_recent') || '[]').filter((h) => h !== item.href);
      localStorage.setItem('ui_finder_recent', JSON.stringify([item.href, ...rec].slice(0, 5)));
    } catch { /* ignore */ }
    let to = item.href;
    if (base !== '/' && to.startsWith(base)) to = `/${to.slice(base.length)}`;
    setFinder(false);
    navigate(to);
  };

  if (!role) return null;
  const tips = ROLE_TIPS[role];

  return (
    <>
      {finder && (
        <div className="ah-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setFinder(false); }}>
          <div className="ah-finder" role="dialog" aria-modal="true" aria-label="Find a page">
            <div className="ah-search">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => { setQ(e.target.value); setSel(0); }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
                  else if (e.key === 'Enter') { e.preventDefault(); go(results[sel]); }
                  else if (e.key === 'Escape') setFinder(false);
                }}
                placeholder="Find a page… e.g. fees, attendance, marks"
                aria-label="Find a page"
              />
              <kbd>Esc</kbd>
            </div>
            <ul className="ah-results" role="listbox">
              {!q.trim() && links.rec && links.rec.length > 0 && <li className="ah-group">Recently opened</li>}
              {results.length === 0 && <li className="ah-none">No pages match “{q}”. Try another word.</li>}
              {results.map((r, i) => (
                <li key={r.href} role="option" aria-selected={i === sel}>
                  <button type="button" className={i === sel ? 'is-sel' : ''} onMouseEnter={() => setSel(i)} onClick={() => go(r)}>
                    <i className="fa-solid fa-arrow-right-to-bracket" aria-hidden="true" />
                    <span>{r.text}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="ah-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span></div>
          </div>
        </div>
      )}

      {help && (
        <div className="ah-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setHelp(false); }}>
          <div className="ah-help" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
            <div className="ah-help-head">
              <h2><i className="fa-regular fa-keyboard" aria-hidden="true" /> Keyboard shortcuts</h2>
              <button type="button" className="ah-x" onClick={() => setHelp(false)} aria-label="Close"><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <dl>
              <div><dt><kbd>Ctrl</kbd> + <kbd>K</kbd></dt><dd>Find any page</dd></div>
              <div><dt><kbd>/</kbd></dt><dd>Search the list on this page</dd></div>
              <div><dt><kbd>Esc</kbd></dt><dd>Close a pop-up</dd></div>
              <div><dt><kbd>?</kbd></dt><dd>Show this list</dd></div>
            </dl>
            <button type="button" className="ah-link" onClick={() => { setHelp(false); try { localStorage.removeItem(welcomeKey); } catch { /* ignore */ } setWelcome(true); }}>
              Show the welcome tips again
            </button>
          </div>
        </div>
      )}

      {welcome && tips && (
        <div className="ah-welcome" role="dialog" aria-label={tips.title}>
          <div className="ah-welcome-head">
            <span className="ui-icon-sq" style={{ '--sq-fg': 'var(--c-brand)', '--sq-bg': 'var(--c-brand-tint)' }}><i className="fa-solid fa-hand-sparkles" aria-hidden="true" /></span>
            <strong>{tips.title}</strong>
            <button type="button" className="ah-x" onClick={closeWelcome} aria-label="Close tips"><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
          </div>
          <ul>
            {tips.tips.map(([ic, t]) => (
              <li key={t}><i className={`fa-solid ${ic}`} aria-hidden="true" />{t}</li>
            ))}
          </ul>
          <div className="ah-welcome-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={closeWelcome}>Got it</button>
            <button type="button" className="ah-link" onClick={() => { closeWelcome(); openFinder(); }}>Try Ctrl+K</button>
          </div>
        </div>
      )}
    </>
  );
};

export default AppHelpers;

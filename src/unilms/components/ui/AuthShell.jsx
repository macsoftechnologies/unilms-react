import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './auth.css';

/**
 * Shared sign-in frame (UI only, 31/12/2026).
 * Left: animated welcome panel with an original campus drawing and role links.
 * Right: the page's own form, passed as children (logic stays in each page).
 */

const ROLE_LINKS = [
  { key: 'student', label: 'Student', icon: 'fa-user-graduate', to: '/lms/login' },
  { key: 'staff', label: 'Teacher / Staff', icon: 'fa-chalkboard-user', to: '/org/login' },
  { key: 'parent', label: 'Parent', icon: 'fa-people-roof', to: '/parent/login' },
];

const AuthShell = ({
  role = 'staff',
  eyebrow,
  title,
  subtitle,
  points = [],
  tenantName,
  isDarkMode = false,
  onToggleTheme,
  error,
  hideRoleLinks = false,
  photo,
  children,
}) => {
  const [shakeKey, setShakeKey] = useState(0);
  const [photoOk, setPhotoOk] = useState(true);
  const photoSrc = photo ? `${import.meta.env.BASE_URL || '/'}images/auth/${photo}` : null;
  useEffect(() => { if (error) setShakeKey((k) => k + 1); }, [error]);

  return (
    <div className={`auth-page ${isDarkMode ? 'auth-dark' : ''}`}>
      <div className="auth-aurora" aria-hidden="true">
        <span className="auth-blob auth-blob-1" />
        <span className="auth-blob auth-blob-2" />
        <span className="auth-blob auth-blob-3" />
        {[...Array(10)].map((_, i) => <span key={i} className={`auth-dot auth-dot-${i}`} />)}
      </div>

      <Link to="/" className="auth-corner auth-back" title="Back to home" aria-label="Back to home">
        <i className="fa-solid fa-arrow-left" aria-hidden="true" />
      </Link>
      {onToggleTheme && (
        <button type="button" className="auth-corner auth-theme" onClick={onToggleTheme} aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
          <i className={isDarkMode ? 'fa-solid fa-sun' : 'fa-solid fa-moon'} aria-hidden="true" />
          <span>{isDarkMode ? 'Light' : 'Dark'}</span>
        </button>
      )}

      <div className="auth-card">
        <aside className={`auth-brand ${photoSrc && photoOk ? 'auth-brand--photo' : ''}`}>
          {photoSrc && photoOk && (
            <img className="auth-photo" src={photoSrc} alt="" aria-hidden="true" onError={() => setPhotoOk(false)} />
          )}
          <div className="auth-brand-shade" aria-hidden="true" />
          <div className="auth-brand-glow" aria-hidden="true" />
          <div className="auth-brand-top ui-rise" style={{ animationDelay: '60ms' }}>
            <span className="auth-chip"><i className="fa-solid fa-building-columns" aria-hidden="true" /> {tenantName || 'UniLMS'}</span>
          </div>
          <div className="auth-brand-bottom">
            <div className="ui-rise" style={{ animationDelay: '160ms' }}>
              <h1 className="auth-brand-title">{title}</h1>
              {subtitle && <p className="auth-brand-sub">{subtitle}</p>}
            </div>
            {points.length > 0 && (
              <ul className="auth-points">
                {points.map((p, i) => (
                  <li key={p.text} className="ui-rise" style={{ animationDelay: `${260 + i * 80}ms` }}>
                    <span className="auth-point-icon"><i className={`fa-solid ${p.icon}`} aria-hidden="true" /></span>
                    {p.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <section className="auth-form-side">
          <div key={shakeKey} className={`auth-form-inner ui-rise ${shakeKey ? 'auth-shake' : ''}`} style={{ animationDelay: '120ms' }}>
            {eyebrow && <div className="auth-eyebrow">{eyebrow}</div>}
            {children}
            {!hideRoleLinks && (
              <nav className="auth-roles" aria-label="Other sign-in pages">
                <span className="auth-roles-label">Signing in as someone else?</span>
                <div className="auth-roles-row">
                  {ROLE_LINKS.filter((r) => r.key !== role).map((r) => (
                    <Link key={r.key} to={r.to} className="auth-role-chip">
                      <i className={`fa-solid ${r.icon}`} aria-hidden="true" /> {r.label}
                    </Link>
                  ))}
                </div>
              </nav>
            )}
          </div>
        </section>
      </div>
      <div className="auth-foot">UniLMS · Secure sign-in</div>
    </div>
  );
};

export default AuthShell;

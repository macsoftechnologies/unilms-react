import React, { useEffect, useState } from 'react';
import careerService from '../../../services/career.service';

const LmsCareerPortfolio = () => {
  const user = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; } })();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const [selectedTheme, setSelectedTheme] = useState('minimal');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [projects, setProjects] = useState([]);
  const [skills, setSkills] = useState([]);
  const [education, setEducation] = useState(null);
  const [isPublic, setIsPublic] = useState(false);
  const [portfolioSlug, setPortfolioSlug] = useState(null);

  const [newProj, setNewProj] = useState({ title: '', tech: '', description: '' });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await careerService.getMySummary();
        if (!active || !data) return;
        setEducation(data.computedEducation || null);
        setIsPublic(Boolean(data.isPortfolioPublic));
        setPortfolioSlug(data.portfolioSlug || null);
        if (Array.isArray(data.projectsJson)) setProjects(data.projectsJson);
        if (Array.isArray(data.skillsJson)) setSkills(data.skillsJson.map((s) => String(s?.name || s)));
        if (data.portfolioJson && typeof data.portfolioJson === 'object') {
          if (data.portfolioJson.theme) setSelectedTheme(data.portfolioJson.theme);
          if (data.portfolioJson.headline) setHeadline(data.portfolioJson.headline);
          if (data.portfolioJson.bio) setBio(data.portfolioJson.bio);
        }
      } catch (err) {
        if (active) setStatusMsg(err?.response?.data?.message || 'Unable to load portfolio.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const portfolioUrl =
    isPublic && portfolioSlug
      ? `${typeof window !== 'undefined' ? window.location.origin : ''}/portfolio/${portfolioSlug}`
      : '';

  const handleCopy = () => {
    if (!portfolioUrl) return;
    navigator.clipboard?.writeText(portfolioUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleVisibility = async () => {
    setToggling(true);
    setStatusMsg('');
    try {
      const updated = await careerService.togglePortfolio(!isPublic);
      setIsPublic(Boolean(updated?.isPortfolioPublic));
      setPortfolioSlug(updated?.portfolioSlug || portfolioSlug);
      setStatusMsg(updated?.isPortfolioPublic ? 'Portfolio is now public.' : 'Portfolio sharing turned off. Visitors can no longer open your link.');
    } catch (err) {
      setStatusMsg(err?.response?.data?.message || 'Failed to update visibility.');
    } finally {
      setToggling(false);
    }
  };

  const handleSavePortfolio = async (nextProjects = projects) => {
    setSaving(true);
    setStatusMsg('');
    try {
      await careerService.saveMyPortfolioContent({
        projectsJson: nextProjects,
        portfolioJson: { theme: selectedTheme, headline, bio },
      });
      setStatusMsg('Portfolio saved.');
    } catch (err) {
      setStatusMsg(err?.response?.data?.message || 'Failed to save portfolio.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddProject = async (e) => {
    e.preventDefault();
    if (!newProj.title.trim()) return;
    const next = [...projects, { title: newProj.title.trim(), tech: newProj.tech.trim(), description: newProj.description.trim() }];
    setProjects(next);
    setNewProj({ title: '', tech: '', description: '' });
    await handleSavePortfolio(next);
  };

  if (loading) {
    return <div style={{ padding: '28px', textAlign: 'center', color: 'var(--c-text-muted)' }}>Loading portfolio...</div>;
  }

  return (
    <>
      <div className="portfolio-hero">
        <div className="portfolio-hero-left">
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
            <div className="portfolio-hero-badge">
              <i className="fa-solid fa-globe"></i> Digital Portfolio
            </div>
            <span style={{ background: 'rgba(255,255,255,0.22)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.35)', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '700' }}>
              {isPublic ? 'Public Link Active' : 'Private (Default)'}
            </span>
          </div>
          <h1>Your Web Portfolio</h1>
          <p>
            Showcase your verified academic record, projects, and skills. Sharing is opt-in and never exposes your phone or email.
          </p>
        </div>
        <div className="share-controls" style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={handleToggleVisibility}
              disabled={toggling}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '8px',
                padding: '7px 14px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 700,
                border: '1px solid rgba(255,255,255,0.28)',
                background: isPublic ? '#10b981' : 'rgba(255,255,255,0.14)',
                color: '#ffffff', cursor: 'pointer',
              }}
            >
              <span style={{
                width: '18px', height: '10px', borderRadius: '999px',
                background: 'rgba(255,255,255,0.35)', position: 'relative', display: 'inline-block',
              }}>
                <span style={{
                  width: '8px', height: '8px', borderRadius: '50%', background: 'var(--c-surface)',
                  position: 'absolute', top: '1px', left: isPublic ? '9px' : '1px', transition: 'left 0.15s',
                }} />
              </span>
              <span>{toggling ? 'Updating...' : isPublic ? 'Public' : 'Private'}</span>
            </button>
            {isPublic && portfolioUrl && (
              <>
                <button
                  type="button"
                  onClick={handleCopy}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    padding: '7px 14px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 700,
                    border: '1px solid rgba(255,255,255,0.28)', background: 'rgba(255,255,255,0.14)',
                    color: '#ffffff', cursor: 'pointer',
                  }}
                >
                  <i className={`fa-solid ${copied ? 'fa-check' : 'fa-copy'}`}></i>
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
                <a
                  href={portfolioUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    padding: '7px 14px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 700,
                    background: 'var(--c-surface)', color: '#1e1b4b', textDecoration: 'none',
                  }}
                >
                  <i className="fa-solid fa-arrow-up-right-from-square"></i>
                  <span>Preview</span>
                </a>
              </>
            )}
          </div>
          {isPublic && portfolioUrl ? (
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.82)' }}>
              {portfolioUrl.replace(/^https?:\/\//, '')}
            </div>
          ) : (
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.75)' }}>Sharing is off. Public link requests return 403.</div>
          )}
        </div>
      </div>

      {statusMsg && (
        <div style={{ margin: '0 0 16px', padding: '12px 16px', borderRadius: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', fontSize: '13px', fontWeight: 600 }}>
          {statusMsg}
        </div>
      )}

      <div className="analytics-row">
        <div className="analytics-card">
          <div className="ac-icon views"><i className="fa-solid fa-shield-halved"></i></div>
          <div>
            <div className="ac-value">{isPublic ? 'Public' : 'Private'}</div>
            <div className="ac-label">Sharing Status</div>
          </div>
        </div>
        <div className="analytics-card">
          <div className="ac-icon clicks"><i className="fa-solid fa-diagram-project"></i></div>
          <div>
            <div className="ac-value">{projects.length}</div>
            <div className="ac-label">Showcase Projects</div>
          </div>
        </div>
        <div className="analytics-card">
          <div className="ac-icon recruiter"><i className="fa-solid fa-code"></i></div>
          <div>
            <div className="ac-value">{skills.length}</div>
            <div className="ac-label">Listed Skills</div>
          </div>
        </div>
        <div className="analytics-card">
          <div className="ac-icon downloads"><i className="fa-solid fa-graduation-cap"></i></div>
          <div>
            <div className="ac-value">{education?.cgpa ?? '—'}</div>
            <div className="ac-label">Verified CGPA</div>
          </div>
        </div>
      </div>

      <div className="section-title">Portfolio Theme & Bio</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px', marginBottom: '16px', alignItems: 'start' }}>
        <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, var(--c-border))', borderRadius: '16px', padding: '20px', boxShadow: '0 2px 10px rgba(0,55,112,0.05)' }}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '8px', color: 'var(--c-text)' }}>Theme Selector</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              {[
                { key: 'minimal', label: 'Navy', color: '#1e3a8a' },
                { key: 'developer', label: 'Emerald', color: 'var(--c-success-fg)' },
                { key: 'creative', label: 'Indigo', color: 'var(--c-brand)' },
                { key: 'academic', label: 'Amber', color: '#f59e0b' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setSelectedTheme(t.key)}
                  title={t.label}
                  style={{
                    width: '32px', height: '32px', borderRadius: '50%',
                    background: t.color, border: selectedTheme === t.key ? '3px solid #0f172a' : '2px solid #ffffff',
                    boxShadow: selectedTheme === t.key ? '0 0 0 2px #533afd' : '0 1px 4px rgba(0,0,0,0.18)',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#ffffff', fontSize: '12px',
                  }}
                >
                  {selectedTheme === t.key && <i className="fa-solid fa-check"></i>}
                </button>
              ))}
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text-muted)', textTransform: 'capitalize' }}>
                {selectedTheme}
              </span>
            </div>
          </div>
          <div style={{ display: 'grid', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Headline</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g., Final Year B.Tech CSE Student | Full-Stack Developer"
                style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--c-border)' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>About Me</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Short introduction for recruiters (do not include phone/email here; public view hides contact info)..."
                style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--c-border)' }}
              />
            </div>
            <div>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSavePortfolio()} disabled={saving}>
                {saving ? 'Saving...' : 'Save Portfolio Details'}
              </button>
            </div>
          </div>
        </div>

        {/* Live Portfolio Card Preview */}
        <div
          style={{
            borderRadius: '18px',
            background: 'linear-gradient(135deg, #1e1b4b 0%, #3730a3 55%, #2563eb 100%)',
            color: '#fff',
            padding: '18px',
            display: 'grid',
            gap: '12px',
            textAlign: 'center',
            boxShadow: '0 12px 28px rgba(37, 99, 235, 0.22)',
          }}
        >
          <div style={{ width: '64px', height: '64px', borderRadius: '999px', background: 'rgba(255,255,255,0.2)', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', fontWeight: 700 }}>
            {(user?.name || 'S').charAt(0).toUpperCase()}
          </div>
          <div>
            <div style={{ fontSize: '18px', fontWeight: 700 }}>{user?.name || 'Student Portfolio'}</div>
            <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.88)', marginTop: '4px' }}>
              {headline || `${education?.program || 'Undergraduate'} Student`}
            </div>
          </div>
          {skills.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {skills.slice(0, 6).map((s, i) => (
                <span key={i} style={{ padding: '4px 10px', borderRadius: '999px', background: 'rgba(255,255,255,0.16)', fontSize: '12px', fontWeight: 700 }}>
                  {String(s?.name || s)}
                </span>
              ))}
            </div>
          )}
          {isPublic && portfolioUrl && (
            <div>
              <a href={portfolioUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-block', padding: '6px 14px', borderRadius: '999px', background: 'var(--c-surface)', color: '#1e3a8a', fontSize: '12px', fontWeight: 700, textDecoration: 'none' }}>
                Preview Public Page →
              </a>
            </div>
          )}
        </div>
      </div>

      <div className="projects-preview">
        <div className="section-title">Your Projects</div>
        <form onSubmit={handleAddProject} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <input
            type="text"
            value={newProj.title}
            onChange={(e) => setNewProj((p) => ({ ...p, title: e.target.value }))}
            placeholder="Project title"
            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', flex: '1 1 180px' }}
          />
          <input
            type="text"
            value={newProj.tech}
            onChange={(e) => setNewProj((p) => ({ ...p, tech: e.target.value }))}
            placeholder="Tech stack (e.g. React, NestJS)"
            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', flex: '1 1 180px' }}
          />
          <input
            type="text"
            value={newProj.description}
            onChange={(e) => setNewProj((p) => ({ ...p, description: e.target.value }))}
            placeholder="Short description"
            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', flex: '2 1 240px' }}
          />
          <button type="submit" className="btn btn-sm btn-primary">Add Project</button>
        </form>

        <div className="projects-grid">
          {projects.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: '36px', textAlign: 'center', background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: '16px' }}>
              <i className="fa-solid fa-folder-open" style={{ fontSize: '32px', color: 'var(--c-text-muted)', marginBottom: '8px', display: 'block' }}></i>
              <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-main, #0F172A)' }}>No Showcase Projects Added Yet</div>
            </div>
          ) : (
            projects.map((p, idx) => (
              <div key={idx} className="project-card">
                <div className="project-thumb" style={{ background: 'linear-gradient(135deg, #1e1b4b, #4338ca)' }}>
                  <div className="project-thumb-overlay"></div>
                  <i className="fa-solid fa-graduation-cap" style={{ color: 'rgba(255,255,255,0.3)' }}></i>
                </div>
                <div className="project-body">
                  <div className="project-name">{p.title || p.name}</div>
                  <div className="project-desc">{p.description || p.desc}</div>
                  {p.tech && <div className="project-tech-tags"><span className="project-tech-tag">{p.tech}</span></div>}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
};

export default LmsCareerPortfolio;

import React, { useEffect, useState } from 'react';
import careerService from '../../../services/career.service';

const LmsCareerPortfolio = () => {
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
        const data = await careerService.getMyProfile();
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
      ? `${typeof window !== 'undefined' ? window.location.origin : ''}/api/career/portfolio/${portfolioSlug}`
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
      setStatusMsg(updated?.isPortfolioPublic ? 'Portfolio is now public.' : 'Portfolio sharing turned off (403 for visitors).');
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
      await careerService.saveMyProfile({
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
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading portfolio...</div>;
  }

  return (
    <>
      <div className="portfolio-hero">
        <div className="portfolio-hero-left">
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
            <div className="portfolio-hero-badge">
              <i className="fa-solid fa-globe"></i> Digital Portfolio
            </div>
            <span style={{ background: isPublic ? 'rgba(16,185,129,0.15)' : 'rgba(100,116,139,0.15)', color: isPublic ? '#059669' : '#475569', padding: '4px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: '700' }}>
              {isPublic ? 'Public Link Active' : 'Private (Default)'}
            </span>
          </div>
          <h1>Your Web Portfolio</h1>
          <p>
            Showcase your verified academic record, projects, and skills. Sharing is opt-in and never exposes your phone or email.
          </p>
        </div>
        <div className="share-controls" style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-end' }}>
          <button
            type="button"
            className={`btn btn-sm ${isPublic ? 'btn-outline' : 'btn-primary'}`}
            onClick={handleToggleVisibility}
            disabled={toggling}
          >
            <i className={`fa-solid ${isPublic ? 'fa-lock' : 'fa-share-nodes'}`}></i>{' '}
            {toggling ? 'Updating...' : isPublic ? 'Turn Off Public Sharing' : 'Enable Public Share Link'}
          </button>
          {isPublic && portfolioUrl ? (
            <div className="share-url-box" onClick={handleCopy} title="Click to copy URL">
              <i className="fa-solid fa-link"></i>
              <span>{portfolioUrl.replace(/^https?:\/\//, '')}</span>
              <i className={`fa-solid ${copied ? 'fa-check text-green-400' : 'fa-copy'}`}></i>
            </div>
          ) : (
            <div style={{ fontSize: '12px', color: '#64748b' }}>Sharing is off. Public link requests return 403.</div>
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
      <div className="themes-row">
        {['minimal', 'developer', 'creative', 'academic'].map((theme) => (
          <div
            key={theme}
            className={`theme-card ${selectedTheme === theme ? 'selected' : ''}`}
            onClick={() => setSelectedTheme(theme)}
          >
            <div className="theme-selected-check"><i className="fa-solid fa-check"></i></div>
            <div className={`theme-preview tp-${theme}`}>
              <div className="tp-mock-layout">
                <div className="tp-mock-nav"></div>
                <div className="tp-mock-hero"></div>
                <div className="tp-mock-grid">
                  <div className="tp-mock-card"></div>
                  <div className="tp-mock-card"></div>
                </div>
              </div>
            </div>
            <div className="theme-info">
              <div className="theme-name" style={{ textTransform: 'capitalize' }}>{theme}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, #e2e8f0)', borderRadius: '14px', padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'grid', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Headline</label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g., Final Year B.Tech CSE Student | Full-Stack Developer"
              style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>About Me</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Short introduction for recruiters (do not include phone/email here; public view hides contact info)..."
              style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
          </div>
          <div>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSavePortfolio()} disabled={saving}>
              {saving ? 'Saving...' : 'Save Portfolio Details'}
            </button>
          </div>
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
            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', flex: '1 1 180px' }}
          />
          <input
            type="text"
            value={newProj.tech}
            onChange={(e) => setNewProj((p) => ({ ...p, tech: e.target.value }))}
            placeholder="Tech stack (e.g. React, NestJS)"
            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', flex: '1 1 180px' }}
          />
          <input
            type="text"
            value={newProj.description}
            onChange={(e) => setNewProj((p) => ({ ...p, description: e.target.value }))}
            placeholder="Short description"
            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', flex: '2 1 240px' }}
          />
          <button type="submit" className="btn btn-sm btn-primary">Add Project</button>
        </form>

        <div className="projects-grid">
          {projects.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: '36px', textAlign: 'center', background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: '16px' }}>
              <i className="fa-solid fa-folder-open" style={{ fontSize: '32px', color: '#94a3b8', marginBottom: '8px', display: 'block' }}></i>
              <div style={{ fontWeight: '800', fontSize: '15px', color: 'var(--text-main, #0F172A)' }}>No Showcase Projects Added Yet</div>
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

import React, { useEffect, useState } from 'react';
import { useTenant } from '../../../context/TenantContext';
import careerService from '../../../services/career.service';

const LmsCareerResume = () => {
  const { currentTenant } = useTenant();
  const instName = currentTenant?.name || 'Institution';

  const user = (() => {
    try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; }
  })();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [resumeFile, setResumeFile] = useState(null);

  const [education, setEducation] = useState({
    program: user?.program || 'Not set',
    batch: 'Not set',
    section: 'Not set',
    rollNumber: user?.rollNumber || '',
    cgpa: 0,
    activeBacklogs: 0,
  });

  const [skills, setSkills] = useState([]);
  const [newSkill, setNewSkill] = useState('');
  const [experience, setExperience] = useState([{ role: '', company: '', duration: '', description: '' }]);
  const [projects, setProjects] = useState([{ title: '', tech: '', description: '' }]);
  const [certifications, setCertifications] = useState([]);
  const [newCert, setNewCert] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await careerService.getMyProfile();
        if (!active || !data) return;
        if (data.computedEducation) setEducation(data.computedEducation);
        if (Array.isArray(data.skillsJson)) setSkills(data.skillsJson.map((s) => String(s?.name || s)));
        if (Array.isArray(data.experienceJson) && data.experienceJson.length > 0) {
          setExperience(data.experienceJson);
        }
        if (Array.isArray(data.projectsJson) && data.projectsJson.length > 0) {
          setProjects(data.projectsJson);
        }
        if (Array.isArray(data.certificationsJson)) {
          setCertifications(data.certificationsJson);
        }
        if (data.resumeFile) setResumeFile(data.resumeFile);
      } catch (err) {
        if (active) setStatusMsg(err?.response?.data?.message || 'Unable to load career profile.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const handleAddSkill = () => {
    const trimmed = newSkill.trim();
    if (trimmed && !skills.includes(trimmed) && skills.length < 50) {
      setSkills((prev) => [...prev, trimmed]);
      setNewSkill('');
    }
  };

  const handleRemoveSkill = (skillToRemove) => {
    setSkills((prev) => prev.filter((s) => s !== skillToRemove));
  };

  const handleAddCert = () => {
    const trimmed = newCert.trim();
    if (trimmed && certifications.length < 50) {
      setCertifications((prev) => [...prev, { title: trimmed }]);
      setNewCert('');
    }
  };

  const cleanExperience = () =>
    experience.filter((e) => e.role?.trim() || e.company?.trim() || e.description?.trim());
  const cleanProjects = () =>
    projects.filter((p) => p.title?.trim() || p.description?.trim());

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg('');
    try {
      await careerService.saveMyProfile({
        skillsJson: skills,
        experienceJson: cleanExperience(),
        projectsJson: cleanProjects(),
        certificationsJson: certifications,
      });
      setStatusMsg('Career profile saved to database.');
    } catch (err) {
      setStatusMsg(err?.response?.data?.message || 'Failed to save career profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePdf = async () => {
    setGenerating(true);
    setStatusMsg('');
    try {
      await careerService.saveMyProfile({
        skillsJson: skills,
        experienceJson: cleanExperience(),
        projectsJson: cleanProjects(),
        certificationsJson: certifications,
      });
      const res = await careerService.generateResumePdf();
      if (res?.file) setResumeFile(res.file);
      setStatusMsg('Resume PDF generated and saved. It is now available in your Placement resume picker.');
    } catch (err) {
      setStatusMsg(err?.response?.data?.message || 'Failed to generate resume PDF.');
    } finally {
      setGenerating(false);
    }
  };

  const fullName = user?.name || user?.fullName || 'Student';
  const completenessScore = Math.min(
    100,
    (education.program && education.program !== 'Not set' ? 25 : 0) +
      (skills.length > 0 ? Math.min(25, skills.length * 5) : 0) +
      (cleanProjects().length > 0 ? 25 : 0) +
      (cleanExperience().length > 0 ? 15 : 0) +
      (certifications.length > 0 ? 10 : 0),
  );

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading career profile...</div>;
  }

  return (
    <>
      <div className="resume-hero">
        <div className="resume-hero-left">
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
            <div className="resume-hero-badge"><i className="fa-solid fa-file-lines"></i> Official Resume Builder</div>
          </div>
          <h1>Resume Builder</h1>
          <p>Your education and CGPA are synced directly from your academic record. Save your sections and generate an official PDF for placement applications.</p>
        </div>
        <div className="ats-ring-box">
          <div className="ats-ring">
            <svg viewBox="0 0 120 120">
              <defs>
                <linearGradient id="atsGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: '#a78bfa' }} />
                  <stop offset="100%" style={{ stopColor: '#10b981' }} />
                </linearGradient>
              </defs>
              <circle cx="60" cy="60" r="55" className="ats-ring-bg" />
              <circle cx="60" cy="60" r="55" className="ats-ring-progress" />
            </svg>
            <div className="ats-ring-label">
              <div className="ats-ring-value">{completenessScore}%</div>
              <div className="ats-ring-text">Complete</div>
            </div>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div style={{ margin: '0 0 16px', padding: '12px 16px', borderRadius: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', fontSize: '13px', fontWeight: 600 }}>
          {statusMsg}
        </div>
      )}

      <div className="resume-builder-pane">
        <div className="builder-form-side">
          <div className="form-section">
            <div className="form-section-header">
              <div className="form-section-title"><i className="fa-solid fa-graduation-cap"></i> Verified Academic Record (Read-Only)</div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Program</label>
                <input type="text" value={education.program} readOnly style={{ background: '#f8fafc' }} />
              </div>
              <div className="form-group">
                <label>Institution</label>
                <input type="text" value={instName} readOnly style={{ background: '#f8fafc' }} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>CGPA (Verified)</label>
                <input type="text" value={education.cgpa ?? 0} readOnly style={{ background: '#f8fafc' }} />
              </div>
              <div className="form-group">
                <label>Roll Number / Batch</label>
                <input type="text" value={`${education.rollNumber || ''} (${education.batch || ''})`} readOnly style={{ background: '#f8fafc' }} />
              </div>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-header">
              <div className="form-section-title"><i className="fa-solid fa-briefcase"></i> Experience</div>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setExperience((prev) => [...prev, { role: '', company: '', duration: '', description: '' }])}
              >
                + Add
              </button>
            </div>
            {experience.map((exp, idx) => (
              <div key={idx} style={{ marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid #e2e8f0' }}>
                <div className="form-row">
                  <div className="form-group">
                    <label>Role</label>
                    <input
                      type="text"
                      value={exp.role || ''}
                      onChange={(e) => setExperience((prev) => prev.map((x, i) => (i === idx ? { ...x, role: e.target.value } : x)))}
                      placeholder="e.g., Software Intern"
                    />
                  </div>
                  <div className="form-group">
                    <label>Company</label>
                    <input
                      type="text"
                      value={exp.company || ''}
                      onChange={(e) => setExperience((prev) => prev.map((x, i) => (i === idx ? { ...x, company: e.target.value } : x)))}
                      placeholder="Organization"
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>Description</label>
                  <textarea
                    rows="2"
                    value={exp.description || ''}
                    onChange={(e) => setExperience((prev) => prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                    placeholder="Key responsibilities and outcomes..."
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="form-section">
            <div className="form-section-header">
              <div className="form-section-title"><i className="fa-solid fa-diagram-project"></i> Projects</div>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setProjects((prev) => [...prev, { title: '', tech: '', description: '' }])}
              >
                + Add
              </button>
            </div>
            {projects.map((proj, idx) => (
              <div key={idx} style={{ marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid #e2e8f0' }}>
                <div className="form-row">
                  <div className="form-group">
                    <label>Project Title</label>
                    <input
                      type="text"
                      value={proj.title || ''}
                      onChange={(e) => setProjects((prev) => prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))}
                      placeholder="Project name"
                    />
                  </div>
                  <div className="form-group">
                    <label>Tech Stack</label>
                    <input
                      type="text"
                      value={proj.tech || ''}
                      onChange={(e) => setProjects((prev) => prev.map((x, i) => (i === idx ? { ...x, tech: e.target.value } : x)))}
                      placeholder="React, Node.js, PostgreSQL"
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>Description</label>
                  <textarea
                    rows="2"
                    value={proj.description || ''}
                    onChange={(e) => setProjects((prev) => prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                    placeholder="What you built and achieved..."
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="form-section">
            <div className="form-section-header">
              <div className="form-section-title"><i className="fa-solid fa-code"></i> Skills</div>
            </div>
            <div className="skill-tags-box">
              {skills.map((skill) => (
                <span key={skill} className="skill-tag">
                  {skill} <span className="remove" onClick={() => handleRemoveSkill(skill)}>&times;</span>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddSkill(); } }}
                placeholder="Add a skill (press Enter)..."
                style={{ flex: 1, padding: '6px 12px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '13px' }}
              />
              <button type="button" onClick={handleAddSkill} className="btn btn-sm btn-outline">Add</button>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-header">
              <div className="form-section-title"><i className="fa-solid fa-certificate"></i> Certifications</div>
            </div>
            <div className="skill-tags-box">
              {certifications.map((c, idx) => (
                <span key={idx} className="skill-tag">
                  {c.title || String(c)}{' '}
                  <span className="remove" onClick={() => setCertifications((prev) => prev.filter((_, i) => i !== idx))}>&times;</span>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
              <input
                type="text"
                value={newCert}
                onChange={(e) => setNewCert(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddCert(); } }}
                placeholder="Add certification..."
                style={{ flex: 1, padding: '6px 12px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '13px' }}
              />
              <button type="button" onClick={handleAddCert} className="btn btn-sm btn-outline">Add</button>
            </div>
          </div>
        </div>

        <div className="preview-side">
          <div className="preview-header">
            <div className="preview-title"><i className="fa-solid fa-eye"></i> Live Preview</div>
            <div className="preview-actions" style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-sm btn-outline" onClick={handleSave} disabled={saving}>
                <i className="fa-solid fa-floppy-disk"></i> {saving ? 'Saving...' : 'Save'}
              </button>
              <button className="btn btn-sm btn-primary" onClick={handleGeneratePdf} disabled={generating}>
                <i className="fa-solid fa-file-pdf"></i> {generating ? 'Generating...' : 'Generate PDF'}
              </button>
            </div>
          </div>
          {resumeFile && (
            <div style={{ padding: '10px 14px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', marginBottom: '12px', fontSize: '12.5px', color: '#065f46', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Saved PDF: <strong>{resumeFile.originalName || 'Resume.pdf'}</strong></span>
              <a href={`/api/files/${resumeFile.id}`} target="_blank" rel="noreferrer" style={{ color: '#047857', fontWeight: 700 }}>
                Download
              </a>
            </div>
          )}
          <div className="resume-preview-frame">
            <div className="rp-header">
              <div className="rp-name">{fullName}</div>
              <div className="rp-subtitle">{education.program} • {education.rollNumber}</div>
              <div className="rp-contact">
                <span><i className="fa-solid fa-envelope"></i> {user?.email || ''}</span>
              </div>
            </div>

            <div className="rp-section">
              <div className="rp-section-title">Education</div>
              <div className="rp-item">
                <div className="rp-item-header">
                  <div className="rp-item-title">{education.program}</div>
                  <div className="rp-item-date">{education.batch}</div>
                </div>
                <div className="rp-item-sub">{instName} • CGPA: {education.cgpa}</div>
              </div>
            </div>

            {cleanExperience().length > 0 && (
              <div className="rp-section">
                <div className="rp-section-title">Experience</div>
                {cleanExperience().map((exp, idx) => (
                  <div key={idx} className="rp-item">
                    <div className="rp-item-header">
                      <div className="rp-item-title">{exp.role}</div>
                      <div className="rp-item-date">{exp.duration || ''}</div>
                    </div>
                    <div className="rp-item-sub">{exp.company}</div>
                    <div className="rp-item-desc">{exp.description}</div>
                  </div>
                ))}
              </div>
            )}

            {cleanProjects().length > 0 && (
              <div className="rp-section">
                <div className="rp-section-title">Projects</div>
                {cleanProjects().map((proj, idx) => (
                  <div key={idx} className="rp-item">
                    <div className="rp-item-header">
                      <div className="rp-item-title">{proj.title}</div>
                      <div className="rp-item-date">{proj.tech}</div>
                    </div>
                    <div className="rp-item-desc">{proj.description}</div>
                  </div>
                ))}
              </div>
            )}

            {skills.length > 0 && (
              <div className="rp-section">
                <div className="rp-section-title">Skills</div>
                <div className="rp-skills-list">
                  {skills.map((skill) => (
                    <span key={skill} className="rp-skill-pill">{skill}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default LmsCareerResume;

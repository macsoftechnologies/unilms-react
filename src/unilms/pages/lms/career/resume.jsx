import React, { useEffect, useState } from 'react';
import { useTenant } from '../../../context/TenantContext';
import careerService from '../../../services/career.service';
import filesService from '../../../services/files.service';
import { computeAtsScore } from '../../../utils/atsScore';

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
  const [openSection, setOpenSection] = useState('academic');
  const toggleSection = (key) => setOpenSection((prev) => (prev === key ? '' : key));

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
      if (res?.file) {
        setResumeFile(res.file);
        await filesService.downloadFile(res.file.id, res.file.originalName || 'Resume.pdf');
      }
      setStatusMsg('Resume PDF generated and downloaded. It is also available in your Placement resume picker.');
    } catch (err) {
      setStatusMsg(err?.response?.data?.message || 'Failed to generate resume PDF.');
    } finally {
      setGenerating(false);
    }
  };

  const fullName = user?.name || user?.fullName || 'Student';
  const completenessScore = computeAtsScore({
    program: education.program,
    skills,
    projects: cleanProjects(),
    experience: cleanExperience(),
    certifications,
  });

  if (loading) {
    return <div style={{ padding: '28px', textAlign: 'center', color: 'var(--c-text-muted)' }}>Loading career profile...</div>;
  }

  const scoreLabel = completenessScore >= 80 ? 'Excellent!' : completenessScore >= 50 ? 'Looking Good!' : 'Getting Started';
  const rRing = 50;
  const cRing = 2 * Math.PI * rRing;
  const ringOffset = cRing - (completenessScore / 100) * cRing;

  return (
    <div style={{ maxWidth: '1120px', margin: '0 auto', paddingBottom: '28px' }}>
      <div
        style={{
          background: 'linear-gradient(135deg, #EEF2FF 0%, #FFFFFF 55%, #ECFDF5 100%)',
          border: '1px solid var(--border, var(--c-border))',
          borderRadius: '22px',
          padding: '16px 20px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '22px', flexWrap: 'wrap', flex: 1 }}>
          <div style={{ position: 'relative', width: '116px', height: '116px', flexShrink: 0 }}>
            <svg width="116" height="116" viewBox="0 0 116 116">
              <defs>
                <linearGradient id="atsRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#06b6d4" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
              <circle cx="58" cy="58" r={rRing} fill="none" stroke="#E2E8F0" strokeWidth="10" />
              <circle
                cx="58"
                cy="58"
                r={rRing}
                fill="none"
                stroke="url(#atsRingGrad)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={cRing}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 58 58)"
              />
            </svg>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: '22px', fontWeight: 700, color: '#0d253d', lineHeight: 1 }}>{completenessScore}</span>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-success-fg)', marginTop: '2px' }}>ATS Score</span>
            </div>
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-brand)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
              Official Resume Builder
            </div>
            <h1 style={{ margin: '0 0 6px', fontSize: '25px', fontWeight: 700, color: '#0d253d' }}>
              Your Resume is <span style={{ color: 'var(--c-success-fg)' }}>{scoreLabel}!</span>
            </h1>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--c-text-muted)', maxWidth: '440px' }}>
              Build a clean resume for placements.
            </p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{ padding: '9px 20px', borderRadius: '999px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: '#0d253d', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
              >
                {saving ? 'Saving...' : 'Save Resume'}
              </button>
              <button
                type="button"
                onClick={handleGeneratePdf}
                disabled={generating}
                style={{ padding: '9px 20px', borderRadius: '999px', border: 'none', background: 'var(--c-brand)', color: '#fff', fontWeight: 700, fontSize: '13px', cursor: 'pointer', boxShadow: '0 4px 14px rgba(83,58,253,0.28)' }}
              >
                <i className="fa-solid fa-file-pdf me-1"></i>
                {generating ? 'Generating...' : 'Download PDF'}
              </button>
            </div>
          </div>
        </div>

        {/* Mini Resume Card Preview + Green Checkmark Badge (matching Showcase) */}
        <div style={{ position: 'relative', width: '150px', height: '156px', background: 'var(--c-surface)', borderRadius: '14px', border: '1px solid var(--c-border)', padding: '14px', boxShadow: '0 10px 24px rgba(15, 23, 42, 0.08)', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'linear-gradient(135deg, #2563eb, #533afd)', color: '#fff', fontSize: '12px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {(fullName || 'ST').slice(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1, display: 'grid', gap: '4px' }}>
              <div style={{ height: '6px', borderRadius: '4px', background: '#1e293b', width: '85%' }} />
              <div style={{ height: '4px', borderRadius: '4px', background: '#cbd5e1', width: '60%' }} />
            </div>
          </div>
          <div style={{ height: '5px', borderRadius: '4px', background: '#e2e8f0', width: '92%' }} />
          <div style={{ height: '5px', borderRadius: '4px', background: '#e2e8f0', width: '78%' }} />
          <div style={{ height: '5px', borderRadius: '4px', background: 'var(--c-info-bg)', width: '64%', marginTop: '4px' }} />
          <div style={{ height: '5px', borderRadius: '4px', background: '#e2e8f0', width: '88%' }} />
          <div style={{ height: '5px', borderRadius: '4px', background: '#e2e8f0', width: '72%' }} />
          <div style={{ position: 'absolute', right: '-10px', bottom: '-10px', width: '36px', height: '36px', borderRadius: '50%', background: '#10b981', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', boxShadow: '0 6px 14px rgba(16,185,129,0.35)', border: '3px solid #fff' }}>
            <i className="fa-solid fa-check"></i>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div style={{ margin: '0 0 16px', padding: '12px 16px', borderRadius: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', fontSize: '13px', fontWeight: 600 }}>
          {statusMsg}
        </div>
      )}

      <div className="resume-builder-pane">
        <div className="builder-form-side" style={{ display: 'grid', gap: '12px', alignContent: 'start' }}>
          {/* 1. Academic Details */}
          <div className="form-section" style={{ padding: 0, overflow: 'hidden', borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', boxShadow: '0 2px 10px rgba(15,23,42,0.04)' }}>
            <button
              type="button"
              onClick={() => toggleSection('academic')}
              style={{ width: '100%', padding: '14px 18px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', flexShrink: 0 }}>
                  <i className="fa-solid fa-graduation-cap"></i>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Academic Details</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                    {education.program} • CGPA: {education.cgpa ?? 0}
                  </div>
                </div>
              </div>
              <i className={`fa-solid fa-chevron-${openSection === 'academic' ? 'down' : 'right'}`} style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}></i>
            </button>
            {openSection === 'academic' && (
              <div style={{ padding: '12px 18px 18px', borderTop: '1px solid #f1f5f9', display: 'grid', gap: '10px' }}>
                <div className="form-group">
                  <label>Program</label>
                  <input type="text" value={education.program} readOnly style={{ background: 'var(--c-surface-subtle)', width: '100%' }} />
                </div>
                <div className="form-group">
                  <label>Institution</label>
                  <input type="text" value={instName} readOnly style={{ background: 'var(--c-surface-subtle)', width: '100%' }} />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>CGPA (Verified)</label>
                    <input type="text" value={education.cgpa ?? 0} readOnly style={{ background: 'var(--c-surface-subtle)' }} />
                  </div>
                  <div className="form-group">
                    <label>Roll Number / Batch</label>
                    <input type="text" value={`${education.rollNumber || ''} (${education.batch || ''})`} readOnly style={{ background: 'var(--c-surface-subtle)' }} />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Experience */}
          <div className="form-section" style={{ padding: 0, overflow: 'hidden', borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', boxShadow: '0 2px 10px rgba(15,23,42,0.04)' }}>
            <button
              type="button"
              onClick={() => toggleSection('experience')}
              style={{ width: '100%', padding: '14px 18px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--c-surface-subtle)', color: 'var(--c-text-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', flexShrink: 0 }}>
                  <i className="fa-solid fa-briefcase"></i>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Experience</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                    {experience.filter((e) => e.role || e.company).length} {experience.filter((e) => e.role || e.company).length === 1 ? 'Entry' : 'Entries'}
                  </div>
                </div>
              </div>
              <i className={`fa-solid fa-chevron-${openSection === 'experience' ? 'down' : 'right'}`} style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}></i>
            </button>
            {openSection === 'experience' && (
              <div style={{ padding: '12px 18px 18px', borderTop: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => setExperience((prev) => [...prev, { role: '', company: '', duration: '', description: '' }])}
                  >
                    + Add Experience
                  </button>
                </div>
                {experience.map((exp, idx) => (
                  <div key={idx} style={{ marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid var(--c-border)' }}>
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
            )}
          </div>

          {/* 3. Projects */}
          <div className="form-section" style={{ padding: 0, overflow: 'hidden', borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', boxShadow: '0 2px 10px rgba(15,23,42,0.04)' }}>
            <button
              type="button"
              onClick={() => toggleSection('projects')}
              style={{ width: '100%', padding: '14px 18px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', flexShrink: 0 }}>
                  <i className="fa-solid fa-diagram-project"></i>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Projects</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                    {projects.filter((p) => p.title).length} Projects
                  </div>
                </div>
              </div>
              <i className={`fa-solid fa-chevron-${openSection === 'projects' ? 'down' : 'right'}`} style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}></i>
            </button>
            {openSection === 'projects' && (
              <div style={{ padding: '12px 18px 18px', borderTop: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => setProjects((prev) => [...prev, { title: '', tech: '', description: '' }])}
                  >
                    + Add Project
                  </button>
                </div>
                {projects.map((proj, idx) => (
                  <div key={idx} style={{ marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid var(--c-border)' }}>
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
            )}
          </div>

          {/* 4. Skills */}
          <div className="form-section" style={{ padding: 0, overflow: 'hidden', borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', boxShadow: '0 2px 10px rgba(15,23,42,0.04)' }}>
            <button
              type="button"
              onClick={() => toggleSection('skills')}
              style={{ width: '100%', padding: '14px 18px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', flexShrink: 0 }}>
                  <i className="fa-solid fa-code"></i>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Skills</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                    {skills.length > 0 ? `${skills.slice(0, 3).join(', ')}${skills.length > 3 ? ` + ${skills.length - 3} more` : ''}` : 'No skills added yet'}
                  </div>
                </div>
              </div>
              <i className={`fa-solid fa-chevron-${openSection === 'skills' ? 'down' : 'right'}`} style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}></i>
            </button>
            {openSection === 'skills' && (
              <div style={{ padding: '12px 18px 18px', borderTop: '1px solid #f1f5f9' }}>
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
                    style={{ flex: 1, padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                  <button type="button" onClick={handleAddSkill} className="btn btn-sm btn-outline">Add</button>
                </div>
              </div>
            )}
          </div>

          {/* 5. Certifications */}
          <div className="form-section" style={{ padding: 0, overflow: 'hidden', borderRadius: '16px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', boxShadow: '0 2px 10px rgba(15,23,42,0.04)' }}>
            <button
              type="button"
              onClick={() => toggleSection('certifications')}
              style={{ width: '100%', padding: '14px 18px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', flexShrink: 0 }}>
                  <i className="fa-solid fa-certificate"></i>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Certifications</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                    {certifications.length} {certifications.length === 1 ? 'Certification' : 'Certifications'}
                  </div>
                </div>
              </div>
              <i className={`fa-solid fa-chevron-${openSection === 'certifications' ? 'down' : 'right'}`} style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}></i>
            </button>
            {openSection === 'certifications' && (
              <div style={{ padding: '12px 18px 18px', borderTop: '1px solid #f1f5f9' }}>
                <div className="skill-tags-box">
                  {certifications.map((c, idx) => (
                    <span key={idx} className="skill-tag">
                      {typeof c === 'string' ? c : (c?.title || c?.name || '')}{' '}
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
                    style={{ flex: 1, padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                  <button type="button" onClick={handleAddCert} className="btn btn-sm btn-outline">Add</button>
                </div>
              </div>
            )}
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
            <div style={{ padding: '10px 14px', background: 'var(--c-success-bg)', border: '1px solid #a7f3d0', borderRadius: '8px', marginBottom: '12px', fontSize: '12.5px', color: '#065f46', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Saved PDF: <strong>{resumeFile.originalName || 'Resume.pdf'}</strong></span>
              <button
                type="button"
                onClick={() => filesService.downloadFile(resumeFile.id, resumeFile.originalName || 'Resume.pdf')
                  .catch((err) => setStatusMsg(err?.response?.data?.message || 'Could not download the resume.'))}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--c-success-fg)', fontWeight: 700 }}
              >
                Download
              </button>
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
    </div>
  );
};

export default LmsCareerResume;

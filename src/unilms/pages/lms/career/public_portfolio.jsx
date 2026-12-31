import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import apiClient from '../../../services/api';

const PublicPortfolioPage = () => {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiClient.get(`/career/portfolio/${encodeURIComponent(slug || '')}`);
        if (mounted) setData(res?.data || res);
      } catch (err) {
        if (mounted) {
          setError(err?.response?.data?.message || 'This portfolio is private or could not be found.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', color: '#475569', fontWeight: 600 }}>
        Loading portfolio...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: '18px' }}>
        <div style={{ maxWidth: '460px', width: '100%', background: '#fff', borderRadius: '16px', padding: '20px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>Portfolio Unavailable</h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: '13.5px' }}>{error || 'Not found.'}</p>
        </div>
      </div>
    );
  }

  // Server shape: { studentName, rollNumber, program, batch, institution, cgpa, skills, projects, portfolio }
  const studentName = data.studentName || 'Student Portfolio';
  const projects = Array.isArray(data.projects) ? data.projects : [];
  const skills = Array.isArray(data.skills) ? data.skills : [];
  const links = data.portfolio && typeof data.portfolio === 'object' ? data.portfolio : {};
  const certifications = Array.isArray(data.certifications) ? data.certifications : [];

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '32px 16px' }}>
      <div style={{ maxWidth: '860px', margin: '0 auto', display: 'grid', gap: '20px' }}>
        <div style={{ background: 'linear-gradient(135deg, #1e1b4b, #4338ca)', color: '#fff', borderRadius: '18px', padding: '20px' }}>
          <h1 style={{ margin: '0 0 6px', fontSize: '22px', fontWeight: 700 }}>{studentName}</h1>
          <div style={{ fontSize: '13.5px', opacity: 0.9 }}>
            {links.headline ? `${links.headline} • ` : ''}
            {data.program || 'Academic Program'}
            {data.rollNumber ? ` • ${data.rollNumber}` : ''}
          </div>
          <div style={{ fontSize: '13px', opacity: 0.85, marginTop: '4px' }}>
            {data.institution || ''}
            {data.batch && data.batch !== 'Not set' ? ` • Batch ${data.batch}` : ''}
            {data.cgpa !== undefined && data.cgpa !== null && Number(data.cgpa) > 0 ? ` • CGPA ${Number(data.cgpa).toFixed(2)}` : ''}
          </div>
          {links.bio && <p style={{ margin: '14px 0 0', fontSize: '13.5px', lineHeight: 1.6, opacity: 0.95 }}>{links.bio}</p>}
          {(links.linkedin || links.github || links.website) && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px' }}>
              {links.linkedin && <a href={links.linkedin} target="_blank" rel="noreferrer" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', padding: '6px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, textDecoration: 'none' }}>LinkedIn</a>}
              {links.github && <a href={links.github} target="_blank" rel="noreferrer" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', padding: '6px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, textDecoration: 'none' }}>GitHub</a>}
              {links.website && <a href={links.website} target="_blank" rel="noreferrer" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', padding: '6px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, textDecoration: 'none' }}>Website</a>}
            </div>
          )}
        </div>

        {skills.length > 0 && (
          <div style={{ background: '#fff', borderRadius: '16px', padding: '22px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>Skills</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {skills.map((s, idx) => (
                <span key={idx} style={{ background: '#eef2ff', color: '#4338ca', padding: '5px 12px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 700 }}>
                  {String(s?.name || s)}
                </span>
              ))}
            </div>
          </div>
        )}

        <div style={{ background: '#fff', borderRadius: '16px', padding: '22px', border: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>Projects</h3>
          {projects.length === 0 ? (
            <p style={{ margin: 0, color: '#64748b', fontSize: '13px' }}>No projects listed yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {projects.map((p, idx) => (
                <div key={idx} style={{ padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>{p.title || 'Project'}</div>
                  {p.tech && <div style={{ fontSize: '12px', color: '#4f46e5', fontWeight: 600, marginTop: '2px' }}>{p.tech}</div>}
                  {p.description && <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>{p.description}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        {certifications.length > 0 && (
          <div style={{ background: '#fff', borderRadius: '16px', padding: '22px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>Certifications</h3>
            <ul style={{ margin: 0, paddingLeft: '18px', color: '#475569', fontSize: '13px' }}>
              {certifications.map((c, idx) => (
                <li key={idx}>{String(c?.name || c?.title || c)}{c?.issuer ? ` — ${c.issuer}` : ''}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default PublicPortfolioPage;

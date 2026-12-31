import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTenant } from '../../../context/TenantContext';
import { isLmsFeatureOn } from '../../../utils/lmsFeatures';
import careerService from '../../../services/career.service';
import interviewService from '../../../services/interview.service';
import placementsService from '../../../services/placements.service';
import { atsScoreFromProfile } from '../../../utils/atsScore';

const LmsCareerIndex = () => {
  const { currentTenant, tenant } = useTenant();
  const activeTenant = currentTenant || tenant;

  const [atsScore, setAtsScore] = useState(0);
  const [projectsCount, setProjectsCount] = useState(0);
  const [isPublic, setIsPublic] = useState(false);
  const [drivesCount, setDrivesCount] = useState(0);
  const [sessionsCount, setSessionsCount] = useState(0);
  const [avgInterviewPct, setAvgInterviewPct] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [summaryRes, interviewRes, drivesRes] = await Promise.all([
        careerService.getMySummary().catch(() => null),
        isLmsFeatureOn(activeTenant, 'interviewPrep')
          ? interviewService.getMySessions().catch(() => null)
          : Promise.resolve(null),
        placementsService.getApplications().catch(() => []),
      ]);
      if (!alive) return;
      if (summaryRes) {
        setAtsScore(atsScoreFromProfile(summaryRes));
        setProjectsCount(Array.isArray(summaryRes.projectsJson) ? summaryRes.projectsJson.length : 0);
        setIsPublic(Boolean(summaryRes.isPortfolioPublic));
      }
      if (interviewRes) {
        setSessionsCount(Number(interviewRes.totalSessions || 0));
        setAvgInterviewPct(interviewRes.avgScorePct ?? null);
      }
      if (Array.isArray(drivesRes)) {
        setDrivesCount(drivesRes.length);
      }
    })();
    return () => { alive = false; };
  }, [activeTenant]);

  const showResume = isLmsFeatureOn(activeTenant, 'resumeBuilder');
  const showPortfolio = isLmsFeatureOn(activeTenant, 'portfolio');
  const showInterview = isLmsFeatureOn(activeTenant, 'interviewPrep');
  const showMasterclasses = isLmsFeatureOn(activeTenant, 'masterclasses');

  return (
    <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '4px 0 28px', display: 'grid', gap: '20px' }}>
      {/* Hero Banner */}
      <div
        style={{
          borderRadius: '20px',
          background: 'linear-gradient(120deg, #1e3a8a 0%, #3b82f6 55%, #6366f1 100%)',
          color: '#fff',
          padding: '18px 22px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          alignItems: 'center',
          gap: '20px',
          boxShadow: '0 14px 36px rgba(37, 99, 235, 0.22)',
          overflow: 'hidden',
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              background: 'rgba(255,255,255,0.18)',
              padding: '5px 12px',
              borderRadius: '999px',
              fontSize: '12px',
              fontWeight: 700,
              marginBottom: '12px',
            }}
          >
            <i className="fa-solid fa-sparkles"></i> Career &amp; Employability Suite
          </span>
          <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(26px, 3vw, 34px)', fontWeight: 700, lineHeight: 1.12, letterSpacing: '-0.02em', color: '#fff' }}>
            Build Your Career Step by Step
          </h1>
          <p style={{ margin: '0 0 18px', fontSize: '13.5px', color: 'rgba(255,255,255,0.9)', lineHeight: 1.5 }}>
            Learn. Prepare. Showcase. Get Hired.
          </p>
          <a
            href="#toolkit-grid"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--c-surface)',
              color: '#1e3a8a',
              padding: '10px 18px',
              borderRadius: '999px',
              fontWeight: 700,
              fontSize: '13px',
              textDecoration: 'none',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.12)',
            }}
          >
            Explore Your Toolkit <i className="fa-solid fa-arrow-right"></i>
          </a>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
          <img
            src="/images/lms/career-hero-student.jpg"
            alt="Student Career Launchpad"
            style={{ width: '100%', maxWidth: '300px', borderRadius: '16px', objectFit: 'cover', boxShadow: '0 10px 24px rgba(15,23,42,0.22)' }}
          />
        </div>
      </div>

      {/* 4 Real KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
        <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, var(--c-border))', borderRadius: '16px', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 2px 8px rgba(0,55,112,0.05)' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '999px', border: '4px solid #10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '14px', color: '#065f46', flexShrink: 0 }}>
            {atsScore}
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main, #0d253d)' }}>Resume ATS Score</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748d)' }}>{atsScore} / 100</div>
          </div>
        </div>

        <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, var(--c-border))', borderRadius: '16px', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 2px 8px rgba(0,55,112,0.05)' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', flexShrink: 0 }}>
            <i className="fa-solid fa-briefcase"></i>
          </div>
          <div>
            <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main, #0d253d)', lineHeight: 1.1 }}>{drivesCount}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748d)', marginTop: '2px' }}>Drives Applied</div>
          </div>
        </div>

        <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, var(--c-border))', borderRadius: '16px', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 2px 8px rgba(0,55,112,0.05)' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'var(--c-info-bg)', color: '#0284C7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', flexShrink: 0 }}>
            <i className="fa-solid fa-globe"></i>
          </div>
          <div>
            <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main, #0d253d)', lineHeight: 1.1 }}>{projectsCount}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748d)', marginTop: '2px' }}>
              Portfolio Projects · {isPublic ? 'Public' : 'Private'}
            </div>
          </div>
        </div>

        <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, var(--c-border))', borderRadius: '16px', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 2px 8px rgba(0,55,112,0.05)' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', flexShrink: 0 }}>
            <i className="fa-solid fa-comments"></i>
          </div>
          <div>
            <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main, #0d253d)', lineHeight: 1.1 }}>{sessionsCount}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748d)', marginTop: '2px' }}>
              Interview Sessions{avgInterviewPct != null ? ` · Avg ${avgInterviewPct}%` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Toolkit Cards */}
      <div id="toolkit-grid">
        <style>{`
          .hub-toolkit-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 14px;
          }
          @media (max-width: 1024px) {
            .hub-toolkit-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }
          }
          @media (max-width: 600px) {
            .hub-toolkit-grid {
              grid-template-columns: 1fr;
            }
          }
        `}</style>
        <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main, #0d253d)' }}>
          Your Career Toolkit
        </h2>
        <div className="hub-toolkit-grid">
          {showResume && (
            <Link to="/unilms/lms/career/resume" style={{ textDecoration: 'none', borderRadius: '18px', padding: '20px', background: 'linear-gradient(135deg, #DBEAFE 0%, #93C5FD 100%)', color: 'var(--c-text-strong)', display: 'grid', gap: '10px', boxShadow: '0 4px 14px rgba(59,130,246,0.14)' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#2563EB', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
                <i className="fa-solid fa-file-lines"></i>
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700 }}>Resume Builder</div>
              <div style={{ fontSize: '12.5px', color: '#1e3a8a', lineHeight: 1.45 }}>Create an ATS-friendly resume with verified academic CGPA &amp; PDF export.</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <span style={{ width: '28px', height: '28px', borderRadius: '999px', background: '#1e293b', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}>→</span>
              </div>
            </Link>
          )}

          {showPortfolio && (
            <Link to="/unilms/lms/career/portfolio" style={{ textDecoration: 'none', borderRadius: '18px', padding: '20px', background: 'linear-gradient(135deg, #CCFBF1 0%, #6EE7B7 100%)', color: 'var(--c-text-strong)', display: 'grid', gap: '10px', boxShadow: '0 4px 14px rgba(16,185,129,0.14)' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#059669', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
                <i className="fa-solid fa-globe"></i>
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700 }}>Digital Portfolio</div>
              <div style={{ fontSize: '12.5px', color: '#065f46', lineHeight: 1.45 }}>Showcase your projects &amp; skills with a shareable public link.</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <span style={{ width: '28px', height: '28px', borderRadius: '999px', background: '#1e293b', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}>→</span>
              </div>
            </Link>
          )}

          {showInterview && (
            <Link to="/unilms/lms/career/interview" style={{ textDecoration: 'none', borderRadius: '18px', padding: '20px', background: 'linear-gradient(135deg, #FFEDD5 0%, #FDBA74 100%)', color: 'var(--c-text-strong)', display: 'grid', gap: '10px', boxShadow: '0 4px 14px rgba(249,115,22,0.14)' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#EA580C', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
                <i className="fa-solid fa-comments"></i>
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700 }}>Interview Prep</div>
              <div style={{ fontSize: '12.5px', color: '#7c2d12', lineHeight: 1.45 }}>Practice role-based MCQs &amp; HR questions matched to your skills.</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <span style={{ width: '28px', height: '28px', borderRadius: '999px', background: '#1e293b', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}>→</span>
              </div>
            </Link>
          )}

          {showMasterclasses && (
            <Link to="/unilms/lms/learn" style={{ textDecoration: 'none', borderRadius: '18px', padding: '20px', background: 'var(--c-brand)', color: '#fff', display: 'grid', gap: '10px', boxShadow: '0 4px 14px rgba(83,58,253,0.22)' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(255,255,255,0.2)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
                <i className="fa-solid fa-play"></i>
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700 }}>Masterclasses</div>
              <div style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.9)', lineHeight: 1.45 }}>Learn from curated courses and track your lesson progress.</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <span style={{ width: '28px', height: '28px', borderRadius: '999px', background: 'var(--c-surface)', color: 'var(--c-brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700 }}>→</span>
              </div>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default LmsCareerIndex;

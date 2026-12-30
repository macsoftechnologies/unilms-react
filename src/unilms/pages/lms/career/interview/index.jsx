import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import interviewService from '../../../../services/interview.service';
import { useTenant } from '../../../../context/TenantContext';
import { isLmsFeatureOn } from '../../../../utils/lmsFeatures';
import FeatureOff from '../../FeatureOff';

const card = {
  background: 'var(--surface, #ffffff)',
  border: '1px solid var(--border, #e3e8ee)',
  borderRadius: '18px',
  padding: '20px',
  color: 'var(--text-main, #0d253d)',
  boxShadow: '0 2px 10px rgba(0, 55, 112, 0.05)',
};

const fieldStyle = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: '10px',
  background: 'var(--surface, #ffffff)',
  border: '1.5px solid var(--border, #cbd5e1)',
  color: 'var(--text-main, #0d253d)',
  fontSize: '13.5px',
  fontWeight: 600,
};

const ScoreDonut = ({ pct }) => {
  const safePct = pct != null ? Math.max(0, Math.min(100, Number(pct))) : 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c - (safePct / 100) * c;
  return (
        <div style={{ position: 'relative', width: '96px', height: '96px', flexShrink: 0 }}>
          <svg width="96" height="96" viewBox="0 0 86 86">
            <defs>
              <linearGradient id="interviewDonutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
            </defs>
            <circle cx="43" cy="43" r={r} fill="none" stroke="#E2E8F0" strokeWidth="8" />
            <circle
              cx="43"
              cy="43"
              r={r}
              fill="none"
              stroke="url(#interviewDonutGrad)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={offset}
              transform="rotate(-90 43 43)"
            />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '18px', color: '#0d253d' }}>
            {pct != null ? `${safePct}%` : '—'}
          </div>
        </div>
        );
};

const InterviewPrepHome = () => {
  const navigate = useNavigate();
        const {currentTenant, tenant} = useTenant();
        const activeTenant = currentTenant || tenant;

        const [loading, setLoading] = useState(true);
        const [starting, setStarting] = useState(false);
        const [featureBlocked, setFeatureBlocked] = useState(false);
        const [error, setError] = useState('');
        const [profile, setProfile] = useState(null);
        const [history, setHistory] = useState(null);

        const [targetRole, setTargetRole] = useState('');
        const [type, setType] = useState('TECHNICAL');
        const [length, setLength] = useState(10);
        const [difficulty, setDifficulty] = useState('AUTO');

  useEffect(() => {
          let alive = true;
    (async () => {
      try {
        const [p, h] = await Promise.all([
        interviewService.getMyProfile(),
        interviewService.getMySessions(),
        ]);
        if (!alive) return;
        setProfile(p);
        setHistory(h);
        if (Array.isArray(p?.roles) && p.roles.length > 0) {
          setTargetRole(p.roles[0]);
        }
      } catch (err) {
        if (!alive) return;
        if (err?.response?.data?.error === 'LMS_FEATURE_OFF') {
          setFeatureBlocked(true);
        } else {
          setError(err?.response?.data?.message || 'Failed to load Interview Prep.');
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {alive = false; };
  }, []);

        if (featureBlocked) return <FeatureOff featureName="Interview Prep" />;

  const handleStart = async (e) => {
          e.preventDefault();
        setError('');
        setStarting(true);
        try {
      const res = await interviewService.createSession({
          targetRole,
          type,
          length: Number(length),
        difficulty,
      });
        navigate(`/unilms/lms/career/interview/session/${res.sessionId}`);
    } catch (err) {
      if (err?.response?.data?.error === 'LMS_FEATURE_OFF') {
          setFeatureBlocked(true);
      } else {
          setError(err?.response?.data?.message || 'Could not start practice session.');
      }
    } finally {
          setStarting(false);
    }
  };

        if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted, #64748d)' }}>Loading Interview Prep…</div>;
  }

        return (
        <div style={{ maxWidth: '1160px', margin: '0 auto', padding: '8px 0 28px', display: 'grid', gap: '18px' }}>
          {error && (
            <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', padding: '12px 16px', borderRadius: '12px', fontSize: '13px', fontWeight: 600 }}>
              <i className="fa-solid fa-circle-exclamation me-2"></i>
              {error}
            </div>
          )}

          {/* Top 2-Column Showcase Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px', alignItems: 'start' }}>
            {/* Left Column: Practice Profile + Start Form */}
            <div style={{ display: 'grid', gap: '16px' }}>
              {profile && (
                    <div style={{ ...card, background: 'linear-gradient(135deg, #EEF2FF 0%, #F0FDF4 100%)', border: '1px solid #C7D2FE', display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                      <div style={{ width: '38px', height: '38px', borderRadius: '999px', background: '#10B981', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 4px 12px rgba(16, 185, 129, 0.28)' }}>
                        <i className="fa-solid fa-check"></i>
                      </div>
                      <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>Your Practice Profile</div>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#334155', lineHeight: 1.5 }}>
                            Questions are based on: {profile.programName} · Semester {profile.semester}
                            {profile.hasSkills ? ` · Skills: ${profile.skills.join(', ')}` : ''}
                          </div>
                          {!profile.hasSkills && (
                            <div style={{ marginTop: '10px', padding: '10px 12px', borderRadius: '10px', background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '12.5px', fontWeight: 600 }}>
                              <span>Add your skills in Resume Builder for tailored questions.</span>
                              {isLmsFeatureOn(activeTenant, 'resumeBuilder') && (
                                <Link to="/unilms/lms/career/resume" style={{ padding: '5px 10px', borderRadius: '999px', background: '#F59E0B', color: '#fff', fontWeight: 700, textDecoration: 'none', fontSize: '12px' }}>
                                  Open Resume Builder
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
          )}

                      <form onSubmit={handleStart} style={{ ...card, display: 'grid', gap: '14px' }}>
                        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Start a Practice Session</h2>

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted, #64748d)', marginBottom: '6px' }}>Target Role</label>
                          <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} style={fieldStyle}>
                            {(profile?.roles || ['Graduate Trainee']).map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted, #64748d)', marginBottom: '6px' }}>Type</label>
                            <select value={type} onChange={(e) => setType(e.target.value)} style={fieldStyle}>
                              <option value="TECHNICAL">Technical MCQ</option>
                              <option value="MIXED">Mixed (Tech + HR)</option>
                              <option value="HR">HR Only</option>
                            </select>
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted, #64748d)', marginBottom: '6px' }}>Length</label>
                            <select value={length} onChange={(e) => setLength(Number(e.target.value))} style={fieldStyle}>
                              <option value={10}>10 Questions</option>
                              <option value={20}>20 Questions</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted, #64748d)', marginBottom: '6px' }}>Difficulty</label>
                          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} style={fieldStyle}>
                            <option value="AUTO">Auto (Matched to Year / Semester)</option>
                            <option value="EASY">Easy</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HARD">Hard</option>
                          </select>
                        </div>

                        <button
                          type="submit"
                          disabled={starting}
                          style={{
                            marginTop: '4px',
                            padding: '12px 20px',
                            borderRadius: '999px',
                            border: 'none',
                            background: 'var(--primary, #533afd)',
                            color: '#fff',
                            fontWeight: 700,
                            fontSize: '14px',
                            cursor: starting ? 'wait' : 'pointer',
                            boxShadow: '0 4px 14px rgba(83, 58, 253, 0.25)',
                          }}
                        >
                          {starting ? 'Preparing Questions…' : 'Start Practice →'}
                        </button>
                      </form>
                    </div>

                    {/* Right Column: My Progress Donut + Mascot Card */}
                    <div style={{ display: 'grid', gap: '16px' }}>
                      <div style={{ ...card, display: 'grid', gap: '14px' }}>
                        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>My Progress</h2>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
                          <ScoreDonut pct={history?.avgScorePct} />
                          <div style={{ display: 'grid', gap: '6px', flex: 1 }}>
                            <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main, #0d253d)' }}>
                              {history?.totalSessions ?? 0} Sessions
                            </div>
                            <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748d)', fontWeight: 600 }}>
                              Avg Score: {history?.avgScorePct != null ? `${history.avgScorePct}%` : '—'}
                            </div>
                            <div>
                              <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted, #64748d)', marginBottom: '4px' }}>Top Skills</div>
                              {history?.strongestSkills?.length > 0 ? (
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                  {history.strongestSkills.map((s) => (
                                    <span key={s.skill} style={{ padding: '3px 10px', borderRadius: '999px', background: '#CCFBF1', color: '#0F766E', fontSize: '11.5px', fontWeight: 700 }}>
                                      {s.skill} ({s.pct}%)
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748d)' }}>Complete a session to rank skills.</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {history?.weakestSkills?.length > 0 && (
                          <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border, #e3e8ee)' }}>
                            <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted, #64748d)', marginBottom: '6px' }}>Focus Areas</div>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              {history.weakestSkills.map((s) => (
                                <span key={s.skill} style={{ padding: '3px 10px', borderRadius: '999px', background: '#FEF3C7', color: '#92400E', fontSize: '11.5px', fontWeight: 700 }}>
                                  {s.skill} ({s.pct}%)
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          borderRadius: '20px',
                          background: 'linear-gradient(135deg, #DBEAFE 0%, #EFF6FF 55%, #E0E7FF 100%)',
                          border: '1px solid #BFDBFE',
                          padding: '20px 22px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '18px',
                          boxShadow: '0 8px 24px rgba(37, 99, 235, 0.1)',
                        }}
                      >
                        <img
                          src="/images/lms/interview-robot.jpg"
                          alt="AI Interview Coach"
                          style={{ width: '132px', height: '132px', borderRadius: '18px', objectFit: 'cover', flexShrink: 0, boxShadow: '0 8px 20px rgba(30, 58, 138, 0.18)' }}
                        />
                          <div style={{ background: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)', padding: '14px 20px', borderRadius: '18px 18px 18px 4px', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.28)', fontSize: '15px', fontWeight: 800, color: '#ffffff', lineHeight: 1.35 }}>
                            Let&apos;s ace your next interview!
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* History Table */}
                    <div style={card}>
                      <h2 style={{ margin: '0 0 12px', fontSize: '17px', fontWeight: 800 }}>Practice History</h2>
                      {!history?.sessions?.length ? (
                        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted, #64748d)', fontSize: '13.5px' }}>
                          No practice sessions yet.
                        </div>
                      ) : (
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                            <thead>
                              <tr style={{ borderBottom: '1px solid var(--border, #e3e8ee)', color: 'var(--text-muted, #64748d)', textAlign: 'left' }}>
                                <th style={{ padding: '10px 8px' }}>Date</th>
                                <th style={{ padding: '10px 8px' }}>Target Role</th>
                                <th style={{ padding: '10px 8px' }}>Type</th>
                                <th style={{ padding: '10px 8px' }}>Score</th>
                                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {history.sessions.map((s) => (
                                <tr key={s.id} style={{ borderBottom: '1px solid var(--border-light, #f1f5f9)' }}>
                                  <td style={{ padding: '10px 8px' }}>{new Date(s.date).toLocaleDateString('en-GB')}</td>
                                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>{s.targetRole}</td>
                                  <td style={{ padding: '10px 8px' }}>{s.type}</td>
                                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>
                                    {s.mcqTotal > 0 ? `${s.mcqScore}/${s.mcqTotal} (${s.scorePct}%)` : 'Self-rated'}
                                  </td>
                                  <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                                    <Link
                                      to={`/unilms/lms/career/interview/result/${s.id}`}
                                      style={{ color: 'var(--primary, #533afd)', fontWeight: 700, textDecoration: 'none' }}
                                    >
                                      View
                                    </Link>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                  );
};

                  export default InterviewPrepHome;

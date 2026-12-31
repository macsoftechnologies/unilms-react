import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import interviewService from '../../../../services/interview.service';
import { useTenant } from '../../../../context/TenantContext';
import { isLmsFeatureOn } from '../../../../utils/lmsFeatures';

const card = {
  background: 'var(--surface, #ffffff)',
  border: '1px solid var(--border-color, var(--c-border))',
  borderRadius: '16px',
  padding: '20px',
  color: 'var(--text-main, #0f172a)',
  boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
};

const InterviewResultPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentTenant, tenant } = useTenant();
  const activeTenant = currentTenant || tenant;

  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    let alive = true;
    interviewService.getResult(id)
      .then((res) => { if (alive) setResult(res); })
      .catch((err) => { if (alive) setError(err?.response?.data?.message || 'Failed to load result.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id]);

  const handlePracticeAgain = async () => {
    if (!result || retrying) return;
    setRetrying(true);
    try {
      const next = await interviewService.createSession({
        targetRole: result.targetRole,
        type: result.type,
        length: result.items?.length === 20 ? 20 : 10,
        difficulty: result.difficulty || 'AUTO',
      });
      navigate(`/unilms/lms/career/interview/session/${next.sessionId}`);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not start a new session.');
    } finally {
      setRetrying(false);
    }
  };

  if (loading) return <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted, #64748b)' }}>Loading result…</div>;
  if (error) return <div style={{ padding: '28px', textAlign: 'center', color: 'var(--c-danger-fg)' }}>{error}</div>;
  if (!result) return null;

  const skillEntries = Object.entries(result.skillBreakdown || {});
  const masterclassesOn = isLmsFeatureOn(activeTenant, 'masterclasses');

  return (
    <div style={{ maxWidth: '980px', margin: '0 auto', padding: '24px 16px', display: 'grid', gap: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--text-main, #0f172a)' }}>Practice Result</h1>
          <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748b)', marginTop: '4px' }}>
            {result.practiceDepartmentName ? <span data-testid="result-set" style={{ display: 'inline-block', padding: '2px 10px', borderRadius: '999px', background: 'linear-gradient(135deg, #6366f1, #06b6d4)', color: '#fff', fontWeight: 800, fontSize: '12px', marginRight: '8px' }}>Practised: {result.practiceDepartmentName} questions</span> : null}
            {result.targetRole} · {result.type} · Completed {result.completedAt ? new Date(result.completedAt).toLocaleString('en-GB') : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={retrying}
            onClick={handlePracticeAgain}
            style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: 'var(--c-brand)', color: '#fff', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
          >
            {retrying ? 'Starting…' : 'Practise Again'}
          </button>
          <Link
            to="/unilms/lms/career/interview"
            style={{ padding: '9px 16px', borderRadius: '10px', border: '1px solid var(--border-color, var(--c-border))', color: 'var(--text-main, #0f172a)', background: 'var(--surface, #ffffff)', fontWeight: 700, fontSize: '13px', textDecoration: 'none' }}
          >
            Back to Interview Prep
          </Link>
        </div>
      </div>

      {/* Summary KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        <div style={{ ...card, borderLeft: '4px solid #6366f1' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', fontWeight: 700 }}>MCQ Score</div>
          <div style={{ fontSize: '26px', fontWeight: 800, marginTop: '4px' }}>
            {result.mcqTotal > 0 ? `${result.mcqScore}/${result.mcqTotal} (${result.scorePct}%)` : 'Self-rated'}
          </div>
        </div>
        <div style={{ ...card, borderLeft: '4px solid #10b981' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', fontWeight: 700 }}>Time Taken</div>
          <div style={{ fontSize: '26px', fontWeight: 800, marginTop: '4px' }}>
            {Math.floor((result.totalTimeSeconds || 0) / 60)}m {(result.totalTimeSeconds || 0) % 60}s
          </div>
        </div>
      </div>

      {/* Gaps note */}
      {Array.isArray(result.gaps) && result.gaps.length > 0 && (
        <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--c-warning-bg)', border: '1px solid #FDE68A', color: 'var(--c-warning-fg)', fontSize: '13px', fontWeight: 600 }}>
          Few questions for {result.gaps.join(', ')} yet — we supplemented with role and core domain questions.
        </div>
      )}

      {/* Skill Bars */}
      {skillEntries.length > 0 && (
        <div style={card}>
          <h2 style={{ margin: '0 0 12px', fontSize: '16px', fontWeight: 800 }}>Performance by Skill</h2>
          <div style={{ display: 'grid', gap: '10px' }}>
            {skillEntries.map(([sk, stats]) => {
              const pct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
              return (
                <div key={sk}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 700, textTransform: 'uppercase' }}>{sk}</span>
                    <span>{stats.correct}/{stats.total} ({pct}%)</span>
                  </div>
                  <div style={{ height: '7px', borderRadius: '999px', background: '#e2e8f0', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: pct >= 70 ? '#10b981' : '#f59e0b' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Masterclasses for weak skills */}
      {masterclassesOn && Array.isArray(result.weakSkills) && result.weakSkills.length > 0 && (
        <div style={card}>
          <h2 style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: 800 }}>Improve Weak Skills</h2>
          <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>
            Recommended Masterclasses to strengthen {result.weakSkills.join(', ')}:
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {(result.recommendedCourses || []).map((c) => (
              <Link
                key={c.id}
                to={`/unilms/lms/learn/course?id=${c.id}`}
                style={{ padding: '8px 12px', borderRadius: '10px', background: 'var(--c-brand-tint)', border: '1px solid #C7D2FE', color: 'var(--c-brand)', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none' }}
              >
                {c.title} →
              </Link>
            ))}
            {(!result.recommendedCourses || result.recommendedCourses.length === 0) && (
              <Link
                to="/unilms/lms/learn"
                style={{ padding: '8px 12px', borderRadius: '10px', background: 'var(--c-brand-tint)', border: '1px solid #C7D2FE', color: 'var(--c-brand)', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none' }}
              >
                Browse Masterclasses →
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Question Review */}
      <div style={{ display: 'grid', gap: '12px' }}>
        <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-main, #0f172a)' }}>Question Review</h2>
        {(result.items || []).map((item, idx) => (
          <div key={item.questionId} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted, #64748b)' }}>Q{idx + 1} · {item.type} · {item.difficulty}</span>
              {item.type === 'MCQ' ? (
                <span style={{ fontSize: '12px', fontWeight: 700, color: item.isCorrect ? '#059669' : '#DC2626' }}>
                  {item.isCorrect ? 'Correct' : 'Incorrect'}
                </span>
              ) : (
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-brand)' }}>
                  Self-rating: {item.selfRating || '—'}/5
                </span>
              )}
            </div>
            <div style={{ fontSize: '14.5px', fontWeight: 700, marginBottom: '10px' }}>{item.questionText}</div>
            {item.type === 'MCQ' ? (
              <div style={{ fontSize: '13px', display: 'grid', gap: '4px' }}>
                <div>Your answer: <strong>{item.selectedOptionIndex != null && item.options ? item.options[item.selectedOptionIndex] : 'Not answered'}</strong></div>
                <div style={{ color: 'var(--c-success-fg)' }}>Correct answer: <strong>{item.correctOptionIndex != null && item.options ? item.options[item.correctOptionIndex] : '—'}</strong></div>
              </div>
            ) : (
              <div style={{ fontSize: '13px', display: 'grid', gap: '6px' }}>
                <div><strong>Your answer:</strong> {item.answerText || '—'}</div>
                <div style={{ color: 'var(--c-success-fg)' }}><strong>Model answer:</strong> {item.modelAnswer || '—'}</div>
              </div>
            )}
            {item.explanation && (
              <div style={{ marginTop: '8px', fontSize: '12.5px', color: 'var(--c-text)', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', padding: '8px 10px', borderRadius: '8px' }}>
                <strong>Explanation:</strong> {item.explanation}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default InterviewResultPage;

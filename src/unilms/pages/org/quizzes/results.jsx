import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import cbtService from '../../../services/cbt.service';

const fmtDateTime = (v) => (v ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : null);

const OrgQuizzesResults = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const quizId = searchParams.get('id');

  const [quizInfo, setQuizInfo] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Real attempts recorded by the exam engine (cbt_exam_sessions) for this quiz.
    const fetchResults = async () => {
      if (!quizId) {
        setLoadError('No quiz selected. Open Results from the Quizzes list.');
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await cbtService.getQuizResults(quizId);
        setQuizInfo(res?.quiz || null);
        setAttempts((Array.isArray(res?.attempts) ? res.attempts : []).map(a => ({
          ...a,
          start_time: fmtDateTime(a.start_time),
          end_time: fmtDateTime(a.end_time),
        })));
      } catch (err) {
        setLoadError(err.message || 'Failed to load quiz results.');
        setAttempts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
  }, [quizId]);

  const filtered = attempts.filter(a => {
    const q = searchQuery.toLowerCase();
    return a.full_name.toLowerCase().includes(q) || a.roll_number.toLowerCase().includes(q);
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedAttempts,
    totalItems
  } = useTablePagination(filtered, 10);

  return (
    <>
      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: 'clamp(16px, 3vw, 22px) clamp(18px, 3vw, 26px)',
          marginBottom: '20px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '46px',
              height: '46px',
              minWidth: '46px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #10B981, #059669)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              boxShadow: '0 4px 14px rgba(5, 150, 105, 0.3)'
            }}
          >
            <i className="fa-solid fa-square-poll-vertical"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Quiz results
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              {quizInfo
                ? <>{quizInfo.title} &bull; {quizInfo.subject || 'No subject'} &bull; {quizInfo.cohort || 'All batches'} &bull; {quizInfo.questionCount} questions &bull; {quizInfo.durationMinutes} min &bull; {quizInfo.isPublished ? 'Published' : 'Draft'}</>
                : 'Online exam attempts'}
            </p>
            {loadError && (
              <p role="alert" style={{ margin: '6px 0 0', color: 'var(--c-danger-fg)', fontSize: '13px', fontWeight: 600 }}>{loadError}</p>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn btn-outline"
            style={{
              background: 'var(--card-bg, #fff)',
              color: 'var(--text-primary)',
              fontWeight: '700',
              border: '1px solid var(--border-color)',
              padding: '10px 18px',
              borderRadius: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap',
              cursor: 'pointer'
            }}
          >
            <i className="fa-solid fa-arrow-left" style={{ color: 'var(--c-success-fg)' }}></i>
            <span>Back to Quizzes</span>
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: '14px 18px', marginBottom: '18px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--c-surface)', display: 'flex', gap: '12px', alignItems: 'center' }}>
        <div style={{ position: 'relative', width: '280px' }}>
          <input
            type="text"
            placeholder="Search candidate name or roll..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ padding: '8px 12px 8px 32px', borderRadius: '6px', border: '1px solid var(--border-color)', width: '100%', fontSize: '13px' }}
          />
          <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
        </div>
      </div>

      <div className="card" style={{ padding: '0', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'var(--c-surface)', overflow: 'hidden' }}>
        <div className="table-responsive">
          <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Candidate Name</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Roll Number</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Session Start</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Session End</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                <th style={{ padding: '12px 16px', fontWeight: '700', textAlign: 'right' }}>Score Awarded</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader rows={5} columns={6} />
              ) : paginatedAttempts.length > 0 ? (
                paginatedAttempts.map((att) => (
                  <tr key={att.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: '600', color: 'var(--text-primary)' }}>{att.full_name}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{att.roll_number}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: '12px' }}>{att.start_time}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: '12px' }}>{att.end_time || '—'}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '700',
                        background: att.status === 'Completed' ? '#dcfce7' : '#fef3c7',
                        color: att.status === 'Completed' ? '#166534' : '#b45309'
                      }}>
                        {att.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: '700', color: att.score_obtained !== null ? '#059669' : '#94a3b8' }}>
                      {att.score_obtained !== null ? `${att.score_obtained} / ${att.max_score}` : 'Pending'}
                      {att.percentage !== null && att.percentage !== undefined && (
                        <div style={{ fontSize: '12px', fontWeight: 600, color: att.passed === false ? '#b91c1c' : '#64748b' }}>
                          {att.percentage}%{att.passed === true ? ' · Passed' : att.passed === false ? ' · Not passed' : ''}
                        </div>
                      )}
                      {att.tab_switches > 0 && (
                        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-warning-fg)' }} title="Times the student left the exam tab">
                          {att.tab_switches} tab switch{att.tab_switches === 1 ? '' : 'es'}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
                    No student quiz attempts recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > 0 && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border-color)' }}>
            <TablePagination
              currentPage={currentPage}
              setCurrentPage={setCurrentPage}
              pageSize={pageSize}
              setPageSize={setPageSize}
              totalItems={totalItems}
            />
          </div>
        )}
      </div>
    </>
  );
};

export default OrgQuizzesResults;

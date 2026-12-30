import React, { useState, useEffect, useCallback } from 'react';
import { surveysService } from '../../services/surveys.service';
import { formatDate } from '../../utils/date';

const SurveysRespondentPage = () => {
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeSurvey, setActiveSurvey] = useState(null);
  const [selectedSubjectKey, setSelectedSubjectKey] = useState('');
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const loadSurveys = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await surveysService.getMySurveys();
      setSurveys(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load open surveys.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSurveys();
  }, [loadSurveys]);

  const openSurveyForm = (survey) => {
    setActiveSurvey(survey);
    setAnswers({});
    setError('');
    setSuccess('');
    if (survey.isSubjectWise && survey.subjects?.length > 0) {
      const submittedSet = new Set(survey.submittedSubjectKeys || []);
      const firstPending = survey.subjects.find((s) => !submittedSet.has(s.subjectId));
      setSelectedSubjectKey(firstPending ? firstPending.subjectId : survey.subjects[0].subjectId);
    } else {
      setSelectedSubjectKey('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeSurvey) return;
    setError('');
    setSuccess('');

    const subjectObj = activeSurvey.isSubjectWise
      ? (activeSurvey.subjects || []).find((s) => s.subjectId === selectedSubjectKey)
      : null;

    const hasAnswer = Object.values(answers || {}).some((v) => v !== undefined && v !== null && String(v).trim() !== '');
    if (!hasAnswer) {
      setError('Please answer at least one question before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await surveysService.submitResponse(activeSurvey.id, {
        subjectId: subjectObj?.subjectId || undefined,
        staffId: subjectObj?.staffId || undefined,
        answers,
      });
      setSuccess('Thank you! Your feedback has been recorded.');
      setActiveSurvey(null);
      await loadSurveys();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">Feedback Surveys</h4>
        <p className="text-muted mb-0">Share your feedback on courses, teaching, and campus facilities.</p>
      </div>

      {error && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center mb-3">
          <span>{error}</span>
          <button type="button" className="btn-close" onClick={() => setError('')}></button>
        </div>
      )}
      {success && (
        <div className="alert alert-success d-flex justify-content-between align-items-center mb-3">
          <span>{success}</span>
          <button type="button" className="btn-close" onClick={() => setSuccess('')}></button>
        </div>
      )}

      {loading ? (
        <div className="card border-0 shadow-sm p-4 text-center text-muted">Loading surveys...</div>
      ) : surveys.length === 0 ? (
        <div className="card border-0 shadow-sm p-4 text-center text-muted">
          No open feedback surveys assigned to you right now.
        </div>
      ) : (
        <div className="row g-3">
          {surveys.map((s) => (
            <div key={s.id} className="col-md-6">
              <div className="card border-0 shadow-sm p-3 h-100 d-flex flex-column justify-content-between">
                <div>
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <h6 className="fw-bold mb-0">{s.title}</h6>
                    <span className={`badge ${s.alreadySubmitted ? 'bg-success-subtle text-success' : 'bg-primary-subtle text-primary'}`}>
                      {s.alreadySubmitted ? 'Completed' : 'Open'}
                    </span>
                  </div>
                  {s.description && <p className="small text-muted mb-2">{s.description}</p>}
                  <div className="small text-muted">
                    AY {s.academicYear} &bull; {(s.questions || []).length} question(s)
                    {s.anonymous ? ' • Anonymous' : ''}
                    {s.closesAt ? ` • Closes ${formatDate(s.closesAt)}` : ''}
                  </div>
                </div>
                <div className="mt-3">
                  <button
                    type="button"
                    className={`btn btn-sm ${s.alreadySubmitted ? 'btn-outline-secondary' : 'btn-primary'}`}
                    disabled={s.alreadySubmitted}
                    onClick={() => openSurveyForm(s)}
                  >
                    {s.alreadySubmitted ? 'Submitted' : 'Respond Now'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeSurvey && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <form className="modal-content" onSubmit={handleSubmit}>
              <div className="modal-header">
                <div>
                  <h5 className="modal-title fw-bold mb-0">{activeSurvey.title}</h5>
                  {activeSurvey.anonymous && (
                    <small className="text-success">
                      <i className="fa-solid fa-shield-halved me-1"></i> Anonymous response — your identity is not stored.
                    </small>
                  )}
                </div>
                <button type="button" className="btn-close" onClick={() => setActiveSurvey(null)}></button>
              </div>
              <div className="modal-body">
                {activeSurvey.isSubjectWise && (activeSurvey.subjects || []).length > 0 && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Select Subject / Faculty *</label>
                    <select
                      className="form-select"
                      value={selectedSubjectKey}
                      onChange={(e) => setSelectedSubjectKey(e.target.value)}
                      required
                    >
                      {activeSurvey.subjects.map((sub) => {
                        const done = (activeSurvey.submittedSubjectKeys || []).includes(sub.subjectId);
                        return (
                          <option key={sub.subjectId} value={sub.subjectId} disabled={done}>
                            {sub.code} — {sub.name} ({sub.staffName}){done ? ' [Submitted]' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {(activeSurvey.questions || []).map((q) => (
                  <div key={q.id} className="mb-3 p-3 border rounded bg-light">
                    <label className="form-label fw-semibold d-block">
                      {q.order}. {q.text}
                    </label>
                    {q.type === 'RATING_5' && (
                      <div className="d-flex gap-2 flex-wrap">
                        {[1, 2, 3, 4, 5].map((num) => (
                          <button
                            key={num}
                            type="button"
                            className={`btn btn-sm ${Number(answers[q.id]) === num ? 'btn-primary' : 'btn-outline-secondary'}`}
                            onClick={() => setAnswers((p) => ({ ...p, [q.id]: num }))}
                          >
                            {num} ★
                          </button>
                        ))}
                      </div>
                    )}
                    {q.type === 'CHOICE' && (
                      <div className="d-flex flex-column gap-1">
                        {(q.options || []).map((opt) => (
                          <label key={opt} className="d-flex align-items-center gap-2" style={{ cursor: 'pointer' }}>
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              checked={answers[q.id] === opt}
                              onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {q.type === 'TEXT' && (
                      <textarea
                        rows={2}
                        className="form-control"
                        placeholder="Write your comments..."
                        value={answers[q.id] || ''}
                        onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setActiveSurvey(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SurveysRespondentPage;

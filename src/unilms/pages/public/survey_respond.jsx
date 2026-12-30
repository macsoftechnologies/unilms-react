import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { surveysService } from '../../services/surveys.service';

const PublicSurveyRespond = () => {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await surveysService.getExternalSurvey(token);
        setData(res);
      } catch (err) {
        setError(err?.response?.data?.message || err.message || 'This survey link is invalid or expired.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await surveysService.submitExternalResponse(token, { answers });
      setSubmitted(true);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 bg-light py-5 px-3">
      <div className="container" style={{ maxWidth: '720px' }}>
        <div className="card border-0 shadow-sm p-4">
          {loading ? (
            <div className="text-center py-5 text-muted">Loading feedback form...</div>
          ) : submitted ? (
            <div className="text-center py-5">
              <div className="fs-1 text-success mb-2"><i className="fa-solid fa-circle-check"></i></div>
              <h4 className="fw-bold">Thank you for your feedback!</h4>
              <p className="text-muted mb-0">Your response has been recorded securely.</p>
            </div>
          ) : error && !data ? (
            <div className="alert alert-danger mb-0">{error}</div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="mb-4 border-bottom pb-3">
                <div className="small text-primary fw-bold text-uppercase">{data?.institutionName}</div>
                <h4 className="fw-bold mt-1 mb-1">{data?.survey?.title}</h4>
                {data?.survey?.description && <p className="text-muted small mb-0">{data.survey.description}</p>}
              </div>

              {error && <div className="alert alert-danger">{error}</div>}

              {(data?.survey?.questions || []).map((q) => (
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
                      rows={3}
                      className="form-control"
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    />
                  )}
                </div>
              ))}

              <button type="submit" className="btn btn-primary w-100" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Feedback'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default PublicSurveyRespond;

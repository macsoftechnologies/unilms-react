import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { academicsService } from '../../../services/academics.service';
import { cbtService } from '../../../services/cbt.service';
import { notify } from '../../../utils/notify';

const OrgQuizzesForm = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const quizId = searchParams.get('id');

  const [subjects, setSubjects] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    title: '',
    subject_id: '',
    cohort_id: '',
    description: '',
    time_limit_minutes: 30,
    max_attempts: 1,
    start_date: '',
    end_date: '',
    is_published: true
  });

  useEffect(() => {
    const loadPrerequisites = async () => {
      try {
        setLoading(true);
        const [subRes, cohRes] = await Promise.all([
          academicsService.getSubjects().catch(() => ({ data: [] })),
          academicsService.getCohorts().catch(() => ({ data: [] }))
        ]);
        const subs = Array.isArray(subRes?.data) ? subRes.data : (Array.isArray(subRes) ? subRes : []);
        const cohs = Array.isArray(cohRes?.data) ? cohRes.data : (Array.isArray(cohRes) ? cohRes : []);
        setSubjects(subs);
        setCohorts(cohs);

        if (subs.length > 0 && !formData.subject_id) {
          setFormData((prev) => ({ ...prev, subject_id: subs[0].id }));
        }
        if (cohs.length > 0 && !formData.cohort_id) {
          setFormData((prev) => ({ ...prev, cohort_id: cohs[0].id }));
        }
      } catch (err) {
        console.error('Failed to load subjects or cohorts', err);
      } finally {
        setLoading(false);
      }
    };

    loadPrerequisites();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) return;

    setSubmitting(true);
    try {
      // Field names match the server (cbt_quizzes). A new quiz starts as Draft:
      // add questions in the Builder, then publish it there.
      const payload = {
        title: formData.title.trim(),
        subjectId: formData.subject_id || null,
        cohortId: formData.cohort_id || null,
        description: formData.description,
        durationMinutes: Number(formData.time_limit_minutes) || 30,
        isPublished: false
      };

      const res = await cbtService.createQuiz(payload);
      navigate(`/unilms/org/quizzes/builder?id=${res.id}`);
    } catch (err) {
      notify('Failed to create quiz: ' + err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ padding: '20px', maxWidth: '840px' }}>
      <div style={{ marginBottom: '20px' }}>
        <Link
          to="/unilms/org/quizzes"
          style={{ color: '#2563EB', textDecoration: 'none', fontSize: '13px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <i className="fa-solid fa-arrow-left"></i>
          <span>Back to Quizzes Hub</span>
        </Link>
      </div>

      <div className="card" style={{ background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--border-color)', padding: '20px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
        <h2 style={{ marginTop: 0, marginBottom: '20px', fontSize: '18px', fontWeight: '700' }}>
          {quizId ? 'Edit Quiz Settings' : 'Create New Quiz & Assessment'}
        </h2>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
            <i className="fa-solid fa-circle-notch fa-spin fa-2x mb-3" style={{ color: '#2563EB' }}></i>
            <p>Loading curriculum metadata...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px', marginBottom: '18px' }}>
              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Subject *</label>
                <select
                  className="form-control"
                  value={formData.subject_id}
                  onChange={(e) => setFormData({ ...formData, subject_id: e.target.value })}
                  required
                >
                  <option value="">-- Select Subject --</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code || 'CORE'})
                    </option>
                  ))}
                  {subjects.length === 0 && (
                    <option value="" disabled>No subjects allocated</option>
                  )}
                </select>
              </div>

              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Cohort (Class / Batch) *</label>
                <select
                  className="form-control"
                  value={formData.cohort_id}
                  onChange={(e) => setFormData({ ...formData, cohort_id: e.target.value })}
                  required
                >
                  <option value="">-- Select Cohort --</option>
                  {cohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  {cohorts.length === 0 && (
                    <option value="" disabled>No cohorts found</option>
                  )}
                </select>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '18px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Quiz Title *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Unit 2 Mid-Term Online Evaluation"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: '18px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Description / Candidate Instructions</label>
              <textarea
                className="form-control"
                rows="3"
                placeholder="Provide instructions for time limits, negative marking, and proctoring rules..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              ></textarea>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '18px', marginBottom: '18px' }}>
              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Time Limit (Minutes)</label>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>The exam is submitted automatically when time runs out.</div>
                <input
                  type="number"
                  min="1"
                  className="form-control"
                  value={formData.time_limit_minutes}
                  onChange={(e) => setFormData({ ...formData, time_limit_minutes: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Attempts</label>
                <div style={{ fontSize: '13px', color: 'var(--text-main)', padding: '10px 0' }}>One attempt per student.</div>
              </div>
            </div>

            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '8px 0 24px', padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-main, #f8fafc)', border: '1px solid var(--border-color)' }}>
              <i className="fa-solid fa-circle-info me-1"></i>
              The quiz is created as a <strong>Draft</strong>. Add questions in the Builder, then use <strong>Publish Quiz</strong> there to make it visible to the selected batch.
            </div>

            <hr style={{ border: 0, borderTop: '1px solid var(--border-color)', margin: '24px 0' }} />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => navigate('/unilms/org/quizzes')}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
                style={{ background: '#2563EB', color: '#fff', border: 'none', padding: '10px 22px', borderRadius: '10px', fontWeight: '700', fontSize: '13.5px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                {submitting ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    <span>Creating Quiz...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-save"></i>
                    <span>{quizId ? 'Update Settings' : 'Create Quiz & Add Questions'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default OrgQuizzesForm;

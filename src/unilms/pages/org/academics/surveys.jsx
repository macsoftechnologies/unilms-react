import React, { useState, useEffect, useCallback } from 'react';
import { TableSkeletonLoader } from '../../../components';
import { surveysService } from '../../../services/surveys.service';
import { academicsService } from '../../../services/academics.service';
import { formatDate, getCurrentAcademicYear } from '../../../utils/date';
import { appUrl } from '../../../utils/appUrl';

const AUDIENCES = [
  { id: 'STUDENT', label: 'Students' },
  { id: 'FACULTY', label: 'Faculty' },
  { id: 'PARENT', label: 'Parents' },
  { id: 'ALUMNI', label: 'Alumni' },
  { id: 'EMPLOYER', label: 'Employers' },
];

const QUESTION_TYPES = [
  { id: 'RATING_5', label: 'Rating (1–5)' },
  { id: 'CHOICE', label: 'Multiple Choice' },
  { id: 'TEXT', label: 'Text Comment' },
];

const OrgFeedbackSurveys = () => {
  const [surveys, setSurveys] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [filterAudience, setFilterAudience] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Create / Edit modal
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    audience: 'STUDENT',
    academicYear: getCurrentAcademicYear(),
    anonymous: true,
    cohortIds: [],
    questions: [{ text: '', type: 'RATING_5', optionsText: '', subjectWise: false }],
  });
  const [saving, setSaving] = useState(false);

  // Analysis drawer/modal
  const [analysisData, setAnalysisData] = useState(null);
  const [actionTakenText, setActionTakenText] = useState('');
  const [savingAction, setSavingAction] = useState(false);

  // External link modal
  const [tokenModalSurvey, setTokenModalSurvey] = useState(null);
  const [tokenRecipient, setTokenRecipient] = useState({ recipientName: '', recipientEmail: '' });
  const [generatedLink, setGeneratedLink] = useState('');

  const loadSurveys = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await surveysService.getAll({
        audience: filterAudience || undefined,
        status: filterStatus || undefined,
      });
      setSurveys(Array.isArray(res) ? res : (res?.items || []));
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load surveys.');
    } finally {
      setLoading(false);
    }
  }, [filterAudience, filterStatus]);

  useEffect(() => {
    loadSurveys();
  }, [loadSurveys]);

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [cohRes, ayRes] = await Promise.all([
          academicsService.getCohorts(),
          academicsService.getAcademicYears(),
        ]);
        setCohorts(Array.isArray(cohRes) ? cohRes : (cohRes?.items || []));
        setAcademicYears(Array.isArray(ayRes) ? ayRes : (ayRes?.items || []));
      } catch {
        // ignore
      }
    };
    loadMeta();
  }, []);

  const openNewBuilder = () => {
    setEditingId(null);
    setForm({
      title: '',
      description: '',
      audience: 'STUDENT',
      academicYear: academicYears[0]?.name || getCurrentAcademicYear(),
      anonymous: true,
      cohortIds: [],
      questions: [{ text: '', type: 'RATING_5', optionsText: '', subjectWise: false }],
    });
    setShowBuilder(true);
  };

  const openEditBuilder = async (id) => {
    setError('');
    try {
      const s = await surveysService.getOne(id);
      setEditingId(id);
      setForm({
        title: s.title || '',
        description: s.description || '',
        audience: s.audience || 'STUDENT',
        academicYear: s.academicYear || getCurrentAcademicYear(),
        anonymous: Boolean(s.anonymous),
        cohortIds: Array.isArray(s.targetJson?.cohortIds) ? s.targetJson.cohortIds : [],
        questions: (s.questions || []).map((q) => ({
          text: q.text,
          type: q.type,
          optionsText: Array.isArray(q.options) ? q.options.join(', ') : '',
          subjectWise: Boolean(q.subjectWise),
        })),
      });
      setShowBuilder(true);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load survey details.');
    }
  };

  const addQuestionRow = () => {
    setForm((p) => ({
      ...p,
      questions: [...p.questions, { text: '', type: 'RATING_5', optionsText: '', subjectWise: false }],
    }));
  };

  const removeQuestionRow = (idx) => {
    setForm((p) => ({
      ...p,
      questions: p.questions.filter((_, i) => i !== idx),
    }));
  };

  const updateQuestion = (idx, field, value) => {
    setForm((p) => ({
      ...p,
      questions: p.questions.map((q, i) => (i === idx ? { ...q, [field]: value } : q)),
    }));
  };

  const handleSaveSurvey = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const payload = {
      title: form.title,
      description: form.description,
      audience: form.audience,
      academicYear: form.academicYear,
      anonymous: form.anonymous,
      targetJson: form.audience === 'STUDENT' && form.cohortIds.length > 0
        ? { cohortIds: form.cohortIds }
        : null,
      questions: form.questions.map((q, idx) => ({
        order: idx + 1,
        text: q.text,
        type: q.type,
        subjectWise: q.subjectWise,
        options: q.type === 'CHOICE'
          ? q.optionsText.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
      })),
    };

    setSaving(true);
    try {
      if (editingId) {
        await surveysService.update(editingId, payload);
        setSuccess('Survey updated successfully.');
      } else {
        await surveysService.create(payload);
        setSuccess('Survey created in Draft status.');
      }
      setShowBuilder(false);
      await loadSurveys();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save survey.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusAction = async (id, action) => {
    setError('');
    setSuccess('');
    try {
      if (action === 'open') {
        await surveysService.open(id);
        setSuccess('Survey is now OPEN for responses.');
      } else if (action === 'close') {
        await surveysService.close(id);
        setSuccess('Survey closed.');
      } else if (action === 'delete') {
        await surveysService.remove(id);
        setSuccess('Survey deleted.');
      }
      await loadSurveys();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Action failed.');
    }
  };

  const openAnalysis = async (id) => {
    setError('');
    try {
      const data = await surveysService.getAnalysis(id);
      setAnalysisData(data);
      setActionTakenText(data?.survey?.actionTaken || '');
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load survey analysis.');
    }
  };

  const handleSaveActionTaken = async (e) => {
    e.preventDefault();
    if (!analysisData?.survey?.id) return;
    setSavingAction(true);
    setError('');
    setSuccess('');
    try {
      await surveysService.saveActionTaken(analysisData.survey.id, actionTakenText);
      setSuccess('Action-taken report saved.');
      setAnalysisData((prev) => ({
        ...prev,
        survey: { ...prev.survey, actionTaken: actionTakenText },
      }));
      await loadSurveys();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save action-taken report.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleCreateToken = async (e) => {
    e.preventDefault();
    if (!tokenModalSurvey) return;
    setError('');
    try {
      const res = await surveysService.createToken(tokenModalSurvey.id, tokenRecipient);
      const url = appUrl(`/unilms/survey/respond/${res.token}`);
      setGeneratedLink(url);
      setTokenRecipient({ recipientName: '', recipientEmail: '' });
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to generate external survey link.');
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Feedback Surveys &amp; Analysis</h4>
          <p className="text-muted mb-0">
            Create NAAC-ready feedback surveys, share external employer/alumni links, analyse ratings, and record action-taken reports.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openNewBuilder}>
          <i className="fa-solid fa-plus me-2"></i> New Survey
        </button>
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

      {/* Filters */}
      <div className="card border-0 shadow-sm p-3 mb-4">
        <div className="row g-2">
          <div className="col-md-3">
            <select
              className="form-select"
              value={filterAudience}
              onChange={(e) => setFilterAudience(e.target.value)}
            >
              <option value="">All Audiences</option>
              {AUDIENCES.map((a) => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="OPEN">Open</option>
              <option value="CLOSED">Closed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Survey List */}
      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Survey</th>
                <th>Audience</th>
                <th>Academic Year</th>
                <th>Status</th>
                <th>Responses</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={7} rows={5} />
              ) : surveys.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    No feedback surveys created yet.
                  </td>
                </tr>
              ) : (
                surveys.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="fw-semibold">{s.title}</div>
                      <div className="small text-muted">
                        {s.questionCount ?? 0} question(s) &bull; {s.anonymous ? 'Anonymous' : 'Named'}
                        {s.actionTaken ? ' • Action Taken Recorded' : ''}
                      </div>
                    </td>
                    <td>
                      <span className="badge bg-info-subtle text-info">{s.audience}</span>
                    </td>
                    <td>{s.academicYear}</td>
                    <td>
                      <span
                        className={`badge ${
                          s.status === 'OPEN'
                            ? 'bg-success-subtle text-success'
                            : s.status === 'CLOSED'
                            ? 'bg-secondary-subtle text-secondary'
                            : 'bg-warning-subtle text-warning'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="fw-semibold">{s.responseCount ?? 0}</td>
                    <td className="small text-muted">{formatDate(s.createdAt)}</td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        {s.status === 'DRAFT' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary"
                              onClick={() => openEditBuilder(s.id)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => handleStatusAction(s.id, 'open')}
                            >
                              Open
                            </button>
                          </>
                        )}
                        {s.status === 'OPEN' && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-warning"
                            onClick={() => handleStatusAction(s.id, 'close')}
                          >
                            Close
                          </button>
                        )}
                        {['ALUMNI', 'EMPLOYER'].includes(s.audience) && s.status === 'OPEN' && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-info"
                            onClick={() => {
                              setTokenModalSurvey(s);
                              setGeneratedLink('');
                            }}
                          >
                            Share Link
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => openAnalysis(s.id)}
                        >
                          Analysis
                        </button>
                        {s.status === 'DRAFT' && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => handleStatusAction(s.id, 'delete')}
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Builder Modal */}
      {showBuilder && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <form className="modal-content" onSubmit={handleSaveSurvey}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">{editingId ? 'Edit Survey' : 'Create Feedback Survey'}</h5>
                <button type="button" className="btn-close" onClick={() => setShowBuilder(false)}></button>
              </div>
              <div className="modal-body">
                <div className="row g-3 mb-3">
                  <div className="col-md-8">
                    <label className="form-label fw-semibold">Survey Title *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Curriculum Feedback 2026–27"
                      value={form.title}
                      onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Academic Year *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.academicYear}
                      onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Audience *</label>
                    <select
                      className="form-select"
                      value={form.audience}
                      onChange={(e) => setForm((p) => ({ ...p, audience: e.target.value }))}
                    >
                      {AUDIENCES.map((a) => (
                        <option key={a.id} value={a.id}>{a.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-6 d-flex align-items-end">
                    <div className="form-check mb-2">
                      <input
                        id="anonSurveyCheck"
                        type="checkbox"
                        className="form-check-input"
                        checked={form.anonymous}
                        onChange={(e) => setForm((p) => ({ ...p, anonymous: e.target.checked }))}
                      />
                      <label htmlFor="anonSurveyCheck" className="form-check-label fw-semibold">
                        Anonymous responses (never store respondent identity)
                      </label>
                    </div>
                  </div>
                </div>

                {form.audience === 'STUDENT' && cohorts.length > 0 && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Target Batches (leave empty for all active students)</label>
                    <div className="d-flex flex-wrap gap-2 border rounded p-2">
                      {cohorts.map((c) => {
                        const checked = form.cohortIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            className={`btn btn-sm ${checked ? 'btn-primary' : 'btn-outline-secondary'}`}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                cohortIds: checked
                                  ? p.cohortIds.filter((id) => id !== c.id)
                                  : [...p.cohortIds, c.id],
                              }))
                            }
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mb-3">
                  <label className="form-label fw-semibold">Description / Instructions</label>
                  <textarea
                    rows={2}
                    className="form-control"
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>

                <div className="d-flex justify-content-between align-items-center mb-2">
                  <label className="form-label fw-semibold mb-0">Questions *</label>
                  <button type="button" className="btn btn-sm btn-outline-primary" onClick={addQuestionRow}>
                    <i className="fa-solid fa-plus me-1"></i> Add Question
                  </button>
                </div>

                {form.questions.map((q, idx) => (
                  <div key={idx} className="border rounded p-3 mb-2 bg-light">
                    <div className="row g-2 align-items-center">
                      <div className="col-md-7">
                        <input
                          type="text"
                          className="form-control"
                          placeholder={`Question #${idx + 1}`}
                          value={q.text}
                          onChange={(e) => updateQuestion(idx, 'text', e.target.value)}
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <select
                          className="form-select"
                          value={q.type}
                          onChange={(e) => updateQuestion(idx, 'type', e.target.value)}
                        >
                          {QUESTION_TYPES.map((t) => (
                            <option key={t.id} value={t.id}>{t.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-md-1 text-end">
                        {form.questions.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => removeQuestionRow(idx)}
                          >
                            <i className="fa-solid fa-xmark"></i>
                          </button>
                        )}
                      </div>
                    </div>
                    {q.type === 'CHOICE' && (
                      <div className="mt-2">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Comma-separated choices (e.g. Excellent, Good, Average, Needs Improvement)"
                          value={q.optionsText}
                          onChange={(e) => updateQuestion(idx, 'optionsText', e.target.value)}
                        />
                      </div>
                    )}
                    {form.audience === 'STUDENT' && (
                      <div className="form-check mt-2">
                        <input
                          id={`subwise-${idx}`}
                          type="checkbox"
                          className="form-check-input"
                          checked={q.subjectWise}
                          onChange={(e) => updateQuestion(idx, 'subjectWise', e.target.checked)}
                        />
                        <label htmlFor={`subwise-${idx}`} className="form-check-label small">
                          Ask per subject (links response to each subject &amp; faculty)
                        </label>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setShowBuilder(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Survey'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Analysis Modal */}
      {analysisData && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-xl modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h5 className="modal-title fw-bold mb-0">{analysisData.survey?.title} — Analysis</h5>
                  <small className="text-muted">
                    {analysisData.survey?.audience} &bull; AY {analysisData.survey?.academicYear}
                  </small>
                </div>
                <button type="button" className="btn-close" onClick={() => setAnalysisData(null)}></button>
              </div>
              <div className="modal-body">
                <div className="row g-3 mb-4">
                  <div className="col-md-4">
                    <div className="border rounded p-3">
                      <div className="small text-muted fw-semibold">Unique Respondents</div>
                      <div className="fs-4 fw-bold">{analysisData.uniqueRespondents}</div>
                    </div>
                  </div>
                  <div className="col-md-4">
                    <div className="border rounded p-3">
                      <div className="small text-muted fw-semibold">Target Audience Size</div>
                      <div className="fs-4 fw-bold">{analysisData.targetCount}</div>
                    </div>
                  </div>
                  <div className="col-md-4">
                    <div className="border rounded p-3">
                      <div className="small text-muted fw-semibold">Response Rate</div>
                      <div className="fs-4 fw-bold text-primary">
                        {analysisData.responseRatePct !== null ? `${analysisData.responseRatePct}%` : '—'}
                      </div>
                    </div>
                  </div>
                </div>

                <h6 className="fw-bold mb-2">Question-wise Summary</h6>
                {(analysisData.questionAnalytics || []).map((q) => (
                  <div key={q.questionId} className="border rounded p-3 mb-2">
                    <div className="fw-semibold mb-1">
                      Q{q.order}. {q.text} <span className="badge bg-light text-dark ms-2">{q.count} responses</span>
                    </div>
                    {q.type === 'RATING_5' && (
                      <div className="d-flex align-items-center gap-3 flex-wrap">
                        <span className="fs-5 fw-bold text-primary">
                          Avg: {q.average !== null ? `${q.average} / 5` : '—'}
                        </span>
                        <div className="small text-muted">
                          Distribution: {[5, 4, 3, 2, 1].map((star) => `${star}★ (${q.distribution?.[star] || 0})`).join(' · ')}
                        </div>
                      </div>
                    )}
                    {q.type === 'CHOICE' && (
                      <div className="d-flex flex-wrap gap-2">
                        {Object.entries(q.optionCounts || {}).map(([opt, cnt]) => (
                          <span key={opt} className="badge bg-secondary-subtle text-secondary">
                            {opt}: {cnt}
                          </span>
                        ))}
                      </div>
                    )}
                    {q.type === 'TEXT' && (
                      <ul className="small mb-0 ps-3">
                        {(q.comments || []).slice(0, 10).map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                        {(q.comments || []).length === 0 && <li className="text-muted">No comments yet.</li>}
                      </ul>
                    )}
                  </div>
                ))}

                {analysisData.subjectBreakdown && analysisData.subjectBreakdown.length > 0 && (
                  <div className="mt-4">
                    <h6 className="fw-bold mb-2">Subject-wise Average Rating</h6>
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered">
                        <thead>
                          <tr>
                            <th>Code</th>
                            <th>Subject</th>
                            <th>Avg Rating (out of 5)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysisData.subjectBreakdown.map((sub) => (
                            <tr key={sub.subjectId}>
                              <td>{sub.code}</td>
                              <td>{sub.name}</td>
                              <td className="fw-bold">{sub.average ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {analysisData.teacherBreakdown && analysisData.teacherBreakdown.length > 0 && (
                  <div className="mt-4">
                    <h6 className="fw-bold mb-2">Faculty-wise Feedback (HOD / Principal Only)</h6>
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered">
                        <thead>
                          <tr>
                            <th>Faculty</th>
                            <th>Responses</th>
                            <th>Avg Rating (out of 5)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysisData.teacherBreakdown.map((t) => (
                            <tr key={t.staffId}>
                              <td>{t.name} ({t.employeeCode})</td>
                              <td>{t.responseCount}</td>
                              <td className="fw-bold">{t.average ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveActionTaken} className="mt-4 border-top pt-3">
                  <label className="form-label fw-bold">Action-Taken Report (ATR)</label>
                  <textarea
                    rows={3}
                    className="form-control mb-2"
                    placeholder="Document curriculum/teaching/facility actions taken based on this feedback..."
                    value={actionTakenText}
                    onChange={(e) => setActionTakenText(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingAction}>
                    {savingAction ? 'Saving...' : 'Save Action-Taken Report'}
                  </button>
                </form>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setAnalysisData(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* External Link Modal */}
      {tokenModalSurvey && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog">
            <form className="modal-content" onSubmit={handleCreateToken}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Generate External Survey Link</h5>
                <button type="button" className="btn-close" onClick={() => setTokenModalSurvey(null)}></button>
              </div>
              <div className="modal-body">
                <p className="small text-muted">
                  Create a one-time link for an external {tokenModalSurvey.audience.toLowerCase()} respondent (no login required).
                </p>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Recipient Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={tokenRecipient.recipientName}
                    onChange={(e) => setTokenRecipient((p) => ({ ...p, recipientName: e.target.value }))}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Recipient Email</label>
                  <input
                    type="email"
                    className="form-control"
                    value={tokenRecipient.recipientEmail}
                    onChange={(e) => setTokenRecipient((p) => ({ ...p, recipientEmail: e.target.value }))}
                  />
                </div>
                {generatedLink && (
                  <div className="alert alert-success small">
                    <div className="fw-bold mb-1">Shareable Survey URL:</div>
                    <code className="d-block text-break">{generatedLink}</code>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setTokenModalSurvey(null)}>
                  Close
                </button>
                <button type="submit" className="btn btn-primary">
                  Generate Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgFeedbackSurveys;

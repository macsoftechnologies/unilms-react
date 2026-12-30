import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import apiClient from '../../../services/api';
import { facultyService } from '../../../services/faculty.service';
import { notify } from '../../../utils/notify';

const OrgAssessmentsSubmissions = () => {
  const [assessments, setAssessments] = useState([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState('');
  const [selectedAssessment, setSelectedAssessment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [gradingItem, setGradingItem] = useState(null);
  const [awardMarks, setAwardMarks] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await facultyService.getAssessments();
        const rows = Array.isArray(list) ? list : (list?.data || []);
        const assignments = rows.filter((a) => String(a.kind || '').toUpperCase() === 'ASSIGNMENT' || /assignment/i.test(a.examType || ''));
        const usable = assignments.length > 0 ? assignments : rows;
        if (!active) return;
        setAssessments(usable);
        if (usable.length > 0) {
          setSelectedAssessmentId(usable[0].id);
        } else {
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err?.response?.data?.message || 'Unable to load assessments.');
          setLoading(false);
        }
      }
    })();
    return () => { active = false; };
  }, []);

  const loadSubmissions = useCallback(async (assessmentId) => {
    if (!assessmentId) {
      setSubmissions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiClient.get(`/academics/assessments/${assessmentId}/submissions`);
      const payload = res?.data || res;
      setSelectedAssessment(payload?.assessment || null);
      setSubmissions(Array.isArray(payload?.submissions) ? payload.submissions : (Array.isArray(payload?.rows) ? payload.rows : []));
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load submissions for this assessment.');
      setSubmissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedAssessmentId) {
      loadSubmissions(selectedAssessmentId);
    }
  }, [selectedAssessmentId, loadSubmissions]);

  const filtered = submissions.filter((s) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      (s.studentName || '').toLowerCase().includes(q) ||
      (s.rollNumber || '').toLowerCase().includes(q);
    const matchStatus =
      statusFilter === 'All'
        ? true
        : String(s.status || '').toLowerCase() === statusFilter.toLowerCase();
    return matchSearch && matchStatus;
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedSubmissions,
    totalItems,
  } = useTablePagination(filtered, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, selectedAssessmentId, setCurrentPage]);

  const handleOpenGrade = (s) => {
    setGradingItem(s);
    setAwardMarks(s.score !== null && s.score !== undefined ? String(s.score) : '');
    setFeedback(s.feedback || '');
  };

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    if (!gradingItem?.submissionId) return;
    setSaving(true);
    try {
      await apiClient.patch(`/academics/submissions/${gradingItem.submissionId}/grade`, {
        score: Number(awardMarks),
        feedback: feedback.trim() || undefined,
      });
      setGradingItem(null);
      await loadSubmissions(selectedAssessmentId);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to save grade.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="view-section active">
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
          gap: '14px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '800', margin: '0 0 4px', color: 'var(--text-primary)' }}>
            Assignment Submissions &amp; Grading
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
            Live student submissions and grades stored in database tables.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="form-control"
            value={selectedAssessmentId}
            onChange={(e) => setSelectedAssessmentId(e.target.value)}
            style={{ minWidth: '260px' }}
          >
            {assessments.length === 0 ? (
              <option value="">No assignments created yet</option>
            ) : (
              assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title || a.name || 'Untitled Assignment'} ({a.subject?.code || 'SUB'})
                </option>
              ))
            )}
          </select>
          <Link to="/unilms/org/assessments" className="btn btn-outline">
            <i className="fa-solid fa-arrow-left"></i> Back
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '10px', background: '#fef2f2', color: '#991b1b', fontSize: '13px' }}>
          {errorMsg}
        </div>
      )}

      <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 20px' }}>
        <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="form-control"
            placeholder="Search by student name or roll number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ maxWidth: '320px' }}
          />
          <select
            className="form-control"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ maxWidth: '200px' }}
          >
            <option value="All">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="GRADED">Graded</option>
            <option value="NOT_SUBMITTED">Not Submitted</option>
          </select>
        </div>

        <div className="table-responsive">
          <table className="table">
            <thead>
              <tr>
                <th>Roll Number</th>
                <th>Student</th>
                <th>Status</th>
                <th>Submitted File / Text</th>
                <th>Marks {selectedAssessment?.maxMarks ? `(/${selectedAssessment.maxMarks})` : ''}</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader rows={5} cols={6} />
              ) : paginatedSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                    No submissions found for this assessment.
                  </td>
                </tr>
              ) : (
                paginatedSubmissions.map((s) => (
                  <tr key={s.studentId}>
                    <td><strong>{s.rollNumber}</strong></td>
                    <td>{s.studentName}</td>
                    <td>
                      <span className="badge" style={{ background: s.status === 'GRADED' ? '#dcfce7' : s.submissionId ? '#dbeafe' : '#f1f5f9', color: s.status === 'GRADED' ? '#166534' : s.submissionId ? '#1e40af' : '#475569' }}>
                        {s.displayStatus}
                      </span>
                    </td>
                    <td>
                      {s.file ? (
                        <a href={`/api/files/${s.file.id}`} target="_blank" rel="noreferrer">
                          {s.file.originalName}
                        </a>
                      ) : s.text ? (
                        <span title={s.text}>{s.text.slice(0, 60)}{s.text.length > 60 ? '...' : ''}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{s.score !== null && s.score !== undefined ? s.score : '—'}</td>
                    <td>
                      {s.submissionId ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => handleOpenGrade(s)}>
                            {s.status === 'GRADED' ? 'Update Grade' : 'Grade'}
                          </button>
                          <Link
                            to={`/unilms/org/assessments/grade?assessmentId=${selectedAssessmentId}&submissionId=${s.submissionId}`}
                            className="btn btn-sm btn-outline"
                          >
                            Rubric View
                          </Link>
                        </div>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Awaiting submission</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={currentPage}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemName="submissions"
        />
      </div>

      {gradingItem && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '16px', maxWidth: '460px', width: '100%', padding: '24px' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: 800 }}>
              Grade Submission — {gradingItem.studentName} ({gradingItem.rollNumber})
            </h3>
            <form onSubmit={handleSaveGrade} style={{ display: 'grid', gap: '12px', marginTop: '14px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Score {selectedAssessment?.maxMarks ? `(0 - ${selectedAssessment.maxMarks})` : ''} *
                </label>
                <input
                  type="number"
                  min={0}
                  max={selectedAssessment?.maxMarks || 1000}
                  step="0.5"
                  className="form-control"
                  value={awardMarks}
                  onChange={(e) => setAwardMarks(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Feedback</label>
                <textarea
                  rows={3}
                  className="form-control"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setGradingItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Grade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default OrgAssessmentsSubmissions;

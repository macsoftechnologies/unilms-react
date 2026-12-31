import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import apiClient from '../../../services/api';
import { facultyService } from '../../../services/faculty.service';
import filesService from '../../../services/files.service';

// Server rows: { submissionId, status (SUBMITTED/GRADED/...), displayStatus, score, file, text, ... }
const toUiRow = (r) => {
  const graded = r.status === 'GRADED' || r.displayStatus === 'Graded';
  const submitted = Boolean(r.submissionId) && r.status !== 'IN_PROGRESS' && r.status !== 'NOT_SUBMITTED';
  return {
    ...r,
    status: graded ? 'Graded' : submitted ? 'Submitted' : 'Not Submitted',
    lateLabel: r.isLate ? 'Late' : '',
    marksObtained: r.score !== null && r.score !== undefined ? Number(r.score) : null,
  };
};

const OrgAssignmentsSubmissions = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get('id') || '';

  const [assignments, setAssignments] = useState([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(initialId);
  const [selectedAssessment, setSelectedAssessment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [gradingItem, setGradingItem] = useState(null);
  const [gradeMarks, setGradeMarks] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await facultyService.getAssessments();
        const rows = Array.isArray(list) ? list : (list?.data || []);
        const onlyAssignments = rows.filter(
          (a) => String(a.kind || '').toUpperCase() === 'ASSIGNMENT' || /assignment/i.test(a.examType || '')
        );
        const usable = onlyAssignments.length > 0 ? onlyAssignments : rows;
        if (!active) return;
        setAssignments(usable);
        if (initialId && usable.some((a) => a.id === initialId)) {
          setSelectedAssignmentId(initialId);
        } else if (usable.length > 0) {
          setSelectedAssignmentId(usable[0].id);
        } else {
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err?.response?.data?.message || 'Unable to load assignments.');
          setLoading(false);
        }
      }
    })();
    return () => { active = false; };
  }, [initialId]);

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
      const list = Array.isArray(payload?.submissions) ? payload.submissions : (Array.isArray(payload?.rows) ? payload.rows : []);
      setSubmissions(list.map(toUiRow));
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load assignment submissions.');
      setSubmissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedAssignmentId) {
      loadSubmissions(selectedAssignmentId);
    }
  }, [selectedAssignmentId, loadSubmissions]);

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
    totalItems
  } = useTablePagination(filtered, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, selectedAssignmentId, setCurrentPage]);

  const maxMarks = Number(selectedAssessment?.maxMarks ?? 50);

  const handleOpenGrade = (s) => {
    setGradingItem(s);
    setGradeMarks(s.marksObtained !== null && s.marksObtained !== undefined ? String(s.marksObtained) : '');
    setGradeFeedback(s.feedback || '');
  };

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    if (!gradingItem || !gradingItem.submissionId) {
      setErrorMsg('Student has not submitted yet; cannot grade an unsubmitted entry here.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await apiClient.patch(`/academics/submissions/${gradingItem.submissionId}/grade`, {
        score: Number(gradeMarks),
        feedback: gradeFeedback,
      });
      setGradingItem(null);
      await loadSubmissions(selectedAssignmentId);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to save grade.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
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
                background: 'var(--c-brand)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
              }}
            >
              <i className="fa-solid fa-list-check"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Submissions
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                {selectedAssessment
                  ? `${selectedAssessment.subject?.code || ''} ${selectedAssessment.subject?.name || ''} • ${selectedAssessment.title} • Max: ${maxMarks} Marks`
                  : 'Select an assignment to review student submissions and award grades'}
              </p>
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
              <i className="fa-solid fa-arrow-left" style={{ color: 'var(--c-brand)' }}></i>
              <span>Back to Assignments</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div style={{ marginBottom: '14px', padding: '12px 16px', borderRadius: '10px', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', fontSize: '13px', fontWeight: '600' }}>
            {errorMsg}
          </div>
        )}

        <div className="card" style={{ padding: '14px 18px', marginBottom: '18px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
            <select
              value={selectedAssignmentId}
              onChange={(e) => setSelectedAssignmentId(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)', minWidth: '260px' }}
            >
              {assignments.length === 0 ? (
                <option value="">No assignments available</option>
              ) : (
                assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.subject?.code ? `${a.subject.code} — ` : ''}{a.title} ({a.maxMarks ?? 50} Marks)
                  </option>
                ))
              )}
            </select>
            <div style={{ position: 'relative', minWidth: '240px' }}>
              <input
                type="text"
                placeholder="Search student or roll no..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ padding: '8px 12px 8px 32px', borderRadius: '6px', border: '1px solid var(--border-color)', width: '100%', fontSize: '13px' }}
              />
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
            >
              <option value="All">All Statuses</option>
              <option value="Graded">Graded</option>
              <option value="Submitted">Pending Evaluation</option>
              <option value="Not Submitted">Not Submitted</option>
            </select>
          </div>
        </div>

        <div className="table-container card" style={{ padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #ffffff)', overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Roll Number</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Student</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Submission Status</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Attached File</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Awarded Marks</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={pageSize || 5} />
              ) : paginatedSubmissions.length > 0 ? (
                paginatedSubmissions.map((st) => (
                  <tr key={st.studentId || st.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '700', color: 'var(--c-text)', background: 'var(--c-surface-subtle)', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }}>
                        {st.rollNumber || '—'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>
                      {st.studentName}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      {st.status === 'Graded' && (
                        <div>
                          <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', padding: '3px 8px', borderRadius: '4px', fontWeight: '700', fontSize: '12px' }}>
                            Graded
                          </span>
                          {st.submittedAt && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{new Date(st.submittedAt).toLocaleString('en-IN')}</div>}
                        </div>
                      )}
                      {st.status === 'Submitted' && (
                        <div>
                          <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning-fg)', padding: '3px 8px', borderRadius: '4px', fontWeight: '700', fontSize: '12px' }}>
                            Submitted (Pending)
                          </span>
                          {st.submittedAt && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{new Date(st.submittedAt).toLocaleString('en-IN')}</div>}
                        </div>
                      )}
                      {st.status === 'Not Submitted' && (
                        <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--c-danger-fg)', padding: '3px 8px', borderRadius: '4px', fontWeight: '700', fontSize: '12px' }}>
                          Not Submitted
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      {st.file?.id ? (
                        <button
                          type="button"
                          onClick={() => filesService.downloadFile(st.file.id, st.file.originalName || 'submission').catch(() => setErrorMsg('Could not download the file.'))}
                          className="btn btn-outline"
                          style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                          <i className="fa-solid fa-file-arrow-down" style={{ color: 'var(--c-brand)' }}></i>
                          <span>{st.file.originalName ? 'Download' : 'View File'}</span>
                        </button>
                      ) : st.text ? (
                        <span title={st.text} style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {String(st.text).slice(0, 40)}{String(st.text).length > 40 ? '…' : ''}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>-</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      {st.marksObtained !== null && st.marksObtained !== undefined ? (
                        <strong style={{ fontSize: '13.5px', color: 'var(--c-brand)' }}>
                          {st.marksObtained}{' '}
                          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 'normal' }}>/ {maxMarks}</span>
                        </strong>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>-</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      {st.submissionId && (
                        <button
                          type="button"
                          onClick={() => handleOpenGrade(st)}
                          className="btn btn-primary"
                          style={{ padding: '5px 12px', fontSize: '12px', background: 'var(--c-brand)', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          <i className="fa-solid fa-check me-1"></i> {st.status === 'Graded' ? 'Edit Grade' : 'Grade'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>No submissions found.</td></tr>
              )}
            </tbody>
          </table>

          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="student submissions"
          />
        </div>
      </section>

      {gradingItem && (
        <div
          className="drawer-overlay active"
          onClick={(e) => {
            if (e.target.classList.contains('drawer-overlay')) setGradingItem(null);
          }}
          style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9999, alignItems: 'center', justifyContent: 'center', padding: '20px' }}
        >
          <div className="drawer-content" style={{ height: 'auto', maxHeight: 'calc(100dvh - 40px)', overflowY: 'auto', transform: 'none', background: 'var(--c-surface)', borderRadius: '14px', width: '100%', maxWidth: '480px', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <form onSubmit={handleSaveGrade}>
              <div style={{ background: 'var(--c-brand)', color: '#fff', padding: '18px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>Grade Submission</h3>
                <button type="button" onClick={() => setGradingItem(null)} style={{ background: 'none', border: 'none', color: '#fff', fontSize: '15px', cursor: 'pointer' }}>
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
              <div style={{ padding: '18px' }}>
                <div style={{ marginBottom: '16px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>Student Candidate</span>
                  <div style={{ fontSize: '14px', fontWeight: '700', marginTop: '2px', color: 'var(--text-primary)' }}>
                    {gradingItem.studentName} ({gradingItem.rollNumber})
                  </div>
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Awarded Marks (out of {maxMarks}) *</label>
                  <input
                    type="number"
                    min="0"
                    max={maxMarks}
                    step="0.5"
                    required
                    value={gradeMarks}
                    onChange={(e) => setGradeMarks(e.target.value)}
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px', fontSize: '13.5px', fontWeight: '700' }}
                  />
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Feedback &amp; Comments for Student</label>
                  <textarea
                    rows="4"
                    value={gradeFeedback}
                    onChange={(e) => setGradeFeedback(e.target.value)}
                    placeholder="Enter performance remarks, improvement tips..."
                    style={{ width: '100%', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '10px 12px', fontSize: '13px' }}
                  ></textarea>
                </div>
              </div>
              <div style={{ padding: '16px 24px', background: 'var(--c-surface-subtle)', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setGradingItem(null)} disabled={saving}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving} style={{ background: 'var(--c-brand)', color: '#fff', border: 'none', padding: '8px 20px', borderRadius: '8px', fontWeight: '700' }}>
                  {saving ? 'Saving...' : 'Commit Grade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default OrgAssignmentsSubmissions;

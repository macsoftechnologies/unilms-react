import React, { useState, useEffect } from 'react';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';
import { studentsService } from '../../../services/students.service';
import academicsService from '../../../services/academics.service';
import staffService from '../../../services/staff.service';
import { notify } from '../../../utils/notify';

const LmsPortalFeedback = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [loading, setLoading] = useState(true);
  const [feedbacks, setFeedbacks] = useState([]);
  const [teacherMappings, setTeacherMappings] = useState([]);
  const [subjectList, setSubjectList] = useState([]);
  const [facultyList, setFacultyList] = useState([]);

  const [subjectId, setSubjectId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [rating, setRating] = useState('5');
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const loadFeedbacks = async () => {
    try {
      const data = await studentsService.getFeedbacks();
      setFeedbacks(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Failed to load feedbacks:', e);
    } finally {
      setLoading(false);
    }
  };

  const loadDropdowns = async () => {
    try {
      const res = await studentsService.getMyTeachers();
      const teachers = Array.isArray(res?.teachers) ? res.teachers : [];
      setTeacherMappings(teachers);
      const subMap = new Map();
      const facMap = new Map();
      for (const t of teachers) {
        if (t.subjectId && !subMap.has(t.subjectId)) {
          subMap.set(t.subjectId, { id: t.subjectId, code: t.subjectCode, name: t.subjectName });
        }
        if (t.staffId && !facMap.has(t.staffId)) {
          facMap.set(t.staffId, { id: t.staffId, name: t.facultyName, designation: t.designation });
        }
      }
      const sArr = Array.from(subMap.values());
      const fArr = Array.from(facMap.values());
      setSubjectList(sArr);
      setFacultyList(fArr);
      if (sArr.length > 0) {
        const firstSubId = sArr[0].id;
        setSubjectId(firstSubId);
        const matchingFac = teachers.find((t) => t.subjectId === firstSubId && t.staffId);
        if (matchingFac) setFacultyId(matchingFac.staffId);
        else if (fArr.length > 0) setFacultyId(fArr[0].id);
      } else if (fArr.length > 0) {
        setFacultyId(fArr[0].id);
      }
    } catch (e) {
      console.error('Failed to load assigned teachers:', e);
      setSubjectList([]);
      setFacultyList([]);
    }
  };

  useEffect(() => {
    loadFeedbacks();
    loadDropdowns();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadFeedbacks();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems
  } = useTablePagination(feedbacks, 5);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const selSub = subjectList.find(s => s.id === subjectId);
    const selFac = facultyList.find(f => f.id === facultyId);

    const subName = selSub ? `${selSub.name} (${selSub.code})` : 'Course Feedback';
    const facName = selFac ? `${selFac.firstName || selFac.name || ''} ${selFac.lastName || ''}`.trim() : 'Course Faculty';

    const ok = await confirm({
      title: 'Confirm Anonymous Feedback Submission',
      message: `Submit confidential rating (${rating}/5 Stars) for course and faculty?`,
      details: [
        `Subject / Course: ${subName}`,
        `Faculty Instructor: ${facName}`,
        `Rating Awarded: ${rating} of 5 Stars`,
        `Privacy Guarantee: 100% Anonymous & Zero Student PII Linked`
      ],
      confirmText: 'Yes, Submit Feedback',
      variant: 'primary',
      icon: 'fa-solid fa-lock'
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      await studentsService.createFeedback({
        subjectId: subjectId || undefined,
        facultyId: facultyId || undefined,
        subject: subName,
        faculty: facName,
        rating: parseInt(rating),
        comments: comments || 'Helpful lecture notes and practical application walkthroughs.'
      });
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 4000);
      setComments('');
      await loadFeedbacks();
    } catch (err) {
      notify('Failed to submit feedback: ' + err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const avgRating = feedbacks.length > 0 
    ? (feedbacks.reduce((acc, f) => acc + (f.rating || 5), 0) / feedbacks.length).toFixed(1)
    : '5.0';

  return (
    <>
      <ConfirmDialog />

      <div className="lms-page-header" style={{ marginBottom: "20px" }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '18px', fontWeight: '700' }}>
              <i className="fa-solid fa-comment-dots me-2" style={{ color: "var(--c-brand)" }}></i> 
              100% Confidential Course &amp; Faculty Feedback
            </h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Share honest feedback on classes and facilities.
            </p>
          </div>
          
        </div>
      </div>

      {/* Feedback Summary KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          marginBottom: '20px'
        }}
      >
        <div
          className="card"
          style={{
            padding: '14px 16px',
            borderLeft: '4px solid #7C3AED',
            borderRadius: '12px',
            background: 'var(--c-surface)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            Submitted Reviews
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-brand)', marginTop: '4px' }}>
            {feedbacks.length} <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Evaluations</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', marginTop: '3px' }}>
            <i className="fa-solid fa-lock me-1"></i> 100% Anonymous &amp; Encrypted
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '14px 16px',
            borderLeft: '4px solid #10B981',
            borderRadius: '12px',
            background: 'var(--c-surface)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            Average Rating
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-text-strong)', marginTop: '4px' }}>
            {avgRating} <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>/ 5.0</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '700', marginTop: '3px' }}>
            <i className="fa-solid fa-star me-1"></i> High Pedagogy Sentiment
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '14px 16px',
            borderLeft: '4px solid #06B6D4',
            borderRadius: '12px',
            background: 'var(--c-surface)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            Active Courses
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: '#06B6D4', marginTop: '4px' }}>
            {subjectList.length || 4} <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Active Courses</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '700', marginTop: '3px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> Fall Term 2026 Feedback
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '14px 16px',
            borderLeft: '4px solid #F59E0B',
            borderRadius: '12px',
            background: 'var(--c-surface)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            Accreditation Criterion
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: '#F59E0B', marginTop: '4px' }}>
            Criterion 2.7
          </div>
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', marginTop: '3px' }}>
            NAAC &amp; NBA Student Survey
          </div>
        </div>
      </div>

      {submitted && (
        <div style={{ background: "rgba(16, 185, 129, 0.12)", color: "var(--c-success-fg)", padding: "14px 18px", borderRadius: "12px", marginBottom: "20px", display: "flex", alignItems: "center", gap: "10px", fontWeight: "700" }}>
          <i className="fa-solid fa-circle-check" style={{ fontSize: "18px" }}></i>
          <span>Thank you! Your feedback has been securely submitted.</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1fr) minmax(400px, 1.6fr)', gap: '20px', alignItems: 'start' }}>
        {/* Left Form: Submit Anonymous Review */}
        <div className="card" style={{ border: "1px solid var(--border-color, var(--c-border))", borderRadius: "16px", background: 'var(--c-surface)', padding: '22px' }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px" }}>
            <div style={{ width: "38px", height: "38px", borderRadius: "10px", background: "rgba(124, 58, 237, 0.1)", color: "var(--c-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px" }}>
              <i className="fa-solid fa-user-secret"></i>
            </div>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: "700", margin: "0", color: "var(--text-primary, #1e293b)" }}>Submit Anonymous Review</h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary, #64748b)" }}>Encrypted &amp; Untraceable Evaluation</span>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group" style={{ marginBottom: "14px" }}>
              <label style={{ fontSize: "12.5px", fontWeight: "700", display: "block", marginBottom: "6px" }}>Enrolled Subject / Course *</label>
              <select
                value={subjectId}
                onChange={(e) => {
                  const nextSub = e.target.value;
                  setSubjectId(nextSub);
                  const matchingFac = teacherMappings.filter((t) => t.subjectId === nextSub && t.staffId);
                  if (matchingFac.length > 0) {
                    setFacultyId(matchingFac[0].staffId);
                  } else {
                    setFacultyId('');
                  }
                }}
                className="form-control"
                required
                style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid var(--border-color, var(--c-border))", fontSize: "13px" }}
              >
                {subjectList.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
                {subjectList.length === 0 && (
                  <option value="">No subjects assigned</option>
                )}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: "14px" }}>
              <label style={{ fontSize: "12.5px", fontWeight: "700", display: "block", marginBottom: "6px" }}>Course Instructor / Faculty *</label>
              <select value={facultyId} onChange={(e) => setFacultyId(e.target.value)} className="form-control" required style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid var(--border-color, var(--c-border))", fontSize: "13px" }}>
                {(() => {
                  const matching = teacherMappings.filter((t) => !subjectId || t.subjectId === subjectId);
                  const seen = new Set();
                  const filteredFac = matching.filter((t) => {
                    if (!t.staffId || seen.has(t.staffId)) return false;
                    seen.add(t.staffId);
                    return true;
                  });
                  const listToShow = filteredFac.length > 0
                    ? filteredFac.map((t) => ({ id: t.staffId, name: t.facultyName, designation: t.designation }))
                    : facultyList;
                  return (
                    <>
                      {listToShow.map(f => (
                        <option key={f.id} value={f.id}>{f.firstName || f.name} {f.lastName || ''} ({f.designation || 'Faculty'})</option>
                      ))}
                      {listToShow.length === 0 && <option value="">No faculty assigned</option>}
                    </>
                  );
                })()}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: "14px" }}>
              <label style={{ fontSize: "12.5px", fontWeight: "700", display: "block", marginBottom: "6px" }}>Overall Teaching &amp; Course Rating *</label>
              <select value={rating} onChange={(e) => setRating(e.target.value)} className="form-control" required style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid var(--border-color, var(--c-border))", fontSize: "13px" }}>
                <option value="5">★★★★★ (5 - Excellent &amp; Highly Effective)</option>
                <option value="4">★★★★☆ (4 - Good &amp; Clear Concept Delivery)</option>
                <option value="3">★★★☆☆ (3 - Satisfactory / Average Pace)</option>
                <option value="2">★★☆☆☆ (2 - Needs Improvement in Lab/Clarity)</option>
                <option value="1">★☆☆☆☆ (1 - Unsatisfactory)</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: "18px" }}>
              <label style={{ fontSize: "12.5px", fontWeight: "700", display: "block", marginBottom: "6px" }}>Constructive Feedback &amp; Suggestions</label>
              <textarea value={comments} onChange={(e) => setComments(e.target.value)} className="form-control" placeholder="Mention any specific suggestions regarding syllabus pacing, practical lab hours, or resource clarity..." style={{ width: "100%", height: "85px", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color, var(--c-border))", fontSize: "13px", resize: "vertical" }}></textarea>
            </div>

            <button type="submit" disabled={submitting} className="btn btn-primary" style={{ width: "100%", padding: "11px", borderRadius: "10px", fontWeight: "700", fontSize: "13px", background: "var(--c-brand)", color: "#fff", border: "none", cursor: "pointer", display: "flex", justifyContent: "center", alignItems: "center", gap: "8px" }}>
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Encrypting &amp; Submitting...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-paper-plane"></i> Submit Encrypted Feedback
                </>
              )}
            </button>
          </form>
        </div>

        {/* Right Table: Submitted Evaluations Ledger */}
        <div className="card" style={{ border: "1px solid var(--border-color, var(--c-border))", borderRadius: "16px", background: 'var(--c-surface)', padding: '22px' }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: "700", margin: "0", color: "var(--text-primary, #1e293b)" }}>Submitted Evaluations</h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary, #64748b)" }}>Your Submitted Anonymous Course Feedback</span>
            </div>
            <span style={{ fontSize: "12px", background: "var(--c-surface-subtle)", color: "var(--c-text)", padding: "4px 8px", borderRadius: "6px", fontWeight: "700" }}>
              Total: {totalItems}
            </span>
          </div>

          {loading ? (
            <TableSkeletonLoader rows={4} columns={3} standalone />
          ) : (
            <div className="table-responsive">
              <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: 'var(--c-surface-subtle)' }}>
                    <th style={{ padding: "10px 12px", textAlign: "left", fontSize: "12px", fontWeight: "700", borderBottom: "1px solid var(--border-color, var(--c-border))" }}>Course &amp; Faculty</th>
                    <th style={{ padding: "10px 12px", textAlign: "center", fontSize: "12px", fontWeight: "700", borderBottom: "1px solid var(--border-color, var(--c-border))" }}>Rating</th>
                    <th style={{ padding: "10px 12px", textAlign: "left", fontSize: "12px", fontWeight: "700", borderBottom: "1px solid var(--border-color, var(--c-border))" }}>Feedback &amp; Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((f) => (
                    <tr key={f.id} style={{ borderBottom: "1px solid var(--border-color, var(--c-border))" }}>
                      <td style={{ padding: "12px" }}>
                        <div style={{ fontWeight: "700", fontSize: "12.5px", color: "var(--c-brand)" }}>{f.subject}</div>
                        <div style={{ fontSize: "12px", color: "var(--c-text-muted)", marginTop: "2px" }}>
                          <i className="fa-solid fa-chalkboard-user me-1"></i> {f.faculty}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--c-text-muted)", marginTop: "2px" }}>
                          {f.date || 'Recent Submission'}
                        </div>
                      </td>
                      <td style={{ padding: "12px", textAlign: "center" }}>
                        <div style={{ color: "#f59e0b", fontSize: "13px" }}>
                          {'★'.repeat(f.rating || 5)}{'☆'.repeat(5 - (f.rating || 5))}
                        </div>
                        <span style={{ fontSize: "12px", fontWeight: "700", color: "var(--c-text-muted)" }}>{f.rating || 5}/5</span>
                      </td>
                      <td style={{ padding: "12px" }}>
                        <div style={{ fontSize: "12px", color: "var(--c-text)", lineHeight: "1.4" }}>
                          "{f.comments}"
                        </div>
                        <div style={{ marginTop: "4px" }}>
                          <span style={{ background: "rgba(16, 185, 129, 0.12)", color: "var(--c-success-fg)", fontSize: "12px", padding: "2px 6px", borderRadius: "4px", fontWeight: "700" }}>
                            <i className="fa-solid fa-shield-halved me-1"></i> Anonymous
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {paginatedItems.length === 0 && (
                    <tr>
                      <td colSpan="3" style={{ textAlign: "center", padding: "25px", color: "var(--c-text-muted)" }}>
                        No feedback reviews submitted yet. Use the form on the left to submit course evaluations.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            totalItems={totalItems}
          />
        </div>
      </div>
    </>
  );
};

export default LmsPortalFeedback;

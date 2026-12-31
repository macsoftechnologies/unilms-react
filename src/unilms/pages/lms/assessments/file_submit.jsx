import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import apiClient from '../../../services/api';
import { GroupSubmitBanner } from '../../../components/LearningActivityFields';
import filesService from '../../../services/files.service';

const LmsAssessmentsFileSubmit = () => {
  const navigate = useNavigate();
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const assessmentId = paramId || searchParams.get('id');

  const [assessmentInfo, setAssessmentInfo] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [submissionStatus, setSubmissionStatus] = useState('PENDING');
  const [studentComments, setStudentComments] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [existingFile, setExistingFile] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submissionScore, setSubmissionScore] = useState(null);
  const [submissionFeedback, setSubmissionFeedback] = useState(null);
  const [submissionDate, setSubmissionDate] = useState(null);
  const [groupInfo, setGroupInfo] = useState(null); // Phase 2
  const [rubricScores, setRubricScores] = useState(null);

  useEffect(() => {
    if (!assessmentId) return;
    let isMounted = true;
    apiClient.get(`/academics/assessments/${assessmentId}/my-submission`)
      .then((res) => {
        if (!isMounted) return;
        const payload = res?.data?.data || res?.data || res || {};
        if (payload.assessment) setAssessmentInfo(payload.assessment);
        setGroupInfo({ group: payload.group || null, submittedBy: payload.submittedBy || null });
        if (payload.submission?.rubricScoresJson) setRubricScores(payload.submission.rubricScoresJson);
        const sub = payload.submission || null;
        if (sub) {
          setSubmitted(true);
          setSubmissionStatus(sub.status || 'SUBMITTED');
          if (sub.text) setStudentComments(sub.text);
          if (sub.file) setExistingFile(sub.file);
          if (sub.score !== undefined && sub.score !== null) setSubmissionScore(sub.score);
          if (sub.feedback) setSubmissionFeedback(sub.feedback);
          if (sub.submittedAt) {
            setSubmissionDate(
              new Date(sub.submittedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
            );
          }
        }
      })
      .catch((err) => {
        if (isMounted) setErrorMsg(err.response?.data?.message || 'Unable to load assignment.');
      });
    return () => { isMounted = false; };
  }, [assessmentId]);

  const handleBack = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!assessmentId) {
      setErrorMsg('No assignment selected.');
      return;
    }
    try {
      setSubmitting(true);
      let fileId = existingFile?.id || null;
      if (selectedFile) {
        const uploaded = await filesService.uploadFile(selectedFile, 'submission');
        fileId = uploaded.id;
        setExistingFile(uploaded);
      }
      const res = await apiClient.post(`/academics/assessments/${assessmentId}/submit`, {
        text: studentComments,
        fileId,
      });
      const sub = res?.data?.data?.submission || res?.data?.submission || {};
      setSubmitted(true);
      setSubmissionStatus(sub.status || 'SUBMITTED');
      setSubmissionDate(
        new Date(sub.submittedAt || Date.now()).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      );
      if (assessmentInfo?.isGroupAssignment) setGroupInfo((g) => ({ ...(g || {}), submittedBy: 'you' }));
      setToastMsg(sub.isLate ? 'Assignment submitted (marked Late).' : 'Assignment deliverable submitted successfully!');
      setTimeout(() => setToastMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {toastMsg && (
        <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)', maxWidth: '960px', margin: '0 auto 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
            <i className="fa-solid fa-circle-check"></i>
            {toastMsg}
          </div>
          <button onClick={() => setToastMsg(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}>
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>
      )}

      <div style={{ "maxWidth": "960px", "margin": "0 auto" }}>
        <div style={{ "marginBottom": "24px" }}>
          <Link
            to="/unilms/lms/assignments"
            onClick={handleBack}
            className="btn btn-sm btn-outline"
            style={{ "marginBottom": "12px", "display": "inline-flex", "alignItems": "center", "gap": "6px", "textDecoration": "none", "cursor": "pointer" }}
          >
            <i className="fa-solid fa-arrow-left"></i> Back to Assessments
          </Link>
          <div style={{ "display": "flex", "justifyContent": "space-between", "alignItems": "flex-start", "gap": "16px", "flexWrap": "wrap" }}>
            <div>
              <span className="badge" style={{ "background": "rgba(99, 102, 241, 0.12)", "color": "var(--primary)", "fontSize": "11.5px", "fontWeight": "700", "marginBottom": "6px", "display": "inline-block" }}>
                <i className="fa-solid fa-cloud-arrow-up me-1"></i> File Upload Assignment
              </span>
              <h2 style={{ "fontFamily": "var(--font-sans)", "fontSize": "22px", "fontWeight": "800", "color": "var(--text-main)", "margin": "0 0 6px" }}>
                {assessmentInfo?.name || 'Course Assignment Submission'}
              </h2>
              <p style={{ "color": "var(--text-muted)", "fontSize": "13.5px", "margin": "0" }}>
                {assessmentInfo?.subject ? `${assessmentInfo.subject.code} — ${assessmentInfo.subject.name}` : 'Upload your assignment deliverable and review faculty feedback.'}
                {assessmentInfo?.dueAt ? ` • Due ${new Date(assessmentInfo.dueAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST` : ''}
              </p>
            </div>
            <div style={{ "background": "var(--card-bg)", "padding": "10px 18px", "borderRadius": "12px", "border": "1px solid var(--border)", "boxShadow": "var(--shadow-sm)", "textAlign": "center" }}>
              <div style={{ "fontSize": "11px", "color": "var(--text-muted)", "fontWeight": "600" }}>Max Marks</div>
              <div style={{ "fontSize": "16px", "fontWeight": "800", "color": "var(--primary)" }}>{Number(assessmentInfo?.maxMarks ?? 50)} Pts</div>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #FECACA', padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: '600' }}>
            <i className="fa-solid fa-triangle-exclamation me-2"></i>{errorMsg}
          </div>
        )}

        <GroupSubmitBanner assessment={assessmentInfo} info={groupInfo} rubricScores={rubricScores} />

        {assessmentInfo?.description && (
          <div className="card" style={{ "borderRadius": "16px", "border": "1px solid var(--border)", "padding": "22px", "marginBottom": "24px", "background": "var(--card-bg)", "boxShadow": "var(--shadow-sm)" }}>
            <h3 style={{ "fontFamily": "var(--font-sans)", "fontSize": "16px", "fontWeight": "800", "color": "var(--text-main)", "margin": "0 0 10px" }}>
              Instructions &amp; Requirements
            </h3>
            <div style={{ "background": "var(--bg-canvas)", "border": "1px solid var(--border)", "borderRadius": "12px", "padding": "16px 20px", "fontSize": "13.5px", "color": "var(--text-main)", "lineHeight": "1.65" }}>
              {assessmentInfo.description}
            </div>
          </div>
        )}

        {/* Existing Submission Details */}
        {submitted && (
          <div className="card" style={{ "borderRadius": "16px", "border": "1px solid var(--border)", "padding": "28px", "background": "var(--card-bg)", "boxShadow": "var(--shadow-sm)", "marginBottom": "24px" }}>
            <div style={{ "display": "flex", "justifyContent": "space-between", "alignItems": "center", "marginBottom": "20px", "flexWrap": "wrap", "gap": "12px" }}>
              <div style={{ "display": "flex", "alignItems": "center", "gap": "12px" }}>
                <span className="badge" style={{ "background": submissionStatus === 'GRADED' ? "rgba(16, 185, 129, 0.12)" : "rgba(245, 158, 11, 0.12)", "color": submissionStatus === 'GRADED' ? "var(--success)" : "#D97706", "fontSize": "12.5px", "fontWeight": "700", "padding": "6px 12px", "borderRadius": "20px" }}>
                  <i className={`fa-solid ${submissionStatus === 'GRADED' ? 'fa-circle-check' : 'fa-clock'} me-1`}></i> {submissionStatus === 'GRADED' ? 'Graded' : 'Submitted (Under Review)'}
                </span>
                <span style={{ "fontSize": "12.5px", "color": "var(--text-muted)" }}>
                  Submitted on {submissionDate || 'Recently'}
                </span>
              </div>

              <div style={{ "background": "var(--bg-canvas)", "padding": "6px 16px", "borderRadius": "12px", "border": "1px solid var(--border)", "fontWeight": "800", "fontSize": "15px", "color": submissionScore !== null ? "var(--success)" : "#D97706" }}>
                {submissionScore !== null ? `Score: ${submissionScore} / ${Number(assessmentInfo?.maxMarks || 50)}` : 'Pending Faculty Review'}
              </div>
            </div>

            {existingFile && (
              <div style={{ "background": "var(--bg-canvas)", "border": "1px solid var(--border)", "borderRadius": "12px", "padding": "16px 20px", "display": "flex", "justifyContent": "space-between", "alignItems": "center", "flexWrap": "wrap", "gap": "10px" }}>
                <div style={{ "display": "flex", "alignItems": "center", "gap": "12px" }}>
                  <i className="fa-solid fa-file-lines fa-2x text-primary"></i>
                  <div>
                    <div style={{ "fontSize": "13.5px", "fontWeight": "700", "color": "var(--text-main)" }}>Uploaded File</div>
                    <div style={{ "fontSize": "12px", "color": "var(--text-muted)" }}>{existingFile.originalName}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => filesService.downloadFile(existingFile.id, existingFile.originalName).catch(err => setErrorMsg(err.response?.data?.message || 'Unable to download file.'))}
                  className="btn btn-sm btn-outline"
                  style={{ "cursor": "pointer" }}
                >
                  <i className="fa-solid fa-download me-1"></i> Download File
                </button>
              </div>
            )}

            {submissionFeedback && (
              <div style={{ "marginTop": "20px", "background": "rgba(99, 102, 241, 0.05)", "border": "1px solid rgba(99, 102, 241, 0.2)", "borderRadius": "12px", "padding": "14px 18px" }}>
                <div style={{ "fontSize": "12.5px", "fontWeight": "700", "color": "var(--primary)", "marginBottom": "4px" }}>
                  <i className="fa-solid fa-comment-dots me-1"></i> Faculty Feedback:
                </div>
                <div style={{ "fontSize": "13.5px", "color": "var(--text-main)" }}>
                  {submissionFeedback}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Submit or Update Form (locked once graded) */}
        {submissionStatus !== 'GRADED' && (
          <form onSubmit={handleSubmit}>
            <div className="card" style={{ "borderRadius": "16px", "border": "1px solid var(--border)", "padding": "24px", "background": "var(--card-bg)", "boxShadow": "var(--shadow-sm)", "marginBottom": "24px" }}>
              <div style={{ "marginBottom": "20px" }}>
                <label style={{ "fontFamily": "var(--font-sans)", "fontSize": "15px", "fontWeight": "800", "color": "var(--text-main)", "marginBottom": "6px", "display": "block" }}>
                  Select File Deliverable
                </label>
                <p style={{ "fontSize": "12.5px", "color": "var(--text-muted)", "margin": "0 0 10px" }}>
                  Allowed formats: <strong>.pdf, .docx, .pptx, .xlsx, .jpg, .png, .zip, .c, .cpp, .py, .java, .txt, .ipynb</strong> &bull; Max size: <strong>20MB</strong>
                </p>
                <input
                  type="file"
                  accept=".pdf,.docx,.pptx,.xlsx,.jpg,.jpeg,.png,.zip,.c,.cpp,.h,.py,.java,.txt,.md,.csv,.ipynb"
                  name="submitted_file"
                  onChange={(e) => setSelectedFile(e.target.files[0])}
                  style={{ "width": "100%", "padding": "12px", "border": "1.5px dashed var(--border)", "borderRadius": "12px", "background": "var(--bg-canvas)", "fontSize": "13px" }}
                />
              </div>

              <div style={{ "marginBottom": "20px" }}>
                <label style={{ "fontFamily": "var(--font-sans)", "fontSize": "14px", "fontWeight": "700", "color": "var(--text-main)", "marginBottom": "6px", "display": "block" }}>
                  Notes / Text Response
                </label>
                <textarea
                  name="student_comments"
                  rows="3"
                  value={studentComments}
                  onChange={(e) => setStudentComments(e.target.value)}
                  placeholder="Add your answer or explanatory remarks..."
                  style={{ "width": "100%", "padding": "14px", "border": "1px solid var(--border)", "borderRadius": "10px", "fontFamily": "inherit", "fontSize": "13.5px", "outline": "none" }}
                ></textarea>
              </div>

              <div style={{ "display": "flex", "justifyContent": "flex-end", "paddingTop": "14px", "borderTop": "1px solid var(--border-light)" }}>
                <button type="submit" disabled={submitting} className="btn btn-primary" style={{ "padding": "10px 28px", "fontWeight": "700", "fontSize": "14px", "background": "#10b981", "borderColor": "#10b981", "cursor": "pointer" }}>
                  <i className="fa-solid fa-cloud-arrow-up me-2"></i> {submitting ? 'Uploading...' : 'Submit Assignment Deliverable'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </>
  );
};

export default LmsAssessmentsFileSubmit;
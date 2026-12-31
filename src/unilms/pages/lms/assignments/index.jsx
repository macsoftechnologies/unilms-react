import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader } from '../../../components';
import apiClient from '../../../services/api';
import learningActivitiesService, { ACTIVITY_TYPE_LABELS } from '../../../services/learningActivities.service';
import { PeerRatingForm } from '../../../components/LearningActivityFields';
import { notify } from '../../../utils/notify';

const formatIstDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }) + ' IST';
};

const LmsAssignmentsIndex = () => {
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedAssessmentModal, setSelectedAssessmentModal] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [setupIssue, setSetupIssue] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [ratingFor, setRatingFor] = useState(null); // Phase 2: peer rating dialog
  const [markingDone, setMarkingDone] = useState(null);

  const markSelfStudyDone = async (item) => {
    setMarkingDone(item.id);
    try {
      await learningActivitiesService.selfStudyDone(item.id);
      notify('Marked as done.');
      setReloadKey((k) => k + 1);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not mark this task done.');
    } finally {
      setMarkingDone(null);
    }
  };

  useEffect(() => {
    const fetchAssignments = async () => {
      setLoading(true);
      try {
        const res = await apiClient.get('/students/me/assignments');
        const payload = res?.data?.data || res?.data || res || {};
        setSetupIssue(payload.setupIssue || null);
        const list = Array.isArray(payload.assignments) ? payload.assignments : [];
        const mapped = list.map((item) => {
          const sub = item.submission || null;
          const isGraded = sub?.status === 'GRADED';
          const isPending = !sub;
          const due = item.dueAt ? new Date(item.dueAt) : null;
          const isOverdue = due ? due < new Date() && isPending : false;
          const subStatus = isGraded ? 'graded' : isPending ? 'pending' : 'submitted';

          const st = String(item.submissionType || '').toUpperCase();
          const isQuizOrVideo = st === 'CBT_QUIZ' || st === 'INTERACTIVE_VIDEO';
          const effectivePending = isPending || sub?.status === 'IN_PROGRESS';
          const effectiveGraded = isQuizOrVideo ? (Boolean(item.resultsPublished) && isGraded) : isGraded;
          const displayStatus = effectiveGraded
            ? 'graded'
            : effectivePending
              ? 'pending'
              : 'submitted';
          return {
            id: item.id,
            courseCode: item.subject?.code || 'SUB',
            subject: item.subject?.name || 'Subject',
            title: item.name,
            description: item.description || '',
            type:
              st === 'CBT_QUIZ'
                ? 'cbt_quiz'
                : st === 'INTERACTIVE_VIDEO'
                  ? 'interactive_video'
                  : st === 'TEXT'
                    ? 'essay'
                    : 'file_upload',
            typeName:
              st === 'CBT_QUIZ'
                ? 'CBT Online Quiz'
                : st === 'INTERACTIVE_VIDEO'
                  ? 'Interactive Video'
                  : st === 'TEXT'
                    ? 'Text / Essay'
                    : st === 'FILE'
                      ? 'File Upload'
                      : 'Text or File',
            maxMarks: `${Number(item.maxMarks ?? 50)} Pts`,
            activityType: item.activityType || 'STANDARD',
            isGroup: Boolean(item.isGroupAssignment),
            group: item.group || null,
            peerRatingEnabled: Boolean(item.peerRatingEnabled),
            submittedBy: sub?.submittedBy || null,
            hasSubmission: Boolean(sub && sub.status !== 'IN_PROGRESS'),
            canMarkDone: (item.activityType === 'SELF_STUDY') && !isQuizOrVideo && effectivePending,
            weightage: item.allowLateSubmission ? 'Late Allowed' : 'Strict Deadline',
            dueDate: formatIstDateTime(item.dueAt),
            isOverdue,
            isLate: Boolean(sub?.isLate),
            status: displayStatus,
            score: effectiveGraded && sub?.score !== null ? `${sub.score} / ${item.maxMarks}` : 'Pending Publication',
            feedback: effectiveGraded
              ? (sub?.feedback || 'Evaluated.')
              : effectivePending
                ? (sub?.status === 'IN_PROGRESS' ? 'Attempt in progress — resume to submit.' : 'Not submitted yet.')
                : isQuizOrVideo
                  ? 'Submitted — results & answer key will unlock when published by faculty.'
                  : (sub?.isLate ? 'Submitted late — awaiting grading.' : 'Submitted — awaiting grading.'),
            actionText:
              st === 'CBT_QUIZ'
                ? (effectiveGraded ? 'View Quiz & Key' : effectivePending ? (sub?.status === 'IN_PROGRESS' ? 'Resume Quiz' : 'Take Quiz') : 'View Submitted Quiz')
                : st === 'INTERACTIVE_VIDEO'
                  ? (effectiveGraded ? 'View Video & Key' : effectivePending ? (sub?.status === 'IN_PROGRESS' ? 'Resume Video' : 'Watch & Answer') : 'View Submitted Video')
                  : (effectiveGraded ? 'View Grade' : effectivePending ? 'Submit Assignment' : 'View / Update Submission'),
            actionLink:
              st === 'CBT_QUIZ'
                ? `/unilms/lms/assessments/quiz/${item.id}`
                : st === 'INTERACTIVE_VIDEO'
                  ? `/unilms/lms/assessments/interactive_video/${item.id}`
                  : st === 'TEXT'
                    ? `/unilms/lms/assessments/essay_editor/${item.id}`
                    : `/unilms/lms/assessments/file_submit/${item.id}`,
          };
        });
        setAssignments(mapped);
      } catch (err) {
        console.warn('Failed to load live student assignments:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAssignments();
  }, [reloadKey]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((item) => {
      const matchFilter =
        filter === 'all' ? true :
        filter === 'pending' ? item.status === 'pending' :
        filter === 'graded' ? item.status === 'graded' : true;

      const matchSearch =
        !search ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        item.subject.toLowerCase().includes(search.toLowerCase()) ||
        item.courseCode.toLowerCase().includes(search.toLowerCase());

      return matchFilter && matchSearch;
    });
  }, [assignments, filter, search]);

  const stats = useMemo(() => {
    const total = assignments.length;
    const graded = assignments.filter((a) => a.status === 'graded').length;
    const pending = assignments.filter((a) => a.status === 'pending').length;
    return { total, graded, pending };
  }, [assignments]);

  return (
    <>
      <div className="lms-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h1>
              <i className="fa-solid fa-file-pen me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i>{' '}
              Assignments &amp; Coursework Deliverables
            </h1>
            <p>Submit work and see your grades.</p>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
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
            padding: '12px 16px',
            borderLeft: '4px solid var(--primary, #4F46E5)',
            background: 'var(--surface, #FFFFFF)',
            borderRadius: '12px',
            border: '1px solid var(--border, var(--c-border))'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase' }}>
            Total Allocated
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--primary, #4F46E5)', marginTop: '4px' }}>
            {stats.total} Tasks
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', marginTop: '2px' }}>
            Active Term Coursework
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid #10B981',
            background: 'var(--surface, #FFFFFF)',
            borderRadius: '12px',
            border: '1px solid var(--border, var(--c-border))'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase' }}>
            Graded Submissions
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '4px' }}>
            {stats.graded} Evaluated
          </div>
          <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '700', marginTop: '2px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> Marks Synced with OBE
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid #F59E0B',
            background: 'var(--surface, #FFFFFF)',
            borderRadius: '12px',
            border: '1px solid var(--border, var(--c-border))'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase' }}>
            Pending Action
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: '#F59E0B', marginTop: '4px' }}>
            {stats.pending} Deliverables
          </div>
          <div style={{ fontSize: '12px', color: '#F59E0B', fontWeight: '700', marginTop: '2px' }}>
            Awaiting Submission
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '20px',
          padding: '12px 16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-outline'}`}
            style={{ fontSize: '12px', fontWeight: '700', borderRadius: '8px' }}
          >
            All Assignments ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`btn btn-sm ${filter === 'pending' ? 'btn-primary' : 'btn-outline'}`}
            style={{ fontSize: '12px', fontWeight: '700', borderRadius: '8px' }}
          >
            Pending ({stats.pending})
          </button>
          <button
            type="button"
            onClick={() => setFilter('graded')}
            className={`btn btn-sm ${filter === 'graded' ? 'btn-primary' : 'btn-outline'}`}
            style={{ fontSize: '12px', fontWeight: '700', borderRadius: '8px' }}
          >
            Graded ({stats.graded})
          </button>
        </div>

        <div style={{ position: 'relative', minWidth: '240px' }}>
          <i
            className="fa-solid fa-magnifying-glass"
            style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted, #64748B)', fontSize: '12px' }}
          ></i>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assignments or subjects..."
            style={{
              paddingLeft: '30px',
              paddingRight: '10px',
              height: '34px',
              borderRadius: '8px',
              fontSize: '12px',
              border: '1px solid var(--border, var(--c-border))',
              width: '100%'
            }}
          />
        </div>
      </div>

      {/* Assignments Grid */}
      {loading ? (
        <div className="card" style={{ padding: '12px', borderRadius: '14px', background: 'var(--c-surface)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <TableSkeletonLoader columns={3} rows={3} />
            </tbody>
          </table>
        </div>
      ) : filteredAssignments.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--text-muted)' }}>
          <i className="fa-solid fa-folder-open" style={{ fontSize: '36px', marginBottom: '12px', color: 'var(--c-text-muted)' }}></i>
          <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>No Assignments Found</h3>
          <p style={{ fontSize: '13px', margin: '4px 0 0' }}>There are no coursework assignments matching your current filter.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          {filteredAssignments.map((item) => (
            <div
              key={item.id}
              className="card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                border: '1px solid var(--border, var(--c-border))',
                borderRadius: '14px',
                padding: '18px 20px',
                background: 'var(--surface, #FFFFFF)',
                transition: 'transform 0.2s, box-shadow 0.2s',
                boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <span
                    style={{
                      background: 'rgba(79, 70, 229, 0.1)',
                      color: 'var(--primary, #4F46E5)',
                      fontSize: '12px',
                      fontWeight: '700',
                      padding: '3px 8px',
                      borderRadius: '6px'
                    }}
                  >
                    {item.courseCode}
                  </span>
                  <span
                    className="badge"
                    style={{
                      background: item.status === 'graded' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                      color: item.status === 'graded' ? '#10B981' : '#D97706',
                      fontSize: '12px',
                      fontWeight: '700',
                      padding: '3px 8px',
                      borderRadius: '6px'
                    }}
                  >
                    {item.status === 'graded' ? 'Graded' : item.status === 'submitted' ? (item.activityType === 'SELF_STUDY' ? 'Done' : 'Submitted') : 'Pending Submission'}
                  </span>
                </div>

                <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)', margin: '0 0 6px' }}>
                  {item.title}
                </h3>
                <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', marginBottom: '12px', fontWeight: '600' }}>
                  {item.subject}
                </div>
                {(item.activityType !== 'STANDARD' || item.isGroup) && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
                    {item.activityType !== 'STANDARD' && (
                      <span style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontSize: '12px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>{ACTIVITY_TYPE_LABELS[item.activityType]}</span>
                    )}
                    {item.isGroup && (
                      <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', fontSize: '12px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }} title={item.group ? item.group.members.map((m) => m.name).join(', ') : ''}>
                        <i className="fa-solid fa-people-group me-1"></i>{item.group ? `${item.group.name} (${item.group.members.length})` : 'Group work: you are not in a group yet'}
                      </span>
                    )}
                  </div>
                )}
                {item.isGroup && item.submittedBy && (
                  <div style={{ fontSize: '12px', color: 'var(--c-brand)', marginBottom: '10px' }}>Submitted by {item.submittedBy} for your group.</div>
                )}

                <div
                  style={{
                    background: 'var(--bg-canvas, #F8FAFC)',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    marginBottom: '14px',
                    fontSize: '12px',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '6px'
                  }}
                >
                  <div>
                    <span style={{ color: 'var(--text-muted, #64748B)', display: 'block', fontSize: '12px', fontWeight: '700' }}>DUE DATE</span>
                    <strong style={{ color: item.isOverdue ? '#DC2626' : 'var(--text-main, #0F172A)' }}>{item.dueDate}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted, #64748B)', display: 'block', fontSize: '12px', fontWeight: '700' }}>MAX MARKS</span>
                    <strong style={{ color: 'var(--text-main, #0F172A)' }}>{item.maxMarks} ({item.weightage})</strong>
                  </div>
                </div>

                {item.status === 'graded' && (
                  <div style={{ background: 'rgba(16, 185, 129, 0.06)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '10px 12px', borderRadius: '8px', marginBottom: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-success-fg)' }}>Awarded Score:</span>
                      <strong style={{ fontSize: '13px', color: 'var(--c-success-fg)', fontWeight: '700' }}>{item.score}</strong>
                    </div>
                    {item.feedback && (
                      <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '4px', fontStyle: 'italic' }}>
                        "{item.feedback}"
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setSelectedAssessmentModal(item)}
                  className="btn btn-outline"
                  style={{ flex: 1, fontSize: '12px', fontWeight: '700', padding: '8px 12px', borderRadius: '8px' }}
                >
                  View Details
                </button>
                {item.canMarkDone ? (
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={markingDone === item.id}
                    onClick={() => markSelfStudyDone(item)}
                    style={{ flex: 1, fontSize: '12px', fontWeight: '700', padding: '8px 12px', borderRadius: '8px' }}
                    data-testid={`mark-done-${item.id}`}
                  >
                    <i className="fa-solid fa-check me-1"></i>{markingDone === item.id ? 'Saving…' : 'Mark as done'}
                  </button>
                ) : (
                  <Link
                    to={item.actionLink}
                    className="btn btn-primary"
                    style={{ flex: 1, fontSize: '12px', fontWeight: '700', padding: '8px 12px', borderRadius: '8px', textAlign: 'center', textDecoration: 'none' }}
                  >
                    {item.actionText}
                  </Link>
                )}
              </div>
              {item.isGroup && item.peerRatingEnabled && item.group && item.hasSubmission && (
                <button type="button" className="btn btn-outline" onClick={() => setRatingFor(item)} style={{ marginTop: '8px', fontSize: '12px', fontWeight: '700', padding: '7px 12px', borderRadius: '8px' }} data-testid={`rate-peers-${item.id}`}>
                  <i className="fa-solid fa-star-half-stroke me-1"></i> Rate group members
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {ratingFor && (
        <div onClick={() => setRatingFor(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface, #FFFFFF)', borderRadius: '16px', maxWidth: '560px', width: '100%', padding: '22px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>Rate your group: {ratingFor.title}</h3>
              <button type="button" onClick={() => setRatingFor(null)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }} aria-label="Close">&times;</button>
            </div>
            <PeerRatingForm assessmentId={ratingFor.id} onDone={() => setRatingFor(null)} />
          </div>
        </div>
      )}

      {/* Details Modal */}
      {selectedAssessmentModal && (
        <div
          onClick={() => setSelectedAssessmentModal(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--surface, #FFFFFF)',
              borderRadius: '16px',
              maxWidth: '520px',
              width: '100%',
              padding: '18px',
              border: '1px solid var(--border, var(--c-border))',
              position: 'relative'
            }}
          >
            <button
              onClick={() => setSelectedAssessmentModal(null)}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                border: 'none',
                background: 'var(--bg-canvas, #F8FAFC)',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted, #64748B)'
              }}
            >
              <i className="fa-solid fa-xmark"></i>
            </button>

            <span
              style={{
                background: 'rgba(79, 70, 229, 0.1)',
                color: 'var(--primary, #4F46E5)',
                fontSize: '12px',
                fontWeight: '700',
                padding: '3px 9px',
                borderRadius: '6px'
              }}
            >
              {selectedAssessmentModal.courseCode}
            </span>

            <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)', margin: '10px 0 4px' }}>
              {selectedAssessmentModal.title}
            </h3>
            <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748B)', marginBottom: '16px' }}>
              {selectedAssessmentModal.subject}
            </div>

            <div style={{ background: 'var(--bg-canvas, #F8FAFC)', padding: '14px', borderRadius: '10px', marginBottom: '16px', fontSize: '12.5px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', display: 'block' }}>DEADLINE</span>
                  <strong>{selectedAssessmentModal.dueDate}</strong>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', display: 'block' }}>MAXIMUM MARKS</span>
                  <strong>{selectedAssessmentModal.maxMarks}</strong>
                </div>
              </div>
            </div>

            {selectedAssessmentModal.status === 'graded' && (
              <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '14px', borderRadius: '10px', border: '1px solid rgba(16, 185, 129, 0.25)', marginBottom: '16px' }}>
                <div style={{ fontWeight: '700', color: 'var(--c-success-fg)', fontSize: '13px', marginBottom: '4px' }}>
                  Faculty Evaluation Feedback:
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--c-success-fg)' }}>
                  {selectedAssessmentModal.feedback}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setSelectedAssessmentModal(null)}
                className="btn btn-outline"
                style={{ fontSize: '12.5px', fontWeight: '700', padding: '8px 16px', borderRadius: '8px' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default LmsAssignmentsIndex;

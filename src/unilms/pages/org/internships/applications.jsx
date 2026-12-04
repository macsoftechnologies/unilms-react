import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';
import placementsService from '../../../services/placements.service';
import staffService from '../../../services/staff.service';
import filesService from '../../../services/files.service';

// Internship applications and interns.
// TPO: select / reject, record acceptance, assign a faculty mentor, issue a company-supervisor link,
//      review milestones and mark the internship complete.
// Faculty mentor: the server returns only their own mentees; they review milestone submissions.

const STATUS_STYLE = {
  Applied: { bg: '#FEF3C7', fg: '#B45309' },
  Selected: { bg: '#DBEAFE', fg: '#1D4ED8' },
  Accepted: { bg: '#D1FAE5', fg: '#047857' },
  Completed: { bg: '#EDE9FE', fg: '#6D28D9' },
  Rejected: { bg: '#FEE2E2', fg: '#B91C1C' },
  Declined: { bg: '#F1F5F9', fg: '#475569' },
};

const errMsg = (e, fallback) => e?.response?.data?.message || e?.message || fallback;

const OrgInternshipsApplications = ({ initialStatus = 'All', title }) => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const role = (() => {
    try {
      const u = JSON.parse(localStorage.getItem('unilms_user') || 'null');
      return String(u?.role || localStorage.getItem('org_user_role') || '').toLowerCase();
    } catch {
      return String(localStorage.getItem('org_user_role') || '').toLowerCase();
    }
  })();
  const isMentorView = role === 'faculty';

  const [loading, setLoading] = useState(true);
  const [apps, setApps] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [postingFilter, setPostingFilter] = useState('All');
  const [expandedId, setExpandedId] = useState(null);
  const [reviewDraft, setReviewDraft] = useState({});
  const [supervisorLink, setSupervisorLink] = useState(null);
  const [viewingApp, setViewingApp] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4500);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [list, staff] = await Promise.all([
        placementsService.getInternshipApplications(),
        isMentorView ? Promise.resolve([]) : placementsService.getInternshipMentors().catch(() => []),
      ]);
      setApps(Array.isArray(list) ? list : []);
      const staffList = Array.isArray(staff) ? staff : staff?.data || [];
      setMentors(
        staffList.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName || ''}`.trim(), dept: s.department?.code || '' })),
      );
    } catch (e) {
      setApps([]);
      showToast(errMsg(e, 'Could not load internship applications.'), 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const postings = useMemo(() => {
    const m = new Map();
    apps.forEach((a) => a.posting && m.set(a.posting.id, `${a.posting.companyName} — ${a.posting.roleTitle}`));
    return Array.from(m.entries());
  }, [apps]);

  const rows = useMemo(
    () =>
      apps.map((a) => {
        const milestones = a.posting?.milestones || [];
        const subs = a.submissions || [];
        const reviewed = subs.filter((s) => s.status === 'Reviewed');
        const weightTotal = milestones.reduce((t, m) => t + (m.weight || 0), 0) || 1;
        const weighted = reviewed.reduce((t, s) => t + (Number(s.score) || 0) * ((s.milestone?.weight || 0) / weightTotal), 0);
        return {
          ...a,
          student_name: `${a.student?.firstName || ''} ${a.student?.lastName || ''}`.trim(),
          roll_no: a.student?.rollNumber || '',
          program: a.student?.program?.name || '',
          company: a.posting?.companyName || '',
          roleTitle: a.posting?.roleTitle || '',
          mentor_name: a.mentor ? `${a.mentor.firstName} ${a.mentor.lastName || ''}`.trim() : '',
          milestones,
          subs,
          reviewedCount: reviewed.length,
          weightedScore: reviewed.length ? Math.round(weighted) : null,
        };
      }),
    [apps],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return rows.filter(
      (r) =>
        (!q || r.student_name.toLowerCase().includes(q) || r.roll_no.toLowerCase().includes(q) || r.company.toLowerCase().includes(q)) &&
        (statusFilter === 'All' || r.status === statusFilter) &&
        (postingFilter === 'All' || r.postingId === postingFilter),
    );
  }, [rows, searchQuery, statusFilter, postingFilter]);

  const { currentPage, setCurrentPage, pageSize, setPageSize, paginatedItems, totalItems } = useTablePagination(filtered, 10);

  const changeStatus = async (r, status) => {
    const ok = await confirm({
      title: `Mark as ${status}?`,
      message:
        status === 'Selected'
          ? `Select ${r.student_name} for ${r.company}? This takes one of the posting's seats and notifies the student.`
          : status === 'Completed'
          ? `Mark ${r.student_name}'s internship at ${r.company} as completed?`
          : `Change ${r.student_name}'s application to "${status}"? The student is notified.`,
      confirmText: `Yes, ${status}`,
      variant: status === 'Rejected' ? 'danger' : 'primary',
    });
    if (!ok) return;
    try {
      await placementsService.updateInternshipApplication(r.id, { status });
      showToast(`Application marked ${status}.`);
      await load();
    } catch (e) {
      showToast(errMsg(e, 'Could not update the application.'), 'err');
    }
  };

  const assignMentor = async (r, mentorStaffId) => {
    try {
      await placementsService.updateInternshipApplication(r.id, { mentorStaffId: mentorStaffId || null });
      showToast(mentorStaffId ? 'Faculty mentor assigned.' : 'Mentor removed.');
      await load();
    } catch (e) {
      showToast(errMsg(e, 'Could not assign the mentor.'), 'err');
    }
  };

  const issueSupervisorLink = async (r) => {
    const name = window.prompt(`Company supervisor's name for ${r.student_name}:`);
    if (name === null) return;
    const email = window.prompt("Supervisor's email (optional):") || '';
    try {
      const res = await placementsService.createSupervisorLink(r.id, { supervisorName: name.trim(), supervisorEmail: email.trim(), expiresInDays: 30 });
      const url = `${window.location.origin}${res.portalPath}`;
      setSupervisorLink({ student: r.student_name, url, expiresAt: res.expiresAt });
      await load();
    } catch (e) {
      showToast(errMsg(e, 'Could not create the supervisor link.'), 'err');
    }
  };

  const revokeLink = async (tokenId) => {
    const ok = await confirm({ title: 'Revoke supervisor link?', message: 'The supervisor will no longer be able to score milestones with this link.', confirmText: 'Revoke', variant: 'danger' });
    if (!ok) return;
    try {
      await placementsService.revokeSupervisorLink(tokenId);
      showToast('Supervisor link revoked.');
      await load();
    } catch (e) {
      showToast(errMsg(e, 'Could not revoke the link.'), 'err');
    }
  };

  const submitReview = async (sub) => {
    const d = reviewDraft[sub.id] || {};
    const score = Number(d.score);
    if (d.score === undefined || d.score === '' || !Number.isFinite(score) || score < 0 || score > 100) {
      showToast('Enter a score between 0 and 100.', 'err');
      return;
    }
    try {
      await placementsService.reviewInternshipSubmission(sub.id, { score, feedback: d.feedback || '' });
      showToast('Milestone reviewed. The student has been notified.');
      setReviewDraft((prev) => ({ ...prev, [sub.id]: undefined }));
      await load();
    } catch (e) {
      showToast(errMsg(e, 'Could not save the review.'), 'err');
    }
  };

  const input = { height: '36px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '13px' };
  const smallBtn = { padding: '5px 10px', fontSize: '12px', borderRadius: '6px', fontWeight: 700 };

  return (
    <div className="container-fluid p-0">
      <ConfirmDialog />

      {toast && (
        <div
          style={{
            background: toast.kind === 'err' ? '#FEF2F2' : '#ECFDF5',
            color: toast.kind === 'err' ? '#B91C1C' : '#047857',
            border: `1px solid ${toast.kind === 'err' ? '#FECACA' : '#A7F3D0'}`,
            padding: '12px 16px',
            borderRadius: '10px',
            marginBottom: '16px',
            fontWeight: 600,
            fontSize: '13px',
          }}
        >
          {toast.msg}
        </div>
      )}

      {supervisorLink && (
        <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', padding: '14px 16px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px' }}>
          <div style={{ fontWeight: 700, marginBottom: '6px' }}>Supervisor link for {supervisorLink.student} (valid until {String(supervisorLink.expiresAt).slice(0, 10)})</div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <code style={{ background: '#fff', padding: '6px 8px', borderRadius: '6px', wordBreak: 'break-all', flex: 1 }}>{supervisorLink.url}</code>
            <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => navigator.clipboard?.writeText(supervisorLink.url).then(() => showToast('Link copied.'))}>
              Copy
            </button>
            <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => setSupervisorLink(null)}>
              Close
            </button>
          </div>
          <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '6px' }}>This link is shown only once. Share it with the supervisor yourself.</div>
        </div>
      )}

      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color, #E2E8F0)',
          borderRadius: '16px',
          padding: '20px 24px',
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>
            {title || (isMentorView ? 'My Internship Mentees' : 'Internship Applications & Interns')}
          </h2>
          <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: '13px' }}>
            {isMentorView
              ? 'Students assigned to you as faculty mentor. Review their milestone submissions.'
              : 'Select applicants, assign faculty mentors, share supervisor links and certify completion.'}
          </p>
        </div>
        {!isMentorView && (
          <Link to="/unilms/org/internships" className="btn btn-outline" style={{ fontWeight: 700, padding: '9px 16px', borderRadius: '10px', textDecoration: 'none' }}>
            <i className="fa-solid fa-briefcase me-1"></i> Postings
          </Link>
        )}
      </div>

      <div className="card" style={{ borderRadius: '14px', border: '1px solid #e2e8f0', background: '#fff', overflow: 'hidden' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', padding: '14px 18px', borderBottom: '1px solid #f1f5f9' }}>
          <input type="text" placeholder="Search student, roll no or company…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ ...input, width: '280px', maxWidth: '100%' }} />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ ...input, width: '170px' }}>
            {['All', 'Applied', 'Selected', 'Accepted', 'Completed', 'Rejected', 'Declined'].map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All statuses' : s}
              </option>
            ))}
          </select>
          <select value={postingFilter} onChange={(e) => setPostingFilter(e.target.value)} style={{ ...input, width: '260px' }}>
            <option value="All">All postings</option>
            {postings.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="table-responsive" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: '980px', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', color: '#64748b', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Student</th>
                <th style={{ padding: '10px 14px' }}>Internship</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
                <th style={{ padding: '10px 14px' }}>Faculty mentor</th>
                <th style={{ padding: '10px 14px' }}>Milestones</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={5} />
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                    {isMentorView ? 'No students are assigned to you as mentor yet.' : 'No internship applications match these filters.'}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((r) => {
                  const st = STATUS_STYLE[r.status] || STATUS_STYLE.Declined;
                  const open = expandedId === r.id;
                  return (
                    <React.Fragment key={r.id}>
                      <tr style={{ borderTop: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 700 }}>{r.student_name}</div>
                          <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                            {r.roll_no}
                            {r.program ? ` · ${r.program}` : ''}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 600 }}>{r.company}</div>
                          <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                            {r.roleTitle} · applied {String(r.createdAt || '').slice(0, 10)}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span style={{ background: st.bg, color: st.fg, padding: '3px 9px', borderRadius: '6px', fontWeight: 700, fontSize: '12px' }}>{r.status}</span>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          {isMentorView || !['Selected', 'Accepted'].includes(r.status) ? (
                            r.mentor_name || <span style={{ color: '#94a3b8' }}>Not assigned</span>
                          ) : (
                            <select value={r.mentorStaffId || ''} onChange={(e) => assignMentor(r, e.target.value)} style={{ ...input, width: '190px' }}>
                              <option value="">Not assigned</option>
                              {mentors.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}
                                  {m.dept ? ` (${m.dept})` : ''}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          {r.milestones.length ? (
                            <>
                              <div style={{ fontWeight: 600 }}>
                                {r.reviewedCount}/{r.milestones.length} reviewed
                              </div>
                              <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                                {r.weightedScore !== null ? `Weighted score ${r.weightedScore}/100` : `${r.subs.length} submitted`}
                              </div>
                            </>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>No milestones</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ ...smallBtn, color: '#4F46E5', borderColor: '#C7D2FE' }}
                              onClick={() => setViewingApp(r)}
                            >
                              <i className="fa-solid fa-eye me-1"></i> View
                            </button>
                            {!isMentorView && r.status === 'Applied' && (
                              <>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: '#1D4ED8' }} onClick={() => changeStatus(r, 'Selected')}>
                                  Select
                                </button>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: '#B91C1C' }} onClick={() => changeStatus(r, 'Rejected')}>
                                  Reject
                                </button>
                              </>
                            )}
                            {!isMentorView && r.status === 'Selected' && (
                              <>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: '#047857' }} onClick={() => changeStatus(r, 'Accepted')} title="Record the student's acceptance">
                                  Accepted
                                </button>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: '#B91C1C' }} onClick={() => changeStatus(r, 'Rejected')}>
                                  Reject
                                </button>
                              </>
                            )}
                            {!isMentorView && r.status === 'Accepted' && (
                              <>
                                <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => issueSupervisorLink(r)} title="Create a link the company supervisor uses to score milestones">
                                  Supervisor link
                                </button>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: '#6D28D9' }} onClick={() => changeStatus(r, 'Completed')}>
                                  Mark completed
                                </button>
                              </>
                            )}
                            {r.milestones.length > 0 && (
                              <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => setExpandedId(open ? null : r.id)}>
                                {open ? 'Hide' : 'Milestones'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan="6" style={{ background: '#f8fafc', padding: '14px 18px' }}>
                            {(r.supervisorTokens || []).length > 0 && !isMentorView && (
                              <div style={{ fontSize: '12px', marginBottom: '10px' }}>
                                <strong>Active supervisor links:</strong>{' '}
                                {r.supervisorTokens.map((t) => (
                                  <span key={t.id} style={{ marginRight: '12px' }}>
                                    {t.supervisorName || 'Supervisor'} (until {String(t.expiresAt).slice(0, 10)}){' '}
                                    <button type="button" className="btn btn-link" style={{ padding: 0, fontSize: '12px', color: '#B91C1C' }} onClick={() => revokeLink(t.id)}>
                                      revoke
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                            {r.milestones.map((m) => {
                              const sub = r.subs.find((s) => s.milestoneId === m.id);
                              const d = sub ? reviewDraft[sub.id] || {} : {};
                              return (
                                <div key={m.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', marginBottom: '8px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                                    <div>
                                      <div style={{ fontWeight: 700 }}>
                                        {m.order}. {m.title} <span style={{ fontWeight: 500, color: '#64748b' }}>· weight {m.weight}%</span>
                                      </div>
                                      <div style={{ fontSize: '11.5px', color: '#64748b' }}>{m.dueDate ? `Due ${String(m.dueDate).slice(0, 10)}` : 'No due date'}</div>
                                    </div>
                                    <div style={{ fontSize: '12px', fontWeight: 700, color: !sub ? '#94a3b8' : sub.status === 'Reviewed' ? '#047857' : '#B45309' }}>
                                      {!sub ? 'Not submitted' : sub.status === 'Reviewed' ? `Reviewed · ${sub.score}/100${sub.reviewedBySupervisor ? ' (supervisor)' : ''}` : 'Submitted — awaiting review'}
                                    </div>
                                  </div>
                                  {sub && (
                                    <div style={{ marginTop: '8px', fontSize: '12.5px' }}>
                                      {sub.note && <div style={{ marginBottom: '6px' }}>“{sub.note}”</div>}
                                      {sub.file && (
                                        <button type="button" className="btn btn-link" style={{ padding: 0, fontSize: '12.5px' }} onClick={() => filesService.downloadFile(sub.file.id, sub.file.originalName)}>
                                          <i className="fa-solid fa-paperclip me-1"></i> {sub.file.originalName}
                                        </button>
                                      )}
                                      {sub.feedback && <div style={{ color: '#475569', marginTop: '4px' }}>Feedback: {sub.feedback}</div>}
                                      {sub.status !== 'Reviewed' && (
                                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                                          <input
                                            type="number"
                                            min="0"
                                            max="100"
                                            placeholder="Score /100"
                                            value={d.score ?? ''}
                                            onChange={(e) => setReviewDraft((p) => ({ ...p, [sub.id]: { ...d, score: e.target.value } }))}
                                            style={{ ...input, width: '110px' }}
                                          />
                                          <input
                                            type="text"
                                            placeholder="Feedback for the student"
                                            value={d.feedback ?? ''}
                                            onChange={(e) => setReviewDraft((p) => ({ ...p, [sub.id]: { ...d, feedback: e.target.value } }))}
                                            style={{ ...input, flex: 1, minWidth: '200px' }}
                                          />
                                          <button type="button" className="btn btn-primary" style={{ ...smallBtn, background: '#7C3AED', color: '#fff', border: 'none' }} onClick={() => submitReview(sub)}>
                                            Save review
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <TablePagination currentPage={currentPage} totalItems={totalItems} pageSize={pageSize} onPageChange={setCurrentPage} onPageSizeChange={setPageSize} itemName="applications" />
      </div>

      {viewingApp && (
        <div
          onClick={() => setViewingApp(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '520px', background: '#fff', borderRadius: '14px', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Student Application Details</h3>
              <button type="button" onClick={() => setViewingApp(null)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }}>&times;</button>
            </div>
            <div style={{ display: 'grid', gap: '10px', fontSize: '13px', color: '#334155' }}>
              <div><strong>Student:</strong> {viewingApp.student_name} ({viewingApp.roll})</div>
              <div><strong>Program / Batch:</strong> {viewingApp.student?.program?.name || '—'}{viewingApp.student?.cohort?.name ? ` • ${viewingApp.student.cohort.name}` : ''}{viewingApp.student?.section?.name ? ` (${viewingApp.student.section.name})` : ''}</div>
              <div><strong>Contact:</strong> {viewingApp.student?.email || '—'}{viewingApp.student?.phone ? ` • ${viewingApp.student.phone}` : ''}</div>
              <div><strong>Internship:</strong> {viewingApp.roleTitle} at {viewingApp.company}</div>
              <div><strong>Status:</strong> {viewingApp.status} • Applied {viewingApp.createdAt ? new Date(viewingApp.createdAt).toLocaleDateString('en-GB') : '—'}</div>
              <div>
                <strong>Cover Note / Remarks:</strong>
                <div style={{ marginTop: '4px', padding: '10px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  {viewingApp.remarks || 'No cover note provided.'}
                </div>
              </div>
              <div>
                <strong>Submitted Resume PDF:</strong>{' '}
                {viewingApp.resumeFile?.id ? (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ ...smallBtn, color: '#4F46E5', marginLeft: '6px' }}
                    onClick={() => filesService.downloadFile(viewingApp.resumeFile.id, viewingApp.resumeFile.originalName || 'resume.pdf')}
                  >
                    <i className="fa-solid fa-file-pdf me-1"></i>
                    {viewingApp.resumeFile.originalName || 'Download Resume PDF'}
                  </button>
                ) : (
                  <span style={{ color: '#94a3b8' }}>No PDF uploaded</span>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setViewingApp(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgInternshipsApplications;

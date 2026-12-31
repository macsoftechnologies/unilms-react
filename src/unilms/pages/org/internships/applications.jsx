import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog } from '../../../components';
import usePagedList from '../../../hooks/usePagedList';
import placementsService from '../../../services/placements.service';
import staffService from '../../../services/staff.service';
import filesService from '../../../services/files.service';
import { appUrl } from '../../../utils/appUrl';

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

  const [loadingLookups, setLoadingLookups] = useState(true);
  const [mentors, setMentors] = useState([]);
  const [allPostings, setAllPostings] = useState([]);

  const {
    items: apps,
    total: totalItems,
    page: currentPage,
    pageSize,
    counts: serverCounts,
    loading: listLoading,
    isTruncated,
    search,
    filters,
    setSearch,
    setFilter,
    setPage: setCurrentPage,
    setPageSize,
    resetFilters,
    refresh: refreshApps,
  } = usePagedList(
    (params) => placementsService.getInternshipApplications(params),
    {
      initialFilters: initialStatus && initialStatus !== 'All' ? { status: initialStatus } : {},
      defaultPageSize: 10,
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    }
  );

  const statusFilter = filters.status || 'All';
  const postingFilter = filters.postingId || 'All';
  const needsActionOnly = filters.needsAction === 'true';
  const loading = loadingLookups || listLoading;

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const handleExport = async (format) => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/placements/internships/applications/export', {
        format,
        search: search || undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
        postingId: postingFilter !== 'All' ? postingFilter : undefined,
      }, `internship-applications.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
    } catch (err) {
      showToast(errMsg(err, 'Export failed.'), 'err');
    } finally {
      setExporting(false);
    }
  };
  const [expandedId, setExpandedId] = useState(null);
  const [reviewDraft, setReviewDraft] = useState({});
  const [editingReviewSubId, setEditingReviewSubId] = useState(null);
  const [selectModalRow, setSelectModalRow] = useState(null);
  const [offerFileId, setOfferFileId] = useState('');
  const [offerFileName, setOfferFileName] = useState('');
  const [offerUploading, setOfferUploading] = useState(false);
  const [offerUploadError, setOfferUploadError] = useState('');
  const [vivaForm, setVivaForm] = useState({ reportScore: '', vivaScore: '', creditsEarned: '' });
  const [supervisorLink, setSupervisorLink] = useState(null);
  const [supModalRow, setSupModalRow] = useState(null);
  const [supForm, setSupForm] = useState({ name: '', email: '', expiresInDays: 30 });
  const [rejectModalRow, setRejectModalRow] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [viewingApp, setViewingApp] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4500);
  };

  const load = async () => {
    setLoadingLookups(true);
    try {
      const [staff, postingsList] = await Promise.all([
        isMentorView ? Promise.resolve([]) : placementsService.getInternshipMentors().catch(() => []),
        placementsService.getInternships().catch(() => []),
      ]);
      const staffList = Array.isArray(staff) ? staff : staff?.data || [];
      setMentors(
        staffList.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName || ''}`.trim(), dept: s.department?.code || '' })),
      );
      setAllPostings(Array.isArray(postingsList) ? postingsList : (postingsList?.items || []));
      await refreshApps();
    } catch (e) {
      showToast(errMsg(e, 'Could not load internship applications.'), 'err');
    } finally {
      setLoadingLookups(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const postings = useMemo(() => {
    const m = new Map();
    allPostings.forEach((p) => m.set(p.id, `${p.companyName} — ${p.roleTitle}`));
    apps.forEach((a) => a.posting && !m.has(a.posting.id) && m.set(a.posting.id, `${a.posting.companyName} — ${a.posting.roleTitle}`));
    return Array.from(m.entries());
  }, [allPostings, apps]);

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

  const statusCounts = useMemo(() => ({
    All: serverCounts?.all ?? totalItems,
    Applied: serverCounts?.Applied ?? 0,
    Selected: serverCounts?.Selected ?? 0,
    Accepted: serverCounts?.Accepted ?? 0,
    Completed: serverCounts?.Completed ?? 0,
    Rejected: serverCounts?.Rejected ?? 0,
    Declined: serverCounts?.Declined ?? 0,
    NeedsAction: serverCounts?.NeedsAction ?? 0,
  }), [serverCounts, totalItems]);

  const paginatedItems = rows;

  const changeStatus = async (r, status) => {
    if (status === 'Rejected') {
      setRejectModalRow(r);
      setRejectReason('');
      return;
    }
    if (status === 'Selected') {
      setSelectModalRow(r);
      setOfferFileId(r.offerLetterFileId || '');
      setOfferFileName(r.offerLetterFile?.originalName || '');
      setOfferUploadError('');
      return;
    }
    const ok = await confirm({
      title: `Mark as ${status}?`,
      message:
        status === 'Selected'
          ? `Select ${r.student_name} for ${r.company}? This takes one of the posting's seats and notifies the student.`
          : status === 'Completed'
          ? `Mark ${r.student_name}'s internship at ${r.company} as completed and issue their completion certificate?`
          : `Change ${r.student_name}'s application to "${status}"? The student is notified.`,
      confirmText: `Yes, ${status}`,
      variant: 'primary',
    });
    if (!ok) return;
    try {
      if (status === 'Completed') {
        const res = await placementsService.completeInternship(r.id);
        showToast(`Internship marked Completed! Certificate #${res?.certificateNumber || 'Issued'}.`);
      } else {
        await placementsService.updateInternshipApplication(r.id, { status });
        showToast(`Application marked ${status}.`);
      }
      await load();
    } catch (e) {
      showToast(errMsg(e, 'Could not update the application.'), 'err');
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModalRow) return;
    if (!rejectReason.trim()) {
      showToast('Please enter a reason for rejection.', 'err');
      return;
    }
    try {
      await placementsService.updateInternshipApplication(rejectModalRow.id, {
        status: 'Rejected',
        rejectionReason: rejectReason.trim(),
        remarks: rejectReason.trim(),
      });
      setRejectModalRow(null);
      setRejectReason('');
      showToast('Application rejected and student notified.');
      await load();
    } catch (err) {
      showToast(errMsg(err, 'Could not reject application.'), 'err');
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

  const issueSupervisorLink = (r) => {
    setSupModalRow(r);
    setSupForm({ name: '', email: '', expiresInDays: 30 });
  };

  const handleCreateSupervisorLink = async (e) => {
    e.preventDefault();
    if (!supModalRow || !supForm.name.trim()) {
      showToast('Supervisor name is required.', 'err');
      return;
    }
    try {
      const res = await placementsService.createSupervisorLink(supModalRow.id, {
        supervisorName: supForm.name.trim(),
        supervisorEmail: supForm.email.trim(),
        expiresInDays: Number(supForm.expiresInDays || 30),
      });
      const url = appUrl(res.portalPath);
      setSupervisorLink({ student: supModalRow.student_name, url, expiresAt: res.expiresAt });
      setSupModalRow(null);
      await load();
    } catch (err) {
      showToast(errMsg(err, 'Could not create the supervisor link.'), 'err');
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

  const submitReview = async (sub, decision = 'Approved') => {
    const d = reviewDraft[sub.id] || {};
    const isRevision = decision === 'Revision Requested';
    const rawScore = d.score !== undefined ? d.score : (sub.mentorScore ?? '');
    const score = rawScore !== '' ? Number(rawScore) : undefined;
    const feedbackText = (d.feedback !== undefined ? d.feedback : (sub.mentorFeedback || sub.feedback || '')).trim();

    if (!isRevision && (rawScore === '' || rawScore === undefined || !Number.isFinite(score) || score < 0 || score > 100)) {
      showToast('Enter a score between 0 and 100.', 'err');
      return;
    }
    if (isRevision && !feedbackText) {
      showToast('Enter feedback explaining why a revision is requested.', 'err');
      return;
    }
    try {
      await placementsService.reviewInternshipSubmission(sub.id, {
        ...(score !== undefined && Number.isFinite(score) ? { score } : {}),
        feedback: feedbackText,
        decision,
      });
      showToast(isRevision ? 'Revision requested from student.' : 'Milestone reviewed. The student has been notified.');
      setReviewDraft((prev) => ({ ...prev, [sub.id]: undefined }));
      setEditingReviewSubId(null);
      await load();
    } catch (e) {
      showToast(errMsg(e, 'Could not save the review.'), 'err');
    }
  };

  const handleConfirmSelectWithOffer = async (e) => {
    e.preventDefault();
    if (!selectModalRow) return;
    try {
      await placementsService.updateInternshipApplication(selectModalRow.id, {
        status: 'Selected',
        ...(offerFileId ? { offerLetterFileId: offerFileId } : {}),
      });
      showToast(`${selectModalRow.student_name} selected for ${selectModalRow.company}.`);
      setSelectModalRow(null);
      await load();
    } catch (err) {
      showToast(errMsg(err, 'Could not select applicant.'), 'err');
    }
  };

  const handleSaveFinalViva = async (e) => {
    e.preventDefault();
    if (!viewingApp) return;
    try {
      const updated = await placementsService.gradeFinalInternship(viewingApp.id, {
        ...(vivaForm.reportScore !== '' ? { reportScore: Number(vivaForm.reportScore) } : {}),
        ...(vivaForm.vivaScore !== '' ? { vivaScore: Number(vivaForm.vivaScore) } : {}),
        ...(vivaForm.creditsEarned !== '' ? { creditsEarned: Number(vivaForm.creditsEarned) } : {}),
      });
      showToast('Final report, viva scores & credits saved.');
      setViewingApp((prev) => (prev ? { ...prev, ...updated } : prev));
      await load();
    } catch (err) {
      showToast(errMsg(err, 'Could not save viva & credits.'), 'err');
    }
  };

  const input = { height: '36px', borderRadius: '8px', border: '1px solid var(--c-border)', padding: '0 10px', fontSize: '13px' };
  const smallBtn = { padding: '5px 10px', fontSize: '12px', borderRadius: '6px', fontWeight: 700 };

  return (
    <div className="container-fluid p-0">
      <ConfirmDialog />

      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '24px',
            zIndex: 99999,
            background: toast.kind === 'err' ? '#FEF2F2' : '#ECFDF5',
            color: toast.kind === 'err' ? '#B91C1C' : '#047857',
            border: `1px solid ${toast.kind === 'err' ? '#FECACA' : '#A7F3D0'}`,
            padding: '12px 18px',
            borderRadius: '10px',
            fontWeight: 700,
            fontSize: '13px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
          }}
        >
          {toast.msg}
        </div>
      )}

      {supervisorLink && (
        <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', padding: '14px 16px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px' }}>
          <div style={{ fontWeight: 700, marginBottom: '6px' }}>Supervisor link for {supervisorLink.student} (valid until {String(supervisorLink.expiresAt).slice(0, 10)})</div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <code style={{ background: 'var(--c-surface)', padding: '6px 8px', borderRadius: '6px', wordBreak: 'break-all', flex: 1 }}>{supervisorLink.url}</code>
            <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => navigator.clipboard?.writeText(supervisorLink.url).then(() => showToast('Link copied.'))}>
              Copy
            </button>
            <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => setSupervisorLink(null)}>
              Close
            </button>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--c-text)', marginTop: '6px' }}>This link is shown only once. Share it with the supervisor yourself.</div>
        </div>
      )}

      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color, var(--c-border))',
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
          <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>
            {title || (isMentorView ? 'My Internship Mentees' : 'Internship Applications & Interns')}
          </h2>
          <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>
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

      <div className="card" style={{ borderRadius: '14px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', overflow: 'hidden' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', padding: '12px 18px 0', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setFilter('needsAction', needsActionOnly ? '' : 'true')}
            style={{
              padding: '5px 11px',
              borderRadius: '999px',
              fontSize: '12px',
              fontWeight: 700,
              border: needsActionOnly ? '1px solid #D97706' : '1px solid #FDE68A',
              background: needsActionOnly ? '#FEF3C7' : '#FFFBEB',
              color: 'var(--c-warning-fg)',
              cursor: 'pointer',
            }}
          >
            Needs action ({statusCounts.NeedsAction})
          </button>
        </div>
        <div style={{ padding: '12px 18px', borderBottom: '1px solid #f1f5f9' }}>
          <ListFilters
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search student, roll no or company…"
            statusChips={['All', 'Applied', 'Selected', 'Accepted', 'Completed', 'Rejected', 'Declined'].map((s) => ({
              value: s,
              label: s === 'All' ? 'All' : s,
              count: statusCounts[s] ?? 0,
            }))}
            activeStatus={statusFilter}
            onStatusChange={(val) => {
              setFilter('needsAction', '');
              setFilter('status', val === 'All' ? '' : val);
            }}
            extraFilters={[
              {
                key: 'postingId',
                label: 'Posting',
                value: postingFilter,
                options: [
                  { value: 'All', label: 'All postings' },
                  ...postings.map(([id, label]) => ({ value: id, label })),
                ],
                onChange: (val) => setFilter('postingId', val === 'All' ? '' : val),
              },
            ]}
            onReset={resetFilters}
            onExport={handleExport}
            exporting={exporting}
            exportWarning={exportWarning}
            isTruncated={isTruncated}
            total={totalItems}
          />
        </div>

        <div className="table-responsive" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: '980px', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', textAlign: 'left' }}>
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
                  <td colSpan="6" style={{ padding: '30px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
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
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                            {r.roll_no}
                            {r.program ? ` · ${r.program}` : ''}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 600 }}>{r.company}</div>
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                            {r.roleTitle} · applied {String(r.createdAt || '').slice(0, 10)}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span style={{ background: st.bg, color: st.fg, padding: '3px 9px', borderRadius: '6px', fontWeight: 700, fontSize: '12px' }}>{r.status}</span>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          {isMentorView || !['Selected', 'Accepted'].includes(r.status) ? (
                            r.mentor_name || <span style={{ color: 'var(--c-text-muted)' }}>Not assigned</span>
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
                              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                                {r.weightedScore !== null ? `Weighted score ${r.weightedScore}/100` : `${r.subs.length} submitted`}
                              </div>
                            </>
                          ) : (
                            <span style={{ color: 'var(--c-text-muted)' }}>No milestones</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ ...smallBtn, color: 'var(--c-brand)', borderColor: '#C7D2FE' }}
                              onClick={() => {
                                setViewingApp(r);
                                setVivaForm({
                                  reportScore: r.reportScore ?? '',
                                  vivaScore: r.vivaScore ?? '',
                                  creditsEarned: r.creditsEarned ?? r.posting?.credits ?? 4,
                                });
                              }}
                            >
                              <i className="fa-solid fa-eye me-1"></i> View
                            </button>
                            {!isMentorView && r.status === 'Applied' && (
                              <>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: '#1D4ED8' }} onClick={() => changeStatus(r, 'Selected')}>
                                  Select
                                </button>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: 'var(--c-danger-fg)' }} onClick={() => changeStatus(r, 'Rejected')}>
                                  Reject
                                </button>
                              </>
                            )}
                            {!isMentorView && r.status === 'Selected' && (
                              <>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: 'var(--c-success-fg)' }} onClick={() => changeStatus(r, 'Accepted')} title="Record the student's acceptance on their behalf">
                                  Record acceptance
                                </button>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: 'var(--c-danger-fg)' }} onClick={() => changeStatus(r, 'Rejected')}>
                                  Reject
                                </button>
                              </>
                            )}
                            {!isMentorView && r.status === 'Accepted' && (
                              <>
                                <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => issueSupervisorLink(r)} title="Create a link the company supervisor uses to score milestones">
                                  Supervisor link
                                </button>
                                <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: 'var(--c-brand)' }} onClick={() => changeStatus(r, 'Completed')}>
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
                          <td colSpan="6" style={{ background: 'var(--c-surface-subtle)', padding: '14px 18px' }}>
                            {(r.supervisorTokens || []).length > 0 && !isMentorView && (
                              <div style={{ fontSize: '12px', marginBottom: '10px' }}>
                                <strong>Active supervisor links:</strong>{' '}
                                {r.supervisorTokens.map((t) => (
                                  <span key={t.id} style={{ marginRight: '12px' }}>
                                    {t.supervisorName || 'Supervisor'} (until {String(t.expiresAt).slice(0, 10)}){' '}
                                    <button type="button" className="btn btn-link" style={{ padding: 0, fontSize: '12px', color: 'var(--c-danger-fg)' }} onClick={() => revokeLink(t.id)}>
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
                                <div key={m.id} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '10px', padding: '10px 12px', marginBottom: '8px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                                    <div>
                                      <div style={{ fontWeight: 700 }}>
                                        {m.order}. {m.title} <span style={{ fontWeight: 500, color: 'var(--c-text-muted)' }}>· weight {m.weight}%</span>
                                      </div>
                                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{m.dueDate ? `Due ${String(m.dueDate).slice(0, 10)}` : 'No due date'}</div>
                                    </div>
                                    <div style={{ fontSize: '12px', fontWeight: 700, color: !sub ? '#94a3b8' : sub.status === 'Reviewed' ? '#047857' : sub.status === 'Revision Requested' ? '#DC2626' : '#B45309' }}>
                                      {!sub ? 'Not submitted' : sub.status === 'Reviewed' ? `Reviewed · ${sub.score}/100${sub.mentorScore !== null && sub.mentorScore !== undefined && sub.supervisorScore !== null && sub.supervisorScore !== undefined ? ` (Combined: ${sub.mentorScore} mentor / ${sub.supervisorScore} sup)` : sub.reviewedBySupervisor ? ' (supervisor)' : ''}` : sub.status === 'Revision Requested' ? 'Revision Requested — awaiting student resubmission' : 'Submitted — awaiting review'}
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
                                      {(sub.mentorFeedback || sub.feedback) && <div style={{ color: 'var(--c-text)', marginTop: '4px' }}>Mentor feedback: {sub.mentorFeedback || sub.feedback}</div>}
                                      {sub.supervisorFeedback && <div style={{ color: 'var(--c-brand)', marginTop: '2px' }}>Supervisor feedback: {sub.supervisorFeedback}</div>}
                                      {sub.status === 'Reviewed' && !sub.reviewedBySupervisor && editingReviewSubId !== sub.id && (
                                        <div style={{ marginTop: '6px' }}>
                                          <button
                                            type="button"
                                            className="btn btn-outline"
                                            style={{ ...smallBtn, fontSize: '12px' }}
                                            onClick={() => {
                                              setEditingReviewSubId(sub.id);
                                              setReviewDraft((p) => ({
                                                ...p,
                                                [sub.id]: { score: sub.mentorScore ?? sub.score ?? '', feedback: sub.mentorFeedback || sub.feedback || '' },
                                              }));
                                            }}
                                          >
                                            Edit review
                                          </button>
                                        </div>
                                      )}
                                      {(sub.status === 'Submitted' || editingReviewSubId === sub.id) && (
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
                                          <button type="button" className="btn btn-primary" style={{ ...smallBtn, background: 'var(--c-brand)', color: '#fff', border: 'none' }} onClick={() => submitReview(sub, 'Approved')}>
                                            Save review
                                          </button>
                                          <button type="button" className="btn btn-outline" style={{ ...smallBtn, color: 'var(--c-danger-fg)', borderColor: '#FECACA', background: 'var(--c-danger-bg)' }} onClick={() => submitReview(sub, 'Revision Requested')}>
                                            Request revision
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
            style={{ width: '100%', maxWidth: '520px', maxHeight: 'calc(100vh - 32px)', display: 'flex', flexDirection: 'column', background: 'var(--c-surface)', borderRadius: '14px', padding: '20px 22px', boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px solid var(--c-border)', paddingBottom: '10px', flexShrink: 0 }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Student Application Details</h3>
              <button type="button" onClick={() => setViewingApp(null)} style={{ background: 'none', border: 'none', fontSize: '15px', cursor: 'pointer' }}>&times;</button>
            </div>
            <div style={{ display: 'grid', gap: '10px', fontSize: '13px', color: 'var(--c-text)', overflowY: 'auto', minHeight: 0, paddingRight: '4px' }}>
              <div><strong>Student:</strong> {viewingApp.student_name} ({viewingApp.roll_no || viewingApp.student?.rollNumber || 'N/A'})</div>
              <div><strong>Program / Batch:</strong> {viewingApp.student?.program?.name || '—'}{viewingApp.student?.cohort?.name ? ` • ${viewingApp.student.cohort.name}` : ''}{viewingApp.student?.section?.name ? ` (${viewingApp.student.section.name})` : ''}</div>
              <div><strong>Contact:</strong> {viewingApp.student?.email || '—'}{viewingApp.student?.phone ? ` • ${viewingApp.student.phone}` : ''}</div>
              <div><strong>Internship:</strong> {viewingApp.roleTitle} at {viewingApp.company}</div>
              <div><strong>Status:</strong> {viewingApp.status} • Applied {viewingApp.createdAt ? new Date(viewingApp.createdAt).toLocaleDateString('en-GB') : '—'}{viewingApp.certificateNumber ? ` • Cert: ${viewingApp.certificateNumber}` : ''}</div>
              {(viewingApp.offerLetterFileId || viewingApp.joiningLetterFileId || viewingApp.finalReportFileId) && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {viewingApp.offerLetterFileId && (
                    <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => filesService.downloadFile(viewingApp.offerLetterFileId, 'offer-letter.pdf')}>
                      Offer Letter PDF
                    </button>
                  )}
                  {viewingApp.joiningLetterFileId && (
                    <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => filesService.downloadFile(viewingApp.joiningLetterFileId, 'joining-letter.pdf')}>
                      Joining Letter PDF
                    </button>
                  )}
                  {viewingApp.finalReportFileId && (
                    <button type="button" className="btn btn-outline" style={smallBtn} onClick={() => filesService.downloadFile(viewingApp.finalReportFileId, 'final-report.pdf')}>
                      Final Report PDF
                    </button>
                  )}
                </div>
              )}
              {(viewingApp.status === 'Accepted' || viewingApp.status === 'Completed') && (
                <form onSubmit={handleSaveFinalViva} style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '10px', padding: '10px 12px', display: 'grid', gap: '8px' }}>
                  <div style={{ fontWeight: 700, fontSize: '12px', color: 'var(--c-text)' }}>Viva, Report Grade &amp; Credits</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', marginBottom: '3px' }}>Report (/100)</label>
                      <input type="number" min="0" max="100" placeholder="Report /100" value={vivaForm.reportScore} onChange={(e) => setVivaForm((p) => ({ ...p, reportScore: e.target.value }))} style={{ ...input, width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', marginBottom: '3px' }}>Viva (/100)</label>
                      <input type="number" min="0" max="100" placeholder="Viva /100" value={vivaForm.vivaScore} onChange={(e) => setVivaForm((p) => ({ ...p, vivaScore: e.target.value }))} style={{ ...input, width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', marginBottom: '3px' }}>Credits</label>
                      <input type="number" min="0" max="20" step="0.5" placeholder="Credits" value={vivaForm.creditsEarned} onChange={(e) => setVivaForm((p) => ({ ...p, creditsEarned: e.target.value }))} style={{ ...input, width: '100%' }} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="submit" className="btn btn-primary" style={{ ...smallBtn, background: 'var(--c-brand)', color: '#fff', border: 'none' }}>Save Viva &amp; Credits</button>
                  </div>
                </form>
              )}
              <div>
                <strong>Cover Note / Remarks:</strong>
                <div style={{ marginTop: '4px', padding: '10px', background: 'var(--c-surface-subtle)', borderRadius: '8px', border: '1px solid var(--c-border)' }}>
                  {viewingApp.remarks || 'No cover note provided.'}
                </div>
              </div>
              <div>
                <strong>Submitted Resume PDF:</strong>{' '}
                {viewingApp.resumeFile?.id ? (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ ...smallBtn, color: 'var(--c-brand)', marginLeft: '6px' }}
                    onClick={() => filesService.downloadFile(viewingApp.resumeFile.id, viewingApp.resumeFile.originalName || 'resume.pdf')}
                  >
                    <i className="fa-solid fa-file-pdf me-1"></i>
                    {viewingApp.resumeFile.originalName || 'Download Resume PDF'}
                  </button>
                ) : (
                  <span style={{ color: 'var(--c-text-muted)' }}>No PDF uploaded</span>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px', paddingTop: '10px', borderTop: '1px solid var(--c-border)', flexShrink: 0 }}>
              <button type="button" className="btn btn-outline" onClick={() => setViewingApp(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {selectModalRow && (
        <div
          onClick={() => setSelectModalRow(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '460px', background: 'var(--c-surface)', borderRadius: '14px', padding: '22px' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 700 }}>Select Applicant &amp; Upload Offer Letter</h3>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--c-text-muted)' }}>
              Selecting <strong>{selectModalRow.student_name}</strong> for <strong>{selectModalRow.company}</strong>.
            </p>
            <form onSubmit={handleConfirmSelectWithOffer} style={{ display: 'grid', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Offer Letter PDF (Optional)</label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setOfferUploading(true);
                    setOfferUploadError('');
                    try {
                      const uploaded = await filesService.uploadFile(f, 'internship');
                      setOfferFileId(uploaded.id);
                      setOfferFileName(uploaded.originalName || f.name);
                      showToast('Offer letter uploaded.');
                    } catch (err) {
                      const msg = errMsg(err, 'Failed to upload offer letter.');
                      setOfferFileId('');
                      setOfferFileName('');
                      setOfferUploadError(msg);
                      showToast(msg, 'err');
                    } finally {
                      setOfferUploading(false);
                    }
                  }}
                />
                {offerFileName && <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '4px' }}>Attached: {offerFileName}</div>}
                {offerUploadError && <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', marginTop: '4px', fontWeight: 600 }}>{offerUploadError}</div>}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setSelectModalRow(null)}>Cancel</button>
                <button type="submit" disabled={offerUploading} className="btn btn-primary" style={{ background: '#1D4ED8', color: '#fff', border: 'none' }}>
                  {offerUploading ? 'Uploading...' : 'Confirm Selection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {supModalRow && (
        <div
          onClick={() => setSupModalRow(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '460px', background: 'var(--c-surface)', borderRadius: '14px', padding: '22px' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700 }}>Issue Industry Supervisor Link</h3>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--c-text-muted)' }}>
              For <strong>{supModalRow.student_name}</strong> ({supModalRow.company})
            </p>
            <form onSubmit={handleCreateSupervisorLink} style={{ display: 'grid', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Supervisor Full Name *</label>
                <input
                  type="text"
                  required
                  value={supForm.name}
                  onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                  placeholder="e.g. Rajesh Kumar"
                  style={{ ...input, width: '100%' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Supervisor Email</label>
                <input
                  type="email"
                  value={supForm.email}
                  onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                  placeholder="supervisor@company.com"
                  style={{ ...input, width: '100%' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Link Validity (Days)</label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={supForm.expiresInDays}
                  onChange={(e) => setSupForm({ ...supForm, expiresInDays: e.target.value })}
                  style={{ ...input, width: '100%' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setSupModalRow(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Generate Supervisor Link</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {rejectModalRow && (
        <div
          onClick={() => setRejectModalRow(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '460px', background: 'var(--c-surface)', borderRadius: '14px', padding: '22px' }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700, color: 'var(--c-danger-fg)' }}>Reject Internship Application</h3>
            <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--c-text-muted)' }}>
              Provide a clear reason for rejecting <strong>{rejectModalRow.student_name}</strong>:
            </p>
            <form onSubmit={handleConfirmReject} style={{ display: 'grid', gap: '12px' }}>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejection (visible to student)..."
                style={{ width: '100%', borderRadius: '8px', border: '1px solid var(--c-border)', padding: '8px 10px', fontSize: '13px' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setRejectModalRow(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ background: '#DC2626', borderColor: '#DC2626' }}>Reject Application</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgInternshipsApplications;

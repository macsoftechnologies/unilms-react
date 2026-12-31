import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog, IndianDateInput } from '../../components';
import { formatDate } from '../../utils/date';
import { facultyService } from '../../services/faculty.service';
import { filesService } from '../../services/files.service';
import { promptDialog } from '../../utils/notify';

const FacultyLeaves = () => {
  const storedRole = (localStorage.getItem('org_user_role') || '').toLowerCase();
  const isNonStaffAdmin = (storedRole === 'admin' || storedRole === 'campus_admin' || storedRole === 'super_admin')
    && !window.location.pathname.includes('/unilms/faculty');
  const { confirmAction, ConfirmModal } = useConfirmDialog();
  const [currPersona, setCurrPersona] = useState(() => localStorage.getItem('faculty_persona') || 'faculty');
  const [leaves, setLeaves] = useState([]);
  const [studentLeaves, setStudentLeaves] = useState([]);

  const [toastMsg, setToastMsg] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [leaveBalance, setLeaveBalance] = useState(null);
  const [applyForm, setApplyForm] = useState({
    leave_type: 'Casual Leave (CL)',
    start_date: '',
    end_date: '',
    reason: '',
  });

  useEffect(() => {
    const handlePersonaChange = () => {
      setCurrPersona(localStorage.getItem('faculty_persona') || 'faculty');
    };
    window.addEventListener('faculty_persona_changed', handlePersonaChange);
    return () => window.removeEventListener('faculty_persona_changed', handlePersonaChange);
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadLeaves = useCallback(async (isPolling = false) => {
    if (!isPolling) setLoading(true);
    try {
      if (currPersona === 'class_teacher') {
        const res = await facultyService.getStudentLeaves();
        const list = Array.isArray(res) ? res : (res?.data || []);
        setStudentLeaves(
          list.map((l) => {
            const fromStr = String(l.fromDate || '').slice(0, 10);
            const toStr = String(l.toDate || '').slice(0, 10);
            const days =
              fromStr && toStr
                ? Math.max(1, Math.round((new Date(toStr) - new Date(fromStr)) / 86400000) + 1)
                : 1;
            const stuName = l.student
              ? `${l.student.firstName || ''} ${l.student.lastName || ''}`.trim()
              : 'Student';
            const secLabel = [l.student?.cohort?.name, l.student?.section?.name ? `Section ${l.student.section.name}` : '']
              .filter(Boolean)
              .join(' • ');
            return {
              id: l.id,
              roll_no: l.student?.rollNumber || '—',
              student_name: stuName,
              section: secLabel || 'Not set',
              leave_type: l.sessions || 'FULL',
              start_date: fromStr,
              end_date: toStr,
              days,
              reason: l.reason,
              attachmentFileId: l.attachmentFileId || l.attachmentFile?.id || null,
              attachmentName: l.attachmentFile?.originalName || null,
              status: l.status || 'Pending',
              remarks: l.decisionNote || '',
            };
          })
        );
        return;
      }
      const params = currPersona === 'hod' ? { all: 'true' } : {};
      const res = await facultyService.getLeaves(params);
      const list = Array.isArray(res) ? res : (res?.data || []);
      setLeaves(list);
    } catch (e) {
      console.error('Failed to load leaves:', e);
      if (!isPolling) showToast(e?.response?.data?.message || 'Failed to load leaves.');
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, [currPersona]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves, currPersona]);

  // Leave types and yearly balance from HR → HR Settings → Leave Policies.
  const loadBalance = useCallback(async () => {
    // S9: an admin with no staff profile has no leave balance; skip the call instead of showing a 403.
    try {
      const u = JSON.parse(localStorage.getItem('unilms_user') || 'null');
      const isAdminUser = u && (u.is_org_admin || ['admin', 'campus_admin', 'super_admin'].includes(String(u.role || '').toLowerCase()));
      if (isAdminUser && !(u.staffId || u.staff_id || u.staffProfile?.id)) { setLeaveBalance(null); return; }
    } catch { /* fall through */ }
    try {
      const bal = await facultyService.getLeaveBalance();
      setLeaveBalance(bal && Array.isArray(bal.types) ? bal : null);
      if (bal?.enforced && bal.types.length > 0) {
        setApplyForm((f) => (bal.types.some((t) => t.leaveType === f.leave_type) || /loss of pay/i.test(f.leave_type) ? f : { ...f, leave_type: bal.types[0].leaveType }));
      }
    } catch {
      setLeaveBalance(null);
    }
  }, []);

  useEffect(() => {
    if (currPersona === 'faculty') loadBalance();
  }, [currPersona, loadBalance]);

  // 30s Background Sync Polling for faculty & hod
  useEffect(() => {
    if (currPersona === 'class_teacher') return;
    const timer = setInterval(() => {
      loadLeaves(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [loadLeaves, currPersona]);

  const handleApply = async (e) => {
    e.preventDefault();
    if (!applyForm.start_date || !applyForm.end_date || !applyForm.reason.trim()) {
      showToast('Please provide start date, end date, and reason.');
      return;
    }
    if (applyForm.start_date > applyForm.end_date) {
      showToast('End date cannot be earlier than start date.');
      return;
    }

    setSubmitting(true);
    try {
      await facultyService.applyLeave(applyForm);
      showToast('Leave application submitted to HOD successfully.');
      loadBalance();
      setApplyForm({
        leave_type: leaveBalance?.enforced && leaveBalance.types[0] ? leaveBalance.types[0].leaveType : 'Casual Leave (CL)',
        start_date: '',
        end_date: '',
        reason: '',
      });
      await loadLeaves();
    } catch (err) {
      console.error('Failed to submit leave:', err);
      showToast(err?.response?.data?.message || err?.message || 'Failed to submit leave application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = (id, newStatus) => {
    const actionLabel = newStatus === 'Approved' ? 'Approve' : 'Decline';
    confirmAction({
      title: `${actionLabel} Leave Application?`,
      message: `Are you sure you want to ${actionLabel.toLowerCase()} this faculty leave application?`,
      confirmLabel: `${actionLabel} Leave`,
      confirmVariant: newStatus === 'Approved' ? 'primary' : 'danger',
      onConfirm: async () => {
        try {
          let rejectReason;
          if (newStatus === 'Rejected') {
            rejectReason = await promptDialog({
              title: 'Reject Leave Application',
              message: 'Enter rejection reason (required):',
              placeholder: 'e.g. No alternate faculty arranged for classes',
              confirmLabel: 'Reject Leave',
              confirmVariant: 'danger',
            });
            if (!rejectReason || !rejectReason.trim()) {
              showToast('Rejection reason is required.');
              return;
            }
          }
          await facultyService.updateLeaveStatus(id, newStatus, rejectReason?.trim());
          showToast(`Leave application marked as ${newStatus}.`);
          await loadLeaves();
        } catch (e) {
          console.error('Failed to update leave status:', e);
          showToast(e?.response?.data?.message || e?.message || 'Failed to update leave status.');
        }
      },
    });
  };

  const handleDelete = (id) => {
    confirmAction({
      title: 'Cancel Leave Application?',
      message: 'Cancel this pending leave application? Your HOD will no longer see it.',
      confirmLabel: 'Yes, Cancel Leave',
      confirmVariant: 'danger',
      onConfirm: async () => {
        try {
          await facultyService.deleteLeave(id);
          showToast('Leave application cancelled.');
          await loadLeaves();
        } catch (e) {
          console.error('Failed to cancel leave:', e);
          showToast(e?.response?.data?.message || e?.message || 'Failed to cancel leave.');
        }
      },
    });
  };

  // Student Leave handlers for Class Teacher
  const handleStudentLeaveStatus = (id, newStatus) => {
    const actionLabel = newStatus === 'Approved' ? 'Approve' : 'Decline';
    confirmAction({
      title: `${actionLabel} Student Absence / Leave?`,
      message: `Are you sure you want to ${actionLabel.toLowerCase()} this student leave request for your class cohort?`,
      confirmLabel: `${actionLabel} Request`,
      confirmVariant: newStatus === 'Approved' ? 'primary' : 'danger',
      onConfirm: async () => {
        try {
          let rejectReason;
          if (newStatus === 'Rejected') {
            rejectReason = await promptDialog({
              title: 'Reject Leave Request',
              message: 'Enter rejection reason:',
              placeholder: 'Reason for rejection...',
              confirmText: 'Reject',
            });
            if (!rejectReason || !rejectReason.trim()) {
              showToast('Rejection reason is required.');
              return;
            }
          }
          await facultyService.decideStudentLeave(id, {
            decision: newStatus,
            rejectReason: rejectReason?.trim(),
          });
          showToast(`Student leave marked as ${newStatus}.`);
          await loadLeaves();
        } catch (err) {
          showToast(err?.response?.data?.message || err.message || 'Failed to update student leave.');
        }
      },
    });
  };

  // Filtered faculty leaves
  const filteredLeaves = useMemo(() => {
    return leaves.filter((l) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        !q ||
        l.full_name?.toLowerCase().includes(q) ||
        l.employee_code?.toLowerCase().includes(q) ||
        l.leave_type?.toLowerCase().includes(q) ||
        l.reason?.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'All' || l.status?.toLowerCase() === statusFilter.toLowerCase();
      return matchSearch && matchStatus;
    });
  }, [leaves, searchQuery, statusFilter]);

  // Filtered student leaves for Class Teacher
  const filteredStudentLeaves = useMemo(() => {
    return studentLeaves.filter((l) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        !q ||
        l.student_name?.toLowerCase().includes(q) ||
        l.roll_no?.toLowerCase().includes(q) ||
        l.section?.toLowerCase().includes(q) ||
        l.leave_type?.toLowerCase().includes(q) ||
        l.reason?.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'All' || l.status?.toLowerCase() === statusFilter.toLowerCase();
      return matchSearch && matchStatus;
    });
  }, [studentLeaves, searchQuery, statusFilter]);

  const activeRecords = currPersona === 'class_teacher' ? filteredStudentLeaves : filteredLeaves;

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedLeaves,
    totalItems,
  } = useTablePagination(activeRecords, 10);

  if (isNonStaffAdmin) {
    return <Navigate to="/unilms/org/hr/leaves" replace />;
  }

  return (
    <>
      <ConfirmModal />
      <section className="view-section active">
        {toastMsg && (
          <div
            style={{
              background: '#10B981',
              color: '#fff',
              padding: '12px 18px',
              borderRadius: '10px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
              <i className="fa-solid fa-circle-check"></i>
              {toastMsg}
            </div>
            <button
              onClick={() => setToastMsg(null)}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        )}

        {/* Dynamic Persona-Aware Page Header */}
        <div className="module-header d-flex justify-content-between align-items-center mb-3">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <h1 className="h4 font-weight-bold mb-0" style={{ fontSize: '18px', fontWeight: '700' }}>
                {currPersona === 'hod' ? (
                  <>
                    <i className="fa-solid fa-calendar-check text-indigo me-2"></i> Faculty Leaves &amp; On-Duty Approvals
                  </>
                ) : currPersona === 'class_teacher' ? (
                  <>
                    <i className="fa-solid fa-user-graduate text-emerald me-2" style={{ color: 'var(--c-success-fg)' }}></i> Student Leaves &amp; Absence Approvals
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-plane-departure text-primary me-2"></i> My Leaves &amp; Leave Applications
                  </>
                )}
              </h1>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: '700',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  background:
                    currPersona === 'hod'
                      ? 'rgba(79, 70, 229, 0.12)'
                      : currPersona === 'class_teacher'
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(59, 130, 246, 0.12)',
                  color:
                    currPersona === 'hod'
                      ? '#4F46E5'
                      : currPersona === 'class_teacher'
                      ? '#059669'
                      : '#2563EB',
                }}
              >
                {currPersona === 'hod'
                  ? 'HOD Approval Desk'
                  : currPersona === 'class_teacher'
                  ? 'Class Teacher Proctor Desk'
                  : 'Faculty Personal Desk'}
              </span>
            </div>
            <p className="text-muted small mb-0" style={{ fontSize: '12.5px' }}>
              {currPersona === 'hod'
                ? 'Review, approve, or reject leave and duty applications submitted by department teaching faculty'
                : currPersona === 'class_teacher'
                ? 'Review, approve, or reject leave and absence requests for students in your assigned class section cohort'
                : 'Apply for institutional casual, medical, and on-duty leaves & monitor approval workflow'}
            </p>
          </div>

          <div className="d-flex align-items-center gap-2">
            <button
              onClick={() => {
                loadLeaves();
              }}
              className="btn btn-outline"
              style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
              title="Refresh Data"
            >
              <i className="fa-solid fa-arrows-rotate me-1"></i> Refresh
            </button>
          </div>
        </div>

        {/* Quick Leave Application Form Card (Only visible in Faculty Persona) */}
        {currPersona === 'faculty' && (
          <div
            style={{
              background: 'var(--card-bg, #ffffff)',
              borderRadius: '12px',
              border: '1px solid var(--border-color, var(--c-border))',
              padding: '18px 22px',
              marginBottom: '20px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div style={{ fontSize: '13.5px', fontWeight: '700', marginBottom: '12px', color: 'var(--c-text-strong)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-pen-to-square text-indigo"></i> Apply for Institutional Leave / On-Duty (OD)
            </div>
            {leaveBalance?.enforced && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: 600, alignSelf: 'center' }}>
                  Leave balance {leaveBalance.year} ({leaveBalance.appliedEmploymentType}):
                </span>
                {leaveBalance.types.map((t) => (
                  <span key={t.leaveType} style={{ fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '999px', background: t.remaining > 0 ? '#ECFDF5' : '#FEF2F2', color: t.remaining > 0 ? '#047857' : '#B91C1C', border: `1px solid ${t.remaining > 0 ? '#A7F3D0' : '#FECACA'}` }}>
                    {t.leaveType}: {t.remaining} of {t.annualQuota} left{t.pending ? ` (${t.pending} pending)` : ''}
                  </span>
                ))}
              </div>
            )}

            <form
              onSubmit={handleApply}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '12px',
                alignItems: 'flex-end',
              }}
            >
              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>
                  Leave Type
                </label>
                <select
                  value={applyForm.leave_type}
                  onChange={(e) => setApplyForm({ ...applyForm, leave_type: e.target.value })}
                  className="form-control"
                  style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                >
                  {leaveBalance?.enforced ? (
                    <>
                      {leaveBalance.types.map((t) => (
                        <option key={t.leaveType} value={t.leaveType}>{t.leaveType} — {t.remaining} of {t.annualQuota} left</option>
                      ))}
                      <option value="Loss of Pay (LOP)">Loss of Pay (LOP)</option>
                    </>
                  ) : (
                    <>
                      <option value="Casual Leave (CL)">Casual Leave (CL)</option>
                      <option value="Duty Leave (DL)">Duty Leave (DL) - Conference / Exam</option>
                      <option value="Sick Leave (SL)">Sick Leave (SL) / Medical</option>
                      <option value="Earned Leave (EL)">Earned Leave (EL)</option>
                      <option value="Compensatory Off (CO)">Compensatory Off (CO)</option>
                      <option value="Loss of Pay (LOP)">Loss of Pay (LOP)</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>
                  From Date
                </label>
                <IndianDateInput
                  value={applyForm.start_date}
                  onChange={(val) => setApplyForm({ ...applyForm, start_date: val })}
                  className="form-control"
                  required
                  style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>
                  To Date
                </label>
                <IndianDateInput
                  value={applyForm.end_date}
                  onChange={(val) => setApplyForm({ ...applyForm, end_date: val })}
                  className="form-control"
                  required
                  style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>
                  Reason / Remarks
                </label>
                <input
                  type="text"
                  placeholder="Reason or paper presentation topic..."
                  value={applyForm.reason}
                  onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })}
                  className="form-control"
                  required
                  style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                />
              </div>

              <div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    height: '38px',
                    background: 'var(--c-brand)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '700',
                    cursor: submitting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  {submitting ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin"></i> Submitting...
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-paper-plane"></i> Submit Request
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Table & Filter Card */}
        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--border-color, var(--c-border))', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--c-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                placeholder={
                  currPersona === 'class_teacher'
                    ? 'Search student name, roll no, type...'
                    : 'Search staff, code, leave type...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-control"
                style={{ width: '280px', maxWidth: '100%', height: '36px', borderRadius: '6px', fontSize: '13px' }}
              />
              <select
                className="form-control"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ height: '36px', borderRadius: '6px', fontSize: '13px' }}
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
            <span style={{ fontSize: '13px', color: 'var(--c-text-muted)', fontWeight: '600' }}>
              Showing {activeRecords.length} records
            </span>
          </div>

          <div className="table-responsive" style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto' }}>
            {currPersona === 'class_teacher' ? (
              // Class Teacher: Student Leaves Table
              <table className="data-table" style={{ width: '100%', minWidth: '720px', margin: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--c-surface-subtle)' }}>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Roll No / USN</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Student Name &amp; Section</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Leave Category</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Duration (From - To)</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Reason / Remarks</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Status</th>
                    <th style={{ textAlign: 'right', padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Approval Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedLeaves.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                        No student leave requests found for your proctored class.
                      </td>
                    </tr>
                  ) : (
                    paginatedLeaves.map((l) => (
                      <tr key={l.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--c-success-fg)', fontFamily: 'monospace' }}>
                          {l.roll_no}
                        </td>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                          {l.student_name}
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '400' }}>{l.section}</div>
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '13px' }}>
                          <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600' }}>
                            {l.leave_type}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '13px', fontWeight: '600' }}>
                          {formatDate(l.start_date)} &bull; {formatDate(l.end_date)}
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{l.days} Day(s)</div>
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '12.5px', color: 'var(--c-text)', maxWidth: '240px' }}>
                          {l.reason}
                          {l.attachmentFileId && (
                            <div style={{ marginTop: '4px' }}>
                              <button
                                type="button"
                                onClick={() => filesService.downloadFile(l.attachmentFileId, l.attachmentName || 'leave-document.pdf')}
                                style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', border: 'none', borderRadius: '6px', padding: '2px 8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                              >
                                <i className="fa-solid fa-file-pdf me-1"></i>
                                {l.attachmentName || 'View PDF'}
                              </button>
                            </div>
                          )}
                          {l.remarks && (
                            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontStyle: 'italic', marginTop: '2px' }}>
                              {l.remarks}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <span
                            className="badge"
                            style={{
                              background:
                                l.status === 'Approved'
                                  ? 'rgba(5, 150, 105, 0.1)'
                                  : l.status === 'Pending'
                                  ? 'rgba(217, 119, 6, 0.1)'
                                  : 'rgba(239, 68, 68, 0.1)',
                              color:
                                l.status === 'Approved'
                                  ? '#059669'
                                  : l.status === 'Pending'
                                  ? '#D97706'
                                  : '#EF4444',
                              fontWeight: '700',
                              padding: '4px 10px',
                              borderRadius: '6px',
                            }}
                          >
                            {l.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', padding: '14px 18px' }}>
                          {l.status === 'Pending' ? (
                            <div style={{ display: 'inline-flex', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() => handleStudentLeaveStatus(l.id, 'Approved')}
                                className="btn btn-outline"
                                style={{ padding: '5px 12px', fontSize: '12px', color: 'var(--c-success-fg)', borderColor: '#86efac', background: '#f0fdf4', fontWeight: '700', borderRadius: '6px' }}
                                title="Approve Student Absence"
                              >
                                <i className="fa-solid fa-check me-1"></i> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStudentLeaveStatus(l.id, 'Rejected')}
                                className="btn btn-outline"
                                style={{ padding: '5px 12px', fontSize: '12px', color: 'var(--c-danger-fg)', borderColor: '#fca5a5', background: 'var(--c-danger-bg)', fontWeight: '700', borderRadius: '6px' }}
                                title="Decline Request"
                              >
                                <i className="fa-solid fa-xmark me-1"></i> Decline
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontStyle: 'italic' }}>
                              Processed
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              // Faculty or HOD: Faculty Leaves Table
              <table className="data-table" style={{ width: '100%', minWidth: '720px', margin: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--c-surface-subtle)' }}>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Employee Code</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Staff Name</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Leave Category</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Duration (From - To)</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Reason</th>
                    <th style={{ padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Status</th>
                    <th style={{ textAlign: 'right', padding: '12px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>
                      {currPersona === 'hod' ? 'Approval Actions' : 'Actions'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={7} rows={pageSize || 5} />
                  ) : paginatedLeaves.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                        No leave applications found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedLeaves.map((l) => (
                      <tr key={l.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--c-brand)', fontFamily: 'monospace' }}>
                          {l.employee_code}
                        </td>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                          {l.full_name}
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '400' }}>{l.department}</div>
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '13px' }}>
                          {l.leave_type}
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '13px', fontWeight: '600' }}>
                          {formatDate(l.start_date)} &bull; {formatDate(l.end_date)}
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{l.days} Day(s)</div>
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '12.5px', color: 'var(--c-text)', maxWidth: '240px' }}>
                          {l.reason}
                          {l.attachmentFileId && (
                            <div style={{ marginTop: '4px' }}>
                              <button
                                type="button"
                                onClick={() => filesService.downloadFile(l.attachmentFileId, l.attachmentName || 'leave-document.pdf')}
                                style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', border: 'none', borderRadius: '6px', padding: '2px 8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                              >
                                <i className="fa-solid fa-file-pdf me-1"></i>
                                {l.attachmentName || 'View PDF'}
                              </button>
                            </div>
                          )}
                          {l.remarks && (
                            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontStyle: 'italic', marginTop: '2px' }}>
                              {l.remarks}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <span
                            className="badge"
                            style={{
                              background:
                                l.status === 'Approved'
                                  ? 'rgba(5, 150, 105, 0.1)'
                                  : l.status === 'Pending'
                                  ? 'rgba(217, 119, 6, 0.1)'
                                  : 'rgba(239, 68, 68, 0.1)',
                              color:
                                l.status === 'Approved'
                                  ? '#059669'
                                  : l.status === 'Pending'
                                  ? '#D97706'
                                  : '#EF4444',
                              fontWeight: '700',
                              padding: '4px 10px',
                              borderRadius: '6px',
                            }}
                          >
                            {l.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', padding: '14px 18px' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            {currPersona === 'hod' && l.status === 'Pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(l.id, 'Approved')}
                                  className="btn btn-outline"
                                  style={{ padding: '5px 10px', fontSize: '12px', color: 'var(--c-success-fg)', borderColor: '#86efac', background: '#f0fdf4', fontWeight: '700', borderRadius: '6px' }}
                                  title="Approve Leave"
                                >
                                  <i className="fa-solid fa-check me-1"></i> Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(l.id, 'Rejected')}
                                  className="btn btn-outline"
                                  style={{ padding: '5px 10px', fontSize: '12px', color: 'var(--c-danger-fg)', borderColor: '#fca5a5', background: 'var(--c-danger-bg)', fontWeight: '700', borderRadius: '6px' }}
                                  title="Decline Leave"
                                >
                                  <i className="fa-solid fa-xmark me-1"></i> Decline
                                </button>
                              </>
                            )}
                            {currPersona === 'faculty' && l.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() => handleDelete(l.id)}
                                className="btn btn-outline text-danger"
                                style={{ padding: '5px 10px', fontSize: '12px', borderColor: '#fee2e2', borderRadius: '6px' }}
                                title="Cancel Leave Application"
                              >
                                <i className="fa-solid fa-trash-can"></i>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
            <TablePagination
              currentPage={currentPage}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemName={currPersona === 'class_teacher' ? 'student leave requests' : 'leave applications'}
            />
          </div>
        </div>
      </section>
    </>
  );
};

export default FacultyLeaves;

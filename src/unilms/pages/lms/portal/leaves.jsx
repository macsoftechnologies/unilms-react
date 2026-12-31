import React, { useState, useEffect } from 'react';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog, IndianDateInput } from '../../../components';
import { studentsService } from '../../../services/students.service';
import { filesService } from '../../../services/files.service';
import { notify } from '../../../utils/notify';
import { formatDate } from '../../../utils/date';

const LmsPortalLeaves = () => {
  const [loading, setLoading] = useState(true);
  const [leaves, setLeaves] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sessions, setSessions] = useState('FULL');
  const [reason, setReason] = useState('');
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);

  const { confirm, ConfirmDialog } = useConfirmDialog();

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadLeaves = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const res = await studentsService.getMyLeaves();
      const list = Array.isArray(res) ? res : (res?.data || []);
      setLeaves(list);
    } catch (err) {
      console.warn('Failed to load student leaves:', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaves();
  }, []);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems,
  } = useTablePagination(leaves, 8);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fromDate || !toDate || !reason.trim()) {
      notify('Please enter From Date, To Date, and Reason.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      let attachmentFileId;
      if (attachmentFile) {
        const uploaded = await filesService.uploadFile(attachmentFile, 'leave');
        attachmentFileId = uploaded?.id;
      }
      await studentsService.createMyLeave({
        fromDate,
        toDate,
        sessions,
        reason: reason.trim(),
        ...(attachmentFileId ? { attachmentFileId } : {}),
      });
      setFromDate('');
      setToDate('');
      setReason('');
      setAttachmentFile(null);
      showToast('Leave application submitted to your Class Teacher.');
      await loadLeaves();
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to submit leave request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (leave) => {
    const ok = await confirm({
      title: 'Cancel Leave Request',
      message: 'Cancel this pending leave application?',
      confirmText: 'Yes, Cancel Leave',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await studentsService.cancelMyLeave(leave.id);
      showToast('Leave application cancelled.');
      await loadLeaves();
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to cancel leave.', 'error');
    }
  };

  const statusBadge = (status) => {
    if (status === 'Approved') return { bg: '#ecfdf5', color: 'var(--c-success-fg)' };
    if (status === 'Rejected') return { bg: '#fef2f2', color: 'var(--c-danger-fg)' };
    if (status === 'Cancelled') return { bg: '#f1f5f9', color: 'var(--c-text-muted)' };
    return { bg: '#fffbeb', color: 'var(--c-warning-fg)' };
  };

  return (
    <>
      <ConfirmDialog />
      <div className="lms-page-header" style={{ marginBottom: '20px' }}>
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--c-text-strong)' }}>Leave Applications</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>
          Submit leave requests to your Class Teacher. Approved leave automatically marks your attendance as On Leave.
        </p>
      </div>

      {toastMsg && (
        <div style={{ background: '#10b981', color: '#fff', padding: '10px 16px', borderRadius: '8px', marginBottom: '16px', fontWeight: 600 }}>
          {toastMsg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '20px', alignItems: 'start' }}>
        <div className="lms-card" style={{ background: 'var(--c-surface)', borderRadius: '12px', padding: '20px', border: '1px solid var(--c-border)' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 700 }}>Apply for Leave</h3>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>From Date</label>
              <IndianDateInput value={fromDate} onChange={(val) => setFromDate(val)} required className="form-control" style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--c-border)' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>To Date</label>
              <IndianDateInput value={toDate} onChange={(val) => setToDate(val)} required className="form-control" style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--c-border)' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>Sessions</label>
              <select value={sessions} onChange={(e) => setSessions(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--c-border)' }}>
                <option value="FULL">Full Day</option>
                <option value="FIRST_HALF">First Half</option>
                <option value="SECOND_HALF">Second Half</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>Reason</label>
              <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Medical, family emergency, or on-duty reason..." required style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--c-border)' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>Supporting Document (PDF, optional)</label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '12.5px', background: 'var(--c-surface-subtle)' }}
              />
              {attachmentFile && (
                <div style={{ fontSize: '12px', color: 'var(--c-brand)', marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span><i className="fa-solid fa-file-pdf me-1"></i>{attachmentFile.name}</span>
                  <button type="button" onClick={() => setAttachmentFile(null)} style={{ background: 'none', border: 'none', color: 'var(--c-danger-fg)', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}>Remove</button>
                </div>
              )}
            </div>
            <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '10px 16px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer' }}>
              {submitting ? 'Submitting...' : 'Submit Leave Request'}
            </button>
          </form>
        </div>

        <div className="lms-card" style={{ background: 'var(--surface, #fff)', borderRadius: '12px', padding: '20px', border: '1px solid var(--border, var(--c-border))' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 700 }}>My Leave History</h3>
          {loading ? (
            <TableSkeletonLoader rows={4} columns={5} standalone />
          ) : leaves.length === 0 ? (
            <p style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}>No leave requests submitted yet.</p>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: '540px', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--c-border)', textAlign: 'left', color: 'var(--c-text-muted)' }}>
                    <th style={{ padding: '8px' }}>Dates</th>
                    <th style={{ padding: '8px' }}>Session</th>
                    <th style={{ padding: '8px' }}>Reason</th>
                    <th style={{ padding: '8px' }}>Status</th>
                    <th style={{ padding: '8px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((l) => {
                    const badge = statusBadge(l.status);
                    return (
                      <tr key={l.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 600 }}>
                          {formatDate(l.fromDate)} to {formatDate(l.toDate)}
                        </td>
                        <td style={{ padding: '10px 8px' }}>{l.sessions || 'FULL'}</td>
                        <td style={{ padding: '10px 8px' }}>
                          <div>{l.reason}</div>
                          {l.attachmentFileId && (
                            <button
                              type="button"
                              onClick={() => filesService.downloadFile(l.attachmentFileId, l.attachmentFile?.originalName || 'leave-document.pdf')}
                              style={{ marginTop: '4px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', border: 'none', borderRadius: '6px', padding: '2px 8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                            >
                              <i className="fa-solid fa-file-pdf me-1"></i>
                              {l.attachmentFile?.originalName || 'View PDF'}
                            </button>
                          )}
                          {l.decisionNote && (
                            <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', marginTop: '2px' }}>
                              Note: {l.decisionNote}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '10px 8px' }}>
                          <span style={{ padding: '3px 9px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: badge.bg, color: badge.color }}>
                            {l.status}
                          </span>
                        </td>
                        <td style={{ padding: '10px 8px' }}>
                          {l.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => handleCancel(l)}
                              style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #fca5a5', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12px', cursor: 'pointer', fontWeight: 600 }}
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
              <TablePagination
                currentPage={currentPage}
                totalItems={totalItems}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default LmsPortalLeaves;

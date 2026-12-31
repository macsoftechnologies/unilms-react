import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import hostelService from '../../../services/hostel.service';
import studentsService from '../../../services/students.service';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog, IndianDateInput } from '../../../components';
import usePagedList from '../../../hooks/usePagedList';

const OrgHostelOutings = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [students, setStudents] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(true);
  const [isPolling, setIsPolling] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [studentLookupQuery, setStudentLookupQuery] = useState('');
  const [toastMsg, setToastMsg] = useState(null);
  const pollTimerRef = useRef(null);

  const {
    items: rawOutings,
    total: totalItems,
    page: currentPage,
    pageSize,
    counts,
    loading: listLoading,
    isTruncated,
    search,
    filters,
    setSearch,
    setFilter,
    setPage: setCurrentPage,
    setPageSize,
    resetFilters,
    refresh: refreshOutings,
  } = usePagedList(
    (params) => hostelService.getOutings(params),
    {
      defaultPageSize: 10,
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    }
  );

  const statusFilter = filters.status || 'all';
  const loading = loadingLookups || listLoading;

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const handleExport = async (format) => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/hostel/outings/export', {
        format,
        search: search || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      }, `hostel-outings.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
    } catch (err) {
      showToast(err.message || 'Export failed', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const showToast = (text, type = 'danger') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const [formData, setFormData] = useState({
    student_id: '',
    purpose: '',
    out_time: '',
    expected_return_time: '',
    parent_approved: false,
  });

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoadingLookups(true);
    else setIsPolling(true);

    try {
      const [sList, allocRes] = await Promise.all([
        studentsService.lookupStudents({ limit: 500 }),
        hostelService.getAllocations({ status: 'Active', pageSize: 500 }).catch(() => ({ items: [] })),
      ]);
      const sItems = Array.isArray(sList) ? sList : (sList?.items || []);
      const allocItems = Array.isArray(allocRes) ? allocRes : (allocRes?.items || allocRes?.data || []);
      const activeResidentIds = new Set(
        allocItems
          .filter((a) => String(a.status || 'Active').toUpperCase() === 'ACTIVE')
          .map((a) => a.studentId || a.student?.id)
          .filter(Boolean)
      );
      const residentStudents = activeResidentIds.size > 0
        ? sItems.filter((s) => activeResidentIds.has(s.id))
        : [];
      setStudents(residentStudents);

      await refreshOutings();
      setLastSynced(new Date());
    } catch (e) {
      console.error('Failed to load hostel outings:', e);
    } finally {
      setLoadingLookups(false);
      setIsPolling(false);
    }
  }, [refreshOutings]);

  useEffect(() => {
    loadData(false);
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(() => {
      loadData(true);
    }, 30000);
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [loadData]);

  useEffect(() => {
    if (!isModalOpen) return;
    const timer = setTimeout(async () => {
      try {
        const res = await studentsService.lookupStudents({ q: studentLookupQuery.trim(), limit: 100 });
        setStudents(Array.isArray(res) ? res : (res?.items || []));
      } catch {
        // Keep existing list on lookup error
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [studentLookupQuery, isModalOpen]);

  const outings = useMemo(() => {
    return (Array.isArray(rawOutings) ? rawOutings : []).map(o => ({
      id: o.id,
      student_id: o.studentId,
      student_name: o.student ? `${o.student.firstName} ${o.student.lastName || ''}`.trim() : 'Resident Student',
      roll_no: o.student?.rollNumber || 'N/A',
      phone: o.student?.phone || '+91 98765 00000',
      purpose: o.purpose,
      out_time: o.outTime ? new Date(o.outTime).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—',
      expected_return_time: o.expectedReturnTime ? new Date(o.expectedReturnTime).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null,
      is_late: o.expectedReturnTime && !o.inTime && new Date(o.expectedReturnTime) < new Date() && ['APPROVED', 'OUTSIDE'].includes((o.status || '').toUpperCase()),
      in_time: o.inTime ? new Date(o.inTime).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null,
      parent_approved: o.parentApproved === true,
      status: (o.status || 'PENDING').toUpperCase(),
    }));
  }, [rawOutings]);

  const paginatedOutings = outings;

  const handleApprove = async (outing) => {
    const confirmed = await confirm({
      title: 'Approve Outing Gatepass',
      message: `Approve gatepass exit for ${outing.student_name} (${outing.roll_no})?`,
      details: [
        `Resident: ${outing.student_name} (Roll: ${outing.roll_no})`,
        `Purpose: ${outing.purpose}`,
        `Parent Consent: ${outing.parent_approved ? 'Verified by Parent' : 'Unconfirmed'}`,
      ],
      confirmText: 'Approve Gatepass',
      type: 'primary',
    });

    if (!confirmed) return;

    try {
      await hostelService.updateOutingStatus(outing.id, 'APPROVED');
      await loadData(false);
    } catch (err) {
      showToast('Failed to approve gatepass: ' + (err?.response?.data?.message || err.message));
    }
  };

  const handleMarkReturned = async (outing) => {
    const confirmed = await confirm({
      title: 'Log Resident Return',
      message: `Mark ${outing.student_name} (${outing.roll_no}) as returned to hostel campus?`,
      details: [
        `Resident: ${outing.student_name}`,
        `Roll Number: ${outing.roll_no}`,
        `Exit Time: ${outing.out_time}`,
        `Return Time: Current System Time`,
      ],
      confirmText: 'Confirm In-Time',
      type: 'primary',
    });

    if (!confirmed) return;

    try {
      await hostelService.updateOutingStatus(outing.id, 'RETURNED');
      await loadData(false);
    } catch (err) {
      showToast('Failed to log return: ' + (err?.response?.data?.message || err.message));
    }
  };

  const handleReject = async (outing) => {
    const confirmed = await confirm({
      title: 'Reject Outing Gatepass',
      message: `Reject outing request for ${outing.student_name}?`,
      confirmText: 'Reject Request',
      type: 'danger',
    });

    if (!confirmed) return;

    try {
      await hostelService.updateOutingStatus(outing.id, 'REJECTED');
      await loadData(false);
    } catch (err) {
      showToast('Failed to reject gatepass: ' + (err?.response?.data?.message || err.message));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.student_id || !formData.purpose) return;

    const matchedStudent = students.find(s => s.id === formData.student_id);
    const sName = matchedStudent ? `${matchedStudent.firstName} ${matchedStudent.lastName || ''}`.trim() : 'Student';

    const confirmed = await confirm({
      title: 'Submit Student Outing Request',
      message: `Generate outing gatepass for ${sName}?`,
      details: [
        `Candidate: ${sName} (${matchedStudent?.rollNumber})`,
        `Purpose: ${formData.purpose}`,
        `Parent Approval: ${formData.parent_approved ? 'Granted' : 'Pending'}`,
      ],
      confirmText: 'Issue Request',
      type: 'primary',
    });

    if (!confirmed) return;

    try {
      await hostelService.createOuting({
        studentId: formData.student_id,
        purpose: formData.purpose,
        outTime: formData.out_time ? new Date(formData.out_time) : new Date(),
        expectedReturnTime: formData.expected_return_time ? new Date(formData.expected_return_time) : null,
        parentApproved: formData.parent_approved,
        status: 'PENDING',
      });

      setIsModalOpen(false);
      setFormData(prev => ({ ...prev, student_id: '', purpose: '', out_time: '', expected_return_time: '', parent_approved: false }));
      await loadData(false);
    } catch (err) {
      showToast('Failed to create outing request: ' + (err?.response?.data?.message || err.message));
    }
  };

  return (
    <>
      <ConfirmDialog />
      {toastMsg && (
        <div style={{ position: 'fixed', top: '20px', right: '24px', zIndex: 9999, background: toastMsg.type === 'danger' ? '#EF4444' : '#10B981', color: '#fff', padding: '12px 20px', borderRadius: '10px', fontWeight: '600', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}>
          {toastMsg.text}
        </div>
      )}
      <section className="view-section active">
        {/* Top Header Card */}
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
                background: 'linear-gradient(135deg, #F59E0B, #D97706)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(217, 119, 6, 0.3)'
              }}
            >
              <i className="fa-solid fa-person-walking-arrow-right"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Outings
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Outing requests and approvals.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => loadData(false)}
              className="btn btn-outline"
              style={{ padding: '8px 14px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              title="Refresh Data"
            >
              <i className={`fa-solid fa-rotate-right ${isPolling ? 'fa-spin' : ''}`}></i>
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setIsModalOpen(true)}
              style={{
                background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
                color: '#fff',
                border: 'none',
                padding: '10px 18px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(217, 119, 6, 0.25)',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>New Outing Request</span>
            </button>
            <Link
              to="/unilms/org/hostel"
              className="btn btn-outline"
              style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-building"></i>
              <span>Blocks</span>
            </Link>
            <Link
              to="/unilms/org/hostel/rooms"
              className="btn btn-outline"
              style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-door-open"></i>
              <span>Rooms</span>
            </Link>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <ListFilters
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by student name, roll number, or outing purpose..."
          statusChips={[
            { value: 'all', label: 'All Gatepass Statuses', count: counts?.all },
            { value: 'PENDING', label: 'Pending', count: counts?.PENDING },
            { value: 'APPROVED', label: 'Approved', count: counts?.APPROVED },
            { value: 'RETURNED', label: 'Returned', count: counts?.RETURNED },
            { value: 'REJECTED', label: 'Rejected', count: counts?.REJECTED },
          ]}
          activeStatus={statusFilter}
          onStatusChange={(val) => setFilter('status', val === 'all' ? '' : val)}
          onReset={resetFilters}
          onExport={handleExport}
          exporting={exporting}
          exportWarning={exportWarning}
          isTruncated={isTruncated}
          total={totalItems}
        />

        {/* Outings Table Card */}
        <div style={{ background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--c-border)', padding: '18px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-ticket" style={{ color: 'var(--c-warning-fg)' }}></i> Outing &amp; Gatepass Registry ({totalItems})
          </h3>

          {loading ? (
            <TableSkeletonLoader standalone rows={6} columns={6} />
          ) : paginatedOutings.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--c-text-muted)' }}>
              <i className="fa-solid fa-clipboard-check" style={{ fontSize: '36px', color: '#CBD5E1', marginBottom: '12px' }}></i>
              <p style={{ margin: 0, fontWeight: '700', fontSize: '13.5px' }}>No student outings logged matching the selected filter.</p>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)' }}>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Resident</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Purpose &amp; Destination</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Out Time</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>In Time (Actual)</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'center' }}>Gatepass Status</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedOutings.map((o) => {
                      const isPending = o.status === 'PENDING';
                      const isApproved = o.status === 'APPROVED' || o.status === 'OUTSIDE';
                      const isReturned = o.status === 'RETURNED';

                      return (
                        <tr key={o.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontWeight: '700', color: 'var(--c-text-strong)' }}>{o.student_name}</div>
                            <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-brand)', background: 'var(--c-brand-tint)', padding: '2px 6px', borderRadius: '4px' }}>
                              {o.roll_no}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: 'var(--c-text)' }}>
                            <div style={{ fontWeight: '600' }}>{o.purpose}</div>
                            <div style={{ fontSize: '12px', color: o.parent_approved ? '#059669' : '#D97706', marginTop: '2px' }}>
                              <i className={`fa-solid ${o.parent_approved ? 'fa-shield-halved' : 'fa-triangle-exclamation'} me-1`}></i>
                              {o.parent_approved ? 'Parent Consent Verified' : 'Parent Consent Unconfirmed'}
                            </div>
                          </td>
                          <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)' }}>
                            <div>{o.out_time}</div>
                            {o.expected_return_time && (
                              <div style={{ fontSize: '12px', color: o.is_late ? '#DC2626' : '#475569', fontWeight: o.is_late ? '700' : '500' }}>
                                Return by: {o.expected_return_time} {o.is_late ? '(OVERDUE)' : ''}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)' }}>
                            {o.in_time || <span style={{ color: 'var(--c-text-muted)', fontStyle: 'italic' }}>Pending Return</span>}
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                            <span style={{
                              padding: '4px 10px',
                              borderRadius: '20px',
                              fontSize: '12px',
                              fontWeight: '700',
                              background: isApproved ? '#FEF3C7' : isReturned ? '#DCFCE7' : isPending ? '#EEF2FF' : '#FEE2E2',
                              color: isApproved ? '#B45309' : isReturned ? '#15803D' : isPending ? '#4F46E5' : '#B91C1C'
                            }}>
                              {o.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                            {isPending && (
                              <div style={{ display: 'inline-flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleApprove(o)}
                                  style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', border: 'none', borderRadius: '6px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReject(o)}
                                  style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: 'none', borderRadius: '6px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                            {isApproved && (
                              <div style={{ display: 'inline-flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const win = window.open('', '_blank', 'width=640,height=480');
                                    if (!win) return;
                                    win.document.write(`<html><head><title>Hostel Gatepass</title><style>body{font-family:sans-serif;padding:28px;color:#111}h2{margin:0 0 6px}table{width:100%;border-collapse:collapse;margin-top:14px}td{padding:8px;border:1px solid #ddd;font-size:13px}</style></head><body><h2>Hostel Outing Gatepass</h2><div>Pass ID: ${o.id}</div><table><tr><td><strong>Student</strong></td><td>${o.student_name} (${o.roll_no})</td></tr><tr><td><strong>Purpose</strong></td><td>${o.purpose}</td></tr><tr><td><strong>Out Time</strong></td><td>${o.out_time}</td></tr><tr><td><strong>Expected Return</strong></td><td>${o.expected_return_time || 'Same Day'}</td></tr><tr><td><strong>Parent Consent</strong></td><td>${o.parent_approved ? 'Verified' : 'Unconfirmed'}</td></tr><tr><td><strong>Status</strong></td><td>${o.status}</td></tr></table><script>window.print();</script></body></html>`);
                                    win.document.close();
                                  }}
                                  style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text)', border: '1px solid var(--c-border)', borderRadius: '6px', padding: '5px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                                >
                                  <i className="fa-solid fa-print me-1"></i> Print Pass
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMarkReturned(o)}
                                  style={{ background: 'var(--c-brand)', color: '#fff', border: 'none', borderRadius: '6px', padding: '5px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <i className="fa-solid fa-arrow-left"></i> Mark Returned
                                </button>
                              </div>
                            )}
                            {isReturned && (
                              <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                                <i className="fa-solid fa-check me-1"></i> Completed
                              </span>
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
                setCurrentPage={setCurrentPage}
                pageSize={pageSize}
                setPageSize={setPageSize}
                totalItems={totalItems}
              />
            </>
          )}
        </div>

        {/* New Outing Modal */}
        {isModalOpen && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '16px' }}>
            <div style={{ background: 'var(--c-surface)', borderRadius: '16px', width: '100%', maxWidth: '500px', padding: '18px', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px' }}>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  <i className="fa-solid fa-person-walking-arrow-right text-warning me-2"></i> Submit Outing Gatepass
                </h3>
                <button type="button" onClick={() => setIsModalOpen(false)} style={{ background: 'none', border: 'none', fontSize: '15px', color: 'var(--c-text-muted)', cursor: 'pointer' }}>&times;</button>
              </div>

              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Resident Candidate</label>
                  <select
                    value={formData.student_id}
                    onChange={(e) => setFormData({ ...formData, student_id: e.target.value })}
                    required
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  >
                    <option value="">-- Select Resident Student --</option>
                    {students.map(s => (
                      <option key={s.id} value={s.id}>{s.firstName} {s.lastName || ''} ({s.rollNumber})</option>
                    ))}
                  </select>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Purpose / Destination</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Weekend Library Research, Medical Visit, etc."
                    value={formData.purpose}
                    onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Planned Out-Time</label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <IndianDateInput
                        value={(formData.out_time || '').split('T')[0] || ''}
                        onChange={(d) => setFormData({ ...formData, out_time: d ? `${d}T${(formData.out_time || '').split('T')[1] || '09:00'}` : '' })}
                      />
                      <input
                        type="time"
                        value={(formData.out_time || '').split('T')[1]?.slice(0, 5) || '09:00'}
                        onChange={(e) => setFormData({ ...formData, out_time: `${(formData.out_time || '').split('T')[0] || new Date().toISOString().split('T')[0]}T${e.target.value || '09:00'}` })}
                        style={{ width: '115px', padding: '9px 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Planned Return Date &amp; Time</label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <IndianDateInput
                        value={(formData.expected_return_time || '').split('T')[0] || ''}
                        onChange={(d) => setFormData({ ...formData, expected_return_time: d ? `${d}T${(formData.expected_return_time || '').split('T')[1] || '18:00'}` : '' })}
                      />
                      <input
                        type="time"
                        value={(formData.expected_return_time || '').split('T')[1]?.slice(0, 5) || '18:00'}
                        onChange={(e) => setFormData({ ...formData, expected_return_time: `${(formData.expected_return_time || '').split('T')[0] || new Date().toISOString().split('T')[0]}T${e.target.value || '18:00'}` })}
                        style={{ width: '115px', padding: '9px 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                      />
                    </div>
                  </div>
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-strong)' }}>
                    <input
                      type="checkbox"
                      checked={formData.parent_approved}
                      onChange={(e) => setFormData({ ...formData, parent_approved: e.target.checked })}
                    />
                    Parent / Guardian Consent Verified via SMS / Portal
                  </label>
                </div>

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setIsModalOpen(false)} style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontWeight: '700', fontSize: '13px', cursor: 'pointer', color: 'var(--c-text)' }}>Cancel</button>
                  <button type="submit" style={{ padding: '9px 20px', borderRadius: '8px', border: 'none', background: '#D97706', color: '#fff', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}>Generate Request</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgHostelOutings;

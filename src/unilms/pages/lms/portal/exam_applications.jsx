import React, { useState, useEffect } from 'react';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';
import { useTenant } from '../../../context/TenantContext';
import { studentsService } from '../../../services/students.service';
import examinationsService from '../../../services/examinations.service';
import { formatDate } from '../../../utils/date';
import { notify } from '../../../utils/notify';

const LmsPortalExamApplications = () => {
  const { tenant } = useTenant();
  const user = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; } })();
  const studentName = user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Student';
  const rollNumber = user.rollNumber || user.roll_number || '—';
  const programName = user.program || '—';

  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState([]);
  const [availableExams, setAvailableExams] = useState([]);
  const [schedules, setSchedules] = useState([]);

  const [toastMsg, setToastMsg] = useState(null);
  const [previewTicket, setPreviewTicket] = useState(null);
  const [loadingTicketId, setLoadingTicketId] = useState(null);

  const handleOpenHallTicket = async (app) => {
    setLoadingTicketId(app.id);
    try {
      const ht = app.examId
        ? await examinationsService.getHallTicket(app.studentId || user.studentId || '', app.examId)
        : null;
      setPreviewTicket({
        ...(ht || {}),
        examId: app.examId || ht?.exam?.id,
        examName: ht?.exam?.title || ht?.exam?.name || app.examName || app.exam_name,
        hallTicketNumber: ht?.ticketNumber || app.hallTicketNumber || app.hall_ticket,
        collegeName: tenant?.name,
      });
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to load hall ticket.', 'error');
    } finally {
      setLoadingTicketId(null);
    }
  };

  const { confirm, ConfirmDialog } = useConfirmDialog();

  const loadApplications = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const [regRes, examsRes, schedRes] = await Promise.all([
        studentsService.getExamRegistrations(),
        examinationsService.getExams(),
        examinationsService.getSchedules().catch(() => []),
      ]);
      const list = Array.isArray(regRes) ? regRes : (regRes?.data || []);
      setApplications(list);
      const schedList = Array.isArray(schedRes) ? schedRes : (schedRes?.data || []);
      setSchedules(schedList);

      const examList = Array.isArray(examsRes) ? examsRes : (examsRes?.data || []);
      const appliedExamIds = new Set(list.filter((r) => r.status !== 'Cancelled' && r.status !== 'Rejected').map((r) => r.examId).filter(Boolean));
      const appliedNames = new Set(list.filter((r) => r.status !== 'Cancelled' && r.status !== 'Rejected').map((r) => r.examName));
      setAvailableExams(
        examList
          .filter((ex) => !appliedExamIds.has(ex.id) && !appliedNames.has(ex.title))
          .map((ex) => ({
            id: ex.id,
            name: ex.title,
            type: `${ex.examType || 'REGULAR'} • Sem ${ex.semester || 1} (${ex.academicYear || '2026-2027'})`,
            fee: Number(ex.examFee || 0) > 0 ? `₹${ex.examFee}` : 'Free',
            examFee: Number(ex.examFee || 0),
          }))
      );
    } catch (err) {
      console.warn('Failed to load exam registrations from PostgreSQL:', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadApplications(true);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems
  } = useTablePagination(applications, 5);

  const handleEnroll = async (exam) => {
    const confirmed = await confirm({
      title: 'Confirm Exam Registration',
      message: `Enroll in "${exam.name}"?`,
      details: [
        `Examination Cycle: ${exam.name}`,
        `Evaluation Type: ${exam.type}`,
        `Examination Fee: ${exam.fee} (Auto-cleared via student account)`,
        'Hall Ticket: Will be generated and cryptographically verifiable'
      ],
      confirmText: 'Yes, Confirm Registration',
      variant: 'primary',
      icon: 'fa-solid fa-file-signature'
    });
    if (!confirmed) return;

    try {
      await studentsService.createExamRegistration({
        examId: exam.id,
        examName: exam.name,
        examType: exam.type,
      });
      showToast(`Application for ${exam.name} submitted! Pending Examinations desk approval.`);
      await loadApplications();
    } catch (err) {
      notify('Failed to apply for exam: ' + (err?.response?.data?.message || err.message), 'error');
    }
  };

  const handleCancel = async (app) => {
    const confirmed = await confirm({
      title: 'Cancel Exam Application',
      message: `Cancel your pending application for "${app.examName}"?`,
      confirmText: 'Yes, Cancel Application',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await studentsService.cancelExamRegistration(app.id);
      showToast('Exam application cancelled.');
      await loadApplications();
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to cancel application.', 'error');
    }
  };

  return (
    <>
      <ConfirmDialog />

      <style>{`
        .lms-portal-grid-split {
          display: grid;
          grid-template-columns: 1fr 1.35fr;
          gap: 24px;
          align-items: start;
          width: 100%;
          box-sizing: border-box;
        }
        .exam-cycle-row {
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: var(--bg-canvas);
          flex-wrap: wrap;
          gap: 12px;
        }
        @media (max-width: 992px) {
          .lms-portal-grid-split {
            display: flex !important;
            flex-direction: column !important;
            gap: 18px !important;
            width: 100% !important;
          }
        }
      `}</style>

      <div className="lms-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <i className="fa-solid fa-file-signature me-2" style={{ color: "var(--primary)" }}></i>
              Examination Registration &amp; Hall Ticket Portal
              
            </h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
              Apply for exams and download hall tickets.
            </p>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div style={{ background: "rgba(16, 185, 129, 0.12)", color: "var(--c-success-fg)", padding: "14px 18px", borderRadius: "12px", marginBottom: "20px", display: "flex", alignItems: "center", gap: "10px", fontWeight: "600" }}>
          <i className="fa-solid fa-circle-check" style={{ fontSize: "18px" }}></i>
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="lms-portal-grid-split">
        {/* Available Exam Cycles for Enrollment */}
        <div className="card" style={{ border: "1px solid var(--border)", borderRadius: "16px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px" }}>
            <div style={{ width: "36px", height: "36px", borderRadius: "10px", background: "rgba(99, 102, 241, 0.1)", color: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px" }}>
              <i className="fa-solid fa-calendar-check"></i>
            </div>
            <div>
              <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: "700", margin: "0", color: "var(--text-main)" }}>Open Exam Registrations</h3>
              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Controller of Examinations (COE) Window</span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {availableExams.length === 0 ? (
              <div style={{ padding: "24px", textAlign: "center", background: "var(--bg-canvas)", borderRadius: "12px", border: "1px dashed var(--border)", color: "var(--text-muted)", fontSize: "13px" }}>
                <i className="fa-solid fa-calendar-xmark me-2 text-muted"></i> No open examination registration windows at this time.
              </div>
            ) : (
              availableExams.map((exam) => (
                <div key={exam.id} className="exam-cycle-row">
                  <div>
                    <h4 style={{ margin: "0 0 4px", fontSize: "13.5px", fontWeight: "700", color: "var(--text-main)" }}>{exam.name}</h4>
                    <span style={{ fontSize: "12px", color: "var(--text-muted)", display: "block" }}>{exam.type}</span>
                    <span className="badge" style={{ marginTop: "6px", background: "rgba(16, 185, 129, 0.12)", color: "var(--success)", fontSize: "12px", fontWeight: "700" }}>
                      Fee: {exam.fee}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEnroll(exam)}
                    className="btn btn-primary"
                    style={{ padding: "8px 14px", borderRadius: "8px", fontWeight: "700", fontSize: "12px" }}
                  >
                    Register &amp; Enroll
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Enrolled Applications & Hall Ticket Downloads */}
        <div className="card" style={{ border: "1px solid var(--border)", borderRadius: "16px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
            <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: "700", margin: "0", color: "var(--text-main)" }}>
              <i className="fa-solid fa-id-card me-2" style={{ color: "var(--primary)" }}></i> Enrolled Registrations &amp; Hall Tickets
            </h3>
            <span className="badge" style={{ background: "rgba(99, 102, 241, 0.1)", color: "var(--primary)", fontSize: "12px", padding: "4px 10px", borderRadius: "12px", fontWeight: "700" }}>
              {totalItems} Registrations
            </span>
          </div>

          <div className="table-responsive" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
            <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--bg-canvas)" }}>
                  <th style={{ padding: "10px 12px", fontSize: "12px", color: "var(--text-muted)" }}>Exam Session</th>
                  <th style={{ padding: "10px 12px", fontSize: "12px", color: "var(--text-muted)" }}>Hall Ticket No</th>
                  <th style={{ padding: "10px 12px", fontSize: "12px", color: "var(--text-muted)" }}>Fee Status</th>
                  <th style={{ padding: "10px 12px", fontSize: "12px", color: "var(--text-muted)", textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={4} rows={pageSize || 4} />
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan="4" style={{ padding: "30px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                      No exam registrations found in database.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((app) => (
                    <tr key={app.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ padding: "12px", fontWeight: "700", fontSize: "12.5px", color: "var(--text-main)" }}>
                        <div>{app.examName || app.exam_name}</div>
                        <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: "500" }}>{app.examType || app.type}</span>
                      </td>
                      <td style={{ padding: "12px", fontSize: "12px", fontFamily: "monospace", fontWeight: "700", color: app.hallTicketNumber ? "#4F46E5" : "var(--text-muted)" }}>
                        {app.hallTicketNumber || (app.status === 'Pending' ? 'Pending Approval' : '—')}
                      </td>
                      <td style={{ padding: "12px" }}>
                        <span className="badge" style={{ background: app.feeStatus === 'Free' || app.feeStatus === 'Paid' ? "rgba(16, 185, 129, 0.12)" : "rgba(245, 158, 11, 0.12)", color: app.feeStatus === 'Free' || app.feeStatus === 'Paid' ? "#059669" : "#D97706", fontSize: "12px", padding: "3px 8px", borderRadius: "8px", fontWeight: "700" }}>
                          {app.feeStatus === 'Free' ? 'Free (No Fee)' : (app.feeStatus || app.status)}
                        </span>
                      </td>
                      <td style={{ padding: "12px", textAlign: "right" }}>
                        {app.status === 'Approved' && app.hallTicketNumber ? (
                          <button
                            type="button"
                            disabled={loadingTicketId === app.id}
                            onClick={() => handleOpenHallTicket(app)}
                            className="btn btn-sm btn-outline"
                            style={{ fontSize: "12px", padding: "5px 10px", borderRadius: "6px", display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: "700" }}
                          >
                            <i className={`fa-solid ${loadingTicketId === app.id ? 'fa-spinner fa-spin' : 'fa-download'}`}></i> Hall Ticket
                          </button>
                        ) : app.status === 'Pending' ? (
                          <button
                            type="button"
                            onClick={() => handleCancel(app)}
                            className="btn btn-sm btn-outline"
                            style={{ fontSize: "12px", padding: "5px 10px", borderRadius: "6px", color: "var(--c-danger-fg)", borderColor: "#FCA5A5", fontWeight: "700" }}
                          >
                            Cancel
                          </button>
                        ) : (
                          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{app.rejectReason || app.status}</span>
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
            itemName="registrations"
          />
        </div>
      </div>

      {/* Upcoming Exam Timetable & Hall Schedule */}
      <div className="lms-section-card" style={{ marginTop: '20px', padding: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h2 style={{ fontSize: '14px', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-calendar-days text-primary"></i> Exam Timetable &amp; Hall Schedule
          </h2>
          <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: 600 }}>
            {schedules.length} scheduled slot{schedules.length === 1 ? '' : 's'}
          </span>
        </div>
        {schedules.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '18px', color: 'var(--text-muted, #64748B)', fontSize: '13px' }}>
            No examination slots have been scheduled yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--c-border)', textAlign: 'left', color: 'var(--c-text-muted)', fontSize: '12px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '8px 10px' }}>Exam Cycle</th>
                  <th style={{ padding: '8px 10px' }}>Subject</th>
                  <th style={{ padding: '8px 10px' }}>Date &amp; Time</th>
                  <th style={{ padding: '8px 10px' }}>Exam Hall</th>
                  <th style={{ padding: '8px 10px' }}>Max / Pass</th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((s) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px', fontWeight: 700 }}>{s.exam?.title || 'Exam'}</td>
                    <td style={{ padding: '10px' }}>
                      <div style={{ fontWeight: 600 }}>{s.subject?.name || '—'}</div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{s.subject?.code || ''}</div>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <div>{(s.date || s.examDate) ? formatDate(s.date || s.examDate) : '—'}</div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{s.startTime || ''}{s.endTime ? ` – ${s.endTime}` : ''}</div>
                    </td>
                    <td style={{ padding: '10px' }}>{s.hallRoomNo || s.venue || s.room?.name || s.hallName || 'TBA'}</td>
                    <td style={{ padding: '10px' }}>{s.maxMarks ?? 100} / Pass: {s.passingMarks ?? s.passMarks ?? 35}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Hall Ticket Admit Card Modal */}
      {previewTicket && (
        <div
          id="ticketModalBackdrop"
          onClick={(e) => {
            if (e.target.id === 'ticketModalBackdrop') setPreviewTicket(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              width: 'min(640px, 100%)',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: 'var(--c-surface)',
              borderRadius: '16px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              padding: '22px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ textAlign: 'center', borderBottom: '2px solid #1E1B4B', paddingBottom: '14px', marginBottom: '20px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-graduation-cap" style={{ fontSize: '24px', color: 'var(--c-brand)' }}></i>
                <h2 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#1E1B4B' }}>{previewTicket.collegeName || tenant?.name || 'Institution'}</h2>
              </div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-brand)', textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '2px' }}>
                OFFICIAL EXAMINATION ADMIT CARD / HALL TICKET
              </div>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                {previewTicket.examName || previewTicket.exam_name}
              </div>
            </div>

            {/* Student & Ticket Details */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', background: 'var(--c-surface-subtle)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)', marginBottom: '20px' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  {previewTicket.student?.name || studentName}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: '700', marginTop: '2px' }}>
                  Roll No: {previewTicket.student?.rollNumber || rollNumber} &bull; {previewTicket.student?.programName || programName}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '4px' }}>
                  HALL TICKET NO.: <strong style={{ fontFamily: 'monospace', color: '#1E1B4B' }}>{previewTicket.hallTicketNumber || previewTicket.ticketNumber || '—'}</strong>
                </div>
                <span className="badge" style={{ marginTop: '6px', display: 'inline-block', background: previewTicket.isEligible === false ? '#FEE2E2' : '#DCFCE7', color: previewTicket.isEligible === false ? '#991B1B' : '#15803D', fontSize: '12px', fontWeight: '700' }}>
                  {previewTicket.isEligible === false ? (previewTicket.status || 'WITHHELD') : 'VERIFIED ELIGIBLE'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexShrink: 0 }}>
                {previewTicket.student?.photoUrl ? (
                  <img
                    src={previewTicket.student.photoUrl}
                    alt="Candidate"
                    style={{ width: '70px', height: '82px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }}
                  />
                ) : (
                  <div style={{ width: '70px', height: '82px', borderRadius: '8px', border: '1px dashed var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', color: 'var(--c-text-muted)', textAlign: 'center', padding: '4px' }}>
                    No Photo
                  </div>
                )}
                {previewTicket.qr?.qrDataUri && (
                  <div style={{ textAlign: 'center' }}>
                    <img src={previewTicket.qr.qrDataUri} alt="Verification QR" style={{ width: '82px', height: '82px', borderRadius: '6px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }} />
                    <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>Scan to verify</div>
                  </div>
                )}
              </div>
            </div>

            {/* Registered Subjects Table */}
            <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
            <table style={{ width: '100%', minWidth: '460px', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--c-border)' }}>
                  <th style={{ padding: '8px', textAlign: 'left' }}>Code</th>
                  <th style={{ padding: '8px', textAlign: 'left' }}>Course Subject</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Date</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Session</th>
                </tr>
              </thead>
              <tbody>
                {(previewTicket.schedules?.length > 0
                  ? previewTicket.schedules
                  : (schedules.filter((s) => !previewTicket?.examId || s.examId === previewTicket.examId).length > 0
                      ? schedules.filter((s) => !previewTicket?.examId || s.examId === previewTicket.examId)
                      : schedules)
                ).map((s) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--c-border)' }}>
                    <td style={{ padding: '8px', fontWeight: '700' }}>{s.subject?.code || '—'}</td>
                    <td style={{ padding: '8px' }}>{s.subject?.name || '—'}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>
                      {(s.date || s.examDate) ? formatDate(s.date || s.examDate) : 'TBA'}
                    </td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>
                      {s.startTime || '—'}{s.endTime ? ` – ${s.endTime}` : ''}{(s.hallRoomNo || s.venue || s.hallName) ? ` (${s.hallRoomNo || s.venue || s.hallName})` : ''}{s.seatLabel ? ` • Seat ${s.seatLabel}` : ''}
                    </td>
                  </tr>
                ))}
                {(!previewTicket.schedules?.length && schedules.length === 0) && (
                  <tr>
                    <td colSpan={4} style={{ padding: '12px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
                      Exam timetable slots have not been published yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>

            {/* Instructions */}
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', lineHeight: '1.5', background: 'var(--c-warning-bg)', padding: '12px', borderRadius: '8px', border: '1px solid #FDE68A', marginBottom: '20px' }}>
              <strong>Important Candidate Instructions:</strong><br />
              1. Candidates must report to the exam hall 20 minutes prior to session start.<br />
              2. Electronic gadgets, mobile devices, and smartwatches are strictly prohibited.<br />
              3. This Hall Ticket along with university photo identity card must be displayed during invigilation.
            </div>

            {/* Controls */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn btn-outline"
                style={{ flex: 1, padding: '10px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <i className="fa-solid fa-print"></i> Print Admit Card
              </button>
              <button
                type="button"
                onClick={() => setPreviewTicket(null)}
                className="btn btn-primary"
                style={{ flex: 1, padding: '10px', borderRadius: '10px', fontWeight: '700', fontSize: '13px' }}
              >
                Close Hall Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default LmsPortalExamApplications;

import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { TablePagination, ListFilters, useConfirmDialog } from '../../../components';
import { usePagedList } from '../../../hooks/usePagedList';
import { useTenant } from '../../../context/TenantContext';
import examinationsService from '../../../services/examinations.service';
import studentsService from '../../../services/students.service';
import academicsService from '../../../services/academics.service';
import financeService from '../../../services/finance.service';
import { formatDate } from '../../../utils/date';

const OrgExaminationsHallTickets = () => {
  const { currentTenant } = useTenant();
  // Enterprise Confirmation Dialog Hook
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [exams, setExams] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [sections, setSections] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [attendanceMap, setAttendanceMap] = useState({});
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Exam Filter State
  const [selectedExamId, setSelectedExamId] = useState('');

  const {
    items: paginatedItems,
    total: totalItems,
    page: currentPage,
    pageSize,
    filters,
    loading: studentsLoading,
    setPage: setCurrentPage,
    setPageSize,
    setFilters,
    resetFilters,
  } = usePagedList({
    fetcher: (params) => studentsService.getStudents(params),
    defaultPageSize: 25,
    defaultSort: 'rollNumber:asc',
  });
  const loading = lookupsLoading || studentsLoading;

  // Active Hall Ticket Modal State
  const [activeHallTicket, setActiveHallTicket] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (text, type = 'danger') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadData = useCallback(async () => {
    setLookupsLoading(true);
    try {
      const [examList, deptList, progList, cohortList, secList, invList, attSummary] = await Promise.all([
        examinationsService.getExams(),
        academicsService.getDepartments(),
        academicsService.getPrograms(),
        academicsService.getCohorts(),
        academicsService.getSections(),
        financeService.getInvoices({ pageSize: 500 }),
        examinationsService.getHallTicketAttendanceSummary(),
      ]);

      const exms = Array.isArray(examList) ? examList : (examList?.data || []);
      const depts = Array.isArray(deptList) ? deptList : (deptList?.data || []);
      const progs = Array.isArray(progList) ? progList : (progList?.data || []);
      const cohs = Array.isArray(cohortList) ? cohortList : (cohortList?.data || []);
      const secs = Array.isArray(secList) ? secList : (secList?.data || []);
      const invs = Array.isArray(invList) ? invList : (invList?.items || invList?.data || []);

      setExams(exms);
      setDepartments(depts);
      setPrograms(progs);
      setCohorts(cohs);
      setSections(secs);
      setInvoices(invs);
      setAttendanceMap(attSummary && typeof attSummary === 'object' ? attSummary : {});

      if (exms.length > 0 && !selectedExamId) {
        setSelectedExamId(exms[0].id);
      }
    } catch (e) {
      console.error('Failed to load hall tickets data:', e);
    } finally {
      setLookupsLoading(false);
    }
  }, [selectedExamId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Helper to get Module 03 fee status for a student
  const getStudentFeeStatus = (studentId) => {
    const studentInvs = invoices.filter(i => i.studentId === studentId);
    if (studentInvs.length === 0) return { isCleared: true, balanceDue: 0, statusText: 'CLEARED' };
    const balance = studentInvs.reduce((sum, i) => sum + Number(i.balanceAmount || 0), 0);
    return {
      isCleared: balance <= 0,
      balanceDue: balance,
      statusText: balance <= 0 ? 'CLEARED' : `Dues: ₹${balance.toLocaleString()}`
    };
  };

  const handleGenerateAndPreview = async (student) => {
    if (!selectedExamId) {
      showToast('Please select an examination cycle first.', 'danger');
      return;
    }

    const fee = getStudentFeeStatus(student.id);
    const activeExam = exams.find(e => e.id === selectedExamId);

    setGenerating(true);
    try {
      const res = await examinationsService.getHallTicket(student.id, selectedExamId);
      const ht = res?.data || res;
      if (!ht) {
        showToast('Could not generate hall ticket. Verify student exam registration.', 'danger');
        return;
      }

      const attendanceEligible = ht.attendance ? ht.attendance.isEligible !== false : true;
      const isFullyEligible = fee.isCleared && attendanceEligible && ht.isEligible !== false;

      if (!isFullyEligible) {
        const reasons = [];
        if (!fee.isCleared) reasons.push(`Pending fee dues of ₹${fee.balanceDue?.toLocaleString()}`);
        if (!attendanceEligible) reasons.push(`Attendance ${ht.attendance.percentage}% is below required ${ht.attendance.requiredPct}% (Detention Rule)`);
        const confirmed = await confirm({
          title: !attendanceEligible ? 'Attendance Detention / Conditional Clearance' : 'Conditional Admit Card Clearance',
          message: `Student "${student.firstName} ${student.lastName || ''}" has eligibility holds: ${reasons.join('; ')}. Preview withheld admit card?`,
          details: 'The digital hall ticket will carry an official withholding/detention notice.',
          confirmText: 'Preview Notice',
          cancelText: 'Cancel',
          variant: 'warning',
          icon: 'fa-solid fa-triangle-exclamation'
        });
        if (!confirmed) return;
      } else {
        const confirmed = await confirm({
          title: 'Confirm Generate Hall Ticket',
          message: `Generate official exam admit card for "${student.firstName} ${student.lastName || ''}" (${student.rollNumber})?`,
          details: [
            `Exam Cycle: ${activeExam?.title || activeExam?.name || 'Selected Examination'}`,
            `Module 03 Fee Gate: DUES FULLY CLEARED`,
            ht.attendance ? `Attendance Gate: ${ht.attendance.percentage}% (Min ${ht.attendance.requiredPct}%) VERIFIED` : `Attendance Gate: VERIFIED`,
            `Digital Signatures: QR Code verification payload embedded`
          ],
          confirmText: 'Generate Admit Card',
          variant: 'success'
        });
        if (!confirmed) return;
      }

      setActiveHallTicket(ht);
    } catch (e) {
      showToast('Failed to generate hall ticket: ' + (e.response?.data?.message || e.message), 'danger');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      {/* Enterprise Confirmation Dialog */}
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
            padding: '20px 24px',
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
                background: 'linear-gradient(135deg, #2563EB, #1D4ED8)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
              }}
            >
              <i className="fa-solid fa-id-card-clip"></i>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                  Hall tickets
                </h2>
                <span className="badge" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB', fontWeight: '700', fontSize: '12px', padding: '3px 8px', borderRadius: '6px' }}>
                  FEE GATE ENABLED
                </span>
              </div>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                Generate official QR-verifiable exam admit cards with Module 03 fee clearance gate
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <Link
              to="/unilms/org/examinations/schedules"
              className="btn btn-outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '9px 16px', borderRadius: '8px', textDecoration: 'none' }}
            >
              <i className="fa-solid fa-calendar-days" style={{ color: '#2563EB' }}></i>
              <span>Exam Schedules</span>
            </Link>
          </div>
        </div>

        {/* 🌟 4-TIER CASCADING ACADEMIC FILTER BAR 🌟 */}
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            border: '1px solid var(--border-color)',
            borderRadius: '14px',
            padding: '16px 20px',
            marginBottom: '20px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px', marginBottom: '12px' }}>
            {/* Exam Cycle Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#2563EB', marginBottom: '4px', textTransform: 'uppercase' }}>
                <i className="fa-solid fa-clipboard-check me-1"></i> Examination Cycle
              </label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="form-control"
                style={{ width: '100%', padding: '8px 10px', fontSize: '12.5px', borderRadius: '8px', fontWeight: '700' }}
              >
                <option value="">-- Choose Examination Cycle --</option>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>{e.title || e.name} ({e.examType}) &bull; {e.academicYear}</option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ marginTop: '12px' }}>
            <ListFilters
              filters={filters}
              onFiltersChange={setFilters}
              onReset={resetFilters}
              searchPlaceholder="Search candidate by name, roll number, or reg no..."
              departments={departments}
              programs={programs}
              cohorts={cohorts}
              sections={sections}
              showSemester
              exporting={exporting}
              onExport={async (fmt) => {
                try {
                  setExporting(true);
                  const examObj = exams.find((ex) => ex.id === selectedExamId);
                  const examLabel = examObj ? `${examObj.title || examObj.name}` : 'All Exams';
                  const rows = paginatedItems.map((st) => {
                    const fee = getStudentFeeStatus(st.id);
                    const att = attendanceMap[st.id];
                    const hasAttData = att?.hasData;
                    const attEligible = !hasAttData || att?.isEligible !== false;
                    const eligLabel = att?.eligibilityStatus === 'CONDONATION_POSSIBLE'
                      ? 'CONDONATION POSSIBLE'
                      : !attEligible
                      ? 'DETAINED'
                      : !fee.isCleared
                      ? 'CONDITIONAL'
                      : 'ELIGIBLE';
                    return {
                      'Roll Number': st.rollNumber || '',
                      'Candidate Name': `${st.firstName || ''} ${st.lastName || ''}`.trim(),
                      'Program': st.program?.code || '',
                      'Cohort': st.cohort?.name || '',
                      'Exam': examLabel,
                      'Fee Gate': fee.isCleared ? 'DUES CLEARED' : fee.statusText,
                      'Attendance %': hasAttData ? `${att.percentage}%` : 'No data',
                      'Eligibility': eligLabel,
                      'Admit Card Status': eligLabel === 'ELIGIBLE' ? 'Ready' : eligLabel,
                    };
                  });
                  const ws = XLSX.utils.json_to_sheet(rows);
                  const wb = XLSX.utils.book_new();
                  XLSX.utils.book_append_sheet(wb, ws, 'Hall Tickets');
                  const ext = fmt === 'csv' ? 'csv' : 'xlsx';
                  XLSX.writeFile(wb, `hall_ticket_candidates.${ext}`, { bookType: ext === 'csv' ? 'csv' : 'xlsx' });
                } finally {
                  setExporting(false);
                }
              }}
            />
          </div>
        </div>

        {/* Candidate List Table */}
        <div className="card" style={{ padding: '20px', borderRadius: '14px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
              Enrolled Exam Candidates ({totalItems})
            </h3>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Showing {paginatedItems.length} of {totalItems} candidates
            </span>
          </div>

          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'rgba(0,0,0,0.02)', borderBottom: '2px solid var(--border-color)', fontSize: '12px', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '12px 14px', textAlign: 'left' }}>Roll Number</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left' }}>Candidate Name</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left' }}>Program &amp; Cohort</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>Fee Gate (Mod 03)</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>Attendance %</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>Exam Eligibility</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>Admit Card Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedItems.length === 0 && (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                      No candidates found matching active filters.
                    </td>
                  </tr>
                )}
                {paginatedItems.map((st) => {
                  const fee = getStudentFeeStatus(st.id);
                  const att = attendanceMap[st.id];
                  const hasAttData = att?.hasData;
                  const attEligible = !hasAttData || att?.isEligible !== false;
                  const eligLabel = !attEligible ? 'DETAINED' : (!fee.isCleared ? 'CONDITIONAL' : 'ELIGIBLE');
                  return (
                    <tr key={st.id} style={{ borderBottom: '1px solid var(--border-color)', fontSize: '13px' }}>
                      <td style={{ padding: '12px 14px', fontWeight: '800', color: '#2563EB' }}>
                        {st.rollNumber || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                        {st.firstName} {st.lastName || ''}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: '600' }}>{st.program?.code || 'DEGREE'}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{st.cohort?.name || 'Class of 2026'}</div>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {fee.isCleared ? (
                          <span className="badge" style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontSize: '12px', fontWeight: '700', padding: '4px 8px', borderRadius: '4px' }}>
                            ✓ DUES CLEARED
                          </span>
                        ) : (
                          <span className="badge" style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: '700', padding: '4px 8px', borderRadius: '4px' }}>
                            ⚠ {fee.statusText}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {!hasAttData ? (
                          <span className="badge" style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', fontSize: '12px', fontWeight: '700', padding: '4px 8px', borderRadius: '4px' }}>
                            No data
                          </span>
                        ) : attEligible ? (
                          <span className="badge" style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontSize: '12px', fontWeight: '700', padding: '4px 8px', borderRadius: '4px' }}>
                            {att.percentage}%
                          </span>
                        ) : (
                          <span className="badge" style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: '700', padding: '4px 8px', borderRadius: '4px' }}>
                            {att.percentage}% (DETAINED)
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <span className="badge" style={{ background: eligLabel === 'ELIGIBLE' ? '#EFF6FF' : att?.eligibilityStatus === 'CONDONATION_POSSIBLE' ? '#FEF3C7' : eligLabel === 'DETAINED' ? '#FEE2E2' : '#FEF3C7', color: eligLabel === 'ELIGIBLE' ? '#2563EB' : att?.eligibilityStatus === 'CONDONATION_POSSIBLE' ? '#D97706' : eligLabel === 'DETAINED' ? '#DC2626' : '#D97706', fontSize: '12px', fontWeight: '700' }}>
                          {att?.eligibilityStatus === 'CONDONATION_POSSIBLE' ? 'CONDONATION POSSIBLE' : eligLabel}
                        </span>
                        {att?.eligibilityReason && att?.eligibilityStatus && att.eligibilityStatus !== 'ELIGIBLE' && att.eligibilityStatus !== 'NO_DATA' && (
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '3px', fontWeight: 600 }}>
                            {att.eligibilityReason}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleGenerateAndPreview(st)}
                          disabled={generating || eligLabel === 'DETAINED'}
                          title={eligLabel === 'DETAINED' ? 'Detained: admit card not issued' : 'View Admit Card'}
                          className="btn btn-primary"
                          style={{ padding: '6px 14px', fontSize: '12px', fontWeight: '700', borderRadius: '6px', background: eligLabel === 'DETAINED' ? '#94A3B8' : '#2563EB', color: '#fff', border: 'none', cursor: eligLabel === 'DETAINED' ? 'not-allowed' : 'pointer' }}
                        >
                          <i className="fa-solid fa-eye me-1"></i> View Admit Card
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={currentPage}
            totalPages={Math.ceil(totalItems / pageSize)}
            onPageChange={setCurrentPage}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            totalItems={totalItems}
          />
        </div>

        {/* Admit Card Modal */}
        {activeHallTicket && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1060, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
            <div style={{ background: 'var(--c-surface)', borderRadius: '16px', maxWidth: '640px', width: '100%', padding: '30px', boxShadow: '0 25px 50px rgba(0,0,0,0.25)', maxHeight: '92vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid var(--c-border)', paddingBottom: '16px', marginBottom: '18px' }}>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '800', color: '#2563EB', letterSpacing: '1px', textTransform: 'uppercase' }}>OFFICIAL ADMIT CARD</span>
                  <h3 style={{ margin: '4px 0 0', fontSize: '18px', fontWeight: '900', color: 'var(--c-text-strong)' }}>
                    {activeHallTicket.exam?.title || activeHallTicket.exam?.name || 'End Semester Examination'}
                  </h3>
                  <small style={{ color: 'var(--c-text-muted)' }}>{currentTenant?.name || 'Institutional'} Digital Examination Board &bull; Office of Controller</small>
                </div>
                <button onClick={() => setActiveHallTicket(null)} style={{ background: 'transparent', border: 'none', fontSize: '24px', cursor: 'pointer', color: 'var(--c-text-muted)' }}>&times;</button>
              </div>

              {/* Fee & Attendance Clearance Notice Banners */}
              {activeHallTicket.feeClearance && (
                <div style={{ background: activeHallTicket.isEligible ? '#D1FAE5' : '#FEE2E2', border: `1px solid ${activeHallTicket.isEligible ? '#10B981' : '#EF4444'}`, borderRadius: '8px', padding: '10px 14px', marginBottom: '12px', fontSize: '12px', fontWeight: '700', color: activeHallTicket.isEligible ? '#065F46' : '#991B1B', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className={`fa-solid ${activeHallTicket.isEligible ? 'fa-circle-check' : 'fa-triangle-exclamation'}`}></i>
                  <span>{activeHallTicket.status || (activeHallTicket.isEligible ? 'ELIGIBLE' : 'WITHHELD')}: {activeHallTicket.feeClearance.withholdingNotice}</span>
                </div>
              )}
              {activeHallTicket.attendance && (
                <div style={{ background: activeHallTicket.attendance.isEligible ? '#EFF6FF' : '#FEF2F2', border: `1px solid ${activeHallTicket.attendance.isEligible ? '#93C5FD' : '#FCA5A5'}`, borderRadius: '8px', padding: '8px 14px', marginBottom: '16px', fontSize: '12px', fontWeight: '700', color: activeHallTicket.attendance.isEligible ? '#1D4ED8' : '#B91C1C', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span><i className="fa-solid fa-user-check me-2"></i>Attendance Eligibility: {activeHallTicket.attendance.hasData ? `${activeHallTicket.attendance.percentage}%` : 'No data'} (Required: {activeHallTicket.attendance.requiredPct}%)</span>
                  <span>{!activeHallTicket.attendance.hasData ? 'NO DATA' : activeHallTicket.attendance.isEligible ? 'ELIGIBLE' : 'DETAINED'}</span>
                </div>
              )}

              {/* Candidate Info Grid */}
              <div style={{ background: 'var(--c-surface-subtle)', borderRadius: '12px', padding: '16px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', border: '1px solid var(--c-border)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', flex: 1 }}>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>CANDIDATE NAME</div>
                    <div style={{ fontSize: '14.5px', fontWeight: '800', color: 'var(--c-text-strong)' }}>
                      {activeHallTicket.student?.name || activeHallTicket.student?.firstName}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>ROLL / ENROLLMENT NO</div>
                    <div style={{ fontSize: '14.5px', fontWeight: '900', color: '#2563EB' }}>
                      {activeHallTicket.student?.rollNumber}
                    </div>
                    {activeHallTicket.student?.universityRegNo && (
                      <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginTop: '2px' }}>
                        Univ. Reg. No.: {activeHallTicket.student.universityRegNo}
                      </div>
                    )}
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>ADMIT CARD ID</div>
                    <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text)' }}>
                      {activeHallTicket.ticketNumber || `HT-2026-${activeHallTicket.student?.rollNumber}`}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>PROGRAM &amp; SECTION</div>
                    <div style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)' }}>
                      {activeHallTicket.student?.programName || '—'} {activeHallTicket.student?.sectionName ? `(${activeHallTicket.student.sectionName})` : ''}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexShrink: 0 }}>
                  {activeHallTicket.student?.photoUrl ? (
                    <img
                      src={activeHallTicket.student.photoUrl}
                      alt="Candidate"
                      style={{ width: '76px', height: '88px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }}
                    />
                  ) : (
                    <div style={{ width: '76px', height: '88px', borderRadius: '8px', border: '1px dashed var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', color: 'var(--c-text-muted)', textAlign: 'center', padding: '4px' }}>
                      No Photo
                    </div>
                  )}
                  {activeHallTicket.qr?.qrDataUri && (
                    <div style={{ textAlign: 'center' }}>
                      <img src={activeHallTicket.qr.qrDataUri} alt="Verification QR" style={{ width: '88px', height: '88px', borderRadius: '6px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }} />
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>Scan to verify</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Scheduled Papers */}
              <h4 style={{ fontSize: '13px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--c-text)', marginBottom: '10px' }}>
                Scheduled Examination Papers
              </h4>
              <div style={{ border: '1px solid var(--c-border)', borderRadius: '8px', overflow: 'hidden', marginBottom: '22px' }}>
                <table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--c-surface-subtle)', textAlign: 'left' }}>
                      <th style={{ padding: '8px 12px' }}>Date</th>
                      <th style={{ padding: '8px 12px' }}>Subject</th>
                      <th style={{ padding: '8px 12px' }}>Timing</th>
                      <th style={{ padding: '8px 12px' }}>Venue / Hall</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(activeHallTicket.schedules || []).map((sch, i) => (
                      <tr key={i} style={{ borderTop: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '8px 12px', fontWeight: '600' }}>{formatDate(sch.date)}</td>
                        <td style={{ padding: '8px 12px', fontWeight: '700' }}>{sch.subject?.name} ({sch.subject?.code})</td>
                        <td style={{ padding: '8px 12px' }}>{sch.startTime} - {sch.endTime}</td>
                        <td style={{ padding: '8px 12px', color: '#2563EB', fontWeight: '700' }}>{sch.hallRoomNo || sch.venue || 'Hall A-101'}{sch.seatLabel ? ` • Seat ${sch.seatLabel}` : ''}</td>
                      </tr>
                    ))}
                    {(!activeHallTicket.schedules || activeHallTicket.schedules.length === 0) && (
                      <tr><td colSpan="4" style={{ padding: '16px', textAlign: 'center', color: 'var(--c-text-muted)' }}>No exam papers scheduled for this cycle yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button onClick={() => window.print()} className="btn btn-outline" style={{ padding: '8px 18px', borderRadius: '8px', cursor: 'pointer', fontWeight: '700' }}>
                  <i className="fa-solid fa-print me-1"></i> Print Admit Card
                </button>
                <button onClick={() => setActiveHallTicket(null)} className="btn btn-primary" style={{ padding: '8px 18px', background: '#2563EB', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '700' }}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgExaminationsHallTickets;

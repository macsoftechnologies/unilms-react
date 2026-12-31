import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, IndianDateInput } from '../../../components';
import { usePagedList } from '../../../hooks/usePagedList';
import admissionsService from '../../../services/admissions.service';
import academicsService from '../../../services/academics.service';
import apiClient from '../../../services/api';

const OrgAdmissionsEnrollment = () => {
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [issuedCredentials, setIssuedCredentials] = useState(null);
  const [tabFilter, setTabFilter] = useState('PENDING'); // 'PENDING' or 'ENROLLED'
  const [toastMsg, setToastMsg] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [programsList, setProgramsList] = useState([]);

  const {
    items: rawApps,
    total: totalItems,
    page: currentPage,
    pageSize,
    filters,
    counts,
    loading: isLoading,
    setPage: setCurrentPage,
    setPageSize,
    setFilters,
    resetFilters,
    reload: reloadCandidates,
  } = usePagedList({
    fetcher: (params) =>
      admissionsService.getApplications({
        ...params,
        offeredOnly: 'true',
        enrollmentTab: tabFilter,
      }),
    defaultPageSize: 25,
    defaultSort: 'createdAt:desc',
    withCounts: true,
  });

  // Academics integration
  const [cohortsList, setCohortsList] = useState([]);
  const [sectionsList, setSectionsList] = useState([]);
  const [totalIntakeQuota, setTotalIntakeQuota] = useState(0);
  const [totalEnrolledStudents, setTotalEnrolledStudents] = useState(0);
  const [cohortId, setCohortId] = useState('');
  const [sectionId, setSectionId] = useState('');

  // Form enrollment fields
  const [rollNumber, setRollNumber] = useState('');
  const [rollCheck, setRollCheck] = useState({ status: 'idle', message: '' }); // idle | checking | ok | error
  const [instituteEmail, setInstituteEmail] = useState('');
  const generateRandomPwd = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
    let pwd = '';
    for (let i = 0; i < 10; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    return pwd;
  };
  const [portalPassword, setPortalPassword] = useState(() => generateRandomPwd());
  const [gender, setGender] = useState('');
  const [dob, setDob] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [sendCredentials, setSendCredentials] = useState(true);

  const loadAcademicsData = async () => {
    try {
      const [cohorts, sections, stats, progs] = await Promise.all([
        academicsService.getCohorts().catch(() => []),
        academicsService.getSections().catch(() => []),
        admissionsService.getDashboardStats().catch(() => null),
        academicsService.getPrograms().catch(() => [])
      ]);
      setCohortsList(Array.isArray(cohorts) ? cohorts : []);
      setSectionsList(Array.isArray(sections) ? sections : []);
      setProgramsList(Array.isArray(progs) ? progs : []);

      let quota = 0;
      if (stats?.programIntake && Array.isArray(stats.programIntake) && stats.programIntake.length > 0) {
        quota = stats.programIntake.reduce((acc, p) => acc + (Number(p.intake) || 0), 0);
      } else if (Array.isArray(sections) && sections.length > 0) {
        quota = sections.reduce((acc, s) => acc + (Number(s.maxStudents || s.capacity) || 0), 0);
      }
      setTotalIntakeQuota(quota);
      setTotalEnrolledStudents(Number(stats?.totalEnrolled || 0));

      if (Array.isArray(cohorts) && cohorts.length > 0) setCohortId(cohorts[0].id);
      if (Array.isArray(sections) && sections.length > 0) setSectionId(sections[0].id);
    } catch (e) {
      console.warn('Failed to load cohorts/sections:', e);
    }
  };

  const loadCandidates = useCallback(async () => {
    await reloadCandidates();
  }, [reloadCandidates]);

  useEffect(() => {
    loadAcademicsData();
  }, []);

  useEffect(() => {
    reloadCandidates({ page: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabFilter]);

  const candidates = useMemo(
    () =>
      (Array.isArray(rawApps) ? rawApps : []).map((a) => {
        const isPaid = Boolean(a.isPaid);
        const paidAmount = Number(a.paidAmount || 0);
        const hasAnyPayment = Boolean(isPaid || paidAmount > 0);
        const hasProgram = Boolean(a.programId);
        return {
          id: a.id,
          adm_number: a.applicationNumber || a.adm_number,
          full_name: a.fullName || a.full_name,
          email: a.email || '',
          phone: a.phone,
          program_id: a.programId,
          program_code: a.program?.code || '',
          program_name: a.programName || a.program?.name || 'Unassigned Program',
          regulation_id: a.regulationId || a.regulation?.id || '',
          regulation_code: a.regulation?.code || '',
          offer_status: a.status === 'Enrolled' ? 'Enrolled' : a.status,
          admission_type: a.admissionType || 'REGULAR',
          entry_semester: a.entrySemester || 1,
          fee_status: a.feeStatus || (isPaid ? 'Paid in Full' : paidAmount > 0 ? 'Partial Payment' : 'Payment Pending'),
          is_paid: isPaid,
          paid_amount: paidAmount,
          has_any_payment: hasAnyPayment,
          has_program: hasProgram,
          can_enroll: Boolean(a.offerLetterSent && ['Offer Issued', 'Accepted'].includes(a.status) && hasAnyPayment && hasProgram),
          receipt_no: a.latestReceipt || 'Pending Payment',
          is_enrolled: a.status === 'Enrolled',
          roll_number: a.rollNumber || '',
          semester: a.currentSemester || a.entrySemester || 1,
          section: a.section?.name || 'Section A',
          batch: a.cohort?.name || 'Current Batch',
        };
      }),
    [rawApps],
  );

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleOpenEnrollModal = (candidate) => {
    setSelectedCandidate(candidate);
    setRollNumber('');
    setRollCheck({ status: 'idle', message: '' });
    setInstituteEmail(candidate.email || '');
    setGender('');
    setDob('');
    setParentName(candidate.parentName || '');
    setParentPhone(candidate.parentPhone || '');
    setParentEmail(candidate.parentEmail || '');

    const progCohorts = cohortsList.filter(c => c.programId === candidate.program_id);
    const regCohorts = candidate.regulation_id
      ? progCohorts.filter(c => c.regulationId === candidate.regulation_id)
      : progCohorts;
    const matchingCohorts = regCohorts.length > 0 ? regCohorts : progCohorts;
    const chosenCohort = matchingCohorts[0] || null;
    setCohortId(chosenCohort ? chosenCohort.id : '');

    const matchingSections = chosenCohort
      ? sectionsList.filter(s => s.cohortId === chosenCohort.id)
      : [];
    setSectionId(matchingSections[0]?.id || '');

    setSendCredentials(true);
    setIsModalOpen(true);
  };

  const handleCohortSelect = (newCohortId) => {
    setCohortId(newCohortId);
    const matchingSections = sectionsList.filter(s => s.cohortId === newCohortId);
    setSectionId(matchingSections[0]?.id || '');
  };

  useEffect(() => {
    const val = rollNumber.trim().toUpperCase();
    if (!isModalOpen || !val) {
      setRollCheck({ status: 'idle', message: '' });
      return;
    }
    if (!/^[A-Z0-9\-\/]{3,30}$/.test(val)) {
      setRollCheck({ status: 'error', message: '3–30 letters, digits, - or / only.' });
      return;
    }
    setRollCheck({ status: 'checking', message: 'Checking...' });
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get('/students/roll-number-available', { params: { value: val } });
        const data = res?.data || res;
        if (data?.available) {
          setRollCheck({ status: 'ok', message: '✓ Available' });
        } else {
          setRollCheck({
            status: 'error',
            message: data?.usedBy ? `Already used by ${data.usedBy}` : (data?.error || 'Roll number unavailable'),
          });
        }
      } catch {
        setRollCheck({ status: 'ok', message: '' });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [rollNumber, isModalOpen]);

  const handleEnrollSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCandidate) return;
    if (!rollNumber.trim() || rollCheck.status === 'error') {
      showToast('Please enter a valid, available Roll Number.');
      return;
    }
    if (!cohortId || !sectionId) {
      showToast('Please configure and select a Cohort and Class Section for this program first.');
      return;
    }

    try {
      const res = await admissionsService.enrollApplication(selectedCandidate.id, {
        ...(rollNumber.trim() ? { rollNumber: rollNumber.trim() } : {}),
        cohortId,
        sectionId,
        ...(gender ? { gender } : {}),
        ...(dob ? { dob } : {}),
        ...(parentName.trim() ? { parentName: parentName.trim() } : {}),
        ...(parentPhone.trim() ? { parentPhone: parentPhone.trim() } : {}),
        ...(parentEmail.trim() ? { parentEmail: parentEmail.trim() } : {}),
        email: instituteEmail.trim(),
        password: portalPassword.trim() || generateRandomPwd(),
      });
      setIsModalOpen(false);
      setIssuedCredentials({
        name: selectedCandidate.full_name,
        rollNumber: res.rollNumber || res.student?.rollNumber,
        email: res.email || instituteEmail.trim(),
        temporaryPassword: res.temporaryPassword,
        parentCredentials: res.parentCredentials || null,
      });
      showToast(`🎉 ${selectedCandidate.full_name} enrolled successfully! Roll No: ${res.rollNumber || ''}`);
      await loadCandidates();
      await loadAcademicsData();
    } catch (err) {
      console.error('Enrollment error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Enrollment failed.';
      showToast('Enrollment failed: ' + (Array.isArray(errMsg) ? errMsg.join(', ') : errMsg));
    }
  };

  const pendingCount = counts
    ? (counts['Offer Issued'] || 0) + (counts['Accepted'] || 0)
    : candidates.filter((c) => !c.is_enrolled).length;
  const appEnrolledCount = counts
    ? (counts['Enrolled'] || 0)
    : candidates.filter((c) => c.is_enrolled).length;
  const enrolledCount = Math.max(totalEnrolledStudents, appEnrolledCount);

  const filteredCandidates = candidates;
  const pagination = {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: filteredCandidates,
    totalItems,
  };

  return (
    <div className="enrollment-page-container">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            right: '24px',
            zIndex: 10000,
            background: '#10B981',
            color: '#fff',
            padding: '12px 22px',
            borderRadius: '10px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '13.5px',
            fontWeight: '600',
            animation: 'modalFadeIn 0.2s ease'
          }}
        >
          <i className="fa-solid fa-circle-check"></i>
          <span>{toastMsg}</span>
        </div>
      )}

      <section className="view-section active">
        {/* View Header */}
        {/* Top Header Card matching Reference UI (Image 1 & 2) */}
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
                background: 'linear-gradient(135deg, #059669, #0D9488)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(5, 150, 105, 0.3)'
              }}
            >
              <i className="fa-solid fa-user-plus"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Enrollment
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Admit students and assign sections and roll numbers.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => setTabFilter('PENDING')}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid',
                borderColor: tabFilter === 'PENDING' ? '#0D9488' : 'var(--border-color)',
                background: tabFilter === 'PENDING' ? '#0D9488' : 'var(--card-bg, #fff)',
                color: tabFilter === 'PENDING' ? '#FFFFFF' : 'var(--text-primary)',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <i className="fa-solid fa-clock"></i>
              <span>Ready for Enrollment ({pendingCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setTabFilter('ENROLLED')}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid',
                borderColor: tabFilter === 'ENROLLED' ? '#0D9488' : 'var(--border-color)',
                background: tabFilter === 'ENROLLED' ? '#0D9488' : 'var(--card-bg, #fff)',
                color: tabFilter === 'ENROLLED' ? '#FFFFFF' : 'var(--text-primary)',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <i className="fa-solid fa-circle-check"></i>
              <span>Matriculated ({candidates.filter((c) => c.is_enrolled).length})</span>
            </button>
          </div>
        </div>

        {/* Statistical KPI Cards - Modern Compact Reference Cards */}
        <div className="faculty-kpi-grid">
          {/* Card 1: Ready for Enrollment */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)' }}>
              <i className="fa-solid fa-user-clock"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Ready for Enrollment</div>
              <div className="faculty-metric-value" style={{ color: 'var(--c-warning-fg)' }}>{pendingCount}</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--c-warning-fg)' }}>
                <i className="fa-solid fa-hourglass-half"></i>
                <span>Dues cleared &amp; verified</span>
              </div>
            </div>
          </div>

          {/* Card 2: Enrolled Students */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-user-graduate"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Enrolled Students</div>
              <div className="faculty-metric-value" style={{ color: 'var(--c-success-fg)' }}>{enrolledCount}</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
                <i className="fa-solid fa-circle-check"></i>
                <span>Active LMS profiles</span>
              </div>
            </div>
          </div>

          {/* Card 3: Approved Intake Quota */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563EB' }}>
              <i className="fa-solid fa-building-columns"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Approved Intake Quota</div>
              <div className="faculty-metric-value" style={{ color: '#2563EB' }}>{totalIntakeQuota}</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
                <span>Across all programs</span>
              </div>
            </div>
          </div>

          {/* Card 4: Remaining Seats */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
              <i className="fa-solid fa-chair"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Remaining Seats</div>
              <div className="faculty-metric-value" style={{ color: 'var(--c-brand)' }}>{Math.max(0, totalIntakeQuota - enrolledCount)}</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
                <span>{totalIntakeQuota > 0 ? 'Open for admissions' : 'Awaiting program intake setup'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Search, Program Filter & Export */}
        <ListFilters
          filters={filters}
          onFiltersChange={setFilters}
          onReset={resetFilters}
          searchPlaceholder="Search candidate name, app number, email or phone..."
          programs={programsList}
          exporting={exporting}
          onExport={async (fmt) => {
            try {
              setExporting(true);
              await downloadTableExport('/admissions/applications/export', {
                ...filters,
                offeredOnly: 'true',
                enrollmentTab: tabFilter,
                format: fmt,
              }, `admissions_enrollment.${fmt}`);
            } finally {
              setExporting(false);
            }
          }}
        />

        {/* Enrollment Candidates Table */}
        <div className="table-container" style={{ background: 'var(--card-bg, #ffffff)', borderRadius: '14px', border: '1px solid var(--border-color)', overflowX: 'auto', WebkitOverflowScrolling: 'touch', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
          <table className="data-table" style={{ width: '100%', minWidth: '620px', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #F8FAFC)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>App Number</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Applicant Name</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Program / Degree</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Offer &amp; Payment Status</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  {tabFilter === 'PENDING' ? 'Status' : 'Roll No. & Section'}
                </th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <TableSkeletonLoader columns={6} rows={5} />
              ) : pagination.paginatedItems.length > 0 ? (
                pagination.paginatedItems.map((cand) => (
                  <tr key={cand.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                      <strong style={{ color: 'var(--c-brand)', fontSize: '13px' }}>{cand.adm_number}</strong>
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                      <strong style={{ color: 'var(--text-primary)', fontSize: '13.5px' }}>{cand.full_name}</strong>
                      <div style={{ color: 'var(--c-text-muted)', fontSize: '12px', marginTop: '2px' }}>{cand.email}</div>
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: '13px' }}>
                      {cand.program_name}
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <span style={{ color: cand.is_paid ? '#059669' : '#D97706', fontSize: '12.5px', fontWeight: '600' }}>
                          <i className={`fa-solid ${cand.is_paid ? 'fa-circle-check' : 'fa-clock'} me-1`}></i> {cand.offer_status}
                        </span>
                        <small style={{ color: cand.is_paid ? '#059669' : '#B91C1C', fontSize: '12px', fontWeight: '600' }}>
                          {cand.fee_status} ({cand.receipt_no})
                        </small>
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                      {cand.is_enrolled ? (
                        <div>
                          <strong style={{ color: 'var(--c-text-strong)', fontSize: '13px' }}>{cand.roll_number || '—'}</strong>
                          <div style={{ color: 'var(--c-text-muted)', fontSize: '12px' }}>
                            {cand.batch} &middot; Semester {cand.semester} &middot; {cand.section}
                          </div>
                        </div>
                      ) : cand.can_enroll ? (
                        <span style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '4px 10px', borderRadius: '16px', fontSize: '12px', fontWeight: '600' }}>
                          Ready to Enroll
                        </span>
                      ) : (
                        <span style={{ background: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning-fg)', border: '1px solid rgba(245, 158, 11, 0.25)', padding: '4px 10px', borderRadius: '16px', fontSize: '12px', fontWeight: '600' }}>
                          {!cand.has_program ? 'Missing Program' : 'Awaiting Payment'}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle', textAlign: 'right' }}>
                      {cand.is_enrolled ? (
                        <span style={{ color: 'var(--c-success-fg)', fontWeight: '600', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <i className="fa-solid fa-id-card"></i> Enrolled
                        </span>
                      ) : cand.can_enroll ? (
                        <button
                          type="button"
                          onClick={() => handleOpenEnrollModal(cand)}
                          className="btn btn-primary btn-sm"
                          style={{
                            padding: '7px 16px',
                            fontWeight: '600',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: 'var(--c-brand)',
                            border: 'none',
                            borderRadius: '8px',
                            color: '#FFFFFF',
                            cursor: 'pointer',
                            boxShadow: '0 2px 8px rgba(124, 58, 237, 0.25)'
                          }}
                        >
                          <i className="fa-solid fa-user-check"></i>
                          <span>Enroll Student</span>
                        </button>
                      ) : (
                        <Link
                          to="/unilms/org/admissions/payments"
                          style={{
                            padding: '6px 12px',
                            fontSize: '12px',
                            fontWeight: '600',
                            borderRadius: '8px',
                            border: '1px solid #F59E0B',
                            background: 'var(--c-warning-bg)',
                            color: 'var(--c-warning-fg)',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <i className="fa-solid fa-indian-rupee-sign"></i>
                          <span>Collect Fee First</span>
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-user-graduate" style={{ fontSize: '32px', opacity: 0.3, marginBottom: '10px', display: 'block' }}></i>
                    No candidates found in this view.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <TablePagination {...pagination} itemName="candidates" />
        </div>
      </section>

      {/* ================= RIGHT-SIDE OFFCANVAS DRAWER: ENROLL STUDENT ================= */}
      <div
        className={`drawer-overlay ${isModalOpen ? 'active' : ''}`}
        id="enrollModal"
        onClick={(e) => {
          if (e.target.id === 'enrollModal') setIsModalOpen(false);
        }}
        style={{ zIndex: 9999 }}
      >
        <div
          className="drawer-content"
          style={{
            maxWidth: '560px',
            borderTopLeftRadius: '24px',
            borderBottomLeftRadius: '24px',
            background: 'var(--c-surface)'
          }}
        >
          {selectedCandidate && (
            <form onSubmit={handleEnrollSubmit} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              
              {/* Drawer Header */}
              <div
                className="drawer-header"
                style={{
                  background: 'var(--c-brand)',
                  color: '#FFFFFF',
                  padding: '22px 28px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderTopLeftRadius: '24px',
                  position: 'sticky',
                  top: 0,
                  zIndex: 10
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fa-solid fa-user-check"></i> Final Student Matriculation
                  </h3>
                  <div style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.85)', marginTop: '2px' }}>
                    Candidate: {selectedCandidate.full_name} ({selectedCandidate.adm_number})
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: 'rgba(255, 255, 255, 0.22)',
                    border: 'none',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    transition: 'background 0.2s'
                  }}
                  title="Close"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Drawer Body */}
              <div className="drawer-body" style={{ flexGrow: 1, padding: '26px 28px', background: 'var(--c-surface)', overflowY: 'auto' }}>
                
                {/* Candidate Overview Card */}
                <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '16px', marginBottom: '20px' }}>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{selectedCandidate.program_name}</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', marginTop: '4px' }}>
                    Fee Clearance: <strong style={{ color: 'var(--c-success-fg)' }}>{selectedCandidate.fee_status}</strong>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                    Receipt Reference: {selectedCandidate.receipt_no}
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                    Assigned Student Roll Number / ID <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
                    className="form-control"
                    placeholder="e.g. 22A31A0501"
                    style={{
                      width: '100%',
                      height: '42px',
                      borderRadius: '10px',
                      border: `1.5px solid ${rollCheck.status === 'error' ? '#EF4444' : rollCheck.status === 'ok' ? '#10B981' : '#E5E7EB'}`,
                      padding: '0 14px',
                      fontSize: '13.5px',
                      fontWeight: '700',
                      color: 'var(--c-brand)',
                      boxSizing: 'border-box'
                    }}
                  />
                  {rollCheck.message ? (
                    <small style={{ color: rollCheck.status === 'error' ? '#DC2626' : rollCheck.status === 'ok' ? '#059669' : '#6B7280', fontSize: '12px', fontWeight: 600, marginTop: '4px', display: 'block' }}>
                      {rollCheck.message}
                    </small>
                  ) : (
                    <small style={{ color: 'var(--c-text-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                      Enter the college/university roll number (3–30 letters, digits, - or /). Required for enrollment.
                    </small>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '18px' }}>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                      Academic Cohort (Batch) <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                    </label>
                    <select
                      value={cohortId}
                      onChange={(e) => handleCohortSelect(e.target.value)}
                      className="form-control"
                      required
                      style={{
                        width: '100%',
                        height: '42px',
                        borderRadius: '10px',
                        border: '1.5px solid var(--c-border)',
                        padding: '0 12px',
                        fontSize: '13px',
                        color: '#1F2937',
                        boxSizing: 'border-box'
                      }}
                    >
                      {(() => {
                        const progCohorts = cohortsList.filter(c => c.programId === selectedCandidate.program_id);
                        const regCohorts = selectedCandidate.regulation_id
                          ? progCohorts.filter(c => c.regulationId === selectedCandidate.regulation_id)
                          : progCohorts;
                        const visibleCohorts = regCohorts.length > 0 ? regCohorts : progCohorts;
                        if (visibleCohorts.length === 0) {
                          return <option value="">No Cohorts Found for {selectedCandidate.program_name}</option>;
                        }
                        return visibleCohorts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} — {c.semesterName || 'Semester 1'} {c.academicYear?.name ? `(${c.academicYear.name})` : ''}
                          </option>
                        ));
                      })()}
                    </select>
                    {(() => {
                      const selCohort = cohortsList.find((c) => c.id === cohortId);
                      if (!selCohort) return null;
                      const semMatch = String(selCohort.semesterName || '').match(/\d+/);
                      const cSem = semMatch ? parseInt(semMatch[0], 10) : 1;
                      const isLat = String(selectedCandidate.admission_type || 'REGULAR').toUpperCase() === 'LATERAL_ENTRY';
                      const entrySem = Number(selectedCandidate.entry_semester || 3);
                      if (isLat && cSem !== entrySem) {
                        return (
                          <div style={{ marginTop: '6px', padding: '8px 10px', borderRadius: '8px', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: '600' }}>
                            {selCohort.name} is in Semester {cSem}; this lateral-entry student joins Semester {entrySem}. Pick a batch in Semester {entrySem}.
                          </div>
                        );
                      }
                      if (!isLat && cSem > 1) {
                        return (
                          <div style={{ marginTop: '6px', padding: '8px 10px', borderRadius: '8px', background: 'var(--c-warning-bg)', border: '1px solid #FDE68A', color: 'var(--c-warning-fg)', fontSize: '12px', fontWeight: '600' }}>
                            This batch is in Semester {cSem} &mdash; the student will join Semester {cSem}.
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>

                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                      Class Section / Division <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                    </label>
                    <select
                      value={sectionId}
                      onChange={(e) => setSectionId(e.target.value)}
                      className="form-control"
                      required
                      style={{
                        width: '100%',
                        height: '42px',
                        borderRadius: '10px',
                        border: '1.5px solid var(--c-border)',
                        padding: '0 12px',
                        fontSize: '13px',
                        color: '#1F2937',
                        boxSizing: 'border-box'
                      }}
                    >
                      {sectionsList.filter(s => s.cohortId === cohortId).length === 0 ? (
                        <option value="">No Sections Found for Cohort</option>
                      ) : (
                        sectionsList
                          .filter(s => s.cohortId === cohortId)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s._count?.students ?? s.currentEnrolled ?? 0}/{s.maxStudents || s.capacity || 60} seats)
                            </option>
                          ))
                      )}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '18px' }}>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                      Gender <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      required
                      className="form-control"
                      style={{ width: '100%', height: '42px', borderRadius: '10px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13px', boxSizing: 'border-box' }}
                    >
                      <option value="">-- Select Gender --</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                      Date of Birth
                    </label>
                    <IndianDateInput
                      value={dob}
                      onChange={(val) => setDob(val)}
                      className="form-control"
                      style={{ width: '100%', height: '42px', borderRadius: '10px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                    Student Portal Email Address <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={instituteEmail}
                    onChange={(e) => setInstituteEmail(e.target.value)}
                    className="form-control"
                    placeholder="Enter student's valid email address"
                    style={{
                      width: '100%',
                      height: '42px',
                      borderRadius: '10px',
                      border: '1.5px solid var(--c-border)',
                      padding: '0 14px',
                      fontSize: '13px',
                      color: '#1F2937',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '18px' }}>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px' }}>Parent / Guardian Name</label>
                    <input type="text" value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="Optional" className="form-control" style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 10px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </div>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px' }}>Parent Phone</label>
                    <input type="text" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} placeholder="Optional" className="form-control" style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 10px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </div>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px' }}>Parent Portal Email</label>
                    <input type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} placeholder="Creates parent login" className="form-control" style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 10px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </div>
                </div>

                <div style={{ background: 'var(--c-brand-tint)', border: '1px solid #C7D2FE', borderRadius: '12px', padding: '14px', marginBottom: '18px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#312E81', marginBottom: '6px', textTransform: 'uppercase' }}>
                    Student Portal Password *
                  </label>
                  <input
                    type="text"
                    required
                    value={portalPassword}
                    onChange={(e) => setPortalPassword(e.target.value)}
                    placeholder="Auto-generated one-time password"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #A5B4FC',
                      fontSize: '13.5px',
                      fontWeight: '700',
                      fontFamily: 'monospace',
                      color: '#1E1B4B',
                      background: 'var(--c-surface)',
                      boxSizing: 'border-box',
                      marginBottom: '10px'
                    }}
                  />
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={sendCredentials}
                      onChange={(e) => setSendCredentials(e.target.checked)}
                      style={{ width: '16px', height: '16px', accentColor: '#7C3AED' }}
                    />
                    <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#312E81' }}>
                      Email login credentials to candidate (Student must change one-time password on first login)
                    </span>
                  </label>
                </div>

              </div>

              {/* Drawer Footer */}
              <div
                className="drawer-footer"
                style={{
                  padding: '18px 28px',
                  background: 'var(--c-surface-subtle)',
                  borderTop: '1px solid var(--c-border)',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '12px'
                }}
              >
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '10px',
                    border: '1.5px solid var(--c-border)',
                    background: 'var(--c-surface)',
                    color: 'var(--c-text)',
                    fontSize: '13.5px',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!rollNumber.trim() || rollCheck.status === 'error' || rollCheck.status === 'checking'}
                  className="btn btn-primary"
                  style={{
                    padding: '10px 24px',
                    borderRadius: '10px',
                    border: 'none',
                    background: (!rollNumber.trim() || rollCheck.status === 'error' || rollCheck.status === 'checking') ? '#C4B5FD' : '#7C3AED',
                    color: '#FFFFFF',
                    fontSize: '13.5px',
                    fontWeight: '600',
                    cursor: (!rollNumber.trim() || rollCheck.status === 'error' || rollCheck.status === 'checking') ? 'not-allowed' : 'pointer',
                    boxShadow: '0 3px 10px rgba(124, 58, 237, 0.3)'
                  }}
                >
                  <i className="fa-solid fa-user-check me-1"></i> Complete Enrollment
                </button>
              </div>

            </form>
          )}
        </div>
      </div>

      {/* ================= ONE-TIME TEMPORARY CREDENTIALS MODAL ================= */}
      {issuedCredentials && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            zIndex: 10001,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div style={{ background: 'var(--c-surface)', borderRadius: '16px', maxWidth: '460px', width: '100%', padding: '20px', boxShadow: '0 25px 50px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                <i className="fa-solid fa-key"></i>
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>Student Enrolled &amp; Portal Account Created</h3>
                <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: 'var(--c-text-muted)' }}>Copy this temporary password now. It will not be shown again.</p>
              </div>
            </div>

            <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '16px', marginBottom: '16px', fontSize: '13px', display: 'grid', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Student:</span>
                <strong style={{ color: 'var(--c-text-strong)' }}>{issuedCredentials.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Roll Number:</span>
                <strong style={{ color: 'var(--c-brand)' }}>{issuedCredentials.rollNumber}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Login Email:</span>
                <strong style={{ color: 'var(--c-text-strong)' }}>{issuedCredentials.email}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px dashed var(--c-border)' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Portal Password:</span>
                <code style={{ background: 'var(--c-brand-tint)', color: '#5B21B6', padding: '4px 10px', borderRadius: '6px', fontWeight: '700', fontSize: '13.5px', letterSpacing: '0.5px' }}>
                  {issuedCredentials.temporaryPassword}
                </code>
              </div>
            </div>

            <div style={{ background: 'var(--c-success-bg)', border: '1px solid #A7F3D0', borderRadius: '10px', padding: '10px 14px', fontSize: '12px', color: '#065F46', marginBottom: '18px' }}>
              <i className="fa-solid fa-circle-check me-1"></i>
              The student can log in directly using this password without a forced reset.
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`Roll No: ${issuedCredentials.rollNumber}\nEmail: ${issuedCredentials.email}\nTemporary Password: ${issuedCredentials.temporaryPassword}`);
                  showToast('Credentials copied to clipboard!');
                }}
                style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', fontWeight: '600', cursor: 'pointer', fontSize: '13px' }}
              >
                <i className="fa-regular fa-copy me-1"></i> Copy
              </button>
              <button
                type="button"
                onClick={() => setIssuedCredentials(null)}
                style={{ padding: '9px 20px', borderRadius: '8px', border: 'none', background: 'var(--c-brand)', color: '#FFFFFF', fontWeight: '700', cursor: 'pointer', fontSize: '13px' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgAdmissionsEnrollment;
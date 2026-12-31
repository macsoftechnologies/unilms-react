import React, { useState, useEffect } from 'react';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import placementsService from '../../../services/placements.service';
import lmsStudentService from '../../../services/lmsStudent.service';
import filesService from '../../../services/files.service';
import { confirmText, notify } from '../../../utils/notify';

const LmsPlacementsIndex = () => {
  const user = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; } })();
  const studentName = user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Student';
  const rollNumber = user.rollNumber || user.roll_number || user.student?.rollNumber || '';
  const [programName, setProgramName] = useState(user.student?.program?.name || user.program?.name || user.programName || user.program || '—');
  const [cohortName, setCohortName] = useState(user.student?.cohort?.name || user.cohort?.name || user.cohortName || user.cohort || 'Class of 2030');

  const [loading, setLoading] = useState(false);
  const [appliedDrives, setAppliedDrives] = useState([]);
  const [selectedDrive, setSelectedDrive] = useState(null);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [resumeFileName, setResumeFileName] = useState('');
  const [resumeFileObj, setResumeFileObj] = useState(null);
  const [submittingApp, setSubmittingApp] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState(null);
  const [myApplications, setMyApplications] = useState([]);
  const [drives, setDrives] = useState([]);
  const [offCampusOffers, setOffCampusOffers] = useState([]);
  const [respondingOfferId, setRespondingOfferId] = useState(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    const loadData = async () => {
      try {
        const [drivesRes, appsRes, offersRes, dashRes] = await Promise.allSettled([
          placementsService.getDrives(),
          placementsService.getApplications(),
          placementsService.getOffers(),
          programName === '—' ? lmsStudentService.getDashboardStats() : Promise.resolve(null),
        ]);
        if (isMounted && dashRes.status === 'fulfilled' && dashRes.value) {
          const d = dashRes.value;
          const pName = d.programName || d.program?.name || d.student?.program?.name;
          const cName = d.cohortName || d.cohort?.name || d.student?.cohort?.name;
          if (pName) setProgramName(pName);
          if (cName) setCohortName(cName);
        }

        if (isMounted) {
          if (drivesRes.status === 'fulfilled' && Array.isArray(drivesRes.value) && drivesRes.value.length > 0) {
            const mappedDrives = drivesRes.value.map((d) => ({
              id: d.id,
              title: d.title || 'Placement drive',
              company: d.company?.name || d.companyName || '—',
              ctc: d.ctcDetails || (d.ctcNumeric ? `₹${Number(d.ctcNumeric).toLocaleString('en-IN')} LPA` : 'Not stated'),
              description: d.description || 'Campus recruitment and engineering evaluation drive.',
              driveDate: d.driveDate ? new Date(d.driveDate).toLocaleDateString('en-GB') : 'Open',
              location: d.location || 'Not stated',
              deadline: d.deadlineDate ? new Date(d.deadlineDate).toLocaleDateString('en-GB') : 'Not set',
              minCgpa: d.requiredCgpa !== undefined ? String(d.requiredCgpa) : 'None',
              maxBacklogs: d.maxBacklogs !== undefined ? d.maxBacklogs : 0,
              eligibility: d.eligibility || { eligible: true, reasonSummary: 'Eligible', cgpa: 0, activeBacklogs: 0 },
            }));
            setDrives(mappedDrives);
          } else {
            setDrives([]);
          }

          // Off-campus offers have no drive application; campus offers are answered in the table below.
          if (offersRes.status === 'fulfilled' && Array.isArray(offersRes.value)) {
            setOffCampusOffers(offersRes.value.filter((o) => !o.applicationId));
          }

          if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value)) {
            const mappedApps = appsRes.value.value || appsRes.value;
            const liveApps = Array.isArray(mappedApps) ? mappedApps.map((a, idx) => ({
              id: a.id || idx + 1,
              driveId: a.driveId || a.drive?.id,
              company: a.drive?.company?.name || a.companyName || '—',
              role: a.drive?.title || a.role || '—',
              currentRound: a.currentRound || a.status || 'Applied',
              remarks: a.remarks || '',
              appliedOn: a.createdAt ? new Date(a.createdAt).toLocaleDateString('en-GB') : 'Recent',
              status: a.status || 'Applied',
            })) : [];
            setMyApplications(liveApps);
            setAppliedDrives(liveApps.map((a) => a.driveId).filter(Boolean));
          } else {
            setMyApplications([]);
          }
        }
      } catch (err) {
        console.warn('Failed to load placement data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadData();
    return () => { isMounted = false; };
  }, []);

  const handleOffCampusReply = async (offer, decision) => {
    if (decision === 'Accepted') {
      const ok = await confirmText(`Accept job offer from ${offer.company?.name || 'this recruiter'}?`);
      if (!ok) return;
    }
    setRespondingOfferId(offer.id);
    try {
      await placementsService.respondToOfferById(offer.id, decision);
      setOffCampusOffers((prev) => prev.map((o) => (o.id === offer.id ? { ...o, status: decision } : o)));
      setFeedbackMsg(`Offer from ${offer.company?.name || 'the recruiter'} ${decision === 'Accepted' ? 'accepted' : 'declined'}.`);
    } catch (err) {
      notify(err?.response?.data?.message || err?.message || 'Could not record your reply.', 'error');
    } finally {
      setRespondingOfferId(null);
    }
  };

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems
  } = useTablePagination(myApplications, 5);

  const handleOpenApplyModal = (drive) => {
    setSelectedDrive(drive);
    setResumeFileName('');
    setResumeFileObj(null);
    setShowApplyModal(true);
  };

  const handleCloseModal = () => {
    setShowApplyModal(false);
    setSelectedDrive(null);
    setResumeFileName('');
    setResumeFileObj(null);
  };

  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    if (!selectedDrive) return;

    setSubmittingApp(true);
    try {
      let resumeFileId = null;
      if (resumeFileObj) {
        const uploaded = await filesService.uploadFile(resumeFileObj, 'resume');
        resumeFileId = uploaded?.id || null;
      }
      await placementsService.createApplication({
        driveId: selectedDrive.id,
        resumeFileId,
        remarks: 'Direct student self-application via Student LMS Portal',
      });

      const [drivesRes, appsRes] = await Promise.all([
        placementsService.getDrives(),
        placementsService.getApplications(),
      ]);
      if (Array.isArray(appsRes)) {
        const liveApps = appsRes.map((a, idx) => ({
          id: a.id || idx + 1,
          driveId: a.driveId || a.drive?.id,
          company: a.drive?.company?.name || '—',
          role: a.drive?.title || '—',
          currentRound: a.currentRound || a.status || 'Applied',
          remarks: a.remarks || '',
          appliedOn: a.createdAt ? new Date(a.createdAt).toLocaleDateString('en-GB') : 'Recent',
          status: a.status || 'Applied',
        }));
        setMyApplications(liveApps);
        setAppliedDrives(liveApps.map((a) => a.driveId).filter(Boolean));
      }
      if (Array.isArray(drivesRes)) {
        setDrives(drivesRes.map((d) => ({
          id: d.id,
          title: d.title || 'Placement drive',
          company: d.company?.name || '—',
          ctc: d.ctcDetails || (d.ctcNumeric ? `₹${Number(d.ctcNumeric).toLocaleString('en-IN')} LPA` : 'Not stated'),
          description: d.description || 'Campus recruitment and engineering evaluation drive.',
          driveDate: d.driveDate ? new Date(d.driveDate).toLocaleDateString('en-GB') : 'Open',
          location: d.location || 'Not stated',
          deadline: d.deadlineDate ? new Date(d.deadlineDate).toLocaleDateString('en-GB') : 'Not set',
          minCgpa: d.requiredCgpa !== undefined ? String(d.requiredCgpa) : 'None',
          maxBacklogs: d.maxBacklogs !== undefined ? d.maxBacklogs : 0,
          eligibility: d.eligibility || { eligible: true, reasonSummary: 'Eligible', cgpa: 0, activeBacklogs: 0 },
        })));
      }
      setShowApplyModal(false);
      setSelectedDrive(null);
      setFeedbackMsg(`Application successfully submitted for ${selectedDrive.company}!`);
      setTimeout(() => setFeedbackMsg(null), 5000);
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to submit application.', 'error');
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleWithdrawApplication = async (driveId, companyName) => {
    if ((await confirmText(`Are you sure you want to withdraw your application for ${companyName}?`))) {
      const app = myApplications.find(a => a.driveId === driveId);
      if (app && app.id) {
        try {
          await placementsService.deleteApplication(app.id);
        } catch (e) {
          notify(e?.response?.data?.message || e.message || 'Failed to withdraw application.', 'error');
          return;
        }
      }
      setAppliedDrives((prev) => prev.filter(id => id !== driveId));
      setMyApplications((prev) => prev.filter(app => app.driveId !== driveId));
      setFeedbackMsg(`Application for ${companyName} has been withdrawn.`);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  return (
    <>
      <div className="lms-page-header">
        <h1>
          <i className="fa-solid fa-briefcase me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i>{' '}
          Campus Placement Drives & Jobs
        </h1>
        <p>Open drives, eligibility and your applications.</p>
      </div>

      {feedbackMsg && (
        <div style={{
          background: 'rgba(16, 185, 129, 0.12)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          color: '#065F46',
          padding: '12px 18px',
          borderRadius: '10px',
          marginBottom: '20px',
          fontSize: '13px',
          fontWeight: '600',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          animation: 'fadeIn 0.2s ease'
        }}>
          <div>
            <i className="fa-solid fa-circle-check me-2" style={{ color: 'var(--c-success-fg)' }}></i>
            {feedbackMsg}
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065F46', fontSize: '14px' }}
          >
            &times;
          </button>
        </div>
      )}

      {/* Student Candidate Eligibility Banner */}
      <div className="card" style={{ padding: '18px 22px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', gap: '18px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>
              Student Candidate
            </div>
            <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '2px' }}>
              {studentName} {rollNumber && <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--primary, #4F46E5)' }}>({rollNumber})</span>}
            </div>
          </div>
          {(() => {
            const activeBacklogs = drives[0]?.eligibility?.activeBacklogs ?? 0;
            return (
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>
                  Standing Backlogs
                </div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: activeBacklogs > 0 ? '#DC2626' : '#10B981', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <i className={`fa-solid ${activeBacklogs > 0 ? 'fa-triangle-exclamation' : 'fa-circle-check'}`}></i> {activeBacklogs} Active Backlog{activeBacklogs === 1 ? '' : 's'}
                </div>
              </div>
            );
          })()}
          <div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>
              Program &amp; Batch
            </div>
            <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '2px' }}>
              {programName} • {cohortName}
            </div>
          </div>
        </div>
        <div>
          {(() => {
            const activeBacklogs = drives[0]?.eligibility?.activeBacklogs ?? 0;
            const eligible = activeBacklogs === 0 && (drives.length === 0 || drives.some((d) => d.eligibility?.eligible));
            return (
              <span className="badge" style={{ background: eligible ? 'rgba(16, 185, 129, 0.12)' : 'rgba(220, 38, 38, 0.1)', color: eligible ? '#10B981' : '#DC2626', padding: '6px 14px', borderRadius: '20px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <i className={`fa-solid ${eligible ? 'fa-shield-halved' : 'fa-circle-xmark'}`}></i> {eligible ? 'TPO Placement Eligible' : 'Ineligible (Active Backlogs)'}
              </span>
            );
          })()}
        </div>
      </div>

      {/* Statistical Overview KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '10px',
          marginBottom: '16px'
        }}
      >
        <div
          className="card"
          style={{
            padding: '9px 13px',
            borderLeft: '3.5px solid var(--primary, #4F46E5)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '10px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            Active Drives
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--primary, #4F46E5)', marginTop: '2px', lineHeight: '1.2' }}>
            {drives.length} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Campus Drives</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '2px' }}>
            <i className="fa-solid fa-building me-1"></i> Institutional Campus Hiring
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '9px 13px',
            borderLeft: '3.5px solid var(--success, #10B981)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '10px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            Applications Submitted
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '2px', lineHeight: '1.2' }}>
            {myApplications.length} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Applied</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--success, #10B981)', fontWeight: '700', marginTop: '2px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> Active Candidate Profile
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '9px 13px',
            borderLeft: '3.5px solid #06B6D4',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '10px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            In Screening / Review
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: '#06B6D4', marginTop: '2px', lineHeight: '1.2' }}>
            {myApplications.filter(a => a.status === 'In Review' || a.status === 'Shortlisted').length} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>In Review</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--warning, #F59E0B)', fontWeight: '700', marginTop: '2px' }}>
            <i className="fa-solid fa-clock me-1"></i> Technical Assessment Stage
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '9px 13px',
            borderLeft: '3.5px solid var(--warning, #F59E0B)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '10px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            Academic Eligibility
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--warning, #F59E0B)', marginTop: '2px', lineHeight: '1.2' }}>
            CGPA {drives[0]?.eligibility?.cgpa !== undefined ? Number(drives[0].eligibility.cgpa).toFixed(2) : '—'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '2px' }}>
            {drives[0]?.eligibility?.activeBacklogs ?? 0} Active Backlog(s)
          </div>
        </div>
      </div>

      {/* My Recruitment Status Table Card */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: '15px', fontWeight: '700', margin: '0', display: 'flex', alignItems: 'center' }}>
            <i className="fa-solid fa-clock-rotate-left me-2" style={{ color: 'var(--c-success-fg)', fontSize: '18px' }}></i>{' '}
            My Recruitment Status
          </h2>
          <span
            className="badge"
            style={{
              background: myApplications.length > 0 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(100, 116, 139, 0.1)',
              color: myApplications.length > 0 ? '#10B981' : 'var(--text-muted, #64748B)',
              fontSize: '12px',
              padding: '4px 10px',
              borderRadius: '12px',
              fontWeight: '700'
            }}
          >
            {myApplications.length} Application{myApplications.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>
                  COMPANY
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>
                  ROLE / DRIVE TITLE
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>
                  CURRENT ROUND
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>
                  REMARKS
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>
                  APPLIED ON
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '700', fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>
                  STATUS
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={pageSize || 5} />
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      textAlign: 'center',
                      padding: '36px 20px',
                      color: 'var(--text-muted, #64748B)',
                      fontSize: '13px'
                    }}
                  >
                    You have not applied for any placement drives yet.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((app) => (
                  <tr key={app.id}>
                    <td style={{ padding: '14px 16px' }}>
                      <strong style={{ color: 'var(--text-main, #0F172A)' }}>
                        <i className="fa-solid fa-building me-1 text-primary" style={{ color: 'var(--primary, #4F46E5)' }}></i> {app.company}
                      </strong>
                    </td>
                    <td style={{ padding: '14px 16px', fontWeight: '600' }}>
                      {app.role}
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary, #4F46E5)', padding: '4px 10px', borderRadius: '12px', fontWeight: '700', fontSize: '12px' }}>
                        {app.currentRound}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: '12.5px', color: 'var(--text-muted, #64748B)', maxWidth: '280px' }}>
                      {app.remarks}
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                      {app.appliedOn}
                    </td>
                    <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                        <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', padding: '4px 12px', borderRadius: '12px', fontSize: '12px', fontWeight: '700' }}>
                          <i className="fa-solid fa-circle-check me-1"></i> {app.status}
                        </span>
                        {app.status === 'Offer issued' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!(await confirmText(`Accept job offer from ${app.company}?`))) return;
                                try {
                                  await placementsService.respondToOffer(app.id, 'Accepted');
                                  setMyApplications((prev) => prev.map((x) => x.id === app.id ? { ...x, status: 'Accepted', currentRound: 'Accepted' } : x));
                                  setFeedbackMsg(`Offer accepted for ${app.company}!`);
                                } catch (err) {
                                  notify(err?.response?.data?.message || err.message || 'Failed to accept offer.', 'error');
                                }
                              }}
                              style={{ padding: '4px 8px', borderRadius: '6px', border: 'none', background: '#16A34A', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Accept Offer
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await placementsService.respondToOffer(app.id, 'Declined');
                                  setMyApplications((prev) => prev.map((x) => x.id === app.id ? { ...x, status: 'Declined', currentRound: 'Declined' } : x));
                                  setFeedbackMsg(`Offer declined for ${app.company}.`);
                                } catch (err) {
                                  notify(err?.response?.data?.message || err.message || 'Failed to decline offer.', 'error');
                                }
                              }}
                              style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #FCA5A5', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Decline
                            </button>
                          </>
                        )}
                        {app.status === 'Applied' && (
                          <button
                            type="button"
                            title="Withdraw Application"
                            onClick={() => handleWithdrawApplication(app.driveId, app.company)}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              color: 'var(--text-muted, #94A3B8)',
                              fontSize: '12px',
                              padding: '2px 4px'
                            }}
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
        </div>

        <TablePagination
          currentPage={currentPage}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[5, 10, 20]}
          itemName="recruitment applications"
        />
      </div>

      {offCampusOffers.length > 0 && (
        <div className="card" style={{ marginBottom: '16px' }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: '15px', fontWeight: '700', margin: '0 0 14px' }}>
            <i className="fa-solid fa-envelope-open-text me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i> Off-campus Offers
          </h2>
          <div className="table-responsive">
            <table className="table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th>Recruiter</th>
                  <th>Role</th>
                  <th>CTC (LPA)</th>
                  <th>Offer date</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {offCampusOffers.map((o) => (
                  <tr key={o.id}>
                    <td><strong>{o.company?.name || '—'}</strong></td>
                    <td>{o.jobRole || '—'}</td>
                    <td>{o.ctc ?? '—'}</td>
                    <td>{o.offerDate ? new Date(o.offerDate).toLocaleDateString('en-GB') : '—'}</td>
                    <td style={{ textAlign: 'center' }}>
                      {o.status === 'Offer issued' ? (
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            type="button"
                            disabled={respondingOfferId === o.id}
                            onClick={() => handleOffCampusReply(o, 'Accepted')}
                            style={{ padding: '4px 8px', borderRadius: '6px', border: 'none', background: '#16A34A', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Accept Offer
                          </button>
                          <button
                            type="button"
                            disabled={respondingOfferId === o.id}
                            onClick={() => handleOffCampusReply(o, 'Declined')}
                            style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #FCA5A5', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Decline
                          </button>
                        </div>
                      ) : (
                        <span className="badge" style={{ background: 'rgba(99,102,241,0.1)', color: 'var(--primary, #4F46E5)', padding: '4px 10px', borderRadius: '12px', fontWeight: 700, fontSize: '12px' }}>
                          {o.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recruitment Drives Grid */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: '15px', fontWeight: '700', margin: '0' }}>
            <i className="fa-solid fa-building me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i> Upcoming Recruitment Drives
          </h2>
          <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.08)', color: 'var(--primary, #4F46E5)', fontSize: '12px', padding: '4px 10px', borderRadius: '12px', fontWeight: '700' }}>
            {drives.length} Active Openings
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
          {drives.map((d) => {
            const isApplied = appliedDrives.includes(d.id);
            return (
              <div
                key={d.id}
                className="card"
                style={{
                  border: '1px solid var(--border, var(--c-border))',
                  borderRadius: '14px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  background: 'var(--surface, #FFFFFF)',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', gap: '12px' }}>
                    <div>
                      <h3 style={{ fontFamily: "var(--font-sans)", margin: '0', fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>
                        {d.title}
                      </h3>
                      <div style={{ fontSize: '13px', color: 'var(--primary, #4F46E5)', fontWeight: '700', marginTop: '3px' }}>
                        <i className="fa-solid fa-building-circle-check me-1"></i> {d.company}
                      </div>
                    </div>
                    <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '12px', whiteSpace: 'nowrap' }}>
                      {d.ctc}
                    </span>
                  </div>

                  <p style={{ fontSize: '13px', color: 'var(--text-muted, #64748B)', margin: '10px 0 14px', lineHeight: '1.5' }}>
                    {d.description}
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px', marginBottom: '16px', background: 'var(--bg-canvas, #F8FAFC)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border, var(--c-border))' }}>
                    <div><span style={{ color: 'var(--text-muted, #64748B)' }}>Drive Date:</span> <strong>{d.driveDate}</strong></div>
                    <div><span style={{ color: 'var(--text-muted, #64748B)' }}>Location:</span> <strong>{d.location}</strong></div>
                    <div><span style={{ color: 'var(--text-muted, #64748B)' }}>Deadline:</span> <strong>{d.deadline}</strong></div>
                    <div><span style={{ color: 'var(--text-muted, #64748B)' }}>Min CGPA:</span> <strong>{d.minCgpa === 'None' ? 'None' : `${d.minCgpa}+`}</strong></div>
                  </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <span style={{
                    display: 'inline-block',
                    padding: '4px 10px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: '700',
                    background: d.eligibility?.eligible ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                    color: d.eligibility?.eligible ? '#059669' : '#DC2626',
                  }}>
                    {d.eligibility?.eligible ? 'Eligible to Apply' : `Ineligible: ${d.eligibility?.reasonSummary}`}
                  </span>
                </div>

                <div>
                  {isApplied ? (
                    <button
                      className="btn btn-outline"
                      disabled
                      style={{
                        width: '100%',
                        cursor: 'default',
                        opacity: 0.9,
                        borderColor: '#10B981',
                        color: 'var(--c-success-fg)',
                        fontWeight: '700',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <i className="fa-solid fa-circle-check"></i> Application Submitted
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!d.eligibility?.eligible}
                      className="btn btn-primary"
                      style={{
                        width: '100%',
                        fontWeight: '700',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        opacity: d.eligibility?.eligible ? 1 : 0.5,
                        cursor: d.eligibility?.eligible ? 'pointer' : 'not-allowed',
                      }}
                      onClick={() => handleOpenApplyModal(d)}
                    >
                      <i className="fa-solid fa-paper-plane"></i> {d.eligibility?.eligible ? 'Submit Campus Application' : 'Not Eligible'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Apply Modal */}
      {showApplyModal && selectedDrive && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={handleCloseModal}
        >
          <div
            className="card"
            style={{
              maxWidth: '520px',
              width: '100%',
              padding: '26px',
              borderRadius: '16px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              background: 'var(--surface, #FFFFFF)',
              animation: 'scaleIn 0.2s ease-out'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSubmitApplication}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ fontFamily: "var(--font-sans)", margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>
                  <i className="fa-solid fa-paper-plane me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i>
                  Apply for Campus Placement
                </h3>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '20px',
                    cursor: 'pointer',
                    color: 'var(--text-muted, #64748B)',
                    lineHeight: '1'
                  }}
                >
                  &times;
                </button>
              </div>

              <div
                style={{
                  background: 'rgba(99, 102, 241, 0.08)',
                  padding: '14px',
                  borderRadius: '12px',
                  marginBottom: '18px',
                  border: '1px solid rgba(99, 102, 241, 0.15)'
                }}
              >
                <div style={{ fontSize: '12px', color: 'var(--primary, #4F46E5)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Target Recruitment Drive
                </div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '3px' }}>
                  {selectedDrive.title}
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--primary, #4F46E5)', fontWeight: '700', marginTop: '2px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span><i className="fa-solid fa-building me-1"></i> {selectedDrive.company}</span>
                  <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', fontWeight: '700', padding: '2px 8px', borderRadius: '8px' }}>
                    {selectedDrive.ctc}
                  </span>
                </div>
              </div>

              <div style={{ marginBottom: '18px' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', display: 'block', marginBottom: '6px', color: 'var(--text-main, #0F172A)' }}>
                  Upload Resume / CV (PDF or DOCX) <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <div
                  style={{
                    border: '2px dashed var(--border, var(--c-border))',
                    borderRadius: '12px',
                    padding: '20px',
                    textAlign: 'center',
                    background: 'var(--bg-canvas, #F8FAFC)',
                    cursor: 'pointer',
                    position: 'relative'
                  }}
                >
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    required
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setResumeFileObj(f);
                      setResumeFileName(f?.name || '');
                    }}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      opacity: 0,
                      cursor: 'pointer',
                      width: '100%',
                      height: '100%'
                    }}
                  />
                  <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: '28px', color: 'var(--primary, #4F46E5)', marginBottom: '8px' }}></i>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>
                    {resumeFileName ? resumeFileName : 'Click to select or drag and drop your Resume'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', marginTop: '4px' }}>
                    Accepted formats: PDF, DOCX (Max 10 MB)
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: '22px', background: 'rgba(16, 185, 129, 0.08)', padding: '12px', borderRadius: '10px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                <div style={{ fontSize: '12px', color: '#065F46', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-circle-check" style={{ color: 'var(--c-success-fg)', fontSize: '14px' }}></i>
                  <span>
                    Server Verification: CGPA {Number(selectedDrive.eligibility?.cgpa || 0).toFixed(2)} • {selectedDrive.eligibility?.activeBacklogs ?? 0} Active Backlog(s)
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleCloseModal}
                  style={{ padding: '8px 18px', fontWeight: '600' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    padding: '8px 20px',
                    fontWeight: '700',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <i className="fa-solid fa-paper-plane"></i> Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default LmsPlacementsIndex;

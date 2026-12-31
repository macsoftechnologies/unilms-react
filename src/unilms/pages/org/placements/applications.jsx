import React, { useState, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog } from '../../../components';
import usePagedList from '../../../hooks/usePagedList';
import placementsService from '../../../services/placements.service';
import filesService from '../../../services/files.service';
import { notify } from '../../../utils/notify';

import { formatDate } from '../../../utils/date';
const OrgPlacementsApplications = () => {
  const { id } = useParams();
  const [drive, setDrive] = useState(null);

  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [driveLoading, setDriveLoading] = useState(true);

  const {
    items: rawApps,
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
    refresh: refreshApplications,
  } = usePagedList(
    (params) => placementsService.getApplications({ ...params, ...(id ? { driveId: id } : {}) }),
    {
      defaultPageSize: 10,
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    }
  );

  const statusFilter = filters.status || 'All';
  const loading = driveLoading || listLoading;

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const handleExport = async (format) => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/placements/applications/export', {
        format,
        driveId: id || undefined,
        search: search || undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
      }, `placement-applications.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const fetchApplicationsData = async () => {
    setDriveLoading(true);
    try {
      const dbDrives = await placementsService.getDrives();
      if (Array.isArray(dbDrives) && dbDrives.length > 0) {
        const found = dbDrives.find(d => String(d.id) === String(id)) || dbDrives[0];
        setDrive({
          id: found.id,
          company_id: found.companyId || found.company?.id,
          company_name: found.company?.name || found.company_name || 'Campus Recruiter',
          title: found.title || 'Campus Placement Drive',
          job_role: found.jobRole || found.job_role || 'Open Position',
          ctc_details: found.ctcDetails || (found.ctcNumeric ? `₹${found.ctcNumeric} LPA` : 'As per policy'),
          ctc_numeric: found.ctcNumeric || 0,
          rounds_count: found.roundsCount || 2,
          drive_date: found.driveDate ? found.driveDate.split('T')[0] : '—'
        });
      } else {
        setDrive(null);
      }
    } catch {
      setDrive(null);
    } finally {
      setDriveLoading(false);
    }
  };

  useEffect(() => {
    fetchApplicationsData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const applications = useMemo(() => {
    const dbApps = Array.isArray(rawApps) ? rawApps : [];
    return dbApps.map(a => ({
      id: a.id,
      student_id: a.studentId || a.student?.id,
      first_name: a.student?.firstName || 'Student',
      last_name: a.student?.lastName || '',
      email: a.student?.email || '',
      roll_number: a.student?.rollNumber || 'N/A',
      cohort_name: a.student?.program?.name || 'Enrolled Program',
      cgpa: a.eligibility?.cgpa ?? 0,
      active_backlogs: a.eligibility?.activeBacklogs ?? 0,
      eligibility_reason: a.eligibility?.reasonSummary || 'Eligible',
      eligible: a.eligibility?.eligible ?? true,
      current_round: a.currentRound || a.status || 'Applied',
      round_number: a.roundNumber || 0,
      status: a.status || 'Applied',
      remarks: a.remarks || '',
      resume_url: a.resumeUrl || '',
      resume_file_id: a.resumeFileId || a.resumeFile?.id || null,
      resume_name: a.resumeFile?.originalName || 'Resume',
    }));
  }, [rawApps]);

  // Evaluation Modal State
  const [isEvalModalOpen, setIsEvalModalOpen] = useState(false);
  const [evalApp, setEvalApp] = useState(null);
  const [evalData, setEvalData] = useState({
    current_round: '',
    status: '',
    remarks: ''
  });

  // KPI Calculations (from server counts when available)
  const totalApplicants = counts?.all ?? totalItems;
  const selectedCount = counts?.Selected ?? applications.filter(a => a.status === 'Selected').length;
  const inProgressCount = counts?.['In Progress'] ?? applications.filter(a => a.status === 'In Progress' || a.status === 'Shortlisted').length;
  const rejectedCount = counts?.Rejected ?? applications.filter(a => a.status === 'Rejected').length;

  const paginatedApps = applications;

  const getAllowedNextStages = (app) => {
    if (!app) return [];
    const cur = app.status;
    const maxRounds = drive?.rounds_count || 2;
    if (cur === 'Applied') return ['Shortlisted', 'Rejected'];
    if (cur === 'Shortlisted') return ['Round 1', 'Rejected'];
    if (cur && cur.startsWith('Round ')) {
      const k = app.round_number || parseInt(cur.replace('Round ', ''), 10) || 1;
      return k < maxRounds ? [`Round ${k + 1}`, 'Rejected'] : ['Selected', 'Rejected'];
    }
    if (cur === 'Selected') return ['Offer issued', 'Rejected'];
    if (cur === 'Offer issued') return ['Accepted', 'Declined'];
    return [];
  };

  const handleOpenEval = (app) => {
    const nextOptions = getAllowedNextStages(app);
    setEvalApp(app);
    setEvalData({
      current_round: nextOptions[0] || app.current_round,
      status: nextOptions[0] || app.status,
      remarks: app.remarks || ''
    });
    setIsEvalModalOpen(true);
  };

  const handleCloseEval = () => {
    setIsEvalModalOpen(false);
    setEvalApp(null);
  };

  const handleSaveEval = async (e) => {
    e.preventDefault();
    if (!evalApp) return;

    const confirmed = await confirm({
      title: 'Update Candidate Evaluation',
      message: `Update recruitment status for "${evalApp.first_name} ${evalApp.last_name}"?`,
      details: [
        `Candidate: ${evalApp.first_name} ${evalApp.last_name} (${evalApp.roll_number})`,
        `Drive: ${drive.title}`,
        `New Stage / Round: ${evalData.current_round}`,
        `Evaluation Status: ${evalData.status}`,
        `Remarks: ${evalData.remarks || 'No remarks provided'}`
      ],
      confirmText: 'Yes, Save Evaluation',
      variant: 'primary'
    });
    if (!confirmed) return;

    try {
      await placementsService.updateApplicationStage(evalApp.id, {
        currentRound: evalData.status,
        status: evalData.status,
        remarks: evalData.remarks
      });
      await refreshApplications();
      await fetchApplicationsData();
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to update stage.', 'error');
    }
    handleCloseEval();
  };

  // Offers are issued only to candidates in "Selected"; the server creates the offer through the
  // normal stage change ("Offer issued") and notifies the student to accept or decline.
  const handleIssueOffer = async (app) => {
    if (app.status !== 'Selected') return;
    const confirmed = await confirm({
      title: 'Issue job offer',
      message: `Issue the ${drive.company_name} offer to ${app.first_name} ${app.last_name}?`,
      details: [
        `Candidate: ${app.first_name} ${app.last_name} (${app.roll_number})`,
        `Role: ${drive.job_role}`,
        `Package: ${drive.ctc_details || `${drive.ctc_numeric || 0} LPA`}`,
        'The student will accept or decline it from their portal.',
      ],
      confirmText: 'Yes, issue offer',
      variant: 'success',
      icon: 'fa-solid fa-file-signature'
    });
    if (!confirmed) return;

    try {
      await placementsService.createOffer({ applicationId: app.id });
      await refreshApplications();
      await fetchApplicationsData();
    } catch (err) {
      notify(err?.response?.data?.message || err?.message || 'Failed to issue the offer.', 'error');
    }
  };

  return (
    <div className="placements-applications">
      {/* Enterprise Confirmation Dialog */}
      <ConfirmDialog />

      {/* Header Banner */}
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
              background: 'var(--c-brand)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              boxShadow: '0 4px 14px rgba(79, 70, 229, 0.3)'
            }}
          >
            <i className="fa-solid fa-users-viewfinder"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              {drive ? drive.title : 'Candidate Shortlisting &amp; Screening Queue'}
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              {drive ? `${drive.company_name} | Role: ${drive.job_role} | Package: ${drive.ctc_details} | Date: ${formatDate(drive.drive_date)}` : 'Review candidate profiles, test scores &amp; interview statuses'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          {drive?.id && (
            <button
              type="button"
              onClick={() => placementsService.exportShortlist(drive.id)}
              className="btn btn-outline"
              style={{
                background: 'var(--c-brand-tint)',
                color: 'var(--c-brand)',
                fontWeight: '700',
                border: '1px solid #C7D2FE',
                padding: '10px 16px',
                borderRadius: '10px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
            >
              <i className="fa-solid fa-file-csv"></i>
              <span>Export Shortlist</span>
            </button>
          )}
          <Link
            to="/unilms/org/placements/drives"
            className="btn btn-outline"
            style={{
              background: 'var(--card-bg, #fff)',
              color: 'var(--text-primary)',
              fontWeight: '700',
              border: '1px solid var(--border-color)',
              padding: '10px 18px',
              borderRadius: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap',
              textDecoration: 'none'
            }}
          >
            <i className="fa-solid fa-arrow-left" style={{ color: 'var(--c-brand)' }}></i>
            <span>Back to Drives</span>
          </Link>
        </div>
      </div>

      {/* KPI Statistical Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '16px' }}>
        <div className="card" style={{ padding: '16px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '10px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-users"></i>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', textTransform: 'uppercase' }}>Total Applied</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{totalApplicants}</div>
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '10px', background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-spinner"></i>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', textTransform: 'uppercase' }}>In Progress</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{inProgressCount}</div>
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '10px', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-award"></i>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', textTransform: 'uppercase' }}>Selected</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{selectedCount}</div>
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '10px', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-xmark"></i>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', textTransform: 'uppercase' }}>Rejected</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{rejectedCount}</div>
          </div>
        </div>
      </div>

      {/* Candidates Table */}
      <div className="card" style={{ padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }}>
        <div style={{ marginBottom: '16px' }}>
          <div style={{ marginBottom: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              Candidates and rounds
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>
              Move candidates through rounds and issue offers.
            </p>
          </div>
          <ListFilters
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search candidate, roll no, or company..."
            statusChips={[
              { value: 'All', label: 'All Statuses', count: counts?.all },
              { value: 'Applied', label: 'Applied', count: counts?.Applied },
              { value: 'Shortlisted', label: 'Shortlisted', count: counts?.Shortlisted },
              { value: 'In Progress', label: 'In Progress', count: counts?.['In Progress'] },
              { value: 'Selected', label: 'Selected', count: counts?.Selected },
              { value: 'Rejected', label: 'Rejected', count: counts?.Rejected },
            ]}
            activeStatus={statusFilter}
            onStatusChange={(val) => setFilter('status', val === 'All' ? '' : val)}
            onReset={resetFilters}
            onExport={handleExport}
            exporting={exporting}
            exportWarning={exportWarning}
            isTruncated={isTruncated}
            total={totalItems}
          />
        </div>

        <div className="table-responsive" style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Candidate Student</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Roll Number</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Cohort</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Current Round</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Status</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Evaluation Notes</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={7} rows={pageSize || 5} />
              ) : paginatedApps.length > 0 ? (
                paginatedApps.map(a => (
                  <tr key={a.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <strong style={{ color: 'var(--c-text-strong)', fontSize: '13px', display: 'block' }}>
                        {a.first_name} {a.last_name}
                      </strong>
                      <small style={{ color: 'var(--c-text-muted)' }}>{a.email}</small>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', fontWeight: '600', color: 'var(--c-brand)' }}>
                      {a.roll_number}
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--c-text-muted)' }}>
                      <div>{a.cohort_name}</div>
                      <div style={{ fontSize: '12px', color: a.eligible ? '#059669' : '#DC2626', fontWeight: 600 }}>
                        CGPA {Number(a.cgpa || 0).toFixed(2)} • {a.active_backlogs} BL • {a.eligibility_reason}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ background: 'var(--c-info-bg)', color: '#0369A1', padding: '4px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                        {a.current_round}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      {a.status === 'Selected' && (
                        <span style={{ background: 'var(--c-success-bg)', color: '#065F46', padding: '4px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                          Selected
                        </span>
                      )}
                      {a.status === 'Shortlisted' && (
                        <span style={{ background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', padding: '4px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                          Shortlisted
                        </span>
                      )}
                      {a.status === 'In Progress' && (
                        <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '4px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                          In Progress
                        </span>
                      )}
                      {a.status === 'Applied' && (
                        <span style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text)', padding: '4px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                          Applied
                        </span>
                      )}
                      {a.status === 'Rejected' && (
                        <span style={{ background: 'var(--c-danger-bg)', color: '#991B1B', padding: '4px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                          Rejected
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                      {a.remarks || '-'}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        {(a.resume_file_id || a.resume_url) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (a.resume_file_id) {
                                filesService.downloadFile(a.resume_file_id, a.resume_name || 'resume.pdf').catch(() => {});
                              } else {
                                window.open(a.resume_url, '_blank', 'noopener,noreferrer');
                              }
                            }}
                            className="btn-icon"
                            style={{
                              background: '#EFF6FF',
                              border: '1px solid #BFDBFE',
                              borderRadius: '6px',
                              padding: '5px 8px',
                              cursor: 'pointer',
                              color: '#1D4ED8'
                            }}
                            title={`Open Resume (${a.resume_name || 'PDF'})`}
                          >
                            <i className="fa-solid fa-file-pdf"></i>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenEval(a)}
                          className="btn-icon"
                          style={{
                            background: 'var(--c-surface-subtle)',
                            border: '1px solid var(--c-border)',
                            borderRadius: '6px',
                            padding: '5px 8px',
                            cursor: 'pointer',
                            color: 'var(--c-text)'
                          }}
                          title="Evaluate Candidate"
                        >
                          <i className="fa-solid fa-pen-to-square"></i>
                        </button>
                        {a.status === 'Selected' && (
                          <button
                            type="button"
                            onClick={() => handleIssueOffer(a)}
                            className="btn-icon"
                            style={{
                              background: 'var(--c-success-bg)',
                              border: '1px solid #A7F3D0',
                              borderRadius: '6px',
                              padding: '5px 8px',
                              cursor: 'pointer',
                              color: 'var(--c-success-fg)'
                            }}
                            title="Select & Issue Placement Offer"
                          >
                            <i className="fa-solid fa-award"></i>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: 'var(--c-text-muted)' }}>
                    No student candidate applications found.
                  </td>
                </tr>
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
          itemName="candidate applications"
        />
      </div>

      {/* Evaluate Candidate Modal */}
      {isEvalModalOpen && evalApp && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--c-surface)',
            borderRadius: '16px',
            maxWidth: '500px',
            width: '100%',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid var(--c-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--c-surface-subtle)'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  <i className="fa-solid fa-pen-to-square me-2" style={{ color: 'var(--c-brand)' }}></i>
                  Evaluate Candidate
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                  {evalApp.first_name} {evalApp.last_name} ({evalApp.roll_number})
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseEval}
                style={{ background: 'none', border: 'none', fontSize: '15px', color: 'var(--c-text-muted)', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSaveEval}>
              <div style={{ padding: '18px' }}>
                {(evalApp.resume_file_id || evalApp.resume_url) && (
                  <div style={{ marginBottom: '14px', padding: '10px 12px', background: '#EFF6FF', borderRadius: '8px', border: '1px solid #BFDBFE', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#1E3A8A' }}>
                      <i className="fa-solid fa-file-pdf me-2"></i>
                      {evalApp.resume_name || 'Candidate Resume'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        if (evalApp.resume_file_id) {
                          filesService.downloadFile(evalApp.resume_file_id, evalApp.resume_name || 'resume.pdf').catch(() => {});
                        } else {
                          window.open(evalApp.resume_url, '_blank', 'noopener,noreferrer');
                        }
                      }}
                    >
                      Open Resume
                    </button>
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Current Recruitment Round
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      placeholder="e.g. Round 2: Technical Interview"
                      value={evalData.current_round}
                      onChange={e => setEvalData({ ...evalData, current_round: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Candidate Status
                    </label>
                    <select
                      className="form-control"
                      value={evalData.status}
                      onChange={e => setEvalData({ ...evalData, status: e.target.value })}
                    >
                      {getAllowedNextStages(evalApp).map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Interviewer Remarks & Feedback
                    </label>
                    <textarea
                      rows="3"
                      className="form-control"
                      placeholder="Coding score, communication skills, technical depth..."
                      value={evalData.remarks}
                      onChange={e => setEvalData({ ...evalData, remarks: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--c-border)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '12px',
                background: 'var(--c-surface-subtle)'
              }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleCloseEval}
                  style={{ padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '8px 20px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  <i className="fa-solid fa-check me-1"></i> Save Evaluation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgPlacementsApplications;
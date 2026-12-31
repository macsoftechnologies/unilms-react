import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, useConfirmDialog } from '../../../components';
import { usePagedList } from '../../../hooks/usePagedList';
import admissionsService from '../../../services/admissions.service';
import academicsService from '../../../services/academics.service';
import filesService from '../../../services/files.service';
import { notify } from '../../../utils/notify';
import { approveApplicationWithDocCheck } from '../../../utils/approveApplication';

import { formatDate, formatDateTime } from '../../../utils/date';
const STANDARD_DOCUMENTS = [
  '10th Standard Marksheet',
  '12th / Diploma Certificate',
  'Transfer Certificate',
  'Caste / Quota Certificate',
  'Aadhaar / National ID Proof'
];

// D3: which documents must be in before an application can be approved (admins / admission set-up only).
const MandatoryDocsPanel = () => {
  const [cfg, setCfg] = useState(null);
  const [picked, setPicked] = useState([]);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const canEdit = (() => {
    try {
      const u = JSON.parse(localStorage.getItem('unilms_user') || 'null');
      return Boolean(u?.is_org_admin) || ['admin', 'campus_admin', 'super_admin'].includes(String(u?.role || '').toLowerCase())
        || (Array.isArray(u?.permissions) && u.permissions.includes('adm_setup'));
    } catch { return false; }
  })();
  useEffect(() => {
    admissionsService.getMandatoryDocuments()
      .then((r) => { setCfg(r); setPicked(r?.documentTypes || []); })
      .catch(() => setCfg(null));
  }, []);
  if (!cfg) return null;
  const save = async () => {
    setSaving(true);
    try {
      const r = await admissionsService.setMandatoryDocuments(picked);
      setCfg(r); setPicked(r.documentTypes || []); setOpen(false);
      notify('Mandatory documents saved.', 'success');
    } catch (err) {
      notify(err?.response?.data?.message || err?.message || 'Could not save.', 'error');
    } finally { setSaving(false); }
  };
  return (
    <div data-testid="mandatory-docs" style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '12px 16px', marginBottom: '16px', fontSize: '13px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div>
          <strong>Needed before approval:</strong>{' '}
          {(cfg.documentTypes || []).length ? cfg.documentTypes.join(', ') : 'none'}
          {cfg.isDefault && <span style={{ color: 'var(--c-text-muted)' }}> (default)</span>}
        </div>
        {canEdit && (
          <button type="button" className="btn btn-outline" onClick={() => setOpen((v) => !v)} style={{ padding: '4px 12px', fontSize: '12.5px', borderRadius: '6px' }}>
            {open ? 'Close' : 'Change'}
          </button>
        )}
      </div>
      {open && (
        <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', gap: '10px 18px', alignItems: 'center' }}>
          {(cfg.availableTypes || []).map((t) => (
            <label key={t} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="checkbox" checked={picked.includes(t)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, t] : p.filter((x) => x !== t)))} />
              {t}
            </label>
          ))}
          <button type="button" className="btn btn-primary" disabled={saving} onClick={save} style={{ padding: '5px 14px', fontSize: '12.5px', borderRadius: '6px' }}>
            {saving ? 'Saving...' : 'Save'}
          </button>
          <span style={{ color: 'var(--c-text-muted)', fontSize: '12px' }}>An admin can still approve without them by giving a reason (saved in the audit trail).</span>
        </div>
      )}
    </div>
  );
};

const OrgAdmissionsDocuments = () => {
  const { confirm, promptDialog, ConfirmDialog } = useConfirmDialog();
  const [programsList, setProgramsList] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);

  const {
    items: paginatedItems,
    total: totalItems,
    page: currentPage,
    pageSize,
    filters,
    counts,
    loading,
    setPage: setCurrentPage,
    setPageSize,
    setFilters,
    resetFilters,
    reload: reloadDocuments,
  } = usePagedList({
    fetcher: (params) => admissionsService.getDocuments(params),
    defaultPageSize: 25,
    withCounts: true,
  });
  const items = paginatedItems;

  // Scrutiny & Upload Modal State
  const [selectedScrutinyApp, setSelectedScrutinyApp] = useState(null);
  const [isScrutinyModalOpen, setIsScrutinyModalOpen] = useState(false);
  const [customDocType, setCustomDocType] = useState('');
  const [customDocFile, setCustomDocFile] = useState(null);
  const [savingCustomDoc, setSavingCustomDoc] = useState(false);
  const fileInputRefs = useRef({});

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const loadDocuments = useCallback(async () => {
    await reloadDocuments();
  }, [reloadDocuments]);

  useEffect(() => {
    academicsService.getPrograms().then((p) => setProgramsList(Array.isArray(p) ? p : [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedScrutinyApp) {
      const updatedApp = items.find((a) => a.id === selectedScrutinyApp.id);
      if (updatedApp) setSelectedScrutinyApp(updatedApp);
    }
  }, [items, selectedScrutinyApp]);

  const handleApprove = async (id) => {
    const targetApp = items.find(a => a.id === id) || selectedScrutinyApp;
    const candidateName = targetApp?.full_name || 'Candidate';
    const admNumber = targetApp?.adm_number || targetApp?.applicationNumber || 'N/A';
    const program = targetApp?.program || 'Degree Program';

    const confirmed = await confirm({
      title: 'Confirm Document Approval & Verification',
      message: `Authorize document scrutiny and approve admission eligibility for "${candidateName}"?`,
      details: [
        `Candidate Name: ${candidateName}`,
        `Application Number: ${admNumber}`,
        `Degree Program: ${program}`,
        'Result: Completes document verification and officially transitions the candidate to Approved status for enrollment.'
      ],
      confirmText: 'Yes, Authorize & Approve',
      variant: 'primary',
      icon: 'fa-solid fa-file-circle-check'
    });
    if (!confirmed) return false;

    try {
      const res = await admissionsService.updateDocumentVerification(id, { status: 'Verified' });
      if (res?.applicationApproved) {
        showToast(`All documents for "${candidateName}" successfully approved & verified!`);
        await loadDocuments();
        return true;
      }
      // D3: documents verified, but the application is not approved yet (mandatory documents missing).
      const approved = await approveApplicationWithDocCheck({ appId: id, candidateName, promptDialog });
      if (approved) showToast(`"${candidateName}" approved.`);
      await loadDocuments();
      return approved;
    } catch (e) {
      notify('Verification update failed: ' + (e.response?.data?.message || e.message), 'error');
      return false;
    }
  };

  const handleRequestResubmit = async (id) => {
    try {
      await admissionsService.updateDocumentVerification(id, {
        status: 'Action Required',
        remarks: 'Please re-upload clear scanned copies of required certificates.'
      });
      showToast('Document resubmission notification sent to applicant.');
      await loadDocuments();
    } catch (e) {
      notify('Notification failed: ' + (e.response?.data?.message || e.message), 'error');
    }
  };

  const handleOpenScrutiny = (app) => {
    setSelectedScrutinyApp(app);
    setCustomDocType('');
    setCustomDocFile(null);
    setIsScrutinyModalOpen(true);
  };

  const handleMarkSubmitted = async (applicationId, docType) => {
    try {
      await admissionsService.uploadDocument(applicationId, {
        documentType: docType,
        documentName: 'Physical Copy Verified (Not Uploaded)',
        fileId: null,
        status: 'Verified'
      });
      showToast(`${docType} marked as physical copy verified!`);
      await loadDocuments();
    } catch (err) {
      notify('Failed to mark document: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  const handleAddCustomDocument = async (e) => {
    e.preventDefault();
    const docName = customDocType.trim();
    if (!docName || !selectedScrutinyApp) return;
    setSavingCustomDoc(true);
    try {
      let uploadedFileId = null;
      if (customDocFile) {
        const uploaded = await filesService.uploadFile(customDocFile, 'document');
        uploadedFileId = uploaded?.id || null;
      }
      await admissionsService.uploadDocument(selectedScrutinyApp.id, {
        documentType: docName,
        documentName: customDocFile?.name || 'Physical Copy Verified (Not Uploaded)',
        fileId: uploadedFileId,
        status: 'Verified'
      });
      setCustomDocType('');
      setCustomDocFile(null);
      showToast(`Added "${docName}" to candidate documents!`);
      await loadDocuments();
    } catch (err) {
      notify('Failed to add certificate: ' + (err.response?.data?.message || err.message), 'error');
    } finally {
      setSavingCustomDoc(false);
    }
  };

  const handleFileSelect = async (applicationId, docType, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const uploaded = await filesService.uploadFile(file, 'document');
      await admissionsService.uploadDocument(applicationId, {
        documentType: docType,
        documentName: file.name,
        fileId: uploaded?.id || null,
        status: 'Under Review'
      });
      showToast(`Uploaded "${file.name}" for ${docType}`);
      await loadDocuments();
    } catch (err) {
      notify('Failed to upload document: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  const handleVerifySingleDoc = async (applicationId, docType) => {
    try {
      await admissionsService.updateDocumentVerification(applicationId, {
        documentType: docType,
        status: 'Verified'
      });
      showToast(`${docType} verified!`);
      await loadDocuments();
    } catch (err) {
      notify('Verification failed: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  const handleRejectSingleDoc = async (applicationId, docType) => {
    const reason = await promptDialog({
      title: 'Flag Document for Resubmission',
      message: `Reason for flagging "${docType}" for resubmission:`,
      placeholder: 'Enter reason...',
      confirmText: 'Flag Document',
    });
    if (!reason || !String(reason).trim()) return;
    try {
      await admissionsService.updateDocumentVerification(applicationId, {
        documentType: docType,
        status: 'Action Required',
        remarks: String(reason).trim(),
      });
      showToast(`${docType} flagged for resubmission.`);
      await loadDocuments();
    } catch (err) {
      notify('Action failed: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  const verifiedCount = counts?.Verified ?? items.filter((i) => i.status === 'Verified').length;
  const underReviewCount = counts?.['Under Review'] ?? items.filter((i) => i.status === 'Under Review').length;
  const actionRequiredCount = counts?.['Action Required'] ?? items.filter((i) => i.status === 'Action Required').length;
  const pendingUploadCount = counts?.['Not uploaded'] ?? items.filter((i) => i.status === 'Not uploaded' || i.uploaded_count === 0).length;

  return (
    <div className="admissions-documents-container">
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
            padding: '12px 20px',
            borderRadius: '10px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '13.5px',
            fontWeight: '600'
          }}
        >
          <i className="fa-solid fa-circle-check"></i>
          <span>{toastMsg}</span>
        </div>
      )}

      <ConfirmDialog />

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
                background: 'linear-gradient(135deg, #10B981, #059669)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)'
              }}
            >
              <i className="fa-solid fa-file-circle-check"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Document verification
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                Check and verify applicant documents.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <Link
              to="/unilms/org/admissions/applications"
              className="btn btn-primary"
              style={{
                padding: '8px 16px',
                fontSize: '13px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                borderRadius: '10px',
                textDecoration: 'none',
                background: 'var(--c-brand)',
                color: '#fff',
                fontWeight: '700'
              }}
            >
              <i className="fa-solid fa-table-list"></i> Applications List
            </Link>
          </div>
        </div>

        {/* Metric KPI Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '14px',
            marginBottom: '20px'
          }}
        >
          <div
            className="stat-card"
            style={{
              background: 'var(--card-bg, #fff)',
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
            }}
          >
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: 'rgba(16, 185, 129, 0.12)',
                color: 'var(--c-success-fg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '15px'
              }}
            >
              <i className="fa-solid fa-circle-check"></i>
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Fully Verified</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>{verifiedCount}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '600', marginTop: '2px' }}>Eligible for offer issue</div>
            </div>
          </div>

          <div
            className="stat-card"
            style={{
              background: 'var(--card-bg, #fff)',
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
            }}
          >
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: 'rgba(245, 158, 11, 0.12)',
                color: '#F59E0B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '15px'
              }}
            >
              <i className="fa-solid fa-clock-rotate-left"></i>
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Under Review</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>{underReviewCount}</div>
              <div style={{ fontSize: '12px', color: '#F59E0B', fontWeight: '600', marginTop: '2px' }}>Scrutiny desk active</div>
            </div>
          </div>

          <div
            className="stat-card"
            style={{
              background: 'var(--card-bg, #fff)',
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
            }}
          >
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: 'rgba(100, 116, 139, 0.12)',
                color: 'var(--c-text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '15px'
              }}
            >
              <i className="fa-solid fa-cloud-arrow-up"></i>
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Pending Upload</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>{pendingUploadCount}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', marginTop: '2px' }}>Awaiting candidate docs</div>
            </div>
          </div>

          <div
            className="stat-card"
            style={{
              background: 'var(--card-bg, #fff)',
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
            }}
          >
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.12)',
                color: 'var(--c-danger-fg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '15px'
              }}
            >
              <i className="fa-solid fa-triangle-exclamation"></i>
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Action Required</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>{actionRequiredCount}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', fontWeight: '600', marginTop: '2px' }}>Missing/blurred docs</div>
            </div>
          </div>
        </div>

        <MandatoryDocsPanel />

        {/* Filter and Search Bar */}
        <ListFilters
          filters={filters}
          onFiltersChange={setFilters}
          onReset={resetFilters}
          searchPlaceholder="Search applicant name, app number, email or phone..."
          programs={programsList}
          statusOptions={[
            { value: 'ALL', label: 'All Applications' },
            { value: 'Verified', label: 'Verified' },
            { value: 'Under Review', label: 'Under Review' },
            { value: 'Not uploaded', label: 'Not uploaded' },
            { value: 'Action Required', label: 'Action Required' },
          ]}
          counts={counts}
        />

        {/* Document Scrutiny Table */}
        <div
          className="table-container"
          style={{
            background: 'var(--card-bg, #ffffff)',
            borderRadius: '16px',
            border: '1px solid var(--border-color)',
            overflowX: 'auto',
            boxShadow: '0 4px 15px rgba(0,0,0,0.03)',
            WebkitOverflowScrolling: 'touch'
          }}
        >
          <table className="data-table" style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #F8FAFC)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>App Number</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Applicant &amp; Program</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Category</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Scrutiny Progress</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'right' }}>Scrutiny Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={pageSize || 5} />
              ) : paginatedItems.length > 0 ? (
                paginatedItems.map((app) => {
                  const verifiedCount = Number(app.verified_count || 0);
                  const reqCount = Number(app.required_count || 5);
                  const uploadedCount = Number(app.uploaded_count || (app.documents?.length || 0));
                  const isZeroDocs = uploadedCount === 0;
                  const docStatus = isZeroDocs ? 'Not uploaded' : app.status;
                  const isAppApproved = ['Approved', 'Offer Issued', 'Accepted', 'Enrolled'].includes(app.applicationStatus);

                  return (
                    <tr key={app.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span style={{ fontWeight: '700', color: 'var(--c-success-fg)', fontSize: '13px' }}>{app.adm_number}</span>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{formatDate(app.submitted_date)}</div>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--text-primary)' }}>{app.full_name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{app.program}</div>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span style={{ background: 'rgba(99, 102, 241, 0.08)', color: 'var(--c-brand)', padding: '3px 9px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>
                          {app.category}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', minWidth: '180px' }}>
                        {uploadedCount > 0 ? (
                          <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                              <span>{verifiedCount} of {uploadedCount} Uploads</span>
                              <span style={{ color: verifiedCount === uploadedCount ? '#059669' : '#D97706' }}>
                                {Math.round((verifiedCount / uploadedCount) * 100)}%
                              </span>
                            </div>
                            <div style={{ height: '6px', background: 'var(--c-surface-subtle)', borderRadius: '3px', overflow: 'hidden' }}>
                              <div
                                style={{
                                  width: `${Math.round((verifiedCount / uploadedCount) * 100)}%`,
                                  height: '100%',
                                  background: verifiedCount === uploadedCount ? '#10B981' : '#F59E0B',
                                  borderRadius: '3px',
                                  transition: 'width 0.3s ease'
                                }}
                              ></div>
                            </div>
                          </>
                        ) : (
                          <span style={{ color: 'var(--text-muted, #94A3B8)', fontSize: '13.5px', fontWeight: '600' }}>
                            —
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span
                          style={{
                            background:
                              docStatus === 'Verified'
                                ? 'rgba(16, 185, 129, 0.12)'
                                : docStatus === 'Under Review'
                                ? 'rgba(245, 158, 11, 0.12)'
                                : docStatus === 'Not uploaded'
                                ? 'rgba(148, 163, 184, 0.16)'
                                : 'rgba(239, 68, 68, 0.12)',
                            color:
                              docStatus === 'Verified'
                                ? '#059669'
                                : docStatus === 'Under Review'
                                ? '#D97706'
                                : docStatus === 'Not uploaded'
                                ? '#64748B'
                                : '#DC2626',
                            border:
                              docStatus === 'Verified'
                                ? '1px solid rgba(16, 185, 129, 0.25)'
                                : docStatus === 'Under Review'
                                ? '1px solid rgba(245, 158, 11, 0.25)'
                                : docStatus === 'Not uploaded'
                                ? '1px solid rgba(148, 163, 184, 0.35)'
                                : '1px solid rgba(239, 68, 68, 0.25)',
                            padding: '4px 10px',
                            borderRadius: '14px',
                            fontSize: '12px',
                            fontWeight: '700',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {docStatus === 'Verified' && <i className="fa-solid fa-circle-check me-1"></i>}
                          {docStatus === 'Under Review' && <i className="fa-solid fa-clock-rotate-left me-1"></i>}
                          {docStatus === 'Not uploaded' && <i className="fa-solid fa-cloud-arrow-up me-1"></i>}
                          {docStatus === 'Action Required' && <i className="fa-solid fa-triangle-exclamation me-1"></i>}
                          {docStatus}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenScrutiny(app)}
                            className="btn btn-sm"
                            style={{
                              padding: '5px 12px',
                              fontSize: '12px',
                              background: 'rgba(99, 102, 241, 0.1)',
                              color: 'var(--c-brand)',
                              border: '1px solid rgba(99, 102, 241, 0.25)',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              fontWeight: '700',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                            title="Inspect Documents & Upload"
                          >
                            <i className="fa-solid fa-folder-open"></i>
                            <span>Inspect &amp; Upload</span>
                          </button>

                          {!isAppApproved ? (
                            <button
                              type="button"
                              onClick={() => handleApprove(app.id)}
                              className="btn btn-sm btn-success"
                              style={{
                                padding: '5px 12px',
                                fontSize: '12px',
                                background: '#10B981',
                                color: '#fff',
                                border: 'none',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                fontWeight: '700',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                              title="Approve Application"
                            >
                              <i className="fa-solid fa-check"></i>
                              <span>Approve</span>
                            </button>
                          ) : (
                            <span style={{ color: 'var(--c-success-fg)', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <i className="fa-solid fa-check-double"></i> {app.applicationStatus || 'Approved'}
                            </span>
                          )}

                          {app.status !== 'Action Required' && !isAppApproved && (
                            <button
                              type="button"
                              onClick={() => handleRequestResubmit(app.id)}
                              style={{
                                padding: '5px 10px',
                                fontSize: '12px',
                                borderRadius: '8px',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                background: 'rgba(239, 68, 68, 0.08)',
                                color: 'var(--c-danger-fg)',
                                cursor: 'pointer',
                                fontWeight: '600'
                              }}
                              title="Request Re-upload"
                            >
                              <i className="fa-solid fa-rotate-left"></i> Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-folder-open" style={{ fontSize: '32px', opacity: 0.3, marginBottom: '10px', display: 'block' }}></i>
                    No document applications found matching the selected filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="applications"
          />
        </div>
      </section>

      {/* ================= DOCUMENT SCRUTINY & UPLOAD MODAL ================= */}
      {isScrutinyModalOpen && selectedScrutinyApp && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsScrutinyModalOpen(false);
          }}
        >
          <div
            style={{
              background: 'var(--c-surface)',
              borderRadius: '20px',
              maxWidth: '780px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden',
              animation: 'modalFadeIn 0.2s ease-out'
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, #090E1A 0%, #111A33 35%, #182852 70%, #203A78 100%)',
                color: '#fff',
                padding: '20px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span
                  style={{
                    background: 'rgba(129, 140, 248, 0.18)',
                    border: '1px solid rgba(129, 140, 248, 0.3)',
                    color: '#C7D2FE',
                    fontSize: '12px',
                    fontWeight: '700',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.4px',
                    display: 'inline-block',
                    marginBottom: '4px'
                  }}
                >
                  Statutory Scrutiny Desk
                </span>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', fontFamily: "var(--font-sans)" }}>
                  Applicant Document Verification
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsScrutinyModalOpen(false)}
                style={{
                  background: 'rgba(255, 255, 255, 0.15)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  color: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '13.5px'
                }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Applicant Summary Banner */}
            <div
              style={{
                padding: '16px 24px',
                background: 'var(--c-surface-subtle)',
                borderBottom: '1px solid var(--c-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  {selectedScrutinyApp.full_name}
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                  <strong style={{ color: 'var(--c-brand)' }}>{selectedScrutinyApp.adm_number}</strong> &bull; {selectedScrutinyApp.program} &bull; <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '1px 6px', borderRadius: '4px', fontWeight: '700', fontSize: '12px' }}>{selectedScrutinyApp.category}</span>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Scrutiny Standing</span>
                <div style={{ fontSize: '13.5px', fontWeight: '700', color: selectedScrutinyApp.status === 'Verified' ? '#059669' : '#D97706' }}>
                  {selectedScrutinyApp.status}
                </div>
              </div>
            </div>

            {/* Modal Body - Document Checklist */}
            <div style={{ padding: '18px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '10px', padding: '10px 14px', fontSize: '12px', color: '#166534', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-circle-info" style={{ color: 'var(--c-success-fg)', fontSize: '14px' }}></i>
                <span><strong>Optional Document Policy:</strong> Uploading certificates is optional. If documents are verified offline or pending, you can still proceed to authorize and approve the admission.</span>
              </div>

              <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px', marginTop: '4px', marginBottom: '4px' }}>
                Applicant Document Checklist (Check Physical Submission or Upload Copy)
              </div>

              {[
                ...STANDARD_DOCUMENTS,
                ...(selectedScrutinyApp.documents || [])
                  .map((d) => d.documentType)
                  .filter((t) => t && !STANDARD_DOCUMENTS.includes(t))
              ].map((docType) => {
                const uploadedDoc = (selectedScrutinyApp.documents || []).find(
                  (d) => d.documentType === docType
                );
                const isVerified = uploadedDoc?.status === 'Verified';
                const isActionRequired = uploadedDoc?.status === 'Action Required';
                const isUnderReview = uploadedDoc && uploadedDoc.status !== 'Verified' && uploadedDoc.status !== 'Action Required';
                const isUploaded = Boolean(uploadedDoc);

                return (
                  <div
                    key={docType}
                    style={{
                      border: '1px solid',
                      borderColor: isVerified ? 'rgba(16, 185, 129, 0.4)' : (isActionRequired ? 'rgba(239, 68, 68, 0.4)' : (isUploaded ? '#CBD5E1' : '#E2E8F0')),
                      background: isVerified ? 'rgba(16, 185, 129, 0.03)' : (isActionRequired ? 'rgba(239, 68, 68, 0.03)' : '#FFFFFF'),
                      borderRadius: '12px',
                      padding: '14px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '220px' }}>
                      <input
                        type="checkbox"
                        checked={isUploaded}
                        disabled={isUploaded}
                        onChange={() => {
                          if (!isUploaded) handleMarkSubmitted(selectedScrutinyApp.id, docType);
                        }}
                        title={isUploaded ? 'Submitted' : 'Check to mark physical copy submitted & verified'}
                        style={{ width: '17px', height: '17px', accentColor: '#10B981', cursor: isUploaded ? 'default' : 'pointer', flexShrink: 0 }}
                      />
                      <div
                        style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: '10px',
                          background: isVerified ? 'rgba(16, 185, 129, 0.12)' : (isUploaded ? 'rgba(99, 102, 241, 0.12)' : 'rgba(148, 163, 184, 0.15)'),
                          color: isVerified ? '#10B981' : (isUploaded ? '#4F46E5' : '#94A3B8'),
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '14px'
                        }}
                      >
                        <i className={`fa-solid ${isVerified ? 'fa-circle-check' : (isUploaded ? 'fa-file-pdf' : 'fa-file-arrow-up')}`}></i>
                      </div>
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                          {docType}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          {isUploaded ? (
                            <>
                              <span><i className={`fa-solid ${uploadedDoc.fileId ? 'fa-paperclip' : 'fa-clipboard-check'} me-1`}></i> {uploadedDoc.documentName || `${docType}.pdf`}</span>
                              {uploadedDoc.fileId && (
                                <button
                                  type="button"
                                  onClick={() => filesService.downloadFile(uploadedDoc.fileId, uploadedDoc.documentName || `${docType}.pdf`)}
                                  style={{ background: 'transparent', border: 'none', color: 'var(--c-brand)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                                >
                                  Download
                                </button>
                              )}
                              {isVerified && (uploadedDoc.verifiedBy || uploadedDoc.verifiedAt) && (
                                <span style={{ color: 'var(--c-success-fg)' }}>
                                  <i className="fa-solid fa-user-check me-1"></i>
                                  Verified{uploadedDoc.verifiedBy ? ` by ${uploadedDoc.verifiedBy}` : ''}{uploadedDoc.verifiedAt ? ` on ${formatDateTime(uploadedDoc.verifiedAt)}` : ''}
                                </span>
                              )}
                            </>
                          ) : (
                            <span><i className="fa-solid fa-circle-info me-1" style={{ color: 'var(--c-text-muted)' }}></i> Not Uploaded (Optional)</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {/* Status Tag */}
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: '10px',
                          fontSize: '12px',
                          fontWeight: '700',
                          background: isVerified ? 'rgba(16, 185, 129, 0.12)' : (isActionRequired ? 'rgba(239, 68, 68, 0.12)' : (isUploaded ? 'rgba(245, 158, 11, 0.12)' : 'rgba(148, 163, 184, 0.15)')),
                          color: isVerified ? '#059669' : (isActionRequired ? '#DC2626' : (isUploaded ? '#D97706' : '#64748B'))
                        }}
                      >
                        {isVerified ? 'Verified' : (isActionRequired ? 'Action Required' : (isUploaded ? 'Under Review' : 'Missing'))}
                      </span>

                      {/* Hidden File Input */}
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        ref={(el) => (fileInputRefs.current[docType] = el)}
                        style={{ display: 'none' }}
                        onChange={(e) => handleFileSelect(selectedScrutinyApp.id, docType, e)}
                      />

                      {/* Upload / Re-upload Button */}
                      <button
                        type="button"
                        onClick={() => fileInputRefs.current[docType]?.click()}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '7px',
                          border: '1px solid var(--c-border)',
                          background: 'var(--c-surface)',
                          color: 'var(--c-text)',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                        title={isUploaded ? 'Re-upload Document' : 'Upload Document'}
                      >
                        <i className="fa-solid fa-cloud-arrow-up" style={{ color: 'var(--c-brand)' }}></i>
                        {isUploaded ? 'Re-upload' : 'Upload'}
                      </button>

                      {/* Verify Single Doc Button */}
                      {isUploaded && !isVerified && (
                        <button
                          type="button"
                          onClick={() => handleVerifySingleDoc(selectedScrutinyApp.id, docType)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '7px',
                            border: 'none',
                            background: '#10B981',
                            color: '#FFFFFF',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                          title="Verify Document"
                        >
                          <i className="fa-solid fa-check"></i>
                          Verify
                        </button>
                      )}

                      {/* Flag Re-upload Button */}
                      {isUploaded && !isActionRequired && (
                        <button
                          type="button"
                          onClick={() => handleRejectSingleDoc(selectedScrutinyApp.id, docType)}
                          style={{
                            padding: '5px 8px',
                            borderRadius: '7px',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            background: 'rgba(239, 68, 68, 0.08)',
                            color: 'var(--c-danger-fg)',
                            fontSize: '12px',
                            fontWeight: '600',
                            cursor: 'pointer'
                          }}
                          title="Flag Issue / Request Re-upload"
                        >
                          <i className="fa-solid fa-flag"></i>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Add Other / Custom Certificate Type */}
              <form
                onSubmit={handleAddCustomDocument}
                style={{
                  marginTop: '6px',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  border: '1.5px dashed var(--c-border)',
                  background: 'var(--c-surface-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                  <i className="fa-solid fa-plus-circle me-1" style={{ color: 'var(--c-brand)' }}></i> Add Other Certificate / Document
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={customDocType}
                    onChange={(e) => setCustomDocType(e.target.value)}
                    placeholder="Type certificate name (e.g. Migration, Income, Conduct, Study Certificate)"
                    className="form-control"
                    style={{ flex: '1 1 240px', height: '38px', borderRadius: '8px', fontSize: '13px', border: '1px solid var(--c-border)', padding: '0 12px', background: 'var(--c-surface)' }}
                  />
                  <label
                    style={{
                      height: '38px',
                      padding: '0 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--c-border)',
                      background: 'var(--c-surface)',
                      fontSize: '12px',
                      fontWeight: '600',
                      color: 'var(--c-text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      cursor: 'pointer'
                    }}
                    title="Optional: Attach scanned file"
                  >
                    <i className="fa-solid fa-paperclip"></i>
                    {customDocFile ? customDocFile.name.slice(0, 18) : 'Attach File (Opt)'}
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      style={{ display: 'none' }}
                      onChange={(e) => setCustomDocFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={savingCustomDoc || !customDocType.trim()}
                    style={{
                      height: '38px',
                      padding: '0 16px',
                      borderRadius: '8px',
                      border: 'none',
                      background: customDocType.trim() ? '#4F46E5' : '#CBD5E1',
                      color: '#FFFFFF',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      cursor: customDocType.trim() ? 'pointer' : 'not-allowed'
                    }}
                  >
                    {savingCustomDoc ? 'Saving...' : 'Add & Save'}
                  </button>
                </div>
              </form>
            </div>

            {/* Modal Footer Actions */}
            <div
              style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--c-border)',
                background: 'var(--c-surface-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <button
                type="button"
                onClick={() => setIsScrutinyModalOpen(false)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: '1px solid var(--c-border)',
                  background: 'var(--c-surface)',
                  color: 'var(--c-text)',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Close Desk
              </button>

              <button
                type="button"
                onClick={async () => {
                  const approved = await handleApprove(selectedScrutinyApp.id);
                  if (approved) setIsScrutinyModalOpen(false);
                }}
                style={{
                  padding: '8px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#10B981',
                  color: '#FFFFFF',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
                }}
              >
                <i className="fa-solid fa-check-double"></i>
                Approve &amp; Verify All Documents
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgAdmissionsDocuments;

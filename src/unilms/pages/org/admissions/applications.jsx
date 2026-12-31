import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog, IndianDateInput } from '../../../components';
import { usePagedList } from '../../../hooks/usePagedList';

import admissionsService from '../../../services/admissions.service';
import academicsService from '../../../services/academics.service';
import { notify } from '../../../utils/notify';
import { approveApplicationWithDocCheck } from '../../../utils/approveApplication';

const readResizedPhotoDataUrl = (file, maxSize = 240) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

const OrgAdmissionsApplications = () => {
  // Enterprise Confirmation Dialog Hook
  const { confirm, promptDialog, ConfirmDialog } = useConfirmDialog();

  const [programsList, setProgramsList] = useState([]);
  const [departmentsList, setDepartmentsList] = useState([]);
  const [regulationsList, setRegulationsList] = useState([]);
  const [exporting, setExporting] = useState(false);

  const {
    items: rawApps,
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
    reload: fetchApplications,
  } = usePagedList({
    fetcher: (params) => admissionsService.getApplications(params),
    defaultPageSize: 25,
    defaultSort: 'createdAt:desc',
    withCounts: true,
  });

  const paginatedApps = useMemo(
    () =>
      (Array.isArray(rawApps) ? rawApps : []).map((a) => ({
        id: a.id,
        adm_number: a.applicationNumber || a.adm_number,
        full_name: a.fullName || a.full_name,
        photo_url: a.photoUrl || a.photo_url || '',
        phone: a.phone,
        email: a.email,
        program_id: a.programId || a.program_id,
        program_name: a.programName || a.program?.name || a.program_name || 'B.Tech CSE',
        regulation_id: a.regulationId || a.regulation?.id || '',
        regulation_code: a.regulation?.code || '',
        admission_category: a.admissionCategory || a.admission_category || 'General',
        status: a.status || 'Submitted',
        created_at: a.createdAt ? new Date(a.createdAt).toLocaleDateString('en-GB') : a.created_at || '—',
        qualification: a.qualification || '',
        board: a.board || '',
        passing_year: a.passingYear || a.passing_year || '',
        marks: a.marks ? `${a.marks}%` : a.marks || '',
        offer_letter_sent: a.offerLetterSent || a.offer_letter_sent || false,
      })),
    [rawApps],
  );
  const applications = paginatedApps;
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [isEditingAcademic, setIsEditingAcademic] = useState(false);
  const [academicForm, setAcademicForm] = useState({
    full_name: '',
    admission_category: 'General',
    email: '',
    phone: '',
    dob: '',
    gender: '',
    parent_name: '',
    parent_phone: '',
    program_id: '',
    photo_url: '',
    regulation_id: '',
    qualification: '',
    board: '',
    passing_year: '',
    marks: ''
  });
  const [savingAcademic, setSavingAcademic] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleOpenAppDetails = (app) => {
    setSelectedApp(app);
    setIsEditingAcademic(false);
    setAcademicForm({
      full_name: app.full_name || '',
      admission_category: app.admission_category || 'General',
      email: app.email || '',
      phone: app.phone || '',
      dob: app.dob ? String(app.dob).slice(0, 10) : '',
      gender: app.gender || '',
      parent_name: app.parent_name || app.parentName || '',
      parent_phone: app.parent_phone || app.parentPhone || '',
      program_id: app.program_id || '',
      photo_url: app.photo_url || '',
      regulation_id: app.regulation_id || '',
      qualification: app.qualification || '',
      board: app.board || '',
      passing_year: app.passing_year || '',
      marks: (app.marks || '').replace('%', '')
    });
  };

  const handleSaveAcademic = async (e) => {
    e.preventDefault();
    if (!selectedApp) return;
    try {
      setSavingAcademic(true);
      const selectedProg = programsList.find(p => p.id === academicForm.program_id);
      await admissionsService.updateApplication(selectedApp.id, {
        fullName: academicForm.full_name.trim(),
        admissionCategory: academicForm.admission_category || 'General',
        email: academicForm.email?.trim() || null,
        phone: academicForm.phone.trim(),
        dob: academicForm.dob || null,
        gender: academicForm.gender || null,
        parentName: academicForm.parent_name?.trim() || null,
        parentPhone: academicForm.parent_phone?.trim() || null,
        programId: academicForm.program_id || undefined,
        programName: selectedProg?.name || undefined,
        photoUrl: academicForm.photo_url || null,
        regulationId: academicForm.regulation_id || null,
        qualification: academicForm.qualification || null,
        board: academicForm.board || null,
        passing_year: academicForm.passing_year || null,
        marks: academicForm.marks || null
      });
      const matchedReg = regulationsList.find(r => r.id === academicForm.regulation_id);
      showToast('Application details updated successfully!');
      setSelectedApp(prev => ({
        ...prev,
        full_name: academicForm.full_name.trim() || prev.full_name,
        admission_category: academicForm.admission_category || prev.admission_category,
        email: academicForm.email?.trim() || '',
        phone: academicForm.phone.trim() || prev.phone,
        program_id: academicForm.program_id || prev.program_id,
        program_name: selectedProg?.name || prev.program_name,
        photo_url: academicForm.photo_url || '',
        regulation_id: academicForm.regulation_id || '',
        regulation_code: matchedReg?.code || '',
        qualification: academicForm.qualification || '',
        board: academicForm.board || '',
        passing_year: academicForm.passing_year || '',
        marks: academicForm.marks ? `${academicForm.marks}%` : ''
      }));
      setIsEditingAcademic(false);
      fetchApplications();
    } catch (err) {
      notify('Failed to update academic details: ' + (err.response?.data?.message || err.message), 'error');
    } finally {
      setSavingAcademic(false);
    }
  };

  const fetchPrograms = async () => {
    try {
      const [depts, progs, regs] = await Promise.all([
        academicsService.getDepartments().catch(() => []),
        academicsService.getPrograms(),
        academicsService.getRegulations().catch(() => []),
      ]);
      setDepartmentsList(Array.isArray(depts) ? depts : []);
      setProgramsList(Array.isArray(progs) ? progs : []);
      setRegulationsList(Array.isArray(regs) ? regs : (regs?.data || []));
    } catch (e) {
      console.warn('Programs load error:', e);
    }
  };

  useEffect(() => {
    fetchApplications();
    fetchPrograms();
  }, []);

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedApp(null);
        setIsManualModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [formData, setFormData] = useState({
    full_name: '',
    photo_url: '',
    phone: '',
    email: '',
    program_id: '',
    program_name: '',
    regulation_id: '',
    admission_category: 'General'
  });

  const handleOpenManual = () => {
    setFormData({
      full_name: '',
      photo_url: '',
      phone: '',
      email: '',
      program_id: programsList.length > 0 ? programsList[0].id : '',
      program_name: programsList.length > 0 ? programsList[0].name : '',
      regulation_id: regulationsList.length > 0 ? regulationsList[0].id : '',
      admission_category: 'General',
      qualification: 'Higher Secondary (10+2)',
      board: '',
      passing_year: new Date().getFullYear(),
      marks: ''
    });
    setIsManualModalOpen(true);
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const selectedProg = programsList.find(p => p.id === formData.program_id);
    if (!selectedProg) {
      notify('Please select a valid degree program.', 'warning');
      return;
    }

    const confirmed = await confirm({
      title: 'Confirm Register New Admission Candidate',
      message: `Submit direct admission application for "${formData.full_name}"?`,
      details: [
        `Candidate Name: ${formData.full_name}`,
        `Program: ${selectedProg.name} (${selectedProg.code})`,
        `Contact Phone: ${formData.phone}`,
        `Email: ${formData.email || 'Not Provided'}`,
        `Category: ${formData.admission_category}`
      ],
      confirmText: 'Yes, Submit Application',
      variant: 'primary',
      icon: 'fa-solid fa-user-plus'
    });
    if (!confirmed) return;

    try {
      await admissionsService.createApplication({
        fullName: formData.full_name,
        photoUrl: formData.photo_url || null,
        phone: formData.phone,
        email: formData.email?.trim() || null,
        programId: selectedProg.id,
        programName: selectedProg.name,
        regulationId: formData.regulation_id || null,
        admissionCategory: formData.admission_category === 'General' ? 'General Merit' : formData.admission_category,
        admissionType: formData.admission_type || 'REGULAR',
        entrySemester: formData.admission_type === 'LATERAL_ENTRY' ? Number(formData.entry_semester || 3) : 1,
        qualification: formData.qualification || null,
        board: formData.board || null,
        passingYear: formData.passing_year ? parseInt(formData.passing_year, 10) : null,
        marks: formData.marks ? parseFloat(formData.marks) : null,
        consentAccepted: Boolean(formData.consent_accepted),
      });
      setIsManualModalOpen(false);
      showToast('Application registered successfully!');
      fetchApplications();
    } catch (err) {
      console.error('Submit application error:', err);
      notify(err.response?.data?.message || err.message || 'Failed to submit application', 'error');
    }
  };

  const handleUpdateStatus = async (appId, newStatus) => {
    const app = applications.find(a => a.id === appId) || selectedApp;
    const isApprove = newStatus === 'Approved';
    const isReject = newStatus === 'Rejected';

    const confirmed = await confirm({
      title: `Confirm Admission Status: ${newStatus}`,
      message: `Change application status of "${app?.full_name || 'Candidate'}" to ${newStatus}?`,
      details: isApprove 
        ? 'Approving the candidate generates official provisional admission credentials and opens enrollment onboarding.'
        : `Applicant status will transition to ${newStatus}.`,
      confirmText: `Yes, ${newStatus === 'Approved' ? 'Approve Admission' : `Mark as ${newStatus}`}`,
      variant: isApprove ? 'success' : isReject ? 'danger' : 'warning',
      icon: isApprove ? 'fa-solid fa-circle-check' : 'fa-solid fa-user-pen'
    });
    if (!confirmed) return;

    // D3: approvals go through the mandatory-documents check (admin may approve anyway with a reason).
    if (isApprove) {
      const ok = await approveApplicationWithDocCheck({ appId, candidateName: app?.full_name, promptDialog });
      if (ok) fetchApplications();
      return;
    }
    try {
      await admissionsService.updateApplicationStatus(appId, newStatus);
      fetchApplications();
    } catch (err) {
      console.error('Update status error:', err);
      notify(err.response?.data?.message || err.message || 'Failed to update status', 'error');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Submitted':
        return { bg: 'rgba(59, 130, 246, 0.12)', color: '#2563EB', border: '1px solid rgba(59, 130, 246, 0.25)' };
      case 'Under Review':
        return { bg: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning-fg)', border: '1px solid rgba(245, 158, 11, 0.25)' };
      case 'Approved':
        return { bg: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', border: '1px solid rgba(16, 185, 129, 0.25)' };
      case 'Documents Pending':
        return { bg: 'rgba(239, 68, 68, 0.12)', color: 'var(--c-danger-fg)', border: '1px solid rgba(239, 68, 68, 0.25)' };
      default:
        return { bg: 'rgba(107, 114, 128, 0.12)', color: 'var(--c-text)', border: '1px solid rgba(107, 114, 128, 0.25)' };
    }
  };

  return (
    <>
      {/* Enterprise Confirmation Dialog */}
      <ConfirmDialog />

      {toastMsg && (
        <div style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 100000, background: '#10B981', color: '#fff', padding: '12px 20px', borderRadius: '10px', boxShadow: '0 8px 24px rgba(0,0,0,0.18)', fontWeight: '700', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <i className="fa-solid fa-circle-check"></i> {toastMsg}
        </div>
      )}

      <section className="view-section active">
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
              <i className="fa-solid fa-file-lines"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Applications
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Review and process applications.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenManual}
            style={{
              background: 'linear-gradient(135deg, #059669 0%, #0D9488 100%)',
              color: '#ffffff',
              fontWeight: '700',
              border: 'none',
              padding: '10px 18px',
              borderRadius: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(5, 150, 105, 0.25)',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-plus"></i>
            <span>Manual Application</span>
          </button>
          <Link
            to="/unilms/org/admissions/leads"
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
            <i className="fa-solid fa-users" style={{ color: '#0D9488' }}></i>
            <span>Leads CRM</span>
          </Link>
          </div>
        </div>

        {/* Search & Filters */}
        <ListFilters
          filters={filters}
          onFiltersChange={setFilters}
          onReset={resetFilters}
          searchPlaceholder="Search by app number, name, email or phone..."
          departments={departmentsList}
          programs={programsList}
          showDateRange
          statusOptions={[
            { value: 'ALL', label: 'All' },
            { value: 'Submitted', label: 'Submitted' },
            { value: 'Under Review', label: 'Under Review' },
            { value: 'Documents Pending', label: 'Docs Pending' },
            { value: 'Approved', label: 'Approved' },
            { value: 'Offer Issued', label: 'Offer Issued' },
            { value: 'Accepted', label: 'Accepted' },
            { value: 'Enrolled', label: 'Enrolled' },
            { value: 'Rejected', label: 'Rejected' },
          ]}
          counts={counts}
          exporting={exporting}
          onExport={async (fmt) => {
            try {
              setExporting(true);
              await downloadTableExport('/admissions/applications/export', { ...filters, format: fmt }, `admissions_applications.${fmt}`);
            } finally {
              setExporting(false);
            }
          }}
        />

        <div className="table-container" style={{ background: 'var(--card-bg, #ffffff)', borderRadius: '14px', border: '1px solid var(--border-color)', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table className="data-table" style={{ width: '100%', minWidth: '620px', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #F8FAFC)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>App Number</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Applicant Name</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Program (Snapshot)</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Category</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Status</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Date Applied</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={7} rows={pageSize || 5} />
              ) : paginatedApps.length > 0 ? (
                paginatedApps.map((app) => {
                  const badge = getStatusBadge(app.status);
                  return (
                    <tr key={app.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <strong style={{ color: 'var(--c-brand)', fontSize: '13px' }}>{app.adm_number}</strong>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <strong style={{ color: 'var(--text-primary)', fontSize: '13.5px', display: 'block' }}>{app.full_name}</strong>
                        <small style={{ color: 'var(--text-muted)' }}>{app.phone}</small>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: '13px' }}>
                        {app.program_name}
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '3px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                          {app.admission_category}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span style={{ background: badge.bg, color: badge.color, border: badge.border, padding: '4px 10px', borderRadius: '16px', fontSize: '12px', fontWeight: '600' }}>
                          {app.status}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: '13px' }}>
                        {app.created_at}
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', textAlign: 'right' }}>
                        <div className="action-buttons" style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            type="button"
                            className="btn-icon text-primary"
                            title="View Application"
                            onClick={() => handleOpenAppDetails(app)}
                            style={{ background: 'rgba(124, 58, 237, 0.1)', border: '1px solid rgba(124, 58, 237, 0.25)', color: 'var(--c-brand)', width: '32px', height: '32px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <i className="fa-solid fa-eye"></i>
                          </button>
                          <Link
                            to={`/unilms/org/admissions/documents?search=${encodeURIComponent(app.application_number || app.full_name)}`}
                            className="btn-icon text-success"
                            title="Document Scrutiny & Approval"
                            style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', color: 'var(--c-success-fg)', width: '32px', height: '32px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}
                          >
                            <i className="fa-solid fa-folder-open"></i>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-folder-open" style={{ fontSize: '26px', marginBottom: '8px', display: 'block', opacity: 0.4 }}></i>
                    No applications found. Click <strong>Manual Application</strong> to create one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Standardized Table Pagination */}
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

      {/* ================= MANUAL APPLICATION RIGHT-SIDE DRAWER ================= */}
      <div
        className={`drawer-overlay ${isManualModalOpen ? 'active' : ''}`}
        id="manualAppModal"
        onClick={(e) => {
          if (e.target.id === 'manualAppModal') setIsManualModalOpen(false);
        }}
        style={{ zIndex: 9999 }}
      >
        <div
          className="drawer-content"
          style={{
            maxWidth: '540px',
            borderTopLeftRadius: '24px',
            borderBottomLeftRadius: '24px',
            background: 'var(--c-surface)'
          }}
        >
          <div
            className="drawer-header"
            style={{
              background: 'var(--c-brand)',
              color: '#fff',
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
            <h3 style={{ margin: 0, fontSize: '15px', color: '#fff', fontWeight: '700' }}>
              <i className="fa-solid fa-user-plus me-2" style={{ marginRight: '8px' }}></i> New Manual Application
            </h3>
            <button
              type="button"
              className="btn-close"
              onClick={() => setIsManualModalOpen(false)}
              style={{
                background: 'rgba(255,255,255,0.22)',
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
              title="Close"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>

          <form onSubmit={handleManualSubmit} style={{ display: 'flex', flexDirection: 'column', height: 'calc(100% - 76px)' }}>
            <div className="drawer-body" style={{ flexGrow: 1, padding: '16px 20px', overflowY: 'auto', background: 'var(--c-surface)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '18px', padding: '12px 14px', borderRadius: '12px', border: '1.5px dashed var(--c-border)', background: 'var(--c-surface-subtle)' }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '12px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0, border: '1px solid #DDD6FE' }}>
                  {formData.photo_url ? (
                    <img src={formData.photo_url} alt="Student" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <i className="fa-solid fa-user-graduate" style={{ fontSize: '22px' }}></i>
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontWeight: '600', fontSize: '13px', display: 'block', color: 'var(--c-text)', marginBottom: '4px' }}>
                    Student Photo (Optional)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '8px', background: 'var(--c-surface)', border: '1.5px solid #D1D5DB', fontSize: '12px', fontWeight: '600', color: 'var(--c-text)', cursor: uploadingPhoto ? 'wait' : 'pointer' }}>
                      <i className={`fa-solid ${uploadingPhoto ? 'fa-spinner fa-spin' : 'fa-camera'}`}></i>
                      {uploadingPhoto ? 'Uploading...' : (formData.photo_url ? 'Change Photo' : 'Upload Photo')}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingPhoto}
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingPhoto(true);
                          try {
                            const url = await readResizedPhotoDataUrl(file);
                            setFormData((prev) => ({ ...prev, photo_url: url }));
                            showToast('Student photo ready!');
                          } catch (err) {
                            notify('Failed to process photo: ' + (err.message || 'Invalid image'), 'error');
                          } finally {
                            setUploadingPhoto(false);
                          }
                        }}
                      />
                    </label>
                    {formData.photo_url && (
                      <button
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, photo_url: '' }))}
                        style={{ background: 'transparent', border: 'none', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Applicant Full Name *</label>
                <input
                  type="text"
                  required
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  placeholder="e.g. Rahul Sharma"
                  className="form-control"
                  style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
                <div>
                  <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Phone Number *</label>
                  <input
                    type="tel"
                    required
                    pattern="[0-9]{10}"
                    maxLength="10"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="9876543210"
                    className="form-control"
                    style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Email Address</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="rahul@example.com"
                    className="form-control"
                    style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Applied Degree Program *</label>
                <select
                  required
                  value={formData.program_id}
                  onChange={(e) => {
                    const p = programsList.find(x => x.id === e.target.value);
                    setFormData({ ...formData, program_id: e.target.value, program_name: p?.name || '' });
                  }}
                  className="form-control"
                  style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                >
                  {programsList.length > 0 ? (
                    programsList.map(p => (
                      <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                    ))
                  ) : (
                    <option value="">-- Configure Programs in Academics first --</option>
                  )}
                </select>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Regulation</label>
                <select
                  value={formData.regulation_id || ''}
                  onChange={(e) => setFormData({ ...formData, regulation_id: e.target.value })}
                  className="form-control"
                  style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                >
                  <option value="">-- Select Regulation (e.g. R24 / R26) --</option>
                  {regulationsList.map(r => (
                    <option key={r.id} value={r.id}>{r.code} — {r.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Admission Category</label>
                <select
                  value={formData.admission_category}
                  onChange={(e) => setFormData({ ...formData, admission_category: e.target.value })}
                  className="form-control"
                  style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                >
                  <option value="General">General Merit</option>
                  <option value="Management Quota">Management Quota</option>
                  <option value="Sports / NCC">Sports / NCC Quota</option>
                  <option value="Scholarship">Merit Scholarship</option>
                </select>
              </div>

              <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--c-border)' }}>
                <h4 style={{ margin: '0 0 12px', fontSize: '12px', textTransform: 'uppercase', color: 'var(--c-text-muted)', fontWeight: '700', letterSpacing: '0.5px' }}>
                  Academic Background (Optional)
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Prior Qualification</label>
                    <select
                      value={formData.qualification}
                      onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                      className="form-control"
                      style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                    >
                      <option value="Higher Secondary (10+2)">Higher Secondary (10+2)</option>
                      <option value="CBSE Class XII">CBSE Class XII</option>
                      <option value="ICSE / ISC (10+2)">ICSE / ISC (10+2)</option>
                      <option value="State Board Intermediate (HSC)">State Board Intermediate (HSC)</option>
                      <option value="Polytechnic / Diploma">Polytechnic / Diploma</option>
                      <option value="Undergraduate Degree">Undergraduate Degree</option>
                      <option value="Other / Equivalent">Other / Equivalent</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Board / University</label>
                    <input
                      type="text"
                      value={formData.board}
                      onChange={(e) => setFormData({ ...formData, board: e.target.value })}
                      placeholder="e.g. CBSE / State Board"
                      className="form-control"
                      style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div>
                    <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Passing Year</label>
                    <input
                      type="number"
                      min="1990"
                      max="2030"
                      value={formData.passing_year}
                      onChange={(e) => setFormData({ ...formData, passing_year: e.target.value })}
                      className="form-control"
                      style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Marks %</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={formData.marks}
                      onChange={(e) => setFormData({ ...formData, marks: e.target.value })}
                      placeholder="e.g. 85.5"
                      className="form-control"
                      style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginTop: '12px' }}>
                  <div>
                    <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Admission Type</label>
                    <select
                      value={formData.admission_type || 'REGULAR'}
                      onChange={(e) => {
                        const t = e.target.value;
                        setFormData({
                          ...formData,
                          admission_type: t,
                          entry_semester: t === 'LATERAL_ENTRY' ? (formData.entry_semester && Number(formData.entry_semester) > 1 ? formData.entry_semester : 3) : 1,
                        });
                      }}
                      className="form-control"
                      style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                    >
                      <option value="REGULAR">Regular (Semester 1)</option>
                      <option value="LATERAL_ENTRY">Lateral Entry</option>
                    </select>
                  </div>
                  {formData.admission_type === 'LATERAL_ENTRY' && (
                    <div>
                      <label style={{ fontWeight: '600', fontSize: '13px', marginBottom: '6px', display: 'block', color: 'var(--c-text)' }}>Entry Semester</label>
                      <input
                        type="number"
                        min="2"
                        max="8"
                        value={formData.entry_semester || 3}
                        onChange={(e) => setFormData({ ...formData, entry_semester: Number(e.target.value || 3) })}
                        className="form-control"
                        style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '10px', border: '1.5px solid var(--c-border)', boxSizing: 'border-box' }}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="form-check mt-3 p-3 rounded" style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)' }}>
                <input
                  id="appDpdpConsent"
                  type="checkbox"
                  className="form-check-input"
                  checked={Boolean(formData.consent_accepted)}
                  onChange={(e) => setFormData({ ...formData, consent_accepted: e.target.checked })}
                  required
                />
                <label htmlFor="appDpdpConsent" className="form-check-label" style={{ fontSize: '12.5px', color: 'var(--c-text)', fontWeight: '600' }}>
                  Applicant (or Guardian if under 18) consents to the institution&apos;s Privacy Notice for admission &amp; academic processing (DPDP). *
                </label>
              </div>
            </div>

            <div className="drawer-footer" style={{ padding: '16px 28px', borderTop: '1px solid var(--c-border)', display: 'flex', gap: '10px', justifyContent: 'flex-end', background: 'var(--c-surface-subtle)' }}>
              <button type="button" className="btn btn-outline" onClick={() => setIsManualModalOpen(false)} style={{ padding: '10px 18px', borderRadius: '8px', border: '1.5px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', cursor: 'pointer', fontWeight: '600' }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" style={{ padding: '10px 22px', borderRadius: '8px', border: 'none', background: 'var(--c-brand)', color: '#fff', cursor: 'pointer', fontWeight: '600' }}>
                Submit Application
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ================= VIEW APPLICATION RIGHT-SIDE DRAWER (WITH UNCLIPPED CLOSE BUTTON) ================= */}
      <div
        className={`drawer-overlay ${selectedApp ? 'active' : ''}`}
        id="viewAppModal"
        onClick={(e) => {
          if (e.target.id === 'viewAppModal') setSelectedApp(null);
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
          {selectedApp && (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              
              {/* Sticky Unclipped Header with Visible Crossing Button */}
              <div
                className="drawer-header"
                style={{
                  background: 'var(--c-brand)',
                  color: '#fff',
                  padding: '20px 28px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderTopLeftRadius: '24px',
                  position: 'sticky',
                  top: 0,
                  zIndex: 10
                }}
              >
                <h3 style={{ margin: 0, fontSize: '15px', color: '#fff', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-id-card"></i> Application Profile
                </h3>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setSelectedApp(null)}
                  style={{
                    background: 'rgba(255,255,255,0.22)',
                    border: 'none',
                    borderRadius: '50%',
                    width: '32px',
                    height: '32px',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13.5px',
                    transition: 'background 0.2s'
                  }}
                  title="Close"
                  aria-label="Close"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="drawer-body" style={{ flexGrow: 1, padding: '16px 20px', overflowY: 'auto', background: 'var(--c-surface)' }}>
                <div style={{ textAlign: 'center', marginBottom: '22px' }}>
                  <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', marginBottom: '10px', overflow: 'hidden', border: '2px solid #DDD6FE' }}>
                    {selectedApp.photo_url ? (
                      <img src={selectedApp.photo_url} alt={selectedApp.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <i className="fa-solid fa-user"></i>
                    )}
                  </div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: '#1F2937' }}>{selectedApp.full_name}</h3>
                  <span style={{ marginTop: '6px', display: 'inline-block', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '4px 14px', borderRadius: '14px', fontSize: '12px', fontWeight: '700' }}>
                    {selectedApp.status}
                  </span>
                </div>

                <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px', marginBottom: '18px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '13px' }}>
                    <div>
                      <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Application No:</span>
                      <strong style={{ color: 'var(--c-brand)', fontSize: '13.5px' }}>{selectedApp.adm_number}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Category:</span>
                      <strong style={{ color: '#1F2937', fontSize: '13.5px' }}>{selectedApp.admission_category}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Email:</span>
                      <span style={{ fontWeight: '600', color: selectedApp.email ? '#1F2937' : '#94A3B8' }}>{selectedApp.email || 'Not Provided'}</span>
                    </div>
                    <div>
                      <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Phone:</span>
                      <span style={{ fontWeight: '600', color: '#1F2937' }}>{selectedApp.phone}</span>
                    </div>
                    <div>
                      <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Program:</span>
                      <strong style={{ color: '#1F2937' }}>{selectedApp.program_name}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Regulation:</span>
                      <strong style={{ color: selectedApp.regulation_code ? '#7C3AED' : '#94A3B8' }}>{selectedApp.regulation_code || 'Not Assigned'}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Submission Date:</span>
                      <span style={{ color: '#1F2937' }}>{selectedApp.created_at}</span>
                    </div>
                  </div>
                </div>

                <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <h4 style={{ margin: 0, fontSize: '12px', textTransform: 'uppercase', color: 'var(--c-text-muted)', fontWeight: '700', letterSpacing: '0.5px' }}>
                      Academic Background
                    </h4>
                    {!isEditingAcademic ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAcademicForm({
                            full_name: selectedApp.full_name || '',
                            admission_category: selectedApp.admission_category || 'General',
                            email: selectedApp.email || '',
                            phone: selectedApp.phone || '',
                            dob: selectedApp.dob ? String(selectedApp.dob).slice(0, 10) : '',
                            gender: selectedApp.gender || '',
                            parent_name: selectedApp.parent_name || selectedApp.parentName || '',
                            parent_phone: selectedApp.parent_phone || selectedApp.parentPhone || '',
                            program_id: selectedApp.program_id || '',
                            photo_url: selectedApp.photo_url || '',
                            regulation_id: selectedApp.regulation_id || '',
                            qualification: selectedApp.qualification === '—' ? '' : (selectedApp.qualification || ''),
                            board: selectedApp.board === '—' ? '' : (selectedApp.board || ''),
                            passing_year: selectedApp.passing_year === '—' ? '' : (selectedApp.passing_year || ''),
                            marks: (selectedApp.marks || '').replace('%', '').replace('—', '')
                          });
                          setIsEditingAcademic(true);
                        }}
                        style={{
                          background: 'rgba(99, 102, 241, 0.1)',
                          border: '1px solid rgba(99, 102, 241, 0.25)',
                          color: 'var(--c-brand)',
                          borderRadius: '6px',
                          padding: '4px 10px',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <i className="fa-solid fa-pen-to-square"></i> Edit Details
                      </button>
                    ) : null}
                  </div>

                  {isEditingAcademic ? (
                    <form onSubmit={handleSaveAcademic}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                        <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', borderRadius: '10px', border: '1px dashed var(--c-border)', background: 'var(--c-surface)' }}>
                          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                            {academicForm.photo_url ? (
                              <img src={academicForm.photo_url} alt="Student" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <i className="fa-solid fa-user-graduate"></i>
                            )}
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>Student Photo</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '6px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', fontSize: '12px', fontWeight: '600', color: 'var(--c-text)', cursor: uploadingPhoto ? 'wait' : 'pointer' }}>
                                <i className={`fa-solid ${uploadingPhoto ? 'fa-spinner fa-spin' : 'fa-camera'}`}></i>
                                {uploadingPhoto ? 'Uploading...' : (academicForm.photo_url ? 'Change Photo' : 'Upload Photo')}
                                <input
                                  type="file"
                                  accept="image/*"
                                  disabled={uploadingPhoto}
                                  style={{ display: 'none' }}
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    setUploadingPhoto(true);
                                    try {
                                      const url = await readResizedPhotoDataUrl(file);
                                      setAcademicForm((prev) => ({ ...prev, photo_url: url }));
                                      showToast('Photo ready! Click Save Changes to persist.');
                                    } catch (err) {
                                      notify('Failed to process photo: ' + (err.message || 'Invalid image'), 'error');
                                    } finally {
                                      setUploadingPhoto(false);
                                    }
                                  }}
                                />
                              </label>
                              {academicForm.photo_url && (
                                <button
                                  type="button"
                                  onClick={() => setAcademicForm((prev) => ({ ...prev, photo_url: '' }))}
                                  style={{ background: 'transparent', border: 'none', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Full Name *</label>
                          <input
                            type="text"
                            required
                            value={academicForm.full_name}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, full_name: e.target.value }))}
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Category</label>
                          <select
                            value={academicForm.admission_category}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, admission_category: e.target.value }))}
                            style={{ width: '100%', height: '36px', padding: '0 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)' }}
                          >
                            <option value="General">General</option>
                            <option value="General Merit">General Merit</option>
                            <option value="OBC-NCL">OBC-NCL</option>
                            <option value="SC">SC</option>
                            <option value="ST">ST</option>
                            <option value="EWS">EWS</option>
                            <option value="Management Quota">Management Quota</option>
                            <option value="Sports / NCC">Sports / NCC</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Email</label>
                          <input
                            type="email"
                            value={academicForm.email}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, email: e.target.value }))}
                            placeholder="student@example.com"
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Phone *</label>
                          <input
                            type="tel"
                            required
                            value={academicForm.phone}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, phone: e.target.value }))}
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Program *</label>
                          <select
                            required
                            value={academicForm.program_id}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, program_id: e.target.value }))}
                            style={{ width: '100%', height: '36px', padding: '0 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)' }}
                          >
                            {programsList.map(p => (
                              <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Regulation</label>
                          <select
                            value={academicForm.regulation_id}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, regulation_id: e.target.value }))}
                            style={{ width: '100%', height: '36px', padding: '0 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)' }}
                          >
                            <option value="">-- Select Regulation (e.g. R24 / R26) --</option>
                            {regulationsList.map(r => (
                              <option key={r.id} value={r.id}>{r.code} — {r.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Prior Qualification</label>
                          <select
                            value={academicForm.qualification}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, qualification: e.target.value }))}
                            style={{ width: '100%', height: '36px', padding: '0 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)' }}
                          >
                            <option value="">-- Select Qualification --</option>
                            <option value="Higher Secondary (10+2)">Higher Secondary (10+2)</option>
                            <option value="CBSE Class XII">CBSE Class XII</option>
                            <option value="ICSE / ISC (10+2)">ICSE / ISC (10+2)</option>
                            <option value="State Board Intermediate (HSC)">State Board Intermediate (HSC)</option>
                            <option value="Polytechnic / Diploma">Polytechnic / Diploma</option>
                            <option value="Undergraduate Degree (B.Sc / BCA / B.Tech)">Undergraduate Degree (B.Sc / BCA / B.Tech)</option>
                            <option value="Other / Equivalent">Other / Equivalent</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Board / University</label>
                          <input
                            type="text"
                            value={academicForm.board}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, board: e.target.value }))}
                            placeholder="e.g. CBSE / State Board / Autonomous"
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Passing Year</label>
                          <input
                            type="number"
                            min="1990"
                            max="2030"
                            value={academicForm.passing_year}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, passing_year: e.target.value }))}
                            placeholder="e.g. 2026"
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Marks / Percentage %</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={academicForm.marks}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, marks: e.target.value }))}
                            placeholder="e.g. 88.5"
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Date of Birth</label>
                          <IndianDateInput
                            value={academicForm.dob || ''}
                            onChange={(val) => setAcademicForm(prev => ({ ...prev, dob: val }))}
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Gender</label>
                          <select
                            value={academicForm.gender || ''}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, gender: e.target.value }))}
                            style={{ width: '100%', height: '36px', padding: '0 8px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)' }}
                          >
                            <option value="">-- Select Gender --</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Parent / Guardian Name</label>
                          <input
                            type="text"
                            value={academicForm.parent_name || ''}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, parent_name: e.target.value }))}
                            placeholder="Parent full name"
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', display: 'block', marginBottom: '4px' }}>Parent Phone</label>
                          <input
                            type="tel"
                            value={academicForm.parent_phone || ''}
                            onChange={(e) => setAcademicForm(prev => ({ ...prev, parent_phone: e.target.value }))}
                            placeholder="10-digit phone"
                            style={{ width: '100%', height: '36px', padding: '0 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', background: 'var(--c-surface)', boxSizing: 'border-box' }}
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() => setIsEditingAcademic(false)}
                          style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingAcademic}
                          style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', background: 'var(--c-brand)', color: '#fff', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          {savingAcademic ? 'Saving...' : 'Save Academic Details'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '13px' }}>
                      <div>
                        <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Prior Qualification:</span>
                        <span style={{ fontWeight: '600', color: selectedApp.qualification ? '#1F2937' : '#94A3B8' }}>
                          {selectedApp.qualification || '— Not Provided'}
                        </span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Board / University:</span>
                        <span style={{ fontWeight: '600', color: selectedApp.board ? '#1F2937' : '#94A3B8' }}>
                          {selectedApp.board || '— Not Provided'}
                        </span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Passing Year:</span>
                        <span style={{ fontWeight: '600', color: selectedApp.passing_year ? '#1F2937' : '#94A3B8' }}>
                          {selectedApp.passing_year || '— Not Provided'}
                        </span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--c-text-muted)', fontSize: '12px', display: 'block', marginBottom: '2px' }}>Marks %:</span>
                        <span style={{ fontWeight: '600', color: selectedApp.marks ? '#059669' : '#94A3B8' }}>
                          {selectedApp.marks || '— Not Provided'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px', marginTop: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '12px', textTransform: 'uppercase', color: 'var(--c-text-muted)', fontWeight: '700', letterSpacing: '0.5px' }}>
                      Document Scrutiny &amp; Verification
                    </h4>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: selectedApp.status === 'Approved' ? '#059669' : '#D97706' }}>
                      {selectedApp.status === 'Approved' ? 'Verified' : 'Pending Scrutiny'}
                    </span>
                  </div>
                  <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--c-text-muted)', lineHeight: '1.4' }}>
                    Certificate uploads are optional. Physical document checks and official admission approvals are processed via the Document Desk.
                  </p>
                  <Link
                    to={`/unilms/org/admissions/documents?search=${encodeURIComponent(selectedApp.application_number || selectedApp.full_name)}`}
                    style={{
                      fontSize: '12.5px',
                      fontWeight: '700',
                      color: 'var(--c-brand)',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    Open Document Scrutiny Desk <i className="fa-solid fa-arrow-right"></i>
                  </Link>
                </div>
              </div>

              {/* Footer */}
              <div
                className="drawer-footer"
                style={{
                  padding: '16px 28px',
                  borderTop: '1px solid var(--c-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--c-surface-subtle)'
                }}
              >
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {selectedApp.status === 'Approved' ? (
                    <span
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        background: 'rgba(16, 185, 129, 0.12)',
                        color: 'var(--c-success-fg)',
                        fontWeight: '700',
                        fontSize: '13px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <i className="fa-solid fa-circle-check"></i> Approved &amp; Document Verified
                    </span>
                  ) : (
                    <Link
                      to={`/unilms/org/admissions/documents?search=${encodeURIComponent(selectedApp.application_number || selectedApp.full_name)}`}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '8px',
                        background: 'linear-gradient(135deg, #10B981, #059669)',
                        color: '#fff',
                        fontWeight: '700',
                        fontSize: '13px',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: '0 2px 8px rgba(16, 185, 129, 0.25)'
                      }}
                    >
                      <i className="fa-solid fa-file-circle-check"></i> Scrutiny Documents &amp; Approve
                    </Link>
                  )}
                  {selectedApp.status !== 'Under Review' && selectedApp.status !== 'Approved' && (
                    <button
                      type="button"
                      onClick={() => {
                        handleUpdateStatus(selectedApp.id, 'Under Review');
                        setSelectedApp(prev => ({ ...prev, status: 'Under Review' }));
                      }}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid var(--c-border)',
                        background: 'var(--c-surface)',
                        color: 'var(--c-text)',
                        cursor: 'pointer',
                        fontWeight: '600',
                        fontSize: '13px'
                      }}
                    >
                      Mark Review
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setSelectedApp(null)}
                  style={{
                    padding: '8px 20px',
                    borderRadius: '8px',
                    border: '1.5px solid var(--c-border)',
                    background: 'var(--c-surface)',
                    color: 'var(--c-text)',
                    cursor: 'pointer',
                    fontWeight: '600',
                    fontSize: '13px'
                  }}
                >
                  Close
                </button>
              </div>

            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default OrgAdmissionsApplications;
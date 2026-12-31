import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog, IndianDateInput } from '../../../components';
import { usePagedList } from '../../../hooks/usePagedList';
import admissionsService from '../../../services/admissions.service';
import academicsService from '../../../services/academics.service';

const OrgAdmissionsOffers = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [eligibleApps, setEligibleApps] = useState([]);
  const [programsList, setProgramsList] = useState([]);
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [exporting, setExporting] = useState(false);

  const {
    items: rawOffers,
    total: totalItems,
    page: currentPage,
    pageSize,
    filters,
    counts,
    loading: listLoading,
    setPage: setCurrentPage,
    setPageSize,
    setFilters,
    resetFilters,
    reload: reloadOffers,
  } = usePagedList({
    fetcher: (params) => admissionsService.getApplications({ ...params, offeredOnly: 'true' }),
    defaultPageSize: 25,
    defaultSort: 'createdAt:desc',
    withCounts: true,
  });
  const loading = lookupsLoading || listLoading;

  const paginatedOffers = useMemo(
    () =>
      (Array.isArray(rawOffers) ? rawOffers : []).map((a) => {
        const fee = a.offerFee !== undefined && a.offerFee !== null ? Number(a.offerFee) : (a.feeAmount !== undefined && a.feeAmount !== null ? Number(a.feeAmount) : null);
        const due = a.offerDueDate || a.dueDate || a.due_date || null;
        return {
          id: a.id,
          adm_number: a.applicationNumber || a.adm_number,
          full_name: a.fullName || a.full_name,
          program_name: a.programName || a.program?.name || 'Undergraduate Degree',
          fee_amount: fee,
          due_date: due,
          status: a.status === 'Enrolled' || a.status === 'Accepted' ? 'Accepted' : 'Pending',
          created_at: a.createdAt ? new Date(a.createdAt).toLocaleDateString('en-GB') : '—',
          offer_letter_url: a.offerLetterUrl,
        };
      }),
    [rawOffers],
  );

  // Form State
  const [selectedAppId, setSelectedAppId] = useState('');
  const [cohorts, setCohorts] = useState([]);
  const [selectedCohortId, setSelectedCohortId] = useState('');
  const [feeAmount, setFeeAmount] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });

  const showToast = (msg, type = 'success') => {
    setToastMsg({ msg, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadLookups = useCallback(async () => {
    try {
      setLookupsLoading(true);
      const [approvedApps, cohortRes, progRes] = await Promise.all([
        admissionsService.getApplications({ status: 'Approved' }),
        academicsService.getCohorts().catch(() => []),
        academicsService.getPrograms().catch(() => []),
      ]);
      const cohortList = Array.isArray(cohortRes) ? cohortRes : (cohortRes?.data || []);
      setCohorts(cohortList.filter((c) => String(c.status || '').toLowerCase() !== 'completed'));
      setProgramsList(Array.isArray(progRes) ? progRes : []);

      const list = Array.isArray(approvedApps) ? approvedApps : [];
      const eligible = list.filter((a) => !a.offerLetterSent && a.status === 'Approved');
      setEligibleApps(eligible);
      if (eligible.length > 0) {
        setSelectedAppId(eligible[0].id);
        setFeeAmount(eligible[0].programFeeStructureAmount != null ? String(eligible[0].programFeeStructureAmount) : '');
      } else {
        setSelectedAppId('');
        setFeeAmount('');
      }
    } catch (err) {
      console.error('Failed to load offers/apps:', err);
    } finally {
      setLookupsLoading(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    await Promise.all([reloadOffers(), loadLookups()]);
  }, [reloadOffers, loadLookups]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  // Close drawer on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleOpenModal = () => {
    if (eligibleApps.length === 0) {
      showToast('No Approved applications are ready for an offer letter. Verify & Approve a candidate in Document Verification first.', 'error');
      return;
    }
    const first = eligibleApps[0];
    setSelectedAppId(first.id);
    const progCohorts = cohorts.filter((c) => c.programId === first.programId);
    const defaultCohort = (first.regulationId ? progCohorts.find((c) => c.regulationId === first.regulationId) : null) || progCohorts[0] || null;
    setSelectedCohortId(defaultCohort?.id || '');
    setFeeAmount(first.programFeeStructureAmount != null ? String(first.programFeeStructureAmount) : '');
    setIsModalOpen(true);
  };

  const handleAppChange = (e) => {
    const appId = e.target.value;
    setSelectedAppId(appId);
    const found = eligibleApps.find(a => a.id === appId);
    const progCohorts = found ? cohorts.filter((c) => c.programId === found.programId) : [];
    const defaultCohort = (found?.regulationId ? progCohorts.find((c) => c.regulationId === found.regulationId) : null) || progCohorts[0] || null;
    setSelectedCohortId(defaultCohort?.id || '');
    setFeeAmount(found?.programFeeStructureAmount != null ? String(found.programFeeStructureAmount) : '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAppId) {
      showToast('Please select an application', 'error');
      return;
    }

    try {
      await admissionsService.issueOfferLetter(selectedAppId, {
        dueDate,
        cohortId: selectedCohortId || undefined,
      });
      setIsModalOpen(false);
      showToast('Offer letter issued successfully!');
      loadData();
    } catch (err) {
      console.error('Issue offer error:', err);
      showToast(err.response?.data?.message || err.message || 'Failed to issue offer letter.', 'error');
    }
  };

  const handleAcceptOffer = async (id) => {
    const confirmed = await confirm({
      title: 'Confirm Offer Acceptance',
      message: 'Mark this admission offer as Accepted by the applicant?',
      details: 'Once accepted, the applicant can proceed to student enrollment and invoice generation.',
      confirmText: 'Mark Accepted',
      variant: 'success',
    });
    if (!confirmed) return;

    try {
      await admissionsService.updateApplicationStatus(id, 'Accepted');
      showToast('Offer status updated to Accepted!');
      loadData();
    } catch (err) {
      console.error('Accept offer error:', err);
      showToast(err.response?.data?.message || err.message || 'Failed to mark offer accepted.', 'error');
    }
  };

  const handleDeleteOffer = async (id) => {
    const confirmed = await confirm({
      title: 'Revert Offer Letter',
      message: 'Are you sure you want to revert this offer letter back to Approved?',
      confirmText: 'Revert Offer',
      variant: 'warning',
    });
    if (!confirmed) return;
    try {
      await admissionsService.updateApplicationStatus(id, 'Approved');
      showToast('Offer reverted.');
      loadData();
    } catch (err) {
      console.error('Revert offer error:', err);
      showToast(err.response?.data?.message || err.message || 'Failed to revert offer.', 'error');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Accepted':
        return { bg: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', border: '1px solid rgba(16, 185, 129, 0.25)' };
      case 'Pending':
        return { bg: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning-fg)', border: '1px solid rgba(245, 158, 11, 0.25)' };
      default:
        return { bg: 'rgba(239, 68, 68, 0.12)', color: 'var(--c-danger-fg)', border: '1px solid rgba(239, 68, 68, 0.25)' };
    }
  };

  return (
    <div className="offers-page-container">
      <ConfirmDialog />
      {/* Toast Notification */}
      {toastMsg && (
        <div style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 10000, background: toastMsg.type === 'error' ? '#EF4444' : '#10B981', color: '#fff', padding: '12px 20px', borderRadius: '10px', boxShadow: '0 10px 25px rgba(0,0,0,0.15)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px', fontWeight: '600', animation: 'modalFadeIn 0.2s ease' }}>
          <i className={`fa-solid ${toastMsg.type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'}`}></i>
          <span>{toastMsg.msg || toastMsg}</span>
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
              <i className="fa-solid fa-envelope-open-text"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Offers
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Send offers and track acceptance.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleOpenModal}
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
              <span>Generate Offer</span>
            </button>
          </div>
        </div>

        {/* Shared Filter Bar */}
        <ListFilters
          filters={filters}
          onFiltersChange={setFilters}
          onReset={resetFilters}
          searchPlaceholder="Search by app number, candidate name, email or phone..."
          programs={programsList}
          showDateRange
          statusOptions={[
            { value: 'ALL', label: 'All' },
            { value: 'Offer Issued', label: 'Offer Issued' },
            { value: 'Accepted', label: 'Accepted' },
            { value: 'Enrolled', label: 'Enrolled' },
          ]}
          counts={counts}
          exporting={exporting}
          onExport={async (fmt) => {
            try {
              setExporting(true);
              await downloadTableExport('/admissions/applications/export', { ...filters, offeredOnly: 'true', format: fmt }, `admissions_offers.${fmt}`);
            } finally {
              setExporting(false);
            }
          }}
        />

        {/* Offers Table */}
        <div className="table-container" style={{ background: 'var(--card-bg, #ffffff)', borderRadius: '14px', border: '1px solid var(--border-color)', overflow: 'hidden', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #F8FAFC)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>App Number</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Applicant Name</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Program</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Fee Amount</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Due Date</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={7} rows={pageSize || 5} />
              ) : paginatedOffers.length > 0 ? (
                paginatedOffers.map((offer) => {
                  const badge = getStatusBadge(offer.status);
                  return (
                    <tr key={offer.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <strong style={{ color: 'var(--c-brand)', fontSize: '13px' }}>{offer.adm_number}</strong>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <strong style={{ color: 'var(--text-primary)', fontSize: '13.5px' }}>{offer.full_name}</strong>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: '13px' }}>
                        {offer.program_name}
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontWeight: '600', color: '#1F2937' }}>
                        {offer.fee_amount != null
                          ? `₹${Number(offer.fee_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          : <span style={{ color: 'var(--c-text-muted)', fontWeight: '500' }}>Not Set</span>}
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: '13px', color: 'var(--c-danger-fg)', fontWeight: '500' }}>
                        {offer.due_date ? (/^\d{4}-\d{2}-\d{2}/.test(offer.due_date) ? offer.due_date.slice(0, 10).split('-').reverse().join('/') : offer.due_date) : 'N/A'}
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span style={{ background: badge.bg, color: badge.color, border: badge.border, padding: '4px 10px', borderRadius: '16px', fontSize: '12px', fontWeight: '600' }}>
                          {offer.status}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                          <Link
                            to={`/unilms/org/admissions/offer_letter_pdf?id=${offer.id}`}
                            className="btn btn-sm btn-outline"
                            style={{
                              padding: '5px 10px',
                              fontSize: '12px',
                              borderRadius: '6px',
                              border: '1px solid var(--c-border)',
                              textDecoration: 'none',
                              color: 'var(--c-text)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title="View / Print PDF"
                          >
                            <i className="fa-solid fa-file-pdf text-danger" style={{ color: 'var(--c-danger-fg)' }}></i>
                            <span>PDF</span>
                          </Link>

                          {offer.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => handleAcceptOffer(offer.id)}
                              className="btn btn-sm btn-success"
                              style={{
                                padding: '5px 10px',
                                fontSize: '12px',
                                background: '#10B981',
                                color: '#fff',
                                border: 'none',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                              title="Accept Offer"
                            >
                              <i className="fa-solid fa-check"></i>
                              <span>Accept</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteOffer(offer.id)}
                            style={{
                              background: 'rgba(239, 68, 68, 0.1)',
                              border: '1px solid rgba(239, 68, 68, 0.25)',
                              color: 'var(--c-danger-fg)',
                              width: '30px',
                              height: '30px',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                            title="Delete Offer"
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-envelope-open-text" style={{ fontSize: '32px', opacity: 0.3, marginBottom: '10px', display: 'block' }}></i>
                    No offers generated yet. Click <strong>Generate Offer</strong> to create one.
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
            itemName="admission offers"
          />
        </div>
      </section>

      {/* ================= RIGHT-SIDE OFFCANVAS DRAWER: GENERATE OFFER ================= */}
      <div
        className={`drawer-overlay ${isModalOpen ? 'active' : ''}`}
        id="addModal"
        onClick={(e) => {
          if (e.target.id === 'addModal') setIsModalOpen(false);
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
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            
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
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-envelope-open-text"></i> Generate New Offer
              </h3>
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
            <div className="drawer-body" style={{ flexGrow: 1, padding: '20px', background: 'var(--c-surface)', overflowY: 'auto' }}>
              
              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                  Select Verified Application *
                </label>
                <select
                  value={selectedAppId}
                  onChange={handleAppChange}
                  className="form-control"
                  required
                  style={{
                    width: '100%',
                    height: '42px',
                    borderRadius: '10px',
                    border: '1.5px solid var(--c-border)',
                    padding: '0 14px',
                    fontSize: '13.5px',
                    color: '#1F2937',
                    boxSizing: 'border-box'
                  }}
                >
                  <option value="">-- Choose Application --</option>
                  {eligibleApps.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.applicationNumber || app.adm_number} - {app.fullName || app.full_name} ({app.programName || app.program_name})
                    </option>
                  ))}
                </select>
                <small style={{ color: 'var(--c-text-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                  Only applications that have passed document verification are listed.
                </small>
              </div>

              {(() => {
                const chosenApp = eligibleApps.find(a => a.id === selectedAppId);
                const progCohorts = chosenApp ? cohorts.filter((c) => c.programId === chosenApp.programId) : [];
                if (progCohorts.length === 0) return null;
                return (
                  <div className="form-group" style={{ marginBottom: '18px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                      Target Batch (Cohort)
                    </label>
                    <select
                      value={selectedCohortId}
                      onChange={(e) => setSelectedCohortId(e.target.value)}
                      className="form-control"
                      style={{
                        width: '100%',
                        height: '42px',
                        borderRadius: '10px',
                        border: '1.5px solid var(--c-border)',
                        padding: '0 14px',
                        fontSize: '13.5px',
                        color: '#1F2937',
                        boxSizing: 'border-box'
                      }}
                    >
                      <option value="">-- Auto-match from Regulation --</option>
                      {progCohorts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.semesterName || 'Semester 1'})
                        </option>
                      ))}
                    </select>
                    <small style={{ color: 'var(--c-text-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                      The offer fee is matched from the selected batch and the applicant&apos;s entry semester when issued.
                    </small>
                  </div>
                );
              })()}

              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                  Admission Fee Amount (First-Year Fee Structure)
                </label>
                {(() => {
                  const chosen = eligibleApps.find(a => a.id === selectedAppId);
                  if (feeAmount) {
                    const heads = Array.isArray(chosen?.programFeeHeads) ? chosen.programFeeHeads : [];
                    const isOneTime = (name = '') => /building|caution|deposit|admission|kit/i.test(name);
                    const recurringHeads = heads.filter(h => !isOneTime(h.name));
                    const oneTimeHeads = heads.filter(h => isOneTime(h.name));
                    return (
                      <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1.5px solid #D1FAE5', background: 'var(--c-success-bg)', color: '#065F46' }}>
                        <div style={{ fontWeight: '700', fontSize: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>Total: ₹{Number(feeAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-success-fg)' }}>
                            {chosen?.currentAcademicYearName ? `Year: ${chosen.currentAcademicYearName}` : 'From Fees Module'}
                          </span>
                        </div>
                        {heads.length > 0 && (
                          <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed #A7F3D0', fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {recurringHeads.map((h, i) => (
                              <div key={`r-${i}`} style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--c-success-fg)' }}>
                                <span>{h.name}</span>
                                <strong>₹{Number(h.amount || 0).toLocaleString('en-IN')}</strong>
                              </div>
                            ))}
                            {oneTimeHeads.length > 0 && (
                              <div style={{ marginTop: '4px', paddingTop: '4px', borderTop: '1px dotted #A7F3D0' }}>
                                <div style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: '#065F46', marginBottom: '2px' }}>One-Time Joining Heads</div>
                                {oneTimeHeads.map((h, i) => (
                                  <div key={`o-${i}`} style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--c-success-fg)' }}>
                                    <span>{h.name}</span>
                                    <strong>₹{Number(h.amount || 0).toLocaleString('en-IN')}</strong>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1.5px solid #FECACA', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12.5px', fontWeight: '600' }}>
                      <i className="fa-solid fa-triangle-exclamation me-2"></i>
                      {chosen?.feeStructureIssue || 'No active Fee Structure configured for this program and current academic year in Fees.'}
                    </div>
                  );
                })()}
              </div>

              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                  Payment Due Date *
                </label>
                <IndianDateInput
                  value={dueDate}
                  onChange={(val) => setDueDate(val)}
                  className="form-control"
                  required
                  style={{
                    width: '100%',
                    height: '42px',
                    borderRadius: '10px',
                    border: '1.5px solid var(--c-border)',
                    padding: '0 14px',
                    fontSize: '13.5px',
                    color: '#1F2937',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '16px' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                  <i className="fa-solid fa-circle-info" style={{ color: 'var(--c-brand)', marginTop: '2px' }}></i>
                  <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--c-text)', lineHeight: '1.5' }}>
                    Generating this offer produces a provisional admission letter with official institution seals and allocates temporary seat reservation until the due date.
                  </p>
                </div>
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
                className="btn btn-primary"
                style={{
                  padding: '10px 24px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'var(--c-brand)',
                  color: '#FFFFFF',
                  fontSize: '13.5px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  boxShadow: '0 3px 10px rgba(124, 58, 237, 0.3)'
                }}
              >
                Generate Offer
              </button>
            </div>

          </form>
        </div>
      </div>
    </div>
  );
};

export default OrgAdmissionsOffers;
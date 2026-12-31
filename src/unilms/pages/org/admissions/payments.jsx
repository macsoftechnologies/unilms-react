import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useTablePagination } from '../../../components';
import admissionsService from '../../../services/admissions.service';
import { notify } from '../../../utils/notify';

const OrgAdmissionsPayments = () => {
  const [payments, setPayments] = useState([]);
  const [candidatesWithOffers, setCandidatesWithOffers] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [receiptModalData, setReceiptModalData] = useState(null);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('ALL');
  const [exporting, setExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [loading, setLoading] = useState(true);

  // Form State
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [reference, setReference] = useState('');
  const [remarks, setRemarks] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [payData, appsData] = await Promise.all([
        admissionsService.getPayments(),
        admissionsService.getApplications()
      ]);

      const payList = Array.isArray(payData) ? payData : [];
      setPayments(payList);

      const allApps = Array.isArray(appsData) ? appsData : [];
      const offeredApps = allApps
        .filter(a => a.offerLetterSent || ['Offer Issued', 'Accepted', 'Enrolled'].includes(a.status))
        .map(a => {
          const fee = a.offerFee !== undefined && a.offerFee !== null
            ? Number(a.offerFee)
            : (a.feeAmount !== undefined && a.feeAmount !== null ? Number(a.feeAmount) : (a.programFeeStructureAmount != null ? Number(a.programFeeStructureAmount) : null));
          const appNo = a.applicationNumber || a.adm_number;
          const candidatePayments = payList.filter(p => p.adm_number === appNo);
          const isPaid = Boolean(a.isPaid);
          const paidAmount = Number(a.paidAmount ?? 0);
          const balanceDue = fee != null ? Math.max(0, fee - paidAmount) : null;
          return {
            id: a.id,
            adm_number: appNo,
            full_name: a.fullName || a.full_name,
            program: a.programName || a.program?.name || 'Degree Program',
            fee_due: fee,
            paid_amount: paidAmount,
            balance_due: balanceDue,
            is_paid: isPaid,
            fee_status: a.feeStatus || (isPaid ? 'Paid in Full' : (paidAmount > 0 ? 'Partial Payment' : 'Payment Pending')),
            due_date: (() => {
              const d = a.offerDueDate || a.dueDate || '';
              return d ? (/^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10).split('-').reverse().join('/') : d) : '—';
            })(),
            offer_sent: a.offerLetterSent,
            status: a.status,
            payment: candidatePayments[0] || null,
            all_payments: candidatePayments,
          };
        });

      // Pending payment candidates first, then Paid
      offeredApps.sort((a, b) => Number(a.is_paid) - Number(b.is_paid));
      setCandidatesWithOffers(offeredApps);
    } catch (e) {
      console.warn('Failed to load payments/candidates:', e);
      setPayments([]);
      setCandidatesWithOffers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
        setReceiptModalData(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleOpenModal = (preselectedCandidate = null) => {
    const unpaid = candidatesWithOffers.filter(c => !c.is_paid);
    const validPreselected = preselectedCandidate && preselectedCandidate.id ? preselectedCandidate : null;
    const defaultCand = validPreselected || unpaid[0] || candidatesWithOffers[0];
    if (defaultCand) {
      setSelectedOfferId(defaultCand.id.toString());
      const prefill = defaultCand.balance_due != null ? defaultCand.balance_due : defaultCand.fee_due;
      setAmount(prefill != null ? String(prefill) : '');
    } else {
      setSelectedOfferId('');
      setAmount('');
    }
    setPaymentMode('Cash');
    setReference('');
    setRemarks('');
    setIsModalOpen(true);
  };

  const handleCandidateChange = (e) => {
    const id = e.target.value;
    setSelectedOfferId(id);
    const found = candidatesWithOffers.find((c) => c.id.toString() === id);
    if (found) {
      const prefill = found.balance_due != null ? found.balance_due : found.fee_due;
      setAmount(prefill != null ? String(prefill) : '');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const candidate = candidatesWithOffers.find((c) => c.id.toString() === selectedOfferId);
    if (!candidate) {
      notify('Please select a candidate', 'warning');
      return;
    }
    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      notify('Please enter a valid positive payment amount.', 'warning');
      return;
    }
    if (paymentMode !== 'Cash' && !reference.trim()) {
      notify(`Transaction / Reference ID is required for "${paymentMode}" payments.`, 'warning');
      return;
    }

    try {
      await admissionsService.createPayment({
        application_id: candidate.id,
        full_name: candidate.full_name,
        amount: numericAmount,
        payment_mode: paymentMode,
        gateway_reference: reference.trim() || null,
        remarks: remarks || null
      });

      setIsModalOpen(false);
      showToast(`Payment of ₹${numericAmount.toLocaleString('en-IN')} recorded for ${candidate.full_name}!`);
      await loadData();
    } catch (err) {
      notify('Failed to record payment: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  const ledgerRows = candidatesWithOffers.map(c => ({
    id: c.id,
    candidate: c,
    receipt_number: c.all_payments?.length > 1
      ? `${c.all_payments.length} Receipts (${c.all_payments[0]?.receipt_number})`
      : (c.payment?.receipt_number || '—'),
    adm_number: c.adm_number,
    full_name: c.full_name,
    program: c.program,
    amount: c.is_paid ? Number(c.paid_amount || c.payment?.amount || 0) : (c.balance_due != null ? c.balance_due : c.fee_due),
    fee_due: c.fee_due,
    paid_amount: c.paid_amount,
    balance_due: c.balance_due,
    payment_mode: c.payment?.payment_mode || '—',
    payment_status: c.fee_status || (c.is_paid ? 'Paid in Full' : (c.paid_amount > 0 ? 'Partial Payment' : 'Pending')),
    is_paid: c.is_paid,
    date_label: c.is_paid ? (c.payment?.created_at || 'Paid') : `Due: ${c.due_date || '—'}`,
    payment: c.payment,
    all_payments: c.all_payments || [],
  }));

  const filteredPayments = ledgerRows.filter((row) => {
    const matchesSearch =
      row.full_name.toLowerCase().includes(search.toLowerCase()) ||
      row.adm_number.toLowerCase().includes(search.toLowerCase()) ||
      row.receipt_number.toLowerCase().includes(search.toLowerCase());

    const matchesFilter =
      filterMode === 'ALL' ||
      (filterMode === 'PENDING' && !row.is_paid) ||
      (filterMode === 'PAID' && row.is_paid);
    return matchesSearch && matchesFilter;
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedPayments,
    totalItems
  } = useTablePagination(filteredPayments, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterMode, setCurrentPage]);

  const totalCollected = payments.reduce((acc, curr) => acc + curr.amount, 0);

  return (
    <div className="payments-ledger-container">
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
        {/* View Header with matching button */}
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
              <i className="fa-solid fa-indian-rupee-sign"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Admission payments
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Application fees and deposits.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleOpenModal()}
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
              <span>Record Manual Payment</span>
            </button>
            <Link
              to="/unilms/org/admissions/enrollment"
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
              <i className="fa-solid fa-user-plus" style={{ color: '#0D9488' }}></i>
              <span>Enrollment</span>
            </Link>
          </div>
        </div>

        {/* Statistical KPI Cards - Modern Compact Reference Cards */}
        <div className="faculty-kpi-grid">
          {/* Card 1: Total Collected */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-indian-rupee-sign"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Total Collected</div>
              <div className="faculty-metric-value" style={{ color: 'var(--c-success-fg)' }}>
                ₹{totalCollected.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
              <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
                <i className="fa-solid fa-circle-check"></i>
                <span>Across {payments.length} verified receipts</span>
              </div>
            </div>
          </div>

          {/* Card 2: Transactions Completed */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
              <i className="fa-solid fa-receipt"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Transactions Completed</div>
              <div className="faculty-metric-value" style={{ color: 'var(--c-brand)' }}>{payments.length}</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--c-brand)' }}>
                <i className="fa-solid fa-bolt"></i>
                <span>100% verified receipts</span>
              </div>
            </div>
          </div>

          {/* Card 3: Average Ticket Size */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563EB' }}>
              <i className="fa-solid fa-scale-balanced"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Average Ticket Size</div>
              <div className="faculty-metric-value" style={{ color: '#2563EB' }}>
                ₹{payments.length > 0 ? (totalCollected / payments.length).toLocaleString('en-IN', { maximumFractionDigits: 0 }) : 0}
              </div>
              <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
                <span>Average per receipt</span>
              </div>
            </div>
          </div>

          {/* Card 4: Payment Gateways */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)' }}>
              <i className="fa-solid fa-credit-card"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Payment Gateways</div>
              <div className="faculty-metric-value" style={{ color: 'var(--c-warning-fg)' }}>Online + Manual</div>
              <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
                <span>UPI, NEFT, Cheque & Cash</span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ background: 'var(--c-brand-tint)', border: '1px solid #C7D2FE', color: '#3730A3', padding: '10px 14px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <span><i className="fa-solid fa-circle-info me-2"></i>Admission (first) fee is collected here; later fees in <Link to="/unilms/org/fees/collections" style={{ color: 'var(--c-brand)', textDecoration: 'underline' }}>Fees &rarr; Collections</Link>.</span>
        </div>

        {/* Quick Search, Status Filter & Export */}
        <ListFilters
          filters={{ search, status: filterMode }}
          onFiltersChange={(patch) => {
            if (patch.search !== undefined) setSearch(patch.search);
            if (patch.status !== undefined) setFilterMode(patch.status);
          }}
          onReset={() => {
            setSearch('');
            setFilterMode('ALL');
          }}
          searchPlaceholder="Search by receipt, app number, or candidate..."
          statusOptions={[
            { value: 'ALL', label: 'All' },
            { value: 'PENDING', label: 'Pending' },
            { value: 'PAID', label: 'Paid' },
          ]}
          counts={{
            PENDING: ledgerRows.filter((r) => !r.is_paid).length,
            PAID: ledgerRows.filter((r) => r.is_paid).length,
          }}
          exporting={exporting}
          onExport={async (fmt) => {
            try {
              setExporting(true);
              await downloadTableExport('/admissions/payments/export', { search, format: fmt }, `admissions_payments.${fmt}`);
            } finally {
              setExporting(false);
            }
          }}
        />

        {/* Payments Table */}
        <div className="table-container" style={{ background: 'var(--card-bg, #ffffff)', borderRadius: '14px', border: '1px solid var(--border-color)', overflowX: 'auto', WebkitOverflowScrolling: 'touch', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
          <table className="data-table" style={{ width: '100%', minWidth: '620px', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #F8FAFC)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Receipt No.</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>App Number</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Applicant Name</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Fee Amount</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Mode</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Date / Due</th>
                <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={8} rows={pageSize || 5} />
              ) : paginatedPayments.length > 0 ? (
                paginatedPayments.map((row) => (
                  <tr key={row.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                      <strong style={{ color: row.is_paid ? '#7C3AED' : '#94A3B8', fontSize: '13px' }}>{row.receipt_number}</strong>
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: '13px', color: 'var(--c-text)' }}>
                      {row.adm_number}
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                      <strong style={{ color: 'var(--text-primary)', fontSize: '13.5px' }}>{row.full_name}</strong>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>{row.program}</div>
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontWeight: '700', color: row.is_paid ? '#10B981' : '#1E293B', fontSize: '13.5px' }}>
                      {row.amount != null
                        ? `₹${Number(row.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                        : <span style={{ color: 'var(--c-text-muted)', fontWeight: '500' }}>Not Set</span>}
                      {!row.is_paid && row.paid_amount > 0 && (
                        <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-warning-fg)', marginTop: '2px' }}>
                          Paid ₹{Number(row.paid_amount).toLocaleString('en-IN')} &middot; Balance ₹{Number(row.balance_due ?? 0).toLocaleString('en-IN')}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                      <span style={{ background: '#F3F4F6', color: 'var(--c-text)', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                        {row.payment_mode}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                      {row.is_paid ? (
                        <span style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '4px 10px', borderRadius: '16px', fontSize: '12px', fontWeight: '600' }}>
                          <i className="fa-solid fa-circle-check me-1" style={{ fontSize: '12px' }}></i> Paid in Full
                        </span>
                      ) : row.paid_amount > 0 ? (
                        <span style={{ background: 'rgba(245, 158, 11, 0.14)', color: 'var(--c-warning-fg)', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '4px 10px', borderRadius: '16px', fontSize: '12px', fontWeight: '600' }}>
                          <i className="fa-solid fa-circle-half-stroke me-1" style={{ fontSize: '12px' }}></i> Partial Payment
                        </span>
                      ) : (
                        <span style={{ background: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning-fg)', border: '1px solid rgba(245, 158, 11, 0.25)', padding: '4px 10px', borderRadius: '16px', fontSize: '12px', fontWeight: '600' }}>
                          <i className="fa-solid fa-clock me-1" style={{ fontSize: '12px' }}></i> Pending
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: '13px', color: row.is_paid ? '#6B7280' : '#DC2626' }}>
                      {row.date_label}
                    </td>
                    <td style={{ padding: '14px 16px', verticalAlign: 'middle', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                        {row.all_payments?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setReceiptModalData({ ...row.payment, all_payments: row.all_payments })}
                            className="btn btn-sm btn-outline"
                            style={{
                              padding: '5px 12px',
                              fontSize: '12.5px',
                              borderRadius: '6px',
                              border: '1px solid var(--c-border)',
                              color: 'var(--c-text)',
                              background: 'var(--c-surface)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                          >
                            <i className="fa-solid fa-receipt text-primary" style={{ color: 'var(--c-brand)' }}></i>
                            <span>{row.all_payments.length > 1 ? `Receipts (${row.all_payments.length})` : 'Receipt'}</span>
                          </button>
                        )}
                        {!row.is_paid && (
                          <button
                            type="button"
                            onClick={() => handleOpenModal(row.candidate)}
                            className="btn btn-sm btn-primary"
                            style={{
                              padding: '6px 14px',
                              fontSize: '12.5px',
                              borderRadius: '6px',
                              border: 'none',
                              color: '#FFFFFF',
                              background: '#059669',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontWeight: '600'
                            }}
                          >
                            <i className="fa-solid fa-indian-rupee-sign"></i>
                            <span>{row.paid_amount > 0 ? 'Collect Balance' : 'Collect Fee'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-receipt" style={{ fontSize: '32px', opacity: 0.3, marginBottom: '10px', display: 'block' }}></i>
                    No offered candidates or payment records found.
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
            itemName="payment transactions"
          />
        </div>
      </section>

      {/* ================= RIGHT-SIDE OFFCANVAS DRAWER: RECORD MANUAL PAYMENT ================= */}
      <div
        className={`drawer-overlay ${isModalOpen ? 'active' : ''}`}
        id="payModal"
        onClick={(e) => {
          if (e.target.id === 'payModal') setIsModalOpen(false);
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
                <i className="fa-solid fa-receipt"></i> Record Manual Payment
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
            <div className="drawer-body" style={{ flexGrow: 1, padding: '26px 28px', background: 'var(--c-surface)', overflowY: 'auto' }}>
              
              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                  Select Admission Offer / Student <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <select
                  value={selectedOfferId}
                  onChange={handleCandidateChange}
                  className="form-control"
                  required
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
                >
                  <option value="">-- Choose Candidate --</option>
                  {candidatesWithOffers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.adm_number} — {c.full_name} ({c.is_paid ? 'Paid in Full' : (c.paid_amount > 0 ? `Paid ₹${Number(c.paid_amount).toLocaleString('en-IN')} · Balance ₹${Number(c.balance_due ?? 0).toLocaleString('en-IN')}` : (c.fee_due != null ? `Due: ₹${Number(c.fee_due).toLocaleString('en-IN')}` : 'Fee Not Set'))})
                    </option>
                  ))}
                </select>
                <small style={{ color: 'var(--c-text-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                  Select the student who has accepted an offer letter.
                </small>
              </div>

              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                  Amount Paid (₹) <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', fontWeight: '700', color: 'var(--c-text-muted)' }}>₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="form-control"
                    required
                    placeholder="e.g. 85000"
                    style={{
                      width: '100%',
                      height: '42px',
                      borderRadius: '10px',
                      border: '1.5px solid var(--c-border)',
                      padding: '0 14px 0 32px',
                      fontSize: '13.5px',
                      color: '#1F2937',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '18px' }}>
                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                    Payment Mode <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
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
                    <option value="Cash">Cash</option>
                    <option value="UPI / QR">UPI / QR</option>
                    <option value="Bank Transfer">Bank Transfer / NEFT</option>
                    <option value="Cheque / DD">Cheque / Demand Draft</option>
                    <option value="Debit/Credit Card">Debit / Credit Card</option>
                  </select>
                </div>

                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                    Reference / Txn ID {paymentMode !== 'Cash' ? <span style={{ color: 'var(--c-danger-fg)' }}>*</span> : <span style={{ color: 'var(--c-text-muted)', fontWeight: '400' }}>(Optional)</span>}
                  </label>
                  <input
                    type="text"
                    required={paymentMode !== 'Cash'}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="form-control"
                    placeholder={paymentMode === 'Cash' ? 'Optional cash memo no.' : 'e.g. UTR123456'}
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
              </div>

              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '8px' }}>
                  Internal Notes / Remarks
                </label>
                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="form-control"
                  rows="2"
                  placeholder="Optional verification note or counter cash memo number..."
                  style={{
                    width: '100%',
                    borderRadius: '10px',
                    border: '1.5px solid var(--c-border)',
                    padding: '10px 14px',
                    fontSize: '13px',
                    color: '#1F2937',
                    boxSizing: 'border-box'
                  }}
                ></textarea>
              </div>

              <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '16px' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                  <i className="fa-solid fa-circle-info" style={{ color: 'var(--c-brand)', marginTop: '2px' }}></i>
                  <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--c-text)', lineHeight: '1.5' }}>
                    Recording this manual payment marks the candidate&apos;s offer dues as settled and permits advancement to <strong>Final Enrollment</strong>.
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
                <i className="fa-solid fa-check me-1"></i> Save Payment & Issue Receipt
              </button>
            </div>

          </form>
        </div>
      </div>

      {/* ================= RECEIPT VIEW MODAL ================= */}
      {receiptModalData && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10001,
            padding: '20px'
          }}
          onClick={() => setReceiptModalData(null)}
        >
          <div
            style={{
              background: 'var(--c-surface)',
              borderRadius: '20px',
              maxWidth: '500px',
              width: '100%',
              padding: 'clamp(18px, 4vw, 32px)',
              boxSizing: 'border-box',
              boxShadow: '0 25px 50px rgba(0,0,0,0.25)',
              position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ textAlign: 'center', borderBottom: '1px dashed var(--c-border)', paddingBottom: '20px', marginBottom: '20px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px auto', fontSize: '20px' }}>
                <i className="fa-solid fa-receipt"></i>
              </div>
              <h3 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: '700', color: '#1E1B4B' }}>Official Payment Receipt</h3>
              <div style={{ fontSize: '13px', color: 'var(--c-text-muted)' }}>Receipt: <strong>{receiptModalData.receipt_number}</strong></div>
            </div>

            <div style={{ fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Applicant Name:</span>
                <strong style={{ color: 'var(--c-text-strong)' }}>{receiptModalData.full_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Application Number:</span>
                <strong style={{ color: 'var(--c-brand)' }}>{receiptModalData.adm_number}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Payment Mode:</span>
                <strong style={{ color: 'var(--c-text-strong)' }}>{receiptModalData.payment_mode}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Transaction Reference:</span>
                <code style={{ background: 'var(--c-surface-subtle)', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }}>{receiptModalData.gateway_reference}</code>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--c-text-muted)' }}>Date & Time:</span>
                <strong style={{ color: 'var(--c-text-strong)' }}>{receiptModalData.created_at}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--c-border)', paddingTop: '12px', marginTop: '6px' }}>
                <span style={{ fontSize: '14px', fontWeight: '700', color: '#1E1B4B' }}>
                  {receiptModalData.all_payments?.length > 1 ? 'Total Amount Paid (All Receipts):' : 'Total Amount Paid:'}
                </span>
                <strong style={{ fontSize: '15px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                  ₹{(receiptModalData.all_payments?.length > 1
                    ? receiptModalData.all_payments.reduce((s, p) => s + Number(p.amount || 0), 0)
                    : Number(receiptModalData.amount || 0)
                  ).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </strong>
              </div>
              {receiptModalData.all_payments?.length > 1 && (
                <div style={{ marginTop: '8px', padding: '10px 12px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)' }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Installment Receipts ({receiptModalData.all_payments.length})</div>
                  {receiptModalData.all_payments.map((p) => (
                    <div key={p.id || p.receipt_number} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', padding: '4px 0', borderBottom: '1px dashed var(--c-border)' }}>
                      <span><strong>{p.receipt_number}</strong> ({p.payment_mode}) &middot; {p.created_at}</span>
                      <strong style={{ color: 'var(--c-success-fg)' }}>₹{Number(p.amount || 0).toLocaleString('en-IN')}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '12px', marginTop: '28px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn btn-primary"
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  background: 'var(--c-brand)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                <i className="fa-solid fa-print me-1"></i> Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setReceiptModalData(null)}
                className="btn btn-outline"
                style={{
                  padding: '10px 20px',
                  borderRadius: '10px',
                  border: '1.5px solid var(--c-border)',
                  color: 'var(--c-text)',
                  background: 'var(--c-surface)',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgAdmissionsPayments;
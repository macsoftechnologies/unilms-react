import React, { useState, useEffect, useCallback, useRef } from 'react';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../components';
import { parentService } from '../../services/parent.service';
import { getCurrentAcademicYear, formatDate } from '../../utils/date';
import { useOnlinePayConfig, PayNowButton, OnlinePaymentsHistory, TestModeBanner } from '../../components/OnlinePayment';

const ParentFees = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [children, setChildren] = useState([]);
  const [activeChildId, setActiveChildId] = useState('');
  const [feesData, setFeesData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPolling, setIsPolling] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  // Legacy state kept minimal; online pay removed in favor of institutional accounts-desk payment instructions
  const pollTimerRef = useRef(null);
  const payConfig = useOnlinePayConfig(); // Version 1.1: online payment, if the college switched it on
  const [payKey, setPayKey] = useState(0);

  // Load Parent's Registered Wards
  useEffect(() => {
    let isMounted = true;
    const loadChildren = async () => {
      try {
        const res = await parentService.getChildren();
        const wardList = Array.isArray(res) ? res : (res?.data || []);
        if (isMounted) {
          if (wardList.length > 0) {
            setChildren(wardList);
            const savedId = localStorage.getItem('unilms_parent_active_child');
            const matched = savedId && wardList.find((w) => (w.student?.id || w.studentId) === savedId);
            const firstId = matched ? savedId : (wardList[0].student?.id || wardList[0].studentId);
            setActiveChildId(firstId);
          } else {
            setLoading(false);
          }
        }
      } catch (err) {
        console.error('Failed to load parent wards:', err);
        if (isMounted) setLoading(false);
      }
    };
    loadChildren();
    return () => { isMounted = false; };
  }, []);

  // Fetch Fee Ledger for Active Ward
  const fetchFees = useCallback(async (silent = false) => {
    if (!activeChildId) return;
    if (!silent) setLoading(true);
    else setIsPolling(true);

    try {
      const data = await parentService.getFees(activeChildId);
      setFeesData(data);
      setLastSynced(new Date());
    } catch (err) {
      console.error('Failed to load fees:', err);
    } finally {
      setLoading(false);
      setIsPolling(false);
    }
  }, [activeChildId]);

  useEffect(() => {
    fetchFees(false);

    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(() => {
      if (!document.hidden) fetchFees(true);
    }, 30000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [fetchFees]);

  const summary = feesData?.summary || {};
  const invoices = feesData?.invoices || [];
  const dueInvoices = invoices.filter((i) => Number(i.balanceAmount) > 0 && i.status !== 'PAID').map((i) => ({ id: i.id, invoiceNumber: i.invoiceNumber, balance: Number(i.balanceAmount) }));
  const afterPayment = () => { setPayKey((k) => k + 1); fetchFees(true); };

  // Extract all payments from invoices
  const allPayments = invoices.flatMap((inv) =>
    (inv.payments || []).map((p) => ({
      ...p,
      invoiceNumber: inv.invoiceNumber,
      invoiceTitle: inv.title,
    }))
  );

  const {
    currentPage: invPage,
    setCurrentPage: setInvPage,
    pageSize: invSize,
    setPageSize: setInvSize,
    paginatedItems: paginatedInvoices,
    totalItems: totalInvoices
  } = useTablePagination(invoices, 5);

  const {
    currentPage: payPage,
    setCurrentPage: setPayPage,
    pageSize: paySize,
    setPageSize: setPaySize,
    paginatedItems: paginatedPayments,
    totalItems: totalPayments
  } = useTablePagination(allPayments, 5);

  const paymentInstructions = feesData?.paymentInstructions || {
    message: 'Pay at the accounts office or transfer to the institutional bank account and collect your receipt from the accounts desk.',
    bankAccounts: [],
  };

  return (
    <div style={{ padding: '0 0 32px 0' }}>
      <ConfirmDialog />

      {/* Top Header & Ward Switcher */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
            Child:
          </span>
          {children.length > 0 ? (
            children.map((c) => {
              const st = c.student;
              const sId = st?.id || c.studentId;
              const isActive = sId === activeChildId;
              return (
                <button
                  key={sId}
                  type="button"
                  onClick={() => { setActiveChildId(sId); localStorage.setItem('unilms_parent_active_child', sId); }}
                  style={{
                    border: 'none',
                    background: isActive ? '#4F46E5' : '#EEF2FF',
                    color: isActive ? '#fff' : '#4F46E5',
                    padding: '8px 18px',
                    borderRadius: '20px',
                    fontWeight: '700',
                    fontSize: '13px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    boxShadow: isActive ? '0 4px 12px rgba(79, 70, 229, 0.25)' : 'none',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <i className="fa-solid fa-graduation-cap"></i>
                  {st ? `${st.firstName} ${st.lastName || ''}`.trim() : c.fatherName}
                  {isActive && <i className="fa-solid fa-circle-check ms-1" style={{ fontSize: '12px' }}></i>}
                </button>
              );
            })
          ) : (
            <span style={{ fontSize: '13px', color: 'var(--c-text-muted)' }}>Connecting to institutional registry...</span>
          )}
        </div>

        {/* Manual Refresh */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            type="button"
            onClick={() => fetchFees(false)}
            title="Refresh Data"
            style={{
              background: 'var(--c-surface)',
              border: '1px solid var(--c-border)',
              borderRadius: '8px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: '700',
              color: 'var(--c-brand)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <i className={`fa-solid fa-rotate-right ${isPolling ? 'fa-spin' : ''}`}></i> Refresh
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
        gap: '14px',
        marginBottom: '16px'
      }}>
        {/* Total Billed */}
        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', padding: '16px 18px', borderLeft: '4px solid #4F46E5' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Total Tuition &amp; Fees Billed</div>
          <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)', marginTop: '6px' }}>
            ₹{(summary.totalBilled || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-text-muted)', marginTop: '3px' }}>
            Academic Year {getCurrentAcademicYear()}
          </div>
        </div>

        {/* Total Paid */}
        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', padding: '16px 18px', borderLeft: '4px solid #10B981' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Total Amount Paid</div>
          <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '6px' }}>
            ₹{(summary.totalPaid || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '3px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> Receipts Generated
          </div>
        </div>

        {/* Outstanding Balance */}
        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', padding: '16px 18px', borderLeft: '4px solid #F59E0B' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Outstanding Balance</div>
          <div style={{ fontSize: '20px', fontWeight: '700', color: (summary.totalBalance || 0) > 0 ? '#D97706' : '#059669', marginTop: '6px' }}>
            ₹{(summary.totalBalance || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '12px', fontWeight: '700', color: (summary.totalBalance || 0) > 0 ? '#B45309' : '#059669', marginTop: '3px' }}>
            {(summary.totalBalance || 0) > 0 ? 'Pending Institutional Dues' : '✓ Zero Balance Dues'}
          </div>
        </div>

        {/* Standing Status */}
        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', padding: '16px 18px', borderLeft: '4px solid #06B6D4' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Financial Standing</div>
          <div style={{ fontSize: '15px', fontWeight: '700', color: (summary.totalBalance || 0) > 0 ? '#D97706' : '#059669', marginTop: '8px' }}>
            {(summary.totalBalance || 0) > 0 ? 'PAYMENT REQUIRED' : 'FEE CLEARED'}
          </div>
          <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-text-muted)', marginTop: '3px' }}>
            No exam gate blocks applied
          </div>
        </div>
      </div>

      {/* Version 1.1: online payment for parents */}
      {payConfig?.enabled && activeChildId && (
        <div style={{ background: 'var(--c-brand-tint)', border: '1px solid #C7D2FE', borderRadius: '12px', padding: '12px 16px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }} data-testid="online-pay-box">
          <div style={{ fontSize: '13px', color: '#3730A3', fontWeight: 600 }}><i className="fa-solid fa-bolt me-2"></i>Pay your ward&apos;s fees online with UPI, card or net banking.</div>
          {dueInvoices.length > 1 && (
            <PayNowButton config={payConfig} invoices={dueInvoices} studentId={activeChildId} onDone={afterPayment} small={false} testId="pay-all" label={`Pay all dues ₹${dueInvoices.reduce((t, i) => t + i.balance, 0).toLocaleString('en-IN')}`} />
          )}
        </div>
      )}
      <TestModeBanner config={payConfig} />

      {/* Fee Invoices Table Card */}
      <div style={{ background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--c-border)', padding: '18px', marginBottom: '18px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
        <h3 style={{ margin: '0 0 16px 0', fontSize: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-file-invoice-dollar" style={{ color: 'var(--c-brand)' }}></i> Academic Fee Invoices &amp; Demand Notes ({totalInvoices})
        </h3>

        {loading ? (
          <TableSkeletonLoader standalone rows={4} columns={7} />
        ) : paginatedInvoices.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--c-text-muted)' }}>
            <i className="fa-solid fa-receipt" style={{ fontSize: '36px', color: '#CBD5E1', marginBottom: '12px' }}></i>
            <p style={{ margin: 0, fontWeight: '700', fontSize: '13.5px' }}>No institutional fee invoices found for this student.</p>
          </div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)' }}>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Invoice No</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Fee Description</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Term</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Due Date</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Billed</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Paid</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Balance</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'center' }}>Status</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedInvoices.map((inv) => {
                    const isPaid = inv.status === 'PAID' || inv.balanceAmount <= 0;
                    const isPartial = inv.status === 'PARTIAL';

                    return (
                      <tr key={inv.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-brand)' }}>
                          {inv.invoiceNumber}
                        </td>
                        <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                          {inv.title}
                        </td>
                        <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)' }}>
                          {inv.semester || 'Semester 1'}
                        </td>
                        <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)', whiteSpace: 'nowrap' }}>
                          {inv.dueDate ? formatDate(inv.dueDate) : '—'}
                        </td>
                        <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                          ₹{inv.totalAmount?.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                          ₹{inv.paidAmount?.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '12px 14px', fontWeight: '700', color: isPaid ? '#059669' : '#D97706' }}>
                          ₹{inv.balanceAmount?.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <span style={{
                            padding: '4px 10px',
                            borderRadius: '20px',
                            fontSize: '12px',
                            fontWeight: '700',
                            background: isPaid ? '#DCFCE7' : isPartial ? '#FEF3C7' : '#FEE2E2',
                            color: isPaid ? '#15803D' : isPartial ? '#B45309' : '#B91C1C'
                          }}>
                            {inv.status}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                          {isPaid ? (
                            <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                              <i className="fa-solid fa-check me-1"></i> Cleared
                            </span>
                          ) : payConfig?.enabled ? (
                            <PayNowButton config={payConfig} invoices={[{ id: inv.id, invoiceNumber: inv.invoiceNumber, balance: Number(inv.balanceAmount) }]} studentId={activeChildId} onDone={afterPayment} testId={`pay-${inv.invoiceNumber}`} />
                          ) : (
                            <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>
                              <i className="fa-solid fa-building-columns me-1"></i> Pay at Accounts Office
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
              currentPage={invPage}
              setCurrentPage={setInvPage}
              pageSize={invSize}
              setPageSize={setInvSize}
              totalItems={totalInvoices}
            />
          </>
        )}
      </div>

      {activeChildId && <OnlinePaymentsHistory studentId={activeChildId} refreshKey={payKey} onChanged={afterPayment} />}

      {/* Payment History & Receipts Table Card */}
      <div style={{ background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--c-border)', padding: '18px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
        <h3 style={{ margin: '0 0 16px 0', fontSize: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-receipt" style={{ color: 'var(--c-success-fg)' }}></i> Institutional Receipts &amp; Payment Transactions ({totalPayments})
        </h3>

        {paginatedPayments.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '30px 20px', color: 'var(--c-text-muted)' }}>
            <p style={{ margin: 0, fontWeight: '600', fontSize: '13px' }}>No previous transaction receipts logged for this account.</p>
          </div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)' }}>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Receipt No</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Date</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Mode</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Txn Reference</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Amount</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'center' }}>Status</th>
                    <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'right' }}>Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedPayments.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                        {p.receiptNumber}
                      </td>
                      <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)', whiteSpace: 'nowrap' }}>
                        {formatDate(p.paymentDate || p.createdAt)}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                        {String(p.paymentMode || '').toUpperCase() === 'ONLINE' ? 'Online (Razorpay)' : (p.paymentMode || 'UPI')}
                      </td>
                      <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)' }}>
                        {p.transactionRef || 'N/A'}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                        ₹{Number(p.amountPaid)?.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <span style={{ padding: '3px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '700', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)' }}>
                          SUCCESSFUL
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => {
                            const win = window.open('', '_blank', 'width=620,height=460');
                            if (!win) return;
                            win.document.write(`<html><head><title>Fee Receipt ${p.receiptNumber}</title><style>body{font-family:sans-serif;padding:28px;color:#111}table{width:100%;border-collapse:collapse;margin-top:14px}td{padding:8px;border:1px solid #ddd;font-size:13px}</style></head><body><h2>Official Fee Payment Receipt</h2><table><tr><td><strong>Receipt No</strong></td><td>${p.receiptNumber}</td></tr><tr><td><strong>Date</strong></td><td>${formatDate(p.paymentDate || p.createdAt)}</td></tr><tr><td><strong>Amount Paid</strong></td><td>₹${Number(p.amountPaid || 0).toLocaleString('en-IN')}</td></tr><tr><td><strong>Payment Mode</strong></td><td>${p.paymentMode || '—'}</td></tr><tr><td><strong>Reference</strong></td><td>${p.transactionRef || '—'}</td></tr></table><script>window.print();</script></body></html>`);
                            win.document.close();
                          }}
                          style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontSize: '12px', fontWeight: 700, cursor: 'pointer', color: 'var(--c-text)' }}
                        >
                          <i className="fa-solid fa-print me-1"></i> View / Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={payPage}
              setCurrentPage={setPayPage}
              pageSize={paySize}
              setPageSize={setPaySize}
              totalItems={totalPayments}
            />
          </>
        )}
      </div>

      {/* How to Pay Fees */}
      <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderLeft: '4px solid #4F46E5', borderRadius: '14px', padding: '18px 20px', marginTop: '20px' }}>
        <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--c-text-strong)', marginBottom: '6px' }}>
          <i className="fa-solid fa-building-columns me-2" style={{ color: 'var(--c-brand)' }}></i>
          How to Pay Fees
        </div>
        <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>
          {paymentInstructions.message}
        </p>
        {Array.isArray(paymentInstructions.bankAccounts) && paymentInstructions.bankAccounts.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            {paymentInstructions.bankAccounts.map((b) => (
              <div key={b.id} style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', borderRadius: '10px', padding: '10px 14px', fontSize: '12.5px' }}>
                <div style={{ fontWeight: '700', color: 'var(--c-text-strong)' }}>{b.accountName}</div>
                <div style={{ color: 'var(--c-text)' }}>A/C: <strong>{b.accountNumber}</strong> {b.ifscCode ? `• IFSC: ${b.ifscCode}` : ''}</div>
                {b.branch && <div style={{ color: 'var(--c-text-muted)', fontSize: '12px' }}>{b.branch}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ParentFees;

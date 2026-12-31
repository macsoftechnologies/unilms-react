import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import accountsService from '../../../services/accounts.service';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog, IndianDateInput } from '../../../components';
import usePagedList from '../../../hooks/usePagedList';
import { notify } from '../../../utils/notify';

import { formatDate } from '../../../utils/date';
const OrgAccountsTransactions = () => {
  const [heads, setHeads] = useState([]);
  const [banks, setBanks] = useState([]);

  const [toastMsg, setToastMsg] = useState(null);
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(null);
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [reverseTarget, setReverseTarget] = useState(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);

  const {
    items: transactions,
    total: totalItems,
    page: currentPage,
    pageSize,
    counts,
    loading: listLoading,
    isTruncated,
    search,
    filters,
    fromDate,
    toDate,
    setSearch,
    setFilter,
    setDateRange,
    setPage: setCurrentPage,
    setPageSize,
    resetFilters,
    refresh: refreshTransactions,
  } = usePagedList(
    (params) => accountsService.getTransactions(params),
    {
      defaultPageSize: 10,
      defaultSortBy: 'transactionDate',
      defaultSortOrder: 'desc',
    }
  );

  const typeFilter = filters.type || 'All';
  const loading = lookupsLoading || listLoading;

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const handleExport = async (format) => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/accounts/transactions/export', {
        format,
        search: search || undefined,
        type: typeFilter !== 'All' ? typeFilter : undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      }, `account-transactions.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
    } catch (err) {
      showToast(err.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const { confirmAction, ConfirmModal } = useConfirmDialog();

  // New Transaction Form State
  const [formData, setFormData] = useState({
    transaction_date: new Date().toISOString().split('T')[0],
    type: 'Expense',
    head_id: '',
    bank_account_id: '',
    from_bank_account_id: '',
    to_bank_account_id: '',
    amount: '',
    party_name: '',
    reference_no: '',
    description: ''
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadData = useCallback(async (isBackground = false) => {
    if (isBackground) setIsSyncing(true);
    else setLookupsLoading(true);

    try {
      const [headsData, banksData] = await Promise.all([
        accountsService.getHeads(),
        accountsService.getBanks()
      ]);

      setHeads(headsData || []);
      setBanks(banksData || []);

      if (headsData?.length > 0 && !formData.head_id) {
        setFormData(prev => ({
          ...prev,
          head_id: prev.head_id || String(headsData[0].id),
          bank_account_id: prev.bank_account_id || (banksData?.length > 0 ? String(banksData[0].id) : '')
        }));
      }

      if (isBackground) await refreshTransactions();
      setLastSyncTime(new Date());
    } catch (e) {
      console.error('Failed to load transaction data:', e);
    } finally {
      setLookupsLoading(false);
      setIsSyncing(false);
    }
  }, [formData.head_id, refreshTransactions]);

  useEffect(() => {
    loadData();

    const interval = setInterval(() => {
      loadData(true);
    }, 30000);

    return () => clearInterval(interval);
  }, [loadData]);

  const handleRecordTransaction = async (e) => {
    e.preventDefault();
    const amt = parseFloat(formData.amount);
    if (!amt || amt <= 0) {
      notify('Please enter a valid amount.', 'warning');
      return;
    }
    if (!formData.bank_account_id) {
      notify('Please select a Paying / Receiving Bank or Cash Account.', 'warning');
      return;
    }

    try {
      const isContra = ['Deposit', 'Withdrawal', 'Contra'].includes(formData.type);
      const isCredit = ['Income'].includes(formData.type);
      const voucherType = isContra ? 'Contra' : (isCredit ? 'Receipt' : 'Payment');

      await accountsService.createTransaction({
        transactionDate: formData.transaction_date,
        type: formData.type,
        voucherType,
        headId: isContra ? null : (formData.head_id || null),
        bankAccountId: isContra ? (formData.to_bank_account_id || null) : (formData.bank_account_id || null),
        fromBankAccountId: isContra ? (formData.from_bank_account_id || null) : undefined,
        toBankAccountId: isContra ? (formData.to_bank_account_id || null) : undefined,
        amount: amt,
        partyName: formData.party_name.trim() || 'Direct Account Entry',
        referenceNo: formData.reference_no.trim() || `REF-${Date.now().toString().slice(-6)}`,
        description: formData.description.trim() || `${formData.type} entry logged in ledger`
      });

      showToast(`Transaction of ₹${amt.toLocaleString('en-IN')} posted successfully.`);

      setFormData(prev => ({
        ...prev,
        amount: '',
        party_name: '',
        reference_no: '',
        description: ''
      }));

      await loadData();
    } catch (err) {
      showToast(err.message || 'Failed to record transaction');
    }
  };

  const handleOpenReverse = (tx) => {
    setReverseTarget(tx);
    setReverseReason('');
  };

  const handleConfirmReverse = async (e) => {
    e.preventDefault();
    if (!reverseTarget) return;
    const reason = reverseReason.trim();
    if (!reason) {
      notify('Please enter a reason to reverse this voucher.', 'warning');
      return;
    }
    setReversing(true);
    try {
      await accountsService.reverseTransaction(reverseTarget.id, reason);
      showToast(`Voucher ${reverseTarget.voucher_number || reverseTarget.voucherNumber} reversed.`);
      setReverseTarget(null);
      setReverseReason('');
      await loadData();
    } catch (err) {
      notify(err.response?.data?.message || err.message || 'Reversal failed', 'error');
    } finally {
      setReversing(false);
    }
  };

  const paginatedTransactions = transactions;

  const totalReceipts = transactions
    .filter(t => (t.transaction_type || t.transactionType) === 'Credit')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalPayments = transactions
    .filter(t => (t.transaction_type || t.transactionType) === 'Debit')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  return (
    <>
      {/* Toast Alert */}
      {toastMsg && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: '#1e293b',
          color: '#fff',
          padding: '12px 20px',
          borderRadius: '10px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '13px',
          fontWeight: '600'
        }}>
          <i className="fa-solid fa-circle-check" style={{ color: 'var(--c-success-fg)' }}></i>
          {toastMsg}
        </div>
      )}

      {/* Top Header Card */}
      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color, var(--c-border))',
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
            <i className="fa-solid fa-money-bill-transfer"></i>
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary, #0f172a)', letterSpacing: '-0.3px' }}>
                Transactions
              </h2>
              {isSyncing && (
                <span className="badge" style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', fontSize: '12px', padding: '2px 8px', borderRadius: '12px' }}>
                  <i className="fa-solid fa-rotate fa-spin me-1"></i> Syncing...
                </span>
              )}
            </div>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Journal, Payment, Receipt and Contra Vouchers
              {lastSyncTime && (
                <span style={{ marginLeft: '10px', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                  &bull; Last synced: {lastSyncTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => loadData(false)}
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 14px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', fontSize: '13px', cursor: 'pointer' }}
          >
            <i className={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`}></i>
            <span>Refresh</span>
          </button>
          <Link 
            to="/unilms/org/accounts" 
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--card-bg, #fff)', color: 'var(--text-primary, #0f172a)', whiteSpace: 'nowrap' }}
          >
            <i className="fa-solid fa-chart-pie" style={{ color: 'var(--c-brand)' }}></i>
            <span>Dashboard</span>
          </Link>
          <Link 
            to="/unilms/org/accounts/heads" 
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--card-bg, #fff)', color: 'var(--text-primary, #0f172a)', whiteSpace: 'nowrap' }}
          >
            <i className="fa-solid fa-tags" style={{ color: 'var(--c-brand)' }}></i>
            <span>Chart of Accounts</span>
          </Link>
          <Link 
            to="/unilms/org/accounts/banks" 
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--card-bg, #fff)', color: 'var(--text-primary, #0f172a)', whiteSpace: 'nowrap' }}
          >
            <i className="fa-solid fa-building-columns" style={{ color: 'var(--c-brand)' }}></i>
            <span>Bank &amp; Cash</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '16px' }}>
        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Receipts</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '4px' }}>
              ₹{totalReceipts.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '4px' }}>Credit Inflow Vouchers</div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-arrow-down-left"></i>
          </div>
        </div>

        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Disbursements</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-danger-fg)', marginTop: '4px' }}>
              ₹{totalPayments.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', marginTop: '4px' }}>Debit Payment Vouchers</div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--c-danger-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-arrow-up-right"></i>
          </div>
        </div>

        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Net Movement</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: (totalReceipts - totalPayments) >= 0 ? '#4F46E5' : '#EF4444', marginTop: '4px' }}>
              ₹{(totalReceipts - totalPayments).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--c-brand)', marginTop: '4px' }}>{transactions.length} Total Vouchers</div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(79, 70, 229, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-scale-balanced"></i>
          </div>
        </div>
      </div>

      {/* Main Grid: Form on Left + Table on Right */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(min(100%, 320px), 360px) 1fr', gap: '16px', alignItems: 'start' }}>
        {/* Record Transaction Form */}
        <div className="card" style={{ background: 'var(--c-surface)', padding: '22px 24px', borderRadius: '14px', border: '1px solid var(--border-color, var(--c-border))', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <h2 style={{ marginTop: 0, fontSize: '15px', fontWeight: '700', marginBottom: '16px', color: 'var(--c-text-strong)' }}>
            Post New Voucher
          </h2>
          <form onSubmit={handleRecordTransaction}>
            <div className="form-group" style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>Voucher Date *</label>
              <IndianDateInput 
                required 
                value={formData.transaction_date}
                onChange={(val) => setFormData({ ...formData, transaction_date: val })}
                className="form-control" 
                style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
              />
            </div>

            <div className="form-group" style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>Nature of Entry *</label>
              <select 
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                className="form-control" 
                required
                style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
              >
                <option value="Expense">Expense / Payment (Debit)</option>
                <option value="Income">Income / Receipt (Credit)</option>
                <option value="Deposit">Bank Deposit (Contra)</option>
                <option value="Withdrawal">Bank Withdrawal (Contra)</option>
                <option value="Refund">Fee Refund / Reversal</option>
              </select>
            </div>

            {!['Deposit', 'Withdrawal', 'Contra'].includes(formData.type) ? (
              <>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>Account Head *</label>
                  <select 
                    value={formData.head_id}
                    onChange={(e) => setFormData({ ...formData, head_id: e.target.value })}
                    className="form-control" 
                    required
                    style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
                  >
                    <option value="">Select Ledger Head...</option>
                    {heads.map(h => (
                      <option key={h.id} value={h.id}>
                        {h.gl_code || h.code} - {h.head_name || h.name} ({h.head_type || h.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>Paying / Receiving Account *</label>
                  <select 
                    value={formData.bank_account_id}
                    onChange={(e) => setFormData({ ...formData, bank_account_id: e.target.value })}
                    className="form-control" 
                    required
                    style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
                  >
                    <option value="">Select Bank / Cash Drawer...</option>
                    {banks.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.account_name || b.accountName} ({b.type || b.accountType}) - Bal: ₹{Number(b.current_balance || b.currentBalance || 0).toLocaleString('en-IN')}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>From Account (Source) *</label>
                  <select
                    value={formData.from_bank_account_id}
                    onChange={(e) => setFormData({ ...formData, from_bank_account_id: e.target.value })}
                    className="form-control"
                    required
                    style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
                  >
                    <option value="">Select Source Account...</option>
                    {banks.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.account_name || b.accountName} ({b.type || b.accountType}) - Bal: ₹{Number(b.current_balance || b.currentBalance || 0).toLocaleString('en-IN')}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>To Account (Destination) *</label>
                  <select
                    value={formData.to_bank_account_id}
                    onChange={(e) => setFormData({ ...formData, to_bank_account_id: e.target.value })}
                    className="form-control"
                    required
                    style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
                  >
                    <option value="">Select Destination Account...</option>
                    {banks.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.account_name || b.accountName} ({b.type || b.accountType}) - Bal: ₹{Number(b.current_balance || b.currentBalance || 0).toLocaleString('en-IN')}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="form-group" style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>Amount (₹) *</label>
              <input 
                type="number" 
                required 
                min="0.01" 
                step="0.01" 
                placeholder="0.00"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                className="form-control" 
                style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
              />
            </div>

            <div className="form-group" style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>Party / Payee / Student</label>
              <input 
                type="text" 
                placeholder="e.g. Aditya Sharma, Tata Power"
                value={formData.party_name}
                onChange={(e) => setFormData({ ...formData, party_name: e.target.value })}
                className="form-control" 
                style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
              />
            </div>

            <div className="form-group" style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>Reference / Cheque / UTR No.</label>
              <input 
                type="text" 
                placeholder="e.g. UTR-9821884, CHQ-1044"
                value={formData.reference_no}
                onChange={(e) => setFormData({ ...formData, reference_no: e.target.value })}
                className="form-control" 
                style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
              />
            </div>

            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--c-text-strong)' }}>Narration / Description</label>
              <textarea 
                rows="2" 
                placeholder="Notes on the financial transaction..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="form-control" 
                style={{ width: '100%', padding: '9px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
              ></textarea>
            </div>

            <button 
              type="submit" 
              className="btn btn-primary" 
              style={{ width: '100%', padding: '11px', fontWeight: '700', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', border: 'none', cursor: 'pointer', boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)' }}
            >
              Post Voucher
            </button>
          </form>
        </div>

        {/* Transactions Table Card */}
        <div className="card" style={{ background: 'var(--c-surface)', padding: 0, borderRadius: '14px', border: '1px solid var(--border-color, var(--c-border))', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
          <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border-color, var(--c-border))' }}>
            <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              Voucher Audit Trail ({totalItems})
            </h2>
            <ListFilters
              search={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search voucher no, reference, party, description..."
              statusChips={[
                { value: 'All', label: 'All Vouchers', count: counts?.all },
                { value: 'Income', label: 'Receipts (Credit)', count: counts?.Income },
                { value: 'Expense', label: 'Payments (Debit)', count: counts?.Expense },
              ]}
              activeStatus={typeFilter}
              onStatusChange={(val) => setFilter('type', val === 'All' ? '' : val)}
              showDateRange
              fromDate={fromDate}
              toDate={toDate}
              onDateRangeChange={setDateRange}
              onReset={resetFilters}
              onExport={handleExport}
              exporting={exporting}
              exportWarning={exportWarning}
              isTruncated={isTruncated}
              total={totalItems}
            />
          </div>

          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', margin: 0 }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)' }}>
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Voucher / Date</th>
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Head &amp; Narration</th>
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Account</th>
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'right' }}>Amount</th>
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={5} rows={pageSize || 6} />
                ) : paginatedTransactions.length > 0 ? (
                  paginatedTransactions.map(t => {
                    const isCredit = (t.transaction_type || t.transactionType) === 'Credit';
                    return (
                      <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 20px' }}>
                          <strong style={{ fontSize: '13px', color: 'var(--c-brand)', display: 'block' }}>{t.voucher_number || t.voucherNumber}</strong>
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{formatDate(t.transaction_date || t.transactionDate)} &bull; <span style={{ fontWeight: '600' }}>{t.voucher_type || t.voucherType}</span></div>
                          {t.reference_no && <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>Ref: {t.reference_no}</div>}
                        </td>
                        <td style={{ padding: '14px 20px' }}>
                          <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{t.head_name || t.headName}</div>
                          <div style={{ fontSize: '12px', color: 'var(--c-text)' }}>Party: <strong>{t.party_name || t.partyName || '—'}</strong></div>
                          {t.description && <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontStyle: 'italic', marginTop: '2px' }}>{t.description}</div>}
                        </td>
                        <td style={{ padding: '14px 20px', fontSize: '13px', color: 'var(--c-text)' }}>
                          <span style={{ fontWeight: '600', color: 'var(--c-text-strong)' }}>{t.bank_name || t.bankName || 'Cash / Bank'}</span>
                        </td>
                        <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: '700', fontSize: '13.5px', color: isCredit ? '#059669' : '#DC2626' }}>
                          {isCredit ? '+' : '-'}₹{Number(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', justifyContent: 'flex-end' }}>
                            <button 
                              type="button" 
                              onClick={() => setSelectedVoucher(t)} 
                              className="btn btn-outline" 
                              style={{ padding: '5px 12px', fontSize: '12px', borderRadius: '6px', color: 'var(--c-brand)', borderColor: '#C7D2FE', background: 'var(--c-brand-tint)', fontWeight: '700', cursor: 'pointer' }}
                              title="View voucher details"
                            >
                              <i className="fa-solid fa-eye me-1"></i> View
                            </button>
                            {t.status !== 'REVERSED' && !String(t.voucher_number || t.voucherNumber || '').startsWith('REV-') && (
                              <button
                                type="button"
                                onClick={() => handleOpenReverse(t)}
                                className="btn btn-outline"
                                style={{ padding: '5px 10px', fontSize: '12px', borderRadius: '6px', color: 'var(--c-danger-fg)', borderColor: '#FECACA', background: 'var(--c-danger-bg)', fontWeight: '700', cursor: 'pointer' }}
                                title="Reverse voucher with opposite entry"
                              >
                                <i className="fa-solid fa-rotate-left me-1"></i> Reverse
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: '28px', color: 'var(--c-text-muted)' }}>
                      No voucher transactions found matching criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ padding: '12px 20px', borderTop: '1px solid var(--c-border)' }}>
            <TablePagination
              currentPage={currentPage}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </div>
      </div>

      {selectedVoucher && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedVoucher(null);
          }}
        >
          <div style={{ background: 'var(--c-surface)', borderRadius: '16px', width: '100%', maxWidth: '520px', padding: '18px', boxShadow: '0 20px 45px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '16px', borderBottom: '1px solid var(--c-border)' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  Voucher Details
                </h3>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                  {selectedVoucher.voucher_number || selectedVoucher.voucherNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVoucher(null)}
                style={{ background: 'transparent', border: 'none', fontSize: '18px', cursor: 'pointer', color: 'var(--c-text-muted)' }}
              >
                &times;
              </button>
            </div>

            {(() => {
              const isCredit = (selectedVoucher.transaction_type || selectedVoucher.transactionType) === 'Credit';
              const rawDate = selectedVoucher.transaction_date || selectedVoucher.transactionDate || selectedVoucher.createdAt;
              const dateStr = rawDate ? new Date(rawDate).toLocaleDateString('en-GB') : '—';
              return (
                <div style={{ display: 'grid', gap: '12px', fontSize: '13px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', borderRadius: '10px', background: isCredit ? '#ECFDF5' : '#FEF2F2', border: `1px solid ${isCredit ? '#A7F3D0' : '#FECACA'}` }}>
                    <span style={{ fontWeight: '700', color: 'var(--c-text)' }}>
                      {selectedVoucher.voucher_type || selectedVoucher.voucherType || 'Voucher'} ({isCredit ? 'Credit' : 'Debit'})
                    </span>
                    <strong style={{ fontSize: '14px', color: isCredit ? '#059669' : '#DC2626' }}>
                      {isCredit ? '+' : '-'}₹{Number(selectedVoucher.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', background: 'var(--c-surface-subtle)', padding: '14px', borderRadius: '10px', border: '1px solid var(--c-border)' }}>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Date</div>
                      <div style={{ fontWeight: '600', color: 'var(--c-text-strong)', marginTop: '2px' }}>{dateStr}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Status</div>
                      <div style={{ fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '2px' }}>{selectedVoucher.status || 'POSTED'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Party / Payee</div>
                      <div style={{ fontWeight: '600', color: 'var(--c-text-strong)', marginTop: '2px' }}>{selectedVoucher.party_name || selectedVoucher.partyName || '—'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Reference No</div>
                      <div style={{ fontWeight: '600', color: 'var(--c-text-strong)', marginTop: '2px' }}>{selectedVoucher.reference_no || selectedVoucher.referenceNo || '—'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Bank / Account</div>
                      <div style={{ fontWeight: '600', color: 'var(--c-text-strong)', marginTop: '2px' }}>{selectedVoucher.bank_name || selectedVoucher.bankName || 'Cash / Bank'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Account Head</div>
                      <div style={{ fontWeight: '600', color: 'var(--c-text-strong)', marginTop: '2px' }}>{selectedVoucher.head_name || selectedVoucher.headName || '—'}</div>
                    </div>
                  </div>
                  <div style={{ background: 'var(--c-surface-subtle)', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--c-border)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>Description</div>
                    <div style={{ color: 'var(--c-text)', lineHeight: '1.45' }}>{selectedVoucher.description || '—'}</div>
                  </div>
                </div>
              );
            })()}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
              <button
                type="button"
                onClick={() => setSelectedVoucher(null)}
                style={{ padding: '8px 18px', borderRadius: '8px', border: 'none', background: 'var(--c-brand)', color: '#fff', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {reverseTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !reversing) setReverseTarget(null);
          }}
        >
          <form
            onSubmit={handleConfirmReverse}
            style={{ background: 'var(--c-surface)', borderRadius: '16px', width: '100%', maxWidth: '460px', padding: '18px', boxShadow: '0 20px 45px rgba(0,0,0,0.2)' }}
          >
            <h3 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              Reverse Voucher {reverseTarget.voucher_number || reverseTarget.voucherNumber}
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--c-text-muted)' }}>
              An opposite voucher of ₹{Number(reverseTarget.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} will be posted and the original will remain in the daybook.
            </p>
            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)', display: 'block', marginBottom: '6px' }}>
                Reason for Reversal *
              </label>
              <textarea
                rows="3"
                required
                placeholder="e.g. Duplicate entry or wrong bank account selected"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                className="form-control"
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={reversing}
                onClick={() => setReverseTarget(null)}
                className="btn btn-outline"
                style={{ padding: '8px 16px', borderRadius: '8px', fontSize: '13px', fontWeight: '600' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reversing}
                className="btn btn-primary"
                style={{ padding: '8px 16px', borderRadius: '8px', fontSize: '13px', fontWeight: '700', background: '#DC2626', borderColor: '#DC2626' }}
              >
                {reversing ? 'Reversing...' : 'Confirm Reverse'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal />
    </>
  );
};

export default OrgAccountsTransactions;

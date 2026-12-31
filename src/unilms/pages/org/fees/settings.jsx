import React, { useState, useEffect, useCallback } from 'react';
import { useConfirmDialog } from '../../../components';
import financeService from '../../../services/finance.service';
import accountsService from '../../../services/accounts.service';
import studentsService from '../../../services/students.service';
import academicsService from '../../../services/academics.service';
import { notify } from '../../../utils/notify';
import { formatDateTime } from '../../../utils/date';
import apiClient from '../../../services/api';

const formatDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${dt.getFullYear()}`;
};

const formatInr = (val) => `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// S5: same modes as the Collect Fee screen (plus ONLINE for gateway payments).
const PAYMENT_MODES = ['CASH', 'UPI', 'NEFT', 'CHEQUE', 'DD', 'ONLINE'];
const PAYMENT_MODE_LABELS = { CASH: 'Cash', UPI: 'UPI / QR Code', NEFT: 'Netbanking / NEFT / RTGS', CHEQUE: 'Cheque', DD: 'Demand Draft (DD)', ONLINE: 'Online Gateway' };

const OrgFeesSettings = () => {
  const { confirm, promptDialog, ConfirmDialog } = useConfirmDialog();
  const [activeTab, setActiveTab] = useState('accounting');
  const [loading, setLoading] = useState(false);

  // Reference data
  const [heads, setHeads] = useState([]);
  const [banks, setBanks] = useState([]);
  const [feeTypes, setFeeTypes] = useState([]);
  const [students, setStudents] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [noDuesStudentId, setNoDuesStudentId] = useState('');
  const [noDuesResult, setNoDuesResult] = useState(null);
  const [checkingNoDues, setCheckingNoDues] = useState(false);

  // 1. Accounting Settings
  const [acctForm, setAcctForm] = useState({
    feeIncomeHeadId: '',
    concessionHeadId: '',
    lateFeeHeadId: '',
    refundHeadId: '',
    bankByModeJson: {},
    receiptCancelSameDayRole: 'cashier',
    receiptPrefix: '',
  });
  const [savingAcct, setSavingAcct] = useState(false);

  // 2. Concessions
  const [concessions, setConcessions] = useState([]);
  const [concStatusFilter, setConcStatusFilter] = useState('ALL');
  const [concForm, setConcForm] = useState({
    studentId: '',
    academicYearId: '',
    semester: '',
    feeTypeId: '',
    kind: 'MERIT',
    payer: 'COLLEGE',
    mode: 'AMOUNT',
    value: '',
    reason: '',
  });
  const [savingConc, setSavingConc] = useState(false);

  // 3. Late Fee Rules
  const [rules, setRules] = useState([]);
  // F07-14: history of late fee runs for this college.
  const [lateRuns, setLateRuns] = useState([]);
  const loadLateRuns = useCallback(async () => {
    try {
      const r = await apiClient.get('/finance/late-fees/runs');
      setLateRuns(Array.isArray(r) ? r : (Array.isArray(r?.data) ? r.data : []));
    } catch {
      setLateRuns([]);
    }
  }, []);
  const [ruleForm, setRuleForm] = useState({
    id: '',
    feeTypeId: '',
    graceDays: 7,
    mode: 'PER_DAY',
    amount: 50,
    maxAmount: '',
    active: true,
  });
  const [runningLateFees, setRunningLateFees] = useState(false);
  const [waiveForm, setWaiveForm] = useState({ invoiceId: '', amount: '', reason: '' });
  // N4-02: errors stay visible under the form, not only as a short toast.
  const [waiveError, setWaiveError] = useState('');
  const [refundError, setRefundError] = useState('');

  // 4. Refunds
  const [refunds, setRefunds] = useState([]);
  const [refundForm, setRefundForm] = useState({
    paymentId: '',
    amount: '',
    mode: 'UPI',
    bankAccountId: '',
    utrOrChequeNo: '',
    reason: '',
  });
  const [savingRefund, setSavingRefund] = useState(false);

  // 5. Cancelled Receipts
  const [cancelledPayments, setCancelledPayments] = useState([]);

  const loadReferenceData = useCallback(async () => {
    try {
      const [hRes, bRes, ftRes, stRes, ayRes] = await Promise.all([
        accountsService.getHeads().catch(() => []),
        accountsService.getBanks().catch(() => []),
        financeService.getFeeTypes().catch(() => []),
        studentsService.lookupStudents({ limit: 200 }).catch(() => []),
        academicsService.getAcademicYears().catch(() => []),
      ]);
      setHeads(Array.isArray(hRes) ? hRes : hRes?.data || []);
      setBanks(Array.isArray(bRes) ? bRes : bRes?.data || []);
      setFeeTypes(Array.isArray(ftRes) ? ftRes : ftRes?.data || []);
      const stList = Array.isArray(stRes) ? stRes : stRes?.data || stRes?.items || [];
      setStudents(stList);
      setAcademicYears(Array.isArray(ayRes) ? ayRes : ayRes?.data || []);
    } catch {
      // ignore non-fatal lookup errors
    }
  }, []);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'accounting') {
        const res = await financeService.getAccountingSettings();
        const cfg = res?.data || res || {};
        setAcctForm({
          feeIncomeHeadId: cfg.feeIncomeHeadId || '',
          concessionHeadId: cfg.concessionHeadId || '',
          lateFeeHeadId: cfg.lateFeeHeadId || '',
          refundHeadId: cfg.refundHeadId || '',
          bankByModeJson: cfg.bankByModeJson || {},
          receiptCancelSameDayRole: cfg.receiptCancelSameDayRole || 'cashier',
          receiptPrefix: cfg.receiptPrefix || '',
        });
      } else if (activeTab === 'concessions') {
        const res = await financeService.getConcessions({ status: concStatusFilter });
        setConcessions(Array.isArray(res) ? res : res?.data || []);
      } else if (activeTab === 'latefees') {
        const res = await financeService.getLateFeeRules();
        setRules(Array.isArray(res) ? res : res?.data || []);
        loadLateRuns();
      } else if (activeTab === 'refunds') {
        const res = await financeService.getRefunds();
        setRefunds(Array.isArray(res) ? res : res?.data || []);
      } else if (activeTab === 'cancelled') {
        const res = await financeService.getCancelledPayments();
        setCancelledPayments(Array.isArray(res) ? res : res?.data || []);
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load fee operations data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [activeTab, concStatusFilter]);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  // Handlers
  const handleSaveAccounting = async (e) => {
    e.preventDefault();
    setSavingAcct(true);
    try {
      await financeService.saveAccountingSettings(acctForm);
      notify('Fee accounting settings saved.', 'success');
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to save accounting settings.', 'error');
    } finally {
      setSavingAcct(false);
    }
  };

  const handleCreateConcession = async (e) => {
    e.preventDefault();
    if (!concForm.studentId || !concForm.value) {
      notify('Select a student and enter concession value.', 'warning');
      return;
    }
    setSavingConc(true);
    try {
      await financeService.createConcession({
        ...concForm,
        value: Number(concForm.value),
        feeTypeId: concForm.feeTypeId || null,
        academicYearId: concForm.academicYearId || null,
        semester: concForm.semester ? Number(concForm.semester) : null,
      });
      notify('Concession request created.', 'success');
      setConcForm({ studentId: '', academicYearId: '', semester: '', feeTypeId: '', kind: 'MERIT', payer: 'COLLEGE', mode: 'AMOUNT', value: '', reason: '' });
      loadTabData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to create concession.', 'error');
    } finally {
      setSavingConc(false);
    }
  };

  const handleDecideConcession = async (item, decision) => {
    let reason = '';
    if (decision === 'REJECTED' || decision === 'CANCELLED') {
      reason = await promptDialog({
        title: `${decision === 'REJECTED' ? 'Reject' : 'Cancel'} Concession`,
        message: 'Provide a mandatory reason for this decision.',
        placeholder: 'Enter reason...',
        confirmText: decision === 'REJECTED' ? 'Reject' : 'Cancel',
        variant: 'danger',
        required: true,
      });
      if (!reason || !reason.trim()) return;
    } else {
      const ok = await confirm({
        title: 'Approve Concession',
        message: `Approve ${item.kind} concession of ${item.mode === 'PERCENT' ? `${item.value}%` : formatInr(item.value)}?`,
        confirmText: 'Approve',
      });
      if (!ok) return;
    }

    try {
      await financeService.decideConcession(item.id, decision, reason);
      notify(`Concession ${decision.toLowerCase()}.`, 'success');
      loadTabData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Decision failed.', 'error');
    }
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    try {
      await financeService.saveLateFeeRule({
        ...ruleForm,
        id: ruleForm.id || undefined,
        feeTypeId: ruleForm.feeTypeId || null,
        graceDays: Number(ruleForm.graceDays || 0),
        amount: Number(ruleForm.amount || 0),
        maxAmount: ruleForm.maxAmount === '' ? null : Number(ruleForm.maxAmount),
      });
      notify('Late fee rule saved.', 'success');
      setRuleForm({ id: '', feeTypeId: '', graceDays: 7, mode: 'PER_DAY', amount: 50, maxAmount: '', active: true });
      loadTabData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to save late fee rule.', 'error');
    }
  };

  const handleApplyLateFees = async () => {
    const ok = await confirm({
      title: 'Run Late Fee Calculation',
      message: 'Apply active late fee rules to all overdue invoices now?',
      confirmText: 'Run Now',
    });
    if (!ok) return;
    setRunningLateFees(true);
    try {
      const res = await financeService.applyLateFees();
      const count = res?.updated ?? res?.data?.updated ?? 0;
      notify(`Late fee run completed. ${count} invoice(s) updated.`, 'success');
    } catch (err) {
      notify(err?.response?.data?.message || 'Late fee run failed.', 'error');
    } finally {
      setRunningLateFees(false);
      loadLateRuns();
    }
  };

  const handleWaiveLateFee = async (e) => {
    e.preventDefault();
    if (!waiveForm.invoiceId || !waiveForm.amount || !waiveForm.reason.trim()) {
      notify('Invoice ID, waive amount, and reason are required.', 'warning');
      return;
    }
    setWaiveError('');
    try {
      await financeService.waiveLateFee(waiveForm.invoiceId.trim(), Number(waiveForm.amount), waiveForm.reason.trim());
      notify('Late fee waived.', 'success');
      setWaiveForm({ invoiceId: '', amount: '', reason: '' });
    } catch (err) {
      const msg = err?.statusCode === 404 || err?.response?.status === 404
        ? `No invoice found for "${waiveForm.invoiceId.trim()}". Check the invoice number.`
        : (err?.response?.data?.message || err?.message || 'Failed to waive late fee.');
      setWaiveError(msg);
      notify(msg, 'error');
    }
  };

  const handleCreateRefund = async (e) => {
    e.preventDefault();
    if (!refundForm.paymentId.trim() || !refundForm.amount || !refundForm.reason.trim()) {
      notify('Payment ID, amount, and reason are required.', 'warning');
      return;
    }
    setSavingRefund(true);
    setRefundError('');
    try {
      await financeService.createRefund({
        ...refundForm,
        paymentId: refundForm.paymentId.trim(),
        amount: Number(refundForm.amount),
        bankAccountId: refundForm.bankAccountId || null,
      });
      notify('Refund request created.', 'success');
      setRefundForm({ paymentId: '', amount: '', mode: 'UPI', bankAccountId: '', utrOrChequeNo: '', reason: '' });
      loadTabData();
    } catch (err) {
      const msg = err?.statusCode === 404 || err?.response?.status === 404
        ? `No active receipt found for "${refundForm.paymentId.trim()}". Check the receipt number.`
        : (err?.response?.data?.message || err?.message || 'Failed to create refund.');
      setRefundError(msg);
      notify(msg, 'error');
    } finally {
      setSavingRefund(false);
    }
  };

  const handleDecideRefund = async (item, status) => {
    if (status === 'PAID') {
      const utr = await promptDialog({
        title: 'Mark Refund Paid',
        message: `Enter UTR / Cheque reference for refund of ${formatInr(item.amount)}:`,
        placeholder: 'UTR / Cheque No.',
        confirmText: 'Mark Paid',
        required: true,
      });
      if (!utr || !utr.trim()) return;
      try {
        await financeService.decideRefund(item.id, {
          status: 'PAID',
          bankAccountId: item.bankAccountId || banks[0]?.id || null,
          utrOrChequeNo: utr.trim(),
        });
        notify('Refund marked PAID and ledger updated.', 'success');
        loadTabData();
      } catch (err) {
        notify(err?.response?.data?.message || 'Failed to mark refund paid.', 'error');
      }
      return;
    }

    const ok = await confirm({
      title: `${status === 'APPROVED' ? 'Approve' : 'Reject'} Refund`,
      message: `${status === 'APPROVED' ? 'Approve' : 'Reject'} refund request of ${formatInr(item.amount)}?`,
      confirmText: status === 'APPROVED' ? 'Approve' : 'Reject',
      variant: status === 'REJECTED' ? 'danger' : 'primary',
    });
    if (!ok) return;
    try {
      await financeService.decideRefund(item.id, { status });
      notify(`Refund ${status.toLowerCase()}.`, 'success');
      loadTabData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update refund.', 'error');
    }
  };

  const handleCheckNoDues = async (studentId) => {
    setNoDuesStudentId(studentId);
    if (!studentId) {
      setNoDuesResult(null);
      return;
    }
    setCheckingNoDues(true);
    try {
      const res = await financeService.getNoDues(studentId);
      setNoDuesResult(res?.data || res || null);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to check no-dues status.', 'error');
      setNoDuesResult(null);
    } finally {
      setCheckingNoDues(false);
    }
  };

  const tabs = [
    { key: 'accounting', label: 'Accounting Settings', icon: 'fa-solid fa-sliders' },
    { key: 'concessions', label: 'Concessions & Scholarships', icon: 'fa-solid fa-award' },
    { key: 'latefees', label: 'Late Fee Rules', icon: 'fa-solid fa-clock' },
    { key: 'refunds', label: 'Refunds', icon: 'fa-solid fa-rotate-left' },
    { key: 'cancelled', label: 'Cancelled Receipts', icon: 'fa-solid fa-ban' },
    { key: 'nodues', label: 'No Dues Check', icon: 'fa-solid fa-clipboard-check' },
  ];

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ marginBottom: '20px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--c-text-strong)' }}>
          Fee settings
        </h2>
        <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>
          Concessions, late fees, refunds and cancelled receipts.
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px' }}>
        {tabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: active ? '1px solid #2563EB' : '1px solid #E5E7EB',
                background: active ? '#EFF6FF' : '#fff',
                color: active ? '#1D4ED8' : '#374151',
                fontWeight: active ? 700 : 600,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              <i className={`${t.icon} me-2`}></i>
              {t.label}
            </button>
          );
        })}
      </div>

      {loading && (
        <div style={{ padding: '18px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
          <i className="fa-solid fa-spinner fa-spin me-2"></i> Loading...
        </div>
      )}

      {/* TAB 1: ACCOUNTING SETTINGS */}
      {!loading && activeTab === 'accounting' && (
        <form onSubmit={handleSaveAccounting} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
          <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Receipt Numbering</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '20px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Receipt Prefix</label>
              <input
                type="text"
                className="form-control"
                maxLength={20}
                placeholder="e.g. RCPT-ABC"
                value={acctForm.receiptPrefix}
                onChange={(e) => setAcctForm({ ...acctForm, receiptPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })}
              />
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '4px' }}>
                Next receipt looks like <strong>{(acctForm.receiptPrefix || 'RCP-FEE')}-{new Date().getFullYear()}-A1B2C3</strong>. Leave blank for the default.
              </div>
            </div>
          </div>

          <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Ledger Head & Bank Account Mapping</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '20px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Fee Income Head</label>
              <select
                className="form-select"
                value={acctForm.feeIncomeHeadId}
                onChange={(e) => setAcctForm({ ...acctForm, feeIncomeHeadId: e.target.value })}
              >
                <option value="">-- Select Head --</option>
                {heads.map((h) => (
                  <option key={h.id} value={h.id}>{h.name} ({h.type})</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Concession / Discount Head</label>
              <select
                className="form-select"
                value={acctForm.concessionHeadId}
                onChange={(e) => setAcctForm({ ...acctForm, concessionHeadId: e.target.value })}
              >
                <option value="">-- Select Head --</option>
                {heads.map((h) => (
                  <option key={h.id} value={h.id}>{h.name} ({h.type})</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Late Fee Income Head</label>
              <select
                className="form-select"
                value={acctForm.lateFeeHeadId}
                onChange={(e) => setAcctForm({ ...acctForm, lateFeeHeadId: e.target.value })}
              >
                <option value="">-- Select Head --</option>
                {heads.map((h) => (
                  <option key={h.id} value={h.id}>{h.name} ({h.type})</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Refund Expense Head</label>
              <select
                className="form-select"
                value={acctForm.refundHeadId}
                onChange={(e) => setAcctForm({ ...acctForm, refundHeadId: e.target.value })}
              >
                <option value="">-- Select Head --</option>
                {heads.map((h) => (
                  <option key={h.id} value={h.id}>{h.name} ({h.type})</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Same-Day Receipt Cancel Role</label>
              <select
                className="form-select"
                value={acctForm.receiptCancelSameDayRole}
                onChange={(e) => setAcctForm({ ...acctForm, receiptCancelSameDayRole: e.target.value })}
              >
                <option value="cashier">Cashier / Staff (Same Day)</option>
                <option value="admin">Campus Admin Only</option>
              </select>
            </div>
          </div>

          <h5 style={{ fontSize: '13.5px', fontWeight: 700, marginBottom: '10px' }}>Bank / Cash Account by Payment Mode</h5>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginBottom: '20px' }}>
            {PAYMENT_MODES.map((mode) => (
              <div key={mode}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>{PAYMENT_MODE_LABELS[mode] || mode}</label>
                <select
                  className="form-select"
                  value={acctForm.bankByModeJson?.[mode] || ''}
                  onChange={(e) =>
                    setAcctForm({
                      ...acctForm,
                      bankByModeJson: { ...acctForm.bankByModeJson, [mode]: e.target.value },
                    })
                  }
                >
                  <option value="">-- Default Account --</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>{b.accountName} ({b.bankName})</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <button type="submit" className="btn btn-primary" disabled={savingAcct}>
            {savingAcct ? 'Saving...' : 'Save Accounting Settings'}
          </button>
        </form>
      )}

      {/* TAB 2: CONCESSIONS */}
      {!loading && activeTab === 'concessions' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          <form onSubmit={handleCreateConcession} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>New Concession / Scholarship Request</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Student *</label>
                <select
                  className="form-select"
                  value={concForm.studentId}
                  onChange={(e) => setConcForm({ ...concForm, studentId: e.target.value })}
                  required
                >
                  <option value="">-- Select Student --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.rollNumber || s.enrollmentNo || 'No Roll'} — {s.firstName} {s.lastName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Fee Type (optional)</label>
                <select
                  className="form-select"
                  value={concForm.feeTypeId}
                  onChange={(e) => setConcForm({ ...concForm, feeTypeId: e.target.value })}
                >
                  <option value="">All Fees</option>
                  {feeTypes.map((ft) => (
                    <option key={ft.id} value={ft.id}>{ft.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Academic Year (optional)</label>
                <select
                  className="form-select"
                  value={concForm.academicYearId}
                  onChange={(e) => setConcForm({ ...concForm, academicYearId: e.target.value })}
                >
                  <option value="">All Academic Years</option>
                  {academicYears.map((ay) => (
                    <option key={ay.id} value={ay.id}>{ay.yearName || ay.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Semester (optional)</label>
                <select
                  className="form-select"
                  value={concForm.semester}
                  onChange={(e) => setConcForm({ ...concForm, semester: e.target.value })}
                >
                  <option value="">All Semesters</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                    <option key={sem} value={sem}>Semester {sem}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Kind</label>
                <select className="form-select" value={concForm.kind} onChange={(e) => setConcForm({ ...concForm, kind: e.target.value })}>
                  <option value="MERIT">Merit</option>
                  <option value="SCHOLARSHIP">Scholarship</option>
                  <option value="STAFF_WARD">Staff Ward</option>
                  <option value="HARDSHIP">Financial Hardship</option>
                  <option value="SPORTS">Sports / Cultural</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Payer</label>
                <select className="form-select" value={concForm.payer} onChange={(e) => setConcForm({ ...concForm, payer: e.target.value })}>
                  <option value="COLLEGE">College Waiver</option>
                  <option value="GOVERNMENT">Government Scholarship</option>
                  <option value="TRUST">Trust / Donor</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Mode</label>
                <select className="form-select" value={concForm.mode} onChange={(e) => setConcForm({ ...concForm, mode: e.target.value })}>
                  <option value="AMOUNT">Fixed Amount (₹)</option>
                  <option value="PERCENT">Percentage (%)</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Value *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="form-control"
                  value={concForm.value}
                  onChange={(e) => setConcForm({ ...concForm, value: e.target.value })}
                  required
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <input
                type="text"
                className="form-control"
                placeholder="Reason / sanction reference..."
                value={concForm.reason}
                onChange={(e) => setConcForm({ ...concForm, reason: e.target.value })}
              />
              <button type="submit" className="btn btn-primary" disabled={savingConc} style={{ whiteSpace: 'nowrap' }}>
                {savingConc ? 'Submitting...' : 'Submit Concession'}
              </button>
            </div>
          </form>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Concession Requests</h4>
              <select
                className="form-select"
                style={{ width: '180px' }}
                value={concStatusFilter}
                onChange={(e) => setConcStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div className="table-responsive">
              <table className="table table-hover" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Kind / Payer</th>
                    <th>Benefit</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {concessions.length === 0 ? (
                    <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No concession requests found.</td></tr>
                  ) : concessions.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.student?.firstName} {c.student?.lastName}</strong>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{c.student?.rollNumber || '—'}</div>
                      </td>
                      <td>{c.kind} <span style={{ color: 'var(--c-text-muted)' }}>({c.payer})</span></td>
                      <td><strong>{c.mode === 'PERCENT' ? `${c.value}%` : formatInr(c.value)}</strong></td>
                      <td>{c.reason || '—'}</td>
                      <td><span className="badge bg-secondary">{c.status}</span></td>
                      <td>{formatDate(c.createdAt)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {c.status === 'PENDING' && (
                            <>
                              <button type="button" className="btn btn-sm btn-success" onClick={() => handleDecideConcession(c, 'APPROVED')}>Approve</button>
                              <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDecideConcession(c, 'REJECTED')}>Reject</button>
                            </>
                          )}
                          {c.status === 'APPROVED' && (
                            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleDecideConcession(c, 'CANCELLED')}>Cancel</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LATE FEE RULES */}
      {!loading && activeTab === 'latefees' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Configure Late Fee Rule</h4>
              <button type="button" className="btn btn-warning" onClick={handleApplyLateFees} disabled={runningLateFees}>
                {runningLateFees ? 'Running...' : 'Run Late Fees Now'}
              </button>
            </div>
            <form onSubmit={handleSaveRule} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', alignItems: 'end' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Fee Type</label>
                <select className="form-select" value={ruleForm.feeTypeId} onChange={(e) => setRuleForm({ ...ruleForm, feeTypeId: e.target.value })}>
                  <option value="">All Overdue Invoices</option>
                  {feeTypes.map((ft) => <option key={ft.id} value={ft.id}>{ft.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Grace Days</label>
                <input type="number" min="0" className="form-control" value={ruleForm.graceDays} onChange={(e) => setRuleForm({ ...ruleForm, graceDays: e.target.value })} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Mode</label>
                <select className="form-select" value={ruleForm.mode} onChange={(e) => setRuleForm({ ...ruleForm, mode: e.target.value })}>
                  <option value="PER_DAY">Per Day</option>
                  <option value="FLAT">Flat Fine</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Amount (₹)</label>
                <input type="number" min="0" step="0.01" className="form-control" value={ruleForm.amount} onChange={(e) => setRuleForm({ ...ruleForm, amount: e.target.value })} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>Max Cap (₹)</label>
                <input type="number" min="0" step="0.01" className="form-control" value={ruleForm.maxAmount} onChange={(e) => setRuleForm({ ...ruleForm, maxAmount: e.target.value })} placeholder="No cap" />
              </div>
              <button type="submit" className="btn btn-primary">{ruleForm.id ? 'Update Rule' : 'Save Rule'}</button>
            </form>

            <div className="table-responsive" style={{ marginTop: '16px' }}>
              <table className="table table-sm" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Mode</th>
                    <th>Grace Days</th>
                    <th>Amount</th>
                    <th>Max Cap</th>
                    <th>Active</th>
                    <th>Edit</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.length === 0 ? (
                    <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No late fee rules configured.</td></tr>
                  ) : rules.map((r) => (
                    <tr key={r.id}>
                      <td>{r.mode}</td>
                      <td>{r.graceDays} days</td>
                      <td>{formatInr(r.amount)}</td>
                      <td>{r.maxAmount ? formatInr(r.maxAmount) : 'No cap'}</td>
                      <td>{r.active ? 'Yes' : 'No'}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => setRuleForm({
                            id: r.id,
                            feeTypeId: r.feeTypeId || '',
                            graceDays: r.graceDays,
                            mode: r.mode,
                            amount: r.amount,
                            maxAmount: r.maxAmount ?? '',
                            active: r.active,
                          })}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form onSubmit={handleWaiveLateFee} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Waive Late Fee on Invoice</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px 1fr auto', gap: '12px', alignItems: 'center' }}>
              <input
                type="text"
                className="form-control"
                placeholder="Invoice No. or ID"
                value={waiveForm.invoiceId}
                onChange={(e) => setWaiveForm({ ...waiveForm, invoiceId: e.target.value })}
                required
              />
              <input
                type="number"
                step="0.01"
                min="1"
                className="form-control"
                placeholder="Waive ₹"
                value={waiveForm.amount}
                onChange={(e) => setWaiveForm({ ...waiveForm, amount: e.target.value })}
                required
              />
              <input
                type="text"
                className="form-control"
                placeholder="Waiver reason..."
                value={waiveForm.reason}
                onChange={(e) => setWaiveForm({ ...waiveForm, reason: e.target.value })}
                required
              />
              <button type="submit" className="btn btn-outline-primary">Waive Late Fee</button>
            </div>
            {waiveError && <div role="alert" style={{ marginTop: '10px', color: 'var(--c-danger-fg)', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', fontWeight: 600 }}>{waiveError}</div>}
          </form>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Late Fee Run History</h4>
            <p style={{ margin: '0 0 10px', fontSize: '12.5px', color: 'var(--c-text-muted)' }}>Runs automatically every night at 01:00 (India time). The last 20 runs are kept.</p>
            {lateRuns.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--c-text-muted)' }}>No late fee run yet.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '560px' }}>
                  <thead><tr><th style={{ textAlign: 'left', padding: '8px 10px', fontSize: '12px', textTransform: 'uppercase', color: 'var(--c-text-muted)', borderBottom: '1px solid var(--c-border)' }}>Date & Time</th><th style={{ textAlign: 'left', padding: '8px 10px', fontSize: '12px', textTransform: 'uppercase', color: 'var(--c-text-muted)', borderBottom: '1px solid var(--c-border)' }}>Run By</th><th style={{ textAlign: 'left', padding: '8px 10px', fontSize: '12px', textTransform: 'uppercase', color: 'var(--c-text-muted)', borderBottom: '1px solid var(--c-border)' }}>Invoices Updated</th><th style={{ textAlign: 'left', padding: '8px 10px', fontSize: '12px', textTransform: 'uppercase', color: 'var(--c-text-muted)', borderBottom: '1px solid var(--c-border)' }}>Status</th></tr></thead>
                  <tbody>
                    {lateRuns.map((r, i) => (
                      <tr key={i}>
                        <td style={{ padding: '8px 10px', fontSize: '13px', borderBottom: '1px solid #F1F5F9' }}>{formatDateTime(r.at)}</td>
                        <td style={{ padding: '8px 10px', fontSize: '13px', borderBottom: '1px solid #F1F5F9' }}>{r.trigger === 'Manual' ? (r.by || 'Manual') : r.trigger}</td>
                        <td style={{ padding: '8px 10px', fontSize: '13px', borderBottom: '1px solid #F1F5F9' }}>{r.updated}</td>
                        <td style={{ padding: '8px 10px', fontSize: '13px', borderBottom: '1px solid #F1F5F9' }}><span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: 700, background: r.status === 'FAILED' ? '#FEE2E2' : '#DCFCE7', color: r.status === 'FAILED' ? '#B91C1C' : '#15803D' }}>{r.status}</span>{r.note ? <span style={{ marginLeft: '6px', fontSize: '12px', color: 'var(--c-text-muted)' }}>{r.note}</span> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: REFUNDS */}
      {!loading && activeTab === 'refunds' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          <form onSubmit={handleCreateRefund} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Request Fee Refund</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <input
                type="text"
                className="form-control"
                placeholder="Receipt No. or ID *"
                value={refundForm.paymentId}
                onChange={(e) => setRefundForm({ ...refundForm, paymentId: e.target.value })}
                required
              />
              <input
                type="number"
                step="0.01"
                min="1"
                className="form-control"
                placeholder="Refund Amount (₹) *"
                value={refundForm.amount}
                onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })}
                required
              />
              <select className="form-select" value={refundForm.mode} onChange={(e) => setRefundForm({ ...refundForm, mode: e.target.value })}>
                <option value="UPI">UPI</option>
                <option value="NEFT">NEFT / Bank Transfer</option>
                <option value="CHEQUE">Cheque</option>
                <option value="DD">Demand Draft (DD)</option>
                <option value="CASH">Cash</option>
              </select>
              <select className="form-select" value={refundForm.bankAccountId} onChange={(e) => setRefundForm({ ...refundForm, bankAccountId: e.target.value })}>
                <option value="">-- Bank Account --</option>
                {banks.map((b) => <option key={b.id} value={b.id}>{b.accountName}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <input
                type="text"
                className="form-control"
                placeholder="Reason for refund *"
                value={refundForm.reason}
                onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={savingRefund} style={{ whiteSpace: 'nowrap' }}>
                {savingRefund ? 'Submitting...' : 'Request Refund'}
              </button>
            </div>
            {refundError && <div role="alert" style={{ marginTop: '10px', color: 'var(--c-danger-fg)', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', fontWeight: 600 }}>{refundError}</div>}
          </form>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Refund Requests</h4>
            <div className="table-responsive">
              <table className="table table-hover" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Amount</th>
                    <th>Mode</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {refunds.length === 0 ? (
                    <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No refund requests found.</td></tr>
                  ) : refunds.map((r) => (
                    <tr key={r.id}>
                      <td>{r.student ? `${r.student.firstName} ${r.student.lastName}` : r.studentId}</td>
                      <td><strong>{formatInr(r.amount)}</strong></td>
                      <td>{r.mode}</td>
                      <td>{r.reason}</td>
                      <td><span className="badge bg-secondary">{r.status}</span></td>
                      <td>{formatDate(r.createdAt)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {r.status === 'REQUESTED' && (
                            <>
                              <button type="button" className="btn btn-sm btn-success" onClick={() => handleDecideRefund(r, 'APPROVED')}>Approve</button>
                              <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDecideRefund(r, 'REJECTED')}>Reject</button>
                            </>
                          )}
                          {r.status === 'APPROVED' && (
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => handleDecideRefund(r, 'PAID')}>Mark Paid</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CANCELLED RECEIPTS */}
      {!loading && activeTab === 'cancelled' && (
        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
          <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Cancelled Fee Receipts</h4>
          <div className="table-responsive">
            <table className="table table-hover" style={{ fontSize: '13px' }}>
              <thead>
                <tr>
                  <th>Receipt #</th>
                  <th>Student</th>
                  <th>Amount</th>
                  <th>Mode</th>
                  <th>Cancel Reason</th>
                  <th>Cancelled On</th>
                  <th>Reversal Voucher</th>
                </tr>
              </thead>
              <tbody>
                {cancelledPayments.length === 0 ? (
                  <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No cancelled receipts recorded.</td></tr>
                ) : cancelledPayments.map((p) => (
                  <tr key={p.id}>
                    <td><code>{p.receiptNumber}</code> <span className="badge bg-danger ms-1">CANCELLED</span></td>
                    <td>{p.invoice?.student ? `${p.invoice.student.firstName} ${p.invoice.student.lastName}` : '—'}</td>
                    <td>{formatInr(p.amountPaid)}</td>
                    <td>{p.paymentMode}</td>
                    <td>{p.cancelReason || '—'}</td>
                    <td>{formatDate(p.cancelledAt)}</td>
                    <td>{p.reversalTransactionId || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: NO DUES CHECK */}
      {!loading && activeTab === 'nodues' && (
        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px' }}>
          <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Student No-Dues Clearance Check</h4>
          <div style={{ maxWidth: '420px', marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Select Student</label>
            <select
              className="form-select"
              value={noDuesStudentId}
              onChange={(e) => handleCheckNoDues(e.target.value)}
            >
              <option value="">-- Select Student --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.rollNumber || s.enrollmentNo || 'No Roll'} — {s.firstName} {s.lastName}
                </option>
              ))}
            </select>
          </div>
          {checkingNoDues && <div style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}>Checking clearance...</div>}
          {!checkingNoDues && noDuesResult && (
            <div style={{ border: '1px solid var(--c-border)', borderRadius: '10px', padding: '16px', background: noDuesResult.cleared ? '#F0FDF4' : '#FEF2F2' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <strong style={{ fontSize: '14px', color: noDuesResult.cleared ? '#15803D' : '#B91C1C' }}>
                  {noDuesResult.cleared ? 'CLEARED — No Pending Dues' : 'HOLD — Pending Dues Found'}
                </strong>
                <span className={`badge ${noDuesResult.cleared ? 'bg-success' : 'bg-danger'}`}>
                  Total Due: {formatInr(noDuesResult.totalDue ?? ((noDuesResult.feeDue || 0) + (noDuesResult.libraryDue || 0) + (noDuesResult.transportDue || 0)))}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', fontSize: '13px' }}>
                <div><strong>Fee Balance:</strong> {formatInr(noDuesResult.feeDue ?? noDuesResult.tuitionDue ?? 0)}</div>
                <div><strong>Library Dues:</strong> {formatInr(noDuesResult.libraryDue ?? 0)}</div>
                <div><strong>Transport Dues:</strong> {formatInr(noDuesResult.transportDue ?? 0)}</div>
                <div><strong>Hostel:</strong> {noDuesResult.hasActiveHostel ? 'Active stay (check with warden)' : 'No active stay'}</div>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog />
    </div>
  );
};

export default OrgFeesSettings;

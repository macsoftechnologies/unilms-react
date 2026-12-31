import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport } from '../../../../components';
import usePagedList from '../../../../hooks/usePagedList';
import payrollService from '../../../../services/payroll.service';

const OrgHrPayrollPayslips = ({ facultyMode = false }) => {
  const [selectedMonth, setSelectedMonth] = useState('');
  const [activePayslip, setActivePayslip] = useState(null);

  const {
    items: rawPayslips,
    total: totalItems,
    page: currentPage,
    pageSize,
    counts,
    loading,
    isTruncated,
    search,
    filters,
    setSearch,
    setFilter,
    setPage: setCurrentPage,
    setPageSize,
    resetFilters,
    refresh: fetchPayslips,
  } = usePagedList(
    (params) => payrollService.getPayslips({
      ...params,
      ...(selectedMonth ? { month: selectedMonth } : {}),
    }),
    {
      defaultPageSize: 10,
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    }
  );

  const statusFilter = filters.status || 'All';

  const employees = useMemo(() => {
    return (Array.isArray(rawPayslips) ? rawPayslips : []).map(p => {
      const lines = Array.isArray(p.lines) ? p.lines : [];
      const base = Number(p.basicSalary) || 0;
      const hra = Number(p.hra) || 0;
      const allowances = Number(p.allowances) || 0;

      const earningLines = lines.length > 0
        ? lines
            .filter(l => String(l.type || '').toUpperCase() === 'EARNING' && Number(l.amount) > 0)
            .map(l => ({ code: l.code, label: l.label || l.code, amount: Number(l.amount) || 0 }))
        : [
            { code: 'BASIC', label: 'Basic Pay', amount: base },
            ...(hra > 0 ? [{ code: 'HRA', label: 'House Rent Allowance (HRA)', amount: hra }] : []),
            ...(allowances > 0 ? [{ code: 'ALLOW', label: 'Allowances', amount: allowances }] : []),
          ];

      const deductionLines = lines.length > 0
        ? lines
            .filter(l => String(l.type || '').toUpperCase() === 'DEDUCTION' && Number(l.amount) > 0)
            .map(l => ({ code: l.code, label: l.label || l.code, amount: Number(l.amount) || 0 }))
        : [
            ...(Number(p.providentFund) > 0 ? [{ code: 'PF_EE', label: 'Provident Fund (PF)', amount: Number(p.providentFund) }] : []),
            ...(Number(p.taxDeducted) > 0 ? [{ code: 'TDS', label: 'TDS / Income Tax', amount: Number(p.taxDeducted) }] : []),
            ...(() => {
              const other = Math.max(0, (Number(p.deductions) || 0) - (Number(p.providentFund) || 0) - (Number(p.taxDeducted) || 0));
              return other > 0 ? [{ code: 'OTHER_DED', label: 'Other Deductions', amount: other }] : [];
            })(),
          ];

      const totalEarnings = earningLines.reduce((sum, l) => sum + l.amount, 0) || (base + hra + allowances);
      const totalDeductions = deductionLines.reduce((sum, l) => sum + l.amount, 0) || (Number(p.deductions) || 0);
      const netSalary = p.netSalary !== undefined && p.netSalary !== null ? Number(p.netSalary) : Math.max(0, totalEarnings - totalDeductions);
      const acct = p.staff?.bankAccount ? String(p.staff.bankAccount).trim() : '';
      const maskedAcct = acct ? (acct.length > 4 ? `••••${acct.slice(-4)}` : acct) : 'Not set';

      return {
        id: p.id,
        employee_code: p.staff?.employeeCode || '—',
        full_name: `${p.staff?.firstName || ''} ${p.staff?.lastName || ''}`.trim() || 'Staff Member',
        email: p.staff?.email || '—',
        designation_name: p.staff?.designation || 'Staff',
        department_name: p.staff?.department?.name || 'Department',
        base_salary: base,
        earning_lines: earningLines,
        deduction_lines: deductionLines,
        total_earnings: totalEarnings,
        total_deductions: totalDeductions,
        net_salary: netSalary,
        bank_name: p.staff?.bankIfsc ? `IFSC ${p.staff.bankIfsc}` : 'Bank Account',
        bank_account: maskedAcct,
        status: p.status === 'PAID' ? 'Disbursed' : 'Draft',
        period_label: (() => {
          const m = Number(p.payrollRun?.month ?? p.month);
          const y = Number(p.payrollRun?.year ?? p.year);
          return m && y ? `${new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long' })} ${y}` : '';
        })(),
      };
    });
  }, [rawPayslips]);

  useEffect(() => {
    fetchPayslips();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchPayslips();
      }
    }, 30000); // 30s smart background polling
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMonth]);

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const handleExport = async (format) => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/payroll/payslips/export', {
        format,
        search: search || undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
        month: selectedMonth || undefined,
      }, `payslips.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
    } catch (err) {
      console.error('Payslip export error:', err);
    } finally {
      setExporting(false);
    }
  };

  const paginatedEmployees = employees;
  const totalDisbursed = employees.reduce((acc, curr) => acc + (Number(curr.net_salary) || 0), 0);
  const totalTax = employees.reduce((acc, curr) => acc + (Number(curr.tax_amount) || 0), 0);

  return (
    <>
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
                background: 'linear-gradient(135deg, #EC4899, #DB2777)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(219, 39, 119, 0.3)'
              }}
            >
              <i className="fa-solid fa-file-invoice-dollar"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                {facultyMode ? 'My Payslips' : 'Monthly Payroll & Payslips'}
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                {facultyMode ? 'View and print your monthly salary slips' : 'Review salary generation, bank disbursements & generate official employee monthly payslips'}
              </p>
            </div>
          </div>

          {!facultyMode && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link 
              to="/unilms/org/hr/payroll/structures" 
              className="btn btn-outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-network-wired" style={{ color: '#DB2777' }}></i>
              <span>Salary Structures</span>
            </Link>
            <Link 
              to="/unilms/org/staff/directory" 
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', background: 'linear-gradient(135deg, #EC4899 0%, #DB2777 100%)', color: '#fff', textDecoration: 'none', boxShadow: '0 4px 14px rgba(219, 39, 119, 0.25)', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-users"></i>
              <span>Staff Directory</span>
            </Link>
          </div>
          )}
        </div>

        {/* Statistical KPI Cards (S8: admin view only) */}
        {!facultyMode && (<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '16px' }}>
          
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Payroll Employees
              </div>
              <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)', marginTop: '4px' }}>
                {employees.length} Staff
              </div>
              <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '4px', fontWeight: '600' }}>
                {employees.length > 0 ? 'Dynamic Payroll Sync' : 'No Runs Yet'}
              </div>
            </div>
            <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'rgba(79, 70, 229, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
              <i className="fa-solid fa-users"></i>
            </div>
          </div>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Total Net Disbursement
              </div>
              <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '4px' }}>
                ₹{totalDisbursed.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '4px' }}>
                For {selectedMonth} Period
              </div>
            </div>
            <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'rgba(5, 150, 105, 0.1)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
              <i className="fa-solid fa-money-bill-transfer"></i>
            </div>
          </div>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                TDS Income Tax Deductions
              </div>
              <div style={{ fontSize: '20px', fontWeight: '700', color: '#2563EB', marginTop: '4px' }}>
                ₹{totalTax.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '4px' }}>
                Calculated on Payouts
              </div>
            </div>
            <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
              <i className="fa-solid fa-receipt"></i>
            </div>
          </div>

          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Bank Payout Status
              </div>
              <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-brand)', marginTop: '4px' }}>
                {employees.filter(e => e.status === 'Disbursed').length} / {employees.length}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '4px', fontWeight: '600' }}>
                NEFT / RTGS Batches
              </div>
            </div>
            <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
              <i className="fa-solid fa-building-columns"></i>
            </div>
          </div>

        </div>)}

        {/* Filter and Period Selection */}
        <div className="card" style={{ padding: '16px 20px', marginBottom: '20px', borderRadius: '12px', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--c-surface)' }}>
          <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted, #64748b)', display: 'block', marginBottom: '4px' }}>
                Payroll Month Cycle (Optional)
              </label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="form-control"
                style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
              />
            </div>
          </div>
          {!facultyMode && <ListFilters
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search staff name, code, or department..."
            statusChips={[
              { value: 'All', label: 'All Payslips', count: counts?.all },
              { value: 'PAID', label: 'Disbursed', count: counts?.PAID },
              { value: 'DRAFT', label: 'Draft', count: counts?.DRAFT },
            ]}
            activeStatus={statusFilter}
            onStatusChange={(val) => setFilter('status', val === 'All' ? '' : val)}
            onReset={() => { setSelectedMonth(''); resetFilters(); }}
            onExport={handleExport}
            exporting={exporting}
            exportWarning={exportWarning}
            isTruncated={isTruncated}
            total={totalItems}
          />}
        </div>

        {/* Table Card */}
        <div className="card" style={{ padding: '0', overflow: 'hidden', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)', border: '1px solid var(--border-color, var(--c-border))' }}>
          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', margin: '0' }}>
              <thead>
                <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                  {facultyMode ? (
                    <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Period</th>
                  ) : (<>
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Emp. Code</th>
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Employee Name</th>
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Department &amp; Role</th>
                  </>)}
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Gross Earnings</th>
                  {facultyMode && <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Deductions</th>}
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Net Pay</th>
                  {!facultyMode && <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Disbursement</th>}
                  <th style={{ padding: '14px 20px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={facultyMode ? 5 : 7} rows={pageSize || 5} />
                ) : paginatedEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={facultyMode ? 5 : 7} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--text-muted, #64748b)' }}>
                      <i className="fa-solid fa-file-invoice-dollar" style={{ fontSize: '26px', marginBottom: '8px', display: 'block', opacity: 0.4 }}></i>
                      No payslip records found in database.
                    </td>
                  </tr>
                ) : (
                  paginatedEmployees.map((e) => (
                    <tr key={e.id} style={{ borderBottom: '1px solid var(--border-color, var(--c-border))' }}>
                      {facultyMode ? (
                        <td style={{ padding: '14px 20px' }}>
                          <strong style={{ color: 'var(--c-text-strong)' }}>{e.period_label || '—'}</strong>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>{e.status}</div>
                        </td>
                      ) : (<>
                      <td style={{ padding: '14px 20px' }}>
                        <span className="badge" style={{ background: 'rgba(79, 70, 229, 0.1)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '12px', padding: '4px 8px', borderRadius: '6px' }}>
                          {e.employee_code}
                        </span>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <strong style={{ color: 'var(--c-text-strong)' }}>{e.full_name}</strong>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>{e.email}</div>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: '600', color: 'var(--c-text)' }}>{e.designation_name}</div>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>{e.department_name}</span>
                      </td>
                      </>)}
                      <td style={{ padding: '14px 20px', color: 'var(--c-success-fg)', fontWeight: '700' }}>
                        ₹{e.total_earnings.toLocaleString('en-IN')}
                      </td>
                      {facultyMode && (
                        <td style={{ padding: '14px 20px', color: 'var(--c-danger-fg)', fontWeight: '700' }}>
                          ₹{e.total_deductions.toLocaleString('en-IN')}
                        </td>
                      )}
                      <td style={{ padding: '14px 20px' }}>
                        <strong style={{ color: 'var(--c-brand)', fontSize: '13.5px' }}>
                          ₹{e.net_salary.toLocaleString('en-IN')}
                        </strong>
                      </td>
                      {!facultyMode && (
                      <td style={{ padding: '14px 20px' }}>
                        <div>{e.bank_name}</div>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>A/C: {e.bank_account}</span>
                      </td>
                      )}
                      <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                        <button 
                          type="button"
                          className="btn btn-outline" 
                          style={{ padding: '6px 14px', fontSize: '12.5px', borderRadius: '6px', border: '1px solid var(--c-border)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }} 
                          onClick={() => setActivePayslip(e)}
                        >
                          <i className="fa-solid fa-file-invoice me-1" style={{ color: 'var(--c-brand)' }}></i> View Payslip
                        </button>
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
            itemName="payslips"
          />
        </div>

        {/* Payslip Detail Modal */}
        {activePayslip && (
          <div 
            className="drawer-overlay active" 
            style={{ 
              position: 'fixed', 
              inset: 0, 
              background: 'rgba(15, 23, 42, 0.65)', 
              backdropFilter: 'blur(4px)',
              zIndex: 99999, 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              padding: '20px'
            }}
            onClick={() => setActivePayslip(null)}
          >
            <div 
              style={{ background: 'var(--c-surface)', borderRadius: '16px', maxWidth: '580px', width: '100%', padding: '20px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid var(--c-border)', paddingBottom: '16px', marginBottom: '18px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', color: 'var(--c-text-strong)', fontWeight: '700' }}>SALARY PAYSLIP</h3>
                  <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                    Period: {activePayslip.period_label || selectedMonth || (activePayslip.month && activePayslip.year ? `${new Date(activePayslip.year, activePayslip.month - 1, 1).toLocaleString('en-IN', { month: 'long' })} ${activePayslip.year}` : '—')}
                  </div>
                </div>
                <button type="button" onClick={() => setActivePayslip(null)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--c-text-muted)', lineHeight: 1 }}>
                  &times;
                </button>
              </div>

              <div style={{ background: 'var(--c-surface-subtle)', padding: '14px 18px', borderRadius: '10px', marginBottom: '18px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--c-text-muted)' }}>Employee Name:</span>
                  <strong style={{ color: 'var(--c-brand)' }}>{activePayslip.full_name}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--c-text-muted)' }}>Employee Code:</span>
                  <strong>{activePayslip.employee_code}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--c-text-muted)' }}>Department &amp; Role:</span>
                  <strong>{activePayslip.designation_name} &bull; {activePayslip.department_name}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--c-text-muted)' }}>Attendance / Loss-of-Pay:</span>
                  <strong>
                    {activePayslip.days_worked !== undefined ? `${activePayslip.days_worked} Days Worked` : '—'}
                    {Number(activePayslip.lop_days || activePayslip.lopDays || 0) > 0 ? ` • ${activePayslip.lop_days ?? activePayslip.lopDays} LOP Day(s)` : ' • 0 LOP'}
                  </strong>
                </div>
              </div>

              <div className="table-responsive" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', marginBottom: '18px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--c-border)' }}>
                      <th style={{ textAlign: 'left', padding: '8px 0', color: 'var(--c-text-muted)' }}>Earnings</th>
                      <th style={{ textAlign: 'right', padding: '8px 0', color: 'var(--c-text-muted)' }}>Amount (₹)</th>
                      <th style={{ textAlign: 'left', padding: '8px 0 8px 16px', color: 'var(--c-text-muted)' }}>Deductions</th>
                      <th style={{ textAlign: 'right', padding: '8px 0', color: 'var(--c-text-muted)' }}>Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({
                      length: Math.max(
                        activePayslip.earning_lines?.length || 0,
                        activePayslip.deduction_lines?.length || 0,
                        1
                      )
                    }).map((_, idx) => {
                      const earn = activePayslip.earning_lines?.[idx];
                      const ded = activePayslip.deduction_lines?.[idx];
                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ padding: '8px 0' }}>{earn ? earn.label : ''}</td>
                          <td style={{ textAlign: 'right', fontWeight: '600' }}>
                            {earn ? `₹${earn.amount.toLocaleString('en-IN')}` : ''}
                          </td>
                          <td style={{ padding: '8px 0 8px 16px' }}>{ded ? ded.label : ''}</td>
                          <td style={{ textAlign: 'right', fontWeight: '600' }}>
                            {ded ? `₹${ded.amount.toLocaleString('en-IN')}` : ''}
                          </td>
                        </tr>
                      );
                    })}
                    <tr style={{ fontWeight: '700', borderBottom: '2px solid var(--c-border)' }}>
                      <td style={{ padding: '10px 0' }}>Total Earnings</td>
                      <td style={{ textAlign: 'right', color: 'var(--c-success-fg)' }}>₹{activePayslip.total_earnings.toLocaleString('en-IN')}</td>
                      <td style={{ padding: '10px 0 10px 16px' }}>Total Deductions</td>
                      <td style={{ textAlign: 'right', color: 'var(--c-danger-fg)' }}>₹{activePayslip.total_deductions.toLocaleString('en-IN')}</td>
                    </tr>
                    <tr style={{ background: 'var(--c-brand-tint)', fontWeight: '700', fontSize: '14px' }}>
                      <td colSpan="2" style={{ padding: '12px', color: 'var(--c-text-strong)' }}>NET TAKE-HOME SALARY</td>
                      <td colSpan="2" style={{ textAlign: 'right', padding: '12px', color: 'var(--c-brand)', fontSize: '14px' }}>
                        ₹{activePayslip.net_salary.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setActivePayslip(null)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--c-border)' }}>
                  Close
                </button>
                <button 
                  type="button" 
                  className="btn btn-primary" 
                  onClick={() => window.print()}
                  style={{ padding: '8px 18px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <i className="fa-solid fa-print"></i> Print Payslip
                </button>
              </div>
            </div>
          </div>
        )}

      </section>
    </>
  );
};

export default OrgHrPayrollPayslips;

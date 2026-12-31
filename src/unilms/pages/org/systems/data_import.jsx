import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import dataImportService from '../../../services/dataImport.service';

const IMPORT_TYPES = [
  {
    id: 'programs',
    label: '1. Departments & Programs',
    icon: 'fa-building-columns',
    color: 'var(--c-brand)',
    bg: '#F5F3FF',
    desc: 'Create departments and their programs in one go (B.Tech CSE, MBA, MCA …).',
    rules: 'New department codes need a department name; existing program codes are skipped. term_type is SEMESTER or ANNUAL.',
  },
  {
    id: 'batches',
    label: '2. Batches & Sections',
    icon: 'fa-people-group',
    color: '#0D9488',
    bg: '#F0FDFA',
    desc: 'Create batches with their sections (e.g. A,B,C) for a program and academic year.',
    rules: 'Program, academic year and regulation must exist; existing batch names are skipped.',
  },
  {
    id: 'allocations',
    label: 'Faculty Allocations',
    icon: 'fa-chalkboard-user',
    color: '#EA580C',
    bg: '#FFF7ED',
    desc: 'Who teaches which subject to which section, for an academic year.',
    rules: 'Staff (employee code or email), batch, section and subject must exist; the subject must belong to the batch\'s program and regulation. Duplicates are skipped.',
  },
  {
    id: 'library_books',
    label: 'Library Books',
    icon: 'fa-book',
    color: '#9333EA',
    bg: '#FAF5FF',
    desc: 'Bring the library catalogue in from Excel: accession number, title, author, ISBN, copies.',
    rules: 'accession_no must be unique; new categories are created automatically; existing accession numbers are skipped.',
  },
  {
    id: 'students',
    label: 'Students & Parents',
    icon: 'fa-user-graduate',
    color: 'var(--c-brand)',
    bg: '#EEF2FF',
    desc: 'Import active students with batch, section, semester, parent account, and dd/mm/yyyy DOB.',
    rules: 'Batch & section must exist; roll_number required & unique; dates strictly dd/mm/yyyy; creates User + StudentProfile + Parent + "Imported" history row.',
  },
  {
    id: 'results',
    label: 'Past Exam Results',
    icon: 'fa-file-pen',
    color: 'var(--c-success-fg)',
    bg: '#ECFDF5',
    desc: 'Bring in historical semester marks, grades, and PASS/FAIL outcomes.',
    rules: 'Subject must exist for the student’s regulation; FAIL or ABSENT automatically creates a Pending ExamBacklog.',
  },
  {
    id: 'fee_balances',
    label: 'Fee Opening Balances',
    icon: 'fa-indian-rupee-sign',
    color: 'var(--c-warning-fg)',
    bg: '#FEF3C7',
    desc: 'Import semester-wise total due, paid-so-far, and last receipt date (dd/mm/yyyy).',
    rules: 'Creates a StudentInvoice per semester and a FeePayment for paid_so_far with last_receipt_no as reference.',
  },
  {
    id: 'staff',
    label: 'Staff & Faculty',
    icon: 'fa-users-gear',
    color: '#DB2777',
    bg: '#FCE7F3',
    desc: 'Onboard teaching and non-teaching staff with department, designation, and joining date (dd/mm/yyyy).',
    rules: 'Validates employee_code, email uniqueness, and dd/mm/yyyy joining_date; returns one-time passwords in the downloadable CSV.',
  },
  {
    id: 'subjects',
    label: 'Curriculum Subjects',
    icon: 'fa-book-open',
    color: '#0284C7',
    bg: '#E0F2FE',
    desc: 'Import program and regulation subjects by semester, type, and credits.',
    rules: 'Existing subject codes in the same regulation are skipped and reported without failing the batch.',
  },
];

const OrgSystemsDataImport = () => {
  const [searchParams] = useSearchParams();
  const [selectedType, setSelectedType] = useState(() => {
    const t = searchParams.get('type');
    return IMPORT_TYPES.some((x) => x.id === t) ? t : 'programs';
  });
  const [file, setFile] = useState(null);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [validation, setValidation] = useState(null);
  const [commitResult, setCommitResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const activeMeta = IMPORT_TYPES.find((t) => t.id === selectedType) || IMPORT_TYPES[0];

  const handleSelectType = (typeId) => {
    setSelectedType(typeId);
    setFile(null);
    setValidation(null);
    setCommitResult(null);
    setErrorMsg('');
  };

  const handleDownloadTemplate = async () => {
    setErrorMsg('');
    try {
      await dataImportService.downloadTemplate(selectedType);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Could not download template.');
    }
  };

  const handleValidate = async () => {
    if (!file) {
      setErrorMsg('Please select a CSV or Excel (.xlsx) file first.');
      return;
    }
    setErrorMsg('');
    setCommitResult(null);
    setValidating(true);
    try {
      const res = await dataImportService.validateFile(selectedType, file);
      setValidation(res);
    } catch (err) {
      setValidation(null);
      setErrorMsg(err?.response?.data?.message || err?.message || 'Validation failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!validation?.token || validation.errorCount > 0) return;
    setErrorMsg('');
    setCommitting(true);
    try {
      const res = await dataImportService.commitImport(selectedType, validation.token);
      setCommitResult(res);
      setValidation(null);
      setFile(null);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Import commit failed. Nothing was saved.');
    } finally {
      setCommitting(false);
    }
  };

  const handleDownloadLogins = () => {
    if (!commitResult?.credentialsCsv) return;
    const blob = new Blob(['\uFEFF' + commitResult.credentialsCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unilms-${selectedType}-created-logins.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="view-section active">
      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color, var(--c-border))',
          borderRadius: '16px',
          padding: '20px 24px',
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Data import
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary, #64748B)' }}>
            Import your college data from Excel, step by step.
          </p>
        </div>
        <Link to="/unilms/org/systems/users" className="btn btn-outline">
          <i className="fa-solid fa-arrow-left"></i> User Management
        </Link>
      </div>

      {/* Type Selector Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        {IMPORT_TYPES.map((t) => {
          const active = selectedType === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSelectType(t.id)}
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: '14px',
                background: active ? t.bg : '#fff',
                border: active ? `2px solid ${t.color}` : '1px solid #E2E8F0',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '30px', height: '30px', borderRadius: '8px', background: t.bg, color: t.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <i className={`fa-solid ${t.icon}`}></i>
                </span>
                <strong style={{ fontSize: '13px', color: 'var(--c-text-strong)' }}>{t.label}</strong>
              </div>
              <span style={{ fontSize: '12px', color: 'var(--c-text)', lineHeight: 1.4 }}>{t.desc}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}

      {commitResult && (
        <div style={{ background: 'var(--c-success-bg)', border: '1px solid #A7F3D0', color: '#065F46', padding: '16px 20px', borderRadius: '12px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <strong style={{ fontSize: '13.5px', display: 'block' }}>
              Import Committed ({commitResult.type})
            </strong>
            <span style={{ fontSize: '13px' }}>
              {commitResult.imported} imported, {commitResult.skipped} skipped out of {commitResult.total} rows.
              {commitResult.createdLoginsCount > 0 ? ` ${commitResult.createdLoginsCount} login(s) created.` : ''}
            </span>
          </div>
          {commitResult.credentialsCsv && (
            <button type="button" className="btn btn-primary" onClick={handleDownloadLogins}>
              <i className="fa-solid fa-download"></i> Download Created Logins (CSV)
            </button>
          )}
        </div>
      )}

      {/* Workflow Card */}
      <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '20px 24px', marginBottom: '20px' }}>
        <div style={{ marginBottom: '14px', padding: '10px 14px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', fontSize: '12.5px', color: 'var(--c-text)' }}>
          <strong>Validation rules ({activeMeta.label}):</strong> {activeMeta.rules}
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-outline" onClick={handleDownloadTemplate}>
            <i className="fa-solid fa-file-csv"></i> 1. Download Template (.csv)
          </button>

          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setValidation(null);
              setCommitResult(null);
              setErrorMsg('');
            }}
            className="form-control"
            style={{ maxWidth: '320px' }}
          />

          <button
            type="button"
            className="btn btn-primary"
            disabled={!file || validating || committing}
            onClick={handleValidate}
          >
            <i className={`fa-solid ${validating ? 'fa-spinner fa-spin' : 'fa-magnifying-glass-chart'}`}></i>{' '}
            {validating ? 'Validating...' : '2. Upload & Validate'}
          </button>

          {validation && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={validation.errorCount > 0 || validation.validCount === 0 || committing}
              onClick={handleCommit}
              style={{ background: validation.errorCount === 0 ? '#059669' : '#94A3B8', border: 'none' }}
            >
              <i className={`fa-solid ${committing ? 'fa-spinner fa-spin' : 'fa-check-double'}`}></i>{' '}
              {committing ? 'Importing in Transaction...' : `3. Commit ${validation.validCount} Row(s)`}
            </button>
          )}
        </div>
      </div>

      {/* Validation Results */}
      {validation && (
        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '20px 24px' }}>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '16px' }}>
            <span style={{ padding: '6px 12px', borderRadius: '8px', background: 'var(--c-surface-subtle)', fontSize: '13px', fontWeight: 700 }}>
              Total Rows: {validation.totalRows}
            </span>
            <span style={{ padding: '6px 12px', borderRadius: '8px', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontSize: '13px', fontWeight: 700 }}>
              Valid Rows: {validation.validCount}
            </span>
            <span style={{ padding: '6px 12px', borderRadius: '8px', background: validation.errorCount > 0 ? '#FEF2F2' : '#ECFDF5', color: validation.errorCount > 0 ? '#B91C1C' : '#047857', fontSize: '13px', fontWeight: 700 }}>
              Errors: {validation.errorCount}
            </span>
          </div>

          {validation.errors.length > 0 ? (
            <div className="table-responsive" style={{ maxHeight: '360px', overflowY: 'auto' }}>
              <table className="table" style={{ width: '100%', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--c-danger-bg)', color: '#991B1B' }}>
                    <th>Row</th>
                    <th>Column</th>
                    <th>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {validation.errors.map((err, i) => (
                    <tr key={i}>
                      <td style={{ fontWeight: 700 }}>Row {err.row}</td>
                      <td><code>{err.column}</code></td>
                      <td>{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-success-fg)', fontWeight: 600 }}>
              All {validation.validCount} rows passed validation. Click "Commit {validation.validCount} Row(s)" to save atomically.
            </p>
          )}
        </div>
      )}
    </section>
  );
};

export default OrgSystemsDataImport;

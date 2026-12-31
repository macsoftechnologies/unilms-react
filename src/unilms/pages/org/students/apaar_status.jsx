import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, downloadTableExport } from '../../../components';
import studentsService from '../../../services/students.service';
import academicsService from '../../../services/academics.service';

const OrgStudentsApaarStatus = () => {
  const [report, setReport] = useState({ totalStudents: 0, withApaar: 0, missingApaar: 0, byBatch: [], missingStudents: [] });
  const [cohorts, setCohorts] = useState([]);
  const [cohortId, setCohortId] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const [rep, chList] = await Promise.all([
        studentsService.getApaarStatusReport({ cohortId: cohortId !== 'ALL' ? cohortId : undefined, search: search || undefined }),
        academicsService.getCohorts().catch(() => []),
      ]);
      setReport(rep || { totalStudents: 0, withApaar: 0, missingApaar: 0, byBatch: [], missingStudents: [] });
      setCohorts(Array.isArray(chList) ? chList : (chList?.data || []));
    } catch (err) {
      console.error('Failed to load APAAR status report:', err);
    } finally {
      setLoading(false);
    }
  }, [cohortId, search]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems,
  } = useTablePagination(report.missingStudents || [], 15);

  const handleExport = async (format) => {
    setExporting(true);
    try {
      await downloadTableExport('/students/apaar-status/export', {
        format,
        cohortId: cohortId !== 'ALL' ? cohortId : undefined,
        search: search || undefined,
      }, `apaar-missing-students.${format === 'csv' ? 'csv' : 'xlsx'}`);
    } finally {
      setExporting(false);
    }
  };

  const coveragePct = report.totalStudents > 0 ? Math.round((report.withApaar / report.totalStudents) * 100) : 0;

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
            APAAR / ABC ID status
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary, #64748B)' }}>
            Which students have an APAAR / ABC ID.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Link to="/unilms/org/students" className="btn btn-outline">
            <i className="fa-solid fa-arrow-left"></i> Student Directory
          </Link>
          <button type="button" className="btn btn-outline" disabled={exporting} onClick={() => handleExport('csv')}>
            <i className="fa-solid fa-file-csv"></i> Export Missing CSV
          </button>
          <button type="button" className="btn btn-primary" disabled={exporting} onClick={() => handleExport('xlsx')}>
            <i className="fa-solid fa-file-excel"></i> Export Missing Excel
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div className="card" style={{ padding: '16px 20px', borderRadius: '12px', background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Total Active Students</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--c-text-strong)', marginTop: '4px' }}>{report.totalStudents}</div>
        </div>
        <div className="card" style={{ padding: '16px 20px', borderRadius: '12px', background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-success-fg)', textTransform: 'uppercase' }}>APAAR ID Linked</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--c-success-fg)', marginTop: '4px' }}>{report.withApaar} ({coveragePct}%)</div>
        </div>
        <div className="card" style={{ padding: '16px 20px', borderRadius: '12px', background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-danger-fg)', textTransform: 'uppercase' }}>APAAR ID Missing</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--c-danger-fg)', marginTop: '4px' }}>{report.missingApaar}</div>
        </div>
      </div>

      {/* Batch Breakdown */}
      <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px 20px', marginBottom: '20px' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700 }}>Coverage by Batch</h3>
        <div className="table-responsive">
          <table className="table" style={{ width: '100%', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)' }}>
                <th>Batch</th>
                <th>Program</th>
                <th>Total</th>
                <th>With APAAR</th>
                <th>Missing APAAR</th>
              </tr>
            </thead>
            <tbody>
              {(report.byBatch || []).map((b) => (
                <tr key={b.cohortId}>
                  <td style={{ fontWeight: 700 }}>{b.cohortName}</td>
                  <td>{b.programName}</td>
                  <td>{b.total}</td>
                  <td style={{ color: 'var(--c-success-fg)', fontWeight: 700 }}>{b.withApaar}</td>
                  <td style={{ color: b.missingApaar > 0 ? '#DC2626' : '#059669', fontWeight: 700 }}>{b.missingApaar}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Missing Students List */}
      <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>
            Students Missing APAAR / ABC ID ({totalItems})
          </h3>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <select value={cohortId} onChange={(e) => setCohortId(e.target.value)} className="form-select" style={{ width: '240px' }}>
              <option value="ALL">All Batches</option>
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              type="text"
              className="form-control"
              placeholder="Search roll no, name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: '240px' }}
            />
          </div>
        </div>

        <div className="table-responsive">
          <table className="table" style={{ width: '100%', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)' }}>
                <th>Roll No</th>
                <th>Student Name</th>
                <th>Program &amp; Batch</th>
                <th>Contact</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={5} rows={5} />
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '20px', color: 'var(--c-success-fg)', fontWeight: 600 }}>
                    All students in this selection have a valid 12-digit APAAR ID.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 700, fontFamily: 'monospace' }}>{s.rollNumber}</td>
                    <td style={{ fontWeight: 700 }}>{s.firstName} {s.lastName || ''}</td>
                    <td>{s.program?.name || ''} &bull; {s.cohort?.name || ''} {s.section?.name ? `(${s.section.name})` : ''}</td>
                    <td>{s.email || s.phone || '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <Link to={`/unilms/org/students/create_edit?id=${s.id}`} className="btn btn-outline btn-sm">
                        Add APAAR ID
                      </Link>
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
          itemName="missing APAAR students"
        />
      </div>
    </section>
  );
};

export default OrgStudentsApaarStatus;

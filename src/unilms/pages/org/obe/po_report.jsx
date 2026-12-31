import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import academicsService from '../../../services/academics.service';
import obeService from '../../../services/obe.service';
import { facultyService } from '../../../services/faculty.service';
import { notify } from '../../../utils/notify';
import { formatDate } from '../../../utils/date';

const OrgObePoReport = ({ hodMode = false }) => {
  const [programs, setPrograms] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedInfo, setSavedInfo] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [progRes, yearRes, privs] = await Promise.all([
          academicsService.getPrograms(),
          academicsService.getAcademicYears(),
          hodMode ? facultyService.getPrivileges().catch(() => null) : Promise.resolve(null),
        ]);
        let pList = Array.isArray(progRes) ? progRes : (progRes?.data || []);
        if (hodMode) {
          // HOD: only the programs of their own department.
          const deptId = privs?.departmentId;
          pList = deptId ? pList.filter((p) => (p.departmentId || p.department?.id || p.dept_id) === deptId) : [];
          if (pList.length === 0) setErrorMsg('No program is linked to your department yet.');
        }
        const yList = Array.isArray(yearRes) ? yearRes : (yearRes?.data || []);
        if (!active) return;
        setPrograms(pList);
        setAcademicYears(yList);
        if (pList.length > 0) setSelectedProgramId(pList[0].id);
        const activeY = yList.find((y) => String(y.status || '').toLowerCase() === 'active');
        if (activeY) setSelectedYear(activeY.name);
        else if (yList.length > 0) setSelectedYear(yList[0].name);
      } catch (err) {
        if (active) setErrorMsg(err?.response?.data?.message || 'Failed to load programs and academic years.');
      }
    })();
    return () => { active = false; };
  }, []);

  const loadPoAttainment = useCallback(async () => {
    if (hodMode && !selectedProgramId) {
      setPos([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await obeService.getPoAttainment(selectedProgramId || undefined, selectedYear || undefined);
      setPos(Array.isArray(res?.pos) ? res.pos : []);
      setSavedInfo(res?.saved || null);
    } catch (err) {
      setPos([]);
      setErrorMsg(err?.response?.data?.message || 'Failed to compute PO attainment.');
    } finally {
      setLoading(false);
    }
  }, [selectedProgramId, selectedYear, hodMode]);

  useEffect(() => {
    loadPoAttainment();
  }, [loadPoAttainment]);

  const handleSave = async () => {
    if (!selectedProgramId) {
      notify('Choose a program to save its PO attainment.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await obeService.freezePoAttainment(selectedProgramId, selectedYear || undefined);
      notify('PO attainment saved for the year. Accreditation reports will use these values.', 'success');
      await loadPoAttainment();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not save PO attainment.', 'error', 8000);
    } finally {
      setSaving(false);
    }
  };

  const { currentPage, setCurrentPage, pageSize, setPageSize, paginatedItems, totalItems } = useTablePagination(pos, 12);

  return (
    <section className="view-section active">
      {errorMsg && (
        <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13, fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}

      <div className="card" style={{ padding: '20px 24px', borderRadius: 16, border: '1px solid var(--border-color)', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>PO attainment</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            PO level = average of the final CO levels (direct + exit survey), weighted by CO–PO mapping strength
          </p>
          {savedInfo && (
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--c-success-fg)', fontWeight: 600 }}>
              Saved on {formatDate(savedInfo.savedAt)} — accreditation reports use the saved values.
            </p>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={handleSave} disabled={saving || !selectedProgramId} className="btn btn-primary" style={{ padding: '8px 14px', borderRadius: 8, fontWeight: 700, opacity: saving || !selectedProgramId ? 0.6 : 1 }}>
            {savedInfo ? 'Save again for the year' : 'Save PO attainment for the year'}
          </button>
          <Link to={hodMode ? '/unilms/faculty/co_po_matrix' : '/unilms/org/obe/matrix'} className="btn btn-outline" style={{ padding: '8px 14px', borderRadius: 8, fontWeight: 700, textDecoration: 'none' }}>
            CO–PO Matrix
          </Link>
        </div>
      </div>

      <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)', marginBottom: 18, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <select value={selectedProgramId} onChange={(e) => setSelectedProgramId(e.target.value)} style={{ minWidth: 260, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-color)' }}>
          {!hodMode && <option value="">All Programs</option>}
          {programs.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} style={{ minWidth: 180, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-color)' }}>
          <option value="">Active Academic Year</option>
          {academicYears.map((y) => (
            <option key={y.id} value={y.name}>{y.name}</option>
          ))}
        </select>
      </div>

      <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)', overflowX: 'auto' }}>
        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
              <th style={{ padding: 12, fontSize: 12 }}>PO Code</th>
              <th style={{ padding: 12, fontSize: 12 }}>Outcome</th>
              <th style={{ padding: 12, fontSize: 12 }}>Level now (0–3)</th>
              <th style={{ padding: 12, fontSize: 12 }}>Saved level</th>
              <th style={{ padding: 12, fontSize: 12 }}>Target</th>
              <th style={{ padding: 12, fontSize: 12 }}>Attained</th>
              <th style={{ padding: 12, fontSize: 12 }}>Subjects Mapped</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <TableSkeletonLoader columns={7} rows={5} />
            ) : paginatedItems.length > 0 ? (
              paginatedItems.map((po) => (
                <tr key={po.poId || po.code} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: 12, fontFamily: 'monospace', fontWeight: 700 }}>{po.code}</td>
                  <td style={{ padding: 12 }}>
                    <div style={{ fontWeight: 700 }}>{po.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>{po.description}</div>
                  </td>
                  <td style={{ padding: 12, fontWeight: 700, color: 'var(--c-brand)' }}>
                    {po.total !== null ? `${po.total} (${po.directPct}%)` : '—'}
                  </td>
                  <td style={{ padding: 12, color: 'var(--c-text)' }}>
                    {po.savedLevel !== null && po.savedLevel !== undefined ? po.savedLevel : '—'}
                  </td>
                  <td style={{ padding: 12 }}>{po.target}</td>
                  <td style={{ padding: 12, fontWeight: 700, color: po.attained ? '#059669' : '#D97706' }}>
                    {po.attained === null || po.attained === undefined ? '—' : po.attained ? 'Yes' : 'No'}
                  </td>
                  <td style={{ padding: 12 }}>{po.subjectCount}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: 36, color: 'var(--c-text-muted)', fontWeight: 600 }}>
                  No attainment data yet. Map COs to POs and enter marks first
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {pos.length > 0 && (
          <TablePagination currentPage={currentPage} totalItems={totalItems} pageSize={pageSize} onPageChange={setCurrentPage} onPageSizeChange={setPageSize} itemName="program outcomes" />
        )}
      </div>
    </section>
  );
};

export default OrgObePoReport;

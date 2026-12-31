import React, { useState, useEffect, useCallback } from 'react';
import { downloadRowsAsExcel } from '../../../components';
import apiClient from '../../../services/api';
import academicsService from '../../../services/academics.service';
import { notify } from '../../../utils/notify';

const OrgObeS5Reports = () => {
  const [programs, setPrograms] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [programId, setProgramId] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [activeTab, setActiveTab] = useState('indirect');

  const [indirectRows, setIndirectRows] = useState([]);
  const [actionPlans, setActionPlans] = useState([]);
  const [matrix, setMatrix] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [pRes, yRes] = await Promise.all([
          academicsService.getPrograms().catch(() => []),
          academicsService.getAcademicYears().catch(() => []),
        ]);
        const pList = Array.isArray(pRes) ? pRes : pRes?.data || [];
        const yList = Array.isArray(yRes) ? yRes : yRes?.data || [];
        setPrograms(pList);
        setAcademicYears(yList);
        if (pList[0]) setProgramId(pList[0].id);
        const activeYr = yList.find((y) => y.isActive) || yList[0];
        if (activeYr) setAcademicYear(activeYr.name);
      } catch {
        // ignore
      }
    })();
  }, []);

  const loadTab = useCallback(async () => {
    if (!programId) return;
    try {
      if (activeTab === 'indirect') {
        const res = await apiClient.get('/obe/indirect-po-attainment', { params: { programId, academicYear } });
        setIndirectRows(res?.data || res || []);
      } else if (activeTab === 'actions') {
        const res = await apiClient.get('/obe/action-plans', { params: { programId, academicYear } });
        setActionPlans(res?.data || res || []);
      } else if (activeTab === 'matrix') {
        const res = await apiClient.get('/obe/articulation-matrix', { params: { programId } });
        setMatrix(res?.data || res);
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load OBE report.', 'error');
    }
  }, [programId, academicYear, activeTab]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const handleGenerateActions = async () => {
    try {
      const res = await apiClient.post('/obe/action-plans/generate', { programId, academicYear });
      const created = res?.data?.created ?? res?.created ?? 0;
      notify(`Generated ${created} action-plan row(s) from frozen attainment.`, 'success');
      loadTab();
    } catch (err) {
      notify(err?.response?.data?.message || 'Generation failed.', 'error');
    }
  };

  const handleExportMatrix = () => {
    if (!matrix?.rows?.length) return;
    const cols = matrix.outcomes.map((o) => o.code);
    const data = matrix.rows.map((r) => {
      const row = { SubjectCode: r.subjectCode, SubjectName: r.subjectName, Semester: r.semester };
      cols.forEach((c) => { row[c] = r.poAverages[c] ?? ''; });
      return row;
    });
    const avgRow = { SubjectCode: 'PROGRAM AVG', SubjectName: 'All Subjects Average', Semester: '' };
    cols.forEach((c) => { avgRow[c] = matrix.programAverages?.[c] ?? ''; });
    data.push(avgRow);
    downloadRowsAsExcel(data, 'course-articulation-matrix');
  };

  return (
    <div style={{ padding: '18px' }}>
      <h2 style={{ margin: '0 0 16px', fontSize: '20px', fontWeight: 700 }}>
        OBE reports
      </h2>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <select className="form-select" style={{ maxWidth: '280px' }} value={programId} onChange={(e) => setProgramId(e.target.value)}>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
        </select>
        <select className="form-select" style={{ maxWidth: '200px' }} value={academicYear} onChange={(e) => setAcademicYear(e.target.value)}>
          {academicYears.map((y) => <option key={y.id} value={y.name}>{y.name}</option>)}
        </select>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        <button type="button" className={`btn ${activeTab === 'indirect' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setActiveTab('indirect')}>Indirect + Final PO</button>
        <button type="button" className={`btn ${activeTab === 'actions' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setActiveTab('actions')}>Action-Taken Report</button>
        <button type="button" className={`btn ${activeTab === 'matrix' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setActiveTab('matrix')}>Course Articulation Matrix</button>
      </div>

      {activeTab === 'indirect' && (
        <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <table className="table table-sm" style={{ fontSize: '13px' }}>
            <thead><tr><th>PO Code</th><th>Title</th><th>Responses</th><th>Avg Rating</th><th>Direct</th><th>Indirect</th><th>Final Level</th></tr></thead>
            <tbody>
              {indirectRows.map((r) => (
                <tr key={r.poId}>
                  <td><strong>{r.code}</strong></td>
                  <td>{r.title}</td>
                  <td>{r.responseCount}</td>
                  <td>{r.avgRating ?? '—'}</td>
                  <td>{r.directLevel}</td>
                  <td>{r.indirectLevel ?? '—'}</td>
                  <td><strong>{r.finalLevel}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'actions' && (
        <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Action-Taken Plans</h4>
            <button type="button" className="btn btn-sm btn-primary" onClick={handleGenerateActions}>Generate from Frozen Attainment</button>
          </div>
          <table className="table table-sm" style={{ fontSize: '13px' }}>
            <thead><tr><th>Level</th><th>Target</th><th>Attained</th><th>Gap Reason</th><th>Action Planned</th><th>Status</th></tr></thead>
            <tbody>
              {actionPlans.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No action-taken rows yet.</td></tr>
              ) : actionPlans.map((a) => (
                <tr key={a.id}>
                  <td>{a.level}</td><td>{a.targetLevel}</td><td>{a.attainedLevel}</td>
                  <td>{a.gapReason || '—'}</td><td>{a.actionPlanned || '—'}</td>
                  <td><span className="badge bg-secondary">{a.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'matrix' && matrix && (
        <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Course Articulation Matrix</h4>
            <button type="button" className="btn btn-sm btn-outline-success" onClick={handleExportMatrix}>Export Excel / CSV</button>
          </div>
          <div className="table-responsive">
            <table className="table table-bordered table-sm" style={{ fontSize: '12px' }}>
              <thead>
                <tr>
                  <th>Subject</th>
                  {matrix.outcomes.map((o) => <th key={o.id}>{o.code}</th>)}
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((r) => (
                  <tr key={r.subjectId}>
                    <td><strong>{r.subjectCode}</strong> — {r.subjectName}</td>
                    {matrix.outcomes.map((o) => <td key={o.id}>{r.poAverages[o.code] ?? '—'}</td>)}
                  </tr>
                ))}
                <tr style={{ background: '#F3F4F6', fontWeight: 700 }}>
                  <td>Program Average</td>
                  {matrix.outcomes.map((o) => <td key={o.id}>{matrix.programAverages?.[o.code] ?? '—'}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgObeS5Reports;

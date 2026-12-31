import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../components';
import obeService from '../../services/obe.service';
import academicsService from '../../services/academics.service';
import facultyService from '../../services/faculty.service';
import { formatDate } from '../../utils/date';
import { notify } from '../../utils/notify';

const FacultyAttainment = ({ isAdminView = false }) => {
  const [subjects, setSubjects] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [academicYears, setAcademicYears] = useState([]);
  const [academicYear, setAcademicYear] = useState('');
  const [reportData, setReportData] = useState({ attainments: [], poAttainments: {} });
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const canSaveAttainment = (() => {
    if (isAdminView) return true;
    if ((localStorage.getItem('faculty_persona') || 'faculty') === 'hod') return true;
    try {
      const cached = JSON.parse(localStorage.getItem('unilms_privileges') || 'null');
      return Boolean(cached?.isHOD);
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    const fetchMasterData = async () => {
      setLoading(true);
      try {
        const activePersona = localStorage.getItem('faculty_persona') || 'faculty';
        const storedPrivs = (() => {
          try {
            const cached = localStorage.getItem('unilms_privileges');
            return cached ? JSON.parse(cached) : null;
          } catch {
            return null;
          }
        })();

        const [subList, yearsList, allocRes, allCosRes] = await Promise.all([
          academicsService.getSubjects().catch(() => []),
          academicsService.getAcademicYears().catch(() => []),
          facultyService.getAllocations({ scope: activePersona === 'hod' ? 'hod' : 'faculty' }).catch(() => []),
          obeService.getCos().catch(() => []),
        ]);

        let filteredSubs = Array.isArray(subList) ? subList : (subList?.data || []);
        const allocList = Array.isArray(allocRes) ? allocRes : (allocRes?.data || []);
        const allCos = Array.isArray(allCosRes) ? allCosRes : [];
        const subIdsWithCos = new Set(allCos.map((c) => c.subjectId || c.subject?.id).filter(Boolean));

        if (isAdminView) {
          // Admin attainment report shows all subjects across the institution.
        } else if (activePersona === 'hod') {
          const hodDeptId = storedPrivs?.departmentId;
          const hodDeptName = (storedPrivs?.department || '').toLowerCase();
          if (hodDeptId || hodDeptName) {
            filteredSubs = filteredSubs.filter(s => (hodDeptId && s.departmentId === hodDeptId) || (hodDeptName && (s.department?.name || '').toLowerCase() === hodDeptName));
          }
        } else {
          // A teacher sees only the subjects allocated to them (never the whole college list).
          const subMap = new Map();
          allocList.forEach(a => {
            if (a.subject && a.subject.id) subMap.set(a.subject.id, a.subject);
          });
          filteredSubs = Array.from(subMap.values());
        }

        setSubjects(filteredSubs);
        if (filteredSubs.length > 0) {
          const preferred =
            filteredSubs.find((s) => subIdsWithCos.has(s.id)) ||
            filteredSubs.find((s) => Number(s.semester || 1) === 1) ||
            filteredSubs[0];
          setSelectedSubjectId(preferred.id);
        }
        const validYears = Array.isArray(yearsList) ? yearsList : (yearsList?.data || []);
        setAcademicYears(validYears);
        if (validYears.length > 0) {
          const activeYear = validYears.find(y => y.status === 'active' || y.isCurrent) || validYears[0];
          if (activeYear) {
            setAcademicYear(activeYear.name || activeYear.year);
          }
        }
      } catch (e) {
        console.error('Failed to load master data:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchMasterData();
  }, []);

  const loadReport = async (subId, year) => {
    if (!subId) return;
    setLoading(true);
    try {
      const data = await obeService.getAttainmentReport(subId, year);
      setReportData(data || { attainments: [], poAttainments: {} });
    } catch (e) {
      console.error('Failed to load attainment report:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedSubjectId) {
      loadReport(selectedSubjectId, academicYear);
    }
  }, [selectedSubjectId, academicYear]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleExport = () => {
    showToast('Exporting official NAAC / NBA Self Assessment Report (SAR)...');
    window.print();
  };

  const handleExitSurvey = async () => {
    if (!selectedSubjectId) return;
    setBusy(true);
    try {
      const res = await obeService.createExitSurvey(selectedSubjectId, academicYear);
      notify(res?.created
        ? 'Course exit survey created and opened for the students of this subject.'
        : `The exit survey already exists (${res?.responses || 0} answers so far).`, 'success');
      await loadReport(selectedSubjectId, academicYear);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not create the exit survey.', 'error', 7000);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!selectedSubjectId) return;
    setBusy(true);
    try {
      const res = await obeService.freezeAttainment(selectedSubjectId, academicYear);
      notify(`CO attainment saved for ${res?.academicYear || academicYear}.${res?.notAssessed?.length ? ` Not assessed: ${res.notAssessed.join(', ')}.` : ''}`, 'success', 6000);
      await loadReport(selectedSubjectId, academicYear);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not save attainment.', 'error', 7000);
    } finally {
      setBusy(false);
    }
  };

  const coAttainments = reportData.attainments || [];
  const coTargetLevel = Number(reportData.coTargetLevel ?? 2);
  const poTargetLevel = Number(reportData.poTargetLevel ?? 2);
  const fmtLevel = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(2));
  const poAttainmentsList = Object.entries(reportData.poAttainments || {}).map(([code, score]) => ({
    po_code: code,
    score: Number(score).toFixed(2),
    status: Number(score) >= poTargetLevel ? 'Target Met' : 'Need Improvement',
  }));

  const {
    currentPage: coPage,
    setCurrentPage: setCoPage,
    pageSize: coSize,
    setPageSize: setCoSize,
    paginatedItems: paginatedCos,
    totalItems: totalCos
  } = useTablePagination(coAttainments, 10);

  const {
    currentPage: poPage,
    setCurrentPage: setPoPage,
    pageSize: poSize,
    setPageSize: setPoSize,
    paginatedItems: paginatedPos,
    totalItems: totalPos
  } = useTablePagination(poAttainmentsList, 10);

  return (
    <>
      <section className="view-section active">
        {toastMsg && (
          <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
              <i className="fa-solid fa-circle-check"></i>
              {toastMsg}
            </div>
            <button onClick={() => setToastMsg(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}>
              &times;
            </button>
          </div>
        )}

        {/* Top Header Card */}
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '22px 26px',
            marginBottom: '22px',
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
                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
              }}
            >
              <i className="fa-solid fa-chart-line"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px', letterSpacing: '-0.3px' }}>
                My attainment
              </h2>
              <div style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                Course Outcome attainment levels based on examination results &bull; NBA Criteria 3 SAR Compliance
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleExport}
              className="btn btn-primary"
              style={{ padding: '10px 18px', fontSize: '13px', fontWeight: '700', borderRadius: '10px', background: 'var(--c-brand)', color: '#fff', border: 'none', cursor: 'pointer' }}
            >
              <i className="fa-solid fa-file-export me-1"></i> Export SAR PDF
            </button>
          </div>
        </div>

        {/* Filter Controls Card */}
        <div className="card" style={{ marginBottom: '20px', padding: '16px 20px', background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--border-color, var(--c-border))', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px' }}>Select Subject Course</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="form-control"
              style={{ height: '40px' }}
            >
              <option value="">-- Choose Subject --</option>
              {subjects.map(s => (
                <option key={s.id} value={s.id}>{s.name} ({s.code}){s.regulation?.code ? ` [${s.regulation.code}]` : ''}</option>
              ))}
            </select>
          </div>

          <div style={{ width: '220px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px' }}>Academic Year</label>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="form-control"
              style={{ height: '40px', fontWeight: '600' }}
            >
              {academicYears.length > 0 ? (
                academicYears.map(ay => (
                  <option key={ay.id} value={ay.name || ay.year}>
                    {ay.name || ay.year} {ay.status === 'active' ? '(Current)' : ''}
                  </option>
                ))
              ) : (
                <option value="">No academic years configured</option>
              )}
            </select>
          </div>
        </div>

        {/* CO Attainment Table */}
        <div className="card" style={{ padding: 0, borderRadius: '14px', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--c-surface)', overflow: 'hidden', marginBottom: '16px' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--c-border)' }}>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>Course Outcome (CO) Attainment — {reportData.academicYear || academicYear}</h3>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginTop: '10px' }}>
              <button type="button" className="btn btn-outline" disabled={busy || !selectedSubjectId} onClick={handleExitSurvey} style={{ padding: '7px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700 }}>
                <i className="fa-solid fa-clipboard-question me-1"></i>
                {reportData.exitSurvey ? `Exit survey: ${reportData.exitSurvey.responses} answers (${String(reportData.exitSurvey.status || '').toLowerCase()})` : 'Create course exit survey'}
              </button>
              {canSaveAttainment ? (
                <button type="button" className="btn btn-primary" disabled={busy || !selectedSubjectId} onClick={handleSave} style={{ padding: '7px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700, background: 'var(--c-brand)', color: '#fff', border: 'none' }}>
                  <i className="fa-solid fa-floppy-disk me-1"></i> {reportData.saved ? 'Save again for the year' : 'Save attainment for the year'}
                </button>
              ) : (
                <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontStyle: 'italic' }}>
                  Note: Only your Head of Department (HOD) or College Admin can save attainment for the year.
                </span>
              )}
              {reportData.saved && (
                <span style={{ fontSize: '12.5px', color: 'var(--c-success-fg)', fontWeight: 600 }}>
                  Saved on {formatDate(reportData.saved.savedAt)}{reportData.saved.savedBy ? ` by ${reportData.saved.savedBy}` : ''} — accreditation uses the saved values
                </span>
              )}
            </div>
            {reportData.method && (
              <div style={{ marginTop: '8px', fontSize: '12px', color: 'var(--c-text-muted)', lineHeight: 1.5 }}>
                <strong>How this is calculated:</strong> {reportData.method} CO target level: {coTargetLevel}.
              </div>
            )}
          </div>
          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', margin: 0 }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)' }}>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '100px' }}>CO Code</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px' }}>Outcome Statement</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '90px', textAlign: 'right' }}>Target marks (%)</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '80px', textAlign: 'center' }}>CIE level</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '80px', textAlign: 'center' }}>SEE level</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '80px', textAlign: 'center' }}>Direct</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '90px', textAlign: 'center' }}>Indirect (survey)</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '120px', textAlign: 'center' }}>Final level</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={8} rows={5} />
                ) : paginatedCos.length > 0 ? (
                  paginatedCos.map((c, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--c-brand)' }}>{c.coCode}</td>
                      <td style={{ padding: '14px 18px' }}>{c.description}</td>
                      <td style={{ padding: '14px 18px', textAlign: 'right', fontWeight: '700' }}>{c.targetPercent}%</td>
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>{fmtLevel(c.cieLevel)}</td>
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>{fmtLevel(c.seeLevel)}</td>
                      <td style={{ padding: '14px 18px', textAlign: 'center', fontWeight: '700' }}>{fmtLevel(c.directLevel)}</td>
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                        {c.indirectLevel === null || c.indirectLevel === undefined ? <span style={{ color: 'var(--c-text-muted)' }}>Not collected</span> : `${fmtLevel(c.indirectLevel)} (${c.indirectResponses})`}
                      </td>
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                        {c.level === null || c.status === 'NOT_ASSESSED' ? (
                          <span className="badge" style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', padding: '4px 10px', borderRadius: '4px', fontWeight: '700' }}>
                            Not assessed
                          </span>
                        ) : (
                          <span className="badge" style={{ background: c.status === 'ATTAINED' ? '#DCFCE7' : '#FEF3C7', color: c.status === 'ATTAINED' ? '#166534' : '#92400E', padding: '4px 10px', borderRadius: '4px', fontWeight: '700' }}>
                            {fmtLevel(c.level)} · {c.status === 'ATTAINED' ? 'Attained' : 'Not attained'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '30px', color: 'var(--c-text-muted)' }}>
                      No CO attainment records computed yet for this course. Define COs and enter marks first.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            currentPage={coPage}
            totalItems={totalCos}
            pageSize={coSize}
            onPageChange={setCoPage}
            onPageSizeChange={setCoSize}
            itemName="course outcomes"
          />
        </div>

        {/* PO Attainment Table */}
        <div className="card" style={{ padding: 0, borderRadius: '14px', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--c-surface)', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--c-border)' }}>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>Weighted Program Outcome (PO) Attainment Matrix</h3>
          </div>
          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', margin: 0 }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)' }}>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '140px' }}>PO Code</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '160px', textAlign: 'right' }}>Attained Score (Max 3.0)</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '160px', textAlign: 'center' }}>SAR Target Compliance</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={3} rows={5} />
                ) : paginatedPos.length > 0 ? (
                  paginatedPos.map((p, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '14px 18px', fontWeight: '700', color: '#2563EB' }}>{p.po_code}</td>
                      <td style={{ padding: '14px 18px', textAlign: 'right', fontWeight: '700', color: 'var(--c-success-fg)', fontSize: '14px' }}>{p.score}</td>
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                        <span className="badge" style={{
                          background: p.status === 'Target Met' ? '#D1FAE5' : '#FEF3C7',
                          color: p.status === 'Target Met' ? '#065F46' : '#92400E',
                          padding: '4px 8px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '700'
                        }}>
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="3" style={{ textAlign: 'center', padding: '30px', color: 'var(--c-text-muted)' }}>
                      No PO attainment data available. Complete CO-PO matrix mapping first.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            currentPage={poPage}
            totalItems={totalPos}
            pageSize={poSize}
            onPageChange={setPoPage}
            onPageSizeChange={setPoSize}
            itemName="program outcomes"
          />
        </div>
      </section>
    </>
  );
};

export default FacultyAttainment;

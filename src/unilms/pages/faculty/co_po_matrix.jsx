import { notify } from '../../utils/notify';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import academicsService from '../../services/academics.service';
import obeService from '../../services/obe.service';
import facultyService from '../../services/faculty.service';


const FacultyCoPoMatrix = () => {
  const [subjects, setSubjects] = useState([]);
  const [selectedSemester, setSelectedSemester] = useState('ALL');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [cosList, setCosList] = useState([]);
  const [posList, setPosList] = useState([]);
  const [matrix, setMatrix] = useState({});
  const [savedMatrixSnapshot, setSavedMatrixSnapshot] = useState({});
  const [isEditing, setIsEditing] = useState(true);
  const [approvalStatus, setApprovalStatus] = useState('Draft');
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);
  const [showCoModal, setShowCoModal] = useState(false);
  const [coSaving, setCoSaving] = useState(false);
  const [coForm, setCoForm] = useState({ code: '', description: '', bloomLevel: 'Apply' });

  const getSubjectSemester = (s) => s?.semester ?? s?.semesterNumber ?? null;

  const semesterOptions = Array.from(
    new Set(subjects.map((s) => getSubjectSemester(s)).filter((n) => n !== null && n !== undefined && n !== ''))
  ).sort((a, b) => Number(a) - Number(b));

  const filteredSubjects = selectedSemester === 'ALL'
    ? subjects
    : subjects.filter((s) => String(getSubjectSemester(s)) === String(selectedSemester));

  // Load live subjects scoped to faculty allocations or HOD department
  useEffect(() => {
    const fetchSubjects = async () => {
      setLoading(true);
      try {
        const activePersona = localStorage.getItem('faculty_persona') || 'faculty';
        const storedPrivs = (() => {
          try { return JSON.parse(localStorage.getItem('unilms_privileges') || 'null'); } catch { return null; }
        })();
        const [subsRes, allocRes, allCosRes] = await Promise.allSettled([
          academicsService.getSubjects(),
          facultyService.getAllocations({ scope: activePersona === 'hod' ? 'hod' : 'faculty' }),
          obeService.getCos(),
        ]);
        let subs = subsRes.status === 'fulfilled' && Array.isArray(subsRes.value) ? subsRes.value : [];
        const allocs = allocRes.status === 'fulfilled' && Array.isArray(allocRes.value) ? allocRes.value : (allocRes.value?.data || []);
        const allCos = allCosRes.status === 'fulfilled' && Array.isArray(allCosRes.value) ? allCosRes.value : [];
        const subIdsWithCos = new Set(allCos.map((c) => c.subjectId || c.subject?.id).filter(Boolean));

        if (activePersona === 'hod' && storedPrivs?.departmentId) {
          subs = subs.filter((s) => s.departmentId === storedPrivs.departmentId);
        } else if (allocs.length > 0) {
          const allowedSubIds = new Set(allocs.map((a) => a.subjectId || a.subject?.id).filter(Boolean));
          subs = subs.filter((s) => allowedSubIds.has(s.id));
        } else if (storedPrivs?.departmentId) {
          subs = subs.filter((s) => s.departmentId === storedPrivs.departmentId);
        }

        if (subs.length > 0) {
          setSubjects(subs);
          const preferred =
            subs.find((s) => subIdsWithCos.has(s.id)) ||
            subs.find((s) => Number(getSubjectSemester(s) || 1) === 1) ||
            subs[0];
          setSelectedSubjectId(preferred.id);
        } else {
          setSubjects([]);
          setSelectedSubjectId('');
        }
      } catch (err) {
        console.error('Failed to load subjects:', err);
        setSubjects([]);
      } finally {
        setLoading(false);
      }
    };

    fetchSubjects();
  }, []);

  // When subject changes, fetch COs, POs, and Matrix
  useEffect(() => {
    if (!selectedSubjectId) {
      setCosList([]);
      setPosList([]);
      setApprovalStatus('—');
      return;
    }

    const fetchMatrixData = async () => {
      try {
        const curSub = subjects.find(s => s.id === selectedSubjectId);
        const [cosRes, matrixRes, posRes] = await Promise.allSettled([
          obeService.getCos(selectedSubjectId),
          obeService.getMatrix(selectedSubjectId),
          obeService.getPos(curSub?.programId || '')
        ]);

        let loadedPos = [];
        if (posRes.status === 'fulfilled' && Array.isArray(posRes.value) && posRes.value.length > 0) {
          loadedPos = posRes.value.map(p => p.code || p.poCode || p.name);
        }
        // No POs defined for this program yet: show none (set them up on the POs & PSOs page).
        setPosList(loadedPos);

        let loadedCos = [];
        if (cosRes.status === 'fulfilled' && Array.isArray(cosRes.value) && cosRes.value.length > 0) {
          loadedCos = cosRes.value.map((c, i) => ({
            code: c.code || `CO${i + 1}`,
            title: c.description || c.statement || c.title || `Course Outcome ${i + 1}`
          }));
        }
        setCosList(loadedCos);

        if (matrixRes.status === 'fulfilled' && matrixRes.value && typeof matrixRes.value === 'object') {
          const loadedMappings = matrixRes.value.mappings || {};
          const nextStatus = matrixRes.value.approvalStatus || matrixRes.value.status || 'Draft';
          setMatrix(loadedMappings);
          setSavedMatrixSnapshot(loadedMappings);
          setApprovalStatus(nextStatus);
          setIsEditing(nextStatus !== 'Saved' && nextStatus !== 'Approved by HOD');
        } else {
          // Initialize empty matrix for the loaded COs
          const initial = {};
          loadedCos.forEach(co => {
            initial[co.code] = {};
            loadedPos.forEach(po => {
              initial[co.code][po] = '';
            });
          });
          setMatrix(initial);
          setSavedMatrixSnapshot(initial);
          setApprovalStatus('Draft');
          setIsEditing(true);
        }
      } catch (err) {
        console.warn('Failed to load matrix for subject:', err);
      }
    };

    fetchMatrixData();
  }, [selectedSubjectId, subjects]);

  const currentSubject = subjects.find(s => s.id === selectedSubjectId) || null;

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleCellChange = (co, po, val) => {
    setMatrix(prev => ({
      ...prev,
      [co]: {
        ...(prev[co] || {}),
        [po]: val
      }
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedSubjectId) return;
    try {
      const res = await obeService.saveMapping({
        subjectId: selectedSubjectId,
        matrix,
      });
      setApprovalStatus(res?.approvalStatus || 'Saved');
      setSavedMatrixSnapshot(matrix);
      setIsEditing(false);
      showToast('CO-PO Matrix saved to database!');
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to save CO-PO Matrix.');
    }
  };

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
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        )}

        {/* Top Header Card matching Reference UI */}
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
              <i className="fa-solid fa-table-cells"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px', letterSpacing: '-0.3px' }}>
                CO-PO Mapping Matrix
              </h2>
              <div style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                Map Course Outcomes (COs) to Programme Outcomes &bull; 1=Slight, 2=Moderate, 3=Substantial
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link
              to="/unilms/faculty/po_setup"
              className="btn btn-outline"
              style={{
                padding: '10px 18px',
                fontSize: '13px',
                fontWeight: '700',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                borderRadius: '10px',
                textDecoration: 'none',
                color: 'var(--text-primary)',
                background: 'var(--c-surface)',
                border: '1px solid var(--border-color)'
              }}
            >
              <i className="fa-solid fa-award text-primary" style={{ color: 'var(--c-brand)' }}></i>
              <span>POs &amp; PSOs Setup</span>
            </Link>
            <Link
              to="/unilms/faculty/attainment"
              className="btn btn-primary"
              style={{
                background: '#0D9488',
                border: 'none',
                padding: '10px 18px',
                fontSize: '13px',
                fontWeight: '700',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(13, 148, 136, 0.25)',
                borderRadius: '10px',
                color: '#fff',
                textDecoration: 'none',
                cursor: 'pointer'
              }}
            >
              <i className="fa-solid fa-chart-line"></i>
              <span>Attainment SAR</span>
            </Link>
          </div>
        </div>

        {/* KPI Metric Cards matching Reference UI */}
        <div className="faculty-kpi-grid">
          {/* Card 1: Selected Course */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
              <i className="fa-solid fa-book-open"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Selected Course</div>
              <div className="faculty-metric-value">{currentSubject ? currentSubject.code : 'None'}</div>
              <div className="faculty-metric-sub" style={{ color: currentSubject ? '#7C3AED' : '#94a3b8' }}>
                <span>{currentSubject ? currentSubject.name : 'No subjects in database'}</span>
              </div>
            </div>
          </div>

          {/* Card 2: Course Outcomes */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-bullseye"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Course Outcomes</div>
              <div className="faculty-metric-value" style={{ color: cosList.length > 0 ? '#059669' : '#64748b' }}>
                {cosList.length > 0 ? `${cosList.length} COs Defined` : '0 COs Defined'}
              </div>
              <div className="faculty-metric-sub" style={{ color: cosList.length > 0 ? '#059669' : '#94a3b8' }}>
                <i className={`fa-solid ${cosList.length > 0 ? 'fa-check' : 'fa-circle-info'}`}></i>
                <span>{cosList.length > 0 ? 'Taxonomy Compliant' : (currentSubject ? 'Awaiting CO Setup' : 'No subjects in database')}</span>
              </div>
            </div>
          </div>

          {/* Card 3: Program Outcomes */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB' }}>
              <i className="fa-solid fa-award"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">Target POs &amp; PSOs</div>
              <div className="faculty-metric-value" style={{ color: posList.length > 0 ? '#2563EB' : '#64748b' }}>
                {posList.length > 0 ? `${posList.length} Attributes` : '0 Attributes'}
              </div>
              <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
                <span>{posList.length > 0 ? 'NBA Criterion 3 Ready' : 'Awaiting PO Setup'}</span>
              </div>
            </div>
          </div>

          {/* Card 4: Review Status */}
          <div className="faculty-metric-card">
            <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)' }}>
              <i className="fa-solid fa-shield-check"></i>
            </div>
            <div className="faculty-metric-info">
              <div className="faculty-metric-label">HOD Review Status</div>
              <div className="faculty-metric-value" style={{ color: approvalStatus === 'Approved by HOD' ? '#059669' : '#D97706' }}>
                {approvalStatus === 'Approved by HOD' ? 'Approved' : (approvalStatus || 'Draft')}
              </div>
              <div className="faculty-metric-sub" style={{ color: approvalStatus === 'Approved by HOD' ? '#059669' : '#64748b' }}>
                <i className={`fa-solid ${approvalStatus === 'Approved by HOD' ? 'fa-circle-check' : 'fa-clock'}`}></i>
                <span>{currentSubject ? (approvalStatus || 'Draft') : 'No mapping recorded'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Subject Selector & Status Bar */}
        <div className="card" style={{ marginBottom: '20px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: 'clamp(12px, 3vw, 18px)', display: 'block', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flex: 1, minWidth: 'min(100%, 260px)', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  <i className="fa-solid fa-layer-group" style={{ color: '#0D9488', marginRight: '6px' }}></i> Semester:
                </label>
                <select
                  value={selectedSemester}
                  onChange={(e) => {
                    const nextSem = e.target.value;
                    setSelectedSemester(nextSem);
                    const nextList = nextSem === 'ALL' ? subjects : subjects.filter((s) => String(getSubjectSemester(s)) === String(nextSem));
                    if (nextList.length > 0 && !nextList.some((s) => s.id === selectedSubjectId)) {
                      setSelectedSubjectId(nextList[0].id);
                    } else if (nextList.length === 0) {
                      setSelectedSubjectId('');
                    }
                  }}
                  className="form-control"
                  style={{ fontSize: '13px', fontWeight: '600', padding: '8px 12px', borderRadius: '8px', width: 'auto', minWidth: '150px' }}
                >
                  <option value="ALL">All Semesters</option>
                  {semesterOptions.map((sem) => (
                    <option key={sem} value={String(sem)}>Semester {sem}</option>
                  ))}
                </select>
              </div>
              <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                <i className="fa-solid fa-book" style={{ color: 'var(--c-brand)', marginRight: '6px' }}></i> Course Subject:
              </label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="form-control"
                style={{ fontSize: '13px', fontWeight: '600', padding: '8px 12px', borderRadius: '8px', flex: 1 }}
              >
                {filteredSubjects.length === 0 ? (
                  <option value="">No course subjects available for this filter</option>
                ) : (
                  filteredSubjects.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}{s.regulation?.code ? ` [${s.regulation.code}]` : ''}{getSubjectSemester(s) ? ` (Sem ${getSubjectSemester(s)})` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {selectedSubjectId && (
                <button
                  type="button"
                  onClick={() => {
                    setCoForm({ code: `CO${cosList.length + 1}`, description: '', bloomLevel: 'Apply' });
                    setShowCoModal(true);
                  }}
                  className="btn btn-outline"
                  style={{ padding: '7px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700', border: '1px solid #7C3AED', color: 'var(--c-brand)', background: 'var(--c-surface)', cursor: 'pointer' }}
                >
                  <i className="fa-solid fa-plus me-1"></i> Add CO
                </button>
              )}
              <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '8px 16px', borderRadius: '20px', fontWeight: '700', fontSize: '12.5px' }}>
                <i className="fa-solid fa-check-circle me-1"></i> {approvalStatus}
              </span>
            </div>
          </div>
        </div>

        {/* Matrix Grid */}
        {subjects.length === 0 ? (
          <div className="card" style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--card-bg, #fff)', borderRadius: '14px', border: '1px solid var(--border-color)' }}>
            <i className="fa-solid fa-folder-open me-2" style={{ fontSize: '28px', color: 'var(--c-text-muted)', display: 'block', marginBottom: '8px' }}></i>
            No course subjects found. Create subjects in <strong>Academics &rarr; Subjects</strong> to configure CO-PO mapping.
          </div>
        ) : (
          <form onSubmit={handleSave}>
            <div className="mobile-scroll-cue" style={{ margin: '0 0 8px 0' }}>
              <i className="fa-solid fa-arrows-left-right"></i>
              <span>Scroll matrix horizontally to rate PO/PSO correlation levels (1-3)</span>
            </div>
            <div className="table-responsive" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', maxWidth: '100%', minWidth: 0, marginBottom: '20px', boxShadow: '0 4px 16px rgba(0,0,0,0.02)', display: 'block', boxSizing: 'border-box' }}>
              <table className="data-table" style={{ width: '100%', margin: 0, minWidth: '700px' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                    <th style={{ width: '220px', padding: '14px 20px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Course Outcome (CO)</th>
                    {posList.map(po => (
                      <th key={po} style={{ textAlign: 'center', padding: '14px 10px', fontSize: '12px', fontWeight: '700', color: 'var(--c-brand)' }}>
                        {po}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cosList.map(co => (
                    <tr key={co.code} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '14px 20px' }}>
                        <span style={{ fontWeight: '700', color: 'var(--c-brand)', background: 'rgba(124, 58, 237, 0.08)', padding: '4px 8px', borderRadius: '6px', marginRight: '8px' }}>
                          {co.code}
                        </span>
                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{co.title}</span>
                      </td>
                      {posList.map(po => {
                        const rawVal = matrix[co.code]?.[po];
                        const val = rawVal !== undefined && rawVal !== null && rawVal !== '' ? String(rawVal) : '';
                        return (
                          <td key={po} style={{ textAlign: 'center', padding: '8px 6px' }}>
                            {isEditing ? (
                              <select
                                value={val}
                                onChange={(e) => handleCellChange(co.code, po, e.target.value)}
                                style={{
                                  width: '62px',
                                  height: '34px',
                                  padding: '4px 6px',
                                  textAlign: 'center',
                                  fontWeight: '700',
                                  fontSize: '13px',
                                  margin: '0 auto',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color, var(--c-border))',
                                  color: val === '3' ? '#7C3AED' : val === '2' ? '#2563EB' : val === '1' ? '#D97706' : '#64748B',
                                  background: val ? 'rgba(124, 58, 237, 0.08)' : '#fff',
                                  cursor: 'pointer'
                                }}
                              >
                                <option value="">-</option>
                                <option value="1">1</option>
                                <option value="2">2</option>
                                <option value="3">3</option>
                              </select>
                            ) : (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '44px',
                                  height: '32px',
                                  borderRadius: '6px',
                                  fontWeight: '700',
                                  fontSize: '13px',
                                  color: val === '3' ? '#7C3AED' : val === '2' ? '#2563EB' : val === '1' ? '#D97706' : '#94A3B8',
                                  background: val ? 'rgba(124, 58, 237, 0.08)' : '#f8fafc',
                                  border: '1px solid var(--border-color, var(--c-border))',
                                }}
                              >
                                {val || '—'}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              {!isEditing ? (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="btn btn-primary"
                  style={{
                    background: 'var(--c-brand)',
                    border: 'none',
                    padding: '10px 22px',
                    borderRadius: '10px',
                    fontWeight: '700',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <i className="fa-solid fa-pen-to-square"></i> Edit Mapping
                </button>
              ) : (
                <>
                  {(approvalStatus === 'Saved' || approvalStatus === 'Approved by HOD') && (
                    <button
                      type="button"
                      onClick={() => {
                        setMatrix(savedMatrixSnapshot);
                        setIsEditing(false);
                      }}
                      className="btn btn-outline"
                      style={{ padding: '10px 18px', borderRadius: '10px', fontWeight: '700' }}
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{
                      background: 'var(--c-brand)',
                      border: 'none',
                      padding: '10px 22px',
                      borderRadius: '10px',
                      fontWeight: '700',
                      color: '#fff',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    <i className="fa-solid fa-save"></i> Save Mapping
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </section>

      {showCoModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(15, 23, 42, 0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '14px', padding: '22px', width: '100%', maxWidth: '460px', boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Add Course Outcome (CO)</h3>
              <button type="button" onClick={() => setShowCoModal(false)} style={{ background: 'none', border: 'none', fontSize: '15px', cursor: 'pointer' }}>×</button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!selectedSubjectId || !coForm.code.trim() || !coForm.description.trim()) return;
                setCoSaving(true);
                try {
                  await obeService.createCo({
                    subjectId: selectedSubjectId,
                    code: coForm.code.trim().toUpperCase(),
                    description: coForm.description.trim(),
                    bloomLevel: coForm.bloomLevel,
                  });
                  const freshCos = await obeService.getCos(selectedSubjectId);
                  setCosList(
                    (Array.isArray(freshCos) ? freshCos : []).map((c, i) => ({
                      code: c.code || `CO${i + 1}`,
                      title: c.description || c.statement || c.title || `Course Outcome ${i + 1}`,
                    }))
                  );
                  setShowCoModal(false);
                } catch (err) {
                  notify(err?.response?.data?.message || err.message || 'Failed to add Course Outcome.');
                } finally {
                  setCoSaving(false);
                }
              }}
              style={{ display: 'grid', gap: '12px' }}
            >
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>CO Code *</label>
                <input
                  type="text"
                  className="form-control"
                  value={coForm.code}
                  onChange={(e) => setCoForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="e.g. CO1"
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Bloom&apos;s Taxonomy Level</label>
                <select
                  className="form-control"
                  value={coForm.bloomLevel}
                  onChange={(e) => setCoForm((f) => ({ ...f, bloomLevel: e.target.value }))}
                >
                  <option value="Remember">Remember (L1)</option>
                  <option value="Understand">Understand (L2)</option>
                  <option value="Apply">Apply (L3)</option>
                  <option value="Analyze">Analyze (L4)</option>
                  <option value="Evaluate">Evaluate (L5)</option>
                  <option value="Create">Create (L6)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Course Outcome Statement *</label>
                <textarea
                  className="form-control"
                  rows={3}
                  value={coForm.description}
                  onChange={(e) => setCoForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe what students will be able to do..."
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowCoModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={coSaving}>{coSaving ? 'Saving...' : 'Save CO'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default FacultyCoPoMatrix;

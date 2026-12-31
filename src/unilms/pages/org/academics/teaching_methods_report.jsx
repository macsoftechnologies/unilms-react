import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { IndianDateInput } from '../../../components';
import { academicsService } from '../../../services/academics.service';
import { filesService } from '../../../services/files.service';
import { teachingMethodsService } from '../../../services/teachingMethods.service';
import { notify } from '../../../utils/notify';

const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const asList = (v) => (Array.isArray(v) ? v : v?.items || v?.data || []);
const emptyFilters = { academicYear: '', semester: '', departmentId: '', programId: '', staffId: '', subjectId: '', from: '', to: '' };

const Card = ({ label, value, sub, testid }) => (
  <div className="card" data-testid={testid} style={{ padding: '14px 16px', borderRadius: '12px', minWidth: 0 }}>
    <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted, #64748b)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{label}</div>
    <div style={{ fontSize: '20px', fontWeight: 700, marginTop: '4px' }}>{value}</div>
    {sub && <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>{sub}</div>}
  </div>
);

// Academics › Teaching Methods Report (Principal, IQAC, admin: whole college; HOD: own department).
const TeachingMethodsReport = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const focusSessionId = searchParams.get('session');
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [years, setYears] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [teacherOptions, setTeacherOptions] = useState([]);
  const [subjectOptions, setSubjectOptions] = useState([]);
  const [report, setReport] = useState(null);
  const [sessions, setSessions] = useState({ items: [], total: 0, page: 1, limit: 25 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sortKey, setSortKey] = useState('staffName');
  const [sortDir, setSortDir] = useState(1);
  const [exporting, setExporting] = useState('');

  useEffect(() => {
    Promise.allSettled([academicsService.getAcademicYears(), academicsService.getDepartments(), academicsService.getPrograms()]).then(([y, d, p]) => {
      if (y.status === 'fulfilled') setYears(asList(y.value));
      if (d.status === 'fulfilled') setDepartments(asList(d.value));
      if (p.status === 'fulfilled') setPrograms(asList(p.value));
    });
  }, []);

  const loadSessions = useCallback(async (f, page = 1) => {
    const res = await teachingMethodsService.reportSessions({ ...f, page, limit: 25, ...(focusSessionId ? { sessionId: focusSessionId } : {}) });
    setSessions({ items: res?.items || [], total: res?.total || 0, page: res?.page || page, limit: res?.limit || 25 });
  }, [focusSessionId]);

  const load = useCallback(async (f) => {
    setLoading(true);
    setError('');
    try {
      const rep = await teachingMethodsService.report(f);
      setReport(rep);
      // Teacher and subject choices come from the classes in scope (before narrowing by teacher or subject).
      if (!f.staffId && !f.subjectId) {
        const t = new Map(); const s = new Map();
        (rep?.byTeacherSubject || []).forEach((r) => { t.set(r.staffId, r.staffName); s.set(r.subjectId, `${r.subjectCode} - ${r.subjectName}`); });
        setTeacherOptions(Array.from(t, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
        setSubjectOptions(Array.from(s, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
      }
      await loadSessions(f, 1);
    } catch (err) {
      setError(errMsg(err, 'Could not load the report.'));
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [loadSessions]);

  useEffect(() => { load(applied); }, [applied, load]);

  const apply = (e) => { e?.preventDefault(); setApplied({ ...filters }); };
  const reset = () => { setFilters(emptyFilters); setApplied(emptyFilters); };
  const clearFocus = () => { searchParams.delete('session'); setSearchParams(searchParams, { replace: true }); };

  const scopeDept = report?.scope && report.scope.all === false ? report.scope : null;
  const visiblePrograms = programs.filter((p) => !filters.departmentId || p.departmentId === filters.departmentId || p.department?.id === filters.departmentId);

  const methodsWithClasses = (report?.byMethod || []).filter((m) => m.classes > 0);
  const maxClasses = Math.max(1, ...methodsWithClasses.map((m) => m.classes));
  const methodColumns = methodsWithClasses.map((m) => ({ code: m.code, name: m.name }));

  const teacherRows = useMemo(() => {
    const rows = [...(report?.byTeacherSubject || [])].map((r) => ({ ...r, share: r.recorded ? Math.round((r.studentCentric / r.recorded) * 1000) / 10 : 0 }));
    return rows.sort((a, b) => {
      const va = sortKey.startsWith('m:') ? a.methods[sortKey.slice(2)] || 0 : a[sortKey];
      const vb = sortKey.startsWith('m:') ? b.methods[sortKey.slice(2)] || 0 : b[sortKey];
      return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb))) * sortDir;
    });
  }, [report, sortKey, sortDir]);

  const sortBy = (k) => { if (k === sortKey) setSortDir(-sortDir); else { setSortKey(k); setSortDir(typeof teacherRows[0]?.[k] === 'number' || k.startsWith('m:') ? -1 : 1); } };
  const arrow = (k) => (k === sortKey ? (sortDir === 1 ? ' ▲' : ' ▼') : '');

  const doExport = async (kind) => {
    setExporting(kind);
    try {
      if (kind === 'xlsx') await teachingMethodsService.exportSessions(applied);
      if (kind === 'naac') await teachingMethodsService.exportNaacExcel(applied);
      if (kind === 'pdf') await teachingMethodsService.printNaac(applied);
    } catch (err) {
      notify(errMsg(err, 'Export failed.'), 'error');
    } finally {
      setExporting('');
    }
  };

  const th = { padding: '9px 10px', fontSize: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-color, var(--c-border))', whiteSpace: 'nowrap', background: 'var(--bg-subtle, #f8fafc)' };
  const td = { padding: '8px 10px', fontSize: '12.5px', borderBottom: '1px solid var(--border-color, #f1f5f9)', verticalAlign: 'top' };
  const s = report?.summary;
  const totalPages = Math.max(1, Math.ceil((sessions.total || 0) / (sessions.limit || 25)));

  return (
    <section className="view-section active">
      <div className="card" style={{ padding: '18px 20px', borderRadius: '14px', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}><i className="fa-solid fa-chart-column me-2" style={{ color: 'var(--primary)' }}></i>Teaching Methods Report</h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>
            {scopeDept ? `Department: ${scopeDept.departmentName}` : 'Whole college'} · classes recorded before teaching methods were added show as "Not recorded" and are left out of the percentages.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" disabled={!!exporting} onClick={() => doExport('xlsx')}><i className="fa-solid fa-file-excel me-1"></i>{exporting === 'xlsx' ? 'Exporting…' : 'Session list (Excel)'}</button>
          <button type="button" className="btn btn-outline" disabled={!!exporting} onClick={() => doExport('naac')}><i className="fa-solid fa-award me-1"></i>{exporting === 'naac' ? 'Exporting…' : 'NAAC 2.3.1 (Excel)'}</button>
          <button type="button" className="btn btn-primary" disabled={!!exporting} onClick={() => doExport('pdf')}><i className="fa-solid fa-file-pdf me-1"></i>{exporting === 'pdf' ? 'Opening…' : 'NAAC 2.3.1 (PDF)'}</button>
        </div>
      </div>

      <form onSubmit={apply} className="card" style={{ padding: '12px 14px', borderRadius: '12px', marginBottom: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '10px', alignItems: 'end' }}>
        <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Academic year</label>
          <select className="form-control" value={filters.academicYear} onChange={(e) => setFilters({ ...filters, academicYear: e.target.value })}>
            <option value="">All</option>{years.map((y) => <option key={y.id} value={y.name}>{y.name}</option>)}
          </select></div>
        <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Semester</label>
          <select className="form-control" value={filters.semester} onChange={(e) => setFilters({ ...filters, semester: e.target.value })}>
            <option value="">All</option>{Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>Semester {i + 1}</option>)}
          </select></div>
        <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Department</label>
          {scopeDept ? <input className="form-control" value={scopeDept.departmentName} disabled /> : (
            <select className="form-control" value={filters.departmentId} onChange={(e) => setFilters({ ...filters, departmentId: e.target.value, programId: '' })}>
              <option value="">All</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>)}</div>
        <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Program</label>
          <select className="form-control" value={filters.programId} onChange={(e) => setFilters({ ...filters, programId: e.target.value })}>
            <option value="">All</option>{visiblePrograms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></div>
        <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Teacher</label>
          <select className="form-control" value={filters.staffId} onChange={(e) => setFilters({ ...filters, staffId: e.target.value })}>
            <option value="">All</option>{teacherOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select></div>
        <div><label style={{ fontSize: '12px', fontWeight: 700 }}>Subject</label>
          <select className="form-control" value={filters.subjectId} onChange={(e) => setFilters({ ...filters, subjectId: e.target.value })}>
            <option value="">All</option>{subjectOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select></div>
        <div><label style={{ fontSize: '12px', fontWeight: 700 }}>From</label>
          <IndianDateInput className="form-control" value={filters.from} onChange={(v) => setFilters({ ...filters, from: v })} /></div>
        <div><label style={{ fontSize: '12px', fontWeight: 700 }}>To</label>
          <IndianDateInput className="form-control" value={filters.to} onChange={(v) => setFilters({ ...filters, to: v })} /></div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Apply</button>
          <button type="button" className="btn btn-outline" onClick={reset}>Reset</button>
        </div>
      </form>

      {error && <div className="card" role="alert" style={{ padding: '14px', borderRadius: '12px', color: 'var(--c-danger-fg)', marginBottom: '14px' }}>{error}</div>}

      {s && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '14px' }}>
          <Card testid="tm-card-classes" label="Classes held" value={s.classesHeld.toLocaleString('en-IN')} sub={`${s.notRecorded} not recorded`} />
          <Card testid="tm-card-sc" label="Student-centric" value={`${s.studentCentric.toLocaleString('en-IN')} (${s.studentCentricShare}%)`} sub={`of ${s.recorded} classes with a method`} />
          <Card testid="tm-card-peer" label="Peer teaching sessions" value={s.peerTeachingSessions.toLocaleString('en-IN')} />
          <Card testid="tm-card-evidence" label="Classes with evidence" value={s.withEvidence.toLocaleString('en-IN')} />
        </div>
      )}

      {report && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '14px', marginBottom: '14px' }} className="tm-report-grid">
          <div className="card" style={{ padding: '14px 16px', borderRadius: '12px', minWidth: 0 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700 }}>Classes by method</h3>
            {methodsWithClasses.length === 0 && <p style={{ fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>No classes with a teaching method in this period.</p>}
            <div data-testid="tm-by-method">
              {methodsWithClasses.map((m) => (
                <div key={m.code} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 190px) 1fr 40px', alignItems: 'center', gap: '8px', marginBottom: '6px', fontSize: '12.5px' }}>
                  <span title={m.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                  <span style={{ background: 'var(--bg-subtle, #f1f5f9)', borderRadius: '4px', height: '14px' }}>
                    <span style={{ display: 'block', height: '14px', borderRadius: '4px', width: `${(m.classes / maxClasses) * 100}%`, background: m.isStudentCentric ? '#0F766E' : '#94A3B8' }} />
                  </span>
                  <span style={{ textAlign: 'right', fontWeight: 700 }}>{m.classes}</span>
                </div>
              ))}
            </div>
            {methodsWithClasses.length > 0 && <p style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', margin: '8px 0 0' }}><span style={{ color: '#0F766E', fontWeight: 700 }}>■</span> student-centric · <span style={{ color: 'var(--c-text-muted)', fontWeight: 700 }}>■</span> lecture. A class with two methods counts under both.</p>}
          </div>
          <div className="card" style={{ padding: '14px 16px', borderRadius: '12px', minWidth: 0, overflowX: 'auto' }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700 }}>Planned vs actual (student-centric)</h3>
            {(report.plannedVsActual || []).length === 0 ? <p style={{ fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>No planned methods in lesson plans yet.</p> : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }} data-testid="tm-pva">
                <thead><tr><th style={th}>Subject</th><th style={th}>Method</th><th style={{ ...th, textAlign: 'right' }}>Planned</th><th style={{ ...th, textAlign: 'right' }}>Actual</th></tr></thead>
                <tbody>{report.plannedVsActual.map((r) => (
                  <tr key={`${r.subjectId}-${r.code}`}><td style={td}>{r.subjectCode}</td><td style={td}>{r.methodName}</td><td style={{ ...td, textAlign: 'right' }}>{r.planned}</td><td style={{ ...td, textAlign: 'right', fontWeight: 700, color: r.actual < r.planned ? '#B45309' : 'inherit' }}>{r.actual}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {report && (
        <div className="card" style={{ padding: '14px 16px', borderRadius: '12px', marginBottom: '14px', overflowX: 'auto' }}>
          <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700 }}>By teacher and subject</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse' }} data-testid="tm-by-teacher">
            <thead><tr>
              <th style={{ ...th, cursor: 'pointer' }} onClick={() => sortBy('staffName')}>Teacher{arrow('staffName')}</th>
              <th style={{ ...th, cursor: 'pointer' }} onClick={() => sortBy('subjectCode')}>Subject{arrow('subjectCode')}</th>
              <th style={{ ...th, cursor: 'pointer', textAlign: 'right' }} onClick={() => sortBy('classes')}>Classes{arrow('classes')}</th>
              <th style={{ ...th, cursor: 'pointer', textAlign: 'right' }} onClick={() => sortBy('share')}>Student-centric{arrow('share')}</th>
              {methodColumns.map((m) => <th key={m.code} style={{ ...th, cursor: 'pointer', textAlign: 'right' }} title={m.name} onClick={() => sortBy(`m:${m.code}`)}>{m.code}{arrow(`m:${m.code}`)}</th>)}
            </tr></thead>
            <tbody>
              {teacherRows.length === 0 && <tr><td style={td} colSpan={4 + methodColumns.length}>No classes in this period.</td></tr>}
              {teacherRows.map((r) => (
                <tr key={`${r.staffId}-${r.subjectId}`}>
                  <td style={td}>{r.staffName}</td><td style={td}>{r.subjectCode} <span style={{ color: 'var(--text-muted, #64748b)' }}>{r.subjectName}</span></td>
                  <td style={{ ...td, textAlign: 'right' }}>{r.classes}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{r.studentCentric} ({r.share}%)</td>
                  {methodColumns.map((m) => <td key={m.code} style={{ ...td, textAlign: 'right' }}>{r.methods[m.code] || ''}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card" style={{ padding: '14px 16px', borderRadius: '12px', overflowX: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Classes ({sessions.total.toLocaleString('en-IN')})</h3>
          {focusSessionId && <button type="button" className="btn btn-outline" style={{ padding: '4px 10px' }} onClick={clearFocus}>Showing one class · show all</button>}
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }} data-testid="tm-sessions">
          <thead><tr><th style={th}>Date</th><th style={th}>Period</th><th style={th}>Subject</th><th style={th}>Section</th><th style={th}>Teacher</th><th style={th}>Topic</th><th style={th}>Methods</th><th style={th}>Note</th><th style={th}>Evidence</th></tr></thead>
          <tbody>
            {loading && <tr><td style={td} colSpan={9}>Loading…</td></tr>}
            {!loading && sessions.items.length === 0 && <tr><td style={td} colSpan={9}>No classes match these filters.</td></tr>}
            {!loading && sessions.items.map((r) => (
              <tr key={r.id} style={r.id === focusSessionId ? { background: 'rgba(15,118,110,0.07)' } : undefined}>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>{r.date}</td><td style={td}>{r.periodNumber}</td>
                <td style={td}>{r.subjectCode}</td><td style={td}>{r.section}</td><td style={td}>{r.teacher}</td><td style={td}>{r.topicTaught}</td>
                <td style={td}>{r.methods.length ? r.methods.map((m) => m.name).join(', ') : <span style={{ color: 'var(--text-muted, #64748b)' }}>Not recorded</span>}
                  {r.peerTeachers.length > 0 && <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>Peer teachers: {r.peerTeachers.map((p) => p.name).join(', ')}</div>}</td>
                <td style={{ ...td, maxWidth: '260px' }}>{r.activityNote}</td>
                <td style={td}>{r.evidenceFiles.map((f) => (
                  <button key={f.id} type="button" className="btn btn-link" style={{ padding: 0, display: 'block', fontSize: '12.5px' }} onClick={() => filesService.downloadFile(f.id, f.originalName).catch((err) => notify(errMsg(err, 'Could not open the file.'), 'error'))}>
                    <i className="fa-solid fa-paperclip me-1"></i>{f.originalName}
                  </button>
                ))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', alignItems: 'center', marginTop: '10px', fontSize: '13px' }}>
            <button type="button" className="btn btn-outline" disabled={sessions.page <= 1} onClick={() => loadSessions(applied, sessions.page - 1)}>Previous</button>
            <span>Page {sessions.page} of {totalPages}</span>
            <button type="button" className="btn btn-outline" disabled={sessions.page >= totalPages} onClick={() => loadSessions(applied, sessions.page + 1)}>Next</button>
          </div>
        )}
      </div>
      <p style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '10px' }}>
        <Link to="/unilms/org/academics/teaching_methods">Manage the teaching methods list</Link>
      </p>
    </section>
  );
};

export default TeachingMethodsReport;

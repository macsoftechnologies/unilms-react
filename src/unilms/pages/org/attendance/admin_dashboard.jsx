import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, IndianDateInput } from '../../../components';
import attendanceService from '../../../services/attendance.service';
import academicsService from '../../../services/academics.service';
import studentsService from '../../../services/students.service';

const OrgAttendanceAdminDashboard = () => {
  const [items, setItems] = useState([]);
  const [setupIssue, setSetupIssue] = useState(null);
  const [totalStudentsChecked, setTotalStudentsChecked] = useState(0);
  const [rules, setRules] = useState({ attendanceThresholdPct: 75, condonationMinPct: 65, onDutyCapPct: 10 });
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [allStudents, setAllStudents] = useState([]);

  const [sectionId, setSectionId] = useState('ALL');
  const [subjectId, setSubjectId] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Condone Modal
  const [condoneTarget, setCondoneTarget] = useState(null);
  const [condoneReason, setCondoneReason] = useState('');

  // On-Duty Modal
  const [isOdOpen, setIsOdOpen] = useState(false);
  const [odForm, setOdForm] = useState({
    studentId: '',
    subjectId: '',
    fromDate: new Date().toISOString().split('T')[0],
    toDate: new Date().toISOString().split('T')[0],
    reason: '',
  });

  // Correct Period Modal
  const [isCorrectOpen, setIsCorrectOpen] = useState(false);
  const [periodRows, setPeriodRows] = useState([]);
  const [correctForm, setCorrectForm] = useState({ periodId: '', status: 'PRESENT', reason: '' });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadMeta = useCallback(async () => {
    try {
      const [secRes, subRes, stuRes] = await Promise.allSettled([
        academicsService.getSections(),
        academicsService.getSubjects(),
        studentsService.getStudents(),
      ]);
      if (secRes.status === 'fulfilled') setSections(Array.isArray(secRes.value) ? secRes.value : []);
      if (subRes.status === 'fulfilled') setSubjects(Array.isArray(subRes.value) ? subRes.value : []);
      if (stuRes.status === 'fulfilled') setAllStudents(Array.isArray(stuRes.value) ? stuRes.value : []);
    } catch {}
  }, []);

  const loadShortage = useCallback(async () => {
    setLoading(true);
    try {
      const res = await attendanceService.getShortage({
        ...(sectionId !== 'ALL' ? { sectionId } : {}),
        ...(subjectId !== 'ALL' ? { subjectId } : {}),
      });
      if (res?.rules) setRules(res.rules);
      setSetupIssue(res?.setupIssue || null);
      setTotalStudentsChecked(Number(res?.totalStudentsChecked ?? 0));
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      setItems([]);
      showToast(err?.response?.data?.message || 'Failed to load shortage telemetry.', 'danger');
    } finally {
      setLoading(false);
    }
  }, [sectionId, subjectId]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { loadShortage(); }, [loadShortage]);
  // F08-10: pending recommendations from class teachers / HODs.
  const [condRecs, setCondRecs] = useState([]);
  const loadCondRecs = useCallback(async () => {
    try {
      setCondRecs(await attendanceService.getCondonationRecommendations({ status: 'PENDING' }));
    } catch {
      setCondRecs([]);
    }
  }, []);
  useEffect(() => { loadCondRecs(); }, [loadCondRecs]);
  const recForStudent = (studentId) => condRecs.find((r) => r.studentId === studentId);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        (i.studentName || '').toLowerCase().includes(q) ||
        (i.rollNumber || '').toLowerCase().includes(q) ||
        (i.subjectCode || '').toLowerCase().includes(q) ||
        (i.subjectName || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  const { currentPage, setCurrentPage, pageSize, setPageSize, paginatedItems, totalItems } = useTablePagination(filtered, 10);

  const openCorrectModal = async (studentIdFilter) => {
    setIsCorrectOpen(true);
    try {
      const rows = await attendanceService.getPeriods(studentIdFilter ? { studentId: studentIdFilter } : {});
      const list = Array.isArray(rows) ? rows : [];
      setPeriodRows(list);
      setCorrectForm({ periodId: list[0]?.id || '', status: list[0]?.status || 'PRESENT', reason: '' });
    } catch {
      setPeriodRows([]);
    }
  };

  const handleCorrectSubmit = async (e) => {
    e.preventDefault();
    if (!correctForm.periodId || !correctForm.reason.trim()) return;
    try {
      await attendanceService.correctPeriod(correctForm.periodId, {
        status: correctForm.status,
        reason: correctForm.reason.trim(),
      });
      setIsCorrectOpen(false);
      showToast('Period attendance corrected and audited.');
      await loadShortage();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Correction failed.', 'danger');
    }
  };

  const handleOdSubmit = async (e) => {
    e.preventDefault();
    if (!odForm.studentId || !odForm.reason.trim()) return;
    try {
      const res = await attendanceService.markOnDuty({
        studentIds: [odForm.studentId],
        fromDate: odForm.fromDate,
        toDate: odForm.toDate,
        subjectId: odForm.subjectId || undefined,
        reason: odForm.reason.trim(),
      });
      setIsOdOpen(false);
      showToast(`Marked ON_DUTY on ${res?.updatedCount ?? 0} period record(s).`);
      await loadShortage();
    } catch (err) {
      showToast(err?.response?.data?.message || 'On-duty update failed.', 'danger');
    }
  };

  const handleCondoneSubmit = async (e) => {
    e.preventDefault();
    if (!condoneTarget || !condoneReason.trim()) return;
    try {
      await attendanceService.approveCondonation({
        studentId: condoneTarget.studentId,
        subjectId: condoneTarget.subjectId,
        reason: condoneReason.trim(),
      });
      setCondoneTarget(null);
      setCondoneReason('');
      showToast(`Condonation approved for ${condoneTarget.studentName}.`);
      await loadShortage();
      loadCondRecs();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Condonation rejected.', 'danger');
    }
  };

  const uncondonedCount = items.filter((i) => i.shortage && !i.condoned).length;
  const condonableCount = items.filter((i) => i.condonable).length;
  const condonedCount = items.filter((i) => i.condoned).length;

  return (
    <section className="view-section active">
      {toast && (
        <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 99999, padding: '12px 18px', borderRadius: 10, background: toast.type === 'danger' ? '#DC2626' : '#059669', color: '#fff', fontWeight: 700, fontSize: 13 }}>
          {toast.msg}
        </div>
      )}

      <div className="card" style={{ padding: '20px 24px', borderRadius: 16, border: '1px solid var(--border-color)', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>Attendance shortage</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Single source: Faculty Period Attendance • Checked {totalStudentsChecked} students • Threshold: {rules.attendanceThresholdPct}% • Condonable from {rules.condonationMinPct}% • OD Cap: {rules.onDutyCapPct}%
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={() => openCorrectModal()} style={{ padding: '8px 14px', borderRadius: 8, fontWeight: 700 }}>
            <i className="fa-solid fa-pen-to-square me-1"></i> Correct Period
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setIsOdOpen(true)} style={{ background: '#0284C7', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: 8, fontWeight: 700 }}>
            <i className="fa-solid fa-medal me-1"></i> Mark On-Duty
          </button>
          <Link to="/unilms/org/attendance/report" className="btn btn-outline" style={{ padding: '8px 14px', borderRadius: 8, fontWeight: 700, textDecoration: 'none' }}>
            Detailed Report
          </Link>
        </div>
      </div>

      {setupIssue === 'NO_ACTIVE_ACADEMIC_YEAR' && (
        <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 10, background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1E40AF', fontSize: 13, fontWeight: 600 }}>
          Attendance will appear once the college sets an active academic year.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Uncondoned Shortages</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--c-danger-fg)' }}>{uncondonedCount}</div>
        </div>
        <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Condonable ({rules.condonationMinPct}–{rules.attendanceThresholdPct}%)</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--c-warning-fg)' }}>{condonableCount}</div>
        </div>
        <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Condoned</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--c-success-fg)' }}>{condonedCount}</div>
        </div>
      </div>

      <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)', marginBottom: 18, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-color)' }}>
          <option value="ALL">All Sections</option>
          {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-color)' }}>
          <option value="ALL">All Subjects</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
        </select>
        <input type="text" placeholder="Search roll no, student, subject..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1, minWidth: 200, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-color)' }} />
      </div>

      <div className="card" style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border-color)', overflowX: 'auto' }}>
        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
              <th style={{ padding: 12, fontSize: 12 }}>Roll No</th>
              <th style={{ padding: 12, fontSize: 12 }}>Student</th>
              <th style={{ padding: 12, fontSize: 12 }}>Subject</th>
              <th style={{ padding: 12, fontSize: 12 }}>Held / Present (OD)</th>
              <th style={{ padding: 12, fontSize: 12 }}>%</th>
              <th style={{ padding: 12, fontSize: 12 }}>Status</th>
              <th style={{ padding: 12, fontSize: 12, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <TableSkeletonLoader columns={7} rows={5} />
            ) : paginatedItems.length > 0 ? (
              paginatedItems.map((row) => (
                <tr key={`${row.studentId}-${row.subjectId}`} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: 12, fontFamily: 'monospace', fontWeight: 700 }}>{row.rollNumber}</td>
                  <td style={{ padding: 12 }}>
                    <div style={{ fontWeight: 700 }}>{row.studentName}</div>
                    <div style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>{row.sectionName}</div>
                    {!row.condoned && recForStudent(row.studentId) && (
                      <div title={recForStudent(row.studentId).reason} style={{ marginTop: 4, fontSize: 12, fontWeight: 700, color: 'var(--c-brand)' }}>
                        <i className="fa-solid fa-hand-holding-medical me-1"></i>Recommended by {recForStudent(row.studentId).by}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: 12 }}>{row.subjectCode} {row.subjectName}</td>
                  <td style={{ padding: 12 }}>{row.classesHeld} / {row.present} {row.onDutyCredited > 0 ? `(OD +${row.onDutyCredited})` : ''}</td>
                  <td style={{ padding: 12, fontWeight: 700, color: row.condoned ? '#059669' : '#DC2626' }}>{row.percentage}%</td>
                  <td style={{ padding: 12 }}>
                    {row.condoned ? (
                      <span style={{ background: 'rgba(16,185,129,0.14)', color: 'var(--c-success-fg)', padding: '3px 8px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>Condoned</span>
                    ) : row.condonationLapsed ? (
                      <span style={{ background: 'rgba(220,38,38,0.14)', color: 'var(--c-danger-fg)', padding: '3px 8px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>Condonation lapsed</span>
                    ) : row.condonable ? (
                      <span style={{ background: 'rgba(245,158,11,0.14)', color: 'var(--c-warning-fg)', padding: '3px 8px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>Condonable</span>
                    ) : (
                      <span style={{ background: 'rgba(220,38,38,0.14)', color: 'var(--c-danger-fg)', padding: '3px 8px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>Detained (&lt;{rules.condonationMinPct}%)</span>
                    )}
                  </td>
                  <td style={{ padding: 12, textAlign: 'right', display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                    <button type="button" className="btn btn-outline" onClick={() => openCorrectModal(row.studentId)} style={{ padding: '4px 10px', fontSize: 12, borderRadius: 6 }}>
                      Correct
                    </button>
                    {row.condonable && !row.condoned && (
                      <button type="button" className="btn btn-primary" onClick={() => { setCondoneTarget(row); setCondoneReason(recForStudent(row.studentId) ? `Recommended by ${recForStudent(row.studentId).by}: ${recForStudent(row.studentId).reason}` : ''); }} style={{ background: '#059669', color: '#fff', border: 'none', padding: '4px 10px', fontSize: 12, borderRadius: 6, fontWeight: 700 }}>
                        Condone
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr><td colSpan="7" style={{ textAlign: 'center', padding: 32, color: 'var(--c-text-muted)' }}>No attendance shortages found for the selected filter.</td></tr>
            )}
          </tbody>
        </table>
        <TablePagination currentPage={currentPage} totalItems={totalItems} pageSize={pageSize} onPageChange={setCurrentPage} onPageSizeChange={setPageSize} itemName="shortage records" />
      </div>

      {/* Condone Modal */}
      {condoneTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <form onSubmit={handleCondoneSubmit} style={{ background: 'var(--c-surface)', borderRadius: 14, maxWidth: 460, width: '100%', padding: 24 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700 }}>Approve Attendance Condonation</h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--c-text)' }}>
              {condoneTarget.studentName} ({condoneTarget.rollNumber}) • {condoneTarget.subjectCode} • Current: <strong>{condoneTarget.percentage}%</strong>
            </p>
            <textarea required rows={3} placeholder="Reason / medical or academic justification *" value={condoneReason} onChange={(e) => setCondoneReason(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid var(--border-color)', marginBottom: 14 }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setCondoneTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" style={{ background: '#059669', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 8, fontWeight: 700 }}>Approve Condonation</button>
            </div>
          </form>
        </div>
      )}

      {/* On-Duty Modal */}
      {isOdOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <form onSubmit={handleOdSubmit} style={{ background: 'var(--c-surface)', borderRadius: 14, maxWidth: 480, width: '100%', padding: 24 }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 700 }}>Mark Student On-Duty (OD)</h3>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Student *</label>
              <select required value={odForm.studentId} onChange={(e) => setOdForm({ ...odForm, studentId: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }}>
                <option value="">Select student...</option>
                {allStudents.map((s) => <option key={s.id} value={s.id}>{s.rollNumber} — {s.firstName} {s.lastName}</option>)}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>From Date *</label>
                <IndianDateInput required value={odForm.fromDate} onChange={(val) => setOdForm({ ...odForm, fromDate: val })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>To Date *</label>
                <IndianDateInput required value={odForm.toDate} onChange={(val) => setOdForm({ ...odForm, toDate: val })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
              </div>
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Subject (optional)</label>
              <select value={odForm.subjectId} onChange={(e) => setOdForm({ ...odForm, subjectId: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }}>
                <option value="">All subjects in date range</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Reason (NCC/NSS, Sports, Event) *</label>
              <input type="text" required value={odForm.reason} onChange={(e) => setOdForm({ ...odForm, reason: e.target.value })} placeholder="e.g., Inter-University Hackathon" style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setIsOdOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" style={{ background: '#0284C7', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 8, fontWeight: 700 }}>Apply On-Duty</button>
            </div>
          </form>
        </div>
      )}

      {/* Correct Period Modal */}
      {isCorrectOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <form onSubmit={handleCorrectSubmit} style={{ background: 'var(--c-surface)', borderRadius: 14, maxWidth: 520, width: '100%', padding: 24 }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 700 }}>Correct Period Attendance</h3>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Period Record *</label>
              <select required value={correctForm.periodId} onChange={(e) => setCorrectForm({ ...correctForm, periodId: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }}>
                {periodRows.length === 0 ? <option value="">No period records found</option> : periodRows.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.student?.rollNumber} • {p.session?.subject?.code} P{p.session?.periodNumber} ({String(p.session?.sessionDate || '').split('T')[0]}) — {p.status}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>New Status *</label>
              <select value={correctForm.status} onChange={(e) => setCorrectForm({ ...correctForm, status: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }}>
                <option value="PRESENT">PRESENT</option>
                <option value="ABSENT">ABSENT</option>
                <option value="LATE">LATE</option>
                <option value="ON_LEAVE">ON_LEAVE</option>
                <option value="ON_DUTY">ON_DUTY</option>
              </select>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Correction Reason *</label>
              <input type="text" required value={correctForm.reason} onChange={(e) => setCorrectForm({ ...correctForm, reason: e.target.value })} placeholder="Required audit reason..." style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setIsCorrectOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={!correctForm.periodId} style={{ background: 'var(--c-brand)', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 8, fontWeight: 700 }}>Save Correction</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

export default OrgAttendanceAdminDashboard;

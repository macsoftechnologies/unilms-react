import React, { useState, useEffect, useCallback } from 'react';
import { useConfirmDialog } from '../../../components';
import apiClient from '../../../services/api';
import studentsService from '../../../services/students.service';
import { notify } from '../../../utils/notify';

const formatDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
};

const OrgExaminationsS5Ops = ({ initialTab = 'transcripts', facultyMode = false }) => {
  const { confirm, promptDialog, ConfirmDialog } = useConfirmDialog();
  const [activeTab, setActiveTab] = useState(facultyMode ? 'malpractice' : initialTab);
  const [students, setStudents] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [graceScheduleId, setGraceScheduleId] = useState('');
  const [scheduleMarks, setScheduleMarks] = useState([]);
  const [transcripts, setTranscripts] = useState([]);
  const [selectedTranscript, setSelectedTranscript] = useState(null);
  const [adjustments, setAdjustments] = useState([]);
  const [adjustmentsDenied, setAdjustmentsDenied] = useState(false);
  const [malpractice, setMalpractice] = useState([]);

  const [tForm, setTForm] = useState({ studentId: '', kind: 'CONSOLIDATED', semester: '' });
  const [gForm, setGForm] = useState({ examMarkId: '', marksAdded: 3, reason: '' });
  const [mForm, setMForm] = useState({ studentId: '', scheduleId: '', category: 'COPYING', description: '' });

  const loadAll = useCallback(async () => {
    try {
      let adjDenied = false;
      const [stRes, schRes, trRes, adjRes, malRes] = await Promise.all([
        studentsService.lookupStudents({ limit: 200 }).catch(() => []),
        apiClient.get('/examinations/schedules').catch(() => []),
        facultyMode ? Promise.resolve([]) : apiClient.get('/examinations/transcripts').catch(() => []),
        facultyMode
          ? Promise.resolve([])
          : apiClient.get('/examinations/adjustments').catch((err) => {
              if (err?.response?.status === 403) adjDenied = true;
              return [];
            }),
        apiClient.get('/examinations/malpractice').catch(() => []),
      ]);
      setAdjustmentsDenied(adjDenied);
      setStudents(Array.isArray(stRes) ? stRes : stRes?.data || stRes?.items || []);
      setSchedules(Array.isArray(schRes?.data || schRes) ? schRes?.data || schRes : []);
      setTranscripts(Array.isArray(trRes?.data || trRes) ? trRes?.data || trRes : []);
      setAdjustments(Array.isArray(adjRes?.data || adjRes) ? adjRes?.data || adjRes : []);
      setMalpractice(Array.isArray(malRes?.data || malRes) ? malRes?.data || malRes : []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleIssueTranscript = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.post('/examinations/transcripts', {
        ...tForm,
        semester: tForm.semester ? Number(tForm.semester) : null,
      });
      setSelectedTranscript(res?.data || res);
      notify('Transcript issued.', 'success');
      loadAll();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to issue transcript.', 'error');
    }
  };

  const handleOpenTranscript = async (id) => {
    try {
      const res = await apiClient.get(`/examinations/transcripts/${id}`);
      setSelectedTranscript(res?.data || res);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not load transcript.', 'error');
    }
  };

  const handleRevokeTranscript = async (t) => {
    const reason = await promptDialog({
      title: 'Revoke Transcript',
      message: `Enter mandatory reason for revoking ${t.documentNo}:`,
      placeholder: 'Reason...',
      confirmText: 'Revoke',
      variant: 'danger',
    });
    if (!reason || !reason.trim()) return;
    try {
      await apiClient.patch(`/examinations/transcripts/${t.id}/revoke`, { reason: reason.trim() });
      notify('Transcript revoked.', 'success');
      loadAll();
    } catch (err) {
      notify(err?.response?.data?.message || 'Revoke failed.', 'error');
    }
  };

  const handleApplyGrace = async (e) => {
    e.preventDefault();
    try {
      const graceRes = await apiClient.post('/examinations/adjustments/grace', {
        examMarkId: gForm.examMarkId.trim(),
        marksAdded: Number(gForm.marksAdded),
        reason: gForm.reason.trim(),
      });
      const gr = graceRes?.data || graceRes;
      if (gr && gr.passed === false) {
        notify(`Grace marks applied, but result is still FAIL (${gr.failReason || 'below overall pass %'}).`, 'warning');
      } else {
        notify('Grace marks applied and result recomputed.', 'success');
      }
      setGForm({ examMarkId: '', marksAdded: 3, reason: '' });
      loadAll();
    } catch (err) {
      notify(err?.response?.data?.message || 'Grace mark failed.', 'error');
    }
  };

  const handleReportMalpractice = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/examinations/malpractice', mForm);
      notify('Malpractice case reported.', 'success');
      setMForm({ studentId: '', scheduleId: '', category: 'COPYING', description: '' });
      loadAll();
    } catch (err) {
      notify(err?.response?.data?.message || 'Report failed.', 'error');
    }
  };

  const handleDecideMalpractice = async (row, decision) => {
    const stuLabel = row.student ? `${row.student.rollNumber} — ${row.student.firstName}` : row.studentId;
    const ok = await confirm({
      title: `Confirm Malpractice Decision (${decision.replace(/_/g, ' ')})`,
      message: `Apply "${decision.replace(/_/g, ' ')}" to ${stuLabel}? This updates the official examination record.`,
      confirmText: 'Proceed',
      variant: decision === 'WARNING' ? 'primary' : 'danger',
    });
    if (!ok) return;

    let debarSemesters = null;
    if (decision === 'DEBAR') {
      const semStr = await promptDialog({
        title: 'Debarment Duration',
        message: 'Enter number of semesters to debar the student (1 to 8):',
        placeholder: '1',
        defaultValue: '1',
        required: true,
        confirmText: 'Next',
      });
      if (!semStr) return;
      debarSemesters = Math.max(1, Math.min(8, Number(semStr) || 1));
    }

    const notes = await promptDialog({
      title: 'Committee Notes / Reason',
      message: 'Enter the examination committee notes or reason for this decision:',
      placeholder: 'Committee resolution / reason...',
      required: true,
      confirmText: 'Record Decision',
      variant: decision === 'WARNING' ? 'primary' : 'danger',
    });
    if (!notes || !notes.trim()) return;

    try {
      await apiClient.patch(`/examinations/malpractice/${row.id}/decide`, {
        decision,
        decisionNotes: notes.trim(),
        ...(debarSemesters ? { debarSemesters } : {}),
      });
      notify(`Decision recorded: ${decision}`, 'success');
      loadAll();
    } catch (err) {
      notify(err?.response?.data?.message || 'Decision failed.', 'error');
    }
  };

  return (
    <div style={{ padding: '18px' }}>
      <h2 style={{ margin: '0 0 16px', fontSize: '20px', fontWeight: 700 }}>
        Transcripts and grace marks
      </h2>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
        {[
          { key: 'transcripts', label: 'Transcripts & Memos' },
          { key: 'grace', label: 'Grace & Moderation' },
          { key: 'malpractice', label: 'Malpractice Cases' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            className={`btn ${activeTab === t.key ? 'btn-primary' : 'btn-outline-secondary'}`}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'transcripts' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          <form onSubmit={handleIssueTranscript} style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <select className="form-select" style={{ maxWidth: '280px' }} value={tForm.studentId} onChange={(e) => setTForm({ ...tForm, studentId: e.target.value })} required>
              <option value="">-- Select Student * --</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.rollNumber} — {s.firstName} {s.lastName}</option>)}
            </select>
            <select className="form-select" style={{ maxWidth: '200px' }} value={tForm.kind} onChange={(e) => setTForm({ ...tForm, kind: e.target.value })}>
              <option value="CONSOLIDATED">Consolidated Memo</option>
              <option value="SEMESTER_MEMO">Semester Memo</option>
              <option value="PROVISIONAL">Provisional Certificate</option>
            </select>
            <input type="number" className="form-control" style={{ maxWidth: '140px' }} placeholder="Sem (if memo)" value={tForm.semester} onChange={(e) => setTForm({ ...tForm, semester: e.target.value })} />
            <button type="submit" className="btn btn-primary">Issue Document</button>
          </form>

          {selectedTranscript && (
            <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '2px solid #2563EB' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ margin: 0 }}>{selectedTranscript.snapshotJson?.collegeName} — {selectedTranscript.documentNo}</h4>
                  <div>{selectedTranscript.snapshotJson?.studentName} ({selectedTranscript.snapshotJson?.rollNumber}) &bull; CGPA: <strong>{selectedTranscript.snapshotJson?.cgpa}</strong> &bull; {selectedTranscript.snapshotJson?.classAwarded}</div>
                </div>
                {selectedTranscript.qrDataUri && <img src={selectedTranscript.qrDataUri} alt="Verification QR" style={{ width: '96px', height: '96px' }} />}
              </div>
              <div className="mt-2">
                <button type="button" className="btn btn-sm btn-outline-primary me-2" onClick={() => window.print()}>Print Memo</button>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setSelectedTranscript(null)}>Close</button>
              </div>
            </div>
          )}

          <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', overflowX: 'auto', maxWidth: '100%' }}>
            <table className="table table-sm" style={{ fontSize: '13px' }}>
              <thead>
                <tr><th>Document #</th><th>Kind</th><th>Student</th><th>Issued</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {transcripts.map((t) => (
                  <tr key={t.id}>
                    <td><code>{t.documentNo}</code></td>
                    <td>{t.kind}</td>
                    <td>{t.student ? `${t.student.rollNumber} — ${t.student.firstName}` : t.studentId}</td>
                    <td>{formatDate(t.issuedAt)}</td>
                    <td><span className={`badge ${t.status === 'ACTIVE' ? 'bg-success' : 'bg-danger'}`}>{t.status}</span></td>
                    <td>
                      <button type="button" className="btn btn-sm btn-outline-primary me-2" onClick={() => handleOpenTranscript(t.id)}>View / Print</button>
                      {t.status === 'ACTIVE' && <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleRevokeTranscript(t)}>Revoke</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'grace' && (
        adjustmentsDenied ? (
          <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: '#991B1B', padding: '20px', borderRadius: '12px', fontWeight: 600 }}>
            <i className="fa-solid fa-lock me-2"></i>
            Access denied: Grace Marks &amp; Moderation requires Controller of Examinations (`exam_ratify`) permission.
          </div>
        ) : (
        <div style={{ display: 'grid', gap: '20px' }}>
          <form onSubmit={handleApplyGrace} style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <select
              className="form-select"
              style={{ maxWidth: '260px' }}
              value={graceScheduleId}
              onChange={async (e) => {
                const sid = e.target.value;
                setGraceScheduleId(sid);
                setGForm((prev) => ({ ...prev, examMarkId: '' }));
                if (!sid) { setScheduleMarks([]); return; }
                try {
                  const res = await apiClient.get(`/examinations/schedules/${sid}/marks`);
                  const list = Array.isArray(res?.data || res) ? (res?.data || res) : [];
                  setScheduleMarks(list);
                } catch { setScheduleMarks([]); }
              }}
            >
              <option value="">-- Pick Exam Subject Slot --</option>
              {schedules.map((sch) => (
                <option key={sch.id} value={sch.id}>
                  {sch.subject?.code || ''} — {sch.subject?.name || 'Subject'} ({sch.exam?.title || ''})
                </option>
              ))}
            </select>
            <select
              className="form-select"
              style={{ maxWidth: '260px' }}
              value={gForm.examMarkId}
              onChange={(e) => setGForm({ ...gForm, examMarkId: e.target.value })}
              required
            >
              <option value="">-- Pick Student Mark * --</option>
              {scheduleMarks.map((mk) => (
                <option key={mk.id} value={mk.id}>
                  {mk.student?.rollNumber || mk.studentId} — {mk.student?.firstName || ''} ({mk.marksObtained}/{mk.maxMarks})
                </option>
              ))}
            </select>
            <input type="number" step="0.5" min="0.5" className="form-control" style={{ maxWidth: '140px' }} placeholder="Grace Marks" value={gForm.marksAdded} onChange={(e) => setGForm({ ...gForm, marksAdded: e.target.value })} required />
            <input type="text" className="form-control" style={{ flex: 1 }} placeholder="Reason *" value={gForm.reason} onChange={(e) => setGForm({ ...gForm, reason: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Apply Grace</button>
          </form>
          <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', overflowX: 'auto', maxWidth: '100%' }}>
            <table className="table table-sm" style={{ fontSize: '13px' }}>
              <thead><tr><th>Kind</th><th>Marks Added</th><th>Reason</th><th>Date</th></tr></thead>
              <tbody>
                {adjustments.map((a) => (
                  <tr key={a.id}><td>{a.kind}</td><td>{a.marksAdded}</td><td>{a.reason}</td><td>{formatDate(a.approvedAt)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        )
      )}

      {activeTab === 'malpractice' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          <form onSubmit={handleReportMalpractice} style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', maxWidth: '100%' }}>
            <select className="form-select" style={{ width: '100%', maxWidth: '100%' }} value={mForm.studentId} onChange={(e) => setMForm({ ...mForm, studentId: e.target.value })} required>
              <option value="">-- Student * --</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.rollNumber} — {s.firstName}</option>)}
            </select>
            <select className="form-select" style={{ width: '100%', maxWidth: '100%' }} value={mForm.scheduleId} onChange={(e) => setMForm({ ...mForm, scheduleId: e.target.value })} required>
              <option value="">-- Exam Subject Slot * --</option>
              {schedules.map((sch) => (
                <option key={sch.id} value={sch.id}>
                  {sch.subject?.code || ''} — {sch.subject?.name || 'Subject'} ({formatDate(sch.date)})
                </option>
              ))}
            </select>
            <select className="form-select" style={{ width: '100%', maxWidth: '100%' }} value={mForm.category} onChange={(e) => setMForm({ ...mForm, category: e.target.value })}>
              <option value="COPYING">Copying</option>
              <option value="IMPERSONATION">Impersonation</option>
              <option value="DEVICE">Electronic Device</option>
              <option value="MISCONDUCT">Misconduct</option>
              <option value="OTHER">Other</option>
            </select>
            <input type="text" className="form-control" placeholder="Description *" value={mForm.description} onChange={(e) => setMForm({ ...mForm, description: e.target.value })} required />
            <button type="submit" className="btn btn-danger">Report Case</button>
          </form>

          <div style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', overflowX: 'auto', maxWidth: '100%' }}>
            <table className="table table-sm" style={{ fontSize: '13px' }}>
              <thead><tr><th>Student</th><th>Subject</th><th>Category</th><th>Status</th><th>Decision</th><th>Actions</th></tr></thead>
              <tbody>
                {malpractice.map((m) => (
                  <tr key={m.id}>
                    <td>{m.student ? `${m.student.rollNumber} — ${m.student.firstName}` : m.studentId}</td>
                    <td>{m.schedule?.subject?.code || m.scheduleId}</td>
                    <td>{m.category}</td>
                    <td><span className="badge bg-warning text-dark">{m.status}</span></td>
                    <td>{m.decision || 'Pending'}</td>
                    <td>
                      {!facultyMode && m.status !== 'DECIDED' && (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDecideMalpractice(m, 'CANCEL_SUBJECT')}>Cancel Subject</button>
                          <button type="button" className="btn btn-sm btn-warning" onClick={() => handleDecideMalpractice(m, 'DEBAR')}>Debar</button>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => handleDecideMalpractice(m, 'WARNING')}>Warning</button>
                        </div>
                      )}
                      {m.status === 'DECIDED' && m.debarSemesters && (
                        <span className="small text-danger fw-semibold">Debarred ({m.debarSemesters} sem)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog />
    </div>
  );
};

export default OrgExaminationsS5Ops;

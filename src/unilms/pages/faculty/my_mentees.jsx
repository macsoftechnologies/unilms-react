import React, { useState, useEffect, useCallback } from 'react';
import { TableSkeletonLoader, IndianDateInput } from '../../components';
import { mentoringService } from '../../services/mentoring.service';
import { formatDate } from '../../utils/date';

const CONCERN_OPTIONS = [
  { id: 'ACADEMIC', label: 'Academic' },
  { id: 'ATTENDANCE', label: 'Attendance' },
  { id: 'PERSONAL', label: 'Personal' },
  { id: 'CAREER', label: 'Career' },
  { id: 'FEES', label: 'Fees' },
];

const FacultyMyMentees = () => {
  const [mentees, setMentees] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [summary, setSummary] = useState({ total: 0, atRisk: 0, meetingsLogged: 0 });
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'at-risk' | 'meetings'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Meeting modal state
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [meetingForm, setMeetingForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    mode: 'ONE_TO_ONE',
    studentIds: [],
    concerns: [],
    notes: '',
    followUpOn: '',
    confidential: false,
  });
  const [savingMeeting, setSavingMeeting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [menteesRes, meetingsRes] = await Promise.all([
        mentoringService.getMyMentees(),
        mentoringService.getMeetings(),
      ]);
      setMentees(menteesRes?.items || []);
      setSummary(menteesRes?.summary || { total: 0, atRisk: 0, meetingsLogged: 0 });
      setMeetings(meetingsRes?.items || []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load mentoring data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openLogMeeting = (preselectedStudentIds = []) => {
    const mode = preselectedStudentIds.length > 1 ? 'GROUP' : 'ONE_TO_ONE';
    setMeetingForm({
      date: new Date().toISOString().slice(0, 10),
      mode,
      studentIds: preselectedStudentIds,
      concerns: [],
      notes: '',
      followUpOn: '',
      confidential: false,
    });
    setShowMeetingModal(true);
  };

  const toggleStudentInForm = (sid) => {
    setMeetingForm((prev) => {
      const exists = prev.studentIds.includes(sid);
      const nextIds = exists ? prev.studentIds.filter((id) => id !== sid) : [...prev.studentIds, sid];
      return {
        ...prev,
        studentIds: nextIds,
        mode: nextIds.length > 1 ? 'GROUP' : prev.mode,
      };
    });
  };

  const toggleConcern = (cid) => {
    setMeetingForm((prev) => ({
      ...prev,
      concerns: prev.concerns.includes(cid)
        ? prev.concerns.filter((c) => c !== cid)
        : [...prev.concerns, cid],
    }));
  };

  const handleSaveMeeting = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (meetingForm.studentIds.length === 0) {
      setError('Select at least one mentee for the meeting.');
      return;
    }
    if (!meetingForm.notes.trim()) {
      setError('Enter meeting notes.');
      return;
    }

    setSavingMeeting(true);
    try {
      await mentoringService.createMeeting({
        ...meetingForm,
        followUpOn: meetingForm.followUpOn || undefined,
      });
      setSuccess('Mentoring session logged successfully.');
      setShowMeetingModal(false);
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to log mentoring session.');
    } finally {
      setSavingMeeting(false);
    }
  };

  const handleDeleteMeeting = async (id) => {
    if (!window.confirm('Delete this mentoring meeting log?')) return;
    setError('');
    setSuccess('');
    try {
      await mentoringService.deleteMeeting(id);
      setSuccess('Meeting log removed.');
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to delete meeting log.');
    }
  };

  const visibleMentees = activeTab === 'at-risk' ? mentees.filter((m) => m.isAtRisk) : mentees;

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">My Mentees</h4>
          <p className="text-muted mb-0">Track mentee attendance, backlogs, fee status, and log 1:1 or group mentoring sessions.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={mentees.length === 0}
          onClick={() => openLogMeeting(mentees.length === 1 ? [mentees[0].studentId] : [])}
        >
          <i className="fa-solid fa-comments me-2"></i> Log Meeting
        </button>
      </div>

      {error && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center mb-3">
          <span>{error}</span>
          <button type="button" className="btn-close" onClick={() => setError('')}></button>
        </div>
      )}
      {success && (
        <div className="alert alert-success d-flex justify-content-between align-items-center mb-3">
          <span>{success}</span>
          <button type="button" className="btn-close" onClick={() => setSuccess('')}></button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="card border-0 shadow-sm p-3">
            <div className="text-muted small fw-semibold text-uppercase">Assigned Mentees</div>
            <div className="fs-3 fw-bold mt-1">{summary.total}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card border-0 shadow-sm p-3">
            <div className="text-muted small fw-semibold text-uppercase">At-Risk Mentees</div>
            <div className="fs-3 fw-bold text-danger mt-1">{summary.atRisk}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card border-0 shadow-sm p-3">
            <div className="text-muted small fw-semibold text-uppercase">Meetings Logged</div>
            <div className="fs-3 fw-bold text-primary mt-1">{summary.meetingsLogged}</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <ul className="nav nav-pills mb-3 gap-2">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'all' ? 'active' : 'bg-white border'}`}
            onClick={() => setActiveTab('all')}
          >
            All Mentees ({mentees.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'at-risk' ? 'active' : 'bg-white border'}`}
            onClick={() => setActiveTab('at-risk')}
          >
            At-Risk ({summary.atRisk})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'meetings' ? 'active' : 'bg-white border'}`}
            onClick={() => setActiveTab('meetings')}
          >
            Meeting History ({meetings.length})
          </button>
        </li>
      </ul>

      {activeTab !== 'meetings' ? (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Student</th>
                  <th>Attendance</th>
                  <th>Backlogs</th>
                  <th>Fee Due</th>
                  <th>Latest Marks</th>
                  <th>Last Meeting</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={7} rows={5} />
                ) : visibleMentees.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-muted">
                      {activeTab === 'at-risk'
                        ? 'No at-risk mentees right now.'
                        : 'No mentees assigned to you yet.'}
                    </td>
                  </tr>
                ) : (
                  visibleMentees.map((m) => (
                    <tr key={m.studentId}>
                      <td>
                        <div className="fw-semibold">
                          {m.name} <span className="text-muted small">({m.rollNumber})</span>
                        </div>
                        <div className="small text-muted">
                          {m.cohort?.name || '—'}{m.section?.name ? ` (${m.section.name})` : ''} &bull; Sem {m.semester}
                        </div>
                        {m.isAtRisk && (
                          <div className="mt-1 d-flex flex-wrap gap-1">
                            {(m.riskReasons || []).map((reason, idx) => (
                              <span key={idx} className="badge bg-danger-subtle text-danger">
                                {reason}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        {m.attendancePct === null ? (
                          <span className="text-muted small">No classes</span>
                        ) : (
                          <span
                            className={`fw-bold ${
                              m.attendancePct < (m.attendanceThresholdPct || 75)
                                ? 'text-danger'
                                : 'text-success'
                            }`}
                          >
                            {m.attendancePct}%
                          </span>
                        )}
                      </td>
                      <td>
                        {m.backlogsCount > 0 ? (
                          <span className="badge bg-danger-subtle text-danger">{m.backlogsCount} Pending</span>
                        ) : (
                          <span className="badge bg-success-subtle text-success">0</span>
                        )}
                      </td>
                      <td>
                        {m.feeDue > 0 ? (
                          <span className="text-warning fw-semibold">₹{Number(m.feeDue).toLocaleString('en-IN')}</span>
                        ) : (
                          <span className="text-success small fw-semibold">Cleared</span>
                        )}
                      </td>
                      <td>
                        {m.latestMarks && m.latestMarks.length > 0 ? (
                          <div className="small">
                            {m.latestMarks.slice(0, 2).map((mk) => (
                              <div key={mk.id}>
                                <span className="fw-semibold">{mk.subjectCode || mk.subjectName}:</span>{' '}
                                {mk.marksObtained}/{mk.maxMarks}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted small">No marks yet</span>
                        )}
                      </td>
                      <td className="small">
                        {m.lastMeetingDate ? formatDate(m.lastMeetingDate) : <span className="text-muted">Never</span>}
                        {m.nextFollowUpOn && (
                          <div className="text-primary small">Follow-up: {formatDate(m.nextFollowUpOn)}</div>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => openLogMeeting([m.studentId])}
                        >
                          <i className="fa-solid fa-plus me-1"></i> Log 1:1
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Date</th>
                  <th>Mode</th>
                  <th>Mentees</th>
                  <th>Concerns &amp; Notes</th>
                  <th>Follow-Up</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {meetings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      No mentoring sessions logged yet.
                    </td>
                  </tr>
                ) : (
                  meetings.map((mtg) => (
                    <tr key={mtg.id}>
                      <td className="fw-semibold">{formatDate(mtg.date)}</td>
                      <td>
                        <span className="badge bg-info-subtle text-info">
                          {mtg.mode === 'GROUP' ? 'Group' : '1-on-1'}
                        </span>
                        {mtg.confidential && (
                          <div className="mt-1">
                            <span className="badge bg-dark-subtle text-dark">Confidential</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="small">
                          {(mtg.students || []).map((st) => (
                            <div key={st.id}>
                              {st.name} <span className="text-muted">({st.rollNumber})</span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td style={{ maxWidth: '360px' }}>
                        {mtg.concerns && mtg.concerns.length > 0 && (
                          <div className="d-flex flex-wrap gap-1 mb-1">
                            {mtg.concerns.map((c) => (
                              <span key={c} className="badge bg-warning-subtle text-warning">{c}</span>
                            ))}
                          </div>
                        )}
                        <div className="small">{mtg.notes}</div>
                      </td>
                      <td className="small">
                        {mtg.followUpOn ? formatDate(mtg.followUpOn) : '—'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDeleteMeeting(mtg.id)}
                          title="Delete log"
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Log Meeting Modal */}
      {showMeetingModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <form className="modal-content" onSubmit={handleSaveMeeting}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Log Mentoring Session</h5>
                <button type="button" className="btn-close" onClick={() => setShowMeetingModal(false)}></button>
              </div>
              <div className="modal-body">
                <div className="row g-3 mb-3">
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Meeting Date *</label>
                    <IndianDateInput
                      value={meetingForm.date}
                      onChange={(val) => setMeetingForm((p) => ({ ...p, date: val }))}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Mode</label>
                    <select
                      className="form-select"
                      value={meetingForm.mode}
                      onChange={(e) => setMeetingForm((p) => ({ ...p, mode: e.target.value }))}
                    >
                      <option value="ONE_TO_ONE">1-on-1 Session</option>
                      <option value="GROUP">Group Session</option>
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Follow-Up Date</label>
                    <IndianDateInput
                      value={meetingForm.followUpOn}
                      onChange={(val) => setMeetingForm((p) => ({ ...p, followUpOn: val }))}
                    />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold">
                    Select Mentees * ({meetingForm.studentIds.length} selected)
                  </label>
                  <div className="border rounded p-2" style={{ maxHeight: '160px', overflowY: 'auto' }}>
                    {mentees.map((m) => (
                      <label
                        key={m.studentId}
                        className="d-flex align-items-center gap-2 p-1 rounded"
                        style={{ cursor: 'pointer' }}
                      >
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={meetingForm.studentIds.includes(m.studentId)}
                          onChange={() => toggleStudentInForm(m.studentId)}
                        />
                        <span className="fw-semibold">{m.name}</span>
                        <span className="small text-muted">({m.rollNumber})</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold">Concerns Discussed</label>
                  <div className="d-flex flex-wrap gap-2">
                    {CONCERN_OPTIONS.map((c) => {
                      const active = meetingForm.concerns.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`btn btn-sm ${active ? 'btn-warning' : 'btn-outline-secondary'}`}
                          onClick={() => toggleConcern(c.id)}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold">Discussion Notes &amp; Action Items *</label>
                  <textarea
                    rows={4}
                    className="form-control"
                    placeholder="Record key points, student concerns, and agreed next steps..."
                    value={meetingForm.notes}
                    onChange={(e) => setMeetingForm((p) => ({ ...p, notes: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-check">
                  <input
                    id="confidentialCheck"
                    type="checkbox"
                    className="form-check-input"
                    checked={meetingForm.confidential}
                    onChange={(e) => setMeetingForm((p) => ({ ...p, confidential: e.target.checked }))}
                  />
                  <label htmlFor="confidentialCheck" className="form-check-label fw-semibold">
                    Mark as confidential (only visible to you and campus admin)
                  </label>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setShowMeetingModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingMeeting}>
                  {savingMeeting ? 'Saving...' : 'Save Meeting Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FacultyMyMentees;

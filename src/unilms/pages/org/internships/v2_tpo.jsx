import React, { useEffect, useState, useCallback } from 'react';
import { internshipV2Service } from '../../../services/internshipV2.service';
import placementsService from '../../../services/placements.service';
import { IndianDateInput, useConfirmDialog } from '../../../components';
import { formatDate } from '../../../utils/date';
import { appUrl } from '../../../utils/appUrl';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

const getAuthHeaders = () => {
  const token = localStorage.getItem('unilms_token') || localStorage.getItem('token');
  const tenantCode = localStorage.getItem('unilms_tenant_code') || localStorage.getItem('tenantCode') || '';
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(tenantCode ? { 'X-Tenant-Code': tenantCode } : {}),
  };
};

const postingWeeks = (p) => {
  if (!p?.startDate || !p?.endDate) return null;
  const days = (new Date(p.endDate) - new Date(p.startDate)) / 86400000;
  return Number.isFinite(days) && days > 0 ? Math.max(1, Math.round(days / 7)) : null;
};

const EMPTY_POSTING = {
  title: '',
  companyName: '',
  mode: 'Onsite',
  location: '',
  stipend: '',
  totalSeats: 5,
  applicationDeadline: '',
  startDate: '',
  endDate: '',
  minCgpa: '',
  maxBacklogs: '',
  allowedPrograms: '',
  eligibleYear: '',
  allowCompanyTasks: true,
  description: '',
};

const EMPTY_MILESTONE = () => ({
  title: '',
  description: '',
  isMidpointGate: false,
  dueDayOffset: 14,
  weight: 25,
  tasks: [{ title: '', description: '', expectedOutput: '', estimatedHours: 4, submissionType: 'FILE', dueDayOffset: 7, weight: 10 }],
});

export default function OrgInternshipsV2Tpo() {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [tab, setTab] = useState('postings');
  const [banner, setBanner] = useState(null);
  const [loading, setLoading] = useState(false);

  const [postings, setPostings] = useState([]);
  const [applications, setApplications] = useState([]);
  const [auditQueue, setAuditQueue] = useState([]);
  const [staffList, setStaffList] = useState([]);

  // Filters
  const [appFilterPosting, setAppFilterPosting] = useState('');
  const [appFilterStatus, setAppFilterStatus] = useState('');
  const [appSearch, setAppSearch] = useState('');

  // Modals
  const [postingModal, setPostingModal] = useState(null); // null or { id?, ...fields }
  const [roadmapModal, setRoadmapModal] = useState(null); // { posting, milestones }
  const [progressModal, setProgressModal] = useState(null); // { posting, rows }
  const [offerModal, setOfferModal] = useState(null); // { app, mentorStaffId, validDays }
  const [reasonModal, setReasonModal] = useState(null); // { title, actionLabel, onConfirm }
  const [reasonText, setReasonText] = useState('');
  const [supModal, setSupModal] = useState(null); // { app, name, email, phone, designation, createdLink }

  // Grading settings
  const [grading, setGrading] = useState({
    weights: {
      rubric: 30,
      supervisorFinal: 20,
      taskScores: 10,
      viva: 20,
      report: 20,
    },
    passingScore: 50,
  });

  const notify = (type, text) => setBanner({ type, text });

  const loadPostings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await internshipV2Service.listPostings();
      const rows = Array.isArray(res) ? res : res?.data || [];
      setPostings(rows);
    } catch (e) {
      notify('error', e.message || 'Failed to load postings');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await internshipV2Service.listApplications({
        postingId: appFilterPosting || undefined,
        status: appFilterStatus || undefined,
        search: appSearch || undefined,
      });
      const rows = Array.isArray(res) ? res : res?.data || [];
      setApplications(rows);
    } catch (e) {
      notify('error', e.message || 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  }, [appFilterPosting, appFilterStatus, appSearch]);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await internshipV2Service.getAuditQueue();
      setAuditQueue(Array.isArray(res) ? res : res?.data || []);
    } catch (e) {
      notify('error', e.message || 'Failed to load audit queue');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadGrading = useCallback(async () => {
    try {
      const res = await internshipV2Service.getGradingSettings();
      if (res && typeof res === 'object') {
        setGrading((prev) => ({
          ...prev,
          ...res,
          weights: { ...prev.weights, ...(res.weights || {}) },
        }));
      }
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    loadPostings();
    loadGrading();
    placementsService.getInternshipMentors().then((res) => {
      const list = Array.isArray(res) ? res : res?.data || [];
      setStaffList(list.map((s) => ({
        id: s.id,
        name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.email,
        dept: s.department?.code || '',
      })));
    }).catch(() => {});
  }, [loadPostings, loadGrading]);

  useEffect(() => {
    if (tab === 'applications') loadApplications();
    if (tab === 'audit') loadAudit();
  }, [tab, loadApplications, loadAudit]);

  const openPostingForm = (p = null) => {
    if (!p) {
      setPostingModal({ ...EMPTY_POSTING });
    } else {
      setPostingModal({
        id: p.id,
        title: p.roleTitle || p.title || '',
        companyName: p.companyName || '',
        mode: p.workMode || p.mode || 'Onsite',
        location: p.location || '',
        stipend: p.stipendAmount ?? p.stipend ?? '',
        totalSeats: p.totalSeats ?? 5,
        applicationDeadline: p.applicationDeadline ? String(p.applicationDeadline).slice(0, 10) : '',
        startDate: p.startDate ? String(p.startDate).slice(0, 10) : '',
        endDate: p.endDate ? String(p.endDate).slice(0, 10) : '',
        minCgpa: p.minCgpa ?? '',
        maxBacklogs: p.maxBacklogs ?? '',
        allowedPrograms: Array.isArray(p.eligibleProgramsJson) ? p.eligibleProgramsJson.join(', ') : '',
        eligibleYear: p.eligibleYear ?? '',
        allowCompanyTasks: p.allowCompanyTasks !== false,
        description: p.description || '',
      });
    }
  };

  const savePosting = async (e) => {
    e.preventDefault();
    try {
      if (postingModal.startDate && postingModal.endDate && postingModal.endDate < postingModal.startDate) {
        notify('error', 'End date cannot be before the start date.');
        return;
      }
      // Field names must match the server (roleTitle / workMode / stipendAmount ...)
      const payload = {
        roleTitle: postingModal.title.trim(),
        companyName: postingModal.companyName.trim(),
        workMode: postingModal.mode,
        location: postingModal.location || null,
        stipendAmount: postingModal.stipend !== '' ? Number(postingModal.stipend) || 0 : 0,
        totalSeats: Math.max(1, Number(postingModal.totalSeats) || 1),
        applicationDeadline: postingModal.applicationDeadline || null,
        startDate: postingModal.startDate || null,
        endDate: postingModal.endDate || null,
        minCgpa: postingModal.minCgpa !== '' ? Number(postingModal.minCgpa) : null,
        maxBacklogs: postingModal.maxBacklogs !== '' ? Number(postingModal.maxBacklogs) : 0,
        eligibleProgramsJson: postingModal.allowedPrograms
          ? postingModal.allowedPrograms.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        eligibleYear: postingModal.eligibleYear !== '' ? Number(postingModal.eligibleYear) : null,
        allowCompanyTasks: Boolean(postingModal.allowCompanyTasks),
        description: postingModal.description || null,
      };
      if (postingModal.id) {
        await internshipV2Service.updatePosting(postingModal.id, payload);
        notify('success', 'Posting updated.');
      } else {
        await internshipV2Service.createPosting(payload);
        notify('success', 'Posting created.');
      }
      setPostingModal(null);
      loadPostings();
    } catch (err) {
      notify('error', err.message || 'Failed to save posting');
    }
  };

  const openRoadmap = async (p) => {
    try {
      const res = await internshipV2Service.getRoadmap(p.id);
      const ms = Array.isArray(res?.milestones) ? res.milestones : (Array.isArray(res) ? res : []);
      setRoadmapModal({
        posting: p,
        milestones: ms.length ? ms.map((m) => ({
          id: m.id,
          title: m.title || '',
          description: m.description || '',
          isMidpointGate: Boolean(m.isMidpointGate),
          dueDayOffset: m.dueDayOffset ?? 14,
          weight: m.weight ?? 25,
          tasks: Array.isArray(m.tasks) && m.tasks.length
            ? m.tasks.map((t) => ({
                id: t.id,
                title: t.title || '',
                description: t.description || '',
                expectedOutput: t.expectedOutput || '',
                estimatedHours: t.estimatedHours ?? 4,
                submissionType: t.submissionType || 'FILE',
                dueDayOffset: t.dueDayOffset ?? 7,
                weight: t.weight ?? 10,
              }))
            : [{ title: '', description: '', expectedOutput: '', estimatedHours: 4, submissionType: 'FILE', dueDayOffset: 7, weight: 10 }],
        })) : [EMPTY_MILESTONE()],
      });
    } catch (err) {
      notify('error', err.message || 'Failed to load roadmap');
    }
  };

  const saveRoadmap = async () => {
    try {
      const cleaned = roadmapModal.milestones.map((m, idx) => ({
        id: m.id,
        title: m.title || `Milestone ${idx + 1}`,
        description: m.description || '',
        isMidpointGate: Boolean(m.isMidpointGate),
        dueDayOffset: m.dueDayOffset !== '' && m.dueDayOffset !== null && m.dueDayOffset !== undefined ? Number(m.dueDayOffset) : null,
        weight: Number(m.weight ?? 25),
        tasks: (m.tasks || []).filter((t) => t.title.trim()).map((t) => ({
          id: t.id,
          title: t.title.trim(),
          description: t.description || '',
          expectedOutput: t.expectedOutput || '',
          estimatedHours: Number(t.estimatedHours) || 4,
          submissionType: t.submissionType || 'FILE',
          dueDayOffset: t.dueDayOffset !== '' && t.dueDayOffset !== null && t.dueDayOffset !== undefined ? Number(t.dueDayOffset) : null,
          weight: Number(t.weight ?? 10),
        })),
      }));
      const res = await internshipV2Service.saveRoadmap(roadmapModal.posting.id, { milestones: cleaned });
      if (res?.keptItems?.length) {
        const listText = res.keptItems.map((k) => `${k.title} (${k.reason})`).join('; ');
        notify('error', `Roadmap saved, but ${res.keptItems.length} item(s) could not be deleted: ${listText}`);
      } else {
        notify('success', 'Roadmap saved.');
      }
      setRoadmapModal(null);
      loadPostings();
    } catch (err) {
      notify('error', err.message || 'Failed to save roadmap');
    }
  };

  const openProgress = async (p) => {
    try {
      const res = await internshipV2Service.getPostingProgress(p.id);
      setProgressModal({ posting: p, rows: Array.isArray(res) ? res : res?.students || res?.data || [] });
    } catch (err) {
      notify('error', err.message || 'Failed to load progress');
    }
  };

  const downloadAuthFile = async (url, filename) => {
    try {
      const res = await fetch(url, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(objUrl);
    } catch (err) {
      notify('error', err.message || 'Download failed');
    }
  };

  return (
    <div style={{ padding: '20px' }}>
      <ConfirmDialog />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0 }}>Internships</h2>
          <div style={{ color: 'var(--c-text-muted)', fontSize: '13px' }}>Postings, Roadmaps, Offers, Supervisor Tokens, Audit & Verified Certificates</div>
        </div>
        {tab === 'postings' && (
          <button type="button" className="btn btn-primary" onClick={() => openPostingForm(null)}>
            + New Posting
          </button>
        )}
      </div>

      {banner && (
        <div className={`alert ${banner.type === 'error' ? 'alert-danger' : 'alert-success'}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{banner.text}</span>
          <button type="button" className="btn btn-sm btn-link" onClick={() => setBanner(null)}>Dismiss</button>
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--c-border)', marginBottom: '16px', flexWrap: 'wrap' }}>
        {[
          { key: 'postings', label: 'Postings & Roadmaps' },
          { key: 'applications', label: 'Applications & Offers' },
          { key: 'audit', label: 'TPO Audit & Certificates' },
          { key: 'grading', label: 'Grading Weights' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`btn btn-sm ${tab === t.key ? 'btn-primary' : 'btn-outline-secondary'}`}
            style={{ marginBottom: '8px' }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* POSTINGS TAB */}
      {tab === 'postings' && (
        <div className="card" style={{ padding: '16px' }}>
          {loading && <div>Loading postings...</div>}
          {!loading && postings.length === 0 && <div style={{ color: 'var(--c-text-muted)' }}>No internship postings yet.</div>}
          {postings.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Title / Company</th>
                    <th>Mode & Location</th>
                    <th>Duration</th>
                    <th>Deadline</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {postings.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.roleTitle || p.title}</div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{p.companyName}</div>
                      </td>
                      <td>{p.workMode || p.mode || 'Onsite'}{p.location ? ` · ${p.location}` : ''}</td>
                      <td>{postingWeeks(p) ? `${postingWeeks(p)} wks` : '-'}</td>
                      <td>{p.applicationDeadline ? formatDate(p.applicationDeadline) : '-'}</td>
                      <td><span className="badge bg-secondary">{p.status || 'Draft'}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openPostingForm(p)}>Edit</button>
                          <button type="button" className="btn btn-sm btn-outline-info" onClick={() => openRoadmap(p)}>Roadmap</button>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openProgress(p)}>Tracker</button>
                          {p.status !== 'Published' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={async () => {
                                await internshipV2Service.publishPosting(p.id);
                                notify('success', 'Posting published.');
                                loadPostings();
                              }}
                            >
                              Publish
                            </button>
                          )}
                          {p.status === 'Published' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-warning"
                              onClick={async () => {
                                const ok = await confirm({ title: 'Close Posting?', message: `Close "${p.roleTitle || p.title}" to new applications?` });
                                if (!ok) return;
                                await internshipV2Service.closePosting(p.id);
                                notify('success', 'Posting closed.');
                                loadPostings();
                              }}
                            >
                              Close
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={async () => {
                              const ok = await confirm({ title: 'Delete Posting?', message: `Delete "${p.roleTitle || p.title}"? This cannot be undone.` });
                              if (!ok) return;
                              try {
                                await internshipV2Service.deletePosting(p.id);
                                notify('success', 'Posting deleted.');
                                loadPostings();
                              } catch (err) {
                                notify('error', err.message || 'Delete failed');
                              }
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* APPLICATIONS TAB */}
      {tab === 'applications' && (
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="form-select" style={{ maxWidth: '240px' }} value={appFilterPosting} onChange={(e) => setAppFilterPosting(e.target.value)}>
              <option value="">All Postings</option>
              {postings.map((p) => <option key={p.id} value={p.id}>{p.roleTitle || p.title} ({p.companyName})</option>)}
            </select>
            <select className="form-select" style={{ maxWidth: '180px' }} value={appFilterStatus} onChange={(e) => setAppFilterStatus(e.target.value)}>
              <option value="">All Statuses</option>
              {['Applied', 'Shortlisted', 'Offered', 'In progress', 'Audit pending', 'Completed', 'Certificate issued', 'Rejected', 'Withdrawn'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              className="form-control"
              style={{ maxWidth: '220px' }}
              placeholder="Search student / roll no..."
              value={appSearch}
              onChange={(e) => setAppSearch(e.target.value)}
            />
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={loadApplications}>Apply</button>
            <button
              type="button"
              className="btn btn-outline-success btn-sm"
              onClick={() => {
                const qs = new URLSearchParams();
                if (appFilterPosting) qs.set('postingId', appFilterPosting);
                if (appFilterStatus) qs.set('status', appFilterStatus);
                if (appSearch) qs.set('search', appSearch);
                downloadAuthFile(`${BASE}/placements/internships/v2/applications/export?${qs.toString()}`, 'internship-applications.csv');
              }}
            >
              Export CSV
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Posting</th>
                  <th>Status</th>
                  <th>Mentor</th>
                  <th>Offer Valid Until</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.student?.name || `${a.student?.firstName || ''} ${a.student?.lastName || ''}`.trim() || '-'}</div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{a.student?.rollNumber || a.student?.email || ''}</div>
                    </td>
                    <td>
                      <div>{a.posting?.roleTitle || a.posting?.title || '-'}</div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{a.posting?.companyName || ''}</div>
                    </td>
                    <td><span className="badge bg-info text-dark">{a.status}</span></td>
                    <td>{(a.mentor || a.mentorStaff) ? `${(a.mentor || a.mentorStaff).firstName || ''} ${(a.mentor || a.mentorStaff).lastName || ''}`.trim() : '-'}</td>
                    <td>{(a.offerExpiresAt || a.offerValidUntil) ? formatDate(a.offerExpiresAt || a.offerValidUntil) : '-'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {a.status === 'Applied' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={async () => {
                                await internshipV2Service.shortlist(a.id);
                                notify('success', 'Student shortlisted.');
                                loadApplications();
                              }}
                            >
                              Shortlist
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => {
                                setReasonText('');
                                setReasonModal({
                                  title: 'Reject Application',
                                  actionLabel: 'Reject',
                                  onConfirm: async (reason) => {
                                    await internshipV2Service.reject(a.id, reason);
                                    notify('success', 'Application rejected.');
                                    loadApplications();
                                  },
                                });
                              }}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {a.status === 'Shortlisted' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => setOfferModal({ app: a, mentorStaffId: a.mentorStaffId || '', validDays: 7 })}
                            >
                              Issue Offer
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => {
                                setReasonText('');
                                setReasonModal({
                                  title: 'Reject Shortlisted Candidate',
                                  actionLabel: 'Reject',
                                  onConfirm: async (reason) => {
                                    await internshipV2Service.reject(a.id, reason);
                                    notify('success', 'Application rejected.');
                                    loadApplications();
                                  },
                                });
                              }}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {['In progress', 'Audit pending', 'Completed'].includes(a.status) && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => setSupModal({ app: a, name: '', email: '', phone: '', designation: '', createdLink: '' })}
                          >
                            Supervisor Link
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && applications.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No matching applications.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AUDIT & CERTIFICATES TAB */}
      {tab === 'audit' && (
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Posting</th>
                  <th>Status</th>
                  <th>Final Score</th>
                  <th>Certificate</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {auditQueue.map((row) => {
                  const a = row.application || row;
                  const cond = row.certConditions || null;
                  // Backend field is auditStatus (tpoAuditStatus kept for older payloads).
                  const auditState = String(a.auditStatus || a.tpoAuditStatus || '').toUpperCase();
                  const auditPending = a.status === 'Audit pending' || auditState === 'PENDING' || auditState === 'SENT_BACK';
                  const canIssueCert = (a.status === 'Completed' || auditState === 'APPROVED') && !a.certificateNumber;
                  return (
                  <tr key={a.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.student?.name || `${a.student?.firstName || ''} ${a.student?.lastName || ''}`.trim() || '—'}</div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{a.student?.rollNumber || '—'}</div>
                    </td>
                    <td>{a.posting?.roleTitle || a.posting?.title || '—'} ({a.posting?.companyName || '—'})</td>
                    <td>
                      <span className="badge bg-secondary">{a.status || '—'}</span>
                      {(a.auditStatus || a.tpoAuditStatus) && (
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>Audit: {auditState.replace('_', ' ')}</div>
                      )}
                    </td>
                    <td>
                      {a.finalScore != null ? `${a.finalScore}%` : '-'}
                      {a.finalGrade ? <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>Grade: {a.finalGrade}</div> : null}
                    </td>
                    <td>
                      {a.certificateNumber ? (
                        <div>
                          <div style={{ fontWeight: 600 }}>{a.certificateNumber}</div>
                          {a.certificateRevokedAt && <span className="badge bg-danger">Revoked</span>}
                        </div>
                      ) : '-'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {auditPending && (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={async () => {
                                try {
                                  await internshipV2Service.auditApplication(a.id, { decision: 'APPROVE', note: 'Approved by TPO' });
                                  notify('success', 'Audit approved.');
                                  loadAudit();
                                } catch (err) {
                                  notify('error', err?.response?.data?.message || err.message || 'Could not approve the audit.');
                                }
                              }}
                            >
                              Approve Audit
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-warning"
                              onClick={() => {
                                setReasonText('');
                                setReasonModal({
                                  title: 'Send Back for Corrections',
                                  actionLabel: 'Send Back',
                                  onConfirm: async (note) => {
                                    await internshipV2Service.auditApplication(a.id, { decision: 'SEND_BACK', note });
                                    notify('success', 'Sent back.');
                                    loadAudit();
                                  },
                                });
                              }}
                            >
                              Send Back
                            </button>
                          </>
                        )}
                        {canIssueCert && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={Boolean(cond) && cond.allMet === false}
                            title={cond && cond.allMet === false ? `Still needed: ${[
                              !cond.allTasksDone && 'all tasks done',
                              !cond.midpointApproved && 'midpoint approved',
                              !cond.supervisorSignedOff && 'supervisor final sign-off',
                              !cond.rubricSubmitted && 'mentor rubric',
                              !cond.auditApproved && 'TPO audit approved',
                            ].filter(Boolean).join(', ')}` : 'Issue Certificate'}
                            onClick={async () => {
                              try {
                                const res = await internshipV2Service.issueCertificate(a.id);
                                notify('success', `Certificate issued: ${res?.certificateNumber || 'Done'}${res?.verificationCode ? ` (Code: ${res.verificationCode})` : ''}`);
                                loadAudit();
                              } catch (err) {
                                notify('error', err?.response?.data?.message || err.message || 'Could not issue the certificate.');
                              }
                            }}
                          >
                            Issue Certificate
                          </button>
                        )}
                        {a.certificateNumber && !a.certificateRevokedAt && (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => downloadAuthFile(`${BASE}/placements/internships/applications/${a.id}/certificate.pdf`, `certificate-${a.certificateNumber}.html`)}
                            >
                              Download
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => {
                                setReasonText('');
                                setReasonModal({
                                  title: 'Revoke Certificate',
                                  actionLabel: 'Revoke',
                                  onConfirm: async (reason) => {
                                    await internshipV2Service.revokeCertificate(a.id, reason);
                                    notify('success', 'Certificate revoked.');
                                    loadAudit();
                                  },
                                });
                              }}
                            >
                              Revoke
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
                {!loading && auditQueue.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No items in audit queue.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GRADING SETTINGS TAB */}
      {tab === 'grading' && (
        <div className="card" style={{ padding: '16px', maxWidth: '560px' }}>
          <h5>Internship Grading Weights</h5>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '12px' }}>
            {[
              { key: 'rubric', label: 'Rubric / Progress Weight (%)' },
              { key: 'supervisorFinal', label: 'Supervisor Sign-off Weight (%)' },
              { key: 'taskScores', label: 'Tasks Completion Weight (%)' },
              { key: 'viva', label: 'Viva Weight (%)' },
              { key: 'report', label: 'Final Report Weight (%)' },
            ].map((f) => (
              <div key={f.key}>
                <label className="form-label" style={{ fontSize: '12px' }}>{f.label}</label>
                <input
                  type="number"
                  step="1"
                  className="form-control"
                  value={grading.weights?.[f.key] ?? ''}
                  onChange={(e) => setGrading({
                    ...grading,
                    weights: { ...(grading.weights || {}), [f.key]: Number(e.target.value) },
                  })}
                />
              </div>
            ))}
            <div>
              <label className="form-label" style={{ fontSize: '12px' }}>Passing Score (%)</label>
              <input
                type="number"
                step="1"
                className="form-control"
                value={grading.passingScore ?? 50}
                onChange={(e) => setGrading({ ...grading, passingScore: Number(e.target.value) })}
              />
            </div>
          </div>
          <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--c-text-muted)' }}>
            Total Weight: {Object.values(grading.weights || {}).reduce((s, v) => s + Number(v || 0), 0)}% (must equal 100%)
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: '14px' }}
            onClick={async () => {
              try {
                await internshipV2Service.saveGradingSettings(grading);
                notify('success', 'Grading weights saved.');
              } catch (err) {
                notify('error', err.message || 'Failed to save grading settings');
              }
            }}
          >
            Save Settings
          </button>
        </div>
      )}

      {/* POSTING FORM MODAL */}
      {postingModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <form onSubmit={savePosting} style={{ background: 'var(--c-surface)', borderRadius: '10px', padding: '20px', width: '100%', maxWidth: '680px', maxHeight: '90vh', overflowY: 'auto' }}>
            <h4>{postingModal.id ? 'Edit Posting' : 'New Internship Posting'}</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label className="form-label">Role Title *</label>
                <input required className="form-control" value={postingModal.title} onChange={(e) => setPostingModal({ ...postingModal, title: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Company Name *</label>
                <input required className="form-control" value={postingModal.companyName} onChange={(e) => setPostingModal({ ...postingModal, companyName: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Mode</label>
                <select className="form-select" value={postingModal.mode} onChange={(e) => setPostingModal({ ...postingModal, mode: e.target.value })}>
                  <option value="Onsite">Onsite</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote</option>
                </select>
              </div>
              <div>
                <label className="form-label">Location</label>
                <input className="form-control" value={postingModal.location} onChange={(e) => setPostingModal({ ...postingModal, location: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Stipend (₹ per month)</label>
                <input type="number" min="0" className="form-control" value={postingModal.stipend} onChange={(e) => setPostingModal({ ...postingModal, stipend: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Total Seats *</label>
                <input required type="number" min="1" className="form-control" value={postingModal.totalSeats} onChange={(e) => setPostingModal({ ...postingModal, totalSeats: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Application Deadline (dd/mm/yyyy)</label>
                <IndianDateInput value={postingModal.applicationDeadline} onChange={(val) => setPostingModal({ ...postingModal, applicationDeadline: val })} />
              </div>
              <div>
                <label className="form-label">Start Date (dd/mm/yyyy)</label>
                <IndianDateInput value={postingModal.startDate} onChange={(val) => setPostingModal({ ...postingModal, startDate: val })} />
              </div>
              <div>
                <label className="form-label">End Date (dd/mm/yyyy)</label>
                <IndianDateInput value={postingModal.endDate} onChange={(val) => setPostingModal({ ...postingModal, endDate: val })} />
              </div>
              <div>
                <label className="form-label">Min CGPA</label>
                <input type="number" step="0.1" className="form-control" value={postingModal.minCgpa} onChange={(e) => setPostingModal({ ...postingModal, minCgpa: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Max Backlogs</label>
                <input type="number" className="form-control" value={postingModal.maxBacklogs} onChange={(e) => setPostingModal({ ...postingModal, maxBacklogs: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Allowed Programs (comma-sep)</label>
                <input className="form-control" placeholder="B.Tech CSE, MCA" value={postingModal.allowedPrograms} onChange={(e) => setPostingModal({ ...postingModal, allowedPrograms: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Eligible Year (blank = any)</label>
                <select className="form-select" value={postingModal.eligibleYear} onChange={(e) => setPostingModal({ ...postingModal, eligibleYear: e.target.value })}>
                  <option value="">Any year</option>
                  {[1, 2, 3, 4, 5].map((y) => <option key={y} value={y}>Year {y}</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '24px' }}>
                <input type="checkbox" checked={postingModal.allowCompanyTasks} onChange={(e) => setPostingModal({ ...postingModal, allowCompanyTasks: e.target.checked })} />
                <label>Allow Company Tasks</label>
              </div>
            </div>
            <div style={{ marginTop: '10px' }}>
              <label className="form-label">Description</label>
              <textarea rows={3} className="form-control" value={postingModal.description} onChange={(e) => setPostingModal({ ...postingModal, description: e.target.value })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setPostingModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Posting</button>
            </div>
          </form>
        </div>
      )}

      {/* ROADMAP BUILDER MODAL */}
      {roadmapModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '10px', padding: '20px', width: '100%', maxWidth: '820px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h4 style={{ margin: 0 }}>Roadmap Builder — {roadmapModal.posting.roleTitle || roadmapModal.posting.title}</h4>
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setRoadmapModal({ ...roadmapModal, milestones: [...roadmapModal.milestones, EMPTY_MILESTONE()] })}>
                + Add Milestone
              </button>
            </div>
            {roadmapModal.milestones.map((m, mi) => (
              <div key={mi} style={{ border: '1px solid var(--c-border)', borderRadius: '8px', padding: '12px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <strong>Milestone {mi + 1}</strong>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={() => setRoadmapModal({
                      ...roadmapModal,
                      milestones: roadmapModal.milestones.filter((_, idx) => idx !== mi),
                    })}
                  >
                    Remove
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                  <input
                    className="form-control form-control-sm"
                    placeholder="Milestone title *"
                    value={m.title}
                    onChange={(e) => {
                      const next = [...roadmapModal.milestones];
                      next[mi] = { ...next[mi], title: e.target.value };
                      setRoadmapModal({ ...roadmapModal, milestones: next });
                    }}
                  />
                  <input
                    type="number"
                    min="1"
                    className="form-control form-control-sm"
                    placeholder="Due day (from start)"
                    title="Due day offset from internship start"
                    value={m.dueDayOffset ?? ''}
                    onChange={(e) => {
                      const next = [...roadmapModal.milestones];
                      next[mi] = { ...next[mi], dueDayOffset: e.target.value };
                      setRoadmapModal({ ...roadmapModal, milestones: next });
                    }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text-muted)' }}>Due day</span>
                    <input
                      type="number"
                      min="1"
                      className="form-control form-control-sm"
                      placeholder="Due day"
                      title="Due day from start"
                      value={m.dueDayOffset ?? ''}
                      onChange={(e) => {
                        const next = [...roadmapModal.milestones];
                        next[mi] = { ...next[mi], dueDayOffset: e.target.value };
                        setRoadmapModal({ ...roadmapModal, milestones: next });
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text-muted)' }}>Weight %</span>
                    <input
                      type="number"
                      min="0"
                      className="form-control form-control-sm"
                      placeholder="Weight"
                      title="Milestone weight"
                      value={m.weight ?? ''}
                      onChange={(e) => {
                        const next = [...roadmapModal.milestones];
                        next[mi] = { ...next[mi], weight: e.target.value };
                        setRoadmapModal({ ...roadmapModal, milestones: next });
                      }}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '14px', fontSize: '12px', marginBottom: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={!!m.isMidpointGate}
                      onChange={(e) => {
                        const next = [...roadmapModal.milestones];
                        next[mi] = { ...next[mi], isMidpointGate: e.target.checked };
                        setRoadmapModal({ ...roadmapModal, milestones: next });
                      }}
                    />
                    Midpoint review gate
                  </label>
                  <input
                    className="form-control form-control-sm"
                    style={{ flex: 1, minWidth: '200px' }}
                    placeholder="Milestone description (optional)"
                    value={m.description || ''}
                    onChange={(e) => {
                      const next = [...roadmapModal.milestones];
                      next[mi] = { ...next[mi], description: e.target.value };
                      setRoadmapModal({ ...roadmapModal, milestones: next });
                    }}
                  />
                </div>
                <div style={{ paddingLeft: '12px', borderLeft: '2px solid var(--c-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600 }}>Tasks</span>
                    <button
                      type="button"
                      className="btn btn-sm btn-link"
                      onClick={() => {
                        const next = [...roadmapModal.milestones];
                        next[mi] = { ...next[mi], tasks: [...(next[mi].tasks || []), { title: '', description: '', expectedOutput: '', estimatedHours: 4, submissionType: 'FILE', dueDayOffset: 7, weight: 10 }] };
                        setRoadmapModal({ ...roadmapModal, milestones: next });
                      }}
                    >
                      + Task
                    </button>
                  </div>
                  {(m.tasks || []).map((t, ti) => (
                    <div key={ti} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 80px 80px auto', gap: '6px', marginBottom: '6px', alignItems: 'center' }}>
                      <input
                        className="form-control form-control-sm"
                        placeholder="Task title *"
                        value={t.title}
                        onChange={(e) => {
                          const next = [...roadmapModal.milestones];
                          const tasks = [...next[mi].tasks];
                          tasks[ti] = { ...tasks[ti], title: e.target.value };
                          next[mi] = { ...next[mi], tasks };
                          setRoadmapModal({ ...roadmapModal, milestones: next });
                        }}
                      />
                      <select
                        className="form-select form-select-sm"
                        title="Submission type"
                        value={t.submissionType || 'FILE'}
                        onChange={(e) => {
                          const next = [...roadmapModal.milestones];
                          const tasks = [...next[mi].tasks];
                          tasks[ti] = { ...tasks[ti], submissionType: e.target.value };
                          next[mi] = { ...next[mi], tasks };
                          setRoadmapModal({ ...roadmapModal, milestones: next });
                        }}
                      >
                        <option value="FILE">File Upload</option>
                        <option value="LINK">URL / Link</option>
                        <option value="TEXT">Text Notes</option>
                        <option value="VIDEO">Video</option>
                      </select>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text-muted)' }}>Due day</span>
                        <input
                          type="number"
                          min="1"
                          className="form-control form-control-sm"
                          placeholder="Due day"
                          title="Due day from internship start"
                          value={t.dueDayOffset ?? ''}
                          onChange={(e) => {
                            const next = [...roadmapModal.milestones];
                            const tasks = [...next[mi].tasks];
                            tasks[ti] = { ...tasks[ti], dueDayOffset: e.target.value };
                            next[mi] = { ...next[mi], tasks };
                            setRoadmapModal({ ...roadmapModal, milestones: next });
                          }}
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-text-muted)' }}>Hours</span>
                        <input
                          type="number"
                          min="1"
                          className="form-control form-control-sm"
                          placeholder="Hrs"
                          title="Estimated hours"
                          value={t.estimatedHours ?? ''}
                          onChange={(e) => {
                            const next = [...roadmapModal.milestones];
                            const tasks = [...next[mi].tasks];
                            tasks[ti] = { ...tasks[ti], estimatedHours: e.target.value };
                            next[mi] = { ...next[mi], tasks };
                            setRoadmapModal({ ...roadmapModal, milestones: next });
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => {
                          const next = [...roadmapModal.milestones];
                          next[mi] = { ...next[mi], tasks: next[mi].tasks.filter((_, idx) => idx !== ti) };
                          setRoadmapModal({ ...roadmapModal, milestones: next });
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setRoadmapModal(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={saveRoadmap}>Save Roadmap</button>
            </div>
          </div>
        </div>
      )}

      {/* PROGRESS TRACKER MODAL */}
      {progressModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '10px', padding: '20px', width: '100%', maxWidth: '760px', maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h4 style={{ margin: 0 }}>Progress Tracker — {progressModal.posting.roleTitle || progressModal.posting.title}</h4>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setProgressModal(null)}>Close</button>
            </div>
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Status</th>
                  <th>Tasks</th>
                  <th>Hours</th>
                  <th>Mid Gate</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {progressModal.rows.map((r, idx) => (
                  <tr key={r.applicationId || r.id || idx}>
                    <td>{r.studentName || r.student?.name || '-'}</td>
                    <td>{r.status}</td>
                    <td>{r.completedTasks ?? 0} / {r.totalTasks ?? 0}</td>
                    <td>{r.totalHours ?? 0}</td>
                    <td>{r.midpointGateStatus || '-'}</td>
                    <td>{r.finalScore != null ? `${r.finalScore}%` : '-'}</td>
                  </tr>
                ))}
                {progressModal.rows.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No active students yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* OFFER MODAL */}
      {offerModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '10px', padding: '20px', width: '100%', maxWidth: '440px' }}>
            <h4>Issue Internship Offer</h4>
            <div style={{ marginBottom: '10px' }}>
              <label className="form-label">Faculty Mentor *</label>
              <select className="form-select" value={offerModal.mentorStaffId} onChange={(e) => setOfferModal({ ...offerModal, mentorStaffId: e.target.value })}>
                <option value="">Select Mentor...</option>
                {staffList
                  .filter((s) => !/account|librar|warden|transport|clerk|peon|driver|security|attender|office/i.test(String(s.designation || s.role || '')))
                  .map((s) => <option key={s.id} value={s.id}>{s.name}{s.dept ? ` (${s.dept})` : ''}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: '14px' }}>
              <label className="form-label">Offer Valid Days</label>
              <input type="number" min={1} max={60} className="form-control" value={offerModal.validDays} onChange={(e) => setOfferModal({ ...offerModal, validDays: Number(e.target.value) })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setOfferModal(null)}>Cancel</button>
              <button
                type="button"
                className="btn btn-success"
                disabled={!offerModal.mentorStaffId}
                onClick={async () => {
                  try {
                    await internshipV2Service.offer(offerModal.app.id, {
                      mentorStaffId: offerModal.mentorStaffId,
                      validDays: offerModal.validDays || 7,
                    });
                    notify('success', 'Offer issued.');
                    setOfferModal(null);
                    loadApplications();
                  } catch (err) {
                    notify('error', err.message || 'Failed to issue offer');
                  }
                }}
              >
                Send Offer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUPERVISOR INVITE MODAL */}
      {supModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '10px', padding: '20px', width: '100%', maxWidth: '480px' }}>
            <h4>Invite External Supervisor</h4>
            <div style={{ display: 'grid', gap: '8px', marginBottom: '12px' }}>
              <input className="form-control" placeholder="Supervisor Name *" value={supModal.name} onChange={(e) => setSupModal({ ...supModal, name: e.target.value })} />
              <input className="form-control" placeholder="Supervisor Email *" value={supModal.email} onChange={(e) => setSupModal({ ...supModal, email: e.target.value })} />
              <input className="form-control" placeholder="Phone (optional)" value={supModal.phone} onChange={(e) => setSupModal({ ...supModal, phone: e.target.value })} />
              <input className="form-control" placeholder="Designation (optional)" value={supModal.designation} onChange={(e) => setSupModal({ ...supModal, designation: e.target.value })} />
            </div>
            {supModal.createdLink && (
              <div className="alert alert-info" style={{ fontSize: '12px', wordBreak: 'break-all' }}>
                <div style={{ marginBottom: '6px' }}><strong>Copy and send this link to the supervisor:</strong></div>
                <div>{supModal.createdLink}</div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  style={{ marginTop: '6px' }}
                  onClick={() => {
                    navigator.clipboard?.writeText(supModal.createdLink);
                    notify('success', 'Supervisor link copied to clipboard.');
                  }}
                >
                  Copy Link
                </button>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setSupModal(null)}>Close</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!supModal.name || !supModal.email}
                onClick={async () => {
                  try {
                    const res = await internshipV2Service.inviteSupervisor(supModal.app.id, {
                      name: supModal.name,
                      email: supModal.email,
                      phone: supModal.phone || undefined,
                      designation: supModal.designation || undefined,
                    });
                    const tok = res?.supervisorLinkToken || res?.token || res?.rawToken;
                    const link = tok ? appUrl(`/unilms/supervisor/v2/${tok}`) : '';
                    setSupModal({ ...supModal, createdLink: link });
                    notify('success', tok ? 'Supervisor link created. Copy and send this link to the supervisor.' : 'Supervisor invited.');
                  } catch (err) {
                    notify('error', err.message || 'Invite failed');
                  }
                }}
              >
                Generate Link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REASON MODAL */}
      {reasonModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '10px', padding: '20px', width: '100%', maxWidth: '420px' }}>
            <h5>{reasonModal.title}</h5>
            <textarea
              rows={3}
              className="form-control"
              placeholder="Enter reason / note..."
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setReasonModal(null)}>Cancel</button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!reasonText.trim()}
                onClick={async () => {
                  try {
                    await reasonModal.onConfirm(reasonText.trim());
                    setReasonModal(null);
                  } catch (err) {
                    notify('error', err.message || 'Action failed');
                  }
                }}
              >
                {reasonModal.actionLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

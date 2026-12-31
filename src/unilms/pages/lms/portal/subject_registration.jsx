import React, { useState, useEffect, useCallback } from 'react';
import { useConfirmDialog } from '../../../components';
import electivesService from '../../../services/electives.service';
import { notify } from '../../../utils/notify';

const StudentSubjectRegistration = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadOptions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await electivesService.getPortalOptions();
      setData(res?.data || res);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load subject registration options.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const handleChooseTrack = async (track) => {
    const ok = await confirm({
      title: 'Select Specialization Track',
      message: `Choose "${track.name}" (${track.code}) as your specialization track?`,
      confirmText: 'Confirm Track',
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      await electivesService.chooseTrack({ trackId: track.id });
      notify(`Specialization track "${track.name}" selected.`, 'success');
      loadOptions();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to select track.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (subject, groupId) => {
    const ok = await confirm({
      title: 'Register Elective Subject',
      message: `Register for ${subject.code} — ${subject.name}?`,
      confirmText: 'Register',
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      await electivesService.registerSubject({
        subjectId: subject.id,
        electiveGroupId: groupId || subject.electiveGroupId || null,
        windowId: data?.window?.id,
        semester: data?.student?.semester,
      });
      notify(`Registered for ${subject.code} — ${subject.name}.`, 'success');
      loadOptions();
    } catch (err) {
      notify(err?.response?.data?.message || 'Registration failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (reg) => {
    const ok = await confirm({
      title: 'Withdraw Registration',
      message: `Withdraw from ${reg.subject?.code} — ${reg.subject?.name}?`,
      confirmText: 'Withdraw',
      variant: 'danger',
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      await electivesService.withdrawRegistration(reg.id, 'Student withdrew before window close');
      notify(`Withdrawn from ${reg.subject?.code}.`, 'success');
      loadOptions();
    } catch (err) {
      notify(err?.response?.data?.message || 'Withdrawal failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '28px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
        <i className="fa-solid fa-spinner fa-spin me-2"></i> Loading elective registration...
      </div>
    );
  }

  const win = data?.window;
  const activeRegs = (data?.registrations || []).filter((r) => r.status !== 'WITHDRAWN');
  const regBySubject = new Map(activeRegs.map((r) => [r.subjectId, r]));

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ marginBottom: '20px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--c-text-strong)' }}>
          Subject &amp; Elective Registration
        </h2>
        <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>
          {data?.student?.programName || 'Program'} &bull; {data?.student?.cohortName || ''} &bull; Term {data?.student?.semester || 1}
        </p>
      </div>

      {/* Registration Window Banner */}
      <div style={{ background: win?.status === 'OPEN' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)', border: `1px solid ${win?.status === 'OPEN' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`, color: 'var(--text-main, #0F172A)', borderRadius: '10px', padding: '14px 18px', marginBottom: '20px', fontSize: '13px' }}>
        {win ? (
          <>
            <strong>Registration Window:</strong> <span className="badge bg-dark ms-1">{win.status}</span>
            <span className="ms-2">Approval Mode: <strong>{win.approvalMode}</strong></span>
          </>
        ) : (
          <span>No active elective registration window is currently open for your batch and term.</span>
        )}
      </div>

      {/* Specialization Track Selector */}
      {(data?.tracks || []).length > 0 && (
        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
          <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Specialization Track</h4>
          {data.approvedTrack ? (
            <div style={{ padding: '12px', background: '#EFF6FF', borderRadius: '8px', color: '#1E40AF', fontWeight: 600 }}>
              Selected Track: {data.approvedTrack.track?.name} ({data.approvedTrack.track?.code}) — {data.approvedTrack.status}
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {data.tracks.map((t) => (
                <div key={t.id} style={{ border: '1px solid var(--c-border)', borderRadius: '10px', padding: '14px', minWidth: '220px' }}>
                  <div style={{ fontWeight: 700 }}>{t.name} ({t.code})</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginBottom: '10px' }}>Min Credits: {t.minCredits}</div>
                  <button type="button" className="btn btn-sm btn-primary" disabled={submitting} onClick={() => handleChooseTrack(t)}>
                    Choose Track
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Elective Groups */}
      {(data?.groups || []).map((g) => (
        <div key={g.id} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>{g.name} ({g.code})</h4>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                Choose {g.minChoose} to {g.maxChoose} subject(s) &bull; {g.category}
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', gap: '10px' }}>
            {(g.subjects || []).map((s) => {
              const existing = regBySubject.get(s.id);
              const full = s.seatsLeft !== null && s.seatsLeft <= 0 && !existing;
              return (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid var(--c-border)', borderRadius: '8px' }}>
                  <div>
                    <strong>{s.code}</strong> — {s.name} <span style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>({s.credits} cr)</span>
                    <div style={{ fontSize: '12px', color: full ? '#DC2626' : '#059669' }}>
                      {s.maxSeats != null ? `Seats left: ${s.seatsLeft} / ${s.maxSeats}` : 'Unlimited seats'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {existing ? (
                      <>
                        <span className="badge bg-success">{existing.status}</span>
                        {win?.status === 'OPEN' && (
                          <button type="button" className="btn btn-sm btn-outline-danger" disabled={submitting} onClick={() => handleWithdraw(existing)}>
                            Withdraw
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={submitting || full || win?.status !== 'OPEN'}
                        onClick={() => handleRegister(s, g.id)}
                      >
                        {full ? 'Seats Full' : 'Choose'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Open Electives */}
      {(data?.openElectives || []).length > 0 && (
        <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
          <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700 }}>Open Electives</h4>
          <div style={{ display: 'grid', gap: '10px' }}>
            {data.openElectives.map((s) => {
              const existing = regBySubject.get(s.id);
              const full = s.seatsLeft !== null && s.seatsLeft <= 0 && !existing;
              return (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid var(--c-border)', borderRadius: '8px' }}>
                  <div>
                    <strong>{s.code}</strong> — {s.name} ({s.credits} cr)
                    <div style={{ fontSize: '12px', color: full ? '#DC2626' : '#059669' }}>
                      {s.maxSeats != null ? `Seats left: ${s.seatsLeft} / ${s.maxSeats}` : 'Unlimited seats'}
                    </div>
                  </div>
                  <div>
                    {existing ? (
                      <span className="badge bg-success">{existing.status}</span>
                    ) : (
                      <button type="button" className="btn btn-sm btn-primary" disabled={submitting || full || win?.status !== 'OPEN'} onClick={() => handleRegister(s, s.electiveGroupId)}>
                        {full ? 'Seats Full' : 'Choose'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* My Registrations Table */}
      <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, var(--c-border))', borderRadius: '12px', padding: '20px' }}>
        <h4 style={{ marginTop: 0, fontSize: '14px', fontWeight: 700, color: 'var(--text-main, #0F172A)' }}>My Elective Registrations</h4>
        <div style={{ overflowX: 'auto' }}>
        <table className="table table-sm" style={{ fontSize: '13px', minWidth: '520px' }}>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Group</th>
              <th>Class</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {(data?.registrations || []).length === 0 ? (
              <tr><td colSpan="4" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No elective registrations yet.</td></tr>
            ) : data.registrations.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.subject?.code}</strong> — {r.subject?.name}</td>
                <td>{r.electiveGroup?.name || 'Open Elective'}</td>
                <td>{r.electiveClass ? `${r.electiveClass.name} (${r.electiveClass.room || 'TBA'})` : 'Pending class formation'}</td>
                <td><span className="badge bg-secondary">{r.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      <ConfirmDialog />
    </div>
  );
};

export default StudentSubjectRegistration;

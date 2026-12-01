import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import placementsService from '../../../services/placements.service';

// Student: open internships posted by the TPO, and the student's own applications.
// Flow: Apply → TPO selects → student accepts (or declines) → workspace with milestones.

const STATUS_STYLE = {
  Applied: { bg: '#FEF3C7', fg: '#B45309', text: 'Applied — under review' },
  Selected: { bg: '#DBEAFE', fg: '#1D4ED8', text: 'Selected — please respond' },
  Accepted: { bg: '#D1FAE5', fg: '#047857', text: 'Internship in progress' },
  Completed: { bg: '#EDE9FE', fg: '#6D28D9', text: 'Completed' },
  Rejected: { bg: '#FEE2E2', fg: '#B91C1C', text: 'Not selected' },
  Declined: { bg: '#F1F5F9', fg: '#475569', text: 'You declined' },
};

const money = (n) => (Number(n) > 0 ? `₹${Number(n).toLocaleString('en-IN')}/mo` : 'Unpaid');
const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '—');

const LmsInternshipsIndex = () => {
  const [loading, setLoading] = useState(true);
  const [openings, setOpenings] = useState([]);
  const [myApps, setMyApps] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  };

  const load = async () => {
    setLoading(true);
    const [postRes, appRes] = await Promise.allSettled([placementsService.getInternships(), placementsService.getMyInternshipApplications()]);
    setOpenings(postRes.status === 'fulfilled' && Array.isArray(postRes.value) ? postRes.value : []);
    setMyApps(appRes.status === 'fulfilled' && Array.isArray(appRes.value) ? appRes.value : []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const appliedPostingIds = useMemo(() => new Set(myApps.map((a) => a.postingId)), [myApps]);
  const active = myApps.find((a) => ['Selected', 'Accepted', 'Completed'].includes(a.status));

  const respond = async (app, decision) => {
    if (!window.confirm(`${decision === 'Accepted' ? 'Accept' : 'Decline'} the internship at ${app.posting?.companyName}? This cannot be changed.`)) return;
    setBusyId(app.id);
    try {
      await placementsService.respondToInternship(app.id, decision);
      showToast(decision === 'Accepted' ? 'Accepted. Your workspace and milestones are now open.' : 'You declined this internship.');
      await load();
    } catch (e) {
      showToast(e?.response?.data?.message || e?.message || 'Could not save your response.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  const card = { background: 'var(--surface, #fff)', border: '1px solid var(--border, #E2E8F0)', borderRadius: '12px', padding: '14px 16px' };

  return (
    <>
      <div className="lms-page-header">
        <h1>
          <i className="fa-solid fa-briefcase me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i> Internships
        </h1>
        <p>Apply to internships posted by your placement office and track your applications.</p>
      </div>

      {toast && (
        <div style={{ background: toast.kind === 'err' ? '#FEF2F2' : '#ECFDF5', color: toast.kind === 'err' ? '#B91C1C' : '#047857', padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', fontWeight: 600, fontSize: '13px' }}>
          {toast.msg}
        </div>
      )}

      {active && (
        <div style={{ ...card, marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderLeft: '4px solid #4F46E5' }}>
          <div>
            <div style={{ fontWeight: 800 }}>
              {active.posting?.roleTitle} · {active.posting?.companyName}
            </div>
            <div style={{ fontSize: '12.5px', color: '#64748b' }}>{(STATUS_STYLE[active.status] || {}).text}</div>
          </div>
          <Link to="/unilms/lms/internships/workspace" className="btn btn-primary" style={{ borderRadius: '8px', fontWeight: 700 }}>
            Open workspace
          </Link>
        </div>
      )}

      <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '6px 0 10px' }}>My applications</h3>
      {loading ? (
        <div style={{ ...card, color: '#64748b' }}>Loading…</div>
      ) : myApps.length === 0 ? (
        <div style={{ ...card, color: '#64748b', marginBottom: '18px' }}>You have not applied to any internship yet.</div>
      ) : (
        <div style={{ display: 'grid', gap: '10px', marginBottom: '20px' }}>
          {myApps.map((a) => {
            const st = STATUS_STYLE[a.status] || STATUS_STYLE.Declined;
            return (
              <div key={a.id} style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>
                    {a.posting?.roleTitle} · {a.posting?.companyName}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    Applied {day(a.createdAt)} · {money(a.posting?.stipendAmount)}
                    {a.mentor ? ` · Mentor: ${a.mentor.firstName} ${a.mentor.lastName || ''}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span style={{ background: st.bg, color: st.fg, padding: '3px 9px', borderRadius: '6px', fontWeight: 700, fontSize: '12px' }}>{st.text}</span>
                  {a.status === 'Selected' && (
                    <>
                      <button type="button" disabled={busyId === a.id} className="btn btn-primary" style={{ padding: '5px 12px', fontSize: '12px', borderRadius: '6px' }} onClick={() => respond(a, 'Accepted')}>
                        Accept
                      </button>
                      <button type="button" disabled={busyId === a.id} className="btn btn-outline" style={{ padding: '5px 12px', fontSize: '12px', borderRadius: '6px', color: '#B91C1C' }} onClick={() => respond(a, 'Declined')}>
                        Decline
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '6px 0 10px' }}>Open internships</h3>
      {loading ? (
        <div style={{ ...card, color: '#64748b' }}>Loading…</div>
      ) : openings.length === 0 ? (
        <div style={{ ...card, color: '#64748b' }}>No internships are open right now. Your placement office will post new ones here.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
          {openings.map((p) => {
            const applied = appliedPostingIds.has(p.id);
            const full = Number(p.availableSeats) <= 0;
            return (
              <div key={p.id} style={card}>
                <div style={{ fontWeight: 800 }}>{p.roleTitle}</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>{p.companyName}</div>
                <div style={{ fontSize: '12px', color: '#64748b', margin: '6px 0 10px', lineHeight: 1.6 }}>
                  {p.workMode}
                  {p.location ? ` · ${p.location}` : ''}
                  <br />
                  {money(p.stipendAmount)} · {p.availableSeats}/{p.totalSeats} seats left
                  <br />
                  {p.startDate ? `${day(p.startDate)} – ${day(p.endDate)}` : 'Dates to be announced'}
                  {Array.isArray(p.milestones) && p.milestones.length ? ` · ${p.milestones.length} milestones` : ''}
                </div>
                {applied ? (
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#047857' }}>Applied</span>
                ) : full ? (
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#94a3b8' }}>All seats filled</span>
                ) : (
                  <Link to={`/unilms/lms/internships/apply?id=${p.id}`} className="btn btn-primary" style={{ padding: '6px 14px', fontSize: '12.5px', borderRadius: '8px' }}>
                    Apply
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

export default LmsInternshipsIndex;

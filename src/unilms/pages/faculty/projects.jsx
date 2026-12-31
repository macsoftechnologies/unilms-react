import React, { useEffect, useState } from 'react';
import projectsService, { PROJECT_TYPE_LABELS } from '../../services/projects.service';
import { StatusBadge, ProjectDocuments, MarksGrid } from '../org/academics/projects';
import { notify } from '../../utils/notify';

// Teaching methods Phase 3: projects a teacher guides, reviews on a panel, or was asked to guide.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const card = { background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', padding: '16px 18px', marginBottom: '14px' };

const ReviewEntry = ({ project, onSaved }) => {
  const markable = project.stages.filter((s) => (project.myRole === 'GUIDE' ? true : s.isFinal));
  const [stageId, setStageId] = useState(markable[0]?.id || '');
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const stage = project.stages.find((s) => s.id === stageId);

  useEffect(() => {
    const init = {};
    project.marks.forEach((m) => {
      const x = m.stages.find((y) => y.stageId === stageId);
      init[m.studentId] = { marks: x?.myMarks ?? '', remarks: x?.myRemarks ?? '' };
    });
    setDraft(init);
  }, [stageId, project]);

  if (!markable.length) return null;
  const save = async () => {
    const list = project.members.filter((m) => draft[m.studentId]?.marks !== '' && draft[m.studentId]?.marks !== undefined)
      .map((m) => ({ studentId: m.studentId, marks: Number(draft[m.studentId].marks), remarks: draft[m.studentId].remarks || '' }));
    if (!list.length) { notify('Enter marks for at least one student.'); return; }
    setSaving(true);
    try {
      await projectsService.enterReviews(project.id, stageId, list);
      notify(`${stage.name} marks saved.`);
      onSaved();
    } catch (err) {
      notify(errMsg(err, 'Could not save marks.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div style={{ marginTop: '12px' }} data-testid="review-entry">
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' }}>
        <strong style={{ fontSize: '13px' }}>Enter marks for</strong>
        <select className="form-control form-control-sm" style={{ maxWidth: '240px' }} value={stageId} onChange={(e) => setStageId(e.target.value)} data-testid="review-stage">
          {markable.map((s) => <option key={s.id} value={s.id}>{s.name} (/{s.maxMarks}){s.isFinal ? ' · final' : ''}</option>)}
        </select>
        {stage?.isFinal && <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>The final mark is the average of the guide&apos;s and panel members&apos; marks.</span>}
      </div>
      {project.members.map((m) => (
        <div key={m.studentId} style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
          <span style={{ minWidth: '190px', fontSize: '12.5px' }}>{m.rollNumber} {m.name}</span>
          <input type="number" min="0" max={stage?.maxMarks} step="0.5" className="form-control form-control-sm" style={{ width: '90px' }} value={draft[m.studentId]?.marks ?? ''} onChange={(e) => setDraft({ ...draft, [m.studentId]: { ...(draft[m.studentId] || {}), marks: e.target.value } })} data-testid={`review-marks-${m.rollNumber}`} />
          <input className="form-control form-control-sm" style={{ flex: '1 1 200px' }} placeholder="Remarks (optional)" maxLength={1000} value={draft[m.studentId]?.remarks ?? ''} onChange={(e) => setDraft({ ...draft, [m.studentId]: { ...(draft[m.studentId] || {}), remarks: e.target.value } })} />
        </div>
      ))}
      <button type="button" className="btn btn-sm btn-success" disabled={saving} onClick={save} data-testid="review-save">{saving ? 'Saving…' : 'Save marks'}</button>
    </div>
  );
};

const FacultyProjects = () => {
  const [list, setList] = useState(null);
  const [comment, setComment] = useState({});
  const [openId, setOpenId] = useState(null);

  const load = async () => {
    try { setList(await projectsService.mine()); } catch (err) { notify(errMsg(err, 'Could not load your projects.')); setList([]); }
  };
  useEffect(() => { load(); }, []);

  const respond = async (p, accept) => {
    try { await projectsService.respondRequest(p.id, accept, comment[p.id] || ''); notify(accept ? 'You are now the guide.' : 'Request declined.'); await load(); } catch (err) { notify(errMsg(err, 'Could not save.')); }
  };
  const decide = async (p, decision) => {
    try { await projectsService.decide(p.id, decision, comment[p.id] || ''); notify(decision === 'APPROVE' ? 'Project approved.' : decision === 'CHANGES' ? 'Changes asked.' : 'Marked completed.'); await load(); } catch (err) { notify(errMsg(err, 'Could not save.')); }
  };

  const groups = [
    ['REQUESTED', 'Teams asking you to guide them'],
    ['GUIDE', 'Projects you guide'],
    ['PANEL', 'Projects you review on a panel'],
  ];

  return (
    <div className="page-container" style={{ padding: '18px' }}>
      <h2 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 4px' }}><i className="fa-solid fa-diagram-project me-2" style={{ color: 'var(--c-brand)' }}></i>My Projects</h2>
      <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '0 0 16px' }}>Approve project ideas, see the team&apos;s documents, and enter review marks.</p>
      {list === null ? <div>Loading…</div> : list.length === 0 ? <div style={card} data-testid="no-projects">You do not guide or review any project yet.</div> : groups.map(([role, title]) => {
        const items = list.filter((p) => p.myRole === role);
        if (!items.length) return null;
        return (
          <div key={role}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '18px 0 10px' }}>{title} ({items.length})</h3>
            {items.map((p) => (
              <div key={p.id} style={card} data-project={p.title}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: 700 }}>{p.cycleName} · {PROJECT_TYPE_LABELS[p.cycleType] || p.cycleType}{p.cycleStatus === 'CLOSED' ? ' · closed' : ''}</div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>{p.title}</div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>{p.members.map((m) => `${m.name}${m.isLeader ? ' (leader)' : ''}`).join(', ')}</div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                {p.abstract && <div style={{ fontSize: '13px', marginTop: '8px', whiteSpace: 'pre-wrap' }}>{p.abstract}</div>}
                {p.guideComment && role !== 'REQUESTED' && <div style={{ fontSize: '12.5px', marginTop: '6px', color: 'var(--c-text)' }}><strong>Your comment:</strong> {p.guideComment}</div>}

                {role === 'REQUESTED' && (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                    <input className="form-control form-control-sm" style={{ flex: '1 1 220px' }} placeholder="Message to the team (optional)" value={comment[p.id] || ''} onChange={(e) => setComment({ ...comment, [p.id]: e.target.value })} />
                    <button type="button" className="btn btn-sm btn-success" onClick={() => respond(p, true)} data-testid="accept-guide">Accept</button>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => respond(p, false)}>Decline</button>
                  </div>
                )}
                {role === 'GUIDE' && ['PROPOSED', 'CHANGES_REQUESTED'].includes(p.status) && (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                    <input className="form-control form-control-sm" style={{ flex: '1 1 220px' }} placeholder="Comment (needed when asking for changes)" value={comment[p.id] || ''} onChange={(e) => setComment({ ...comment, [p.id]: e.target.value })} data-testid="guide-comment" />
                    <button type="button" className="btn btn-sm btn-success" onClick={() => decide(p, 'APPROVE')} data-testid="approve-project">Approve</button>
                    <button type="button" className="btn btn-sm btn-outline-warning" onClick={() => decide(p, 'CHANGES')} data-testid="ask-changes">Ask for changes</button>
                  </div>
                )}
                {role === 'GUIDE' && p.status === 'APPROVED' && (
                  <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={() => decide(p, 'COMPLETE')}>Mark completed</button>
                )}

                {role !== 'REQUESTED' && (
                  <>
                    <button type="button" className="btn btn-sm btn-link px-0 mt-2" onClick={() => setOpenId(openId === p.id ? null : p.id)} data-testid="project-details">{openId === p.id ? 'Hide marks and documents' : 'Marks and documents'}</button>
                    {openId === p.id && (
                      <div>
                        <MarksGrid project={p} />
                        {['APPROVED', 'COMPLETED'].includes(p.status) && p.cycleStatus === 'OPEN' && <ReviewEntry project={p} onSaved={load} />}
                        <div style={{ fontWeight: 700, fontSize: '13px', margin: '12px 0 6px' }}>Documents</div>
                        <ProjectDocuments documents={p.documents} />
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
};

export default FacultyProjects;

import React, { useEffect, useState } from 'react';
import filesService from '../../../services/files.service';
import projectsService, { PROJECT_TYPE_LABELS, PROJECT_STATUS, DOC_KIND_LABELS } from '../../../services/projects.service';
import { notify } from '../../../utils/notify';

// Teaching methods Phase 3: the student's project in each project cycle of their batch.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const card = { background: 'var(--surface, #fff)', border: '1px solid var(--border, var(--c-border))', borderRadius: '14px', padding: '18px', marginBottom: '16px' };
const label = { display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--c-text)', marginBottom: '6px' };

const Badge = ({ status }) => {
  const s = PROJECT_STATUS[status] || { label: status, color: 'var(--c-text)', bg: '#F1F5F9' };
  return <span style={{ background: s.bg, color: s.color, fontSize: '12px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px' }}>{s.label}</span>;
};

const ProposeForm = ({ cycle, onDone }) => {
  const [title, setTitle] = useState('');
  const [abstract, setAbstract] = useState('');
  const [members, setMembers] = useState([]);
  const [guideId, setGuideId] = useState('');
  const [classmates, setClassmates] = useState([]);
  const [guides, setGuides] = useState([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    projectsService.classmates(cycle.id).then((l) => setClassmates(Array.isArray(l) ? l : [])).catch(() => setClassmates([]));
    if (cycle.guideMode === 'REQUEST') projectsService.guides(cycle.id).then((l) => setGuides(Array.isArray(l) ? l : [])).catch(() => setGuides([]));
  }, [cycle.id]);
  const room = cycle.teamSizeMax - 1;
  const submit = async () => {
    if (!title.trim()) { notify('Enter your project title.'); return; }
    setSaving(true);
    try {
      await projectsService.propose({ cycleId: cycle.id, title: title.trim(), abstract, memberIds: members, guideRequestStaffId: guideId || undefined });
      notify('Project proposed. Your guide will review it.');
      onDone();
    } catch (err) {
      notify(errMsg(err, 'Could not propose the project.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div data-testid="propose-form">
      <div style={{ marginBottom: '10px' }}><label style={label}>Project title</label><input className="form-control" value={title} maxLength={255} onChange={(e) => setTitle(e.target.value)} data-testid="propose-title" /></div>
      <div style={{ marginBottom: '10px' }}><label style={label}>What will you do? (abstract)</label><textarea className="form-control" rows={4} maxLength={5000} value={abstract} onChange={(e) => setAbstract(e.target.value)} data-testid="propose-abstract" /></div>
      {room > 0 && (
        <div style={{ marginBottom: '10px' }}>
          <label style={label}>Team members (you + up to {room} more)</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
            {classmates.filter((c) => c.available).map((c) => (
              <label key={c.id} style={{ border: '1px solid var(--border, var(--c-border))', borderRadius: '8px', padding: '4px 8px', fontSize: '12.5px', display: 'flex', gap: '5px', alignItems: 'center' }}>
                <input type="checkbox" checked={members.includes(c.id)} disabled={!members.includes(c.id) && members.length >= room} onChange={(e) => setMembers(e.target.checked ? [...members, c.id] : members.filter((x) => x !== c.id))} data-testid={`member-${c.rollNumber}`} />
                {c.rollNumber} {c.name}
              </label>
            ))}
          </div>
        </div>
      )}
      {cycle.guideMode === 'REQUEST' && (
        <div style={{ marginBottom: '10px' }}>
          <label style={label}>Ask a teacher to be your guide</label>
          <select className="form-control" style={{ maxWidth: '360px' }} value={guideId} onChange={(e) => setGuideId(e.target.value)} data-testid="propose-guide">
            <option value="">Choose a teacher (you can do this later)</option>
            {guides.map((g) => <option key={g.id} value={g.id}>{g.name}{g.designation ? `, ${g.designation}` : ''} · guiding {g.projects}</option>)}
          </select>
        </div>
      )}
      <button type="button" className="btn btn-primary" disabled={saving} onClick={submit} data-testid="propose-submit">{saving ? 'Saving…' : 'Propose project'}</button>
    </div>
  );
};

const DocumentAdder = ({ project, onDone }) => {
  const [kind, setKind] = useState('REPORT');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  const [stageId, setStageId] = useState('');
  const [saving, setSaving] = useState(false);
  const add = async () => {
    if (!title.trim()) { notify('Give the document a title.'); return; }
    if (!file && !url.trim()) { notify('Choose a file or paste a link.'); return; }
    setSaving(true);
    try {
      let fileId;
      if (file) fileId = (await filesService.uploadFile(file, 'project')).id;
      await projectsService.addDocument(project.id, { kind, title: title.trim(), fileId, url: file ? undefined : url.trim(), stageId: stageId || undefined });
      notify('Document added.');
      setTitle(''); setFile(null); setUrl('');
      onDone();
    } catch (err) {
      notify(errMsg(err, 'Could not add the document.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginTop: '10px' }} data-testid="doc-adder">
      <select className="form-control form-control-sm" style={{ width: '140px' }} value={kind} onChange={(e) => setKind(e.target.value)}>
        {Object.entries(DOC_KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <input className="form-control form-control-sm" style={{ flex: '1 1 160px' }} placeholder="Title" value={title} maxLength={255} onChange={(e) => setTitle(e.target.value)} data-testid="doc-title" />
      <select className="form-control form-control-sm" style={{ width: '150px' }} value={stageId} onChange={(e) => setStageId(e.target.value)}>
        <option value="">For: any review</option>
        {project.stages.map((s) => <option key={s.id} value={s.id}>For: {s.name}</option>)}
      </select>
      <input type="file" className="form-control form-control-sm" style={{ maxWidth: '230px' }} onChange={(e) => setFile(e.target.files?.[0] || null)} data-testid="doc-file" />
      <input className="form-control form-control-sm" style={{ flex: '1 1 180px' }} placeholder="or paste a link (https://…)" value={url} disabled={Boolean(file)} onChange={(e) => setUrl(e.target.value)} data-testid="doc-url" />
      <button type="button" className="btn btn-sm btn-primary" disabled={saving} onClick={add} data-testid="doc-add">{saving ? 'Adding…' : 'Add'}</button>
    </div>
  );
};

const LmsMyProject = () => {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(null); // { projectId, title, abstract }

  const load = async () => {
    try { setData(await projectsService.myOverview()); } catch (err) { notify(errMsg(err, 'Could not load your projects.')); setData({ cycles: [] }); }
  };
  useEffect(() => {
    load();
  }, []);

  const saveEdit = async () => {
    try { await projectsService.editMine(edit.projectId, { title: edit.title, abstract: edit.abstract }); notify('Saved. Your guide will review it again.'); setEdit(null); await load(); } catch (err) { notify(errMsg(err, 'Could not save.')); }
  };
  const removeDoc = async (p, d) => {
    try { await projectsService.removeDocument(p.id, d.id); await load(); } catch (err) { notify(errMsg(err, 'Could not remove.')); }
  };

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '24px 16px' }}>
      <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 4px' }}><i className="fa-solid fa-diagram-project me-2" style={{ color: 'var(--c-brand)' }}></i>My Project</h2>
      <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '0 0 18px' }}>Form your team, propose your project, upload your work, and see your review marks.</p>
      {data === null ? <div>Loading…</div> : data.cycles.length === 0 ? (
        <div style={card} data-testid="no-cycles">There is no project for your batch yet. Your department will announce it.</div>
      ) : data.cycles.map((c) => {
        const p = c.project;
        const myMarks = p?.marks?.[0];
        return (
          <div key={c.id} style={card} data-cycle={c.name}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>{c.name}</div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                  {PROJECT_TYPE_LABELS[c.type] || c.type} · up to {c.teamSizeMax} per team · reviews: {c.stages.map((s) => `${s.name}${s.reviewDate ? ` (${s.reviewDate})` : ''}`).join(', ')}
                </div>
              </div>
              {c.status === 'CLOSED' && <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--c-text-muted)' }}>Closed</span>}
            </div>

            {!p ? (c.status === 'OPEN' ? <ProposeForm cycle={c} onDone={load} /> : <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>You did not join a project in this cycle.</div>) : (
              <div data-testid="my-project">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ fontWeight: 700, fontSize: '14px' }}>{p.title}</div>
                  <Badge status={p.status} />
                </div>
                {p.abstract && <div style={{ fontSize: '13px', margin: '6px 0', whiteSpace: 'pre-wrap' }}>{p.abstract}</div>}
                <div style={{ fontSize: '12.5px', margin: '6px 0' }}><strong>Team:</strong> {p.members.map((m) => `${m.name}${m.isLeader ? ' (leader)' : ''}`).join(', ')}</div>
                <div style={{ fontSize: '12.5px', margin: '6px 0' }}>
                  <strong>Guide:</strong> {p.guide ? p.guide.name : p.guideRequest ? `asked ${p.guideRequest.name}, waiting for a reply` : c.guideMode === 'REQUEST' ? 'not chosen yet' : 'the HOD will assign one'}
                </div>
                {p.guideComment && (
                  <div style={{ fontSize: '12.5px', background: p.status === 'CHANGES_REQUESTED' ? '#FEF2F2' : '#F8FAFC', border: '1px solid var(--border, var(--c-border))', borderRadius: '8px', padding: '8px 10px', margin: '6px 0' }} data-testid="guide-comment">
                    <strong>From your guide:</strong> {p.guideComment}
                  </div>
                )}
                {['PROPOSED', 'CHANGES_REQUESTED'].includes(p.status) && c.status === 'OPEN' && (
                  edit?.projectId === p.id ? (
                    <div style={{ margin: '8px 0' }}>
                      <input className="form-control mb-2" value={edit.title} maxLength={255} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
                      <textarea className="form-control mb-2" rows={4} value={edit.abstract} maxLength={5000} onChange={(e) => setEdit({ ...edit, abstract: e.target.value })} data-testid="edit-abstract" />
                      <button type="button" className="btn btn-sm btn-primary me-2" onClick={saveEdit} data-testid="edit-save">Save</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setEdit(null)}>Cancel</button>
                    </div>
                  ) : (
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setEdit({ projectId: p.id, title: p.title, abstract: p.abstract || '' })} data-testid="edit-project">Edit title / abstract</button>
                  )
                )}

                <div style={{ fontWeight: 700, fontSize: '13px', margin: '14px 0 6px' }}>My marks</div>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }} data-testid="my-marks">
                  {p.stages.map((s) => {
                    const x = myMarks?.stages.find((y) => y.stageId === s.id);
                    return (
                      <div key={s.id} style={{ border: '1px solid var(--border, var(--c-border))', borderRadius: '10px', padding: '8px 12px', minWidth: '120px' }}>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 700 }}>{s.name}</div>
                        <div style={{ fontSize: '14px', fontWeight: 700 }}>{x?.marks ?? '-'}<span style={{ fontSize: '12px', color: 'var(--text-muted)' }}> / {s.maxMarks}</span></div>
                      </div>
                    );
                  })}
                  <div style={{ border: '1px solid #DDD6FE', background: 'var(--c-brand-tint)', borderRadius: '10px', padding: '8px 12px', minWidth: '120px' }}>
                    <div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: 700 }}>Total</div>
                    <div style={{ fontSize: '14px', fontWeight: 700 }}>{myMarks?.total ?? '-'}<span style={{ fontSize: '12px', color: 'var(--text-muted)' }}> / {p.maxTotal}</span></div>
                  </div>
                </div>

                <div style={{ fontWeight: 700, fontSize: '13px', margin: '14px 0 6px' }}>Documents</div>
                {p.documents.length === 0 ? <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>No documents yet.</div> : (
                  <ul style={{ paddingLeft: '18px', margin: 0, fontSize: '12.5px' }}>
                    {p.documents.map((d) => (
                      <li key={d.id} style={{ marginBottom: '4px' }}>
                        {d.date} · {DOC_KIND_LABELS[d.kind] || d.kind}: <strong>{d.title}</strong>{' '}
                        {d.fileId ? <button type="button" className="btn btn-sm btn-link p-0" onClick={() => filesService.downloadFile(d.fileId, d.fileName).catch(() => notify('Could not open the file.'))}>{d.fileName}</button> : d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer">open link</a> : null}
                        {' '}<span style={{ color: 'var(--text-muted)' }}>by {d.uploadedBy}</span>
                        {d.mine && (
                          <button type="button" className="btn btn-sm" style={{ color: 'var(--c-danger-fg)', background: 'none', border: 'none' }} onClick={() => removeDoc(p, d)} aria-label="Remove document"><i className="fa-solid fa-xmark"></i></button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {c.status === 'OPEN' && <DocumentAdder project={p} onDone={load} />}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default LmsMyProject;

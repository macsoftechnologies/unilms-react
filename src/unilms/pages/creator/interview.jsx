import React, { useCallback, useEffect, useState } from 'react';
import interviewService from '../../services/interview.service';

// Content creators write interview practice questions and send them straight to departments.
// College creator: their college's departments (or all departments).
// Platform creator: all colleges by subject area, or one college's departments.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const TYPE_LABEL = { MCQ: 'MCQ', SHORT_ANSWER: 'Short answer', HR: 'HR' };
const card = { background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', padding: '16px 18px' };
const label = { display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--c-text)', marginBottom: '6px' };
const emptyForm = { type: 'MCQ', difficulty: 'MEDIUM', questionText: '', options: ['', '', '', ''], correctOptionIndex: 0, modelAnswer: '', explanation: '', skillTags: '', targetRoles: '' };

/** "Send to" picker shared by the add/edit form and the CSV upload. */
const SendTo = ({ ctx, value, onChange, lockCollege = false, deptCache, loadDepts }) => {
  const isPlatform = ctx.scope === 'PLATFORM';
  const shared = isPlatform && value.audience === 'ALL_COLLEGES';
  const tenantId = isPlatform ? value.tenantId : ctx.college?.id;
  const depts = isPlatform ? deptCache[tenantId] || [] : ctx.departments || [];
  const all = (value.departmentIds || []).length === 0;
  const toggle = (id) => {
    const set = new Set(value.departmentIds || []);
    if (set.has(id)) set.delete(id); else set.add(id);
    onChange({ ...value, departmentIds: [...set] });
  };
  return (
    <div style={{ background: 'var(--c-surface-subtle)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '10px', padding: '12px' }} data-testid="send-to">
      <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '8px' }}>Send to</div>
      {isPlatform && !lockCollege && (
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '10px', fontSize: '13px' }}>
          <label style={{ display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
            <input type="radio" checked={shared} onChange={() => onChange({ ...value, audience: 'ALL_COLLEGES' })} data-testid="aud-shared" /> All colleges (by subject area)
          </label>
          <label style={{ display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
            <input type="radio" checked={!shared} onChange={() => onChange({ ...value, audience: 'COLLEGE' })} data-testid="aud-college" /> One college&apos;s departments
          </label>
        </div>
      )}
      {shared ? (
        <div>
          <label style={label}>Subject area</label>
          <select className="form-control" value={value.domain || ''} onChange={(e) => onChange({ ...value, domain: e.target.value })} data-testid="aud-domain" disabled={lockCollege && !value.allowDomainChange}>
            <option value="">{value.allowBlankDomain ? 'Take it from each CSV row (domain column)' : 'Choose…'}</option>
            {ctx.domains.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>Students whose programme matches this subject area get these questions, in every college with Interview Prep.</div>
        </div>
      ) : (
        <>
          {isPlatform && (
            <div style={{ marginBottom: '10px' }}>
              <label style={label}>College</label>
              <select className="form-control" value={value.tenantId || ''} disabled={lockCollege} data-testid="aud-college-select"
                onChange={(e) => { onChange({ ...value, tenantId: e.target.value, departmentIds: [] }); if (e.target.value) loadDepts(e.target.value); }}>
                <option value="">Choose a college…</option>
                {ctx.colleges.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code}){c.interviewPrepOn ? '' : ' · Interview Prep off'}</option>)}
              </select>
            </div>
          )}
          {(!isPlatform || tenantId) && (
            <>
              <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', fontWeight: 700, cursor: 'pointer', marginBottom: '6px' }}>
                <input type="checkbox" checked={all} onChange={() => onChange({ ...value, departmentIds: all && depts[0] ? [depts[0].id] : [] })} data-testid="dept-all" />
                All departments
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', paddingLeft: '4px' }}>
                {depts.length === 0 && <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No departments found for this college.</span>}
                {depts.map((d) => (
                  <label key={d.id} style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '13px', cursor: 'pointer', opacity: all ? 0.55 : 1 }}>
                    <input type="checkbox" checked={!all && value.departmentIds.includes(d.id)} onChange={() => toggle(d.id)} data-testid={`dept-${d.code || d.id}`} />
                    {d.name}
                  </label>
                ))}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>
                {all ? 'Every student of the college gets these questions.' : 'Only students of the ticked departments get these questions.'}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};

const CreatorInterviewQuestions = () => {
  const [ctx, setCtx] = useState(null);
  const [denied, setDenied] = useState(null);
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ where: '', departmentId: '', type: 'ALL', difficulty: 'ALL', active: 'ALL', search: '' });
  const [deptCache, setDeptCache] = useState({});
  const [msg, setMsg] = useState(null);
  const [modal, setModal] = useState(null); // { editing, form, send }
  const [csv, setCsv] = useState(null); // { send, text, result }
  const [areas, setAreas] = useState(null);
  const [busy, setBusy] = useState(false);

  const flash = (type, text) => { setMsg({ type, text }); setTimeout(() => setMsg(null), 5000); };

  const loadDepts = useCallback(async (tenantId) => {
    if (!tenantId || deptCache[tenantId]) return;
    try {
      const list = await interviewService.creatorDepartments(tenantId);
      setDeptCache((c) => ({ ...c, [tenantId]: Array.isArray(list) ? list : [] }));
    } catch (err) { flash('err', errMsg(err, 'Could not load departments.')); }
  }, [deptCache]);

  useEffect(() => {
    interviewService.creatorContext().then(setCtx).catch((err) => setDenied(errMsg(err, 'Only content creators can manage interview questions.')));
  }, []);

  const load = useCallback(async (p = page, filters = f) => {
    const params = { page: p, limit: 25 };
    if (filters.where === 'SHARED') params.shared = 'true';
    else if (filters.where) params.tenantId = filters.where;
    if (filters.departmentId) params.departmentId = filters.departmentId;
    ['type', 'difficulty', 'active'].forEach((k) => { if (filters[k] !== 'ALL') params[k] = filters[k]; });
    if (filters.search.trim()) params.search = filters.search.trim();
    try {
      const res = await interviewService.creatorList(params);
      setRows(res.items || []); setTotal(res.total || 0);
    } catch (err) { flash('err', errMsg(err, 'Could not load questions.')); setRows([]); }
  }, [page, f]);

  useEffect(() => { if (ctx) load(1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ctx]);

  if (denied) return <div className="container py-4"><div style={card}>{denied}</div></div>;
  if (!ctx) return <div className="container py-4">Loading…</div>;
  const isPlatform = ctx.scope === 'PLATFORM';
  const filterDepts = isPlatform ? (f.where && f.where !== 'SHARED' ? deptCache[f.where] || [] : []) : ctx.departments;

  const defaultSend = () => (isPlatform ? { audience: 'ALL_COLLEGES', domain: '', tenantId: '', departmentIds: [] } : { audience: 'COLLEGE', departmentIds: [] });

  const openNew = () => setModal({ editing: null, form: { ...emptyForm }, send: defaultSend() });
  const openEdit = (q) => {
    if (q.tenantId) loadDepts(q.tenantId);
    const opts = Array.isArray(q.options) ? [...q.options] : [];
    while (opts.length < 4) opts.push('');
    setModal({
      editing: q,
      form: { type: q.type, difficulty: q.difficulty, questionText: q.questionText, options: opts, correctOptionIndex: q.correctOptionIndex ?? 0, modelAnswer: q.modelAnswer || '', explanation: q.explanation || '', skillTags: (q.skillTags || []).join(', '), targetRoles: (q.targetRoles || []).join(', ') },
      send: q.tenantId ? { audience: 'COLLEGE', tenantId: q.tenantId, departmentIds: q.targetDepartmentIds || [] } : { audience: 'ALL_COLLEGES', domain: q.domain, allowDomainChange: true },
    });
  };

  const save = async () => {
    const { editing, form, send } = modal;
    if (isPlatform && !editing && send.audience === 'COLLEGE' && !send.tenantId) { flash('err', 'Choose the college.'); return; }
    const body = {
      type: form.type, difficulty: form.difficulty, questionText: form.questionText,
      options: form.type === 'MCQ' ? form.options.map((o) => o.trim()).filter(Boolean) : undefined,
      correctOptionIndex: form.type === 'MCQ' ? Number(form.correctOptionIndex) : undefined,
      modelAnswer: form.modelAnswer, explanation: form.explanation, skillTags: form.skillTags, targetRoles: form.targetRoles,
    };
    if (send.audience === 'ALL_COLLEGES' && isPlatform) Object.assign(body, { audience: 'ALL_COLLEGES', domain: send.domain });
    else Object.assign(body, { audience: 'COLLEGE', tenantId: send.tenantId, departmentIds: send.departmentIds });
    setBusy(true);
    try {
      if (editing) await interviewService.creatorUpdate(editing.id, body);
      else await interviewService.creatorCreate(body);
      setModal(null);
      flash('ok', editing ? 'Question updated.' : 'Question sent. Students in the chosen departments get it in their next practice interview.');
      load(page);
    } catch (err) { flash('err', errMsg(err, 'Could not save the question.')); } finally { setBusy(false); }
  };

  const toggleActive = async (q) => {
    try { await interviewService.creatorSetActive(q.id, !q.isActive); load(page); } catch (err) { flash('err', errMsg(err, 'Could not change the question.')); }
  };

  const runCsv = async () => {
    const { send, text } = csv;
    const body = { csvText: text };
    if (isPlatform && send.audience === 'ALL_COLLEGES') Object.assign(body, { audience: 'ALL_COLLEGES', domain: send.domain || undefined });
    else Object.assign(body, { audience: 'COLLEGE', tenantId: send.tenantId, departmentIds: send.departmentIds });
    setBusy(true);
    try {
      const res = await interviewService.creatorImport(body);
      setCsv({ ...csv, result: res });
      if (res.imported) { flash('ok', `${res.imported} question(s) uploaded and sent.`); load(1); setPage(1); }
    } catch (err) { flash('err', errMsg(err, 'Upload failed.')); } finally { setBusy(false); }
  };

  const saveAreas = async () => {
    try { const d = await interviewService.creatorSaveDomains(areas); setCtx({ ...ctx, domains: d }); setAreas(null); flash('ok', 'Subject areas saved.'); }
    catch (err) { flash('err', errMsg(err, 'Could not save subject areas.')); }
  };

  const setFilter = (patch) => { const next = { ...f, ...patch }; setF(next); setPage(1); load(1, next); };
  const pages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="container-fluid py-4" style={{ maxWidth: '1200px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}><i className="fa-solid fa-comments me-2" style={{ color: 'var(--c-brand)' }}></i>Interview Questions</h2>
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>
            {isPlatform
              ? 'Write practice interview questions for all colleges (by subject area) or for one college\'s departments.'
              : <>Write practice interview questions for <strong>{ctx.college.name}</strong> and choose which departments get them. Students see them in LMS → Career → Interview.</>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {isPlatform && <button type="button" className="btn btn-outline-secondary" onClick={() => setAreas(ctx.domains.map((d) => ({ ...d })))} data-testid="iq-areas">Subject areas</button>}
          <button type="button" className="btn btn-outline-primary" onClick={() => setCsv({ send: { ...defaultSend(), allowBlankDomain: true }, text: '', result: null })} data-testid="iq-csv">Upload CSV</button>
          <button type="button" className="btn btn-primary" onClick={openNew} data-testid="iq-add">+ Add question</button>
        </div>
      </div>

      {!isPlatform && !ctx.college.interviewPrepOn && (
        <div style={{ ...card, background: 'var(--c-warning-bg)', borderColor: '#FDE68A', marginBottom: '12px', fontSize: '13px' }} data-testid="iq-feature-off">
          <i className="fa-solid fa-triangle-exclamation me-2" style={{ color: 'var(--c-warning-fg)' }}></i>
          Interview Prep is switched off for {ctx.college.name}. You can still add questions; students see them once the college has Interview Prep.
        </div>
      )}
      {msg && <div style={{ ...card, marginBottom: '12px', fontSize: '13px', background: msg.type === 'ok' ? '#ECFDF5' : '#FEF2F2', borderColor: msg.type === 'ok' ? '#A7F3D0' : '#FECACA' }} data-testid="iq-msg">{msg.text}</div>}

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
        {isPlatform && (
          <select className="form-control" style={{ maxWidth: '230px' }} value={f.where} onChange={(e) => { if (e.target.value && e.target.value !== 'SHARED') loadDepts(e.target.value); setFilter({ where: e.target.value, departmentId: '' }); }} data-testid="iq-f-where">
            <option value="">Everything I can manage</option>
            <option value="SHARED">Shared with all colleges</option>
            {ctx.colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        {filterDepts.length > 0 && (
          <select className="form-control" style={{ maxWidth: '210px' }} value={f.departmentId} onChange={(e) => setFilter({ departmentId: e.target.value })} data-testid="iq-f-dept">
            <option value="">All departments</option>
            {filterDepts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <select className="form-control" style={{ maxWidth: '150px' }} value={f.type} onChange={(e) => setFilter({ type: e.target.value })}>
          <option value="ALL">All types</option><option value="MCQ">MCQ</option><option value="SHORT_ANSWER">Short answer</option><option value="HR">HR</option>
        </select>
        <select className="form-control" style={{ maxWidth: '150px' }} value={f.difficulty} onChange={(e) => setFilter({ difficulty: e.target.value })}>
          <option value="ALL">All levels</option><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
        </select>
        <select className="form-control" style={{ maxWidth: '140px' }} value={f.active} onChange={(e) => setFilter({ active: e.target.value })}>
          <option value="ALL">On and off</option><option value="true">On</option><option value="false">Off</option>
        </select>
        <input className="form-control" style={{ maxWidth: '220px' }} placeholder="Search question text" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && setFilter({})} data-testid="iq-f-search" />
      </div>

      <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
        <table className="table mb-0" style={{ fontSize: '13px' }} data-testid="iq-table">
          <thead><tr><th>Question</th><th>Type</th><th>Level</th><th>Sent to</th><th>Status</th><th /></tr></thead>
          <tbody>
            {!rows ? <tr><td colSpan={6} style={{ padding: '20px' }}>Loading…</td></tr> : rows.length === 0 ? (
              <tr><td colSpan={6} style={{ padding: '18px', color: 'var(--text-muted)' }}>No questions yet. Click &quot;+ Add question&quot; or upload a CSV.</td></tr>
            ) : rows.map((q) => (
              <tr key={q.id} data-q={q.questionText}>
                <td style={{ maxWidth: '420px' }}>{q.questionText}</td>
                <td>{TYPE_LABEL[q.type] || q.type}</td>
                <td>{q.difficulty.charAt(0) + q.difficulty.slice(1).toLowerCase()}</td>
                <td>{q.collegeName && isPlatform ? <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{q.collegeName}</div> : null}{q.audienceLabel}</td>
                <td>
                  <button type="button" className={`btn btn-sm ${q.isActive ? 'btn-outline-success' : 'btn-outline-secondary'}`} onClick={() => toggleActive(q)} data-testid="iq-toggle">
                    {q.isActive ? 'On' : 'Off'}
                  </button>
                </td>
                <td><button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openEdit(q)} data-testid="iq-edit">Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '10px', alignItems: 'center', fontSize: '13px' }}>
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page <= 1} onClick={() => { setPage(page - 1); load(page - 1); }}>Previous</button>
          Page {page} of {pages}
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page >= pages} onClick={() => { setPage(page + 1); load(page + 1); }}>Next</button>
        </div>
      )}

      {modal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 2000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '24px 12px', overflowY: 'auto' }} onClick={() => setModal(null)}>
          <div style={{ ...card, width: '100%', maxWidth: '720px', display: 'grid', gap: '12px' }} onClick={(e) => e.stopPropagation()} data-testid="iq-modal">
            <h3 style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>{modal.editing ? 'Edit question' : 'Add question'}</h3>
            <SendTo ctx={ctx} value={modal.send} onChange={(send) => setModal({ ...modal, send })} lockCollege={Boolean(modal.editing)} deptCache={deptCache} loadDepts={loadDepts} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={label}>Type</label>
                <select className="form-control" value={modal.form.type} onChange={(e) => setModal({ ...modal, form: { ...modal.form, type: e.target.value } })} data-testid="iq-type">
                  <option value="MCQ">MCQ (choose one answer)</option><option value="SHORT_ANSWER">Short answer</option><option value="HR">HR / behavioural</option>
                </select>
              </div>
              <div>
                <label style={label}>Level</label>
                <select className="form-control" value={modal.form.difficulty} onChange={(e) => setModal({ ...modal, form: { ...modal.form, difficulty: e.target.value } })} data-testid="iq-diff">
                  <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                </select>
              </div>
            </div>
            <div>
              <label style={label}>Question</label>
              <textarea className="form-control" rows={3} value={modal.form.questionText} onChange={(e) => setModal({ ...modal, form: { ...modal.form, questionText: e.target.value } })} data-testid="iq-text" />
            </div>
            {modal.form.type === 'MCQ' && (
              <div>
                <label style={label}>Options (tick the correct one)</label>
                {modal.form.options.map((o, i) => (
                  <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px' }}>
                    <input type="radio" name="correct" checked={Number(modal.form.correctOptionIndex) === i} onChange={() => setModal({ ...modal, form: { ...modal.form, correctOptionIndex: i } })} data-testid={`iq-correct-${i}`} />
                    <span style={{ fontWeight: 700, width: '16px' }}>{'ABCD'[i]}</span>
                    <input className="form-control" value={o} onChange={(e) => { const opts = [...modal.form.options]; opts[i] = e.target.value; setModal({ ...modal, form: { ...modal.form, options: opts } }); }} data-testid={`iq-opt-${i}`} />
                  </div>
                ))}
              </div>
            )}
            {modal.form.type !== 'MCQ' && (
              <div>
                <label style={label}>Model answer (shown to the student after answering)</label>
                <textarea className="form-control" rows={3} value={modal.form.modelAnswer} onChange={(e) => setModal({ ...modal, form: { ...modal.form, modelAnswer: e.target.value } })} data-testid="iq-model" />
              </div>
            )}
            <div>
              <label style={label}>Explanation (optional)</label>
              <textarea className="form-control" rows={2} value={modal.form.explanation} onChange={(e) => setModal({ ...modal, form: { ...modal.form, explanation: e.target.value } })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={label}>Skill tags (comma separated, optional)</label>
                <input className="form-control" value={modal.form.skillTags} onChange={(e) => setModal({ ...modal, form: { ...modal.form, skillTags: e.target.value } })} placeholder="e.g. java, sql" />
              </div>
              <div>
                <label style={label}>Job roles (comma separated, optional)</label>
                <input className="form-control" value={modal.form.targetRoles} onChange={(e) => setModal({ ...modal, form: { ...modal.form, targetRoles: e.target.value } })} placeholder="e.g. Software Engineer" />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setModal(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={save} data-testid="iq-save">{busy ? 'Saving…' : modal.editing ? 'Save changes' : 'Send question'}</button>
            </div>
          </div>
        </div>
      )}

      {csv && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 2000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '24px 12px', overflowY: 'auto' }} onClick={() => setCsv(null)}>
          <div style={{ ...card, width: '100%', maxWidth: '680px', display: 'grid', gap: '12px' }} onClick={(e) => e.stopPropagation()} data-testid="iq-csv-modal">
            <h3 style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>Upload questions from CSV</h3>
            <SendTo ctx={ctx} value={csv.send} onChange={(send) => setCsv({ ...csv, send })} deptCache={deptCache} loadDepts={loadDepts} />
            <div style={{ fontSize: '12.5px' }}>
              All rows go to the place chosen above.{' '}
              <button type="button" className="btn btn-link btn-sm p-0" onClick={() => interviewService.creatorTemplate().catch(() => flash('err', 'Could not download the template.'))}>Download the CSV template</button>
              {!isPlatform || csv.send.audience !== 'ALL_COLLEGES' ? ' (the domain column is not needed for departments).' : ''}
            </div>
            <input type="file" accept=".csv,text/csv" className="form-control" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setCsv({ ...csv, text: await file.text(), result: null }); }} data-testid="iq-csv-file" />
            <textarea rows={6} className="form-control" placeholder="Or paste CSV content here…" value={csv.text} onChange={(e) => setCsv({ ...csv, text: e.target.value, result: null })} data-testid="iq-csv-text" />
            {csv.result && (
              <div style={{ fontSize: '12.5px', padding: '10px', borderRadius: '8px', background: csv.result.errors?.length ? '#FEF2F2' : '#ECFDF5' }} data-testid="iq-csv-result">
                Uploaded: {csv.result.imported}
                {csv.result.errors?.length > 0 && <ul className="mb-0">{csv.result.errors.slice(0, 15).map((er, i) => <li key={i}>Row {er.row}: {er.message}</li>)}</ul>}
                {csv.result.errors?.length > 0 && csv.result.imported === 0 && <div>Nothing was uploaded. Fix the rows above and try again.</div>}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setCsv(null)}>Close</button>
              <button type="button" className="btn btn-primary" disabled={busy || !csv.text.trim()} onClick={runCsv} data-testid="iq-csv-run">{busy ? 'Uploading…' : 'Upload'}</button>
            </div>
          </div>
        </div>
      )}

      {areas && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 2000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '24px 12px', overflowY: 'auto' }} onClick={() => setAreas(null)}>
          <div style={{ ...card, width: '100%', maxWidth: '760px', display: 'grid', gap: '10px' }} onClick={(e) => e.stopPropagation()} data-testid="iq-areas-modal">
            <h3 style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>Subject areas</h3>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>Shared questions reach students whose programme code, programme name or department name contains one of the keywords.</div>
            {areas.map((d, idx) => (
              <div key={d.key} style={{ padding: '10px', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '10px' }}>
                <div style={{ fontWeight: 700, marginBottom: '6px' }}>{d.label} ({d.key})</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={label}>Programme keywords (comma separated)</label>
                    <input className="form-control" value={(d.programMatch || []).join(', ')} onChange={(e) => { const n = [...areas]; n[idx] = { ...d, programMatch: e.target.value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) }; setAreas(n); }} />
                  </div>
                  <div>
                    <label style={label}>Job roles (comma separated)</label>
                    <input className="form-control" value={(d.roles || []).join(', ')} onChange={(e) => { const n = [...areas]; n[idx] = { ...d, roles: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }; setAreas(n); }} />
                  </div>
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setAreas(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={saveAreas} data-testid="iq-areas-save">Save subject areas</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreatorInterviewQuestions;

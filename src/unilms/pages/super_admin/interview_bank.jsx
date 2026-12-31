import React, { useEffect, useState } from 'react';
import interviewService from '../../services/interview.service';

const SuperAdminInterviewBank = () => {
  const [tab, setTab] = useState('questions'); // 'questions' | 'domains'
  const [domains, setDomains] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);

  const [domainFilter, setDomainFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [diffFilter, setDiffFilter] = useState('ALL');
  const [activeFilter, setActiveFilter] = useState('ALL');

  // Add/edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    domain: 'PHARMACY',
    type: 'MCQ',
    difficulty: 'MEDIUM',
    questionText: '',
    targetRolesText: '',
    skillTagsText: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctOptionIndex: 0,
    modelAnswer: '',
    explanation: '',
  });

  // CSV Import modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvResult, setCsvResult] = useState(null);

  const loadData = async (targetPage = page) => {
    setLoading(true);
    try {
      const [doms, qRes] = await Promise.all([
        interviewService.getDomains(),
        interviewService.listQuestions({
          domain: domainFilter,
          type: typeFilter,
          difficulty: diffFilter,
          active: activeFilter === 'ALL' ? undefined : activeFilter,
          page: targetPage,
          limit: 20,
        }),
      ]);
      setDomains(Array.isArray(doms) ? doms : []);
      setQuestions(Array.isArray(qRes?.items) ? qRes.items : []);
      setTotal(Number(qRes?.total || 0));
    } catch (err) {
      setMsg({ type: 'err', text: err?.response?.data?.message || 'Failed to load interview bank.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(page);
  }, [domainFilter, typeFilter, diffFilter, activeFilter, page]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      domain: domains[0]?.key || 'PHARMACY',
      type: 'MCQ',
      difficulty: 'MEDIUM',
      questionText: '',
      targetRolesText: '',
      skillTagsText: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctOptionIndex: 0,
      modelAnswer: '',
      explanation: '',
    });
    setModalOpen(true);
  };

  const openEdit = (q) => {
    const opts = Array.isArray(q.options) ? q.options : [];
    setEditing(q);
    setForm({
      domain: q.domain,
      type: q.type,
      difficulty: q.difficulty,
      questionText: q.questionText,
      targetRolesText: (q.targetRoles || []).join(', '),
      skillTagsText: (q.skillTags || []).join(', '),
      optionA: opts[0] || '',
      optionB: opts[1] || '',
      optionC: opts[2] || '',
      optionD: opts[3] || '',
      correctOptionIndex: q.correctOptionIndex ?? 0,
      modelAnswer: q.modelAnswer || '',
      explanation: q.explanation || '',
    });
    setModalOpen(true);
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    const payload = {
      domain: form.domain,
      type: form.type,
      difficulty: form.difficulty,
      questionText: form.questionText,
      targetRoles: form.targetRolesText.split(',').map((s) => s.trim()).filter(Boolean),
      skillTags: form.skillTagsText.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
      options: form.type === 'MCQ' ? [form.optionA, form.optionB, form.optionC, form.optionD].filter(Boolean) : null,
      correctOptionIndex: form.type === 'MCQ' ? Number(form.correctOptionIndex) : null,
      modelAnswer: form.type === 'MCQ' ? null : form.modelAnswer,
      explanation: form.explanation || null,
    };
    try {
      if (editing) await interviewService.updateQuestion(editing.id, payload);
      else await interviewService.createQuestion(payload);
      setModalOpen(false);
      setMsg({ type: 'ok', text: editing ? 'Question updated.' : 'Question added.' });
      loadData(page);
    } catch (err) {
      setMsg({ type: 'err', text: err?.response?.data?.message || 'Failed to save question.' });
    }
  };

  const handleToggleActive = async (q) => {
    try {
      await interviewService.toggleQuestionActive(q.id, !q.isActive);
      loadData(page);
    } catch (err) {
      setMsg({ type: 'err', text: err?.response?.data?.message || 'Failed to update status.' });
    }
  };

  const handleImportCsv = async (e) => {
    e.preventDefault();
    try {
      const res = await interviewService.importCsv(csvText, false);
      setCsvResult(res);
      if (res.imported > 0) loadData(1);
    } catch (err) {
      setMsg({ type: 'err', text: err?.response?.data?.message || 'CSV import failed.' });
    }
  };

  const handleSaveDomains = async () => {
    try {
      await interviewService.saveDomains(domains);
      setMsg({ type: 'ok', text: 'Domains and roles saved.' });
    } catch (err) {
      setMsg({ type: 'err', text: err?.response?.data?.message || 'Failed to save domains.' });
    }
  };

  return (
    <div style={{ padding: '18px', maxWidth: '1240px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Interview Question Bank</h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>
            Interview questions.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={() => setTab(tab === 'questions' ? 'domains' : 'questions')}>
            {tab === 'questions' ? 'Edit Domains & Roles' : 'Back to Questions'}
          </button>
          {tab === 'questions' && (
            <>
              <button type="button" className="btn btn-outline" onClick={() => { setCsvOpen(true); setCsvResult(null); }}>
                Import CSV
              </button>
              <button type="button" className="btn btn-primary" onClick={openAdd}>
                + Add Question
              </button>
            </>
          )}
        </div>
      </div>

      {msg && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', background: msg.type === 'err' ? '#FEF2F2' : '#ECFDF5', color: msg.type === 'err' ? '#B91C1C' : '#047857', fontWeight: 600, fontSize: '13px' }}>
          {msg.text}
        </div>
      )}

      {tab === 'questions' ? (
        <div className="card" style={{ padding: '18px', borderRadius: '14px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <select value={domainFilter} onChange={(e) => { setPage(1); setDomainFilter(e.target.value); }} className="form-control" style={{ width: '180px' }}>
              <option value="ALL">All Domains</option>
              {domains.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </select>
            <select value={typeFilter} onChange={(e) => { setPage(1); setTypeFilter(e.target.value); }} className="form-control" style={{ width: '150px' }}>
              <option value="ALL">All Types</option>
              <option value="MCQ">MCQ</option>
              <option value="SHORT_ANSWER">Short Answer</option>
              <option value="HR">HR</option>
            </select>
            <select value={diffFilter} onChange={(e) => { setPage(1); setDiffFilter(e.target.value); }} className="form-control" style={{ width: '150px' }}>
              <option value="ALL">All Difficulties</option>
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
            <select value={activeFilter} onChange={(e) => { setPage(1); setActiveFilter(e.target.value); }} className="form-control" style={{ width: '140px' }}>
              <option value="ALL">All Status</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
            <span style={{ marginLeft: 'auto', alignSelf: 'center', fontSize: '12.5px', color: 'var(--c-text-muted)', fontWeight: 600 }}>
              Total: {total}
            </span>
          </div>

          {loading ? (
            <div style={{ padding: '18px', color: 'var(--c-text-muted)' }}>Loading…</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--c-border)', textAlign: 'left', color: 'var(--c-text-muted)' }}>
                    <th style={{ padding: '10px 8px' }}>Domain</th>
                    <th style={{ padding: '10px 8px' }}>Type / Diff</th>
                    <th style={{ padding: '10px 8px' }}>Question</th>
                    <th style={{ padding: '10px 8px' }}>Skills</th>
                    <th style={{ padding: '10px 8px' }}>Status</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {questions.map((q) => (
                    <tr key={q.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 700 }}>{q.domain}</td>
                      <td style={{ padding: '10px 8px' }}>{q.type} · {q.difficulty}</td>
                      <td style={{ padding: '10px 8px', maxWidth: '420px' }}>{q.questionText}</td>
                      <td style={{ padding: '10px 8px', color: 'var(--c-text)' }}>{(q.skillTags || []).join(', ') || '—'}</td>
                      <td style={{ padding: '10px 8px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: q.isActive ? '#166534' : '#64748b' }}>
                          {q.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button type="button" className="btn btn-sm btn-outline me-2" onClick={() => openEdit(q)}>Edit</button>
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => handleToggleActive(q)}>
                          {q.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card" style={{ padding: '18px', borderRadius: '14px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'grid', gap: '12px' }}>
          {domains.map((d, idx) => (
            <div key={d.key} style={{ padding: '12px', border: '1px solid var(--c-border)', borderRadius: '10px', display: 'grid', gap: '8px' }}>
              <div style={{ fontWeight: 700 }}>{d.label} ({d.key})</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: 700 }}>Program Match Keywords (comma separated)</label>
                  <input
                    className="form-control"
                    value={(d.programMatch || []).join(', ')}
                    onChange={(e) => {
                      const next = [...domains];
                      next[idx] = { ...d, programMatch: e.target.value.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean) };
                      setDomains(next);
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: 700 }}>Target Roles (comma separated)</label>
                  <input
                    className="form-control"
                    value={(d.roles || []).join(', ')}
                    onChange={(e) => {
                      const next = [...domains];
                      next[idx] = { ...d, roles: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) };
                      setDomains(next);
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
          <div>
            <button type="button" className="btn btn-primary" onClick={handleSaveDomains}>Save Domains &amp; Roles</button>
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div onClick={() => setModalOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', background: 'var(--c-surface)', borderRadius: '14px', padding: '22px' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700 }}>{editing ? 'Edit Question' : 'Add Question'}</h3>
            <form onSubmit={handleSaveQuestion} style={{ display: 'grid', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                <select className="form-control" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })}>
                  {domains.map((d) => <option key={d.key} value={d.key}>{d.key}</option>)}
                </select>
                <select className="form-control" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  <option value="MCQ">MCQ</option>
                  <option value="SHORT_ANSWER">SHORT_ANSWER</option>
                  <option value="HR">HR</option>
                </select>
                <select className="form-control" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
                  <option value="EASY">EASY</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HARD">HARD</option>
                </select>
              </div>
              <textarea required rows={3} className="form-control" placeholder="Question text" value={form.questionText} onChange={(e) => setForm({ ...form, questionText: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input className="form-control" placeholder="Target roles (comma separated)" value={form.targetRolesText} onChange={(e) => setForm({ ...form, targetRolesText: e.target.value })} />
                <input className="form-control" placeholder="Skill tags (comma separated)" value={form.skillTagsText} onChange={(e) => setForm({ ...form, skillTagsText: e.target.value })} />
              </div>
              {form.type === 'MCQ' ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <input required className="form-control" placeholder="Option A" value={form.optionA} onChange={(e) => setForm({ ...form, optionA: e.target.value })} />
                    <input required className="form-control" placeholder="Option B" value={form.optionB} onChange={(e) => setForm({ ...form, optionB: e.target.value })} />
                    <input className="form-control" placeholder="Option C" value={form.optionC} onChange={(e) => setForm({ ...form, optionC: e.target.value })} />
                    <input className="form-control" placeholder="Option D" value={form.optionD} onChange={(e) => setForm({ ...form, optionD: e.target.value })} />
                  </div>
                  <select className="form-control" value={form.correctOptionIndex} onChange={(e) => setForm({ ...form, correctOptionIndex: Number(e.target.value) })}>
                    <option value={0}>Correct: Option A</option>
                    <option value={1}>Correct: Option B</option>
                    <option value={2}>Correct: Option C</option>
                    <option value={3}>Correct: Option D</option>
                  </select>
                </>
              ) : (
                <textarea required rows={3} className="form-control" placeholder="Model answer" value={form.modelAnswer} onChange={(e) => setForm({ ...form, modelAnswer: e.target.value })} />
              )}
              <textarea rows={2} className="form-control" placeholder="Explanation (optional)" value={form.explanation} onChange={(e) => setForm({ ...form, explanation: e.target.value })} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Modal */}
      {csvOpen && (
        <div onClick={() => setCsvOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '640px', background: 'var(--c-surface)', borderRadius: '14px', padding: '22px' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 700 }}>Import Questions CSV</h3>
            <p style={{ fontSize: '12.5px', color: 'var(--c-text-muted)', margin: '0 0 10px' }}>
              Columns: domain, targetRoles (|), skillTags (|), type, difficulty, questionText, optionA, optionB, optionC, optionD, correctOption (A-D), modelAnswer, explanation
            </p>
            <form onSubmit={handleImportCsv} style={{ display: 'grid', gap: '10px' }}>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const r = new FileReader();
                    r.onload = () => setCsvText(String(r.result || ''));
                    r.readAsText(file);
                  }
                }}
              />
              <textarea rows={6} className="form-control" placeholder="Or paste CSV content here…" value={csvText} onChange={(e) => setCsvText(e.target.value)} />
              {csvResult && (
                <div style={{ fontSize: '12.5px', padding: '10px', borderRadius: '8px', background: csvResult.errors?.length ? '#FEF2F2' : '#ECFDF5' }}>
                  <div><strong>Imported:</strong> {csvResult.imported}</div>
                  {csvResult.errors?.length > 0 && (
                    <ul style={{ margin: '6px 0 0', paddingLeft: '18px', color: 'var(--c-danger-fg)' }}>
                      {csvResult.errors.map((er, i) => <li key={i}>Row {er.row}: {er.message}</li>)}
                    </ul>
                  )}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setCsvOpen(false)}>Close</button>
                <button type="submit" className="btn btn-primary">Import</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminInterviewBank;

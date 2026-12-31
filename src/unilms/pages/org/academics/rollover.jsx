import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import academicsService from '../../../services/academics.service';
import { notify, confirmDialog } from '../../../utils/notify';

const STATUS_STYLE = {
  done: { bg: '#DCFCE7', color: '#166534', icon: 'fa-circle-check', label: 'Done' },
  pending: { bg: '#FEF3C7', color: 'var(--c-warning-fg)', icon: 'fa-hourglass-half', label: 'To do' },
};
const ACTION_STYLE = {
  OK: { color: '#166534', label: 'In place' },
  PROMOTE: { color: 'var(--c-warning-fg)', label: 'Promote' },
  GRADUATE: { color: 'var(--c-brand)', label: 'Mark as graduated' },
  CHECK: { color: 'var(--c-danger-fg)', label: 'Check by hand' },
};

const nextYearName = (name) => {
  const m = /^(\d{4})(\s*[-–]\s*)(\d{2,4})$/.exec(String(name || '').trim());
  if (!m) return '';
  const a = Number(m[1]) + 1;
  const b = m[3].length === 2 ? String((Number(m[3]) + 1) % 100).padStart(2, '0') : String(Number(m[3]) + 1);
  return `${a}${m[2]}${b}`;
};

/**
 * MY3: Year-end rollover. A checklist of everything a college does each June/July, in order,
 * with links to the screens that do each step. Nothing happens without a click.
 */
const OrgAcademicsRollover = () => {
  const [years, setYears] = useState([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [increasePct, setIncreasePct] = useState('0');
  const [feePreview, setFeePreview] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    academicsService.getAcademicYears().then((res) => {
      const list = Array.isArray(res) ? res : (res?.data || []);
      setYears(list);
      const active = list.find((y) => String(y.status || '').toLowerCase() === 'active') || list[0];
      if (active) {
        setFrom(active.name);
        setTo(nextYearName(active.name));
      }
    }).catch(() => setYears([]));
  }, []);

  const load = async () => {
    if (!from || !to) return;
    setLoading(true);
    try {
      setStatus(await academicsService.getRollover(from, to));
    } catch (err) {
      setStatus(null);
      notify(err?.response?.data?.message || 'Could not load the checklist.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); setFeePreview(null); }, [from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  const doneCount = useMemo(() => (status?.steps || []).filter((s) => s.status === 'done').length, [status]);

  const previewFees = async () => {
    setBusy(true);
    try {
      setFeePreview(await academicsService.rolloverCopyFees({ from, to, increasePct: Number(increasePct || 0), preview: true }));
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not prepare the fee copy.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const copyFees = async () => {
    const ok = await confirmDialog({
      title: 'Copy fee structures',
      message: `Create ${feePreview?.count || 0} fee structure(s) for the new intake batch${Number(increasePct) ? ` with a ${increasePct}% increase` : ''}? Structures that already exist are not touched.`,
      confirmText: 'Copy',
      variant: 'primary',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await academicsService.rolloverCopyFees({ from, to, increasePct: Number(increasePct || 0) });
      notify(`${res?.count || 0} fee structure(s) created. Check them in the Fee Matrix.`, 'success');
      setFeePreview(null);
      await load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not copy the fee structures.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const activate = async () => {
    const targetYear = years?.find?.((y) => y.name === to);
    const currentYear = years?.find?.((y) => y.name === from);
    const now = new Date();
    const targetStart = targetYear?.startDate ? new Date(targetYear.startDate) : null;
    const currentEnd = currentYear?.endDate ? new Date(currentYear.endDate) : null;
    const fmt = (d) => d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' });
    const earlyWarnings = [];
    if (targetStart && targetStart > now) {
      earlyWarnings.push(`${to} has not begun yet (starts ${fmt(targetStart)}).`);
    }
    if (currentEnd && currentEnd > now) {
      earlyWarnings.push(`${from} runs until ${fmt(currentEnd)}.`);
    }
    const ok = await confirmDialog({
      title: earlyWarnings.length ? `Early Start Warning — ${to}` : `Start ${to}`,
      message: `${earlyWarnings.length ? `Warning: ${earlyWarnings.join(' ')} ` : ''}Make ${to} the active and default academic year for everyone? ${from} becomes inactive. Do this only after promotions and results are done.`,
      confirmText: `Start ${to}`,
      variant: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await academicsService.rolloverActivate(to);
      notify(`${to} is now the active and default academic year.`, 'success');
      await load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not activate the new year.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const card = { background: 'var(--c-surface)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', padding: '18px 20px', marginBottom: '16px' };

  return (
    <section className="view-section active">
      <div style={card}>
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>Year-End Rollover</h2>
        <p style={{ margin: '4px 0 12px', fontSize: '13px', color: 'var(--c-text-muted)' }}>
          Steps to move to the next academic year.
        </p>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>Year ending</label>
          <select className="form-control" style={{ width: 'auto', minWidth: '160px' }} value={from} onChange={(e) => { setFrom(e.target.value); setTo(nextYearName(e.target.value)); }}>
            {years.map((y) => <option key={y.id} value={y.name}>{y.name}</option>)}
          </select>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>New year</label>
          <input className="form-control" style={{ width: '140px' }} value={to} onChange={(e) => setTo(e.target.value)} />
          {status && <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--c-brand)' }}>{doneCount} of {status.steps.length} steps done</span>}
        </div>
      </div>

      {loading && <div style={card}>Checking…</div>}

      {status && !loading && (
        <>
          <div style={card}>
            {status.steps.map((s, i) => {
              const st = STATUS_STYLE[s.status] || STATUS_STYLE.pending;
              return (
                <div key={s.key} style={{ display: 'flex', gap: '12px', padding: '12px 0', borderTop: i ? '1px solid #f1f5f9' : 'none', alignItems: 'flex-start' }}>
                  <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700 }}>{s.title}</span>
                      <span style={{ background: st.bg, color: st.color, fontSize: '12px', fontWeight: 700, padding: '2px 8px', borderRadius: '6px' }}>
                        <i className={`fa-solid ${st.icon} me-1`}></i>{st.label}
                      </span>
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--c-text)', marginTop: '3px' }}>{s.detail}</div>

                    {s.key === 'fees' && (
                      <div style={{ marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <label style={{ fontSize: '12.5px' }}>Increase %</label>
                        <input type="number" min="0" max="100" className="form-control" style={{ width: '90px' }} value={increasePct} onChange={(e) => { setIncreasePct(e.target.value); setFeePreview(null); }} />
                        <button type="button" className="btn btn-outline" disabled={busy} onClick={previewFees}>Preview copy</button>
                        {feePreview && feePreview.count > 0 && (
                          <button type="button" className="btn btn-primary" disabled={busy} onClick={copyFees}>Copy {feePreview.count} structure(s)</button>
                        )}
                        {feePreview && feePreview.count === 0 && <span style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>Nothing to copy (already there, or no fees for the previous intake).</span>}
                      </div>
                    )}
                    {s.key === 'fees' && feePreview?.rows?.length > 0 && (
                      <table className="data-table" style={{ marginTop: '8px', width: '100%', fontSize: '12.5px' }}>
                        <thead><tr><th>Program</th><th>Batch</th><th>Term</th><th>Year</th><th style={{ textAlign: 'right' }}>Total (₹)</th></tr></thead>
                        <tbody>
                          {feePreview.rows.map((r, idx) => (
                            <tr key={idx}><td>{r.program}</td><td>{r.batch}</td><td>{r.semester ?? '—'}</td><td>{r.academicYear}</td><td style={{ textAlign: 'right' }}>{Number(r.totalAmount).toLocaleString('en-IN')}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {s.key === 'activate' && s.status !== 'done' && (
                      <button type="button" className="btn btn-primary" style={{ marginTop: '8px' }} disabled={busy} onClick={activate}>Start {to}</button>
                    )}
                    {s.key === 'intake' && s.status !== 'done' && (
                      <div style={{ marginTop: '6px' }}>
                        <Link to="/unilms/org/academics/cohorts?clone=1" style={{ fontSize: '12.5px', fontWeight: 700, color: '#0369A1' }}>Create from previous batch (copies sections, fees, allocations, timetable) →</Link>
                      </div>
                    )}
                    {s.link && (
                      <div style={{ marginTop: '6px' }}>
                        <Link to={s.link} style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--c-brand)' }}>Open the screen →</Link>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={card}>
            <h3 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 700 }}>Batches in {status.to}</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ width: '100%', fontSize: '13px' }}>
                <thead><tr><th>Batch</th><th>Program</th><th>Now</th><th>Should be in {status.to}</th><th>Action</th></tr></thead>
                <tbody>
                  {status.batches.map((b) => {
                    const a = ACTION_STYLE[b.action] || ACTION_STYLE.CHECK;
                    return (
                      <tr key={b.cohortId}>
                        <td>{b.name}</td><td>{b.program}</td><td>{b.current}</td><td>{b.expected}</td>
                        <td style={{ color: a.color, fontWeight: 700 }}>{a.label}</td>
                      </tr>
                    );
                  })}
                  {status.batches.length === 0 && <tr><td colSpan="5" style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>No batches.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

export default OrgAcademicsRollover;

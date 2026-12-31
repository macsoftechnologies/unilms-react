import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import interviewService from '../../../../services/interview.service';
import { useTenant } from '../../../../context/TenantContext';
import { isLmsFeatureOn } from '../../../../utils/lmsFeatures';
import FeatureOff from '../../FeatureOff';

// Interview Practice Studio: the student picks a department's question set (own department first),
// sets up the interview and starts. Colleges can limit students to their own department.

const STYLES = `
.ivp { --ivp-ink: var(--text-main, #0d1b3e); --ivp-muted: var(--text-muted, #5b6b86); --ivp-surface: var(--surface, #ffffff); --ivp-line: var(--border, #e4e9f2); }
[data-theme="dark"] .ivp, .dark-mode .ivp { --ivp-ink: #eef2ff; --ivp-muted: #a5b0c8; --ivp-surface: #111a2e; --ivp-line: #24304a; }
.ivp { max-width: 1180px; margin: 0 auto; padding: 6px 0 32px; display: grid; gap: 20px; color: var(--ivp-ink); }
@keyframes ivpUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes ivpFloat { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(18px,-14px) scale(1.08); } }
@keyframes ivpBob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes ivpShine { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@keyframes ivpPing { 0% { transform: scale(.85); opacity: .7; } 100% { transform: scale(1.6); opacity: 0; } }
.ivp-up { animation: ivpUp .55s cubic-bezier(.2,.7,.2,1) both; }
.ivp-hero { position: relative; overflow: hidden; border-radius: 26px; padding: 30px 32px; color: #fff;
  background: radial-gradient(1200px 400px at 10% -20%, rgba(255,255,255,.18), transparent 60%), linear-gradient(125deg, #312e81 0%, #4f46e5 38%, #7c3aed 68%, #0891b2 100%);
  box-shadow: 0 24px 60px -20px rgba(79,70,229,.55); display: grid; grid-template-columns: minmax(0,1.5fr) minmax(220px,1fr); gap: 24px; align-items: center; }
.ivp-blob { position: absolute; border-radius: 50%; filter: blur(40px); opacity: .55; animation: ivpFloat 9s ease-in-out infinite; pointer-events: none; }
.ivp-eyebrow { display: inline-flex; gap: 8px; align-items: center; padding: 6px 12px; border-radius: 999px; background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.25); font-size: 12px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; backdrop-filter: blur(6px); }
.ivp-h1 { font-size: clamp(24px, 3.2vw, 34px); font-weight: 900; line-height: 1.12; margin: 14px 0 8px; letter-spacing: -.02em; }
.ivp-h1 span { background: linear-gradient(90deg, #fde68a, #a7f3d0, #bae6fd, #fde68a); background-size: 200% auto; -webkit-background-clip: text; background-clip: text; color: transparent; animation: ivpShine 6s linear infinite; }
.ivp-stats { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; }
.ivp-stat { padding: 10px 14px; border-radius: 16px; background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.22); backdrop-filter: blur(8px); min-width: 108px; }
.ivp-stat b { display: block; font-size: 20px; font-weight: 900; }
.ivp-stat small { font-size: 12px; font-weight: 700; opacity: .85; }
.ivp-bot { position: relative; justify-self: center; animation: ivpBob 4s ease-in-out infinite; }
.ivp-bot img { width: 170px; height: 170px; object-fit: cover; border-radius: 28px; border: 4px solid rgba(255,255,255,.35); box-shadow: 0 20px 40px rgba(15,23,42,.35); }
.ivp-bubble { position: absolute; left: -38px; top: -14px; background: #fff; color: #3730a3; font-weight: 900; font-size: 13px; padding: 9px 14px; border-radius: 16px 16px 16px 4px; box-shadow: 0 10px 24px rgba(15,23,42,.25); white-space: nowrap; }
.ivp-main { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 20px; align-items: start; }
@media (max-width: 980px) { .ivp-main { grid-template-columns: 1fr; } .ivp-hero { grid-template-columns: 1fr; } .ivp-bot { display: none; } }
.ivp-panel { background: var(--ivp-surface); border: 1px solid var(--ivp-line); border-radius: 22px; padding: 22px; box-shadow: 0 10px 30px -18px rgba(15,23,42,.25); }
.ivp-step { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
.ivp-step-n { width: 34px; height: 34px; border-radius: 12px; display: grid; place-items: center; font-weight: 900; color: #fff; background: linear-gradient(135deg, #6366f1, #8b5cf6); box-shadow: 0 8px 18px -6px rgba(99,102,241,.7); }
.ivp-step-t { margin: 0; font-size: 18px; font-weight: 900; letter-spacing: -.01em; }
.ivp-step p { margin: 2px 0 0; font-size: 12.5px; color: var(--ivp-muted); font-weight: 600; }
.ivp-mine { display: block; position: relative; border-radius: 22px; padding: 22px; color: #fff; cursor: pointer; overflow: hidden; border: 0; text-align: left; width: 100%; transition: transform .25s, box-shadow .25s; }
.ivp-mine:hover { transform: translateY(-3px); }
.ivp-mine .ivp-glass { width: 58px; height: 58px; border-radius: 18px; display: grid; place-items: center; font-size: 24px; background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.3); backdrop-filter: blur(6px); flex-shrink: 0; }
.ivp-badge { display: inline-flex; gap: 6px; align-items: center; font-size: 12px; font-weight: 900; letter-spacing: .1em; text-transform: uppercase; padding: 4px 10px; border-radius: 999px; background: rgba(255,255,255,.2); border: 1px solid rgba(255,255,255,.3); }
.ivp-chip { display: inline-flex; gap: 6px; align-items: center; font-size: 12px; font-weight: 800; padding: 5px 10px; border-radius: 999px; }
.ivp-check { position: absolute; top: 14px; right: 14px; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: #16a34a; font-size: 14px; box-shadow: 0 6px 16px rgba(0,0,0,.2); }
.ivp-check::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 2px solid #fff; animation: ivpPing 1.6s ease-out infinite; }
.ivp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(205px, 1fr)); gap: 14px; }
.ivp-card { position: relative; text-align: left; display: flex; flex-direction: column; justify-content: flex-start; align-items: stretch; border-radius: 18px; padding: 0; overflow: hidden; cursor: pointer; background: var(--ivp-surface); border: 1.5px solid var(--ivp-line); transition: transform .22s, box-shadow .22s, border-color .22s; color: var(--ivp-ink); }
.ivp-card:hover:not(:disabled) { transform: translateY(-4px); box-shadow: 0 18px 30px -18px rgba(79,70,229,.55); }
.ivp-card:disabled { cursor: not-allowed; opacity: .55; filter: grayscale(.6); }
.ivp-card.sel { border-color: transparent; box-shadow: 0 0 0 3px #6366f1, 0 18px 34px -16px rgba(99,102,241,.7); }
.ivp-band { height: 74px; position: relative; display: flex; align-items: flex-end; padding: 0 14px 10px; }
.ivp-band i.ic { position: absolute; right: 12px; top: 10px; font-size: 34px; color: rgba(255,255,255,.35); }
.ivp-band .ivp-mini { width: 40px; height: 40px; border-radius: 12px; background: rgba(255,255,255,.95); display: grid; place-items: center; font-size: 17px; box-shadow: 0 6px 14px rgba(0,0,0,.18); transform: translateY(22px); }
.ivp-card-body { padding: 26px 14px 14px; }
.ivp-card-t { margin: 0; font-size: 14.5px; font-weight: 900; }
.ivp-card-body .sub { font-size: 12px; color: var(--ivp-muted); font-weight: 700; margin-top: 2px; }
.ivp-meter { height: 6px; border-radius: 999px; background: var(--ivp-line); overflow: hidden; margin-top: 10px; }
.ivp-meter > span { display: block; height: 100%; border-radius: 999px; }
.ivp-note { display: flex; gap: 10px; align-items: center; padding: 11px 14px; border-radius: 14px; font-size: 12.5px; font-weight: 700; }
.ivp-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.ivp-tile { justify-content: flex-start; text-align: left; border-radius: 16px; padding: 13px 14px; border: 1.5px solid var(--ivp-line); background: var(--ivp-surface); color: var(--ivp-ink); cursor: pointer; transition: all .2s; display: flex; gap: 11px; align-items: flex-start; }
.ivp-tile:hover:not(:disabled) { border-color: #a5b4fc; transform: translateY(-2px); }
.ivp-tile:disabled { opacity: .45; cursor: not-allowed; }
.ivp-tile.on { border-color: #6366f1; background: linear-gradient(135deg, rgba(99,102,241,.10), rgba(139,92,246,.08)); box-shadow: 0 10px 22px -14px rgba(99,102,241,.8); }
.ivp-tile .ti { width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; flex-shrink: 0; font-size: 15px; }
.ivp-tile b { display: block; font-size: 13.5px; font-weight: 900; }
.ivp-tile small { display: block; font-size: 12px; color: var(--ivp-muted); font-weight: 600; margin-top: 2px; line-height: 1.35; }
.ivp-pills { display: flex; gap: 8px; flex-wrap: wrap; }
.ivp-pill { padding: 9px 16px; border-radius: 999px; border: 1.5px solid var(--ivp-line); background: var(--ivp-surface); color: var(--ivp-ink); font-weight: 800; font-size: 13px; cursor: pointer; transition: all .2s; }
.ivp-pill.on { color: #fff; border-color: transparent; background: linear-gradient(135deg, #6366f1, #8b5cf6); box-shadow: 0 8px 18px -8px rgba(99,102,241,.9); }
.ivp-label { font-size: 12px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; color: var(--ivp-muted); margin: 16px 0 8px; }
.ivp-select { width: 100%; padding: 11px 14px; border-radius: 14px; border: 1.5px solid var(--ivp-line); background-color: var(--ivp-surface); background-repeat: no-repeat; background-position: right 12px center; background-size: 16px; color: var(--ivp-ink); font-weight: 700; font-size: 13.5px; }
.ivp-launch { margin-top: 18px; border-radius: 20px; padding: 16px 18px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; background: linear-gradient(135deg, rgba(99,102,241,.08), rgba(8,145,178,.08)); border: 1px dashed #a5b4fc; }
.ivp-go { border: 0; border-radius: 999px; padding: 14px 26px; font-weight: 900; font-size: 15px; color: #fff; cursor: pointer; background: linear-gradient(135deg, #4f46e5, #7c3aed 55%, #0891b2); background-size: 200% auto; box-shadow: 0 14px 28px -12px rgba(79,70,229,.9); transition: background-position .5s, transform .2s; display: inline-flex; gap: 10px; align-items: center; }
.ivp-go:hover:not(:disabled) { background-position: right center; transform: translateY(-2px); }
.ivp-go:disabled { opacity: .55; cursor: not-allowed; }
.ivp-go i { transition: transform .25s; }
.ivp-go:hover:not(:disabled) i { transform: translateX(4px); }
.ivp-side { display: grid; gap: 16px; }
.ivp-tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
.ivp-tbl th { text-align: left; padding: 10px 8px; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--ivp-muted); border-bottom: 1px solid var(--ivp-line); }
.ivp-tbl td { padding: 11px 8px; border-bottom: 1px solid var(--ivp-line); }

.ivp-chip.c-dept { background: #eef2ff; color: #4338ca; } .ivp-chip.c-common { background: #ecfeff; color: #0e7490; } .ivp-chip.c-hr { background: #fdf2f8; color: #be185d; }
.ivp-chip.c-light { background: rgba(255,255,255,.2); color: #fff; } .ivp-chip.c-good { background: #dcfce7; color: #15803d; } .ivp-chip.c-warn { background: #fef3c7; color: #b45309; } .ivp-chip.c-grad { color: #fff; }
/* The app's dark theme greys every <span>; keep this page's colours. */
body.dark-mode .ivp span:not(.ivp-chip) { color: inherit !important; }
body.dark-mode .ivp .ivp-chip.c-dept { background: rgba(99,102,241,.2) !important; color: #c7d2fe !important; }
body.dark-mode .ivp .ivp-chip.c-common { background: rgba(6,182,212,.18) !important; color: #a5f3fc !important; }
body.dark-mode .ivp .ivp-chip.c-hr { background: rgba(236,72,153,.18) !important; color: #fbcfe8 !important; }
body.dark-mode .ivp .ivp-chip.c-light, body.dark-mode .ivp .ivp-chip.c-grad { color: #fff !important; }
body.dark-mode .ivp .ivp-chip.c-good { background: rgba(34,197,94,.18) !important; color: #bbf7d0 !important; }
body.dark-mode .ivp .ivp-chip.c-warn { background: rgba(245,158,11,.18) !important; color: #fde68a !important; }
body.dark-mode .ivp-hero small, body.dark-mode .ivp-hero b, body.dark-mode .ivp-hero div, body.dark-mode .ivp-mine div { color: #fff !important; }
body.dark-mode .ivp .ivp-bubble { color: #3730a3 !important; }
body.dark-mode .ivp .ivp-h1 span { color: transparent !important; }
.ivp .ivp-select { background-repeat: no-repeat !important; background-position: right 12px center !important; background-size: 16px !important; padding-right: 36px; }
body.dark-mode .ivp .ivp-note.warn { background: rgba(245,158,11,.12) !important; border-color: rgba(245,158,11,.35) !important; color: #fde68a !important; }
@media (max-width: 560px) { .ivp-tiles { grid-template-columns: 1fr; } .ivp-hero { padding: 22px 20px; } .ivp-panel { padding: 16px; } .ivp-launch .ivp-go { width: 100%; justify-content: center; } }
`;

// Department look: icon + colours from its name.
const LOOKS = [
  { test: /comput|cse|software|\bit\b|information|data|ai\b|mca|bca/i, icon: 'fa-laptop-code', g: ['#4f46e5', '#06b6d4'] },
  { test: /electronic|ece|communication|vlsi|embedded/i, icon: 'fa-microchip', g: ['#7c3aed', '#ec4899'] },
  { test: /electrical|eee|power/i, icon: 'fa-bolt', g: ['#f59e0b', '#ef4444'] },
  { test: /mechan|auto|production/i, icon: 'fa-gears', g: ['#0f766e', '#22c55e'] },
  { test: /civil|struct|construct|architect/i, icon: 'fa-helmet-safety', g: ['#b45309', '#f97316'] },
  { test: /pharm/i, icon: 'fa-capsules', g: ['#db2777', '#8b5cf6'] },
  { test: /manage|mba|bba|commerce|finance|business/i, icon: 'fa-briefcase', g: ['#1d4ed8', '#0ea5e9'] },
  { test: /science|physics|chem|bio|math/i, icon: 'fa-flask', g: ['#0891b2', '#10b981'] },
  { test: /english|arts|human|language|social/i, icon: 'fa-feather-pointed', g: ['#9333ea', '#f43f5e'] },
];
const FALLBACK = [['#6366f1', '#a855f7'], ['#0ea5e9', '#22c55e'], ['#f43f5e', '#f59e0b'], ['#14b8a6', '#6366f1']];
const lookFor = (name = '', code = '') => {
  const hay = `${name} ${code}`;
  const hit = LOOKS.find((l) => l.test.test(hay));
  if (hit) return hit;
  const h = [...hay].reduce((a, c) => a + c.charCodeAt(0), 0);
  return { icon: 'fa-graduation-cap', g: FALLBACK[h % FALLBACK.length] };
};
const grad = (g, deg = 135) => `linear-gradient(${deg}deg, ${g[0]}, ${g[1]})`;

const TYPES = [
  { key: 'TECHNICAL', label: 'Technical', hint: 'Subject questions with instant scoring', icon: 'fa-code', c: ['#e0e7ff', '#4338ca'] },
  { key: 'MIXED', label: 'Mixed', hint: 'Mostly technical + a couple of HR', icon: 'fa-shuffle', c: ['#cffafe', '#0e7490'] },
  { key: 'HR', label: 'HR', hint: 'Tell-me-about-yourself style, self-rated', icon: 'fa-handshake', c: ['#fce7f3', '#be185d'] },
];
const LENGTHS = [
  { key: 10, label: '10 questions', hint: 'Quick round · about 10 min', icon: 'fa-stopwatch', c: ['#dcfce7', '#15803d'] },
  { key: 20, label: '20 questions', hint: 'Full mock · about 20 min', icon: 'fa-hourglass-half', c: ['#fef3c7', '#b45309'] },
];

const Donut = ({ pct }) => {
  const v = pct != null ? Math.max(0, Math.min(100, Number(pct))) : 0;
  const r = 38; const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: 104, height: 104, flexShrink: 0 }}>
      <svg width="104" height="104" viewBox="0 0 96 96">
        <defs><linearGradient id="ivpDonut" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#6366f1" /><stop offset="100%" stopColor="#06b6d4" /></linearGradient></defs>
        <circle cx="48" cy="48" r={r} fill="none" stroke="var(--ivp-line)" strokeWidth="9" />
        <circle cx="48" cy="48" r={r} fill="none" stroke="url(#ivpDonut)" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} transform="rotate(-90 48 48)" style={{ transition: 'stroke-dashoffset 1s ease' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 20 }}>{pct != null ? `${v}%` : '—'}</div>
    </div>
  );
};

const InterviewPrepHome = () => {
  const navigate = useNavigate();
  const { currentTenant, tenant } = useTenant();
  const activeTenant = currentTenant || tenant;

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [featureBlocked, setFeatureBlocked] = useState(false);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState(null);
  const [sets, setSets] = useState(null);
  const [deptId, setDeptId] = useState(null);
  const [targetRole, setTargetRole] = useState('');
  const [type, setType] = useState('TECHNICAL');
  const [length, setLength] = useState(10);
  const [difficulty, setDifficulty] = useState('AUTO');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [p, h, d] = await Promise.all([
          interviewService.getMyProfile(),
          interviewService.getMySessions(),
          interviewService.getMyDepartments().catch(() => null),
        ]);
        if (!alive) return;
        setProfile(p); setHistory(h); setSets(d);
        const first = d?.cards?.find((c) => c.isMine) || d?.cards?.[0] || null;
        setDeptId(first?.id || null);
        const roles = first?.roles?.length ? first.roles : p?.roles;
        if (Array.isArray(roles) && roles.length) setTargetRole(roles[0]);
      } catch (err) {
        if (!alive) return;
        if (err?.response?.data?.error === 'LMS_FEATURE_OFF') setFeatureBlocked(true);
        else setError(err?.response?.data?.message || 'Failed to load Interview Prep.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const cards = sets?.cards || [];
  const mine = cards.find((c) => c.isMine) || null;
  const others = cards.filter((c) => !c.isMine);
  const selected = cards.find((c) => c.id === deptId) || null;
  const roles = (selected?.roles?.length ? selected.roles : profile?.roles) || ['Graduate Trainee'];
  const maxTotal = Math.max(1, ...cards.map((c) => c.totalQuestions || 0));

  const avail = useMemo(() => {
    if (!selected) return { technical: null, hr: null };
    return {
      technical: selected.departmentQuestions.technical + selected.commonQuestions.technical,
      hr: selected.departmentQuestions.hr + selected.commonQuestions.hr,
    };
  }, [selected]);
  const typeCount = type === 'HR' ? avail.hr : type === 'TECHNICAL' ? avail.technical : avail.technical == null ? null : avail.technical + Math.min(2, avail.hr);
  const typeOk = (k) => avail.technical == null || (k === 'HR' ? avail.hr > 0 : avail.technical > 0);

  useEffect(() => { if (!typeOk(type)) { const ok = TYPES.find((t) => typeOk(t.key)); if (ok) setType(ok.key); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [deptId, sets]);

  if (featureBlocked) return <FeatureOff featureName="Interview Prep" />;

  const pick = (c) => {
    setDeptId(c.id);
    const r = c.roles?.length ? c.roles : profile?.roles;
    if (Array.isArray(r) && r.length && !r.includes(targetRole)) setTargetRole(r[0]);
  };

  const handleStart = async () => {
    setError(''); setStarting(true);
    try {
      const res = await interviewService.createSession({ targetRole, type, length: Number(length), difficulty, ...(deptId ? { departmentId: deptId } : {}) });
      navigate(`/unilms/lms/career/interview/session/${res.sessionId}`);
    } catch (err) {
      if (err?.response?.data?.error === 'LMS_FEATURE_OFF') setFeatureBlocked(true);
      else setError(err?.response?.data?.message || 'Could not start the practice interview.');
    } finally { setStarting(false); }
  };

  if (loading) {
    return (
      <div className="ivp"><style>{STYLES}</style>
        <div className="ivp-hero" style={{ minHeight: 210, opacity: 0.85 }}><div className="ivp-eyebrow">Loading your studio…</div></div>
      </div>
    );
  }

  const year = Math.max(1, Math.ceil((profile?.semester || 1) / 2));
  const autoLevel = year <= 2 ? 'Easy' : year === 3 ? 'Medium' : 'Medium + Hard';
  const typeLabel = TYPES.find((t) => t.key === type)?.label;
  const short = typeCount != null && typeCount < length;

  const counts = (c, light) => {
    const dep = c.departmentQuestions.technical + c.departmentQuestions.hr;
    const com = c.commonQuestions.technical + c.commonQuestions.hr;
    const hr = c.departmentQuestions.hr + c.commonQuestions.hr;
    return (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
        {dep > 0 && <span className={`ivp-chip ${light ? 'c-light' : 'c-dept'}`}><i className="fa-solid fa-layer-group"></i>{dep} department</span>}
        {com > 0 && <span className={`ivp-chip ${light ? 'c-light' : 'c-common'}`}><i className="fa-solid fa-globe"></i>{com} common</span>}
        {hr > 0 && <span className={`ivp-chip ${light ? 'c-light' : 'c-hr'}`}><i className="fa-solid fa-handshake"></i>{hr} HR</span>}
      </div>
    );
  };

  return (
    <div className="ivp" data-testid="ivp">
      <style>{STYLES}</style>

      {/* Hero */}
      <section className="ivp-hero ivp-up">
        <div className="ivp-blob" style={{ width: 260, height: 260, background: '#22d3ee', top: -90, right: 120 }} />
        <div className="ivp-blob" style={{ width: 220, height: 220, background: '#f472b6', bottom: -110, left: 80, animationDelay: '-4s' }} />
        <div style={{ position: 'relative' }}>
          <span className="ivp-eyebrow"><i className="fa-solid fa-wand-magic-sparkles"></i> Interview Practice Studio</span>
          <div className="ivp-h1" role="heading" aria-level="1">Practise like it&apos;s <span>the real interview</span></div>
          <div style={{ fontSize: 14, fontWeight: 600, opacity: 0.92, maxWidth: 560 }}>
            {profile?.programName}{profile?.semester ? ` · Semester ${profile.semester}` : ''}. Pick a question set, choose your round, and get instant feedback on every answer.
          </div>
          <div className="ivp-stats">
            <div className="ivp-stat"><b>{history?.totalSessions ?? 0}</b><small>Interviews done</small></div>
            <div className="ivp-stat"><b>{history?.avgScorePct != null ? `${history.avgScorePct}%` : '—'}</b><small>Average score</small></div>
            <div className="ivp-stat"><b style={{ fontSize: 15, paddingTop: 4 }}>{history?.strongestSkills?.[0]?.skill || 'Start now'}</b><small>Strongest skill</small></div>
          </div>
        </div>
        <div className="ivp-bot">
          <div className="ivp-bubble">Let&apos;s ace it! 🚀</div>
          <img src="/images/lms/interview-robot.jpg" alt="Interview coach" />
        </div>
      </section>

      {error && (
        <div className="ivp-note" style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #fecaca' }} data-testid="ivp-error">
          <i className="fa-solid fa-circle-exclamation"></i>{error}
        </div>
      )}
      {profile && !profile.hasSkills && (
        <div className="ivp-note warn ivp-up" style={{ background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', border: '1px solid #fde68a', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span><i className="fa-solid fa-lightbulb me-2"></i>Add your skills in Resume Builder and questions on those skills will come first.</span>
          {isLmsFeatureOn(activeTenant, 'resumeBuilder') && (
            <Link to="/unilms/lms/career/resume" style={{ padding: '6px 12px', borderRadius: 999, background: '#f59e0b', color: '#fff', fontWeight: 800, textDecoration: 'none', fontSize: 12 }}>Open Resume Builder</Link>
          )}
        </div>
      )}

      <div className="ivp-main">
        <div style={{ display: 'grid', gap: 20 }}>
          {/* Step 1: question set */}
          <section className="ivp-panel ivp-up" style={{ animationDelay: '.08s' }}>
            <div className="ivp-step">
              <div className="ivp-step-n">1</div>
              <div><div className="ivp-step-t" role="heading" aria-level="2">Choose your question set</div><p>Questions your college wrote for each department, plus common questions for everyone.</p></div>
            </div>

            {mine ? (() => {
              const lk = lookFor(mine.name, mine.code);
              const on = deptId === mine.id;
              return (
                <button type="button" className="ivp-mine" onClick={() => pick(mine)} data-testid="set-mine" data-dept={mine.name}
                  style={{ background: `radial-gradient(500px 160px at 90% -10%, rgba(255,255,255,.25), transparent 60%), ${grad(lk.g, 120)}`, boxShadow: on ? `0 0 0 3px #fff, 0 0 0 6px ${lk.g[0]}, 0 22px 40px -18px ${lk.g[0]}` : `0 18px 36px -20px ${lk.g[0]}` }}>
                  {on && <span className="ivp-check" data-testid="set-selected"><i className="fa-solid fa-check"></i></span>}
                  <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                    <div className="ivp-glass"><i className={`fa-solid ${lk.icon}`}></i></div>
                    <div style={{ minWidth: 0 }}>
                      <span className="ivp-badge"><i className="fa-solid fa-star"></i> Your department</span>
                      <div style={{ fontSize: 22, fontWeight: 900, marginTop: 6, letterSpacing: '-.01em' }}>{mine.name}</div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, opacity: 0.9 }}>Subject area: {mine.subjectArea}</div>
                    </div>
                  </div>
                  {counts(mine, true)}
                </button>
              );
            })() : (
              <div className="ivp-note" style={{ background: 'var(--c-brand-tint)', color: '#3730a3' }} data-testid="set-general">
                <i className="fa-solid fa-circle-info"></i>Your programme is not linked to a department yet, so you&apos;ll practise the common question set.
              </div>
            )}

            {sets && sets.allowOtherDepartments && others.length > 0 && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', margin: '22px 0 12px' }}>
                  <div style={{ fontWeight: 900, fontSize: 15 }}><i className="fa-solid fa-compass me-2" style={{ color: 'var(--c-brand)' }}></i>Explore other departments</div>
                  <div style={{ fontSize: 12, color: 'var(--ivp-muted)', fontWeight: 700 }}>Preparing for a role outside your branch? Practise their questions too.</div>
                </div>
                <div className="ivp-grid" data-testid="set-others">
                  {others.map((c, i) => {
                    const lk = lookFor(c.name, c.code);
                    const empty = !c.totalQuestions;
                    return (
                      <button key={c.id} type="button" disabled={empty} className={`ivp-card ivp-up ${deptId === c.id ? 'sel' : ''}`} style={{ animationDelay: `${0.12 + i * 0.04}s` }}
                        onClick={() => pick(c)} data-testid="set-card" data-dept={c.name}>
                        <div className="ivp-band" style={{ background: grad(lk.g) }}>
                          <i className={`fa-solid ${lk.icon} ic`}></i>
                          <div className="ivp-mini" style={{ color: lk.g[0] }}><i className={`fa-solid ${lk.icon}`}></i></div>
                        </div>
                        {deptId === c.id && <span className="ivp-check" style={{ top: 10, right: 10, width: 26, height: 26 }}><i className="fa-solid fa-check"></i></span>}
                        <div className="ivp-card-body">
                          <div className="ivp-card-t">{c.name}</div>
                          <div className="sub">{empty ? 'No questions yet' : `${c.totalQuestions} questions · ${c.subjectArea}`}</div>
                          <div className="ivp-meter"><span style={{ width: `${Math.round(((c.totalQuestions || 0) / maxTotal) * 100)}%`, background: grad(lk.g, 90) }} /></div>
                          {!empty && counts(c, false)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {sets && !sets.allowOtherDepartments && (
              <div className="ivp-note" style={{ background: 'var(--ivp-line)', color: 'var(--ivp-muted)', marginTop: 14 }} data-testid="set-locked">
                <i className="fa-solid fa-lock"></i>Your college shows only your own department&apos;s questions.
              </div>
            )}
          </section>

          {/* Step 2: set up */}
          <section className="ivp-panel ivp-up" style={{ animationDelay: '.14s' }}>
            <div className="ivp-step">
              <div className="ivp-step-n" style={{ background: 'linear-gradient(135deg, #0891b2, #22c55e)' }}>2</div>
              <div><div className="ivp-step-t" role="heading" aria-level="2">Set up your interview</div><p>Pick the round, its length and how tough it should be.</p></div>
            </div>

            <div className="ivp-label" style={{ marginTop: 0 }}>Round</div>
            <div className="ivp-tiles">
              {TYPES.map((t) => (
                <button key={t.key} type="button" disabled={!typeOk(t.key)} className={`ivp-tile ${type === t.key ? 'on' : ''}`} onClick={() => setType(t.key)} data-testid={`type-${t.key}`}>
                  <span className="ti" style={{ background: t.c[0], color: t.c[1] }}><i className={`fa-solid ${t.icon}`}></i></span>
                  <span><b>{t.label}</b><small>{typeOk(t.key) ? t.hint : 'No questions in this set yet'}</small></span>
                </button>
              ))}
            </div>

            <div className="ivp-label">Length</div>
            <div className="ivp-tiles">
              {LENGTHS.map((l) => (
                <button key={l.key} type="button" className={`ivp-tile ${length === l.key ? 'on' : ''}`} onClick={() => setLength(l.key)} data-testid={`len-${l.key}`}>
                  <span className="ti" style={{ background: l.c[0], color: l.c[1] }}><i className={`fa-solid ${l.icon}`}></i></span>
                  <span><b>{l.label}</b><small>{l.hint}</small></span>
                </button>
              ))}
            </div>

            <div className="ivp-label">Difficulty</div>
            <div className="ivp-pills">
              {[['AUTO', `Auto · ${autoLevel}`], ['EASY', 'Easy'], ['MEDIUM', 'Medium'], ['HARD', 'Hard']].map(([k, lbl]) => (
                <button key={k} type="button" className={`ivp-pill ${difficulty === k ? 'on' : ''}`} onClick={() => setDifficulty(k)} data-testid={`diff-${k}`}>{lbl}</button>
              ))}
            </div>

            <div className="ivp-label">Job role you&apos;re preparing for</div>
            <select className="ivp-select" value={targetRole} onChange={(e) => setTargetRole(e.target.value)} data-testid="ivp-role">
              {roles.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>

            <div className="ivp-launch">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 900, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ivp-muted)' }}>Ready when you are</div>
                <div style={{ fontWeight: 900, fontSize: 15.5, marginTop: 2 }} data-testid="ivp-summary">
                  {length} {typeLabel} questions · {selected?.name || 'Common set'} · {difficulty === 'AUTO' ? `Auto (${autoLevel})` : difficulty.charAt(0) + difficulty.slice(1).toLowerCase()}
                </div>
                {short && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--c-warning-fg)', marginTop: 4 }}><i className="fa-solid fa-circle-info me-1"></i>This set has {typeCount} {typeLabel?.toLowerCase()} question{typeCount === 1 ? '' : 's'} so far; you&apos;ll get all of them.</div>}
              </div>
              <button type="button" className="ivp-go" disabled={starting || typeCount === 0} onClick={handleStart} data-testid="ivp-start">
                {starting ? 'Preparing questions…' : <>Start interview <i className="fa-solid fa-arrow-right"></i></>}
              </button>
            </div>
          </section>
        </div>

        {/* Side: progress */}
        <aside className="ivp-side">
          <section className="ivp-panel ivp-up" style={{ animationDelay: '.2s' }}>
            <div style={{ fontWeight: 900, fontSize: 16, marginBottom: 12 }}><i className="fa-solid fa-chart-line me-2" style={{ color: 'var(--c-brand)' }}></i>My progress</div>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <Donut pct={history?.avgScorePct} />
              <div>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{history?.totalSessions ?? 0}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ivp-muted)', fontWeight: 700 }}>interviews completed</div>
              </div>
            </div>
            <div className="ivp-label">Top skills</div>
            {history?.strongestSkills?.length ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {history.strongestSkills.map((s) => <span key={s.skill} className="ivp-chip c-good">{s.skill} · {s.pct}%</span>)}
              </div>
            ) : <div style={{ fontSize: 12.5, color: 'var(--ivp-muted)', fontWeight: 600 }}>Finish an interview to see your strongest skills.</div>}
            {history?.weakestSkills?.length > 0 && (
              <>
                <div className="ivp-label">Focus areas</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {history.weakestSkills.map((s) => <span key={s.skill} className="ivp-chip c-warn">{s.skill} · {s.pct}%</span>)}
                </div>
              </>
            )}
          </section>
          <section className="ivp-panel ivp-up" style={{ animationDelay: '.26s', background: 'linear-gradient(160deg, rgba(99,102,241,.08), rgba(6,182,212,.08))' }}>
            <div style={{ fontWeight: 900, fontSize: 15, marginBottom: 8 }}><i className="fa-solid fa-lightbulb me-2" style={{ color: '#f59e0b' }}></i>How it works</div>
            {[
              ['fa-layer-group', 'Department questions come from your college\'s content team.'],
              ['fa-globe', 'Common questions are added to every set.'],
              ['fa-bullseye', 'Questions on your own skills come first.'],
              ['fa-rotate', 'Recent questions are skipped so each round feels new.'],
            ].map(([ic, tx]) => (
              <div key={ic} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 12.5, fontWeight: 600, color: 'var(--ivp-muted)', marginTop: 8 }}>
                <i className={`fa-solid ${ic}`} style={{ color: 'var(--c-brand)', marginTop: 3, width: 14 }}></i><span>{tx}</span>
              </div>
            ))}
          </section>
        </aside>
      </div>

      {/* History */}
      <section className="ivp-panel ivp-up" style={{ animationDelay: '.3s' }}>
        <div style={{ fontWeight: 900, fontSize: 17, marginBottom: 10 }}><i className="fa-solid fa-clock-rotate-left me-2" style={{ color: 'var(--c-brand)' }}></i>Practice history</div>
        {!history?.sessions?.length ? (
          <div style={{ padding: 22, textAlign: 'center', color: 'var(--ivp-muted)', fontWeight: 600, fontSize: 13.5 }}>No interviews yet. Your first one is two clicks away.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="ivp-tbl" data-testid="ivp-history">
              <thead><tr><th>Date</th><th>Question set</th><th>Role</th><th>Round</th><th>Score</th><th style={{ textAlign: 'right' }} /></tr></thead>
              <tbody>
                {history.sessions.map((s) => {
                  const lk = lookFor(s.practiceDepartmentName || '');
                  return (
                    <tr key={s.id}>
                      <td>{new Date(s.date).toLocaleDateString('en-GB')}</td>
                      <td>{s.practiceDepartmentName
                        ? <span className="ivp-chip c-grad" style={{ background: grad(lk.g) }}><i className={`fa-solid ${lk.icon}`}></i>{s.practiceDepartmentName}</span>
                        : <span style={{ color: 'var(--ivp-muted)' }}>—</span>}</td>
                      <td style={{ fontWeight: 700 }}>{s.targetRole}</td>
                      <td>{s.type.charAt(0) + s.type.slice(1).toLowerCase()}</td>
                      <td style={{ fontWeight: 800 }}>{s.mcqTotal > 0 ? `${s.mcqScore}/${s.mcqTotal} (${s.scorePct}%)` : 'Self-rated'}</td>
                      <td style={{ textAlign: 'right' }}><Link to={`/unilms/lms/career/interview/result/${s.id}`} style={{ color: 'var(--c-brand)', fontWeight: 800, textDecoration: 'none' }}>View <i className="fa-solid fa-arrow-right"></i></Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default InterviewPrepHome;

import React, { useEffect, useState } from 'react';
import interviewService from '../services/interview.service';
import { useTenant } from '../context/TenantContext';
import { isLmsFeatureOn } from '../utils/lmsFeatures';

/** College setting: may students practise other departments' interview questions? (on by default) */
const InterviewPracticeSwitch = () => {
  const { currentTenant, tenant } = useTenant();
  const active = currentTenant || tenant;
  const [state, setState] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const show = isLmsFeatureOn(active, 'interviewPrep');

  useEffect(() => {
    if (!show) return;
    interviewService.getCollegeSettings().then(setState).catch(() => setState(null));
  }, [show]);
  if (!show || !state) return null;

  const toggle = async () => {
    setSaving(true); setMsg(null);
    try {
      const v = await interviewService.saveCollegeSettings({ allowOtherDepartments: !state.allowOtherDepartments });
      setState(v);
      setMsg({ ok: true, text: v.allowOtherDepartments ? 'Students can now practise other departments\u2019 questions too.' : 'Students now see only their own department\u2019s questions.' });
    } catch (err) {
      setMsg({ ok: false, text: err?.response?.data?.message || 'Could not save.' });
    } finally { setSaving(false); }
  };

  return (
    <div className="card" data-testid="interview-switch" style={{ background: 'var(--bg-surface, #fff)', padding: '20px 24px', borderRadius: '16px', maxWidth: '820px', margin: '16px auto 0', border: '1px solid var(--border-color)', display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', gap: '14px', alignItems: 'center', minWidth: 0 }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '14px', background: 'linear-gradient(135deg, #6366f1, #06b6d4)', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <i className="fa-solid fa-comments"></i>
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '13.5px' }}>Interview practice: other departments</div>
          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
            Let students practise other departments&apos; interview questions as well as their own (LMS → Career → Interview).
          </div>
          {msg && <div style={{ fontSize: '12.5px', fontWeight: 700, marginTop: '4px', color: msg.ok ? '#047857' : '#B91C1C' }}>{msg.text}</div>}
        </div>
      </div>
      <button type="button" role="switch" aria-checked={state.allowOtherDepartments} disabled={saving} onClick={toggle} data-testid="interview-switch-toggle"
        style={{ width: '58px', height: '32px', borderRadius: '999px', border: 'none', cursor: 'pointer', position: 'relative', transition: 'background .2s', background: state.allowOtherDepartments ? 'linear-gradient(135deg, #6366f1, #06b6d4)' : '#CBD5E1', flexShrink: 0 }}>
        <span style={{ position: 'absolute', top: '4px', left: state.allowOtherDepartments ? '30px' : '4px', width: '24px', height: '24px', borderRadius: '50%', background: 'var(--c-surface)', boxShadow: '0 2px 6px rgba(0,0,0,.25)', transition: 'left .2s' }} />
      </button>
    </div>
  );
};

export default InterviewPracticeSwitch;

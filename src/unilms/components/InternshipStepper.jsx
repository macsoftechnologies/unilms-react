import React from 'react';

const STEPS = [
  { key: 'applied', label: 'Applied' },
  { key: 'selected', label: 'Selected (Offer)' },
  { key: 'accepted', label: 'Accepted (Joining)' },
  { key: 'progress', label: 'In Progress' },
  { key: 'evaluated', label: 'Evaluated' },
  { key: 'completed', label: 'Completed (Certificate)' },
];

const getStepInfo = (app) => {
  if (!app) return { activeIdx: 0, nextAction: '' };
  if (app.status === 'Rejected') {
    return { activeIdx: 0, rejected: true, nextAction: 'Not selected for this internship.' };
  }
  if (app.status === 'Declined') {
    return { activeIdx: 1, declined: true, nextAction: 'You declined this offer.' };
  }
  if (app.status === 'Completed') {
    return { activeIdx: 5, nextAction: 'Completed — download your completion certificate in the workspace.' };
  }
  const hasEval = Boolean(app.supervisorEvalJson || app.finalScore != null || app.mentorScore != null);
  if (app.status === 'Accepted' && hasEval) {
    return { activeIdx: 4, nextAction: 'Evaluations recorded — awaiting TPO completion & certificate.' };
  }
  const hasSubs = Array.isArray(app.submissions) && app.submissions.length > 0;
  const hasLogs = Array.isArray(app.weeklyLogsJson) && app.weeklyLogsJson.length > 0;
  if (app.status === 'Accepted' && (hasSubs || hasLogs)) {
    return { activeIdx: 3, nextAction: 'Continue logging weekly hours and submitting milestones.' };
  }
  if (app.status === 'Accepted') {
    return { activeIdx: 2, nextAction: 'Open your workspace to submit your first milestone and weekly logs.' };
  }
  if (app.status === 'Selected') {
    return { activeIdx: 1, nextAction: 'Accept your offer letter (and upload your joining letter) to open the workspace.' };
  }
  return { activeIdx: 0, nextAction: 'Application submitted — awaiting TPO shortlisting.' };
};

const InternshipStepper = ({ app }) => {
  const { activeIdx, rejected, declined, nextAction } = getStepInfo(app);

  return (
    <div style={{ width: '100%', paddingBottom: '10px', marginBottom: '10px', borderBottom: '1px solid #f1f5f9' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        {STEPS.map((step, idx) => {
          const isDone = !rejected && !declined && idx < activeIdx;
          const isCurrent = !rejected && !declined && idx === activeIdx;
          const bg = isDone ? '#DCFCE7' : isCurrent ? '#EDE9FE' : '#F8FAFC';
          const fg = isDone ? '#166534' : isCurrent ? '#6D28D9' : '#94A3B8';
          const border = isDone ? '#86EFAC' : isCurrent ? '#C4B5FD' : '#E2E8F0';
          return (
            <React.Fragment key={step.key}>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: isDone || isCurrent ? 700 : 600,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  background: bg,
                  color: fg,
                  border: `1px solid ${border}`,
                }}
              >
                {isDone ? '✓ ' : `${idx + 1}. `}
                {step.label}
              </span>
              {idx < STEPS.length - 1 && (
                <span style={{ color: '#CBD5E1', fontSize: '12px' }}>→</span>
              )}
            </React.Fragment>
          );
        })}
        {rejected && (
          <span style={{ fontSize: '12px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #FECACA' }}>
            Not selected
          </span>
        )}
      </div>
      {nextAction && (
        <div style={{ fontSize: '12px', color: rejected ? '#B91C1C' : '#475569', marginTop: '6px', fontWeight: 600 }}>
          Next: {nextAction}
        </div>
      )}
    </div>
  );
};

export default InternshipStepper;

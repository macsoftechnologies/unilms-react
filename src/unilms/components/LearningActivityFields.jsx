import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import learningActivitiesService, { ACTIVITY_TYPE_LABELS } from '../services/learningActivities.service';
import { notify } from '../utils/notify';

// Teaching methods Phase 2: the extra assignment options and the group grading panel.
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const labelStyle = { display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' };
const boxStyle = { border: '1px solid var(--border-color)', borderRadius: '12px', padding: '16px', marginBottom: '20px', background: 'var(--card-bg, #fff)' };
const pill = (on) => ({
  padding: '7px 14px',
  borderRadius: '999px',
  border: on ? '2px solid #7C3AED' : '1px solid var(--border-color)',
  background: on ? 'rgba(124,58,237,0.08)' : 'var(--card-bg, #fff)',
  color: on ? '#7C3AED' : 'var(--text-primary)',
  fontWeight: 700,
  fontSize: '13px',
  cursor: 'pointer',
});

export const emptyActivity = () => ({ activityType: 'STANDARD', isGroupAssignment: false, groupSetId: '', peerRatingEnabled: false, rubric: [] });

export const activityFromAssessment = (a) => ({
  activityType: a?.activityType || 'STANDARD',
  isGroupAssignment: Boolean(a?.isGroupAssignment),
  groupSetId: a?.groupSetId || '',
  peerRatingEnabled: Boolean(a?.peerRatingEnabled),
  rubric: Array.isArray(a?.rubricJson) ? a.rubricJson.map((c) => ({ criterion: c.criterion, max: c.max })) : [],
});

export const rubricTotal = (rubric) => (rubric || []).reduce((s, c) => s + (Number(c.max) || 0), 0);

/** Fields to send with create / update. Rubric rows with no name are dropped. */
export const activityPayload = (v) => {
  const rubric = (v.rubric || []).filter((c) => String(c.criterion || '').trim()).map((c) => ({ criterion: String(c.criterion).trim(), max: Number(c.max) }));
  return {
    activityType: v.activityType || 'STANDARD',
    isGroupAssignment: Boolean(v.isGroupAssignment),
    ...(v.isGroupAssignment ? { groupSetId: v.groupSetId || null } : {}),
    peerRatingEnabled: Boolean(v.isGroupAssignment && v.peerRatingEnabled),
    rubricJson: rubric,
  };
};

/** Activity type, group work, peer rating and rubric options on the assignment form. */
export const ActivityOptions = ({ value, onChange, subjectId, sectionId, isQuizMode, groupLocked }) => {
  const [sets, setSets] = useState([]);
  const [loadingSets, setLoadingSets] = useState(false);
  const set = (patch) => onChange({ ...value, ...patch });

  useEffect(() => {
    if (!value.isGroupAssignment || !subjectId || !sectionId) { setSets([]); return; }
    let live = true;
    setLoadingSets(true);
    learningActivitiesService.listGroupSets({ subjectId, sectionId })
      .then((list) => { if (live) setSets(Array.isArray(list) ? list : []); })
      .catch(() => { if (live) setSets([]); })
      .finally(() => { if (live) setLoadingSets(false); });
    return () => { live = false; };
  }, [value.isGroupAssignment, subjectId, sectionId]);

  const rubric = value.rubric || [];
  const updateRow = (i, patch) => set({ rubric: rubric.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) });
  const chosenSet = sets.find((s) => s.id === value.groupSetId);

  return (
    <div style={boxStyle} data-testid="activity-options">
      <label style={labelStyle}>Kind of task</label>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
        {Object.entries(ACTIVITY_TYPE_LABELS).map(([k, label]) => (
          <button key={k} type="button" style={pill(value.activityType === k)} onClick={() => set({ activityType: k })} data-activity={k}>
            {label}
          </button>
        ))}
      </div>
      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '14px' }}>
        {value.activityType === 'SELF_STUDY'
          ? 'Students read or watch something on their own and mark it done. It carries 0 marks unless you enter marks, so it does not change internal marks.'
          : value.activityType === 'PROBLEM_SET'
          ? 'Problems to solve. Marked like an assignment and counted under problem-solving learning.'
          : 'A normal assignment.'}
      </div>

      {!isQuizMode && (
        <>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '13px', marginBottom: '10px', cursor: groupLocked ? 'not-allowed' : 'pointer' }}>
            <input type="checkbox" checked={Boolean(value.isGroupAssignment)} disabled={groupLocked} onChange={(e) => set({ isGroupAssignment: e.target.checked, ...(e.target.checked ? {} : { peerRatingEnabled: false }) })} data-testid="group-toggle" />
            Group work (one submission and one mark per group)
          </label>
          {groupLocked && <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', marginBottom: '10px' }}>Students have already submitted, so group settings cannot change.</div>}
          {value.isGroupAssignment && (
            <div style={{ marginLeft: '24px', marginBottom: '12px' }}>
              {!subjectId || !sectionId ? (
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>Choose the subject and section first.</div>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <select className="form-control" style={{ maxWidth: '340px', height: '40px' }} value={value.groupSetId || ''} disabled={groupLocked} onChange={(e) => set({ groupSetId: e.target.value })} data-testid="group-set-select">
                      <option value="">{loadingSets ? 'Loading groups…' : sets.length ? 'Choose a group set' : 'No group sets yet'}</option>
                      {sets.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.groups.length} groups)</option>
                      ))}
                    </select>
                    <Link to={`/unilms/faculty/groups?subjectId=${subjectId}&sectionId=${sectionId}`} target="_blank" style={{ fontSize: '13px', fontWeight: 700 }}>
                      <i className="fa-solid fa-people-group me-1"></i> Make or edit groups
                    </Link>
                  </div>
                  {chosenSet && (
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>
                      {chosenSet.groups.map((g) => `${g.name} (${g.members.length})`).join(' · ')}
                    </div>
                  )}
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', marginTop: '10px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={Boolean(value.peerRatingEnabled)} onChange={(e) => set({ peerRatingEnabled: e.target.checked })} data-testid="peer-rating-toggle" />
                    Students rate each other&apos;s contribution (1 to 5). Only you see the averages.
                  </label>
                </>
              )}
            </div>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '13px', marginBottom: '10px', cursor: 'pointer' }}>
            <input type="checkbox" checked={rubric.length > 0} onChange={(e) => set({ rubric: e.target.checked ? [{ criterion: 'Content', max: '' }, { criterion: 'Presentation', max: '' }] : [] })} data-testid="rubric-toggle" />
            Mark with a rubric (up to 6 criteria)
          </label>
          {rubric.length > 0 && (
            <div style={{ marginLeft: '24px' }}>
              {rubric.map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: '8px', marginBottom: '8px', alignItems: 'center' }}>
                  <input className="form-control" style={{ maxWidth: '260px', height: '38px' }} placeholder="Criterion" value={r.criterion} maxLength={80} onChange={(e) => updateRow(i, { criterion: e.target.value })} data-testid={`rubric-name-${i}`} />
                  <input className="form-control" style={{ width: '100px', height: '38px' }} type="number" min="0" step="0.5" placeholder="Marks" value={r.max} onChange={(e) => updateRow(i, { max: e.target.value })} data-testid={`rubric-max-${i}`} />
                  <button type="button" className="btn btn-sm" style={{ color: 'var(--c-danger-fg)', background: 'none', border: 'none' }} onClick={() => set({ rubric: rubric.filter((_, idx) => idx !== i) })} aria-label="Remove criterion">
                    <i className="fa-solid fa-trash-can"></i>
                  </button>
                </div>
              ))}
              {rubric.length < 6 && (
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => set({ rubric: [...rubric, { criterion: '', max: '' }] })}>
                  <i className="fa-solid fa-plus me-1"></i> Add criterion
                </button>
              )}
              <div style={{ fontSize: '12.5px', fontWeight: 700, marginTop: '8px', color: 'var(--c-brand)' }}>Rubric total: {rubricTotal(rubric)} marks (this becomes Maximum Marks)</div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

/** Rubric marks entry: one box per criterion; returns [{criterion, score}]. */
const RubricInputs = ({ rubric, value, onChange }) => (
  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
    {rubric.map((c) => (
      <label key={c.criterion} style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
        <span>{c.criterion} (/{c.max})</span>
        <input type="number" min="0" max={c.max} step="0.5" className="form-control" style={{ width: '90px', height: '34px' }} value={value[c.criterion] ?? ''} onChange={(e) => onChange({ ...value, [c.criterion]: e.target.value })} />
      </label>
    ))}
  </div>
);

/** Inside the submissions drawer: grade each group once; the mark is copied to every member. */
export const GroupGradingPanel = ({ assessment, rows, groups, onSaved }) => {
  const rubric = Array.isArray(assessment?.rubricJson) ? assessment.rubricJson : [];
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(null);
  const byId = new Map((rows || []).map((r) => [r.studentId, r]));
  if (!groups || !groups.length) return null;

  const save = async (g) => {
    const d = draft[g.id] || {};
    const body = { groupId: g.id, feedback: d.feedback || '' };
    if (rubric.length) {
      const scores = rubric.map((c) => ({ criterion: c.criterion, score: Number(d.rubric?.[c.criterion]) }));
      if (scores.some((s) => !Number.isFinite(s.score))) { notify('Enter marks for every rubric criterion.'); return; }
      body.rubricScores = scores;
    } else {
      if (d.score === undefined || d.score === '') { notify('Enter the group mark.'); return; }
      body.score = Number(d.score);
    }
    setSaving(g.id);
    try {
      const res = await learningActivitiesService.gradeGroup(assessment.id, body);
      notify(`${res.groupName}: ${res.score}/${assessment.max_marks ?? assessment.maxMarks} given to ${res.members} member(s).`);
      onSaved?.();
    } catch (err) {
      notify(errMsg(err, 'Could not save the group mark.'));
    } finally {
      setSaving(null);
    }
  };

  return (
    <div style={{ marginBottom: '20px' }} data-testid="group-grading">
      <h4 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 10px' }}>
        <i className="fa-solid fa-people-group me-2" style={{ color: 'var(--c-brand)' }}></i>Grade by group
      </h4>
      <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '12px' }}>
        One mark per group is copied to every member. To change one member&apos;s mark, edit it in the student list below.
      </div>
      {groups.map((g) => {
        const members = g.memberIds.map((id) => byId.get(id)).filter(Boolean);
        const submitted = members.find((m) => m.status && m.status !== 'NOT_SUBMITTED' && m.submissionId);
        const graded = members.length > 0 && members.every((m) => m.status === 'GRADED');
        const d = draft[g.id] || {};
        return (
          <div key={g.id} style={{ border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px' }} data-group={g.name}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <strong>{g.name}</strong>
              <span style={{ fontSize: '12px', fontWeight: 700, color: graded ? '#059669' : submitted ? '#0284C7' : '#64748B' }}>
                {graded ? `Graded: ${members[0].score}` : submitted ? `Submitted${submitted.submittedBy ? ` by ${submitted.submittedBy}` : ''}` : 'Not submitted'}
              </span>
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '6px 0 10px' }}>
              {members.map((m) => (
                <span key={m.studentId} style={{ marginRight: '14px', whiteSpace: 'nowrap' }}>
                  {m.rollNumber} {m.studentName}
                  {assessment.peerRatingEnabled && m.peerRating ? <span style={{ color: 'var(--c-brand)', fontWeight: 700 }}> · peer {m.peerRating.average}/5 ({m.peerRating.count})</span> : null}
                </span>
              ))}
            </div>
            {submitted && (
              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                {rubric.length ? (
                  <RubricInputs rubric={rubric} value={d.rubric || {}} onChange={(rb) => setDraft({ ...draft, [g.id]: { ...d, rubric: rb } })} />
                ) : (
                  <label style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span>Group mark (/{assessment.max_marks ?? assessment.maxMarks})</span>
                    <input type="number" min="0" step="0.5" className="form-control" style={{ width: '110px', height: '34px' }} value={d.score ?? ''} onChange={(e) => setDraft({ ...draft, [g.id]: { ...d, score: e.target.value } })} data-testid={`group-score-${g.name}`} />
                  </label>
                )}
                <input className="form-control" style={{ flex: '1 1 180px', height: '34px' }} placeholder="Feedback for the group" value={d.feedback ?? ''} onChange={(e) => setDraft({ ...draft, [g.id]: { ...d, feedback: e.target.value } })} />
                <button type="button" className="btn btn-sm btn-primary" disabled={saving === g.id} onClick={() => save(g)} data-testid={`grade-group-${g.name}`}>
                  {saving === g.id ? 'Saving…' : graded ? 'Re-grade group' : 'Grade group'}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

/** Student side: rate the other members of your group (1 to 5). */
export const PeerRatingForm = ({ assessmentId, onDone }) => {
  const [data, setData] = useState(null);
  const [ratings, setRatings] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    learningActivitiesService.peerRatings(assessmentId).then((d) => {
      if (!live) return;
      setData(d);
      const init = {};
      (d?.members || []).forEach((m) => { if (m.myRating) init[m.id] = m.myRating; });
      setRatings(init);
    }).catch(() => live && setData({ members: [] }));
    return () => { live = false; };
  }, [assessmentId]);
  if (!data) return <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Loading…</div>;
  if (!data.members?.length) return <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>There is nobody else in your group to rate.</div>;
  const save = async () => {
    const list = data.members.filter((m) => ratings[m.id]).map((m) => ({ studentId: m.id, rating: Number(ratings[m.id]) }));
    if (!list.length) { notify('Pick a rating for at least one member.'); return; }
    setSaving(true);
    try {
      await learningActivitiesService.ratePeers(assessmentId, list);
      notify('Thank you. Your ratings are saved. Only your teacher sees them.');
      onDone?.();
    } catch (err) {
      notify(errMsg(err, 'Could not save ratings.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div data-testid="peer-rating-form">
      <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '8px' }}>How much did each member of {data.group?.name || 'your group'} contribute? 1 = very little, 5 = a lot. Only your teacher sees these.</div>
      {data.members.map((m) => (
        <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
          <span style={{ minWidth: '180px', fontSize: '13px' }}>{m.rollNumber} {m.name}</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" onClick={() => setRatings({ ...ratings, [m.id]: n })} style={{ ...pill(ratings[m.id] === n), padding: '4px 11px' }} aria-label={`Rate ${m.name} ${n}`}>{n}</button>
          ))}
        </div>
      ))}
      <button type="button" className="btn btn-sm btn-primary mt-2" disabled={saving} onClick={save} data-testid="save-peer-ratings">{saving ? 'Saving…' : 'Save ratings'}</button>
    </div>
  );
};

/** Student profile / portal: classes the student taught to classmates. */
export const PeerTeachingList = ({ studentId }) => {
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    (studentId ? learningActivitiesService.studentPeerTeaching(studentId) : learningActivitiesService.myPeerTeaching())
      .then((d) => live && setData(d))
      .catch(() => live && setData({ count: 0, sessions: [], hidden: true }));
    return () => { live = false; };
  }, [studentId]);
  if (!data || data.hidden) return null;
  return (
    <div data-testid="peer-teaching">
      <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '6px' }}>
        <i className="fa-solid fa-chalkboard-user me-2" style={{ color: 'var(--c-brand)' }}></i>Peer teaching: {data.count} class{data.count === 1 ? '' : 'es'}
      </div>
      {data.count === 0 ? (
        <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>No peer teaching recorded yet.</div>
      ) : (
        <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
          <thead><tr><th>Date</th><th>Subject</th><th>Topic</th></tr></thead>
          <tbody>
            {data.sessions.map((s) => (
              <tr key={s.id}><td>{s.date}</td><td>{s.subjectCode} {s.subjectName}</td><td>{s.topic || '-'}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

/** Student submit pages: who is in the group, who submitted, and the rubric breakdown once graded. */
export const GroupSubmitBanner = ({ assessment, info, rubricScores }) => {
  const rubric = Array.isArray(assessment?.rubricJson) ? assessment.rubricJson : [];
  if (!assessment?.isGroupAssignment && !rubric.length) return null;
  return (
    <div className="card" style={{ borderRadius: '14px', border: '1px solid #DDD6FE', background: 'var(--c-brand-tint)', padding: '14px 18px', marginBottom: '18px' }} data-testid="group-banner">
      {assessment?.isGroupAssignment && (
        info?.group ? (
          <>
            <div style={{ fontWeight: 700, color: '#5B21B6', fontSize: '13.5px' }}>
              <i className="fa-solid fa-people-group me-2"></i>Group work: you are submitting for {info.group.name}
            </div>
            <div style={{ fontSize: '12.5px', color: '#4C1D95', marginTop: '4px' }}>
              Members: {info.group.members.map((m) => `${m.name}${m.isMe ? ' (you)' : ''}`).join(', ')}. One submission counts for everyone, and the group gets one mark.
            </div>
            {info.submittedBy && <div style={{ fontSize: '12.5px', color: 'var(--c-brand)', marginTop: '4px', fontWeight: 700 }}>Last submitted by {info.submittedBy}.</div>}
          </>
        ) : (
          <div style={{ fontWeight: 700, color: 'var(--c-warning-fg)', fontSize: '13px' }}>This is group work, but you are not in a group yet. Ask your teacher to add you before submitting.</div>
        )
      )}
      {rubric.length > 0 && (
        <div style={{ marginTop: assessment?.isGroupAssignment ? '10px' : 0, fontSize: '12.5px', color: 'var(--c-text)' }}>
          <strong>Marked with a rubric:</strong>{' '}
          {rubric.map((c) => {
            const got = Array.isArray(rubricScores) ? rubricScores.find((r) => r.criterion === c.criterion) : null;
            return `${c.criterion} ${got ? `${got.score}/` : ''}${c.max}`;
          }).join(' · ')}
        </div>
      )}
    </div>
  );
};

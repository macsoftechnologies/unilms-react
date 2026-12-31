import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { teachingMethodsService } from '../services/teachingMethods.service';

const REPORT = '/unilms/org/academics/teaching_methods_report';

/**
 * "This semester: 42 classes, 11 student-centric (26%)".
 * mode="teacher": the teacher's own classes, plus the department for a HOD (persona "hod").
 * mode="college": the whole college for Principal / IQAC / admin (or the HOD's department).
 * Renders nothing when the feature is off or the user may not see it.
 */
const TeachingMethodsTile = ({ mode = 'teacher', persona }) => {
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    const call = mode === 'college' ? teachingMethodsService.collegeSummary() : teachingMethodsService.mySummary();
    call.then((r) => { if (alive) setData(r); }).catch(() => { if (alive) setData(null); });
    return () => { alive = false; };
  }, [mode, persona]);

  if (!data || data.enabled === false) return null;
  const line = (x) => `${x.classes} classes, ${x.studentCentric} student-centric (${x.share}%)`;
  const showDept = mode === 'teacher' && persona === 'hod' && data.department;
  const mine = mode === 'teacher' ? data.mine : data;
  if (!mine && !showDept) return null;

  return (
    <div data-testid="tm-tile" className="card" style={{ padding: '12px 16px', borderRadius: 'var(--r-card, 12px)', margin: '0 0 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', background: 'var(--c-surface)', border: '1px solid var(--c-border)', boxShadow: 'var(--c-shadow-card)' }}>
      <div style={{ fontSize: 'var(--fs-table, 13.5px)', color: 'var(--c-text)', minWidth: 0 }}>
        <div style={{ fontWeight: 600, marginBottom: '2px', color: 'var(--c-text-strong)' }}><i className="fa-solid fa-people-group me-1" style={{ color: 'var(--c-brand)' }}></i> Teaching methods · {data.period?.label}</div>
        {showDept ? (
          <div>{data.department.departmentName}: {line(data.department)}{mine ? <span style={{ color: 'var(--text-muted, #64748b)' }}> · Your classes: {line(mine)}</span> : null}</div>
        ) : (
          <div>This semester: {line(mine)}</div>
        )}
      </div>
      {(mode === 'college' || showDept) && <Link to={REPORT} className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 'var(--fs-label, 12.5px)' }}>Teaching methods report</Link>}
    </div>
  );
};

export default TeachingMethodsTile;

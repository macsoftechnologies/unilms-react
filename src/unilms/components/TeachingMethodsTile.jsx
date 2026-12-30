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
    <div data-testid="tm-tile" className="card" style={{ padding: '12px 16px', borderRadius: '12px', margin: '0 0 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', borderLeft: '4px solid #0F766E' }}>
      <div style={{ fontSize: '13px' }}>
        <div style={{ fontWeight: 800, marginBottom: '2px' }}><i className="fa-solid fa-people-group me-1" style={{ color: '#0F766E' }}></i> Teaching methods · {data.period?.label}</div>
        {showDept ? (
          <div>{data.department.departmentName}: {line(data.department)}{mine ? <span style={{ color: 'var(--text-muted, #64748b)' }}> · Your classes: {line(mine)}</span> : null}</div>
        ) : (
          <div>This semester: {line(mine)}</div>
        )}
      </div>
      {(mode === 'college' || showDept) && <Link to={REPORT} className="btn btn-outline" style={{ padding: '4px 12px', fontSize: '12.5px' }}>Teaching Methods Report</Link>}
    </div>
  );
};

export default TeachingMethodsTile;

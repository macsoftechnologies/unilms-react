import React, { useState, useEffect } from 'react';
import academicsService from '../../../services/academics.service';
import obeService from '../../../services/obe.service';

const mapSubjectsCos = (subjectsList, cosList = [], studentProgramName = '') => {
  const cosBySubject = new Map();
  if (Array.isArray(cosList)) {
    cosList.forEach((c) => {
      const sid = c.subjectId || c.subject?.id;
      if (!sid) return;
      if (!cosBySubject.has(sid)) cosBySubject.set(sid, []);
      cosBySubject.get(sid).push({
        code: c.code || 'CO',
        text: c.description || c.statement || c.title || '',
        bloomLevel: c.bloomLevel || '',
      });
    });
  }

  const progLower = String(studentProgramName || '').trim().toLowerCase();
  const filteredSubs = Array.isArray(subjectsList)
    ? subjectsList.filter((s) => {
        if (!progLower) return true;
        const sProg = String(s.program?.name || s.programName || '').trim().toLowerCase();
        return !sProg || sProg === progLower;
      })
    : [];

  return filteredSubs
    .map((s) => {
      const realCos = cosBySubject.get(s.id) || (Array.isArray(s.courseOutcomes) ? s.courseOutcomes.map((c) => ({
        code: c.code || 'CO',
        text: c.description || c.statement || c.title || c.text || '',
        bloomLevel: c.bloomLevel || '',
      })) : []);
      return {
        id: s.id,
        name: s.name,
        code: s.code || 'CS',
        cos: realCos,
      };
    })
    .filter((s) => s.cos.length > 0);
};

const mapPosList = (list) => {
  if (!Array.isArray(list) || list.length === 0) {
    return [];
  }
  return list.map(p => {
    const code = p.code || 'PO';
    const isPso = code.toUpperCase().startsWith('PSO');
    return {
      code,
      title: p.title || p.name || 'Graduate Attribute',
      desc: p.description || p.desc || 'Program learning outcome.',
      outcomeType: isPso ? 'PSO' : 'PO',
    };
  });
};

const LmsObeIndex = () => {
  const user = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; } })();
  const studentProgName = user?.programName || user?.program || '';
  const cachedSubs = academicsService.getCachedSubjects();
  const cachedPos = obeService.getCachedPos();
  const [subjectsCOs, setSubjectsCOs] = useState(() => mapSubjectsCos(cachedSubs, [], studentProgName));
  const [programOutcomes, setProgramOutcomes] = useState(() => mapPosList(cachedPos));
  const [loading, setLoading] = useState(() => !cachedSubs && !cachedPos);

  useEffect(() => {
    let isMounted = true;
    Promise.allSettled([
      academicsService.getSubjects(),
      obeService.getPos(),
      obeService.getCos()
    ]).then(([subRes, posRes, cosRes]) => {
      if (!isMounted) return;
      const subs = subRes.status === 'fulfilled' && Array.isArray(subRes.value) ? subRes.value : [];
      const cos = cosRes.status === 'fulfilled' && Array.isArray(cosRes.value) ? cosRes.value : [];
      setSubjectsCOs(mapSubjectsCos(subs, cos, studentProgName));

      if (posRes.status === 'fulfilled' && Array.isArray(posRes.value) && posRes.value.length > 0) {
        setProgramOutcomes(mapPosList(posRes.value));
      }
    }).finally(() => { if (isMounted) setLoading(false); });
    return () => { isMounted = false; };
  }, []);

  const totalCos = subjectsCOs.reduce((acc, s) => acc + (s.cos?.length || 0), 0);

  return (
    <>
      <div className="lms-page-header">
        <h1>
          <i className="fa-solid fa-bullseye me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i>{' '}
          Outcome-Based Education (OBE) Matrix
        </h1>
        <p>How you are doing against course and program outcomes.</p>
      </div>

      {/* Academic Summary KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '10px',
          marginBottom: '16px'
        }}
      >
        <div
          className="card"
          style={{
            padding: '9px 13px',
            borderLeft: '3.5px solid var(--primary, #4F46E5)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '10px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            Program Outcomes
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--primary, #4F46E5)', marginTop: '2px', lineHeight: '1.2' }}>
            {programOutcomes.length} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>POs &amp; PSOs</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '2px' }}>
            <i className="fa-solid fa-graduation-cap me-1"></i> Washington Accord Tier-1
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '9px 13px',
            borderLeft: '3.5px solid var(--success, #10B981)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '10px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            Target Attainment
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '2px', lineHeight: '1.2' }}>
            2.00 <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>/ 3.00</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', marginTop: '2px' }}>
            <i className="fa-solid fa-bullseye me-1"></i> NBA Benchmark Target
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '9px 13px',
            borderLeft: '3.5px solid #06B6D4',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '10px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            Course Outcomes
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: '#06B6D4', marginTop: '2px', lineHeight: '1.2' }}>
            {totalCos} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>COs Defined</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--success, #10B981)', fontWeight: '700', marginTop: '2px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> {subjectsCOs.length} Active Courses
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: '9px 13px',
            borderLeft: '3.5px solid var(--warning, #F59E0B)',
            borderTop: '1px solid var(--border, var(--c-border))',
            borderRight: '1px solid var(--border, var(--c-border))',
            borderBottom: '1px solid var(--border, var(--c-border))',
            borderRadius: '10px',
            background: 'var(--surface, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
            Framework
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--warning, #F59E0B)', marginTop: '2px', lineHeight: '1.2' }}>
            OBE Aligned
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '2px' }}>
            PO &amp; CO Outcome Tracking
          </div>
        </div>
      </div>

      {/* Program Outcomes Section */}
      <div className="card" style={{ marginBottom: '16px', padding: '18px', border: '1px solid var(--border, var(--c-border))', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: '15px', fontWeight: '700', margin: '0', color: 'var(--text-main, #0F172A)' }}>
            <i className="fa-solid fa-award me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i> Program Outcomes (POs & PSOs)
          </h2>
          <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary, #4F46E5)', fontSize: '12px', padding: '4px 10px', borderRadius: '12px', fontWeight: '700' }}>
            Washington Accord Tier-1
          </span>
        </div>

        {programOutcomes.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--text-muted, #64748B)' }}>
            <i className="fa-solid fa-bullseye" style={{ fontSize: '32px', color: 'var(--border, #CBD5E1)', marginBottom: '8px' }}></i>
            <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--text-main, #0F172A)' }}>No Program Outcomes Configured Yet</div>
            <p style={{ fontSize: '12.5px', color: 'var(--text-muted, #64748B)', margin: '4px 0 0' }}>
              Accredited program outcomes will appear here once provisioned for your academic degree branch.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {programOutcomes.map((po, idx) => (
              <div
                key={idx}
                style={{
                  border: '1px solid var(--border, var(--c-border))',
                  borderRadius: '12px',
                  padding: '18px',
                  background: 'var(--bg-canvas, #F8FAFC)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontFamily: "var(--font-sans)", fontWeight: '700', fontSize: '14px', color: 'var(--primary, #4F46E5)' }}>
                      {po.code}: {po.title}
                    </span>
                    <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary, #4F46E5)', fontSize: '12px', fontWeight: '700', padding: '3px 8px', borderRadius: '8px' }}>
                      {po.outcomeType || 'PO'}
                    </span>
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-muted, #64748B)', lineHeight: '1.5', margin: '0' }}>
                    {po.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Enrolled Subject Course Outcomes (COs) */}
      <div className="card" style={{ padding: '18px', border: '1px solid var(--border, var(--c-border))', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: '15px', fontWeight: '700', margin: '0', color: 'var(--text-main, #0F172A)' }}>
            <i className="fa-solid fa-book-open me-2" style={{ color: 'var(--primary, #4F46E5)' }}></i> Enrolled Subject Course Outcomes (COs)
          </h2>
          <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary, #4F46E5)', padding: '4px 10px', borderRadius: '12px', fontWeight: '700', fontSize: '12px' }}>
            CO-PO Attainment Active
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {subjectsCOs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted, #64748B)' }}>
              <i className="fa-solid fa-graduation-cap" style={{ fontSize: '32px', color: 'var(--border, #CBD5E1)', marginBottom: '12px' }}></i>
              <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--text-main, #0F172A)' }}>No Course Outcomes Defined Yet</div>
              <div style={{ fontSize: '12px', marginTop: '4px' }}>Course outcomes (COs) for enrolled subjects will appear here once published by faculty.</div>
            </div>
          ) : (
            subjectsCOs.map((sub, sIdx) => (
              <div key={sIdx} style={{ border: '1px solid var(--border, var(--c-border))', borderRadius: '14px', padding: '20px', background: 'var(--surface, #FFFFFF)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <h3 style={{ fontFamily: "var(--font-sans)", margin: '0', fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>
                    {sub.name} <span style={{ fontSize: '12.5px', color: 'var(--primary, #4F46E5)', fontWeight: '700' }}>({sub.code})</span>
                  </h3>
                  <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary, #4F46E5)', padding: '4px 10px', borderRadius: '12px', fontWeight: '700', fontSize: '12px' }}>
                    {sub.cos.length} Defined COs
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {sub.cos.map((co, cIdx) => (
                    <div
                      key={cIdx}
                      style={{
                        background: 'var(--bg-canvas, #F8FAFC)',
                        padding: '12px 16px',
                        borderRadius: '10px',
                        display: 'flex',
                        gap: '14px',
                        alignItems: 'flex-start',
                        border: '1px solid var(--border, var(--c-border))'
                      }}
                    >
                      <span style={{ fontWeight: '700', color: 'var(--primary, #4F46E5)', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                        {co.code}
                      </span>
                      <div style={{ flex: '1', fontSize: '13px', color: 'var(--text-main, #0F172A)', lineHeight: '1.5' }}>
                        {co.text}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
};

export default LmsObeIndex;
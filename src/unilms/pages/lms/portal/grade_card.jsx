import React, { useState, useEffect } from 'react';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import lmsStudentService from '../../../services/lmsStudent.service';
import placementsService from '../../../services/placements.service';

const initialEndSemesterResults = [];
const initialCiaBreakdown = [];

const LmsPortalGradeCard = () => {
  const [semesterGpas, setSemesterGpas] = useState([]);
  const [cgpa, setCgpa] = useState(null);
  const [loading, setLoading] = useState(false);
  const [endSemesterResults, setEndSemesterResults] = useState(initialEndSemesterResults);
  const [ciaBreakdown, setCiaBreakdown] = useState(initialCiaBreakdown);
  const [metrics, setMetrics] = useState({
    sgpa: '0.00',
    overallScore: '0%',
    clearedSubjects: 0,
    totalSubjects: 0,
    standingArrears: 0,
    earnedCredits: 0,
  });

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    const loadData = async () => {
      try {
        const [data, internApps] = await Promise.all([
          lmsStudentService.getMarks(),
          placementsService.getMyInternshipApplications().catch(() => []),
        ]);
        const completedInternships = (Array.isArray(internApps) ? internApps : []).filter((a) => a.status === 'Completed');
        const internRows = completedInternships.map((a) => {
          const hasReport = a.reportScore !== null && a.reportScore !== undefined;
          const hasViva = a.vivaScore !== null && a.vivaScore !== undefined;
          const hasBoth = hasReport && hasViva;
          const avgScore = hasBoth ? Math.round((Number(a.reportScore) + Number(a.vivaScore)) / 2) : null;
          const creditsLabel = a.creditsEarned !== null && a.creditsEarned !== undefined ? `${a.creditsEarned} Cr` : 'Pending Cr';
          return {
            id: `intern-${a.id}`,
            name: `Internship: ${a.posting?.roleTitle || 'Industry Internship'} (${a.posting?.companyName || 'Company'})`,
            code: a.certificateNumber || '—',
            cycle: `Academic Internship (${creditsLabel})`,
            date: a.certificateIssuedAt ? new Date(a.certificateIssuedAt).toLocaleDateString('en-GB') : '—',
            marks: avgScore !== null ? avgScore : 'Pending',
            grade: avgScore === null ? 'Pending' : avgScore >= 90 ? 'O' : avgScore >= 80 ? 'A+' : avgScore >= 70 ? 'A' : avgScore >= 60 ? 'B+' : avgScore >= 50 ? 'B' : 'C',
            status: avgScore !== null ? 'Pass' : 'Pending',
          };
        });
        const internCredits = completedInternships.reduce((sum, a) => {
          const hasBoth = a.reportScore !== null && a.reportScore !== undefined && a.vivaScore !== null && a.vivaScore !== undefined;
          if (!hasBoth || a.creditsEarned === null || a.creditsEarned === undefined) return sum;
          return sum + Number(a.creditsEarned);
        }, 0);

        if (data && isMounted) {
          const examRows = Array.isArray(data.examinationResults)
            ? data.examinationResults.map((r, idx) => {
                const withheld = r.status === 'RW';
                const cancelled = r.status === 'CANCELLED';
                return {
                id: r.id || idx + 1,
                name: r.courseName || 'Academic Subject',
                code: r.courseCode || 'SUB',
                cycle: `${r.examName || 'Semester Examination'}${r.semester ? ` · Sem ${r.semester}` : ''}${r.isSupplementary ? ' (Supplementary)' : ''}`,
                date: r.examDate ? r.examDate.split('-').reverse().join('/') : '—',
                marks: (withheld || cancelled) ? '—' : (r.totalMarks ?? 0),
                detail: cancelled
                  ? 'Subject cancelled (Malpractice)'
                  : withheld
                  ? ''
                  : r.maxInternal > 0
                    ? `Internal ${r.internalMarks}/${r.maxInternal} + External ${r.externalMarks}/${r.maxExternal}`
                    : `External ${r.externalRawMarks ?? r.externalMarks}/${r.externalRawMax ?? r.maxExternal}`,
                failReason: r.failReason || '',
                grade: r.grade || '—',
                status: cancelled ? 'Cancelled' : withheld ? 'Withheld' : r.status === 'PASSED' ? 'Pass' : r.status === 'ABSENT' ? 'Absent' : r.status === 'FAILED' ? 'Fail' : (r.status || 'Pass')
              };
              })
            : [];
          setSemesterGpas(Array.isArray(data.semesters) ? data.semesters : []);
          setCgpa(data.sgpaPending || data.cgpa === null || data.cgpa === undefined ? null : Number(data.cgpa));
          const combined = [...examRows, ...internRows];
          if (combined.length > 0) {
            setEndSemesterResults(combined);

            const passedCount = combined.filter((m) => m.status === 'Pass').length;
            const avgScore = Math.round(combined.reduce((acc, m) => acc + Number(m.marks || 0), 0) / combined.length);

            setMetrics((prev) => ({
              ...prev,
              sgpa: data.sgpaPending || data.sgpa === null || data.sgpa === undefined ? 'Pending' : Number(data.sgpa).toFixed(2),
              overallScore: `${avgScore}%`,
              clearedSubjects: passedCount,
              totalSubjects: combined.length,
              standingArrears: data.backlogsCount ?? (combined.length - passedCount),
              earnedCredits: (Number(data.totalCreditsEarned) || 0) + internCredits,
            }));
          }

          if (Array.isArray(data.continuousAssessments) && data.continuousAssessments.length > 0) {
            const mappedCia = data.continuousAssessments.map((ca, idx) => ({
              id: ca.id || idx + 1,
              subject: ca.courseName || 'Course Assessment',
              code: ca.courseCode || 'CIA',
              component: ca.name || 'Continuous Assessment',
              maxMarks: ca.maxMarks || 25,
              marksScored: ca.score ?? 20,
              scorePct: `${Math.round(((ca.score ?? 20) / (ca.maxMarks || 25)) * 100)}%`
            }));
            setCiaBreakdown(mappedCia);
          }
        }
      } catch (err) {
        console.warn('Failed to load live grade card, showing cached records:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadData();
    return () => { isMounted = false; };
  }, []);

  const {
    currentPage: endPage,
    setCurrentPage: setEndPage,
    pageSize: endSize,
    setPageSize: setEndSize,
    paginatedItems: paginatedEndResults,
    totalItems: totalEndResults
  } = useTablePagination(endSemesterResults, 5);

  const {
    currentPage: ciaPage,
    setCurrentPage: setCiaPage,
    pageSize: ciaSize,
    setPageSize: setCiaSize,
    paginatedItems: paginatedCia,
    totalItems: totalCia
  } = useTablePagination(ciaBreakdown, 5);

  return (
    <>
      {/* Compact Page Header */}
      <div className="lms-page-header" style={{ marginBottom: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h1 style={{ fontSize: '15px', fontWeight: '700', margin: '0 0 3px', color: 'var(--text-main, #0F172A)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-award" style={{ color: 'var(--warning, #F59E0B)', fontSize: '16px' }}></i>{' '}
              Academic Grade Card &amp; Transcripts
            </h1>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted, #64748B)' }}>
              Your internal and semester exam results.
            </p>
          </div>
          <button
            onClick={() => window.print()}
            className="btn btn-outline"
            style={{
              borderColor: 'var(--primary, #4F46E5)',
              color: 'var(--primary, #4F46E5)',
              fontWeight: '700',
              fontSize: '12px',
              padding: '5px 12px',
              borderRadius: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'var(--surface, #FFFFFF)',
              cursor: 'pointer'
            }}
          >
            <i className="fa-solid fa-print"></i> Print Grade Sheet
          </button>
        </div>
      </div>

      {/* Reduced-Size Academic Summary KPI Cards */}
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
            Latest term SGPA
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--primary, #4F46E5)', marginTop: '2px', lineHeight: '1.2' }}>
            {endSemesterResults.length === 0 || metrics.sgpa === 'Pending' ? 'Pending' : metrics.sgpa}{' '}
            {endSemesterResults.length > 0 && metrics.sgpa !== 'Pending' && (
              <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>/ 10</span>
            )}
          </div>
          <div style={{ fontSize: '12px', color: endSemesterResults.length === 0 || metrics.sgpa === 'Pending' ? 'var(--text-muted, #64748B)' : endSemesterResults.some((r) => r.status === 'Fail' || r.status === 'Absent' || r.grade === 'F' || r.grade === 'AB') ? '#DC2626' : 'var(--success, #10B981)', fontWeight: '700', marginTop: '2px' }}>
            <i className={`fa-solid ${endSemesterResults.length === 0 || metrics.sgpa === 'Pending' ? 'fa-clock' : endSemesterResults.some((r) => r.status === 'Fail' || r.status === 'Absent' || r.grade === 'F' || r.grade === 'AB') ? 'fa-triangle-exclamation' : 'fa-arrow-trend-up'} me-1`}></i>
            {endSemesterResults.length === 0
              ? 'Results not yet published'
              : metrics.sgpa === 'Pending'
              ? 'Pending remaining subjects'
              : endSemesterResults.some((r) => r.status === 'Fail' || r.status === 'Absent' || r.grade === 'F' || r.grade === 'AB')
              ? 'Arrear / Fail Standing'
              : Number(metrics.sgpa) >= 7.5
              ? 'First Class with Distinction'
              : Number(metrics.sgpa) >= 6.0
              ? 'First Class'
              : 'Pass Standing'}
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
            Overall Score
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '2px', lineHeight: '1.2' }}>
            {metrics.overallScore}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '2px' }}>
            Aggregate Marks Percentage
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
            Subjects Cleared
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: '#06B6D4', marginTop: '2px', lineHeight: '1.2' }}>
            {metrics.clearedSubjects} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>/ {metrics.totalSubjects}</span>
          </div>
          <div style={{ fontSize: '12px', color: Number(metrics.standingArrears) > 0 ? '#DC2626' : 'var(--success, #10B981)', fontWeight: '700', marginTop: '2px' }}>
            <i className={`fa-solid ${Number(metrics.standingArrears) > 0 ? 'fa-triangle-exclamation' : 'fa-circle-check'} me-1`}></i> {metrics.standingArrears} Standing Arrears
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
            Earned Credits
          </div>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--warning, #F59E0B)', marginTop: '2px', lineHeight: '1.2' }}>
            {metrics.earnedCredits} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Credits</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '2px' }}>
            Curriculum Total
          </div>
        </div>
      </div>

      {/* University End-Semester Results Table Card */}
      <div className="card" style={{ padding: '16px 18px', borderRadius: '12px', marginBottom: '18px', border: '1px solid var(--border, var(--c-border))', background: 'var(--surface, #FFFFFF)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: '14px', fontWeight: '700', margin: '0', color: 'var(--text-main, #0F172A)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-building-columns" style={{ color: 'var(--primary, #4F46E5)', fontSize: '14px' }}></i>{' '}
            University End-Semester Examination Results
          </h2>
          <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary, #4F46E5)', fontSize: '12px', padding: '3px 8px', borderRadius: '8px', fontWeight: '700' }}>
            Controller of Examinations (COE)
          </span>
        </div>

        <div style={{ overflowX: 'auto', border: '1px solid var(--border, var(--c-border))', borderRadius: '8px' }}>
          {(semesterGpas.length > 0 || cgpa !== null) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '8px 4px 10px', fontSize: '12px' }}>
              {semesterGpas.map((sg) => (
                <span key={sg.semester} style={{ padding: '3px 9px', borderRadius: '999px', background: 'var(--c-brand-tint)', color: '#3730A3', fontWeight: 700 }}>
                  Sem {sg.semester || '—'}: SGPA {Number(sg.sgpa).toFixed(2)} · {sg.earnedCredits}/{sg.credits} credits
                </span>
              ))}
              {cgpa !== null && (
                <span style={{ padding: '3px 9px', borderRadius: '999px', background: 'var(--c-success-bg)', color: '#166534', fontWeight: 700 }}>CGPA {cgpa.toFixed(2)}</span>
              )}
            </div>
          )}
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', margin: 0 }}>
            <thead>
              <tr style={{ background: 'var(--bg-canvas, #F8FAFC)' }}>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Subject Name</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Code</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Exam Cycle</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Exam Date</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Marks (100)</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Grade</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={7} rows={endSize || 5} />
              ) : paginatedEndResults.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '22px', color: 'var(--text-muted)' }}>
                    No end-semester examination results found.
                  </td>
                </tr>
              ) : (
                paginatedEndResults.map((m) => (
                  <tr key={m.id} style={{ borderBottom: '1px solid var(--border, var(--c-border))' }}>
                    <td style={{ padding: '10px 12px' }}>
                      <strong style={{ color: 'var(--text-main, #0F172A)', fontSize: '12px' }}>{m.name}</strong>
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', fontWeight: '700', color: 'var(--primary, #4F46E5)' }}>
                      {m.code}
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--text-muted, #64748B)' }}>
                      {m.cycle}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: '12px' }}>
                      {m.date}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: '700', fontSize: '12.5px', color: 'var(--text-main, #0F172A)' }}>
                      {m.marks}
                      {m.detail && <div style={{ fontSize: '12px', fontWeight: '500', color: 'var(--text-muted, #64748B)' }}>{m.detail}</div>}
                      {m.failReason && <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-danger-fg)' }}>{m.failReason}</div>}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: '700', fontSize: '12px', color: 'var(--primary, #4F46E5)' }}>
                      {m.grade}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <span
                        className="badge"
                        style={{
                          background: m.status === 'Withheld' ? 'rgba(245, 158, 11, 0.14)' : (m.status === 'Fail' || m.status === 'Absent' || m.status === 'Cancelled') ? 'rgba(220, 38, 38, 0.10)' : 'rgba(16, 185, 129, 0.12)',
                          color: m.status === 'Withheld' ? '#B45309' : (m.status === 'Fail' || m.status === 'Absent' || m.status === 'Cancelled') ? '#B91C1C' : 'var(--success, #10B981)',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontWeight: '700',
                          fontSize: '12px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        <i className={`fa-solid ${m.status === 'Withheld' ? 'fa-hourglass-half' : m.status === 'Cancelled' ? 'fa-ban' : (m.status === 'Fail' || m.status === 'Absent') ? 'fa-circle-xmark' : 'fa-circle-check'}`}></i> {m.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={endPage}
          totalItems={totalEndResults}
          pageSize={endSize}
          onPageChange={setEndPage}
          onPageSizeChange={setEndSize}
          pageSizeOptions={[5, 10, 20]}
          itemName="exam results"
        />
      </div>

      {/* CIA Breakdown Table Card */}
      <div className="card" style={{ padding: '16px 18px', borderRadius: '12px', border: '1px solid var(--border, var(--c-border))', background: 'var(--surface, #FFFFFF)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: '14px', fontWeight: '700', margin: '0', color: 'var(--text-main, #0F172A)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-pen-ruler" style={{ color: '#06B6D4', fontSize: '14px' }}></i>{' '}
            Continuous Internal Assessments (CIA Breakdown)
          </h2>
          <span className="badge" style={{ background: 'rgba(6, 182, 212, 0.1)', color: '#0891B2', fontSize: '12px', padding: '3px 8px', borderRadius: '8px', fontWeight: '700' }}>
            Internal Weightage 40%
          </span>
        </div>

        <div style={{ overflowX: 'auto', border: '1px solid var(--border, var(--c-border))', borderRadius: '8px' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', margin: 0 }}>
            <thead>
              <tr style={{ background: 'var(--bg-canvas, #F8FAFC)' }}>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Subject Name</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Assessment Component</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Max Marks</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Marks Scored</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted, #64748B)' }}>Score %</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={5} rows={ciaSize || 5} />
              ) : paginatedCia.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '22px', color: 'var(--text-muted)' }}>
                    No internal assessments found.
                  </td>
                </tr>
              ) : (
                paginatedCia.map((im) => (
                  <tr key={im.id} style={{ borderBottom: '1px solid var(--border, var(--c-border))' }}>
                    <td style={{ padding: '10px 12px' }}>
                      <strong style={{ color: 'var(--text-main, #0F172A)', fontSize: '12px' }}>{im.subject}</strong>{' '}
                      <span style={{ color: 'var(--text-muted, #64748B)', fontSize: '12px' }}>({im.code})</span>
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: '600', color: 'var(--text-main, #0F172A)', fontSize: '12px' }}>
                      {im.component}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-muted, #64748B)', fontSize: '12px' }}>
                      {im.maxMarks}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: '700', color: 'var(--primary, #4F46E5)', fontSize: '12px' }}>
                      {im.marksScored}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <span
                        className="badge"
                        style={{
                          background: 'rgba(99, 102, 241, 0.1)',
                          color: 'var(--primary, #4F46E5)',
                          padding: '2px 7px',
                          borderRadius: '6px',
                          fontWeight: '700',
                          fontSize: '12px'
                        }}
                      >
                        {im.scorePct}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={ciaPage}
          totalItems={totalCia}
          pageSize={ciaSize}
          onPageChange={setCiaPage}
          onPageSizeChange={setCiaSize}
          pageSizeOptions={[5, 10, 20]}
          itemName="internal assessments"
        />
      </div>
    </>
  );
};

export default LmsPortalGradeCard;

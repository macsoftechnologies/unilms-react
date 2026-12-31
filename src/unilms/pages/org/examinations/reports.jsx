import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, downloadTableExport } from '../../../components';
import examinationsService from '../../../services/examinations.service';
import academicsService from '../../../services/academics.service';
import studentsService from '../../../services/students.service';
import { parentService } from '../../../services/parent.service';
import apiClient from '../../../services/api';

const OrgExaminationsReports = () => {
  // Master Data
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [defaulters, setDefaulters] = useState([]);
  const [examSummaries, setExamSummaries] = useState([]);
  const [loading, setLoading] = useState(true);

  // 4-Tier Cascading Filter State
  const [selectedDeptId, setSelectedDeptId] = useState('ALL');
  const [selectedProgramId, setSelectedProgramId] = useState('ALL');
  const [selectedExamId, setSelectedExamId] = useState('ALL');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentGradeData, setStudentGradeData] = useState(null);
  const [activeTab, setActiveTab] = useState('defaulters');
  const [reportError, setReportError] = useState('');

  const loadReportData = async () => {
    setLoading(true);
    setReportError('');
    try {
      const [deptRes, progRes, examRes, stuRes, reportRes] = await Promise.all([
        academicsService.getDepartments(),
        academicsService.getPrograms(),
        examinationsService.getExams(),
        studentsService.lookupStudents({ limit: 100 }),
        examinationsService.getReports(selectedExamId !== 'ALL' ? selectedExamId : undefined),
      ]);

      const depts = Array.isArray(deptRes) ? deptRes : (deptRes?.data || []);
      const progs = Array.isArray(progRes) ? progRes : (progRes?.data || []);
      const exms = Array.isArray(examRes) ? examRes : (examRes?.data || []);
      const stus = Array.isArray(stuRes) ? stuRes : (stuRes?.items || stuRes?.data || []);

      setDepartments(depts);
      setPrograms(progs);
      setExams(exms);
      setStudents(stus);

      if (stus.length > 0 && !selectedStudentId) {
        setSelectedStudentId(stus[0].id);
      }

      if (reportRes) {
        setDefaulters(reportRes.defaulters || []);
        
        // Compute summary metrics per exam
        const exList = reportRes.exams || [];
        const summaries = exList.map(e => {
          let totalMarksCount = 0;
          let passCount = 0;
          (e.schedules || []).forEach(sch => {
            (sch.marks || []).forEach(m => {
              totalMarksCount++;
              const passM = sch.passMarks || sch.passingMarks || 40;
              if (!m.isAbsent && Number(m.marksObtained) >= passM) {
                passCount++;
              }
            });
          });

          const passRate = totalMarksCount > 0 ? `${Math.round((passCount / totalMarksCount) * 100)}%` : '—';
          return {
            id: e.id,
            exam_name: e.title || e.name || 'Exam Cycle',
            type: e.type || 'REGULAR',
            schedulesCount: (e.schedules || []).length,
            totalMarksCount: totalMarksCount,
            pass_rate: passRate,
          };
        });
        setExamSummaries(summaries);
      }
    } catch (err) {
      console.error('Failed to load exam report data:', err);
      const status = err?.response?.status;
      setReportError(
        status === 403
          ? 'Access denied: you do not have permission to view Examination Reports & Gazette.'
          : err?.response?.data?.message || 'Failed to load examination reports.',
      );
      setDefaulters([]);
      setExamSummaries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReportData();
  }, [selectedExamId]);

  useEffect(() => {
    if (activeTab !== 'progress' || !selectedStudentId) return;
    let cancelled = false;
    apiClient.get(`/examinations/student-grade-card/${selectedStudentId}`).then((res) => {
      if (!cancelled) setStudentGradeData(res?.data || res || null);
    }).catch(() => {
      if (!cancelled) setStudentGradeData(null);
    });
    return () => { cancelled = true; };
  }, [activeTab, selectedStudentId]);

  // Filtering for Defaulters table
  const filteredDefaulters = defaulters.filter(d => {
    if (selectedProgramId !== 'ALL') {
      const progMatch = (d.program || '').toLowerCase();
      const selProg = programs.find(p => p.id === selectedProgramId);
      if (selProg && !progMatch.includes(selProg.code?.toLowerCase()) && !progMatch.includes(selProg.name?.toLowerCase())) {
        return false;
      }
    }
    return true;
  });

  const {
    currentPage: defPage,
    setCurrentPage: setDefPage,
    pageSize: defSize,
    setPageSize: setDefSize,
    paginatedItems: paginatedDefaulters,
    totalItems: totalDefaulters
  } = useTablePagination(filteredDefaulters, 10);

  const {
    currentPage: sumPage,
    setCurrentPage: setSumPage,
    pageSize: sumSize,
    setPageSize: setSumSize,
    paginatedItems: paginatedSummary,
    totalItems: totalSummary
  } = useTablePagination(examSummaries, 10);

  // Student details for Progress Tab
  const currStudent = students.find(s => s.id === selectedStudentId) || null;

  return (
    <>
      <section className="view-section active">
        {/* Top Header Card */}
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: 'clamp(16px, 3vw, 22px) clamp(18px, 3vw, 26px)',
            marginBottom: '20px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                minWidth: '46px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #059669, #0D9488)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(5, 150, 105, 0.3)'
              }}
            >
              <i className="fa-solid fa-chart-pie"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Exam reports
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Results, pass percentage and transcripts.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link 
              to="/unilms/org/examinations" 
              className="btn btn-outline" 
              style={{ background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <i className="fa-solid fa-graduation-cap" style={{ color: 'var(--c-success-fg)' }}></i>
              <span>Exam Cycles</span>
            </Link>
            <Link 
              to="/unilms/org/examinations/hall_tickets" 
              className="btn btn-outline" 
              style={{ background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <i className="fa-solid fa-ticket" style={{ color: 'var(--c-success-fg)' }}></i>
              <span>Hall Tickets</span>
            </Link>
            <button
              type="button"
              disabled={selectedExamId === 'ALL'}
              title={selectedExamId === 'ALL' ? 'Select a specific Exam Cycle below first' : 'Export results in official NAD CSV format'}
              onClick={() => downloadTableExport('/examinations/results/nad-export', { examId: selectedExamId, mode: 'nad' }, `nad-results-${selectedExamId.slice(0, 8)}.csv`)}
              className="btn btn-primary"
              style={{ background: selectedExamId === 'ALL' ? '#94A3B8' : '#059669', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: selectedExamId === 'ALL' ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <i className="fa-solid fa-file-csv"></i>
              <span>Export for NAD</span>
            </button>
            <button
              type="button"
              disabled={selectedExamId === 'ALL'}
              title={selectedExamId === 'ALL' ? 'Select a specific Exam Cycle below first' : 'Download students missing APAAR ID for this exam'}
              onClick={() => downloadTableExport('/examinations/results/nad-export', { examId: selectedExamId, mode: 'missing' }, `nad-missing-apaar-${selectedExamId.slice(0, 8)}.csv`)}
              className="btn btn-outline"
              style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #FECACA', padding: '10px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: selectedExamId === 'ALL' ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <i className="fa-solid fa-user-slash"></i>
              <span>Missing APAAR</span>
            </button>
          </div>
        </div>

        {/* 4-Tier Cascading Academic Filter Bar */}
        <div
          className="card"
          style={{
            padding: '16px 20px',
            borderRadius: '14px',
            marginBottom: '20px',
            border: '1px solid var(--border-color)',
            background: 'var(--card-bg, #fff)',
            boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <i className="fa-solid fa-filter" style={{ color: 'var(--c-success-fg)', fontSize: '13px' }}></i>
            <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-strong)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Gazette &amp; Tabulation Filter Bar
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', alignItems: 'center' }}>
            {/* Tier 1: Department */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>DEPARTMENT</label>
              <select
                value={selectedDeptId}
                onChange={(e) => {
                  setSelectedDeptId(e.target.value);
                  setSelectedProgramId('ALL');
                }}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', fontWeight: '600', background: 'var(--c-surface)' }}
              >
                <option value="ALL">All Departments</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>

            {/* Tier 2: Degree Program */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>DEGREE PROGRAM</label>
              <select
                value={selectedProgramId}
                onChange={(e) => setSelectedProgramId(e.target.value)}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', fontWeight: '600', background: 'var(--c-surface)' }}
              >
                <option value="ALL">All Programs</option>
                {(selectedDeptId === 'ALL' ? programs : programs.filter(p => p.departmentId === selectedDeptId || p.department_id === selectedDeptId)).map(p => (
                  <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                ))}
              </select>
            </div>

            {/* Tier 3: Exam Cycle */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>EXAM CYCLE</label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', fontWeight: '600', background: 'var(--c-surface)' }}
              >
                <option value="ALL">All Exam Cycles</option>
                {exams.map(e => (
                  <option key={e.id} value={e.id}>{e.title || e.name} ({e.type})</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Tab Buttons */}
        <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <button 
            type="button" 
            onClick={() => setActiveTab('defaulters')}
            className={`btn ${activeTab === 'defaulters' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '9px 18px', borderRadius: '8px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', background: activeTab === 'defaulters' ? '#059669' : '#fff', color: activeTab === 'defaulters' ? '#fff' : 'var(--text-primary)', border: '1px solid var(--border-color)' }}
          >
            <i className="fa-solid fa-user-xmark" style={{ marginRight: '6px' }}></i> D-Form: Fee Defaulters ({filteredDefaulters.length})
          </button>
          <button 
            type="button" 
            onClick={() => setActiveTab('summary')}
            className={`btn ${activeTab === 'summary' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '9px 18px', borderRadius: '8px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', background: activeTab === 'summary' ? '#059669' : '#fff', color: activeTab === 'summary' ? '#fff' : 'var(--text-primary)', border: '1px solid var(--border-color)' }}
          >
            <i className="fa-solid fa-chart-pie" style={{ marginRight: '6px' }}></i> Institutional Result Summary
          </button>
          <button 
            type="button" 
            onClick={() => setActiveTab('progress')}
            className={`btn ${activeTab === 'progress' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '9px 18px', borderRadius: '8px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', background: activeTab === 'progress' ? '#059669' : '#fff', color: activeTab === 'progress' ? '#fff' : 'var(--text-primary)', border: '1px solid var(--border-color)' }}
          >
            <i className="fa-solid fa-graduation-cap" style={{ marginRight: '6px' }}></i> Student Grade Card
          </button>
        </div>

        {/* TAB 1: D-Form Defaulters */}
        {activeTab === 'defaulters' && (
          <div className="card" style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>D-Form: Exam Fee Defaulters Ledger</h3>
            <p style={{ color: 'var(--c-text-muted)', fontSize: '13px', margin: '0 0 16px' }}>Enrolled candidates with uncollected examination dues &bull; Hall ticket release blocked by Module 03 Gate</p>
            
            <div className="table-responsive" style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', background: 'var(--c-surface-subtle)' }}>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Exam Name</th>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Candidate Name</th>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Roll Number &amp; Program</th>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'right' }}>Unpaid Amount Due</th>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'center' }}>Gate Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={5} rows={defSize || 5} />
                  ) : paginatedDefaulters.length > 0 ? (
                    paginatedDefaulters.map(d => (
                      <tr key={d.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '12px 14px', fontWeight: '600', color: 'var(--text-primary)', fontSize: '13px' }}>{d.exam_name}</td>
                        <td style={{ padding: '12px 14px', fontSize: '13px', fontWeight: '700' }}>{d.first_name} {d.last_name}</td>
                        <td style={{ padding: '12px 14px' }}>
                          <span style={{ fontFamily: 'monospace', fontWeight: '700', color: 'var(--c-text)', background: 'var(--c-surface-subtle)', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }}>
                            {d.roll_number}
                          </span>
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)', marginLeft: '6px' }}>&bull; {d.program}</span>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                          <span style={{ color: 'var(--c-danger-fg)', fontWeight: '700', fontSize: '13px' }}>{d.due_amount}</span>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <span className="badge" style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700' }}>
                            <i className="fa-solid fa-lock" style={{ marginRight: '4px' }}></i> WITHHELD
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : reportError ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '36px', color: 'var(--c-danger-fg)', fontWeight: '600' }}>
                        <i className="fa-solid fa-lock" style={{ fontSize: '28px', display: 'block', marginBottom: '8px' }}></i>
                        {reportError}
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '36px', color: 'var(--c-success-fg)', fontWeight: '600' }}>
                        <i className="fa-solid fa-circle-check" style={{ fontSize: '28px', display: 'block', marginBottom: '8px' }}></i>
                        All student fees cleared. Zero exam defaulters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <TablePagination
                currentPage={defPage}
                totalItems={totalDefaulters}
                pageSize={defSize}
                onPageChange={setDefPage}
                onPageSizeChange={setDefSize}
                itemName="defaulters"
              />
            </div>
          </div>
        )}

        {/* TAB 2: Institutional Result Summary */}
        {activeTab === 'summary' && (
          <div className="card" style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>Institutional Examination Analytics</h3>
            <p style={{ color: 'var(--c-text-muted)', fontSize: '13px', margin: '0 0 16px' }}>Session-wise schedule counts, candidate participation &amp; overall passing ratios</p>
            
            <div className="table-responsive" style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', background: 'var(--c-surface-subtle)' }}>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Exam Cycle Title</th>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Type</th>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Scheduled Courses</th>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Evaluated Marks</th>
                    <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'right' }}>Pass Percentage</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={5} rows={sumSize || 5} />
                  ) : paginatedSummary.length > 0 ? (
                    paginatedSummary.map(c => (
                      <tr key={c.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>{c.exam_name}</td>
                        <td style={{ padding: '12px 14px' }}>
                          <span className="badge" style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', padding: '2px 6px', borderRadius: '4px', fontSize: '12px', fontWeight: '700' }}>
                            {c.type}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: '13px' }}><strong>{c.schedulesCount}</strong> Papers</td>
                        <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--c-text)' }}>{c.totalMarksCount} submissions</td>
                        <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                          <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', padding: '4px 8px', borderRadius: '4px', fontWeight: '700', fontSize: '12px' }}>
                            {c.pass_rate}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No examination summary data found.</td></tr>
                  )}
                </tbody>
              </table>

              <TablePagination
                currentPage={sumPage}
                totalItems={totalSummary}
                pageSize={sumSize}
                onPageChange={setSumPage}
                onPageSizeChange={setSumSize}
                itemName="summaries"
              />
            </div>
          </div>
        )}

        {/* TAB 3: Student Progress Report */}
        {activeTab === 'progress' && (
          <div className="card" style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '18px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>Student Grade Card &amp; Academic Transcript</h3>
                <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>Subject-wise marks evaluation &amp; passing certifications</p>
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <select 
                  value={selectedStudentId} 
                  onChange={(e) => setSelectedStudentId(e.target.value)} 
                  style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px', fontSize: '13px' }}
                >
                  {students.map(s => (
                    <option key={s.id} value={s.id}>{s.firstName} {s.lastName} ({s.rollNumber || 'Enrolled'})</option>
                  ))}
                </select>
                <button 
                  type="button" 
                  onClick={() => window.print()}
                  className="btn btn-outline" 
                  style={{ height: '38px', padding: '0 14px', borderRadius: '8px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <i className="fa-solid fa-print"></i> Print Grade Sheet
                </button>
              </div>
            </div>

            {currStudent ? (
              <div style={{ background: 'var(--c-surface-subtle)', padding: '16px 20px', borderRadius: '10px', marginBottom: '20px', border: '1px solid var(--border-color)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>STUDENT NAME</div>
                  <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{currStudent.firstName} {currStudent.lastName}</div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>ROLL / REGISTRATION NO.</div>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--c-brand)', fontFamily: 'monospace' }}>{currStudent.rollNumber || currStudent.enrollmentNumber || 'N/A'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>DEGREE PROGRAM</div>
                  <div style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--c-text-strong)' }}>{currStudent.program?.name || 'Academic Degree Program'}</div>
                </div>
              </div>
            ) : (
              <div style={{ background: 'var(--c-surface-subtle)', padding: '18px', borderRadius: '10px', marginBottom: '20px', border: '1px solid var(--border-color)', textAlign: 'center', color: 'var(--c-text-muted)' }}>
                <i className="fa-solid fa-user-xmark" style={{ fontSize: '28px', marginBottom: '8px', display: 'block', color: 'var(--c-text-muted)' }}></i>
                Please select an enrolled student from the dropdown to view their official progress and grade report.
              </div>
            )}

            {studentGradeData?.examinationResults?.length > 0 ? (
              <div className="table-responsive" style={{ width: '100%', overflowX: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', padding: '10px 14px', background: 'var(--c-brand-tint)', borderRadius: '8px' }}>
                  <span style={{ fontWeight: '700', color: '#3730A3', fontSize: '13px' }}>
                    {studentGradeData.sgpaPending ? 'SGPA Pending (Remaining subjects not yet published)' : `CGPA: ${Number(studentGradeData.cgpa || 0).toFixed(2)} · Latest SGPA: ${Number(studentGradeData.sgpa || 0).toFixed(2)}${Array.isArray(studentGradeData.semesters) && studentGradeData.semesters.length > 1 ? ` (${studentGradeData.semesters.map((sg) => `Sem ${sg.semester}: ${Number(sg.sgpa).toFixed(2)}`).join(', ')})` : ''}`}
                  </span>
                  <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>
                    Credits Earned: {studentGradeData.totalCreditsEarned || 0} | Standing Backlogs: {studentGradeData.backlogsCount || 0}
                  </span>
                </div>
                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', background: 'var(--c-surface-subtle)' }}>
                      <th style={{ padding: '10px 14px', fontSize: '12px' }}>Code</th>
                      <th style={{ padding: '10px 14px', fontSize: '12px' }}>Subject</th>
                      <th style={{ padding: '10px 14px', fontSize: '12px' }}>Exam Cycle</th>
                      <th style={{ padding: '10px 14px', fontSize: '12px', textAlign: 'right' }}>Marks</th>
                      <th style={{ padding: '10px 14px', fontSize: '12px', textAlign: 'center' }}>Grade</th>
                      <th style={{ padding: '10px 14px', fontSize: '12px', textAlign: 'center' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentGradeData.examinationResults.map((r, i) => (
                      <tr key={r.id || i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 14px', fontWeight: '700', color: 'var(--c-brand)' }}>{r.courseCode}</td>
                        <td style={{ padding: '10px 14px', fontWeight: '600' }}>{r.courseName}</td>
                        <td style={{ padding: '10px 14px', fontSize: '12px', color: 'var(--c-text-muted)' }}>{r.examName}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: '700' }}>{r.totalMarks} / {r.maxMarks}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'center', fontWeight: '700' }}>{r.grade}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                          <span style={{ padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', background: r.status === 'PASSED' ? '#DCFCE7' : '#FEE2E2', color: r.status === 'PASSED' ? '#166534' : '#DC2626' }}>
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '30px', color: 'var(--c-text-muted)' }}>
                <i className="fa-solid fa-certificate" style={{ fontSize: '36px', color: 'var(--c-text-muted)', marginBottom: '10px', display: 'block' }}></i>
                No published examination marks found for this student yet. Publish exam cycle results to generate the official grade sheet.
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
};

export default OrgExaminationsReports;

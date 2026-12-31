import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import academicsService from '../../../services/academics.service';
import studentsService from '../../../services/students.service';
import examinationsService from '../../../services/examinations.service';
import apiClient from '../../../services/api';

const OrgExaminationsApplications = () => {
  // Master Data
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);

  // 4-Tier Cascading Filter State
  const [selectedDeptId, setSelectedDeptId] = useState('ALL');
  const [selectedProgramId, setSelectedProgramId] = useState('ALL');
  const [selectedCohortId, setSelectedCohortId] = useState('ALL');
  const [selectedExamId, setSelectedExamId] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Register Modal State
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [formStudentId, setFormStudentId] = useState('');
  const [formExamId, setFormExamId] = useState('');
  const [formStatus, setFormStatus] = useState('Approved');
  const [formFeePaid, setFormFeePaid] = useState(true);

  const showToast = (text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [deptRes, progRes, cohortRes, examRes, stuRes] = await Promise.all([
        academicsService.getDepartments(),
        academicsService.getPrograms(),
        academicsService.getCohorts(),
        examinationsService.getExams(),
        studentsService.getStudents(),
      ]);

      const depts = Array.isArray(deptRes) ? deptRes : (deptRes?.data || []);
      const progs = Array.isArray(progRes) ? progRes : (progRes?.data || []);
      const cohs = Array.isArray(cohortRes) ? cohortRes : (cohortRes?.data || []);
      const exms = Array.isArray(examRes) ? examRes : (examRes?.data || []);
      const stus = Array.isArray(stuRes) ? stuRes : (stuRes?.data || []);

      setDepartments(depts);
      setPrograms(progs);
      setCohorts(cohs);
      setExams(exms);
      setStudents(stus);

      if (stus.length > 0 && !formStudentId) setFormStudentId(stus[0].id);
      if (exms.length > 0 && !formExamId) setFormExamId(exms[0].id);

      // Load real exam applications from student_exam_registrations table
      const remoteApps = await examinationsService.getApplications();
      const mapped = (Array.isArray(remoteApps) ? remoteApps : []).map((a) => ({
        id: a.id,
        student_id: a.studentId,
        first_name: a.student?.firstName || 'Student',
        last_name: a.student?.lastName || '',
        roll_number: a.student?.rollNumber || 'N/A',
        program_id: a.student?.programId || a.student?.program?.id,
        program_name: a.student?.program?.name || 'Program',
        cohort_id: a.student?.cohortId || a.student?.cohort?.id,
        cohort_name: a.student?.cohort?.name || 'Batch',
        exam_id: a.examId,
        exam_name: a.examName,
        hall_ticket_number: a.hallTicketNumber,
        created_at: a.createdAt ? String(a.createdAt).slice(0, 10) : '',
        fee_paid: a.feeStatus === 'Paid' || a.feeStatus === 'Free',
        fee_status: a.feeStatus,
        status: a.status || 'Pending',
        reject_reason: a.rejectReason,
      }));
      setApplications(mapped);
    } catch (err) {
      console.error('Failed to load exam applications master data:', err);
      showToast('Error loading application records from server', 'danger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const persistApps = (updated) => {
    setApplications(updated);
  };

  // Cascading filters
  const availablePrograms = selectedDeptId === 'ALL'
    ? programs
    : programs.filter(p => p.departmentId === selectedDeptId || p.department_id === selectedDeptId);

  const availableCohorts = selectedProgramId === 'ALL'
    ? cohorts
    : cohorts.filter(c => c.programId === selectedProgramId || c.program_id === selectedProgramId);

  const filteredApplications = applications.filter(app => {
    if (selectedProgramId !== 'ALL' && app.program_id && app.program_id !== selectedProgramId) return false;
    if (selectedCohortId !== 'ALL' && app.cohort_id && app.cohort_id !== selectedCohortId) return false;
    if (selectedExamId !== 'ALL' && app.exam_id !== selectedExamId) return false;
    if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const sName = `${app.first_name} ${app.last_name}`.toLowerCase();
      const roll = (app.roll_number || '').toLowerCase();
      return sName.includes(q) || roll.includes(q);
    }
    return true;
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedApps,
    totalItems
  } = useTablePagination(filteredApplications, 10);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    const st = students.find(s => s.id === formStudentId);
    const ex = exams.find(x => x.id === formExamId);
    if (!st || !ex) {
      showToast('Please select a valid student and exam cycle.', 'danger');
      return;
    }

    try {
      await examinationsService.createApplication({
        studentId: st.id,
        examId: ex.id,
        status: formStatus,
        feePaid: Boolean(formFeePaid),
      });
      showToast(`Registered examination candidature for ${st.firstName} ${st.lastName}!`);
      setIsRegisterModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.message || err.message || 'Failed to register candidature.', 'danger');
    }
  };

  const handleStatusUpdate = async (id, newStatus) => {
    try {
      let rejectReason;
      if (newStatus === 'Rejected') {
        rejectReason = window.prompt('Enter rejection reason:');
        if (!rejectReason || !rejectReason.trim()) {
          showToast('Rejection reason is required.', 'danger');
          return;
        }
      }
      await examinationsService.decideApplication(id, {
        decision: newStatus,
        rejectReason: rejectReason?.trim(),
      });
      showToast(`Application ${newStatus}.`);
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.message || err.message || 'Failed to decide application.', 'danger');
    }
  };

  const handleToggleFee = async (id) => {
    const target = applications.find(a => a.id === id);
    if (!target) return;
    try {
      await examinationsService.toggleApplicationFee(id, { feePaid: !target.fee_paid });
      showToast('Student fee clearance status updated.');
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.message || err.message || 'Failed to update fee clearance.', 'danger');
    }
  };

  return (
    <>
      {/* Toast Notification */}
      {toastMsg && (
        <div style={{
          position: 'fixed',
          bottom: '20px',
          right: '24px',
          zIndex: 99999,
          background: toastMsg.type === 'danger' ? '#EF4444' : '#10B981',
          color: '#fff',
          padding: '12px 20px',
          borderRadius: '10px',
          fontWeight: '600',
          boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <i className={toastMsg.type === 'danger' ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-circle-check'}></i>
          {toastMsg.text}
        </div>
      )}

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
              background: 'linear-gradient(135deg, #22C55E, #16A34A)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              boxShadow: '0 4px 14px rgba(22, 163, 74, 0.3)'
            }}
          >
            <i className="fa-solid fa-address-card"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Exam applications
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Review exam registrations and approve hall tickets.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            to="/unilms/org/examinations/hall_tickets"
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none' }}
          >
            <i className="fa-solid fa-ticket"></i>
            <span>Hall Tickets</span>
          </Link>
          <button
            onClick={() => setIsRegisterModalOpen(true)}
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', background: 'linear-gradient(135deg, #22C55E 0%, #16A34A 100%)', color: '#fff', border: 'none', cursor: 'pointer', boxShadow: '0 4px 14px rgba(22, 163, 74, 0.25)' }}
          >
            <i className="fa-solid fa-user-plus"></i>
            <span>Register Candidature</span>
          </button>
        </div>
      </div>

      {/* 4-Tier Cascading Filter Bar */}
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
            Academic Candidature Filter Bar
          </span>
          <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginLeft: 'auto' }}>
            Showing <strong>{filteredApplications.length}</strong> registered candidatures
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', alignItems: 'center' }}>
          {/* Tier 1: Department */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>DEPARTMENT</label>
            <select
              value={selectedDeptId}
              onChange={(e) => {
                setSelectedDeptId(e.target.value);
                setSelectedProgramId('ALL');
                setSelectedCohortId('ALL');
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
              onChange={(e) => {
                setSelectedProgramId(e.target.value);
                setSelectedCohortId('ALL');
              }}
              style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', fontWeight: '600', background: 'var(--c-surface)' }}
            >
              <option value="ALL">All Degree Programs</option>
              {availablePrograms.map(p => (
                <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
              ))}
            </select>
          </div>

          {/* Tier 3: Cohort / Batch */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>ADMITTED BATCH</label>
            <select
              value={selectedCohortId}
              onChange={(e) => setSelectedCohortId(e.target.value)}
              style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', fontWeight: '600', background: 'var(--c-surface)' }}
            >
              <option value="ALL">All Batches</option>
              {availableCohorts.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Tier 4: Exam Cycle */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>EXAM CYCLE</label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', fontWeight: '600', background: 'var(--c-surface)' }}
            >
              <option value="ALL">All Exam Cycles</option>
              {exams.map(e => (
                <option key={e.id} value={e.id}>{e.title || e.name}</option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>APPROVAL STATUS</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', fontWeight: '600', background: 'var(--c-surface)' }}
            >
              <option value="ALL">All Statuses</option>
              <option value="Approved">Approved</option>
              <option value="Pending">Applied / Pending</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          {/* Search Box */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>SEARCH CANDIDATE</label>
            <div style={{ position: 'relative' }}>
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Student name or roll..."
                style={{ width: '100%', padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="card" style={{ padding: '20px', borderRadius: '14px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)' }}>
        <div className="table-responsive" style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Candidate Name &amp; Roll</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Academic Program</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Exam Cycle</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'center' }}>Institutional Fee Clearance</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'center' }}>Approval Status</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={6} />
              ) : paginatedApps.length > 0 ? (
                paginatedApps.map(app => (
                  <tr key={app.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>
                        {app.first_name} {app.last_name}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontFamily: 'monospace' }}>
                        {app.roll_number}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--c-text)' }}>
                      <div>{app.program_name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{app.cohort_name}</div>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--c-text-strong)', fontWeight: '600' }}>
                      {app.exam_name}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleToggleFee(app.id)}
                        style={{
                          background: app.fee_paid ? '#DCFCE7' : '#FEE2E2',
                          color: app.fee_paid ? '#16A34A' : '#DC2626',
                          border: 'none',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer'
                        }}
                        title="Click to toggle fee clearance"
                      >
                        {app.fee_paid ? '✓ DUES CLEARED' : '⚠ DUES PENDING'}
                      </button>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <span
                        className="badge"
                        style={{
                          padding: '4px 8px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '700',
                          background: app.status === 'Approved' ? '#DCFCE7' : app.status === 'Rejected' ? '#FEE2E2' : '#FEF3C7',
                          color: app.status === 'Approved' ? '#16A34A' : app.status === 'Rejected' ? '#DC2626' : '#D97706'
                        }}
                      >
                        {app.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        {app.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(app.id, 'Approved')}
                            className="btn btn-outline"
                            style={{ padding: '4px 8px', fontSize: '12px', borderRadius: '4px', color: 'var(--c-success-fg)', borderColor: '#BBF7D0' }}
                          >
                            Approve
                          </button>
                        )}
                        {app.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(app.id, 'Rejected')}
                            className="btn btn-outline"
                            style={{ padding: '4px 8px', fontSize: '12px', borderRadius: '4px', color: 'var(--c-danger-fg)', borderColor: '#FECACA' }}
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
                    No candidatures found for selected criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="candidatures"
          />
        </div>
      </div>

      {/* Modal for Registering Candidature */}
      {isRegisterModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '16px'
        }}>
          <div style={{
            background: 'var(--c-surface)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '520px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid var(--border-color)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--c-surface-subtle)'
            }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                Register Exam Candidature
              </h3>
              <button
                type="button"
                onClick={() => setIsRegisterModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '18px', color: 'var(--c-text-muted)', cursor: 'pointer' }}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} style={{ padding: '20px 24px' }}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Enrolled Student *</label>
                <select
                  value={formStudentId}
                  onChange={(e) => setFormStudentId(e.target.value)}
                  required
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
                >
                  {students.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.firstName} {s.lastName} ({s.rollNumber || 'Enrolled'} &bull; {s.program?.name || 'Program'})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Examination Cycle *</label>
                <select
                  value={formExamId}
                  onChange={(e) => setFormExamId(e.target.value)}
                  required
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
                >
                  {exams.map(e => (
                    <option key={e.id} value={e.id}>{e.title || e.name} ({e.type})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Approval Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
                  >
                    <option value="Approved">Approved</option>
                    <option value="Pending">Applied / Pending</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Fee Clearance</label>
                  <select
                    value={formFeePaid ? 'true' : 'false'}
                    onChange={(e) => setFormFeePaid(e.target.value === 'true')}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
                  >
                    <option value="true">Cleared (Eligible for Admit Card)</option>
                    <option value="false">Withheld (Pending Fees)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(false)}
                  className="btn btn-outline"
                  style={{ padding: '9px 16px', borderRadius: '8px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '9px 20px', borderRadius: '8px', background: 'linear-gradient(135deg, #22C55E, #16A34A)', color: '#fff', border: 'none', fontWeight: '700' }}
                >
                  Register Candidature
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default OrgExaminationsApplications;

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import academicsService from '../../../services/academics.service';
import examinationsService from '../../../services/examinations.service';
import { formatDate } from '../../../utils/date';
import staffService from '../../../services/staff.service';
import apiClient from '../../../services/api';
import { confirmText } from '../../../utils/notify';

const OrgExaminationsInvigilation = () => {
  // Master Data
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [exams, setExams] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [liveFaculty, setLiveFaculty] = useState([]);
  const [duties, setDuties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);

  // 4-Tier Cascading Filter Bar State
  const [selectedDeptId, setSelectedDeptId] = useState('ALL');
  const [selectedProgramId, setSelectedProgramId] = useState('ALL');
  const [selectedExamId, setSelectedExamId] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formScheduleId, setFormScheduleId] = useState('');
  const [formInvigilatorName, setFormInvigilatorName] = useState('');
  const [formInvigilatorRole, setFormInvigilatorRole] = useState('Assistant Professor');
  const [formHall, setFormHall] = useState('Hall 101 (Block A)');
  const [formSessions, setFormSessions] = useState(1);
  const [formRate, setFormRate] = useState(750);
  const [formPaid, setFormPaid] = useState(false);

  const showToast = (text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [deptRes, progRes, examRes, schRes, staffRes, dutiesRes] = await Promise.all([
        academicsService.getDepartments(),
        academicsService.getPrograms(),
        examinationsService.getExams(),
        examinationsService.getSchedules(),
        staffService.getStaff(),
        apiClient.get('/examinations/invigilation').catch(() => null)
      ]);

      const depts = Array.isArray(deptRes) ? deptRes : (deptRes?.data || []);
      const progs = Array.isArray(progRes) ? progRes : (progRes?.data || []);
      const exms = Array.isArray(examRes) ? examRes : (examRes?.data || []);
      const schs = Array.isArray(schRes) ? schRes : (schRes?.data || []);
      const staffList = Array.isArray(staffRes) ? staffRes : (staffRes?.data || []);

      setDepartments(depts);
      setPrograms(progs);
      setExams(exms);
      setSchedules(schs);
      setLiveFaculty(staffList);

      if (staffList.length > 0 && !formInvigilatorName) {
        const first = staffList[0];
        setFormInvigilatorName(`${first.firstName || ''} ${first.lastName || ''}`.trim() || 'Faculty Member');
        setFormInvigilatorRole(first.designation || 'Assistant Professor');
      }

      if (schs.length > 0 && !formScheduleId) {
        setFormScheduleId(schs[0].id);
        setFormHall(schs[0].hallRoomNo || schs[0].venue || 'Hall 101');
      }

      // Load saved duties from PostgreSQL
      const rawDuties = Array.isArray(dutiesRes?.data) ? dutiesRes.data : (Array.isArray(dutiesRes) ? dutiesRes : []);
      setDuties(
        rawDuties.map((d) => {
          const sessions = Number(d.sessions) || 1;
          const rate = Number(d.ratePerSession) || 0;
          return {
            id: d.id,
            exam_id: d.examId || null,
            exam_name: d.examName,
            exam_date: d.examDate ? String(d.examDate).split('T')[0] : '',
            hall: d.hallRoom,
            invigilator_name: d.facultyName,
            invigilator_role: d.role,
            sessions,
            charge_per_session: rate,
            paid: d.status === 'Paid',
            total_charge: sessions * rate,
          };
        }),
      );
    } catch (err) {
      console.error('Failed to load invigilation data:', err);
      setDuties([]);
      showToast('Error loading timetable duties', 'danger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Cascading filters
  const availablePrograms = selectedDeptId === 'ALL'
    ? programs
    : programs.filter(p => p.departmentId === selectedDeptId || p.department_id === selectedDeptId);

  const filteredDuties = duties.filter(d => {
    if (statusFilter === 'PAID' && !d.paid) return false;
    if (statusFilter === 'UNPAID' && d.paid) return false;
    if (selectedExamId !== 'ALL') {
      const selExam = exams.find(ex => String(ex.id) === String(selectedExamId));
      const matchesId = d.exam_id && String(d.exam_id) === String(selectedExamId);
      const matchesTitle = selExam && String(d.exam_name || '').toLowerCase() === String(selExam.title || '').toLowerCase();
      if (!matchesId && !matchesTitle) return false;
    }
    if (selectedDeptId !== 'ALL' || selectedProgramId !== 'ALL') {
      const matchingSchedule = schedules.find(s => {
        const subName = String(s.subject?.name || '').toLowerCase();
        const dutyExam = String(d.exam_name || '').toLowerCase();
        const matchesSub = subName && dutyExam && subName === dutyExam;
        const matchesExam = d.exam_id && s.examId && String(d.exam_id) === String(s.examId);
        return matchesSub || matchesExam;
      });
      if (matchingSchedule) {
        const progId = matchingSchedule.subject?.programId || matchingSchedule.exam?.programId;
        const prog = programs.find(p => p.id === progId);
        const deptId = matchingSchedule.subject?.departmentId || prog?.departmentId || prog?.department_id;
        if (selectedDeptId !== 'ALL' && deptId && String(deptId) !== String(selectedDeptId)) return false;
        if (selectedProgramId !== 'ALL' && progId && String(progId) !== String(selectedProgramId)) return false;
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const stName = (d.invigilator_name || '').toLowerCase();
      const examName = (d.exam_name || '').toLowerCase();
      const hall = (d.hall || '').toLowerCase();
      return stName.includes(q) || examName.includes(q) || hall.includes(q);
    }
    return true;
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedDuties,
    totalItems
  } = useTablePagination(filteredDuties, 10);

  const handleCreateDuty = async (e) => {
    e.preventDefault();
    if (!formInvigilatorName.trim()) {
      showToast('Please enter faculty member name.', 'danger');
      return;
    }

    const sch = schedules.find(s => s.id === formScheduleId);
    const subTitle = sch?.subject?.name || 'Examination Session';
    const examDate = sch?.date || new Date().toISOString();
    const sessions = Math.max(1, parseInt(formSessions, 10) || 1);
    const ratePerSession = Math.max(0, Number(formRate) || 0);

    try {
      await apiClient.post('/examinations/invigilation', {
        examId: sch?.examId || null,
        examName: subTitle,
        examDate,
        hallRoom: formHall,
        facultyName: formInvigilatorName.trim(),
        role: formInvigilatorRole,
        sessions,
        ratePerSession,
        status: formPaid ? 'Paid' : 'Assigned',
      });
      await loadData();
      showToast(`Assigned invigilation duty to ${formInvigilatorName}!`);
      setIsModalOpen(false);
      setFormInvigilatorName('');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to assign invigilation duty.', 'danger');
    }
  };

  const handleTogglePayment = async (id) => {
    const target = duties.find(d => d.id === id);
    if (!target) return;
    const nextStatus = target.paid ? 'Assigned' : 'Paid';
    try {
      await apiClient.patch(`/examinations/invigilation/${id}`, { status: nextStatus });
      setDuties(prev => prev.map(d => d.id === id ? { ...d, paid: !d.paid } : d));
      showToast('Invigilation honorarium status updated.');
    } catch (err) {
      showToast('Failed to update honorarium status.', 'danger');
    }
  };

  const handleDeleteDuty = async (id, name) => {
    if (!(await confirmText(`Remove invigilation allocation for ${name}?`))) return;
    try {
      await apiClient.delete(`/examinations/invigilation/${id}`);
      await loadData();
      showToast('Duty allocation removed.');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to delete duty.', 'danger');
    }
  };

  // KPIs
  const totalAllocations = duties.length;
  const totalPaid = duties.filter(d => d.paid).reduce((acc, d) => acc + (d.total_charge || 0), 0);
  const totalPending = duties.filter(d => !d.paid).reduce((acc, d) => acc + (d.total_charge || 0), 0);

  return (
    <>
      {/* Toast Notification */}
      {toastMsg && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '24px',
          zIndex: 9999,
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
            <i className="fa-solid fa-user-shield"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Invigilation
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Assign invigilators to exam halls.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            to="/unilms/org/examinations/schedules"
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none' }}
          >
            <i className="fa-regular fa-calendar-days"></i>
            <span>Schedules</span>
          </Link>
          <button
            onClick={() => setIsModalOpen(true)}
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', background: 'linear-gradient(135deg, #22C55E 0%, #16A34A 100%)', color: '#fff', border: 'none', cursor: 'pointer', boxShadow: '0 4px 14px rgba(22, 163, 74, 0.25)' }}
          >
            <i className="fa-solid fa-plus-circle"></i>
            <span>Assign Invigilator</span>
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', padding: '16px 20px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Total Allocations</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)', marginTop: '4px' }}>{totalAllocations}</div>
          </div>
          <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'var(--c-surface-subtle)', color: 'var(--c-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-users-gear"></i>
          </div>
        </div>

        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', padding: '16px 20px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-success-fg)', textTransform: 'uppercase' }}>Honorarium Disbursed</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '4px' }}>₹{totalPaid.toLocaleString('en-IN')}</div>
          </div>
          <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-circle-check"></i>
          </div>
        </div>

        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', padding: '16px 20px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-warning-fg)', textTransform: 'uppercase' }}>Pending Remittance</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-warning-fg)', marginTop: '4px' }}>₹{totalPending.toLocaleString('en-IN')}</div>
          </div>
          <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
            <i className="fa-solid fa-clock"></i>
          </div>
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
            Invigilation Duty Filter Bar
          </span>
          <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginLeft: 'auto' }}>
            Showing <strong>{filteredDuties.length}</strong> duty records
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
              <option value="ALL">All Degree Programs</option>
              {availablePrograms.map(p => (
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
                <option key={e.id} value={e.id}>{e.title || e.name}</option>
              ))}
            </select>
          </div>

          {/* Honorarium Status */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>HONORARIUM REMITTANCE</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', fontWeight: '600', background: 'var(--c-surface)' }}
            >
              <option value="ALL">All Statuses</option>
              <option value="PAID">Disbursed (Paid)</option>
              <option value="UNPAID">Pending Remittance</option>
            </select>
          </div>

          {/* Search Box */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', marginBottom: '4px' }}>SEARCH EXAMINER / HALL</label>
            <div style={{ position: 'relative' }}>
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Faculty name or hall..."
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
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Invigilating Examiner</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Subject Course</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Examination Hall</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Date &amp; Sessions</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Remuneration</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'center' }}>Honorarium Status</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={7} rows={5} />
              ) : paginatedDuties.length > 0 ? (
                paginatedDuties.map(d => (
                  <tr key={d.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>
                        {d.invigilator_name}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                        {d.invigilator_role} {d.invigilator_dept ? `• ${d.invigilator_dept}` : ''}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', fontWeight: '600', color: 'var(--c-brand)' }}>
                      {d.exam_name}
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--c-text)' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'var(--c-surface-subtle)', padding: '3px 8px', borderRadius: '6px' }}>
                        <i className="fa-solid fa-location-dot" style={{ color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
                        <span>{d.hall}</span>
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12px' }}>
                      <div>{formatDate(d.exam_date)}</div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{d.sessions} Session(s)</div>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                      ₹{d.total_charge?.toLocaleString('en-IN')}
                      <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '400', marginLeft: '4px' }}>
                        (@ ₹{d.charge_per_session})
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleTogglePayment(d.id)}
                        style={{
                          background: d.paid ? '#DCFCE7' : '#FEF3C7',
                          color: d.paid ? '#16A34A' : '#D97706',
                          border: 'none',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer'
                        }}
                        title="Click to toggle payment state"
                      >
                        {d.paid ? '✓ DISBURSED' : '⏱ PENDING'}
                      </button>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => handleDeleteDuty(d.id, d.invigilator_name)}
                        className="btn btn-outline"
                        style={{ padding: '4px 8px', fontSize: '12px', borderRadius: '4px', color: 'var(--c-danger-fg)', borderColor: '#FECACA' }}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
                    No invigilation duties match filter.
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
            itemName="duties"
          />
        </div>
      </div>

      {/* Assign Invigilator Modal */}
      {isModalOpen && (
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
                Allocate Invigilation Duty
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '18px', color: 'var(--c-text-muted)', cursor: 'pointer' }}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateDuty} style={{ padding: '20px 24px' }}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Target Scheduled Slot *</label>
                <select
                  value={formScheduleId}
                  onChange={(e) => {
                    setFormScheduleId(e.target.value);
                    const sch = schedules.find(s => s.id === e.target.value);
                    if (sch) setFormHall(sch.hallRoomNo || sch.venue || 'Hall 101');
                  }}
                  required
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
                >
                  {schedules.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.subject?.name || 'Subject'} &bull; {s.date ? formatDate(s.date) : 'TBD'} ({s.hallRoomNo || s.venue || 'Hall'})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Examiner / Faculty Member *</label>
                {liveFaculty.length > 0 ? (
                  <select
                    required
                    value={formInvigilatorName}
                    onChange={(e) => {
                      const name = e.target.value;
                      setFormInvigilatorName(name);
                      const matched = liveFaculty.find((f) => `${f.firstName || ''} ${f.lastName || ''}`.trim() === name);
                      if (matched?.designation) setFormInvigilatorRole(matched.designation);
                    }}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
                  >
                    <option value="">-- Select Staff Member --</option>
                    {liveFaculty.map((f) => {
                      const fullName = `${f.firstName || ''} ${f.lastName || ''}`.trim();
                      return (
                        <option key={f.id} value={fullName}>
                          {fullName} {f.employeeCode ? `(${f.employeeCode})` : ''} — {f.designation || f.staffType || 'Faculty'}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Select or enter faculty name"
                    value={formInvigilatorName}
                    onChange={(e) => setFormInvigilatorName(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px' }}
                  />
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Designation / Rank</label>
                  <select
                    value={formInvigilatorRole}
                    onChange={(e) => setFormInvigilatorRole(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
                  >
                    <option value="Professor">Professor</option>
                    <option value="Associate Professor">Associate Professor</option>
                    <option value="Assistant Professor">Assistant Professor</option>
                    <option value="Senior Lecturer">Senior Lecturer</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Hall / Venue</label>
                  <input
                    type="text"
                    required
                    value={formHall}
                    onChange={(e) => setFormHall(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Sessions Allocated</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formSessions}
                    onChange={(e) => setFormSessions(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>Honorarium / Session (₹)</label>
                  <input
                    type="number"
                    min="100"
                    required
                    value={formRate}
                    onChange={(e) => setFormRate(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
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
                  Confirm Allocation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default OrgExaminationsInvigilation;

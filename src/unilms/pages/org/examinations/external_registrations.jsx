import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, IndianDateInput } from '../../../components';
import studentsService from '../../../services/students.service';
import apiClient from '../../../services/api';
import { confirmText, notify } from '../../../utils/notify';

const initialRegistrations = [];

const OrgExaminationsExternalRegistrations = () => {
  const [registrations, setRegistrations] = useState(initialRegistrations);
  const [students, setStudents] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [feeFilter, setFeeFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    student_id: '',
    exam_name: '',
    registration_no: '',
    registration_date: new Date().toISOString().split('T')[0],
    fee_paid: true
  });

  const [loading, setLoading] = useState(true);

  const loadRegistrations = async () => {
    const regRes = await apiClient.get('/examinations/external-registrations');
    const rows = Array.isArray(regRes?.data) ? regRes.data : (Array.isArray(regRes) ? regRes : []);
    setRegistrations(
      rows.map((r) => {
        const parts = String(r.studentName || 'Student').split(' ');
        return {
          id: r.id,
          first_name: parts[0] || '',
          last_name: parts.slice(1).join(' '),
          roll_number: r.rollNumber || 'N/A',
          registration_no: r.regNumber,
          exam_name: r.examName,
          registration_date: r.createdAt ? String(r.createdAt).split('T')[0] : '',
          fee_paid: r.paymentStatus === 'Paid',
        };
      }),
    );
  };

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    Promise.allSettled([
      loadRegistrations(),
      studentsService.getStudents()
    ]).then(([, stuRes]) => {
      if (!isMounted) return;
      if (stuRes.status === 'fulfilled') {
        const sList = Array.isArray(stuRes.value) ? stuRes.value : (stuRes.value?.data || []);
        setStudents(sList.map(s => ({
          id: s.id,
          name: `${s.firstName || s.first_name || ''} ${s.lastName || s.last_name || ''}`.trim() || 'Student',
          roll: s.rollNumber || s.roll_number || 'N/A'
        })));
      }
    }).finally(() => {
      if (isMounted) setLoading(false);
    });
    return () => { isMounted = false; };
  }, []);

  const filtered = registrations.filter(r => {
    const fullName = `${r.first_name} ${r.last_name}`.toLowerCase();
    const roll = r.roll_number.toLowerCase();
    const regNo = (r.registration_no || '').toLowerCase();
    const exName = r.exam_name.toLowerCase();
    const q = searchQuery.toLowerCase();
    const matchesSearch = fullName.includes(q) || roll.includes(q) || regNo.includes(q) || exName.includes(q);
    const matchesFee = feeFilter === 'All' ? true : feeFilter === 'Paid' ? r.fee_paid : !r.fee_paid;
    return matchesSearch && matchesFee;
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedRegistrations,
    totalItems
  } = useTablePagination(filtered, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, feeFilter, setCurrentPage]);

  const handleSave = async (e) => {
    e.preventDefault();
    const st = students.find(s => String(s.id) === String(formData.student_id)) || (students[0] || { name: 'Student', roll: 'N/A' });
    try {
      await apiClient.post('/examinations/external-registrations', {
        studentName: st.name,
        rollNumber: st.roll,
        examName: formData.exam_name,
        paymentStatus: formData.fee_paid ? 'Paid' : 'Pending',
      });
      await loadRegistrations();
      setIsModalOpen(false);
      setFormData({
        student_id: students[0]?.id || '',
        exam_name: '',
        registration_no: '',
        registration_date: new Date().toISOString().split('T')[0],
        fee_paid: true
      });
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to save external registration.', 'error');
    }
  };

  const toggleFee = async (id) => {
    const cur = registrations.find((r) => r.id === id);
    if (!cur) return;
    try {
      await apiClient.patch(`/examinations/external-registrations/${id}`, {
        paymentStatus: cur.fee_paid ? 'Pending' : 'Paid',
      });
      await loadRegistrations();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update fee status.', 'error');
    }
  };

  const handleDelete = async (id) => {
    if ((await confirmText('Remove this external registration record?'))) {
      try {
        await apiClient.delete(`/examinations/external-registrations/${id}`);
        await loadRegistrations();
      } catch (err) {
        notify(err?.response?.data?.message || 'Failed to delete registration.', 'error');
      }
    }
  };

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
              <i className="fa-solid fa-id-card-clip"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                External registrations
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                University and board exam registrations.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button 
              className="btn btn-primary" 
              onClick={() => setIsModalOpen(true)} 
              style={{ background: 'linear-gradient(135deg, #059669 0%, #0D9488 100%)', color: '#fff', border: 'none', padding: '10px 18px', fontWeight: '700', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 14px rgba(5, 150, 105, 0.25)', whiteSpace: 'nowrap', cursor: 'pointer' }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>New Registration</span>
            </button>
            <Link 
              to="/unilms/org/examinations" 
              className="btn btn-outline" 
              style={{ background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-arrow-left" style={{ color: 'var(--c-success-fg)' }}></i>
              <span>Exams Hub</span>
            </Link>
          </div>
        </div>

        {/* Filter bar */}
        <div className="card" style={{ padding: '14px 18px', marginBottom: '18px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
            <div style={{ position: 'relative', minWidth: '240px' }}>
              <input
                type="text"
                placeholder="Search candidate, roll, reg #..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ padding: '8px 12px 8px 32px', borderRadius: '6px', border: '1px solid var(--border-color)', width: '100%', fontSize: '13px' }}
              />
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
            </div>
            <select
              value={feeFilter}
              onChange={(e) => setFeeFilter(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--c-surface)' }}
            >
              <option value="All">All Fee Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Unpaid">Unpaid</option>
            </select>
          </div>
        </div>
      
        <div className="table-container card" style={{ padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #ffffff)', overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Student Candidate</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Exam Name / University</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Registration Number</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Date</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)' }}>Fee Status</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={pageSize || 5} />
              ) : paginatedRegistrations.length > 0 ? (
                paginatedRegistrations.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>{r.first_name} {r.last_name}</strong>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{r.roll_number}</div>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--text-primary)' }}>{r.exam_name}</td>
                    <td style={{ padding: '12px 14px' }}>
                      <span className="badge" style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text)', fontWeight: '700', padding: '3px 8px', borderRadius: '4px', fontSize: '12px' }}>
                        {r.registration_no}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-muted)' }}>{r.registration_date}</td>
                    <td style={{ padding: '12px 14px' }}>
                      <span 
                        onClick={() => toggleFee(r.id)}
                        title="Click to toggle fee status"
                        style={{
                          cursor: 'pointer',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '700',
                          background: r.fee_paid ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                          color: r.fee_paid ? '#059669' : '#dc2626'
                        }}
                      >
                        {r.fee_paid ? 'Paid' : 'Unpaid'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <button 
                        type="button" 
                        onClick={() => handleDelete(r.id)} 
                        className="btn btn-outline" 
                        style={{ padding: '4px 8px', fontSize: '12px', color: 'var(--c-danger-fg)', borderColor: '#FECACA' }}
                        title="Delete"
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    No external registrations found.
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
            itemName="registrations"
          />
        </div>
      </section>

      {/* Drawer */}
      {isModalOpen && (
        <div 
          className="drawer-overlay active" 
          onClick={(e) => {
            if (e.target.classList.contains('drawer-overlay')) setIsModalOpen(false);
          }}
          style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9999, alignItems: 'center', justifyContent: 'center', padding: '20px' }}
        >
          <div className="drawer-content" style={{ height: 'auto', maxHeight: 'calc(100dvh - 40px)', overflowY: 'auto', transform: 'none', background: 'var(--c-surface)', borderRadius: '14px', width: '100%', maxWidth: '520px', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <form onSubmit={handleSave}>
              <div style={{ background: 'linear-gradient(135deg, #059669, #0D9488)', color: '#fff', padding: '18px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>New External Exam Registration</h3>
                <button type="button" onClick={() => setIsModalOpen(false)} style={{ background: 'none', border: 'none', color: '#fff', fontSize: '15px', cursor: 'pointer' }}>
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
              <div style={{ padding: '18px' }}>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Select Candidate *</label>
                  <select 
                    value={formData.student_id} 
                    onChange={(e) => setFormData({ ...formData, student_id: e.target.value })} 
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px' }}
                    required
                  >
                    {students.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.roll})</option>
                    ))}
                  </select>
                </div>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Exam Name / University / Board *</label>
                  <input 
                    type="text" 
                    value={formData.exam_name} 
                    onChange={(e) => setFormData({ ...formData, exam_name: e.target.value })} 
                    required 
                    placeholder="e.g. State University Regular 2026"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px' }}
                  />
                </div>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Registration No (optional)</label>
                  <input 
                    type="text" 
                    value={formData.registration_no} 
                    onChange={(e) => setFormData({ ...formData, registration_no: e.target.value })} 
                    placeholder="Leave blank to auto-generate"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px' }}
                  />
                </div>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Registration Date *</label>
                  <IndianDateInput 
                    value={formData.registration_date} 
                    onChange={(val) => setFormData({ ...formData, registration_date: val })} 
                    required
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px' }}
                  />
                </div>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      checked={formData.fee_paid} 
                      onChange={(e) => setFormData({ ...formData, fee_paid: e.target.checked })} 
                    />
                    <span>Exam Fee Paid by Candidate</span>
                  </label>
                </div>
              </div>
              <div style={{ padding: '16px 24px', background: 'var(--c-surface-subtle)', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ background: '#059669', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: '8px', fontWeight: '700' }}>Save Registration</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default OrgExaminationsExternalRegistrations;

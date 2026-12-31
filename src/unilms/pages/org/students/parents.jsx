import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog } from '../../../components';
import usePagedList from '../../../hooks/usePagedList';
import studentsService from '../../../services/students.service';
import { notify } from '../../../utils/notify';

const OrgStudentsParents = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [searchParams] = useSearchParams();
  const prefillStudentId = searchParams.get('studentId') || '';
  const [studentsList, setStudentsList] = useState([]);
  const [studentLookupQuery, setStudentLookupQuery] = useState('');
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdCreds, setCreatedCreds] = useState(null);

  const {
    items: rawParents,
    total: totalItems,
    page: currentPage,
    pageSize,
    loading: listLoading,
    isTruncated,
    search,
    setSearch,
    setPage: setCurrentPage,
    setPageSize,
    resetFilters,
    refresh: refreshParents,
  } = usePagedList(
    (params) => studentsService.getParents(params),
    {
      defaultPageSize: 10,
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    }
  );

  const loading = lookupsLoading || listLoading;

  const parents = useMemo(() => {
    const rows = Array.isArray(rawParents) ? rawParents : [];
    const grouped = new Map();
    rows.forEach((p) => {
      const key = p.userId || (p.email ? `email:${String(p.email).toLowerCase()}` : `id:${p.id}`);
      const child = {
        student_name: p.student ? `${p.student.firstName} ${p.student.lastName || ''}`.trim() : '—',
        roll_number: p.student?.rollNumber || '—',
        relationship: p.relationship || 'Parent',
      };
      if (!grouped.has(key)) {
        grouped.set(key, {
          id: p.id,
          parent_name: p.fatherName || 'Guardian',
          mother_name: p.motherName || '',
          parent_email: p.email || '—',
          parent_phone: p.phone || '—',
          student_name: child.student_name,
          roll_number: child.roll_number,
          relationship: child.relationship,
          children: [child],
          status: p.user?.status === 'active' ? 'Active' : p.user ? p.user.status : 'Linked',
          mustChangePassword: Boolean(p.user?.mustChangePassword),
        });
      } else {
        grouped.get(key).children.push(child);
      }
    });
    return Array.from(grouped.values());
  }, [rawParents]);

  const paginatedItems = parents;

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const handleExport = async (format) => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/students/parents/export', {
        format,
        search: search || undefined,
      }, `parent-accounts.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const [form, setForm] = useState({
    studentId: '',
    fatherName: '',
    motherName: '',
    email: '',
    phone: '',
    relationship: 'Parent',
    occupation: '',
  });

  const loadParents = useCallback(async () => {
    try {
      setLookupsLoading(true);
      const [studentsRes] = await Promise.all([
        studentsService.lookupStudents({ limit: 100, withParent: 'true' }).catch(() => []),
      ]);
      const stList = Array.isArray(studentsRes) ? studentsRes : (studentsRes?.items || studentsRes?.data || []);
      setStudentsList(stList);
      if (prefillStudentId && stList.some((s) => s.id === prefillStudentId)) {
        const st = stList.find((s) => s.id === prefillStudentId);
        const cleanPhone = String(st?.parentPhone || st?.parent_phone || '').replace(/\D/g, '').slice(0, 10);
        setForm({
          studentId: prefillStudentId,
          fatherName: st?.parentName || st?.parent_name || '',
          motherName: st?.motherName || st?.mother_name || '',
          email: st?.parentEmail || st?.parent_email || '',
          phone: cleanPhone,
          relationship: 'Parent',
          occupation: '',
        });
        setShowAddModal(true);
      }
      await refreshParents();
    } catch (err) {
      console.error('Failed to load parents from DB:', err);
    } finally {
      setLookupsLoading(false);
    }
  }, [prefillStudentId, refreshParents]);

  useEffect(() => {
    if (!showAddModal) return;
    const timer = setTimeout(async () => {
      try {
        const res = await studentsService.lookupStudents({ q: studentLookupQuery.trim(), limit: 100, withParent: 'true' });
        setStudentsList(Array.isArray(res) ? res : (res?.items || []));
      } catch {
        // Keep existing list on lookup error
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [studentLookupQuery, showAddModal]);

  useEffect(() => {
    loadParents();
  }, [loadParents]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 5000);
  };

  const handleResetParentPassword = async (p) => {
    const confirmed = await confirm({
      title: 'Reset Parent Password',
      message: `Generate a new one-time password for "${p.parent_name}" (${p.parent_email})?`,
      details: 'This parent login covers all linked children. An immediate reset will invalidate their current password until they sign in with the new one-time password.',
      confirmText: 'Reset Password',
      variant: 'primary',
    });
    if (!confirmed) return;
    try {
      const res = await studentsService.resetParentPassword(p.id);
      setCreatedCreds({
        email: res?.email || p.parent_email,
        temporaryPassword: res?.temporaryPassword || null,
      });
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to reset parent password.', 'error');
    }
  };

  const handleStudentSelect = (studentId) => {
    const st = studentsList.find((s) => s.id === studentId);
    const cleanPhone = String(st?.parentPhone || st?.parent_phone || '').replace(/\D/g, '').slice(0, 10);
    setForm((f) => ({
      ...f,
      studentId,
      // S13: keep what was typed when the student record has no value.
      fatherName: st?.parentName || st?.parent_name || f.fatherName,
      motherName: st?.motherName || st?.mother_name || f.motherName,
      email: st?.parentEmail || st?.parent_email || f.email,
      phone: cleanPhone || f.phone,
    }));
  };

  const handleAddParent = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!form.studentId || !form.fatherName.trim() || !form.email.trim() || !form.phone.trim()) {
      setErrorMsg('Please select a student and enter parent name, email, and phone.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await studentsService.createParentForStudent(form.studentId, {
        fatherName: form.fatherName.trim(),
        motherName: form.motherName.trim() || undefined,
        email: form.email.trim(),
        phone: form.phone.trim(),
        relationship: form.relationship,
        occupation: form.occupation.trim() || undefined,
      });
      setShowAddModal(false);
      setCreatedCreds({
        email: form.email.trim(),
        temporaryPassword: res?.temporaryPassword || null,
      });
      setForm({
        studentId: '',
        fatherName: '',
        motherName: '',
        email: '',
        phone: '',
        relationship: 'Parent',
        occupation: '',
      });
      showToast('Parent account created and linked to student.');
      await loadParents();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err.message || 'Failed to create parent account.');
    } finally {
      setSubmitting(false);
    }
  };

  // Parent rows come pre-filtered and paginated from server via usePagedList

  return (
    <section className="view-section active">
      <ConfirmDialog />
      {toastMsg && (
        <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '700' }}>
          <i className="fa-solid fa-circle-check"></i>
          {toastMsg}
        </div>
      )}

      {createdCreds && (
        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', padding: '14px 18px', borderRadius: '12px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '13px' }}>
            <strong>Parent Login Ready (shown once):</strong> Email: <code>{createdCreds.email}</code>
            {createdCreds.temporaryPassword ? (
              <> &bull; One-Time Password: <code>{createdCreds.temporaryPassword}</code> (must change on first login)</>
            ) : (
              <> &bull; Linked to existing parent account</>
            )}
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setCreatedCreds(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: '20px 24px',
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: '700', margin: '0 0 4px', color: 'var(--text-primary)' }}>
            Parent accounts
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
            Create parent logins with one-time passwords and link them to enrolled students.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <Link to="/unilms/org/students" className="btn btn-outline">
            <i className="fa-solid fa-arrow-left"></i> Students
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => {
            setErrorMsg('');
            if (studentsList.length === 1) {
              handleStudentSelect(studentsList[0].id);
            }
            setShowAddModal(true);
          }}>
            <i className="fa-solid fa-user-plus"></i> Add Parent / Guardian
          </button>
        </div>
      </div>

      <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 20px' }}>
        <div style={{ marginBottom: '14px' }}>
          <ListFilters
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by parent name, student name, roll number, email, or phone..."
            onReset={resetFilters}
            onExport={handleExport}
            exporting={exporting}
            exportWarning={exportWarning}
            isTruncated={isTruncated}
            total={totalItems}
          />
        </div>

        <div className="table-responsive">
          <table className="table">
            <thead>
              <tr>
                <th>Parent / Guardian</th>
                <th>Email &amp; Phone</th>
                <th>Linked Student</th>
                <th>Relationship</th>
                <th>Login Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader rows={5} cols={6} />
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '22px', color: 'var(--text-muted)' }}>
                    No parent/guardian accounts linked yet. Click &ldquo;Add Parent / Guardian&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{p.parent_name}</div>
                      {p.mother_name && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Mother: {p.mother_name}</div>}
                    </td>
                    <td>
                      <div>{p.parent_email}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{p.parent_phone}</div>
                    </td>
                    <td>
                      {(p.children || [{ student_name: p.student_name, roll_number: p.roll_number, relationship: p.relationship }]).map((ch, idx) => (
                        <div key={idx} style={{ marginBottom: idx < (p.children?.length || 1) - 1 ? '4px' : 0 }}>
                          <div style={{ fontWeight: 600 }}>{ch.student_name}</div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{ch.roll_number}</div>
                        </div>
                      ))}
                    </td>
                    <td>
                      {(p.children || [{ relationship: p.relationship }]).map((ch, idx) => (
                        <div key={idx}>{ch.relationship}</div>
                      ))}
                    </td>
                    <td>
                      <span className="badge" style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)' }}>
                        {p.status} {p.mustChangePassword ? '(OTP Pending)' : ''}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleResetParentPassword(p)}
                        title="Reset Parent Password"
                      >
                        <i className="fa-solid fa-key"></i> Reset Password
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={currentPage}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemName="parents"
        />
      </div>

      {showAddModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '16px', maxWidth: '520px', width: '100%', padding: '18px', boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>Add Parent / Guardian Account</h3>
              <button type="button" onClick={() => setShowAddModal(false)} style={{ border: 'none', background: 'transparent', fontSize: '15px', cursor: 'pointer' }}>&times;</button>
            </div>
            {errorMsg && (
              <div style={{ marginBottom: '12px', padding: '10px 12px', borderRadius: '8px', background: 'var(--c-danger-bg)', color: '#991b1b', fontSize: '13px' }}>
                {errorMsg}
              </div>
            )}
            <form onSubmit={handleAddParent} style={{ display: 'grid', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Student *</label>
                <input
                  type="text"
                  className="form-control"
                  value={studentLookupQuery}
                  onChange={(e) => setStudentLookupQuery(e.target.value)}
                  placeholder="Search student by name or roll no..."
                  style={{ marginBottom: '6px' }}
                />
                <select
                  className="form-control"
                  value={form.studentId}
                  onChange={(e) => handleStudentSelect(e.target.value)}
                  required
                >
                  <option value="">Select student...</option>
                  {studentsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.rollNumber} — {s.firstName} {s.lastName || ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Parent / Guardian Name *</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.fatherName}
                  onChange={(e) => setForm((f) => ({ ...f, fatherName: e.target.value }))}
                  required
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Email *</label>
                  <input
                    type="email"
                    className="form-control"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Phone *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="\d{10}"
                    title="Enter a 10-digit mobile number"
                    placeholder="10-digit mobile number"
                    className="form-control"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                    required
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Relationship</label>
                  <select
                    className="form-control"
                    value={form.relationship}
                    onChange={(e) => setForm((f) => ({ ...f, relationship: e.target.value }))}
                  >
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Guardian">Legal Guardian</option>
                    <option value="Parent">Parent</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Occupation (Optional)</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.occupation}
                    onChange={(e) => setForm((f) => ({ ...f, occupation: e.target.value }))}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create Parent Login'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default OrgStudentsParents;

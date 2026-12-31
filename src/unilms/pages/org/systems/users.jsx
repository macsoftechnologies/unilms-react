import { Link } from 'react-router-dom';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { systemsService } from '../../../services/systems.service';
import academicsService from '../../../services/academics.service';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog } from '../../../components';
import { usePagedList } from '../../../hooks/usePagedList';

const OrgSystemsUsers = () => {
  const [accessGroups, setAccessGroups] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [sectionsList, setSectionsList] = useState([]);
  const [exporting, setExporting] = useState(false);

  const {
    items: paginatedUsers,
    total: totalItems,
    page: currentPage,
    pageSize,
    filters,
    counts: statusCounts,
    loading: listLoading,
    setPage: setCurrentPage,
    setPageSize,
    setFilters,
    resetFilters,
    reload: reloadUsers,
  } = usePagedList({
    fetcher: (params) => systemsService.getUsers(params),
    defaultPageSize: 25,
    defaultSort: 'createdAt:desc',
    withCounts: true,
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [classModalDeptId, setClassModalDeptId] = useState('all');
  const [classModalBatchId, setClassModalBatchId] = useState('all');
  const [classModalSearch, setClassModalSearch] = useState('');
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const loading = lookupsLoading || listLoading;
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(new Date().toLocaleTimeString());
  const [userError, setUserError] = useState('');
  const { confirmAction, ConfirmModal } = useConfirmDialog();

  const [formData, setFormData] = useState({
    employee_code: '',
    full_name: '',
    email: '',
    password: '',
    phone: '',
    designation: '',
    department_id: '',
    role: 'staff',
    is_org_admin: false,
    access_groups: [],
    class_teacher_sections: []
  });

  const loadLookups = useCallback(async (isBackground = false) => {
    try {
      if (!isBackground) setLookupsLoading(true);
      else setIsSyncing(true);

      const [groupsData, deptsRes, cohortsRes, sectionsRes] = await Promise.all([
        systemsService.getAccessGroups(),
        academicsService.getDepartments().catch(() => []),
        academicsService.getCohorts().catch(() => []),
        academicsService.getSections().catch(() => [])
      ]);

      if (Array.isArray(groupsData) && groupsData.length > 0) {
        setAccessGroups(groupsData);
      }
      if (Array.isArray(deptsRes)) {
        setDepartments(deptsRes);
      }
      if (Array.isArray(cohortsRes)) {
        setCohorts(cohortsRes);
      }
      if (Array.isArray(sectionsRes)) {
        setSectionsList(sectionsRes);
      }
      setLastSyncTime(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Failed to load users lookups from PostgreSQL:', err);
    } finally {
      setLookupsLoading(false);
      setIsSyncing(false);
    }
  }, []);

  const loadData = useCallback(async (isBackground = false) => {
    if (isBackground) setIsSyncing(true);
    await reloadUsers();
    setLastSyncTime(new Date().toLocaleTimeString());
    setIsSyncing(false);
  }, [reloadUsers]);

  // Initial load
  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  // 30s Smart Background Polling
  useEffect(() => {
    const timer = setInterval(() => {
      loadData(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [loadData]);

  const openClassPickerModal = (deptOverride) => {
    const targetDept = deptOverride !== undefined ? deptOverride : (formData.department_id || 'all');
    setClassModalDeptId(targetDept || 'all');
    setClassModalBatchId('all');
    setClassModalSearch('');
    setIsClassModalOpen(true);
  };

  const deptScopedBatches = useMemo(() => {
    if (!classModalDeptId || classModalDeptId === 'all') return cohorts;
    return cohorts.filter((c) => {
      const cDeptId = c.program?.departmentId || c.program?.department?.id || c.departmentId;
      return !cDeptId || cDeptId === classModalDeptId;
    });
  }, [cohorts, classModalDeptId]);

  const modalVisibleGroups = useMemo(() => {
    const q = classModalSearch.trim().toLowerCase();
    return deptScopedBatches
      .filter((c) => classModalBatchId === 'all' || c.id === classModalBatchId)
      .map((c) => {
        const deptName = c.program?.department?.name || c.program?.name || '';
        const batchSections = Array.isArray(c.sections) && c.sections.length > 0
          ? c.sections
          : sectionsList.filter((s) => s.cohortId === c.id);
        const sections = batchSections.length > 0
          ? batchSections.map((s) => `${c.name} • ${s.name}`)
          : [];
        const filteredSections = q
          ? sections.filter((label) => label.toLowerCase().includes(q) || deptName.toLowerCase().includes(q))
          : sections;
        return {
          cohortId: c.id,
          cohortName: c.name,
          deptName,
          sections: filteredSections,
          hasAnySections: batchSections.length > 0,
        };
      })
      .filter((g) => g.sections.length > 0 || !g.hasAnySections);
  }, [deptScopedBatches, classModalBatchId, classModalSearch, sectionsList]);

  const toggleClassSection = (label) => {
    const curr = formData.class_teacher_sections || [];
    const next = curr.includes(label) ? curr.filter((s) => s !== label) : [...curr, label];
    setFormData((prev) => ({ ...prev, class_teacher_sections: next }));
  };

  const openAddModal = () => {
    setEditingUser(null);
    setFormData({
      employee_code: '',
      full_name: '',
      email: '',
      password: '',
      phone: '',
      designation: '',
      department_id: departments[0]?.id || '',
      role: 'faculty',
      is_org_admin: false,
      access_groups: ['Faculty / Teaching Staff'],
      class_teacher_sections: []
    });
    setIsModalOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    const isAdm = Boolean(u.is_org_admin);
    const matchedDeptId = u.department_id || departments.find(d => d.name === u.department)?.id || '';
    const cleanedPhone = u.phone && u.phone !== 'N/A' ? String(u.phone).replace(/\D/g, '').slice(-10) : '';
    setFormData({
      employee_code: u.employee_code || '',
      full_name: u.full_name || '',
      email: u.email || '',
      password: '',
      phone: cleanedPhone,
      designation: u.designation || '',
      department_id: matchedDeptId,
      role: isAdm ? 'admin' : (u.role === 'admin' ? 'staff' : (u.role || 'staff')),
      is_org_admin: isAdm,
      access_groups: u.access_groups || [],
      class_teacher_sections: Array.isArray(u.class_teacher_sections) ? u.class_teacher_sections : []
    });
    setIsModalOpen(true);
  };

  const handleDelete = (user) => {
    confirmAction({
      title: 'Confirm Delete User Credential',
      message: `Are you sure you want to permanently delete the user account for "${user.full_name}" (${user.employee_code})? This will revoke login access to the campus portal.`,
      confirmLabel: 'Yes, Delete Account',
      isDestructive: true,
      onConfirm: async () => {
        try {
          await systemsService.deleteUser(user.id);
          await loadData();
        } catch (err) {
          console.error('Delete user error:', err);
          setUserError('Failed to delete user account: ' + (err.response?.data?.message || err.message));
        }
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setUserError('');
    try {
      const cleanedPhone = (formData.phone || '').trim();
      if (cleanedPhone && !/^\d{10}$/.test(cleanedPhone)) {
        setUserError('Phone number must be exactly 10 digits (numbers only).');
        return;
      }
      const pw = formData.password || '';
      if ((pw || !editingUser) && (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw))) {
        setUserError('Password must be at least 8 characters and contain at least one letter and one number.');
        return;
      }

      let groups = [...(formData.access_groups || [])];
      if (formData.is_org_admin) {
        if (!groups.includes('Admin / College Administrator')) {
          groups.unshift('Admin / College Administrator');
        }
      } else {
        groups = groups.filter(g => String(typeof g === 'string' ? g : g?.name || '').trim().toLowerCase() !== 'admin / college administrator');
      }

      const selectedDept = departments.find(d => d.id === formData.department_id);
      const hasCT = groups.some(g => String(g || '').trim().toLowerCase() === 'class teacher');
      const payload = {
        full_name: formData.full_name,
        email: formData.email,
        phone: cleanedPhone,
        designation: formData.designation,
        ...(formData.role === 'faculty' || formData.role === 'staff'
          ? {
              department_id: formData.department_id || null,
              department: selectedDept?.name || null,
            }
          : {}),
        employee_code: formData.employee_code,
        role: formData.is_org_admin ? 'admin' : (formData.role || 'staff'),
        access_groups: groups,
        class_teacher_sections: hasCT ? (formData.class_teacher_sections || []) : [],
        ...(formData.password ? { password: formData.password } : {}),
      };

      if (hasCT && Array.isArray(formData.class_teacher_sections)) {
        for (const label of formData.class_teacher_sections) {
          const matchedSec = sectionsList.find((s) => {
            const full = `${String(s.cohort?.name || '').trim()} • ${String(s.name || '').trim()}`.toLowerCase();
            return full === String(label).trim().toLowerCase();
          });
          const currentCt = matchedSec?.classTeacher;
          if (currentCt && (!editingUser?.staffId || currentCt.staffId !== editingUser.staffId)) {
            const ok = await confirmAction({
              title: 'Replace Class Teacher?',
              message: `Replace ${currentCt.name} with ${formData.full_name} as class teacher of ${label}?`,
              confirmText: 'Yes, Replace',
              variant: 'warning',
            });
            if (!ok) return;
          }
        }
      }

      if (editingUser) {
        await systemsService.updateUser(editingUser.id, payload);
      } else {
        await systemsService.createUser(payload);
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      console.error('Save user error:', err);
      setUserError('Failed to save user account: ' + (err.response?.data?.message || err.message));
    }
  };

  const toggleGroup = (groupName) => {
    const current = formData.access_groups || [];
    const wasSelected = current.includes(groupName);
    let updated;
    if (wasSelected) {
      updated = current.filter(g => g !== groupName);
    } else {
      updated = [...current, groupName];
      // Additive model: adding HOD or Class Teacher keeps Faculty / Teaching Staff attached
      const lowerNew = groupName.trim().toLowerCase();
      if ((lowerNew.includes('hod') || lowerNew === 'class teacher') && !updated.includes('Faculty / Teaching Staff')) {
        updated.unshift('Faculty / Teaching Staff');
      }
    }
    const hasAdmin = updated.some(g => {
      const str = (typeof g === 'string' ? g : g?.name || '').trim().toLowerCase();
      return str === 'admin / college administrator' || str === 'college administrator' || str === 'super admin';
    });
    const stillHasCT = updated.some(g => String(g || '').trim().toLowerCase() === 'class teacher');
    setFormData({
      ...formData,
      access_groups: updated,
      class_teacher_sections: stillHasCT ? (formData.class_teacher_sections || []) : [],
      is_org_admin: hasAdmin,
      role: hasAdmin ? 'admin' : (formData.role === 'admin' ? 'staff' : formData.role)
    });
    if (!wasSelected && groupName.trim().toLowerCase() === 'class teacher') {
      openClassPickerModal(formData.department_id);
    }
  };

  return (
    <>
      {userError && (
        <div style={{ position: 'fixed', top: '20px', right: '20px', zIndex: 10005, background: '#EF4444', color: '#fff', padding: '12px 18px', borderRadius: '10px', boxShadow: '0 10px 25px rgba(0,0,0,0.18)', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '10px' }}>
          <i className="fa-solid fa-circle-exclamation"></i>
          <span>{userError}</span>
          <button type="button" onClick={() => setUserError('')} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 700 }}>&times;</button>
        </div>
      )}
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
                background: 'var(--c-brand)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
              }}
            >
              <i className="fa-solid fa-users-gear"></i>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                  Users
                </h2>
              </div>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Manage institutional staff, faculty, student, and parent user credentials &bull; Last Synced: {lastSyncTime}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link
              to="/unilms/org/hr/employees"
              className="btn btn-primary"
              style={{
                background: 'var(--c-brand)',
                color: '#ffffff',
                border: 'none',
                padding: '10px 18px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-user-plus"></i>
              <span>Onboard Staff in HR Directory</span>
            </Link>
            <Link
              to="/unilms/org/systems/access_groups"
              className="btn btn-outline"
              style={{
                border: '1px solid var(--border-color)',
                background: 'var(--card-bg, #fff)',
                color: 'var(--text-primary)',
                padding: '10px 18px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-shield-halved" style={{ color: 'var(--c-brand)' }}></i>
              <span>Access Groups</span>
            </Link>
          </div>
        </div>

        {/* Enterprise Identity & Access Governance Notice */}
        <div style={{
          background: 'rgba(124, 58, 237, 0.05)',
          border: '1px solid rgba(124, 58, 237, 0.2)',
          borderRadius: '12px',
          padding: '12px 18px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <i className="fa-solid fa-shield-halved" style={{ color: 'var(--c-brand)', fontSize: '18px' }}></i>
            <span style={{ fontSize: '13px', color: 'var(--text-main)', lineHeight: '1.4' }}>
              <strong>Enterprise Identity &amp; Access Governance:</strong> Employee profiles are onboarded by HR. Central IT uses this Security Desk to provision portal login credentials, set passwords, and assign role-based Access Groups.
            </span>
          </div>
          <Link
            to="/unilms/org/hr/employees"
            style={{
              fontSize: '12px',
              fontWeight: '700',
              color: 'var(--c-brand)',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap'
            }}
          >
            <span>HR Onboarding Desk</span>
            <i className="fa-solid fa-arrow-right"></i>
          </Link>
        </div>

        {/* Search, Role & Status Filters */}
        <ListFilters
          filters={filters}
          onFiltersChange={setFilters}
          onReset={resetFilters}
          searchPlaceholder="Search users by name, email, employee code, roll no, or phone..."
          statusOptions={[
            { value: 'ALL', label: 'All Statuses' },
            { value: 'active', label: 'Active' },
            { value: 'pending_provisioning', label: 'Setup Required' },
            { value: 'suspended', label: 'Suspended' },
          ]}
          counts={statusCounts}
          extra={
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: '165px', height: '36px' }}
              value={filters.role || 'ALL'}
              onChange={(e) => setFilters({ role: e.target.value })}
            >
              <option value="ALL">All Account Roles</option>
              <option value="STAFF_FACULTY">Staff &amp; Faculty</option>
              <option value="FACULTY">Faculty Only</option>
              <option value="STAFF">Staff Only</option>
              <option value="ADMIN">Org Admins</option>
              <option value="STUDENT">Students</option>
              <option value="PARENT">Parents</option>
            </select>
          }
          exporting={exporting}
          onExport={async (fmt) => {
            try {
              setExporting(true);
              await downloadTableExport('/auth/users/export', { ...filters, format: fmt }, `users_export.${fmt}`);
            } finally {
              setExporting(false);
            }
          }}
        />

        {/* User Directory Table */}
        <div className="table-container card" style={{ padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #ffffff)', overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>ID / Code</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Name</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Email</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Phone</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Designation / Program</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Access Groups</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Account Role</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={8} rows={pageSize || 8} />
              ) : paginatedUsers.length > 0 ? (
                paginatedUsers.map((user) => (
                  <tr key={user.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <span className="badge" style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', fontWeight: '700', padding: '4px 8px', borderRadius: '4px', fontSize: '12px' }}>
                        {user.employee_code}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>
                      {user.full_name}
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                      {user.email}
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                      {user.phone || '—'}
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                      <div>{user.designation || '—'}</div>
                      {user.department && (
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                          {user.department}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      {user.access_groups && user.access_groups.length > 0 ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {user.access_groups.map((grp, idx) => (
                            <span
                              key={idx}
                              style={{
                                background: grp.toLowerCase().includes('hod')
                                  ? 'rgba(79, 70, 229, 0.12)'
                                  : grp.toLowerCase() === 'class teacher'
                                  ? 'rgba(5, 150, 105, 0.12)'
                                  : 'rgba(124, 58, 237, 0.08)',
                                color: grp.toLowerCase().includes('hod')
                                  ? '#4338CA'
                                  : grp.toLowerCase() === 'class teacher'
                                  ? '#047857'
                                  : '#7C3AED',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontSize: '12px',
                                fontWeight: '600'
                              }}
                            >
                              {grp}
                            </span>
                          ))}
                          {Array.isArray(user.class_teacher_sections) && user.class_teacher_sections.length > 0 && (
                            <span
                              style={{
                                width: '100%',
                                fontSize: '12px',
                                color: 'var(--c-success-fg)',
                                fontWeight: '600',
                                marginTop: '2px'
                              }}
                            >
                              Class: {user.class_teacher_sections.join(', ')}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>None</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      {user.status === 'pending_provisioning' ? (
                        <span className="badge" style={{ background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <i className="fa-solid fa-key"></i> Setup Required
                        </span>
                      ) : user.is_org_admin ? (
                        <span className="badge" style={{ background: 'rgba(5, 150, 105, 0.12)', color: 'var(--c-success-fg)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <i className="fa-solid fa-shield-halved"></i> Org Admin
                        </span>
                      ) : user.role === 'faculty' ? (
                        <span className="badge" style={{ background: 'rgba(124, 58, 237, 0.12)', color: 'var(--c-brand)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <i className="fa-solid fa-chalkboard-user"></i> Faculty
                        </span>
                      ) : user.role === 'student' ? (
                        <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#2563EB', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <i className="fa-solid fa-graduation-cap"></i> Student
                        </span>
                      ) : user.role === 'parent' ? (
                        <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning-fg)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <i className="fa-solid fa-users"></i> Parent
                        </span>
                      ) : (
                        <span className="badge" style={{ background: 'rgba(100, 116, 139, 0.12)', color: 'var(--c-text)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <i className="fa-solid fa-user-tie"></i> Staff
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => openEditModal(user)}
                          title="Edit User"
                          style={{ border: 'none', background: 'rgba(124, 58, 237, 0.08)', color: 'var(--c-brand)', width: '28px', height: '28px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}
                        >
                          <i className="fa-solid fa-pen"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(user)}
                          title="Delete User"
                          style={{ border: 'none', background: 'rgba(239, 68, 68, 0.08)', color: 'var(--c-danger-fg)', width: '28px', height: '28px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
                    No users found for this filter.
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
            itemName="users"
          />
        </div>
      </section>

      {/* Drawer Overlay for Add / Edit User */}
      <div
        className={`drawer-overlay ${isModalOpen ? 'active' : ''}`}
        id="user-panel"
        onClick={(e) => {
          if (e.target.classList.contains('drawer-overlay')) setIsModalOpen(false);
        }}
        style={{
          display: isModalOpen ? 'flex' : 'none',
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.6)',
          zIndex: 9999,
          justifyContent: 'flex-end',
          backdropFilter: 'blur(4px)'
        }}
      >
        <div
          className="drawer-content"
          style={{
            maxWidth: '540px',
            width: '100%',
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--c-surface)',
            boxShadow: '-10px 0 30px rgba(0, 0, 0, 0.25)',
            overflow: 'hidden'
          }}
        >
          <form
            onSubmit={handleSubmit}
            style={{
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              margin: 0
            }}
          >
            <div
              className="drawer-header"
              style={{
                background: 'var(--c-brand)',
                color: '#ffffff',
                padding: '20px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexShrink: 0
              }}
            >
              <div>
                <h3 id="modal-user-title" style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#ffffff' }}>
                  {editingUser ? 'Edit User Credentials' : 'Add New User'}
                </h3>
                <small style={{ color: 'rgba(255,255,255,0.85)', fontSize: '12px' }}>
                  Manage account access, designations and roles
                </small>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close"
                style={{
                  background: 'rgba(255, 255, 255, 0.22)',
                  border: 'none',
                  color: '#ffffff',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  fontSize: '14px',
                  flexShrink: 0
                }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div
              className="drawer-body"
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '16px 20px',
                background: 'var(--c-surface)'
              }}
            >
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                  Employee ID / Staff Code / Roll Number
                </label>
                <input
                  type="text"
                  name="employee_code"
                  className="form-control"
                  disabled={Boolean(editingUser)}
                  readOnly={Boolean(editingUser)}
                  placeholder="Leave blank to auto-generate (e.g. EMP-101 / 2026-UG-53)"
                  value={formData.employee_code}
                  onChange={(e) => setFormData({ ...formData, employee_code: e.target.value })}
                  style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13.5px', outline: 'none', ...(editingUser ? { background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', cursor: 'not-allowed' } : {}) }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                  Full Name <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <input
                  type="text"
                  name="full_name"
                  className="form-control"
                  required
                  disabled={Boolean(editingUser)}
                  readOnly={Boolean(editingUser)}
                  placeholder="e.g. Dr. Rajesh Kumar / Aditya Sharma"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13.5px', outline: 'none', ...(editingUser ? { background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', cursor: 'not-allowed' } : {}) }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                  Email Address <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  className="form-control"
                  required
                  disabled={Boolean(editingUser)}
                  readOnly={Boolean(editingUser)}
                  placeholder="user@campus.edu"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13.5px', outline: 'none', ...(editingUser ? { background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', cursor: 'not-allowed' } : {}) }}
                />
                {editingUser && (
                  <small style={{ display: 'block', marginTop: '6px', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                    Identity fields are managed via HR Directory or Student Profile.
                  </small>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label id="password_label" style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                  {editingUser ? 'Reset Password (leave blank to keep current)' : 'Temporary Password *'}
                </label>
                <input
                  type="password"
                  name="password"
                  id="user_password"
                  autoComplete="new-password"
                  className="form-control"
                  required={!editingUser}
                  placeholder={editingUser ? '••••••••' : 'Enter account password'}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13.5px', outline: 'none' }}
                />
                <p style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                  At least 8 characters with a letter and a number. The user must choose their own password at their next sign-in.
                </p>
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                  Phone Number <span style={{ fontSize: '12px', fontWeight: '500', color: 'var(--c-text-muted)' }}>(10 digits only)</span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  name="phone"
                  id="user_phone"
                  className="form-control"
                  placeholder="e.g. 9876543210"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                  style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13.5px', outline: 'none' }}
                />
              </div>

              {(formData.role === 'faculty' || formData.role === 'staff') && (
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                    Department {formData.role === 'faculty' && <span style={{ color: 'var(--c-danger-fg)' }}>*</span>}
                  </label>
                  <select
                    className="form-control"
                    value={formData.department_id}
                    onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
                    style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13.5px', outline: 'none', backgroundColor: 'var(--c-surface)', cursor: 'pointer' }}
                  >
                    <option value="">{formData.role === 'faculty' ? 'Select Department...' : 'Central Administration / General'}</option>
                    {departments.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                  Designation / Program
                </label>
                <input
                  type="text"
                  name="designation"
                  className="form-control"
                  placeholder="e.g. Professor, B.Tech CSE, Administrator"
                  value={formData.designation}
                  onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13.5px', outline: 'none' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                  Account Role
                </label>
                <select
                  className="form-control"
                  value={formData.role}
                  disabled={Boolean(editingUser) && (formData.role === 'student' || formData.role === 'parent')}
                  onChange={(e) => {
                    const newRole = e.target.value;
                    const isAdm = newRole === 'admin';
                    let newGroups = [...(formData.access_groups || [])];
                    if (isAdm) {
                      if (!newGroups.includes('Admin / College Administrator')) {
                        newGroups.unshift('Admin / College Administrator');
                      }
                    } else {
                      newGroups = newGroups.filter(g => String(typeof g === 'string' ? g : g?.name || '').trim().toLowerCase() !== 'admin / college administrator');
                      if (newRole === 'faculty' && newGroups.length === 0) {
                        newGroups.push('Faculty / Teaching Staff');
                      } else if (newRole === 'staff' && newGroups.length === 0) {
                        newGroups.push('Front Office / Reception Desk');
                      }
                    }
                    setFormData({
                      ...formData,
                      role: newRole,
                      is_org_admin: isAdm,
                      access_groups: newGroups
                    });
                  }}
                  style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1.5px solid var(--c-border)', padding: '0 12px', fontSize: '13.5px', outline: 'none', backgroundColor: 'var(--c-surface)', cursor: 'pointer' }}
                >
                  <option value="admin">Administrator</option>
                  <option value="faculty">Faculty / Teaching Staff</option>
                  <option value="staff">Non-Teaching Staff</option>
                  {/* Students and parents are created from the Students module; existing ones can only have their password reset here. */}
                  {editingUser && formData.role === 'student' && <option value="student">Student</option>}
                  {editingUser && formData.role === 'parent' && <option value="parent">Parent</option>}
                </select>
                {(formData.role === 'faculty' || formData.role === 'staff') && (
                  <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <i className="fa-solid fa-lightbulb"></i>
                    <span>Tip: For complete payroll, salary &amp; course workload linking, onboard new employees via <strong>HR &amp; Payroll &rarr; Employees</strong>.</span>
                  </div>
                )}
              </div>

              <div className="form-group" style={{ background: 'rgba(124, 58, 237, 0.05)', padding: '16px', borderRadius: '8px', border: '1px solid rgba(124, 58, 237, 0.15)', marginBottom: '16px' }}>
                <label style={{ margin: '0', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: '600', color: 'var(--c-brand)' }}>
                  <input
                    type="checkbox"
                    checked={formData.is_org_admin}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      let newGroups = [...(formData.access_groups || [])];
                      if (checked) {
                        if (!newGroups.includes('Admin / College Administrator')) {
                          newGroups.unshift('Admin / College Administrator');
                        }
                      } else {
                        newGroups = newGroups.filter(g => {
                          const str = (typeof g === 'string' ? g : g?.name || '').trim().toLowerCase();
                          return str !== 'admin / college administrator' && str !== 'college administrator';
                        });
                      }
                      setFormData({
                        ...formData,
                        is_org_admin: checked,
                        role: checked ? 'admin' : (formData.role === 'admin' ? 'staff' : formData.role),
                        access_groups: newGroups
                      });
                    }}
                    style={{ width: '18px', height: '18px', accentColor: '#7C3AED' }}
                  />
                  <span>Grant Organization Admin Rights</span>
                </label>
                <p style={{ margin: '6px 0 0 28px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Admins have full unrestricted access to configure institutional settings and modules.
                </p>
              </div>

              <div className="form-group">
                <label style={{ fontWeight: '600', display: 'block', fontSize: '13px', color: 'var(--c-text-muted)', marginBottom: '10px' }}>
                  Assign Access Groups
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {accessGroups.map((ag) => (
                    <label
                      key={ag.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '10px 14px',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        background: (formData.access_groups || []).includes(ag.name) ? '#F5F3FF' : '#ffffff'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={(formData.access_groups || []).includes(ag.name)}
                        onChange={() => toggleGroup(ag.name)}
                        style={{ width: '16px', height: '16px', accentColor: '#7C3AED' }}
                      />
                      <div>
                        <div style={{ fontWeight: '600', fontSize: '13px', color: 'var(--text-primary)' }}>{ag.name}</div>
                        <small style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                          {(ag.description || '').replace(/\n?<!--PERMS:.*?-->/g, '').trim()}
                        </small>
                      </div>
                    </label>
                  ))}
                </div>

                {(formData.access_groups || []).some(g => String(g || '').trim().toLowerCase() === 'class teacher') && (
                  <div style={{ marginTop: '14px', padding: '14px', borderRadius: '10px', border: '1px solid #A7F3D0', background: 'var(--c-success-bg)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                      <div>
                        <div style={{ fontWeight: '700', fontSize: '12.5px', color: '#065F46', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <i className="fa-solid fa-users-rectangle"></i>
                          <span>Assigned Class / Batch &amp; Section</span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '2px' }}>
                          Department: <strong>{departments.find(d => d.id === formData.department_id)?.name || 'All Departments'}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openClassPickerModal(formData.department_id)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#059669',
                          color: '#FFFFFF',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)'
                        }}
                      >
                        <i className="fa-solid fa-sliders"></i>
                        <span>{(formData.class_teacher_sections || []).length > 0 ? 'Change Class' : 'Select Class'}</span>
                      </button>
                    </div>

                    {(formData.class_teacher_sections || []).length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {formData.class_teacher_sections.map((secLabel) => (
                          <span
                            key={secLabel}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '5px 10px',
                              borderRadius: '8px',
                              background: 'var(--c-surface)',
                              border: '1px solid #6EE7B7',
                              fontSize: '12px',
                              fontWeight: '700',
                              color: '#065F46'
                            }}
                          >
                            <i className="fa-solid fa-check-circle" style={{ color: 'var(--c-success-fg)' }}></i>
                            <span>{secLabel}</span>
                            <button
                              type="button"
                              onClick={() => toggleClassSection(secLabel)}
                              title="Remove class"
                              style={{
                                border: 'none',
                                background: 'rgba(5, 150, 105, 0.1)',
                                color: '#065F46',
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                fontSize: '12px',
                                padding: 0
                              }}
                            >
                              <i className="fa-solid fa-xmark"></i>
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', background: 'var(--c-surface)', padding: '8px 10px', borderRadius: '8px', border: '1px dashed #6EE7B7' }}>
                        No class section selected yet. Click <strong>Select Class</strong> to pick a batch &amp; section from their department.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div
              className="drawer-footer"
              style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--c-border)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
                backgroundColor: '#FAFAFA',
                flexShrink: 0
              }}
            >
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setIsModalOpen(false)}
                style={{ padding: '9px 18px', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', cursor: 'pointer', fontWeight: '600', fontSize: '13px' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ padding: '9px 24px', borderRadius: '8px', border: 'none', background: 'var(--c-brand)', color: '#ffffff', fontWeight: '600', fontSize: '13px', cursor: 'pointer', boxShadow: '0 2px 6px rgba(124, 58, 237, 0.35)' }}
              >
                Save User
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Class Teacher Department -> Batch -> Section Modal (On Top of Drawer) */}
      {isClassModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsClassModalOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 10050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '580px',
              maxHeight: '85vh',
              background: 'var(--c-surface)',
              borderRadius: '16px',
              boxShadow: '0 24px 54px rgba(15, 23, 42, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              border: '1px solid var(--c-border)'
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                color: '#FFFFFF',
                padding: '18px 22px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px'
              }}
            >
              <div>
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-users-rectangle"></i>
                  <span>Select Class / Batch &amp; Section</span>
                </h4>
                <div style={{ fontSize: '12px', opacity: 0.9, marginTop: '3px' }}>
                  Faculty: <strong>{formData.full_name || 'Faculty Member'}</strong>
                  {formData.department_id && departments.find(d => d.id === formData.department_id)?.name
                    ? ` • ${departments.find(d => d.id === formData.department_id).name}`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsClassModalOpen(false)}
                style={{
                  background: 'rgba(255, 255, 255, 0.18)',
                  border: 'none',
                  color: '#FFFFFF',
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Filter Bar: Department -> Batch -> Search */}
            <div style={{ padding: '14px 20px', background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--c-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text)', marginBottom: '4px' }}>
                  Department
                </label>
                <select
                  value={classModalDeptId}
                  onChange={(e) => {
                    setClassModalDeptId(e.target.value);
                    setClassModalBatchId('all');
                  }}
                  style={{ width: '100%', height: '36px', borderRadius: '8px', border: '1px solid var(--c-border)', padding: '0 10px', fontSize: '12.5px', fontWeight: '600', background: 'var(--c-surface)', color: 'var(--c-text-strong)' }}
                >
                  <option value="all">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text)', marginBottom: '4px' }}>
                  Batch / Cohort
                </label>
                <select
                  value={classModalBatchId}
                  onChange={(e) => setClassModalBatchId(e.target.value)}
                  style={{ width: '100%', height: '36px', borderRadius: '8px', border: '1px solid var(--c-border)', padding: '0 10px', fontSize: '12.5px', fontWeight: '600', background: 'var(--c-surface)', color: 'var(--c-text-strong)' }}
                >
                  <option value="all">All Batches ({deptScopedBatches.length})</option>
                  {deptScopedBatches.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text)', marginBottom: '4px' }}>
                  Search Section
                </label>
                <input
                  type="text"
                  value={classModalSearch}
                  onChange={(e) => setClassModalSearch(e.target.value)}
                  placeholder="e.g. Section A..."
                  style={{ width: '100%', height: '36px', borderRadius: '8px', border: '1px solid var(--c-border)', padding: '0 10px', fontSize: '12.5px', background: 'var(--c-surface)', color: 'var(--c-text-strong)' }}
                />
              </div>
            </div>

            {/* Section List Grouped by Batch */}
            <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {modalVisibleGroups.length > 0 ? (
                modalVisibleGroups.map((group) => (
                  <div
                    key={group.cohortId}
                    style={{
                      border: '1px solid var(--c-border)',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      background: 'var(--c-surface)'
                    }}
                  >
                    <div
                      style={{
                        padding: '8px 12px',
                        background: 'var(--c-surface-subtle)',
                        borderBottom: '1px solid var(--c-border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      <span style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{group.cohortName}</span>
                      {group.deptName && (
                        <span style={{ fontSize: '12px', fontWeight: '700', padding: '2px 8px', borderRadius: '12px', background: 'var(--c-brand-tint)', color: '#3730A3' }}>
                          {group.deptName}
                        </span>
                      )}
                    </div>
                    <div style={{ padding: '10px 12px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {group.sections.length > 0 ? (
                        group.sections.map((secLabel) => {
                          const checked = (formData.class_teacher_sections || []).includes(secLabel);
                          const shortSec = secLabel.includes('•') ? secLabel.split('•').slice(1).join('•').trim() : secLabel;
                          return (
                            <button
                              key={secLabel}
                              type="button"
                              onClick={() => toggleClassSection(secLabel)}
                              style={{
                                padding: '7px 14px',
                                borderRadius: '8px',
                                border: checked ? '1.5px solid #059669' : '1px solid #CBD5E1',
                                background: checked ? '#ECFDF5' : '#FFFFFF',
                                color: checked ? '#065F46' : '#334155',
                                fontSize: '12.5px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '7px',
                                transition: 'all 0.15s'
                              }}
                            >
                              <i className={`fa-solid ${checked ? 'fa-square-check' : 'fa-square'}`} style={{ color: checked ? '#059669' : '#CBD5E1', fontSize: '14px' }}></i>
                              <span>{shortSec}</span>
                            </button>
                          );
                        })
                      ) : (
                        <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', background: 'var(--c-warning-bg)', border: '1px solid #FDE68A', borderRadius: '8px', padding: '8px 10px', width: '100%' }}>
                          No sections for this batch &mdash; add them in <Link to="/unilms/org/academics/cohorts" style={{ color: 'var(--c-warning-fg)', fontWeight: '700', textDecoration: 'underline' }}>Academics &rarr; Batches</Link>.
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--c-text-muted)', fontSize: '13px', background: 'var(--c-surface-subtle)', borderRadius: '10px', border: '1px dashed var(--c-border)' }}>
                  No batches/sections found for this department filter. Try switching <strong>Department</strong> to <em>All Departments</em> or create cohorts in Academics.
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: '14px 20px',
                background: 'var(--c-surface-subtle)',
                borderTop: '1px solid var(--c-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px'
              }}
            >
              <div style={{ fontSize: '12.5px', fontWeight: '600', color: 'var(--c-text)' }}>
                {(formData.class_teacher_sections || []).length} section(s) selected
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {(formData.class_teacher_sections || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, class_teacher_sections: [] }))}
                    style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #FCA5A5', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12.5px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Clear All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsClassModalOpen(false)}
                  style={{ padding: '8px 20px', borderRadius: '8px', border: 'none', background: '#059669', color: '#FFFFFF', fontSize: '13px', fontWeight: '700', cursor: 'pointer', boxShadow: '0 2px 6px rgba(5, 150, 105, 0.3)' }}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Enterprise Confirmation Dialog */}
      <ConfirmModal />
    </>
  );
};

export default OrgSystemsUsers;

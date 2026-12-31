import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog, IndianDateInput } from '../../../components';
import placementsService from '../../../services/placements.service';
import academicsService from '../../../services/academics.service';

const OrgPlacementsInternships = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [saveError, setSaveError] = useState('');
  const [internships, setInternships] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [workModeFilter, setWorkModeFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const fetchInternships = async () => {
    setLoading(true);
    try {
      const dbInternships = await placementsService.getInternships();
      if (Array.isArray(dbInternships) && dbInternships.length > 0) {
        const norm = dbInternships.map(i => {
          // Milestones are real records (students submit against them).
          const milestones = Array.isArray(i.milestones) ? i.milestones.map((m) => m.title) : [];
          return {
            id: i.id,
            company_name: i.companyName || i.company_name,
            role_title: i.roleTitle || i.role_title,
            work_mode: i.workMode || i.work_mode || '',
            location: i.location || '—',
            stipend_amount: Number(i.stipendAmount || 0),
            total_seats: Number(i.totalSeats || 0),
            available_seats: Number(i.availableSeats ?? 0),
            start_date: i.startDate ? i.startDate.split('T')[0] : (i.start_date || ''),
            end_date: i.endDate ? i.endDate.split('T')[0] : (i.end_date || ''),
            application_deadline: i.applicationDeadline ? i.applicationDeadline.split('T')[0] : '',
            eligible_programs: Array.isArray(i.eligibleProgramsJson) ? i.eligibleProgramsJson : [],
            eligible_year: i.eligibleYear ?? '',
            min_cgpa: i.minCgpa ?? '',
            max_backlogs: i.maxBacklogs ?? 0,
            status: i.status || '',
            applicant_count: Number(i.applicant_count ?? i._count?.applications ?? 0),
            milestones: milestones.length > 0 ? milestones : [],
            milestoneObjects: Array.isArray(i.milestones) ? i.milestones : []
          };
        });
        setInternships(norm);
      } else {
        setInternships([]);
      }
    } catch (e) {
      setInternships([]);
      setSaveError(e?.response?.data?.message || 'Could not load internships.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInternships();
    academicsService.getPrograms().then((res) => {
      setPrograms(Array.isArray(res) ? res : (res?.data || []));
    }).catch(() => {});
  }, []);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingInternship, setEditingInternship] = useState(null);
  const [viewRoadmapItem, setViewRoadmapItem] = useState(null);

  const [formData, setFormData] = useState({
    id: '',
    company_name: '',
    role_title: '',
    work_mode: 'Hybrid',
    location: '',
    stipend_amount: '',
    total_seats: '',
    available_seats: '',
    start_date: '',
    end_date: '',
    application_deadline: '',
    eligible_programs: [],
    eligible_year: '',
    min_cgpa: '',
    max_backlogs: '0',
    status: 'Published',
    milestonesList: [
      { title: '', dueDate: '', weight: '30' },
      { title: '', dueDate: '', weight: '40' },
      { title: '', dueDate: '', weight: '30' },
    ]
  });

  // KPI Calculations
  const totalPostings = internships.length;
  const totalApplicants = internships.reduce((sum, i) => sum + (i.applicant_count || 0), 0);
  const highestStipend = internships.reduce((max, i) => (i.stipend_amount > max ? i.stipend_amount : max), 0);
  const avgStipend = internships.length > 0 
    ? (internships.reduce((sum, i) => sum + i.stipend_amount, 0) / internships.length).toFixed(0)
    : 0;

  // Filtered List
  const filteredInternships = useMemo(() => {
    return internships.filter(i => {
      const matchesSearch = 
        i.company_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        i.role_title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (i.location && i.location.toLowerCase().includes(searchQuery.toLowerCase()));
      
      const matchesMode = workModeFilter === 'All' || i.work_mode === workModeFilter;
      return matchesSearch && matchesMode;
    });
  }, [internships, searchQuery, workModeFilter]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedInternships,
    totalItems
  } = useTablePagination(filteredInternships, 10);

  useEffect(() => {
    setCurrentPage(1);
    setLoading(true);
    const timer = setTimeout(() => setLoading(false), 200);
    return () => clearTimeout(timer);
  }, [searchQuery, workModeFilter, setCurrentPage]);

  const handleOpenAddModal = () => {
    setEditingInternship(null);
    setSaveError('');
    setFormData({
      id: '',
      company_name: '',
      role_title: '',
      work_mode: 'Hybrid',
      location: '',
      stipend_amount: '',
      total_seats: '',
      available_seats: '',
      start_date: '',
      end_date: '',
      application_deadline: '',
      eligible_programs: [],
      eligible_year: '',
      min_cgpa: '',
      max_backlogs: '0',
      status: 'Published',
      milestonesList: [
        { title: '', dueDate: '', weight: '30' },
        { title: '', dueDate: '', weight: '40' },
        { title: '', dueDate: '', weight: '30' },
      ]
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (i) => {
    setEditingInternship(i);
    setSaveError('');
    setFormData({
      id: i.id,
      company_name: i.company_name,
      role_title: i.role_title,
      work_mode: i.work_mode,
      location: i.location && i.location !== '—' ? i.location : '',
      stipend_amount: i.stipend_amount,
      total_seats: i.total_seats,
      available_seats: i.available_seats,
      start_date: i.start_date,
      end_date: i.end_date,
      application_deadline: i.application_deadline || '',
      eligible_programs: Array.isArray(i.eligible_programs) ? i.eligible_programs : [],
      eligible_year: i.eligible_year !== undefined && i.eligible_year !== null ? String(i.eligible_year) : '',
      min_cgpa: i.min_cgpa !== undefined && i.min_cgpa !== null ? String(i.min_cgpa) : '',
      max_backlogs: i.max_backlogs !== undefined && i.max_backlogs !== null ? String(i.max_backlogs) : '0',
      status: i.status,
      milestonesList: Array.isArray(i.milestoneObjects) && i.milestoneObjects.length > 0
        ? i.milestoneObjects.map((m) => ({
            title: m.title || '',
            dueDate: m.dueDate ? String(m.dueDate).slice(0, 10) : '',
            weight: m.weight !== undefined && m.weight !== null ? String(m.weight) : '0',
          }))
        : (Array.isArray(i.milestones) && i.milestones.length > 0
            ? i.milestones.map((t) => ({ title: t || '', dueDate: '', weight: '0' }))
            : [{ title: '', dueDate: '', weight: '100' }]),
    });
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingInternship(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaveError('');
    if (!formData.company_name.trim() || !formData.role_title.trim() || !formData.total_seats) {
      setSaveError('Company, role and number of seats are required.');
      return;
    }

    const actionText = editingInternship ? 'Update' : 'Publish New';
    const confirmed = await confirm({
      title: `${actionText} Internship Opportunity`,
      message: `Do you want to ${actionText.toLowerCase()} internship posting with "${formData.company_name}"?`,
      details: [
        `Partner: ${formData.company_name}`,
        `Role: ${formData.role_title} (${formData.work_mode || 'Hybrid'})`,
        `Monthly Stipend: ${Number(formData.stipend_amount || 0) > 0 ? `₹${Number(formData.stipend_amount).toLocaleString('en-IN')}` : 'Unpaid'}`,
        `Seats: ${formData.total_seats} Total Seats`,
        `Duration: ${formData.start_date || 'N/A'} to ${formData.end_date || 'N/A'}`
      ],
      confirmText: editingInternship ? 'Yes, Update Posting' : 'Yes, Publish Posting',
      variant: 'primary'
    });
    if (!confirmed) return;

    const milestones = (Array.isArray(formData.milestonesList) ? formData.milestonesList : [])
      .filter((m) => String(m.title || '').trim())
      .map((m) => ({
        title: String(m.title).trim(),
        dueDate: m.dueDate || undefined,
        weight: m.weight !== '' && m.weight !== undefined ? Number(m.weight) : 0,
      }));

    if (milestones.length > 0) {
      const totalW = milestones.reduce((s, m) => s + Number(m.weight || 0), 0);
      if (Math.round(totalW) !== 100) {
        setSaveError(`Milestone weights must total 100% (currently ${totalW}%).`);
        return;
      }
    }

    const eligiblePrograms = Array.isArray(formData.eligible_programs) && formData.eligible_programs.length > 0
      ? formData.eligible_programs
      : undefined;

    const numStipend = formData.stipend_amount === '' ? 0 : Number(formData.stipend_amount);
    const numTotal = Number(formData.total_seats);

    try {
      if (editingInternship) {
        await placementsService.updateInternship(editingInternship.id, {
          companyName: formData.company_name,
          roleTitle: formData.role_title,
          workMode: formData.work_mode,
          location: formData.location,
          stipendAmount: numStipend,
          totalSeats: numTotal,
          startDate: formData.start_date || undefined,
          endDate: formData.end_date || undefined,
          applicationDeadline: formData.application_deadline || undefined,
          ...(eligiblePrograms ? { eligiblePrograms } : { eligiblePrograms: [] }),
          ...(formData.eligible_year !== '' ? { eligibleYear: Number(formData.eligible_year) } : {}),
          ...(formData.min_cgpa !== '' ? { minCgpa: Number(formData.min_cgpa) } : {}),
          ...(formData.max_backlogs !== '' ? { maxBacklogs: Number(formData.max_backlogs) } : {}),
          status: formData.status,
        });
        const existingObjs = editingInternship.milestoneObjects || [];
        for (let k = 0; k < milestones.length; k++) {
          if (existingObjs[k]) {
            await placementsService.updateInternshipMilestone(existingObjs[k].id, {
              title: milestones[k].title,
              dueDate: milestones[k].dueDate || null,
              weight: milestones[k].weight,
            });
          } else {
            await placementsService.createInternshipMilestone(editingInternship.id, {
              title: milestones[k].title,
              dueDate: milestones[k].dueDate,
              weight: milestones[k].weight,
              order: k + 1,
            });
          }
        }
        for (let k = milestones.length; k < existingObjs.length; k++) {
          await placementsService.deleteInternshipMilestone(existingObjs[k].id).catch(() => {});
        }
      } else {
        await placementsService.createInternship({
          companyName: formData.company_name,
          roleTitle: formData.role_title,
          workMode: formData.work_mode,
          location: formData.location,
          stipendAmount: numStipend,
          totalSeats: numTotal,
          startDate: formData.start_date || undefined,
          endDate: formData.end_date || undefined,
          applicationDeadline: formData.application_deadline || undefined,
          ...(eligiblePrograms ? { eligiblePrograms } : {}),
          ...(formData.eligible_year !== '' ? { eligibleYear: Number(formData.eligible_year) } : {}),
          ...(formData.min_cgpa !== '' ? { minCgpa: Number(formData.min_cgpa) } : {}),
          ...(formData.max_backlogs !== '' ? { maxBacklogs: Number(formData.max_backlogs) } : {}),
          status: formData.status,
          milestones
        });
      }
      await fetchInternships();
      handleCloseModal();
    } catch (err) {
      setSaveError(err?.response?.data?.message || err?.message || 'Could not save the internship.');
    }
  };

  const handleDelete = async (id) => {
    const item = internships.find(i => i.id === id);
    const confirmed = await confirm({
      title: 'Confirm Delete Internship',
      message: `Are you sure you want to delete the internship posting "${item?.role_title}" with ${item?.company_name}?`,
      details: 'This will withdraw the posting from student portal listings.',
      confirmText: 'Yes, Delete Posting',
      variant: 'danger'
    });
    if (!confirmed) return;

    try {
      await placementsService.deleteInternship(id);
      await fetchInternships();
    } catch (err) {
      setSaveError(err?.response?.data?.message || err?.message || 'Could not delete the internship.');
    }
  };

  return (
    <div className="placements-internships">
      {/* Enterprise Confirmation Dialog */}
      <ConfirmDialog />
      {saveError && (
        <div style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', border: '1px solid #FECACA', padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', fontSize: '13px', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{saveError}</span>
          <button type="button" onClick={() => setSaveError('')} style={{ background: 'none', border: 'none', color: 'var(--c-danger-fg)', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* Header Banner */}
      {/* Top Header Card matching Reference UI (Image 1 & 2) */}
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
            <i className="fa-solid fa-map-signs"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Internships
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Internships, milestones and certificates.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenAddModal}
            style={{
              background: 'var(--c-brand)',
              color: '#ffffff',
              fontWeight: '700',
              border: 'none',
              padding: '10px 18px',
              borderRadius: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-plus-circle"></i>
            <span>Post Internship</span>
          </button>
          <Link
            to="/unilms/org/internships/applications"
            className="btn btn-outline"
            style={{ fontWeight: '700', border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none' }}
          >
            <i className="fa-solid fa-users" style={{ color: 'var(--c-brand)' }}></i>
            <span>Applications &amp; Interns</span>
          </Link>
          <Link
            to="/unilms/org/placements"
            className="btn btn-outline"
            style={{
              background: 'var(--card-bg, #fff)',
              color: 'var(--text-primary)',
              fontWeight: '700',
              border: '1px solid var(--border-color)',
              padding: '10px 18px',
              borderRadius: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap',
              textDecoration: 'none'
            }}
          >
            <i className="fa-solid fa-arrow-left" style={{ color: 'var(--c-brand)' }}></i>
            <span>Placements Hub</span>
          </Link>
        </div>
      </div>

      {/* KPI Statistical Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '16px' }}>
        <div className="card" style={{ padding: '18px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '50px', height: '50px', borderRadius: '10px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
            <i className="fa-solid fa-briefcase"></i>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', textTransform: 'uppercase' }}>Active Postings</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{totalPostings} Opportunities</div>
            <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '600' }}>Live on Student Portal</div>
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '50px', height: '50px', borderRadius: '10px', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
            <i className="fa-solid fa-users-viewfinder"></i>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', textTransform: 'uppercase' }}>Student Applicants</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{totalApplicants} Applied</div>
            <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '600' }}>Pre-Final & Final Year</div>
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '50px', height: '50px', borderRadius: '10px', background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
            <i className="fa-solid fa-coins"></i>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', textTransform: 'uppercase' }}>Highest Stipend</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)' }}>₹{highestStipend.toLocaleString()} / mo</div>
            <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', fontWeight: '600' }}>
              {internships.length > 0
                ? (internships.reduce((top, cur) => (Number(cur.stipendAmount || 0) > Number(top.stipendAmount || 0) ? cur : top), internships[0])?.companyName || 'Top Stipend Offer')
                : 'No active postings'}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '50px', height: '50px', borderRadius: '10px', background: 'var(--c-surface-subtle)', color: 'var(--c-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
            <i className="fa-solid fa-chart-line"></i>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600', textTransform: 'uppercase' }}>Average Stipend</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)' }}>₹{Number(avgStipend).toLocaleString()} / mo</div>
            <div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: '600' }}>Verified by TPO Audit</div>
          </div>
        </div>
      </div>

      {/* Main Table with Filters */}
      <div className="card" style={{ padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              Internship list
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>
              Milestones for each intern.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                placeholder="Search company, role, city..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  padding: '7px 12px 7px 32px',
                  borderRadius: '6px',
                  border: '1px solid var(--c-border)',
                  fontSize: '13px',
                  width: '240px'
                }}
              />
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--c-text-muted)', fontSize: '12px' }}></i>
            </div>

            <select
              value={workModeFilter}
              onChange={e => setWorkModeFilter(e.target.value)}
              style={{
                padding: '7px 12px',
                borderRadius: '6px',
                border: '1px solid var(--c-border)',
                fontSize: '13px',
                background: 'var(--c-surface)'
              }}
            >
              <option value="All">All Modes</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
              <option value="Remote">Remote</option>
            </select>
          </div>
        </div>

        <div className="table-responsive" style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Company & Role</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Mode & Location</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Monthly Stipend</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Available Seats</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Internship Dates</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Milestones</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Status</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={8} rows={pageSize || 5} />
              ) : paginatedInternships.length > 0 ? (
                paginatedInternships.map(item => (
                  <tr key={item.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <strong style={{ color: 'var(--c-text-strong)', fontSize: '13.5px', display: 'block' }}>{item.company_name}</strong>
                      <div style={{ color: 'var(--c-brand)', fontWeight: '600', fontSize: '12px' }}>{item.role_title}</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span className="badge" style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600' }}>
                        {item.work_mode}
                      </span>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '3px' }}>
                        {item.location || 'Virtual'}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ fontWeight: '700', color: 'var(--c-success-fg)', fontSize: '13px' }}>
                        {item.stipend_amount > 0 ? `₹${item.stipend_amount.toLocaleString()} / mo` : 'Academic / Unpaid'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text)', padding: '3px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '600' }}>
                        {item.available_seats} / {item.total_seats} Seats
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--c-text)' }}>
                      <div>Start: {item.start_date}</div>
                      <div style={{ color: 'var(--c-text-muted)' }}>End: {item.end_date}</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <button
                        type="button"
                        onClick={() => setViewRoadmapItem(item)}
                        style={{
                          background: 'rgba(79, 70, 229, 0.1)',
                          border: 'none',
                          color: 'var(--c-brand)',
                          borderRadius: '6px',
                          padding: '4px 10px',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer'
                        }}
                      >
                        <i className="fa-solid fa-map-signs me-1"></i> {item.milestones ? item.milestones.length : 0} Milestones
                      </button>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ background: 'var(--c-success-bg)', color: '#065F46', padding: '4px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                        <i className="fa-solid fa-check me-1"></i> {item.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(item)}
                          className="btn-icon"
                          style={{
                            background: 'var(--c-surface-subtle)',
                            border: '1px solid var(--c-border)',
                            borderRadius: '6px',
                            padding: '5px 8px',
                            cursor: 'pointer',
                            color: 'var(--c-text)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            textDecoration: 'none'
                          }}
                          title="Edit Posting & Roadmap"
                        >
                          <i className="fa-solid fa-pencil"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="btn-icon"
                          style={{
                            background: 'var(--c-danger-bg)',
                            border: '1px solid #FECACA',
                            borderRadius: '6px',
                            padding: '5px 8px',
                            cursor: 'pointer',
                            color: 'var(--c-danger-fg)'
                          }}
                          title="Delete Posting"
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '30px', color: 'var(--c-text-muted)' }}>
                    No internship opportunities found matching criteria.
                  </td>
                </tr>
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
          itemName="internship postings"
        />
      </div>

      {/* Modal for Viewing Roadmap Milestones */}
      {viewRoadmapItem && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--c-surface)',
            borderRadius: '16px',
            maxWidth: '520px',
            width: '100%',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid var(--c-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--c-surface-subtle)'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  <i className="fa-solid fa-map-location-dot me-2" style={{ color: 'var(--c-brand)' }}></i>
                  {viewRoadmapItem.company_name} Roadmap
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                  {viewRoadmapItem.role_title} • Sequential Assessment Plan
                </p>
              </div>
              <button 
                type="button" 
                onClick={() => setViewRoadmapItem(null)}
                style={{ background: 'none', border: 'none', fontSize: '15px', color: 'var(--c-text-muted)', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div style={{ padding: '18px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {(viewRoadmapItem.milestones || []).map((m, idx) => (
                  <div key={idx} style={{
                    display: 'flex',
                    gap: '14px',
                    alignItems: 'flex-start',
                    background: 'var(--c-surface-subtle)',
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid var(--c-border)'
                  }}>
                    <span style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      background: 'var(--c-brand)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: '700',
                      fontSize: '12px',
                      flexShrink: 0
                    }}>
                      {idx + 1}
                    </span>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '2px' }}>
                        {m}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                        Faculty Review & TPO Verified Milestone Gate
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--c-border)',
              display: 'flex',
              justifyContent: 'flex-end',
              background: 'var(--c-surface-subtle)'
            }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setViewRoadmapItem(null)}
                style={{ padding: '8px 20px', borderRadius: '6px', cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal for Posting / Editing Internship */}
      {isModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--c-surface)',
            borderRadius: '16px',
            maxWidth: '620px',
            width: '100%',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid var(--c-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--c-surface-subtle)'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  <i className="fa-solid fa-plus-circle me-2" style={{ color: 'var(--c-brand)' }}></i>
                  {editingInternship ? 'Edit Internship Opportunity' : 'Post Internship Opportunity'}
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                  Define industry sponsor, stipend, seats, and sequential milestone roadmap.
                </p>
              </div>
              <button 
                type="button" 
                onClick={handleCloseModal}
                style={{ background: 'none', border: 'none', fontSize: '15px', color: 'var(--c-text-muted)', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div style={{ padding: '18px', maxHeight: '70vh', overflowY: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  
                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Company Name *
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      placeholder="e.g. Microsoft / Cisco"
                      value={formData.company_name}
                      onChange={e => setFormData({ ...formData, company_name: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Role Title *
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      placeholder="e.g. Cloud Engineering Intern"
                      value={formData.role_title}
                      onChange={e => setFormData({ ...formData, role_title: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Work Mode
                    </label>
                    <select
                      className="form-control"
                      value={formData.work_mode}
                      onChange={e => setFormData({ ...formData, work_mode: e.target.value })}
                    >
                      <option value="Hybrid">Hybrid</option>
                      <option value="On-site">On-site</option>
                      <option value="Remote">Remote</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Location
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Bangalore / Hyderabad"
                      value={formData.location}
                      onChange={e => setFormData({ ...formData, location: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Monthly Stipend (₹)
                    </label>
                    <input
                      type="number"
                      className="form-control"
                      placeholder="e.g. 50000"
                      value={formData.stipend_amount}
                      onChange={e => setFormData({ ...formData, stipend_amount: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Total Available Seats
                    </label>
                    <input
                      type="number"
                      className="form-control"
                      min="1"
                      value={formData.total_seats}
                      onChange={e => setFormData({ ...formData, total_seats: e.target.value, available_seats: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Start Date
                    </label>
                    <IndianDateInput
                      className="form-control"
                      value={formData.start_date}
                      onChange={val => setFormData({ ...formData, start_date: val })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      End Date
                    </label>
                    <IndianDateInput
                      className="form-control"
                      value={formData.end_date}
                      onChange={val => setFormData({ ...formData, end_date: val })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Application Deadline
                    </label>
                    <IndianDateInput
                      className="form-control"
                      value={formData.application_deadline}
                      onChange={val => setFormData({ ...formData, application_deadline: val })}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Eligible Programs (Ctrl/Cmd+Click for multi)
                    </label>
                    <select
                      multiple
                      className="form-control"
                      style={{ minHeight: '72px' }}
                      value={Array.isArray(formData.eligible_programs) ? formData.eligible_programs : []}
                      onChange={e => setFormData({
                        ...formData,
                        eligible_programs: Array.from(e.target.selectedOptions).map(o => o.value)
                      })}
                    >
                      {programs.map(p => (
                        <option key={p.id} value={p.id}>{p.code ? `${p.code} — ` : ''}{p.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Minimum CGPA / Max Backlogs
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        className="form-control"
                        placeholder="Min CGPA"
                        value={formData.min_cgpa}
                        onChange={e => setFormData({ ...formData, min_cgpa: e.target.value })}
                      />
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        placeholder="Max Backlogs"
                        value={formData.max_backlogs}
                        onChange={e => setFormData({ ...formData, max_backlogs: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', marginBottom: '6px', display: 'block' }}>
                      Eligible Study Year (Optional)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="6"
                      className="form-control"
                      placeholder="e.g. 3 or 4"
                      value={formData.eligible_year}
                      onChange={e => setFormData({ ...formData, eligible_year: e.target.value })}
                    />
                  </div>

                  <div className="form-group" style={{ gridColumn: 'span 2' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', margin: 0 }}>
                        Milestones (Title, Due Date &amp; Weight % — Total must equal 100%)
                      </label>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ padding: '4px 10px', fontSize: '12px', fontWeight: '700' }}
                        onClick={() => setFormData({
                          ...formData,
                          milestonesList: [...(formData.milestonesList || []), { title: '', dueDate: '', weight: '0' }],
                        })}
                      >
                        <i className="fa-solid fa-plus me-1"></i> Add Milestone
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '8px' }}>
                      {(formData.milestonesList || []).map((m, idx) => (
                        <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 75px auto', gap: '8px', alignItems: 'center' }}>
                          <input
                            type="text"
                            className="form-control"
                            placeholder={`Milestone ${idx + 1} title`}
                            value={m.title}
                            onChange={e => {
                              const next = [...formData.milestonesList];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setFormData({ ...formData, milestonesList: next });
                            }}
                          />
                          <IndianDateInput
                            className="form-control"
                            value={m.dueDate}
                            onChange={val => {
                              const next = [...formData.milestonesList];
                              next[idx] = { ...next[idx], dueDate: val };
                              setFormData({ ...formData, milestonesList: next });
                            }}
                          />
                          <input
                            type="number"
                            min="0"
                            max="100"
                            className="form-control"
                            placeholder="%"
                            value={m.weight}
                            onChange={e => {
                              const next = [...formData.milestonesList];
                              next[idx] = { ...next[idx], weight: e.target.value };
                              setFormData({ ...formData, milestonesList: next });
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '6px 10px', color: 'var(--c-danger-fg)', borderColor: '#FECACA', fontSize: '12px' }}
                            title="Remove milestone"
                            onClick={() => {
                              const next = formData.milestonesList.filter((_, i) => i !== idx);
                              setFormData({ ...formData, milestonesList: next });
                            }}
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--c-border)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                gap: '12px',
                background: 'var(--c-surface-subtle)'
              }}>
                {saveError && (
                  <div style={{ flexBasis: '100%', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', padding: '8px 12px', borderRadius: '6px', fontSize: '12.5px', fontWeight: 600 }}>
                    {saveError}
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleCloseModal}
                  style={{ padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '8px 20px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  <i className="fa-solid fa-check me-1"></i> {editingInternship ? 'Update Internship' : 'Publish Opportunity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgPlacementsInternships;
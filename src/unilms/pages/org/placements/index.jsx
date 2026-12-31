import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import placementsService from '../../../services/placements.service';
import studentsService from '../../../services/students.service';
import { formatDate } from '../../../utils/date';

const OrgPlacementsIndex = () => {
  const [companies, setCompanies] = useState([]);
  const [drives, setDrives] = useState([]);
  const [offers, setOffers] = useState([]);
  const [internships, setInternships] = useState([]);
  const [deptStudentCounts, setDeptStudentCounts] = useState({});
  const [loading, setLoading] = useState(true);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setLoading(true);
        const [cRes, dRes, oRes, iRes, sRes] = await Promise.all([
          placementsService.getCompanies().catch(() => []),
          placementsService.getDrives().catch(() => []),
          placementsService.getOffers().catch(() => []),
          placementsService.getInternships().catch(() => []),
          studentsService.getStudents({ status: 'Active', pageSize: 1000 }).catch(() => ({ items: [] })),
        ]);
        const sList = Array.isArray(sRes) ? sRes : (sRes?.items || sRes?.data || []);
        const stuCountByDept = {};
        sList.forEach((s) => {
          const dName = s.program?.name || s.department?.name || 'General';
          stuCountByDept[dName] = (stuCountByDept[dName] || 0) + 1;
        });
        setDeptStudentCounts(stuCountByDept);
        const normOffers = (Array.isArray(oRes) ? oRes : []).map((o) => {
          const rawCtc = Number(o.ctc || 0);
          return {
            ...o,
            id: o.id,
            offer_date: o.offerDate ? String(o.offerDate).slice(0, 10) : (o.offer_date || '—'),
            first_name: o.student?.firstName || o.first_name || '',
            last_name: o.student?.lastName || o.last_name || '',
            roll_number: o.student?.rollNumber || o.roll_number || '',
            department: o.department || o.student?.program?.name || o.department_name || 'General',
            company_name: o.company?.name || o.company_name || '—',
            job_role: o.jobRole || o.job_role || '—',
            ctc_lpa: rawCtc > 1000 ? rawCtc / 100000 : rawCtc,
            status: o.status || 'Offer issued',
          };
        });
        const normInternships = (Array.isArray(iRes) ? iRes : []).map((i) => ({
          ...i,
          id: i.id,
          company_name: i.companyName || i.company_name || '—',
          role_title: i.roleTitle || i.role_title || i.role || 'Intern',
          stipend_amount: Number(i.stipendAmount ?? i.stipend_amount ?? i.stipend ?? i.monthly_stipend ?? 0),
        }));
        setCompanies(Array.isArray(cRes) ? cRes : []);
        setDrives(Array.isArray(dRes) ? dRes : []);
        setOffers(normOffers);
        setInternships(normInternships);
      } catch (err) {
        console.error('Failed to load placement dashboard data', err);
      } finally {
        setLoading(false);
      }
    };
    loadDashboard();
  }, []);

  // Statistical calculations from live DB
  const totalCompaniesCount = companies.length;
  const mouCount = companies.filter(c => c.mouSigned || c.mou_signed === 1 || c.mou_signed === true).length;
  const activeDrivesCount = drives.filter(d => d.status === 'Active' || d.status === 'Upcoming' || d.status === 'Published').length;
  const totalOffersCount = offers.length;
  const acceptedOffersCount = offers.filter(o => o.status === 'Accepted').length;
  const placementRate = totalOffersCount > 0 ? ((acceptedOffersCount / totalOffersCount) * 100).toFixed(1) : '0.0';
  
  const highestCtc = offers.length > 0 ? offers.reduce((max, o) => (o.ctc_lpa > max ? o.ctc_lpa : max), 0) : 0;
  const avgCtc = offers.length > 0 
    ? (offers.reduce((sum, o) => sum + Number(o.ctc_lpa || 0), 0) / offers.length)
    : 0;

  // Highest stipend from live internships
  const highestStipendInternship = useMemo(() => {
    if (!internships || internships.length === 0) return null;
    return internships.reduce((max, cur) => {
      const curStipend = Number(cur.stipend_amount || 0);
      const maxStipend = Number(max?.stipend_amount || 0);
      return curStipend > maxStipend ? cur : max;
    }, internships[0]);
  }, [internships]);

  const highestStipendVal = highestStipendInternship ? Number(highestStipendInternship.stipend_amount || 0) : 0;

  // Department Placement Breakdown from live offers & enrolled students
  const departmentPlacementStats = useMemo(() => {
    if (!offers || offers.length === 0) return [];
    const deptsMap = {};
    offers.forEach(o => {
      const dName = o.department || 'General';
      if (!deptsMap[dName]) {
        deptsMap[dName] = { name: dName, total: 0, placedSet: new Set() };
      }
      deptsMap[dName].total += 1;
      if (o.status === 'Accepted') {
        deptsMap[dName].placedSet.add(o.studentId || o.roll_number || o.id);
      }
    });
    return Object.values(deptsMap).map(d => {
      const accepted = d.placedSet.size;
      const denom = deptStudentCounts[d.name] || d.total;
      return {
        name: d.name,
        total: denom,
        accepted,
        pct: denom > 0 ? ((accepted / denom) * 100).toFixed(1) : '0.0'
      };
    });
  }, [offers, deptStudentCounts]);

  // Filter recent offers
  const filteredOffers = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return offers.filter(o => {
      const matchesSearch = 
        `${o.first_name || ''} ${o.last_name || ''}`.toLowerCase().includes(q) ||
        (o.roll_number || '').toLowerCase().includes(q) ||
        (o.company_name || '').toLowerCase().includes(q) ||
        (o.job_role || '').toLowerCase().includes(q);
      
      const matchesStatus = statusFilter === 'All' || o.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [offers, searchQuery, statusFilter]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedOffers,
    totalItems
  } = useTablePagination(filteredOffers, 10);

  useEffect(() => {
    setCurrentPage(1);
    setLoading(true);
    const timer = setTimeout(() => {
      setLoading(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, statusFilter, setCurrentPage]);

  return (
    <div className="placements-dashboard">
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
              background: 'linear-gradient(135deg, #EA580C, #C2410C)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              boxShadow: '0 4px 14px rgba(234, 88, 12, 0.3)'
            }}
          >
            <i className="fa-solid fa-briefcase"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Placements
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Companies, drives and offers at a glance.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            to="/unilms/org/placements/drives"
            className="btn btn-primary"
            style={{
              background: 'linear-gradient(135deg, #E11D48 0%, #BE123C 100%)',
              color: '#ffffff',
              fontWeight: '700',
              border: 'none',
              padding: '10px 18px',
              borderRadius: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(225, 29, 72, 0.25)',
              whiteSpace: 'nowrap',
              textDecoration: 'none'
            }}
          >
            <i className="fa-solid fa-bullhorn"></i>
            <span>Schedule Drive</span>
          </Link>
          <Link
            to="/unilms/org/placements/companies"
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
            <i className="fa-solid fa-building" style={{ color: '#EA580C' }}></i>
            <span>Add Partner</span>
          </Link>
          <Link
            to="/unilms/org/placements/offers"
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
            <i className="fa-solid fa-file-signature" style={{ color: '#EA580C' }}></i>
            <span>Record Offer</span>
          </Link>
        </div>
      </div>

      {/* 4 Primary Statistical Cards - Border-left Accent Model (Image 1) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '14px', marginBottom: '22px' }}>
        
        {/* Card 1: Partners */}
        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid #E11D48',
            borderTop: '1px solid var(--border-color, var(--c-border))',
            borderRight: '1px solid var(--border-color, var(--c-border))',
            borderBottom: '1px solid var(--border-color, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--card-bg, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            Corporate Partners
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: '#E11D48', marginTop: '3px', lineHeight: '1.2' }}>
            {totalCompaniesCount} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Partners</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--success, #10B981)', fontWeight: '700', marginTop: '4px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> {mouCount} MOUs Active
          </div>
        </div>

        {/* Card 2: Recruitment Drives */}
        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid var(--success, #10B981)',
            borderTop: '1px solid var(--border-color, var(--c-border))',
            borderRight: '1px solid var(--border-color, var(--c-border))',
            borderBottom: '1px solid var(--border-color, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--card-bg, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            Recruitment Drives
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '3px', lineHeight: '1.2' }}>
            {drives.length} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Drives</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--success, #10B981)', fontWeight: '700', marginTop: '4px' }}>
            <i className="fa-solid fa-bolt me-1"></i> {activeDrivesCount} Active / Scheduled
          </div>
        </div>

        {/* Card 3: Job Offers */}
        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid #06B6D4',
            borderTop: '1px solid var(--border-color, var(--c-border))',
            borderRight: '1px solid var(--border-color, var(--c-border))',
            borderBottom: '1px solid var(--border-color, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--card-bg, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            Total Offers Issued
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: '#06B6D4', marginTop: '3px', lineHeight: '1.2' }}>
            {totalOffersCount} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Offers</span>
          </div>
          <div style={{ fontSize: '12px', color: '#06B6D4', fontWeight: '700', marginTop: '4px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> {acceptedOffersCount} Accepted ({placementRate}%)
          </div>
        </div>

        {/* Card 4: Highest & Avg CTC */}
        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid var(--warning, #F59E0B)',
            borderTop: '1px solid var(--border-color, var(--c-border))',
            borderRight: '1px solid var(--border-color, var(--c-border))',
            borderBottom: '1px solid var(--border-color, var(--c-border))',
            borderRadius: '12px',
            background: 'var(--card-bg, #FFFFFF)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            Highest / Avg CTC
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--warning, #F59E0B)', marginTop: '3px', lineHeight: '1.2' }}>
            ₹{Number(highestCtc || 0).toFixed(1)} LPA
          </div>
          <div style={{ fontSize: '12px', color: 'var(--warning, #F59E0B)', fontWeight: '700', marginTop: '4px' }}>
            Avg: ₹{Number(avgCtc || 0).toFixed(2)} LPA
          </div>
        </div>
      </div>

      {/* Secondary Analytics Row: Department Placement Breakdown & Quick Hub Links */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '20px', marginBottom: '16px' }}>
        
        {/* Branch Placement Progress */}
        <div className="card" style={{ padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              <i className="fa-solid fa-chart-column me-2" style={{ color: 'var(--c-brand)' }}></i> Department Placement Rate
            </h3>
            <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '500' }}>Target: 95%</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {departmentPlacementStats.length > 0 ? (
              departmentPlacementStats.map((dept, idx) => (
                <div key={idx}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '600', marginBottom: '4px' }}>
                    <span>{dept.name}</span>
                    <span style={{ color: Number(dept.pct) >= 80 ? '#10B981' : Number(dept.pct) >= 50 ? '#3B82F6' : '#F59E0B' }}>
                      {dept.pct}% ({dept.accepted} Placed)
                    </span>
                  </div>
                  <div style={{ height: '8px', background: 'var(--c-surface-subtle)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, Math.max(0, Number(dept.pct)))}%`, height: '100%', background: 'linear-gradient(90deg, #4F46E5, #10B981)', borderRadius: '4px' }}></div>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted, #64748B)', fontSize: '13px' }}>
                <i className="fa-solid fa-chart-column mb-2" style={{ fontSize: '24px', opacity: 0.35, display: 'block' }}></i>
                No department placement records available yet.
              </div>
            )}
          </div>
        </div>

        {/* Internship Roadmaps & TPO Quick Actions */}
        <div className="card" style={{ padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              <i className="fa-solid fa-map-location-dot me-2" style={{ color: '#0D9488' }}></i> Corporate Internships & Roadmaps
            </h3>
            <Link to="/unilms/org/internships" style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: '600', textDecoration: 'none' }}>
              View All Roadmaps &rarr;
            </Link>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '12px', marginBottom: '16px' }}>
            <div style={{ background: 'var(--c-surface-subtle)', padding: '12px', borderRadius: '8px', border: '1px solid var(--c-border)' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Active Postings</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{internships.length} Postings</div>
              <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', marginTop: '2px' }}>Verified TPO Gatekeeper</div>
            </div>
            <div style={{ background: 'var(--c-surface-subtle)', padding: '12px', borderRadius: '8px', border: '1px solid var(--c-border)' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Highest Stipend</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                {highestStipendVal > 0 ? `₹${highestStipendVal.toLocaleString('en-IN')} / mo` : '₹0 / mo'}
              </div>
              <div style={{ fontSize: '12px', color: highestStipendVal > 0 ? '#6366F1' : 'var(--text-muted, #64748B)', marginTop: '2px' }}>
                {highestStipendInternship?.company_name ? `${highestStipendInternship.company_name}${highestStipendInternship.role_title ? ` • ${highestStipendInternship.role_title}` : ''}` : 'No active postings'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {internships.slice(0, 2).map(item => (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--c-surface-subtle)', borderRadius: '8px' }}>
                <div>
                  <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--c-text-strong)' }}>{item.company_name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                    {item.role_title} • <span style={{ color: 'var(--c-success-fg)', fontWeight: '600' }}>
                      {Number(item.stipend_amount || 0) > 0 ? `₹${Number(item.stipend_amount || 0).toLocaleString('en-IN')}/mo` : 'Unpaid'}
                    </span>
                  </div>
                </div>
                <Link to="/unilms/org/internships" className="btn btn-outline" style={{ fontSize: '12px', padding: '4px 10px', textDecoration: 'none' }}>
                  Roadmap
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Offers Table */}
      <div className="card" style={{ padding: '20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              <i className="fa-solid fa-list-check me-2" style={{ color: 'var(--c-brand)' }}></i> Recent Placement Offers
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>
              Offers received by students.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                placeholder="Search student, company, role..."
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
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              style={{
                padding: '7px 12px',
                borderRadius: '6px',
                border: '1px solid var(--c-border)',
                fontSize: '13px',
                background: 'var(--c-surface)'
              }}
            >
              <option value="All">All Statuses</option>
              <option value="Offer issued">Offer Issued</option>
              <option value="Accepted">Accepted</option>
              <option value="Declined">Declined</option>
            </select>

            <Link to="/unilms/org/placements/offers" className="btn btn-primary" style={{ fontSize: '13px', padding: '7px 14px', textDecoration: 'none' }}>
              View All Offers
            </Link>
          </div>
        </div>

        <div className="table-responsive" style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Date</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Student Candidate</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Company</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Job Role</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>CTC Package</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={pageSize || 5} />
              ) : paginatedOffers.length > 0 ? (
                paginatedOffers.map(offer => (
                  <tr key={offer.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', fontSize: '13px', color: 'var(--c-text-muted)' }}>
                      {offer.offer_date && offer.offer_date !== '—' ? formatDate(offer.offer_date) : '—'}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: '700', color: 'var(--c-text-strong)', fontSize: '13px' }}>
                        {offer.first_name} {offer.last_name}
                      </div>
                      <small style={{ color: 'var(--c-text-muted)', fontSize: '12px' }}>
                        {offer.roll_number} • {offer.department}
                      </small>
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: '600', color: 'var(--c-brand)', fontSize: '13px' }}>
                      {offer.company_name}
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--c-text)' }}>
                      {offer.job_role}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-success-fg)', fontSize: '13px' }}>
                      ₹{Number(offer.ctc_lpa || 0).toFixed(2)} LPA
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      {offer.status === 'Accepted' ? (
                        <span style={{ background: 'var(--c-success-bg)', color: '#065F46', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '700' }}>
                          <i className="fa-solid fa-check me-1"></i> Accepted
                        </span>
                      ) : (offer.status === 'Declined' || offer.status === 'Rejected') ? (
                        <span style={{ background: 'var(--c-danger-bg)', color: '#991B1B', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '700' }}>
                          <i className="fa-solid fa-xmark me-1"></i> {offer.status}
                        </span>
                      ) : (
                        <span style={{ background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '700' }}>
                          <i className="fa-solid fa-clock me-1"></i> {offer.status || 'Offer issued'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '30px', color: 'var(--c-text-muted)' }}>
                    No job offers matching criteria found.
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
          itemName="placement offers"
        />
      </div>
    </div>
  );
};

export default OrgPlacementsIndex;